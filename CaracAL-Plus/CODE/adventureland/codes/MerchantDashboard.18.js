/** Full-only merchant server selection UI. */
function merchantServerBonusLabel(key) {
    return String(key).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ");
}

function merchantServerBonusValue(value) {
    if (value === null || value === undefined || value === false) return "";
    if (value === true) return "active";
    if (Array.isArray(value)) return value.map(merchantServerBonusValue).filter(Boolean).join(", ");
    if (typeof value === "object") {
        return Object.keys(value).map(function (key) {
            var part = merchantServerBonusValue(value[key]);
            return part ? merchantServerBonusLabel(key) + ": " + part : "";
        }).filter(Boolean).join(", ");
    }
    if (typeof value === "number" && value !== 0 && Math.abs(value) < 1) {
        return (value * 100).toFixed(1).replace(/\.0$/, "") + "%";
    }
    return String(value);
}

function merchantServerBonusText(entry) {
    var sources = [entry, entry && entry.status, entry && entry.info];
    var keys = ["bonus", "bonuses", "serverBonus", "server_bonus"];
    var raw;
    for (var i = 0; i < sources.length && raw === undefined; i++) {
        var source = sources[i];
        if (!source || typeof source !== "object") continue;
        for (var j = 0; j < keys.length; j++) {
            if (source[keys[j]] !== undefined) {
                raw = source[keys[j]];
                break;
            }
        }
    }
    if (raw !== undefined) {
        var formatted = merchantServerBonusValue(raw);
        return formatted ? "Bonus: " + formatted : "Bonus active";
    }
    return entry && entry.pvp ? "PVP" : "";
}

function merchantServerForSelection(selection) {
    var separator = (selection || "").indexOf("|");
    if (separator < 1) return null;
    var region = selection.substring(0, separator);
    var id = selection.substring(separator + 1);
    return merchantAvailableServers().filter(function (entry) {
        return entry.region === region && entry.name === id;
    })[0] || null;
}

function requestMerchantServerSwitch(region, id) {
    if (character.rip) return false;
    if (typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) {
        game_log("The Trio stays on its home server until the Ponty sweep is over.", "orange");
        return false;
    }
    var match = merchantAvailableServers().filter(function (entry) {
        return entry.region === region && entry.name === id;
    })[0];
    if (!match) return false;
    if (server.region === region && server.id === id) return "current";

    var request = {
        owner: MERCHANT_CONFIG.warrior,
        region: region,
        id: id,
        requestedAt: now(),
        commandId: character.name + ":" + now() + ":" + region + ":" + id,
        switchAt: null,
        cancelled: false
    };
    set(MERCHANT_SERVER_SWITCH_KEY, request);
    merchantActivity("courier", "Requested coordinated trio switch to " + region + " " + id + ".", "info");
    handleMerchantServerSwitch();
    return true;
}

function merchantServerOptionsHtml() {
    var servers = merchantAvailableServers();
    if (!servers.length) return "<option value=''>Server list unavailable</option>";
    return servers.map(function (entry) {
        var value = entry.region + "|" + entry.name;
        var isCurrent = server.region === entry.region && server.id === entry.name;
        var players = typeof entry.players === "number" ? " · " + entry.players + " players" : "";
        var pvpLabel = entry.pvp ? " · PVP" : "";
        var bonus = merchantServerBonusText(entry);
        var bonusLabel = bonus ? " · " + bonus : "";
        return "<option value='" + merchantEscape(value) + "'" + (isCurrent ? " selected" : "") + ">" +
            merchantEscape(entry.region + " " + entry.name + players + pvpLabel + bonusLabel) + "</option>";
    }).join("");
}

function refreshMerchantServerPanel() {
    var status = parent.$("#merchant_server_status");
    if (!status.length) return;
    var switchButton = parent.$("#merchant_server_switch");
    var request = merchantServerSwitchRequest();
    if (request && request.switchAt) {
        status.css("color", "#CCAA22").text("All ready; switching...");
        switchButton.prop("disabled", true);
    } else if (request) {
        status.css("color", "#CCAA22").text("Waiting for Trio readiness");
        switchButton.prop("disabled", true);
    } else {
        status.css("color", "#888").text("");
        switchButton.prop("disabled", false);
    }
    var selected = merchantServerForSelection(parent.$("#merchant_server_select").val());
    var bonus = selected && merchantServerBonusText(selected);
    parent.$("#merchant_server_bonus").css("color", bonus ? "#FFD98A" : "#888")
        .text(bonus || "No special bonus reported");
}

