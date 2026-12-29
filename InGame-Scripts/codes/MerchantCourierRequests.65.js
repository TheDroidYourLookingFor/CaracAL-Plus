function courierRequestKey(name) {
    return alStorageKey(name, "Trio", "state", MERCHANT_CONFIG.courier.requestPrefix + name);
}

function courierRequestRecipient(request) {
    var name = request && typeof request.name === "string" ? request.name : "";
    return name && MERCHANT_TEAM.indexOf(name) !== -1 ? name : null;
}

function courierEmergencyRequest(request) {
    var courier = request && request.courier;
    if (!courierRequestRecipient(request) || !courier || request.scriptPaused || request.rip) return false;
    return Number(courier.pickupCount) > 0 || Number(courier.freeSlots) <= 0;
}

/** No deliveries into a raid boss fight; the merchant would not survive it. The Grinch is harmless to him. */
function courierTrioAtRaidBoss() {
    if (typeof TRIO_RAID_BOSS_TYPES === "undefined") return false;
    var warrior = readCourierRequest(MERCHANT_CONFIG.leader);
    return !!warrior && TRIO_RAID_BOSS_TYPES.indexOf(warrior.bossInterruptActive) !== -1;
}

function courierServiceableRequest(request) {
    if (courierTrioAtRaidBoss() || parent.S && (parent.S.abtesting || parent.S.goobrawl) || typeof trioCaveUnderway === "function" && trioCaveUnderway()) return false;
    return !!(courierRequestRecipient(request) && request.courier &&
        (request.courier.available || courierEmergencyRequest(request)));
}

function courierActionableRequest(request) {
    if (!courierServiceableRequest(request)) return false;
    return courierRequestReasons(request).length > 0;
}

var COURIER_NEVER_PICKUP_ITEMS = ["tracker"];

function courierPickupItemAllowed(entry) {
    if (!entry || !entry.name) return true;
    if (COURIER_NEVER_PICKUP_ITEMS.indexOf(entry.name) !== -1) return false;
    var definition = G.items && G.items[entry.name];
    return !(definition && definition.type === "tracker");
}

function courierStripProtectedPickups(state) {
    var courier = state && state.courier;
    if (!courier || !Array.isArray(courier.pickupItems)) return state;
    var allowed = courier.pickupItems.filter(courierPickupItemAllowed);
    if (allowed.length !== courier.pickupItems.length) {
        courier.pickupItems = allowed;
        courier.pickupCount = allowed.length;
    }
    return state;
}

var courierRequestsSeen = {};

/** A character's published request, parsed again only when its text has changed. Callers get a copy. */
function storedCourierRequest(name) {
    var key = courierRequestKey(name), storage = alStorageArea(), raw = null, seen = courierRequestsSeen[name];
    try { raw = storage && storage.getItem(key); } catch (_) { }
    if (!raw) return get(key);
    if (!seen || seen.raw !== raw) seen = courierRequestsSeen[name] = { raw: raw, state: get(key) };
    return seen.state;
}

/** Only the pickup filter needs a writable courier record. */
function readCourierRequest(name) {
    if (typeof name !== "string" || MERCHANT_TEAM.indexOf(name) === -1) return null;
    var state = storedCourierRequest(name);
    var observedAt = now();
    if (!state || state.name !== name || !courierRequestRecipient(state) || !state.courier ||
        typeof state.updatedAt !== "number" || !Number.isFinite(state.updatedAt) ||
        state.updatedAt <= 0 || state.updatedAt > observedAt ||
        observedAt - state.updatedAt > MERCHANT_CONFIG.courier.requestFreshMs) {
        return null;
    }
    state = Object.assign({}, state, { courier: Object.assign({}, state.courier) });
    courierStripProtectedPickups(state);
    if (!state.courier.enabled && !courierEmergencyRequest(state)) return null;
    return state;
}

function currentCourierRequest(name, fallback, atHandoff) {
    var request = readCourierRequest(name);
    if (!courierServiceableRequest(request) || courierRequestRecipient(request) !== name ||
        request.serverRegion !== server.region || request.serverId !== server.id) return null;
    if (atHandoff && request.map && request.map !== character.map) return null;
    if (atHandoff && request.instance && character.in && request.instance !== character.in) return null;
    return request;
}

function freshCourierRequests(region, id) {
    var requests = [];
    MERCHANT_TEAM.forEach(function (name) {
        var request = readCourierRequest(name);
        if (!request) return;
        if (region && (request.serverRegion !== region || request.serverId !== id)) return;
        requests.push(request);
    });
    return requests;
}

var _inventoryStampCache = null;

var _inventoryStampCacheAt = 0;

