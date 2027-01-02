function combatTargetCacheKey() {
    var leader = teamState[CONFIG.leader];
    return [role, character.map, character.in, character.party || "", selectedMonster,
        monsterMode, leaderTargetId || "", server.region, server.id,
        leader && leader.updatedAt || 0, _tickThreatVersion].join("|");
}

function clearFollowerCombatTarget() {
    if (trioLeads) return;

    var current = typeof get_targeted_monster === "function" ? get_targeted_monster() : null;
    if (!current && lastPrivateTargetId === null) return;
    lastPrivateTargetId = "__trio_follower_clear__";
    setPrivateCombatTarget(null);
}

function currentWarriorAssistTarget() {
    if (trioLeads) return null;
    var hopper = trioHopperInSight();
    if (hopper) return hopper;

    var leader = freshWarriorState();
    if (!leader || leader.name !== CONFIG.leader || !leader.readyForParty ||
        leader.rip || !(leader.hp > 0) || !leader.targetId) {
        clearFollowerCombatTarget();
        return null;
    }

    var target = get_entity(leader.targetId);
    if (target && monsterIsSafeToClaim(target, target.mtype)) return target;

    clearFollowerCombatTarget();
    return null;
}

function followerTargetMatchesWarrior(target) {
    if (trioLeads || target && target === trioHopperInSight()) return true;
    if (typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(target)) return true;
    var leader = freshWarriorState();
    return !!(target && leader && leader.name === CONFIG.leader &&
        leader.readyForParty && !leader.rip && leader.hp > 0 &&
        leader.targetId === target.id && monsterIsSafeToClaim(target, target.mtype));
}

var respawnSpot = null;
var respawnHolding = false;

/**
 * Where monsters come back within seconds, walking to the next pack costs more than waiting: once the last one near the Warrior
 * is dead he stays as long as the way to the next would take, at most a little over the respawn time.
 */
function leaderWaitsForRespawn(target) {
    var respawn = Number((G.monsters[selectedMonster] || {}).respawn);
    if (!trioLeads || bossInterruptState || !(respawn > 0 && respawn <= 10)) return false;
    var away = target ? distance(character, target) : Infinity;
    if (target && (target.mtype !== selectedMonster || target.target && isCurrentPartyMember(target.target) || away <= 170)) {
        respawnSpot = { type: selectedMonster, map: character.map, x: character.x, y: character.y, at: now() };
        if (trioFields[selectedMonster]) trioFields[selectedMonster].emptySince = now();
        return false;
    }
    if (!respawnSpot || respawnSpot.type !== selectedMonster || respawnSpot.map !== character.map ||
        Math.hypot(character.x - respawnSpot.x, character.y - respawnSpot.y) > 200) return false;
    return now() - respawnSpot.at < Math.min(away / (character.speed || 70), respawn * 1.5 + 2) * 1000;
}

function findCombatTarget() {
    var timestamp = now();

    if (!trioLeads) {
        var assistTarget = currentWarriorAssistTarget();
        _combatTargetCacheKey = combatTargetCacheKey();
        _combatTargetCacheAt = now();
        _combatTargetCache = assistTarget;
        return assistTarget;
    }

    tickThreatEntities();
    var cacheKey = combatTargetCacheKey();
    if (_combatTargetCacheKey === cacheKey && timestamp - _combatTargetCacheAt < 250) {
        if (!_combatTargetCache || monsterIsSafeToClaim(_combatTargetCache, _combatTargetCache.mtype)) {
            return _combatTargetCache;
        }
        _combatTargetCache = null;
    }
    var result = findCombatTargetUncached();
    respawnHolding = leaderWaitsForRespawn(result);
    if (respawnHolding) result = null;
    _combatTargetCacheKey = combatTargetCacheKey();
    _combatTargetCacheAt = now();
    _combatTargetCache = result;
    return result;
}

var growPackSeen = {};

/**
 * The next monster of a growing pack for a fighter who plays alone. When the last one of such a pack dies and it is one of the regular ones,
 * the server brings him back at once together with two extras, who never come back themselves; otherwise he takes his full respawn time.
 * So the extras go first and the regular one last. The three get consecutive ids, the regular one the lowest.
 * He shows up a moment before his extras, so he is left alone for half a second: false means wait for them.
 */
function trioGrowPackTarget() {
    if (TEAM.length > 1 || !trioLeads || isTrioListedBossType(selectedMonster) ||
        !((G.maps[character.map] || {}).monsters || []).some(function (pack) { return pack.type === selectedMonster && pack.grow && pack.count > 0; })) return null;
    var pack = trioVisibleEntities().filter(function (entity) { return entity && entity.type === "monster" && entity.mtype === selectedMonster && !entity.dead; });
    if (Object.keys(growPackSeen).length > 300) growPackSeen = {};
    pack.forEach(function (entity) { growPackSeen[entity.id] = growPackSeen[entity.id] || now(); });
    var best = null, bestScore = Infinity, fresh = false;
    pack.forEach(function (entity) {
        if (!monsterIsSafeToClaim(entity, selectedMonster)) return;
        var id = Number(entity.id), extra = growPackSeen[id - 1] || growPackSeen[id - 2], score = distance(character, entity) + (extra ? 0 : 100000);
        if (!extra && now() - growPackSeen[entity.id] < 500) { fresh = true; return; }
        if (score < bestScore) { best = entity; bestScore = score; }
    });
    return best || (fresh ? false : null);
}

function findCombatTargetUncached() {
    var target = null;
    var bestScore = Infinity;

    if (!trioLeads) {
        return currentWarriorAssistTarget();
    }

    var hopper = trioHopperInSight();
    if (hopper && monsterIsSafeToClaim(hopper, hopper.mtype)) return hopper;

    var nearbyCuteBee = findNearbyCombatTarget("cutebee");
    if (nearbyCuteBee) return nearbyCuteBee;

    if (isTrioListedBossType(selectedMonster)) {
        var nearbyBoss = findNearbyCombatTarget(selectedMonster);
        if (nearbyBoss) return nearbyBoss;
    }

    if (leaderTargetId) {
        target = get_entity(leaderTargetId);
        if (target && monsterIsSafeToClaim(target, target.mtype)) return target;
    }

    target = trioGrowPackTarget();
    if (target === false) return null;
    target = target || urgentTeamThreat();
    if (target) return target;

    if (typeof get_nearest_monster === "function") {
        var targetTypes = currentCombatMonsterTypes();
        for (var typeIndex = 0; typeIndex < targetTypes.length; typeIndex++) {
            var targetType = targetTypes[typeIndex];
            var nearest = findNearbyCombatTarget(targetType);
            if (nearest) return nearest;
        }
    }

    var entities = trioVisibleEntities();
    for (var entityIndex = 0; entityIndex < entities.length; entityIndex++) {
        var candidate = entities[entityIndex];
        if (!currentCombatType(candidate && candidate.mtype) ||
            !monsterIsSafeToClaim(candidate, candidate.mtype)) continue;

        var score = distance(character, candidate);
        if (candidate.mtype === selectedMonster && bossWatchFallbackType()) score -= 20000;
        if (candidate.target === CONFIG.leader) score -= 20000;
        else if (candidate.target && isCurrentPartyMember(candidate.target)) score -= 10000;

        if (score < bestScore) {
            bestScore = score;
            target = candidate;
        }
    }

    return target;
}

function visibleTeammates() {
    var teammates = [character];

    TEAM.forEach(function (name) {
        if (name === character.name) return;
        var teammate = trioVisiblePlayer(name);
        if (teammate && !teammate.rip && isCurrentPartyMember(teammate)) teammates.push(teammate);
    });

    return teammates;
}

function mostInjuredTeammate(inRangeOnly, teammates) {
    var injured = null;
    var lowestRatio = 1;

    (teammates || visibleTeammates()).forEach(function (teammate) {
        if (inRangeOnly && !is_in_range(teammate, "heal")) return;
        var healthRatio = ratio(teammate.hp, teammate.max_hp);
        if (inRangeOnly && healthRatio >= CONFIG.healBelow) return;
        if (healthRatio < lowestRatio) {
            lowestRatio = healthRatio;
            injured = teammate;
        }
    });

    return injured;
}

/** True while a Town cast runs or was just asked for. The server ends it at any potion, equip, attack or heal. */
function trioTownCasting() {
    return Boolean(character.c && character.c.town) ||
        Boolean(typeof smart !== "undefined" && smart.moving && smart.town) ||
        (typeof trioEmergencyTownActive === "function" && trioEmergencyTownActive());
}

function movementIsBusy() {

    if (character.c && character.c.town) return true;
    if (justCancelledTravel) return false;
    return Boolean(typeof smart !== "undefined" && smart.moving) || Boolean(travelPromise) ||
        is_moving(character) || is_transporting(character) ||
        Boolean(character.c && character.c.town);
}

function trioTravelFailureType(result) {
    var value = result;
    if (result && typeof result === "object") {
        value = result.reason || result.response || result.message ||
            (result.data && (result.data.reason || result.data.response || result.data.message));
    }
    var reason = String(value || "").toLowerCase()
        .replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    if (reason.indexOf("interrupted") !== -1) return "interrupted";
    if (reason.indexOf("timeout") !== -1) return "timeout";
    if (reason.indexOf("invalid") !== -1) return "invalid_destination";
    if (reason.indexOf("movement stopped") !== -1 || reason.indexOf("no path") !== -1 ||
        reason.indexOf("path not found") !== -1 || reason === "failed") return "route_failed";
    return "rejected";
}

function recordTrioTravelFailure(result) {
    var failureType = trioTravelFailureType(result);
    try {
        if (typeof errlog_count === "function") errlog_count("trio smart move failed " + failureType);
    } catch (_) { }
    try {
        trioActivity("movement", "Smart path request failed (" + failureType + "); bounded retry policy remains active.", "warning");
    } catch (_) { }
}

function trioFollowerAnchorDistance() {
    var configured = Math.max(40, Number(CONFIG.followDistance) || 180);
    var range = Math.max(0, Number(character.range) || 0);
    var minimum = role === "priest" ? 70 : 100;
    var rangeLimit = role === "priest" ? range * 0.75 : range * 0.65;
    var configuredLimit = role === "priest" ? configured * 0.60 : configured * 0.70;
    if (!(rangeLimit > 0)) rangeLimit = configured;
    return Math.max(Math.min(configured, minimum),
        Math.min(configured, configuredLimit, rangeLimit));
}