function buildMerchantServerHtml() {
    return [
        "<div id='merchant_server_float' style='position:fixed;top:95px;right:555px;z-index:" + alUiZIndex("dialog") + ";width:430px;",
        "background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;",
        "box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace;color:#D0D0D0'>",
        "<div class='merchant_server_head' style='background:linear-gradient(135deg,#292111,#0d0d1a);",
        "padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;",
        "justify-content:space-between;align-items:center;border-bottom:1px solid #343752;user-select:none'>",
        "<span style='color:#f0c766;font-size:15px;font-weight:bold'>Switch Trio Server</span>",
        "<span id='merchant_server_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span>",
        "</div><div style='padding:12px'>",
        "<div style='font-size:10px;color:#888;line-height:1.4;margin-bottom:8px'>",
        "Select a server; the Warrior coordinates a safe switch for all Trio characters.</div>",
        "<select id='merchant_server_select' style='box-sizing:border-box;width:100%;background:#151528;color:#EEE;",
        "border:1px solid #444;border-radius:4px;padding:6px;font:11px \"Courier New\",monospace'>",
        merchantServerOptionsHtml(), "</select>",
        "<div id='merchant_server_bonus' style='color:#FFD98A;font-size:10px;line-height:1.35;margin-top:7px'>",
        "Select a server to see its bonus.</div>",
        "<div style='display:flex;align-items:center;gap:8px;margin-top:10px'>",
        "<button id='merchant_server_switch' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;",
        "border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>Switch Trio</button>",
        "<span id='merchant_server_status' style='color:#66DD66;font-size:10px'></span>",
        "</div></div></div>"
    ].join("");
}

function switchMerchantServerFromPanel() {
    var selection = parent.$("#merchant_server_select").val() || "";
    var separator = selection.indexOf("|");
    if (separator < 1) {
        parent.$("#merchant_server_status").css("color", "#FF7777").text("Select a server");
        return;
    }
    var region = selection.substring(0, separator);
    var id = selection.substring(separator + 1);
    var result = requestMerchantServerSwitch(region, id);
    if (result === "current") {
        parent.$("#merchant_server_status").css("color", "#66DD66").text("Already here");
    } else if (!result) {
        parent.$("#merchant_server_status").css("color", "#FF7777").text("Server unavailable");
    } else {
        parent.$("#merchant_server_status").css("color", "#CCAA22").text("Switch requested...");
        parent.$("#merchant_server_switch").prop("disabled", true);
    }
}

