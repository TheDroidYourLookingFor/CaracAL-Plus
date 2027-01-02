(function checkMerchantLootPolicyModules() {
    var required = [
        [80, "MerchantConfig", "MERCHANT_CONFIG"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] === "undefined"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant config parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var MERCHANT_TEAM = alTeam().members.slice();

var MERCHANT_TRIO_ROSTER_MAX_AGE_MS = 90000;

var merchantTrioRosterCache = { at: 0, team: null, rogue: null, leftOut: null };

function merchantTrioRosterMaxAgeMs() {
    var configured = typeof ROGUE_CONFIG !== "undefined" && ROGUE_CONFIG && ROGUE_CONFIG.trio && Number(ROGUE_CONFIG.trio.presenceMaxAgeMs);
    return configured > 0 ? configured : MERCHANT_TRIO_ROSTER_MAX_AGE_MS;
}

function merchantTrioRosterCompute() {
    var timestamp = now();
    var maxAge = merchantTrioRosterMaxAgeMs();
    var team = MERCHANT_TEAM.slice();
    var rogue = null, leftOut = null;
    if (alTeam().loneWolf) return { at: timestamp, team: team, rogue: null, leftOut: null };

    var presence = null;
    try { if (typeof ROGUE_PRESENCE_KEY !== "undefined") presence = get(ROGUE_PRESENCE_KEY); } catch (_) { }
    if (presence && presence.mode === "trio" && presence.ctype === "rogue" && presence.name && presence.updatedAt &&
        timestamp - presence.updatedAt <= maxAge && presence.name !== MERCHANT_CONFIG.merchant &&
        MERCHANT_TEAM.indexOf(presence.name) === -1) {
        var names = (typeof ROGUE_CONFIG !== "undefined" && ROGUE_CONFIG && ROGUE_CONFIG.rogueNames) || [];
        if (!names.length || names.indexOf(presence.name) !== -1) rogue = presence.name;
    }

    if (rogue) {
        var ranger = MERCHANT_CONFIG.ranger;
        var index = team.indexOf(ranger);
        var state = null;
        try { state = get(merchantTrioStateKey(ranger)); } catch (_) { }
        var rangerReports = !!(state && state.name === ranger && typeof state.updatedAt === "number" &&
            state.runtimeActive !== false && timestamp - state.updatedAt <= maxAge);
        if (index !== -1 && !rangerReports) {
            team[index] = rogue;
            leftOut = ranger;
        } else {
            team.push(rogue);
        }
    }
    return { at: timestamp, team: team, rogue: rogue, leftOut: leftOut };
}

function merchantTrioRosterRefresh() {
    var cache = merchantTrioRosterCache;
    if (cache.team && now() - cache.at < 500) return cache;
    try {
        merchantTrioRosterCache = merchantTrioRosterCompute();
    } catch (_) {
        merchantTrioRosterCache = { at: now(), team: MERCHANT_TEAM.slice(), rogue: null, leftOut: null };
    }
    return merchantTrioRosterCache;
}

/** The names that make up the Trio right now, in display order (Warrior, Priest, then the Ranger or the Rogue that replaced it). */
function merchantTrioActiveTeam() {
    return merchantTrioRosterRefresh().team.slice();
}

/** The Rogue that is part of the Trio (trio mode, announcing), or null. */
function merchantTrioRogueName() {
    return merchantTrioRosterRefresh().rogue;
}

/** The fixed Trio member that is currently not part of it (the Ranger while the Rogue replaces it), or null. */
function merchantTrioLeftOutName() {
    return merchantTrioRosterRefresh().leftOut;
}

var MERCHANT_TRIO_RUNTIME_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "TrioRuntime", "runtime", "droid_trio_runtime_v1");

var MERCHANT_TRIO_STATE_LEGACY_PREFIX = "droid_trio_state_v2_";

var MERCHANT_TRIO_DASHBOARD_CONTROL_KEY = alTeam().loneWolf ?
    alStorageKey(alTeam().leader, "Trio", "dashboardControlWolf") :
    alStorageKey(MERCHANT_CONFIG.merchant, "Trio", "dashboardControl", "droid_trio_dashboard_control_v1");

var MERCHANT_TRIO_METRICS_STATE_LEGACY_PREFIX = "droid_trio_metrics_state_v1_";

var MERCHANT_TRIO_WATCHDOG_STATE_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "TrioRuntime", "watchdogState", "droid_trio_watchdog_state_v1");

var MERCHANT_TRIO_WATCHDOG_LOG_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "TrioRuntime", "watchdogLog", "droid_trio_watchdog_log_v1");

function merchantTrioStateKey(name) {
    return alStorageKey(name, "Trio", "state", MERCHANT_TRIO_STATE_LEGACY_PREFIX + name);
}

function merchantTrioMetricsStateKey(name) {
    return alStorageKey(name, "Trio", "metricsState", MERCHANT_TRIO_METRICS_STATE_LEGACY_PREFIX + name);
}

/**
 * Shared Trio stats snapshot (each Trio character publishes its own, Lite or Full; see
 * FarmMetrics.6.js).  Read by the Merchant's STATS window.
 */
function merchantTrioMetricsDataKey(name) {
    return alStorageKey(name, "Trio", "metricsData", "droid_trio_metrics_data_v1_" + name);
}

function merchantServerSwitchAckKey(name) {
    return alStorageKey(name, "Trio", "serverSwitchAck", MERCHANT_SERVER_SWITCH_ACK_LEGACY_PREFIX + name);
}

var merchantTrioWindowRefs = {};

var merchantTrioRuntimeRestartTimers = {};

