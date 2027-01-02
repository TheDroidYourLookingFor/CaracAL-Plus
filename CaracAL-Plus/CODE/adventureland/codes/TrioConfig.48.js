var CONFIG = {
    warriorSwap: false,
    farmMain: "original",
    farmOff: "original",
    bossMain: "original",
    bossOff: "original",
    swapCleave: true,
    swapStomp: true,
    swapStompHp: 0.4,
    swapSugar: false,
    sendEqualSpareWeapons: false,
    kiteEnabled: false,
    kiteRadius: 0.4,
    useCleave: true,
    useStomp: true,
    cleaveMp: 0.4,
    useAgitate: true,
    useDarkBlessing: true,
    useCurse: true,
    useHuntersMark: true,
    useSupershot: true,
    usePiercingShot: true,
    useThreeShot: true,
    useFiveShot: true,
    useEnergize: true,
    useNeedle: true,
    burstMana: 300,
    burstFloor: 0.7,
    useMentalBurst: true,
    useQuickSkill: true,
    quickMp: 0.65,
    useFan: true,
    strongMana: false,
    strongHealth: false,
    leader: alTeam().leader,
    healer: alTeam().healer,
    ranger: alTeam().ranger,

    minMonsterXp: 100,
    maxMonsterAttack: 300,

    preferredKillSeconds: 2.5,
    maxQuickKillSeconds: 45,
    autoTargetOverheadSeconds: 0.75,
    autoXpWeight: 0.75,
    autoGoldWeight: 0.25,
    autoExplorationTrialMs: 2 * 60 * 1000,
    autoExplorationMaxWaitMs: 10 * 60 * 1000,

    autoTargetChangeCooldownMs: 20 * 60 * 1000,
    spawnSearchIntervalMs: 8000,
    minimumKillsBeforePromotion: 5,
    maximumProgressionHpMultiplier: 8,
    requiredReadyMembers: 3,
    minimumCombatMembers: 2,

    neverAttackMonsterTypes: [],
    neverHuntMonsterTypes: [],
    allowMultiTargetSkills: false,
    pullPressureVeto: false,
    joinLiveEvents: true,
    grinchHop: true,
    bossPvpServers: false,
    witchCipher: true,
    dailyCave: true,
    liveEventMaxMs: 20 * 60 * 1000,
    liveEventRestMs: 60 * 60 * 1000,
    enableWarcry: true,
    enablePriestRevive: true,
    leaderLossEscalationMs: 90000,
    partyInviteRetryMs: 30000,

    healBelow: 0.90,
    priestHealingReserveMp: 400,
    allowPriestAbsorb: false,
    potionHpBelow: 0.95,

    potionMpBelow: 0.80,
    priestPartyHealMinAggregateDeficit: 0.30,
    priestPartyHealMinIntervalMs: 1500,
    retreatBelow: 0.22,
    minimumPullHpRatio: 0.70,
    priestHealingDutyFraction: 0.40,
    priestMinimumHealCasts: 3,
    reassessEveryMs: 15000,
    teammateTimeoutMs: 60000,
    followDistance: 180,
    directMoveCooldownMs: 400,
    travelRetryMs: 5000,

    synchronizedTravel: false,
    synchronizedArrivalTimeoutMs: 45000,
    targetPathCheckEveryMs: 3000,
    autoJoinWarriorServer: true,

    potionRestockAt: 1500,
    potionTarget: 5000,

    elixir: "hotchocolate",
    vitalityElixirName: "hotchocolate",
    vitalityElixirFallbackName: "elixirvit0",
    vitalityElixirRestockAt: 10,
    vitalityElixirTarget: 10,
    useTomes: true,
    xpTomeTarget: 1,
    xpBooster: false,
    luckBooster: false,
    goldBooster: false,
    tracktrixStat: "any",
    merchant: alTeam().merchant,
    inviteMerchantToParty: true,
    merchantInviteRetryMs: 30000,
    courierEnabled: true,
    courierStateMaxAgeMs: 15000,
    merchantServerSwitchStateMaxAgeMs: 15000,
    merchantServerSwitchGraceMs: 20000,
    merchantServerSwitchMaxWaitMs: 45000,
    courierCriticalPotionCount: 10,
    courierTopOffTolerance: 500,
    courierServiceRange: 350,
    merchantRescueRange: 500,
    courierMaxServiceMs: 45000,
    courierRetryMs: 1500,
    autoEquipCourierUpgrades: true,
    sellJunkDuringMaintenance: true,
    junkSellMinValue: 1,
    starterUpgradeLevel: 1,
    maintenanceEveryMs: 15 * 60 * 1000,
    maintenanceCheckMs: 5000,
    maintenanceGoldReserve: 50000,
    maintenanceMinUpgradeChance: 0.95,
    maintenanceMaxUpgradeLevel: 5,
    maintenanceMaxCompoundLevel: 5,
    monsterHuntsEnabled: false,
    monsterHuntMaxMs: 22 * 60 * 1000,
    statePublishEveryMs: 5000
};

