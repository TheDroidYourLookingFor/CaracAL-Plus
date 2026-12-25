var CARACAL_PUBLISHER_VERSION = 1;
var CARACAL_PUBLISH_INTERVAL_MS = 10000;
var CARACAL_HISTORY_SAMPLE_MS = 30000;
var CARACAL_HISTORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;
var CARACAL_HISTORY_MAX_SAMPLES = 1000;
var CARACAL_MODULE_NAME = "CaracALPublisher.98";
var CARACAL_PLUS_SCHEMA_VERSION = 2;
var CARACAL_ACTIVITY_MAX_EVENTS = 25;
var CARACAL_EVENT_MAX_SAMPLES = 1000;
var CARACAL_RECORD_FRESH_MS = 120000;
var CARACAL_MERCHANT = alTeam().merchant;
var CARACAL_MEMBER_NAMES = alTeam().members.concat(CARACAL_MERCHANT);
var CARACAL_TRACKTRIX_SCHEMA_VERSION = 1;
var CARACAL_TRACKTRIX_RECORD_NAMES = ["Tracktrix.v1", "Exchange.v1", "TracktrixSnapshot.v1"];
var CARACAL_WRITE_AT = typeof CARACAL_WRITE_AT === "object" && CARACAL_WRITE_AT ? CARACAL_WRITE_AT : {};
var CARACAL_WRITE_SIGNATURE = typeof CARACAL_WRITE_SIGNATURE === "object" && CARACAL_WRITE_SIGNATURE ? CARACAL_WRITE_SIGNATURE : {};
var CARACAL_PENDING_LOOT_EVENTS = typeof CARACAL_PENDING_LOOT_EVENTS === "object" && CARACAL_PENDING_LOOT_EVENTS ? CARACAL_PENDING_LOOT_EVENTS : {};
var CARACAL_LOOT_CAPTURE_INSTALLED = !!CARACAL_LOOT_CAPTURE_INSTALLED;
var CARACAL_PUBLISHER_RUNTIME = typeof CARACAL_PUBLISHER_RUNTIME === "object" && CARACAL_PUBLISHER_RUNTIME ? CARACAL_PUBLISHER_RUNTIME : null;
var CARACAL_TRACKER_REFRESH = typeof CARACAL_TRACKER_REFRESH === "object" && CARACAL_TRACKER_REFRESH ? CARACAL_TRACKER_REFRESH : {
    requestedAt: null,
    baseline: null,
    observedAt: null
};

function caracalTimestamp() {
    try { return typeof now === "function" ? now() : Date.now(); } catch (_) { return Date.now(); }
}

function caracalFinite(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (value === null || value === undefined || typeof value === "boolean" ||
        typeof value !== "number" && typeof value !== "string" || typeof value === "string" && !value.trim()) return null;
    var number = Number(value);
    return isFinite(number) ? number : null;
}

function caracalText(value) {
    return value === null || value === undefined ? null : String(value);
}

function caracalSafe(value, depth, seen) {
    var finite = isFinite, array = Array.isArray, ownKeys = Object.keys, DateType = Date, max = Math.max;
    return copy(value, depth, seen);

    function copy(value, depth, seen) {
        if (value === null || value === undefined) return null;
        if (typeof value === "function" || typeof value === "symbol") return null;
        if (typeof value === "number") return finite(value) ? value : null;
        if (typeof value === "string" || typeof value === "boolean") return value;
        if (depth > 7) return null;
        if (typeof value === "object" && typeof value.nodeType === "number") return null;
        if (value instanceof DateType) return finite(value.getTime()) ? value.getTime() : null;
        seen = seen || [];
        if (seen.indexOf(value) !== -1) return null;
        seen.push(value);
        var result;
        if (array(value)) {
            result = [];
            for (var i = max(0, value.length - 300); i < value.length; i++) result.push(copy(value[i], depth + 1, seen));
        } else {
            result = {};
            var keys = ownKeys(value);
            for (var k = 0; k < keys.length && k < 300; k++) {
                var key = keys[k];
                var child = copy(value[key], depth + 1, seen);
                if (child !== null || value[key] === null) result[key] = child;
            }
        }
        seen.pop();
        return result;
    }
}

function caracalToken(value) {
    var text = caracalText(value);
    if (!text) return "Unknown";
    try {
        if (typeof alStorageToken === "function") return alStorageToken(text);
    } catch (_) { }
    return text.replace(/[^A-Za-z0-9_-]/g, "_");
}

/**
 * The requested records intentionally keep the dotted v1 suffix.  alStorageWrite
 * remains the storage bridge, so this does not bypass the shared localStorage
 * selection or the parent-window storage fallback.
 */
function caracalKey(characterName, recordName) {
    return (characterName ? caracalToken(characterName) + "." : "") + "CaracAL." + recordName;
}

function caracalRead(key, fallback) {
    try {
        if (typeof alStorageRead === "function") return alStorageRead(key, fallback);
    } catch (_) { }
    return fallback;
}

function caracalWrite(key, value) {
    var at = caracalTimestamp();
    if (CARACAL_WRITE_AT[key] && at - CARACAL_WRITE_AT[key] < CARACAL_PUBLISH_INTERVAL_MS) return false;
    var payload = caracalSafe(value, 0, []);
    var signature;
    try { signature = JSON.stringify(payload); } catch (_) { return false; }
    if (CARACAL_WRITE_SIGNATURE[key] === signature) return false;
    try {
        if (typeof alStorageWrite !== "function") return false;
        if (!alStorageWrite(key, payload)) return false;
        CARACAL_WRITE_AT[key] = at;
        CARACAL_WRITE_SIGNATURE[key] = signature;
        return true;
    } catch (_) { return false; }
}

function caracalSource(name, area) {
    return { character: name || null, module: CARACAL_MODULE_NAME, area: area || null };
}

function caracalCharacterName() {
    try { return character && character.name ? String(character.name) : null; } catch (_) { return null; }
}

function caracalRole() {
    try {
        if (typeof role === "string" && role) return role;
        if (character && character.ctype) return String(character.ctype);
    } catch (_) { }
    return null;
}

function caracalCurrentServer() {
    var region = null;
    var id = null;
    try {
        region = typeof server !== "undefined" && server ? server.region : null;
        id = typeof server !== "undefined" && server ? server.id : null;
    } catch (_) { }
    try {
        if (!region && typeof server_region !== "undefined") region = server_region;
        if (!id && typeof server_identifier !== "undefined") id = server_identifier;
    } catch (_) { }
    return { region: caracalText(region), id: caracalText(id) };
}

function caracalHomeServer() {
    try {
        if (typeof homeServerSyncOwnHome === "function") return homeServerSyncOwnHome();
    } catch (_) { }
    try {
        return { key: character.home || null, region: null, id: null };
    } catch (_) { return { key: null, region: null, id: null }; }
}

function caracalState() {
    var state = null;
    try {
        if (typeof ownState === "function") state = ownState();
    } catch (_) { }
    if (!state) {
        try {
            if (typeof statusSnapshot === "function") state = statusSnapshot();
        } catch (_) { }
    }
    if (!state) {
        var name = caracalCharacterName();
        var key = null;
        try { if (typeof teamStateKey === "function") key = teamStateKey(name); } catch (_) { }
        try { if (!key && typeof alStorageKey === "function") key = alStorageKey(name, "Trio", "state"); } catch (_) { }
        if (!key) key = caracalToken(name) + ".Trio.state";
        state = caracalRead(key, null);
        if (!state && name === CARACAL_MERCHANT) {
            try { state = caracalRead(MERCHANT_STATE_V3_KEY, null); } catch (_) { }
        }
    }
    return state || {};
}

function caracalField(state, names, fallback) {
    for (var i = 0; i < names.length; i++) {
        if (state && state[names[i]] !== undefined && state[names[i]] !== null) return state[names[i]];
        try {
            if (character && character[names[i]] !== undefined && character[names[i]] !== null) return character[names[i]];
        } catch (_) { }
    }
    return fallback;
}

function caracalCharacterValue(names) {
    try {
        for (var i = 0; i < names.length; i++) {
            if (character && character[names[i]] !== undefined && character[names[i]] !== null) {
                var number = caracalFinite(character[names[i]]);
                if (number !== null) return { name: names[i], value: number };
            }
        }
    } catch (_) { }
    return { name: null, value: null };
}

function caracalResource() {
    var value = caracalCharacterValue(["cc", "resource", "energy", "rage", "courage"]);
    var maximum = caracalCharacterValue(["max_cc", "max_resource", "max_energy", "max_rage", "max_courage"]);
    return {
        name: value.name || maximum.name,
        value: value.value,
        max: maximum.value,
        available: value.value !== null || maximum.value !== null
    };
}

function caracalModifierPercent(names) {
    try {
        for (var i = 0; i < names.length; i++) {
            var name = names[i];
            if (!character || character[name] === undefined || character[name] === null) continue;
            var number = caracalFinite(character[name]);
            if (number === null) continue;
            if (name.indexOf("percent") !== -1 || name.indexOf("bonus") !== -1) return number;
            if (name.indexOf("multiplier") !== -1 || /m$/.test(name)) return (number - 1) * 100;
        }
    } catch (_) { }
    return null;
}

function caracalModifiers() {
    return {
        goldPercent: caracalModifierPercent(["gold_percent", "goldPercent", "gold_bonus", "goldBonus", "gold_multiplier", "goldMultiplier", "goldm"]),
        xpPercent: caracalModifierPercent(["xp_percent", "xpPercent", "xp_bonus", "xpBonus", "xp_multiplier", "xpMultiplier", "xpm"]),
        luckPercent: caracalModifierPercent(["luck_percent", "luckPercent", "luck_bonus", "luckBonus", "luck_multiplier", "luckMultiplier", "luckm"])
    };
}

function caracalEffects() {
    var effects = [];
    var statuses = null;
    try { statuses = character && character.s; } catch (_) { }
    if (!statuses || typeof statuses !== "object") return effects;
    var at = caracalTimestamp();
    Object.keys(statuses).forEach(function (name) {
        var effect = statuses[name];
        if (!effect || typeof effect !== "object" || typeof effect.nodeType === "number") return;
        var remaining = null;
        var remainingKeys = ["remainingMs", "ms", "expiresAt", "expires"];
        for (var i = 0; i < remainingKeys.length; i++) {
            var candidate = caracalFinite(effect[remainingKeys[i]]);
            if (candidate === null) continue;
            remaining = remainingKeys[i].indexOf("expire") === 0 || remainingKeys[i].indexOf("expires") === 0 ?
                Math.max(0, candidate - at) : Math.max(0, candidate);
            break;
        }
        var stacks = null;
        ["stacks", "stack", "count", "n"].some(function (key) {
            var candidate = caracalFinite(effect[key]);
            if (candidate === null) return false;
            stacks = candidate;
            return true;
        });
        effects.push({ name: name, remainingMs: remaining, stacks: stacks, values: caracalSafe(effect, 0, []) });
    });
    return effects;
}

function caracalTarget(state) {
    var target = null;
    try { if (typeof get_targeted_monster === "function") target = get_targeted_monster(); } catch (_) { }
    if (!target) {
        try {
            if (character && character.target && typeof get_entity === "function") target = get_entity(character.target);
        } catch (_) { }
    }
    var targetId = target && (target.id || target.eid) || (state && state.targetId) || null;
    var targetType = target && (target.mtype || target.type) || (state && state.targetType) || null;
    var targetName = target && (target.name || targetType) || (state && state.targetName) || targetType;
    var hp = target ? caracalFinite(target.hp) : caracalFinite(state && state.targetHp);
    var maxHp = target ? caracalFinite(target.max_hp || target.maxHp) : caracalFinite(state && state.targetMaxHp);
    return {
        id: targetId === null ? null : String(targetId),
        type: caracalText(targetType),
        name: caracalText(targetName),
        hp: hp,
        maxHp: maxHp,
        level: caracalFinite(target && target.level || state && state.targetLevel),
        alive: target ? !target.dead : !!(state && state.targetLive)
    };
}

function caracalInventory() {
    var items = null;
    try { items = Array.isArray(character.items) ? character.items : null; } catch (_) { }
    var capacity = items ? items.length : null;
    var free = null;
    try { free = caracalFinite(character.esize); } catch (_) { }
    var used = capacity !== null && free !== null ? Math.max(0, capacity - free) : null;
    var hpPotions = null;
    var mpPotions = null;
    try {
        if (typeof quantity === "function") {
            hpPotions = caracalFinite(quantity("hpot0"));
            mpPotions = caracalFinite(quantity("mpot0"));
        }
    } catch (_) { }
    var gearCount = null;
    try {
        if (typeof equippedGearSnapshot === "function") gearCount = Object.keys(equippedGearSnapshot() || {}).length;
        else if (character && character.slots) {
            var gearSlots = ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand", "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb"];
            gearCount = gearSlots.filter(function (slot) { return !!character.slots[slot]; }).length;
        }
    } catch (_) { }
    if (items === null) {
        try {
            if (typeof merchantTrioInventoryResponseKey === "function") {
                var saved = caracalRead(merchantTrioInventoryResponseKey(caracalCharacterName()), null);
                if (saved && Array.isArray(saved.items)) {
                    items = saved.items;
                    capacity = caracalFinite(saved.size);
                    used = capacity;
                    if (gearCount === null && saved.slots && typeof saved.slots === "object") {
                        gearCount = Object.keys(saved.slots).length;
                    }
                }
            }
        } catch (_) { }
    }
    return {
        slots: { used: used, capacity: capacity, free: free },
        hpPotions: hpPotions,
        mpPotions: mpPotions,
        gearCount: gearCount
    };
}

