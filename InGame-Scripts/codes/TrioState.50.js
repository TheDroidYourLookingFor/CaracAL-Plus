var STARTER_ARMOR = [
    { name: "helmet", slot: "helmet" },
    { name: "coat", slot: "chest" },
    { name: "pants", slot: "pants" },
    { name: "shoes", slot: "shoes" },
    { name: "gloves", slot: "gloves" }
];

var STARTER_WEAPON = {
    warrior: "blade",
    ranger: "bow",
    priest: "staff",
    rogue: "dagger",
    mage: "staff",
    paladin: "mace"
};

var GEAR_GUIDE_SLOTS = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand", "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves"];

var GEAR_GUIDE = {
    warrior: {
        tiers: [
            "strearring+1 helmet+6 strearring+1 stramulet+2 fireblade+5 coat+6 fireblade+5 cape+4 strring+2 pants+6 strring+2 cave_loaded_die+0 strbelt+1 shoes+6 gloves+6",
            "strearring+4 fury+4 strearring+4 stramulet+4 fireblade+9 coat+9 fireblade+9 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 strbelt+4 wingedboots+8 supermittens+5",
            "cearring+5 fury+9 cearring+5 stramulet+5 fireblade+10 coat+10 fireblade+10 ecape+9 suckerpunch+2 fallen+8 suckerpunch+2 cave_loaded_die+3 strbelt+5 wingedboots+10 supermittens+9"
        ],
        keep: "bataxe cave_tunnelaxe cave_reedscythe cave_deepaxe ololipop glolipop vhammer basher tshirt9 tshirt7 emberseal canopener frostfang molesteeth paleclaw bfangamulet snring"
    },
    priest: {
        tiers: [
            "intearring+1 wcap+5 intearring+1 intamulet+2 firestaff+5 wattire+5 wshield+6 cape+4 intring+2 wbreeches+5 intring+2 rabbitsfoot+0 intbelt+1 wshoes+5 wgloves+5",
            "cearring+3 hhelmet+6 cearring+3 intamulet+4 lmace+6 harmor+6 mshield+6 gcape+7 cring+3 starkillers+5 cring+3 rabbitsfoot+2 intbelt+4 wingedboots+8 supermittens+5",
            "cearring+5 xhelmet+8 cearring+5 mpxamulet+1 lmace+9 vattire+8 mshield+9 covemantle+8 zapper+1 starkillers+9 zapper+1 rabbitsfoot+3 sbelt+2 wingedboots+10 mpxgloves+7"
        ],
        keep: "djinncrown tshirt88 frankypants xpants t2intamulet t2stramulet pmace froststaff ringhs ringofluck glacierseal wbookhs wbook0 cave_counterweight bcape mearring cloverstud stillwaterlens jacko"
    },
    ranger: {
        tiers: [
            "dexearring+1 helmet+6 dexearring+1 dexamulet+2 firebow+5 coat+6 quiver+5 cape+4 dexring+2 pants+6 dexring+2 cave_loaded_die+0 dexbelt+1 shoes+6 gloves+6",
            "dexearring+4 fury+5 dexearring+4 dexamulet+4 firebow+9 coat+9 t2quiver+7 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 dexbelt+4 wingedboots+9 supermittens+5",
            "dexearring+5 fury+9 dexearring+5 dexamulet+5 firebow+10 coat+10 t2quiver+9 ecape+9 suckerpunch+2 pants+10 suckerpunch+2 cave_loaded_die+3 dexbelt+5 wingedboots+10 supermittens+9"
        ],
        keep: "pouchbow alloyquiver tshirt9 vcape mpxgloves frostfang molesteeth amuletofm paleclaw canopener windbelt"
    }
};

/** The guide for this class as { slot: { tiers: [[name, level], ...], keep: [names] } }. Weapons the Warrior swaps himself are left out. */
function gearGuidePreferences() {
    var guide = GEAR_GUIDE[role], result = {};
    if (!guide) return result;
    var tiers = guide.tiers.map(function (set) { return set.split(" "); });
    GEAR_GUIDE_SLOTS.forEach(function (slot, index) {
        if (role === "warrior" && CONFIG.warriorSwap && (slot === "mainhand" || slot === "offhand")) {
            result[slot] = { tiers: [], keep: [] };
            return;
        }
        result[slot] = {
            tiers: tiers.map(function (set) { var piece = set[index].split("+"); return [piece[0], Number(piece[1])]; }),
            keep: guide.keep.split(" ")
        };
    });
    return result;
}

