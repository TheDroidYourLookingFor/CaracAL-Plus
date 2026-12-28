var farmMeasurements = { signature: null, context: null, previous: null, buckets: [], history: [], lootIds: {} };

function farmingContext() {
    var members = TEAM.map(function (name) {
        if (name === character.name) return [name, character.level, equippedGearSnapshot()];
        var state = get(teamStateKey(name));
        if (!state || now() - state.updatedAt > CONFIG.teammateTimeoutMs) return [name, "absent"];
        return [name, state.level, state.equipment];
    });
    return { map: character.map, instance: character.in, server: server.region + ":" + server.id,
        monster: selectedMonster, party: character.party || null, members: members };
}

function farmBucket() {
    var minute = Math.floor(now() / 60000);
    var buckets = farmMeasurements.buckets;
    if (!buckets.length || buckets[buckets.length - 1].minute !== minute)
        buckets.push({ minute: minute, elapsedMs: 0, xp: 0, lootGold: 0, potionCost: 0, potions: 0,
            receivedLootNpcValue: 0, kills: 0, deaths: 0, healActions: 0, combatActions: 0,
            travelMs: 0, recoveryMs: 0, deadMs: 0, stockoutMs: 0, pausedMs: 0, combatMs: 0, idleMs: 0, unknownXpSamples: 0 });

    var timestamp = now();
    if (timestamp - _lastBucketCleanupAt >= 60000) {
        _lastBucketCleanupAt = timestamp;
        farmMeasurements.buckets = buckets.filter(function (bucket) { return bucket.minute > minute - 15; });
    }
    return farmMeasurements.buckets[farmMeasurements.buckets.length - 1];
}

function farmingSnapshot() {
    var state = "idleMs";
    if (character.rip) state = "deadMs";
    else if (scriptPaused || !setupComplete) state = "pausedMs";
    else if (smart.moving || travelPromise || is_transporting(character)) state = "travelMs";
    else if (!(quantity("hpot0") + quantity("hpot1")) || !(quantity("mpot0") + quantity("mpot1"))) state = "stockoutMs";
    else if (autoSafetyHold || character.hp / character.max_hp < CONFIG.minimumPullHpRatio) state = "recoveryMs";
    else if (get_targeted_monster() || characterIsUnderAttack()) state = "combatMs";
    return { at: now(), level: character.level, xp: character.xp || 0, maxXp: character.max_xp,
        state: state, rip: !!character.rip };
}

function persistTargetPerformance(force) {
    if (!trioLeads) return;
    if (!force && now() - lastTargetPerformancePersistAt < 15000) return;
    set(TARGET_PERFORMANCE_KEY, targetPerformance);
    lastTargetPerformancePersistAt = now();
}

function recordTargetPerformanceSample(monsterType, elapsedMs, xp, gold) {
    if (!trioLeads || !monsterType) return;
    elapsedMs = Math.max(0, Number(elapsedMs) || 0);
    xp = Number(xp);
    if (!Number.isFinite(xp)) xp = 0;
    gold = Math.max(0, Number(gold) || 0);
    if (!elapsedMs && !xp && !gold) return;

    var sample = targetPerformance[monsterType] || {
        elapsedMs: 0, xp: 0, gold: 0, kills: 0, updatedAt: 0
    };
    sample.xp = Number.isFinite(Number(sample.xp)) ? Number(sample.xp) : 0;
    sample.elapsedMs += elapsedMs;
    sample.xp += xp;
    sample.gold += gold;
    sample.updatedAt = now();

    var maxSampleMs = 30 * 60 * 1000;
    if (sample.elapsedMs > maxSampleMs) {
        var scale = maxSampleMs / sample.elapsedMs;
        sample.elapsedMs *= scale;
        sample.xp *= scale;
        sample.gold *= scale;
    }
    targetPerformance[monsterType] = sample;
    persistTargetPerformance(false);
}

