var MERCHANT_LOG_CATEGORIES = [
    { key: "all", label: "All activity", color: "#d7d9e8" },
    { key: "courier", label: "Courier", color: "#51d2e1" },
    { key: "gathering", label: "Gathering", color: "#62d985" },
    { key: "production", label: "Production", color: "#ba8cff" },
    { key: "market", label: "Market", color: "#f0c766" },
    { key: "banking", label: "Banking", color: "#67a7ff" },
    { key: "supplies", label: "Supplies", color: "#ff9e64" },
    { key: "safety", label: "Safety", color: "#ef6868" },
    { key: "donation", label: "Donation", color: "#ffd700" },
    { key: "system", label: "System", color: "#9a9db3" }
];

var MERCHANT_OUTCOME_TYPES = {
    SUCCESS: "success",
    ERROR: "error",
    NO_OP: "no-op",
    WARNING: "warning"
};

var MERCHANT_JOB_TYPES = {
    bank: { key: "bank", category: "banking" },
    loot: { key: "loot", category: "gathering" },
    courier: { key: "courier", category: "courier" },
    craft: { key: "craft", category: "production" },
    upgrade: { key: "upgrade", category: "production" }
};

var merchantLogSearchDebounceTimer = null;
var merchantLogSearchGeneration = 0;

function merchantLogCancelSearchRefresh() {
    merchantLogSearchGeneration++;
    if (merchantLogSearchDebounceTimer !== null) merchantClearTimeout(merchantLogSearchDebounceTimer);
    merchantLogSearchDebounceTimer = null;
}

function merchantLogCategory(category) {
    for (var i = 0; i < MERCHANT_LOG_CATEGORIES.length; i++) {
        if (MERCHANT_LOG_CATEGORIES[i].key === category) return MERCHANT_LOG_CATEGORIES[i];
    }
    return MERCHANT_LOG_CATEGORIES[MERCHANT_LOG_CATEGORIES.length - 1];
}

function merchantLogTime(timestamp) {
    var date = new Date(timestamp);
    function pad(value) { return value < 10 ? "0" + value : String(value); }
    return pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
}

function filteredMerchantActivity() {
    var needle = String(merchantLogSearch || "").toLowerCase().trim();
    return merchantActivityEntries.filter(function (entry) {
        if (merchantLogFilter !== "all" && entry.category !== merchantLogFilter) return false;
        if (!needle) return true;
        var category = merchantLogCategory(entry.category);
        return (entry.message + " " + entry.category + " " + category.label + " " + entry.level)
            .toLowerCase().indexOf(needle) !== -1;
    }).reverse();
}

function merchantLogEntriesHtml() {
    var entries = filteredMerchantActivity();
    if (!entries.length) {
        return "<div class='mlog-empty'>No activity matches this filter.</div>";
    }
    return entries.map(function (entry) {
        var category = merchantLogCategory(entry.category);
        var levelClass = entry.level === "error" ? " mlog-error" :
            (entry.level === "warning" ? " mlog-warning" :
                (entry.level === "success" ? " mlog-success" : ""));
        return "<div class='mlog-row" + levelClass + "'>" +
            "<span class='mlog-time'>" + merchantLogTime(entry.at) + "</span>" +
            "<span class='mlog-category' style='color:" + category.color + ";border-color:" + category.color + "'>" +
            merchantEscape(category.label) + "</span>" +
            "<span class='mlog-message'>" + merchantEscape(entry.message) + "</span></div>";
    }).join("");
}

function refreshMerchantLogList() {
    if (!merchantLogPanel) return;
    var list = parent.$("#merchant_log_entries");
    if (!list.length) return;
    var visible = filteredMerchantActivity().length;
    list.html(merchantLogEntriesHtml());
    parent.$("#merchant_log_count").text(visible + " of " + merchantActivityEntries.length + " entries");
}

