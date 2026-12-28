var merchantBossTypes = ["franky", "icegolem", "dragold", "mrpumpkin", "mrgreen", "snowman", "crabxx"];
var merchantBossRetry = {};

/** Read the local reservation ledger. Missing storage or damaged data must never authorize a shot. */
function merchantBossLedger() {
    var store = alStorageArea();
    if (!store) throw new Error("Boss spending storage unavailable");
    var key = alStorageKey(character.name, "MerchantBoss", "v1");
    var raw = store.getItem(key);
    var data = raw == null ? { encounters: {} } : JSON.parse(raw);
    if (!data || !data.encounters || typeof data.encounters !== "object" || Array.isArray(data.encounters)) {
        throw new Error("Invalid boss spending history");
    }
    return data;
}

/** Reserve before sending. A rejected or uncertain attack still consumes this allowance. */
function merchantBossSave(entry) {
    var key = alStorageKey(character.name, "MerchantBoss", "v1");
    var data = merchantBossLedger(), store = alStorageArea();
    entry.at = now();
    data.encounters[entry.server + ":" + entry.boss] = entry;
    data.last = entry;
    var raw = JSON.stringify(data);
    store.setItem(key, raw);
    if (store.getItem(key) !== raw) throw new Error("Could not reserve boss gold");
}

function merchantBossGunIndex() {
    var best = -1;
    character.items.forEach(function (item, index) {
        if (item && item.name === "dartgun" && !item.b &&
            (best < 0 || itemLevel(item) > itemLevel(character.items[best]))) best = index;
    });
    return best;
}

function merchantBossLimit(boss) {
    var cfg = MERCHANT_CONFIG.bossHunt;
    var limit = cfg.limits?.[boss];
    return limit === 0 || limit === undefined ? cfg.goldPerBoss : limit;
}

function merchantBossReady(boss) {
    var c = MERCHANT_CONFIG.bossHunt;
    return !!(c && c.enabled === true && c.bosses && c.bosses[boss] === true &&
        Number.isSafeInteger(merchantBossLimit(boss)) && merchantBossLimit(boss) > 0 &&
        Number.isSafeInteger(c.reserveGold) && c.reserveGold >= 0 && character.gold > c.reserveGold &&
        c.minHpPercent > 0 && c.minHpPercent <= 100 && character.max_hp > 0 &&
        character.hp * 100 >= character.max_hp * c.minHpPercent &&
        !character.rip && !character.targets && !mrt.cancelRequested && !mrt.escapePromise &&
        !mrt.forceCourier && !mrt.pendingDelivery && !mrt.pendingDeliveries?.length &&
        !(typeof alIsStopped === "function" && alIsStopped()) && !courierTripNeeded());
}

/** Snowman can be passive. Never pull an idle raid boss or shoot when it turns on us. */
function merchantBossSafe(boss, target) {
    return !!(target && !target.dead && !target.rip && target.hp > 0 && target.target !== character.name &&
        (target.target || boss === "snowman"));
}

function merchantBossEvent(boss) {
    var event = parent.S && parent.S[boss];
    var map = event && G.maps[event.map];
    return event?.live && map && !map.pvp && !map.instance && !map.safe &&
        Number.isFinite(event.x) && Number.isFinite(event.y) && merchantBossSafe(boss, event) ? event : null;
}

/** Public event markers lack a spawn id. Skip a finished trip until the marker goes down. */
function merchantBossCandidate() {
    if (!MERCHANT_CONFIG.bossHunt?.enabled || !parent.S || !merchantOperationRealm()) return null;
    var realm = merchantOperationRealm(), ledger;
    for (var boss of merchantBossTypes) {
        var key = realm + ":" + boss;
        if (!parent.S[boss]?.live) {
            delete merchantBossRetry[key];
            continue;
        }
        var event = merchantBossEvent(boss);
        if (!event || !merchantBossReady(boss)) continue;
        var skip = merchantBossRetry[key];
        if (skip && skip > now()) continue;
        if (character.slots.mainhand?.name !== "dartgun" && merchantBossGunIndex() < 0) return null;
        if (!ledger) ledger = merchantBossLedger();
        var previous = ledger.encounters[key];
        if (previous && previous.at + 90000 > now()) continue;
        return { boss: boss, realm: realm, key: key, destination: { map: event.map, x: event.x, y: event.y } };
    }
    return null;
}

