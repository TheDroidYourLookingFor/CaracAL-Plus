var TRIO_TRACKTRIX_REFRESH_MS = 15000;
var TRIO_TRACKTRIX_FRESH_MS = 45000;
var TRIO_TRACKTRIX_RESPONSE_MS = 7000;
var TRIO_TRACKTRIX_MAX_CC = 100;
var TRIO_TRACKTRIX_TIERS = [1000, 10000, 100000, 1000000, 10000000];
var trioTracktrixRuntime = { startedAt: now(), dueAt: null, pendingUntil: 0, lastRequestAt: null,
    stopped: false, progress: { target: null, score: null, tier: null, remaining: null,
        ready: false, reason: "Waiting for fresh Tracktrix scores", complete: false } };

function trioTracktrixKey(name) {
    return alStorageKey(name, "Trio", "tracktrixProgress");
}

function trioTracktrixEnabled() {
    if (character.name === CONFIG.leader) return monsterMode === "auto" && autoTargetGoal === "tracktrix";
    try {
        var leader = get(WARRIOR_STATE_KEY);
        if (leader && leader.monsterMode === "auto" && leader.autoTargetGoal === "tracktrix" &&
            typeof leader.updatedAt === "number" && leader.updatedAt <= now() && now() - leader.updatedAt <= TRIO_TRACKTRIX_FRESH_MS) return true;
    } catch (_) { }
    try { return get(MONSTER_MODE_KEY) === "auto" && get(AUTO_TARGET_GOAL_KEY) === "tracktrix"; } catch (_) { return false; }
}

function trioTracktrixNumber(value, negative) {
    return typeof value === "number" && Number.isFinite(value) && (negative || value >= 0);
}

function trioTracktrixReceive(data) {
    if (trioTracktrixRuntime.stopped || !parent || !parent.socket || parent.socket.connected !== true ||
        !trioTracktrixEnabled() || !data || typeof data !== "object" ||
        !data.monsters || typeof data.monsters !== "object" || Array.isArray(data.monsters) ||
        !data.monsters_diff || typeof data.monsters_diff !== "object" || Array.isArray(data.monsters_diff) ||
        !data.max || !data.max.monsters || typeof data.max.monsters !== "object" || Array.isArray(data.max.monsters)) return false;
    var scores = {};
    Object.keys(G.monsters || {}).forEach(function (type) {
        var raw = Object.prototype.hasOwnProperty.call(data.monsters, type) ? data.monsters[type] : 0;
        var diff = Object.prototype.hasOwnProperty.call(data.monsters_diff, type) ? data.monsters_diff[type] : 0;
        var entry = Object.prototype.hasOwnProperty.call(data.max.monsters, type) ? data.max.monsters[type] : null;
        if (!trioTracktrixNumber(raw, false) || !trioTracktrixNumber(diff, true)) return;
        if (entry !== null && (!Array.isArray(entry) || !trioTracktrixNumber(entry[0], false))) return;
        if (!Number.isFinite(raw + diff)) return;
        scores[type] = Math.max(0, raw + diff, entry ? entry[0] : 0);
    });
    var snapshot = { version: 1, source: character.name, observedAt: now(),
        serverRegion: server.region, serverId: server.id, scores: scores };
    trioTracktrixRuntime.pendingUntil = 0;
    return alStorageWrite(trioTracktrixKey(character.name), snapshot);
}