var SESSION_CONFIG_DEFAULTS = {};

var SESSION_OPTION_GROUPS = [
    {
        title: "Training and safety",
        fields: [
            { key: "preferredKillSeconds", label: "Preferred kill time", min: 0.1, max: 120, step: 0.1, unit: "sec" },
            { key: "maxQuickKillSeconds", label: "Maximum kill time", min: 0.1, max: 600, step: 0.5, unit: "sec" },
            { key: "minimumKillsBeforePromotion", label: "Kills before promotion", min: 1, max: 1000, step: 1, integer: true },
            { key: "maximumProgressionHpMultiplier", label: "Maximum HP step-up", min: 1, max: 100, step: 0.5, unit: "x" },
            { key: "requiredReadyMembers", label: "Members needed to promote", min: 1, max: 3, step: 1, integer: true },
            { key: "minimumCombatMembers", label: "Members needed to fight", min: 1, max: 3, step: 1, integer: true },
            { key: "pullPressureVeto", label: "Pause extra pulls under sustained damage", type: "boolean" },
            { key: "joinLiveEvents", label: "Join live events (Snowman, A/B Testing etc.)", type: "boolean" },
            { key: "grinchHop", label: "Hop servers for the Grinch (needs Grinch ticked)", type: "boolean" },
            { key: "bossPvpServers", label: "Bosses on PvP servers too (players can kill you there)", type: "boolean" },
            { key: "witchCipher", label: "Witch's Cipher first (gathers its ingredients before hunts)", type: "boolean" },
            { key: "dailyCave", label: "Run the daily cave (Cave of Many Dreams)", type: "boolean" }
        ]
    },
    {
        title: "Healing and potions",
        fields: [
            { key: "minimumPullHpRatio", label: "Warrior HP needed for a new pull", min: 25, max: 100, step: 1, factor: 0.01, unit: "%" },
            { key: "enableWarcry", label: "Warrior uses Warcry", type: "boolean" },
            { key: "healBelow", label: "Priest heals below", min: 1, max: 100, step: 1, factor: 0.01, unit: "%" },
            { key: "priestHealingReserveMp", label: "MP reserved for healing", min: 0, max: 100000, step: 50, integer: true },
            { key: "allowPriestAbsorb", label: "Allow Priest to absorb aggro", type: "boolean" },
            { key: "enablePriestRevive", label: "Allow Priest to revive allies", type: "boolean" },
            { key: "potionRestockAt", label: "Restock at or below", min: 0, max: 9999, step: 1, integer: true },
            { key: "potionTarget", label: "Restock both up to", min: 0, max: 9999, step: 1, integer: true },
            { key: "vitalityElixirRestockAt", label: "Vitality elixir restock below", min: 0, max: 9999, step: 1, integer: true },
            { key: "vitalityElixirTarget", label: "Vitality elixir stock target", min: 0, max: 9999, step: 1, integer: true },
            { key: "courierEnabled", label: "Use merchant courier", type: "boolean" },
            { key: "autoEquipCourierUpgrades", label: "Equip clear merchant upgrades", type: "boolean" },
            { key: "courierCriticalPotionCount", label: "Self-restock at or below", min: 0, max: 500, step: 1, integer: true },
            { key: "courierTopOffTolerance", label: "Minimum courier restock batch", min: 500, max: 5000, step: 100, integer: true, unit: "pots" }
        ]
    },
    {
        title: "Monster hunts",
        fields: [
            { key: "monsterHuntsEnabled", label: "Take Daisy's Monster Hunts", type: "boolean" },
            { key: "monsterHuntMaxMs", label: "Longest hunt to attempt", min: 5, max: 28, step: 1, factor: 60000, unit: "min" }
        ]
    }
];

