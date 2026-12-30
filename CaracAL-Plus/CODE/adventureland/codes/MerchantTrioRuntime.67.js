var merchantTrioRuntimePanel = null;

var merchantTrioRuntimePanelInterval = null;

function merchantTrioRuntimeSettings() {
    var saved = null;
    try { saved = get(MERCHANT_TRIO_RUNTIME_KEY); } catch (_) { }
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) saved = {};
    return saved;
}

function merchantTrioRuntimeEntry(name) {
    var saved = merchantTrioRuntimeSettings()[name];
    return {
        mode: saved && saved.mode === "window" ? "window" : "headless",
        updatedAt: saved && typeof saved.updatedAt === "number" ? saved.updatedAt : 0
    };
}

function merchantTrioWatchdogConfig() {
    var configured = MERCHANT_CONFIG.trioWatchdog || {};
    return {
        enabled: configured.enabled !== false,
        checkEveryMs: Math.max(5000, Number(configured.checkEveryMs) || 15000),
        staleAfterMs: Math.max(60000, Number(configured.staleAfterMs) || 90000),
        restartCooldownMs: Math.max(60000, Number(configured.restartCooldownMs) || 5 * 60 * 1000),
        historyLimit: Math.max(20, Math.min(500, Math.floor(Number(configured.historyLimit) || 100)))
    };
}

function merchantTrioWatchdogReadState() {
    var saved = null;
    try { saved = get(MERCHANT_TRIO_WATCHDOG_STATE_KEY); } catch (_) { }
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) saved = {};
    return saved;
}

function merchantTrioWatchdogSaveState(state) {
    try { set(MERCHANT_TRIO_WATCHDOG_STATE_KEY, state || {}); } catch (_) { }
}

function merchantTrioWatchdogLog(name, status, details) {
    details = details || {};
    var entry = {
        at: now(),
        name: name,
        status: status,
        mode: details.mode || merchantTrioRuntimeEntry(name).mode,
        reason: String(details.reason || "unspecified")
    };
    if (typeof details.lastHeartbeatAt === "number") entry.lastHeartbeatAt = details.lastHeartbeatAt;
    if (typeof details.staleForMs === "number") entry.staleForMs = details.staleForMs;

    var history = [];
    try { history = get(MERCHANT_TRIO_WATCHDOG_LOG_KEY); } catch (_) { }
    if (!Array.isArray(history)) history = [];
    history.push(entry);
    var limit = merchantTrioWatchdogConfig().historyLimit;
    if (history.length > limit) history.splice(0, history.length - limit);
    try { set(MERCHANT_TRIO_WATCHDOG_LOG_KEY, history); } catch (_) { }

    var label = status === "restart_requested" ? "restart requested" :
        (status === "restart_recovered" ? "heartbeat recovered" : "restart failed");
    var message = "Trio watchdog: " + name + " " + label + ". " + entry.reason;
    merchantActivity("system", message, status === "restart_recovered" ? "success" : "warning");
    game_log(message, status === "restart_failed" ? "red" :
        (status === "restart_recovered" ? "green" : "orange"));
    return entry;
}

function merchantTrioWatchdogLatest(name) {
    var history = [];
    try { history = get(MERCHANT_TRIO_WATCHDOG_LOG_KEY); } catch (_) { }
    if (!Array.isArray(history)) return null;
    for (var i = history.length - 1; i >= 0; i--) {
        if (history[i] && history[i].name === name) return history[i];
    }
    return null;
}

var merchantTrioWatchdogLastCheckAt = 0;

var merchantTrioWatchdogInterval = null;

/**
 * In a browser the Trio starts inside the Merchant's page, on the server he is on. So he starts nobody while he is
 * away on a Ponty sweep. CaracAL starts every character on its own server and needs no such pause.
 */
function merchantTrioStartWouldMoveThem() {
    var nativeControls = merchantTrioNativeControls();
    if (nativeControls && typeof nativeControls.start_character === "function") return false;
    var sweep = typeof merchantPontyServerCycleRead === "function" ? merchantPontyServerCycleRead() : null;
    return !!sweep && !merchantPontyServerCycleSameServer(merchantPontyServerCycleCurrentServer(), sweep.home);
}

