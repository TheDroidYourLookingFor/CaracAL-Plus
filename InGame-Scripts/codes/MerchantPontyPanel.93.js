var MERCHANT_PONTY_LOG_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantPontyLog", "entries");
var MERCHANT_PONTY_LOG_VERSION = 1;
var MERCHANT_PONTY_LOG_MAX_ENTRIES = 300;
var MERCHANT_PONTY_LOG_MAX_CHARS = 200000;
var MERCHANT_PONTY_LOG_MAX_ITEMS = 40;

var merchantPontyLogFilter = "all";
var merchantPontyLogClearArmedAt = 0;
var merchantPontyLogClearTimer = null;
var merchantPontyLogClearGeneration = 0;
var merchantPontyLogRenderedSignature = "";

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

/** Trims to the entry and size limits (oldest first) and writes. Returns false when localStorage refused the write. */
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

/** Called by doPonty at the end of every check (also a failed or skipped one). Never throws into the caller. */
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

/** Called by the server sweep. level: "info", "success" or "warning". */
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

function merchantPontyLogClear() {
    return alStorageWrite(MERCHANT_PONTY_LOG_KEY, { version: MERCHANT_PONTY_LOG_VERSION, entries: [] });
}

function merchantPontyLogPaid(items) {
    return (items || []).reduce(function (total, item) { return total + (Number(item.price) || 0); }, 0);
}

/** What the checks since `since` (ms timestamp) did; used for the "sweep finished" line. */
function merchantPontyLogTotalsSince(since) {
    var totals = { checks: 0, servers: 0, bought: 0, spent: 0, problems: 0 };
    var seen = {};
    merchantPontyLogRead().forEach(function (entry) {
        if (entry.kind !== "run" || entry.at < since - 1000) return;
        totals.checks += Number(entry.count) || 1;
        if (entry.server && !seen[entry.server]) { seen[entry.server] = true; totals.servers++; }
        totals.bought += entry.bought.length;
        totals.spent += merchantPontyLogPaid(entry.bought);
        if (entry.outcome === "error" || entry.outcome === "interrupted" || (entry.failed && entry.failed.length)) totals.problems++;
    });
    return totals;
}

function merchantPontyLogNumber(value) {
    var number = Number(value);
    return Number.isFinite(number) ? Math.round(number).toLocaleString("en-US") : "?";
}

function merchantPontyLogPad(value) { return value < 10 ? "0" + value : String(value); }

function merchantPontyLogClock(timestamp, withSeconds) {
    var date = new Date(timestamp);
    return merchantPontyLogPad(date.getMonth() + 1) + "-" + merchantPontyLogPad(date.getDate()) + " " +
        merchantPontyLogPad(date.getHours()) + ":" + merchantPontyLogPad(date.getMinutes()) +
        (withSeconds ? ":" + merchantPontyLogPad(date.getSeconds()) : "");
}

function merchantPontyLogItemText(item) {
    var label = typeof merchantV3ItemLabel === "function" && G.items && G.items[item.name] ? merchantV3ItemLabel(item.name) : item.name;
    return label + (item.level ? " +" + item.level : "") + (item.q > 1 ? " x" + item.q : "") +
        (item.price ? " (" + merchantPontyLogNumber(item.price) + " g)" : "") + (item.error ? " - " + item.error : "");
}

function merchantPontyLogItemsText(items, total) {
    var text = items.map(merchantPontyLogItemText).join(", ");
    return total > items.length ? text + ", +" + (total - items.length) + " more" : text;
}

/** "ok" (bought something), "warn", "error", "quiet" for runs; "event" / "warn" for events. */
function merchantPontyLogClass(entry) {
    if (entry.kind === "event") return entry.level === "warning" ? "warn" : "event";
    if (entry.outcome === "error" || entry.outcome === "interrupted" || (entry.failed && entry.failed.length)) return "error";
    if (entry.bought && entry.bought.length) return "ok";
    if (entry.outcome === "skipped" || (entry.unaffordable && entry.unaffordable.length) || entry.inventoryFull ||
        (entry.bank && (entry.bank.skipped || (entry.bank.trip && Number(entry.bank.needed) > Number(entry.bank.withdrew || 0))))) return "warn";
    return "quiet";
}

