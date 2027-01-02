function starterLoadout() {
    if (role === "rogue") return [];
    return [{ name: STARTER_WEAPON[role], slot: "mainhand" }].concat(STARTER_ARMOR);
}

function findBestInventoryItem(itemName) {
    var best = -1;
    character.items.forEach(function (item, index) {
        if (!item || item.name !== itemName || item.l) return;
        if (best === -1 || itemLevel(item) > itemLevel(character.items[best])) best = index;
    });
    return best;
}

function equippedStarter(spec) {
    var equipped = character.slots[spec.slot];
    return equipped && equipped.name === spec.name ? equipped : null;
}

async function buyStarterLoadout() {
    var loadout = starterLoadout();
    var neededSpecs = loadout.filter(function (spec) {
        var equipped = equippedStarter(spec);
        return !equipped && !character.slots[spec.slot] && findBestInventoryItem(spec.name) === -1;
    });
    if (!neededSpecs.length) return false;

    await alGoToNpc("basics");

    for (var i = 0; i < neededSpecs.length; i++) {
        var spec = neededSpecs[i];
        var equipped = equippedStarter(spec);
        var inventoryIndex = findBestInventoryItem(spec.name);

        if (equipped || inventoryIndex !== -1) continue;

        var price = (G.items[spec.name] && G.items[spec.name].g) || 0;
        if (character.gold < price) {
            game_log("Not enough gold for starter " + spec.name + ".", "orange");
            continue;
        }

        try {
            await buy(spec.name, 1);
            game_log("Bought starter " + spec.name + ".", "green");
        } catch (error) {
            game_log("Could not buy " + spec.name + ": " +
                (error.reason || error.message || "purchase failed"), "orange");
        }
    }
    return true;
}

function starterUpgradeCount() {
    var count = 0;
    starterLoadout().forEach(function (spec) {
        var equipped = equippedStarter(spec);
        if (!equipped) return;
        count += Math.max(0, CONFIG.starterUpgradeLevel - itemLevel(equipped));
    });
    return count;
}

async function buyStarterUpgradeScrolls() {
    var needed = Math.max(0, starterUpgradeCount() - quantity("scroll0"));
    if (!needed) return;

    await alGoToNpc("scrolls");
    await buy("scroll0", needed);
    game_log("Bought " + needed + " starter upgrade scroll(s).", "green");
}

/**
 * Spare-gear upgrade helpers.  The starter-loadout and maintenance upgrades below depend
 * on them, so they have to be loaded in Lite as well as Full (they used to live in
 * TrioDashboard.8.js).
 */
function trioSpareIndices(spec) {
    var current = character.slots[spec.slot];
    if (!current || current.name !== spec.name) return [];
    var baseline = craftPropertyKey(Object.assign({}, current, { level: 0 }));
    return character.items.map(function (_, index) { return index; }).filter(function (index) {
        var item = character.items[index];
        return item && !item.l && !item.b && item.name === spec.name &&
            craftPropertyKey(Object.assign({}, item, { level: 0 })) === baseline;
    }).sort(function (a, b) { return itemLevel(character.items[b]) - itemLevel(character.items[a]); });
}

async function equipFinishedSpare(spec) {
    if (safeCraftState.pending || safeCraftPreviewActive || courierTransferActive || character.rip) return false;
    var current = character.slots[spec.slot];
    var index = trioSpareIndices(spec).find(function (slot) { return itemLevel(character.items[slot]) > itemLevel(current); });
    if (index === undefined) return false;
    var expected = craftItemIdentity(character.items[index]);
    var result = await equip(index, spec.slot);
    if (result && (result.failed || result.success === false)) return false;
    var deadline = now() + 2000;
    while (now() < deadline) {
        if (craftItemIdentity(character.slots[spec.slot]) === expected) return true;
        await sleep(100);
    }
    game_log("Spare equip awaiting inventory confirmation: " + spec.name, "orange");
    return false;
}

async function performSpareUpgrade(spec, targetLevel) {
    if (safeCraftState.pending || safeCraftPreviewActive || scriptPaused || character.rip || courierTransferActive) return false;
    if (await equipFinishedSpare(spec)) return true;
    var equipped = character.slots[spec.slot];
    if (!equipped || equipped.name !== spec.name || itemLevel(equipped) >= targetLevel) return false;
    var index = trioSpareIndices(spec)[0];

    if (index === undefined) return false;
    var scrollName = scrollForUpgrade(character.items[index]);
    if (!scrollName || !G.items[scrollName]) return false;
    var scrollIndex = locate_item(scrollName);
    if (scrollIndex < 0) {
        var price = G.items[scrollName].g;
        if (!Number.isFinite(price) || character.gold - price < CONFIG.maintenanceGoldReserve) return false;
        await alGoToNpc("scrolls");
        if (character.gold - price < CONFIG.maintenanceGoldReserve || safeCraftState.pending || character.rip) return false;
        await buy(scrollName, 1);
    }
    await alGoToNpc("newupgrade");
    index = trioSpareIndices(spec)[0];
    scrollIndex = locate_item(scrollName);
    if (index === undefined || scrollIndex < 0 || scrollForUpgrade(character.items[index]) !== scrollName) return false;
    var intent = captureCraftIntent("upgrade", [index], scrollIndex);
    if (!intent) return false;
    safeCraftPreviewActive = true;
    try {
        var preview = await upgrade(index, scrollIndex, null, true);
        if (!preview || !Number.isFinite(preview.chance) || preview.chance < CONFIG.maintenanceMinUpgradeChance || scriptPaused)
            return "skipped";
        var result = await submitSafeCraft(intent, function () { return upgrade(index, scrollIndex); });
        if (result.deferred) return "skipped";
        return result.success;
    } finally {
        safeCraftPreviewActive = false;
        if (!safeCraftState.pending) await equipFinishedSpare(spec);
    }
}

