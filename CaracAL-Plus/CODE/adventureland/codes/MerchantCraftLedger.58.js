function saveCraftLedger() { set(CRAFT_FUND_KEY, craftLedger); }

function craftingUnitCharge(name) {
    var price = G.items[name] && G.items[name].g;
    if (!Number.isFinite(price) || price <= 0) return Infinity;
    return price;
}

function craftFundingPlan(names) {
    if (craftLedger.pending) return null;
    var charge = 0, materials = 0, used = {};
    for (var i = 0; i < names.length; i++) {
        var name = names[i];
        if (!name) continue;

        var inInventory = character.items.reduce(function (sum, item) {
            return sum + (item && item.name === name && !item.l && !item.b ? item.q || 1 : 0);
        }, 0);
        if ((used[name] || 0) < inInventory) used[name] = (used[name] || 0) + 1;
        else if (G.items[name] && G.items[name].type === "offering") continue;
        else if (craftIsRareScroll(name) && (craftMaterialStock(name) > (used[name] || 0) || craftBankGold() >= G.items[name].g)) continue;
        else { charge += craftingUnitCharge(name); materials += (G.items[name] && G.items[name].g) || 0; }
    }
    if (!Number.isFinite(charge) || !goldAvailable(charge)) return null;
    return { charge: charge, materials: materials, used: used };
}

function beginCraftExpense(plan, kind, extra) {
    merchantCheckpoint();
    if (craftLedger.pending || !goldAvailable(plan.charge)) return false;
    craftLedger.pending = Object.assign({ kind: kind, charge: plan.charge, materials: plan.materials, used: plan.used, _createdAt: now() }, extra || {});
    saveCraftLedger();
    return true;
}

function finishCraftExpense() {
    var pending = craftLedger.pending;
    craftLedger.materials += pending.materials;
    craftLedger.fees += pending.charge - pending.materials;
    craftLedger.pending = null;
    saveCraftLedger();
}

async function buyCraftingConsumable(name, count) {
    var price = G.items[name] && G.items[name].g;
    var charge = craftingUnitCharge(name) * count;
    if (!count || !Number.isFinite(charge) || !goldAvailable(price * count) ||
        !beginCraftExpense({ charge: charge, materials: price * count, used: {} }, "buy", { name: name, count: count })) return false;
    try {
        var inventoryBefore = merchantTotalItemQuantity(name);
        var result = await buy(name, count);
        if (result && (result.failed || result.success === false)) throw result;
        var reportedQuantity = result && Number(result.q);
        var inventoryDelta = merchantTotalItemQuantity(name) - inventoryBefore;
        var actual = reportedQuantity > 0 ? Math.min(count, reportedQuantity) : Math.max(0, inventoryDelta);
        if (!actual) throw new Error("Purchase quantity was not confirmed");
        var unused = count - actual;
        if (unused > 0) {
            craftLedger.pending.charge = craftingUnitCharge(name) * actual;
            craftLedger.pending.materials = price * actual;
        }
        finishCraftExpense();
        return true;
    } catch (error) {

        logError("Crafting purchase", "Purchase outcome unresolved; production paused. " + errMsg(error));
        throw error;
    }
}

async function fundedCraft(kind, indexes, scrollIndex, offeringIndex, intent) {
    intent = intent || captureCraftIntent(kind, indexes, scrollIndex, offeringIndex);
    if (!craftIntentValid(intent) || intent.kind !== kind || JSON.stringify(intent.indices) !== JSON.stringify(indexes) ||
        intent.scrollIndex !== scrollIndex || (intent.offeringIndex == null ? null : intent.offeringIndex) !== (offeringIndex == null ? null : offeringIndex) ||
        indexes.some(function (index) {
            return isProtectedMerchantItem(character.items[index]) &&
                !merchantUpgradePolicyActive(character.items[index]);
        }))
        return { deferred: true };
    if (kind === "upgrade" && typeof luckySlotPlace === "function") {
        var originalSlots = intent.slots;
        var moved = await luckySlotPlace(indexes[0]);
        indexes = indexes.map(moved);
        scrollIndex = moved(scrollIndex);
        offeringIndex = offeringIndex == null ? offeringIndex : moved(offeringIndex);
        intent = captureCraftIntent(kind, indexes, scrollIndex, offeringIndex);
        if (!intent || intent.slots.some(function (slot, i) { return slot.identity !== originalSlots[i].identity; })) return { deferred: true };
    }
    var scroll = character.items[scrollIndex];
    var offering = offeringIndex === undefined || offeringIndex === null ? null : character.items[offeringIndex];
    if (!scroll || (offeringIndex != null && !offering)) return { deferred: true };
    var normalScroll = scrollFor(character.items[indexes[0]], kind === "compound");
    if (offering || scroll.name !== normalScroll) {
        merchantActivity("production", character.items[indexes[0]].name + " +" + itemLevel(character.items[indexes[0]]) + ": using " + scroll.name +
            (offering ? " and " + (offering.name === CRAFT_PRIMLING ? "a primling" : offering.name) : "") + ".", "info");
    }
    var plan = craftFundingPlan([scroll.name, offering && offering.name]);
    if (!plan || !beginCraftExpense(plan, kind, { indexes: indexes, scroll: scroll.name })) {
        setMerchantStep("Crafting paused — protecting the production gold reserve");
        return { deferred: true };
    }
    var targetItemSnapshot = character.items[indexes[0]] ? {
        name: character.items[indexes[0]].name,
        level: itemLevel(character.items[indexes[0]])
    } : null;
    var scrollNameSnapshot = scroll ? scroll.name : "", offeringSnapshot = offering ? offering.name : null;
    var goldCostSnapshot = [scroll, offering].reduce(function (sum, used) { return sum + (used && G.items[used.name] && Number(G.items[used.name].g) || 0); }, 0);
    try {
        var result = await submitSafeCraft(intent, function () {
            craftLedger.pending.safetyId = intent.id;
            saveCraftLedger();
            return kind === "upgrade" ? upgrade(indexes[0], scrollIndex, offeringIndex) :
                compound(indexes[0], indexes[1], indexes[2], scrollIndex, offeringIndex);
        });
        if (result && result.deferred && craftLedger.pending && !craftLedger.pending.safetyId) merchant_reconcile_crafting("not_started");
        reconcileMerchantCraft();
        try {
            if (targetItemSnapshot && result && typeof result.success === "boolean") {
                merchantRecordUpgraderAttempt(targetItemSnapshot.name, targetItemSnapshot.level, kind, scrollNameSnapshot, result.success, goldCostSnapshot, offeringSnapshot);
            }
        } catch (_) {}
        return result;
    } catch (error) {
        logError("Crafting transaction", "Attempt outcome unresolved; production paused. " + errMsg(error));
        throw error;
    }
}

