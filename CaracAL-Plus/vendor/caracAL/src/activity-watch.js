"use strict";

const MOVE_WORTH_NOTING = 500;
const LOG_KEYS = [".TrioBase.activityLog", ".MerchantActivityLog.entries"];

/**
 * Keeps the activity history of every character on the server, whether a dashboard is open or not. Two sources: what a script notes in its own
 * log, with the script's time, and changes of status, target and place. A status that only counts on, small steps and the moment between two targets are not worth a line.
 */
module.exports = function activityWatch({ append, read, now = Date.now }) {
  const states = new Map();
  const logs = new Map();
  const without = (text) => String(text || "").replace(/\d+/g, "#");

  function note(name, message, at) {
    append(name, { message, time: new Date(at).toISOString() });
  }

  function observe(name, { status, target, map, x, y } = {}) {
    if (!name || !status || status === "Loading...") return;
    const place = map ? { map: String(map), x: Math.round(x) || 0, y: Math.round(y) || 0 } : null, last = states.get(name);
    if (!last) return void states.set(name, { status, target: target || "", place });
    const changes = [];
    if (without(status) !== without(last.status)) changes.push("status: " + status);
    if (target && target !== last.target) changes.push("target: " + target);
    if (place && (!last.place || place.map !== last.place.map || Math.hypot(place.x - last.place.x, place.y - last.place.y) > MOVE_WORTH_NOTING)) {
      changes.push(`location: ${place.map} (${place.x}, ${place.y})`);
      last.place = place;
    }
    Object.assign(last, { status, target: target || last.target });
    if (changes.length) note(name, changes.join(" · "), now());
  }

  /** The first look only finds the end of the log. After that everything newer is noted once, also entries of the same millisecond. */
  function follow(name) {
    for (const suffix of LOG_KEYS) {
      const key = name + suffix, raw = read(key), known = logs.get(key);
      if (!raw || known?.raw === raw) continue;
      let entries;
      try { const saved = JSON.parse(raw); entries = Array.isArray(saved) ? saved : saved?.entries; } catch { continue; }
      if (!Array.isArray(entries)) continue;
      const rows = entries.filter((entry) => entry?.message && Number.isFinite(entry.at));
      const newest = rows.reduce((best, entry) => entry.at > best.at || entry.at === best.at && Number(entry.id) > best.id ? { at: entry.at, id: Number(entry.id) || 0 } : best, { at: 0, id: 0 });
      if (known) for (const entry of rows) {
        if (entry.at > known.at || entry.at === known.at && Number(entry.id) > known.id) note(name, String(entry.message), entry.at);
      }
      logs.set(key, { raw, ...newest });
    }
  }

  function forget(name) {
    states.delete(name);
  }

  return { observe, follow, forget };
};