function courierInventoryStamp() {

    var t = now();
    if (_inventoryStampCache !== null && t - _inventoryStampCacheAt < 100) return _inventoryStampCache;
    _inventoryStampCache = JSON.stringify([freeSlots(), character.items.map(function (item) {
        return item ? [item.name, itemLevel(item), item.stat_type || null, item.p || null, !!item.l, !!item.b] : null;
    })]);
    _inventoryStampCacheAt = t;
    return _inventoryStampCache;
}

function courierCapacityBlocked() {
    var blocked = mrt.courierCapacityBlocked;
    return !!blocked && (blocked.compounds || freeSlots() < MERCHANT_CONFIG.courier.minimumPickupFreeSlots) &&
        now() < blocked.retryAt && blocked.inventory === courierInventoryStamp();
}

function courierHasDelivery(request) {
    return (courierPotionNeedForMember(request, "hpot0") > 0) ||
        (courierPotionNeedForMember(request, "mpot0") > 0) ||
        courierVitalityElixirNeedForMember(request) > 0 || courierPremiumNeeded(request) ||
        !!courierValidGearRequest(request) ||
        mrt.courierReturnQueue.some(function (entry) {
            var index = resolveReturnItem(entry);
            return entry.member === request.name && courierReturnReady(entry, request) && index >= 0 &&
                !!isUpgradeForMember(request, character.items[index]);
        });
}

function courierRequestReasons(request) {
    if (!request || !request.courier) return [];
    var courier = request.courier;
    var reasons = [];
    var pickupCount = Math.max(0, Math.floor(Number(courier.pickupCount) || 0));
    var hpNeed = courierPotionNeedForMember(request, "hpot0");
    var mpNeed = courierPotionNeedForMember(request, "mpot0");
    var elixirNeed = courierVitalityElixirNeedForMember(request);
    var returnCount = mrt.courierReturnQueue.filter(function (entry) {
        var index = resolveReturnItem(entry);
        return entry.member === request.name && courierReturnReady(entry, request) && index >= 0 &&
            !!isUpgradeForMember(request, character.items[index]);
    }).length;
    var gearRequest = courierValidGearRequest(request);
    if (pickupCount) reasons.push(pickupCount + " pickup stack" + (pickupCount === 1 ? "" : "s"));
    if (hpNeed || mpNeed) reasons.push("potion refill " + hpNeed + " HP / " + mpNeed + " MP");
    if (elixirNeed) reasons.push("vitality elixir refill " + elixirNeed);
    Object.keys(courierPremiumNeeds(request)).forEach(function (name) { reasons.push(G.items[name].name); });
    if (returnCount) reasons.push(returnCount + " equipment return" + (returnCount === 1 ? "" : "s"));
    if (gearRequest) reasons.push("Gear Tiers " + gearRequest.tier + " item " + gearRequest.name);
    return reasons;
}

function courierValidGearRequest(request) {
    var target = request && request.courier && request.courier.gearRequest;
    var allowedSlots = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand",
        "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves", "elixir"];
    if (!target || typeof target.name !== "string" || !G.items || !G.items[target.name] ||
        !Number.isInteger(Number(target.level)) || !Number.isInteger(Number(target.tier)) ||
        Number(target.tier) < 1 || Number(target.tier) > 3 ||
        allowedSlots.indexOf(target.slot) === -1 || typeof target.ctype !== "string" ||
        target.ctype !== request.ctype) return null;
    var item = G.items[target.name];
    if (!(item.type || item.wtype) || (item.class && item.class.indexOf(target.ctype) === -1)) return null;
    return { name: target.name, level: Number(target.level), slot: target.slot,
        tier: Number(target.tier), ctype: target.ctype };
}

function courierRequestedGearItem(item) {
    if (!item || !item.name) return false;
    return freshCourierRequests(server.region, server.id).some(function (request) {
        var target = courierValidGearRequest(request);
        return target && target.name === item.name;
    });
}

var courierEmptyVisits = {};

function courierRequestStamp(request) {
    if (!courierRequestRecipient(request) || !request.courier) return null;
    var pickupItems = Array.isArray(request.courier.pickupItems) ? request.courier.pickupItems.map(function (item) {
        return JSON.stringify([item && item.name || null, item && item.level || 0,
            item && item.quantity || 1, item && item.disposition || null]);
    }) : [];
    pickupItems.sort();
    return JSON.stringify([courierRequestRecipient(request), request.courier.pickupCount]).slice(0, -1) +
        ",[" + pickupItems.join(",") + "]," + JSON.stringify([request.courier.gearRequest || null, request.courier.freeSlots, request.courier.vitalityElixirCount,
        request.courier.vitalityElixirNeed, request.courier.tomeCount, request.courier.tomeTarget, request.courier.boostersMissing || null, request.courier.potionTrigger,
        request.courier.hpNeeded, request.courier.mpNeeded, request.equipment]).slice(1);
}

