var MERCHANT_PONTY_LOG_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantPontyLog", "entries");
var MERCHANT_PONTY_LOG_VERSION = 1;
var MERCHANT_PONTY_LOG_MAX_ENTRIES = 300;
var MERCHANT_PONTY_LOG_MAX_CHARS = 200000;
var MERCHANT_PONTY_LOG_MAX_ITEMS = 40;

function merchantPontyLogRead() {
    var data = alStorageRead(MERCHANT_PONTY_LOG_KEY, null);
    var entries = data && data.version === MERCHANT_PONTY_LOG_VERSION && Array.isArray(data.entries) ? data.entries : [];
    return entries.filter(function (entry) {
        return entry && typeof entry === "object" && Number.isFinite(Number(entry.at)) && (entry.kind === "run" || entry.kind === "event");
    });
}

function merchantPontyLogSerialized(entries) {
    return JSON.stringify({ version: MERCHANT_PONTY_LOG_VERSION, entries: entries });
}

function merchantPontyLogWrite(entries) {
    if (entries.length > MERCHANT_PONTY_LOG_MAX_ENTRIES) entries = entries.slice(entries.length - MERCHANT_PONTY_LOG_MAX_ENTRIES);
    while (entries.length > 1 && merchantPontyLogSerialized(entries).length > MERCHANT_PONTY_LOG_MAX_CHARS) {
        entries = entries.slice(Math.max(1, Math.ceil(entries.length / 10)));
    }
    if (alStorageWrite(MERCHANT_PONTY_LOG_KEY, { version: MERCHANT_PONTY_LOG_VERSION, entries: entries })) return true;
    entries = entries.slice(Math.floor(entries.length / 2));
    return alStorageWrite(MERCHANT_PONTY_LOG_KEY, { version: MERCHANT_PONTY_LOG_VERSION, entries: entries });
}

function merchantPontyLogItems(list) {
    return (Array.isArray(list) ? list : []).slice(0, MERCHANT_PONTY_LOG_MAX_ITEMS).map(function (item) {
        var out = { name: String(item && item.name || "?") };
        if (item && item.p) out.p = String(item.p).slice(0, 24);
        if (item && Number(item.level) > 0) out.level = Number(item.level);
        if (item && Number(item.q) > 1) out.q = Number(item.q);
        if (item && Number(item.price) > 0) out.price = Math.round(Number(item.price));
        if (item && item.error) out.error = String(item.error).slice(0, 140);
        return out;
    });
}

function merchantPontyLogItemKey(item) {
    return (item.name || "") + "|" + (item.p || "") + "|" + (item.level || 0) + "|" + (item.q || 1) + "|" + (item.price || 0);
}

function merchantPontyLogNormalizeRun(run) {
    var wanted = Array.isArray(run.wanted) ? run.wanted : [];
    var entry = {
        kind: "run",
        at: Number(run.at) || Date.now(),
        end: Number(run.end) || Date.now(),
        count: 1,
        server: String(run.server || ""),
        source: String(run.source || "auto"),
        outcome: String(run.outcome || "ok"),
        listings: Math.max(0, Number(run.listings) || 0),
        wantedCount: wanted.length,
        wanted: merchantPontyLogItems(wanted),
        bought: merchantPontyLogItems(run.bought),
        failed: merchantPontyLogItems(run.failed),
        unaffordable: merchantPontyLogItems(run.unaffordable),
        skipped: merchantPontyLogItems(run.skipped),
        inventoryFull: !!run.inventoryFull
    };
    if (run.reason) entry.reason = String(run.reason).slice(0, 200);
    if (Number.isFinite(Number(run.goldBefore))) entry.goldBefore = Math.round(Number(run.goldBefore));
    if (Number.isFinite(Number(run.goldAfter))) entry.goldAfter = Math.round(Number(run.goldAfter));
    if (run.bank && typeof run.bank === "object") {
        entry.bank = {};
        ["trip", "skipped", "needed", "bankGold", "withdrew"].forEach(function (key) {
            if (run.bank[key] !== undefined && run.bank[key] !== null && run.bank[key] !== "") entry.bank[key] = run.bank[key];
        });
    }
    entry.lastAt = entry.end;
    entry.sig = [entry.outcome, entry.reason || "", entry.server, entry.source, entry.inventoryFull ? 1 : 0,
        entry.wanted.map(merchantPontyLogItemKey).join(","), entry.skipped.map(merchantPontyLogItemKey).join(","), entry.unaffordable.map(merchantPontyLogItemKey).join(","),
        entry.bank ? (entry.bank.trip ? "trip" : "") + (entry.bank.skipped || "") : ""].join("#");
    return entry;
}

function merchantPontyLogHadEffect(entry) {
    return entry.outcome === "error" || entry.outcome === "interrupted" || (entry.bought && entry.bought.length) ||
        (entry.failed && entry.failed.length) || (entry.bank && Number(entry.bank.withdrew) > 0);
}

function merchantPontyLogAddRun(run) {
    try {
        var entry = merchantPontyLogNormalizeRun(run || {});
        if (alNativeRecords()) return parent.caracalNative.ponty(entry) !== false;
        var entries = merchantPontyLogRead();
        var last = entries[entries.length - 1];
        if (last && last.kind === "run" && !merchantPontyLogHadEffect(last) && !merchantPontyLogHadEffect(entry) && last.sig === entry.sig) {
            last.count = (Number(last.count) || 1) + 1;
            last.lastAt = entry.end;
            last.end = entry.end;
            last.listings = entry.listings;
            if (entry.goldAfter !== undefined) last.goldAfter = entry.goldAfter;
        } else {
            entries.push(entry);
        }
        return merchantPontyLogWrite(entries);
    } catch (_) {
        return false;
    }
}

function merchantPontyLogAddEvent(text, level, since) {
    try {
        var entry = {
            kind: "event",
            at: Date.now(),
            server: typeof merchantPontyServerLabel === "function" ? merchantPontyServerLabel() : "",
            level: level || "info",
            text: String(text || "").slice(0, 300)
        };
        if (since > 0) entry.since = since;
        if (alNativeRecords()) return parent.caracalNative.ponty(entry) !== false;
        var entries = merchantPontyLogRead();
        entries.push(entry);
        return merchantPontyLogWrite(entries);
    } catch (_) {
        return false;
    }
}

function merchantInventoryTotal(name, level) {
    return (character.items || []).reduce(function (total, item) {
        return total + (item && item.name === name && itemLevel(item) === level ? itemQty(item) : 0);
    }, 0);
}

async function buySecondhandListing(listing) {
    if (typeof buy_secondhand === "function") return await Promise.resolve(buy_secondhand(listing));
    throw new Error("Verified secondhand purchase API is unavailable");
}

var MERCHANT_PONTY_PRIMLINGS = 20;

/** Primlings that rare gear on the upgrade list needs are bought without being ticked. */
function merchantPontyPrimling(name) {
    return typeof craftPrimlingsWanted === "function" && name === CRAFT_PRIMLING && craftPrimlingsWanted();
}

function merchantPontyItemSelected(name) {
    var configured = MERCHANT_CONFIG.ponty && MERCHANT_CONFIG.ponty.items;
    return Array.isArray(configured) && configured.indexOf(name) !== -1 || merchantPontyPrimling(name);
}

/**
 * Ponty's listings carry no price field. The server charges calculate_item_value * 2 (* 3 for cash-shop items) * quantity when a
 * listing is bought (node/server.js "sbuy"), and the client's Ponty window computes the same number, so it is computed here.
 * Returns 0 when the value cannot be computed; the buy is then still tried and the server decides.
 */
function merchantPontyListingPrice(listing) {
    if (!listing || !listing.name) return 0;
    var value = computedItemValue(listing);
    if (!(value > 0)) return 0;
    var definition = G.items && G.items[listing.name];
    return Math.ceil(value * (definition && definition.cash ? 3 : 2) * (listing.q || 1));
}

function merchantPontyServerLabel() {
    return typeof server !== "undefined" && server && server.id ? String(server.region || "") + " " + String(server.id) : "";
}

var MERCHANT_PONTY_SPENT_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantPontyLog", "spent");
var MERCHANT_PONTY_DAY_MS = 24 * 60 * 60 * 1000;

function merchantPontyLimit(name) {
    var limits = MERCHANT_CONFIG.ponty && MERCHANT_CONFIG.ponty.limits;
    return (Array.isArray(limits) ? limits : []).find(function (limit) { return limit && limit.name === name; }) ||
        (merchantPontyPrimling(name) ? { name: name, keep: MERCHANT_PONTY_PRIMLINGS } : {});
}

function merchantPontySpentRead() {
    var data = alStorageRead(MERCHANT_PONTY_SPENT_KEY, null);
    return (data && Array.isArray(data.entries) ? data.entries : []).filter(function (entry) {
        return entry && Number(entry.gold) > 0 && Date.now() - Number(entry.at) < MERCHANT_PONTY_DAY_MS;
    });
}

function merchantPontySpentToday() {
    return merchantPontySpentRead().reduce(function (sum, entry) { return sum + Number(entry.gold); }, 0);
}

function merchantPontySpentAdd(gold) {
    if (!(gold > 0)) return;
    var entries = merchantPontySpentRead();
    entries.push({ at: Date.now(), gold: Math.round(gold) });
    alStorageWrite(MERCHANT_PONTY_SPENT_KEY, { version: 1, entries: entries });
}

/** The name of a listing on the buy list: titled ones such as shiny are items of their own. */
function merchantPontyKey(listing) {
    return typeof alItemKey === "function" ? alItemKey(listing) : listing.name;
}

/** Bag plus bank as last seen, every level counted. Pieces with a rare title count only for their own entry on the buy list. */
function merchantPontyOwned(key) {
    var name = key.split("@")[0], titled = 0;
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null) || {};
    [character.items].concat(Object.keys(bank).filter(function (pack) { return /^items\d+$/.test(pack); }).map(function (pack) { return bank[pack]; })).forEach(function (items) {
        (Array.isArray(items) ? items : []).forEach(function (item) {
            if (!item || item.name !== name || item.l || item.b) return;
            var own = merchantPontyKey(item);
            if (name === key ? own !== name : own === key) titled += Number(item.q) || 1;
        });
    });
    if (name !== key) return titled;
    return Math.max(0, merchantTotalItemQuantity(name) + (typeof courierVitalityBankStock === "function" ? Number(courierVitalityBankStock(name)) || 0 : 0) - titled);
}

/** True while the bank has fewer than three free places as last seen. What is unknown does not count as full. */
function merchantBankNearlyFull() {
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null) || {};
    var packs = Object.keys(bank).filter(function (pack) { return /^items\d+$/.test(pack) && Array.isArray(bank[pack]); });
    return packs.length > 0 && packs.reduce(function (free, pack) { return free + Math.max(0, 42 - bank[pack].filter(Boolean).length); }, 0) < 3;
}

/**
 * Which of these listings may be bought: { wanted, skipped: [{ listing, price, reason }] }. Ponty sells a stack only as a whole, so one
 * that would go over a limit is left, and everything while the bank is full. "Always" items come first and ignore every limit.
 */
function merchantPontyPlan(found) {
    var config = MERCHANT_CONFIG.ponty, owned = {}, wanted = [], skipped = [];
    var day = Number(config.dayLimit) > 0 ? Number(config.dayLimit) - merchantPontySpentToday() : Infinity;
    var bank = character.bank || (typeof merchantBankViewerLoadLocal === "function" ? merchantBankViewerLoadLocal() : null);
    var bankGold = bank ? Number(bank.gold) : NaN, bankKnown = Number.isFinite(bankGold);
    var purse = Number(config.keepGold) > 0 ? character.gold + (bankKnown ? bankGold : 0) - Number(config.keepGold) : Infinity;
    var full = merchantBankNearlyFull();
    found.map(function (entry) { return { entry: entry, limit: merchantPontyLimit(merchantPontyKey(entry.listing)) }; }).sort(function (left, right) {
        return Number(!!right.limit.always) - Number(!!left.limit.always) || left.entry.price - right.entry.price;
    }).forEach(function (row) {
        var name = merchantPontyKey(row.entry.listing), quantity = Number(row.entry.listing.q) || 1, price = row.entry.price, reason = "";
        if (owned[name] === undefined) owned[name] = merchantPontyOwned(name);
        if (!row.limit.always) {
            if (full) reason = "the bank is full";
            else if (Number(row.limit.keep) > 0 && owned[name] + quantity > Number(row.limit.keep)) reason = "have " + owned[name] + " of " + row.limit.keep;
            else if (!(price > 0) && (Number(row.limit.maxPrice) > 0 || day !== Infinity || purse !== Infinity)) reason = "price unknown";
            else if (Number(row.limit.maxPrice) > 0 && price / quantity > Number(row.limit.maxPrice)) reason = "over the price limit";
            else if (price > day) reason = "over the 24-hour limit";
            else if (price > purse) reason = bankKnown ? "would go below the gold to keep" : "the gold in the bank is not known yet";
            if (reason) return skipped.push({ listing: row.entry.listing, price: price, reason: reason });
            day -= price;
        }
        purse -= price;
        owned[name] += quantity;
        wanted.push(row.entry);
    });
    return { wanted: wanted, skipped: skipped };
}

/**
 * Reads Ponty's stock and returns { total, wanted: [{ listing, price }], skipped } with the buy-list listings the limits allow, and the rest.
 * Returns null when the stock reply has no usable listing array.
 */
async function merchantPontyReadStock() {
    var stock = await Promise.resolve(get_secondhands());
    var listings = stock && (stock.items || stock);
    if (!Array.isArray(listings)) return null;
    var wanted = listings.filter(function (listing) {
        return listing && listing.name && listing.rid && merchantPontyItemSelected(merchantPontyKey(listing));
    }).map(function (listing) {
        return { listing: listing, price: merchantPontyListingPrice(listing) };
    });
    var plan = merchantPontyPlan(wanted);
    return { total: listings.length, wanted: plan.wanted, skipped: plan.skipped };
}

var MERCHANT_PONTY_GOLD_RETRY_MS = 10 * 60 * 1000;

/** One item of a Ponty log entry (see MerchantPontyLog.97.js). */
function merchantPontyRunItem(listing, price, error) {
    var item = { name: listing.name, level: itemLevel(listing), q: listing.q || 1, price: price || 0 };
    if (listing.p) item.p = String(listing.p);
    if (error) item.error = String(error);
    return item;
}

/**
 * Walks to the bank and withdraws up to `shortfall` gold for the Ponty purchases. Returns the gold withdrawn. Returns 0 without a
 * trip when bank use is disabled or the bank ran short on the previous trip less than ten minutes ago. What happened is noted in run.bank.
 */
async function merchantPontyWithdrawGold(shortfall, run) {
    shortfall = Math.ceil(shortfall);
    if (!(shortfall > 0)) return 0;
    if (!MERCHANT_CONFIG.bank || MERCHANT_CONFIG.bank.enabled === false) {
        run.bank = { trip: false, skipped: "disabled", needed: shortfall };
        warnUnsupportedMerchantApi("ponty_gold", "Ponty needs " + shortfall.toLocaleString() + " more gold, but bank use is disabled in the configuration.");
        return 0;
    }
    if (now() < (mrt.pontyGoldRetryAt || 0)) {
        run.bank = { trip: false, skipped: "cooldown", needed: shortfall };
        return 0;
    }

    setMerchantStep("Fetching " + shortfall.toLocaleString() + " gold from the bank for Ponty");
    merchantCheckpoint();
    await merchantGo("bank");
    if (!character.bank) throw new Error("Bank data unavailable");
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);

    var bankGold = Math.floor(Number(character.bank.gold) || 0);
    var amount = Math.min(bankGold, shortfall);
    run.bank = { trip: true, needed: shortfall, bankGold: bankGold, withdrew: 0 };
    if (amount < shortfall) mrt.pontyGoldRetryAt = now() + MERCHANT_PONTY_GOLD_RETRY_MS;
    if (amount <= 0) {
        merchantActivity("banking", "Ponty needs " + shortfall.toLocaleString() + " more gold, but the bank has none.", "warning");
        return 0;
    }
    merchantCheckpoint();
    await merchantAwait("Bank withdraw", bank_withdraw(amount));
    await sleep(400);
    run.bank.withdrew = amount;
    merchantActivity("banking", "Withdrew " + amount.toLocaleString() + " gold from the bank for Ponty" +
        (amount < shortfall ? " (the bank could not cover the full " + shortfall.toLocaleString() + ")" : "") + ".", amount < shortfall ? "warning" : "success");
    return amount;
}

/**
 * Buys the listings of buy-list items that the limits allow (merchantPontyPlan) and keeps them. No profit check. When the gold in the inventory does not cover the listings, the shortfall is withdrawn from the bank first.
 * options.source says what started the check (recorded in the Ponty log): "auto" (default), "manual", "sweep" or "sweep (manual)".
 */
async function doPonty(options) {
    options = options || {};
    setMerchantStep("Checking Ponty's buy list");
    if (!MERCHANT_CONFIG.ponty.enabled) return;
    var quick = !options.force && typeof merchantPontyQuickCheckSpot === "function" && merchantPontyQuickCheckSpot();
    if (quick) {
        if (typeof merchantPontyQuickCheckDue === "function" && !merchantPontyQuickCheckDue()) return;
        mrt.lastPontyQuickCheckAt = now();
    } else {
        var checkEveryMs = typeof merchantPontyCheckEveryMs === "function" ?
            merchantPontyCheckEveryMs() : MERCHANT_CONFIG.ponty.checkEveryMs;
        if (!options.force && now() - mrt.lastPontyCheck < checkEveryMs) return;
        mrt.lastPontyCheck = now();
    }

    var overlapQuote = !!options.force && (options.source === "sweep" || options.source === "sweep (manual)") &&
        typeof merchantDonationRefreshRate === "function";
    if (!overlapQuote && typeof merchantDonationRefreshRate === "function") await merchantDonationRefreshRate();
    var run = {
        at: Date.now(), server: merchantPontyServerLabel(), source: options.source || "auto", outcome: "ok", reason: "",
        listings: 0, wanted: [], bought: [], failed: [], unaffordable: [], skipped: [], inventoryFull: false, bank: null, goldBefore: character.gold
    };
    try {
        return await merchantPontyRun(run, overlapQuote);
    } catch (error) {
        run.outcome = error && error.merchantInterrupted ? "interrupted" : "error";
        run.reason = String(errMsg(error));
        if (quick && run.outcome === "error" && typeof MERCHANT_PONTY_HOME_QUICK_ERROR_BACKOFF_MS === "number") {
            mrt.lastPontyQuickCheckAt = now() + MERCHANT_PONTY_HOME_QUICK_ERROR_BACKOFF_MS;
        }
        throw error;
    } finally {
        run.end = Date.now();
        run.goldAfter = character.gold;
        try {
            if (typeof merchantPontyLogAddRun === "function") merchantPontyLogAddRun(run);
        } catch (_) { }
    }
}