function measuredFarmRates(monsterType) {
    var sample = targetPerformance[monsterType];

    if (!sample || sample.elapsedMs < 2 * 60 * 1000 || !Number.isFinite(Number(sample.xp))) return null;
    var seconds = sample.elapsedMs / 1000;
    return {
        xpPerSecond: Number(sample.xp) / seconds,
        goldPerSecond: Math.max(0, sample.gold || 0) / seconds,
        sampleMinutes: seconds / 60
    };
}

function autoGearSignature(states) {
    if (!states || !states.length) return null;

    return states.slice().sort(function (a, b) {
        return String(a.name || "").localeCompare(String(b.name || ""));
    }).map(function (state) {
        return String(state.name || "") + ":" + JSON.stringify(state.equipment || {});
    }).join("|");
}

function ensureAutoHistoryCurrent(states) {
    if (!trioLeads || !states || states.length < trioQuorum("requiredReadyMembers")) return;

    var signature = autoGearSignature(states);
    if (!signature) return;
    if (typeof autoSuccessfulTargetMemory === "function") autoSuccessfulTargetMemory();
    if (!trainingGearSignature) {

        if (Object.keys(trainingStats).length || Object.keys(targetPerformance).length) {
            trainingStats = {};
            targetPerformance = {};
            autoPeakTier = 0;
            autoPeakSeeded = false;
            autoSelectionInitialized = false;
            autoTrial = null;
            set(TRAINING_STATS_KEY, trainingStats);
            set(TARGET_PERFORMANCE_KEY, targetPerformance);
        }
        trainingGearSignature = signature;
        set(TRAINING_GEAR_SIGNATURE_KEY, signature);
        return;
    }
    if (trainingGearSignature === signature) return;

    trainingGearSignature = signature;
    trainingStats = {};
    targetPerformance = {};
    autoPeakTier = 0;
    autoPeakSeeded = false;
    autoSelectionInitialized = false;
    autoTrial = null;
    set(TRAINING_GEAR_SIGNATURE_KEY, signature);
    set(TRAINING_STATS_KEY, trainingStats);
    set(TARGET_PERFORMANCE_KEY, targetPerformance);
    game_log("Auto history reset after trio equipment changed.", "cyan");
    trioActivity("targeting", "Auto history reset after trio equipment changed; recalibrating targets.", "info");
}

function ensureAutoTrialForSelected(states) {
    if (!trioLeads || monsterMode !== "auto" || autoTargetGoal === "tracktrix" || autoTrial ||
        !G.monsters[selectedMonster] || hasMeasuredAutoPerformance(selectedMonster)) return;
    if (!safeTrainingChoice(selectedMonster, states, true)) return;

    autoTrial = { monster: selectedMonster, startedAt: now() };
    game_log("Auto trial active for " + G.monsters[selectedMonster].name + " (learning farm rate).", "cyan");
    trioActivity("targeting", "Auto trial active for " + G.monsters[selectedMonster].name + " (learning farm rate).", "info");
}

function measuredXpDelta(previous, current) {
    var delta = current.xp - previous.xp;
    if (current.level > previous.level) {
        for (var level = previous.level; level < current.level; level++) {
            var required = G.levels && G.levels[level];
            if (!Number.isFinite(required) && level === previous.level) required = previous.maxXp;
            if (!Number.isFinite(required)) return null;
            delta += required;
        }
    } else if (current.level < previous.level) {
        for (var level = current.level; level < previous.level; level++) {
            var required = G.levels && G.levels[level];
            if (!Number.isFinite(required)) return null;
            delta -= required;
        }
    }
    return delta;
}

function checkFarmingContextVersion() {
    var currentMonster = selectedMonster;
    var currentMap = character.map;
    var currentParty = character.party || null;
    if (currentMonster !== _farmingContextLastMonster ||
        currentMap !== _farmingContextLastMap ||
        currentParty !== _farmingContextLastParty) {
        _farmingContextLastMonster = currentMonster;
        _farmingContextLastMap = currentMap;
        _farmingContextLastParty = currentParty;
        _farmingContextVersion++;
    }
}