function gearGuideNames() {
    var names = [], preferences = gearGuidePreferences();
    Object.keys(preferences).forEach(function (slot) {
        preferences[slot].tiers.forEach(function (piece) { if (names.indexOf(piece[0]) === -1) names.push(piece[0]); });
    });
    return names;
}

var COMPOUND_ACCESSORIES = [
    { name: "ringsj", slots: ["ring1", "ring2"] },
    { name: "hpbelt", slots: ["belt"] },
    { name: "hpamulet", slots: ["amulet"] }
];

/** What is worn. A weapon that only makes room for the broom on the way still counts. */
function equippedGearSnapshot() {
    var snapshot = {};
    var gearSlots = ["helmet", "chest", "pants", "shoes", "gloves",
        "mainhand", "offhand", "amulet", "ring1", "ring2", "belt",
        "earring1", "earring2", "cape", "orb"];
    for (var i = 0; i < gearSlots.length; i++) {
        var slot = gearSlots[i];
        var item = character.slots[slot];
        if (item) {
            snapshot[slot] = { name: item.name, level: item.level || 0,
                stat_type: item.stat_type, p: item.p, l: item.l, b: item.b };
        }
    }
    var put = typeof travelBroomHeld === "function" && typeof TRAVEL_BROOM_WEAPON_KEY !== "undefined" && travelBroomHeld() ? get(TRAVEL_BROOM_WEAPON_KEY) : null;
    if (put && put.name) snapshot.mainhand = { name: put.name, level: put.level || 0, stat_type: put.stat_type || undefined, p: put.p || undefined };
    return snapshot;
}

var role = ROLE_BY_NAME[character.name];

var selectedMonster = get(SELECTED_MONSTER_KEY) || "goo";

var savedMonsterMode = get(MONSTER_MODE_KEY);

var monsterMode = savedMonsterMode || "auto";

var autoTargetGoal = normalizeAutoTargetGoal(get(AUTO_TARGET_GOAL_KEY));

var lastMerchantDashboardControlId = null;

var bossFallbackMonster = null;

var interruptBossTypes = get(INTERRUPT_BOSS_TYPES_KEY) || {};

var bossInterruptState = null;

var autoSelectionInitialized = false;

var autoTrial = null;

var autoSafetyHold = false;

var autoStartupReadyCount = -1;

var autoStartupReadyCheckAt = 0;

var leaderTargetId = null;

var teamState = {};

var trainingStats = get(TRAINING_STATS_KEY) || {};

var targetPerformance = get(TARGET_PERFORMANCE_KEY) || {};

var monsterObservations = get(MONSTER_OBSERVATIONS_KEY) || {};

var trainingGearSignature = get(TRAINING_GEAR_SIGNATURE_KEY) || null;

var lastTargetPerformancePersistAt = 0;

var observedFight = null;

var noSafeTargetSince = 0;

var lastSelectionAt = 0;

var lastAutoTargetChangeAt = 0;

var lastMonsterObservationPersistAt = 0;

var lastMerchantInviteAt = 0;

var lastPartyInviteAt = {};

var lastPartyRequestAt = 0;

var leaderLossSince = 0;

var leaderRecoveryStartedAt = 0;

var lastLeaderLossLogAt = 0;

var lastTravelAt = 0;

var lastDirectMoveAt = 0;

var travelPromise = null;

var coordinatedHuntDestination = null;

var coordinatedTravelId = 0;

var lastFollowerTravelId = null;

var arrivalHoldSince = 0;

var arrivalHoldLogged = false;

var lastArrivalCheckAt = 0;

var lastArrivalCheckResult = false;

var formationCacheAt = 0;

var formationCache = null;

var regroupTravelPlan = null;

var sharedRegroupTravelPlan = null;

var regroupAtTownId = null;

var regroupTownPromise = null;

var regroupTownStartedAt = 0;

var lastRegroupErrorAt = 0;

var REGROUP_TOWN_RETRY_MS = 12000;

var REGROUP_TRAVEL_SETTLE_MS = 60000;

/**
 * Recover only the current Warrior's unexpired intent before the initial state
 * publisher can overwrite it. Route promises and timers are always rebuilt.
 */
