(function checkMerchantConfigUIModules() {
    var required = [
        [37, "MerchantUICommon", "merchantV3EnablePersistentDrag"],
        [44, "MerchantPatrolPanel", "openMerchantPatrolRoutePanel"],
        [45, "MerchantLootPanel", "openMerchantLootPanel"],
        [93, "MerchantPontyPanel", "openMerchantPontyPanel"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant config UI modules not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function merchantV3ProductionCandidates(kind) {
    var names = {};
    Object.keys(G.items || {}).forEach(function (name) {
        var def = G.items[name];
        if (def && def[kind] && !merchantNeverSellName(name)) names[name] = true;
    });
    (MERCHANT_CONFIG.production[kind === "upgrade" ? "upgradeRules" : "compoundRules"] || []).forEach(function (rule) {
        if (rule && rule.name && !merchantNeverSellName(rule.name)) names[rule.name] = true;
    });
    return Object.keys(names).sort(merchantV3ItemCompare);
}

function merchantV3Percent(value, fallback) {
    var number = Number(value);
    if (!Number.isFinite(number)) return fallback;

    if (number > 0 && number <= 1) number *= 100;
    return Math.max(0, Math.min(100, number));
}

function merchantV3ProductionRow(kind, rule, index, candidates) {
    var names = candidates.slice();
    if (names.indexOf(rule.name) === -1 && rule.name) names.push(rule.name);
    names.sort(merchantV3ItemCompare);
    var nameOptions = names.map(function (name) {
        return "<option value='" + merchantEscape(name) + "' " + (name === rule.name ? "selected" : "") + ">" + merchantEscape(merchantV3ItemLabel(name)) + "</option>";
    }).join("");
    var offering = craftRuleIsAuto(rule) ? "auto" : rule.offering || "";
    var offeringOptions = [
        ["auto", "Auto (cheapest)"], ["", "None"], ["offering", "Offering"], ["offeringp", "Offering P"], ["offeringgp", "Offering GP"]
    ].map(function (entry) {
        return "<option value='" + entry[0] + "' " + (entry[0] === offering ? "selected" : "") + ">" + entry[1] + "</option>";
    }).join("");
    var chance = merchantV3Percent(rule.minChance, kind === "compound" ? 40 : 60);
    var higher = merchantV3Percent(rule.higherScrollAt, 0);
    return "<div class='m3-production-row' data-kind='" + kind + "' data-index='" + index + "'>" +
        "<select class='m3-production-name' id='m3_" + kind + "_name_" + index + "'>" + nameOptions + "</select>" +
        "<input class='m3-production-level' id='m3_" + kind + "_level_" + index + "' type='number' min='1' max='12' step='1' value='" + Math.max(1, Number(rule.maxLevel) || (kind === "compound" ? 3 : 7)) + "' title='Target level'>" +
        "<input class='m3-production-chance' id='m3_" + kind + "_chance_" + index + "' type='number' min='0' max='100' step='1' value='" + chance + "' title='Minimum chance percent'>" +
        "<input class='m3-production-scroll' id='m3_" + kind + "_scroll_" + index + "' type='number' min='0' max='100' step='1' value='" + higher + "' title='Use higher scroll below this chance (not used on Auto)'>" +
        "<select class='m3-production-offering' id='m3_" + kind + "_offering_" + index + "' title='Offering'>" + offeringOptions + "</select>" +
        "<button class='m3-production-remove' data-kind='" + kind + "' data-index='" + index + "' title='Remove rule'>REMOVE</button></div>";
}

function merchantV3UpgradeHtml() {
    var c = MERCHANT_CONFIG.production;
    var upgradeCandidates = merchantV3ProductionCandidates("upgrade");
    var compoundCandidates = merchantV3ProductionCandidates("compound");
    var upgradeRows = (c.upgradeRules || []).map(function (rule, index) {
        return merchantV3ProductionRow("upgrade", rule, index, upgradeCandidates);
    }).join("");
    var compoundRows = (c.compoundRules || []).map(function (rule, index) {
        return merchantV3ProductionRow("compound", rule, index, compoundCandidates);
    }).join("");
    return [
        "<style>",
        "#merchant_v3_upgrade_content *{box-sizing:border-box}.m3-upgrade-body{padding:12px;color:#d7d9e8;font:11px 'Courier New',monospace}",
        ".m3-upgrade-help{color:#898ca3;font-size:10px;line-height:1.45;margin-bottom:10px}.m3-upgrade-section{border-top:1px solid #343752;padding-top:10px;margin-top:10px}",
        ".m3-upgrade-title{color:#51d2e1;font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}.m3-production-head,.m3-production-row{display:grid;grid-template-columns:minmax(135px,1.4fr) 74px 86px 110px 105px 62px;gap:6px;align-items:center}",
        ".m3-production-head{color:#777b93;text-transform:uppercase;font-size:9px;padding:0 0 5px}.m3-production-row{padding:6px 0;border-top:1px solid #24263a}.m3-production-row input,.m3-production-row select{width:100%;min-width:0;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:5px;font:10px 'Courier New',monospace}.m3-production-row button{background:#3b1e27;color:#ff9eac;border:1px solid #c55a6b;border-radius:4px;padding:5px 4px;cursor:pointer;font:9px 'Courier New',monospace}",
        ".m3-production-add{background:#172f3d;color:#8edfff;border:1px solid #4599bb;border-radius:4px;padding:6px 9px;cursor:pointer;font:10px 'Courier New',monospace;margin-top:7px}.m3-production-empty{color:#777b93;font-size:10px;padding:6px 0}",
        "</style>",
        "<div class='m3-upgrade-body'><div class='m3-upgrade-help'>Set the highest level the merchant should pursue and the minimum success chance required. Higher scroll below is optional: when the local chance estimate is below that percentage, the next available scroll grade is selected. Set it to 0 to keep using the normal same-grade scroll. Offering on Auto picks both for you: the cheapest scroll and primling choice per success. Items protected as tools or merchant infrastructure cannot be added.</div>",
        "<div class='m3-upgrade-section'><div class='m3-upgrade-title'>Upgrades</div><div class='m3-production-head'><span>Item</span><span>Target +</span><span>Min chance %</span><span>Higher scroll below %</span><span>Offering</span><span></span></div>",
        upgradeRows || "<div class='m3-production-empty'>No upgrade rules configured.</div>",
        "<button class='m3-production-add' data-kind='upgrade'>+ ADD UPGRADE RULE</button></div>",
        "<div class='m3-upgrade-section'><div class='m3-upgrade-title'>Compounds</div><div class='m3-production-head'><span>Item</span><span>Target +</span><span>Min chance %</span><span>Higher scroll below %</span><span>Offering</span><span></span></div>",
        compoundRows || "<div class='m3-production-empty'>No compound rules configured.</div>",
        "<button class='m3-production-add' data-kind='compound'>+ ADD COMPOUND RULE</button></div></div>"
    ].join("");
}

function bindMerchantV3Upgrade() {
    parent.$(".m3-production-add").on("click", function () {
        var kind = parent.$(this).attr("data-kind") === "compound" ? "compound" : "upgrade";
        var key = kind === "compound" ? "compoundRules" : "upgradeRules";
        var candidates = merchantV3ProductionCandidates(kind);
        if (!candidates.length) return;
        MERCHANT_CONFIG.production[key].push({
            name: candidates[0], maxLevel: kind === "compound" ? 3 : 7,
            minChance: kind === "compound" ? 0.4 : 0.6, higherScrollAt: 0
        });
        renderMerchantV3Upgrade();
    });
    parent.$(".m3-production-remove").on("click", function () {
        var kind = parent.$(this).attr("data-kind") === "compound" ? "compound" : "upgrade";
        var key = kind === "compound" ? "compoundRules" : "upgradeRules";
        var index = parseInt(parent.$(this).attr("data-index"), 10);
        if (Number.isInteger(index)) MERCHANT_CONFIG.production[key].splice(index, 1);
        renderMerchantV3Upgrade();
    });
}

function renderMerchantV3Upgrade() {
    parent.$("#merchant_v3_upgrade_content").html(merchantV3UpgradeHtml());
    bindMerchantV3Upgrade();
}

function applyMerchantV3Upgrade() {
    ["upgrade", "compound"].forEach(function (kind) {
        var key = kind === "compound" ? "compoundRules" : "upgradeRules";
        var rules = [];
        parent.$(".m3-production-row[data-kind='" + kind + "']").each(function () {
            var row = parent.$(this), index = row.attr("data-index");
            var name = row.find(".m3-production-name").val();
            if (!name || merchantNeverSellName(name)) return;
            var target = parseInt(row.find(".m3-production-level").val(), 10);
            var chance = parseFloat(row.find(".m3-production-chance").val());
            var higher = parseFloat(row.find(".m3-production-scroll").val());
            var offering = row.find(".m3-production-offering").val() || null;
            rules.push({
                name: String(name), maxLevel: Math.max(1, Math.min(12, Number.isFinite(target) ? target : (kind === "compound" ? 3 : 7))),
                minChance: Math.max(0, Math.min(1, (Number.isFinite(chance) ? chance : (kind === "compound" ? 40 : 60)) / 100)),
                higherScrollAt: Math.max(0, Math.min(100, Number.isFinite(higher) ? higher : 0))
            });
            rules[rules.length - 1].auto = offering === "auto";
            if (offering && offering !== "auto") rules[rules.length - 1].offering = offering;
            var previous = (MERCHANT_CONFIG.production[key] || []).find(function (rule) { return rule && rule.name === name; });
            if (previous && previous.value > 0) rules[rules.length - 1].value = previous.value;
        });
        MERCHANT_CONFIG.production[key] = rules;
    });
    mrt.rejectedCrafts = {};
    saveMerchantV3Settings();
    renderMerchantV3Upgrade();
    merchantActivity("system", "V3 upgrade and compound rules applied and saved.", "success");
}

function openMerchantUpgradePanel() {
    var existing = parent.$("#merchant_v3_upgrade_float");
    if (existing.length) { merchantV3SaveWindowPosition("upgrade", existing); existing.remove(); return; }
    parent.$("body").append("<div id='merchant_v3_upgrade_float' style='position:fixed;top:95px;left:calc(50% - 380px);z-index:" + alUiZIndex("dialog") + ";width:760px;max-width:calc(100vw - 30px);height:78vh;max-height:78vh;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace'><div class='merchant_v3_upgrade_head' style='padding:8px 12px;cursor:move;color:#f0c766;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none;flex-shrink:0'>Merchant V3 Upgrade Rules <span id='m3_upgrade_x' style='float:right;color:#999;font-size:19px;cursor:pointer'>&times;</span></div><div id='merchant_v3_upgrade_content' style='overflow-y:auto;flex:1;min-height:0'></div><div style='display:flex;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #343752;background:#0d0d1a;flex-shrink:0'><button id='m3_apply_upgrade' style='background:#173d46;color:#8ef1ff;border:1px solid #51d2e1;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>APPLY AND SAVE</button><button id='m3_close_upgrade' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>CLOSE</button><span id='m3_upgrade_status' style='margin-left:auto;color:#66dd66;font-size:10px'></span></div></div>");
    var panel = parent.$("#merchant_v3_upgrade_float");
    merchantV3EnablePersistentDrag(panel, ".merchant_v3_upgrade_head", "upgrade");
    parent.$("#m3_upgrade_x").on("click", openMerchantUpgradePanel);
    parent.$("#m3_apply_upgrade").on("click", applyMerchantV3Upgrade);
    parent.$("#m3_close_upgrade").on("click", openMerchantUpgradePanel);
    renderMerchantV3Upgrade();
}

function merchantV3Number(id, fallback) {
    var value = parseFloat(parent.$("#" + id).val());
    return Number.isFinite(value) ? value : fallback;
}

function merchantV3Checked(id, fallback) {
    var field = parent.$("#" + id);
    return field.length ? field.is(":checked") : fallback;
}

function merchantV3Field(id, label, value, min, max, step) {
    return "<label class='m3-field'><span>" + merchantEscape(label) + "</span><input id='" + id +
        "' type='number' min='" + min + "' max='" + max + "' step='" + step + "' value='" + value + "'></label>";
}

function merchantV3Check(id, label, checked) {
    return "<label class='m3-check'><input id='" + id + "' type='checkbox' " + (checked ? "checked" : "") + ">" +
        "<span>" + merchantEscape(label) + "</span></label>";
}

function merchantV3ConfigHtml() {
    var c = MERCHANT_CONFIG;
    var listings = merchantEscape(JSON.stringify(c.market.listings || [], null, 2));
    var wishlists = merchantEscape(JSON.stringify(c.market.wishlists || [], null, 2));
    return [
        "<style>",
        "#merchant_v3_config_float *{box-sizing:border-box}.m3-body{padding:12px;color:#d7d9e8;font:11px 'Courier New',monospace}",
        ".m3-section{border-top:1px solid #343752;padding-top:10px;margin-top:10px}.m3-section:first-child{border-top:0;margin-top:0}",
        ".m3-title{color:#51d2e1;font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}",
        ".m3-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.m3-field{display:flex;flex-direction:column;gap:3px;color:#898ca3}",
        ".m3-field input,.m3-field select,.m3-area{width:100%;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:5px;font:11px 'Courier New',monospace}",
        ".m3-check{display:flex;align-items:center;gap:6px;color:#d7d9e8;padding:4px 0}.m3-check input{accent-color:#51d2e1}",
        ".m3-area{min-height:72px;resize:vertical;margin-top:5px}.m3-help{color:#777b93;font-size:9px;line-height:1.35;margin-top:4px}",
        ".m3-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}.m3-button{background:#172f3d;color:#8edfff;border:1px solid #4599bb;border-radius:4px;padding:6px 9px;cursor:pointer;font:10px 'Courier New',monospace}.m3-button.gold{background:#3d3218;color:#ffe093;border-color:#d6a844}.m3-button.red{background:#3b1e27;color:#ff9eac;border-color:#c55a6b}",
        "</style>",
        "<div class='m3-body'>",
        "<div class='m3-section'><div class='m3-title'>Courier</div><div class='m3-grid'>",
        merchantV3Check("m3_courier_enabled", "Enable courier service", c.courier.enabled),
        merchantV3Check("m3_auto_join", "Join Warrior server", c.courier.autoJoinTrioServer),
        merchantV3Field("m3_service_range", "Service range", c.courier.serviceRange, 50, 1000, 10),
        merchantV3Field("m3_pickup_wait", "Pickup wait (ms)", c.courier.pickupWaitMs, 1000, 120000, 1000),
        merchantV3Field("m3_trip_cooldown", "Trip cooldown (ms)", c.courier.tripCooldownMs, 0, 3600000, 1000),
        merchantV3Field("m3_shop_reserve", "Potion shopping reserve", c.courier.shoppingGoldReserve, 0, 100000000, 1000),
        merchantV3Field("m3_gold_reserve", "Trio gold reserve", c.courier.goldReserve, 0, 100000000, 1000),
        merchantV3Field("m3_personal_hp", "Personal HP stock", c.courier.personalHpStock, 0, 9999, 1),
        merchantV3Field("m3_personal_mp", "Personal MP stock", c.courier.personalMpStock, 0, 9999, 1),
        "</div></div>",
        "<div class='m3-section'><div class='m3-title'>Inventory and production</div><div class='m3-grid'>",
        merchantV3Check("m3_bank_enabled", "Enable banking", c.bank.enabled),
        merchantV3Check("m3_overflow_enabled", "Enable overflow cleanup", c.overflow.enabled),
        merchantV3Check("m3_production_enabled", "Enable production", c.production.enabled),
        merchantV3Field("m3_bank_free", "Bank at free slots", c.bank.minimumFreeSlots, 0, 40, 1),
        merchantV3Field("m3_overflow_trigger", "Cleanup at free slots", c.overflow.triggerAtFreeSlots, 0, 40, 1),
        merchantV3Field("m3_overflow_target", "Cleanup target slots", c.overflow.targetFreeSlots, 0, 40, 1),
        merchantV3Field("m3_carry_gold", "Gold to carry", c.bank.carryGold, 0, 100000000000, 1000),
        merchantV3Field("m3_minimum_gold", "Production minimum gold", c.production.minimumGold, 0, 100000000000, 1000),
        merchantV3Field("m3_reserve_gold", "Production reserve gold", c.production.reserveGold, 0, 100000000000, 1000),
        "</div></div>",
        "<div class='m3-section'><div class='m3-title'>Gathering and optional work</div><div class='m3-grid'>",
        merchantV3Check("m3_gather_enabled", "Enable gathering", c.gathering.enabled),
        merchantV3Check("m3_idle_return", "Return after finite jobs", c.idle.returnAfterTasks),
        merchantV3Check("m3_town_courier", "Town after courier delivery", c.idle.townAfterCourier),
        merchantV3Check("m3_mluck_enabled", "Enable mluck", c.mluck.enabled),
        merchantV3Check("m3_mluck_patrol_enabled", "Patrol main map route", c.mluck.patrol && c.mluck.patrol.enabled),
        merchantV3Field("m3_mluck_patrol_minutes", "Minutes between patrols", c.mluck.patrol && c.mluck.patrol.everyMinutes || 45, 1, 1440, 1),
        merchantV3Check("m3_trio_watchdog_enabled", "Restart stale Trio scripts", c.trioWatchdog && c.trioWatchdog.enabled),
        merchantV3Check("m3_market_enabled", "Enable market stand", c.market.enabled),
        merchantV3Check("m3_ponty_enabled", "Enable Ponty buying / flipping", c.ponty.enabled),
        "<div class='m3-help' style='grid-column:1/-1'>Ponty only checks the PONTY ITEMS list; normal items are flipped to an NPC and protected/event items are retained.</div>",
        merchantV3Check("m3_donation_enabled", "Enable donation XP", c.donation.enabled),
        "<label class='m3-field'><span>Preferred gathering</span><select id='m3_gather_preferred'><option value='auto'>Auto</option><option value='fishing'>Fishing</option><option value='mining'>Mining</option></select></label>",
        "</div></div>",
        "<div class='m3-section'><div class='m3-title'>Market data</div>",
        "<label class='m3-field'><span>Listings JSON</span><textarea id='m3_market_listings' class='m3-area'>" + listings + "</textarea></label>",
        "<label class='m3-field' style='margin-top:7px'><span>Wishlists JSON</span><textarea id='m3_market_wishlists' class='m3-area'>" + wishlists + "</textarea></label>",
        "<div class='m3-help'>Use arrays such as [{\"name\":\"coat\",\"level\":0,\"quantity\":1,\"price\":10000}].</div></div>",
        "</div>"
    ].join("");
}

function renderMerchantV3Config() {
    parent.$("#merchant_v3_config_content").html(merchantV3ConfigHtml());
    parent.$("#m3_gather_preferred").val(MERCHANT_CONFIG.gathering.preferredSkill);
    bindMerchantV3Config();
}

function bindMerchantV3Config() {
    parent.$("#m3_apply_config").off("click").on("click", applyMerchantV3Config);
    parent.$("#m3_reset_config").off("click").on("click", function () {
        MERCHANT_CONFIG = cloneMerchantV3(MERCHANT_V3_DEFAULTS);
        saveMerchantV3Settings();
        renderMerchantV3Config();
        if (parent.$("#merchant_patrol_route_float").length) {
            merchantPatrolRouteDraft = merchantPatrolRouteCurrentEntries();
            merchantPatrolRouteSelectedIndex = merchantPatrolRouteDraft.length ?
                Math.min(merchantPatrolRouteSelectedIndex, merchantPatrolRouteDraft.length - 1) : -1;
            merchantPatrolRouteReturnToTownDraft = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol ?
                MERCHANT_CONFIG.mluck.patrol.returnToTown !== false : true;
            merchantPatrolRouteRender();
        }
        merchantActivity("system", "V3 configuration reset to defaults.", "warning");
    });
    parent.$("#m3_close_config").off("click").on("click", openMerchantConfigPanel);
}

function applyMerchantV3Config() {
    var c = MERCHANT_CONFIG;
    c.courier.enabled = merchantV3Checked("m3_courier_enabled", c.courier.enabled);
    c.courier.autoJoinTrioServer = merchantV3Checked("m3_auto_join", c.courier.autoJoinTrioServer);
    c.courier.serviceRange = merchantV3Number("m3_service_range", c.courier.serviceRange);
    c.courier.pickupWaitMs = merchantV3Number("m3_pickup_wait", c.courier.pickupWaitMs);
    c.courier.tripCooldownMs = merchantV3Number("m3_trip_cooldown", c.courier.tripCooldownMs);
    c.courier.shoppingGoldReserve = merchantV3Number("m3_shop_reserve", c.courier.shoppingGoldReserve);
    c.courier.goldReserve = merchantV3Number("m3_gold_reserve", c.courier.goldReserve);
    c.courier.personalHpStock = merchantV3Number("m3_personal_hp", c.courier.personalHpStock);
    c.courier.personalMpStock = merchantV3Number("m3_personal_mp", c.courier.personalMpStock);
    c.bank.enabled = merchantV3Checked("m3_bank_enabled", c.bank.enabled);
    c.overflow.enabled = merchantV3Checked("m3_overflow_enabled", c.overflow.enabled);
    c.production.enabled = merchantV3Checked("m3_production_enabled", c.production.enabled);
    c.bank.minimumFreeSlots = merchantV3Number("m3_bank_free", c.bank.minimumFreeSlots);
    c.overflow.triggerAtFreeSlots = merchantV3Number("m3_overflow_trigger", c.overflow.triggerAtFreeSlots);
    c.overflow.targetFreeSlots = merchantV3Number("m3_overflow_target", c.overflow.targetFreeSlots);
    c.bank.carryGold = merchantV3Number("m3_carry_gold", c.bank.carryGold);
    c.production.minimumGold = merchantV3Number("m3_minimum_gold", c.production.minimumGold);
    c.production.reserveGold = merchantV3Number("m3_reserve_gold", c.production.reserveGold);
    c.gathering.enabled = merchantV3Checked("m3_gather_enabled", c.gathering.enabled);
    c.gathering.preferredSkill = parent.$("#m3_gather_preferred").val() || c.gathering.preferredSkill;
    c.idle.returnAfterTasks = merchantV3Checked("m3_idle_return", c.idle.returnAfterTasks);
    c.idle.townAfterCourier = merchantV3Checked("m3_town_courier", c.idle.townAfterCourier);
    c.mluck.enabled = merchantV3Checked("m3_mluck_enabled", c.mluck.enabled);
    if (!c.mluck.patrol) c.mluck.patrol = cloneMerchantV3(MERCHANT_V3_DEFAULTS.mluck.patrol);
    c.mluck.patrol.enabled = merchantV3Checked("m3_mluck_patrol_enabled", c.mluck.patrol.enabled);
    c.mluck.patrol.everyMinutes = Math.max(1, Math.min(1440, merchantV3Number("m3_mluck_patrol_minutes", c.mluck.patrol.everyMinutes)));
    if (!c.trioWatchdog) c.trioWatchdog = cloneMerchantV3(MERCHANT_V3_DEFAULTS.trioWatchdog);
    c.trioWatchdog.enabled = merchantV3Checked("m3_trio_watchdog_enabled", c.trioWatchdog.enabled);
    c.market.enabled = merchantV3Checked("m3_market_enabled", c.market.enabled);
    c.ponty.enabled = merchantV3Checked("m3_ponty_enabled", c.ponty.enabled);
    c.donation.enabled = merchantV3Checked("m3_donation_enabled", c.donation.enabled);
    ["listings", "wishlists"].forEach(function (kind) {
        var raw = parent.$("#m3_market_" + kind).val();
        if (!raw || !raw.trim()) { c.market[kind] = []; return; }
        try {
            var parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) c.market[kind] = parsed;
            else throw new Error("must be an array");
        } catch (e) {
            game_log("Market " + kind + " JSON was not changed: " + e.message, "orange");
        }
    });
    saveMerchantV3Settings();
    renderMerchantV3Config();
    merchantActivity("system", "V3 configuration applied and saved.", "success");
}

var MERCHANT_STORAGE_EXPORT_TYPE = "adventureland-script-localstorage";

function merchantV3StorageArea() {
    try { if (typeof alStorageArea === "function") { var shared = alStorageArea(); if (shared) return shared; } } catch (_) { }
    try { if (window.localStorage) return window.localStorage; } catch (_) { }
    try { return parent.localStorage || null; } catch (_) { return null; }
}

function merchantV3StorageKeyIncluded(key) {
    if (typeof key !== "string" || !key || key.length > 300) return false;
    if (/(session|pass|token|secret|auth|ticket|cookie|credential)/i.test(key)) return false;
    if (key.indexOf("cstore_") === 0) return key.length > 7;
    return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key);
}

/**
 * One-shot command / hand-shake messages between characters. They are exported with everything else but never
 * written back on import, so an old request cannot be replayed (server switch, dashboard action, gold transfer).
 */
function merchantV3StorageKeyIsCommand(key) {
    return /\.(dashboardControl(?:Wolf)?|serverSwitch|serverSwitchAck|goldTransfer|settingsApplyRequest|controlRequest|inventoryControlRequest)$/.test(key) ||
        /^cstore_droid_(trio_server_switch|trio_dashboard_control|trio_server_ack|courier_gold_transfer|trio_runtime_control|trio_inventory_control|caracal_settings_apply)/.test(key);
}

function merchantV3StorageIsRawWrapper(value) {
    return !!value && typeof value === "object" && !Array.isArray(value) &&
        Object.keys(value).length === 1 && typeof value.$raw === "string";
}

function merchantV3StorageExport() {
    var area = merchantV3StorageArea();
    if (!area) return null;
    var keys = [];
    for (var i = 0; i < area.length; i++) {
        var key = area.key(i);
        if (merchantV3StorageKeyIncluded(key)) keys.push(key);
    }
    keys.sort();
    var lines = [];
    keys.forEach(function (key) {
        var raw = null;
        try { raw = area.getItem(key); } catch (_) { raw = null; }
        if (typeof raw !== "string") return;
        var value;
        try {
            value = JSON.parse(raw);
            if (value && typeof value === "object" && !Array.isArray(value) &&
                Object.keys(value).length === 1 && Object.keys(value)[0] === "$raw") value = { $raw: raw };
        } catch (_) { value = { $raw: raw }; }
        lines.push("    " + JSON.stringify(key) + ": " + JSON.stringify(value));
    });
    return {
        count: lines.length,
        text: "{\n  \"type\": " + JSON.stringify(MERCHANT_STORAGE_EXPORT_TYPE) + ",\n  \"version\": 1,\n  \"exportedAt\": " +
            JSON.stringify(new Date().toISOString()) + ",\n  \"count\": " + lines.length + ",\n  \"entries\": {\n" +
            lines.join(",\n") + "\n  }\n}"
    };
}

function merchantV3ExportAll() {
    var dump = merchantV3StorageExport();
    if (!dump) { merchantV3IoStatus("m3_config", "localStorage is not available here.", false); return; }
    if (!dump.count) { merchantV3IoStatus("m3_config", "Nothing to export - no script data found in localStorage.", false); return; }
    var size = Math.max(1, Math.round(dump.text.length / 1024)) + " KB";
    var noun = dump.count + " entr" + (dump.count === 1 ? "y" : "ies") + " (" + size + ")";
    merchantV3CopyText(dump.text).then(function () {
        merchantV3HideIoBox("m3_config");
        merchantV3IoStatus("m3_config", "Copied " + noun + " of script data to the clipboard. Unsaved edits in open windows are not included.", true);
    }, function () {
        merchantV3ShowIoBox("m3_config", "export", dump.text, "settings");
        merchantV3IoStatus("m3_config", "Clipboard blocked. " + noun + " shown below.", false);
    });
}

function merchantV3StorageImportParse(text) {
    var data;
    try { data = JSON.parse(String(text || "").trim()); }
    catch (_) { return { error: "That text is not valid JSON." }; }
    if (!data || typeof data !== "object" || Array.isArray(data) || data.type !== MERCHANT_STORAGE_EXPORT_TYPE) {
        return { error: "That JSON is not an EXPORT ALL file." };
    }
    if (!data.entries || typeof data.entries !== "object" || Array.isArray(data.entries)) return { error: "No entries found in that JSON." };
    var items = [], skipped = 0;
    Object.keys(data.entries).forEach(function (key) {
        var value = data.entries[key];
        if (!merchantV3StorageKeyIncluded(key) || merchantV3StorageKeyIsCommand(key) || value === undefined) { skipped++; return; }
        items.push({ key: key, raw: merchantV3StorageIsRawWrapper(value) ? value.$raw : JSON.stringify(value) });
    });
    if (!items.length) return { error: "No importable entries found" + (skipped ? " (" + skipped + " skipped)." : ".") };
    return { items: items, skipped: skipped };
}

function merchantV3ImportAllText(text) {
    var parsed = merchantV3StorageImportParse(text);
    if (parsed.error) { merchantV3IoStatus("m3_config", parsed.error, false); return false; }
    var area = merchantV3StorageArea();
    if (!area) { merchantV3IoStatus("m3_config", "localStorage is not available here.", false); return false; }
    var written = 0, failed = 0;
    parsed.items.forEach(function (item) {
        try { area.setItem(item.key, item.raw); written++; } catch (_) { failed++; }
    });
    merchantV3HideIoBox("m3_config");
    merchantV3IoStatus("m3_config", "Imported " + written + " entr" + (written === 1 ? "y" : "ies") +
        (parsed.skipped ? ", " + parsed.skipped + " skipped (one-shot commands / other keys)" : "") +
        (failed ? ", " + failed + " failed to write (storage full?)" : "") +
        ". Reload every character page to apply them, and do that before pressing APPLY AND SAVE.", !failed);
    parent.$("#m3_config_status").append(" <button class='m3-button gold' id='m3_config_reload' style='margin-left:6px'>RELOAD PAGE</button>");
    parent.$("#m3_config_reload").on("click", function () { parent.location.reload(); });
    merchantActivity("system", "Imported " + written + " localStorage entries from the clipboard. Reload to apply.", failed ? "warning" : "success");
    return true;
}

function merchantV3ImportAll() {
    merchantV3IoStatus("m3_config", "Reading clipboard...", true);
    merchantV3ReadClipboardText().then(function (text) {
        merchantV3ImportAllText(text);
    }, function () {
        merchantV3ShowIoBox("m3_config", "import", "", "settings");
        merchantV3IoStatus("m3_config", "Clipboard read blocked - paste the text below.", false);
    });
}

function openMerchantConfigPanel() {
    var existing = parent.$("#merchant_v3_config_float");
    if (existing.length) { merchantV3NormalizeWindowPosition(existing); merchantV3SaveWindowPosition("config", existing); existing.remove(); return; }
    parent.$("body").append("<div id='merchant_v3_config_float' style='position:fixed;top:95px;right:555px;z-index:" + alUiZIndex("dialog") + ";width:560px;max-width:calc(100vw - 30px);height:82vh;max-height:82vh;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace'><div class='merchant_v3_config_head' style='padding:8px 12px;cursor:move;color:#f0c766;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none;flex-shrink:0'>Merchant V3 Configuration <span id='m3_config_x' style='float:right;color:#999;font-size:19px;cursor:pointer'>&times;</span></div><div id='merchant_v3_config_content' style='overflow-y:auto;flex:1;min-height:0'></div>" + merchantV3IoBoxHtml("m3_config") + "<div style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #343752;flex-shrink:0'><button class='m3-button gold' id='m3_apply_config'>APPLY AND SAVE</button><button class='m3-button red' id='m3_reset_config'>RESET V3 DEFAULTS</button><button class='m3-button' id='m3_close_config'>CLOSE</button><button class='m3-button' id='m3_export_all' title='Copy every script setting and saved state in localStorage to the clipboard as JSON'>EXPORT ALL</button><button class='m3-button' id='m3_import_all' title='Load an EXPORT ALL file from the clipboard into localStorage (reload afterwards)'>IMPORT ALL</button><span id='m3_config_status' style='display:none;flex:1 1 100%;color:#66dd66;font-size:10px;line-height:1.35'></span></div></div>");
    var panel = parent.$("#merchant_v3_config_float");
    var configHead = parent.$(".merchant_v3_config_head");
    configHead.css({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }).html(
        "<span>Merchant V3 Configuration</span>" +
        "<span style='display:flex;align-items:center;gap:7px'>" +
        "<button id='merchant_ponty' style='background:#30264a;color:#e6c9ff;border:1px solid #a56dcc;" +
        "border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>PONTY ITEMS</button>" +
        "<button id='merchant_loot' style='background:#243428;color:#a7e6b0;border:1px solid #58a96a;" +
        "border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>LOOT</button>" +
        "<button id='merchant_upgrade' style='background:#382543;color:#e4b8ff;border:1px solid #a56dcc;" +
        "border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>UPGRADE</button>" +
        "<button id='merchant_route' style='background:#173d46;color:#8edfff;border:1px solid #51d2e1;" +
        "border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>ROUTE</button>" +
        "<button id='merchant_anniversary' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;" +
        "border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>EVENT</button>" +
        "<span id='m3_config_x' style='color:#999;font-size:19px;cursor:pointer;padding:0 4px'>&times;</span></span>"
    );
    merchantV3EnablePersistentDrag(panel, ".merchant_v3_config_head", "config");
    parent.$("#m3_config_x").on("click", openMerchantConfigPanel);
    parent.$("#m3_export_all").on("click", merchantV3ExportAll);
    parent.$("#m3_import_all").on("click", merchantV3ImportAll);
    merchantV3BindIoBox("m3_config", merchantV3ImportAllText);
    parent.$("#merchant_ponty").on("click", openMerchantPontyPanel);
    parent.$("#merchant_loot").on("click", openMerchantLootPanel);
    parent.$("#merchant_upgrade").on("click", openMerchantUpgradePanel);
    parent.$("#merchant_route").on("click", openMerchantPatrolRoutePanel);
    if (typeof openMerchantV4AnniversaryPanel === "function") {
        parent.$("#merchant_anniversary").on("click", openMerchantV4AnniversaryPanel);
    } else {
        parent.$("#merchant_anniversary").remove();
    }
    renderMerchantV3Config();
}

function merchantGatheringMetricHtml(skill) {
    var label = skill.charAt(0).toUpperCase() + skill.slice(1);
    var toolList = skill === "fishing" ? FISHING_RODS : PICKAXES;
    var definition = G.skills && G.skills[skill];
    var wait = gatheringCooldownMs(skill);
    var channel = gatheringChannel();
    var status = "Ready";
    var detail = hasToolEquipped(toolList) ? "Tool equipped" : "Tool in inventory";

    if (!MERCHANT_CONFIG.gathering.enabled) {
        status = "Disabled";
        detail = "Gathering automation off";
    } else if (!definition) {
        status = "Unavailable";
        detail = "Skill is not available";
    } else if (character.level < (definition.level || 0)) {
        status = "Level " + definition.level + "+";
        detail = "Character level is too low";
    } else if (!hasToolAnywhere(toolList)) {
        status = "Needs tool";
        detail = skill === "fishing" ? "Fishing rod required" : "Pickaxe required";
    } else if (channel === skill) {
        status = "Cast in progress";
        detail = "Waiting for the current result";
    } else if (wait > 0) {
        status = "Wait " + merchantFormatDuration(wait);
        detail = "Next " + label.toLowerCase() + " attempt";
    } else {
        var mpCost = Math.max(0, (definition.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
        if (character.mp < mpCost) {
            status = "Needs MP";
            detail = Math.ceil(mpCost) + " MP required";
        } else if (channel) {
            detail = channel.charAt(0).toUpperCase() + channel.slice(1) + " cast in progress";
        }
    }

    return "<div class='m-metric'><div class='m-label'>" + label + "</div><div class='m-value'>" +
        merchantEscape(status) + "</div><div class='m-detail'>" + merchantEscape(detail) + "</div></div>";
}

function merchantConfigUIClosePanels() {
    try {
        if (parent.$) parent.$("#merchant_v3_config_float, #merchant_patrol_route_float, #merchant_patrol_route_preview_float, #merchant_v3_loot_float, #merchant_v3_ponty_float, #merchant_v3_upgrade_float, #merchant_server_float").remove();
    } catch (_) { }
}

merchantConfigUIClosePanels();

var merchantConfigUIDestroyHook = function () {
    merchantConfigUIClosePanels();
    merchantPatrolRoutePreviewCleanup();
};

(function installMerchantConfigUIDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" && on_destroy !== merchantConfigUIDestroyHook ? on_destroy : null;
    on_destroy = function () {
        if (previousOnDestroy) {
            try { previousOnDestroy(); } catch (error) { console.log("Merchant config UI destroy error: " + error); }
        }
        merchantConfigUIDestroyHook();
    };
})();