function merchantLogPanelHtml() {
    var options = MERCHANT_LOG_CATEGORIES.map(function (category) {
        return "<option value='" + category.key + "'" +
            (merchantLogFilter === category.key ? " selected" : "") + ">" + category.label + "</option>";
    }).join("");
    return [
        "<div id='merchant_log_float' style='position:fixed;top:105px;left:45px;z-index:" + alUiZIndex("panel") + ";width:650px;",
        "max-width:calc(100vw - 30px);height:480px;max-height:75vh;display:flex;flex-direction:column;",
        "background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);",
        "font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<style>",
        "#merchant_log_float *{box-sizing:border-box}",
        ".mlog-row{display:grid;grid-template-columns:66px 92px 1fr;gap:8px;align-items:start;padding:7px 9px;",
        "border-bottom:1px solid #24263a;font-size:11px;line-height:1.35}",
        ".mlog-row:hover{background:#17182a}.mlog-time{color:#71758d}",
        ".mlog-category{display:inline-block;border:1px solid;border-radius:10px;padding:1px 6px;text-align:center;",
        "font-size:9px;text-transform:uppercase;letter-spacing:.3px}",
        ".mlog-message{color:#d7d9e8;overflow-wrap:anywhere}.mlog-success .mlog-message{color:#bde9c3}",
        ".mlog-warning .mlog-message{color:#f1ce78}.mlog-error .mlog-message{color:#ff8b8b}",
        ".mlog-empty{color:#777b93;text-align:center;padding:50px 20px;font-size:11px}",
        "</style>",
        "<div class='merchant_log_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;",
        "display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;",
        "background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none'>",
        "<span style='color:#f0c766;font-size:16px;font-weight:bold'>Activity Log</span>",
        "<span id='merchant_log_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div style='padding:9px 10px;display:grid;grid-template-columns:170px 1fr auto;gap:8px;",
        "align-items:center;border-bottom:1px solid #343752'>",
        "<select id='merchant_log_filter' style='width:100%;background:#17182a;color:#e6e7ef;border:1px solid #444861;",
        "border-radius:4px;padding:6px;font:11px \"Courier New\",monospace'>" + options + "</select>",
        "<input id='merchant_log_search' type='search' value='" + merchantEscape(merchantLogSearch) + "' ",
        "placeholder='Search activity…' autocomplete='off' style='width:100%;background:#17182a;color:#e6e7ef;",
        "border:1px solid #444861;border-radius:4px;padding:6px 8px;font:11px \"Courier New\",monospace'>",
        "<span id='merchant_log_count' style='color:#777b93;font-size:9px;white-space:nowrap'></span></div>",
        "<div id='merchant_log_entries' style='overflow-y:auto;flex:1;min-height:0'></div></div>"
    ].join("");
}

