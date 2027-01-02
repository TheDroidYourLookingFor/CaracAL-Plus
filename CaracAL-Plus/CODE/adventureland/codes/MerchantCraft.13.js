var ITEM_SLOT_MAP = {
    helmet: ["helmet"], coat: ["chest"], pants: ["pants"],
    shoes: ["shoes"], gloves: ["gloves"],
    blade: ["mainhand"], bow: ["mainhand"], staff: ["mainhand"],
    sword: ["mainhand"], mace: ["mainhand"], dagger: ["mainhand"],
    spear: ["mainhand"], axe: ["mainhand"],
    hpamulet: ["amulet"], hpbelt: ["belt"],
    ringsj: ["ring1", "ring2"],
    ring1: ["ring1", "ring2"]
};

function slotsForItem(itemName) {
    if (ITEM_SLOT_MAP[itemName]) return ITEM_SLOT_MAP[itemName];
    var def = G.items[itemName];
    if (!def || !def.type) return [];
    if (def.type === "helmet") return ["helmet"];
    if (def.type === "chest") return ["chest"];
    if (def.type === "pants") return ["pants"];
    if (def.type === "shoes") return ["shoes"];
    if (def.type === "gloves") return ["gloves"];
    if (def.type === "weapon") return ["mainhand"];
    if (def.type === "shield" || def.type === "source" || def.type === "quiver" || def.type === "misc_offhand" || def.type === "tome") return ["offhand"];
    if (def.type === "amulet") return ["amulet"];
    if (def.type === "ring") return ["ring1", "ring2"];
    if (def.type === "belt") return ["belt"];
    if (def.type === "earring") return ["earring1", "earring2"];
    if (def.type === "cape") return ["cape"];
    if (def.type === "orb") return ["orb"];
    return [];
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

function merchantCourierItemScore(item) {
    if (!item) return -Infinity;
    var value = computedItemValue(item);
    if (Number.isFinite(value) && value > 0) return value;
    var def = G.items[item.name];
    return (def && Number(def.g)) || 0;
}

/** The member's gear guide for a slot, or null for a class without one. */
function courierPreferredGearForSlot(memberState, slot) {
    var preferred = memberState && memberState.courier && memberState.courier.preferredGear;
    var guide = preferred && preferred[slot];
    return guide && Array.isArray(guide.tiers) && Array.isArray(guide.keep) ? guide : null;
}

function courierGuideHas(guide, item) {
    return !!guide && guide.tiers.some(function (piece) { return piece[0] === item.name; });
}

function courierEmptyItemAllowed(memberState, item, slot) {
    var courier = memberState && memberState.courier;
    var allowed = courier && courier.autoEquipEmptyItems;
    if (Array.isArray(allowed) && allowed.indexOf(item.name) !== -1) return true;
    var preferred = courierPreferredGearForSlot(memberState, slot);
    return courierGuideHas(preferred, item);
}

/**
 * Smart upgrades: the slot where a character wears a lower level of exactly this item. What it wears is what counts, not the preferred gear list.
 * A piece with a stat scroll or title on it is not traded for one without.
 */
function smartUpgradeSlot(state, item) {
    var best = null, bestLevel = Infinity;
    slotsForItem(item.name).forEach(function (slot) {
        if (slot === "mainhand" || slot === "offhand") {
            var guide = courierPreferredGearForSlot(state, slot);
            if (guide && !guide.tiers.length) return;
        }
        var worn = state.equipment && state.equipment[slot];
        if (!worn || worn.name !== item.name || itemLevel(worn) >= itemLevel(item) || itemLevel(worn) >= bestLevel ||
            (worn.stat_type && worn.stat_type !== item.stat_type) || (worn.p && worn.p !== item.p) ||
            !courierItemFitsSlot(item, state, slot)) return;
        best = slot;
        bestLevel = itemLevel(worn);
    });
    return best;
}

var FINISHED_GEAR_MEMORY_MS = 3 * 24 * 3600 * 1000;

function finishedGearKey(item) {
    return [item.name, itemLevel(item), item.stat_type || "", item.p || ""].join("|");
}

/**
 * The finished pieces in the bag that somebody of the account would wear, by what he wore when he was last seen: also when he is in a cave, dead or logged out because
 * another fighter plays. What is on its way to him or already in the bank for him is taken off first.
 */
function finishedGearWanted() {
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null) || {}, planned = {}, wanted = {};
    Object.keys(alTeam().classes || {}).forEach(function (name) {
        var state = name !== character.name && storedCourierRequest(name);
        if (state && state.equipment && state.courier && now() - state.updatedAt < FINISHED_GEAR_MEMORY_MS) planned[name] = Object.assign({}, state, { equipment: Object.assign({}, state.equipment) });
    });
    function give(item) {
        return Object.keys(planned).some(function (name) {
            var slot = isUpgradeForMember(planned[name], item);
            if (slot && slot !== "travelBroom") planned[name].equipment[slot] = item;
            return !!slot;
        });
    }
    mrt.courierReturnQueue.forEach(function (entry) {
        if (planned[entry.member] && !entry.missingSince && character.items[entry.inventoryIndex]) planned[entry.member].equipment[entry.slot] = character.items[entry.inventoryIndex];
    });
    Object.keys(bank).forEach(function (pack) {
        if (/^items\d+$/.test(pack) && Array.isArray(bank[pack])) bank[pack].forEach(function (item) { if (item && itemLevel(item) > 0 && !item.l && !item.b && G.items[item.name]) give(item); });
    });
    character.items.filter(function (item) { return item && itemLevel(item) > 0 && !item.l && !item.b && merchantLootRuleAction(item) === "upgrade" && !merchantUpgradePolicyActive(item) && !reservedForReturn(item); })
        .sort(function (a, b) { return itemLevel(b) - itemLevel(a); }).forEach(function (item) { if (give(item)) wanted[finishedGearKey(item)] = true; });
    return wanted;
}

