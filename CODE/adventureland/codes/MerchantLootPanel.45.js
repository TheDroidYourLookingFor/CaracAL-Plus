var merchantLootTab = "all";

var merchantLootDraft = {};

var merchantLootPolicyFilters = { auto: true, keep: true, bank: true, sell: true, upgrade: true };

var MERCHANT_OPERATIONAL_LOOT_PANEL_ITEMS = {
    hpot0: true, hpot1: true, mpot0: true, mpot1: true,
    scroll0: true, scroll1: true, scroll2: true,
    cscroll0: true, cscroll1: true, cscroll2: true
};

function merchantLootPanelIncludesProtectedName(name) {
    if (!MERCHANT_OPERATIONAL_LOOT_PANEL_ITEMS[name]) return false;
    return !!((MERCHANT_CONFIG.bank.keepItems || {})[name] ||
        (MERCHANT_CONFIG.bank.neverStore || {})[name] ||
        (MERCHANT_CONFIG.overflow.neverSell || {})[name] ||
        merchantV3LootAction(name) === "keep");
}

function merchantV3LootCategory(name) {
    if (merchantNeverSellName(name)) return MERCHANT_GATHERING_TOOL_ITEMS[name] ? "tools" : "misc";
    var def = G.items[name] || {};
    var type = String(def.type || "").toLowerCase();
    var wtype = String(def.wtype || "").toLowerCase();
    if (wtype === "rod" || wtype === "pickaxe") return "tools";
    if (["helmet", "chest", "pants", "shoes", "gloves", "amulet", "belt", "ring", "armor"].indexOf(type) !== -1) return "armor";
    if (def.wtype || type === "weapon" || ["wblade", "staff", "bow", "crossbow", "dagger", "claw", "fist", "stars"].indexOf(type) !== -1) return "weapons";
    if (def.s || def.stackable || character.items.some(function (item) { return item && item.name === name && item.q > 1; })) return "stackable";
    return "misc";
}

function merchantV3LootNames(tab) {
    tab = tab || merchantLootTab;
    var names = {};
    Object.keys(G.items || {}).forEach(function (name) { names[name] = true; });
    character.items.forEach(function (item) { if (item && item.name) names[item.name] = true; });
    [MERCHANT_CONFIG.bank.keepItems, MERCHANT_CONFIG.bank.neverStore, MERCHANT_CONFIG.overflow.neverSell,
        MERCHANT_CONFIG.lootRules].forEach(function (group) { Object.keys(group || {}).forEach(function (name) { names[name] = true; }); });
    MERCHANT_CONFIG.production.upgradeRules.concat(MERCHANT_CONFIG.production.compoundRules).forEach(function (rule) { names[rule.name] = true; });
    return Object.keys(names).filter(function (name) {
        return tab === "all" || merchantV3LootCategory(name) === tab;
    }).sort(function (a, b) {
        return merchantV3ItemLabel(a).localeCompare(merchantV3ItemLabel(b)) || a.localeCompare(b);
    });
}

function merchantV3LootAction(name) {
    var action = merchantLootRuleAction(name);
    if (action !== "auto") return action;
    if (MERCHANT_CONFIG.bank.keepItems[name]) return "keep";
    if (MERCHANT_CONFIG.bank.neverStore[name]) return "keep";
    if (MERCHANT_CONFIG.overflow.neverSell[name]) return "keep";
    return "auto";
}

function merchantV3LootExcessAction(name) {
    var rule = merchantLootRule(name);
    return rule && rule.action === "upgrade" ? rule.excessAction : "sell";
}

function merchantV3LootDisplayAction(name) {
    var draft = merchantLootDraft[name];
    return draft && draft.action ? draft.action : merchantV3LootAction(name);
}

function merchantV3LootDisplayExcessAction(name) {
    var draft = merchantLootDraft[name];
    return draft && draft.excessAction ? draft.excessAction : merchantV3LootExcessAction(name);
}

function merchantV3AllLootPoliciesSelected() {
    return ["auto", "keep", "bank", "sell", "upgrade"].every(function (policy) {
        return merchantLootPolicyFilters[policy];
    });
}

