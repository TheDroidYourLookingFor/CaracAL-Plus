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
var merchantSnow = { top: 0, done: false, retryAt: 0 };

/**
 * The Snowman loses one HP a hit, whoever hits him, and everybody with a small share gets the kill and the full roll for his drops. Snowballs are
 * the one thing a Merchant can throw for free. He leaves town only once the Snowman loses HP, which shows that his five-minute shield is gone.
 */
function merchantSnowballDue() {
    var event = parent.S && parent.S.snowman, config = MERCHANT_CONFIG.bossHunt || {};
    if (!event || !event.live) { merchantSnow = { top: 0, done: false, retryAt: 0 }; return false; }
    merchantSnow.top = Math.max(merchantSnow.top, event.hp || 0);
    if (config.snowballs === false || merchantSnow.done || now() < merchantSnow.retryAt || trioGrinchTrip() || !(event.hp <= merchantSnow.top - 3)) return false;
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
            failed++;
        }
        await sleep(100);
    }
    if (thrown) merchantSnow.done = true;
    if (thrown) merchantActivity("system", "Threw " + thrown + " snowballs at the Snowman for a share of his drops.", "success");
    if (character.map === "winterland" && !character.rip) await merchantGo("town", { useTown: true });
}

var merchantGrinchSnow = { thrown: 0, retryAt: 0, misses: 0, away: false };

/**
 * True while the Grinch is up on this server and there are snowballs to throw at him. A plain snowball takes 1 HP of his 24 million, so it seldom
 * earns the 0.25% share a drop needs. A Frost Staff in the hand adds 160 damage and more to each. The Grinch himself is harmless.
 */
function merchantGrinchSnowDue() {
    var event = parent.S && parent.S.grinch, state = merchantGrinchSnow;
    if (!event || !event.live) {
        if (state.thrown) merchantActivity("system", "Threw " + state.thrown + " snowballs at the Grinch.", "success");
        state.thrown = state.misses = state.retryAt = 0;
        return state.away && !trioGrinchTrip();
    }
    return (MERCHANT_CONFIG.bossHunt || {}).snowballs !== false && now() >= state.retryAt && !!merchantGrinchEvent() && character.hp * 100 >= character.max_hp * 80 &&
        !mrt.forceCourier && !courierTripNeeded() && holidayExchangeStock("snowball") >= 5;
}

function merchantGrinchEvent() {
    var event = parent.S && parent.S.grinch, map = event && G.maps[event.map];
    return event && event.live && map && !map.pvp && !map.instance && Number.isFinite(event.x) && Number.isFinite(event.y) ? event : null;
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

/** Follows the Grinch and throws for up to 45 seconds, then lets the courier and the server hops have their turn before he goes on. */
async function runMerchantGrinchSnowballs() {
    var owner = merchantOperationOwner(), state = merchantGrinchSnow, failed = 0;
    if (!merchantGrinchEvent()) {
        state.away = false;
        await returnToIdleAfterTask(false, null);
        return;
    }
    state.retryAt = now() + 20000;
    if (merchantTotalItemQuantity("snowball") < 5 && MERCHANT_CONFIG.bank.enabled) {
        var needs = { snowball: Math.min(400, holidayExchangeStock("snowball")) };
        if (holidayExchangeStock("froststaff") > 0) needs.froststaff = 1;
        await merchantFetchBankItems(needs, "banking");
    }
    function inReach() {
        var target = get_nearest_monster({ type: "grinch" });
        return target && !target.dead && distance(character, target) < 690 ? target : null;
    }
    state.away = true;
    for (var until = now() + 45000; now() < until && failed < 5;) {
        merchantOperationCheckpoint(owner);
        var event = merchantGrinchEvent(), target = inReach();
        if (!event || character.rip || mrt.forceCourier || courierTripNeeded() || merchantTotalItemQuantity("snowball") < 1) break;
        if (character.hp < character.max_hp * 0.5) {
            merchantActivity("safety", "Too much damage near the Grinch: going home.", "warning");
            state.retryAt = now() + 60000;
            await returnToIdleAfterTask(false, null);
            return;
        }
        if (!target) {
            if (++state.misses > 4) { state.misses = 0; return; }
            setMerchantStep("Following the Grinch with snowballs");
            await merchantGo({ map: event.map, x: event.x, y: event.y }, { stopInReach: true, arrivalCheck: function () { return !merchantGrinchEvent() || !!inReach(); } });
            continue;
        }
        state.misses = 0;
        await merchantWearFrostStaff(owner);
        if (character.mp < G.skills.snowball.mp || is_on_cooldown("snowball")) { await sleep(60); continue; }
        setMerchantStep("Throwing snowballs at the Grinch");
        try {
            await merchantAwait("Snowball", use_skill("snowball", target), owner);
            state.thrown++;
            failed = 0;
        } catch (error) {
            if (error && error.merchantInterrupted) throw error;
            failed++;
            await sleep(200);
        }
    }
    if (failed < 5) state.retryAt = 0;
}