var TRIO_CLASS_OPTION_FIELDS = [
    { key: "warriorSwap", type: "boolean" },
    { key: "farmMain", type: "weapon" },
    { key: "farmOff", type: "weapon" },
    { key: "bossMain", type: "weapon" },
    { key: "bossOff", type: "weapon" },
    { key: "swapCleave", type: "boolean" },
    { key: "swapStomp", type: "boolean" },
    { key: "swapStompHp", min: 1, max: 100, factor: 0.01 },
    { key: "swapSugar", type: "boolean" },
    { key: "sendEqualSpareWeapons", type: "boolean" },
    { key: "kiteEnabled", type: "boolean" },
    { key: "kiteRadius", min: 20, max: 90, factor: 0.01 },
    { key: "useCleave", type: "boolean" },
    { key: "useStomp", type: "boolean" },
    { key: "cleaveMp", min: 0, max: 100, factor: 0.01 },
    { key: "useAgitate", type: "boolean" },
    { key: "useDarkBlessing", type: "boolean" },
    { key: "useCurse", type: "boolean" },
    { key: "useHuntersMark", type: "boolean" },
    { key: "useSupershot", type: "boolean" },
    { key: "usePiercingShot", type: "boolean" },
    { key: "useThreeShot", type: "boolean" },
    { key: "useFiveShot", type: "boolean" },
    { key: "useEnergize", type: "boolean" },
    { key: "useNeedle", type: "boolean" },
    { key: "burstMana", min: 0, max: 5000, integer: true },
    { key: "burstFloor", min: 10, max: 100, factor: 0.01 },
    { key: "useMentalBurst", type: "boolean" },
    { key: "useQuickSkill", type: "boolean" },
    { key: "quickMp", min: 0, max: 100, factor: 0.01 },
    { key: "useFan", type: "boolean" },
    { key: "allowMultiTargetSkills", type: "boolean" },
    { key: "potionHpBelow", min: 1, max: 100, factor: 0.01 },
    { key: "potionMpBelow", min: 80, max: 100, factor: 0.01 },
    { key: "retreatBelow", min: 1, max: 100, factor: 0.01 },
    { key: "strongHealth", type: "boolean" },
    { key: "strongMana", type: "boolean" },
    { key: "elixir", type: "weapon" },
    { key: "useTomes", type: "boolean" },
    { key: "xpTomeTarget", min: 0, max: 5, integer: true },
    { key: "xpBooster", type: "boolean" },
    { key: "luckBooster", type: "boolean" },
    { key: "goldBooster", type: "boolean" },
    { key: "autoJoinWarriorServer", type: "boolean" },
    { key: "maintenanceGoldReserve", min: 0, max: 1000000000000, integer: true },
    { key: "sellJunkDuringMaintenance", type: "boolean" },
    { key: "junkSellMinValue", min: 0, max: 1000000000, integer: true }
];
var TRIO_CLASS_OPTIONS = {};
var TRIO_CHARACTER_OPTIONS = Object.create(null);
["warrior", "priest", "ranger", "rogue", "mage"].forEach(function (ctype) {
    TRIO_CLASS_OPTIONS[ctype] = {};
    TRIO_CLASS_OPTION_FIELDS.forEach(function (field) { TRIO_CLASS_OPTIONS[ctype][field.key] = CONFIG[field.key]; });
});
TRIO_CLASS_OPTIONS.rogue.strongMana = true;
if (character.ctype === "rogue") CONFIG.strongMana = true;
TRIO_CLASS_OPTIONS.rogue.elixir = "elixirluck";
if (character.ctype === "rogue") CONFIG.elixir = "elixirluck";

/** The mana potion this member restocks. */
function trioManaPotion() {
    return CONFIG.strongMana && G.items.mpot1 ? "mpot1" : "mpot0";
}