function trioFollowerAnchor() {
    if (trioLeads) return null;

    var visibleLeader = trioVisiblePlayer(CONFIG.leader);
    if (visibleLeader && visibleLeader.map === character.map &&
        (visibleLeader.in === undefined || character.in === undefined ||
            visibleLeader.in === character.in)) return visibleLeader;

    var leader = freshWarriorState();
    if (!leader || leader.map !== character.map ||
        (leader.instance !== undefined && character.in !== undefined &&
            leader.instance !== character.in)) return null;
    return leader;
}

function trioRegroupFollowerToWarrior() {
    if (trioLeads) return false;

    var anchor = trioFollowerAnchor();
    if (!anchor) return false;
    var desiredDistance = trioFollowerAnchorDistance();
    return trioFollowMovingTarget(anchor, desiredDistance, desiredDistance + 20);
}

function trySmartMove(x, y, retargetDistance) {
    if (is_transporting(character) || Boolean(character.c && character.c.town)) return "busy";
    var destination = { map: character.map, x: Number(x), y: Number(y) };
    if (!Number.isFinite(destination.x) || !Number.isFinite(destination.y)) return "blocked";
    retargetDistance = Number(retargetDistance) || TRIO_FOLLOWER_RETARGET_PX;

    var activePath = Boolean(typeof smart !== "undefined" && smart.moving) || Boolean(travelPromise);
    if (activePath) {
        var activeMap = typeof smart !== "undefined" && smart.map ||
            (lastTravelDestination && lastTravelDestination.split("|")[0]);
        var activeX = Number(typeof smart !== "undefined" && smart.x);
        var activeY = Number(typeof smart !== "undefined" && smart.y);
        if (activeMap === destination.map && Number.isFinite(activeX) && Number.isFinite(activeY) &&
            Math.hypot(activeX - destination.x, activeY - destination.y) < retargetDistance) return "busy";
        cancelSmartTravel();
    } else if (!justCancelledTravel && is_moving(character)) {
        return "busy";
    }

    var timestamp = now();
    if (!justCancelledTravel && timestamp - lastDirectMoveAt < CONFIG.directMoveCooldownMs) return "cooldown";
    lastDirectMoveAt = timestamp;
    return startSmartTravel(destination, true) ? "moved" : "busy";
}

function setCoordinatedHuntDestination(destination) {
    if (!trioLeads) return;

    if (!destination || !destination.map || !Number.isFinite(destination.x) ||
        !Number.isFinite(destination.y)) {
        if (coordinatedHuntDestination) {
            coordinatedHuntDestination = null;
            coordinatedTravelId++;
            arrivalHoldSince = 0;
            arrivalHoldLogged = false;
            lastArrivalCheckAt = 0;
            lastArrivalCheckResult = false;
            publishOwnState();
        }
        return;
    }

    var next = {
        map: destination.map,
        x: destination.x,
        y: destination.y
    };
    if (destination.instance !== undefined) next.instance = destination.instance;
    else if (destination.in !== undefined) next.instance = destination.in;
    else if (destination.map === character.map && character.in !== undefined) {
        next.instance = character.in;
    }
    if (destination.z !== undefined && destination.z !== null) next.z = destination.z;
    else if (destination.map === character.map) {
        if (character.z !== undefined && character.z !== null) next.z = character.z;
        else if (character.in !== undefined) next.z = character.in;
    }
    var previous = coordinatedHuntDestination;
    if (previous && previous.map === next.map &&
        String(previous.instance) === String(next.instance) &&
        String(previous.z) === String(next.z) &&
        distance(previous, next) < 40) return;

    coordinatedHuntDestination = next;
    coordinatedTravelId++;
    arrivalHoldSince = 0;
    arrivalHoldLogged = false;
    lastArrivalCheckAt = 0;
    lastArrivalCheckResult = false;
    publishOwnState();
    trioActivity("movement", "Shared hunt destination: " + next.map + " (" +
        Math.round(next.x) + ", " + Math.round(next.y) + ").", "info");
}

function trioAtCoordinatedDestination() {
    if (!CONFIG.synchronizedTravel || !trioLeads || !coordinatedHuntDestination) return true;
    var timestamp = now();
    if (timestamp - lastArrivalCheckAt < 500) return lastArrivalCheckResult;

    var stagingDistance = Math.max(180, Math.min(300, CONFIG.followDistance * 1.5));
    var arrivalDistance = Math.max(110, Math.min(160, CONFIG.followDistance * 0.8));
    if (distance(character, coordinatedHuntDestination) > stagingDistance) {
        lastArrivalCheckAt = timestamp;
        lastArrivalCheckResult = false;
        return false;
    }
    var ready = true;
    for (var i = 0; i < TEAM.length; i++) {
        var name = TEAM[i];
        var state = name === character.name ? null : teamState[name];
        if (state && state.resting) continue;
        var entity = trioVisiblePlayer(name);
        var position = entity || state;
        if (!position || position.rip || (state && state.updatedAt &&
            timestamp - state.updatedAt > CONFIG.teammateTimeoutMs) ||
            position.map !== character.map ||
            (position.in !== undefined ? position.in : position.instance) !== character.in) {
            ready = false;
            break;
        }

        if (!position || distance(position, character) > arrivalDistance) {
            ready = false;
            break;
        }
    }
    lastArrivalCheckAt = timestamp;
    lastArrivalCheckResult = ready;
    return ready;
}

var trioWarriorTravelGeneration = 0;
var TRIO_WARRIOR_PATH_SEARCH_MAX_MS = 240000;

function watchTrioWarriorTravel() {
    if (!trioLeads) return;
    var generation = ++trioWarriorTravelGeneration;
    var retryWindow = Math.max(5000, Number(CONFIG.travelRetryMs) || 0);
    var progressAt = now();
    var searchAt = 0;
    var position = { map: character.map, instance: character.in,
        x: Number(character.x), y: Number(character.y) };

    function inspectRoute() {
        if (generation !== trioWarriorTravelGeneration ||
            (typeof alIsStopped === "function" && alIsStopped())) return;
        var active = Boolean(travelPromise) || Boolean(typeof smart !== "undefined" && smart.moving);
        if (!active) return;
        var timestamp = now();
        var transporting = is_transporting(character) || Boolean(character.c && character.c.town);
        var searching = typeof smart !== "undefined" && smart.moving && !smart.found;
        var moved = position.map !== character.map || position.instance !== character.in ||
            Math.hypot(Number(character.x) - position.x, Number(character.y) - position.y) >= 20;
        if (transporting || moved || (typeof smart !== "undefined" && smart.moving && timestamp - smart.flags?.trioDoorHoldAt < 1000)) {
            progressAt = timestamp;
            position = { map: character.map, instance: character.in,
                x: Number(character.x), y: Number(character.y) };
        }
        if (searching) {
            if (!searchAt || transporting) searchAt = timestamp;
        } else if (searchAt) {
            searchAt = 0;
            progressAt = timestamp;
        }
        var searchExpired = searching && timestamp - searchAt >= TRIO_WARRIOR_PATH_SEARCH_MAX_MS;
        var stalled = !searching && timestamp - progressAt >= retryWindow * 2;
        if (!transporting && (searchExpired || stalled)) {
            var retries = travelRetryCount;
            holdTrioPosition();
            travelRetryCount = retries;
            trioActivity("movement", searchExpired ?
                "Warrior path search exceeded " + Math.round(TRIO_WARRIOR_PATH_SEARCH_MAX_MS / 1000) +
                    "s; releasing it for a bounded retry." :
                "Warrior made no progress after route planning; releasing the route for a bounded retry.", "warning");
            return;
        }
        trioTimeout(inspectRoute, Math.min(5000, retryWindow));
    }
    trioTimeout(inspectRoute, Math.min(5000, retryWindow));
}

function trioHuntTravelWaypoint(destination) {
    if (destination.map !== character.map || !character.base ||
        typeof can_move !== "function" || typeof can_move_to !== "function") return null;
    var x = Number(character.real_x ?? character.x);
    var y = Number(character.real_y ?? character.y);
    var dx = destination.x - x;
    var dy = destination.y - y;
    var length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length < 100) return null;

    for (var fraction of [0.5, 0.25, 0.75]) {
        for (var offset of [0, 80, -80, 160, -160, 320, -320, 480, -480]) {
            var wx = x + dx * fraction - dy * offset / length;
            var wy = y + dy * fraction + dx * offset / length;
            if (can_move_to(wx, wy) && can_move({ map: character.map, x: wx, y: wy,
                going_x: destination.x, going_y: destination.y, base: character.base })) {
                return { x: wx, y: wy };
            }
        }
    }
    return null;
}

var TRIO_TOWN_TRIP_PX = 600;
var trioTownTripBlockedUntil = 0;
var trioTownTripFailures = 0;
var trioHurriedTrip = null;

/** Cheap lower bound for whether a two-door tunnel shortcut on this map could beat walking in a straight line. */
function trioSameMapDoorShortcutPossible(destination) {
    if (!destination || destination.map !== character.map || character.map === "jail" ||
        /^zone_/.test(character.map) || character.targets > 5) return false;
    var walkDist = Math.hypot(Number(destination.x) - Number(character.real_x ?? character.x), Number(destination.y) - Number(character.real_y ?? character.y));
    var speed = Number(character.speed) > 0 ? Number(character.speed) : 70;
    if (!Number.isFinite(walkDist) || walkDist <= Math.max(250, speed * 1.7)) return false;
    var map = G.maps && G.maps[character.map];
    if (!map || !Array.isArray(map.doors) || !map.doors.length) return false;
    var budget = walkDist - speed * 1.624;
    var cx = Number(character.real_x ?? character.x), cy = Number(character.real_y ?? character.y);
    for (var i = 0; i < map.doors.length; i++) {
        var door = map.doors[i], next = door[4];
        if (door[7] || !next || next === character.map) continue;
        var nextMap = G.maps[next], entry = map.spawns && map.spawns[door[6]];
        if (!entry || !nextMap || nextMap.ignore || nextMap.instance || !Array.isArray(nextMap.doors)) continue;
        var toDoor = Math.max(0, Math.hypot(cx - entry[0], cy - entry[1]) - 100);
        if (toDoor >= budget) continue;
        for (var j = 0; j < nextMap.doors.length; j++) {
            var back = nextMap.doors[j];
            if (back[4] !== character.map || back[7]) continue;
            var exit = map.spawns && map.spawns[back[5] || 0];
            if (exit && toDoor + Math.hypot(Number(destination.x) - exit[0], Number(destination.y) - exit[1]) < budget) return true;
        }
    }
    return false;
}

