var SLOT_SHARED = 1;
var SLOT_SAFE_CRAFT = 2;
var SLOT_ROGUE_CONFIG = 85;
var SLOT_ROGUE_RANGE = 96;
var SLOT_TRIO_BASE = 47;
var SLOT_TRIO_CONFIG = 48;
var SLOT_TRIO_ROGUE_MEMBER = 94;
var SLOT_TRIO_STATE = 50;
var SLOT_TRIO_TEAM_STATE = 52;
var SLOT_TRIO_SERVER_SWITCH = 53;
var SLOT_TRIO_ROLE_COMBAT = 56;
var SLOT_COMBAT = 3;
var SLOT_TRIO_TRACKTRIX = 97;
var SLOT_TRIO_MONSTER_CHOICE = 72;
var SLOT_MONSTER_SELECT = 4;
var SLOT_TRIO_TRAVEL = 75;
var SLOT_TRIO_CAVE = 55;
var SLOT_TRIO_MOVEMENT = 5;
var SLOT_FARM_METRICS = 6;
var SLOT_TRIO_MAINTENANCE = 69;
var SLOT_TRIO_COURIER_SERVICE = 71;
var SLOT_COURIER_CLIENT = 7;
var SLOT_MONSTER_HUNT_CORE = 76;
var SLOT_MONSTER_HUNT_PLAN = 77;
var SLOT_MONSTER_HUNT = 9;
var SLOT_TRIO_DASHBOARD_CORE = 31;
var SLOT_TRIO_UPGRADE = 33;
var SLOT_TRIO_STATUS_PANEL = 32;
var SLOT_TRIO_OPTIONS_PANEL = 34;
var SLOT_TRIO_HUNT_PANEL = 35;
var SLOT_TRIO_METRICS_GRAPHS = 36;
var SLOT_TRIO_DASHBOARD = 8;
var SLOT_CARACAL_PUBLISHER = 98;

var IN_LITE_AND_FULL = "lite+full";
var IN_FULL_ONLY = "full";

var trioModules = [
    [SLOT_SHARED,               IN_LITE_AND_FULL],
    [SLOT_SAFE_CRAFT,           IN_LITE_AND_FULL],
    [SLOT_ROGUE_CONFIG,         IN_LITE_AND_FULL],
    [SLOT_ROGUE_RANGE,          IN_LITE_AND_FULL],

    [SLOT_TRIO_BASE,            IN_LITE_AND_FULL],
    [SLOT_TRIO_CONFIG,          IN_LITE_AND_FULL],
    [SLOT_TRIO_ROGUE_MEMBER,    IN_LITE_AND_FULL],
    [SLOT_TRIO_STATE,           IN_LITE_AND_FULL],
    [SLOT_TRIO_TEAM_STATE,      IN_LITE_AND_FULL],
    [22,                        IN_LITE_AND_FULL],
    [SLOT_TRIO_SERVER_SWITCH,   IN_LITE_AND_FULL],
    [SLOT_TRIO_ROLE_COMBAT,     IN_LITE_AND_FULL],

    [SLOT_COMBAT,               IN_LITE_AND_FULL],
    [SLOT_TRIO_TRACKTRIX,       IN_LITE_AND_FULL],
    [SLOT_TRIO_MONSTER_CHOICE,  IN_LITE_AND_FULL],
    [SLOT_MONSTER_SELECT,       IN_LITE_AND_FULL],
    [SLOT_TRIO_TRAVEL,          IN_LITE_AND_FULL],
    [SLOT_TRIO_CAVE,            IN_LITE_AND_FULL],
    [SLOT_TRIO_MOVEMENT,        IN_LITE_AND_FULL],
    [SLOT_FARM_METRICS,         IN_LITE_AND_FULL],
    [SLOT_TRIO_MAINTENANCE,     IN_LITE_AND_FULL],
    [SLOT_TRIO_UPGRADE,         IN_LITE_AND_FULL],
    [SLOT_TRIO_COURIER_SERVICE, IN_LITE_AND_FULL],
    [SLOT_COURIER_CLIENT,       IN_LITE_AND_FULL],
    [SLOT_MONSTER_HUNT_CORE,    IN_LITE_AND_FULL],
    [SLOT_MONSTER_HUNT_PLAN,    IN_LITE_AND_FULL],
    [SLOT_MONSTER_HUNT,         IN_LITE_AND_FULL],

    [SLOT_TRIO_DASHBOARD_CORE,  IN_FULL_ONLY],
    [SLOT_TRIO_STATUS_PANEL,    IN_FULL_ONLY],
    [SLOT_TRIO_OPTIONS_PANEL,   IN_FULL_ONLY],
    [SLOT_TRIO_HUNT_PANEL,      IN_FULL_ONLY],
    [SLOT_TRIO_METRICS_GRAPHS,  IN_FULL_ONLY],
    [SLOT_TRIO_DASHBOARD,       IN_FULL_ONLY],

    [SLOT_CARACAL_PUBLISHER,    IN_LITE_AND_FULL]
];