async function upgradeStarterLoadout() {
    for (var spec of starterLoadout()) {
        if (safeCraftState.pending) break;
        for (var attempt = 0; attempt < CONFIG.starterUpgradeLevel; attempt++) {
            if ((await performSpareUpgrade(spec, CONFIG.starterUpgradeLevel)) !== true) break;
        }
    }
}

async function equipStarterLoadout() {
    if (safeCraftState.pending || safeCraftPreviewActive) return;
    var loadout = starterLoadout();

    var batch = [];
    for (var i = 0; i < loadout.length; i++) {
        var spec = loadout[i];
        var itemIndex = findBestInventoryItem(spec.name);
        if (itemIndex === -1) continue;

        var candidate = character.items[itemIndex];
        var current = character.slots[spec.slot];
        var shouldEquip = !current ||
            (current.name === spec.name && itemLevel(candidate) > itemLevel(current) &&
                current.stat_type === candidate.stat_type && current.p === candidate.p);

        if (!shouldEquip) continue;

        batch.push({ num: itemIndex, slot: spec.slot });
    }

    if (batch.length === 0) return;

    if (typeof equip_batch === "function" && batch.length > 1) {
        try {
            await equip_batch(batch);
        } catch (error) {
            game_log("Batch equip failed, falling back to sequential: " +
                (error.reason || error.message || "batch failed"), "orange");
            for (var j = 0; j < batch.length; j++) {
                try { await equip(batch[j].num, batch[j].slot); } catch (e) {  }
            }
        }
    } else {
        for (var j = 0; j < batch.length; j++) {
            try {
                await equip(batch[j].num, batch[j].slot);
            } catch (error) {
                game_log("Could not equip item: " +
                    (error.reason || error.message || "equip failed"), "orange");
            }
        }
    }
}

async function setupStarterGear() {
    if (safeCraftState.pending) {
        game_log("Starter gear preserved while a prior craft awaits reconciliation.", "orange");
        return;
    }
    try {
        await buyStarterLoadout();
    } catch (error) {
        game_log("Starter shopping stopped: " +
            (error.reason || error.message || "shopping failed"), "orange");
    }

    await equipStarterLoadout();

    try {
        await upgradeStarterLoadout();
    } catch (error) {
        game_log("Starter upgrades stopped: " +
            (error.reason || error.message || "upgrade setup failed"), "orange");
    }

    game_log("Starter " + STARTER_WEAPON[role] + " and armor setup finished.", "green");
}

var vitalityElixirUseActive = false;

var vitalityElixirRetryAt = 0;

function configuredVitalityElixirName() {
    var name = CONFIG.vitalityElixirName || "hotchocolate";
    return name === "elixirvit0" ? "hotchocolate" : name;
}

/** The elixir used when there is no Hot Chocolate (the Elixir of Vitality; "" = none). */
function configuredVitalityFallbackElixirName() {
    var name = CONFIG.vitalityElixirFallbackName;
    if (name === undefined) name = "elixirvit0";
    return name && name !== configuredVitalityElixirName() ? name : "";
}

/** The elixir chosen for this member when it is not Hot Chocolate, else "". Hot Chocolate stays the stand-in. */
function trioChosenElixir() {
    var name = CONFIG.elixir;
    return name && name !== configuredVitalityElixirName() && G.items[name] && G.items[name].type === "elixir" ? name : "";
}

/** What the Merchant should bring of the chosen elixir: one spare of those that last half a day, ten of the short ones. */
function trioElixirMissing() {
    var name = trioChosenElixir();
    return name && quantity(name) < 1 ? { name: name, count: G.items[name].duration >= 8 ? 1 : 10 } : null;
}

/** How many elixirs of either kind this character holds. */
function vitalityElixirHeld() {
    var fallback = configuredVitalityFallbackElixirName();
    return Math.max(0, quantity(configuredVitalityElixirName())) + (fallback ? Math.max(0, quantity(fallback)) : 0);
}

/** The chosen one first, then Hot Chocolate; the fallback (Elixir of Vitality) only when there is none. */
function vitalityElixirInventoryName() {
    var names = [trioChosenElixir(), configuredVitalityElixirName(), configuredVitalityFallbackElixirName()];
    for (var n = 0; n < names.length; n++) {
        if (!names[n]) continue;
        for (var i = 0; i < character.items.length; i++) {
            var item = character.items[i];
            if (item && item.name === names[n] && !item.l && !item.b) return names[n];
        }
    }
    return null;
}

