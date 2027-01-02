/**
 * Pure formatting is used by engine activity/watchdog messages as well as the
 * optional windows, so keep it in the Lite core instead of the UI helper.
 */
function merchantFormatDuration(milliseconds) {
    var value = Math.max(0, Math.round(Number(milliseconds) || 0));
    var seconds = Math.floor(value / 1000);
    var minutes = Math.floor(seconds / 60);
    var hours = Math.floor(minutes / 60);
    seconds %= 60;
    minutes %= 60;
    if (hours) return hours + "h " + minutes + "m";
    if (minutes) return minutes + "m " + seconds + "s";
    return seconds + "s";
}

var MERCHANT_TRIO_INVENTORY_RESPONSE_LEGACY_PREFIX = "droid_merchant_trio_inventory_v1_";
var MERCHANT_TRIO_INVENTORY_REQUEST_TYPE = "merchant_trio_inventory_request_v1";
var MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE = "merchant_trio_inventory_response_v1";
var merchantTrioInventoryPending = {};

function merchantTrioInventoryResponseKey(name) {
    return alStorageKey(name, "MerchantTrioUI", "inventoryResponse", MERCHANT_TRIO_INVENTORY_RESPONSE_LEGACY_PREFIX + name);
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
var merchantTrioEquipmentSnapshotInterval = null;
var merchantTrioEquipmentSnapshotLifecycle = null;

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
    merchantTrioPersistLocalEquipmentSnapshot();
    var lifecycle = typeof alLifecycleState === "function" ? alLifecycleState() : null;
    if (merchantTrioEquipmentSnapshotInterval && lifecycle &&
        merchantTrioEquipmentSnapshotLifecycle !== lifecycle) {
        merchantTrioEquipmentSnapshotInterval = null;
    }
    if (!merchantTrioEquipmentSnapshotInterval && typeof merchantInterval === "function") {
        merchantTrioEquipmentSnapshotInterval = merchantInterval(merchantTrioPersistLocalEquipmentSnapshot, 30000);
        merchantTrioEquipmentSnapshotLifecycle = lifecycle;
    }
}

var mrt = {
    phase: "Starting",
    action: "Starting",
    actionStartedAt: now(),
    currentStep: "Initializing merchant automation",
    stepStartedAt: now(),
    busy: false,
    cancelRequested: false,
    escapePromise: null,
    nextEscapeAt: 0,
    lastReturnCheck: 0,
    forceBank: false,
    forcePonty: false,
    pendingDeliveries: [],
    pendingDelivery: null,
    lastBankCheck: 0,
    lastProductionCheck: 0,
    rejectedCrafts: {},
    lastMarketRefresh: 0,
    marketRetryAt: 0,
    marketFailureCount: 0,
    lastMerritStandCheck: 0,
    merritStandRetryAt: 0,
    merritStandFailureCount: 0,
    merritRewardStandOpenedAt: 0,
    merritRewardNextAt: 0,
    lastPontyCheck: 0,
    lastGatherAttempt: 0,
    lastToolCheck: 0,
    lastStartupPotionAttempt: 0,
    lastSalvageCheck: 0,
    lastBoosterCheck: 0,
    lastBoosterTrip: 0,
    lastSeasonalCheck: 0,
    lastMarketParcelActionAt: 0,
    lastHolidayExchangeAt: 0,
    lastAnniversaryActionAt: 0,
    lastAnniversaryVisitAt: 0,
    lastRareGiftActionAt: 0,
    anniversaryStatus: null,
    lastDonation: 0,
    lastError: "",
    lastErrorAt: 0,
    lastRespawnAt: 0,
    gatheringActive: false,
    nextGatherAt: { fishing: 0, mining: 0 },
    gatherFailures: { fishing: 0, mining: 0 },
    courierTripId: null,
    courierTownCastTripId: null,
    courierTownCastUsedThisTrip: false,
    courierTownCastMap: null,
    courierCurrentMember: null,
    courierPhase: "idle",
    mluckPatrolActive: false,
    courierReceipt: null,
    courierPendingPickups: {},
    nextCourierAt: 0,
    lastServerJoinAt: 0,
    sessionStartedAt: now(),
    sessionStartGold: character.gold,
    sessionGoldBanked: 0,
    sessionCourierTrips: 0,
    sessionDeliveries: 0,
    courierServiceCount: 0,
    sessionMluckTrio: 0,
    sessionMluckOther: 0,
    sessionPickupStacks: 0,
    sessionJunkStacksSold: 0,
    lastCourierService: "None",
    courierReturnQueue: [],
    forceCourier: false,
    forceMluckPatrol: false,
    lastRescueNoticeAt: 0
};

