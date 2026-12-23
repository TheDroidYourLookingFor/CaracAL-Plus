var MERCHANT_BANK_VIEWER_MODE = "tab";

var MERCHANT_BANK_VIEWER_SLOT_COUNT = 42;

var MERCHANT_BANK_VIEWER_COLUMNS = 7;

var MERCHANT_BANK_VIEWER_CELL = 42;

var MERCHANT_BANK_VIEWER_ALL_KEY = "__all__";

var MERCHANT_BANK_VIEWER_STATE = { view: null };

var MERCHANT_BANK_VIEWER_PMAP = {
    festive: ["grey", "#00FF00", "F"], firehazard: ["grey", "#FF4500", "H"],
    glitched: ["grey", "#00CED1", "G"], gooped: ["grey", "#3CB371", "G"],
    legacy: ["grey", "#C0C0C0", "L"], lucky: ["grey", "#7CFC00", "L"],
    shiny: ["grey", "#FFD700", "S"], superfast: ["grey", "#8A2BE2", "S"]
};

function merchantBankViewerPretty3(quantity) {
    if (quantity < 10000) return String(quantity);
    if (quantity >= 1000000) {
        var millions = quantity / 1000000;
        return (millions >= 100 ? millions | 0 : merchantBankViewerStrip(millions)) + "m";
    }
    var thousands = quantity / 1000;
    return (thousands >= 100 ? thousands | 0 : merchantBankViewerStrip(thousands)) + "k";
}