/** Hands one outcome to CaracAL+, which keeps the history. False without it; then the script writes the history itself. */
function merchantCraftTold(outcome) {
    try { return typeof parent.caracalNative.craft === "function" && parent.caracalNative.craft(outcome) === true; } catch (_) { return false; }
}

/**
 * Writes upgrade/compound outcomes in the exact Halloween-Combine.28.js schema so
 * Merchant Upgrade & Compound Rules -> Queue & Stats tracks cumulative stats and saved runs.
 */
function merchantRecordUpgraderAttempt(itemName, level, kind, scrollName, ok, goldCost, offeringName) {
    if (typeof window === "undefined" || !window.localStorage || !character || !character.name) return;
    var rule = typeof merchantProductionRule === "function" && merchantProductionRule(itemName, kind);
    var maxed = !!(ok && rule && level + 1 >= Number(rule.maxLevel));
    var bankTrips = mrt.upgradeBankTrips || 0;
    if (merchantCraftTold({ at: Date.now(), item: itemName, level: level, kind: kind, ok: !!ok, scroll: scrollName, offering: offeringName || null, gold: goldCost, trips: bankTrips, maxed: maxed })) {
        mrt.upgradeBankTrips = 0;
        return;
    }
    var statsKey = "event_upgrader_stats_v1_" + character.name;
    var runsKey = "event_upgrader_runs_v1_" + character.name;
    var nowMs = Date.now();
    var bump = function (obj, key) {
        if (!obj[key]) obj[key] = { a: 0, s: 0, f: 0 };
        obj[key].a += 1;
        if (ok) obj[key].s += 1;
        else obj[key].f += 1;
    };
    var readJson = function (key, fallback) {
        try {
            var raw = window.localStorage.getItem(key);
            if (raw) return JSON.parse(raw);
        } catch (_) {}
        return fallback;
    };
    var writeJson = function (key, val) {
        try { window.localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
        try { if (typeof set === "function") set(key, val); } catch (_) {}
    };
    var st = readJson(statsKey, null);
    if (!st || typeof st !== "object" || !st.byItem) {
        st = {
            char: character.name, since: nowMs, attempts: 0, success: 0, fail: 0, itemsLost: 0,
            byItem: {}, byLevel: { upgrade: {}, compound: {} }, scrollsUsed: {}, goldSpent: 0,
            bankTrips: 0, maxed: 0, history: [], streak: 0, bestStreak: 0, worstStreak: 0
        };
    }
    if (!st.byLevel) st.byLevel = { upgrade: {}, compound: {} };
    if (!st.byLevel[kind]) st.byLevel[kind] = {};
    if (!st.scrollsUsed) st.scrollsUsed = {};
    if (!Array.isArray(st.history)) st.history = [];
    st.attempts = (Number(st.attempts) || 0) + 1;
    if (ok) {
        st.success = (Number(st.success) || 0) + 1;
        st.streak = (Number(st.streak) || 0) > 0 ? st.streak + 1 : 1;
        if (st.streak > (Number(st.bestStreak) || 0)) st.bestStreak = st.streak;
    } else {
        st.fail = (Number(st.fail) || 0) + 1;
        st.itemsLost = (Number(st.itemsLost) || 0) + (kind === "compound" ? 3 : 1);
        st.streak = (Number(st.streak) || 0) < 0 ? st.streak - 1 : -1;
        if (Math.abs(st.streak) > (Number(st.worstStreak) || 0)) st.worstStreak = Math.abs(st.streak);
    }
    if (offeringName) st.scrollsUsed[offeringName] = (Number(st.scrollsUsed[offeringName]) || 0) + 1;
    if (maxed) st.maxed = (Number(st.maxed) || 0) + 1;
    st.bankTrips = (Number(st.bankTrips) || 0) + bankTrips;
    mrt.upgradeBankTrips = 0;
    if (scrollName) st.scrollsUsed[scrollName] = (Number(st.scrollsUsed[scrollName]) || 0) + 1;
    if (goldCost > 0) st.goldSpent = (Number(st.goldSpent) || 0) + goldCost;
    bump(st.byItem, itemName);
    bump(st.byLevel[kind], String(level));
    st.history.push({ t: nowMs, n: itemName, l: level, k: kind, ok: !!ok, sc: scrollName });
    if (st.history.length > 200) st.history.shift();
    writeJson(statsKey, st);

    var runStore = readJson(runsKey, null);
    if (!runStore || typeof runStore !== "object" || !Array.isArray(runStore.runs)) {
        runStore = { runs: [], active: null };
    }
    if (runStore.active) {
        var lastAt = (Array.isArray(runStore.active.history) && runStore.active.history.length)
            ? Number(runStore.active.history[runStore.active.history.length - 1].t || runStore.active.start)
            : Number(runStore.active.start || 0);
        if (nowMs - lastAt > 5 * 60 * 1000) {
            runStore.active.end = lastAt || nowMs;
            runStore.runs.unshift(runStore.active);
            runStore.runs = runStore.runs.slice(0, 75);
            runStore.active = null;
        }
    }
    if (!runStore.active) {
        runStore.active = {
            id: nowMs + "-" + Math.random().toString(36).slice(2, 7),
            start: nowMs, end: null, attempts: 0, success: 0, fail: 0,
            goldSpent: 0, byItem: {}, byLevel: { upgrade: {}, compound: {} }, history: []
        };
    }
    var r = runStore.active;
    if (!r.byLevel) r.byLevel = { upgrade: {}, compound: {} };
    if (!r.byLevel[kind]) r.byLevel[kind] = {};
    if (!Array.isArray(r.history)) r.history = [];
    r.attempts = (Number(r.attempts) || 0) + 1;
    if (ok) r.success = (Number(r.success) || 0) + 1;
    else r.fail = (Number(r.fail) || 0) + 1;
    if (goldCost > 0) r.goldSpent = (Number(r.goldSpent) || 0) + goldCost;
    bump(r.byItem, itemName);
    bump(r.byLevel[kind], String(level));
    r.history.push({ t: nowMs, n: itemName, l: level, k: kind, ok: !!ok, sc: scrollName });
    if (r.history.length > 200) r.history.shift();
    writeJson(runsKey, runStore);
}

function merchantCraftPendingTimestamp(pending) {
    if (!pending) return 0;
    var candidates = [pending._createdAt, pending.createdAt];
    if (pending.id) {
        var parts = String(pending.id).split("-");
        candidates.push(parts[parts.length - 1]);
    }
    for (var i = 0; i < candidates.length; i++) {
        var timestamp = Number(candidates[i]);
        if (Number.isFinite(timestamp) && timestamp > 0) return timestamp;
    }
    return 0;
}

function merchantCraftQueueActive(kind) {
    return !!(safeCraftAwaitingAck || (character.q && kind && character.q[kind]));
}

function merchantCraftReservationAge(pending) {
    var timestamp = merchantCraftPendingTimestamp(pending);
    return timestamp ? Math.max(0, now() - timestamp) : 0;
}

function recoverStaleCraftReservation() {
    var pending = craftLedger.pending;
    if (!pending || character.rip || merchantCraftQueueActive(pending.kind)) return false;

    var age = merchantCraftReservationAge(pending);
    if (!age || age < 60000) return false;

    var safePending = safeCraftState.pending;
    if (safePending) {
        if (merchantCraftQueueActive(safePending.kind)) return false;
        var safeAge = merchantCraftReservationAge(safePending);
        if (!safeAge || safeAge < 60000) return false;
        var safeShape = Array.isArray(safePending.slots);
        if (safeShape && !safePending.unresolved && !craftIntentValid(safePending)) return false;
        var outcome = abandonSafeCraft();
    }

    var reason = pending.safetyId ? "unacknowledged craft" : "legacy transaction";
    var charge = Number(pending.charge);
    var used = pending.used;
    if (used && typeof used === "object" && Number.isFinite(charge) && charge >= 0) {
        merchant_reconcile_crafting(outcome === "uncertain" ? "spent" : "not_started");
    } else {

        craftLedger.pending = null;
        saveCraftLedger();
    }
    game_log("Recovered stale craft reservation (" + reason + ") after " +
        Math.floor(age / 1000) + "s with no active craft queue.", "orange");
    merchantActivity("production", "Recovered a stale craft reservation; production and courier item processing resumed.", "warning");
    return true;
}

function merchantCraftNoStartConfirmed(pending) {
    if (!pending || !pending.before || !pending.failure) return false;
    var actual = craftInventoryCountsForReconciliation(pending);
    if (!actual) return false;
    var keys = Object.keys(pending.failure).filter(function (key) {
        return pending.failure[key] !== pending.before[key];
    });
    return craftCountsMatch(pending.before, actual, keys);
}

function reconcileMerchantCraft() {
    reconcileSafeCraft();
    if (recoverStaleCraftReservation()) return;
    var safePending = safeCraftState.pending;

    if (safePending && Array.isArray(safePending.slots) &&
        !merchantCraftQueueActive(safePending.kind) &&
        ((!safePending.inventoryUncertain && craftIntentValid(safePending)) ||
         (safePending.inventoryUncertain && merchantCraftNoStartConfirmed(safePending)))) {
        var safeTimestamp = merchantCraftPendingTimestamp(safePending);
        if (safeTimestamp && now() - safeTimestamp > 15000) {
            game_log("Inactive safe-craft intent recovered after 15s; no craft change was detected.", "orange");
            merchantActivity("production", "Recovered an inactive craft intent after reconciling courier pickup and finding no craft change.", "warning");
            finishSafeCraft("rejected");
            reconcileSafeCraft();
        }
    }
    var pending = craftLedger.pending, last = safeCraftState.last;
    if (!pending) return;
    if (pending.safetyId && last && last.id === pending.safetyId) {
        if (last.outcome === "rejected") merchant_reconcile_crafting("not_started");
        else finishCraftExpense();
        return;
    }

    var pendingTimestamp = merchantCraftPendingTimestamp(pending);
    var linkedSafePending = !safeCraftState.pending ||
        (pending.safetyId && safeCraftState.pending.id === pending.safetyId);
    if (pendingTimestamp && now() - pendingTimestamp > 120000 && linkedSafePending &&
        !safeCraftAwaitingAck && !(character.q && character.q.upgrade) &&
        !(character.q && character.q.compound)) {
        var outcome = safeCraftState.pending ? abandonSafeCraft() : "";
        game_log("Craft ledger recovered after 120s without an active craft queue.", "orange");
        merchantActivity("production", "Recovered a stale craft ledger reservation so courier service and production can resume.", "warning");
        merchant_reconcile_crafting(outcome === "uncertain" ? "spent" : "not_started");
        return;
    }

    if (safeCraftState.pending && safeCraftState.pending.unresolved &&
        !safeCraftAwaitingAck && !(character.q && character.q[safeCraftState.pending.kind])) {
        var scId = safeCraftState.pending.id || "";
        var scTs = parseInt(scId.split("-").pop(), 10);
        if (scTs && now() - scTs > 120000) {
            game_log("No answer to a craft for two minutes: " + (abandonSafeCraft() === "rejected" ? "it was not started." : "its outcome is unknown. See craft_safety_status()."), "orange");
            reconcileSafeCraft();
        }
    }

    if (pending.safetyId) {
        var parts = pending.safetyId.split("-");
        var ts = parseInt(parts[parts.length - 1], 10);
        if (ts && now() - ts > 120000 && !safeCraftState.pending && !safeCraftAwaitingAck &&
            !(character.q && character.q.upgrade) && !(character.q && character.q.compound)) {
            game_log("Craft reservation timed out after 120s \u2014 clearing stuck pending. Check craft ledger.", "orange");
            merchant_reconcile_crafting("not_started");
        }
    } else if (merchantCraftPendingTimestamp(pending) &&
        now() - merchantCraftPendingTimestamp(pending) > 120000 &&
        !safeCraftState.pending && !safeCraftAwaitingAck &&
        !(character.q && character.q.upgrade) && !(character.q && character.q.compound)) {

        game_log("Non-craft pending reservation timed out \u2014 clearing.", "orange");
        merchant_reconcile_crafting("not_started");
    }
}

function merchant_reconcile_crafting(outcome) {
    var pending = craftLedger.pending;
    if (!pending || ["spent", "not_started"].indexOf(outcome) === -1) return false;
    if (pending.safetyId && safeCraftState.pending) {
        if (outcome !== "not_started" || !craft_reconcile_not_started()) return false;
    }
    if (outcome === "not_started") {
        craftLedger.pending = null;
        saveCraftLedger();
    } else {
        finishCraftExpense();
    }
    return true;
}

/** The reserve limits what is bought. Work with scrolls he already has costs nothing and is always allowed. */
function goldAvailable(cost) {
    return cost === 0 || character.gold - cost >= MERCHANT_CONFIG.production.reserveGold;
}

function scrollFor(item, compound) {
    var grade = Math.max(0, item_grade(item));
    return (compound ? "cscroll" : "scroll") + grade;
}

var CRAFT_PRIMLING = "offeringp";
var craftOfferingRetryAt = {};
var CRAFT_OFFERINGS = ["offeringp", "offering", "offeringx"];

/** Checkboxes of the Upgrade & Compound window. Legendary and Ultimate scrolls (grade 3 and up) have none: they are never used. */
function craftRareAllowed(kind) {
    var policy = MERCHANT_CONFIG.production.policy || {};
    return !!(kind === "compound" ? policy.allowRareCompoundScroll : policy.allowRareScroll);
}
function craftOfferingAllowed(name) {
    var allowed = (MERCHANT_CONFIG.production.policy || {}).offerings;
    return allowed && allowed[name] !== undefined ? !!allowed[name] : name === CRAFT_PRIMLING;
}
function craftIsRareScroll(name) { return name === "scroll2" || name === "cscroll2"; }
/** Rare gear (Shield M, Super Mittens, ...) needs a Rare scroll from +0 on. It never goes in without a primling. */
function craftRareItem(name) { return item_grade({ name: name, level: 0 }) >= 2; }
/** Gold in the bank, as last seen. */
function craftBankGold() {
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null);
    return Math.max(0, Number(bank && bank.gold) || 0);
}
var CRAFT_CHEAP_ITEMS = ["ringsj", "hpbelt"];
var CRAFT_SAFE_CHANCE = 0.9;

