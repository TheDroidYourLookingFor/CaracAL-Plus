var trioLogPanel = null;
function trioServerBonusLabel(key) {
    return String(key).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ");
}

function trioServerBonusValue(value) {
    if (value === null || value === undefined || value === false) return "";
    if (value === true) return "active";
    if (Array.isArray(value)) return value.map(trioServerBonusValue).filter(Boolean).join(", ");
    if (typeof value === "object") {
        return Object.keys(value).map(function (key) {
            var part = trioServerBonusValue(value[key]);
            return part ? trioServerBonusLabel(key) + ": " + part : "";
        }).filter(Boolean).join(", ");
    }
    if (typeof value === "number" && value !== 0 && Math.abs(value) < 1) {
        return (value * 100).toFixed(1).replace(/\.0$/, "") + "%";
    }
    return String(value);
}

function trioServerBonusText(entry) {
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
        var formatted = trioServerBonusValue(raw);
        return formatted ? "Bonus: " + formatted : "Bonus active";
    }

    return entry && entry.pvp ? "PVP" : "";
}

function trioServerForSelection(selection) {
    var separator = (selection || "").indexOf("|");
    if (separator < 1) return null;
    var region = selection.substring(0, separator);
    var id = selection.substring(separator + 1);
    return availableTrioServers().filter(function (entry) {
        return entry.region === region && entry.name === id;
    })[0] || null;
}

function refreshTrioServerBonus() {
    var details = parent.$("#trio_server_bonus");
    if (!details.length) return;
    var entry = trioServerForSelection(parent.$("#trio_server_select").val());
    var bonus = entry && trioServerBonusText(entry);
    details.css("color", bonus ? "#FFD98A" : "#888").text(bonus || "No special bonus reported");
}

var trioLogFilter = "all";

var trioLogSearch = "";

var TRIO_LOG_CATEGORIES = [
    { key: "all", label: "All activity", color: "#d7d9e8" },
    { key: "targeting", label: "Targeting", color: "#51d2e1" },
    { key: "combat", label: "Combat", color: "#62d985" },
    { key: "movement", label: "Movement", color: "#67a7ff" },
    { key: "safety", label: "Safety", color: "#ef6868" },
    { key: "formation", label: "Formation", color: "#f0c766" },
    { key: "supplies", label: "Supplies", color: "#ff9e64" },
    { key: "system", label: "System", color: "#9a9db3" }
];

function trioLogCategory(category) {
    for (var i = 0; i < TRIO_LOG_CATEGORIES.length; i++) {
        if (TRIO_LOG_CATEGORIES[i].key === category) return TRIO_LOG_CATEGORIES[i];
    }
    return TRIO_LOG_CATEGORIES[TRIO_LOG_CATEGORIES.length - 1];
}

function trioLogTime(timestamp) {
    var date = new Date(timestamp);
    function pad(value) { return value < 10 ? "0" + value : String(value); }
    return pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
}

function filteredTrioActivity() {
    var needle = String(trioLogSearch || "").toLowerCase().trim();
    return trioActivityEntries.filter(function (entry) {
        if (trioLogFilter !== "all" && entry.category !== trioLogFilter) return false;
        if (!needle) return true;
        var category = trioLogCategory(entry.category);
        return (entry.message + " " + entry.category + " " + category.label + " " + entry.level)
            .toLowerCase().indexOf(needle) !== -1;
    }).reverse();
}

function trioLogEntriesHtml() {
    var entries = filteredTrioActivity().slice(0, 50);
    if (!entries.length) {
        return "<div class='tlog-empty'>No activity matches this filter.</div>";
    }
    return entries.map(function (entry) {
        var category = trioLogCategory(entry.category);
        var levelClass = entry.level === "error" ? " tlog-error" :
            (entry.level === "warning" ? " tlog-warning" :
                (entry.level === "success" ? " tlog-success" : ""));
        return "<div class='tlog-row" + levelClass + "'>" +
            "<span class='tlog-time'>" + trioLogTime(entry.at) + "</span>" +
            "<span class='tlog-category' style='color:" + category.color + ";border-color:" + category.color + "'>" +
            escapeTrioHtml(category.label) + "</span>" +
            "<span class='tlog-message'>" + escapeTrioHtml(entry.message) + "</span></div>";
    }).join("");
}