function sampleFarming() {
    var previous = farmMeasurements.previous;
    if (previous && now() - previous.at < 1000) return;

    checkFarmingContextVersion();
    var changed = farmMeasurements._contextVersion !== _farmingContextVersion;
    var current = farmingSnapshot();
    if (previous) {
        var elapsed = current.at - previous.at;

        if (elapsed >= 0 && elapsed <= 5000) {
            var bucket = farmBucket();
            bucket.elapsedMs += elapsed;
            bucket[previous.state] += elapsed;
            if (current.rip && !previous.rip) bucket.deaths++;
            var xp = measuredXpDelta(previous, current);
            if (xp === null) bucket.unknownXpSamples++;
            else {
                bucket.xp += xp;
                recordTargetPerformanceSample(
                    farmMeasurements.context && farmMeasurements.context.monster,
                    elapsed, xp, 0
                );
            }
        }
    }
    if (changed) {

        var context = farmingContext();
        if (farmMeasurements._contextVersion !== undefined) {
            farmMeasurements.history.push(farmingReport());
            farmMeasurements.history = farmMeasurements.history.slice(-8);
        }
        farmMeasurements.context = context;
        farmMeasurements._contextVersion = _farmingContextVersion;
        farmMeasurements.buckets = [];
        persistTargetPerformance(true);
    }
    farmMeasurements.previous = current;
    farmBucket();
}

function recordFarmingLoot(event) {
    if (!event || event.gone || event.id == null) return;
    sampleFarming();
    var key = server.region + ":" + server.id + ":" + event.id;
    if (farmMeasurements.lootIds[key]) return;
    farmMeasurements.lootIds[key] = now();

    var timestamp = now();
    if (timestamp - _lastLootCleanupAt >= 60000) {
        _lastLootCleanupAt = timestamp;
        Object.keys(farmMeasurements.lootIds).forEach(function (id) {
            if (timestamp - farmMeasurements.lootIds[id] > 20 * 60000) delete farmMeasurements.lootIds[id];
        });
    }
    var bucket = farmBucket();

    var targetGoldValue = 0;
    if (Number.isFinite(event.gold) && event.gold >= 0) {
        bucket.lootGold += event.gold;
        targetGoldValue += event.gold;
    }
    (event.items || []).forEach(function (item) {
        if (item.looter !== character.name) return;
        var value = computedItemValue(item);
        if (Number.isFinite(value)) {
            var npcValue = Math.max(0, value) * (item.q || 1);
            bucket.receivedLootNpcValue += npcValue;
            targetGoldValue += npcValue;
        }
    });
    if (targetGoldValue > 0) {
        recordTargetPerformanceSample(
            farmMeasurements.context && farmMeasurements.context.monster,
            0, 0, targetGoldValue
        );
    }
}

trioOn("loot", recordFarmingLoot);

function potionMeasurement(name) {
    if (name !== "use_hp" && name !== "use_mp") return null;
    var resource = name === "use_hp" ? "hp" : "mp";

    for (var index = character.items.length - 1; index >= 0; index--) {
        var item = character.items[index], def = item && G.items[item.name];
        if (def && (def.gives || []).some(function (entry) { return entry[0] === resource && entry[1] > 0; }))
            return { name: item.name, price: def.g || 0, quantity: quantity(item.name) };
    }
    return null;
}

function recordFarmingAction(name, potion, acknowledged) {
    sampleFarming();
    var bucket = farmBucket();
    if (potion && (acknowledged || quantity(potion.name) < potion.quantity)) {
        bucket.potions++;
        bucket.potionCost += potion.price;
    }
    if (["heal", "partyheal"].indexOf(name) !== -1) { bucket.healActions++; bucket.combatActions++; }
    else if (["attack", "3shot", "5shot", "supershot", "cleave", "stomp", "curse"].indexOf(name) !== -1) bucket.combatActions++;
}