var MERCHANT_TRIO_OPTION_GROUPS = [
    { title: "Training and safety", fields: [
        { key: "preferredKillSeconds", label: "Preferred kill time", min: 0.1, max: 120, step: 0.1, unit: "sec" },
        { key: "maxQuickKillSeconds", label: "Maximum kill time", min: 0.1, max: 600, step: 0.5, unit: "sec" },
        { key: "minimumKillsBeforePromotion", label: "Kills before promotion", min: 1, max: 1000, step: 1, integer: true },
        { key: "maximumProgressionHpMultiplier", label: "Maximum HP step-up", min: 1, max: 100, step: 0.5, unit: "x" },
        { key: "requiredReadyMembers", label: "Members needed to promote", min: 1, max: 3, step: 1, integer: true },
        { key: "minimumCombatMembers", label: "Members needed to fight", min: 1, max: 3, step: 1, integer: true },
        { key: "joinLiveEvents", label: "Join live events (Snowman, A/B Testing etc.)", type: "boolean" },
        { key: "grinchHop", label: "Hop servers for the Grinch (needs Grinch ticked)", type: "boolean" },
        { key: "bossPvpServers", label: "Bosses on PvP servers too (players can kill you there)", type: "boolean" },
        { key: "witchCipher", label: "Witch's Cipher first (gathers its ingredients before hunts)", type: "boolean" },
        { key: "dailyCave", label: "Run the daily cave (Cave of Many Dreams)", type: "boolean" }
    ]},
    { title: "Healing and potions", fields: [
        { key: "minimumPullHpRatio", label: "Warrior HP needed for a new pull", min: 25, max: 100, step: 1, factor: 0.01, unit: "%" },
        { key: "enableWarcry", label: "Warrior uses Warcry", type: "boolean" },
        { key: "healBelow", label: "Priest heals below", min: 1, max: 100, step: 1, factor: 0.01, unit: "%" },
        { key: "priestHealingReserveMp", label: "MP reserved for healing", min: 0, max: 100000, step: 50, integer: true },
        { key: "allowPriestAbsorb", label: "Allow Priest to absorb aggro", type: "boolean" },
        { key: "enablePriestRevive", label: "Allow Priest to revive allies", type: "boolean" },
        { key: "potionRestockAt", label: "Restock at or below", min: 0, max: 9999, step: 1, integer: true },
        { key: "potionTarget", label: "Restock both up to", min: 0, max: 9999, step: 1, integer: true },
        { key: "courierEnabled", label: "Use merchant courier", type: "boolean" },
        { key: "autoEquipCourierUpgrades", label: "Equip clear merchant upgrades", type: "boolean" },
        { key: "courierCriticalPotionCount", label: "Self-restock at or below", min: 0, max: 500, step: 1, integer: true },
        { key: "courierTopOffTolerance", label: "Minimum courier restock batch", min: 500, max: 5000, step: 100, integer: true, unit: "pots" },
        { key: "courierCraftingContributionLimit", label: "Maximum crafting contribution per visit", min: 0, max: 1000000, step: 1000, integer: true }
    ]},
    { title: "Monster hunts", fields: [
        { key: "monsterHuntsEnabled", label: "Take Daisy's Monster Hunts", type: "boolean" },
        { key: "monsterHuntMaxMs", label: "Longest hunt to attempt", min: 5, max: 28, step: 1, factor: 60000, unit: "min" }
    ]}
];

var MERCHANT_TRIO_OPTION_DEFAULTS = {
    minMonsterXp: 100, maxMonsterAttack: 300, preferredKillSeconds: 2.5, maxQuickKillSeconds: 45,
    minimumKillsBeforePromotion: 5, maximumProgressionHpMultiplier: 8, requiredReadyMembers: 3,
    minimumCombatMembers: 2, allowMultiTargetSkills: false, joinLiveEvents: true, grinchHop: true, bossPvpServers: false, witchCipher: true, dailyCave: true, enableWarcry: true, enablePriestRevive: true, minimumPullHpRatio: 0.70,
    priestHealingDutyFraction: 0.40, priestMinimumHealCasts: 3, healBelow: 0.90,
    priestHealingReserveMp: 400, allowPriestAbsorb: false, potionHpBelow: 0.70, potionMpBelow: 0.80,
    retreatBelow: 0.22, potionRestockAt: 1500, potionTarget: 5000, courierEnabled: true,
    autoEquipCourierUpgrades: true, courierMaxServiceMs: 45000,
    courierCriticalPotionCount: 10, courierTopOffTolerance: 500, courierCraftingContributionLimit: 0, reassessEveryMs: 15000,
    teammateTimeoutMs: 60000, followDistance: 180, directMoveCooldownMs: 400, travelRetryMs: 5000,
    movementTimeoutMs: 120000,
    autoJoinWarriorServer: true, maintenanceEveryMs: 900000, maintenanceGoldReserve: 50000,
    maintenanceMinUpgradeChance: 0.95, maintenanceMaxUpgradeLevel: 5, maintenanceMaxCompoundLevel: 5,
    starterUpgradeLevel: 1, sellJunkDuringMaintenance: true, junkSellMinValue: 1,
    monsterHuntsEnabled: false, monsterHuntMaxMs: 1320000
};

function merchantCleanupRegistry() {
    if (!parent.__merchantV3Cleanup) parent.__merchantV3Cleanup = { intervals: [], timeouts: [], listeners: [] };
    parent.__merchantV3Cleanup.intervals = parent.__merchantV3Cleanup.intervals || [];
    parent.__merchantV3Cleanup.timeouts = parent.__merchantV3Cleanup.timeouts || [];
    parent.__merchantV3Cleanup.listeners = parent.__merchantV3Cleanup.listeners || [];
    return parent.__merchantV3Cleanup;
}

function merchantInterval(fn, ms) {
    var id = alTrackInterval(fn, ms);
    if (id !== null) merchantCleanupRegistry().intervals.push(id);
    return id;
}

function merchantTimeout(fn, ms) {
    var cleanup = merchantCleanupRegistry();
    var id = alTrackTimeout(function () {
        var index = cleanup.timeouts.indexOf(id);
        if (index !== -1) cleanup.timeouts.splice(index, 1);
        fn();
    }, ms);
    if (id !== null) cleanup.timeouts.push(id);
    return id;
}

