(function checkMerchantPatrolModules() {
    var required = [
        [82, "MerchantPatrolPreview", "merchantPatrolRoutePreviewOpen"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant patrol parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var merchantPatrolRouteDraft = null;

var merchantPatrolRouteSelectedIndex = -1;

var merchantPatrolRouteReturnToTownDraft = true;

var merchantPatrolRoutePresets = null;

function merchantPatrolRouteIsTown(entry) {
    if (!entry || typeof entry !== "object") return false;
    var action = String(entry.action || entry.type || entry.to || "").toLowerCase();
    return action === "town" || entry.town === true;
}

function merchantPatrolRouteCloneEntry(entry, index) {
    if (merchantPatrolRouteIsTown(entry)) {
        return { action: "town", label: String(entry.label || "Town") };
    }
    return {
        map: String(entry && entry.map || "main"),
        x: entry && typeof entry.x !== "undefined" ? entry.x : 0,
        y: entry && typeof entry.y !== "undefined" ? entry.y : 0,
        label: String(entry && entry.label || ("Waypoint " + (index + 1)))
    };
}

function merchantPatrolRouteCurrentEntries() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol;
    if (!patrol || !Array.isArray(patrol.waypoints)) return [];
    return patrol.waypoints.map(merchantPatrolRouteCloneEntry);
}

function merchantPatrolRouteAllMapNames() {
    var mapNames = [];
    if (typeof G !== "undefined" && G.maps) mapNames = Object.keys(G.maps);
    if (!mapNames.length) mapNames = ["main"];
    mapNames.sort(function (a, b) {
        if (a === "main") return -1;
        if (b === "main") return 1;
        return String(a).localeCompare(String(b));
    });
    return mapNames;
}

function merchantPatrolRouteEnsurePresets() {
    if (merchantPatrolRoutePresets) return merchantPatrolRoutePresets;
    var saved = null;
    try { saved = get(MERCHANT_PATROL_PRESETS_KEY); } catch (_) { saved = null; }
    merchantPatrolRoutePresets = (saved && typeof saved === "object" && saved.presets && typeof saved.presets === "object") ?
        saved.presets : {};
    return merchantPatrolRoutePresets;
}

function merchantPatrolRoutePersistPresets() {
    try {
        set(MERCHANT_PATROL_PRESETS_KEY, { version: 1, updatedAt: Date.now(), presets: merchantPatrolRoutePresets || {} });
    } catch (_) { }
}

function merchantPatrolRouteSavePreset(mapName) {
    if (!mapName) return;
    merchantPatrolRouteCaptureDraft();
    var presets = merchantPatrolRouteEnsurePresets();
    presets[mapName] = {
        waypoints: (merchantPatrolRouteDraft || []).map(merchantPatrolRouteCloneEntry),
        returnToTown: merchantPatrolRouteReturnToTownDraft !== false,
        savedAt: Date.now()
    };
    merchantPatrolRoutePersistPresets();
    merchantPatrolRoutePresetsRender();
    var status = parent.$("#mpr_status");
    if (status.length) status.css("color", "#66dd66").text("Saved current route as the " + mapName + " preset.");
}

function merchantPatrolRouteLoadPreset(mapName) {
    if (!mapName) return;
    var presets = merchantPatrolRouteEnsurePresets();
    var preset = presets[mapName];
    var status = parent.$("#mpr_status");
    var waypoints = (preset && Array.isArray(preset.waypoints)) ? preset.waypoints : [];
    merchantPatrolRouteDraft = waypoints.map(merchantPatrolRouteCloneEntry);
    merchantPatrolRouteSelectedIndex = merchantPatrolRouteDraft.length ? 0 : -1;
    merchantPatrolRouteReturnToTownDraft = preset ? preset.returnToTown !== false : true;
    merchantPatrolRouteRender();
    if (!status.length) return;
    if (preset) {
        status.css("color", "#66dd66").text("Loaded the " + mapName + " preset -- Apply and Save to keep it.");
    } else {
        status.css("color", "#ffcc66").text("No preset saved for " + mapName + " yet -- loaded a blank list. Right-click to save the current route here.");
    }
}

function merchantPatrolRoutePresetButtonHtml(mapName) {
    var presets = merchantPatrolRouteEnsurePresets();
    var hasPreset = !!(presets && presets[mapName] && Array.isArray(presets[mapName].waypoints));
    var style = "display:inline-block;margin:0 4px 4px 0;padding:3px 7px;border-radius:3px;cursor:pointer;" +
        "font:9px \'Courier New\',monospace;white-space:nowrap;" +
        (hasPreset ? "background:#172f3d;color:#8edfff;border:1px solid #4599bb;" : "background:#151528;color:#787c98;border:1px solid #343752;");
    var title = hasPreset ?
        "Click to load the " + mapName + " preset. Right-click to overwrite it with the current route." :
        "No preset saved yet -- click to load a blank list. Right-click to save the current route as the " + mapName + " preset.";
    return "<button type='button' class='mpr-preset-btn' data-map='" + merchantEscape(mapName) +
        "' style=\"" + style + "\" title='" + merchantEscape(title) + "'>" + merchantEscape(mapName) + "</button>";
}

function merchantPatrolRoutePresetsRender() {
    var container = parent.$("#mpr_preset_buttons");
    if (!container.length) return;
    var html = merchantPatrolRouteAllMapNames().map(merchantPatrolRoutePresetButtonHtml).join("");
    container.html(html);
    container.find(".mpr-preset-btn").on("click", function (event) {
        event.preventDefault();
        merchantPatrolRouteLoadPreset(parent.$(this).attr("data-map"));
    }).on("contextmenu", function (event) {
        event.preventDefault();
        merchantPatrolRouteSavePreset(parent.$(this).attr("data-map"));
    });
}

function merchantPatrolRouteCaptureDraft() {
    var returnTown = parent.$("#mpr_return_town");
    if (returnTown.length) merchantPatrolRouteReturnToTownDraft = returnTown.is(":checked");
    if (!Array.isArray(merchantPatrolRouteDraft) ||
        merchantPatrolRouteSelectedIndex < 0 ||
        merchantPatrolRouteSelectedIndex >= merchantPatrolRouteDraft.length) return;
    var entry = merchantPatrolRouteDraft[merchantPatrolRouteSelectedIndex];
    var label = parent.$("#mpr_editor_label");
    if (label.length) entry.label = String(label.val() || "").trim();
    if (merchantPatrolRouteIsTown(entry)) return;
    var map = parent.$("#mpr_editor_map");
    var x = parent.$("#mpr_editor_x");
    var y = parent.$("#mpr_editor_y");
    if (map.length) entry.map = String(map.val() || "").trim();
    if (x.length) entry.x = x.val();
    if (y.length) entry.y = y.val();
}

function merchantPatrolRouteButton(id, label, title, extraClass) {
    return "<button id='" + id + "' class='mpr-button " + (extraClass || "") +
        "' title='" + merchantEscape(title || label) + "'>" + merchantEscape(label) + "</button>";
}

function merchantPatrolRouteEditorHtml() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol || {};
    var selected = merchantPatrolRouteSelectedIndex >= 0 &&
        merchantPatrolRouteSelectedIndex < merchantPatrolRouteDraft.length ?
        merchantPatrolRouteDraft[merchantPatrolRouteSelectedIndex] : null;
    var mapNames = [];
    if (typeof G !== "undefined" && G.maps) mapNames = Object.keys(G.maps);
    if (!mapNames.length) mapNames = [String(patrol.map || "main")];
    mapNames.sort(function (a, b) {
        if (a === "main") return -1;
        if (b === "main") return 1;
        return String(a).localeCompare(String(b));
    });
    if (selected && !merchantPatrolRouteIsTown(selected) && mapNames.indexOf(String(selected.map)) === -1) {
        mapNames.unshift(String(selected.map));
    }
    var html = [
        "<style>",
        "#merchant_patrol_route_content *{box-sizing:border-box}.mpr-body{padding:10px;color:#d7d9e8;font:11px 'Courier New',monospace}",
        ".mpr-help{color:#898ca3;font-size:9px;line-height:1.35;margin-bottom:8px}.mpr-list-layout{display:grid;grid-template-rows:210px auto;gap:8px}",
        ".mpr-list-wrap{display:flex;flex-direction:column;min-height:0}.mpr-list-label{color:#51d2e1;font-size:10px;text-transform:uppercase;margin-bottom:4px}.mpr-list{width:100%;height:166px;min-height:0;background:#151528;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:3px;font:10px 'Courier New',monospace}.mpr-list option{padding:4px 5px}.mpr-list-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}",
        ".mpr-editor{border-top:1px solid #343752;padding-top:8px}.mpr-editor-title{color:#51d2e1;font-size:10px;text-transform:uppercase;margin-bottom:6px}.mpr-editor-grid{display:grid;grid-template-columns:1fr 84px 84px;gap:6px}.mpr-field{display:flex;flex-direction:column;gap:3px;color:#898ca3;font-size:9px}.mpr-field input,.mpr-field select{width:100%;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:5px;font:10px 'Courier New',monospace}.mpr-editor-note{color:#777b93;font-size:9px;line-height:1.35;margin-top:7px}.mpr-button{background:#172f3d;color:#8edfff;border:1px solid #4599bb;border-radius:4px;padding:5px 7px;cursor:pointer;font:10px 'Courier New',monospace}.mpr-button.gold{background:#3d3218;color:#ffe093;border-color:#d6a844}.mpr-button.red{background:#3b1e27;color:#ff9eac;border-color:#c55a6b}.mpr-empty{padding:18px;text-align:center;color:#777b93;border:1px dashed #444861;border-radius:5px}",
        "</style>",
        "<div class='mpr-body'>",
        "<div class='mpr-help'>Select an action to edit it below. The list controls execution order; Town actions cast the Town skill and return to that map's town/spawn before continuing.</div>",
        "<label class='mpr-field' style='display:flex;flex-direction:row;align-items:center;gap:7px;margin-bottom:10px;color:#d7d9e8'><input id='mpr_return_town' type='checkbox'" +
            (merchantPatrolRouteReturnToTownDraft !== false ? " checked" : "") + " style='accent-color:#51d2e1'>Cast Town automatically after the final route action</label>",
        "<div class='mpr-list-layout'><div class='mpr-list-wrap'><div class='mpr-list-label'>Route actions</div><select id='mpr_list' class='mpr-list' size='8'>"
    ];
    if (!merchantPatrolRouteDraft.length) {
        html.push("<option disabled>No route actions configured</option>");
    }
    merchantPatrolRouteDraft.forEach(function (entry, index) {
        var town = merchantPatrolRouteIsTown(entry);
        var routeLabel = town ? "TOWN — " + (entry.label || "Town") :
            "WAYPOINT — " + (entry.label || ("Waypoint " + (index + 1))) +
            " (" + entry.x + ", " + entry.y + ")";
        html.push("<option value='" + index + "'" + (index === merchantPatrolRouteSelectedIndex ? " selected" : "") + ">" +
            merchantEscape((index + 1) + ". " + routeLabel) + "</option>");
    });
    html.push("</select><div class='mpr-list-actions'>");
    html.push(merchantPatrolRouteButton("mpr_move_up", "UP", "Move the selected action earlier in the route"));
    html.push(merchantPatrolRouteButton("mpr_move_down", "DOWN", "Move the selected action later in the route"));
    html.push(merchantPatrolRouteButton("mpr_add_waypoint", "ADD WAYPOINT", "Add a new waypoint and edit it below"));
    html.push(merchantPatrolRouteButton("mpr_add_town_before", "TOWN BEFORE", "Insert Town before the selected action", "gold"));
    html.push(merchantPatrolRouteButton("mpr_add_town_after", "TOWN AFTER", "Insert Town after the selected action", "gold"));
    html.push(merchantPatrolRouteButton("mpr_remove", "REMOVE", "Remove the selected action", "red"));
    html.push(merchantPatrolRouteButton("mpr_preview", "PREVIEW", "Open a visual map preview of the route", "preview"));
    html.push("</div></div><div class='mpr-editor'>");
    if (!selected) {
        html.push("<div class='mpr-empty'>Select an action or add a new waypoint to edit its details.</div>");
    } else {
        var selectedTown = merchantPatrolRouteIsTown(selected);
        html.push("<div class='mpr-editor-title'>Selected action: " + (selectedTown ? "Town skill" : "Waypoint") + "</div>");
        if (selectedTown) {
            html.push("<label class='mpr-field'><span>Label</span><input id='mpr_editor_label' value='" + merchantEscape(selected.label || "Town") + "'></label>");
            html.push("<div class='mpr-editor-note'>This action casts Town at this point in the route. It can be moved anywhere with UP/DOWN or inserted before/after another action.</div>");
        } else {
            html.push("<div class='mpr-editor-grid'>");
            html.push("<label class='mpr-field'><span>Map</span><select id='mpr_editor_map'>");
            mapNames.forEach(function (mapName) {
                html.push("<option value='" + merchantEscape(mapName) + "'" + (String(selected.map || patrol.map || "main") === String(mapName) ? " selected" : "") + ">" + merchantEscape(mapName) + "</option>");
            });
            html.push("</select></label>");
            html.push("<label class='mpr-field'><span>X</span><input id='mpr_editor_x' type='number' step='1' value='" + merchantEscape(selected.x) + "'></label>");
            html.push("<label class='mpr-field'><span>Y</span><input id='mpr_editor_y' type='number' step='1' value='" + merchantEscape(selected.y) + "'></label>");
            html.push("</div><label class='mpr-field' style='margin-top:6px'><span>Label</span><input id='mpr_editor_label' value='" + merchantEscape(selected.label || "Waypoint") + "'></label>");
        }
    }
    html.push("</div></div></div>");
    return html.join("");
}

function merchantPatrolRouteRender() {
    parent.$("#merchant_patrol_route_content").html(merchantPatrolRouteEditorHtml());
    parent.$("#mpr_list").on("change", function () {
        merchantPatrolRouteCaptureDraft();
        var next = parseInt(parent.$(this).val(), 10);
        merchantPatrolRouteSelectedIndex = Number.isInteger(next) ? next : -1;
        merchantPatrolRouteRender();
    });
    parent.$("#mpr_move_up").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        if (merchantPatrolRouteSelectedIndex > 0) {
            var moved = merchantPatrolRouteDraft.splice(merchantPatrolRouteSelectedIndex, 1)[0];
            merchantPatrolRouteSelectedIndex--;
            merchantPatrolRouteDraft.splice(merchantPatrolRouteSelectedIndex, 0, moved);
            merchantPatrolRouteRender();
        }
    });
    parent.$("#mpr_move_down").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        if (merchantPatrolRouteSelectedIndex >= 0 && merchantPatrolRouteSelectedIndex < merchantPatrolRouteDraft.length - 1) {
            var moved = merchantPatrolRouteDraft.splice(merchantPatrolRouteSelectedIndex, 1)[0];
            merchantPatrolRouteSelectedIndex++;
            merchantPatrolRouteDraft.splice(merchantPatrolRouteSelectedIndex, 0, moved);
            merchantPatrolRouteRender();
        }
    });
    parent.$("#mpr_add_waypoint").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol || {};
        var insertAt = merchantPatrolRouteSelectedIndex >= 0 ? merchantPatrolRouteSelectedIndex + 1 : merchantPatrolRouteDraft.length;
        merchantPatrolRouteDraft.splice(insertAt, 0, { map: patrol.map || "main", x: 0, y: 0, label: "New waypoint" });
        merchantPatrolRouteSelectedIndex = insertAt;
        merchantPatrolRouteRender();
    });
    parent.$("#mpr_add_town_before").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        var insertAt = merchantPatrolRouteSelectedIndex >= 0 ? merchantPatrolRouteSelectedIndex : merchantPatrolRouteDraft.length;
        merchantPatrolRouteDraft.splice(insertAt, 0, { action: "town", label: "Town" });
        merchantPatrolRouteSelectedIndex = insertAt;
        merchantPatrolRouteRender();
    });
    parent.$("#mpr_add_town_after").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        var insertAt = merchantPatrolRouteSelectedIndex >= 0 ? merchantPatrolRouteSelectedIndex + 1 : merchantPatrolRouteDraft.length;
        merchantPatrolRouteDraft.splice(insertAt, 0, { action: "town", label: "Town" });
        merchantPatrolRouteSelectedIndex = insertAt;
        merchantPatrolRouteRender();
    });
    parent.$("#mpr_remove").on("click", function () {
        merchantPatrolRouteCaptureDraft();
        if (merchantPatrolRouteSelectedIndex < 0) return;
        merchantPatrolRouteDraft.splice(merchantPatrolRouteSelectedIndex, 1);
        if (merchantPatrolRouteSelectedIndex >= merchantPatrolRouteDraft.length) merchantPatrolRouteSelectedIndex = merchantPatrolRouteDraft.length - 1;
        merchantPatrolRouteRender();
    });
    parent.$("#mpr_preview").on("click", merchantPatrolRoutePreviewOpen);
}