function farmingReport() {
    if (!farmMeasurements) return null;
    var totals = {};
    farmMeasurements.buckets.filter(function (bucket) { return bucket.minute > Math.floor(now() / 60000) - 15; }).forEach(function (bucket) {
        Object.keys(bucket).forEach(function (key) { if (key !== "minute") totals[key] = (totals[key] || 0) + bucket[key]; });
    });
    var minutes = (totals.elapsedMs || 0) / 60000;
    return { observationOnly: true, windowMinutes: 15, context: farmMeasurements.context,
        sampleMinutes: minutes, sufficientSample: minutes >= 5 && totals.kills >= CONFIG.minimumKillsBeforePromotion,
        xpPerMinute: minutes ? (totals.xp || 0) / minutes : null,
        farmingGoldPerMinute: minutes ? ((totals.lootGold || 0) - (totals.potionCost || 0)) / minutes : null,
        healingActionShare: totals.combatActions ? totals.healActions / totals.combatActions : null,
        lootValuation: "Received loot at NPC estimate; excludes it from cash income", totals: totals };
}

function trio_farming_status() { sampleFarming(); show_json({ current: farmingReport(), recentContexts: farmMeasurements.history }); }

var TRIO_SESSION_METRICS_KEY = alStorageKey(character.name, "FarmMetrics", "sessionMetrics");

var savedTrioMetricsSnapshot = alStorageRead(merchantTrioMetricsDataKey(character.name), null);
var savedTrioSessionMetrics = alStorageRead(TRIO_SESSION_METRICS_KEY, null);
if ((!savedTrioSessionMetrics || typeof savedTrioSessionMetrics !== "object") &&
    savedTrioMetricsSnapshot && savedTrioMetricsSnapshot.session && typeof savedTrioMetricsSnapshot.session === "object") {
    savedTrioSessionMetrics = savedTrioMetricsSnapshot.session;
}

var sessionStartedAt = savedTrioSessionMetrics && Number(savedTrioSessionMetrics.startedAt) > 0 ?
    Number(savedTrioSessionMetrics.startedAt) : now();

var sessionStartGold = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.startGold)) ?
    Number(savedTrioSessionMetrics.startGold) : character.gold;

var sessionStartXp = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.startXp)) ?
    Number(savedTrioSessionMetrics.startXp) : (character.xp || 0);

var sessionStartLevel = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.startLevel)) ?
    Number(savedTrioSessionMetrics.startLevel) : character.level;

var sessionTotalKills = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.totalKills)) ?
    Number(savedTrioSessionMetrics.totalKills) : 0;

var sessionDeaths = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.deaths)) ?
    Number(savedTrioSessionMetrics.deaths) : 0;

var sessionTownTrips = savedTrioSessionMetrics && Number.isFinite(Number(savedTrioSessionMetrics.townTrips)) ?
    Number(savedTrioSessionMetrics.townTrips) : 0;

var trioSessionMetricsSaved = { kills: "", rest: "", at: 0 };

/** Saved when something changed, but for kills alone at most once a minute. */
function persistTrioSessionMetrics() {
    var rest = [sessionStartedAt, sessionStartGold, sessionStartXp, sessionStartLevel, sessionDeaths, sessionTownTrips].join("|");
    var saved = trioSessionMetricsSaved;
    if (rest === saved.rest && (sessionTotalKills === saved.kills || now() - saved.at < 60000)) return;
    var written = alStorageWrite(TRIO_SESSION_METRICS_KEY, {
        version: 1,
        startedAt: sessionStartedAt,
        startGold: sessionStartGold,
        startXp: sessionStartXp,
        startLevel: sessionStartLevel,
        totalKills: sessionTotalKills,
        deaths: sessionDeaths,
        townTrips: sessionTownTrips,
        updatedAt: now()
    });
    if (written !== false) trioSessionMetricsSaved = { kills: sessionTotalKills, rest: rest, at: now() };
}

var sessionXpSnapshots = {};

var TRIO_STATS_SCHEMA_VERSION = 1;
var TRIO_STATS_PUBLISH_MS = 5000;
var TRIO_STATS_SAMPLE_MS = 30000;
var TRIO_STATS_HISTORY_MAX = 120;
var TRIO_STATS_MAX_KEYS = 60;
var TRIO_STATS_MAX_PLAYERS = 12;

