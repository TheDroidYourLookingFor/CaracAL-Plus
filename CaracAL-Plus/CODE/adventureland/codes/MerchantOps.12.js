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
        if (!listed || listed.b || !allowed[listed.name]) continue;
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

async function refreshListings() {
    var cap = slotCapacity();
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
        if (stale) {
            merchantCheckpoint();
            await unequip(slotName);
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
    }

    for (var w = 0; w < wishes.length; w++) {
        var wish = wishes[w];
        if (alreadyListed(wish, true)) continue;
        var wSlot = firstFreeSlot(cap);
        if (wSlot === -1) continue;
        merchantCheckpoint();
        await wishlist(wSlot, wish.name, wish.price, wish.level || 0, wish.quantity || 1);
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
