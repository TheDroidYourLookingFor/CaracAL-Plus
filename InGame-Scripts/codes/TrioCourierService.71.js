function queueCourierEquipment(event) {
    if (!CONFIG.autoEquipCourierUpgrades || !event || event.from !== CONFIG.merchant ||
        !Number.isInteger(event.num) || event.num < 0 || event.num >= character.items.length) return;
    var name = event.item || event.name;
    var definition = G.items[name];
    if (!definition || (!definition.upgrade && !definition.compound)) return;
    courierEquipmentQueue = courierEquipmentQueue.filter(function (entry) { return entry.index !== event.num; });
    courierEquipmentQueue.push({ index: event.num, name: name, receivedAt: now() });
}

function courierItemFitsSlot(item, state, slot) {
    var def = item && G.items[item.name];
    if (!def || !state || item.l || item.b ||
        (def.class && def.class.indexOf(state.ctype) === -1) ||
        (def.level && state.level < def.level)) return false;
    var equipment = state.equipment || {};
    var worn = equipment[slot];
    if (worn && (worn.l || worn.b)) return false;
    if (slot === "mainhand" || slot === "offhand") {
        var cls = G.classes && G.classes[state.ctype];
        if (!cls) return false;
        var type = def.wtype || def.type;
        var twoHanded = cls.doublehand && Object.prototype.hasOwnProperty.call(cls.doublehand, type);
        if (slot === "mainhand") {
            if (!(cls.mainhand && Object.prototype.hasOwnProperty.call(cls.mainhand, type)) && !twoHanded) return false;
            if (twoHanded && equipment.offhand) return false;
        } else {
            if (!cls.offhand || !Object.prototype.hasOwnProperty.call(cls.offhand, type)) return false;
            var main = equipment.mainhand && G.items[equipment.mainhand.name];
            if (main && cls.doublehand && Object.prototype.hasOwnProperty.call(cls.doublehand, main.wtype || main.type)) return false;
        }
    }
    return true;
}

function courierEquipmentSlotsForItem(item) {
    var definition = item && G.items[item.name];
    if (!definition) return [];
    var type = definition.type || definition.wtype;
    if (type === "helmet") return ["helmet"];
    if (type === "chest") return ["chest"];
    if (type === "pants") return ["pants"];
    if (type === "shoes") return ["shoes"];
    if (type === "gloves") return ["gloves"];
    if (type === "weapon") return ["mainhand"];
    if (type === "shield" || type === "source" || type === "quiver" || type === "misc_offhand" || type === "tome") return ["offhand"];
    if (type === "amulet") return ["amulet"];
    if (type === "belt") return ["belt"];
    if (type === "ring") return ["ring1", "ring2"];
    if (type === "earring") return ["earring1", "earring2"];
    if (type === "cape") return ["cape"];
    if (type === "orb") return ["orb"];
    return [];
}

/** The slot where the same item is worn at a lower level, the lowest first, or null. */
function courierSameItemSlot(item, equipment, slots) {
    var best = null, lowest = Infinity;
    slots.forEach(function (slot) {
        var worn = character.slots[slot];
        if (!worn || worn.name !== item.name || itemLevel(worn) >= itemLevel(item) || itemLevel(worn) >= lowest ||
            (worn.stat_type && worn.stat_type !== item.stat_type) || (worn.p && worn.p !== item.p) ||
            !courierItemFitsSlot(item, equipment, slot)) return;
        best = slot;
        lowest = itemLevel(worn);
    });
    return best;
}

var courierBagCheckedAt = 0;

/**
 * Finds a better copy of something worn that lies in the bag, because its delivery was missed (a restart, or the item moved).
 * Weapons and offhands are left to the loadouts.
 */
function courierQueueForgottenUpgrade() {
    if (courierEquipmentQueue.length || now() - courierBagCheckedAt < 5000) return;
    courierBagCheckedAt = now();
    var equipment = { ctype: character.ctype, level: character.level, equipment: character.slots };
    var found = -1;
    character.items.forEach(function (item, index) {
        if (!item || item.l || item.b || (found >= 0 && itemLevel(item) <= itemLevel(character.items[found]))) return;
        var slots = courierEquipmentSlotsForItem(item).filter(function (slot) { return slot !== "mainhand" && slot !== "offhand"; });
        if (slots.length && courierSameItemSlot(item, equipment, slots)) found = index;
    });
    if (found >= 0) courierEquipmentQueue.push({ index: found, name: character.items[found].name, receivedAt: now() - 250 });
}