function vitalityElixirInventorySlot() {
    var name = vitalityElixirInventoryName();
    if (!name) return -1;
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (item && item.name === name && !item.l && !item.b) return i;
    }
    return -1;
}

function vitalityElixirBuffActive() {
    var equipped = character.slots && character.slots.elixir;
    if (!equipped) return false;
    var expires = equipped.expires && new Date(equipped.expires).getTime();

    return !Number.isFinite(expires) || expires > Date.now();
}

function vitalityElixirRestockNeeded(count) {
    if (count === undefined) count = vitalityElixirHeld();
    var restockAt = Math.max(0, Math.floor(CONFIG.vitalityElixirRestockAt || 0));
    var target = Math.max(restockAt, Math.floor(CONFIG.vitalityElixirTarget || 0));
    return count < restockAt ? Math.max(0, target - count) : 0;
}

var TRIO_GOLD_ITEMS = ["handofmidas", "nightmarketsash", "mimicgrin"];
var trioChests = {};
var trioGoldReturn = null;
var TRIO_GOLD_TRIES = 10;
var TRIO_GOLD_SAVED_MS = 10 * 60 * 1000;
var TRIO_GOLD_SAVED_KEY = alStorageKey(character.name, "Trio", "goldReturn");
var trioGoldSaved = null;
var trioGoldResumed = false;

function trioGoldOf(item) {
    var definition = item && G.items[item.name];
    return definition ? (definition.gold || 0) + ((definition.upgrade || definition.compound || {}).gold || 0) * (item.level || 0) : 0;
}

/** Gold pieces in the bag that beat what is worn in their slot by 5% or more, put on only for the moment chests are opened. */
function trioGoldSwaps() {
    var swaps = {};
    character.items.forEach(function (item, num) {
        if (!item || TRIO_GOLD_ITEMS.indexOf(item.name) === -1 || !G.items[item.name]) return;
        if (!trioGoldUsable(item)) return;
        var slot = G.items[item.name].type, gain = trioGoldOf(item) - trioGoldOf(character.slots[slot]);
        if (character.slots[slot] && gain >= 5 && !(swaps[slot] && swaps[slot].gain >= gain)) swaps[slot] = { num: num, slot: slot, gain: gain, worn: character.slots[slot] };
    });
    return Object.keys(swaps).map(function (slot) { return swaps[slot]; });
}

/** Gold bonus with which this member opens a chest. */
function trioGoldBonus(swaps) {
    return (swaps || trioGoldSwaps()).reduce(function (sum, swap) { return sum + swap.gain / 100; }, character.goldm || 1);
}

function trioGoldUsable(item) {
    var def = G.items[item.name];
    return !!def && (!def.class || def.class.indexOf(character.ctype) !== -1) && !(def.level > character.level) && !item.b;
}

function trioGoldMatches(item, piece) {
    return !!item && item.name === piece.name && (item.level || 0) === piece.level &&
        (item.p || "") === piece.p && (item.stat_type || "") === piece.stat_type &&
        (piece.rid == null || piece.rid === item.rid);
}

/** One of each gold piece stays with the fighter who has it, and while a gold piece is worn, the best combat piece for that slot stays in the bag too. */
function trioKeepsGoldPiece(item) {
    if (!item || !G.items[item.name]) return false;
    if (trioGoldReturn && trioGoldReturn.pieces.some(function (piece) { return trioGoldMatches(item, piece); })) return true;
    if (TRIO_GOLD_ITEMS.indexOf(item.name) !== -1) {
        var keeper = null;
        for (var n = 0; n < character.items.length; n++) {
            var candidate = character.items[n];
            if (!candidate || candidate.name !== item.name || !trioGoldUsable(candidate)) continue;
            if (!keeper || trioGoldOf(candidate) > trioGoldOf(keeper)) keeper = candidate;
        }
        return keeper === item;
    }
    var slot = G.items[item.name].type;
    var worn = slot && character.slots && character.slots[slot];
    if (!worn || TRIO_GOLD_ITEMS.indexOf(worn.name) === -1) return false;
    var best = null;
    for (var i = 0; i < character.items.length; i++) {
        var other = character.items[i];
        if (!other || TRIO_GOLD_ITEMS.indexOf(other.name) !== -1 || !G.items[other.name] || G.items[other.name].type !== slot) continue;
        if (!best || (other.level || 0) > (best.level || 0)) best = other;
    }
    return best === item;
}

function trioGoldPieceIndex(piece) {
    return character.items.findIndex(function (item) { return trioGoldMatches(item, piece); });
}

/** Keeps the usual gear in mind over a restart in the moment of a chest. Written when it changes, else every five minutes at most. */
function trioGoldRemember(pieces) {
    var print = JSON.stringify(pieces), time = now();
    if (trioGoldSaved && trioGoldSaved.print === print && time - trioGoldSaved.at < TRIO_GOLD_SAVED_MS / 2) return;
    trioGoldSaved = { print: print, at: time };
    set(TRIO_GOLD_SAVED_KEY, { at: time, pieces: pieces });
}