var trioStats = {
    startedAt: now(),
    startLevel: character.level,
    xpGained: 0,
    lastLevel: character.level,
    lastXp: character.xp || 0,
    lastMaxXp: character.max_xp,
    lootGold: 0,
    largestGoldDrop: 0,
    kills: 0,
    mobKills: {},
    itemCounts: {},
    damage: {},
    history: { gold: [], xp: [], kills: [] },
    lastSampleAt: 0
};

if (savedTrioMetricsSnapshot && typeof savedTrioMetricsSnapshot === "object") {
    trioStats.startedAt = Number(savedTrioMetricsSnapshot.startedAt) > 0 ?
        Number(savedTrioMetricsSnapshot.startedAt) : trioStats.startedAt;
    trioStats.startLevel = Number.isFinite(Number(savedTrioMetricsSnapshot.startLevel)) ?
        Number(savedTrioMetricsSnapshot.startLevel) : trioStats.startLevel;
    trioStats.xpGained = Number(savedTrioMetricsSnapshot.xpGained) || 0;
    trioStats.lootGold = Number(savedTrioMetricsSnapshot.lootGold) || 0;
    trioStats.largestGoldDrop = Number(savedTrioMetricsSnapshot.largestGoldDrop) || 0;
    trioStats.kills = Number(savedTrioMetricsSnapshot.kills) || 0;
    trioStats.mobKills = savedTrioMetricsSnapshot.mobKills && typeof savedTrioMetricsSnapshot.mobKills === "object" ?
        savedTrioMetricsSnapshot.mobKills : {};
    trioStats.itemCounts = savedTrioMetricsSnapshot.itemCounts && typeof savedTrioMetricsSnapshot.itemCounts === "object" ?
        savedTrioMetricsSnapshot.itemCounts : {};
    trioStats.damage = savedTrioMetricsSnapshot.damage && typeof savedTrioMetricsSnapshot.damage === "object" ?
        savedTrioMetricsSnapshot.damage : {};
    var savedTrioHistory = savedTrioMetricsSnapshot.history && typeof savedTrioMetricsSnapshot.history === "object" ?
        savedTrioMetricsSnapshot.history : {};
    ["gold", "xp", "kills"].forEach(function (name) {
        var series = Array.isArray(savedTrioHistory[name]) ? savedTrioHistory[name] : [];
        trioStats.history[name] = series.filter(function (point) {
            return Array.isArray(point) && point.length >= 2 && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1]));
        }).slice(-TRIO_STATS_HISTORY_MAX);
    });
    trioStats.lastLevel = character.level;
    trioStats.lastXp = character.xp || 0;
    trioStats.lastMaxXp = character.max_xp;
}

/**
 * Accounting keeps up to 250 distinct item counters, independently of the
 * legacy top-60 display. Overflow remains explicit; total item quantity and
 * cash gold still count every validated received drop.
 */
function trioAccountingItems(source) {
    var result = {};
    Object.keys(source && typeof source === "object" && !Array.isArray(source) ? source : {}).slice(0, 250).forEach(function (name) {
        var value = source[name];
        if (/^[A-Za-z0-9_-]{1,100}$/.test(name) && !/^(?:__proto__|constructor|prototype)$/.test(name) &&
            typeof value === "number" && Number.isFinite(value) && value >= 0) result[name] = value;
    });
    return result;
}

