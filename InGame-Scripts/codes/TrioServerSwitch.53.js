function joinWarriorServerNow() {
    var leader = freshWarriorState() || get(WARRIOR_STATE_KEY);
    if (!leader || !leader.serverRegion || !leader.serverId) {
        game_log("No recent local Warrior server heartbeat was found.", "orange");
        return;
    }

    if (server.region === leader.serverRegion && server.id === leader.serverId) {
        game_log("Already on the Warrior's server.", "green");
        return;
    }

    game_log(
        "Joining the Warrior on " + leader.serverRegion + " " + leader.serverId + ".",
        "orange"
    );
    change_server(leader.serverRegion, leader.serverId);
}

function trioProcessCaracALJoinWarriorRequest() {
    if (!character || !CONFIG ||
        [CONFIG.warrior, CONFIG.priest, CONFIG.ranger].indexOf(character.name) === -1) return;
    var key = alStorageKey(character.name, "Trio", "joinWarriorServerRequest",
        "droid_trio_join_warrior_v1_" + character.name);
    var request = null;
    try { request = get(key); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) || request.handledAt ||
        request.source !== "CaracAL+" || typeof request.id !== "string" || !request.id || request.id.length > 120) return;
    var requestedAt = Number(request.requestedAt) || 0;
    if (!requestedAt || now() - requestedAt > 120000 || requestedAt > now() + 30000) return;

    request.handledAt = now();
    request.handledBy = character.name;
    request.ok = true;
    request.message = "" + character.name + " is joining the Warrior's server.";
    try { set(key, request); } catch (_) { return; }
    joinWarriorServerNow();
}

/**
 * Merchant PONTY sweeps are intentionally Merchant-only.  All CaracAL
 * characters share the same localStorage, so the Trio can see this durable
 * state while the Merchant reconnects between servers.  During the sweep the
 * Trio must use the Warrior's recorded home server instead of chasing the
 * Warrior's transient live server (and must not consume an older coordinated
 * switch request left in the shared store).
 */
function trioMerchantPontySweepState() {
    try {
        if (!CONFIG || !CONFIG.merchant || typeof alStorageKey !== "function" ||
            typeof get !== "function") return null;
        var key = alStorageKey(
            CONFIG.merchant,
            "MerchantPontyServerCycle",
            "state",
            "droid_merchant_ponty_server_cycle_v1_" + CONFIG.merchant
        );
        var state = get(key);
        if (!state || state.version !== 1 || !state.phase || !state.startedAt) return null;
        var age = now() - Number(state.startedAt);
        if (age < 0 || age > 30 * 60 * 1000) return null;
        return state;
    } catch (error) {
        return null;
    }
}

function trioMerchantPontySweepHome(leader) {
    if (!leader || typeof homeServerSyncTarget !== "function") return null;
    try {
        return homeServerSyncTarget(leader);
    } catch (error) {
        return null;
    }
}

function trioServerSwitchRequestClockValid(request, timestamp) {
    return !!(request && typeof request.requestedAt === "number" && Number.isFinite(request.requestedAt) &&
        request.requestedAt > 0 && request.requestedAt <= timestamp &&
        timestamp - request.requestedAt <= CONFIG.merchantServerSwitchMaxWaitMs &&
        (request.switchAt === undefined || request.switchAt === null ||
        (typeof request.switchAt === "number" && Number.isFinite(request.switchAt) && request.switchAt >= request.requestedAt)));
}

function recentServerSwitchRequest() {
    if (trioMerchantPontySweepState()) return null;
    var request = get(SERVER_SWITCH_KEY);
    if (!request || request.owner !== CONFIG.warrior || !request.region || !request.id ||
        !request.commandId || !trioServerSwitchRequestClockValid(request, now())) return null;
    return request;
}

function serverSwitchExpectedNames() {
    var names = TEAM.slice();

    var courier = freshCourierState(CONFIG.merchantServerSwitchStateMaxAgeMs);
    if (CONFIG.merchant && courier && courier.merchant === CONFIG.merchant) names.push(CONFIG.merchant);
    return names;
}

function publishServerSwitchAck(request, ready) {
    set(serverSwitchAckKey(character.name), {
        name: character.name,
        commandId: request.commandId,
        ready: !!ready,
        updatedAt: now()
    });
    lastServerSwitchAckAt = now();
}

function allServerSwitchAcksReady(request) {
    return serverSwitchReadyCount(request) === serverSwitchExpectedNames().length;
}