var FINISHED_GEAR_BANKED_KEY = "droid_merchant_finished_gear_v1";

/** Remembers a piece that went to the bank for somebody, so that it is brought to him later. Other gear in the bank is left alone. */
function finishedGearBanked(key, gone) {
    var noted = Object.assign({}, get(FINISHED_GEAR_BANKED_KEY));
    if (gone) delete noted[key];
    else noted[key] = now();
    Object.keys(noted).forEach(function (old) { if (now() - noted[old] > 14 * 24 * 3600 * 1000) delete noted[old]; });
    set(FINISHED_GEAR_BANKED_KEY, noted);
}

/** True for a finished piece that waits for its wearer. No vendor gets it, the bank keeps it until he can be served. */
function finishedGearWaits(item) {
    return !!item && itemLevel(item) > 0 && merchantLootRuleAction(item) === "upgrade" && !merchantUpgradePolicyActive(item) && !!cachedResult("finishedGearWanted", 10000, finishedGearWanted)[finishedGearKey(item)];
}

/** Any piece of gear counts, also one that is on no upgrade list: a higher level of what somebody wears is always worth bringing. */
function smartUpgradeItem(item) {
    var kind = item && G.items[item.name];
    return !!(kind && (kind.upgrade || kind.compound) && MERCHANT_CONFIG.production.smartUpgrades && merchantItemMetadataReady(item));
}

/**
 * Gear in the bank that is a higher level of what a fighter of the present team wears, or a finished piece that was banked for him, the best first, each for one slot. Three alike that the upgrade list
 * still makes into one of the next level stay where they are.
 */
function bankStepUps() {
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null), found = [], alike = {}, planned = {}, result = [], noted = get(FINISHED_GEAR_BANKED_KEY) || {};
    if (!bank || !MERCHANT_CONFIG.production.smartUpgrades && !Object.keys(noted).length || !MERCHANT_CONFIG.courier.enabled) return result;
    MERCHANT_TEAM.forEach(function (name) {
        var state = readCourierRequest(name);
        if (state && courierServiceableRequest(state) && state.equipment && state.courier && state.courier.autoEquipUpgrades)
            planned[name] = Object.assign({}, state, { equipment: Object.assign({}, state.equipment) });
    });
    mrt.courierReturnQueue.forEach(function (entry) {
        if (planned[entry.member] && !entry.missingSince && character.items[entry.inventoryIndex]) planned[entry.member].equipment[entry.slot] = character.items[entry.inventoryIndex];
    });
    if (!Object.keys(planned).length) return result;
    Object.keys(bank).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(bank[pack])) return;
        bank[pack].forEach(function (item, index) {
            if (!item || item.l || item.b || item.name === "broom" || !smartUpgradeItem(item) && !noted[finishedGearKey(item)]) return;
            found.push({ pack: pack, index: index, item: item });
            alike[item.name + "+" + itemLevel(item)] = (alike[item.name + "+" + itemLevel(item)] || 0) + 1;
        });
    });
    found.sort(function (a, b) { return itemLevel(b.item) - itemLevel(a.item); }).forEach(function (entry) {
        var item = entry.item, rule = G.items[item.name].compound && merchantProductionPolicyActive(item) && merchantProductionRule(item.name, "compound");
        if (rule && alike[item.name + "+" + itemLevel(item)] >= 3 && itemLevel(item) < (Number(rule.maxLevel) || 0)) return;
        var best = null;
        Object.keys(planned).forEach(function (name) {
            var slot = smartUpgradeItem(item) && smartUpgradeSlot(planned[name], item) || noted[finishedGearKey(item)] && isUpgradeForMember(planned[name], item);
            var level = slot && planned[name].equipment[slot] ? itemLevel(planned[name].equipment[slot]) : -1;
            if (slot && (!best || level < best.from)) best = { member: name, slot: slot, from: level };
        });
        if (!best) return;
        planned[best.member].equipment[best.slot] = item;
        result.push(Object.assign(best, { pack: entry.pack, index: entry.index, name: item.name, level: itemLevel(item) }));
    });
    return result;
}

function bankStepUpsDue() {
    return MERCHANT_CONFIG.bank.enabled && now() >= (mrt.nextStepUpAt || 0) && freeSlots() >= 4 && !safeCraftState.pending && !craftLedger.pending &&
        cachedResult("bankStepUps", 5000, function () { return bankStepUps().length > 0; });
}