function merchantPontyLogSummary(entry) {
    if (entry.kind === "event") return entry.text;
    var count = Number(entry.count) || 1;
    if (entry.outcome === "error") return "Check failed: " + (entry.reason || "unknown error");
    if (entry.outcome === "interrupted") return "Check interrupted: " + (entry.reason || "merchant job stopped");
    if (entry.outcome === "skipped") return "Skipped: " + (entry.reason || "nothing to do");
    if (entry.bought && entry.bought.length) {
        return "Bought " + entry.bought.length + " listing" + (entry.bought.length === 1 ? "" : "s") + " for " +
            merchantPontyLogNumber(merchantPontyLogPaid(entry.bought)) + " gold (Ponty had " + entry.listings + ")";
    }
    if (entry.failed && entry.failed.length) {
        return "Could not buy " + entry.failed.length + " listing" + (entry.failed.length === 1 ? "" : "s") + " (Ponty had " + entry.listings + ")";
    }
    if (entry.wantedCount) {
        return entry.wantedCount + " of Ponty's " + entry.listings + " listing" + (entry.listings === 1 ? "" : "s") +
            " on the buy list, none bought";
    }
    return (count > 1 ? "Scanned " + count + " times" : "Scanned") + ": Ponty had " + entry.listings +
        " listing" + (entry.listings === 1 ? "" : "s") + ", none on the buy list";
}

/** Detail lines [label, text, css class] for a run. */
function merchantPontyLogDetails(entry) {
    var lines = [];
    if (entry.kind !== "run") return lines;
    if (entry.bought.length) lines.push(["Bought", merchantPontyLogItemsText(entry.bought, entry.bought.length), "ok"]);
    if (entry.failed.length) lines.push(["Failed", merchantPontyLogItemsText(entry.failed, entry.failed.length), "error"]);
    if (entry.unaffordable.length) lines.push(["Not affordable", merchantPontyLogItemsText(entry.unaffordable, entry.unaffordable.length), "warn"]);
    if (entry.skipped && entry.skipped.length) lines.push(["Left (limits)", merchantPontyLogItemsText(entry.skipped, entry.skipped.length), ""]);
    if (entry.inventoryFull) lines.push(["Inventory", "full - nothing more could be bought", "warn"]);
    if (!entry.bought.length && !entry.failed.length && !entry.unaffordable.length && entry.wanted.length) {
        lines.push(["On the buy list", merchantPontyLogItemsText(entry.wanted, entry.wantedCount), ""]);
    }
    if (entry.bank) {
        var bank = entry.bank, text;
        if (bank.trip) {
            text = "went to the bank for " + merchantPontyLogNumber(bank.needed) + " gold; the bank had " + merchantPontyLogNumber(bank.bankGold) +
                ", withdrew " + merchantPontyLogNumber(bank.withdrew || 0);
        } else if (bank.skipped === "cooldown") {
            text = "needed " + merchantPontyLogNumber(bank.needed) + " more gold; no trip (the bank was short on the last trip, retrying later)";
        } else if (bank.skipped === "disabled") {
            text = "needed " + merchantPontyLogNumber(bank.needed) + " more gold; bank use is disabled in the configuration";
        } else {
            text = "needed " + merchantPontyLogNumber(bank.needed) + " more gold";
        }
        lines.push(["Bank", text, Number(bank.withdrew) > 0 ? "" : "warn"]);
    }
    if (entry.goldBefore !== undefined && entry.goldAfter !== undefined && entry.goldBefore !== entry.goldAfter) {
        lines.push(["Gold", merchantPontyLogNumber(entry.goldBefore) + " -> " + merchantPontyLogNumber(entry.goldAfter), ""]);
    }
    return lines;
}

function merchantPontyLogSourceLabel(entry) {
    if (entry.kind === "event") return "sweep";
    return entry.source === "sweep (manual)" ? "manual sweep" : (entry.source || "auto");
}

/** Errors, skips, and checks where something on the list could not be bought (even if other listings were). */
function merchantPontyLogHasProblem(entry) {
    var kind = merchantPontyLogClass(entry);
    return kind === "error" || kind === "warn" || (entry.kind === "run" && (entry.unaffordable.length > 0 || entry.failed.length > 0 || entry.inventoryFull));
}

function merchantPontyLogFilterMatches(entry) {
    if (merchantPontyLogFilter === "bought") return entry.kind === "run" && entry.bought.length > 0;
    if (merchantPontyLogFilter === "problems") return merchantPontyLogHasProblem(entry);
    if (merchantPontyLogFilter === "sweeps") return entry.kind === "event" || /sweep/.test(entry.source || "");
    return true;
}

function merchantPontyLogTimeText(entry) {
    var count = Number(entry.count) || 1;
    if (entry.kind === "event" || count <= 1) return merchantPontyLogClock(entry.at, true);
    return merchantPontyLogClock(entry.at, false) + " - " + merchantPontyLogClock(entry.lastAt || entry.end, false).slice(6);
}