var merchantTravelMluckSeen = {};

var merchantMluckCastBusy = false;

var merchantTownCastBusy = false;

var merchantPotionCastBusy = false;

var merchantUnsupportedWarnings = {};

var merchantMovementRetries = {};

var merchantStandDestinationCache = null;

var merchantStandDestinationCacheAt = 0;

var merchantServerSwitchCommandId = null;

var merchantServerSwitchAckAt = 0;

var merchantServerSwitchClosePromise = null;

var unsupportedMerchantApiWarningAt = {};

var savedReturnQueue = get(MERCHANT_RETURN_QUEUE_KEY);

var MERCHANT_ACTIVITY_LIMIT = 500;

var merchantActivitySequence = 0;

var MERCHANT_ACTIVITY_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantActivityLog", "entries");

function loadMerchantActivityEntries() {
    var saved = alStorageRead(MERCHANT_ACTIVITY_KEY, null);
    var source = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.entries) ? saved.entries : []);
    var entries = [];
    source.forEach(function (entry) {
        if (!entry || typeof entry !== "object") return;
        var id = Number(entry.id);
        if (!isFinite(id) || id < 1) id = ++merchantActivitySequence;
        merchantActivitySequence = Math.max(merchantActivitySequence, id);
        entries.push({
            id: id,
            at: Number(entry.at) || now(),
            category: String(entry.category || "system"),
            message: String(entry.message || ""),
            level: String(entry.level || "info")
        });
    });
    if (entries.length > MERCHANT_ACTIVITY_LIMIT) entries.splice(0, entries.length - MERCHANT_ACTIVITY_LIMIT);
    return entries;
}

/** Under CaracAL+ only the new line goes out; the server keeps the log. */
function persistMerchantActivityEntries() {
    if (alNativeRecords()) {
        var line = merchantActivityEntries[merchantActivityEntries.length - 1];
        return parent.caracalNative.log("merchant", line.at, line.category, line.message, line.level);
    }
    alStorageWrite(MERCHANT_ACTIVITY_KEY, { version: 1, entries: merchantActivityEntries });
}

var merchantActivityEntries = loadMerchantActivityEntries();

var _merchantCache = {};

function cachedResult(key, ttlMs, computeFn) {
    var entry = _merchantCache[key];
    var t = Date.now();
    if (entry && t < entry.expiresAt) return entry.value;
    var value = computeFn();
    _merchantCache[key] = { value: value, expiresAt: t + ttlMs };
    return value;
}

function invalidateCache(key) {
    if (key) { delete _merchantCache[key]; }
    else { _merchantCache = {}; }
}

function invalidateInventoryCaches() {
    invalidateCache("freeSlots");
    invalidateCache("overflowCandidates");
    invalidateCache("protectedSlots");
    invalidateCache("inventoryIndex");
    invalidateCache("hasProductionWork");
    invalidateCache("waitingMaterialBusy");
    invalidateCache("bankCraftSets");
    _inventoryStampCache = null;
    _inventoryStampCacheAt = 0;
    _dashboardDirty = true;
}

var _dashboardDirty = true;

