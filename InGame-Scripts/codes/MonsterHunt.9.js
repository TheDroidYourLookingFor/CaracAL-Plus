(function checkMonsterHuntModules() {
    var required = [
        [76, "MonsterHuntCore", "monsterHuntSave"],
        [77, "MonsterHuntPlan", "monsterHuntChoose"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Monster hunt parts not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull / trioModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

/**
 * Daisy visits (the Warrior leads; Priest and Ranger join in for their own hunts)
 * Reasons that stop ANY visit (also turn-ins).
 */
function monsterHuntVisitBlockedReason() {
    if (!monsterHuntEnabled()) return "disabled";
    if (bossInterruptState) return "a boss fight is in progress";
    if (trioGrinchTrip()) return "the Trio is away for the Grinch";
    if (!setupComplete || maintenanceActive || scriptPaused || character.rip) return "busy";
    if (character.in && character.in !== character.map) return "in an instance";
    if (now() < monsterHuntRuntime.nextTripAt) return "cooling down";
    return null;
}

/**
 * Extra reasons that stop a visit from asking for NEW hunts (the Trio has to be able to act on them).
 * A visit that is only a turn-in does not need the Trio gathered yet: everybody meets at Daisy anyway.
 */
function monsterHuntRequestBlockedReason(ignoreFormation) {
    if (monsterMode === "auto" && !autoSelectionInitialized) return "no Auto target chosen yet";
    if (!ignoreFormation &&
        combatFormationStates().length < TEAM.length) {
        return "the Trio is not formed";
    }
    if (ratio(character.hp, character.max_hp) < MONSTER_HUNT_MIN_TRIP_HP_RATIO) return "recovering";
    if (autoSafetyHold) return "recovering";
    return null;
}

function monsterHuntEndVisit(cooldownMs) {
    var runtime = monsterHuntRuntime;
    runtime.visit = null;
    runtime.tripStartedAt = 0;
    runtime.tripVisitId = null;
    runtime.failures = 0;
    runtime.nextInteractAt = 0;
    runtime.nextEvalAt = 0;
    if (cooldownMs > 0) runtime.nextTripAt = now() + cooldownMs;
    monsterHuntPublishNow();
}

/**
 * True while another held hunt can be finished first: one trip to Daisy then pays for several. A finished hunt is only worth its
 * token until its own clock runs out, so five minutes stay in reserve.
 */
function monsterHuntNextOneFirst() {
    var runtime = monsterHuntRuntime;
    if (now() - (runtime.nextFirstAt || 0) >= 5000) {
        runtime.nextFirstAt = now();
        var best = monsterHuntChoose().best;
        runtime.nextFirst = !!best && monsterHuntTeamHoldings(true).every(function (holding) {
            return holding.c > 0 || holding.ms - best.verdict.estimate.totalSeconds * 1000 > MONSTER_HUNT_BANK_MARGIN_MS;
        });
        if (runtime.nextFirst) runtime.nextEvalAt = 0;
    }
    return runtime.nextFirst;
}

function monsterHuntMaybeStartVisit(wants) {
    var runtime = monsterHuntRuntime;
    var timestamp = now();
    var hasTurnin = wants.some(function (entry) { return entry.want === "turnin"; });

    var blocked = monsterHuntVisitBlockedReason();
    var requestBlock = null;
    if (!blocked) {
        requestBlock = monsterHuntRequestBlockedReason(hasTurnin);
        if (!hasTurnin && requestBlock) blocked = requestBlock;
    }
    if (!blocked && monsterHuntNextOneFirst()) blocked = "another hunt comes first";
    runtime.blockedReason = blocked || "";
    if (blocked) {
        runtime.wantSince = 0;
        return false;
    }

    var purpose = hasTurnin ? "turnin" : "request";
    var soonest = Infinity;
    monsterHuntTeamHoldings(true).forEach(function (holding) {
        if (holding.c <= 0) soonest = Math.min(soonest, holding.ms);
    });
    var urgent = purpose === "turnin" && soonest < 5 * 60 * 1000;
    if (!runtime.wantSince) runtime.wantSince = timestamp;
    var target = typeof get_targeted_monster === "function" ? get_targeted_monster() : null;
    var fighting = characterIsUnderAttack() || (target && !target.dead);
    if (fighting && !urgent && timestamp - runtime.wantSince < (hasTurnin ? MONSTER_HUNT_TURNIN_PATIENCE_MS : MONSTER_HUNT_FIGHT_PATIENCE_MS)) return false;
    runtime.wantSince = 0;

    runtime.visit = {
        id: character.name + "|" + timestamp,
        purpose: purpose,
        requests: !requestBlock,
        startedAt: timestamp,
        arrivedAt: 0,
        decideAt: 0
    };
    var names = monsterHuntNameList(wants.map(function (entry) { return entry.name; }));
    monsterHuntLog(purpose === "turnin" ?
        "Heading to Daisy to turn in finished hunts (" + names + ")." :
        "Heading to Daisy to ask for hunts (" + names + ").", "info");
    monsterHuntPublishNow();
    return true;
}

/** Members (other than this character) still expected to finish their business with Daisy. */
function monsterHuntPendingMembers(visit) {
    var states = freshTeamStates();
    var pending = [];
    TEAM.forEach(function (name) {
        if (name === character.name || monsterHuntIsSnubbed(name)) return;
        var state = monsterHuntStateOf(states, name);
        if (!state || !state.readyForParty || !state.monsterHunt) return;
        var want = state.monsterHunt.want;
        if (want === "turnin" || (want === "request" && visit.requests)) pending.push(name);
    });
    return pending;
}

/** Runs each tick while a visit is open.  Returns true to hold normal combat. */
function monsterHuntDriveVisit() {
    var runtime = monsterHuntRuntime;
    var visit = runtime.visit;
    var timestamp = now();

    if (!monsterHuntEnabled() || bossInterruptState) {
        cancelSmartTravel();
        monsterHuntEndVisit(0);
        return false;
    }

    var limit = visit.purpose === "turnin" ? MONSTER_HUNT_TURNIN_TIMEOUT_MS : MONSTER_HUNT_TRIP_TIMEOUT_MS;
    var approach = monsterHuntApproachDaisy(visit.startedAt, limit);
    if (approach === "timeout") {
        monsterHuntLog("The trip to Daisy took too long; giving up for now.", "warning", "orange");
        monsterHuntEndVisit(visit.purpose === "turnin" ? 30 * 1000 : 3 * 60 * 1000);
        return false;
    }
    if (approach === "attacked") {
        monsterHuntLog("Under attack on the way to Daisy; returning to normal combat.", "warning", "orange");
        monsterHuntEndVisit(30 * 1000);
        return false;
    }
    if (approach === "traveling") return true;

    if (!visit.arrivedAt) {
        visit.arrivedAt = timestamp;
        monsterHuntPublishNow();
    }
    var want = monsterHuntOwnWant(false);
    if (want === "request" && !visit.requests) want = null;
    if (want) {
        set_message("Talking to Daisy");
        monsterHuntInteract(want);
        return true;
    }
    var pending = monsterHuntPendingMembers(visit);
    if (pending.length && timestamp - visit.arrivedAt < MONSTER_HUNT_VISIT_WAIT_MS) {
        set_message("Waiting for " + monsterHuntNameList(pending) + " at Daisy");
        return true;
    }

    if (!visit.decideAt) visit.decideAt = timestamp;
    var choice = monsterHuntChoose();
    if (choice.transient && timestamp - visit.decideAt < MONSTER_HUNT_ASSESS_WINDOW_MS) {
        set_message("Judging hunts: " + choice.reason);
        return true;
    }
    if (choice.best) {
        monsterHuntActivate(choice.best, choice.groups.length);
    } else if (choice.groups.length && !choice.transient && !choice.blocked) {
        monsterHuntLog("None of the " + choice.groups.length + " held hunt" + (choice.groups.length === 1 ? "" : "s") +
            " can be finished safely in time. Normal farming continues until they expire.", "warning", "orange");
    }
    if (pending.length) {
        pending.forEach(function (name) { runtime.snubbed[name] = timestamp + 15 * 60 * 1000; });
        monsterHuntLog(monsterHuntNameList(pending) + " did not finish at Daisy; not waiting for " +
            (pending.length === 1 ? "that member" : "those members") + " for the next 15 minutes.", "warning");
    }
    monsterHuntEndVisit(pending.length ? 3 * 60 * 1000 : 0);
    return false;
}

/**
 * Idle: no pursuit and no visit.  Re-assess the hunts that are held (they may have been requested
 * before a reload, or become doable once the Trio is gathered) and start the best one.
 */
function monsterHuntMaybeEvaluate() {
    var runtime = monsterHuntRuntime;
    var timestamp = now();
    var held = monsterHuntTeamHoldings(true).filter(function (holding) { return holding.c > 0; }).map(function (holding) {
        return holding.name + ":" + holding.type;
    }).sort().join();
    if (held && held !== runtime.heldSeen) runtime.nextEvalAt = 0;
    runtime.heldSeen = held;
    if (timestamp < runtime.nextEvalAt) return;
    runtime.nextEvalAt = timestamp + 10000;
    if (bossInterruptState || trioGrinchTrip() || !setupComplete || maintenanceActive || scriptPaused || character.rip ||
        monsterMode === "auto" && !autoSelectionInitialized) return;
    var choice = monsterHuntChoose();
    if (choice.transient || choice.blocked) return;
    runtime.nextEvalAt = timestamp + MONSTER_HUNT_EVAL_INTERVAL_MS;
    if (choice.best) monsterHuntActivate(choice.best, choice.groups.length);
}

function monsterHuntWarriorStep() {
    var runtime = monsterHuntRuntime;
    var tracked = monsterHuntState.handled;

    if (tracked) {
        if (!monsterHuntEnabled()) {
            monsterHuntAbandon(tracked, "Monster hunts were switched off", false);
            return false;
        }
        monsterHuntWatch(tracked);
        return false;
    }
    monsterHuntReturnHome();
    if (runtime.visit) return monsterHuntDriveVisit();
    if (!monsterHuntEnabled()) {
        runtime.blockedReason = "disabled";
        runtime.wantSince = 0;
        return false;
    }
    var wants = monsterHuntTeamWants();
    if (wants.length && monsterHuntMaybeStartVisit(wants)) return monsterHuntDriveVisit();
    if (!wants.length) runtime.blockedReason = "";
    monsterHuntMaybeEvaluate();
    return false;
}

/**
 * Priest / Ranger: when the Warrior opens a Daisy visit and this character needs something from Daisy,
 * walk there and do it.  Returns true while this character is busy with that.
 */
function monsterHuntFollowerStep() {
    var runtime = monsterHuntRuntime;
    var timestamp = now();

    function stop() {
        if (runtime.tripStartedAt) {
            runtime.tripStartedAt = 0;
            runtime.tripVisitId = null;
            runtime.failures = 0;
            runtime.nextInteractAt = 0;
            cancelSmartTravel();
        }
        return false;
    }

    if (character.rip || !monsterHuntEnabled()) return stop();
    var leader = typeof freshWarriorState === "function" ? freshWarriorState() : null;
    var visit = leader && leader.monsterHunt && leader.monsterHunt.visit;
    if (!visit || !visit.id || leader.serverRegion !== server.region || leader.serverId !== server.id) return stop();

    var want = monsterHuntOwnWant(false);
    if (want === "request" && !visit.requests) want = null;
    if (!want) return stop();
    if (timestamp < runtime.nextTripAt) return false;

    if (runtime.tripVisitId !== visit.id) {
        runtime.tripStartedAt = timestamp;
        runtime.tripVisitId = visit.id;
        runtime.failures = 0;
        runtime.nextInteractAt = 0;
        monsterHuntLog(alShortName(character.name) + " heads to Daisy to " +
            (want === "turnin" ? "turn in a finished hunt." : "ask for a hunt."), "info");
    }
    var limit = want === "turnin" ? MONSTER_HUNT_TURNIN_TIMEOUT_MS : MONSTER_HUNT_TRIP_TIMEOUT_MS;
    var approach = monsterHuntApproachDaisy(runtime.tripStartedAt, limit);
    if (approach === "timeout" || approach === "attacked") {
        runtime.nextTripAt = timestamp + (approach === "timeout" ? 3 * 60 * 1000 : 30 * 1000);
        monsterHuntLog(alShortName(character.name) + " could not reach Daisy (" +
            (approach === "timeout" ? "took too long" : "under attack") + ").", "warning");
        return stop();
    }
    if (approach === "traveling") return true;
    set_message("Talking to Daisy");
    monsterHuntInteract(want);
    return true;
}

/** On the way past Daisy a finished hunt is turned in and a new one asked for, without stopping: she only has to be in reach. */
function monsterHuntPassDaisy() {
    var runtime = monsterHuntRuntime;
    if (runtime.visit || runtime.tripStartedAt || bossInterruptState || trioGrinchTrip() || !setupComplete || scriptPaused || maintenanceActive || !monsterHuntAtDaisy()) return;
    var want = monsterHuntOwnWant(true);
    if (want) monsterHuntInteract(want);
}

function monsterHuntStep() {
    var runtime = monsterHuntRuntime;
    var timestamp = now();
    if (timestamp < runtime.faultUntil) return false;
    if (timestamp - runtime.lastStepAt < MONSTER_HUNT_TICK_MS) return runtime.holding;
    runtime.lastStepAt = timestamp;
    runtime.holding = false;
    if (character.rip) {
        if (runtime.visit || runtime.tripStartedAt) {
            runtime.visit = null;
            runtime.tripStartedAt = 0;
            runtime.tripVisitId = null;
        }
        return false;
    }
    monsterHuntPassDaisy();
    runtime.holding = trioLeads ? monsterHuntWarriorStep() : monsterHuntFollowerStep();
    monsterHuntNoteIdle();
    return runtime.holding;
}

/**
 * Called from mainLoop() (TrioMovement.5) after the regroup handler.  Returns true when this
 * character is busy with Daisy and normal targeting/combat must be skipped this tick.
 */
function handleMonsterHuntTrip() {
    try {
        return monsterHuntStep();
    } catch (error) {
        var runtime = monsterHuntRuntime;
        runtime.faults++;
        runtime.faultUntil = now() + 30000;
        runtime.holding = false;
        runtime.visit = null;
        runtime.tripStartedAt = 0;
        runtime.tripVisitId = null;
        if (typeof game_log === "function") {
            game_log("Monster Hunt module error (paused 30s): " + (error && (error.message || error)), "orange");
        }
        return false;
    }
}

function monsterHuntPhase() {
    var runtime = monsterHuntRuntime;
    var tracked = monsterHuntState.handled;
    if (!monsterHuntEnabled() && !tracked) return "off";
    if (trioLeads) {
        if (tracked) return "hunting";
        var visit = runtime.visit;
        if (visit) {
            if (visit.decideAt) return "assess";
            if (visit.arrivedAt) return "daisy";
            return visit.purpose === "turnin" ? "turnin" : "travel";
        }
    } else if (runtime.tripStartedAt) {
        return "travel";
    }
    return monsterHuntOwnHunt() ? "holding" : "idle";
}

/**
 * Compact snapshot for ownState().  EVERY member publishes its own hunt and what it wants from Daisy so
 * the Warrior can choose between the three; the Warrior adds the visit / pursuit / assessment details.
 * (Must not call ownState() / freshTeamStates(): this runs inside them.)
 */
function monsterHuntPublicState() {
    var runtime = monsterHuntRuntime;
    var tracked = monsterHuntState.handled;
    var stats = monsterHuntState.stats;
    var hunt = monsterHuntOwnHunt();
    var timestamp = now();
    if (!runtime.sessionStartedAt) runtime.sessionStartedAt = timestamp;
    var state = {
        enabled: monsterHuntEnabled(),
        phase: monsterHuntPhase(),
        want: monsterHuntOwnWant(true),
        hunt: hunt ? {
            type: hunt.type,
            c: hunt.c,
            ms: Math.round(hunt.ms),
            sn: hunt.sn,
            at: timestamp
        } : null,
        type: hunt ? hunt.type : null,
        name: hunt ? monsterHuntMonsterName(hunt.type) : null,
        remaining: hunt ? hunt.c : 0,
        total: tracked && hunt && tracked.type === hunt.type ? tracked.initialCount : (hunt ? hunt.c : 0),
        msLeft: hunt ? Math.round(hunt.ms) : 0,
        decision: tracked ? tracked.decision : null,
        reason: tracked ? tracked.reason : "",
        blocked: runtime.blockedReason || "",
        tokens: stats.tokens,
        completed: stats.completed,
        skipped: stats.skipped,
        abandoned: stats.abandoned,
        expired: stats.expired,
        sessionCompleted: runtime.sessionCompleted || 0,
        sessionStartedAt: runtime.sessionStartedAt
    };
    if (trioLeads) {
        var visit = runtime.visit;
        state.visit = visit ? {
            id: visit.id,
            purpose: visit.purpose,
            requests: !!visit.requests,
            startedAt: visit.startedAt,
            arrived: !!visit.arrivedAt,
            at: timestamp
        } : null;
        state.pursuit = tracked ? {
            type: tracked.type,
            name: monsterHuntMonsterName(tracked.type),
            holders: tracked.holders.slice(),
            careful: monsterHuntOneAtATime(),
            remaining: tracked.lastCount,
            total: tracked.initialCount,
            since: tracked.activatedAt || 0
        } : null;
        state.siege = siegeHunt();
        state.caveFirst = caveComesFirst();
        state.options = runtime.lastChoice;
        var teamTokens = stats.tokens;
        TEAM.forEach(function (name) {
            if (name === character.name) return;
            var other = teamState[name];
            if (other && other.monsterHunt && Number.isFinite(other.monsterHunt.tokens)) {
                teamTokens += other.monsterHunt.tokens;
            }
        });
        state.teamTokens = teamTokens;
    }
    return state;
}
