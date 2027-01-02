var MERCHANT_BANK_SNAPSHOT_KEY = alSharedStorageKey(
    "MerchantBankUI", "BankSnapshot", "v1",
    [alTeam().merchant + ".MerchantBankUI.bankSnapshot", "savedBank"]
);

/** The bank as he last saw it, also after a server change. Null when he has never seen it. */
function merchantBankViewerLoadLocal() {
    try { return alStorageRead(MERCHANT_BANK_SNAPSHOT_KEY, null); } catch (_) { return null; }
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

function merchantRecordBankOutcome(outcome, details, category) {
    if (["success", "error", "no-op", "warning"].indexOf(outcome) === -1) outcome = "error";
    var job = category === "courier" ? "courier" : "bank";
    var safeDetails = {};
    if (details && details.message) safeDetails.message = String(details.message).slice(0, 160);
    if (details && details.reason) safeDetails.reason = String(details.reason).slice(0, 80);
    var logger = job === "courier" && typeof merchantLogCourierJobOutcome === "function" ?
        merchantLogCourierJobOutcome :
        (typeof merchantLogBankJobOutcome === "function" ? merchantLogBankJobOutcome : null);
    if (logger) {
        logger(outcome, safeDetails);
        return;
    }
    if (typeof errlog_count === "function") errlog_count("merchant job " + job + " " + outcome);
    if (safeDetails.message) {
        var level = outcome === "error" ? "error" : (outcome === "warning" ? "warning" :
            (outcome === "success" ? "success" : "info"));
        merchantActivity(job === "courier" ? "courier" : "banking", safeDetails.message, level);
    }
}

function merchantBankViewerMarkRefreshFailed(error, category) {
    var message = errMsg(error) || String(error || "unknown bank refresh error");
    var snapshot = null;
    try { snapshot = alStorageRead(MERCHANT_BANK_SNAPSHOT_KEY, null); } catch (_) { }
    if (!snapshot || typeof snapshot !== "object") snapshot = {};
    merchantBankViewerSaveLocal(snapshot, {
        status: "refresh_failed",
        seenAt: now(),
        error: (category ? category + ": " : "") + message
    });
    game_log("Bank operation failed — bank contents are not authoritative: " + message, "red");
    merchantRecordBankOutcome("error", {
        message: "Bank operation failed; keeping the last bank snapshot visible and not treating it as empty.",
        reason: message
    }, category || "banking");
}

async function merchantRefreshBank(category, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    try {
        await merchantOperationAwait(merchantGo("bank"), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    } catch (error) {
        merchantOperationCheckpoint(operationOwner);
        merchantBankViewerMarkRefreshFailed(error, category || "banking");
        throw error;
    }
    merchantOperationCheckpoint(operationOwner);
    for (var waitUntil = now() + 3000; !character.bank && now() < waitUntil;) {
        await merchantOperationAwait(sleep(100), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    }
    if (!character.bank) {
        var unavailable = new Error("Bank data unavailable after reaching the bank");
        merchantBankViewerMarkRefreshFailed(unavailable, category || "banking");
        throw unavailable;
    }
    merchantBankCountsRefresh();
    return character.bank;
}

function bankItemStorageBlocked() { return now() < bankSpaceState.retryAt; }

/** The scrolls that go into the bank. With `everything`, as when the user sends him there, he keeps none. */
function merchantBankScrollPlan(forCourierSpace, everything) {
    if ((typeof safeCraftState !== "undefined" && safeCraftState && safeCraftState.pending) ||
        (typeof craftLedger !== "undefined" && craftLedger && craftLedger.pending) ||
        character.q && (character.q.upgrade || character.q.compound)) return null;
    if (typeof allPendingUpgrades !== "function" || typeof allPendingCompounds !== "function" ||
        typeof scrollShoppingList !== "function") return null;

    var needed = everything ? {} : scrollShoppingList(allPendingUpgrades(true), allPendingCompounds(true));
    var remaining = {};
    Object.keys(needed).forEach(function (name) { remaining[name] = quantity(name); });
    var slots = {};
    for (var j = 0; j < character.items.length; j++) {
        var candidate = character.items[j];
        var candidateDefinition = candidate && G.items && G.items[candidate.name];
        var candidateType = String(candidateDefinition && candidateDefinition.type || "").toLowerCase();
        if ((candidateType === "uscroll" || candidateType === "cscroll") &&
            !Object.prototype.hasOwnProperty.call(remaining, candidate.name)) {
            remaining[candidate.name] = quantity(candidate.name);
        }
    }
    for (var i = character.items.length - 1; i >= 0; i--) {
        var item = character.items[i];
        if (!item || !G.items || !G.items[item.name]) continue;
        var type = String(G.items[item.name].type || "").toLowerCase();
        if (type !== "uscroll" && type !== "cscroll") continue;
        var stackSize = Math.max(1, Math.floor(Number(item.q) || 1));
        var keep = Number(needed[item.name]) || 0;
        if ((Number(remaining[item.name]) || 0) - stackSize >= keep) {
            slots[i] = true;
            remaining[item.name] -= stackSize;
        }
    }
    return slots;
}

var merchantHeldMaterials = {};
var merchantBankCraftTried = {};

function merchantListKind(item) {
    var def = item && G.items[item.name];
    var kind = def && def.type !== "booster" && (def.compound ? "compound" : def.upgrade ? "upgrade" : null);
    return kind && merchantProductionRule(item.name, kind) && merchantUpgradePolicyActive(item, kind) ? kind : null;
}

function merchantWaitingMaterial(item) {
    if (!item || !MERCHANT_CONFIG.bank.enabled || item.l || item.b || typeof merchantSnowStaff === "function" && merchantSnowStaff(item) || !merchantListKind(item) || reservedForReturn(item)) return false;
    if (typeof courierRequestedGearItem === "function" && courierRequestedGearItem(item)) return false;
    if (MERCHANT_CONFIG.market.listings.some(function (listing) { return listing.name === item.name; }) || merchantHeldMaterials[craftPropertyKey(item)] > now()) return false;
    var busy = cachedResult("waitingMaterialBusy", 500, smartUpgradeBusySlots);
    return !!busy && !busy[character.items.indexOf(item)];
}

function merchantBankMaterials(bank) {
    var found = [];
    Object.keys(bank || {}).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(bank[pack])) return;
        bank[pack].forEach(function (item, index) {
            if (item && !item.l && !item.b && item.p !== "legacy" && merchantListKind(item)) found.push({ item: item, pack: pack, index: index, key: craftPropertyKey(item) });
        });
    });
    return found;
}

/**
 * What is worth taking out: [{ key, kind, take }], sets to combine first. Only work production would really do. What the lower sets will
 * turn into counts for the next level, so that everything for a whole row of levels comes along in one visit.
 */
