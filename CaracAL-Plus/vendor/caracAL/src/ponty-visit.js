function realmOf(server) {
  return server?.region && server.id ? server.region + server.id : null;
}

function pontyVisit(raw, realm, previous, now = Date.now()) {
  let state;
  try { state = JSON.parse(raw); } catch { return null; }
  if (state?.version !== 1 || state.phase !== "switching" || !Array.isArray(state.servers)) return null;
  const { index, startedAt, commandedAt } = state;
  const home = realmOf(state.home);
  const destination = realmOf(state.target);
  if (!home || !destination || home === destination || home !== realmOf(state.servers[0]) ||
      !Number.isInteger(index) || index < 1 || index > 12 ||
      destination !== realmOf(state.servers[index]) || destination !== String(realm).replace(/^SR_/, "") ||
      !Number.isFinite(startedAt) || !Number.isFinite(commandedAt) ||
      startedAt > commandedAt || now - startedAt > 1800000 ||
      commandedAt > now || now - commandedAt > 30000) return null;
  if (previous && (previous.startedAt !== startedAt || previous.home !== home ||
      previous.index + 1 !== index || previous.destination === destination)) return null;
  return { home, destination, index, startedAt };
}

function visitFlags(args) {
  return args.some(arg => /^--(?:no-)?expose[-_]gc(?:=|$)/.test(arg)) ? args : [...args, "--expose-gc"];
}

/** Run after the old socket callback has unwound, before allocating the next pair of windows. */
async function collectVisit(collect = global.gc) {
  if (typeof collect !== "function") return;
  const start = performance.now();
  const before = process.memoryUsage().heapUsed;
  await collect({ type: "major", execution: "async" });
  const stats = require("node:v8").getHeapStatistics();
  return {
    ms: Math.round(performance.now() - start),
    freedMiB: Math.round((before - stats.used_heap_size) / 1048576),
    heapMiB: Math.round(stats.used_heap_size / 1048576),
    contexts: stats.number_of_native_contexts,
  };
}

module.exports = { pontyVisit, visitFlags, collectVisit };
