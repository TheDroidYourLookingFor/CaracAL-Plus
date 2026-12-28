var MONSTER_HUNT_STATE_KEY = alStorageKey(character.name, "Trio", "monsterHunt", "droid_trio_monster_hunt_state_v1");

var MONSTER_HUNT_NPC_FALLBACK = { map: "main", x: 126, y: -413 };

var MONSTER_HUNT_DURATION_MS = 30 * 60 * 1000;

var MONSTER_HUNT_DEFAULT_MAX_MS = 22 * 60 * 1000;

var MONSTER_HUNT_TICK_MS = 1000;

var MONSTER_HUNT_INTERACT_RANGE = 350;

var MONSTER_HUNT_INTERACT_RETRY_MS = 8000;

var MONSTER_HUNT_INTERACT_TIMEOUT_MS = 10000;

var MONSTER_HUNT_TRIP_TIMEOUT_MS = 6 * 60 * 1000;

var MONSTER_HUNT_TURNIN_TIMEOUT_MS = 8 * 60 * 1000;

var MONSTER_HUNT_VISIT_WAIT_MS = 120 * 1000;

var MONSTER_HUNT_ASSESS_WINDOW_MS = 90 * 1000;

var MONSTER_HUNT_EVAL_INTERVAL_MS = 60 * 1000;

var MONSTER_HUNT_GONE_GRACE_MS = 15 * 1000;

var MONSTER_HUNT_FIGHT_PATIENCE_MS = 90 * 1000;

var MONSTER_HUNT_TURNIN_PATIENCE_MS = 10 * 1000;

var MONSTER_HUNT_RETURN_MARGIN_MS = 60 * 1000;

var MONSTER_HUNT_NO_PROGRESS_MS = 6 * 60 * 1000;

var MONSTER_HUNT_MIN_ETA_KILLS = 10;

var MONSTER_HUNT_MIN_ETA_MS = 90 * 1000;

var MONSTER_HUNT_IDENTITY_TOLERANCE_MS = 10 * 60 * 1000;

var MONSTER_HUNT_HEADROOM = 1.15;

var MONSTER_HUNT_EFFICIENCY = 0.80;

var MONSTER_HUNT_SEARCH_SECONDS = 30;

var MONSTER_HUNT_KILL_OVERHEAD_SECONDS = 0.25;

var MONSTER_HUNT_CROSS_MAP_SECONDS = 75;

var MONSTER_HUNT_BANK_MARGIN_MS = 5 * 60 * 1000;

var MONSTER_HUNT_NEAR_PACK_PX = 500;

var MONSTER_HUNT_FEW_KILLS = 5;

var MONSTER_HUNT_RARE_WAIT_MS = 4 * 60 * 1000;

var MONSTER_HUNT_LOG_KEY = alStorageKey(character.name, "Trio", "monsterHuntLog", "droid_trio_monster_hunt_log_v1");

var MONSTER_HUNT_DEADLY_MS = 24 * 60 * 60 * 1000;

var MONSTER_HUNT_UNLUCKY_MS = 4 * 60 * 60 * 1000;

var MONSTER_HUNT_DEADLY_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;

var MONSTER_HUNT_MAX_RESPAWN_SECONDS = 600;

var MONSTER_HUNT_MIN_TRIP_HP_RATIO = 0.70;

