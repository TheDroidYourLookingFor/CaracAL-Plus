async function buyConsumable(name, count, npcId) {
    var missing = Math.max(0, count - quantity(name));
    if (!missing) return true;
    var def = G.items[name];
    var cost = def && def.g ? def.g * missing : Infinity;
    if (!goldAvailable(cost) || craftLedger.pending) return false;
    setMerchantStep("Buying " + missing + " × " + name);
    merchantCheckpoint();
    await merchantGoNpc(find_npc(npcId), npcId);
    merchantCheckpoint();
    await buyCraftingConsumable(name, missing);
    return quantity(name) >= count;
}

async function useProduction() {

    if (character.s && (character.s.massproductionpp || character.s.massproduction)) return false;
    if (skillOk("massproductionpp")) {
        merchantCheckpoint();
        await merchantAwait("Mass Production++", use_skill("massproductionpp"));
        return true;
    } else if (skillOk("massproduction")) {
        merchantCheckpoint();
        await merchantAwait("Mass Production", use_skill("massproduction"));
        return true;
    }
    return false;
}

async function useExchangeBoost() {
    if (character.s && (character.s.massexchangepp || character.s.massexchange)) return false;
    if (skillOk("massexchangepp")) {
        merchantCheckpoint();
        await merchantAwait("Mass Exchange++", use_skill("massexchangepp"));
        return true;
    } else if (skillOk("massexchange")) {
        merchantCheckpoint();
        await merchantAwait("Mass Exchange", use_skill("massexchange"));
        return true;
    }
    return false;
}

async function goToCraftNpc() {
    var destination = find_npc("newupgrade");
    if (!destination) throw new Error("Crafting NPC unavailable");

    merchantCheckpoint();
    await merchantGoNpc(destination, "newupgrade");
}

function merchantProductionJobAllowed(kind, items, rule, ignoreFunding) {
    var production = MERCHANT_CONFIG.production;
    if (!production || !production.enabled || !rule || !Array.isArray(items)) return false;
    if (kind !== "upgrade" && kind !== "compound") return false;
    if ((kind === "compound" && items.length !== 3) || (kind === "upgrade" && items.length !== 1)) return false;

    var minimumGold = Number(production.minimumGold);
    if (!Number.isInteger(minimumGold) || minimumGold < 0 ||
        !Number.isFinite(Number(character.gold)) || Number(character.gold) < minimumGold) return false;
    var minimumLevel = Number(production.minimumLevel);
    if (!Number.isInteger(minimumLevel) || minimumLevel < 0 ||
        !Number.isFinite(Number(character.level)) || Number(character.level) < minimumLevel) return false;

    if (merchantProductionRule(rule.name, kind) !== (rule.source || rule) || !Number.isInteger(Number(rule.maxLevel))) return false;
    var maxLevel = Number(rule.maxLevel);
    if (maxLevel <= 0) return false;
    var minChance = rule.minChance === undefined ? 1 : Number(rule.minChance);
    if (!Number.isFinite(minChance) || minChance < 0 || minChance > 1) return false;
    var higherScrollAt = rule.higherScrollAt === undefined ? 0 : Number(rule.higherScrollAt);
    if (!Number.isFinite(higherScrollAt) || higherScrollAt < 0 || higherScrollAt > 100) return false;
    var expectedLevel = null;
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var definition = item && G.items[item.name];
        var level = itemLevel(item);
        if (!item || item.name !== rule.name || item.l || item.b || !definition || !definition[kind] ||
            !Number.isInteger(level) || level < 0 || level >= maxLevel) return false;
        if (expectedLevel === null) expectedLevel = level;
        if (level !== expectedLevel) return false;
    }

    if (craftRuleBlocked(kind, items, rule)) return false;
    var scrollName = productionScrollFor(kind, items, rule);
    var scroll = scrollName && G.items[scrollName];
    var expectedScrollType = kind === "compound" ? "cscroll" : "uscroll";
    if (!scroll || scroll.type !== expectedScrollType || !Number.isFinite(scroll.g) || scroll.g <= 0) return false;
    if (rule.offering && (!G.items[rule.offering] || G.items[rule.offering].type !== "offering" ||
        !Number.isFinite(G.items[rule.offering].g) || G.items[rule.offering].g <= 0)) return false;
    if (!ignoreFunding && !craftFundingPlan([scrollName, rule.offering])) return false;
    return true;
}

