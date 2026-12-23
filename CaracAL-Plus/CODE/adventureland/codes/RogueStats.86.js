var ROGUE_STATS_KEY = rogueStorageKey(character.name, "stats");

var ROGUE_STATS_BUCKET_MS = 60000;

var ROGUE_STATS_KEEP_MS = 3 * 60 * 60 * 1000;

var ROGUE_STATS_SAVE_EVERY_MS = 20000;

function rogueStatsFresh() {
    return {
        version: 1,
        serverKey: null,
        arrivedAt: 0,
        buckets: {},
        baselineKph: 0,
        servers: {},
        hops: [],
        lastHopAt: 0,
        startJoinDone: false,
        rareSeenCount: 0,
        rare: [],
        lootNames: {},
        totalKills: 0,
        totalActiveMs: 0,
        firstRunAt: now()
    };
}

function rogueStatsLoad() {
    var fresh = rogueStatsFresh();
    var saved = get(ROGUE_STATS_KEY);
    if (!saved || typeof saved !== "object" || saved.version !== 1) return fresh;
    Object.keys(fresh).forEach(function (key) {
        var want = fresh[key], have = saved[key];
        var wantObject = want !== null && typeof want === "object";
        var bad = have === undefined ||
            (wantObject && (have === null || typeof have !== "object" || Array.isArray(have) !== Array.isArray(want))) ||
            (!wantObject && want !== null && typeof have !== typeof want);
        if (bad) saved[key] = want;
    });
    return saved;
}

var rogueStats = rogueStatsLoad();

var rogueStatsDirty = false;

var rogueStatsSavedAt = 0;

var rogueSessionStartedAt = now();

var rogueSessionKills = 0;

var rogueKillSeen = { credit: 0, hit: 0 };

var rogueTargetTypes = {};

function rogueStatsFlush(force) {
    if (!force && (!rogueStatsDirty || now() - rogueStatsSavedAt < ROGUE_STATS_SAVE_EVERY_MS)) return;
    rogueStatsDirty = false;
    rogueStatsSavedAt = now();
    set(ROGUE_STATS_KEY, rogueStats);
}

function rogueStatsPrune() {
    var oldest = Math.floor((now() - ROGUE_STATS_KEEP_MS) / ROGUE_STATS_BUCKET_MS);
    Object.keys(rogueStats.buckets).forEach(function (index) {
        if (Number(index) < oldest) delete rogueStats.buckets[index];
    });
}

function rogueBucket() {
    var index = Math.floor(now() / ROGUE_STATS_BUCKET_MS);
    var bucket = rogueStats.buckets[index];
    if (!bucket) {
        bucket = rogueStats.buckets[index] = { k: 0, a: 0, o: 0 };
        rogueStatsPrune();
    }
    return bucket;
}

/** Called once at start. A different server than the last run = a new run: the window starts empty and the stay timer starts now. */
function rogueStatsEnterServer() {
    var key = rogueServerKey(server.region, server.id);
    if (rogueStats.serverKey !== key) {
        rogueStats.serverKey = key;
        rogueStats.arrivedAt = now();
        rogueStats.buckets = {};
        rogueStats.startJoinDone = false;
        rogueStatsDirty = true;
    }
    rogueStatsFlush(true);
}

function rogueRecordKill() {
    rogueBucket().k++;
    rogueStats.totalKills++;
    rogueSessionKills++;
    rogueStatsDirty = true;
}

function rogueRecordActive(dtMs, occupied) {
    dtMs = Math.max(0, Math.min(2000, dtMs));
    var bucket = rogueBucket();
    bucket.a += dtMs;
    if (occupied) bucket.o += dtMs;
    rogueStats.totalActiveMs += dtMs;
    rogueStatsDirty = true;
}