function merchantBossDue() {
    try { return !!merchantBossCandidate(); }
    catch (error) {
        warnUnsupportedMerchantApi("bossLedger", "Boss participation paused: " + errMsg(error));
        return false;
    }
}

async function merchantBossRestore(old, index, owner) {
    if (!merchantOperationOwned(owner) || character.rip || mrt.escapePromise ||
        character.slots.mainhand?.name !== "dartgun" || old?.name === "dartgun") return;
    if (!old) {
        if (freeSlots() > 0) await merchantAwait("Removing dart gun", unequip("mainhand"), owner);
        return;
    }
    function matches(item) {
        return item && item.name === old.name && itemLevel(item) === itemLevel(old) &&
            item.stat_type === old.stat_type && (!old.rid || item.rid === old.rid);
    }
    if (!matches(character.items[index])) index = character.items.findIndex(matches);
    if (index >= 0) await merchantAwait("Restoring weapon", equip(index, "mainhand"), owner);
}

async function runMerchantBoss() {
    var job = merchantBossCandidate();
    if (!job) return;
    var boss = job.boss, owner = merchantOperationOwner();
    merchantBossRetry[job.key] = now() + 90000;
    function stopTrip() {
        return !merchantOperationOwned(owner) || !merchantBossEvent(boss) || !merchantBossReady(boss);
    }
    merchantActivity("system", "Joining " + boss + " with the Golden Dart Gun.", "info");
    await merchantGo(job.destination, { arrivalCheck: stopTrip });
    merchantOperationCheckpoint(owner);
    if (stopTrip()) return;
    var target = get_nearest_monster({ type: boss });
    if (!merchantBossSafe(boss, target) || target.id == null) return;
    var id = String(target.id);
    var entry = merchantBossLedger().encounters[job.key];
    if (entry && entry.id === id) {
        if (entry.done || !Number.isSafeInteger(entry.spent) || entry.spent < 0 ||
            entry.spent >= merchantBossLimit(boss)) {
            merchantBossRetry[job.key] = Infinity;
            return;
        }
    } else {
        entry = { id: id, boss: boss, server: job.realm, spent: 0, shots: 0, done: false };
    }
    var old = character.slots.mainhand, index = merchantBossGunIndex();
    var until = now() + 5 * 60 * 1000, lastReady = now();
    try {
        if (old?.name !== "dartgun") {
            if (index < 0) return;
            await merchantAwait("Golden Dart Gun", equip(index, "mainhand"), owner);
            await sleep(500);
        }
        while (now() < until) {
            merchantOperationCheckpoint(owner);
            if (stopTrip() || character.slots.mainhand?.name !== "dartgun") break;
            target = get_nearest_monster({ type: boss });
            if (!merchantBossSafe(boss, target) || String(target.id) !== id || target.type !== "monster") break;
            var c = MERCHANT_CONFIG.bossHunt, cost = Math.ceil(character.attack * 2);
            if (!Number.isSafeInteger(cost) || cost <= 0 || entry.spent + cost > merchantBossLimit(boss) ||
                character.gold < c.reserveGold + cost) break;
            if (!target.s?.fullguardx && (boss !== "crabxx" || !target["1hp"]) && !character.s?.penalty_cd &&
                character.mp >= (character.mp_cost || 0) && can_attack(target)) {
                var before = character.gold;
                entry.spent += cost;
                entry.shots++;
                merchantBossSave(entry);

                setMerchantStep("Fighting " + boss + " | " + entry.spent + " / " + merchantBossLimit(boss) + " gold reserved");
                await merchantAwait("Dart gun attack", attack(target), owner);
                await sleep(250);
                merchantOperationCheckpoint(owner);
                var extra = before - character.gold - cost;
                if (extra > 0) {
                    entry.spent += extra;
                    merchantBossSave(entry);
                    break;
                }
                lastReady = now();
            } else {
                if (now() - lastReady > 10000) break;
                await sleep(200);
            }
        }
    } finally {
        merchantBossRetry[job.key] = Infinity;
        try {
            if (merchantOperationOwned(owner)) {
                entry.done = true;
                merchantBossSave(entry);
                merchantActivity("system", boss + ": " + entry.shots + " dart shots attempted, " +
                    entry.spent + " gold reserved.", "info");
            }
        } finally {
            await merchantBossRestore(old, index, owner);
        }
    }
}