function merchantTrioWatchdog() {
    var watchdog = merchantTrioWatchdogConfig();
    if (!watchdog.enabled || merchantTrioStartWouldMoveThem()) return;
    var timestamp = now();
    if (timestamp - merchantTrioWatchdogLastCheckAt < watchdog.checkEveryMs) return;
    merchantTrioWatchdogLastCheckAt = timestamp;

    var restartState = merchantTrioWatchdogReadState();
    var stateChanged = false;
    var restartIndex = 0;

    MERCHANT_TEAM.forEach(function (name) {
        if (name === merchantTrioLeftOutName()) return;
        var state = null;
        try { state = get(merchantTrioStateKey(name)); } catch (_) { }
        if (!state || state.name !== name || typeof state.updatedAt !== "number" || !state.updatedAt) return;

        var previous = restartState[name];
        if (previous && previous.pending && state.runtimeActive !== false &&
            state.updatedAt > (previous.lastRestartAt || 0)) {
            previous.pending = false;
            previous.lastRecoveryAt = timestamp;
            stateChanged = true;
            merchantTrioWatchdogLog(name, "restart_recovered", {
                mode: previous.mode,
                reason: previous.reason + "; heartbeat resumed after the automatic restart."
            });
        }

        if (state.runtimeActive === false && !(previous && previous.lastRestartAt &&
            state.runtimeRestartPending === true)) return;
        var staleFor = timestamp - state.updatedAt;
        if (staleFor < watchdog.staleAfterMs) return;
        if (merchantTrioRuntimeRestartTimers[name]) return;
        if (previous && previous.lastRestartAt &&
            timestamp - previous.lastRestartAt < watchdog.restartCooldownMs) return;

        var mode = state.runtimeMode === "window" ? "window" :
            (state.runtimeMode === "headless" ? "headless" : merchantTrioRuntimeEntry(name).mode);
        var reason = "heartbeat stale for " + merchantFormatDuration(staleFor) +
            "; last update was " + merchantFormatDuration(timestamp - state.updatedAt) + " ago";
        restartState[name] = {
            pending: true,
            lastRestartAt: timestamp,
            lastHeartbeatAt: state.updatedAt,
            mode: mode,
            reason: reason
        };
        stateChanged = true;
        merchantTrioWatchdogLog(name, "restart_requested", {
            mode: mode,
            reason: reason,
            lastHeartbeatAt: state.updatedAt,
            staleForMs: staleFor
        });
        merchantTrioRestart(name, mode, reason, restartIndex * 1500);
        restartIndex++;
    });

    if (stateChanged) merchantTrioWatchdogSaveState(restartState);
}

function merchantTrioLocalRunnerState(name) {
    try {
        var activeCharacters = get_active_characters();
        return activeCharacters && activeCharacters[name] || null;
    } catch (_) {
        return null;
    }
}

function merchantTrioRuntimeState(name) {
    var configured = merchantTrioRuntimeEntry(name);
    var state = null;
    try { state = get(merchantTrioStateKey(name)); } catch (_) { }
    var fresh = state && state.name === name && typeof state.updatedAt === "number" &&
        now() - state.updatedAt <= 15000;
    var active = !!(fresh && state.runtimeActive !== false);
    var mode = fresh && (state.runtimeMode === "window" || state.runtimeMode === "headless") ?
        state.runtimeMode : configured.mode;
    var runnerState = merchantTrioLocalRunnerState(name);
    var explicitlyStopped = !!(state && state.runtimeActive === false);

    if (explicitlyStopped) {
        active = false;
    } else if (mode === "headless" && runnerState) {
        active = runnerState === "code";
    }
    return {
        active: active,
        mode: mode,
        fresh: fresh,
        state: state,
        runnerState: runnerState,
        explicitlyStopped: explicitlyStopped
    };
}

var MERCHANT_TRIO_RUNTIME_STATUS_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant, "TrioRuntime", "status", "droid_trio_runtime_status_v1");
var merchantTrioRuntimeStatusLastPublishedAt = 0;

function merchantTrioRuntimePublishStatus() {
    if (!character || character.name !== MERCHANT_CONFIG.merchant || now() - merchantTrioRuntimeStatusLastPublishedAt < 3000) return;
    var roster = typeof merchantTrioRosterRefresh === "function" ? merchantTrioRosterRefresh() : null;
    var activeTeam = typeof merchantTrioActiveTeam === "function" ? merchantTrioActiveTeam() : MERCHANT_TEAM.slice();
    var members = {};
    MERCHANT_TEAM.forEach(function (name) {
        var state = merchantTrioRuntimeState(name);
        members[name] = {
            mode: state.mode,
            active: state.active,
            fresh: state.fresh,
            runnerState: typeof state.runnerState === "string" ? state.runnerState : null,
            explicitlyStopped: state.explicitlyStopped
        };
    });
    var snapshot = {
        version: 1,
        updatedAt: now(),
        activeTeam: activeTeam,
        rogue: roster && roster.rogue || null,
        leftOut: roster && roster.leftOut || null,
        members: members
    };
    try {
        set(MERCHANT_TRIO_RUNTIME_STATUS_KEY, snapshot);
        merchantTrioRuntimeStatusLastPublishedAt = snapshot.updatedAt;
    } catch (error) {
        logError("Trio Runtime status publish", error, "system");
    }
}

function merchantSaveTrioRuntimeMode(name, mode) {
    var saved = merchantTrioRuntimeSettings();
    saved[name] = { mode: mode === "window" ? "window" : "headless", updatedAt: now() };
    set(MERCHANT_TRIO_RUNTIME_KEY, saved);
}