/** Sum of the buckets inside the last windowMs. */
function rogueWindow(windowMs) {
    var from = Math.floor((now() - windowMs) / ROGUE_STATS_BUCKET_MS);
    var kills = 0, active = 0, occupied = 0;
    Object.keys(rogueStats.buckets).forEach(function (index) {
        if (Number(index) < from) return;
        var bucket = rogueStats.buckets[index];
        kills += bucket.k;
        active += bucket.a;
        occupied += bucket.o;
    });
    return {
        kills: kills,
        activeMs: active,
        occupiedMs: occupied,
        kph: active > 0 ? kills / (active / 3600000) : 0,
        occupiedShare: active > 0 ? occupied / active : 0
    };
}

function rogueSessionKph() {
    var w = rogueWindow(ROGUE_STATS_KEEP_MS);
    return w.kph;
}

/** Called about once a minute: an uncrowded, long enough sample raises (or slowly decays) the baseline. */
function rogueStatsUpdateBaseline() {
    var cfg = ROGUE_CONFIG.server;
    var w = rogueWindow(cfg.sampleWindowMs);
    if (w.activeMs < cfg.baselineMinActiveMs || w.occupiedShare > cfg.baselineMaxOccupiedShare) return;
    rogueStats.baselineKph = Math.max(w.kph, rogueStats.baselineKph * 0.9985);
    rogueStatsDirty = true;
}

function rogueThresholdKph() {
    var cfg = ROGUE_CONFIG.server;
    var fixed = rogueNumber(cfg.minKillsPerHour, 0);
    if (fixed > 0) return fixed;
    if (rogueStats.baselineKph > 0) return Math.max(cfg.autoFloorKillsPerHour, rogueStats.baselineKph * cfg.autoThresholdFraction);
    return cfg.fallbackKillsPerHour;
}

function rogueRememberServer(key, info) {
    rogueStats.servers[key] = info;
    var keys = Object.keys(rogueStats.servers);
    if (keys.length > 60) {
        keys.sort(function (a, b) { return (rogueStats.servers[a].leftAt || 0) - (rogueStats.servers[b].leftAt || 0); });
        for (var i = 0; i < keys.length - 60; i++) delete rogueStats.servers[keys[i]];
    }
    rogueStatsDirty = true;
}

function rogueRecordHop(from, to, reason, kph) {
    rogueStats.hops.push({ at: now(), from: from, to: to, reason: reason, kph: Math.round(kph || 0) });
    if (rogueStats.hops.length > 40) rogueStats.hops.splice(0, rogueStats.hops.length - 40);
    rogueStats.lastHopAt = now();
    rogueStatsDirty = true;
}

/** the rare drop */
function rogueRareCount() {
    var total = 0;
    (character.items || []).forEach(function (item) {
        if (item && rogueIsRareItemName(item.name)) total += item.q || 1;
    });
    return total;
}

/** Compares the inventory with what was seen before; a higher count is a new drop. Returns the number of new items. */
function rogueCheckRareDrops() {
    var count = rogueRareCount();
    var found = 0;
    if (count > rogueStats.rareSeenCount) {
        found = count - rogueStats.rareSeenCount;
        for (var i = 0; i < found; i++) {
            rogueStats.rare.push({ at: now(), name: ROGUE_CONFIG.target.rareItems[0], server: rogueServerKey(server.region, server.id) });
        }
        if (rogueStats.rare.length > 50) rogueStats.rare.splice(0, rogueStats.rare.length - 50);
        rogueStats.rareSeenCount = count;
        rogueStatsFlush(true);
        var message = "*** RARE DROP: " + found + " x " + ROGUE_CONFIG.target.rareItems.join(" / ") + " found on " +
            rogueServerKey(server.region, server.id) + " after " + rogueStats.totalKills.toLocaleString() + " kills! ***";
        game_log(message, "#FFD700");
        try { set_message("RARE DROP!", "#FFD700"); } catch (_) { }
    } else if (count < rogueStats.rareSeenCount) {
        rogueStats.rareSeenCount = count;
        rogueStatsDirty = true;
    }
    return found;
}