function merchantPontyLogStatsText(entries) {
    var checks = 0, bought = 0, spent = 0, problems = 0;
    entries.forEach(function (entry) {
        if (entry.kind !== "run") return;
        checks += Number(entry.count) || 1;
        bought += entry.bought.length;
        spent += merchantPontyLogPaid(entry.bought);
        if (merchantPontyLogClass(entry) === "error") problems++;
    });
    return checks + " check" + (checks === 1 ? "" : "s") + " logged, " + bought + " listing" + (bought === 1 ? "" : "s") +
        " bought for " + merchantPontyLogNumber(spent) + " gold" + (problems ? ", " + problems + " with errors" : "");
}

function merchantPontyLogRowsHtml(entries) {
    var shown = entries.filter(merchantPontyLogFilterMatches).reverse();
    if (!shown.length) {
        return "<div class='m3-plog-empty'>" + (entries.length ? "No entries match this filter." :
            "Nothing logged yet. Every Ponty check adds an entry here (checks that see the same thing are folded into one).") + "</div>";
    }
    return shown.map(function (entry) {
        var kind = merchantPontyLogClass(entry);
        var count = Number(entry.count) || 1;
        var head = "<span class='m3-plog-time'>" + merchantEscape(merchantPontyLogTimeText(entry)) + "</span>" +
            "<span class='m3-plog-tag'>" + merchantEscape(merchantPontyLogSourceLabel(entry)) + "</span>" +
            (entry.server ? "<span class='m3-plog-server'>" + merchantEscape(entry.server) + "</span>" : "") +
            (count > 1 ? "<span class='m3-plog-count'>x" + count + "</span>" : "");
        var details = merchantPontyLogDetails(entry).map(function (line) {
            return "<div class='m3-plog-line" + (line[2] ? " m3-plog-" + line[2] : "") + "'><b>" + merchantEscape(line[0]) + ":</b> " +
                merchantEscape(line[1]) + "</div>";
        }).join("");
        return "<div class='m3-plog-row m3-plog-row-" + kind + "'><div class='m3-plog-head'>" + head + "</div>" +
            "<div class='m3-plog-main'>" + merchantEscape(merchantPontyLogSummary(entry)) + "</div>" + details + "</div>";
    }).join("");
}

function merchantPontyLogViewCss() {
    return "<style>#merchant_v3_ponty_content .m3-plog{padding:10px 12px;color:#d7d9e8;font:11px 'Courier New',monospace}" +
        ".m3-plog-bar{display:flex;gap:6px;align-items:center;margin-bottom:6px}" +
        ".m3-plog-bar select{flex:1;min-width:0;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:5px;font:10px 'Courier New',monospace}" +
        ".m3-plog-btn{background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:5px 9px;cursor:pointer;font:600 10px 'Courier New',monospace;white-space:nowrap}" +
        ".m3-plog-btn.m3-plog-danger{color:#ffb0b0;border-color:#8a5252}" +
        ".m3-plog-stats{color:#777b93;font-size:9px;line-height:1.4;margin:0 0 7px}" +
        ".m3-plog-row{border:1px solid #343752;border-left-width:3px;border-radius:4px;background:#101121;padding:6px 8px;margin-bottom:6px}" +
        ".m3-plog-row-ok{border-left-color:#66dd66}.m3-plog-row-error{border-left-color:#ff8a8a}.m3-plog-row-warn{border-left-color:#f0c766}" +
        ".m3-plog-row-event{border-left-color:#a56dcc}.m3-plog-row-quiet{border-left-color:#444861}" +
        ".m3-plog-head{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:2px;color:#9a9db3;font-size:9px}" +
        ".m3-plog-time{color:#f0f1fa}.m3-plog-tag,.m3-plog-server,.m3-plog-count{border:1px solid #444861;border-radius:3px;padding:0 4px}" +
        ".m3-plog-server{color:#e6c9ff;border-color:#a56dcc}.m3-plog-count{color:#f0c766;border-color:#8a7440}" +
        ".m3-plog-main{color:#f0f1fa;line-height:1.35}.m3-plog-row-quiet .m3-plog-main{color:#9a9db3}" +
        ".m3-plog-line{color:#b9bbd0;font-size:10px;line-height:1.4;margin-top:2px;word-break:break-word}.m3-plog-line b{color:#9a9db3;font-weight:600}" +
        ".m3-plog-line.m3-plog-ok{color:#8fe08f}.m3-plog-line.m3-plog-error{color:#ffb0b0}.m3-plog-line.m3-plog-warn{color:#f0d488}" +
        ".m3-plog-empty{padding:10px;color:#777b93;font-size:10px}.m3-plog-status{margin-top:4px;color:#66dd66;font-size:10px;min-height:14px}</style>";
}