function openMerchantLogPanel() {
    merchantLogCancelSearchRefresh();
    if (merchantLogPanel) {
        merchantLogPanel.remove();
        merchantLogPanel = null;
        return;
    }
    parent.$("#merchant_log_float").remove();
    parent.$("body").append(merchantLogPanelHtml());
    merchantLogPanel = parent.$("#merchant_log_float");
    try { merchantLogPanel.draggable({ handle: ".merchant_log_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_log_close").on("click", openMerchantLogPanel);
    parent.$("#merchant_log_filter").on("change", function () {
        merchantLogFilter = parent.$(this).val() || "all";
        refreshMerchantLogList();
    });
    parent.$("#merchant_log_search").on("input", function () {
        merchantLogSearch = parent.$(this).val() || "";
        merchantLogCancelSearchRefresh();
        var generation = merchantLogSearchGeneration;
        var panel = merchantLogPanel;
        merchantLogSearchDebounceTimer = merchantTimeout(function () {
            if (generation !== merchantLogSearchGeneration || merchantLogPanel !== panel) return;
            merchantLogSearchDebounceTimer = null;
            refreshMerchantLogList();
        }, 150);
    });
    refreshMerchantLogList();
}

function merchantLogJobOutcome(jobType, outcome, details) {
    var job = MERCHANT_JOB_TYPES[jobType];
    if (!job) return;
    if ([MERCHANT_OUTCOME_TYPES.SUCCESS, MERCHANT_OUTCOME_TYPES.ERROR,
        MERCHANT_OUTCOME_TYPES.NO_OP, MERCHANT_OUTCOME_TYPES.WARNING].indexOf(outcome) === -1) {
        outcome = MERCHANT_OUTCOME_TYPES.ERROR;
    }

    var message = details && details.message ? String(details.message).slice(0, 160) : "";
    var level = outcome === MERCHANT_OUTCOME_TYPES.ERROR ? "error" :
        (outcome === MERCHANT_OUTCOME_TYPES.SUCCESS ? "success" :
            (outcome === MERCHANT_OUTCOME_TYPES.WARNING ? "warning" : "info"));

    if (!message) {
        switch (outcome) {
            case MERCHANT_OUTCOME_TYPES.SUCCESS:
                message = job.key + " job completed successfully";
                break;
            case MERCHANT_OUTCOME_TYPES.ERROR:
                message = job.key + " job failed";
                break;
            case MERCHANT_OUTCOME_TYPES.NO_OP:
                message = job.key + " job skipped (no-op)";
                break;
            case MERCHANT_OUTCOME_TYPES.WARNING:
                message = job.key + " job completed with warnings";
                break;
        }
    }

    if (typeof errlog_count === "function") errlog_count("merchant job " + job.key + " " + outcome);
    if (typeof errlog_sample === "function") errlog_sample("merchant job outcome", {
        job: job.key,
        outcome: outcome
    });

    if (details && details.reason) {
        message += " (" + String(details.reason).slice(0, 80) + ")";
    }

    merchantActivity(job.category, "[" + job.key + "][" + outcome + "] " + message, level);
}

function merchantLogBankJobOutcome(outcome, details) {
    merchantLogJobOutcome("bank", outcome, details);
}

function merchantLogLootJobOutcome(outcome, details) {
    merchantLogJobOutcome("loot", outcome, details);
}

function merchantLogCourierJobOutcome(outcome, details) {
    merchantLogJobOutcome("courier", outcome, details);
}

function merchantLogCraftJobOutcome(outcome, details) {
    merchantLogJobOutcome("craft", outcome, details);
}

function merchantLogUpgradeJobOutcome(outcome, details) {
    merchantLogJobOutcome("upgrade", outcome, details);
}

var merchantV4AnniversaryPanelInterval = null;

function merchantV4AnniversaryChecked(id, fallback) {
    var field = parent.$("#" + id);
    return field.length ? field.is(":checked") : fallback;
}

function merchantV4AnniversaryNumber(id, fallback) {
    var value = parseFloat(parent.$("#" + id).val());
    return Number.isFinite(value) ? value : fallback;
}

function anniversaryPanelStatusHtml() {
    var event = anniversaryEvent();
    var counts = anniversaryCounts();
    var ticket = character.s && character.s.anniversary_visit;
    var target = event && event.target ? event.target : "—";
    var live = !event ? "Not detected" : (!event.active ? "Closed" : (event.live === false ? "Waiting for live round" : "Live"));
    var ticketText = ticket && ticket.ms > 0 ? Math.ceil(ticket.ms / 1000) + "s" : "none";
    var result = mrt.anniversaryStatus ? anniversaryStatusText(mrt.anniversaryStatus) : "No event action recorded";
    return "<div class='m4-ann-status'><div><span class='m4-label'>EVENT</span><b>" + merchantEscape(live) + "</b></div>" +
        "<div><span class='m4-label'>ROUND</span><b>" + merchantEscape(event && event.round !== undefined ? String(event.round) : "—") + "</b></div>" +
        "<div><span class='m4-label'>FEATURED PLAYER</span><b>" + merchantEscape(String(target)) + "</b></div>" +
        "<div><span class='m4-label'>VISIT TICKET</span><b>" + merchantEscape(ticketText) + "</b></div>" +
        "<div><span class='m4-label'>CAKES / GIFTS</span><b>" + counts.sixcake + " / " + counts.anniversarygift + "</b></div>" +
        "<div><span class='m4-label'>SLICES</span><b>" + [counts.slice_strawberry, counts.slice_citrus, counts.slice_honey, counts.slice_mint, counts.slice_blueberry, counts.slice_nightberry].join(" / ") + "</b></div>" +
        "<div><span class='m4-label'>GOLD / FREE SLOTS</span><b>" + merchantFormatNumber(character.gold) + " / " + freeSlots() + "</b></div>" +
        "<div><span class='m4-label'>LAST ACTION</span><b>" + merchantEscape(result) + "</b></div></div>";
}

function merchantV4AnniversaryHtml() {
    var c = MERCHANT_CONFIG.anniversary;
    var compound = c.compound || {};
    return [
        "<style>#merchant_v4_anniversary_float *{box-sizing:border-box}.m4-body{padding:12px;color:#d7d9e8;font:11px 'Courier New',monospace}.m4-section{border-top:1px solid #343752;padding-top:10px;margin-top:10px}.m4-section:first-child{border-top:0;margin-top:0}.m4-title{color:#f0c766;font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}.m4-help{color:#898ca3;font-size:9px;line-height:1.4;margin:5px 0}.m4-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.m4-field{display:flex;flex-direction:column;gap:3px;color:#898ca3}.m4-field input,.m4-field select{width:100%;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:5px;font:11px 'Courier New',monospace}.m4-check{display:flex;align-items:center;gap:6px;color:#d7d9e8;padding:4px 0}.m4-check input{accent-color:#51d2e1}.m4-ann-status{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.m4-ann-status>div{background:#17182a;border:1px solid #343752;border-radius:5px;padding:6px;min-width:0}.m4-ann-status b{display:block;color:#f0f1fa;margin-top:3px;overflow:hidden;text-overflow:ellipsis}.m4-label{display:block;color:#777b93;font-size:8px;text-transform:uppercase}.m4-actions{display:flex;flex-wrap:wrap;gap:6px}.m4-button{background:#172f3d;color:#8edfff;border:1px solid #4599bb;border-radius:4px;padding:6px 8px;cursor:pointer;font:10px 'Courier New',monospace}.m4-button.gold{background:#3d3218;color:#ffe093;border-color:#d6a844}.m4-button.red{background:#3b1e27;color:#ff9eac;border-color:#c55a6b}</style>",
        "<div class='m4-body'><div class='m4-section'><div class='m4-title'>Live anniversary status</div><div id='m4_ann_status'>" + anniversaryPanelStatusHtml() + "</div><div class='m4-help'>The event controls use the live tutorial APIs. Event automation is off by default and all spending actions require a matching option below.</div><div class='m4-actions'><button class='m4-button' id='m4_ann_refresh'>REFRESH STATUS</button></div></div>",
        "<div class='m4-section'><div class='m4-title'>Automation</div><div class='m4-grid'>",
        "<label class='m4-check'><input id='m4_ann_enabled' type='checkbox' " + (c.enabled ? "checked" : "") + "><span>Enable event automation</span></label>",
        "<label class='m4-check'><input id='m4_ann_visit' type='checkbox' " + (c.autoVisit ? "checked" : "") + "><span>Auto-visit featured player</span></label>",
        "<label class='m4-check'><input id='m4_ann_craft' type='checkbox' " + (c.autoCraft ? "checked" : "") + "><span>Auto-craft selected recipe</span></label>",
        "<label class='m4-check'><input id='m4_ann_open' type='checkbox' " + (c.autoOpen ? "checked" : "") + "><span>Auto-open selected reward</span></label>",
        "<label class='m4-check'><input id='m4_ann_compound' type='checkbox' " + (c.autoCompound ? "checked" : "") + "><span>Auto-attempt event compound</span></label>",
        "<label class='m4-field'><span>Action interval (minutes)</span><input id='m4_ann_interval' type='number' min='1' max='1440' step='1' value='" + Math.round(c.visitEveryMs / 60000) + "'></label>",
        "</div><div class='m4-help'>Auto-compound is ignored while preview-only is enabled. Keep a safe inventory and gold reserve; the merchant still prioritizes survival and courier work.</div></div>",
        "<div class='m4-section'><div class='m4-title'>Craft and exchange choices</div><div class='m4-grid'>",
        "<label class='m4-field'><span>Recipe</span><select id='m4_ann_recipe'><option value='sixcake'>sixcake — six slices + 100,000 gold</option><option value='homecomingcape'>homecomingcape</option><option value='makeawishjar'>makeawishjar — cake + 250,000 gold</option></select></label>",
        "<label class='m4-field'><span>Reward to open</span><select id='m4_ann_open_item'><option value='sixcake'>sixcake</option><option value='anniversarygift'>anniversarygift</option></select></label>",
        "<label class='m4-field'><span>Compound item</span><select id='m4_ann_compound_item'><option value='guestbook'>guestbook</option><option value='pendant'>pendant</option></select></label>",
        "<label class='m4-field'><span>Compound scroll</span><input id='m4_ann_scroll' value='" + merchantEscape(compound.scrollName || "cscroll2") + "'></label>",
        "<label class='m4-field'><span>Gold reserve</span><input id='m4_ann_reserve' type='number' min='0' step='1000' value='" + c.reserveGold + "'></label>",
        "<label class='m4-field'><span>Minimum free slots</span><input id='m4_ann_slots' type='number' min='1' max='40' step='1' value='" + c.minimumFreeSlots + "'></label>",
        "</div><label class='m4-check'><input id='m4_ann_preview' type='checkbox' " + (compound.previewOnly !== false ? "checked" : "") + "><span>Preview compound only (recommended)</span></label>",
        "<div class='m4-help'>The compound preview calls the game's calculation mode and does not consume the three copies or scroll. Clear this only when you intend to attempt the compound.</div></div>",
        "<div class='m4-section'><div class='m4-title'>Manual actions</div><div class='m4-actions'><button class='m4-button' id='m4_ann_visit_now'>VISIT FEATURED PLAYER</button><button class='m4-button gold' id='m4_ann_craft_now'>CRAFT RECIPE</button><button class='m4-button' id='m4_ann_preview_now'>PREVIEW COMPOUND</button><button class='m4-button red' id='m4_ann_compound_now'>COMPOUND NOW</button><button class='m4-button gold' id='m4_ann_open_now'>OPEN REWARD</button></div></div></div>"
    ].join("");
}

function renderMerchantV4Anniversary() {
    parent.$("#merchant_v4_anniversary_content").html(merchantV4AnniversaryHtml());
    parent.$("#m4_ann_recipe").val(MERCHANT_CONFIG.anniversary.craftRecipe);
    parent.$("#m4_ann_open_item").val(MERCHANT_CONFIG.anniversary.openItem);
    parent.$("#m4_ann_compound_item").val(MERCHANT_CONFIG.anniversary.compound.itemName);
    bindMerchantV4Anniversary();
}

function applyMerchantV4Anniversary() {
    var c = MERCHANT_CONFIG.anniversary;
    c.enabled = merchantV4AnniversaryChecked("m4_ann_enabled", c.enabled);
    c.autoVisit = merchantV4AnniversaryChecked("m4_ann_visit", c.autoVisit);
    c.autoCraft = merchantV4AnniversaryChecked("m4_ann_craft", c.autoCraft);
    c.autoOpen = merchantV4AnniversaryChecked("m4_ann_open", c.autoOpen);
    c.autoCompound = merchantV4AnniversaryChecked("m4_ann_compound", c.autoCompound);
    c.visitEveryMs = merchantV4AnniversaryNumber("m4_ann_interval", c.visitEveryMs / 60000) * 60000;
    c.craftRecipe = parent.$("#m4_ann_recipe").val() || "sixcake";
    c.openItem = parent.$("#m4_ann_open_item").val() || "sixcake";
    c.compound.itemName = parent.$("#m4_ann_compound_item").val() || "guestbook";
    c.compound.scrollName = String(parent.$("#m4_ann_scroll").val() || "cscroll2").trim();
    c.compound.previewOnly = merchantV4AnniversaryChecked("m4_ann_preview", true);
    c.reserveGold = merchantV4AnniversaryNumber("m4_ann_reserve", c.reserveGold);
    c.minimumFreeSlots = Math.max(1, Math.min(40, merchantV4AnniversaryNumber("m4_ann_slots", c.minimumFreeSlots)));
    saveMerchantV3Settings();
    renderMerchantV4Anniversary();
    merchantActivity("system", "V4 anniversary options applied and saved.", "success");
}

function queueMerchantV4Anniversary(label, fn) {
    if (!startAction("Anniversary " + label, fn)) {
        game_log("Anniversary action queued only after the current merchant job finishes.", "orange");
    }
}

function bindMerchantV4Anniversary() {
    parent.$("#m4_ann_refresh").on("click", function () {
        parent.$("#m4_ann_status").html(anniversaryPanelStatusHtml());
    });
    parent.$("#m4_ann_visit_now").on("click", function () { queueMerchantV4Anniversary("visit", visitAnniversaryFeaturedPlayer); });
    parent.$("#m4_ann_craft_now").on("click", function () { queueMerchantV4Anniversary("craft", function () { return craftAnniversaryRecipe(parent.$("#m4_ann_recipe").val()); }); });
    parent.$("#m4_ann_preview_now").on("click", function () { queueMerchantV4Anniversary("compound preview", function () { return compoundAnniversaryCopies(true); }); });
    parent.$("#m4_ann_compound_now").on("click", function () { queueMerchantV4Anniversary("compound", function () { return compoundAnniversaryCopies(false); }); });
    parent.$("#m4_ann_open_now").on("click", function () { queueMerchantV4Anniversary("open", function () { return openAnniversaryReward(parent.$("#m4_ann_open_item").val()); }); });
}

function openMerchantV4AnniversaryPanel() {
    var existing = parent.$("#merchant_v4_anniversary_float");
    if (existing.length) {
        merchantV3SaveWindowPosition("anniversary", existing);
        existing.remove();
        if (merchantV4AnniversaryPanelInterval) merchantClearInterval(merchantV4AnniversaryPanelInterval);
        merchantV4AnniversaryPanelInterval = null;
        return;
    }
    parent.$("body").append("<div id='merchant_v4_anniversary_float' style='position:fixed;top:105px;left:calc(50% - 300px);z-index:" + alUiZIndex("dialogRaised") + ";width:600px;max-width:calc(100vw - 30px);height:82vh;max-height:82vh;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace'><div class='merchant_v4_anniversary_head' style='padding:8px 12px;cursor:move;color:#f0c766;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none;flex-shrink:0'>10th Anniversary Event <span id='m4_ann_x' style='float:right;color:#999;font-size:19px;cursor:pointer'>&times;</span></div><div id='merchant_v4_anniversary_content' style='overflow-y:auto;flex:1;min-height:0'></div><div style='display:flex;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #343752;flex-shrink:0'><button class='m4-button gold' id='m4_ann_apply'>APPLY AND SAVE</button><button class='m4-button' id='m4_ann_close'>CLOSE</button></div></div>");
    var panel = parent.$("#merchant_v4_anniversary_float");
    merchantV3EnablePersistentDrag(panel, ".merchant_v4_anniversary_head", "anniversary");
    parent.$("#m4_ann_x").on("click", openMerchantV4AnniversaryPanel);
    parent.$("#m4_ann_close").on("click", openMerchantV4AnniversaryPanel);
    parent.$("#m4_ann_apply").on("click", applyMerchantV4Anniversary);
    renderMerchantV4Anniversary();
    merchantV4AnniversaryPanelInterval = merchantInterval(function () {
        var status = parent.$("#m4_ann_status");
        if (!status.length) {
            merchantClearInterval(merchantV4AnniversaryPanelInterval);
            merchantV4AnniversaryPanelInterval = null;
            return;
        }
        status.html(anniversaryPanelStatusHtml());
    }, 2000);
}
