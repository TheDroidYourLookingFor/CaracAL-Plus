const DEFAULT_IGNORE_MAPS = [
  "cgallery",
  "d2",
  "d_e",
  "duelland",
  "shellsisland",
  "ship0",
  "test",
  "old_bank",
  "old_main",
  "original_main",
  "resort",
  "resort_e",
];

let pathfinderModule = null;
let loadAttempted = false;
let preparedG = null;
const zones = new Map();
const wallVersions = new Map();
const DOOR_REACH = 100;
let lastPrepareError = null;

function loadPathfinder() {
  if (loadAttempted) return pathfinderModule;
  loadAttempted = true;
  try {
    pathfinderModule = require("alpathfinder");
  } catch (err) {
    lastPrepareError = err;
    pathfinderModule = null;
  }
  return pathfinderModule;
}

function ensurePrepared(G) {
  const pf = loadPathfinder();
  if (!pf || !G || !G.maps || !G.geometry) return null;
  if (preparedG === G) return pf;
  try {
    preparedG = null;
    zones.clear();
    pf.prepare(G, DEFAULT_IGNORE_MAPS);
    wallVersions.clear();
    for (const name of Object.keys(G.maps)) {
      if (!DEFAULT_IGNORE_MAPS.includes(name) && !name.startsWith("zone_")) wallVersions.set(name, wallVersion(G.geometry[name]));
    }
    preparedG = G;
    lastPrepareError = null;
    return pf;
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
}

function wallVersion(geometry) {
  return { geometry, x: geometry?.x_lines, y: geometry?.y_lines,
    nx: geometry?.x_lines?.length, ny: geometry?.y_lines?.length, version: geometry?.version };
}

function sameWalls(old, geometry) {
  return old && old.geometry === geometry && old.version === geometry?.version &&
    old.x === geometry?.x_lines && old.y === geometry?.y_lines &&
    old.nx === geometry?.x_lines?.length && old.ny === geometry?.y_lines?.length;
}

/** Call when editing coordinates in place without replacing a line array or bumping the geometry version. */
function invalidateWalls(name) {
  if (wallVersions.has(name)) wallVersions.set(name, null);
  if (zones.has(name)) zones.set(name, null);
}

/** Generated maps that the game has thrown away leave the planner as well. */
function retireZones(pf, G) {
  for (const name of zones.keys()) {
    if (G.maps[name] && G.geometry[name]) continue;
    pf.removeMap(name);
    zones.delete(name);
  }
}

/** Generated maps change from visit to visit: the planner must know today's walls before any point on them is judged. False when it cannot. */
function readyZones(pf, G, ...names) {
  for (const name of new Set(names)) {
    if (!name.startsWith("zone_")) continue;
    const old = zones.get(name);
    if (old && sameWalls(old, G.geometry[name]) && old.map === G.maps[name]) continue;
    if (!G.maps[name] || !G.geometry[name]) return false;
    try {
      if (!pf.prepareMap(G, name)) return false;
    } catch (error) {
      lastPrepareError = error;
      return false;
    }
    zones.set(name, { ...wallVersion(G.geometry[name]), map: G.maps[name] });
  }
  return true;
}

/** Lets go of the game data of a session that ended, unless a newer one is in use already. */
function releaseGameData(G) {
  if (!G || preparedG !== G) return false;
  for (const name of zones.keys()) {
    try { pathfinderModule?.removeMap?.(name); } catch (_) {}
  }
  zones.clear();
  wallVersions.clear();
  preparedG = null;
  lastPrepareError = null;
  return true;
}

/** The game adds the walls of its scenery to the maps after they were loaded here: such a map is loaded again. */
function refreshWalls(pf, G) {
  for (const [name, old] of wallVersions) {
    const geometry = G.geometry[name];
    if (sameWalls(old, geometry)) continue;
    try {
      if (!pf.prepareMap(G, name)) throw new Error("Could not refresh map " + name);
    } catch (error) {
      lastPrepareError = error;
      return false;
    }
    wallVersions.set(name, wallVersion(geometry));
    lastPrepareError = null;
  }
  return true;
}

/**
 * The server opens a door from 112 px, the planner walks up to 40: the walk ends at the first point from which the door can be used.
 * The distance is measured like on the server, from the size of the door placed at its spawn.
 */
function stopAtDoorReach(plot, from, G) {
  const result = [];
  let start = from;
  let walk = [];
  for (const step of plot) {
    if (!step.transport && !step.town) { walk.push(step); continue; }
    const map = G.maps[start.map];
    const doors = step.transport ? (map?.doors || []).filter(door => door[4] === step.map && (door[5] || 0) === (step.s || 0) && map.spawns?.[door[6]]) : [];
    const reached = (x, y) => doors.some(door => {
      const [doorX, doorY] = map.spawns[door[6]];
      return Math.hypot(Math.max(Math.abs(x - doorX) - door[2] / 2, 0), Math.max(doorY - door[3] - y, y - doorY, 0)) <= DOOR_REACH;
    });
    let at = start;
    if (doors.length && reached(at.x, at.y)) walk = [];
    for (let i = 0; doors.length && i < walk.length; i++) {
      const length = Math.hypot(walk[i].x - at.x, walk[i].y - at.y);
      const end = walk[i];
      if (!doors.some(door => {
        const [x, y] = map.spawns[door[6]];
        return Math.min(at.x, end.x) <= x + door[2] / 2 + DOOR_REACH &&
          Math.max(at.x, end.x) >= x - door[2] / 2 - DOOR_REACH &&
          Math.min(at.y, end.y) <= y + DOOR_REACH && Math.max(at.y, end.y) >= y - door[3] - DOOR_REACH;
      })) {
        at = end;
        continue;
      }
      const inside = d => reached(at.x + (end.x - at.x) * d / length, at.y + (end.y - at.y) * d / length);
      let gone = 0;
      if (doors.length === 1 && reached(end.x, end.y)) {
        let high = Math.ceil(length / 4);
        while (gone < high) {
          const mid = Math.floor((gone + high) / 2);
          if (inside(mid * 4)) high = mid;
          else gone = mid + 1;
        }
        gone *= 4;
      } else {
        while (gone < length && !inside(gone)) gone += 4;
      }
      if (gone < length) {
        walk = walk.slice(0, i).concat({ map: start.map, x: at.x + (walk[i].x - at.x) * gone / length, y: at.y + (walk[i].y - at.y) * gone / length });
        break;
      }
      at = walk[i];
    }
    result.push(...walk, step);
    walk = [];
    start = step;
  }
  return result.concat(walk);
}

/** Prepare geometry once the game has applied scenery collisions, skipping short-lived Ponty visits. */
function warmPathfinder(G, storage, name) {
  try {
    const sweep = JSON.parse(storage?.getItem(name + ".MerchantPontyServerCycle.state") || "null");
    if (["checking", "switching"].includes(sweep?.phase) && Date.now() - sweep.startedAt < 1800000) return false;
  } catch (_) {}
  return Boolean(ensurePrepared(G));
}

const LEAVE_MAPS = ["cyberland", "jail"];
const transporterSteps = new WeakSet();

/** The planner's route as steps of the game's own route queue. A "leave" step is only possible on LEAVE_MAPS. */
function convertNodesToSmartPlot(nodes, startMap) {
  if (!Array.isArray(nodes) || !nodes.length) return null;
  const plot = [];
  let map = startMap;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n || typeof n.map !== "string" || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
    if (i === 0 && n.method === "move") {
      map = n.map;
      plot.push({ map: n.map, x: n.x, y: n.y });
      continue;
    }
    if (n.method === "enter" || n.method === "leave" && !LEAVE_MAPS.includes(map)) return null;
    map = n.map;
    if (n.method === "leave") {
      plot.push({ map: n.map, x: n.x, y: n.y, transport: true, leave: true });
    } else if (n.method === "town") {
      plot.push({ map: n.map, x: n.x, y: n.y, town: true });
    } else if (n.method === "door" || n.method === "transport") {
      const step = { map: n.map, x: n.x, y: n.y, transport: true };
      if (n.method === "transport") transporterSteps.add(step);
      if (Number.isFinite(n.spawn)) step.s = n.spawn;
      plot.push(step);
    } else {
      plot.push({ map: n.map, x: n.x, y: n.y });
    }
  }
  return plot.length ? plot : null;
}

