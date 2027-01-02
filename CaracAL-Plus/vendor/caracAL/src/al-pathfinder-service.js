const {
  createRouteGraph,
  mapTopologyVersion,
  transporterVersion,
  exitPlaces,
  transporterOf,
  generatedDoorReachable,
  gapTo,
  DOOR_REACH,
} = require("./route-graph");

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

const UNAVAILABLE_MAPS = new Set(["dungeon0", "cgallery", "shellsisland"]);
const LEAVE_MAPS = ["cyberland", "jail"];
const LOCKED_MAPS = ["bank_b", "bank_u"];

let pathfinderModule = null;
let loadAttempted = false;
let preparedG = null;
const zones = new Map();
const wallVersions = new Map();
const mapTopoVersions = new Map();
const MEMORY = 256;
const world = { graph: null, transporterVer: 0, checked: false, choices: new Map(), reasons: new Map() };
let lastPrepareError = null;

function forgetWays() {
  world.graph = null;
  world.choices.clear();
  world.reasons.clear();
}

/** Keeps the newest entries of a small memory. */
function remember(memory, key, value) {
  memory.delete(key);
  memory.set(key, value);
  if (memory.size > MEMORY) memory.delete(memory.keys().next().value);
  return value;
}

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

function recordTopology(G) {
  mapTopoVersions.clear();
  for (const name of Object.keys(G.maps)) {
    if (!name.startsWith("zone_")) mapTopoVersions.set(name, mapTopologyVersion(G, name));
  }
  world.transporterVer = transporterVersion(G);
}

function fullPrepare(pf, G) {
  preparedG = null;
  zones.clear();
  pf.prepare(G, DEFAULT_IGNORE_MAPS);
  wallVersions.clear();
  for (const name of Object.keys(G.maps)) {
    if (!DEFAULT_IGNORE_MAPS.includes(name) && !name.startsWith("zone_")) {
      wallVersions.set(name, wallVersion(G.geometry[name]));
    }
  }
  preparedG = G;
  forgetWays();
  recordTopology(G);
  lastPrepareError = null;
  return pf;
}

/** Rewires affected maps on localized exit/spawn edits, or rebuilds once when global transporter or map lists change. */
function syncTopology(pf, G) {
  const nextTransporter = transporterVersion(G);
  if (nextTransporter !== world.transporterVer) return fullPrepare(pf, G);
  const currentNames = Object.keys(G.maps).filter((name) => !name.startsWith("zone_"));
  if (currentNames.length !== mapTopoVersions.size) return fullPrepare(pf, G);
  const changed = [];
  for (const name of currentNames) {
    if (!mapTopoVersions.has(name)) return fullPrepare(pf, G);
    if (mapTopologyVersion(G, name) !== mapTopoVersions.get(name)) changed.push(name);
  }
  if (!changed.length) return pf;
  const affected = new Set();
  for (const name of changed) {
    if (DEFAULT_IGNORE_MAPS.includes(name) || G.maps[name]?.ignore || G.maps[name]?.instance) {
      return fullPrepare(pf, G);
    }
    affected.add(name);
    for (const other of currentNames) {
      if (DEFAULT_IGNORE_MAPS.includes(other) || G.maps[other]?.ignore) continue;
      if ((G.maps[other]?.doors || []).some((door) => door[4] === name)) affected.add(other);
      if (G.npcs?.transporter?.places?.[name] !== undefined && transporterOf(G, other)) affected.add(other);
    }
  }
  try {
    for (const name of affected) {
      if (!pf.prepareMap?.(G, name)) return fullPrepare(pf, G);
      wallVersions.set(name, wallVersion(G.geometry[name]));
      mapTopoVersions.set(name, mapTopologyVersion(G, name));
    }
    forgetWays();
    lastPrepareError = null;
    return pf;
  } catch (_) {
    return fullPrepare(pf, G);
  }
}

