"use strict";

/** Observe completed game pings and scheduling lateness on the existing spectator timer. */
function characterLatency(intervalMs = 125) {
  const replies = [];
  const ticks = [];
  let previous;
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

/** Only report currently running characters. Use the host clock so browser clock skew cannot mark data stale. */
function latencyRows(reports, now = Date.now()) {
  return Array.from(reports, ([name, { at, sample }]) => {
    const elapsed = Math.max(0, now - at);
    const ageMs = sample.ageMs == null ? null : sample.ageMs + elapsed;
    return { name, ...sample, ageMs, stale: elapsed > 5000 || ageMs > 12000 };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = { characterLatency, latencyRows };
