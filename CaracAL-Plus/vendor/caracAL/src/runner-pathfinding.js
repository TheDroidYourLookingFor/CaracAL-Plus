/** Runs inside the character's runner. Tracks pending transitions, scoped failure backoff and arrival checks. */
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
  const travelTimes = globalThis.__caracalTravelTimes ||= { town: [], door: [], npc: [] };
  if (!Array.isArray(travelTimes.npc)) travelTimes.npc = [];
  const PERMANENT_DENIALS = {
    transport_cant_locked: true,
    cant_enter: true,
    key: true,
    transport_cant_invalid: true,
    transport_cant_item: true,
    cave_closed: true,
    use_exit: true,
  };
  const TEMPORARY_BLOCKS = {
    cant_escape: true,
    transport_cant_dampened: true,
    bank_opi: true,
    bank_opx: true,
    cave_paused: true,
    seal_closed: true,
    transport_cant_protection: true,
    dampened: true,
  };
  const UNAVAILABLE_INSTANCES = { dungeon0: true, cgallery: true, shellsisland: true };
  let crossing = null, trip = null, paced = 0, tripGen = 0, pending = null, tripFailed = false;
  let localCorrections = 0, replanCount = 0, tempRetries = 0, bankArrivedAt = 0;

  function geoVersion(name) {
    const geo = G?.geometry?.[name];
    if (!geo) return "0";
    return (geo.version || 0) + ":" + (geo.x_lines?.length || 0) + ":" + (geo.y_lines?.length || 0);
  }
  function scopeKey() {
    const goal = smart.flags && smart.flags.__goal;
    const tx = Number.isFinite(Number(smart.x)) ? Math.round(Number(smart.x) / 16) : 0;
    const ty = Number.isFinite(Number(smart.y)) ? Math.round(Number(smart.y) / 16) : 0;
    return [character.map, character.in || "", smart.map, smart.in || "", tx, ty, goal ? goal.kind : "default", geoVersion(character.map)].join("|");
  }
  const failureScopes = new Map();
  function getScope(create) {
    const key = scopeKey();
    let entry = failureScopes.get(key);
    if (!entry && create) {
      entry = { failed: null, failures: 0, retryAt: 0, pending: false };
      failureScopes.set(key, entry);
      if (failureScopes.size > 16) failureScopes.delete(failureScopes.keys().next().value);
    }
    return entry;
  }
  function clearScope() {
    failureScopes.delete(scopeKey());
  }

  function hasGatekeeper(mapName) {
    const name = mapName || character.map;
    const entities = typeof parent !== "undefined" && parent && parent.entities;
    if (!entities) return false;
    const defs = (G.maps[name]?.monsters || []).filter(m => m.gatekeeper).map(m => m.type);
    for (const id in entities) {
      const entity = entities[id];
      if (!entity || entity.dead || entity.type !== "monster") continue;
      if (entity.map_def?.gatekeeper || defs.includes(entity.mtype)) return true;
    }
    return false;
  }
  function doorDistance(mapDef, door, px, py) {
    const spawn = mapDef?.spawns?.[door[6]];
    if (!spawn) return Infinity;
    return Math.hypot(Math.max(Math.abs(px - spawn[0]) - door[2] / 2 - 13, 0), Math.max(spawn[1] - door[3] - py, py - 35 - spawn[1], 0));
  }
  function matchingDoor(mapName, target, spawn) {
    const mapDef = G.maps[mapName];
    if (!mapDef) return null;
    for (const door of mapDef.doors || []) {
      if (door[4] === target && (door[5] || 0) === (spawn || 0) && doorDistance(mapDef, door, character.real_x, character.real_y) < 112) {
        return door;
      }
    }
    return null;
  }
  function matchingTransporter(mapName, target, spawn) {
    const mapDef = G.maps[mapName];
    const npc = (mapDef?.npcs || []).find(entry => entry.id === "transporter" && Array.isArray(entry.position));
    if (!npc) return null;
    if (G.npcs?.transporter?.places?.[target] !== (spawn || 0)) return null;
    return Math.hypot(character.real_x - npc.position[0], character.real_y - npc.position[1]) < 160 ? npc : null;
  }
  function recordTravelTime(kind, seconds) {
    const list = travelTimes[kind];
    if (!list) return;
    if (kind === "town" ? seconds >= 3 : seconds > 0 && seconds <= 10) list.push(seconds);
    if (list.length > 9) list.shift();
    if (trip) {
      if (kind === "town") trip.town += seconds;
      else trip.door += seconds;
    }
  }
  function detachPending() {
    if (pending && pending.cleanup) {
      try { pending.cleanup(); } catch (_) {}
    }
    pending = null;
  }
  /** Times each Town cast, door and transporter from the order until the character can walk again. */
  function measure(now) {
    if (!crossing) return;
    const seconds = (now - crossing.at) / 1000, casting = !!(character.c && character.c.town);
    if (seconds > 10 || character.rip) crossing = null;
    else if (casting) crossing.cast = true;
    else if (is_transporting(character)) return;
    else if (crossing.town ? crossing.cast : character.map !== crossing.map) {
      if (!crossing.town) stats.crossed = { at: now, map: character.map, from: crossing.map, seconds };
      const isDoor = !crossing.town && (G.maps[crossing.map]?.doors || []).some(door => door[4] === character.map);
      if (crossing.town) recordTravelTime("town", seconds);
      else if (isDoor) recordTravelTime("door", seconds);
      else recordTravelTime("npc", seconds);
      crossing = null;
    }
  }
  function watchStep(now) {
    const step = smart.found && !character.moving && smart.plot[0];
    if (step && (step.town || step.transport) && !step.leave && !crossing) {
      crossing = { at: now, map: character.map, town: !!step.town, cast: false };
    }
  }
  /** Compares the planned time of a finished trip with the time it took. */
  function endTrip(now) {
    const verified = !tripFailed && !pending && trip?.seconds > 0 && !character.rip &&
      trip.map === smart.map && trip.x === smart.x && trip.y === smart.y &&
      character.map === smart.map && (!smart.in || character.in === smart.in) &&
      Math.hypot(character.real_x - smart.x, character.real_y - smart.y) <= Math.max(60, trip.edge + 20);
    if (verified) {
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

  let map, instance, x, y, since, townFailures = 0, active = false;
  function observe(now) {
    if (map !== character.map || instance !== character.in ||
        Math.hypot(character.real_x - x, character.real_y - y) >= 12) {
      const scope = getScope(false);
      if (scope && scope.pending && active) stats.recovered++;
      map = character.map;
      instance = character.in;
      x = character.real_x;
      y = character.real_y;
      since = now;
      if (scope) {
        scope.failed = null;
        scope.pending = false;
        scope.failures = 0;
        scope.retryAt = 0;
      }
    }
  }
  function abortTrip(reason) {
    detachPending();
    crossing = null;
    tripFailed = true;
    smart.plot = [];
    smart.searching = smart.found = smart.try_exact_spot = false;
    smart.moving = false;
    smart.on_done(false, reason);
  }
  function deferTemporary(reason, delayMs) {
    const now = Date.now();
    tempRetries++;
    if (tempRetries > 3) {
      abortTrip("denied:" + reason);
      return true;
    }
    const scope = getScope(true);
    scope.retryAt = now + (delayMs || (reason === "bank_opx" || reason === "bank_opi" ? 1200 : 1000));
    smart.plot = [];
    smart.searching = smart.found = smart.try_exact_spot = false;
    since = now;
    return true;
  }
  function fail(step, stalled, reason) {
    const now = Date.now();
    observe(now);
    const scope = getScope(true);
    if (stalled) stats.stalls++;
    else stats.lost++;
    scope.failed = step;
    scope.pending = true;
    since = now;
    scope.failures++;
    smart.plot = [];
    smart.searching = smart.found = smart.try_exact_spot = false;
    if (scope.failures >= 3) {
      scope.retryAt = now + 2500;
      tripFailed = true;
      smart.moving = false;
      smart.on_done(false, reason || "failed");
    }
  }
  function reanchorAfterLanding() {
    if (!smart.plot.length) return;
    const next = smart.plot[0];
    if (next.town || next.leave) return;
    if (next.transport) {
      if (character.map.startsWith("zone_") || G.maps[character.map]?.generated) {
        const door = (G.maps[character.map]?.doors || []).find(d => d[4] === next.map && (d[5] || 0) === (next.s || 0));
        if (!door || (typeof is_door_close === "function" && (!is_door_close(character.map, door, character.real_x, character.real_y) || !can_use_door(character.map, door, character.real_x, character.real_y)))) {
          smart.plot = [];
          smart.searching = smart.found = false;
        }
        return;
      }
      const ok = next.npc ? !!matchingTransporter(character.map, next.map, next.s || 0) : !!matchingDoor(character.map, next.map, next.s || 0);
      if (!ok) {
        smart.plot = [];
        smart.searching = smart.found = false;
      }
      return;
    }
    if (next.map !== character.map) {
      smart.plot = [];
      smart.searching = smart.found = false;
      return;
    }
    if (typeof can_move === "function" && !can_move({ map: character.map, x: character.real_x, y: character.real_y, going_x: next.x, going_y: next.y, base: character.base })) {
      const walks = (px, py, step) => step.town || step.transport || step.map !== character.map ||
        can_move({ map: character.map, x: px, y: py, going_x: step.x, going_y: step.y, base: character.base });
      const repaired = guard.repair(character.real_x, character.real_y, smart.plot, walks);
      if (repaired) smart.plot = repaired;
      else {
        smart.plot = [];
        smart.searching = smart.found = false;
      }
    }
  }
  function isPendingConfirmed(p, now) {
    if (p.kind === "town") {
      if (p.townResolved) return true;
      if (p.legacyTown) {
        if (character.c && character.c.town) { p.sawCast = true; return false; }
        if (p.sawCast && !is_transporting(character)) return true;
        if (p.newMapSeen || (p.fromM != null && character.m != null && character.m !== p.fromM)) return true;
      }
      return false;
    }
    if (p.kind === "leave") {
      return character.map === p.expectedMap && (!is_transporting(character) || p.newMapSeen);
    }
    const sameMap = p.expectedMap === p.fromMap;
    if (sameMap) {
      if (p.newMapSeen) return true;
      if (p.fromM != null && character.m != null && character.m !== p.fromM) return true;
      if (p.expectedIn && character.in === p.expectedIn && character.in !== p.fromIn) return true;
      if (p.acked && !p.inProgress && !is_transporting(character) &&
          (Math.hypot(character.real_x - p.fromX, character.real_y - p.fromY) > 5 ||
           Math.hypot(character.real_x - p.step.x, character.real_y - p.step.y) <= 80)) return true;
      return false;
    }
    if (character.map !== p.expectedMap) return false;
    if (p.expectedIn && character.in !== p.expectedIn) return false;
    if (p.bankTarget && !p.hadBank && !character.bank && !character.user) {
      if (!p.mapArrivedAt) p.mapArrivedAt = now;
      return false;
    }
    return !is_transporting(character) || p.newMapSeen;
  }

  const guard = {
    stats, fail, unlocked, hasGatekeeper, deferTemporary,
    /** Normalizes destination instance, goal intent and request generation at the start of smart_move. */
    startRequest(destination) {
      tripGen++;
      detachPending();
      crossing = null;
      tripFailed = false;
      townFailures = 0;
      localCorrections = 0;
      replanCount = 0;
      tempRetries = 0;
      bankArrivedAt = 0;
      smart.in = undefined;
      if (destination && typeof destination === "object") {
        const inst = typeof destination.in === "string" && destination.in ? destination.in :
          typeof destination.instance === "string" && destination.instance ? destination.instance : undefined;
        smart.in = inst;
        const rawWithin = destination.within !== undefined ? destination.within :
          destination.getWithin !== undefined ? destination.getWithin : destination.radius;
        if (destination.exact === true) {
          smart.flags.__goal = { kind: "exact", radius: 0, centerX: smart.x, centerY: smart.y, map: smart.map, in: smart.in };
        } else if (rawWithin !== undefined && Number.isFinite(Number(rawWithin)) && Number(rawWithin) >= 0) {
          smart.flags.__goal = { kind: "within", radius: Number(rawWithin), centerX: smart.x, centerY: smart.y, map: smart.map, in: smart.in };
        } else {
          smart.flags.__goal = { kind: "default", radius: Number(smart.edge) || 20, centerX: smart.x, centerY: smart.y, map: smart.map, in: smart.in };
        }
      } else {
        smart.flags.__goal = { kind: "default", radius: Number(smart.edge) || 20, centerX: smart.x, centerY: smart.y, map: smart.map, in: smart.in };
      }
    },
    /** Detaches pending callbacks immediately on explicit stop or cancellation. */
    cancelRequest() {
      tripGen++;
      detachPending();
      crossing = null;
      tripFailed = true;
      active = false;
      trip = null;
      paced = 0;
    },
    /** The usual time of a Town cast, door or transporter, once three were seen. */
    seconds(kind) {
      const list = (travelTimes[kind] || []).slice().sort((a, b) => a - b);
      if (list.length < 3) return undefined;
      const floor = kind === "door" ? .3 : kind === "npc" ? .5 : 3;
      return Math.max(floor, list[list.length >> 1]);
    },
    /** Keeps why the planner chose this route. The first plan of a trip is the one its time is compared with. */
    planned(report, peers) {
      const now = Date.now(), route = {
        to: smart.map, x: smart.x, y: smart.y, maps: report.maps.join(" > "), reason: report.reason, seconds: report.ownSeconds,
        slowest: report.slowest < 0 ? (report.group ? character.name : "") : peers?.[report.slowest]?.name || "",
        team: !report.group && report.slowest < 0 ? null : report.seconds, asked: report.asked, miss: report.miss, shortcut: report.shortcut, planner: report.planner,
      };
      if (!trip || trip.x !== smart.x || trip.y !== smart.y || trip.map !== smart.map || trip.gen !== tripGen) {
        trip = { gen: tripGen, at: now, edge: smart.edge || 0, map: smart.map, x: smart.x, y: smart.y, seconds: report.ownSeconds, route, town: 0, door: 0, wait: 0 };
      }
      stats.route = route;
    },
    /** A bank key must be redeemed in the bank. Instance keys are spent by enter, never by transport. */
    accessIssue() {
      readBank();
      const target = smart.map;
      const requestedIn = smart.in;
      const mapDef = G.maps[target];
      if (!mapDef && !target.startsWith("zone_")) return "unknown_map:" + target;
      if (requestedIn && !mapDef?.instance && !target.startsWith("zone_") && !mapDef?.generated && requestedIn !== target) {
        return "invalid_instance:" + requestedIn;
      }
      if (target === character.map && (!requestedIn || requestedIn === character.in)) return null;
      if (UNAVAILABLE_INSTANCES[target] || mapDef?.ignore) return "unavailable:" + target;
      const bankKey = target === "bank_b" ? "bkey" : target === "bank_u" ? "ukey" : null;
      if (bankKey && unlocked[target]) return null;
      const entry = entryKeys.get(target);
      const key = bankKey || entry?.key;
      if (!key) {
        if (mapDef?.instance && (target !== character.map || (requestedIn && requestedIn !== character.in))) {
          return "entry_required:" + target;
        }
        return null;
      }
      const carried = (character.items || []).some(item => item?.name === key && item.q !== 0);
      if (entry && (carried || (requestedIn && requestedIn !== target))) {
        const spot = G.maps[entry.map].spawns?.[entry.spawn];
        const reason = "entry_required:" + target;
        smart.flags.entryTarget = { map: target, in: requestedIn || null };
        if (!spot || (character.map === entry.map && (!character.in || character.in === entry.map) &&
            Math.hypot(character.real_x - spot[0], character.real_y - spot[1]) <= 120)) return reason;
        const done = smart.on_done;
        smart.map = entry.map;
        smart.in = undefined;
        smart.x = spot[0];
        smart.y = spot[1];
        if (smart.flags.__goal) {
          smart.flags.__goal = { kind: "default", radius: 110, centerX: spot[0], centerY: spot[1], map: entry.map, in: undefined };
        }
        smart.on_done = (ok, failure) => done(false, ok ? reason : failure);
        return null;
      }
      if (carried) return "unlock_required:" + key;
      if (bankKey && !character.bank && !character.user) return "bank_access_unverified:" + target;
      return "missing_key:" + key;
    },
    doorAllowed(door, fromMap) {
      const mapName = fromMap || character.map;
      if (mapName === "jail") return false;
      if (!mapName.startsWith("zone_") && !G.maps[mapName]?.generated && character.targets > 5) return false;
      if (door[7] === "key") return false;
      if (door[7] === "protected" && hasGatekeeper(mapName)) return false;
      if (door[7] === "ulocked" && G.maps[door[4]]?.mount) return !!unlocked[door[4]];
      if (G.maps[door[4]]?.ignore || G.maps[door[4]]?.instance) return false;
      return door[8] !== "complicated" || door[7] === "ulocked";
    },
    transporterAllowed(fromMap, target) {
      const mapName = fromMap || character.map;
      if (mapName === "jail" || character.targets > 5 || (character.s && character.s.dampened)) return false;
      if (!G.maps[target] || G.maps[target].ignore || G.maps[target].instance) return false;
      if ((target === "bank_b" || target === "bank_u") && G.maps[target].mount && !unlocked[target]) return false;
      return G.npcs?.transporter?.places?.[target] !== undefined;
    },
    leaveAllowed(fromMap) {
      const mapName = fromMap || character.map;
      if (!can_walk(character) || character.rip) return false;
      if (mapName.startsWith("zone_") || G.maps[mapName]?.generated) return true;
      if (character.targets > 5) return false;
      return mapName === "jail" || mapName === "cyberland" || !!(character.in && G.maps[mapName]?.solo);
    },
    townAllowed(name) {
      return name !== "jail" && !name.startsWith("zone_") && !G.maps[name]?.event &&
        !G.maps[name]?.generated && !(character.targets > 5);
    },
    /** Rechecks exit legality immediately before dispatching a Town, Leave, door or transporter step. */
    beforeTransition(step) {
      if (pending) return false;
      if (step.town) {
        if (!this.townAllowed(character.map)) {
          if (character.targets > 5) return !deferTemporary("cant_escape");
          smart.use_town = false;
          smart.plot = [];
          smart.searching = smart.found = false;
          return false;
        }
        return true;
      }
      if (step.leave) {
        if (!this.leaveAllowed(character.map)) {
          if (character.targets > 5) deferTemporary("cant_escape");
          else abortTrip("denied:cant_escape");
          return false;
        }
        return true;
      }
      if (character.map.startsWith("zone_") || G.maps[character.map]?.generated) {
        const cave = character.cave;
        if (cave) {
          if (cave.expires && Date.now() >= cave.expires) { abortTrip("denied:cave_closed"); return false; }
          if (cave.paused) { deferTemporary("cave_paused"); return false; }
          const meta = (cave.doors || []).find(entry => entry.to === step.map);
          if (meta && meta.locked) { deferTemporary("seal_closed"); return false; }
        }
        const door = (G.maps[character.map]?.doors || []).find(d => d[4] === step.map && (d[5] || 0) === (step.s || 0));
        if (!door || (typeof is_door_close === "function" && (!is_door_close(character.map, door, character.real_x, character.real_y) || !can_use_door(character.map, door, character.real_x, character.real_y)))) {
          fail(step, false, "transport_cant_reach");
          return false;
        }
        return true;
      }
      if (character.map === "jail") { abortTrip("denied:transport_failed"); return false; }
      if (character.targets > 5) { deferTemporary("cant_escape"); return false; }
      const door = !step.npc && matchingDoor(character.map, step.map, step.s || 0);
      if (door) {
        if (door[7] === "key") { abortTrip("denied:key"); return false; }
        if (door[7] === "protected" && hasGatekeeper(character.map)) { deferTemporary("transport_cant_protection"); return false; }
        if (door[7] === "ulocked" && G.maps[step.map]?.mount && !unlocked[step.map]) { abortTrip("denied:transport_cant_locked"); return false; }
        return true;
      }
      const npc = matchingTransporter(character.map, step.map, step.s || 0);
      if (npc) {
        if (character.s && character.s.dampened) { deferTemporary("transport_cant_dampened"); return false; }
        return true;
      }
      fail(step, false, "transport_cant_reach");
      return false;
    },
    /** Sends one transition and tracks its server response and landing confirmation by trip generation. */
    dispatch(step) {
      const now = Date.now(), gen = tripGen;
      const isLeave = !!step.leave;
      const expectedMap = isLeave ? "main" : step.map;
      const p = {
        gen,
        kind: isLeave ? "leave" : "transport",
        step,
        fromMap: character.map,
        fromIn: character.in,
        fromX: character.real_x,
        fromY: character.real_y,
        fromM: character.m,
        expectedMap,
        expectedIn: expectedMap === smart.map ? smart.in : undefined,
        expectedSpawn: step.s || 0,
        npc: !!step.npc,
        hadBank: !!(character.bank || character.user),
        bankTarget: !!G.maps[expectedMap]?.mount,
        startedAt: now,
        deadline: now + 12000,
        inProgress: false,
        acked: false,
        failedReason: null,
        newMapSeen: false,
        mapArrivedAt: 0,
        cleanup: null,
      };
      pending = p;
      const sock = typeof parent !== "undefined" && parent && parent.socket;
      if (sock && typeof sock.on === "function" && typeof sock.off === "function") {
        const onNewMap = () => { if (pending === p && tripGen === gen) p.newMapSeen = true; };
        sock.on("new_map", onNewMap);
        p.cleanup = () => sock.off("new_map", onNewMap);
      }
      const onResolve = (res) => {
        if (pending !== p || tripGen !== gen) return;
        if (res && (res.failed || (res.success === false && !res.in_progress))) {
          p.failedReason = res.reason || res.response || "transport_failed";
        } else if (res && res.in_progress) {
          p.inProgress = true;
          p.deadline = Date.now() + 22000;
        } else {
          p.acked = true;
        }
      };
      const onReject = (err) => {
        if (pending !== p || tripGen !== gen) return;
        p.failedReason = (err && (err.reason || err.response || err.message)) || "transport_failed";
      };
      let req;
      if (isLeave) {
        req = parent.push_deferred("leave");
        parent.socket.emit("leave");
      } else {
        req = parent.push_deferred("transport");
        parent.socket.emit("transport", { to: step.map, s: step.s });
      }
      if (req && typeof req.then === "function") req.then(onResolve, onReject);
    },
    /** Tracks a Town step until the server confirms arrival on the landing spot. */
    beginTown(step, legacy) {
      const now = Date.now(), gen = tripGen;
      const p = {
        gen,
        kind: "town",
        step,
        fromMap: character.map,
        fromIn: character.in,
        fromX: character.real_x,
        fromY: character.real_y,
        fromM: character.m,
        expectedMap: character.map,
        startedAt: now,
        deadline: now + 10000,
        legacyTown: !!legacy,
        sawCast: false,
        townResolved: false,
        newMapSeen: false,
        cleanup: null,
      };
      pending = p;
      const sock = typeof parent !== "undefined" && parent && parent.socket;
      if (sock && typeof sock.on === "function" && typeof sock.off === "function") {
        const onNewMap = () => { if (pending === p && tripGen === gen) p.newMapSeen = true; };
        sock.on("new_map", onNewMap);
        p.cleanup = () => sock.off("new_map", onNewMap);
      }
    },
    townConfirmed(step) {
      if (pending && pending.kind === "town" && pending.step === step) {
        const now = Date.now();
        recordTravelTime("town", (now - pending.startedAt) / 1000);
        if (smart.plot[0] === step) smart.plot.splice(0, 1);
        detachPending();
        since = now;
        reanchorAfterLanding();
      } else if (smart.plot[0] === step) {
        smart.plot.splice(0, 1);
        reanchorAfterLanding();
      }
    },
    /** A Town cast that a hit or a skill ended: the route goes on with a new plan from here, without Town after the second time. */
    townFailed() {
      detachPending();
      crossing = null;
      if (character.rip) return false;
      if (++townFailures >= 2) smart.use_town = false;
      smart.plot = [];
      smart.searching = smart.found = smart.try_exact_spot = false;
      since = Date.now();
      return true;
    },
    /** Verifies actual map, instance, bank mount and finish predicate before allowing smart_move to resolve true. */
    canFinish() {
      if (pending) return false;
      if (character.rip) { abortTrip("interrupted"); return false; }
      if (character.map !== smart.map) {
        if (replanCount++ < 2) { smart.searching = smart.found = false; return false; }
        abortTrip("unreachable:wrong_map");
        return false;
      }
      if (smart.in && character.in !== smart.in) {
        if (replanCount++ < 2) { smart.searching = smart.found = false; return false; }
        abortTrip("unreachable:wrong_instance");
        return false;
      }
      if (G.maps[smart.map]?.mount && !character.bank && !character.user) {
        const now = Date.now();
        bankArrivedAt ||= now;
        if (now - bankArrivedAt < 1500) return false;
      }
      const goal = smart.flags && smart.flags.__goal;
      if (goal && goal.partial) {
        abortTrip("staging");
        return false;
      }
      const dist = Math.hypot(character.real_x - smart.x, character.real_y - smart.y);
      const limit = goal?.kind === "within" ? goal.radius + 0.5 :
        goal?.kind === "exact" ? 2 : Math.max(2, Number(smart.edge) || 20);
      if (dist > limit) {
        let gx = smart.x, gy = smart.y;
        if (goal?.kind === "within" && dist > 1e-6) {
          const stepLen = Math.max(0, dist - Math.max(0, goal.radius - 1));
          gx = character.real_x + (smart.x - character.real_x) * stepLen / dist;
          gy = character.real_y + (smart.y - character.real_y) * stepLen / dist;
        }
        if (localCorrections < 2 && typeof can_move_to === "function" && can_move_to(gx, gy)) {
          localCorrections++;
          smart.plot.push({ map: smart.map, x: gx, y: gy });
          return false;
        }
        if (replanCount++ < 2) {
          smart.searching = smart.found = false;
          return false;
        }
        abortTrip("unreachable:position");
        return false;
      }
      return true;
    },
    /** Try nearby corners with the runner's collision checks, keeping the final point and all transitions fixed. */
    repair(x, y, plot, walks) {
      let end = 0;
      while (end < plot.length && !plot[end].town && !plot[end].transport) {
        if (plot[end].map !== character.map || ++end > 16) return null;
      }
      if (end < 2) return null;
      const offsets = [[0, 0], [0, 6], [0, -6], [6, 0], [-6, 0], [6, 6], [-6, 6], [6, -6], [-6, -6]];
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
            next.push({ x: step.x, y: step.y, cost: prev.cost + dx * dx + dy * dy, prev });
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
      const scope = getScope(false);
      return !scope || scope.failures < 2;
    },
    blocked(step) {
      const scope = getScope(false);
      const failed = scope && scope.failed;
      return !!(failed && step.map === failed.map && Math.hypot(step.x - failed.x, step.y - failed.y) < 1);
    },
    rejected() {
      stats.rejected++;
      const scope = getScope(true);
      scope.pending = true;
    },
    tick() {
      if (character.bank || character.user) readBank();
      const now = Date.now();
      measure(now);
      if (!smart.moving) {
        endTrip(now);
        detachPending();
        active = false;
        townFailures = 0;
        since = now;
        return false;
      }
      if (character.rip) {
        abortTrip("interrupted");
        return true;
      }
      if (pending) {
        if (pending.gen !== tripGen) {
          detachPending();
        } else if (pending.failedReason) {
          const reason = pending.failedReason, failedStep = pending.step;
          detachPending();
          if (reason === "disconnected") { abortTrip("interrupted"); return true; }
          if (PERMANENT_DENIALS[reason]) { abortTrip("denied:" + reason); return true; }
          if (TEMPORARY_BLOCKS[reason]) return deferTemporary(reason);
          fail(failedStep, false, reason);
          return true;
        } else if (isPendingConfirmed(pending, now)) {
          const done = pending, seconds = (now - done.startedAt) / 1000;
          detachPending();
          crossing = null;
          if (done.kind === "town") {
            recordTravelTime("town", seconds);
          } else if (done.kind === "transport") {
            stats.crossed = { at: now, map: character.map, from: done.fromMap, seconds };
            recordTravelTime(done.npc ? "npc" : "door", seconds);
          }
          if (smart.plot[0] === done.step) smart.plot.splice(0, 1);
          tempRetries = 0;
          since = now;
          reanchorAfterLanding();
        } else if (now >= pending.deadline) {
          const failedStep = pending.step;
          detachPending();
          fail(failedStep, false, "timeout");
          return true;
        } else {
          since = now;
          return true;
        }
      }
      observe(now);
      const scope = getScope(false);
      if (scope && now < scope.retryAt) return true;
      if (scope && scope.retryAt) { scope.retryAt = 0; scope.failures = 0; }
      if (smart.town || (character.c && character.c.town) || is_transporting(character) || !can_walk(character)) {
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
    },
  };
  return guard;
}

/**
 * Keep the game's route queue, edge rules and movement executor intact.
 * When CaracAL+ injects __caracalALPathfind (Rust/WASM ALPathfinder), try it
 * first inside start_pathfinding() and fall back seamlessly to the optimized bfs().
 * Its first step can touch a fence the character stands against, which the game refuses: then the route
 * starts with a small step away from it, or the optimized bfs() plans it.
 */
function optimizeRunnerPathfinding(source) {
  if (typeof source !== "string") return source;
  const goal = "if (c_dist < smart.edge) {";
  const edge = "if (can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(";
  const bfsDoor = /if \(\(smart\.map != "bank" && door\[4\] == "bank" && !G\.maps\[current\.map\]\.mount\) \|\| door\[8\] == "complicated"\) return;/;
  const bfsNpc = /if \(npc\.id == "transporter" && simple_distance\(\{ x: npc\.position\[0\], y: npc\.position\[1\] \}, \{ x: current\.x, y: current\.y \}\) < 75\) \{\s*for \(var place in G\.npcs\.transporter\.places\) \{\s*qlist\.push\(\{/;
  const bfsTown = "if (smart.use_town) qpush(";
  const bfsExact = /if \(smart\.x != last\.x \|\| smart\.y != last\.y\) \{\s*smart\.try_exact_spot = true;\s*smart\.plot\.push\(\{ map: last\.map, x: smart\.x, y: smart\.y \}\);\s*\}/;
  const smartMoveInit = /smart\.moving = true;\s*smart\.plot = \[\];\s*smart\.flags = \{\};\s*smart\.searching = smart\.found = false;/;
  const stopInit = /if \(smart\.moving\) smart\.on_done\(second \|\| false, "interrupted"\);\s*smart\.moving = false;/;
  const emptyPlot = /if \(!smart\.plot\.length\) \{\s*smart\.moving = false;\s*smart\.on_done\(true\);\s*return;\s*\}/;
  const stepPop = /var current = smart\.plot\[0\];\s*smart\.plot\.splice\(0, 1\);/;
  const doorEmit = /parent\.push_deferred\("transport"\);\s*parent\.socket\.emit\("transport", \{ to: current\.map, s: current\.s \}\);/;
  const lost = /game_log\(parent\.phrase\("code\.path_lost"\), "#CF5B5B"\);\s*(?:smart\.plot = \[\];\s*smart\.flags = \{\};\s*smart\.searching = smart\.found = false;|smart_move\(\{ map: smart\.map, x: smart\.x, y: smart\.y \}, smart\.on_done\);)/;
  const startIdx = source.indexOf("function start_pathfinding()");
  const startBfs = startIdx !== -1 && /([ \t]*)bfs\(\);/.exec(source.slice(startIdx, startIdx + 700));

  const missing = [];
  if (source.split(goal).length !== 2) missing.push("bfs.goal");
  if (source.split(edge).length !== 2) missing.push("bfs.edge");
  if (!bfsDoor.test(source)) missing.push("bfs.door");
  if (!bfsTown.length || !source.includes(bfsTown)) missing.push("bfs.town");
  if (!bfsExact.test(source)) missing.push("bfs.exact");
  if (!smartMoveInit.test(source)) missing.push("smart_move.init");
  if (!stopInit.test(source)) missing.push("stop.init");
  if (!startBfs) missing.push("start_pathfinding.bfs");
  if (!source.includes("function smart_move_logic() {")) missing.push("smart_move_logic");
  if (!emptyPlot.test(source)) missing.push("smart_move_logic.empty");
  if (!stepPop.test(source)) missing.push("smart_move_logic.pop");
  if (!doorEmit.test(source)) missing.push("smart_move_logic.transport");
  if (!lost.test(source)) missing.push("smart_move_logic.lost");

  if (missing.length) {
    if (source.includes("smart_move")) {
      console.warn("CaracAL+ pathfinding hooks skipped (incompatible runner_functions.js): " + missing.join(", "));
    }
    return source;
  }

  let out = source
    .replace(smartMoveInit, match => `${match}
\tif (!globalThis.__caracalPathGuard) globalThis.__caracalPathGuard = (${createPathGuard.toString().replace(/\n/g, "\n\t")})();
\tglobalThis.__caracalPathGuard.startRequest(destination);`)
    .replace(stopInit, match => `if (globalThis.__caracalPathGuard) globalThis.__caracalPathGuard.cancelRequest();
\t\t${match}`)
    .replace(bfsDoor,
      'if (current.map === "jail" || (globalThis.__caracalPathGuard && !globalThis.__caracalPathGuard.doorAllowed(door))) return; if (door[4] === "bank" && !G.maps[current.map].mount && !["bank", "bank_b", "bank_u"].includes(smart.map)) return;')
    .replace(bfsTown, "if (smart.use_town && (!globalThis.__caracalPathGuard || globalThis.__caracalPathGuard.townAllowed(current.map))) qpush(")
    .replace("if (mssince(timer) > ((!parent.is_hidden() && 40) || 500)) return;",
      "if (mssince(timer) > 40) return;")
    .replace(goal, `if ((c_dist < smart.edge && (smart.flags && smart.flags.__goal && smart.flags.__goal.kind === "within" || can_move({ map: current.map, x: current.x, y: current.y, going_x: smart.x, going_y: smart.y, base: character.base }))) ||
          (start % 16 === 0 && can_move({ map: current.map, x: current.x, y: current.y,
            going_x: smart.x, going_y: smart.y, base: character.base }))) {`)
    .replace(edge, `if (!visited[current.map + "-" + new_x + "-" + new_y] &&
          can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(`)
    .replace(bfsExact, `if ((smart.x != last.x || smart.y != last.y) && !(smart.flags && smart.flags.__goal && smart.flags.__goal.kind === "within") &&
          can_move({ map: last.map, x: last.x, y: last.y, going_x: smart.x, going_y: smart.y, base: character.base })) {
        smart.try_exact_spot = true;
        smart.plot.push({ map: last.map, x: smart.x, y: smart.y });
      }`);

  if (bfsNpc.test(out)) {
    out = out.replace(bfsNpc, match => match.replace("qlist.push({",
      "if (globalThis.__caracalPathGuard && !globalThis.__caracalPathGuard.transporterAllowed(current.map, place)) continue; qlist.push({ npc: true, "));
  }

  const nextStartIdx = out.indexOf("function start_pathfinding()");
  const bfsMatch = /([ \t]*)bfs\(\);/.exec(out.slice(nextStartIdx, nextStartIdx + 700));
  const indent = bfsMatch[1];
  const absIdx = nextStartIdx + bfsMatch.index;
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
${indent}\t\tvar _alpfGoal = smart.flags && smart.flags.__goal;
${indent}\t\tvar _alpfDamp = character.s && character.s.dampened ? (Number(character.s.dampened.ms) > 0 ? Number(character.s.dampened.ms) / 1000 : true) : 0;
${indent}\t\tvar _alpfReport = null, _alpfPeers = _trioPeers;
${indent}\t\tvar _alpfFrom = function (x, y) { return __caracalALPathfind(
${indent}\t\t\t{ map: character.map, in: character.in, x: x, y: y },
${indent}\t\t\t{ map: smart.map, in: smart.in, x: smart.x, y: smart.y },
${indent}\t\t\t{ speed: character.speed, useTown: smart.use_town, targets: character.targets, dampened: _alpfDamp, protectedBlocked: _guard.hasGatekeeper(), cave: character.cave, solo: !!(character.in && G.maps[character.map] && G.maps[character.map].solo), unlocked: _guard.unlocked, peers: _trioPeers, routeMaps: smart.flags && smart.flags.trioRoute, routeDoor: smart.flags && smart.flags.trioDoor, waypoint: smart.flags && smart.flags.trioWaypoint, getWithin: _alpfGoal && _alpfGoal.kind === "within" ? _alpfGoal.radius : 0, exact: !!(_alpfGoal && _alpfGoal.kind === "exact"), goal: _alpfGoal ? _alpfGoal.kind : "default", strictWithin: !!(_alpfGoal && _alpfGoal.kind === "within"), canLeave: true, townSeconds: _guard.seconds("town"), doorSeconds: _guard.seconds("door"), npcSeconds: _guard.seconds("npc"), reportRoute: function (report) { _alpfReport = report; }, canStep: typeof can_move_to === "function" ? can_move_to : null }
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
${indent}\t\tvar _alpfRepaired = false;
${indent}\t\tif (_alpfPlot && _alpfPlot.length && !_alpfValid(character.real_x, character.real_y, _alpfPlot)) {
${indent}\t\t\t_guard.rejected();
${indent}\t\t\tvar _alpfNear = [[0, 6], [0, -6], [6, 0], [-6, 0], [6, 6], [-6, 6], [6, -6], [-6, -6], [0, 14], [0, -14], [14, 0], [-14, 0]];
${indent}\t\t\t_alpfPlot = _guard.repair(character.real_x, character.real_y, _alpfPlot, _alpfWalks);
${indent}\t\t\tif (_alpfPlot) _alpfRepaired = true;
${indent}\t\t\tfor (var _alpfI = 0; _alpfI < _alpfNear.length && !_alpfPlot; _alpfI++) {
${indent}\t\t\t\tvar _alpfStep = { map: character.map, x: character.real_x + _alpfNear[_alpfI][0], y: character.real_y + _alpfNear[_alpfI][1] };
${indent}\t\t\t\tif (!_alpfWalks(character.real_x, character.real_y, _alpfStep)) continue;
${indent}\t\t\t\tvar _alpfRest = _alpfFrom(_alpfStep.x, _alpfStep.y);
${indent}\t\t\t\tif (_alpfRest && _alpfRest.length && _alpfValid(_alpfStep.x, _alpfStep.y, _alpfRest)) { _alpfPlot = [_alpfStep].concat(_alpfRest); _alpfRepaired = true; }
${indent}\t\t\t}
${indent}\t\t}
${indent}\t\t_trioPeers = null;
${indent}\t\tif (_alpfPlot && _alpfPlot.length) {
${indent}\t\t\tif (_alpfRepaired && _alpfReport && Number.isFinite(_alpfReport.ownSeconds)) {
${indent}\t\t\t\tvar _spd = Number(character.speed) > 0 ? Number(character.speed) : 50;
${indent}\t\t\t\tvar _extra = Math.hypot(_alpfPlot[0].x - character.real_x, _alpfPlot[0].y - character.real_y) / _spd;
${indent}\t\t\t\t_alpfReport.ownSeconds += _extra;
${indent}\t\t\t\tif (!_alpfReport.group || _alpfReport.slowest < 0) _alpfReport.seconds = _alpfReport.ownSeconds;
${indent}\t\t\t}
${indent}\t\t\tif (_alpfReport && _alpfReport.partial && smart.flags) smart.flags.__goal = Object.assign({}, smart.flags.__goal, { partial: true });
${indent}\t\t\tsmart.plot = _alpfPlot;
${indent}\t\t\tif (_alpfReport) _guard.planned(_alpfReport, _alpfPeers);
${indent}\t\t\tif (_alpfPlot[0].town && smart.flags && smart.flags.trioRoute && code_settings.log_smart_move !== false)
${indent}\t\t\t\tconsole.log("Trio Town", character.map, character.real_x, character.real_y, character.speed, smart.map, smart.x, smart.y, !!smart.flags.trioWaypoint);
${indent}\t\t\tvar _alpfLast = _alpfPlot[_alpfPlot.length - 1];
${indent}\t\t\tif ((!_alpfGoal || _alpfGoal.kind !== "within") && _alpfLast.map === smart.map && (_alpfLast.x !== smart.x || _alpfLast.y !== smart.y) &&
${indent}\t\t\t\tcan_move({ map: smart.map, x: _alpfLast.x, y: _alpfLast.y, going_x: smart.x, going_y: smart.y, base: character.base })) {
${indent}\t\t\t\tsmart.try_exact_spot = true;
${indent}\t\t\t\tsmart.plot.push({ map: smart.map, x: smart.x, y: smart.y });
${indent}\t\t\t}
${indent}\t\t\tsmart.found = true;
${indent}\t\t\tsmart.searching = false;
${indent}\t\t\tif (code_settings.log_smart_move !== false) game_log(parent.phrase("code.path_found"), "#C882D1");
${indent}\t\t\treturn;
${indent}\t\t}
${indent}\t\tif (_alpfReport && _alpfReport.reason) {
${indent}\t\t\tvar _r = _alpfReport.reason;
${indent}\t\t\tif (/^(?:cant_escape|dampened|cave_paused|seal_closed)/.test(_r)) { _guard.deferTemporary(_r); return; }
${indent}\t\t\tif (/^(?:locked:|unavailable:|entry_required:|event_join:|isolated:|cave_closed|unreachable:)/.test(_r)) {
${indent}\t\t\t\tsmart.searching = smart.moving = false;
${indent}\t\t\t\tsmart.on_done(false, _r);
${indent}\t\t\t\treturn;
${indent}\t\t\t}
${indent}\t\t}
${indent}\t} catch (_alpfErr) { _alpfErrReason = "planner error"; }
${indent}}
${indent}_guard.stats.fallbacks++;
var _history = _guard.stats.history || (_guard.stats.history = []);
_history.unshift({ at: Date.now(), from: character.map, map: smart.map, reason: !_guardReady ? "retry delay or unavailable" : _alpfErrReason || (_alpfReport && !_alpfReport.maps?.length ? _alpfReport.reason : "no usable route") });
if (_history.length > 3) _history.pop();
${indent}bfs();`;
  out = out.slice(0, absIdx) + alpfHook + out.slice(absIdx + bfsMatch[0].length);

  out = out
    .replace(emptyPlot, `if (!smart.plot.length) {
\t\t\tif (globalThis.__caracalPathGuard && !globalThis.__caracalPathGuard.canFinish()) return;
\t\t\tsmart.moving = false;
\t\t\tsmart.on_done(true);
\t\t\treturn;
\t\t}`)
    .replace(stepPop, `var current = smart.plot[0];
\t\tif (!current.transport && !current.town) smart.plot.splice(0, 1);
\t\telse if (globalThis.__caracalPathGuard && !globalThis.__caracalPathGuard.beforeTransition(current)) return;`)
    .replace(doorEmit, code => `if (globalThis.__caracalPathGuard) { globalThis.__caracalPathGuard.dispatch(current); }
\t\t\telse if (current.leave) { parent.push_deferred("leave"); parent.socket.emit("leave"); }
\t\t\telse { ${code} }`)
    .replace(/(if \(smart\.moving && \(result\.failed \|\| result\.success === false\)\) \{)(\s*)(smart\.moving = false;)/,
      '$1$2if (result.reason !== "disconnected" && globalThis.__caracalPathGuard && globalThis.__caracalPathGuard.townFailed()) return;$2$3')
    .replace("smart.town = current;", "smart.town = current; if (globalThis.__caracalPathGuard) globalThis.__caracalPathGuard.beginTown(current, false);")
    .replace(/if \(smart\.town !== current\) return;\s*smart\.town = null;/,
      "if (smart.town !== current) return; smart.town = null; if (!(result.failed || result.success === false) && globalThis.__caracalPathGuard) globalThis.__caracalPathGuard.townConfirmed(current);")
    .replace('if (current.town) {\n\t\t\tuse("town");',
      'if (current.town) {\n\t\t\tif (globalThis.__caracalPathGuard) globalThis.__caracalPathGuard.beginTown(current, true);\n\t\t\tuse("town");')
    .replace('if (current.town) {\r\n\t\t\tuse("town");',
      'if (current.town) {\r\n\t\t\tif (globalThis.__caracalPathGuard) globalThis.__caracalPathGuard.beginTown(current, true);\r\n\t\t\tuse("town");')
    .replace("function smart_move_logic() {", `globalThis.__caracalPathStats = { plans: 0, rejected: 0, lost: 0, stalls: 0, fallbacks: 0, recovered: 0 };
function smart_move_logic() {
    if (globalThis.__caracalPathGuard && globalThis.__caracalPathGuard.tick()) return;`)
    .replace("((smart.try_exact_spot && !smart.plot.length) || can_move_to(current.x, current.y))",
      "can_move_to(current.x, current.y)")
    .replace(lost, `globalThis.__caracalPathGuard.fail(current, false);`);

  return out;
}

module.exports = { optimizeRunnerPathfinding };
