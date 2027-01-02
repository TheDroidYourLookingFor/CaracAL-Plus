(function checkMerchantMoveModules() {
    var required = [
        [61, "MerchantCore", "cachedResult"],
        [63, "MerchantBanking", "doBank"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant movement parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function merchantSafetyOwner() {
    return { runtime: mrt, lifecycle: typeof alLifecycleState === "function" ? alLifecycleState() : null,
        recovery: mrt.escapePromise || null, tripId: mrt.courierTripId || null };
}

function merchantSafetyOwned(owner) {
    return owner && owner.runtime === mrt && !character.rip &&
        !(owner.lifecycle && owner.lifecycle.stopped) &&
        !(typeof alIsStopped === "function" && alIsStopped()) &&
        !(owner.lifecycle && typeof alLifecycleState === "function" && alLifecycleState() !== owner.lifecycle) &&
        (mrt.escapePromise || null) === owner.recovery && (mrt.courierTripId || null) === owner.tripId;
}

function merchantSafetyCheckpoint(owner) {
    if (merchantSafetyOwned(owner)) return;
    var error = new Error("Merchant recovery ownership ended");
    error.merchantInterrupted = true;
    error.alStopped = true;
    throw error;
}

function merchantSafetyFinish(owner, clearCancellation) {
    if (owner.runtime !== mrt || mrt.escapePromise !== owner.recovery) return;
    var owned = merchantSafetyOwned(owner);
    mrt.escapePromise = null;
    if (owned && clearCancellation) mrt.cancelRequested = false;
}

async function merchantSafetyMove(destination, owner) {
    merchantSafetyCheckpoint(owner);
    var deadline = null, watcher = null, stoppedCleanup = null, stopWatch = null;
    try {
        var expired = new Promise(function (_, reject) {
            deadline = merchantTimeout(function () {
                if (merchantSafetyOwned(owner)) {
                    try { Promise.resolve(stop("smart")).catch(function () {}); } catch (_) { }
                }
                reject(new Error("Merchant recovery movement timed out"));
            }, 20000);
            watcher = merchantInterval(function () {
                if (!merchantSafetyOwned(owner)) {
                    var error = new Error("Merchant recovery ownership ended");
                    error.merchantInterrupted = true;
                    error.alStopped = true;
                    reject(error);
                }
            }, 100);
            if (deadline === null || watcher === null) {
                var error = new Error("Merchant recovery stopped");
                error.merchantInterrupted = true; error.alStopped = true; reject(error);
            }
        });
        var races = [Promise.resolve().then(function () {
            merchantSafetyCheckpoint(owner);
            smart.use_town = false;
            return smart_move(destination);
        }), expired];
        if (owner.lifecycle && Array.isArray(owner.lifecycle.cleanups)) {
            races.push(new Promise(function (_, reject) {
                stoppedCleanup = function () {
                    var error = new Error("Merchant recovery stopped");
                    error.merchantInterrupted = true; error.alStopped = true; reject(error);
                };
                owner.lifecycle.cleanups.push(stoppedCleanup);
            }));
        } else if (typeof alLifecycleStopWatch === "function") races.push((stopWatch = alLifecycleStopWatch()).promise.catch(function () {
                var error = new Error("Merchant recovery stopped");
                error.merchantInterrupted = true; error.alStopped = true; throw error;
            }));
        var result = await Promise.race(races);
        merchantSafetyCheckpoint(owner);
        if (result && (result.failed || result.success === false)) throw result;
        return result;
    } finally {
        if (stopWatch) stopWatch.off();
        if (deadline !== null) merchantClearTimeout(deadline);
        if (watcher !== null) merchantClearInterval(watcher);
        if (stoppedCleanup && owner.lifecycle && Array.isArray(owner.lifecycle.cleanups)) {
            var index = owner.lifecycle.cleanups.indexOf(stoppedCleanup);
            if (index !== -1) owner.lifecycle.cleanups.splice(index, 1);
        }
    }
}

async function merchantLeaveJailOnce() {
    var timeout = null;
    try {
        return await Promise.race([
            Promise.resolve().then(function () { return leave(); }),
            new Promise(function (_, reject) {
                timeout = setTimeout(function () { reject(new Error("Jail leave request timed out")); }, 8000);
            })
        ]);
    } finally {
        if (timeout !== null) clearTimeout(timeout);
    }
}

async function merchantRecoverFromJail(lifecycle) {
    while (character.map === "jail" && !character.rip && !(lifecycle && lifecycle.stopped)) {
        if (now() < (mrt.nextJailLeaveAt || 0)) {
            await sleep(250);
            continue;
        }
        setMerchantStep("Talking to the Jailord to leave jail");
        if (!mrt.lastJailNoticeAt || now() - mrt.lastJailNoticeAt >= 30000) {
            mrt.lastJailNoticeAt = now();
            merchantActivity("safety", "In jail; asking the Jailord to let me leave.", "warning");
        }
        try {
            var result = await merchantLeaveJailOnce();
            if (result && (result.failed || result.success === false)) {
                throw new Error("Jail leave refused: " + String(result.reason || "unknown reason"));
            }
            var deadline = now() + 3000;
            while (character.map === "jail" && now() < deadline && !(lifecycle && lifecycle.stopped)) {
                await sleep(100);
            }
            if (character.map === "jail" && !(lifecycle && lifecycle.stopped)) {
                throw new Error("Jail leave was not confirmed by a map change");
            }
            if (character.map !== "jail") {
                merchantActivity("safety", "Left jail; resuming merchant work.", "success");
            }
        } catch (error) {
            if (character.map !== "jail" || lifecycle && lifecycle.stopped) break;
            logError("Jail exit", error, "safety");
            mrt.nextJailLeaveAt = now() + 5000;
        }
    }
}

function checkMerchantEmergency() {
    if (character.rip) {
        mrt.cancelRequested = true;
        if (smart.moving) Promise.resolve(stop("smart")).catch(function () {});
        return true;
    }
    if (character.map === "jail") {
        mrt.cancelRequested = true;
        if (!mrt.lastJailStopAt || now() - mrt.lastJailStopAt >= 1000) {
            mrt.lastJailStopAt = now();
            Promise.resolve(stop("smart")).catch(function () {});
        }
        if (!mrt.escapePromise) {
            var lifecycle = typeof alLifecycleState === "function" ? alLifecycleState() : null;
            var recovery = merchantRecoverFromJail(lifecycle);
            mrt.escapePromise = recovery;
            recovery.catch(function (error) { logError("Jail recovery", error, "safety"); })
                .then(function () { if (mrt.escapePromise === recovery) mrt.escapePromise = null; });
        }
        return true;
    }
    mrt.lastJailStopAt = 0;
    var threat = threatNearby();
    if (!threat && !mrt.escapePromise) return false;
    if (mrt.escapePromise) return true;
    if (threat && mrt.courierTripId) {
        useCourierRescuePotions();
        var warriorTarget = courierWarriorRescueTarget();
        mrt.courierRescueUntil = now() + 8000;
        if (now() - (mrt.lastRescueNoticeAt || 0) >= 3000) {
            mrt.lastRescueNoticeAt = now();
            try { merchantActivity("safety", warriorTarget ?
                "Aggro during courier; continuing the route to the Warrior for a taunt and using HP potions." :
                "Aggro during courier; continuing the route and using HP potions while waiting for the Warrior position.", "warning"); }
            catch (_) { }
        }
        return false;
    }
    if (threat && now() < (mrt.courierRescueUntil || 0)) {
        var nearbyWarrior = courierWarriorRescueTarget();
        if (nearbyWarrior && distance(character, nearbyWarrior) <= 300) {
            useCourierRescuePotions();
            return false;
        }
    }
    var rescueMember = nearbyCourierRescueMember();
    if (threat && rescueMember && courierRescueTargetAllowed(threat) &&
        ratio(character.hp, character.max_hp) > MERCHANT_CONFIG.emergencyHpBelow) {

        usePotions();
        if (now() - (mrt.lastRescueNoticeAt || 0) >= 3000) {
            mrt.lastRescueNoticeAt = now();
            merchantActivity("safety", "Threat nearby while approaching " +
                mrt.courierCurrentMember + "; continuing route with HP support.", "warning");
        }
        return false;
    }
    if (threat && typeof merchantHoldsPile === "function" && merchantHoldsPile()) {
        usePotions();
        return false;
    }
    if (threat && mrt.mluckPatrolActive &&
        ratio(character.hp, character.max_hp) > MERCHANT_CONFIG.emergencyHpBelow) {

        usePotions();
        if (now() - (mrt.lastRescueNoticeAt || 0) >= 3000) {
            mrt.lastRescueNoticeAt = now();
            merchantActivity("safety", "Threat nearby during Merchant's Luck patrol; continuing route with HP support.", "warning");
        }
        return false;
    }

    mrt.cancelRequested = true;
    if (now() < mrt.nextEscapeAt) return true;
    mrt.nextEscapeAt = now() + 1000;
    if (smart.moving) Promise.resolve(stop("smart")).catch(function () {});
    var threatName = threat.name || threat.mtype || "a monster";
    if (mrt.lastThreatName !== threatName || now() - (mrt.lastThreatNoticeAt || 0) >= 15000) {
        mrt.lastThreatName = threatName;
        mrt.lastThreatNoticeAt = now();
        merchantActivity("safety", "Threat: " + threatName + " at " + Math.round(distance(character, threat)) + " px; interrupting work to escape.", "warning");
    }
    var escapeOwner = merchantSafetyOwner();
    var escapePromise = Promise.resolve().then(function () { return escapeDanger(threat, escapeOwner); })
        .catch(function (error) { if (merchantSafetyOwned(escapeOwner)) logError("Emergency escape", error, "safety"); })
        .then(function () { merchantSafetyFinish(escapeOwner, false); });
    escapeOwner.recovery = escapePromise;
    mrt.escapePromise = escapePromise;
    return true;
}

function merchantUsePotion(skillName) {
    merchantLastPotionSkill = skillName;
    merchantPotionCastBusy = true;
    Promise.resolve().then(function () { return use_skill(skillName); })
        .catch(function () { })
        .then(function () { merchantPotionCastBusy = false; });
}

var merchantLastPotionSkill = null;

/** What one potion from the bag gives back, 0 without one. */
function merchantPotionGives(vital) {
    return character.items.reduce(function (best, item) {
        var definition = item && /^[hm]pot\d/.test(item.name) && G.items[item.name];
        var gift = ((definition && definition.gives) || []).filter(function (entry) { return entry[0] === vital; })[0];
        return Math.max(best, gift ? gift[1] : 0);
    }, 0);
}

/** The best way to refill HP or MP: a potion once all of it fits, else the free recovery skill once that fits, else null. */
function merchantRefillSkill(vital) {
    var missing = character["max_" + vital] - character[vital], potion = merchantPotionGives(vital);
    if (potion && missing >= potion) return "use_" + vital;
    var free = G.skills["regen_" + vital];
    return missing >= (free && free.output || 100) ? "regen_" + vital : null;
}

/** Refills whichever of HP and MP is lower. HP comes first in an emergency and for a courier under attack. */
function usePotions(hpFirst) {
    if (character.rip || merchantTownCastBusy || merchantPotionCastBusy ||
        (character.c && character.c.town || typeof smart !== "undefined" && smart.moving && smart.town) && character.hp > character.max_hp * MERCHANT_CONFIG.emergencyHpBelow) return;
    var hp = ratio(character.hp, character.max_hp), hpSkill = merchantRefillSkill("hp"), mpSkill = merchantRefillSkill("mp");
    var skill = hpSkill && (!mpSkill || hpFirst || hp <= MERCHANT_CONFIG.emergencyHpBelow ||
        hp <= ratio(character.mp, character.max_mp)) ? hpSkill : mpSkill;
    if (skill && !is_on_cooldown(skill)) merchantUsePotion(skill);
}

function useCourierRescuePotions() {
    usePotions(true);
}

var _merchantThreatCache = null;

var _merchantThreatCacheAt = 0;

var _merchantThreatCacheMap = null;

var MERCHANT_THREAT_CACHE_MS = 1000;

/**
 * The nearest monster after the Merchant that matters, or null. One that needs more than 3 s to reach him does not count, and
 * neither do ones that together could not bring him to the emergency HP within 20 s, like an Arctic Bee.
 */
function merchantFindThreat() {
    var nearest = null, nearestAt = Infinity, damage = 0;
    for (var id in parent.entities) {
        var monster = parent.entities[id];
        if (!monster || monster.type !== "monster" || monster.dead || monster.visible === false || monster.target !== character.name) continue;
        var kind = G.monsters[monster.mtype] || {}, away = distance(character, monster);
        if (away > (monster.range || kind.range || 0) + 3 * Math.max(monster.speed || 0, kind.charge || 0) + 50) continue;
        var attack = monster.attack || kind.attack, frequency = monster.frequency || kind.frequency;
        damage += attack > 0 ? attack * (frequency || 1) : Infinity;
        if (away < nearestAt) { nearest = monster; nearestAt = away; }
    }
    return damage * 20 < character.hp - character.max_hp * MERCHANT_CONFIG.emergencyHpBelow ? null : nearest;
}

function threatNearby() {

    var timestamp = now();
    if (_merchantThreatCacheMap === character.map &&
        timestamp - _merchantThreatCacheAt < MERCHANT_THREAT_CACHE_MS) {
        return _merchantThreatCache;
    }
    _merchantThreatCache = merchantFindThreat();
    _merchantThreatCacheAt = timestamp;
    _merchantThreatCacheMap = character.map;
    return _merchantThreatCache;
}

function courierRescueTargetAllowed(threat) {
    if (!MERCHANT_CONFIG.courier.rescueOnlyConfiguredTargets) return true;
    var warrior = get(MERCHANT_CONFIG.courier.warriorStateKey);
    var selected = warrior && (warrior.monster || warrior.selectedMonster);
    return !!selected && !!threat && threat.mtype === selected;
}

function nearbyCourierRescueMember() {
    if (!mrt.courierTripId || !mrt.courierCurrentMember) return null;
    var member = get_player(mrt.courierCurrentMember);
    if (!member || member.map !== character.map ||
        (member.in && character.in && member.in !== character.in)) return null;
    var range = Math.max(MERCHANT_CONFIG.courier.serviceRange || 0,
        MERCHANT_CONFIG.courier.rescueContinueRange || 0);
    return distance(character, member) <= range ? member : null;
}

function courierWarriorRescueTarget() {
    var name = MERCHANT_CONFIG.leader;
    var target = null;
    try { target = typeof get_player === "function" ? get_player(name) : null; } catch (_) { target = null; }
    if (target && target.name !== name) target = null;
    if (target && target.map && target.map !== character.map) target = null;
    if (target && ((target.in || character.in) && target.in !== character.in)) target = null;
    if (!target || !Number.isFinite(Number(target.x)) || !Number.isFinite(Number(target.y))) {
        var state = null;
        try { state = typeof readCourierRequest === "function" ? readCourierRequest(name) : null; } catch (_) { }
        if (!state || state.map !== character.map || state.serverRegion !== server.region ||
            state.serverId !== server.id || ((state.instance || character.in) && state.instance !== character.in) ||
            !Number.isFinite(Number(state.x)) || !Number.isFinite(Number(state.y))) return null;
        target = state;
    }
    return { name: name, map: target.map || character.map, x: Number(target.x), y: Number(target.y), in: target.in || target.instance || null };
}

async function escapeDanger(monster, owner) {
    owner = owner || merchantSafetyOwner();
    merchantSafetyCheckpoint(owner);
    await closeStand();
    merchantSafetyCheckpoint(owner);
    if (skillOk("mcourage")) {
        try { await use_skill("mcourage"); } catch (_) { }
        merchantSafetyCheckpoint(owner);
    }
    if (monster && monster.map === character.map) {
        var dx = character.x - monster.x;
        var dy = character.y - monster.y;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var fled = false;

        var angles = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
        for (var a = 0; a < angles.length && !fled; a++) {
            merchantSafetyCheckpoint(owner);
            var cos = Math.cos(angles[a]);
            var sin = Math.sin(angles[a]);
            var rx = dx / len * cos - dy / len * sin;
            var ry = dx / len * sin + dy / len * cos;
            var ex = character.x + rx * 200;
            var ey = character.y + ry * 200;
            if (can_move_to(ex, ey)) {
                await merchantSafetyMove({ map: character.map, x: ex, y: ey }, owner);
                fled = true;
                await sleep(600);
                merchantSafetyCheckpoint(owner);
            }
        }
    }
    if (ratio(character.hp, character.max_hp) < MERCHANT_CONFIG.emergencyHpBelow &&
        !is_transporting(character)) {
        merchantSafetyCheckpoint(owner);
        await merchantTownCast(owner);
    }
}

function merchantDestinationKey(destination) {
    if (typeof destination === "string") return destination;
    if (!destination) return "missing";
    return [destination.map || "", destination.x, destination.y, destination.to || destination.id || destination.name || ""].join(":");
}

function merchantDestinationValid(destination) {
    if (destination === "town" || destination === "bank") return true;
    if (!destination || typeof destination !== "object") return false;
    if (destination.to === "town" || destination.to === "bank") return true;
    return typeof destination.map === "string" && Number.isFinite(Number(destination.x)) &&
        Number.isFinite(Number(destination.y));
}

function merchantMovementBlocked(destination) {
    var retry = merchantMovementRetries[merchantDestinationKey(destination)];
    return !!retry && now() < retry.retryAt;
}

function merchantRecordMovementFailure(destination) {
    var key = merchantDestinationKey(destination);
    merchantMovementRetries[key] = { retryAt: now() + 30000 };
}

function merchantClearMovementFailure(destination) {
    delete merchantMovementRetries[merchantDestinationKey(destination)];
}

function merchantDestinationText(destination) {
    if (typeof destination === "string") return destination;
    if (!destination) return "the next stop";
    var label = destination.name || destination.id || destination.map || character.map;
    if (Number.isFinite(destination.x) && Number.isFinite(destination.y)) {
        label += " (" + Math.round(destination.x) + ", " + Math.round(destination.y) + ")";
    }
    return label;
}

function merchantStandPurchaseDestination() {
    var t = now();
    if (merchantStandDestinationCache && t - merchantStandDestinationCacheAt < 30000) {
        return Object.assign({}, merchantStandDestinationCache);
    }
    var configured = MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.spot;
    var npc = null;
    try { npc = typeof find_npc === "function" ? find_npc("standmerchant") : null; } catch (_) { npc = null; }
    var candidate = npc && Number.isFinite(Number(npc.x)) && Number.isFinite(Number(npc.y)) ?
        Object.assign({ map: "main" }, npc) : configured;
    if (!merchantDestinationValid(candidate)) throw new Error("standmerchant destination unavailable");
    merchantStandDestinationCache = { map: candidate.map || "main", x: Number(candidate.x), y: Number(candidate.y) };
    merchantStandDestinationCacheAt = t;
    return Object.assign({}, merchantStandDestinationCache);
}

var merchantSmartRouteCache = {};

/** Compact wall signature for the current map so cached routes drop whenever scenery or walls change. */
function merchantMapGeoVersion(mapName) {
    var geo = typeof G !== "undefined" && G && G.geometry && G.geometry[mapName];
    if (!geo) return "0";
    return (geo.version || 0) + ":" + (geo.x_lines && geo.x_lines.length || 0) + ":" + (geo.y_lines && geo.y_lines.length || 0);
}

/** Checks whether a two-door shortcut on this map could beat a straight same-map walk. */
function merchantSameMapDoorShortcutPossible(destination) {
    if (!destination || destination.map !== character.map || character.map === "jail" ||
        /^zone_/.test(String(character.map || "")) || character.targets > 5) return false;
    var cx = Number(character.real_x ?? character.x), cy = Number(character.real_y ?? character.y);
    var walkDist = Math.hypot(Number(destination.x) - cx, Number(destination.y) - cy);
    var speed = Number(character.speed) > 0 ? Number(character.speed) : 70;
    if (!Number.isFinite(walkDist) || walkDist <= Math.max(250, speed * 1.7)) return false;
    var map = typeof G !== "undefined" && G && G.maps && G.maps[character.map];
    if (!map || !Array.isArray(map.doors) || !map.doors.length) return false;
    var budget = walkDist - speed * 1.624;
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

/** Revalidates cached courier routes against live walls, instance and recipient reach; trims valid prefix and repairs tail or rejects. */
function merchantReuseSmartRoute(key, destination, options) {
    var cached = key && merchantSmartRouteCache[key];
    if (!cached || !destination || character.map !== cached.map ||
        destination.map !== cached.map || !Array.isArray(cached.plot) ||
        !cached.plot.length || typeof can_move_to !== "function") return false;
    if (cached.in !== undefined && (character.in || "") !== cached.in) return false;
    if (cached.geoVer && cached.geoVer !== merchantMapGeoVersion(cached.map)) return false;
    var recipient = options && options.recipient;
    if (recipient && cached.recipient && cached.recipient !== recipient) return false;
    var recipientPoint = options && typeof options.recipientPoint === "function" ? options.recipientPoint() : (options && options.recipientPoint);
    if (recipient && options && ("recipientPoint" in options)) {
        if (!recipientPoint || recipientPoint.map !== cached.map ||
            (recipientPoint.in && character.in && recipientPoint.in !== character.in)) return false;
    }
    var serviceRange = Number(options && options.serviceRange) || Number(cached.serviceRange) || 0;
    var cx = Number(character.real_x ?? character.x), cy = Number(character.real_y ?? character.y);
    var validPrefix = [];
    var prevX = cx, prevY = cy;
    for (var i = 0; i < cached.plot.length; i++) {
        var pt = cached.plot[i];
        if (!pt || pt.map !== cached.map || pt.town || pt.transport || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) break;
        var ok = false;
        try {
            ok = i === 0 ? !!can_move_to(pt.x, pt.y) :
                (typeof can_move === "function" ? !!can_move({ map: cached.map, x: prevX, y: prevY, going_x: pt.x, going_y: pt.y, base: character.base }) : true);
        } catch (_) { ok = false; }
        if (!ok) break;
        validPrefix.push({ map: pt.map, x: pt.x, y: pt.y });
        prevX = pt.x;
        prevY = pt.y;
    }
    if (!validPrefix.length) return false;
    var tail = validPrefix[validPrefix.length - 1];
    var destX = Number(destination.x), destY = Number(destination.y);
    var tailCoversGoal = recipientPoint && serviceRange > 0
        ? Math.hypot(tail.x - recipientPoint.x, tail.y - recipientPoint.y) <= Math.max(25, serviceRange - 10)
        : Math.hypot(tail.x - destX, tail.y - destY) <= 20;
    var finalPlot = validPrefix;
    if (!tailCoversGoal) {
        if (recipientPoint && serviceRange > 0 && Math.hypot(destX - recipientPoint.x, destY - recipientPoint.y) > serviceRange) return false;
        var canRepairTail = false;
        try {
            canRepairTail = typeof can_move === "function" &&
                !!can_move({ map: cached.map, x: tail.x, y: tail.y, going_x: destX, going_y: destY, base: character.base });
        } catch (_) { canRepairTail = false; }
        if (!canRepairTail) return false;
        finalPlot = validPrefix.concat([{ map: cached.map, x: destX, y: destY }]);
    } else if (validPrefix.length < cached.plot.length) {
        return false;
    }
    smart.plot = finalPlot;
    smart.try_exact_spot = false;
    smart.searching = true;
    smart.found = true;
    merchantActivity("courier", "Reusing the known town-to-trio path for this pickup load.", "info");
    return true;
}

function merchantWatchSmartRoute(key, destination, options) {
    if (!key || !destination || destination.map !== character.map) return null;
    var intervalId = null;
    var stopWatching = function () {
        if (intervalId) {
            if (typeof merchantClearInterval === "function") merchantClearInterval(intervalId);
            else clearInterval(intervalId);
        }
        intervalId = null;
    };
    var watch = function () {
        if (!smart.moving || smart.map !== destination.map ||
            smart.x !== destination.x || smart.y !== destination.y) {
            stopWatching();
            return;
        }
        if (smart.found && Array.isArray(smart.plot) && smart.plot.length > 1) {
            var plot = smart.plot;
            if (plot.every(function (point) {
                return point && point.map === destination.map &&
                    Number.isFinite(point.x) && Number.isFinite(point.y) &&
                    !point.town && !point.transport;
            })) {
                merchantSmartRouteCache[key] = {
                    map: destination.map,
                    in: character.in || "",
                    x: Number(destination.x),
                    y: Number(destination.y),
                    recipient: options && options.recipient || null,
                    serviceRange: Number(options && options.serviceRange) || 0,
                    geoVer: merchantMapGeoVersion(destination.map),
                    plot: plot.map(function (point) { return { map: point.map, x: point.x, y: point.y }; })
                };
            }
            stopWatching();
            return;
        }
    };
    intervalId = merchantInterval(watch, 25);
    return stopWatching;
}

/** Lets the planner cast Town inside a route where that is faster, honoring explicit useTown:false and patrol or threat rules. */
function merchantAllowRouteTown(options) {
    var townDisabled = !!(options && (options.useTown === false || options.townShortcut === false));
    smart.use_town = !townDisabled && !(options && options.mluckPatrolSeen) && !character.rip && !threatNearby() &&
        !(typeof is_on_cooldown === "function" && is_on_cooldown("use_town"));
}

async function merchantGo(destination, options) {
    if (!merchantDestinationValid(destination)) {
        merchantRecordMovementFailure(destination);
        throw new Error("Invalid or unavailable movement destination: " + merchantDestinationText(destination));
    }
    if (merchantMovementBlocked(destination)) throw new Error("Movement temporarily backed off: " + merchantDestinationText(destination));
    merchantCheckpoint();
    await closeStand();
    if (typeof movementBroomEquipNeeded === "function" && movementBroomEquipNeeded()) await wearMovementBroom();
    var previousStep = mrt.currentStep;
    var previousPhase = mrt.phase;
    mrt.phase = "Traveling";
    setMerchantStep("Traveling to " + merchantDestinationText(destination));
    try {
        var townDestination = destination === "town" || destination === "bank" ||
            (destination && typeof destination === "object" &&
             (destination.to === "town" || destination.to === "bank"));
        var townDisabled = !!(options && (options.useTown === false || options.townShortcut === false));
        var plannedTrip = typeof __caracalALPathfind === "function";
        if (!plannedTrip && !townDisabled && townDestination && options && options.useTown === true) {
            var townResult = await merchantGoTown(destination);
            merchantClearMovementFailure(destination);
            return townResult;
        }
        if (!plannedTrip && !townDisabled && townDestination &&
            character.map !== "main" && !/^bank/.test(String(character.map)) &&
            merchantTownShortcutMap(destination) !== character.map) {
            var shortcutMap = merchantTownShortcutMap(destination) === "bank" ? "main" : merchantTownShortcutMap(destination);
            merchantActivity("system", "Using Town instead of walking the whole way to " +
                merchantDestinationText(destination) + " from " + character.map + ".", "info");
            await merchantTownShortcut(shortcutMap, "Using Town on the " + shortcutMap + " map", merchantDestinationText(destination));
        }

        merchantCheckpoint();
        if (!plannedTrip && !townDisabled && (!options || (!options.mluckPatrolSeen && (!options.arrivalCheck || options.stopInReach)))) await merchantTownFirst(destination);
        merchantCheckpoint();

        var patrolSeen = (options && options.mluckPatrolSeen) || {};
        await castMluckOnPatrolTargets(patrolSeen);
        var directRoute = destination && typeof destination === "object" &&
            destination.map === character.map && Number.isFinite(Number(destination.x)) &&
            Number.isFinite(Number(destination.y)) && typeof can_move_to === "function" &&
            typeof move === "function" &&
            can_move_to(Number(destination.x), Number(destination.y));
        if (plannedTrip && directRoute && !(options && options.mluckPatrolSeen)) {
            if (!townDisabled) {
                var map = G.maps[character.map];
                var spawn = map && !map.event && !map.generated && map.spawns && map.spawns[0];
                if (spawn && Math.hypot(destination.x - character.x, destination.y - character.y) -
                    Math.hypot(destination.x - spawn[0], destination.y - spawn[1]) > (character.speed || 70) * 3.2) directRoute = false;
            }
            if (directRoute && merchantSameMapDoorShortcutPossible(destination)) directRoute = false;
        }
        if (!directRoute) merchantAllowRouteTown(options);
        var movePromise = Promise.resolve(directRoute ?
            move(Number(destination.x), Number(destination.y)) : smart_move(destination));
        var moveEnded = false, moveSettled = movePromise.then(function () { moveEnded = true; }, function () { moveEnded = true; });
        var routeCacheKey = options && options.cacheSmartRoute;
        var reusedSmartRoute = !directRoute && merchantReuseSmartRoute(routeCacheKey, destination, options);
        var stopRouteWatch = directRoute || reusedSmartRoute ? null : merchantWatchSmartRoute(routeCacheKey, destination, options);
        var movementTimeoutMs = Math.max(10000,
            Number(options && options.timeoutMs) || Number(MERCHANT_CONFIG.movementTimeoutMs) || 120000);
        var movementDeadline = now() + movementTimeoutMs;
        var searchingSince = 0;
        var arrivalTimerId = null;
        var arrivalPromise = null;
        if (options && typeof options.arrivalCheck === "function") {
            arrivalPromise = new Promise(function (resolve) {
                var checkArrival = function () {
                    var arrival = null;
                    try { arrival = options.arrivalCheck(); } catch (_) { arrival = null; }
                    if (arrival) {
                        try {
                            if (character.c && character.c.town) Promise.resolve(stop("town")).catch(function () { });
                            if (smart.moving) stop("smart");
                            else if (options.stopInReach && is_moving(character) && !is_transporting(character)) stop("move");
                        } catch (_) { }
                        resolve(arrival);
                        return;
                    }
                    arrivalTimerId = merchantTimeout(checkArrival, 250);
                };
                checkArrival();
            });
        }
        if (patrolSeen) {
            while (!moveEnded && (directRoute ? is_moving(character) : smart.moving)) {
                if (now() >= movementDeadline) {
                    try { await stop(directRoute ? "move" : "smart"); } catch (_) { }
                    throw new Error("Merchant movement timed out: " + merchantDestinationText(destination));
                }
                searchingSince = directRoute || smart.found ? 0 : searchingSince || now();
                if (searchingSince && now() - searchingSince >= 20000) {
                    try { await stop("smart"); } catch (_) { }
                    throw new Error("Merchant path search timed out: " + merchantDestinationText(destination));
                }
                merchantCheckpoint();
                var movementCastCount = await castMluckOnPatrolTargets(patrolSeen);
                if (movementCastCount) {
                    merchantActivity("mluck", "Patrol cast Merchant's Luck on " + movementCastCount +
                        " nearby player" + (movementCastCount === 1 ? "" : "s") +
                        " while traveling to " + merchantDestinationText(destination) + ".", "success");
                }
                await Promise.race([sleep(250), moveSettled]);
            }
        }
        var timeoutId;
        var timeoutPromise = new Promise(function (_, reject) {
            timeoutId = merchantTimeout(function () {
                try {
                    if (smart.moving) stop("smart");
                    else if (is_moving(character) && !is_transporting(character)) stop("move");
                } catch (_) { }
                reject(new Error("Merchant movement timed out: " + merchantDestinationText(destination)));
            }, Math.max(0, movementDeadline - now()));
            if (timeoutId === null) reject(typeof alLifecycleAbortError === "function" ? alLifecycleAbortError() : new Error("Merchant script stopped"));
        });
        var result;
        try {
            var movementRaces = [movePromise, timeoutPromise];
            if (arrivalPromise) movementRaces.push(arrivalPromise);
            if (typeof alLifecycleStopWatch === "function") {
                var stopWatch = alLifecycleStopWatch(function () { if (smart.moving) stop("smart"); });
                movementRaces.push(stopWatch.promise);
            }
            result = await Promise.race(movementRaces);
        } finally {
            if (stopWatch) stopWatch.off();
            if (timeoutId) {
                if (typeof merchantClearTimeout === "function") merchantClearTimeout(timeoutId);
                else clearTimeout(timeoutId);
            }
            if (arrivalTimerId) {
                if (typeof merchantClearTimeout === "function") merchantClearTimeout(arrivalTimerId);
                else clearTimeout(arrivalTimerId);
            }
            if (stopRouteWatch) stopRouteWatch();
        }
        merchantCheckpoint();
        if (result && result.failed) throw result;
        merchantClearMovementFailure(destination);
        return result;
    } catch (error) {
        var arrivedAfterStop = null;
        if (error && error.reason === "interrupted" && !mrt.cancelRequested && !character.rip &&
            !(typeof alIsStopped === "function" && alIsStopped()) &&
            options && typeof options.arrivalCheck === "function") {
            try { arrivedAfterStop = options.arrivalCheck(); } catch (_) { arrivedAfterStop = null; }
        }
        if (arrivedAfterStop) {
            merchantClearMovementFailure(destination);
            return arrivedAfterStop;
        }
        if (!(error && (error.merchantInterrupted || error.alStopped)) && !(typeof alIsStopped === "function" && alIsStopped())) merchantRecordMovementFailure(destination);
        throw error;
    } finally {
        mrt.phase = previousPhase;
        setMerchantStep(previousStep);
    }
}

/**
 * Uses an NPC: walks towards it with merchantGo, and only until it is in reach, when the merchant is not already within the server's interaction range of it
 * (alNpcReady in Shared.1). destination is find_npc(npcId); npcId picks the range for that NPC.
 */
async function merchantGoNpc(destination, npcId, options) {
    if (merchantDestinationValid(destination) && typeof alNpcReady === "function") {
        merchantCheckpoint();
        await closeStand();
        if (await alNpcReady(destination, npcId)) {
            merchantCheckpoint();
            merchantClearMovementFailure(destination);
            return { success: true, inRange: true };
        }
    }
    if (typeof alNpcInRange !== "function") return merchantGo(destination, options);
    var goal = destination && typeof destination === "object" && !destination.to ? Object.assign({}, destination, { within: alNpcInteractRange(npcId) - AL_NPC_RANGE_MARGIN - 2 }) : destination;
    var result = await merchantGo(goal, Object.assign({ stopInReach: true, arrivalCheck: function () {
        return alNpcInRange(destination, npcId) && { success: true, inRange: true };
    } }, options));
    await alNpcReady(destination, npcId);
    return result;
}

async function waitForMerchantTownSkill() {
    var deadline = now() + 15000;
    while (!skillOk("use_town") && now() < deadline) {
        merchantCheckpoint();
        var nextTown = parent.next_skill && parent.next_skill.use_town;
        var waitMs = nextTown ? Math.max(50, Number(nextTown) - now() + 25) : 250;
        setMerchantStep("Waiting for Town before walking to town");
        await sleep(Math.min(1000, waitMs));
    }
    if (!skillOk("use_town")) {
        throw new Error("Town skill unavailable; refusing to walk to town");
    }
}

async function merchantCastTown(description) {
    var attempts = 0;
    while (attempts < 2) {
        attempts++;
        try {
            await waitForMerchantTownSkill();
            merchantCheckpoint();
            setMerchantStep(description || "Using Town");
            var result = await merchantTownCast();
            if (result && (result.failed || result.success === false)) throw result;
            await sleep(250);
            return result;
        } catch (error) {
            if (error && error.merchantInterrupted) throw error;
            if (attempts >= 2) throw error;
            merchantActivity("system", "Town cast did not complete; retrying once after potion/skill activity settles.", "warning");
            await sleep(250);
        }
    }
}

/**
 * Cross-map travel that lets the Town skill finish the job.
 * Town always teleports to the CURRENT map's first spawn, so from a far map it cannot take the
 * merchant home by itself. The cheap route is: walk only until the destination map is reached,
 * stop right there, and use Town for the long walk across that map (door -> spawn).
 */
function merchantTownShortcutMap(destination) {
    if (destination === "town") return "main";
    if (destination === "bank") return "bank";
    if (destination && typeof destination === "object") {
        if (destination.to === "town") return "main";
        if (destination.to === "bank") return "bank";
    }
    return null;
}

/** Where a destination lies on the main map, or null. */
function merchantMainPoint(destination) {
    if (destination === "town" || (destination && destination.to === "town")) return { x: 0, y: 0 };
    if (destination === "bank" || (destination && destination.to === "bank")) return { x: 168, y: -134 };
    if (!destination || typeof destination !== "object" || destination.map !== "main") return null;
    var x = Number(destination.x), y = Number(destination.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x: x, y: y } : null;
}

var MERCHANT_TOWN_SAVES = 600;

/**
 * Before any walk that ends on the main map: Town first when that is shorter (back from fishing, the mine or a courier delivery).
 * From another map he walks out to main, then uses Town there. When Town fails he just walks.
 */
async function merchantTownFirst(destination) {
    var target = merchantMainPoint(destination);
    if (!target || /^bank/.test(String(character.map))) return false;
    var spawn = G.maps && G.maps.main && G.maps.main.spawns && G.maps.main.spawns[0] || [0, 0];
    var fromTown = Math.hypot(target.x - spawn[0], target.y - spawn[1]);
    try {
        if (character.map !== "main") {
            if (fromTown > 800) return false;
            setMerchantStep("Walking out to the main map, then Town");
            await merchantWalkUntilMap("main", merchantDestinationText(destination));
        }
        if (character.map !== "main" ||
            Math.hypot(target.x - character.x, target.y - character.y) - fromTown <=
                (character.speed > 0 ? character.speed * 3.2 : MERCHANT_TOWN_SAVES)) return false;
        var result = await merchantCastTown("Using Town instead of walking back");
        if (result && (result.failed || result.success === false)) throw result;
        return true;
    } catch (error) {
        if (error && (error.merchantInterrupted || error.alStopped || (typeof alIsStopped === "function" && alIsStopped()))) throw error;
        merchantActivity("system", "Town could not be used (" + ((error && (error.message || error.reason)) || String(error)) + "); walking instead.", "warning");
        return false;
    }
}

async function merchantWalkUntilMap(mapName, label) {
    if (character.map === mapName) return false;
    var timeoutMs = Math.max(10000, Number(MERCHANT_CONFIG.movementTimeoutMs) || 120000);
    var deadline = now() + timeoutMs;
    var settled = false;
    var moveError = null;
    var arrived = false;
    merchantAllowRouteTown();
    var movePromise = Promise.resolve(smart_move({ map: mapName }));
    movePromise.then(function () { settled = true; }, function (error) { settled = true; moveError = error; });
    var haltWalk = async function () {
        try {
            var halted = stop();
            if (halted && typeof halted.catch === "function") halted.catch(function () { });
        } catch (_) { }
        await sleep(50);
    };
    while (!settled) {
        try {
            merchantCheckpoint();
        } catch (interrupted) {
            await haltWalk();
            throw interrupted;
        }
        var transporting = false;
        try { transporting = typeof is_transporting === "function" && !!is_transporting(character); } catch (_) { }
        if (character.map === mapName && !transporting) {
            arrived = true;
            await haltWalk();
            break;
        }
        if (now() >= deadline) {
            await haltWalk();
            throw new Error("Merchant movement timed out: " + (label || mapName));
        }
        await sleep(100);
    }
    if (arrived) {
        var settleDeadline = now() + 1500;
        while (character.moving && now() < settleDeadline) await sleep(50);
        return true;
    }
    if (character.map === mapName) return true;
    if (moveError) throw moveError;
    return false;
}

async function merchantTownShortcut(mapName, townMessage, label) {
    var outcome = { arrived: character.map === mapName, townCast: false, error: null };
    try {
        if (!outcome.arrived) {
            setMerchantStep("Walking only as far as " + mapName + ", then Town");
            outcome.arrived = await merchantWalkUntilMap(mapName, label);
        }
        if (outcome.arrived && character.map === mapName) {
            var result = await merchantCastTown(townMessage || "Using Town on " + mapName);
            if (result && (result.failed || result.success === false)) throw result;
            outcome.townCast = true;
        }
    } catch (error) {
        if (error && (error.merchantInterrupted || (typeof alIsStopped === "function" && alIsStopped()))) throw error;
        outcome.error = error;
        var reason = (error && (error.message || error.reason)) || String(error);
        merchantActivity("system", "Town shortcut failed (" + reason + ").", "warning");
    }
    return outcome;
}

/** In the middle of town already: Town would only spend 3 seconds to land on the same spot. The vendors reach much further than this. */
function merchantAtTownSpawn() {
    var spawn = G.maps && G.maps.main && G.maps.main.spawns && G.maps.main.spawns[0] || [0, 0];
    return character.map === "main" && Math.hypot(character.x - spawn[0], character.y - spawn[1]) <= 100;
}

async function merchantGoTown(destination) {
    var startedOffMain = character.map !== "main";
    if (!merchantAtTownSpawn()) {
        await merchantCastTown(startedOffMain ?
            "Using Town before walking to the main map" : "Using Town");
    }

    if (startedOffMain) {
        if (character.map !== "main") {
            merchantCheckpoint();
            setMerchantStep("Walking to the main map");
            var mainResult = await smart_move({ map: "main" });
            if (mainResult && (mainResult.failed || mainResult.success === false)) throw mainResult;
        }
        if (!merchantAtTownSpawn()) await merchantCastTown("Using Town on the main map");
    }

    if (destination === "bank" || (destination && destination.to === "bank")) {
        merchantCheckpoint();
        var bankResult = await smart_move(destination);
        if (bankResult && (bankResult.failed || bankResult.success === false)) throw bankResult;
        return bankResult;
    }
    return { success: true };
}

async function closeStand() {
    if (character.stand) await close_stand();
}

var merchantTownCastOwner = null;

async function merchantTownCast(owner) {
    owner = owner || merchantSafetyOwner();
    merchantSafetyCheckpoint(owner);
    var token = {};
    merchantTownCastOwner = token;
    merchantTownCastBusy = true;
    try {

        var deadline = now() + 1500;
        while (merchantPotionCastBusy && now() < deadline) {
            await sleep(25);
            merchantSafetyCheckpoint(owner);
        }
        merchantSafetyCheckpoint(owner);
        if (merchantTownCastOwner !== token) throw new Error("Merchant Town cast superseded");
        var result = await town();
        merchantSafetyCheckpoint(owner);
        return result;
    } finally {
        if (owner.runtime === mrt && merchantTownCastOwner === token) {
            merchantTownCastBusy = false;
            merchantTownCastOwner = null;
        }
    }
}

async function returnFromCourierWithTown() {
    var idle = MERCHANT_CONFIG.idle;
    var tripId = mrt.courierTripId;
    if (!idle || !idle.townAfterCourier || !tripId ||
        mrt.courierTownCastTripId === tripId || character.rip) return false;

    if (character.map === idle.map && distance(character, idle) <= 50) {
        mrt.courierTownCastTripId = tripId;
        mrt.courierTownCastUsedThisTrip = true;
        mrt.courierTownCastMap = character.map;
        merchantActivity("courier", "Courier delivery complete; already at idle town, skipping Town cast.", "info");
        return false;
    }

    mrt.courierTownCastTripId = tripId;
    merchantActivity("courier", "Courier delivery complete; Town is deferred until the idle map so it returns home.", "info");
    return false;
}

/** Home after a job. merchantGo casts Town on the way where that is faster than walking, so never for the few steps from the bank. */
async function returnToIdleAfterTask(afterCourier) {
    var idle = MERCHANT_CONFIG.idle;

    afterCourier = !!afterCourier && !!(idle && idle.townAfterCourier);
    if (!idle || (!idle.returnAfterTasks && !afterCourier) || character.rip ||
        mrt.cancelRequested || mrt.escapePromise) return;

    await closeStand();

    if (character.map !== idle.map || distance(character, idle) > 50) {
        mrt.phase = "Returning to idle";
        setMerchantStep("Returning to the waiting spot");
        merchantActivity("system", "Returning to the idle waiting point after task completion.", "info");

        await merchantGo({ map: idle.map, x: idle.x, y: idle.y });
    }
}

async function waitQueue(name, timeoutMs) {
    var deadline = now() + (timeoutMs || 30000);
    while (character.q && character.q[name] && now() < deadline) {
        merchantCheckpoint();
        await sleep(25);
    }
    if (character.q && character.q[name]) throw new Error(name + " timed out");
}

/**
 * Runs one job at a time. The log tells of it when it takes longer than a moment, and of every error.
 * options.quiet: no "started" / "completed" lines in the activity log for an action that runs very often and usually does nothing
 * (the quick Ponty check); an interruption or an error is still logged.
 */
function startAction(label, fn, options) {
    if ((typeof alIsStopped === "function" && alIsStopped()) || mrt.busy || mrt.escapePromise || mrt.cancelRequested || character.rip) return false;
    mrt.busy = true;
    mrt.phase = label;
    mrt.action = label;
    if (typeof parent !== "undefined") parent.caracalGoldJob = label;
    mrt.actionStartedAt = now();
    _dashboardDirty = true;
    setMerchantStep("Starting " + label.toLowerCase());
    var category = merchantActionCategory(label);
    var startedAt = now();
    var quiet = !!(options && options.quiet), announced = false, announcing = null;
    var finishAction = function () {
        if (announcing !== null) merchantClearTimeout(announcing);
        if (typeof parent !== "undefined") parent.caracalGoldJob = "";
        mrt.busy = false;
        mrt.phase = "Idle";
        mrt.action = "Idle";
        mrt.actionStartedAt = now();
        _dashboardDirty = true;
        try { invalidateInventoryCaches(); } catch (_) { }
        try { setMerchantStep("Waiting for the next courier, banking, gathering, or production job"); }
        catch (_) { }
    };
    var reportActionResult = function (error) {
        try {
            if (error) {
                if (error.alStopped) return;
                if (error.merchantInterrupted) {
                    merchantActivity(category, label + (mrt.leavesWithTrio ? " broken off: the Trio changes the server." : " interrupted for survival."), mrt.leavesWithTrio ? "info" : "warning");
                } else {
                    logError(label, error, category);
                }
                return;
            }
            if (quiet && !mrt.cancelRequested) return;
            var elapsed = Math.max(0, now() - startedAt);
            if (!announced && !mrt.cancelRequested) return;
            var waitingForServerReconnect = label === "Ponty server sweep" &&
                typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive();
            merchantActivity(category, label + (mrt.cancelRequested ? " interrupted for survival." :
                (waitingForServerReconnect ? " requested a server change; the sweep will resume after reconnect." :
                    " completed in " + (elapsed / 1000).toFixed(1) + "s.")),
                mrt.cancelRequested ? "warning" : "success");
        } catch (reportError) {
            try { game_log("Merchant " + label + " finished, but its status could not be recorded: " + errMsg(reportError), "orange"); }
            catch (_) { }
        }
    };
    if (!quiet) {
        announcing = merchantTimeout(function () {
            announcing = null;
            announced = true;
            merchantActivity(category, label + " started.", "info");
        }, 300);
    }
    Promise.resolve().then(fn).then(function () {
        reportActionResult(null);
        finishAction();
    }, function (error) {
        reportActionResult(error);
        finishAction();
    });
    return true;
}

/** The way home waits until the main loop finds nothing else to do, so that he does not walk back and forth between two jobs. */
async function runFiniteTask(fn) {
    try {
        return await fn();
    } finally {
        mrt.homeDue = true;
    }
}

/** True when he starts to walk home because nothing else is to be done. */
function merchantWalksHome() {
    if (!mrt.homeDue) return false;
    mrt.homeDue = false;
    var idle = MERCHANT_CONFIG.idle;
    if (!idle || !idle.returnAfterTasks || character.map === idle.map && distance(character, idle) <= 50) return false;
    return startAction("Returning home", function () { return returnToIdleAfterTask(false); }, { quiet: true });
}