/** The health potion this member restocks. */
function trioHealthPotion() {
    return CONFIG.strongHealth && G.items.hpot1 ? "hpot1" : "hpot0";
}

/** Small potions of a member who uses the large ones. They go to the Merchant once at least 500 large ones are in the bag. */
function trioSurplusPotion(item) {
    if (!item || item.l || item.b || !trioHasMerchant()) return false;
    var used = item.name === "hpot0" ? trioHealthPotion() : item.name === "mpot0" ? trioManaPotion() : item.name;
    return used !== item.name && quantity(used) >= 500;
}

/** The value a member uses, for decisions the leader takes about another one: his own when he has one, else his class's. */
function trioClassOption(ctype, key, name) {
    var own = name && TRIO_CHARACTER_OPTIONS[name];
    if (own && own[key] !== undefined) return own[key];
    var options = TRIO_CLASS_OPTIONS[ctype];
    return options && options[key] !== undefined ? options[key] : CONFIG[key];
}

/** The value a field may have, or undefined when it is not usable. */
function sessionOptionValue(field, value) {
    if (field.type === "weapon") return typeof value === "string" && /^[a-z0-9_]{1,48}$/.test(value) ? value : undefined;
    if (field.type === "boolean") return typeof value === "boolean" ? value : undefined;
    if (typeof value !== "number" || !isFinite(value)) return undefined;
    var factor = field.factor || 1;
    value = Math.max(field.min * factor, Math.min(field.max * factor, value));
    return field.integer ? Math.round(value) : value;
}

/** Records from before the split have one value for everybody; it becomes the starting value of every class.
 * A character's record holds only what differs from the class and always comes complete, so an empty one goes back to the class. */
function acceptTrioClassOptions(snapshot) {
    var byClass = snapshot.classOptions && typeof snapshot.classOptions === "object" ? snapshot.classOptions : null;
    Object.keys(TRIO_CLASS_OPTIONS).forEach(function (ctype) {
        var values = byClass ? byClass[ctype] || {} : snapshot;
        TRIO_CLASS_OPTION_FIELDS.forEach(function (field) {
            var value = sessionOptionValue(field, values[field.key]);
            if (value !== undefined) TRIO_CLASS_OPTIONS[ctype][field.key] = value;
        });
    });
    var byChar = snapshot.characterOptions && typeof snapshot.characterOptions === "object" ? snapshot.characterOptions : null;
    if (byChar) {
        Object.keys(byChar).forEach(function (charName) {
            var raw = byChar[charName];
            if (!raw || typeof raw !== "object" || !/^[A-Za-z0-9]{1,32}$/.test(charName)) return;
            var target = TRIO_CHARACTER_OPTIONS[charName] = {};
            TRIO_CLASS_OPTION_FIELDS.forEach(function (field) {
                var value = sessionOptionValue(field, raw[field.key]);
                if (value !== undefined) target[field.key] = value;
            });
        });
    }
    var own = TRIO_CLASS_OPTIONS[character.ctype];
    if (own) TRIO_CLASS_OPTION_FIELDS.forEach(function (field) { CONFIG[field.key] = own[field.key]; });
    var ownChar = TRIO_CHARACTER_OPTIONS[character.name];
    if (ownChar) TRIO_CLASS_OPTION_FIELDS.forEach(function (field) {
        if (ownChar[field.key] !== undefined) CONFIG[field.key] = ownChar[field.key];
    });
}

function eachSessionOption(callback) {
    SESSION_OPTION_GROUPS.forEach(function (group) {
        group.fields.forEach(callback);
    });
}

function sessionOptionSnapshot() {
    var snapshot = {};
    eachSessionOption(function (field) {
        snapshot[field.key] = CONFIG[field.key];
    });
    snapshot.tracktrixStat = CONFIG.tracktrixStat;
    snapshot.classOptions = JSON.parse(JSON.stringify(TRIO_CLASS_OPTIONS));
    snapshot.characterOptions = JSON.parse(JSON.stringify(TRIO_CHARACTER_OPTIONS));
    return snapshot;
}

var TRIO_ROLE = alTeam().loneWolf ? "LoneWolf" : "Trio";