function allPendingUpgrades(ignoreFunding) {
    if (safeCraftState.pending || craftLedger.pending) return [];
    var rules = MERCHANT_CONFIG.production.upgradeRules;
    var jobs = [];

    var invIndex = rebuildInventoryIndex();
    var protectedSet = rebuildProtectedSlotsSet();
    for (var r = 0; r < rules.length; r++) {
        var rule = rules[r];
        var slots = invIndex[rule.name];
        if (!slots) continue;
        for (var si = 0; si < slots.length; si++) {
            var i = slots[si];
            var it = character.items[i];
            if (!it || (protectedSet.has(i) && !merchantUpgradePolicyActive(it))) continue;
            if (!merchantProductionPolicyActive(it, "upgrade") || itemLevel(it) >= rule.maxLevel ||
                MERCHANT_CONFIG.production.smartUpgrades && reservedForReturn(it)) continue;
            var plan = craftRuleFor("upgrade", [it], rule);
            if (!merchantProductionJobAllowed("upgrade", [it], plan, ignoreFunding)) continue;
            var scrollName = productionScrollFor("upgrade", [it], plan);
            if (craftRejection("upgrade", [it], plan.offering, plan.minChance === undefined ? 1 : plan.minChance, scrollName)) continue;
            jobs.push({ rule: plan, index: i, name: it.name, level: itemLevel(it), fingerprint: craftPropertyKey(it) });
        }
    }

    jobs.sort(function (a, b) { return a.level - b.level; });
    return jobs;
}

function allPendingCompounds(ignoreFunding) {
    if (safeCraftState.pending || craftLedger.pending) return [];
    var rules = MERCHANT_CONFIG.production.compoundRules;
    var jobs = [];
    var invIndex = rebuildInventoryIndex();
    for (var r = 0; r < rules.length; r++) {
        var rule = rules[r];
        if (!invIndex[rule.name] || invIndex[rule.name].length < 3) continue;
        if (!merchantProductionPolicyActive(rule.name, "compound")) continue;
        var goalsChecked = false;
        for (var lvl = 0; lvl < rule.maxLevel; lvl++) {
            var items = findItems(rule.name, lvl);
            if (items.length < 3) continue;
            if (!goalsChecked && allEquipmentGoalsMet(rule.name, rule.maxLevel)) break;
            goalsChecked = true;
            for (var indexes of matchingCraftGroups(items)) {
                var ingredients = indexes.map(function (i) { return character.items[i]; });
                if (MERCHANT_CONFIG.production.smartUpgrades && ingredients.some(reservedForReturn)) continue;
                var plan = craftRuleFor("compound", ingredients, rule);
                if (!merchantProductionJobAllowed("compound", ingredients, plan, ignoreFunding)) continue;
                var scrollName = productionScrollFor("compound", ingredients, plan);
                if (craftRejection("compound", ingredients, plan.offering, plan.minChance === undefined ? 1 : plan.minChance, scrollName)) continue;
                jobs.push({ rule: plan, level: lvl, indexes: indexes, fingerprint: craftPropertyKey(ingredients[0]) });
            }
        }
    }

    jobs.sort(function (a, b) {
        return b.level - a.level || String(a.rule.name).localeCompare(String(b.rule.name));
    });
    return jobs;
}

function nextExchange() {
    if (safeCraftState.pending || safeCraftPreviewActive) return null;
    var list = MERCHANT_CONFIG.production.exchangeItems;
    for (var n = 0; n < list.length; n++) {
        var name = list[n];
        var def = G.items[name];
        if (!def || !def.e) continue;
        for (var i = 0; i < character.items.length; i++) {
            var it = character.items[i];
            if (!it || it.name !== name || it.l || it.b ||
                (isProtectedMerchantItem(it) && !merchantUpgradePolicyActive(it))) continue;
            if (itemQty(it) >= def.e) return { index: i, definition: def };
        }
    }
    return null;
}

