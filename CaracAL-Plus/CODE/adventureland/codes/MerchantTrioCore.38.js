var merchantTrioOptionsPanel = null;

var merchantTrioHuntPanel = null;

var merchantTrioDashboardPanel = null;

var merchantTrioDashboardPanelInterval = null;

var merchantTrioCharacterPanels = {};

var MERCHANT_TRIO_CHARACTER_WINDOW_SCALE = 0.6;

var MERCHANT_TRIO_CHARACTER_WINDOW_LEGACY_SCALE = 0.75;

var MERCHANT_TRIO_INVENTORY_PANEL_SCALE = 0.7;

var MERCHANT_TRIO_WINDOW_SCALE_MIN = 0.35;

var MERCHANT_TRIO_WINDOW_SCALE_MAX = 1.25;

var MERCHANT_TRIO_WINDOW_SCALE_STEP = 0.05;

var merchantTrioLastWheelResizeAt = 0;

function merchantTrioWindowScaleKey() {
    return alStorageKey(MERCHANT_CONFIG.merchant, "MerchantTrioUI", "windowScale");
}

function merchantTrioWindowScaleDefault(kind) {
    return kind === "inventory" ? MERCHANT_TRIO_INVENTORY_PANEL_SCALE : MERCHANT_TRIO_CHARACTER_WINDOW_SCALE;
}

function merchantTrioClampWindowScale(value, fallback) {
    value = Number(value);
    if (!isFinite(value) || value <= 0) value = fallback;
    value = Math.max(MERCHANT_TRIO_WINDOW_SCALE_MIN, Math.min(MERCHANT_TRIO_WINDOW_SCALE_MAX, value));
    return Math.round(value * 100) / 100;
}

function merchantTrioWindowScale(kind) {
    var fallback = merchantTrioWindowScaleDefault(kind);
    var saved = null;
    try { saved = alStorageRead(merchantTrioWindowScaleKey(), null); } catch (_) { }
    return merchantTrioClampWindowScale(saved && saved[kind], fallback);
}

function merchantTrioSetWindowScale(kind, value) {
    var saved = null;
    try { saved = alStorageRead(merchantTrioWindowScaleKey(), null); } catch (_) { }
    saved = saved && typeof saved === "object" ? saved : {};
    var scale = merchantTrioClampWindowScale(value, merchantTrioWindowScaleDefault(kind));
    saved[kind] = scale;
    try { alStorageWrite(merchantTrioWindowScaleKey(), saved); } catch (_) { }
    return scale;
}

var merchantTrioEquipmentSnapshotInterval = null;

var MERCHANT_TRIO_DASHBOARD_STATE_MAX_AGE_MS = 60000;

function merchantTrioWarriorState() {
    var state = null;
    try { state = get(merchantTrioStateKey(MERCHANT_TEAM[0])); } catch (_) { }
    return state || {};
}

function merchantTrioControlRequest(type, payload) {
    var request = payload || {};
    request.id = character.name + ":" + now() + ":" + Math.floor(Math.random() * 1000000);
    request.type = type;
    if (alTeam().loneWolf) request.wolfOwner = alTeam().leader;
    request.requestedAt = now();
    set(MERCHANT_TRIO_DASHBOARD_CONTROL_KEY, request);
    return request;
}

function merchantTrioDashboardState(name) {
    var state = null;
    try { state = get(merchantTrioStateKey(name)); } catch (_) { }
    return state && state.name === name ? state : null;
}

function merchantTrioDashboardStateIsFresh(state) {
    return !!(state && typeof state.updatedAt === "number" &&
        now() - state.updatedAt <= MERCHANT_TRIO_DASHBOARD_STATE_MAX_AGE_MS);
}

function merchantTrioDashboardFreshCount() {
    var fresh = 0;
    merchantTrioActiveTeam().forEach(function (name) {
        if (merchantTrioDashboardStateIsFresh(merchantTrioDashboardState(name))) fresh++;
    });
    return fresh;
}

function merchantTrioDashboardReady() {
    return merchantTrioDashboardFreshCount() === merchantTrioActiveTeam().length;
}

function merchantTrioDashboardPercent(value, maximum) {
    value = Number(value) || 0;
    maximum = Number(maximum) || 1;
    return Math.max(0, Math.min(100, Math.round(value / maximum * 100)));
}