/** Let the planner compare Town with walking when the spawn saves more than a cast and a small margin. */
function trioTownShortcut(destination) {
    if (!destination || destination.map !== character.map || character.map === "jail" ||
        /^zone_/.test(character.map) || character.targets > 5) return false;
    var map = G.maps[character.map];
    var spawn = map && !map.event && !map.generated && map.spawns && map.spawns[0];
    if (!spawn) return false;
    var remaining = Math.hypot(destination.x - spawn[0], destination.y - spawn[1]);
    var castMs = character.c && character.c.town && character.c.town.ms;
    var seconds = (Number.isFinite(castMs) ? Math.max(0, Math.min(3000, castMs)) : 3000) / 1000 + 0.2;
    return distance(character, destination) - remaining > (character.speed || 70) * seconds;
}

/** NPC and recovery trips do not go through startSmartTravel. Set their Town policy every time. */
function trioServiceTravel(destination) {
    var spawn = G.maps.main && G.maps.main.spawns && G.maps.main.spawns[0];
    var goal = destination === "town" && spawn ? { map: "main", x: spawn[0], y: spawn[1] } : destination;
    smart.use_town = !!(goal && goal.map && trioTripMayUseTown(goal));
    return smart_move(destination);
}

/** True while a teammate on this map has monsters on him: he can only run, so the others run with him and nobody casts Town until he has shaken them off. */
function trioMateHeldBack() {
    if (typeof teamState === "undefined" || typeof TEAM === "undefined" || character.cave) return false;
    if (tickThreatEntities().some(function (monster) { return monster.target !== character.name && TEAM.indexOf(monster.target) !== -1; })) return true;
    return TEAM.some(function (name) {
        var state = teamState[name];
        if (name === character.name || !state || state.rip || state.map !== character.map || state.instance !== character.in || Math.abs(now() - state.updatedAt) > 2500) return false;
        var mate = trioVisiblePlayer(name);
        return Number(mate && mate.targets !== undefined ? mate.targets : state.targets) > 0;
    });
}

/** True when a trip may start with a Town cast: a long one, outside the cave, with nobody hitting him, because a hit ends the cast. */
function trioTripMayUseTown(destination) {
    var map = G.maps[character.map];
    return character.map !== "jail" && !/^zone_/.test(character.map) && !(map && (map.event || map.generated)) &&
        !(character.targets > 5) && now() >= trioTownTripBlockedUntil && !trioCaveUnderway() && !characterIsUnderAttack() && !trioMateHeldBack() &&
        !is_on_cooldown("use_town") &&
        (destination.map !== character.map || distance(character, destination) > TRIO_TOWN_TRIP_PX || trioTownShortcut(destination));
}

/** A cooldown or attack at departure must not disable Town on every subsequent map. */
function trioReplanHurriedTrip() {
    var trip = trioHurriedTrip;
    if (!trip) return false;
    if (!smart.moving || trip.attempt !== travelPromise) {
        trioHurriedTrip = null;
        return false;
    }
    if (is_transporting(character) || smart.town || (character.c && character.c.town) ||
        (trip.map === character.map && now() - trip.at < 1500)) return false;
    if (!trioTripMayUseTown(trip.destination)) return false;
    var remaining = null;
    if (typeof TEAM !== "undefined" && TEAM.length > 1 && smart.found && smart.plot?.length &&
        trip.destination.map !== character.map && typeof __caracalALPathfind === "function") {
        remaining = [character.map];
        for (var step of smart.plot) {
            if (step.transport) remaining.push(step.map);
        }
        if (remaining.length > 12 || remaining[remaining.length - 1] !== trip.destination.map) remaining = null;
    }
    trioHurriedTrip = null;
    cancelSmartTravel();
    var restarted = startSmartTravel(trip.destination, true, trip.huntTransition);
    if (restarted && smart.flags && remaining && smart.moving && smart.map === trip.destination.map) {
        smart.flags.trioRoute = remaining;
        delete smart.flags.trioPeers;
    }
    if (restarted && smart.flags && trip.map !== character.map) smart.flags.trioRecheckedAt = now();
    return restarted;
}

/** Use the leader's reachable turn instead of choosing another corridor to the same room. */
function trioSharedTurn(leader, goal) {
    if (!leader || leader.monsterHunt?.visit?.id || leader.rip || leader.scriptPaused || leader.resting || character.cave ||
        leader.map !== character.map || leader.instance !== character.in || goal.map !== character.map ||
        (goal.instance !== undefined && goal.instance !== character.in) ||
        !leader.updatedAt || now() - leader.updatedAt > 2500 || typeof can_move_to !== "function" ||
        can_move_to(goal.x, goal.y)) return null;
    var travel = leader.travelDiagnostics;
    if (!travel || travel.town || travel.transporting || !travel.observedAt || now() - travel.observedAt > 2000) return null;
    var visible = trioVisiblePlayer(CONFIG.leader);
    var anchor = visible && visible.map === character.map && visible.in === character.in ? visible : leader;
    var next = travel.nativeMoving && travel.nextWaypoint;
    var steps = [anchor.moving && { map: anchor.map, x: anchor.going_x, y: anchor.going_y },
        travel.characterMoving && travel.activeMoveGoal, next];
    for (var point of steps) {
        if (!point || point.map !== character.map || point.town || point.transport || point.leave ||
            !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
            Math.hypot(point.x - character.x, point.y - character.y) < 8 || !can_move_to(point.x, point.y)) continue;
        if (point === travel.activeMoveGoal && next && !next.transport && !next.town && !next.leave &&
            next.map === character.map && Number.isFinite(next.x) && Number.isFinite(next.y) &&
            (character.x - point.x) * (next.x - point.x) + (character.y - point.y) * (next.y - point.y) > 0 &&
            can_move_to(next.x, next.y)) continue;
        return { map: character.map, x: point.x, y: point.y, sharedTurn: true };
    }
    if (Number.isFinite(anchor.x) && Number.isFinite(anchor.y) &&
        (!can_move_to(anchor.x, anchor.y) || Math.hypot(anchor.x - goal.x, anchor.y - goal.y) <
            Math.hypot(character.x - goal.x, character.y - goal.y)) &&
        Math.hypot(anchor.x - character.x, anchor.y - character.y) > 35) {
        return { map: character.map, x: anchor.x, y: anchor.y, sharedTurn: true };
    }
    return null;
}

var trioDirectPace = {};

/** Rejoin the leader's side of an obstacle before the next door, keeping the validated exit and remaining plot. */
function trioJoinWalkingLeg(leader, plot) {
    var goal = leader && leader.destination;
    if (!goal || goal.map !== smart.map || !(Math.hypot(goal.x - smart.x, goal.y - smart.y) < 60) ||
        !character.base || typeof can_move !== "function" || plot.length < 2) return;
    var end = 0;
    while (end < plot.length && end < 8 && plot[end].map === character.map &&
        !plot[end].transport && !plot[end].town && !plot[end].leave) end++;
    if (end < 2) return;
    var turn = trioSharedTurn(leader, plot[end - 1]);
    if (!turn || !can_move_to(turn.x, turn.y) || Math.hypot(turn.x - plot[0].x, turn.y - plot[0].y) < 12) return;
    var previous = character, original = 0, join = -1;
    var approach = Math.hypot(turn.x - character.x, turn.y - character.y);
    for (var i = 0; i < end; i++) {
        var step = plot[i];
        original += Math.hypot(step.x - previous.x, step.y - previous.y);
        previous = step;
        var remaining = Math.hypot(step.x - turn.x, step.y - turn.y);
        if (remaining >= original || approach + remaining > original + 80) continue;
        if (can_move({map: character.map, base: character.base, x: turn.x, y: turn.y,
            going_x: step.x, going_y: step.y})) join = i;
    }
    if (join >= 0) plot.splice(0, join, {map: character.map, x: turn.x, y: turn.y});
}

/** Rendezvous only at a Town step already chosen by the planner. Use the existing position channel and runner tick. */
function trioWaitForTown(step, flags, time) {
    if (!flags.trioPace || scriptPaused || characterIsUnderAttack() || !smart.use_town ||
        typeof trioPersistPositionSnapshot !== "function") return false;
    if (flags.trioTownStep !== step) {
        flags.trioTownStep = step;
        flags.trioTownAt = time;
        trioPersistPositionSnapshot(true);
    }
    var ready = flags.trioTownAt;
    if (time - ready >= 4500) return false;
    var together = false;
    for (var name of TEAM) {
        if (name === character.name) continue;
        var state = teamState[name];
        if (state && (state.rip || state.scriptPaused || state.resting || state.setupComplete === false ||
            (time - state.updatedAt < 2500 && (state.town || state.targets > 0)))) continue;
        var peer = alStorageRead(trioPositionStorageKey(name), null);
        if (!peer || peer.serverRegion !== server.region || peer.serverId !== server.id ||
            !(Math.abs(time - peer.updatedAt) <= 16000)) continue;
        if (peer.map !== character.map) {
            if (peer.map === flags.lastMap && time - peer.updatedAt < 5000) return true;
            continue;
        }
        if (peer.instance !== character.in) continue;
        if (peer.townReadyAt && time - peer.townReadyAt < 5000) {
            if (peer.townGoal !== smart.map) continue;
            ready = Math.max(ready, peer.townReadyAt);
            together = true;
        } else if (Math.hypot(peer.x - character.x, peer.y - character.y) <= 400 &&
            (!state?.destination || state.destination.map === smart.map)) return true;
    }
    return together && time < ready + 200;
}

var trioRouteWait = null;