function nextUpgrade() { return allPendingUpgrades(true)[0] || null; }

function nextCompound() { return allPendingCompounds(true)[0] || null; }

async function doExchange(job) {
    var exchangeItem = character.items[job.index];
    setMerchantStep("Exchanging " + (exchangeItem ? exchangeItem.name : "an inventory item"));
    var dest = find_npc(job.definition.quest || "exchange") || find_npc("exchange");
    if (!dest) throw new Error("No exchange NPC found");
    merchantCheckpoint();
    await merchantGoNpc(dest, job.definition.quest || "exchange");
    merchantCheckpoint();
    await readyExchangeBoost();
    merchantCheckpoint();
    var index = character.items.findIndex(function (item) { return item && exchangeItem && item.name === exchangeItem.name && itemLevel(item) === itemLevel(exchangeItem) && !item.l && !item.b && itemQty(item) >= job.definition.e; });
    if (index < 0) return;
    await merchantAwait("Exchange", exchange(index));
}

/** Scrolls and offerings these jobs use up. buyScrollBatch takes both from the bank, and buys only scrolls. */
function scrollShoppingList(upgradeJobs, compoundJobs) {
    var needed = {};
    upgradeJobs.concat(compoundJobs).forEach(function (job) {
        if (job.rule.offering) needed[job.rule.offering] = (needed[job.rule.offering] || 0) + 1;
    });
    for (var i = 0; i < upgradeJobs.length; i++) {
        var it = character.items[upgradeJobs[i].index];
        if (!it) continue;
        var sn = productionScrollFor("upgrade", [it], upgradeJobs[i].rule);
        needed[sn] = (needed[sn] || 0) + 1;
        var extra = craftPrimlingsNeeded(it, sn, upgradeJobs[i].rule.offering, upgradeJobs[i].rule.minChance === undefined ? 1 : upgradeJobs[i].rule.minChance);
        if (extra) needed[CRAFT_PRIMLING] += extra;
    }
    for (var i = 0; i < compoundJobs.length; i++) {
        var first = character.items[compoundJobs[i].indexes[0]];
        if (!first) continue;
        var sn = productionScrollFor("compound", [first, character.items[compoundJobs[i].indexes[1]], character.items[compoundJobs[i].indexes[2]]], compoundJobs[i].rule);
        needed[sn] = (needed[sn] || 0) + 1;
    }
    var required = {}, spare = {};
    upgradeJobs.map(function (job) { return { rule: job.rule, item: character.items[job.index] }; }).concat(compoundJobs.map(function (job) {
        return { rule: job.rule, item: character.items[job.indexes[0]] };
    })).forEach(function (job) {
        var scroll = job.item && job.rule.source && job.rule.scroll;
        if (scroll === "cscroll2") (item_grade(job.item) < 2 ? spare : required)[scroll] = ((item_grade(job.item) < 2 ? spare : required)[scroll] || 0) + 1;
    });
    var stockOnly = {};
    Object.keys(spare).forEach(function (scroll) {
        var must = required[scroll] || 0;
        needed[scroll] = must + Math.min(spare[scroll], Math.max(0, craftMaterialStock(scroll) - must));
        if (!must) stockOnly[scroll] = true;
    });
    Object.defineProperty(needed, "stockOnly", { value: stockOnly });
    var reserved = {};
    upgradeJobs.forEach(function (job) { reserved[job.index] = true; });
    compoundJobs.forEach(function (job) { job.indexes.forEach(function (index) { reserved[index] = true; }); });
    Object.defineProperty(needed, "reserved", { value: reserved });
    return needed;
}

/**
 * He is about to go into the bank for scrolls: pieces that the results in the bag will need come out, and what belongs there goes in.
 * The elixirs for a courier trip stay in the bag.
 */
async function merchantUnloadOnTheWay(scrollList) {
    var owner = merchantOperationOwner();
    await merchantOperationAwait(merchantRefreshBank("production", owner), owner);
    await merchantTakeBankCrafts(owner, "compound");
    var held = mrt.courierSuppliesHeld;
    mrt.courierSuppliesHeld = true;
    try { await merchantBankFirst(scrollList); mrt.unloadedAt = now(); } finally { mrt.courierSuppliesHeld = held; }
}

