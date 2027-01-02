var MERCHANT_CONFIG = {
    merchant: alTeam().merchant,
    leader: alTeam().leader,
    ranger: alTeam().ranger,

    emergencyHpBelow: 0.35,

    market: {
        enabled: false,

        spot: { map: "main", x: 0, y: 90 },

        standClearance: 40,
        buyStandIfMissing: true,
        refreshEveryMs: 30 * 1000,

        listings: [],
        wishlists: [],

        dynamic: {
            enabled: false,
            allowNames: [],
            maxListings: 6,
            maxQuantityPerListing: 25,
            priceMultiplier: 1.25,
            minimumPrice: 1000,
            maximumPrice: 0
        },

        merrit: {
            enabled: true,
            spot: { map: "main", x: 0, y: 0 },
            checkEveryMs: 60 * 1000,

            order: { name: "hpot0", level: 0, quantity: 1, price: 1 }
        }
    },

    bank: {
        enabled: true,
        minimumFreeSlots: 5,
        checkEveryMs: 60 * 1000,
        carryGold: 1_000_000,
        fullRetryMs: 5 * 60 * 1000,

        highValueThreshold: 50000,

        neverStore: {},

        keepItems: {
            hpot0: true, hpot1: true,
            mpot0: true, mpot1: true,
            stand0: true, stand1: true,
            computer: true, supercomputer: true,
            tracker: true,
            rod: true, pickaxe: true, dartgun: true, froststaff: true,
        }
    },

    production: {
        enabled: true,
        reserveGold: 500_000,
        checkEveryMs: 5000,
        rejectedChanceRetryMs: 15 * 60 * 1000,
        localChanceChecks: true,

        smartUpgrades: false,
        policy: { titledMinChance: 0.99, allowRareScroll: false, allowRareCompoundScroll: false, offerings: { offeringp: true, offering: false, offeringx: false } },

        minimumGold: 100_000,
        minimumLevel: 0,

        upgradeRules: [],
        compoundRules: [],
        exchangeItems: []
    },

    overflow: {
        enabled: true,

        triggerAtFreeSlots: 12,
        targetFreeSlots: 16,
        keepUpgradeCopies: 1,
        keepCompoundCopies: 3,
        maxNpcValueToSell: 50000,

        surplusMaxLevels: {},

        maxLevelToSell: 2,

        neverSell: {}
    },

    supplies: {
        enabled: true,
        allowedItems: { hpot0: true, mpot0: true, hpot1: true, mpot1: true, elixirvit0: true, hotchocolate: true },
        maximumPerRequest: 9999,
        maximumGoldPerRequest: 10_000_000,
        reserveGold: 250_000,
        buyMissingPotions: true
    },

    courier: {
        enabled: true,
        requestPrefix: "droid_trio_state_v2_",
        stateKey: "droid_merchant_courier_v1",
        warriorStateKey: null,
        requestFreshMs: 15000,
        serviceRange: 350,
        rendezvousTimeoutMs: 180000,
        pickupWaitMs: 20000,
        tripCooldownMs: 30000,
        maxPickupPasses: 3,
        minimumPickupFreeSlots: 1,
        rescueContinueRange: 500,
        rescueOnlyConfiguredTargets: true,
        capacityRetryMs: 60000,

        shoppingGoldReserve: 10000,

        goldReserve: 250_000,
        personalHpStock: 5000,
        personalMpStock: 5000,
        vitalityElixirName: "hotchocolate",
        vitalityElixirTarget: 10,
        vitalityElixirFallbackName: "elixirvit0",
        vitalityElixirBankCheckMs: 30 * 60 * 1000,
        autoJoinTrioServer: true,
    },

    trioWatchdog: {
        enabled: true,
        checkEveryMs: 15000,
        staleAfterMs: 90000,
        restartCooldownMs: 5 * 60 * 1000,
        historyLimit: 100
    },

    gathering: {
        enabled: true,
        priorities: { fishing: 1, mining: 1 },
        castSettleMs: 1000,
        channelTimeoutMs: 30000,
        retryDelayMs: 3000,
        cooldownSafetyMs: 250,

        preferredSkill: "auto",
        travelOffhand: "",

        fishingSpot: { map: "main", x: -1370, y: -50 },

        miningSpot: { map: "tunnel", x: -280, y: -10 }
    },

    tools: {
        enabled: true,
        checkEveryMs: 5 * 60 * 1000,
        minimumGold: 10000,
        fishingTool: "rod",
        miningTool: "pickaxe"
    },

    salvage: {
        enabled: false,
        checkEveryMs: 120 * 1000,
        rules: {},
        minimumRecoveredValue: 0,
        minimumProfitRatio: 1.10
    },

    booster: {
        xpbooster: false,
        luckbooster: false,
        goldbooster: false
    },

    anniversary: {
        enabled: false,
        autoVisit: false,
        autoCraft: false,
        autoOpen: false,
        autoCompound: false,
        visitEveryMs: 15 * 60 * 1000,
        openDelayMs: 1500,
        craftRecipe: "sixcake",
        openItem: "sixcake",
        compound: {
            itemName: "guestbook",
            scrollName: "cscroll2",
            previewOnly: true,
            offeringSlot: null
        },
        minimumFreeSlots: 3,
        reserveGold: 350000,
        lastActionAt: 0
    },

    seasonal: {
        enabled: false,
        preserveMarketParcels: true,
        merrit: {
            enabled: false,
            npcId: "merrit",
            checkEveryMs: 10 * 60 * 1000,
            exchangeItems: ["marketparcel"]
        }
    },

    holidayExchange: {
        enabled: true,
        items: { ornament: "ornaments", candycane: "santa", mistletoe: "mistletoe" },
        checkEveryMs: 2 * 60 * 1000,
        maxRunMs: 10 * 60 * 1000,
        reserves: {},
        minimumExchanges: 20
    },

    openBoxes: {
        weaponbox: false, armorbox: false, xbox: true, gem0: false, gem1: false, gemfragment: false,
        lostearring: false, seashell: false, leather: false, witchparcel: false, candy0: false, candy1: false,
        candypop: false, mysterybox: false, troll: false, gift0: false, gift1: false, anniversarygift: false,
        sixcake: false, goldenegg: false, basketofeggs: false, redenvelope: false, redenvelopev2: false, redenvelopev3: false,
        redenvelopev4: false, greenenvelope: false, brownenvelope: false, bugbountybox: false, "5bucks": false, cosmo0: false,
        cosmo1: false, cosmo2: false, cosmo3: false, cosmo4: false, cosmo5: false
    },

    dismantleFireWeapons: true,
    sellToPlayers: false,

    marketParcel: {
        enabled: true,
        checkEveryMs: 60 * 1000,
        minimumFreeSlots: 1,
        maxPerRun: 50
    },

    idle: {
        returnAfterTasks: true,
        townAfterCourier: true,
        townAfterGathering: true,
        map: "main",
        x: 0,
        y: 0
    },

    ponty: {
        enabled: false,
        items: [],
        scanAllServers: false,
        sweepMinutes: 15,
        limits: [{ name: "computer", always: true }, { name: "supercomputer", always: true }],
        dayLimit: 0,
        keepGold: 0,
        checkEveryMs: 120 * 1000,
        homeCheckEveryMs: 60 * 1000
    },

    lostFound: {
        enabled: false,
        otherBosses: false,
        everyHours: 0,
        minValue: 1000000,
        maxPrice: 50000000,
        snakeOil: true
    },

    donation: {
        enabled: false,
        targetLevel: 60,
        keepGold: 500000,
        goldBudget: 0,
        duringSweep: false,
        minRate: 4.8,
        dailyLimit: 0,
        useBank: false,
        bankReserve: 500000000
    },

    bossHunt: {
        snowballs: true,
        snowBosses: { grinch: true, rudolph: true, icegolem: true, franky: true, crabxx: true, dragold: false, mrpumpkin: false, mrgreen: false },
        enabled: false,
        goldPerBoss: 0,
        reserveGold: 500000,
        minHpPercent: 80,
        bosses: { franky: false, icegolem: false, dragold: false, mrpumpkin: false, mrgreen: false, snowman: false, crabxx: false },
        limits: { franky: 0, icegolem: 0, dragold: 0, mrpumpkin: 0, mrgreen: 0, snowman: 0, crabxx: 0 }
    },

    lootNearbyChests: true,
    lootRules: {},

    mluck: {
        enabled: true,

        refreshBelowMs: 58 * 60 * 1000,

        mluckStrangers: true,

        recastGuardMs: 90 * 1000,

        patrol: {
            enabled: true,
            map: "main",
            dwellMs: 7000,
            everyMinutes: 45,
            returnToTown: true,

            waypoints: [
                { map: "main", x: -1275, y: -28, label: "Mainland waypoint 1" },
                { map: "main", x: -1122, y: 646, label: "Mainland waypoint 2" },
                { map: "main", x: -933, y: 1465, label: "Mainland waypoint 3" },
                { map: "main", x: -107, y: 1909, label: "Mainland waypoint 4" },
                { map: "main", x: 375, y: 1553, label: "Mainland waypoint 5" },
                { map: "main", x: 702, y: 1819, label: "Mainland waypoint 6" },
                { map: "main", x: 1021, y: 1028, label: "Mainland waypoint 7" },
                { map: "main", x: 851, y: -186, label: "Mainland waypoint 8" },
                { map: "main", x: 1516, y: -214, label: "Mainland waypoint 9" }
            ],
            targetTypes: [
                "goo", "bee", "squig", "squigtoad", "crab", "tortoise", "frog",
                "poisio", "croc", "armadillo", "snake", "spider", "scorpion"
            ]
        }
    },

    statePrefix: "droid_merchant_state_v1",
    statePublishMs: 3000
};