function merchantClearTimeout(id) {
    var cleanup = parent.__merchantV3Cleanup;
    if (cleanup && cleanup.timeouts) {
        var index = cleanup.timeouts.indexOf(id);
        if (index !== -1) cleanup.timeouts.splice(index, 1);
    }
    if (typeof alClearTimeout === "function") alClearTimeout(id);
    else clearTimeout(id);
}

function merchantClearInterval(id) {
    var cleanup = parent.__merchantV3Cleanup;
    if (cleanup && cleanup.intervals) {
        var index = cleanup.intervals.indexOf(id);
        if (index !== -1) cleanup.intervals.splice(index, 1);
    }
    if (typeof alClearInterval === "function") alClearInterval(id);
    else clearInterval(id);
}

function removeMerchantCharacterListener(entry) {
    if (!entry || !character || !Array.isArray(character.listeners)) return;
    var event = entry.event || entry[0];
    var handler = entry.handler || entry[1];
    var id = entry.id || entry[2];
    character.listeners = character.listeners.filter(function (listener) {
        if (id && listener.id === id) return false;
        return !(handler && listener.event === event && listener.f === handler);
    });
}

function merchantOn(event, handler) {
    var listenerId = character.on(event, handler);
    merchantCleanupRegistry().listeners.push({ event: event, handler: handler, id: listenerId });
}

(function () {

    ["__merchantV3Cleanup", "__merchantV2Cleanup", "__merchantReloadCleanup"].forEach(function (key) {
        var previous = parent[key];
        if (!previous) return;
        (previous.intervals || []).forEach(function (id) { clearInterval(id); });
        (previous.timeouts || []).forEach(function (id) { clearTimeout(id); });
        (previous.listeners || []).forEach(removeMerchantCharacterListener);
    });
    parent.__merchantV3Cleanup = { intervals: [], timeouts: [], listeners: [] };
})();

function merchantClearRuntimeRestartTimers() {
    if (typeof merchantTrioRuntimeRestartTimers === "undefined" || !merchantTrioRuntimeRestartTimers) return;
    Object.keys(merchantTrioRuntimeRestartTimers).forEach(function (name) {
        try { if (merchantTrioRuntimeRestartTimers[name]) merchantClearTimeout(merchantTrioRuntimeRestartTimers[name]); } catch (_) { }
        delete merchantTrioRuntimeRestartTimers[name];
    });
}

function on_destroy() {
    try { if (typeof merchantLoaderCleanup === "function") merchantLoaderCleanup(); } catch (_) { }
    try {
        if (typeof mrt !== "undefined" && mrt) mrt.cancelRequested = true;
        if (typeof smart !== "undefined" && smart.moving) Promise.resolve(stop("smart")).catch(function () {});
        if (typeof is_moving === "function" && typeof is_transporting === "function" &&
            is_moving(character) && !is_transporting(character)) {
            Promise.resolve(stop("move")).catch(function () {});
        }
        if (character && character.stand && typeof close_stand === "function") {
            Promise.resolve(close_stand()).catch(function () {});
        }
    } catch (_) { }
    try { merchantClearRuntimeRestartTimers(); } catch (_) { }
    try { if (typeof alStopLifecycle === "function") alStopLifecycle(); } catch (_) { }
    try { clear_buttons(); } catch (_) { }
    try {
        if (typeof merchantPatrolRoutePreviewCleanup === "function") merchantPatrolRoutePreviewCleanup();
    } catch (_) { }
    try {
        if (typeof merchantMinimapCleanupUi === "function") merchantMinimapCleanupUi();
    } catch (_) { }
    try {

        if (typeof parent !== "undefined" && parent && typeof parent.$ === "function") {
            parent.$("#merchant_dashboard_button, #bankbutton, #merchant_trio_inventory_button, #merchant_trio_runtime_button, #merchant_trio_options_button, #merchant_trio_hunt_button, #merchant_trio_dashboard_button, #merchant_trio_metrics_button, .codebuttonmerchant_bank_viewer, .codebuttonmerchant_trio_inventory, #merchant_bank_viewer_float, #merchant_dashboard_float, #merchant_trio_dashboard_float, #merchant_trio_runtime_float, #merchant_trio_options_float, #merchant_trio_hunt_float, #merchant_server_float, #merchant_log_float, #merchant_v3_config_float, #merchant_v3_loot_float, #merchant_v3_upgrade_float, #merchant_patrol_route_float, #merchant_patrol_route_preview_float, #merchant_v4_anniversary_float, #merchant_minimap, #merchant_large_map, #merchant_minimap_toggle_button, #gear_tiers_button, #gear_tiers_float").remove();
        }
    } catch (_) { }
    try {
        [typeof merchantPanelInterval !== "undefined" ? merchantPanelInterval : null,
            typeof merchantTrioInventoryPanelInterval !== "undefined" ? merchantTrioInventoryPanelInterval : null,
            typeof merchantServerPanelInterval !== "undefined" ? merchantServerPanelInterval : null,
            typeof merchantUpgradeTableAddonInterval !== "undefined" ? merchantUpgradeTableAddonInterval : null,
            typeof merchantTrioWatchdogInterval !== "undefined" ? merchantTrioWatchdogInterval : null,
            typeof merchantTrioMetricsButtonInterval !== "undefined" && merchantTrioMetricsButtonInterval,
            typeof merchantTrioDashboardButtonInterval !== "undefined" && merchantTrioDashboardButtonInterval,
            typeof merchantTrioDashboardPanelInterval !== "undefined" && merchantTrioDashboardPanelInterval].forEach(function (id) {
            if (id) clearInterval(id);
        });
    } catch (_) { }
    try {
        var cleanup = parent.__merchantV3Cleanup;
        if (cleanup) {
            (cleanup.intervals || []).forEach(function (id) { clearInterval(id); });
            (cleanup.timeouts || []).forEach(function (id) { clearTimeout(id); });
            (cleanup.listeners || []).forEach(removeMerchantCharacterListener);
            delete parent.__merchantV3Cleanup;
        }
    } catch (_) { }

}