/** Settings are kept per character and role: Name.Trio.setting and Name.LoneWolf.setting. What was saved under the older names is taken over once. */
function trioRoleKey(setting, module, older, was) {
    var before = CONFIG.leader + (TRIO_ROLE === "Trio" ? "." : "_LoneWolf.") + module + "." + (was || setting);
    return alStorageKey(CONFIG.leader, TRIO_ROLE, setting, [before].concat(TRIO_ROLE === "Trio" && older || []));
}

var TRIO_SESSION_OPTIONS_KEY = trioRoleKey("teamOptions", "Trio", null, "sessionOptions");

eachSessionOption(function (field) {
    SESSION_CONFIG_DEFAULTS[field.key] = CONFIG[field.key];
});

function acceptSessionOptionSnapshot(snapshot, options) {
    if (!snapshot) {

        CONFIG.allowMultiTargetSkills = false;
        CONFIG.allowPriestAbsorb = false;
        return;
    }
    eachSessionOption(function (field) {
        var value = sessionOptionValue(field, snapshot[field.key]);
        if (value !== undefined) CONFIG[field.key] = value;
        else if (field.key === "allowPriestAbsorb") CONFIG[field.key] = false;
    });
    CONFIG.tracktrixStat = sessionOptionValue({ type: "weapon" }, snapshot.tracktrixStat) || CONFIG.tracktrixStat;
    acceptTrioClassOptions(snapshot);
    if (!options || options.persist !== false) trioSavePersistedSessionOptions();
}

var MONSTER_HUNT_OPTIONS_KEY = trioRoleKey("monsterHuntOptions", "Trio");

function trioLoadPersistedSessionOptions() {
    var saved = alStorageRead(TRIO_SESSION_OPTIONS_KEY, null);
    if (!saved || typeof saved !== "object") {
        saved = alStorageRead(MONSTER_HUNT_OPTIONS_KEY, null);
    }
    if (saved && typeof saved === "object") {
        var migratedPotionReserve = saved.potionRestockAt === 250 && saved.potionTarget === 1000;
        var migratedPotionTrigger = saved.potionRestockAt === 5000 && saved.potionTarget === 5000;
        var migratedPotionThreshold = saved.potionRestockAt === 4500 && saved.potionTarget === 5000;
        var migratedPotionBatch = Number(saved.courierTopOffTolerance || 0) < 500;
        if (migratedPotionReserve || migratedPotionTrigger || migratedPotionThreshold || migratedPotionBatch) {
            saved = Object.assign({}, saved, {
                potionRestockAt: migratedPotionReserve || migratedPotionTrigger || migratedPotionThreshold ?
                    1500 : saved.potionRestockAt,
                potionTarget: migratedPotionReserve || migratedPotionTrigger || migratedPotionThreshold ?
                    5000 : saved.potionTarget,
                courierTopOffTolerance: migratedPotionBatch ? 500 : saved.courierTopOffTolerance
            });
        }
        acceptSessionOptionSnapshot(saved, { persist: false });
        if (migratedPotionReserve || migratedPotionTrigger || migratedPotionThreshold || migratedPotionBatch) {
            trioSavePersistedSessionOptions();
        }
    }
}

function trioSavePersistedSessionOptions() {
    if (character.name !== CONFIG.leader) return;
    alStorageWrite(TRIO_SESSION_OPTIONS_KEY, sessionOptionSnapshot());
    alTeam().members.forEach(function (name) {
        var ctype = alTeam().classes[name], values = {};
        if (!TRIO_CLASS_OPTIONS[ctype]) return;
        TRIO_CLASS_OPTION_FIELDS.forEach(function (field) { values[field.key] = trioClassOption(ctype, field.key, name); });
        alStorageWrite(alStorageKey(name, TRIO_ROLE, "options"), values);
    });
}

