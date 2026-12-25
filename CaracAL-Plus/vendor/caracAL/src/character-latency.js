"use strict";

/** Observe completed game pings and scheduling lateness on the existing spectator timer. */
function characterLatency(intervalMs = 125, startedAt) {
  const replies = [];
  const ticks = [];
  let previous = startedAt;
  let lastReply;
  let nextReport = 0;
  const round = value => Math.round(value * 10) / 10;

  function reset() {
    replies.length = 0;
    lastReply = undefined;
  }

  function reply(value, time = performance.now()) {
    if (!Number.isFinite(value) || value < 0) return;
    replies.push(value);
    if (replies.length > 40) replies.shift();
    lastReply = time;
  }

  function tick(time = performance.now()) {
    if (previous !== undefined) ticks.push({ time, delay: Math.max(0, time - previous - intervalMs) });
    previous = time;
    if (time < nextReport) return;
    nextReport = time + 1000;
    while (ticks.length && ticks[0].time <= time - 10000) ticks.shift();
    const count = replies.length;
    let total = 0, changes = 0, delay = 0, peak = 0;
    for (let i = 0; i < count; i++) {
      total += replies[i];
      if (i) changes += Math.abs(replies[i] - replies[i - 1]);
    }
    for (const sample of ticks) {
      delay += sample.delay;
      peak = Math.max(peak, sample.delay);
    }
    return {
      count,
      pingMs: count ? round(replies[count - 1]) : null,
      averageMs: count ? round(total / count) : null,
      jitterMs: count > 1 ? round(changes / (count - 1)) : null,
      ageMs: count ? Math.round(time - lastReply) : null,
      loopMs: ticks.length ? round(delay / ticks.length) : null,
      peakMs: ticks.length ? round(peak) : null,
    };
  }

  return { reset, reply, tick };
}

/** Retain actual loop observations across short worker lifetimes without carrying pings between realms. */
function recordLatency(reports, name, sample, at = Date.now()) {
  const previous = reports.get(name);
  const recent = (previous?.recent || []).filter(point => at - point.at < 120000);
  if (Number.isFinite(sample.loopMs)) recent.push({ at, loop: sample.loopMs, peak: sample.peakMs });
  reports.set(name, { at, sample, recent, offline: false });
}

function disconnectLatency(reports, name) {
  const report = reports.get(name);
  if (report) report.offline = true;
}

/** Use the host clock so browser clock skew cannot mark data stale. */
function latencyRows(reports, now = Date.now()) {
  const rows = [];
  for (const [name, { at, sample, recent, offline }] of reports) {
    const elapsed = Math.max(0, now - at);
    if (offline && elapsed > 120000) {
      reports.delete(name);
      continue;
    }
    const ageMs = sample.ageMs == null ? null : sample.ageMs + elapsed;
    const row = { name, ...sample, ageMs, stale: !!offline || elapsed > 5000 || ageMs > 12000 };
    if (offline) Object.assign(row, { offline: true, pingMs: null, averageMs: null, jitterMs: null, count: 0, ageMs: null });
    if (recent) {
      const points = recent.filter(p => now - p.at < 120000);
      row.reports = points.length;
      row.recentPeakMs = points.length ? Math.max(...points.map(p => p.peak)) : null;
      row.recentLoopMs = points.length ? Math.round(10 * points.reduce((sum, p) => sum + p.loop, 0) / points.length) / 10 : null;
      row.lastLoopAgeMs = points.length ? now - points.at(-1).at : null;
    }
    rows.push(row);
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = { characterLatency, latencyRows, recordLatency, disconnectLatency };
