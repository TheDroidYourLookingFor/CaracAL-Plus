var TRIO_RUNTIME_HEADLESS = typeof game !== "undefined" &&
    (game.cli === true || game.html === false || character.bot === true);

var TRIO_RUNTIME_MODE = TRIO_RUNTIME_HEADLESS ? "headless" : "window";

function trioReloadCleanup() {
    return parent["__trioReloadCleanup_" + character.name];
}

function trioEnsureReloadCleanup() {
    var cleanup = trioReloadCleanup();
    if (!cleanup) {
        cleanup = { intervals: [], timeouts: [], listeners: [], socketListeners: [] };
        parent["__trioReloadCleanup_" + character.name] = cleanup;
    } else {
        cleanup.intervals = cleanup.intervals || [];
        cleanup.timeouts = cleanup.timeouts || [];
        cleanup.listeners = cleanup.listeners || [];
        cleanup.socketListeners = cleanup.socketListeners || [];
    }
    return cleanup;
}

function removeTrioCharacterListener(entry) {
    if (!entry || !character || !Array.isArray(character.listeners)) return;
    var event = entry.event || entry[0];
    var handler = entry.handler || entry[1];
    var id = entry.id || entry[2];
    character.listeners = character.listeners.filter(function (listener) {
        if (id && listener.id === id) return false;
        return !(handler && listener.event === event && listener.f === handler);
    });
}

(function trioResetPreviousReloadCleanup() {
    var cleanupKey = "__trioReloadCleanup_" + character.name;
    var previous = parent[cleanupKey];
    if (previous) {
        (previous.intervals || []).forEach(function (id) { try { clearInterval(id); } catch (_) { } });
        (previous.timeouts || []).forEach(function (id) { try { clearTimeout(id); } catch (_) { } });
        (previous.listeners || []).forEach(function (entry) { try { removeTrioCharacterListener(entry); } catch (_) { } });
        (previous.socketListeners || []).forEach(function (entry) {
            try { entry[0].off(entry[1], entry[2]); } catch (_) { }
        });
    }
    parent[cleanupKey] = { intervals: [], timeouts: [], listeners: [], socketListeners: [] };
})();

function trioInterval(fn, ms) {
    var id = alTrackInterval(fn, ms);
    if (id !== null) trioEnsureReloadCleanup().intervals.push(id);
    return id;
}

function trioTimeout(fn, ms) {
    var cleanup = trioEnsureReloadCleanup();
    var id = alTrackTimeout(function () {
        var index = cleanup.timeouts.indexOf(id);
        if (index !== -1) cleanup.timeouts.splice(index, 1);
        fn();
    }, ms);
    if (id !== null) cleanup.timeouts.push(id);
    return id;
}

/** Retires a tracked Trio timeout from both reload and lifecycle registries immediately. */
function trioClearTimeout(id) {
    if (id === null || id === undefined) return;
    var cleanup = trioReloadCleanup();
    if (cleanup && Array.isArray(cleanup.timeouts)) {
        var index = cleanup.timeouts.indexOf(id);
        if (index !== -1) cleanup.timeouts.splice(index, 1);
    }
    if (typeof alClearTimeout === "function") alClearTimeout(id);
    else if (typeof clearTimeout === "function") clearTimeout(id);
}

function trioOn(event, handler) {
    var listenerId = character.on(event, handler);
    trioEnsureReloadCleanup().listeners.push({ event: event, handler: handler, id: listenerId });
}

function trioSocketOn(event, handler) {
    var socket = parent && parent.socket;
    if (!socket || typeof socket.on !== "function") return;
    trioEnsureReloadCleanup().socketListeners.push([socket, event, handler]);
    socket.on(event, handler);
}

var TRIO_ACTIVITY_LIMIT = 500;

var trioActivitySequence = 0;

var TRIO_ACTIVITY_KEY = alStorageKey(character.name, "TrioBase", "activityLog");