function monsterHuntLoadState() {
    var saved = null;
    try { saved = get(MONSTER_HUNT_STATE_KEY); } catch (_) { saved = null; }
    var kept = null;
    try { kept = get(MONSTER_HUNT_LOG_KEY); } catch (_) { kept = null; }
    if (kept && typeof kept === "object") saved = Object.assign({}, kept, saved);
    var stats = { seen: 0, accepted: 0, skipped: 0, abandoned: 0, expired: 0, completed: 0, tokens: 0 };
    if (saved && saved.stats) {
        Object.keys(stats).forEach(function (key) {
            if (Number.isFinite(saved.stats[key])) stats[key] = saved.stats[key];
        });
    }
    var handled = saved && saved.handled && typeof saved.handled === "object" && saved.handled.type &&
        saved.handled.decision === "hunt" ? saved.handled : null;
    if (handled && !Array.isArray(handled.holders)) handled.holders = [CONFIG.leader];
    var abandoned = saved && saved.version === 5 && Array.isArray(saved.abandoned) ? saved.abandoned.filter(function (entry) {
        return entry && entry.name && entry.type;
    }).slice(0, 12) : [];
    var deadly = saved && saved.deadly && typeof saved.deadly === "object" ? saved.deadly : {};
    var turnins = saved && Array.isArray(saved.turnins) ? saved.turnins.filter(function (entry) {
        return entry && Number.isFinite(entry.at);
    }).slice(0, 200) : [];
    var history = saved && Array.isArray(saved.history) ? saved.history.filter(function (entry) {
        return entry && Number.isFinite(entry.at) && entry.type;
    }).slice(0, 200) : [];
    Object.keys(deadly).forEach(function (type) {
        var at = deadly[type];
        if (!Number.isFinite(at)) return;
        if (history.some(function (entry) { return entry.type === type && entry.outcome === "abandoned" && entry.count <= MONSTER_HUNT_FEW_KILLS; })) delete deadly[type];
        else deadly[type] = { at: at, until: at + MONSTER_HUNT_DEADLY_MS };
    });
    var idle = saved && Array.isArray(saved.idle) ? saved.idle.filter(function (entry) { return entry && Number.isFinite(entry.at); }).slice(0, 60) : [];
    var startedAt = saved && Number.isFinite(saved.startedAt) && saved.startedAt > 0 ? saved.startedAt : 0;
    return { version: 5, stats: stats, handled: handled, abandoned: abandoned, deadly: deadly,
        returning: saved && saved.returning && saved.returning.from ? saved.returning : null,
        turnins: turnins, history: history, idle: idle, startedAt: startedAt, updatedAt: 0,
        log: saved && Array.isArray(saved.log) ? saved.log.slice(0, 30) : [] };
}

var monsterHuntState = monsterHuntLoadState();

var monsterHuntRuntime = {
    lastStepAt: 0,
    holding: false,
    faultUntil: 0,
    faults: 0,
    savedAt: 0,
    msObservation: null,
    ignoreHuntUntil: 0,
    interactBlockedUntil: 0,
    visit: null,
    tripStartedAt: 0,
    tripVisitId: null,
    nextTripAt: 0,
    nextEvalAt: 0,
    nextInteractAt: 0,
    interactInFlight: false,
    failures: 0,
    wantSince: 0,
    blockedReason: "",
    lastBlockedLogAt: 0,
    lastInventoryLogAt: 0,
    lastTooStrongLogAt: 0,
    goneSince: 0,
    snubbed: {},
    judged: {},
    lastChoice: null,
    sessionCompleted: 0,
    sessionStartedAt: 0,
    lastHuntType: null
};

var trioVisitSeen = { at: 0, on: false };

/** True while the Trio only stands in for a Lone Wolf at an event. Until the event starts it farms the chosen target. */
function trioIsVisiting() {
    if (now() - trioVisitSeen.at < 3000) return trioVisitSeen.on;
    var record = null;
    try { record = JSON.parse(window.localStorage.getItem("CaracAL.LoneWolf") || "null"); } catch (_) { }
    trioVisitSeen = { at: now(), on: !!(record && record.name && record.event) };
    return trioVisitSeen.on;
}

function monsterHuntEnabled() {
    return CONFIG.monsterHuntsEnabled !== false && !trioIsVisiting();
}

function monsterHuntMaxMs() {
    var value = Number(CONFIG.monsterHuntMaxMs);
    if (!Number.isFinite(value) || value <= 0) value = MONSTER_HUNT_DEFAULT_MAX_MS;
    return Math.max(5 * 60 * 1000, Math.min(28 * 60 * 1000, value));
}

function monsterHuntMonsterName(type) {
    return (G.monsters && G.monsters[type] && G.monsters[type].name) || type;
}

function monsterHuntServerName() {
    return (typeof server !== "undefined" && server ? server.region + " " + server.id : "");
}

function monsterHuntDeaths() {
    return typeof sessionDeaths === "number" ? sessionDeaths : 0;
}

/** The Warrior keeps the last messages for the Hunt Guide of the dashboard. */
function monsterHuntLog(message, level, gameLogColor) {
    if (trioLeads) {
        monsterHuntState.log = [{ at: now(), text: message, level: level || "info" }].concat(monsterHuntState.log).slice(0, 30);
        monsterHuntSave(true);
    }
    trioActivity("targeting", "Monster Hunt: " + message, level || "info");
    if (gameLogColor && typeof game_log === "function") game_log("Monster Hunt: " + message, gameLogColor);
}

var monsterHuntSavedLog = [];

/** What the Hunt Guide shows is long and seldom changes, so it is kept apart from the running hunt. */
function monsterHuntSaveLog() {
    var state = monsterHuntState;
    var parts = [state.log, state.turnins, state.history, state.idle, state.idle[0] ? state.idle[0].ms : 0];
    if (parts.every(function (part, index) { return part === monsterHuntSavedLog[index]; })) return;
    if (set(MONSTER_HUNT_LOG_KEY, { updatedAt: now(), log: state.log, turnins: state.turnins, history: state.history, idle: state.idle }) === false) return false;
    monsterHuntSavedLog = parts;
}

