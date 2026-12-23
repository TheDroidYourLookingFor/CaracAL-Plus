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
    pf.prepare(G, DEFAULT_IGNORE_MAPS);
    preparedG = G;
    lastPrepareError = null;
    return pf;
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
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
    const raw = pf.getPath(mapFrom, xFrom, yFrom, mapTo, xTo, yTo, opts);
    return convertNodesToSmartPlot(raw);
  } catch (err) {
    lastPrepareError = err;
    return null;
  }
}

function getPathfinderStatus() {
  return {
    loaded: Boolean(pathfinderModule),
    prepared: Boolean(preparedG),
    lastError: lastPrepareError ? String(lastPrepareError.message || lastPrepareError) : null,
  };
}

module.exports = {
  DEFAULT_IGNORE_MAPS,
  convertNodesToSmartPlot,
  computeSmartPlot,
  getPathfinderStatus,
};