function courierEquipmentScore(item) {
    if (!item) return -Infinity;
    var value = computedItemValue(item);
    if (Number.isFinite(value) && value > 0) return value;
    var definition = G.items[item.name];
    return (definition && Number(definition.g)) || 0;
}

function courierUpgradeSlot(item) {
    if (!item || item.l || item.b) return null;
    var definition = G.items[item.name];
    if (!definition || (!definition.upgrade && !definition.compound) ||
        (definition.class && definition.class.indexOf(character.ctype) === -1) ||
        (definition.level && character.level < definition.level)) return null;
    var equipment = { ctype: character.ctype, level: character.level, equipment: character.slots };
    var slots = courierEquipmentSlotsForItem(item);
    if (typeof travelBroomSupported === "function" && travelBroomSupported() && travelBroomHeld()) {
        slots = slots.filter(function (slot) { return slot !== "mainhand"; });
    }
    var preferredGear = gearGuidePreferences();
    if (slots[0] === "mainhand" || slots[0] === "offhand") {
        var hand = preferredGear[slots[0]];
        if (hand && !hand.tiers.length) return null;
    }
    var best = courierSameItemSlot(item, equipment, slots);
    var bestCurrentScore = Infinity;
    var candidateScore = courierEquipmentScore(item);
    if (best) return best;
    for (var i = 0; i < slots.length; i++) {
        var slot = slots[i];
        var guide = preferredGear[slot];
        if (guide && !guide.tiers.some(function (piece) { return piece[0] === item.name; })) continue;
        if (!courierItemFitsSlot(item, equipment, slot)) continue;
        var current = character.slots[slot];
        if (!current) return slot;
        if (current.l || current.b || (current.p && current.p !== item.p) ||
            (current.stat_type && current.stat_type !== item.stat_type)) continue;
        var sameItemUpgrade = current.name === item.name && current.stat_type === item.stat_type &&
            current.p === item.p && itemLevel(item) > itemLevel(current);
        var currentScore = courierEquipmentScore(current);
        var better = guide ? gearGuideBeats(guide, item, current, candidateScore > currentScore) : candidateScore > currentScore;
        if ((sameItemUpgrade || better) && currentScore < bestCurrentScore) {
            best = slot;
            bestCurrentScore = currentScore;
        }
    }
    return best;
}

/** Puts on what the Merchant brought. It does not wait for a quiet moment, because at a busy spawn there is none. */
function handleCourierEquipment() {

    if (safeCraftPreviewActive) return false;
    if (safeCraftState.pending && !safeCraftState.pending.unresolved) return false;
    if (courierEquipmentActive) return true;
    if (!CONFIG.autoEquipCourierUpgrades) { courierEquipmentQueue = []; return false; }
    if (!character.rip && setupComplete) courierQueueForgottenUpgrade();
    if (!courierEquipmentQueue.length) return false;
    if (character.rip || !setupComplete || maintenanceActive || courierTransferActive ||
        characterHasQueuedAction() || characterHasChannelledAction() || is_transporting(character)) return false;
    while (courierEquipmentQueue.length) {
        var entry = courierEquipmentQueue[0];
        if (now() - entry.receivedAt < 250) return false;
        var item = character.items[entry.index];

        if ((!item || item.name !== entry.name) && now() - entry.receivedAt < 2000) return false;
        if (item && item.name === entry.name && typeof travelBroomSupported === "function" && travelBroomSupported() && travelBroomHeld() &&
            courierEquipmentSlotsForItem(item).indexOf("mainhand") !== -1) {
            entry.receivedAt = now() - 250;
            if (courierEquipmentQueue.length > 1) courierEquipmentQueue.push(courierEquipmentQueue.shift());
            return false;
        }
        courierEquipmentQueue.shift();
        if (now() - entry.receivedAt >= 120000 || !item || item.name !== entry.name) continue;
        var slot = courierUpgradeSlot(item);
        if (!slot) continue;
        courierEquipmentActive = true;
        Promise.resolve().then(function () { return equip(entry.index, slot); }).then(function (result) {
            if (result && result.failed) throw result;
            sessionCourierEquips++;
            game_log("Equipped merchant upgrade: " + item.name + " +" + itemLevel(item) + " (" + slot + ").", "green");
        }).catch(function (error) {
            game_log("Merchant gear kept in inventory: " + (error && (error.reason || error.message) || "equip failed"), "orange");
        }).then(function () {
            courierEquipmentActive = false;

            invalidateTrioStateCache();
            publishOwnState(ownState());
        });
        return true;
    }
    return false;
}

