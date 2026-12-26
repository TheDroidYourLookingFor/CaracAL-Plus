"use strict";

const RADAR_TYPES = ["snowman", "icegolem", "franky", "crabxx", "phoenix", "grinch", "rudolph", "dragold", "mrpumpkin", "mrgreen", "pinkgoo", "wabbit", "tiger",
  "slenderman", "goldenbat", "cutebee", "mvampire", "fvampire", "stompy", "skeletor", "jr", "greenjr", "bscorpion"];
const RADAR_URL = "https://aldata.earthiverse.ca/monsters/" + RADAR_TYPES.join(",");

/** What other players' scripts saw of the bosses on every server, one row for each boss and server. Only what the window shows is passed on. */
function radarRows(list, now = Date.now()) {
  const rows = new Map();
  for (const entry of Array.isArray(list) ? list : []) {
    if (!entry || !RADAR_TYPES.includes(entry.type) || typeof entry.serverRegion !== "string" || typeof entry.serverIdentifier !== "string") continue;
    const seen = Date.parse(entry.lastSeen) || 0, respawn = Date.parse(entry.estimatedRespawn) || 0;
    if (!respawn && now - seen > 10 * 60000) continue;
    const row = { type: entry.type, region: entry.serverRegion.slice(0, 8), id: entry.serverIdentifier.slice(0, 8), live: !respawn, respawn: respawn || null, seen: seen || null,
      map: typeof entry.map === "string" ? entry.map.slice(0, 40) : null, level: Number(entry.level) || 1, hp: Number(entry.hp) || null, engaged: !!entry.target };
    const key = [row.type, row.region, row.id].join(), known = rows.get(key);
    if (!known || row.live && (!known.live || row.seen > known.seen)) rows.set(key, row);
  }
  return [...rows.values()];
}

/** Asks ALData once a minute at most and only while somebody looks. Nothing of ours is sent. */
function createBossRadar({ fetch_list, ttl = 60000, clock = Date.now }) {
  let cache = null, running = null;
  return () => {
    if (cache && clock() - cache.at < ttl) return Promise.resolve(cache);
    running = running || fetch_list(RADAR_URL).then((list) => { cache = { at: clock(), bosses: radarRows(list, clock()) }; return cache; })
      .catch((error) => { if (cache) return cache; throw error; }).finally(() => { running = null; });
    return running;
  };
}

module.exports = { createBossRadar, radarRows, RADAR_TYPES };
