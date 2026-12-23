var MERCHANT_TRIO_INVENTORY_RESPONSE_LEGACY_PREFIX = "droid_merchant_trio_inventory_v1_";

var MERCHANT_TRIO_INVENTORY_REQUEST_TYPE = "merchant_trio_inventory_request_v1";

var MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE = "merchant_trio_inventory_response_v1";

var MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS = 6 * 60 * 60 * 1000;

var merchantTrioInventoryPending = {};

function merchantTrioInventoryResponseKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "inventoryResponse", MERCHANT_TRIO_INVENTORY_RESPONSE_LEGACY_PREFIX + name);
}

function merchantTrioInventoryRecoveryKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "inventoryRecovery", "droid_merchant_trio_inventory_recovery_v1_" + encodeURIComponent(String(name)));
}

function merchantTrioBankRecoveryKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "bankRecovery", "droid_merchant_trio_bank_recovery_v1_" + encodeURIComponent(String(name)));
}

function merchantTrioInventoryLiveReady() {
    return !!(character && character.name && Array.isArray(character.items) && character.items.length > 0);
}

function merchantTrioInventoryRecoveryUsable(snapshot, name) {
    if (!snapshot || snapshot.name !== name || snapshot.verified !== true ||
        !Array.isArray(snapshot.items) || snapshot.items.length === 0 ||
        typeof snapshot.updatedAt !== "number" || typeof snapshot.verifiedAt !== "number") return false;
    return now() - snapshot.verifiedAt <= MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS;
}

function merchantTrioStoreInventoryRecovery(snapshot) {
    if (!snapshot || !snapshot.name || !merchantTrioInventoryRecoveryUsable(snapshot, snapshot.name)) return false;
    try { return alStorageWrite(merchantTrioInventoryRecoveryKey(snapshot.name), snapshot); } catch (_) { return false; }
}

function merchantTrioReadInventoryRecovery(name) {
    try {
        var snapshot = alStorageRead(merchantTrioInventoryRecoveryKey(name), null);
        return merchantTrioInventoryRecoveryUsable(snapshot, name) ? snapshot : null;
    } catch (_) {
        return null;
    }
}

function merchantTrioBankLiveReady() {
    if (!character || !character.name || !character.bank || typeof character.bank !== "object") return false;
    return Object.keys(character.bank).some(function (pack) {
        return /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]);
    });
}

function merchantTrioBankSnapshot() {
    if (!merchantTrioBankLiveReady()) return null;
    var packs = {};
    Object.keys(character.bank).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(character.bank[pack])) return;
        packs[pack] = character.bank[pack].map(merchantTrioInventoryCloneItem);
    });
    return {
        name: character.name,
        packs: packs,
        gold: Math.max(0, Math.round(character.bank.gold || 0)),
        updatedAt: now(),
        verified: true,
        verifiedAt: now()
    };
}

function merchantTrioBankRecoveryUsable(snapshot, name) {
    if (!snapshot || snapshot.name !== name || snapshot.verified !== true ||
        !snapshot.packs || typeof snapshot.packs !== "object" ||
        typeof snapshot.updatedAt !== "number" || typeof snapshot.verifiedAt !== "number") return false;
    var hasPack = Object.keys(snapshot.packs).some(function (pack) {
        return /^items\d+$/.test(pack) && Array.isArray(snapshot.packs[pack]);
    });
    return hasPack && now() - snapshot.verifiedAt <= MERCHANT_TRIO_INVENTORY_RECOVERY_MAX_AGE_MS;
}

function merchantTrioStoreBankRecovery(snapshot) {
    if (!snapshot || !snapshot.name || !merchantTrioBankRecoveryUsable(snapshot, snapshot.name)) return false;
    try { return alStorageWrite(merchantTrioBankRecoveryKey(snapshot.name), snapshot); } catch (_) { return false; }
}

function merchantTrioReadBankRecovery(name) {
    try {
        var snapshot = alStorageRead(merchantTrioBankRecoveryKey(name), null);
        return merchantTrioBankRecoveryUsable(snapshot, name) ? snapshot : null;
    } catch (_) {
        return null;
    }
}

function merchantTrioInventoryCloneItem(item) {
    if (!item) return null;
    try {
        return JSON.parse(JSON.stringify(item));
    } catch (_) {
        return {
            name: item.name,
            level: item.level || 0,
            q: item.q || 1,
            p: item.p,
            l: item.l,
            b: item.b,
            s: item.s,
            v: item.v,
            m: item.m
        };
    }
}

function merchantTrioEquipmentStorage() {
    return alStorageArea();
}

function merchantTrioEquipmentStorageKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "equipment", "droid_merchant_trio_equipment_v2_" + encodeURIComponent(String(name)));
}

function merchantTrioEquipmentPositionKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "equipmentPosition", "droid_merchant_trio_equipment_position_v1_" + encodeURIComponent(String(name)));
}

