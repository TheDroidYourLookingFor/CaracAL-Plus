"use strict";

const RUN_GAP = 5 * 60000;
const HISTORY = 200;
const RUNS = 75;
const NAME = /^(?!__proto__$|constructor$|prototype$)[A-Za-z0-9_-]{1,100}$/;
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const count = (value) => Number(value) || 0;

/** One confirmed upgrade or compound as a script reports it, or null when something in it makes no sense. */
function craftOutcome(raw) {
  if (!isObject(raw) || !["upgrade", "compound"].includes(raw.kind) || typeof raw.ok !== "boolean" || !NAME.test(raw.item) || !Number.isFinite(raw.at)) return null;
  const level = Math.floor(Number(raw.level)), amount = (value) => (Number.isFinite(value) && value > 0 ? value : 0), named = (value) => (typeof value === "string" && NAME.test(value) ? value : null);
  if (!(level >= 0 && level <= 20)) return null;
  return { at: raw.at, item: raw.item, level, kind: raw.kind, ok: raw.ok, scroll: named(raw.scroll), offering: named(raw.offering), gold: amount(raw.gold), trips: Math.floor(amount(raw.trips)), maxed: raw.maxed === true };
}

function bump(map, key, ok) {
  const entry = map[key] ??= { a: 0, s: 0, f: 0 };
  entry.a += 1;
  entry[ok ? "s" : "f"] += 1;
}

const levels = (known, kind) => {
  const all = isObject(known) ? known : { upgrade: {}, compound: {} };
  if (!isObject(all[kind])) all[kind] = {};
  return all;
};

/** Adds one outcome to what was kept so far, in the form of Halloween-Combine.28.js, which the Queue & Stats page reads. */
function addOutcome(name, stats, store, one) {
  const { at, item, level, kind, ok, scroll, offering, gold, trips, maxed } = one, line = { t: at, n: item, l: level, k: kind, ok, sc: scroll || "" };
  const st = isObject(stats) && isObject(stats.byItem) ? stats : { char: name, since: at, attempts: 0, success: 0, fail: 0, itemsLost: 0, byItem: {}, byLevel: { upgrade: {}, compound: {} }, scrollsUsed: {}, goldSpent: 0,
    bankTrips: 0, maxed: 0, history: [], streak: 0, bestStreak: 0, worstStreak: 0 };
  st.byLevel = levels(st.byLevel, kind);
  if (!isObject(st.scrollsUsed)) st.scrollsUsed = {};
  if (!Array.isArray(st.history)) st.history = [];
  st.attempts = count(st.attempts) + 1;
  if (ok) {
    st.success = count(st.success) + 1;
    st.streak = count(st.streak) > 0 ? st.streak + 1 : 1;
    st.bestStreak = Math.max(count(st.bestStreak), st.streak);
  } else {
    st.fail = count(st.fail) + 1;
    st.itemsLost = count(st.itemsLost) + (kind === "compound" ? 3 : 1);
    st.streak = count(st.streak) < 0 ? st.streak - 1 : -1;
    st.worstStreak = Math.max(count(st.worstStreak), -st.streak);
  }
  for (const used of [offering, scroll]) if (used) st.scrollsUsed[used] = count(st.scrollsUsed[used]) + 1;
  if (ok && maxed) st.maxed = count(st.maxed) + 1;
  st.bankTrips = count(st.bankTrips) + trips;
  if (gold) st.goldSpent = count(st.goldSpent) + gold;
  bump(st.byItem, item, ok);
  bump(st.byLevel[kind], String(level), ok);
  st.history.push(line);
  if (st.history.length > HISTORY) st.history.shift();

  const runs = isObject(store) && Array.isArray(store.runs) ? store : { runs: [], active: null };
  if (runs.active) {
    const lastAt = Array.isArray(runs.active.history) && runs.active.history.length ? Number(runs.active.history.at(-1).t || runs.active.start) : Number(runs.active.start || 0);
    if (at - lastAt > RUN_GAP) {
      runs.active.end = lastAt || at;
      runs.runs = [runs.active, ...runs.runs].slice(0, RUNS);
      runs.active = null;
    }
  }
  const run = runs.active ??= { id: at + "-" + Math.random().toString(36).slice(2, 7), start: at, end: null, attempts: 0, success: 0, fail: 0, goldSpent: 0, byItem: {}, byLevel: { upgrade: {}, compound: {} }, history: [] };
  run.byLevel = levels(run.byLevel, kind);
  if (!isObject(run.byItem)) run.byItem = {};
  if (!Array.isArray(run.history)) run.history = [];
  run.attempts = count(run.attempts) + 1;
  run[ok ? "success" : "fail"] = count(run[ok ? "success" : "fail"]) + 1;
  if (gold) run.goldSpent = count(run.goldSpent) + gold;
  bump(run.byItem, item, ok);
  bump(run.byLevel[kind], String(level), ok);
  run.history.push({ ...line });
  if (run.history.length > HISTORY) run.history.shift();
  return [st, runs];
}