function merchantDisconnectTrioCharacter(name) {
    try {

        if (parent && typeof parent.api_call === "function") {
            var result = parent.api_call("disconnect_character", { name: name });
            if (result && typeof result.catch === "function") result.catch(function () { });
            return true;
        }
    } catch (error) {
        game_log("Could not disconnect " + name + ": " + (error.message || error), "orange");
    }
    return false;
}

function merchantTrioMarkStopped(name, restartPending) {
    try {
        var state = get(merchantTrioStateKey(name)) || {};
        state.name = name;
        state.runtimeActive = false;
        state.runtimeRestartPending = restartPending === true;
        state.runtimeMode = merchantTrioRuntimeEntry(name).mode;
        state.updatedAt = now();
        set(merchantTrioStateKey(name), state);
    } catch (_) { }
}

var merchantTrioRuntimeRestartGenerations = {};
var merchantTrioRuntimeLaunches = {};

function merchantTrioNativeControls() {
    return typeof parent !== "undefined" && parent && parent.caracAL || null;
}

function merchantTrioObserveLaunch(name, result, generation) {
    if (!result || typeof result.then !== "function") return result !== false;
    return new Promise(function (resolve) {
        var finished = false;
        var entry = { timer: null, cancel: function () { finish(false); } };
        function finish(ok) {
            if (finished) return;
            finished = true;
            if (entry.timer !== null) merchantClearTimeout(entry.timer);
            if (merchantTrioRuntimeLaunches[name] === entry) delete merchantTrioRuntimeLaunches[name];
            if (merchantTrioRuntimeRestartGenerations[name] !== generation) ok = false;
            resolve(ok);
        }
        merchantTrioRuntimeLaunches[name] = entry;
        entry.timer = merchantTimeout(function () { finish(false); }, 20000);
        if (entry.timer === null) finish(false);
        Promise.resolve(result).then(function (value) {
            if (!finished && merchantTrioRuntimeRestartGenerations[name] === generation) {
                merchantActivity("system", "Launch acknowledged for " + name + ". Waiting for its heartbeat.", "info");
            }
            finish(value !== false);
        }, function () {
            if (!finished && merchantTrioRuntimeRestartGenerations[name] === generation) {
                game_log("Launch acknowledgement failed for " + name + ".", "orange");
            }
            finish(false);
        });
    });
}

function merchantTrioCancelRestart(name) {
    if (merchantTrioRuntimeLaunches[name]) merchantTrioRuntimeLaunches[name].cancel();
    var timer = merchantTrioRuntimeRestartTimers[name];
    if (timer !== undefined && timer !== null) merchantClearTimeout(timer);
    delete merchantTrioRuntimeRestartTimers[name];
    merchantTrioRuntimeRestartGenerations[name] = (merchantTrioRuntimeRestartGenerations[name] || 0) + 1;
    return merchantTrioRuntimeRestartGenerations[name];
}

function merchantTrioStop(name, restartPending) {
    if (MERCHANT_TEAM.indexOf(name) === -1) return false;
    merchantTrioCancelRestart(name);

    var nativeControls = merchantTrioNativeControls();
    if (nativeControls && typeof nativeControls.stop_character === "function") {
        try {
            Promise.resolve(nativeControls.stop_character(name)).catch(function () {
                game_log("Native stop acknowledgement failed for " + name + ".", "orange");
            });
        } catch (_) { game_log("Native stop request failed for " + name + ".", "orange"); }
        merchantTrioMarkStopped(name, restartPending);
        return true;
    }

    if (typeof merchantTrioRemoveMetricsUi === "function") merchantTrioRemoveMetricsUi(name);

    var localState = null;
    try {
        var activeCharacters = get_active_characters();
        localState = activeCharacters && activeCharacters[name];
        if (localState === "code" && typeof command_character === "function") {

            command_character(name, "if (typeof on_destroy === 'function') on_destroy();");
        }
        if (localState && typeof stop_character === "function") {
            stop_character(name);
        }
    } catch (_) { }

    if (localState !== "code") merchantDisconnectTrioCharacter(name);

    merchantTrioMarkStopped(name, restartPending);
    return true;
}

