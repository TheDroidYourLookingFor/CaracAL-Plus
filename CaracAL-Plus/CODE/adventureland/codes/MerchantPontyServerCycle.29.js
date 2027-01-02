var MERCHANT_PONTY_SERVER_CYCLE_KEY = alStorageKey(
    MERCHANT_CONFIG.merchant,
    "MerchantPontyServerCycle",
    "state",
    "droid_merchant_ponty_server_cycle_v1_" + character.name
);
var MERCHANT_PONTY_LAST_SWEEP_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantPontyServerCycle", "lastSweep");
var MERCHANT_PONTY_SERVER_CYCLE_VERSION = 1;
var MERCHANT_PONTY_SERVER_CYCLE_RETRY_MS = 15000;
var MERCHANT_PONTY_SERVER_CYCLE_MAX_MS = 30 * 60 * 1000;

function merchantPontyServerCycleCurrentServer() {
    if (typeof server === "undefined" || !server || !server.region || !server.id) return null;
    return { region: String(server.region), id: String(server.id) };
}

function merchantPontyServerCycleKey(target) {
    return target && target.region && target.id ? String(target.region) + "|" + String(target.id) : "";
}

function merchantPontyServerCycleSameServer(left, right) {
    return !!left && !!right && merchantPontyServerCycleKey(left) === merchantPontyServerCycleKey(right);
}

function merchantPontyServerCycleHomeServer() {
    var ownHome = typeof homeServerSyncOwnHome === "function" ? homeServerSyncOwnHome() : null;
    if (ownHome && ownHome.region && ownHome.id) {
        return { region: String(ownHome.region), id: String(ownHome.id) };
    }
    if (typeof character !== "undefined" && character && character.home) return null;
    return merchantPontyServerCycleCurrentServer();
}

function merchantPontyHomeIdleTown() {
    var idle = MERCHANT_CONFIG.idle || {};
    var home = merchantPontyServerCycleHomeServer();
    var current = merchantPontyServerCycleCurrentServer();
    return !!home && !!current && merchantPontyServerCycleSameServer(home, current) &&
        !!idle.map && character.map === idle.map && (!character.in || character.in === character.map);
}

function merchantPontyCheckEveryMs() {
    var config = MERCHANT_CONFIG.ponty || {};
    var normal = Math.max(10000, Number(config.checkEveryMs) || 120 * 1000);
    if (!merchantPontyHomeIdleTown()) return normal;
    var home = Math.max(10000, Number(config.homeCheckEveryMs) || 60 * 1000);
    return Math.min(normal, home);
}

function merchantPontyCheckDue() {
    return now() - (mrt.lastPontyCheck || 0) >= merchantPontyCheckEveryMs();
}

var MERCHANT_PONTY_HOME_QUICK_CHECK_MS = 10 * 1000;
var MERCHANT_PONTY_HOME_QUICK_ERROR_BACKOFF_MS = 50 * 1000;

function merchantPontyQuickCheckSpot() {
    var idle = MERCHANT_CONFIG.idle || {};
    var home = merchantPontyServerCycleHomeServer();
    var current = merchantPontyServerCycleCurrentServer();
    if (!home || !current || !merchantPontyServerCycleSameServer(home, current)) return false;
    if (!idle.map || character.map !== idle.map || (character.in && character.in !== character.map)) return false;
    var ponty = typeof find_npc === "function" ? find_npc("secondhands") : null;
    return !!ponty && typeof alNpcInRange === "function" && alNpcInRange(ponty, "secondhands");
}

function merchantPontyQuickCheckDue() {
    return now() - (mrt.lastPontyQuickCheckAt || 0) >= MERCHANT_PONTY_HOME_QUICK_CHECK_MS;
}

/** Due test of the single-server (not sweep) check in the main loop: the quick clock at the quick spot, the normal one elsewhere. */
function merchantPontyPlainCheckDue() {
    return merchantPontyQuickCheckSpot() ? merchantPontyQuickCheckDue() : merchantPontyCheckDue();
}