function trioSlotsForMode(includeFullOnly) {
    return trioModules
        .filter(function (entry) { return includeFullOnly || entry[1] === IN_LITE_AND_FULL; })
        .map(function (entry) { return entry[0]; });
}

var trioModuleSlotsLite = trioSlotsForMode(false);
var trioModuleSlotsFull = trioSlotsForMode(true);

var trioModuleSlots = trioModuleSlotsLite;
var TRIO_UI_DISABLED = trioModuleSlots === trioModuleSlotsLite;

var trioLargeYieldSlots = [SLOT_TRIO_STATUS_PANEL, SLOT_TRIO_HUNT_PANEL, SLOT_TRIO_METRICS_GRAPHS, SLOT_MONSTER_HUNT_PLAN, SLOT_TRIO_ROLE_COMBAT, SLOT_MONSTER_SELECT, SLOT_TRIO_TRAVEL, SLOT_TRIO_MAINTENANCE, SLOT_TRIO_COURIER_SERVICE, SLOT_TRIO_OPTIONS_PANEL];

var trioModuleIndex = 0;
var trioModuleTimer = null;
var trioLoaderStopped = false;

/** Placeholder mainLoop (just clears the target) until the engine modules define the real one. */
function trioLoaderSafeMainLoop() {
    if (typeof change_target === "function") change_target(null);
}

var mainLoop = trioLoaderSafeMainLoop;

function trioLoaderCleanup() {
    trioLoaderStopped = true;
    if (trioModuleTimer !== null) {
        clearTimeout(trioModuleTimer);
        trioModuleTimer = null;
    }
}

function loadTrioModule(slot) {
    try {
        load_code(slot, function () {
            game_log("Trio module failed to load: slot " + slot, "red");
        });
    } catch (error) {
        game_log("Trio module failed to load: slot " + slot + " (" + error + ")", "red");
        throw error;
    }
}

function loadNextTrioModule() {
    if (trioLoaderStopped || trioModuleIndex >= trioModuleSlots.length) return;
    loadTrioModule(trioModuleSlots[trioModuleIndex++]);
    if (!trioLoaderStopped && trioModuleIndex < trioModuleSlots.length) {
        var nextTrioSlot = trioModuleSlots[trioModuleIndex];
        var trioYieldDelay = (trioLargeYieldSlots.indexOf(nextTrioSlot) !== -1) ? 16 : 0;
        trioModuleTimer = setTimeout(function () {
            trioModuleTimer = null;
            loadNextTrioModule();
        }, trioYieldDelay);
    }
}

(function installTrioLoaderDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" ? on_destroy : null;
    on_destroy = function () {
        trioLoaderCleanup();
        if (previousOnDestroy) previousOnDestroy();
    };
})();

trioModuleTimer = setTimeout(function () {
    trioModuleTimer = null;
    loadNextTrioModule();
}, 0);