var _invGenHash = 0;

var _invGenCount = -1;

function checkInventoryGeneration() {
    var hash = 0;
    var count = 0;
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!it) continue;
        count++;
        var name = String(it.name || "");
        for (var c = 0; c < name.length; c++) {
            hash = ((hash * 31) + name.charCodeAt(c)) | 0;
        }
        hash = ((hash * 31) + (i + 1) * 997 + (it.level || 0) * 7 +
            (it.q || 1) + (it.l ? 101 : 0) + (it.b ? 211 : 0) +
            String(it.p || "").length * 17 + String(it.rid || it.id || "").length * 19) | 0;
    }
    if (hash !== _invGenHash || count !== _invGenCount) {
        _invGenHash = hash;
        _invGenCount = count;
        invalidateInventoryCaches();
    }
}

function errMsg(e) { return (e && (e.reason || e.message || e.response)) || String(e); }

function merchantOperationRealm() {
    return typeof server === "undefined" || !server ? null : String(server.region || "") + ":" + String(server.id || "");
}

function merchantOperationOwner() {
    return { runtime: mrt, lifecycle: typeof alLifecycleState === "function" ? alLifecycleState() : null,
        tripId: mrt.courierTripId || null, realm: merchantOperationRealm() };
}

function merchantOperationOwned(owner) {
    return owner && owner.runtime === mrt && !(owner.lifecycle && owner.lifecycle.stopped) &&
        !(typeof alIsStopped === "function" && alIsStopped()) &&
        !(owner.lifecycle && typeof alLifecycleState === "function" && alLifecycleState() !== owner.lifecycle) &&
        (mrt.courierTripId || null) === owner.tripId && merchantOperationRealm() === owner.realm;
}

function merchantOperationAssertOwned(owner) {
    if (!merchantOperationOwned(owner)) {
        var error = new Error("Merchant operation ownership ended");
        error.merchantInterrupted = true;
        error.alStopped = true;
        throw error;
    }
}

function merchantOperationCheckpoint(owner) {
    merchantOperationAssertOwned(owner);
    merchantCheckpoint();
}

function merchantRequireSuccess(result, label) {

    if (result && (result.failed || result.success === false || result.ok === false)) {
        var error = new Error(label + " failed: " + errMsg(result));
        error.response = result;
        throw error;
    }
    return result;
}

/** Waits for an operation of the game and checks that he may go on. That the Trio leaves does not count right after a success: the caller first notes what was done. */
async function merchantOperationAwait(operation, owner) {
    var result;
    try { result = await operation; }
    catch (error) {
        if (owner) merchantOperationCheckpoint(owner);
        throw error;
    }
    if (owner) {
        var leaving = mrt.leavesWithTrio;
        mrt.leavesWithTrio = false;
        try { merchantOperationCheckpoint(owner); } finally { mrt.leavesWithTrio = leaving; }
    }
    return result;
}

async function merchantAwait(label, operation, owner) {
    return merchantRequireSuccess(await merchantOperationAwait(operation, owner), label);
}

function warnUnsupportedMerchantApi(key, message) {
    var timestamp = now();
    if (timestamp - (unsupportedMerchantApiWarningAt[key] || 0) < 60000) return;
    unsupportedMerchantApiWarningAt[key] = timestamp;
    merchantActivity("system", message, "warning");
}

function merchantActionCategory(label) {
    var value = String(label || "").toLowerCase();
    if (/courier|trio server/.test(value)) return "courier";
    if (/gather|fish|mining/.test(value)) return "gathering";
    if (/craft|production|upgrade|compound|exchange/.test(value)) return "production";
    if (/market|stand|listing|wishlist|trade/.test(value)) return "market";
    if (/bank/.test(value)) return "banking";
    if (/deliver|supply/.test(value)) return "supplies";
    if (/escap|danger|respawn|survival/.test(value)) return "safety";
    if (/donat/.test(value)) return "donation";
    return "system";
}