function captureMerchantV3LootDraft() {
    merchantV3LootNames().forEach(function (name) {
        var field = parent.$("#m3_loot_" + merchantV3Id(name));
        if (field.length) {
            merchantLootDraft[name] = {
                action: field.val() || "auto",
                excessAction: parent.$("#m3_loot_excess_" + merchantV3Id(name)).val() ||
                    merchantV3LootDisplayExcessAction(name)
            };
        }

        else if (!merchantLootDraft[name]) {
            merchantLootDraft[name] = { action: merchantV3LootAction(name),
                excessAction: merchantV3LootExcessAction(name) };
        }
    });
}

function bindMerchantV3LootTabs() {
    parent.$(".m3-loot-tab").on("click", function () {
        captureMerchantV3LootDraft();
        merchantLootTab = parent.$(this).attr("data-tab") || "all";
        parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
        bindMerchantV3LootTabs();
    });
    parent.$(".m3-loot-policy").on("click", function () {
        captureMerchantV3LootDraft();
        var policy = parent.$(this).attr("data-policy");
        if (policy === "all") {
            ["auto", "keep", "bank", "sell", "upgrade"].forEach(function (name) { merchantLootPolicyFilters[name] = true; });
        } else if (merchantLootPolicyFilters[policy] !== undefined) {
            merchantLootPolicyFilters[policy] = !merchantLootPolicyFilters[policy];
        }
        parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
        bindMerchantV3LootTabs();
    });
    parent.$(".m3-loot-action").on("change", function () {
        captureMerchantV3LootDraft();
        parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
        bindMerchantV3LootTabs();
    });
}