var merchantTrioEquipmentSlotNames = [
    "earring1", "helmet", "earring2", "amulet",
    "mainhand", "chest", "offhand", "cape",
    "ring1", "pants", "ring2", "orb",
    "belt", "shoes", "gloves", "elixir"
];

function merchantTrioEquipmentSlotsFromData(equipped) {
    var slots = {};
    equipped = equipped || {};
    merchantTrioEquipmentSlotNames.forEach(function (slot) {
        slots[slot] = merchantTrioInventoryCloneItem(equipped[slot]);
    });
    return slots;
}

function merchantTrioEquipmentSlotsSnapshot() {
    return merchantTrioEquipmentSlotsFromData(character.slots || {});
}

function merchantTrioStoreEquipmentSnapshot(name, slots, updatedAt) {
    if (!name || !slots) return false;
    var storage = merchantTrioEquipmentStorage();
    if (!storage) return false;
    try {
        return alStorageWrite(merchantTrioEquipmentStorageKey(name), {
            name: name,
            slots: merchantTrioEquipmentSlotsFromData(slots),
            updatedAt: typeof updatedAt === "number" ? updatedAt : now()
        });
    } catch (_) {
        return false;
    }
}

function merchantTrioReadEquipmentSnapshot(name) {
    var storage = merchantTrioEquipmentStorage();
    if (!storage || !name) return null;
    try {
        var snapshot = alStorageRead(merchantTrioEquipmentStorageKey(name), null);
        if (!snapshot || snapshot.name !== name || !snapshot.slots || typeof snapshot.slots !== "object") return null;
        return snapshot;
    } catch (_) {
        return null;
    }
}

var merchantTrioEquipmentSignature = null;

function merchantTrioPersistLocalInventoryRecovery() {
    if (!merchantTrioInventoryLiveReady()) return;
    var snapshot = merchantTrioInventoryLocalSnapshot();
    snapshot.verified = true;
    snapshot.verifiedAt = now();
    merchantTrioStoreInventoryRecovery(snapshot);
    merchantTrioStoreBankRecovery(merchantTrioBankSnapshot());
}

function merchantTrioPersistLocalEquipmentSnapshot() {
    var slots = merchantTrioEquipmentSlotsSnapshot();
    var signature;
    try { signature = JSON.stringify(slots); } catch (_) { signature = null; }
    if (signature && signature === merchantTrioEquipmentSignature) return;
    if (merchantTrioStoreEquipmentSnapshot(character.name, slots, now())) {
        merchantTrioEquipmentSignature = signature;
    }
}

function merchantTrioEquipmentSnapshotStart() {
    merchantTrioPersistLocalInventoryRecovery();
    merchantTrioPersistLocalEquipmentSnapshot();
    if (!merchantTrioEquipmentSnapshotInterval && typeof merchantInterval === "function") {
        merchantTrioEquipmentSnapshotInterval = merchantInterval(function () {
            merchantTrioPersistLocalInventoryRecovery();
            merchantTrioPersistLocalEquipmentSnapshot();
        }, 30000);
    }
}

function merchantTrioInventoryLocalSnapshot() {
    var items = (character.items || []).map(merchantTrioInventoryCloneItem);
    var slots = merchantTrioEquipmentSlotsSnapshot();
    return {
        name: character.name,
        items: items,
        size: items.length,
        slots: slots,
        gold: Math.max(0, Math.round(character.gold || 0)),
        updatedAt: now()
    };
}

function merchantTrioInventoryRequest(name) {
    if (merchantTrioActiveTeam().indexOf(name) === -1 && name !== character.name) return;
    var key = merchantTrioInventoryResponseKey(name);
    var requestId = character.name + "-" + now() + "-" + Math.floor(Math.random() * 1000000);
    merchantTrioInventoryPending[name] = requestId;
    if (name === character.name) {
        if (!merchantTrioInventoryLiveReady()) return;
        var localSnapshot = merchantTrioInventoryLocalSnapshot();
        localSnapshot.verified = true;
        localSnapshot.verifiedAt = now();
        set(key, localSnapshot);
        merchantTrioStoreInventoryRecovery(localSnapshot);
        merchantTrioStoreBankRecovery(merchantTrioBankSnapshot());
        merchantTrioStoreEquipmentSnapshot(name, localSnapshot.slots, localSnapshot.updatedAt);
        return;
    }
    if (typeof send_cm !== "function") {
        game_log("Cannot sync " + name + " inventory: send_cm is unavailable.", "orange");
        return;
    }
    try {
        send_cm(name, { type: MERCHANT_TRIO_INVENTORY_REQUEST_TYPE, requestId: requestId });
    } catch (error) {
        game_log("Couldn't request " + name + " inventory: " + (error.message || error), "orange");
    }
}

function merchantTrioInventoryRequestAll() {
    merchantTrioActiveTeam().forEach(merchantTrioInventoryRequest);
}

var MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant, "MerchantTrioUI", "inventoryControlRequest", "droid_trio_inventory_control_v1");