/** Settle both reads before buying or switching, even if one request fails. */
async function merchantPontySweepStock() {
    var results = await Promise.allSettled([merchantDonationRefreshRate(), merchantPontyReadStock()]);
    for (var result of results) if (result.status === "rejected") throw result.reason;
    return results[1].value;
}

async function merchantPontyRun(run, overlapQuote) {
    var configuredItems = MERCHANT_CONFIG.ponty && Array.isArray(MERCHANT_CONFIG.ponty.items) ?
        MERCHANT_CONFIG.ponty.items : [];
    if (!configuredItems.length) {
        merchantActivity("market", "Ponty buying is enabled, but no items are selected. Open PONTY ITEMS to choose a buy list.", "warning");
        run.outcome = "skipped";
        run.reason = "Ponty buying is enabled but no items are selected";
        return;
    }
    if (typeof get_secondhands !== "function" || typeof buy_secondhand !== "function") {
        warnUnsupportedMerchantApi("secondhand_api", "Ponty buying skipped: verified secondhand APIs are unavailable.");
        run.outcome = "skipped";
        run.reason = "the secondhand APIs (get_secondhands / buy_secondhand) are unavailable";
        return;
    }

    var pontyNpc = find_npc("secondhands");
    if (!pontyNpc) {
        run.outcome = "skipped";
        run.reason = "Ponty is not on this map";
        return;
    }
    var scan = null;
    if (typeof alNpcInRange === "function" && alNpcInRange(pontyNpc, "secondhands")) {
        merchantCheckpoint();
        scan = overlapQuote ? await merchantPontySweepStock() : await merchantPontyReadStock();
        if (scan && scan.wanted.length) scan = null;
    } else if (overlapQuote) {
        await merchantDonationRefreshRate();
    }
    if (!scan) {
        await merchantGoNpc(pontyNpc, "secondhands");
        scan = await merchantPontyReadStock();
    }
    if (!scan) {
        warnUnsupportedMerchantApi("secondhand_stock", "Ponty buying skipped: the secondhand stock reply had no listing array.");
        run.outcome = "skipped";
        run.reason = "the secondhand stock reply had no listing array";
        return;
    }

    var withdrawn = 0;
    if (scan.wanted.length) {
        var needed = scan.wanted.reduce(function (total, entry) { return total + entry.price; }, 0);
        if (needed > character.gold) {
            withdrawn = await merchantPontyWithdrawGold(needed - character.gold, run);
            if (withdrawn > 0) {
                await merchantGoNpc(pontyNpc, "secondhands");
                scan = await merchantPontyReadStock() || scan;
            }
        }
    }
    run.listings = scan.total;
    run.wanted = scan.wanted.map(function (entry) { return merchantPontyRunItem(entry.listing, entry.price); });
    run.skipped = scan.skipped.map(function (entry) { return merchantPontyRunItem(entry.listing, entry.price, entry.reason); });

    var bought = 0, spent = 0, tooExpensive = 0, inventoryFull = false;
    for (var i = 0; i < scan.wanted.length; i++) {
        var listing = scan.wanted[i].listing;
        var price = scan.wanted[i].price;
        if (price > 0 && price > character.gold) {
            tooExpensive++;
            run.unaffordable.push(merchantPontyRunItem(listing, price));
            continue;
        }
        if (freeSlots() < 1) { inventoryFull = true; break; }

        var level = itemLevel(listing);
        var beforeTotal = merchantInventoryTotal(listing.name, level);
        var goldBefore = character.gold;
        try {
            merchantCheckpoint();
            await buySecondhandListing(listing);
            await sleep(500);
            if (merchantInventoryTotal(listing.name, level) <= beforeTotal) throw new Error("Ponty purchase was not confirmed in inventory");
            bought++;
            var paid = Math.max(0, goldBefore - character.gold) || price;
            spent += paid;
            if (!merchantPontyLimit(merchantPontyKey(listing)).always) merchantPontySpentAdd(paid);
            run.bought.push(merchantPontyRunItem(listing, paid));
            merchantActivity("market", "Bought " + (listing.q > 1 ? listing.q + "x " : "") + (listing.p ? listing.p + " " : "") + listing.name +
                (level ? " +" + level : "") + " from Ponty for " + paid.toLocaleString() + " gold.", "success");
        } catch (e) {
            if (e && e.merchantInterrupted) throw e;
            logError("Ponty buy", e);
            run.failed.push(merchantPontyRunItem(listing, price, errMsg(e)));
            if (/cost|gold|distance|space|full/i.test(String(errMsg(e)))) break;
        }
    }
    run.inventoryFull = inventoryFull;

    if (bought || withdrawn || now() - (mrt.lastPontyScanLogAt || 0) > 10 * 60 * 1000) {
        mrt.lastPontyScanLogAt = now();
        var label = merchantPontyServerLabel();
        merchantActivity("market", "Ponty scan" + (label ? " on " + label : "") + ": " + scan.total + " listing(s), " + scan.wanted.length +
            " to buy, " + (scan.skipped.length ? scan.skipped.length + " left because of limits, " : "") + bought + " bought" + (spent ? " for " + spent.toLocaleString() + " gold" : "") +
            (tooExpensive ? ", " + tooExpensive + " not affordable right now" : "") + (inventoryFull ? ", inventory full" : "") + ".",
            bought ? "success" : (scan.wanted.length ? "warning" : "info"));
    }
    return bought;
}

var LOST_FOUND_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantLostFound", "visits");
var LOST_FOUND_DONATION = 1000000;
var LOST_FOUND_SETTLE_MS = 20000;
var LOST_FOUND_HOLD_MS = 100000;
var lostFoundState = { live: {}, startedAt: 0, retryAt: 0, donated: false };

function lostFoundVisits() {
    var saved = alStorageRead(LOST_FOUND_KEY, null);
    return saved && typeof saved === "object" && saved.servers ? saved.servers : {};
}

function lostFoundSave(change) {
    var servers = lostFoundVisits(), label = merchantPontyServerLabel();
    servers[label] = Object.assign({}, servers[label], change);
    alStorageWrite(LOST_FOUND_KEY, { version: 1, servers: servers });
}

/** Notes when a boss dies on this server. What nobody had room for lies in the Lost and Found soon afterwards. */
function lostFoundWatch() {
    var config = MERCHANT_CONFIG.lostFound;
    if (!config || config.enabled !== true || !parent.S) return;
    (config.otherBosses === true ? MERCHANT_SNOW_BOSSES.concat("snowman") : ["grinch"]).forEach(function (boss) {
        var live = !!(parent.S[boss] && parent.S[boss].live);
        if (!live && lostFoundState.live[boss]) lostFoundSave({ died: now(), boss: boss });
        lostFoundState.live[boss] = live;
    });
}

/** True when the Lost and Found here has not been looked through since the last kill, and the Trio's next Grinch leaves the time for it. */
function lostFoundDue() {
    var config = MERCHANT_CONFIG.lostFound;
    if (!config || config.enabled !== true || character.rip || mrt.forceCourier || now() < lostFoundState.retryAt || typeof get_lost_and_found !== "function" || typeof buy_lost_and_found !== "function") return false;
    var visit = lostFoundVisits()[merchantPontyServerLabel()], next = get(TRIO_GRINCH_NEXT_KEY);
    if (!visit || !(visit.died > (visit.checked || 0)) || now() - visit.died > 3 * 60 * 60 * 1000 || now() - (visit.checked || 0) < (Number(config.everyHours) || 0) * 3600000) return false;
    return !merchantSnowBoss() && !threatNearby() && !(next && now() - next.seen < 300000 && next.at - now() < 120000);
}

/** True for as long as he may stay behind when the Trio changes the server. */
function lostFoundHolds() {
    return mrt.action === "Lost and Found" && now() - lostFoundState.startedAt < LOST_FOUND_HOLD_MS;
}

/** The game's fixed price there: four times the value of the item, twice what Ponty takes. */
function lostFoundPrice(listing) {
    return Math.ceil(computedItemValue(listing) * 4 * (listing.q || 1));
}

/** Splits the list into what is to be bought, what is on the buy list but not bought, and what else is valuable. Uses Ponty's buy list with its limits. */
function lostFoundPlan(listings) {
    var config = MERCHANT_CONFIG.lostFound, other = [], listed = [];
    listings.forEach(function (listing) {
        var definition = listing && listing.rid && G.items[listing.name];
        if (!definition || (definition.g || 0) * (listing.q || 1) < config.minValue) return;
        var entry = { listing: listing, price: lostFoundPrice(listing) };
        (merchantPontyItemSelected(merchantPontyKey(listing)) || merchantPontyItemSelected(listing.name) ? listed : other).push(entry);
    });
    var plan = merchantPontyPlan(listed);
    plan.wanted = plan.wanted.filter(function (entry) {
        if (entry.price > 0 && !(config.maxPrice > 0 && entry.price > config.maxPrice)) return true;
        plan.skipped.push({ listing: entry.listing, price: entry.price, reason: "over the most for one item" });
        return false;
    });
    return { wanted: plan.wanted, skipped: plan.skipped, other: other };
}

/** Ron shows his list only to somebody who has donated a million gold since logging in on this server. */
async function lostFoundStock(owner) {
    try { return (await merchantOperationAwait(get_lost_and_found(), owner)).items; }
    catch (error) {
        if (error && error.merchantInterrupted || !/donat/i.test(JSON.stringify(error) + errMsg(error)) || lostFoundState.donated) throw error;
    }
    if (character.gold < LOST_FOUND_DONATION) return null;
    lostFoundState.donated = true;
    await merchantAwait("Donation", donate_gold(LOST_FOUND_DONATION), owner);
    merchantActivity("donation", "Donated " + LOST_FOUND_DONATION.toLocaleString() + " gold to see what lies in the Lost and Found.", "info");
    return (await merchantOperationAwait(get_lost_and_found(), owner)).items;
}

/** Ron sells nothing to anybody with Hop Sickness. One Snake Oil from the bank cures it. True when he can buy. */
async function lostFoundCure(owner) {
    if (!character.s || !character.s.hopsickness) return true;
    if (MERCHANT_CONFIG.lostFound.snakeOil !== true) return false;
    var slot = character.items.findIndex(function (item) { return item && item.name === "snakeoil"; });
    if (slot < 0) return false;
    await merchantAwait("Snake Oil", consume(slot), owner);
    for (var until = now() + 3000; character.s.hopsickness && now() < until;) await sleep(150);
    return !character.s.hopsickness;
}

function lostFoundNames(entries) {
    return entries.map(function (entry) {
        var level = itemLevel(entry.listing);
        return (entry.listing.q > 1 ? entry.listing.q + "x " : "") + (entry.listing.p ? entry.listing.p + " " : "") + ((G.items[entry.listing.name] || {}).name || entry.listing.name) + (level ? " +" + level : "") +
            " (" + entry.price.toLocaleString() + " gold" + (entry.reason ? ", " + entry.reason : "") + ")";
    }).join(", ");
}

/** Looks through the Lost and Found after a boss and buys what is on the buy list. Gold and a Snake Oil are fetched only when there is something to buy. */
async function runLostFound() {
    var owner = merchantOperationOwner(), label = merchantPontyServerLabel(), visit = lostFoundVisits()[label] || {}, dest = find_npc("lostandfound"), bought = [];
    lostFoundState.startedAt = now();
    lostFoundState.retryAt = now() + 600000;
    if (!dest) return;
    async function wait(job) { var result = await merchantOperationAwait(job, owner); merchantOperationCheckpoint(owner); return result; }
    setMerchantStep("Going to the Lost and Found");
    if (character.gold < LOST_FOUND_DONATION && !lostFoundState.donated) await wait(merchantPontyWithdrawGold(LOST_FOUND_DONATION - character.gold, {}));
    await wait(merchantGoNpc(dest, "lostandfound"));
    while (now() < visit.died + LOST_FOUND_SETTLE_MS) { merchantOperationCheckpoint(owner); await sleep(250); }
    setMerchantStep("Looking through the Lost and Found");
    var listings = await lostFoundStock(owner);
    if (!Array.isArray(listings)) return merchantActivity("market", "Lost and Found on " + label + " not looked through: no gold for the donation.", "warning");
    lostFoundSave({ checked: now() });
    var plan = lostFoundPlan(listings);
    if (plan.wanted.length) {
        var needed = plan.wanted.reduce(function (sum, entry) { return sum + entry.price; }, 0), sick = !!(character.s && character.s.hopsickness), away = false;
        if (sick && MERCHANT_CONFIG.lostFound.snakeOil === true && merchantTotalItemQuantity("snakeoil") < 1 && holidayExchangeStock("snakeoil") > 0) { await wait(merchantFetchBankItems({ snakeoil: 1 }, "banking")); away = true; }
        if (needed > character.gold) { await wait(merchantPontyWithdrawGold(needed - character.gold, {})); away = true; }
        if (away) {
            await wait(merchantGoNpc(dest, "lostandfound"));
            plan = lostFoundPlan(await lostFoundStock(owner) || []);
        }
        if (await lostFoundCure(owner)) {
            for (var entry of plan.wanted) {
                merchantOperationCheckpoint(owner);
                if (entry.price > character.gold || freeSlots() < 1) { plan.skipped.push(Object.assign({ reason: freeSlots() < 1 ? "no room" : "not enough gold" }, entry)); continue; }
                try {
                    await merchantAwait("Lost and Found purchase", buy_lost_and_found(entry.listing), owner);
                    bought.push(entry);
                    if (!merchantPontyLimit(merchantPontyKey(entry.listing)).always) merchantPontySpentAdd(entry.price);
                } catch (error) {
                    if (error && error.merchantInterrupted) throw error;
                    plan.skipped.push(Object.assign({ reason: errMsg(error) }, entry));
                }
            }
        } else plan.skipped = plan.wanted.map(function (entry) { return Object.assign({ reason: "Hop Sickness, no Snake Oil" }, entry); }).concat(plan.skipped);
    }
    merchantActivity("market", "Lost and Found on " + label + ": " + listings.length + " item" + (listings.length === 1 ? "" : "s") + ". " + (bought.length ? "Bought " + lostFoundNames(bought) + "." : "Nothing bought.") +
        (plan.skipped.length ? " Left: " + lostFoundNames(plan.skipped) + "." : "") + (plan.other.length ? " Also there, not on the buy list: " + lostFoundNames(plan.other.slice(0, 6)) + "." : ""), bought.length ? "success" : plan.skipped.length ? "warning" : "info");
}

function marketParcelExchangeCandidate() {
    var config = MERCHANT_CONFIG.marketParcel;
    if (!config || config.enabled === false) return null;
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!item || item.name !== "marketparcel" || item.l || item.b) continue;
        return { index: i, item: item };
    }
    return null;
}

function marketParcelServiceNeeded() {
    var config = MERCHANT_CONFIG.marketParcel;
    if (!config || config.enabled === false ||
        freeSlots() < Math.max(1, Number(config.minimumFreeSlots) || 1)) return false;
    return !!marketParcelExchangeCandidate() &&
        now() - mrt.lastMarketParcelActionAt >= (Number(config.checkEveryMs) || 60000);
}

async function runMarketParcelServices() {
    var config = MERCHANT_CONFIG.marketParcel || {};
    var minimumFreeSlots = Math.max(1, Number(config.minimumFreeSlots) || 1);
    var maxPerRun = Math.max(1, Number(config.maxPerRun) || 50);
    var exchanged = 0;
    mrt.lastMarketParcelActionAt = now();
    if (typeof exchange !== "function") {
        merchantActivity("market", "Market Parcel found, but exchange is unavailable.", "warning");
        return false;
    }
    if (freeSlots() < minimumFreeSlots) return false;

    await closeStand();
    await merchantGoNpc(find_npc("exchange"), "exchange");
    merchantCheckpoint();

    while (exchanged < maxPerRun && freeSlots() >= minimumFreeSlots) {
        var candidate = marketParcelExchangeCandidate();
        if (!candidate) break;
        if (character.q && character.q.exchange) break;
        await readyExchangeBoost();
        merchantCheckpoint();
        var before = merchantInventorySnapshot();
        var result = await Promise.resolve(exchange(candidate.index));
        if (result && (result.failed || result.success === false)) throw result;
        await sleep(500);
        if (!merchantInventoryChanged(before)) {
            merchantActivity("market", "Market Parcel exchange at Xyn was not confirmed; stopping the batch.", "warning");
            break;
        }
        exchanged++;
        mrt.lastMarketParcelActionAt = now();
    }

    if (exchanged > 0) {
        merchantActivity("market", "Exchanged " + exchanged + " Market Parcel" + (exchanged === 1 ? "" : "s") + " at Xyn.", "success");
    }
    return exchanged > 0;
}

function holidayExchangeStock(itemName) {
    var stock = merchantTotalItemQuantity(itemName);
    var saved = character.bank || (typeof alStorageRead === "function" ? alStorageRead(MERCHANT_BANK_SNAPSHOT_KEY, null) : null);
    Object.keys(saved || {}).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(saved[pack])) return;
        saved[pack].forEach(function (item) { if (item && item.name === itemName && !item.l && !item.b && !item.p && (itemName !== "lostearring" || !item.level)) stock += item.q || 1; });
    });
    return stock;
}