/**
 * The quick check as a main-loop action. Same as runFiniteTask(doPonty) except that a check that neither moved the merchant nor closed
 * its stand (the usual "nothing on the buy list" case) does not go back to the idle spot: that return would close the market stand
 * and walk at every check whenever the stand spot is not within 50 px of the idle spot. After anything else the return runs as before.
 */
async function runMerchantPontyQuickCheck() {
    var startMap = character.map;
    var startX = Number(character.x);
    var startY = Number(character.y);
    var standWasOpen = !!character.stand;
    try {
        return await doPonty();
    } finally {
        var unchanged = character.map === startMap && !!character.stand === standWasOpen &&
            Math.hypot(Number(character.x) - startX, Number(character.y) - startY) < 5;
        if (!unchanged) await returnToIdleAfterTask(false);
    }
}

function merchantPontyServerCycleRead() {
    var state = get(MERCHANT_PONTY_SERVER_CYCLE_KEY);
    if (!state || state.version !== MERCHANT_PONTY_SERVER_CYCLE_VERSION ||
        !state.home || !Array.isArray(state.servers) || !state.servers.length ||
        ["checking", "switching", "returning"].indexOf(state.phase) === -1) return null;
    if (!Number.isFinite(Number(state.index)) || Number(state.index) < 0) state.index = 0;
    return state;
}

function merchantPontyServerCycleWrite(state) {
    set(MERCHANT_PONTY_SERVER_CYCLE_KEY, state);
    return state;
}

function merchantPontyServerCycleClear() {
    set(MERCHANT_PONTY_SERVER_CYCLE_KEY, null);
}

/** One line in the persistent Ponty log (MerchantPontyLog.97.js); a missing or failing log never disturbs the sweep. With `since` CaracAL+ adds what the checks since then did. */
function merchantPontyServerCycleLog(text, level, since) {
    try {
        if (typeof merchantPontyLogAddEvent === "function") merchantPontyLogAddEvent(text, level, since);
    } catch (_) { }
}

function merchantPontyServerCycleServers() {
    var entries = [];
    try {
        entries = typeof merchantAvailableServers === "function" ? merchantAvailableServers() :
            (typeof get_servers === "function" ? (get_servers() || []) : []);
    } catch (_) {
        entries = [];
    }
    var result = [];
    var seen = {};
    entries.forEach(function (entry) {
        if (!entry || !entry.region || !entry.name) return;
        var target = { region: String(entry.region), id: String(entry.name) };
        var key = merchantPontyServerCycleKey(target);
        if (seen[key]) return;
        seen[key] = true;
        result.push(target);
    });
    var current = merchantPontyServerCycleCurrentServer();
    if (current && !seen[merchantPontyServerCycleKey(current)]) result.push(current);
    return result;
}

function merchantPontyServerCycleStart(force) {
    force = !!force;
    var config = MERCHANT_CONFIG.ponty || {};
    if (!force && (!config.enabled || !config.scanAllServers || !merchantPontyHomeIdleTown())) return null;
    if (!Array.isArray(config.items) || !config.items.length) return null;

    var home = merchantPontyServerCycleHomeServer();
    var available = merchantPontyServerCycleServers();
    if (!home || !available.length) return null;

    var ordered = [home];
    available.forEach(function (entry) {
        if (!merchantPontyServerCycleSameServer(entry, home)) ordered.push(entry);
    });
    var started = merchantPontyServerCycleWrite({
        version: MERCHANT_PONTY_SERVER_CYCLE_VERSION,
        phase: "checking",
        home: home,
        target: home,
        servers: ordered,
        index: 0,
        startedAt: now(),
        commandedAt: 0,
        manual: force
    });
    merchantPontyServerCycleLog("Server sweep started" + (force ? " (manual)" : "") + ": " + ordered.length + " server" +
        (ordered.length === 1 ? "" : "s") + ", home " + home.region + " " + home.id + ".", "info");
    return started;
}

