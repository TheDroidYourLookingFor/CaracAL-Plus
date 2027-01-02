"use strict";

/**
 * Keep the durable samples unchanged. The browser needs totals and balance
 * points, not another copy of every character's cumulative item map each minute.
 * All time ranges are computed in ONE pass over the samples (it used to be one
 * full pass per range, which blocked the coordinator for ~10 s per refresh).
 * Every sample is counted only in the part of time between two starts; the ranges are sums of those parts.
 */
function* summarySteps(store, sinces) {
  let processed = 0;
  const starts = sinces.map(since => (Number.isFinite(since) ? since : 0));
  const allSamples = Array.isArray(store?.samples) ? store.samples : [];
  const legacyExcluded = allSamples.some(sample => sample.version !== 2);
  const parsed = [];
  for (const sample of allSamples) {
    if (sample.version !== 2) continue;
    const time = Date.parse(sample.at);
    if (Number.isFinite(time)) parsed.push({ sample, time });
  }
  let sorted = true;
  for (let i = 1; i < parsed.length; i += 1) if (parsed[i].time < parsed[i - 1].time) { sorted = false; break; }
  if (!sorted) parsed.sort((a, b) => a.time - b.time);
  const edges = [...new Set(starts)].sort((a, b) => a - b);
  const parts = edges.map(() => ({ sessions: new Set(), gold: 0, banked: 0, kills: 0, drops: 0, damage: 0, dps: 0, dpsSamples: 0, items: {}, months: {}, observedSince: null }));
  const names = {};
  const previous = new Map();
  const known = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
  let reached = 0;
  for (const { sample, time } of parsed) {
    if (++processed % 16 === 0) yield;
    while (reached < edges.length && time >= edges[reached]) reached += 1;
    const part = reached ? parts[reached - 1] : null;
    let monthItems = null;
    if (part) {
      part.sessions.add(sample.sessionKey);
      part.observedSince ||= sample.at;
      const month = String(sample.at).slice(0, 7);
      monthItems = part.months[month] || (part.months[month] = {});
    }
    for (const character of sample.characters || []) {
      const rawEpoch = character.startedAt;
      const number = typeof rawEpoch === "number" || /^\d+(?:\.\d+)?$/.test(String(rawEpoch || "")) ? Number(rawEpoch) : NaN;
      const epoch = Number.isFinite(number) ? number : Date.parse(rawEpoch);
      if (!Number.isFinite(epoch) || !epoch) continue;
      const key = `${character.name}\u0000${epoch}`;
      const last = previous.get(key);
      const checkpoint = last || { itemCounts: Object.create(null), damage: Object.create(null) };
      const diff = field => known(character[field]) && known(last?.[field])
        ? character[field] >= last[field] ? character[field] - last[field] : character[field] : 0;
      if (part) { part.gold += diff("goldEarned"); part.banked += diff("goldBanked"); part.kills += diff("kills"); }
      const itemCounts = character.itemCounts || {};
      let entries = 0;
      for (const name of Object.keys(itemCounts)) {
        entries += 1;
        const value = itemCounts[name], prior = checkpoint.itemCounts[name];
        if (monthItems && monthItems[name] === undefined) monthItems[name] = 0;
        if (value === prior && last) continue;
        names[name] = 0;
        checkpoint.itemCounts[name] = value;
        if (!part || !last || prior === undefined && last.itemsPartial) continue;
        const current = Math.max(0, Number(value) || 0), before = Math.max(0, Number(prior) || 0);
        const amount = current >= before ? current - before : current;
        if (!amount) continue;
        part.drops += amount;
        part.items[name] = (part.items[name] || 0) + amount;
        monthItems[name] += amount;
      }
      checkpoint.itemsPartial ||= entries === 60 || entries >= 250;
      for (const [name, entry] of Object.entries(character.damage || {})) {
        const current = entry?.damage, before = checkpoint.damage[name]?.damage;
        if (part && known(entry?.dps)) { part.dps += entry.dps; part.dpsSamples += 1; }
        if (!known(current)) continue;
        if (part && last && known(before)) part.damage += current >= before ? current - before : current;
        checkpoint.damage[name] = entry;
      }
      for (const field of ["goldEarned", "goldBanked", "kills"]) {
        if (known(character[field])) checkpoint[field] = character[field];
      }
      if (!last) previous.set(key, checkpoint);
    }
  }
  /** The parts from one moment on, added together. */
  const total = since => {
    const sessions = new Set(), totals = { gold: 0, banked: 0, kills: 0, drops: 0, damage: 0, dps: 0, dpsSamples: 0, items: { ...names }, months: {}, observedSince: null, legacyExcluded };
    for (const part of parts.slice(edges.indexOf(since))) {
      part.sessions.forEach(session => sessions.add(session));
      totals.observedSince ||= part.observedSince;
      for (const field of ["gold", "banked", "kills", "drops", "damage", "dps", "dpsSamples"]) totals[field] += part[field];
      for (const [name, amount] of Object.entries(part.items)) totals.items[name] += amount;
      for (const [month, items] of Object.entries(part.months)) {
        const target = totals.months[month] || (totals.months[month] = {});
        for (const [name, amount] of Object.entries(items)) target[name] = (target[name] || 0) + amount;
      }
    }
    totals.avgDps = totals.dpsSamples ? totals.dps / totals.dpsSamples : null;
    totals.sessionCount = sessions.size;
    return totals;
  };
  const samples = allSamples.map(sample => ({ at: sample.at, bankGold: sample.bankGold, accountGold: sample.accountGold }));
  return starts.map(since => ({ since, totals: total(since), sampleCount: allSamples.length, samples }));
}