function courierRequestBlocked(request) {
    if (!courierRequestRecipient(request) || !request.courier) return false;
    var blocked = courierEmptyVisits[request.name];

    return !mrt.forceCourier && !request.courier.critical && !!blocked &&
        now() < blocked.retryAt && blocked.stamp === courierRequestStamp(request);
}

function courierPickupPending(request) {
    return !!(request && request.courier &&
        (Number(request.courier.pickupCount) > 0 || Number(request.courier.freeSlots) <= 0));
}

/** unload: he is in town with loot, so everything marked Bank is stored before he heads out again, even when there is room. */
async function prepareCourierCapacity(requiredSlots, forced, unload) {
    requiredSlots = Math.max(MERCHANT_CONFIG.courier.minimumPickupFreeSlots,
        Math.min(character.items.length, Math.floor(requiredSlots || 0)));
    if (!forced && courierCapacityBlocked() && !needsInventoryCompounds()) return false;
    merchantCheckpoint();
    queueReturnDeliveries();
    await runInventoryCompounds();
    if (!forced && productionGoalsMet() && inventoryCompoundJobs(true).length &&
        freeSlots() <= MERCHANT_CONFIG.overflow.triggerAtFreeSlots) {
        mrt.courierCapacityBlocked = { inventory: courierInventoryStamp(), compounds: true,
            retryAt: now() + MERCHANT_CONFIG.courier.capacityRetryMs };
        setMerchantStep("Pickup deferred — compounds await funds, supplies or available gold");
        return false;
    }
    if (explicitSellCandidates().length) await doExplicitSell();
    if (unload && MERCHANT_CONFIG.bank.enabled && !bankItemStorageBlocked()) {
        mrt.courierSuppliesHeld = true;
        try { if (hasBankableItems(false)) await doBank(); }
        catch (error) {
            if (error && (error.merchantInterrupted || error.alStopped)) throw error;
            logError("Courier unloading", error);
        } finally { mrt.courierSuppliesHeld = false; }
    }
    if (overflowCandidates().length || freeSlots() < requiredSlots || freeSlots() <= MERCHANT_CONFIG.overflow.triggerAtFreeSlots) {
        await doOverflowCleanup(requiredSlots);
        await runInventoryCompounds();
    }
    if (freeSlots() < requiredSlots && MERCHANT_CONFIG.bank.enabled &&
        !bankItemStorageBlocked() && hasBankableItems(true)) {
        try { await doBank(true); }
        catch (error) {
            if (error && error.merchantInterrupted) throw error;
            logError("Courier capacity", error);
        }
    }
    merchantCheckpoint();
    if (freeSlots() >= requiredSlots) {
        mrt.courierCapacityBlocked = null;
        return true;
    }
    mrt.courierCapacityBlocked = { inventory: courierInventoryStamp(),
        retryAt: now() + MERCHANT_CONFIG.courier.capacityRetryMs };
    setMerchantStep("Pickup deferred — insufficient inventory space after cleanup");
    merchantActivity("courier", "Pickup deferred: only " + freeSlots() +
        " slots free after selling/banking. Waiting for space before another pickup trip.", "warning");
    return false;
}

/** With a full bag he can neither collect nor take anything out of the bank. Then he makes room first, unless somebody is about to run dry. */
function courierTripNeeded() {
    if (!MERCHANT_CONFIG.courier.enabled) return false;
    if (!mrt.forceCourier && now() < mrt.nextCourierAt) return false;
    var warrior = readCourierRequest(MERCHANT_CONFIG.leader);

    if (warrior && (warrior.serverRegion !== server.region || warrior.serverId !== server.id)) return false;
    var courierRegion = warrior ? warrior.serverRegion : server.region;
    var courierServerId = warrior ? warrior.serverId : server.id;

    var requests = freshCourierRequests(courierRegion, courierServerId);
    if (mrt.forceCourier && requests.some(function (r) { return courierServiceableRequest(r); })) return true;
    if (now() < mrt.nextCourierAt) return false;
    if (freeSlots() < 1 && !requests.some(function (request) { return request.courier && request.courier.critical; })) return false;
    return requests.some(function (request) {
        return courierActionableRequest(request) && !courierRequestBlocked(request) &&
            (!courierCapacityBlocked() || courierHasDelivery(request)) && (!!request.courier.trigger || courierPremiumNeeded(request) ||
            !!courierValidGearRequest(request) ||
            (mrt.courierPendingPickups[request.name] && request.courier.pickupCount > 0) ||
            mrt.courierReturnQueue.some(function (entry) {
                var index = resolveReturnItem(entry);
                var item = index >= 0 && character.items[index];
                return entry.member === request.name && courierReturnReady(entry, request) &&
                    item && !item.l && !item.b && !!isUpgradeForMember(request, item);
            }));
    });
}