function serverSwitchReadyCount(request) {
    var count = 0;
    serverSwitchExpectedNames().forEach(function (name) {
        var ack = get(serverSwitchAckKey(name));
        if (ack && ack.name === name && ack.commandId === request.commandId &&
            ack.ready === true && typeof ack.updatedAt === "number" && Number.isFinite(ack.updatedAt) &&
            ack.updatedAt > 0 && ack.updatedAt >= request.requestedAt && ack.updatedAt <= now() &&
            now() - ack.updatedAt < CONFIG.merchantServerSwitchStateMaxAgeMs) count++;
    });
    return count;
}

function serverSwitchRoleDelay() {
    if (role === "priest") return 750;
    if (role === "ranger") return 1500;
    if (role === "rogue") return 2250;
    return 0;
}

function serverSwitchActivityIsClear() {
    return !movementIsBusy() &&
        !characterHasQueuedAction() && !characterHasChannelledAction() &&
        !clientHasPendingMaintenanceConflict();
}

function prepareForServerSwitch(request) {
    preparedServerSwitchId = request.commandId;
    preparedServerSwitchReady = false;
    leaderTargetId = null;
    observedFight = null;
    noSafeTargetSince = 0;
    change_target(null);
    cancelSmartTravel();

    if (is_moving(character) && !is_transporting(character)) {
        var stopResult = trioStop("move");
        if (stopResult && stopResult.catch) stopResult.catch(function () {});
    }
    publishServerSwitchAck(request, false);
    set_message("Preparing server switch");
}

function handlePendingServerSwitch() {
    var request = recentServerSwitchRequest();
    if (!request) {
        preparedServerSwitchId = null;
        preparedServerSwitchReady = false;
        return false;
    }

    if (request.cancelled) {
        if (preparedServerSwitchId === request.commandId) {
            game_log("Server switch cancelled because the trio did not become idle.", "orange");
        }
        preparedServerSwitchId = null;
        preparedServerSwitchReady = false;
        serverChangeRequested = false;
        return false;
    }

    if (server.region === request.region && server.id === request.id) {
        if (acknowledgedServerSwitchId !== request.commandId || now() - lastServerSwitchAckAt > 2000) {
            publishServerSwitchAck(request, true);
            acknowledgedServerSwitchId = request.commandId;
        }
        preparedServerSwitchId = null;
        preparedServerSwitchReady = false;
        serverChangeRequested = false;
        return false;
    }

    if (preparedServerSwitchId !== request.commandId) prepareForServerSwitch(request);

    var ready = serverSwitchActivityIsClear();
    if (ready !== preparedServerSwitchReady || now() - lastServerSwitchAckAt > 2000) {
        preparedServerSwitchReady = ready;
        publishServerSwitchAck(request, ready);
    }
    set_message(ready ? "Ready to switch server" : "Stopping before server switch");

    if (role === "warrior" && !request.switchAt) {
        if (allServerSwitchAcksReady(request)) {
            request.switchAt = now() + 1000;
            set(SERVER_SWITCH_KEY, request);
            game_log("All three characters are idle; switching servers.", "green");
        } else if (now() - request.requestedAt > CONFIG.merchantServerSwitchGraceMs) {
            request.cancelled = true;
            set(SERVER_SWITCH_KEY, request);
        }
        return true;
    }

    if (!request.switchAt || !ready || now() < request.switchAt + serverSwitchRoleDelay()) return true;
    if (!serverChangeRequested) {
        serverChangeRequested = true;
        game_log("Switching to " + request.region + " " + request.id + ".", "orange");
        change_server(request.region, request.id);
    }
    return true;
}

function availableTrioServers() {
    var result = [];
    try {
        var liveServers = typeof get_servers === "function" ? (get_servers() || []) : [];
        liveServers.forEach(function (entry) {
            if (!entry || !entry.region || !entry.name) return;
            result.push(entry);
        });
    } catch (error) {
        game_log("The live server list is not available yet.", "orange");
    }
    result.sort(function (a, b) {
        var aKey = a.region + " " + a.name;
        var bKey = b.region + " " + b.name;
        return aKey < bKey ? -1 : (aKey > bKey ? 1 : 0);
    });
    return result;
}

function requestTrioServerSwitch(region, id) {
    if (role !== "warrior") return false;
    var match = null;
    availableTrioServers().forEach(function (entry) {
        if (entry.region === region && entry.name === id) match = entry;
    });
    if (!match) return false;
    if (server.region === region && server.id === id) return "current";

    var request = {
        owner: CONFIG.warrior,
        region: region,
        id: id,
        requestedAt: now(),
        commandId: character.name + ":" + now() + ":" + region + ":" + id,
        switchAt: null,
        cancelled: false
    };
    set(SERVER_SWITCH_KEY, request);
    publishOwnState(ownState());
    handlePendingServerSwitch();
    game_log("Stopping the trio before moving to " + region + " " + id + ".", "orange");
    return true;
}