/**
 * Rings of Small Joys and Belts of HP take any chance, so nothing else makes them use a better scroll. From +2 on they get a High one, from +3 on
 * a Rare compound scroll that is in stock and allowed. None is bought for it: it adds 3% and costs more than the rings.
 */
function craftCheapScrollGrade(kind, prefix, level) {
    if (level < 2) return 0;
    return level >= 3 && kind === "compound" && craftRareAllowed(kind) && craftMaterialStock(prefix + 2) > 0 ? 2 : 1;
}

function craftRuleIsAuto(rule) {
    if (!rule || rule.scroll) return false;
    if (rule.auto === undefined) return !rule.offering && !(Number(rule.higherScrollAt) > 0);
    return !!rule.auto;
}

/** Bag plus what the last bank visit saw. */
function craftMaterialStock(name) {
    return merchantTotalItemQuantity(name) + (typeof courierVitalityBankStock === "function" ? Number(courierVitalityBankStock(name)) || 0 : 0);
}

/** True for a piece with a title such as Shiny or Lucky. Items found in the cave and old ones carry a mark as well, but are nothing special. */
function craftTitled(item, kind) {
    return !!item && (!!item.p && item.p !== "legacy" && (item.p !== "cavefound" || kind === "upgrade") ||
        Array.isArray(item.ps) && item.ps.some(function (p) { return p && p !== "legacy" && (p !== "cavefound" || kind === "upgrade"); }));
}

