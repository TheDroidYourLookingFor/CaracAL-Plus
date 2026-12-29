(function checkRogueModules() {
    var required = [
        [85, "RogueConfig", "ROGUE_CONFIG", "declared"],
        [96, "RogueRange", "rogueAttackReach", "function"],
        [86, "RogueStats", "rogueStatsStart", "function"],
        [88, "RogueCourier", "roguePublishState", "function"],
        [89, "RogueCombat", "rogueFarmStep", "function"]
    ];
    var missing = required.filter(function (entry) {
        return entry[3] === "declared" ? typeof globalThis[entry[2]] === "undefined" : typeof globalThis[entry[2]] !== "function";
    }).map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Rogue parts not loaded: " + missing.join(", ") + ". Check rogueModuleSlots in characters\\RogueMain.js.";
    game_log(message, "red");
    throw new Error(message);
})();

var rogueLastTickAt = now();

var rogueLastBaselineAt = now();

var rogueLastRareCheckAt = 0;

var rogueLastSummaryAt = now();

function rogueTick() {
    if (alIsStopped()) return;
    var t = now();
    var dt = Math.min(2000, t - rogueLastTickAt);
    rogueLastTickAt = t;
    try {
        if (character.rip) {
            rogueHandleDeath();
            return;
        }
        rogueUsePotions();
        rogueLootChests();
        rogueHandleCourierService();
        if (rogueHandleServer()) return;
        if (rogueTaskBusy) {
            rogueTaskWatchdog();
            return;
        }
        if (rogueRetreatStep()) return;
        if (rogueSelfRestockDue()) {
            rogueSetPhase("restocking potions");
            rogueRunTask("restock", rogueSelfRestock);
            return;
        }
        rogueFarmStep(dt);
    } catch (error) {
        rogueLogError("loop", error);
    }
}

var rogueSwiftAt = 0;

/** Keeps Rogue's Speed active on the standalone crab farmer following the Trio refresh policy and safety guards. */
function rogueSelfSwiftness() {
    if (character.ctype !== "rogue" || character.rip || rogueTaskBusy || rogueRetreating) return false;
    if (now() < rogueSwiftAt) return false;
    if ((typeof smart !== "undefined" && smart && smart.moving) ||
        (typeof is_transporting === "function" && is_transporting(character)) ||
        (character.c && character.c.town)) return false;
    var skill = G.skills && G.skills.rspeed;
    if (!skill || character.level < (skill.level || 40) || is_on_cooldown("rspeed")) return false;
    var left = character.s && character.s.rspeed ? Number(character.s.rspeed.ms) : 0;
    if (left >= 60000) return false;
    var cost = Math.max(0, (skill.mp || 320) * (1 - (character.mp_reduction || 0) / 100));
    if (character.mp < cost + (character.max_mp || 0) * 0.3) return false;
    rogueSwiftAt = now() + 2000;
    var request = use_skill("rspeed", character);
    if (request && request.catch) request.catch(rogueNoop);
    return true;
}

function rogueStatusLine() {
    var w = rogueWindow(ROGUE_CONFIG.server.sampleWindowMs);
    return "Crabs " + Math.round(w.kph).toLocaleString() + "/h | " + rogueSessionKills.toLocaleString() + " kills | " +
        (rogueOthersNow.length ? rogueOthersNow.length + " at camp" : "camp free") + " | " + roguePhase;
}

function rogueHousekeeping() {
    if (alIsStopped()) return;
    var t = now();
    try {
        roguePublishState(false);
        rogueSelfSwiftness();
        if (typeof rogueUseElixirIfNeeded === "function") rogueUseElixirIfNeeded();
        rogueStatsFlush(false);
        if (t - rogueLastBaselineAt >= 60000) {
            rogueLastBaselineAt = t;
            rogueStatsUpdateBaseline();
        }
        if (t - rogueLastRareCheckAt >= 5000) {
            rogueLastRareCheckAt = t;
            rogueCheckRareDrops();
        }
        if (t - rogueLastSummaryAt >= 10 * 60 * 1000) {
            rogueLastSummaryAt = t;
            game_log("Rogue: " + rogueStatusLine() + " | " + rogueStats.totalKills.toLocaleString() + " kills in total, " + rogueStats.rare.length + " rare drop(s).", "#8eff8e");
        }
        if (!character.rip) set_message(rogueStatusLine());
        rogueRenderPanel();
    } catch (error) {
        rogueLogError("housekeeping", error);
    }
}

var ROGUE_PANEL_KEY = rogueStorageKey(character.name, "panel");

var rogueUiState = get(ROGUE_PANEL_KEY) || { open: false, x: null, y: null };

function rogueEscape(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
}

