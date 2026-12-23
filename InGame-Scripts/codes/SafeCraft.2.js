var SAFE_CRAFT_KEY = alStorageKey(character.name, "SafeCraft", "state", "droid_safe_craft_v1_" + character.name);
var safeCraftState = get(SAFE_CRAFT_KEY) || { sequence: 0, pending: null, last: null,
    counts: { attempted: 0, succeeded: 0, failed: 0, destroyed: 0, rejected: 0, unresolved: 0 } };
var safeCraftPreviewActive = false;
var safeCraftAwaitingAck = false;

function craftItemIdentity(item) {
    if (!item) return "null";
    var ordered = {};
    Object.keys(item).sort().forEach(function (key) { ordered[key] = item[key]; });
    return JSON.stringify(ordered);
}

var _craftPropertyKeyCache = typeof WeakMap !== "undefined" ? new WeakMap() : null;
function craftPropertyKey(item) {
    if (!item) return "null";
    if (_craftPropertyKeyCache) {
        var cached = _craftPropertyKeyCache.get(item);
        if (cached !== undefined) return cached;
    }
    var properties = {};
    Object.keys(item).sort().forEach(function (key) {

        if (["q", "grace", "rid", "o", "oo", "v"].indexOf(key) === -1) properties[key] = item[key];
    });
    if (properties.level === undefined) properties.level = 0;
    var result = JSON.stringify(Object.keys(properties).sort().reduce(function (out, key) {
        out[key] = properties[key]; return out;
    }, {}));
    if (_craftPropertyKeyCache) _craftPropertyKeyCache.set(item, result);
    return result;
}

function matchingCraftGroups(indices) {
    var groups = {};
    indices.forEach(function (index) {
        var item = character.items[index];
        if (!item || item.l || item.b || item.p === "legacy" || (G.items[item.name] && G.items[item.name].type === "booster")) return;
        var key = craftPropertyKey(item);
        (groups[key] || (groups[key] = [])).push(index);
    });
    var result = [];
    Object.keys(groups).forEach(function (key) {

        while (groups[key].length >= 3) result.push(groups[key].splice(0, 3));
    });
    return result;
}

function craftInventoryCounts() {
    var counts = {};
    character.items.forEach(function (item) {
        if (item) { var key = craftPropertyKey(item); counts[key] = (counts[key] || 0) + (item.q || 1); }
    });
    return counts;
}

function craftInventoryCountsForReconciliation(pending) {
    var actual = craftInventoryCounts();
    if (!pending || !pending.inventoryUncertain) return actual;
    var before = pending.before;
    if (!before || typeof before !== "object") return null;
    var quarantined = pending.quarantinedItems || {};
    var outputKeys = [pending.outputKey, pending.luckyOutputKey].filter(Boolean);

    Object.keys(actual).forEach(function (key) {
        var beforeCount = Math.max(0, Number(before[key]) || 0);
        var quarantinedCount = Math.max(0, Number(quarantined[key]) || 0);
        var cap = Math.max(beforeCount, quarantinedCount) +
            (outputKeys.indexOf(key) !== -1 ? 1 : 0);
        actual[key] = Math.min(actual[key], cap);
    });
    return actual;
}

function captureCraftIntent(kind, indices, scrollIndex, offeringIndex) {
    if (safeCraftState.pending || indices.length !== (kind === "compound" ? 3 : 1)) return null;
    var slots = indices.concat([scrollIndex], offeringIndex == null ? [] : [offeringIndex]);
    if (new Set(slots).size !== slots.length) return null;
    var items = slots.map(function (index) { return character.items[index]; });
    if (items.some(function (item) { return !item || item.l || item.b; })) return null;
    if (kind === "compound" && matchingCraftGroups(indices).length !== 1) return null;
    var snapshot = slots.map(function (index) { return { index: index, identity: craftItemIdentity(character.items[index]) }; });
    var before = craftInventoryCounts(), expected = Object.assign({}, before);
    slots.forEach(function (index) {
        var key = craftPropertyKey(character.items[index]); expected[key]--;
    });
    var output = Object.assign({}, items[0], { level: (items[0].level || 0) + 1 });
    var lucky = Object.assign({}, output, { ps: (output.ps || []).slice() });
    if (lucky.p && lucky.ps.indexOf(lucky.p) === -1) lucky.ps.push(lucky.p);
    if (lucky.ps.indexOf("lucky") === -1) lucky.ps.push("lucky");
    lucky.p = "lucky";
    return { kind: kind, indices: indices.slice(), slots: snapshot, scrollIndex: scrollIndex,
        offeringIndex: offeringIndex, before: before, failure: expected,
        outputKey: craftPropertyKey(output), luckyOutputKey: craftPropertyKey(lucky), createdAt: now() };
}

function craftIntentValid(intent) {
    return !!intent && !character.rip && !character.stunned &&
        intent.slots.every(function (slot) {
            var item = character.items[slot.index];
            return item && !item.l && !item.b && craftItemIdentity(item) === slot.identity;
        });
}