function merchantBankViewerStrip(number) {
    var fixed = number.toFixed(1);
    return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

function merchantBankViewerPackSlotCount(items) {
    return Math.max(MERCHANT_BANK_VIEWER_SLOT_COUNT, Array.isArray(items) ? items.length : 0);
}

function merchantBankViewerNormalizeItemContainer(html) {
    return html
        .replace("margin: 2px; border: 2px solid",
            "margin: 0; box-sizing: border-box; border: 2px solid")
        .replace("background: black; position: absolute; bottom: -2px; left: -2px; border: 2px solid",
            "background: black; position: absolute; bottom: 0; left: 0; width: 42px; height: 42px; box-sizing: border-box; border: 2px solid");
}

function merchantBankViewerGoldText(bankData) {
    var gold = bankData && Number(bankData.gold);
    if (!Number.isFinite(gold) && typeof character !== "undefined" && character && character.user) {
        gold = Number(character.user.gold);
    }
    return Number.isFinite(gold) ? Math.floor(gold).toLocaleString("en-US") : "Unavailable";
}

function merchantBankViewerLoadLocal() {
    try {
        return alStorageRead(MERCHANT_BANK_SNAPSHOT_KEY, null);
    } catch (_) {
        return null;
    }
}

function merchantBankViewerSaveLocal(bankData, refresh) {
    if (!bankData) return;
    try {
        var snapshot = JSON.parse(JSON.stringify(bankData));
        snapshot.__refresh = {
            status: refresh && refresh.status || "ready",
            seenAt: refresh && refresh.seenAt || now(),
            error: refresh && refresh.error || null
        };
        if (alStorageWrite(MERCHANT_BANK_SNAPSHOT_KEY, snapshot) && typeof alStorageRemove === "function") {
            alStorageRemove(alTeam().merchant + ".MerchantBankUI.bankSnapshot");
        }
    } catch (_) { }
}

var MERCHANT_BANK_VIEWER_POSITION_ID = "bank";

function merchantBankViewerRememberPosition(panel) {
    if (!panel || !panel.length || typeof merchantV3SaveWindowPosition !== "function") return;
    try { merchantV3SaveWindowPosition(MERCHANT_BANK_VIEWER_POSITION_ID, panel); } catch (_) { }
}

function merchantBankViewerOpen() {
    var existing = parent.$("#merchant_bank_viewer_float");
    if (existing.length) {
        merchantBankViewerRememberPosition(existing);
        existing.remove();
        return;
    }
    return merchantBankViewerRenderBankItems();
}

function merchantBankViewerAddButton() {
    var $ = parent.$;
    if (!$ || !$("#toprightcorner").length) return;
    $("#bankbutton, .codebuttonmerchant_bank_viewer").remove();
    var anchor = $("#merchant_dashboard_button").length ? $("#merchant_dashboard_button") : $("#toprightcorner").children().first();
    $("<div id='bankbutton' class='gamebutton' title='View My Bank' style='cursor:pointer'>🏧</div>")
        .on("click", merchantBankViewerOpen)
        .insertAfter(anchor);
}

async function merchantBankViewerRenderBankItems(ownerId) {
    var bankData = character.bank || null, sourceNote = "";
    if (bankData) sourceNote = "Live bank contents.";
    if (!bankData) {
        bankData = merchantBankViewerLoadLocal();
        if (bankData) sourceNote = "Saved bank contents. Recent changes may not appear yet.";
    }
    if (!bankData) {
        try {
            var response = await fetch("https://aldata.earthiverse.ca/bank/" + encodeURIComponent(ownerId || character.owner));
            if (!response.ok) throw new Error("HTTP " + response.status);
            var responseText = await response.text();
            if (!responseText.trim()) throw new Error("empty response");
            try { bankData = JSON.parse(responseText); }
            catch (_) { throw new Error("invalid JSON response"); }
            sourceNote = "Fetched from aldata.earthiverse.ca. May be out of date.";
        } catch (error) {
            game_log("Couldn't fetch bank data: " + (error.message || error), "red");
            return;
        }
    }
    if (!bankData) return game_log("No bank data found.");
    if (character.bank && bankData === character.bank) merchantBankViewerSaveLocal(bankData);
    var bankGoldText = merchantBankViewerGoldText(bankData);

    if (MERCHANT_BANK_VIEWER_MODE === "tab") {
        var packs = Object.keys(bankData).filter(function (key) { return Array.isArray(bankData[key]); })
            .sort(function (a, b) {
                return parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/));
            });
        var tabCategories = [], tabUsed = 0, tabTotal = 0;
        packs.forEach(function (pack) {
            var items = bankData[pack], rendered = [];
            var slotCount = merchantBankViewerPackSlotCount(items);
            var packNumber = parseInt((pack.match(/\d+/) || [])[0], 10);
            tabTotal += slotCount;
            for (var slot = 0; slot < slotCount; slot++) {
                var item = items[slot] || null;
                if (item) tabUsed++;
                rendered.push(item && item.q ? Object.assign({}, item, { q: merchantBankViewerPretty3(item.q), qfull: item.q }) : item);
            }
            if (rendered.length) tabCategories.push([pack, rendered, Number.isFinite(packNumber) ? "Pack " + (packNumber + 1) : pack]);
        });
        return merchantBankViewerRenderItems(tabCategories, tabUsed, tabTotal, true, bankGoldText, sourceNote);
    }

    var byName = new Map(), used = 0, total = 0;
    Object.keys(bankData).forEach(function (pack) {
        var items = bankData[pack];
        if (!Array.isArray(items)) return;
        total += items.length;
        items.forEach(function (item) {
            if (!item) return;
            used++;
            if (!byName.has(item.name)) byName.set(item.name, []);
            byName.get(item.name).push(item);
        });
    });

    var slotIds = ["helmet", "chest", "pants", "gloves", "shoes", "cape", "ring", "earring", "amulet", "belt", "orb", "weapon", "shield", "offhand", "elixir", "pot", "scroll", "material", "exchange", ""];
    var categoryNames = ["Helmets", "Armors", "Underarmors", "Gloves", "Shoes", "Capes", "Rings", "Earrings", "Amulets", "Belts", "Orbs", "Weapons", "Shields", "Offhands", "Elixirs", "Potions", "Scrolls", "Crafting and Collecting", "Exchangeables", "Others"];
    var categories = categoryNames.map(function (name) { return [name, []]; });

    object_sort(G.items, "gold_value").forEach(function (entry) {
        var id = entry[0], definition = entry[1];
        if (definition.ignore) return;
        for (var categoryIndex = 0; categoryIndex < slotIds.length; categoryIndex++) {
            var type = slotIds[categoryIndex];
            if (type && definition.type !== type &&
                !(type === "offhand" && ["source", "quiver", "misc_offhand"].indexOf(definition.type) !== -1) &&
                !(type === "scroll" && ["cscroll", "uscroll", "pscroll", "offering"].indexOf(definition.type) !== -1) &&
                !(type === "exchange" && definition.e)) continue;
            var raw = byName.get(id);
            if (raw && raw.length) raw.forEach(function (item) {
                categories[categoryIndex][1].push(item.q ? { name: item.name, level: item.level, p: item.p, q: merchantBankViewerPretty3(item.q), qfull: item.q } : item);
            });
            break;
        }
    });
    merchantBankViewerRenderItems(categories, used, total, false, bankGoldText, sourceNote);
}