function merchantPatrolRouteApply() {
    merchantPatrolRouteCaptureDraft();
    var normalized = [];
    var invalid = [];
    merchantPatrolRouteDraft.forEach(function (entry, index) {
        if (merchantPatrolRouteIsTown(entry)) {
            normalized.push({ action: "town", label: String(entry.label || "Town").trim() || "Town" });
            return;
        }
        var map = String(entry.map || "").trim();
        var x = Number(entry.x), y = Number(entry.y);
        if (!map || !Number.isFinite(x) || !Number.isFinite(y)) {
            invalid.push(index + 1);
            return;
        }
        if (typeof G !== "undefined" && G.maps && !G.maps[map]) {
            invalid.push(index + 1);
            return;
        }
        normalized.push({
            map: map,
            x: x,
            y: y,
            label: String(entry.label || "Waypoint " + (index + 1)).trim() || ("Waypoint " + (index + 1))
        });
    });
    if (invalid.length) {
        parent.$("#mpr_status").css("color", "#ff7777").text("Fix route row(s): " + invalid.join(", "));
        return;
    }
    if (!MERCHANT_CONFIG.mluck) MERCHANT_CONFIG.mluck = {};
    if (!MERCHANT_CONFIG.mluck.patrol) MERCHANT_CONFIG.mluck.patrol = {};
    MERCHANT_CONFIG.mluck.patrol.waypoints = normalized;
    MERCHANT_CONFIG.mluck.patrol.returnToTown = merchantPatrolRouteReturnToTownDraft !== false;
    saveMerchantV3Settings();
    merchantPatrolRouteDraft = normalized.map(merchantPatrolRouteCloneEntry);
    merchantPatrolRouteRender();
    parent.$("#mpr_status").css("color", "#66dd66").text("Route saved");
    merchantActivity("system", "Merchant patrol route applied and saved.", "success");
}