var OPEN_ITEM_NPCS = { seashell: "fisherman", leather: "leathermerchant", gemfragment: "gemmerchant", lostearring: "pwincess", witchparcel: "witch",
    cosmo0: "appearance", cosmo1: "appearance", cosmo2: "appearance", cosmo3: "appearance", cosmo4: "appearance", cosmo5: "appearance" };

/** Everything with a checkbox under Open & Exchange in the Merchant's settings, and the NPC it goes to. */
function openItems() {
    var items = {};
    Object.keys(MERCHANT_CONFIG.openBoxes || {}).forEach(function (name) { items[name] = OPEN_ITEM_NPCS[name] || "exchange"; });
    return items;
}

/** What is turned in where. What has a checkbox goes at any time of the year, even a single one; the rest only during the season and in batches. */
function holidayItems() { return Object.assign({}, MERCHANT_CONFIG.holidayExchange.items, openItems()); }

function exchangeAllowed(name) {
    if (openItems()[name]) return MERCHANT_CONFIG.openBoxes[name] === true;
    var events = typeof server !== "undefined" && server.status || parent && parent.S;
    return MERCHANT_CONFIG.holidayExchange.enabled === true && !!(events && events.holidayseason);
}

function holidayReserve(name) {
    var reserves = MERCHANT_CONFIG.holidayExchange.reserves || {};
    var amount = reserves[name] === undefined ? 0 : reserves[name];
    return Number.isSafeInteger(amount) && amount >= 0 ? amount : Infinity;
}

/** Once at the counter everything carried is turned in first: a courier trip that comes due waits, three minutes at most. A boss does not wait. */
function holidayJobAllowed(job) {
    var config = MERCHANT_CONFIG.holidayExchange;
    return !!(config && exchangeAllowed(job.name) && !character.rip && holidayItems()[job.name] === job.npc && G.items[job.name] && G.items[job.name].e === job.cost &&
        freeSlots() > MERCHANT_CONFIG.bank.minimumFreeSlots && !(character.q && character.q.exchange) &&
        (job.arrivedAt && now() - job.arrivedAt < 180000 || !mrt.forceCourier && !courierTripNeeded()) && !threatNearby() && !(typeof merchantSnowFightDue === "function" && merchantSnowFightDue()) &&
        !(typeof bossBagsDue === "function" && bossBagsDue()));
}

function holidayExchangeSlot(job) {
    if (!holidayJobAllowed(job) || merchantTotalItemQuantity(job.name) < job.cost + holidayReserve(job.name)) return -1;
    return character.items.findIndex(function (item) {
        return item && item.name === job.name && !item.l && !item.b && !item.p && (job.name !== "lostearring" || !item.level) && itemQty(item) >= job.cost;
    });
}

/** Turn-ins that make a trip worth it; never fewer than ten, whatever is saved. */
function holidayMinimum() { return Math.max(10, Number(MERCHANT_CONFIG.holidayExchange.minimumExchanges) || 20); }

function nextHolidayExchange() {
    var config = MERCHANT_CONFIG.holidayExchange;
    if (!config) return null;
    var items = holidayItems(), names = Object.keys(items).filter(exchangeAllowed);
    for (var i = 0; i < names.length; i++) {
        var definition = G.items[names[i]];
        if (!definition || !Number.isSafeInteger(definition.e) || definition.e <= 0) continue;
        if (holidayExchangeStock(names[i]) - holidayReserve(names[i]) < definition.e * (openItems()[names[i]] && names[i] !== "seashell" ? 1 : holidayMinimum())) continue;
        var location = find_npc(items[names[i]]);
        if (location) return { name: names[i], cost: definition.e, npc: items[names[i]], location: location };
    }
    return null;
}

function holidayExchangeNeeded() {
    var config = MERCHANT_CONFIG.holidayExchange;
    return !!config && now() - mrt.lastHolidayExchangeAt >= config.checkEveryMs &&
        freeSlots() > MERCHANT_CONFIG.overflow.triggerAtFreeSlots && cachedResult("holidayExchangeWaiting", 3000, function () { return !!nextHolidayExchange(); });
}

/**
 * Mass Exchange halves one exchange (Mass Exchange++ takes 90% off), so it is cast before every
 * single one. False when it cannot be cast in time: the caller stops rather than exchange slowly.
 */
async function readyExchangeBoost(canContinue) {
    if ((character.level || 0) < (G.skills.massexchange.level || 0)) return true;
    var deadline = now() + 30000;
    while (now() < deadline) {
        if (canContinue && !canContinue()) return false;
        if (character.s && (character.s.massexchangepp || character.s.massexchange)) return true;
        merchantCheckpoint();
        if (await useExchangeBoost()) {
            var shown = now() + 1000;
            while (!(character.s && (character.s.massexchangepp || character.s.massexchange)) && now() < shown) {
                merchantCheckpoint();
                if (canContinue && !canContinue()) return false;
                await sleep(25);
            }
            return !!(character.s && (character.s.massexchangepp || character.s.massexchange));
        }
        setMerchantStep("Waiting for MP to cast Mass Exchange");
        await sleep(100);
    }
    return false;
}

/** Any NPC that sells goods also buys, from up to 400 away: at Faith that is the inn's bartender. */
function merchantShopInReach() {
    var map = G.maps && G.maps[character.map];
    return (map && map.npcs || []).some(function (npc) {
        var spot = npc.position;
        return spot && G.npcs[npc.id] && G.npcs[npc.id].items &&
            Math.hypot(spot[0] - character.x, spot[1] - character.y) < 350;
    });
}

/** The other things for the same counter that lie in the bank, five at most, so that one walk is enough for all of them. */
function holidayAlsoWanted(job, wanted) {
    var items = holidayItems(), room = Math.min(5, freeSlots() - MERCHANT_CONFIG.bank.minimumFreeSlots - 6);
    Object.keys(items).forEach(function (name) {
        var cost = (G.items[name] || {}).e, stock = holidayExchangeStock(name), amount = Math.min(stock, holidayReserve(name) + 300 * cost);
        if (room < 1 || wanted[name] || items[name] !== job.npc || !(cost > 0) || !exchangeAllowed(name) || stock - holidayReserve(name) < cost || merchantTotalItemQuantity(name) >= amount) return;
        wanted[name] = amount;
        room--;
    });
}

/** The next thing in the bag for the same counter, or null. */
function holidayNextCarried(job) {
    var items = holidayItems();
    return Object.keys(items).filter(function (name) { return items[name] === job.npc && name !== job.name; }).map(function (name) {
        return { name: name, cost: (G.items[name] || {}).e, npc: job.npc, location: job.location, arrivedAt: job.arrivedAt };
    }).find(function (next) { return next.cost > 0 && holidayExchangeSlot(next) >= 0; }) || null;
}

async function runHolidayExchange() {
    var config = MERCHANT_CONFIG.holidayExchange;
    mrt.lastHolidayExchangeAt = now();
    var job = nextHolidayExchange();
    if (!job || !holidayJobAllowed(job)) return false;
    var enough = Math.min(holidayExchangeStock(job.name), holidayReserve(job.name) + holidayMinimum() * job.cost);
    if ((holidayExchangeSlot(job) < 0 || merchantTotalItemQuantity(job.name) < enough) && MERCHANT_CONFIG.bank.enabled) {
        var wanted = {};
        wanted[job.name] = holidayReserve(job.name) + Math.max(holidayMinimum(), Math.ceil(config.maxRunMs / 2000)) * job.cost;
        holidayAlsoWanted(job, wanted);
        await merchantBankFirst();
        await merchantFetchBankItems(wanted, "banking");
        invalidateInventoryCaches();
    }
    if (holidayExchangeSlot(job) < 0) return false;
    var label = G.items[job.name].name;
    setMerchantStep("Taking " + label + " to the exchange");
    await merchantGoNpc(job.location, job.npc);

    job.arrivedAt = now();
    var done = 0;
    for (var next = job, startedAt = job.arrivedAt; next; next = holidayNextCarried(next)) {
        var turned = await exchangeCarried(next, startedAt);
        if (!turned) break;
        done += turned;
    }
    mrt.lastHolidayExchangeAt = now();
    if (done) mrt.lastHolidayExchangeAt -= Math.max(0, config.checkEveryMs - 15000);
    return done > 0;
}

/** At the counter: turns in one kind until nothing is left, the bag is full or the time is over. Returns how many. */
async function exchangeCarried(job, startedAt) {
    var config = MERCHANT_CONFIG.holidayExchange, label = G.items[job.name].name, done = 0, begunAt = now();
    while (now() - startedAt < config.maxRunMs && !(typeof merchantBossOn === "function" && merchantBossOn())) {
        merchantCheckpoint();
        if (freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots + 1 && merchantShopInReach()) {
            await doExplicitSell(true);
            invalidateInventoryCaches();
        }
        if (freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots) break;
        /** The fighters' supplies come first; the rest is exchanged on the next trip. */
        var canContinue = function () { return now() - startedAt < config.maxRunMs && holidayExchangeSlot(job) >= 0; };
        if (!canContinue() || !(await readyExchangeBoost(canContinue))) break;
        merchantCheckpoint();
        if (now() - startedAt >= config.maxRunMs) break;
        var index = holidayExchangeSlot(job);
        if (index === -1) break;
        setMerchantStep("Exchanging " + label + " (" + (done + 1) + ")");
        await merchantAwait("Exchanging " + label, exchange(index));
        invalidateInventoryCaches();
        done++;
    }
    if (done) {
        merchantActivity("production", "Exchanged " + done + " " + label + " turn-in" + (done === 1 ? "" : "s") + " in " +
            Math.round((now() - begunAt) / 1000) + "s using Mass Exchange.", "success");
    }
    return done;
}

var witchDone = null;
var witchTries = 0;
var witchLookAt = 0;

/** The recipes that still fit every clue on the Witch's board, as she publishes them: four a hex digit, slot i being the i-th base-4 digit. */
function witchCandidates(fit) {
    var names = witchIngredients(), list = [];
    for (var n = 0; n < Math.pow(names.length, G.events.witchcipher.slots); n++) {
        if (fit && !(parseInt(fit[n >> 2] || "0", 16) >> (n & 3) & 1)) continue;
        var recipe = [];
        for (var i = 0, k = n; i < G.events.witchcipher.slots; i++, k = Math.floor(k / names.length)) recipe.push(names[k % names.length]);
        list.push(recipe);
    }
    return list;
}

var WITCH_STOCK_AMPLE = 12;

function witchAffords(recipe, stock) {
    return recipe.every(function (name) { return recipe.filter(function (other) { return other === name; }).length <= (stock[name] || 0); });
}

/**
 * Clues first, Parcels last: each mix but the last is the one that leaves the fewest recipes on average, the last the one with the most in place.
 * When an ingredient is short, mixes that cannot be the recipe themselves are weighed too, since they save it for the crack.
 */
function witchPick(recipes, stock, mixesLeft, cracked) {
    var affords = function (recipe) { return witchAffords(recipe, stock); }, affordable = recipes.filter(affords), fits = {};
    var probing = mixesLeft > 1 && !cracked && witchIngredients().some(function (name) { return (stock[name] || 0) < WITCH_STOCK_AMPLE; });
    if (probing || !affordable.length) affordable = witchCandidates(null).filter(affords);
    if (probing) recipes.forEach(function (recipe) { fits[recipe.join()] = true; });
    var best = null, bestScore = -Infinity, every = probing ? 1 : Math.max(1, Math.floor(affordable.length / 150));
    for (var i = 0; i < affordable.length; i += every) {
        var counts = [0, 0, 0, 0, 0, 0, 0, 0], places = 0;
        recipes.forEach(function (recipe) {
            var right = recipe.filter(function (name, slot) { return name === affordable[i][slot]; }).length;
            counts[right]++;
            places += right;
        });
        var left = counts.reduce(function (sum, count) { return sum + count * count; }, 0) / recipes.length;
        var score = probing ? -left + places / recipes.length * 0.3 + (fits[affordable[i].join()] ? 1.2 : 0)
            : mixesLeft > 1 && !cracked ? -left + places / recipes.length : places / recipes.length;
        if (score > bestScore) { bestScore = score; best = affordable[i]; }
    }
    return best;
}

function witchStock(own) {
    var stock = {};
    witchIngredients().forEach(function (name) { stock[name] = own ? merchantTotalItemQuantity(name) : holidayExchangeStock(name); });
    return stock;
}

var WITCH_COLLECT_BEFORE_MS = 120000;
var WITCH_CLUES_ENOUGH = 128;
var WITCH_LAST_CALL_MS = 240000;
var WITCH_LAST_CALL_NEAR_MS = 75000;
var WITCH_STOCK_TRIP = 6;
var WITCH_ROUNDS_KEY = "droid_witch_rounds_v1";
var WITCH_DAY_KEY = "droid_merchant_witch_day_v1";
var witchNotedAt = 0;

/** Remembers when the Witch's rounds of this server are: every server publishes its events a week ahead. */
function witchNoteRounds(force) {
    if (!force && now() - witchNotedAt < 60000) return;
    var schedule = parent.S && parent.S.schedule;
    if (!schedule || !Array.isArray(schedule.events) || !server.region || !server.id) return;
    witchNotedAt = now();
    var saved = get(WITCH_ROUNDS_KEY) || {};
    saved[server.region + server.id] = { region: server.region, id: server.id, seen: now(), at: schedule.events.filter(function (event) {
        return event && event.event === "witchcipher" && Number(event.at) > 0 && (event.status === "scheduled" || event.status === "live");
    }).map(function (event) { return Number(event.at); }) };
    set(WITCH_ROUNDS_KEY, saved);
}

function witchDayOf(at) { return new Date(at).toISOString().slice(0, 10); }

/** Keeps what the server says about today's mixes: they count for the whole account, on the server of the first one. */
function witchNoteDay(round) {
    var day = character.witchcipher;
    if (!round || !day || !Number.isFinite(day.mixes_left) || !day.server && !(day.mixes > 0)) return;
    set(WITCH_DAY_KEY, { day: witchDayOf(round.start), realm: day.server ? String(day.server) : server.region + server.id, left: day.server ? 0 : day.mixes_left });
}

/** True while mixes are left for a round that starts at this time on this server. */
function witchDayOpen(at, realm) {
    var saved = get(WITCH_DAY_KEY);
    return !saved || saved.day !== witchDayOf(at) || saved.left > 0 && saved.realm === realm;
}

/** The rounds on other servers that he may go to, the next one first. PvP servers are left out. */
function witchRoundsElsewhere() {
    var saved = get(WITCH_ROUNDS_KEY) || {}, list = [];
    Object.keys(saved).forEach(function (realm) {
        var place = saved[realm];
        if (!place || !Array.isArray(place.at) || realm === server.region + server.id || /PVP/i.test(place.id)) return;
        place.at.forEach(function (at) { if (witchDayOpen(at, realm)) list.push({ region: place.region, id: place.id, at: at }); });
    });
    return list.sort(function (a, b) { return a.at - b.at; });
}

/** Another round later on the same day, for when nobody else plays here: without clues of others his mixes are worth half. */
function witchLaterRound(round) {
    return witchRoundsElsewhere().filter(function (other) {
        return other.at > now() && other.at - now() > 600000 && witchDayOf(other.at) === witchDayOf(round.start);
    })[0] || null;
}

/** The Merchant has to be with the Trio for every Grinch: no trip while one is near or due before he is back. */
function witchGrinchNear() {
    if (trioGrinchSoon(35 * 60000)) return true;
    var trip = get(TRIO_GRINCH_KEY), known = trip && trip.known || {};
    return Object.keys(known).some(function (realm) { return known[realm] > now() - 12 * 60000 && known[realm] < now() + 35 * 60000; });
}

/** The round on another server to leave for now, or within the given time. He arrives when gathering there is nearly over. */
function witchTripTarget(ahead) {
    if (!MERCHANT_CONFIG.holidayExchange.enabled || typeof brew !== "function" || witchRound()) return null;
    var rules = G.events.witchcipher;
    return witchRoundsElsewhere().filter(function (round) {
        return now() + (ahead || 0) > round.at + rules.gathering * 1000 - 300000 && now() < round.at + rules.duration * 1000 - 360000;
    })[0] || null;
}

function witchTripDue() {
    witchNoteRounds();
    if (now() < (mrt.witchTripAt || 0) || !witchTripTarget()) return false;
    mrt.witchTripAt = now() + 5000;
    if (merchantPontyServerCycleActive() || !merchantPontyHomeIdleTown() || witchGrinchNear() || mrt.forceCourier || courierTripNeeded() ||
        freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots + 4) return false;
    var stock = witchStock(false);
    return witchIngredients().every(function (name) { return stock[name] >= WITCH_STOCK_TRIP; });
}

/** Takes the ingredients along and sets out for the Witch of another server, by the same way as a sales trip. */
async function runWitchTrip() {
    var target = witchTripTarget(), home = merchantPontyServerCycleHomeServer(), wanted = {};
    if (!target || !home) return;
    mrt.witchTripAt = now() + 600000;
    witchIngredients().forEach(function (name) { wanted[name] = 15; });
    if (MERCHANT_CONFIG.bank.enabled) await merchantFetchBankItems(wanted, "banking");
    invalidateInventoryCaches();
    merchantCheckpoint();
    var place = { region: target.region, id: target.id };
    merchantActivity("production", "Witch's Cipher: going to " + target.region + " " + target.id + " for the round there.", "info");
    merchantPontyServerCycleWrite({ version: MERCHANT_PONTY_SERVER_CYCLE_VERSION, phase: "switching", home: home, target: place, servers: [place], index: 0, startedAt: now(), commandedAt: 0, manual: true, sale: true, witch: true });
}