const EARNINGS_FULL_MS = 48 * 3600000;
const EARNINGS_LIMIT = 43800;

/**
 * Running party totals of loot gold and XP: [time, loot, xp]. Kept apart from the
 * samples, which expire. Every point for two days, then the last one of each hour.
 */
function appendEarnings(store, sample) {
  const at = Date.parse(sample?.at);
  if (sample?.version !== 2 || !Number.isFinite(at)) return;
  const points = store.earnings || (store.earnings = []);
  const last = store.earningsLast || (store.earningsLast = {});
  const previous = points[points.length - 1];
  if (previous && at <= previous[0]) return;
  let loot = previous ? previous[1] : 0;
  let xp = previous ? previous[2] : 0;
  let known = false;
  for (const { name, startedAt, goldEarned, xpGained } of sample.characters || []) {
    if (!Number.isFinite(goldEarned) || !Number.isFinite(xpGained)) continue;
    known = true;
    const before = last[name];
    if (before && before[0] === startedAt) {
      loot += Math.max(0, goldEarned - before[1]);
      xp += Math.max(0, xpGained - before[2]);
    }
    last[name] = [startedAt, goldEarned, xpGained];
  }
  if (known) points.push([at, loot, xp]);
}

function thinEarnings(points, now = Date.now()) {
  const hour = (point) => Math.floor(point[0] / 3600000);
  return points.filter((point, index) => now - point[0] < EARNINGS_FULL_MS || index === points.length - 1
    || hour(points[index + 1]) !== hour(point)).slice(-EARNINGS_LIMIT);
}

function restoreEarnings(store, value) {
  const valid = Array.isArray(value?.earnings) ? value.earnings.filter((point) => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)) : [];
  store.earnings = valid;
  store.earningsLast = valid.length && value.earningsLast && typeof value.earningsLast === "object" ? value.earningsLast : {};
  for (const sample of store.samples) appendEarnings(store, sample);
  store.earnings = thinEarnings(store.earnings);
  return store;
}

const RANGE_HOURS = { "1h": 1, "6h": 6, "24h": 24, "7d": 168, "30d": 720, "1y": 8760, All: Infinity };

/** The fighters' counters of each session, oldest first. */
function sessionPoints(samples) {
  const sessions = new Map();
  for (const sample of Array.isArray(samples) ? samples : []) {
    const at = Date.parse(sample?.at);
    if (sample?.version !== 2 || !Number.isFinite(at)) continue;
    for (const character of sample.characters || []) {
      if (character.role === "merchant") continue;
      const key = `${character.name}\u0000${character.startedAt}`;
      if (!sessions.has(key)) sessions.set(key, []);
      sessions.get(key).push({ at, character });
    }
  }
  sessions.forEach((points) => points.sort((left, right) => left.at - right.at));
  return sessions;
}

/**
 * Kills by monster, items looted, damage, XP and loot gold by fighter since one moment. Counters
 * only grow within a session, so it is the last value minus the value at the start.
 */