/**
 * A full member still has work for the courier after one merchant load. Keep
 * those follow-up loads moving without the normal trip cooldown or idle detour.
 */
function courierUrgentPickupPending() {
    if (!MERCHANT_CONFIG.courier.enabled || courierCapacityBlocked()) return false;
    return freshCourierRequests(server.region, server.id).some(function (request) {
        return courierServiceableRequest(request) && !courierRequestBlocked(request) &&
            Number(request.courier.pickupCount) > 0 &&
            (Number(request.courier.freeSlots) <= 10 ||
                !!mrt.courierPendingPickups[request.name]);
    });
}

function requestCourierTrip() {
    mrt.nextCourierAt = 0;
    mrt.forceCourier = true;
    mrt.courierCapacityBlocked = null;
    game_log("Courier trip queued from the merchant dashboard.", "#8eff8e");
    merchantActivity("courier", "Manual courier requested; retrying preparation and visiting available trio members.", "info");
    if (typeof merchantRogueManualCourierRequest === "function") merchantRogueManualCourierRequest();
    mainLoop();
}

function requestMluckPatrol() {
    if (MERCHANT_CONFIG.mluck.enabled === false || !MERCHANT_CONFIG.mluck.patrol ||
        !MERCHANT_CONFIG.mluck.patrol.enabled) {
        game_log("Merchant's Luck patrol is disabled in configuration.", "orange");
        merchantActivity("system", "Manual newbie-area patrol ignored because Merchant's Luck patrol is disabled.", "warning");
        return false;
    }
    if (!merchantMluckPatrolWaypoints().length) {
        game_log("No newbie-area patrol points are available on the current client.", "orange");
        merchantActivity("system", "Manual newbie-area patrol could not start because no patrol points are available.", "warning");
        return false;
    }

    var canStartImmediately = !mrt.busy && !mrt.escapePromise && !mrt.cancelRequested &&
        !character.rip && !hasQueue() && !gatheringChannel();
    if (canStartImmediately && startAction("Mluck patrol", function () {
        return runFiniteTask(runMluckPatrol);
    })) {
        mrt.forceMluckPatrol = false;
        game_log("Starting newbie-area Merchant's Luck patrol from the dashboard.", "#e1c7ff");
        merchantActivity("system", "Manual newbie-area patrol started immediately from the dashboard.", "info");
        return true;
    }

    mrt.forceMluckPatrol = true;
    game_log("Newbie-area Merchant's Luck patrol queued until the active operation finishes.", "#e1c7ff");
    merchantActivity("system", "Manual newbie-area patrol queued until the active operation reaches a safe boundary.", "info");
    mainLoop();
    return true;
}

function merchantWaitingStep() {
    if (mrt.forceCourier) {
        if (!MERCHANT_CONFIG.courier.enabled) return "Courier queued — enable courier in configuration";
        var warrior = readCourierRequest(MERCHANT_CONFIG.leader);
        var rogueStep = typeof merchantRogueWaitingStep === "function" ? merchantRogueWaitingStep() : null;
        if (!warrior) return rogueStep || "Courier queued — waiting for a fresh " + MERCHANT_CONFIG.leader + " status";
        if (warrior.serverRegion !== server.region || warrior.serverId !== server.id) {
            return rogueStep || "Courier queued — waiting to join the trio's server";
        }
        if (!freshCourierRequests(server.region, server.id).some(courierServiceableRequest)) {
            return rogueStep || "Courier queued — waiting for a trio member to become available";
        }
        return "Courier queued — preparing the next visit";
    }
    if (mrt.forceMluckPatrol) return "Mluck patrol queued — waiting for the active game operation to finish";
    if (safeCraftState.pending || craftLedger.pending) {
        return "Crafting awaits confirmation; unrelated loot, supplies and gathering remain available (" + freeSlots() + " slots free)";
    }
    if (courierCapacityBlocked()) return "Pickup waiting for inventory space; Courier retries preparation and forces a visit";
    return "Waiting for the next courier, banking, gathering, or production job";
}