function merchantBankViewerCellHtml(item) {
    var cell = MERCHANT_BANK_VIEWER_CELL;
    if (!item) {
        return "<div title='Empty bank slot' style='position:relative;display:inline-block;margin:0;border:2px solid #444;height:" + cell + "px;width:" + cell + "px;background:rgba(255,255,255,.035);vertical-align:top;box-sizing:border-box'></div>";
    }
    var definition = G.items && G.items[item.name];
    if (!definition) {
        return "<div title='Unknown item: " + merchantEscape(item.name) + "' style='display:inline-flex;margin:0;border:2px solid #8a6262;height:" + cell + "px;width:" + cell + "px;color:#ffaaaa;font-size:8px;overflow:hidden;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;word-break:break-all'>" + merchantEscape(item.name) + "</div>";
    }
    var div = parent.item_container({ skin: definition.skin, size: 36, draggable: false, onclick: "render_item_info('" + item.name + "')" }, item);
    div = merchantBankViewerNormalizeItemContainer(div);
    if (item.p) {
        var propertyMap = MERCHANT_BANK_VIEWER_PMAP[item.p];
        var corner = propertyMap ? "<div class='trruui imu' style='border-color:" + propertyMap[0] + ";color:" + propertyMap[1] + "'>" + propertyMap[2] + "</div>" : "<div class='trruui imu' style='border-color:black;color:grey'>?</div>";
        div = div.replace("</div></div>", "</div>" + corner + "</div>");
    }
    var title = (definition.name || item.name) + (item.level ? " +" + item.level : "") + (item.qfull ? " x" + Number(item.qfull).toLocaleString("en-US") : "");
    return div.replace("<div ", "<div title='" + merchantEscape(title) + "' ");
}

function merchantBankViewerGridHtml(items) {
    var columns = MERCHANT_BANK_VIEWER_COLUMNS, cell = MERCHANT_BANK_VIEWER_CELL, cells = items.map(merchantBankViewerCellHtml);
    while (cells.length % columns) cells.push(merchantBankViewerCellHtml(null));
    return "<div style='display:grid;grid-template-columns:repeat(" + columns + "," + cell + "px);grid-auto-rows:" + cell + "px;gap:0;justify-content:start'>" + cells.join("") + "</div>";
}

function merchantBankViewerCountText(items, tab) {
    return tab ? items.filter(Boolean).length + "/" + items.length : String(items.length);
}

/**
 * A view is [key, items, label] or, for the "All" view, [key, [], label, sections] where sections are the
 * per-pack (or per-category) views drawn one after another, each under its own small heading.
 */
function merchantBankViewerViewHtml(view, tab) {
    if (!view[3]) return merchantBankViewerGridHtml(view[1]);
    return view[3].map(function (section, index) {
        return "<div style='color:#f0c766;font-size:11px;border-bottom:1px solid #343752;padding:" + (index ? "10px" : "0") + " 0 4px;margin-bottom:6px;display:flex;justify-content:space-between'><span>" +
            merchantEscape(section[2] || section[0]) + "</span><span style='color:#777B93'>" + merchantEscape(merchantBankViewerCountText(section[1], tab)) + "</span></div>" +
            merchantBankViewerGridHtml(section[1]);
    }).join("");
}

/**
 * The game draws item counts with its "pixel" font at 24px (js/html.js item_container + css/index.css .iqui).
 * Inside this panel the inherited monospace font made those counts wide enough to clip, so the count / level /
 * corner badges are re-sized here, scoped to the panel only.
 */
function merchantBankViewerStyle() {
    var scope = "#merchant_bank_viewer_float";
    var badge = [".iqui", ".iuui", ".truui", ".trruui"].map(function (name) { return scope + " " + name; }).join(",");
    return "<style>" +
        badge + "{font-family:pixel,'Courier New',monospace;font-size:16px;font-weight:normal;letter-spacing:0;line-height:12px;height:12px;padding:1px 2px;white-space:nowrap;box-sizing:content-box;text-shadow:none}" +
        scope + " select{width:100%;box-sizing:border-box;padding:5px 6px;background:#111326;color:#d7d9e8;border:1px solid #343752;border-radius:4px;font:12px 'Courier New',monospace;outline:none;cursor:pointer}" +
        scope + " select:focus{border-color:#d6a844}" +
        "</style>";
}