/** Pause only at a leg boundary, with a fixed deadline even if a teammate stops responding. */
function trioWaitAtTurn(step, flags) {
    trioRouteWait = null;
    if (!step || character.targets || character.cave || character.rip ||
        typeof teamState === "undefined" || typeof TEAM === "undefined" || TEAM.length < 2 ||
        (typeof trioNeverWaits === "function" && trioNeverWaits())) return false;
    var time = now();
    var boss = typeof bossInterruptState !== "undefined" && bossInterruptState;
    var captain = typeof CONFIG !== "undefined" && teamState[CONFIG.leader];
    if (captain && !(Math.abs(time - captain.updatedAt) <= 2500)) captain = null;
    var bossWalk = !step.transport && !step.town && (boss || captain?.bossInterruptActive);
    if (bossWalk && (!flags.trioPace || character.target || captain?.targetLive || typeof smart === "undefined" ||
        (smart.map === character.map && Math.hypot(smart.x - character.x, smart.y - character.y) <= 180))) return false;
    var crossing = step.transport && !step.leave && step.map && step.map !== character.map && !/^zone_/.test(step.map);
    var transit = flags.trioPace && typeof smart !== "undefined" && smart.map && smart.map !== character.map;
    if ((crossing || bossWalk || transit) && typeof freshTeamStates === "function" && (!flags.trioRefreshAt || time - flags.trioRefreshAt >= 300)) {
        flags.trioRefreshAt = time;
        freshTeamStates();
    }
    if ((crossing || transit || step.town) && flags.trioPace && typeof trioLeads !== "undefined" && !trioLeads &&
        typeof trioAlignRoute === "function") {
        var leader = teamState[CONFIG.leader];
        if (crossing && transit && !flags.trioRoute && leader && !leader.rip && !leader.scriptPaused &&
            !leader.resting && leader.map === character.map && leader.instance === character.in &&
            Math.abs(time - leader.updatedAt) <= 2500 && !leader.destination?.routeMaps &&
            (typeof server === "undefined" || leader.serverRegion === server.region && leader.serverId === server.id)) {
            if (!flags.trioExitUntil) flags.trioExitUntil = time + 1500;
            if (time < flags.trioExitUntil) return true;
        }
        if (leader && leader.map === character.map && leader.instance === character.in && !leader.rip &&
            !leader.scriptPaused && !leader.resting && Math.abs(time - leader.updatedAt) <= 2500 &&
            (typeof server === "undefined" || leader.serverRegion === server.region && leader.serverId === server.id)) {
            trioAlignRoute(leader);
            if (!smart.found) return true;
        }
    }
    if (step.town) {
        if (boss || captain?.bossInterruptActive || !trioWaitForTown(step, flags, time)) return false;
        flags.trioDoorHoldAt = time;
        return true;
    }
    var key = crossing ? step : step.id ?? step;
    if (flags.waitStep !== key) {
        flags.waitStep = key;
        flags.crowdUntil = time + 45000;
        flags.waitUntil = time + (crossing ? 22000 : transit && !bossWalk && !character.target ? 5500 : 2200);
        if (flags.trioPace && !trioLeads && !step.transport && smart.plot && smart.plot.length) {
            trioJoinWalkingLeg(teamState[CONFIG.leader], smart.plot);
            step = flags.waitStep = smart.plot[0];
        }
    }
    if (time >= flags.waitUntil && !crossing) return false;
    for (var name of TEAM) {
        var state = teamState[name];
        if (name === character.name || !state || state.rip || state.hp === 0 || state.scriptPaused ||
            (!crossing && !bossWalk && state.selectedMonster && typeof selectedMonster !== "undefined" && state.selectedMonster !== selectedMonster) ||
            state.resting || !state.updatedAt ||
            (typeof server !== "undefined" && (state.serverRegion !== server.region || state.serverId !== server.id))) continue;
        if (Math.abs(time - state.updatedAt) > 2500) {
            if (!(crossing || transit) || Math.abs(time - state.updatedAt) > 8000 ||
                typeof trioPositionStorageKey !== "function") continue;
            var position = alStorageRead(trioPositionStorageKey(name), null);
            if (!position || position.serverRegion !== state.serverRegion || position.serverId !== state.serverId ||
                !(Math.abs(time - position.updatedAt) <= 2500)) continue;
            state = position;
        }
        if (state.map !== character.map || state.instance !== character.in) {
            if (flags.lastMap && flags.lastMap !== character.map && state.map === flags.lastMap && !crossing) return true;
            continue;
        }
        var mate = trioVisiblePlayer(name) || state;
        var gap = Math.hypot(mate.x - character.x, mate.y - character.y);
        if (crossing && time < flags.crowdUntil && !mate.rip && state.setupComplete !== false && (mate.targets ?? state.targets) > 5 &&
            !/^zone_/.test(character.map) && !(typeof G !== "undefined" && G.maps?.[character.map]?.generated)) {
            flags.trioDoorHoldAt = time;
            trioRouteWait = { at: time, reason: "Waiting for " + name + " (" + (mate.targets ?? state.targets) + " attackers), retrying" };
            return true;
        }
        if (time >= flags.waitUntil) continue;
        if (crossing && gap > 110 && Number.isFinite(gap) && !mate.rip && state.setupComplete !== false) {
            trioRouteWait = { at: time, reason: "Waiting for " + name + " (" + Math.round(gap) + " away), retrying" };
            flags.trioDoorHoldAt = time;
            return true;
        }
        if (!(gap > 110) || !Number.isFinite(gap) || (gap > 550 && !bossWalk && !transit) || mate.rip || crossing) continue;
        if (step.transport || (step.x - character.x) * (mate.x - character.x) +
            (step.y - character.y) * (mate.y - character.y) < 0) return true;
    }
    return false;
}

function startSmartTravel(destination, force, huntTransition) {
    if (destination && character.c && character.c.town && destination.map === character.map && !character.cave &&
        distance(character, destination) <= TRIO_TOWN_TRIP_PX && !trioTownShortcut(destination)) {
        var ended = trioStop("town");
        if (ended && ended.catch) ended.catch(function () {});
        return false;
    }
    if ((typeof alIsStopped === "function" && alIsStopped()) || !destination || travelPromise || movementIsBusy()) return false;

    var destinationKey = destination.map + "|" + destination.x + "|" + destination.y;
    if (force) {
        travelRetryBlockedDestination = null;
        travelRetryCount = 0;
    } else if (travelRetryBlockedDestination === destinationKey) {
        return false;
    } else if (lastTravelDestination === destinationKey) {
        if (now() - lastTravelAttempt < CONFIG.travelRetryMs * 2) {
            return false;
        }
        travelRetryCount++;
        if (travelRetryCount > maxTravelRetries) {
            travelRetryBlockedDestination = destinationKey;
            trioActivity("movement", "Travel stalled after " + maxTravelRetries +
                " retries; waiting for a new destination.", "warning");
            return false;
        }
    } else {
        travelRetryCount = 0;
        travelRetryBlockedDestination = null;
    }

    if (!force && now() - lastTravelAt < CONFIG.travelRetryMs) return false;

    lastTravelAt = now();
    lastTravelAttempt = lastTravelAt;
    lastTravelDestination = destinationKey;
    var realTrip = (destination.map || character.map) !== character.map || !(Math.hypot(destination.x - character.x, destination.y - character.y) < 400);
    if (realTrip) trioActivity("movement", "Starting path to " + (destination.map || character.map) +
        " (" + Math.round(destination.x || 0) + ", " + Math.round(destination.y || 0) + ").", "info");
    var attempt;
    var withTown = !destination.sharedTurn && trioTripMayUseTown(destination);
    var compareTown = !destination.sharedTurn && trioTownShortcut(destination) && (withTown || characterIsUnderAttack());
    var compareShortcut = !destination.sharedTurn && typeof __caracalALPathfind === "function" && trioSameMapDoorShortcutPossible(destination);
    var directRoute = !compareTown && !compareShortcut && destination.map === character.map &&
        Number.isFinite(Number(destination.x)) && Number.isFinite(Number(destination.y)) &&
        typeof can_move_to === "function" && typeof move === "function" &&
        can_move_to(Number(destination.x), Number(destination.y));
    try {
        var waypoint = !compareTown && !directRoute && huntTransition && typeof move === "function" ?
            trioHuntTravelWaypoint(destination) : null;
        var walkingTo = directRoute ? destination : waypoint;
        smart.use_town = withTown;
        attempt = walkingTo ? move(Number(walkingTo.x), Number(walkingTo.y)) : smart_move(destination);
        if (!walkingTo && smart.flags && !character.cave && !destination.sharedTurn &&
            (huntTransition || (destination.map && destination.map !== character.map && !trioCaveUnderway()) || (typeof selectedMonster !== "undefined" && selectedMonster &&
                typeof trioResting !== "undefined" && !trioResting)) &&
            typeof trioWaitAtTurn === "function" && typeof TEAM !== "undefined" && TEAM.length > 1) {
            smart.flags.trioPace = trioWaitAtTurn;
            smart.flags.lastMap = character.map;
        }
        if (!walkingTo && smart.flags && destination.map &&
            (destination.map !== character.map || (compareShortcut && realTrip)) &&
            typeof trioLeads !== "undefined" && trioLeads && typeof __caracalALPathfind === "function" &&
            typeof trioRouteMembers === "function" && !trioCaveUnderway()) {
            var peers = trioRouteMembers();
            if (peers.length) smart.flags.trioPeers = peers;
        }
        trioHurriedTrip = !destination.sharedTurn && !walkingTo && !withTown && !trioCaveUnderway() &&
            (destination.map !== character.map || characterIsUnderAttack() || trioMateHeldBack() || trioTownShortcut(destination)) ?
            { destination: destination, at: now(), map: character.map, attempt: attempt || true, huntTransition: huntTransition } : null;
        if (trioHurriedTrip && smart.flags && destination.map !== character.map && typeof __caracalALPathfind === "function") {
            smart.flags.trioCheckMap = character.map;
            smart.flags.trioCheckTown = trioReplanHurriedTrip;
        }
    } catch (error) {
        recordTrioTravelFailure(error);
        return false;
    }
    travelPromise = attempt || true;
    watchTrioWarriorTravel();

    function clearAttempt(result) {
        if (travelPromise === attempt || (travelPromise === true && !attempt)) {
            trioHurriedTrip = null;
            travelPromise = null;
            if (result && (result.failed || result.success === false)) {
                recordTrioTravelFailure(result);
                return;
            }
            trioTownTripFailures = 0;
            if (waypoint) {
                lastTravelAt = 0;
                lastTravelDestination = null;
                return;
            }
            if (realTrip) trioActivity("movement", "Path request finished; checking for a nearby " +
                ((G.monsters[selectedMonster] && G.monsters[selectedMonster].name) || selectedMonster) + ".", "info");
        }
    }

    function failAttempt(error) {
        if (travelPromise !== attempt && !(travelPromise === true && !attempt)) return;
        trioHurriedTrip = null;
        travelPromise = null;
        if (withTown && !walkingTo) {
            trioTownTripFailures = characterIsUnderAttack() ? 3 : trioTownTripFailures + 1;
            trioTownTripBlockedUntil = now() + (trioTownTripFailures < 3 ? 500 : 15000);
            if (trioTownTripFailures >= 3) trioTownTripFailures = 0;
            lastTravelAt = 0;
            lastTravelDestination = null;
            return;
        }
        recordTrioTravelFailure(error);
    }

    if (attempt && attempt.then) attempt.then(clearAttempt, failAttempt);
    else trioTimeout(clearAttempt, CONFIG.travelRetryMs);
    return true;
}

function cancelSmartTravel() {
    trioHurriedTrip = null;
    trioWarriorTravelGeneration++;
    var previousAttempt = travelPromise;
    travelPromise = null;
    if (smart.moving) {
        var result = trioStop("smart");
        if (result && result.catch) result.catch(function () {});
    } else if (previousAttempt && is_moving(character) && !is_transporting(character)) {
        var moveResult = trioStop("move");
        if (moveResult && moveResult.catch) moveResult.catch(function () {});
    }
    if (previousAttempt) justCancelledTravel = true;

    travelRetryCount = 0;
    return previousAttempt;
}