/**
 * Keeps the upgrade and compound history on the server. The Merchant sends only what came out of one attempt. The records are read when they are
 * written, so what somebody cleared stays cleared.
 */
module.exports = function craftRecords({ read, write, warn = console.warn }) {
  const waiting = new Map(), unwritten = new Map(), failing = new Set();
  const lastSuccess = { upgrade: null, compound: null };

  function noteSuccess(one) {
    if (!one?.ok || !Object.hasOwn(lastSuccess, one.kind)) return;
    const prev = lastSuccess[one.kind];
    if (!prev || one.at >= prev.at) lastSuccess[one.kind] = { at: one.at, item: one.item, level: one.level };
  }

  function learn(name, raw) {
    const one = craftOutcome(raw);
    if (!one || !NAME.test(name)) return false;
    noteSuccess(one);
    if (!waiting.has(name)) waiting.set(name, []);
    waiting.get(name).push(one);
    return true;
  }

  /** The plain copy counts, and the one of the game's own storage only where there is no other. */
  function stored(key) {
    for (const raw of [read(key), read("cstore_" + key)]) {
      try { const value = JSON.parse(raw ?? "null"); if (isObject(value)) return value; } catch (_) {}
    }
    return null;
  }

  /** The four records of one character with everything he reported, worked out once. */
  function batch(name) {
    const keys = ["event_upgrader_stats_v1_" + name, "event_upgrader_runs_v1_" + name];
    let kept = keys.map(stored);
    for (const one of waiting.get(name)) kept = addOutcome(name, ...kept, one);
    const texts = kept.map((value) => JSON.stringify(value));
    waiting.delete(name);
    return [...keys.map((key, index) => [key, texts[index]]), ...keys.map((key, index) => ["cstore_" + key, texts[index]])];
  }

  /**
   * Writes what is waiting. When a write fails, the finished texts of that character stay and only the ones that are missing are written next time, so that no
   * outcome counts twice. What he reports in the meantime waits for that, and the others are written all the same. False while something is left.
   */
  function save() {
    for (const name of new Set([...unwritten.keys(), ...waiting.keys()])) {
      try {
        do {
          const left = unwritten.get(name) || batch(name);
          unwritten.set(name, left);
          while (left.length) {
            write(...left[0]);
            left.shift();
          }
          unwritten.delete(name);
        } while (waiting.has(name));
        failing.delete(name);
      } catch (error) {
        if (!failing.has(name)) warn(`The craft history of ${name} could not be written, it is tried again: ${error.message}`);
        failing.add(name);
      }
    }
    return !failing.size;
  }

  /** Returns the latest successful upgrade and compound, hydrating once from stored history if needed. */
  function summary(names = []) {
    if ((!lastSuccess.upgrade || !lastSuccess.compound) && Array.isArray(names)) {
      for (const name of names) {
        if (!NAME.test(name)) continue;
        const stats = stored("event_upgrader_stats_v1_" + name);
        const list = Array.isArray(stats?.history) ? stats.history : [];
        for (let i = list.length - 1; i >= 0; i--) {
          const line = list[i];
          if (line?.ok && Number.isFinite(line.t) && NAME.test(line.n) && Object.hasOwn(lastSuccess, line.k)) {
            noteSuccess({ ok: true, kind: line.k, at: line.t, item: line.n, level: Math.floor(Number(line.l) || 0) });
          }
        }
      }
    }
    return {
      upgrade: lastSuccess.upgrade ? { ...lastSuccess.upgrade } : null,
      compound: lastSuccess.compound ? { ...lastSuccess.compound } : null,
    };
  }

  return { learn, save, summary };
};
