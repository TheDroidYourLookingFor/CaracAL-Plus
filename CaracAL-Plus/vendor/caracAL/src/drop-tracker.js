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
  return { version: 2, startedAt: null, updatedAt: null, totalChests: 0, totalItems: 0, uncertain: 0, resetAt: null, resets: {}, mobs: {} };
}

/** Validates and normalizes a loaded drop-tracker JSON record from disk. */
function normalizeState(raw) {
  if (!isObject(raw) || ![1, 2].includes(raw.version) || !isObject(raw.mobs)) return null;
  const state = emptyState();
  state.uncertain = count(raw.uncertain);
  if (Number.isFinite(raw.resetAt)) state.resetAt = raw.resetAt;
  for (const [id, at] of Object.entries(isObject(raw.resets) ? raw.resets : {})) {
    if (NAME.test(id) && Number.isFinite(at)) state.resets[id] = at;
  }
  let mobCount = 0;
  state.startedAt = Number.isFinite(raw.startedAt) ? raw.startedAt : null;
  state.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : null;
  for (const [mtype, entry] of Object.entries(raw.mobs)) {
    if (mobCount >= MAX_MOBS) break;
    if (!NAME.test(mtype) || !isObject(entry)) continue;
    const chests = count(entry.chests);
    if (!chests) continue;
    const luckSum = positive(entry.luckSum, chests);
    const items = {};
    const legacy = raw.version === 1 ? chests : Math.min(chests, count(entry.legacy));
    let mobItems = 0, itemCount = 0;
    for (const [itemName, stats] of Object.entries(isObject(entry.items) ? entry.items : {})) {
      if (itemCount >= MAX_ITEMS_PER_MOB) break;
      if (!NAME.test(itemName) || !isObject(stats)) continue;
      const drops = count(stats.drops);
      const qty = Math.max(drops, count(stats.qty));
      if (!drops) continue;
      items[itemName] = { drops, qty, hits: Math.min(drops, chests - legacy, count(stats.hits)), legacyDrops: raw.version === 1 ? drops : Math.min(drops, count(stats.legacyDrops)) };
      itemCount++;
      mobItems += qty;
    }
    mobCount++;
    state.mobs[mtype] = {
      legacy,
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
  let state;
  if (file) readSaved(file, value => Boolean(state = normalizeState(value)), clock);
  state ||= emptyState();
  const generation = require("node:crypto").randomUUID();
  let revision = 0;
  let mobCount = Object.keys(state.mobs).length;
  const sizes = new WeakMap();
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
  function recount(state) {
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
      if (!isObject(event) || typeof event.id !== "string" || !event.id) continue;
      const type = event.uncertain === true ? null : event.mtype;
      if (type !== null && (typeof type !== "string" || !NAME.test(type))) continue;
      const at = Number.isFinite(event.at) ? event.at : now;
      if (at <= (state.resetAt ?? -Infinity) || at <= (state.resets[type] ?? -Infinity)) continue;
      const luckm = Math.min(100, Math.max(0.01, positive(event.luckm, 1)));
      const passive = Boolean(event.passive);
      const prior = seen.get(event.id);
      if (prior && (!type || (prior.mtype && (!prior.passive || passive)))) continue;
      if (type && !Object.hasOwn(state.mobs, type) && mobCount >= MAX_MOBS) continue;
      if (prior?.mtype) {
        const old = state.mobs[prior.mtype];
        if (!old) continue;
        old.chests--;
        old.luckSum -= prior.luckm;
        state.totalChests--;
        for (const [name, line] of prior.lines) {
          const entry = old.items[name];
          entry.hits--;
          entry.qty -= line.qty;
          old.totalItems -= line.qty;
          state.totalItems -= line.qty;
          entry.drops -= line.drops;
          if (!entry.drops) {
            sizes.set(old, sizes.get(old) - 1);
            delete old.items[name];
          }
        }
        if (!old.chests) {
          delete state.mobs[prior.mtype];
          mobCount--;
          recount(state);
        }
      } else if (prior) state.uncertain--;
      const lines = passive ? new Map() : null;
      seen.set(event.id, { at: prior?.at ?? now, mtype: type, luckm, passive, lines });
      dirty = true;
      revision++;
      if (!prior) added++;
      if (!type) {
        state.uncertain++;
        state.updatedAt = Math.max(at, state.updatedAt || 0);
        continue;
      }
      if (!Object.hasOwn(state.mobs, type)) {
        mobCount++;
        state.mobs[type] = { chests: 0, legacy: 0, totalItems: 0, luckSum: 0, firstAt: at, lastAt: at, items: {} };
      }
      const mob = state.mobs[type];
      mob.chests += 1;
      mob.luckSum += luckm;
      mob.firstAt = mob.firstAt === null ? at : Math.min(mob.firstAt, at);
      mob.lastAt = mob.lastAt === null ? at : Math.max(mob.lastAt, at);
      state.totalChests += 1;
      state.startedAt = state.startedAt === null ? at : Math.min(state.startedAt, at);
      state.updatedAt = state.updatedAt === null ? at : Math.max(state.updatedAt, at);
      let size = sizes.get(mob) ?? Object.keys(mob.items).length;
      const distinct = new Set();
      for (const item of Array.isArray(event.items) ? event.items : []) {
        if (!isObject(item) || typeof item.name !== "string" || !NAME.test(item.name)) continue;
        const qty = count(item.q) || 1;
        if (!Object.hasOwn(mob.items, item.name)) {
          if (size >= MAX_ITEMS_PER_MOB) continue;
          mob.items[item.name] = { drops: 0, qty: 0, hits: 0, legacyDrops: 0 };
          size++;
        }
        const entry = mob.items[item.name];
        if (!distinct.has(item.name)) entry.hits++;
        distinct.add(item.name);
        if (lines) {
          const line = lines.get(item.name) || { qty: 0, drops: 0 };
          line.qty += qty;
          line.drops++;
          lines.set(item.name, line);
        }
        entry.drops += 1;
        entry.qty += qty;
        mob.totalItems += qty;
        state.totalItems += qty;
      }
      sizes.set(mob, size);
    }
    if (seen.size > SEEN_LIMIT) pruneSeen(now);
    return added;
  }

  /** The synchronous file replacement commits before the new counters become visible. */
  function reset(scope) {
    if (!isObject(scope) || Object.keys(scope).length !== 1) return false;
    const type = scope.mtype;
    const now = clock();
    let next;
    if (scope.all === true) {
      next = emptyState();
      next.resetAt = now;
    } else {
      if (typeof type !== "string" || !Object.hasOwn(state.mobs, type)) return false;
      next = { ...state, mobs: { ...state.mobs }, resets: { ...state.resets, [type]: now } };
      delete next.mobs[type];
      recount(next);
    }
    next.updatedAt = now;
    if (file && !write(next)) return null;
    state = next;
    mobCount = Object.keys(state.mobs).length;
    revision++;
    dirty = false;
    if (scope.all) seen.clear();
    else for (const [id, entry] of seen) if (entry.mtype === type) seen.delete(id);
    return true;
  }

  /** Returns a JSON-ready snapshot of all tracked monsters and their observed drop rates. */
  function summary(since) {
    const token = generation + ":" + revision;
    if (since === token) return { unchanged: true, revision: token };
    const mobs = {};
    for (const [mtype, mob] of Object.entries(state.mobs)) {
      mobs[mtype] = {
        legacy: mob.legacy,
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
      revision: token,
      uncertain: state.uncertain,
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
    return write(state);
  }
  function write(value) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(value));
      fs.renameSync(tmp, file);
      dirty = false;
      return true;
    } catch (error) {
      warn(`Could not save drop tracker: ${error?.message || error}`);
      return false;
    }
  }

  /** Returns O(1) chest and attribution counts without serializing mob tables. */
  function counts() {
    return { totalChests: state.totalChests, uncertain: state.uncertain, mobs: mobCount };
  }

  return { learn, reset, summary, counts, save };
};
