/**
 * Native route completion can precede the server's final movement update.
 * Require a quiet position window before a gathering skill consumes its cast.
 */
async function waitForGatheringArrival() {
    var settleMs = Math.max(250, Math.min(2000, Number(MERCHANT_CONFIG.gathering.castSettleMs) || 1000));
    var deadline = now() + 5000 + settleMs;
    var quietSince = now();
    var lastX = character.real_x === undefined ? character.x : character.real_x;
    var lastY = character.real_y === undefined ? character.y : character.real_y;
    var lastMap = character.map;
    while (now() < deadline) {
        merchantCheckpoint();
        if (checkMerchantEmergency()) return false;
        var x = character.real_x === undefined ? character.x : character.real_x;
        var y = character.real_y === undefined ? character.y : character.real_y;
        if (smart.moving || is_moving(character) || character.map !== lastMap || x !== lastX || y !== lastY) quietSince = now();
        lastX = x; lastY = y; lastMap = character.map;
        if (now() - quietSince >= settleMs) return true;
        await sleep(50);
    }
    throw new Error("Gathering arrival did not settle");
}

var FISHING_RODS = ["goldrod", "slimerod", "rod"];

var PICKAXES = ["goldpickaxe", "pickaxe"];

function hasToolEquipped(toolList) {
    if (!character.slots.mainhand) return false;
    return toolList.indexOf(character.slots.mainhand.name) !== -1;
}

function hasToolAnywhere(toolList) {
    if (hasToolEquipped(toolList)) return true;
    for (var t = 0; t < toolList.length; t++) {
        if (findItem(toolList[t]) !== -1) return true;
    }
    return false;
}

/** Every gathering tool that is neither worn nor carried. */
function missingGatheringTools() {
    if (!MERCHANT_CONFIG.tools.enabled || !G.craft) return [];
    return [
        { skill: "fishing", names: FISHING_RODS, preferred: MERCHANT_CONFIG.tools.fishingTool },
        { skill: "mining", names: PICKAXES, preferred: MERCHANT_CONFIG.tools.miningTool }
    ].filter(function (tool) { return !hasToolAnywhere(tool.names); }).map(function (tool) {
        var name = G.craft[tool.preferred] ? tool.preferred : tool.names[tool.names.length - 1];
        return { skill: tool.skill, name: name, names: tool.names };
    }).filter(function (tool) { return !!G.craft[tool.name]; });
}

function toolMaintenanceNeeded() {
    return now() - mrt.lastToolCheck >= MERCHANT_CONFIG.tools.checkEveryMs &&
        character.gold >= (MERCHANT_CONFIG.tools.minimumGold || 0) && missingGatheringTools().length > 0;
}

/** What the recipes of these tools need beyond what is carried: item name -> total to have. */
function toolIngredientsNeeded(tools) {
    var total = {};
    tools.forEach(function (tool) {
        G.craft[tool.name].items.forEach(function (part) { total[part[1]] = (total[part[1]] || 0) + (part[0] || 1); });
    });
    Object.keys(total).forEach(function (name) { if (quantity(name) >= total[name]) delete total[name]; });
    return total;
}

function toolIngredientVendor(itemName) {
    var ids = Object.keys(G.npcs || {}).filter(function (id) {
        return Array.isArray(G.npcs[id].items) && G.npcs[id].items.indexOf(itemName) !== -1;
    }).sort(function (a, b) { return (b === "basics") - (a === "basics"); });
    for (var i = 0; i < ids.length; i++) {
        var location = find_npc(ids[i]);
        if (location) return { id: ids[i], location: location };
    }
    return null;
}

/**
 * Bank first (spare tools, then materials such as spider silk), then the vendor for what is still
 * missing, then Leo. Nothing can be bought or crafted from inside the bank.
 */
