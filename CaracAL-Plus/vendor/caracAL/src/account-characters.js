"use strict";

const FIELDS = ["name", "level", "q", "stat_type", "p", "l", "price", "b"];

const item = (raw) => {
  if (!raw || typeof raw !== "object" || typeof raw.name !== "string" || raw.name === "placeholder") return null;
  const kept = Object.fromEntries(FIELDS.filter((key) => raw[key] !== undefined && raw[key] !== null).map((key) => [key, raw[key]]));
  if (raw.name === "cxjar" && typeof raw.data === "string") kept.data = raw.data;
  return kept;
};

/** What the page needs of the game's own saved profile of a character. */
function trimProfile(reply, name) {
  const profile = reply && reply.success === true && reply.profile;
  if (!profile || profile.name !== name) throw new Error("The game did not return this character");
  return {
    name, class: profile.class, level: Number(profile.level) || 0, online: profile.online === true, gold: Number(profile.gold) || 0,
    map: profile.map || null, savedAt: profile.synchronized_at || null,
    equipment: Object.fromEntries(Object.entries(profile.equipment || {}).filter(([slot]) => !/^trade/.test(slot)).map(([slot, raw]) => [slot, item(raw)])),
    inventory: (Array.isArray(profile.inventory) ? profile.inventory : []).map(item),
  };
}

/** Reads saved characters from the game, also when they are offline. It only reads, and asks at most once in 20 seconds. */
function createProfileReader(fetch_remote, session, clock = Date.now) {
  const cache = new Map();
  return function read(name) {
    const known = cache.get(name);
    if (known && clock() - known.at < 20000) return known.value;
    const value = (async () => {
      const response = await fetch_remote("https://adventure.land/api/mainframe_get_character", {
        method: "POST",
        headers: { Cookie: "auth=" + session(), "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ character: name }),
      });
      if (!response.ok) throw new Error("The game answered HTTP " + response.status);
      return trimProfile(await response.json(), name);
    })();
    cache.set(name, { at: clock(), value });
    value.catch(() => cache.delete(name));
    return value;
  };
}

module.exports = { createProfileReader, trimProfile };