function merchantBankCraftSets(bank) {
    var time = now();
    for (var held in merchantHeldMaterials) if (merchantHeldMaterials[held] <= time) delete merchantHeldMaterials[held];
    for (var key in merchantBankCraftTried) if (merchantBankCraftTried[key].until <= time) delete merchantBankCraftTried[key];
    if (!MERCHANT_CONFIG.bank.enabled || !productionGoalsMet() || safeCraftState.pending || craftLedger.pending) return [];
    var groups = {};
    merchantBankMaterials(bank).forEach(function (entry) { (groups[entry.key] = groups[entry.key] || { bank: [], bag: [] }).bank.push(entry.item); });
    character.items.forEach(function (item) {
        if (!item || item.l || item.b || item.p === "legacy" || !merchantListKind(item) || reservedForReturn(item)) return;
        var key = craftPropertyKey(item);
        (groups[key] = groups[key] || { bank: [], bag: [] }).bag.push(item);
    });
    var coming = {}, first = function (group) { return group.bank[0] || group.bag[0]; }, level = function (key) { return itemLevel(first(groups[key])); };
    return Object.keys(groups).sort(function (a, b) { return level(a) - level(b); }).map(function (key) {
        var group = groups[key], kind = merchantListKind(first(group)), made = coming[key] || [], all = group.bag.concat(made, group.bank), tried = merchantBankCraftTried[key];
        if (tried && tried.total === all.length && tried.until > time && tried.rule === merchantProductionRule(first(group).name, kind)) return null;
        if (kind === "compound" ? all.length < 3 : !group.bank.length) return null;
        var items = kind === "compound" ? all.slice(0, 3) : [group.bank[0]], rule = craftRuleFor(kind, items, merchantProductionRule(items[0].name, kind));
        if (!merchantProductionJobAllowed(kind, items, rule, false)) return null;
        if (craftChanceShort(kind, items, rule)) return null;
        if (kind === "compound") {
            var next = Object.assign({}, first(group), { level: itemLevel(items[0]) + 1 });
            coming[craftPropertyKey(next)] = Array.from({ length: Math.floor(all.length / 3) }, function () { return next; });
        }
        return { key: key, kind: kind, level: itemLevel(items[0]), total: all.length - made.length,
            take: kind === "compound" ? Math.max(0, Math.floor(all.length / 3) * 3 - group.bag.length - made.length) : group.bank.length };
    }).filter(Boolean).sort(function (a, b) { return a.kind === b.kind ? b.level - a.level : a.kind === "compound" ? -1 : 1; });
}

/**
 * A new load is fetched only when nothing in the bag can be worked on any more. Pieces that are done for now are put away on that trip,
 * so they do not count as taking up room.
 */
function merchantBankCraftReady() {
    var busy = cachedResult("waitingMaterialBusy", 500, smartUpgradeBusySlots);
    if (!busy || Object.keys(busy).length) return false;
    var room = freeSlots() + (bankItemStorageBlocked() ? 0 : character.items.filter(merchantWaitingMaterial).length);
    return room >= 7 && cachedResult("bankCraftSets", 15000, function () {
        return merchantBankCraftSets(character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null)).some(function (set) { return set.take > 0; });
    });
}

/** True when he carries less than the production reserve, so he could buy no scroll, while the bank has plenty. */
function merchantGoldShort() {
    var reserve = MERCHANT_CONFIG.production.reserveGold;
    return MERCHANT_CONFIG.bank.enabled && MERCHANT_CONFIG.production.enabled && character.gold < reserve && merchantCarryGold() > reserve &&
        now() - (mrt.lastGoldTopUp || 0) > 5 * 60 * 1000 && craftBankGold() >= merchantCarryGold();
}

/** Takes gold out of the bank until he carries the set amount again. */
async function runMerchantGoldTopUp() {
    var owner = merchantOperationOwner();
    mrt.lastGoldTopUp = now();
    setMerchantStep("Fetching gold to work with from the bank");
    await merchantOperationAwait(merchantRefreshBank("banking", owner), owner);
    var amount = Math.floor(Math.min(Number(character.bank && character.bank.gold) || 0, merchantCarryGold() - character.gold));
    if (amount <= 0) return;
    await merchantAwait("Bank withdrawal", bank_withdraw(amount), owner);
    merchantActivity("banking", "Withdrew " + amount.toLocaleString() + " gold from the bank to carry the set amount again.", "success");
}

/** Takes what can be worked on out of the bank he stands in. Pieces for a row of levels are held in the bag until the row is done, two minutes at most. */
async function merchantTakeBankCrafts(owner, kind) {
    var taken = { compound: 0, upgrade: 0 }, free = function () { return merchantBagSize() - character.items.filter(Boolean).length; };
    for (var set of merchantBankCraftSets(character.bank)) {
        if (kind && set.kind !== kind) continue;
        if (set.kind === "compound") merchantHeldMaterials[set.key] = now() + 120000;
        var take = set.kind === "upgrade" ? Math.min(set.take, 12, free() - 6) : set.take;
        while (set.kind === "compound" && take > 0 && free() - take < 4) take -= 3;
        if (take <= 0) continue;
        var attempt = { until: now() + 15000, total: set.total, rule: null };
        for (; take > 0; take--) {
            var entry = merchantBankMaterials(character.bank).filter(function (candidate) {
                return candidate.key === set.key && bank_packs[candidate.pack] && merchantBankFloorAllowed(bank_packs[candidate.pack][0]);
            }).sort(function (a, b) { return Number(bank_packs[b.pack][0] === character.map) - Number(bank_packs[a.pack][0] === character.map); })[0];
            if (!entry) break;
            if (bank_packs[entry.pack][0] !== character.map) {
                await merchantVisitSupplyFloor(bank_packs[entry.pack][0], owner);
                take++;
                continue;
            }
            var before = free();
            attempt.rule = merchantProductionRule(entry.item.name, set.kind);
            merchantBankCraftTried[set.key] = attempt;
            await merchantAwait("Bank retrieve", bank_retrieve(entry.pack, entry.index), owner);
            for (var until = now() + 2500; free() >= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
            merchantOperationCheckpoint(owner);
            if (free() >= before) throw new Error("The bank did not hand over " + entry.item.name);
            invalidateInventoryCaches();
            taken[set.kind]++;
            if (take === 1) attempt.until = now() + 30 * 60 * 1000;
        }
    }
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    if (taken.compound || taken.upgrade) merchantActivity("production", "Took " + (taken.compound + taken.upgrade) + " item(s) on the upgrade list out of the bank.", "info");
    return taken;
}

async function runBankCrafts() {
    var owner = merchantOperationOwner();
    await doBank(false);
    setMerchantStep("Fetching items on the upgrade list from the bank");
    await merchantOperationAwait(merchantRefreshBank("production", owner), owner);
    var taken = await merchantTakeBankCrafts(owner);
    if (!taken.compound && !taken.upgrade) return;
    mrt.upgradeBankTrips = (mrt.upgradeBankTrips || 0) + 1;
    if (taken.compound) await runInventoryCompounds();
    if (taken.upgrade) await runBatchedProduction();
}

var FIRE_DISMANTLE_BATCH = 5;

/** A plain Fire weapon the loot policy would only put away: level 0, no stat scroll, no title, not locked, on no list and not wanted by anybody. */
function merchantBaseFireWeapon(item) {
    var def = item && G.items[item.name], parts = item && G.dismantle && G.dismantle[item.name];
    if (!def || def.type !== "weapon" || !parts || !parts.items.some(function (part) { return part[1] === "essenceoffire"; })) return false;
    if (itemLevel(item) > 0 || item.stat_type || item.p || item.l || item.b || merchantLootRuleAction(item) !== "bank" || isProtectedMerchantItem(item)) return false;
    if (typeof courierRequestedGearItem === "function" && courierRequestedGearItem(item)) return false;
    var goal = typeof UPGRADE_GOAL_STATUS_KEY === "undefined" ? null : get(UPGRADE_GOAL_STATUS_KEY);
    return !(goal && !goal.finishedAt && goal.name === item.name);
}

/** Those in the bank, also counted from the saved picture of it while he is elsewhere. */
function merchantBankFireWeapons(bank) {
    var found = [], open = bank && bank.unlocked || {};
    Object.keys(bank || {}).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(bank[pack]) || !bank_packs[pack]) return;
        if (character.bank ? !merchantBankFloorAllowed(bank_packs[pack][0]) : bank_packs[pack][0] !== "bank" && !open[bank_packs[pack][0]]) return;
        bank[pack].forEach(function (item, index) { if (merchantBaseFireWeapon(item)) found.push({ item: item, pack: pack, index: index, floor: bank_packs[pack][0] }); });
    });
    return found.sort(function (a, b) { return Number(b.floor === character.map) - Number(a.floor === character.map); });
}