function merchantActivity(category, message, level) {
    category = category || "system";
    _dashboardDirty = true;
    merchantActivityEntries.push({
        id: ++merchantActivitySequence,
        at: now(),
        category: category,
        message: String(message || ""),
        level: level || "info"
    });
    if (merchantActivityEntries.length > MERCHANT_ACTIVITY_LIMIT) {
        merchantActivityEntries.splice(0, merchantActivityEntries.length - MERCHANT_ACTIVITY_LIMIT);
    }
    persistMerchantActivityEntries();
    try {
        if (typeof refreshMerchantLogList === "function") refreshMerchantLogList();
    } catch (_) {

    }
}

function logError(label, e, category) {
    var msg = label + ": " + errMsg(e);
    var t = now();
    if (msg !== mrt.lastError || t - mrt.lastErrorAt > 15000) {
        game_log(msg, "orange");
        merchantActivity(category || merchantActionCategory(label), msg, "error");
        mrt.lastError = msg;
        mrt.lastErrorAt = t;
    }
}

function merchantWarnUnsupported(key, message) {
    var t = now();
    if (!merchantUnsupportedWarnings[key] || t - merchantUnsupportedWarnings[key] > 300000) {
        merchantUnsupportedWarnings[key] = t;
        merchantActivity("system", message, "warning");
        game_log(message, "orange");
    }
}

function isTrusted(name) {
    return name === MERCHANT_CONFIG.merchant ||
        MERCHANT_TEAM.indexOf(name) !== -1;
}

function hasQueue() {
    if (!character.q) return false;
    return Boolean(character.q.upgrade || character.q.compound ||
        character.q.exchange || character.q.transport || character.q.town);
}

function skillOk(name, target) {
    var sk = G.skills[name];
    if (!sk || character.rip || character.level < (sk.level || 0)) return false;
    if (sk.class && sk.class.indexOf(character.ctype) === -1) return false;
    if (sk.wtype) {
        var weapon = character.slots && character.slots.mainhand;
        var weaponDef = weapon && G.items[weapon.name];
        var weaponType = weaponDef && weaponDef.wtype;
        var allowedTypes = Array.isArray(sk.wtype) ? sk.wtype : [sk.wtype];
        if (allowedTypes.indexOf(weaponType) === -1) return false;
    }

    var mpCost = Math.max(0, (sk.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
    if (mpCost && character.mp < mpCost) return false;
    if (is_on_cooldown(name)) return false;

    if (target && typeof is_in_range === "function") return is_in_range(target, name);
    if (target && sk.range && distance(character, target) > sk.range) return false;
    return true;
}

function setMerchantStep(description) {
    if (mrt.currentStep === description) return;
    mrt.currentStep = description;
    mrt.stepStartedAt = now();
    _dashboardDirty = true;
}

function merchantCheckpoint() {
    if (mrt.cancelRequested && !character.rip && !mrt.escapePromise &&
        !(typeof alIsStopped === "function" && alIsStopped())) {
        mrt.cancelRequested = false;
    }
    if (!character.rip && !mrt.cancelRequested && !mrt.escapePromise && !mrt.leavesWithTrio &&
        !(typeof alIsStopped === "function" && alIsStopped())) return;
    var error = new Error(mrt.leavesWithTrio ? "Merchant job broken off to follow the Trio" : "Merchant job interrupted for survival");
    error.merchantInterrupted = true;
    throw error;
}

var _inventoryIndex = null;

var _inventoryIndexAt = 0;

function rebuildInventoryIndex() {
    var t = Date.now();
    if (_inventoryIndex && t - _inventoryIndexAt < 250) return _inventoryIndex;
    var index = {};
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!item) continue;
        if (!index[item.name]) index[item.name] = [];
        index[item.name].push(i);
    }
    _inventoryIndex = index;
    _inventoryIndexAt = t;
    return index;
}