function caracalMonsterTracker() {
    var performance = null;
    var observations = null;
    var performanceKey = null;
    var observationsKey = null;
    try {
        if (typeof targetPerformance !== "undefined") performance = targetPerformance;
        if (typeof monsterObservations !== "undefined") observations = monsterObservations;
        if (typeof TARGET_PERFORMANCE_KEY !== "undefined") performanceKey = TARGET_PERFORMANCE_KEY;
        if (typeof MONSTER_OBSERVATIONS_KEY !== "undefined") observationsKey = MONSTER_OBSERVATIONS_KEY;
    } catch (_) { }
    var firstMember = null;
    try {
        var names = caracalTeamNames();
        firstMember = names.length ? names[0] : null;
    } catch (_) { }
    try {
        if (!performanceKey && typeof MERCHANT_TRIO_TARGET_PERFORMANCE_KEY !== "undefined") {
            performanceKey = MERCHANT_TRIO_TARGET_PERFORMANCE_KEY;
        }
        if (!observationsKey && firstMember && typeof alStorageKey === "function") {
            observationsKey = alStorageKey(firstMember, "Combat", "monsterObservations", "droid_monster_observations_v1");
        }
    } catch (_) { }
    if (!performance && performanceKey) performance = caracalRead(performanceKey, null);
    if (!observations && observationsKey) observations = caracalRead(observationsKey, null);
    return {
        available: !!(performance || observations),
        scores: performance && typeof performance === "object" ? performance : {},
        observations: observations && typeof observations === "object" ? observations : {},
        performanceKey: performanceKey,
        observationsKey: observationsKey
    };
}

function caracalExistingMetrics(name) {
    var key = null;
    try { if (typeof merchantTrioMetricsDataKey === "function") key = merchantTrioMetricsDataKey(name); } catch (_) { }
    if (!key) key = caracalToken(name) + ".Trio.metricsData";
    var data = caracalRead(key, null);
    return { key: key, data: data && typeof data === "object" ? data : null };
}

function caracalCurrentMetrics(name) {
    if (name === caracalCharacterName()) {
        try {
            if (typeof trioStatsSnapshot === "function") return { key: caracalExistingMetrics(name).key, data: trioStatsSnapshot() };
        } catch (_) { }
    }
    return caracalExistingMetrics(name);
}

function caracalInventoryResponse(name) {
    var key = null;
    try { if (typeof merchantTrioInventoryResponseKey === "function") key = merchantTrioInventoryResponseKey(name); } catch (_) { }
    var data = key ? caracalRead(key, null) : null;
    return { key: key, data: data && typeof data === "object" ? data : null };
}

function caracalDamageDps(metrics, at) {
    var result = {};
    var damage = metrics && metrics.damage && typeof metrics.damage === "object" ? metrics.damage : {};
    Object.keys(damage).forEach(function (name) {
        var entry = damage[name] || {};
        var total = (caracalFinite(entry.damage) || 0) + (caracalFinite(entry.damageReturn) || 0) + (caracalFinite(entry.reflect) || 0);
        var since = caracalFinite(entry.since);
        var elapsed = since !== null && at > since ? at - since : null;
        result[name] = elapsed && total >= 0 ? total * 1000 / elapsed : null;
    });
    return result;
}

function caracalSumMap(target, source) {
    if (!source || typeof source !== "object") return;
    Object.keys(source).forEach(function (key) {
        var value = caracalFinite(source[key]);
        if (value !== null) target[key] = (target[key] || 0) + value;
    });
}

function caracalSeriesMerge(first, second, at) {
    var points = [];
    [first, second].forEach(function (series) {
        if (!Array.isArray(series)) return;
        series.forEach(function (point) {
            if (!Array.isArray(point) || point.length < 2) return;
            var timestamp = caracalFinite(point[0]);
            var value = caracalFinite(point[1]);
            if (timestamp !== null && value !== null && timestamp >= at - CARACAL_HISTORY_MAX_AGE_MS) {
                points.push([timestamp, value]);
            }
        });
    });
    points.sort(function (a, b) { return a[0] - b[0]; });
    var unique = [];
    points.forEach(function (point) {
        var previous = unique[unique.length - 1];
        if (previous && previous[0] === point[0] && previous[1] === point[1]) return;
        unique.push(point);
    });
    return unique.slice(-CARACAL_HISTORY_MAX_SAMPLES);
}

function caracalHistory(previous, metrics, current, at) {
    var old = previous && previous.history ? previous.history : {};
    var existing = metrics && metrics.history ? metrics.history : {};
    var history = {
        gold: caracalSeriesMerge(old.gold, existing.gold, at),
        xp: caracalSeriesMerge(old.xp, existing.xp, at),
        kills: caracalSeriesMerge(old.kills, existing.kills, at),
        dps: caracalSeriesMerge(old.dps, null, at)
    };
    var lastSample = previous && caracalFinite(previous.historySampleAt);
    if (lastSample === null || at - lastSample >= CARACAL_HISTORY_SAMPLE_MS) {
        history.gold = caracalSeriesMerge(history.gold, [[at, current.goldEarned || 0]], at);
        history.xp = caracalSeriesMerge(history.xp, [[at, current.xpEarned || 0]], at);
        history.kills = caracalSeriesMerge(history.kills, [[at, current.kills || 0]], at);
        history.dps = caracalSeriesMerge(history.dps, [[at, current.dps || 0]], at);
        current.historySampleAt = at;
    } else {
        current.historySampleAt = lastSample;
    }
    return history;
}

function caracalMetricsRecord(name, dashboard) {
    var live = caracalCurrentMetrics(name);
    var metrics = live.data || {};
    var at = caracalTimestamp();
    var previous = caracalRead(caracalKey(name, "Metrics.v1"), null);
    var sessionClock = function (value) {
        var timestamp = caracalFinite(value);
        return timestamp !== null && timestamp > 0 && timestamp <= at ? timestamp : null;
    };
    var startedAt = sessionClock(metrics.startedAt);
    if (startedAt === null) {
        try { startedAt = sessionClock(typeof sessionStartedAt !== "undefined" ? sessionStartedAt : null); } catch (_) { }
    }
    if (startedAt === null) {
        try { startedAt = sessionClock(typeof mrt !== "undefined" && mrt ? mrt.sessionStartedAt : null); } catch (_) { }
    }
    var elapsedMs = startedAt !== null && at >= startedAt ? at - startedAt : null;
    var goldEarned = caracalFinite(metrics.lootGold);
    var xpEarned = caracalFinite(metrics.xpGained);
    var kills = caracalFinite(metrics.kills);
    var dpsByCharacter = caracalDamageDps(metrics, at);
    var totalDps = 0;
    Object.keys(dpsByCharacter).forEach(function (id) { if (dpsByCharacter[id] !== null) totalDps += dpsByCharacter[id]; });
    var ownDps = dpsByCharacter[name];
    var maxXp = caracalFinite(dashboard && dashboard.maxXp);
    var xp = caracalFinite(dashboard && dashboard.xp);
    var remainingXp = maxXp !== null && xp !== null ? Math.max(0, maxXp - xp) : null;
    var xpPerHour = elapsedMs && xpEarned !== null ? xpEarned * 3600000 / elapsedMs : null;
    var xpPerMs = elapsedMs && xpEarned !== null && xpEarned > 0 ? xpEarned / elapsedMs : null;
    var record = {
        schema: "CaracAL.Metrics.v1",
        revision: CARACAL_PUBLISHER_VERSION,
        updatedAt: at,
        source: caracalSource(name, "FarmMetrics.6 / CaracALPublisher.98"),
        characterName: name,
        existingMetricsKey: live.key,
        startedAt: startedAt,
        elapsedMs: elapsedMs,
        goldEarned: goldEarned,
        xpEarned: xpEarned,
        kills: kills,
        goldPerHour: elapsedMs && goldEarned !== null ? goldEarned * 3600000 / elapsedMs : null,
        xpPerHour: xpPerHour,
        dps: ownDps !== undefined ? ownDps : (Object.keys(dpsByCharacter).length ? totalDps : null),
        ttluMs: xpPerMs && remainingXp !== null ? remainingXp / xpPerMs : null,
        dpsByCharacter: dpsByCharacter,
        killsByMonster: metrics.mobKills || {},
        itemTotals: metrics.itemCounts || {},
        largestGoldDrop: caracalFinite(metrics.largestGoldDrop),
        history: {},
        historySampleAt: null
    };
    record.history = caracalHistory(previous, metrics, record, at);
    return record;
}

function caracalDashboardRecord(metricsRecord) {
    var name = caracalCharacterName();
    var state = caracalState();
    var current = caracalCurrentServer();
    var home = caracalHomeServer();
    var roleName = caracalRole();
    var resource = caracalResource();
    var inventory = caracalInventory();
    var at = caracalTimestamp();
    var hp = caracalFinite(caracalField(state, ["hp"], null));
    var maxHp = caracalFinite(caracalField(state, ["max_hp", "maxHp"], null));
    var mp = caracalFinite(caracalField(state, ["mp"], null));
    var maxMp = caracalFinite(caracalField(state, ["max_mp", "maxMp"], null));
    var xp = caracalFinite(caracalField(state, ["xp"], null));
    var maxXp = caracalFinite(caracalField(state, ["max_xp", "maxXp"], null));
    var startedAt = caracalFinite(metricsRecord && metricsRecord.startedAt);
    var uptimeMs = startedAt !== null && at >= startedAt ? at - startedAt : null;
    var skin = caracalField(state, ["skin"], null);
    var ctype = caracalField(state, ["ctype"], roleName);
    var cx = caracalField(state, ["cx"], null);
    var alive = caracalField(state, ["rip"], null) !== true && (hp === null || hp > 0);
    var paused = caracalField(state, ["scriptPaused", "paused"], null);
    var statusText = caracalField(state, ["statusText", "phase"], null);
    if (statusText === null) statusText = !alive ? "Dead" : (paused === true ? "Paused" : "Active");
    var dashboard = {
        schema: "CaracAL.Dashboard.v1",
        revision: CARACAL_PUBLISHER_VERSION,
        updatedAt: at,
        source: caracalSource(name, "TrioTeamState.52 / MerchantEvents.16 / CaracALPublisher.98"),
        characterName: name,
        class: ctype,
        ctype: ctype,
        level: caracalFinite(caracalField(state, ["level"], null)),
        appearance: { skin: skin, ctype: ctype, cx: cx },
        skin: skin,
        cx: cx,
        hp: hp,
        maxHp: maxHp,
        mp: mp,
        maxMp: maxMp,
        xp: xp,
        maxXp: maxXp,
        xpPercent: maxXp !== null && maxXp > 0 && xp !== null ? xp * 100 / maxXp : null,
        resource: resource,
        cc: resource.value,
        maxCc: resource.max,
        currentServer: current,
        homeServer: home,
        map: caracalField(state, ["map"], null),
        instance: caracalField(state, ["instance", "in"], null),
        x: caracalFinite(caracalField(state, ["x"], null)),
        y: caracalFinite(caracalField(state, ["y"], null)),
        uptimeMs: uptimeMs,
        alive: alive,
        paused: paused,
        statusText: caracalText(statusText),
        pingMs: caracalFinite(caracalField(state, ["ping"], null)),
        target: caracalTarget(state),
        gold: caracalFinite(caracalField(state, ["gold"], null)),
        inventory: inventory,
        inventorySlots: inventory.slots,
        hpPotionCount: inventory.hpPotions,
        mpPotionCount: inventory.mpPotions,
        gearCount: inventory.gearCount,
        goldPerHour: metricsRecord ? metricsRecord.goldPerHour : null,
        xpPerHour: metricsRecord ? metricsRecord.xpPerHour : null,
        dps: metricsRecord ? metricsRecord.dps : null,
        ttluMs: metricsRecord ? metricsRecord.ttluMs : null,
        rates: {
            goldPerHour: metricsRecord ? metricsRecord.goldPerHour : null,
            xpPerHour: metricsRecord ? metricsRecord.xpPerHour : null,
            dps: metricsRecord ? metricsRecord.dps : null,
            ttluMs: metricsRecord ? metricsRecord.ttluMs : null
        },
        modifiers: caracalModifiers(),
        effects: caracalEffects(),
        monsterTracker: caracalMonsterTracker()
    };
    return dashboard;
}

function caracalTeamNames() {
    try {
        if (Array.isArray(MERCHANT_TEAM)) return MERCHANT_TEAM.slice();
    } catch (_) { }
    try {
        if (Array.isArray(TEAM)) return TEAM.slice();
    } catch (_) { }
    try {
        return alTeam().members.slice();
    } catch (_) { }
    return [];
}

function caracalAggregateHistory(memberRecords) {
    var result = { gold: [], xp: [], dps: [], kills: [] };
    var names = Object.keys(memberRecords || {});
    var bySeries = function (seriesName) {
        var points = new Map();
        names.forEach(function (name) {
            var series = memberRecords[name] && memberRecords[name].history && memberRecords[name].history[seriesName];
            if (!Array.isArray(series)) return;
            series.forEach(function (point) {
                if (!Array.isArray(point) || point.length < 2) return;
                var at = caracalFinite(point[0]);
                var value = caracalFinite(point[1]);
                if (at !== null && value !== null) points.set(at, (points.get(at) || 0) + value);
            });
        });
        return Array.from(points.entries()).sort(function (a, b) { return a[0] - b[0]; }).slice(-CARACAL_HISTORY_MAX_SAMPLES);
    };
    ["gold", "xp", "dps", "kills"].forEach(function (name) { result[name] = bySeries(name); });
    return result;
}