function ensurePrepared(G) {
  const pf = loadPathfinder();
  if (!pf || !G || !G.maps || !G.geometry) return null;
  if (preparedG === G) {
    if (world.checked) return pf;
    try {
      return syncTopology(pf, G);
    } catch (err) {
      lastPrepareError = err;
      return null;
    }
  }
  try {
    return fullPrepare(pf, G);
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
}

function wallVersion(geometry) {
  return {
    geometry,
    x: geometry?.x_lines,
    y: geometry?.y_lines,
    nx: geometry?.x_lines?.length,
    ny: geometry?.y_lines?.length,
    version: geometry?.version,
  };
}

function sameWalls(old, geometry) {
  return old && old.geometry === geometry && old.version === geometry?.version &&
    old.x === geometry?.x_lines && old.y === geometry?.y_lines &&
    old.nx === geometry?.x_lines?.length && old.ny === geometry?.y_lines?.length;
}

/** Call when editing coordinates in place without replacing a line array or bumping the geometry version. */
function invalidateWalls(name) {
  forgetWays();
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

/** Generated maps change from visit to visit: the planner must know today's walls and doors before any point on them is judged. */
function readyZones(pf, G, ...names) {
  for (const name of new Set(names)) {
    if (!name.startsWith("zone_")) continue;
    const topo = mapTopologyVersion(G, name);
    const old = zones.get(name);
    if (old && sameWalls(old, G.geometry[name]) && old.map === G.maps[name] && old.topo === topo) continue;
    if (!G.maps[name] || !G.geometry[name]) return false;
    try {
      if (!pf.prepareMap(G, name)) return false;
    } catch (error) {
      lastPrepareError = error;
      return false;
    }
    zones.set(name, { ...wallVersion(G.geometry[name]), map: G.maps[name], topo });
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
  mapTopoVersions.clear();
  forgetWays();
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
    forgetWays();
    lastPrepareError = null;
  }
  return true;
}

/**
 * The server opens a door from 112 px and serves a transporter's customers from 160, the planner walks up to 40: the walk ends at the first
 * point from which the step can be taken. The distance is measured like on the server, for a door from its size placed at its spawn.
 * On generated maps the server asks for the door itself in reach and in sight, so nothing is cut off there.
 */
function stopAtDoorReach(plot, from, G, allowedPlaces) {
  const result = [];
  let start = from;
  let walk = [];
  for (const step of plot) {
    if (!step.transport && !step.town) { walk.push(step); continue; }
    const npc = step.npc && transporterOf(G, start.map, step.map, step.s || 0);
    const places = !step.transport || step.leave || start.map.startsWith("zone_") || G.maps[start.map]?.generated
      ? []
      : step.npc ? (npc ? [npc] : []) : allowedPlaces || exitPlaces(G, start.map, step.map, step.s || 0);
    const reached = (x, y) => places.some(place => gapTo(place, x, y) <= 0);
    let at = start;
    if (places.length && reached(at.x, at.y)) walk = [];
    for (let i = 0; places.length && i < walk.length; i++) {
      const end = walk[i], length = Math.hypot(end.x - at.x, end.y - at.y);
      if (length < 1e-6) { at = end; continue; }
      const dx = end.x - at.x, dy = end.y - at.y;
      const inside = d => reached(at.x + dx * d / length, at.y + dy * d / length);
      let gone = length;
      if (places.length === 1 && reached(end.x, end.y)) {
        let low = 0, high = Math.ceil(length / 4);
        while (low < high) {
          const mid = Math.floor((low + high) / 2);
          if (inside(mid * 4)) high = mid;
          else low = mid + 1;
        }
        gone = Math.min(length, low * 4);
      } else {
        for (gone = 0; gone < length;) {
          const x = at.x + dx * gone / length, y = at.y + dy * gone / length;
          let gap = gapTo(places[0], x, y);
          for (let j = 1; j < places.length && gap > 0; j++) gap = Math.min(gap, gapTo(places[j], x, y));
          if (gap <= 0) break;
          gone += Math.max(2, gap);
        }
        if (gone >= length && places.length === 1) {
          const place = places[0];
          const t = Math.max(0, Math.min(1, ((place.x - at.x) * (end.x - at.x) + (place.y - at.y) * (end.y - at.y)) / (length * length)));
          const proj = t * length;
          if (inside(proj)) {
            let low = 0, high = Math.ceil(proj / 2);
            while (low < high) {
              const mid = Math.floor((low + high) / 2);
              if (inside(mid * 2)) high = mid;
              else low = mid + 1;
            }
            gone = Math.min(proj, low * 2);
          }
        }
      }
      if (gone < length) {
        const cx = at.x + dx * gone / length, cy = at.y + dy * gone / length;
        walk = walk.slice(0, i).concat({ map: start.map, x: cx, y: cy });
        break;
      }
      at = end;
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

/** The planner's route as steps of the game's own route queue. A "leave" step is only possible on LEAVE_MAPS or solo instances. */
function convertNodesToSmartPlot(nodes, startMap, options) {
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
    const canLeaveHere = LEAVE_MAPS.includes(map) || (options?.solo && map === startMap);
    if (n.method === "enter" || (n.method === "leave" && !canLeaveHere)) return null;
    map = n.map;
    if (n.method === "leave") {
      plot.push({ map: n.map, x: n.x, y: n.y, transport: true, leave: true });
    } else if (n.method === "town") {
      plot.push({ map: n.map, x: n.x, y: n.y, town: true });
    } else if (n.method === "door" || n.method === "transport") {
      const step = { map: n.map, x: n.x, y: n.y, transport: true };
      if (n.method === "transport") step.npc = true;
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

function npcSeconds(options) {
  const seconds = options?.npcSeconds;
  return Number.isFinite(seconds) && seconds >= 0.5 && seconds <= 8 ? seconds : TRANSPORT_SECONDS;
}

function dampenedSeconds(options) {
  if (options?.dampened === true) return Infinity;
  const seconds = Number(options?.dampened);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function targetsBlocked(from, options, G) {
  const map = String(from?.map || "");
  return !!(options?.targets > 5 && !map.startsWith("zone_") && !G?.maps?.[map]?.generated);
}

function townAllowed(map, options, G) {
  return options?.useTown !== false && map !== "jail" && !map.startsWith("zone_") &&
    !G.maps[map]?.event && !G.maps[map]?.generated && !(options?.targets > 5);
}

/** Town and some doors drop people anywhere in a square around the landing: this is how far from its middle that is on average. */
function scatterOf(step, G) {
  return 0.38 * (Number(G?.maps[step.map]?.spawns?.[step.town ? 0 : step.s || 0]?.[3]) || 0);
}

/**
 * Use observed times if available. Keep the game's three-second Town cast and the planner's distinct transporter cost. A dampened character
 * waits at the transporter until that is over (options.dampened, seconds), and who lands scattered at the goal walks the rest.
 */
function routeSeconds(plot, from, speed, options, G = preparedG) {
  let at = from, seconds = 0;
  const damp = dampenedSeconds(options);
  for (const step of plot) {
    if (step.npc && damp > seconds) seconds = damp;
    seconds += step.town ? townSeconds(options) : step.transport ?
      step.npc ? npcSeconds(options) : doorSeconds(options) :
      Math.hypot(step.x - at.x, step.y - at.y) / speed;
    at = step;
  }
  const over = at.town || at.transport ? scatterOf(at, G) - (Number(options?.getWithin) || 0) : 0;
  return over > 0 ? seconds + over / speed : seconds;
}

/** How near to the goal the caller wants to get, and how far from it the chosen route ends. */
function arrivalOf(plot, to, options) {
  const end = plot?.at(-1), within = options?.goal === "within" || options?.strictWithin;
  const asked = within ? Number(options.getWithin) || 0 : options?.exact || options?.goal === "exact" ? 0 : Math.max(20, Number(options?.getWithin) || 0);
  return { asked, miss: end && end.map === to.map ? Math.hypot(end.x - Number(to.x), end.y - Number(to.y)) : null };
}

/** The version of the planner that is really loaded. */
function plannerVersion() {
  if (plannerVersion.known === undefined) {
    try { plannerVersion.known = loadPathfinder() ? String(JSON.parse(require("fs").readFileSync(require("path").join(require("path").dirname(require.resolve("alpathfinder")), "package.json"), "utf8")).version) : ""; } catch (_) { plannerVersion.known = ""; }
  }
  return plannerVersion.known;
}

/**
 * The fastest route. Through Cyberland one gets to the middle of the first town without a Town cast, which is only planned for a caller
 * that can send the "leave" command (canLeave), and only taken when it saves time.
 */
function computeSmartPlot(from, to, options, G) {
  const wasChecked = world.checked;
  if (!wasChecked && G) ensurePrepared(G);
  world.checked = true;
  try {
    if (typeof options?.reportRoute !== "function") return selectSmartPlot(from, to, options, G);
    const report = { slowest: -1, reason: "" };
    const plot = selectSmartPlot(from, to, options, G, report);
    report.maps = plot ? [from.map, ...plot.filter(s => s.transport).map(s => s.map)] : [];
    report.ownSeconds = plot ? routeSeconds(plot, from, Number(options.speed) || 50, options, G) : null;
    report.seconds ??= report.ownSeconds;
    Object.assign(report, arrivalOf(plot, to, options), { planner: plannerVersion() });
    if (!plot && !report.reason && !lastPrepareError) Object.assign(report, explain(from, to, options, G));
    report.reason ||= !plot ? (lastPrepareError ? "map refresh failed" : "no route") :
      report.partial ? "partial_approach" :
      plot.some(s => s.town) ? "Town" : report.maps.length > 1 ? "map crossing" : "walk";
    options.reportRoute(report);
    return plot;
  } finally {
    world.checked = wasChecked;
  }
}

/** How a map that ordinary roads do not lead to can be entered, or "" for all others. */
function accessOf(name, G) {
  const map = G?.maps?.[name];
  if (!map) return "unknown_map";
  if (name.startsWith("zone_") || map.generated) return "";
  const event = Object.keys(G.events || {}).find(type => G.events[type]?.join && (type === name || map.event === type));
  if (event) return "event_join:" + event;
  if (name === "jail") return "special_exit:jail";
  if (name === "duelland") return "entry_required:duelland";
  if (UNAVAILABLE_MAPS.has(name) || map.ignore || DEFAULT_IGNORE_MAPS.includes(name)) return "unavailable:" + name;
  if (map.instance) return "entry_required:" + name;
  return "";
}

/**
 * Why there is no route. "isolated" means that no landing of the goal's map leads there, so that a longer search cannot help either.
 * The nearest place that can be reached is told as `staging`, an event that puts people there as "event_join".
 */
function explain(from, to, options, G) {
  const pf = ensurePrepared(G), x = Number(to?.x), y = Number(to?.y), name = String(to?.map || "");
  if (!pf || !Number.isFinite(x) || !Number.isFinite(y) || name.startsWith("zone_") || String(from.map).startsWith("zone_")) return { reason: "" };
  const key = [from.map, from.in, Math.round(from.x / 64), Math.round(from.y / 64), name, Math.round(x), Math.round(y), options?.useTown, options?.targets > 5, options?.goal || "", Number(options?.getWithin) || 0].join("|");
  const old = world.reasons.get(key);
  if (old && Date.now() - old.at < 60000) return old.value;
  const access = accessOf(name, G);
  if (access) return remember(world.reasons, key, { at: Date.now(), value: { reason: access } }).value;
  const goal = { map: name, x, y }, settings = { exact: true, useTown: false, unlocked: options?.unlocked, getWithin: options?.getWithin };
  const landings = (G.maps[name]?.spawns || []).map(spot => ({ map: name, x: spot[0], y: spot[1] }));
  const entries = new Set(["0"]);
  for (const [other, map] of Object.entries(G.maps)) {
    if (!DEFAULT_IGNORE_MAPS.includes(other) && !map.ignore) {
      for (const door of map.doors || []) if (door[4] === name) entries.add(String(door[5] || 0));
    }
  }
  if (G.npcs?.transporter?.places?.[name] !== undefined) entries.add(String(G.npcs.transporter.places[name]));
  const landed = landings.filter((_, index) => entries.has(String(index)));
  const joined = landed.some(spot => planSmartPlot(spot, goal, settings, G));
  const value = { reason: "" };
  if (!joined && landed.length) {
    value.reason = "isolated:" + name;
    for (const near of [80, 160, 250]) {
      for (const start of landed.slice(0, 4)) {
        const spot = planSmartPlot(start, goal, { ...settings, getWithin: near }, G)?.at(-1);
        if (spot?.map !== name) continue;
        value.staging = { map: name, x: spot.x, y: spot.y, distance: Math.hypot(spot.x - x, spot.y - y) };
        break;
      }
      if (value.staging) break;
    }
    const pack = (G.maps[name].monsters || []).find(({ type, boundary }) => G.events?.[type]?.join && boundary && x >= boundary[0] - 150 && x <= boundary[2] + 150 && y >= boundary[1] - 150 && y <= boundary[3] + 150);
    if (pack) value.reason = "event_join:" + pack.type;
  }
  if (!value.staging && pf.findClosestWalkable) {
    const spot = pf.findClosestWalkable(name, x, y, 250);
    if (spot) {
      const distance = Math.hypot(spot.x - x, spot.y - y);
      if (distance > (Number(options?.getWithin) || 0)) {
        value.staging = { map: name, x: spot.x, y: spot.y, distance };
        if (!value.reason) value.reason = "unreachable:out_of_range";
      }
    }
  }
  return remember(world.reasons, key, { at: Date.now(), value }).value;
}

/** Routes a generated floor exit using the floor's seal, pause, expiry and line-of-sight door predicate without whole-world rebuilds. */
function planGeneratedExit(from, to, options, G) {
  const cave = options?.cave;
  if (cave) {
    if (cave.paused) return { reason: "cave_paused" };
    if (cave.expires && Date.now() >= cave.expires) return { reason: "cave_closed" };
  }
  const map = G.maps[from.map];
  const door = (map?.doors || []).find(entry => entry[4] === to.map);
  if (!door) return null;
  if (cave && Array.isArray(cave.doors)) {
    const meta = cave.doors.find(entry => entry.to === to.map);
    if (meta?.locked) return { reason: "seal_closed" };
  }
  const spawn = map.spawns?.[door[6]];
  if (!spawn) return null;
  const walk = computeRoute(from, { map: from.map, x: spawn[0], y: spawn[1] }, { ...options, useTown: false, getWithin: 0, exact: true }, G);
  const at = walk?.length ? walk.at(-1) : from;
  if (!walk && !generatedDoorReachable(G, from.map, door, from.x, from.y)) return null;
  if (!generatedDoorReachable(G, from.map, door, at.x, at.y)) return null;
  const destSpawn = G.maps[to.map]?.spawns?.[door[5] || 0] || [Number(to.x) || 0, Number(to.y) || 0];
  const crossing = { map: to.map, x: destSpawn[0], y: destSpawn[1], transport: true, s: door[5] || 0, generated: true };
  return { plot: (walk || []).concat(crossing) };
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

  if (targetsBlocked(from, options, G)) {
    if (from.map !== to.map) {
      if (report) report.reason = "cant_escape:targets";
      return null;
    }
    options = { ...options, useTown: false, canLeave: false, routeMaps: [from.map] };
  }

  if (from.map === "jail" && to.map !== "jail" && !options?.canLeave) {
    if (report) report.reason = "cant_escape:jail";
    return null;
  }

  if ((String(from.map).startsWith("zone_") || G.maps[from.map]?.generated) && from.map !== to.map) {
    const gen = planGeneratedExit(from, to, options, G);
    if (gen?.reason) {
      if (report) report.reason = gen.reason;
      return null;
    }
    if (gen?.plot) return gen.plot;
  }

  const meta = { partial: false, miss: 0 };
  const opts = { ...options, _meta: meta };
  const maps = opts.routeMaps;
  if (Array.isArray(maps) && validCorridor(maps, from, to, G)) {
    const restricted = corridorSettings(opts, maps, G);
    let aligned = plotWithWaypoint(from, to, restricted, G, speed);
    if (opts.routeDoor && aligned) {
      const shared = matchExit(aligned, opts.routeDoor, from, to, restricted, G);
      if (shared) aligned = shared;
      else if (report) {
        report.group = false;
        report.regroup = true;
        report.reason = "no common exit";
      }
    }
    if (aligned && !maps.some((m, i) => i >= 2 && maps[i - 2] === m)) {
      applyMeta(aligned, to, opts, report, meta);
      return aligned;
    }
    const shortcut = aligned || viaShortcut(from, to, restricted, G, speed);
    const relaxed = { ...opts, routeMaps: undefined, waypoint: undefined };
    if (shortcut) {
      const free = fastestIndependentPlot(from, to, relaxed, G, speed);
      if (!free) {
        applyMeta(shortcut, to, relaxed, report, meta);
        return shortcut;
      }
      const exit = maps[2] === from.map && shortcut.find(s => s.transport && s.map === from.map);
      if (exit && Math.hypot(exit.x - from.x, exit.y - from.y) <= DOOR_REACH) {
        applyMeta(free, to, relaxed, report, meta);
        return free;
      }
      const chosen = routeSeconds(shortcut, from, speed, relaxed, G) <= routeSeconds(free, from, speed, relaxed, G) + SHORTCUT_PATIENCE_SECONDS ? shortcut : free;
      applyMeta(chosen, to, relaxed, report, meta);
      return chosen;
    }
    options = relaxed;
  } else if (maps) {
    options = { ...opts, routeMaps: undefined, waypoint: undefined };
  } else {
    options = opts;
  }
  const direct = plotWithWaypoint(from, to, options, G, speed);
  if (!direct) {
    if (dampenedSeconds(options) === Infinity && report && !report.reason) report.reason = "dampened";
    return null;
  }
  applyMeta(direct, to, options, report, meta);
  if (!options?.peers?.length || (from.map === to.map && !direct.some(step => step.transport)) ||
      (from.in && from.in !== from.map) || (to.in && to.in !== to.map)) return direct;
  return teamPlot(from, to, options, G, speed, direct, report);
}

function applyMeta(plot, to, options, report, meta) {
  if (!report || !plot?.length) return;
  report.shortcut = meta.shortcut || "";
  const end = plot.at(-1);
  if (end.map === to.map) {
    const miss = Math.hypot(end.x - Number(to.x), end.y - Number(to.y));
    const allowed = Math.max(20, Number(options?.getWithin) || 0);
    if (meta.partial && miss > allowed + 0.5) {
      report.partial = true;
      report.miss = miss;
      report.staging = { map: end.map, x: end.x, y: end.y, distance: miss };
    }
  }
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
    const cost = routeSeconds(route, from, speed, options, G);
    if (cost < seconds) { seconds = cost; best = route; }
  }
  return best;
}

function corridorSettings(options, maps, G) {
  const avoidMaps = Object.keys(G.maps).filter(map => !maps.includes(map));
  if (options.avoidMaps) avoidMaps.push(...options.avoidMaps);
  return { ...options, avoidMaps, routeMaps: maps };
}

/** Stitches physical-door legs along a graph edge chain so dampened routes never invoke an NPC transporter. */
function planDoorEdges(from, to, edges, options, G) {
  if (!Array.isArray(edges) || !edges.length) return null;
  let cur = from;
  const route = [];
  const legBase = { ...options, routeMaps: undefined, noTransporter: true, waypoint: undefined };
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    if (edge.npc) return null;
    if (edge.town) {
      if (!townAllowed(cur.map, options, G)) return null;
      const spawn = G.maps[cur.map]?.spawns?.[0];
      if (!spawn) return null;
      route.push({ map: cur.map, x: spawn[0], y: spawn[1], town: true });
      cur = { map: cur.map, x: spawn[0], y: spawn[1] };
      continue;
    }
    if (edge.leave) {
      if (!options?.canLeave || !LEAVE_MAPS.includes(cur.map)) return null;
      const spawn = G.maps[edge.toMap]?.spawns?.[0];
      if (!spawn) return null;
      route.push({ map: edge.toMap, x: spawn[0], y: spawn[1], transport: true, leave: true });
      cur = { map: edge.toMap, x: spawn[0], y: spawn[1] };
      continue;
    }
    if (LOCKED_MAPS.includes(edge.toMap) && G.maps[edge.toMap]?.mount && !options?.unlocked?.[edge.toMap]) return null;
    const places = exitPlaces(G, cur.map, edge.toMap, edge.spawn || 0).filter(p => !p.lock || p.lock === "ulocked" || (p.lock === "protected" && !(options?.protectedBlocked && cur.map === from.map)));
    const destSpawn = G.maps[edge.toMap]?.spawns?.[edge.spawn || 0];
    if (!places.length || !destSpawn) return null;
    const step = { map: edge.toMap, x: destSpawn[0], y: destSpawn[1], transport: true, s: edge.spawn || 0 };
    let bestWalk = null, bestSeconds = Infinity;
    if (places.some(place => gapTo(place, cur.x, cur.y) <= 0)) {
      route.push(step);
      cur = step;
      continue;
    }
    const onlyCur = Object.keys(G.maps).filter(m => m !== cur.map);
    for (const place of places) {
      const walk = computeRoute(cur, { map: cur.map, x: place.x, y: place.y }, { ...legBase, routeMaps: [cur.map], avoidMaps: onlyCur, useTown: false, getWithin: 20, canStep: i === 0 ? options?.canStep : undefined }, G);
      if (!walk?.length) continue;
      const leg = stopAtDoorReach(walk.concat(step), cur, G, places);
      const end = leg.at(-2) || cur;
      if (!places.some(p => gapTo(p, end.x, end.y) <= 0)) continue;
      const seconds = routeSeconds(leg, cur, options?.speed > 0 ? options.speed : 50, options, G);
      if (seconds < bestSeconds || (seconds === bestSeconds && leg.length < bestWalk.length)) {
        bestWalk = leg;
        bestSeconds = seconds;
      }
    }
    if (!bestWalk) return null;
    route.push(...bestWalk);
    cur = step;
  }
  if (cur.map !== to.map) return null;
  if (Math.hypot(cur.x - Number(to.x), cur.y - Number(to.y)) > (Number(options?.getWithin) || 0)) {
    const tail = computeRoute(cur, to, { ...legBase, routeMaps: [to.map], canStep: undefined }, G);
    if (!tail) return null;
    route.push(...tail);
  }
  return route.length ? route : null;
}

/** WASM 0.8.0 may stop after a clear walk when Town is disabled. Probe only door pairs whose lower bound can improve it. */
function doorShortcut(from, to, options, G, speed, seconds) {
  const budget = (seconds - 2 * doorSeconds(options)) * speed, note = (text) => { if (options?._meta) options._meta.shortcut = text; };
  note(budget <= 0 ? "walking is quicker than any two doors" : targetsBlocked(from, options, G) ? "doors are closed while more than five monsters follow" : "");
  if (budget <= 0 || options?.routeMaps || from.map.startsWith("zone_") || targetsBlocked(from, options, G) ||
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
    const cost = routeSeconds(plot, from, speed, options, G);
    if (cost < seconds) { best = plot; seconds = cost; }
  }
  note(best ? "taken" : tried ? "the way through two doors is longer" : "no pair of doors is near enough");
  return best;
}

/** Compare each member's preferred corridor by the last arrival, then by total travel time. */
function teamPlot(from, to, options, G, speed, direct, report) {
  const members = [{ from, speed, options, plot: direct, index: -1 }];
  for (const [index, peer] of options.peers.slice(0, 2).entries()) {
    if (peer.map !== from.map || peer.in !== from.in || !Number.isFinite(peer.x) ||
        !Number.isFinite(peer.y) || !(peer.speed > 0)) continue;
    const settings = {
      speed: peer.speed,
      useTown: peer.useTown === true,
      canLeave: options.canLeave,
      avoidMaps: options.avoidMaps,
      getWithin: options.getWithin,
      exact: options.exact,
      goal: options.goal,
      strictWithin: options.strictWithin,
      noTransporter: options.noTransporter,
      unlocked: peer.unlocked || options.unlocked,
      targets: peer.targets,
      dampened: peer.dampened,
      protectedBlocked: peer.protectedBlocked ?? options.protectedBlocked,
      townSeconds: options.townSeconds,
      doorSeconds: options.doorSeconds,
      npcSeconds: options.npcSeconds,
    };
    if (peer.targets > 5 && targetsBlocked(peer, settings, G)) {
      if (report) Object.assign(report, { group: false, regroup: true, reason: String(peer.name || "peer").slice(0, 18) + " blocked: " + peer.targets + " targets" });
      if (from.map !== to.map) return direct;
      return fastestIndependentPlot(from, to, { ...options, routeMaps: [from.map], canLeave: false, useTown: false, peers: undefined }, G, speed);
    }
    const plot = fastestIndependentPlot(peer, to, settings, G, peer.speed);
    if (!plot) {
      if (report) { report.group = false; report.regroup = true; report.reason = "no common exit"; }
      return direct;
    }
    members.push({ from: peer, speed: peer.speed, options: settings, plot, index });
  }
  const choices = new Map();
  function physicalExits(plot, origin, settings) {
    const legs = [];
    let prev = origin;
    for (const step of plot) {
      if (step.transport) {
        const spawn = step.s || 0;
        let identity = step.leave ? "leave" : step.npc ? "npc" : "door";
        if (!step.leave && !step.npc && G.maps?.[prev.map]?.doors?.length && !G.maps[prev.map].generated) {
          const places = exitPlaces(G, prev.map, step.map, spawn);
          if (places.length) {
            const at = places.findIndex(p => gapTo(p, prev.x, prev.y) <= 0 &&
              !(p.lock === "protected" && settings.protectedBlocked && prev.map === origin.map));
            if (at < 0) return null;
            identity += at;
          }
        }
        legs.push({ id: step.map + ":" + spawn + ":" + identity, door: [spawn, prev.x, prev.y] });
      }
      prev = step;
    }
    return legs;
  }
  function candidate(plot, maps, origin, settings) {
    const legs = physicalExits(plot, origin, settings);
    if (!legs) return null;
    const key = legs.map(leg => leg.id).join(">");
    if (!choices.has(key)) choices.set(key, { maps, legs });
    return key;
  }
  for (const member of members) {
    const maps = [from.map, ...member.plot.filter(s => s.transport).map(s => s.map)];
    if (!validCorridor(maps, from, to, G)) {
      if (report) { report.group = false; report.regroup = true; report.reason = "no common exit"; }
      return direct;
    }
    member.key = candidate(member.plot, maps, member.from, member.options);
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
      if (validCorridor(maps, from, to, G)) candidate(probe, maps, center, options);
    }
  }
  if (choices.size === 1 && !report && members.every(member => member.key)) return direct;
  let best = direct, last = Infinity, total = Infinity;
  for (const [key, { maps, legs }] of choices) {
    let lead, slowest = 0, sum = 0, slowIndex = -1;
    for (const member of members) {
      const settings = member.key === key ? null : corridorSettings(member.options, maps, G);
      let plot = !settings ? member.plot : fastestIndependentPlot(member.from, to, settings, G, member.speed) ||
        viaShortcut(member.from, to, settings, G, member.speed);
      if (plot && settings) {
        let actual = physicalExits(plot, member.from, settings);
        for (let i = 0; i < legs.length; i++) {
          if (!actual || actual.length !== legs.length) { plot = null; break; }
          if (actual[i].id === legs[i].id) continue;
          let cut = 0, crossed = 0;
          while (crossed < i && cut < plot.length) if (plot[cut++].transport) crossed++;
          const origin = cut ? plot[cut - 1] : member.from;
          const suffix = cut ? { ...settings, routeMaps: maps.slice(i), canStep: undefined } : settings;
          const rest = matchExit(plot.slice(cut), legs[i].door, origin, to, suffix, G, true);
          if (!rest) { plot = null; break; }
          plot = plot.slice(0, cut).concat(rest);
          actual = physicalExits(plot, member.from, settings);
          if (actual?.[i]?.id !== legs[i].id || actual.length !== legs.length) { plot = null; break; }
        }
      }
      if (!plot) { slowest = Infinity; break; }
      const seconds = routeSeconds(plot, member.from, member.speed, member.options, G);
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
        report.regroup = false;
        report.slowest = slowIndex;
        report.reason = choices.size > 1 ? "fastest group arrival" : "shared route";
      }
    }
  }
  if (report && !Number.isFinite(last)) {
    report.group = false;
    report.regroup = true;
    report.reason = "no common exit";
  }
  return best;
}

/** Reach the shared exit through a collision-checked approach without inventing transport actions. */
function matchExit(plot, door, from, to, settings, G, force = false) {
  const exit = plot?.find(step => step.transport);
  if (!exit) return plot;
  let [, x, y] = door;
  const places = G.maps?.[from.map]?.doors?.length && Number.isFinite(x) && Number.isFinite(y)
    ? exitPlaces(G, from.map, exit.map, door[0]) : [];
  const requested = places.length > 1 && places.find(place => gapTo(place, x, y) <= 0);
  const matches = (steps, transport, start) => {
    if (!transport || (transport.s || 0) !== door[0]) return false;
    if (!requested) return true;
    const approach = steps[steps.indexOf(transport) - 1] || start;
    return !transport.npc && gapTo(requested, approach.x, approach.y) <= 0;
  };
  if (!force && matches(plot, exit, from)) return plot;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    const map = G.maps[from.map];
    const gate = map?.doors?.find(d => d[4] === exit.map && (d[5] || 0) === door[0] && !d[7]);
    const pos = gate && map.spawns?.[gate[6]];
    if (!pos) return null;
    [x, y] = pos;
  }
  const approach = { map: from.map, x, y };
  const walk = from.x === x && from.y === y ? [] : computeRoute(from, approach, { ...settings, routeMaps: [from.map], getWithin: 0 }, G);
  if (!walk || (walk.length && Math.hypot(walk.at(-1).x - x, walk.at(-1).y - y) > 1)) return null;
  const rest = computeRoute(approach, to, { ...settings, canStep: undefined, useTown: false }, G);
  const shared = rest?.find(step => step.transport);
  return matches(rest, shared, approach) ? walk.concat(rest) : null;
}

function plotWithWaypoint(from, to, options, G, speed) {
  const direct = fastestIndependentPlot(from, to, options, G, speed);
  const point = options?.waypoint;
  if (!point || point.expires < Date.now() || point.map !== from.map || point.in !== from.in || from.map === to.map ||
      !Number.isFinite(point.x) || !Number.isFinite(point.y) || !options.canStep?.(point.x, point.y) ||
      (direct && !direct[0]?.town && direct[0]?.x === point.x && direct[0]?.y === point.y)) return direct;
  const walk = computeRoute(point, to, { ...options, useTown: false, canStep: undefined }, G);
  if (!walk?.length || walk.some(step => step.town)) return direct;
  const shared = [{ map: point.map, x: point.x, y: point.y }, ...walk];
  return !direct || routeSeconds(shared, from, speed, options, G) <= routeSeconds(direct, from, speed, options, G) ? shared : direct;
}

/** The maps of a route in their order. */
const mapsOfPlot = (plot, from) => [from.map, ...plot.filter(step => step.transport).map(step => step.map)];

/** What the graph of landings has to know of a character: the pace, the prices, and where he may go. */
function graphSettings(options, speed, G) {
  const avoided = options?.avoidMaps || [];
  return {
    speed,
    near: options?.getWithin,
    unlocked: options?.unlocked || {},
    noTransporter: !!(options?.noTransporter || dampenedSeconds(options) > 0),
    protectedBlocked: !!options?.protectedBlocked,
    canLeave: !!options?.canLeave && !(options?.targets > 5),
    seconds: { town: townSeconds(options), door: doorSeconds(options), npc: npcSeconds(options) },
    avoid: map => avoided.includes(map) || (!options?.canLeave && LEAVE_MAPS.includes(map)) || map === "jail",
    useTown: map => !!options?.useTown && townAllowed(map, options, G),
  };
}

/** Whether a route between two maps could possibly take less than this many seconds. Only a yes is worth a search. */
function couldBeat(from, to, options, G, speed, seconds) {
  if (seconds <= 0) return false;
  if (from.map === to.map || from.map.startsWith("zone_") || to.map.startsWith("zone_") || LEAVE_MAPS.includes(from.map) || !G.maps[to.map]) return true;
  world.graph ||= createRouteGraph(G, DEFAULT_IGNORE_MAPS);
  return !!world.graph.cheapest(from, to, { ...graphSettings(options, speed, G), limit: seconds });
}

/**
 * The planner's own prices for doors and Town differ from the measured ones, and it walks further up to a door than needed, so the order of maps
 * it prefers is not always the quickest. The graph of landings names an order that could be quicker, that one is planned as well, at most three of
 * them for one trip. What came out is remembered for trips between the same places.
 */
function betterCorridor(from, to, options, G, speed, best) {
  if (from.map === to.map || options?.routeMaps || from.map.startsWith("zone_") || to.map.startsWith("zone_") || LEAVE_MAPS.includes(from.map) ||
      (from.in && from.in !== from.map) || (to.in && to.in !== to.map) || !best.some(step => step.transport)) return best;
  const avoided = options?.avoidMaps, unlocked = options?.unlocked;
  const key = JSON.stringify([from.map, from.x, from.y, to.map, to.x, to.y, speed, options?.useTown,
    options?.targets > 5, String(dampenedSeconds(options)), !!options?.canLeave, !!options?.protectedBlocked,
    !!options?.noTransporter, townSeconds(options), doorSeconds(options), npcSeconds(options),
    !!unlocked?.bank_b, !!unlocked?.bank_u, Number(options?.getWithin || 0), avoided?.length ? [...new Set(avoided)].sort() : null]);
  const old = world.choices.get(key);
  let seconds = routeSeconds(best, from, speed, options, G);
  const attempt = maps => {
    if (!validCorridor(maps, from, to, G)) return null;
    const settings = corridorSettings(options, maps, G);
    const plot = computeRoute(from, to, settings, G) ||
      (maps.some((m, i) => i >= 2 && maps[i - 2] === m) ? viaShortcut(from, to, settings, G, speed) : null);
    if (!plot) return null;
    const cost = routeSeconds(plot, from, speed, options, G), ends = world.graph.learn(plot, from);
    if (cost < seconds - 0.05) { best = plot; seconds = cost; }
    return { ends, cost };
  };
  world.graph ||= createRouteGraph(G, DEFAULT_IGNORE_MAPS);
  if (old !== undefined) { if (old) attempt(old); return best; }
  const start = best, tried = new Set([mapsOfPlot(best, from).join()]);
  let ends = world.graph.learn(best, from);
  const search = { ...graphSettings(options, speed, G), first: ends.first, last: ends.last };
  for (let i = 0; i < 3; i++) {
    const way = world.graph.cheapest(from, to, { ...search, skip: tried, limit: seconds - 0.15 });
    if (!way) break;
    const chain = way.maps.join();
    if (tried.has(chain)) break;
    tried.add(chain);
    const found = attempt(way.maps);
    if (found && found.cost <= seconds) Object.assign(search, { first: found.ends.first, last: found.ends.last });
  }
  remember(world.choices, key, best === start ? null : mapsOfPlot(best, from));
  return best;
}

/** The quickest way for one character, whichever maps it goes through. */
function fastestIndependentPlot(from, to, options, G, speed) {
  let best = plannedPlot(from, to, options, G, speed);
  const damp = dampenedSeconds(options);
  if (damp > 0 && (!best || best.some(step => step.npc))) {
    world.graph ||= createRouteGraph(G, DEFAULT_IGNORE_MAPS);
    const doorWay = world.graph.cheapest(from, to, { ...graphSettings(options, speed, G), noTransporter: true, limit: Infinity });
    let doors = doorWay && computeRoute(from, to, corridorSettings({ ...options, noTransporter: true }, doorWay.maps, G), G);
    if (!doors && doorWay?.edges?.length) doors = planDoorEdges(from, to, doorWay.edges, options, G);
    if (doors && (!best || damp === Infinity || routeSeconds(doors, from, speed, options, G) < routeSeconds(best, from, speed, options, G))) {
      best = doors;
    } else if (damp === Infinity && best?.some(step => step.npc)) {
      best = null;
    }
  }
  return best && betterCorridor(from, to, options, G, speed, best);
}

/** The planner's choice, compared with a Town cast at the start, without Town, and with a short trip through two doors. */
function plannedPlot(from, to, options, G, speed) {
  let best = computeRoute(from, to, options, G);
  if (!best && G.maps[from.map] && !from.map.startsWith("zone_") && (!from.in || from.in === from.map) && !targetsBlocked(from, options, G)) {
    const leave = options?.canLeave && (LEAVE_MAPS.includes(from.map) || options?.solo);
    const map = leave ? "main" : from.map, spawn = G.maps[map]?.spawns?.[0];
    if (!spawn?.every(Number.isFinite) || spawn.length < 2 || options?.avoidMaps?.includes(map) ||
        (!leave && (!options?.useTown || !townAllowed(map, options, G) || Math.hypot(from.x - spawn[0], from.y - spawn[1]) < 1))) return null;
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
  let seconds = routeSeconds(best, from, speed, options, G);
  function consider(candidate) {
    if (!candidate?.length) return;
    const cost = routeSeconds(candidate, from, speed, options, G);
    if (cost < seconds || (cost === seconds && !candidate.some(s => s.town))) {
      best = candidate;
      seconds = cost;
    }
  }
  if (best.some(step => step.leave) && !LEAVE_MAPS.includes(from.map) && !options?.solo) {
    consider(computeRoute(from, to, { ...options, canLeave: false }, G));
  }
  if (from.map === to.map && best.length === 1 && !best[0].transport && !best[0].town) {
    consider(doorShortcut(from, to, options, G, speed, seconds));
  }
  if (!options?.useTown || !townAllowed(String(from.map), options, G)) return best;
  const cast = townSeconds(options);
  if (seconds <= cast && !best[0].town) return best;
  if (best.some(step => step.town) && couldBeat(from, to, { ...options, useTown: false }, G, speed, seconds + 0.01)) {
    consider(computeRoute(from, to, { ...options, useTown: false }, G));
  }
  const spawn = G.maps[from.map]?.spawns?.[0];
  if (!spawn || best[0].town || !Number.isFinite(spawn[0]) || !Number.isFinite(spawn[1]) ||
      Math.hypot(from.x - spawn[0], from.y - spawn[1]) < 1) return best;
  const near = Number(options.getWithin) > 0 ? Number(options.getWithin) : 0;
  const beyond = Math.hypot(to.x - spawn[0], to.y - spawn[1]);
  if (best.length === 1 && !best[0].transport && cast + Math.max(0, beyond - near) / speed >= seconds) return best;
  const warp = { map: from.map, x: spawn[0], y: spawn[1], town: true };
  if (to.map === from.map && (beyond === 0 || beyond < near)) consider([warp]);
  else if (couldBeat({ ...from, x: warp.x, y: warp.y }, to, options, G, speed, seconds - cast)) {
    const rest = computeRoute({ ...from, x: warp.x, y: warp.y }, to, { ...options, canStep: undefined }, G);
    if (rest?.length && !rest[0].town) consider([warp, ...rest]);
  }
  return best;
}

function computeRoute(from, to, options, G) {
  const pf = from && to && ensurePrepared(G);
  if (!pf || !readyZones(pf, G, String(from.map || ""), String(to.map || ""))) return null;
  const [goal, settings] = standableGoal(to, options, G);
  const start = standableStart(from, options, G) || from;
  let plot = planSmartPlot(start, goal, settings, G);
  if (!plot) {
    plot = planNearSmartPlot(start, goal, settings, G);
    if (plot && options?._meta) options._meta.partial = true;
  }
  if (plot && options?.routeMaps) {
    let i = 0;
    if (plot.some(s => s.transport && s.map !== options.routeMaps[++i]) || i !== options.routeMaps.length - 1) return null;
  }
  if (plot && start !== from && !plot[0].town) plot.unshift({ map: start.map, x: start.x, y: start.y });
  return plot && plot.some(step => step.transport) ? stopAtDoorReach(plot, { map: String(from.map), x: Number(from.x), y: Number(from.y) }, G) : plot;
}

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

/** A goal so close to a wall that the body does not fit is replaced by the closest spot where it does, preserving explicit within-range circles. */
function standableGoal(to, options, G) {
  const pf = to && ensurePrepared(G);
  if (!pf || !pf.isWalkable) return [to, options];
  if (options?.exact || options?.goal === "exact") return [to, { ...options, getWithin: 0 }];
  const map = String(to.map), x = Number(to.x), y = Number(to.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return [to, options];
  if (options?.goal === "within" || options?.strictWithin) return [to, options];
  if (pf.isWalkable(map, x, y)) return [to, options];
  const radius = Math.max(20, Number(options?.getWithin) || 20);
  const spot = pf.findClosestWalkable(map, x, y, Math.min(20, radius));
  return spot && Math.hypot(spot.x - x, spot.y - y) <= radius
    ? [{ ...to, x: spot.x, y: spot.y }, { ...options, getWithin: undefined }]
    : [to, options];
}

/** When nobody can stand on the goal itself: the way to the nearest spot where one can, unless exact or strict within-range was requested. */
function planNearSmartPlot(from, to, options, G) {
  if (options?.exact || options?.goal === "exact" || options?.goal === "within" || options?.strictWithin ||
      lastPrepareError || !preparedG || String(to?.map || "").startsWith("zone_")) return null;
  const spot = loadPathfinder().findClosestWalkable?.(String(to.map), Number(to.x), Number(to.y), 150);
  if (!spot || (spot.x === to.x && spot.y === to.y)) return null;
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
    opts.avoidMaps = options.avoidMaps.slice();
  }
  if (G.maps.bank_b || G.maps.bank_u) {
    const locked = LOCKED_MAPS.filter(name => name !== mapFrom && name !== mapTo && !options?.unlocked?.[name]);
    if (locked.length) opts.avoidMaps = (opts.avoidMaps || []).concat(locked);
  }
  if (G.maps.cyberland && (!options?.canLeave || options?.targets > 5) && mapFrom !== "cyberland" && mapTo !== "cyberland") {
    opts.avoidMaps = (opts.avoidMaps || []).concat("cyberland");
  }
  const blockedTargets = targetsBlocked(from, options, G);
  const hardNoNpc = !!(options?.noTransporter || dampenedSeconds(options) === Infinity);
  const convert = nodes => {
    const plot = convertNodesToSmartPlot(nodes, mapFrom, options);
    if (!plot) return null;
    let curMap = mapFrom;
    for (const step of plot) {
      if (step.leave && (!options?.canLeave || blockedTargets)) return null;
      if (step.town && !townAllowed(step.map, options, G)) return null;
      if (step.transport && !step.leave) {
        if (blockedTargets || curMap === "jail") return null;
        if (LOCKED_MAPS.includes(step.map) && G.maps[step.map]?.mount && !options?.unlocked?.[step.map]) return null;
        if (step.npc) {
          const hasTable = G.npcs?.transporter?.places && Object.keys(G.npcs.transporter.places).length > 0;
          if (hardNoNpc || (hasTable && !transporterOf(G, curMap, step.map, step.s || 0))) return null;
        } else if (options?.protectedBlocked && curMap === mapFrom) {
          const places = exitPlaces(G, curMap, step.map, step.s || 0);
          if (places.length && places.every(p => p.lock === "protected")) return null;
        }
      }
      curMap = step.map;
    }
    return plot;
  };
  try {
    opts.keys = [];
    if (typeof from.in === "string" && from.in) opts.fromInstance = from.in;
    if (typeof to.in === "string" && to.in) opts.toInstance = to.in;
    lastPrepareError = null;
    const raw = pf.getPath(mapFrom, xFrom, yFrom, mapTo, xTo, yTo, opts);
    if (raw?.length) {
      const converted = convert(raw);
      if (converted) return converted;
    }
    if (mapFrom === mapTo || mapFrom.startsWith("zone_") || mapTo.startsWith("zone_") || blockedTargets ||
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
    learned: world.graph ? world.graph.size() + world.choices.size + world.reasons.size : 0,
    lastError: lastPrepareError ? String(lastPrepareError.message || lastPrepareError) : null,
  };
}

module.exports = {
  warmPathfinder,
  DEFAULT_IGNORE_MAPS,
  convertNodesToSmartPlot,
  computeSmartPlot,
  accessOf,
  getPathfinderStatus,
  invalidateWalls,
  releaseGameData,
};