/** On the other server: waits at the Witch until others have left clues, then brews. With no clues by the end he keeps his mixes if there is a later round today. */
async function witchVisit() {
    for (var until = now() + 20000; !witchRound() && now() < until;) { merchantCheckpoint(); await sleep(500); }
    var round = witchRound(), id = round && round.id;
    if (!round) { merchantActivity("production", "Witch's Cipher: no round is running here.", "warning"); return; }
    await merchantGoNpc(find_npc("witch"), "witch");
    for (;;) {
        merchantCheckpoint();
        witchNoteDay(round);
        var day = character.witchcipher;
        if (day && (day.server || day.mixes_left === 0)) { witchTell(id, "Done for today"); return; }
        if (round.possible <= WITCH_CLUES_ENOUGH || round.end - now() <= WITCH_LAST_CALL_NEAR_MS) break;
        setMerchantStep("Waiting at the Witch for clues of others");
        witchTell(id, "Waits at the Witch on " + server.region + " " + server.id + " for clues of others");
        await sleep(1000);
        round = witchRound();
        if (!round || round.id !== id) return;
    }
    var later = round.possible > WITCH_CLUES_ENOUGH && witchLaterRound(round);
    if (later) {
        witchTell(id, "Nobody left clues here, he tries " + later.region + " " + later.id + " later today");
        return;
    }
    await witchBrew(id);
}
var witchCollected = { id: null, at: 0 };

/** True while the Merchant fetches the ingredients out of the Trio's bags: one trip a round, given up after 150 seconds so that he still gets to brew. */
function witchCollects(round) {
    if (witchCollected.id === round.id) {
        if (mrt.forceCourier && now() - witchCollected.at > 150000) mrt.forceCourier = false;
        return !!mrt.forceCourier;
    }
    if (!MERCHANT_CONFIG.courier.enabled || round.end - now() < 240000) return false;
    var names = witchIngredients();
    if (!freshCourierRequests(server.region, server.id).some(function (request) {
        return courierServiceableRequest(request) && !courierRequestBlocked(request) &&
            (request.courier.pickupItems || []).some(function (item) { return names.indexOf(item.name) !== -1; });
    })) return false;
    witchCollected = { id: round.id, at: now() };
    mrt.nextCourierAt = 0;
    mrt.courierCapacityBlocked = null;
    mrt.forceCourier = true;
    merchantActivity("courier", "Witch's Cipher: collecting the ingredients the Trio gathered.", "info");
    return true;
}

/**
 * Off to the Witch when the clues of others have narrowed her recipe, at the latest four minutes before the end. Whoever cracks it gets 50 Parcels:
 * with two clues on her board his five mixes nearly always do, without any about one time in three.
 */
function merchantWitchDue() {
    witchNoteRounds();
    var round = witchRound();
    if (!round || witchDone === round.id || now() < witchLookAt) return false;
    witchNoteDay(round);
    witchLookAt = now() + 5000;
    var day = character.witchcipher, why = typeof brew !== "function" ? "the game client cannot brew"
        : !MERCHANT_CONFIG.holidayExchange.enabled ? "the holiday exchange is switched off in his settings"
        : day && day.server ? "today's mixes were started on " + day.server
        : day && day.mixes_left === 0 ? "no mixes left today"
        : round.end - now() < 60000 ? "the round is nearly over"
        : now() < round.gather_end - WITCH_COLLECT_BEFORE_MS && !(round.possible <= 64) ? "gathering is still going on"
        : witchCollects(round) ? "he first collects what the Trio gathered"
        : now() < round.gather_end - 60000 && !(round.possible <= 64) ? "gathering is still going on"
        : round.possible > WITCH_CLUES_ENOUGH && round.end - now() > WITCH_LAST_CALL_MS ? "others may still leave clues on her board"
        : round.possible > WITCH_CLUES_ENOUGH && !(day && day.mixes > 0) && witchLaterRound(round) ? "nobody left clues, he tries " + witchLaterRound(round).region + " " + witchLaterRound(round).id + " later today"
        : freeSlots() <= MERCHANT_CONFIG.bank.minimumFreeSlots + 4 ? "his bag is too full"
        : mrt.forceCourier || courierTripNeeded() ? "the Trio needs supplies first" : "";
    if (!why) {
        var stock = witchStock(false);
        if (!witchCandidates(round.fit).some(function (recipe) { return witchAffords(recipe, stock); })) why = "the ingredients in stock fit no recipe that is still possible";
    }
    if (why) witchTell(round.id, "Waits: " + why);
    return !why;
}

var WITCH_BREW_KEY = "droid_merchant_witch_v1";

/** Notes for the Witch's Cipher window what the Merchant does in this round, and keeps the rounds before. */
function witchTell(id, step, change) {
    var saved = get(WITCH_BREW_KEY) || {}, brewed = saved.id === id ? saved : { id: id, mixes: [], parcels: 0, cracked: false,
        past: (saved.id && saved.mixes.length ? [{ at: saved.at, mixes: saved.mixes.length, parcels: saved.parcels, cracked: saved.cracked }] : []).concat(saved.past || []).slice(0, 10) };
    if (change) change(brewed);
    else if (brewed.step === step) return;
    brewed.step = step;
    brewed.at = now();
    set(WITCH_BREW_KEY, brewed);
}

async function runMerchantWitch() {
    var round = witchRound(), id = round && round.id, wanted = {};
    if (!round) return;
    witchTell(id, "Fetching the ingredients");
    if (++witchTries >= 3) { witchDone = id; witchTries = 0; }
    witchIngredients().forEach(function (name) { wanted[name] = 15; });
    if (MERCHANT_CONFIG.bank.enabled) await merchantFetchBankItems(wanted, "banking");
    invalidateInventoryCaches();
    merchantCheckpoint();
    setMerchantStep("Going to the Witch");
    witchTell(id, "On the way to the Witch");
    await merchantGoNpc(find_npc("witch"), "witch");
    await witchBrew(id);
}

/** Uses up today's mixes, standing at the Witch. */
async function witchBrew(id) {
    var round, parcels = 0, mixes = 0, cracked = false;
    for (;;) {
        merchantCheckpoint();
        round = witchRound();
        var left = character.witchcipher ? character.witchcipher.mixes_left : G.events.witchcipher.mixes - mixes;
        if (!round || round.id !== id || !(left > 0)) break;
        invalidateInventoryCaches();
        var mix = witchPick(witchCandidates(round.fit), witchStock(true), left, cracked);
        if (!mix) break;
        setMerchantStep("Brewing for the Witch (" + left + " mixes left)");
        var board = round.mixes + ":" + round.cracks, result = await merchantAwait("Brewing", brew(mix));
        mixes++;
        parcels += result && result.parcels || 0;
        cracked = cracked || !!(result && result.cracked);
        witchTell(id, "Brewing, " + Math.max(0, left - 1) + " mixes left", function (brewed) {
            brewed.mixes.push({ mix: mix, right: result && Number.isFinite(result.right) ? result.right : null, parcels: result && result.parcels || 0 });
            brewed.parcels += result && result.parcels || 0;
            brewed.cracked = brewed.cracked || cracked;
        });
        for (var until = now() + 2000; now() < until;) {
            var shown = witchRound();
            if (!shown || shown.mixes + ":" + shown.cracks !== board) break;
            await sleep(50);
        }
        witchNoteDay(round);
    }
    witchDone = id;
    witchTries = 0;
    witchTell(id, "Done for today");
    merchantActivity("production", "Witch's Cipher: " + mixes + " mixes, " + parcels + " Witch's Parcels" + (cracked ? ", recipe cracked" : "") + ".", "success");
}

function rareGiftExchangeCandidate() {
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (item && item.name === "gift0" && !item.l && !item.b) return { index: i, item: item };
    }
    return null;
}

function rareGiftServiceNeeded() {
    return freeSlots() >= 1 && !!rareGiftExchangeCandidate() &&
        now() - mrt.lastRareGiftActionAt >= 5000;
}

async function runRareGiftServices() {
    var exchanged = 0;
    var maxPerRun = 50;
    mrt.lastRareGiftActionAt = now();
    if (typeof exchange !== "function") {
        merchantActivity("market", "Rare Gift found, but exchange is unavailable.", "warning");
        return false;
    }
    if (freeSlots() < 1) return false;

    await closeStand();
    await merchantGoNpc(find_npc("exchange"), "exchange");
    merchantCheckpoint();

    while (exchanged < maxPerRun && freeSlots() >= 1) {
        var candidate = rareGiftExchangeCandidate();
        if (!candidate || (character.q && character.q.exchange)) break;
        await readyExchangeBoost();
        merchantCheckpoint();
        var before = merchantInventorySnapshot();
        var result = await Promise.resolve(exchange(candidate.index));
        if (result && (result.failed || result.success === false)) throw result;
        await sleep(500);
        if (!merchantInventoryChanged(before)) {
            merchantActivity("market", "Rare Gift exchange at Xyn was not confirmed; stopping the batch.", "warning");
            break;
        }
        exchanged++;
        mrt.lastRareGiftActionAt = now();
    }

    if (exchanged > 0) {
        merchantActivity("market", "Exchanged " + exchanged + " Rare Gift" +
            (exchanged === 1 ? "" : "s") + " at Xyn.", "success");
    }
    return exchanged > 0;
}

function seasonalExchangeCandidate() {
    var config = MERCHANT_CONFIG.seasonal;
    if (!config.enabled || !config.merrit || !config.merrit.enabled) return null;
    var names = config.merrit.exchangeItems || [];
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!item || names.indexOf(item.name) === -1 || item.l || item.b) continue;
        var def = merchantItemDefinition(item);
        if (def && def.e) return { index: i, item: item };
    }
    return null;
}

function seasonalServiceNeeded() {
    return !!seasonalExchangeCandidate() &&
        now() - mrt.lastSeasonalCheck >= MERCHANT_CONFIG.seasonal.merrit.checkEveryMs;
}

async function runSeasonalServices() {
    var candidate = seasonalExchangeCandidate();
    mrt.lastSeasonalCheck = now();
    if (!candidate) return false;
    if (typeof exchange !== "function") {
        merchantActivity("market", "Merrit item found, but exchange is unavailable.", "warning");
        return false;
    }
    var dest = find_npc(MERCHANT_CONFIG.seasonal.merrit.npcId || "merrit");
    if (!dest) {
        merchantActivity("market", "Merrit is not available on this server; preserving " + candidate.item.name + ".", "info");
        return false;
    }
    await merchantGoNpc(dest, MERCHANT_CONFIG.seasonal.merrit.npcId || "merrit");
    merchantCheckpoint();
    await readyExchangeBoost();
    merchantCheckpoint();
    var before = merchantInventorySnapshot();
    var result = await Promise.resolve(exchange(candidate.index));
    if (result && (result.failed || result.success === false)) throw result;
    await sleep(500);
    if (!merchantInventoryChanged(before)) {
        merchantActivity("market", "Merrit exchange for " + candidate.item.name + " was not confirmed.", "warning");
        return false;
    }
    merchantActivity("market", "Exchanged " + candidate.item.name + " at Merrit.", "success");
    return true;
}

var MERCHANT_ANNIVERSARY_RECIPES = [
    "sixcake", "candleward", "guestbook", "paradequiver",
    "homecominghelm", "homecomingcoat", "homecomingcape",
    "reunionbow", "keepsakependant", "makeawishjar"
];

var MERCHANT_ANNIVERSARY_OPEN_ITEMS = ["sixcake", "anniversarygift", "candy0", "candy1"];

var MERCHANT_ANNIVERSARY_COMPOUND_ITEMS = ["guestbook", "keepsakependant", "pendant"];

function anniversaryEvent() {
    var liveState = typeof S !== "undefined" && S && S.anniversary;
    if (liveState) return liveState;
    return typeof server !== "undefined" && server && server.status && server.status.anniversary;
}

function anniversaryRealm() {
    return server.region + " " + server.id;
}

function eventInventoryCounts() {
    var counts = {};
    [
        "ornament", "candycane", "mistletoe", "gift0",
        "slice_strawberry", "slice_citrus", "slice_honey", "slice_mint",
        "slice_blueberry", "slice_nightberry", "sixcake", "anniversarygift",
        "guestbook", "keepsakependant", "pendant",
        "candy0", "candy1", "witchparcel", "verdantspore", "frostscale", "embercoal", "gloomfeather",
        "brownenvelope", "5bucks",
        "candypop",
        "goldenegg", "eastereggs",
        "marketparcel"
    ].forEach(function (name) { counts[name] = quantity(name); });
    return counts;
}

function anniversaryCounts() {
    return eventInventoryCounts();
}

function anniversaryRecipeName() {
    var recipe = MERCHANT_CONFIG.anniversary.craftRecipe;
    return MERCHANT_ANNIVERSARY_RECIPES.indexOf(recipe) !== -1 ? recipe : "sixcake";
}

function anniversaryOpenName() {
    var name = MERCHANT_CONFIG.anniversary.openItem;
    if (MERCHANT_ANNIVERSARY_OPEN_ITEMS.indexOf(name) === -1) name = "sixcake";
    if (quantity(name) > 0) return name;
    for (var i = 0; i < MERCHANT_ANNIVERSARY_OPEN_ITEMS.length; i++) {
        if (quantity(MERCHANT_ANNIVERSARY_OPEN_ITEMS[i]) > 0) return MERCHANT_ANNIVERSARY_OPEN_ITEMS[i];
    }
    return name;
}

function anniversaryCraftCost(recipe) {

    if (recipe === "sixcake") return 100000;
    if (recipe === "makeawishjar") return 250000;
    var definition = G.craft && G.craft[recipe];
    return Number(definition && (definition.gold || definition.cost || definition.g)) || 0;
}

function anniversaryStatusText(value) {
    if (value === null || value === undefined) return "—";
    if (typeof value === "string") return value;
    if (value.reason) return value.reason;
    if (value.rewarded === false) return "not rewarded";
    if (value.success === false) return "failed";
    return value.status || "complete";
}

function anniversaryLogResult(label, result) {
    mrt.anniversaryStatus = result || { status: "complete" };
    var text = anniversaryStatusText(result);
    merchantActivity("production", "Anniversary " + label + ": " + text + ".", text === "complete" ? "success" : "info");
    return result;
}

function anniversaryCheckLive(requireLive) {
    var event = anniversaryEvent();
    if (!event || !event.active) throw new Error("The 10th anniversary event is not active");
    if (requireLive && event.live === false) throw new Error("Anniversary live actions are currently closed");
    return event;
}

function anniversaryFindMatchingTriple(name) {
    var groups = {};
    for (var i = 0; i < character.items.length; i++) {
        var item = character.items[i];
        if (!item || item.name !== name || item.l || item.b || item.level) continue;
        var key = craftPropertyKey(item);
        (groups[key] || (groups[key] = [])).push(i);
    }
    var keys = Object.keys(groups);
    for (var k = 0; k < keys.length; k++) {
        if (groups[keys[k]].length >= 3) return groups[keys[k]].slice(0, 3);
    }
    return null;
}

async function visitAnniversaryFeaturedPlayer() {
    var round = anniversaryCheckLive(true);
    var ticket = character.s && character.s.anniversary_visit;
    var status = character.anniversary;
    if (status && status.realm === anniversaryRealm() && round && status.round === round.round && status.reason !== "ready") {
        return anniversaryLogResult("visit", status);
    }
    if (character.s && (character.s.hopsickness || character.s.realmfatigue) ||
        !ticket || ticket.ms <= 0 || ticket.round !== round.round ||
        ticket.realm !== anniversaryRealm() || Date.now() >= ticket.expires ||
        Date.now() >= round.expires) {
        return anniversaryLogResult("visit", status || { reason: "no_visit" });
    }
    if (round.available === false) return anniversaryLogResult("visit", {
        reason: "target_unavailable", target: round.target
    });

    await closeStand();
    await smart_move({ map: round.map, x: round.x, y: round.y });
    merchantCheckpoint();
    var current = anniversaryEvent();
    ticket = character.s && character.s.anniversary_visit;
    if (!current || !current.active || !current.live || current.available === false ||
        current.round !== round.round || current.id !== round.id || !ticket || ticket.ms <= 0 ||
        Date.now() >= ticket.expires || Date.now() >= current.expires) return;

    var player = get_player(current.target);
    if (!player || distance(character, player) > 80) return anniversaryLogResult("visit", {
        reason: "distance", target: current.target
    });
    if (!G.skills || !G.skills.ikissyou || typeof use_skill !== "function") {
        return anniversaryLogResult("visit", {
            reason: "unsupported_skill",
            skill: "ikissyou",
            target: current.target
        });
    }
    var result = await use_skill("ikissyou", player);
    mrt.lastAnniversaryVisitAt = now();
    return anniversaryLogResult("visit", result);
}

async function craftAnniversaryRecipe(recipe) {
    recipe = recipe || anniversaryRecipeName();
    if (MERCHANT_ANNIVERSARY_RECIPES.indexOf(recipe) === -1) throw new Error("Unsupported anniversary recipe: " + recipe);
    anniversaryCheckLive(false);
    if (typeof auto_craft !== "function") throw new Error("auto_craft is unavailable in this client");
    if (freeSlots() < MERCHANT_CONFIG.anniversary.minimumFreeSlots) throw new Error("Not enough free inventory slots for an anniversary craft");
    var fee = anniversaryCraftCost(recipe);
    if (character.gold < fee + MERCHANT_CONFIG.anniversary.reserveGold) {
        throw new Error("Keeping the configured gold reserve would block this craft");
    }
    var baker = find_npc("anniversary_baker");
    if (!baker) {
        merchantActivity("production", "Anniversary baker is unavailable on this client; skipping event craft.", "warning");
        return anniversaryLogResult("craft " + recipe, { reason: "unsupported_npc" });
    }
    await closeStand();
    await merchantGoNpc(baker, "anniversary_baker");
    merchantCheckpoint();
    var result = await Promise.resolve(auto_craft(recipe));
    mrt.lastAnniversaryActionAt = now();
    return anniversaryLogResult("craft " + recipe, result);
}