const TOWN_SECONDS = 3 + 0.2;
const DOOR_SECONDS = 0.812;
const TRANSPORT_SECONDS = 3.2;

function townSeconds(options) {
  const seconds = options?.townSeconds;
  return Number.isFinite(seconds) && seconds >= 3 && seconds <= 8 ? seconds : TOWN_SECONDS;
}

function doorSeconds(options) {
  const seconds = options?.doorSeconds;
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 5 ? seconds : DOOR_SECONDS;
}

function townAllowed(map, options, G) {
  return options?.useTown !== false && map !== "jail" && !map.startsWith("zone_") &&
    !G.maps[map]?.event && !G.maps[map]?.generated && !(options?.targets > 5);
}

/** Use observed times if available. Keep the game's three-second Town cast and the planner's distinct transporter cost. */
function routeSeconds(plot, from, speed, options) {
  let at = from, seconds = 0;
  for (const step of plot) {
    seconds += step.town ? townSeconds(options) : step.transport ?
      transporterSteps.has(step) ? TRANSPORT_SECONDS : doorSeconds(options) :
      Math.hypot(step.x - at.x, step.y - at.y) / speed;
    at = step;
  }
  return seconds;
}

/**
 * The fastest route. Through Cyberland one gets to the middle of the first town without a Town cast, which is only planned for a caller
 * that can send the "leave" command (canLeave), and only taken when it saves time.
 */