function trioMerchantInventorySnapshot() {
    return (character.items || []).map(function (item) {
        if (!item) return null;
        try {
            return JSON.parse(JSON.stringify(item));
        } catch (_) {
            return {
                name: item.name,
                level: item.level || 0,
                q: item.q || 1,
                p: item.p,
                stat_type: item.stat_type,
                l: item.l,
                b: item.b,
                s: item.s,
                v: item.v,
                m: item.m
            };
        }
    });
}

function trioMerchantEquipmentSnapshot() {
    var equipped = character.slots || {};
    var slots = {};
    var equipmentSlotNames = [
        "earring1", "helmet", "earring2", "amulet",
        "mainhand", "chest", "offhand", "cape",
        "ring1", "pants", "ring2", "orb",
        "belt", "shoes", "gloves", "elixir"
    ];
    equipmentSlotNames.forEach(function (slot) {
        var item = equipped[slot];
        if (!item) {
            slots[slot] = null;
            return;
        }
        try {
            slots[slot] = JSON.parse(JSON.stringify(item));
        } catch (_) {
            slots[slot] = {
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
    });
    return slots;
}

var trioEquipmentSnapshotSignature = null;

function trioEquipmentStorage() {
    return alStorageArea();
}

function trioEquipmentStorageKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "equipment", "droid_merchant_trio_equipment_v2_" + encodeURIComponent(String(name)));
}

function trioPersistLocalEquipmentSnapshot(force) {
    var slots = trioMerchantEquipmentSnapshot();
    var signature;
    try { signature = JSON.stringify(slots); } catch (_) { signature = null; }
    if (!force && signature && signature === trioEquipmentSnapshotSignature) return;
    var storage = trioEquipmentStorage();
    if (!storage) return;
    try {
        alStorageWrite(trioEquipmentStorageKey(character.name), {
            name: character.name,
            slots: slots,
            updatedAt: now()
        });
        trioEquipmentSnapshotSignature = signature;
    } catch (_) { }
}

var COURIER_GOLD_TRANSFER_KEY = alStorageKey(character.name, "CourierClient", "goldTransfer", "droid_courier_gold_transfer_v1_" + character.name);

var courierGoldTransferActive = false;

var courierGoldTransfer = get(COURIER_GOLD_TRANSFER_KEY) || null;

function pendingCraftItemNames() {
    var pending = safeCraftState.pending;
    if (!pending) return [];

    if (!Array.isArray(pending.slots) || !pending.slots.length) return null;
    var names = [];
    try {
        pending.slots.forEach(function (slot) {
            var item = JSON.parse(slot.identity);
            if (!item || !item.name) throw new Error("Missing craft item identity");
            if (names.indexOf(item.name) === -1) names.push(item.name);
        });
    } catch (_) { return null; }
    return names;
}

function isPendingCraftItem(item) {
    if (!item || !safeCraftState.pending) return false;
    var names = pendingCraftItemNames();

    return !!names && names.indexOf(item.name) !== -1;
}

var TRIO_NEVER_COURIER_ITEMS = { tracker: true };

function isNeverCourierItem(item) {
    if (!item || !item.name) return false;
    if (TRIO_NEVER_COURIER_ITEMS[item.name]) return true;
    if (typeof rogueIsRareItemName === "function" && rogueIsRareItemName(item.name)) return true;
    var definition = G.items && G.items[item.name];
    return !!(definition && definition.type === "tracker");
}

/**
 * The fallback elixir (the Elixir of Vitality; Hot Chocolate replaced it as the main one) is what the Merchant hands out when it has no Hot Chocolate. It is kept and drunk
 * when there is no Hot Chocolate. Once the character holds vitalityElixirRestockAt Hot Chocolate again the fallback is surplus: the Merchant collects it on the next
 * courier visit (disposition "bank") so it does not take up inventory space. A locked / bound one is left alone (isKeepItem).
 */
function isFallbackVitalityElixir(item) {
    var fallback = configuredVitalityFallbackElixirName();
    return !!item && !!fallback && item.name === fallback;
}

function isLegacyVitalityElixir(item) {
    if (!isFallbackVitalityElixir(item)) return false;
    return quantity(configuredVitalityElixirName()) >= Math.max(1, Math.floor(CONFIG.vitalityElixirRestockAt || 0));
}