var _protectedSlotsSet = null;

var _protectedSlotsSetAt = 0;

function rebuildProtectedSlotsSet() {
    var t = Date.now();
    if (_protectedSlotsSet && t - _protectedSlotsSetAt < 500) return _protectedSlotsSet;
    var s = new Set();
    for (var i = 0; i < character.items.length; i++) {
        if (isProtectedMerchantItem(character.items[i])) s.add(i);
    }
    _protectedSlotsSet = s;
    _protectedSlotsSetAt = t;
    return s;
}

/** The slots of the bag. The game's list of items ends at the last one, so it is shorter than the bag when he carries little. */
function merchantBagSize() {
    return Math.max(character.isize || 42, character.items.length);
}

function freeSlots() {
    return cachedResult("freeSlots", 250, function () {
        if (typeof character.esize === "number") return character.esize;
        var n = 0;
        for (var i = 0; i < character.items.length; i++) {
            if (!character.items[i]) n++;
        }
        return n;
    });
}

function itemQty(item) { return item && item.q ? item.q : (item ? 1 : 0); }

function merchantSupplyReserve(itemName) {
    var hp = typeof merchantHealthPotion === "function" ? merchantHealthPotion() : "hpot0";
    var mp = typeof merchantManaPotion === "function" ? merchantManaPotion() : "mpot0";
    if (itemName === hp) return Math.max(0, Math.floor(MERCHANT_CONFIG.courier.personalHpStock || 0));
    if (itemName === mp) return Math.max(0, Math.floor(MERCHANT_CONFIG.courier.personalMpStock || 0));
    return 0;
}

function merchantTotalItemQuantity(itemName) {
    var total = 0;
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (item && item.name === itemName && !item.l && !item.b) total += itemQty(item);
    }
    return total;
}

function merchantSupplyStacks(itemName) {
    var slots = [];
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!item || item.name !== itemName || item.l || item.b || item.expires) continue;
        slots.push(i);
    }
    slots.sort(function (a, b) { return itemQty(character.items[b]) - itemQty(character.items[a]); });
    return slots;
}

function findItem(name, level, unlockedOnly) {
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!it || it.name !== name) continue;
        if (level !== undefined && itemLevel(it) !== level) continue;
        if (unlockedOnly && (it.l || it.b)) continue;
        return i;
    }
    return -1;
}

function findItems(name, level) {
    var found = [];
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!it || it.name !== name || (isProtectedMerchantItem(it) && !merchantUpgradePolicyActive(it))) continue;
        if (level !== undefined && itemLevel(it) !== level) continue;
        found.push(i);
    }
    return found;
}

function courierItemSignature(item) {
    return item ? JSON.stringify([item.name, itemLevel(item), item.stat_type || null, item.p || null]) : null;
}

var returnQueueSaved = null;

/** Saves the queue when something in it has changed. */
function persistReturnQueue() {
    var text = JSON.stringify(mrt.courierReturnQueue);
    if (text === returnQueueSaved) return;
    returnQueueSaved = text;
    set(MERCHANT_RETURN_QUEUE_KEY, mrt.courierReturnQueue);
}

/** Where the piece of an order lies: at its noted place, else an equal unlocked piece that no other order has noted. -1 when there is none. */
function resolveReturnItem(entry, used) {
    function matches(index) {
        var item = character.items[index];
        return item && !item.l && !(used && used[index]) && courierItemSignature(item) === entry.signature;
    }
    if (matches(entry.inventoryIndex)) return entry.inventoryIndex;
    for (var i = 0; i < character.items.length; i++) {
        if (matches(i) && !mrt.courierReturnQueue.some(function (other) { return other !== entry && other.signature === entry.signature && other.inventoryIndex === i; })) return i;
    }
    return -1;
}