function cloneMerchantV3(value) { return JSON.parse(JSON.stringify(value)); }

function mergeMerchantV3(defaults, saved) {
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return cloneMerchantV3(defaults);
    var merged = cloneMerchantV3(defaults);
    Object.keys(saved).forEach(function (key) {
        if (!Object.prototype.hasOwnProperty.call(merged, key)) return;
        if (merged[key] && typeof merged[key] === "object" && !Array.isArray(merged[key]) &&
            saved[key] && typeof saved[key] === "object" && !Array.isArray(saved[key])) {
            merged[key] = mergeMerchantV3(merged[key], saved[key]);
        } else if (typeof saved[key] === typeof merged[key] || merged[key] === null) {
            merged[key] = saved[key];
        }
    });
    return merged;
}

var MERCHANT_V3_DEFAULTS = cloneMerchantV3(MERCHANT_CONFIG);

function saveMerchantV3Settings() {
    set(MERCHANT_V3_SETTINGS_KEY, { version: 1, updatedAt: Date.now(), settings: cloneMerchantV3(MERCHANT_CONFIG) });
}

function saveMerchantV3LootRules() {
    set(MERCHANT_V3_LOOT_SETTINGS_KEY, { version: 1, updatedAt: Date.now(), rules: cloneMerchantV3(MERCHANT_CONFIG.lootRules || {}) });
}

var MERCHANT_HIDDEN_LOOT_ITEMS = {
    computer: true, supercomputer: true, tracker: true,

    hpot0: true, hpot1: true, mpot0: true, mpot1: true, elixirvit0: true, hotchocolate: true,
    scroll0: true, scroll1: true, scroll2: true,
    cscroll0: true, cscroll1: true, cscroll2: true,

    slice_strawberry: true, slice_citrus: true, slice_honey: true, slice_mint: true, slice_blueberry: true, slice_nightberry: true, sixcake: true, anniversarygift: true,
    gift0: true,
    candy0: true, candy1: true,
    guestbook: true, pendant: true,
    stand0: true, stand1: true
};

var MERCHANT_BANKABLE_PROTECTED_ITEMS = {
    scroll0: true, scroll1: true, scroll2: true,
    cscroll0: true, cscroll1: true, cscroll2: true,
    slice_strawberry: true, slice_citrus: true, slice_honey: true,
    slice_mint: true, slice_blueberry: true, slice_nightberry: true
};

var MERCHANT_BANKED_BY_DEFAULT = {
    suckerpunch: true
};

var MERCHANT_GATHERING_TOOL_ITEMS = {
    rod: true, goldrod: true, slimerod: true,
    pickaxe: true, goldpickaxe: true
};

function merchantNeverSellName(name) {
    var seasonal = MERCHANT_CONFIG.seasonal;
    var marketParcelProtected = name === "marketparcel" &&
        (!seasonal || seasonal.preserveMarketParcels !== false);
    var seasonalProtected = seasonal && seasonal.enabled && seasonal.preserveMarketParcels &&
        seasonal.merrit && seasonal.merrit.exchangeItems && seasonal.merrit.exchangeItems.indexOf(name) !== -1;
    return !!(MERCHANT_HIDDEN_LOOT_ITEMS[name] || MERCHANT_GATHERING_TOOL_ITEMS[name] ||
        marketParcelProtected || seasonalProtected);
}

function merchantItemMetadataReady(item) {
    return !!(item && typeof item === "object" && typeof item.name === "string" &&
        item.name && merchantItemDefinition(item));
}

function merchantMovementBroomIsProtected(item) {
    if (!item || item.name !== "broom") return false;
    var mainhand = character && character.slots && character.slots.mainhand;
    if (mainhand && mainhand.name === "broom") return false;

    var best = null;
    (character.items || []).forEach(function (candidate) {
        if (!candidate || candidate.name !== "broom" || candidate.l || candidate.b) return;
        if (!best || itemLevel(candidate) > itemLevel(best)) best = candidate;
    });
    return best === item;
}

function merchantNeverSellItem(item) {
    if (!merchantItemMetadataReady(item)) return true;
    if (merchantMovementBroomIsProtected(item)) return true;
    var explicitAction = merchantLootRuleAction(item);
    if (explicitAction === "bank" || explicitAction === "sell" || explicitAction === "upgrade") return false;
    if (merchantNeverSellName(item.name)) return true;
    var definition = merchantItemDefinition(item);
    var weaponType = definition && String(definition.wtype || "").toLowerCase();
    var itemType = definition && String(definition.type || "").toLowerCase();

    return itemType === "tool" || itemType === "computer" || itemType === "tracker" ||
        weaponType === "rod" || weaponType === "pickaxe";
}

function merchantDeferredSocket(eventName, payload, deferredName) {
    if (!parent.socket || typeof parent.socket.emit !== "function") {
        throw new Error("Socket API unavailable for " + eventName);
    }
    parent.socket.emit(eventName, payload);

    return sleep(750).then(function () { return { success: true, unconfirmed: true, event: deferredName || eventName }; });
}

function merchantInventorySnapshot() {
    return (character.items || []).map(function (item, index) {
        if (!item) return null;
        return { index: index, name: item.name, level: itemLevel(item), q: itemQty(item),
            l: !!item.l, b: !!item.b, data: JSON.stringify(item.data || {}) };
    });
}

function merchantInventoryChanged(before) {
    var after = merchantInventorySnapshot();
    if (!before || before.length !== after.length) return true;
    for (var i = 0; i < after.length; i++) {
        if (JSON.stringify(before[i]) !== JSON.stringify(after[i])) return true;
    }
    return false;
}