function openMerchantServerPanel() {
    if (merchantServerPanel) {
        merchantServerPanel.remove();
        merchantServerPanel = null;
        if (merchantServerPanelInterval) clearInterval(merchantServerPanelInterval);
        merchantServerPanelInterval = null;
        return;
    }
    parent.$("#merchant_server_float").remove();
    parent.$("body").append(buildMerchantServerHtml());
    merchantServerPanel = parent.$("#merchant_server_float");
    try { merchantServerPanel.draggable({ handle: ".merchant_server_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_server_close").on("click", openMerchantServerPanel);
    parent.$("#merchant_server_switch").on("click", switchMerchantServerFromPanel);
    parent.$("#merchant_server_select").on("change", refreshMerchantServerPanel);
    refreshMerchantServerPanel();
    merchantServerPanelInterval = merchantInterval(function () {
        if (!parent.$("#merchant_server_float").length) {
            clearInterval(merchantServerPanelInterval);
            merchantServerPanelInterval = null;
            merchantServerPanel = null;
            return;
        }
        refreshMerchantServerPanel();
    }, 1000);
}
function merchantDashboardElapsedText() {
    return "Job: " + merchantFormatDuration(now() - mrt.actionStartedAt) +
        " · Current step: " + merchantFormatDuration(now() - mrt.stepStartedAt);
}

function merchantDashboardHtml() {
    var hpPct = Math.max(0, Math.min(100, Math.round(ratio(character.hp, character.max_hp) * 100)));
    var mpPct = Math.max(0, Math.min(100, Math.round(ratio(character.mp, character.max_mp) * 100)));
    var goldDelta = character.gold - mrt.sessionStartGold + (mrt.sessionGoldBanked || 0);
    var goldClass = goldDelta > 0 ? "m-positive" : (goldDelta < 0 ? "m-negative" : "m-neutral");
    var goldText = (goldDelta > 0 ? "+" : "") + merchantFormatNumber(goldDelta);
    var courierPhase = mrt.courierPhase === "idle" ? "Standing by" : mrt.courierPhase.replace(/_/g, " ");
    var courierMember = mrt.courierCurrentMember || "—";
    var gatherSkill = gatheringSkill();
    var gatherWait = gatherSkill ? gatheringCooldownMs(gatherSkill) : 0;
    var productionState = productionStatus();
    var deferredCraft = activeCraftDeferral();
    var merritReward = merchantMerritRewardTimer();
    var marketValue = MERCHANT_CONFIG.market.enabled ? "Enabled" : "Off";
    var marketDetail = "Stand automation";
    if (MERCHANT_CONFIG.market.enabled) {
        if (merritReward) {
            marketValue = "Gift in " + merchantFormatDuration(merritReward.remainingMs);
            marketDetail = "Stand open · Merrit reward cycle";
        } else if (now() < (mrt.marketRetryAt || 0)) {
            marketValue = "Retrying";
            marketDetail = "Next attempt in " + merchantFormatDuration(mrt.marketRetryAt - now());
        } else if (character.stand) {
            marketValue = "Open";
            marketDetail = "Stand open";
        } else {
            marketDetail = "Stand closed · waiting for scheduler";
        }
    }
    var mainLoopAge = Number(mrt.lastMainLoopAt) > 0 ? Math.max(0, now() - mrt.lastMainLoopAt) : Infinity;
    var vitalLoopAge = Number(mrt.lastVitalLoopAt) > 0 ? Math.max(0, now() - mrt.lastVitalLoopAt) : Infinity;
    var lifecycleStopped = typeof alIsStopped === "function" && alIsStopped();
    var schedulerStatus = lifecycleStopped ? "Stopped" : (mainLoopAge <= 7000 ? "Running" :
        (Number.isFinite(mainLoopAge) ? "Main loop stale" : "Waiting for first tick"));
    var schedulerDetail = lifecycleStopped ? "Script lifecycle is stopped" :
        "Main " + (Number.isFinite(mainLoopAge) ? merchantFormatDuration(mainLoopAge) + " ago" : "not seen") +
        " · vital " + (Number.isFinite(vitalLoopAge) ? merchantFormatDuration(vitalLoopAge) + " ago" : "not seen");
    var mluckTarget = MERCHANT_CONFIG.mluck.enabled !== false ? bestMluckTarget(true) : null;
    var mluckState = MERCHANT_CONFIG.mluck.enabled === false ? "Off" :
        (!skillOk("mluck") ? "Unavailable" : (mluckTarget ? "Target ready" : "No eligible target"));
    var mluckDetail = mluckTarget ? mluckTarget.name :
        (MERCHANT_CONFIG.mluck.enabled === false ? "Merchant's Luck disabled" :
            (!skillOk("mluck") ? "Skill cooldown or requirements not met" :
                (MERCHANT_CONFIG.mluck.patrol && MERCHANT_CONFIG.mluck.patrol.enabled ? "Patrol may find players" : "No player in range needing the buff")));
    var activeJob = character.rip ? "Respawning" : (mrt.escapePromise ? "Escaping" : mrt.action);
    var activeStep = character.rip ? "Waiting to respawn before resuming merchant work" :
        (mrt.escapePromise ? "Interrupting the current job to escape a threat" : mrt.currentStep);
    if (!character.rip && mrt.action === "Idle" && MERCHANT_CONFIG.gathering.enabled && gatherSkill && gatherWait > 0) {
        activeStep = "Waiting " + merchantFormatDuration(gatherWait) + " before the next " + gatherSkill +
            " attempt. Courier and other jobs can run meanwhile.";
    }

    var css = [
        "<style>",
        "#merchant_dashboard_float *{box-sizing:border-box}",
        ".m-body{padding:10px;color:#d7d9e8;font:12px 'Courier New',monospace}",
        ".m-summary{display:grid;grid-template-columns:1.2fr .8fr;gap:8px;margin-bottom:9px}",
        ".m-card{background:#17182a;border:1px solid #343752;border-radius:7px;padding:9px}",
        ".m-current{background:#11232b;border:1px solid #3b8d9b;border-left:4px solid #51d2e1;border-radius:7px;padding:10px;margin:9px 0;overflow-wrap:anywhere}",
        ".m-current-head{display:flex;justify-content:space-between;gap:8px;align-items:center;color:#72e0eb;font-size:11px}",
        ".m-current-job{font-size:15px;font-weight:bold;color:#fff;margin:6px 0}",
        ".m-current-step{font-size:12px;line-height:1.45;color:#d2e7eb}",
        ".m-scheduler-health{font-size:10px;line-height:1.4;color:#aab7cf;margin-top:7px}",
        ".m-current-time{font-size:10px;color:#98b9c1;margin-top:7px}",
        ".m-name{color:#e8bb55;font-size:15px;font-weight:bold;margin-bottom:4px}",
        ".m-muted{color:#898ca3;font-size:10px}",
        ".m-bar-label{font-size:10px;color:#a9acc0;margin-top:6px}",
        ".m-bar-wrap{height:8px;background:#090a12;border-radius:4px;overflow:hidden;margin-top:2px}",
        ".m-bar{height:100%;border-radius:4px}",
        ".m-section{border-top:1px solid #343752;padding-top:9px;margin-top:9px}",
        ".m-title{color:#51d2e1;font-size:13px;margin-bottom:7px}",
        ".m-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.m-grid-two{grid-template-columns:repeat(2,1fr)}",
        ".m-metric{background:#141525;border:1px solid #2d3048;border-radius:6px;padding:7px;min-width:0}",
        ".m-label{color:#898ca3;font-size:9px;text-transform:uppercase;letter-spacing:.4px}",
        ".m-value{color:#f0f1fa;font-size:13px;font-weight:bold;margin-top:2px;overflow:hidden;text-overflow:ellipsis}",
        ".m-detail{color:#777b93;font-size:9px;margin-top:2px}",
        ".m-positive{color:#5bd46d}.m-negative{color:#ef6868}.m-neutral{color:#f0f1fa}",
        ".m-live{display:inline-block;width:7px;height:7px;border-radius:50%;background:#54d66a;box-shadow:0 0 6px #54d66a;margin-right:5px}",
        "</style>"
    ].join("");

    var html = css + "<div class='m-body'>";
    html += "<div class='m-summary'><div class='m-card'>";
    html += "<div class='m-name'>" + merchantEscape(character.name) + " <span class='m-muted'>MERCHANT · LV " + character.level + "</span></div>";
    html += "<div><span class='m-live'></span>" + merchantEscape(mrt.phase) + "</div>";
    html += "<div class='m-bar-label'>HP " + character.hp + " / " + character.max_hp + "</div>";
    html += "<div class='m-bar-wrap'><div class='m-bar' style='width:" + hpPct + "%;background:#45bd59'></div></div>";
    html += "<div class='m-bar-label'>MP " + character.mp + " / " + character.max_mp + "</div>";
    html += "<div class='m-bar-wrap'><div class='m-bar' style='width:" + mpPct + "%;background:#3a91df'></div></div></div>";
    html += "<div class='m-card'><div class='m-label'>Location</div><div class='m-value'>" +
        merchantEscape(character.map) + "</div><div class='m-detail'>" + server.region + " " + server.id +
        " · " + Math.round(character.x) + ", " + Math.round(character.y) + "</div>";
    html += "<div class='m-label' style='margin-top:8px'>Uptime</div><div class='m-value'>" +
        merchantFormatDuration(now() - mrt.sessionStartedAt) + "</div></div></div>";

    html += "<div class='m-current'><div class='m-current-head'><strong>CURRENTLY DOING</strong>" +
        "<span>SCHEDULER " + merchantEscape(schedulerStatus.toUpperCase()) + "</span></div><div class='m-current-job'>" + merchantEscape(activeJob) +
        "</div><div class='m-current-step'>" + merchantEscape(activeStep) + "</div>";
    html += "<div class='m-scheduler-health'>Scheduler: <strong>" + merchantEscape(schedulerStatus) +
        "</strong> · " + merchantEscape(schedulerDetail) + "</div>";

    html += "<div class='m-current-time'><span id='m18_elapsed'></span></div></div>";
    if (deferredCraft) {
        html += "<div class='m-card' style='margin-bottom:9px;color:#e8bb55;font-size:11px;line-height:1.45'>" +
            "<strong>Deferred crafting</strong><br>" + merchantEscape(deferredCraft.reason) +
            "<br><span class='m-muted'>Recheck in " + merchantFormatDuration(deferredCraft.retryAt - now()) +
            ". Other merchant jobs continue.</span></div>";
    }

    html += "<div class='m-section'><div class='m-title'>Courier Operation</div><div class='m-grid'>";
    html += "<div class='m-metric'><div class='m-label'>Status</div><div class='m-value'>" + merchantEscape(courierPhase) +
        "</div><div class='m-detail'>Current: " + merchantEscape(courierMember) + "</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Trips</div><div class='m-value'>" + mrt.sessionCourierTrips +
        "</div><div class='m-detail'>" + mrt.sessionDeliveries + " deliveries</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Pickups</div><div class='m-value'>" + mrt.sessionPickupStacks +
        "</div><div class='m-detail'>Stacks collected</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Junk sold</div><div class='m-value'>" + mrt.sessionJunkStacksSold +
        "</div><div class='m-detail'>Protected loot banked</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Last client</div><div class='m-value'>" +
        merchantEscape(mrt.lastCourierService) + "</div><div class='m-detail'>Most recent service</div></div></div></div>";

    html += "<div class='m-section'><div class='m-title'>Inventory and Funds</div><div class='m-grid m-grid-two'>";
    html += "<div class='m-metric'><div class='m-label'>Gold</div><div class='m-value'>" + merchantFormatNumber(character.gold) +
        "</div><div class='m-detail " + goldClass + "'>" + goldText + " net</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Potions</div><div class='m-value'>" + quantity("hpot0") + " / " + quantity("mpot0") +
        "</div><div class='m-detail'>HP / MP available</div></div></div></div>";

    html += "<div class='m-section'><div class='m-title'>Gathering</div><div class='m-grid m-grid-two'>";
    html += merchantGatheringMetricHtml("mining") + merchantGatheringMetricHtml("fishing") + "</div></div>";

    html += "<div class='m-section'><div class='m-title'>Automation</div><div class='m-grid m-grid-two'>";
    html += "<div class='m-metric'><div class='m-label'>Production</div><div class='m-value'>" +
        merchantEscape(productionState.label) +
        "</div><div class='m-detail'>" + merchantEscape(productionState.detail) + "</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Market</div><div class='m-value'>" +
        merchantEscape(marketValue) + "</div><div class='m-detail'>" + merchantEscape(marketDetail) + "</div></div></div></div>";
    html += "<div class='m-section'><div class='m-title'>Merchant's Luck</div><div class='m-grid'>";
    html += "<div class='m-metric'><div class='m-label'>Current status</div><div class='m-value'>" +
        merchantEscape(mluckState) + "</div><div class='m-detail'>" + merchantEscape(mluckDetail) + "</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Trio casts</div><div class='m-value'>" +
        mrt.sessionMluckTrio + "</div><div class='m-detail'>This session</div></div>";
    html += "<div class='m-metric'><div class='m-label'>Other players</div><div class='m-value'>" +
        mrt.sessionMluckOther + "</div><div class='m-detail'>This session</div></div></div></div>";
    return html + "</div>";
}

var merchantDashboardLastHtml = null;

var merchantDashboardLastRenderAt = 0;

function merchantRenderDashboardContent(content, force) {
    if (!content || !content.length) return false;
    var timestamp = now();
    var elapsedText = merchantDashboardElapsedText();

    if (!force && !_dashboardDirty && timestamp - merchantDashboardLastRenderAt < 5000) {

        content.find("#m18_elapsed").text(elapsedText);
        return true;
    }
    var html = merchantDashboardHtml();
    if (html !== merchantDashboardLastHtml) {
        content.html(html);
        merchantDashboardLastHtml = html;
    }

    content.find("#m18_elapsed").text(elapsedText);
    merchantDashboardLastRenderAt = timestamp;
    _dashboardDirty = false;
    return true;
}

function requestPontyRun() {
    if (!MERCHANT_CONFIG.ponty || !MERCHANT_CONFIG.ponty.enabled) {
        game_log("Ponty buying is disabled in configuration.", "orange");
        merchantActivity("market", "Manual Ponty request ignored because Ponty buying is disabled.", "warning");
        return false;
    }
    if (typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) {
        mrt.forcePonty = false;
        setMerchantStep("Ponty server sweep already in progress");
        merchantActivity("market", "Manual Ponty request is already covered by the active server sweep.", "info");
        return true;
    }
    mrt.forcePonty = true;
    game_log("Ponty run queued from the merchant dashboard.", "#f0c766");
    merchantActivity("market", "Manual Ponty run requested from the dashboard.", "info");
    mainLoop();
    return true;
}

function openMerchantPanel() {
    if (merchantPanel) {
        merchantPanel.remove();
        merchantPanel = null;
        if (merchantPanelInterval) clearInterval(merchantPanelInterval);
        merchantPanelInterval = null;
        merchantDashboardLastHtml = null;
        merchantDashboardLastRenderAt = 0;
        return;
    }

    parent.$("#merchant_dashboard_float").remove();
    var merchantLogButton = typeof openMerchantLogPanel === "function" ?
        "<button id='merchant_log' style=\"background:#172f3d;color:#8edfff;border:1px solid #4599bb;border-radius:4px;padding:3px 7px;cursor:pointer;font:10px 'Courier New',monospace;white-space:nowrap;flex:0 0 auto\">LOG</button>" : "";
    var html = [
        "<div id='merchant_dashboard_float' style='position:fixed;top:115px;right:5px;z-index:" + alUiZIndex("panel") + ";",
        "width:500px;max-height:80vh;display:flex;flex-direction:column;background:#0d0d1a;",
        "border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);",
        "font-family:\"Courier New\",monospace'>",
        "<div class='merchant_dashboard_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;",
        "display:flex;flex-direction:column;gap:6px;border-bottom:1px solid #343752;",
        "background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none'>",
        "<span style='display:flex;justify-content:space-between;align-items:center'>",
        "<span style='color:#f0c766;font-size:16px;font-weight:bold;white-space:nowrap'>Merchant Dashboard</span>",
        "<span id='merchant_dashboard_close' style='color:#999;font-size:20px;line-height:18px;cursor:pointer;padding:0 4px'>&times;</span>",
        "</span>",
        "<span style='display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:4px;flex-wrap:nowrap'>",
        "<button id='merchant_config' style='background:#292342;color:#d4b9ff;border:1px solid #8b6dcc;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>CONFIG</button>",
        merchantLogButton,
        "<button id='merchant_ponty_now' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>PONTY</button>",
        "<button id='merchant_server' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>SERVER</button>",
        "<button id='merchant_courier_now' style='background:#1a2f1a;color:#8eff8e;border:1px solid #44bb44;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>COURIER</button>",
        "<button id='merchant_mluck_patrol_now' style='background:#2f2440;color:#e1c7ff;border:1px solid #a56dcc;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>PATROL</button>",
        "<button id='merchant_bank_now' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;",
        "border-radius:4px;padding:3px 7px;cursor:pointer;font:10px \"Courier New\",monospace;white-space:nowrap;flex:0 0 auto'>BANK NOW</button>",
        "</span></div><div id='merchant_dashboard_content' style='overflow-y:auto;flex:1;min-height:0'></div></div>"
    ].join("");
    parent.$("body").append(html);
    merchantPanel = parent.$("#merchant_dashboard_float");
    try { merchantPanel.draggable({ handle: ".merchant_dashboard_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_dashboard_close").on("click", openMerchantPanel);
    if (typeof openMerchantConfigPanel === "function") parent.$("#merchant_config").on("click", openMerchantConfigPanel);
    if (typeof openMerchantLogPanel === "function") parent.$("#merchant_log").on("click", openMerchantLogPanel);
    parent.$("#merchant_ponty_now").on("click", requestPontyRun);
    parent.$("#merchant_server").on("click", openMerchantServerPanel);
    parent.$("#merchant_bank_now").on("click", function () {
        mrt.forceBank = true;
        game_log("Bank run queued from the merchant dashboard.", "green");
        merchantActivity("banking", "Bank run queued from the dashboard.", "info");
    });
    parent.$("#merchant_courier_now").on("click", requestCourierTrip);
    parent.$("#merchant_mluck_patrol_now").on("click", requestMluckPatrol);
    merchantDashboardLastHtml = null;
    merchantDashboardLastRenderAt = 0;
    _dashboardDirty = true;
    merchantRenderDashboardContent(parent.$("#merchant_dashboard_content"), true);
    merchantPanelInterval = merchantInterval(function () {
        var content = parent.$("#merchant_dashboard_content");
        if (!content.length) {
            clearInterval(merchantPanelInterval);
            merchantPanelInterval = null;
            merchantPanel = null;
            return;
        }
        merchantRenderDashboardContent(content, false);
    }, 1000);
}

function merchantDashboardAddButton() {
    var $ = parent.$;
    if (!$ || !$("#toprightcorner").length) return;
    $("#merchant_dashboard_button, .codebuttonmerchant_dashboard").remove();
    if (typeof buttons !== "undefined" && buttons) delete buttons.merchant_dashboard;
    $("<div id='merchant_dashboard_button' class='gamebutton' title='Merchant Dashboard' style='cursor:pointer'>🏪</div>")
        .on("click", openMerchantPanel)
        .insertAfter($("#toprightcorner").children().first());
}

async function restockMerchantPotionReserve(reason) {
    reason = reason || "Potion";
    var hpOnHand = Math.max(0, quantity("hpot0"));
    var mpOnHand = Math.max(0, quantity("mpot0"));
    var hpTarget = MERCHANT_CONFIG.courier.personalHpStock;
    var mpTarget = MERCHANT_CONFIG.courier.personalMpStock;
    var needHp = Math.max(0, hpTarget - hpOnHand);
    var needMp = Math.max(0, mpTarget - mpOnHand);
    if (!needHp && !needMp) return false;

    merchantActivity("supplies", reason + " potion reserve restock requested.", "info");
    try {
        merchantCheckpoint();
        await merchantGoNpc(find_npc("fancypots"), "fancypots");
        merchantCheckpoint();
        var reserveGold = Math.max(0, MERCHANT_CONFIG.courier.shoppingGoldReserve || 0);
        var budget = Math.max(0, Math.floor(character.gold - reserveGold));
        var hpPrice = Math.max(0, Number(G.items.hpot0 && G.items.hpot0.g) || 0);
        var mpPrice = Math.max(0, Number(G.items.mpot0 && G.items.mpot0.g) || 0);
        var hpBuy = needHp;
        var mpBuy = needMp;
        var fullCost = hpBuy * hpPrice + mpBuy * mpPrice;
        if (fullCost > budget && fullCost > 0) {
            var fraction = budget / fullCost;
            hpBuy = hpPrice ? Math.floor(hpBuy * fraction) : 0;
            mpBuy = mpPrice ? Math.floor(mpBuy * fraction) : 0;
            var remainingBudget = Math.max(0, budget - hpBuy * hpPrice - mpBuy * mpPrice);
            if (hpPrice && hpBuy < needHp) {
                var extraHp = Math.min(needHp - hpBuy, Math.floor(remainingBudget / hpPrice));
                hpBuy += extraHp;
                remainingBudget -= extraHp * hpPrice;
            }
            if (mpPrice && mpBuy < needMp) {
                mpBuy += Math.min(needMp - mpBuy, Math.floor(remainingBudget / mpPrice));
            }
        }
        if (hpBuy && hpPrice) await merchantAwait(reason + " HP purchase", buy("hpot0", hpBuy));
        merchantCheckpoint();
        if (mpBuy && mpPrice) await merchantAwait(reason + " MP purchase", buy("mpot0", mpBuy));
        if (hpBuy < needHp || mpBuy < needMp) {
            merchantActivity("supplies", reason + " potion reserve was capped by available gold.", "warning");
        } else {
            merchantActivity("supplies", reason + " potion reserve restored to " + hpTarget + " HP / " + mpTarget + " MP.", "success");
        }
    } catch (error) {
        logError(reason + " potion restock", error, "supplies");
    }
    return true;
}

async function initialSetup() {
    mrt.lastStartupPotionAttempt = now();
    if (!startupPotionRestockNeeded() || !startupPotionRestockAffordable()) {
        mrt.phase = "Idle";
        return false;
    }
    game_log("Buying starter potions...", "#8888FF");
    await restockMerchantPotionReserve("Startup");
    mrt.phase = "Idle";
}

function startupPotionRestockNeeded() {
    return quantity("hpot0") < MERCHANT_CONFIG.courier.personalHpStock ||
        quantity("mpot0") < MERCHANT_CONFIG.courier.personalMpStock;
}

function startupPotionRestockAffordable() {
    var hpPrice = Math.max(0, Number(G.items.hpot0 && G.items.hpot0.g) || 0);
    var mpPrice = Math.max(0, Number(G.items.mpot0 && G.items.mpot0.g) || 0);
    var prices = [hpPrice, mpPrice].filter(function (price) { return price > 0; });
    var minimumPrice = prices.length ? Math.min.apply(Math, prices) : 0;
    return minimumPrice > 0 && character.gold -
        Math.max(0, MERCHANT_CONFIG.courier.shoppingGoldReserve || 0) >= minimumPrice;
}

(function () {

    ["__merchantV3Cleanup", "__merchantV2Cleanup", "__merchantReloadCleanup"].forEach(function (key) {
        var previous = parent[key];
        if (!previous) return;
        (previous.intervals || []).forEach(function (id) { clearInterval(id); });
        (previous.timeouts || []).forEach(function (id) { clearTimeout(id); });
        (previous.listeners || []).forEach(removeMerchantCharacterListener);
    });
    parent.__merchantV3Cleanup = { intervals: [], timeouts: [], listeners: [] };
})();

(function removeDeprecatedMerchantTopButtons() {
    try {
        ["merchant_config_v3", "merchant_loot_v3", "merchant_anniversary_v4", "merchant_server", "merchant_dashboard", "merchant_bank_viewer", "merchant_trio_inventory"].forEach(function (id) {
            parent.$(".codebutton" + id).remove();
            if (typeof buttons !== "undefined" && buttons) delete buttons[id];
        });
    } catch (_) { }
    try {
        parent.$("#merchant_dashboard_button, #merchant_trio_dashboard_button, #merchant_trio_dashboard_float, #trio_float").remove();
        if (typeof merchantTrioDashboardPanelInterval !== "undefined" && merchantTrioDashboardPanelInterval) {
            clearInterval(merchantTrioDashboardPanelInterval);
            merchantTrioDashboardPanelInterval = null;
        }
        if (typeof merchantTrioDashboardPanel !== "undefined") merchantTrioDashboardPanel = null;
    } catch (_) { }
})();

if (Array.isArray(savedReturnQueue)) mrt.courierReturnQueue = savedReturnQueue;

if (character.name !== MERCHANT_CONFIG.merchant || character.ctype !== "merchant") {
    game_log("merchant-v7.js is only for " + MERCHANT_CONFIG.merchant + ".", "red");
    throw new Error("Wrong character: " + character.name);
}

merchantOn("item_received", function (data) {

    invalidateInventoryCaches();
    if (!data || MERCHANT_TEAM.indexOf(data.from) === -1) return;
    courierReceivedStacks[data.from] = (courierReceivedStacks[data.from] || 0) + 1;
    mrt.sessionPickupStacks++;
});

merchantOn("cm", function (msg) {
    if (!msg || !msg.message) return;
    var cmd = msg.message;
    var inventoryResponse = typeof MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE !== "undefined" && cmd.type === MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE;
    var trioMember = inventoryResponse && typeof merchantTrioActiveTeam === "function" && merchantTrioActiveTeam().indexOf(msg.name) !== -1;
    if (!isTrusted(msg.name) && !trioMember) return;
    if (typeof MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE !== "undefined" &&
        typeof merchantTrioInventoryPending !== "undefined" &&
        cmd.type === MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE) {
        if ((MERCHANT_TEAM.indexOf(msg.name) === -1 && !trioMember) ||
            merchantTrioInventoryPending[msg.name] !== cmd.requestId ||
            !Array.isArray(cmd.items)) return;
        set(merchantTrioInventoryResponseKey(msg.name), {
            name: msg.name,
            items: cmd.items,
            size: typeof cmd.size === "number" ? cmd.size : cmd.items.length,
            slots: cmd.slots && typeof cmd.slots === "object" ? cmd.slots : null,
            gold: typeof cmd.gold === "number" && isFinite(cmd.gold) ? Math.max(0, Math.round(cmd.gold)) : null,
            updatedAt: typeof cmd.updatedAt === "number" ? cmd.updatedAt : now()
        });
        if (cmd.slots && typeof merchantTrioStoreEquipmentSnapshot === "function") {
            merchantTrioStoreEquipmentSnapshot(msg.name, cmd.slots, cmd.updatedAt);
        }
        delete merchantTrioInventoryPending[msg.name];
        if (typeof merchantRefreshTrioInventoryPanel === "function") merchantRefreshTrioInventoryPanel();
        return;
    }
    if (cmd.type !== "merchant") return;

    if (cmd.action === "status") {
        send_cm(msg.name, { type: "merchant_status", status: statusSnapshot() });
    } else if (cmd.action === "bank") {
        mrt.forceBank = true;
        merchantActivity("banking", "Bank run requested by " + msg.name + ".", "info");
    } else if (cmd.action === "supply" && MERCHANT_CONFIG.supplies.enabled) {
        if (!enqueuePendingDelivery({ receiver: msg.name, item: cmd.item, quantity: cmd.quantity })) return;
        merchantActivity("supplies", "Supply request from " + msg.name + ": " +
            (cmd.quantity || 1) + " × " + cmd.item + ".", "info");
    } else if (cmd.action === "gold" && MERCHANT_CONFIG.supplies.enabled) {
        if (!enqueuePendingDelivery({ receiver: msg.name, gold: cmd.quantity })) return;
        merchantActivity("supplies", "Gold request from " + msg.name + ": " +
            Math.max(0, Math.floor(cmd.quantity || 0)).toLocaleString() + ".", "info");
    }
});

try {
    if (typeof merchantTrioEquipmentSnapshotInterval !== "undefined" && merchantTrioEquipmentSnapshotInterval) {
        clearInterval(merchantTrioEquipmentSnapshotInterval);
        merchantTrioEquipmentSnapshotInterval = null;
    }
    if (typeof merchantTrioCharacterPanels !== "undefined" && merchantTrioCharacterPanels) {
        for (var owner in merchantTrioCharacterPanels) {
            if (merchantTrioCharacterPanels[owner]) merchantTrioCharacterPanels[owner].remove();
        }
        merchantTrioCharacterPanels = {};
    }
} catch (_) { }
try { parent.$("#merchant_dashboard_button, .codebuttonmerchant_dashboard, #merchant_dashboard_float").remove(); } catch (_) { }
try { parent.$("#merchant_trio_runtime_float").remove(); } catch (_) { }
try { parent.$("#merchant_trio_inventory_float").remove(); } catch (_) { }
try { parent.$("#merchant_trio_character_float").remove(); } catch (_) { }
try { parent.$(".merchant-trio-character-float, [id^='merchant_trio_character_float_']").remove(); } catch (_) { }
try { parent.$("#merchant_server_float").remove(); } catch (_) { }
try { parent.$("#merchant_log_float").remove(); } catch (_) { }
try { parent.$("#merchant_v3_upgrade_float").remove(); } catch (_) { }

try {
    var savedMerchantV3Positions = get(MERCHANT_V3_WINDOW_POSITIONS_KEY);
    if (savedMerchantV3Positions && typeof savedMerchantV3Positions === "object") {
        merchantV3WindowPositions = savedMerchantV3Positions.positions || savedMerchantV3Positions;
    }
} catch (_) { }

if (typeof merchantAddUpgradeTableButtons === "function") {

    merchantUpgradeTableAddonInterval = merchantInterval(merchantAddUpgradeTableButtons, 1000);
    merchantAddUpgradeTableButtons();
}

merchantDashboardAddButton();
if (typeof merchantBankViewerAddButton === "function") merchantBankViewerAddButton();
if (typeof merchantTrioInventoryAddButton === "function") merchantTrioInventoryAddButton();
if (typeof merchantTrioRuntimeAddButton === "function") merchantTrioRuntimeAddButton();
if (typeof merchantTrioDashboardAddButton === "function") merchantTrioDashboardAddButton();

