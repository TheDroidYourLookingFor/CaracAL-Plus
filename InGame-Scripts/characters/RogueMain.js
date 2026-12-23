var rogueMode = "solo";

var rogueTrioWindows = false;

var rogueModeChosen = String(rogueMode).toLowerCase();
if (rogueModeChosen !== "solo" && rogueModeChosen !== "trio") {
    game_log("Rogue: rogueMode must be \"solo\" or \"trio\" (it is " + JSON.stringify(rogueMode) + "), using \"solo\".", "red");
    rogueModeChosen = "solo";
}

rogueMode = rogueModeChosen;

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
var SLOT_TRIO_STATUS_PANEL = 32;
var SLOT_TRIO_OPTIONS_PANEL = 34;
var SLOT_TRIO_HUNT_PANEL = 35;
var SLOT_TRIO_METRICS_GRAPHS = 36;
var SLOT_TRIO_DASHBOARD = 8;

var SLOT_ROGUE_STATS = 86;
var SLOT_ROGUE_COURIER = 88;
var SLOT_ROGUE_COMBAT = 89;
var SLOT_ROGUE_CRAB_FARM = 90;

var IN_SOLO = 1;
var IN_TRIO = 2;
var IN_TRIO_FULL = 4;
var IN_ALL = IN_SOLO | IN_TRIO | IN_TRIO_FULL;
var IN_TRIO_MODE = IN_TRIO | IN_TRIO_FULL;
var IN_SOLO_ONLY = IN_SOLO;
var IN_TRIO_FULL_ONLY = IN_TRIO_FULL;

var rogueModules = [
    [SLOT_SHARED,               IN_ALL],
    [SLOT_SAFE_CRAFT,           IN_TRIO_MODE],
    [SLOT_ROGUE_CONFIG,         IN_ALL],
    [SLOT_ROGUE_RANGE,          IN_ALL],

    [SLOT_TRIO_BASE,            IN_TRIO_MODE],
    [SLOT_TRIO_CONFIG,          IN_TRIO_MODE],
    [SLOT_TRIO_ROGUE_MEMBER,    IN_TRIO_MODE],
    [SLOT_TRIO_STATE,           IN_TRIO_MODE],
    [SLOT_TRIO_TEAM_STATE,      IN_TRIO_MODE],
    [SLOT_TRIO_SERVER_SWITCH,   IN_TRIO_MODE],
    [SLOT_TRIO_ROLE_COMBAT,     IN_TRIO_MODE],

    [SLOT_COMBAT,               IN_TRIO_MODE],
    [SLOT_TRIO_MONSTER_CHOICE,  IN_TRIO_MODE],
    [SLOT_MONSTER_SELECT,       IN_TRIO_MODE],
    [SLOT_TRIO_TRAVEL,          IN_TRIO_MODE],
    [SLOT_TRIO_CAVE,            IN_TRIO_MODE],
    [SLOT_TRIO_MOVEMENT,        IN_TRIO_MODE],
    [SLOT_FARM_METRICS,         IN_TRIO_MODE],
    [SLOT_TRIO_MAINTENANCE,     IN_TRIO_MODE],
    [SLOT_TRIO_COURIER_SERVICE, IN_TRIO_MODE],
    [SLOT_COURIER_CLIENT,       IN_TRIO_MODE],
    [SLOT_MONSTER_HUNT_CORE,    IN_TRIO_MODE],
    [SLOT_MONSTER_HUNT_PLAN,    IN_TRIO_MODE],
    [SLOT_MONSTER_HUNT,         IN_TRIO_MODE],

    [SLOT_TRIO_DASHBOARD_CORE,  IN_TRIO_FULL_ONLY],
    [SLOT_TRIO_STATUS_PANEL,    IN_TRIO_FULL_ONLY],
    [SLOT_TRIO_OPTIONS_PANEL,   IN_TRIO_FULL_ONLY],
    [SLOT_TRIO_HUNT_PANEL,      IN_TRIO_FULL_ONLY],
    [SLOT_TRIO_METRICS_GRAPHS,  IN_TRIO_FULL_ONLY],
    [SLOT_TRIO_DASHBOARD,       IN_TRIO_FULL_ONLY],
    [SLOT_ROGUE_STATS,          IN_SOLO_ONLY],
    [SLOT_ROGUE_COURIER,        IN_SOLO_ONLY],
    [SLOT_ROGUE_COMBAT,         IN_SOLO_ONLY],
    [SLOT_ROGUE_CRAB_FARM,      IN_SOLO_ONLY]
];

var rogueModeMask = rogueMode === "trio" ? (rogueTrioWindows ? IN_TRIO_FULL : IN_TRIO) : IN_SOLO;

var rogueModuleSlots = rogueModules
    .filter(function (entry) { return (entry[1] & rogueModeMask) !== 0; })
    .map(function (entry) { return entry[0]; });

var rogueLargeYieldSlots = [SLOT_ROGUE_COURIER, SLOT_ROGUE_COMBAT, SLOT_ROGUE_CRAB_FARM, SLOT_TRIO_STATUS_PANEL, SLOT_TRIO_HUNT_PANEL, SLOT_TRIO_METRICS_GRAPHS, SLOT_MONSTER_HUNT_PLAN, SLOT_TRIO_ROLE_COMBAT, SLOT_MONSTER_SELECT, SLOT_TRIO_TRAVEL, SLOT_TRIO_MAINTENANCE, SLOT_TRIO_COURIER_SERVICE, SLOT_TRIO_OPTIONS_PANEL, SLOT_ROGUE_STATS];

/**
 * Trio mode: a placeholder mainLoop (just clears the target) until the Trio engine defines the real one. Not defined in solo mode, where the farmer has its own timers
 * and a mainLoop that clears the target every step would fight it.
 */
function rogueLoaderSafeMainLoop() {
    if (typeof change_target === "function") change_target(null);
}

if (rogueMode === "trio") globalThis.mainLoop = rogueLoaderSafeMainLoop;

var rogueModuleIndex = 0;
var rogueModuleTimer = null;
var rogueLoaderStopped = false;

function rogueLoaderCleanup() {
    rogueLoaderStopped = true;
    if (rogueModuleTimer !== null) {
        clearTimeout(rogueModuleTimer);
        rogueModuleTimer = null;
    }
}

function loadRogueModule(slot) {
    try {
        load_code(slot, function () {
            game_log("Rogue module failed to load: slot " + slot, "red");
        });
    } catch (error) {
        game_log("Rogue module failed to load: slot " + slot + " (" + error + ")", "red");
        throw error;
    }
}

function loadNextRogueModule() {
    if (rogueLoaderStopped || rogueModuleIndex >= rogueModuleSlots.length) return;
    loadRogueModule(rogueModuleSlots[rogueModuleIndex++]);
    if (!rogueLoaderStopped && rogueModuleIndex < rogueModuleSlots.length) {
        var nextRogueSlot = rogueModuleSlots[rogueModuleIndex];
        var rogueYieldDelay = (rogueLargeYieldSlots.indexOf(nextRogueSlot) !== -1) ? 16 : 0;
        rogueModuleTimer = setTimeout(function () {
            rogueModuleTimer = null;
            loadNextRogueModule();
        }, rogueYieldDelay);
    }
}

(function installRogueLoaderDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" ? on_destroy : null;
    on_destroy = function () {
        rogueLoaderCleanup();
        if (previousOnDestroy) previousOnDestroy();
    };
})();

rogueModuleTimer = setTimeout(function () {
    rogueModuleTimer = null;
    loadNextRogueModule();
}, 0);