/** Each member brings his own options for this role along, also when somebody else leads now. */
function trioLoadMemberOptions() {
    var names = alTeam().members, classes = alTeam().classes, byClass = {}, byChar = {};
    names.forEach(function (name) {
        var own = alStorageRead(alStorageKey(name, TRIO_ROLE, "options"), null), ctype = classes[name];
        if (!own || typeof own !== "object" || !TRIO_CLASS_OPTIONS[ctype]) return;
        if (names.filter(function (other) { return classes[other] === ctype; }).length > 1) byChar[name] = own;
        else {
            byClass[ctype] = Object.assign({}, TRIO_CLASS_OPTIONS[ctype], own);
            if (TRIO_CHARACTER_OPTIONS[name]) byChar[name] = {};
        }
    });
    if (Object.keys(byClass).length || Object.keys(byChar).length) acceptTrioClassOptions({ classOptions: byClass, characterOptions: byChar });
}

trioLoadPersistedSessionOptions();
trioLoadMemberOptions();

var TEAM = alTeam().members.slice();

/** How many members a rule needs, but never more than the team has. */
function trioQuorum(key) {
    if (typeof trioPowerlevelRole === "function" && trioPowerlevelRole()) return 1;
    return Math.max(1, Math.min(Number(CONFIG[key]) || 1, TEAM.length - trioRestingMembers().length));
}

/** Members who wait in town because they are still too weak for the hunt. */
function trioRestingMembers() {
    if (typeof teamState === "undefined" || !teamState) return [];
    return TEAM.filter(function (name) {
        var state = teamState[name];
        return !!state && state.resting === true && name !== CONFIG.leader;
    });
}

/** Without a merchant everybody buys potions and sells junk on his own. */
function trioHasMerchant() {
    return !!CONFIG.merchant && CONFIG.merchant !== "no-merchant";
}

/** Only a Warrior can pull monsters off the others, so the others stay behind him. Any other leader just goes first. */
function trioLeaderTanks() {
    return (alTeam().classes[CONFIG.leader] || "warrior") === "warrior";
}

var TRIO_MERCHANT_NAME = CONFIG.merchant;

var WARRIOR_STATE_KEY = alStorageKey(CONFIG.leader, "Trio", "state", "droid_trio_state_v2_" + CONFIG.leader);

var TEAM_STATE_LEGACY_PREFIX = "droid_trio_state_v2_";

var TRAINING_STATS_KEY = trioRoleKey("trainingStats", "Combat", "droid_training_stats_v3");

var TARGET_PERFORMANCE_KEY = trioRoleKey("targetPerformance", "Combat", "droid_target_performance_v1");

var MONSTER_OBSERVATIONS_KEY = trioRoleKey("monsterObservations", "Combat", "droid_monster_observations_v1");

var TRAINING_GEAR_SIGNATURE_KEY = trioRoleKey("trainingGearSignature", "Combat", "droid_training_gear_signature_v1");

var SELECTED_MONSTER_KEY = trioRoleKey("selectedMonster", "Combat", "droid_selected_monster_v3");

var MONSTER_MODE_KEY = trioRoleKey("monsterMode", "Combat", "droid_monster_mode_v1");

var AUTO_TARGET_GOAL_KEY = trioRoleKey("autoTargetGoal", "Combat", "droid_auto_target_goal_v1");

function normalizeAutoTargetGoal(goal) {
    return goal === "gold" || goal === "gear" || goal === "upgrade" || goal === "tracktrix" ? goal : "exp";
}

function autoTargetGoalLabel(goal) {
    var labels = { exp: "Auto - Exp", gold: "Auto - Gold", gear: "Auto - Gear", upgrade: "Auto - Upgrade", tracktrix: "Auto - Tracktrix" };
    return labels[normalizeAutoTargetGoal(goal)];
}

function autoTargetGoalFromMode(mode) {
    if (mode === "auto_exp") return "exp";
    if (mode === "auto_gold") return "gold";
    if (mode === "auto_gear") return "gear";
    if (mode === "auto_upgrade") return "upgrade";
    if (mode === "auto_tracktrix") return "tracktrix";
    return null;
}

var DEATH_PROTECTION_KEY = trioRoleKey("deathProtection", "Combat", "droid_death_protection_v1");

var INTERRUPT_BOSS_TYPES_KEY = trioRoleKey("interruptBossTypes", "Combat", "droid_trio_interrupt_bosses_v1");