function merchantTrioInventoryProcessExternalRequest() {
    if (!character || character.name !== MERCHANT_CONFIG.merchant) return;

    var request = null;
    try { request = get(MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY); } catch (_) { return; }
    if (!request || typeof request !== "object" || Array.isArray(request) || request.handledAt) return;

    var requestId = typeof request.id === "string" ? request.id : "";
    var requestedAt = Number(request.requestedAt) || 0;
    if (!requestId || requestId.length > 120 || request.source !== "CaracAL+" ||
        !requestedAt || now() - requestedAt > 120000 || requestedAt > now() + 30000) return;

    var ok = false;
    var message = "Unsupported Trio Inventory action.";
    var action = String(request.action || "");
    try {
        if (action === "syncAll") {
            merchantTrioInventoryRequestAll();
            ok = true;
            message = "Inventory sync requested for the active Trio.";
        } else if (action === "sync" && merchantTrioActiveTeam().indexOf(String(request.name || "")) !== -1) {
            merchantTrioInventoryRequest(String(request.name));
            ok = true;
            message = "Inventory sync requested for " + String(request.name) + ".";
        }
    } catch (error) {
        message = "Inventory sync failed: " + String(error && error.message || error);
        logError("CaracAL Trio Inventory control", error, "system");
    }

    request.handledAt = now();
    request.handledBy = character.name;
    request.ok = ok;
    request.message = message;
    try { set(MERCHANT_TRIO_INVENTORY_CONTROL_REQUEST_KEY, request); } catch (error) {
        logError("CaracAL Trio Inventory acknowledgement", error, "system");
    }
}

function merchantRefreshTrioInventoryPanel() {
    var content = parent.$("#merchant_trio_inventory_content");
    if (content.length) content.html(merchantTrioInventoryContentHtml());
    merchantRefreshTrioCharacterWindows();
}

function merchantTrioInventoryState(name) {
    if (name === character.name) {
        if (merchantTrioInventoryLiveReady()) {
            var localSnapshot = merchantTrioInventoryLocalSnapshot();
            localSnapshot.verified = true;
            localSnapshot.verifiedAt = now();
            merchantTrioStoreInventoryRecovery(localSnapshot);
            merchantTrioStoreBankRecovery(merchantTrioBankSnapshot());
            return { inventory: localSnapshot, bank: merchantTrioReadBankRecovery(name), live: true };
        }
        var recovered = merchantTrioReadInventoryRecovery(name);
        var bank = merchantTrioReadBankRecovery(name);
        return recovered ? { inventory: recovered, bank: bank, live: false, recovered: true } : null;
    }
    var snapshot = get(merchantTrioInventoryResponseKey(name));
    if (!snapshot || snapshot.name !== name || !Array.isArray(snapshot.items) || snapshot.items.length === 0) return null;
    return { inventory: snapshot, live: false };
}

/** The Rogue crab farmer is not a Trio member and does not answer inventory requests; it publishes its equipped gear itself (RogueCourier.88.js). */
function merchantTrioRogueEquipmentSnapshot(name) {
    if (typeof rogueEquipmentKey !== "function") return null;
    var snapshot = null;
    try { snapshot = get(rogueEquipmentKey(name)); } catch (_) { }
    if (!snapshot || snapshot.name !== name || !snapshot.slots || typeof snapshot.slots !== "object") return null;
    return snapshot;
}

function merchantTrioEquipmentState(name) {
    if (MERCHANT_TEAM.indexOf(name) === -1 && name !== character.name) {
        var rogueSnapshot = merchantTrioRogueEquipmentSnapshot(name);
        if (rogueSnapshot) return rogueSnapshot;
    }
    var local = merchantTrioReadEquipmentSnapshot(name);
    if (local) return local;
    if (name === character.name) {
        var own = merchantTrioInventoryLocalSnapshot();
        merchantTrioStoreEquipmentSnapshot(name, own.slots, own.updatedAt);
        return { name: name, slots: own.slots, updatedAt: own.updatedAt };
    }
    var shared = null;
    try { shared = get(merchantTrioInventoryResponseKey(name)); } catch (_) { }
    if (shared && shared.name === name && shared.slots && typeof shared.slots === "object") {
        merchantTrioStoreEquipmentSnapshot(name, shared.slots, shared.updatedAt);
        return { name: name, slots: shared.slots, updatedAt: shared.updatedAt };
    }
    return null;
}

function merchantTrioCharacterWindowContentHtml(name) {
    var state = merchantTrioEquipmentState(name);
    var slots = merchantTrioEquipmentSlotsFromData(state && state.slots);
    var html = "";
    try {
        if (parent && typeof parent.render_slots === "function") {
            var slotHtml = parent.render_slots({
                id: "merchant_trio_character_" + name,
                name: name,
                skin: "",
                slots: slots,
                me: false,
                stand: false
            }, { pure: true, gallery: true });
            html = "<div style='background-color: black; border: 5px solid gray; padding: 20px; font-size: 24px; display: inline-block; vertical-align: top;' class='merchant-trio-native-slots' title='Drag to move - scroll to resize'>" +
                slotHtml + "</div>";
        }
    } catch (error) {
        html = "";
    }
    if (!html) {
        html = "<div style='color:gray;text-align:center;padding:20px;font-size:14px'>EQUIPMENT UNAVAILABLE</div>";
    }
    return html;
}