function merchantPontyLogFilterOptions() {
    return [["all", "All entries"], ["bought", "Bought something"], ["problems", "Problems and skips"], ["sweeps", "Server sweeps"]].map(function (option) {
        return "<option value='" + option[0] + "'" + (merchantPontyLogFilter === option[0] ? " selected" : "") + ">" + option[1] + "</option>";
    }).join("");
}

function merchantPontyLogStatus(text, ok) {
    parent.$("#m3_plog_status").css("color", ok === false ? "#ff8a8a" : "#66dd66").text(text || "");
}

/** Re-draws the stats line and the entries when the stored log (or the filter) changed since the last draw. */
function merchantPontyLogRefreshRows(force) {
    var rows = parent.$("#m3_plog_rows");
    if (!rows.length) return;
    var entries = merchantPontyLogRead();
    var last = entries[entries.length - 1];
    var signature = merchantPontyLogFilter + "|" + entries.length + "|" + (last ? last.at + "|" + (last.count || 1) + "|" + last.lastAt : "");
    if (!force && signature === merchantPontyLogRenderedSignature) return;
    merchantPontyLogRenderedSignature = signature;
    parent.$("#m3_plog_stats").text(merchantPontyLogStatsText(entries));
    rows.html(merchantPontyLogRowsHtml(entries));
}

function merchantPontyLogText() {
    var entries = merchantPontyLogRead();
    var lines = ["Ponty log - " + entries.length + " entries, exported " + new Date().toISOString(), merchantPontyLogStatsText(entries), ""];
    entries.forEach(function (entry) {
        var count = Number(entry.count) || 1;
        lines.push(merchantPontyLogClock(entry.at, true) + (count > 1 ? " - " + merchantPontyLogClock(entry.lastAt || entry.end, true) : "") +
            "  [" + merchantPontyLogSourceLabel(entry) + "]" + (entry.server ? "  " + entry.server : "") +
            (count > 1 ? "  x" + count : "") + "  " + merchantPontyLogSummary(entry));
        merchantPontyLogDetails(entry).forEach(function (line) { lines.push("    " + line[0] + ": " + line[1]); });
    });
    return lines.join("\n");
}

function merchantPontyLogCopy() {
    var text = merchantPontyLogText();
    merchantV3CopyText(text).then(function () {
        merchantV3HideIoBox("m3_ponty");
        merchantPontyLogStatus("Ponty log copied to the clipboard.", true);
    }, function () {
        merchantV3ShowIoBox("m3_ponty", "export", text, "Ponty log");
        merchantPontyLogStatus("Clipboard blocked; copy the log from the box at the bottom.", false);
    });
}

function merchantPontyLogCancelClear() {
    merchantPontyLogClearGeneration++;
    if (merchantPontyLogClearTimer !== null) merchantClearTimeout(merchantPontyLogClearTimer);
    merchantPontyLogClearTimer = null;
    merchantPontyLogClearArmedAt = 0;
}

/** Two clicks within four seconds clear the log (no browser confirm dialog). */
function merchantPontyLogClearClicked() {
    var button = parent.$("#m3_plog_clear");
    if (!merchantPontyLogClearArmedAt || Date.now() - merchantPontyLogClearArmedAt > 4000) {
        merchantPontyLogCancelClear();
        merchantPontyLogClearArmedAt = Date.now();
        var generation = merchantPontyLogClearGeneration;
        button.text("CLICK AGAIN TO CLEAR");
        merchantPontyLogClearTimer = merchantTimeout(function () {
            if (generation !== merchantPontyLogClearGeneration) return;
            merchantPontyLogClearTimer = null;
            merchantPontyLogClearArmedAt = 0;
            button.text("CLEAR");
        }, 4000);
        return;
    }
    merchantPontyLogCancelClear();
    button.text("CLEAR");
    merchantPontyLogClear();
    merchantPontyLogRefreshRows(true);
    merchantPontyLogStatus("Ponty log cleared.", true);
}