async function openAnniversaryReward(name) {
    name = name || anniversaryOpenName();
    if (MERCHANT_ANNIVERSARY_OPEN_ITEMS.indexOf(name) === -1) throw new Error("Unsupported anniversary reward: " + name);
    if (name !== "candy0" && name !== "candy1") anniversaryCheckLive(false);
    if (freeSlots() < MERCHANT_CONFIG.anniversary.minimumFreeSlots) throw new Error("Leave at least " + MERCHANT_CONFIG.anniversary.minimumFreeSlots + " free slots before opening rewards");
    await closeStand();
    await merchantGoNpc(find_npc("exchange"), "exchange");
    merchantCheckpoint();
    var slot = locate_item(name);
    if (slot === -1) throw new Error("No " + name + " in inventory");
    if (!character.items[slot] || character.items[slot].l || (character.q && character.q.exchange)) {
        throw new Error(name + " is locked or an exchange is already active");
    }
    await readyExchangeBoost();
    merchantCheckpoint();
    var before = merchantInventorySnapshot();
    var result = await Promise.resolve(exchange(slot));
    await sleep(500);
    if (!merchantInventoryChanged(before)) throw new Error("Exchange was not confirmed in inventory");
    mrt.lastAnniversaryActionAt = now();
    return anniversaryLogResult("open " + name, result || { status: "complete" });
}

async function compoundAnniversaryCopies(previewOnly) {
    anniversaryCheckLive(false);
    var config = MERCHANT_CONFIG.anniversary.compound;
    var itemName = MERCHANT_ANNIVERSARY_COMPOUND_ITEMS.indexOf(config.itemName) !== -1 ? config.itemName : "guestbook";
    var copies = anniversaryFindMatchingTriple(itemName);
    if (!copies) throw new Error("Need three matching +0 " + itemName + " copies");
    var scroll = findItem(config.scrollName || "cscroll2", undefined, true);
    if (scroll === -1) throw new Error("Need an unlocked " + (config.scrollName || "cscroll2"));
    var offering = config.offeringSlot === null || config.offeringSlot === "" ? null : Number(config.offeringSlot);
    if (offering !== null && (!Number.isInteger(offering) || !character.items[offering])) throw new Error("Offering slot is not valid");
    var preview = previewOnly !== undefined ? previewOnly : !!config.previewOnly;
    var result = preview ? await Promise.resolve(compound(copies[0], copies[1], copies[2], scroll, offering, true)) :
        await Promise.resolve(compound(copies[0], copies[1], copies[2], scroll, offering));
    if (!preview) mrt.lastAnniversaryActionAt = now();
    return anniversaryLogResult((preview ? "compound preview " : "compound ") + itemName, result);
}

function anniversaryVisitReady() {
    var event = anniversaryEvent();
    var ticket = character.s && character.s.anniversary_visit;
    return !!(event && event.active && event.live && ticket && ticket.ms > 0 &&
        ticket.round === event.round && ticket.realm === anniversaryRealm() &&
        Date.now() < ticket.expires && Date.now() < event.expires);
}

function anniversaryServiceNeeded() {
    var c = MERCHANT_CONFIG.anniversary;
    if (!c || !c.enabled) return false;
    if (c.autoVisit && anniversaryVisitReady() && now() - mrt.lastAnniversaryVisitAt >= c.visitEveryMs) return true;

    if (c.autoOpen && MERCHANT_ANNIVERSARY_OPEN_ITEMS.some(function (name) { return quantity(name) > 0; }) &&
        freeSlots() >= c.minimumFreeSlots &&
        now() - mrt.lastAnniversaryActionAt >= (c.openDelayMs || 1500)) return true;
    if (now() - mrt.lastAnniversaryActionAt < c.visitEveryMs) return false;
    if (c.autoCraft || (c.autoCompound && !c.compound.previewOnly)) return true;
    return false;
}

async function runAnniversaryServices() {
    var c = MERCHANT_CONFIG.anniversary;
    if (c.autoVisit && anniversaryVisitReady() && now() - mrt.lastAnniversaryVisitAt >= c.visitEveryMs) {
        await visitAnniversaryFeaturedPlayer();
        return;
    }
    if (c.autoCraft) {
        await craftAnniversaryRecipe(c.craftRecipe);
        return;
    }
    if (c.autoOpen && quantity(anniversaryOpenName()) > 0) {
        var opened = 0;
        var maxOpenings = 50;

        while (freeSlots() >= c.minimumFreeSlots && opened < maxOpenings) {
            var openName = anniversaryOpenName();
            if (quantity(openName) <= 0) break;
            var before = quantity(openName);
            if (opened > 0) await sleep(Math.max(0, c.openDelayMs || 1500));
            await openAnniversaryReward(openName);
            opened++;
            if (quantity(openName) >= before) {
                merchantActivity("production", "Reward opening made no inventory progress; stopping the batch.", "warning");
                break;
            }
        }
        return;
    }
    if (c.autoCompound && !c.compound.previewOnly) await compoundAnniversaryCopies(false);
}

var LEO_CRAFT_REQUEST_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "LeoCraft", "request", "droid_leo_craft_request_v1");
var LEO_CRAFT_STATUS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "LeoCraft", "status", "droid_leo_craft_status_v1");
var leoCraftCheckedAt = 0;

function leoCraftRecipe(name) {
    var recipe = G.craft && Object.prototype.hasOwnProperty.call(G.craft, name) ? G.craft[name] : null;
    return recipe && !recipe.quest && Array.isArray(recipe.items) ? recipe : null;
}

function leoCraftKey(name, level) { return name + "+" + (Number(level) || 0); }

function leoCraftUsable(item) { return !!item && !item.l && !item.b && !item.giveaway && item.name !== "placeholder"; }

function leoCraftStackable(name) { return !!(G.items[name] && G.items[name].s); }

var LEO_CRAFT_SHOP_MAX_PRICE = 100000;

/** The town vendor who sells this unupgraded material for a small price: { id, price }, or null. */
function leoCraftVendor(key) {
    if (!/\+0$/.test(key)) return null;
    var name = key.slice(0, -2), price = Number(G.items[name] && G.items[name].g) || 0;
    if (!(price > 0 && price <= LEO_CRAFT_SHOP_MAX_PRICE)) return null;
    var seller = (G.maps && G.maps.main && G.maps.main.npcs || []).find(function (place) {
        var npc = G.npcs && G.npcs[place.id];
        return npc && npc.role === "merchant" && Array.isArray(npc.items) && npc.items.indexOf(name) !== -1;
    });
    return seller ? { id: seller.id, price: price } : null;
}

/** The job to work on, or null. A new request replaces a finished or running one; "stop" ends it. */
function leoCraftJob() {
    var request = get(LEO_CRAFT_REQUEST_KEY);
    if (!request || request.source !== "CaracAL+" || typeof request.id !== "string") return null;
    var job = get(LEO_CRAFT_STATUS_KEY);
    if (job && job.id === request.id) {
        if (request.op === "stop" && !job.finishedAt) leoCraftFinish(job, "Stopped.");
        return job.finishedAt ? null : job;
    }
    if (request.op === "stop") {
        if (job && !job.finishedAt) leoCraftFinish(job, "Stopped.");
        return null;
    }
    if (now() - Number(request.requestedAt) > 10 * 60 * 1000) return null;
    job = { id: request.id, startedAt: now(), finishedAt: 0, step: "Waiting for the Merchant to be free", spent: 0, fetched: {}, tries: 0, retryAt: 0,
        maxGold: Math.max(0, Number(request.maxGold) || 0), returnLeftovers: request.returnLeftovers !== false, items: [] };
    (Array.isArray(request.items) ? request.items : []).slice(0, 120).forEach(function (entry) {
        if (!entry || !leoCraftRecipe(entry.name)) return;
        job.items.push({ name: entry.name, count: Math.max(0, Math.min(9999, Math.floor(Number(entry.count) || 0))), done: 0, note: "" });
    });
    if (!job.items.length) { leoCraftFinish(job, "Nothing in this list can be made by Leo."); return null; }
    set(LEO_CRAFT_STATUS_KEY, job);
    return job;
}

function leoCraftSave(job, step) {
    if (step) { job.step = step; setMerchantStep(step); }
    job.updatedAt = now();
    set(LEO_CRAFT_STATUS_KEY, job);
}

function leoCraftFinish(job, message) {
    job.finishedAt = now();
    job.message = message;
    leoCraftSave(job, "");
    merchantActivity("production", "Leo's workshop: " + message, "info");
}

function leoCraftNeeded() {
    if (now() - leoCraftCheckedAt < 1500) return false;
    leoCraftCheckedAt = now();
    var job = leoCraftJob();
    return !!job && now() >= (job.retryAt || 0);
}

function leoCraftStopped(job) {
    var request = get(LEO_CRAFT_REQUEST_KEY);
    return !request || request.id !== job.id || request.op === "stop";
}

function leoCraftStacks(items) {
    var stock = {};
    items.forEach(function (item) {
        if (!leoCraftUsable(item)) return;
        var key = leoCraftKey(item.name, item.level);
        stock[key] = (stock[key] || 0) + (item.q || 1);
    });
    return stock;
}

function leoCraftBankItems() {
    var items = [];
    Object.keys(character.bank || {}).forEach(function (pack) {
        if (!/^items\d+$/.test(pack) || !Array.isArray(character.bank[pack]) || typeof bank_packs === "undefined" || !bank_packs[pack] ||
            !merchantBankFloorAllowed(bank_packs[pack][0])) return;
        character.bank[pack].forEach(function (item, index) {
            if (leoCraftUsable(item)) items.push({ name: item.name, level: item.level, q: item.q, p: item.p, pack: pack, index: index, floor: bank_packs[pack][0] });
        });
    });
    return items;
}

/**
 * What this round makes from the bag plus `bank` (pass [] to use the bag alone), in the order of the list and within free slots and gold.
 * With `shop`, cheap materials that are missing are bought from the town vendors, and their price counts as cost.
 * Returns { crafts: [{ entry, count }], need: { key: quantity wanted in the bag }, gold }.
 */
function leoCraftPlan(job, bank, gold, shop) {
    var bag = leoCraftStacks(character.items), stock = leoCraftStacks(bank);
    Object.keys(bag).forEach(function (key) { stock[key] = (stock[key] || 0) + bag[key]; });
    var room = Math.max(0, freeSlots() - 1), need = {}, crafts = [], cost = 0;
    if (job.maxGold) gold = Math.min(gold, job.maxGold - job.spent);
    function slotsFor(extra, results) {
        var slots = results;
        Object.keys(Object.assign({}, need, extra)).forEach(function (key) {
            var name = key.slice(0, key.lastIndexOf("+")), wanted = (need[key] || 0) + (extra[key] || 0), held = bag[key] || 0;
            if (wanted > held) slots += leoCraftStackable(name) ? (held ? 0 : 1) : wanted - held;
        });
        return slots;
    }
    var resultSlots = 0;
    job.items.forEach(function (entry) {
        var left = (entry.count || 9999) - entry.done, recipe = leoCraftRecipe(entry.name);
        entry.note = "";
        if (left <= 0 || !recipe) return;
        var parts = {}, single = false;
        recipe.items.forEach(function (part) {
            parts[leoCraftKey(part[1], part[2])] = (parts[leoCraftKey(part[1], part[2])] || 0) + (part[0] || 1);
            single = single || !leoCraftStackable(part[1]);
        });
        var count = left, short = "", vendors = {}, limited = false;
        Object.keys(parts).forEach(function (key) {
            vendors[key] = shop ? leoCraftVendor(key) : null;
            if (vendors[key]) return;
            limited = true;
            var possible = Math.floor(((stock[key] || 0) - (need[key] || 0)) / parts[key]);
            count = Math.min(count, possible);
            if (possible < 1) short += (short ? ", " : "") + key.replace(/\+0$/, "") + " " + Math.max(0, (stock[key] || 0) - (need[key] || 0)) + "/" + parts[key];
        });
        if (count < 1) { entry.note = "Missing " + short; return; }
        var price = Number(recipe.cost) || 0;
        if (!limited && !entry.count) count = entry.done ? 0 : 1;
        if (!count && !short) return;
        /** Leo's fee for n pieces plus what the vendors get for the missing materials. */
        function costFor(n) {
            return Object.keys(parts).reduce(function (sum, key) {
                if (!vendors[key]) return sum;
                var held = Math.max(0, (stock[key] || 0) - (need[key] || 0));
                return sum + vendors[key].price * Math.max(0, parts[key] * n - held);
            }, price * n);
        }
        while (count > 0 && costFor(count) > gold - cost) count--;
        if (count < 1) { entry.note = job.maxGold && job.maxGold - job.spent - cost < costFor(1) ? "Gold limit reached" : "Not enough gold"; return; }
        /** A piece that uses up a non-stacking item leaves that slot to its result. */
        function extraFor(n) { var extra = {}; Object.keys(parts).forEach(function (key) { extra[key] = parts[key] * n; }); return extra; }
        function resultsFor(n) { return single ? 0 : leoCraftStackable((recipe.output && recipe.output.name) || entry.name) ? 1 : n; }
        while (count > 0 && slotsFor(extraFor(count), resultSlots + resultsFor(count)) > room) count--;
        if (!count) { entry.note = "Not enough free bag slots"; return; }
        var extra = extraFor(count);
        cost += costFor(count);
        Object.keys(extra).forEach(function (key) { need[key] = (need[key] || 0) + extra[key]; });
        resultSlots += resultsFor(count);
        crafts.push({ entry: entry, count: count });
    });
    return { crafts: crafts, need: need, gold: cost };
}

