"use strict";

const MOVE_WORTH_NOTING = 500;

/**
 * Keeps the activity history of every character on the server, whether a dashboard is open or not. This part
 * notes changes of status, target and place; the lines of the scripts' own logs come from farm-records.js. A status that only counts on, small steps and the moment between two targets are not worth a line.
 */
module.exports = function activityWatch({ append, now = Date.now }) {
  const states = new Map();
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

  function forget(name) {
    states.delete(name);
  }

  return { observe, forget };
};