function merchantTrioDashboardTarget(warriorState) {
    var targetType = warriorState && (warriorState.targetType || warriorState.selectedMonster);
    var definition = targetType && G.monsters && G.monsters[targetType];
    var targetName = warriorState && warriorState.targetName ||
        (definition && definition.name) || targetType || "Waiting for target";
    var targetHp = Number(warriorState && warriorState.targetHp);
    var targetMaxHp = Number(warriorState && warriorState.targetMaxHp);
    var targetLevel = Number(warriorState && warriorState.targetLevel);
    var live = !!(warriorState && warriorState.targetLive === true &&
        Number.isFinite(targetHp) && Number.isFinite(targetMaxHp) && targetMaxHp > 0);

    if (!live && warriorState && warriorState.targetId && typeof get_entity === "function") {
        try {
            var entity = get_entity(warriorState.targetId);
            if (entity && (!targetType || entity.mtype === targetType) &&
                !entity.dead && entity.visible !== false && Number.isFinite(Number(entity.hp))) {
                targetHp = Math.max(0, Number(entity.hp));
                targetMaxHp = Number(entity.max_hp || entity.hp);
                targetLevel = Number(entity.level) > 0 ? Number(entity.level) : targetLevel;
                live = targetMaxHp > 0;
            }
        } catch (_) { }
    }

    if (!Number.isFinite(targetMaxHp) || targetMaxHp <= 0) {
        targetMaxHp = Number(definition && (definition.max_hp || definition.hp)) || 0;
    }
    return {
        name: targetName,
        type: targetType || "",
        hp: live ? targetHp : null,
        maxHp: targetMaxHp,
        level: targetLevel > 0 ? targetLevel : null,
        live: live
    };
}

var MERCHANT_TRIO_TRAINING_STATS_KEY = alStorageKey(MERCHANT_TEAM[0], alTeam().loneWolf ? "LoneWolf" : "Trio", "trainingStats", alTeam().loneWolf ? MERCHANT_TEAM[0] + "_LoneWolf.Combat.trainingStats" : [MERCHANT_TEAM[0] + ".Combat." + "trainingStats", "droid_training_stats_v3"]);

var MERCHANT_TRIO_TARGET_PERFORMANCE_KEY = alStorageKey(MERCHANT_TEAM[0], alTeam().loneWolf ? "LoneWolf" : "Trio", "targetPerformance", alTeam().loneWolf ? MERCHANT_TEAM[0] + "_LoneWolf.Combat.targetPerformance" : [MERCHANT_TEAM[0] + ".Combat." + "targetPerformance", "droid_target_performance_v1"]);

function merchantTrioOptionFields(callback) {
    MERCHANT_TRIO_OPTION_GROUPS.forEach(function (group) {
        group.fields.forEach(callback);
    });
}

function merchantTrioOptionCurrentValue(field) {
    var state = merchantTrioWarriorState();
    var options = state.sessionOptions || {};
    var value = typeof options[field.key] !== "undefined" ? options[field.key] : MERCHANT_TRIO_OPTION_DEFAULTS[field.key];
    if (typeof value !== "number" && field.type !== "boolean") value = MERCHANT_TRIO_OPTION_DEFAULTS[field.key];
    return value;
}

function merchantTrioOptionDisplayValue(field) {
    var factor = field.factor || 1;
    return Math.round((merchantTrioOptionCurrentValue(field) / factor) * 1000) / 1000;
}