function caracalPontyExchange() {
    var key = null;
    try { if (typeof MERCHANT_PONTY_LOG_KEY !== "undefined") key = MERCHANT_PONTY_LOG_KEY; } catch (_) { }
    if (!key) {
        try { if (typeof MERCHANT_CONFIG !== "undefined") key = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantPontyLog", "entries"); } catch (_) { }
    }
    var data = key ? caracalRead(key, null) : null;
    return {
        available: !!(data && Array.isArray(data.entries)),
        sourceKey: key,
        entries: data && Array.isArray(data.entries) ? data.entries.slice(-100) : []
    };
}

function caracalMerchantExchange() {
    var pending = null;
    var configuredItems = [];
    try {
        if (typeof nextExchange === "function") pending = nextExchange();
    } catch (_) { }
    try {
        if (typeof MERCHANT_CONFIG !== "undefined" && MERCHANT_CONFIG.production &&
            Array.isArray(MERCHANT_CONFIG.production.exchangeItems)) {
            configuredItems = MERCHANT_CONFIG.production.exchangeItems.slice();
        }
    } catch (_) { }
    return {
        ponty: caracalPontyExchange(),
        pending: pending,
        configuredItems: configuredItems
    };
}

function caracalTrioRecord() {
    var merchantName = null;
    try { merchantName = MERCHANT_CONFIG && MERCHANT_CONFIG.merchant; } catch (_) { }
    if (!merchantName || caracalCharacterName() !== merchantName) return null;
    var at = caracalTimestamp();
    var names = caracalTeamNames();
    var members = {};
    var metricsByName = {};
    var gold = 0;
    var xp = 0;
    var kills = 0;
    var dps = 0;
    var itemTotals = {};
    var killsByMonster = {};
    var dpsByCharacter = {};
    var startedAt = null;
    var inventoryResponses = {};
    names.forEach(function (name) {
        var dashboard = caracalRead(caracalKey(name, "Dashboard.v1"), null);
        var metrics = caracalRead(caracalKey(name, "Metrics.v1"), null);
        var inventoryResponse = caracalInventoryResponse(name);
        if (inventoryResponse.data) inventoryResponses[name] = { key: inventoryResponse.key, data: inventoryResponse.data };
        if (!metrics) metrics = caracalMetricsRecord(name, dashboard || {});
        if (dashboard || metrics) members[name] = { dashboard: dashboard, metrics: metrics };
        if (metrics) {
            metricsByName[name] = metrics;
            gold += caracalFinite(metrics.goldEarned) || 0;
            xp += caracalFinite(metrics.xpEarned) || 0;
            kills += caracalFinite(metrics.kills) || 0;
            dps += caracalFinite(metrics.dps) || 0;
            var memberStartedAt = caracalFinite(metrics.startedAt);
            if (memberStartedAt !== null && (startedAt === null || memberStartedAt < startedAt)) startedAt = memberStartedAt;
            caracalSumMap(itemTotals, metrics.itemTotals);
            caracalSumMap(killsByMonster, metrics.killsByMonster);
            if (metrics.dpsByCharacter) caracalSumMap(dpsByCharacter, metrics.dpsByCharacter);
        }
    });
    var histories = caracalAggregateHistory(metricsByName);
    var elapsedMs = startedAt !== null && at >= startedAt ? at - startedAt : null;
    return {
        schema: "CaracAL.TrioMetrics.v1",
        revision: CARACAL_PUBLISHER_VERSION,
        updatedAt: at,
        source: caracalSource(merchantName, "MerchantTrioStats.42 / FarmMetrics.6 / CaracALPublisher.98"),
        merchantName: merchantName,
        startedAt: startedAt,
        elapsedMs: elapsedMs,
        members: members,
        inventoryResponses: inventoryResponses,
        goldEarned: gold,
        xpEarned: xp,
        kills: kills,
        dps: dps,
        goldPerHour: elapsedMs ? gold * 3600000 / elapsedMs : null,
        xpPerHour: elapsedMs ? xp * 3600000 / elapsedMs : null,
        dpsByCharacter: dpsByCharacter,
        killsByMonster: killsByMonster,
        loot: { gold: gold, itemTotals: itemTotals },
        history: histories,
        monsterTracker: caracalMonsterTracker(),
        merchantExchange: caracalMerchantExchange()
    };
}

function caracalMonthlyGold(history, monthStart, currentAt) {
    var series = history && Array.isArray(history.gold) ? history.gold : [];
    var before = null;
    var latest = null;
    series.forEach(function (point) {
        if (!Array.isArray(point) || point.length < 2) return;
        var at = caracalFinite(point[0]);
        var value = caracalFinite(point[1]);
        if (at === null || value === null) return;
        if (at < monthStart) before = value;
        if (at >= monthStart && at <= currentAt) latest = value;
    });
    return before !== null && latest !== null ? Math.max(0, latest - before) : null;
}

function caracalLootRecord(trio) {
    var name = caracalCharacterName();
    var at = caracalTimestamp();
    var monthDate = new Date(at);
    var monthNumber = monthDate.getUTCMonth() + 1;
    var month = monthDate.getUTCFullYear() + "-" + (monthNumber < 10 ? "0" : "") + monthNumber;
    return {
        schema: "CaracAL.Loot.v1",
        revision: CARACAL_PUBLISHER_VERSION,
        updatedAt: at,
        source: caracalSource(name, "FarmMetrics.6 / MerchantTrioStats.42 / CaracALPublisher.98"),
        totals: {
            gold: trio ? trio.loot.gold : 0,
            items: trio ? trio.loot.itemTotals : {}
        },
        monthly: caracalCurrentMonthlySummary(month, at),
        history: trio ? trio.history : { gold: [], xp: [], dps: [], kills: [] },
        merchantExchange: trio ? trio.merchantExchange : caracalMerchantExchange()
    };
}

function caracalV2Key(characterName, recordName) {
    return caracalKey(characterName, recordName);
}

function caracalWriteSharedRecord(recordName, record) {
    var sharedKey = caracalKey(null, recordName);
    var wrote = caracalWrite(sharedKey, record);
    var shared = wrote ? null : caracalRead(sharedKey, null);
    if ((wrote || shared !== null) && typeof alStorageRemove === "function") {
        try { alStorageRemove(caracalKey(CARACAL_MERCHANT, recordName)); } catch (_) { }
    }
    return wrote;
}

function caracalWriteSharedBankV2(record) {
    return caracalWriteSharedRecord("Bank.v2", record);
}

function caracalWriteSharedMerchantRecord(recordName, record) {
    return caracalWriteSharedRecord(recordName, record);
}

/**
 * A source can return a well-shaped object while it is reconnecting. Treat
 * those empty reads like unavailable data so the dashboard can keep showing
 * the last sanitized snapshot until the source has real content again.
 */
function caracalRecordHasValue(value) {
    return value !== undefined && value !== null;
}

function caracalRecordHasEntries(value) {
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") return Object.keys(value).length > 0;
    return caracalRecordHasValue(value);
}

function caracalRecordHasData(record) {
    if (!record || typeof record !== "object") return false;
    if (record.available === false) return false;
    var schema = record.schema || "";
    if (schema === "CaracAL.Dashboard.v1") {
        return !!record.characterName && (caracalRecordHasValue(record.hp) || caracalRecordHasValue(record.mp) ||
            caracalRecordHasValue(record.xp) || caracalRecordHasValue(record.map));
    }
    if (schema === "CaracAL.Dashboard.v2") {
        var vitals = record.vitals || {};
        var location = record.location || {};
        return !!record.characterName && (caracalRecordHasValue(vitals.hp) || caracalRecordHasValue(vitals.mp) ||
            caracalRecordHasValue(vitals.xp) || caracalRecordHasValue(location.map) || record.status &&
            (caracalRecordHasValue(record.status.text) || caracalRecordHasValue(record.status.phase)));
    }
    if (schema === "CaracAL.Metrics.v1" || schema === "CaracAL.Metrics.v2") {
        return record.goldEarned !== null || record.xpEarned !== null ||
            record.kills !== null || record.dps !== null ||
            (record.history && Object.keys(record.history).some(function (key) {
                return Array.isArray(record.history[key]) && record.history[key].length > 0;
            })) || (record.itemTotals && Object.keys(record.itemTotals).length > 0);
    }
    if (schema === "CaracAL.Loot.v1" || schema === "CaracAL.Loot.v2") {
        var totals = record.totals || {};
        return (totals.items && Object.keys(totals.items).length > 0) ||
            (Array.isArray(record.events) && record.events.length > 0) ||
            (record.history && Object.keys(record.history).some(function (key) {
                return Array.isArray(record.history[key]) && record.history[key].length > 0;
            }));
    }
    if (schema === "CaracAL.Bank.v2") {
        return record.available === true && Array.isArray(record.tabs) && record.tabs.length > 0;
    }
    if (schema === "CaracAL.Tracktrix.v1") {
        return record.available === true && (caracalRecordHasEntries(record.monsters) ||
            record.metadata && (caracalRecordHasEntries(record.metadata.max) || caracalRecordHasEntries(record.metadata.maps) ||
                caracalRecordHasEntries(record.metadata.tables)));
    }
    if (schema === "CaracAL.Exchange.v1") {
        return record.available === true && ((record.exchanges && record.exchanges.length > 0) ||
            (record.totals && Object.keys(record.totals).length > 0));
    }
    if (schema === "CaracAL.TracktrixSnapshot.v1") {
        return !!(record.tracktrix && record.exchange &&
            caracalRecordHasData(record.tracktrix) && caracalRecordHasData(record.exchange));
    }
    if (schema === "CaracAL.Activity.v1") return Array.isArray(record.events) && record.events.length > 0;
    return !record.unavailableReason;
}

/**
 * A character can publish a short-lived unavailable snapshot while its game
 * frame is reconnecting or still rebuilding state after a restart. Do not let
 * that transient gap erase the last useful account-wide record.
 */
function caracalRetainAvailableSharedRecord(recordName, current) {
    if (caracalRecordHasData(current)) return current;
    var previous = caracalRead(caracalKey(null, recordName), null);
    if (caracalRecordHasData(previous)) return previous;
    return current;
}

/**
 * Keep a first unavailable snapshot for the dashboard, but never replace a
 * previously useful snapshot with an empty transient read.
 */
function caracalPublishIfValid(key, record, force) {
    if (record && (force || caracalRecordHasData(record))) {
        return caracalWrite(key, record);
    }

    var previous = caracalRead(key, null);
    if (caracalRecordHasData(previous)) return false;

    return caracalWrite(key, record);
}

function caracalV2Server() {
    var current = caracalCurrentServer();
    var name = null;
    try { name = typeof server !== "undefined" && server ? server.name : null; } catch (_) { }
    return { region: current.region, id: current.id, name: caracalText(name) };
}

function caracalV2ServerKey(serverValue) {
    if (!serverValue || serverValue.region === null || serverValue.id === null) return null;
    return String(serverValue.region) + ":" + String(serverValue.id);
}

function caracalV2SessionInfo(name) {
    var startedAt = null;
    var clock = caracalTimestamp();
    var sessionClock = function (value) {
        var timestamp = caracalFinite(value);
        return timestamp !== null && timestamp > 0 && timestamp <= clock ? timestamp : null;
    };
    var serverValue = name === caracalCharacterName() ? caracalV2Server() : null;
    if (name === caracalCharacterName()) {
        try { startedAt = sessionClock(typeof sessionStartedAt !== "undefined" ? sessionStartedAt : null); } catch (_) { }
        if (startedAt === null) {
            try { startedAt = sessionClock(typeof mrt !== "undefined" && mrt ? mrt.sessionStartedAt : null); } catch (_) { }
        }
        if (startedAt === null) {
            try { startedAt = sessionClock(trioStats && trioStats.startedAt); } catch (_) { }
        }
        if (serverValue && serverValue.region === null && serverValue.id === null) serverValue = null;
    } else {
        var dashboard = caracalRead(caracalV2Key(name, "Dashboard.v2"), null);
        var metrics = caracalRead(caracalV2Key(name, "Metrics.v2"), null);
        startedAt = sessionClock(dashboard && dashboard.sessionStartedAt);
        if (startedAt === null) startedAt = sessionClock(metrics && metrics.sessionStartedAt);
        if (dashboard && dashboard.identity && dashboard.identity.server) serverValue = dashboard.identity.server;
    }
    var sessionId = null;
    if (startedAt !== null) {
        sessionId = String(name || "Unknown") + "|" + String(startedAt) + "|" +
            (serverValue ? String(serverValue.region) : "unknown") + "|" +
            (serverValue ? String(serverValue.id) : "unknown");
    }
    return { sessionId: sessionId, sessionStartedAt: startedAt, server: serverValue };
}

function caracalV2MerchantGoldBanked(name) {
    if (name !== CARACAL_MERCHANT) return null;
    try {
        return caracalFinite(typeof mrt !== "undefined" && mrt ? mrt.sessionGoldBanked : null);
    } catch (_) { return null; }
}

function caracalV2SessionGold(lootGold, goldBanked) {
    if (lootGold === null && goldBanked === null) return null;
    return (lootGold || 0) + (goldBanked || 0);
}

function caracalV2StaticSkin(item) {
    if (!item || !item.name) return null;
    try {
        if (item.skin !== undefined && item.skin !== null) return caracalText(item.skin);
        if (item.s !== undefined && item.s !== null && typeof item.s === "string") return item.s;
        if (typeof G !== "undefined" && G.items && G.items[item.name]) return caracalText(G.items[item.name].skin);
    } catch (_) { }
    return null;
}

function caracalV2Item(item, slot) {
    if (!item || typeof item !== "object") return null;
    var quantity = caracalFinite(item.q !== undefined ? item.q : item.quantity);
    var level = caracalFinite(item.level);
    var price = caracalFinite(item.price !== undefined ? item.price : item.p);
    var locked = item.locked !== undefined ? !!item.locked :
        (item.l !== undefined ? !!item.l : null);
    var bound = item.bound !== undefined ? !!item.bound :
        (item.b !== undefined ? !!item.b : null);
    var metadata = {};
    var excluded = { slot: true, name: true, skin: true, s: true, quantity: true, q: true,
        level: true, locked: true, l: true, bound: true, b: true, price: true, p: true };
    Object.keys(item).forEach(function (key) {
        if (excluded[key]) return;
        var safe = caracalSafe(item[key], 0, []);
        if (safe !== null || item[key] === null) metadata[key] = safe;
    });
    return {
        slot: slot === undefined ? null : slot,
        name: caracalText(item.name),
        skin: caracalV2StaticSkin(item),
        quantity: quantity,
        q: quantity,
        level: level,
        locked: locked,
        bound: bound,
        price: price,
        metadata: metadata
    };
}

function caracalV2PublicItem(item) {
    var normalized = caracalV2Item(item, null);
    if (!normalized) return null;
    return { name: normalized.name, skin: normalized.skin, quantity: normalized.quantity,
        q: normalized.q, level: normalized.level };
}

function caracalV2MailAttachment(item) {
    var normalized = caracalV2Item(item, null);
    if (!normalized) return null;
    return { name: normalized.name, skin: normalized.skin, quantity: normalized.quantity,
        q: normalized.q, level: normalized.level, metadata: normalized.metadata };
}

function caracalV2Inventory() {
    var items = null;
    try { items = Array.isArray(character.items) ? character.items : null; } catch (_) { }
    if (!items) {
        return { used: null, capacity: null, free: null, slots: [],
            unavailableReason: "Adventure Land character.items is unavailable in this client revision." };
    }
    var slots = items.map(function (item, slot) { return item ? caracalV2Item(item, slot) : null; });
    var used = slots.reduce(function (count, item) { return count + (item ? 1 : 0); }, 0);
    var free = null;
    try { free = caracalFinite(character.esize); } catch (_) { }
    return { used: used, capacity: slots.length, free: free, slots: slots };
}

function caracalV2Equipment() {
    var names = ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand",
        "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb", "elixir"];
    var slots = {};
    names.forEach(function (name) {
        var item = null;
        try { item = character && character.slots ? character.slots[name] : null; } catch (_) { }
        slots[name] = item ? caracalV2Item(item, null) : null;
    });
    return slots;
}