function isKeepItem(item) {
    if (!item) return false;
    if (isNeverCourierItem(item)) return true;

    if (isPendingCraftItem(item) || safeCraftPreviewActive) return true;
    if (courierEquipmentQueue.some(function (entry) {
        return now() - entry.receivedAt < 120000 && character.items[entry.index] === item && entry.name === item.name;
    })) return true;
    if (item.l || item.b || trioKeepsSpare(item)) return true;
    if (G.items[item.name] && G.items[item.name].type === "booster" && (item.expires || trioBoostersWanted().length)) return true;

    if (isFallbackVitalityElixir(item)) return !isLegacyVitalityElixir(item);
    if (item.name === "xptome") return CONFIG.useTomes;
    if (typeof trioKeepsGoldPiece === "function" && trioKeepsGoldPiece(item)) return true;
    if (typeof trioChosenElixir === "function" && item.name === trioChosenElixir()) return true;
    return /^(hpot|mpot)/.test(item.name || "") && !trioSurplusPotion(item) ||
        item.name === configuredVitalityElixirName();
}

function courierItemDisposition(item) {
    if (!item || isKeepItem(item)) return null;
    var definition = G.items[item.name];
    if (!definition) return null;
    if (CONFIG.autoEquipCourierUpgrades && itemLevel(item) > 0 && (definition.compound || definition.upgrade)) {
        var slots = courierEquipmentSlotsForItem(item);
        if (slots.length && slots[0] !== "mainhand" && slots[0] !== "offhand" &&
            courierSameItemSlot(item, { ctype: character.ctype, level: character.level, equipment: character.slots }, slots)) return null;
    }

    if (isLegacyVitalityElixir(item) || trioSurplusPotion(item)) return "bank";

    if (definition.type === "material" || definition.type === "quest" ||
        definition.type === "token" || definition.quest || definition.e) return "bank";

    if (definition.compound) return "compound";

    if (definition.upgrade) return "upgrade";

    var value = computedItemValue(item);
    if (CONFIG.sellJunkDuringMaintenance && !definition.a && !(typeof alRareItem === "function" && alRareItem(item)) &&
        definition.type !== "dungeon_key" && definition.type !== "currency" &&
        value > 0 && value >= CONFIG.junkSellMinValue && value <= 5000) {
        return "sell";
    }
    return "bank";
}

function courierTransferManifest() {
    var result = [];
    if ((!CONFIG.courierEnabled && !inventoryNearlyFull()) || !character.items) return result;
    character.items.forEach(function (item) {
        var disposition = courierItemDisposition(item);
        if (!disposition) return;
        result.push({
            name: item.name,
            level: itemLevel(item),
            quantity: item.q || 1,
            disposition: disposition
        });
    });
    return result;
}

function freshCourierState(maxAgeMs) {
    var state = get(COURIER_STATE_KEY);
    if (!state || state.merchant !== CONFIG.merchant || !state.updatedAt ||
        now() - state.updatedAt > (maxAgeMs || CONFIG.courierStateMaxAgeMs)) return null;
    return state;
}

function courierGoldReserve(courier) {
    var reserve = Number(courier && courier.goldReserve);
    return Number.isFinite(reserve) ? Math.max(0, Math.floor(reserve)) : 250000;
}

function collectCourierGold(courier) {
    var tripId = courier && courier.tripId;
    if (!tripId) return false;
    if (courierGoldTransferActive) return true;
    if (courierGoldTransfer && courierGoldTransfer.tripId === tripId &&
        ["pending", "paid"].indexOf(courierGoldTransfer.status) !== -1) return false;
    if (courierGoldTransfer && courierGoldTransfer.tripId === tripId &&
        courierGoldTransfer.status === "failed" && now() < (courierGoldTransfer.retryAt || 0)) return false;

    var amount = Math.max(0, Math.floor(character.gold) - courierGoldReserve(courier));
    if (!amount) return false;

    courierGoldTransfer = { tripId: tripId, amount: amount, status: "pending", startedAt: now() };
    set(COURIER_GOLD_TRANSFER_KEY, courierGoldTransfer);
    courierGoldTransferActive = true;
    send_gold(CONFIG.merchant, amount)
        .then(function (result) {
            if (result && (result.failed || result.success === false)) throw result;
            courierGoldTransfer.status = "paid";
            courierGoldTransfer.paidAt = now();
            set(COURIER_GOLD_TRANSFER_KEY, courierGoldTransfer);
            game_log("Transferred " + amount.toLocaleString() + " excess gold to " + CONFIG.merchant + ".", "green");
        })
        .catch(function (error) {
            courierGoldTransfer.status = "failed";
            courierGoldTransfer.retryAt = now() + CONFIG.courierRetryMs;
            set(COURIER_GOLD_TRANSFER_KEY, courierGoldTransfer);
            game_log("Excess gold transfer failed: " +
                (error.reason || error.message || "send failed"), "orange");
        })
        .then(function () {
            courierGoldTransferActive = false;
            invalidateTrioStateCache();
            publishOwnState();
        });
    return true;
}