function merchantTrioHuntChoices() {
    var state = merchantTrioWarriorState();
    var current = state.monsterMode || "auto";
    var choices = [];
    var seen = {};
    if (typeof G === "undefined" || !G.monsters) return choices;
    for (var type in G.monsters) {
        var monster = G.monsters[type];
        if (!monster || monster.stationary || monster.immune || monster.special || monster.cooperative ||
            (monster.hp || 0) <= 0 || (monster.xp || 0) <= 0 || monster.respawn < 0) continue;
        seen[type] = true;
        choices.push({ type: type, name: monster.name || type, hp: monster.hp || 0,
            attack: monster.attack || 0, xp: monster.xp || 0 });
    }
    if (current !== "auto" && G.monsters[current] && !seen[current]) {
        choices.push({ type: current, name: G.monsters[current].name || current,
            hp: G.monsters[current].hp || 0, attack: G.monsters[current].attack || 0,
            xp: G.monsters[current].xp || 0 });
    }
    choices.sort(function (a, b) {
        if (a.hp !== b.hp) return a.hp - b.hp;
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    choices.forEach(function (choice, index) { choice.tier = index + 1; });
    return choices;
}

function merchantTrioHuntOptionsHtml() {
    var current = merchantTrioWarriorState().monsterMode || "auto";
    var html = "<option value='auto'" + (current === "auto" ? " selected" : "") + ">Auto — calibrated target selection</option>";
    merchantTrioHuntChoices().forEach(function (monster) {
        html += "<option value='" + merchantEscape(monster.type) + "'" + (current === monster.type ? " selected" : "") + ">" +
            "Tier " + monster.tier + " · " + merchantEscape(monster.name) + " (base HP " + monster.hp + ", ATK " +
            monster.attack + ", XP " + monster.xp + ")</option>";
    });
    return html;
}

function merchantTrioOptionsPanelHtml() {
    var body = "<div style='font-size:10px;color:#898ca3;line-height:1.4;margin-bottom:8px'>" +
        "These are the Warrior-owned Trio session settings. Apply sends them to the active Warrior; Priest and Ranger receive them through the normal Trio heartbeat. Change the hunt target in the separate Trio Hunt panel. Potions, retreat, multi-target, server joining and maintenance are set per class in the CaracAL+ class windows.</div>";
    MERCHANT_TRIO_OPTION_GROUPS.forEach(function (group) {
        body += "<div style='margin-top:10px;border-top:1px solid #333;padding-top:8px'><div style='color:#51D2E1;font-size:13px;margin-bottom:6px'>" + merchantEscape(group.title) + "</div>";
        group.fields.forEach(function (field) {
            var inputId = "merchant_trio_option_" + field.key;
            body += "<label for='" + inputId + "' style='display:grid;grid-template-columns:1fr 120px;align-items:center;gap:12px;margin:5px 0;color:#AAA;font-size:11px'><span>" + merchantEscape(field.label) + "</span><span style='display:flex;align-items:center;gap:5px'>";
            if (field.type === "boolean") {
                body += "<input id='" + inputId + "' type='checkbox'" + (merchantTrioOptionCurrentValue(field) ? " checked" : "") + " style='width:18px;height:18px;accent-color:#51D2E1'>";
            } else {
                body += "<input id='" + inputId + "' type='number' value='" + merchantTrioOptionDisplayValue(field) + "' min='" + field.min + "' max='" + field.max + "' step='" + field.step + "' style='box-sizing:border-box;width:88px;background:#151528;color:#EEE;border:1px solid #444;border-radius:4px;padding:4px 5px;font:11px \"Courier New\",monospace'>";
                if (field.unit) body += "<span style='color:#777;font-size:10px'>" + merchantEscape(field.unit) + "</span>";
            }
            body += "</span></label>";
        });
        body += "</div>";
    });
    return [
        "<div id='merchant_trio_options_float' style='position:fixed;top:95px;left:35px;z-index:" + alUiZIndex("dialog") + ";width:500px;max-width:calc(100vw - 30px);max-height:82vh;display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;box-shadow:0 0 30px rgba(81,210,225,.25);font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<div class='merchant_trio_options_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;background:linear-gradient(135deg,#111133,#0d0d1a);user-select:none'><span style='color:#8EF1FF;font-size:16px;font-weight:bold'>Trio Options</span><span id='merchant_trio_options_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div style='overflow-y:auto;flex:1;min-height:0;padding:10px 12px'>" + body + "</div>",
        "<div style='display:flex;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #333;flex-shrink:0'><button id='merchant_trio_options_apply' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>APPLY</button><button id='merchant_trio_options_reset' style='background:#252536;color:#CCC;border:1px solid #555;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>RESET DEFAULTS</button><span id='merchant_trio_options_status' style='margin-left:auto;color:#66DD66;font-size:10px'></span></div>",
        "</div>"
    ].join("");
}

function closeMerchantTrioOptionsPanel() {
    if (merchantTrioOptionsPanel) merchantTrioOptionsPanel.remove();
    merchantTrioOptionsPanel = null;
    parent.$("#merchant_trio_options_float").remove();
}

function openMerchantTrioOptionsPanel() {
    if (merchantTrioOptionsPanel) { closeMerchantTrioOptionsPanel(); return; }
    if (merchantTrioHuntPanel) { merchantTrioHuntPanel.remove(); merchantTrioHuntPanel = null; }
    parent.$("#merchant_trio_options_float").remove();
    parent.$("body").append(merchantTrioOptionsPanelHtml());
    merchantTrioOptionsPanel = parent.$("#merchant_trio_options_float");
    try { merchantTrioOptionsPanel.draggable({ handle: ".merchant_trio_options_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_trio_options_close").on("click", openMerchantTrioOptionsPanel);
    parent.$("#merchant_trio_options_apply").on("click", function () {
        var values = {}, invalid = [];
        merchantTrioOptionFields(function (field) {
            var input = parent.$("#merchant_trio_option_" + field.key);
            if (field.type === "boolean") { values[field.key] = input.prop("checked"); return; }
            var displayed = parseFloat(input.val());
            if (!isFinite(displayed)) { invalid.push(field.label); input.css("border-color", "#CC3333"); return; }
            displayed = Math.max(field.min, Math.min(field.max, displayed));
            var value = displayed * (field.factor || 1);
            values[field.key] = field.integer ? Math.round(value) : value;
        });
        if (invalid.length) { parent.$("#merchant_trio_options_status").css("color", "#FF7777").text("Fix highlighted value"); return; }
        merchantTrioControlRequest("options", { options: values });
        parent.$("#merchant_trio_options_status").css("color", "#66DD66").text("Sent to Warrior");
        game_log("Trio Options sent to the active Warrior.", "green");
    });
    parent.$("#merchant_trio_options_reset").on("click", function () {
        var defaults = {};
        merchantTrioOptionFields(function (field) { defaults[field.key] = MERCHANT_TRIO_OPTION_DEFAULTS[field.key]; });
        merchantTrioControlRequest("options", { options: defaults });
        parent.$("#merchant_trio_options_status").css("color", "#66DD66").text("Defaults sent");
        game_log("Default Trio Options sent to the active Warrior.", "green");
    });
}

var MERCHANT_TRIO_BOSS_CHIP_BASE = "display:flex;align-items:center;gap:5px;padding:3px 6px;border-radius:4px;cursor:pointer;font:10px \"Courier New\",monospace;line-height:1.3;";

function merchantTrioBossChipStyle(checked) {
    if (checked) return "background:#4A3518;color:#FFD98A;border:1px solid #CCAA22;";
    return "background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;";
}

function merchantTrioInterruptChecklistHtml() {
    var current = merchantTrioWarriorState().interruptBossTypes || {};
    var choices = typeof trioFlattenedBossChoices === "function" ? trioFlattenedBossChoices() : [];
    if (!choices.length) return "<div style='color:#777;font-size:10px'>No boss data available yet.</div>";
    var byTier = {};
    var tierOrder = [];
    choices.forEach(function (boss) {
        if (!byTier[boss.tier]) { byTier[boss.tier] = []; tierOrder.push(boss.tier); }
        byTier[boss.tier].push(boss);
    });
    var html = "";
    tierOrder.forEach(function (tier) {
        html += "<div style='margin-top:5px;padding:4px 6px 5px;background:#161323;border:1px solid #382A4D;border-radius:4px'>";
        html += "<div style='color:#D39BFF;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.2px'>" + merchantEscape(tier) + "</div>";
        html += "<div style='display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:3px 6px;margin-top:3px'>";
        byTier[tier].forEach(function (boss) {
            var inputId = "merchant_trio_interrupt_" + boss.type;
            var checked = !!current[boss.type];
            var monster = typeof G !== "undefined" && G.monsters && G.monsters[boss.type];
            var skin = monster && monster.skin || boss.type;
            var avatarHtml = "";
            if (parent && typeof parent.sprite === "function") {
                try { avatarHtml = parent.sprite(skin, { scale: 1, height: 24, overflow: true }); } catch (_) { }
            }
            html += "<label for='" + inputId + "' style='" + MERCHANT_TRIO_BOSS_CHIP_BASE + merchantTrioBossChipStyle(checked) + "'>" +
                "<input id='" + inputId + "' type='checkbox' data-monster-type='" + merchantEscape(boss.type) + "'" +
                (checked ? " checked" : "") +
                " style='width:11px;height:11px;flex-shrink:0;accent-color:#51D2E1'>" +
                (avatarHtml ? "<span style='display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:0 0 24px;overflow:hidden'>" + avatarHtml + "</span>" : "") +
                "<span>" + merchantEscape(boss.label) + "</span></label>";
        });
        html += "</div></div>";
    });
    return html;
}

function merchantTrioHuntPanelHtml() {
    var activeInterruptType = merchantTrioWarriorState().bossInterruptActive;
    var activeInterruptHtml = "";
    if (activeInterruptType) {
        var activeInterruptName = (typeof G !== "undefined" && G.monsters && G.monsters[activeInterruptType] &&
            G.monsters[activeInterruptType].name) || activeInterruptType;
        activeInterruptHtml = "<div style='color:#FFD98A;font-size:10px;margin-bottom:8px'>\u26A1 Auto-interrupting now for " +
            merchantEscape(activeInterruptName) + " -- the hunt target above resumes once it's down.</div>";
    }
    return [
        "<div id='merchant_trio_hunt_float' style='position:fixed;top:120px;right:55px;z-index:" + alUiZIndex("dialog") + ";width:460px;max-width:calc(100vw - 30px);max-height:82vh;display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;box-shadow:0 0 30px rgba(81,210,225,.25);font-family:\"Courier New\",monospace;color:#D0D0D0'>",
        "<div class='merchant_trio_hunt_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #333;background:linear-gradient(135deg,#111133,#0d0d1a);user-select:none'><span style='color:#51D2E1;font-size:16px;font-weight:bold'>Trio Hunt</span><span id='merchant_trio_hunt_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div style='overflow-y:auto;flex:1;min-height:0;padding:10px 12px'>" +
        activeInterruptHtml +
        "<div style='font-size:10px;color:#898ca3;line-height:1.35;margin-bottom:8px'>Choose the Warrior's central hunting mode. The active Trio receives the change through the shared Warrior state.</div>" +
        "<div style='color:#51D2E1;font-size:12px;font-weight:bold;margin:0 0 4px'>Hunt Target</div>" +
        "<select id='merchant_trio_hunt_target' style='box-sizing:border-box;width:100%;background:#151528;color:#EEE;border:1px solid #444;border-radius:5px;padding:6px 8px;font:11px \"Courier New\",monospace'>" + merchantTrioHuntOptionsHtml() + "</select>" +
        "<div style='color:#777;font-size:9px;margin-top:4px;line-height:1.35'>Central grinding target while no boss below is being auto-interrupted.</div>" +
        "<div style='margin-top:10px;border-top:1px solid #333;padding-top:8px'>" +
        "<div style='color:#D39BFF;font-size:12px;font-weight:bold;margin-bottom:2px'>Auto-Interrupt Bosses</div>" +
        "<div style='font-size:9px;color:#898ca3;line-height:1.35;margin-bottom:5px'>Bosses spawn in random places after monsters die, so check any the Trio should break off to kill. When a checked boss comes into view, the Trio pauses its current hunt, kills it, then automatically goes back to the hunt target above.</div>" +
        "<div id='merchant_trio_interrupt_list' style='max-height:230px;overflow-y:auto;padding-right:4px;margin-right:-4px'>" + merchantTrioInterruptChecklistHtml() + "</div>" +
        "</div>" +
        "</div>",
        "<div style='display:flex;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #333;flex-shrink:0'><button id='merchant_trio_hunt_apply' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;border-radius:4px;padding:5px 12px;cursor:pointer;font:11px \"Courier New\",monospace'>APPLY</button><span id='merchant_trio_hunt_status' style='margin-left:auto;color:#66DD66;font-size:10px'></span></div>",
        "</div>"
    ].join("");
}

function openMerchantTrioHuntPanel() {
    if (merchantTrioHuntPanel) { merchantTrioHuntPanel.remove(); merchantTrioHuntPanel = null; return; }
    if (merchantTrioOptionsPanel) { merchantTrioOptionsPanel.remove(); merchantTrioOptionsPanel = null; }
    parent.$("#merchant_trio_hunt_float").remove();
    parent.$("body").append(merchantTrioHuntPanelHtml());
    merchantTrioHuntPanel = parent.$("#merchant_trio_hunt_float");
    try { merchantTrioHuntPanel.draggable({ handle: ".merchant_trio_hunt_head", containment: "window" }); } catch (_) { }
    parent.$("#merchant_trio_hunt_close").on("click", openMerchantTrioHuntPanel);
    parent.$("#merchant_trio_interrupt_list input[type='checkbox']").on("change", function () {
        var input = parent.$(this);
        input.closest("label").attr("style", MERCHANT_TRIO_BOSS_CHIP_BASE + merchantTrioBossChipStyle(input.prop("checked")));
    });
    parent.$("#merchant_trio_hunt_apply").on("click", function () {
        var mode = parent.$("#merchant_trio_hunt_target").val() || "auto";
        var interruptBossTypes = {};
        parent.$("#merchant_trio_interrupt_list input[type='checkbox']").each(function () {
            var input = parent.$(this);
            if (input.prop("checked")) interruptBossTypes[input.attr("data-monster-type")] = true;
        });
        merchantTrioControlRequest("hunt", { monsterMode: mode, interruptBossTypes: interruptBossTypes });
        parent.$("#merchant_trio_hunt_status").css("color", "#66DD66").text("Sent to Warrior");
        game_log("Trio Hunt target sent to the active Warrior.", "green");
    });
}
