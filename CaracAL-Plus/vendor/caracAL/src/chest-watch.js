"use strict";

const SHOWN_AFTER_OPENING_MS = 1600;
const FORGOTTEN_AFTER_MS = 600000;
const LIMIT = 40;
const LOOT_LIMIT = 8;
const XP_COLOR = "#753D8C";

/** The chests one character can see. The game tells only the fighters about them, so a viewer has to get them from here. An opened one stays in the list for a moment, or the viewer would miss it. */
module.exports = function chestWatch(now = Date.now) {
  const chests = new Map();
  const gains = [];
  const number = (value) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null);

  function drop(data) {
    const x = number(data?.x), y = number(data?.y);
    if (!data?.id || x === null || y === null) return;
    chests.set(String(data.id), { id: String(data.id), x, y, map: String(data.map || ""), kind: /^[a-z0-9_]{1,24}$/.test(data.chest) ? data.chest : "chest3", at: now(), openedAt: 0 });
  }

  function opened(data) {
    const chest = chests.get(String(data?.id));
    if (!chest || chest.openedAt) return;
    const loot = (Array.isArray(data.items) ? data.items : []).filter((item) => typeof item?.name === "string" && /^[a-z0-9_]{1,32}$/i.test(item.name)).slice(0, LOOT_LIMIT).map((item) => [item.name, number(item.q) || 1, number(item.level) || 0]);
    Object.assign(chest, { openedAt: now(), bonus: Number(data.goldm) || undefined, gold: number(data.gold) || undefined, loot: loot.length ? loot : undefined });
  }

  /** The number that floats over somebody for a kill. The game sends it to him alone. */
  function floated(data, name) {
    const amount = data?.id === name && data.args?.c === XP_COLOR ? Number(/^\+(\d+)$/.exec(data.message)?.[1]) : 0;
    if (amount > 0) {
      if (gains.length === LIMIT) gains.shift();
      gains.push([Math.max(now(), (gains.at(-1)?.[0] || 0) + 1), amount]);
    }
  }

  /** What was gained a moment ago as [id, XP], for a viewer that shows every id once. Undefined when there is nothing. */
  function xp() {
    if (!gains.length) return;
    const cutoff = now() - SHOWN_AFTER_OPENING_MS;
    let expired = 0;
    while (expired < gains.length && gains[expired][0] <= cutoff) expired++;
    if (expired) gains.splice(0, expired);
    return gains.length ? gains.slice() : undefined;
  }

  /** Undefined when there is nothing to show, so an empty field costs nothing. */
  function list(map) {
    if (!chests.size) return;
    const at = now();
    for (const [id, chest] of chests) {
      if (chest.map !== map || chest.openedAt && at - chest.openedAt > SHOWN_AFTER_OPENING_MS || at - chest.at > FORGOTTEN_AFTER_MS) chests.delete(id);
    }
    if (!chests.size) return undefined;
    const shown = [];
    let skip = chests.size - LIMIT;
    for (const chest of chests.values()) {
      if (skip-- > 0) continue;
      const { id, x, y, kind, openedAt, bonus, gold, loot } = chest;
      shown.push({ id, x, y, kind, open: openedAt ? true : undefined, bonus, gold, loot });
    }
    return shown;
  }

  return { drop, opened, list, floated, xp };
};