function merchantBankViewerRenderItems(categories, used, total, tab, bankGoldText, sourceNote) {
    var sections = categories.filter(function (entry) { return entry[1].length; });
    var views = sections.slice();
    if (sections.length > 1) {
        var everything = [].concat.apply([], sections.map(function (entry) { return entry[1]; }));
        views.unshift([MERCHANT_BANK_VIEWER_ALL_KEY, everything, tab ? "All packs" : "All categories", sections]);
    }
    var cell = MERCHANT_BANK_VIEWER_CELL, columns = MERCHANT_BANK_VIEWER_COLUMNS;
    var panelWidth = columns * cell + 24;
    var state = MERCHANT_BANK_VIEWER_STATE;
    var current = views.filter(function (entry) { return entry[0] === state.view; })[0] || sections[0];

    var options = views.map(function (entry) {
        return "<option value='" + merchantEscape(entry[0]) + "'" + (entry === current ? " selected" : "") + ">" + merchantEscape((entry[2] || entry[0]) + " · " + merchantBankViewerCountText(entry[1], tab)) + "</option>";
    }).join("");

    var parts = [
        "<div id='merchant_bank_viewer_float' style='position:fixed;top:95px;left:35px;z-index:" + alUiZIndex("panel") + ";width:" + panelWidth + "px;max-width:calc(100vw - 30px);max-height:82vh;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        merchantBankViewerStyle(),
        "<div class='merchant_bank_viewer_head' style='padding:6px 10px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none'>",
        "<span style='color:#f0c766;font-size:14px;font-weight:bold'>ATM Bank</span>",
        "<span id='merchant_bank_viewer_close' style='color:#999;font-size:20px;line-height:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div style='padding:8px 10px 0;flex:none'>",
        "<div style='display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:11px'><span style='color:#f0c766'>GOLD: " + merchantEscape(bankGoldText || "Unavailable") + "</span><span style='color:#777B93'>" + used + "/" + total + " slots used</span></div>",
        sourceNote ? "<div style='color:#777B93;font-size:10px;margin:4px 0 0;line-height:1.3'>" + merchantEscape(sourceNote) + "</div>" : "",
        views.length ? "<div style='margin-top:8px'><select id='merchant_bank_viewer_view'>" + options + "</select></div>" : "",
        "</div>",
        "<div id='merchant_bank_viewer_scroll' style='overflow-y:auto;overflow-x:hidden;flex:1;min-height:0;padding:8px 10px 10px'>",
        views.length
            ? "<div id='merchant_bank_viewer_grid'>" + merchantBankViewerViewHtml(current, tab) + "</div>"
            : "<div style='color:#777B93;text-align:center;padding:30px 8px;font-size:10px'>No unlocked bank packs are available.</div>",
        "</div></div>"
    ];
    parent.$("#merchant_bank_viewer_float").remove();
    parent.$("body").append(parts.join(""));
    var panel = parent.$("#merchant_bank_viewer_float");
    /**
     * When a view is taller than the window the scroll area gets a classic scrollbar; widen the panel by its
     * width so the 7 columns are never squeezed or cut off.
     */
    function fitScrollbar() {
        var box = parent.$("#merchant_bank_viewer_scroll")[0];
        if (!box) return;
        panel.css("width", panelWidth + "px");
        var extra = box.offsetWidth - box.clientWidth;
        if (extra > 0) panel.css("width", (panelWidth + extra) + "px");
    }
    parent.$("#merchant_bank_viewer_close").on("click", function () {
        merchantBankViewerRememberPosition(panel);
        panel.remove();
    });
    parent.$("#merchant_bank_viewer_view").on("change", function () {
        var key = parent.$(this).val();
        var view = views.filter(function (entry) { return entry[0] === key; })[0];
        if (!view) return;
        state.view = view[0];
        parent.$("#merchant_bank_viewer_grid").html(merchantBankViewerViewHtml(view, tab));
        parent.$("#merchant_bank_viewer_scroll").scrollTop(0);
        fitScrollbar();
    });
    fitScrollbar();
    if (typeof merchantV3EnablePersistentDrag === "function") {
        merchantV3EnablePersistentDrag(panel, ".merchant_bank_viewer_head", MERCHANT_BANK_VIEWER_POSITION_ID);
    } else {
        try { panel.draggable({ handle: ".merchant_bank_viewer_head", containment: "window" }); } catch (_) { }
    }
}

var MERCHANT_BANK_SNAPSHOT_KEY = alSharedStorageKey(
    "MerchantBankUI", "BankSnapshot", "v1",
    [alTeam().merchant + ".MerchantBankUI.bankSnapshot", "savedBank"]
);

var merchantUpgradeTableAddonInterval = null;

var merchantUpgradeTableAddonLastError = "";

var merchantUpgradeTableAddonDisabled = false;