/** Takes the better pieces out of the bank and reserves each for its wearer. The courier brings them on the next trip and takes the old ones back. */
async function runBankStepUps() {
    var owner = merchantOperationOwner(), taken = 0;
    mrt.nextStepUpAt = now() + 120000;
    await merchantRefreshBank("banking", owner);
    for (var tries = 0; tries < 12 && freeSlots() >= 3; tries++) {
        merchantOperationCheckpoint(owner);
        var next = bankStepUps().filter(function (entry) { return bank_packs[entry.pack] && merchantBankFloorAllowed(bank_packs[entry.pack][0]); })
            .sort(function (a, b) { return Number(bank_packs[b.pack][0] === character.map) - Number(bank_packs[a.pack][0] === character.map); })[0];
        if (!next) break;
        if (bank_packs[next.pack][0] !== character.map) { await merchantVisitSupplyFloor(bank_packs[next.pack][0], owner); continue; }
        var signature = courierItemSignature(character.bank[next.pack][next.index]), before = character.items.slice();
        await merchantAwait("Bank retrieve", bank_retrieve(next.pack, next.index), owner);
        var index = -1;
        for (var until = now() + 2500; index < 0 && now() < until; await sleep(100)) {
            index = character.items.findIndex(function (item, i) { return item && item !== before[i] && courierItemSignature(item) === signature; });
        }
        if (index < 0) throw new Error("The bank did not hand over " + next.name);
        invalidateInventoryCaches();
        mrt.courierReturnQueue.push({ inventoryIndex: index, itemName: next.name, itemLevel: next.level, signature: signature, member: next.member, slot: next.slot, retryAt: 0 });
        persistReturnQueue();
        finishedGearBanked(finishedGearKey(character.items[index]), true);
        merchantActivity("courier", "Took " + next.name + " +" + next.level + " for " + next.member + (next.from < 0 ? "." : ", who wears +" + next.from + "."), "success");
        taken++;
    }
    if (taken) mrt.nextCourierAt = 0;
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    return taken;
}

/** Bag slots production can still improve right now. Those are finished first; null while a craft is being settled. */
function smartUpgradeBusySlots() {
    if (safeCraftState.pending || craftLedger.pending || safeCraftPreviewActive) return null;
    var busy = {};
    if (!MERCHANT_CONFIG.production.enabled) return busy;
    allPendingUpgrades().forEach(function (job) { busy[job.index] = true; });
    inventoryCompoundJobs().forEach(function (job) { job.indexes.forEach(function (index) { busy[index] = true; }); });
    return busy;
}

/** The Merchant's own turn, after the Trio's pieces are reserved. Its hands stay with the broom and tools. */
function smartMerchantUpgrade() {
    if (!MERCHANT_CONFIG.production.smartUpgrades) return null;
    var state = { ctype: character.ctype, level: character.level, equipment: character.slots }, busy;
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!smartUpgradeItem(item) || item.l || item.b || reservedForReturn(item)) continue;
        var slot = smartUpgradeSlot(state, item);
        if (!slot || slot === "mainhand" || slot === "offhand") continue;
        busy = busy === undefined ? smartUpgradeBusySlots() : busy;
        if (busy && !busy[i]) return { index: i, slot: slot, name: item.name, level: itemLevel(item) };
    }
    return null;
}

async function equipSmartMerchantUpgrade(job) {
    var item = character.items[job.index];
    if (!item || item.name !== job.name || itemLevel(item) !== job.level) return;
    var result = await equip(job.index, job.slot);
    if (result && (result.failed || result.success === false)) throw result;
    merchantActivity("production", "Put on " + job.name + " +" + job.level + " in place of a lower one.", "success");
}

function isUpgradeForMember(memberState, itemOrName, itemLvl) {
    if (!memberState || !memberState.equipment || !memberState.courier ||
        !memberState.courier.autoEquipUpgrades) return null;
    var item = typeof itemOrName === "string" ? { name: itemOrName, level: itemLvl || 0 } : itemOrName;
    if (!item) return null;
    if (item.name === "broom" && memberState.ctype === "priest" && memberState.courier &&
        Number.isFinite(memberState.courier.travelBroomLevel)) {
        var plannedBroom = memberState.equipment.travelBroom;
        var currentBroomLevel = Math.max(memberState.courier.travelBroomLevel,
            plannedBroom && plannedBroom.name === "broom" ? itemLevel(plannedBroom) : -1);
        return itemLevel(item) > currentBroomLevel ? "travelBroom" : null;
    }
    var smartSlot = smartUpgradeItem(item) && smartUpgradeSlot(memberState, item);
    if (smartSlot) return smartSlot;
    if (!merchantEquipmentDeliveryAllowed(item)) return null;
    var slots = slotsForItem(item.name);
    var best = null;
    var bestCurrentScore = Infinity;
    for (var s = 0; s < slots.length; s++) {
        var slot = slots[s];
        var preferred = courierPreferredGearForSlot(memberState, slot);

        if (preferred && !courierGuideHas(preferred, item)) continue;
        if (!courierItemFitsSlot(item, memberState, slot)) continue;
        var equipped = memberState.equipment[slot];
        if (!equipped) {
            if (courierEmptyItemAllowed(memberState, item, slot)) return slot;
            continue;
        }
        if (equipped.l || equipped.b || (equipped.p && equipped.p !== item.p) ||
            (equipped.stat_type && equipped.stat_type !== item.stat_type)) continue;
        var candidateScore = merchantCourierItemScore(item);
        var equippedScore = merchantCourierItemScore(equipped);
        var sameItemUpgrade = equipped.name === item.name && equipped.stat_type === item.stat_type &&
            equipped.p === item.p && itemLevel(item) > itemLevel(equipped);
        var better = preferred ? gearGuideBeats(preferred, item, equipped, candidateScore > equippedScore) : candidateScore > equippedScore;
        if ((sameItemUpgrade || better) && equippedScore < bestCurrentScore) {
            best = slot;
            bestCurrentScore = equippedScore;
        }
    }
    return best;
}