function craftCountsMatch(expected, actual, keys) {
    return keys.every(function (key) { return (expected[key] || 0) === (actual[key] || 0); });
}

function finishSafeCraft(outcome) {
    var pending = safeCraftState.pending;
    if (!pending) return null;
    safeCraftState.counts[outcome]++;
    if (outcome === "failed") safeCraftState.counts.destroyed += pending.indices.length;
    safeCraftState.last = { id: pending.id, outcome: outcome, at: now(), kind: pending.kind };
    safeCraftState.pending = null;
    set(SAFE_CRAFT_KEY, safeCraftState);
    return outcome;
}

function reconcileSafeCraft() {
    var pending = safeCraftState.pending;
    if (!pending || safeCraftAwaitingAck || (character.q && character.q[pending.kind])) return null;

    if (typeof pending.result === "boolean") return finishSafeCraft(pending.result ? "succeeded" : "failed");
    var actual = craftInventoryCountsForReconciliation(pending);
    if (!actual) return null;
    var keys = Object.keys(pending.failure).filter(function (key) { return pending.failure[key] !== pending.before[key]; });
    if (keys.indexOf(pending.outputKey) === -1) keys.push(pending.outputKey);
    var variants = [pending.outputKey, pending.luckyOutputKey].filter(Boolean);
    for (var variant of variants) {
        var success = Object.assign({}, pending.failure);
        success[variant] = (success[variant] || 0) + 1;
        if (pending.result !== false && craftCountsMatch(success, actual, keys.concat([variant]))) return finishSafeCraft("succeeded");
    }
    if (pending.result !== true && craftCountsMatch(pending.failure, actual, keys)) return finishSafeCraft("failed");
    return null;
}

async function submitSafeCraft(intent, submit) {
    if ((typeof alIsStopped === "function" && alIsStopped()) || safeCraftState.pending || !craftIntentValid(intent)) return { deferred: true };
    intent.id = character.name + "-" + (++safeCraftState.sequence) + "-" + now();
    safeCraftState.pending = intent;
    safeCraftState.counts.attempted++;
    set(SAFE_CRAFT_KEY, safeCraftState);
    try {
        var timeout;
        var result;
        try {
            safeCraftAwaitingAck = true;
            var craftRaces = [submit(), new Promise(function (_, reject) {
                timeout = alTrackTimeout(function () { reject(new Error("Craft acknowledgement timed out")); }, 30000);
                if (timeout === null) reject(alLifecycleAbortError());
            })];
            if (typeof alLifecycleStoppedPromise === "function") {
                craftRaces.push(alLifecycleStoppedPromise().then(function () { throw alLifecycleAbortError(); }));
            }
            result = await Promise.race(craftRaces);
        } finally { safeCraftAwaitingAck = false; clearTimeout(timeout); }
        if (!result || typeof result.success !== "boolean") throw new Error("Craft result unconfirmed");
        intent.result = result.success;
        set(SAFE_CRAFT_KEY, safeCraftState);
        var deadline = now() + 2000;
        do {
            if (typeof alIsStopped === "function" && alIsStopped()) return { deferred: true, stopped: true };
            var outcome = reconcileSafeCraft();
            if (!outcome && safeCraftState.last && safeCraftState.last.id === intent.id) outcome = safeCraftState.last.outcome;
            if (outcome) return { success: outcome === "succeeded", reconciled: true };
            await sleep(100);
        } while (now() < deadline);
        throw new Error("Craft result awaits inventory reconciliation");
    } catch (error) {
        if (error && error.alStopped) {
            if (safeCraftState.pending && !safeCraftState.pending.unresolved) {
                safeCraftState.pending.unresolved = true;
                safeCraftState.counts.unresolved++;
                set(SAFE_CRAFT_KEY, safeCraftState);
            }
            return { deferred: true, stopped: true };
        }

        var noStart = ["distance", "cant_in_bank", "no_item", "item_locked", "max_level", "misc_fail"];
        if (error && error.failed === true && error.place === intent.kind && intent.result === undefined &&
            noStart.indexOf(error.response || error.reason) !== -1) {
            finishSafeCraft("rejected");
            return { rejected: true, deferred: true };
        }
        if (safeCraftState.pending && !safeCraftState.pending.unresolved) {
            safeCraftState.pending.unresolved = true;
            safeCraftState.counts.unresolved++;
            set(SAFE_CRAFT_KEY, safeCraftState);
        }
        throw error;
    }
}

function craft_safety_status() { show_json(safeCraftState); }

function craft_reconcile_not_started() {

    var pending = safeCraftState.pending;
    if (!pending || pending.result !== undefined || (character.q && character.q[pending.kind]) || !craftIntentValid(pending)) return false;
    finishSafeCraft("rejected");
    return true;
}