function merchantTrioStart(name, mode, ignoreActive, restartGeneration) {
    if (MERCHANT_TEAM.indexOf(name) === -1) return false;
    if (restartGeneration === undefined) merchantTrioCancelRestart(name);
    else if (merchantTrioRuntimeRestartGenerations[name] !== restartGeneration) return false;
    if (merchantTrioStartWouldMoveThem()) {
        game_log(name + " is not started here: the Merchant is on a Ponty sweep. Try again once he is home.", "orange");
        return false;
    }
    var generation = merchantTrioRuntimeRestartGenerations[name];
    var nativeControls = merchantTrioNativeControls();
    mode = mode === "window" ? "window" : "headless";
    if (nativeControls && typeof nativeControls.start_character === "function" && mode === "window") {
        mode = "headless";
        game_log("Native CaracAL runs " + name + " headless; window mode is unavailable.", "gray");
    }
    if (mode === "window" && typeof merchantTrioDeployWindow !== "function") mode = "headless";
    merchantSaveTrioRuntimeMode(name, mode);

    var status = merchantTrioRuntimeState(name);
    if (status.active && !ignoreActive) {
        game_log(name + " is already running as " + status.mode + ".", "gray");
        return false;
    }

    if (mode === "headless") {
        if (!(nativeControls && typeof nativeControls.start_character === "function") && typeof start_character !== "function") {
            game_log("Headless Trio start is unavailable in this client.", "orange");
            return false;
        }

        try {
            var launch = nativeControls && typeof nativeControls.start_character === "function" ?
                nativeControls.start_character(name) : start_character(name);
            merchantActivity("system", "Requested " + name + " in headless CODE mode.", "info");
            return merchantTrioObserveLaunch(name, launch, generation);
        } catch (error) {
            game_log("Could not start " + name + " headless: " + (error.message || error), "orange");
            return false;
        }
    }

    if (typeof merchantTrioDeployWindow !== "function" || !merchantTrioDeployWindow(name)) return false;
    merchantActivity("system", "Deployed " + name + " through the native character launcher.", "info");
    return true;
}

function merchantTrioRestartAttempt(name, mode, attempt, watchdogContext, generation) {
    if (merchantTrioRuntimeRestartGenerations[name] !== generation) return false;
    delete merchantTrioRuntimeRestartTimers[name];
    var started = false;
    try {
        started = merchantTrioStart(name, mode, true, generation);
    } catch (error) {
        game_log("Restart launch failed for " + name + ": " + (error.message || error), "orange");
    }
    if (started && typeof started.then === "function") {
        return Promise.resolve(started).then(function (ok) {
            return merchantTrioRestartResult(name, mode, attempt, watchdogContext, generation, ok);
        }, function () {
            return merchantTrioRestartResult(name, mode, attempt, watchdogContext, generation, false);
        });
    }
    return merchantTrioRestartResult(name, mode, attempt, watchdogContext, generation, started);
}

function merchantTrioRestartResult(name, mode, attempt, watchdogContext, generation, started) {
    if (merchantTrioRuntimeRestartGenerations[name] !== generation) return false;
    if (started) return true;

    if (merchantTrioRuntimeRestartGenerations[name] !== generation) return false;
    if (attempt < 3) {
        game_log("Retrying " + name + " restart launch.", "orange");
        merchantTrioRuntimeRestartTimers[name] = merchantTimeout(function () {
            merchantTrioRestartAttempt(name, mode, attempt + 1, watchdogContext, generation);
        }, 3000);
        return false;
    }

    game_log("Could not restart " + name + ". Use START to try again.", "orange");
    merchantActivity("system", "Restart failed for " + name + ".", "error");
    if (watchdogContext && watchdogContext.reason) {
        var watchdogState = merchantTrioWatchdogReadState();
        if (watchdogState[name]) {
            watchdogState[name].pending = false;
            watchdogState[name].lastFailureAt = now();
            merchantTrioWatchdogSaveState(watchdogState);
        }
        merchantTrioWatchdogLog(name, "restart_failed", {
            mode: mode,
            reason: watchdogContext.reason + "; all restart launch attempts failed"
        });
    }
    return false;
}

function merchantTrioRestart(name, mode, watchdogReason, additionalDelayMs) {
    if (MERCHANT_TEAM.indexOf(name) === -1) return false;
    merchantSaveTrioRuntimeMode(name, mode);
    merchantTrioStop(name, !!watchdogReason);
    var generation = merchantTrioRuntimeRestartGenerations[name];
    var watchdogContext = watchdogReason ? { reason: watchdogReason } : null;
    var delay = 3500 + Math.max(0, Number(additionalDelayMs) || 0);
    merchantTrioRuntimeRestartTimers[name] = merchantTimeout(function () {
        merchantTrioRestartAttempt(name, mode, 0, watchdogContext, generation);
    }, delay);
}

function merchantTrioRestartCurrent(name) {
    if (MERCHANT_TEAM.indexOf(name) === -1) return false;
    var mode = merchantTrioRuntimeState(name).mode;
    merchantTrioRestart(name, mode);
    game_log("Restarting " + name + " in " + mode + " mode.", "green");
    merchantActivity("system", "Restarting " + name + " in " + mode + " mode.", "info");
    return true;
}