/** Finds every piece again. One that is gone for a moment, as while the bag is being updated, keeps its order for ten minutes. */
function reconcileReturnQueue() {
    if (!mrt.courierReturnQueue.length) return;
    var used = {};
    mrt.courierReturnQueue = mrt.courierReturnQueue.filter(function (entry) {
        if (!entry || !entry.signature || MERCHANT_TEAM.indexOf(entry.member) === -1) return false;
        var delivery = { name: entry.itemName, level: entry.itemLevel };
        if (entry.slot !== "travelBroom" && !merchantEquipmentDeliveryAllowed(delivery) && !smartUpgradeItem(delivery)) return false;
        var index = resolveReturnItem(entry, used);

        if (index < 0) {
            entry.missingSince = entry.missingSince || now();
            if (now() - entry.missingSince < 600000) return true;
            merchantActivity("courier", "The " + entry.itemName + " +" + entry.itemLevel + " for " + entry.member + " is not in the bag any more, or it is locked: its delivery is off.", "warning");
            return false;
        }
        delete entry.missingSince;
        entry.inventoryIndex = index;
        used[index] = true;
        return true;
    });
    persistReturnQueue();
}

function reservedForReturn(item) {
    return !!item && mrt.courierReturnQueue.some(function (entry) {
        var index = resolveReturnItem(entry);
        return index >= 0 && character.items[index] === item;
    });
}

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
    var heldCopies = safeCraftState.pending.quarantinedItems;
    if (safeCraftState.pending.inventoryUncertain && heldCopies) {
        var identity = craftItemIdentity(item), remaining = heldCopies[identity] || 0;
        for (var i = 0; i < character.items.length; i++) {
            var candidate = character.items[i];
            if (candidate === item) return remaining > 0;
            if (candidate && craftItemIdentity(candidate) === identity) remaining--;
        }
        return remaining > 0;
    }
    var names = pendingCraftItemNames();
    return names === null || names.indexOf(item.name) !== -1;
}

function merchantCraftReconciliationPending() {
    return !!((craftLedger && craftLedger.pending) ||
        (safeCraftState && safeCraftState.pending && !safeCraftState.pending.inventoryUncertain));
}

/** True when this inventory item is the best copy of the Merchant's configured movement offhand while it is not worn. */
function merchantTravelOffhandItem(item) {
    var wanted = String((MERCHANT_CONFIG.gathering && MERCHANT_CONFIG.gathering.travelOffhand) || "").trim();
    if (!wanted || !item || item.name !== wanted) return false;
    if (character.slots && character.slots.offhand && character.slots.offhand.name === wanted) return false;
    var best = null;
    for (var i = 0; i < character.items.length; i++) {
        var entry = character.items[i];
        if (entry && entry.name === wanted && (!best || itemLevel(entry) > itemLevel(best))) best = entry;
    }
    return best === item;
}