function nextCourierTransferSlot(excludedItems) {
    for (var i = character.items.length - 1; i >= 0; i--) {
        var item = character.items[i];
        if (item && Array.isArray(excludedItems) && excludedItems.indexOf(item.name) !== -1) continue;
        if (courierItemDisposition(character.items[i])) return i;
    }
    return -1;
}

function handleCourierService() {

    if (safeCraftPreviewActive || safeCraftAwaitingAck ||
        (character.q && (character.q.upgrade || character.q.compound))) return false;

    if (!CONFIG.courierEnabled && !inventoryNearlyFull()) return false;
    var courier = freshCourierState();
    if (!courier || ["rendezvous", "delivering", "servicing"].indexOf(courier.phase) === -1 ||
        courier.currentMember !== character.name || !courier.tripId ||
        courier.serverRegion !== server.region || courier.serverId !== server.id) return false;

    var merchant = trioVisiblePlayer(CONFIG.merchant);
    var courierServiceRange = Math.min(400, Math.max(50, Number(CONFIG.courierServiceRange) || 350));
    if (!merchant || distance(character, merchant) > courierServiceRange) {

        return false;
    }
    if (merchant.rip || merchant.map !== character.map || merchant.in !== character.in) return false;
    if (courierServiceTripId !== courier.tripId) {
        courierServiceTripId = courier.tripId;
        courierServiceStartedAt = now();
        courierRetryAt = 0;
    }

    if (courier.phase !== "servicing" || courierTransferActive || now() < courierRetryAt) return false;
    if (collectCourierGold(courier)) return false;

    var slot = courier.pickupAllowed === false ? -1 : nextCourierTransferSlot(courier.pickupExcludedItems);
    if (slot === -1) return false;

    if (typeof courier.freeSlots !== "number" || courier.freeSlots <= 0) return false;

    var item = character.items[slot];

    if (!item) {
        game_log("Courier transfer aborted: slot " + slot + " is now empty.", "orange");
        trioActivity("courier", "Courier transfer aborted: slot " + slot + " is now empty.", "warning");
        return false;
    }
    var expectedDisposition = courierItemDisposition(item);
    if (!expectedDisposition) {
        game_log("Courier transfer aborted: slot " + slot + " (" + (item.name || "unknown") + ") is no longer a courier item.", "orange");
        trioActivity("courier", "Courier transfer aborted: slot " + slot + " (" + (item.name || "unknown") + ") is no longer a courier item.", "warning");
        return false;
    }
    var amount = item.q ? item.q : 1;
    courierTransferActive = true;
    send_item(CONFIG.merchant, slot, amount)
        .then(function (result) {
            if (result && (result.failed || result.success === false)) throw result;
            invalidateTrioStateCache();
        })
        .catch(function (error) {
            courierRetryAt = now() + CONFIG.courierRetryMs;
            game_log("Courier pickup failed: " +
                (error.reason || error.message || "send failed"), "orange");
        })
        .then(function () {
            courierTransferActive = false;
            invalidateTrioStateCache();
            publishOwnState();
        });
    return false;
}

async function sellJunkItems() {
    if (!CONFIG.sellJunkDuringMaintenance) return 0;
    var junkSlots = [];
    character.items.forEach(function (item, index) {
        if (courierItemDisposition(item) !== "sell") return;
        junkSlots.push(index);
    });
    if (!junkSlots.length) return 0;

    await trioServiceTravel("town");
    var sold = 0;

    for (var i = junkSlots.length - 1; i >= 0; i--) {
        var slot = junkSlots[i];
        if (courierItemDisposition(character.items[slot]) !== "sell") continue;
        try {
            await sell(slot);
            sold++;
        } catch (e) {
            game_log("Could not sell slot " + slot + ": " +
                (e.reason || e.message || "failed"), "orange");
        }
    }
    if (sold) game_log("Sold " + sold + " junk item(s).", "green");
    return sold;
}