/** Whole stacks come out of the bank; the smallest stack that covers what is missing goes first, else the largest. */
async function leoCraftFetch(job, plan, owner) {
    var missing = function (key) { return (plan.need[key] || 0) - (leoCraftStacks(character.items)[key] || 0); };
    var held = leoCraftStacks(character.items);
    for (var floor of ["bank", "bank_b", "bank_u"]) {
        var keys = Object.keys(plan.need).filter(function (key) {
            return missing(key) > 0 && leoCraftBankItems().some(function (item) { return item.floor === floor && leoCraftKey(item.name, item.level) === key; });
        });
        if (!keys.length) continue;
        if (character.map !== floor) await merchantVisitSupplyFloor(floor, owner);
        for (var key of keys) {
            for (var guard = 0; guard < 60 && missing(key) > 0; guard++) {
                if (leoCraftStopped(job)) return;
                var short = missing(key);
                var stack = leoCraftBankItems().filter(function (item) { return item.floor === floor && leoCraftKey(item.name, item.level) === key; })
                    .sort(function (a, b) {
                        var qa = a.q || 1, qb = b.q || 1;
                        return Number(!!a.p) - Number(!!b.p) || Number(qb >= short) - Number(qa >= short) || (qa >= short ? qa - qb : qb - qa);
                    })[0];
                if (!stack) break;
                var before = short;
                leoCraftSave(job, "Taking " + key.replace(/\+0$/, "") + " out of the bank");
                await merchantAwait("Bank retrieve", bank_retrieve(stack.pack, stack.index), owner);
                for (var until = now() + 2500; missing(key) >= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
                merchantOperationCheckpoint(owner);
                if (missing(key) >= before) throw new Error("The bank did not hand over " + key);
                if (!held[key]) job.fetched[key] = true;
                invalidateInventoryCaches();
            }
        }
    }
    if (plan.gold > character.gold && character.bank) {
        await merchantAwait("Bank withdrawal", bank_withdraw(Math.min(character.bank.gold || 0, Math.ceil(plan.gold - character.gold))), owner);
        await merchantOperationAwait(sleep(500), owner);
    }
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
}

/** Buys what the plan needs and neither the bag nor the bank had. */
async function leoCraftShop(job, plan, owner) {
    var missing = function (key) { return (plan.need[key] || 0) - (leoCraftStacks(character.items)[key] || 0); };
    for (var key of Object.keys(plan.need)) {
        var vendor = missing(key) > 0 ? leoCraftVendor(key) : null, name = key.replace(/\+0$/, "");
        if (!vendor) continue;
        leoCraftSave(job, "Buying " + name + " in town");
        await merchantGoNpc(find_npc(vendor.id), vendor.id);
        for (var guard = 0; guard < 60 && missing(key) > 0; guard++) {
            merchantOperationCheckpoint(owner);
            if (leoCraftStopped(job)) return;
            var before = missing(key), quantity = leoCraftStackable(name) ? before : 1;
            if (character.gold < vendor.price * quantity) return;
            var result = await merchantAwait("Buy material", buy(name, quantity), owner);
            if (result && (result.failed || result.success === false)) throw result;
            for (var until = now() + 2500; missing(key) >= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
            if (missing(key) >= before) throw new Error("The vendor did not hand over " + name);
            job.spent += vendor.price * (before - missing(key));
            leoCraftSave(job);
            invalidateInventoryCaches();
        }
    }
}

/** Bag slots for one craft: enough in one stack, plain pieces before shiny ones. Null when something is missing. */
function leoCraftSlots(recipe) {
    var used = {}, slots = [];
    for (var part of recipe.items) {
        var found = character.items.map(function (item, index) { return { item: item, index: index }; }).filter(function (entry) {
            return leoCraftUsable(entry.item) && !used[entry.index] && entry.item.name === part[1] &&
                (entry.item.level || 0) === (part[2] || 0) && (entry.item.q || 1) >= (part[0] || 1);
        }).sort(function (a, b) { return Number(!!a.item.p) - Number(!!b.item.p); })[0];
        if (!found) return null;
        used[found.index] = true;
        slots.push(found.index);
    }
    return slots;
}

async function leoCraftRound(job, plan, owner) {
    var made = 0;
    leoCraftSave(job, "Going to Leo");
    await merchantGoNpc(find_npc("craftsman"), "craftsman");
    for (var batch of plan.crafts) {
        var recipe = leoCraftRecipe(batch.entry.name), price = Number(recipe.cost) || 0;
        for (var n = 0; n < batch.count; n++) {
            merchantOperationCheckpoint(owner);
            if (leoCraftStopped(job)) return made;
            var slots = leoCraftSlots(recipe);
            if (!slots) { batch.entry.note = "Materials are split over several stacks"; break; }
            if (character.gold < price) { batch.entry.note = "Not enough gold"; break; }
            leoCraftSave(job, "Crafting " + batch.entry.name + " " + (batch.entry.done + 1) + (batch.entry.count ? "/" + batch.entry.count : ""));
            await merchantAwait("Craft", craft.apply(null, slots), owner);
            made++;
            batch.entry.done++;
            job.spent += price;
            leoCraftSave(job);
            invalidateInventoryCaches();
            await merchantOperationAwait(sleep(200), owner);
        }
    }
    return made;
}

async function leoCraftReturnLeftovers(job, owner) {
    var isLeftover = function (item) {
        return leoCraftUsable(item) && job.fetched[leoCraftKey(item.name, item.level)] &&
            !job.items.some(function (entry) { return entry.done && entry.name === item.name; });
    };
    if (!job.returnLeftovers || !character.items.some(isLeftover)) return;
    leoCraftSave(job, "Putting leftover materials back in the bank");
    await merchantRefreshBank("production", owner);
    for (var i = character.items.length - 1; i >= 0; i--) {
        if (!isLeftover(character.items[i])) continue;
        try { await merchantAwait("Bank store", bank_store(i), owner); }
        catch (error) {
            if (error && error.merchantInterrupted) throw error;
            logError("Leo's workshop leftovers", error, "production");
            break;
        }
    }
    job.fetched = {};
    invalidateInventoryCaches();
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
}

/** Asks for the materials that only storage characters hold, if that makes at least one more piece possible. Returns who brings them, or "". */
function leoCraftAsk(job, bank) {
    var stock = leoCraftStacks(character.items.concat(bank)), helper = "";
    job.items.forEach(function (entry) {
        var left = (entry.count || 9999) - entry.done, recipe = leoCraftRecipe(entry.name), parts = {}, asked = [];
        if (left <= 0 || !recipe) return;
        recipe.items.forEach(function (part) { var key = leoCraftKey(part[1], part[2]); parts[key] = (parts[key] || 0) + (part[0] || 1); });
        var possible = Object.keys(parts).every(function (key) {
            var held = stock[key] || 0, at = key.lastIndexOf("+"), name = key.slice(0, at), level = Number(key.slice(at + 1));
            if (held >= parts[key] || leoCraftVendor(key)) return true;
            asked.push({ name: name, level: level, q: parts[key] * left - held });
            return held + storageHolders(name, level).reduce(function (sum, holder) { return sum + holder.q; }, 0) >= parts[key];
        });
        if (possible) asked.forEach(function (want) { helper = storageNeed(want.name, want.level, want.q) || helper; });
    });
    return helper;
}

async function runLeoCraft() {
    var job = leoCraftJob(), owner = merchantOperationOwner();
    if (!job) return;
    try {
        for (var round = 0; round < 500; round++) {
            merchantOperationCheckpoint(owner);
            if (leoCraftStopped(job)) break;
            var plan = leoCraftPlan(job, [], character.gold);
            var wanted = job.items.some(function (entry) { return !entry.count || entry.done < entry.count; });
            if (!wanted) break;
            var complete = job.items.every(function (entry) {
                var batch = plan.crafts.find(function (craft) { return craft.entry === entry; });
                return entry.count && entry.done + (batch ? batch.count : 0) >= entry.count;
            });
            if (!complete && MERCHANT_CONFIG.bank.enabled) {
                leoCraftSave(job, "Going to the bank for materials");
                await merchantRefreshBank("production", owner);
                plan = leoCraftPlan(job, leoCraftBankItems(), character.gold + (Number(character.bank.gold) || 0), true);
                if (plan.crafts.length) await leoCraftFetch(job, plan, owner);
            } else if (!complete) plan = leoCraftPlan(job, [], character.gold, true);
            if (plan.crafts.length) await leoCraftShop(job, plan, owner);
            var helper = !plan.crafts.length && character.bank && (job.waits || 0) < 120 ? leoCraftAsk(job, leoCraftBankItems()) : "";
            if (helper) {
                job.waits = (job.waits || 0) + 1;
                job.retryAt = now() + 30000;
                leoCraftSave(job, "Waiting for materials from " + helper);
                return;
            }
            if (!plan.crafts.length || !(await leoCraftRound(job, plan, owner))) break;
            job.tries = 0;
        }
        await leoCraftReturnLeftovers(job, owner);
        if (leoCraftStopped(job)) { leoCraftJob(); return; }
        var made = job.items.filter(function (entry) { return entry.done; }).map(function (entry) { return entry.done + " " + entry.name; });
        leoCraftFinish(job, made.length ? "Made " + made.join(", ") + " for " + job.spent.toLocaleString() + " gold." : "Nothing could be made.");
    } catch (error) {
        if (!(error && error.merchantInterrupted)) {
            job.tries++;
            job.retryAt = now() + 60000;
            if (job.tries >= 3) { leoCraftFinish(job, "Gave up after an error: " + errMsg(error)); throw error; }
        }
        leoCraftSave(job, "Interrupted; continues shortly");
        throw error;
    }
}

var UPGRADE_GOAL_REQUEST_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "UpgradeGoal", "request", "droid_upgrade_goal_request_v1");
var UPGRADE_GOAL_STATUS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "UpgradeGoal", "status", "droid_upgrade_goal_status_v1");
var UPGRADE_GOAL_MAX_LEVEL = 9;
var UPGRADE_GOAL_BATCH = 8;
var UPGRADE_GOAL_PAUSE_MS = 15000;
var UPGRADE_GOAL_CHANCES = [[1, 0.98, 0.95, 0.7, 0.6, 0.4, 0.25, 0.15, 0.07, 0.024, 0.14, 0.11], [1, 0.97, 0.94, 0.68, 0.58, 0.38, 0.24, 0.14, 0.066, 0.018, 0.13, 0.1],
    [0.97, 0.94, 0.92, 0.64, 0.52, 0.32, 0.232, 0.13, 0.062, 0.015, 0.12, 0.09]];
var upgradeGoalCheckedAt = 0;

/** What the town vendor asks for an item that can be a goal, or null. */
function upgradeGoalVendor(name) {
    var def = G.items[name], vendor = leoCraftVendor(name + "+0");
    return vendor && def && def.upgrade && !def.s && item_grade({ name: name, level: 0 }) === 0 ? vendor : null;
}

/**
 * The cheapest way up, step by step: [{ scroll, cost }], where cost is the expected gold for a piece of the next level, lost
 * pieces included. For vendor items only normal and High scrolls are considered. A piece from the bank starts at `from`, and
 * gets Rare scrolls where nothing less fits. Null when a step would need more than that.
 */
function upgradeGoalPath(name, goal, from) {
    var banked = from !== undefined, chances = UPGRADE_GOAL_CHANCES[Math.max(0, item_grade({ name: name, level: 0 }))];
    var cost = banked ? Number(G.items[name].g) || 1 : upgradeGoalVendor(name).price, path = [];
    if (!chances || goal > chances.length) return null;
    for (var level = 0; level < goal; level++) {
        if (banked && level < from) { path.push({ scroll: "scroll0", cost: cost, chance: 1 }); continue; }
        var grade = Math.max(0, item_grade({ name: name, level: level })), best = null;
        for (var used = grade; used <= (banked && grade === 2 ? 2 : 1); used++) {
            var scroll = "scroll" + used, chance = chances[level];
            if (used > grade) chance = Math.min(1, chance * 1.2 + 0.01);
            var expected = (cost + G.items[scroll].g) / chance;
            if (!best || expected < best.cost) best = { scroll: scroll, cost: expected, chance: chance };
        }
        if (!best) return null;
        path.push(best);
        cost = best.cost;
    }
    return path;
}

/** The goal to work on, or null. A new request replaces the old one; "stop" ends it. */
function upgradeGoalJob() {
    var request = get(UPGRADE_GOAL_REQUEST_KEY);
    if (!request || request.source !== "CaracAL+" || typeof request.id !== "string") return null;
    var job = get(UPGRADE_GOAL_STATUS_KEY), open = job && !job.finishedAt;
    if (job && job.id === request.id) return open ? job : null;
    if (request.op === "stop") {
        if (open && !job.stopping) { job.stopping = true; job.retryAt = 0; upgradeGoalSave(job, "Stopping"); }
        return open ? job : null;
    }
    if (open) {
        if (!job.stopping) { job.stopping = true; job.retryAt = 0; upgradeGoalSave(job, "Stopping"); }
        return job;
    }
    if (now() - Number(request.requestedAt) > 10 * 60 * 1000) return null;
    var level = Math.floor(Number(request.level)), count = Math.max(1, Math.min(20, Math.floor(Number(request.count)) || 1));
    job = { id: request.id, name: String(request.name || ""), level: level, count: count, maxGold: Math.max(0, Number(request.maxGold) || 0),
        startedAt: now(), finishedAt: 0, step: "Waiting for the Merchant to be free", spent: 0, bought: 0, lost: 0, done: 0, best: 0, pieces: [], bank: 0, tries: 0, retryAt: 0 };
    if (request.banked) {
        job.banked = true;
        job.from = Math.max(0, Math.floor(Number(request.from)) || 0);
        job.left = count;
        var def = G.items[job.name];
        if (!def || !def.upgrade || def.s || !(level > job.from) || !upgradeGoalPath(job.name, level, job.from)) { upgradeGoalFinish(job, "This item cannot be upgraded that far with Rare scrolls."); return null; }
    } else if (!(level >= 1 && level <= UPGRADE_GOAL_MAX_LEVEL) || !upgradeGoalVendor(job.name)) { upgradeGoalFinish(job, "The town vendors do not sell this item."); return null; }
    set(UPGRADE_GOAL_STATUS_KEY, job);
    return job;
}

function upgradeGoalSave(job, step) {
    if (step) { job.step = step; setMerchantStep(step); }
    job.updatedAt = now();
    set(UPGRADE_GOAL_STATUS_KEY, job);
}

function upgradeGoalFinish(job, message) {
    job.finishedAt = now();
    job.message = message;
    upgradeGoalSave(job, "");
    merchantActivity("production", "Manual upgrade: " + message, "info");
}

/** Titled, locked and statted pieces are never part of a goal. */
function upgradeGoalPlain(item, name, level) {
    return leoCraftUsable(item) && item.name === name && itemLevel(item) === level && !item.p && !item.stat_type && !item.acl;
}

/**
 * Plain pieces of this level that belong to the goal: all in the bag but those he had before it began. Equal pieces cannot be told apart, so when one
 * is missing it is the goal that has one less, never the user.
 */
function upgradeGoalStock(job, level) {
    function count(at) { return character.items.reduce(function (sum, item) { return sum + (upgradeGoalPlain(item, job.name, at) ? 1 : 0); }, 0); }
    if (!job.own) {
        job.own = {};
        for (var at = 0; at <= job.level; at++) {
            var working = job.pieces.filter(function (piece) { return piece === at; }).length + (at === job.level ? job.bank : 0);
            if (count(at) > working) job.own[at] = count(at) - working;
        }
    }
    var held = count(level);
    if (job.own[level] > held) job.own[level] = held;
    return held - (job.own[level] || 0);
}

/** Before every step that costs something: true when the user stopped this goal or asked for another one. */
function upgradeGoalHalt(job, owner) {
    merchantOperationCheckpoint(owner);
    return upgradeGoalStopped(job);
}

/** A piece that he is working on for the chosen goal. No other job may sell, bank or give it away. */
function upgradeGoalHolds(item) {
    var job = item && get(UPGRADE_GOAL_STATUS_KEY);
    return !!job && !job.finishedAt && item.name === job.name && ((job.pieces || []).indexOf(itemLevel(item)) !== -1 || job.bank > 0 && itemLevel(item) === job.level);
}

