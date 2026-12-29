(function checkTrioMonsterSelectModules() {
    var required = [
        [72, "TrioMonsterChoice", "chooseTrainingMonster"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio monster-select parts not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull / trioModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var REGROUP_TRAVEL_MAX_AGE_MS = 10 * 60 * 1000;

var savedDeathProtectionState = get(DEATH_PROTECTION_KEY);
var deathProtectionState = savedDeathProtectionState && typeof savedDeathProtectionState === "object" ?
    savedDeathProtectionState : { target: null, mode: null, count: 0, updatedAt: 0, pending: false };
var deathProtectionPending = deathProtectionState.pending === true;
var deathProtectionHold = false;
var DEATH_PROTECTION_MAX_HOLD_MS = 3 * 60 * 1000;
var deathProtectionHoldSince = 0;
var pendingMonsterModeChange = null;
var pendingMonsterModeLogAt = 0;

function activeWarriorTargetForModeChange() {
    if (!trioLeads) return null;
    var candidateIds = [];
    var current = null;
    try { current = get_targeted_monster(); } catch (_) { }
    if (current && current.id) candidateIds.push(current.id);
    if (leaderTargetId && candidateIds.indexOf(leaderTargetId) === -1) candidateIds.push(leaderTargetId);
    if (observedFight && observedFight.id && candidateIds.indexOf(observedFight.id) === -1) {
        candidateIds.push(observedFight.id);
    }
    for (var i = 0; i < candidateIds.length; i++) {
        var target = null;
        try { target = get_entity(candidateIds[i]); } catch (_) { }
        if (target && target.type === "monster" && !target.dead && target.visible !== false &&
            (!Number.isFinite(Number(target.hp)) || Number(target.hp) > 0)) return target;
    }
    return null;
}

function processPendingMonsterModeChange() {
    if (!trioLeads || !pendingMonsterModeChange) return false;
    var activeTarget = activeWarriorTargetForModeChange();
    if (activeTarget) {
        if (now() - pendingMonsterModeLogAt >= 15000) {
            pendingMonsterModeLogAt = now();
            var targetName = (G.monsters[activeTarget.mtype] && G.monsters[activeTarget.mtype].name) ||
                activeTarget.mtype || "active target";
            trioActivity("targeting", "Finishing " + targetName + " before changing the Trio hunt target.", "info");
        }
        return false;
    }
    var pending = pendingMonsterModeChange;
    pendingMonsterModeChange = null;
    var options = Object.assign({}, pending.options || {}, { finishActiveTarget: false });
    var applied = applyMonsterMode(pending.mode, options);
    var request = options.dashboardControlRequest;
    var currentRequest = request && get(MERCHANT_TRIO_DASHBOARD_CONTROL_KEY);
    if (applied && request && currentRequest && currentRequest.id === request.id) {
        acknowledgeMerchantDashboardControl(request, "applied", "Queued Trio hunt settings applied.");
    }
    return applied;
}

function clearDeathProtectionPending() {
    deathProtectionPending = false;
    deathProtectionHoldSince = 0;
    deathProtectionHold = false;
    autoSafetyHold = false;
    if (deathProtectionState.pending) {
        deathProtectionState.pending = false;
        deathProtectionState.updatedAt = now();
        set(DEATH_PROTECTION_KEY, deathProtectionState);
    }
}

function deathProtectionModeAtDeath() {
    return monsterMode === "auto" || bossInterruptState ? "auto" : "manual";
}

function recordTrioDeathForProtection() {
    if (!trioLeads) return;

    if (bossInterruptState) {
        disableRaidBossAfterDeath(character.name);
        resumeFromBossInterrupt(true);
        game_log("Death during boss interrupt: restored the previous hunt without Auto switch.", "orange");
        return;
    }

    if (typeof monsterHuntDroppedByDeath === "function" && monsterHuntDroppedByDeath()) return;

    var target = selectedMonster || "unknown";
    var mode = deathProtectionModeAtDeath();
    var sameTarget = deathProtectionState.target === target && deathProtectionState.mode === mode;
    var count = sameTarget ? Math.max(0, Number(deathProtectionState.count) || 0) + 1 : 1;
    deathProtectionState = {
        target: target,
        mode: mode,
        count: count,
        updatedAt: now(),
        pending: true
    };
    set(DEATH_PROTECTION_KEY, deathProtectionState);
    deathProtectionPending = true;
    deathProtectionHold = false;

    var targetName = (G.monsters[target] && G.monsters[target].name) || target;
    var detail = mode === "auto" ?
        "Auto target " + targetName + " died" :
        "Manual target " + targetName + " died";
    game_log("Death protection: " + detail + " (" + count + ").", "orange");
    trioActivity("targeting", "Death protection recorded " + detail.toLowerCase() + ".", "warning");
}

function isAtTownSpawn(entity) {
    if (!entity || entity.rip || entity.map !== "main" || entity.town ||
        (entity.c && entity.c.town)) return false;

    var spawn = [41, -71];
    var mainMap = typeof G !== "undefined" && G.maps && G.maps.main;
    if (mainMap && mainMap.spawns && mainMap.spawns[0]) spawn = mainMap.spawns[0];
    return distance(entity, { x: spawn[0], y: spawn[1] }) <= 180;
}

function regroupDestinationFor(monsterType) {
    if (!monsterType) return null;
    var destination = trioStaticBossDestination(monsterType) || findTrainingDestination(monsterType);
    if (!destination && bossFallbackMonster && monsterType === selectedMonster) {
        destination = trioStaticBossDestination(bossFallbackMonster) ||
            findTrainingDestination(bossFallbackMonster);
    }
    return destination;
}

function beginRegroupTravel(monsterType) {
    if (!trioLeads || !monsterType) return;

    var destination = regroupDestinationFor(monsterType);
    regroupTravelPlan = {
        id: character.name + "-" + now(),
        target: monsterType,
        phase: "town",
        destination: destination ? {
            map: destination.map,
            x: destination.x,
            y: destination.y
        } : null,
        startedAt: now(),
        releasedAt: 0
    };
    regroupAtTownId = null;
    regroupTownPromise = null;
    regroupTownStartedAt = 0;
    cancelSmartTravel();
    if (is_moving(character) && !is_transporting(character)) {
        var stopResult = trioStop("move");
        if (stopResult && stopResult.catch) stopResult.catch(function () {});
    }
    publishOwnState();
    trioActivity("movement", "Target changed to " +
        ((G.monsters[monsterType] && G.monsters[monsterType].name) || monsterType) +
        "; regrouping the Trio in town before travel.", "warning");
}

function regroupPlanIsCurrent(plan) {
    var activePlan = trioLeads ? regroupTravelPlan : sharedRegroupTravelPlan;
    return !!(activePlan && plan && activePlan.id === plan.id);
}

function clearRegroupTravelState() {

    regroupTravelPlan = null;
    sharedRegroupTravelPlan = null;
    regroupAtTownId = null;
    regroupTownPromise = null;
    regroupTownStartedAt = 0;
}

function startRegroupTownWarp(plan) {
    if ((typeof alIsStopped === "function" && alIsStopped()) || !plan || regroupTownPromise) return;
    regroupTownStartedAt = now();
    var request;
    var completion;
    function townAttemptIsCurrent() {
        var activePlan = trioLeads ? regroupTravelPlan : sharedRegroupTravelPlan;
        return !character.rip && !(typeof alIsStopped === "function" && alIsStopped()) &&
            regroupPlanIsCurrent(plan) && activePlan.phase === "town" && regroupTownPromise === completion;
    }
    try {

        var mainSpawn = [41, -71];
        var mainMap = typeof G !== "undefined" && G.maps && G.maps.main;
        if (mainMap && mainMap.spawns && mainMap.spawns[0]) mainSpawn = mainMap.spawns[0];
        request = Promise.resolve().then(function () {
            if (!townAttemptIsCurrent()) return;
            if (is_transporting(character) || (character.c && character.c.town)) throw new Error("Town travel is already active");
            if (is_on_cooldown("use_town")) throw new Error("Town is on cooldown");
            trioActivity("movement", "Using Town for target-change regroup.", "info");
            return town();
        }).then(function (result) {
            if (!townAttemptIsCurrent()) return;
            if (result && result.failed) throw result;
            if (character.map !== "main") {
                return smart_move({ map: "main", x: mainSpawn[0], y: mainSpawn[1] });
            }
        });
    } catch (error) {
        request = Promise.reject(error);
    }
    function waitForTownArrival(deadline) {
        if (!townAttemptIsCurrent()) return Promise.resolve(false);
        if (isAtTownSpawn(character)) return Promise.resolve(true);
        if (now() >= deadline) return Promise.resolve(false);
        var poll = new Promise(function (resolve) {
            var timerId = alTrackTimeout(function () {
                waitForTownArrival(deadline).then(resolve);
            }, 500);
            if (timerId === null) resolve(false);
        });
        if (typeof alLifecycleStopWatch !== "function") return poll;
        var stopWatch = alLifecycleStopWatch();
        return Promise.race([poll, stopWatch.promise.catch(function () { return false; })]).finally(stopWatch.off);
    }

    completion = Promise.resolve(request).then(function (result) {
        if (!townAttemptIsCurrent()) return false;
        if (result && result.failed) throw new Error(result.reason || "town warp failed");

        return waitForTownArrival(now() + 10000);
    }).then(function (arrived) {
        if (!townAttemptIsCurrent()) return;
        regroupTownPromise = null;
        regroupTownStartedAt = now();
        if (!arrived || !isAtTownSpawn(character)) {
            if (now() - lastRegroupErrorAt >= 5000) {
                lastRegroupErrorAt = now();
                game_log("Town request acknowledged, but arrival was not verified; waiting before retrying.", "orange");
                trioActivity("movement", "Town request acknowledged without verified arrival; retry delayed.", "warning");
            }
            return;
        }
        regroupAtTownId = plan.id;
        publishOwnState();
        trioActivity("movement", "Arrived in town for target-change regroup.", "success");
    }).catch(function (error) {
        if (!townAttemptIsCurrent()) return;
        regroupTownPromise = null;
        regroupTownStartedAt = now();
        if (now() - lastRegroupErrorAt >= 5000) {
            lastRegroupErrorAt = now();
            game_log("Town regroup failed: " +
                (error && (error.reason || error.message) || "unknown error"), "orange");
            trioActivity("movement", "Town regroup failed; retrying.", "error");
        }
    }).finally(function () {
        if (regroupTownPromise === completion) regroupTownPromise = null;
    });
    regroupTownPromise = completion;
}

function trioRegroupedInTown(plan) {
    if (!plan || !trioLeads) return false;
    for (var i = 0; i < TEAM.length; i++) {
        var name = TEAM[i];
        if (name === character.name) {
            if (regroupAtTownId !== plan.id || !isAtTownSpawn(character)) return false;
            continue;
        }

        var visible = trioVisiblePlayer(name);
        if (visible && isAtTownSpawn(visible)) continue;

        var state = trioRegroupMemberState(name);
        if (!state || now() - (state.updatedAt || 0) > CONFIG.teammateTimeoutMs ||
            state.serverRegion !== server.region || state.serverId !== server.id ||
            (state.instance !== undefined && character.in !== undefined &&
                String(state.instance) !== String(character.in)) ||
            state.scriptPaused || !isAtTownSpawn(state)) return false;
    }
    return true;
}

function trioRegroupMemberState(name) {
    var cached = teamState[name];
    var stored = null;
    try { stored = get(teamStateKey(name)); } catch (_) { }
    if (stored && (!cached || Number(stored.updatedAt) >= Number(cached.updatedAt || 0))) {
        teamState[name] = stored;
        return stored;
    }
    return cached;
}

function trioRegroupedAtHunt(plan) {
    var destination = plan && plan.destination;
    if (!destination || character.map !== destination.map ||
        distance(character, destination) > 160) return false;
    for (var i = 0; i < TEAM.length; i++) {
        var name = TEAM[i];
        if (name === character.name) continue;
        var visible = trioVisiblePlayer(name);
        var state = trioRegroupMemberState(name);
        var member = visible || state;
        if (!member || member.rip || !(member.hp > 0) ||
            (!visible && now() - (state.updatedAt || 0) > CONFIG.teammateTimeoutMs) ||
            member.map !== character.map ||
            String(member.in !== undefined ? member.in : member.instance) !== String(character.in) ||
            distance(member, destination) > 160) return false;
    }
    return true;
}

function trioRegroupTravelNeedsEscort(plan) {
    var destination = plan.destination;
    if (!destination) return true;
    var dx = destination.x - character.x;
    var dy = destination.y - character.y;
    var length = Math.hypot(dx, dy) || 1;
    var leash = Math.max(100, Number(CONFIG.followDistance) || 180);
    for (var i = 0; i < TEAM.length; i++) {
        if (TEAM[i] === character.name) continue;
        var visible = trioVisiblePlayer(TEAM[i]);
        var state = trioRegroupMemberState(TEAM[i]);
        var member = visible || state;
        if (!member || member.rip || !(member.hp > 0) ||
            (!visible && now() - (state.updatedAt || 0) > CONFIG.teammateTimeoutMs)) return true;
        if (member.map !== character.map) {
            if (character.map === destination.map) return true;
            continue;
        }
        var memberInstance = member.in !== undefined ? member.in : member.instance;
        if (memberInstance !== undefined && character.in !== undefined &&
            String(memberInstance) !== String(character.in)) return true;
        var behind = ((character.x - member.x) * dx + (character.y - member.y) * dy) / length;
        var lateral = Math.abs((member.x - character.x) * dy -
            (member.y - character.y) * dx) / length;
        if (behind > leash || lateral > leash) return true;
    }
    return false;
}

function handleRegroupTravel() {
    if (trioLeads && pendingMonsterModeChange) processPendingMonsterModeChange();
    var plan = trioLeads ? regroupTravelPlan : sharedRegroupTravelPlan;
    if (plan && now() - (plan.startedAt || 0) > REGROUP_TRAVEL_MAX_AGE_MS) {
        holdTrioPosition();
        if (trioLeads) beginRegroupTravel(plan.target);
        set_message("Regroup travel expired; waiting for fresh coordination");
        return true;
    }
    if (!plan || !plan.id || !plan.target || !plan.phase || selectedMonster !== plan.target) return false;

    if (plan.phase === "travel") {
        if (!trioLeads) {
            var regroupLeader = typeof freshWarriorState === "function" ? freshWarriorState() : null;
            if (!regroupLeader || regroupLeader.rip || regroupLeader.scriptPaused) return false;
            travelToTeamOrMonsters();
            set_message("Traveling to new hunt; waiting for all Trio members");
            return true;
        }
        if (!plan.destination) {
            var discovered = regroupDestinationFor(plan.target) || findNearbyCombatTarget(plan.target);
            if (discovered && Number.isFinite(Number(discovered.x)) && Number.isFinite(Number(discovered.y))) {
                plan.destination = { map: discovered.map || character.map,
                    x: Number(discovered.x), y: Number(discovered.y) };
                publishOwnState();
            } else {
                holdTrioPosition();
                set_message("Waiting for a known hunt location; Trio travel held");
                return true;
            }
        }
        if (trioRegroupedAtHunt(plan)) {
            clearRegroupTravelState();
            publishOwnState();
            trioActivity("movement", "All Trio members reached the new hunt; releasing combat and normal following.", "success");
            return false;
        }
        if (trioRegroupTravelNeedsEscort(plan) ||
            (plan.destination && character.map === plan.destination.map &&
            distance(character, plan.destination) <= 160)) holdTrioPosition();
        else travelToTeamOrMonsters();
        set_message("Traveling to new hunt; waiting for all Trio members");
        return true;
    }
    if (plan.phase !== "town") return false;

    if (!isAtTownSpawn(character)) {
        if (is_transporting(character) || (character.c && character.c.town)) {
            set_message("Using Town for Trio regroup");
            return true;
        }
        if (!regroupTownPromise) cancelSmartTravel();
        if (!regroupTownPromise && now() - regroupTownStartedAt >= REGROUP_TOWN_RETRY_MS) {
            startRegroupTownWarp(plan);
        }
        set_message("Regrouping Trio in town");
        return true;
    }

    if (regroupAtTownId !== plan.id) {
        regroupAtTownId = plan.id;
        publishOwnState();
    }

    if (trioLeads && trioRegroupedInTown(plan)) {
        regroupTravelPlan.phase = "travel";
        regroupTravelPlan.releasedAt = now();
        publishOwnState();
        trioActivity("movement", "All Trio members are in town; releasing travel to the new hunt.", "success");
        return handleRegroupTravel();
    }

    set_message("Waiting for Trio in town");
    return true;
}

function applyMonsterMode(nextMode, options) {
    if (!trioLeads) return false;
    options = options || {};
    var requestedAutoGoal = autoTargetGoalFromMode(nextMode);
    var selectsAuto = nextMode === "auto" || requestedAutoGoal !== null;
    var nextAutoGoal = requestedAutoGoal === null ? autoTargetGoal : normalizeAutoTargetGoal(requestedAutoGoal);
    if (selectsAuto) nextMode = "auto";
    else if (!isManualMonsterChoice(nextMode) && !(isTrainingDummy(nextMode) && options.skipRegroup)) return false;
    if (typeof monsterHuntHoldsTarget === "function" && monsterHuntHoldsTarget(nextMode, options)) {
        if (nextMode === "auto") {
            autoTargetGoal = nextAutoGoal;
            set(AUTO_TARGET_GOAL_KEY, autoTargetGoal);
        }
        return true;
    }
    if (!options.deathProtection) clearDeathProtectionPending();
    if (nextMode === monsterMode && (nextMode !== "auto" || nextAutoGoal === autoTargetGoal)) {
        if (pendingMonsterModeChange) {
            pendingMonsterModeChange = null;
            trioActivity("targeting", "Queued hunt change canceled; keeping the current target.", "info");
        }
        return true;
    }

    var activeTarget = !options.deathProtection && !options.interrupt && options.finishActiveTarget !== false ?
        activeWarriorTargetForModeChange() : null;
    if (activeTarget) {
        pendingMonsterModeChange = { mode: nextMode === "auto" ? "auto_" + nextAutoGoal : nextMode,
            options: Object.assign({}, options), queuedAt: now() };
        var activeName = (G.monsters[activeTarget.mtype] && G.monsters[activeTarget.mtype].name) ||
            activeTarget.mtype || "the active target";
        var requestedName = nextMode === "auto" ? autoTargetGoalLabel(nextAutoGoal) :
            ((G.monsters[nextMode] && G.monsters[nextMode].name) || nextMode);
        trioActivity("targeting", "Will switch to " + requestedName + " after finishing " + activeName + ".", "info");
        return true;
    }

    pendingMonsterModeChange = null;
    var previousSelectedMonster = selectedMonster;
    var preservedAutoTarget = nextMode === "auto" && options.preserveSelectedMonster &&
        !isTrioListedBossType(options.preserveSelectedMonster) &&
        (CONFIG.neverAttackMonsterTypes || []).indexOf(options.preserveSelectedMonster) === -1 &&
        isManualMonsterChoice(options.preserveSelectedMonster);
    if (nextMode === "auto") {
        bossFallbackMonster = null;
    } else if (isTrioListedBossType(nextMode)) {

        if (!isTrioListedBossType(previousSelectedMonster) &&
            previousSelectedMonster !== nextMode) {
            bossFallbackMonster = previousSelectedMonster;
        }
    } else {
        bossFallbackMonster = null;
    }

    monsterMode = nextMode;
    if (nextMode === "auto") autoTargetGoal = nextAutoGoal;
    autoSelectionInitialized = nextMode !== "auto" || preservedAutoTarget;
    autoTrial = null;
    leaderTargetId = null;
    lastTravelAt = 0;
    observedFight = null;
    noSafeTargetSince = 0;

    autoSafetyHold = nextMode === "auto" && autoTargetGoal === "tracktrix";
    if (nextMode !== "auto") {
        selectedMonster = nextMode;
    } else if (preservedAutoTarget) {
        selectedMonster = options.preserveSelectedMonster;
    } else {
        var states = readyTrainingStates();
        if (states.length >= trioQuorum("requiredReadyMembers")) {
            var beforeAutoSelection = selectedMonster;
            var startingMonster = chooseBestAutoStartingMonster(states);
            var startingChoice = enforceAutoTierFloor(
                autoTargetGoal === "tracktrix" ? startingMonster : startingMonster || selectedMonster, states
            );
            autoSafetyHold = autoTargetGoal === "tracktrix" && !startingChoice;
            if (startingChoice) selectedMonster = startingChoice;
            if (autoTargetGoal !== "tracktrix" && selectedMonster !== beforeAutoSelection && !measuredFarmRates(selectedMonster)) {
                autoTrial = { monster: selectedMonster, startedAt: now() };
                game_log("Auto trial started for " + G.monsters[selectedMonster].name + " (2 minutes).", "cyan");
                trioActivity("targeting", "Auto trial started for " + G.monsters[selectedMonster].name + " (2 minutes).", "info");
            }
            autoSelectionInitialized = true;
        }
    }

    if (!options.interrupt) {
        set(SELECTED_MONSTER_KEY, selectedMonster);
        set(MONSTER_MODE_KEY, monsterMode);
    }
    set(AUTO_TARGET_GOAL_KEY, autoTargetGoal);
    change_target(null);
    cancelSmartTravel();
    if (trioLeads && (options.skipRegroup || autoSafetyHold)) clearRegroupTravelState();
    if (trioLeads) setCoordinatedHuntDestination(null);
    if (trioLeads && !options.skipRegroup && !autoSafetyHold) beginRegroupTravel(selectedMonster);
    trioActivity("targeting", nextMode === "auto" ?
        "Hunt mode set to " + autoTargetGoalLabel(autoTargetGoal) + "; recalculating the best target." :
        "Manual hunt target set to " + ((G.monsters[nextMode] && G.monsters[nextMode].name) || nextMode) + ".", "success");
    publishOwnState(ownState());
    if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
    return true;
}

function setInterruptBossTypes(nextTypes) {
    if (!trioLeads) return;
    var cleaned = {};
    for (var type in (nextTypes || {})) {
        if (nextTypes[type] && isTrioListedBossType(type)) cleaned[type] = true;
    }
    interruptBossTypes = cleaned;
    set(INTERRUPT_BOSS_TYPES_KEY, interruptBossTypes);
    var names = Object.keys(cleaned).map(function (type) {
        return (G.monsters[type] && G.monsters[type].name) || type;
    });
    trioActivity("targeting", names.length ?
        "Auto-interrupt watch list set to: " + names.join(", ") + "." :
        "Auto-interrupt watch list cleared.", "info");
}

/** One death is enough: the boss is unticked in the auto-interrupt list, and stays so until the player ticks it again. */
function disableRaidBossAfterDeath(name) {
    var type = bossInterruptState && bossInterruptState.type;
    if (trioRaidBossAlmostDead(parent.S && parent.S[type])) return false;
    if (TRIO_RAID_BOSS_TYPES.indexOf(type) === -1 || !interruptBossTypes[type]) return false;
    var remaining = Object.assign({}, interruptBossTypes);
    delete remaining[type];
    setInterruptBossTypes(remaining);
    var bossName = (G.monsters[type] && G.monsters[type].name) || type;
    game_log(name + " died at " + bossName + ": switched it off.", "orange");
    trioActivity("targeting", name + " died at " + bossName +
        ". It is switched off now; tick it in the Hunt window to try again.", "warning");
    return true;
}

var TRIO_RAID_DEFAULT_KEY = "droid_trio_raid_bosses_v1";
function enableRaidBossesOnce() {
    if (enableRaidBossesOnce.done) return;
    enableRaidBossesOnce.done = true;
    if (get(TRIO_RAID_DEFAULT_KEY) || alTeam().loneWolf) return;
    var types = Object.assign({}, interruptBossTypes);
    TRIO_RAID_BOSS_TYPES.forEach(function (type) { types[type] = true; });
    setInterruptBossTypes(types);
    set(TRIO_RAID_DEFAULT_KEY, true);
}

var TRIO_EVENT_JOIN_LANDINGS = {
    icegolem: { map: "winterland", x: 820, y: 425, threshold: 100 },
    crabxx: { map: "main", x: -1000, y: 1700, threshold: 200 },
    franky: { map: "level2w", x: -300, y: 150, threshold: 200 },
    horseman: { map: "halloween", x: -405, y: -1560, threshold: 200 },
    graveyard: { map: "spookytown", x: 255, y: -1030, threshold: 200 }
};

var trioEventJoinAt = 0;

/** Uses actual reachability and the server's join threshold so eligible fighters on the Winterland shore can join Ice Golem. */
function trioEventReachableOnFoot(type, live) {
    if (!live || character.map !== live.map) return false;
    var landing = TRIO_EVENT_JOIN_LANDINGS[type];
    var threshold = landing && landing.map === character.map ? landing.threshold : 200;
    if (landing && landing.map === character.map && Math.hypot(character.x - landing.x, character.y - landing.y) <= threshold) return true;
    if (typeof can_move_to === "function" && can_move_to(live.x, live.y)) return true;
    if (typeof __caracalALPathfind === "function") {
        var from = { map: character.map, in: character.in, x: character.real_x ?? character.x, y: character.real_y ?? character.y };
        var to = { map: live.map, x: live.x, y: live.y };
        var route = __caracalALPathfind(from, to, { speed: character.speed || 50, useTown: false, getWithin: 20, goal: "within", strictWithin: true });
        return !!(route && route.length);
    }
    return type !== "icegolem";
}

function trioJoinLiveEvent(leader) {
    if (character.ctype === "merchant" || character.bank || /^bank/.test(String(character.map || ""))) return false;
    var type = trioLeads ? bossInterruptState && bossInterruptState.event && bossInterruptState.type :
        leader && leader.bossInterruptActive;
    var event = type && G.events && G.events[type];
    if (!event || !event.join || typeof join !== "function") return false;
    var live = trioLiveEvent(type);
    if (!live) return false;
    if (character.map === live.map && distance(character, live) < 600 && trioEventReachableOnFoot(type, live)) return false;
    if ((character.s && character.s.hopsickness) || is_transporting(character) || (character.c && character.c.town)) return false;
    if (now() - trioEventJoinAt < 15000) return now() - trioEventJoinAt < 3000;
    trioEventJoinAt = now();
    cancelSmartTravel();
    trioActivity("movement", "Joining " + event.name + ".", "info");
    var request = join(type);
    if (request && request.catch) request.catch(function (error) {
        trioActivity("movement", "Could not join " + event.name + ": " + (error && (error.reason || error.message) || error) + ".", "warning");
    });
    return true;
}

var TRIO_RAID_REST_KEY = "droid_trio_raid_rest_v1";
var trioRaidTownAt = 0;

function trioRaidBossNear() {
    return trioVisibleEntities().find(function (entity) {
        return entity.type === "monster" && !entity.dead && TRIO_RAID_BOSS_TYPES.indexOf(entity.mtype) !== -1 &&
            (entity.in == null || entity.in === character.in) && Math.hypot(entity.x - character.x, entity.y - character.y) < 600;
    }) || null;
}

/** What the way out can cost: two hits of the boss, and the frostballs it throws meanwhile at everyone who has hit it. */
function trioRaidLeaveHp(boss) {
    var definition = G.monsters[boss.mtype] || {};
    var after = typeof damage_multiplier === "function" ? damage_multiplier : function (defense) { return 1 - Math.min(0.9, defense * 0.00095); };
    var hit = (Number(boss.attack || definition.attack) || 0) *
        after(definition.damage_type === "magical" ? character.resistance || 0 : character.armor || 0);
    var frost = definition.abilities && definition.abilities.multi_freeze;
    var ball = frost ? (Number(G.skills.frostball && G.skills.frostball.damage) || Number(frost.damage) || 0) * after(character.resistance || 0) : 0;
    return Math.max(0.3, Math.min(0.7, (2 * hit + 2.5 * ball) / character.max_hp)) * character.max_hp;
}

/** The last 5% is over sooner than a trip to town and back: nobody leaves then, and a death there does not switch the boss off. */
function trioRaidBossAlmostDead(boss) {
    return !!(boss && boss.hp > 0 && boss.max_hp > 0 && boss.hp < boss.max_hp * 0.05);
}

/**
 * True while the member who called the retreat still has a reason for it. A boss that looks at him only for a moment is none, and a
 * hit ends the Town cast, so without this the Trio could stand there for two minutes without a single attack.
 */
function trioRaidMustLeave(boss, leaving) {
    if (trioRaidBossAlmostDead(boss) || trioRaidIsTrap(boss.mtype)) return false;
    var limit = trioRaidLeaveHp(boss), onMe = boss.target === character.name && !(character.slots && character.slots.orb &&
        character.slots.orb.name === "jacko" && skillReady("scare"));
    return character.hp < (onMe ? Math.max(limit, 0.75 * character.max_hp) : limit) + (leaving ? 0.1 * character.max_hp : 0);
}

/**
 * True while this member is on his way out or recovering; nothing else may move him or attack then. Where Town cannot finish, he
 * waits and the Priest heals until the others have killed the boss.
 */
function trioRaidRestTick(leader) {
    if (character.rip || trioCaveUnderway()) return false;
    var type = trioLeads ? bossInterruptState && bossInterruptState.type : leader && leader.bossInterruptActive;
    if (TRIO_RAID_BOSS_TYPES.indexOf(type) === -1) type = null;
    var boss = trioRaidBossNear();
    var rest = get(TRIO_RAID_REST_KEY);
    if (rest && (!(now() - rest.at < 120000) || rest.type !== type || !trioLiveEvent(type))) {
        if (trioLeads) set(TRIO_RAID_REST_KEY, null);
        rest = null;
    }
    var stray = boss && type !== boss.mtype && character.s && character.s.coop && character.s.coop.id === boss.id &&
        monsterMode !== boss.mtype && !(leader && leader.monsterMode === boss.mtype);
    if (!rest && boss && boss.mtype === type) {
        if (trioRaidMustLeave(boss, false)) {
            rest = { type: type, at: now(), by: character.name };
            set(TRIO_RAID_REST_KEY, rest);
            trioActivity("combat", "Leaving " + (G.monsters[type].name || type) + " to recover (" + Math.round(character.hp / character.max_hp * 100) + "% HP).", "warning");
        }
    }
    if (rest && boss && boss.mtype === type && (trioRaidBossAlmostDead(boss) ||
        rest.by === character.name && !(character.c && character.c.town) && !trioRaidMustLeave(boss, true))) {
        set(TRIO_RAID_REST_KEY, null);
        rest = null;
        trioActivity("combat", "Staying at " + (G.monsters[type].name || type) + ": no need to leave any more.", "info");
    }
    if (!rest && !stray) return false;
    trioHoldActive = true;
    if (boss && trioRaidIsTrap(boss.mtype)) {
        set_message("Waiting for the boss to die");
        holdTrioPosition();
        if (role === "priest") {
            trioCombatPlan = { id: null, at: now(), supportOnly: true };
            priestCombat(null, true);
        }
        return true;
    }
    if (boss) {
        set_message("Leaving the boss");
        if (is_transporting(character)) return true;
        if (character.c && character.c.town) return true;
        if (now() - trioRaidTownAt < 700) return true;
        trioRaidTownAt = now();
        holdTrioPosition();
        var request = typeof town === "function" ? town() : null;
        if (request && request.catch) request.catch(function () {});
        return true;
    }
    if (!rest) return false;
    set_message("Recovering for the boss");
    if (trioLeads && now() - rest.at > 5000 && TEAM.every(function (name) {
        var state = name === character.name ? character : teamState[name];
        return state && !state.rip && state.hp >= state.max_hp * 0.95;
    })) {
        set(TRIO_RAID_REST_KEY, null);
        trioEventJoinAt = 0;
        return false;
    }
    if (role === "priest") {
        trioCombatPlan = { id: null, at: now(), supportOnly: true };
        priestCombat(null, true);
    }
    return true;
}

/** True while the Grinch is here to be fought or about to appear within a minute and a half: he comes before every other event, boss and gathering. */
function trioGrinchFirst() {
    if (enabledInterruptBossTypes().indexOf("grinch") === -1 || !CONFIG.joinLiveEvents) return false;
    var status = parent.S && parent.S.grinch, left = status && !status.live && status.spawn ? new Date(status.spawn).getTime() - now() : Infinity;
    return !!trioLiveEvent("grinch") || left > -10000 && left < 90000;
}

function maybeInterruptForBoss() {
    if (!trioLeads) return;
    trioWitchPublish();
    if (pendingMonsterModeChange) return;
    enableRaidBossesOnce();

    if (bossInterruptState) {

        if (monsterMode !== bossInterruptState.type) {
            bossInterruptState = null;
            return;
        }
        if (bossInterruptState.type !== "grinch" && trioGrinchFirst()) {
            resumeFromBossInterrupt(true);
            return;
        }
        if (bossInterruptState.event) {
            var eventType = bossInterruptState.type;
            var fallen = TEAM.filter(function (name) {
                return name !== character.name && teamState[name] && teamState[name].rip;
            })[0];
            if (fallen && disableRaidBossAfterDeath(fallen)) {
                resumeFromBossInterrupt(true);
                return;
            }
            var maximum = Math.max(CONFIG.liveEventMaxMs, G.events && G.events[eventType] ? G.events[eventType].duration * 1000 || 0 : 0);
            var overtime = !trioChasesHoppingEvent() && now() - bossInterruptState.startedAt > maximum;
            var active = trioLiveEvent(eventType);
            if (active) bossInterruptState.appearsAt = 0;
            else if (bossInterruptState.appearsAt && now() < bossInterruptState.appearsAt + 45000 && CONFIG.joinLiveEvents) return;
            var seasonal = eventType === "rudolph" || eventType === "snowman";
            if (active && eventType === "rudolph" && (G.monsters.rudolph || {}).rescue) {
                var deer = trioNearbyMonster(eventType) || parent.S.rudolph;
                if (deer.max_hp > 0 && Number.isFinite(deer.hp)) {
                    var quarter = Math.floor(4 * deer.hp / deer.max_hp);
                    if (quarter > bossInterruptState.rescueQuarter) {
                        trioActivity("targeting", "Reindeer Rescue reached " + quarter * 25 + "% health.", "info");
                    }
                    bossInterruptState.rescueQuarter = Math.max(quarter, bossInterruptState.rescueQuarter || 0);
                    if (deer.hp >= deer.max_hp) bossInterruptState.rescued = true;
                }
            }
            if (overtime || !CONFIG.joinLiveEvents || bossInterruptState.rescued ||
                (!active && (seasonal || !trioNearbyMonster(eventType)))) {
                resumeFromBossInterrupt(overtime || seasonal);
            }
            return;
        }
        if (bossInterruptState.gather) { trioWitchGatherTick(); return; }
        var stillWatching = enabledInterruptBossTypes().indexOf(bossInterruptState.type) !== -1;
        if (!stillWatching || !trioNearbyMonster(bossInterruptState.type)) {
            resumeFromBossInterrupt();
        }
        return;
    }

    if (isTrioListedBossType(monsterMode)) return;

    var grinchFirst = trioGrinchFirst();
    if ((grinchFirst || trioGrinchTrip()) && !trioLiveEvent("grinch")) return;
    var watchList = grinchFirst ? [] : enabledInterruptBossTypes();
    for (var i = 0; i < watchList.length; i++) {
        var bossType = watchList[i];
        if (TRIO_RAID_BOSS_TYPES.indexOf(bossType) === -1 && trioNearbyMonster(bossType)) {
            startBossInterrupt(bossType);
            return;
        }
    }

    var liveEventType = nextTrioLiveEvent();
    if (liveEventType) startBossInterrupt(liveEventType, true);
    else trioWitchGather();
}

var WITCH_STOCK_KEY = alSharedStorageKey("MerchantBankUI", "BankSnapshot", "v1");
var WITCH_STOCK_GOAL = 12;
var WITCH_STOCK_PLENTY = 40;
var WITCH_SPELL_MS = 6 * 60000;
var witchVisited = { round: null, kinds: {} };
var witchLookAt = 0;

/** How much of an ingredient all bags and the bank hold. */
function trioWitchStock(name) {
    var bags = get(WITCH_BAG_KEY) || {}, bank = alStorageRead(WITCH_STOCK_KEY, null) || {}, sum = 0;
    Object.keys(bags).forEach(function (who) { sum += bags[who] && bags[who][name] || 0; });
    Object.keys(bank).forEach(function (pack) {
        if (/^items\d+$/.test(pack) && Array.isArray(bank[pack])) bank[pack].forEach(function (item) { if (item && item.name === name) sum += item.q || 1; });
    });
    return sum;
}

var witchShown = { at: 0, text: "" };

/** What the Witch's Cipher window shows: the round, the ingredients in stock and what the Trio is doing about them. */
function trioWitchPublish() {
    if (now() - witchShown.at < 3000) return;
    witchShown.at = now();
    var round = witchRound();
    if (!round) return;
    var gather = bossInterruptState && bossInterruptState.gather, day = character.witchcipher;
    var record = { id: round.id, start: round.start, gatherEnd: round.gather_end, end: round.end, possible: round.possible, mixes: round.mixes, cracks: round.cracks, cracked: round.cracked || null, board: (round.board || []).slice(-12),
        left: day && Number.isFinite(day.mixes_left) ? day.mixes_left : null, wanted: !!(CONFIG.joinLiveEvents && CONFIG.witchCipher), goal: WITCH_STOCK_PLENTY,
        gather: gather ? { name: gather, type: bossInterruptState.type, until: Math.min(round.gather_end, bossInterruptState.startedAt + WITCH_SPELL_MS) } : null,
        kinds: G.events.witchcipher.ingredients.map(function (entry) { return { name: entry[0], types: entry[1], stock: trioWitchStock(entry[0]) }; }) };
    var text = JSON.stringify(record);
    if (text === witchShown.text) return;
    witchShown.text = text;
    set("droid_trio_witch_v1", Object.assign(record, { at: now() }));
}

/** The monster to get an ingredient from: one the Trio beats safely, and of those the one that loses the most HP per minute, since that is what the chance follows. */
function trioWitchPrey(types, states) {
    var best = null, bestRate = 0;
    types.forEach(function (type) {
        var base = G.monsters[type], destination = base && isManualMonsterChoice(type) && findTrainingDestination(type);
        if (!destination || (CONFIG.neverAttackMonsterTypes || []).indexOf(type) !== -1 || monsterHuntTraitProblem(base) ||
            monsterHuntBarred(type)) return;
        var monster = monsterHuntPlanningMonster(type, null);
        if (!monster || !survivableCombat(monster, states, true)) return;
        var rate = monsterHuntEstimate({ type: type, c: 500 }, monster, states, destination).killsPerMinute * base.hp;
        if (rate > bestRate) { best = type; bestRate = rate; }
    });
    return best;
}

/**
 * While the Witch's ingredients drop, the Trio farms whichever is short, each once per round, and then goes back to its target. With the time left it goes
 * round once more for a supply, since the Merchant needs some for the rounds on other servers. It comes before Monster Hunts; the hunt in hand goes on afterwards.
 */
function trioWitchGather() {
    var round = witchRound();
    if (!round || !(round.gather_end - now() > 120000) || !CONFIG.joinLiveEvents || !CONFIG.witchCipher || now() < witchLookAt || typeof monsterHuntEstimate !== "function") return;
    witchLookAt = now() + 5000;
    if (witchVisited.round !== round.id) witchVisited = { round: round.id, kinds: {} };
    var all = G.events.witchcipher.ingredients.map(function (entry) { return { name: entry[0], types: entry[1], stock: trioWitchStock(entry[0]) }; }), goal = WITCH_STOCK_GOAL, mark = "";
    var wanted = function (kind) { return kind.stock < goal && !witchVisited.kinds[kind.name + mark]; };
    if (!all.some(wanted)) { goal = WITCH_STOCK_PLENTY; mark = "+"; }
    var short = all.filter(wanted).sort(function (a, b) { return a.stock - b.stock; });
    var ideal = short.length ? monsterHuntIdealStates() : {};
    if (!ideal.states) return;
    for (var i = 0; i < short.length; i++) {
        witchVisited.kinds[short[i].name + mark] = true;
        var type = trioWitchPrey(short[i].types, ideal.states);
        if (!type) continue;
        startBossInterrupt(type, false, "Witch's Cipher event: gathering " + ((G.items[short[i].name] || {}).name || short[i].name) + " from " + G.monsters[type].name + " for up to " + Math.round(WITCH_SPELL_MS / 60000) + " minutes.");
        if (!bossInterruptState) return;
        bossInterruptState.gather = short[i].name;
        bossInterruptState.gatherGoal = goal;
        trioActivity("targeting", "Witch's Cipher: getting " + (G.items[short[i].name] || {}).name + " (" + short[i].stock + " so far) from " + G.monsters[type].name + ".", "info");
        return;
    }
}

function trioWitchGatherTick() {
    var round = witchRound();
    if (!round || now() >= round.gather_end || !CONFIG.joinLiveEvents || !CONFIG.witchCipher || now() - bossInterruptState.startedAt > WITCH_SPELL_MS ||
        trioWitchStock(bossInterruptState.gather) >= (bossInterruptState.gatherGoal || WITCH_STOCK_GOAL) || nextTrioLiveEvent()) {
        resumeFromBossInterrupt();
        witchLookAt = 0;
    }
}

var trioEventRestUntil = {};

var trioEventAppearedAt = {};

var TRIO_EVENT_TRAVEL_MS = 65000;

var TRIO_EVENT_SPAWN_KEY = "droid_trio_event_spawn_v1";
var trioEventSpawns = null;

function trioEventSpawnAt(type) {
    if (!trioEventSpawns) trioEventSpawns = get(TRIO_EVENT_SPAWN_KEY) || {};
    var status = parent.S && parent.S[type];
    var published = status && !status.live && status.spawn ? new Date(status.spawn).getTime() : 0;
    var key = server.region + server.id + ":" + type;
    if (published && published !== trioEventSpawns[key]) {
        trioEventSpawns[key] = published;
        set(TRIO_EVENT_SPAWN_KEY, trioEventSpawns);
    }
    return trioEventSpawns[key] || 0;
}

/** Nothing protects the Reindeer, and others heal it from its first second: be there when it appears. */
function trioEventAboutToAppear(type) {
    var status = parent.S && parent.S[type];
    if (!status || status.live || !status.spawn || type !== "rudolph") return 0;
    var at = trioEventSpawnAt(type), left = at - now();
    return left > -10000 && left <= TRIO_EVENT_TRAVEL_MS && trioStaticBossDestination(type) ? at : 0;
}

function watchTrioLiveEvents(types) {
    types.forEach(function (type) {
        if (TRIO_RAID_BOSS_TYPES.indexOf(type) !== -1) trioWatchRaidHp(type);
        var up = !!trioLiveEvent(type), spawn = trioEventSpawnAt(type);
        if (up && !trioEventAppearedAt[type] && spawn && spawn <= now() + 2000 && now() - spawn < 1800000) trioEventAppearedAt[type] = spawn;
        if (!up) trioEventAppearedAt[type] = null;
        else if (trioEventAppearedAt[type] === undefined) trioEventAppearedAt[type] = 0;
        else if (trioEventAppearedAt[type] === null) trioEventAppearedAt[type] = now();
    });
}

function trioEventGuarded(type) {
    var effects = G.monsters[type] && G.monsters[type].s;
    var guard = effects && effects.fullguardx && Number(effects.fullguardx.ms) || 0;
    if (!guard || !trioEventAppearedAt[type]) return false;
    var status = parent.S && parent.S[type];
    if (status && status.max_hp && status.hp < status.max_hp * 0.8) return false;
    return now() < trioEventAppearedAt[type] + guard - TRIO_EVENT_TRAVEL_MS;
}

var trioGuardTold = {};

/** Says once per appearance why the Trio still farms while an event boss is up: his shield lets almost nothing through. */
function trioTellGuard(type) {
    var since = trioEventAppearedAt[type];
    if (trioGuardTold[type] === since) return;
    trioGuardTold[type] = since;
    var minutes = Math.max(1, Math.round((since + G.monsters[type].s.fullguardx.ms - now()) / 60000));
    trioActivity("targeting", G.monsters[type].name + " is up, but shielded for about " + minutes + " more min. The Trio leaves in time to be there when the shield ends.", "info");
}

/** Being attacked does not stop them: at a busy hunt something always bites, and they would never leave for an event. */
function nextTrioLiveEvent() {
    var types = TRIO_EASY_EVENT_TYPES.concat(enabledInterruptBossTypes());
    watchTrioLiveEvents(types);
    if (trioGrinchFirst()) types = ["grinch"];
    if (!CONFIG.joinLiveEvents) return null;
    if (combatFormationStates().length < trioQuorum("minimumCombatMembers") && !(types[0] === "grinch" && trioLiveEvent("grinch"))) return null;
    if (ratio(character.hp, character.max_hp) < CONFIG.minimumPullHpRatio) return null;
    for (var i = 0; i < types.length; i++) {
        if (now() >= (trioEventRestUntil[types[i]] || 0) && trioEventAboutToAppear(types[i])) return types[i];
        if (now() < (trioEventRestUntil[types[i]] || 0) || !trioLiveEvent(types[i])) continue;
        if (trioEventGuarded(types[i])) trioTellGuard(types[i]);
        else if (trioRaidUnderway(types[i])) return types[i];
    }
    return null;
}

/** Goes after a monster at once and remembers the target to come back to. `why` replaces the usual words in the log. */
function startBossInterrupt(bossType, isEvent, why) {
    var previousMode = monsterMode;
    var previousSelectedMonster = selectedMonster;
    var previousAutoTrial = autoTrial;
    if (isEvent) trioEventRestUntil[bossType] = now() + (TRIO_HOPPING_EVENT_TYPES.indexOf(bossType) === -1 ? CONFIG.liveEventRestMs : 5000);
    if (!applyMonsterMode(bossType, { skipRegroup: true, interrupt: true })) return;
    bossInterruptState = {
        type: bossType,
        event: isEvent === true,
        previousMode: previousMode,
        previousSelectedMonster: previousSelectedMonster,
        previousAutoTrial: previousAutoTrial,
        appearsAt: isEvent ? trioEventAboutToAppear(bossType) : 0,
        startedAt: now()
    };
    var bossName = (G.monsters[bossType] && G.monsters[bossType].name) || bossType;
    if (why) game_log(why, "orange");
    else if (isEvent) {
        game_log("Live event: " + bossName + (bossInterruptState.appearsAt ? " is about to appear" : " is up") + ", going there.", "orange");
        trioActivity("targeting", "Joining live event " + bossName +
            "; will resume the previous hunt afterward.", "info");
    } else {
        game_log("Auto-interrupt: " + bossName + " spotted, switching immediately to kill it.", "orange");
        trioActivity("targeting", "Auto-interrupt started for " + bossName +
            " in place; will resume the previous hunt afterward.", "info");
    }
    publishOwnState(ownState());
}

function resumeFromBossInterrupt(immediate) {
    var interrupt = bossInterruptState;
    bossInterruptState = null;
    var previousMode = (interrupt && interrupt.previousMode) || "auto";
    var bossName = interrupt &&
        ((G.monsters[interrupt.type] && G.monsters[interrupt.type].name) || interrupt.type);
    var resumeOptions = { skipRegroup: true };
    if (immediate) resumeOptions.finishActiveTarget = false;
    if (previousMode === "auto" && interrupt && interrupt.previousSelectedMonster) {
        resumeOptions.preserveSelectedMonster = interrupt.previousSelectedMonster;
    }
    if (!applyMonsterMode(previousMode, resumeOptions)) applyMonsterMode("auto", { skipRegroup: true });

    lastSelectionAt = now();
    if (previousMode === "auto" && interrupt && interrupt.previousAutoTrial &&
        interrupt.previousAutoTrial.monster === selectedMonster) {
        autoTrial = interrupt.previousAutoTrial;
    }
    game_log("Auto-interrupt finished" + (bossName ? " (" + bossName + ")" : "") +
        "; resuming the previous hunt.", "cyan");
    trioActivity("targeting", "Auto-interrupt cleared; hunt resumed.", "info");
    publishOwnState(ownState());
}

function acknowledgeMerchantDashboardControl(request, status, message) {
    var acknowledged = Object.assign({}, request, {
        handledAt: now(),
        handledBy: character.name,
        handlingStatus: status,
        handlingMessage: message
    });
    set(MERCHANT_TRIO_DASHBOARD_CONTROL_KEY, acknowledged);
    return acknowledged;
}

function applyMerchantDashboardControl() {
    if (typeof trioProcessCaracALJoinWarriorRequest === "function") {
        try { trioProcessCaracALJoinWarriorRequest(); } catch (error) {
            game_log("CaracAL Join Warrior request failed: " + (error && error.message || error), "orange");
        }
    }
    if (!trioLeads) return;
    var request;
    try { request = get(MERCHANT_TRIO_DASHBOARD_CONTROL_KEY); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) ||
        typeof request.id !== "string" || !request.id || request.id === lastMerchantDashboardControlId) return;
    if (request.wolfOwner && request.wolfOwner !== character.name) return;
    var timestamp = now();
    if (typeof request.requestedAt !== "number" || !Number.isFinite(request.requestedAt) ||
        request.requestedAt <= 0 || request.requestedAt > timestamp ||
        timestamp - request.requestedAt > 10 * 60 * 1000 && request.waiting !== true) return;
    if (["options", "hunt", "resetAutoTier", "metrics", "regroup"].indexOf(request.type) === -1) return;
    if (request.type === "options" && request.options !== undefined &&
        (!request.options || typeof request.options !== "object" || Array.isArray(request.options))) return;
    if (request.type === "hunt" && request.monsterMode !== undefined &&
        (typeof request.monsterMode !== "string" || !request.monsterMode)) return;
    if ((request.handlingStatus === "applied" || request.handlingStatus === "rejected") &&
        request.handledBy && typeof request.handledAt === "number" &&
        Number.isFinite(request.handledAt) && request.handledAt >= request.requestedAt &&
        request.handledAt <= timestamp) {
        lastMerchantDashboardControlId = request.id;
        return;
    }

    lastMerchantDashboardControlId = request.id;
    if (request.type === "options") {
        acceptSessionOptionSnapshot(request.options || {});
        acknowledgeMerchantDashboardControl(request, "applied", "Trio session options applied; hunt target unchanged.");
        if (typeof refreshTrioOptionInputs === "function") refreshTrioOptionInputs();
        if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
        publishOwnState(ownState());
        game_log("Merchant dashboard options applied to the Trio.", "green");
        trioActivity("system", "Merchant dashboard options applied.", "success");
    } else if (request.type === "hunt") {
        var recoveringFromDeath = deathProtectionPending || deathProtectionHold;
        if (!applyMonsterMode(request.monsterMode || "auto", {
            dashboardControlRequest: request,
            finishActiveTarget: !recoveringFromDeath && !regroupTravelPlan
        })) {
            acknowledgeMerchantDashboardControl(request, "rejected", "The requested hunt target is unavailable.");
            game_log("Merchant dashboard sent an unavailable hunt target.", "orange");
            return;
        }
        if (recoveringFromDeath && !regroupTravelPlan) beginRegroupTravel(selectedMonster);
        if (request.interruptBossTypes) setInterruptBossTypes(request.interruptBossTypes);
        var huntQueued = !!pendingMonsterModeChange;
        acknowledgeMerchantDashboardControl(request, huntQueued ? "queued" : "applied",
            huntQueued ? "Hunt change queued until the current target is finished." : "Trio hunt settings applied.");
        if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
        publishOwnState(ownState());
        game_log("Merchant dashboard hunt target applied to the Trio.", "green");
    } else if (request.type === "resetAutoTier") {
        if (typeof resetAutoTierProgression === "function") {
            resetAutoTierProgression();
            acknowledgeMerchantDashboardControl(request, "applied", "Auto Tier reset and target recalculated.");
            publishOwnState(ownState());
            game_log("Auto tier reset requested from CaracAL+.", "green");
        }
    } else if (request.type === "regroup") {
        var busy = character.rip ? "The leader is down." : character.cave || trioInArena() ? "Not possible inside the cave or the arena." :
            bossInterruptState ? "A boss fight is in progress." : regroupTravelPlan ? "The return trip is already underway." : !selectedMonster ? "No hunt target is chosen." : "";
        if (!busy) beginRegroupTravel(selectedMonster);
        acknowledgeMerchantDashboardControl(request, busy ? "rejected" : "applied", busy || "Returning to town before resuming the hunt.");
        publishOwnState(ownState());
    } else if (request.type === "metrics") {

        try {
            var metricsHost = typeof TRIO_METRICS_UI !== "undefined" ? TRIO_METRICS_UI : parent;
            var metricsToggle = metricsHost.__trioMetricsGraphsToggle;
            if (typeof metricsToggle !== "function" && typeof metricsHost.__trioMetricsGraphsStart === "function") {
                metricsHost.__trioMetricsGraphsStart();
                metricsToggle = metricsHost.__trioMetricsGraphsToggle;
            }
            if (typeof metricsToggle === "function") {
                metricsToggle();
                acknowledgeMerchantDashboardControl(request, "applied", "Trio metrics graphs toggled.");
                game_log("Trios Metrics opened on " + character.name + "'s screen (Merchant request).", "green");
            } else {
                game_log("Trios Metrics is still initializing; try again in a moment.", "orange");
            }
        } catch (_) { }
    }
}

var AUTO_FLIPBACK_BLOCK_MS = 2 * 60 * 60 * 1000;
var autoLastLeftTarget = null;
var autoLastLeftAt = 0;

function maybeReassessMonster() {
    if (!trioLeads) return;
    if (monsterMode !== "auto") return;
    if (pendingMonsterModeChange || activeWarriorTargetForModeChange()) return;
    if (regroupTravelPlan && now() - (regroupTravelPlan.startedAt || 0) > REGROUP_TRAVEL_MAX_AGE_MS) {
        regroupTravelPlan = null;
        publishOwnState();
    }
    if (regroupTravelPlan && regroupTravelPlan.target === selectedMonster &&
        (regroupTravelPlan.phase === "town" ||
            (regroupTravelPlan.phase === "travel" && now() - (regroupTravelPlan.releasedAt || 0) < REGROUP_TRAVEL_SETTLE_MS))) return;

    if (selectedMonster === "goo" && (character.level || 0) >= 20) {
        if (now() - autoStartupReadyCheckAt >= 1000) {
            autoStartupReadyCheckAt = now();
            autoStartupReadyCount = readyTrainingStates().length;
        }
        if (autoStartupReadyCount < trioQuorum("requiredReadyMembers")) {
            autoSafetyHold = true;
            return;
        }
    }

    var currentMonsterData = G.monsters[selectedMonster];
    var isTrivial = currentMonsterData && (currentMonsterData.xp || 0) < CONFIG.minMonsterXp;
    var needsAutoStart = !autoSelectionInitialized;

    if (now() - lastSelectionAt < 1000) return;
    if (autoTargetGoal !== "tracktrix" && !needsAutoStart && !isTrivial && now() - lastSelectionAt < CONFIG.reassessEveryMs) return;
    if (autoTargetGoal !== "tracktrix" && !needsAutoStart && !isTrivial && lastAutoTargetChangeAt &&
        now() - lastAutoTargetChangeAt < CONFIG.autoTargetChangeCooldownMs) return;

    var current = get_targeted_monster();
    if (!needsAutoStart && !isTrivial && current && !current.dead &&
        current.target && current.target !== character.name && isCurrentPartyMember(current.target)) return;

    lastSelectionAt = now();
    var proposedMonster = chooseTrainingMonster();
    var nextMonster = enforceAutoTierFloor(
        proposedMonster,
        readyTrainingStates(),
        proposedMonster !== selectedMonster && !hasMeasuredAutoPerformance(proposedMonster)
    );

    autoSafetyHold = !nextMonster;
    if (!nextMonster) return;
    if (nextMonster !== selectedMonster && !isTrivial && nextMonster === autoLastLeftTarget &&
        now() - autoLastLeftAt < AUTO_FLIPBACK_BLOCK_MS) return;
    if (nextMonster !== selectedMonster) {
        var previousMonster = selectedMonster;
        autoLastLeftTarget = previousMonster;
        autoLastLeftAt = now();
        selectedMonster = nextMonster;
        lastAutoTargetChangeAt = now();
        if (autoTargetGoal !== "tracktrix" && !measuredFarmRates(selectedMonster) && selectedMonster !== previousMonster) {
            autoTrial = { monster: selectedMonster, startedAt: now() };
            game_log("Auto trial started for " + G.monsters[selectedMonster].name + " (2 minutes).", "cyan");
            trioActivity("targeting", "Auto trial started for " + G.monsters[selectedMonster].name + " (2 minutes).", "info");
        }
        set(SELECTED_MONSTER_KEY, selectedMonster);
        game_log("Training target changed to " + G.monsters[selectedMonster].name + ".", "green");
        beginRegroupTravel(selectedMonster);
        trioActivity("targeting", "Auto target changed from " +
            ((G.monsters[previousMonster] && G.monsters[previousMonster].name) || previousMonster) + " to " +
            G.monsters[selectedMonster].name + ".", "success");
        if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
    }
}

function updateFightObservation() {
    if (!observedFight) return;
    var entity = get_entity(observedFight.id);
    if (entity && !entity.dead && entity.hp > 0) return;

    var elapsed = now() - observedFight.startedAt;
    if (!recordObservedKill(elapsed)) observedFight = null;
}

function observeFight(target) {
    if (target && target.mtype === "rudolph" && (G.monsters.rudolph || {}).rescue) return;
    if (!target || target.dead) return;
    if (observedFight && observedFight.id === target.id) return;
    observedFight = { id: target.id, mtype: target.mtype, startedAt: now() };
}

function chooseEasierMonster(options) {
    options = options || {};
    var states = readyTrainingStates();
    var current = monsterPlanningStats(selectedMonster) || monsterPlanningStats("goo");
    var choice = null;
    var bestRate = 0;

    for (var monsterType in G.monsters) {
        var monster = monsterPlanningStats(monsterType);
        if (!safeTrainingChoice(monsterType, states)) continue;
        if ((monster.hp || 1) >= (current.hp || 1)) continue;

        var seconds = estimatedKillSeconds(monster, states);
        if (seconds > CONFIG.preferredKillSeconds * 1.5) continue;
        var rate = autoTargetScore(monsterType, states);
        if (rate > bestRate) {
            bestRate = rate;
            choice = monsterType;
        }
    }
    return options.ignoreAutoTierFloor ? choice : enforceAutoTierFloor(choice || selectedMonster, states);
}

function regroupDuringDeathProtection() {
    if (typeof alIsStopped === "function" && alIsStopped()) return;
    if (isAtTownSpawn(character)) {
        holdTrioDeathTravel();
        return;
    }
    if (!regroupTravelPlan || regroupTravelPlan.phase !== "town" ||
        regroupTravelPlan.target !== selectedMonster) beginRegroupTravel(selectedMonster);
    handleRegroupTravel();
}

function applyPendingTrioDeathProtection() {
    if (!trioLeads || !deathProtectionPending || character.rip) return false;

    if (!deathProtectionHoldSince) deathProtectionHoldSince = now();
    if (now() - deathProtectionHoldSince > DEATH_PROTECTION_MAX_HOLD_MS) {
        var heldSeconds = Math.round((now() - deathProtectionHoldSince) / 1000);
        game_log("Death protection: released after " + heldSeconds +
            "s with no safer target or ready Trio; resuming current target.", "orange");
        trioActivity("targeting", "Death protection hold timed out after " + heldSeconds +
            "s; resuming the current target.", "warning");
        clearDeathProtectionPending();
        change_target(null);
        return false;
    }

    var states = readyTrainingStates();
    if (states.length < trioQuorum("minimumCombatMembers")) {
        regroupDuringDeathProtection();
        set_message("Death recovery: regrouping in town");
        return true;
    }

    var currentMode = monsterMode === "auto" || bossInterruptState ? "auto" : "manual";

    if (currentMode === "auto") {
        var easier = chooseEasierMonster({ ignoreAutoTierFloor: true });
        if (!easier || easier === selectedMonster) {
            regroupDuringDeathProtection();
            if (regroupTravelPlan && regroupTravelPlan.phase === "town" &&
                isAtTownSpawn(character) && trioRegroupedInTown(regroupTravelPlan)) {
                clearDeathProtectionPending();
                change_target(null);
                return false;
            }
            deathProtectionHold = true;
            autoSafetyHold = true;
            set_message("Death recovery: waiting for a safer target");
            return true;
        }

        if (monsterMode !== "auto") {
            applyMonsterMode("auto", {
                deathProtection: true,
                preserveSelectedMonster: easier
            });
        } else {
            var previousAutoTarget = selectedMonster;
            selectedMonster = easier;
            autoSelectionInitialized = true;
            autoTrial = autoTargetGoal === "tracktrix" || measuredFarmRates(easier) ? null : { monster: easier, startedAt: now() };
            lastAutoTargetChangeAt = now();
            leaderTargetId = null;
            observedFight = null;
            noSafeTargetSince = 0;
            set(SELECTED_MONSTER_KEY, selectedMonster);
            change_target(null);
            cancelSmartTravel();
            setCoordinatedHuntDestination(null);
            beginRegroupTravel(selectedMonster);
            game_log("Death protection: moving Auto from " +
                ((G.monsters[previousAutoTarget] && G.monsters[previousAutoTarget].name) || previousAutoTarget) +
                " to the easier target " +
                ((G.monsters[selectedMonster] && G.monsters[selectedMonster].name) || selectedMonster) + ".", "orange");
            trioActivity("targeting", "Death protection moved Auto to an easier target.", "warning");
            publishOwnState(ownState());
            if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
        }
        clearDeathProtectionPending();
        return true;
    }

    clearDeathProtectionPending();
    change_target(null);
    if (!regroupTravelPlan || regroupTravelPlan.target !== selectedMonster ||
        regroupTravelPlan.phase !== "town") beginRegroupTravel(selectedMonster);
    trioActivity("targeting", "Regrouping before returning to the selected manual hunt.", "info");
    return false;
}

function maybeDowngradeMissingTarget() {
    if (!trioLeads || monsterMode !== "auto" || selectedMonster === "goo") return;
    if (regroupTravelPlan && regroupTravelPlan.target === selectedMonster &&
        (regroupTravelPlan.phase === "town" ||
            (regroupTravelPlan.phase === "travel" && now() - (regroupTravelPlan.releasedAt || 0) < REGROUP_TRAVEL_SETTLE_MS))) return;
    if (travelPromise || movementIsBusy()) {
        noSafeTargetSince = 0;
        return;
    }

    var destination = findTrainingDestination(selectedMonster);
    if (!destination || destination.map !== character.map ||
        distance(character, destination) > 400) {
        noSafeTargetSince = 0;
        return;
    }

    if (!noSafeTargetSince) noSafeTargetSince = now();
    if (now() - noSafeTargetSince < 30000) return;

    trioActivity("targeting", "No safe " +
        ((G.monsters[selectedMonster] && G.monsters[selectedMonster].name) || selectedMonster) +
        " visible yet; keeping the Auto target and continuing to search.", "warning");
    noSafeTargetSince = now();
}

function trioSeasonalHold(monster) {
    if (monster.mtype === "snowman") return !!(monster.s && monster.s.fullguardx);
    return monster.mtype === "rudolph" && (G.monsters.rudolph || {}).rescue &&
        monster.max_hp > 0 && monster.hp >= monster.max_hp;
}

function monsterIsAttackable(monster, requireReady) {
    if (monster && trioSeasonalHold(monster)) return false;
    if (!monster || monster.type !== "monster" || !monster.id || monster.dead ||
        monster.visible === false || !(monster.hp > 0) ||
        !character.cave && !trioInGooBrawl() && monster !== clearingBystander && !currentCombatType(monster.mtype)) return false;
    if (typeof get_entity !== "function") return false;
    var liveMonster = get_entity(monster.id);
    if (!liveMonster || liveMonster !== monster || liveMonster.dead ||
        liveMonster.visible === false || !(liveMonster.hp > 0)) return false;
    if (!requireReady) return true;
    return typeof is_in_range === "function" && is_in_range(liveMonster, "attack") &&
        typeof can_attack === "function" && can_attack(liveMonster);
}

(function installTrioAttackPreflight() {
    if (globalThis.__trioAttackPreflightInstalled || typeof attack !== "function") return;
    var gameAttack = attack;
    attack = function (target) {
        if (target && target.type === "character" && trioInArena()) return gameAttack(target);
        if (!monsterIsAttackable(target, true)) {
            return Promise.resolve({ success: false, reason: "invalid_target" });
        }
        return gameAttack(target);
    };
    globalThis.__trioAttackPreflightInstalled = true;
})();

var leaderReach = {};

/** False for a monster behind walls that the leader cannot get at. Asked at most every three seconds per monster. */
function leaderCanReach(monster) {
    if (!trioLeads || character.cave || typeof __caracalALPathfind !== "function" || is_in_range(monster) || can_move_to(monster.x, monster.y)) return true;
    var known = leaderReach[monster.id], timestamp = now();
    if (known && timestamp - known.at < 3000) return known.reached;
    if (Object.keys(leaderReach).length > 40) leaderReach = {};
    var reached = true;
    try {
        reached = !!__caracalALPathfind({ map: character.map, in: character.in, x: character.real_x, y: character.real_y },
            { map: character.map, in: character.in, x: monster.x, y: monster.y },
            { speed: character.speed, useTown: false, exact: true, getWithin: Math.max(20, (character.range || 0) * 0.8) });
    } catch (_) { }
    leaderReach[monster.id] = { at: timestamp, reached: reached };
    return reached;
}

/** The hunted monster that a fighter who plays alone has already hurt and that comes after him. He finishes it before anything else. */
function trioHalfDone(monster) {
    return !!monster && trioLeads && TEAM.length === 1 && monster.type === "monster" && !monster.dead && !!monster.visible && monster.mtype === selectedMonster &&
        monster.target === character.name && monster.hp > 0 && monster.hp < monster.max_hp && distance(character, monster) <= (character.range || 0) + 200;
}

function monsterIsSafeToClaim(monster, expectedType) {
    if (!monsterIsAttackable(monster, false)) return false;
    expectedType = expectedType || selectedMonster;
    if (monster.mtype !== expectedType) return false;
    if (monster === trioHopperInSight()) return trioMayFight(monster);
    var definition = G.monsters[monster.mtype] || {};
    var liveMonster = liveMonsterCombatStats(monster);
    var configuredXp = typeof liveMonster.xp === "number" ? liveMonster.xp : (monster.xp || 0);
    var configuredAttack = typeof liveMonster.attack === "number" ? liveMonster.attack : (monster.attack || 0);
    if (monsterMode === "auto" && autoTargetGoal === "tracktrix" && autoSafetyHold) return false;
    if (monsterMode === "auto" && autoTargetGoal !== "tracktrix" && monster.mtype === "goo" && (character.level || 0) >= 20) return false;
    if (monsterMode === "auto" && autoTargetGoal !== "tracktrix" && configuredXp < CONFIG.minMonsterXp) return false;
    if (monsterMode === "auto" && configuredAttack > CONFIG.maxMonsterAttack) return false;
    if (!trioMayFight(monster)) return false;

    var states = combatFormationStates();
    var membersRequired = trioQuorum("minimumCombatMembers");

    if (states.length < membersRequired && monster.mtype !== "grinch") return false;
    if (typeof trioHalfDone === "function" && trioHalfDone(monster)) return true;
    if (typeof leaderCanReach === "function" && !leaderCanReach(monster)) return false;
    if (monster.target && isCurrentPartyMember(monster.target)) return true;

    if (!monster.target && CONFIG.healer && isTeammate(CONFIG.healer) &&
        configuredAttack > 0 && monster.mtype !== "rudolph") {
        var tank = null, healer = null;
        for (var i = 0; i < states.length; i++) {
            if (states[i].name === CONFIG.leader) tank = states[i];
            if (states[i].name === CONFIG.healer) healer = states[i];
        }
        if (tank && (!healer || healer.rip || healer.hp <= 0 || healer.map !== tank.map || healer.instance !== tank.instance ||
            Math.hypot(healer.x - tank.x, healer.y - tank.y) > ((G.skills.heal && G.skills.heal.range) || healer.range || 0))) {
            if (configuredAttack >= tank.hp * 0.15 || riskyPull(monster) ||
                (definition.cooperative && configuredAttack * (liveMonster.frequency || 1) >= tank.hp * 0.05)) return false;
        }
    }

    if (typeof monsterHuntOutOfTheWay === "function" && monsterHuntOutOfTheWay(monster)) return false;
    if (typeof trioOutsideField === "function" && trioOutsideField(monster)) return false;
    if (typeof monsterHuntTargetIsSafe === "function" && !monsterHuntTargetIsSafe(monster, liveMonster)) return false;
    if (manualTargetCanEngage(monster, states)) return true;

    if (monsterMode === "auto" && monster.mtype === selectedMonster) {

        return survivableCombat(liveMonster, states, false);
    }

    if (monsterMode === "auto" && (liveMonster.attack || 0) > CONFIG.maxMonsterAttack) return false;

    var exploratoryTrial = monsterMode === "auto" && autoTrial &&
        autoTrial.monster === monster.mtype;
    if (exploratoryTrial && autoTrialCanEngage(monster, states)) return true;
    return survivableCombat(liveMonster, states,
        monsterMode !== "auto" || exploratoryTrial);
}

function manualCombatWaitReason() {

    return "Waiting for " + selectedMonster;
}

function findNearbyCombatTarget(monsterType) {
    if (!monsterType) return null;

    if (typeof get_nearest_monster === "function") {

        var nearest;
        if (now() - lastTrioPathCheckAt >= CONFIG.targetPathCheckEveryMs) {
            lastTrioPathCheckAt = now();
            nearest = get_nearest_monster({ type: monsterType, path_check: true });
            if (nearest && monsterIsSafeToClaim(nearest, monsterType) &&
                monsterIsAttackable(nearest, true)) return nearest;
        }

        nearest = get_nearest_monster({ type: monsterType });
        if (nearest && monsterIsSafeToClaim(nearest, monsterType) &&
            monsterIsAttackable(nearest, true)) return nearest;
    }

    return null;
}

function urgentTeamThreat(excludeId) {
    var threat = null;
    var bestScore = Infinity;
    var warriorAnchor = trioVisiblePlayer(CONFIG.leader) || teamState[CONFIG.leader] || character;
    var merchant = CONFIG.merchant ? trioVisiblePlayer(CONFIG.merchant) : null;
    var merchantRescueRange = Math.max(CONFIG.courierServiceRange || 0, CONFIG.merchantRescueRange || 0);
    var threats = tickThreatEntities();
    for (var i = 0; i < threats.length; i++) {
        var candidate = threats[i];
        if (!candidate.visible) continue;
        if (excludeId && candidate.id === excludeId) continue;
        var protectsMerchant = candidate.target === CONFIG.merchant && merchant && merchant.visible &&
            merchant.map === character.map && (!merchant.in || !character.in || merchant.in === character.in) &&
            distance(character, merchant) <= merchantRescueRange;

        if (!currentCombatType(candidate.mtype) && !protectsMerchant) continue;
        if (!protectsMerchant && typeof trioOutsideField === "function" && trioOutsideField(candidate)) continue;

        var targetPriority = protectsMerchant ? 0 :
            (candidate.target === CONFIG.healer ? 1 :
                (candidate.target !== CONFIG.leader && isTeammate(candidate.target) ? 2 : 3));
        var score = targetPriority * 100000 + distance(warriorAnchor, candidate);
        if (score < bestScore) {
            bestScore = score;
            threat = candidate;
        }
    }
    return threat;
}
