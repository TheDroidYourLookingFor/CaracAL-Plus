/** MerchantTrioUI.23.js -- merged file: it now also holds the former MerchantTrioDashboard.43.js (slot compaction 2026-09-20: the CODE slots are capped at 100). */
function merchantTrioWindowUrl(name) {
    var targetPath = "/character/" + encodeURIComponent(name) + "/in/" +
        encodeURIComponent(server.region) + "/" + encodeURIComponent(server.id) + "/";
    var currentPath = "";
    try {
        currentPath = (parent.page && parent.page.url) || parent.window.location.pathname || "";
    } catch (_) { }
    currentPath = String(currentPath).split("?")[0].split("#")[0];
    var characterPath = /\/character\/[^/]+\/in\/[^/]+\/[^/]+\/?/i;
    if (characterPath.test(currentPath)) currentPath = currentPath.replace(characterPath, targetPath);
    else currentPath = targetPath;

    return currentPath;
}

function merchantTrioDeployWindow(name) {
    try {

        var hostWindow = parent && parent.window ? parent.window : window;
        var width = hostWindow.$ ? hostWindow.$(hostWindow).width() : hostWindow.innerWidth;
        var height = hostWindow.$ ? hostWindow.$(hostWindow).height() : hostWindow.innerHeight;
        hostWindow.open(merchantTrioWindowUrl(name), "", { width: width, height: height });
        return true;
    } catch (error) {
        game_log("Could not deploy " + name + ": " + (error.message || error), "orange");
        return false;
    }
}

function merchantTrioRemoveMetricsUi(name) {
    try {
        var $ = parent.$;
        if (!$) return;

        var trioMetricsState = !!(parent.__trioMetricsGraphsLoaded ||
            typeof parent.__trioMetricsGraphsToggle === "function");

        var button = $("#metricsbutton, .codebuttonmetrics").first();
        if (!button.length) {
            if (!trioMetricsState) return;
            $("#metricsDashboard, #metricsBackdrop").remove();
            try {
                delete parent.__trioMetricsGraphsLoaded;
                delete parent.__trioMetricsGraphsToggle;
                delete parent.__trioMetricsGraphsStart;
            } catch (_) { }
            return;
        }

        var owner = button.attr("data-trio-owner");

        if (owner && owner !== name) return;
        if (!owner && !trioMetricsState) return;

        $("#metricsbutton, .codebuttonmetrics, #metricsDashboard, #metricsBackdrop").remove();
        try {
            delete parent.__trioMetricsGraphsLoaded;
            delete parent.__trioMetricsGraphsToggle;
            delete parent.__trioMetricsGraphsStart;
        } catch (_) { }
    } catch (_) { }
}

function merchantTrioRuntimeCardHtml(name) {
    var status = merchantTrioRuntimeState(name);
    var watchdogEvent = merchantTrioWatchdogLatest(name);
    var modeLabel = status.mode === "window" ? "WINDOW" : "HEADLESS";
    var switchModeLabel = status.mode === "window" ? "HEADLESS" : "WINDOW";
    var locallyDisengaged = status.mode === "headless" && status.runnerState === "active";
    var locallyStarting = status.mode === "headless" &&
        (status.runnerState === "starting" || status.runnerState === "loading");
    var standby = !status.active && name === merchantTrioLeftOutName();
    var statusLabel = status.active ? "RUNNING" :
        (standby ? "STANDBY" : (status.explicitlyStopped ? "STOPPED" :
            (locallyDisengaged ? "DISENGAGED" : (locallyStarting ? "STARTING" : "OFFLINE"))));
    var statusColor = status.active ? "#66dd66" :
        (locallyDisengaged ? "#ffb454" : (locallyStarting ? "#8fdfff" : "#898ca3"));
    var watchdogText = standby ? "Standby: the Rogue " + merchantTrioRogueName() + " is in the Trio in its place (no automatic restart)" :
        (watchdogEvent ? "Watchdog: " + merchantFormatDuration(now() - watchdogEvent.at) +
            " ago — " + watchdogEvent.status.replace(/_/g, " ") : "Watchdog: no automatic restart recorded");
    var codeStateLabel = status.active ? "ENGAGED" :
        (standby ? "STANDBY" : (status.explicitlyStopped ? "STOPPED" :
            (locallyDisengaged ? "DISENGAGED" : (locallyStarting ? "STARTING" : "NOT DETECTED"))));
    return "<div class='m-metric merchant-trio-runtime-card'><div style='display:flex;justify-content:space-between;gap:6px;align-items:center'>" +
        "<div class='m-value' style='margin:0'>" + merchantEscape(name) + "</div>" +
        "<div class='m-label' style='color:" + statusColor + "'>" + statusLabel + "</div></div>" +
        "<div class='m-detail' style='margin:6px 0'>Current: " + modeLabel + "</div>" +
        "<div class='m-detail'>CODE: " + codeStateLabel + "</div>" +
        "<div class='m-detail' title='" + merchantEscape(watchdogEvent ? watchdogEvent.reason : watchdogText) + "'>" +
        merchantEscape(watchdogText) + "</div>" +
        "<div style='display:flex;gap:5px;flex-wrap:wrap'><button class='merchant_trio_runtime_mode' data-owner='" + merchantEscape(name) +
        "' style='flex:1;background:#292342;color:#d4b9ff;border:1px solid #8b6dcc;border-radius:4px;padding:4px 5px;cursor:pointer;font:9px \"Courier New\",monospace'>" +
        switchModeLabel + "</button><button class='merchant_trio_runtime_restart' data-owner='" + merchantEscape(name) +
        "' style='flex:1;background:#193047;color:#8fdfff;border:1px solid #4599bb;border-radius:4px;padding:4px 5px;cursor:pointer;font:9px \"Courier New\",monospace'>RESTART</button><button class='merchant_trio_runtime_power' data-owner='" + merchantEscape(name) +
        "' style='flex:1;background:" + (status.active ? "#3b1e27;color:#ff9eac;border-color:#c55a6b" : "#1a2f1a;color:#8eff8e;border-color:#44bb44") +
        ";border-width:1px;border-style:solid;border-radius:4px;padding:4px 5px;cursor:pointer;font:9px \"Courier New\",monospace'>" +
        (status.active ? "STOP" : "START") + "</button></div></div>";
}