function monsterHuntSave(force) {
    var timestamp = now();
    if (!force && timestamp - monsterHuntRuntime.savedAt < 5000) return;
    monsterHuntRuntime.savedAt = timestamp;
    if (!monsterHuntState.startedAt) monsterHuntState.startedAt = timestamp;
    monsterHuntState.updatedAt = timestamp;
    try {
        if (monsterHuntSaveLog() === false) return;
        set(MONSTER_HUNT_STATE_KEY, Object.assign({}, monsterHuntState, { log: undefined, turnins: undefined, history: undefined, idle: undefined }));
    } catch (_) { }
}

function monsterHuntPublishNow() {
    try {
        if (typeof invalidateTrioStateCache === "function") invalidateTrioStateCache();
        if (typeof publishOwnState === "function") publishOwnState(ownState());
    } catch (_) { }
}

/** Reading the server-side hunt (character.s.monsterhunt = {sn, id, c, ms, dl}) */
function monsterHuntCurrent() {
    var raw = character && character.s && character.s.monsterhunt;
    if (!raw || !raw.id) {
        monsterHuntRuntime.msObservation = null;
        return null;
    }
    var timestamp = now();
    var reported = Number(raw.ms);
    if (!Number.isFinite(reported)) reported = MONSTER_HUNT_DURATION_MS;
    var observation = monsterHuntRuntime.msObservation;
    monsterHuntRuntime.lastHuntType = raw.id;
    if (!observation || observation.id !== raw.id || observation.reported !== reported) {
        observation = { id: raw.id, reported: reported, at: timestamp };
        monsterHuntRuntime.msObservation = observation;
    }
    var remaining = Math.max(0, reported - (timestamp - observation.at));
    return {
        type: raw.id,
        c: Math.max(0, Number(raw.c) || 0),
        sn: raw.sn || null,
        ms: remaining,
        startedAt: timestamp - (MONSTER_HUNT_DURATION_MS - remaining)
    };
}

/**
 * The hunt this character holds, ignoring the moment right after a turn-in when the client may still
 * show the finished hunt.
 */
function monsterHuntOwnHunt() {
    var hunt = monsterHuntCurrent();
    if (hunt && hunt.c <= 0 && monsterHuntRuntime.ignoreHuntUntil > now()) return null;
    return hunt;
}

/**
 * One hunt keeps its type and server, its counter only ever goes down, and its start time (derived
 * from the timer) stays put.  A fresh hunt of the same type can only appear after the old one is gone.
 */
function monsterHuntSameHunt(tracked, hunt) {
    if (!tracked || tracked.type !== hunt.type || (tracked.sn || null) !== (hunt.sn || null)) return false;
    if (hunt.c > tracked.lastCount) return false;
    return hunt.startedAt - (tracked.startedAt || 0) <= MONSTER_HUNT_IDENTITY_TOLERANCE_MS;
}

/** What this character needs from Daisy right now: "request" (no hunt), "turnin" (hunt finished) or null. */
function monsterHuntOwnWant(quiet) {
    if (!monsterHuntEnabled() || character.rip || character.ctype === "merchant") return null;
    var timestamp = now();
    if (timestamp < monsterHuntRuntime.interactBlockedUntil) return null;
    var hunt = monsterHuntOwnHunt();
    var want;
    if (hunt) {
        if (hunt.c > 0 || hunt.ms <= 5000) return null;
        want = "turnin";
    } else {
        if (caveComesFirst()) return null;
        want = "request";
    }
    if (typeof character.esize === "number" && character.esize < 1) {
        if (!quiet && timestamp - monsterHuntRuntime.lastInventoryLogAt > 60000) {
            monsterHuntRuntime.lastInventoryLogAt = timestamp;
            monsterHuntLog(character.name + " has no free inventory slot; " +
                (want === "turnin" ? "the finished hunt cannot be turned in yet." : "no hunt is requested yet."), "warning");
        }
        return null;
    }
    return want;
}

/** Daisy */
function monsterHuntDaisy() {
    var location = null;
    try {
        if (typeof find_npc === "function") location = find_npc("monsterhunter");
    } catch (_) { location = null; }
    if (!location || !Number.isFinite(location.x) || !Number.isFinite(location.y)) {
        location = MONSTER_HUNT_NPC_FALLBACK;
    }
    return { map: location.map || "main", x: location.x, y: location.y };
}

function monsterHuntAtDaisy() {
    var daisy = monsterHuntDaisy();
    if (character.map !== daisy.map || (character.in && character.in !== character.map)) return false;
    return distance(character, daisy) <= MONSTER_HUNT_INTERACT_RANGE;
}