function caracalV2Nearby() {
    var entities = null;
    try { entities = typeof parent !== "undefined" && parent && parent.entities ? parent.entities : null; } catch (_) { }
    if (!entities || typeof entities !== "object") {
        return { monsters: [], players: [], unavailableReason: "parent.entities is unavailable in this client revision." };
    }
    var result = { monsters: [], players: [] };
    Object.keys(entities).forEach(function (id) {
        var entity = entities[id];
        if (!entity || typeof entity !== "object") return;
        var type = entity.type || (entity.mtype ? "monster" : null);
        if (type !== "monster" && type !== "character") return;
        var x = caracalFinite(entity.real_x !== undefined ? entity.real_x : entity.x);
        var y = caracalFinite(entity.real_y !== undefined ? entity.real_y : entity.y);
        var record = {
            id: entity.id !== undefined ? String(entity.id) : String(id),
            name: caracalText(entity.name || entity.mtype),
            type: caracalText(entity.mtype || entity.type),
            level: caracalFinite(entity.level),
            hp: caracalFinite(entity.hp),
            maxHp: caracalFinite(entity.max_hp !== undefined ? entity.max_hp : entity.maxHp),
            mp: caracalFinite(entity.mp),
            maxMp: caracalFinite(entity.max_mp !== undefined ? entity.max_mp : entity.maxMp),
            party: caracalText(entity.party),
            alive: entity.dead === undefined && entity.rip === undefined ? null :
                !(entity.dead || entity.rip),
            map: caracalText(entity.map),
            x: x,
            y: y,
            skin: caracalText(entity.skin),
            ctype: caracalText(entity.ctype),
            cx: entity.cx && typeof entity.cx === "object" ? entity.cx : null
        };
        if (type === "monster") result.monsters.push(record);
        else result.players.push(record);
    });
    return result;
}

function caracalV2Effects() {
    var statuses = null;
    try { statuses = character && character.s; } catch (_) { }
    if (!statuses || typeof statuses !== "object") return [];
    var at = caracalTimestamp();
    return Object.keys(statuses).map(function (name) {
        var effect = statuses[name];
        if (!effect || typeof effect !== "object") return null;
        var expiresAt = caracalFinite(effect.expiresAt !== undefined ? effect.expiresAt : effect.expires);
        var remainingMs = caracalFinite(effect.remainingMs !== undefined ? effect.remainingMs : effect.ms);
        if (expiresAt !== null) remainingMs = Math.max(0, expiresAt - at);
        if (expiresAt === null && remainingMs !== null) expiresAt = at + remainingMs;
        var stacks = caracalFinite(effect.stacks !== undefined ? effect.stacks :
            (effect.stack !== undefined ? effect.stack : effect.count));
        return { name: name, skin: caracalText(effect.skin), stacks: stacks,
            remainingMs: remainingMs, expiresAt: expiresAt };
    }).filter(function (effect) { return !!effect; });
}

function caracalV2Target(state) {
    var target = null;
    try { if (typeof get_targeted_monster === "function") target = get_targeted_monster(); } catch (_) { }
    if (!target) {
        try {
            if (character && character.target && typeof get_entity === "function") target = get_entity(character.target);
        } catch (_) { }
    }
    var targetId = target && (target.id !== undefined ? target.id : target.eid);
    if (targetId === undefined || targetId === null) targetId = state && state.targetId;
    var targetType = target && (target.mtype || target.type);
    if (!targetType) targetType = state && state.targetType;
    var targetName = target && (target.name || targetType);
    if (!targetName) targetName = state && state.targetName;
    var targetAlive = target ? !(target.dead || target.rip) :
        (state && state.targetLive !== undefined && state.targetLive !== null ? !!state.targetLive : null);
    return {
        name: caracalText(targetName),
        type: caracalText(targetType),
        id: targetId === undefined || targetId === null ? null : String(targetId),
        level: caracalFinite(target && target.level !== undefined ? target.level : state && state.targetLevel),
        map: caracalText(target && target.map !== undefined ? target.map : state && state.targetMap),
        x: caracalFinite(target && (target.real_x !== undefined ? target.real_x : target.x)),
        y: caracalFinite(target && (target.real_y !== undefined ? target.real_y : target.y)),
        alive: targetAlive
    };
}

function caracalV2Party(state) {
    var members = null;
    var sourceAvailable = false;
    try {
        if (typeof get_party === "function") {
            var party = get_party();
            if (party && typeof party === "object") {
                members = Object.keys(party);
                sourceAvailable = true;
            }
        }
    } catch (_) { }
    var inParty = null;
    try {
        if (character && character.party) inParty = true;
        else if (sourceAvailable) inParty = members.indexOf(character.name) !== -1;
    } catch (_) { }
    return { inParty: inParty, partyLeader: caracalText(state && state.partyLeader), members: members };
}

function caracalV2Connection(state, uptimeMs) {
    var connected = null;
    try {
        if (typeof parent !== "undefined" && parent && parent.socket && parent.socket.connected !== undefined) {
            connected = !!parent.socket.connected;
        }
    } catch (_) { }
    return {
        pingMs: caracalFinite(caracalField(state, ["ping"], null)),
        uptimeMs: uptimeMs,
        serverConnected: connected
    };
}

function caracalV2Status(state) {
    var paused = caracalField(state, ["scriptPaused", "paused"], null);
    var phase = caracalField(state, ["phase"], null);
    var currentAction = caracalField(state, ["currentAction", "currentStep"], null);
    try {
        if (typeof mrt !== "undefined" && mrt) {
            if (phase === null) phase = mrt.phase;
            if (currentAction === null) currentAction = mrt.currentStep || mrt.action;
            if (paused === null && mrt.cancelRequested !== undefined) paused = !!mrt.cancelRequested;
        }
    } catch (_) { }
    var text = caracalField(state, ["statusText", "text"], null);
    if (text === null) text = currentAction || phase;
    if (text === null && paused === true) text = "Paused";
    return { text: caracalText(text), phase: caracalText(phase), paused: paused,
        currentAction: caracalText(currentAction) };
}

function caracalV2DashboardRecord(metricsRecord) {
    var name = caracalCharacterName();
    var state = caracalState();
    var session = caracalV2SessionInfo(name);
    var at = caracalTimestamp();
    var roleName = caracalRole();
    var resource = caracalResource();
    var hp = caracalFinite(caracalField(state, ["hp"], null));
    var maxHp = caracalFinite(caracalField(state, ["max_hp", "maxHp"], null));
    var mp = caracalFinite(caracalField(state, ["mp"], null));
    var maxMp = caracalFinite(caracalField(state, ["max_mp", "maxMp"], null));
    var xp = caracalFinite(caracalField(state, ["xp"], null));
    var maxXp = caracalFinite(caracalField(state, ["max_xp", "maxXp"], null));
    var rip = caracalField(state, ["rip"], null);
    var alive = rip === null ? (hp === null ? null : hp > 0) : (!rip && (hp === null || hp > 0));
    var paused = caracalField(state, ["scriptPaused", "paused"], null);
    var uptimeMs = session.sessionStartedAt !== null && at >= session.sessionStartedAt ?
        at - session.sessionStartedAt : null;
    var skin = caracalField(state, ["skin"], null);
    var tskin = caracalField(state, ["tskin"], null);
    var ctype = caracalField(state, ["ctype"], roleName);
    var cx = caracalField(state, ["cx"], null);
    var tcx = caracalField(state, ["tcx"], null);
    var status = caracalV2Status(state);
    if (status.text === null) status.text = alive === false ? "Dead" : (paused === true ? "Paused" : null);
    var inventory = caracalV2Inventory();
    var party = caracalV2Party(state);
    var gold = caracalFinite(caracalField(state, ["gold"], null));
    var dashboard = {
        schema: "CaracAL.Dashboard.v2",
        version: CARACAL_PLUS_SCHEMA_VERSION,
        characterName: name,
        updatedAt: at,
        sessionId: session.sessionId,
        sessionStartedAt: session.sessionStartedAt,
        lastSeenAt: at,
        source: caracalSource(name, "TrioTeamState.52 / MerchantEvents.16 / Shared.1 / CaracALPublisher.98"),
        identity: {
            name: caracalText(caracalField(state, ["name"], name)),
            class: caracalText(ctype),
            ctype: caracalText(ctype),
            level: caracalFinite(caracalField(state, ["level"], null)),
            server: session.server || { region: null, id: null, name: null }
        },
        appearance: { skin: caracalText(skin), tskin: caracalText(tskin), ctype: caracalText(ctype),
            cx: caracalSafe(cx, 0, []), tcx: caracalSafe(tcx, 0, []) },
        location: {
            map: caracalText(caracalField(state, ["map"], null)),
            instance: caracalText(caracalField(state, ["instance", "in"], null)),
            x: caracalFinite(caracalField(state, ["x"], null)),
            y: caracalFinite(caracalField(state, ["y"], null))
        },
        alive: alive,
        rip: rip === null ? null : !!rip,
        vitals: {
            hp: hp, maxHp: maxHp, mp: mp, maxMp: maxMp, xp: xp, maxXp: maxXp,
            xpPercent: maxXp !== null && maxXp > 0 && xp !== null ? xp * 100 / maxXp : null,
            cc: resource.value, maxCc: resource.max, resourceName: caracalText(resource.name)
        },
        economy: {
            gold: gold,
            goldPerHour: metricsRecord ? caracalFinite(metricsRecord.goldPerHour) : null
        },
        party: party,
        connection: caracalV2Connection(state, uptimeMs),
        status: status,
        modifiers: caracalModifiers(),
        target: caracalV2Target(state),
        effects: caracalV2Effects(),
        inventory: inventory,
        equipment: caracalV2Equipment(),
        nearby: caracalV2Nearby()
    };
    if (inventory.unavailableReason) dashboard.unavailableReason = inventory.unavailableReason;
    return dashboard;
}

function caracalV2SeriesMerge(first, second, at) {
    var points = [];
    [first, second].forEach(function (series) {
        if (!Array.isArray(series)) return;
        series.forEach(function (point) {
            var timestamp = null, value = null;
            if (Array.isArray(point)) {
                timestamp = caracalFinite(point[0]); value = caracalFinite(point[1]);
            } else if (point && typeof point === "object") {
                timestamp = caracalFinite(point.at); value = caracalFinite(point.value);
            }
            if (timestamp !== null && value !== null && timestamp >= at - CARACAL_HISTORY_MAX_AGE_MS) {
                points.push({ at: timestamp, value: value });
            }
        });
    });
    points.sort(function (a, b) { return a.at - b.at; });
    var unique = [];
    points.forEach(function (point) {
        var previous = unique[unique.length - 1];
        if (previous && previous.at === point.at && previous.value === point.value) return;
        unique.push(point);
    });
    return unique.slice(-CARACAL_EVENT_MAX_SAMPLES);
}

function caracalV2ItemEventKey(event) {
    if (event.receiptId) return [event.characterName, event.receiptId].join("|");
    return [event.at, event.characterName, event.item, event.quantity, event.source, event.monster || ""].join("|");
}

function caracalV2MergeItemEvents(first, second, at) {
    return caracalV2MergeItemSources([first, second], at);
}

/** Normalize each member once, keeping the same per-member limit and receipt precedence. */
function caracalV2MergeItemSources(sources, at) {
    var events = [];
    var seen = new Set();
    var limit = CARACAL_EVENT_MAX_SAMPLES;
    sources.forEach(function (source, index) {
        if (!Array.isArray(source)) return;
        source.forEach(function (event) {
            if (!event || typeof event !== "object") return;
            var normalized = {
                at: caracalFinite(event.at),
                item: caracalText(event.item),
                quantity: typeof event.quantity === "number" ? caracalFinite(event.quantity) : null,
                source: caracalText(event.source),
                characterName: caracalText(event.characterName),
                monster: caracalText(event.monster),
                receiptId: typeof event.receiptId === "string" && event.receiptId.length > 0 && event.receiptId.length <= 256 ? event.receiptId : null
            };
            if (normalized.at === null || normalized.item === null || !/^[A-Za-z0-9_-]{1,100}$/.test(normalized.item) ||
                !Number.isSafeInteger(normalized.quantity) || normalized.quantity <= 0 ||
                normalized.at < at - CARACAL_HISTORY_MAX_AGE_MS || normalized.at > at) return;
            var key = caracalV2ItemEventKey(normalized);
            if (seen.has(key)) return;
            seen.add(key);
            events.push(normalized);
        });
        if (index + 1 < sources.length && events.length > limit) {
            events.sort(function (a, b) { return a.at - b.at; });
            var dropped = events.splice(0, events.length - limit);
            dropped.forEach(function (event) { seen.delete(caracalV2ItemEventKey(event)); });
        }
    });
    events.sort(function (a, b) { return a.at - b.at; });
    return events.slice(-limit);
}

