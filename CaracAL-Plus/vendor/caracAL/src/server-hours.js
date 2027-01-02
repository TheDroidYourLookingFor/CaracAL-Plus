"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { monitorEventLoopDelay } = require("node:perf_hooks");
const { readSaved } = require("./saved-file");

const SPAN_MS = 30 * 60000;
const SPANS = 96;
const MB = 1048576;
const LEARN_MS = 90 * 60000;
const round = (value, digits = 1) => Number(value.toFixed(digits));

/**
 * Whether the memory that is left after cleaning up keeps growing since the last start. The lowest heap of each half hour is that floor; caches fill up in the
 * first ninety minutes, so those do not count. "rising" needs six later half hours that grow on the whole and by a fifth in total.
 */
function memoryTrend(rows) {
  const start = rows.map((row) => row.started).lastIndexOf(true), since = rows.slice(Math.max(0, start)), steady = since.filter((row) => row.at >= since[0].at + LEARN_MS);
  if (!since.length || steady.length < 6) return { verdict: "learning", hours: round(since.length / 2) };
  const middle = (steady.length - 1) / 2, mean = steady.reduce((sum, row) => sum + row.heap, 0) / steady.length;
  const slope = steady.reduce((sum, row, index) => sum + (index - middle) * (row.heap - mean), 0) / steady.reduce((sum, _, index) => sum + (index - middle) ** 2, 0), perHour = round(slope * 2, 2);
  const third = Math.max(2, Math.floor(steady.length / 3)), lowest = (part) => Math.min(...part.map((row) => row.heap)), growth = lowest(steady.slice(-third)) / Math.max(1, lowest(steady.slice(0, third)));
  return { verdict: growth > 1.2 && perHour > 1 ? "rising" : "steady", perHour, hours: round(steady.length / 2) };
}

/** What the server process needed in each half hour of the last two days: processor, memory, the longest stand-still, and the memory of the characters' processes. */
module.exports = function serverHours({ file, teamRss = () => 0, clock = Date.now, usage = () => ({ cpu: process.cpuUsage(), memory: process.memoryUsage() }), delay = monitorEventLoopDelay({ resolution: 100 }) }) {
  const rows = (readSaved(file, Array.isArray, clock) || []).filter((row) => Number.isFinite(row?.at)).slice(-SPANS);
  let before = null, started = true;
  delay.enable?.();

  function look() {
    const at = clock(), { cpu, memory } = usage(), used = cpu.user + cpu.system, span = Math.floor(at / SPAN_MS) * SPAN_MS;
    const share = before && at > before.at ? (used - before.used) / 10 / (at - before.at) : null, stall = Number.isFinite(delay.max) ? Math.max(0, delay.max / 1e6 - 100) : 0;
    before = { at, used };
    delay.reset?.();
    let row = rows[rows.length - 1];
    if (row?.at !== span || started) {
      if (row?.at !== span) rows.push(row = { at: span, looks: 0, cpu: 0, heap: Infinity, rss: 0, stall: 0, team: 0 });
      if (started) Object.assign(row, { started: true, heap: Infinity });
      started = false;
      if (rows.length > SPANS) rows.splice(0, rows.length - SPANS);
      if (rows.length > 1) save();
    }
    if (share !== null) { row.cpu = round((row.cpu * row.looks + share) / (row.looks + 1), 2); row.looks++; }
    row.heap = round(Math.min(row.heap, memory.heapUsed / MB));
    row.rss = round(Math.max(row.rss, memory.rss / MB));
    row.stall = Math.round(Math.max(row.stall, stall));
    row.team = Math.round(Math.max(row.team, Number(teamRss()) || 0));
  }

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(rows.filter((row) => Number.isFinite(row.heap))), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
  }

  return { look, save, read: () => ({ spanMs: SPAN_MS, rows: rows.filter((row) => Number.isFinite(row.heap)), trend: rows.length ? memoryTrend(rows) : null }) };
};
module.exports.memoryTrend = memoryTrend;
