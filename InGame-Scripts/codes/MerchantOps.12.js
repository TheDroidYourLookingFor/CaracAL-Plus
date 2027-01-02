(function checkMerchantOpsModules() {
    var required = [
        [57, "MerchantMluck", "castMluck"],
        [58, "MerchantCraftLedger", "fundedCraft"],
        [60, "MerchantProduction", "runUpgradeBatch"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant ops modules not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function isMerchantIdleInTown() {
    var idle = MERCHANT_CONFIG.idle;
    return !!idle && !mrt.busy && !mrt.courierTripId && !mrt.escapePromise &&
        !mrt.gatheringActive && !gatheringChannel() && !hasQueue() &&
        character.map === idle.map && (!character.in || character.in === character.map);
}

function merritConfig() {
    return MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.merrit;
}

function merritSpot() {
    var config = merritConfig();
    var spot = config && config.spot;
    if (!spot || spot.map !== "main" || !Number.isFinite(Number(spot.x)) ||
        !Number.isFinite(Number(spot.y))) {
        throw new Error("Merrit stand spot is not configured for Mainland");
    }
    return { map: "main", x: Number(spot.x), y: Number(spot.y) };
}

function marketStandTownCenterPoint(point) {
    if (!point || point.map !== "main") return false;
    var inSquare = point.x >= -240 && point.x <= 240 && point.y >= -120 && point.y <= 144;
    var inAisle = point.x >= -88 && point.x <= 88 && point.y >= 144 && point.y <= 360;
    return inSquare || inAisle;
}

function marketStandClearance() {
    var configured = MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.standClearance;
    return Math.max(32, Number(configured) || 40);
}

function marketStandNearbyVendorTooClose(point) {
    var entities = parent.entities || {};
    var clearance = marketStandClearance();
    for (var id in entities) {
        var entity = entities[id];
        if (!entity || entity.type !== "character" || entity.name === character.name ||
            !entity.stand || (entity.map && entity.map !== point.map)) continue;
        var ex = Number(entity.x);
        var ey = Number(entity.y);
        if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue;
        var dx = point.x - ex;
        var dy = point.y - ey;
        if (Math.sqrt(dx * dx + dy * dy) < clearance) return true;
    }
    return false;
}

function marketStandSpotEligible(point, checkStandSpacing) {
    if (!marketStandTownCenterPoint(point) || merritFixedNpcTooClose(point)) return false;
    return !checkStandSpacing || !marketStandNearbyVendorTooClose(point);
}

function marketStandAvailableSpot() {
    var configured = MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.spot;
    var candidates = [
        configured,
        { map: "main", x: 0, y: 90 }, { map: "main", x: 0, y: 30 },
        { map: "main", x: 0, y: -30 }, { map: "main", x: 60, y: 30 },
        { map: "main", x: -60, y: 30 }, { map: "main", x: 60, y: -30 },
        { map: "main", x: -60, y: -30 }, { map: "main", x: 0, y: 150 },
        { map: "main", x: 0, y: -90 }
    ];

    for (var y = -100; y <= 140; y += 40) {
        for (var x = -220; x <= 220; x += 40) {
            candidates.push({ map: "main", x: x, y: y });
        }
    }
    for (var aisleY = 160; aisleY <= 320; aisleY += 40) {
        for (var aisleX = -60; aisleX <= 60; aisleX += 40) {
            candidates.push({ map: "main", x: aisleX, y: aisleY });
        }
    }

    var seen = {};
    for (var i = 0; i < candidates.length; i++) {
        var candidate = candidates[i];
        if (!candidate || !Number.isFinite(Number(candidate.x)) || !Number.isFinite(Number(candidate.y))) continue;
        var point = { map: candidate.map || "main", x: Number(candidate.x), y: Number(candidate.y) };
        var key = point.map + ":" + point.x + ":" + point.y;
        if (seen[key]) continue;
        seen[key] = true;
        if (marketStandSpotEligible(point, true)) return point;
    }
    throw new Error("No vacant town-center market stand position satisfies the spacing rules");
}

function merritPointInRewardArea(point) {
    if (!point || point.map !== "main") return false;
    var inSquare = point.x >= -240 && point.x <= 240 && point.y >= -120 && point.y <= 144;
    var inAisle = point.x >= -88 && point.x <= 88 && point.y >= 144 && point.y <= 360;
    return inSquare || inAisle;
}

function merritFixedNpcTooClose(point) {
    var maps = parent.G && parent.G.maps;
    var map = maps && maps[point.map];
    var npcs = map && Array.isArray(map.npcs) ? map.npcs : [];
    for (var i = 0; i < npcs.length; i++) {
        var npc = npcs[i];
        var position = npc && (npc.position || npc.pos);
        var nx = Array.isArray(position) ? position[0] : npc && npc.x;
        var ny = Array.isArray(position) ? position[1] : npc && npc.y;
        if (!Number.isFinite(Number(nx)) || !Number.isFinite(Number(ny))) continue;
        if (Math.sqrt(Math.pow(point.x - Number(nx), 2) + Math.pow(point.y - Number(ny), 2)) <= 40) {
            return true;
        }
    }
    return false;
}

function merritNearbyStandTooClose(point) {
    var entities = parent.entities || {};
    for (var id in entities) {
        var entity = entities[id];
        if (!entity || entity.type !== "character" || entity.name === character.name ||
            !entity.stand || (entity.map && entity.map !== point.map)) continue;
        var ex = Number(entity.x);
        var ey = Number(entity.y);
        if (!Number.isFinite(ex) || !Number.isFinite(ey)) continue;
        var dx = Math.abs(point.x - ex);
        var dy = Math.abs(point.y - ey);
        var distanceBetween = Math.sqrt(dx * dx + dy * dy);
        if (distanceBetween <= 10 || (dx <= 10 && dy <= 15)) return true;
    }
    return false;
}

function merritSpotEligible(point, checkStandSpacing) {
    if (!merritPointInRewardArea(point) || merritFixedNpcTooClose(point)) return false;
    return !checkStandSpacing || !merritNearbyStandTooClose(point);
}

function merritAvailableSpot() {
    var preferred = merritSpot();
    var candidates = [
        preferred,
        { map: "main", x: 0, y: 30 }, { map: "main", x: 0, y: -30 },
        { map: "main", x: 30, y: 0 }, { map: "main", x: -30, y: 0 },
        { map: "main", x: 60, y: 30 }, { map: "main", x: -60, y: 30 },
        { map: "main", x: 60, y: -30 }, { map: "main", x: -60, y: -30 },
        { map: "main", x: 0, y: 90 }, { map: "main", x: 0, y: -90 }
    ];
    for (var i = 0; i < candidates.length; i++) {
        if (merritSpotEligible(candidates[i], true)) return candidates[i];
    }
    throw new Error("No vacant Merrit stand position currently satisfies the spacing rules");
}

function merritCurrentStandLocationEligible() {
    return merritSpotEligible({ map: character.map, x: Number(character.x), y: Number(character.y) }, false);
}

function merritListingQualifies(listing) {
    if (!listing || !listing.name || !(Number(listing.price) > 0)) return false;
    if (listing.b) return Number(character.gold) >= Number(listing.price);
    return itemQty(listing) > 0;
}

function merritHasQualifyingListing() {
    var cap = slotCapacity();
    for (var i = 1; i <= cap; i++) {
        if (merritListingQualifies(character.slots["trade" + i])) return true;
    }
    return false;
}

function merritOrderRule() {
    var config = merritConfig();
    var order = config && config.order;
    if (!order || !order.name || !(Number(order.price) > 0)) {
        throw new Error("Merrit qualifying buy order is not configured");
    }
    return {
        name: String(order.name),
        level: Math.max(0, Math.floor(Number(order.level) || 0)),
        quantity: Math.max(1, Math.floor(Number(order.quantity) || 1)),
        price: Math.max(1, Math.floor(Number(order.price)))
    };
}

function merritOrderMatches(listing, order) {
    return !!(listing && listing.b && order && listing.name === order.name &&
        itemLevel(listing) === order.level && Number(listing.price) === order.price);
}

function merritOrderIsProtected(listing) {
    var order;
    try { order = merritOrderRule(); } catch (_) { return false; }
    return merritOrderMatches(listing, order);
}

function merritRewardStorageAvailable() {
    if (freeSlots() > 0) return true;
    return (character.items || []).some(function (item) {
        return item && item.name === "marketparcel" && !item.l && itemQty(item) < 9999;
    });
}

async function ensureMerritQualifyingListing() {
    if (merritHasQualifyingListing()) return false;
    var order = merritOrderRule();
    if (!G.items[order.name]) throw new Error("Merrit order item is unavailable: " + order.name);
    if (character.gold < order.price) throw new Error("Not enough gold to fund the Merrit buy order");
    var slot = firstFreeSlot(slotCapacity());
    if (slot === -1) throw new Error("No trade slot for the Merrit qualifying order");
    merchantCheckpoint();
    await merchantAwait("Merrit qualifying buy order", wishlist(
        slot, order.name, order.price, order.level, order.quantity
    ));
    await sleep(250);
    if (!merritHasQualifyingListing()) throw new Error("Merrit buy order was not confirmed");
    merchantActivity("market", "Placed a funded buy order for the Merrit reward stand.", "info");
    return true;
}

function merritStandNeeded() {
    var config = merritConfig();
    if (!config || !config.enabled || !isMerchantIdleInTown()) return false;
    if (now() < (mrt.merritStandRetryAt || 0)) return false;
    if (now() - (mrt.lastMerritStandCheck || 0) < (config.checkEveryMs || 60000)) return false;
    return !character.stand || !merritCurrentStandLocationEligible() || !merritHasQualifyingListing();
}

async function runMerritStand() {
    if (!merritConfig() || !merritConfig().enabled || !isMerchantIdleInTown()) return false;
    setMerchantStep("Preparing the Mainland Merrit reward stand");

    if (character.stand && !merritCurrentStandLocationEligible()) {
        await closeStand();
    }
    if (!merritRewardStorageAvailable()) {
        merchantActivity("market", "Merrit stand delayed: no space for a Market Parcel.", "warning");
        return false;
    }
    await ensureMerritQualifyingListing();
    if (character.stand) return true;

    var stagingSpot = merritSpot();
    if (!merritSpotEligible(stagingSpot, false)) {
        throw new Error("Configured Merrit staging spot is outside the reward area or too close to an NPC");
    }
    merchantCheckpoint();
    if (character.map !== stagingSpot.map || distance(character, stagingSpot) > 32) {
        await merchantGo(stagingSpot, { useTown: false });
    }
    merchantCheckpoint();
    var spot = merritAvailableSpot();
    if (character.map !== spot.map || distance(character, spot) > 32) {
        await merchantGo(spot, { useTown: false });
    }
    merchantCheckpoint();
    if (character.map !== spot.map || distance(character, spot) > 32 || !merritSpotEligible(spot, true)) {
        throw new Error("Could not reach a valid Merrit stand position");
    }
    var idx = standSlot();
    if (idx === -1) throw new Error("No merchant stand in inventory");
    await merchantAwait("Merrit stand", open_stand(idx));
    merchantActivity("market", "Opened a qualifying Merrit reward stand at Mainland square.", "success");
    return true;
}

async function runMerritStandWithBackoff() {
    try {
        var result = await runFiniteTask(runMerritStand);
        mrt.merritStandFailureCount = 0;
        mrt.merritStandRetryAt = 0;
        return result;
    } catch (error) {
        mrt.merritStandFailureCount = Math.min(6, (mrt.merritStandFailureCount || 0) + 1);
        mrt.merritStandRetryAt = now() + Math.min(5 * 60 * 1000,
            5000 * Math.pow(2, mrt.merritStandFailureCount - 1));
        throw error;
    }
}

function standSlot() {
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (it && G.items[it.name] && G.items[it.name].stand && !it.b) return i;
    }
    return -1;
}

function slotCapacity() {
    if (character.level >= 80) return 30;
    return character.level >= 70 || character.stand === "cstand" ? 24 : 16;
}

function firstFreeSlot(cap) {
    for (var i = 1; i <= cap; i++) {
        if (!character.slots["trade" + i]) return i;
    }
    return -1;
}

function alreadyListed(rule, buying) {
    var cap = slotCapacity();
    for (var i = 1; i <= cap; i++) {
        var lst = character.slots["trade" + i];
        if (!lst || lst.name !== rule.name || Boolean(lst.b) !== buying) continue;
        if (itemLevel(lst) === (rule.level || 0) && lst.price === rule.price) return true;
    }
    return false;
}

async function openStand() {
    var idx = standSlot();
    if (idx === -1 && MERCHANT_CONFIG.market.buyStandIfMissing) {
        var def = G.items.stand0;
        if (!def || character.gold < def.g + MERCHANT_CONFIG.supplies.reserveGold) {
            throw new Error("No stand and insufficient gold");
        }
        merchantCheckpoint();
        await merchantGoNpc(merchantStandPurchaseDestination(), "standmerchant");
        merchantCheckpoint();
        await merchantAwait("Stand purchase", buy("stand0", 1));
        idx = standSlot();
    }
    if (idx === -1) throw new Error("No merchant stand in inventory");

    var spot = marketStandAvailableSpot();
    merchantCheckpoint();
    if (character.map !== spot.map || distance(character, spot) > 32) {
        await merchantGo(spot, { useTown: false });
    }

    spot = marketStandAvailableSpot();
    if (character.map !== spot.map || distance(character, spot) > 32) {
        await merchantGo(spot, { useTown: false });
    }
    merchantCheckpoint();
    var actualSpot = {
        map: character.map,
        x: Number(character.x),
        y: Number(character.y)
    };
    if (actualSpot.map !== spot.map || distance(actualSpot, spot) > 32 ||
        !marketStandSpotEligible(actualSpot, true)) {
        throw new Error("Could not reach a valid town-center market stand position");
    }
    if (!character.stand) await open_stand(idx);
}

function dynamicMarketListings() {
    var dynamic = MERCHANT_CONFIG.market.dynamic;
    if (!dynamic || !dynamic.enabled || !Array.isArray(dynamic.allowNames)) return [];
    var allowed = {};
    dynamic.allowNames.forEach(function (name) { allowed[name] = true; });
    var result = [];
    var existing = {};
    var cap = slotCapacity();

    for (var slotIndex = 1; slotIndex <= cap; slotIndex++) {
        var listed = character.slots["trade" + slotIndex];
        if (!listed || listed.b || listed.want || listed.giveaway || !allowed[listed.name]) continue;
        var listedKey = listed.name + "|" + itemLevel(listed) + "|" + listed.price;
        if (existing[listedKey]) continue;
        existing[listedKey] = true;
        result.push({ name: listed.name, level: itemLevel(listed),
            quantity: itemQty(listed), price: listed.price });
        if (result.length >= (dynamic.maxListings || 0)) return result;
    }

    (character.items || []).forEach(function (item) {
        if (!item || result.length >= (dynamic.maxListings || 0) || !allowed[item.name]) return;
        if (item.l || item.b || merchantNeverSellItem(item) || isPendingCraftItem(item) ||
            safeCraftPreviewActive || reservedForReturn(item)) return;
        var def = merchantItemDefinition(item);
        if (!def || def.quest || def.event || def.cash || def.compound || def.upgrade || !itemQty(item)) return;
        var base = computedItemValue(item);
        if (base <= 0) return;
        var price = Math.max(dynamic.minimumPrice || 0, Math.ceil(base * (dynamic.priceMultiplier || 1)));
        if (dynamic.maximumPrice > 0) price = Math.min(price, dynamic.maximumPrice);
        var key = item.name + "|" + itemLevel(item) + "|" + price;
        if (existing[key]) return;
        existing[key] = true;
        result.push({ name: item.name, level: itemLevel(item), quantity: Math.min(itemQty(item),
            dynamic.maxQuantityPerListing || itemQty(item)), price: price });
    });
    return result;
}

var STAND_PLACED_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantStand", "placed", "droid_merchant_stand_placed_v1");

function standListingKey(listing) {
    return [listing.name, itemLevel(listing), Number(listing.price), listing.b ? "b" : ""].join("|");
}

/** Remembers what the rules put on the stand. Everything else there was listed by the user and is never taken off. */
function noteStandPlaced(slotName, listing) {
    var placed = get(STAND_PLACED_KEY) || {};
    if (listing) placed[slotName] = standListingKey(listing);
    else delete placed[slotName];
    set(STAND_PLACED_KEY, placed);
}

async function refreshListings() {
    var cap = slotCapacity(), placed = get(STAND_PLACED_KEY) || {};
    var listings = (MERCHANT_CONFIG.market.listings || []).concat(dynamicMarketListings());
    var wishes = MERCHANT_CONFIG.market.wishlists;

    for (var i = 1; i <= cap; i++) {
        var slotName = "trade" + i;
        var lst = character.slots[slotName];
        if (!lst) continue;

        var stale = false;
        var rules = lst.b ? wishes : listings;
        var matched = false;
        for (var r = 0; r < rules.length; r++) {
            if (rules[r].name === lst.name && (rules[r].level || 0) === itemLevel(lst) && rules[r].price === lst.price) {
                matched = true; break;
            }
        }

        stale = !merchantNeverSellItem(lst) && !matched && !merritOrderIsProtected(lst);
        if (stale && placed[slotName] === standListingKey(lst)) {
            merchantCheckpoint();
            await unequip(slotName);
            noteStandPlaced(slotName, null);
            game_log("Cancelled stale listing: " + lst.name + " (price mismatch)", "#FFA500");
        }
    }

    for (var s = 0; s < listings.length; s++) {
        var sale = listings[s];
        if (merchantNeverSellItem({ name: sale.name })) continue;
        if (alreadyListed(sale, false)) continue;
        var slot = firstFreeSlot(cap);
        var itemIdx = findItem(sale.name, sale.level || 0, true);
        if (slot === -1 || itemIdx === -1) continue;
        var avail = itemQty(character.items[itemIdx]);
        merchantCheckpoint();
        await trade(itemIdx, slot, sale.price, Math.min(sale.quantity || 1, avail));
        noteStandPlaced("trade" + slot, { name: sale.name, level: sale.level, price: sale.price });
    }

    for (var w = 0; w < wishes.length; w++) {
        var wish = wishes[w];
        if (alreadyListed(wish, true)) continue;
        var wSlot = firstFreeSlot(cap);
        if (wSlot === -1) continue;
        merchantCheckpoint();
        await wishlist(wSlot, wish.name, wish.price, wish.level || 0, wish.quantity || 1);
        noteStandPlaced("trade" + wSlot, { name: wish.name, level: wish.level, price: wish.price, b: true });
    }
}

async function runMarket() {
    setMerchantStep("Opening the market stand and refreshing listings");
    if (!MERCHANT_CONFIG.market.enabled) return;
    merchantCheckpoint();
    if (!character.stand) await openStand();
    if (now() - mrt.lastMarketRefresh >= MERCHANT_CONFIG.market.refreshEveryMs) {
        merchantCheckpoint();
        await refreshListings();
        mrt.lastMarketRefresh = now();
    }
}

async function runMarketWithBackoff() {
    if (now() < (mrt.marketRetryAt || 0)) return false;
    try {

        var result = await runMarket();
        mrt.marketFailureCount = 0;
        mrt.marketRetryAt = 0;
        return result;
    } catch (error) {
        mrt.marketFailureCount = Math.min(6, (mrt.marketFailureCount || 0) + 1);
        mrt.marketRetryAt = now() + Math.min(60 * 1000,
            5000 * Math.pow(2, mrt.marketFailureCount - 1));
        throw error;
    }
}

var standBuyersOff = {};

/** The game picks what leaves the bag for a buy order: the first piece of that name and level that is not locked, whatever title it has. */
function standGameTakes(wanted, quantity) {
    return character.items.find(function (item) {
        return item && !item.l && item.name === wanted.name && itemLevel(item) === itemLevel(wanted) && itemQty(item) >= quantity;
    });
}

/** Buy orders on the stands he can see for something he is about to sell to a vendor, when the player pays more. The best one first. */
function standBuyers() {
    var offers = [];
    explicitSellCandidates().forEach(function (candidate) {
        var index = character.items.findIndex(function (item) { return explicitSellAllowed(item) && explicitSellIdentity(item) === candidate.identity; }), item = character.items[index];
        if (!item || item.p) return;
        var vendor = computedItemValue(item), most = merchantLootSellQuantity(item);
        Object.values(parent.entities).forEach(function (player) {
            if (!player || player.type !== "character" || !player.stand || player.map !== character.map || distance(character, player) > 1200) return;
            Object.keys(player.slots || {}).forEach(function (slot) {
                var order = player.slots[slot];
                if (!/^trade/.test(slot) || !order || !order.b || order.name !== item.name || itemLevel(order) !== itemLevel(item) || !(order.price > vendor)) return;
                if (now() < (standBuyersOff[player.name + order.rid] || 0)) return;
                offers.push({ player: player, slot: slot, rid: order.rid, item: item, price: order.price, quantity: Math.min(most, itemQty(order)), gain: (order.price - vendor) * Math.min(most, itemQty(order)) });
            });
        });
    });
    return offers.sort(function (a, b) { return b.price - a.price; });
}

/** Sells to players what their buy orders pay better than a vendor, and goes back to the shop when he had to walk. Returns the gold. */
async function sellToStands(owner) {
    var earned = 0, walked = false;
    for (var turn = 0; turn < 12; turn++) {
        var offer = standBuyers()[0];
        if (!offer) break;
        merchantOperationCheckpoint(owner);
        if (distance(character, offer.player) > 350) {
            walked = true;
            await merchantOperationAwait(merchantGo({ map: character.map, x: offer.player.real_x || offer.player.x, y: offer.player.real_y || offer.player.y }, { useTown: false }), owner);
        }
        merchantOperationCheckpoint(owner);
        var agreed = offer;
        offer = standBuyers().find(function (other) {
            return other.player.name === agreed.player.name && other.slot === agreed.slot && other.rid === agreed.rid && other.price >= agreed.price && distance(character, other.player) <= 400;
        });
        var given = offer && standGameTakes(offer.item, offer.quantity);
        if (!given || given.p || explicitSellIdentity(given) !== explicitSellIdentity(offer.item)) {
            standBuyersOff[agreed.player.name + agreed.rid] = now() + 600000;
            continue;
        }
        try {
            await merchantAwait("Sale to a player", trade_sell(offer.player, offer.slot, offer.quantity), owner);
            earned += offer.price * offer.quantity;
            merchantActivity("market", "Sold " + offer.quantity + " x " + (G.items[offer.item.name].name || offer.item.name) + " to " + offer.player.name + " for " + offer.price.toLocaleString("en-US") + " gold each.", "success");
            await merchantOperationAwait(sleep(300), owner);
        } catch (error) {
            merchantOperationCheckpoint(owner);
            if (error && error.merchantInterrupted) throw error;
            standBuyersOff[offer.player.name + offer.rid] = now() + 600000;
        }
        invalidateInventoryCaches();
    }
    if (walked && !merchantShopInReach()) await merchantOperationAwait(merchantGo("town", { useTown: false }), owner);
    return earned;
}

var STAND_REQUEST_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantStand", "request", "droid_merchant_stand_request_v1");
var STAND_STATUS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantStand", "status", "droid_merchant_stand_status_v1");
var standJobsLook = { at: 0, jobs: [] };

/** What the user ordered in the Merchant Stand window and is not done yet: list (sell), buy, offer (item for item), gift, sellto (bring it to a buyer), price or remove. */
function standJobs() {
    if (now() - standJobsLook.at < 1000) return standJobsLook.jobs;
    standSaveDone();
    var request = get(STAND_REQUEST_KEY), done = Object.assign({}, (get(STAND_STATUS_KEY) || {}).done, standDoneUnsaved), known = {};
    standJobsLook = { at: now(), jobs: (request && Array.isArray(request.jobs) ? request.jobs : []).filter(function (job) {
        return job && typeof job.id === "string" && !done[job.id] && !known[job.id] && (known[job.id] = true) && now() - Number(job.at) < 24 * 3600 * 1000 && G.items[job.name] &&
            (job.op === "remove" || (job.op === "offer" ? job.want && G.items[job.want.name] : job.op === "gift" || Number(job.price) >= 1 && (job.op !== "sellto" || job.buyer && job.region && job.server)));
    }) };
    return standJobsLook.jobs;
}

function standJobMatches(job, item) {
    return !!item && !item.l && !item.b && item.name === job.name && itemLevel(item) === (Number(job.level) || 0) && (item.p || "") === (job.p || "") &&
        (!job.data || item.data === job.data);
}

var STAND_KEPT_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantStand", "kept", "droid_merchant_stand_kept_v1");
var standKeptLook = { at: 0, list: [] };

/** Single pieces that came off the stand, as long as he carries them. */
function standKept() {
    if (now() - standKeptLook.at > 5000) {
        var saved = get(STAND_KEPT_KEY) || [], list = saved.filter(function (piece) {
            return character.items.some(function (item) { return standJobMatches(piece, item); });
        });
        if (list.length !== saved.length) set(STAND_KEPT_KEY, list);
        standKeptLook = { at: now(), list: list };
    }
    return standKeptLook.list;
}

/** An item that is on its way to the stand, or a piece that came off it. No other job may sell, bank or upgrade it. */
function standJobHolds(item) {
    return standKept().some(function (piece) { return standJobMatches(piece, item); }) || standJobs().some(function (job) { return STAND_FROM_BAG[job.op] && standJobMatches(job, item); });
}

var STAND_FROM_BAG = { list: true, offer: true, gift: true, sellto: true };
var STAND_WANTED_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantStand", "wanted", "droid_merchant_stand_wanted_v1");
var standWantedLook = { at: 0, list: [] };

/** What the stand asks for, in buy orders and trades, and the gold the buy orders can cost. Kept for a day after the listing is gone. */
function standWanted() {
    if (now() - standWantedLook.at < 5000) return standWantedLook.list;
    var saved = get(STAND_WANTED_KEY) || [], merrit = ((typeof merritConfig === "function" && merritConfig()) || {}).order || {}, list = saved.filter(function (entry) { return now() - entry.seen < 24 * 3600 * 1000 && (entry.name !== merrit.name || entry.own); });
    if (character.stand) {
        list = list.map(function (entry) { return Object.assign({}, entry, { gold: 0 }); });
        Object.keys(character.slots).filter(function (slot) { return /^trade/.test(slot); }).forEach(function (slot) {
            var listing = character.slots[slot], asked = listing && (listing.b ? listing : listing.want);
            if (!asked || typeof merritOrderIsProtected === "function" && merritOrderIsProtected(listing)) return;
            var known = list.find(function (entry) { return entry.name === asked.name && entry.level === itemLevel(asked); });
            if (!known) list.push(known = { name: asked.name, level: itemLevel(asked), gold: 0, seen: 0 });
            known.own = true;
            known.gold += listing.b ? Number(listing.price) * itemQty(listing) : 0;
            if (now() - known.seen > 600000) known.seen = now();
        });
        if (JSON.stringify(list) !== JSON.stringify(saved)) set(STAND_WANTED_KEY, list);
    }
    standWantedLook = { at: now(), list: list };
    return list;
}

/** What came in through a buy order or a trade is put in the bank, whatever the rules say about such drops. */
function standAskedFor(item) {
    return standWanted().some(function (entry) { return entry.name === item.name && itemLevel(item) >= entry.level; });
}

function standBuyGold() {
    return standWanted().reduce(function (sum, entry) { return sum + entry.gold; }, 0);
}

/** The gold he keeps on him: the set amount and what the buy orders on the stand can cost. */
function merchantCarryGold() {
    return MERCHANT_CONFIG.bank.carryGold + standBuyGold();
}

function standJobsNeeded() {
    return standJobs().length > 0 && now() >= (mrt.standJobsRetryAt || 0) && !mrt.forceCourier && !safeCraftState.pending && !craftLedger.pending;
}

var standDoneUnsaved = {};

/** Saves the answers that are still only in memory. The last 60 stay, and every answer whose order is still in the queue, so that no order is done twice. */
function standSaveDone() {
    if (!Object.keys(standDoneUnsaved).length) return;
    var request = get(STAND_REQUEST_KEY), status = get(STAND_STATUS_KEY) || {}, done = Object.assign({}, status.done, standDoneUnsaved), sales = Object.assign({}, status.sales);
    var queued = request && Array.isArray(request.jobs) ? request.jobs.map(function (job) { return job && job.id; }) : Object.keys(done);
    Object.keys(done).sort(function (a, b) { return done[b].at - done[a].at; }).slice(60).forEach(function (id) { if (queued.indexOf(id) === -1) delete done[id]; });
    Object.keys(sales).forEach(function (id) { if (done[id] || queued.indexOf(id) === -1) delete sales[id]; });
    if (set(STAND_STATUS_KEY, { done: done, sales: sales, updatedAt: now() }) !== false) standDoneUnsaved = {};
}

/** How far a sale to a player has come: { sold, earned, sent }. `sent` is what was handed over without an answer yet. */
function standSaleProgress(job) {
    return ((get(STAND_STATUS_KEY) || {}).sales || {})[job.id] || { sold: 0, earned: 0, sent: 0 };
}

function standSaleSave(job, progress) {
    var status = get(STAND_STATUS_KEY) || {}, sales = Object.assign({}, status.sales);
    sales[job.id] = progress;
    if (set(STAND_STATUS_KEY, Object.assign({ done: {} }, status, { sales: sales })) === false) throw new Error("the progress of the sale could not be saved");
}

function standJobDone(job, ok, message, silent) {
    standDoneUnsaved[job.id] = { ok: ok, message: message, at: now() };
    standSaveDone();
    standJobsLook.at = 0;
    if (!silent) merchantActivity("market", "Merchant stand: " + message, ok ? "success" : "warning");
}

function standHeld(job) {
    return character.items.reduce(function (sum, item) { return sum + (standJobMatches(job, item) ? itemQty(item) : 0); }, 0);
}

/** Takes what is missing for one order out of the bank, the stack that fits best first. */
async function standFetch(job, owner) {
    var wanted = Math.max(1, Math.floor(Number(job.q) || 1));
    if (standHeld(job) >= wanted) return;
    await merchantRefreshBank("market", owner);
    for (var floor of ["bank", "bank_b", "bank_u"]) {
        for (var turn = 0; turn < 40; turn++) {
            var held = standHeld(job), stacks = leoCraftBankItems().filter(function (entry) {
                return entry.floor === floor && standJobMatches(job, character.bank[entry.pack][entry.index]);
            }).sort(function (a, b) {
                var enough = Number((b.q || 1) >= wanted - held) - Number((a.q || 1) >= wanted - held);
                return enough || (a.q || 1) - (b.q || 1);
            });
            if (held >= wanted || !stacks.length || freeSlots() < 1) break;
            if (character.map !== floor) { await merchantVisitSupplyFloor(floor, owner); continue; }
            await merchantAwait("Bank retrieve", bank_retrieve(stacks[0].pack, stacks[0].index), owner);
            for (var until = now() + 2500; standHeld(job) <= held && now() < until;) await merchantOperationAwait(sleep(100), owner);
            merchantOperationCheckpoint(owner);
            if (standHeld(job) <= held) throw new Error("the bank did not hand over the item");
            invalidateInventoryCaches();
        }
    }
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
}

/** Puts one listing on the stand: for gold, for another item, or as a giveaway. */
function standListing(job, index, slotName, amount) {
    if (job.op === "offer") return trade_offer(index, slotName, job.want, amount);
    if (job.op === "gift") return giveaway(slotName, index, amount, Math.min(600, Math.max(5, Math.floor(Number(job.minutes)) || 60)));
    return trade(index, slotName, Math.floor(Number(job.price)), amount);
}

async function standPut(job, slotName, quantity, owner) {
    var best = -1;
    character.items.forEach(function (item, index) {
        if (standJobMatches(job, item) && (best < 0 || itemQty(item) > itemQty(character.items[best]))) best = index;
    });
    if (best < 0) throw new Error("the item is neither in his bag nor in the bank");
    var amount = Math.min(quantity, itemQty(character.items[best]));
    await merchantAwait("Stand listing", standListing(job, best, slotName, amount), owner);
    for (var until = now() + 2500; !character.slots[slotName] && now() < until;) await merchantOperationAwait(sleep(100), owner);
    if (!character.slots[slotName]) throw new Error("the game did not take the listing");
    invalidateInventoryCaches();
    return amount;
}

/** The game shows the listings only while the stand is open. */
async function standTakeDown(job, owner) {
    if (!character.stand) await openStand();
    var listing = character.slots[job.slot];
    if (!listing || listing.name !== job.name || job.rid && listing.rid !== job.rid) throw new Error("that listing is not there any more");
    if (!listing.b && freeSlots() < 1) throw new Error("no free slot in his bag");
    var quantity = itemQty(listing);
    await merchantAwait("Stand listing", unequip(job.slot), owner);
    for (var until = now() + 2500; character.slots[job.slot] && now() < until;) await merchantOperationAwait(sleep(100), owner);
    if (character.slots[job.slot]) throw new Error("the game did not hand the listing back");
    noteStandPlaced(job.slot, null);
    if (!listing.b && !G.items[listing.name].s) {
        set(STAND_KEPT_KEY, (get(STAND_KEPT_KEY) || []).concat({ name: listing.name, level: itemLevel(listing), p: listing.p || "" }));
        standKeptLook.at = 0;
    }
    invalidateInventoryCaches();
    return quantity;
}

function standLabel(item) {
    return (Number(item.q) > 1 ? item.q + " x " : "") + (item.p ? String(item.p) + " " : "") + (G.items[item.name].name || item.name) + (Number(item.level) > 0 ? " +" + item.level : "");
}

/** Fetches the gold a buy order can cost and puts the order on the stand, on its own slot when only the price changes. */
async function standBuy(job, slotName, owner) {
    var price = Math.floor(Number(job.price)), quantity = Math.max(1, Math.floor(Number(job.q) || 1)), old = slotName && character.slots[slotName];
    var need = standBuyGold() + price * quantity - (old && old.b ? Number(old.price) * itemQty(old) : 0);
    if (character.gold < need && MERCHANT_CONFIG.bank.enabled) {
        await merchantRefreshBank("market", owner);
        var short = Math.min(need - character.gold, Number(character.bank && character.bank.gold) || 0);
        if (short > 0) await merchantAwait("Bank withdrawal", bank_withdraw(Math.ceil(short)), owner);
        merchantOperationCheckpoint(owner);
    }
    if (character.gold < price) throw new Error("there is not enough gold for even one");
    if (!character.stand) await openStand();
    var slot = slotName || firstFreeSlot(slotCapacity());
    if (slot === -1) throw new Error("every slot of the stand is taken");
    await merchantAwait("Stand listing", wishlist(slot, job.name, price, Number(job.level) || 0, quantity), owner);
    standWantedLook.at = 0;
    standWanted();
}

/** True while a storage character brings what this order lacks. The order waits for at most an hour. */
function standStorageWait(job, short) {
    var waits = mrt.standWaits || (mrt.standWaits = {}), helper = typeof storageNeed === "function" && now() - Number(job.at) < 3600 * 1000 ? storageNeed(job.name, Number(job.level) || 0, short) : "";
    if (helper) waits[job.id] = short; else delete waits[job.id];
    return !!helper;
}

/** How many pieces of an order to list were put up before it was interrupted: what was noted, or what stands there more than at its start. The slots are only known while the stand is open. */
function standListedBefore(job) {
    var progress = standSaleProgress(job), here = Object.keys(character.slots).reduce(function (sum, slot) {
        var listing = /^trade/.test(slot) && character.slots[slot];
        return sum + (listing && !listing.b && !listing.giveaway && Number(listing.price) === Math.floor(Number(job.price)) && standJobMatches(job, listing) ? itemQty(listing) : 0);
    }, 0);
    if (!character.stand) return Number(progress.listed) || 0;
    if (progress.before === undefined) { standSaleSave(job, { before: here, listed: Number(progress.listed) || 0 }); return Number(progress.listed) || 0; }
    return Math.max(Number(progress.listed) || 0, here - progress.before);
}

/** Does one order and returns what to tell the user, or "" while it has to wait. */
async function standJobRun(job, owner) {
    var label = (G.items[job.name].name || job.name) + (Number(job.level) > 0 ? " +" + job.level : ""), gold = Math.floor(Number(job.price)).toLocaleString("en-US");
    if (job.op === "buy") {
        await standBuy(job, null, owner);
        return "Buying " + (Number(job.q) || 1) + " x " + label + " for " + gold + " gold each.";
    }
    if (job.op === "remove") {
        await standTakeDown(job, owner);
        return label + " was taken off the stand.";
    }
    if (job.op === "price") {
        if (!character.stand) await openStand();
        var order = character.slots[job.slot];
        if (order && order.b && order.name === job.name) {
            await standBuy(Object.assign({}, job, { q: itemQty(order) }), job.slot, owner);
            return "Now paying " + gold + " gold each for " + label + ".";
        }
        var old = await standTakeDown(job, owner);
        await standPut(job, job.slot, old, owner);
        return label + " now costs " + gold + " gold each.";
    }
    var already = job.op === "list" ? standListedBefore(job) : 0, open = Math.max(1, Math.floor(Number(job.q) || 1)) - already;
    if (open > 0) await standFetch(Object.assign({}, job, { q: open }), owner);
    var short = Math.max(1, Math.floor(Number(job.q) || 1)) - already - standHeld(job);
    if (short > 0 && standStorageWait(job, short)) return "";
    if (!standHeld(job) && !already) throw new Error("the item is neither in his bag nor in the bank");
    if (!character.stand) await openStand();
    if (job.op === "list") already = standListedBefore(job);
    if (job.op !== "list") {
        var place = firstFreeSlot(slotCapacity()), whole = Math.max(1, Math.floor(Number(job.q) || 1));
        if (place === -1) throw new Error("every slot of the stand is taken");
        if (!character.items.some(function (item) { return standJobMatches(job, item) && itemQty(item) >= whole; })) throw new Error("he has no single stack of " + whole);
        await standPut(job, "trade" + place, whole, owner);
        standWantedLook.at = 0;
        standWanted();
        var lot = standLabel({ name: job.name, level: job.level, p: job.p, q: whole });
        return job.op === "gift" ? lot + " is given away." : lot + " is offered for " + standLabel(job.want) + (Number(job.want.level) > 0 ? " or higher" : "") + ".";
    }
    var listed = already, left = Math.min(Math.max(1, Math.floor(Number(job.q) || 1)) - listed, standHeld(job));
    while (left > 0) {
        merchantOperationCheckpoint(owner);
        var slot = firstFreeSlot(slotCapacity());
        if (slot === -1) { if (listed) break; throw new Error("every slot of the stand is taken"); }
        var amount = await standPut(job, "trade" + slot, left, owner);
        listed += amount;
        left -= amount;
        standSaleSave(job, { before: standSaleProgress(job).before, listed: listed });
    }
    return listed + " x " + label + " listed for " + gold + " gold each.";
}

function standSaleHere(job) {
    var here = merchantPontyServerCycleCurrentServer();
    return !!here && here.region === job.region && here.id === job.server;
}

/** Finds the buyer of one order, at the place he was seen when he is not in sight. */
async function standFindBuyer(job, owner) {
    var find = function () {
        return Object.values(parent.entities).find(function (player) { return player && player.type === "character" && player.name === job.buyer && player.map === character.map; });
    };
    if (!find() && job.map && job.map !== "bank") await merchantOperationAwait(merchantGo({ map: job.map, x: job.x, y: job.y }, { useTown: false }), owner);
    for (var until = now() + 6000; !find() && now() < until;) await merchantOperationAwait(sleep(250), owner);
    var player = find();
    if (!player) throw new Error(job.buyer + " is not there any more");
    if (!player.stand) throw new Error(job.buyer + " has closed the stand");
    return player;
}

/** True while the order is still in the queue. The user may cancel it at any time. */
function standOrdered(job) {
    var request = get(STAND_REQUEST_KEY);
    return !!request && Array.isArray(request.jobs) && request.jobs.some(function (entry) { return entry && entry.id === job.id; });
}

/** Sells to the buyer the user picked, never below the price of the order. When the buyer is short of gold, fewer are offered. */
async function standSellTo(job, owner) {
    var label = (G.items[job.name].name || job.name) + (Number(job.level) > 0 ? " +" + job.level : ""), before = standSaleProgress(job), sold = before.sold, earned = before.earned, most = Infinity;
    if (before.sent) throw new Error("he was interrupted while a sale of " + before.sent + " was on its way, " + sold + " are confirmed. Look into his bag before you order the rest");
    var left = Math.min(Math.max(1, Math.floor(Number(job.q) || 1)) - sold, standHeld(job)), player = null, stopped = "";
    if (left < 1) throw new Error("the item is neither in his bag nor in the bank");
    for (var turn = 0; left > 0 && most > 0 && turn < 60; turn++) {
        merchantOperationCheckpoint(owner);
        if (!standOrdered(job)) { stopped = "the order was cancelled"; break; }
        try { player = await standFindBuyer(job, owner); }
        catch (error) {
            merchantOperationCheckpoint(owner);
            if (!sold || error && error.merchantInterrupted) throw error;
            stopped = error.message;
            break;
        }
        if (distance(character, player) > 350) {
            await merchantOperationAwait(merchantGo({ map: character.map, x: player.real_x || player.x, y: player.real_y || player.y }, { useTown: false }), owner);
            if (turn < 59) continue;
        }
        if (!standSaleHere(job) || !standOrdered(job) || !(distance(character, player) <= 400)) { stopped = "the buyer is out of reach"; break; }
        var slot = Object.keys(player.slots || {}).filter(function (key) {
            var order = player.slots[key];
            return /^trade/.test(key) && order && order.b && order.name === job.name && itemLevel(order) === (Number(job.level) || 0) && Number(order.price) >= Number(job.price);
        }).sort(function (a, b) { return player.slots[b].price - player.slots[a].price; })[0];
        if (!slot) break;
        var stack = character.items.reduce(function (best, item) { return standJobMatches(job, item) ? Math.max(best, itemQty(item)) : best; }, 0);
        var price = Number(player.slots[slot].price), amount = Math.min(left, stack, itemQty(player.slots[slot]), most);
        if (!standJobMatches(job, standGameTakes(job, amount))) {
            stopped = "the game would take another piece of the same kind from his bag";
            break;
        }
        standSaleSave(job, { sold: sold, earned: earned, sent: amount });
        try {
            await merchantAwait("Sale to a player", trade_sell(player, slot, amount), owner);
            sold += amount;
            earned += price * amount;
            left -= amount;
            standSaleSave(job, { sold: sold, earned: earned, sent: 0 });
        } catch (error) {
            merchantOperationCheckpoint(owner);
            if (error && error.merchantInterrupted) throw error;
            if (!error || error.reason !== "buyer_gold") { if (sold) { stopped = error && (error.reason || error.message) || "no answer from the game"; break; } throw error; }
            most = Math.floor(amount / 2);
            standSaleSave(job, { sold: sold, earned: earned, sent: 0 });
        }
        invalidateInventoryCaches();
        await merchantOperationAwait(sleep(400), owner);
    }
    if (!sold) throw new Error(stopped ? stopped : most === 0 ? job.buyer + " does not have the gold for even one" : job.buyer + " does not pay that price any more");
    return "Sold " + sold + " x " + label + " to " + job.buyer + " for " + earned.toLocaleString("en-US") + " gold" + (left > 0 ? ", " + left + " were not taken" + (stopped ? ": " + stopped : "") : "") + ".";
}

/** A trip to a player, distinct from putting a wishlist on our own stand. */
function standTrip(job) {
    return job.op === "sellto" || job.op === "buyfrom";
}

/** Check each live slot against the order and pin its listing ID before spending. */
function standCheckPurchase(job, player, part) {
    var item = player.slots && player.slots[part.tradeSlot];
    if (!standSaleHere(job) || player.map !== character.map || !(distance(character, player) <= 400) || !player.stand ||
        !item || !item.rid || (part.rid && item.rid !== part.rid) || item.want || item.giveaway || !standJobMatches(job, item) ||
        Number(item.price) !== job.price || itemQty(item) < part.q) throw new Error("the listing changed or is no longer available");
    part.rid = item.rid;
}

/** Check for room in a matching partial stack when the last empty slot was just filled. */
function standPurchaseFits(job, quantity) {
    var limit = Number(G.items[job.name].s) || 1;
    return freeSlots() * limit >= quantity || character.items.some(function (item) {
        return standJobMatches(job, item) && limit - itemQty(item) >= quantity;
    });
}

/** Validate the quoted amount before including it in a server's bank withdrawal. */
function standPurchaseTotal(job) {
    var total = job.price * job.q, parts = job.parts || [job], seen = new Set();
    if (!Array.isArray(parts) || parts.some(function (part) {
        if (!part || !/^trade[0-9]+$/.test(part.tradeSlot) || seen.has(part.tradeSlot) || !Number.isSafeInteger(part.q) || part.q < 1) return true;
        seen.add(part.tradeSlot);
        return false;
    }) || parts.reduce(function (sum, part) { return sum + part.q; }, 0) !== job.q) throw new Error("invalid market quantities");
    if (!Number.isSafeInteger(job.price) || job.price < 1 || !Number.isSafeInteger(job.q) || job.q < 1 || !Number.isSafeInteger(total) ||
        !job.seller || job.seller === character.name || !standSaleHere(job) || job.server === "PVP") throw new Error("invalid market order");
    return total;
}

/** Fund matching cart orders together at the first stop on this server. */
async function standBuyFrom(job, owner) {
    var total = standPurchaseTotal(job), parts = job.parts || [job], bought = 0;
    if (!standPurchaseFits(job, job.q)) throw new Error("not enough free inventory slots");
    var minimum = total + standBuyGold(), need = minimum;
    if (job.cart) {
        standJobsLook.at = 0;
        var remaining = standJobs().filter(function (entry) {
            return entry.cart === job.cart && entry.op === "buyfrom" && standSaleHere(entry);
        });
        if (!remaining.some(function (entry) { return entry.id === job.id; })) throw new Error("order cancelled");
        need = remaining.reduce(function (sum, entry) { return sum + standPurchaseTotal(entry); }, minimum - total);
        if (!Number.isSafeInteger(need)) throw new Error("invalid cart total");
    }
    if (character.gold < need && MERCHANT_CONFIG.bank.enabled) {
        await merchantRefreshBank("market", owner);
        if (need > character.gold + Number(character.bank && character.bank.gold)) need = minimum;
        var short = need - character.gold;
        if (short > 0 && short <= Number(character.bank && character.bank.gold)) {
            await merchantAwait("Bank withdrawal", bank_withdraw(short), owner);
            for (var until = now() + 2500; character.gold < need && now() < until;) await merchantOperationAwait(sleep(100), owner);
        }
    }
    if (character.gold < need) throw new Error("not enough available gold");
    var target = Object.assign({}, job, { buyer: job.seller });
    var player = await standFindBuyer(target, owner);
    if (distance(character, player) > 350) {
        await merchantOperationAwait(merchantGo({ map: character.map, x: player.real_x ?? player.x, y: player.real_y ?? player.y }, { useTown: false }), owner);
        player = await standFindBuyer(target, owner);
    }
    merchantOperationCheckpoint(owner);
    standJobsLook.at = 0;
    if (!standJobs().some(function (entry) { return entry.id === job.id; })) throw new Error("order cancelled");
    parts.forEach(function (part) { standCheckPurchase(job, player, part); });
    if (character.gold < total + standBuyGold()) throw new Error("not enough available gold");
    for (var part of parts) {
        try {
            merchantOperationCheckpoint(owner);
            player = Object.values(parent.entities).find(function (entity) { return entity && entity.type === "character" && entity.name === job.seller; });
            if (!player) throw new Error("seller left");
            standCheckPurchase(job, player, part);
            if (!standPurchaseFits(job, part.q) || character.gold < job.price * part.q + standBuyGold()) throw new Error("not enough room or available gold");
            standJobDone(job, false, bought + " of " + job.q + " confirmed. Purchase sent to " + job.seller + ". Check inventory before retrying.", true);
            await merchantAwait("Market purchase", trade_buy(player, part.tradeSlot, part.q), owner);
            bought += part.q;
            invalidateInventoryCaches();
        } catch (error) {
            if (!bought || error && error.merchantInterrupted) throw error;
            throw new Error("Bought " + bought + " of " + job.q + " for " + (bought * job.price).toLocaleString("en-US") + " gold. Stopped: " + (error && (error.reason || error.message) || "check inventory"));
        }
    }
    return "Bought " + job.q + " x " + (G.items[job.name].name || job.name) + " from " + job.seller + " for " + total.toLocaleString("en-US") + " gold.";
}

/** Closes sales that a trip could not finish, so that he does not set out for them again and again. */
function standSaleGiveUp(startedAt, reason, everywhere) {
    standJobs().filter(function (job) { return standTrip(job) && job.at <= startedAt && (everywhere || standSaleHere(job)); }).forEach(function (job) {
        standJobDone(job, false, (G.items[job.name].name || job.name) + " for " + (job.seller || job.buyer) + ": " + reason + ".");
    });
}

/** Process purchases and sales for this server before continuing the trip. */
async function standSaleStop(owner) {
    for (var job of standJobs().filter(function (entry) { return standTrip(entry) && standSaleHere(entry); })) {
        var buying = job.op === "buyfrom";
        if (!buying) {
            set(STAND_WANTED_KEY, (get(STAND_WANTED_KEY) || []).concat({ name: job.name, level: Number(job.level) || 0, gold: 0, seen: now() }));
            standWantedLook.at = 0;
        }
        setMerchantStep(buying ? "Buying from " + job.seller : "Selling to " + job.buyer);
        try { standJobDone(job, true, buying ? await standBuyFrom(job, owner) : await standSellTo(job, owner)); }
        catch (error) {
            merchantOperationCheckpoint(owner);
            if (error && error.merchantInterrupted) throw error;
            standJobDone(job, false, (G.items[job.name].name || job.name) + ": " + (error && (error.reason || error.message) || "it did not work") + ".");
        }
    }
    if (typeof caracalPublishNow === "function") caracalPublishNow();
}

/** Fetches what was ordered for buyers, sells on this server and then travels to the others, by the same way as a Ponty sweep. */
async function runStandSales(owner) {
    var jobs = standJobs().filter(standTrip), home = merchantPontyServerCycleHomeServer(), servers = [];
    for (var job of jobs) {
        try {
            if (job.server === "PVP") throw new Error("he does not go to PVP servers with your things");
            if (job.op === "sellto") {
                await standFetch(job, owner);
                if (!standHeld(job)) throw new Error("the item is neither in his bag nor in the bank");
            } else if (!job.region || !job.server || !job.seller || !job.map) throw new Error("incomplete seller details");
            var target = { region: job.region, id: job.server };
            if (!standSaleHere(job) && !servers.some(function (entry) { return merchantPontyServerCycleSameServer(entry, target); })) servers.push(target);
        } catch (error) {
            merchantOperationCheckpoint(owner);
            if (error && error.merchantInterrupted) throw error;
            standJobDone(job, false, (G.items[job.name].name || job.name) + ": " + (error && (error.reason || error.message) || "it did not work") + ".");
        }
    }
    await standSaleStop(owner);
    if (servers.length && home) merchantPontyServerCycleWrite({ version: MERCHANT_PONTY_SERVER_CYCLE_VERSION, phase: "switching", home: home, target: servers[0], servers: servers, index: 0, startedAt: now(), commandedAt: 0, manual: true, sale: true });
}

/** Works off the orders of the Merchant Stand window, one after the other. */
async function runStandJobs() {
    var owner = merchantOperationOwner(), jobs = standJobs().filter(function (job) { return !standTrip(job); }).sort(function (a, b) { return Number(a.op !== "remove") - Number(b.op !== "remove"); });
    for (var job of jobs) {
        merchantOperationCheckpoint(owner);
        setMerchantStep("Merchant stand: " + (G.items[job.name].name || job.name));
        if ((mrt.standWaits || {})[job.id] && standStorageWait(job, mrt.standWaits[job.id])) continue;
        try {
            var message = await standJobRun(job, owner);
            if (message) standJobDone(job, true, message);
        }
        catch (error) {
            merchantOperationCheckpoint(owner);
            if (error && error.merchantInterrupted) throw error;
            standJobDone(job, false, (G.items[job.name].name || job.name) + ": " + (error && (error.reason || error.message) || "it did not work") + ".");
        }
    }
    if (standJobs().some(standTrip)) await runStandSales(owner);
    mrt.standJobsRetryAt = now() + (Object.keys(mrt.standWaits || {}).length ? 15000 : 1500);
    if (jobs.length && typeof caracalPublishNow === "function") caracalPublishNow();
}