/** The lowest chance for a titled piece: that of its rule, but at least the one set for titled items. */
function craftTitledChance(rule) {
    var policy = MERCHANT_CONFIG.production.policy || {}, wanted = policy.titledMinChance === undefined ? 0.99 : Number(policy.titledMinChance);
    return Math.max(rule.minChance === undefined ? 1 : Number(rule.minChance) || 0, Math.min(1, Math.max(0, wanted || 0)));
}

/** The rule to use for exactly these items: Auto rules come back with their scroll and offering filled in, others unchanged. Titled pieces get the careful chance. */
function craftRuleFor(kind, items, rule) {
    var first = items && items[0], titled = rule && craftTitled(first, kind), given = rule;
    if (titled) rule = Object.assign({}, rule, { source: rule, minChance: craftTitledChance(rule) });
    if (!first || !rule || rule.scroll || Number(rule.higherScrollAt) > 0 || (!craftRuleIsAuto(rule) && !rule.offering)) return rule;
    var prefix = kind === "compound" ? "cscroll" : "scroll", needed = Math.max(0, item_grade(first));
    if (needed > 2) return rule;
    var offering = rule.offering || (craftRareItem(first.name) ? CRAFT_OFFERINGS.find(function (name) {
        return G.items[name] && craftOfferingAllowed(name) && craftMaterialStock(name) > 0;
    }) || CRAFT_PRIMLING : null);
    var cheap = !titled && CRAFT_CHEAP_ITEMS.indexOf(first.name) !== -1;
    var minChance = cheap ? 0 : rule.minChance === undefined ? 1 : Number(rule.minChance), plan = null;
    var better = cheap ? craftCheapScrollGrade(kind, prefix, itemLevel(first)) : itemLevel(first) >= 3 ? 1 : 0;
    for (var g = Math.max(needed, better); g <= 2; g++) {
        var scroll = prefix + g;
        if (!G.items[scroll] || (plan && g === 2 && g > needed && !(craftRareAllowed(kind) && (kind === "upgrade" || craftMaterialStock(scroll) > 0)))) break;
        var plain = localCraftChance(kind, items, scroll), use = offering && !(plain && plain.lower >= CRAFT_SAFE_CHANCE) ? offering : null;
        var bounds = use ? localCraftChance(kind, items, scroll, use) : plain;
        if (!plan || (bounds && bounds.lower >= minChance)) plan = { scroll: scroll, offering: use, chance: bounds ? bounds.lower : null };
        if (plan.chance === null || plan.chance >= minChance) break;
    }
    if (!plan) return rule;
    var resolved = Object.assign({}, rule, { source: given, scroll: plan.scroll, chance: plan.chance });
    if (cheap) resolved.minChance = 0;
    if (plan.offering) resolved.offering = plan.offering; else delete resolved.offering;
    return resolved;
}