function caracalInstallLootCapture() {
    if (CARACAL_LOOT_CAPTURE_INSTALLED) return true;
    var name = caracalCharacterName();
    if (!name) return false;
    var seenReceipts = Object.create(null), receiptOrder = [];
    var saved = caracalRead(caracalV2Key(name, "Metrics.v2"), null);
    var restoreAt = caracalTimestamp();
    [saved && saved.history && saved.history.items, CARACAL_PENDING_LOOT_EVENTS[name]].forEach(function (events) {
        if (!Array.isArray(events)) return;
        events.slice(-CARACAL_EVENT_MAX_SAMPLES).forEach(function (event) {
            var id = event && event.receiptId, timestamp = caracalFinite(event && event.at);
            if (typeof id !== "string" || id.length === 0 || id.length > 256 || timestamp === null || timestamp > restoreAt ||
                timestamp < restoreAt - CARACAL_HISTORY_MAX_AGE_MS || Object.prototype.hasOwnProperty.call(seenReceipts, id)) return;
            seenReceipts[id] = timestamp;
            receiptOrder.push(id);
        });
    });
    receiptOrder.sort(function (a, b) { return seenReceipts[a] - seenReceipts[b]; });
    while (receiptOrder.length > CARACAL_EVENT_MAX_SAMPLES) delete seenReceipts[receiptOrder.shift()];
    var handler = function (data) {
        try {
            if (!data || data.gone) return;
            if (!CARACAL_PENDING_LOOT_EVENTS[name]) CARACAL_PENDING_LOOT_EVENTS[name] = [];
            var currentAt = caracalTimestamp();
            while (receiptOrder.length && seenReceipts[receiptOrder[0]] < currentAt - CARACAL_HISTORY_MAX_AGE_MS)
                delete seenReceipts[receiptOrder.shift()];
            var at = caracalFinite(data.at !== undefined ? data.at : data.time);
            if (at === null || at > currentAt) at = currentAt;
            var validChest = (typeof data.id === "string" && data.id.length > 0 && data.id.length <= 128) ||
                (typeof data.id === "number" && Number.isFinite(data.id));
            var region = typeof server !== "undefined" && server ? caracalText(server.region) : null;
            var realm = typeof server !== "undefined" && server ? caracalText(server.id) : null;
            var chest = validChest && region && realm ? region.slice(0, 32) + ":" + realm.slice(0, 32) + ":" + String(data.id) : null;
            var monster = data.mtype || data.monster || data.monsterType || null;
            (Array.isArray(data.items) ? data.items : []).slice(0, 1000).forEach(function (item, index) {
                if (!item || !/^[A-Za-z0-9_-]{1,100}$/.test(item.name) || /^(?:__proto__|constructor|prototype)$/.test(item.name) || item.lostandfound) return;
                if (Object.prototype.hasOwnProperty.call(item, "looter")) {
                    if (item.looter !== name) return;
                } else if (data.opener !== name || data.party || typeof character !== "undefined" && character && character.party) return;
                var quantity = item.q !== undefined ? item.q : item.quantity !== undefined ? item.quantity : 1;
                if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity <= 0) return;
                var receiptId = chest ? chest + ":" + index : null;
                if (receiptId && Object.prototype.hasOwnProperty.call(seenReceipts, receiptId)) return;
                CARACAL_PENDING_LOOT_EVENTS[name].push({
                    at: at,
                    item: String(item.name),
                    quantity: quantity,
                    source: "FarmMetrics.6 loot event",
                    characterName: name,
                    monster: caracalText(monster),
                    receiptId: receiptId
                });
                if (receiptId) {
                    seenReceipts[receiptId] = currentAt;
                    receiptOrder.push(receiptId);
                    while (receiptOrder.length > CARACAL_EVENT_MAX_SAMPLES) delete seenReceipts[receiptOrder.shift()];
                }
            });
            CARACAL_PENDING_LOOT_EVENTS[name] = CARACAL_PENDING_LOOT_EVENTS[name].slice(-CARACAL_EVENT_MAX_SAMPLES);
        } catch (_) { }
    };
    try {
        if (typeof trioOn === "function") {
            trioOn("loot", handler);
            CARACAL_LOOT_CAPTURE_INSTALLED = true;
            return true;
        }
        if (typeof character !== "undefined" && character && typeof character.on === "function") {
            character.on("loot", handler);
            CARACAL_LOOT_CAPTURE_INSTALLED = true;
            return true;
        }
    } catch (_) { }
    return false;
}

function caracalV2MetricsRecord(name, dashboard) {
    var live = caracalCurrentMetrics(name);
    var metrics = live.data && typeof live.data === "object" ? live.data : null;
    var previous = caracalRead(caracalV2Key(name, "Metrics.v2"), null);
    var at = caracalTimestamp();
    var session = caracalV2SessionInfo(name);
    var startedAt = metrics ? caracalFinite(metrics.startedAt) : null;
    if (startedAt === null || startedAt <= 0 || startedAt > at) startedAt = session.sessionStartedAt;
    var elapsedMs = startedAt !== null && at >= startedAt ? at - startedAt : null;
    var sessionElapsedMs = session.sessionStartedAt !== null && at >= session.sessionStartedAt ? at - session.sessionStartedAt : null;
    var xpEarned = metrics ? caracalFinite(metrics.xpGained) : null;
    var lootGold = metrics ? caracalFinite(metrics.lootGold) : null;
    var goldBanked = caracalV2MerchantGoldBanked(name);
    var goldEarned = lootGold;
    var goldPerHour = elapsedMs && goldEarned !== null ? goldEarned * 3600000 / elapsedMs : null;
    var bankedPerHour = sessionElapsedMs && goldBanked !== null ? goldBanked * 3600000 / sessionElapsedMs : null;
    var sessionGold = caracalV2SessionGold(lootGold, goldBanked);
    var kills = metrics ? caracalFinite(metrics.kills) : null;
    var dpsByCharacter = metrics ? caracalDamageDps(metrics, at) : {};
    var totalDps = 0;
    Object.keys(dpsByCharacter).forEach(function (id) { if (dpsByCharacter[id] !== null) totalDps += dpsByCharacter[id]; });
    var ownDps = dpsByCharacter[name];
    var maxXp = dashboard && dashboard.vitals ? caracalFinite(dashboard.vitals.maxXp) : null;
    var xp = dashboard && dashboard.vitals ? caracalFinite(dashboard.vitals.xp) : null;
    var remainingXp = maxXp !== null && xp !== null ? Math.max(0, maxXp - xp) : null;
    var xpPerHour = elapsedMs && xpEarned !== null ? xpEarned * 3600000 / elapsedMs : null;
    var xpPerMs = elapsedMs && xpEarned !== null && xpEarned > 0 ? xpEarned / elapsedMs : null;
    var oldHistory = previous && previous.history ? previous.history : {};
    var sourceHistory = metrics && metrics.history ? metrics.history : {};
    var history = {
        xp: caracalV2SeriesMerge(oldHistory.xp, sourceHistory.xp, at),
        gold: caracalV2SeriesMerge(oldHistory.gold, sourceHistory.gold, at),
        sessionGold: caracalV2SeriesMerge(oldHistory.sessionGold, sourceHistory.sessionGold, at),
        dps: caracalV2SeriesMerge(oldHistory.dps, null, at),
        kills: caracalV2SeriesMerge(oldHistory.kills, sourceHistory.kills, at),
        items: caracalV2MergeItemEvents(oldHistory.items, CARACAL_PENDING_LOOT_EVENTS[name], at)
    };
    var lastSampleAt = previous ? caracalFinite(previous.historySampleAt) : null;
    if (metrics && (lastSampleAt === null || at - lastSampleAt >= CARACAL_HISTORY_SAMPLE_MS)) {
        if (xpEarned !== null) history.xp = caracalV2SeriesMerge(history.xp, [{ at: at, value: xpEarned }], at);
        if (goldEarned !== null) history.gold = caracalV2SeriesMerge(history.gold, [{ at: at, value: goldEarned }], at);
        if (sessionGold !== null) history.sessionGold = caracalV2SeriesMerge(history.sessionGold, [{ at: at, value: sessionGold }], at);
        if (kills !== null) history.kills = caracalV2SeriesMerge(history.kills, [{ at: at, value: kills }], at);
        if (ownDps !== undefined && ownDps !== null) history.dps = caracalV2SeriesMerge(history.dps, [{ at: at, value: ownDps }], at);
        lastSampleAt = at;
    }
    return {
        schema: "CaracAL.Metrics.v2",
        version: CARACAL_PLUS_SCHEMA_VERSION,
        characterName: name,
        sessionId: session.sessionId,
        sessionStartedAt: session.sessionStartedAt,
        startedAt: startedAt,
        updatedAt: at,
        source: caracalSource(name, "FarmMetrics.6 / TrioTeamState.52 / CaracALPublisher.98"),
        xpEarned: xpEarned,
        xpPerHour: xpPerHour,
        lootGold: lootGold,
        goldBanked: goldBanked,
        sessionGold: sessionGold,
        goldEarned: goldEarned,
        goldPerHour: goldPerHour,
        sessionGoldPerHour: goldEarned !== null && goldBanked !== null ?
            (goldPerHour !== null && bankedPerHour !== null ? goldPerHour + bankedPerHour : null) :
            (goldEarned !== null ? goldPerHour : bankedPerHour),
        dps: ownDps !== undefined ? ownDps : (Object.keys(dpsByCharacter).length ? totalDps : null),
        kills: kills,
        killsByMonster: metrics ? caracalSafe(metrics.mobKills || {}, 0, []) : null,
        damage: metrics && metrics.damage && metrics.damage[name] ? caracalFinite(metrics.damage[name].damage) : null,
        itemTotals: metrics ? caracalSafe(metrics.itemCounts || {}, 0, []) : null,
        accountingMonthly: metrics && metrics.accounting ? caracalFarmMonthlySummary(metrics.accounting, at) : null,
        history: history,
        historySampleAt: lastSampleAt,
        unavailableReason: metrics ? (history.items.length ? null :
            "No timestamped loot item events have been observed yet.") :
            "FarmMetrics.6 has not published a metrics snapshot for this character."
    };
}

function caracalV2ActivityRecord(name) {
    var key = null;
    try {
        if (name === CARACAL_MERCHANT) key = typeof MERCHANT_ACTIVITY_KEY !== "undefined" ? MERCHANT_ACTIVITY_KEY :
            alStorageKey(name, "MerchantActivityLog", "entries");
        else key = alStorageKey(name, "TrioBase", "activityLog");
    } catch (_) { }
    var saved = key ? caracalRead(key, null) : null;
    var source = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.entries) ? saved.entries : []);
    var events = source.filter(function (entry) { return entry && typeof entry === "object"; }).slice(-CARACAL_ACTIVITY_MAX_EVENTS)
        .map(function (entry) {
            var message = caracalText(entry.message || entry.text);
            var outcomeMatch = message && /^\[(bank|loot|courier|craft|upgrade)\]\[(success|error|no-op|warning)\]/.exec(message);
            var id = entry.id !== undefined && entry.id !== null ? String(entry.id) :
                String(entry.at || caracalTimestamp()) + ":" + String(entry.message || "");
            return {
                id: id,
                at: caracalFinite(entry.at),
                type: caracalText(entry.type || entry.category),
                message: message,
                job: outcomeMatch ? outcomeMatch[1] : null,
                outcome: outcomeMatch ? outcomeMatch[2] : null,
                level: caracalText(entry.level),
                map: caracalText(entry.map),
                x: caracalFinite(entry.x),
                y: caracalFinite(entry.y),
                target: caracalText(entry.target),
                details: caracalSafe(entry, 0, [])
            };
        });
    return {
        schema: "CaracAL.Activity.v1",
        version: 1,
        characterName: name,
        updatedAt: caracalTimestamp(),
        source: caracalSource(name, name === CARACAL_MERCHANT ? "MerchantCore.61 / MerchantEvents.16" : "TrioBase.47 / FarmMetrics.6"),
        events: events,
        unavailableReason: key && source.length ? null : "No existing action/state activity entries are available for this character."
    };
}

function caracalV2RecordServer(record) {
    return record && record.identity && record.identity.server ? record.identity.server : null;
}

function caracalV2AggregateSeries(memberRecords, seriesName, at) {
    var tracks = [];
    Object.keys(memberRecords || {}).forEach(function (name) {
        var member = memberRecords[name];
        if (!member || !member.included || !member.metrics || !member.metrics.history) return;
        var series = member.metrics.history[seriesName];
        if (!Array.isArray(series)) return;
        var values = new Map();
        series.forEach(function (point) {
            var timestamp = caracalFinite(point && point.at);
            var value = caracalFinite(point && point.value);
            if (timestamp !== null && value !== null && timestamp >= at - CARACAL_HISTORY_MAX_AGE_MS && timestamp <= at) {
                values.set(timestamp, value);
            }
        });
        var points = Array.from(values.keys()).sort(function (a, b) { return a - b; });
        if (points.length) tracks.push({ points: points, values: values, index: 0 });
    });
    if (!tracks.length) return [];
    var first = Math.max.apply(null, tracks.map(function (track) { return track.points[0]; }));
    var timestamps = new Set();
    tracks.forEach(function (track) {
        track.points.forEach(function (point) { if (point >= first) timestamps.add(point); });
    });
    return Array.from(timestamps).sort(function (a, b) { return a - b; }).slice(-CARACAL_EVENT_MAX_SAMPLES).map(function (timestamp) {
        var total = 0;
        tracks.forEach(function (track) {
            while (track.index + 1 < track.points.length && track.points[track.index + 1] <= timestamp) track.index += 1;
            total += track.values.get(track.points[track.index]);
        });
        return { at: timestamp, value: total };
    });
}

function caracalV2PreferredRate(persisted, total, startedAt, at) {
    var rate = caracalFinite(persisted);
    if (rate !== null) return rate;
    return caracalV2MemberRate(total, startedAt, at);
}

function caracalV2MemberRate(value, startedAt, at) {
    var amount = caracalFinite(value);
    var start = caracalFinite(startedAt);
    if (amount === null || start === null || start <= 0 || at <= start) return null;
    return amount * 3600000 / (at - start);
}