function merchantTrioCharacterWindowHtml(name) {
    var owners = merchantTrioActiveTeam();
    if (owners.indexOf(MERCHANT_CONFIG.merchant) === -1) owners.push(MERCHANT_CONFIG.merchant);
    var index = owners.indexOf(name);
    if (index < 0) index = owners.length;
    var position = merchantTrioCharacterWindowPosition(name, index);
    return "<div id='" + merchantTrioCharacterWindowId(name) + "' class='merchant-trio-character-float' data-owner='" + merchantEscape(name) +
        "' style='position:fixed;top:" + position.top + "px;left:" + position.left + "px;z-index:" + alUiNextZIndex() + ";pointer-events:auto;zoom:" + merchantTrioWindowScale("equipment") + "'>" +
        merchantTrioCharacterWindowContentHtml(name) + "</div>";
}

function merchantTrioCharacterWindowId(name) {
    return "merchant_trio_character_float_" + String(name).replace(/[^a-zA-Z0-9_-]/g, "_");
}

/**
 * The window uses CSS zoom, so its left/top are in zoomed units (rendered = value * zoom).
 * Positions are stored as on-screen pixels ({visual:true}); older records stored the raw
 * css values made under MERCHANT_TRIO_CHARACTER_WINDOW_LEGACY_SCALE and are converted here.
 * The returned left/top are css values for the current scale.
 */
function merchantTrioCharacterWindowPosition(name, index) {
    var scale = merchantTrioWindowScale("equipment");
    var visual = { left: 12 + (Math.max(0, index) * 170), top: 120 };
    var storage = merchantTrioEquipmentStorage();
    if (storage) {
        try {
            var position = alStorageRead(merchantTrioEquipmentPositionKey(name), null);
            if (position && isFinite(position.left) && isFinite(position.top)) {
                var factor = position.visual ? 1 : MERCHANT_TRIO_CHARACTER_WINDOW_LEGACY_SCALE;
                visual = { left: position.left * factor, top: position.top * factor };
            }
        } catch (_) { }
    }
    return { left: Math.max(0, Math.round(visual.left / scale)), top: Math.max(0, Math.round(visual.top / scale)) };
}

function merchantTrioSaveCharacterWindowPosition(name, panel) {
    var storage = merchantTrioEquipmentStorage();
    if (!storage || !panel || !panel.length) return;
    var rect = panel[0].getBoundingClientRect();
    if (!isFinite(rect.left) || !isFinite(rect.top)) return;
    try {
        alStorageWrite(merchantTrioEquipmentPositionKey(name), {
            left: Math.round(rect.left), top: Math.round(rect.top), visual: true
        });
    } catch (_) { }
}

function merchantTrioResizeCharacterWindows(delta) {
    var current = merchantTrioWindowScale("equipment");
    var next = merchantTrioSetWindowScale("equipment", current + delta);
    if (next === current) return;
    for (var owner in merchantTrioCharacterPanels) {
        var panel = merchantTrioCharacterPanels[owner];
        if (!panel || !panel.length) continue;
        var rect = panel[0].getBoundingClientRect();
        panel[0].style.zoom = String(next);
        panel.css({ left: (rect.left / next) + "px", top: (rect.top / next) + "px" });
        merchantTrioSaveCharacterWindowPosition(owner, panel);
    }
}

function closeMerchantTrioCharacterWindow(name) {
    var panel = merchantTrioCharacterPanels[name];
    if (panel) panel.remove();
    delete merchantTrioCharacterPanels[name];
    parent.$("#" + merchantTrioCharacterWindowId(name)).remove();
}

function merchantRefreshTrioCharacterWindows() {
    for (var name in merchantTrioCharacterPanels) {
        var panel = merchantTrioCharacterPanels[name];
        if (!panel || !panel.length) {
            delete merchantTrioCharacterPanels[name];
            continue;
        }
        panel.html(merchantTrioCharacterWindowContentHtml(name));
    }
}