/** Takes the next pieces of the chosen level out of the bank, plain ones only. What the bank does not have is left out. */
async function upgradeGoalTake(job, owner) {
    var room = Math.min(job.left, UPGRADE_GOAL_BATCH, freeSlots() - 3);
    upgradeGoalStock(job, job.from);
    if (room < 1) return "Not enough free bag slots";
    upgradeGoalSave(job, "Taking " + job.name + " +" + job.from + " out of the bank");
    await merchantRefreshBank("production", owner);
    if (upgradeGoalHalt(job, owner)) return "Stopped";
    function banked(floor) {
        return leoCraftBankItems().filter(function (item) {
            return upgradeGoalPlain(character.bank[item.pack][item.index], job.name, job.from) && (!floor || item.floor === floor);
        });
    }
    job.left = Math.min(job.left, banked().length);
    for (var floor of ["bank", "bank_b", "bank_u"]) {
        if (room < 1 || !job.left || !banked(floor).length) continue;
        if (character.map !== floor) await merchantVisitSupplyFloor(floor, owner);
        for (var piece = banked(floor)[0]; piece && room > 0 && job.left > 0 && !upgradeGoalHalt(job, owner); piece = banked(floor)[0]) {
            var before = upgradeGoalStock(job, job.from);
            await merchantAwait("Bank retrieve", bank_retrieve(piece.pack, piece.index), owner);
            for (var until = now() + 2500; upgradeGoalStock(job, job.from) <= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
            if (upgradeGoalStock(job, job.from) <= before) throw new Error("The bank did not hand over " + job.name);
            job.pieces.push(job.from);
            job.bought++;
            job.left--;
            room--;
            upgradeGoalSave(job);
            merchantOperationCheckpoint(owner);
        }
    }
    invalidateInventoryCaches();
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    return job.pieces.length ? null : "The bank has no plain " + job.name + " +" + job.from;
}

/** Works between the other jobs: the courier goes first, and after every round there is a pause for the rest. */
function upgradeGoalNeeded() {
    if (now() - upgradeGoalCheckedAt < 1500) return false;
    upgradeGoalCheckedAt = now();
    var job = upgradeGoalJob();
    return !!job && now() >= (job.retryAt || 0) && !mrt.forceCourier && !courierTripNeeded() &&
        !safeCraftState.pending && !craftLedger.pending;
}

function upgradeGoalStopped(job) {
    var request = get(UPGRADE_GOAL_REQUEST_KEY);
    return job.stopping || !request || request.id !== job.id;
}

/** The bag slot of a plain piece of this level, or -1. */
function upgradeGoalSlot(name, level) {
    return character.items.findIndex(function (item) { return upgradeGoalPlain(item, name, level); });
}

/** Only pieces of this goal count, by level, so others of the same kind stay as they are. One whose upgrade was not noted before a restart is found one level higher. */
function upgradeGoalPieces(job) {
    var stock = {}, kept = [];
    function take(level) {
        if (stock[level] === undefined) stock[level] = upgradeGoalStock(job, level) - (level === job.level ? job.bank : 0);
        return stock[level] > 0 && stock[level]-- > 0;
    }
    job.pieces.sort(function (a, b) { return b - a; }).forEach(function (level) {
        if (take(level)) kept.push(level);
        else if (job.trying === level && take(level + 1)) {
            if (level + 1 >= job.level) { job.done++; job.bank++; }
            else kept.push(level + 1);
        }
    });
    job.trying = null;
    job.pieces = kept.sort(function (a, b) { return b - a; });
    return job.pieces;
}

/** Normal and High scrolls that these pieces will use on average, rounded up. */
function upgradeGoalScrolls(pieces, path) {
    var need = {};
    pieces.forEach(function (from) {
        for (var level = from, alive = 1; level < path.length; alive *= path[level].chance, level++) need[path[level].scroll] = (need[path[level].scroll] || 0) + alive;
    });
    Object.keys(need).forEach(function (scroll) { need[scroll] = Math.max(1, Math.ceil(need[scroll] - 1e-6)); });
    return need;
}

function upgradeGoalOwned(name) {
    return character.items.reduce(function (sum, item) { return sum + (leoCraftUsable(item) && item.name === name ? item.q || 1 : 0); }, 0);
}

async function upgradeGoalBuy(job, name, quantity, vendorId, owner) {
    var price = G.items[name].g, stack = leoCraftStackable(name);
    if (!(quantity > 0)) return;
    await merchantGoNpc(find_npc(vendorId), vendorId);
    var reserve = Number(MERCHANT_CONFIG.production.reserveGold) || 0;
    for (var left = quantity; left > 0 && !upgradeGoalHalt(job, owner);) {
        var most = Math.floor(Math.min(character.gold - reserve, job.maxGold ? job.maxGold - job.spent : Infinity) / price);
        var part = Math.min(stack ? left : 1, most), before = upgradeGoalOwned(name);
        if (!(part >= 1)) return;
        var result = await merchantAwait("Buy for the upgrade goal", buy(name, part), owner);
        if (result && (result.failed || result.success === false)) throw result;
        for (var until = now() + 2500; upgradeGoalOwned(name) <= before && now() < until;) await merchantOperationAwait(sleep(100), owner);
        var got = upgradeGoalOwned(name) - before;
        if (got <= 0) throw new Error("The vendor did not hand over " + name);
        job.spent += price * got;
        left -= got;
        if (!stack) { job.pieces.push(0); job.bought++; }
        upgradeGoalSave(job);
        invalidateInventoryCaches();
    }
}

/** Scrolls from the bank go first: enough for the rest of the goal at once, so that he does not walk there every round. */
async function upgradeGoalFetchScrolls(job, path, pieces, owner) {
    var fresh = job.banked ? 0 : Math.min(100, Math.ceil((job.count - job.done) * path.reduce(function (product, step) { return product / step.chance; }, 1)));
    var soon = upgradeGoalScrolls(pieces, path), all = upgradeGoalScrolls(pieces.concat(Array(fresh).fill(0)), path), wanted = {};
    Object.keys(soon).forEach(function (scroll) {
        if (soon[scroll] > upgradeGoalOwned(scroll) && craftMaterialStock(scroll) > upgradeGoalOwned(scroll)) wanted[scroll] = all[scroll];
    });
    if (!Object.keys(wanted).length) return;
    if (upgradeGoalHalt(job, owner)) return;
    job.fetched = job.fetched || {};
    job.had = job.had || {};
    var before = {};
    Object.keys(wanted).forEach(function (scroll) {
        before[scroll] = upgradeGoalOwned(scroll);
        if (!(job.fetched[scroll] > 0)) job.had[scroll] = before[scroll];
    });
    upgradeGoalSave(job, "Taking scrolls out of the bank");
    try { await merchantFetchBankItems(wanted, "production", owner); }
    finally {
        invalidateInventoryCaches();
        Object.keys(wanted).forEach(function (scroll) {
            var taken = upgradeGoalOwned(scroll) - before[scroll];
            if (taken > 0) job.fetched[scroll] = (Number(job.fetched[scroll]) || 0) + taken;
        });
        upgradeGoalSave(job);
    }
}

/** Puts the borrowed scrolls that were not used back. What he carried before the goal, and what other jobs use, stays in his bag. */
async function upgradeGoalReturnScrolls(job, owner) {
    for (var scroll of Object.keys(job.fetched || {})) {
        for (var turn = 0; turn < 10; turn++) {
            var spare = Math.min(Number(job.fetched[scroll]) || 0, upgradeGoalOwned(scroll) - (Number((job.had || {})[scroll]) || 0)), held = upgradeGoalOwned(scroll);
            var fits = character.items.findIndex(function (item) { return leoCraftUsable(item) && item.name === scroll && (item.q || 1) <= spare; });
            if (spare < 1) break;
            if (fits < 0) {
                var whole = findItem(scroll, undefined, true);
                if (whole < 0 || freeSlots() < 1 || typeof split !== "function") break;
                await merchantAwait("Split scrolls", split(whole, spare), owner);
                await merchantOperationAwait(sleep(400), owner);
                invalidateInventoryCaches();
                fits = character.items.findIndex(function (item) { return leoCraftUsable(item) && item.name === scroll && (item.q || 1) === spare; });
                if (fits < 0) break;
            }
            upgradeGoalSave(job, "Putting spare scrolls back in the bank");
            if (!character.bank) await merchantRefreshBank("production", owner);
            fits = character.items.findIndex(function (item) { return leoCraftUsable(item) && item.name === scroll && (item.q || 1) <= spare; });
            if (fits < 0) break;
            await merchantAwait("Bank store", bank_store(fits), owner);
            for (var until = now() + 2500; upgradeGoalOwned(scroll) >= held && now() < until;) await merchantOperationAwait(sleep(100), owner);
            invalidateInventoryCaches();
            if (upgradeGoalOwned(scroll) >= held) break;
            job.fetched[scroll] -= held - upgradeGoalOwned(scroll);
        }
        merchantBankCountsRefresh();
        if (character.bank && typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    }
    job.fetched = {};
}

/** Buys the next pieces and scrolls. Returns the reason when nothing more can be done, else null. */
async function upgradeGoalShop(job, path, owner) {
    var vendor = upgradeGoalVendor(job.name), pieces = upgradeGoalPieces(job).slice(), reserve = Number(MERCHANT_CONFIG.production.reserveGold) || 0;
    var wanted = pieces.length || job.banked ? 0 : Math.min(UPGRADE_GOAL_BATCH, Math.max(1, freeSlots() - 3), Math.max(1, Math.ceil((job.count - job.done) * path[path.length - 1].cost / path[0].cost)));
    var banked = MERCHANT_CONFIG.bank.enabled;
    function inStock(scroll) { return banked ? Math.max(upgradeGoalOwned(scroll), craftMaterialStock(scroll)) : upgradeGoalOwned(scroll); }
    function bill(count) {
        var need = upgradeGoalScrolls(pieces.concat(Array(count).fill(0)), path), gold = count ? vendor.price * count : 0;
        Object.keys(need).forEach(function (scroll) {
            need[scroll] = Math.max(0, need[scroll] - inStock(scroll));
            gold += need[scroll] * G.items[scroll].g;
        });
        return { need: need, gold: gold };
    }
    var allowed = job.maxGold ? job.maxGold - job.spent : Infinity;
    while (wanted > 1 && bill(wanted).gold > allowed) wanted--;
    if (bill(wanted).gold > allowed) return "Gold limit reached";
    if (wanted && freeSlots() < 3) return "Not enough free bag slots";
    if (banked) {
        await upgradeGoalFetchScrolls(job, path, pieces.concat(Array(wanted).fill(0)), owner);
        if (upgradeGoalHalt(job, owner)) return "Stopped";
        banked = false;
        while (wanted > 1 && bill(wanted).gold > allowed) wanted--;
        if (bill(wanted).gold > allowed) return "Gold limit reached";
    }
    if (character.gold - reserve < bill(wanted).gold && MERCHANT_CONFIG.bank.enabled) {
        upgradeGoalSave(job, "Fetching gold for the upgrades");
        await merchantRefreshBank("production", owner);
        if (upgradeGoalHalt(job, owner)) return "Stopped";
        var short = Math.min(Number(character.bank.gold) || 0, Math.ceil(bill(wanted).gold + reserve - character.gold));
        if (short > 0) {
            await merchantAwait("Bank withdrawal", bank_withdraw(short), owner);
            await merchantOperationAwait(sleep(500), owner);
        }
    }
    while (wanted > 1 && bill(wanted).gold > character.gold - reserve) wanted--;
    var plan = bill(wanted);
    if (plan.gold > character.gold - reserve) return "Not enough gold";
    if (wanted) {
        upgradeGoalSave(job, "Buying " + wanted + " " + job.name);
        await upgradeGoalBuy(job, job.name, wanted, vendor.id, owner);
    }
    for (var scroll of Object.keys(plan.need)) {
        if (!plan.need[scroll]) continue;
        if (upgradeGoalHalt(job, owner)) return "Stopped";
        upgradeGoalSave(job, "Buying " + plan.need[scroll] + " " + scroll);
        await upgradeGoalBuy(job, scroll, plan.need[scroll], "scrolls", owner);
    }
    return null;
}

/** Takes the best piece as far as it goes, then the next, until the scrolls run out or enough are done. */
async function upgradeGoalWork(job, path, owner) {
    await goToCraftNpc();
    while (job.done < job.count && upgradeGoalPieces(job).length) {
        if (upgradeGoalHalt(job, owner)) return;
        var level = job.pieces[0], step = path[level], index = upgradeGoalSlot(job.name, level), scrollIndex = findItem(step.scroll, undefined, true);
        if (scrollIndex < 0 || index < 0) return;
        if (typeof luckySlotPlace === "function") {
            var moved = await luckySlotPlace(index);
            index = moved(index);
            scrollIndex = moved(scrollIndex);
        }
        upgradeGoalSave(job, "Upgrading " + job.name + " +" + level + " to +" + (level + 1));
        await useProduction();
        if (upgradeGoalHalt(job, owner)) return;
        if (upgradeGoalStock(job, level) < 1) continue;
        if (!upgradeGoalPlain(character.items[index], job.name, level)) index = upgradeGoalSlot(job.name, level);
        if (!character.items[scrollIndex] || character.items[scrollIndex].name !== step.scroll) scrollIndex = findItem(step.scroll, undefined, true);
        if (scrollIndex < 0) return;
        var intent = captureCraftIntent("upgrade", [index], scrollIndex);
        if (!intent) throw new Error("The upgrade could not be prepared");
        job.trying = level;
        upgradeGoalSave(job);
        var result = await submitSafeCraft(intent, function () { return upgrade(index, scrollIndex); });
        if (!result || result.deferred) throw new Error("The upgrade did not start");
        await waitQueue("upgrade", 30000);
        invalidateInventoryCaches();
        job.trying = null;
        job.pieces.shift();
        if (!result.success) job.lost++;
        else {
            job.best = Math.max(job.best, level + 1);
            if (level + 1 >= job.level) { job.done++; job.bank++; }
            else job.pieces.unshift(level + 1);
        }
        upgradeGoalSave(job);
        try { merchantRecordUpgraderAttempt(job.name, level, "upgrade", step.scroll, result.success, G.items[step.scroll].g, null); } catch (_) { }
    }
}

/** Finished pieces go to the bank at once, so that no other job sells or changes them. */
async function upgradeGoalStore(job, level, count, owner) {
    if (!count || !MERCHANT_CONFIG.bank.enabled) return 0;
    upgradeGoalSave(job, "Bringing " + job.name + " +" + level + " to the bank");
    if (!character.bank) await merchantRefreshBank("production", owner);
    var stored = 0;
    for (count = Math.min(count, upgradeGoalStock(job, level)); stored < count; stored++) {
        var index = upgradeGoalSlot(job.name, level);
        if (index < 0) break;
        await merchantAwait("Bank store", bank_store(index), owner);
        for (var until = now() + 2500; character.items[index] && character.items[index].name === job.name && now() < until;) await merchantOperationAwait(sleep(100), owner);
    }
    invalidateInventoryCaches();
    merchantBankCountsRefresh();
    if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
    return stored;
}

/** What is left over at the end: upgraded pieces and scrolls from the bank go to the bank, untouched pieces back to the vendor. */
async function upgradeGoalCleanUp(job, owner) {
    var pieces = upgradeGoalPieces(job).slice(), vendor = upgradeGoalVendor(job.name);
    for (var level of Array.from(new Set(pieces)).filter(function (level) { return level || job.banked; })) {
        await upgradeGoalStore(job, level, pieces.filter(function (other) { return other === level; }).length, owner);
    }
    await upgradeGoalReturnScrolls(job, owner);
    var fresh = job.banked ? 0 : pieces.filter(function (level) { return !level; }).length;
    if (fresh) {
        upgradeGoalSave(job, "Selling " + fresh + " unused " + job.name);
        await merchantGoNpc(find_npc(vendor.id), vendor.id);
        for (; fresh > 0; fresh--) {
            var index = upgradeGoalSlot(job.name, 0);
            if (index < 0 || typeof alRareItem === "function" && alRareItem(character.items[index])) break;
            await merchantAwait("Sell unused piece", sell(index, 1), owner);
            for (var until = now() + 2500; character.items[index] && character.items[index].name === job.name && now() < until;) await merchantOperationAwait(sleep(100), owner);
        }
        invalidateInventoryCaches();
    }
    job.pieces = [];
}

async function runUpgradeGoal() {
    var job = upgradeGoalJob(), owner = merchantOperationOwner();
    if (!job) return;
    try {
        var path = upgradeGoalPath(job.name, job.level, job.banked ? job.from : undefined), reason = null;
        for (var turn = 0; turn < 12 && job.done < job.count && !reason && !upgradeGoalStopped(job); turn++) {
            if (turn && !upgradeGoalPieces(job).length) break;
            if (job.banked && !upgradeGoalPieces(job).length) {
                if (!job.left) break;
                reason = await upgradeGoalTake(job, owner);
                if (reason) break;
            }
            reason = await upgradeGoalShop(job, path, owner);
            if (!reason) await upgradeGoalWork(job, path, owner);
        }
        if (job.bank) {
            await upgradeGoalStore(job, job.level, job.bank, owner);
            job.bank = 0;
        }
        job.tries = 0;
        var used = job.banked && !reason && !job.left && !upgradeGoalPieces(job).length;
        if (used || job.done >= job.count || reason || upgradeGoalStopped(job)) {
            await upgradeGoalCleanUp(job, owner);
            if (job.banked) {
                upgradeGoalFinish(job, (used ? "" : (reason || "Stopped") + ". ") + job.done + " of " + job.bought + " " + job.name + " +" + job.from + " from the bank became +" + job.level +
                    ", " + job.lost + " lost. Scrolls cost " + job.spent.toLocaleString() + " gold.");
                return;
            }
            upgradeGoalFinish(job, (job.done >= job.count ? "" : (reason || "Stopped") + ". ") + "Made " + job.done + " " + job.name + " +" + job.level +
                " for " + job.spent.toLocaleString() + " gold (" + job.bought + " bought, " + job.lost + " lost).");
            return;
        }
        job.retryAt = now() + UPGRADE_GOAL_PAUSE_MS;
        upgradeGoalSave(job, "Next round in a moment");
    } catch (error) {
        job.retryAt = now() + 60000;
        if (!(error && error.merchantInterrupted) && ++job.tries >= 3) { upgradeGoalFinish(job, "Gave up after an error: " + errMsg(error)); throw error; }
        upgradeGoalSave(job, "Interrupted; continues shortly");
        throw error;
    }
}

var LUCKY_HUNT_REQUEST_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "LuckySlotCalibration", "huntRequest", "droid_lucky_hunt_request_v1");
var LUCKY_HUNT_STATUS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "LuckySlotCalibration", "hunt", "droid_lucky_hunt_v1");
var LUCKY_HUNT_ITEM = "helmet";
var LUCKY_HUNT_ROUND = 100;
var luckyHuntCheckedAt = 0;
var luckyHuntUnloadAt = 0;

function luckyHuntSave(job, step) {
    if (step) { job.step = step; setMerchantStep(step); }
    job.updatedAt = now();
    set(LUCKY_HUNT_STATUS_KEY, job);
}

/** The search for the lucky slot the user started, or null. */
function luckyHuntJob() {
    var request = get(LUCKY_HUNT_REQUEST_KEY), job = get(LUCKY_HUNT_STATUS_KEY);
    if (job && !job.finishedAt) {
        if (request && request.id !== job.id) job.stopping = true;
        return job;
    }
    if (!request || request.source !== "CaracAL+" || request.op === "stop" || typeof request.id !== "string" || job && job.id === request.id ||
        now() - Number(request.requestedAt) > 10 * 60 * 1000) return null;
    job = { id: request.id, startedAt: now(), finishedAt: 0, step: "Waiting for the Merchant to be free", spent: 0, tries: 0, retryAt: 0, bought: 0, maxGold: Math.max(0, Number(request.maxGold) || 0) };
    set(LUCKY_HUNT_STATUS_KEY, job);
    return job;
}

/** Runs between the other jobs, the courier first. */
function luckyHuntNeeded() {
    if (now() - luckyHuntCheckedAt < 1500) return false;
    luckyHuntCheckedAt = now();
    var job = luckyHuntJob();
    return !!job && now() >= (job.retryAt || 0) && !mrt.forceCourier && !courierTripNeeded() && !safeCraftState.pending && !craftLedger.pending;
}

/** Is there anything in the bag, scrolls aside, that belongs to the vendor or in the bank. What could not be unloaded is tried again ten minutes later. */
function luckyHuntLoaded() {
    if (now() < luckyHuntUnloadAt) return false;
    return explicitSellCandidates().length > 0 || MERCHANT_CONFIG.bank.enabled && !bankItemStorageBlocked() && character.items.some(function (item) {
        return item && !/^c?scroll\d$/.test(item.name) && merchantLootPolicyAllowsBank(item) && !shouldKeep(item, false);
    });
}

/** Sells and banks what the courier brought before the search goes on. */
async function luckyHuntUnload() {
    luckyHuntUnloadAt = now() + 10 * 60 * 1000;
    await doExplicitSell();
    merchantCheckpoint();
    if (MERCHANT_CONFIG.bank.enabled) await doBank();
    luckyHuntUnloadAt = 0;
    if (luckyHuntLoaded()) luckyHuntUnloadAt = now() + 10 * 60 * 1000;
}

/** Buys and waits until the bag shows it. */
async function luckyHuntBuy(name, quantity, owner) {
    var before = upgradeGoalOwned(name), result = await merchantAwait("Buy for the lucky slot", buy(name, quantity), owner);
    if (result && (result.failed || result.success === false)) throw result;
    for (var until = now() + 2500; upgradeGoalOwned(name) <= before && now() < until;) await merchantOperationAwait(sleep(50), owner);
    if (upgradeGoalOwned(name) <= before) throw new Error("The vendor did not hand over " + name);
    invalidateInventoryCaches();
}

/**
 * Upgrades cheap helmets from +0 to +1, which practically never fails, in the slots that are still likely, and sells them again.
 * The rolls are counted by luckySlotObserve, like those of every other upgrade.
 */