function merchantPontyServerCycleActive() {
    return !!merchantPontyServerCycleRead();
}

/** True while the Trio is out for a boss or one is about to appear: then the Merchant belongs to them, and no sweep starts or goes on. */
function merchantPontyBossNear() {
    return typeof trioGrinchSoon === "function" && trioGrinchSoon(300000) || typeof bossBagsNext === "function" && !!bossBagsNext();
}

function merchantPontyServerCycleDue() {
    var config = MERCHANT_CONFIG.ponty || {};
    if (merchantPontyServerCycleActive()) return false;
    if (typeof witchTripTarget === "function" && witchTripTarget(600000)) return false;
    if (merchantPontyBossNear()) return false;
    if (!config.enabled || !config.scanAllServers || !merchantPontyHomeIdleTown()) return false;
    if (!Array.isArray(config.items) || !config.items.length) return false;
    if (!merchantPontyServerCycleServers().length) return false;
    var last = alStorageRead(MERCHANT_PONTY_LAST_SWEEP_KEY, null);
    return Date.now() - (Number(last && last.at) || 0) >= Math.max(1, Number(config.sweepMinutes) || 15) * 60000;
}

function merchantPontyServerCycleReturnHome(state, reason) {
    state.phase = "returning";
    state.target = state.home;
    state.commandedAt = 0;
    if (reason) state.reason = reason;
    return merchantPontyServerCycleWrite(state);
}

async function merchantPontyServerCycleSwitch(state, target) {
    var current = merchantPontyServerCycleCurrentServer();
    if (merchantPontyServerCycleSameServer(current, target)) return false;
    if (state.commandedAt && now() - state.commandedAt < MERCHANT_PONTY_SERVER_CYCLE_RETRY_MS) {
        setMerchantStep("Waiting for server change to " + target.region + " " + target.id);
        return true;
    }
    if (typeof change_server !== "function") throw new Error("change_server is unavailable");

    state.target = target;
    state.commandedAt = now();
    merchantPontyServerCycleWrite(state);
    setMerchantStep("Changing to " + target.region + " " + target.id + (state.witch ? " for the Witch's Cipher" : state.sale ? " to sell to a player" : " for Ponty"));
    merchantCheckpoint();
    await closeStand();
    try {
        change_server(target.region, target.id);
    } catch (error) {
        state.commandedAt = 0;
        merchantPontyServerCycleWrite(state);
        throw error;
    }
    return true;
}