function computeSmartPlot(from, to, options, G) {
  if (typeof options?.reportRoute !== "function") return selectSmartPlot(from, to, options, G);
  const report = { slowest: -1, reason: "" };
  const plot = selectSmartPlot(from, to, options, G, report);
  report.maps = plot ? [from.map, ...plot.filter(s => s.transport).map(s => s.map)] : [];
  report.ownSeconds = plot ? routeSeconds(plot, from, Number(options.speed) || 50, options) : null;
  report.seconds ??= report.ownSeconds;
  report.reason ||= !plot ? (lastPrepareError ? "map refresh failed" : "no route") :
    plot.some(s => s.town) ? "Town" : report.maps.length > 1 ? "map crossing" : "walk";
  options.reportRoute(report);
  return plot;
}

function selectSmartPlot(from, to, options, G, report) {
  if (!from || !to || !G?.maps) return null;
  if (from.map !== to.map && LOCKED_MAPS.includes(to.map) && G.maps[to.map]?.mount &&
      !options?.unlocked?.[to.map]) {
    if (report) report.reason = "locked: " + to.map;
    return null;
  }
  const speed = Number(options?.speed) > 0 ? Number(options.speed) : 50;
  const pf = ensurePrepared(G);
  if (!pf) return null;
  if (zones.size) retireZones(pf, G);
  if (!refreshWalls(pf, G)) return null;
  const maps = options?.routeMaps;
  if (Array.isArray(maps) && validCorridor(maps, from, to, G)) {
    const restricted = corridorSettings(options, maps, G);
    let aligned = plotWithWaypoint(from, to, restricted, G, speed);
    if (options.routeDoor) aligned = matchExit(aligned, options.routeDoor, from, to, restricted, G) || aligned;
    if (aligned && !maps.some((m, i) => i >= 2 && maps[i - 2] === m)) return aligned;
    const shortcut = aligned || viaShortcut(from, to, restricted, G, speed);
    options = { ...options, routeMaps: undefined, waypoint: undefined };
    if (shortcut) {
      const free = fastestIndependentPlot(from, to, options, G, speed);
      if (!free) return shortcut;
      const exit = maps[2] === from.map && shortcut.find(s => s.transport && s.map === from.map);
      if (exit && Math.hypot(exit.x - from.x, exit.y - from.y) <= DOOR_REACH) return free;
      return routeSeconds(shortcut, from, speed, options) <= routeSeconds(free, from, speed, options) + SHORTCUT_PATIENCE_SECONDS ? shortcut : free;
    }
  } else if (maps) {
    options = { ...options, routeMaps: undefined, waypoint: undefined };
  }
  const direct = plotWithWaypoint(from, to, options, G, speed);
  if (!direct || !options?.peers?.length || from.map === to.map ||
      (from.in && from.in !== from.map) || (to.in && to.in !== to.map)) return direct;
  return teamPlot(from, to, options, G, speed, direct, report);
}

