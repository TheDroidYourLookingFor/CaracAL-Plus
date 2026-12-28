/** Runs inside the character's runner. One position and one failed step survive route resets. */
function createPathGuard() {
  const unlocked = { bank_b: false, bank_u: false };
  const entryKeys = new Map();
  for (const [name, map] of Object.entries(G.maps)) {
    for (const door of map.doors || []) {
      if (door[7] === "key" && door[8]) entryKeys.set(door[4], { key: door[8], map: name, spawn: door[6] });
    }
  }
  function readBank() {
    const account = character.bank?.unlocked || character.user?.unlocked;
    if (account?.bank_b || character.map === "bank_b") unlocked.bank_b = true;
    if (account?.bank_u || character.map === "bank_u") unlocked.bank_u = true;
  }
  const stats = globalThis.__caracalPathStats ||= { plans: 0, rejected: 0, lost: 0, stalls: 0, fallbacks: 0, recovered: 0 };
  const travelTimes = globalThis.__caracalTravelTimes ||= { town: [], door: [] };
  let crossing = null, trip = null, paced = 0;
  /** Times each Town cast and door from the order until the character can walk again. Transporters are not doors and are left out. */
  function measure(now) {
    if (!crossing) return;
    const seconds = (now - crossing.at) / 1000, casting = !!(character.c && character.c.town);
    if (seconds > 10 || character.rip) crossing = null;
    else if (casting) crossing.cast = true;
    else if (is_transporting(character)) return;
    else if (crossing.town ? crossing.cast : character.map !== crossing.map) {
      if (!crossing.town) stats.crossed = { at: now, map: character.map, from: crossing.map, seconds };
      const list = travelTimes[crossing.town ? "town" : "door"];
      if (crossing.town ? seconds >= 3 : (G.maps[crossing.map]?.doors || []).some(door => door[4] === character.map)) list.push(seconds);
      if (list.length > 9) list.shift();
      if (trip) trip[crossing.town ? "town" : "door"] += seconds;
      crossing = null;
    }
  }
  function watchStep(now) {
    const step = smart.found && !character.moving && smart.plot[0];
    if (step && (step.town || step.transport) && !step.leave && !crossing) crossing = { at: now, map: character.map, town: !!step.town, cast: false };
  }
  /** Compares the planned time of a finished trip with the time it took. */
  function endTrip(now) {
    if (trip?.seconds > 0 && !character.rip && trip.map === smart.map && trip.x === smart.x && trip.y === smart.y && character.map === smart.map && Math.hypot(character.real_x - smart.x, character.real_y - smart.y) <= Math.max(60, trip.edge + 20)) {
      stats.arrival = { at: now, map: trip.map, x: trip.x, y: trip.y, seconds: (now - trip.at) / 1000 };
      stats.route = { ...trip.route, took: (now - trip.at) / 1000, town: trip.town, door: trip.door, wait: trip.wait / 1000 };
      stats.trips = (stats.trips || 0) + 1;
      stats.planned = (stats.planned || 0) + trip.seconds;
      stats.took = (stats.took || 0) + (now - trip.at) / 1000;
    }
    if (trip && stats.route?.took == null) stats.route = null;
    trip = null;
    paced = 0;
  }
  let map, instance, x, y, since, failed, failures = 0, townFailures = 0, retryAt = 0, pending = false, active = false;
  function observe(now) {
    if (map !== character.map || instance !== character.in ||
        Math.hypot(character.real_x - x, character.real_y - y) >= 12) {
      if (pending && active) stats.recovered++;
      map = character.map;
      instance = character.in;
      x = character.real_x;
      y = character.real_y;
      since = now;
      failed = null;
      pending = false;
      failures = retryAt = 0;
    }
  }
  function fail(step, stalled) {
    const now = Date.now();
    observe(now);
    if (stalled) stats.stalls++;
    else stats.lost++;
    failed = step;
    pending = true;
    since = now;
    failures++;
    smart.plot = [];
    smart.searching = smart.found = smart.try_exact_spot = false;
    if (failures >= 3) {
      retryAt = now + 2500;
      smart.moving = false;
      smart.on_done(false, "failed");
    }
  }
  return {
    stats, fail, unlocked,
    /** The usual time of a Town cast or a door, once three were seen. A door also costs the moment until the next step starts. */
    seconds(kind) {
      const list = travelTimes[kind].slice().sort((a, b) => a - b);
      return list.length < 3 ? undefined : Math.max(kind === "door" ? .3 : 3, list[list.length >> 1]);
    },
    /** Keeps why the planner chose this route. The first plan of a trip is the one its time is compared with. */
    planned(report, peers) {
      const now = Date.now(), route = { to: smart.map, x: smart.x, y: smart.y, maps: report.maps.join(" > "), reason: report.reason, seconds: report.ownSeconds,
        slowest: report.slowest < 0 ? (report.group ? character.name : "") : peers?.[report.slowest]?.name || "", team: !report.group && report.slowest < 0 ? null : report.seconds };
      if (!trip || trip.x !== smart.x || trip.y !== smart.y || trip.map !== smart.map) trip = { at: now, edge: smart.edge || 0, map: smart.map, x: smart.x, y: smart.y, seconds: report.ownSeconds, route, town: 0, door: 0, wait: 0 };
      stats.route = route;
    },
    /** A bank key must be redeemed in the bank. Instance keys are spent by enter, never by transport. */
    accessIssue() {
      readBank();
      const target = smart.map;
      if (target === character.map) return null;
      const bankKey = target === "bank_b" ? "bkey" : target === "bank_u" ? "ukey" : null;
      if (bankKey && unlocked[target]) return null;
      const entry = entryKeys.get(target);
      const key = bankKey || entry?.key;
      if (!key) return null;
      const carried = (character.items || []).some(item => item?.name === key && item.q !== 0);
      if (entry && (carried || (smart.in && smart.in !== target))) {
        const spot = G.maps[entry.map].spawns?.[entry.spawn];
        const reason = "entry_required:" + target;
        if (!spot || (character.map === entry.map && Math.hypot(character.real_x - spot[0], character.real_y - spot[1]) <= 120)) return reason;
        const done = smart.on_done;
        smart.map = entry.map;
        smart.in = undefined;
        smart.x = spot[0];
        smart.y = spot[1];
        smart.on_done = (ok, failure) => done(false, ok ? reason : failure);
        return null;
      }
      if (carried) return "unlock_required:" + key;
      if (bankKey && !character.bank && !character.user) return "bank_access_unverified:" + target;
      return "missing_key:" + key;
    },
    doorAllowed(door) {
      if (door[7] === "key") return false;
      if (door[7] === "ulocked" && G.maps[door[4]]?.mount) return !!unlocked[door[4]];
      return door[8] !== "complicated" || door[7] === "ulocked";
    },
    townAllowed(name) {
      return name !== "jail" && !name.startsWith("zone_") && !G.maps[name]?.event &&
        !G.maps[name]?.generated && !(character.targets > 5);
    },
    /** A Town cast that a hit or a skill ended: the route goes on with a new plan from here, without Town after the second time. */
    townFailed() {
      crossing = null;
      if (character.rip) return false;
      if (++townFailures >= 2) smart.use_town = false;
      smart.plot = [];
      smart.searching = smart.found = smart.try_exact_spot = false;
      since = Date.now();
      return true;
    },
    /** Try nearby corners with the runner's collision checks, keeping the final point and all transitions fixed. */
    repair(x, y, plot, walks) {
      let end = 0;
      while (end < plot.length && !plot[end].town && !plot[end].transport) {
        if (plot[end].map !== character.map || ++end > 16) return null;
      }
      if (end < 2) return null;
      const offsets = [[0,0],[0,6],[0,-6],[6,0],[-6,0],[6,6],[6,-6],[-6,6],[-6,-6]];
      let frontier = [{ x, y, cost: 0 }], budget = 480;
      for (let i = 0; i < end; i++) {
        const next = [];
        for (const [dx, dy] of offsets) {
          if (i === end - 1 && (dx || dy)) break;
          const step = { map: character.map, x: plot[i].x + dx, y: plot[i].y + dy };
          if (this.blocked(step)) continue;
          for (const prev of frontier) {
            if (--budget < 0) return null;
            if (!walks(prev.x, prev.y, step)) continue;
            next.push({ x: step.x, y: step.y, cost: prev.cost + dx*dx + dy*dy, prev });
            break;
          }
        }
        if (!next.length) return null;
        frontier = next.sort((a, b) => a.cost - b.cost);
      }
      const result = plot.slice();
      let node = frontier[0];
      for (let i = end - 1; i >= 0; i--, node = node.prev) {
        result[i] = { map: character.map, x: node.x, y: node.y };
      }
      return result;
    },
    begin() {
      const now = Date.now();
      observe(now);
      if (!active) since = now;
      active = true;
      stats.firstAt ||= now;
      stats.plans++;
      return failures < 2;
    },
    blocked(step) {
      return failed && step.map === failed.map && Math.hypot(step.x - failed.x, step.y - failed.y) < 1;
    },
    rejected() { stats.rejected++; pending = true; },
    tick() {
      if (character.bank) readBank();
      const now = Date.now();
      measure(now);
      if (!smart.moving) {
        endTrip(now);
        active = pending = false;
        townFailures = 0;
        since = now;
        return false;
      }
      observe(now);
      if (now < retryAt) return true;
      if (retryAt) { retryAt = 0; failures = 0; }
      if (smart.town || character.c && character.c.town || is_transporting(character) ||
          character.rip || !can_walk(character)) {
        since = now;
        return true;
      }
      if (!active || !smart.found) {
        since = now;
        return false;
      }
      const flags = smart.flags;
      if (flags?.trioPace && !character.moving && smart.plot.length) {
        if (flags.trioPace(smart.plot[0], flags)) {
          if (trip && paced) trip.wait += Math.min(1000, now - paced);
          paced = since = now;
          return true;
        }
        paced = 0;
        flags.lastMap = character.map;
      }
      if (flags?.trioCheckTown && character.map !== flags.trioCheckMap && smart.plot.length) {
        flags.trioCheckMap = character.map;
        if (flags.trioCheckTown()) return true;
      }
      watchStep(now);
      if (now - since < 6000) return false;
      fail(smart.plot[0], true);
      return true;
    }
  };
}