/**
 * kill listeners
 * "kill_credit" is the server's own kill message (the Trio counts with it too). "target_hit" with kill:true is the documented event and is the fallback
 * until the first kill_credit arrives; once kill_credit has been seen only it counts, so nothing is counted twice.
 */
function rogueOnKillCredit(data) {
    try {
        if (!data || data.mtype !== ROGUE_CONFIG.target.monster) return;
        rogueKillSeen.credit++;
        rogueRecordKill();
    } catch (_) { }
}

function rogueOnTargetHit(data) {
    try {
        if (!data || !data.kill || rogueKillSeen.credit > 0) return;
        if (rogueTargetTypes[data.target] !== ROGUE_CONFIG.target.monster) return;
        rogueKillSeen.hit++;
        rogueRecordKill();
    } catch (_) { }
}

function rogueOnLoot(data) {
    try {
        (data && data.items || []).forEach(function (item) {
            if (item && item.name && item.looter === character.name && !rogueIsRareItemName(item.name)) {
                if (!rogueStats.lootNames[item.name]) { rogueStats.lootNames[item.name] = true; rogueStatsDirty = true; }
            }
        });
    } catch (_) { }
}

function rogueNoteTarget(monster) {
    if (!monster || !monster.id) return;
    rogueTargetTypes[monster.id] = monster.mtype;
    var ids = Object.keys(rogueTargetTypes);
    if (ids.length > 200) ids.slice(0, ids.length - 100).forEach(function (id) { delete rogueTargetTypes[id]; });
}

function rogueOn(event, handler) {
    var id = character.on(event, handler);
    alRegisterCleanup(function () {
        try {
            character.listeners = (character.listeners || []).filter(function (listener) {
                return !(id && listener.id === id) && !(listener.event === event && listener.f === handler);
            });
        } catch (_) { }
    });
}

function rogueSocketOn(event, handler) {
    var socket = typeof parent !== "undefined" && parent && parent.socket;
    if (!socket || typeof socket.on !== "function") return;
    socket.on(event, handler);
    alRegisterCleanup(function () { try { socket.off(event, handler); } catch (_) { } });
}

function rogueStatsStart() {
    rogueStatsEnterServer();
    rogueOn("target_hit", rogueOnTargetHit);
    rogueOn("loot", rogueOnLoot);
    rogueSocketOn("kill_credit", rogueOnKillCredit);
    alRegisterCleanup(function () { rogueStatsFlush(true); });
}

var rogueHopping = false;

var rogueServerCheckAt = 0;

var rogueServerWhy = "starting";

var rogueServerBlockedUntil = 0;

var rogueChestSeenSince = 0;

function rogueOnPvpServer() {
    return !!server.pvp || String(server.id).toUpperCase() === "PVP";
}

function rogueServerList() {
    var list = [];
    try {
        var live = typeof get_servers === "function" ? (get_servers() || []) : [];
        live.forEach(function (entry) {
            if (!entry || !entry.region || !entry.name) return;
            list.push({
                region: entry.region,
                id: entry.name,
                players: typeof entry.players === "number" ? entry.players : null,
                pvp: !!entry.pvp || String(entry.name).toUpperCase() === "PVP"
            });
        });
    } catch (_) { }
    return list;
}

/** The server one of the Trio is on (fresh state only), or null. Read from the state the Trio publishes for the Merchant. */
function rogueTrioServer() {
    var t = now();
    for (var i = 0; i < ROGUE_CONFIG.trioNames.length; i++) {
        var state = get(rogueRequestKey(ROGUE_CONFIG.trioNames[i]));
        if (state && state.serverRegion && state.serverId && state.updatedAt && t - state.updatedAt < 60000) {
            return { region: state.serverRegion, id: state.serverId, name: state.name };
        }
    }
    return null;
}

function rogueOnTrioServer() {
    var trio = rogueTrioServer();
    return !!trio && trio.region === server.region && trio.id === server.id;
}