function refreshTrioLogList() {
    if (!trioLogPanel) return;
    var list = trioDashboardNativeSelection("#trio_log_entries");
    if (!list.length) return;
    var visible = filteredTrioActivity().length;
    list.html(trioLogEntriesHtml());
    trioDashboardNativeSelection("#trio_log_count").text(visible + " of " + trioActivityEntries.length + " entries");
}

function trioLogPanelHtml() {
    var options = TRIO_LOG_CATEGORIES.map(function (category) {
        return "<option value='" + category.key + "'" +
            (trioLogFilter === category.key ? " selected" : "") + ">" + category.label + "</option>";
    }).join("");
    return [
        "<div id='trio_log_float' style='position:fixed;top:105px;left:45px;z-index:" + alUiZIndex("panel") + ";width:650px;",
        "max-width:calc(100vw - 30px);height:480px;max-height:75vh;display:flex;flex-direction:column;",
        "background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;box-shadow:0 0 30px rgba(81,210,225,.25);",
        "font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<style>",
        "#trio_log_float *{box-sizing:border-box}",
        ".tlog-row{display:grid;grid-template-columns:66px 92px 1fr;gap:8px;align-items:start;padding:7px 9px;",
        "border-bottom:1px solid #24263a;font-size:11px;line-height:1.35}",
        ".tlog-row:hover{background:#17182a}.tlog-time{color:#71758d}",
        ".tlog-category{display:inline-block;border:1px solid;border-radius:10px;padding:1px 6px;text-align:center;",
        "font-size:9px;text-transform:uppercase;letter-spacing:.3px}",
        ".tlog-message{color:#d7d9e8;overflow-wrap:anywhere}.tlog-success .tlog-message{color:#bde9c3}",
        ".tlog-warning .tlog-message{color:#f1ce78}.tlog-error .tlog-message{color:#ff8b8b}",
        ".tlog-empty{color:#777b93;text-align:center;padding:50px 20px;font-size:11px}",
        "</style>",
        "<div class='trio_log_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;",
        "display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;",
        "background:linear-gradient(135deg,#111133,#0d0d1a);user-select:none'>",
        "<span style='color:#8EF1FF;font-size:16px;font-weight:bold'>Trio Activity Log</span>",
        "<span id='trio_log_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div style='padding:9px 10px;display:grid;grid-template-columns:170px 1fr auto;gap:8px;",
        "align-items:center;border-bottom:1px solid #343752'>",
        "<select id='trio_log_filter' style='width:100%;background:#17182a;color:#e6e7ef;border:1px solid #444861;",
        "border-radius:4px;padding:6px;font:11px \"Courier New\",monospace'>" + options + "</select>",
        "<input id='trio_log_search' type='search' value='" + escapeTrioHtml(trioLogSearch) + "' ",
        "placeholder='Search activity…' autocomplete='off' style='width:100%;background:#17182a;color:#e6e7ef;",
        "border:1px solid #444861;border-radius:4px;padding:6px 8px;font:11px \"Courier New\",monospace'>",
        "<span id='trio_log_count' style='color:#777b93;font-size:9px;white-space:nowrap'></span></div>",
        "<div id='trio_log_entries' style='overflow-y:auto;flex:1;min-height:0'></div></div>"
    ].join("");
}

function openTrioLogPanel() {
    if (trioLogPanel) {
        trioLogPanel.remove();
        trioLogPanel = null;
        return;
    }
    removeTrioDashboardNodes("#trio_log_float");
    trioDashboardNativeSelection("body").append(trioLogPanelHtml());
    trioLogPanel = trioDashboardNativeSelection("#trio_log_float");
    try { trioLogPanel.draggable({ handle: ".trio_log_head", containment: "window" }); } catch (_) {}
    trioDashboardNativeSelection("#trio_log_close").on("click", openTrioLogPanel);
    trioDashboardNativeSelection("#trio_log_filter").on("change", function () {
        trioLogFilter = trioDashboardNativeSelection(this).val() || "all";
        refreshTrioLogList();
    });
    trioDashboardNativeSelection("#trio_log_search").on("input", function () {
        trioLogSearch = trioDashboardNativeSelection(this).val() || "";
        refreshTrioLogList();
    });
    refreshTrioLogList();
}

function optionDisplayValue(field) {
    var factor = field.factor || 1;
    return Math.round((CONFIG[field.key] / factor) * 1000) / 1000;
}

