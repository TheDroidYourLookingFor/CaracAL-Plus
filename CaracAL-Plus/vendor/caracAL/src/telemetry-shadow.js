"use strict";

const PAIRS = { xp: "xpEarned", gold: "lootGold", kills: "kills", damage: "damage" };

/**
 * Compares the totals kept by the server with those the scripts publish, over the same stretch of time. A new session of the script starts a new
 * stretch, and so does a total that goes back. Nothing here feeds a display; it only shows whether both agree.
 */
module.exports = function telemetryShadow({ clock = Date.now } = {}) {
  const bases = new Map();
  const results = {};

  function compare(name, own, legacy) {
    if (!own || !legacy || !(legacy.updatedAt > 0) || clock() - legacy.updatedAt > 60000) return;
    const theirs = Object.fromEntries(Object.entries(PAIRS).map(([field, other]) => [field, Number(legacy[other])]));
    const base = bases.get(name), reset = !base || base.epoch !== legacy.startedAt || Object.keys(PAIRS).some((field) => theirs[field] < base.theirs[field] || own[field] < base.own[field]);
    if (reset) {
      const items = legacy.itemTotals || {};
      bases.set(name, { epoch: legacy.startedAt, since: clock(), theirs, own: { ...own }, items: { ...items }, ownItems: { ...own.items } });
      return;
    }
    const row = results[name] = { minutes: Math.round((clock() - base.since) / 6000) / 10 };
    for (const field of Object.keys(PAIRS)) row[field] = { server: Math.round(own[field] - base.own[field]), script: Math.round(theirs[field] - base.theirs[field]) };
    const names = Object.keys(legacy.itemTotals || {}).filter((item) => legacy.itemTotals[item] !== base.items[item] || own.items[item] !== base.ownItems[item]);
    row.items = Object.fromEntries(names.map((item) => [item, [(own.items[item] || 0) - (base.ownItems[item] || 0), legacy.itemTotals[item] - (base.items[item] || 0)]]).filter(([, [a, b]]) => a !== b).slice(0, 20));
  }

  return { compare, results };
};