function merchantTrioRuntimePanelHtml() {
    return [
        "<div id='merchant_trio_runtime_float' style='position:fixed;top:20px;right:25%;z-index:" + alUiZIndex("dialog") + ";width:610px;max-width:calc(100vw - 30px);max-height:70vh;display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #8b6dcc;border-radius:10px;box-shadow:0 0 30px rgba(139,109,204,.25);font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<style>#merchant_trio_runtime_float *{box-sizing:border-box}#merchant_trio_runtime_float .m-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}#merchant_trio_runtime_float .m-metric{background:#141525;border:1px solid #2d3048;border-radius:6px;padding:8px;min-width:0}#merchant_trio_runtime_float .m-label{color:#898ca3;font-size:9px;text-transform:uppercase;letter-spacing:.4px}#merchant_trio_runtime_float .m-value{color:#f0f1fa;font-size:13px;font-weight:bold;margin-top:2px;overflow:hidden;text-overflow:ellipsis}#merchant_trio_runtime_float .m-detail{color:#777b93;font-size:9px;margin-top:3px;line-height:1.35}</style>",
        "<div class='merchant_trio_runtime_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292342,#0d0d1a);user-select:none'>",
        "<span style='color:#d4b9ff;font-size:16px;font-weight:bold'>Trio Runtime</span>",
        "<button id='merchant_trio_runtime_restart_all' style='margin-left:auto;margin-right:10px;background:#193047;color:#8fdfff;border:1px solid #4599bb;border-radius:4px;padding:4px 7px;cursor:pointer;font:9px \"Courier New\",monospace'>RESTART ALL</button>",
        "<span id='merchant_trio_runtime_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div id='merchant_trio_runtime_content' style='overflow:auto;flex:1;min-height:0;padding:10px'>",
        "<div style='color:#898ca3;font-size:10px;line-height:1.4;margin-bottom:8px'>Choose whether each Trio character runs in a full window or native CODE mode. The Merchant watchdog restarts active characters whose heartbeat is stale and records the reason in Merchant LOG.</div>",
        "<div class='m-grid'>" + MERCHANT_TEAM.map(merchantTrioRuntimeCardHtml).join("") + "</div></div></div>"
    ].join("");
}

