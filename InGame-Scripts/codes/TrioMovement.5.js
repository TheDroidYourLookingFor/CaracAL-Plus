(function checkTrioMovementModules() {
    var required = [
        [75, "TrioTravel", "travelToTeamOrMonsters"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio movement parts not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull / trioModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var TRIO_POSITION_LEGACY_PREFIX = "droid_trio_position_v1_";

var TRIO_POSITION_HUNT_INTERVAL_MS = 15000;

var TRIO_POSITION_MOVE_INTERVAL_MS = 2000;

var TRIO_POSITION_LARGE_MOVE_DISTANCE = 120;

var trioPositionLastSnapshot = null;

var trioPositionLastStoredAt = 0;

var trioDeathRecordedForCurrentRip = false;

var TRIO_WARRIOR_TARGET_PUBLISH_MS = 750;

var trioWarriorTargetPublishedAt = 0;

var TRIO_WARRIOR_DESTINATION_PUBLISH_MS = 1000;

var trioWarriorDestinationPublishedAt = 0;

var trioLeaderHandoffSignature = null;

var trioLeaderHandoffResetAt = 0;

var trioLeaderHandoffLogAt = 0;

var trioLeaderHandoffProgressAt = 0;

var trioLeaderHandoffPosition = null;

var TRIO_PATH_SEARCH_MAX_MS = 300000;

var trioLeaderHandoffSearchAt = 0;

var trioLeaderHandoffSearchLogged = false;

var trioLeaderHandoffLastValidAt = 0;

function trioLeaderMovementHandoff(leader) {
    if (trioLeads) return false;

    var timestamp = now();
    var leaderX = leader && Number(leader.x);
    var leaderY = leader && Number(leader.y);
    var leaderMap = leader && leader.map;
    var leaderInstance = leader && (leader.instance !== undefined ? leader.instance : leader.in);
    var validPosition = !!leaderMap && isFinite(leaderX) && isFinite(leaderY);
    if (!validPosition) {
        if ((travelPromise || (typeof smart !== "undefined" && smart.moving)) &&
            trioLeaderHandoffLastValidAt && timestamp - trioLeaderHandoffLastValidAt <= 10000) {
            set_message("Waiting for Warrior position");
            return true;
        }
        if (typeof holdTrioPosition === "function") holdTrioPosition();
        else if (typeof cancelSmartTravel === "function") cancelSmartTravel();
        if (typeof clearFollowerCombatTarget === "function") clearFollowerCombatTarget();
        travelRetryCount = 0;
        travelRetryBlockedDestination = null;
        trioLeaderHandoffSignature = null;
        trioLeaderHandoffResetAt = 0;
        trioLeaderHandoffProgressAt = 0;
        trioLeaderHandoffPosition = null;
        trioLeaderHandoffSearchAt = 0;
        trioLeaderHandoffSearchLogged = false;
        trioLeaderHandoffLastValidAt = 0;
        set_message("Waiting for Warrior position");
        if (timestamp - trioLeaderHandoffLogAt >= 15000) {
            trioLeaderHandoffLogAt = timestamp;
            trioActivity("movement", "Warrior position is incomplete; follower movement is paused.", "warning");
        }
        return true;
    }

    trioLeaderHandoffLastValidAt = timestamp;

    var signature = leaderMap + "|" + String(leaderInstance);
    var mapChanged = trioLeaderHandoffSignature !== null &&
        trioLeaderHandoffSignature !== signature;
    trioLeaderHandoffSignature = signature;
    var goal = leader.destination;
    var onCourse = !!(travelPromise && goal && (lastTravelDestination === goal.map + "|" + Number(goal.x) + "|" + Number(goal.y) ||
        (smart.moving && smart.map === goal.map && goal.map !== character.map)));
    if (mapChanged && !onCourse && !is_transporting(character) && !(character.c && character.c.town)) {
        lastTravelDestination = null;
        if (typeof holdTrioPosition === "function") holdTrioPosition();
        else if (typeof cancelSmartTravel === "function") cancelSmartTravel();
        travelRetryCount = 0;
        travelRetryBlockedDestination = null;
        trioLeaderHandoffResetAt = 0;
        if (typeof trioFollowerMoveTargetChanged === "function") trioFollowerMoveTargetChanged(null);
        trioLeaderHandoffProgressAt = timestamp;
        trioLeaderHandoffPosition = null;
        trioLeaderHandoffSearchAt = 0;
        trioLeaderHandoffSearchLogged = false;
    }

    var retryWindow = Math.max(5000, Number(CONFIG.travelRetryMs) || 0);
    var routeActive = !!travelPromise || (typeof smart !== "undefined" && smart.moving);
    if (!routeActive || is_transporting(character)) {
        trioLeaderHandoffProgressAt = timestamp;
        trioLeaderHandoffPosition = null;
        trioLeaderHandoffSearchAt = 0;
        trioLeaderHandoffSearchLogged = false;
    } else {
        var smartPathSearching = typeof smart !== "undefined" && smart && smart.moving &&
            !smart.found;
        if (smartPathSearching) {
            if (!trioLeaderHandoffSearchAt) trioLeaderHandoffSearchAt = timestamp;
            var searchDuration = timestamp - trioLeaderHandoffSearchAt;
            if (smart.map === character.map && searchDuration >= retryWindow * 2 && !trioLeaderHandoffSearchLogged) {
                trioLeaderHandoffSearchLogged = true;
                trioActivity("movement", "Smart path search to " + smart.map + " (" +
                    Math.round(Number(smart.x) || 0) + ", " + Math.round(Number(smart.y) || 0) +
                    ") is still active after " + Math.round(searchDuration / 1000) +
                    "s; keeping it alive instead of restarting it.", "info");
            }
        } else if (trioLeaderHandoffSearchAt) {
            trioLeaderHandoffSearchAt = 0;
            trioLeaderHandoffSearchLogged = false;
            trioLeaderHandoffProgressAt = timestamp;
            trioLeaderHandoffPosition = null;
        }

        var followerX = Number(character.x);
        var followerY = Number(character.y);
        var followerMap = character.map;
        var moved = !trioLeaderHandoffPosition ||
            trioLeaderHandoffPosition.map !== followerMap ||
            !isFinite(followerX) || !isFinite(followerY) ||
            Math.sqrt(Math.pow(followerX - trioLeaderHandoffPosition.x, 2) +
                Math.pow(followerY - trioLeaderHandoffPosition.y, 2)) >= 20;
        if (moved || !trioLeaderHandoffProgressAt || (typeof smart !== "undefined" && smart.moving && timestamp - smart.flags?.trioDoorHoldAt < 1000)) {
            trioLeaderHandoffProgressAt = timestamp;
            trioLeaderHandoffPosition = { map: followerMap, x: followerX, y: followerY };
        }
    }

    var routeIdle = travelPromise && !(typeof smart !== "undefined" && smart.moving) &&
        !is_moving(character) && !is_transporting(character);
    var smartPathStillSearching = typeof smart !== "undefined" && smart && smart.moving &&
        !smart.found;
    var searchLimit = smartPathStillSearching && smart.map && smart.map !== character.map && !trioCaveUnderway() ? retryWindow * 2 : TRIO_PATH_SEARCH_MAX_MS;
    if (smartPathStillSearching && searchLimit === retryWindow * 2 && smart.searching &&
        smart.flags && typeof start === "number" && typeof queue !== "undefined" && Array.isArray(queue)) {
        var flags = smart.flags;
        if (start > (flags.trioCursor || 0) && start < queue.length) flags.trioAdvancedAt = timestamp;
        flags.trioCursor = start;
        if (timestamp - flags.trioAdvancedAt < retryWindow) searchLimit += retryWindow * 2;
    }
    var pathSearchExpired = smartPathStillSearching && trioLeaderHandoffSearchAt > 0 &&
        timestamp - trioLeaderHandoffSearchAt >= searchLimit && timestamp - trioLeaderHandoffProgressAt >= retryWindow * 2;
    var routeBlocked = routeActive && !is_transporting(character) &&
        (pathSearchExpired || (!smartPathStillSearching && trioLeaderHandoffProgressAt > 0 &&
            timestamp - trioLeaderHandoffProgressAt >= retryWindow * 2));
    if ((routeIdle || routeBlocked) && lastTravelAt > 0 &&
        timestamp - lastTravelAt >= retryWindow * 2 &&
        timestamp - trioLeaderHandoffResetAt >= retryWindow * 2) {
        trioLeaderHandoffResetAt = timestamp;
        if (typeof holdTrioPosition === "function") holdTrioPosition();
        else if (typeof cancelSmartTravel === "function") cancelSmartTravel();
        travelRetryCount = 0;
        travelRetryBlockedDestination = null;
        trioLeaderHandoffProgressAt = timestamp;
        trioLeaderHandoffPosition = null;
        trioLeaderHandoffSearchAt = 0;
        trioLeaderHandoffSearchLogged = false;
        if (timestamp - trioLeaderHandoffLogAt >= 15000) {
            trioLeaderHandoffLogAt = timestamp;
            trioActivity("movement", pathSearchExpired ?
                "Smart path search to " + smart.map + " exceeded " +
                    Math.round(searchLimit / 1000) + "s; releasing it for a bounded retry." :
                "Follower made no progress after route planning; releasing the route for a bounded retry.", "warning");
        }
    }
    return false;
}

function trioPositionStorage() {
    return alStorageArea();
}

function trioPositionStorageKey(name) {
    return alStorageKey(name, "TrioMovement", "position", TRIO_POSITION_LEGACY_PREFIX + encodeURIComponent(String(name)));
}

function trioPositionIsMoving() {
    return Boolean(
        (typeof smart !== "undefined" && smart && smart.moving) ||
        (typeof travelPromise !== "undefined" && travelPromise) ||
        (typeof is_moving === "function" && is_moving(character)) ||
        (typeof is_transporting === "function" && is_transporting(character)) ||
        (character && character.c && character.c.town)
    );
}

function trioPersistPositionSnapshot(force) {
    if (!character || !character.name || !character.map) return;

    var x = parseFloat(character.x), y = parseFloat(character.y);
    if (!isFinite(x) || !isFinite(y)) return;

    var timestamp = now();
    var z = character.z;
    if (z === undefined || z === null) z = character.in;
    var snapshot = {
        name: character.name,
        x: x,
        y: y,
        z: z,
        map: character.map,
        instance: character.in,
        serverRegion: server.region,
        serverId: server.id,
        ctype: character.ctype,
        skin: character.skin,
        cx: character.cx || [],
        moving: trioPositionIsMoving(),
        updatedAt: timestamp
    };

    var flags = typeof smart !== "undefined" && smart.moving && smart.flags;
    if (flags && flags.trioTownAt && timestamp - flags.trioTownAt <= 5000 &&
        (smart.plot?.[0] === flags.trioTownStep || smart.town || character.c?.town)) {
        snapshot.townReadyAt = flags.trioTownAt;
        snapshot.townGoal = smart.map;
    }
    var previous = trioPositionLastSnapshot;
    var mapChanged = !!(previous && (
        previous.map !== snapshot.map ||
        String(previous.instance) !== String(snapshot.instance) ||
        previous.serverRegion !== snapshot.serverRegion ||
        previous.serverId !== snapshot.serverId
    ));
    var movedDistance = previous && previous.map === snapshot.map &&
        isFinite(previous.x) && isFinite(previous.y) ?
        Math.sqrt(Math.pow(snapshot.x - previous.x, 2) + Math.pow(snapshot.y - previous.y, 2)) : 0;
    var interval = snapshot.moving ? TRIO_POSITION_MOVE_INTERVAL_MS : TRIO_POSITION_HUNT_INTERVAL_MS;
    if (!force && !mapChanged && movedDistance < TRIO_POSITION_LARGE_MOVE_DISTANCE &&
        timestamp - trioPositionLastStoredAt < interval) return;

    var storage = trioPositionStorage();
    if (!storage) return;
    try {
        alStorageWrite(trioPositionStorageKey(snapshot.name), snapshot);
        trioPositionLastSnapshot = snapshot;
        trioPositionLastStoredAt = timestamp;
    } catch (_) { }
}

var trioRecoveryActionInFlight = {};
var trioRecoveryFailureCountedAt = {};

function countTrioRecoveryFailure(name) {
    var skill = name === "use_hp" || name === "use_mp" ? name : "other";
    var timestamp = now();
    if (trioRecoveryFailureCountedAt[skill] &&
        timestamp - trioRecoveryFailureCountedAt[skill] < 1000) return;
    trioRecoveryFailureCountedAt[skill] = timestamp;
    try {
        if (typeof errlog_count === "function") errlog_count("trio recovery rejected " + skill);
    } catch (_) { }
}

function useTrioRecoverySkill(name, potion) {
    if (trioRecoveryActionInFlight[name] && now() - trioRecoveryActionInFlight[name] < 2500) return false;
    trioRecoveryActionInFlight[name] = now();
    var request;
    try {
        request = use_skill(name);
    } catch (error) {
        trioRecoveryActionInFlight[name] = 0;
        countTrioRecoveryFailure(name);
        return false;
    }
    Promise.resolve(request).then(function (result) {
        if (result && (result.failed || result.success === false)) countTrioRecoveryFailure(name);
        if (potion) recordFarmingAction(name, potion, !!(result && result.success === true));
    }).catch(function () {
        countTrioRecoveryFailure(name);
    }).then(function () {
        trioRecoveryActionInFlight[name] = 0;
    });
    return true;
}

/**
 * HP and MP potions share one cooldown of two seconds. Life comes first below half, except for the Priest without mana, who keeps
 * everybody alive with it, and for a fighter who has no mana left for two swings: standing still he only gets hurt. Without a potion of
 * the one kind the other is drunk.
 */
function trioPotionChoice(hpRatio, mpRatio) {
    if (hpRatio < CONFIG.retreatBelow) return "use_hp";
    if (role === "priest" && mpRatio < 0.20) return "use_mp";
    if (hpRatio >= CONFIG.retreatBelow + 0.15 && character.mp < 2 * (character.mp_cost || 0)) return "use_mp";
    if (hpRatio < 0.50) return "use_hp";
    if (mpRatio < 0.20) return "use_mp";
    if (hpRatio < 0.85) return "use_hp";
    if (mpRatio < CONFIG.potionMpBelow) return "use_mp";
    if (hpRatio < CONFIG.potionHpBelow) return "use_hp";
    if (mpRatio < 1) return "use_mp";
    return hpRatio < 1 ? "use_hp" : null;
}

/** Milliseconds until the shared HP/MP potion cooldown expires. */
function msToNextPotion() {
    var next = parent && parent.next_skill && (parent.next_skill.use_hp || parent.next_skill.use_mp);
    var ms = next ? new Date(next).getTime() - Date.now() : 0;
    return Math.max(0, ms || 0);
}

/** Called from the fast fight loops too, so the next potion follows as soon as the last one allows it. */
function drinkPotion() {
    var t = now();
    if (character.rip ||
        (trioRecoveryActionInFlight.use_hp && t - trioRecoveryActionInFlight.use_hp < 2500) ||
        (trioRecoveryActionInFlight.use_mp && t - trioRecoveryActionInFlight.use_mp < 2500)) return false;
    if (typeof trioEmergencyTownActive === "function" && trioEmergencyTownActive()) return false;
    var hpRatio = ratio(character.hp, character.max_hp), mpRatio = ratio(character.mp, character.max_mp);
    if (hpRatio >= CONFIG.retreatBelow && typeof trioTownCasting === "function" && trioTownCasting()) return false;
    var skill = trioPotionChoice(hpRatio, mpRatio);
    if (!skill || is_on_cooldown(skill)) return false;
    var potion = potionMeasurement(skill);
    if (!potion) {
        skill = skill === "use_hp" ? "use_mp" : "use_hp";
        potion = (skill === "use_hp" ? hpRatio : mpRatio) < 1 && !is_on_cooldown(skill) && potionMeasurement(skill);
    }
    return !!potion && useTrioRecoverySkill(skill, potion);
}

function usePotions() {

    if (typeof trioTownCasting === "function" && trioTownCasting()) return drinkPotion();
    if (typeof useVitalityElixirIfNeeded === "function") useVitalityElixirIfNeeded();
    if (typeof useTrioBoosters === "function") useTrioBoosters();
    if (character.rip) return false;

    var t = now();
    if ((trioRecoveryActionInFlight.use_hp && t - trioRecoveryActionInFlight.use_hp < 2500) ||
        (trioRecoveryActionInFlight.use_mp && t - trioRecoveryActionInFlight.use_mp < 2500)) return true;
    return drinkPotion();
}

function holdTrioDeathTravel() {
    if (typeof alIsStopped === "function" && alIsStopped()) return false;
    var routeActive = Boolean(typeof smart !== "undefined" && smart && smart.moving) ||
        Boolean(typeof travelPromise !== "undefined" && travelPromise);
    var walking = typeof is_moving === "function" && is_moving(character);
    if (!routeActive && !walking) return false;
    holdTrioPosition();
    return true;
}

var trioRevivalDeferSince = 0;

function handleTrioDeath() {
    if (!character.rip) {
        trioDeathRecordedForCurrentRip = false;
        trioRevivalDeferSince = 0;
        return false;
    }

    if (!trioDeathRecordedForCurrentRip) {
        trioDeathRecordedForCurrentRip = true;
        if (typeof regroupTownPromise !== "undefined" && regroupTownPromise) {
            regroupTownPromise = null;
            regroupTownStartedAt = now();
        }
        holdTrioDeathTravel();
        sessionDeaths++;
        if (trioLeads && typeof recordTrioDeathForProtection === "function") {
            recordTrioDeathForProtection();
        }
    }
    var revival = character.c && character.c.revival;
    var reviving = !!(revival && (revival.ms == null || Number(revival.ms) > 0));
    if (reviving) {
        if (!trioRevivalDeferSince) trioRevivalDeferSince = now();
        if (now() - trioRevivalDeferSince < 10000) {
            set_message("RIP - Being revived");
            return true;
        }
    } else {
        trioRevivalDeferSince = 0;
    }
    set_message("RIP - Respawning");
    if (now() - lastRespawnAt > 4000) {
        lastRespawnAt = now();
        try {
            var respawnRequest = respawn();
            if (respawnRequest && respawnRequest.catch) {
                respawnRequest.catch(function (error) {
                    if (typeof game_log === "function") {
                        game_log("Respawn failed: " +
                            (error && (error.reason || error.message) || "unknown error"), "orange");
                    }
                });
            }
        } catch (error) {
            if (typeof game_log === "function") {
                game_log("Respawn could not start: " +
                    (error && (error.reason || error.message) || "unknown error"), "orange");
            }
        }
    }
    return true;
}

function publishMovingWarriorTarget(targetChanged, target) {
    if (!trioLeads && !(typeof trioPowerlevelCarries === "function" && trioPowerlevelCarries())) return;
    if (!targetChanged && (!target || now() - trioWarriorTargetPublishedAt <
        TRIO_WARRIOR_TARGET_PUBLISH_MS)) return;
    trioWarriorTargetPublishedAt = now();
    publishOwnState(ownState());
}

function publishWarriorTravelDestination() {
    if (!trioLeads || !coordinatedHuntDestination || scriptPaused ||
        maintenanceActive || character.rip || is_transporting(character) ||
        (character.c && character.c.town)) return;
    var timestamp = now();
    if (timestamp - trioWarriorDestinationPublishedAt <
        TRIO_WARRIOR_DESTINATION_PUBLISH_MS) return;
    trioWarriorDestinationPublishedAt = timestamp;
    publishOwnState(ownState());
}

var trioHolidayRoute = null;
var trioHolidayClaim = false;
function trioHolidayStep() {
    if (trioHolidayClaim) { set_message("Holiday Spirit"); return true; }
    if (typeof alHolidayTree !== "function" || now() < alHolidayRetryAt) return false;
    var tree = alHolidayTree();
    if (trioHolidayRoute) {
        var owned = travelPromise && travelPromise === trioHolidayRoute.attempt;
        if (owned && tree && now() < trioHolidayRoute.until) {
            set_message("Holiday tree");
            return true;
        }
        if (owned) cancelSmartTravel();
        trioHolidayRoute = null;
        if (!tree || alNpcDistance(tree) > 250) {
            alHolidayRetryAt = now() + 60000;
            return false;
        }
    }
    if (!tree || bossInterruptState || movementIsBusy() || characterIsUnderAttack() ||
        !maintenanceActivityIsClear() || character.hp < character.max_hp * 0.7) return false;
    if (alNpcDistance(tree) <= 250) {
        trioHolidayClaim = true;
        alClaimHolidaySpirit().finally(function () { trioHolidayClaim = false; });
        set_message("Holiday Spirit");
        return true;
    }
    if (!startSmartTravel(tree.destination, true)) {
        alHolidayRetryAt = now() + 60000;
        return false;
    }
    trioHolidayRoute = { attempt: travelPromise, until: now() + 90000 };
    set_message("Holiday tree");
    return true;
}

var trioCombatPlan = null;
var trioHoldActive = false;
var trioCombatRestUntil = 0;
var trioCombatWakeTimer = null;
var TRIO_COMBAT_PLAN_MAX_AGE_MS = 700;

var trioRaidWalk = null;
var trioEngagedKind = "";
var trioEngagedAt = 0;

/**
 * The Trio stacks on the melee group, not at each class's attack radius.
 * Use a real player's position rather than averaging across opposite sides of a wall.
 */
function trioRaidStack(target) {
    if (!target || target.mtype === "crabxx" || TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) === -1 || !target.target || isCurrentPartyMember(target.target) ||
        target.dead || target.visible === false || target.map && target.map !== character.map ||
        target.in != null && target.in !== character.in) return null;

    var players = trioVisibleEntities().filter(function (p) {
        return p.type === "character" && p.name && !p.npc && !p.rip && !p.dead && p.hp > 0 &&
            p.visible !== false && !isCurrentPartyMember(p) && (!p.map || p.map === character.map) &&
            (p.in == null || p.in === character.in) && Math.hypot(p.x - target.x, p.y - target.y) <= 65;
    });
    var best = target;
    var bestScore = -Infinity;
    for (var p of players) {
        var score = -Math.hypot(p.x - target.x, p.y - target.y);
        for (var q of players) {
            var gap = Math.hypot(p.x - q.x, p.y - q.y);
            if (gap <= 30) score += 100 - gap;
        }
        if (score > bestScore) { bestScore = score; best = p; }
    }
    var dx = best.x - target.x, dy = best.y - target.y;
    var scale = Math.min(1, 23 / (Math.hypot(dx, dy) || 1));
    var x = target.x + dx * scale, y = target.y + dy * scale;
    if (typeof can_move_to === "function" && !can_move_to(x, y)) return { x: target.x, y: target.y };
    return { x: x, y: y };
}

function runRoleCombat(target, supportOnly) {
    if (typeof trioGroupActive === "function" && trioGroupActive()) { trioGroupFight(target); return; }
    if (supportOnly || (typeof trioHoldActive !== "undefined" && trioHoldActive)) {
        if (role === "priest") priestCombat(null, true);
        return;
    }
    if (trioRaidStandDown(target)) return;
    if (trioLeads && role === "warrior") warriorCombat(target);
    else if (trioLeads && target) leaderCombat(target);
    else if (trioLeads && role === "rogue") rogueRoam(null);
    else if (role === "ranger") rangerCombat(target);
    else if (role === "rogue") rogueTrioCombat(target);
    else if (role === "priest") priestCombat(target, false);
    else followerCombat(target, plainStrike);
}

function msToNextAttack() {
    var next = parent && parent.next_skill && parent.next_skill.attack;
    var ms = next ? new Date(next).getTime() - Date.now() : 0;
    return Math.max(0, ms || 0, (combatRetryAt.attack || 0) - now());
}

var trioOwnCooldowns = { warrior: ["cleave", "stomp"], ranger: ["supershot", "huntersmark"], priest: ["curse"], rogue: ["mentalburst", "quickstab", "quickpunch"] };
var trioSkillRestUntil = 0;

/** A damage skill with a cooldown of its own does not wait for the next swing. Cheap eligibility checks avoid redundant role scans. */
function trioSkillWaiting(target) {
    if (now() < trioSkillRestUntil) return false;
    var list = trioOwnCooldowns[role];
    if (!list || !list.length) return false;
    var reserve = character.mp_cost || 0;
    for (var i = 0; i < list.length; i++) {
        var name = list[i];
        if ((name === "cleave" || name === "stomp") &&
            ((typeof multiTargetSkillsAllowed === "function" && !multiTargetSkillsAllowed()) ||
                (typeof warriorGearBusy !== "undefined" && warriorGearBusy) ||
                (typeof warriorGearState !== "undefined" && warriorGearState && warriorGearState.restore))) continue;
        if (name === "curse" && target && ((target.s && target.s.cursed) ||
            (typeof monsterIsImmune === "function" && monsterIsImmune(target)))) continue;
        if (name === "huntersmark" && target && ((target.s && target.s.marked) ||
            (typeof monsterIsImmune === "function" && monsterIsImmune(target)))) continue;
        if (skillReady(name, reserve)) return true;
    }
    return false;
}

var trioFallen = null;

/** After a kill a follower looks for the leader's next target at once instead of with the next round of the main loop. */
function trioNextFocus() {
    if (!trioFallen || trioCombatPlan || character.rip || scriptPaused) return false;
    if (now() - trioFallen.at > 2000) { trioFallen = null; return false; }
    var leader = freshWarriorState(), next = leader && leader.targetId && leader.targetId !== trioFallen.id ? get_entity(leader.targetId) : null;
    if (!next || next.dead || !trioWarriorHolds(next)) return false;
    trioFallen = null;
    mainLoop();
    return true;
}

/** A Priest who runs away goes on healing, herself too. */
function priestHealsOnTheRun() {
    if (role !== "priest") return;
    trioCombatPlan = { id: null, at: now(), supportOnly: true };
    priestCombat(null, true);
}

function trioCombatTick() {
    if (!trioCombatPlan) trioNextFocus();
    var plan = trioCombatPlan;
    var hold = (typeof trioHoldActive !== "undefined" && trioHoldActive) || !!(plan && plan.supportOnly);
    if (!plan && !hold && !character.rip && !scriptPaused && now() - trioFillAt < 500 && msToNextAttack() <= 0) clearBystanders(null);
    if (!plan || character.rip || scriptPaused || now() - plan.at > TRIO_COMBAT_PLAN_MAX_AGE_MS) return;
    var target = null;
    var closingLongRange = false;
    if (!hold && plan.id) {
        target = get_entity(plan.id);
        if (!target || target.dead) {
            trioCombatPlan = null;
            if (trioLeads || role === "priest" || multiTargetSkillsAllowed()) mainLoop();
            if (!trioLeads && !trioCombatPlan) trioFallen = { id: plan.id, at: now() };
            return;
        }
        if (role !== "priest" && !is_in_range(target) && !(role === "rogue" && trioLeads && multiTargetSkillsAllowed())) {
            if (role === "ranger" && typeof rangerClosingCast === "function" &&
                (is_in_range(target, "huntersmark") || is_in_range(target, "supershot"))) {
                closingLongRange = true;
            } else return;
        }
    }
    var swing = !closingLongRange && msToNextAttack() <= 0 && now() >= trioCombatRestUntil && !Object.prototype.hasOwnProperty.call(pendingCombatActions, "attack");
    var supportReady = role === "priest" && (hold && swing || (now() >= trioSkillRestUntil &&
        typeof CONFIG !== "undefined" && skillReady("partyheal", 0)));
    if (!swing && !supportReady && !(target && !hold && trioSkillWaiting(target))) return;
    var before = pendingCombatActionCount;
    if (closingLongRange) rangerClosingCast(target);
    else runRoleCombat(hold ? null : target, hold);
    trioSkillRestUntil = now() + 100;
    if (swing && pendingCombatActionCount === before) trioCombatRestUntil = now() + 100;
}

var trioEmergencyTownUntil = 0;
var trioEmergencyTownRetryAt = 0;
var trioEmergencyTownBoss = "";
var trioEmergencyTownAttempt = 0;
var trioEmergencyTownConfirmed = false;

/** True while an emergency boss Town escape is channeling or was just requested. */
function trioEmergencyTownActive() {
    if (!trioEmergencyTownUntil) return false;
    if (character.c && character.c.town) {
        trioEmergencyTownConfirmed = true;
        return true;
    }
    if (!trioEmergencyTownConfirmed && now() < trioEmergencyTownUntil) return true;
    trioEmergencyTownUntil = 0;
    return false;
}

/** True when the character is already near the current map's Town spawn point. */
function trioAtMapSpawn() {
    var mapData = typeof G !== "undefined" && G.maps && G.maps[character.map];
    var spawn = mapData && mapData.spawns && mapData.spawns[0];
    if (!spawn || spawn.length < 2) return false;
    return Math.hypot(character.x - spawn[0], character.y - spawn[1]) <= 180;
}

/** The hardest single blow of a boss after this character's armor and resistance, less what the boss pierces, which the server takes off twice. NaN when nothing is known of him. */
function trioBossBurstDamage(boss) {
    var def = typeof G !== "undefined" && G.monsters && boss && G.monsters[boss.mtype];
    var kind = boss && boss.damage_type || def && def.damage_type;
    var armor = Number(character.armor) || 0, resistance = Number(character.resistance) || 0;
    var physical = armor - 2 * (Number(boss && boss.apiercing || def && def.apiercing) || 0), magical = resistance - 2 * (Number(boss && boss.rpiercing || def && def.rpiercing) || 0);
    var through = function (defense) { return typeof defenseMultiplier === "function" ? defenseMultiplier(defense) : 1; };
    if (!def && !(boss && boss.attack >= 0)) return NaN;
    var base = Math.max(Number(boss && boss.attack) || 0, Number(def && def.attack) || 0);
    var best = base * through(kind === "pure" ? 0 : kind === "magical" ? magical : kind === "physical" ? physical : Math.min(physical, magical));
    var abilities = (def && def.abilities) || (boss && boss.abilities);
    if (abilities && typeof abilities === "object") {
        Object.keys(abilities).forEach(function (key) {
            var ability = abilities[key];
            if (ability && Number(ability.damage) > 0) best = Math.max(best, Number(ability.damage) * through(Math.min(physical, magical)));
        });
    }
    return best;
}

/** The nearest living boss that can threaten the character, with `threat` the nearest one that it is true for. */
function trioNearbyDangerousBoss(threat) {
    if (typeof trioVisibleEntities !== "function") return null;
    var entities = trioVisibleEntities();
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < entities.length; i++) {
        var m = entities[i];
        if (!m || m.type !== "monster" || m.dead || m.rip || m.hp === 0 || m.visible === false) continue;
        if (m.map && m.map !== character.map) continue;
        if (m.in != null && m.in !== character.in) continue;
        var def = typeof G !== "undefined" && G.monsters && G.monsters[m.mtype];
        var isBoss = (typeof TRIO_RAID_BOSS_TYPES !== "undefined" && TRIO_RAID_BOSS_TYPES.indexOf(m.mtype) !== -1) ||
            (typeof isTrioListedBossType === "function" && isTrioListedBossType(m.mtype)) ||
            Boolean(m.cooperative || (def && def.cooperative)) ||
            (Number(m.attack) || 0) >= 800;
        if (!isBoss) continue;
        var dist = distance(character, m);
        var threatRange = Math.max(420, (Number(m.range) || 0) + 160);
        if (dist > threatRange) continue;
        if (!m.target && m.mtype !== selectedMonster && dist > Math.max(260, (Number(m.range) || 0) + 100)) continue;
        if (dist < bestDist && (!threat || threat(m))) {
            bestDist = dist;
            best = m;
        }
    }
    return best;
}

/** Channels Town to escape a nearby boss before the character dies. */
function trioEmergencyTownEscape() {
    if (character.rip || character.cave || character.map === "jail" || is_transporting(character)) {
        trioEmergencyTownUntil = 0;
        trioEmergencyTownBoss = "";
        return false;
    }
    if (trioAtMapSpawn()) {
        trioEmergencyTownUntil = 0;
        trioEmergencyTownBoss = "";
        return false;
    }
    if (trioEmergencyTownActive()) {
        if (trioEmergencyTownConfirmed) trioCombatPlan = null;
        set_message("Emergency Town (" + (trioEmergencyTownBoss || "boss") + ")");
        return true;
    }
    if ((character.targets || 0) > 5 || now() < trioEmergencyTownRetryAt || (character.c && character.c.town)) return false;
    var hpRatio = ratio(character.hp, character.max_hp);
    var healerAway = null;
    function healerMissing() {
        if (healerAway !== null) return healerAway;
        var healer = typeof isTeammate === "function" && isTeammate(CONFIG.healer) ? trioVisiblePlayer(CONFIG.healer) : null;
        var reach = ((typeof G !== "undefined" && G.skills && G.skills.heal && G.skills.heal.range) || (healer && healer.range) || 260) + 60;
        return healerAway = role !== "priest" && (!healer || healer.rip || distance(character, healer) > reach);
    }
    var lowThreshold = role === "priest" ? 0.50 : Math.max(0.45, (CONFIG.retreatBelow || 0.22) + 0.15);
    var grouped = typeof trioGroupActive === "function" && trioGroupActive();
    var boss = trioNearbyDangerousBoss(function (enemy) {
        var burst = trioBossBurstDamage(enemy), onMe = enemy.target === character.name;
        if (character.hp > burst * 5) return false;
        if (grouped) return hpRatio <= 0.3;
        return hpRatio <= lowThreshold || (onMe && character.hp <= burst * 1.5) ||
            (hpRatio <= 0.65 && healerMissing()) || (onMe && role !== "warrior" && hpRatio <= 0.70);
    });
    if (!boss) {
        if (now() >= trioEmergencyTownUntil) {
            trioEmergencyTownUntil = 0;
            trioEmergencyTownBoss = "";
        }
        return false;
    }
    trioEmergencyTownBoss = boss.mtype;
    if (smart.moving || travelPromise) cancelSmartTravel();
    if (typeof is_moving === "function" && is_moving(character) && typeof stop === "function") stop("move");
    var attempt = ++trioEmergencyTownAttempt;
    trioEmergencyTownConfirmed = false;
    trioEmergencyTownUntil = now() + 600;
    trioEmergencyTownRetryAt = now() + 1200;
    try {
        var completion = typeof town === "function";
        var townReq = completion ? town() : use_skill("town");
        if (townReq && typeof townReq.then === "function") {
            townReq.then(function () {
                if (attempt === trioEmergencyTownAttempt && completion) trioEmergencyTownUntil = 0;
            }, function () {
                if (attempt === trioEmergencyTownAttempt) trioEmergencyTownUntil = 0;
            });
        }
    } catch (_) {
        trioEmergencyTownUntil = 0;
        return false;
    }
    trioActivity("survival", "Emergency Town: escaping " + boss.mtype + " at " + Math.round(hpRatio * 100) + "% HP.", "warning");
    set_message("Emergency Town (" + boss.mtype + ")");
    return true;
}

function trioCombatLoop() {
    trioCombatWakeTimer = null;
    try {
        var escaping = !scriptPaused && !courierTransferActive && trioEmergencyTownEscape();
        if (!escaping) {
            if (!scriptPaused && !courierTransferActive) {
                drinkPotion();
                if (role === "paladin") paladinMends();
            }
            trioCombatTick();
        }
    }
    catch (error) {
        trioCombatRestUntil = now() + 1000;
        if (typeof errlog_count === "function") errlog_count("trio combat tick failed");
        console.log("trio combat tick failed", error);
    }
    var delay = 100;
    if (trioCombatPlan) {
        var timestamp = now();
        var restLeft = trioCombatRestUntil > timestamp ? Math.min(trioCombatRestUntil - timestamp, 30) : 0;
        var waitUntil = Math.max(msToNextAttack(), restLeft);
        delay = Math.max(15, Math.min(waitUntil, 60));
    } else if (!character.rip && (character.hp < character.max_hp || character.mp < character.max_mp)) {
        delay = Math.max(15, Math.min(msToNextPotion(), 100));
    }
    scheduleTrioCombat(delay);
}

function scheduleTrioCombat(ms) {
    if (trioCombatWakeTimer === null) trioCombatWakeTimer = trioTimeout(trioCombatLoop, ms);
}

var trioResting = false;

/**
 * A member whom a dozen hits of the hunted monster would kill stays in town. The game shares the experience of a party
 * equally between the characters of one account, wherever they are, so he levels all the same and joins in once he is strong enough.
 */
function trioRestStep() {
    if (trioLeads || character.cave) { trioResting = false; return false; }
    var monster = G.monsters[selectedMonster];
    var leader = teamState[CONFIG.leader];
    if (!monster || !leader || !(leader.level - character.level >= 15)) { trioResting = false; return false; }
    var needed = (Number(monster.attack) || 0) * 12;
    trioResting = character.max_hp < needed * (trioResting ? 1.15 : 1);
    if (!trioResting) return false;
    clearFollowerCombatTarget();
    var spawn = ((G.maps.main || {}).spawns || [])[0] || [0, 0];
    var town = { map: "main", x: spawn[0], y: spawn[1] };
    if (character.map !== town.map || distance(character, town) > 200) startSmartTravel(town);
    else if (is_moving(character)) holdTrioPosition();
    set_message("Leveling in town " + character.max_hp + "/" + Math.ceil(needed * 1.15) + " HP");
    return true;
}

var trioDeparturePending = true;
var trioReconnectUntil = 0;

/** Detect a realm change before replacing the previous position, including returns from an event. */
function trioCheckReconnect() {
    if (TEAM.length < 2 || !character.map) return;
    var previous = trioPositionLastSnapshot || alStorageRead(trioPositionStorageKey(character.name), null);
    if (previous && now() - previous.updatedAt < 60000 &&
        (previous.serverRegion !== server.region || previous.serverId !== server.id)) {
        trioReconnectUntil = now() + 18000;
    }
}

/** Each running fighter publishes its position before waiting, so nobody waits for the leader to move first. */
function trioAwaitReconnect() {
    var time = now();
    if (time < trioReconnectUntil && !(typeof trioNeverWaits === "function" && trioNeverWaits())) {
        for (var name of TEAM) {
            if (name === character.name) continue;
            var state = teamState[name];
            if (state && (state.scriptPaused || state.resting || state.rip)) continue;
            var p = alStorageRead(trioPositionStorageKey(name), null);
            if (!p || time - p.updatedAt > 60000) continue;
            if (p.serverRegion !== server.region || p.serverId !== server.id || time - p.updatedAt > 20000)
                return !character.targets && !character.target && !scriptPaused;
        }
    }
    trioReconnectUntil = 0;
    return false;
}

/** Only check the coordinator during startup. Keep defending while teammates connect. */
function trioAwaitDeparture() {
    var gate = typeof alStorageRead === "function" && alStorageRead("CaracAL.Departure", null);
    if (!gate || !(gate.until > Date.now()) || !Array.isArray(gate.names) || gate.names.indexOf(character.name) < 0 ||
        (typeof trioNeverWaits === "function" && trioNeverWaits())) {
        trioDeparturePending = false;
        return false;
    }
    return !character.targets && !character.target && !scriptPaused;
}

/** Goes to town for potions between two fights when none are left and the Merchant did not come. True when he has set out. */
function trioMaintenanceStep() {
    var currentTarget = get_targeted_monster();
    if (!maintenanceNeeded() || !maintenanceActivityIsClear() || currentTarget && !currentTarget.dead || characterIsUnderAttack() || movementIsBusy() || travelPromise) return false;
    runRecurringMaintenance().catch(function (error) {
        maintenanceActive = false;
        nextMaintenanceAt = now() + CONFIG.maintenanceEveryMs;
        nextMaintenanceAttemptAt = now() + MAINTENANCE_RETRY_BACKOFF_MS;
        game_log(error.reason || error.message || "Town maintenance failed", "orange");
    });
    return true;
}

function mainLoop() {
    trioCombatPlan = null;
    trioHoldActive = false;
    var groupHunt = typeof trioGroupActive === "function" && trioGroupActive();
    if (!groupHunt && typeof trioCaveTick === "function" && trioCaveTick()) return;
    if (handleTrioDeath()) return;
    applyMerchantDashboardControl();
    if (!groupHunt && typeof applyPendingTrioDeathProtection === "function" &&
        applyPendingTrioDeathProtection()) {
        if (!character.rip && !(typeof alIsStopped === "function" && alIsStopped())) usePotions();
        return;
    }

    if (!trioLeads && !groupHunt) {
        var existingFollowerTarget = typeof get_targeted_monster === "function" ?
            get_targeted_monster() : null;
        if (existingFollowerTarget && !followerTargetMatchesWarrior(existingFollowerTarget)) {
            clearFollowerCombatTarget();
        }
    }
    if (!trioPositionLastSnapshot || trioPositionLastSnapshot.serverRegion !== server.region ||
        trioPositionLastSnapshot.serverId !== server.id) trioCheckReconnect();
    trioPersistPositionSnapshot(false);
    if ((trioDeparturePending && trioAwaitDeparture()) || (trioReconnectUntil && trioAwaitReconnect())) {
        usePotions();
        set_message("Waiting for team");
        return;
    }
    if (typeof sampleFarming === "function") sampleFarming();
    rememberVisibleMonsterStats();
    reconcileSafeCraft();

    if (safeCraftState.pending && safeCraftState.pending.unresolved &&
        !safeCraftAwaitingAck && !(character.q && character.q[safeCraftState.pending.kind])) {
        var _scId = safeCraftState.pending.id || "";
        var _scTs = parseInt(_scId.split("-").pop(), 10);
        if (_scTs && now() - _scTs > 120000) {
            game_log("No answer to a craft for two minutes: " + (abandonSafeCraft() === "rejected" ? "it was not started." : "its outcome is unknown. See craft_safety_status()."), "orange");
        }
    }
    justCancelledTravel = false;

    publishWarriorTravelDestination();
    var leader = syncFromWarrior();
    if (handlePendingServerSwitch()) return;

    if (!scriptPaused && !character.rip) {
        if (handleCourierEquipment()) { usePotions(); return; }
        if (handleCourierService()) {
            if (!courierTransferActive) usePotions();
            return;
        }
    }

    var activeCourier = freshCourierState();
    var courierRouteActive = !!(activeCourier &&
        ["rendezvous", "delivering", "servicing"].indexOf(activeCourier.phase) !== -1 &&
        activeCourier.currentMember === character.name &&
        activeCourier.serverRegion === server.region && activeCourier.serverId === server.id);
    if (!courierRouteActive && !groupHunt && handleLeaderLossRecovery(leader)) return;
    if (!courierRouteActive && !ensureWarriorServer()) return;
    if (scriptPaused) {
        set_message("Paused");
        return;
    }

    if (trioEmergencyTownEscape()) return;

    if (typeof trioGoldBack === "function") trioGoldBack();
    if (!groupHunt || trioGroupConfig().loot) {
        if (typeof trioLoot === "function") trioLoot();
        else loot();
    }
    usePotions();
    trioSwiftness();
    if (groupHunt && setupComplete && !maintenanceActive && trioMaintenanceStep()) return;
    if (groupHunt && trioGroupTick()) return;
    trioGrinchTick();
    if (trioLeads) updateFightObservation();
    if (trioKaneTick(leader)) return;
    if (typeof grinchLeadTick === "function" && grinchLeadTick()) return;
    if (trioRaidRestTick(leader)) return;

    if (!setupComplete) {
        if (!setupStarted && now() >= nextSetupAttemptAt) {
            setupStarted = true;
            runStartupSetup().catch(function (error) {
                setupStarted = false;
                nextSetupAttemptAt = now() + MAINTENANCE_RETRY_BACKOFF_MS;
                game_log("Starter setup will retry: " +
                    (error && (error.reason || error.message) || "setup failed"), "orange");
            });
        }
        set_message("Starter setup");
        return;
    }

    if (maintenanceActive && !trioMaintenanceWatch()) {
        if (typeof trioUpgradeTripWatch === "function") trioUpgradeTripWatch();
        set_message("Town maintenance");
        return;
    }

    if (trioRestStep()) return;

    var hopper = trioHopperInSight();
    if (!hopper && (trioHolidayRoute || trioHolidayClaim) && trioHolidayStep()) return;
    var leaderUnavailable = !leader || leader.rip || !(leader.hp > 0) || !leader.readyForParty;
    if (!trioLeads && !hopper && role !== "priest" && leaderUnavailable) {
        trioLeaderMovementHandoff(null);
        if (!followerDefends()) set_message("Waiting for Warrior");
        return;
    }

    if (trioJoinLiveEvent(leader)) {
        set_message("Joining the event");
        return;
    }

    if (trioGrinchWait()) return;

    if (typeof trioPowerlevelRole === "function" && trioPowerlevelRole() && trioMaintenanceStep()) return;
    if (typeof trioPowerlevelTick === "function" && trioPowerlevelTick()) return;

    if (!trioLeads && !hopper && trioLeaderMovementHandoff(leader)) return;

    if (!hopper && handleRegroupTravel()) return;

    if (trioLeads && (!bossInterruptState || bossInterruptState.type !== "grinch") && trioLiveEvent("grinch")) maybeInterruptForBoss();

    if (typeof handleMonsterHuntTrip === "function" && handleMonsterHuntTrip()) return;

    var currentTarget = get_targeted_monster();
    if (!hopper && (trioMaintenanceStep() || typeof trioUpgradeTripStep === "function" && trioUpgradeTripStep())) return;

    if (!hopper && !courierRouteActive && (!currentTarget || currentTarget.dead) && trioHolidayStep()) return;

    if (is_transporting(character) || (character.c && character.c.town) || (smart.moving && smart.town)) {
        set_message("Traveling");
        return;
    }

    maybeInterruptForBoss();
    maybeReassessMonster();

    if (trioSiegeTick()) return;

    if (trioPackHold(leader)) {
        trioHoldActive = true;
        if (role === "priest") {
            trioCombatPlan = { id: null, at: now(), supportOnly: true };
            priestCombat(null, true);
        }
        set_message("Waiting outside the pack");
        return;
    }

    var formationCount = combatFormationStates().length;
    var trioReady = !trioLeads || formationCount >= trioQuorum("minimumCombatMembers");

    if (trioLeaderEscapes()) {
        priestHealsOnTheRun();
        return;
    }

    var target = findCombatTarget();
    var leaderTargetChanged = false;
    if (trioLeads) {
        var previousTargetId = leaderTargetId;
        leaderTargetId = target ? target.id : null;
        leaderTargetChanged = leaderTargetId !== previousTargetId;
        publishMovingWarriorTarget(leaderTargetChanged, target);
    }
    if (trioLeads && target) {
        noSafeTargetSince = 0;
        observeFight(target);
    }

    var isRoamingBossPull = !!target && !!bossWatchFallbackType() &&
        target.mtype === selectedMonster;

    if (ratio(character.hp, character.max_hp) < CONFIG.retreatBelow && target) {
        set_message("Retreating");
        retreatFrom(target);
        priestHealsOnTheRun();
        return;
    }

    if (CONFIG.synchronizedTravel && trioLeads && coordinatedHuntDestination && !isRoamingBossPull && !trioChasesHoppingEvent() &&
        !trioAtCoordinatedDestination()) {
        if (!arrivalHoldSince) arrivalHoldSince = now();
        if (!arrivalHoldLogged) {
            trioActivity("formation", "Holding the pull until all Trio members reach the shared hunt destination.", "warning");
            arrivalHoldLogged = true;
        }
        if (now() - arrivalHoldSince < CONFIG.synchronizedArrivalTimeoutMs) {
            trioHoldActive = true;
            set_message("Waiting for Trio at hunt area");
            trioLogWait("Waiting for Trio at hunt area");

            var nearPullPoint = distance(character, coordinatedHuntDestination) <=
                Math.max(140, (character.range || 0) + 50);
            if (nearPullPoint) {
                holdTrioPosition();
            } else {
                travelToTeamOrMonsters();
            }
            return;
        }
        trioActivity("formation", "Arrival wait timed out; allowing the pull with the available members.", "warning");
        arrivalHoldSince = 0;
        arrivalHoldLogged = false;
    } else if (trioLeads && arrivalHoldSince) {
        trioActivity("formation", "All Trio members reached the shared hunt destination.", "success");
        arrivalHoldSince = 0;
        arrivalHoldLogged = false;
    }

    if (target && !is_in_range(target)) {
        if (role !== "priest" || !priestTriage(target, false)) {
            if (!Object.prototype.hasOwnProperty.call(pendingCombatActions, "attack")) clearBystanders(target);
        }
    }
    if (!target) {
        clearFollowerCombatTarget();
        maybeDowngradeMissingTarget();
        if (role === "rogue" && rogueRoam(null)) {
            trioCombatPlan = { id: null, at: now() };
            set_message("Fighting " + selectedMonster);
            return;
        }
        if (role === "priest") {
            trioCombatPlan = { id: null, at: now() };
            priestCombat(null, false);
        } else if (!trioLeads && (role === "ranger" || role === "mage") && multiTargetSkillsAllowed()) {
            trioCombatPlan = { id: null, at: now() };
            runRoleCombat(null, false);
        }
        if (!trioHoldActive && !Object.prototype.hasOwnProperty.call(pendingCombatActions, "attack")) {
            clearBystanders(null);
        }
        var waitReason;
        if (monsterMode === "auto" && formationCount < trioQuorum("requiredReadyMembers")) {
            waitReason = "Forming trio " + formationCount + "/" + trioQuorum("requiredReadyMembers");
        } else {
            waitReason = trioReady ? manualCombatWaitReason() : "Waiting for trio";
        }
        set_message(waitReason);
        if (trioLeads) trioLogWait(waitReason);
        if (trioLeads && monsterMode === "auto" && autoSafetyHold) {
            cancelSmartTravel();
            var autoHoldReason = autoTargetGoal === "tracktrix" && typeof trioTracktrixProgress === "function" ?
                trioTracktrixProgress().reason || "Waiting for Tracktrix progress" : "Recovering - no safe pull";
            set_message(autoHoldReason);
            trioLogWait(autoHoldReason);
            return;
        }
        if (trioFillWait()) {
            set_message("Clearing the field until " + ((G.monsters[selectedMonster] || {}).name || selectedMonster) + " is back");
            return;
        }
        if (trioLeads && respawnHolding) {
            if (smart.moving || is_moving(character)) holdTrioPosition();
            set_message("Waiting for respawns");
            return;
        }
        travelToTeamOrMonsters(leader);
        return;
    }

    if (!followerTargetMatchesWarrior(target)) {
        clearFollowerCombatTarget();
        return;
    }

    var stack = trioRaidStack(target);
    var heldByOthers = !!target.target && !isCurrentPartyMember(target.target);
    if (TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) !== -1 && !stack && !(target.mtype === "crabxx" && heldByOthers)) {
        trioHoldActive = true;
        if (trioRaidWalk && trioRaidWalk === travelPromise) cancelSmartTravel();
        trioRaidWalk = null;
        if (role === "priest") trioCombatPlan = { id: null, at: now(), supportOnly: true };
        trioRaidStandDown(target);
        return;
    }
    if (!trioLeads) {
        var sharedWarrior = leader;
        var sharedTargetPosition = target === hopper ? { id: target.id, type: target.mtype, map: character.map, instance: character.in, x: target.x, y: target.y, leader: leader } :
            trioFreshWarriorTargetPosition(sharedWarrior);
        setPrivateCombatTarget(target);
        if (!sharedTargetPosition || sharedTargetPosition.id !== target.id) {
            if (!is_in_range(target)) holdTrioPosition();
            set_message("Waiting for fresh Warrior target coordinates");
            return;
        }
        var targetRoute = stack ? "arrived" : trioRouteFollowerToWarriorTarget(sharedTargetPosition);
        if (targetRoute !== "arrived" && targetRoute !== "closing") {
            if (targetRoute === "traveling" && target.map === character.map && !(character.c && character.c.town) && (role !== "priest" || is_in_range(target))) trioCombatPlan = { id: target.id, at: now() };
            set_message(targetRoute === "instance" ? "Waiting for Warrior target instance" :
                "Pathing to Warrior target " + sharedTargetPosition.type);
            return;
        }
    }

    var bossTargetActive = isRoamingBossPull;
    if (stack) {
        if (Math.hypot(character.x - stack.x, character.y - stack.y) > 12) {
            if (trySmartMove(stack.x, stack.y, 20) === "moved") trioRaidWalk = travelPromise;
        } else if (is_moving(character) || smart.moving || travelPromise) holdTrioPosition();
    } else if (bossTargetActive) {
        if (is_in_range(target) && !(role === "warrior" && warriorChases(target))) holdTrioPosition();
    } else if (targetRoute !== "closing" && is_in_range(target) && !mageKite(target)) {
        holdTrioPosition();
    }

    setPrivateCombatTarget(target);
    if (trioLeads && leaderTargetChanged) {
        if (target.mtype === "cutebee") {
            trioActivity("combat", "Cute Bee spotted; switching Trio focus to entity " + target.id +
                " at " + target.map + " (" + Math.round(target.x) + ", " + Math.round(target.y) + ").", "success");
        } else if (target.mtype !== trioEngagedKind || now() - trioEngagedAt > 60000) {
            trioEngagedKind = target.mtype;
            trioEngagedAt = now();
            trioActivity("combat", "Engaging " + target.mtype + " entity " + target.id + ".", "success");
        }
    }
    set_message(target.mtype === "cutebee" ? "Prioritizing Cute Bee" :
        "Fighting " + (target.mtype || selectedMonster));

    trioCombatPlan = { id: target.id, at: now() };
    runRoleCombat(target);
}

/** How many potions of a kind he lacks and may pay with this gold, never less than none. */
function potionsAffordable(name, gold) {
    return Math.max(0, Math.min(Math.ceil(CONFIG.potionTarget - quantity(name)), Math.floor(gold / (G.items[name].g || 1))));
}

/** The potions to buy without touching the reserve. When both kinds are short, health leaves enough gold for as many plain mana potions, or half of it. */
function potionOrders() {
    var gold = Math.max(0, character.gold - CONFIG.maintenanceGoldReserve), kinds = [[trioHealthPotion(), "hpot0"], [trioManaPotion(), "mpot0"]];
    var orders = [];
    kinds.forEach(function (pair, index) {
        var other = kinds[index + 1], kept = other ? Math.min(gold / 2, Math.max(0, CONFIG.potionTarget - quantity(other[0])) * (G.items[other[1]].g || 0)) : 0;
        var name = pair[0], needed = potionsAffordable(name, gold - kept);
        if (name !== pair[1] && needed < Math.min(100, CONFIG.potionTarget - quantity(name))) {
            name = pair[1];
            needed = potionsAffordable(name, gold - kept);
        }
        gold -= needed * (G.items[name].g || 0);
        if (needed > 0) orders.push({ name: name, needed: needed });
    });
    return orders;
}

async function stock_up() {
    if (!potionOrders().length) return false;
    await alGoToNpc("fancypots");
    for (var order of potionOrders()) {
        var part = Math.min(order.needed, potionsAffordable(order.name, character.gold - CONFIG.maintenanceGoldReserve));
        if (part > 0) await buy(order.name, part);
    }
    return true;
}