function publishCourierState(phase, currentMember, extra) {
    if (phase !== mrt.courierPhase || (currentMember || null) !== mrt.courierCurrentMember) {
        mrt.courierReceipt = null;
        var steps = {
            planning: "Planning a pickup route for the trio",
            shopping: "Buying potions for the trio",
            rendezvous: "Meeting " + currentMember + " for courier service",
            delivering: "Delivering potions to " + currentMember,
            servicing: "Collecting loot from " + currentMember,
            banking: "Banking loot to make room for the next courier load",
            cleanup: "Sorting and processing collected loot",
            returning: currentMember ? "Returning upgrades to " + currentMember : "Preparing equipment return deliveries",
            changing_server: "Joining the trio's server",
            complete: "Courier route finished",
            interrupted: "Courier route interrupted; returning to the waiting spot"
        };
        if (steps[phase]) setMerchantStep(steps[phase]);
    }
    if (extra && Number.isFinite(extra.hpSent) && Number.isFinite(extra.mpSent)) {
        mrt.courierReceipt = { version: 1, hpSent: extra.hpSent, mpSent: extra.mpSent };
    }
    mrt.courierPhase = phase;
    mrt.courierCurrentMember = currentMember || null;

    var state = {
        merchant: MERCHANT_CONFIG.merchant,
        tripId: mrt.courierTripId,
        phase: phase,
        currentMember: currentMember || null,
        serverRegion: server.region,
        serverId: server.id,
        map: character.map,
        x: character.x,
        y: character.y,
        freeSlots: freeSlots(),
        pickupAllowed: !courierCapacityBlocked() && freeSlots() >= MERCHANT_CONFIG.courier.minimumPickupFreeSlots &&
            !safeCraftAwaitingAck && !(character.q && (character.q.upgrade || character.q.compound)),
        goldReserve: Math.max(0, Math.floor(MERCHANT_CONFIG.courier.goldReserve || 0)),
        pickupExcludedItems: COURIER_NEVER_PICKUP_ITEMS.slice(),
        receipt: mrt.courierReceipt,
        updatedAt: now()
    };
    if (extra) {
        for (var key in extra) state[key] = extra[key];
    }
    set(MERCHANT_CONFIG.courier.stateKey, state);
}

/** States of the fighters the Merchant serves, used to choose his own potions: online ones first, with recent saved states as backup. */
function merchantTeamPotionStates() {
    var team = typeof merchantTrioActiveTeam === "function" ? merchantTrioActiveTeam() :
        (typeof MERCHANT_TEAM !== "undefined" && Array.isArray(MERCHANT_TEAM) ? MERCHANT_TEAM.slice() : []);
    var rogue = typeof merchantRogueMemberName === "function" ? merchantRogueMemberName() : null;
    if (rogue && team.indexOf(rogue) === -1) team.push(rogue);
    var live = [], saved = [];
    team.forEach(function (name) {
        var fresh = typeof readCourierRequest === "function" ? readCourierRequest(name) : null;
        if (fresh && fresh.courier) { live.push(fresh); return; }
        var state = typeof storedCourierRequest === "function" ? storedCourierRequest(name) : null;
        if (state && state.name === name && state.courier) saved.push(state);
    });
    if (!live.length) return saved;
    var cutoff = now() - 24 * 60 * 60 * 1000;
    return live.concat(saved.filter(function (state) { return (Number(state.updatedAt) || 0) >= cutoff; }));
}

/** The potion the Merchant stocks for himself: the large one once every member of his team uses it, else the plain one. */
function merchantPersonalPotion(vital) {
    var large = vital === "hp" ? "hpot1" : "mpot1", small = vital === "hp" ? "hpot0" : "mpot0";
    if (!G.items || !G.items[large]) return small;
    var states = merchantTeamPotionStates();
    if (!states.length) return small;
    var pick = vital === "hp" ? courierHealthPotion : courierManaPotion;
    return states.every(function (state) { return pick(state) === large; }) ? large : small;
}

/** The health potion the Merchant keeps for himself and as his courier buffer. */
function merchantHealthPotion() {
    return merchantPersonalPotion("hp");
}

/** The mana potion the Merchant keeps for himself and as his courier buffer. */
function merchantManaPotion() {
    return merchantPersonalPotion("mp");
}

/** True while at least one fighter the Merchant serves asks for this potion. */
function merchantTeamUsesPotion(itemName) {
    if (itemName !== "hpot0" && itemName !== "hpot1" && itemName !== "mpot0" && itemName !== "mpot1") return false;
    var pick = itemName[0] === "h" ? courierHealthPotion : courierManaPotion;
    return merchantTeamPotionStates().some(function (state) { return pick(state) === itemName; });
}

/** The health potion this member asked for; the need itself is counted the same way for both kinds. */
function courierHealthPotion(request) {
    return request && request.courier && request.courier.hpItem === "hpot1" ? "hpot1" : "hpot0";
}

/** The mana potion this member asked for. */
function courierManaPotion(request) {
    return request && request.courier && request.courier.mpItem === "mpot1" ? "mpot1" : "mpot0";
}