function merchantTrioToggleMode(name) {
    var nativeControls = merchantTrioNativeControls();
    if (nativeControls && typeof nativeControls.start_character === "function") {
        merchantSaveTrioRuntimeMode(name, "headless");
        if (merchantTrioRuntimeRestartTimers[name] !== undefined || merchantTrioRuntimeLaunches[name]) {
            merchantTrioRestart(name, "headless");
        }
        game_log(name + " uses native headless mode; window mode is unavailable.", "gray");
        return;
    }
    var status = merchantTrioRuntimeState(name);
    var nextMode = status.mode === "window" ? "headless" : "window";
    merchantSaveTrioRuntimeMode(name, nextMode);
    if (status.active || merchantTrioRuntimeRestartTimers[name] !== undefined || merchantTrioRuntimeLaunches[name]) merchantTrioRestart(name, nextMode);
    else merchantTrioCancelRestart(name);
    game_log(name + " preferred mode: " + nextMode + ".", "green");
}

function merchantTrioTogglePower(name) {
    var status = merchantTrioRuntimeState(name);
    if (status.active) {
        merchantTrioStop(name);
        game_log("Stopping " + name + ".", "orange");
        merchantActivity("system", "Stop requested for " + name + ".", "info");
        return;
    }
    merchantTrioStart(name, merchantTrioRuntimeEntry(name).mode);
}

function merchantTrioRestartAll() {
    var plans = MERCHANT_TEAM.filter(function (name) {
        return name !== merchantTrioLeftOutName();
    }).map(function (name) {
        return { name: name, mode: merchantTrioRuntimeState(name).mode };
    });

    plans.forEach(function (plan) {
        merchantTrioStop(plan.name);
        plan.generation = merchantTrioRuntimeRestartGenerations[plan.name];
    });

    plans.forEach(function (plan, index) {
        merchantTrioRuntimeRestartTimers[plan.name] = merchantTimeout(function () {
            merchantTrioRestartAttempt(plan.name, plan.mode, 0, null, plan.generation);
        }, 3500 + index * 1500);
    });
    game_log("Restarting all Trio characters; Merchant remains active.", "green");
    merchantActivity("system", "Restarting all Trio characters.", "info");
}

var MERCHANT_TRIO_RUNTIME_CONTROL_REQUEST_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant, "TrioRuntime", "controlRequest", "droid_trio_runtime_control_v1");

function merchantTrioProcessExternalRuntimeRequest() {
    if (!character || character.name !== MERCHANT_CONFIG.merchant) return;

    var request = null;
    try { request = get(MERCHANT_TRIO_RUNTIME_CONTROL_REQUEST_KEY); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) || request.handledAt) return;

    var requestId = typeof request.id === "string" ? request.id : "";
    var requestedAt = Number(request.requestedAt) || 0;
    if (!requestId || requestId.length > 120 || request.source !== "CaracAL+" ||
        !requestedAt || now() - requestedAt > 120000 || requestedAt > now() + 30000) return;

    var action = String(request.action || "");
    var name = String(request.name || "");
    var ok = false;
    var message = "Unsupported Trio Runtime action.";
    try {
        if (action === "restartAll") {
            merchantTrioRestartAll();
            ok = true;
            message = "Restarting all active Trio characters.";
        } else if (MERCHANT_TEAM.indexOf(name) !== -1 && action === "mode") {
            merchantTrioToggleMode(name);
            ok = true;
            message = "Runtime mode switched for " + name + ".";
        } else if (MERCHANT_TEAM.indexOf(name) !== -1 && action === "restart") {
            ok = merchantTrioRestartCurrent(name);
            message = ok ? "Restart requested for " + name + "." : "Could not restart " + name + ".";
        } else if (MERCHANT_TEAM.indexOf(name) !== -1 && action === "power") {
            merchantTrioTogglePower(name);
            ok = true;
            message = "Start/stop requested for " + name + ".";
        }
    } catch (error) {
        message = "Trio Runtime action failed: " + String(error && error.message || error);
        logError("CaracAL Trio Runtime control", error, "system");
    }

    request.handledAt = now();
    request.handledBy = character.name;
    request.ok = ok;
    request.message = message;
    try { set(MERCHANT_TRIO_RUNTIME_CONTROL_REQUEST_KEY, request); } catch (error) {
        logError("CaracAL Trio Runtime acknowledgement", error, "system");
    }
}

var MERCHANT_CARACAL_SETTINGS_APPLY_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant, "CaracAL", "settingsApplyRequest", "droid_caracal_settings_apply_v1");