function merchantItemDefinition(item) {
    if (!item || typeof item.name !== "string" || !item.name) return null;
    if (typeof G === "undefined" || !G || !G.items || typeof G.items !== "object") return null;
    var definition = G.items[item.name];
    return definition && typeof definition === "object" ? definition : null;
}

function merchantSalvageDefinition(item) {
    if (!item || typeof item.name !== "string" || !item.name ||
        typeof G === "undefined" || !G || !G.dismantle || typeof G.dismantle !== "object") return null;
    var definition = G.dismantle[item.name];
    return definition && typeof definition === "object" ? definition : null;
}

function merchantRecoveredValue(item, definition) {
    var contents = definition && (definition.items || definition.output || definition.result);
    if (!Array.isArray(contents)) return 0;
    var gross = contents.reduce(function (total, entry) {
        var name = Array.isArray(entry) ? entry[1] : entry && (entry.name || entry.item);
        var quantity = Array.isArray(entry) ? (entry[0] || 1) : (entry && (entry.q || entry.quantity || 1));
        var material = name && typeof G !== "undefined" && G && G.items &&
            typeof G.items === "object" && G.items[name];
        return total + (material ? (material.g || 0) * quantity : 0);
    }, 0);
    return Math.max(0, gross - (definition && definition.cost || 0));
}

function normalizeMerchantLootAction(action) {
    action = typeof action === "string" ? action.toLowerCase() : action;

    if (action === "inventory" || action === "protect") return "keep";
    if (action === "combine") return "upgrade";
    if (["keep", "bank", "sell", "upgrade"].indexOf(action) !== -1) return action;
    return "auto";
}

function normalizeMerchantLootExcessAction(action) {
    action = typeof action === "string" ? action.toLowerCase() : action;
    return ["sell", "bank", "keep"].indexOf(action) !== -1 ? action : "sell";
}

/** The most of an item the bank should hold, or null for no limit. */
function normalizeMerchantBankLimit(limit) {
    var value = Math.floor(Number(limit));
    return limit !== null && limit !== "" && value >= 1 && value <= 1e9 ? value : null;
}

/** A loot rule as it is stored: only the fields that belong to its action. */
function merchantStoredLootRule(action, rule) {
    var stored = { action: action };
    if (action === "upgrade") stored.excessAction = normalizeMerchantLootExcessAction(rule && rule.excessAction);
    var limit = action === "bank" ? normalizeMerchantBankLimit(rule && rule.bankLimit) : null;
    if (limit) stored.bankLimit = limit;
    return stored;
}

function merchantLootRule(name) {
    if (!name) return null;
    var rule = MERCHANT_CONFIG.lootRules && MERCHANT_CONFIG.lootRules[name];
    if (!rule && MERCHANT_BANKABLE_PROTECTED_ITEMS[name] && /^slice_/.test(name)) {
        var cakeRule = MERCHANT_CONFIG.lootRules && MERCHANT_CONFIG.lootRules.cake;
        if (cakeRule && normalizeMerchantLootAction(cakeRule.action) === "bank") rule = { action: "bank" };
    }
    if (!rule && MERCHANT_BANKED_BY_DEFAULT[name]) rule = { action: "bank" };
    if (!rule) return null;
    var action = normalizeMerchantLootAction(rule.action);
    return action === "auto" ? null : {
        action: action,
        excessAction: action === "upgrade" ? normalizeMerchantLootExcessAction(rule.excessAction) : null,
        bankLimit: action === "bank" ? normalizeMerchantBankLimit(rule.bankLimit) : null
    };
}

/** The rule set for exactly this titled item, or null for one without a rare title or without a rule of its own. */
function merchantLootTitleRule(item) {
    return item && typeof item === "object" && typeof alRareItem === "function" && alRareItem(item) ? merchantLootRule(alItemKey(item)) : null;
}

/** A titled item follows its own rule. Without one it follows the plain item's, but is banked where that one is sold. */
function merchantLootRuleAction(item) {
    var name = typeof item === "string" ? item : item && item.name, own = merchantLootTitleRule(item);
    var rule = own || merchantLootRule(name), action = rule ? rule.action : "auto";
    if (action === "sell" && !own && typeof alRareItem === "function" && alRareItem(item)) return "bank";
    return (action === "sell" || action === "auto") && item && item.name && typeof standAskedFor === "function" && standAskedFor(item) ? "bank" : action;
}

function merchantLootExcessAction(item) {
    var name = typeof item === "string" ? item : item && item.name;
    var rule = merchantLootRule(name);
    return rule && rule.action === "upgrade" ? rule.excessAction : null;
}

function merchantProductionRule(name, kind) {
    if (!name) return null;
    var list = kind === "compound" ? MERCHANT_CONFIG.production.compoundRules :
        kind === "upgrade" ? MERCHANT_CONFIG.production.upgradeRules :
        (MERCHANT_CONFIG.production.upgradeRules || []).concat(MERCHANT_CONFIG.production.compoundRules || []);
    for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].name === name) return list[i];
    }
    return null;
}

function merchantProductionPolicyActive(itemOrName, kind) {
    var name = typeof itemOrName === "string" ? itemOrName : itemOrName && itemOrName.name;
    if (!name) return false;
    var action = merchantLootRuleAction(itemOrName);
    if (action === "upgrade") return true;

    if (action !== "auto" && action !== "bank" && action !== "keep" || typeof merchantLootTitleRule === "function" && merchantLootTitleRule(itemOrName)) return false;
    var def = typeof itemOrName === "string" ? merchantItemDefinition({ name: name }) : merchantItemDefinition(itemOrName);
    var preferredKind = kind || (def && def.compound && !def.upgrade ? "compound" : "upgrade");
    return !!(merchantProductionRule(name, preferredKind) ||
        merchantProductionRule(name, preferredKind === "compound" ? "upgrade" : "compound"));
}