function rogueStatusRows() {
    var cfg = ROGUE_CONFIG.server;
    var w = rogueWindow(cfg.sampleWindowMs);
    var camp = rogueOthersNow.length ? rogueOthersNow.length + " other(s): " + rogueOthersNow.slice(0, 3).join(", ") : "free";
    var luck = rogueLuckState();
    return [
        ["Server", server.region + " " + server.id + (rogueOnTrioServer() ? " (with the Trio)" : "")],
        ["Doing", roguePhase],
        ["Kills / hour", Math.round(w.kph).toLocaleString() + "  (hop below " + Math.round(rogueThresholdKph()).toLocaleString() + ")"],
        ["Camp now", camp],
        ["Camp busy", Math.round(w.occupiedShare * 100) + "% of the last " + rogueFormatDuration(cfg.sampleWindowMs)],
        ["Server check", rogueServerWhy],
        ["Here for", rogueFormatDuration(now() - rogueStats.arrivedAt)],
        ["This session", rogueSessionKills.toLocaleString() + " kills in " + rogueFormatDuration(now() - rogueSessionStartedAt)],
        ["All time", rogueStats.totalKills.toLocaleString() + " kills, " + rogueStats.rare.length + " rare drop(s)"],
        ["Hops", String(rogueStats.hops.length) + (rogueStats.hops.length ? ", last " + rogueFormatDuration(now() - rogueStats.lastHopAt) + " ago" : "")],
        ["Too far", rogueTooFarTotal ? rogueTooFarTotal + " answer(s), last " + rogueFormatDuration(now() - rogueTooFarAt) + " ago" : "none"],
        ["Courier", rogueCourierStatus],
        ["Potions", quantity("hpot0") + " HP / " + quantity("mpot0") + " MP"],
        ["Free slots", String(rogueFreeSlots())],
        ["Merchant's Luck", luck.remainingMs ? rogueFormatDuration(luck.remainingMs) + " left" : "none"]
    ];
}

function rogueRenderPanel() {
    if (!rogueUiState.open || typeof parent === "undefined" || !parent.$) return;
    var body = parent.$("#rogue_status_body");
    if (!body.length) return;
    body.html(rogueStatusRows().map(function (row) {
        return "<div style='display:flex;justify-content:space-between;gap:10px;padding:1px 0'><span style='color:#888'>" + rogueEscape(row[0]) +
            "</span><span style='text-align:right;color:#e8e8e8'>" + rogueEscape(row[1]) + "</span></div>";
    }).join(""));
}

function rogueSavePanelState() {
    set(ROGUE_PANEL_KEY, rogueUiState);
}

function rogueClosePanel() {
    try { parent.$("#rogue_status_float").remove(); } catch (_) { }
    rogueUiState.open = false;
    rogueSavePanelState();
}

function rogueOpenPanel() {
    var $ = parent.$;
    if (!$ || $("#rogue_status_float").length) return;
    var top = rogueUiState.y === null ? 100 : rogueUiState.y;
    var left = rogueUiState.x === null ? 10 : rogueUiState.x;
    $("body").append(
        "<div id='rogue_status_float' style='position:fixed;top:" + top + "px;left:" + left + "px;z-index:" + alUiZIndex("dialog") + ";width:320px;" +
        "background:#0d0d1a;border:2px solid #d6a844;border-radius:8px;box-shadow:0 0 20px rgba(214,168,68,.25);font:11px \"Courier New\",monospace;color:#d0d0d0'>" +
        "<div class='rogue_status_head' style='background:#292111;padding:6px 10px;cursor:move;border-radius:6px 6px 0 0;display:flex;justify-content:space-between;" +
        "align-items:center;border-bottom:1px solid #343752;user-select:none'>" +
        "<span style='color:#f0c766;font-size:13px;font-weight:bold'>Rogue crab farm</span>" +
        "<span id='rogue_status_close' style='color:#999;font-size:18px;cursor:pointer;padding:0 4px'>&times;</span></div>" +
        "<div id='rogue_status_body' style='padding:8px 10px'></div></div>"
    );
    try {
        $("#rogue_status_float").draggable({
            handle: ".rogue_status_head", containment: "window",
            stop: function (event, ui) {
                rogueUiState.x = Math.round(ui.position.left);
                rogueUiState.y = Math.round(ui.position.top);
                rogueSavePanelState();
            }
        });
    } catch (_) { }
    $("#rogue_status_close").on("click", rogueClosePanel);
    rogueUiState.open = true;
    rogueSavePanelState();
    rogueRenderPanel();
}

function rogueTogglePanel() {
    if (parent.$("#rogue_status_float").length) rogueClosePanel();
    else rogueOpenPanel();
}

function rogueSetupPanel() {
    if (!ROGUE_CONFIG.ui.panel || !game.html || typeof add_top_button !== "function") return;
    add_top_button("rogue_status", "ROGUE", rogueTogglePanel);
    alRegisterCleanup(function () {
        try { parent.$("#rogue_status_float").remove(); } catch (_) { }
        try { clear_buttons(); } catch (_) { }
    });
    if (rogueUiState.open) rogueOpenPanel();
}

rogueStatsStart();

if (character.ctype !== "rogue") game_log("Rogue crab farmer is running on a " + character.ctype + ", not a Rogue: Rogue-only skills are not used.", "orange");

if (rogueOnPvpServer() && ROGUE_CONFIG.server.avoidPvp) game_log("Rogue: this is a PVP server, looking for another one.", "orange");

game_log("Rogue crab farmer active as " + character.name + " on " + server.region + " " + server.id + ". Hunting " + ROGUE_CONFIG.target.rareItems.join(", ") +
    " from " + ROGUE_CONFIG.target.monster + " (" + (rogueOnTrioServer() ? "the Trio is on this server" : "not with the Trio, which is fine") + ").", "green");

var rogueLeftPartyOf = character.party && ROGUE_CONFIG.trioNames.indexOf(character.party) !== -1 ? character.party : null;

if (rogueLeftPartyOf) {
    try {
        leave_party();
        game_log("Rogue: left " + rogueLeftPartyOf + "'s party (solo mode does not use the Trio).", "orange");
    } catch (error) {
        rogueLogError("leave party", error);
    }
}

roguePublishState(true);

rogueSetupPanel();

alTrackInterval(rogueTick, ROGUE_CONFIG.combat.loopMs);

alTrackInterval(rogueHousekeeping, 1000);