function merchantProcessCaracALSettingsApplyRequest() {
    if (!character || character.name !== MERCHANT_CONFIG.merchant) return;
    var request = null;
    try { request = get(MERCHANT_CARACAL_SETTINGS_APPLY_KEY); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) || request.handledAt) return;
    var requestId = typeof request.id === "string" ? request.id : "";
    var requestedAt = Number(request.requestedAt) || 0;
    var panel = String(request.panel || "");
    if (!requestId || requestId.length > 120 || request.source !== "CaracAL+" ||
        !requestedAt || now() - requestedAt > 120000 || requestedAt > now() + 30000 ||
        ["configuration", "loot", "upgrade", "ponty", "anniversary"].indexOf(panel) === -1) return;

    var ok = false;
    var message = "Unsupported CaracAL settings panel.";
    try {
        if (request.action === "resetDefaults" && panel === "configuration") {
            MERCHANT_CONFIG = cloneMerchantV3(MERCHANT_V3_DEFAULTS);
            merchantOwnStorageKeys();
            if (typeof mrt !== "undefined" && mrt) mrt.rejectedCrafts = {};
            saveMerchantV3Settings();
            ok = true;
            message = "Merchant V3 settings were reset to the in-game defaults.";
        } else {
            var saved = get(MERCHANT_V3_SETTINGS_KEY);
            var settings = saved && saved.settings && typeof saved.settings === "object" ? saved.settings : null;
            if (!settings) throw new Error("Saved Merchant settings are unavailable.");
            MERCHANT_CONFIG = mergeMerchantV3(MERCHANT_V3_DEFAULTS, settings);
            merchantOwnStorageKeys();
            var savedLoot = get(MERCHANT_V3_LOOT_SETTINGS_KEY);
            var savedLootRules = savedLoot && savedLoot.rules;
            if (!savedLootRules || typeof savedLootRules !== "object" || Array.isArray(savedLootRules)) {
                savedLootRules = settings.lootRules;
            }
            if (savedLootRules && typeof savedLootRules === "object" && !Array.isArray(savedLootRules)) {
                MERCHANT_CONFIG.lootRules = cloneMerchantV3(savedLootRules);
            }
            if (panel === "upgrade" && typeof mrt !== "undefined" && mrt) mrt.rejectedCrafts = {};
            saveMerchantV3Settings();
            if (panel === "loot") saveMerchantV3LootRules();
            ok = true;
            message = "Merchant " + panel + " settings were applied to the running Merchant.";
        }
        if (typeof renderMerchantV3Config === "function" && panel === "configuration") renderMerchantV3Config();
        if (typeof renderMerchantV3Upgrade === "function" && panel === "upgrade") renderMerchantV3Upgrade();
        if (typeof renderMerchantV3Loot === "function" && panel === "loot") renderMerchantV3Loot();
        if (typeof merchantPontyEnsureConfig === "function" && panel === "ponty") {
            if (typeof merchantPontyDraft !== "undefined") merchantPontyDraft = null;
            merchantPontyEnsureConfig();
            if (typeof merchantPontyRender === "function") merchantPontyRender();
        }
        if (typeof renderMerchantV4Anniversary === "function" && panel === "anniversary") renderMerchantV4Anniversary();
        merchantActivity("system", "CaracAL applied Merchant " + panel + " settings.", "success");
    } catch (error) {
        message = "Merchant settings apply failed: " + String(error && error.message || error);
        logError("CaracAL Merchant settings apply", error, "system");
    }
    request.handledAt = now();
    request.handledBy = character.name;
    request.ok = ok;
    request.message = message;
    try { set(MERCHANT_CARACAL_SETTINGS_APPLY_KEY, request); }
    catch (error) { logError("CaracAL Merchant settings acknowledgement", error, "system"); }
}

var MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS = 6 * 60 * 60 * 1000;

function merchantTrioInventoryRecoveryKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "inventoryRecovery", "droid_merchant_trio_inventory_recovery_v1_" + encodeURIComponent(String(name)));
}

function merchantTrioBankRecoveryKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "bankRecovery", "droid_merchant_trio_bank_recovery_v1_" + encodeURIComponent(String(name)));
}

function merchantTrioInventoryLiveReady() {
    return !!(character && character.name && Array.isArray(character.items) && character.items.length > 0);
}

function merchantTrioInventoryRecoveryUsable(snapshot, name) {
    if (!snapshot || snapshot.name !== name || snapshot.verified !== true ||
        !Array.isArray(snapshot.items) || snapshot.items.length === 0 ||
        typeof snapshot.updatedAt !== "number" || typeof snapshot.verifiedAt !== "number") return false;
    return now() - snapshot.verifiedAt <= MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS;
}

function merchantTrioStoreInventoryRecovery(snapshot) {
    if (!snapshot || !snapshot.name || !merchantTrioInventoryRecoveryUsable(snapshot, snapshot.name)) return false;
    try { return alStorageWrite(merchantTrioInventoryRecoveryKey(snapshot.name), snapshot); } catch (_) { return false; }
}

function merchantTrioReadInventoryRecovery(name) {
    try {
        var snapshot = alStorageRead(merchantTrioInventoryRecoveryKey(name), null);
        return merchantTrioInventoryRecoveryUsable(snapshot, name) ? snapshot : null;
    } catch (_) {
        return null;
    }
}

function merchantTrioBankLiveReady() {
    if (!character || !character.name || !character.bank || typeof character.bank !== "object") return false;
    return Object.keys(character.bank).some(function (pack) {
        return /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]);
    });
}