/** Fewest players wins; another region, a server visited recently and a server that was crowded last time count against it. */
function rogueChooseServer() {
    var cfg = ROGUE_CONFIG.server;
    var here = rogueServerKey(server.region, server.id);
    var trio = rogueTrioServer();
    var t = now();
    var candidates = [];
    rogueServerList().forEach(function (entry) {
        var key = rogueServerKey(entry.region, entry.id);
        if (key === here) return;
        if (cfg.avoidPvp && entry.pvp) return;
        if (String(entry.id).toUpperCase() === "TEST") return;
        var memory = rogueStats.servers[key];
        var score = entry.players === null ? 30 : entry.players;
        if (entry.region !== server.region) score += cfg.otherRegionPenaltyPlayers;
        if (trio && trio.region === entry.region && trio.id === entry.id) score -= cfg.trioServerBonusPlayers;
        var bad = !!(memory && memory.bad && t - memory.leftAt < cfg.badServerMemoryMs);
        if (memory && t - memory.leftAt < cfg.hopCooldownMs * 3) score += 40;
        if (bad) score += 1000;
        candidates.push({ entry: entry, key: key, score: score, bad: bad, tie: Math.random() });
    });
    candidates.sort(function (a, b) { return a.score - b.score || a.tie - b.tie; });
    var best = candidates[0];
    return best && !best.bad ? best : null;
}

/** True while the Merchant is on its way to this server, or is serving us right now: hopping away then would waste its trip. */
function rogueMerchantHoldsHop() {
    var t = now();
    var record = get(rogueTripKey());
    var trip = record && record.trip;
    if (trip && trip.rogue === character.name && trip.target && trip.target.region === server.region && trip.target.id === server.id &&
        (trip.phase === "preparing" || trip.phase === "travelling" || trip.phase === "servicing") && t - (trip.startedAt || 0) < ROGUE_CONFIG.server.deferForMerchantMs) return true;
    var state = get(rogueMerchantCourierKey());
    return !!(state && state.currentMember === character.name && state.updatedAt && t - state.updatedAt < 15000 &&
        ["rendezvous", "delivering", "servicing"].indexOf(state.phase) !== -1 &&
        state.serverRegion === server.region && state.serverId === server.id);
}

/** The decision itself, without side effects: { hop, reason, why }. */
function rogueHopDecision() {
    var cfg = ROGUE_CONFIG.server;
    if (!cfg.enabled) return { hop: false, why: "server hopping is off" };
    if (cfg.avoidPvp && rogueOnPvpServer()) return { hop: true, reason: "pvp", why: "this is a PVP server" };
    var t = now();
    if (t - rogueStats.arrivedAt < cfg.minStayMs) return { hop: false, why: "settling in, " + rogueFormatDuration(cfg.minStayMs - (t - rogueStats.arrivedAt)) + " left" };
    if (t - rogueStats.lastHopAt < cfg.hopCooldownMs) return { hop: false, why: "hop cooldown" };
    var w = rogueWindow(cfg.sampleWindowMs);
    if (w.activeMs < cfg.minSampleActiveMs) return { hop: false, why: "collecting a sample (" + rogueFormatDuration(w.activeMs) + " of " + rogueFormatDuration(cfg.minSampleActiveMs) + ")" };
    var threshold = rogueThresholdKph();
    if (w.kph >= threshold) return { hop: false, why: "kills/h " + Math.round(w.kph) + " is fine (limit " + Math.round(threshold) + ")" };
    var occupiedNow = rogueCampOthers().length >= ROGUE_CONFIG.camp.minOtherPlayers;
    if (!occupiedNow && w.occupiedShare < cfg.occupiedShareToHop) {
        return { hop: false, why: "kills/h " + Math.round(w.kph) + " is low but the camp is free, staying" };
    }
    return { hop: true, reason: "crowded", why: "kills/h " + Math.round(w.kph) + " < " + Math.round(threshold) + " and the camp is occupied" };
}

