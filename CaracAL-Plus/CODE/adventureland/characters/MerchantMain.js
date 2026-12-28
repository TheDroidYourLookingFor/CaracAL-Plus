var SLOT_SHARED = 1;
var SLOT_SAFE_CRAFT = 2;
var SLOT_MERCHANT_CONFIG = 80;
var SLOT_LOOT_POLICY = 10;
var SLOT_MERCHANT_CORE = 61;
var SLOT_MERCHANT_BANKING = 63;
var SLOT_MERCHANT_MOVE = 11;
var SLOT_MERCHANT_MLUCK = 57;
var SLOT_MERCHANT_CRAFT_LEDGER = 58;
var SLOT_MERCHANT_PRODUCTION = 60;
var SLOT_MERCHANT_OPS = 12;
var SLOT_MERCHANT_CRAFT = 13;
var SLOT_MERCHANT_COURIER_REQUESTS = 65;
var SLOT_MERCHANT_COURIER = 14;
var SLOT_MERCHANT_GATHER = 15;
var SLOT_MERCHANT_SERVICES = 83;
var SLOT_MERCHANT_PONTY_CYCLE = 29;
var SLOT_MERCHANT_EVENTS = 16;
var SLOT_MERCHANT_BOSS = 81;
var SLOT_MERCHANT_LEVELING = 84;
var SLOT_MERCHANT_TRIO_RUNTIME = 67;
var SLOT_TRIO_RUNTIME = 17;
var SLOT_ROGUE_CONFIG = 85;
var SLOT_MERCHANT_ROGUE_COURIER = 91;
var SLOT_MERCHANT_UI_COMMON = 37;
var SLOT_MERCHANT_PATROL_PREVIEW = 82;
var SLOT_MERCHANT_PATROL_PANEL = 44;
var SLOT_MERCHANT_LOOT_PANEL = 45;
var SLOT_MERCHANT_PONTY_PANEL = 93;
var SLOT_MERCHANT_CONFIG_UI = 24;
var SLOT_MERCHANT_DASHBOARD = 18;
var SLOT_MERCHANT_TRIO_CORE = 38;
var SLOT_MERCHANT_TRIO_INVENTORY = 40;
var SLOT_MERCHANT_TRIO_STATS = 42;
var SLOT_MERCHANT_TRIO_UI = 23;
var SLOT_MERCHANT_TRIO_GRAPHS = 30;
var SLOT_MERCHANT_ACTIVITY_LOG = 25;
var SLOT_MERCHANT_BANK_UI = 27;
var SLOT_MINI_MAP_RENDER = 78;
var SLOT_MINI_MAP = 21;
var SLOT_GEAR_TIERS = 22;
var SLOT_CARACAL_PUBLISHER = 98;

var IN_LITE_AND_FULL = "lite+full";
var IN_FULL_ONLY = "full";

var merchantModules = [
    [SLOT_SHARED,                       IN_LITE_AND_FULL],
    [SLOT_SAFE_CRAFT,                   IN_LITE_AND_FULL],

    [SLOT_MERCHANT_CONFIG,              IN_LITE_AND_FULL],
    [SLOT_LOOT_POLICY,                  IN_LITE_AND_FULL],
    [SLOT_MERCHANT_CORE,                IN_LITE_AND_FULL],
    [SLOT_MERCHANT_BANKING,             IN_LITE_AND_FULL],
    [SLOT_MERCHANT_MOVE,                IN_LITE_AND_FULL],
    [SLOT_MERCHANT_MLUCK,               IN_LITE_AND_FULL],
    [SLOT_MERCHANT_CRAFT_LEDGER,        IN_LITE_AND_FULL],
    [SLOT_MERCHANT_PRODUCTION,          IN_LITE_AND_FULL],
    [SLOT_MERCHANT_OPS,                 IN_LITE_AND_FULL],
    [SLOT_MERCHANT_CRAFT,               IN_LITE_AND_FULL],
    [SLOT_MERCHANT_COURIER_REQUESTS,    IN_LITE_AND_FULL],
    [SLOT_MERCHANT_COURIER,             IN_LITE_AND_FULL],
    [SLOT_MERCHANT_GATHER,              IN_LITE_AND_FULL],
    [SLOT_MERCHANT_SERVICES,            IN_LITE_AND_FULL],
    [SLOT_MERCHANT_PONTY_CYCLE,         IN_LITE_AND_FULL],
    [SLOT_MERCHANT_EVENTS,              IN_LITE_AND_FULL],
    [SLOT_MERCHANT_BOSS, IN_LITE_AND_FULL],
    [SLOT_MERCHANT_LEVELING, IN_LITE_AND_FULL],
    [SLOT_MERCHANT_TRIO_RUNTIME,        IN_LITE_AND_FULL],
    [SLOT_ROGUE_CONFIG,                 IN_LITE_AND_FULL],
    [SLOT_MERCHANT_ROGUE_COURIER,       IN_LITE_AND_FULL],
    [SLOT_TRIO_RUNTIME,                 IN_LITE_AND_FULL],

    [SLOT_MERCHANT_UI_COMMON,           IN_FULL_ONLY],

    [SLOT_MERCHANT_TRIO_CORE,           IN_FULL_ONLY],
    [SLOT_MERCHANT_TRIO_INVENTORY,      IN_FULL_ONLY],
    [SLOT_MERCHANT_TRIO_STATS,          IN_FULL_ONLY],
    [SLOT_MERCHANT_TRIO_UI,             IN_FULL_ONLY],
    [SLOT_MERCHANT_TRIO_GRAPHS,         IN_FULL_ONLY],

    [SLOT_MERCHANT_PATROL_PREVIEW,      IN_FULL_ONLY],
    [SLOT_MERCHANT_PATROL_PANEL,        IN_FULL_ONLY],
    [SLOT_MERCHANT_LOOT_PANEL,          IN_FULL_ONLY],
    [SLOT_MERCHANT_PONTY_PANEL,         IN_FULL_ONLY],
    [SLOT_MERCHANT_CONFIG_UI,           IN_FULL_ONLY],

    [SLOT_MERCHANT_ACTIVITY_LOG,        IN_FULL_ONLY],
    [SLOT_MERCHANT_BANK_UI,             IN_FULL_ONLY],

    [SLOT_MERCHANT_DASHBOARD,           IN_FULL_ONLY],
    [SLOT_MINI_MAP_RENDER,              IN_FULL_ONLY],
    [SLOT_MINI_MAP,                     IN_FULL_ONLY],
    [SLOT_GEAR_TIERS,                   IN_FULL_ONLY],

    [SLOT_CARACAL_PUBLISHER,            IN_LITE_AND_FULL]
];