function validCorridor(maps, from, to, G) {
  return maps.length >= 2 && maps.length <= 12 && maps[0] === from.map && maps.at(-1) === to.map &&
    maps.every((m, i) => typeof m === "string" && G.maps[m] && !m.startsWith("zone_") &&
      (maps.indexOf(m) === i || (i === maps.indexOf(m) + 2 && maps[i - 1] !== m)));
}

const SHORTCUT_PATIENCE_SECONDS = 4;

/**
 * A route through a tunnel can revisit its starting map. Avoiding other maps alone cannot force the tunnel, so the way is planned to its door
 * and on from behind it. Whoever has already come out of it is not sent back: the caller compares with the free route.
 */
function viaShortcut(from, to, options, G, speed) {
  const maps = options.routeMaps;
  const i = maps.findIndex((m, n) => n >= 2 && m === maps[n - 2]);
  if (i < 2) return null;
  const tunnel = maps[i - 1];
  if (LOCKED_MAPS.includes(tunnel) && !options.unlocked?.[tunnel]) return null;
  let best = null, seconds = Infinity;
  for (const door of G.maps[maps[i - 2]].doors || []) {
    if (door[4] !== tunnel || door[7]) continue;
    const spawn = G.maps[tunnel].spawns?.[door[5] || 0];
    if (!spawn) continue;
    const entry = { map: tunnel, x: spawn[0], y: spawn[1] };
    const first = computeRoute(from, entry, { ...options, routeMaps: maps.slice(0, i), getWithin: 0 }, G);
    if (!first?.length || first.at(-1).x !== entry.x || first.at(-1).y !== entry.y) continue;
    const rest = computeRoute(entry, to, { ...options, routeMaps: maps.slice(i - 1), canStep: undefined }, G);
    if (!rest?.length) continue;
    const route = first.concat(rest);
    const cost = routeSeconds(route, from, speed, options);
    if (cost < seconds) { seconds = cost; best = route; }
  }
  return best;
}

function corridorSettings(options, maps, G) {
  const avoidMaps = Object.keys(G.maps).filter(map => !maps.includes(map));
  if (options.avoidMaps) avoidMaps.push(...options.avoidMaps);
  return { ...options, avoidMaps, routeMaps: maps };
}

/** WASM 0.8.0 may stop after a clear walk when Town is disabled. Probe only door pairs whose lower bound can improve it. */
function doorShortcut(from, to, options, G, speed, seconds) {
  const budget = (seconds - 2 * doorSeconds(options)) * speed;
  if (budget <= 0 || options?.routeMaps || from.map.startsWith("zone_") ||
      (from.in && from.in !== from.map) || (to.in && to.in !== to.map)) return null;
  const map = G.maps[from.map];
  let best = null, tried;
  for (const door of map?.doors || []) {
    const next = door[4];
    if (door[7] || next === from.map || tried?.has(next) || !G.maps[next]?.doors ||
        options?.avoidMaps?.includes(next) || DEFAULT_IGNORE_MAPS.includes(next)) continue;
    const entry = map.spawns?.[door[6]];
    if (!entry) continue;
    const walk = Math.max(0, Math.hypot(Math.max(0, Math.abs(from.x - entry[0]) - door[2] / 2),
      Math.max(0, entry[1] - door[3] - from.y, from.y - entry[1])) - DOOR_REACH);
    if (walk >= budget || !G.maps[next].doors.some(back => {
      const exit = map.spawns[back[5] || 0];
      return back[4] === from.map && !back[7] && exit &&
        walk + Math.max(0, Math.hypot(to.x - exit[0], to.y - exit[1]) - (options?.getWithin || 0)) < budget;
    })) continue;
    (tried ||= new Set()).add(next);
    const settings = corridorSettings({ ...options, useTown: false }, [from.map, next, from.map], G);
    const plot = viaShortcut(from, to, settings, G, speed);
    if (!plot) continue;
    const cost = routeSeconds(plot, from, speed, options);
    if (cost < seconds) { best = plot; seconds = cost; }
  }
  return best;
}