function trioTracktrixTick() {
    var runtime = trioTracktrixRuntime;
    if (runtime.stopped) return false;
    if (!trioTracktrixEnabled()) { runtime.dueAt = null; runtime.pendingUntil = 0; return false; }
    var timestamp = now();
    if (runtime.dueAt === null) runtime.dueAt = timestamp + Math.max(0, TEAM.indexOf(character.name)) * 1000;
    if (timestamp < runtime.dueAt || timestamp < runtime.pendingUntil ||
        runtime.lastRequestAt !== null && timestamp - runtime.lastRequestAt < TRIO_TRACKTRIX_REFRESH_MS) return false;
    var socket = parent && parent.socket;
    if (!socket || socket.connected !== true || typeof socket.emit !== "function" || character.rip ||
        !Array.isArray(character.items) || !character.items.some(function (item) {
            return item && (item.name === "tracker" || item.name === "supercomputer");
        }) || !Number.isFinite(Number(character.cc || 0)) || Number(character.cc || 0) > TRIO_TRACKTRIX_MAX_CC) return false;
    runtime.lastRequestAt = timestamp;
    runtime.dueAt = timestamp + TRIO_TRACKTRIX_REFRESH_MS;
    runtime.pendingUntil = timestamp + TRIO_TRACKTRIX_RESPONSE_MS;
    try { socket.emit("tracker"); return true; }
    catch (_) { runtime.pendingUntil = 0; return false; }
}

function trioTracktrixProgress() {
    var result = {};
    Object.keys(trioTracktrixRuntime.progress).forEach(function (key) { result[key] = trioTracktrixRuntime.progress[key]; });
    return result;
}

function trioTracktrixHold(reason, complete) {
    trioTracktrixRuntime.progress = { target: null, score: null, tier: null, remaining: null,
        ready: false, reason: reason, complete: !!complete };
    return null;
}

function trioTracktrixSnapshot(name, timestamp) {
    var snapshot;
    try { snapshot = alStorageRead(trioTracktrixKey(name), null); } catch (_) { return null; }
    if (!snapshot || snapshot.version !== 1 || snapshot.source !== name ||
        !trioTracktrixNumber(snapshot.observedAt, false) || snapshot.observedAt > timestamp ||
        timestamp - snapshot.observedAt > TRIO_TRACKTRIX_FRESH_MS ||
        name === character.name && snapshot.observedAt < trioTracktrixRuntime.startedAt ||
        snapshot.serverRegion !== server.region || snapshot.serverId !== server.id ||
        !snapshot.scores || typeof snapshot.scores !== "object" || Array.isArray(snapshot.scores)) return null;
    return snapshot;
}

/** One monster's milestones for one stat. Milestones below the usual first tier count too. */
function trioTracktrixAwards(definition, stat) {
    return (Array.isArray(definition.achievements) ? definition.achievements : []).filter(function (award) {
        return Array.isArray(award) && award[1] === "stat" && typeof award[2] === "string" && (stat ? award[2] === stat : award[0] >= TRIO_TRACKTRIX_TIERS[0]) &&
            trioTracktrixNumber(award[0], false) && award[0] <= TRIO_TRACKTRIX_TIERS[TRIO_TRACKTRIX_TIERS.length - 1] &&
            trioTracktrixNumber(award[3], false) && award[3] > 0;
    }).sort(function (a, b) { return a[0] - b[0]; });
}

