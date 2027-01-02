"use strict";

const LOOK_LIMIT_MS = 5000;
const LABELS = 40;

/** How long the merchant spent on which job since the process started. Looked at on the process's own timer; the script names the job (`caracalGoldJob`), and without one he waits. */
module.exports = function jobTime(now = Date.now) {
  const totals = { ms: 0, used: 0, lost: {} };
  let looked = now();
  return {
    look(game) {
      const at = now(), ms = Math.min(at - looked, LOOK_LIMIT_MS), named = String(game.caracalGoldJob || "").slice(0, 29);
      looked = at;
      if (!(ms > 0)) return;
      const label = game.character?.rip ? "Dead" : !named ? "Waiting" : Object.hasOwn(totals.lost, named) || Object.keys(totals.lost).length < LABELS ? named : "Other";
      totals.ms += ms;
      if (label !== "Waiting" && label !== "Dead") totals.used += ms;
      totals.lost[label] = (totals.lost[label] || 0) + ms;
    },
    totals: () => ({ ms: totals.ms, used: totals.used, lost: { ...totals.lost } }),
  };
};