/** Compare each member's preferred corridor by the last arrival, then by total travel time. */
function teamPlot(from, to, options, G, speed, direct, report) {
  const members = [{ from, speed, options, plot: direct, index: -1 }];
  for (const [index, peer] of options.peers.slice(0, 2).entries()) {
    if (peer.map !== from.map || peer.in !== from.in || !Number.isFinite(peer.x) ||
        !Number.isFinite(peer.y) || !(peer.speed > 0)) continue;
    const settings = { speed: peer.speed, useTown: peer.useTown === true, canLeave: options.canLeave,
      avoidMaps: options.avoidMaps, getWithin: options.getWithin,
      townSeconds: options.townSeconds, doorSeconds: options.doorSeconds };
    const plot = fastestIndependentPlot(peer, to, settings, G, peer.speed);
    if (!plot) return direct;
    members.push({ from: peer, speed: peer.speed, options: settings, plot, index });
  }
  const choices = new Map();
  function candidate(plot, maps) {
    const i = plot.findIndex(step => step.transport);
    const step = plot[i], previous = plot[i - 1];
    const door = [step?.s || 0, previous?.x, previous?.y];
    const key = maps.join(">") + ":" + door[0];
    if (!choices.has(key) || !Number.isFinite(choices.get(key).door[1])) choices.set(key, { maps, door });
    return key;
  }
  for (const member of members) {
    const maps = [from.map, ...member.plot.filter(s => s.transport).map(s => s.map)];
    if (!validCorridor(maps, from, to, G)) return direct;
    member.key = candidate(member.plot, maps);
  }
  if (choices.size > 1) {
    const center = { ...from, x: 0, y: 0 };
    for (const member of members) {
      center.x += member.from.x / members.length;
      center.y += member.from.y / members.length;
    }
    const probe = computeRoute(center, to, { ...options, canStep: undefined, useTown: members.every(m => m.options.useTown) }, G);
    if (probe) {
      const maps = [from.map, ...probe.filter(s => s.transport).map(s => s.map)];
      if (validCorridor(maps, from, to, G)) candidate(probe, maps);
    }
  }
  if (choices.size < 2 && !report) return direct;
  let best = direct, last = Infinity, total = Infinity;
  for (const [key, { maps, door }] of choices) {
    let lead, slowest = 0, sum = 0, slowIndex = -1;
    for (const member of members) {
      const settings = member.key === key ? null : corridorSettings(member.options, maps, G);
      let plot = !settings ? member.plot : fastestIndependentPlot(member.from, to, settings, G, member.speed) ||
        viaShortcut(member.from, to, settings, G, member.speed);
      if (plot && settings && (plot.find(step => step.transport)?.s || 0) !== door[0]) {
        plot = matchExit(plot, door, member.from, to, settings, G);
      }
      if (!plot) { slowest = Infinity; break; }
      const seconds = routeSeconds(plot, member.from, member.speed, member.options);
      if (seconds > slowest) slowIndex = member.index;
      slowest = Math.max(slowest, seconds);
      sum += seconds;
      if (!lead) lead = plot;
      if (slowest > last) break;
    }
    if (!Number.isFinite(slowest)) continue;
    if (slowest < last || (slowest === last && sum < total)) {
      best = lead;
      last = slowest;
      total = sum;
      if (report) {
        report.seconds = slowest;
        report.group = members.length > 1;
        report.slowest = slowIndex;
        report.reason = choices.size > 1 ? "fastest group arrival" : "shared route";
      }
    }
  }
  if (report && !Number.isFinite(last)) report.reason = "no common exit";
  return best;
}

/** Reach the shared exit through a collision-checked approach without inventing transport actions. */
function matchExit(plot, door, from, to, settings, G) {
  const exit = plot?.find(step => step.transport);
  if (!exit || (exit.s || 0) === door[0]) return plot;
  let [, x, y] = door;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    const map = G.maps[from.map];
    const gate = map?.doors?.find(d => d[4] === exit.map && (d[5] || 0) === door[0] && !d[7]);
    const pos = gate && map.spawns?.[gate[6]];
    if (!pos) return null;
    [x, y] = pos;
  }
  const approach = { map: from.map, x, y };
  const walk = computeRoute(from, approach, { ...settings, routeMaps: [from.map], getWithin: 0 }, G);
  if (!walk?.length) return null;
  const rest = computeRoute(approach, to, { ...settings, canStep: undefined, useTown: false }, G);
  const shared = rest?.find(step => step.transport);
  return shared && (shared.s || 0) === door[0] ? walk.concat(rest) : null;
}