function bestMemberForItem(itemOrName, itemLvl, plannedEquipment, trioOnly) {
    var best = null;
    MERCHANT_TEAM.forEach(function (name) {
        var state = readCourierRequest(name);
        if (!courierServiceableRequest(state)) return;
        if (plannedEquipment && plannedEquipment[name]) {
            state = Object.assign({}, state, { equipment: plannedEquipment[name] });
        }
        var slot = isUpgradeForMember(state, itemOrName, itemLvl);
        if (!slot) return;
        var equipped = state.equipment && state.equipment[slot];
        var currentLvl = equipped ? itemLevel(equipped) : -1;
        if (!best || currentLvl < best.currentLvl) best = { member: name, slot: slot, currentLvl: currentLvl };
    });

    var item = typeof itemOrName === "string" ? { name: itemOrName, level: itemLvl || 0 } : itemOrName;
    var merchantRule = item && merchantProductionPolicyActive(item) &&
        (merchantProductionRule(item.name, "upgrade") || merchantProductionRule(item.name, "compound"));
    if (item && !trioOnly && merchantRule) {
        var targetSlots = slotsForItem(item.name);
        var pe = plannedEquipment && plannedEquipment[character.name];
        for (var ms = 0; ms < targetSlots.length; ms++) {
            var mSlot = targetSlots[ms];
            var worn = pe ? pe[mSlot] : character.slots[mSlot];
            if (!worn || worn.name !== item.name || itemLevel(worn) < itemLevel(item)) {
                var wornLvl = worn && worn.name === item.name ? itemLevel(worn) : -1;
                if (!best || wornLvl < best.currentLvl) {
                    best = { member: character.name, slot: mSlot, currentLvl: wornLvl };
                }
            }
        }
    }

    return best ? { member: best.member, slot: best.slot } : null;
}

function findCourierCompoundGroups(ignoreFunding) {
    if (safeCraftState.pending || craftLedger.pending) return [];
    var groups = {};
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!it || it.l || it.b) continue;
        var def = G.items[it.name];
        if (!def || !def.compound) continue;
        if (!merchantProductionPolicyActive(it, "compound")) continue;
        var rule = merchantProductionRule(it.name, "compound");
        if (!rule || itemLevel(it) >= (Number(rule.maxLevel) || 0)) continue;
        var key = craftPropertyKey(it);
        if (!groups[key]) groups[key] = { name: it.name, level: itemLevel(it), indexes: [], rule: rule };
        groups[key].indexes.push(i);
    }
    var result = [];
    for (var k in groups) {
        var group = groups[k];
        while (group.indexes.length >= 3) {
            var indices = group.indexes.splice(0, 3);
            var ingredients = indices.map(function (i) { return character.items[i]; });
            if (MERCHANT_CONFIG.production.smartUpgrades && ingredients.some(reservedForReturn)) continue;
            var plan = craftRuleFor("compound", ingredients, group.rule);
            var scrollName = productionScrollFor("compound", ingredients, plan);
            var minChance = plan.minChance === undefined ? 1 : plan.minChance;
            if (craftRuleBlocked("compound", ingredients, plan)) continue;
            if (!ignoreFunding && !craftFundingPlan([scrollName, plan.offering])) continue;
            if (craftRejection("compound", ingredients, plan.offering, minChance, scrollName)) continue;
            result.push({ name: group.name, level: group.level, indexes: indices, rule: plan, fingerprint: k });
        }
    }
    result.sort(function (a, b) {
        return b.level - a.level || a.name.localeCompare(b.name);
    });
    return result;
}

function findCourierUpgradeItems() {
    var items = [];
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!it || it.l || it.b) continue;
        var def = G.items[it.name];
        if (!def || !def.upgrade) continue;
        if (!merchantProductionPolicyActive(it, "upgrade")) continue;
        var rule = merchantProductionRule(it.name, "upgrade");
        if (!rule || itemLevel(it) >= (Number(rule.maxLevel) || 0)) continue;
        rule = craftRuleFor("upgrade", [it], rule);
        if (craftRuleBlocked("upgrade", [it], rule)) continue;
        var scrollName = productionScrollFor("upgrade", [it], rule);
        var minChance = rule.minChance === undefined ? 1 : rule.minChance;
        if (!craftFundingPlan([scrollName, rule.offering])) continue;
        if (craftRejection("upgrade", [it], rule.offering, minChance, scrollName)) continue;
        items.push({ index: i, name: it.name, level: itemLevel(it), rule: rule, fingerprint: craftPropertyKey(it) });
    }
    return items;
}

