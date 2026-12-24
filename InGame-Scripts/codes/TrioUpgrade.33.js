var trioGearUpgradeBusy = false;
var trioGearUpgradeRetryAt = 0;
var trioGearUpgradeLastLog = null;
var trioUpgradeDropCache = {};
var trioUpgradeDropCacheSignature = null;
var trioUpgradeDropCacheRefs = null;

function trioGearItemScore(item) {
    if (!item || !G.items || !G.items[item.name]) return 0;
    if (typeof autoGearItemPower === "function") {
        return autoGearItemPower(G.items[item.name], Number(item.level) || 0);
    }
    var definition = G.items[item.name];
    return Math.max(0, Number(definition.tier) || 0) * 2 +
        Math.max(0, Number(definition.g) || 0) / 1000 + (Number(item.level) || 0);
}

function trioGearTargetSatisfied(worn, target) {
    if (!worn) return false;
    if (worn.name === target.name && itemLevel(worn) >= (target.level || 0)) return true;
    if (worn.l || worn.b) return true;
    return trioGearItemScore(worn) > trioGearItemScore(target);
}

function trioGearUpgradeTarget(state) {
    if (!state || !state.ctype || !GEAR_TIERS || !GEAR_TIERS[String(state.ctype).toLowerCase()]) return null;
    var equipment = state.equipment || {};
    for (var tier = 1; tier <= 3; tier++) {
        var specs = getGearTier(state.ctype, tier);
        if (!specs) continue;
        for (var i = 0; i < GEAR_TIER_SLOTS.length; i++) {
            var slot = GEAR_TIER_SLOTS[i];
            if (slot === "elixir") continue;
            var target = specs[i];
            if (!target || !G.items || !G.items[target.name]) continue;
            var worn = equipment[slot];
            if (trioGearTargetSatisfied(worn, target)) continue;
            var definition = G.items[target.name];
            if ((definition.class && definition.class.indexOf(state.ctype) === -1) ||
                (definition.level && (state.level || 0) < definition.level)) continue;
            return { name: target.name, level: target.level || 0, slot: slot,
                tier: tier, ctype: state.ctype, member: state.name };
        }
    }
    return null;
}

function trioUpgradeTargets(states) {
    var targets = {};
    (states || []).forEach(function (state) {
        var target = trioGearUpgradeTarget(state);
        if (target) targets[target.name] = true;
    });
    return targets;
}

function trioUpgradeGearSignature(states) {
    return (states || []).slice().sort(function (a, b) {
        return String(a.name || "").localeCompare(String(b.name || ""));
    }).map(function (state) {
        return [state.name || "", state.ctype || "", state.level || 0,
            JSON.stringify(state.equipment || {})].join(":");
    }).join("|") + "|luck:" + (Number(character.luckm) || 1);
}

function trioUpgradeExpectedDropRate(monsterType, states) {
    if (typeof autoDropTablesForMonster !== "function" || typeof autoDropRows !== "function" ||
        typeof estimatedKillSeconds !== "function") return 0;
    var signature = trioUpgradeGearSignature(states);
    var refs = { drops: autoDropData(), maps: G.maps, items: G.items, monsters: G.monsters };
    if (signature !== trioUpgradeDropCacheSignature || !trioUpgradeDropCacheRefs ||
        trioUpgradeDropCacheRefs.drops !== refs.drops || trioUpgradeDropCacheRefs.maps !== refs.maps ||
        trioUpgradeDropCacheRefs.items !== refs.items || trioUpgradeDropCacheRefs.monsters !== refs.monsters) {
        trioUpgradeDropCache = {};
        trioUpgradeDropCacheSignature = signature;
        trioUpgradeDropCacheRefs = refs;
    }
    var targets = trioUpgradeTargets(states);
    if (!Object.keys(targets).length) return 0;
    var monster = monsterPlanningStats(monsterType) || {};
    var monsterStamp = [Number(monster.level) || 1, Number(monster.hp) || 1].join(":");
    var cached = trioUpgradeDropCache[monsterType];
    var expected = cached && cached.stamp === monsterStamp ? cached.expected : undefined;
    if (expected === undefined) {
        var rows = [];
        autoDropTablesForMonster(monsterType).forEach(function (source) {
            var scale = source.kind === "map" ? Math.max(0.1, Number(character.luckm) || 1) :
                Math.max(0.1, Number(character.luckm) || 1) * Math.max(1, Number(monster.level) || 1);
            autoDropRows(source.table, source.kind, scale, Math.max(1, Number(monster.hp) || 1), rows, 0, {});
        });
        expected = rows.reduce(function (total, row) {
            return targets[row.type] ? total + row.chance * row.count : total;
        }, 0);
        trioUpgradeDropCache[monsterType] = { expected: expected, stamp: monsterStamp };
    }
    return expected / Math.max(0.35, estimatedKillSeconds(monsterType, states));
}