function caracalV2TrioRecord() {
    if (caracalCharacterName() !== CARACAL_MERCHANT) return null;
    var at = caracalTimestamp();
    var session = caracalV2SessionInfo(CARACAL_MERCHANT);
    var merchantServerKey = caracalV2ServerKey(session.server);
    var members = {};
    var gold = 0, goldBanked = 0, xp = 0, kills = 0, dps = 0;
    var goldRate = 0, goldBankedRate = 0, xpRate = 0, sessionGoldRate = 0;
    var goldRateAvailable = false, goldBankedRateAvailable = false, xpRateAvailable = false, sessionGoldRateAvailable = false;
    var goldAvailable = false, goldBankedAvailable = false, xpAvailable = false, killsAvailable = false, dpsAvailable = false;
    var itemTotals = {};
    var killsByMonster = {};
    CARACAL_MEMBER_NAMES.forEach(function (name) {
        var dashboard = caracalRead(caracalV2Key(name, "Dashboard.v2"), null);
        var metrics = caracalRead(caracalV2Key(name, "Metrics.v2"), null);
        var updatedAt = caracalFinite(dashboard && dashboard.updatedAt);
        var fresh = updatedAt !== null && updatedAt <= at && at - updatedAt <= CARACAL_RECORD_FRESH_MS;
        var metricsUpdatedAt = caracalFinite(metrics && metrics.updatedAt);
        var metricsFresh = metricsUpdatedAt === null
            || (metricsUpdatedAt <= at && at - metricsUpdatedAt <= CARACAL_RECORD_FRESH_MS);
        var sameSession = !!(metrics && metrics.sessionId
            && (!dashboard || !dashboard.sessionId || dashboard.sessionId === metrics.sessionId));
        var memberServer = caracalV2RecordServer(dashboard);
        var memberServerKey = caracalV2ServerKey(memberServer);
        var sameServer = merchantServerKey !== null && memberServerKey !== null
            && memberServerKey === merchantServerKey;
        var included = !!(dashboard && metrics && fresh && metricsFresh && sameSession && sameServer);
        var reason = null;
        if (!dashboard || !metrics) reason = "The member has not published both v2 records.";
        else if (!fresh) reason = "The member dashboard record is stale.";
        else if (!sameServer) reason = "The member or merchant server identity is unavailable or differs; excluded to prevent cross-server aggregation.";
        else if (!metricsFresh) reason = "The member metrics record is stale or from the future.";
        else if (!sameSession) reason = "The member session identity is unavailable or disagrees with the dashboard record.";
        members[name] = { dashboard: dashboard, metrics: metrics, included: included, unavailableReason: reason };
        if (!included) return;
        var value = caracalFinite(metrics.goldEarned); if (value !== null) { gold += value; goldAvailable = true; }
        value = caracalFinite(metrics.goldBanked); if (value !== null) { goldBanked += value; goldBankedAvailable = true; }
        value = caracalFinite(metrics.xpEarned); if (value !== null) { xp += value; xpAvailable = true; }
        value = caracalV2PreferredRate(metrics.goldPerHour, metrics.goldEarned, metrics.startedAt || metrics.sessionStartedAt, at); if (value !== null) { goldRate += value; goldRateAvailable = true; }
        value = caracalV2MemberRate(metrics.goldBanked, metrics.sessionStartedAt, at); if (value !== null) { goldBankedRate += value; goldBankedRateAvailable = true; }
        value = caracalV2PreferredRate(metrics.xpPerHour, metrics.xpEarned, metrics.startedAt || metrics.sessionStartedAt, at); if (value !== null) { xpRate += value; xpRateAvailable = true; }
        var memberSessionRate = caracalFinite(metrics.sessionGoldPerHour);
        if (memberSessionRate === null) {
            var earnedRate = caracalV2PreferredRate(metrics.goldPerHour, metrics.goldEarned, metrics.startedAt || metrics.sessionStartedAt, at);
            var bankedRate = caracalV2MemberRate(metrics.goldBanked, metrics.sessionStartedAt, at);
            if (earnedRate !== null || bankedRate !== null) memberSessionRate = (earnedRate || 0) + (bankedRate || 0);
        }
        if (memberSessionRate !== null) { sessionGoldRate += memberSessionRate; sessionGoldRateAvailable = true; }
        value = caracalFinite(metrics.kills); if (value !== null) { kills += value; killsAvailable = true; }
        value = caracalFinite(metrics.dps); if (value !== null) { dps += value; dpsAvailable = true; }
        caracalSumMap(killsByMonster, metrics.killsByMonster);
        caracalSumMap(itemTotals, metrics.itemTotals);
    });
    var histories = {
        xp: caracalV2AggregateSeries(members, "xp", at),
        gold: caracalV2AggregateSeries(members, "gold", at),
        dps: caracalV2AggregateSeries(members, "dps", at),
        kills: caracalV2AggregateSeries(members, "kills", at),
        items: []
    };
    var sources = [];
    Object.keys(members).forEach(function (name) {
        var member = members[name];
        if (member.included && member.metrics && member.metrics.history) sources.push(member.metrics.history.items);
    });
    histories.items = caracalV2MergeItemSources(sources, at);
    var sessionGoldAvailable = goldAvailable || goldBankedAvailable;
    var sessionGold = sessionGoldAvailable ? gold + goldBanked : null;
    return {
        schema: "CaracAL.TrioMetrics.v2",
        version: CARACAL_PLUS_SCHEMA_VERSION,
        updatedAt: at,
        sessionId: session.sessionId,
        sessionStartedAt: session.sessionStartedAt,
        source: caracalSource(CARACAL_MERCHANT, "TrioTeamState.52 / MerchantTrioStats.42 / FarmMetrics.6 / CaracALPublisher.98"),
        members: members,
        onlineCount: Object.keys(members).filter(function (name) { return members[name].included; }).length,
        activeCount: Object.keys(members).filter(function (name) {
            var member = members[name], dashboard = member.dashboard;
            return member.included && dashboard && dashboard.alive !== false &&
                !(dashboard.status && dashboard.status.paused === true);
        }).length,
        xpEarned: xpAvailable ? xp : null,
        xpPerHour: xpRateAvailable ? xpRate : null,
        goldEarned: goldAvailable ? gold : null,
        goldPerHour: goldRateAvailable ? goldRate : null,
        goldBanked: goldBankedAvailable ? goldBanked : null,
        sessionGold: sessionGold,
        sessionGoldPerHour: sessionGoldRateAvailable ? sessionGoldRate : null,
        kills: killsAvailable ? kills : null,
        killsByMonster: killsByMonster,
        dps: dpsAvailable ? dps : null,
        itemTotals: Object.keys(itemTotals).length ? itemTotals : null,
        history: histories,
        unavailableReason: Object.keys(members).some(function (name) { return members[name].included; }) ? null :
            "No fresh same-server member records are available for aggregation."
    };
}

function caracalV2MonthlyGold(history, monthStart, at) {
    var series = history && Array.isArray(history.gold) ? history.gold : [];
    var before = null, latest = null;
    series.forEach(function (point) {
        var timestamp = caracalFinite(point && point.at), value = caracalFinite(point && point.value);
        if (timestamp === null || value === null) return;
        if (timestamp < monthStart) before = value;
        if (timestamp >= monthStart && timestamp <= at) latest = value;
    });
    return before !== null && latest !== null ? Math.max(0, latest - before) : null;
}

/**
 * Monthly counters are durable accounting checkpoints, independent of the
 * bounded chart/event window. Baseline migration deliberately claims no old
 * income: neither lifetime totals nor a rolling event window prove a full month.
 */
function caracalMonthlyLedgerSummary(ledger, month) {
    var saved = ledger && ledger.schema === "CaracAL.LootLedger.v1" && ledger.months && ledger.months[month];
    return {
        month: month,
        gold: saved ? saved.gold : null,
        items: saved ? saved.items : null,
        itemsAvailable: !!saved,
        partial: true,
        complete: false,
        observedSince: saved ? saved.observedSince : null,
        unavailableReason: "Partial month: observed counter gains only; earlier income, month-boundary gaps and omitted item counters are unavailable."
    };
}

function caracalUpdateMonthlyLedger(trio, at) {
    var date = new Date(at);
    var month = date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
    var key = caracalKey(null, "LootLedger.v1");
    var saved = caracalRead(key, null);
    var ledger = saved && saved.schema === "CaracAL.LootLedger.v1" ? caracalSafe(saved, 0, []) :
        { schema: "CaracAL.LootLedger.v1", months: {}, members: {} };
    if (!ledger.months || typeof ledger.months !== "object" || Array.isArray(ledger.months)) ledger.months = {};
    if (!ledger.members || typeof ledger.members !== "object" || Array.isArray(ledger.members)) ledger.members = {};
    var names = CARACAL_MEMBER_NAMES || [];
    names.forEach(function (name) {
        var member = trio && trio.members && trio.members[name];
        if (!member || !member.included || !member.metrics) return;
        var metrics = member.metrics;
        var timestamp = caracalFinite(metrics.updatedAt);
        var epoch = caracalFinite(metrics.startedAt);
        if (timestamp === null || timestamp > at || at - timestamp > CARACAL_RECORD_FRESH_MS || epoch === null || epoch <= 0 || epoch > timestamp) return;
        var previous = ledger.members[name];
        if (previous && (typeof previous.at !== "number" || !Number.isFinite(previous.at) || previous.at > at ||
            typeof previous.epoch !== "number" || !Number.isFinite(previous.epoch) || previous.epoch <= 0 || previous.epoch > previous.at ||
            !/^\d{4}-\d{2}$/.test(previous.month) || !previous.items || typeof previous.items !== "object" || Array.isArray(previous.items))) previous = null;
        if (previous && timestamp <= previous.at) return;
        var total = ledger.months[month];
        if (!total || !Number.isFinite(total.gold) || total.gold < 0 || !total.items || typeof total.items !== "object" || Array.isArray(total.items)) {
            total = ledger.months[month] = { gold: 0, items: {}, observedSince: at };
        }
        var cleanItems = {};
        Object.keys(total.items).slice(-300).forEach(function (item) {
            var count = typeof total.items[item] === "number" ? caracalFinite(total.items[item]) : null;
            if (/^[A-Za-z0-9_-]{1,100}$/.test(item) && !/^(?:__proto__|constructor|prototype)$/.test(item) && count !== null && count >= 0) cleanItems[item] = count;
        });
        total.items = cleanItems;
        var same = previous && previous.epoch === epoch && previous.month === month;
        var gold = typeof metrics.goldEarned === "number" ? caracalFinite(metrics.goldEarned) : null;
        var oldGold = same && typeof previous.gold === "number" ? caracalFinite(previous.gold) : null;
        if (gold !== null && gold >= 0 && oldGold !== null && gold >= oldGold) total.gold += gold - oldGold;
        var counters = same && previous.items && typeof previous.items === "object" ? previous.items : {};
        var itemKeys = Object.keys(metrics.itemTotals || {});
        var uncertain = !!(same && previous.itemsTruncated) || itemKeys.length >= 60;
        itemKeys.slice(0, 300).forEach(function (item) {
            if (!/^[A-Za-z0-9_-]{1,100}$/.test(item) || /^(?:__proto__|constructor|prototype)$/.test(item)) return;
            var value = typeof metrics.itemTotals[item] === "number" ? caracalFinite(metrics.itemTotals[item]) : null;
            if (value === null || value < 0) return;
            var before = caracalFinite(counters[item]);
            if (same && before === null && !uncertain) before = 0;
            var savedCount = caracalFinite(total.items[item]);
            if (same && before !== null && value >= before) total.items[item] = (savedCount !== null && savedCount >= 0 ? savedCount : 0) + value - before;
            counters[item] = value;
        });
        var bounded = {};
        Object.keys(counters).slice(-300).forEach(function (item) { bounded[item] = counters[item]; });
        ledger.members[name] = { at: timestamp, epoch: epoch, month: month,
            gold: gold !== null && gold >= 0 ? gold : (same ? previous.gold : null), items: bounded, itemsTruncated: uncertain };
    });
    Object.keys(ledger.members).forEach(function (name) { if (names.indexOf(name) < 0) delete ledger.members[name]; });
    Object.keys(ledger.months).sort().slice(0, -3).forEach(function (oldMonth) { delete ledger.months[oldMonth]; });
    ledger.updatedAt = at;
    caracalWrite(key, ledger);
    return caracalMonthlyLedgerSummary(ledger, month);
}

function caracalFarmMonthlySummary(accounting, at) {
    if (!accounting || accounting.schema !== "FarmMetrics.Accounting.v1") return null;
    var date = new Date(at);
    var month = date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
    var value = accounting.months && accounting.months[month];
    if (!value || typeof value.gold !== "number" || !Number.isFinite(value.gold) || value.gold < 0 ||
        typeof value.observedSince !== "number" || !Number.isFinite(value.observedSince) || value.observedSince <= 0 || value.observedSince > at ||
        typeof value.itemCount !== "number" || !Number.isFinite(value.itemCount) || value.itemCount < 0 ||
        !value.items || typeof value.items !== "object" || Array.isArray(value.items)) return null;
    var items = {};
    Object.keys(value.items || {}).slice(0, 250).forEach(function (name) {
        var count = value.items[name];
        if (/^[A-Za-z0-9_-]{1,100}$/.test(name) && !/^(?:__proto__|constructor|prototype)$/.test(name) &&
            typeof count === "number" && Number.isFinite(count) && count >= 0) items[name] = count;
    });
    return { month: month, gold: value.gold, items: items,
        itemCount: typeof value.itemCount === "number" && Number.isFinite(value.itemCount) && value.itemCount >= 0 ? value.itemCount : null,
        observedSince: value.observedSince, partial: true, complete: false,
        itemsClipped: value.itemsClipped === true || Object.keys(value.items || {}).length > 250 };
}

function caracalCurrentMonthlySummary(month, at) {
    var published = caracalRead(caracalKey(null, "Loot.v2"), null);
    if (published && published.monthly && published.monthly.month === month && typeof published.updatedAt === "number" &&
        published.updatedAt <= at && at - published.updatedAt <= CARACAL_RECORD_FRESH_MS) return published.monthly;
    return caracalMonthlyLedgerSummary(caracalRead(caracalKey(null, "LootLedger.v1"), null), month);
}