function merchantUpgradePolicyActive(item, kind) {
    if (!merchantItemMetadataReady(item) || !merchantProductionPolicyActive(item, kind)) return false;
    var def = merchantItemDefinition(item);
    if (!def) return false;
    var preferredKind = kind || (def && def.compound && !def.upgrade ? "compound" : "upgrade");
    var rule = merchantProductionRule(item.name, preferredKind) ||
        merchantProductionRule(item.name, preferredKind === "compound" ? "upgrade" : "compound");
    if (!rule) return false;
    var maxLevel = Math.max(0, Number(rule.maxLevel) || 0);
    return !!(rule && itemLevel(item) < maxLevel);
}

function merchantUpgradeExcessAction(item) {
    var action = merchantLootRuleAction(item) === "upgrade" ? merchantLootExcessAction(item) : null;
    return action === "sell" && typeof alRareItem === "function" && alRareItem(item) ? "bank" : action;
}

var merchantBankCounts = null;

function merchantBankCountsRefresh() {
    var bank = character.bank;
    if (!bank) return;
    var counts = {};
    Object.keys(bank).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(bank[pack])) return;
        bank[pack].forEach(function (item) {
            var key = item && item.name && (typeof alItemKey === "function" ? alItemKey(item) : item.name);
            if (key) counts[key] = (counts[key] || 0) + (item.q || 1);
        });
    });
    merchantBankCounts = counts;
}

/**
 * How many of this inventory stack go over the item's bank limit and are to be sold. The bank's own stock is never sold.
 * Nothing counts as over the limit while the bank's contents are unknown.
 */
function merchantBankLimitExcess(item) {
    var own = merchantLootTitleRule(item), rule = own || item && merchantLootRule(item.name);
    if (!rule || !rule.bankLimit || item.l || item.b || !own && typeof alRareItem === "function" && alRareItem(item)) return 0;
    var keyOf = typeof alItemKey === "function" ? alItemKey : function (entry) { return entry.name; }, key = keyOf(item);
    if (character.bank) merchantBankCountsRefresh();
    if (!merchantBankCounts) return 0;
    var type = String((merchantItemDefinition(item) || {}).type || "").toLowerCase();
    var scrolls = (type === "uscroll" || type === "cscroll") ? (merchantBankScrollPlan() || {}) : null;
    var room = Math.max(0, rule.bankLimit - (merchantBankCounts[key] || 0));
    var stacks = character.items.map(function (entry, index) { return { item: entry, index: index }; }).filter(function (entry) {
        return entry.item && keyOf(entry.item) === key && !entry.item.l && !entry.item.b && (!scrolls || scrolls[entry.index]);
    }).sort(function (a, b) { return itemLevel(b.item) - itemLevel(a.item) || a.index - b.index; });
    for (var i = 0; i < stacks.length; i++) {
        var quantity = stacks[i].item.q || 1;
        var stored = Math.min(quantity, room);
        if (stacks[i].item === item) return quantity - stored;
        room -= stored;
    }
    return 0;
}

/** How many of a stack that is up for sale to sell: all of it, or only what goes over the bank limit. */
function merchantLootSellQuantity(item) {
    return merchantLootRuleAction(item) === "bank" ? merchantBankLimitExcess(item) : (item.q || 1);
}

/**
 * The only permission to store an item: its loot policy says Bank, or says Upgrade with Bank for the excess.
 * Auto (no policy), Keep and Sell are never banked, however full the inventory is.
 */
function merchantLootPolicyAllowsBank(item) {
    if (!merchantItemMetadataReady(item)) return false;
    var action = merchantLootRuleAction(item);
    return (action === "bank" && (itemLevel(item) > 0 || !merchantBankLimitExcess(item))) || (action === "upgrade" &&
        !merchantUpgradePolicyActive(item) && (merchantUpgradeExcessAction(item) === "bank" || typeof finishedGearWaits === "function" && finishedGearWaits(item)));
}

/** "Sell" and a bank limit are meant for what the monsters drop. A piece somebody has upgraded or combined never goes to a vendor by them; over the limit it is banked all the same. */
function merchantLootPolicyAllowsSell(item) {
    if (merchantNeverSellItem(item)) return false;
    var action = merchantLootRuleAction(item);
    return (action === "sell" && !(itemLevel(item) > 0)) || (action === "bank" && !(itemLevel(item) > 0) && merchantBankLimitExcess(item) > 0) ||
        (action === "upgrade" && merchantUpgradeExcessAction(item) === "sell");
}

function merchantLootPolicyDirectSell(item) {
    return merchantLootPolicyAllowsSell(item) &&
        (merchantLootRuleAction(item) !== "upgrade" || !merchantUpgradePolicyActive(item)) && !(typeof finishedGearWaits === "function" && finishedGearWaits(item));
}

function merchantEquipmentDeliveryAllowed(item) {
    if (!merchantItemMetadataReady(item) || !merchantProductionPolicyActive(item)) return false;
    var def = merchantItemDefinition(item);
    if (!def) return false;
    var preferredKind = def && def.compound && !def.upgrade ? "compound" : "upgrade";
    var rule = merchantProductionRule(item.name, preferredKind) ||
        merchantProductionRule(item.name, preferredKind === "compound" ? "upgrade" : "compound");

    if (!rule) return false;
    var maxLevel = Math.max(0, Number(rule.maxLevel) || 0);
    return !!(rule && itemLevel(item) >= maxLevel);
}

function merchantItemCanCompound(item) {
    var definition = merchantItemDefinition(item);
    return !!(definition && definition.compound);
}

function merchantItemCanUpgrade(item) {
    var definition = merchantItemDefinition(item);
    return !!(definition && definition.upgrade);
}

var CRAFT_FUND_KEY = alStorageKey(character.name, "MerchantOps", "craftLedger", "droid_crafting_fund_v1_" + character.name);

