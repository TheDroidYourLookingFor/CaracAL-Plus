var MERCHANT_TRIO_STATS_MAX_AGE_MS = 90000;

var merchantTrioMetricsPanel = null;

var merchantTrioMetricsPanelInterval = null;

function merchantTrioStatsSnapshots() {
    var snapshots = {};
    merchantTrioActiveTeam().forEach(function (name) {
        var data = null;
        try { data = alStorageRead(merchantTrioMetricsDataKey(name), null); } catch (_) { }
        if (data && typeof data === "object" && typeof data.updatedAt === "number") snapshots[name] = data;
    });
    return snapshots;
}

function merchantTrioStatsFresh(data) {
    return !!(data && typeof data.updatedAt === "number" &&
        Number.isFinite(data.updatedAt) && data.updatedAt > 0 && data.updatedAt <= now() &&
        now() - data.updatedAt <= MERCHANT_TRIO_STATS_MAX_AGE_MS);
}

function merchantTrioStatsCounter(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function merchantTrioStatsWindows(members, currentTime) {
    var keys = { gold: "lootGold", xp: "xpGained" };
    var unavailable = function (reason) {
        var window = { available: false, partial: true, reason: reason, startedAt: null, clock: null,
            elapsedMs: null, total: null, history: [], memberEpochs: {}, coverage: [], resets: [] };
        return { gold: window, xp: window };
    };
    if (!members.length) return unavailable("No members");
    if (members.length > 32) return unavailable("Too many members");
    var tracks = [], start = 0, end = currentTime, partial = false, epochs = {}, resets = [];
    var valid = function (value) { return typeof value === "number" && Number.isFinite(value) && value >= 0; };
    for (var m = 0; m < members.length; m++) {
        var member = members[m], data = member.data;
        if (!data || !valid(data.updatedAt) || data.updatedAt <= 0 || data.updatedAt > currentTime ||
            !valid(data.startedAt) || data.startedAt <= 0 || data.startedAt > data.updatedAt) return unavailable("Waiting for a valid update from every member");
        epochs[member.name] = data.startedAt;
        if (currentTime - data.updatedAt > MERCHANT_TRIO_STATS_MAX_AGE_MS) partial = true;
        end = Math.min(end, data.updatedAt);
        for (var key in keys) {
            var raw = data.history && data.history[key];
            if (!Array.isArray(raw) || !raw.length || !valid(data[keys[key]])) return unavailable("Missing member counter history");
            var points = [], byTime = {};
            if (raw.length > 1000) partial = true;
            raw.slice(-1000).forEach(function (point) {
                if (!Array.isArray(point) || !valid(point[0]) || !valid(point[1])) { partial = true; return; }
                if (point[0] < data.startedAt) return;
                if (point[0] > data.updatedAt) { partial = true; return; }
                byTime[point[0]] = point[1];
            });
            Object.keys(byTime).map(Number).sort(function (a, b) { return a - b; }).forEach(function (at) { points.push([at, byTime[at]]); });
            if (!points.length) return unavailable("Waiting for samples from the current tracking period");
            if (points[points.length - 1][0] === data.updatedAt) points[points.length - 1][1] = data[keys[key]];
            else points.push([data.updatedAt, data[keys[key]]]);
            if (points.length > 1000) { points = points.slice(-1000); partial = true; }
            var earned = 0, previous = points[0][1];
            points = points.map(function (point, index) {
                if (point[1] >= previous) earned += point[1] - previous;
                else { partial = true; resets.push({ name: member.name, key: key, at: point[0] }); }
                previous = point[1];
                return [point[0], earned];
            });
            start = Math.max(start, points[0][0]);
            tracks.push({ name: member.name, key: key, points: points });
        }
    }
    if (start > end) return unavailable("Member observation windows do not overlap");
    function at(track, time) {
        var value = 0;
        track.points.forEach(function (point) { if (point[0] <= time) value = point[1]; });
        return value;
    }
    var result = {};
    Object.keys(keys).forEach(function (key) {
        var selected = tracks.filter(function (track) { return track.key === key; });
        var times = [start, end];
        selected.forEach(function (track) { track.points.forEach(function (point) { if (point[0] >= start && point[0] <= end) times.push(point[0]); }); });
        times = Array.from(new Set(times)).sort(function (a, b) { return a - b; });
        var baselines = selected.map(function (track) { return at(track, start); });
        var history = times.map(function (time) { return [time, selected.reduce(function (sum, track, index) { return sum + Math.max(0, at(track, time) - baselines[index]); }, 0)]; });
        result[key] = { available: true, partial: partial, reason: partial ? "Incomplete observed counters" : null,
            startedAt: start, clock: end, elapsedMs: end - start, total: history[history.length - 1][1], history: history,
            memberEpochs: epochs, coverage: selected.map(function (track) { return track.name; }), resets: resets.filter(function (reset) { return reset.key === key; }) };
    });
    return result;
}

function merchantTrioStatsSeries(members, key) {
    var windows = merchantTrioStatsWindows(members, now());
    return windows[key] ? windows[key].history : [];
}

function merchantTrioStatsRates(cumulative, windowMs) {
    var rates = [];
    var first = 0;
    for (var i = 1; i < cumulative.length; i++) {
        while (first < i - 1 && cumulative[i][0] - cumulative[first + 1][0] >= windowMs) first++;
        var span = cumulative[i][0] - cumulative[first][0];
        if (span <= 0) continue;
        rates.push([cumulative[i][0], Math.max(0, (cumulative[i][1] - cumulative[first][1]) / span * 3600000)]);
    }
    return rates;
}

function merchantTrioStatsSparkline(points, color) {
    var width = 270, height = 46;
    if (!points || points.length < 2) {
        return "<div style='color:#555a70;font-size:10px;padding:16px 0;text-align:center'>collecting samples...</div>";
    }
    var max = 0;
    points.forEach(function (point) { max = Math.max(max, point[1]); });
    if (!(max > 0)) max = 1;
    var t0 = points[0][0];
    var span = Math.max(1, points[points.length - 1][0] - t0);
    var coords = points.map(function (point) {
        return (2 + (point[0] - t0) / span * (width - 4)).toFixed(1) + "," +
            (height - 3 - (point[1] / max) * (height - 8)).toFixed(1);
    });
    return "<svg width='" + width + "' height='" + height + "' viewBox='0 0 " + width + " " + height + "' style='display:block'>" +
        "<polygon points='2," + (height - 3) + " " + coords.join(" ") + " " + (width - 2) + "," + (height - 3) +
        "' fill='" + color + "' fill-opacity='0.16'/>" +
        "<polyline points='" + coords.join(" ") + "' fill='none' stroke='" + color + "' stroke-width='1.6'/></svg>";
}

function merchantTrioStatsDuration(ms) {
    var seconds = Math.max(0, Math.round(ms / 1000));
    var hours = Math.floor(seconds / 3600), minutes = Math.floor((seconds % 3600) / 60);
    if (hours >= 48) return Math.floor(hours / 24) + "d " + (hours % 24) + "h";
    if (hours) return hours + "h " + minutes + "m";
    if (minutes) return minutes + "m " + (seconds % 60) + "s";
    return seconds + "s";
}

function merchantTrioStatsSummary() {
    var snapshots = merchantTrioStatsSnapshots();
    var members = merchantTrioActiveTeam().map(function (name) {
        var data = snapshots[name] || null;
        return { name: name, data: data, fresh: merchantTrioStatsFresh(data) };
    });
    var live = members.filter(function (member) { return !!member.data; });
    var summary = { members: members, live: live, hasData: live.length > 0, freshCount: 0 };
    members.forEach(function (member) { if (member.fresh) summary.freshCount++; });
    if (!live.length) return summary;

    var currentTime = now();
    var latestUpdate = 0, startedAt = Infinity;
    live.forEach(function (member) {
        latestUpdate = Math.max(latestUpdate, member.data.updatedAt);
        startedAt = Math.min(startedAt, member.data.startedAt || member.data.updatedAt);
    });
    summary.latestUpdate = latestUpdate; summary.sourceLatestUpdate = latestUpdate;
    summary.ageMs = Math.max(0, currentTime - latestUpdate);
    summary.startedAt = startedAt;
    summary.elapsedMs = Math.max(1000, (summary.freshCount ? currentTime : latestUpdate) - startedAt);

    summary.sourceLootGold = 0; summary.sourceXpGained = 0; summary.kills = 0; summary.killsPerHour = 0; summary.mobCreditRates = {}; summary.itemRatesPerHour = {}; summary.largestGoldDrop = 0;
    summary.mobKills = {}; summary.itemCounts = {}; summary.damage = {}; summary.killCoveragePartial = false;
    live.forEach(function (member) {
        var data = member.data;
        summary.sourceLootGold += merchantTrioStatsCounter(data.lootGold) || 0;
        summary.sourceXpGained += merchantTrioStatsCounter(data.xpGained) || 0;
        var credits = Math.max(0, merchantTrioStatsCounter(data.kills) || 0);
        summary.kills += credits;
        var creditElapsed = Number.isFinite(data.updatedAt) && Number.isFinite(data.startedAt) && data.updatedAt <= currentTime ? data.updatedAt - data.startedAt : 0;
        if (creditElapsed > 0) summary.killsPerHour += credits / creditElapsed * 3600000;
        summary.largestGoldDrop = Math.max(summary.largestGoldDrop, merchantTrioStatsCounter(data.largestGoldDrop) || 0);
        var killKeys = Object.keys(data.mobKills || {});
        if (killKeys.length > 250) summary.killCoveragePartial = true;
        killKeys.slice(0, 250).forEach(function (type) {
            var count = merchantTrioStatsCounter(data.mobKills[type]);
            if (count === null) return;
            summary.mobKills[type] = (summary.mobKills[type] || 0) + count;
            if (creditElapsed > 0) summary.mobCreditRates[type] = (summary.mobCreditRates[type] || 0) + count / creditElapsed * 3600000;
        });
        var itemKeys = Object.keys(data.itemCounts || {});
        if (itemKeys.length > 250) summary.itemCountsClipped = true;
        itemKeys.slice(0, 250).forEach(function (item) {
            var quantity = merchantTrioStatsCounter(data.itemCounts[item]);
            if (quantity === null) return;
            summary.itemCounts[item] = (summary.itemCounts[item] || 0) + quantity;
            if (creditElapsed > 0) summary.itemRatesPerHour[item] = (summary.itemRatesPerHour[item] || 0) + quantity / creditElapsed * 3600000;
        });
        Object.keys(data.damage || {}).forEach(function (id) {
            var entry = data.damage[id] || {};
            var best = summary.damage[id];
            if (!Number.isFinite(data.updatedAt) || data.updatedAt > currentTime) return;
            var score = (merchantTrioStatsCounter(entry.damage) || 0) + (merchantTrioStatsCounter(entry.heal) || 0);
            if (!best || score > best.score) {
                summary.damage[id] = { score: score, entry: entry, updatedAt: data.updatedAt, startedAt: data.startedAt };
            }
        });
    });
    var windows = merchantTrioStatsWindows(members, currentTime);
    summary.counterWindows = windows;
    summary.coverage = windows.gold;
    summary.startedAt = windows.gold.startedAt;
    summary.latestUpdate = windows.gold.clock;
    summary.ageMs = windows.gold.clock === null ? currentTime - summary.sourceLatestUpdate : currentTime - windows.gold.clock;
    summary.elapsedMs = windows.gold.elapsedMs;
    summary.lootGold = windows.gold.total;
    summary.xpGained = windows.xp.total;
    summary.goldPerHour = windows.gold.available && windows.gold.elapsedMs > 0 ? windows.gold.total / windows.gold.elapsedMs * 3600000 : null;
    summary.xpPerHour = windows.xp.available && windows.xp.elapsedMs > 0 ? windows.xp.total / windows.xp.elapsedMs * 3600000 : null;
    var classified = Object.keys(summary.mobKills).reduce(function (sum, type) { return sum + summary.mobKills[type]; }, 0);
    summary.unclassifiedCredits = Math.max(0, summary.kills - classified);
    summary.killCoveragePartial = summary.killCoveragePartial || classified > summary.kills || summary.unclassifiedCredits > 0;
    if (summary.unclassifiedCredits) summary.mobKills["Other credits"] = summary.unclassifiedCredits;
    summary.mobCreditRates["Other credits"] = Math.max(0, summary.killsPerHour - Object.keys(summary.mobCreditRates).reduce(function (sum, type) { return sum + summary.mobCreditRates[type]; }, 0));

    var warrior = members[0] && members[0].data;
    summary.timeToLevelMs = null;
    if (warrior && merchantTrioStatsCounter(warrior.xpGained) > 0 && merchantTrioStatsCounter(warrior.maxXp) > 0 &&
        Number.isFinite(warrior.updatedAt) && warrior.updatedAt <= currentTime && merchantTrioStatsCounter(warrior.startedAt) > 0) {
        var warriorElapsed = Math.max(1000, warrior.updatedAt - warrior.startedAt);
        var xpPerMs = warrior.xpGained / warriorElapsed;
        var missing = Math.max(0, warrior.maxXp - (warrior.xp || 0));
        if (xpPerMs > 0) summary.timeToLevelMs = missing / xpPerMs;
    }
    summary.goldSeries = merchantTrioStatsRates(windows.gold.history, 5 * 60000);
    summary.xpSeries = merchantTrioStatsRates(windows.xp.history, 5 * 60000);
    return summary;
}

function merchantTrioMetricsSnapshot() {
    var trainingStats = {};
    var targetPerformance = {};
    try { trainingStats = get(MERCHANT_TRIO_TRAINING_STATS_KEY) || {}; } catch (_) { }
    try { targetPerformance = get(MERCHANT_TRIO_TARGET_PERFORMANCE_KEY) || {}; } catch (_) { }

    var rows = Object.keys(trainingStats).map(function (type) {
        var entry = trainingStats[type] || {};
        var kills = Math.max(0, Number(entry.kills) || 0);
        var totalMs = Math.max(0, Number(entry.totalMs) || 0);
        var averageMs = Math.max(0, Number(entry.averageMs) || (kills ? totalMs / kills : 0));
        var sample = targetPerformance[type] || {};
        var sampleMinutes = Math.max(0, Number(sample.elapsedMs) || 0) / 60000;
        return {
            type: type,
            name: typeof G !== "undefined" && G.monsters && G.monsters[type] ?
                (G.monsters[type].name || type) : type,
            kills: kills,
            averageSeconds: averageMs / 1000,
            xpPerMinute: sampleMinutes >= 2 ? (Number(sample.xp) || 0) / sampleMinutes : null,
            goldPerMinute: sampleMinutes >= 2 ? (Number(sample.gold) || 0) / sampleMinutes : null
        };
    });
    rows.sort(function (a, b) { return b.kills - a.kills || a.name.localeCompare(b.name); });

    var warriorState = merchantTrioDashboardState(MERCHANT_TEAM[0]) || {};
    var targetType = warriorState.selectedMonster && warriorState.selectedMonster !== "auto" ?
        warriorState.selectedMonster : null;
    var targetName = targetType && typeof G !== "undefined" && G.monsters && G.monsters[targetType] ?
        (G.monsters[targetType].name || targetType) : (targetType || "Auto target");
    return { rows: rows, warriorState: warriorState, targetType: targetType, targetName: targetName,
        stats: merchantTrioStatsSummary() };
}

function merchantTrioMetricsReady() {
    var snapshots = merchantTrioStatsSnapshots();
    return merchantTrioActiveTeam().some(function (name) { return merchantTrioStatsFresh(snapshots[name]); });
}

function merchantTrioWarriorGraphsAvailable() {
    var state = null;
    try { state = alStorageRead(merchantTrioMetricsStateKey(MERCHANT_TEAM[0]), null); } catch (_) { }
    return !!(state && state.ready && typeof state.updatedAt === "number" &&
        now() - state.updatedAt <= MERCHANT_TRIO_DASHBOARD_STATE_MAX_AGE_MS);
}

function merchantTrioMetricsHost() {
    var candidates = [parent];
    try { if (parent.parent && parent.parent !== parent) candidates.push(parent.parent); } catch (_) { }
    for (var i = 0; i < candidates.length; i++) {
        try {
            if (typeof candidates[i].__trioMetricsGraphsToggle === "function" ||
                typeof candidates[i].__trioMetricsGraphsStart === "function") return candidates[i];
        } catch (_) { }
    }
    return null;
}

function merchantTrioGraphsStatus() {
    if (typeof merchantTrioGraphsLoaded === "function" && merchantTrioGraphsLoaded()) {
        return { mode: "local", ready: true,
            title: merchantTrioMetricsReady() ? "Open the Trio metrics graphs" :
                "Open the Trio metrics graphs (no Trio stats have been published yet)" };
    }
    if (merchantTrioMetricsHost()) {
        return { mode: "direct", ready: true, title: "Open the Trio metrics graphs" };
    }
    if (merchantTrioWarriorGraphsAvailable()) {
        return { mode: "request", ready: true, title: "Open the Trio metrics graphs on the Warrior's screen" };
    }
    return { mode: "missing", ready: false,
        title: "The graphs module (MerchantTrioGraphs, slot 30) is not loaded on the Merchant." };
}

function merchantTrioOpenGraphs() {
    var status = merchantTrioGraphsStatus();
    if (status.mode === "local") {
        try {
            var wasOpen = typeof merchantTrioGraphsIsOpen === "function" && merchantTrioGraphsIsOpen();
            merchantTrioGraphsToggle();
            var isOpen = typeof merchantTrioGraphsIsOpen === "function" && merchantTrioGraphsIsOpen();
            if (isOpen) {
                return { ok: true, message: merchantTrioMetricsReady() ? "Trio metrics graphs opened." :
                    "Trio metrics graphs opened. No Trio character has published stats yet, so they fill in once the Trio runs." };
            }
            if (wasOpen) return { ok: true, message: "Trio metrics graphs closed." };
            return { ok: false, message: "The Trio metrics graphs could not be opened on this page." };
        } catch (error) {
            logError("Trio metrics graphs", error);
            return { ok: false, message: "The Trio metrics graphs hit an error: " + ((error && error.message) || error) };
        }
    }
    if (status.mode === "direct") {
        var host = merchantTrioMetricsHost();
        try {
            var toggle = host && host.__trioMetricsGraphsToggle;
            if (typeof toggle !== "function" && host && typeof host.__trioMetricsGraphsStart === "function") {
                host.__trioMetricsGraphsStart();
                toggle = host.__trioMetricsGraphsToggle;
            }
            if (typeof toggle === "function") {
                toggle();
                return { ok: true, message: "Trio metrics graphs toggled." };
            }
        } catch (error) {
            logError("Trio metrics graphs toggle", error);
        }
        if (!merchantTrioWarriorGraphsAvailable()) {
            return { ok: false, message: "The Trio metrics graphs are still initializing; try again in a moment." };
        }
        status = { mode: "request" };
    }
    if (status.mode === "request") {
        merchantTrioControlRequest("metrics", {});
        game_log("Trio metrics graphs requested -- they open on the Warrior's screen.", "green");
        return { ok: true, message: "Requested. The graphs open on the Warrior's screen." };
    }
    return { ok: false, message: "The graphs module (MerchantTrioGraphs, slot 30) is not loaded on the Merchant. Reload the Merchant so its loader picks it up." };
}

function merchantTrioStatsTile(label, value, detail, accent) {
    return "<div style='background:#17172a;border:1px solid " + (accent || "#343752") + ";border-radius:5px;padding:6px 8px;min-width:0'>" +
        "<div style='color:#898ca3;font-size:9px;text-transform:uppercase'>" + merchantEscape(label) + "</div>" +
        "<div style='color:#fff;font-size:14px;font-weight:bold;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + merchantEscape(value) + "</div>" +
        (detail ? "<div style='color:#777b93;font-size:9px;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + merchantEscape(detail) + "</div>" : "") +
        "</div>";
}

function merchantTrioStatsHeading(text) {
    return "<div style='color:#51D2E1;font-size:12px;font-weight:bold;border-bottom:1px solid #343752;padding:9px 0 5px;margin-bottom:5px'>" + text + "</div>";
}

function merchantTrioStatsTopList(map, limit, labelFor) {
    var keys = Object.keys(map).sort(function (a, b) { return map[b] - map[a]; });
    var total = 0;
    keys.forEach(function (key) { total += map[key]; });
    if (!keys.length) return "<div style='color:#777b93;padding:6px 0;font-size:10px'>Nothing recorded yet.</div>";
    var html = "<div style='display:grid;grid-template-columns:minmax(120px,1fr) 60px 46px;gap:3px 8px;font-size:10px;align-items:center'>";
    keys.slice(0, limit).forEach(function (key) {
        var share = total ? map[key] / total * 100 : 0;
        html += "<span style='color:#D7D9E8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + merchantEscape(labelFor(key)) + "</span>" +
            "<span style='color:#fff;text-align:right'>" + Number(map[key]).toLocaleString() + "</span>" +
            "<span style='color:#777b93;text-align:right'>" + share.toFixed(0) + "%</span>";
    });
    if (keys.length > limit) {
        html += "<span style='color:#555a70'>+" + (keys.length - limit) + " more</span><span></span><span></span>";
    }
    return html + "</div>";
}

function merchantTrioMetricsHtml() {
    var snapshot = merchantTrioMetricsSnapshot();
    var stats = snapshot.stats;
    var html = "";

    if (!stats.hasData) {
        html += "<div style='background:#2a2113;border:1px solid #6b5520;border-radius:5px;padding:8px 10px;color:#E8C46A;font-size:11px;line-height:1.45;margin-bottom:9px'>" +
            "No Trio stats have been published yet. Every running Trio character writes its stats to shared localStorage " +
            "every few seconds (Lite or Full mode) -- start the Trio in this browser and this window fills in by itself.</div>";
    } else {
        var ageColor = stats.freshCount ? "#66DD66" : "#E13758";
        html += "<div style='display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#898ca3;font-size:10px;margin-bottom:8px'>" +
            "<span>Shared observed window &middot; " + (stats.elapsedMs === null ? "coverage unavailable" : merchantTrioStatsDuration(stats.elapsedMs)) + (stats.coverage && stats.coverage.partial ? " (partial)" : "") + "</span>" +
            "<span style='color:" + ageColor + "'>" + (stats.freshCount ? "updated " + merchantTrioStatsDuration(stats.ageMs) + " ago" :
                "STALE &mdash; last update " + merchantTrioStatsDuration(stats.ageMs) + " ago") + "</span></div>";
        html += "<div style='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-bottom:8px'>";
        stats.members.forEach(function (member, index) {
            var data = member.data;
            var color = ["#FF7777", "#77DD77", "#77AAFF"][index];
            var memberElapsed = data ? Math.max(1000, (member.fresh ? now() : data.updatedAt) - (data.startedAt || data.updatedAt)) : 0;
            html += "<div style='background:#17172a;border:1px solid #343752;border-radius:5px;padding:6px;min-width:0'>" +
                "<div style='color:" + color + ";font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + merchantEscape(member.name) + "</div>" +
                (data ? "<div style='color:" + (member.fresh ? "#66DD66" : "#777") + ";font-size:10px;margin-top:3px'>" + (member.fresh ? "ONLINE" : "STALE") +
                    " &middot; LV " + (data.level || "?") + "</div>" +
                    "<div style='color:#898ca3;font-size:9px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" +
                    merchantEscape(data.map || "?") + " &middot; " + merchantFormatNumber((merchantTrioStatsCounter(data.xpGained) || 0) / memberElapsed * 3600000) + " xp/h</div>" :
                    "<div style='color:#777;font-size:10px;margin-top:3px'>NO DATA</div>") + "</div>";
        });
        html += "</div>";
    }

    if (stats.hasData) {
        var itemTotal = 0, itemKinds = 0;
        Object.keys(stats.itemCounts).forEach(function (item) { itemTotal += stats.itemCounts[item]; itemKinds++; });
        html += "<div style='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px'>" +
            merchantTrioStatsTile("Gold / hour", (stats.goldPerHour === null ? "--" : merchantFormatNumber(stats.goldPerHour)), (stats.lootGold === null ? "Coverage unavailable" : merchantFormatNumber(stats.lootGold) + " looted in observed window"), "#8a7a2c") +
            merchantTrioStatsTile("XP / hour", (stats.xpPerHour === null ? "--" : merchantFormatNumber(stats.xpPerHour)), (stats.xpGained === null ? "Coverage unavailable" : merchantFormatNumber(stats.xpGained) + " earned in observed window"), "#3b8d9b") +
            merchantTrioStatsTile("Time to level (Warrior)", stats.timeToLevelMs === null ? "--" : merchantTrioStatsDuration(stats.timeToLevelMs), "at the current XP rate") +
            merchantTrioStatsTile("Recorded kill credits", stats.kills.toLocaleString(), merchantFormatNumber(stats.killsPerHour) + " / hour (member tracking averages)") +
            merchantTrioStatsTile("Largest gold drop", merchantFormatNumber(stats.largestGoldDrop), "") +
            merchantTrioStatsTile("Items looted", itemTotal.toLocaleString(), itemKinds + " kinds") + "</div>";

        html += "<div style='display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px'>" +
            "<div>" + "<div style='color:#898ca3;font-size:10px;margin-bottom:2px'>Gold / hour (5 min window)</div>" +
            merchantTrioStatsSparkline(stats.goldSeries, "#E5C23C") + "</div>" +
            "<div>" + "<div style='color:#898ca3;font-size:10px;margin-bottom:2px'>XP / hour (5 min window)</div>" +
            merchantTrioStatsSparkline(stats.xpSeries, "#51D2E1") + "</div></div>";

        html += merchantTrioStatsHeading("Damage &amp; healing");
        var damageIds = Object.keys(stats.damage).sort(function (a, b) { return stats.damage[b].score - stats.damage[a].score; });
        if (!damageIds.length) {
            html += "<div style='color:#777b93;padding:6px 0;font-size:10px'>No combat recorded yet.</div>";
        } else {
            html += "<div style='display:grid;grid-template-columns:minmax(120px,1fr) 70px 80px 70px;gap:3px 8px;font-size:10px;align-items:center'>" +
                "<span style='color:#777b93'>Player</span><span style='color:#777b93;text-align:right'>DPS</span>" +
                "<span style='color:#777b93;text-align:right'>Total damage</span><span style='color:#777b93;text-align:right'>Heal / s</span>";
            damageIds.slice(0, 8).forEach(function (id) {
                var record = stats.damage[id], entry = record.entry;
                var seconds = Math.max(1, (record.updatedAt - (merchantTrioStatsCounter(entry.since) || merchantTrioStatsCounter(record.startedAt) || record.updatedAt)) / 1000);
                var dps = ((merchantTrioStatsCounter(entry.damage) || 0) + (merchantTrioStatsCounter(entry.damageReturn) || 0) + (merchantTrioStatsCounter(entry.reflect) || 0)) / seconds;
                var isTrio = MERCHANT_TEAM.indexOf(id) !== -1 || merchantTrioActiveTeam().indexOf(id) !== -1;
                html += "<span style='color:" + (isTrio ? "#D7D9E8" : "#898ca3") + ";white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + merchantEscape(id) + "</span>" +
                    "<span style='color:#fff;text-align:right'>" + merchantFormatNumber(dps) + "</span>" +
                    "<span style='color:#fff;text-align:right'>" + merchantFormatNumber(entry.damage) + "</span>" +
                    "<span style='color:#fff;text-align:right'>" + ((merchantTrioStatsCounter(entry.heal) || 0) ? merchantFormatNumber((merchantTrioStatsCounter(entry.heal) || 0) / seconds) : "--") + "</span>";
            });
            html += "</div>";
        }

        html += "<div style='display:grid;grid-template-columns:1fr 1fr;gap:12px'>" +
            "<div>" + merchantTrioStatsHeading("Kills by monster") +
            merchantTrioStatsTopList(stats.mobKills, 10, function (type) {
                return typeof G !== "undefined" && G.monsters && G.monsters[type] ? (G.monsters[type].name || type) : type;
            }) + "</div>" +
            "<div>" + merchantTrioStatsHeading("Loot") +
            merchantTrioStatsTopList(stats.itemCounts, 10, function (item) {
                return typeof G !== "undefined" && G.items && G.items[item] ? (G.items[item].name || item) : item;
            }) + "</div></div>";
    }

    html += merchantTrioStatsHeading("Measured targets");
    html += "<div style='display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px'>" +
        "<div style='background:#11232b;border:1px solid #3b8d9b;border-radius:5px;padding:5px 8px;min-width:130px'><div style='color:#72e0eb;font-size:9px;text-transform:uppercase'>Current target</div><div style='color:#fff;font-size:12px;font-weight:bold;margin-top:2px'>" + merchantEscape(snapshot.targetName) + "</div></div>" +
        "<div style='background:#17172a;border:1px solid #343752;border-radius:5px;padding:5px 8px;min-width:130px'><div style='color:#898ca3;font-size:9px;text-transform:uppercase'>Hunt mode</div><div style='color:#fff;font-size:12px;font-weight:bold;margin-top:2px'>" + merchantEscape(snapshot.warriorState.monsterMode === "manual" ? "Manual" : "Auto") + "</div></div></div>";
    if (!snapshot.rows.length) {
        html += "<div style='color:#777b93;padding:6px 0;font-size:10px'>No completed target samples yet.</div>";
    } else {
        html += "<div style='display:grid;grid-template-columns:minmax(130px,1fr) 55px 72px 72px 72px;gap:4px 8px;align-items:center;font-size:10px'><span style='color:#777b93'>Target</span><span style='color:#777b93;text-align:right'>Kills</span><span style='color:#777b93;text-align:right'>Avg kill</span><span style='color:#777b93;text-align:right'>XP/min</span><span style='color:#777b93;text-align:right'>Gold/min</span>";
        snapshot.rows.slice(0, 12).forEach(function (row) {
            html += "<span style='color:" + (row.type === snapshot.targetType ? "#EF7A4D" : "#D7D9E8") + "'>" + merchantEscape(row.name) + "</span>" +
                "<span style='color:#fff;text-align:right'>" + row.kills.toLocaleString() + "</span>" +
                "<span style='color:#fff;text-align:right'>" + (row.averageSeconds ? row.averageSeconds.toFixed(1) + "s" : "--") + "</span>" +
                "<span style='color:#fff;text-align:right'>" + (row.xpPerMinute === null ? "--" : merchantFormatNumber(row.xpPerMinute)) + "</span>" +
                "<span style='color:#fff;text-align:right'>" + (row.goldPerMinute === null ? "--" : merchantFormatNumber(row.goldPerMinute)) + "</span>";
        });
        html += "</div>";
    }

    return html;
}

var merchantTrioMetricsNoticeTimer = null;

var MERCHANT_TRIO_GRAPHS_BUTTON_BASE = "border-radius:4px;padding:3px 10px;cursor:pointer;font:bold 11px \"Courier New\",monospace;letter-spacing:.5px;";

var MERCHANT_TRIO_GRAPHS_BUTTON_READY = "background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;" + MERCHANT_TRIO_GRAPHS_BUTTON_BASE;

var MERCHANT_TRIO_GRAPHS_BUTTON_DIM = "background:#2a2a1a;color:#998;border:1px solid #665;" + MERCHANT_TRIO_GRAPHS_BUTTON_BASE;

function merchantTrioMetricsUpdateGraphsButton() {
    var button = parent.$("#merchant_trio_metrics_graphs_btn");
    if (!button.length) return;
    var status = merchantTrioGraphsStatus();
    button.attr("style", status.ready ? MERCHANT_TRIO_GRAPHS_BUTTON_READY : MERCHANT_TRIO_GRAPHS_BUTTON_DIM);
    button.attr("title", status.title);
}

function merchantTrioMetricsShowNotice(text, ok) {
    var notice = parent.$("#merchant_trio_metrics_notice");
    if (!notice.length) return;
    notice.css({ display: "block", color: ok ? "#8EF1FF" : "#E8B05A" }).text(text);
    if (merchantTrioMetricsNoticeTimer) merchantClearTimeout(merchantTrioMetricsNoticeTimer);
    merchantTrioMetricsNoticeTimer = merchantTimeout(function () {
        merchantTrioMetricsNoticeTimer = null;
        parent.$("#merchant_trio_metrics_notice").hide();
    }, 7000);
}

function closeMerchantTrioMetricsPanel() {
    if (merchantTrioMetricsPanelInterval) merchantClearInterval(merchantTrioMetricsPanelInterval);
    merchantTrioMetricsPanelInterval = null;
    if (merchantTrioMetricsNoticeTimer) merchantClearTimeout(merchantTrioMetricsNoticeTimer);
    merchantTrioMetricsNoticeTimer = null;
    if (merchantTrioMetricsPanel) merchantTrioMetricsPanel.remove();
    merchantTrioMetricsPanel = null;
}

function openMerchantTrioMetricsPanel() {
    if (merchantTrioMetricsPanel) {
        closeMerchantTrioMetricsPanel();
        return;
    }
    parent.$("#merchant_trio_metrics_float").remove();
    parent.$("body").append(
        "<div id='merchant_trio_metrics_float' style='position:fixed;top:120px;right:70px;z-index:" + alUiZIndex("dialogRaised") + ";width:640px;max-width:calc(100vw - 20px);max-height:82vh;display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #51D2E1;border-radius:8px;box-shadow:0 0 25px rgba(81,210,225,.2);font-family:\"Courier New\",monospace;color:#D0D0D0'>" +
        "<div style='background:linear-gradient(135deg,#111133,#0d0d1a);padding:8px 12px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #333;cursor:move'><span style='color:#51D2E1;font-size:15px;font-weight:bold'>TRIO STATS</span>" +
        "<span style='display:flex;align-items:center;gap:10px'>" +
        "<button id='merchant_trio_metrics_graphs_btn' title='Open the Trio metrics graphs' style='" + MERCHANT_TRIO_GRAPHS_BUTTON_READY + "'>&#128200; GRAPHS</button>" +
        "<span id='merchant_trio_metrics_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></span></div>" +
        "<div id='merchant_trio_metrics_notice' style='display:none;padding:5px 12px;font-size:10px;background:#12122a;border-bottom:1px solid #333'></div>" +
        "<div id='merchant_trio_metrics_content' style='overflow-y:auto;flex:1;min-height:0;padding:10px 12px'></div></div>"
    );
    merchantTrioMetricsPanel = parent.$("#merchant_trio_metrics_float");
    try { merchantTrioMetricsPanel.draggable({ handle: "div:first", containment: "window" }); } catch (_) { }
    merchantTrioMetricsPanel.on("click", "#merchant_trio_metrics_close", closeMerchantTrioMetricsPanel);
    merchantTrioMetricsPanel.on("click", "#merchant_trio_metrics_graphs_btn", function (e) {
        e.stopPropagation();
        var outcome = merchantTrioOpenGraphs();
        merchantTrioMetricsShowNotice(outcome.message, outcome.ok);
        merchantTrioMetricsUpdateGraphsButton();
    });
    var render = function () {
        var content = parent.$("#merchant_trio_metrics_content");
        if (!content.length) { closeMerchantTrioMetricsPanel(); return false; }
        try { content.html(merchantTrioMetricsHtml()); }
        catch (error) { content.html("<div style='color:#E13758;font-size:11px'>Stats could not be drawn: " + merchantEscape(error && error.message || error) + "</div>"); }
        try { merchantTrioMetricsUpdateGraphsButton(); } catch (_) { }
        return true;
    };
    render();
    merchantTrioMetricsPanelInterval = merchantInterval(render, 2000);
}