/**
 * Primlings to put on a rare piece before its next upgrade, so that the upgrade gets to `minChance`. Each one alone cannot fail and adds half
 * a point of grace, which stays on the piece. `preview` is the server's answer for it as it is; without one the usual grace of its level counts.
 * Null when it cannot get there, or for pieces and offerings this does not apply to.
 */
function craftPrimlingsNeeded(item, scrollName, offeringName, minChance, preview) {
    if (!item || offeringName !== CRAFT_PRIMLING || !craftRareItem(item.name)) return null;
    function chance(grace) {
        var bounds = localCraftChance("upgrade", [Object.assign({}, item, { grace: grace })], scrollName, offeringName);
        return bounds ? bounds.lower : 0;
    }
    var start = 0.2 * itemLevel(item);
    if (preview) {
        if (preview.chance >= minChance) return 0;
        start = Number(preview.grace) || 0;
        while (start < 15 && chance(start) < preview.chance - 1e-6) start += 0.05;
    }
    for (var count = 0; count <= 30; count++) if (chance(start + count * 0.5) >= minChance) return count;
    return null;
}

/** True when the next upgrade stays under Min %, also with the Primlings at hand. */
function craftChanceShort(kind, items, rule) {
    var scroll = productionScrollFor(kind, items, rule), bounds = localCraftChance(kind, items, scroll, rule.offering);
    var minChance = rule.minChance === undefined ? 1 : Number(rule.minChance);
    if (!bounds || bounds.lower >= minChance) return false;
    var extra = kind === "upgrade" ? craftPrimlingsNeeded(items[0], scroll, rule.offering, minChance) : null;
    return extra === null || craftMaterialStock(CRAFT_PRIMLING) <= extra;
}

/** Rare gear on the upgrade list uses Primlings, so a few are kept in stock. */
function craftPrimlingsWanted() {
    return craftOfferingAllowed(CRAFT_PRIMLING) && MERCHANT_CONFIG.production.enabled && MERCHANT_CONFIG.production.upgradeRules.some(function (rule) {
        return rule && G.items[rule.name] && craftRareItem(rule.name);
    });
}

/** Puts the missing Primlings on the piece one by one and returns the new preview, or the old one when there are not enough. */
async function craftStackPrimlings(index, scrollIndex, offeringIndex, minChance, preview) {
    var item = character.items[index], scroll = character.items[scrollIndex], offering = character.items[offeringIndex];
    if (!item || !scroll || !offering || !preview || !Number.isFinite(preview.chance) || preview.source === "local_bound") return preview;
    var count = craftPrimlingsNeeded(item, scroll.name, offering.name, minChance, preview), level = itemLevel(item);
    if (!count) return preview;
    if (merchantTotalItemQuantity(CRAFT_PRIMLING) <= count) {
        merchantActivity("production", item.name + " +" + level + " needs " + (count + 1) + " primlings to get over " + Math.round(minChance * 100) + "%.", "info");
        return preview;
    }
    merchantActivity("production", "Putting " + count + " primling" + (count === 1 ? "" : "s") + " on " + item.name + " +" + level + " first: " +
        (preview.chance * 100).toFixed(1) + "% is under " + Math.round(minChance * 100) + "%.", "info");
    var fingerprint = craftPropertyKey(item);
    for (var done = 0; done < count; done++) {
        merchantCheckpoint();
        var live = character.items[index];
        if (safeCraftState.pending || craftLedger.pending || !live || live.l || live.b || craftPropertyKey(live) !== fingerprint ||
            reservedForReturn(live) || (done === 0 && preview.intent && !craftIntentValid(preview.intent))) return null;
        var slot = findItem(CRAFT_PRIMLING, undefined, true);
        if (slot === -1) return preview;
        await merchantAwait("Primling", upgrade(index, null, slot));
        await waitQueue("upgrade", 30000);
        for (var until = now() + 2000; (!character.items[index] || character.items[index].name !== item.name) && now() < until;) await sleep(50);
        if (!character.items[index] || character.items[index].name !== item.name) return preview;
    }
    if (typeof invalidateInventoryCaches === "function") invalidateInventoryCaches();
    return await evaluateCraftChance("upgrade", [index], scrollIndex, findItem(CRAFT_PRIMLING, undefined, true), minChance);
}

/** Safety settings of the Upgrade & Compound window, and rules waiting for an offering that is neither in the bag nor known to be in the bank. */
function craftRuleBlocked(kind, items, rule) {
    var first = items[0];
    if (items.some(function (item) { return item.p === "legacy" || Array.isArray(item.ps) && item.ps.indexOf("legacy") !== -1; })) return true;
    if (craftTitled(first, kind) && !(rule.minChance >= craftTitledChance(rule))) return true;
    if (item_grade(first) > 2) return true;
    var scroll = productionScrollFor(kind, items, rule);
    if (craftIsRareScroll(scroll) && !craftRareAllowed(kind)) return true;
    if (rule.source && craftChanceShort(kind, items, rule)) return true;
    if (!rule.offering) return false;
    if (!craftOfferingAllowed(rule.offering)) return true;
    if (merchantTotalItemQuantity(rule.offering) > 0) return false;
    return now() < (craftOfferingRetryAt[rule.offering] || 0) || !craftMaterialStock(rule.offering);
}