function closeMerchantPatrolRoutePanel() {
    var existing = parent.$("#merchant_patrol_route_float");
    if (existing.length) merchantV3SaveWindowPosition("patrolRoute", existing);
    merchantPatrolRoutePreviewClose();
    existing.remove();
    merchantPatrolRouteDraft = null;
    merchantPatrolRouteSelectedIndex = -1;
    merchantPatrolRouteReturnToTownDraft = true;
    merchantPatrolRoutePresets = null;
}

function openMerchantPatrolRoutePanel() {
    var existing = parent.$("#merchant_patrol_route_float");
    if (existing.length) { merchantV3NormalizeWindowPosition(existing); closeMerchantPatrolRoutePanel(); return; }
    merchantPatrolRouteDraft = merchantPatrolRouteCurrentEntries();
    merchantPatrolRouteSelectedIndex = merchantPatrolRouteDraft.length ? 0 : -1;
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol || {};
    merchantPatrolRouteReturnToTownDraft = patrol.returnToTown !== false;
    parent.$("body").append([
        "<div id='merchant_patrol_route_float' style='position:fixed;top:115px;right:25px;z-index:" + alUiZIndex("dialogRaised") + ";width:640px;max-width:calc(100vw - 30px);max-height:80vh;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #51d2e1;border-radius:10px;box-shadow:0 0 30px rgba(81,210,225,.25);font-family:\"Courier New\",monospace'>",
        "<div class='merchant_patrol_route_head' style='padding:8px 12px;cursor:move;color:#8edfff;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#111133,#0d0d1a);user-select:none;flex-shrink:0'>Patrol Route Editor <span id='mpr_x' style='float:right;color:#999;font-size:19px;cursor:pointer'>&times;</span></div>",
        "<div id='merchant_patrol_route_content' style='overflow-y:auto;flex:1;min-height:0'></div>",
        "<div style='display:flex;flex-wrap:wrap;gap:7px;align-items:center;padding:10px 12px;border-top:1px solid #343752;flex-shrink:0'>",
        "<button id='mpr_apply' class='mpr-button gold'>APPLY AND SAVE</button>",
        "<button id='mpr_close' class='mpr-button'>CLOSE</button>",
        "<span id='mpr_status' style='margin-left:auto;color:#66dd66;font-size:10px'></span></div>",
        "<div style='padding:8px 12px 10px;border-top:1px solid #343752;flex-shrink:0'>",
        "<div style='display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px'>",
        "<span style='color:#51d2e1;font-size:9px;text-transform:uppercase;letter-spacing:.3px'>Map presets</span>",
        "<span style='color:#777b93;font-size:8px'>Click to load &middot; right-click to save</span>",
        "</div>",
        "<div id='mpr_preset_buttons' style='max-height:70px;overflow-y:auto;line-height:1.5'></div>",
        "</div></div>"
    ].join(""));
    var panel = parent.$("#merchant_patrol_route_float");
    merchantV3EnablePersistentDrag(panel, ".merchant_patrol_route_head", "patrolRoute");
    parent.$("#mpr_x, #mpr_close").on("click", closeMerchantPatrolRoutePanel);
    parent.$("#mpr_apply").on("click", merchantPatrolRouteApply);
    merchantPatrolRouteRender();
    merchantPatrolRoutePresetsRender();
}