/** Without a chosen stat every monster goes to the next tier together. With one, the milestone that gives most of it for the time comes first. */
function trioTracktrixChoice(states) {
    if (trioTracktrixRuntime.stopped || !trioTracktrixEnabled()) return trioTracktrixHold("Tracktrix hunt is not active");
    if (!parent || !parent.socket || parent.socket.connected !== true) return trioTracktrixHold("Waiting for the Warrior connection");
    var names = [];
    (states || []).forEach(function (state) {
        if (state && TEAM.indexOf(state.name) !== -1 && names.indexOf(state.name) === -1 && !state.rip &&
            state.connected !== false && state.serverConnected !== false) names.push(state.name);
    });
    if (names.indexOf(CONFIG.leader) === -1 || names.length < trioQuorum("requiredReadyMembers"))
        return trioTracktrixHold("Waiting for the ready Trio before choosing an achievement target");
    var snapshots = [], timestamp = now();
    for (var index = 0; index < names.length; index++) {
        var snapshot = trioTracktrixSnapshot(names[index], timestamp);
        if (!snapshot) return trioTracktrixHold("Waiting for fresh Tracktrix scores from " + names[index]);
        snapshots.push(snapshot);
    }
    var candidates = [], safeCount = 0, unknown = false, wanted = CONFIG.tracktrixStat && CONFIG.tracktrixStat !== "any" ? CONFIG.tracktrixStat : null, byStat = [];
    Object.keys(G.monsters || {}).sort().forEach(function (type) {
        if ((CONFIG.neverAttackMonsterTypes || []).indexOf(type) !== -1) return;
        var definition = G.monsters[type];
        var awards = trioTracktrixAwards(definition, null), statAwards = wanted ? trioTracktrixAwards(definition, wanted) : [];
        if (!awards.length && !statAwards.length || !safeTrainingChoice(type, states)) return;
        safeCount++;
        var score = 0;
        for (var i = 0; i < snapshots.length; i++) {
            var value = snapshots[i].scores[type];
            if (!Object.prototype.hasOwnProperty.call(snapshots[i].scores, type) || !trioTracktrixNumber(value, false)) { unknown = true; return; }
            score = Math.max(score, value);
        }
        var seconds = typeof estimatedKillSeconds === "function" ? estimatedKillSeconds(definition, states) : null;
        [[awards, candidates], [statAwards, byStat]].forEach(function (pair) {
            var next = pair[0].find(function (award) { return award[0] > score; });
            if (next) pair[1].push({ type: type, score: score, tier: next[0], remaining: next[0] - score, amount: next[3],
                seconds: trioTracktrixNumber(seconds, false) && seconds > 0 ? seconds : Math.max(1, Number(definition.hp) || 1) });
        });
    });
    if (unknown) return trioTracktrixHold("Waiting for complete authoritative monster scores");
    if (byStat.length) {
        byStat.sort(function (a, b) { return a.remaining * a.seconds / a.amount - b.remaining * b.seconds / b.amount || a.type.localeCompare(b.type); });
        trioTracktrixRuntime.progress = { target: byStat[0].type, score: byStat[0].score, tier: byStat[0].tier,
            remaining: byStat[0].remaining, ready: true, reason: "Next milestone for " + wanted, complete: false };
        return byStat[0].type;
    }
    if (!candidates.length) return trioTracktrixHold(safeCount ? "All safe Tracktrix stat milestones through 10M are complete" :
        "No safe monsters with Tracktrix stat milestones are available", safeCount > 0);
    candidates.sort(function (a, b) { return a.tier - b.tier || a.seconds - b.seconds || a.type.localeCompare(b.type); });
    var lowestTier = candidates[0].tier;
    var sticky = typeof selectedMonster !== "undefined" ? selectedMonster : null;
    var choice = candidates.find(function (entry) { return entry.type === sticky && entry.tier === lowestTier; }) || candidates[0];
    trioTracktrixRuntime.progress = { target: choice.type, score: choice.score, tier: choice.tier,
        remaining: choice.remaining, ready: true, reason: "Next Tracktrix stat milestone", complete: false };
    return choice.type;
}

(function installTracktrixBackgroundDisplay() {
    var root = parent;
    if (!root || typeof root.render_tracker !== "function") return;
    var original = root.render_tracker, runtime = trioTracktrixRuntime;
    var render = function () {
        if (!runtime.stopped && runtime.pendingUntil > now() && trioTracktrixEnabled()) return;
        return original.apply(this, arguments);
    };
    root.render_tracker = render;
    if (typeof alRegisterCleanup === "function") alRegisterCleanup(function () {
        if (root.render_tracker === render) root.render_tracker = original;
    });
})();

trioSocketOn("tracker", trioTracktrixReceive);
trioInterval(trioTracktrixTick, 1000);
if (typeof alRegisterCleanup === "function") (function () {
    var runtime = trioTracktrixRuntime, socket = parent && parent.socket, listener = trioTracktrixReceive;
    alRegisterCleanup(function () {
        runtime.stopped = true;
        if (socket && typeof socket.off === "function") socket.off("tracker", listener);
        else if (socket && typeof socket.removeListener === "function") socket.removeListener("tracker", listener);
    });
})();
trioTracktrixTick();