function merchantV3LootHtml() {
    var tabs = ["all", "armor", "weapons", "tools", "stackable", "misc"].map(function (tab) {
        var label = tab.charAt(0).toUpperCase() + tab.slice(1);
        return "<button class='m3-loot-tab" + (merchantLootTab === tab ? " active" : "") + "' data-tab='" + tab + "'>" + label + "</button>";
    }).join("");
    var policies = ["all", "auto", "keep", "bank", "sell", "upgrade"].map(function (policy) {
        var label = policy === "all" ? "All Policies" : policy.charAt(0).toUpperCase() + policy.slice(1);
        var active = policy === "all" ? merchantV3AllLootPoliciesSelected() : !!merchantLootPolicyFilters[policy];
        return "<button class='m3-loot-policy" + (active ? " active" : "") + "' data-policy='" + policy + "'>" + label + "</button>";
    }).join("");
    var rows = merchantV3LootNames().filter(function (name) {
        return !!merchantLootPolicyFilters[merchantV3LootDisplayAction(name)];
    }).map(function (name) {
        var id = merchantV3Id(name), action = merchantV3LootDisplayAction(name);
        var excess = merchantV3LootDisplayExcessAction(name);
        var excessSelect = action === "upgrade" ? "<select id='m3_loot_excess_" + id + "' title='What to do with excess items after upgrading'><option value='sell' " + (excess === "sell" ? "selected" : "") + ">Excess: Sell</option><option value='bank' " + (excess === "bank" ? "selected" : "") + ">Excess: Bank</option><option value='keep' " + (excess === "keep" ? "selected" : "") + ">Excess: Keep</option></select>" : "";
        return "<div class='m3-loot-row'><span title='Internal item id: " + merchantEscape(name) + "'><span class='m3-loot-name'>" + merchantEscape(merchantV3ItemLabel(name)) + "</span><small class='m3-loot-id'>[" + merchantEscape(name) + "]</small></span><select class='m3-loot-action' id='m3_loot_" + id + "'><option value='auto' " + (action === "auto" ? "selected" : "") + ">Auto</option><option value='keep' " + (action === "keep" ? "selected" : "") + ">Keep</option><option value='bank' " + (action === "bank" ? "selected" : "") + ">Bank</option><option value='sell' " + (action === "sell" ? "selected" : "") + ">Sell</option><option value='upgrade' " + (action === "upgrade" ? "selected" : "") + ">Upgrade</option></select>" + excessSelect + "</div>";
    }).join("");
    return "<style>#merchant_v3_loot_content *{box-sizing:border-box}.m3-loot-body{padding:12px;color:#d7d9e8;font:11px 'Courier New',monospace}.m3-loot-tabs,.m3-loot-policies{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:7px}.m3-loot-tab,.m3-loot-policy{background:#17182a;color:#9a9db3;border:1px solid #444861;border-radius:4px;padding:5px 8px;cursor:pointer;font:10px 'Courier New',monospace}.m3-loot-tab.active{background:#173d46;color:#8edfff;border-color:#51d2e1}.m3-loot-policy.active{background:#382543;color:#e4b8ff;border-color:#a56dcc}.m3-loot-policy[data-policy='sell'].active{background:#3b1e27;color:#ff9eac;border-color:#c55a6b}.m3-loot-policy[data-policy='bank'].active{background:#3d3218;color:#ffe093;border-color:#d6a844}.m3-loot-policy[data-policy='keep'].active{background:#243428;color:#a7e6b0;border-color:#58a96a}.m3-loot-policy[data-policy='auto'].active{background:#173d46;color:#8ef1ff;border-color:#51d2e1}.m3-loot-policy[data-policy='upgrade'].active{background:#1e2e3d;color:#93c5fd;border-color:#4a8fd4}.m3-loot-filter-label{color:#777b93;font-size:9px;text-transform:uppercase;margin:3px 0}.m3-loot-head,.m3-loot-row{display:grid;grid-template-columns:1fr 100px 112px;gap:8px;align-items:center;padding:6px 0}.m3-loot-head{color:#777b93;text-transform:uppercase;font-size:9px;border-bottom:1px solid #343752}.m3-loot-row{border-bottom:1px solid #24263a}.m3-loot-row select{width:100%;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:4px;font:10px 'Courier New',monospace}.m3-loot-name{color:#f0f1fa}.m3-loot-id{display:block;color:#777b93;font-size:8px;margin-top:2px}.m3-loot-help{color:#777b93;font-size:9px;line-height:1.35;margin:5px 0 8px}</style><div class='m3-loot-body'><div class='m3-loot-help'>Every item in the current game catalog is shown and automatically grouped by category. Auto keeps the merchant's conservative built-in behavior. Keep, Bank, Sell, or Upgrade explicitly overrides Auto for that item. Upgrade follows the matching Upgrade Rules window; its second selector controls whether excess copies are sold, banked, or kept after the configured target is reached.</div><div class='m3-loot-filter-label'>Item category</div><div class='m3-loot-tabs'>" + tabs + "</div><div class='m3-loot-filter-label'>Policy filters — select one or more</div><div class='m3-loot-policies'>" + policies + "</div><div class='m3-loot-head'><span>Item</span><span>Policy</span><span>Excess</span></div>" + (rows || "<div class='m3-loot-help'>No items match the selected filters.</div>") + "</div>";
}

function applyMerchantV3Loot() {
    captureMerchantV3LootDraft();
    merchantV3LootNames("all").forEach(function (name) {

        var draft = merchantLootDraft[name] || { action: merchantV3LootAction(name), excessAction: merchantV3LootExcessAction(name) };
        merchantV3SetLootRule(name, draft.action || "auto", draft.excessAction);
    });
    merchantLootDraft = {};
    saveMerchantV3LootRules();
    saveMerchantV3Settings();
    parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
    bindMerchantV3LootTabs();
    merchantActivity("system", "V3 loot policies applied and saved.", "success");
}

var MERCHANT_LOOT_EXPORT_TYPE = "adventureland-merchant-loot-rules";

/**
 * Applies one loot policy to a single item and keeps the derived keep/bank/sell flags in step.
 * The bank limit is set in the CaracAL+ dashboard; this window keeps it.
 */