function merchantSlotsForMode(includeFullOnly) {
    return merchantModules
        .filter(function (entry) { return includeFullOnly || entry[1] === IN_LITE_AND_FULL; })
        .map(function (entry) { return entry[0]; });
}

var merchantModuleSlotsLite = merchantSlotsForMode(false);
var merchantModuleSlotsFull = merchantSlotsForMode(true);

/** CaracAL+ has no screen: its dashboards show all of this, so the windows are not even fetched there. */
function merchantHasNoScreen() {
    try { return !!(parent && parent.no_graphics && parent.caracalNative && parent.caracalNative.records); } catch (_) { return false; }
}

var merchantModuleSlots = merchantHasNoScreen() ? merchantModuleSlotsLite : merchantModuleSlotsFull;

var merchantDeferredModuleSlots = merchantModuleSlots === merchantModuleSlotsFull ?
    merchantModules.filter(function (entry) { return entry[1] === IN_FULL_ONLY; })
        .map(function (entry) { return entry[0]; }) : [];
var merchantStartupModuleSlots = merchantModuleSlots.filter(function (slot) {
    return merchantDeferredModuleSlots.indexOf(slot) === -1;
});

var merchantLargeYieldSlots = [
    SLOT_MERCHANT_COURIER,
    SLOT_MERCHANT_CONFIG_UI,
    SLOT_MERCHANT_TRIO_INVENTORY,
    SLOT_MERCHANT_TRIO_STATS,
    SLOT_MERCHANT_TRIO_UI,
    SLOT_MERCHANT_PATROL_PANEL,
    SLOT_MERCHANT_LOOT_PANEL,
    SLOT_MERCHANT_TRIO_RUNTIME,
    SLOT_MINI_MAP_RENDER,
    SLOT_MINI_MAP,
    SLOT_MERCHANT_PATROL_PREVIEW,
    SLOT_MERCHANT_SERVICES,
    SLOT_MERCHANT_CRAFT,
    SLOT_LOOT_POLICY,
    SLOT_MERCHANT_MOVE,
    SLOT_MERCHANT_CRAFT_LEDGER,
    SLOT_MERCHANT_COURIER_REQUESTS,
    SLOT_MERCHANT_PONTY_PANEL,
    SLOT_MERCHANT_TRIO_CORE,
    SLOT_MERCHANT_ACTIVITY_LOG,
    SLOT_MERCHANT_BANK_UI
];

var merchantModuleTimer = null;
var merchantLoaderStopped = false;
var merchantDeferredModuleDelayMs = 250;

function merchantLoaderCleanup() {
    merchantLoaderStopped = true;
    if (merchantModuleTimer !== null) {
        clearTimeout(merchantModuleTimer);
        merchantModuleTimer = null;
    }
}

function merchantLocalModuleCode(slot) {
    try {
        if (typeof parent !== "undefined" && typeof parent.get_code_file === "function") {
            var code = parent.get_code_file(slot);
            if (typeof code === "string") return code;
        }
    } catch (_) { }
    return null;
}