async function runLuckyHunt() {
    var job = luckyHuntJob(), owner = merchantOperationOwner(), vendor = upgradeGoalVendor(LUCKY_HUNT_ITEM), reserve = Number(MERCHANT_CONFIG.production.reserveGold) || 0, message = null;
    if (!job) return;
    try {
        if (!job.stopping && character.gold - reserve < 400000 && craftBankGold() > 0 && MERCHANT_CONFIG.bank.enabled) {
            await merchantOperationAwait(merchantRefreshBank("production", owner), owner);
            var short = Math.min(Math.floor(Number(character.bank && character.bank.gold) || 0), 1000000 + reserve - character.gold);
            if (short > 0) await merchantAwait("Bank withdrawal", bank_withdraw(short), owner);
            await merchantOperationAwait(sleep(500), owner);
        }
        for (var turn = 0; turn < LUCKY_HUNT_ROUND && !message; turn++) {
            merchantOperationCheckpoint(owner);
            var request = get(LUCKY_HUNT_REQUEST_KEY), status = luckySlotStatus(), gold = character.gold;
            if (status.found) message = "Found it: slot " + status.best + ", after " + status.total + " rolls.";
            else if (job.stopping || !request || request.id !== job.id) message = "Stopped after " + status.total + " rolls. They are kept.";
            else if (job.maxGold && job.spent >= job.maxGold) message = "Gold limit reached after " + status.total + " rolls. They are kept.";
            else if (!vendor || MERCHANT_CONFIG.production.policy && MERCHANT_CONFIG.production.policy.slotMode === "off") message = "The lucky slot is switched off in Safety & Scrolls.";
            else if (gold - reserve < 200000) message = "Not enough gold on the Merchant.";
            else if (freeSlots() < 2) message = "Not enough free bag slots.";
            if (message) break;
            luckyHuntSave(job, "Looking for the lucky slot: " + status.total + " rolls");
            var index = job.bought > 0 ? upgradeGoalSlot(LUCKY_HUNT_ITEM, 0) : -1;
            if (index < 0) {
                await merchantGoNpc(find_npc(vendor.id), vendor.id);
                await luckyHuntBuy(LUCKY_HUNT_ITEM, 1, owner);
                job.bought = 1;
                index = upgradeGoalSlot(LUCKY_HUNT_ITEM, 0);
            }
            if (findItem("scroll0", undefined, true) < 0) {
                await merchantGoNpc(find_npc("scrolls"), "scrolls");
                await luckyHuntBuy("scroll0", 100, owner);
            }
            await goToCraftNpc();
            var moved = await luckySlotPlace(index), slot = moved(index), scroll = findItem("scroll0", undefined, true);
            var intent = captureCraftIntent("upgrade", [slot], scroll);
            if (!intent) throw new Error("The upgrade could not be prepared");
            var result = await submitSafeCraft(intent, function () { return upgrade(slot, scroll); });
            if (!result || result.deferred) throw new Error("The upgrade did not start");
            await waitQueue("upgrade", 30000);
            invalidateInventoryCaches();
            job.bought = 0;
            if (result.success) {
                await merchantGoNpc(find_npc(vendor.id), vendor.id);
                var made = character.items[slot];
                if (made && made.name === LUCKY_HUNT_ITEM && itemLevel(made) === 1 && !(typeof alRareItem === "function" && alRareItem(made))) await merchantAwait("Sell the test piece", sell(slot, 1), owner);
                for (var until = now() + 2500; character.items[slot] && character.items[slot].name === LUCKY_HUNT_ITEM && now() < until;) await merchantOperationAwait(sleep(50), owner);
                invalidateInventoryCaches();
            }
            job.spent += Math.max(0, gold - character.gold);
        }
        job.tries = 0;
        if (message) {
            job.finishedAt = now();
            job.message = message + " Spent " + job.spent.toLocaleString() + " gold.";
            luckyHuntSave(job, "");
            merchantActivity("production", "Lucky slot: " + job.message, "info");
            return;
        }
        job.retryAt = now() + UPGRADE_GOAL_PAUSE_MS;
        luckyHuntSave(job);
    } catch (error) {
        job.retryAt = now() + 60000;
        if (!(error && error.merchantInterrupted) && ++job.tries >= 3) { job.finishedAt = now(); job.message = "Gave up after an error: " + errMsg(error); }
        luckyHuntSave(job);
        throw error;
    }
}

var STAT_SCROLL_REQUEST_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StatScroll", "request", "droid_stat_scroll_request_v1");
var STAT_SCROLL_STATUS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StatScroll", "status", "droid_stat_scroll_status_v1");
var STAT_SCROLLS = { str: "strscroll", int: "intscroll", dex: "dexscroll", vit: "vitscroll" };
var STAT_SCROLL_NEEDED = [1, 10, 100, 1000, 9999];
var statScrollCheckedAt = 0;

/** The level an item is meant to reach by the upgrade list, or 0. */
function statScrollGoal(name) {
    return (MERCHANT_CONFIG.production.upgradeRules || []).reduce(function (level, rule) { return rule.name === name ? Math.max(level, Number(rule.maxLevel) || 0) : level; }, 0);
}

/** The order to work on, or null. Pieces he holds are always brought back first, so a new order waits for them. */
function statScrollJob() {
    var request = get(STAT_SCROLL_REQUEST_KEY), job = get(STAT_SCROLL_STATUS_KEY), open = job && !job.finishedAt;
    if (open) {
        if (request && request.id !== job.id && !job.stopping) { job.stopping = true; job.retryAt = 0; statScrollSave(job, "Stopping"); }
        return job;
    }
    if (!request || request.source !== "CaracAL+" || typeof request.id !== "string" || request.op === "stop" || job && job.id === request.id ||
        now() - Number(request.requestedAt) > 10 * 60 * 1000 || !Array.isArray(request.items)) return null;
    job = { id: request.id, startedAt: now(), finishedAt: 0, step: "Waiting for the Merchant to be free", spent: 0, maxGold: Math.max(0, Number(request.maxGold) || 0), retryAt: 0, tries: 0,
        items: request.items.slice(0, 12).map(function (item) {
            return { member: String(item.member || ""), slot: String(item.slot || ""), name: String(item.name || ""), level: Number(item.level) || 0, stat: String(item.stat || ""), state: "waiting" };
        }) };
    job.items.forEach(function (item) {
        var def = G.items[item.name], goal = statScrollGoal(item.name);
        if (!def || !def.stat || !STAT_SCROLLS[item.stat] || MERCHANT_TEAM.indexOf(item.member) < 0) { item.state = "failed"; item.why = "cannot take a stat scroll"; }
        else if (item.level < goal) { item.state = "failed"; item.why = "still below its goal of +" + goal; }
    });
    set(STAT_SCROLL_STATUS_KEY, job);
    return job;
}

function statScrollSave(job, step) {
    if (step) { job.step = step; setMerchantStep(step); }
    job.updatedAt = now();
    set(STAT_SCROLL_STATUS_KEY, job);
}

/** Worn gear that he has with him for a scroll. No other job may sell, bank, upgrade or give it away. */
function statScrollHolds(item) {
    var job = item && get(STAT_SCROLL_STATUS_KEY);
    return !!job && !job.finishedAt && job.items.some(function (entry) { return entry.state === "held" && entry.name === item.name && entry.level === itemLevel(item); });
}

function statScrollNeeded() {
    if (now() - statScrollCheckedAt < 1500) return false;
    statScrollCheckedAt = now();
    var job = statScrollJob();
    return !!job && now() >= (job.retryAt || 0) && !mrt.forceCourier && !safeCraftState.pending && !craftLedger.pending && !trioCaveUnderway() && !courierTrioAtRaidBoss() &&
        (job.items.some(function (item) { return item.state === "held"; }) || !courierTripNeeded());
}

function statScrollBagSlot(entry, done) {
    return character.items.findIndex(function (item) { return item && item.name === entry.name && itemLevel(item) === entry.level && !item.l && (done === undefined || (item.stat_type === entry.stat) === done); });
}

/** How many scrolls these pieces take, by scroll. */
function statScrollBill(items) {
    var need = {};
    items.forEach(function (entry) {
        var scroll = STAT_SCROLLS[entry.stat], grade = Math.max(0, item_grade({ name: entry.name, level: entry.level }));
        need[scroll] = (need[scroll] || 0) + STAT_SCROLL_NEEDED[Math.min(4, grade)];
    });
    return need;
}

/** Scrolls from the bank first, the rest from the vendor. Returns why it cannot be done, or null. */
async function statScrollShop(job, items, owner) {
    var need = statScrollBill(items), reserve = Number(MERCHANT_CONFIG.production.reserveGold) || 0;
    var own = function (scroll) { return merchantTotalItemQuantity(scroll); };
    var banked = Object.keys(need).some(function (scroll) { return own(scroll) < need[scroll] && craftMaterialStock(scroll) > own(scroll); });
    if (banked && MERCHANT_CONFIG.bank.enabled) {
        statScrollSave(job, "Taking stat scrolls out of the bank");
        await merchantFetchBankItems(need, "production", owner);
        invalidateInventoryCaches();
    }
    var missing = Object.keys(need).filter(function (scroll) { return own(scroll) < need[scroll]; });
    var gold = missing.reduce(function (sum, scroll) { return sum + (need[scroll] - own(scroll)) * G.items[scroll].g; }, 0);
    var shop = G.npcs.scrolls && G.npcs.scrolls.items || [];
    if (missing.some(function (scroll) { return shop.indexOf(scroll) < 0; })) return "The vendor does not sell " + missing.join(", ") + " and the bank has too few";
    if (job.spent + gold > job.maxGold) return "It would cost more than the " + job.maxGold.toLocaleString() + " gold you agreed to";
    if (character.gold - reserve < gold && MERCHANT_CONFIG.bank.enabled) {
        statScrollSave(job, "Fetching gold for the stat scrolls");
        await merchantRefreshBank("production", owner);
        var short = Math.min(Number(character.bank.gold) || 0, Math.ceil(gold + reserve - character.gold));
        if (short > 0) {
            await merchantAwait("Bank withdrawal", bank_withdraw(short), owner);
            await merchantOperationAwait(sleep(500), owner);
        }
    }
    if (character.gold < gold) return "Not enough gold";
    for (var scroll of missing) {
        var count = need[scroll] - own(scroll), before = own(scroll);
        statScrollSave(job, "Buying " + count + " " + scroll);
        await merchantGoNpc(find_npc("scrolls"), "scrolls");
        var result = await merchantAwait("Buy stat scrolls", buy(scroll, count), owner);
        if (result && (result.failed || result.success === false)) throw result;
        for (var until = now() + 3000; own(scroll) < before + count && now() < until;) { await merchantOperationAwait(sleep(100), owner); invalidateInventoryCaches(); }
        job.spent += Math.max(0, own(scroll) - before) * G.items[scroll].g;
        statScrollSave(job);
        if (own(scroll) < need[scroll]) throw new Error("The vendor did not hand over the stat scrolls");
    }
    return null;
}

/** Walks up to a character until items can change hands. */
async function statScrollVisit(name, owner) {
    for (var tries = 0; tries < 4; tries++) {
        merchantOperationCheckpoint(owner);
        if (merchantCourierPlayerInRange(name)) return;
        var state = readCourierRequest(name) || get(courierRequestKey(name));
        if (!state || !state.map || now() - state.updatedAt > 60000 || state.serverRegion !== server.region || state.serverId !== server.id) throw new Error(name + " is not on this server");
        await merchantOperationAwait(merchantGo({ map: state.map, x: state.x, y: state.y }, { useTown: false }), owner);
        await merchantOperationAwait(sleep(400), owner);
    }
    if (!merchantCourierPlayerInRange(name)) throw new Error("Could not catch up with " + name);
}

/** Asks a character to take gear off and hand it over, or to put on what was sent. Waits for the answer. */
async function statScrollAsk(name, items, owner) {
    var id = "stat:" + name + ":" + now();
    window.localStorage.setItem(name + ".MerchantDeliver.equipRequest", JSON.stringify({ id: id, merchant: character.name, requestedAt: now(), items: items }));
    for (var until = now() + 15000; now() < until;) {
        await merchantOperationAwait(sleep(300), owner);
        try {
            var ack = JSON.parse(window.localStorage.getItem(name + ".MerchantDeliver.equipAck") || "null");
            if (ack && ack.id === id) return ack.results || [];
        } catch (_) { }
    }
    return [];
}

async function statScrollReturn(job, name, held, owner) {
    statScrollSave(job, "Bringing " + held.length + " piece(s) back to " + name);
    await statScrollVisit(name, owner);
    for (var entry of held) {
        var index = statScrollBagSlot(entry, true);
        if (index < 0) index = statScrollBagSlot(entry);
        if (index >= 0) await merchantAwait("Return scrolled gear", send_item(name, index, 1), owner);
        await merchantOperationAwait(sleep(350), owner);
    }
    var results = await statScrollAsk(name, held.map(function (entry) { return { name: entry.name, level: entry.level, targetSlot: entry.slot }; }), owner);
    invalidateInventoryCaches();
    held.forEach(function (entry) {
        if (statScrollBagSlot(entry) >= 0) return;
        entry.state = entry.scrolled ? "done" : "failed";
        if (!results.some(function (result) { return result.name === entry.name && result.slot === entry.slot && result.ok; })) entry.why = "is in the bag of " + name + ", not put on";
    });
    statScrollSave(job);
}

/** One character at a time: scrolls first, then fetch the gear, scroll it at the anvil and bring it straight back. */
async function runStatScroll() {
    var job = statScrollJob(), owner = merchantOperationOwner();
    if (!job) return;
    var of = function (state, name) { return job.items.filter(function (item) { return item.state === state && (!name || item.member === name); }); };
    try {
        for (var name of Array.from(new Set(job.items.map(function (item) { return item.member; })))) {
            var waiting = job.stopping ? [] : of("waiting", name).filter(function (item) {
                if (statScrollBagSlot(item) < 0 || of("held").some(function (held) { return held.name === item.name && held.level === item.level; })) return true;
                item.state = "failed";
                item.why = "the Merchant carries the same piece and could mix them up";
                return false;
            });
            if (waiting.length) {
                var reason = freeSlots() < waiting.length + 2 ? "Not enough free bag slots" : await statScrollShop(job, waiting.concat(of("held")), owner);
                if (reason) { waiting.forEach(function (item) { item.state = "failed"; item.why = reason; }); statScrollSave(job); continue; }
                statScrollSave(job, "Fetching gear from " + name);
                await statScrollVisit(name, owner);
                waiting.forEach(function (item) { item.state = "held"; });
                statScrollSave(job);
                await statScrollAsk(name, waiting.map(function (item) { return { take: true, name: item.name, level: item.level, targetSlot: item.slot }; }), owner);
                await merchantOperationAwait(sleep(600), owner);
                invalidateInventoryCaches();
                waiting.forEach(function (item) {
                    if (statScrollBagSlot(item) < 0) { item.state = "failed"; item.why = "was not handed over"; }
                });
                statScrollSave(job);
            }
            var open = of("held", name);
            if (!open.length) continue;
            var scroll = !job.stopping && job.tries < 3;
            if (scroll && open.some(function (item) { return !item.scrolled && statScrollBagSlot(item, false) >= 0; })) await goToCraftNpc();
            for (var entry of open) {
                var index = statScrollBagSlot(entry, false), scrollIndex = findItem(STAT_SCROLLS[entry.stat], undefined, true);
                if (statScrollBagSlot(entry, true) >= 0) { entry.scrolled = true; continue; }
                if (!scroll || entry.scrolled || index < 0 || scrollIndex < 0) continue;
                statScrollSave(job, "Adding " + entry.stat.toUpperCase() + " to " + entry.name + " +" + entry.level);
                await merchantAwait("Stat scroll", upgrade(index, scrollIndex), owner);
                await waitQueue("upgrade", 60000);
                for (var until = now() + 5000; statScrollBagSlot(entry, true) < 0 && now() < until;) await merchantOperationAwait(sleep(100), owner);
                entry.scrolled = statScrollBagSlot(entry, true) >= 0;
                if (!entry.scrolled) entry.why = "the scroll did not take";
                statScrollSave(job);
            }
            await statScrollReturn(job, name, open, owner);
        }
        if (job.stopping) of("waiting").forEach(function (item) { item.state = "failed"; item.why = "stopped"; });
        job.tries = 0;
        if (!of("held").length && !of("waiting").length) {
            job.finishedAt = now();
            job.message = of("done").length + " of " + job.items.length + " pieces got their stat scroll for " + job.spent.toLocaleString() + " gold.";
            statScrollSave(job, "");
            merchantActivity("production", job.message, "success");
            return;
        }
        job.retryAt = now() + 15000;
        statScrollSave(job, "Next try in a moment");
    } catch (error) {
        job.retryAt = now() + 45000;
        if (!(error && error.merchantInterrupted) && ++job.tries >= 3) job.items.forEach(function (item) {
            if (item.state === "waiting") item.state = "failed";
            if (!item.scrolled && !item.why) item.why = errMsg(error);
        });
        if (!of("held").length && !of("waiting").length) { job.finishedAt = now(); job.message = "Gave up: " + errMsg(error); }
        statScrollSave(job, job.finishedAt ? "" : "Interrupted; continues shortly");
        throw error;
    }
}

var STORAGE_TRIP_HOLD_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StorageAlt", "hold", "droid_storage_hold_v1");
var STORAGE_TRIP_READY_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StorageAlt", "ready", "droid_storage_ready_v1");

var STORAGE_BAGS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StorageAlt", "bags", "droid_storage_bags_v1");
var STORAGE_WANTS_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "StorageAlt", "wants", "droid_storage_wants_v1");

/** What the storage characters hold of an item, as [{ name, q }]. Without a level every level counts. */
function storageHolders(name, level) {
    var bags = get(STORAGE_BAGS_KEY);
    if (!bags || bags.auto === false || !Array.isArray(bags.characters)) return [];
    return bags.characters.map(function (character) {
        return { name: character.name, q: character.items.reduce(function (sum, item) {
            var fits = item.name === name && !item.l && (level === undefined || (Number(item.level) || 0) === level);
            return sum + (fits && (bags.blocked || []).indexOf(name + "+" + (Number(item.level) || 0)) < 0 ? Number(item.q) || 1 : 0);
        }, 0) };
    }).filter(function (holder) { return holder.q > 0; });
}

/**
 * Asks for something that neither his bag nor the bank has. When a storage character holds it, he is swapped in for a moment to
 * put it in the bank. Returns the name of that character, or "" when nobody has it.
 */
function storageNeed(name, level, quantity) {
    var holder = storageHolders(name, level)[0];
    if (!holder) return "";
    var wants = (get(STORAGE_WANTS_KEY) || []).filter(function (want) {
        return now() - want.at < 10 * 60000 && !(want.name === name && want.level === (level === undefined ? null : level));
    });
    wants.push({ name: name, level: level === undefined ? null : level, q: Math.max(1, Math.floor(Number(quantity) || 1)), at: now() });
    set(STORAGE_WANTS_KEY, wants);
    return holder.name;
}

/** The coordinator wants to swap him for a storage character: he starts nothing new and says that he is free. */
function storageTripWaiting() {
    var hold = get(STORAGE_TRIP_HOLD_KEY);
    if (!hold || !hold.id || now() - Number(hold.at) > 20000) return false;
    var ready = get(STORAGE_TRIP_READY_KEY);
    if (!ready || ready.id !== hold.id || now() - ready.at > 3000) set(STORAGE_TRIP_READY_KEY, { id: hold.id, at: now() });
    setMerchantStep("Making room for a storage character");
    return true;
}