function isProtectedMerchantItem(item, allowUpgradeExcessSale) {

    if (merchantCraftReconciliationPending()) return true;
    if (merchantTravelOffhandItem(item)) return true;
    if (item && typeof statScrollHolds === "function" && statScrollHolds(item)) return true;
    if (item && typeof upgradeGoalHolds === "function" && upgradeGoalHolds(item)) return true;
    if (item && typeof standJobHolds === "function" && standJobHolds(item)) return true;
    if (item && merchantNeverSellItem(item)) return true;
    var rule = item && MERCHANT_CONFIG.lootRules && (typeof alItemKey === "function" && MERCHANT_CONFIG.lootRules[alItemKey(item)] || MERCHANT_CONFIG.lootRules[item.name]);
    var ruleAction = merchantLootRuleAction(item);
    var hasUpgradePolicy = merchantProductionPolicyActive(item);
    var activeUpgradeExcessSale = allowUpgradeExcessSale && hasUpgradePolicy &&
        merchantUpgradePolicyActive(item) && merchantUpgradeExcessAction(item) === "sell";
    if (hasUpgradePolicy && !activeUpgradeExcessSale &&
        (merchantUpgradePolicyActive(item) || merchantUpgradeExcessAction(item) === "keep")) return true;
    if (rule && ruleAction === "keep") return true;
    if (rule && (ruleAction === "bank" || ruleAction === "sell") && item && !item.l && !item.b) {
        return isPendingCraftItem(item) || safeCraftPreviewActive ||
            MERCHANT_CONFIG.market.listings.some(function (listing) { return listing.name === item.name; }) ||
            reservedForReturn(item);
    }
    var dynamicMarketName = MERCHANT_CONFIG.market.dynamic && MERCHANT_CONFIG.market.dynamic.enabled &&
        MERCHANT_CONFIG.market.dynamic.allowNames && MERCHANT_CONFIG.market.dynamic.allowNames.indexOf(item && item.name) !== -1;
    return !item || isPendingCraftItem(item) || safeCraftPreviewActive || !!(item.l || item.b ||
        (!hasUpgradePolicy && MERCHANT_CONFIG.bank.keepItems[item.name])) ||
        MERCHANT_CONFIG.market.listings.some(function (rule) { return rule.name === item.name; }) ||
        dynamicMarketName ||
        reservedForReturn(item);
}

function hasProductionRule(item) {
    var prod = MERCHANT_CONFIG.production;
    return prod.upgradeRules.concat(prod.compoundRules).some(function (rule) { return rule.name === item.name; });
}

function shouldKeep(item, forCourierSpace) {
    if (typeof merchantSnowGear === "function" && merchantSnowGear(item)) return true;
    if (merchantTravelOffhandItem(item)) return true;
    if (!item || item.l || item.b || item.name === "xptome" || courierHoldsBooster(item) || typeof merchantOwnBooster === "function" && merchantOwnBooster(item) || reservedForReturn(item)) return true;
    if (typeof statScrollHolds === "function" && statScrollHolds(item)) return true;
    if (typeof upgradeGoalHolds === "function" && upgradeGoalHolds(item)) return true;
    if (typeof standJobHolds === "function" && standJobHolds(item)) return true;
    if (typeof courierRequestedGearItem === "function" && courierRequestedGearItem(item)) return true;
    if (mrt.courierSuppliesHeld && (item.name === courierVitalityElixirName() || item.name === courierVitalityFallbackName())) return true;

    if (MERCHANT_BANKABLE_PROTECTED_ITEMS[item.name] &&
        merchantLootRuleAction(item) === "bank") {
        return !merchantItemMetadataReady(item) ||
            merchantCraftReconciliationPending() || isPendingCraftItem(item) ||
            safeCraftPreviewActive || reservedForReturn(item) ||
            !!(MERCHANT_CONFIG.bank.neverStore && MERCHANT_CONFIG.bank.neverStore[item.name]);
    }
    if (merchantNeverSellItem(item)) return true;
    var lootAction = merchantLootRuleAction(item);
    if (lootAction === "upgrade") {
        if (merchantUpgradePolicyActive(item)) return true;
        return merchantUpgradeExcessAction(item) === "keep" ? true : false;
    }
    if (lootAction === "bank" || lootAction === "sell") return false;
    if (isProtectedMerchantItem(item)) return true;
    var def = G.items[item.name];
    if (MERCHANT_CONFIG.bank.neverStore[item.name] || (def && def.set === "wanderers")) return true;
    var prod = MERCHANT_CONFIG.production;
    if (prod.exchangeItems.indexOf(item.name) !== -1) return true;
    if (prod.upgradeRules.concat(prod.compoundRules).some(function (rule) {
        if (rule.name !== item.name || itemLevel(item) >= rule.maxLevel) return false;

        if (def && def.compound && allEquipmentGoalsMet(rule.name, rule.maxLevel)) return false;
        return true;
    })) return true;

    return true;
}