/** Fills `container` (a jQuery element) with the log view and wires its controls. */
function merchantPontyLogRenderView(container) {
    merchantPontyLogRenderedSignature = "";
    merchantPontyLogCancelClear();
    container.html(merchantPontyLogViewCss() +
        "<div class='m3-plog'><div class='m3-plog-bar'><select id='m3_plog_filter'>" + merchantPontyLogFilterOptions() + "</select>" +
        "<button id='m3_plog_copy' class='m3-plog-btn' title='Copy the whole log as text'>COPY</button>" +
        "<button id='m3_plog_clear' class='m3-plog-btn m3-plog-danger' title='Delete every stored Ponty log entry'>CLEAR</button></div>" +
        "<div id='m3_plog_stats' class='m3-plog-stats'></div><div id='m3_plog_rows'></div><div id='m3_plog_status' class='m3-plog-status'></div></div>");
    parent.$("#m3_plog_filter").on("change", function () {
        merchantPontyLogFilter = parent.$(this).val() || "all";
        merchantPontyLogRefreshRows(true);
    });
    parent.$("#m3_plog_copy").on("click", merchantPontyLogCopy);
    parent.$("#m3_plog_clear").on("click", merchantPontyLogClearClicked);
    merchantPontyLogRefreshRows(true);
}

var merchantPontySearch = "";
var merchantPontyDraft = null;
var merchantPontyDraftScanAll = false;

function merchantPontyEnsureConfig() {
    if (!MERCHANT_CONFIG.ponty) MERCHANT_CONFIG.ponty = {};
    if (!Array.isArray(MERCHANT_CONFIG.ponty.items)) MERCHANT_CONFIG.ponty.items = [];
    if (typeof MERCHANT_CONFIG.ponty.scanAllServers !== "boolean") MERCHANT_CONFIG.ponty.scanAllServers = false;
    MERCHANT_CONFIG.ponty.items = MERCHANT_CONFIG.ponty.items.filter(function (name, index, items) {
        return typeof name === "string" && name && items.indexOf(name) === index;
    });
}

function merchantPontyKnownName(name) {
    return !!(name && G.items && G.items[name]);
}

function merchantPontyAllNames() {
    return Object.keys(G.items || {}).sort(merchantV3ItemCompare);
}

function merchantPontySelectedNames() {
    merchantPontyEnsureConfig();
    var selected = merchantPontyDraft || {};
    return Object.keys(selected).filter(function (name) { return !!selected[name]; }).sort(merchantV3ItemCompare);
}

function merchantPontyDraftSelected(name) {
    merchantPontyEnsureConfig();
    return merchantPontyDraft ? !!merchantPontyDraft[name] : MERCHANT_CONFIG.ponty.items.indexOf(name) !== -1;
}

function merchantPontySelectedCount() {
    return merchantPontySelectedNames().length;
}

function merchantPontyItemLabel(name) {
    return merchantPontyKnownName(name) ? merchantV3ItemLabel(name) : name;
}

function merchantPontyItemMode(name) {
    var def = G.items && G.items[name];
    if (!def) return "not found in current client data";
    return "buy every listing and keep it";
}