/** After a start: gold pieces that were only put on for a chest shortly before come off again. */
function trioGoldResume() {
    trioGoldResumed = true;
    var saved = get(TRIO_GOLD_SAVED_KEY);
    if (!saved || !Array.isArray(saved.pieces) || now() - saved.at > TRIO_GOLD_SAVED_MS) return;
    var pieces = saved.pieces.filter(function (piece) {
        var worn = character.slots[piece.slot];
        return (!worn || TRIO_GOLD_ITEMS.indexOf(worn.name) !== -1) && !trioGoldMatches(worn, piece) && trioGoldPieceIndex(piece) >= 0;
    });
    if (pieces.length) trioGoldReturn = { at: 0, pieces: pieces };
}

/**
 * Puts the usual gear back on after a chest until it is really worn again, also when no chests are opened and in caves. Other gear put on by hand
 * meanwhile stays. A piece that is not in the bag gets three seconds to turn up. A refusal is tried again after longer and longer pauses, ten times in all.
 */
function trioGoldBack() {
    var time = now();
    if (!trioGoldResumed) trioGoldResume();
    if (!trioGoldReturn || time - trioGoldReturn.at <= 800 || character.rip) return;
    var stuck = trioGoldReturn.pieces.filter(function (piece) {
        var worn = character.slots[piece.slot], back = trioGoldPieceIndex(piece);
        if (trioGoldMatches(worn, piece) || worn && TRIO_GOLD_ITEMS.indexOf(worn.name) === -1) return false;
        if (back < 0) {
            if (time - (piece.missingAt = piece.missingAt || time) < 3000) return true;
            trioActivity("equipment", piece.name + " for " + piece.slot + " is no longer in the bag, so " + (worn ? "the gold piece stays on." : "the slot stays empty."), "warning");
            return false;
        }
        piece.missingAt = 0;
        if (time < (piece.nextAt || 0)) return true;
        if (piece.tries >= TRIO_GOLD_TRIES) {
            trioActivity("equipment", piece.name + " could not be put back on " + piece.slot + ": " + (piece.reason || "no answer") + ".", "error");
            return false;
        }
        piece.tries = (piece.tries || 0) + 1;
        piece.nextAt = time + Math.min(30000, 800 * Math.pow(2, piece.tries - 1));
        if (piece.tries === 3) trioActivity("equipment", "Still trying to put " + piece.name + " back on " + piece.slot + (piece.reason ? ": " + piece.reason : "") + ".", "warning");
        var refused = function (error) { piece.reason = error && (error.reason || error.response || error.message) || "refused"; };
        try { Promise.resolve(equip(back, piece.slot)).then(function (result) { if (result && (result.failed || result.success === false)) refused(result); }, refused); } catch (error) { refused(error); }
        return true;
    });
    trioGoldReturn = stuck.length ? { at: trioGoldReturn.at, pieces: stuck } : null;
}

/**
 * A chest pays its gold times the bonus of whoever opens it, within 8 minutes and 400 pixels; after that the bonus is lost.
 * So there is time to wait for a good moment, but a chest that is about to be left behind is opened at once. The member with the best bonus opens it, and gold pieces are worn just for that. The server works off commands in order, so
 * dressing, opening and dressing back take one moment. It costs 0.12 s per piece, which has passed before the next hit when it is done right after one.
 */
function trioLoot() {
    var ids = Object.keys(parent.chests || {}), time = now();
    if (character.cave || !ids.length) { trioChests = {}; return loot(); }
    Object.keys(trioChests).forEach(function (id) { if (!parent.chests[id]) delete trioChests[id]; });
    var oldest = 0, leaving = false, near = [], open = [];
    ids.forEach(function (id) {
        var chest = parent.chests[id], known = trioChests[id] || (trioChests[id] = { at: time, tried: 0 });
        if (chest.items > character.esize || time - known.tried < 1600) return;
        var age = time - known.at, away = Math.hypot(chest.x - character.x, chest.y - character.y);
        if (chest.map && chest.map !== character.map || away > 380) { if (age > 4000) open.push(id); return; }
        near.push(id);
        oldest = Math.max(oldest, age);
        if (away > 300 && age > 1000) leaving = true;
    });
    if (near.length) {
        var swaps = trioGoldSwaps();
        var mine = trioGoldBonus(swaps), better = !!character.party && freshTeamStates().some(function (state) {
            var mate = state.name !== character.name && trioVisiblePlayer(state.name);
            return mate && !mate.rip && isCurrentPartyMember(mate) && distance(character, mate) < 250 && (state.goldBonus > mine || state.goldBonus === mine && state.name < character.name);
        });
        var busy = courierTransferActive || courierEquipmentActive || typeof warriorGearBusy !== "undefined" && warriorGearBusy;
        if (better) {
            if (oldest > 20000 || leaving) open = open.concat(near);
        } else if (!swaps.length || (busy || trioGoldReturn) && (oldest > 60000 || leaving)) open = open.concat(near);
        else if (!busy && !trioGoldReturn && (oldest > 2000 || leaving) && (!trioCombatPlan || msToNextAttack() >= swaps.length * 240 + 60 || oldest > 15000 || leaving)) {
            var again = [];
            trioGoldReturn = { at: time, pieces: swaps.map(function (swap) {
                return { slot: swap.slot, name: swap.worn.name, level: swap.worn.level || 0, p: swap.worn.p || "",
                    stat_type: swap.worn.stat_type || "", rid: swap.worn.rid };
            }) };
            trioGoldRemember(trioGoldReturn.pieces);
            swaps.forEach(function (swap) { again.push(equip(swap.num, swap.slot)); });
            near.concat(open).slice(0, 30).forEach(function (id) { trioChests[id].tried = time; again.push(parent.open_chest(id)); });
            swaps.forEach(function (swap) { again.push(equip(swap.num, swap.slot)); });
            again.forEach(function (request) { if (request && request.catch) request.catch(function () {}); });
            return;
        }
    }
    open.slice(0, 8).forEach(function (id) {
        trioChests[id].tried = time;
        var request = parent.open_chest(id);
        if (request && request.catch) request.catch(function () {});
    });
}