/**
 * interact("monsterhunt") -> {started:true} for a new hunt, {completed:true} when a finished hunt is
 * turned in.  The result is only logged/counted here; the hunt itself is read back from
 * character.s.monsterhunt by the state machine.
 */
function monsterHuntInteract(purpose) {
    var runtime = monsterHuntRuntime;
    var timestamp = now();
    if (runtime.interactInFlight || timestamp < runtime.nextInteractAt) return;
    if (typeof interact !== "function") {
        runtime.interactBlockedUntil = timestamp + 10 * 60 * 1000;
        monsterHuntLog("interact() is not available in this client; hunts are paused for 10 minutes.", "warning", "orange");
        return;
    }
    runtime.interactInFlight = true;
    runtime.nextInteractAt = timestamp + MONSTER_HUNT_INTERACT_RETRY_MS;
    var settled = false;
    var request;
    try {
        request = interact("monsterhunt");
    } catch (error) {
        request = Promise.reject(error);
    }
    function settle(result, error) {
        if (settled) return;
        settled = true;
        runtime.interactInFlight = false;
        monsterHuntInteractResult(purpose, result, error);
    }
    Promise.resolve(request).then(function (result) {
        settle(result, null);
    }, function (error) {
        settle(null, error || {});
    });
    trioTimeout(function () { settle(null, { reason: "timeout" }); }, MONSTER_HUNT_INTERACT_TIMEOUT_MS);
}

function monsterHuntInteractResult(purpose, result, error) {
    var runtime = monsterHuntRuntime;
    var stats = monsterHuntState.stats;
    if (result && result.completed) {
        var turninType = (runtime.msObservation && runtime.msObservation.id) || runtime.lastHuntType || null;
        stats.completed++;
        stats.tokens++;
        runtime.sessionCompleted++;
        monsterHuntState.turnins = [{ at: now(), type: turninType }].concat(monsterHuntState.turnins || []).slice(0, 200);
        runtime.msObservation = null;
        runtime.lastHuntType = null;
        runtime.ignoreHuntUntil = now() + 8000;
        runtime.failures = 0;
        runtime.nextInteractAt = 0;
        if (typeof invalidateTrioStateCache === "function") invalidateTrioStateCache();
        monsterHuntLog(character.name + " turned in a hunt - Monster Token earned (" + runtime.sessionCompleted +
            " this session, " + stats.tokens + " total).", "success", "green");
        monsterHuntSave(true);
        monsterHuntPublishNow();
        return;
    }
    if (result && result.started) {
        runtime.failures = 0;
        trioActivity("targeting", "Monster Hunt: Daisy accepted " + character.name +
            "'s request; waiting for the assignment.", "info");
        monsterHuntPublishNow();
        return;
    }
    var reason = (error && (error.reason || error.message)) ||
        (result && (result.reason || (result.failed ? "failed" : ""))) || "no answer";
    if (reason === "monsterhunt_already") {
        return;
    }
    runtime.failures++;
    trioActivity("targeting", "Monster Hunt: Daisy request from " + character.name +
        " did not go through (" + reason + ").", "warning");
    if (runtime.failures >= 3) {
        runtime.failures = 0;
        runtime.interactBlockedUntil = now() + 5 * 60 * 1000;
        monsterHuntLog("Daisy did not answer " + character.name + " three times in a row; trying again in 5 minutes.",
            "warning", "orange");
        monsterHuntPublishNow();
    }
}

/** Daisy travel always uses the shared smart_move route manager; returns "arrived", "traveling", "timeout" or "attacked". */
function monsterHuntApproachDaisy(startedAt, limitMs) {
    var timestamp = now();
    if (timestamp - startedAt > limitMs) {
        cancelSmartTravel();
        return "timeout";
    }
    if (ratio(character.hp, character.max_hp) < 0.45 && characterIsUnderAttack()) {
        cancelSmartTravel();
        return "attacked";
    }
    if (monsterHuntAtDaisy()) {
        holdTrioPosition();
        return "arrived";
    }
    var daisy = monsterHuntDaisy();
    set_message("Heading to Daisy (Monster Hunt)");
    var fresh = monsterHuntRuntime.daisyTripAt !== startedAt;
    if (fresh) {
        monsterHuntRuntime.daisyTripAt = startedAt;
        cancelSmartTravel();
    }
    if (!fresh) trioReplanHurriedTrip();
    if (!movementIsBusy()) startSmartTravel(daisy, fresh);
    if (!trioLeads && smart.moving) trioAlignRoute(freshWarriorState());
    return "traveling";
}