function merchantTrioBankSnapshot() {
    if (!merchantTrioBankLiveReady()) return null;
    var packs = {};
    Object.keys(character.bank).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(character.bank[pack])) return;
        packs[pack] = character.bank[pack].map(merchantTrioInventoryCloneItem);
    });
    return {
        name: character.name,
        packs: packs,
        gold: Math.max(0, Math.round(character.bank.gold || 0)),
        updatedAt: now(),
        verified: true,
        verifiedAt: now()
    };
}

function merchantTrioBankRecoveryUsable(snapshot, name) {
    if (!snapshot || snapshot.name !== name || snapshot.verified !== true ||
        !snapshot.packs || typeof snapshot.packs !== "object" ||
        typeof snapshot.updatedAt !== "number" || typeof snapshot.verifiedAt !== "number") return false;
    var hasPack = Object.keys(snapshot.packs).some(function (pack) {
        return /^items\d+$/.test(pack) && Array.isArray(snapshot.packs[pack]);
    });
    return hasPack && now() - snapshot.verifiedAt <= MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS;
}

function merchantTrioStoreBankRecovery(snapshot) {
    if (!snapshot || !snapshot.name || !merchantTrioBankRecoveryUsable(snapshot, snapshot.name)) return false;
    try { return alStorageWrite(merchantTrioBankRecoveryKey(snapshot.name), snapshot); } catch (_) { return false; }
}

function merchantTrioReadBankRecovery(name) {
    try {
        var snapshot = alStorageRead(merchantTrioBankRecoveryKey(name), null);
        return merchantTrioBankRecoveryUsable(snapshot, name) ? snapshot : null;
    } catch (_) {
        return null;
    }
}

function merchantTrioInventoryLocalSnapshot() {
    var items = (character.items || []).map(merchantTrioInventoryCloneItem);
    var slots = merchantTrioEquipmentSlotsSnapshot();
    return {
        name: character.name,
        items: items,
        size: items.length,
        slots: slots,
        gold: Math.max(0, Math.round(character.gold || 0)),
        updatedAt: now()
    };
}

function merchantTrioInventoryRequest(name) {
    if (merchantTrioActiveTeam().indexOf(name) === -1 && name !== character.name) return;
    var key = merchantTrioInventoryResponseKey(name);
    var requestId = character.name + "-" + now() + "-" + Math.floor(Math.random() * 1000000);
    merchantTrioInventoryPending[name] = requestId;
    if (name === character.name) {
        if (!merchantTrioInventoryLiveReady()) return;
        var localSnapshot = merchantTrioInventoryLocalSnapshot();
        localSnapshot.verified = true;
        localSnapshot.verifiedAt = now();
        set(key, localSnapshot);
        merchantTrioStoreInventoryRecovery(localSnapshot);
        merchantTrioStoreBankRecovery(merchantTrioBankSnapshot());
        merchantTrioStoreEquipmentSnapshot(name, localSnapshot.slots, localSnapshot.updatedAt);
        return;
    }
    if (typeof send_cm !== "function") {
        game_log("Cannot sync " + name + " inventory: send_cm is unavailable.", "orange");
        return;
    }
    try {
        send_cm(name, { type: MERCHANT_TRIO_INVENTORY_REQUEST_TYPE, requestId: requestId });
    } catch (error) {
        game_log("Couldn't request " + name + " inventory: " + (error.message || error), "orange");
    }
}

function merchantTrioInventoryRequestAll() {
    merchantTrioActiveTeam().forEach(merchantTrioInventoryRequest);
}

var MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant, "MerchantTrioUI", "inventoryControlRequest", "droid_trio_inventory_control_v1");

function merchantTrioInventoryProcessExternalRequest() {
    if (!character || character.name !== MERCHANT_CONFIG.merchant) return;

    var request = null;
    try { request = get(MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) || request.handledAt) return;

    var requestId = typeof request.id === "string" ? request.id : "";
    var requestedAt = Number(request.requestedAt) || 0;
    if (!requestId || requestId.length > 120 || request.source !== "CaracAL+" ||
        !requestedAt || now() - requestedAt > 120000 || requestedAt > now() + 30000) return;

    var ok = false;
    var message = "Unsupported Trio Inventory action.";
    var action = String(request.action || "");
    try {
        if (action === "syncAll") {
            merchantTrioInventoryRequestAll();
            ok = true;
            message = "Inventory sync requested for the active Trio.";
        } else if (action === "sync" && merchantTrioActiveTeam().indexOf(String(request.name || "")) !== -1) {
            merchantTrioInventoryRequest(String(request.name));
            ok = true;
            message = "Inventory sync requested for " + String(request.name) + ".";
        }
    } catch (error) {
        message = "Inventory sync failed: " + String(error && error.message || error);
        logError("CaracAL Trio Inventory control", error, "system");
    }

    request.handledAt = now();
    request.handledBy = character.name;
    request.ok = ok;
    request.message = message;
    try { set(MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY, request); } catch (error) {
        logError("CaracAL Trio Inventory acknowledgement", error, "system");
    }
}