async function runToolMaintenance() {
    mrt.lastToolCheck = now();
    var tools = missingGatheringTools();
    if (!tools.length) return false;
    if (MERCHANT_CONFIG.bank.enabled) {
        await merchantRefreshBank("gathering");
        for (var t = 0; t < tools.length; t++) {
            for (var n = 0; n < tools[t].names.length; n++) {
                var spare = tools[t].names[n];
                if (!merchantFindBankStack(spare) || !(await merchantBankTake(spare, 1, "gathering"))) continue;
                merchantActivity("gathering", "Took a spare " + spare + " out of the bank.", "success");
                break;
            }
        }
        invalidateInventoryCaches();
        tools = missingGatheringTools();
        if (!tools.length) return true;
        await merchantFetchBankItems(toolIngredientsNeeded(tools), "gathering");
        invalidateInventoryCaches();
    }
    if (typeof auto_craft !== "function") {
        merchantActivity("gathering", "Tool replacement needed, but auto_craft is unavailable.", "warning");
        return false;
    }

    tools = tools.filter(function (tool) {
        var lacking = Object.keys(toolIngredientsNeeded([tool])).filter(function (part) { return !toolIngredientVendor(part); });
        if (lacking.length) merchantActivity("gathering", "Cannot craft a replacement " + tool.name + " yet; missing " + lacking.join(", ") + ". Looking again in half an hour.", "warning");
        return !lacking.length;
    });
    if (!tools.length) { mrt.lastToolCheck = now() + 1800000 - MERCHANT_CONFIG.tools.checkEveryMs; return false; }

    var needed = toolIngredientsNeeded(tools);
    for (var name in needed) {
        var vendor = toolIngredientVendor(name);
        if (!vendor) continue;
        setMerchantStep("Buying " + name + " for a replacement tool");
        await merchantGoNpc(vendor.location, vendor.id);
        merchantCheckpoint();
        try {
            await merchantAwait("Buying " + name, buy(name, needed[name] - quantity(name)));
        } catch (error) {
            if (error && (error.merchantInterrupted || error.alStopped)) throw error;
            logError("Buying " + name + " for a replacement tool", error, "gathering");
        }
        var until = now() + 3000;
        while (quantity(name) < needed[name] && now() < until) await sleep(100);
        invalidateInventoryCaches();
    }

    var crafted = 0;
    for (var c = 0; c < tools.length; c++) {
        var tool = tools[c];
        var short = Object.keys(toolIngredientsNeeded([tool]));
        if (short.length) {
            merchantActivity("gathering", "Cannot craft a replacement " + tool.name + " yet; missing " + short.join(", ") + ".", "warning");
            continue;
        }
        var craftsman = find_npc("craftsman");
        if (craftsman) await merchantGoNpc(craftsman, "craftsman");
        merchantCheckpoint();
        setMerchantStep("Crafting replacement " + tool.name);
        var result = await Promise.resolve(auto_craft(tool.name));
        if (result && (result.failed || result.success === false)) throw result;
        var deadline = now() + 3000;
        while (!hasToolAnywhere(tool.names) && now() < deadline) await sleep(100);
        invalidateInventoryCaches();
        crafted++;
        merchantActivity("gathering", "Crafted a replacement " + tool.name + " for " + tool.skill + ".", "success");
    }
    return crafted > 0;
}

function salvageCandidate() {
    var config = MERCHANT_CONFIG.salvage;
    if (!config.enabled || !config.rules) return null;
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        var rule = item && config.rules[item.name];
        var definition = merchantSalvageDefinition(item);
        if (!item || !rule || !definition || item.l || item.b || isProtectedMerchantItem(item)) continue;
        if (rule.maxLevel !== undefined && itemLevel(item) > rule.maxLevel) continue;
        if (rule.minLevel !== undefined && itemLevel(item) < rule.minLevel) continue;
        var recovered = merchantRecoveredValue(item, definition);
        var minimum = Math.max(config.minimumRecoveredValue || 0, rule.minimumRecoveredValue || 0);
        if (recovered < minimum) continue;
        var ratio = computedItemValue(item) > 0 ? recovered / computedItemValue(item) : Infinity;
        if (ratio < (rule.minimumProfitRatio || config.minimumProfitRatio || 0)) continue;
        return { index: i, item: item, rule: rule, recovered: recovered };
    }
    return null;
}

function salvageNeeded() {
    return !!salvageCandidate() && now() - mrt.lastSalvageCheck >= MERCHANT_CONFIG.salvage.checkEveryMs;
}