function trioGearUpgradeRequestForCharacter() {
    if (autoTargetGoal !== "upgrade" || !character || !character.name) return null;
    var target = trioGearUpgradeTarget({
        name: character.name,
        ctype: character.ctype,
        level: character.level,
        equipment: equippedGearSnapshot()
    });
    if (!target) return null;
    var alreadyHeld = (character.items || []).some(function (item) {
        return item && item.name === target.name && !item.l && !item.b;
    });
    return alreadyHeld ? null : {
        name: target.name,
        level: target.level,
        slot: target.slot,
        tier: target.tier,
        ctype: target.ctype,
        requestedAt: now()
    };
}

function trioUpgradeInventoryIndex(target) {
    var best = -1;
    for (var i = 0; i < (character.items || []).length; i++) {
        var item = character.items[i];
        if (!item || item.name !== target.name || item.l || item.b) continue;
        if (best < 0 || itemLevel(item) > itemLevel(character.items[best])) best = i;
    }
    return best;
}

async function trioUpgradeInventoryItem(target, initialIndex) {
    var initial = character.items[initialIndex];
    if (!initial || initial.name !== target.name || initial.l || initial.b ||
        itemLevel(initial) >= target.level || !character.c || !character.c.town) return false;
    var identity = craftPropertyKey(initial);
    var scrollName = scrollForUpgrade(initial);
    if (!scrollName || !G.items[scrollName]) return false;
    var scrollIndex = locate_item(scrollName);
    if (scrollIndex < 0) {
        var price = Number(G.items[scrollName].g) || 0;
        if (!price || character.gold - price < CONFIG.maintenanceGoldReserve) return false;
        await alGoToNpc("scrolls");
        if (scriptPaused || character.rip || safeCraftState.pending ||
            character.gold - price < CONFIG.maintenanceGoldReserve) return false;
        await buy(scrollName, 1);
    }
    await alGoToNpc("newupgrade");
    if (scriptPaused || character.rip || safeCraftState.pending) return false;
    var index = character.items.findIndex(function (item) {
        return item && !item.l && !item.b && item.name === target.name &&
            craftPropertyKey(item) === identity && itemLevel(item) < target.level;
    });
    scrollIndex = locate_item(scrollName);
    if (index < 0 || scrollIndex < 0) return false;
    var intent = captureCraftIntent("upgrade", [index], scrollIndex);
    if (!intent) return false;
    safeCraftPreviewActive = true;
    try {
        var preview = await upgrade(index, scrollIndex, null, true);
        if (!preview || !Number.isFinite(preview.chance) ||
            preview.chance < CONFIG.maintenanceMinUpgradeChance || scriptPaused) {
            trioGearUpgradeRetryAt = now() + Math.max(60000, CONFIG.maintenanceRetryMs || 0);
            return "skipped";
        }
        var result = await submitSafeCraft(intent, function () { return upgrade(index, scrollIndex); });
        if (result.deferred) return false;
        if (result.success) {
            game_log("Gear Tiers: upgraded " + target.name + " to +" + (itemLevel(initial) + 1) +
                " (target +" + target.level + ").", "green");
        }
        trioGearUpgradeRetryAt = now() + Math.max(5000, CONFIG.maintenanceRetryMs || 0);
        return result.success;
    } finally {
        safeCraftPreviewActive = false;
    }
}

async function trioGearUpgradeStep() {
    if (trioGearUpgradeBusy || now() < trioGearUpgradeRetryAt || autoTargetGoal !== "upgrade" || scriptPaused || character.rip ||
        safeCraftState.pending || safeCraftPreviewActive || courierTransferActive ||
        courierEquipmentActive ||
        (character.q && (character.q.upgrade || character.q.compound))) return false;
    var target = trioGearUpgradeTarget({ name: character.name, ctype: character.ctype,
        level: character.level, equipment: equippedGearSnapshot() });
    if (!target) return false;
    var worn = character.slots && character.slots[target.slot];
    if (target.slot === "mainhand" && worn && trioKeepsSpare(worn)) return false;
    trioGearUpgradeBusy = true;
    try {
        var index = trioUpgradeInventoryIndex(target);
        if (index < 0) return false;
        var candidate = character.items[index];
        if (itemLevel(candidate) < target.level) return trioUpgradeInventoryItem(target, index);
        if (worn && trioGearItemScore(worn) > trioGearItemScore(candidate)) return false;
        var expected = craftItemIdentity(candidate);
        var equipped = await equip(index, target.slot);
        if (equipped && (equipped.failed || equipped.success === false)) throw equipped;
        var deadline = now() + 2000;
        while (now() < deadline) {
            if (craftItemIdentity(character.slots[target.slot]) === expected) {
                trioActivity("gear", "Equipped " + target.name + " for " + target.slot +
                    " (Gear Tiers " + target.tier + ").", "success");
                return true;
            }
            await sleep(100);
        }
        return false;
    } catch (error) {
        var message = error && (error.reason || error.message) || "gear step failed";
        if (trioGearUpgradeLastLog !== message) {
            trioGearUpgradeLastLog = message;
            game_log("Gear Tiers upgrade paused: " + message, "orange");
        }
        return false;
    } finally {
        trioGearUpgradeBusy = false;
        publishOwnState();
    }
}

trioInterval(function () {
    if (autoTargetGoal === "upgrade") trioGearUpgradeStep();
}, 5000);
