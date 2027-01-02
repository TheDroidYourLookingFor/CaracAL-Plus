"use strict";

const WINDOW_MS = 60000;
const SETTLE_MS = 15000;
const LONGEST_MS = 20000;
const LOOK_LIMIT_MS = 5000;

/** Why a character whose attack is ready does not use it. Null while the attack is still cooling down. */
function idleReason(game, now) {
  const me = game.character, next = game.next_skill?.attack;
  if (!me || next && now < new Date(next).getTime()) return null;
  if (me.rip) return "dead";
  if (me.s?.stunned || me.s?.fingered || me.s?.sleeping) return "stunned";
  if (me.c?.town || me.s?.transporting || me.transporting || game.smart?.moving) return "travelling";
  const target = game.entities?.[me.target];
  if (!target || target.dead || target.type !== "monster") return "no target";
  if (me.mp < (me.mp_cost || 0)) return "no mana";
  const gap = Math.hypot((me.real_x ?? me.x) - (target.real_x ?? target.x), (me.real_y ?? me.y) - (target.real_y ?? target.y));
  return gap > (me.range || 0) + 30 ? "out of range" : "waiting";
}

/** How much of a stretch of time is covered by spans that are sorted by their start. Spans that lie over each other count once. */
function covered(spans, from, to) {
  let sum = 0, at = from;
  for (const span of spans) {
    if (span.from >= to) break;
    const end = Math.min(span.to, to), start = Math.max(span.from, at);
    if (end > start) { sum += end - start; at = end; }
  }
  return sum;
}

/**
 * The share of the last minute in which the attack was really in use, and what kept it waiting for the rest. Only time that has passed counts: a cooldown that was just
 * started adds nothing yet. The extra wait the game puts on an attack after a door is no use of it. `totals` adds the lost time up since the process started.
 */
module.exports = function attackUptime(now = Date.now) {
  const used = [], penalties = [], idle = [], totals = { since: now(), ms: 0, used: 0, lost: {} };
  const since = totals.since;
  let looked = since;
  const trim = (list, at) => { while (list.length && list[0].to <= at - WINDOW_MS) list.shift(); };
  return {
    timeout(data) {
      const at = now(), last = used[used.length - 1];
      if (data?.name !== "attack" || !Number.isFinite(data.ms) || data.ms > LONGEST_MS) return;
      if (data.reason) {
        if (last && last.to > at) last.to = Math.max(at, at + data.ms);
        return;
      }
      if (!(data.ms > 0)) return;
      const penalty = Math.max(0, Math.min(data.ms, Number(data.penalty) || 0));
      if (last && last.to > at) last.to = at;
      used.push({ from: at, to: at + data.ms - penalty });
      if (penalty) penalties.push({ from: at + data.ms - penalty, to: at + data.ms });
      trim(used, at);
      trim(penalties, at);
    },
    look(game) {
      const at = now(), from = Math.max(looked, at - LOOK_LIMIT_MS), busy = covered(used, from, at), rest = at - from - busy;
      if (at <= from) return;
      looked = at;
      totals.ms += at - from;
      totals.used += busy;
      if (rest > 0) {
        const closed = Math.min(rest, covered(penalties, from, at)), why = idleReason(game, at) || "waiting";
        for (const [reason, ms] of [["map change", closed], [why, rest - closed]]) if (ms > 0) {
          idle.push({ from, to: at, why: reason, ms });
          totals.lost[reason] = (totals.lost[reason] || 0) + ms;
        }
      }
      trim(idle, at);
    },
    read() {
      const at = now(), start = Math.max(since, at - WINDOW_MS), span = at - start;
      trim(used, at);
      trim(penalties, at);
      trim(idle, at);
      if (span < SETTLE_MS) return null;
      const lost = {};
      for (const { from, to, why, ms } of idle) lost[why] = (lost[why] || 0) + ms * (to - Math.max(from, start)) / (to - from);
      const percent = Math.round(covered(used, start, at) / span * 100), why = percent < 95 && Object.keys(lost).sort((a, b) => lost[b] - lost[a])[0];
      return why ? { percent, why } : { percent };
    },
    totals: () => ({ since: totals.since, ms: Math.round(totals.ms), used: Math.round(totals.used), lost: Object.fromEntries(Object.entries(totals.lost).map(([why, ms]) => [why, Math.round(ms)])) }),
  };
};
module.exports.idleReason = idleReason;
