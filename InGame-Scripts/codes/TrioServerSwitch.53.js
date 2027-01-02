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
        !isTeammate(character.name)) return;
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
    if (!request || request.owner !== CONFIG.leader || !request.region || !request.id ||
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
    return Math.max(0, TEAM.indexOf(character.name)) * 750;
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

    if (trioLeads && !request.switchAt) {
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
    if (!trioLeads) return false;
    var match = null;
    availableTrioServers().forEach(function (entry) {
        if (entry.region === region && entry.name === id) match = entry;
    });
    if (!match) return false;
    if (server.region === region && server.id === id) return "current";

    var request = {
        owner: CONFIG.leader,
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
    if (trioGrinchTrip() || !trioMerchantPontySweepState()) return true;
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
    if (trioLeads) return warriorHoldsHomeServer();

    var trip = trioGrinchTrip();
    if (trip && (server.region !== trip.region || server.id !== trip.id)) {
        set_message("Going to " + trip.region + " " + trip.id + " for the Grinch");
        if (!serverChangeRequested) {
            serverChangeRequested = true;
            change_server(trip.region, trip.id);
        }
        return false;
    }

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

    var pontySweep = trip ? null : trioMerchantPontySweepState();
    var pontyHome = pontySweep ? trioMerchantPontySweepHome(leader) : null;
    var switchRequest = pontySweep ? null : recentServerSwitchRequest();
    if (switchRequest && switchRequest.cancelled) switchRequest = null;
    var targetRegion = switchRequest ? switchRequest.region :
        (pontyHome ? pontyHome.region : leader.serverRegion);
    var targetId = switchRequest ? switchRequest.id :
        (pontyHome ? pontyHome.id : leader.serverId);

    if (targetRegion && targetId &&
        (server.region !== targetRegion || server.id !== targetId)) {
        if (trip && !switchRequest) {
            set_message("Waiting for Warrior");
            return false;
        }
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
    if (!trioLeads) {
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
    if (trioLeads) return null;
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
    if (trioLeads || leader || !leaderLossSince) return false;
    var lostFor = now() - leaderLossSince;
    if (lostFor < CONFIG.leaderLossEscalationMs) return false;

    if (!leaderRecoveryStartedAt) {
        leaderRecoveryStartedAt = now();
        cancelSmartTravel();
        try {
            var mainSpawn = [41, -71];
            var mainMap = G.maps && G.maps.main;
            if (mainMap && mainMap.spawns && mainMap.spawns[0]) mainSpawn = mainMap.spawns[0];
            var request = trioServiceTravel({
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
    var group = typeof trioGroupInvited === "function" ? trioGroupInvited(name) : null;
    if (group !== null) { if (group) accept_party_invite(name); return; }
    if (readyForParty() && name === CONFIG.leader) accept_party_invite(name);
}

function on_party_request(name) {
    if (typeof trioGroupActive === "function" && trioGroupActive()) return;
    var state = get(teamStateKey(name));
    if (trioLeads && readyForParty() && isTeammate(name) &&
        state && state.readyForParty) accept_party_request(name);
}

function inviteConfiguredMerchant(party, activeCharacters) {
    if (!trioLeads || CONFIG.inviteMerchantToParty === false || !CONFIG.merchant || trioCaveUnderway()) return;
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
    if (typeof trioGroupParty === "function" && trioGroupParty()) return;
    var activeCharacters = trioActiveCharacters();

    if (trioLeads) {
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
        if (character.party !== CONFIG.leader && leader && leader.readyForParty &&
            (activeCharacters[CONFIG.leader] || trioVisiblePlayer(CONFIG.leader))) {
            if (now() - lastPartyRequestAt >= Math.max(10000, CONFIG.partyInviteRetryMs || 30000)) {
                lastPartyRequestAt = now();
                send_party_request(CONFIG.leader);
            }
        }
    }
}

var GRINCH_LIST_URL = "https://aldata.earthiverse.ca/monsters/grinch";
var GRINCH_FIGHT_MS = 8 * 60000;
var GRINCH_UNSEEN_MS = 12 * 60000;
var GRINCH_WAIT_MS = 19 * 60000;
var GRINCH_WAY_MS = 90000;
var GRINCH_STAY_MS = 6 * 60000;
var GRINCH_TOWN_MS = 90000;
var GRINCH_FATIGUE_MS = 30 * 60000;
var grinchList = { askedAt: 0, rows: [] };
var grinchPace = {};
var grinchTickAt = 0;

/** Asks ALData once a minute where other players saw the Grinch. */
function askForGrinch() {
    if (now() - grinchList.askedAt < 60000 || typeof fetch !== "function") return;
    grinchList.askedAt = now();
    fetch(GRINCH_LIST_URL).then(function (response) { return response.json(); }).then(function (list) {
        if (!Array.isArray(list)) return;
        var before = grinchList.rows;
        grinchList.rows = list.filter(function (entry) { return entry && entry.type === "grinch" && entry.serverRegion && entry.serverIdentifier; }).map(function (entry) {
            return { region: entry.serverRegion, id: entry.serverIdentifier, hp: entry.estimatedRespawn ? 0 : Number(entry.hp) || 0,
                spawn: Date.parse(entry.estimatedRespawn) || 0, seen: Date.parse(entry.lastSeen) || 0 };
        });
        grinchList.rows = grinchKeepFresh(before, grinchList.rows);
        grinchList.rows.forEach(function (row) { if (row.hp) grinchNoteHp(row.region + row.id, row.hp, row.seen); });
    }).catch(function () { });
}

/** The list drops a server when he appears there and shows him again only when somebody reports him: until then he counts as there, for twelve minutes, since a fight can take that long. */
function grinchKeepFresh(before, rows) {
    return rows.concat(before.filter(function (old) {
        return !old.hp && old.spawn && old.spawn <= now() + 60000 && old.spawn > now() - GRINCH_UNSEEN_MS &&
            !rows.some(function (row) { return row.region === old.region && row.id === old.id; });
    }));
}

function grinchNoteHp(realm, hp, at) {
    var seen = grinchPace[realm] || [], last = seen[seen.length - 1];
    if (last && at <= last.at) return;
    grinchPace[realm] = (last && hp > last.hp ? [] : seen).concat({ hp: hp, at: at }).slice(-5);
}

/** Milliseconds until he is dead there, from how fast he lost health lately, else from how long he usually lasts. */
function grinchMsLeft(realm, hp, at) {
    var seen = grinchPace[realm] || [], first = seen[0], last = seen[seen.length - 1];
    var pace = last && last.at - first.at >= 20000 && last.hp < first.hp ? (first.hp - last.hp) / (last.at - first.at) : G.monsters.grinch.hp / GRINCH_FIGHT_MS;
    return hp / pace - (now() - at);
}

/** PvP servers are left out unless they are switched on: other players can kill the Trio there. */
function grinchServerBarred(id) {
    return String(id).toUpperCase() === "PVP" && CONFIG.bossPvpServers !== true;
}

/** What a visit to a server is worth, 0 when he cannot be reached: as many kills as possible, so the one that is dead soonest comes first. */
function grinchWorth(row, place) {
    var realm = row.region + row.id, here = realm === place.here, starts = row.hp ? 0 : row.spawn - now();
    if (grinchServerBarred(row.id) || !row.hp && !(row.spawn > now() - GRINCH_UNSEEN_MS && starts <= (place.away ? GRINCH_FATIGUE_MS : GRINCH_WAIT_MS)) || row.hp && now() - row.seen > 150000) return 0;
    var left = row.hp ? grinchMsLeft(realm, row.hp, row.seen) : Math.max(180000, starts + GRINCH_FIGHT_MS);
    if (left < (here ? 0 : GRINCH_WAY_MS + 30000)) return 0;
    return 1 / Math.max(180000, left) * (here ? 1.5 : 1);
}

/** The best server for the Grinch now, or null. What was seen on this server and on earlier visits counts more than the list. */
function grinchChoice(rows, known, place) {
    var best = null, most = 0;
    rows.forEach(function (row) {
        var realm = row.region + row.id, own = known[realm];
        if (own && realm !== place.here && own > now() + 300000) row = Object.assign({}, row, { hp: 0, spawn: own });
        var worth = grinchWorth(row, place);
        if (worth > most) { most = worth; best = row; }
    });
    return best;
}

/** The other servers where he is up now and what is known of his health there, for the activity log. */
function grinchAlsoUp(rows, target) {
    var up = rows.filter(function (row) { return row.region + row.id !== target && row.id !== "PVP" && (row.hp ? now() - row.seen < 150000 : row.spawn <= now() && row.spawn > now() - GRINCH_UNSEEN_MS); });
    return up.length ? " Also up: " + up.map(function (row) { return row.region + " " + row.id + (row.hp ? " (" + Math.round(row.hp / 1e6) + "M)" : ""); }).join(", ") + "." : "";
}

/** Tells all three when the next one is up anywhere, so that nobody starts a cave run, an arena or a Goo Brawl that would cost a kill. */
function grinchNoteNext(rows, known) {
    var at = rows.reduce(function (soonest, row) {
        if (grinchServerBarred(row.id)) return soonest;
        if (row.hp) return known[row.region + row.id] > now() ? soonest : Math.min(soonest, now());
        return row.spawn > now() - GRINCH_FIGHT_MS ? Math.min(soonest, row.spawn) : soonest;
    }, Infinity), last = get(TRIO_GRINCH_NEXT_KEY);
    if (at < Infinity && (!last || now() - last.seen > 60000 || Math.abs(last.at - at) > 30000)) set(TRIO_GRINCH_NEXT_KEY, { at: at, seen: now() });
}

function grinchMayTravel() {
    return !scriptPaused && !character.rip && !maintenanceActive && setupComplete && !trioCaveUnderway() && !character.cave && !trioInArena() && !trioInGooBrawl() &&
        !characterHasQueuedAction();
}

/**
 * On a server the Trio hopped to for the Grinch it does nothing but him. It comes early so that Hop Sickness wears off, and farms its own
 * target until 90 seconds before he appears, without hunts, gathering or other bosses; then it stands in town. A server is never left while he lives there or is due within six minutes. True while they wait in town.
 */
function trioGrinchWait() {
    var trip = trioGrinchTrip();
    if (!trip || trip.region !== server.region || trip.id !== server.id) return false;
    if (trioLiveEvent("grinch") || trioNearbyMonster("grinch")) return false;
    if (trioLeads && bossInterruptState) resumeFromBossInterrupt(true);
    var status = parent.S && parent.S.grinch, left = status && status.spawn ? new Date(status.spawn).getTime() - now() : Infinity;
    if (left > GRINCH_TOWN_MS || left < -60000) return false;
    leaderTargetId = null;
    var spawn = G.maps.main.spawns[0], town = { map: "main", x: spawn[0], y: spawn[1] };
    set_message("Waiting for the Grinch");
    if (trioReplanHurriedTrip()) return true;
    if (character.map !== "main" || distance(character, town) > 150) {
        if (travelPromise && lastTravelDestination !== town.map + "|" + town.x + "|" + town.y) cancelSmartTravel();
        if (!travelPromise && !movementIsBusy()) startSmartTravel(town);
    }
    return true;
}

/** Ends what the Trio does on this server before it hops, so that it does not go on with it over there. */
function grinchDropOthers() {
    if (bossInterruptState && bossInterruptState.type !== "grinch") resumeFromBossInterrupt(true);
}

var grinchSilentSince = 0;
var GRINCH_SILENCE_MS = 120000;

/**
 * Without the list nobody sets out, but the way home is open after two minutes of silence. A trip to another server than the one they are on is not theirs any more, unless they are just on the way there.
 * The Warrior takes the Trio from server to server for the Grinch, and home again when none is due within half an hour. A server the user
 * picked himself is left alone. The Merchant stays at home.
 */
function trioGrinchTick() {
    if (!trioLeads || now() - grinchTickAt < 5000) return;
    grinchTickAt = now();
    var home = homeServerSyncOwnHome(), here = server.region + server.id, trip = get(TRIO_GRINCH_KEY) || {};
    if (!home.key || !home.region || !parent.S) return;
    var away = here !== home.key, wanted = CONFIG.grinchHop && !!parent.S.holidayseason && !!(interruptBossTypes && interruptBossTypes.grinch);
    if (away && !trip.left) return;
    if (away && trip.region && trip.region + trip.id !== here) {
        if (now() - (trip.hoppedAt || 0) < 60000) return;
        set(TRIO_GRINCH_KEY, { hoppedAt: trip.hoppedAt, known: trip.known });
        return;
    }
    if (grinchList.rows.length) grinchSilentSince = 0;
    else if (!grinchSilentSince) grinchSilentSince = now();
    if (!wanted && !away) return;
    if (wanted) askForGrinch();
    var known = Object.assign({}, trip.known), status = parent.S.grinch, spawn = status && !status.live && Date.parse(status.spawn) || 0;
    if (spawn) known[here] = spawn;
    if (status && status.live) { delete known[here]; grinchNoteHp(here, status.hp, now()); }
    var rows = grinchList.rows.filter(function (row) { return row.region + row.id !== here && homeServerSyncServerForKey(row.region + row.id); });
    Object.keys(known).forEach(function (realm) {
        var place = homeServerSyncServerForKey(realm);
        if (place && realm !== here && known[realm] <= now() + 60000 && known[realm] > now() - GRINCH_UNSEEN_MS &&
            !rows.some(function (row) { return row.region + row.id === realm; })) rows.push({ region: place.region, id: place.id, hp: 0, spawn: known[realm], seen: 0 });
    });
    if (status) rows.push({ region: server.region, id: server.id, hp: status.live ? status.hp || 1 : 0, spawn: spawn, seen: now() });
    if (wanted) grinchNoteNext(rows, known);
    var best = wanted ? grinchChoice(rows, known, { here: here, away: away }) : null;
    var soon = wanted && rows.some(function (row) { return !grinchServerBarred(row.id) && !row.hp && row.spawn > now() && row.spawn < now() + GRINCH_FATIGUE_MS; });
    if (wanted && status && (status.live || away && spawn > now() - 60000 && spawn - now() <= GRINCH_STAY_MS)) best = { region: server.region, id: server.id, hp: status.live ? status.hp || 1 : 0, spawn: spawn };
    var target = best || (away && !soon ? { region: home.region, id: home.id } : null);
    if (!target || target.region + target.id === here) {
        var next = away ? { region: server.region, id: server.id, until: now() + 180000, left: true, hoppedAt: trip.hoppedAt, known: known } : { hoppedAt: trip.hoppedAt, known: known };
        if (away || trip.left || spawn && spawn !== trip.known?.[here]) set(TRIO_GRINCH_KEY, next);
        return;
    }
    if (now() - (trip.hoppedAt || 0) < 60000 || wanted && !grinchList.rows.length && !(away && !best && now() - grinchSilentSince > GRINCH_SILENCE_MS) || !grinchMayTravel()) return;
    set(TRIO_GRINCH_KEY, { region: target.region, id: target.id, until: now() + 180000, left: true, hoppedAt: now(), known: known });
    trioActivity("movement", (best ? "Going to " + target.region + " " + target.id + " for the Grinch: " + (best.hp ? "he is there with " + Math.round(best.hp / 1e6) + "M HP left." :
        "he appears in about " + Math.max(1, Math.round((best.spawn - now()) / 60000)) + " min.") : "No Grinch within reach: going home to " + target.region + " " + target.id + ".") + grinchAlsoUp(rows, target.region + target.id), "info");
    grinchDropOthers();
    serverChangeRequested = true;
    change_server(target.region, target.id);
}