function productionScrollFor(kind, items, rule) {
    var first = items && items[0];
    if (first && kind === "compound" && items.length === 1) items = [first, first, first];
    var base = first ? scrollFor(first, kind === "compound") : null;
    if (base && rule && rule.scroll && G.items[rule.scroll] && G.items[rule.scroll].grade >= item_grade(first)) return rule.scroll;
    var threshold = Number(rule && rule.higherScrollAt);
    if (!base || !Number.isFinite(threshold) || threshold <= 0 ||
        !MERCHANT_CONFIG.production.localChanceChecks || !G.items[base]) return base;

    threshold = Math.max(0, Math.min(100, threshold)) / 100;
    var baseGrade = Math.max(0, item_grade(first));
    var selected = base;
    for (var grade = baseGrade; grade <= 2; grade++) {
        var candidate = (kind === "compound" ? "cscroll" : "scroll") + grade;
        if (!G.items[candidate]) continue;
        var bounds = localCraftChance(kind, items, candidate, rule && rule.offering);
        if (!bounds) return selected;
        selected = candidate;
        if (bounds.lower >= threshold) return candidate;
    }
    return selected;
}

var CRAFT_BASE_CHANCES = {
    upgrade: [
        [null, .9999999, .98, .95, .7, .6, .4, .25, .15, .07, .024, .14, .11],
        [null, .99998, .97, .94, .68, .58, .38, .24, .14, .066, .018, .13, .10],
        [null, .97, .94, .92, .64, .52, .32, .232, .13, .062, .015, .12, .09]
    ],
    compound: [
        [null, .99, .75, .40, .25, .20, .10, .08, .05, .05, .05],
        [null, .90, .70, .40, .20, .15, .08, .05, .05, .05, .03],
        [null, .80, .60, .32, .16, .10, .05, .03, .03, .03, .02]
    ]
};

function localCraftChance(kind, items, scrollName, offeringName) {
    if (!MERCHANT_CONFIG.production.localChanceChecks || !CRAFT_BASE_CHANCES[kind] ||
        items.length !== (kind === "compound" ? 3 : 1) || items.some(function (item) { return !item || item.l; })) return null;
    var first = items[0], def = G.items[first.name], scroll = G.items[scrollName];
    var level = itemLevel(first), nextLevel = level + 1;
    if (!def || !def[kind] || !Number.isInteger(level) || level < 0 || !scroll ||
        scroll.type !== (kind === "compound" ? "cscroll" : "uscroll") || !Number.isFinite(scroll.grade) ||
        items.some(function (item) { return item.name !== first.name || itemLevel(item) !== level; })) return null;
    var grade = item_grade(first);
    var initialGrade = Number.isFinite(def.igrade) ? def.igrade : item_grade({ name: first.name, level: 0 });

    if (first.name === "lostearring") initialGrade = 2;
    var baseGrade = kind === "compound" && level >= 3 ? item_grade({ name: first.name, level: level - 2 }) : initialGrade;
    var row = CRAFT_BASE_CHANCES[kind][baseGrade];
    var base = row && row[nextLevel];
    if (!Number.isFinite(base) || !Number.isFinite(grade) || grade >= 4 || scroll.grade < grade) return null;
    var offering = offeringName && G.items[offeringName];
    if (offeringName && (!offering || offering.type !== "offering" || !Number.isFinite(offering.grade))) return null;
    var probability = base, high = 0, grace = 0, cap;

    var visibleGrace = items.reduce(function (sum, item) {
        return sum + (Number.isFinite(item.grace) ? Math.max(0, item.grace) : 0);
    }, 0);
    if (kind === "upgrade") {
        var initialGrace = Number.isFinite(def.igrace) ? def.igrace : [1, -1, -2][initialGrade];
        if (!Number.isFinite(initialGrace)) return null;
        grace = Math.max(0, Math.min(nextLevel + 1, visibleGrace + initialGrace));
        grace = base * grace / nextLevel + grace / 1000;
        if (scroll.grade > grade && nextLevel <= 10) { probability = probability * 1.2 + .01; high = 1; }
        if (offering) {
            if (offering.grade > grade + 1) { probability = probability * 1.7 + grace * 4; high = 1; }
            else if (offering.grade > grade) { probability = probability * 1.5 + grace * 1.2; high = 1; }
            else if (offering.grade === grade) probability = probability * 1.4 + grace;
            else if (offering.grade === grade - 1) probability = probability * 1.15 + grace / 3.2;
            else probability = probability * 1.08 + grace / 4;
        } else probability += Math.max(0, grace / 4.8 - .4 / Math.pow(nextLevel - .999, 2));
        cap = high ? Math.min(base + .36, base * 3) : Math.min(base + .24, base * 2);
    } else {
        if (scroll.grade > grade) { probability = probability * 1.1 + .001; high = scroll.grade - grade; }
        if (offering) {
            grace = .027 * (visibleGrace + .5);
            if (offering.grade > grade + 1) { probability = probability * 1.64 + grace * 2; high = 1; }
            else if (offering.grade > grade) { probability = probability * 1.48 + grace; high = 1; }
            else if (offering.grade === grade) probability = probability * 1.36 + Math.min(30 * .027, grace);
            else if (offering.grade === grade - 1) probability = probability * 1.15 + Math.min(25 * .019, grace) / Math.max(level - 2, 1);
            else probability = probability * 1.08 + Math.min(15 * .015, grace) / Math.max(level - 1, 1);
        } else probability += Math.min(25 * .007, .007 * visibleGrace) / Math.max(level - 1, 1);
        if (def.type === "booster") return { lower: .9999999999999, upper: .9999999999999 };
        cap = Math.min(base * (3 + high * .6), base + .2 + high * .05);
    }
    return { lower: Math.max(0, Math.min(1, probability, cap)), upper: Math.min(1, cap) };
}