function trioAccountingRestore(saved, timestamp) {
    var valid = saved && saved.schema === "FarmMetrics.Accounting.v1" && saved.months && typeof saved.months === "object" && !Array.isArray(saved.months) &&
        saved.items && typeof saved.items === "object" && !Array.isArray(saved.items) &&
        saved.seenChests && typeof saved.seenChests === "object" && !Array.isArray(saved.seenChests);
    var accounting = { schema: "FarmMetrics.Accounting.v1", observedSince: timestamp, partial: true,
        items: trioAccountingItems(valid ? saved.items : trioStats.itemCounts),
        itemsClipped: !valid && Object.keys(trioStats.itemCounts).length >= TRIO_STATS_MAX_KEYS,
        months: {}, seenChests: {} };
    if (valid) {
        accounting.observedSince = typeof saved.observedSince === "number" && Number.isFinite(saved.observedSince) && saved.observedSince > 0 && saved.observedSince <= timestamp ? saved.observedSince : timestamp;
        accounting.itemsClipped = saved.itemsClipped === true || Object.keys(saved.items || {}).length > 250;
        var date = new Date(timestamp);
        var currentMonth = date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
        Object.keys(saved.months).filter(function (month) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= currentMonth; }).sort().slice(-3).forEach(function (month) {
            var value = saved.months[month];
            if (!value || typeof value.gold !== "number" || !Number.isFinite(value.gold) || value.gold < 0 || !value.items || typeof value.items !== "object" || Array.isArray(value.items)) return;
            accounting.months[month] = { gold: value.gold, items: trioAccountingItems(value.items),
                itemCount: typeof value.itemCount === "number" && Number.isFinite(value.itemCount) && value.itemCount >= 0 ? value.itemCount : 0,
                observedSince: typeof value.observedSince === "number" && Number.isFinite(value.observedSince) && value.observedSince > 0 && value.observedSince <= timestamp ? value.observedSince : timestamp,
                partial: true, itemsClipped: value.itemsClipped === true || Object.keys(value.items || {}).length > 250 };
        });
        Object.keys(saved.seenChests || {}).slice(-250).forEach(function (id) {
            var seen = saved.seenChests[id];
            if (id.length <= 200 && typeof seen === "number" && Number.isFinite(seen) && seen <= timestamp && timestamp - seen < 1200000) accounting.seenChests[id] = seen;
        });
    }
    return accounting;
}

var trioAccounting = trioAccountingRestore(savedTrioMetricsSnapshot && savedTrioMetricsSnapshot.accounting, now());
trioStats.itemCounts = trioAccounting.items;
var trioAccountingTrackingStartedAt = now();

function trioAccountingMonth(timestamp) {
    var date = new Date(timestamp);
    var name = date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
    var monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    if (!trioAccounting.months[name]) trioAccounting.months[name] = {
        gold: 0, items: {}, itemCount: 0,
        observedSince: Math.max(monthStart, trioAccountingTrackingStartedAt), partial: true, itemsClipped: false };
    Object.keys(trioAccounting.months).sort().slice(0, -3).forEach(function (month) { delete trioAccounting.months[month]; });
    return trioAccounting.months[name];
}

function trioAccountingAddItem(target, name, quantity) {
    if (Object.prototype.hasOwnProperty.call(target.items, name) || Object.keys(target.items).length < 250) {
        target.items[name] = (target.items[name] || 0) + quantity;
    } else target.itemsClipped = true;
}

trioAccountingMonth(now());

function trioStatsPlayerEntry(id) {
    return trioStats.damage[id] || (trioStats.damage[id] = {
        since: now(), damage: 0, base: 0, cleave: 0, blast: 0, burn: 0,
        heal: 0, manaSteal: 0, damageReturn: 0, reflect: 0
    });
}

