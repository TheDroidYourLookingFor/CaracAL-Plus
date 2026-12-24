var ROGUE_CONFIG = {
    merchant: alTeam().merchant,
    trioNames: alTeam().members.slice(),
    trioStatePrefix: "droid_trio_state_v2_",
    rogueNames: [],

    target: {
        monster: "crab",
        map: "main",
        fallbackBoundary: [-1353, -254, -1052, 122],
        rareItems: ["suckerpunch"]
    },

    combat: {
        loopMs: 250,
        attackFraction: 0.85,
        approachFraction: 0.6,
        tooFarReachFraction: 0.4,
        tooFarStandFraction: 0.15,
        tooFarMemoryMs: 4000,
        tooFarResyncAfter: 3,
        moveThrottleMs: 150,
        hpPotionBelow: 0.70,
        mpPotionBelow: 0.60,
        mpPotionMinAttacks: 5,
        mpEmergencyAttacks: 2,
        retreatBelow: 0.25,
        resumeAbove: 0.80,
        useMentalBurst: true,
        useQuickSkill: true,
        quickSkillMinMpRatio: 0.65,
        lootEveryMs: 400,
        minFreeSlotsToFarm: 1,
        taskMaxMs: 4 * 60 * 1000
    },

    camp: {
        occupancyMargin: 120,
        minOtherPlayers: 1,
        ignoreNames: []
    },

    server: {
        enabled: true,
        avoidPvp: true,
        checkEveryMs: 5000,
        minStayMs: 8 * 60 * 1000,
        hopCooldownMs: 10 * 60 * 1000,
        sampleWindowMs: 15 * 60 * 1000,
        minSampleActiveMs: 6 * 60 * 1000,
        minKillsPerHour: 0,
        autoThresholdFraction: 0.55,
        autoFloorKillsPerHour: 200,
        fallbackKillsPerHour: 700,
        baselineMinActiveMs: 15 * 60 * 1000,
        baselineMaxOccupiedShare: 0.15,
        occupiedShareToHop: 0.35,
        badServerMemoryMs: 3 * 60 * 60 * 1000,
        otherRegionPenaltyPlayers: 6,
        trioServerBonusPlayers: 6,
        joinTrioServerAtStart: false,
        deferForMerchantMs: 5 * 60 * 1000,
        holdForLootMs: 90 * 1000
    },

    courier: {
        enabled: true,
        publishEveryMs: 3000,
        potionRestockAt: 250,
        potionTarget: 1000,
        potionTolerance: 50,
        potionCritical: 10,
        vitalityElixirName: "hotchocolate",
        vitalityElixirFallbackName: "elixirvit0",
        vitalityElixirLegacyNames: ["elixirvit0"],
        vitalityElixirRestockAt: 5,
        vitalityElixirTarget: 10,
        lowFreeSlots: 5,
        serviceRange: 350,
        pickupEverything: true,
        pickupItems: ["crabclaw", "seashell", "cclaw", "cshell"],
        keepItems: ["tracker", "computer", "supercomputer", "stand0", "stand1", "rod", "pickaxe"],
        sendGold: true,
        wantMluck: true,
        mluckRefreshBelowMs: 12 * 60 * 1000,
        selfRestockAfterMs: 6 * 60 * 1000,
        selfRestockGoldReserve: 10000,
        pickupMinStacks: 6,
        minTripGapMs: 20 * 60 * 1000,
        criticalTripGapMs: 3 * 60 * 1000,
        tripMaxMs: 8 * 60 * 1000,
        arrivalWaitMs: 60 * 1000,
        failBackoffMs: 15 * 60 * 1000,
        maxServiceAttempts: 2,
        returnHomeMaxMs: 3 * 60 * 1000
    },

    trio: {
        presenceEveryMs: 3000,
        presenceMaxAgeMs: 90 * 1000,
        membershipCheckMs: 2000
    },

    ui: {
        panel: true
    }
};

var ROGUE_PRESENCE_KEY = alStorageKey(ROGUE_CONFIG.merchant, "CrabFarm", "presence", [
    "droid_rogue_presence_v1",
    "Rogue.CrabFarm.presence"
]);

function rogueStorageKey(name, dataName) {
    return alStorageKey(name, "Rogue", dataName, "droid_rogue_" + dataName + "_v1_" + name);
}

var ROGUE_EQUIPMENT_SLOTS = [
    "earring1", "helmet", "earring2", "amulet",
    "mainhand", "chest", "offhand", "cape",
    "ring1", "pants", "ring2", "orb",
    "belt", "shoes", "gloves", "elixir"
];

function rogueEquipmentKey(name) {
    return rogueStorageKey(name, "equipment");
}

/** The courier request lives under exactly the key a Trio member uses, so the Merchant's existing request reader works for it unchanged. */
function rogueRequestKey(name) {
    return alStorageKey(name, "Trio", "state", ROGUE_CONFIG.trioStatePrefix + name);
}

/** The Merchant's own courier state (phase, current member, trip id ...): the same key TrioConfig.48.js calls COURIER_STATE_KEY. */
function rogueMerchantCourierKey() {
    return alStorageKey(ROGUE_CONFIG.merchant, "Trio", "courierState", "droid_merchant_courier_v1");
}

/** The Merchant's Rogue trip record (written by MerchantRogueCourier.91.js, read by the Rogue so it does not hop away from an arriving Merchant). */
function rogueTripKey() {
    return alStorageKey(ROGUE_CONFIG.merchant, "Rogue", "courierTrip", "droid_rogue_courier_trip_v1");
}

/** pure helpers */
function rogueServerKey(region, id) {
    return String(region) + " " + String(id);
}

function rogueNumber(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
}

function rogueClamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
}

function rogueFormatDuration(ms) {
    ms = Math.max(0, Math.round(rogueNumber(ms, 0) / 1000));
    var h = Math.floor(ms / 3600), m = Math.floor((ms % 3600) / 60), s = ms % 60;
    if (h) return h + "h " + (m < 10 ? "0" : "") + m + "m";
    if (m) return m + "m " + (s < 10 ? "0" : "") + s + "s";
    return s + "s";
}

function rogueIsRareItemName(name) {
    return ROGUE_CONFIG.target.rareItems.indexOf(name) !== -1;
}

function rogueIgnoredNames() {
    return [ROGUE_CONFIG.merchant].concat(ROGUE_CONFIG.trioNames, ROGUE_CONFIG.camp.ignoreNames || []);
}