async function runSalvage() {
    var candidate = salvageCandidate();
    mrt.lastSalvageCheck = now();
    if (!candidate) return false;
    if (typeof dismantle !== "function") {
        merchantActivity("inventory", "Salvage rule matched, but dismantle is unavailable.", "warning");
        return false;
    }
    var dest = find_npc("dismantler");
    if (!dest) {
        merchantActivity("inventory", "Could not locate the dismantler for " + candidate.item.name + ".", "warning");
        return false;
    }
    await merchantGoNpc(dest, "craftsman");
    merchantCheckpoint();
    var before = merchantInventorySnapshot();
    var result = await Promise.resolve(dismantle(candidate.index));
    if (result && (result.failed || result.success === false)) throw result;
    if (!merchantInventoryChanged(before)) {
        merchantActivity("inventory", "Dismantle request for " + candidate.item.name + " was not confirmed.", "warning");
        return false;
    }
    merchantActivity("inventory", "Dismantled " + candidate.item.name + " for approximately " +
        candidate.recovered.toLocaleString() + " gold in recovered materials.", "success");
    return true;
}

/** The boosters switched on for the Merchant himself. All are off unless the user ticks them. */
function merchantBoostersWanted() {
    var config = MERCHANT_CONFIG.booster || {};
    return COURIER_BOOSTERS.filter(function (name) { return config[name] === true; });
}

/** A booster he uses or is about to start: it is never banked, sold or delivered. */
function merchantOwnBooster(item) {
    return !!item && COURIER_BOOSTERS.indexOf(item.name) !== -1 && (!!item.expires || merchantBoostersWanted().indexOf(item.name) !== -1);
}

function merchantBoosterSlot(test) {
    return character.items.findIndex(function (item) { return !!item && !item.l && !item.b && COURIER_BOOSTERS.indexOf(item.name) !== -1 && test(item); });
}

/** A booster of his own that is not wanted any more and can become another one. Those bought for a fighter are left alone. */
function merchantSpareBooster(wanted) {
    return merchantBoosterSlot(function (item) { return wanted.indexOf(item.name) === -1 && !courierHoldsBooster(item); });
}

/** Turns a booster that is not wanted into one that is, and starts the 30 days of a new one. */
async function manageBooster() {
    var wanted = merchantBoostersWanted();
    if (!wanted.length || character.rip || now() - mrt.lastBoosterCheck < 5000) return false;
    mrt.lastBoosterCheck = now();
    for (var name of wanted) {
        var slot = merchantBoosterSlot(function (item) { return item.name === name; }), spare = slot >= 0 ? -1 : merchantSpareBooster(wanted);
        if (spare < 0 && (slot < 0 || character.items[slot].expires)) continue;
        mrt.lastBoosterCheck = now() + 60000;
        var result = await Promise.resolve(spare >= 0 ? shift(spare, name) : activate(slot));
        if (result && (result.failed || result.success === false)) throw result;
        merchantActivity("survival", (spare >= 0 ? "Switched to " : "Activated ") + G.items[name].name + ".", "success");
        return true;
    }
    return false;
}

/** Boosters he is set to use and neither has nor can make from another one, as a request like those of the fighters. */
function merchantBoosterRequest() {
    var wanted = merchantBoostersWanted();
    if (!wanted.length || merchantSpareBooster(wanted) >= 0) return null;
    var request = { courier: { boostersMissing: wanted.filter(function (name) { return merchantBoosterSlot(function (item) { return item.name === name; }) < 0; }) } };
    return courierBoostersNeeded(request).length ? request : null;
}

function merchantBoosterDue() {
    return now() - (mrt.lastBoosterTrip || 0) > 300000 && freeSlots() >= 1 && !!merchantBoosterRequest();
}

/** Gets his own boosters out of the bank or from the premium shop. */
async function runMerchantBooster() {
    mrt.lastBoosterTrip = now();
    var request = merchantBoosterRequest();
    if (request) await courierBuyPremium([request], merchantOperationOwner());
}

