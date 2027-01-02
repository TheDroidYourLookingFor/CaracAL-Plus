"use strict";

const WINDOW_MS = 60000;
const SETTLE_MS = 15000;

/** Why a character whose attack is ready does not use it. Null while the attack is still cooling down. */
function idleReason(game, now) {
  const me = game.character, next = game.next_skill?.attack;
  if (!me || next && now < new Date(next).getTime() + 150) return null;
  if (me.rip) return "dead";
  if (me.s?.stunned || me.s?.fingered || me.s?.sleeping) return "stunned";
  if (me.c?.town || me.s?.transporting || me.transporting || game.smart?.moving) return "travelling";
  const target = game.entities?.[me.target];
  if (!target || target.dead || target.type !== "monster") return "no target";
  if (me.mp < (me.mp_cost || 0)) return "no mana";
  const gap = Math.hypot((me.real_x ?? me.x) - (target.real_x ?? target.x), (me.real_y ?? me.y) - (target.real_y ?? target.y));
  return gap > (me.range || 0) + 30 ? "out of range" : "waiting";
}

/** The share of the last minute in which the attack was in use, and what kept it waiting most of the rest. */
module.exports = function attackUptime(now = Date.now) {
  const used = [], idle = [];
  let since = now();
  const trim = (list, at) => { while (list.length && list[0].at <= at - WINDOW_MS) list.shift(); };
  return {
    timeout(data) {
      if (data?.name !== "attack" || data.reason || !(data.ms > 0) || data.ms > 10000) return;
      const at = now();
      used.push({ at, ms: data.ms });
      trim(used, at);
    },
    look(game) {
      const at = now(), why = idleReason(game, at);
      if (why) idle.push({ at, why });
      trim(idle, at);
    },
    read() {
      const at = now(), span = Math.min(WINDOW_MS, at - since);
      trim(used, at);
      trim(idle, at);
      if (span < SETTLE_MS) return null;
      const counts = {};
      for (const { why } of idle) counts[why] = (counts[why] || 0) + 1;
      const percent = Math.min(100, Math.round(used.reduce((sum, use) => sum + use.ms, 0) / span * 100));
      const why = percent < 95 && Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      return why ? { percent, why } : { percent };
    },
  };
};
module.exports.idleReason = idleReason;