function breakdownSince(sessions, since, now) {
  const result = { from: now, kills: {}, items: {}, damage: {}, xp: {}, loot: {} };
  const add = (target, end = {}, start = {}) => Object.entries(end).forEach(([name, value]) => {
    const before = Number(start[name]) || 0;
    const gain = value >= before ? value - before : value;
    if (gain > 0) target[name] = (target[name] || 0) + gain;
  });
  sessions.forEach((points) => {
    const end = points[points.length - 1];
    if (end.at < since) return;
    const startedAt = Number(end.character.startedAt) || Date.parse(end.character.startedAt);
    let start = null;
    for (const point of points) { if (point.at > since) break; start = point; }
    if (!start && !(startedAt >= since)) start = points[0];
    result.from = Math.min(result.from, start ? start.at : startedAt);
    add(result.kills, end.character.mobKills, start?.character.mobKills);
    add(result.items, end.character.itemCounts, start?.character.itemCounts);
    const name = end.character.name;
    const own = (read) => [{ [name]: read(end.character) || 0 }, { [name]: start ? read(start.character) || 0 : 0 }];
    add(result.damage, ...own((character) => character.damage?.[name]?.damage));
    add(result.xp, ...own((character) => character.xpGained));
    add(result.loot, ...own((character) => character.goldEarned));
  });
  return result;
}

function rangeBreakdowns(samples, now = Date.now()) {
  const sessions = sessionPoints(samples);
  return Object.fromEntries(Object.entries(RANGE_HOURS).map(([range, hours]) => [range, breakdownSince(sessions, hours === Infinity ? 0 : now - hours * 3600000, now)]));
}

/** What the Trio did since one moment. */
function monitorStatsReport(store, since, now = Date.now()) {
  return breakdownSince(sessionPoints(store?.samples), since, now);
}

/** Every sample for two days, one per ten minutes for seven days, then one per six hours. A session always keeps its first and last sample, so its totals stay whole. */
function thinSamples(samples, limit, now = Date.now()) {
  const slot = (at) => now - at < 2 * 86400000 ? at : Math.floor(at / (now - at < 7 * 86400000 ? 600000 : 21600000));
  const times = samples.map((sample) => Date.parse(sample.at));
  return samples.filter((sample, index) => slot(times[index + 1]) !== slot(times[index])
    || samples[index + 1].sessionKey !== sample.sessionKey || samples[index - 1]?.sessionKey !== sample.sessionKey).slice(-(limit + 1500));
}

function finishSteps(steps) {
  let step;
  do { step = steps.next(); } while (!step.done);
  return step.value;
}

function monitorStatsSummaries(store, sinces) {
  return finishSteps(summarySteps(store, sinces));
}

function monitorStatsSummary(store, since = 0) {
  return monitorStatsSummaries(store, [since])[0];
}

function* responseSteps(store, { now = Date.now(), monthStart } = {}) {
  const date = new Date(now);
  const month = Number.isFinite(monthStart) && monthStart <= now && now - monthStart <= 32 * 86400000
    ? monthStart : new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  const starts = { day: now - 86400000, week: now - 7 * 86400000, month,
    year: now - 365 * 86400000, all: 0 };
  const ranges = Object.keys(starts);
  const results = yield* summarySteps(store, ranges.map(range => starts[range]));
  const historyTotalsByRange = {};
  ranges.forEach((range, index) => { historyTotalsByRange[range] = results[index].totals; });
  const projection = results[results.length - 1];
  return { samples: projection.samples, historyTotalsByRange, sampleCount: projection.sampleCount,
    goldHistory: Array.isArray(store?.goldHistory) ? store.goldHistory : [],
    earnings: Array.isArray(store?.earnings) ? store.earnings : [],
    breakdowns: rangeBreakdowns(store?.samples, now) };
}

function monitorStatsResponse(store, options) {
  return finishSteps(responseSteps(store, options));
}

/** Keep the coordinator available for IPC while reducing historical counters. */
async function monitorStatsResponseAsync(store, options) {
  const steps = responseSteps(store, options);
  let deadline = performance.now() + 5;
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (performance.now() >= deadline) {
      await new Promise(setImmediate);
      deadline = performance.now() + 5;
    }
  }
}

module.exports = { monitorStatsResponseAsync, monitorStatsSummary, monitorStatsSummaries, monitorStatsResponse, appendEarnings, thinEarnings, restoreEarnings, rangeBreakdowns, monitorStatsReport, thinSamples };