function caracalFarmMonthlyAggregate(trio, at, coverageStartedAt) {
    var result = null, unavailable = false;
    var date = new Date(at);
    var expectedMonth = date.getUTCFullYear() + "-" + ("0" + (date.getUTCMonth() + 1)).slice(-2);
    Object.keys(trio && trio.members || {}).forEach(function (name) {
        var member = trio.members[name], metrics = member && member.metrics;
        if (!member || !member.included || !metrics || typeof metrics.goldEarned !== "number") return;
        var monthly = metrics.accountingMonthly;
        var updatedAt = metrics.updatedAt;
        if (!monthly || typeof updatedAt !== "number" || updatedAt > at || at - updatedAt > CARACAL_RECORD_FRESH_MS ||
            typeof monthly.gold !== "number" || !Number.isFinite(monthly.gold) || monthly.gold < 0 || monthly.month !== expectedMonth ||
            typeof monthly.observedSince !== "number" || !Number.isFinite(monthly.observedSince) || monthly.observedSince <= 0 || monthly.observedSince > at ||
            typeof coverageStartedAt === "number" && monthly.observedSince > coverageStartedAt ||
            typeof monthly.itemCount !== "number" || !Number.isFinite(monthly.itemCount) || monthly.itemCount < 0 ||
            !monthly.items || typeof monthly.items !== "object" || Array.isArray(monthly.items)) { unavailable = true; return; }
        if (!result) result = { month: monthly.month, gold: 0, items: {}, itemCount: 0,
            observedSince: monthly.observedSince, itemsAvailable: true, partial: true, complete: false, itemsClipped: false,
            coverageReason: "Partial month: FarmMetrics records received loot directly; tracking began independently for each member. Earlier income and bounded deduplication gaps are unavailable." };
        if (monthly.month !== result.month) { unavailable = true; return; }
        result.gold += monthly.gold;
        result.itemCount += typeof monthly.itemCount === "number" ? monthly.itemCount : 0;
        result.observedSince = Math.min(result.observedSince, monthly.observedSince);
        result.itemsClipped = result.itemsClipped || monthly.itemsClipped === true;
        Object.keys(monthly.items || {}).forEach(function (item) {
            var count = monthly.items[item];
            if (!/^[A-Za-z0-9_-]{1,100}$/.test(item) || /^(?:__proto__|constructor|prototype)$/.test(item) || typeof count !== "number" || !Number.isFinite(count) || count < 0) return;
            if (Object.prototype.hasOwnProperty.call(result.items, item) || Object.keys(result.items).length < 250) result.items[item] = (result.items[item] || 0) + count;
            else result.itemsClipped = true;
        });
    });
    return unavailable ? null : result;
}

function caracalV2LootRecord(trio) {
    var at = caracalTimestamp();
    var observedMonthly = caracalUpdateMonthlyLedger(trio, at);
    var directMonthly = caracalFarmMonthlyAggregate(trio, at,
        observedMonthly && observedMonthly.observedSince);
    var events = trio && trio.history && Array.isArray(trio.history.items) ? trio.history.items : [];
    return {
        schema: "CaracAL.Loot.v2",
        version: CARACAL_PLUS_SCHEMA_VERSION,
        updatedAt: at,
        source: CARACAL_MERCHANT,
        sourceDescription: "Merchant-owned aggregation of FarmMetrics.6 loot totals and captured loot events.",
        totals: {
            gold: trio ? trio.goldEarned : null,
            goldBanked: trio ? trio.goldBanked : null,
            sessionGold: trio ? trio.sessionGold : null,
            items: trio ? trio.itemTotals : null
        },
        events: events,
        monthly: directMonthly || observedMonthly,
        unavailableReason: trio ? null : "TrioMetrics.v2 is unavailable on the merchant publisher."
    };
}

function caracalV2BankItem(item, slot) {
    var normalized = item ? caracalV2Item(item, slot) : null;
    if (!normalized) return null;
    return { slot: normalized.slot, name: normalized.name, skin: normalized.skin,
        quantity: normalized.quantity, q: normalized.q, level: normalized.level,
        locked: normalized.locked, bound: normalized.bound, metadata: normalized.metadata };
}

function caracalV2BankRecord() {
    var bank = null;
    var source = caracalCharacterName();
    try { if (character && character.bank) bank = character.bank; } catch (_) { }
    var observedAt = bank ? caracalTimestamp() : null;
    var sourceDescription = bank ? "Live character.bank exposed by " + source + " and maintained by MerchantBanking.63." : null;
    if (!bank && source === CARACAL_MERCHANT) {
        var saved = caracalRead("MerchantBankUI.BankSnapshot.v1", null);
        var refresh = saved && saved.__refresh;
        var savedAt = refresh ? caracalFinite(refresh.seenAt) : null;
        if (saved && refresh && refresh.status === "ready" && savedAt !== null && savedAt > 0 &&
            Object.keys(saved).some(function (key) { return /^items\d+$/.test(key) && Array.isArray(saved[key]); })) {
            bank = saved;
            observedAt = savedAt;
            sourceDescription = "MerchantBanking.63 saved this bank snapshot during the last successful bank visit.";
        }
    }
    var tabs = [];
    if (bank && typeof bank === "object") {
        Object.keys(bank).filter(function (key) { return /^items\d+$/.test(key) && Array.isArray(bank[key]); })
            .sort(function (a, b) { return Number(a.slice(5)) - Number(b.slice(5)); })
            .forEach(function (key) {
                var slots = bank[key].map(function (item, slot) { return caracalV2BankItem(item, slot); });
                while (slots.length < 42) slots.push(null);
                tabs.push({ name: key, index: Number(key.slice(5)), capacity: slots.length,
                    used: slots.reduce(function (count, item) { return count + (item ? 1 : 0); }, 0), slots: slots });
            });
    }
    var accountGold = bank ? caracalFinite(bank.gold !== undefined ? bank.gold : bank.bankGold) : null;
    var capacity = tabs.reduce(function (total, tab) { return total + tab.capacity; }, 0);
    var used = tabs.reduce(function (total, tab) { return total + tab.used; }, 0);
    return {
        schema: "CaracAL.Bank.v2",
        version: CARACAL_PLUS_SCHEMA_VERSION,
        source: source,
        updatedAt: caracalTimestamp(),
        sourceDescription: bank ? sourceDescription :
            "Live character.bank is unavailable for the current character.",
        sourceObservedAt: observedAt,
        available: !!bank,
        accountGold: accountGold,
        capacity: bank ? capacity : null,
        used: bank ? used : null,
        tabs: tabs,
        unavailableReason: bank ? null :
            "Bank data is unavailable until the merchant completes a successful bank visit."
    };
}

function caracalV2MailRecord() {
    var unreadCount = null, messages = null;
    try {
        var root = typeof parent !== "undefined" && parent ? parent : null;
        var info = root && root.X ? root.X : (typeof X !== "undefined" ? X : null);
        if (info && info.unread !== undefined) unreadCount = caracalFinite(info.unread);
        var candidate = root && Array.isArray(root.mail) ? root.mail : null;
        if (!candidate && info && Array.isArray(info.mail)) candidate = info.mail;
        if (candidate) messages = candidate.map(function (message) {
            return {
                id: caracalText(message.id), from: caracalText(message.from), to: caracalText(message.to),
                subject: caracalText(message.subject), body: caracalText(message.body || message.message),
                sentAt: caracalFinite(message.sentAt), receivedAt: caracalFinite(message.receivedAt),
                read: message.read === undefined ? null : !!message.read,
                attachments: Array.isArray(message.attachments) ? message.attachments.map(function (item) {
                    return caracalV2MailAttachment(item);
                }) : []
            };
        });
    } catch (_) { }
    return {
        schema: "CaracAL.Mail.v1",
        version: 1,
        updatedAt: caracalTimestamp(),
        source: CARACAL_MERCHANT,
        sourceDescription: "Read-only server/account mail fields exposed by the current client revision.",
        unreadCount: unreadCount,
        messages: messages || [],
        unavailableReason: messages ? null :
            "The player-code API exposes unread mail count only; full account mail messages and attachments are not available without opening the full client mail view."
    };
}

function caracalV2VisiblePlayerListings() {
    var entities = null;
    try { entities = typeof parent !== "undefined" && parent ? parent.entities : null; } catch (_) { }
    if (!entities || typeof entities !== "object") return { listings: [], unavailableReason: "parent.entities is unavailable in this client revision." };
    var listings = [];
    Object.keys(entities).forEach(function (id) {
        var seller = entities[id];
        if (!seller || seller.type !== "character" || !seller.name || seller.name === caracalCharacterName() || !seller.stand) return;
        var slots = seller.slots && typeof seller.slots === "object" ? seller.slots : {};
        Object.keys(slots).filter(function (key) { return /^trade\d+$/.test(key); }).sort(function (a, b) {
            return Number(a.slice(5)) - Number(b.slice(5));
        }).forEach(function (slotName) {
            var listing = slots[slotName];
            if (!listing || listing.b) return;
            var quantity = caracalFinite(listing.q !== undefined ? listing.q : listing.quantity);
            var price = caracalFinite(listing.price !== undefined ? listing.price : listing.p);
            var distanceValue = null;
            try { if (typeof distance === "function") distanceValue = caracalFinite(distance(character, seller)); } catch (_) { }
            return listings.push({
                seller: String(seller.name), sellerType: caracalText(seller.type), sellerSkin: caracalText(seller.skin),
                sellerCtype: caracalText(seller.ctype), map: caracalText(seller.map),
                x: caracalFinite(seller.real_x !== undefined ? seller.real_x : seller.x),
                y: caracalFinite(seller.real_y !== undefined ? seller.real_y : seller.y),
                distance: distanceValue, slot: Number(slotName.slice(5)),
                item: caracalV2PublicItem(listing), price: price,
                pricePerItem: listing.pricePerItem !== undefined ? caracalFinite(listing.pricePerItem) :
                    (price !== null && quantity ? price / quantity : null),
                currency: caracalText(listing.currency || listing.currencyType), lastSeenAt: caracalTimestamp()
            });
        });
    });
    return { listings: listings };
}

/**
 * Tracktrix is available in the game frame after its tracker socket response.
 * The startup request is deliberately one-shot because the game response also
 * opens the native Tracker window. Only a tracker object received after that
 * request is considered current for this publisher run.
 */
function caracalTracktrixRuntime() {
    var root = null, tracker = null;
    try { root = typeof parent !== "undefined" && parent ? parent : null; } catch (_) { }
    try {
        tracker = root && root.tracker && typeof root.tracker === "object" ? root.tracker : null;
    } catch (_) { }
    var fields = tracker ? Object.keys(tracker) : [];
    var loaded = !!(tracker && fields.some(function (field) {
        return field === "monsters" || field === "monsters_diff" || field === "exchanges" ||
            field === "max" || field === "maps" || field === "tables";
    }));
    if (loaded && CARACAL_TRACKER_REFRESH.requestedAt !== null && tracker !== CARACAL_TRACKER_REFRESH.baseline &&
        CARACAL_TRACKER_REFRESH.observedAt === null) {
        CARACAL_TRACKER_REFRESH.observedAt = caracalTimestamp();
    }
    return { root: root, tracker: loaded ? tracker : null, fields: fields, loaded: loaded,
        observedAt: CARACAL_TRACKER_REFRESH.observedAt };
}

function caracalRequestTracktrixAtStartup() {
    if (caracalCharacterName() !== CARACAL_MERCHANT || CARACAL_TRACKER_REFRESH.requestedAt !== null) return false;
    var root = null;
    try { root = typeof parent !== "undefined" && parent ? parent : null; } catch (_) { }
    if (!root || !root.socket || typeof root.socket.emit !== "function") return false;
    try { CARACAL_TRACKER_REFRESH.baseline = root.tracker || null; } catch (_) { CARACAL_TRACKER_REFRESH.baseline = null; }
    CARACAL_TRACKER_REFRESH.requestedAt = caracalTimestamp();
    try {
        root.socket.emit("tracker");
        return true;
    } catch (_) {
        CARACAL_TRACKER_REFRESH.requestedAt = null;
        CARACAL_TRACKER_REFRESH.baseline = null;
        return false;
    }
}

function caracalTracktrixServer(root) {
    var current = caracalV2Server();
    var name = null;
    try { name = root && root.server_name !== undefined ? root.server_name : null; } catch (_) { }
    if (name === null) {
        try { name = typeof server !== "undefined" && server ? server.name : null; } catch (_) { }
    }
    return { region: current.region, id: current.id, name: caracalText(name) };
}

function caracalTracktrixDefinition(root, id) {
    var definition = null;
    try { definition = root && root.G && root.G.monsters ? root.G.monsters[id] : null; } catch (_) { }
    return definition && typeof definition === "object" ? definition : null;
}

function caracalTracktrixMonsterIds(tracker) {
    var ids = {};
    ["monsters", "monsters_diff", "monsters_home_server"].forEach(function (field) {
        var source = tracker && tracker[field];
        if (!source || typeof source !== "object") return;
        Object.keys(source).forEach(function (id) { ids[id] = true; });
    });
    if (tracker && tracker.max && tracker.max.monsters && typeof tracker.max.monsters === "object") {
        Object.keys(tracker.max.monsters).forEach(function (id) { ids[id] = true; });
    }
    return Object.keys(ids).sort();
}

function caracalTracktrixNumber(source, id) {
    if (!source || typeof source !== "object" || !Object.prototype.hasOwnProperty.call(source, id)) return null;
    return caracalFinite(source[id]);
}

function caracalTracktrixMonsterRecord(root, tracker, id) {
    var definition = caracalTracktrixDefinition(root, id);
    var kills = caracalTracktrixNumber(tracker.monsters, id);
    var scoreAdjustment = caracalTracktrixNumber(tracker.monsters_diff, id);
    var score = kills !== null || scoreAdjustment !== null ? (kills || 0) + (scoreAdjustment || 0) : null;
    var maxScore = null, maxOwner = null;
    try {
        var maxEntry = tracker.max && tracker.max.monsters && tracker.max.monsters[id];
        if (Array.isArray(maxEntry)) {
            maxScore = caracalFinite(maxEntry[0]);
            maxOwner = caracalText(maxEntry[1]);
        }
    } catch (_) { }
    var drops = tracker.drops && tracker.drops[id] !== undefined ? caracalSafe(tracker.drops[id], 0, []) : null;
    var homeDrops = tracker.drops_home && tracker.drops_home[id] !== undefined ? caracalSafe(tracker.drops_home[id], 0, []) : null;
    var homeServerDrops = tracker.monsters_home_server && tracker.monsters_home_server[id] !== undefined ?
        caracalSafe(tracker.monsters_home_server[id], 0, []) : null;
    return {
        id: id,
        name: definition ? caracalText(definition.name) : null,
        skin: definition ? caracalText(definition.skin || id) : null,
        kills: kills,
        scoreAdjustment: scoreAdjustment,
        score: score,
        maxScore: maxScore,
        maxOwner: maxOwner,
        drops: drops,
        homeServerDrops: homeDrops,
        homeServerDropMetadata: homeServerDrops
    };
}