function openMerchantTrioRuntimePanel() {
    if (merchantTrioRuntimePanel) {
        merchantTrioRuntimePanel.remove();
        merchantTrioRuntimePanel = null;
        if (merchantTrioRuntimePanelInterval) merchantClearInterval(merchantTrioRuntimePanelInterval);
        merchantTrioRuntimePanelInterval = null;
        return;
    }
    parent.$("#merchant_trio_runtime_float").remove();
    parent.$("body").append(merchantTrioRuntimePanelHtml());
    merchantTrioRuntimePanel = parent.$("#merchant_trio_runtime_float");
    try { merchantTrioRuntimePanel.draggable({ handle: ".merchant_trio_runtime_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_trio_runtime_close").on("click", openMerchantTrioRuntimePanel);
    parent.$("#merchant_trio_runtime_restart_all").on("click", merchantTrioRestartAll);
    merchantTrioRuntimePanel.on("click.merchantTrioRuntime", ".merchant_trio_runtime_mode", function () {
        merchantTrioToggleMode(parent.$(this).attr("data-owner"));
    });
    merchantTrioRuntimePanel.on("click.merchantTrioRuntime", ".merchant_trio_runtime_power", function () {
        merchantTrioTogglePower(parent.$(this).attr("data-owner"));
    });
    merchantTrioRuntimePanel.on("click.merchantTrioRuntime", ".merchant_trio_runtime_restart", function () {
        merchantTrioRestartCurrent(parent.$(this).attr("data-owner"));
    });
    merchantTrioRuntimePanelInterval = merchantInterval(function () {
        var content = parent.$("#merchant_trio_runtime_content");
        if (!content.length) {
            merchantClearInterval(merchantTrioRuntimePanelInterval);
            merchantTrioRuntimePanelInterval = null;
            merchantTrioRuntimePanel = null;
            return;
        }
        content.html(
            "<div style='color:#898ca3;font-size:10px;line-height:1.4;margin-bottom:8px'>Choose whether each Trio character runs in a full window or native CODE mode. The Merchant watchdog restarts active characters whose heartbeat is stale and records the reason in Merchant LOG.</div>" +
            "<div class='m-grid'>" + MERCHANT_TEAM.map(merchantTrioRuntimeCardHtml).join("") + "</div>"
        );
    }, 2000);
}

(function checkMerchantTrioUIModules() {
    var required = [
        [37, "MerchantUICommon", "merchantEscape"],
        [38, "MerchantTrioCore", "merchantTrioWarriorState"],
        [40, "MerchantTrioInventory", "openMerchantTrioInventoryPanel"],
        [42, "MerchantTrioStats", "openMerchantTrioMetricsPanel"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant Trio UI modules not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function merchantTrioDashboardStatus(state, fresh) {
    if (!state || !fresh) return ["offline", "Offline"];
    if (state.rip) return ["dead", "Dead"];
    if (state.scriptPaused) return ["paused", "Paused"];
    if (state.town) return ["town", "Town"];
    if (state.setupComplete === false || state.readyForParty === false) return ["setup", "Not ready"];
    return ["ready", "Running"];
}

/**
 * The Rogue crab farmer (solo mode) is not a Trio member (it is not in MERCHANT_TEAM), but it publishes a courier request in the Trio's state format under its own
 * name (RogueCourier.88.js) and announces that name in ROGUE_PRESENCE_KEY. Returns { name, state, fresh } for the Rogue that last announced itself,
 * or null when there is none (or RogueConfig is not loaded). `fresh` uses the same heartbeat age as the Trio members.
 * A Rogue in trio mode is part of the Trio (merchantTrioActiveTeam(), it replaces the Ranger) and gets its frame in the Trio row, so it is not returned here.
 */
function merchantTrioDashboardRogue() {
    var presence = null;
    try { if (typeof ROGUE_PRESENCE_KEY !== "undefined") presence = get(ROGUE_PRESENCE_KEY); } catch (_) { }
    var name = presence && presence.name;
    if (!name || name === MERCHANT_CONFIG.merchant || MERCHANT_TEAM.indexOf(name) !== -1 ||
        merchantTrioActiveTeam().indexOf(name) !== -1) return null;
    var names = (typeof ROGUE_CONFIG !== "undefined" && ROGUE_CONFIG && ROGUE_CONFIG.rogueNames) || [];
    if (names.length && names.indexOf(name) === -1) return null;
    var state = merchantTrioDashboardState(name);
    return { name: name, state: state, fresh: merchantTrioDashboardStateIsFresh(state) };
}

/**
 * True when the Party Frames have nothing to warn about: either no Trio member is reporting at all (Rogue-only or Merchant-only session, which is
 * normal) or all of them are. Only a partly reporting Trio counts as "not ready" (red dot on the button).
 */
function merchantTrioDashboardPartyReady() {
    var fresh = merchantTrioDashboardFreshCount();
    return fresh === 0 || fresh === merchantTrioActiveTeam().length;
}

function merchantTrioDashboardHtml() {
    var currentTime = now();
    var cards = "";
    var freshCount = 0;
    var warriorState = merchantTrioDashboardState(MERCHANT_TEAM[0]);
    var targetData = merchantTrioDashboardTarget(merchantTrioDashboardStateIsFresh(warriorState) ? warriorState : null);
    var partyFrames = "";
    var frameCount = 1;
    var roleClasses = MERCHANT_TEAM.map(function (name) { return alTeam().classes[name] || "warrior"; });
    var roleLabels = roleClasses.map(function (ctype) { return ctype === "priest" ? "CLR" : ctype === "ranger" ? "RNG" : ctype.slice(0, 3).toUpperCase(); });

    function partyFrameNumber(value) {
        return Math.round(Number(value) || 0).toLocaleString();
    }

    function partyFrameAvatar(state, name, roleLabel) {
        var source = state;
        if (name === MERCHANT_CONFIG.merchant && character.name === name) source = character;
        if (source && !source.skin && typeof get_player === "function") {
            try {
                var seen = get_player(name);
                if (seen && seen.skin) source = { skin: seen.skin, cx: seen.cx, rip: source.rip };
            } catch (_) { }
        }
        if (source && source.skin && parent && typeof parent.sprite === "function") {
            try {
                return parent.sprite(source.skin, {
                    cx: source.cx || [], rip: source.rip, scale: 2, height: 50, overflow: true
                });
            } catch (_) { }
        }
        return "<div class='mtd-crown-avatar-fallback'>" + merchantEscape(roleLabel) + "</div>";
    }

    function partyFrameBar(label, value, maximum, color, displayValue) {
        var percent = merchantTrioDashboardPercent(value, maximum);
        return "<div class='mtd-crown-bar'><div class='mtd-crown-bar-text'>" + label + ": " +
            merchantEscape(displayValue === undefined ? partyFrameNumber(value) : displayValue) +
            "</div><div class='mtd-crown-bar-fill' style='width:" + percent + "%;background:" + color + "'></div></div>";
    }

    function partyFrameHtml(name, roleLabel, roleClass, state, fresh, showClose) {
        var liveState = state || {};
        if (name === MERCHANT_CONFIG.merchant && character.name === name) liveState = character;
        var maxHp = Number(liveState.max_hp) || 1;
        var maxMp = Number(liveState.max_mp) || 1;
        var maxXp = Number(liveState.max_xp) || 1;
        var level = Number(liveState.level);
        var map = liveState.map || "?";
        var xpPercent = Math.max(0, Math.min(100, (Number(liveState.xp) || 0) / maxXp * 100));
        var partyData = parent.party && parent.party[name];
        var share = partyData && Number(partyData.share);
        var html = "<div class='mtd-party-frame " + (fresh ? "" : "mtd-offline") + "'>";
        if (showClose) html += "<span id='merchant_trio_dashboard_close' class='mtd-party-frame-close' title='Close'>&times;</span>";
        var portraitClickable = MERCHANT_TEAM.indexOf(name) !== -1 || name === MERCHANT_CONFIG.merchant || roleClass === "rogue";
        var portraitClass = portraitClickable ? "mtd-crown-portrait mtd-crown-portrait-clickable" : "mtd-crown-portrait";
        var portraitOwner = portraitClickable ? " data-trio-inventory-owner='" + merchantEscape(name) + "' title='Open equipment'" : "";
        html += "<div class='" + portraitClass + "'" + portraitOwner + ">" + partyFrameAvatar(liveState, name, roleLabel) + "</div>";
        html += "<div class='mtd-crown-name' title='" + merchantEscape(name) + "'>" + merchantEscape(name) + "</div>";
        if (!state || !fresh) return html + "<div class='mtd-crown-empty'>OFFLINE</div></div>";
        html += "<div class='mtd-party-level'>LV: " +
            (Number.isFinite(level) && level > 0 ? level : "??") + "</div>";
        html += partyFrameBar("HP", liveState.hp, maxHp, "#FF0000");
        html += partyFrameBar("MP", liveState.mp, maxMp, "#0000FF");
        html += partyFrameBar("XP", xpPercent, 100, "#008000", xpPercent.toFixed(2) + "%");
        if (Number.isFinite(share)) {
            html += partyFrameBar("SHARE", share * 100, 100, "#008080", (share * 100).toFixed(2) + "%");
        }
        html += "<div class='mtd-party-map' title='" + merchantEscape(map) + "'>" +
            merchantEscape(map) + "</div>";
        html += "</div>";
        return html;
    }

    function targetFrameHtml(data) {
        var html = "<div class='mtd-party-frame mtd-target-frame " +
            (data.live ? "" : "mtd-offline") + "'>";
        var targetClickable = !!data.type;
        var targetPortraitAttrs = targetClickable ?
            " data-trio-monster-target='1' title='Open monster info'" : "";
        var targetPortraitClass = "mtd-crown-portrait" + (targetClickable ? " mtd-target-portrait-clickable" : "");
        if (data.type && typeof parent !== "undefined" && parent &&
            typeof parent.sprite === "function") {
            try {
                html += "<div class='" + targetPortraitClass + "'" + targetPortraitAttrs + ">" + parent.sprite(data.type, {
                    scale: 2, height: 50, overflow: true
                }) + "</div>";
            } catch (_) { }
        }
        if (!html.includes("mtd-crown-portrait")) {
            html += "<div class='" + targetPortraitClass + "'" + targetPortraitAttrs +
                "><div class='mtd-crown-avatar-fallback'>TARGET</div></div>";
        }
        html += "<div class='mtd-crown-name' title='" + merchantEscape(data.name) + "'>" +
            merchantEscape(data.name) + "</div>";
        html += "<div class='mtd-target-level'>" +
            (data.level ? "LV: " + data.level : "LV: ??") + "</div>";
        if (data.live) html += partyFrameBar("HP", data.hp, data.maxHp, "#FF0000");
        else html += "<div class='mtd-crown-empty'>NO TARGET</div>";
        var metricsReady = merchantTrioMetricsReady();
        html += "<div class='mtd-target-actions'>" +
            "<div class='mtd-target-row'>" +
            "<button id='mtd_trio_options_btn' class='mtd-target-btn mtd-target-btn-icon' title='Trio Options'>⚙</button>" +
            "<button id='mtd_trio_metrics_btn' class='mtd-target-btn mtd-target-btn-icon" + (metricsReady ? "" : " mtd-target-btn-notready") +
            "' title='" + (metricsReady ? "Trio Stats" : "No fresh Trio stats yet -- click to see what has been published") + "'>📈</button>" +
            "<button id='mtd_trio_runtime_btn' class='mtd-target-btn mtd-target-btn-icon' title='Trio Runtime'>🖥️</button>" +
            "</div>" +
            "<div class='mtd-target-row'>" +
            "<button id='mtd_trio_hunt_btn' class='mtd-target-btn mtd-target-btn-icon' title='Trio Hunt'>🎯</button>" +
            "<button id='mtd_trio_inventory_btn' class='mtd-target-btn mtd-target-btn-icon' title='View Trio Inventory'>🎒</button>" +
            "</div>" +
            "</div>";
        html += "</div>";
        return html;
    }

    var trioFrames = "";
    var trioTeam = merchantTrioActiveTeam();
    trioTeam.forEach(function (name) {
        var state = merchantTrioDashboardState(name);
        var fresh = merchantTrioDashboardStateIsFresh(state);
        if (fresh) freshCount++;
        var fixedIndex = MERCHANT_TEAM.indexOf(name);
        trioFrames += partyFrameHtml(name, fixedIndex !== -1 ? roleLabels[fixedIndex] : "ROG",
            fixedIndex !== -1 ? roleClasses[fixedIndex] : "rogue", state, fresh);
    });
    if (freshCount) {
        partyFrames += trioFrames;
        frameCount += trioTeam.length;
    }

    var rogue = merchantTrioDashboardRogue();
    if (rogue && rogue.fresh) {
        partyFrames += partyFrameHtml(rogue.name, "ROG", "rogue", rogue.state, true);
        frameCount++;
    }

    var merchantState = null;
    try { merchantState = get(MERCHANT_STATE_V3_KEY); } catch (_) { }
    var merchantFresh = merchantState && merchantState.updatedAt &&
        currentTime - merchantState.updatedAt <= MERCHANT_TRIO_DASHBOARD_STATE_MAX_AGE_MS;
    partyFrames += partyFrameHtml(MERCHANT_CONFIG.merchant, "MCH", "merchant", merchantState, merchantFresh, true);
    frameCount++;

    var targetFrame = "";
    if (freshCount || !(rogue && rogue.fresh)) targetFrame = targetFrameHtml(targetData);
    else frameCount--;

    return [
        "<style>",
        "#merchant_trio_dashboard_float *{box-sizing:border-box}",
        ".mtd-body{padding:0;color:#d7d9e8;font:12px 'Courier New',monospace}",
        ".mtd-party-grid{display:grid;grid-template-columns:repeat(var(--mtd-cols,5),100px);gap:6px;align-items:start;width:max-content}",
        ".mtd-party-frame{position:relative;width:100px;min-height:192px;background:#050505;border:4px solid gray;border-radius:0;padding:5px;min-width:0;text-align:center;box-shadow:inset 0 0 0 1px #222}",
         ".mtd-party-frame-close{position:absolute;top:0;right:1px;color:#999;font-size:14px;line-height:12px;cursor:pointer;padding:0 2px;z-index:2}.mtd-offline{opacity:.55}.mtd-crown-portrait{height:64px;display:flex;align-items:center;justify-content:center;overflow:hidden;margin-bottom:3px}.mtd-crown-portrait-clickable{cursor:pointer}.mtd-target-portrait-clickable{cursor:pointer}.mtd-crown-portrait>*{margin:0 auto}.mtd-crown-avatar-fallback{width:52px;height:52px;display:flex;align-items:center;justify-content:center;color:#ddd;background:#252525;font-size:11px;font-weight:bold}.mtd-crown-name{height:21px;line-height:21px;color:#fff;font-size:12px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}.mtd-party-level{height:18px;line-height:18px;color:#fff;font-size:11px;font-weight:bold;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}.mtd-target-level{height:18px;line-height:18px;color:#fff;font-size:11px;font-weight:bold;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}.mtd-crown-bar{position:relative;width:100%;height:20px;text-align:center;margin-top:3px;overflow:hidden}.mtd-crown-bar-text{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-weight:bold;font-size:11px;z-index:1;white-space:nowrap;color:#fff;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}.mtd-crown-bar-fill{position:absolute;top:0;left:0;bottom:0;height:20px;border:1px solid gray;box-sizing:border-box}.mtd-party-map{height:18px;line-height:18px;color:#fff;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}.mtd-crown-empty{height:20px;line-height:20px;color:#777;font-size:9px;margin-top:3px}",
        ".mtd-role{font-size:8px;padding:1px 3px;border-radius:3px;color:#fff}.mtd-role-warrior{background:#8b2020}.mtd-role-priest{background:#2d5a1e}.mtd-role-ranger{background:#1e3a5a}.mtd-role-merchant{background:#5a3f1e}",
        ".mtd-muted{font-size:9px;color:#777b93;margin-top:8px}",
        ".mtd-target-actions{margin-top:6px;display:flex;flex-direction:column;gap:4px}",
        ".mtd-target-row{display:flex;gap:4px}",
        ".mtd-target-btn{width:100%;background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;border-radius:4px;padding:3px 0;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;overflow:hidden}",
        ".mtd-target-btn-icon{flex:1 1 0;min-width:0;width:auto;font-size:13px;line-height:14px}",
        ".mtd-target-btn:hover{background:#1f4e59}",
        ".mtd-target-btn-notready{background:#2a2a1a;color:#998;border-color:#665}",
        ".mtd-target-btn-notready:hover{background:#34341f}",
        "@media (max-width:640px){.mtd-party-grid{grid-template-columns:repeat(2,100px)}}",
        "</style>",
        "<div class='mtd-body'><div class='mtd-party-grid' style='--mtd-cols:" + frameCount + "'>" + targetFrame + partyFrames + "</div></div>"
    ].join("");

    MERCHANT_TEAM.forEach(function (name, index) {
        var state = merchantTrioDashboardState(name);
        var fresh = merchantTrioDashboardStateIsFresh(state);
        if (fresh) freshCount++;
        var status = merchantTrioDashboardStatus(state, fresh);
        var hp = state ? Number(state.hp) || 0 : 0;
        var maxHp = state ? Number(state.max_hp) || 1 : 1;
        var mp = state ? Number(state.mp) || 0 : 0;
        var maxMp = state ? Number(state.max_mp) || 1 : 1;
        var xp = state ? Number(state.xp) || 0 : 0;
        var maxXp = state ? Number(state.max_xp) || 1 : 1;
        var age = state && state.updatedAt ? Math.max(0, Math.floor((currentTime - state.updatedAt) / 1000)) : null;
        var target = warriorState && (warriorState.monsterMode || warriorState.selectedMonster);
        var targetText = target && target !== "auto" ? target : "Auto target";
        var statusClass = status[0];

        cards += "<div class='mtd-card " + (fresh ? "" : "mtd-offline") + "'>";
        cards += "<div class='mtd-name mtd-" + roleClasses[index] + "'>" + merchantEscape(name) +
            " <span class='mtd-role mtd-role-" + roleClasses[index] + "'>" + roleLabels[index] + "</span></div>";
        cards += "<div class='mtd-status'><span class='mtd-dot mtd-dot-" + statusClass + "'></span>" +
            merchantEscape(status[1]) + (age === null ? "" : " · " + age + "s ago") + "</div>";
        if (!state || !fresh) {
            cards += "<div class='mtd-muted'>No fresh local-storage heartbeat.</div>";
        } else {
            cards += "<div class='mtd-bar-label'>HP " + hp + " / " + maxHp + "</div>";
            cards += "<div class='mtd-bar-wrap'><div class='mtd-bar' style='width:" +
                merchantTrioDashboardPercent(hp, maxHp) + "%;background:" +
                (merchantTrioDashboardPercent(hp, maxHp) < 30 ? "#cc3333" : "#45bd59") + "'></div></div>";
            cards += "<div class='mtd-bar-label'>MP " + mp + " / " + maxMp + "</div>";
            cards += "<div class='mtd-bar-wrap'><div class='mtd-bar' style='width:" +
                merchantTrioDashboardPercent(mp, maxMp) + "%;background:#3a91df'></div></div>";
            cards += "<div class='mtd-bar-label'>XP " + merchantFormatNumber(xp) + " / " +
                merchantFormatNumber(maxXp) + " (" + merchantTrioDashboardPercent(xp, maxXp) + "%)</div>";
            cards += "<div class='mtd-bar-wrap'><div class='mtd-bar' style='width:" +
                merchantTrioDashboardPercent(xp, maxXp) + "%;background:#1e73de'></div></div>";
            cards += "<div class='mtd-stats'>Lv <span>" + (state.level || "?") +
                "</span> · ATK <span>" + (state.attack || "?") + "</span> · " +
                merchantEscape(state.map || "?") + "</div>";
            cards += "<div class='mtd-stats'>Target <span>" + merchantEscape(targetText) + "</span></div>";
        }
        cards += "</div>";
    });

    var merchantState = null;
    try { merchantState = get(MERCHANT_STATE_V3_KEY); } catch (_) { }
    var merchantFresh = merchantState && merchantState.updatedAt &&
        currentTime - merchantState.updatedAt <= MERCHANT_TRIO_DASHBOARD_STATE_MAX_AGE_MS;
    var merchantStatus = merchantFresh ? (merchantState.phase || merchantState.courierPhase || "Running") : "Offline";
    cards += "<div class='mtd-card " + (merchantFresh ? "" : "mtd-offline") + "'>";
    cards += "<div class='mtd-name mtd-merchant'>" + merchantEscape(MERCHANT_CONFIG.merchant) +
        " <span class='mtd-role mtd-role-merchant'>MCH</span></div>";
    cards += "<div class='mtd-status'><span class='mtd-dot mtd-dot-" + (merchantFresh ? "ready" : "offline") +
        "'></span>" + merchantEscape(merchantStatus) + "</div>";
    if (merchantFresh) {
        cards += "<div class='mtd-stats'>" + merchantEscape(merchantState.map || "?") +
            " · " + (merchantState.freeSlots === undefined ? "?" : merchantState.freeSlots) + " free slots</div>";
    } else {
        cards += "<div class='mtd-muted'>No fresh local-storage heartbeat.</div>";
    }
    cards += "</div>";

    var targetText = warriorState && (warriorState.monsterMode || warriorState.selectedMonster);
    targetText = targetText || "Waiting for Warrior state";
    if (warriorState && warriorState.bossInterruptActive) {
        var interruptName = (typeof G !== "undefined" && G.monsters && G.monsters[warriorState.bossInterruptActive] &&
            G.monsters[warriorState.bossInterruptActive].name) || warriorState.bossInterruptActive;
        targetText += " \u2192 interrupting for " + interruptName;
    }
    var updatedText = freshCount ? "Last heartbeat " + Math.max(0, Math.floor((currentTime -
        Math.max.apply(null, MERCHANT_TEAM.map(function (name) {
            var state = merchantTrioDashboardState(name);
            return state && state.updatedAt || 0;
        }))) / 1000)) + "s ago" : "No Trio heartbeat found";

    return [
        "<style>",
        "#merchant_trio_dashboard_float *{box-sizing:border-box}",
        ".mtd-body{padding:10px;color:#d7d9e8;font:12px 'Courier New',monospace}",
        ".mtd-headline{color:#51d2e1;font-size:16px;font-weight:bold;border-bottom:1px solid #343752;padding-bottom:7px;margin-bottom:8px}",
        ".mtd-sub{color:#898ca3;font-size:10px;margin-bottom:9px}",
        ".mtd-target{background:#11232b;border:1px solid #3b8d9b;border-left:4px solid #51d2e1;border-radius:7px;padding:8px 10px;margin-bottom:9px}",
        ".mtd-target-label{color:#72e0eb;font-size:10px}.mtd-target-value{color:#fff;font-size:15px;font-weight:bold;margin-top:3px}",
        ".mtd-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}",
        ".mtd-card{background:#17182a;border:1px solid #343752;border-radius:7px;padding:8px;min-width:0}",
        ".mtd-offline{opacity:.55}.mtd-name{font-size:14px;font-weight:bold;margin-bottom:4px}.mtd-warrior{color:#ff6666}.mtd-priest{color:#66dd66}.mtd-ranger{color:#66aaff}.mtd-merchant{color:#e8bb55}",
        ".mtd-role{font-size:9px;padding:1px 4px;border-radius:3px;color:#fff}.mtd-role-warrior{background:#8b2020}.mtd-role-priest{background:#2d5a1e}.mtd-role-ranger{background:#1e3a5a}.mtd-role-merchant{background:#5a3f1e}",
        ".mtd-status{font-size:10px;color:#aaa;margin-bottom:5px}.mtd-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px}.mtd-dot-ready{background:#44bb44}.mtd-dot-setup,.mtd-dot-town{background:#ccaa22}.mtd-dot-paused{background:#66aaff}.mtd-dot-dead{background:#cc3333}.mtd-dot-offline{background:#666}",
        ".mtd-bar-label{font-size:9px;color:#999;margin-top:4px}.mtd-bar-wrap{height:7px;background:#090a12;border-radius:4px;overflow:hidden;margin-top:2px}.mtd-bar{height:100%;border-radius:4px}.mtd-stats{font-size:10px;color:#999;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mtd-stats span{color:#eee}.mtd-muted{font-size:10px;color:#777b93;margin-top:8px}",
        "@media (max-width:520px){.mtd-cards{grid-template-columns:1fr}}",
        "</style>",
        "<div class='mtd-body'><div class='mtd-headline'>Trio Dashboard</div>",
        "<div class='mtd-sub'>Local storage · " + freshCount + "/" + MERCHANT_TEAM.length +
            " Trio heartbeats fresh · " + updatedText + "</div>",
        "<div class='mtd-target'><div class='mtd-target-label'>CURRENT HUNT TARGET</div><div class='mtd-target-value'>" +
            merchantEscape(targetText) + "</div></div>",
        "<div class='mtd-cards'>" + cards + "</div></div>"
    ].join("");
}

var merchantTrioDashboardButtonLastState = null;

function merchantTrioDashboardUpdateButton() {
    var $ = parent.$;
    if (!$) return;
    var button = $("#merchant_trio_dashboard_button");
    if (!button.length) return;
    var freshCount = merchantTrioDashboardFreshCount();
    var ready = merchantTrioDashboardPartyReady();
    var title = ready ? "Party Frames" : "Party Frames · " + freshCount + "/" + merchantTrioActiveTeam().length + " local heartbeats fresh";

    var state = ready + "|" + title;
    if (state === merchantTrioDashboardButtonLastState) return;
    merchantTrioDashboardButtonLastState = state;
    var icon = button.find(".merchant_trio_dashboard_icon");
    var overlay = button.find(".merchant_trio_dashboard_not_ready_overlay");
    icon.css("filter", ready ? "none" :
        "grayscale(1) sepia(1) saturate(8) hue-rotate(315deg) brightness(.8)");
    button.css("border-color", ready ? "gray" : "#D33");
    overlay.toggle(!ready);
    button.attr("title", title);
}

/**
 * Party frame portraits: parent.sprite() draws bottom-anchored in a fixed box, so tall characters
 * (hats / hair) and large monsters (e.g. the Phoenix) overflow the portrait and get clipped.
 * After each render, measure the real sprite extents and scale + move the sprite so it sits
 * inside its portrait with its feet on the bottom edge.  Uses ratios only, so it is safe under CSS zoom.
 */
function merchantTrioDashboardFitPortraits(container) {
    try {
        parent.$(container).find(".mtd-crown-portrait").each(function () {
            var portrait = this, root = portrait.firstElementChild;
            if (!root || !root.style || root.style.position !== "relative") return;
            var rootWidth = parseFloat(root.style.width) || 0;
            var rr = root.getBoundingClientRect();
            var pr = portrait.getBoundingClientRect();
            if (!rootWidth || !rr.width || !pr.width || !pr.height) return;
            var z = rr.width / rootWidth;
            var left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
            for (var i = 0; i < root.children.length; i++) {
                var c = root.children[i].getBoundingClientRect();
                if (!c.width || !c.height) continue;
                left = Math.min(left, c.left); top = Math.min(top, c.top);
                right = Math.max(right, c.right); bottom = Math.max(bottom, c.bottom);
            }
            if (!isFinite(left)) return;
            var uw = (right - left) / z, uh = (bottom - top) / z;
            var k = Math.min(1, (pr.width / z) / uw, ((pr.height / z) - 2) / uh);
            if (!(k > 0)) return;
            var dx = ((pr.left + pr.right) / 2 - (left + right) / 2) / z;
            var dy = (pr.bottom - 2 * z - bottom) / z;
            root.style.transformOrigin = (((left + right) / 2 - rr.left) / z) + "px " + ((bottom - rr.top) / z) + "px";
            root.style.transform = "translate(" + dx + "px," + dy + "px) scale(" + k + ")";
        });
    } catch (_) { }
}

function openMerchantTrioDashboardPanel() {
    if (merchantTrioDashboardPanel) {
        merchantTrioDashboardPanel.remove();
        merchantTrioDashboardPanel = null;
        if (merchantTrioDashboardPanelInterval) merchantClearInterval(merchantTrioDashboardPanelInterval);
        merchantTrioDashboardPanelInterval = null;
        return;
    }

    parent.$("#merchant_trio_dashboard_float").remove();
    parent.$("body").append(
        "<div id='merchant_trio_dashboard_float' style='position:fixed;bottom:0;right:340px;z-index:" + alUiZIndex("panel") + ";width:max-content;max-width:100vw;max-height:80vh;display:flex;flex-direction:column;background:transparent;border:0;border-radius:0;box-shadow:none;font-family:\"Courier New\",monospace'>" +
        "<div id='merchant_trio_dashboard_content' style='overflow-y:auto;flex:1;min-height:0'></div></div>"
    );
    merchantTrioDashboardPanel = parent.$("#merchant_trio_dashboard_float");
    try { merchantTrioDashboardPanel.draggable({ handle: ".mtd-body", containment: "window" }); } catch (_) { }
    merchantTrioDashboardPanel.on("click", "#merchant_trio_dashboard_close", openMerchantTrioDashboardPanel);
    merchantTrioDashboardPanel.on("click.merchantTrioDashboard", ".mtd-crown-portrait-clickable", function (event) {
        event.stopPropagation();
        openMerchantTrioCharacterWindow(parent.$(this).attr("data-trio-inventory-owner"));
    });
    merchantTrioDashboardPanel.on("click.merchantTrioDashboard", ".mtd-target-portrait-clickable", function (event) {
        event.stopPropagation();
        openMerchantTrioMonsterInfoPanel();
    });
    merchantTrioDashboardPanel.on("click", "#mtd_trio_options_btn", function (e) { e.stopPropagation(); openMerchantTrioOptionsPanel(); });
    merchantTrioDashboardPanel.on("click", "#mtd_trio_hunt_btn", function (e) { e.stopPropagation(); openMerchantTrioHuntPanel(); });
    merchantTrioDashboardPanel.on("click", "#mtd_trio_inventory_btn", function (e) { e.stopPropagation(); openMerchantTrioInventoryPanel(); });
    merchantTrioDashboardPanel.on("click", "#mtd_trio_metrics_btn", function (e) { e.stopPropagation(); openMerchantTrioMetricsPanel(); });
    merchantTrioDashboardPanel.on("click", "#mtd_trio_runtime_btn", function (e) { e.stopPropagation(); if (typeof openMerchantTrioRuntimePanel === "function") openMerchantTrioRuntimePanel(); });
    parent.$("#merchant_trio_dashboard_content").html(merchantTrioDashboardHtml());
    merchantTrioDashboardFitPortraits(parent.$("#merchant_trio_dashboard_content"));
    merchantTrioDashboardPanelInterval = merchantInterval(function () {
        var content = parent.$("#merchant_trio_dashboard_content");
        if (!content.length) {
            merchantClearInterval(merchantTrioDashboardPanelInterval);
            merchantTrioDashboardPanelInterval = null;
            merchantTrioDashboardPanel = null;
            return;
        }
        content.html(merchantTrioDashboardHtml());
        merchantTrioDashboardFitPortraits(content);
    }, 2000);
}

var merchantTrioDashboardButtonInterval = null;

function merchantTrioDashboardAddButton() {
    var $ = parent.$;
    if (!$ || !$("#toprightcorner").length) return;
    $("#merchant_trio_dashboard_button").remove();
    var anchor = $("#merchant_trio_hunt_button").length ? $("#merchant_trio_hunt_button") :
        ($("#merchant_trio_options_button").length ? $("#merchant_trio_options_button") :
            ($("#merchant_trio_runtime_button").length ? $("#merchant_trio_runtime_button") :
                ($("#bankbutton").length ? $("#bankbutton") : $("#toprightcorner").children().first())));
    $("<div id='merchant_trio_dashboard_button' class='gamebutton' title='Party Frames' style='cursor:pointer;position:relative'>" +
        "<span class='merchant_trio_dashboard_icon'>👥</span>" +
        "<span class='merchant_trio_dashboard_not_ready_overlay' aria-hidden='true' style='display:none;position:absolute;top:3px;right:3px;width:9px;height:9px;border-radius:50%;background:#E13758;box-shadow:0 0 5px #FF334F;pointer-events:none'></span>" +
        "</div>")
        .on("click", openMerchantTrioDashboardPanel)
        .insertAfter(anchor);
    merchantTrioDashboardButtonLastState = null;
    merchantTrioDashboardUpdateButton();
    if (!merchantTrioDashboardButtonInterval) {
        merchantTrioDashboardButtonInterval = merchantInterval(merchantTrioDashboardUpdateButton, 500);
    }
}

function merchantTrioUICleanup() {
    try {
        if (typeof merchantTrioEquipmentSnapshotInterval !== "undefined" && merchantTrioEquipmentSnapshotInterval) {
            merchantClearInterval(merchantTrioEquipmentSnapshotInterval);
            merchantTrioEquipmentSnapshotInterval = null;
        }
        if (typeof merchantTrioDashboardPanelInterval !== "undefined" && merchantTrioDashboardPanelInterval) {
            merchantClearInterval(merchantTrioDashboardPanelInterval);
            merchantTrioDashboardPanelInterval = null;
        }
        if (typeof merchantTrioDashboardButtonInterval !== "undefined" && merchantTrioDashboardButtonInterval) {
            merchantClearInterval(merchantTrioDashboardButtonInterval);
            merchantTrioDashboardButtonInterval = null;
        }
        if (typeof merchantTrioInventoryPanelInterval !== "undefined" && merchantTrioInventoryPanelInterval) {
            merchantClearInterval(merchantTrioInventoryPanelInterval);
            merchantTrioInventoryPanelInterval = null;
        }
        if (typeof merchantTrioCharacterPanels !== "undefined" && merchantTrioCharacterPanels) {
            for (var owner in merchantTrioCharacterPanels) {
                if (merchantTrioCharacterPanels[owner]) merchantTrioCharacterPanels[owner].remove();
            }
            merchantTrioCharacterPanels = {};
        }
        if (typeof merchantTrioInventoryPanel !== "undefined" && merchantTrioInventoryPanel) {
            merchantTrioInventoryPanel.remove();
            merchantTrioInventoryPanel = null;
        }
        if (typeof merchantTrioMetricsPanelInterval !== "undefined" && merchantTrioMetricsPanelInterval) {
            merchantClearInterval(merchantTrioMetricsPanelInterval);
            merchantTrioMetricsPanelInterval = null;
        }
        if (typeof merchantTrioGraphsCleanup === "function") merchantTrioGraphsCleanup();
        if (typeof merchantTrioMetricsNoticeTimer !== "undefined" && merchantTrioMetricsNoticeTimer) {
            merchantClearTimeout(merchantTrioMetricsNoticeTimer);
            merchantTrioMetricsNoticeTimer = null;
        }
        if (typeof merchantTrioMetricsPanel !== "undefined" && merchantTrioMetricsPanel) {
            merchantTrioMetricsPanel.remove();
            merchantTrioMetricsPanel = null;
        }
    } catch (_) { }
    try {
        parent.$("#merchant_trio_inventory_float, #merchant_trio_metrics_float, #merchant_trio_character_float, .merchant-trio-character-float, [id^='merchant_trio_character_float_']").remove();
    } catch (_) { }
}

function merchantTrioUIDestroyHook() {
    merchantTrioUICleanup();
}

(function installMerchantTrioUIDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" && on_destroy !== merchantTrioUIDestroyHook ? on_destroy : null;
    on_destroy = function () {
        try {
            if (previousOnDestroy) previousOnDestroy();
        } finally {
            merchantTrioUIDestroyHook();
        }
    };
})();