function merchantV3SetLootRule(name, action, excessAction, bankLimit) {
    action = normalizeMerchantLootAction(action);
    if (bankLimit === undefined) bankLimit = (merchantLootRule(name) || {}).bankLimit;
    delete MERCHANT_CONFIG.bank.keepItems[name];
    delete MERCHANT_CONFIG.bank.neverStore[name];
    delete MERCHANT_CONFIG.overflow.neverSell[name];
    if (action === "auto") delete MERCHANT_CONFIG.lootRules[name];
    else if (action === "keep") {
        MERCHANT_CONFIG.lootRules[name] = { action: "keep" };
        MERCHANT_CONFIG.bank.keepItems[name] = true;
        MERCHANT_CONFIG.overflow.neverSell[name] = true;
    } else if (action === "bank") {
        MERCHANT_CONFIG.lootRules[name] = merchantStoredLootRule("bank", { bankLimit: bankLimit });
        MERCHANT_CONFIG.overflow.neverSell[name] = true;
    } else if (action === "sell") {
        MERCHANT_CONFIG.lootRules[name] = { action: "sell" };
    } else if (action === "upgrade") {
        MERCHANT_CONFIG.lootRules[name] = {
            action: "upgrade",
            excessAction: normalizeMerchantLootExcessAction(excessAction)
        };
    }
}

function merchantV3LootIoStatus(message, ok) { merchantV3IoStatus("m3_loot", message, ok); }

function merchantV3ShowLootIoBox(mode, text) { merchantV3ShowIoBox("m3_loot", mode, text, "loot settings"); }

function merchantV3HideLootIoBox() { merchantV3HideIoBox("m3_loot"); }

function merchantV3LootIoBoxHtml() { return merchantV3IoBoxHtml("m3_loot"); }

function merchantV3LootExportData() {
    var rules = {};
    merchantV3LootNames("all").forEach(function (name) {
        var action = merchantV3LootAction(name);
        if (action === "auto") return;
        rules[name] = action === "upgrade"
            ? { action: action, excessAction: merchantV3LootExcessAction(name) }
            : merchantStoredLootRule(action, merchantLootRule(name));
    });
    return { type: MERCHANT_LOOT_EXPORT_TYPE, version: 1, exportedAt: new Date().toISOString(), rules: rules };
}

function merchantV3ExportLoot() {
    captureMerchantV3LootDraft();
    var unsaved = Object.keys(merchantLootDraft).filter(function (name) {
        var draft = merchantLootDraft[name];
        return draft.action !== merchantV3LootAction(name) ||
            (draft.action === "upgrade" && draft.excessAction !== merchantV3LootExcessAction(name));
    }).length;
    var data = merchantV3LootExportData();
    var count = Object.keys(data.rules).length;
    var text = JSON.stringify(data, null, 2);
    var note = unsaved ? " (" + unsaved + " unsaved edit" + (unsaved === 1 ? "" : "s") + " not included - press APPLY AND SAVE first)" : "";
    merchantV3CopyText(text).then(function () {
        merchantV3HideLootIoBox();
        merchantV3LootIoStatus("Copied " + count + " loot rule" + (count === 1 ? "" : "s") + " to the clipboard." + note, true);
    }, function () {
        merchantV3ShowLootIoBox("export", text);
        merchantV3LootIoStatus("Clipboard blocked. " + count + " rule" + (count === 1 ? "" : "s") + " shown below." + note, false);
    });
}

function merchantV3ParseLootImport(text) {
    var data;
    try { data = JSON.parse(String(text || "").trim()); }
    catch (_) { return { error: "That text is not valid JSON." }; }
    if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "That JSON does not contain loot settings." };
    if (data.type !== undefined && data.type !== MERCHANT_LOOT_EXPORT_TYPE) return { error: "That JSON is not an exported loot settings file." };
    var source = data.rules !== undefined ? data.rules : (data.type === undefined ? data : null);
    if (!source || typeof source !== "object" || Array.isArray(source)) return { error: "No loot rules found in that JSON." };
    var rules = {}, count = 0, skipped = 0;
    Object.keys(source).forEach(function (name) {
        var entry = source[name];
        var action = normalizeMerchantLootAction(entry && typeof entry === "object" ? entry.action : entry);
        if (action === "auto") return;
        var known = G.items && Object.prototype.hasOwnProperty.call(G.items, name);
        if (!known) { skipped++; return; }
        rules[name] = merchantStoredLootRule(action, entry);
        count++;
    });
    if (!count) return { error: "No usable loot rules found" + (skipped ? " (" + skipped + " skipped as unknown or protected items)." : ".") };
    return { rules: rules, count: count, skipped: skipped };
}