async function processCourierCompounds() {
    setMerchantStep("Checking collected accessories for compounds");
    var compounded = 0;
    var maxPasses = 10;
    for (var pass = 0; pass < maxPasses; pass++) {
        var groups = findCourierCompoundGroups();
        if (!groups.length) break;

        var scrollsNeeded = scrollShoppingList([], groups);

        merchantCheckpoint();
        await buyScrollBatch(scrollsNeeded);
        groups = groups.filter(function (group) {
            return craftSuppliesAvailable(character.items[group.indexes[0]], "compound", group.rule.offering, group.rule);
        });
        if (!groups.length) break;

        merchantCheckpoint();
        await goToCraftNpc();

        var beforePass = compounded;
        for (var g = 0; g < groups.length; g++) {
            var group = groups[g];
            setMerchantStep("Compounding collected " + group.name + " +" + group.level);

            var minChance = group.rule.minChance === undefined ? 1 : group.rule.minChance;
            var selection = merchantCraftSelection("compound", group.name, group.level, group.rule.offering, minChance, group.rule, group);
            if (!selection) continue;
            var idxs = selection.indexes;

            var first = character.items[idxs[0]];
            if (!first) continue;
            var scrollName = selection.scrollName;
            var scrollIdx = selection.scrollIndex;

            merchantCheckpoint();
            var offerIdx = selection.offeringIndex;
            if (!merchantCraftSelectionCurrent(selection, "compound", group.name, group.level, group.rule.offering)) continue;
            var preview = await evaluateCraftChance("compound", idxs.slice(0, 3), scrollIdx, offerIdx, minChance);
            if (!preview || !Number.isFinite(preview.chance) || preview.chance < minChance) {
                rememberCraftRejection("compound", idxs.map(function (i) { return character.items[i]; }), group.rule.offering, minChance, preview, scrollName);
                game_log("Skip courier compound " + group.name + " +" + group.level +
                    ": " + ((preview && preview.chance || 0) * 100).toFixed(0) + "% chance.", "gray");
                continue;
            }

            merchantCheckpoint();
            await useProduction();
            merchantCheckpoint();
            if (!merchantCraftSelectionCurrent(selection, "compound", group.name, group.level, group.rule.offering)) continue;
            var result = await fundedCraft("compound", idxs, scrollIdx, offerIdx, preview.intent);
            if (result.deferred) break;
            merchantCheckpoint();
            await waitQueue("compound", 30000);
            if (result.success) compounded++;
            queueReturnDeliveries();
            game_log("Courier compound " + group.name + " +" + group.level +
                (result.success ? " succeeded." : " failed; materials charged."), result.success ? "#00BFFF" : "orange");
        }
        if (compounded === beforePass) break;
    }
    return compounded;
}

async function processCourierUpgrades() {
    setMerchantStep("Checking collected equipment for trio upgrades");
    var upgraded = 0;
    var maxPasses = 5;

    for (var pass = 0; pass < maxPasses; pass++) {
        var candidates = findCourierUpgradeItems();
        if (!candidates.length) break;

        var eligible = [];
        for (var c = 0; c < candidates.length; c++) {
            var cand = candidates[c];
            var candidateItem = character.items[cand.index];
            var target = bestMemberForItem(candidateItem);
            if (!target) {
                var targetNext = bestMemberForItem(Object.assign({}, candidateItem, { level: cand.level + 1 }));
                if (!targetNext) continue;
            }
            eligible.push(cand);
        }
        if (!eligible.length) break;

        var scrollsNeeded = scrollShoppingList(eligible, []);

        merchantCheckpoint();
        await buyScrollBatch(scrollsNeeded);
        eligible = eligible.filter(function (candidate) {
            return craftSuppliesAvailable(character.items[candidate.index], "upgrade", candidate.rule.offering, candidate.rule);
        });
        if (!eligible.length) break;

        merchantCheckpoint();
        await goToCraftNpc();

        var passUpgraded = 0;
        for (var e = 0; e < eligible.length; e++) {
            var picked = eligible[e];

            var minChance = picked.rule.minChance === undefined ? 1 : picked.rule.minChance;
            var selection = merchantCraftSelection("upgrade", picked.name, picked.level, picked.rule.offering, minChance, picked.rule, picked);
            if (!selection) continue;
            var indices = selection.indexes;
            var itemIdx = indices[0];
            var it = character.items[itemIdx];
            if (!it) continue;

            var scrollName = selection.scrollName;
            var scrollIdx = selection.scrollIndex;

            setMerchantStep("Upgrading collected " + picked.name + " +" + picked.level);
            merchantCheckpoint();
            var offerIdx = selection.offeringIndex;
            if (!merchantCraftSelectionCurrent(selection, "upgrade", picked.name, picked.level, picked.rule.offering)) continue;
            var preview = await evaluateCraftChance("upgrade", [itemIdx], scrollIdx, offerIdx, minChance);
            var stacked = await craftStackPrimlings(itemIdx, scrollIdx, offerIdx, minChance, preview);
            if (stacked !== preview) {
                preview = stacked;
                selection = merchantCraftSelection("upgrade", picked.name, picked.level, picked.rule.offering, minChance, picked.rule, picked);
                if (!selection || selection.indexes[0] !== itemIdx) continue;
            }
            if (!preview || !Number.isFinite(preview.chance) || preview.chance < minChance) {
                rememberCraftRejection("upgrade", [it], picked.rule.offering, minChance, preview, scrollName);
                game_log("Skip courier upgrade " + picked.name + " +" + picked.level +
                    ": " + ((preview && preview.chance || 0) * 100).toFixed(0) + "% chance.", "gray");
                continue;
            }

            merchantCheckpoint();
            await useProduction();
            merchantCheckpoint();
            if (!merchantCraftSelectionCurrent(selection, "upgrade", picked.name, picked.level, picked.rule.offering)) continue;
            var result = await fundedCraft("upgrade", [itemIdx], scrollIdx, offerIdx, preview.intent);
            if (result.deferred) break;
            merchantCheckpoint();
            await waitQueue("upgrade", 30000);
            if (result.success) passUpgraded++;
            queueReturnDeliveries();
            game_log("Courier upgrade " + picked.name + (result.success ? " succeeded." :
                " failed; materials charged."), result.success ? "#00BFFF" : "orange");
        }
        upgraded += passUpgraded;
        if (!passUpgraded) break;
    }
    return upgraded;
}