function merchantTrioInstallCharacterWindowDrag(name, panel) {
    if (!panel || !panel.length) return;
    var dragNamespace = ".merchantTrioCharacterDrag_" + String(name).replace(/[^a-zA-Z0-9_]/g, "_");
    var documentNode = parent.$(parent.document);
    var dragState = null;
    var suppressClickUntil = 0;

    panel.on("mousedown" + dragNamespace, ".merchant-trio-native-slots", function (event) {
        if (event.which !== 1) return;
        var rect = panel[0].getBoundingClientRect();
        if (!isFinite(rect.left) || !isFinite(rect.top)) return;
        dragState = {
            startX: event.clientX,
            startY: event.clientY,
            startLeft: rect.left,
            startTop: rect.top,
            moved: false
        };
        panel.css("z-index", alUiNextZIndex());
        documentNode.on("mousemove" + dragNamespace, function (moveEvent) {
            if (!dragState) return;
            var dx = moveEvent.clientX - dragState.startX;
            var dy = moveEvent.clientY - dragState.startY;
            if (!dragState.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
            dragState.moved = true;
            var zoom = parseFloat(panel[0].style.zoom) || 1;
            panel.css({
                left: ((dragState.startLeft + dx) / zoom) + "px",
                top: ((dragState.startTop + dy) / zoom) + "px"
            });
            moveEvent.preventDefault();
        });
        documentNode.on("mouseup" + dragNamespace, function () {
            if (!dragState) return;
            var moved = dragState.moved;
            dragState = null;
            documentNode.off("mousemove" + dragNamespace);
            documentNode.off("mouseup" + dragNamespace);
            if (moved) {
                suppressClickUntil = Date.now() + 250;
                merchantTrioSaveCharacterWindowPosition(name, panel);
            }
        });
    });

    panel[0].addEventListener("wheel", function (event) {
        event.preventDefault();
        event.stopPropagation();
        var nowMs = Date.now();
        if (nowMs - merchantTrioLastWheelResizeAt < 60) return;
        merchantTrioLastWheelResizeAt = nowMs;
        merchantTrioResizeCharacterWindows(event.deltaY < 0 ? MERCHANT_TRIO_WINDOW_SCALE_STEP : -MERCHANT_TRIO_WINDOW_SCALE_STEP);
    }, { passive: false });

    panel[0].addEventListener("click", function (event) {
        if (suppressClickUntil && Date.now() <= suppressClickUntil) {
            suppressClickUntil = 0;
            event.preventDefault();
            event.stopPropagation();
        }
    }, true);
}

function openMerchantTrioCharacterWindow(name) {
    if (!name) return;
    var existing = merchantTrioCharacterPanels[name];
    if (existing && existing.length) {
        closeMerchantTrioCharacterWindow(name);
        return;
    }
    parent.$("#" + merchantTrioCharacterWindowId(name)).remove();
    parent.$("body").append(merchantTrioCharacterWindowHtml(name));
    var panel = parent.$("#" + merchantTrioCharacterWindowId(name));
    merchantTrioCharacterPanels[name] = panel;
    merchantTrioInstallCharacterWindowDrag(name, panel);
}

function merchantTrioInventoryItemNameForClick(name) {
    return String(name).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function merchantTrioInventoryItemHtml(item, slot) {
    if (!item) {
        return "<div title='Empty slot " + (slot + 1) + "' style='display:inline-block;margin:2px;border:2px solid #444;height:42px;width:42px;background:rgba(255,255,255,.035);vertical-align:top;box-sizing:border-box'></div>";
    }
    var definition = G.items && G.items[item.name];
    if (!definition) {
        return "<div title='Unknown item: " + merchantEscape(item.name) + "' style='display:inline-flex;margin:2px;border:2px solid #8a6262;height:42px;width:42px;color:#ffaaaa;font-size:8px;overflow:hidden;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;word-break:break-all'>" +
            merchantEscape(item.name) + "</div>";
    }
    return parent.item_container({
        skin: definition.skin,
        size: 32,
        draggable: false,
        onclick: "render_item_info('" + merchantTrioInventoryItemNameForClick(item.name) + "')"
    }, item);
}

function merchantTrioInventoryCardHtml(name) {
    var data = merchantTrioInventoryState(name);
    var inventory = data && data.inventory;
    var items = inventory && Array.isArray(inventory.items) ? inventory.items : [];
    var size = inventory && typeof inventory.size === "number" ? inventory.size : items.length;
    var gold = inventory && typeof inventory.gold === "number" ? Math.max(0, Math.round(inventory.gold)) : null;
    var used = items.reduce(function (count, item) { return count + (item ? 1 : 0); }, 0);
    var status;
    if (!data) status = "NO SNAPSHOT";
    else if (data.live) status = "LIVE";
    else {
        var age = Math.max(0, Math.floor((now() - (inventory.updatedAt || now())) / 1000));
        status = data.recovered ? "CACHED " + age + "s AGO" : (age > 60 ? "STALE " + age + "s" : "SYNCED " + age + "s AGO");
    }

    var slots = [];
    for (var slot = 0; slot < size; slot++) slots.push(merchantTrioInventoryItemHtml(items[slot] || null, slot));
    return [
        "<div style='min-width:270px;background:#111326;border:1px solid #343752;border-radius:7px;padding:8px;box-sizing:border-box'>",
        "<div style='display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;padding-bottom:6px;margin-bottom:7px'>",
        "<span style='color:#f0c766;font-weight:bold;font-size:13px'>" + merchantEscape(name) + "</span>",
        "<span style='display:flex;align-items:center;gap:5px'>",
        "<span style='color:#777B93;font-size:9px'>" + status + " &middot; " + used + "/" + size + "</span>",
        "<button class='merchant_trio_inventory_sync' data-owner='" + merchantEscape(name) + "' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;border-radius:4px;padding:3px 6px;cursor:pointer;font:9px \"Courier New\",monospace'>SYNC</button>",
        "</span></div>",
        data ? "<div style='display:grid;grid-template-columns:repeat(6,42px);gap:0;justify-content:center'>" +
            slots.join("") + "</div><div style='border-top:1px solid #343752;color:#f0c766;font-size:17px;font-weight:bold;text-align:center;margin-top:7px;padding-top:6px'>GOLD: " +
            (gold == null ? "--" : gold.toLocaleString()) + "</div>" :
            "<div style='color:#777B93;text-align:center;padding:30px 8px;font-size:10px'>Character is not active in CODE mode.</div>",
        "</div>"
    ].join("");
}

function merchantTrioInventoryContentHtml() {
    return "<div style='display:grid;grid-template-columns:repeat(3,minmax(270px,1fr));gap:10px;min-width:830px;zoom:" +
        merchantTrioWindowScale("inventory") + "'>" +
        merchantTrioActiveTeam().map(merchantTrioInventoryCardHtml).join("") + "</div>";
}

function merchantTrioInventoryPanelHtml() {
    return [
        "<div id='merchant_trio_inventory_float' style='position:fixed;top:680px;left:1280px;z-index:" + alUiZIndex("panel") + ";width:max-content;max-width:calc(100vw - 30px);max-height:82vh;display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<style>#merchant_trio_inventory_float img{max-width:none!important;max-height:none!important}#merchant_trio_inventory_float .iqui{font-size:14px;line-height:12px;height:12px;padding:1px 2px 1px 2px}</style>",
        "<div class='merchant_trio_inventory_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;background:linear-gradient(135deg,#292111,#0d0d1a);user-select:none'>",
        "<span style='color:#f0c766;font-size:16px;font-weight:bold'>Trio Inventory</span>",
        "<span style='margin-left:auto;margin-right:10px;display:flex;align-items:center;gap:5px'>",
        "<button class='merchant_trio_inventory_zoom' data-dir='down' title='Smaller' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;border-radius:4px;padding:1px 7px;cursor:pointer;font:bold 12px \"Courier New\",monospace'>&minus;</button>",
        "<button class='merchant_trio_inventory_zoom' data-dir='up' title='Larger' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;border-radius:4px;padding:1px 7px;cursor:pointer;font:bold 12px \"Courier New\",monospace'>+</button>",
        "<button class='merchant_trio_inventory_sync_all' style='background:#3d3218;color:#ffe093;border:1px solid #d6a844;border-radius:4px;padding:3px 6px;cursor:pointer;font:9px \"Courier New\",monospace'>SYNC ALL</button>",
        "</span>",
        "<span id='merchant_trio_inventory_close' style='color:#999;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div id='merchant_trio_inventory_content' style='overflow:auto;flex:1;min-height:0;padding:10px'>" +
            merchantTrioInventoryContentHtml() + "</div></div>"
    ].join("");
}

function openMerchantTrioInventoryPanel() {
    if (merchantTrioInventoryPanel) {
        merchantTrioInventoryPanel.remove();
        merchantTrioInventoryPanel = null;
        if (merchantTrioInventoryPanelInterval) clearInterval(merchantTrioInventoryPanelInterval);
        merchantTrioInventoryPanelInterval = null;
        return;
    }
    parent.$("#merchant_trio_inventory_float").remove();
    parent.$("body").append(merchantTrioInventoryPanelHtml());
    merchantTrioInventoryPanel = parent.$("#merchant_trio_inventory_float");
    try { merchantTrioInventoryPanel.draggable({ handle: ".merchant_trio_inventory_head", containment: "window" }); } catch (_) {}
    parent.$("#merchant_trio_inventory_close").on("click", openMerchantTrioInventoryPanel);
    merchantTrioInventoryPanel.on("click.merchantTrioInventory", ".merchant_trio_inventory_sync_all", function () {
        merchantTrioInventoryRequestAll();
        merchantRefreshTrioInventoryPanel();
    });
    merchantTrioInventoryPanel.on("click.merchantTrioInventory", ".merchant_trio_inventory_zoom", function () {
        var direction = parent.$(this).attr("data-dir") === "up" ? 1 : -1;
        merchantTrioSetWindowScale("inventory", merchantTrioWindowScale("inventory") + direction * 0.1);
        merchantRefreshTrioInventoryPanel();
    });
    merchantTrioInventoryPanel.on("click.merchantTrioInventory", ".merchant_trio_inventory_sync", function () {
        merchantTrioInventoryRequest(parent.$(this).attr("data-owner"));
        merchantRefreshTrioInventoryPanel();
    });
    merchantTrioInventoryRequestAll();
}

/**
 * The Trio Inventory button now lives on the Party Frames target card (below HUNT).
 * This only removes a stale top-right button left by an older script version.
 */
function merchantTrioInventoryAddButton() {
    var $ = parent.$;
    if (!$) return;
    $("#merchant_trio_inventory_button, .codebuttonmerchant_trio_inventory").remove();
}

/**
 * The Trio Runtime button now lives on the Party Frames target card (next to Options / Stats).
 * This only removes a stale top-right button left by an older script version.
 */
function merchantTrioRuntimeAddButton() {
    var $ = parent.$;
    if (!$) return;
    $("#merchant_trio_runtime_button, .codebuttonmerchant_trio_runtime").remove();
}

function merchantTrioMonsterMeasuredRates(monsterType) {
    var performance = null;
    try { performance = get(MERCHANT_TRIO_TARGET_PERFORMANCE_KEY); } catch (_) { }
    var sample = performance && performance[monsterType];
    if (!sample || sample.elapsedMs < 2 * 60 * 1000 || !(sample.xp > 0)) return null;
    var seconds = sample.elapsedMs / 1000;
    return {
        xpPerSecond: Math.max(0, sample.xp || 0) / seconds,
        goldPerSecond: Math.max(0, sample.gold || 0) / seconds
    };
}

function merchantTrioMonsterInfoStats(targetData, warriorState) {
    if (!targetData || !targetData.type || typeof G === "undefined" || !G.monsters[targetData.type]) return null;
    var monsterInfo = G.monsters[targetData.type];
    var trainingStats = null;
    try { trainingStats = get(MERCHANT_TRIO_TRAINING_STATS_KEY); } catch (_) { }
    var mStats = (trainingStats && trainingStats[targetData.type]) || { kills: 0, totalMs: 0 };
    var avgKillSec = mStats.kills ? ((mStats.averageMs || mStats.totalMs / mStats.kills) / 1000) : null;
    var displayXp = monsterInfo.xp || 0;
    var xpPerSec = mStats.kills && avgKillSec ? Math.round(displayXp / avgKillSec) : null;
    var measuredRates = merchantTrioMonsterMeasuredRates(targetData.type);
    var killsPerMin = avgKillSec ? (60 / avgKillSec) : null;

    var selectionText, selectionColor;
    var selected = warriorState && warriorState.selectedMonster;
    if (selected && selected === targetData.type) {
        selectionText = (warriorState.monsterMode === "auto") ? "Auto target" : "Locked (manual)";
        selectionColor = "#44BB44";
    } else {
        selectionText = "Not selected";
        selectionColor = "#888";
    }

    return {
        name: monsterInfo.name || targetData.type,
        level: targetData.level || null,
        atk: monsterInfo.attack || 0,
        xp: displayXp,
        kills: mStats.kills,
        avgKillSec: avgKillSec !== null ? avgKillSec.toFixed(1) : "--",
        xpPerSec: xpPerSec !== null ? xpPerSec : "--",
        goldPerSec: measuredRates ? measuredRates.goldPerSecond.toFixed(2) : "--",
        killsPerMin: killsPerMin !== null ? killsPerMin.toFixed(1) : "--",
        goldPerMin: measuredRates ? Math.round(measuredRates.goldPerSecond * 60) : "--",
        selectionText: selectionText,
        selectionColor: selectionColor
    };
}

function merchantTrioMonsterInfoHtml(targetData) {
    var warriorState = merchantTrioDashboardState(MERCHANT_TEAM[0]);
    var info = merchantTrioMonsterInfoStats(targetData, warriorState);
    if (!info) {
        return "<div style='padding:10px 12px;color:#999;font-size:11px'>No target data available yet.</div>";
    }
    var levelText = info.level ? " &middot; Lv " + info.level : "";
    var hpText = targetData.live ? merchantFormatNumber(targetData.hp) + " / " + merchantFormatNumber(targetData.maxHp) :
        (targetData.maxHp ? merchantFormatNumber(targetData.maxHp) + " (base)" : "?");

    var html = "<div style='padding:10px 12px'>";
    html += "<div style='font-size:14px;color:#EF7A4D;font-weight:bold'>" + merchantEscape(info.name) + levelText + "</div>";
    html += "<div style='font-size:11px;color:#999;margin-top:2px'>HP " + hpText +
        " &middot; ATK " + info.atk + " &middot; XP " + merchantFormatNumber(info.xp) + "</div>";
    html += "<div style='display:grid;grid-template-columns:1fr 1fr;gap:3px 12px;font-size:11px;margin-top:8px'>";
    html += "<span style='color:#888'>Kills</span><span style='color:#EEE;text-align:right'>" + info.kills + "</span>";
    html += "<span style='color:#888'>Avg kill</span><span style='color:#EEE;text-align:right'>" + info.avgKillSec + "s</span>";
    html += "<span style='color:#888'>XP/sec</span><span style='color:#EEE;text-align:right'>" + info.xpPerSec + "</span>";
    html += "<span style='color:#888'>Gold/sec</span><span style='color:#EEE;text-align:right'>" + info.goldPerSec + "</span>";
    html += "<span style='color:#888'>Kills/min</span><span style='color:#EEE;text-align:right'>" + info.killsPerMin + "</span>";
    html += "<span style='color:#888'>Gold/min</span><span style='color:#EEE;text-align:right'>" + info.goldPerMin + "</span>";
    html += "</div>";
    html += "<div style='margin-top:8px;font-size:11px'>Selection: <span style='color:" +
        info.selectionColor + "'>" + info.selectionText + "</span></div>";
    html += "</div>";
    return html;
}

var MERCHANT_TRIO_MONSTER_INFO_POSITION_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantTrioUI", "monsterInfoPosition",
    "droid_merchant_trio_monster_info_position_v1_" + MERCHANT_CONFIG.merchant);

function merchantTrioMonsterInfoPosition() {
    var defaults = { left: 300, top: 110 };
    try {
        var position = alStorageRead(MERCHANT_TRIO_MONSTER_INFO_POSITION_KEY, null);
        if (!position || !isFinite(position.left) || !isFinite(position.top)) return defaults;
        return { left: Math.max(0, Math.round(position.left)), top: Math.max(0, Math.round(position.top)) };
    } catch (_) {
        return defaults;
    }
}

function merchantTrioSaveMonsterInfoPosition(panel) {
    if (!panel || !panel.length) return;
    var left = parseInt(panel.css("left"), 10);
    var top = parseInt(panel.css("top"), 10);
    if (!isFinite(left) || !isFinite(top)) return;
    try { alStorageWrite(MERCHANT_TRIO_MONSTER_INFO_POSITION_KEY, { left: left, top: top }); } catch (_) { }
}

function merchantTrioMonsterInfoPanelHtml() {
    var position = merchantTrioMonsterInfoPosition();
    return [
        "<div id='merchant_trio_monster_info_float' style='position:fixed;top:" + position.top + "px;left:" + position.left +
        "px;z-index:" + alUiZIndex("dialog") + ";width:260px;max-width:calc(100vw - 20px);background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;box-shadow:0 0 30px rgba(81,210,225,.25);font-family:\"Courier New\",monospace;color:#d7d9e8'>",
        "<div class='merchant_trio_monster_info_head' style='padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #343752;background:linear-gradient(135deg,#111133,#0d0d1a);user-select:none'>",
        "<span style='color:#8EF1FF;font-size:13px;font-weight:bold'>MONSTER INFO</span>",
        "<span id='merchant_trio_monster_info_close' style='color:#999;font-size:18px;cursor:pointer;padding:0 4px'>&times;</span></div>",
        "<div id='merchant_trio_monster_info_content'></div></div>"
    ].join("");
}

var merchantTrioMonsterInfoPanel = null;

var merchantTrioMonsterInfoInterval = null;

function closeMerchantTrioMonsterInfoPanel() {
    if (merchantTrioMonsterInfoInterval) { clearInterval(merchantTrioMonsterInfoInterval); merchantTrioMonsterInfoInterval = null; }
    merchantTrioSaveMonsterInfoPosition(merchantTrioMonsterInfoPanel);
    if (merchantTrioMonsterInfoPanel) { merchantTrioMonsterInfoPanel.remove(); merchantTrioMonsterInfoPanel = null; }
    parent.$("#merchant_trio_monster_info_float").remove();
}

function openMerchantTrioMonsterInfoPanel() {
    if (merchantTrioMonsterInfoPanel) { closeMerchantTrioMonsterInfoPanel(); return; }
    parent.$("#merchant_trio_monster_info_float").remove();
    parent.$("body").append(merchantTrioMonsterInfoPanelHtml());
    merchantTrioMonsterInfoPanel = parent.$("#merchant_trio_monster_info_float");
    try {
        merchantTrioMonsterInfoPanel.draggable({
            handle: ".merchant_trio_monster_info_head", containment: "window",
            stop: function () { merchantTrioSaveMonsterInfoPosition(merchantTrioMonsterInfoPanel); }
        });
    } catch (_) { }
    parent.$("#merchant_trio_monster_info_close").on("click", closeMerchantTrioMonsterInfoPanel);
    var refreshMerchantTrioMonsterInfo = function () {
        var warriorState = merchantTrioDashboardState(MERCHANT_TEAM[0]);
        var targetData = merchantTrioDashboardTarget(warriorState);
        var content = parent.$("#merchant_trio_monster_info_content");
        if (!content.length) { closeMerchantTrioMonsterInfoPanel(); return; }
        content.html(merchantTrioMonsterInfoHtml(targetData));
    };
    refreshMerchantTrioMonsterInfo();
    merchantTrioMonsterInfoInterval = merchantInterval(refreshMerchantTrioMonsterInfo, 1000);
}