/** `absent` remembers for one batch what the bank does not have, so that the next pass goes straight to the shop. */
async function buyScrollBatch(scrollList, absent) {
    if (craftLedger.pending) return false;
    setMerchantStep("Preparing scrolls for upgrades and compounds");

    var bankNeeds = {};
    for (var name in scrollList) {
        var missing = Math.max(0, scrollList[name] - merchantTotalItemQuantity(name));
        if (name && missing) bankNeeds[name] = scrollList[name];
    }
    var known = absent && Object.keys(bankNeeds).every(function (needed) { return absent[needed] && !craftIsRareScroll(needed); });
    if (Object.keys(bankNeeds).length && MERCHANT_CONFIG.bank.enabled && !known) {
        try {
            await merchantUnloadOnTheWay(scrollList);
            await merchantFetchBankItems(bankNeeds, "production");
            merchantCheckpoint();
            if (!character.bank) return false;
            for (var itemName in bankNeeds) {
                if (merchantTotalItemQuantity(itemName) < bankNeeds[itemName] && merchantFindBankStack(itemName)) return false;
                if (absent && !merchantFindBankStack(itemName)) absent[itemName] = true;
            }
        } catch (error) {
            logError("Bank scroll retrieval", error, "production");
            merchantActivity("production", "Could not check the bank for scrolls; delaying vendor purchases until the bank check succeeds.", "warning");
            throw error;
        }
        for (var offeringName in bankNeeds) {
            if (G.items[offeringName] && G.items[offeringName].type === "offering" && !merchantTotalItemQuantity(offeringName))
                craftOfferingRetryAt[offeringName] = now() + MERCHANT_CONFIG.production.rejectedChanceRetryMs;
        }
    }

    var rareCost = 0;
    for (var rareName in scrollList) {
        if (craftIsRareScroll(rareName) && !(scrollList.stockOnly || {})[rareName] && G.items[rareName])
            rareCost += Math.max(0, scrollList[rareName] - merchantTotalItemQuantity(rareName)) * G.items[rareName].g;
    }
    var shortfall = rareCost && character.bank ? Math.min(Math.floor(Number(character.bank.gold) || 0), rareCost + MERCHANT_CONFIG.production.reserveGold - character.gold) : 0;
    if (shortfall > 0) {
        merchantCheckpoint();
        await merchantAwait("Bank withdraw", bank_withdraw(shortfall));
        await sleep(400);
        merchantActivity("banking", "Withdrew " + shortfall.toLocaleString() + " gold from the bank for Rare scrolls.", "info");
    }

    var purchases = {};
    var budget = Math.max(0, character.gold - MERCHANT_CONFIG.production.reserveGold);
    for (var name in scrollList) {
        var def = G.items[name];
        var missing = Math.max(0, scrollList[name] - merchantTotalItemQuantity(name));
        if (!missing || !def || !def.g || def.type === "offering" || (scrollList.stockOnly || {})[name]) continue;
        var count = Math.min(missing, Math.floor(budget / def.g));
        if (count <= 0) continue;
        purchases[name] = count;
        budget -= count * def.g;
    }
    if (!Object.keys(purchases).length) return true;

    merchantCheckpoint();
    await merchantGoNpc(find_npc("scrolls"), "scrolls");
    for (var name in purchases) {
        merchantCheckpoint();
        if (craftLedger.pending || safeCraftState.pending) return false;

        var count = Math.min(purchases[name], Math.max(0, scrollList[name] - merchantTotalItemQuantity(name)),
            Math.floor(Math.max(0, character.gold - MERCHANT_CONFIG.production.reserveGold) / G.items[name].g));
        if (count <= 0) continue;
        if (!freeSlots() && findItem(name, undefined, true) === -1) continue;
        setMerchantStep("Buying " + count + " × " + name);
        merchantCheckpoint();
        await buyCraftingConsumable(name, count);
    }
    return true;
}