/** Fire weapons fill one slot each, the essences they turn into share one: a trip is made once enough of them are in the bag and the bank. */
function fireDismantleNeeded() {
    if (MERCHANT_CONFIG.dismantleFireWeapons !== true || !MERCHANT_CONFIG.bank.enabled || now() - (mrt.lastFireDismantle || 0) < 300000 || freeSlots() < 8) return false;
    return cachedResult("fireWeapons", 15000, function () {
        var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null);
        return character.items.filter(merchantBaseFireWeapon).length + merchantBankFireWeapons(bank).length >= FIRE_DISMANTLE_BATCH;
    });
}

async function runFireDismantle() {
    var owner = merchantOperationOwner(), free = function () { return merchantBagSize() - character.items.filter(Boolean).length; };
    var held = function () { return character.items.filter(merchantBaseFireWeapon).length; };
    mrt.lastFireDismantle = now();
    setMerchantStep("Fetching plain Fire weapons from the bank");
    await merchantOperationAwait(merchantRefreshBank("production", owner), owner);
    for (var entry; free() > 6 && (entry = merchantBankFireWeapons(character.bank)[0]);) {
        if (entry.floor !== character.map) { await merchantVisitSupplyFloor(entry.floor, owner); continue; }
        var before = free();
        await merchantAwait("Bank retrieve", bank_retrieve(entry.pack, entry.index), owner);
        for (var until = now() + 2500; free() >= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
        merchantOperationCheckpoint(owner);
        if (free() >= before) throw new Error("The bank did not hand over " + entry.item.name);
        invalidateInventoryCaches();
    }
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    if (!held()) return;
    setMerchantStep("Dismantling plain Fire weapons");
    await merchantOperationAwait(merchantGoNpc(find_npc("craftsman"), "craftsman"), owner);
    var done = 0, spent = 0;
    for (var left = held(); left; left = held()) {
        var index = character.items.findIndex(merchantBaseFireWeapon), cost = G.dismantle[character.items[index].name].cost;
        if (character.gold < cost) break;
        var result = await merchantAwait("Dismantle", dismantle(index), owner);
        if (result && (result.failed || result.success === false)) throw result;
        for (var end = now() + 2500; held() >= left && now() < end;) await merchantOperationAwait(sleep(100), owner);
        merchantOperationCheckpoint(owner);
        if (held() >= left) throw new Error("The craftsman did not dismantle the weapon");
        invalidateInventoryCaches();
        done++;
        spent += cost;
    }
    merchantActivity("inventory", "Dismantled " + done + " plain Fire weapon(s) into Essence of Fire for " + spent.toLocaleString() + " gold.", "success");
}

/** Something for an exchange that is set to Keep: never sold, but it waits in the bank until there is enough for a trip to the counter. */
function merchantExchangeWaits(item) {
    var definition = item && merchantItemDefinition(item);
    return !!definition && definition.e > 0 && !item.l && !item.b && merchantLootRuleAction(item) === "keep" &&
        !merchantCraftReconciliationPending() && !isPendingCraftItem(item) && !reservedForReturn(item) && !(typeof standJobHolds === "function" && standJobHolds(item)) &&
        !MERCHANT_CONFIG.market.listings.some(function (listing) { return listing.name === item.name; });
}

/** True when the live bank or the saved snapshot holds an unlocked stack of this item on a floor the Merchant can reach. */
function merchantBankSnapshotHas(itemName) {
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null);
    if (!bank || typeof bank !== "object") return false;
    var unlocked = bank.unlocked || {};
    var packs = Object.keys(bank);
    for (var p = 0; p < packs.length; p++) {
        var pack = packs[p];
        if (!/^items\d+$/.test(pack) || !Array.isArray(bank[pack])) continue;
        if (typeof bank_packs !== "undefined" && bank_packs[pack]) {
            var floor = bank_packs[pack][0];
            if (character.bank ? !merchantBankFloorAllowed(floor) :
                floor === "bank_b" ? !unlocked.bank_b :
                floor === "bank_u" ? !(unlocked.bank_b && unlocked.bank_u) : false) continue;
        }
        for (var i = 0; i < bank[pack].length; i++) {
            var item = bank[pack][i];
            if (item && item.name === itemName && !item.l && !item.b) return true;
        }
    }
    return false;
}

/** Potions neither the Merchant nor any member of his team uses go into the bank once he carries enough of his own kind. */
function merchantSurplusPotion(item) {
    if (!item || !MERCHANT_CONFIG.bank.enabled || item.l || item.b || mrt.courierSuppliesHeld) return false;
    if (mrt.courierPhase === "planning" || mrt.courierPhase === "shopping" ||
        mrt.courierPhase === "rendezvous" || mrt.courierPhase === "delivering" ||
        mrt.courierPhase === "servicing" || mrt.courierPhase === "banking") return false;
    if ((MERCHANT_CONFIG.bank.neverStore && MERCHANT_CONFIG.bank.neverStore[item.name]) ||
        merchantCraftReconciliationPending() || isPendingCraftItem(item) || reservedForReturn(item) ||
        (typeof standJobHolds === "function" && standJobHolds(item)) ||
        MERCHANT_CONFIG.market.listings.some(function (listing) { return listing.name === item.name; })) return false;
    var vital = item.name === "hpot0" || item.name === "hpot1" ? "hp" :
        item.name === "mpot0" || item.name === "mpot1" ? "mp" : null;
    if (!vital || typeof merchantPersonalPotion !== "function") return false;
    var own = merchantPersonalPotion(vital);
    if (item.name === own) return false;
    if (typeof merchantTeamUsesPotion === "function" && merchantTeamUsesPotion(item.name)) return false;
    var target = vital === "hp" ? MERCHANT_CONFIG.courier.personalHpStock : MERCHANT_CONFIG.courier.personalMpStock;
    var minReady = Math.min(500, Math.max(0, Math.floor(Number(target) || 0)));
    return quantity(own) >= minReady;
}