function rogueHopTo(candidate, reason, why) {
    if (rogueHopping || !candidate) return false;
    var cfg = ROGUE_CONFIG.server;
    var w = rogueWindow(cfg.sampleWindowMs);
    var here = rogueServerKey(server.region, server.id);
    rogueRememberServer(here, {
        leftAt: now(), kph: Math.round(w.kph), occupiedShare: Math.round(w.occupiedShare * 100) / 100,
        bad: reason === "crowded" || reason === "pvp", players: null
    });
    rogueRecordHop(here, candidate.key, reason, w.kph);
    rogueStatsFlush(true);
    rogueHopping = true;
    rogueServerWhy = "hopping to " + candidate.key;
    game_log("Rogue: leaving " + here + " for " + candidate.key + " (" + (why || reason) + ").", "orange");
    try { if (typeof smart !== "undefined" && smart.moving) stop("smart"); } catch (_) { }
    change_server(candidate.entry.region, candidate.entry.id);
    return true;
}

function rogueMaybeJoinTrioServerAtStart() {
    var cfg = ROGUE_CONFIG.server;
    if (!cfg.joinTrioServerAtStart || rogueStats.startJoinDone) return false;
    var trio = rogueTrioServer();
    if (!trio) return false;
    rogueStats.startJoinDone = true;
    rogueStatsFlush(true);
    if (trio.region !== server.region || trio.id === server.id) return false;
    var key = rogueServerKey(trio.region, trio.id);
    var entry = rogueServerList().filter(function (candidate) { return candidate.region === trio.region && candidate.id === trio.id; })[0];
    if (!entry) return false;
    return rogueHopTo({ entry: entry, key: key }, "join-trio", "joining the Trio's server at start");
}

/**
 * Why the Rogue must not change server right now, or null. A full inventory means loot and chests are still on the ground and they would be lost
 * with the server; chests on the ground with space left hold a hop for ROGUE_CONFIG.server.holdForLootMs while they are opened. Not used for a PVP escape.
 */
function rogueHopBlockReason() {
    if (rogueInventoryBlocked()) return "inventory full: staying so the loot on the ground is not lost";
    var chests = rogueChestsOnGround();
    if (!chests) { rogueChestSeenSince = 0; return null; }
    if (!rogueChestSeenSince) rogueChestSeenSince = now();
    if (now() - rogueChestSeenSince < ROGUE_CONFIG.server.holdForLootMs) return "opening " + chests + " chest" + (chests === 1 ? "" : "s") + " before leaving";
    return null;
}

/** Called from the loops. Returns true while a hop is under way (the caller stops farming). */
function rogueHandleServer() {
    if (rogueHopping) return true;
    var t = now();
    if (t - rogueServerCheckAt < ROGUE_CONFIG.server.checkEveryMs) return false;
    rogueServerCheckAt = t;
    var pvpEscape = ROGUE_CONFIG.server.avoidPvp && rogueOnPvpServer();
    var blocked = pvpEscape ? null : rogueHopBlockReason();
    if (!blocked && rogueMaybeJoinTrioServerAtStart()) return true;
    var decision = rogueHopDecision();
    rogueServerWhy = decision.why;
    if (!decision.hop) return false;
    if (blocked) { rogueServerWhy = blocked + " (would hop: " + decision.why + ")"; return false; }
    if (decision.reason !== "pvp" && rogueMerchantHoldsHop()) { rogueServerWhy = "waiting for the Merchant before hopping"; return false; }
    if (t < rogueServerBlockedUntil) return false;
    var target = rogueChooseServer();
    if (!target) {
        rogueServerBlockedUntil = t + 5 * 60 * 1000;
        rogueServerWhy = decision.why + " (no better server known)";
        return false;
    }
    return rogueHopTo(target, decision.reason, decision.why);
}