var trioBoosterRetryAt = 0;

/** The boosters switched on for this character. All are off unless the user ticks them. */
function trioBoostersWanted() {
    return [CONFIG.xpBooster && "xpbooster", CONFIG.luckBooster && "luckbooster", CONFIG.goldBooster && "goldbooster"].filter(Boolean);
}

function trioBoosterSlot(test) {
    return character.items.findIndex(function (item) {
        return !!item && !!G.items[item.name] && G.items[item.name].type === "booster" && test(item);
    });
}

/** Wanted boosters that are neither held nor can be made from one that is not wanted. */
function trioBoostersMissing() {
    var wanted = trioBoostersWanted(), spare = character.items.filter(function (item) {
        return item && G.items[item.name] && G.items[item.name].type === "booster" && wanted.indexOf(item.name) === -1;
    }).length;
    return wanted.filter(function (name) { return trioBoosterSlot(function (item) { return item.name === name; }) < 0 && spare-- <= 0; });
}

/** Turns a booster that is not wanted into one that is, and starts the 30 days of a new one. */
function useTrioBoosters() {
    var wanted = trioBoostersWanted();
    if (!wanted.length || character.rip || now() < trioBoosterRetryAt || courierTransferActive || courierEquipmentActive) return false;
    trioBoosterRetryAt = now() + 5000;
    for (var i = 0; i < wanted.length; i++) {
        var name = wanted[i], slot = trioBoosterSlot(function (item) { return item.name === name; });
        var spare = slot >= 0 ? -1 : trioBoosterSlot(function (item) { return wanted.indexOf(item.name) === -1; });
        if (spare < 0 && (slot < 0 || character.items[slot].expires)) continue;
        Promise.resolve(spare >= 0 ? shift(spare, name) : activate(slot)).then(function (result) {
            if (result && (result.failed || result.success === false)) throw result;
            game_log((spare >= 0 ? "Switched to " : "Activated ") + name + ".", "green");
        }).catch(function (error) {
            trioBoosterRetryAt = now() + 60000;
            game_log("Booster failed: " + (error && (error.reason || error.message) || "refused"), "orange");
        });
        return true;
    }
    return false;
}

/** The chosen elixir is in the bag while a stand-in is still working. */
function trioBetterElixirWaits() {
    var chosen = trioChosenElixir(), active = character.slots && character.slots.elixir;
    return !!chosen && !!active && active.name === configuredVitalityElixirName() && vitalityElixirInventoryName() === chosen;
}

function useVitalityElixirIfNeeded() {
    if (character.rip || vitalityElixirUseActive || now() < vitalityElixirRetryAt ||
        vitalityElixirBuffActive() && !trioBetterElixirWaits()) return false;
    if (courierTransferActive || courierEquipmentActive || safeCraftPreviewActive ||
        (character.q && (character.q.upgrade || character.q.compound))) return false;

    var slot = vitalityElixirInventorySlot();
    if (slot < 0) return false;
    var usedName = character.items[slot].name;

    vitalityElixirUseActive = true;

    vitalityElixirRetryAt = now() + 5000;
    Promise.resolve().then(function () { return consume(slot); }).then(function (result) {
        if (result && (result.failed || result.success === false)) throw result;
        game_log("Used " + usedName + " because the elixir buff was down.", "green");
        invalidateTrioStateCache();
    }).catch(function (error) {
        game_log("Vitality elixir use failed: " +
            (error.reason || error.message || "consume failed"), "orange");
    }).then(function () {
        vitalityElixirUseActive = false;
        invalidateTrioStateCache();
        publishOwnState();
    });
    return true;
}

var _tickThreatCache = null;

var _tickThreatCacheAt = 0;

