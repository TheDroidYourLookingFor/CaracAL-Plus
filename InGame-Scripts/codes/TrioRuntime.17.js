(function checkMerchantMainLoopModules() {
    var required = [
        [67, "MerchantTrioRuntime", "merchantTrioWatchdog"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant runtime parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

game_log(character.name + " autonomous merchant v0122 started.", "green");
game_log("Phase: Gather → Bank → Craft (when goals met) → Repeat", "#8888FF");
merchantActivity("system", "Merchant automation started on " + server.region + " " + server.id + ".", "success");

if (typeof alIsStopped === "function" && alIsStopped() &&
    typeof alLifecycleStart === "function") {
    try {
        AL_LIFECYCLE_STATE = alLifecycleStart();
        game_log("Merchant lifecycle scheduler restarted after a module reload.", "orange");
    } catch (error) {
        logError("Merchant lifecycle restart", error, "system");
    }
}

var merchantRuntimeFallbackTimerKey = "__merchantRuntimeFallbackTimers_" +
    (character && character.name ? character.name : "merchant");
var merchantRuntimeHeadless = !!(typeof parent !== "undefined" && parent && parent.caracAL &&
    typeof parent.caracAL.load_scripts === "function");

function merchantRuntimeClearFallbackTimers() {
    try {
        var previous = parent && parent[merchantRuntimeFallbackTimerKey];
        if (previous && Array.isArray(previous)) {
            previous.forEach(function (timer) {
                try {
                    if (!timer) return;
                    if (timer.kind === "timeout") {
                        timer.cancelled = true;
                        clearTimeout(timer.id);
                    } else clearInterval(timer);
                } catch (_) { }
            });
        }
    } catch (_) { }
    try { parent[merchantRuntimeFallbackTimerKey] = []; } catch (_) { }
}

/** Only advance the first normal scheduler tick on arrival at a fresh away stop. */
function merchantPontyArrival() {
    if (!merchantRuntimeHeadless || typeof merchantPontyServerCycleRead !== "function") return false;
    var state = merchantPontyServerCycleRead();
    if (!state || state.phase !== "switching" || !Number.isInteger(state.index) || state.index < 1) return false;
    var age = now() - state.commandedAt;
    var here = merchantPontyServerCycleCurrentServer();
    return age >= 0 && age <= 30000 && !!here &&
        merchantPontyServerCycleSameServer(here, state.target) &&
        merchantPontyServerCycleSameServer(here, state.servers[state.index]) &&
        !merchantPontyServerCycleSameServer(here, state.home);
}

function merchantRuntimeTimeoutLoop(fn, ms, label) {
    var handle = { kind: "timeout", id: null, cancelled: false };
    var schedule = function (delay) {
        if (handle.cancelled) return;
        var timerApi = typeof setTimeout === "function" ? setTimeout :
            (typeof parent !== "undefined" && parent && typeof parent.setTimeout === "function" ?
                parent.setTimeout.bind(parent) : null);
        if (!timerApi) return;
        handle.id = timerApi(function () {
            if (!handle.cancelled) {
                try {
                    if (!(typeof alIsStopped === "function" && alIsStopped())) fn();
                } catch (error) {
                    logError(label || "Merchant scheduler", error, "system");
                }
            }
            schedule(ms);
        }, delay);
    };
    schedule(fn === mainLoop && merchantPontyArrival() ? 0 : ms);
    try { parent[merchantRuntimeFallbackTimerKey].push(handle); } catch (_) { }
    return handle;
}

function merchantRuntimeInterval(fn, ms, label) {
    if (merchantRuntimeHeadless) return merchantRuntimeTimeoutLoop(fn, ms, label);
    var tracked = merchantInterval(fn, ms);
    if (tracked !== null) return tracked;

    var timer = null;
    try {
        if (typeof setInterval === "function") timer = setInterval(function () {
            if (typeof alIsStopped === "function" && alIsStopped()) return;
            try { fn(); } catch (error) { logError(label || "Merchant scheduler", error, "system"); }
        }, ms);
        else if (typeof parent !== "undefined" && parent && typeof parent.setInterval === "function") {
            timer = parent.setInterval(function () {
                if (typeof alIsStopped === "function" && alIsStopped()) return;
                try { fn(); } catch (error) { logError(label || "Merchant scheduler", error, "system"); }
            }, ms);
        }
    } catch (error) {
        logError(label || "Merchant scheduler", error, "system");
    }
    if (timer) {
        try { parent[merchantRuntimeFallbackTimerKey].push(timer); } catch (_) { }
    }
    return timer;
}

merchantRuntimeClearFallbackTimers();

function merchantRuntimeScheduleLoops() {
    merchantRuntimeClearFallbackTimers();
    merchantRuntimeVitalTimer = merchantRuntimeInterval(vitalLoop, 250, "Merchant vital scheduler");
    merchantRuntimeMainTimer = merchantRuntimeInterval(mainLoop, 500, "Merchant main scheduler");
    merchantRuntimeMessageTimer = merchantRuntimeInterval(merchantRuntimeMessageAndControlLoop, 1000,
        "Merchant message and CaracAL control scheduler");
    merchantRuntimeStateTimer = merchantRuntimeInterval(publishState, MERCHANT_CONFIG.statePublishMs,
        "Merchant state scheduler");
    merchantTrioWatchdogInterval = merchantRuntimeInterval(merchantTrioWatchdog,
        merchantTrioWatchdogConfig().checkEveryMs, "Merchant Trio watchdog scheduler");
}

function merchantRuntimeMessageAndControlLoop() {
    updateMessage();
    if (typeof merchantTrioRuntimePublishStatus === "function") {
        try { merchantTrioRuntimePublishStatus(); }
        catch (error) { logError("Trio Runtime status publish", error, "system"); }
    }
    if (typeof merchantProcessCaracALSettingsApplyRequest === "function") {
        try { merchantProcessCaracALSettingsApplyRequest(); }
        catch (error) { logError("CaracAL Merchant settings apply", error, "system"); }
    }
    if (typeof merchantTrioProcessExternalRuntimeRequest === "function") {
        try { merchantTrioProcessExternalRuntimeRequest(); }
        catch (error) { logError("CaracAL Trio Runtime control", error, "system"); }
    }
    if (typeof merchantTrioInventoryProcessExternalRequest === "function") {
        try { merchantTrioInventoryProcessExternalRequest(); }
        catch (error) { logError("CaracAL Trio Inventory control", error, "system"); }
    }
}

function merchantRuntimeSupervisor() {
    if (mrt.cancelRequested || typeof alIsStopped !== "function" || !alIsStopped()) return;
    if (typeof alLifecycleStart !== "function") return;
    try {
        AL_LIFECYCLE_STATE = alLifecycleStart();
        merchantRuntimeScheduleLoops();
        publishState();
        game_log("Merchant lifecycle scheduler recovered after an unexpected stop.", "orange");
    } catch (error) {
        logError("Merchant lifecycle recovery", error, "system");
    }
}

var merchantRuntimeSupervisorKey = "__merchantRuntimeSupervisor_" +
    (character && character.name ? character.name : "merchant");
try {
    var previousSupervisor = parent && parent[merchantRuntimeSupervisorKey];
    if (previousSupervisor) {
        if (previousSupervisor.kind === "timeout") {
            previousSupervisor.cancelled = true;
            clearTimeout(previousSupervisor.id);
        } else clearInterval(previousSupervisor);
    }
} catch (_) { }
try {
    if (merchantRuntimeHeadless) {
        var supervisor = { kind: "timeout", id: null, cancelled: false };
        var scheduleSupervisor = function () {
            if (supervisor.cancelled) return;
            var timerApi = typeof setTimeout === "function" ? setTimeout :
                (parent && typeof parent.setTimeout === "function" ? parent.setTimeout.bind(parent) : null);
            if (!timerApi) return;
            supervisor.id = timerApi(function () {
                if (!supervisor.cancelled) merchantRuntimeSupervisor();
                scheduleSupervisor();
            }, 2000);
        };
        parent[merchantRuntimeSupervisorKey] = supervisor;
        scheduleSupervisor();
    } else {
        parent[merchantRuntimeSupervisorKey] = typeof setInterval === "function" ?
            setInterval(merchantRuntimeSupervisor, 2000) :
            (parent && typeof parent.setInterval === "function" ? parent.setInterval(merchantRuntimeSupervisor, 2000) : null);
    }
} catch (_) { }

mrt.cancelRequested = false;

if (typeof merchantTrioEquipmentSnapshotStart === "function") merchantTrioEquipmentSnapshotStart();
var merchantRuntimeVitalTimer = null;
var merchantRuntimeMainTimer = null;
var merchantRuntimeMessageTimer = null;
var merchantRuntimeStateTimer = null;
merchantRuntimeScheduleLoops();
publishState();
if (!merchantRuntimeVitalTimer || !merchantRuntimeMainTimer || !merchantRuntimeMessageTimer ||
    !merchantRuntimeStateTimer) {
    game_log("Merchant scheduler could not register one or more timers.", "red");
}
merchantTrioWatchdog();

mrt.phase = "Idle";
mrt.lastStartupPotionAttempt = now();

function vitalLoop() {
    mrt.lastVitalLoopAt = now();

    checkInventoryGeneration();
    if (character.map === "jail" && !character.rip) {
        checkMerchantEmergency();
        return;
    }

    if (merchantTownCastBusy) return;
    checkMerchantEmergency();
    if (character.rip) {
        if (now() - mrt.lastRespawnAt > 5000) {
            mrt.lastRespawnAt = now();
            respawn().catch(function (e) {
                if (e && e.ms > 0 && e.ms < 20000) mrt.lastRespawnAt = now() - 5000 + e.ms + 50;
                else logError("Respawn", e);
            });
        }
        return;
    }
    usePotions();
    merchantOpportunisticMluck();
    if (!mrt.courierTripId && mrt.phase !== "Courier trip" && mrt.courierPhase === "idle") {
        Promise.resolve(manageBooster()).catch(function (e) { logError("Booster management", e, "survival"); });
    }
    lootChests();
}

function allEquipmentGoalsMet(ruleName, targetLevel) {
    for (var i = 0; i < MERCHANT_TEAM.length; i++) {
        var state = readCourierRequest(MERCHANT_TEAM[i]);
        if (!state || !state.equipment) return false;
        var slots = slotsForItem(ruleName);
        for (var s = 0; s < slots.length; s++) {
            var equipped = state.equipment[slots[s]];
            if (!equipped || equipped.name !== ruleName || itemLevel(equipped) < targetLevel) return false;
        }
    }

    var merchantSlots = slotsForItem(ruleName);
    for (var m = 0; m < merchantSlots.length; m++) {
        var merchantWorn = character.slots[merchantSlots[m]];
        if (merchantWorn && merchantWorn.name === ruleName && itemLevel(merchantWorn) < targetLevel) {
            return false;
        }
    }
    return true;
}

function productionGoalsMet() {
    var prod = MERCHANT_CONFIG.production;
    if (!prod.enabled) return false;
    if (prod.minimumGold && character.gold < prod.minimumGold) return false;
    if (prod.minimumLevel && character.level < prod.minimumLevel) return false;
    return true;
}

function mainLoop() {
    mrt.lastMainLoopAt = now();
    mrt.leavesWithTrio = false;
    merchantLeavesForCave();
    if (character.map === "jail" && !character.rip) {
        checkMerchantEmergency();
        return;
    }
    reconcileMerchantCraft();
    var craftReconciliationPaused = merchantCraftReconciliationPending();
    if (craftReconciliationPaused) {
        setMerchantStep("Production paused — reconciling pending craft transaction");
    }

    if (now() - (mrt._lastRejectionSweep || 0) > 30000) {
        mrt._lastRejectionSweep = now();
        for (var _rk in mrt.rejectedCrafts) {
            if (now() >= mrt.rejectedCrafts[_rk].retryAt) delete mrt.rejectedCrafts[_rk];
        }
    }
    if (checkMerchantEmergency() || character.rip) return;
    if (handleMerchantServerSwitch()) return;
    bossBagsRun();
    if (typeof lostFoundWatch === "function") lostFoundWatch();
    if (typeof merchantLeavesWithTrio === "function" && merchantLeavesWithTrio()) return;
    if (mrt.busy) return;
    if (hasQueue()) {
        setMerchantStep((mrt.forceCourier ? "Courier queued — " : "") + "Waiting for the active game operation to finish");
        return;
    }
    mrt.cancelRequested = false;
    if (now() - mrt.lastReturnCheck >= 5000) {
        mrt.lastReturnCheck = now();
        queueReturnDeliveries();
    }

    var activeChannel = gatheringChannel();
    if (activeChannel) {
        startAction("Gathering", async function () {
            await waitForGatheringChannel(activeChannel, 0);
            if (gatheringFinished(activeChannel)) await returnAfterGathering();
        });
        return;
    }

    if (typeof movementBroomEquipNeeded === "function" && movementBroomEquipNeeded()) {
        startAction("Equip movement broom", wearMovementBroom);
        return;
    }
    var smartEquip = !craftReconciliationPaused && smartMerchantUpgrade();
    if (smartEquip) {
        startAction("Equip upgrade", function () { return equipSmartMerchantUpgrade(smartEquip); });
        return;
    }

    if (craftReconciliationPaused) {
        if (mrt.forceCourier || courierTripNeeded()) {
            startAction("Courier trip", executeCourierTrip);
            return;
        }
        if (mrt.forceMluckPatrol || merchantMluckPatrolNeeded()) {
            var pausedPatrolStarted = startAction("Mluck patrol", function () {
                return runFiniteTask(runMluckPatrol);
            });
            if (pausedPatrolStarted) mrt.forceMluckPatrol = false;
            return;
        }
        if (merchantWalksHome()) return;
        if (isMerchantIdleInTown() && bestMluckTarget(true) && skillOk("mluck")) {
            startAction("Mluck maintenance", function () { return castMluck(true); });
            return;
        }
        if (!mrt.forceCourier && !courierTripNeeded() && MERCHANT_CONFIG.gathering.enabled &&
            !mrt.gatheringActive && freeSlots() > MERCHANT_CONFIG.overflow.triggerAtFreeSlots) {
            var pausedGatherSkill = gatheringSkill();
            if (pausedGatherSkill && gatheringCooldownMs(pausedGatherSkill) <= 0 &&
                now() - mrt.lastGatherAttempt > 2000) {
                startAction("Gathering", function () { return doGathering(pausedGatherSkill); });
                return;
            }
        }
        setMerchantStep("Production paused — safe activity only until craft reconciliation completes");
        return;
    }

    if (typeof handleMerchantRogueCourier === "function" && handleMerchantRogueCourier()) return;

    if (typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) {
        mrt.forcePonty = false;
        startAction("Ponty server sweep", runMerchantPontyServerCycle);
        return;
    }

    if (typeof lostFoundDue === "function" && lostFoundDue()) {
        startAction("Lost and Found", function () { return runFiniteTask(runLostFound); });
        return;
    }

    if (MERCHANT_CONFIG.courier.autoJoinTrioServer &&
        typeof ensureHomeServerWithWarrior === "function") {
        var warriorHomeState = get(MERCHANT_CONFIG.courier.warriorStateKey);
        var merchantHomeStatus = ensureHomeServerWithWarrior(warriorHomeState, true, "Merchant");
        if (!merchantHomeStatus.ready) {
            setMerchantStep(merchantHomeStatus.message || "Matching Warrior home server");
            return;
        }
    }

    if (ensureCourierServer()) return;

    if (bossBagsDue()) {
        startAction("Courier trip", executeCourierTrip);
        return;
    }

    if (typeof merchantSnowFightDue === "function" && merchantSnowFightDue()) {
        startAction("Boss snowballs", runMerchantSnowFight);
        return;
    }
    var calm = typeof merchantBossOn !== "function" || !merchantBossOn();

    if (typeof luckySlotWatch === "function") luckySlotWatch();
    if (typeof storageTripWaiting === "function" && storageTripWaiting()) return;
    if (typeof statScrollNeeded === "function" && statScrollNeeded()) {
        startAction("Stat scrolls", function () { return runFiniteTask(runStatScroll); });
        return;
    }

    if (calm && leoCraftNeeded()) {
        startAction("Leo crafting", function () { return runFiniteTask(runLeoCraft); });
        return;
    }

    if (calm && typeof standJobsNeeded === "function" && standJobsNeeded()) {
        startAction("Merchant stand", function () { return runFiniteTask(runStandJobs); });
        return;
    }

    if (calm && upgradeGoalNeeded()) {
        startAction("Upgrade goal", function () { return runFiniteTask(runUpgradeGoal); });
        return;
    }

    if (typeof caracalRunSavedDelivery === "function" && !trioCaveUnderway() && caracalRunSavedDelivery()) return;

    var courierDue = courierTripNeeded();
    if (!mrt.forceCourier && courierDue && freeSlots() <= MERCHANT_CONFIG.overflow.triggerAtFreeSlots) {
        if (needsInventoryCompounds()) {
            startAction("Inventory compounds", function () { return runFiniteTask(runInventoryCompounds); });
            return;
        }
        if (salvageNeeded()) {
            startAction("Salvage cleanup", function () { return runFiniteTask(runSalvage); });
            return;
        }
        if (needsOverflowCleanup()) {
            startAction("Overflow cleanup", function () { return runFiniteTask(doOverflowCleanup); });
            return;
        }
    }

    if (courierDue) {
        startAction("Courier trip", executeCourierTrip);
        return;
    }

    if (typeof startupPotionRestockNeeded === "function" &&
        typeof startupPotionRestockAffordable === "function" &&
        startupPotionRestockNeeded() && startupPotionRestockAffordable() &&
        now() - mrt.lastStartupPotionAttempt >= 60000) {
        mrt.lastStartupPotionAttempt = now();
        startAction("Potion restock", initialSetup);
        return;
    }

    if (typeof merchantBossDue === "function" && merchantBossDue()) {
        startAction("Golden Dart Gun", function () { return runFiniteTask(runMerchantBoss); });
        return;
    }

    if (merchantBoosterDue()) {
        startAction("Buying boosters", function () { return runFiniteTask(runMerchantBooster); });
        return;
    }

    if (typeof merchantDonationDue === "function" && merchantDonationDue()) {
        startAction("Donating", function () { return runFiniteTask(runMerchantDonation); });
        return;
    }

    if (typeof merchantWitchDue === "function" && merchantWitchDue()) {
        startAction("Witch's Cipher", function () { return runFiniteTask(runMerchantWitch); });
        return;
    }

    if (typeof witchTripDue === "function" && witchTripDue()) {
        startAction("Witch's Cipher trip", function () { return runFiniteTask(runWitchTrip); });
        return;
    }

    var tree = typeof alHolidayTree === "function" && now() >= alHolidayRetryAt && alHolidayTree();
    if (tree && !threatNearby()) {
        startAction("Holiday Spirit", function () {
            return runFiniteTask(async function () {
                alHolidayRetryAt = now() + 60000;
                if (alNpcDistance(tree) > 250) await merchantGo(tree.destination);
                merchantCheckpoint();
                await alClaimHolidaySpirit();
            });
        });
        return;
    }

    if (typeof merchantSnowGearDue === "function" && merchantSnowGearDue()) {
        startAction("Fetching the boss gear", function () { return runFiniteTask(runMerchantSnowGear); });
        return;
    }

    if (typeof bankStepUpsDue === "function" && bankStepUpsDue()) {
        startAction("Better gear from the bank", function () { return runFiniteTask(runBankStepUps); });
        return;
    }

    if (typeof merchantGoldShort === "function" && merchantGoldShort()) {
        startAction("Fetching gold", function () { return runFiniteTask(runMerchantGoldTopUp); });
        return;
    }

    if (needsInventoryCompounds()) {
        startAction("Inventory compounds", function () { return runFiniteTask(runInventoryCompounds); });
        return;
    }

    if (calm && merchantBankCraftReady()) {
        startAction("Combining bank items", function () { return runFiniteTask(runBankCrafts); });
        return;
    }

    if (calm && fireDismantleNeeded()) {
        startAction("Dismantling Fire weapons", function () { return runFiniteTask(runFireDismantle); });
        return;
    }

    if (calm && productionGoalsMet() &&
        now() - mrt.lastProductionCheck >= MERCHANT_CONFIG.production.checkEveryMs) {
        mrt.lastProductionCheck = now();
        if (hasProductionWork()) {
            startAction("Production batch", runBatchedProduction);
            return;
        }
    }

    if (salvageNeeded()) {
        startAction("Salvage cleanup", function () { return runFiniteTask(runSalvage); });
        return;
    }

    if (needsOverflowCleanup()) {
        startAction("Overflow cleanup", function () { return runFiniteTask(doOverflowCleanup); });
        return;
    }

    if (needsExplicitSell()) {
        startAction("Selling loot-policy items", function () { return runFiniteTask(doExplicitSell); });
        return;
    }

    if (mrt.pendingDelivery || mrt.pendingDeliveries.length) {
        var delivery = dequeuePendingDelivery();
        startAction("Delivering", function () {
            return runFiniteTask(function () { return deliverSupply(delivery); });
        });
        return;
    }

    if (calm && rareGiftServiceNeeded()) {
        startAction("Rare Gift exchange", function () { return runFiniteTask(runRareGiftServices); });
        return;
    }

    if (calm && marketParcelServiceNeeded()) {
        startAction("Market Parcel exchange", function () { return runFiniteTask(runMarketParcelServices); });
        return;
    }

    if (needsBank()) {
        startAction("Banking", function () {
            return runFiniteTask(doBank);
        });
        return;
    }

    if (toolMaintenanceNeeded()) {
        startAction("Tool maintenance", function () { return runFiniteTask(runToolMaintenance); });
        return;
    }

    if (calm && holidayExchangeNeeded()) {
        startAction("Holiday exchange", function () { return runFiniteTask(runHolidayExchange); });
        return;
    }

    if (calm && seasonalServiceNeeded()) {
        startAction("Seasonal service", function () { return runFiniteTask(runSeasonalServices); });
        return;
    }

    if (calm && anniversaryServiceNeeded()) {

        startAction("Anniversary service", runAnniversaryServices);
        return;
    }

    if (merchantWalksHome()) return;

    if (isMerchantIdleInTown() && bestMluckTarget(true) && skillOk("mluck")) {
        startAction("Mluck maintenance", function () { return castMluck(true); });
        return;
    }

    if (merchantMluckPatrolNeeded()) {
        var patrolStarted = startAction("Mluck patrol", function () {
            return runFiniteTask(runMluckPatrol);
        });
        if (patrolStarted) mrt.forceMluckPatrol = false;
        return;
    }

    if (calm && luckyHuntNeeded()) {
        if (luckyHuntLoaded()) startAction("Unloading", function () { return runFiniteTask(luckyHuntUnload); });
        else startAction("Lucky slot search", function () { return runFiniteTask(runLuckyHunt); });
        return;
    }

    if (calm && MERCHANT_CONFIG.gathering.enabled && !mrt.gatheringActive &&
        freeSlots() > MERCHANT_CONFIG.overflow.triggerAtFreeSlots) {
        var skill = gatheringSkill();
        if (skill && gatheringCooldownMs(skill) <= 0 && now() - mrt.lastGatherAttempt > 2000) {
            startAction("Gathering", function () { return doGathering(skill); });
            return;
        }
    }

    if (mrt.forcePonty) {
        if (!MERCHANT_CONFIG.ponty.enabled) {
            mrt.forcePonty = false;
            merchantActivity("market", "Manual Ponty request ignored because Ponty buying is disabled.", "warning");
            return;
        }
        var pontyConfig = MERCHANT_CONFIG.ponty || {};
        var canForcePontySweep = pontyConfig.scanAllServers &&
            Array.isArray(pontyConfig.items) && pontyConfig.items.length &&
            typeof merchantPontyServerCycleServers === "function" &&
            merchantPontyServerCycleServers().length &&
            typeof runMerchantPontyServerCycle === "function";
        var forcedPontyStarted = canForcePontySweep ?
            startAction("Ponty server sweep", function () {
                return runMerchantPontyServerCycle({ force: true });
            }) :
            startAction("Ponty flipping", function () {
                return runFiniteTask(function () { return doPonty({ force: true, source: "manual" }); });
            });
        if (forcedPontyStarted) mrt.forcePonty = false;
        return;
    }

    if (MERCHANT_CONFIG.ponty.enabled &&
        calm && typeof merchantPontyServerCycleDue === "function" && merchantPontyServerCycleDue()) {
        startAction("Ponty server sweep", runMerchantPontyServerCycle);
        return;
    }

    if (calm && MERCHANT_CONFIG.ponty.enabled &&
        (typeof merchantPontyPlainCheckDue === "function" ? merchantPontyPlainCheckDue() :
            (typeof merchantPontyCheckDue === "function" ? merchantPontyCheckDue() :
                now() - mrt.lastPontyCheck >= MERCHANT_CONFIG.ponty.checkEveryMs))) {
        var quietPontyCheck = typeof merchantPontyQuickCheckSpot === "function" && merchantPontyQuickCheckSpot();
        startAction("Ponty flipping", function () {
            return quietPontyCheck && typeof runMerchantPontyQuickCheck === "function" ?
                runMerchantPontyQuickCheck() : runFiniteTask(doPonty);
        }, { quiet: quietPontyCheck });
        return;
    }

    if (merritStandNeeded()) {
        mrt.lastMerritStandCheck = now();
        startAction("Merrit stand", runMerritStandWithBackoff);
        return;
    }

    if (MERCHANT_CONFIG.market.enabled && now() >= (mrt.marketRetryAt || 0)) {
        if (!character.stand ||
            now() - mrt.lastMarketRefresh >= MERCHANT_CONFIG.market.refreshEveryMs) {
            startAction("Market", runMarketWithBackoff);
            return;
        }
    }

    if (mrt.action === "Starting") {
        mrt.action = "Idle";
        mrt.phase = "Idle";
        mrt.actionStartedAt = now();
    }
    setMerchantStep(merchantWaitingStep());
}

var MERCHANT_MERRIT_REWARD_INTERVAL_MS = 2 * 60 * 1000;

function merchantMerritRewardTimer() {
    var marketEnabled = !!(MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.enabled);
    if (!marketEnabled || !character.stand) {
        mrt.merritRewardStandOpenedAt = 0;
        mrt.merritRewardNextAt = 0;
        return null;
    }

    var timestamp = now();
    if (!mrt.merritRewardStandOpenedAt || !mrt.merritRewardNextAt) {
        mrt.merritRewardStandOpenedAt = timestamp;
        mrt.merritRewardNextAt = timestamp + MERCHANT_MERRIT_REWARD_INTERVAL_MS;
    }
    if (timestamp >= mrt.merritRewardNextAt) {
        var elapsed = timestamp - mrt.merritRewardStandOpenedAt;
        var completedCycles = Math.floor(elapsed / MERCHANT_MERRIT_REWARD_INTERVAL_MS) + 1;
        mrt.merritRewardNextAt = mrt.merritRewardStandOpenedAt +
            completedCycles * MERCHANT_MERRIT_REWARD_INTERVAL_MS;
    }
    return {
        remainingMs: Math.max(0, mrt.merritRewardNextAt - timestamp),
        intervalMs: MERCHANT_MERRIT_REWARD_INTERVAL_MS,
        standOut: true
    };
}

function updateMessage() {
    merchantMerritRewardTimer();
    var parts = [mrt.escapePromise ? "Escaping" : mrt.phase];
    if (mrt.gatheringActive) parts.push("gathering");
    parts.push(freeSlots() + " slots");
    parts.push(Math.floor(character.gold / 1000) + "k gold");
    set_message(parts.join(" | "));
}

var merchantPanel = null;

var merchantPanelInterval = null;

var merchantTrioInventoryPanel = null;

var merchantTrioInventoryPanelInterval = null;

var merchantServerPanel = null;

var merchantServerPanelInterval = null;

var merchantLogPanel = null;

var merchantLogFilter = "all";

var merchantLogSearch = "";