var BANK_SPACE_KEY = alSharedStorageKey(
    "MerchantMove", "BankSpace", "v1",
    [alStorageToken(character.name) + ".MerchantMove.bankSpace", "droid_merchant_bank_space_v1_" + character.name]
);
var BANK_SPACE_LEGACY_KEY = alStorageToken(character.name) + ".MerchantMove.bankSpace";

function saveMerchantBankSpaceState() {
    var saved = false;
    try { saved = set(BANK_SPACE_KEY, bankSpaceState); } catch (_) { }
    if (saved && typeof alStorageRemove === "function") {
        try { alStorageRemove(BANK_SPACE_LEGACY_KEY); } catch (_) { }
    }
    return saved;
}

var MERCHANT_RETURN_QUEUE_KEY = alStorageKey(character.name, "MerchantMove", "courierReturns", "droid_merchant_returns_v2_" + character.name);

var bankSpaceState = get(BANK_SPACE_KEY) || { retryAt: 0 };

var craftLedger = get(CRAFT_FUND_KEY) || {
    balance: 0, received: 0, materials: 0, fees: 0, stock: {}, invoices: {},
    credited: {}, fundedTrips: {}, sequence: 0, pending: null
};

(function restoreMerchantV2Settings() {

    var v3saved;
    try { v3saved = get(MERCHANT_V3_SETTINGS_KEY); } catch (_) { v3saved = null; }
    if (v3saved && v3saved.settings) return;
    var saved;
    try { saved = get("droid_merchant_v2_settings_v1"); } catch (_) { saved = null; }
    var settings = saved && saved.settings ? saved.settings : saved;
    if (!settings || typeof settings !== "object") return;
    function number(value, fallback) {
        return typeof value === "number" && isFinite(value) ? value : fallback;
    }
    function boolean(value, fallback) {
        return typeof value === "boolean" ? value : fallback;
    }
    var protocol = settings.protocol || {};
    var courier = MERCHANT_CONFIG.courier;
    courier.enabled = boolean(protocol.enabled, courier.enabled);
    courier.requestPrefix = typeof protocol.requestPrefix === "string" ? protocol.requestPrefix : courier.requestPrefix;
    courier.stateKey = alStorageKey(MERCHANT_CONFIG.merchant, "Trio", "courierState", "droid_merchant_courier_v1");
    courier.serviceRange = number(protocol.serviceRange, courier.serviceRange);
    courier.pickupWaitMs = number(protocol.pickupWaitMs, courier.pickupWaitMs);
    courier.tripCooldownMs = number(protocol.tripCooldownMs, courier.tripCooldownMs);
    courier.autoJoinTrioServer = boolean(protocol.autoJoinServer, courier.autoJoinTrioServer);
    var potions = settings.potions || {};
    var reserve = potions.merchantReserve || {};
    courier.personalHpStock = number(reserve.hp, courier.personalHpStock);
    courier.personalMpStock = number(reserve.mp, courier.personalMpStock);
    courier.shoppingGoldReserve = number(potions.shoppingGoldReserve, courier.shoppingGoldReserve);
    var inventory = settings.inventory || {};
    MERCHANT_CONFIG.bank.enabled = boolean(inventory.bankEnabled, MERCHANT_CONFIG.bank.enabled);
    MERCHANT_CONFIG.overflow.enabled = boolean(inventory.sellJunkEnabled, MERCHANT_CONFIG.overflow.enabled);
    MERCHANT_CONFIG.bank.minimumFreeSlots = number(inventory.bankAtFreeSlots, MERCHANT_CONFIG.bank.minimumFreeSlots);
    MERCHANT_CONFIG.overflow.triggerAtFreeSlots = number(inventory.sellAtFreeSlots, MERCHANT_CONFIG.overflow.triggerAtFreeSlots);
    MERCHANT_CONFIG.overflow.targetFreeSlots = number(inventory.targetFreeSlots, MERCHANT_CONFIG.overflow.targetFreeSlots);
    courier.minimumPickupFreeSlots = number(inventory.safetySlots, courier.minimumPickupFreeSlots);
    var bank = settings.bank || {};
    MERCHANT_CONFIG.bank.carryGold = number(bank.carryGold, MERCHANT_CONFIG.bank.carryGold);
    MERCHANT_CONFIG.bank.fullRetryMs = number(bank.fullRetryMs, MERCHANT_CONFIG.bank.fullRetryMs);
    Object.keys(bank.keepItems || {}).forEach(function (name) {
        if (bank.keepItems[name]) MERCHANT_CONFIG.bank.keepItems[name] = true;
    });
    Object.keys(bank.neverStore || {}).forEach(function (name) {
        if (bank.neverStore[name]) MERCHANT_CONFIG.bank.neverStore[name] = true;
    });
    var gathering = settings.gathering || {};
    MERCHANT_CONFIG.gathering.enabled = boolean(gathering.enabled, MERCHANT_CONFIG.gathering.enabled);
    MERCHANT_CONFIG.gathering.preferredSkill = gathering.preferred || MERCHANT_CONFIG.gathering.preferredSkill;
    MERCHANT_CONFIG.gathering.retryDelayMs = number(gathering.retryMs, MERCHANT_CONFIG.gathering.retryDelayMs);
    MERCHANT_CONFIG.gathering.castSettleMs = number(gathering.castSettleMs, MERCHANT_CONFIG.gathering.castSettleMs);
    if (gathering.fishingSpot) MERCHANT_CONFIG.gathering.fishingSpot = Object.assign({}, MERCHANT_CONFIG.gathering.fishingSpot, gathering.fishingSpot);
    if (gathering.miningSpot) MERCHANT_CONFIG.gathering.miningSpot = Object.assign({}, MERCHANT_CONFIG.gathering.miningSpot, gathering.miningSpot);
    var idle = settings.idle || {};
    MERCHANT_CONFIG.idle.returnAfterTasks = boolean(idle.townWhenIdle, MERCHANT_CONFIG.idle.returnAfterTasks);
    var market = settings.market || {};
    MERCHANT_CONFIG.market.enabled = boolean(market.enabled, MERCHANT_CONFIG.market.enabled);
    if (market.spot) MERCHANT_CONFIG.market.spot = Object.assign({}, MERCHANT_CONFIG.market.spot, market.spot);
    if (Array.isArray(market.listings)) MERCHANT_CONFIG.market.listings = market.listings.slice();
    if (Array.isArray(market.wishlists)) MERCHANT_CONFIG.market.wishlists = market.wishlists.slice();
    var mluck = settings.mluck || {};
    MERCHANT_CONFIG.mluck.enabled = boolean(mluck.enabled, MERCHANT_CONFIG.mluck.enabled);

    MERCHANT_CONFIG.mluck.refreshBelowMs = 58 * 60 * 1000;
    MERCHANT_CONFIG.mluck.mluckStrangers = boolean(mluck.mluckStrangers, MERCHANT_CONFIG.mluck.mluckStrangers);
    MERCHANT_CONFIG.mluck.recastGuardMs = Math.max(5000, number(mluck.recastGuardMs, MERCHANT_CONFIG.mluck.recastGuardMs));
    var goals = settings.equipment && settings.equipment.goals || {};
    Object.keys(goals).forEach(function (name) {
        var goal = goals[name];
        if (!goal || goal.enabled === false) return;
        var list = goal.mode === "compound" ? MERCHANT_CONFIG.production.compoundRules : MERCHANT_CONFIG.production.upgradeRules;
        var rule = list.filter(function (entry) { return entry.name === name; })[0];
        if (!rule) { rule = { name: name }; list.push(rule); }
        rule.maxLevel = number(goal.targetLevel, rule.maxLevel || 0);
        rule.minChance = number(goal.minimumChance,
            number(settings.equipment && settings.equipment.minimumChance, rule.minChance || 0));
    });
    Object.keys(settings.lootRules || {}).forEach(function (name) {
        var loot = settings.lootRules[name];
        if (!loot) return;
        var action = normalizeMerchantLootAction(loot.action);
        if (action === "auto") delete MERCHANT_CONFIG.lootRules[name];
        else MERCHANT_CONFIG.lootRules[name] = merchantStoredLootRule(action, loot);
        if (action === "keep") MERCHANT_CONFIG.bank.keepItems[name] = true;
    });
})();