function tickThreatEntities() {
    var t = now();
    if (_tickThreatCache && t - _tickThreatCacheAt < 200) return _tickThreatCache;
    _tickThreatCache = [];
    _tickThreatCacheAt = t;
    var entities = trioVisibleEntities();
    var merchant = CONFIG.merchant ? trioVisiblePlayer(CONFIG.merchant) : null;
    var merchantRescueRange = Math.max(CONFIG.courierServiceRange || 0,
        CONFIG.merchantRescueRange || 0);
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        var merchantThreat = entity && entity.type === "monster" &&
            entity.target === CONFIG.merchant && merchant && merchant.visible &&
            merchant.map === character.map &&
            (!merchant.in || !character.in || merchant.in === character.in) &&
            distance(character, merchant) <= merchantRescueRange;
        if (entity && entity.type === "monster" && !entity.dead &&
            entity.target && (isCurrentPartyMember(entity.target) || merchantThreat)) {
            _tickThreatCache.push(entity);
        }
    }
    var signature = _tickThreatCache.map(function (entity) {
        return entity.id + ":" + (entity.target || "") + ":" + (entity.mtype || "") + ":" + (entity.dead ? 1 : 0);
    }).sort().join("|");
    if (signature !== _tickThreatSignature) {
        _tickThreatSignature = signature;
        _tickThreatVersion++;
        _combatTargetCache = null;
        _combatTargetCacheKey = null;
    }
    return _tickThreatCache;
}

function courierCombatActive() {
    return tickThreatEntities().length > 0;
}

function courierShouldReplaceTownTrip() {
    var immediateNeed = potionMaintenanceNeeded();
    if (!CONFIG.courierEnabled || !immediateNeed) {
        courierNeedSince = 0;
        return false;
    }

    if (potionMaintenanceNeeded() && criticallyLowOnPotions()) {
        courierNeedSince = 0;
        return false;
    }
    if (!courierNeedSince) courierNeedSince = now();
    return true;
}

function potionMaintenanceNeeded(hp, mp) {
    var target = Math.max(0, Math.floor(CONFIG.potionTarget || 0));
    var tolerance = Math.max(500, Math.floor(CONFIG.courierTopOffTolerance || 0));
    if (hp === undefined) hp = quantity(trioHealthPotion());
    if (mp === undefined) mp = quantity(trioManaPotion());
    return (hp <= CONFIG.potionRestockAt && Math.max(0, target - hp) >= tolerance) ||
        (mp <= CONFIG.potionRestockAt && Math.max(0, target - mp) >= tolerance);
}

function courierPotionNeed(itemName, triggered, held) {
    if (!(triggered === undefined ? potionMaintenanceNeeded() : triggered)) return 0;
    var target = Math.max(0, Math.floor(CONFIG.potionTarget || 0));
    var tolerance = Math.max(500, Math.floor(CONFIG.courierTopOffTolerance || 0));
    var missing = Math.max(0, target - (held === undefined ? quantity(itemName) : held));
    return missing >= tolerance ? missing : 0;
}

function criticallyLowOnPotions() {
    var critical = Math.max(trioHasMerchant() ? 0 : 200, CONFIG.courierCriticalPotionCount || 0);
    return quantity("hpot0") + quantity("hpot1") <= critical ||
        quantity("mpot0") + quantity("mpot1") <= critical;
}

function inventoryNearlyFull() {
    var free = typeof character.esize === "number" ? character.esize :
        character.items.filter(function (item) { return !item; }).length;
    return free <= 10;
}

function gearSetupNeeded() {

    var loadout = starterLoadout();
    for (var i = 0; i < loadout.length; i++) {
        var spec = loadout[i];
        if (character.slots[spec.slot]) continue;
        if (findBestInventoryItem(spec.name) === -1) return true;
    }
    return false;
}

function needsTownTrip() {
    return gearSetupNeeded() ||
        (potionMaintenanceNeeded() && criticallyLowOnPotions());
}

function startupTownReasonText() {
    var reasons = [];
    if (gearSetupNeeded()) reasons.push("an equipment slot has no starter replacement");
    if (potionMaintenanceNeeded()) {
        reasons.push(criticallyLowOnPotions() ? "potion reserve is critical" :
            (CONFIG.courierEnabled ? "merchant courier unavailable" : "merchant courier disabled"));
    }
    return reasons.length ? reasons.join("; ") : "maintenance required";
}

function chooseMaintenanceUpgradeSpec() {
    var candidates = starterLoadout().filter(function (spec) {
        var equipped = equippedStarter(spec);
        return equipped && G.items[equipped.name] && G.items[equipped.name].upgrade &&
            itemLevel(equipped) < CONFIG.maintenanceMaxUpgradeLevel;
    });
    candidates.sort(function (a, b) {
        return itemLevel(equippedStarter(a)) - itemLevel(equippedStarter(b));
    });
    return candidates.length ? candidates[maintenanceUpgradeCursor % candidates.length] : null;
}

function characterHasQueuedAction() {
    var queue = character.q || {};
    for (var i = 0; i < SERVER_SWITCH_QUEUE_FIELDS.length; i++) {
        if (queue[SERVER_SWITCH_QUEUE_FIELDS[i]]) return true;
    }
    return false;
}

function characterHasChannelledAction() {
    var conditions = character.c || {};
    for (var conditionName in conditions) {
        var definition = G.conditions && G.conditions[conditionName];
        if (definition && definition.channel) return true;
    }
    return false;
}

