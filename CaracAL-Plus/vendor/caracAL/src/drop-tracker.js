"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { readSaved } = require("./saved-file");

const NAME = /^(?!__proto__$|constructor$|prototype$)[A-Za-z0-9_-]{1,100}$/;
const MAX_MOBS = 500;
const MAX_ITEMS_PER_MOB = 400;
const SEEN_LIMIT = 8000;
const SEEN_TTL_MS = 30 * 60000;
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const count = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
const positive = (value, fallback) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback);

/** Creates an empty drop-tracker state object. */
function emptyState() {
  return { version: 1, startedAt: null, updatedAt: null, totalChests: 0, totalItems: 0, mobs: {} };
}

/** Validates and normalizes a loaded drop-tracker JSON record from disk. */
function normalizeState(raw) {
  if (!isObject(raw) || raw.version !== 1 || !isObject(raw.mobs)) return null;
  const state = emptyState();
  state.startedAt = Number.isFinite(raw.startedAt) ? raw.startedAt : null;
  state.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : null;
  for (const [mtype, entry] of Object.entries(raw.mobs)) {
    if (!NAME.test(mtype) || !isObject(entry) || Object.keys(state.mobs).length >= MAX_MOBS) continue;
    const chests = count(entry.chests);
    if (!chests) continue;
    const luckSum = positive(entry.luckSum, chests);
    const items = {};
    let mobItems = 0;
    for (const [itemName, stats] of Object.entries(isObject(entry.items) ? entry.items : {})) {
      if (!NAME.test(itemName) || !isObject(stats) || Object.keys(items).length >= MAX_ITEMS_PER_MOB) continue;
      const drops = count(stats.drops);
      const qty = Math.max(drops, count(stats.qty));
      if (!drops) continue;
      items[itemName] = { drops, qty };
      mobItems += qty;
    }
    state.mobs[mtype] = {
      chests,
      totalItems: mobItems,
      luckSum,
      firstAt: Number.isFinite(entry.firstAt) ? entry.firstAt : null,
      lastAt: Number.isFinite(entry.lastAt) ? entry.lastAt : null,
      items,
    };
    state.totalChests += chests;
    state.totalItems += mobItems;
  }
  return state;
}

/**
 * Tracks observed mob drop rates across all characters, deduplicating shared party chests by chest ID.
 * Persists compact per-monster chest and item counters to a single JSON file on disk.
 */
module.exports = function dropTracker({ file = null, clock = Date.now, warn = console.warn } = {}) {
  const loaded = file ? readSaved(file, (value) => normalizeState(value) !== null, clock) : null;
  let state = (loaded && normalizeState(loaded)) || emptyState();
  const seen = new Map();
  let dirty = false;

  /** Drops expired or excess deduplication keys from the recent-chest cache. */
  function pruneSeen(now) {
    for (const [id, entry] of seen) {
      if (now - entry.at > SEEN_TTL_MS || seen.size > SEEN_LIMIT) seen.delete(id);
      else break;
    }
  }

  /** Recomputes global totals from the per-mob records after a partial reset. */
  function recount() {
    let chests = 0, items = 0, earliest = null;
    for (const mob of Object.values(state.mobs)) {
      chests += mob.chests;
      items += mob.totalItems;
      if (Number.isFinite(mob.firstAt)) earliest = earliest === null ? mob.firstAt : Math.min(earliest, mob.firstAt);
    }
    state.totalChests = chests;
    state.totalItems = items;
    state.startedAt = earliest;
  }

  /** Records one or more opened monster chests, ignoring duplicates already reported by another party member. */
  function learn(events) {
    const list = Array.isArray(events) ? events : events ? [events] : [];
    if (!list.length) return 0;
    const now = clock();
    pruneSeen(now);
    let added = 0;
    for (const event of list) {
      if (!isObject(event) || typeof event.id !== "string" || !event.id || !NAME.test(event.mtype)) continue;
      const luckm = Math.min(100, Math.max(0.01, positive(event.luckm, 1)));
      const passive = Boolean(event.passive);
      const prior = seen.get(event.id);
      if (prior) {
        if (prior.passive && !passive && Object.hasOwn(state.mobs, prior.mtype)) {
          const mob = state.mobs[prior.mtype];
          mob.luckSum = Math.max(0.01, mob.luckSum - prior.luckm + luckm);
          prior.luckm = luckm;
          prior.passive = false;
          dirty = true;
        }
        continue;
      }
      seen.set(event.id, { at: now, mtype: event.mtype, luckm, passive });
      if (!Object.hasOwn(state.mobs, event.mtype) && Object.keys(state.mobs).length >= MAX_MOBS) continue;
      const at = Number.isFinite(event.at) ? event.at : now;
      const mob = state.mobs[event.mtype] ??= { chests: 0, totalItems: 0, luckSum: 0, firstAt: at, lastAt: at, items: {} };
      mob.chests += 1;
      mob.luckSum += luckm;
      mob.firstAt = mob.firstAt === null ? at : Math.min(mob.firstAt, at);
      mob.lastAt = mob.lastAt === null ? at : Math.max(mob.lastAt, at);
      state.totalChests += 1;
      state.startedAt = state.startedAt === null ? at : Math.min(state.startedAt, at);
      state.updatedAt = state.updatedAt === null ? at : Math.max(state.updatedAt, at);
      for (const item of Array.isArray(event.items) ? event.items : []) {
        if (!isObject(item) || !NAME.test(item.name)) continue;
        const qty = count(item.q) || 1;
        if (!Object.hasOwn(mob.items, item.name) && Object.keys(mob.items).length >= MAX_ITEMS_PER_MOB) continue;
        const entry = mob.items[item.name] ??= { drops: 0, qty: 0 };
        entry.drops += 1;
        entry.qty += qty;
        mob.totalItems += qty;
        state.totalItems += qty;
      }
      added += 1;
      dirty = true;
    }
    if (seen.size > SEEN_LIMIT) pruneSeen(now);
    return added;
  }

  /** Clears observed drop stats for one monster type, or for all monsters when no type is given. */
  function reset(mtype) {
    if (typeof mtype === "string" && mtype.trim()) {
      const key = mtype.trim();
      if (!Object.hasOwn(state.mobs, key)) return false;
      delete state.mobs[key];
      for (const [id, entry] of seen) if (entry.mtype === key) seen.delete(id);
      recount();
      state.updatedAt = clock();
      dirty = true;
      return true;
    }
    state = emptyState();
    state.updatedAt = clock();
    seen.clear();
    dirty = true;
    return true;
  }

  /** Returns a JSON-ready snapshot of all tracked monsters and their observed drop rates. */
  function summary() {
    const mobs = {};
    for (const [mtype, mob] of Object.entries(state.mobs)) {
      mobs[mtype] = {
        chests: mob.chests,
        totalItems: mob.totalItems,
        avgLuck: mob.chests ? Math.round((mob.luckSum / mob.chests) * 1000) / 1000 : 1,
        firstAt: mob.firstAt,
        lastAt: mob.lastAt,
        items: mob.items,
      };
    }
    return {
      version: state.version,
      startedAt: state.startedAt,
      updatedAt: state.updatedAt,
      totalChests: state.totalChests,
      totalItems: state.totalItems,
      mobs,
    };
  }

  /** Atomically writes pending drop-tracker updates to disk. */
  function save() {
    if (!dirty || !file) return false;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, file);
      dirty = false;
      return true;
    } catch (error) {
      warn(`Could not save drop tracker: ${error?.message || error}`);
      return false;
    }
  }

  return { learn, reset, summary, save };
};
