var merchantTrioGraphsApi;

function merchantTrioGraphsToggle() {
    return merchantTrioGraphsApi ? merchantTrioGraphsApi.toggle() : false;
}

function merchantTrioGraphsIsOpen() {
    return !!(merchantTrioGraphsApi && merchantTrioGraphsApi.isOpen());
}

function merchantTrioGraphsLoaded() {
    return !!merchantTrioGraphsApi;
}

function merchantTrioGraphsCleanup() {
    if (!merchantTrioGraphsApi) return;
    try { merchantTrioGraphsApi.destroy(); } catch (_) { }
}

(function () {
    if (merchantTrioGraphsApi && typeof merchantTrioGraphsApi.destroy === "function") {
        try { merchantTrioGraphsApi.destroy(); } catch (_) { }
    }

    const ROOT_ID = "merchantTrioGraphs";
    const BACKDROP_ID = "merchantTrioGraphsBackdrop";
    const STYLE_ID = "merchantTrioGraphsStyle";
    const KEY_NS = "keydown.merchantTrioGraphs";
    const MAX_HISTORY = 60;
    const REDRAW_MS = 2000;
    const FRESH_MS = 90000;

    const classColors = {
        mage: "#3FC7EB", paladin: "#F48CBA", priest: "#FFFFFF",
        ranger: "#AAD372", rogue: "#FFF468", warrior: "#C69B6D", default: "#FFFFFF"
    };

    const sectionColors = {
        gold: { primary: "#FFD700", rgba: "rgba(255, 215, 0, 0.3)", axis: "rgba(255, 215, 0, 0.1)" },
        xp: { primary: "#87CEEB", rgba: "rgba(135, 206, 235, 0.3)", axis: "rgba(135, 206, 235, 0.2)" },
        dps: { primary: "#FF6B6B", rgba: "rgba(255, 107, 107, 0.3)", axis: "rgba(255, 107, 107, 0.2)" },
        kills: { primary: "#9D4EDD", rgba: "rgba(157, 78, 221, 0.3)", axis: "rgba(157, 78, 221, 0.1)" },
        items: { primary: "#00E5FF", rgba: "rgba(0, 229, 255, 0.3)", axis: "rgba(0, 229, 255, 0.1)" },
        coop: { primary: "#FF9500", rgba: "rgba(255, 149, 0, 0.3)", axis: "rgba(255, 149, 0, 0.1)" }
    };

    const mobColors = [
        "#FF6B9D", "#4ECDC4", "#FFE66D", "#95E1D3", "#FF8B94",
        "#A8E6CF", "#FFD3B6", "#FFAAA5", "#AA96DA", "#FCBAD3"
    ];
    const mobColorMap = {};

    const itemColors = [
        "#00E5FF", "#69F0AE", "#FFD740", "#FF6D00", "#EA80FC",
        "#F06292", "#AED581", "#4FC3F7", "#FFB74D", "#CE93D8",
        "#80CBC4", "#DCE775", "#FF8A65", "#90CAF9", "#A5D6A7"
    ];
    const itemColorMap = {};

    const damageTypeLabels = {
        DPS: "Total DPS", Base: "Base Damage", Cleave: "Cleave Damage", Blast: "Blast Damage",
        Burn: "Burn Damage", HPS: "Healing", MPS: "Mana Steal", DR: "Damage Return", Reflect: "Reflection"
    };

    const damageTypeColors = {
        DPS: "#E53935", Base: "#6D1B7B", Cleave: "#8D6E63", Blast: "#FB8C00", Burn: "#FDD835",
        HPS: "#43A047", MPS: "#1E88E5", DR: "#546E7A", Reflect: "#26A69A"
    };

    const intervalSeconds = { second: 1, minute: 60, hour: 3600, day: 86400 };

    const hexToRgba = (hex, a) =>
        "rgba(" + parseInt(hex.slice(1, 3), 16) + "," + parseInt(hex.slice(3, 5), 16) + "," + parseInt(hex.slice(5, 7), 16) + "," + a + ")";

    let goldInterval = "hour";
    let xpInterval = "second";
    let killInterval = "day";
    let selectedDamageTypes = ["DPS"];
    let itemChartOffset = 0;
    let killChartOffset = 0;
    let coopChartOffset = 0;
    let updateTimer = null;
    let chartsDirty = true;
    let lastChartDraw = 0;
    let lastMobSignature = null;
    let documentHandlers = [];

    let data = emptyData();

    function emptyData() {
        return {
            hasData: false, freshCount: 0, memberCount: 0, ageMs: 0, clock: Date.now(),
            startedAt: 0, elapsedMs: 0, sumGold: 0, largestGoldDrop: 0, xpGained: 0,
            timeToLevelMs: null, totalKills: 0, mobKills: {}, itemCounts: {}, players: {},
            damageElapsedMs: null, creditRatePerHour: null, mobCreditRates: {}, itemRatesPerHour: {}, coverage: null,
            roles: {}, coop: null, goldHistory: [], xpHistory: []
        };
    }

    const clockNow = () => (typeof now === "function" ? now() : Date.now());

    function rateHistory(window, unitKey) {
        if (!window || !window.available || !(window.elapsedMs > 0)) return [];
        const unit = intervalSeconds[unitKey];
        return window.history.filter(point => point[0] > window.startedAt).map(point => ({
            time: point[0], value: point[1] / ((point[0] - window.startedAt) / 1000 / unit)
        })).slice(-MAX_HISTORY);
    }

    function collectCoop(members, clock) {
        let best = null;
        members.forEach(function (member) {
            const coop = member.data && member.data.coop;
            if (!coop || !coop.players || !Number.isFinite(member.data.updatedAt) || member.data.updatedAt <= 0 ||
                member.data.updatedAt > clock || clock - member.data.updatedAt > 20000) return;
            const count = Object.keys(coop.players).length;
            if (!best || count > best.count) best = { coop: coop, count: count };
        });
        if (!best) return null;
        const team = typeof merchantTrioActiveTeam === "function" ? merchantTrioActiveTeam() :
            (typeof MERCHANT_TEAM !== "undefined" ? MERCHANT_TEAM : []);
        let partyScaled = 0, overallScaled = 0.1, total = 0;
        const entities = [];
        Object.keys(best.coop.players).forEach(function (id) {
            const p = Number(best.coop.players[id]) || 0;
            if (p <= 0) return;
            const scaled = Math.pow(p, 0.65);
            overallScaled += scaled;
            if (team.indexOf(id) !== -1) partyScaled += scaled;
            total += p;
            entities.push({ id: id, name: id, dmg: p, ctype: data.roles[id] || null });
        });
        if (!entities.length) return null;
        entities.sort(function (a, b) { return b.dmg - a.dmg; });
        return { entities: entities, total: total, partyScaled: partyScaled, overallScaled: overallScaled };
    }

    function collect() {
        const next = emptyData();
        let summary = null;
        try { summary = merchantTrioStatsSummary(); } catch (_) { summary = null; }
        if (!summary || !summary.hasData) { data = next; return data; }

        next.hasData = true;
        next.memberCount = summary.members.length;
        next.freshCount = summary.freshCount;
        next.ageMs = summary.ageMs;
        next.clock = summary.counterWindows.gold.clock;
        next.startedAt = summary.startedAt;
        next.elapsedMs = summary.elapsedMs;
        next.sumGold = summary.lootGold;
        next.largestGoldDrop = summary.largestGoldDrop;
        next.xpGained = summary.xpGained;
        next.timeToLevelMs = summary.timeToLevelMs;
        next.totalKills = summary.kills;
        next.creditRatePerHour = summary.killsPerHour;
        next.mobCreditRates = summary.mobCreditRates;
        next.itemRatesPerHour = summary.itemRatesPerHour;
        next.coverage = summary.coverage;
        next.mobKills = summary.mobKills;
        next.itemCounts = summary.itemCounts;
        summary.live.forEach(function (member) {
            if (member.data && member.data.role) next.roles[member.name] = member.data.role;
        });
        Object.keys(summary.damage).forEach(function (id) {
            const entry = summary.damage[id].entry || {};
            next.players[id] = {
                startTime: merchantTrioStatsCounter(entry.since) || merchantTrioStatsCounter(summary.damage[id].startedAt) || summary.damage[id].updatedAt,
                observedAt: summary.damage[id].updatedAt,
                sumDamage: merchantTrioStatsCounter(entry.damage) || 0, sumBurnDamage: merchantTrioStatsCounter(entry.burn) || 0,
                sumBlastDamage: merchantTrioStatsCounter(entry.blast) || 0, sumBaseDamage: merchantTrioStatsCounter(entry.base) || 0,
                sumCleaveDamage: merchantTrioStatsCounter(entry.cleave) || 0, sumHeal: merchantTrioStatsCounter(entry.heal) || 0,
                sumManaSteal: merchantTrioStatsCounter(entry.manaSteal) || 0, sumDamageReturn: merchantTrioStatsCounter(entry.damageReturn) || 0,
                sumReflection: merchantTrioStatsCounter(entry.reflect) || 0
            };
        });
        const damageEntries = Object.values(next.players);
        next.damageElapsedMs = damageEntries.length ? Math.max(...damageEntries.map(entry => Math.max(0, entry.observedAt - entry.startTime))) : null;
        next.goldHistory = rateHistory(summary.counterWindows.gold, goldInterval);
        next.xpHistory = rateHistory(summary.counterWindows.xp, xpInterval);
        data = next;
        data.coop = collectCoop(summary.live, clockNow());
        return data;
    }

    /** maths */
    function damageValue(entry, clock, type) {
        if (!entry) return 0;
        const observed = Number.isFinite(entry.observedAt) ? entry.observedAt : clock;
        const elapsed = observed - entry.startTime;
        if (elapsed <= 0) return 0;
        switch (type) {
            case "DPS": return Math.floor((entry.sumDamage + entry.sumDamageReturn + entry.sumReflection) * 1000 / elapsed);
            case "Base": return Math.floor(entry.sumBaseDamage * 1000 / elapsed);
            case "Cleave": return Math.floor(entry.sumCleaveDamage * 1000 / elapsed);
            case "Blast": return Math.floor(entry.sumBlastDamage * 1000 / elapsed);
            case "Burn": return Math.floor(entry.sumBurnDamage * 1000 / elapsed);
            case "HPS": return Math.floor(entry.sumHeal * 1000 / elapsed);
            case "MPS": return Math.floor(entry.sumManaSteal * 1000 / elapsed);
            case "DR": return Math.floor(entry.sumDamageReturn * 1000 / elapsed);
            case "Reflect": return Math.floor(entry.sumReflection * 1000 / elapsed);
            default: return 0;
        }
    }

    function totalDamageValue(clock, type) {
        let total = 0;
        for (const id in data.players) total += damageValue(data.players[id], clock, type);
        return total;
    }

    function perUnit(value, unitKey) {
        if (value === null || !(data.elapsedMs > 0)) return null;
        const divisor = (data.elapsedMs / 1000) / intervalSeconds[unitKey];
        return value / divisor;
    }

    const niceMax = (raw) => {
        if (raw <= 0) return 1;
        const steps = [1, 2, 2.5, 5, 10];
        const mag = Math.pow(10, Math.floor(Math.log10(raw)));
        for (const s of steps) {
            const c = Math.ceil(raw / (mag * s)) * mag * s;
            if (c >= raw) return c;
        }
        return Math.ceil(raw / mag) * mag;
    };

    const fmtVal = (v) => {
        const a = Math.abs(v);
        if (a >= 1e9) return parseFloat((v / 1e9).toFixed(2)) + "B";
        if (a >= 1e6) return parseFloat((v / 1e6).toFixed(2)) + "M";
        if (a >= 1e3) return parseFloat((v / 1e3).toFixed(1)) + "K";
        return v.toLocaleString();
    };

    const formatTime = (seconds) => {
        const d = Math.floor(seconds / 86400);
        const h = Math.floor((seconds % 86400) / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return d + "d " + h + "h " + m + "m";
    };

    function getMobColor(type) {
        if (!mobColorMap[type]) mobColorMap[type] = mobColors[Object.keys(mobColorMap).length % mobColors.length];
        return mobColorMap[type];
    }

    function getItemColor(name) {
        if (!itemColorMap[name]) itemColorMap[name] = itemColors[Object.keys(itemColorMap).length % itemColors.length];
        return itemColorMap[name];
    }

    function mobDisplayName(type) {
        try {
            if (typeof G !== "undefined" && G.monsters && G.monsters[type] && G.monsters[type].name) return G.monsters[type].name;
        } catch (_) { }
        return type.charAt(0).toUpperCase() + type.slice(1);
    }

    function itemDisplayName(name) {
        try {
            if (typeof G !== "undefined" && G.items && G.items[name] && G.items[name].name) return G.items[name].name;
        } catch (_) { }
        return name;
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
        });
    }

    /** window */
    const jq = () => parent.$;
    const pdoc = () => parent.document;
    const rootExists = () => !!pdoc().getElementById(ROOT_ID);
    const setText = (id, value) => {
        const element = pdoc().getElementById(id);
        if (element) element.textContent = value == null ? "0" : String(value);
    };

    function styleSheet() {
        const s = "#" + ROOT_ID;
        const section = (name) => {
            const c = sectionColors[name];
            return s + " [data-section='" + name + "']{border:2px solid " + c.rgba + "}" +
                s + " [data-section='" + name + "'] h3{color:" + c.primary + "}" +
                s + " [data-section='" + name + "'] .mtg-card{border:1px solid " + c.rgba + "}" +
                s + " [data-section='" + name + "'] .mtg-value{color:" + c.primary + "}" +
                s + " [data-section='" + name + "'] .mtg-int{border:1px solid " + c.primary + "}" +
                s + " [data-section='" + name + "'] .mtg-int.active{background:" + hexToRgba(c.primary, 0.2) + "}" +
                s + " [data-section='" + name + "'] canvas{border:1px solid " + c.rgba + "}";
        };
        return [
            "#" + BACKDROP_ID + "{position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.5);z-index:" + alUiZIndex("overlayBackdrop") + "}",
            s + "{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:1250px;max-width:96vw;max-height:94vh;display:flex;flex-direction:column;background:rgba(20,20,30,.98);border:3px solid #6366F1;border-radius:10px;z-index:" + alUiZIndex("overlay") + ";box-shadow:0 0 30px rgba(99,102,241,.5);overflow:hidden;color:#fff}",
            s + " .mtg-header{background:linear-gradient(to right,#1a1a2e,#16213e);padding:12px 15px;border-bottom:2px solid #3436a0;display:flex;justify-content:space-between;align-items:center;border-radius:7px 7px 0 0;user-select:none;gap:14px}",
            s + " .mtg-title{color:#6366F1;font-size:34px;font-weight:bold;text-shadow:0 0 10px rgba(99,102,241,.5);white-space:nowrap}",
            s + " .mtg-status{flex:1;text-align:right;font-size:18px;color:#8b8fa8;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
            s + " .mtg-status.stale{color:#E8B05A}",
            s + " .mtg-close{background:rgba(255,255,255,.1);border:1px solid #6366F1;color:#6366F1;font-size:25px;width:30px;height:30px;cursor:pointer;border-radius:3px;transition:all .2s;font-family:inherit;padding:0;line-height:1}",
            s + " .mtg-close:hover{background:rgba(99,102,241,.3)}",
            s + " .mtg-content{padding:15px;overflow-y:auto;overflow-x:hidden;flex:1;min-height:0}",
            s + " .mtg-section{margin-bottom:20px;padding:15px;background:rgba(0,0,0,.3);border-radius:8px}",
            s + " .mtg-section h3{margin:0 0 15px;font-size:28px;text-align:center;text-transform:uppercase;letter-spacing:1px}",
            s + " .mtg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:15px}",
            s + " .mtg-card{background:rgba(0,0,0,.4);padding:15px;border-radius:8px;text-align:center;min-width:0}",
            s + " .mtg-label{font-size:20px;color:#aaa;margin-bottom:8px;text-transform:uppercase}",
            s + " .mtg-value{font-size:24px;font-weight:bold;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
            s + " .mtg-selector{display:flex;gap:5px;margin-bottom:15px;justify-content:center;flex-wrap:wrap}",
            s + " .mtg-int{padding:8px 15px;min-width:70px;min-height:40px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;border-radius:5px;transition:all .2s;font-size:20px;font-family:inherit}",
            s + " .mtg-dmg{padding:8px 15px;min-width:70px;min-height:40px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;border-radius:5px;transition:all .2s;font-size:20px;border:2px solid rgba(255,255,255,.3);font-family:inherit}",
            s + " .mtg-dmg.active{box-shadow:0 0 10px rgba(255,255,255,.3)}",
            s + " canvas{width:100%;height:550px;background:rgba(0,0,0,.3);border-radius:8px;display:block}",
            s + " #mtgMobBreakdown{margin-top:15px;padding:15px;background:rgba(0,0,0,.3);border-radius:8px}",
            section("gold"), section("xp"), section("dps"), section("kills"), section("items"), section("coop")
        ].join("\n");
    }

    function intervalButtons(type, buttons, current) {
        return buttons.map(function (b) {
            return "<button class='mtg-int" + (b.interval === current ? " active" : "") + "' data-interval='" + b.interval +
                "' data-type='" + type + "'>" + b.label + "</button>";
        }).join("");
    }

    function damageButtons() {
        const buttons = [
            ["DPS", "Total"], ["Base", "Base"], ["Cleave", "Cleave"], ["Blast", "Blast"], ["Burn", "Burn"],
            ["HPS", "Heal"], ["MPS", "Mana"], ["DR", "Return"], ["Reflect", "Reflect"]
        ];
        return buttons.map(function (b) {
            const active = selectedDamageTypes.indexOf(b[0]) !== -1;
            const color = damageTypeColors[b[0]];
            return "<button class='mtg-dmg" + (active ? " active" : "") + "' data-damage-type='" + b[0] + "' style='border-color:" + color +
                (active ? ";background:" + hexToRgba(color, 0.4) : "") + "'>" + b[1] + "</button>";
        }).join("");
    }

    function card(label, id, first) {
        return "<div class='mtg-card'><div class='mtg-label'" + (first ? " data-first='1'" : "") + ">" + label +
            "</div><div class='mtg-value' id='" + id + "'>0</div></div>";
    }

    function dashboardHtml() {
        const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
        return "<div class='mtg-header'><span class='mtg-title'>Trios Metrics</span><span class='mtg-status' id='mtgStatus'></span>" +
            "<button class='mtg-close' id='mtgClose' title='Close (Esc)'>&times;</button></div>" +
            "<div class='mtg-content'>" +
            "<div class='mtg-section' data-section='gold'><h3>Gold Tracking</h3><div class='mtg-grid'>" +
            card("Gold/" + cap(goldInterval), "mtgGoldRate", true) + card("Largest Drop", "mtgJackpot") + card("Observed Gold", "mtgTotalGold") +
            "</div><div class='mtg-selector'>" +
            intervalButtons("gold", [{ interval: "minute", label: "Minute" }, { interval: "hour", label: "Hour" }, { interval: "day", label: "Day" }], goldInterval) +
            "</div><canvas id='mtgGoldChart'></canvas></div>" +
            "<div class='mtg-section' data-section='xp'><h3>XP Tracking</h3><div class='mtg-grid'>" +
            card("XP/" + cap(xpInterval), "mtgXpRate", true) + card("Time to Level", "mtgTimeToLevel") + card("Total XP Gained", "mtgTotalXp") +
            "</div><div class='mtg-selector'>" +
            intervalButtons("xp", [{ interval: "second", label: "Second" }, { interval: "minute", label: "Minute" }, { interval: "hour", label: "Hour" }, { interval: "day", label: "Day" }], xpInterval) +
            "</div><canvas id='mtgXpChart'></canvas></div>" +
            "<div class='mtg-section' data-section='dps'><h3>DPS Tracking</h3><div class='mtg-grid'>" +
            card("Party Total", "mtgPartyDps") + card("Top Damage", "mtgTopDps") + card("Damage observation time", "mtgSessionTime") +
            "</div><div class='mtg-selector'>" + damageButtons() + "</div><canvas id='mtgDpsChart'></canvas></div>" +
            "<div class='mtg-section' data-section='kills'><h3>Kill Credits</h3><div style='font-size:11px;color:#999;margin-bottom:8px'>One kill can credit several members. Rates use each member's tracking time.</div><div class='mtg-grid'>" +
            card("Credits/" + cap(killInterval), "mtgKillRate", true) + card("Recorded Credits", "mtgTotalKills") +
            "</div><div class='mtg-selector'>" +
            intervalButtons("kills", [{ interval: "minute", label: "Minute" }, { interval: "hour", label: "Hour" }, { interval: "day", label: "Day" }], killInterval) +
            "</div><canvas id='mtgKillChart'></canvas><div id='mtgMobBreakdown'></div></div>" +
            "<div class='mtg-section' data-section='items'><h3>Item Tracking</h3><div class='mtg-grid'>" +
            card("Total Looted", "mtgTotalItems") + card("Unique Items", "mtgUniqueItems") +
            "</div><canvas id='mtgItemChart'></canvas></div>" +
            "<div class='mtg-section' data-section='coop'><h3>Boss Contribution</h3><div class='mtg-grid'>" +
            card("Party Total", "mtgPartyCoop") + card("Party Total %", "mtgCoopPct") +
            "</div><canvas id='mtgCoopChart'></canvas></div>" +
            "</div>";
    }

    function addDocumentHandler(type, handler) {
        pdoc().addEventListener(type, handler);
        documentHandlers.push({ type: type, handler: handler });
    }

    function removeDocumentHandlers() {
        documentHandlers.forEach(function (entry) {
            try { pdoc().removeEventListener(entry.type, entry.handler); } catch (_) { }
        });
        documentHandlers = [];
    }

    function attachScrollableChart(canvasId, getOffset, setOffset, getCount) {
        const canvas = pdoc().getElementById(canvasId);
        if (!canvas) return;
        let dragStartX = null, dragStartOffset = null;
        canvas.addEventListener("mousedown", function (e) {
            const rect = canvas.getBoundingClientRect();
            const scrollBarH = 12, labelHeight = 50;
            const scaleY = canvas.height / rect.height;
            const localY = (e.clientY - rect.top) * scaleY;
            const trackY = canvas.height - labelHeight - scrollBarH - 2;
            if (localY >= trackY && localY <= trackY + scrollBarH) {
                dragStartX = e.clientX;
                dragStartOffset = getOffset();
            }
        });
        addDocumentHandler("mousemove", function (e) {
            if (dragStartX === null) return;
            const count = getCount();
            const rect = canvas.getBoundingClientRect();
            const scaleX = canvas.width / rect.width;
            const chartWidth = canvas.width - 120;
            const visibleCount = Math.floor(chartWidth / 80);
            const maxOffset = Math.max(0, count - visibleCount);
            const pxPerBar = (chartWidth / Math.max(1, count)) / scaleX;
            const delta = Math.round((e.clientX - dragStartX) / pxPerBar);
            setOffset(Math.max(0, Math.min(maxOffset, dragStartOffset + delta)));
            chartsDirty = true;
            update();
        });
        addDocumentHandler("mouseup", function () { dragStartX = null; });
    }

    function attachHandlers() {
        const $ = jq();
        const root = $("#" + ROOT_ID);
        $("#mtgClose").on("click", close);
        $("#" + BACKDROP_ID).on("click", close);
        $(pdoc()).off(KEY_NS).on(KEY_NS, function (e) {
            if (e.key === "Escape" && rootExists()) close();
        });

        root.on("click", ".mtg-int", function () {
            const type = $(this).data("type");
            const interval = $(this).data("interval");
            root.find(".mtg-int[data-type='" + type + "']").removeClass("active");
            $(this).addClass("active");
            if (type === "gold") goldInterval = interval;
            else if (type === "xp") xpInterval = interval;
            else if (type === "kills") killInterval = interval;
            chartsDirty = true;
            update();
        });

        root.on("click", ".mtg-dmg", function () {
            const type = $(this).data("damage-type");
            const color = damageTypeColors[type];
            if ($(this).hasClass("active")) {
                $(this).removeClass("active").css("background", "rgba(255, 255, 255, 0.1)");
                selectedDamageTypes = selectedDamageTypes.filter(function (t) { return t !== type; });
            } else {
                $(this).addClass("active").css("background", hexToRgba(color, 0.4));
                if (selectedDamageTypes.indexOf(type) === -1) selectedDamageTypes.push(type);
            }
            chartsDirty = true;
            update();
        });

        attachScrollableChart("mtgItemChart", () => itemChartOffset, (v) => { itemChartOffset = v; }, () => Object.keys(data.itemCounts).length);
        attachScrollableChart("mtgKillChart", () => killChartOffset, (v) => { killChartOffset = v; }, () => Object.keys(data.mobKills).length);
        attachScrollableChart("mtgCoopChart", () => coopChartOffset, (v) => { coopChartOffset = v; }, () => (data.coop ? data.coop.entities.length : 0));
    }

    function open() {
        if (rootExists()) return true;
        const $ = jq();
        if (typeof $ !== "function") return false;
        $("#" + ROOT_ID + ", #" + BACKDROP_ID + ", #" + STYLE_ID).remove();
        $("head").append("<style id='" + STYLE_ID + "'>" + styleSheet() + "</style>");
        $("body").append("<div id='" + BACKDROP_ID + "'></div><div id='" + ROOT_ID + "'>" + dashboardHtml() + "</div>");
        try {
            const family = $("#bottomrightcorner").css("font-family");
            if (family) $("#" + ROOT_ID).css("font-family", family);
        } catch (_) { }
        lastMobSignature = null;
        chartsDirty = true;
        attachHandlers();
        update();
        if (updateTimer === null) {
            updateTimer = typeof merchantInterval === "function" ? merchantInterval(update, 1000) : setInterval(update, 1000);
        }
        return true;
    }

    function close() {
        if (updateTimer !== null) {
            clearInterval(updateTimer);
            updateTimer = null;
        }
        removeDocumentHandlers();
        try { jq()(pdoc()).off(KEY_NS); } catch (_) { }
        try { jq()("#" + ROOT_ID + ", #" + BACKDROP_ID + ", #" + STYLE_ID).remove(); } catch (_) { }
    }

    function toggle() {
        if (rootExists()) { close(); return false; }
        return open();
    }

    /** update */
    function statusText() {
        if (!data.hasData) return { text: "Waiting for Trio tracking updates...", stale: true };
        if (data.coverage && !data.coverage.available) return { text: "Observed earnings coverage unavailable - " + data.coverage.reason, stale: true };
        if (!data.freshCount) {
            return { text: "STALE - the Trio stopped reporting " + Math.max(1, Math.round(data.ageMs / 1000)) + "s ago", stale: true };
        }
        return {
            text: "Live tracking - " + data.freshCount + " of " + data.memberCount +
                " Trio characters reporting - observed window updated " + Math.max(0, Math.round(data.ageMs / 1000)) + "s ago" +
                (data.coverage && data.coverage.partial ? " (partial coverage)" : ""),
            stale: false
        };
    }

    function update() {
        if (!rootExists()) return;
        try {
            collect();
            const clock = data.clock;

            const avgGold = perUnit(data.sumGold, goldInterval);
            setText("mtgGoldRate", (avgGold === null ? "--" : Math.round(avgGold).toLocaleString("en")));
            setText("mtgJackpot", data.largestGoldDrop.toLocaleString("en"));
            setText("mtgTotalGold", (data.sumGold === null ? "--" : data.sumGold.toLocaleString("en")));
            const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
            const firstLabel = (section) => pdoc().querySelector("#" + ROOT_ID + " [data-section='" + section + "'] .mtg-label[data-first]");
            const goldLabel = firstLabel("gold"); if (goldLabel) goldLabel.textContent = "Gold/" + cap(goldInterval);

            setText("mtgXpRate", (data.xpGained === null || !(data.elapsedMs > 0) ? "--" : Math.round(perUnit(data.xpGained, xpInterval)).toLocaleString("en")));
            setText("mtgTotalXp", (data.xpGained === null ? "--" : Math.round(data.xpGained).toLocaleString("en")));
            setText("mtgTimeToLevel", data.timeToLevelMs ? formatTime(Math.round(data.timeToLevelMs / 1000)) : "--");
            const xpLabel = firstLabel("xp"); if (xpLabel) xpLabel.textContent = "XP/" + cap(xpInterval);

            let partyDps = 0, topName = "--", topDps = 0;
            for (const id in data.players) {
                const total = damageValue(data.players[id], clock, "DPS");
                partyDps += total;
                if (total > topDps) { topDps = total; topName = id; }
            }
            setText("mtgPartyDps", partyDps.toLocaleString("en"));
            setText("mtgTopDps", topDps ? topName + " " + topDps.toLocaleString("en") : "--");
            const elapsedMs = data.damageElapsedMs;
            const hours = Math.floor(elapsedMs / 3600000);
            const minutes = Math.floor((elapsedMs % 3600000) / 60000);
            setText("mtgSessionTime", data.damageElapsedMs === null ? "--" : hours ? hours + "h " + minutes + "m" : minutes + "m");

            setText("mtgKillRate", data.creditRatePerHour === null ? "--" : Math.round(data.creditRatePerHour * intervalSeconds[killInterval] / 3600).toLocaleString("en"));
            setText("mtgTotalKills", data.totalKills.toLocaleString("en"));
            const killLabel = firstLabel("kills"); if (killLabel) killLabel.textContent = "Credits/" + cap(killInterval);
            updateMobBreakdown();

            let totalItems = 0, uniqueItems = 0;
            for (const name in data.itemCounts) { totalItems += data.itemCounts[name]; uniqueItems++; }
            setText("mtgTotalItems", totalItems.toLocaleString("en"));
            setText("mtgUniqueItems", uniqueItems);

            if (data.coop) {
                setText("mtgPartyCoop", (data.coop.partyScaled | 0).toLocaleString("en"));
                setText("mtgCoopPct", (data.coop.partyScaled / data.coop.overallScaled * 100).toFixed(2) + "%");
            } else {
                setText("mtgPartyCoop", "0");
                setText("mtgCoopPct", "0.00%");
            }

            const status = statusText();
            const statusElement = pdoc().getElementById("mtgStatus");
            if (statusElement) {
                statusElement.textContent = status.text;
                statusElement.className = "mtg-status" + (status.stale ? " stale" : "");
            }

            const t = clockNow();
            if (chartsDirty || t - lastChartDraw >= REDRAW_MS) {
                drawChart("mtgGoldChart", "gold", data.goldHistory);
                drawChart("mtgXpChart", "xp", data.xpHistory);
                drawDpsChart(clock);
                drawKillChart();
                drawItemChart();
                drawCoopChart();
                chartsDirty = false;
                lastChartDraw = t;
            }
        } catch (error) {
            try { if (typeof logError === "function") logError("Trio graphs update", error); } catch (_) { }
        }
    }

    function updateMobBreakdown() {
        const element = pdoc().getElementById("mtgMobBreakdown");
        if (!element) return;
        const sorted = Object.keys(data.mobKills).map(function (type) { return [type, data.mobKills[type]]; })
            .sort(function (a, b) { return b[1] - a[1]; });
        const signature = sorted.length + "|" + data.totalKills + "|" + sorted.map(function (m) { return m[0] + ":" + m[1]; }).join(",");
        if (signature === lastMobSignature) return;
        lastMobSignature = signature;
        if (!sorted.length) {
            element.innerHTML = "<div style='text-align:center;color:#999;padding:20px'>No kills yet...</div>";
            return;
        }
        let html = "<div style='text-align:center;color:#9D4EDD;font-weight:bold;font-size:22px;margin-bottom:10px'>Mob Breakdown</div>" +
            "<div style='display:flex;justify-content:center;gap:30px;flex-wrap:wrap'>";
        sorted.forEach(function (entry) {
            const percentage = data.totalKills > 0 ? (entry[1] / data.totalKills * 100).toFixed(1) : "0.0";
            html += "<div style='text-align:center;font-size:18px'><span style='color:" + getMobColor(entry[0]) +
                ";display:block;font-weight:bold'>" + escapeHtml(mobDisplayName(entry[0])) + "</span><span style='display:block'>" +
                entry[1].toLocaleString() + " (" + percentage + "%)</span></div>";
        });
        element.innerHTML = html + "</div>";
    }

    /** canvas drawing (the original dashboard's charts) */
    function prepareCanvas(canvasId) {
        const canvas = pdoc().getElementById(canvasId);
        if (!canvas) return null;
        const ctx = canvas.getContext("2d");
        const rect = canvas.getBoundingClientRect();
        if (canvas.width !== rect.width || canvas.height !== rect.height) {
            canvas.width = rect.width;
            canvas.height = rect.height;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return { canvas: canvas, ctx: ctx };
    }

    function emptyMessage(target, message) {
        target.ctx.fillStyle = "#999";
        target.ctx.font = "24px pixel, monospace";
        target.ctx.textAlign = "center";
        target.ctx.fillText(message, target.canvas.width / 2, target.canvas.height / 2);
    }

    function drawScrollbar(ctx, canvas, offset, total, visible, trackY, chartWidth, padding, color, scrollBarH) {
        if (total <= visible) return;
        const thumbW = Math.max(30, (visible / total) * chartWidth);
        const thumbX = padding + (offset / total) * chartWidth;
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.beginPath();
        ctx.roundRect(padding, trackY, chartWidth, scrollBarH, 6);
        ctx.fill();
        ctx.fillStyle = color + "AA";
        ctx.beginPath();
        ctx.roundRect(thumbX, trackY, thumbW, scrollBarH, 6);
        ctx.fill();
    }

    function drawChart(canvasId, section, history) {
        const target = prepareCanvas(canvasId);
        if (!target) return;
        const canvas = target.canvas, ctx = target.ctx;
        const sectionColor = sectionColors[section].primary;

        if (history.length < 2) {
            emptyMessage(target, "Collecting data...");
            return;
        }

        const lastMinutes = Math.round((history[history.length - 1].time - history[0].time) / 60000);
        let rawMax = 1;
        for (let j = 0; j < history.length; j++) if (history[j].value > rawMax) rawMax = history[j].value;
        const range = niceMax(rawMax * 1.1) || 1;

        ctx.font = "18px pixel, monospace";
        const padding = ctx.measureText(fmtVal(range)).width + 15;
        const gw = canvas.width - 2 * padding;
        const gh = canvas.height - 2 * padding;
        const axisColor = sectionColors[section].axis;

        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding + gh * i / 5;
            ctx.beginPath();
            ctx.moveTo(padding, y);
            ctx.lineTo(canvas.width - padding, y);
            ctx.stroke();
        }

        ctx.strokeStyle = axisColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padding, padding);
        ctx.lineTo(padding, canvas.height - padding);
        ctx.lineTo(canvas.width - padding, canvas.height - padding);
        ctx.stroke();

        const histLen = history.length - 1;
        const xAt = (i) => padding + gw * i / histLen;
        const yAt = (value) => canvas.height - padding - gh * value / range;

        const gradient = ctx.createLinearGradient(0, padding, 0, canvas.height - padding);
        gradient.addColorStop(0, sectionColor + "4D");
        gradient.addColorStop(1, sectionColor + "0D");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(padding, canvas.height - padding);
        for (let i = 0; i < history.length; i++) ctx.lineTo(xAt(i), yAt(history[i].value));
        ctx.lineTo(padding + gw, canvas.height - padding);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = sectionColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < history.length; i++) {
            if (i === 0) ctx.moveTo(xAt(i), yAt(history[i].value));
            else ctx.lineTo(xAt(i), yAt(history[i].value));
        }
        ctx.stroke();

        ctx.fillStyle = sectionColor;
        for (let i = 0; i < history.length; i++) {
            ctx.beginPath();
            ctx.arc(xAt(i), yAt(history[i].value), 3, 0, 2 * Math.PI);
            ctx.fill();
        }

        ctx.fillStyle = sectionColor;
        ctx.font = "18px pixel, monospace";
        ctx.textAlign = "right";
        for (let i = 0; i <= 5; i++) {
            ctx.fillText(fmtVal(range * i / 5), padding - 6, canvas.height - padding - (gh * i / 5) + 4);
        }
        ctx.textAlign = "center";
        ctx.fillText("Last " + lastMinutes + " min" + (lastMinutes !== 1 ? "s" : ""), canvas.width / 2, canvas.height - 10);
    }

    function getDamageBarFill(ctx, type, barX, barY, barWidth, barHeight, fallbackColor) {
        if (type !== "Burn" && type !== "Blast") return fallbackColor;
        const g = ctx.createLinearGradient(barX, barY + barHeight, barX, barY);
        if (type === "Burn") {
            g.addColorStop(0.0, "#8B1A1A");
            g.addColorStop(0.5, "#F4511E");
            g.addColorStop(1.0, "#FFD54F");
        } else {
            g.addColorStop(0.0, "#6D2C00");
            g.addColorStop(1.0, "#FF9800");
        }
        return g;
    }

    function drawDpsChart(clock) {
        const target = prepareCanvas("mtgDpsChart");
        if (!target) return;
        const canvas = target.canvas, ctx = target.ctx;

        const players = [];
        for (const id in data.players) {
            const values = {};
            let total = 0;
            for (const type of selectedDamageTypes) {
                values[type] = damageValue(data.players[id], clock, type);
                total += values[type];
            }
            players.push({ id: id, name: id, ctype: data.roles[id] || null, values: values, total: total });
        }

        if (players.length === 0) { emptyMessage(target, "No data available"); return; }
        if (selectedDamageTypes.length === 0) { emptyMessage(target, "Select a damage type to display"); return; }

        players.sort((a, b) => b.total - a.total);

        const padding = 60;
        const labelHeight = 40;
        const chartHeight = canvas.height - padding - labelHeight;
        const chartWidth = canvas.width - 2 * padding;

        let maxRawDps = 1;
        for (const player of players) {
            for (const type of selectedDamageTypes) if (player.values[type] > maxRawDps) maxRawDps = player.values[type];
        }
        const maxValue = niceMax(maxRawDps * 1.1);

        ctx.strokeStyle = sectionColors.dps.axis;
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding + chartHeight * (1 - i / 5);
            ctx.beginPath();
            ctx.moveTo(padding, y);
            ctx.lineTo(canvas.width - padding, y);
            ctx.stroke();
            ctx.fillStyle = sectionColors.dps.primary;
            ctx.font = "16px pixel, monospace";
            ctx.textAlign = "right";
            ctx.fillText(fmtVal(maxValue * i / 5), padding - 10, y + 5);
        }

        const groupWidth = chartWidth / players.length;
        const barWidth = Math.min(groupWidth / selectedDamageTypes.length - 10, 60);
        const groupPadding = (groupWidth - barWidth * selectedDamageTypes.length) / 2;

        for (let i = 0; i < players.length; i++) {
            const player = players[i];
            const groupX = padding + i * groupWidth;

            for (let j = 0; j < selectedDamageTypes.length; j++) {
                const type = selectedDamageTypes[j];
                const value = player.values[type];
                const barHeight = (value / maxValue) * chartHeight;
                const barX = groupX + groupPadding + j * barWidth;
                const barY = padding + chartHeight - barHeight;
                const baseColor = type === "DPS" ? (classColors[player.ctype] || damageTypeColors.DPS) : damageTypeColors[type];

                ctx.fillStyle = getDamageBarFill(ctx, type, barX, barY, barWidth, barHeight, baseColor);
                ctx.fillRect(barX, barY, barWidth, barHeight);
                ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
                ctx.lineWidth = 1;
                ctx.strokeRect(barX, barY, barWidth, barHeight);

                if (barHeight > 30) {
                    ctx.font = "18px pixel, monospace";
                    ctx.textAlign = "center";
                    const text = value.toLocaleString();
                    const x = barX + barWidth / 2;
                    const y = barY + 15;
                    ctx.lineWidth = 3;
                    ctx.strokeStyle = "black";
                    ctx.strokeText(text, x, y);
                    ctx.fillStyle = "white";
                    ctx.fillText(text, x, y);
                }
            }

            ctx.fillStyle = classColors[player.ctype] || "#FFF";
            ctx.font = "16px pixel, monospace";
            ctx.textAlign = "center";
            const altDps = players.length > 9 && (i & 1) ? 8 : 0;
            ctx.fillText(player.name, groupX + groupWidth / 2, canvas.height - 20 - altDps);
        }

        const legendY = 10;
        let legendX = padding;
        for (const type of selectedDamageTypes) {
            if (type === "DPS" && players.length === 1) ctx.fillStyle = classColors[players[0].ctype] || damageTypeColors.DPS;
            else ctx.fillStyle = damageTypeColors[type];
            ctx.fillRect(legendX, legendY, 15, 15);
            ctx.fillStyle = "white";
            ctx.font = "16px pixel, monospace";
            ctx.textAlign = "left";
            const label = damageTypeLabels[type];
            ctx.fillText(label, legendX + 20, legendY + 12);
            legendX += ctx.measureText(label).width + 40;
        }
    }

    /** Shared layout for the three scrollable bar charts (kills, items, boss contribution). */
    function drawBarChart(canvasId, section, rows, getOffset, setOffset, emptyText, draw) {
        const target = prepareCanvas(canvasId);
        if (!target) return;
        const canvas = target.canvas, ctx = target.ctx;
        if (!rows.length) { emptyMessage(target, emptyText); return; }

        const padding = 60;
        const labelHeight = 50;
        const scrollBarH = 12;
        const chartHeight = canvas.height - padding - labelHeight - scrollBarH - 6;
        const chartWidth = canvas.width - 2 * padding;
        const BAR_GROUP_W = 80;
        const barWidth = 50;
        const visibleCount = Math.floor(chartWidth / BAR_GROUP_W);
        const maxOffset = Math.max(0, rows.length - visibleCount);
        setOffset(Math.min(getOffset(), maxOffset));
        const offset = getOffset();
        const visible = rows.slice(offset, offset + visibleCount);
        const centerOffset = visible.length < visibleCount ? (chartWidth - visible.length * BAR_GROUP_W) / 2 : 0;

        let maxRaw = 1;
        for (const row of visible) if (row.value > maxRaw) maxRaw = row.value;
        const maxValue = niceMax(maxRaw * 1.1);

        ctx.strokeStyle = sectionColors[section].axis;
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const y = padding + chartHeight * (1 - i / 5);
            ctx.beginPath();
            ctx.moveTo(padding, y);
            ctx.lineTo(canvas.width - padding, y);
            ctx.stroke();
            ctx.fillStyle = sectionColors[section].primary;
            ctx.font = "16px pixel, monospace";
            ctx.textAlign = "right";
            ctx.fillText(fmtVal(maxValue * i / 5), padding - 10, y + 5);
        }

        for (let i = 0; i < visible.length; i++) {
            const row = visible[i];
            const groupX = padding + centerOffset + i * BAR_GROUP_W;
            const barHeight = (row.value / maxValue) * chartHeight;
            const barX = groupX + (BAR_GROUP_W - barWidth) / 2;
            const barY = padding + chartHeight - barHeight;
            draw(ctx, row, {
                groupX: groupX, barX: barX, barY: barY, barWidth: barWidth, barHeight: barHeight,
                xCenter: groupX + BAR_GROUP_W / 2, labelY0: padding + chartHeight + scrollBarH + 14,
                labelY1: padding + chartHeight + scrollBarH + 30
            });
        }

        drawScrollbar(ctx, canvas, getOffset(), rows.length, visibleCount, padding + chartHeight + 4, chartWidth,
            padding, sectionColors[section].primary, scrollBarH);
        if (rows.length > visibleCount) {
            ctx.fillStyle = "rgba(255,255,255,0.4)";
            ctx.font = "14px pixel, monospace";
            ctx.textAlign = "right";
            ctx.fillText((getOffset() + 1) + "-" + (getOffset() + visible.length) + " of " + rows.length, canvas.width - padding, padding - 8);
        }
    }

    function outlinedText(ctx, text, x, y) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = "black";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = "white";
        ctx.fillText(text, x, y);
    }

    function drawKillChart() {
        const rows = Object.keys(data.mobKills).map(function (type) {
            return { type: type, name: mobDisplayName(type), value: perUnit(data.mobKills[type], killInterval) };
        }).sort(function (a, b) { return b.value - a.value; });
        drawBarChart("mtgKillChart", "kills", rows, () => killChartOffset, (v) => { killChartOffset = v; }, "No kills yet...",
            function (ctx, row, g) {
                const color = getMobColor(row.type);
                ctx.fillStyle = color;
                ctx.fillRect(g.barX, g.barY, g.barWidth, g.barHeight);
                ctx.strokeStyle = "rgba(255,255,255,0.3)";
                ctx.lineWidth = 1;
                ctx.strokeRect(g.barX, g.barY, g.barWidth, g.barHeight);
                if (g.barHeight > 30) {
                    ctx.font = "18px pixel, monospace";
                    ctx.textAlign = "center";
                    outlinedText(ctx, Math.round(row.value).toLocaleString(), g.barX + g.barWidth / 2, g.barY + 15);
                }
                ctx.fillStyle = color;
                ctx.font = "16px pixel, monospace";
                ctx.textAlign = "center";
                ctx.fillText(row.name, g.xCenter, g.labelY0);
            });
    }

    function drawItemChart() {
        const rows = Object.keys(data.itemCounts).map(function (name) {
            return { name: name, count: data.itemCounts[name], value: (data.itemRatesPerHour[name] || 0) * 24 };
        }).sort(function (a, b) { return b.value - a.value; });
        drawBarChart("mtgItemChart", "items", rows, () => itemChartOffset, (v) => { itemChartOffset = v; }, "No items looted yet...",
            function (ctx, row, g) {
                const color = getItemColor(row.name);
                const gradient = ctx.createLinearGradient(g.barX, g.barY, g.barX, g.barY + g.barHeight);
                gradient.addColorStop(0, color);
                gradient.addColorStop(1, color + "60");
                ctx.fillStyle = gradient;
                ctx.fillRect(g.barX, g.barY, g.barWidth, g.barHeight);
                ctx.strokeStyle = "rgba(255,255,255,0.3)";
                ctx.lineWidth = 1;
                ctx.strokeRect(g.barX, g.barY, g.barWidth, g.barHeight);
                ctx.font = "18px pixel, monospace";
                ctx.textAlign = "center";
                outlinedText(ctx, Math.round(row.value).toLocaleString(), g.barX + g.barWidth / 2, Math.max(18, g.barY - 8));
                ctx.fillStyle = color;
                ctx.font = "16px pixel, monospace";
                ctx.fillText(itemDisplayName(row.name), g.xCenter, g.labelY0);
                ctx.fillStyle = "rgba(255,255,255,0.6)";
                ctx.font = "14px pixel, monospace";
                ctx.fillText(row.count.toLocaleString(), g.xCenter, g.labelY1);
            });
    }

    function drawCoopChart() {
        const coop = data.coop;
        const rows = coop ? coop.entities.map(function (e) {
            return { id: e.id, name: e.name, ctype: e.ctype, dmg: e.dmg, value: e.dmg };
        }) : [];
        drawBarChart("mtgCoopChart", "coop", rows, () => coopChartOffset, (v) => { coopChartOffset = v; }, "No boss damage yet...",
            function (ctx, row, g) {
                const color = classColors[row.ctype] || classColors.default;
                const gradient = ctx.createLinearGradient(g.barX, g.barY, g.barX, g.barY + g.barHeight);
                gradient.addColorStop(0, color);
                gradient.addColorStop(1, color + "80");
                ctx.fillStyle = gradient;
                ctx.fillRect(g.barX, g.barY, g.barWidth, g.barHeight);
                ctx.strokeStyle = "rgba(255,255,255,0.4)";
                ctx.lineWidth = 2;
                ctx.strokeRect(g.barX, g.barY, g.barWidth, g.barHeight);
                const pct = ((row.dmg / coop.total) * 100).toFixed(1);
                ctx.font = "22px pixel, monospace";
                ctx.textAlign = "center";
                ctx.lineWidth = 3;
                ctx.strokeStyle = "black";
                ctx.strokeText(pct + "%", g.barX + g.barWidth / 2, g.barY - 5);
                ctx.fillStyle = color;
                ctx.fillText(pct + "%", g.barX + g.barWidth / 2, g.barY - 5);
                if (g.barHeight > 20) {
                    ctx.font = "16px pixel, monospace";
                    outlinedText(ctx, (row.dmg | 0).toLocaleString(), g.barX + g.barWidth / 2, g.barY + 18);
                }
                ctx.fillStyle = color;
                ctx.font = "16px pixel, monospace";
                ctx.fillText(row.name, g.xCenter, g.labelY0);
            });
    }

    merchantTrioGraphsApi = {
        toggle: toggle,
        open: open,
        close: close,
        isOpen: rootExists,
        destroy: close,
        /** Test / diagnostics hook: the numbers the window is currently built from. */
        snapshot: function () { return collect(); }
    };
})();