function holdTrioPosition() {
    cancelSmartTravel();
    if (is_moving(character) && !is_transporting(character)) {
        var result = trioStop("move");
        if (result && result.catch) result.catch(function () {});
    }
}

var TRIO_WALK_RETARGET_PX = 60;
var TRIO_WALK_RETARGET_MS = 750;
var trioWalkGoal = null;
var trioWalkGoalAt = 0;
var trioFollowerMoveTarget = null;
var TRIO_FOLLOWER_RETARGET_PX = 60;

function trioFollowerMoveTargetChanged(anchor) {
    if (!anchor) {
        trioFollowerMoveTarget = null;
        return true;
    }

    var target = {
        map: anchor.map,
        x: Number(anchor.x) || 0,
        y: Number(anchor.y) || 0,
        targetId: anchor.targetId,
        instance: anchor.in !== undefined ? anchor.in : anchor.instance
    };
    var previous = trioFollowerMoveTarget;
    var changed = !previous || previous.map !== target.map ||
        (previous.instance !== undefined && target.instance !== undefined &&
            previous.instance !== target.instance) ||
        (previous.targetId !== undefined && target.targetId !== undefined &&
            previous.targetId !== target.targetId) ||
        Math.hypot(previous.x - target.x, previous.y - target.y) >= TRIO_FOLLOWER_RETARGET_PX;
    trioFollowerMoveTarget = target;
    return changed;
}

function trioFreshWarriorTargetPosition(leader) {
    if (!leader || leader.name !== CONFIG.leader || !leader.targetId || !leader.targetLive) return null;
    var position = leader.targetPosition;
    var timestamp = now();
    if (!position || position.id !== leader.targetId || !position.map ||
        !Number.isFinite(Number(position.x)) || !Number.isFinite(Number(position.y)) ||
        !position.updatedAt || timestamp - position.updatedAt > 2500) return null;
    return {
        id: position.id,
        type: position.type || leader.targetType || selectedMonster,
        map: position.map,
        instance: position.instance,
        x: Number(position.x),
        y: Number(position.y),
        updatedAt: position.updatedAt,
        leader: leader
    };
}

/** Maintain attack range while following a visible leader past the near edge of a pack. */
function trioCloseCombatGap(position) {
    if (character.cave || CONFIG.kiteEnabled || !(character.range > 140) ||
        TRIO_RAID_BOSS_TYPES.indexOf(position.type) !== -1 ||
        TRIO_HOPPING_EVENT_TYPES.indexOf(position.type) !== -1) return false;
    var anchor = trioVisiblePlayer(CONFIG.leader);
    if (!anchor || anchor.rip || anchor.map !== character.map || anchor.in !== character.in ||
        position.leader?.scriptPaused || position.leader?.resting) return false;
    var gap = Math.hypot(anchor.x - character.x, anchor.y - character.y);
    if (!(gap > 70)) return false;
    var desired = Math.min(120, trioFollowerAnchorDistance());
    if (gap <= desired + 30) return false;
    var monster = G.monsters[position.type];
    if (!monster || monster.aggro > 0.9 || monster.rage > 0.9) return false;
    var x = anchor.x + (character.x - anchor.x) * desired / gap;
    var y = anchor.y + (character.y - anchor.y) * desired / gap;
    if (Math.hypot(position.x - x, position.y - y) > character.range - 15 ||
        !can_move_to(x, y)) return false;
    if (is_moving(character)) return Math.hypot(character.going_x - x, character.going_y - y) < TRIO_WALK_RETARGET_PX;
    return trySmartMove(x, y, TRIO_WALK_RETARGET_PX) === "moved";
}

function trioRouteFollowerToWarriorTarget(position) {
    if (!position || trioLeads) return "waiting";
    if (is_transporting(character) || (character.c && character.c.town)) return "waiting";

    if (position.map === character.map && position.instance !== undefined &&
        character.in !== undefined && position.instance !== character.in) {
        holdTrioPosition();
        trioFollowerMoveTargetChanged(null);
        return "instance";
    }

    var stopDistance = Math.max(70, Math.min(140, (Number(character.range) || 100) * 0.75));
    var turn = trioSharedTurn(position.leader, position);
    if (turn) {
        turn.id = position.id;
        turn.instance = position.instance;
        turn.type = position.type;
        position = turn;
        stopDistance = 6;
    }
    var inRange = position.map === character.map &&
        (turn ? Math.hypot(character.x - position.x, character.y - position.y) :
            distance(character, { x: position.x, y: position.y })) <= stopDistance;
    if (inRange) {
        if (!turn && trioCloseCombatGap(position)) return "closing";
        if (smart.moving || travelPromise || is_moving(character)) holdTrioPosition();
        trioFollowerMoveTargetChanged(null);
        return "arrived";
    }

    var targetChanged = trioFollowerMoveTargetChanged({
        id: position.id,
        targetId: position.id,
        map: position.map,
        instance: position.instance,
        x: position.x,
        y: position.y
    });
    if (smart.moving || travelPromise) {
        var pathChanged = targetChanged;
        if (smart.moving) {
            var smartX = Number(smart.x);
            var smartY = Number(smart.y);
            pathChanged = smart.map !== position.map || !isFinite(smartX) ||
                !isFinite(smartY) ||
                Math.hypot(smartX - position.x, smartY - position.y) >=
                    TRIO_FOLLOWER_RETARGET_PX;
        }
        if (!pathChanged || (smart.moving && smart.map === position.map && position.map !== character.map)) return "traveling";
        if (smart.moving && !smart.found &&
            smart.map === position.map) {
            return "traveling";
        }
        cancelSmartTravel();
    } else if (movementIsBusy()) {
        return is_moving(character) ? "traveling" : "waiting";
    }

    var started = startSmartTravel({ map: position.map, x: position.x, y: position.y, sharedTurn: !!turn }, targetChanged || !!turn ||
        TRIO_HOPPING_EVENT_TYPES.indexOf(position.type) !== -1 && now() - lastTravelAt > 2000);
    if (started) {
        trioActivity("movement", "Pathing to Warrior target " + position.type + " (entity " +
            position.id + ") at " + position.map + " (" + Math.round(position.x) + ", " +
            Math.round(position.y) + ").", "info");
    }
    return started ? "traveling" : "waiting";
}

function trioFollowMovingTarget(target, desiredDistance, stopDistance) {
    if (!target) return false;
    stopDistance = stopDistance === undefined ? desiredDistance : stopDistance;

    var activePath = (typeof smart !== "undefined" && smart.moving) || travelPromise;
    if (distance(character, target) <= stopDistance) {
        trioFollowerMoveTargetChanged(null);
        if (activePath) cancelSmartTravel();
        return false;
    }

    var targetChanged = trioFollowerMoveTargetChanged(target);
    if (activePath && !targetChanged) return true;
    if (activePath) cancelSmartTravel();
    moveToward(target, desiredDistance, true);
    return true;
}

function walkTowardContinuous(entity, desiredDistance) {
    if (!entity) return;
    if (is_transporting(character) || Boolean(character.c && character.c.town)) return;

    var cancelled = justCancelledTravel;
    var currentDistance = distance(character, entity);
    if (currentDistance <= desiredDistance) return;

    var dx = entity.x - character.x;
    var dy = entity.y - character.y;
    var centerDistance = Math.sqrt(dx * dx + dy * dy);
    if (!(centerDistance > 1)) return;
    var pathTolerance = Number(typeof smart !== "undefined" && smart.edge) || 20;
    var pathDistance = Math.max(0, desiredDistance - pathTolerance - 2);
    var portion = Math.min(1, (currentDistance - pathDistance) / centerDistance);
    var x = character.x + dx * portion;
    var y = character.y + dy * portion;
    var timestamp = now();

    if (!cancelled && (Boolean(typeof smart !== "undefined" && smart.moving) || Boolean(travelPromise))) {
        if (!trioWalkGoal || timestamp - trioWalkGoalAt < TRIO_WALK_RETARGET_MS) return;
        var shiftX = x - trioWalkGoal.x;
        var shiftY = y - trioWalkGoal.y;
        if (shiftX * shiftX + shiftY * shiftY < TRIO_WALK_RETARGET_PX * TRIO_WALK_RETARGET_PX) return;
        cancelSmartTravel();
    } else if (!cancelled && movementIsBusy()) {
        return;
    } else if (!cancelled && timestamp - lastDirectMoveAt < CONFIG.directMoveCooldownMs) {
        return;
    }
    if (typeof trioLeads !== "undefined" && trioLeads && entity.mtype && currentDistance > character.range &&
        typeof trioWaitAtTurn === "function" && trioWaitAtTurn(entity, trioDirectPace)) return;
    trioWalkGoal = { x: x, y: y };
    trioWalkGoalAt = timestamp;
    trySmartMove(x, y, TRIO_WALK_RETARGET_PX);
}

function moveToward(entity, desiredDistance, continuous) {
    if (!entity) return;
    walkTowardContinuous(entity, desiredDistance);
}

/**
 * Called only for a blocked straight retreat. Re-read the formation each tick;
 * never queue a delayed step that could interrupt a new travel owner.
 */
function rangerEscapeStep(entity, dx, dy) {
    var leader = trioVisiblePlayer(CONFIG.leader);
    var healer = isTeammate(CONFIG.healer) ? trioVisiblePlayer(CONFIG.healer) : leader;
    if (![leader, healer].every(function (p) {
        return p && !p.rip && p.hp > 0 && p.map === character.map && p.in === character.in;
    })) return null;
    var reach = ((G.skills.heal || {}).range || healer.range || 0) * 0.9;
    var best = null;
    var bestScore = -Infinity;
    var currentGap = Math.hypot(character.x - entity.x, character.y - entity.y);
    for (var angle of [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
        var cosine = Math.cos(angle), sine = Math.sin(angle);
        var stepX = dx * cosine - dy * sine, stepY = dy * cosine + dx * sine;
        for (var step of [80, 40]) {
            var x = character.x + step * stepX;
            var y = character.y + step * stepY;
            var fromLeader = Math.hypot(x - leader.x, y - leader.y);
            if (!(fromLeader <= CONFIG.followDistance && Math.hypot(x - healer.x, y - healer.y) <= reach)) continue;
            var clearance = Math.hypot(x - entity.x, y - entity.y);
            var score = clearance - fromLeader * 0.2;
            if (score > bestScore && clearance > currentGap &&
                can_move_to(x, y)) {
                best = { x: x, y: y };
                bestScore = score;
            }
        }
    }
    return best;
}

var TRIO_ESCAPE_RECOVERED = 0.6;
var trioEscape = null;

function trioMonstersOnMe() {
    return trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && entity.target === character.name;
    });
}

