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
            if (MERCHANT_SNOW_PILE[boss]) merchantJoinPile(target);
            else merchantCircleBoss(target, Math.max(60, character.range * 0.8));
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

var MERCHANT_SNOW_BOSSES = ["grinch", "franky", "icegolem", "crabxx", "dragold", "mrpumpkin", "mrgreen", "rudolph", "snowman"];
var MERCHANT_SNOW_CALM = { grinch: true, rudolph: true, snowman: true };
var MERCHANT_SNOW_HITS = { snowman: true };
var MERCHANT_SNOW_DISTANCE = { grinch: 110, rudolph: 110, snowman: 50, icegolem: 500, dragold: 500, franky: 60 };
var MERCHANT_SNOW_PILE = { franky: true };
var MERCHANT_SNOW_SHORE = { icegolem: 505 };
var merchantSnowBlocked = {};
var merchantSnowFight = { boss: null, thrown: 0, points: 0, retryAt: 0, misses: 0, away: false };

function merchantSnowTicked(boss) {
    var config = MERCHANT_CONFIG.bossHunt || {};
    return config.snowballs !== false && !!(config.snowBosses && config.snowBosses[boss]);
}

function merchantSnowEvent(boss) {
    var event = boss && parent.S && parent.S[boss], map = event && G.maps[event.map];
    return event && event.live && map && !map.pvp && !map.instance && Number.isFinite(event.x) && Number.isFinite(event.y) ? event : null;
}

/**
 * The ticked boss that is up and can be attacked from a distance now, or null. Snowballs do nothing to the Snowman, but every plain hit takes one from him, and everybody
 * with a handful of hits gets his whole drop, not a share. He is visited once the others get through his shield. Grinch and Reindeer hurt nobody, in Franky's pile his target changes all the time, and the others are safe only while they fight somebody else.
 */
function merchantSnowBoss() {
    return MERCHANT_SNOW_BOSSES.find(function (boss) {
        var event = merchantSnowTicked(boss) && merchantSnowEvent(boss);
        return event && !(now() < merchantSnowBlocked[boss]) && (!MERCHANT_SNOW_HITS[boss] || event.hp < event.max_hp * 0.97) && (MERCHANT_SNOW_CALM[boss] || MERCHANT_SNOW_PILE[boss] || event.target && event.target !== character.name);
    }) || null;
}

/**
 * True while a ticked boss is up and there are snowballs to throw, like the Golden Dart Gun but free. A plain snowball does 1 damage. A Frost Staff
 * in the hand adds 160 and more to each, which makes a share large enough for a drop.
 */
function merchantSnowFightDue() {
    var state = merchantSnowFight, boss = merchantSnowBoss();
    if (state.boss && !merchantSnowEvent(state.boss)) {
        merchantSnowReport(state, (G.monsters[state.boss] || {}).name || state.boss);
        state.boss = null;
        state.thrown = state.points = state.misses = state.retryAt = 0;
    }
    if (!boss) return state.away && !trioGrinchTrip();
    return now() >= state.retryAt && character.hp * 100 >= character.max_hp * 80 && !mrt.forceCourier && !courierTripNeeded() && (MERCHANT_SNOW_HITS[boss] || holidayExchangeStock("snowball") >= 5);
}

/**
 * While a boss fight of the Trio is on, or the Grinch comes within two minutes: crafts, exchanges and trips that take long wait until it is over. Otherwise the
 * Merchant would throw nothing, empty no bags and follow the Trio to the next server too late.
 */
function merchantBossOn() {
    var boss = merchantSnowBoss(), next = typeof TRIO_GRINCH_NEXT_KEY !== "undefined" && get(TRIO_GRINCH_NEXT_KEY), hunted = !!next && now() - next.seen < 300000;
    return !!boss && (boss === "grinch" && hunted || MERCHANT_SNOW_HITS[boss] || holidayExchangeStock("snowball") >= 5) || hunted && next.at - now() < 120000;
}