function queueReturnDeliveries() {
    if (!MERCHANT_CONFIG.courier.enabled) return 0;
    reconcileReturnQueue();
    var queued = 0;
    var planned = {}, busy;
    MERCHANT_TEAM.forEach(function (name) {
        var state = readCourierRequest(name);
        if (state) planned[name] = Object.assign({}, state.equipment);
    });
    mrt.courierReturnQueue.forEach(function (entry) {
        if (planned[entry.member] && !entry.missingSince) planned[entry.member][entry.slot] = character.items[entry.inventoryIndex];
    });

    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (isProtectedMerchantItem(item) && !merchantUpgradePolicyActive(item)) continue;
        if (typeof statScrollHolds === "function" && statScrollHolds(item)) continue;
        var finished = merchantEquipmentDeliveryAllowed(item) || !!item && item.name === "broom";
        if (!finished && !smartUpgradeItem(item)) continue;
        var def = G.items[item.name];
        if (!def || (!def.upgrade && !def.compound) || reservedForReturn(item)) continue;
        var target = bestMemberForItem(item, undefined, planned, true);
        if (!target) continue;
        if (!finished) {
            busy = busy === undefined ? smartUpgradeBusySlots() : busy;
            if (!busy || busy[i]) continue;
        }
        mrt.courierReturnQueue.push({ inventoryIndex: i, itemName: item.name,
            itemLevel: itemLevel(item), signature: courierItemSignature(item),
            member: target.member, slot: target.slot, retryAt: 0 });
        planned[target.member][target.slot] = item;
        queued++;
    }
    persistReturnQueue();
    return queued;
}

async function processCourierItems() {
    reconcileMerchantCraft();
    if (safeCraftState.pending || craftLedger.pending) return;
    var queued = queueReturnDeliveries();
    var hasWork = character.items.some(function (item) {
        if (!merchantProductionPolicyActive(item)) return false;
        var def = G.items[item.name];
        if (!def || (!def.compound && !def.upgrade)) return false;
        return merchantUpgradePolicyActive(item);
    });
    if (!hasWork) return;
    publishCourierState("processing", null, { activity: "compound" });
    merchantCheckpoint();
    var compounded = await processCourierCompounds();
    queued += queueReturnDeliveries();
    publishCourierState("processing", null, { activity: "upgrade" });
    merchantCheckpoint();
    var upgraded = await processCourierUpgrades();
    queued += queueReturnDeliveries();
    if (compounded || upgraded || queued) {
        merchantActivity("courier", "Processed " + compounded + " compound(s), " + upgraded +
            " upgrade(s); " + queued + " item(s) reserved for return.", "success");
    }
}

function courierReturnReady(entry, request) {
    if (now() < (entry.retryAt || 0)) return false;
    var c = request && request.courier;

    return !entry.noSpace || !!(c && (c.freeSlots > 0 || c.pickupCount > 0));
}

async function deliverReturnItems(memberName, handoff) {
    if (safeCraftPreviewActive) return 0;
    setMerchantStep("Returning improved equipment to " + memberName);
    reconcileReturnQueue();
    var toDeliver = mrt.courierReturnQueue.filter(function (entry) {
        return entry.member === memberName && courierReturnReady(entry, readCourierRequest(memberName));
    });
    var delivered = 0;
    for (var d = 0; d < toDeliver.length; d++) {
        var entry = toDeliver[d];
        var index = resolveReturnItem(entry);
        var item = index >= 0 && character.items[index];
        var state = readCourierRequest(memberName);
        var player = get_player(memberName);
        if (!item || isPendingCraftItem(item) || item.l || item.b || !courierServiceableRequest(state) ||
            state.serverRegion !== server.region || state.serverId !== server.id ||
            !player || player.rip || player.map !== character.map || player.in !== character.in ||
            distance(character, player) > MERCHANT_CONFIG.courier.serviceRange) {
            entry.retryAt = now() + MERCHANT_CONFIG.courier.tripCooldownMs;
            continue;
        }
        var slot = isUpgradeForMember(state, item);
        if (!slot) {

            mrt.courierReturnQueue = mrt.courierReturnQueue.filter(function (q) { return q !== entry; });
            persistReturnQueue();
            continue;
        }
        try {
            merchantCheckpoint();
            if (await courierSend(memberName, index, item.q || 1, "Return of " + item.name + " to " + memberName) === null) {
                if (handoff) handoff.uncertain = true;
                entry.retryAt = now() + MERCHANT_CONFIG.courier.tripCooldownMs;
                continue;
            }
            mrt.courierReturnQueue = mrt.courierReturnQueue.filter(function (q) { return q !== entry; });
            persistReturnQueue();
            delivered++;
            game_log("Sent " + item.name + " +" + itemLevel(item) + " to " + memberName + ".", "#00FF7F");
            if (handoff) courierRecordSent(handoff, state, item, slot);
        } catch (error) {
            entry.retryAt = now() + MERCHANT_CONFIG.courier.tripCooldownMs;
            logError("Return delivery to " + memberName, error);
            if (errMsg(error) === "send_no_space") { entry.noSpace = true; break; }
        }
    }
    persistReturnQueue();
    return delivered;
}