function combinedPotionNeeds(requests) {
    var totals = { hpot0: 0, mpot0: 0, hpot1: 0, mpot1: 0 };
    requests.forEach(function (request) {
        totals[courierHealthPotion(request)] += courierPotionNeedForVisit(request, "hpot0");
        totals[courierManaPotion(request)] += courierPotionNeedForVisit(request, "mpot0");
    });
    return totals;
}

function courierPotionNeedForMember(request, itemName) {
    var courier = request && request.courier;
    if (!courier || courier.potionTrigger !== true) return 0;
    var need = itemName === "hpot0" ? courier.hpNeeded : courier.mpNeeded;
    var otherNeed = itemName === "hpot0" ? courier.mpNeeded : courier.hpNeeded;
    need = Math.max(0, Math.floor(need || 0));
    otherNeed = Math.max(0, Math.floor(otherNeed || 0));
    if (need || !otherNeed) return need;

    var countKey = itemName === "hpot0" ? "hpPotionCount" : "mpPotionCount";
    var count = Number(request[countKey]);
    if (!Number.isFinite(count)) return need;
    var target = itemName === "hpot0" ? MERCHANT_CONFIG.courier.personalHpStock :
        MERCHANT_CONFIG.courier.personalMpStock;
    return Math.max(0, Math.floor(target || 0) - count);
}

var COURIER_POTION_HANDOVER = 100;

/** What he hands over when he is there anyway. Fewer than COURIER_POTION_HANDOVER potions wait, unless they are what he was called for. */
function courierPotionNeedForVisit(request, itemName) {
    var courier = request && request.courier;
    if (!courier) return 0;

    var countKey = itemName === "hpot0" ? "hpPotionCount" : "mpPotionCount";
    var count = Number(request[countKey]);
    if (!Number.isFinite(count)) return courierPotionNeedForMember(request, itemName);
    var target = itemName === "hpot0" ? MERCHANT_CONFIG.courier.personalHpStock :
        MERCHANT_CONFIG.courier.personalMpStock;
    var missing = Math.max(0, Math.floor(target || 0) - count);
    return missing >= COURIER_POTION_HANDOVER ? missing : courierPotionNeedForMember(request, itemName);
}

var COURIER_TOME = "xptome";
var courierTomeRetryAt = 0;

/** Tomes of Protection this fighter lacks. A death then costs a fiftieth of the experience and uses one up. 0 while they cannot be paid for. */
function courierTomeNeed(request) {
    var courier = request && request.courier, price = G.items[COURIER_TOME] && Number(G.items[COURIER_TOME].g);
    var need = courier ? Math.min(5, Math.floor(Number(courier.tomeTarget) - Number(courier.tomeCount))) : 0;
    if (!(need > 0) || !(price > 0)) return 0;
    if (merchantTotalItemQuantity(COURIER_TOME) >= need) return need;
    return now() >= courierTomeRetryAt && character.gold + craftBankGold() - need * price >= MERCHANT_CONFIG.production.reserveGold ? need : 0;
}

var COURIER_BOOSTERS = ["xpbooster", "luckbooster", "goldbooster"];
var courierBoosterHeldUntil = 0;

/** A booster bought for a fighter stays in the bag until it is handed over. */
function courierHoldsBooster(item) {
    return !item.expires && now() < courierBoosterHeldUntil && (COURIER_BOOSTERS.indexOf(item.name) !== -1 || COURIER_ELIXIRS.indexOf(item.name) !== -1 || item.name === "handofmidas");
}

var COURIER_ELIXIRS = ["elixirluck", "pumpkinspice", "cipherdraught"];
var COURIER_ELIXIR_SHOPS = { elixirluck: "wbartender" };

/** The elixir chosen for this fighter, when he is out of it: from the bag, the bank, or the NPC that sells it. Null while there is none to be had. */
function courierElixirNeed(request) {
    var missing = request && request.courier && request.courier.elixirMissing, name = missing && missing.name;
    if (!name || COURIER_ELIXIRS.indexOf(name) === -1 || !G.items[name]) return null;
    var count = Math.max(1, Math.min(10, Math.floor(Number(missing.count) || 1))), stock = craftMaterialStock(name);
    if (stock > 0) return { name: name, count: Math.min(count, stock) };
    return COURIER_ELIXIR_SHOPS[name] && now() >= courierTomeRetryAt &&
        character.gold + craftBankGold() - count * G.items[name].g >= MERCHANT_CONFIG.production.reserveGold ? { name: name, count: count } : null;
}

/** Boosters this fighter is set to carry and lacks. Those that cannot be paid for now are left out. */
function courierBoostersNeeded(request) {
    var missing = request && request.courier && request.courier.boostersMissing;
    return COURIER_BOOSTERS.filter(function (name) {
        var price = G.items[name] && Number(G.items[name].g);
        if (!Array.isArray(missing) || missing.indexOf(name) === -1 || !(price > 0)) return false;
        return merchantSupplyStacks(name).length > 0 || craftMaterialStock(name) > 0 ||
            now() >= courierTomeRetryAt && character.gold + craftBankGold() - price >= MERCHANT_CONFIG.production.reserveGold;
    });
}