/** The Frost Staff for the snowballs stays with the Merchant: it is no material for upgrades and never goes to the bank. */
function merchantSnowStaff(item) {
    return !!item && item.name === "froststaff" && (MERCHANT_CONFIG.bossHunt || {}).snowballs !== false;
}

/** What he always carries for the bosses: the best Frost Staff and two stacks of snowballs, enough for a long fight. */
function merchantSnowGear(item) {
    if (!item || (MERCHANT_CONFIG.bossHunt || {}).snowballs === false || item.name !== "froststaff" && item.name !== "snowball") return false;
    return character.items.filter(function (other) { return other && other.name === item.name; }).sort(function (a, b) {
        return item.name === "froststaff" ? itemLevel(b) - itemLevel(a) : (b.q || 1) - (a.q || 1);
    }).slice(0, item.name === "snowball" ? 2 : 1).indexOf(item) !== -1;
}

/** What is missing of the staff and the 400 snowballs and lies in the bank, or null. */
function merchantSnowGearMissing() {
    var needs = {}, balls = merchantTotalItemQuantity("snowball"), worn = character.slots.mainhand && character.slots.mainhand.name === "froststaff";
    if (balls < 300 && holidayExchangeStock("snowball") - balls >= 50) needs.snowball = Math.min(400, holidayExchangeStock("snowball"));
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

/** Snowballs for a fight, and the Frost Staff when it lies in the bank. In town he also sells what the loot policy sells, so that the bag has room for the drops. */
async function merchantSnowSupplies() {
    if (!MERCHANT_CONFIG.bank.enabled) return;
    var worn = character.slots.mainhand && character.slots.mainhand.name === "froststaff", needs = {};
    if (merchantTotalItemQuantity("snowball") < 5) needs.snowball = Math.min(400, holidayExchangeStock("snowball"));
    if (!worn && merchantTotalItemQuantity("froststaff") < 1 && holidayExchangeStock("froststaff") > 0) needs.froststaff = 1;
    var fetch = Object.keys(needs).length > 0;
    if (fetch) await merchantFetchBankItems(needs, "banking");
    if ((fetch || character.map === "main") && typeof doExplicitSell === "function" && explicitSellCandidates().length) await doExplicitSell();
}

function merchantSnowReport(state, name) {
    if (!state.thrown) return;
    merchantActivity("system", (state.plain ? "Hit " + name + " " + state.thrown + " times" : "Threw " + state.thrown + " snowballs at " + name) + (state.points ? ", " + Math.round(state.points).toLocaleString() + " points of the fight" : "") + ".", "success");
    state.thrown = state.points = 0;
}

/** On the way to a boss and in the pile something always hits somebody. That is no reason to run, as long as he has half of his health: outside he would be alone with them. */
function merchantHoldsPile() {
    return now() < (merchantSnowFight.pileUntil || 0) && !character.rip && character.hp >= character.max_hp * 0.5;
}

/** At Franky everybody stands on one spot; whoever is alone is killed by the Mummies. He stands on the own fighter nearest to the boss, or on the boss while none is there. */
function merchantJoinPile(target) {
    merchantSnowFight.pileUntil = now() + 1500;
    var spot = alTeam().members.map(function (name) { return get_player(name); }).filter(function (mate) {
        return mate && !mate.rip && distance(mate, target) < 200;
    }).sort(function (a, b) { return distance(a, target) - distance(b, target); })[0] || target;
    if (is_moving(character) && now() - (merchantSnowFight.steppedAt || 0) < 250 || distance(character, spot) < 12) return;
    merchantSnowFight.steppedAt = now();
    if (can_move_to(spot.x, spot.y)) Promise.resolve(move(spot.x, spot.y)).catch(function () { });
    else if (!smart.moving) Promise.resolve(smart_move({ map: character.map, x: spot.x, y: spot.y })).catch(function () { });
}

/**
 * Walks around the boss at the wanted distance and never stands still. A blocked way turns him round. When both ways are blocked he takes the straight way to that distance.
 * A snowball flies only 180 px a second and misses who has moved on, so near is better.
 */
function merchantCircleBoss(target, wanted) {
    var state = merchantSnowFight, gap = distance(character, target) || 1, angle = Math.atan2(character.y - target.y, character.x - target.x);
    if (is_moving(character) && now() - (state.steppedAt || 0) < 250) return;
    state.steppedAt = now();
    var turn = Math.min(0.8, 90 / wanted), side = state.side || 1;
    var ways = [[turn * side, wanted], [-turn * side, wanted], [turn * side, wanted * 0.75], [-turn * side, wanted * 0.75]];
    if (gap > wanted * 1.5) ways.unshift([0, wanted]);
    else if (Math.abs(gap - wanted) >= 45) ways.push([0, wanted]);
    for (var way of ways) {
        var x = target.x + Math.cos(angle + way[0]) * way[1], y = target.y + Math.sin(angle + way[0]) * way[1];
        if (!can_move_to(x, y)) continue;
        if (way[0]) state.side = way[0] > 0 ? 1 : -1;
        Promise.resolve(move(x, y)).catch(function () { });
        return;
    }
}

var merchantFightBags = { name: null, until: 0, nextAt: 0, toldAt: 0 };

/** During a fight the fighters near him hand over what they picked up, the fullest first, so that there is room for the drops. He goes on fighting meanwhile. */
function merchantFightPickup(stop) {
    var state = merchantFightBags, room = !stop && freeSlots() >= MERCHANT_CONFIG.courier.minimumPickupFreeSlots;
    function ready(request) {
        var mate = request && request.courier.pickupCount > 0 && get_player(request.name);
        return !!mate && !mate.rip && distance(character, mate) <= 330;
    }
    if (state.name) {
        if (room && now() < state.until && ready(readCourierRequest(state.name))) {
            if (now() - state.toldAt < 400) return;
            state.toldAt = now();
            publishCourierState("servicing", state.name);
            return;
        }
        state.name = null;
        publishCourierState("complete", null);
        mrt.courierTripId = null;
    }
    if (!room || now() < state.nextAt) return;
    state.nextAt = now() + 3000;
    var next = freshCourierRequests(server.region, server.id).filter(ready).sort(function (a, b) { return a.courier.freeSlots - b.courier.freeSlots; })[0];
    if (!next) return;
    state.name = next.name;
    state.until = now() + 30000;
    state.toldAt = now();
    mrt.courierTripId = character.name + "-boss-" + now();
    publishCourierState("servicing", next.name);
}

/** After the kill he stays a moment for the chests and opens every one near him. */
async function merchantBossLoot() {
    for (var until = now() + 12000; now() < until && !character.rip && character.hp >= character.max_hp * 0.4; await sleep(400)) {
        merchantSnowFight.pileUntil = now() + 1500;
        var ids = Object.keys(parent.chests || {}), far = null;
        ids.forEach(function (id) {
            var chest = parent.chests[id];
            if (chest.map && chest.map !== character.map) return;
            if (Math.hypot(chest.x - character.x, chest.y - character.y) < 300) parent.open_chest(id);
            else far = far || chest;
        });
        if (far && !is_moving(character) && can_move_to(far.x, far.y)) Promise.resolve(move(far.x, far.y)).catch(function () { });
    }
}

/**
 * Goes to the boss and throws for up to 45 seconds, then lets the courier and the server hops have their turn before he goes on. No way leads to the island of the Ice Golem
 * and the event teleport takes no Merchants, so he throws from the shore north of it, out of reach of the frostballs (480). A boss he finds no way to is left alone for 15 minutes.
 */
async function runMerchantSnowFight() {
    try { return await merchantSnowFightRound(merchantOperationOwner()); }
    finally { merchantFightPickup(true); }
}

/** One round of that fight. Collecting on the way opens a courier trip of its own, which the round has to know as his. */
async function merchantSnowFightRound(owner) {
    var state = merchantSnowFight, boss = merchantSnowBoss(), calm = MERCHANT_SNOW_CALM[boss], plain = !!MERCHANT_SNOW_HITS[boss], failed = 0, readyAt = now();
    async function leave(reason, wait) {
        merchantFightPickup(true);
        owner.tripId = null;
        if (reason) merchantActivity("safety", reason, "warning");
        state.away = false;
        state.retryAt = now() + wait;
        await returnToIdleAfterTask(false);
    }
    if (!boss) return leave(null, 0);
    var name = (G.monsters[boss] || {}).name || boss, wanted = MERCHANT_SNOW_DISTANCE[boss] || 250;
    state.boss = boss;
    state.plain = plain;
    state.retryAt = now() + 20000;
    if (!plain) await merchantSnowSupplies();
    function inReach(range) {
        var target = get_nearest_monster({ type: boss });
        return target && !target.dead && distance(character, target) < range ? target : null;
    }
    state.away = true;
    for (var until = now() + 45000; now() < until && failed < 5;) {
        merchantOperationCheckpoint(owner);
        var event = merchantSnowEvent(boss), target = inReach(wanted + 180);
        if (!event || character.rip || mrt.forceCourier || courierTripNeeded() || !plain && merchantTotalItemQuantity("snowball") < 1) break;
        if (character.hp < character.max_hp * 0.5) return leave("Too much damage near " + name + ": going home.", 60000);
        if (!target) {
            if (++state.misses > 4) {
                if (MERCHANT_SNOW_SHORE[boss]) merchantSnowBlocked[boss] = now() + 900000;
                return leave(null, 60000);
            }
            state.pileUntil = now() + 5000;
            setMerchantStep("Going to " + name + (plain ? "" : " with snowballs"));
            var spot = { map: event.map, x: event.x, y: event.y - (MERCHANT_SNOW_SHORE[boss] || 0) };
            try { await merchantGo(spot, { stopInReach: true, arrivalCheck: function () { state.pileUntil = now() + 1500; return !merchantSnowEvent(boss) || !!inReach(wanted + 40); } }); }
            catch (error) {
                if (error && error.merchantInterrupted) throw error;
                merchantSnowBlocked[boss] = now() + 900000;
                return leave("No way to " + name + ": " + errMsg(error), 0);
            }
            readyAt = now();
            continue;
        }
        state.misses = 0;
        merchantFightPickup();
        owner.tripId = mrt.courierTripId || null;
        if (!calm && !MERCHANT_SNOW_PILE[boss] && target.target === character.name) return leave(name + " turned on the Merchant: going home.", 60000);
        if (!calm && !target.target || target.s && target.s.fullguardx) {
            if (now() - readyAt > 5000) return leave(null, 15000);
            await sleep(200);
            continue;
        }
        readyAt = now();
        if (MERCHANT_SNOW_PILE[boss]) merchantJoinPile(target);
        else merchantCircleBoss(target, wanted);
        if (character.s && character.s.coop) state.points = character.s.coop.p;
        await merchantWearFrostStaff(owner);
        if (plain ? !can_attack(target) : character.mp < G.skills.snowball.mp || is_on_cooldown("snowball")) { await sleep(60); continue; }
        setMerchantStep((plain ? "Hitting " : "Throwing snowballs at ") + name);
        try {
            await merchantAwait(plain ? "Hit" : "Snowball", plain ? attack(target) : use_skill("snowball", target), owner);
            state.thrown++;
            failed = 0;
        } catch (error) {
            if (error && error.merchantInterrupted) throw error;
            if (!failed++) merchantActivity("system", "A " + (plain ? "hit" : "snowball") + " was refused: " + errMsg(error), "warning");
            await sleep(200);
        }
    }
    merchantFightPickup(true);
    if (failed < 5) state.retryAt = 0;
    if (!merchantSnowEvent(boss) && state.thrown) {
        if (!character.rip) await merchantBossLoot();
        merchantSnowReport(state, name);
    }
}