var SERVER_SWITCH_KEY = alStorageKey(CONFIG.leader, "Trio", "serverSwitch", "droid_trio_server_switch_v2");

var SERVER_SWITCH_ACK_LEGACY_PREFIX = "droid_trio_server_ack_v2_";

var COURIER_STATE_KEY = alStorageKey(TRIO_MERCHANT_NAME, "Trio", "courierState", "droid_merchant_courier_v1");

var AUTO_PEAK_KEY = trioRoleKey("autoPeakTarget", "Combat", "droid_auto_peak_target_v1");

var TUTORIAL_PROGRESS_KEY = trioRoleKey("tutorialProgress", "Combat", "droid_tutorial_progress_v1");

var MERCHANT_TRIO_INVENTORY_REQUEST_TYPE = "merchant_trio_inventory_request_v1";

var MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE = "merchant_trio_inventory_response_v1";

var MERCHANT_TRIO_DASHBOARD_CONTROL_KEY = alTeam().loneWolf ?
    alStorageKey(alTeam().leader, "Trio", "dashboardControlWolf") :
    alStorageKey(TRIO_MERCHANT_NAME, "Trio", "dashboardControl", "droid_trio_dashboard_control_v1");

var MERCHANT_STATE_V3_KEY = alStorageKey(TRIO_MERCHANT_NAME, "MerchantEvents", "stateV3", "droid_merchant_state_v3");

var MERCHANT_TRIO_METRICS_STATE_LEGACY_PREFIX = "droid_trio_metrics_state_v1_";

var ROLE_BY_NAME = {};

TEAM.forEach(function (name) { ROLE_BY_NAME[name] = alTeam().classes[name] || "warrior"; });

var trioLeads = character.name === CONFIG.leader;

/**
 * The first time a fighter plays as a Lone Wolf he farms Tiny Crabs with multi-target attacks and stays away from events.
 * Every one of these is an ordinary setting of his that can be changed afterwards.
 */
function trioLoneWolfStart() {
    var key = trioRoleKey("loneWolfSetup", "Trio");
    if (!alTeam().loneWolf || !trioLeads || get(key)) return;
    var savedOptions = get(TRIO_SESSION_OPTIONS_KEY);
    if (!savedOptions) {
        ["joinLiveEvents", "grinchHop", "witchCipher", "dailyCave", "monsterHuntsEnabled"].forEach(function (name) { CONFIG[name] = false; });
    }
    if (!savedOptions && !get(alStorageKey(character.name, TRIO_ROLE, "options"))) {
        CONFIG.allowMultiTargetSkills = true;
        if (TRIO_CLASS_OPTIONS[character.ctype]) TRIO_CLASS_OPTIONS[character.ctype].allowMultiTargetSkills = true;
        if (TRIO_CHARACTER_OPTIONS[character.name]) TRIO_CHARACTER_OPTIONS[character.name].allowMultiTargetSkills = true;
    }
    trioSavePersistedSessionOptions();
    var mode = get(MONSTER_MODE_KEY), selected = get(SELECTED_MONSTER_KEY);
    if (!mode) set(MONSTER_MODE_KEY, selected || "crab");
    if (!selected && mode !== "auto") set(SELECTED_MONSTER_KEY, mode || "crab");
    set(key, true);
}

trioLoneWolfStart();

function teamStateKey(name) {
    return alStorageKey(name, "Trio", "state", TEAM_STATE_LEGACY_PREFIX + name);
}

function merchantTrioMetricsStateKey(name) {
    return alStorageKey(name, "Trio", "metricsState", MERCHANT_TRIO_METRICS_STATE_LEGACY_PREFIX + name);
}

/**
 * Shared Trio stats snapshot.  Every Trio character (Lite or Full) publishes its own
 * snapshot here as a plain localStorage entry so any character on this browser --
 * in particular the Merchant's STATS window -- can read it without a GUI module.
 */
function merchantTrioMetricsDataKey(name) {
    return alStorageKey(name, "Trio", "metricsData", "droid_trio_metrics_data_v1_" + name);
}

function serverSwitchAckKey(name) {
    return alStorageKey(name, "Trio", "serverSwitchAck", SERVER_SWITCH_ACK_LEGACY_PREFIX + name);
}