MERCHANT_CONFIG.courier.stateKey = alStorageKey(MERCHANT_CONFIG.merchant, "Trio", "courierState", MERCHANT_CONFIG.courier.stateKey);

MERCHANT_CONFIG.courier.warriorStateKey = alStorageKey(MERCHANT_CONFIG.leader, "Trio", "state", MERCHANT_CONFIG.courier.requestPrefix + MERCHANT_CONFIG.leader);

MERCHANT_CONFIG.statePrefix = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantEvents", "state", MERCHANT_CONFIG.statePrefix);

var MERCHANT_V3_SETTINGS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantConfigUI", "settings", "droid_merchant_v3_settings_v1");

var MERCHANT_STATE_V3_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantEvents", "stateV3", "droid_merchant_state_v3");

var MERCHANT_V3_LOOT_SETTINGS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantConfigUI", "lootRules", "droid_merchant_v3_loot_rules_v1_" + character.name);

var MERCHANT_V3_WINDOW_POSITIONS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantConfigUI", "windowPositions", "droid_merchant_v3_window_positions_v1_" + character.name);

var MERCHANT_PATROL_PRESETS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantConfigUI", "patrolPresets", "droid_merchant_v3_patrol_presets_v1_" + character.name);

var MERCHANT_SERVER_SWITCH_KEY = alStorageKey(MERCHANT_CONFIG.leader, "Trio", "serverSwitch", "droid_trio_server_switch_v2");

var MERCHANT_SERVER_SWITCH_ACK_LEGACY_PREFIX = "droid_trio_server_ack_v2_";

var MERCHANT_SERVER_SWITCH_MAX_AGE_MS = 45000;