function trioAttacksOnSight(type) {
    var monster = G.monsters[type] || {};
    return monster.aggro > 0 || monster.rage > 0;
}

/** Health a second that the given monsters take from this character. */
function trioDamageTaken(monsters) {
    return monsters.reduce(function (total, monster) {
        var base = G.monsters[monster.mtype] || {};
        var magical = (monster.damage_type || base.damage_type) === "magical";
        var defense = magical ? (character.resistance || 0) - 2 * (monster.rpiercing || base.rpiercing || 0) : (character.armor || 0) - 2 * (monster.apiercing || base.apiercing || 0);
        return total + (monster.attack || base.attack || 0) * (monster.frequency || base.frequency || 1) * defenseMultiplier(defense);
    }, 0);
}

/**
 * Where to run to: out of the areas of monsters that attack on sight, away from what follows, not through others, not into a dead end and
 * in reach of the Priest. A door close by counts as a place too. Null when nothing can be reached in a straight line.
 */
function trioEscapeSpot() {
    var hostile = trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && (entity.target === character.name || trioAttacksOnSight(entity.mtype));
    });
    var areas = ((G.maps[character.map] || {}).monsters || []).filter(function (pack) { return pack.boundary && trioAttacksOnSight(pack.type); });
    var healer = role !== "priest" && isTeammate(CONFIG.healer) ? trioVisiblePlayer(CONFIG.healer) : null;
    if (healer && (healer.rip || !(healer.hp > 0))) healer = null;
    var reach = ((G.skills.heal || {}).range || healer && healer.range || 200) * 0.9;
    var spots = [];
    for (var step of [120, 200, 300, 420]) {
        for (var turn = 0; turn < 16; turn++) {
            spots.push({ x: character.x + Math.cos(turn * Math.PI / 8) * step, y: character.y + Math.sin(turn * Math.PI / 8) * step, away: step });
        }
    }
    ((G.maps[character.map] || {}).doors || []).forEach(function (door) {
        var away = Math.hypot(door[0] - character.x, door[1] - character.y);
        var target = G.maps[door[4]], arrival = target && !target.pvp && !target.instance && (target.spawns || [])[door[5]];
        var here = ((G.maps[character.map] || {}).spawns || [])[door[6]];
        if (arrival && here && away <= 450 && !door[7]) spots.push({ x: here[0], y: here[1], away: away, door: { map: door[4], x: arrival[0], y: arrival[1] } });
    });
    var best = null;
    spots.forEach(function (spot) {
        if (!can_move_to(spot.x, spot.y)) return;
        var cost = spot.away * 0.3, clear = 300;
        if (!spot.door && areas.some(function (pack) {
            return spot.x > pack.boundary[0] - 40 && spot.x < pack.boundary[2] + 40 && spot.y > pack.boundary[1] - 40 && spot.y < pack.boundary[3] + 40;
        })) cost += 250;
        var crossed = 0;
        hostile.forEach(function (monster) {
            var dx = spot.x - character.x, dy = spot.y - character.y;
            var along = ((monster.x - character.x) * dx + (monster.y - character.y) * dy) / (dx * dx + dy * dy || 1);
            if (along > 0.05 && Math.hypot(character.x + dx * Math.min(1, along) - monster.x, character.y + dy * Math.min(1, along) - monster.y) < 50) crossed++;
            clear = Math.min(clear, Math.hypot(spot.x - monster.x, spot.y - monster.y));
        });
        cost += Math.min(4, crossed) * 60 - (spot.door ? 300 : clear) * 0.8;
        if (healer) cost += Math.max(0, Math.hypot(spot.x - healer.x, spot.y - healer.y) - reach);
        if (!spot.door) {
            for (var side = 0; side < 8; side++) {
                if (!can_move({ map: character.map, x: spot.x, y: spot.y, going_x: spot.x + Math.cos(side * Math.PI / 4) * 100,
                    going_y: spot.y + Math.sin(side * Math.PI / 4) * 100, base: character.base })) cost += 45;
            }
        }
        if (!best || cost < best.cost) best = Object.assign(spot, { cost: cost });
    });
    return best;
}

/**
 * The Warrior breaks off before he dies: when he is low, or when what holds him would kill him within seconds in spite of the healing. The
 * Jack-o' orb makes everything let go of him at once. During a boss fight others decide, except for one who meets a boss alone. He runs to a clear place and stays out until he has recovered; the others come along.
 */
function trioLeaderEscapes() {
    if (!trioLeads || bossInterruptState && (bossInterruptState.event || TEAM.length > 1) || character.rip) { trioEscape = null; return false; }
    var life = ratio(character.hp, character.max_hp);
    if (!trioEscape && life >= 0.5 && !(life < CONFIG.retreatBelow)) return false;
    if (trioHopperInSight()) { trioEscape = null; return false; }
    var attackers = trioMonstersOnMe();
    if (!trioEscape) {
        if (!attackers.length) return false;
        var healer = isTeammate(CONFIG.healer) ? trioVisiblePlayer(CONFIG.healer) : null, state = teamState[CONFIG.healer];
        var healing = healer && !healer.rip && state && distance(character, healer) <= ((G.skills.heal || {}).range || healer.range || 0) ?
            (state.heal || 0) * (state.frequency || 1) * 0.6 : 0;
        if (!(life < CONFIG.retreatBelow || life < 0.5 && (trioDamageTaken(attackers) - healing) * 4 > character.hp)) return false;
        trioEscape = { since: now(), map: character.map, spot: null, at: 0 };
        trioActivity("survival", "The Warrior breaks off at " + Math.round(life * 100) + "% health with " + attackers.length + " on him.", "warning");
    } else if (life >= TRIO_ESCAPE_RECOVERED || now() - trioEscape.since > 90000) {
        trioEscape = null;
        trioActivity("survival", "The Warrior has recovered and goes on.", "success");
        return false;
    }
    var orb = character.slots && character.slots.orb;
    if (attackers.length && orb && orb.name === "jacko" && skillReady("scare")) castCombatSkill("scare");
    var nearest = attackers.sort(function (a, b) { return distance(character, a) - distance(character, b); })[0] || null;
    var previous = leaderTargetId;
    leaderTargetId = nearest ? nearest.id : null;
    publishMovingWarriorTarget(previous !== leaderTargetId, nearest);
    set_message("Retreating");
    if (trioEscape.map !== character.map) {
        if (!attackers.length) return true;
        trioEscape.map = character.map;
        trioEscape.spot = null;
    }
    var spot = trioEscape.spot;
    if (spot && spot.door && smart.moving) return true;
    var there = spot && Math.hypot(character.x - spot.x, character.y - spot.y) < 30;
    if (there && !attackers.length) return true;
    if (!spot || there || now() - trioEscape.at > 1500) {
        spot = trioEscape.spot = trioEscapeSpot();
        trioEscape.at = now();
        if (!spot) { if (nearest) retreatFrom(nearest); return true; }
        setCoordinatedHuntDestination(spot.door || { map: character.map, x: spot.x, y: spot.y });
        if (spot.door) { startSmartTravel(spot.door, true); return true; }
    }
    trySmartMove(spot.x, spot.y, 40);
    return true;
}

function retreatFrom(entity) {
    if (!entity) return;
    if (role === "ranger" && (smart.moving || travelPromise || scriptPaused || character.rip || alIsStopped() ||
        is_transporting(character) || (character.c && character.c.town))) return;

    if (smart.moving || travelPromise) cancelSmartTravel();

    if (movementIsBusy()) return;

    var better = role === "ranger" ? null : trioEscapeSpot();
    if (better && !better.door) {
        trySmartMove(better.x, better.y, 40);
        return;
    }

    var dx = character.x - entity.x;
    var dy = character.y - entity.y;
    var length = Math.sqrt(dx * dx + dy * dy) || 1;
    var retreatDist = 100;
    var x = character.x + dx / length * retreatDist;
    var y = character.y + dy / length * retreatDist;

    if (role === "ranger" && typeof can_move_to === "function" && !can_move_to(x, y)) {
        var escape = rangerEscapeStep(entity, dx / length, dy / length);
        if (!escape) return;
        x = escape.x;
        y = escape.y;
    }
    trySmartMove(x, y, 40);
}

/** Turns round on the way when the Grinch jumped somewhere else, in place of finishing a trip to where he was. */
function trioFollowHoppingEvent() {
    if (!trioChasesHoppingEvent() || is_transporting(character) || (character.c && character.c.town)) return false;
    var spot = trioLiveEvent(bossInterruptState.type), going = coordinatedHuntDestination;
    if (!spot || !going || (going.map === spot.map && Math.hypot(going.x - spot.x, going.y - spot.y) < 200)) return false;
    cancelSmartTravel();
    setCoordinatedHuntDestination(spot);
    if (spot.map !== character.map || distance(character, spot) >= 300) startSmartTravel(spot, true);
    return true;
}

/** Prefer visible players, then recent same-realm positions when planning a crossing. */
function trioRouteMembers() {
    if (typeof freshTeamStates === "function") freshTeamStates();
    var peers = [];
    for (var name of TEAM) {
        if (name === character.name) continue;
        var player = trioVisiblePlayer(name);
        var state = typeof teamState !== "undefined" && teamState[name];
        if (!player && state && typeof server !== "undefined" && state.serverRegion === server.region &&
            state.serverId === server.id && state.map === character.map && state.instance === character.in &&
            state.hp > 0 && Number.isFinite(state.updatedAt) && Math.abs(now() - state.updatedAt) <= 2500) player = state;
        if (!player || player.rip || (state && (state.scriptPaused || state.resting || state.setupComplete === false)) ||
            (player.map ?? state?.map) !== character.map || (player.in ?? state?.instance) !== character.in ||
            !Number.isFinite(player.x) || !Number.isFinite(player.y) || !(player.speed > 0)) continue;
        peers.push({
            name: name, map: character.map, in: character.in, x: player.x, y: player.y, speed: player.speed,
            useTown: !player.targets && !player.town && !(player.c && player.c.town),
            targets: Number(player.targets) || 0,
            dampened: player.s && player.s.dampened ? (Number(player.s.dampened.ms) > 0 ? Number(player.s.dampened.ms) / 1000 : true) :
                player !== state || !state.dampenedUntil ? 0 : state.dampenedUntil === true ? true :
                    Math.max(0, state.dampenedUntil - now()) / 1000
        });
    }
    return peers;
}