/** How many stacks could be put into the bank. */
function merchantBankableStacks(forCourierSpace) {
    var scrollPlan = merchantBankScrollPlan(forCourierSpace);
    return character.items.filter(function (item, index) {
        if (merchantWaitingMaterial(item) || merchantExchangeWaits(item) ||
            (typeof merchantSurplusPotion === "function" && merchantSurplusPotion(item))) return true;
        if (!item || !merchantLootPolicyAllowsBank(item)) return false;
        var definition = G.items && G.items[item.name];
        var type = String(definition && definition.type || "").toLowerCase();
        if (type === "uscroll" || type === "cscroll") return !!(scrollPlan && scrollPlan[index]);
        return !shouldKeep(item, forCourierSpace);
    }).length;
}

/** Puts away what belongs in the bank when he is on his way in to fetch something anyway. */
async function merchantBankFirst(scrollList) {
    if (!bankItemStorageBlocked() && hasBankableItems(false) || character.gold > merchantCarryGold()) await doBank(false, scrollList);
}

function hasBankableItems(forCourierSpace) { return merchantBankableStacks(forCourierSpace) > 0; }

var MERCHANT_BANK_TRIP_STACKS = 4;
var MERCHANT_BANK_TRIP_WAIT_MS = 10 * 60 * 1000;
var MERCHANT_BANK_ITEM_WAIT_MS = 60 * 1000;

/** A walk to the bank is for four stacks or for half of what he carries in gold. Fewer stacks wait a minute for more, less gold ten minutes. */
function merchantBankTripWorth(stacks) {
    var carried = merchantCarryGold(), excess = character.gold - carried;
    if (!stacks && excess <= 0) { mrt.bankWaitingSince = 0; return false; }
    if (!mrt.bankWaitingSince) mrt.bankWaitingSince = now();
    return stacks >= MERCHANT_BANK_TRIP_STACKS || excess >= carried / 2 || now() - mrt.bankWaitingSince >= (stacks ? MERCHANT_BANK_ITEM_WAIT_MS : MERCHANT_BANK_TRIP_WAIT_MS);
}

/** After every job and before he goes idle he looks through his bag: whatever belongs in the bank goes there at once. */
function needsBank() {
    if (!MERCHANT_CONFIG.bank.enabled) return false;
    if (mrt.forceBank) return true;
    if (!mrt.homeDue && now() - mrt.lastBankCheck < MERCHANT_CONFIG.bank.checkEveryMs) return false;
    mrt.lastBankCheck = now();

    var stacks = bankItemStorageBlocked() || now() < (mrt.bankTidyAfter || 0) ? 0 : merchantBankableStacks(false);
    if (stacks && (mrt.homeDue || freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots)) return true;
    return merchantBankTripWorth(stacks);
}