function trioStatsOnHit(data) {
    try {
        if (!data) return;
        var partyList = (parent && parent.party_list) || [];
        var isParty = function (id) { return !!id && (id === character.name || partyList.indexOf(id) !== -1); };
        if (!isParty(data.hid) && !isParty(data.id)) return;

        var attacker = data.hid ? get_player(data.hid) : null;
        var victim = data.id ? get_player(data.id) : null;
        var amount = function (value) { return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0; };
        var damageReturn = amount(data.dreturn), reflect = amount(data.reflect);
        var heal = amount(data.heal), lifesteal = amount(data.lifesteal), manasteal = amount(data.manasteal);
        var damage = amount(data.damage);

        if (damageReturn && isParty(data.id) && victim && !attacker) trioStatsPlayerEntry(data.id).damageReturn += damageReturn;
        if (reflect && isParty(data.id) && victim && !attacker) trioStatsPlayerEntry(data.id).reflect += reflect;

        if (attacker && isParty(data.hid) && (heal || lifesteal)) {
            var healed = 0;
            if (heal) {
                var missingHp = victim ? Math.max(0, (victim.max_hp || 0) - (victim.hp || 0)) : 0;
                healed += Math.min(heal, missingHp);
            }
            if (lifesteal) {
                var missingOwnHp = Math.max(0, (attacker.max_hp || 0) - (attacker.hp || 0));
                healed += Math.min(lifesteal, missingOwnHp);
            }
            trioStatsPlayerEntry(data.hid).heal += healed;
        }
        if (attacker && isParty(data.hid) && manasteal) {
            var missingMp = Math.max(0, (attacker.max_mp || 0) - (attacker.mp || 0));
            trioStatsPlayerEntry(data.hid).manaSteal += Math.min(manasteal, missingMp);
        }
        if (damage && attacker && isParty(data.hid)) {
            var entry = trioStatsPlayerEntry(data.hid);
            entry.damage += damage;
            if (data.source === "burn") entry.burn += damage;
            else if (data.splash) entry.blast += damage;
            else if (data.source === "cleave") entry.cleave += damage;
            else entry.base += damage;
        }
    } catch (_) { }
}

function trioStatsOnKillCredit(data) {
    try {
        var type = data && data.mtype;
        if (!type) return;
        trioStats.kills++;
        sessionTotalKills++;
        trioStats.mobKills[type] = (trioStats.mobKills[type] || 0) + 1;
    } catch (_) { }
}

function trioStatsOnLoot(data) {
    try {
        if (!data || data.gone) return;
        var timestamp = now();
        Object.keys(trioAccounting.seenChests).forEach(function (id) {
            if (timestamp - trioAccounting.seenChests[id] >= 1200000) delete trioAccounting.seenChests[id];
        });
        var validId = (typeof data.id === "string" && data.id.length > 0 && data.id.length <= 128) ||
            (typeof data.id === "number" && Number.isFinite(data.id));
        var chest = validId ? String(server.region) + ":" + String(server.id) + ":" + String(data.id) : null;
        if (chest && Object.prototype.hasOwnProperty.call(trioAccounting.seenChests, chest)) return;
        var month = trioAccountingMonth(timestamp);
        var received = false;
        if (typeof data.gold === "number" && Number.isFinite(data.gold) && data.gold > 0 && Number.isSafeInteger(Math.round(data.gold))) {
            var gold = Math.round(data.gold);
            trioStats.lootGold += gold;
            month.gold += gold;
            received = true;
            if (gold > trioStats.largestGoldDrop) trioStats.largestGoldDrop = gold;
        }
        (Array.isArray(data.items) ? data.items : []).forEach(function (item) {
            if (!item || !/^[A-Za-z0-9_-]{1,100}$/.test(item.name) || /^(?:__proto__|constructor|prototype)$/.test(item.name)) return;
            if (Object.prototype.hasOwnProperty.call(item, "looter")) {
                if (item.looter !== character.name) return;
            } else if (data.opener !== character.name || data.party || character.party) return;
            var quantity = item.q === undefined ? 1 : item.q;
            if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0) return;
            trioAccountingAddItem(trioAccounting, item.name, quantity);
            trioAccountingAddItem(month, item.name, quantity);
            month.itemCount += quantity;
            received = true;
        });
        if (chest && received) trioAccounting.seenChests[chest] = timestamp;
        Object.keys(trioAccounting.seenChests).sort(function (a, b) { return trioAccounting.seenChests[a] - trioAccounting.seenChests[b]; })
            .slice(0, -250).forEach(function (id) { delete trioAccounting.seenChests[id]; });
    } catch (_) { }
}

function trioStatsSampleXp() {
    var current = { level: character.level, xp: character.xp || 0, maxXp: character.max_xp };
    var delta = measuredXpDelta({
        level: trioStats.lastLevel, xp: trioStats.lastXp, maxXp: trioStats.lastMaxXp
    }, current);
    if (Number.isFinite(delta) && delta > 0) trioStats.xpGained += delta;
    trioStats.lastLevel = current.level;
    trioStats.lastXp = current.xp;
    trioStats.lastMaxXp = current.maxXp;
}