/** manualMonsterChoices() moved to MonsterSelect.4.js (needed by Lite as well). */
function monsterModeOptionsHtml() {
    var html = "<optgroup label='Automatic targets'>";
    ["exp", "gold", "gear", "upgrade", "tracktrix"].forEach(function (goal) {
        var value = "auto_" + goal;
        var selected = monsterMode === "auto" && autoTargetGoal === goal;
        html += "<option value='" + value + "'" + (selected ? " selected" : "") + ">" +
            autoTargetGoalLabel(goal) + "</option>";
    });
    html += "</optgroup><optgroup label='Manual targets'>";
    var choices = [];
    try {
        choices = manualMonsterChoices();
    } catch (error) {

        game_log("Could not build the grinding-target list; Options opened with Auto only.", "orange");
        if (typeof console !== "undefined" && console.error) console.error(error);
    }
    choices.forEach(function (monster) {
        html += "<option value='" + escapeTrioHtml(monster.type) + "'" +
            (monsterMode === monster.type ? " selected" : "") + ">" +
            "Tier " + monster.tier + " · " + escapeTrioHtml(monster.name) + " (base HP " + monster.hp + ", ATK " +
            monster.attack + ", XP " + monster.xp + ")</option>";
    });
    html += "</optgroup>";
    return html;
}

function buildTrioOptionsHtml() {
    var locked = role !== "warrior";
    var body = "<div style='margin-top:10px;border-top:1px solid #333;padding-top:8px'>" +
        "<div style='color:#51D2E1;font-size:13px;margin-bottom:6px'>Monster selection</div>" +
        "<label for='trio_monster_mode' style='display:grid;grid-template-columns:1fr 260px;" +
        "align-items:center;gap:12px;color:#AAA;font-size:11px'><span>Grinding target</span>" +
        "<select id='trio_monster_mode'" + (locked ? " disabled" : "") +
        " style='box-sizing:border-box;width:260px;background:#151528;color:#EEE;border:1px solid #444;" +
        "border-radius:4px;padding:4px 5px;font:11px \"Courier New\",monospace'>" +
        monsterModeOptionsHtml() + "</select></label>" +
        "<div style='color:#777;font-size:10px;line-height:1.35;margin-top:5px'>" +
        "Auto - Exp ranks measured or estimated XP per second; Auto - Gold ranks gold plus NPC-valued loot per second; Auto - Gear seeks high NPC-value wearable upgrades the trio can safely farm. " +
        "All three keep the live-spawn safety checks. A named monster keeps manual selection; roaming boss watches keep the primary hunt as fallback. " +
        "manual engagement keeps formation, anti-steal, and emergency-retreat protections active.</div></div>";

    SESSION_OPTION_GROUPS.forEach(function (group) {
        body += "<div style='margin-top:10px;border-top:1px solid #333;padding-top:8px'>";
        body += "<div style='color:#51D2E1;font-size:13px;margin-bottom:6px'>" + group.title + "</div>";
        group.fields.forEach(function (field) {
            var inputId = "trio_option_" + field.key;
            body += "<label for='" + inputId + "' style='display:grid;grid-template-columns:1fr 120px;" +
                "align-items:center;gap:12px;margin:5px 0;color:#AAA;font-size:11px'>";
            body += "<span>" + field.label + "</span><span style='display:flex;align-items:center;gap:5px'>";
            if (field.type === "boolean") {
                body += "<input id='" + inputId + "' type='checkbox'" +
                    (CONFIG[field.key] ? " checked" : "") + (locked ? " disabled" : "") +
                    " style='width:18px;height:18px;accent-color:#51D2E1'>";
            } else {
                body += "<input id='" + inputId + "' type='number' value='" + optionDisplayValue(field) +
                    "' min='" + field.min + "' max='" + field.max + "' step='" + field.step + "'" +
                    (locked ? " disabled" : "") +
                    " style='box-sizing:border-box;width:88px;background:#151528;color:#EEE;border:1px solid #444;" +
                    "border-radius:4px;padding:4px 5px;font:11px \"Courier New\",monospace'>";
                if (field.unit) body += "<span style='color:#777;font-size:10px'>" + field.unit + "</span>";
            }
            body += "</span></label>";
        });
        body += "</div>";
    });

    body += "<div style='margin:10px 0;border-top:1px solid #333;padding-top:8px'>" +
        "<div style='color:#51D2E1;font-size:13px;margin-bottom:6px'>Actions</div>" +
        "<div style='display:flex;gap:8px;flex-wrap:wrap'>" +
        "<button id='trio_options_reset_tier'" + (locked ? " disabled" : "") +
        " style='background:#4A3518;color:#FFD98A;border:1px solid #CCAA22;border-radius:4px;" +
        "padding:5px 10px;cursor:pointer;font:11px \"Courier New\",monospace'>Reset Auto Tier</button>" +
        "<button id='trio_options_join_warrior' style='background:#173D46;color:#8EF1FF;" +
        "border:1px solid #51D2E1;border-radius:4px;padding:5px 10px;cursor:pointer;" +
        "font:11px \"Courier New\",monospace'>Join Warrior Server</button>" +
        "</div><div style='color:#777;font-size:10px;line-height:1.35;margin-top:5px'>" +
        "Reset Auto Tier clears learned kill results and the saved tier floor, then recalculates from the trio's current strength." +
        "</div></div>";

    var note = locked ?
        "Session settings are controlled by " + CONFIG.warrior + ". Open OPTIONS on the Warrior to edit them." :
        "Changes apply immediately to all three running characters. Tuning settings and the selected hunting mode are saved and survive restarts.";

    return [
        "<div id='trio_options_float' style='",
        "  position:fixed;top:95px;left:40px;z-index:" + alUiZIndex("panel") + ";width:430px;max-height:82vh;",
        "  display:flex;flex-direction:column;",
        "  background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;",
        "  box-shadow:0 0 30px rgba(81,210,225,0.25);font-family:\"Courier New\",monospace;color:#D0D0D0;",
        "'>",
        "  <div class='trio_options_head' style='background:linear-gradient(135deg,#111133,#0d0d1a);",
        "    padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;",
        "    justify-content:space-between;align-items:center;border-bottom:1px solid #333;user-select:none;flex-shrink:0'>",
        "    <span style='color:#51D2E1;font-size:16px;font-weight:bold'>Session Options</span>",
        "    <span id='trio_options_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span>",
        "  </div>",
        "  <div style='overflow-y:auto;flex:1;min-height:0;padding:8px 12px 0'>",
        "    <div style='font-size:11px;color:" + (locked ? "#CCAA22" : "#888") + ";line-height:1.4'>" + note + "</div>",
        body,
        "  </div>",
        "  <div style='display:flex;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #333;flex-shrink:0'>",
        "    <button id='trio_options_apply'" + (locked ? " disabled" : "") + " style='background:#173D46;color:#8EF1FF;",
        "      border:1px solid #51D2E1;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>Apply</button>",
        "    <button id='trio_options_reset'" + (locked ? " disabled" : "") + " style='background:#252536;color:#CCC;",
        "      border:1px solid #555;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>Reset defaults</button>",
        "    <span id='trio_options_status' style='margin-left:auto;color:#66DD66;font-size:10px'></span>",
        "  </div>",
        "</div>"
    ].join("\n");
}

