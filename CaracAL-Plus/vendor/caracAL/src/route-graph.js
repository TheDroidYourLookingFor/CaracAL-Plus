"use strict";

const DOOR_REACH = 100, TRANSPORTER_REACH = 150;
const isBank = (name) => /^bank/.test(name);

/** How far one still has to walk until an exit can be used: a door counts with its size at its spawn, a transporter as a circle. */
function gapTo(place, x, y) {
  if (place.npc) return Math.max(0, Math.hypot(x - place.x, y - place.y) - TRANSPORTER_REACH);
  return Math.max(0, Math.hypot(Math.max(Math.abs(x - place.x) - place.width / 2, 0), Math.max(place.y - place.height - y, y - place.y, 0)) - DOOR_REACH);
}

/** Everything one can stand in front of to get from this map to that landing. */
function exitPlaces(G, name, target, spawn) {
  const map = G.maps[name], places = [];
  for (const door of map?.doors || []) {
    const at = map.spawns?.[door[6]];
    if (at && door[4] === target && (door[5] || 0) === spawn) {
      places.push({ x: at[0], y: at[1], width: door[2], height: door[3], lock: door[7] || (door[8] === "complicated" ? "complicated" : "") });
    }
  }
  return places;
}

/** The transporter NPC on a map, optionally verifying it serves the requested destination and spawn. */
function transporterOf(G, name, target, spawn) {
  const npc = (G.maps[name]?.npcs || []).find((entry) => entry.id === "transporter" && Array.isArray(entry.position));
  if (!npc) return null;
  if (target !== undefined) {
    const places = G.npcs?.transporter?.places;
    if (!places || places[target] !== (spawn || 0)) return null;
  }
  return { npc: true, x: npc.position[0], y: npc.position[1], lock: "" };
}

/** Server gate check for generated cave doors (is_door_close + can_use_door). */
function generatedDoorReachable(G, mapName, door, x, y, canMove) {
  const def = G?.maps?.[mapName];
  if (!def || !door) return false;
  const spawn = def.spawns?.[door[6]];
  const spawnClose = !!(spawn && Math.hypot(x - spawn[0], y - spawn[1]) < 40);
  const boxClose = Math.hypot(Math.max(Math.abs(x - door[0]) - door[2] / 2 - 13, 0), Math.max(door[1] - door[3] - y, y - 35 - door[1], 0)) < 40;
  if (!spawnClose && !boxClose) return false;
  if (typeof canMove !== "function") return true;
  if (spawnClose && canMove(x, y, spawn[0], spawn[1])) return true;
  if (!boxClose) return false;
  const hw = door[2] / 2, h = door[3];
  return [[0, 0], [-hw, 0], [hw, 0], [-hw, -h], [hw, -h], [0, -h]].some(([dx, dy]) => canMove(x, y, door[0] + dx, door[1] + dy));
}

function hashPush(sum, value) {
  if (typeof value === "string") {
    for (let i = 0; i < value.length; i++) sum = (sum * 31 + value.charCodeAt(i)) | 0;
    return sum;
  }
  if (typeof value === "boolean") return (sum * 31 + (value ? 1 : 0)) | 0;
  return (sum * 31 + (Math.round((Number(value) || 0) * 8) | 0)) | 0;
}

/** A compact topology fingerprint for one map: access flags, doors, spawns and transporter position. */
function mapTopologyVersion(G, name) {
  const map = G?.maps?.[name];
  if (!map) return 0;
  let sum = hashPush(17, name);
  sum = hashPush(sum, !!map.ignore);
  sum = hashPush(sum, !!map.instance);
  sum = hashPush(sum, !!map.mount);
  sum = hashPush(sum, map.event || "");
  sum = hashPush(sum, !!map.generated);
  for (const door of map.doors || []) for (let i = 0; i < 9; i++) sum = hashPush(sum, door[i]);
  for (const spawn of map.spawns || []) {
    sum = hashPush(sum, spawn[0]);
    sum = hashPush(sum, spawn[1]);
    sum = hashPush(sum, spawn[3] || 0);
  }
  const npc = transporterOf(G, name);
  if (npc) {
    sum = hashPush(sum, npc.x);
    sum = hashPush(sum, npc.y);
  }
  return sum;
}