function merchantFetchModuleCode(slot) {
    var localCode = merchantLocalModuleCode(slot);
    if (localCode !== null) return Promise.resolve(localCode);
    if (typeof fetch !== "function") return Promise.resolve(null);

    var url = "/code.js?name=" + encodeURIComponent(slot) +
        "&xrequire=1&timestamp=" + Date.now();
    return fetch(url, { credentials: "same-origin", cache: "no-store" }).then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status + " while loading slot " + slot);
        return response.text();
    }).then(function (code) {
        if (/^\s*throw\(\s*['\"]xrequire:\s*Code not found/.test(code)) {
            throw new Error("Code not found for slot " + slot);
        }
        return code;
    });
}

function merchantExecuteModule(slot, code) {
    if (typeof parent !== "undefined" && parent !== globalThis && parent.caracAL &&
        typeof parent.caracAL.load_scripts === "function") {
        loadMerchantModuleLegacy(slot);
        return;
    }
    var library = document.createElement("script");
    library.type = "text/javascript";
    library.text = code;
    library.onerror = function () {
        game_log("Merchant module failed to load: slot " + slot, "red");
    };
    document.getElementsByTagName("head")[0].appendChild(library);
}

function loadMerchantModuleLegacy(slot) {
    try {
        load_code(slot, function () {
            game_log("Merchant module failed to load: slot " + slot, "red");
        });
    } catch (error) {
        game_log("Merchant module failed to load: slot " + slot + " (" + error + ")", "red");
        throw error;
    }
}

function merchantDeferredModuleLoadBlocked() {
    return typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive();
}

function merchantRefreshDeferredButtons() {
    try {
        if (typeof merchantBankViewerAddButton === "function") merchantBankViewerAddButton();
        if (typeof merchantTrioInventoryAddButton === "function") merchantTrioInventoryAddButton();
        if (typeof merchantTrioRuntimeAddButton === "function") merchantTrioRuntimeAddButton();
        if (typeof merchantTrioDashboardAddButton === "function") merchantTrioDashboardAddButton();
    } catch (error) {
        game_log("Merchant optional UI refresh failed: " + error, "orange");
    }
}

function merchantModuleYieldDelay(nextSlot) {
    return nextSlot !== undefined && merchantLargeYieldSlots.indexOf(nextSlot) !== -1 ? 16 : 0;
}

function merchantScheduleModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty, delay) {
    merchantModuleTimer = setTimeout(function () {
        merchantModuleTimer = null;
        merchantLoadModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty);
    }, delay);
}

function merchantLoadModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty) {
    if (merchantLoaderStopped) return;
    if (index >= slots.length) {
        if (onComplete) onComplete();
        return;
    }
    if (pauseDuringPonty && merchantDeferredModuleLoadBlocked()) {
        merchantScheduleModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty, 1000);
        return;
    }

    var slot = slots[index];
    Promise.resolve(codePromises[index]).then(function (code) {
        if (merchantLoaderStopped) return;
        if (pauseDuringPonty && merchantDeferredModuleLoadBlocked()) {
            merchantScheduleModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty, 1000);
            return;
        }
        if (typeof code === "string") merchantExecuteModule(slot, code);
        else loadMerchantModuleLegacy(slot);
        if (index + 1 < slots.length) {
            merchantScheduleModuleSequence(slots, codePromises, index + 1, onComplete, pauseDuringPonty,
                merchantModuleYieldDelay(slots[index + 1]));
        } else if (onComplete) {
            onComplete();
        }
    }, function (error) {
        if (merchantLoaderStopped) return;
        if (pauseDuringPonty && merchantDeferredModuleLoadBlocked()) {
            merchantScheduleModuleSequence(slots, codePromises, index, onComplete, pauseDuringPonty, 1000);
            return;
        }
        game_log("Merchant module fetch failed: slot " + slot + " (" + error + ")", "orange");
        loadMerchantModuleLegacy(slot);
        if (index + 1 < slots.length) {
            merchantScheduleModuleSequence(slots, codePromises, index + 1, onComplete, pauseDuringPonty,
                merchantModuleYieldDelay(slots[index + 1]));
        } else if (onComplete) {
            onComplete();
        }
    });
}

function merchantBeginDeferredModules() {
    if (merchantLoaderStopped) return;
    if (merchantDeferredModuleLoadBlocked()) {
        merchantScheduleModuleSequence([], [], 0, merchantBeginDeferredModules, false, 1000);
        return;
    }
    var codePromises = merchantDeferredModuleSlots.map(merchantFetchModuleCode);
    merchantLoadModuleSequence(merchantDeferredModuleSlots, codePromises, 0, merchantRefreshDeferredButtons, true);
}

function merchantBeginStartupModules() {
    var codePromises = merchantStartupModuleSlots.map(merchantFetchModuleCode);
    merchantLoadModuleSequence(merchantStartupModuleSlots, codePromises, 0, function () {
        if (!merchantLoaderStopped) {
            merchantScheduleModuleSequence([], [], 0, merchantBeginDeferredModules, false,
                merchantDeferredModuleSlots.length ? merchantDeferredModuleDelayMs : 0);
        }
    }, false);
}

(function installMerchantLoaderDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" ? on_destroy : null;
    on_destroy = function () {
        merchantLoaderCleanup();
        if (previousOnDestroy) previousOnDestroy();
    };
})();

merchantModuleTimer = setTimeout(function () {
    merchantModuleTimer = null;
    merchantBeginStartupModules();
}, 0);