/** Apply one leader corridor per trip. Keep the original goal and plan all steps locally. */
function trioAlignRoute(leader) {
    var goal = leader && leader.destination;
    var maps = goal && goal.routeMaps;
    if (!Array.isArray(maps) || maps.length < 2 || maps.length > 12 || !smart.moving ||
        !smart.flags || smart.flags.trioRoute && smart.flags.routeRevision === goal.routeRevision || smart.map !== goal.map ||
        (smart.map === character.map && (maps[0] !== character.map || leader.map !== character.map ||
            !smart.plot?.some(step => step.transport))) ||
        maps[maps.length - 1] !== smart.map || smart.town || (character.c && character.c.town) ||
        is_transporting(character) || trioCaveUnderway() || typeof __caracalALPathfind !== "function") return;
    if (smart.flags.trioRecheckedAt && leader.updatedAt <= smart.flags.trioRecheckedAt) return;
    var index = maps.indexOf(character.map);
    if (index < 0 || (Math.hypot(smart.x - goal.x, smart.y - goal.y) > TRIO_FOLLOWER_RETARGET_PX &&
        !(leader.bossInterruptActive && leader.selectedMonster && typeof selectedMonster !== "undefined" &&
            leader.selectedMonster === selectedMonster && leader.map === character.map))) return;
    if (index === 1 && maps[0] === leader.map) {
        if (!smart.found) return;
        var firstDoor = (smart.plot || []).filter(function (step) { return step.transport; })[0];
        if (firstDoor && firstDoor.map === leader.map) return;
    }
    smart.flags.trioRoute = maps.slice(index);
    smart.flags.routeRevision = goal.routeRevision;
    smart.flags.trioDoor = goal.routeDoors?.[index];
    delete smart.flags.trioWaypoint;
    var travel = leader.travelDiagnostics;
    if (travel && travel.nativeMoving && !travel.transporting && !travel.town &&
        leader.map === character.map && leader.instance === character.in &&
        now() - travel.observedAt <= 3000 && typeof can_move_to === "function") {
        for (var point of [travel.characterMoving && travel.activeMoveGoal, travel.nextWaypoint]) {
            if (!point || point.town || point.transport || point.map !== character.map ||
                !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
                Math.hypot(character.x - point.x, character.y - point.y) < 8 || !can_move_to(point.x, point.y)) continue;
            smart.flags.trioWaypoint = {map: point.map, x: point.x, y: point.y, in: character.in, expires: travel.observedAt + 3000};
            break;
        }
    }
    if (!smart.found || !Array.isArray(smart.plot)) return;
    if (smart.flags.trioWaypoint && smart.plot[0] && smart.plot[0].town) {
        smart.plot = [];
        smart.searching = smart.found = false;
        return;
    }
    for (var step of smart.plot) {
        if (!step.transport) continue;
        var expected = goal.routeDoors?.[index];
        if (step.map === maps[++index] && (!expected || expected[0] === (step.s || 0))) continue;
        smart.plot = [];
        smart.searching = smart.found = false;
        break;
    }
}

var PACK_HOLD_MS = 90000;
var PACK_HOLD_TOGETHER_PX = 300;
var packHold = { key: "", packs: [], since: 0, cleared: false };

/** Spawns of a monster on this map that attack whoever comes near and hit hard together: { box, margin }. */
function trioDangerousPacks(type) {
    var key = character.map + "|" + character.in + "|" + type;
    if (packHold.key === key) return packHold.packs;
    var base = G.monsters[type] || {}, map = G.maps[character.map] || {};
    packHold = { key: key, since: 0, cleared: false, packs: (map.monsters || []).filter(function (pack) {
        return pack.type === type && pack.boundary && ((base.aggro || 0) > 0.9 || (base.rage || 0) > 0.9);
    }).map(function (pack) {
        return { count: pack.count, box: Array.isArray(pack.rage) ? pack.rage : pack.boundary, margin: Math.max(90, Math.min(300, (base.range || 0) + 60)) };
    }) };
    return packHold.packs;
}

/** Check the roster, since a missing heartbeat also removes a teammate from freshTeamStates. */
function trioTogether(recheck) {
    var states = freshTeamStates();
    return TEAM.every(function (name) {
        if (name === character.name) return true;
        var state = states.find(function (entry) { return entry.name === name; });
        if (!state || state.rip || state.hp === 0 || !Number.isFinite(state.updatedAt) || now() - state.updatedAt > 3000 || state.updatedAt > now() + 1000) return false;
        var healer = typeof CONFIG !== "undefined" && CONFIG.healer === name;
        if (state.scriptPaused || state.resting) return !healer;
        var mate = trioVisiblePlayer(name) || state;
        var instance = mate.in ?? mate.instance ?? state.instance;
        return !mate.rip && mate.hp !== 0 && mate.map === character.map && instance === character.in &&
            (recheck && !healer || distance(character, mate) <= (healer ? Math.min(150, mate.range || 150) : PACK_HOLD_TOGETHER_PX));
    });
}

/**
 * Nobody walks alone into a pack that attacks at sight: whoever is first waits just outside for the others. Once they went in together it
 * is over until they have left the place, so nothing is lost in the fight. True while waiting.
 */
function trioPackHold(leader) {
    var type = trioLeads ? selectedMonster : leader && leader.selectedMonster;
    if (!type || TEAM.length < 2 || character.cave || character.rip || typeof bossInterruptState !== "undefined" && bossInterruptState) return false;
    var packs = trioDangerousPacks(type);
    if (!packs.length) return false;
    var base = G.monsters[type] || {};
    var defense = base.damage_type === "pure" ? 1 : base.damage_type === "magical" ?
        defenseMultiplier((character.resistance || 0) - 2 * (base.rpiercing || 0)) : defenseMultiplier((character.armor || 0) - 2 * (base.apiercing || 0));
    var hits = (base.attack || 0) * defense * (base.frequency || 1);
    var nearest = Infinity, approach = null;
    packs.forEach(function (pack) {
        if (!(hits * pack.count * 10 > character.max_hp * 0.4)) return;
        var away = Math.hypot(Math.max(pack.box[0] - character.x, 0, character.x - pack.box[2]), Math.max(pack.box[1] - character.y, 0, character.y - pack.box[3]));
        if (away <= pack.margin && away < nearest) {
            nearest = away;
            approach = pack;
        }
    });
    if (packHold.approach !== approach) {
        packHold.approach = approach;
        packHold.entered = null;
        packHold.since = 0;
        packHold.cleared = false;
    }
    if (!approach) return false;
    if (packHold.entered !== approach && nearest === 0) packHold.entered = approach;
    if (packHold.cleared && (packHold.entered === approach || trioTogether(true))) return false;
    packHold.cleared = false;
    if (nearest === 0 || !trioLeads && leader.targetId && leader.targetLive) {
        packHold.cleared = true;
        return false;
    }
    if (characterIsUnderAttack()) return false;
    if (!trioLeads && leader.destination && leader.destination.map === leader.map && Math.hypot(leader.destination.x - leader.x, leader.destination.y - leader.y) < 60) return false;
    if (trioTogether()) {
        if (packHold.since) {
            trioActivity("formation", "The Trio is together; going in.", "success");
            lastTravelAt = 0;
            lastTravelDestination = null;
        }
        packHold.since = 0;
        packHold.cleared = true;
        return false;
    }
    if (trioLeads && packHold.since && now() - packHold.since > PACK_HOLD_MS &&
        typeof monsterHuntSearchesSpawn === "function" && monsterHuntSearchesSpawn()) {
        holdTrioPosition();
        packHold.since = 0;
        monsterHuntAbandon(monsterHuntState.handled, "the team could not regroup safely outside the pack", false);
        return true;
    }
    if (!packHold.since) {
        packHold.since = now();
        trioActivity("formation", "Waiting for the others outside the " + ((G.monsters[type] || {}).name || type) + " pack.", "info");
    }
    holdTrioPosition();
    if (trioLeads) setCoordinatedHuntDestination({ map: character.map, x: character.x, y: character.y });
    return true;
}