var MERCHANT_SNOWBALLS = 15;
var merchantSnow = { seen: [], done: false, retryAt: 0 };

/**
 * The Snowman loses one HP a hit, whoever hits him, and everybody with a small share gets the kill and the full roll for his drops. Snowballs are
 * the one thing a Merchant can throw for free. He leaves town only while the Snowman loses
 * at least 8 HP in 15 seconds: under his five-minute shield it is a few in a minute.
 */
function merchantSnowballDue() {
    var event = parent.S && parent.S.snowman, config = MERCHANT_CONFIG.bossHunt || {};
    if (!event || !event.live) { merchantSnow = { seen: [], done: false, retryAt: 0 }; return false; }
    merchantSnow.seen = merchantSnow.seen.filter(function (sample) { return now() - sample.at <= 15000; }).concat({ at: now(), hp: event.hp || 0 });
    if (!merchantSnowTicked("snowman") || merchantSnow.done || now() < merchantSnow.retryAt || trioGrinchTrip() || !(merchantSnow.seen[0].hp - event.hp >= 8)) return false;
    return !!merchantBossEvent("snowman") && !character.targets && character.hp * 100 >= character.max_hp * (config.minHpPercent || 80) &&
        !mrt.forceCourier && !courierTripNeeded() && holidayExchangeStock("snowball") >= 5;
}

/** One quick visit: throw from as far away as possible and leave. He never waits there, because the Snowman stands among Arctic Bees. */
async function runMerchantSnowballs() {
    var owner = merchantOperationOwner(), thrown = 0, failed = 0, trips = 0, event;
    merchantSnow.retryAt = now() + 60000;
    if (merchantTotalItemQuantity("snowball") < MERCHANT_SNOWBALLS && MERCHANT_CONFIG.bank.enabled) await merchantFetchBankItems({ snowball: 50 }, "banking");
    function inReach() {
        var target = get_nearest_monster({ type: "snowman" });
        return target && distance(character, target) < 690 ? target : null;
    }
    for (var until = now() + 60000; now() < until && thrown < MERCHANT_SNOWBALLS && failed < 5;) {
        merchantOperationCheckpoint(owner);
        event = merchantBossEvent("snowman");
        if (!event || character.rip || character.hp < character.max_hp * 0.6) break;
        var target = inReach();
        if (!target) {
            if (++trips > 2) break;
            setMerchantStep("Going to the Snowman with snowballs");
            await merchantGo({ map: event.map, x: event.x, y: event.y }, { stopInReach: true, arrivalCheck: function () { return !merchantBossEvent("snowman") || !!inReach(); } });
            until = now() + 15000;
            continue;
        }
        if (!merchantBossSafe("snowman", target) || target.s && target.s.fullguardx || merchantTotalItemQuantity("snowball") < 1) break;
        if (character.mp < G.skills.snowball.mp || is_on_cooldown("snowball")) { await sleep(100); continue; }
        setMerchantStep("Throwing snowballs at the Snowman (" + thrown + " of " + MERCHANT_SNOWBALLS + ")");
        try {
            await merchantAwait("Snowball", use_skill("snowball", target), owner);
            thrown++;
        } catch (error) {
            if (error && error.merchantInterrupted) throw error;
            if (!failed++) merchantActivity("system", "A snowball was refused: " + errMsg(error), "warning");
        }
        await sleep(100);
    }
    if (thrown) merchantSnow.done = true;
    if (thrown) merchantActivity("system", "Threw " + thrown + " snowballs at the Snowman for a share of his drops.", "success");
    if (character.map === "winterland" && !character.rip) await merchantGo("town", { useTown: true });
}

