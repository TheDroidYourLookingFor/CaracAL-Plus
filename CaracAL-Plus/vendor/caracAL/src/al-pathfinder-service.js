const DEFAULT_IGNORE_MAPS = [
  "abtesting",
  "cgallery",
  "cyberland",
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
    preparedG = G;
    lastPrepareError = null;
    return pf;
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
}

/** Prepare static geometry before login, skipping short-lived Ponty visits. */
function warmPathfinder(G, storage, name) {
  try {
    const sweep = JSON.parse(storage?.getItem(name + ".MerchantPontyServerCycle.state") || "null");
    if (["checking", "switching"].includes(sweep?.phase) && Date.now() - sweep.startedAt < 1800000) return false;
  } catch (_) {}
  return Boolean(ensurePrepared(G));
}

function convertNodesToSmartPlot(nodes) {
  if (!Array.isArray(nodes) || !nodes.length) return null;
  const plot = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n || typeof n.map !== "string" || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
    if (i === 0 && n.method === "move") {
      plot.push({ map: n.map, x: n.x, y: n.y });
      continue;
    }
    if (n.method === "leave" || n.method === "enter") return null;
    if (n.method === "town") {
      plot.push({ map: n.map, x: n.x, y: n.y, town: true });
    } else if (n.method === "door" || n.method === "transport") {
      const step = { map: n.map, x: n.x, y: n.y, transport: true };
      if (Number.isFinite(n.spawn)) step.s = n.spawn;
      plot.push(step);
    } else {
      plot.push({ map: n.map, x: n.x, y: n.y });
    }
  }
  return plot.length ? plot : null;
}

function computeSmartPlot(from, to, options, G) {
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
  if (options && options.useTown === false) {
    opts.avoidTown = true;
  }
  if (options && Number.isFinite(Number(options.getWithin)) && Number(options.getWithin) >= 0) {
    opts.getWithin = Number(options.getWithin);
  }
  if (options && Array.isArray(options.avoidMaps) && options.avoidMaps.length) {
    opts.avoidMaps = options.avoidMaps;
  }
  try {
    if (Array.isArray(options?.keys)) opts.keys = options.keys.filter(key => typeof key === "string");
    if (typeof from.in === "string" && from.in) opts.fromInstance = from.in;
    if (typeof to.in === "string" && to.in) opts.toInstance = to.in;
    if (mapFrom.startsWith("zone_") || mapTo.startsWith("zone_")) {
      for (const name of zones.keys()) {
        if (!G.maps[name] || !G.geometry[name]) {
          pf.removeMap(name);
          zones.delete(name);
        }
      }
      for (const name of new Set([mapFrom, mapTo])) {
        if (!name.startsWith("zone_")) continue;
        const old = zones.get(name);
        if (old && old.geometry === G.geometry[name] && old.map === G.maps[name]) continue;
        if (!pf.prepareMap(G, name)) return null;
        zones.set(name, { geometry: G.geometry[name], map: G.maps[name] });
      }
    }
    lastPrepareError = null;
    const raw = pf.getPath(mapFrom, xFrom, yFrom, mapTo, xTo, yTo, opts);
    if (raw?.length) {
      const plot = convertNodesToSmartPlot(raw);
      const maps = options?.routeMaps;
      if (!plot || !Array.isArray(maps) || maps.length > 12 || maps[0] !== mapFrom ||
          maps.at(-1) !== mapTo || maps.some(m => typeof m !== "string" || m.startsWith("zone_"))) return plot;
      const matches = steps => {
        let i = 0;
        return steps && steps.every(step => !step.transport || step.map === maps[++i]) && i === maps.length - 1;
      };
      if (matches(plot)) return plot;
      try {
        const avoidMaps = Object.keys(G.maps).filter(m => !maps.includes(m));
        if (opts.avoidMaps) avoidMaps.push(...opts.avoidMaps);
        const shared = convertNodesToSmartPlot(pf.getPath(mapFrom, xFrom, yFrom, mapTo, xTo, yTo, { ...opts, avoidMaps }));
        if (matches(shared)) return shared;
      } catch (err) {
        lastPrepareError = err;
      }
      return plot;
    }
    if (mapFrom === mapTo || mapFrom.startsWith("zone_") || mapTo.startsWith("zone_") ||
        (from.in && from.in !== mapFrom) || (to.in && to.in !== mapTo)) return null;
    const spawn = G.maps[mapFrom]?.spawns?.[0];
    if (options?.useTown === true && Number.isFinite(spawn?.[0]) && Number.isFinite(spawn[1]) &&
        Math.hypot(xFrom - spawn[0], yFrom - spawn[1]) > 20) {
      const route = convertNodesToSmartPlot(pf.getPath(mapFrom, spawn[0], spawn[1], mapTo, xTo, yTo,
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
      const route = convertNodesToSmartPlot(pf.getPath(mapFrom, x, y, mapTo, xTo, yTo, opts));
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
};