function requestMerchantServerSwitch(region, id) {
    if (character.rip) return false;
    if (typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) {
        game_log("The Trio stays on its home server until the Ponty sweep is over.", "orange");
        return false;
    }
    var match = merchantAvailableServers().filter(function (entry) {
        return entry.region === region && entry.name === id;
    })[0];
    if (!match) return false;
    if (server.region === region && server.id === id) return "current";

    var request = {
        owner: MERCHANT_CONFIG.leader,
        region: region,
        id: id,
        requestedAt: now(),
        commandId: character.name + ":" + now() + ":" + region + ":" + id,
        switchAt: null,
        cancelled: false
    };
    set(MERCHANT_SERVER_SWITCH_KEY, request);
    merchantActivity("courier", "Requested coordinated trio switch to " + region + " " + id + ".", "info");
    handleMerchantServerSwitch();
    return true;
}

function requestPontyRun() {
    if (!MERCHANT_CONFIG.ponty || !MERCHANT_CONFIG.ponty.enabled) {
        game_log("Ponty buying is disabled in configuration.", "orange");
        merchantActivity("market", "Manual Ponty request ignored because Ponty buying is disabled.", "warning");
        return false;
    }
    if (typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) {
        mrt.forcePonty = false;
        setMerchantStep("Ponty server sweep already in progress");
        merchantActivity("market", "Manual Ponty request is already covered by the active server sweep.", "info");
        return true;
    }
    mrt.forcePonty = true;
    game_log("Ponty run queued from the merchant dashboard.", "#f0c766");
    merchantActivity("market", "Manual Ponty run requested from the dashboard.", "info");
    mainLoop();
    return true;
}

if (Array.isArray(savedReturnQueue)) mrt.courierReturnQueue = savedReturnQueue;

merchantOn("item_received", function (data) {

    invalidateInventoryCaches();
    if (!data || MERCHANT_TEAM.indexOf(data.from) === -1) return;
    courierReceivedStacks[data.from] = (courierReceivedStacks[data.from] || 0) + 1;
    mrt.sessionPickupStacks++;
    if (typeof courierReceiveGear === "function") courierReceiveGear(data);
});

merchantOn("cm", function (msg) {
    if (!msg || !msg.message) return;
    var cmd = msg.message;
    var inventoryResponse = typeof MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE !== "undefined" && cmd.type === MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE;
    var trioMember = inventoryResponse && typeof merchantTrioActiveTeam === "function" && merchantTrioActiveTeam().indexOf(msg.name) !== -1;
    if (!isTrusted(msg.name) && !trioMember) return;
    if (typeof MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE !== "undefined" &&
        typeof merchantTrioInventoryPending !== "undefined" &&
        cmd.type === MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE) {
        if ((MERCHANT_TEAM.indexOf(msg.name) === -1 && !trioMember) ||
            merchantTrioInventoryPending[msg.name] !== cmd.requestId ||
            !Array.isArray(cmd.items)) return;
        set(merchantTrioInventoryResponseKey(msg.name), {
            name: msg.name,
            items: cmd.items,
            size: typeof cmd.size === "number" ? cmd.size : cmd.items.length,
            slots: cmd.slots && typeof cmd.slots === "object" ? cmd.slots : null,
            gold: typeof cmd.gold === "number" && isFinite(cmd.gold) ? Math.max(0, Math.round(cmd.gold)) : null,
            updatedAt: typeof cmd.updatedAt === "number" ? cmd.updatedAt : now()
        });
        if (cmd.slots && typeof merchantTrioStoreEquipmentSnapshot === "function") {
            merchantTrioStoreEquipmentSnapshot(msg.name, cmd.slots, cmd.updatedAt);
        }
        delete merchantTrioInventoryPending[msg.name];
        if (typeof merchantRefreshTrioInventoryPanel === "function") merchantRefreshTrioInventoryPanel();
        return;
    }
    if (cmd.type !== "merchant") return;

    if (cmd.action === "status") {
        send_cm(msg.name, { type: "merchant_status", status: statusSnapshot() });
    } else if (cmd.action === "bank") {
        mrt.forceBank = true;
        merchantActivity("banking", "Bank run requested by " + msg.name + ".", "info");
    } else if (cmd.action === "supply" && MERCHANT_CONFIG.supplies.enabled) {
        if (!enqueuePendingDelivery({ receiver: msg.name, item: cmd.item, quantity: cmd.quantity })) return;
        merchantActivity("supplies", "Supply request from " + msg.name + ": " +
            (cmd.quantity || 1) + " × " + cmd.item + ".", "info");
    } else if (cmd.action === "gold" && MERCHANT_CONFIG.supplies.enabled) {
        if (!enqueuePendingDelivery({ receiver: msg.name, gold: cmd.quantity })) return;
        merchantActivity("supplies", "Gold request from " + msg.name + ": " +
            Math.max(0, Math.floor(cmd.quantity || 0)).toLocaleString() + ".", "info");
    }
});