/** The followers go where the Warrior is, so during a Ponty sweep he has to be on the home server himself. */
function warriorHoldsHomeServer() {
    if (!trioMerchantPontySweepState()) return true;
    var home = typeof homeServerSyncOwnHome === "function" ? homeServerSyncOwnHome() : null;
    if (!home || !home.region || !home.id || (server.region === home.region && server.id === home.id)) {
        serverChangeRequested = false;
        return true;
    }
    set_message("Returning to the home server");
    if (!serverChangeRequested) {
        serverChangeRequested = true;
        game_log("Merchant is checking Ponty elsewhere; returning to " + home.region + " " + home.id + ".", "orange");
        change_server(home.region, home.id);
    }
    return false;
}

function ensureWarriorServer() {
    if (role === "warrior") return warriorHoldsHomeServer();

    var leader = freshWarriorState();
    if (!leader) {
        set_message("Waiting for Warrior");
        return false;
    }

    if (CONFIG.autoJoinWarriorServer && typeof ensureHomeServerWithWarrior === "function") {
        var homeStatus = ensureHomeServerWithWarrior(leader, true, "Trio member");
        if (!homeStatus.ready) {
            set_message(homeStatus.message || "Matching Warrior home server");
            return false;
        }
    }

    var pontySweep = trioMerchantPontySweepState();
    var pontyHome = pontySweep ? trioMerchantPontySweepHome(leader) : null;
    var switchRequest = pontySweep ? null : recentServerSwitchRequest();
    if (switchRequest && switchRequest.cancelled) switchRequest = null;
    var targetRegion = switchRequest ? switchRequest.region :
        (pontyHome ? pontyHome.region : leader.serverRegion);
    var targetId = switchRequest ? switchRequest.id :
        (pontyHome ? pontyHome.id : leader.serverId);

    if (targetRegion && targetId &&
        (server.region !== targetRegion || server.id !== targetId)) {
        set_message(pontySweep ? "Holding the Trio on its home server" : "Joining Warrior server");

        if ((switchRequest || CONFIG.autoJoinWarriorServer) && !serverChangeRequested) {
            serverChangeRequested = true;
            game_log(
                pontySweep ?
                    "Merchant is checking Ponty elsewhere; returning the Trio to its home server." :
                    "Switching from " + server.region + " " + server.id +
                    " to the Warrior on " + targetRegion + " " + targetId + ".",
                "orange"
            );
            change_server(targetRegion, targetId);
        }
        return false;
    }

    serverChangeRequested = false;
    return true;
}

function applyScriptPaused(nextPaused) {
    nextPaused = !!nextPaused;
    if (scriptPaused === nextPaused) return false;
    scriptPaused = nextPaused;

    if (scriptPaused) {
        leaderTargetId = null;
        observedFight = null;
        noSafeTargetSince = 0;
        change_target(null);
        cancelSmartTravel();
        if (is_moving(character) && !is_transporting(character)) {
            var stopResult = trioStop("move");
            if (stopResult && stopResult.catch) stopResult.catch(function () {});
        }
        set_message("Paused");
    }

    if (typeof refreshDashboardControls === "function") refreshDashboardControls();
    return true;
}

function toggleTrioPause() {
    if (role !== "warrior") {
        game_log("Use PLAY/PAUSE on the Warrior; it controls the whole trio.", "gray");
        return;
    }

    applyScriptPaused(!scriptPaused);
    publishOwnState(ownState());
    game_log(scriptPaused ? "Trio automation paused." : "Trio automation resumed.",
        scriptPaused ? "orange" : "green");
    trioActivity("system", scriptPaused ? "Trio automation paused." : "Trio automation resumed.",
        scriptPaused ? "warning" : "success");
}