/** A compact fingerprint for the global transporter destination table. */
function transporterVersion(G) {
  const places = G?.npcs?.transporter?.places;
  if (!places) return 0;
  let sum = 23;
  for (const name of Object.keys(places).sort()) {
    sum = hashPush(sum, name);
    sum = hashPush(sum, places[name]);
  }
  return sum;
}

/** A number that changes when a door, a landing, an access flag or a transporter target changes, also inside the same objects. */
function topologyVersion(G) {
  let sum = transporterVersion(G);
  for (const name of Object.keys(G?.maps || {}).sort()) {
    if (name.startsWith("zone_")) continue;
    sum = hashPush(sum, mapTopologyVersion(G, name));
  }
  return sum;
}

/**
 * All landings of the world and the exits between them, with the shortest walk that is possible between two of them. A walk that was planned
 * once replaces the straight line, so the longer it runs, the fewer ways have to be looked at. It holds a few hundred numbers.
 */
function createRouteGraph(G, ignored) {
  const nodes = new Map(), known = new Map(), exits = new Map();
  const nodeOf = (map, spawn) => {
    const id = map + ":" + spawn, at = G.maps[map]?.spawns?.[spawn];
    if (!nodes.has(id)) nodes.set(id, at ? { id, map, spawn, x: at[0], y: at[1], scatter: Number(at[3]) || 0 } : null);
    return nodes.get(id);
  };
  /** The exits of a map, one for each landing they lead to. */
  function exitsOf(name) {
    let list = exits.get(name);
    if (list) return list;
    list = [];
    if (name === "jail") {
      exits.set(name, list);
      return list;
    }
    const usable = (target) => target !== name && G.maps[target] && !G.maps[target].ignore && !ignored.includes(target) && !G.maps[target].instance;
    const seen = new Set();
    for (const door of G.maps[name]?.doors || []) {
      const spawn = door[5] || 0, id = door[4] + ":" + spawn;
      if (seen.has(id) || !usable(door[4]) || !nodeOf(door[4], spawn)) continue;
      seen.add(id);
      const places = exitPlaces(G, name, door[4], spawn).filter((place) => !place.lock || place.lock === "ulocked" || place.lock === "protected");
      if (places.length) {
        list.push({
          id: name + ">" + id,
          to: nodeOf(door[4], spawn),
          places,
          locked: Boolean(G.maps[door[4]]?.mount) && places.every((place) => place.lock === "ulocked"),
          guarded: places.every((place) => place.lock === "protected"),
        });
      }
    }
    const npc = transporterOf(G, name), targets = npc && G.npcs?.transporter?.places || {};
    for (const target in targets) {
      if (usable(target) && nodeOf(target, targets[target])) {
        list.push({ id: name + ">>" + target + ":" + targets[target], to: nodeOf(target, targets[target]), places: [npc], npc: true });
      }
    }
    if (name === "cyberland" && usable("main") && nodeOf("main", 0)) {
      list.push({ id: "cyberland=>main:0", to: nodeOf("main", 0), places: [], leave: true });
    }
    exits.set(name, list);
    return list;
  }
  const near = (exit, x, y) => {
    if (exit.leave) return 0;
    let best = Infinity;
    for (const place of exit.places) best = Math.min(best, gapTo(place, x, y));
    return best;
  };

  /** Remembers how long the walks between landings of a planned route really are. Returns its first and its last walk. */
  function learn(plot, from) {
    let at = from, node = null, walked = 0, first = null;
    for (const step of plot) {
      if (!step.transport && !step.town) { walked += Math.hypot(step.x - at.x, step.y - at.y); at = step; continue; }
      const target = step.town ? step.map + ":0" : step.map + ":" + (step.s || 0);
      const id = step.town ? "town" : step.leave ? at.map + "=>" + target : at.map + (step.npc ? ">>" : ">") + target;
      if (node && !step.town) known.set(node + "|" + id, Math.min(walked, known.get(node + "|" + id) ?? Infinity));
      first ||= { id, walked };
      node = target;
      walked = 0;
      at = step;
    }
    return { first, last: { node, walked } };
  }

  /**
   * The quickest order of maps if every walk that is not known yet were a straight line, and the time it cannot beat.
   * options: speed, seconds {town, door, npc}, near, avoid(map), unlocked, useTown(map), skip, noTransporter, protectedBlocked, first and last walks.
   */
  function cheapest(from, to, options) {
    const open = [], best = new Map(), { speed, seconds, first, last, skip } = options, banks = isBank(from.map) || isBank(to.map);
    const mapsOf = (entry) => {
      const maps = [];
      for (let cur = entry; cur; cur = cur.prev) if (maps[0] !== cur.node.map) maps.unshift(cur.node.map);
      if (maps[0] !== from.map) maps.unshift(from.map);
      return maps;
    };
    const reach = (node, cost, prev, edge) => {
      if (cost >= options.limit || cost >= (best.get(node.id)?.cost ?? Infinity)) return;
      const entry = { node, cost, prev, edge };
      best.set(node.id, entry);
      let i = open.length;
      open.push(entry);
      while (i > 0) { const up = (i - 1) >> 1; if (open[up].cost <= cost) break; open[i] = open[up]; i = up; }
      open[i] = entry;
    };
    const pop = () => {
      const top = open[0], end = open.pop();
      if (open.length) {
        let i = 0;
        for (;;) { let child = 2 * i + 1; if (child >= open.length) break; if (child + 1 < open.length && open[child + 1].cost < open[child].cost) child++; if (open[child].cost >= end.cost) break; open[i] = open[child]; i = child; }
        open[i] = end;
      }
      return top;
    };
    const visitedMap = (entry, target) => {
      if (target === from.map) return true;
      let count = 0;
      for (let cur = entry; cur; cur = cur.prev) {
        if (cur.node.map === target) {
          count++;
          if (count >= 1 && (cur === entry || !["mtunnel", "tunnel"].includes(entry?.node?.map))) return true;
        }
      }
      return false;
    };
    const leave = (map, x, y, cost, id, prev) => {
      for (const exit of exitsOf(map)) {
        const target = exit.to.map;
        if (options.avoid(target) || (target !== to.map && visitedMap(prev, target)) ||
            (exit.locked && !options.unlocked?.[target]) ||
            (exit.guarded && options.protectedBlocked && map === from.map) ||
            (exit.npc && options.noTransporter) || (exit.leave && !options.canLeave) ||
            (!banks && isBank(target))) continue;
        const walk = id ? known.get(id + "|" + exit.id) ?? near(exit, x, y) : first?.id === exit.id ? first.walked : near(exit, x, y);
        const stepCost = exit.npc ? seconds.npc : seconds.door;
        reach(exit.to, cost + walk / speed + stepCost, prev, { fromMap: map, toMap: target, spawn: exit.to.spawn, npc: !!exit.npc, leave: !!exit.leave });
      }
      const home = options.useTown(map) && nodeOf(map, 0);
      if (home && home.id !== id) reach(home, cost + seconds.town, prev, { fromMap: map, toMap: map, spawn: 0, town: true });
    };
    leave(from.map, from.x, from.y, 0, null, null);
    let result = null, total = options.limit;
    while (open.length) {
      const entry = pop(), { node, cost } = entry;
      if (cost >= total) break;
      if (best.get(node.id) !== entry) continue;
      if (node.map === to.map) {
        const directWalk = last?.node === node.id ? last.walked : Math.max(0, Math.hypot(node.x - to.x, node.y - to.y) - (options.near || 0));
        let finish = cost + directWalk / speed;
        const home = options.useTown(node.map) && nodeOf(node.map, 0);
        if (home && home.id !== node.id) {
          const scatter = 0.38 * (home.scatter || 0);
          const viaTown = cost + seconds.town + Math.max(0, Math.hypot(home.x - to.x, home.y - to.y) + scatter - (options.near || 0)) / speed;
          if (viaTown < finish) finish = viaTown;
        }
        if (finish < total && (!skip || !skip.has(mapsOf(entry).join()))) {
          total = finish;
          result = entry;
        }
      }
      leave(node.map, node.x, node.y, cost, node.id, entry);
    }
    if (!result) return null;
    const maps = mapsOf(result), edges = [];
    for (let cur = result; cur; cur = cur.prev) if (cur.edge) edges.unshift(cur.edge);
    return { seconds: total, maps, edges };
  }
  return { learn, cheapest, size: () => known.size };
}

module.exports = {
  createRouteGraph,
  topologyVersion,
  mapTopologyVersion,
  transporterVersion,
  exitPlaces,
  transporterOf,
  generatedDoorReachable,
  gapTo,
  DOOR_REACH,
  TRANSPORTER_REACH,
};