async function doBank(forCourierSpace, scrollList) {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    queueReturnDeliveries();
    var forced = mrt.forceBank;
    mrt.forceBank = false;
    var canStore = forced || hasBankableItems(forCourierSpace) && !bankItemStorageBlocked();
    var excess = Math.max(0, character.gold - merchantCarryGold());
    if (!forced && !canStore && !excess) return 0;
    setMerchantStep(forCourierSpace ? "Banking eligible loot to make room for courier pickups" : "Depositing excess gold and eligible loot");
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(merchantRefreshBank("banking", operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);

    excess = Math.max(0, character.gold - merchantCarryGold());
    merchantOperationCheckpoint(operationOwner);
    if (excess) {
        try {
            await merchantAwait("Bank deposit", bank_deposit(excess));
        } catch (error) {
            merchantOperationCheckpoint(operationOwner);
            merchantRecordBankOutcome("error", {
                message: "Bank gold deposit failed",
                reason: errMsg(error)
            }, "banking");
            throw error;
        }

        operationOwner.runtime.sessionGoldBanked = (operationOwner.runtime.sessionGoldBanked || 0) + excess;
        merchantOperationCheckpoint(operationOwner);
    }
    var stored = 0;

    var bankFull = false;
    var failedStores = 0;
    var scrollPlan = merchantBankScrollPlan(forCourierSpace, forced);
    var waiting = character.items.map(function (item) {
        return merchantWaitingMaterial(item) || merchantExchangeWaits(item) ||
            (typeof merchantSurplusPotion === "function" && merchantSurplusPotion(item));
    });
    var storable = character.items.map(function (entry, slot) { return waiting[slot] || !!entry && merchantLootPolicyAllowsBank(entry); });
    var shortage = scrollList && scrollList.reserved ? Object.keys(scrollList).filter(function (name) {
        return scrollList[name] > 0 && !merchantTotalItemQuantity(name);
    }).length - freeSlots() : 0;
    for (var i = character.items.length - 1; canStore && i >= 0; i--) {

        var item = character.items[i];
        if (!item || !storable[i]) continue;
        if (scrollList && (scrollList[item.name] > 0 || scrollList.reserved?.[i] ||
            (merchantListKind(item) && (stored >= shortage || !merchantWaitingMaterial(item))))) continue;
        var definition = item && G.items && G.items[item.name];
        var type = String(definition && definition.type || "").toLowerCase();
        if (type === "uscroll" || type === "cscroll") {
            if (!scrollPlan || !scrollPlan[i]) continue;
        } else if (!waiting[i] && shouldKeep(item, forCourierSpace)) continue;
        setMerchantStep("Banking " + character.items[i].name + " — " + stored + " stack(s) stored");
        try {
            merchantOperationCheckpoint(operationOwner);
            var waitsFor = typeof finishedGearWaits === "function" && finishedGearWaits(item) && finishedGearKey(item);
            var result = await merchantOperationAwait(bank_store(i), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            if (result && (result.failed || result.success === false)) throw result;
            stored++;
            if (waitsFor) finishedGearBanked(waitsFor);
        } catch (e) {
            merchantOperationCheckpoint(operationOwner);
            if (e && e.merchantInterrupted) throw e;
            if (errMsg(e) === "bank_full" || (e && e.response === "bank_full")) {
                if (bankFull) continue;
                var otherFloor = merchantBankFloorWithRoom();
                if (otherFloor) {
                    try {
                        await merchantVisitSupplyFloor(otherFloor, operationOwner);
                        i++;
                        continue;
                    } catch (error) {
                        merchantOperationCheckpoint(operationOwner);
                        logError("Going to another bank floor", error);
                    }
                }
                bankFull = true;
                bankSpaceState.retryAt = now() + MERCHANT_CONFIG.bank.fullRetryMs;
                saveMerchantBankSpaceState();
                game_log("Bank full — pausing item deposits for " + merchantFormatDuration(MERCHANT_CONFIG.bank.fullRetryMs) +
                    "; selling surplus instead.", "orange");
                continue;
            }
            failedStores++;
            logError("Bank slot " + i, e);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
    await merchantRetrieveTravelBrooms(operationOwner);
    merchantBankCountsRefresh();
    if (stored && !bankFull) { bankSpaceState.retryAt = 0; saveMerchantBankSpaceState(); }
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    mrt.lastBankCheck = now();
    mrt.bankWaitingSince = 0;
    mrt.bankTidyAfter = !scrollList && !forced && canStore && !stored ? now() + 10 * 60 * 1000 : 0;
    if (bankFull) game_log("Bank item storage paused.", "orange");
    else if (failedStores) game_log("Banking completed with " + failedStores + " item storage error(s).", "orange");
    else game_log("Banking complete.", "green");
    var summary = "Banked " + stored + " item stack(s) and " + excess.toLocaleString() + " gold.";
    if (failedStores) summary += " " + failedStores + " item stack(s) could not be stored.";
    if (bankFull) summary += " Bank full; item storage is paused.";
    var outcome = bankFull || failedStores ? "warning" : (stored || excess ? "success" : "no-op");
    if (outcome === "no-op") summary = "Banking found no eligible items or excess gold.";
    merchantRecordBankOutcome(outcome, { message: summary }, "banking");
    return stored;
}

/** Pulls a spare broom out of the bank for any Priest in the team who does not have one yet. */
async function merchantRetrieveTravelBrooms(operationOwner) {
    if (!MERCHANT_CONFIG.courier.enabled || !character.bank || freeSlots() < 2) return 0;
    var needed = MERCHANT_TEAM.filter(function (name) {
        var state = readCourierRequest(name);
        if (!courierServiceableRequest(state) || state.ctype !== "priest" || !state.courier ||
            !Number.isFinite(state.courier.travelBroomLevel) || state.courier.travelBroomLevel >= 0) return false;
        return !mrt.courierReturnQueue.some(function (entry) {
            return entry.member === name && entry.itemName === "broom";
        });
    }).length;
    if (!needed) return 0;
    var spareInBag = character.items.filter(function (item) {
        return item && item.name === "broom" && !item.l && !item.b && !isProtectedMerchantItem(item) && !reservedForReturn(item);
    }).length;
    needed = Math.max(0, needed - spareInBag);
    var retrieved = 0;
    while (needed > 0 && freeSlots() >= 2) {
        var best = null;
        var packs = Object.keys(character.bank).filter(function (pack) {
            return /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]) &&
                (!bank_packs[pack] || bank_packs[pack][0] === character.map);
        });
        packs.forEach(function (pack) {
            character.bank[pack].forEach(function (item, index) {
                if (!item || item.name !== "broom" || item.l || item.b) return;
                if (!best || itemLevel(item) > best.level) best = { pack: pack, index: index, level: itemLevel(item) };
            });
        });
        if (!best) break;
        var before = merchantTotalItemQuantity("broom");
        setMerchantStep("Taking +" + best.level + " broom out of the bank for Priest");
        await merchantAwait("Bank retrieve broom", bank_retrieve(best.pack, best.index), operationOwner);
        for (var until = now() + 2500; merchantTotalItemQuantity("broom") <= before && now() < until;) {
            await merchantOperationAwait(sleep(100), operationOwner);
        }
        if (merchantTotalItemQuantity("broom") <= before) break;
        invalidateInventoryCaches();
        retrieved++;
        needed--;
    }
    if (retrieved && typeof queueReturnDeliveries === "function") queueReturnDeliveries();
    if (retrieved) merchantActivity("courier", "Took " + retrieved + " broom(s) from the bank for the Priest.", "info");
    return retrieved;
}

/**
 * Shared bank retrieval helpers
 * The first stack of itemName in the live bank (only the packs of the map the Merchant stands in), or null.
 * The live bank exposes all owned packs. Access is separate from ownership.
 */
function merchantBankFloorAllowed(floor) {
    if (!character.bank || !["bank", "bank_b", "bank_u"].includes(character.map)) return false;
    var unlocked = character.bank.unlocked || {};
    return floor === character.map || floor === "bank" ||
        (floor === "bank_b" && !!unlocked.bank_b) ||
        (floor === "bank_u" && !!unlocked.bank_b && !!unlocked.bank_u);
}

/** Another floor of the bank that has an empty slot in one of our tabs, or null. Items can only be put into the tabs of the floor he stands on. */
function merchantBankFloorWithRoom() {
    var bank = character.bank;
    if (!bank || typeof bank_packs === "undefined") return null;
    var pack = Object.keys(bank).find(function (name) {
        var place = /^items\d+$/.test(name) && Array.isArray(bank[name]) && bank_packs[name];
        return place && place[0] !== character.map && merchantBankFloorAllowed(place[0]) && bank[name].filter(Boolean).length < 42;
    });
    return pack ? bank_packs[pack][0] : null;
}

async function merchantVisitSupplyFloor(floor, owner) {
    merchantOperationCheckpoint(owner);
    var map = G.maps && G.maps[floor];
    var spawn = map && map.spawns && map.spawns[floor === "bank_u" ? 1 : 0];
    if (!merchantBankFloorAllowed(floor) || !spawn || !Number.isFinite(spawn[0]) || !Number.isFinite(spawn[1]))
        throw new Error("Cannot confirm bank access to " + floor);
    await merchantOperationAwait(merchantGo({map: floor, x: spawn[0], y: spawn[1]}, {useTown:false}), owner);
    merchantOperationCheckpoint(owner);
    for (var until = now() + 3000; !character.bank && now() < until;) {
        await merchantOperationAwait(sleep(100), owner);
        merchantOperationCheckpoint(owner);
    }
    if (character.rip || character.map !== floor || !character.bank || !character.bank.unlocked ||
        !character.bank.unlocked[floor]) throw new Error("Could not verify arrival at " + floor);
    merchantBankCountsRefresh();
}

function merchantFindBankStack(itemName, floor) {
    var bank = character.bank;
    if (!bank) return null;
    var packs = Object.keys(bank).filter(function (pack) { return /^items\d+$/.test(pack) && Array.isArray(bank[pack]); });
    for (var p = 0; p < packs.length; p++) {
        var pack = packs[p];
        if (typeof bank_packs !== "undefined" && bank_packs[pack] && bank_packs[pack][0] !== (floor || character.map)) continue;
        for (var i = 0; i < bank[pack].length; i++) {
            var item = bank[pack][i];
            if (item && item.name === itemName && !item.l && !item.b) return { pack: pack, index: i };
        }
    }
    return null;
}

/** Pulls whole stacks of itemName out of the bank until the inventory holds `wanted` of it (or the bank has no more). Returns how many it took. */
async function merchantBankTake(itemName, wanted, category, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    wanted = Math.max(0, Math.floor(Number(wanted) || 0));
    if (!wanted) return 0;
    var taken = 0;
    for (var pass = 0; pass < 6 && merchantTotalItemQuantity(itemName) < wanted; pass++) {
        var found = merchantFindBankStack(itemName);
        if (!found) break;
        var before = merchantTotalItemQuantity(itemName);
        setMerchantStep("Taking " + itemName + " out of the bank");
        try {
            merchantOperationCheckpoint(operationOwner);
            var result = await merchantAwait("Bank retrieve", bank_retrieve(found.pack, found.index), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            if (result && (result.failed || result.success === false)) throw result;
        } catch (e) {
            merchantOperationCheckpoint(operationOwner);
            if (e && e.merchantInterrupted) throw e;
            merchantBankViewerMarkRefreshFailed(e, category || "banking");
            logError("Bank retrieve " + itemName, e, category || "banking");
            throw e;
        }
        merchantOperationCheckpoint(operationOwner);
        var waitUntil = now() + 2500;
        while (merchantTotalItemQuantity(itemName) <= before && now() < waitUntil) { await merchantOperationAwait(sleep(100), operationOwner); merchantOperationCheckpoint(operationOwner); }
        merchantOperationCheckpoint(operationOwner);
        var gained = merchantTotalItemQuantity(itemName) - before;
        if (gained <= 0) {
            var noChange = new Error("Bank retrieve completed without an inventory update for " + itemName);
            merchantBankViewerMarkRefreshFailed(noChange, category || "banking");
            throw noChange;
        }
        invalidateInventoryCaches();
        merchantBankCountsRefresh();
        taken += gained;
    }
    merchantOperationCheckpoint(operationOwner);
    return taken;
}

/** Keep the older courier helper names as wrappers because the courier module calls them directly. */
function courierFindBankStack(itemName) { return merchantFindBankStack(itemName); }

async function courierBankTake(itemName, wanted, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    return merchantBankTake(itemName, wanted, "courier", operationOwner);
}

/**
 * Checks the live bank before buying a missing item. The live check is intentional: the Merchant may have been
 * standing elsewhere when the item was manually moved into the bank, so a saved bank snapshot cannot be trusted
 * to decide whether this trip is needed.
 */
async function merchantFetchBankItems(itemNeeds, category, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    if (!MERCHANT_CONFIG.bank.enabled || character.rip || !itemNeeds) return {};
    var names = Object.keys(itemNeeds).filter(function (name) {
        return Math.max(0, Math.floor(Number(itemNeeds[name]) || 0)) > merchantTotalItemQuantity(name);
    });
    if (!names.length) return {};

    setMerchantStep("Checking the bank for missing supplies");
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(merchantRefreshBank(category || "banking", operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    var taken = {};
    if (character.map !== "bank") throw new Error("Bank arrival not confirmed");
    for (var floor of ["bank", "bank_b", "bank_u"]) {
        if (!merchantBankFloorAllowed(floor)) continue;
        var needed = names.filter(function (name) {
            return merchantTotalItemQuantity(name) < itemNeeds[name] && merchantFindBankStack(name, floor);
        });
        if (!needed.length) continue;
        if (floor !== character.map) {
            await merchantVisitSupplyFloor(floor, operationOwner);
            for (var expected of needed) {
                if (merchantTotalItemQuantity(expected) < itemNeeds[expected] && !merchantFindBankStack(expected))
                    throw new Error("Bank stock changed during travel: " + expected);
            }
        }
        for (var name of needed) {
            var wanted = Math.max(0, Math.floor(Number(itemNeeds[name]) || 0));
            var got = await merchantOperationAwait(merchantBankTake(name, wanted, category || "banking", operationOwner), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            if (got) taken[name] = (taken[name] || 0) + got;
        }
        if (needed.some(function (name) {
            return merchantTotalItemQuantity(name) < itemNeeds[name] && merchantFindBankStack(name);
        })) break;
    }
    merchantOperationCheckpoint(operationOwner);
    if (typeof storageNeed === "function") names.forEach(function (name) {
        var short = Math.floor(itemNeeds[name]) - merchantTotalItemQuantity(name);
        if (short > 0 && !leoCraftVendor(name + "+0")) storageNeed(name, undefined, short);
    });

    var retrieved = Object.keys(taken);
    var retrievedSummary = retrieved.slice(0, 5).map(function (name) { return taken[name] + " " + name; }).join(", ");
    if (retrieved.length > 5) retrievedSummary += " and " + (retrieved.length - 5) + " other item type(s)";
    merchantRecordBankOutcome(retrieved.length ? "success" : "warning", {
        message: retrieved.length ? "Retrieved " + retrievedSummary + " from the bank." :
            "No requested items were available in the bank."
    }, category || "banking");

    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);

    return taken;
}

/**
 * Hot Chocolate first, then the Elixir of Vitality: when the route needs more elixirs than the inventory holds and the bank may have them, walk to the bank and take them out.
 * The bank is only visited when the saved bank contents show one of the elixirs, or when it has not been looked at for vitalityElixirBankCheckMs.
 */
async function courierFetchVitalityElixirs(requests, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    if (!MERCHANT_CONFIG.bank.enabled || !requests || !requests.length || character.rip) return 0;
    var primary = courierVitalityElixirName();
    var fallback = courierVitalityFallbackName();
    var wanted = 0, fallbackOk = false;
    requests.forEach(function (request) {
        var need = Math.max(0, courierVitalityElixirNeedForVisit(request));
        if (!need) return;
        wanted += Math.min(need, Math.max(1, MERCHANT_CONFIG.supplies.maximumPerRequest || need));
        if (courierMemberFallbackName(request)) fallbackOk = true;
    });
    if (!wanted) return 0;
    var invPrimary = merchantTotalItemQuantity(primary);
    if (invPrimary >= wanted) return 0;
    var invFallback = fallbackOk ? merchantTotalItemQuantity(fallback) : 0;
    var bankPrimary = courierVitalityBankStock(primary);
    var bankFallback = fallbackOk ? courierVitalityBankStock(fallback) : 0;
    var worthIt = bankPrimary > 0 ||
        (wanted - invPrimary - invFallback > 0 && bankFallback > 0) ||
        courierVitalityBankProbeDue();
    if (!worthIt) return 0;

    courierElixirBankState.checkedAt = now();
    var taken = 0;
    try {
        setMerchantStep("Going to the bank for " + primary);
        merchantOperationCheckpoint(operationOwner);
        await merchantOperationAwait(merchantRefreshBank("courier", operationOwner), operationOwner);
        merchantOperationCheckpoint(operationOwner);

        invalidateCache("courierElixirBank_" + primary);
        if (fallback) invalidateCache("courierElixirBank_" + fallback);
        var gotPrimary = await merchantOperationAwait(courierBankTake(primary, wanted, operationOwner), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        var gotFallback = 0;
        if (fallbackOk && fallback) {
            var stillMissing = wanted - merchantTotalItemQuantity(primary) - merchantTotalItemQuantity(fallback);
            if (stillMissing > 0) gotFallback = await merchantOperationAwait(courierBankTake(fallback, merchantTotalItemQuantity(fallback) + stillMissing, operationOwner), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
        taken = gotPrimary + gotFallback;

        if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);

        invalidateCache("courierElixirBank_" + primary);
        if (fallback) invalidateCache("courierElixirBank_" + fallback);
        merchantRecordBankOutcome(taken ? "success" : "warning", {
            message: taken ?
                "Took " + gotPrimary + " " + primary + (gotFallback ? " and " + gotFallback + " " + fallback : "") + " out of the bank for the courier route." :
                "No " + primary + (fallbackOk && fallback ? " or " + fallback : "") + " in the bank."
        }, "courier");
    } catch (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
        logError("Bank elixir fetch", error, "courier");
        merchantActivity("courier", "Could not fetch elixirs from the bank; continuing with what is on hand.", "warning");
    }
    merchantOperationCheckpoint(operationOwner);
    return taken;
}

/** Asked right before a sale, after every walk and wait: nothing and nobody keeps this very piece now. */
function merchantSaleStillRight(item) {
    return !!item && !item.l && !item.b && !merchantNeverSellItem(item) && !isPendingCraftItem(item) && !safeCraftPreviewActive && !reservedForReturn(item) &&
        !(typeof courierRequestedGearItem === "function" && courierRequestedGearItem(item));
}

function safeToVendorForCourier(item) {

    if (!item || item.l || item.b || isProtectedMerchantItem(item)) return false;
    var definition = G.items[item.name];
    if (item.name === "gift0" || item.name === "gift1" ||
        (definition && /anniversary/i.test(definition.explanation || ""))) return false;
    return merchantLootPolicyDirectSell(item);
}

async function sellCourierJunk() {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    setMerchantStep("Selling courier loot-policy items to an NPC");
    var slots = [];
    character.items.forEach(function (item, index) {
        if (safeToVendorForCourier(item)) slots.push(index);
    });
    if (!slots.length) return 0;

    merchantOperationCheckpoint(operationOwner);
    if (!merchantShopInReach()) await merchantOperationAwait(merchantGo("town", { useTown: true }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (MERCHANT_CONFIG.sellToPlayers === true) await sellToStands(operationOwner);
    var sold = 0, soldItems = 0, goldBefore = character.gold, estimatedGold = 0;
    for (var i = slots.length - 1; i >= 0; i--) {
        var slot = slots[i];
        if (!safeToVendorForCourier(character.items[slot])) continue;
        if (!merchantSaleStillRight(character.items[slot])) continue;
        try {
            var courierSellQty = merchantLootSellQuantity(character.items[slot]);
            var courierSellVal = computedItemValue(character.items[slot]) * courierSellQty;
            merchantOperationCheckpoint(operationOwner);
            await merchantAwait("Courier sale", sell(slot, courierSellQty), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            sold++;
            soldItems += courierSellQty;
            estimatedGold += courierSellVal;
        } catch (e) {
            merchantOperationCheckpoint(operationOwner);
            logError("Courier sale", e);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
    if (sold) {
        var courierGold = Math.max(0, Math.round(character.gold - goldBefore)) || Math.round(estimatedGold);
        var courierMsg = "Sold " + soldItems + " item(s) to vendor for " + courierGold.toLocaleString() + " gold" +
            (soldItems !== sold ? " (" + sold + " stack(s), courier)." : " (courier).");
        game_log(courierMsg, "green");
        console.log(courierMsg);
        merchantActivity("courier", courierMsg, "success");
    }
    mrt.sessionJunkStacksSold += sold;
    return sold;
}

function _computeOverflowCandidates() {
    var cfg = MERCHANT_CONFIG.overflow;
    if (!cfg || !cfg.enabled) return [];

    var kept = {};
    var candidates = [];

    var indexes = character.items.map(function (_, index) { return index; });
    indexes.sort(function (a, b) { return itemLevel(character.items[b]) - itemLevel(character.items[a]) || a - b; });
    for (var position = 0; position < indexes.length; position++) {
        var i = indexes[position], it = character.items[i];
        if (!it) continue;
        if (isProtectedMerchantItem(it, true)) continue;
        var lootAction = merchantLootRuleAction(it);
        if (cfg.neverSell && cfg.neverSell[it.name] && lootAction !== "upgrade") continue;
        if (lootAction === "sell") {
            if (merchantLootPolicyAllowsSell(it)) candidates.push(i);
            continue;
        }
        if (lootAction !== "upgrade" || merchantUpgradeExcessAction(it) !== "sell") continue;
        if (!bankItemStorageBlocked() && merchantWaitingMaterial(it)) continue;

        var key = "__upgrade_excess__" + it.name;
        kept[key] = (kept[key] || 0) + 1;
        if (typeof finishedGearWaits === "function" && finishedGearWaits(it)) continue;
        if (!merchantUpgradePolicyActive(it) || kept[key] > 1) candidates.push(i);
    }
    return candidates;
}

function overflowCandidates() {
    return cachedResult("overflowCandidates", 1000, _computeOverflowCandidates);
}

function needsOverflowCleanup() {
    var cfg = MERCHANT_CONFIG.overflow;
    if (!cfg || !cfg.enabled) return false;

    if (now() - (mrt.lastOverflowCheck || 0) < 60000) return false;
    var candidates = overflowCandidates();
    if (!candidates.length) return false;
    return freeSlots() <= cfg.triggerAtFreeSlots;
}

/**
 * Sells what the rules give away when the bag is full. What lies in a slot can change on the way to the vendor, so every piece has to be surplus by a look taken right
 * before its sale, and of a stack only what is over a limit goes.
 */
async function doOverflowCleanup(targetSlots, maxSales) {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    setMerchantStep("Clearing excess inventory under the configured selling rules");
    mrt.lastOverflowCheck = now();
    queueReturnDeliveries();
    var candidates = overflowCandidates();
    if (!candidates.length) return 0;
    merchantOperationCheckpoint(operationOwner);
    if (!merchantShopInReach()) await merchantOperationAwait(merchantGo("town", { useTown: true }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (MERCHANT_CONFIG.sellToPlayers === true && await sellToStands(operationOwner)) candidates = overflowCandidates();
    var sold = 0;
    var soldItems = 0;
    var goldEarned = 0;
    var goldBefore = character.gold;

    var attempted = {};
    var _overflowDirty = false;

    for (var i = 0; i < character.items.length && sold < (maxSales || Infinity); i++) {
        merchantOperationCheckpoint(operationOwner);
        queueReturnDeliveries();

        if (!candidates.length || _overflowDirty) {
            candidates = overflowCandidates().filter(function (index) {
                return !attempted[index + ":" + courierItemSignature(character.items[index])];
            });
            _overflowDirty = false;
        }
        if (!candidates.length) break;
        var slot = candidates[candidates.length - 1];
        var it = character.items[slot];
        if (!it) { _overflowDirty = true; continue; }

        var qty = Math.min(it.q || 1, merchantLootSellQuantity(it));
        attempted[slot + ":" + courierItemSignature(it)] = true;
        if (!(qty > 0) || _computeOverflowCandidates().indexOf(slot) === -1 || !merchantSaleStillRight(it) || !merchantLootPolicyAllowsSell(it)) { _overflowDirty = true; continue; }
        try {
            var value = computedItemValue(it) * qty;
            merchantOperationCheckpoint(operationOwner);
            var result = await merchantOperationAwait(sell(slot, qty), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            if (result && (result.failed || result.success === false)) throw result;
            sold++;
            soldItems += qty;
            goldEarned += value;
            _overflowDirty = true;
        } catch (e) {
            merchantOperationCheckpoint(operationOwner);
            if (e && e.merchantInterrupted) throw e;
            _overflowDirty = true;
            logError("Overflow sell", e);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
    if (sold) {
        var overflowGold = Math.max(0, Math.round(character.gold - goldBefore)) || Math.round(goldEarned);
        var overflowMsg = "Overflow cleanup: sold " + soldItems + " item(s) to vendor for " + overflowGold.toLocaleString() + " gold" +
            (soldItems !== sold ? " (" + sold + " stack(s))." : ".");
        game_log(overflowMsg, "#FFA500");
        console.log(overflowMsg);
        merchantActivity("system", overflowMsg, "warning");
    }
    return sold;
}

function explicitSellIdentity(item) {
    if (!item) return "";
    return [item.name, itemLevel(item), item.p || "", item.q || 1,
        item.rid || item.id || "", item.stat_type || "", item.data ? JSON.stringify(item.data) : ""].join("|");
}

/** True when the loot rules sell this very item and nothing keeps it: no lock, no order, no fighter it is meant for. */
function explicitSellAllowed(it) {
    return Boolean(it && !it.l && !it.b && merchantLootPolicyDirectSell(it) && !merchantNeverSellItem(it) && !isProtectedMerchantItem(it) &&
        !isPendingCraftItem(it) && !safeCraftPreviewActive && !reservedForReturn(it));
}

function explicitSellCandidates() {
    var result = [];
    for (var i = 0; i < character.items.length; i++) {
        var it = character.items[i];
        if (!explicitSellAllowed(it)) continue;
        result.push({
            identity: explicitSellIdentity(it),
            name: it.name,
            level: itemLevel(it),
            quantity: itemQty(it)
        });
    }
    return result;
}

function needsExplicitSell() {

    if (now() - (mrt.lastExplicitSellCheck || 0) < 60000) return false;
    return explicitSellCandidates().length > 0;
}

/** inPlace: a shop is already in reach, so sell from here. */
async function doExplicitSell(inPlace) {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    mrt.lastExplicitSellCheck = now();
    var candidates = explicitSellCandidates();
    if (!candidates.length) return 0;
    setMerchantStep("Selling " + candidates.length + " item(s) marked for sale by loot policy");
    merchantOperationCheckpoint(operationOwner);
    var shopInReach = typeof merchantShopInReach === "function" && merchantShopInReach();
    if (!inPlace && !shopInReach) await merchantOperationAwait(merchantGo("town", { useTown: true }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (MERCHANT_CONFIG.sellToPlayers === true && !inPlace && await sellToStands(operationOwner)) candidates = explicitSellCandidates();
    var sold = 0, soldItems = 0, goldEarned = 0, goldBefore = character.gold;
    for (var c = 0; c < candidates.length; c++) {
        var candidate = candidates[c];
        var slot = -1;
        for (var candidateIndex = 0; candidateIndex < character.items.length; candidateIndex++) {
            var candidateItem = character.items[candidateIndex];
            if (explicitSellIdentity(candidateItem) === candidate.identity && explicitSellAllowed(candidateItem)) {
                slot = candidateIndex;
                break;
            }
        }
        var it = slot === -1 ? null : character.items[slot];
        if (!it || !merchantSaleStillRight(it)) continue;
        var qty = Math.min(it.q || 1, merchantLootSellQuantity(it));
        if (!(qty > 0)) continue;
        var value = computedItemValue(it) * qty;
        try {
            merchantOperationCheckpoint(operationOwner);
            await merchantAwait("Explicit sell of " + it.name, sell(slot, qty), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            sold++;
            soldItems += qty;
            goldEarned += value;
        } catch (e) {
            merchantOperationCheckpoint(operationOwner);
            if (e && e.merchantInterrupted) throw e;
            logError("Explicit sell slot " + slot, e);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
    if (sold) {
        var explicitGold = Math.max(0, Math.round(character.gold - goldBefore)) || Math.round(goldEarned);
        var explicitMsg = "Sold " + soldItems + " item(s) to vendor for " + explicitGold.toLocaleString() + " gold" +
            (soldItems !== sold ? " (" + sold + " stack(s))." : ".");
        game_log(explicitMsg, "#FFA500");
        console.log(explicitMsg);
        merchantActivity("system", explicitMsg, "warning");
    }
    return sold;
}

var MERCHANT_OUTCOME_TYPES = {
    SUCCESS: "success",
    ERROR: "error",
    NO_OP: "no-op",
    WARNING: "warning"
};

var MERCHANT_JOB_TYPES = {
    bank: { key: "bank", category: "banking" },
    loot: { key: "loot", category: "gathering" },
    courier: { key: "courier", category: "courier" },
    craft: { key: "craft", category: "production" },
    upgrade: { key: "upgrade", category: "production" }
};

function merchantLogJobOutcome(jobType, outcome, details) {
    var job = MERCHANT_JOB_TYPES[jobType];
    if (!job) return;
    if ([MERCHANT_OUTCOME_TYPES.SUCCESS, MERCHANT_OUTCOME_TYPES.ERROR,
        MERCHANT_OUTCOME_TYPES.NO_OP, MERCHANT_OUTCOME_TYPES.WARNING].indexOf(outcome) === -1) {
        outcome = MERCHANT_OUTCOME_TYPES.ERROR;
    }

    var message = details && details.message ? String(details.message).slice(0, 160) : "";
    var level = outcome === MERCHANT_OUTCOME_TYPES.ERROR ? "error" :
        (outcome === MERCHANT_OUTCOME_TYPES.SUCCESS ? "success" :
            (outcome === MERCHANT_OUTCOME_TYPES.WARNING ? "warning" : "info"));

    if (!message) {
        switch (outcome) {
            case MERCHANT_OUTCOME_TYPES.SUCCESS:
                message = job.key + " job completed successfully";
                break;
            case MERCHANT_OUTCOME_TYPES.ERROR:
                message = job.key + " job failed";
                break;
            case MERCHANT_OUTCOME_TYPES.NO_OP:
                message = job.key + " job skipped (no-op)";
                break;
            case MERCHANT_OUTCOME_TYPES.WARNING:
                message = job.key + " job completed with warnings";
                break;
        }
    }

    if (typeof errlog_count === "function") errlog_count("merchant job " + job.key + " " + outcome);
    if (typeof errlog_sample === "function") errlog_sample("merchant job outcome", {
        job: job.key,
        outcome: outcome
    });

    if (details && details.reason) {
        message += " (" + String(details.reason).slice(0, 80) + ")";
    }

    merchantActivity(job.category, "[" + job.key + "][" + outcome + "] " + message, level);
}

function merchantLogBankJobOutcome(outcome, details) {
    merchantLogJobOutcome("bank", outcome, details);
}

function merchantLogLootJobOutcome(outcome, details) {
    merchantLogJobOutcome("loot", outcome, details);
}

function merchantLogCourierJobOutcome(outcome, details) {
    merchantLogJobOutcome("courier", outcome, details);
}

function merchantLogCraftJobOutcome(outcome, details) {
    merchantLogJobOutcome("craft", outcome, details);
}

function merchantLogUpgradeJobOutcome(outcome, details) {
    merchantLogJobOutcome("upgrade", outcome, details);
}
