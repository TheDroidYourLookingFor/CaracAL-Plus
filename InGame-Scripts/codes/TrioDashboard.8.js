(function checkTrioDashboardModules() {
    var required = [
        [31, "TrioDashboardCore", "trioDashboardNativeSelection"],
        [32, "TrioStatusPanel", "openTrioPanel"],
        [34, "TrioOptionsPanel", "openTrioOptionsPanel"],
        [35, "TrioHuntPanel", "openTrioHuntPanel"],
        [36, "TrioMetricsGraphs", "startTrioMetricsGraphs"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio dashboard modules not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

exposeTrioDashboardLauncher();

registerTrioMetricsLootSource();

var trioDashboardPreviousOnDestroy = typeof on_destroy === "function" ? on_destroy : null;

function trioDashboardCleanup() {
    try { if (typeof trioLoaderCleanup === "function") trioLoaderCleanup(); } catch (_) { }
    try {
        if (typeof cancelSmartTravel === "function") cancelSmartTravel();
        if (typeof is_moving === "function" && typeof is_transporting === "function" &&
            is_moving(character) && !is_transporting(character)) {
            var stopResult = trioStop("move");
            if (stopResult && stopResult.catch) stopResult.catch(function () {});
        }
    } catch (_) { }
    try { if (typeof alStopLifecycle === "function") alStopLifecycle(); } catch (_) { }

    if (!TRIO_RUNTIME_HEADLESS) {
        try { clear_drawings(); } catch (_) { }
        try { clear_buttons(); } catch (_) { }
    }

    try {
        if (typeof updateInterval !== "undefined" && updateInterval) {
            clearInterval(updateInterval);
            updateInterval = null;
        }
    } catch (_) { }
    try {
        if (typeof trioLogRefreshTimer !== "undefined" && trioLogRefreshTimer) clearTimeout(trioLogRefreshTimer);
        trioLogRefreshTimer = null;
        trioLogRefreshPending = false;
    } catch (_) { }

    try {
        var cleanupKey = "__trioReloadCleanup_" + character.name;
        var cleanup = parent[cleanupKey];
        if (cleanup) {
            (cleanup.intervals || []).forEach(function (id) { clearInterval(id); });
            (cleanup.timeouts || []).forEach(function (id) { clearTimeout(id); });
            (cleanup.listeners || []).forEach(removeTrioCharacterListener);
            (cleanup.socketListeners || []).forEach(function (entry) {
                try { entry[0].off(entry[1], entry[2]); } catch (_) { }
            });
            delete parent[cleanupKey];
        }
    } catch (_) { }

    try {
        var metricsUi = TRIO_METRICS_UI || parent;
        var $ = metricsUi && metricsUi.$;
        if (!$) return;

        if (TRIO_RUNTIME_HEADLESS) {
            var sourceKey = "__trioMetricsLootSource_" + character.name;
            var source = metricsUi[sourceKey];
            if (source && source.handler) {
                removeTrioCharacterListener({ event: "loot", handler: source.handler, id: source.id });
            }
            delete metricsUi[sourceKey];

            var trioMetricsSourceNames = [alTeam().warrior, alTeam().priest, alTeam().ranger];
            TEAM.forEach(function (name) {
                if (trioMetricsSourceNames.indexOf(name) === -1) trioMetricsSourceNames.push(name);
            });
            var anotherTrioMetricsSource = trioMetricsSourceNames.some(function (name) {
                return !!metricsUi["__trioMetricsLootSource_" + name];
            });
            if (anotherTrioMetricsSource) return;

            trioDetachMetricsScrollHandlers(metricsUi);
            metricsUi.$(metricsUi.document).off('keydown.metricsDashboard');
            $("#metricsDashboard, #metricsBackdrop").remove();
        } else {
            trioDetachMetricsScrollHandlers(metricsUi);
            metricsUi.$(metricsUi.document).off('keydown.metricsDashboard');
            $("#metricsbutton, .codebuttonmetrics, #metricsDashboard, #metricsBackdrop").remove();
        }

        if (metricsUi.buttons && metricsUi.buttons.metrics) delete metricsUi.buttons.metrics;
        delete metricsUi.__trioMetricsGraphsLoaded;
        delete metricsUi.__trioMetricsGraphsToggle;
        delete metricsUi.__trioMetricsGraphsStart;
        delete metricsUi.__trioMetricsRecordLoot;
        delete metricsUi.__trioDashboardToggle;
        delete metricsUi.__trioDashboardReady;
    } catch (_) { }
    try {
        set(merchantTrioMetricsStateKey(character.name), { ready: false, updatedAt: now() });
    } catch (_) { }
}

on_destroy = function () {
    try { trioDashboardCleanup(); }
    finally {
        if (trioDashboardPreviousOnDestroy &&
            trioDashboardPreviousOnDestroy !== on_destroy) {
            trioDashboardPreviousOnDestroy();
        }
    }
};

for (var configKey in CONFIG) SESSION_CONFIG_DEFAULTS[configKey] = CONFIG[configKey];
if (typeof MONSTER_HUNT_OPTION_CODE_DEFAULTS !== "undefined") {
    for (var monsterHuntOptionKey in MONSTER_HUNT_OPTION_CODE_DEFAULTS) SESSION_CONFIG_DEFAULTS[monsterHuntOptionKey] = MONSTER_HUNT_OPTION_CODE_DEFAULTS[monsterHuntOptionKey];
}

sessionXpSnapshots[character.name] = {
    startXp: character.xp || 0,
    startLevel: character.level,
    startMaxXp: character.max_xp || 1
};

if (!role) {
    game_log("This code is configured only for the Warrior, Priest and Ranger of the team.", "red");
    throw new Error("Unknown character: " + character.name);
}

if (!TRIO_RUNTIME_HEADLESS) {
    try {
        removeTrioDashboardNodes("#trio_float, #trio_options_float, #trio_server_float, #trio_hunt_float, #trio_hunt_sub_float, #trio_log_float");
    } catch (e) {}
}

if (!TRIO_RUNTIME_HEADLESS && typeof add_top_button === "function") {
    add_top_button("trio_status", "TRIO", openTrioPanel);
    if (!bindTrioDashboardButton()) {
        trioTimeout(bindTrioDashboardButton, 250);
    }
}

if (TRIO_RUNTIME_HEADLESS) {

    TRIO_METRICS_UI.__trioMetricsGraphsStart = startTrioMetricsGraphs;
} else {
    startTrioMetricsGraphs();
}

if (!TRIO_RUNTIME_HEADLESS && TRIO_METRICS_UI.__trioMetricsGraphsToggle) {
    trioMetricsGraphsAddButton(TRIO_METRICS_UI.__trioMetricsGraphsToggle);
}