function syncFromWarrior() {
    if (role === "warrior") return null;
    var leader = freshWarriorState();
    if (!leader) {
        if (!leaderLossSince) {
            leaderLossSince = now();
            cancelSmartTravel();
            leaderTargetId = null;
            setPrivateCombatTarget(null);
        }
        var lostFor = now() - leaderLossSince;
        if (now() - lastLeaderLossLogAt >= 15000) {
            lastLeaderLossLogAt = now();
            trioActivity("party", lostFor >= CONFIG.leaderLossEscalationMs ?
                "Warrior heartbeat remains stale beyond the escalation threshold; follower remains safely paused." :
                "Warrior heartbeat is stale; pausing follower combat until it recovers.", "warning");
        }
        return null;
    }

    if (leaderLossSince) {
        trioActivity("party", "Warrior heartbeat recovered after " +
            Math.round((now() - leaderLossSince) / 1000) + "s.", "success");
        leaderLossSince = 0;
        leaderRecoveryStartedAt = 0;
        lastLeaderLossLogAt = 0;
    }

    if (leader.rip || !(leader.hp > 0)) {
        leaderTargetId = null;
        setPrivateCombatTarget(null);
        return leader;
    }

    acceptSessionOptionSnapshot(leader.sessionOptions);
    var previousMonsterMode = monsterMode;
    var previousSelectedMonster = selectedMonster;
    var previousAutoTargetGoal = autoTargetGoal;
    monsterMode = leader.monsterMode || "auto";
    if (typeof leader.autoTargetGoal === "string") autoTargetGoal = normalizeAutoTargetGoal(leader.autoTargetGoal);
    applyScriptPaused(!!leader.scriptPaused);
    sharedRegroupTravelPlan = leader.travelPlan || null;

    if (leader.readyForParty && leader.selectedMonster) {
        selectedMonster = leader.selectedMonster;
        bossFallbackMonster = leader.bossFallbackMonster || null;
        leaderTargetId = leader.targetId || null;
        if (monsterMode !== previousMonsterMode || selectedMonster !== previousSelectedMonster || autoTargetGoal !== previousAutoTargetGoal) {
            if (typeof refreshTrioHuntPanel === "function") refreshTrioHuntPanel();
        }
    }
    return leader;
}

function handleLeaderLossRecovery(leader) {
    if (role === "warrior" || leader || !leaderLossSince) return false;
    var lostFor = now() - leaderLossSince;
    if (lostFor < CONFIG.leaderLossEscalationMs) return false;

    if (!leaderRecoveryStartedAt) {
        leaderRecoveryStartedAt = now();
        cancelSmartTravel();
        try {
            var mainSpawn = [41, -71];
            var mainMap = G.maps && G.maps.main;
            if (mainMap && mainMap.spawns && mainMap.spawns[0]) mainSpawn = mainMap.spawns[0];
            var request = smart_move({
                map: "main", x: mainSpawn[0], y: mainSpawn[1]
            });
            Promise.resolve(request).catch(function (error) {
                trioActivity("party", "Follower recovery travel failed: " +
                    (error && (error.reason || error.message) || "unknown error"), "error");
            });
        } catch (error) {
            trioActivity("party", "Follower recovery could not start: " +
                (error && (error.reason || error.message) || "unknown error"), "error");
        }
        trioActivity("party", "Warrior remains unavailable; returning follower to main town.", "warning");
    }
    set_message("Warrior lost - returning to town");
    return true;
}

function on_party_invite(name) {
    if (readyForParty() && name === CONFIG.warrior) accept_party_invite(name);
}

function on_party_request(name) {
    var state = get(teamStateKey(name));
    if (role === "warrior" && readyForParty() && isTeammate(name) &&
        state && state.readyForParty) accept_party_request(name);
}

function inviteConfiguredMerchant(party, activeCharacters) {
    if (role !== "warrior" || CONFIG.inviteMerchantToParty === false || !CONFIG.merchant || trioCaveUnderway()) return;
    if (party && party[CONFIG.merchant]) return;
    if (now() - lastMerchantInviteAt < Math.max(5000, CONFIG.merchantInviteRetryMs || 30000)) return;

    if (!(activeCharacters[CONFIG.merchant] || trioVisiblePlayer(CONFIG.merchant))) return;
    lastMerchantInviteAt = now();
    send_party_invite(CONFIG.merchant);
    game_log("Invited " + CONFIG.merchant + " to the trio party for mluck support.", "cyan");
    trioActivity("supplies", "Invited " + CONFIG.merchant + " to the party for mluck support.", "info");
}

function maintainParty() {
    if (!readyForParty()) return;
    var activeCharacters = trioActiveCharacters();

    if (role === "warrior") {
        var party = currentPartyMembership();
        inviteConfiguredMerchant(party, activeCharacters);
        TEAM.forEach(function (name) {
            var state = get(teamStateKey(name));
            if (name !== character.name && !party[name] && state && state.readyForParty &&
                (activeCharacters[name] || trioVisiblePlayer(name))) {
                if (now() - (lastPartyInviteAt[name] || 0) >=
                    Math.max(10000, CONFIG.partyInviteRetryMs || 30000)) {
                    lastPartyInviteAt[name] = now();
                    send_party_invite(name);
                }
            }
        });
    } else {
        var leader = freshWarriorState();
        if (character.party !== CONFIG.warrior && leader && leader.readyForParty &&
            (activeCharacters[CONFIG.warrior] || trioVisiblePlayer(CONFIG.warrior))) {
            if (now() - lastPartyRequestAt >= Math.max(10000, CONFIG.partyInviteRetryMs || 30000)) {
                lastPartyRequestAt = now();
                send_party_request(CONFIG.warrior);
            }
        }
    }
}