function clientHasPendingMaintenanceConflict() {
    var deferreds = parent.deferreds || {};
    for (var actionName in MAINTENANCE_BLOCKING_DEFERREDS) {
        if (deferreds[actionName] && deferreds[actionName].length) return true;
    }
    return false;
}

function maintenanceActivityIsClear() {
    var busy = characterHasQueuedAction() || characterHasChannelledAction() ||
        clientHasPendingMaintenanceConflict();
    if (busy) {
        maintenanceQuietUntil = now() + MAINTENANCE_BUSY_GRACE_MS;
        return false;
    }
    return now() >= maintenanceQuietUntil;
}

function maintenanceNeeded() {

    if (now() < nextMaintenanceAttemptAt) return false;

    if (!potionMaintenanceNeeded()) { courierNeedSince = 0; return false; }
    return criticallyLowOnPotions();
}

function characterIsUnderAttack() {
    var threats = tickThreatEntities();
    for (var i = 0; i < threats.length; i++) {
        if (threats[i].target === character.name) return true;
    }
    return false;
}

function scrollForUpgrade(item) {
    var grade = item_grade(item);
    if (grade < 0 || grade > 2) return null;
    return "scroll" + grade;
}

async function performOneMaintenanceUpgrade() {
    var spec = chooseMaintenanceUpgradeSpec();
    if (!spec) return false;
    maintenanceUpgradeCursor++;
    return performSpareUpgrade(spec, CONFIG.maintenanceMaxUpgradeLevel);
}

var TRIO_MAINTENANCE_LEASE_KEY = "__trioMaintenanceLease_" + character.name;
var TRIO_MAINTENANCE_LEASE_TIMEOUT_MS = 2 * MAINTENANCE_RETRY_BACKOFF_MS;
var trioMaintenanceRunToken = null;
var trioMaintenanceLeaseHeartbeatId = null;

if (typeof maintenanceActive === 'undefined') {
    maintenanceActive = false;
}
if (typeof nextMaintenanceAt === 'undefined') {
    nextMaintenanceAt = 0;
}
if (typeof nextMaintenanceAttemptAt === 'undefined') {
    nextMaintenanceAttemptAt = 0;
}
if (typeof maintenanceQuietUntil === 'undefined') {
    maintenanceQuietUntil = 0;
}
if (typeof maintenanceUpgradeCursor === 'undefined') {
    maintenanceUpgradeCursor = 0;
}
if (typeof sessionTownTrips === 'undefined') {
    sessionTownTrips = 0;
}

function acquireTrioMaintenanceLease() {
    var timestamp = now();
    var current = parent[TRIO_MAINTENANCE_LEASE_KEY];
    var lastHeartbeat = current && (current.heartbeatAt || current.startedAt);
    if (current && current.active && timestamp - lastHeartbeat < TRIO_MAINTENANCE_LEASE_TIMEOUT_MS) {
        return null;
    }

    var token = String(timestamp) + "-" + Math.random().toString(36).slice(2);
    parent[TRIO_MAINTENANCE_LEASE_KEY] = {
        active: true,
        startedAt: timestamp,
        heartbeatAt: timestamp,
        token: token
    };
    trioMaintenanceRunToken = token;
    maintenanceActive = true;
    trioMaintenanceLeaseHeartbeatId = trioInterval(function () {
        var lease = parent[TRIO_MAINTENANCE_LEASE_KEY];
        if (!lease || lease.token !== token) return;
        lease.heartbeatAt = now();
    }, Math.max(1000, Math.floor(TRIO_MAINTENANCE_LEASE_TIMEOUT_MS / 3)));
    return token;
}

function releaseTrioMaintenanceLease(token) {
    var current = parent[TRIO_MAINTENANCE_LEASE_KEY];
    if (current && current.token !== token) return;
    if (current && current.token === token) delete parent[TRIO_MAINTENANCE_LEASE_KEY];
    if (trioMaintenanceLeaseHeartbeatId !== null) {
        clearInterval(trioMaintenanceLeaseHeartbeatId);
        trioMaintenanceLeaseHeartbeatId = null;
    }
    if (trioMaintenanceRunToken === token) trioMaintenanceRunToken = null;
    maintenanceActive = false;
}

function trioMaintenanceLeaseOwned(token) {
    var current = parent[TRIO_MAINTENANCE_LEASE_KEY];
    return !!(current && current.active && current.token === token);
}

/** Town work that got stuck on an answer that never came would keep him standing for good. After four minutes he goes on without it. */
function trioMaintenanceWatch() {
    var lease = parent[TRIO_MAINTENANCE_LEASE_KEY];
    if (!maintenanceActive || lease && lease.active && now() - lease.startedAt < 240000) return false;
    game_log("Town maintenance took too long and was given up.", "orange");
    releaseTrioMaintenanceLease(lease ? lease.token : trioMaintenanceRunToken);
    if (typeof trioGearUpgradeBusy !== "undefined") trioGearUpgradeBusy = false;
    return true;
}