function merchantDisableUpgradeTableAddon(reason) {
    merchantUpgradeTableAddonDisabled = true;
    merchantUpgradeTableAddonLastError = reason || "unsupported game client";
    if (merchantUpgradeTableAddonInterval) {
        clearInterval(merchantUpgradeTableAddonInterval);
        merchantUpgradeTableAddonInterval = null;
    }
    merchantActivity("system", "Upgrade Table Addon skipped because this game client uses a different shrine layout. Core Merchant automation continues.", "info");
}

function merchantAddUpgradeTableButtons() {
    if (merchantUpgradeTableAddonDisabled) return;
    if (parent.upgrade_buttons_added) {
        if (merchantUpgradeTableAddonInterval) {
            clearInterval(merchantUpgradeTableAddonInterval);
            merchantUpgradeTableAddonInterval = null;
        }
        return;
    }
    if (typeof parent.render_upgrade_shrine !== "function") return;

    var fullFunctionText = parent.render_upgrade_shrine.toString();
    var insertIndex = 0;
    var searchSequence = ["<div style=", "+=\""];
    for (var i = 0; i < searchSequence.length; i++) {
        var toSearch = searchSequence[i];
        insertIndex = fullFunctionText.indexOf(toSearch, insertIndex);
        if (insertIndex === -1) {
            merchantDisableUpgradeTableAddon(toSearch);
            return;
        }
        insertIndex += toSearch.length;
    }

    fullFunctionText = fullFunctionText.slice(0, insertIndex) +
        "<div style='display: inline-block'>" + fullFunctionText.slice(insertIndex);

    searchSequence = ["UPGRADE", "+=\"</div>\";"];
    for (var j = 0; j < searchSequence.length; j++) {
        toSearch = searchSequence[j];
        insertIndex = fullFunctionText.indexOf(toSearch, insertIndex);
        if (insertIndex === -1) {
            merchantDisableUpgradeTableAddon(toSearch);
            return;
        }
        insertIndex += toSearch.length;
    }

    var addonHtml = [
        "<div style='display: inline-block; vertical-align: top; padding-left: 5px'>",
        "<div style='display: block'>",
        parent.item_container({ skin: "scroll0", size: 20, onclick: "buy('scroll0')" }),
        "<div class='gamebutton clickable' onclick='buy(\"scroll0\", 10)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+10</div>",
        "<div class='gamebutton clickable' onclick='buy(\"scroll0\", 100)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+100</div>",
        "</div>",
        "<div style='display: block'>",
        parent.item_container({ skin: "scroll1", size: 20, onclick: "buy('scroll1')" }),
        "<div class='gamebutton clickable' onclick='buy(\"scroll1\", 10)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+10</div>",
        "<div class='gamebutton clickable' onclick='buy(\"scroll1\", 100)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+100</div>",
        "</div>",
        "<div style='display: block'>",
        parent.item_container({ skin: "scroll2", size: 20, onclick: "buy('scroll2')" }),
        "<div class='gamebutton clickable' onclick='buy(\"scroll2\", 10)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+10</div>",
        "<div class='gamebutton clickable' onclick='buy(\"scroll2\", 100)' style='line-height: 18px; font-size: 24px; padding: 4px; border: 2px solid gray; margin-top: 2px'>+100</div>",
        "</div>",
        "<div style='display: block'>",
        parent.item_container({ skin: "scroll3", size: 20, onclick: "buy('scroll3')" }),
        "</div>",
        "<div style='display: block'>",
        parent.item_container({ skin: "skill_massproduction", size: 30, onclick: "use_skill('massproduction'); upgrade(u_item,u_scroll,u_offering);" }),
        parent.item_container({ skin: "skill_massproductionpp", size: 30, onclick: "use_skill('massproductionpp'); upgrade(u_item,u_scroll,u_offering);" }),
        parent.item_container({ skin: "shade_offering", size: 30, onclick: "buy('offering')" }),
        "</div></div>"
    ].join("");

    var addonSource = "html+=" + JSON.stringify(addonHtml) + ";";
    fullFunctionText = fullFunctionText.slice(0, insertIndex) + addonSource +
        "html+=\"</div>\";" + fullFunctionText.slice(insertIndex);

    try {
        if (!parent.original_render_upgrade_shrine) {
            parent.original_render_upgrade_shrine = parent.render_upgrade_shrine;
        }
        parent.eval("this.render_upgrade_shrine = " + fullFunctionText);
        parent.upgrade_buttons_added = true;
        merchantUpgradeTableAddonLastError = "";
        if (merchantUpgradeTableAddonInterval) {
            clearInterval(merchantUpgradeTableAddonInterval);
            merchantUpgradeTableAddonInterval = null;
        }
    } catch (error) {
        merchantDisableUpgradeTableAddon("installation failed");
    }
}