function caracalTracktrixRecord() {
    var runtime = caracalTracktrixRuntime();
    var serverValue = caracalTracktrixServer(runtime.root);
    var record = {
        schema: "CaracAL.Tracktrix.v1",
        version: CARACAL_TRACKTRIX_SCHEMA_VERSION,
        source: CARACAL_MERCHANT,
        sourceDescription: "parent.tracker populated by Adventure Land js/game.js socket.on(\"tracker\"); names and skins from parent.G.monsters.",
        updatedAt: runtime.observedAt,
        trackerObservedAt: runtime.observedAt,
        server: serverValue,
        available: runtime.loaded && runtime.observedAt !== null,
        monsters: [],
        metadata: {
            runtimeObject: "parent.tracker",
            responseFields: runtime.fields,
            maps: runtime.tracker ? caracalSafe(runtime.tracker.maps, 0, []) : null,
            max: runtime.tracker ? caracalSafe(runtime.tracker.max, 0, []) : null,
            tables: runtime.tracker ? caracalSafe(runtime.tracker.tables, 0, []) : null,
            global: runtime.tracker ? caracalSafe(runtime.tracker.global, 0, []) : null,
            globalStatic: runtime.tracker ? caracalSafe(runtime.tracker.global_static, 0, []) : null,
            drops: runtime.tracker ? caracalSafe(runtime.tracker.drops, 0, []) : null,
            dropsHome: runtime.tracker ? caracalSafe(runtime.tracker.drops_home, 0, []) : null,
            monstersHomeServer: runtime.tracker ? caracalSafe(runtime.tracker.monsters_home_server, 0, []) : null,
            hasDrops: !!(runtime.tracker && runtime.tracker.drops),
            hasHomeServerDrops: !!(runtime.tracker && runtime.tracker.drops_home),
            hasMonsterHomeServerMetadata: !!(runtime.tracker && runtime.tracker.monsters_home_server)
        },
        unavailableReason: runtime.observedAt !== null ? null : runtime.loaded ?
            "Waiting for the Tracktrix response requested at merchant startup." :
            "parent.tracker is not populated; the game client has not received a tracker response in this session."
    };
    if (runtime.loaded) {
        record.monsters = caracalTracktrixMonsterIds(runtime.tracker).map(function (id) {
            return caracalTracktrixMonsterRecord(runtime.root, runtime.tracker, id);
        });
    }
    return record;
}

function caracalTracktrixExchangeDefinitions(root, tracker) {
    var ids = {};
    var exchanges = tracker && tracker.exchanges && typeof tracker.exchanges === "object" ? tracker.exchanges : {};
    Object.keys(exchanges).forEach(function (id) { ids[id] = true; });
    return Object.keys(ids).sort().map(function (exchangeId) {
        var itemId = exchangeId, level = null, definition = null;
        try {
            definition = root && root.G && root.G.items ? root.G.items[itemId] : null;
            if (!definition && root && root.G && root.G.items) {
                Object.keys(root.G.items).some(function (candidate) {
                    var candidateDef = root.G.items[candidate];
                    if (!candidateDef || (!candidateDef.upgrade && !candidateDef.compound)) return false;
                    for (var i = 0; i < 13; i++) {
                        if (exchangeId === candidate + i && root.G.drops && root.G.drops[exchangeId]) {
                            itemId = candidate;
                            level = i;
                            definition = candidateDef;
                            return true;
                        }
                    }
                    return false;
                });
            }
        } catch (_) { }
        var count = caracalFinite(exchanges[exchangeId]);
        var requiredQuantity = definition ? caracalFinite(definition.e) : null;
        return {
            id: exchangeId,
            itemId: itemId,
            name: definition ? caracalText(definition.name) : null,
            skin: definition ? caracalText(definition.skin || itemId) : null,
            level: level,
            exchangeCount: count,
            quantity: null,
            requiredQuantity: requiredQuantity,
            quantityUnavailableReason: "tracker.exchanges contains completed exchange counts, not current inventory quantity.",
            definition: definition ? caracalSafe({ type: definition.type, e: definition.e, upgrade: !!definition.upgrade,
                compound: !!definition.compound, quest: definition.quest || null }, 0, []) : null
        };
    });
}

function caracalTracktrixExchangeRecord() {
    var runtime = caracalTracktrixRuntime();
    var exchanges = runtime.loaded ? runtime.tracker.exchanges : null;
    return {
        schema: "CaracAL.Exchange.v1",
        version: CARACAL_TRACKTRIX_SCHEMA_VERSION,
        source: CARACAL_MERCHANT,
        sourceDescription: "parent.tracker.exchanges completed-exchange totals; item names, skins, and required quantities from parent.G.items and parent.G.drops.",
        updatedAt: runtime.observedAt,
        trackerObservedAt: runtime.observedAt,
        server: caracalTracktrixServer(runtime.root),
        available: !!(runtime.loaded && runtime.observedAt !== null && exchanges && typeof exchanges === "object"),
        exchanges: runtime.loaded ? caracalTracktrixExchangeDefinitions(runtime.root, runtime.tracker) : [],
        totals: runtime.loaded ? caracalSafe(exchanges, 0, []) : null,
        unavailableReason: runtime.observedAt !== null ? null : runtime.loaded ?
            "Waiting for the Tracktrix response requested at merchant startup." :
            "parent.tracker.exchanges is unavailable because the game client has not received a tracker response in this session."
    };
}

function caracalTracktrixSnapshotRecord(tracktrix, exchange) {
    var tracktrixAt = caracalFinite(tracktrix && tracktrix.updatedAt);
    var exchangeAt = caracalFinite(exchange && exchange.updatedAt);
    var at = tracktrixAt !== null && exchangeAt !== null ? Math.max(tracktrixAt, exchangeAt) :
        tracktrixAt !== null ? tracktrixAt : exchangeAt;
    var available = !!(tracktrix && tracktrix.available && exchange && exchange.available);
    return {
        schema: "CaracAL.TracktrixSnapshot.v1",
        version: CARACAL_TRACKTRIX_SCHEMA_VERSION,
        source: CARACAL_MERCHANT,
        sourceDescription: "Combined merchant-owned Tracktrix monster and exchange snapshot from the live game-frame tracker response.",
        updatedAt: at,
        server: tracktrix ? tracktrix.server : null,
        tracktrix: tracktrix,
        exchange: exchange,
        unavailableReason: available ? null : "Tracktrix and exchange data are not both available from parent.tracker."
    };
}

function caracalPublishTracktrixRecords() {
    if (caracalCharacterName() !== CARACAL_MERCHANT) return false;
    caracalRequestTracktrixAtStartup();
    var tracktrix = caracalRetainAvailableSharedRecord("Tracktrix.v1", caracalTracktrixRecord());
    var exchange = caracalRetainAvailableSharedRecord("Exchange.v1", caracalTracktrixExchangeRecord());
    var snapshot = caracalRetainAvailableSharedRecord("TracktrixSnapshot.v1", caracalTracktrixSnapshotRecord(tracktrix, exchange));

    caracalWriteSharedRecord("Tracktrix.v1", tracktrix);
    caracalWriteSharedRecord("Exchange.v1", exchange);
    caracalWriteSharedRecord("TracktrixSnapshot.v1", snapshot);

    return true;
}

function caracalV2MarketRecord() {
    var serverValue = caracalV2Server();
    var visible = caracalV2VisiblePlayerListings();
    return {
        schema: "CaracAL.Market.v1",
        version: 1,
        source: CARACAL_MERCHANT,
        updatedAt: caracalTimestamp(),
        sourceDescription: "Visible player entities and their read-only trade slots; the merchant's own dashboard is excluded.",
        server: serverValue,
        map: caracalText(caracalField(caracalState(), ["map"], null)),
        listings: visible.listings,
        unavailableReason: visible.unavailableReason || null
    };
}

function caracalV2StandRecord() {
    var listings = [];
    var slots = null;
    try { slots = character && character.slots ? character.slots : null; } catch (_) { }
    if (slots) Object.keys(slots).filter(function (key) { return /^trade\d+$/.test(key); }).sort(function (a, b) {
        return Number(a.slice(5)) - Number(b.slice(5));
    }).forEach(function (slotName) {
        var listing = slots[slotName];
        if (!listing) return;
        var quantity = caracalFinite(listing.q !== undefined ? listing.q : listing.quantity);
        var price = caracalFinite(listing.price !== undefined ? listing.price : listing.p);
        listings.push({
            slot: Number(slotName.slice(5)), item: caracalV2PublicItem(listing), price: price,
            pricePerItem: listing.pricePerItem !== undefined ? caracalFinite(listing.pricePerItem) :
                (price !== null && quantity ? price / quantity : null),
            currency: caracalText(listing.currency || listing.currencyType),
            buyerOnly: listing.b === undefined ? null : !!listing.b
        });
    });
    var map = null, x = null, y = null, open = null;
    try { map = caracalText(character.map); x = caracalFinite(character.x); y = caracalFinite(character.y); open = !!character.stand; } catch (_) { }
    return {
        schema: "CaracAL.Stand.v1",
        version: 1,
        owner: CARACAL_MERCHANT,
        updatedAt: caracalTimestamp(),
        sourceDescription: CARACAL_MERCHANT + " character.stand and read-only character.slots.tradeN values.",
        map: map, x: x, y: y, open: open, listings: listings,
        unavailableReason: slots ? null : "character.slots is unavailable in this client revision."
    };
}

function caracalPublishV2() {
    var name = caracalCharacterName();
    if (!name) return;
    caracalInstallLootCapture();
    var dashboard = caracalV2DashboardRecord(null);
    var metrics = caracalV2MetricsRecord(name, dashboard);
    dashboard.economy.goldPerHour = caracalFinite(metrics.goldPerHour);

    caracalPublishIfValid(caracalV2Key(name, "Dashboard.v2"), dashboard);
    caracalPublishIfValid(caracalV2Key(name, "Metrics.v2"), metrics);
    caracalPublishIfValid(caracalV2Key(name, "Activity.v1"), caracalV2ActivityRecord(name));

    var bank = caracalV2BankRecord();
    if (bank.available) {
        caracalPublishIfValid(caracalKey(null, "Bank.v2"), bank);
    }
}

function caracalPublishTeamV2() {
    var name = CARACAL_MERCHANT;
    var trio = caracalV2TrioRecord();

    caracalPublishIfValid(caracalV2Key(null, "TrioMetrics.v2"), trio || {
        schema: "CaracAL.TrioMetrics.v2", version: CARACAL_PLUS_SCHEMA_VERSION,
        updatedAt: caracalTimestamp(), sessionId: null, sessionStartedAt: null,
        source: caracalSource(name, "CaracALPublisher.98"), members: {}, onlineCount: 0,
        activeCount: 0, xpEarned: null, xpPerHour: null, goldEarned: null, goldPerHour: null,
        goldBanked: null, sessionGold: null, sessionGoldPerHour: null,
        kills: null, dps: null, itemTotals: null, history: { xp: [], gold: [], dps: [], kills: [], items: [] },
        unavailableReason: "The merchant session is not available."
    });

    caracalPublishIfValid(caracalKey(null, "Loot.v2"), caracalRetainAvailableSharedRecord("Loot.v2", caracalV2LootRecord(trio)));
}

function caracalPublishMarket() {
    caracalPublishIfValid(caracalKey(null, "Mail.v1"), caracalV2MailRecord());

    caracalPublishIfValid(caracalKey(null, "Market.v1"), caracalV2MarketRecord());

    caracalPublishIfValid(caracalKey(null, "Stand.v1"), caracalV2StandRecord());
}

function caracalPublishTeamV1() {
    var trio = caracalTrioRecord();
    if (!trio) return;
    caracalPublishIfValid(caracalKey(null, "TrioMetrics.v1"), trio);
    caracalPublishIfValid(caracalKey(null, "Loot.v1"), caracalLootRecord(trio));
}

/** Yield between account reports so game callbacks can run. Expire pending work on reload or a new cycle. */
function caracalPublishStages(stages) {
    var runtime = CARACAL_PUBLISHER_RUNTIME;
    runtime.pending = stages;
    function next() {
        if (runtime !== CARACAL_PUBLISHER_RUNTIME || runtime.pending !== stages) return;
        var stage = stages.shift();
        try { stage(); } catch (_) { }
        if (stages.length) schedule();
        else runtime.pending = null;
    }
    function schedule() {
        if (typeof alTrackTimeout === "function") alTrackTimeout(next, 75);
        else if (typeof setTimeout === "function") setTimeout(next, 75);
        else next();
    }
    schedule();
}

function caracalPublishAll() {
    try {
        var name = caracalCharacterName();
        if (!name) return;
        var dashboard = caracalDashboardRecord(null);
        var metrics = caracalMetricsRecord(name, dashboard);
        dashboard = caracalDashboardRecord(metrics);

        caracalPublishIfValid(caracalKey(name, "Dashboard.v1"), dashboard);
        caracalPublishIfValid(caracalKey(name, "Metrics.v1"), metrics);

        if (name !== CARACAL_MERCHANT) return caracalPublishV2();
        caracalPublishStages([caracalPublishV2, caracalPublishTeamV1, caracalPublishTeamV2,
            caracalPublishMarket, caracalPublishTracktrixRecords]);
    } catch (_) { }
}

var caracalPublisherLifecycle = typeof alLifecycleState === "function" ? alLifecycleState() : null;
if (!CARACAL_PUBLISHER_RUNTIME || CARACAL_PUBLISHER_RUNTIME.version < 2 ||
    CARACAL_PUBLISHER_RUNTIME.lifecycle !== caracalPublisherLifecycle ||
    caracalPublisherLifecycle && caracalPublisherLifecycle.stopped) {
    if (CARACAL_PUBLISHER_RUNTIME && CARACAL_PUBLISHER_RUNTIME.timer &&
        !CARACAL_PUBLISHER_RUNTIME.lifecycle) {
        try { clearInterval(CARACAL_PUBLISHER_RUNTIME.timer); } catch (_) { }
    }
    CARACAL_PUBLISHER_RUNTIME = { version: 2, installedAt: caracalTimestamp(),
        intervalMs: CARACAL_PUBLISH_INTERVAL_MS, lifecycle: caracalPublisherLifecycle };
    caracalRequestTracktrixAtStartup();
    caracalPublishAll();
    if (typeof alTrackInterval === "function") CARACAL_PUBLISHER_RUNTIME.timer = alTrackInterval(caracalPublishAll, CARACAL_PUBLISH_INTERVAL_MS);
    else if (typeof setInterval === "function") CARACAL_PUBLISHER_RUNTIME.timer = setInterval(caracalPublishAll, CARACAL_PUBLISH_INTERVAL_MS);
}