var MERCHANT_SNOW_BOSSES = ["grinch", "rudolph", "icegolem", "franky", "crabxx", "dragold", "mrpumpkin", "mrgreen"];
var MERCHANT_SNOW_CALM = { grinch: true, rudolph: true };
var merchantSnowFight = { boss: null, thrown: 0, retryAt: 0, misses: 0, away: false };

function merchantSnowTicked(boss) {
    var config = MERCHANT_CONFIG.bossHunt || {};
    return config.snowballs !== false && !!(config.snowBosses && config.snowBosses[boss]);
}

function merchantSnowEvent(boss) {
    var event = boss && parent.S && parent.S[boss], map = event && G.maps[event.map];
    return event && event.live && map && !map.pvp && !map.instance && Number.isFinite(event.x) && Number.isFinite(event.y) ? event : null;
}

/** The ticked boss that is up and can be attacked from a distance now, or null. Grinch and Reindeer hurt nobody, the others are safe only while they fight somebody else. */
function merchantSnowBoss() {
    return MERCHANT_SNOW_BOSSES.find(function (boss) {
        var event = merchantSnowTicked(boss) && merchantSnowEvent(boss);
        return event && (MERCHANT_SNOW_CALM[boss] || event.target && event.target !== character.name);
    }) || null;
}

/**
 * True while a ticked boss is up and there are snowballs to throw, like the Golden Dart Gun but free. A plain snowball does 1 damage. A Frost Staff
 * in the hand adds 160 and more to each, which makes a share large enough for a drop.
 */
function merchantSnowFightDue() {
    var state = merchantSnowFight, boss = merchantSnowBoss();
    if (state.boss && !merchantSnowEvent(state.boss)) {
        if (state.thrown) merchantActivity("system", "Threw " + state.thrown + " snowballs at " + (G.monsters[state.boss] || {}).name + ".", "success");
        state.boss = null;
        state.thrown = state.misses = state.retryAt = 0;
    }
    if (!boss) return state.away && !trioGrinchTrip();
    return now() >= state.retryAt && character.hp * 100 >= character.max_hp * 80 && !mrt.forceCourier && !courierTripNeeded() && holidayExchangeStock("snowball") >= 5;
}

/** The Frost Staff for the snowballs stays with the Merchant: it is no material for upgrades and never goes to the bank. */
function merchantSnowStaff(item) {
    return !!item && item.name === "froststaff" && (MERCHANT_CONFIG.bossHunt || {}).snowballs !== false;
}

/** What he always carries for the bosses: the best Frost Staff and one stack of snowballs. */
function merchantSnowGear(item) {
    if (!item || (MERCHANT_CONFIG.bossHunt || {}).snowballs === false || item.name !== "froststaff" && item.name !== "snowball") return false;
    return item === character.items.filter(function (other) { return other && other.name === item.name; }).sort(function (a, b) {
        return item.name === "froststaff" ? itemLevel(b) - itemLevel(a) : (b.q || 1) - (a.q || 1);
    })[0];
}

/** What is missing of the staff and the 200 snowballs and lies in the bank, or null. */
function merchantSnowGearMissing() {
    var needs = {}, balls = merchantTotalItemQuantity("snowball"), worn = character.slots.mainhand && character.slots.mainhand.name === "froststaff";
    if (balls < 150 && holidayExchangeStock("snowball") - balls >= 50) needs.snowball = Math.min(200, holidayExchangeStock("snowball"));
    if (!worn && merchantTotalItemQuantity("froststaff") < 1 && holidayExchangeStock("froststaff") > 0) needs.froststaff = 1;
    return Object.keys(needs).length ? needs : null;
}

function merchantSnowGearDue() {
    return (MERCHANT_CONFIG.bossHunt || {}).snowballs !== false && MERCHANT_CONFIG.bank.enabled && now() - (mrt.lastSnowGear || 0) > 60000 && freeSlots() >= 3 && !!merchantSnowGearMissing();
}

async function runMerchantSnowGear() {
    mrt.lastSnowGear = now();
    var needs = merchantSnowGearMissing();
    if (needs) await merchantFetchBankItems(needs, "banking");
}