async function runUpgradeBatch(jobs) {
    var upgraded = 0;
    for (var j = 0; j < jobs.length; j++) {
        var job = jobs[j];
        setMerchantStep("Upgrading " + job.name + " +" + job.level + " — item " + (j + 1) + "/" + jobs.length);

        var minChance = job.rule.minChance === undefined ? 1 : job.rule.minChance;
        var eligible = eligibleCraftIndices("upgrade", job.name, job.level, job.rule.offering, minChance, job.rule, job);
        if (!eligible.length) continue;
        var itemIdx = eligible[0];
        var it = character.items[itemIdx];
        if (!it || !merchantProductionJobAllowed("upgrade", [it], job.rule, false)) continue;

        var scrollName = productionScrollFor("upgrade", [it], job.rule);
        var scrollIdx = findItem(scrollName, undefined, true);
        if (scrollIdx === -1) break;

        var offerIdx = job.rule.offering ? findItem(job.rule.offering, undefined, true) : undefined;
        if (job.rule.offering && offerIdx === -1) continue;

        merchantCheckpoint();
        var preview = await evaluateCraftChance("upgrade", [itemIdx], scrollIdx, offerIdx, minChance);
        preview = await craftStackPrimlings(itemIdx, scrollIdx, offerIdx, minChance, preview);
        if (!preview || !Number.isFinite(preview.chance) || preview.chance < minChance) {
            rememberCraftRejection("upgrade", [it], job.rule.offering, minChance, preview, scrollName);
            game_log("Skip upgrade " + job.name + " +" + job.level + ": " +
                ((preview && preview.chance || 0) * 100).toFixed(1) + "% chance.", "gray");
            continue;
        }

        merchantCheckpoint();
        await useProduction();
        merchantCheckpoint();
        var result = await fundedCraft("upgrade", [itemIdx], scrollIdx, offerIdx, preview.intent);
        if (result.deferred) break;
        merchantCheckpoint();
        await waitQueue("upgrade", 30000);
        if (result.success) upgraded++;
        queueReturnDeliveries();
    }
    return upgraded;
}

async function runCompoundBatch(jobs) {
    var compounded = 0;
    for (var j = 0; j < jobs.length; j++) {
        var job = jobs[j];
        setMerchantStep("Compounding " + job.rule.name + " +" + job.level + " — group " + (j + 1) + "/" + jobs.length);

        var minChance = job.rule.minChance === undefined ? 1 : job.rule.minChance;
        var idxs = eligibleCraftIndices("compound", job.rule.name, job.level, job.rule.offering, minChance, job.rule, job);
        if (idxs.length < 3) continue;
        var first = character.items[idxs[0]];
        if (!first || !merchantProductionJobAllowed("compound", idxs.map(function (i) {
            return character.items[i];
        }), job.rule, false)) continue;

        var scrollName = productionScrollFor("compound", [first, character.items[idxs[1]], character.items[idxs[2]]], job.rule);
        var scrollIdx = findItem(scrollName, undefined, true);
        if (scrollIdx === -1) break;

        var offerIdx = job.rule.offering ? findItem(job.rule.offering, undefined, true) : undefined;
        if (job.rule.offering && offerIdx === -1) continue;

        merchantCheckpoint();
        var preview = await evaluateCraftChance("compound", idxs.slice(0, 3), scrollIdx, offerIdx, minChance);
        if (!preview || !Number.isFinite(preview.chance) || preview.chance < minChance) {
            rememberCraftRejection("compound", idxs.map(function (i) { return character.items[i]; }), job.rule.offering, minChance, preview, scrollName);
            game_log("Skip compound " + job.rule.name + " +" + job.level + ": " +
                ((preview && preview.chance || 0) * 100).toFixed(1) + "% chance.", "gray");
            continue;
        }

        merchantCheckpoint();
        await useProduction();
        merchantCheckpoint();
        var result = await fundedCraft("compound", idxs.slice(0, 3), scrollIdx, offerIdx, preview.intent);
        if (result.deferred) break;
        merchantCheckpoint();
        await waitQueue("compound", 30000);
        if (result.success) compounded++;
        queueReturnDeliveries();
    }
    return compounded;
}

function hasProductionWork() {
    return cachedResult("hasProductionWork", 1000, function () {
        return allPendingUpgrades().length > 0 ||
               allPendingCompounds().length > 0 ||
               nextExchange() !== null;
    });
}