function merchantPontyRender() {
    var selected = merchantPontySelectedNames();
    var options = merchantPontyAllNames().map(function (name) {
        var label = merchantPontyItemLabel(name);
        return "<option value='" + merchantEscape(name) + "'>" + merchantEscape(label) + " [" + merchantEscape(name) + "]" +
            (merchantPontyDraftSelected(name) ? " (already added)" : "") + "</option>";
    }).join("");
    var rows = selected.map(function (name) {
        return "<div class='m3-ponty-selected-row'><div class='m3-ponty-selected-copy'><span class='m3-ponty-name'>" +
            merchantEscape(merchantPontyItemLabel(name)) + "</span><small class='m3-ponty-id'>[" + merchantEscape(name) + "] &mdash; " +
            merchantEscape(merchantPontyItemMode(name)) + "</small></div><button class='m3-ponty-remove' data-name='" +
            merchantEscape(name) + "'>REMOVE</button></div>";
    }).join("");
    parent.$("#merchant_v3_ponty_content").html(
         "<style>#merchant_v3_ponty_content *{box-sizing:border-box}.m3-ponty-body{padding:12px;color:#d7d9e8;font:11px 'Courier New',monospace}.m3-ponty-help{color:#777b93;font-size:9px;line-height:1.4;margin:0 0 9px}.m3-ponty-scan{display:flex;align-items:flex-start;gap:6px;color:#d7d9e8;font-size:10px;line-height:1.35;margin:0 0 9px}.m3-ponty-scan input{accent-color:#a56dcc;margin-top:1px}.m3-ponty-search{width:100%;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:6px;font:11px 'Courier New',monospace;margin-bottom:6px}.m3-ponty-picker{display:flex;gap:6px;align-items:center}.m3-ponty-picker select{flex:1;min-width:0;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:6px;font:10px 'Courier New',monospace}.m3-ponty-add,.m3-ponty-remove{background:#30264a;color:#e6c9ff;border:1px solid #a56dcc;border-radius:4px;padding:6px 9px;cursor:pointer;font:600 10px 'Courier New',monospace;white-space:nowrap}.m3-ponty-remove{background:#17182a;color:#ffb0b0;border-color:#8a5252;padding:4px 7px}.m3-ponty-count{color:#d7d9e8;font-size:10px;margin:9px 0 5px}.m3-ponty-list{border:1px solid #343752;border-radius:4px;background:#101121;max-height:38vh;overflow-y:auto}.m3-ponty-selected-row{display:flex;align-items:center;gap:8px;border-bottom:1px solid #24263a;padding:7px 8px}.m3-ponty-selected-row:last-child{border-bottom:0}.m3-ponty-selected-copy{flex:1;min-width:0}.m3-ponty-name{color:#f0f1fa}.m3-ponty-id{display:block;color:#777b93;font-size:8px;margin-top:2px}.m3-ponty-empty{padding:10px;color:#777b93;font-size:10px}</style>" +
         "<div class='m3-ponty-body'><div class='m3-ponty-help'>Choose an item from the combo box and click ADD ITEM. The chooser includes every item in the client data, including anniversary gifts and cakes. Ponty checks only the saved items below and buys every listing of them, whatever the price, and keeps what it buys. If the merchant is short of gold, it withdraws the difference from the bank first. While home and idle in town, Ponty checks every 60 seconds.</div>" +
         "<label class='m3-ponty-scan'><input id='m3_ponty_scan_all' type='checkbox' " + (merchantPontyDraftScanAll ? "checked" : "") + "> Check Ponty on every server, then return to the home server</label>" +
         "<input id='m3_ponty_search' class='m3-ponty-search' type='search' placeholder='Filter the item chooser by name or ID' value='" + merchantEscape(merchantPontySearch) + "'>" +
        "<div class='m3-ponty-picker'><select id='m3_ponty_add_item'><option value=''>Choose an item to add...</option>" + options +
        "</select><button id='m3_ponty_add' class='m3-ponty-add'>ADD ITEM</button></div>" +
        "<div class='m3-ponty-count'><span id='m3_ponty_count'>" + selected.length + " selected</span></div>" +
        "<div class='m3-ponty-list'>" + (rows || "<div class='m3-ponty-empty'>No Ponty items added yet.</div>") + "</div></div>");
    merchantPontyApplySearch();
}

function merchantPontyApplySearch() {
    var search = String(merchantPontySearch || "").trim().toLowerCase();
    parent.$("#m3_ponty_add_item option").each(function () {
        if (!this.value) { this.hidden = false; return; }
        var haystack = String(parent.$(this).text() || "").toLowerCase();
        this.hidden = !!search && haystack.indexOf(search) === -1;
    });
}

function merchantPontyBind() {
    parent.$("#m3_ponty_add").on("click", function () {
        var name = parent.$("#m3_ponty_add_item").val();
        if (!merchantPontyKnownName(name)) return;
        if (!merchantPontyDraft) merchantPontyOpenDraft();
        merchantPontyDraft[name] = true;
        parent.$("#m3_ponty_add_item").val("");
        merchantPontyRender();
        merchantPontyBind();
    });
    parent.$(".m3-ponty-remove").on("click", function () {
        var name = parent.$(this).attr("data-name");
        if (merchantPontyDraft && name) merchantPontyDraft[name] = false;
        merchantPontyRender();
        merchantPontyBind();
    });
    parent.$("#m3_ponty_search").on("input", function () {
        merchantPontySearch = parent.$(this).val() || "";
        merchantPontyApplySearch();
    });
    parent.$("#m3_ponty_scan_all").on("change", function () {
        merchantPontyDraftScanAll = parent.$(this).is(":checked");
    });
}

function merchantPontyOpenDraft() {
    merchantPontyEnsureConfig();
    merchantPontyDraft = {};
    MERCHANT_CONFIG.ponty.items.forEach(function (name) { merchantPontyDraft[name] = true; });
    merchantPontyDraftScanAll = MERCHANT_CONFIG.ponty.scanAllServers === true;
}