/** The best Frost Staff goes into the hand for the throws. The broom comes back before the next walk. */
async function merchantWearFrostStaff(owner) {
    if (character.slots.mainhand && character.slots.mainhand.name === "froststaff") return;
    var best = -1;
    character.items.forEach(function (item, index) {
        if (item && item.name === "froststaff" && !item.b && (best < 0 || itemLevel(item) > itemLevel(character.items[best]))) best = index;
    });
    if (best >= 0) await merchantAwait("Frost Staff", equip(best, "mainhand"), owner);
}

/** Snowballs for a fight, and the Frost Staff when it lies in the bank. */
async function merchantSnowSupplies() {
    if (!MERCHANT_CONFIG.bank.enabled) return;
    var worn = character.slots.mainhand && character.slots.mainhand.name === "froststaff", needs = {};
    if (merchantTotalItemQuantity("snowball") < 5) needs.snowball = Math.min(400, holidayExchangeStock("snowball"));
    if (!worn && merchantTotalItemQuantity("froststaff") < 1 && holidayExchangeStock("froststaff") > 0) needs.froststaff = 1;
    if (Object.keys(needs).length) await merchantFetchBankItems(needs, "banking");
}

/** Goes to the boss and throws for up to 45 seconds, then lets the courier and the server hops have their turn before he goes on. */
async function runMerchantSnowFight() {
    var owner = merchantOperationOwner(), state = merchantSnowFight, boss = merchantSnowBoss(), calm = MERCHANT_SNOW_CALM[boss], failed = 0, readyAt = now();
    async function leave(reason, wait) {
        if (reason) merchantActivity("safety", reason, "warning");
        state.away = false;
        state.retryAt = now() + wait;
        await returnToIdleAfterTask(false, null);
    }
    if (!boss) return leave(null, 0);
    var name = (G.monsters[boss] || {}).name || boss;
    state.boss = boss;
    state.retryAt = now() + 20000;
    await merchantSnowSupplies();
    function inReach() {
        var target = get_nearest_monster({ type: boss });
        return target && !target.dead && distance(character, target) < 690 ? target : null;
    }
    state.away = true;
    for (var until = now() + 45000; now() < until && failed < 5;) {
        merchantOperationCheckpoint(owner);
        var event = merchantSnowEvent(boss), target = inReach();
        if (!event || character.rip || mrt.forceCourier || courierTripNeeded() || merchantTotalItemQuantity("snowball") < 1) break;
        if (character.hp < character.max_hp * 0.5) return leave("Too much damage near " + name + ": going home.", 60000);
        if (!target) {
            if (++state.misses > 4) return leave(null, 60000);
            setMerchantStep("Going to " + name + " with snowballs");
            await merchantGo({ map: event.map, x: event.x, y: event.y }, { stopInReach: true, arrivalCheck: function () { return !merchantSnowEvent(boss) || !!inReach(); } });
            readyAt = now();
            continue;
        }
        state.misses = 0;
        if (!calm && target.target === character.name) return leave(name + " turned on the Merchant: going home.", 60000);
        if (!calm && !target.target || target.s && target.s.fullguardx) {
            if (now() - readyAt > 5000) return leave(null, 15000);
            await sleep(200);
            continue;
        }
        readyAt = now();
        var gap = distance(character, target);
        if (!calm && gap < 520 && !is_moving(character)) {
            var awayX = character.x + (character.x - target.x) / (gap || 1) * 120, awayY = character.y + (character.y - target.y) / (gap || 1) * 120;
            if (can_move_to(awayX, awayY)) Promise.resolve(move(awayX, awayY)).catch(function () { });
        }
        await merchantWearFrostStaff(owner);
        if (character.mp < G.skills.snowball.mp || is_on_cooldown("snowball")) { await sleep(60); continue; }
        setMerchantStep("Throwing snowballs at " + name);
        try {
            await merchantAwait("Snowball", use_skill("snowball", target), owner);
            state.thrown++;
            failed = 0;
        } catch (error) {
            if (error && error.merchantInterrupted) throw error;
            if (!failed++) merchantActivity("system", "A snowball was refused: " + errMsg(error), "warning");
            await sleep(200);
        }
    }
    if (failed < 5) state.retryAt = 0;
}