var courierGlovesAskedAt = 0;

/** A Hand of Midas from the bag or bank for the leader, who wears it only while he opens chests. One that a storage character holds is asked for. It is never bought. */
function courierGoldGloves(request) {
    if (!(request && request.courier && request.courier.goldGloves) || !G.items.handofmidas) return false;
    if (craftMaterialStock("handofmidas") > 0) return true;
    if (now() - courierGlovesAskedAt > 9 * 60000 && typeof storageNeed === "function") {
        courierGlovesAskedAt = now();
        storageNeed("handofmidas", undefined, 1);
    }
    return false;
}

/** Everything bought for this fighter alone that he lacks: tomes, boosters and his own elixir, as { name: quantity }. */
function courierPremiumNeeds(request) {
    var needs = {}, tomes = courierTomeNeed(request);
    if (tomes) needs[COURIER_TOME] = tomes;
    courierBoostersNeeded(request).forEach(function (name) { needs[name] = 1; });
    var elixir = courierElixirNeed(request);
    if (elixir) needs[elixir.name] = elixir.count;
    if (courierGoldGloves(request)) needs.handofmidas = 1;
    return needs;
}

function courierPremiumNeeded(request) { return Object.keys(courierPremiumNeeds(request)).length > 0; }

var COURIER_VITALITY_ELIXIR_DEFAULT = "hotchocolate";

var COURIER_LEGACY_VITALITY_ELIXIRS = ["elixirvit0"];

function courierVitalityElixirName(request) {
    var courier = request && request.courier;
    var configured = MERCHANT_CONFIG.courier.vitalityElixirName || COURIER_VITALITY_ELIXIR_DEFAULT;
    if (COURIER_LEGACY_VITALITY_ELIXIRS.indexOf(configured) !== -1) configured = COURIER_VITALITY_ELIXIR_DEFAULT;
    return courier && courier.vitalityElixirName === configured ? courier.vitalityElixirName : configured;
}

/** The elixir handed out when there is no Hot Chocolate anywhere (the Elixir of Vitality). null = none configured. */
function courierVitalityFallbackName() {
    var name = MERCHANT_CONFIG.courier.vitalityElixirFallbackName;
    if (name === undefined) name = COURIER_LEGACY_VITALITY_ELIXIRS[0];
    return name && name !== courierVitalityElixirName() ? name : null;
}

/** Only a member whose client publishes the same fallback name drinks it and counts it; an older client would just hand it back on the next visit. */
function courierMemberFallbackName(request) {
    var fallback = courierVitalityFallbackName();
    var courier = request && request.courier;
    return fallback && courier && courier.vitalityElixirFallbackName === fallback ? fallback : null;
}

var courierElixirBankState = { checkedAt: 0 };

function courierBankQuantity(bankData, itemName) {
    var total = 0;
    if (!bankData) return 0;
    Object.keys(bankData).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(bankData[pack])) return;
        bankData[pack].forEach(function (item) {
            if (item && item.name === itemName && !item.l && !item.b) total += itemQty(item);
        });
    });
    return total;
}

/** What the bank held when the Merchant last saw it (the live bank while standing in it, otherwise the saved snapshot). */
function courierVitalityBankStock(itemName) {
    if (!MERCHANT_CONFIG.bank.enabled) return 0;
    return cachedResult("courierElixirBank_" + itemName, 5000, function () {
        var data = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null);
        return courierBankQuantity(data, itemName);
    });
}

function courierVitalityBankProbeDue() {
    if (!MERCHANT_CONFIG.bank.enabled) return false;
    var every = Math.max(60000, Number(MERCHANT_CONFIG.courier.vitalityElixirBankCheckMs) || 30 * 60 * 1000);
    return now() - courierElixirBankState.checkedAt >= every;
}

function courierVitalitySupply(request) {
    var primary = courierVitalityElixirName(request);
    var fallback = courierMemberFallbackName(request);
    var names = fallback ? [primary, fallback] : [primary];
    var inventory = 0, bank = 0;
    names.forEach(function (name) {
        inventory += merchantTotalItemQuantity(name);
        bank += courierVitalityBankStock(name);
    });
    return { inventory: inventory, bank: bank, probe: inventory <= 0 && bank <= 0 && courierVitalityBankProbeDue() };
}