async function evaluateCraftChanceRaw(kind, indices, scrollIndex, offeringIndex, minChance) {
    var items = indices.map(function (index) { return character.items[index]; });
    var scroll = character.items[scrollIndex];
    var offering = offeringIndex == null ? null : character.items[offeringIndex];
    var bounds = scroll && localCraftChance(kind, items, scroll.name, offering && offering.name);
    if (bounds && (bounds.lower >= minChance || bounds.upper < minChance)) {
        return { chance: bounds.lower >= minChance ? bounds.lower : bounds.upper, source: "local_bound" };
    }

    return kind === "upgrade" ? upgrade(indices[0], scrollIndex, offeringIndex, true) :
        compound(indices[0], indices[1], indices[2], scrollIndex, offeringIndex, true);
}

async function evaluateCraftChance(kind, indices, scrollIndex, offeringIndex, minChance) {
    var intent = captureCraftIntent(kind, indices, scrollIndex, offeringIndex);
    if (!intent) return null;
    safeCraftPreviewActive = true;
    try {
        var preview = await evaluateCraftChanceRaw(kind, indices, scrollIndex, offeringIndex, minChance);
        return preview ? Object.assign({}, preview, { intent: intent }) : null;
    } finally { safeCraftPreviewActive = false; }
}

function craftRejectionKey(kind, items, offering, minChance, scrollName) {
    return JSON.stringify([G.version || null, MERCHANT_CONFIG.production.localChanceChecks, kind, items.map(function (item) {
        return [item.name, itemLevel(item), item.grace || 0];
    }).sort(), scrollName || scrollFor(items[0], kind === "compound"), offering || null, minChance]);
}

function craftRejection(kind, items, offering, minChance, scrollName) {
    if (!items.length || items.some(function (item) { return !item; })) return null;
    scrollName = scrollName || scrollFor(items[0], kind === "compound");
    var key = craftRejectionKey(kind, items, offering, minChance, scrollName);
    var record = mrt.rejectedCrafts[key];
    if (record && now() >= record.retryAt) {
        delete mrt.rejectedCrafts[key];
        record = null;
    }
    if (!record) {
        var bounds = localCraftChance(kind, items, scrollName, offering);
        if (bounds && bounds.upper < minChance) {
            rememberCraftRejection(kind, items, offering, minChance, { chance: bounds.upper, source: "local_bound" }, scrollName);
            record = mrt.rejectedCrafts[key];
        }
    }
    return record || null;
}

function rememberCraftRejection(kind, items, offering, minChance, preview, scrollName) {
    var validChance = preview && Number.isFinite(preview.chance);
    var reason = items[0].name + " +" + itemLevel(items[0]) + ": " +
        (validChance ? (preview.source === "local_bound" ? "at most " : "") + (preview.chance * 100).toFixed(1) + "% chance; needs " +
            (minChance * 100).toFixed(0) + "%" : "chance preview unavailable");
    var record = {
        kind: kind, name: items[0].name, level: itemLevel(items[0]),
        offering: offering, minChance: minChance, scrollName: scrollName || scrollFor(items[0], kind === "compound"), reason: reason,
        retryAt: now() + (validChance ? MERCHANT_CONFIG.production.rejectedChanceRetryMs : 30000)
    };
    mrt.rejectedCrafts[craftRejectionKey(kind, items, offering, minChance, record.scrollName)] = record;
    setMerchantStep("Deferred " + reason);
    merchantActivity("production", "Deferred " + reason + ". Recheck in " +
        merchantFormatDuration(record.retryAt - now()) + ".", "info");
}

function activeCraftDeferral() {
    for (var key in mrt.rejectedCrafts) {
        var record = mrt.rejectedCrafts[key];
        if (now() >= record.retryAt) { delete mrt.rejectedCrafts[key]; continue; }
        var count = record.kind === "compound" ? 3 : 1;
        var items = findItems(record.name, record.level).slice(0, count).map(function (i) { return character.items[i]; });
        if (items.length === count && craftRejectionKey(record.kind, items, record.offering, record.minChance, record.scrollName) === key) return record;
    }
    return null;
}

function eligibleCraftIndices(kind, name, level, offering, minChance, rule, job) {
    var indices = findItems(name, level);
    if (job) {
        if (!job.fingerprint) return [];
        var preferred = kind === "upgrade" ? [job.index] : job.indexes;
        indices = indices.filter(function (index) {
            var item = character.items[index];
            return item && !item.l && !item.b && !reservedForReturn(item) &&
                craftPropertyKey(item) === job.fingerprint && merchantProductionPolicyActive(item, kind);
        }).sort(function (a, b) { return Number(preferred.includes(b)) - Number(preferred.includes(a)); });
    }
    var groups = kind === "compound" ? matchingCraftGroups(indices) : indices.map(function (index) { return [index]; });
    while (groups.length) {
        var group = groups.shift();
        var items = group.map(function (i) { return character.items[i]; });
        if (job) {
            var source = merchantProductionRule(name, kind);
            if (!source || source !== (rule.source || rule)) continue;
            var current = craftRuleFor(kind, items, source);
            if (current.offering !== offering || (current.minChance === undefined ? 1 : current.minChance) > minChance ||
                productionScrollFor(kind, items, current) !== productionScrollFor(kind, items, rule) ||
                !merchantProductionJobAllowed(kind, items, current, false)) continue;
        }
        var scrollName = rule ? productionScrollFor(kind, items, rule) : null;
        if (!craftRejection(kind, items, offering, minChance, scrollName)) return group;
    }
    return [];
}

function craftSuppliesAvailable(item, kind, offering, rule) {
    var scrollName = item ? productionScrollFor(kind, [item], rule) : null;
    return item && findItem(scrollName, undefined, true) !== -1 &&
        (!offering || findItem(offering, undefined, true) !== -1) &&
        !!craftFundingPlan([scrollName, offering]);
}

