"use strict";

const SHOWN_AFTER_OPENING_MS = 1600;
const FORGOTTEN_AFTER_MS = 600000;
const LIMIT = 40;

/** The chests one character can see. The game tells only the fighters about them, so a viewer has to get them from here. An opened one stays in the list for a moment, or the viewer would miss it. */
module.exports = function chestWatch(now = Date.now) {
  const chests = new Map();
  const number = (value) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null);

  function drop(data) {
    const x = number(data?.x), y = number(data?.y);
    if (!data?.id || x === null || y === null) return;
    chests.set(String(data.id), { id: String(data.id), x, y, map: String(data.map || ""), kind: /^[a-z0-9_]{1,24}$/.test(data.chest) ? data.chest : "chest3", at: now(), openedAt: 0 });
  }

  function opened(data) {
    const chest = chests.get(String(data?.id));
    if (chest && !chest.openedAt) Object.assign(chest, { openedAt: now(), bonus: Number(data.goldm) || undefined });
  }

  /** Undefined when there is nothing to show, so an empty field costs nothing. */
  function list(map) {
    for (const [id, chest] of chests) {
      if (chest.map !== map || chest.openedAt && now() - chest.openedAt > SHOWN_AFTER_OPENING_MS || now() - chest.at > FORGOTTEN_AFTER_MS) chests.delete(id);
    }
    if (!chests.size) return undefined;
    return [...chests.values()].slice(-LIMIT).map(({ id, x, y, kind, openedAt, bonus }) => ({ id, x, y, kind, open: openedAt ? true : undefined, bonus }));
  }

  return { drop, opened, list };
};