function loadTrioActivityEntries() {
    var saved = alStorageRead(TRIO_ACTIVITY_KEY, null);
    var source = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.entries) ? saved.entries : []);
    var entries = [];
    source.forEach(function (entry) {
        if (!entry || typeof entry !== "object") return;
        var id = Number(entry.id);
        if (!isFinite(id) || id < 1) id = ++trioActivitySequence;
        trioActivitySequence = Math.max(trioActivitySequence, id);
        entries.push({
            id: id,
            at: Number(entry.at) || now(),
            category: String(entry.category || "system"),
            message: String(entry.message || ""),
            level: String(entry.level || "info")
        });
    });
    if (entries.length > TRIO_ACTIVITY_LIMIT) entries.splice(0, entries.length - TRIO_ACTIVITY_LIMIT);
    return entries;
}

/** Under CaracAL+ only the new line goes out; the server keeps the log. */
function persistTrioActivityEntries() {
    if (alNativeRecords()) {
        var line = trioActivityEntries[trioActivityEntries.length - 1];
        return parent.caracalNative.log("trio", line.at, line.category, line.message, line.level);
    }
    alStorageWrite(TRIO_ACTIVITY_KEY, { version: 1, entries: trioActivityEntries });
}

var trioActivityEntries = loadTrioActivityEntries();

var lastTrioWaitLog = "";

var lastTrioWaitLogAt = 0;

var lastTrioWaitReasonAt = 0;

var lastTrioWaitReasonKey = "";

var lastTrioWaitReasonText = "";

var trioLogRefreshTimer = null;

var trioLogRefreshPending = false;

var _lastTrioMessage = null;

var _lastTrioMessageAt = 0;

var _lastTrioStopKey = null;

var _lastTrioStopAt = 0;

var _dashboardDirty = true;

var TRIO_MESSAGE_DEBOUNCE_MS = 500;

var TRIO_STOP_DEBOUNCE_MS = 500;

function trioActivity(category, message, level) {
    trioActivityEntries.push({
        id: ++trioActivitySequence,
        at: now(),
        category: category || "system",
        message: String(message || ""),
        level: level || "info"
    });
    _dashboardDirty = true;
    if (trioActivityEntries.length > TRIO_ACTIVITY_LIMIT) {
        trioActivityEntries.splice(0, trioActivityEntries.length - TRIO_ACTIVITY_LIMIT);
    }
    persistTrioActivityEntries();
    try {
        if (typeof scheduleTrioLogRefresh === "function") scheduleTrioLogRefresh();
    } catch (_) {

    }
}

function trioLogWait(reason) {
    var timestamp = now();
    if (reason !== lastTrioWaitLog || timestamp - lastTrioWaitLogAt > 10000) {
        trioActivity("targeting", reason, "warning");
        lastTrioWaitLog = reason;
        lastTrioWaitLogAt = timestamp;
    }
}

function trioSetMessage(message, color) {
    var text = String(message || "");
    var timestamp = now();
    if (_lastTrioMessage === text && timestamp - _lastTrioMessageAt < TRIO_MESSAGE_DEBOUNCE_MS) return false;
    _lastTrioMessage = text;
    _lastTrioMessageAt = timestamp;
    set_message(message, color);
    return true;
}

function trioStop(action, second) {
    var timestamp = now();
    var key = String(action || "") + ":" + (second ? "1" : "0");
    if (_lastTrioStopKey === key && timestamp - _lastTrioStopAt < TRIO_STOP_DEBOUNCE_MS) return null;
    _lastTrioStopKey = key;
    _lastTrioStopAt = timestamp;
    return stop(action, second);
}

function scheduleTrioLogRefresh() {
    if (typeof trioLogPanel === "undefined" || !trioLogPanel) return;
    if (trioLogRefreshPending) return;
    trioLogRefreshPending = true;
    trioLogRefreshTimer = trioTimeout(function () {
        trioLogRefreshTimer = null;
        trioLogRefreshPending = false;
        try {
            if (typeof refreshTrioLogList === "function") refreshTrioLogList();
        } catch (_) {

        }
    }, 1500);
}