var LUCKY_SLOT_IMPORT_KEY = alStorageKey(character.name, "LuckySlotCalibration", "lucky_slot_calibration_rolls_v2", "droid_lucky_slot_import_v2");
var LUCKY_SLOT_OWN_KEY = alStorageKey(character.name, "LuckySlotCalibration", "observed", "droid_lucky_slot_observed_v1");
var LUCKY_SLOT_STATUS_KEY = alStorageKey(character.name, "LuckySlotCalibration", "status", "droid_lucky_slot_status_v1");
var LUCKY_SLOT_COUNT = 42;
var LUCKY_SLOT_SURE = 0.999;
var luckySlotSocket = null, luckySlotLastRoll = "", luckySlotCheckedAt = 0;

/**
 * How likely each bag slot is the lucky one. The server improves 60% of the upgrade rolls made in that slot: 0.75% show as
 * 0000 instead of 0.01%, and 1.48% are above 0.963 instead of 3.69%.
 */
function luckySlotOdds(sources) {
    var scores = [];
    for (var slot = 0; slot < LUCKY_SLOT_COUNT; slot++) {
        var score = 0;
        sources.forEach(function (rolls) {
            var seen = rolls && rolls[slot];
            if (!seen) return;
            var total = Math.max(0, Number(seen.total) || 0), zero = Math.min(total, Math.max(0, Number(seen.zero) || 0));
            var high = Math.min(total - zero, Math.max(0, Number(seen.high) || 0));
            score += zero * Math.log(0.007486 / 0.0001) + high * Math.log(0.01476 / 0.0369) + (total - zero - high) * Math.log(0.977754 / 0.963);
        });
        scores.push(score);
    }
    var top = Math.max.apply(null, scores), weights = scores.map(function (score) { return Math.exp(score - top); });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);
    return weights.map(function (weight) { return weight / sum; });
}

/** What is known so far, published for the dashboard. */
function luckySlotStatus() {
    var sources = [get(LUCKY_SLOT_IMPORT_KEY), get(LUCKY_SLOT_OWN_KEY)], odds = luckySlotOdds(sources), best = odds.indexOf(Math.max.apply(null, odds));
    function rolls(slot) { return sources.reduce(function (sum, source) { return sum + (Number(source && source[slot] && source[slot].total) || 0); }, 0); }
    var total = odds.reduce(function (sum, _, slot) { return sum + rolls(slot); }, 0);
    return { best: total ? best : null, chance: total ? odds[best] : 0, found: odds[best] >= LUCKY_SLOT_SURE && rolls(best) >= 100, total: total, odds: odds,
        rolls: odds.map(function (_, slot) { return rolls(slot); }) };
}

/** Counts one packet of the running upgrade. The digits come one by one, the last one first, and the full roll can come twice. */
function luckySlotObserve(data) {
    var p = data && data.p, slot = Number(data && data.num);
    if (!p || !Array.isArray(p.nums) || !/^scroll\d$/.test(String(p.scroll)) || !(slot >= 0 && slot < LUCKY_SLOT_COUNT)) return false;
    if (p.nums.length < 4) { luckySlotLastRoll = ""; return false; }
    var digits = p.nums.slice(0, 4).reverse().join(""), key = slot + ":" + digits;
    if (!/^\d{4}$/.test(digits) || key === luckySlotLastRoll) return false;
    luckySlotLastRoll = key;
    var own = get(LUCKY_SLOT_OWN_KEY) || {}, seen = own[slot] || { zero: 0, high: 0, total: 0 };
    seen.total++;
    if (digits === "0000") seen.zero++;
    else if (Number(digits) > 9630) seen.high++;
    own[slot] = seen;
    set(LUCKY_SLOT_OWN_KEY, own);
    set(LUCKY_SLOT_STATUS_KEY, Object.assign(luckySlotStatus(), { at: now() }));
    return true;
}

/** Listens to the game's upgrade rolls, also after a reconnect, and keeps the published numbers up to date after an import. */
function luckySlotWatch() {
    if (now() - luckySlotCheckedAt < 10000) return;
    luckySlotCheckedAt = now();
    var socket = typeof parent !== "undefined" && parent.socket;
    if (socket && socket !== luckySlotSocket && typeof socket.on === "function") {
        luckySlotSocket = socket;
        socket.on("q_data", function (data) {
            try { luckySlotObserve(data); } catch (error) { logError("Lucky slot", error); }
        });
    }
    var status = luckySlotStatus(), saved = get(LUCKY_SLOT_STATUS_KEY);
    if (!saved || saved.total !== status.total || saved.best !== status.best) set(LUCKY_SLOT_STATUS_KEY, Object.assign(status, { at: now() }));
}

/** The lucky slot once it is known, else a likely one, so that ordinary upgrades find it. */
function luckySlotPick() {
    if (MERCHANT_CONFIG.production.policy && MERCHANT_CONFIG.production.policy.slotMode === "off") return -1;
    var status = luckySlotStatus();
    if (status.found) return status.best;
    for (var slot = 0, left = Math.random(); slot < LUCKY_SLOT_COUNT; slot++) if ((left -= status.odds[slot]) <= 0) return slot;
    return status.best === null ? -1 : status.best;
}

/** Moves the piece to the slot to upgrade in. Returns how bag slots moved: old slot to new slot. */
async function luckySlotPlace(index) {
    var stay = function (slot) { return slot; }, target = -1;
    try {
        target = luckySlotPick();
        var item = character.items[index], other = character.items[target];
        if (target < 0 || target === index || target >= (typeof merchantBagSize === "function" ? merchantBagSize() : 42) || !item || other && other.name === "placeholder") return stay;
        var wanted = craftItemIdentity(item);
        Promise.resolve(swap(index, target)).catch(function () { });
        for (var until = now() + 1500; craftItemIdentity(character.items[target]) !== wanted && now() < until;) await sleep(50);
        if (typeof invalidateInventoryCaches === "function") invalidateInventoryCaches();
        if (craftItemIdentity(character.items[target]) !== wanted) return stay;
    } catch (error) {
        logError("Lucky slot", error);
        return stay;
    }
    return function (slot) { return slot === index ? target : slot === target ? index : slot; };
}