function merchantCraftSelectionHold(kind, name, level, reason, details) {
    mrt.craftSelectionHold = {
        kind: kind, name: name, level: level, reason: reason,
        details: details || {}, observedAt: now()
    };
}

function merchantCraftSelectionClear() { mrt.craftSelectionHold = null; }

function merchantCraftSelection(kind, name, level, offering, minChance, rule, job) {
    var indexes = eligibleCraftIndices(kind, name, level, offering, minChance, rule, job);
    var expected = kind === "compound" ? 3 : 1;
    if (indexes.length < expected) {
        merchantCraftSelectionHold(kind, name, level, "required_materials_unavailable", {
            expected: expected, selected: indexes.length
        });
        return null;
    }
    indexes = indexes.slice(0, expected);
    var seen = {}, identities = [];
    for (var i = 0; i < indexes.length; i++) {
        var index = indexes[i], item = character.items[index];
        if (!Number.isInteger(index) || index < 0 || index >= character.items.length ||
            seen[index] || !item || item.l || item.b || item.name !== name ||
            (level !== undefined && itemLevel(item) !== level)) {
            merchantCraftSelectionHold(kind, name, level, "stale_inventory_slot", { index: index });
            return null;
        }
        seen[index] = true;
        identities.push(craftItemIdentity(item));
    }
    if (kind === "compound" && new Set(indexes.map(function (index) { return craftPropertyKey(character.items[index]); })).size !== 1) {
        merchantCraftSelectionHold(kind, name, level, "stale_inventory_materials", { indexes: indexes.slice() });
        return null;
    }
    var scrollName = productionScrollFor(kind, [character.items[indexes[0]]], rule);
    var scrollIndex = findItem(scrollName, undefined, true);
    var offeringIndex = offering ? findItem(offering, undefined, true) : undefined;
    if (scrollIndex === -1 || (offering && offeringIndex === -1)) {
        merchantCraftSelectionHold(kind, name, level, "required_materials_stale", {
            scroll: scrollName, offering: offering || null
        });
        return null;
    }
    var materialIndexes = [scrollIndex];
    if (offeringIndex !== undefined) materialIndexes.push(offeringIndex);
    var materialIdentities = [];
    for (var m = 0; m < materialIndexes.length; m++) {
        var materialIndex = materialIndexes[m];
        var material = character.items[materialIndex];
        if (!Number.isInteger(materialIndex) || materialIndex < 0 || materialIndex >= character.items.length ||
            seen[materialIndex] || !material || material.l || material.b) {
            merchantCraftSelectionHold(kind, name, level, "stale_required_material_slot", {
                index: materialIndex, material: m === 0 ? scrollName : offering
            });
            return null;
        }
        seen[materialIndex] = true;
        materialIdentities.push(craftItemIdentity(material));
    }
    merchantCraftSelectionClear();
    return { indexes: indexes, identities: identities, scrollName: scrollName,
        scrollIndex: scrollIndex, offeringIndex: offeringIndex, materialIdentities: materialIdentities };
}

function merchantCraftSelectionCurrent(selection, kind, name, level, offering) {
    var expected = kind === "compound" ? 3 : 1;
    if (!selection || !Array.isArray(selection.indexes) || !Array.isArray(selection.identities) ||
        !Array.isArray(selection.materialIdentities) || selection.indexes.length !== expected ||
        selection.identities.length !== expected || !selection.materialIdentities.length) {
        merchantCraftSelectionHold(kind, name, level, "stale_selection", {
            expected: expected, indexes: selection && selection.indexes || null
        });
        return false;
    }
    for (var i = 0; i < selection.indexes.length; i++) {
        var item = character.items[selection.indexes[i]];
        if (!item || item.l || item.b || item.name !== name ||
            (level !== undefined && itemLevel(item) !== level) ||
            craftItemIdentity(item) !== selection.identities[i]) {
            merchantCraftSelectionHold(kind, name, level, "stale_inventory_slot", { index: selection.indexes[i] });
            return false;
        }
    }
    var scroll = character.items[selection.scrollIndex];
    var offer = selection.offeringIndex === undefined ? null : character.items[selection.offeringIndex];
    if (!scroll || scroll.l || scroll.b || scroll.name !== selection.scrollName ||
        craftItemIdentity(scroll) !== selection.materialIdentities[0] ||
        (offering && (!offer || offer.l || offer.b || offer.name !== offering ||
            craftItemIdentity(offer) !== selection.materialIdentities[1]))) {
        merchantCraftSelectionHold(kind, name, level, "stale_required_materials", {
            scroll: selection.scrollName, offering: offering || null
        });
        return false;
    }
    return true;
}