function courierVitalityElixirNeedForMember(request) {
    var courier = request && request.courier;
    if (!courier || courier.vitalityElixirTrigger !== true) return 0;
    var supply = courierVitalitySupply(request);
    if (!(supply.inventory > 0 || supply.bank > 0 || supply.probe)) return 0;
    var need = Number(courier.vitalityElixirNeed);
    if (Number.isFinite(need)) return Math.max(0, Math.floor(need));
    var count = Number(courier.vitalityElixirCount);
    var target = Number(courier.vitalityElixirTarget);
    if (!Number.isFinite(count) || !Number.isFinite(target)) return 0;
    return Math.max(0, Math.floor(target - count));
}

function courierVitalityElixirNeedForVisit(request) {
    var courier = request && request.courier;
    if (!courier) return 0;
    var count = Number(courier.vitalityElixirCount);
    if (courierMemberFallbackName(request)) count += Math.max(0, Number(courier.vitalityElixirFallbackCount) || 0);
    var restockAt = Number(courier.vitalityElixirRestockAt);
    var target = Number(courier.vitalityElixirTarget);
    if (!Number.isFinite(target)) target = Number(MERCHANT_CONFIG.courier.vitalityElixirTarget);
    if (Number.isFinite(count) && Number.isFinite(target)) {
        if (Number.isFinite(restockAt) && count >= restockAt) return 0;
        return Math.max(0, Math.floor(target - count));
    }
    return courierVitalityElixirNeedForMember(request);
}

function merchantServerSwitchRequestClockValid(request, timestamp) {
    return !!(request && typeof request.requestedAt === "number" && Number.isFinite(request.requestedAt) &&
        request.requestedAt > 0 && request.requestedAt <= timestamp &&
        timestamp - request.requestedAt <= MERCHANT_SERVER_SWITCH_MAX_AGE_MS &&
        (request.switchAt === undefined || request.switchAt === null ||
        (typeof request.switchAt === "number" && Number.isFinite(request.switchAt) && request.switchAt >= request.requestedAt)));
}

function merchantServerSwitchRequest() {
    var request = get(MERCHANT_SERVER_SWITCH_KEY);
    if (!request || request.cancelled || !request.commandId || !request.region || !request.id ||
        !merchantServerSwitchRequestClockValid(request, now())) return null;
    return request;
}

function merchantServerSwitchReady() {
    return !character.rip && !mrt.busy && !mrt.escapePromise && !mrt.courierTripId &&
        !mrt.gatheringActive && !gatheringChannel() && !character.stand && !hasQueue();
}

function handleMerchantServerSwitch() {
    var request = merchantServerSwitchRequest();
    if (!request) return false;

    var onTarget = server.region === request.region && server.id === request.id;
    if (!onTarget && character.stand && !mrt.busy && !merchantServerSwitchClosePromise) {
        merchantServerSwitchClosePromise = Promise.resolve(closeStand()).catch(function (error) {
            logError("Close stand before server switch", error, "courier");
        }).then(function () {
            merchantServerSwitchClosePromise = null;
        });
    }

    var ready = onTarget || merchantServerSwitchReady();
    var ack = {
        name: character.name,
        commandId: request.commandId,
        ready: !!ready,
        updatedAt: now()
    };
    var ackKey = merchantServerSwitchAckKey(character.name);
    var previousAck = get(ackKey);
    if (!previousAck || previousAck.commandId !== ack.commandId || previousAck.ready !== ack.ready ||
        now() - merchantServerSwitchAckAt >= 2000) {
        set(ackKey, ack);
        merchantServerSwitchAckAt = ack.updatedAt;
    }

    if (!onTarget && request.switchAt && ready && now() >= request.switchAt &&
        merchantServerSwitchCommandId !== request.commandId) {

        var freshRequest = merchantServerSwitchRequest();
        if (!freshRequest || freshRequest.commandId !== request.commandId ||
            freshRequest.region !== request.region || freshRequest.id !== request.id ||
            freshRequest.switchAt === undefined || freshRequest.switchAt === null || now() < freshRequest.switchAt) {
            return false;
        }
        merchantServerSwitchCommandId = freshRequest.commandId;
        change_server(freshRequest.region, freshRequest.id);
        return true;
    }
    if (onTarget) merchantServerSwitchCommandId = null;

    return !onTarget;
}

function merchantAvailableServers() {
    var result = [];
    try {
        var liveServers = typeof get_servers === "function" ? (get_servers() || []) : [];
        liveServers.forEach(function (entry) {
            if (!entry || !entry.region || !entry.name) return;
            result.push(entry);
        });
    } catch (error) {
        game_log("The live server list is not available yet.", "orange");
    }
    result.sort(function (a, b) {
        var aKey = a.region + " " + a.name;
        var bKey = b.region + " " + b.name;
        return aKey < bKey ? -1 : (aKey > bKey ? 1 : 0);
    });
    return result;
}