function trioServerOptionsHtml() {
    var servers = availableTrioServers();
    if (!servers.length) return "<option value=''>Server list unavailable</option>";

    var html = "";
    servers.forEach(function (entry) {
        var value = entry.region + "|" + entry.name;
        var isCurrent = server.region === entry.region && server.id === entry.name;
        var players = typeof entry.players === "number" ? " · " + entry.players + " players" : "";
        var pvpLabel = entry.pvp ? " · PVP" : "";
        var bonus = trioServerBonusText(entry);
        var bonusLabel = bonus ? " · " + bonus : "";
        html += "<option value='" + escapeTrioHtml(value) + "'" + (isCurrent ? " selected" : "") + ">" +
            escapeTrioHtml(entry.region + " " + entry.name + players + pvpLabel + bonusLabel) + "</option>";
    });
    return html;
}

function buildTrioServerHtml() {
    var locked = role !== "warrior";
    var note = locked ?
        "Switch servers from the Warrior dashboard; it coordinates the other two characters." :
        "All three characters stop and acknowledge they are idle before their server changes are staggered.";
    return [
        "<div id='trio_server_float' style='",
        "  position:fixed;top:95px;left:40px;z-index:" + alUiZIndex("dialog") + ";width:430px;",
        "  background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;",
        "  box-shadow:0 0 30px rgba(81,210,225,0.25);font-family:\"Courier New\",monospace;color:#D0D0D0;",
        "'>",
        "  <div class='trio_server_head' style='background:linear-gradient(135deg,#111133,#0d0d1a);",
        "    padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;",
        "    justify-content:space-between;align-items:center;border-bottom:1px solid #333;user-select:none'>",
        "    <span style='color:#51D2E1;font-size:15px;font-weight:bold'>Switch Trio Server</span>",
        "    <span id='trio_server_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span>",
        "  </div>",
        "  <div style='padding:12px'>",
        "    <div style='font-size:10px;color:" + (locked ? "#CCAA22" : "#888") + ";line-height:1.4;margin-bottom:8px'>" + note + "</div>",
        "    <select id='trio_server_select'" + (locked ? " disabled" : "") + " style='box-sizing:border-box;width:100%;",
        "      background:#151528;color:#EEE;border:1px solid #444;border-radius:4px;padding:6px;",
        "      font:11px \"Courier New\",monospace'>" + trioServerOptionsHtml() + "</select>",
        "    <div id='trio_server_bonus' style='color:#FFD98A;font-size:10px;line-height:1.35;margin-top:7px'>",
        "      Select a server to see its bonus.",
        "    </div>",
        "    <div style='display:flex;align-items:center;gap:8px;margin-top:10px'>",
        "      <button id='trio_server_switch'" + (locked ? " disabled" : "") + " style='background:#173D46;color:#8EF1FF;",
        "        border:1px solid #51D2E1;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>Switch</button>",
        "      <span id='trio_server_status' style='color:#66DD66;font-size:10px'></span>",
        "    </div>",
        "  </div>",
        "</div>"
    ].join("\n");
}

