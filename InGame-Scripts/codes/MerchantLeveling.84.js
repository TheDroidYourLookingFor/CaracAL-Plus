var MERCHANT_DONATION_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantDonationLog", "entries");
var MERCHANT_DONATION_RATES_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantDonationLog", "rates");
var merchantDonationRetryAt = 0;
var merchantDonationBusy = false;

/** The server rates the whole donation using its treasury before the transfer. */
function merchantDonationRate(treasury) {
    if (!Number.isFinite(treasury) || treasury < 0) return 0;
    return treasury < 500000000 ? 4.8 : treasury <= 1000000000 ? 4 : 3.2;
}

/** Remembers what a server pays, for the settings window. */
function merchantDonationNoteRate(treasury) {
    var rate = merchantDonationRate(treasury);
    if (!rate) return rate;
    var saved = alStorageRead(MERCHANT_DONATION_RATES_KEY, null) || {};
    var home = typeof merchantPontyServerCycleHomeServer === "function" ? merchantPontyServerCycleHomeServer() : server;
    var servers = saved.servers || {};
    servers[server.region + " " + server.id] = { rate: rate, treasury: treasury, at: now() };
    alStorageWrite(MERCHANT_DONATION_RATES_KEY, { home: home ? home.region + " " + home.id : saved.home || null, servers: servers });
    return rate;
}

/** Read the current server's treasury without donating or opening a listing. */
function merchantDonationQuote() {
    return new Promise(function (resolve) {
        var socket = parent.socket;
        function finish(value) {
            clearTimeout(timer);
            socket.removeListener("game_response", receive);
            resolve(value);
        }
        function receive(data) {
            if (data && data.response === "lostandfound_info") finish(merchantDonationNoteRate(data.gold));
        }
        if (!socket || !socket.on || !socket.removeListener) return resolve(0);
        var timer = setTimeout(function () { finish(0); }, 5000);
        socket.on("game_response", receive);
        try { socket.emit("lostandfound", "info"); } catch (_) { finish(0); }
    });
}

/** Looks at this server's rate again when the noted one is older than five minutes. Every server on a Ponty sweep gets one look. */
async function merchantDonationRefreshRate() {
    var saved = alStorageRead(MERCHANT_DONATION_RATES_KEY, null);
    var known = saved && saved.servers && saved.servers[server.region + " " + server.id];
    if (!known || now() - known.at > 300000) await merchantDonationQuote();
}

/** Missing storage or a damaged ledger must never be mistaken for fresh spending authority. */
function merchantDonationLedger() {
    var day = new Date(now()).toISOString().slice(0, 10);
    try {
        var raw = alStorageArea().getItem(MERCHANT_DONATION_KEY);
        if (raw == null) return { version: 1, day: day, spent: 0, today: 0, entries: [] };
        var ledger = JSON.parse(raw);
        if (!ledger || ledger.version !== 1 || !Array.isArray(ledger.entries) ||
            !Number.isSafeInteger(ledger.spent) || !Number.isSafeInteger(ledger.today) ||
            ledger.spent < ledger.today || ledger.today < 0 ||
            !/^\d{4}-\d{2}-\d{2}$/.test(ledger.day) || ledger.day > day) return null;
        if (ledger.day !== day) {
            ledger.today = 0;
            ledger.day = day;
        }
        return ledger;
    } catch (_) { return null; }
}

/** Compute a single request, bounded by remaining XP, lifetime and optional UTC daily budgets. */
function merchantDonationPlan(rate) {
    var cfg = MERCHANT_CONFIG.donation;
    if (!cfg || cfg.enabled !== true || ![3.2, 4, 4.8].includes(cfg.minRate) ||
        ![3.2, 4, 4.8].includes(rate) || rate < cfg.minRate ||
        ![cfg.goldBudget, cfg.dailyLimit, cfg.keepGold, cfg.targetLevel,
            character.gold, character.level, character.max_xp].every(function (n) {
            return Number.isSafeInteger(n) && n >= 0;
        }) || character.level >= cfg.targetLevel || cfg.targetLevel > 100 ||
        !Number.isFinite(character.xp) || character.xp < 0 || character.xp >= character.max_xp ||
        character.gold < cfg.keepGold || !cfg.goldBudget) return null;
    var ledger = merchantDonationLedger();
    if (!ledger) return null;
    var xp = character.max_xp - character.xp;
    for (var level = character.level + 1; level < cfg.targetLevel; level++) {
        var required = G.levels && G.levels[level];
        if (!Number.isSafeInteger(required) || required <= 0) return null;
        xp += required;
    }
    var carried = character.gold - cfg.keepGold;
    var bank = cfg.useBank === true && Number.isSafeInteger(cfg.bankReserve) && cfg.bankReserve >= 0 &&
        MERCHANT_CONFIG.bank && MERCHANT_CONFIG.bank.enabled === true && typeof bank_withdraw === "function";
    var gold = Math.min(1000000000, Math.ceil(xp / rate), cfg.goldBudget - ledger.spent,
        cfg.dailyLimit ? cfg.dailyLimit - ledger.today : Infinity, bank ? Infinity : carried);
    return gold > 0 ? { ledger: ledger, gold: gold, carried: carried } : null;
}