function plotWithWaypoint(from, to, options, G, speed) {
  const direct = fastestIndependentPlot(from, to, options, G, speed);
  const point = options?.waypoint;
  if (!point || point.expires < Date.now() || point.map !== from.map || point.in !== from.in || from.map === to.map ||
      !Number.isFinite(point.x) || !Number.isFinite(point.y) || !options.canStep?.(point.x, point.y) ||
      (direct && !direct[0]?.town && direct[0]?.x === point.x && direct[0]?.y === point.y)) return direct;
  const walk = computeRoute(point, to, { ...options, useTown: false, canStep: undefined }, G);
  if (!walk?.length || walk.some(step => step.town)) return direct;
  const shared = [{map:point.map, x:point.x, y:point.y}, ...walk];
  return !direct || routeSeconds(shared, from, speed, options) <= routeSeconds(direct, from, speed, options) ? shared : direct;
}

function fastestIndependentPlot(from, to, options, G, speed) {
  let best = computeRoute(from, to, options, G);
  if (!best && G.maps[from.map] && !from.map.startsWith("zone_") && (!from.in || from.in === from.map)) {
    const leave = options?.canLeave && LEAVE_MAPS.includes(from.map);
    const map = leave ? "main" : from.map, spawn = G.maps[map]?.spawns?.[0];
    if (!spawn?.every(Number.isFinite) || spawn.length < 2 || options?.avoidMaps?.includes(map) ||
        (!leave && (!options?.useTown || !townAllowed(map, options, G) || Math.hypot(from.x-spawn[0],from.y-spawn[1]) < 1))) return null;
    const start = { map, x: spawn[0], y: spawn[1] };
    let routeMaps = options.routeMaps;
    if (leave && routeMaps) {
      if (routeMaps[1] !== map) return null;
      routeMaps = routeMaps.slice(1);
    }
    const rest = map === to.map && start.x === to.x && start.y === to.y && (!routeMaps || routeMaps.length === 1) ? [] :
      computeRoute(start, to, { ...options, routeMaps, canStep: undefined, useTown: false, canLeave: false }, G);
    if (rest) return [{ ...start, ...(leave ? { leave: true, transport: true } : { town: true }) }, ...rest];
  }
  if (!best) return null;
  let seconds = routeSeconds(best, from, speed, options);
  function consider(candidate) {
    if (!candidate?.length) return;
    const cost = routeSeconds(candidate, from, speed, options);
    if (cost < seconds || (cost === seconds && !candidate.some(s => s.town))) {
      best = candidate;
      seconds = cost;
    }
  }
  if (best.some(step => step.leave) && !LEAVE_MAPS.includes(from.map)) {
    consider(computeRoute(from, to, { ...options, canLeave: false }, G));
  }
  if (from.map === to.map && best.length === 1 && !best[0].transport && !best[0].town) {
    consider(doorShortcut(from, to, options, G, speed, seconds));
  }
  if (!options?.useTown || !townAllowed(String(from.map), options, G)) return best;
  const cast = townSeconds(options);
  if (seconds <= cast && !best[0].town) return best;
  if (best.some(step => step.town)) consider(computeRoute(from, to, { ...options, useTown: false }, G));
  const spawn = G.maps[from.map]?.spawns?.[0];
  if (!spawn || best[0].town || !Number.isFinite(spawn[0]) || !Number.isFinite(spawn[1]) ||
      Math.hypot(from.x - spawn[0], from.y - spawn[1]) < 1) return best;
  const near = Number(options.getWithin) > 0 ? Number(options.getWithin) : 0, beyond = Math.hypot(to.x - spawn[0], to.y - spawn[1]);
  if (best.length === 1 && !best[0].transport && cast + Math.max(0, beyond - near) / speed >= seconds) return best;
  const warp = {map:from.map, x:spawn[0], y:spawn[1], town:true};
  if (to.map === from.map && (beyond === 0 || beyond < near)) consider([warp]);
  else {
    const rest = computeRoute({ ...from, x:warp.x, y:warp.y }, to, { ...options, canStep: undefined }, G);
    if (rest?.length && !rest[0].town) consider([warp, ...rest]);
  }
  return best;
}