function merchantV3ImportLootText(text) {
    var parsed = merchantV3ParseLootImport(text);
    if (parsed.error) { merchantV3LootIoStatus(parsed.error, false); return false; }
    var names = {};
    merchantV3LootNames("all").forEach(function (name) { names[name] = true; });
    Object.keys(parsed.rules).forEach(function (name) { names[name] = true; });
    Object.keys(names).forEach(function (name) {
        var rule = Object.prototype.hasOwnProperty.call(parsed.rules, name) ? parsed.rules[name] : null;
        merchantV3SetLootRule(name, rule ? rule.action : "auto", rule ? rule.excessAction : null, rule && rule.bankLimit || null);
    });
    merchantLootDraft = {};
    saveMerchantV3LootRules();
    saveMerchantV3Settings();
    merchantV3HideLootIoBox();
    parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
    bindMerchantV3LootTabs();
    var message = "Imported " + parsed.count + " loot rule" + (parsed.count === 1 ? "" : "s") + " and saved" +
        (parsed.skipped ? " (" + parsed.skipped + " unknown/protected skipped)" : "") + ".";
    merchantV3LootIoStatus(message, true);
    merchantActivity("system", "V3 loot policies imported from clipboard: " + parsed.count + " rules.", "success");
    return true;
}

function merchantV3ImportLoot() {
    merchantV3LootIoStatus("Reading clipboard...", true);
    merchantV3ReadClipboardText().then(function (text) {
        merchantV3ImportLootText(text);
    }, function () {
        merchantV3ShowLootIoBox("import");
        merchantV3LootIoStatus("Clipboard read blocked - paste the text below.", false);
    });
}

function openMerchantLootPanel() {
    var existing = parent.$("#merchant_v3_loot_float");
    if (existing.length) { merchantV3SaveWindowPosition("loot", existing); existing.remove(); return; }
    parent.$("body").append("<div id='merchant_v3_loot_float' style='position:fixed;top:115px;left:45px;z-index:" + alUiZIndex("dialog") + ";width:430px;max-width:calc(100vw - 30px);height:78vh;max-height:78vh;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace'><div class='merchant_v3_loot_head' style='padding:8px 12px;cursor:move;color:#f0c766;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none;flex-shrink:0'>Merchant V3 Loot Policies <span id='m3_loot_x' style='float:right;color:#999;font-size:19px;cursor:pointer'>&times;</span></div><div id='merchant_v3_loot_content' style='overflow-y:auto;flex:1;min-height:0'></div>" + merchantV3LootIoBoxHtml() + "<div style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #343752;background:#0d0d1a;flex-shrink:0'><button class='m3-button' id='m3_apply_loot' style='background:#173d46;color:#8ef1ff;border:1px solid #51d2e1;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>APPLY AND SAVE</button><button class='m3-button' id='m3_close_loot' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>CLOSE</button><button class='m3-button' id='m3_export_loot' title='Copy these loot settings to the clipboard as JSON' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>EXPORT</button><button class='m3-button' id='m3_import_loot' title='Load loot settings from JSON on the clipboard' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace;letter-spacing:.2px'>IMPORT</button><span id='m3_loot_status' style='display:none;flex:1 1 100%;color:#66dd66;font-size:10px;line-height:1.35'></span></div></div>");
    var panel = parent.$("#merchant_v3_loot_float");
    merchantV3EnablePersistentDrag(panel, ".merchant_v3_loot_head", "loot");
    merchantLootTab = "all";
    merchantLootDraft = {};

    merchantLootPolicyFilters = { auto: true, keep: true, bank: true, sell: true, upgrade: true };
    parent.$("#m3_loot_x").on("click", openMerchantLootPanel);
    parent.$("#merchant_v3_loot_content").html(merchantV3LootHtml());
    bindMerchantV3LootTabs();
    parent.$("#m3_apply_loot").on("click", applyMerchantV3Loot);
    parent.$("#m3_close_loot").on("click", openMerchantLootPanel);
    parent.$("#m3_export_loot").on("click", merchantV3ExportLoot);
    parent.$("#m3_import_loot").on("click", merchantV3ImportLoot);
    merchantV3BindIoBox("m3_loot", merchantV3ImportLootText);
}