function gatheringSkill() {
    var pref = MERCHANT_CONFIG.gathering.preferredSkill;
    var skills = ["fishing", "mining"];
    var best = null;
    var bestWaiting = true;
    var bestScore = Infinity;
    skills.forEach(function (skill) {
        if (skill !== "fishing" && skill !== "mining") return;
        var definition = G.skills[skill];
        if (!definition || character.level < (definition.level || 0)) return;
        var mpCost = Math.max(0, (definition.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
        if (character.mp < mpCost || !hasToolAnywhere(skill === "fishing" ? FISHING_RODS : PICKAXES)) return;
        var wait = gatheringCooldownMs(skill);
        var spot = gatheringSpot(skill);
        var travelSeconds = !spot ? 0 : (spot.map === character.map ?
            distance(character, spot) / Math.max(1, character.speed || 40) : 60);
        var priorities = MERCHANT_CONFIG.gathering.priorities || {};
        var priority = Math.max(0.1, Number(priorities[skill]) || 1);

        var waiting = wait > 0;
        var score = (wait + (travelSeconds + 15) * 1000) / priority;
        var preferred = skill === pref;
        var bestPreferred = best === pref;
        if (!best || (bestWaiting && !waiting) || (waiting === bestWaiting &&
            ((!waiting && preferred && !bestPreferred) ||
            ((waiting || preferred === bestPreferred) && score < bestScore)))) {
            bestScore = score;
            bestWaiting = waiting;
            best = skill;
        }
    });
    return best;
}

function gatheringSpot(skill) {
    if (skill === "fishing" && MERCHANT_CONFIG.gathering.fishingSpot) {
        return MERCHANT_CONFIG.gathering.fishingSpot;
    }
    if (skill === "mining" && MERCHANT_CONFIG.gathering.miningSpot) {
        return MERCHANT_CONFIG.gathering.miningSpot;
    }

    return null;
}

function isGatheringToolItem(item) {
    return !!item && (FISHING_RODS.indexOf(item.name) !== -1 || PICKAXES.indexOf(item.name) !== -1);
}

function findStowedOffhandIndex(stowed) {
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (item && item.name === stowed.name && itemLevel(item) === stowed.level) return i;
    }
    return -1;
}

var STOWED_OFFHAND_KEY = alStorageKey(character.name, "Merchant", "stowedOffhand");

/** Remembers the piece that makes room for a rod or pickaxe, also over a restart in the middle of fishing. Null once it is worn again or gone. */
function noteStowedOffhand(piece) {
    mrt.stowedOffhand = piece;
    set(STOWED_OFFHAND_KEY, piece ? { name: piece.name, level: piece.level, at: now() } : null);
}

/** After a start: what was put away up to a day ago and is not back in his hand yet. */
function recallStowedOffhand() {
    if (mrt.stowedOffhand !== undefined) return mrt.stowedOffhand;
    var saved = get(STOWED_OFFHAND_KEY);
    return mrt.stowedOffhand = saved && saved.name && now() - saved.at < 24 * 3600 * 1000 && !(character.slots && character.slots.offhand) ? saved : null;
}

/**
 * Rods and pickaxes are two-handed for merchants, so any offhand item makes equip() fail with
 * cant_equip. Move the offhand item to the inventory first and remember it so it can be restored.
 */
async function stowOffhandForTool() {
    var offhand = character.slots && character.slots.offhand;
    if (!offhand) return true;
    if (freeSlots() < 1) return false;
    noteStowedOffhand({ name: offhand.name, level: itemLevel(offhand) });
    merchantCheckpoint();
    setMerchantStep("Stowing " + offhand.name + " so the two-handed gathering tool can be used");
    var result = await Promise.resolve(unequip("offhand"));
    if (result && (result.failed || result.success === false)) {
        noteStowedOffhand(null);
        throw result;
    }
    var deadline = now() + 2000;
    while (character.slots.offhand && now() < deadline) {
        merchantCheckpoint();
        await sleep(50);
    }
    if (character.slots.offhand) {
        noteStowedOffhand(null);
        return false;
    }
    return true;
}

/** Never throws: this runs from a finally block after every gathering attempt. */
async function restoreStowedOffhand() {
    var stowed = mrt.stowedOffhand;
    if (!stowed) return;
    try {
        mrt.lastMovementBroomAttemptAt = now();
        if (character.rip || gatheringChannel() || threatNearby()) return;
        if (character.slots.offhand) { noteStowedOffhand(null); return; }
        var index = findStowedOffhandIndex(stowed);
        if (index === -1) {
            noteStowedOffhand(null);
            merchantActivity("gathering", "Could not find the stowed " + stowed.name + " to re-equip.", "warning");
            return;
        }
        if (isGatheringToolItem(character.slots.mainhand)) {
            await Promise.resolve(unequip("mainhand"));
            var toolDeadline = now() + 2000;
            while (character.slots.mainhand && now() < toolDeadline) await sleep(50);
            if (character.slots.mainhand) return;
            index = findStowedOffhandIndex(stowed);
            if (index === -1) { noteStowedOffhand(null); return; }
        }
        await Promise.resolve(equip(index, "offhand"));
        var offDeadline = now() + 2000;
        while (!character.slots.offhand && now() < offDeadline) await sleep(50);
        if (character.slots.offhand) {
            noteStowedOffhand(null);
            merchantActivity("gathering", "Restored " + stowed.name + " to the offhand slot.", "info");
        }
    } catch (error) {
        logError("Offhand restore", error);
    }
}

async function equipTool(skill) {
    var toolList = skill === "fishing" ? FISHING_RODS : PICKAXES;
    if (gatheringChannel()) return false;

    if (hasToolEquipped(toolList)) return true;

    for (var t = 0; t < toolList.length; t++) {
        var idx = findItem(toolList[t]);
        if (idx !== -1) {
            merchantCheckpoint();
            setMerchantStep("Equipping " + toolList[t] + " for " + skill);
            if (!(await stowOffhandForTool())) throw new Error("Could not free the offhand slot for the " + toolList[t]);
            idx = findItem(toolList[t]);
            if (idx === -1) throw new Error("Lost track of the " + toolList[t] + " while freeing the offhand slot");
            var equipResult = await Promise.resolve(equip(idx, "mainhand"));
            if (equipResult && (equipResult.failed || equipResult.success === false)) throw equipResult;

            var deadline = now() + 2000;
            while (!hasToolEquipped(toolList) && now() < deadline) {
                merchantCheckpoint();
                await sleep(50);
            }
            return hasToolEquipped(toolList);
        }
    }
    return false;
}

function gatheringChannel() {
    if (character.c && character.c.fishing) return "fishing";
    if (character.c && character.c.mining) return "mining";
    return null;
}

/** The server has answered, so the cast is over, although the client goes on showing it until the next full update. */
function gatheringCastOver(skill) {
    if (character.c) delete character.c[skill];
}

function gatheringCooldownMs(skill) {
    var gameDeadline = parent.next_skill && parent.next_skill[skill];
    var gameRemaining = gameDeadline ? Math.max(0, Number(gameDeadline) - now()) : 0;
    return Math.max(mrt.nextGatherAt[skill] - now(), gameRemaining,
        is_on_cooldown(skill) ? MERCHANT_CONFIG.gathering.cooldownSafetyMs : 0, 0);
}

function gatheringFinished(skill, result) {

    if (result && result.found === true) {
        var definition = G.skills[skill] || {};

        mrt.nextGatherAt[skill] = Math.max(mrt.nextGatherAt[skill],
            now() + (definition.reuse_cooldown || definition.cooldown || 0));
        return true;
    }
    return false;
}

async function waitForGatheringChannel(skill, observeUntil) {

    var observed = false;
    var clearSince = null;
    var channelTimeoutMs = Math.max(5000, Number(MERCHANT_CONFIG.gathering.channelTimeoutMs) || 30000);
    var channelDeadline = Math.max(Number(observeUntil) || 0, now()) + channelTimeoutMs;
    mrt.gatheringActive = true;
    try {
        while (!character.rip) {
            if (now() >= channelDeadline) {
                throw new Error("Gathering channel timed out: " + skill);
            }
            var channel = gatheringChannel();
            if (channel) {
                observed = true;
                clearSince = null;
                setMerchantStep(channel === "fishing" ? "Fishing — waiting for the cast to finish" :
                    "Mining — waiting for the attempt to finish");
            } else if (observed || now() >= observeUntil) {

                if (clearSince === null) clearSince = now();
                if (now() - clearSince >= MERCHANT_CONFIG.gathering.castSettleMs) break;
            } else {
                setMerchantStep("Waiting for " + skill + " cast confirmation");
            }
            if (threatNearby()) { checkMerchantEmergency(); return; }
            merchantCheckpoint();
            await sleep(250);
        }
    } finally {
        mrt.gatheringActive = false;
        mrt.nextGatherAt[skill] = Math.max(mrt.nextGatherAt[skill], now() + MERCHANT_CONFIG.gathering.castSettleMs);
    }
}

async function returnAfterGathering() {
    var idle = MERCHANT_CONFIG.idle;
    if (!idle || !idle.returnAfterTasks || character.rip || mrt.cancelRequested ||
        mrt.escapePromise || gatheringChannel()) return;
    if (checkMerchantEmergency()) return;
    await wearMovementBroom();
    if (mrt.forceCourier || mrt.forceBank || mrt.pendingDelivery || courierTripNeeded()) return;
    try {
        if (idle.townAfterGathering && character.map === idle.map && distance(character, idle) > 400) {
            await closeStand();
            merchantCheckpoint();
            setMerchantStep("Gathering finished — using Town skill");
            try {
                var result = await merchantCastTown("Gathering finished — using Town skill");
                if (result && (result.failed || result.success === false)) throw result;
            } catch (error) {
                logError("Gathering return", "Town skill failed: " + errMsg(error));
            }
        }
        merchantCheckpoint();

        await returnToIdleAfterTask(false);
    } catch (error) {
        if (!error || !error.merchantInterrupted) logError("Gathering return", error);
    }
}

function movementBroomEquipped() {
    var mainhand = character.slots && character.slots.mainhand;
    return !!(mainhand && mainhand.name === "broom");
}

/** The best broom in the inventory. */
function movementBroomIndex() {
    var best = -1;
    character.items.forEach(function (item, index) {
        if (item && item.name === "broom" && (best === -1 || itemLevel(item) > itemLevel(character.items[best]))) best = index;
    });
    return best;
}

/** Configured offhand item name to wear while moving with the broom, or empty string. */
function movementOffhandName() {
    return String((MERCHANT_CONFIG.gathering && MERCHANT_CONFIG.gathering.travelOffhand) || "").trim();
}

/** True when no movement offhand is configured or the configured item is already worn in offhand. */
function movementOffhandEquipped() {
    var wanted = movementOffhandName();
    if (!wanted) return true;
    var offhand = character.slots && character.slots.offhand;
    return !!(offhand && offhand.name === wanted);
}

/** The highest-level copy of the configured movement offhand in inventory, or -1. */
function movementOffhandIndex() {
    var wanted = movementOffhandName();
    if (!wanted) return -1;
    var main = character.slots && character.slots.mainhand;
    var mainDef = main && G.items && G.items[main.name];
    var merchantClass = G.classes && G.classes.merchant;
    var def = G.items && G.items[wanted];
    if (!def || !merchantClass || !merchantClass.offhand || isGatheringToolItem(main) ||
        !Object.prototype.hasOwnProperty.call(merchantClass.offhand, def.wtype || def.type) ||
        (def.class && def.class.indexOf("merchant") < 0) || def.level > character.level ||
        (mainDef && Object.prototype.hasOwnProperty.call(merchantClass.doublehand || {}, mainDef.wtype || mainDef.type))) return -1;
    var best = -1;
    character.items.forEach(function (item, index) {
        if (item && item.name === wanted && (best === -1 || itemLevel(item) > itemLevel(character.items[best]))) best = index;
    });
    return best;
}

/** Equips the configured movement offhand when the main hand is not holding a two-handed tool. */
async function wearMovementOffhand() {
    if (character.rip || mrt.gatheringActive || gatheringChannel() || movementOffhandEquipped()) return;
    var index = movementOffhandIndex();
    if (index === -1) return;
    try {
        merchantCheckpoint();
        mrt.lastMovementBroomAttemptAt = now();
        setMerchantStep("Equipping +" + itemLevel(character.items[index]) + " " + movementOffhandName() + " in offhand");
        var result = await Promise.resolve(equip(index, "offhand"));
        if (result && (result.failed || result.success === false || result.ok === false)) throw result;
        var deadline = now() + 2000;
        while (!movementOffhandEquipped() && now() < deadline) {
            merchantCheckpoint();
            if (mrt.gatheringActive || gatheringChannel()) return;
            await sleep(50);
        }
    } catch (error) {
        if (!error || !(error.merchantInterrupted || error.alStopped)) logError("Movement offhand", error);
    }
}

/** Back on the broom and configured offhand before any walk. Never throws: without them the walk is only slower. */
async function wearMovementBroom() {
    if (character.rip) return;
    if (!movementBroomEquipped() && movementBroomIndex() !== -1) {
        try {
            await equipMovementBroom();
        } catch (error) {
            if (!error || !(error.merchantInterrupted || error.alStopped)) logError("Movement broom", error);
        }
    }
    if (recallStowedOffhand() && !mrt.gatheringActive) await restoreStowedOffhand();
    await wearMovementOffhand();
}

function movementBroomEquipNeeded() {
    if (character.rip || mrt.gatheringActive || gatheringChannel() || now() - (mrt.lastMovementBroomAttemptAt || 0) < 5000) return false;
    return (!movementBroomEquipped() && movementBroomIndex() !== -1) || !!recallStowedOffhand() && !character.slots.offhand ||
        (!movementOffhandEquipped() && movementOffhandIndex() !== -1);
}

async function equipMovementBroom() {
    if (mrt.gatheringActive || gatheringChannel() || movementBroomEquipped()) return false;
    var index = movementBroomIndex();
    if (index === -1) return false;
    merchantCheckpoint();
    mrt.lastMovementBroomAttemptAt = now();
    setMerchantStep("Equipping +" + itemLevel(character.items[index]) + " broom for movement");
    var result = await Promise.resolve(equip(index, "mainhand"));
    if (result && (result.failed || result.success === false || result.ok === false)) throw result;

    var deadline = now() + 2000;
    while (!movementBroomEquipped() && now() < deadline) {
        merchantCheckpoint();
        if (mrt.gatheringActive || gatheringChannel()) return false;
        await sleep(50);
    }
    if (!movementBroomEquipped()) throw new Error("The movement broom did not equip in the main hand");
    return true;
}

async function doGathering(selectedSkill) {
    var finished = false;
    try {
        finished = await doGatheringInner(selectedSkill);
    } finally {
        await wearMovementBroom();
        await restoreStowedOffhand();
    }
    var skill = selectedSkill || gatheringSkill();
    if (finished || !skill || gatheringCooldownMs(skill) > 30000) await returnAfterGathering();
}

function gatherEquipBackoff(skill) {
    mrt.equipFailures = (mrt.equipFailures || 0) + 1;
    var wait = Math.min(600000, 15000 * Math.pow(2, Math.min(6, mrt.equipFailures - 1)));
    mrt.nextGatherAt[skill] = now() + wait;
    setMerchantStep("Waiting for the " + skill + " tool to equip; retry in " + merchantFormatDuration(wait));
}

async function doGatheringInner(selectedSkill) {
    if (!MERCHANT_CONFIG.gathering.enabled) return;
    var skill = selectedSkill || gatheringSkill();
    if (!skill) return;
    if (gatheringChannel() || gatheringCooldownMs(skill) > 0) return;
    setMerchantStep("Preparing for " + skill);

    var toolList = skill === "fishing" ? FISHING_RODS : PICKAXES;
    if (!hasToolAnywhere(toolList)) return;

    if (courierTripNeeded() || needsOverflowCleanup() || mrt.pendingDelivery || needsBank() ||
        freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots) return;

    var spot = gatheringSpot(skill);
    if (spot && (character.map !== spot.map || distance(character, spot) > 10)) {
        merchantCheckpoint();
        try {
            await merchantGo(spot);
        } catch (error) {
            mrt.nextGatherAt[skill] = now() + MERCHANT_CONFIG.gathering.retryDelayMs;
            throw error;
        }
    }
    if (skill === "mining" && spot) {

        try {
            merchantCheckpoint();
            if (character.map !== spot.map) throw new Error("Could not reach the mining map");
            if (distance(character, spot) > 3) {
                if (!can_move_to(spot.x, spot.y)) throw new Error("Could not reach the mining spot");
                await smart_move({ map: spot.map, x: spot.x, y: spot.y });
            }
            var approachDeadline = now() + 5000;
            while (character.map === spot.map && (distance(character, spot) > 3 || is_moving(character)) &&
                now() < approachDeadline) {
                if (checkMerchantEmergency()) return;
                merchantCheckpoint();
                await sleep(50);
            }
            merchantCheckpoint();
            if (character.map !== spot.map || distance(character, spot) > 3 || is_moving(character)) {
                throw new Error("Could not settle at the mining spot");
            }
        } catch (error) {
            mrt.nextGatherAt[skill] = now() + MERCHANT_CONFIG.gathering.retryDelayMs;
            throw error;
        }
    }

    merchantCheckpoint();
    var toolReady = false;
    try {
        toolReady = await equipTool(skill);
    } catch (error) {
        if (error && (error.merchantInterrupted || error.alStopped)) throw error;
        if (!mrt.equipFailures) logError(skill + " tool", error);
        gatherEquipBackoff(skill);
        return;
    }
    if (!toolReady) {
        gatherEquipBackoff(skill);
        return;
    }
    mrt.equipFailures = 0;

    var sessionFinished = false;
    var attemptedCast = false;
    mrt.gatheringActive = true;
    try {
        while (true) {
            if (!(await waitForGatheringArrival())) return;
            if (!MERCHANT_CONFIG.gathering.enabled || character.rip || threatNearby() ||
                freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots ||
                gatheringChannel() || gatheringCooldownMs(skill) > 0 ||
                !hasToolEquipped(toolList) || smart.moving || is_moving(character)) return;
            if (attemptedCast && (mrt.forceCourier || mrt.forceBank || mrt.pendingDelivery ||
                freshCourierRequests(server.region, server.id).some(function (r) {
                    return courierServiceableRequest(r) && r.courier.critical &&
                        (r.courier.hpNeeded || r.courier.mpNeeded);
                }))) return;
            var definition = G.skills[skill] || {};
            var mpCost = Math.max(0, (definition.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
            if (character.mp < mpCost) return;
            var startedAt = now();
            setMerchantStep(skill === "fishing" ? "Casting the fishing rod" : "Starting a mining attempt");
            try {
                merchantCheckpoint();
                attemptedCast = true;
                var result = await use_skill(skill);
                mrt.gatherFailures[skill] = 0;
                mrt.nextGatherAt[skill] = 0;
                var observeUntil = startedAt + (definition.duration_max || 15000) + MERCHANT_CONFIG.gathering.castSettleMs;

                if (result && typeof result.found === "boolean") {
                    observeUntil = now();
                    gatheringCastOver(skill);
                }
                merchantCheckpoint();
                await waitForGatheringChannel(skill, observeUntil);
                sessionFinished = gatheringFinished(skill, result);
            } catch (e) {
                var msg = errMsg(e);
                mrt.gatherFailures[skill]++;
                var serverWait = e && Number.isFinite(e.ms) ? Math.max(0, e.ms) : 0;
                var retryWait = Math.min(60000, MERCHANT_CONFIG.gathering.retryDelayMs *
                    Math.pow(2, Math.min(5, mrt.gatherFailures[skill] - 1)));
                mrt.nextGatherAt[skill] = now() + Math.max(serverWait, retryWait) + MERCHANT_CONFIG.gathering.cooldownSafetyMs;
                setMerchantStep(skill + " waiting: " + msg + "; retry in " + merchantFormatDuration(mrt.nextGatherAt[skill] - now()));
                if (!/^(fishing_fail|mining_fail|fishing_none|mining_none|timeout|not_ready|cooldown|in_progress)$/i.test(msg)) logError(skill, e);
                merchantCheckpoint();
                if (/^(fishing|mining)_(none|fail)$/i.test(msg)) gatheringCastOver(skill);
                if (gatheringChannel()) {
                    await waitForGatheringChannel(skill, 0);
                    sessionFinished = gatheringFinished(skill);
                }
            }
            if (sessionFinished) break;

            if (mrt.gatherFailures[skill]) break;
            merchantCheckpoint();
            setMerchantStep("No find yet — staying here to retry " + skill);
            await sleep(Math.max(250, gatheringCooldownMs(skill)));
            merchantCheckpoint();
            mrt.gatheringActive = true;
        }
    } finally {
        mrt.gatheringActive = false;
        mrt.lastGatherAttempt = now();
    }
    return sessionFinished;
}