function computeRoute(from, to, options, G) {
  const pf = from && to && ensurePrepared(G);
  if (!pf || !readyZones(pf, G, String(from.map || ""), String(to.map || ""))) return null;
  const [goal, settings] = standableGoal(to, options, G);
  const start = standableStart(from, options, G) || from;
  const plot = planSmartPlot(start, goal, settings, G) || planNearSmartPlot(start, goal, settings, G);
  if (plot && options?.routeMaps) {
    let i = 0;
    if (plot.some(s => s.transport && s.map !== options.routeMaps[++i]) || i !== options.routeMaps.length - 1) return null;
  }
  if (plot && start !== from && !plot[0].town) plot.unshift({ map: start.map, x: start.x, y: start.y });
  return plot && plot.some(step => step.transport) ? stopAtDoorReach(plot, { map: String(from.map), x: Number(from.x), y: Number(from.y) }, G) : plot;
}

const LOCKED_MAPS = ["bank_b", "bank_u"];

const START_STEPS = [2, 5, 9, 14, 20].flatMap(far => [[0, 1], [0, -1], [1, 0], [-1, 0], [.7, .7], [.7, -.7], [-.7, .7], [-.7, -.7]].map(([x, y]) => [x * far, y * far]));

/**
 * The planner keeps a little more distance from walls than the game does, and finds no way at all for somebody who stands closer, as after
 * a fight. He first steps to the nearest spot it knows that the game lets him walk to. Null when he stands well.
 */
function standableStart(from, options, G) {
  const pf = from && ensurePrepared(G);
  if (!pf || !pf.isWalkable) return null;
  const map = String(from.map), x = Number(from.x), y = Number(from.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || pf.isWalkable(map, x, y)) return null;
  const free = (spotX, spotY) => typeof options?.canStep !== "function" || options.canStep(spotX, spotY);
  const closest = pf.findClosestWalkable(map, x, y, 20);
  if (closest && free(closest.x, closest.y)) return { ...from, x: closest.x, y: closest.y };
  for (const [stepX, stepY] of START_STEPS) {
    if (pf.isWalkable(map, x + stepX, y + stepY) && free(x + stepX, y + stepY)) return { ...from, x: x + stepX, y: y + stepY };
  }
  return null;
}

/** A goal so close to a wall that the body does not fit is replaced by the closest spot where it does, and the way ends exactly there. */
function standableGoal(to, options, G) {
  const pf = to && !options?.exact && ensurePrepared(G);
  if (!pf || !pf.isWalkable) return [to, options];
  const map = String(to.map), x = Number(to.x), y = Number(to.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || pf.isWalkable(map, x, y)) return [to, options];
  const spot = pf.findClosestWalkable(map, x, y, 20);
  return spot ? [{ ...to, x: spot.x, y: spot.y }, { ...options, getWithin: undefined }] : [to, options];
}

/** When nobody can stand on the goal itself: the way to the nearest spot where one can, instead of a long native search. */
function planNearSmartPlot(from, to, options, G) {
  if (options?.exact || lastPrepareError || !preparedG || String(to?.map || "").startsWith("zone_")) return null;
  const spot = loadPathfinder().findClosestWalkable?.(String(to.map), Number(to.x), Number(to.y), 150);
  if (!spot || spot.x === to.x && spot.y === to.y) return null;
  return planSmartPlot(from, { ...to, x: spot.x, y: spot.y }, options, G);
}