function inventoryCompoundJobs(ignoreFunding) {
    return allPendingCompounds(ignoreFunding).concat(findCourierCompoundGroups(ignoreFunding));
}

function inventoryProductionStamp() {
    return courierInventoryStamp() + ":" + character.gold;
}

function needsInventoryCompounds() {
    if (!productionGoalsMet()) return false;
    if (mrt.compoundCheckStamp === inventoryProductionStamp() &&
        now() - (mrt.lastCompoundCheck || 0) < MERCHANT_CONFIG.production.checkEveryMs) return false;
        return inventoryCompoundJobs().length > 0 ||
        (freeSlots() <= MERCHANT_CONFIG.overflow.triggerAtFreeSlots &&
         inventoryCompoundJobs(true).length > 0 && overflowCandidates().length > 0);
}

/**
 * CODE console: merchant_compound_preview(). Lists alternatives, never queues
 * jobs. Inspect live owned packs on reachable floors, never saved snapshots.
 */
function merchant_compound_preview() {
    var result = { floor: character.map, freeSlots: freeSlots(), alternatives: [] };
    if (!character.bank || typeof bank_packs === "undefined" || !MERCHANT_CONFIG.bank.enabled ||
        character.rip || safeCraftState.pending || craftLedger.pending || safeCraftPreviewActive ||
        merchantCraftReconciliationPending()) return result;
    function eligible(item) {
        return item && !item.l && !item.b && item.p !== "legacy" && G.items[item.name] &&
            G.items[item.name].type !== "booster" && merchantProductionPolicyActive(item, "compound") &&
            !merchantNeverSellItem(item) && !reservedForReturn(item) &&
            !MERCHANT_CONFIG.market.listings.some(function (listing) { return listing.name === item.name; }) &&
            !(MERCHANT_CONFIG.market.dynamic && MERCHANT_CONFIG.market.dynamic.enabled &&
                (MERCHANT_CONFIG.market.dynamic.allowNames || []).indexOf(item.name) !== -1);
    }
    var pairs = new Map();
    character.items.forEach(function (item, slot) {
        if (!eligible(item)) return;
        var key = craftPropertyKey(item);
        if (!pairs.has(key)) pairs.set(key, []);
        pairs.get(key).push(slot);
    });
    Object.keys(character.bank).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !bank_packs[pack] || !merchantBankFloorAllowed(bank_packs[pack][0]) ||
            !Array.isArray(character.bank[pack])) return;
        character.bank[pack].forEach(function (item, slot) {
            if (!eligible(item)) return;
            var pair = pairs.get(craftPropertyKey(item));
            if (!pair || pair.length !== 2) return;
            var rule = merchantProductionRule(item.name, "compound");
            var items = [character.items[pair[0]], character.items[pair[1]], item];
            rule = craftRuleFor("compound", items, rule);
            if (!rule || allEquipmentGoalsMet(item.name, rule.maxLevel) ||
                !merchantProductionJobAllowed("compound", items, rule, false)) return;
            var scroll = productionScrollFor("compound", items, rule);
            var chance = rule.minChance === undefined ? 1 : rule.minChance;
            var rejected = mrt.rejectedCrafts[craftRejectionKey("compound", items, rule.offering, chance, scroll)];
            var bounds = localCraftChance("compound", items, scroll, rule.offering);
            if ((rejected && now() < rejected.retryAt) || (bounds && bounds.upper < chance)) return;
            var needed = 1 + Number(!merchantTotalItemQuantity(scroll)) +
                Number(!!rule.offering && !merchantTotalItemQuantity(rule.offering));
            result.alternatives.push({ name: item.name, level: itemLevel(item), bag: pair.slice(),
                pack: pack, slot: slot, floor: bank_packs[pack][0], travelRequired: bank_packs[pack][0] !== character.map, scroll: scroll, scrollCost: G.items[scroll].g,
                requiredSlots: needed, enoughSpace: result.freeSlots >= needed + MERCHANT_CONFIG.bank.minimumFreeSlots });
        });
    });
    return result;
}
