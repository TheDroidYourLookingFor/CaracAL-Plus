(function checkMerchantRogueCourierModules() {
    var required = [
        [85, "RogueConfig", "rogueTripKey"],
        [65, "MerchantCourierRequests", "courierTripNeeded"],
        [14, "MerchantCourier", "serviceCourierMember"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant Rogue courier parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader (85 and 91 load after 14 and before 17).";
    game_log(message, "red");
    throw new Error(message);
})();

var MERCHANT_ROGUE_TRIP_KEY = rogueTripKey();

var merchantRogueLastHopAt = 0;

var merchantRogueLastCheckAt = 0;

var MERCHANT_ROGUE_MANUAL_WINDOW_MS = 10 * 60 * 1000;

var merchantRogueManualAt = 0;

function merchantRogueManualPending() {
    return merchantRogueManualAt > 0 && now() - merchantRogueManualAt <= MERCHANT_ROGUE_MANUAL_WINDOW_MS;
}

/** Called by requestCourierTrip (MerchantCourierRequests.65.js). Remembers the click only when a Rogue is reporting; logs why when it is not. */
function merchantRogueManualCourierRequest() {
    if (!ROGUE_CONFIG.courier.enabled) return false;
    var name = merchantRogueMemberName();
    if (!name) {
        if (get(ROGUE_PRESENCE_KEY)) merchantRogueLog("manual courier ignored: no Rogue has reported in the last 30 seconds.", "warning");
        return false;
    }
    merchantRogueManualAt = now();
    merchantRogueLastCheckAt = 0;
    merchantRogueLog("manual courier requested for " + name + ".", "info");
    return true;
}

/** Text for merchantWaitingStep while a forced courier waits and the click is still pending for the Rogue. */
function merchantRogueWaitingStep() {
    if (!merchantRogueManualPending()) return null;
    var name = merchantRogueMemberName();
    return name ? "Courier queued — waiting for " + name + " (the Rogue) to become available" : null;
}

ROGUE_CONFIG.target.rareItems.forEach(function (name) { MERCHANT_HIDDEN_LOOT_ITEMS[name] = true; });

/**
 * persisted trip record
 * { trip: {id, rogue, target:{region,id}, home:{region,id}, away, phase, reasons, critical, startedAt, phaseAt, attempts, hops, retargets, result},
 *   lastEndedAt, backoffUntil, completed, failed, updatedAt }
 */
function merchantRogueRecord() {
    var stored = get(MERCHANT_ROGUE_TRIP_KEY);
    var record = stored && typeof stored === "object" ? stored : {};
    return {
        trip: record.trip && typeof record.trip === "object" ? record.trip : null,
        lastEndedAt: Number(record.lastEndedAt) || 0,
        backoffUntil: Number(record.backoffUntil) || 0,
        completed: Number(record.completed) || 0,
        failed: Number(record.failed) || 0
    };
}

function merchantRogueSaveRecord(record) {
    record.updatedAt = now();
    set(MERCHANT_ROGUE_TRIP_KEY, record);
    return record;
}

/** Changes the stored trip in place: mutate(trip, record) runs on a fresh copy, then it is saved. Returns the trip (or null when there is none). */
function merchantRogueUpdateTrip(mutate) {
    var record = merchantRogueRecord();
    if (!record.trip) return null;
    mutate(record.trip, record);
    merchantRogueSaveRecord(record);
    return record.trip;
}

function merchantRogueSetPhase(phase) {
    return merchantRogueUpdateTrip(function (trip) {
        trip.phase = phase;
        trip.phaseAt = now();
    });
}

function merchantRogueLog(message, level) {
    merchantActivity("courier", "Rogue: " + message, level || "info");
}

/** who the Rogue is and what it wants */
function merchantRogueMemberName() {
    var presence = get(ROGUE_PRESENCE_KEY);
    if (!presence || !presence.name || !presence.updatedAt || now() - presence.updatedAt > 30000) return null;
    var names = ROGUE_CONFIG.rogueNames || [];
    if (names.length && names.indexOf(presence.name) === -1) return null;
    if (presence.name === MERCHANT_CONFIG.merchant || MERCHANT_TEAM.indexOf(presence.name) !== -1) return null;
    return presence.name;
}

function merchantRogueIsRogueName(name) {
    if (!name || name === MERCHANT_CONFIG.merchant || MERCHANT_TEAM.indexOf(name) !== -1) return false;
    var names = ROGUE_CONFIG.rogueNames || [];
    if (names.length) return names.indexOf(name) !== -1;
    var presence = get(ROGUE_PRESENCE_KEY);
    return !!(presence && presence.name === name);
}

function merchantRogueOnMyServer(request) {
    return !!request && request.serverRegion === server.region && request.serverId === server.id;
}

/** Reasons for a trip and whether it is urgent. Mirrors the Trio's triggers: potions (courierPotionNeedForMember), enough pickup stacks, low free space. */
function merchantRogueWanted(request) {
    var cfg = ROGUE_CONFIG.courier;
    var courier = request.courier;
    var reasons = [];
    var hp = courierPotionNeedForMember(request, "hpot0");
    var mp = courierPotionNeedForMember(request, "mpot0");
    if (hp > 0 || mp > 0) reasons.push("potions " + hp + " HP / " + mp + " MP");
    var elixir = courierVitalityElixirNeedForMember(request);
    if (elixir > 0) reasons.push("elixir refill " + elixir);
    var pickup = Math.max(0, Math.floor(Number(courier.pickupCount) || 0));
    var free = Number(courier.freeSlots);
    if (pickup >= Math.max(1, cfg.pickupMinStacks) || (pickup > 0 && isFinite(free) && free <= cfg.lowFreeSlots)) {
        reasons.push(pickup + " pickup stack" + (pickup === 1 ? "" : "s"));
    }
    return {
        reasons: reasons,
        critical: reasons.length > 0 && (courier.critical === true || (isFinite(free) && free <= 0)),
        luck: courier.mluckWanted === true && MERCHANT_CONFIG.mluck.enabled !== false
    };
}

/** The Merchant never goes to a PVP server, and only to a server that is in the live list. */
function merchantRogueServerAllowed(region, id) {
    var entry = merchantAvailableServers().filter(function (candidate) {
        return candidate.region === region && candidate.name === id;
    })[0];
    return !!entry && !entry.pvp && String(entry.name).toUpperCase() !== "PVP";
}

function merchantRogueHomeServer() {
    var warrior = get(MERCHANT_CONFIG.courier.warriorStateKey);
    if (warrior && warrior.updatedAt && now() - warrior.updatedAt <= MERCHANT_CONFIG.courier.requestFreshMs &&
        warrior.serverRegion && warrior.serverId) {
        return { region: warrior.serverRegion, id: warrior.serverId };
    }
    return { region: server.region, id: server.id };
}

/** Where the Merchant belongs after a trip: with the Warrior when known, otherwise where the trip began. */
function merchantRogueReturnTarget(trip) {
    var home = merchantRogueHomeServer();
    var warrior = get(MERCHANT_CONFIG.courier.warriorStateKey);
    var warriorKnown = warrior && warrior.updatedAt && now() - warrior.updatedAt <= MERCHANT_CONFIG.courier.requestFreshMs &&
        warrior.serverRegion && warrior.serverId;
    return warriorKnown ? home : (trip.home || home);
}

/** should a trip start? */
function merchantRogueTripDecision() {
    var cfg = ROGUE_CONFIG.courier;
    if (!cfg.enabled || !MERCHANT_CONFIG.courier.enabled) return null;
    var name = merchantRogueMemberName();
    if (!name) return null;
    var request = readCourierRequest(name);
    if (!request || request.rip || !courierServiceableRequest(request)) return null;
    var wanted = merchantRogueWanted(request);
    var same = merchantRogueOnMyServer(request);
    var manual = merchantRogueManualPending();
    var reasons = wanted.reasons.slice();
    if (wanted.luck && same) reasons.push("Merchant's Luck");
    if (manual) reasons.push("manual courier");
    if (!reasons.length) return null;
    var record = merchantRogueRecord();
    var t = now();
    if (!manual) {
        if (t < record.backoffUntil) return null;
        if (t - record.lastEndedAt < (wanted.critical ? cfg.criticalTripGapMs : cfg.minTripGapMs)) return null;
    }
    if (!wanted.critical && courierTripNeeded()) return null;
    if (!same && !merchantRogueServerAllowed(request.serverRegion, request.serverId)) return null;
    return { name: name, request: request, reasons: reasons, critical: wanted.critical, same: same, manual: manual };
}

function merchantRogueStartTrip(decision) {
    var request = decision.request;
    var t = now();
    var trip = {
        id: character.name + "-rogue-" + t,
        rogue: decision.name,
        target: { region: request.serverRegion, id: request.serverId },
        home: merchantRogueHomeServer(),
        away: !decision.same,
        phase: decision.same ? "servicing" : "preparing",
        reasons: decision.reasons,
        critical: !!decision.critical,
        manual: !!decision.manual,
        startedAt: t,
        phaseAt: t,
        attempts: 0,
        hops: 0,
        retargets: 0,
        result: null
    };
    var record = merchantRogueRecord();
    record.trip = trip;
    merchantRogueSaveRecord(record);
    merchantRogueLog("courier trip to " + decision.name + " (" + decision.reasons.join(", ") + ")" +
        (decision.same ? "." : " on " + request.serverRegion + " " + request.serverId + "."), "info");
    game_log("Rogue courier trip: " + decision.reasons.join(", "), "#8eff8e");
    if (decision.manual) {
        merchantRogueManualAt = 0;
        if (mrt.forceCourier && !courierTripNeeded()) mrt.forceCourier = false;
    }
}

/** finishing */
function merchantRogueEndTrip(ok, note) {
    var record = merchantRogueRecord();
    if (!record.trip || record.trip.phase === "returning") return;
    var t = now();
    var cfg = ROGUE_CONFIG.courier;
    record.lastEndedAt = t;
    if (ok) record.completed++;
    else {
        record.failed++;
        record.backoffUntil = t + cfg.failBackoffMs;
    }
    record.trip.phase = "returning";
    record.trip.phaseAt = t;
    record.trip.result = ok ? "ok" : (note || "failed");
    merchantRogueSaveRecord(record);
    merchantRogueLog(ok ? "courier trip finished" + (note ? " (" + note + ")" : "") + "." : "courier trip ended (" + (note || "failed") + "); next try after " +
        rogueFormatDuration(cfg.failBackoffMs) + ".", ok ? "success" : "warning");
}

function merchantRogueClearTrip() {
    var record = merchantRogueRecord();
    record.trip = null;
    merchantRogueSaveRecord(record);
}

/** server hop */
function merchantRogueHop(region, id, why) {
    if (now() - merchantRogueLastHopAt < 15000) return true;
    var started = startAction("Rogue courier: changing server", async function () {
        await closeStand();
        merchantCheckpoint();
        publishCourierState("changing_server", null, { destinationRegion: region, destinationId: id });
        merchantRogueLog("changing to " + region + " " + id + " (" + why + ").", "info");
        change_server(region, id);
    });
    if (started) {
        merchantRogueLastHopAt = now();
        merchantRogueUpdateTrip(function (trip) { trip.hops = (trip.hops || 0) + 1; });
    }
    return true;
}

/**
 * the visit
 * mode "full"    Rogue is on this server: prepare, service and clean up like a Trio trip.
 * mode "prepare" at home before travelling: make room and buy potions.
 * mode "service" on the Rogue's server: service only (cleanup happens at home afterwards).
 */
async function runMerchantRogueTrip(trip, mode) {
    var name = trip.rogue;
    var cfg = MERCHANT_CONFIG.courier;
    var request = readCourierRequest(name);
    if (!courierServiceableRequest(request)) throw new Error(name + " is not asking for a courier any more");
    if (mode !== "prepare" && !merchantRogueOnMyServer(request)) throw new Error(name + " is not on this server");
    var pickupSlots = Math.max(0, Math.floor(Number(request.courier.pickupCount) || 0));
    var required = Math.max(cfg.minimumPickupFreeSlots, Math.min(character.items.length, pickupSlots));
    var deliveriesBefore = mrt.sessionDeliveries;
    var servicesBefore = mrt.courierServiceCount || 0;

    if (mode === "prepare" || mode === "full") {
        await prepareCourierCapacity(required, true);
    } else if (freeSlots() < required) {
        await prepareCourierCapacity(required, true);
    }
    mrt.courierTripId = trip.id;
    merchantTravelMluckSeen = {};
    merchantRogueLog("planned courier route for " + name + " (" + (trip.reasons || []).join(", ") + ").", "info");
    publishCourierState("planning", null, { members: [name] });

    if (mode !== "service") {
        merchantCheckpoint();
        await buyCourierPotions([request]);
        await courierFetchVitalityElixirs([request]);
        await prepareCourierCapacity(required, true);
    }
    if (mode === "prepare") {
        publishCourierState("complete", null);
        mrt.courierTripId = null;
        return { serviced: false };
    }

    for (var pass = 0; pass < cfg.maxPickupPasses; pass++) {
        var current = readCourierRequest(name);
        if (!courierServiceableRequest(current) || !merchantRogueOnMyServer(current)) break;
        if (pass > 0 && !current.courier.hpNeeded && !current.courier.mpNeeded &&
            !current.courier.vitalityElixirNeed && !current.courier.pickupCount) break;
        try {
            if (current.courier.pickupCount && freeSlots() < cfg.minimumPickupFreeSlots) {
                var ready = await prepareCourierCapacity(Math.min(character.items.length, current.courier.pickupCount), true);
                if (!ready && !courierHasDelivery(current)) break;
            }
            mrt.courierCurrentMember = current.name;
            merchantCheckpoint();
            var result = await serviceCourierMember(current);
            if (!result.remainingPickupCount) break;
            if (result.capacityLimited) {
                if (!(await prepareCourierCapacity(MERCHANT_CONFIG.overflow.targetFreeSlots, false, true))) break;
            } else if (!result.pickedUp && !result.returnedItems) break;
        } catch (error) {
            if (error && (error.merchantInterrupted || error.alStopped)) throw error;
            logError("Rogue courier service for " + current.name, error, "courier");
            break;
        }
    }
    merchantCheckpoint();
    var serviced = mrt.sessionDeliveries > deliveriesBefore || (mrt.courierServiceCount || 0) > servicesBefore;

    if (mode === "full") {
        if (serviced) await returnFromCourierWithTown();
        mrt.courierCurrentMember = null;
        publishCourierState("cleanup", null);
        merchantCheckpoint();
        await sellCourierJunk();
        await runInventoryCompounds();
        await doOverflowCleanup();
        merchantCheckpoint();
        await processCourierItems();
        if (mrt.sessionDeliveries > deliveriesBefore) await restockMerchantPotionReserve("Rogue courier return");
        merchantCheckpoint();
        var bankNeeded = MERCHANT_CONFIG.bank.enabled && (
            mrt.forceBank || character.gold > merchantCarryGold() ||
            (!bankItemStorageBlocked() && freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots && hasBankableItems(false))
        );
        if (bankNeeded) await doBank();
    }
    mrt.courierCurrentMember = null;
    mrt.sessionCourierTrips++;
    publishCourierState("complete", null);
    mrt.courierTripId = null;
    return { serviced: serviced };
}

/** Wraps runMerchantRogueTrip like executeCourierTrip wraps runCourierTrip: always resets the courier flags and records how the trip ended. */
async function executeMerchantRogueTrip(trip, mode) {
    var deliveriesBefore = mrt.sessionDeliveries;
    var servicesBefore = mrt.courierServiceCount || 0;
    var tripsBefore = mrt.sessionCourierTrips;
    var returnState = { townUsed: false, townMap: null };
    var outcome = null;
    var failure = "";
    mrt.courierTownCastUsedThisTrip = false;
    mrt.courierTownCastMap = null;
    try {
        outcome = await runMerchantRogueTrip(trip, mode);
    } catch (error) {
        failure = (error && (error.message || error.reason)) || String(error);
        throw error;
    } finally {
        var wasInterrupted = !!mrt.courierTripId;
        var serviced = mrt.sessionDeliveries > deliveriesBefore || (mrt.courierServiceCount || 0) > servicesBefore;
        try {
            if (mode === "full" && serviced) await returnFromCourierWithTown();
        } finally {
            if (wasInterrupted) publishCourierState("interrupted", null);
            mrt.courierTripId = null;
            mrt.courierCurrentMember = null;
            mrt.courierPhase = "idle";
            returnState = { townUsed: mrt.courierTownCastUsedThisTrip, townMap: mrt.courierTownCastMap };
            try {
                if (mode === "prepare") {
                    if (outcome) merchantRogueSetPhase("travelling");
                    else merchantRogueEndTrip(false, failure || "preparation failed");
                } else if (outcome && outcome.serviced) {
                    merchantRogueEndTrip(true);
                } else if (trip.manual && !failure) {
                    merchantRogueEndTrip(true, "nothing was handed over or collected");
                } else {
                    merchantRogueEndTrip(false, failure || "nothing could be handed over");
                }
            } catch (recordError) {
                logError("Rogue courier record", recordError, "courier");
            }
        }
        if (mode === "full") {
            await returnToIdleAfterTask(serviced || mrt.sessionCourierTrips > tripsBefore, returnState);
        }
    }
}

/** After an away trip: sell / process what the Rogue handed over, refill the potion reserve, go to the idle spot. */
async function runMerchantRogueHomeCleanup() {
    merchantCheckpoint();
    publishCourierState("cleanup", null);
    await sellCourierJunk();
    await runInventoryCompounds();
    await doOverflowCleanup();
    merchantCheckpoint();
    await processCourierItems();
    if (typeof restockMerchantPotionReserve === "function") await restockMerchantPotionReserve("Rogue courier return");
    publishCourierState("complete", null);
    mrt.courierPhase = "idle";
}

/**
 * the trip state machine, called once per main-loop tick while a trip exists
 * Returns true when it took the tick (the main loop must not do anything else: the Merchant may be away from the Trio's server).
 */
function merchantRogueContinueTrip(record) {
    var trip = record.trip;
    var cfg = ROGUE_CONFIG.courier;
    var t = now();

    if (t - (trip.startedAt || 0) > cfg.tripMaxMs + cfg.returnHomeMaxMs + 5 * 60 * 1000) {
        merchantRogueClearTrip();
        return false;
    }
    if (trip.phase !== "returning" && t - (trip.startedAt || 0) > cfg.tripMaxMs) {
        merchantRogueEndTrip(false, "trip took longer than " + rogueFormatDuration(cfg.tripMaxMs));
        return true;
    }

    if (trip.phase === "preparing") {
        var preparing = startAction("Rogue courier: preparing", function () { return executeMerchantRogueTrip(trip, "prepare"); });
        if (!preparing) setMerchantStep("Rogue courier: waiting to prepare");
        return true;
    }

    if (trip.phase === "travelling") {
        var latest = readCourierRequest(trip.rogue);
        if (latest && !(latest.serverRegion === trip.target.region && latest.serverId === trip.target.id)) {
            if ((trip.retargets || 0) >= 2 || !merchantRogueServerAllowed(latest.serverRegion, latest.serverId)) {
                merchantRogueEndTrip(false, "the Rogue changed server");
                return true;
            }
            trip = merchantRogueUpdateTrip(function (stored) {
                stored.target = { region: latest.serverRegion, id: latest.serverId };
                stored.retargets = (stored.retargets || 0) + 1;
                stored.hops = 0;
            });
        }
        if (server.region === trip.target.region && server.id === trip.target.id) {
            merchantRogueSetPhase("servicing");
            return true;
        }
        if ((trip.hops || 0) >= 3) {
            merchantRogueEndTrip(false, "could not reach " + trip.target.region + " " + trip.target.id);
            return true;
        }
        setMerchantStep("Travelling to the Rogue on " + trip.target.region + " " + trip.target.id);
        return merchantRogueHop(trip.target.region, trip.target.id, "courier trip to the Rogue");
    }

    if (trip.phase === "servicing") {
        var request = readCourierRequest(trip.rogue);
        var here = courierServiceableRequest(request) && merchantRogueOnMyServer(request);
        if (!here) {
            if (!(server.region === trip.target.region && server.id === trip.target.id)) {
                merchantRogueSetPhase("travelling");
                return true;
            }
            if (t - (trip.phaseAt || t) > cfg.arrivalWaitMs) {
                merchantRogueEndTrip(false, "the Rogue was not found on this server");
            } else {
                setMerchantStep("Waiting for the Rogue's status on " + server.region + " " + server.id);
            }
            return true;
        }
        if ((trip.attempts || 0) >= cfg.maxServiceAttempts) {
            merchantRogueEndTrip(false, "service attempts used up");
            return true;
        }
        var mode = trip.away ? "service" : "full";
        var started = startAction("Rogue courier", function () { return executeMerchantRogueTrip(trip, mode); });
        if (started) merchantRogueUpdateTrip(function (stored) { stored.attempts = (stored.attempts || 0) + 1; });
        return true;
    }

    if (trip.phase === "returning") {
        var home = merchantRogueReturnTarget(trip);
        var atHome = server.region === home.region && server.id === home.id;
        if (!trip.away) {
            merchantRogueClearTrip();
            return false;
        }
        if (atHome || t - (trip.phaseAt || t) > cfg.returnHomeMaxMs) {
            var cleanup = trip.result === "ok";
            merchantRogueClearTrip();
            if (atHome) {
                startAction("Rogue courier: back home", function () {
                    return runFiniteTask(cleanup ? runMerchantRogueHomeCleanup : function () { return Promise.resolve(); },
                        { allowTownReturn: true });
                });
                return true;
            }
            return false;
        }
        setMerchantStep("Returning from the Rogue to " + home.region + " " + home.id);
        return merchantRogueHop(home.region, home.id, "back to the Trio's server");
    }

    merchantRogueClearTrip();
    return false;
}

/** Main-loop hook. true = the Merchant is busy with a Rogue trip this tick (or just started one); false = carry on as usual. */
function handleMerchantRogueCourier() {
    if (!ROGUE_CONFIG.courier.enabled) return false;
    try {
        var record = merchantRogueRecord();
        if (record.trip) return merchantRogueContinueTrip(record);
        var t = now();
        if (t - merchantRogueLastCheckAt < 2000) return false;
        merchantRogueLastCheckAt = t;
        var decision = merchantRogueTripDecision();
        if (!decision) return false;
        merchantRogueStartTrip(decision);
        return true;
    } catch (error) {
        if (error && (error.merchantInterrupted || error.alStopped)) throw error;
        logError("Rogue courier", error, "courier");
        return false;
    }
}

merchantOn("item_received", function (data) {
    if (!data || MERCHANT_TEAM.indexOf(data.from) !== -1 || !merchantRogueIsRogueName(data.from)) return;
    courierReceivedStacks[data.from] = (courierReceivedStacks[data.from] || 0) + 1;
    mrt.sessionPickupStacks++;
});