function planSmartPlot(from, to, options, G) {
  if (!from || !to) return null;
  const pf = ensurePrepared(G);
  if (!pf) return null;
  const mapFrom = String(from.map || "");
  const mapTo = String(to.map || "");
  const xFrom = Number(from.x);
  const yFrom = Number(from.y);
  const xTo = Number(to.x);
  const yTo = Number(to.y);
  if (!mapFrom || !mapTo || !Number.isFinite(xFrom) || !Number.isFinite(yFrom) || !Number.isFinite(xTo) || !Number.isFinite(yTo)) {
    return null;
  }
  const opts = {};
  if (options && Number.isFinite(Number(options.speed)) && Number(options.speed) > 0) {
    opts.speed = Number(options.speed);
  }
  if (!townAllowed(mapFrom, options, G)) {
    opts.avoidTown = true;
  }
  if (options && options.getWithin !== undefined && Number.isFinite(Number(options.getWithin)) && Number(options.getWithin) >= 0) {
    opts.getWithin = Number(options.getWithin);
  }
  if (options && Array.isArray(options.avoidMaps) && options.avoidMaps.length) {
    opts.avoidMaps = options.avoidMaps;
  }
  if (G.maps.bank_b || G.maps.bank_u) {
    const locked = LOCKED_MAPS.filter(name => name !== mapFrom && name !== mapTo && !options?.unlocked?.[name]);
    if (locked.length) opts.avoidMaps = (opts.avoidMaps || []).concat(locked);
  }
  if (G.maps.cyberland && !options?.canLeave && mapFrom !== "cyberland" && mapTo !== "cyberland") opts.avoidMaps = (opts.avoidMaps || []).concat("cyberland");
  const convert = nodes => {
    const plot = convertNodesToSmartPlot(nodes, mapFrom);
    if (!plot || plot.some(step => (step.leave && !options?.canLeave) ||
        (step.town && !townAllowed(step.map, options, G)) ||
        (step.transport && LOCKED_MAPS.includes(step.map) && G.maps[step.map]?.mount && !options?.unlocked?.[step.map]))) return null;
    return plot;
  };
  try {
    opts.keys = [];
    if (typeof from.in === "string" && from.in) opts.fromInstance = from.in;
    if (typeof to.in === "string" && to.in) opts.toInstance = to.in;
    lastPrepareError = null;
    const raw = pf.getPath(mapFrom, xFrom, yFrom, mapTo, xTo, yTo, opts);
    if (raw?.length) return convert(raw);
    if (mapFrom === mapTo || mapFrom.startsWith("zone_") || mapTo.startsWith("zone_") ||
        (from.in && from.in !== mapFrom) || (to.in && to.in !== mapTo)) return null;
    const spawn = G.maps[mapFrom]?.spawns?.[0];
    if (!opts.avoidTown && options?.useTown === true && Number.isFinite(spawn?.[0]) && Number.isFinite(spawn[1]) &&
        Math.hypot(xFrom - spawn[0], yFrom - spawn[1]) > 20) {
      const route = convert(pf.getPath(mapFrom, spawn[0], spawn[1], mapTo, xTo, yTo,
        { ...opts, avoidTown: true }));
      if (route?.length && route.at(-1).map === mapTo) {
        route.unshift({ map: mapFrom, x: spawn[0], y: spawn[1], town: true });
        return route;
      }
    }
    if (typeof options?.canStep !== "function") return null;
    for (const [dx, dy] of [[-6, 6], [6, 6], [-6, -6], [6, -6], [0, 10], [0, -10], [10, 0], [-10, 0]]) {
      const x = Math.round(xFrom + dx), y = Math.round(yFrom + dy);
      if (!options.canStep(x, y)) continue;
      const route = convert(pf.getPath(mapFrom, x, y, mapTo, xTo, yTo, opts));
      if (route?.length && route.at(-1).map === mapTo) {
        route.unshift({ map: mapFrom, x, y });
        return route;
      }
    }
    return null;
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
}

function getPathfinderStatus() {
  return {
    loaded: Boolean(loadPathfinder()),
    prepared: Boolean(preparedG),
    lastError: lastPrepareError ? String(lastPrepareError.message || lastPrepareError) : null,
  };
}

module.exports = {
  warmPathfinder,
  DEFAULT_IGNORE_MAPS,
  convertNodesToSmartPlot,
  computeSmartPlot,
  getPathfinderStatus,
  invalidateWalls,
  releaseGameData,
};