async function runRecurringMaintenance() {
    var current = parent[TRIO_MAINTENANCE_LEASE_KEY];
    if (maintenanceActive && (!current || !current.active ||
        now() - (current.heartbeatAt || current.startedAt) >= TRIO_MAINTENANCE_LEASE_TIMEOUT_MS)) {
        maintenanceActive = false;
    }
    if (maintenanceActive) return;
    var leaseToken = acquireTrioMaintenanceLease();
    if (!leaseToken) return;

    try {
        nextMaintenanceAttemptAt = now() + MAINTENANCE_RETRY_BACKOFF_MS;
        sessionTownTrips++;
        publishOwnState();
        set_message("Town maintenance");

        if (!scriptPaused && maintenanceActivityIsClear()) {
            try {
                if (await stock_up()) game_log("Restocked HP and MP potions.", "green");
            } catch (error) {
                game_log(error.reason || error.message || "Potion restock failed", "orange");
            }
            if (!trioHasMerchant()) await sellJunkItems().catch(function (error) {
                game_log(error.reason || error.message || "Junk selling failed", "orange");
            });
        }

        if (!trioMaintenanceLeaseOwned(leaseToken)) return;
        nextMaintenanceAt = now() + CONFIG.maintenanceEveryMs;
        nextMaintenanceAttemptAt = now() + MAINTENANCE_RETRY_BACKOFF_MS;
    } finally {
        releaseTrioMaintenanceLease(leaseToken);
        publishOwnState();
    }
    maintainParty();
}

function compoundInventoryIndices(itemName, level) {
    var indices = [];
    character.items.forEach(function (item, index) {
        if (item && item.name === itemName && !item.l && !item.b && itemLevel(item) === level) indices.push(index);
    });
    return indices;
}

function compoundEquippedSlots(spec, level) {
    return spec.slots.filter(function (slotName) {
        var item = character.slots[slotName];
        return item && item.name === spec.name && !item.l && itemLevel(item) === level;
    });
}

function compoundGroupToProcess(skippedGroups) {
    if (safeCraftState.pending) return null;
    skippedGroups = skippedGroups || {};
    for (var level = 0; level < CONFIG.maintenanceMaxCompoundLevel; level++) {
        for (var spec of COMPOUND_ACCESSORIES) {
            var groups = matchingCraftGroups(compoundInventoryIndices(spec.name, level));
            for (var indices of groups) {
                var key = craftPropertyKey(character.items[indices[0]]);
                if (!skippedGroups[key]) return { key: key, spec: spec, level: level, indices: indices, equippedSlots: [] };
            }
        }
    }
    return null;
}

function compoundItemDisplayName(itemName) {
    return G.items[itemName] && G.items[itemName].name ? G.items[itemName].name : itemName;
}

async function performOneAccessoryCompound(skippedGroups) {
    skippedGroups = skippedGroups || {};
    if (safeCraftState.pending || safeCraftPreviewActive || scriptPaused || character.rip || courierTransferActive) return false;
    var plan = compoundGroupToProcess(skippedGroups);
    if (!plan) return false;
    var grade = item_grade(character.items[plan.indices[0]]), scrollName = "cscroll" + grade;
    if (grade < 0 || grade > 2 || !G.items[scrollName]) { skippedGroups[plan.key] = true; return "skipped"; }
    if (locate_item(scrollName) < 0) {
        var price = G.items[scrollName].g;
        if (!Number.isFinite(price) || character.gold - price < CONFIG.maintenanceGoldReserve) return "skipped";
        await alGoToNpc("scrolls");
        if (character.gold - price < CONFIG.maintenanceGoldReserve || safeCraftState.pending || character.rip) return false;
        await buy(scrollName, 1);
    }
    await alGoToNpc("newupgrade");
    plan = compoundGroupToProcess(skippedGroups);
    if (!plan || "cscroll" + item_grade(character.items[plan.indices[0]]) !== scrollName) return false;
    var scrollIndex = locate_item(scrollName);
    var intent = captureCraftIntent("compound", plan.indices, scrollIndex);
    if (!intent) return false;
    safeCraftPreviewActive = true;
    try {
        var preview = await compound(plan.indices[0], plan.indices[1], plan.indices[2], scrollIndex, null, true);
        if (!preview || !Number.isFinite(preview.chance) || preview.chance < CONFIG.maintenanceMinUpgradeChance || scriptPaused) {
            skippedGroups[plan.key] = true; return "skipped";
        }
        var result = await submitSafeCraft(intent, function () {
            return compound(plan.indices[0], plan.indices[1], plan.indices[2], scrollIndex);
        });
        if (result.deferred) return "skipped";
        if (plan.spec.name === "ringsj") { tutorialProgress.compoundAttempted = true; saveTutorialProgress(); }
        game_log(result.success ? "Spare compound succeeded." : "Spare compound failed; worn equipment preserved.", result.success ? "green" : "orange");
        return result.success;
    } finally { safeCraftPreviewActive = false; }
}

async function compoundAccessories() {
    var completed = 0;
    var skippedGroups = {};

    for (var attempts = 0; attempts < 12 && maintenanceActivityIsClear(); attempts++) {
        var result = await performOneAccessoryCompound(skippedGroups);
        if (result === false) break;
        if (result === true) completed++;
    }
    return completed;
}