function travelToTeamOrMonsters(knownLeader) {
    if (trioReplanHurriedTrip()) return;
    if (!trioLeads) {
        var leader = knownLeader === undefined ? freshWarriorState() : knownLeader;
        if (!leader || leader.rip || leader.scriptPaused || !leader.map ||
            !isFinite(Number(leader.x)) || !isFinite(Number(leader.y))) {
            holdTrioPosition();
            set_message("Waiting for a fresh Warrior position");
            return;
        }

        if (/^zone_/.test(leader.map) && leader.map !== character.map) {
            holdTrioPosition();
            set_message("The others are in the cave");
            return;
        }

        var regroupDestination = sharedRegroupTravelPlan &&
            sharedRegroupTravelPlan.phase === "travel" &&
            sharedRegroupTravelPlan.destination && sharedRegroupTravelPlan.destination.map &&
            isFinite(Number(sharedRegroupTravelPlan.destination.x)) &&
            isFinite(Number(sharedRegroupTravelPlan.destination.y)) ?
            sharedRegroupTravelPlan.destination : null;
        var sharedTargetPosition = trioFreshWarriorTargetPosition(leader);
        if (!regroupDestination && sharedTargetPosition) {
            var targetRoute = trioRouteFollowerToWarriorTarget(sharedTargetPosition);
            set_message(targetRoute === "instance" ? "Waiting for Warrior target instance" :
                "Following Warrior target " + sharedTargetPosition.type);
            return;
        }
        if (!regroupDestination && leader.targetId && leader.targetLive) {
            holdTrioPosition();
            set_message("Waiting for fresh Warrior target coordinates");
            return;
        }
        var visibleLeader = trioVisiblePlayer(CONFIG.leader);
        var nearbyVisibleLeader = visibleLeader && visibleLeader.map === character.map &&
            (visibleLeader.in === undefined || character.in === undefined ||
                visibleLeader.in === character.in) ? visibleLeader : null;
        var leaderDestination = leader.destination && leader.destination.map &&
            isFinite(Number(leader.destination.x)) && isFinite(Number(leader.destination.y)) ?
            leader.destination : null;
        var leaderIsEngaged = !!(leader.targetId && leader.targetLive);

        if (!regroupDestination && !leaderDestination && nearbyVisibleLeader) {
            if (trioFollowMovingTarget(nearbyVisibleLeader, trioFollowerAnchorDistance(),
                trioFollowerAnchorDistance())) {
                set_message("Following Warrior toward " +
                    (leader.targetName || leader.selectedMonster || selectedMonster));
            }
            return;
        }

        var target = regroupDestination || (leaderIsEngaged ? leader : null) ||
            leaderDestination || visibleLeader || leader;
        var destination = {
            map: target.map,
            x: Number(target.x),
            y: Number(target.y)
        };
        var targetDestination = target.destination || target;
        if (targetDestination.instance !== undefined) destination.instance = targetDestination.instance;
        else if (targetDestination.in !== undefined) destination.instance = targetDestination.in;
        if (targetDestination.z !== undefined && targetDestination.z !== null) {
            destination.z = targetDestination.z;
        }
        if (!destination.map || !isFinite(destination.x) || !isFinite(destination.y)) {
            holdTrioPosition();
            set_message("Waiting for a valid Warrior destination");
            return;
        }
        var onSharedPath = travelPromise && smart.moving && smart.map === destination.map &&
            Math.hypot(smart.x - destination.x, smart.y - destination.y) < TRIO_FOLLOWER_RETARGET_PX;
        var turn = !onSharedPath && !leaderIsEngaged && leaderDestination && leaderDestination.map === destination.map &&
            Math.hypot(leaderDestination.x - destination.x, leaderDestination.y - destination.y) < 60 &&
            trioSharedTurn(leader, destination);
        if (turn) destination = turn;

        var sameInstance = destination.instance === undefined || character.in === undefined ||
            String(destination.instance) === String(character.in);
        var inRange = !turn && destination.map === character.map && sameInstance &&
            distance(character, { x: destination.x, y: destination.y }) <= trioFollowerAnchorDistance();
        if (inRange) {
            if (smart.moving || travelPromise || is_moving(character)) holdTrioPosition();
            trioFollowerMoveTargetChanged(null);
            return;
        }

        var destinationKey = destination.map + "|" + destination.x + "|" + destination.y;
        var pathChanged = lastTravelDestination !== destinationKey;
        if (travelPromise) {
            if (smart.moving) {
                var smartX = Number(smart.x);
                var smartY = Number(smart.y);
                pathChanged = smart.map !== destination.map || !isFinite(smartX) ||
                    !isFinite(smartY) ||
                    Math.hypot(smartX - destination.x, smartY - destination.y) >=
                        TRIO_FOLLOWER_RETARGET_PX;
            }
            if (!pathChanged || (smart.moving && smart.map === destination.map && destination.map !== character.map)) {
                trioAlignRoute(leader);
                set_message("Following Warrior toward " + destination.map);
                return;
            }
            if (smart.moving && !smart.found &&
                smart.map === destination.map &&
                !(destination.map === character.map && can_move_to(destination.x, destination.y))) {
                set_message("Following Warrior toward " + destination.map);
                return;
            }
            cancelSmartTravel();
        } else if (movementIsBusy()) {
            return;
        }

        if (startSmartTravel(destination, pathChanged || !!turn, !!regroupDestination && !turn)) {
            trioAlignRoute(leader);
            set_message("Following Warrior toward " + destination.map);
        }
        return;
    }

    if (trioFollowHoppingEvent()) return;
    if (movementIsBusy()) return;

    if (travelPromise) return;
    if (typeof monsterHuntChoosingNext === "function" && monsterHuntChoosingNext()) return;
    trioLeaveEmptyField();
    var travelType = selectedMonster;
    var plannedDestination = regroupTravelPlan && regroupTravelPlan.phase === "travel" &&
        regroupTravelPlan.destination ? regroupTravelPlan.destination : null;
    var staticBossDestination = plannedDestination ? null : trioStaticBossDestination(selectedMonster);
    var dest = plannedDestination || staticBossDestination ||
        (typeof monsterHuntPack === "function" && monsterHuntPack(selectedMonster)) || findTrainingDestination(selectedMonster);
    if (!dest && bossWatchFallbackType()) {
        travelType = bossWatchFallbackType();
        staticBossDestination = trioStaticBossDestination(travelType);
        dest = staticBossDestination || findTrainingDestination(travelType);
    }
    if (!dest) {
        setCoordinatedHuntDestination(null);
        return;
    }
    setCoordinatedHuntDestination(dest);

    if (plannedDestination) {
        if (dest.map !== character.map || distance(character, dest) > 160) {
            startSmartTravel(dest, false, true);
        }
        return;
    }

    if (dest.map === character.map && distance(character, dest) < 300) {

        var searchesSpawn = monsterMode === "auto" ||
            (typeof monsterHuntSearchesSpawn === "function" && monsterHuntSearchesSpawn());
        if (searchesSpawn && !bossWatchFallbackType()) {
            var searchPoints = [
                [150, 0], [0, 150], [-150, 0], [0, -150],
                [105, 105], [-105, 105], [-105, -105], [105, -105]
            ];
            var searchPoint = searchPoints[
                Math.floor(now() / CONFIG.spawnSearchIntervalMs) % searchPoints.length
            ];
            var searchDestination = {
                map: dest.map,
                x: dest.x + searchPoint[0],
                y: dest.y + searchPoint[1]
            };
            if (distance(character, searchDestination) > 70) {
                trySmartMove(searchDestination.x, searchDestination.y, TRIO_WALK_RETARGET_PX);
            }
            set_message("Searching for " + selectedMonster);
        } else if (searchesSpawn) {
            set_message("Waiting for " + selectedMonster);
        }
        return;
    }

    startSmartTravel(dest);
}

var lastTravelAttempt = 0;
var lastTravelDestination = null;
var travelRetryCount = 0;
var maxTravelRetries = 3;
var travelRetryBlockedDestination = null;

var _trainingDestCache = {};

var _trainingDestCacheMap = null;

var TRIO_FIELD_GAP_PX = 170;
var TRIO_FIELD_ENOUGH = 5;
var trioFields = {};
var trioFieldSkips = {};

/**
 * Packs of quick monsters refill at once while they are being fought, so one field is enough and every walk to another one is lost time.
 * Picks the nearest field with enough of them, or else the biggest. Packs side by side are one field. Null for other monsters.
 */
function trioQuickField(monsterType, locations) {
    var respawn = Number((G.monsters[monsterType] || {}).respawn);
    delete trioFields[monsterType];
    var packs = locations.filter(function (place) { return place.map === locations[0].map && place.boundary; });
    if (!trioLeads || packs.length < 2 || !(respawn > 0 && respawn <= 10) || !packs.every(function (pack) { return pack.grow; })) return null;
    var fields = [];
    packs.forEach(function (pack) {
        var near = fields.filter(function (field) {
            return field.packs.some(function (other) { return Math.hypot(pack.x - other.x, pack.y - other.y) <= TRIO_FIELD_GAP_PX; });
        });
        var field = near[0] || { packs: [], count: 0 };
        if (!near.length) fields.push(field);
        near.slice(1).forEach(function (other) {
            field.packs = field.packs.concat(other.packs);
            field.count += other.count;
            fields.splice(fields.indexOf(other), 1);
        });
        field.packs.push(pack);
        field.count += pack.count;
    });
    if (fields.length < 2) return null;
    var keyOf = function (field) { return monsterType + "|" + field.packs[0].map + "|" + field.packs[0].boundary; };
    var free = fields.filter(function (field) { return !(trioFieldSkips[keyOf(field)] > now()); });
    if (!free.length) free = fields;
    var chosen = free.filter(function (field) { return field.count >= TRIO_FIELD_ENOUGH; })[0] ||
        free.slice().sort(function (a, b) { return b.count - a.count; })[0];
    var spot = chosen.packs.slice().sort(function (a, b) { return b.count - a.count; })[0];
    trioFields[monsterType] = { map: spot.map, packs: chosen.packs, spot: spot, key: keyOf(chosen), emptySince: 0, seenAt: 0 };
    return spot;
}

/** True for a monster of another field. It is left alone until it has come close to the one of ours it is after. */
function trioOutsideField(monster) {
    var field = trioFields[selectedMonster];
    if (!trioLeads || !field || monster.mtype !== selectedMonster || field.map !== character.map) return false;
    var prey = monster.target && isCurrentPartyMember(monster.target) && trioVisiblePlayer(monster.target);
    if (prey && distance(prey, monster) <= Math.max(100, (Number(monster.range) || 0) + 40)) return false;
    return field.packs.every(function (pack) {
        var edge = pack.boundary;
        return monster.x < edge[0] - 60 || monster.x > edge[2] + 60 || monster.y < edge[1] - 60 || monster.y > edge[3] + 60;
    });
}

/** Called while the Warrior finds nothing to fight: a field that stays empty, most likely because others farm it, is left for a while. */
function trioLeaveEmptyField() {
    var field = trioFields[selectedMonster];
    if (!field) return;
    if (field.map !== character.map || distance(character, field.spot) > 250 || now() - field.seenAt > 2000) field.emptySince = now();
    field.seenAt = now();
    if (now() - field.emptySince < 8000) return;
    trioFieldSkips[field.key] = now() + 120000;
    delete _trainingDestCache[selectedMonster];
}

/** The place to fight a kind of monster at. Packs that attack all at once are left out when it also lives somewhere calm (Mummies: Underground instead of Spooky Forest). */
function findTrainingDestination(monsterType) {
    var packs = monsterSpawnPacks(monsterType);
    if (_trainingDestCacheMap !== character.map) {
        _trainingDestCache = {};
        _trainingDestCacheMap = character.map;
    }
    if (_trainingDestCache.hasOwnProperty(monsterType)) return _trainingDestCache[monsterType];

    var locations = [];

    packs.forEach(function (place) {
        var map = place.map, pack = place.pack;
        if (map.ignore || map.instance || map.pvp || map.event || pack.count === 0) return;

        if (pack.boundary) {
            locations.push({
                map: place.name,
                x: (pack.boundary[0] + pack.boundary[2]) / 2,
                y: (pack.boundary[1] + pack.boundary[3]) / 2,
                rage: !!pack.rage,
                grow: !!pack.grow,
                boundary: pack.boundary,
                count: pack.count || 0
            });
        } else if (pack.position) {
            locations.push({
                map: place.name,
                x: pack.position[0],
                y: pack.position[1],
                count: pack.count || 0
            });
        }
    });

    var calm = locations.filter(function (place) { return !place.rage; });
    if (calm.length) locations = calm;

    locations.sort(function (a, b) {
        var aPriority = a.map === character.map ? 0 : (a.map === "main" ? 1 : 2);
        var bPriority = b.map === character.map ? 0 : (b.map === "main" ? 1 : 2);
        if (aPriority !== bPriority) return aPriority - bPriority;

        if (a.map === character.map && b.map === character.map) {
            return distance(character, a) - distance(character, b);
        }
        return a.map === b.map ? b.count - a.count : a.map < b.map ? -1 : 1;
    });

    var result = trioQuickField(monsterType, locations) || (locations.length ? locations[0] : null);
    _trainingDestCache[monsterType] = result;
    return result;
}