/**
 * Keep the game's route queue, edge rules and movement executor intact.
 * When CaracAL+ injects __caracalALPathfind (Rust/WASM ALPathfinder), try it
 * first inside start_pathfinding() and fall back seamlessly to the optimized bfs().
 * Its first step can touch a fence the character stands against, which the game refuses: then the route
 * starts with a small step away from it, or the optimized bfs() plans it.
 */
function optimizeRunnerPathfinding(source) {
  const goal = "if (c_dist < smart.edge) {";
  const edge = "if (can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(";
  if (source.split(goal).length !== 2 || source.split(edge).length !== 2) return source;

  let out = source
    .replace(/if \(\(smart\.map != "bank" && door\[4\] == "bank" && !G\.maps\[current\.map\]\.mount\) \|\| door\[8\] == "complicated"\) return;/,
      'if (globalThis.__caracalPathGuard && !globalThis.__caracalPathGuard.doorAllowed(door)) return; if (door[4] === "bank" && !G.maps[current.map].mount && !["bank", "bank_b", "bank_u"].includes(smart.map)) return;')
    .replace("if (smart.use_town) qpush(", "if (smart.use_town && (!globalThis.__caracalPathGuard || globalThis.__caracalPathGuard.townAllowed(current.map))) qpush(")
    .replace("if (mssince(timer) > ((!parent.is_hidden() && 40) || 500)) return;",
      "if (mssince(timer) > 40) return;")
    .replace(goal, `if (c_dist < smart.edge ||
          (start % 16 === 0 && can_move({ map: current.map, x: current.x, y: current.y,
            going_x: smart.x, going_y: smart.y, base: character.base }))) {`)
    .replace(edge, `if (!visited[current.map + "-" + new_x + "-" + new_y] &&
          can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(`);

  const startIdx = out.indexOf("function start_pathfinding()");
  if (startIdx !== -1) {
    const tail = out.slice(startIdx, startIdx + 700);
    const bfsMatch = /([ \t]*)bfs\(\);/.exec(tail);
    if (bfsMatch) {
      const indent = bfsMatch[1];
      const absIdx = startIdx + bfsMatch.index;
      const alpfHook = `${indent}var _guard = globalThis.__caracalPathGuard || (globalThis.__caracalPathGuard = (${createPathGuard.toString().replace(/\n/g, "\n\t")})());
${indent}var _issue = _guard.accessIssue();
${indent}if (_issue) {
${indent}\tsmart.searching = smart.moving = false;
${indent}\tsmart.on_done(false, _issue);
${indent}\treturn;
${indent}}
${indent}var _guardReady = _guard.begin() && typeof __caracalALPathfind === "function", _alpfErrReason;
if (_guardReady) {
${indent}\ttry {
${indent}\t\tvar _trioPeers = smart.flags && smart.flags.trioPeers;
${indent}\t\tif (_trioPeers) delete smart.flags.trioPeers;
${indent}\t\tvar _alpfReport = null, _alpfPeers = _trioPeers;
${indent}\t\tvar _alpfFrom = function (x, y) { return __caracalALPathfind(
${indent}\t\t\t{ map: character.map, in: character.in, x: x, y: y },
${indent}\t\t\t{ map: smart.map, in: smart.in, x: smart.x, y: smart.y },
${indent}\t\t\t{ speed: character.speed, useTown: smart.use_town, targets: character.targets, unlocked: _guard.unlocked, peers: _trioPeers, routeMaps: smart.flags && smart.flags.trioRoute, routeDoor: smart.flags && smart.flags.trioDoor, waypoint: smart.flags && smart.flags.trioWaypoint, getWithin: smart.edge, canLeave: true, townSeconds: _guard.seconds("town"), doorSeconds: _guard.seconds("door"), reportRoute: function (report) { _alpfReport = report; }, canStep: typeof can_move_to === "function" ? can_move_to : null }
${indent}\t\t); };
${indent}\t\tvar _alpfWalks = function (x, y, step) { return step.town || step.transport || step.map !== character.map ||
${indent}\t\t\tcan_move({ map: character.map, x: x, y: y, going_x: step.x, going_y: step.y, base: character.base }); };
${indent}\t\tvar _alpfValid = function (x, y, steps) {
${indent}\t\t\tfor (var step of steps) {
${indent}\t\t\t\tif (step.town || step.transport) break;
${indent}\t\t\t\tif (step.map !== character.map || _guard.blocked(step) || !_alpfWalks(x, y, step)) return false;
${indent}\t\t\t\tx = step.x; y = step.y;
${indent}\t\t\t}
${indent}\t\t\treturn true;
${indent}\t\t};
${indent}\t\tvar _alpfPlot = _alpfFrom(character.real_x, character.real_y);
${indent}\t\tif (_trioPeers && _alpfPlot && code_settings.log_smart_move !== false) console.log("Trio route", _trioPeers.length + 1, character.map, _alpfPlot.filter(s => s.transport).map(s => s.map).join(">"));
${indent}\t\t_trioPeers = null;
${indent}\t\tif (_alpfPlot && _alpfPlot.length && !_alpfValid(character.real_x, character.real_y, _alpfPlot)) {
${indent}\t\t\t_guard.rejected();
${indent}\t\t\tvar _alpfNear = [[0, 6], [0, -6], [6, 0], [-6, 0], [6, 6], [-6, 6], [6, -6], [-6, -6], [0, 14], [0, -14], [14, 0], [-14, 0]];
${indent}\t\t\t_alpfPlot = _guard.repair(character.real_x, character.real_y, _alpfPlot, _alpfWalks);
${indent}\t\t\tfor (var _alpfI = 0; _alpfI < _alpfNear.length && !_alpfPlot; _alpfI++) {
${indent}\t\t\t\tvar _alpfStep = { map: character.map, x: character.real_x + _alpfNear[_alpfI][0], y: character.real_y + _alpfNear[_alpfI][1] };
${indent}\t\t\t\tif (!_alpfWalks(character.real_x, character.real_y, _alpfStep)) continue;
${indent}\t\t\t\tvar _alpfRest = _alpfFrom(_alpfStep.x, _alpfStep.y);
${indent}\t\t\t\tif (_alpfRest && _alpfRest.length && _alpfValid(_alpfStep.x, _alpfStep.y, _alpfRest)) _alpfPlot = [_alpfStep].concat(_alpfRest);
${indent}\t\t\t}
${indent}\t\t}
${indent}\t\tif (_alpfPlot && _alpfPlot.length) {
${indent}\t\t\tsmart.plot = _alpfPlot;
${indent}\t\t\tif (_alpfReport) _guard.planned(_alpfReport, _alpfPeers);
${indent}   if (_alpfPlot[0].town && smart.flags && smart.flags.trioRoute && code_settings.log_smart_move !== false)
${indent}       console.log("Trio Town", character.map, character.real_x, character.real_y, character.speed, smart.map, smart.x, smart.y, !!smart.flags.trioWaypoint);
${indent}\t\t\tvar _alpfLast = _alpfPlot[_alpfPlot.length - 1];
${indent}\t\t\tif (_alpfLast.map === smart.map && (_alpfLast.x !== smart.x || _alpfLast.y !== smart.y) &&
${indent}\t\t\t\tcan_move({ map: smart.map, x: _alpfLast.x, y: _alpfLast.y, going_x: smart.x, going_y: smart.y, base: character.base })) {
${indent}\t\t\t\tsmart.try_exact_spot = true;
${indent}\t\t\t\tsmart.plot.push({ map: smart.map, x: smart.x, y: smart.y });
${indent}\t\t\t}
${indent}\t\t\tsmart.found = true;
${indent}\t\t\tsmart.searching = false;
${indent}\t\t\tif (code_settings.log_smart_move !== false) game_log(parent.phrase("code.path_found"), "#C882D1");
${indent}\t\t\treturn;
${indent}\t\t}
${indent}\t} catch (_alpfErr) { _alpfErrReason = "planner error"; }
${indent}}
${indent}_guard.stats.fallbacks++;
var _history = _guard.stats.history || (_guard.stats.history = []);
_history.unshift({ at: Date.now(), from: character.map, map: smart.map, reason: !_guardReady ? "retry delay or unavailable" : _alpfErrReason || (_alpfReport && !_alpfReport.maps?.length ? _alpfReport.reason : "no usable route") });
if (_history.length > 3) _history.pop();
${indent}bfs();`;
      out = out.slice(0, absIdx) + alpfHook + out.slice(absIdx + bfsMatch[0].length);
    }
  }
  const door = /parent\.push_deferred\("transport"\);\s*parent\.socket\.emit\("transport", \{ to: current\.map, s: current\.s \}\);/;
  if (door.test(out)) out = out.replace(door, code => `if (current.leave) { parent.push_deferred("leave"); parent.socket.emit("leave"); }
\t\t\telse { ${code} }`);
  else out = out.replace("canLeave: true", "canLeave: false");
  const lost = /game_log\(parent\.phrase\("code\.path_lost"\), "#CF5B5B"\);\s*(?:smart\.plot = \[\];\s*smart\.flags = \{\};\s*smart\.searching = smart\.found = false;|smart_move\(\{ map: smart\.map, x: smart\.x, y: smart\.y \}, smart\.on_done\);)/;
  if (!out.includes("var _guard = globalThis.__caracalPathGuard") || !lost.test(out)) return out;
  out = out.replace(/(if \(smart\.moving && \(result\.failed \|\| result\.success === false\)\) \{)(\s*)(smart\.moving = false;)/,
    '$1$2if (result.reason !== "disconnected" && globalThis.__caracalPathGuard && globalThis.__caracalPathGuard.townFailed()) return;$2$3');
  return out.replace("function smart_move_logic() {", `globalThis.__caracalPathStats = { plans: 0, rejected: 0, lost: 0, stalls: 0, fallbacks: 0, recovered: 0 };
function smart_move_logic() {
    if (globalThis.__caracalPathGuard && globalThis.__caracalPathGuard.tick()) return;`)
    .replace("((smart.try_exact_spot && !smart.plot.length) || can_move_to(current.x, current.y))",
      "can_move_to(current.x, current.y)")
    .replace(lost, `globalThis.__caracalPathGuard.fail(current, false);`);
}

module.exports = { optimizeRunnerPathfinding };