function switchTrioServerFromPanel() {
    if (role !== "warrior") return;
    var selection = trioDashboardNativeSelection("#trio_server_select").val() || "";
    var separator = selection.indexOf("|");
    if (separator < 1) {
        trioDashboardNativeSelection("#trio_server_status").css("color", "#FF7777").text("Select a server");
        return;
    }

    var region = selection.substring(0, separator);
    var id = selection.substring(separator + 1);
    var result = requestTrioServerSwitch(region, id);
    if (result === "current") {
        trioDashboardNativeSelection("#trio_server_status").css("color", "#66DD66").text("Already here");
    } else if (!result) {
        trioDashboardNativeSelection("#trio_server_status").css("color", "#FF7777").text("Server unavailable");
    } else {
        trioDashboardNativeSelection("#trio_server_status").css("color", "#CCAA22").text("Switching trio...");
        trioDashboardNativeSelection("#trio_server_switch").prop("disabled", true);
    }
}

function refreshTrioOptionInputs() {
    trioDashboardNativeSelection("#trio_monster_mode").val(
        monsterMode === "auto" ? "auto_" + normalizeAutoTargetGoal(autoTargetGoal) : monsterMode
    );
    eachSessionOption(function (field) {
        var input = trioDashboardNativeSelection("#trio_option_" + field.key);
        if (!input.length) return;
        if (field.type === "boolean") input.prop("checked", CONFIG[field.key]);
        else input.val(optionDisplayValue(field));
        input.css("border-color", "#444");
    });
}

function finishSessionOptionChange(message) {
    lastSelectionAt = 0;
    if (!maintenanceActive) nextMaintenanceAt = now() + CONFIG.maintenanceEveryMs;
    publishOwnState(ownState());
    trioDashboardNativeSelection("#trio_options_status").text(message);
    game_log(message + " (saved locally)", "green");
}

function applyTrioOptionsFromPanel() {
    if (role !== "warrior") return;
    var invalid = [];
    var nextValues = {};

    eachSessionOption(function (field) {
        var input = trioDashboardNativeSelection("#trio_option_" + field.key);
        if (field.type === "boolean") {
            nextValues[field.key] = input.prop("checked");
            return;
        }

        var displayed = parseFloat(input.val());
        if (!isFinite(displayed)) {
            invalid.push(field.label);
            input.css("border-color", "#CC3333");
            return;
        }
        displayed = Math.max(field.min, Math.min(field.max, displayed));
        var value = displayed * (field.factor || 1);
        nextValues[field.key] = field.integer ? Math.round(value) : value;
    });

    if (invalid.length) {
        trioDashboardNativeSelection("#trio_options_status").css("color", "#FF7777").text("Fix highlighted value");
        return;
    }

    acceptSessionOptionSnapshot(nextValues);
    var requestedMonsterMode = trioDashboardNativeSelection("#trio_monster_mode").val() || "auto";
    if (!applyMonsterMode(requestedMonsterMode)) {
        trioDashboardNativeSelection("#trio_options_status").css("color", "#FF7777").text("Invalid monster selection");
        return;
    }
    refreshTrioOptionInputs();
    trioDashboardNativeSelection("#trio_options_status").css("color", "#66DD66");
    finishSessionOptionChange("Session settings applied");
}