async function runMerchantPontyServerCycle(options) {
    options = options || {};
    var state = merchantPontyServerCycleRead() || merchantPontyServerCycleStart(!!options.force);
    if (!state) return false;

    if (now() - state.startedAt > MERCHANT_PONTY_SERVER_CYCLE_MAX_MS && state.phase !== "returning") {
        merchantActivity("market", "Ponty server sweep exceeded its safety limit; returning home.", "warning");
        merchantPontyServerCycleLog("Server sweep exceeded its " + Math.round(MERCHANT_PONTY_SERVER_CYCLE_MAX_MS / 60000) + " minute safety limit; returning home.", "warning");
        state = merchantPontyServerCycleReturnHome(state, "safety timeout");
    }

    var config = MERCHANT_CONFIG.ponty || {};
    if (!state.manual && (!config.enabled || !config.scanAllServers)) {
        state = merchantPontyServerCycleReturnHome(state, "server sweep disabled");
    }

    var current = merchantPontyServerCycleCurrentServer();
    if (state.phase !== "returning" && !state.manual && !state.sale && !state.witch &&
        (typeof trioGrinchTrip === "function" && trioGrinchTrip() || merchantPontyServerCycleSameServer(current, state.home) && merchantPontyBossNear())) {
        state = merchantPontyServerCycleReturnHome(state, "the Trio is out for a boss");
    }
    if (state.phase === "returning") {
        if (merchantPontyServerCycleSameServer(current, state.home)) {
            if (state.witch) {
                merchantPontyServerCycleClear();
                mrt.forceBank = true;
                setMerchantStep("Returned home from the Witch");
                return false;
            }
            if (state.sale) {
                merchantPontyServerCycleClear();
                standSaleGiveUp(state.startedAt, "the trip did not get there", true);
                mrt.forceBank = true;
                merchantActivity("market", "Back home from the sales trip.", "success");
                setMerchantStep("Returned home from the sales trip");
                return false;
            }
            var totals = typeof merchantPontyLogTotalsSince === "function" && !alNativeRecords() ? merchantPontyLogTotalsSince(state.startedAt) : null;
            merchantPontyServerCycleLog("Server sweep finished" + (state.reason ? " (" + state.reason + ")" : "") + ", back on the home server" +
                (totals ? ": " + totals.servers + " server" + (totals.servers === 1 ? "" : "s") + " checked, " + totals.bought + " listing" +
                    (totals.bought === 1 ? "" : "s") + " bought for " + totals.spent.toLocaleString() + " gold" +
                    (totals.problems ? ", " + totals.problems + " check" + (totals.problems === 1 ? "" : "s") + " with errors" : "") : "") + ".",
                totals && totals.problems ? "warning" : "success", state.startedAt);
            merchantPontyServerCycleClear();
            if (state.index || state.reason !== "the Trio is out for a boss") alStorageWrite(MERCHANT_PONTY_LAST_SWEEP_KEY, { at: Date.now() });
            mrt.lastPontyCheck = now();
            merchantActivity("market", "Ponty server sweep finished; returned to the home server.", "success");
            setMerchantStep("Returned home after Ponty server sweep");
            return false;
        }
        await merchantPontyServerCycleSwitch(state, state.home);
        return true;
    }

    var target = state.servers[state.index];
    if (!target) {
        state = merchantPontyServerCycleReturnHome(state, "all servers checked");
        await merchantPontyServerCycleSwitch(state, state.home);
        return true;
    }
    if (!merchantPontyServerCycleSameServer(current, target)) {
        state.phase = "switching";
        merchantPontyServerCycleWrite(state);
        await merchantPontyServerCycleSwitch(state, target);
        return true;
    }
    if (state.phase === "switching") {
        state.phase = "checking";
        state.commandedAt = 0;
        merchantPontyServerCycleWrite(state);
    }

    setMerchantStep((state.witch ? "Witch's Cipher on " : state.sale ? "Selling on " : "Checking Ponty on ") + current.region + " " + current.id);
    if (typeof witchNoteRounds === "function") witchNoteRounds(true);
    try {
        if (state.witch) await witchVisit();
        else if (state.sale) await standSaleStop(merchantOperationOwner());
        else await doPonty({ force: true, source: state.manual ? "sweep (manual)" : "sweep" });
    } catch (error) {
        logError((state.witch ? "Witch's Cipher on " : state.sale ? "Sales trip on " : "Ponty server sweep on ") + current.region + " " + current.id, error, "market");
        if (state.sale && !state.witch) standSaleGiveUp(state.startedAt, "the visit was broken off", false);
        merchantActivity("market", (state.witch ? "The Witch's Cipher failed on " : state.sale ? "The sale failed on " : "Ponty check failed on ") + current.region + " " + current.id + "; going on.", "warning");
    }

    if (!state.sale && MERCHANT_CONFIG.donation?.duringSweep && typeof merchantDonationDue === "function" && merchantDonationDue()) {
        try {
            await runMerchantDonation(true);
        } catch (error) {
            logError("Donation during Ponty sweep", error, "donation");
        }
    }

    state.index += 1;
    state.commandedAt = 0;
    if (state.index >= state.servers.length) {
        state = merchantPontyServerCycleReturnHome(state, "all servers checked");
        await merchantPontyServerCycleSwitch(state, state.home);
        return true;
    }

    state.phase = "switching";
    state.target = state.servers[state.index];
    merchantPontyServerCycleWrite(state);
    await merchantPontyServerCycleSwitch(state, state.target);
    return true;
}