function merchantPontyApply() {
    merchantPontyEnsureConfig();
    var selected = merchantPontySelectedNames().filter(merchantPontyKnownName);
    var removedUnknown = merchantPontySelectedCount() - selected.length;
    MERCHANT_CONFIG.ponty.items = selected;
    MERCHANT_CONFIG.ponty.scanAllServers = !!merchantPontyDraftScanAll;
    merchantPontyDraft = null;
    saveMerchantV3Settings();
    merchantPontyOpenDraft();
    merchantPontyRender();
    merchantPontyBind();
    parent.$("#m3_ponty_status").css("color", "#66dd66").text("Saved " + selected.length + " Ponty item" + (selected.length === 1 ? "" : "s") +
        (removedUnknown ? " (" + removedUnknown + " unavailable item" + (removedUnknown === 1 ? "" : "s") + " removed)" : "") +
        ". All-server sweep " + (MERCHANT_CONFIG.ponty.scanAllServers ? "enabled" : "disabled") + ".").show();
    merchantActivity("system", "Ponty item buy list and server-sweep setting applied and saved.", "success");
}

var MERCHANT_PONTY_EXPORT_TYPE = "adventureland-merchant-ponty-items";

function merchantPontyExportData() {
    merchantPontyEnsureConfig();
    return { type: MERCHANT_PONTY_EXPORT_TYPE, version: 1, exportedAt: new Date().toISOString(), items: MERCHANT_CONFIG.ponty.items.slice().sort(merchantV3ItemCompare) };
}

function merchantPontyExport() {
    var text = JSON.stringify(merchantPontyExportData(), null, 2);
    merchantV3CopyText(text).then(function () {
        merchantV3HideIoBox("m3_ponty");
        parent.$("#m3_ponty_status").css("color", "#66dd66").text("Ponty item list copied to the clipboard.").show();
    }, function () {
        merchantV3ShowIoBox("m3_ponty", "export", text, "Ponty item settings");
        parent.$("#m3_ponty_status").css("color", "#ff8a8a").text("Clipboard blocked; copy the export below.").show();
    });
}

function merchantPontyParseImport(text) {
    var data;
    try { data = JSON.parse(String(text || "").trim()); }
    catch (_) { return { error: "That text is not valid JSON." }; }
    var source = Array.isArray(data) ? data : data && data.items;
    if (!Array.isArray(source)) return { error: "That JSON does not contain a Ponty item list." };
    var accepted = {}, skipped = 0;
    source.forEach(function (name) {
        name = String(name || "").trim();
        if (merchantPontyKnownName(name)) accepted[name] = true;
        else skipped++;
    });
    return { items: Object.keys(accepted).sort(merchantV3ItemCompare), skipped: skipped };
}

function merchantPontyImportText(text) {
    var parsed = merchantPontyParseImport(text);
    if (parsed.error) {
        parent.$("#m3_ponty_status").css("color", "#ff8a8a").text(parsed.error).show();
        return false;
    }
    MERCHANT_CONFIG.ponty.items = parsed.items;
    merchantPontyDraft = null;
    saveMerchantV3Settings();
    merchantV3HideIoBox("m3_ponty");
    merchantPontyOpenDraft();
    merchantPontyRender();
    merchantPontyBind();
    parent.$("#m3_ponty_status").css("color", "#66dd66").text("Imported " + parsed.items.length + " item" + (parsed.items.length === 1 ? "" : "s") +
        " and saved" + (parsed.skipped ? " (" + parsed.skipped + " skipped)" : "") + ".").show();
    merchantActivity("system", "Ponty item buy list imported and saved.", "success");
    return true;
}

var merchantPontyView = "items";
var merchantPontyLogTimer = null;

function merchantPontyLogAvailable() {
    return typeof merchantPontyLogRenderView === "function" && typeof merchantPontyLogRefreshRows === "function";
}

function merchantPontyStopLogRefresh() {
    merchantPontyLogCancelClear();
    if (merchantPontyLogTimer !== null) {
        merchantClearInterval(merchantPontyLogTimer);
        merchantPontyLogTimer = null;
    }
}

/** Switches the window between the item chooser ("items") and the Ponty log ("log"). Unsaved item edits are kept in the draft. */
function merchantPontyShowView(view) {
    var showLog = view === "log" && merchantPontyLogAvailable();
    merchantPontyView = showLog ? "log" : "items";
    merchantPontyStopLogRefresh();
    merchantV3HideIoBox("m3_ponty");
    parent.$("#m3_ponty_title").text(showLog ? "Merchant V3 Ponty Log" : "Merchant V3 Ponty Items");
    parent.$("#m3_ponty_log_btn").text(showLog ? "PONTY ITEMS" : "PONTY LOG");
    parent.$("#m3_ponty_footer").css("display", showLog ? "none" : "flex");
    parent.$("#merchant_v3_ponty_content").scrollTop(0);
    if (showLog) {
        merchantPontyLogRenderView(parent.$("#merchant_v3_ponty_content"));
        var refresh = function () {
            if (!parent.$("#merchant_v3_ponty_float").length) { merchantPontyStopLogRefresh(); return; }
            merchantPontyLogRefreshRows(false);
        };
        merchantPontyLogTimer = merchantInterval(refresh, 2000);
    } else {
        merchantPontyRender();
        merchantPontyBind();
    }
}