/** Saved settings can hold storage names of an older version: the current ones are put back whenever settings are taken over. */
function merchantOwnStorageKeys() {
    MERCHANT_CONFIG.statePrefix = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantEvents", "state", "droid_merchant_state_v1");
    MERCHANT_CONFIG.courier.stateKey = alStorageKey(MERCHANT_CONFIG.merchant, "Trio", "courierState", "droid_merchant_courier_v1");
    MERCHANT_CONFIG.courier.warriorStateKey = alStorageKey(MERCHANT_CONFIG.leader, "Trio", "state", MERCHANT_TRIO_STATE_LEGACY_PREFIX + MERCHANT_CONFIG.leader);
}

(function restoreMerchantV3Settings() {
    var saved;
    try { saved = get(MERCHANT_V3_SETTINGS_KEY); } catch (_) { saved = null; }
    if (saved && saved.settings) saved = saved.settings;
    if (saved) MERCHANT_CONFIG = mergeMerchantV3(MERCHANT_CONFIG, saved);
    var migratedPotionReserve = false;
    if (Number(MERCHANT_CONFIG.courier.personalHpStock) === 1000) {
        MERCHANT_CONFIG.courier.personalHpStock = 5000;
        migratedPotionReserve = true;
    }
    if (Number(MERCHANT_CONFIG.courier.personalMpStock) === 1000) {
        MERCHANT_CONFIG.courier.personalMpStock = 5000;
        migratedPotionReserve = true;
    }
    var removedPickupThreshold = Object.prototype.hasOwnProperty.call(
        MERCHANT_CONFIG.courier, "pickupMinStacks");
    delete MERCHANT_CONFIG.courier.pickupMinStacks;
    if ((migratedPotionReserve || removedPickupThreshold) && typeof saveMerchantV3Settings === "function") {
        try { saveMerchantV3Settings(); } catch (_) { }
    }
    merchantOwnStorageKeys();
})();

(function enforcePotionReserveFloor() {
    var courier = MERCHANT_CONFIG.courier;
    courier.personalHpStock = Math.max(1000, Math.floor(Number(courier.personalHpStock) || 0));
    courier.personalMpStock = Math.max(1000, Math.floor(Number(courier.personalMpStock) || 0));
})();

(function restoreMerchantV3LootRules() {
    var saved;
    try { saved = get(MERCHANT_V3_LOOT_SETTINGS_KEY); } catch (_) { saved = null; }
    var rules = saved && saved.rules ? saved.rules : saved;
    if (!rules || typeof rules !== "object" || Array.isArray(rules)) return;
    Object.keys(rules).forEach(function (name) {
        var rule = rules[name];
        if (!rule) return;
        var action = normalizeMerchantLootAction(rule.action);
        delete MERCHANT_CONFIG.bank.keepItems[name];
        delete MERCHANT_CONFIG.overflow.neverSell[name];
        if (action === "auto") { delete MERCHANT_CONFIG.lootRules[name]; return; }
        MERCHANT_CONFIG.lootRules[name] = merchantStoredLootRule(action, rule);
        if (action === "keep") {
            MERCHANT_CONFIG.bank.keepItems[name] = true;
            MERCHANT_CONFIG.overflow.neverSell[name] = true;
        } else if (action === "bank") {
            MERCHANT_CONFIG.overflow.neverSell[name] = true;
        } else if (action === "upgrade") {

        }
    });
})();