function resetTrioSessionOptions() {
    if (role !== "warrior") return;
    var defaults = {};
    eachSessionOption(function (field) {
        defaults[field.key] = SESSION_CONFIG_DEFAULTS[field.key];
    });
    acceptSessionOptionSnapshot(defaults);
    if (monsterMode === "auto" && autoTargetGoal === "exp") autoSelectionInitialized = false;
    else applyMonsterMode("auto_exp");
    refreshTrioOptionInputs();
    trioDashboardNativeSelection("#trio_options_status").css("color", "#66DD66");
    finishSessionOptionChange("Code defaults restored");
}

function resetAutoTierProgression() {
    if (role !== "warrior") return;

    trainingStats = {};
    targetPerformance = {};
    trainingGearSignature = null;
    autoPeakTier = 0;
    autoTrial = null;
    autoPeakSeeded = false;
    monsterMode = "auto";
    autoSelectionInitialized = false;
    leaderTargetId = null;
    observedFight = null;
    noSafeTargetSince = 0;
    lastSelectionAt = 0;

    set(TRAINING_STATS_KEY, trainingStats);
    set(TARGET_PERFORMANCE_KEY, targetPerformance);
    set(TRAINING_GEAR_SIGNATURE_KEY, null);
    set(AUTO_PEAK_KEY, null);

    var states = readyTrainingStates();
    if (states.length >= CONFIG.requiredReadyMembers) {
        var nextMonster = chooseBestAutoStartingMonster(states);
        if (nextMonster) {
            selectedMonster = enforceAutoTierFloor(nextMonster, states);
            autoSelectionInitialized = true;
        }
    }

    set(SELECTED_MONSTER_KEY, selectedMonster);
    set(MONSTER_MODE_KEY, monsterMode);
    set(AUTO_TARGET_GOAL_KEY, autoTargetGoal);
    change_target(null);
    cancelSmartTravel();
    publishOwnState(ownState());
    refreshTrioOptionInputs();
    trioDashboardNativeSelection("#trio_options_status").css("color", "#66DD66").text("Auto tier reset");
    game_log("Auto tier and measured kill history reset; recalculating from current strength.", "green");
}

function openTrioOptionsPanel() {
    if (trioOptionsPanel) {
        trioOptionsPanel.remove();
        trioOptionsPanel = null;
        return;
    }

    if (trioServerPanel) {
        trioServerPanel.remove();
        trioServerPanel = null;
    }

    removeTrioDashboardNodes("#trio_options_float");
    trioDashboardNativeSelection("body").append(buildTrioOptionsHtml());
    trioOptionsPanel = trioDashboardNativeSelection("#trio_options_float");
    try { trioOptionsPanel.draggable({ handle: ".trio_options_head", containment: "window" }); } catch (e) {}

    trioDashboardNativeSelection("#trio_options_close").on("click", openTrioOptionsPanel);
    trioDashboardNativeSelection("#trio_options_apply").on("click", applyTrioOptionsFromPanel);
    trioDashboardNativeSelection("#trio_options_reset").on("click", resetTrioSessionOptions);
    trioDashboardNativeSelection("#trio_options_reset_tier").on("click", resetAutoTierProgression);
    trioDashboardNativeSelection("#trio_options_join_warrior").on("click", joinWarriorServerNow);
}

function openTrioServerPanel() {
    if (trioServerPanel) {
        trioServerPanel.remove();
        trioServerPanel = null;
        return;
    }

    if (trioOptionsPanel) {
        trioOptionsPanel.remove();
        trioOptionsPanel = null;
    }
    if (trioHuntPanel) {
        closeTrioHuntSubPanel();
        trioHuntPanel.remove();
        trioHuntPanel = null;
    }

    removeTrioDashboardNodes("#trio_server_float");
    trioDashboardNativeSelection("body").append(buildTrioServerHtml());
    trioServerPanel = trioDashboardNativeSelection("#trio_server_float");
    try { trioServerPanel.draggable({ handle: ".trio_server_head", containment: "window" }); } catch (e) {}
    trioDashboardNativeSelection("#trio_server_close").on("click", openTrioServerPanel);
    trioDashboardNativeSelection("#trio_server_switch").on("click", switchTrioServerFromPanel);
    trioDashboardNativeSelection("#trio_server_select").on("change", refreshTrioServerBonus);
    refreshTrioServerBonus();
}