function merchantDonationDue() {
    return !merchantDonationBusy && !character.rip && now() >= merchantDonationRetryAt &&
        typeof donate_gold === "function" && !!merchantDonationPlan(4.8);
}

/** Reserve the request before sending. A timeout may still mean the server spent the gold. */
async function merchantDonationSend(plan, rate) {
    var ledger = plan.ledger;
    var record = { at: now(), server: server.region + " " + server.id, gold: plan.gold,
        rate: rate, xp: 0, status: "pending" };
    ledger.spent += record.gold;
    ledger.today += record.gold;
    ledger.entries.push(record);
    ledger.entries = ledger.entries.slice(-50);
    if (!alStorageWrite(MERCHANT_DONATION_KEY, ledger) ||
        alStorageArea().getItem(MERCHANT_DONATION_KEY) !== JSON.stringify(ledger)) {
        throw new Error("Cannot reserve donation budget");
    }
    var before = character.gold, levelBefore = character.level, xpBefore = character.xp;
    try {
        var response = await donate_gold(record.gold);
        if (!response || response.success !== true || response.failed || response.gold !== record.gold ||
            ![3.2, 4, 4.8].includes(response.xprate)) throw new Error("Donation not confirmed");
        record.status = "confirmed";
        record.rate = response.xprate;
        record.xp = Math.floor(record.gold * response.xprate);
    } finally {
        if (record.status === "pending") record.status = "uncertain";
        if (!alStorageWrite(MERCHANT_DONATION_KEY, ledger)) throw new Error("Donation remains reserved");
    }
    merchantActivity("donation", "Donated " + record.gold.toLocaleString() +
        " gold for " + record.xp.toLocaleString() + " XP.", "success");
    for (var i = 0; i < 20; i++) {
        if (character.gold <= before - record.gold && (character.level > levelBefore || character.xp > xpBefore)) {
            merchantDonationRetryAt = 0;
            break;
        }
        await sleep(150);
    }
}

/** Only draw a shortfall when both banking switches allow it, never to replenish the pocket reserve. */
async function runMerchantDonation(sweep) {
    if (!merchantDonationDue()) return;
    var owner = merchantOperationOwner();
    function allowed() {
        merchantOperationCheckpoint(owner);
        return !mrt.forceCourier && !mrt.pendingDelivery && (!sweep || MERCHANT_CONFIG.donation.duringSweep === true);
    }
    if (!allowed()) return;
    merchantDonationBusy = true;
    merchantDonationRetryAt = now() + 300000;
    try {
        merchantCheckpoint();
        var dest = find_npc("lostandfound");
        if (!dest) return;
        var rate = await merchantDonationQuote();
        if (!allowed() || (sweep && rate !== 4.8)) return;
        var plan = merchantDonationPlan(rate);
        if (!plan) {
            if (!sweep) merchantActivity("donation", rate ? "Waiting for a better rate. Current XP per gold: " + rate : "Donation rate unavailable.", "warning");
            return;
        }
        if (plan.gold > plan.carried) {
            merchantCheckpoint();
            setMerchantStep("Fetching donation gold");
            await merchantGo("bank", { useTown: false });
            merchantCheckpoint();
            plan = merchantDonationPlan(rate);
            if (!allowed() || !plan || !character.bank || !Number.isSafeInteger(character.bank.gold)) return;
            var amount = Math.min(plan.gold - plan.carried, character.bank.gold - MERCHANT_CONFIG.donation.bankReserve);
            if (amount > 0) {
                var before = character.gold;
                await merchantAwait("Donation withdrawal", bank_withdraw(amount), owner);
                for (var i = 0; i < 20 && character.gold < before + amount; i++) await sleep(150);
                if (character.gold !== before + amount) return;
            } else if (!plan.carried) return;
        }
        if (!allowed()) return;
        setMerchantStep("Checking the donation rate at Lost and Found");
        await merchantGoNpc(dest, "lostandfound");
        rate = await merchantDonationQuote();
        merchantCheckpoint();
        plan = merchantDonationPlan(rate);
        if (!allowed() || (sweep && rate !== 4.8) || !plan || !plan.carried || character.map !== dest.map ||
            !(Math.hypot(character.x - dest.x, character.y - dest.y) <= 500)) return;
        plan.gold = Math.min(plan.gold, plan.carried);
        await merchantDonationSend(plan, rate);
    } finally {
        merchantDonationBusy = false;
    }
}