function trioRestoreRegroupTravelSnapshot() {
    if (!trioLeads || character.name !== CONFIG.leader) return null;
    var state;
    try { state = get(WARRIOR_STATE_KEY); } catch (_) { return null; }
    var timestamp = now();
    var plan = state && state.travelPlan;
    function finite(value) { return typeof value === "number" && Number.isFinite(value); }
    function id(value) { return typeof value === "string" && value.length > 0 && value.length <= 160; }
    if (!state || typeof state !== "object" || Array.isArray(state) || state.name !== character.name || state.serverRegion !== server.region || state.serverId !== server.id ||
        !finite(state.updatedAt) || state.updatedAt <= 0 || state.updatedAt > timestamp ||
        !plan || typeof plan !== "object" || Array.isArray(plan) ||
        !id(plan.id) || plan.target !== selectedMonster || typeof plan.target !== "string" || plan.target.length > 80 ||
        (plan.phase !== "town" && plan.phase !== "travel") || !finite(plan.startedAt) || plan.startedAt <= 0 ||
        plan.startedAt > timestamp || state.updatedAt < plan.startedAt || timestamp - plan.startedAt > 10 * 60 * 1000) return null;
    var releasedAt = plan.releasedAt;
    if (plan.phase === "travel") {
        if (!finite(releasedAt) || releasedAt < plan.startedAt || releasedAt > timestamp) return null;
    } else if (releasedAt !== 0 && releasedAt !== null && releasedAt !== undefined) return null;
    var destination = null;
    if (plan.destination !== null && plan.destination !== undefined) {
        var point = plan.destination;
        if (!point || typeof point !== "object" || Array.isArray(point) || typeof point.map !== "string" ||
            !point.map || point.map.length > 80 || !finite(point.x) || !finite(point.y) ||
            Math.abs(point.x) > 10000000 || Math.abs(point.y) > 10000000) return null;
        destination = { map: point.map, x: point.x, y: point.y };
    }
    return {
        plan: { id: plan.id, target: plan.target, phase: plan.phase, destination: destination,
            startedAt: plan.startedAt, releasedAt: plan.phase === "travel" ? releasedAt : 0 },
        travelId: finite(state.travelId) && Number.isSafeInteger(state.travelId) && state.travelId >= 0 ? state.travelId : 0,
        townId: state.regroupAtTownId === plan.id ? plan.id : null
    };
}

(function restoreTrioRegroupTravel() {
    var restored = trioRestoreRegroupTravelSnapshot();
    if (!restored) return;
    regroupTravelPlan = restored.plan;
    regroupAtTownId = restored.townId;
    coordinatedTravelId = restored.travelId;
    if (restored.plan.phase === "travel" && restored.plan.destination) {
        coordinatedHuntDestination = Object.assign({}, restored.plan.destination);
    }
})();

var setupComplete = false;

var setupStarted = false;

var nextSetupAttemptAt = 0;

var maintenanceActive = false;

var nextMaintenanceAt = 0;

var nextMaintenanceAttemptAt = 0;

var maintenanceQuietUntil = 0;

var maintenanceUpgradeCursor = 0;

var serverChangeRequested = false;

var preparedServerSwitchId = null;

var preparedServerSwitchReady = false;

var acknowledgedServerSwitchId = null;

var lastServerSwitchAckAt = 0;

var scriptPaused = false;

var courierTransferActive = false;

var courierServiceTripId = null;

var courierServiceStartedAt = 0;

var courierRetryAt = 0;

var courierEquipmentQueue = [];

var courierEquipmentActive = false;

var sessionCourierEquips = 0;

var pendingCombatActions = {};

var pendingCombatActionCount = 0;

var combatRetryAt = {};

var combatActionBusyUntil = 0;

var lastCombatErrorAt = {};

var courierNeedSince = 0;

var autoPeakTier = 0;

var autoPeakSeeded = false;

var lastTrioPathCheckAt = 0;

var cachedStateCourierItems = null;

var cachedStateEquipment = null;

var cachedStateInventoryAt = 0;

var lastPriestPartyHealAt = 0;

var lastPrivateTargetId;

var _combatTargetCache = null;

var _combatTargetCacheAt = 0;

var _combatTargetCacheKey = null;

var _tickThreatSignature = null;

var _tickThreatVersion = 0;

var formationCacheKey = null;

var _partyMembershipCache = null;

var _partyMembershipCacheAt = 0;

var _trioVisibleEntitiesCache = null;

var _trioVisibleEntitiesCacheAt = 0;

var _trioVisiblePlayersCache = null;

var _freshTeamStatesCache = null;

var _freshTeamStatesCacheAt = 0;

var _staticBossDestinationCache = {};

var _farmingContextVersion = 0;

var _farmingContextLastMonster = null;

var _farmingContextLastMap = null;

var _farmingContextLastParty = undefined;

var _lastPublishedStateJSON = null;

var _lastBucketCleanupAt = 0;

var _lastLootCleanupAt = 0;

var TRIO_PARTY_CACHE_MS = 1000;

var TRIO_ENTITY_CACHE_MS = 200;

var TRIO_STATE_CACHE_MS = 250;

var MAINTENANCE_BUSY_GRACE_MS = 5000;