function trioStatsRecordHistory() {
    var timestamp = now();
    if (timestamp - trioStats.lastSampleAt < TRIO_STATS_SAMPLE_MS) return;
    trioStats.lastSampleAt = timestamp;
    var kills = trioStats.kills;
    [["gold", trioStats.lootGold], ["xp", trioStats.xpGained], ["kills", kills]].forEach(function (pair) {
        var series = trioStats.history[pair[0]];
        series.push([timestamp, pair[1]]);
        if (series.length > TRIO_STATS_HISTORY_MAX) series.splice(0, series.length - TRIO_STATS_HISTORY_MAX);
    });
}

function trioStatsCoop() {
    try {
        var own = character.s && character.s.coop;
        if (!own || own.id == null || !(own.p > 0)) return null;
        var players = {};
        players[character.name] = own.p;
        var entities = (parent && parent.entities) || {};
        var count = 1;
        for (var id in entities) {
            if (count >= 30) break;
            var entity = entities[id];
            var coop = entity && !entity.npc && entity.s && entity.s.coop;
            if (!coop || coop.id !== own.id || !(coop.p > 0)) continue;
            players[id] = coop.p;
            count++;
        }
        return { id: own.id, players: players };
    } catch (_) { return null; }
}

function trioStatsTopEntries(map, limit) {
    var keys = Object.keys(map || {}).sort(function (a, b) { return map[b] - map[a]; }).slice(0, limit);
    var result = {};
    keys.forEach(function (key) { result[key] = map[key]; });
    return result;
}

function trioStatsSnapshot() {
    var damage = {};
    Object.keys(trioStats.damage).sort(function (a, b) {
        return trioStats.damage[b].damage - trioStats.damage[a].damage;
    }).slice(0, TRIO_STATS_MAX_PLAYERS).forEach(function (id) { damage[id] = trioStats.damage[id]; });
    return {
        v: TRIO_STATS_SCHEMA_VERSION,
        name: character.name,
        role: typeof role !== "undefined" ? role : null,
        mode: typeof TRIO_RUNTIME_MODE !== "undefined" ? TRIO_RUNTIME_MODE : null,
        updatedAt: now(),
        startedAt: trioStats.startedAt,
        map: character.map,
        level: character.level,
        startLevel: trioStats.startLevel,
        xp: character.xp || 0,
        maxXp: character.max_xp || 0,
        xpGained: Math.round(trioStats.xpGained),
        gold: character.gold || 0,
        lootGold: trioStats.lootGold,
        largestGoldDrop: trioStats.largestGoldDrop,
        kills: trioStats.kills,
        mobKills: trioStatsTopEntries(trioStats.mobKills, TRIO_STATS_MAX_KEYS),
        itemCounts: trioStatsTopEntries(trioStats.itemCounts, TRIO_STATS_MAX_KEYS),
        accounting: trioAccounting,
        damage: damage,
        coop: trioStatsCoop(),
        history: trioStats.history,
        session: {
            startedAt: sessionStartedAt,
            startGold: sessionStartGold,
            startXp: sessionStartXp,
            startLevel: sessionStartLevel,
            totalKills: sessionTotalKills,
            deaths: sessionDeaths,
            townTrips: sessionTownTrips
        }
    };
}

function publishTrioStats() {
    try {
        if (!alNativeRecords()) {
            trioStatsSampleXp();
            trioStatsRecordHistory();
            alStorageWrite(merchantTrioMetricsDataKey(character.name), trioStatsSnapshot());
        }
        persistTrioSessionMetrics();
    } catch (_) { }
}

if (!alNativeRecords()) trioSocketOn("hit", trioStatsOnHit);
trioSocketOn("kill_credit", trioStatsOnKillCredit);
if (!alNativeRecords()) trioOn("loot", trioStatsOnLoot);
publishTrioStats();
trioInterval(publishTrioStats, TRIO_STATS_PUBLISH_MS);