function openMerchantPontyPanel() {
    var existing = parent.$("#merchant_v3_ponty_float");
    if (existing.length) {
        merchantV3SaveWindowPosition("ponty", existing);
        merchantPontyStopLogRefresh();
        merchantPontyView = "items";
        existing.remove();
        merchantPontyDraft = null;
        merchantPontyDraftScanAll = false;
        return;
    }
    merchantPontyView = "items";
    parent.$("body").append("<div id='merchant_v3_ponty_float' style='position:fixed;top:115px;left:490px;z-index:" + alUiZIndex("dialog") + ";width:470px;max-width:calc(100vw - 30px);min-width:min(390px,calc(100vw - 30px));height:78vh;max-height:calc(100vh - 30px);min-height:min(300px,calc(100vh - 30px));resize:both;display:flex;flex-direction:column;overflow:hidden;background:#0d0d1a;border:2px solid #a56dcc;border-radius:10px;box-shadow:0 0 30px rgba(165,109,204,.25);font-family:\"Courier New\",monospace'><div class='merchant_v3_ponty_head' style='padding:8px 12px;cursor:move;color:#e6c9ff;font-size:15px;font-weight:bold;border-bottom:1px solid #343752;background:linear-gradient(135deg,#30264a,#0d0d1a);user-select:none;flex-shrink:0;display:flex;align-items:center;gap:8px'><span id='m3_ponty_title'>Merchant V3 Ponty Items</span><span style='margin-left:auto;display:flex;align-items:center;gap:12px'><button id='m3_ponty_log_btn' title='Show what the Ponty runs did (kept across restarts)' style='background:#30264a;color:#e6c9ff;border:1px solid #a56dcc;border-radius:4px;padding:3px 9px;cursor:pointer;font:600 10px \"Courier New\",monospace;white-space:nowrap'>PONTY LOG</button><span id='m3_ponty_x' style='color:#999;font-size:19px;cursor:pointer'>&times;</span></span></div><div id='merchant_v3_ponty_content' style='overflow-y:auto;flex:1;min-height:0'></div>" + merchantV3IoBoxHtml("m3_ponty") + "<div id='m3_ponty_footer' style='display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid #343752;background:#0d0d1a;flex-shrink:0'><button id='m3_apply_ponty' style='background:#30264a;color:#e6c9ff;border:1px solid #a56dcc;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace'>APPLY AND SAVE</button><button id='m3_close_ponty' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace'>CLOSE</button><button id='m3_export_ponty' title='Copy Ponty item settings to the clipboard' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace'>EXPORT</button><button id='m3_import_ponty' title='Load Ponty item settings from JSON on the clipboard' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:6px 12px;cursor:pointer;font:600 11px \"Courier New\",monospace'>IMPORT</button><span id='m3_ponty_status' style='display:none;flex:1 1 100%;color:#66dd66;font-size:10px;line-height:1.35'></span></div></div>");
    var panel = parent.$("#merchant_v3_ponty_float");
    merchantV3EnablePersistentDrag(panel, ".merchant_v3_ponty_head", "ponty");
    merchantPontySearch = "";
    merchantPontyOpenDraft();
    parent.$("#m3_ponty_x").on("click", openMerchantPontyPanel);
    parent.$("#m3_ponty_log_btn").on("click", function () { merchantPontyShowView(merchantPontyView === "log" ? "items" : "log"); });
    if (!merchantPontyLogAvailable()) parent.$("#m3_ponty_log_btn").hide();
    parent.$("#m3_apply_ponty").on("click", merchantPontyApply);
    parent.$("#m3_close_ponty").on("click", openMerchantPontyPanel);
    parent.$("#m3_export_ponty").on("click", merchantPontyExport);
    parent.$("#m3_import_ponty").on("click", function () {
        parent.$("#m3_ponty_status").css("color", "#d7d9e8").text("Reading clipboard...").show();
        merchantV3ReadClipboardText().then(merchantPontyImportText, function () {
            merchantV3ShowIoBox("m3_ponty", "import", "", "Ponty item settings");
            parent.$("#m3_ponty_status").css("color", "#ff8a8a").text("Clipboard read blocked; paste the JSON below.").show();
        });
    });
    merchantV3BindIoBox("m3_ponty", merchantPontyImportText);
    merchantPontyRender();
    merchantPontyBind();
}