var MAINTENANCE_RETRY_BACKOFF_MS = 60000;

var SERVER_SWITCH_QUEUE_FIELDS = ["upgrade", "compound", "exchange", "transport", "town"];

var MAINTENANCE_BLOCKING_DEFERREDS = {
    bank: true, buy: true, buy_with_cash: true, sell: true, split: true,
    equip: true, equip_batch: true, unequip: true, craft: true,
    upgrade: true, compound: true, exchange: true, exchange_buy: true,
    dismantle: true, destroy: true, locksmith: true, destat: true,
    open_chest: true, transport: true, town: true, smart_move: true,
    move: true, imove: true, enter: true, leave: true, throw: true,
    send: true, mail: true, magiport: true, respawn: true, merchant: true,
    booster: true
};

var justCancelledTravel = false;

var lastRespawnAt = 0;

var tutorialProgress = get(TUTORIAL_PROGRESS_KEY) || {};

var lastSafeState = null;
var lastSafeStateAt = 0;
var SAFE_STATE_CAPTURE_INTERVAL_MS = 250;
var SAFE_STATE_EXPIRY_MS = 30000;

function safeStateAge(timestamp) {
    if (!isFinite(timestamp) || !isFinite(lastSafeStateAt)) return null;
    return timestamp - lastSafeStateAt;
}

function expireLastSafeState(timestamp) {
    if (!lastSafeState) return false;
    var age = safeStateAge(timestamp);
    if (age === null || age < 0 || age >= SAFE_STATE_EXPIRY_MS) {
        lastSafeState = null;
        lastSafeStateAt = 0;
        return true;
    }
    return false;
}

function safeStateTargetSnapshot(target) {
    if (target === null || target === undefined) return null;
    if (typeof target !== "object") return target;
    return {
        id: target.id,
        mtype: target.mtype,
        hp: target.hp,
        max_hp: target.max_hp,
        dead: !!target.dead
    };
}

function safeStateSlotsSnapshot(slots) {
    var snapshot = {};
    if (!slots || typeof slots !== "object") return snapshot;
    ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand",
        "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb"]
        .forEach(function (slot) {
            var item = slots[slot];
            if (!item || typeof item !== "object") return;
            snapshot[slot] = {
                name: item.name,
                level: item.level || 0,
                stat_type: item.stat_type,
                p: item.p,
                l: item.l,
                b: item.b
            };
        });
    return snapshot;
}

function updateLastSafeState() {
    var timestamp = now();
    expireLastSafeState(timestamp);
    var age = safeStateAge(timestamp);
    if (lastSafeState && age !== null && age < SAFE_STATE_CAPTURE_INTERVAL_MS) return false;

    var x = Number(character && character.x), y = Number(character && character.y);
    var hp = Number(character && character.hp);
    if (!character || character.rip || !character.map || !isFinite(x) || !isFinite(y) ||
        !isFinite(hp) || hp <= 0) return false;

    lastSafeState = {
        map: character.map,
        in: character.in,
        x: x,
        y: y,
        moving: !!character.moving,
        hp: hp,
        mp: character.mp,
        max_hp: character.max_hp,
        max_mp: character.max_mp,
        slots: safeStateSlotsSnapshot(character.slots),
        party: character.party,
        leader: character.leader,
        target: safeStateTargetSnapshot(character.target),
        last_attack: character.last_attack,
        last_heal: character.last_heal,
        mode: monsterMode,
        selectedMonster: selectedMonster
    };
    lastSafeStateAt = timestamp;
    return true;
}

function getSafeState() {
    if (!lastSafeState) return null;
    if (expireLastSafeState(now())) return null;
    return {
        map: lastSafeState.map,
        in: lastSafeState.in,
        x: lastSafeState.x,
        y: lastSafeState.y,
        moving: lastSafeState.moving,
        hp: lastSafeState.hp,
        mp: lastSafeState.mp,
        max_hp: lastSafeState.max_hp,
        max_mp: lastSafeState.max_mp,
        slots: safeStateSlotsSnapshot(lastSafeState.slots),
        party: lastSafeState.party,
        leader: lastSafeState.leader,
        target: safeStateTargetSnapshot(lastSafeState.target),
        last_attack: lastSafeState.last_attack,
        last_heal: lastSafeState.last_heal,
        mode: lastSafeState.mode,
        selectedMonster: lastSafeState.selectedMonster
    };
}

updateLastSafeState();
trioInterval(updateLastSafeState, SAFE_STATE_CAPTURE_INTERVAL_MS);

function saveTutorialProgress() {
    set(TUTORIAL_PROGRESS_KEY, tutorialProgress);
}