function productionStatus() {
    if (!productionGoalsMet()) return { label: "Waiting", detail: "Production disabled or goals unmet" };
    if (craftLedger.pending) return { label: "Paused", detail: "Reconcile pending craft transaction" };
    var compounds = inventoryCompoundJobs();
    if (compounds.length || allPendingUpgrades().length || nextExchange()) {
        if (character.gold <= MERCHANT_CONFIG.production.reserveGold)
            return { label: "Waiting", detail: "Gold reserve protected" };
        return { label: "Ready", detail: compounds.length ? compounds.length + " compound group(s) first" : "Upgrades or exchanges queued" };
    }
    if (inventoryCompoundJobs(true).length || allPendingUpgrades(true).length)
        return { label: "Waiting", detail: "Needs more gold above the production reserve" };
    var deferred = activeCraftDeferral();
    return deferred ? { label: "Deferred", detail: deferred.reason } :
        { label: "Idle", detail: "No eligible production items" };
}

async function runInventoryCompounds() {
    if (!productionGoalsMet()) return;
    setMerchantStep("Combining inventory before the next pickup");
    queueReturnDeliveries();
    try {

        for (var pass = 0; pass < character.items.length; pass++) {
            merchantCheckpoint();
            var jobs = inventoryCompoundJobs();
            if (!jobs.length) {
                if (!inventoryCompoundJobs(true).length ||
                    freeSlots() > MERCHANT_CONFIG.overflow.triggerAtFreeSlots) break;
                var beforeGold = character.gold;

                await doOverflowCleanup(undefined, 1);
                if (character.gold <= beforeGold) break;
                continue;
            }
            var before = courierInventoryStamp();
            var shopping = scrollShoppingList([], jobs);
            var needsNewStack = Object.keys(shopping).some(function (name) {
                return findItem(name, undefined, true) === -1;
            });
            if (!freeSlots() && needsNewStack) {
                if (!(await doOverflowCleanup(undefined, 1))) break;
            }
            await buyScrollBatch(shopping);
            jobs = inventoryCompoundJobs().filter(function (job) {
                return craftSuppliesAvailable(character.items[job.indexes[0]], "compound", job.rule.offering, job.rule);
            });
            if (!jobs.length) break;
            await goToCraftNpc();
            await runCompoundBatch(jobs);
            queueReturnDeliveries();
            if (before === courierInventoryStamp()) break;
        }
    } finally {
        mrt.lastCompoundCheck = now();
        mrt.compoundCheckStamp = inventoryProductionStamp();
    }
}

async function runBatchedProduction() {
    setMerchantStep("Checking inventory for upgrades, compounds, and exchanges");
    queueReturnDeliveries();
    var totalUpgraded = 0;
    var totalCompounded = 0;

    var maxPasses = 5, absent = {};
    for (var pass = 0; pass < maxPasses; pass++) {
        var upgradeJobs = allPendingUpgrades();
        var compoundJobs = allPendingCompounds();
        if (!upgradeJobs.length && !compoundJobs.length) break;

        var scrollList = scrollShoppingList(upgradeJobs, compoundJobs);
        merchantCheckpoint();
        await buyScrollBatch(scrollList, compoundJobs.length ? null : absent);
        upgradeJobs = upgradeJobs.filter(function (job) {
            return craftSuppliesAvailable(character.items[job.index], "upgrade", job.rule.offering, job.rule);
        });
        compoundJobs = compoundJobs.filter(function (job) {
            return craftSuppliesAvailable(character.items[job.indexes[0]], "compound", job.rule.offering, job.rule);
        });
        if (!upgradeJobs.length && !compoundJobs.length) break;

        merchantCheckpoint();
        await goToCraftNpc();

        merchantCheckpoint();
        var compounded = await runCompoundBatch(compoundJobs);
        merchantCheckpoint();
        var upgraded = await runUpgradeBatch(upgradeJobs);
        totalUpgraded += upgraded;
        totalCompounded += compounded;
        queueReturnDeliveries();

        if (!upgraded && !compounded) break;
    }

    queueReturnDeliveries();

    var exchanged = 0;
    var exJob;
    while ((exJob = nextExchange())) {
        merchantCheckpoint();
        await doExchange(exJob);
        exchanged++;
        if (exchanged >= 20) break;
    }

    if (totalUpgraded || totalCompounded || exchanged) {
        var summary = [];
        if (totalUpgraded) summary.push(totalUpgraded + " upgrade(s)");
        if (totalCompounded) summary.push(totalCompounded + " compound(s)");
        if (exchanged) summary.push(exchanged + " exchange(s)");
        game_log("Production batch done: " + summary.join(", ") + ".", "#00BFFF");
        merchantActivity("production", "Batch: " + summary.join(", ") + ".", "success");
    }
}
