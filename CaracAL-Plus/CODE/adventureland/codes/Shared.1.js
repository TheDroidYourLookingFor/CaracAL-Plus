var AL_MODULAR_ARCHITECTURE_VERSION = "1";

var AL_NATIVE_MODAL_Z_INDEX = 9000;
var AL_CUSTOM_UI_Z_INDEX = {
    panel: 7000,
    dialog: 8000,
    dialogRaised: 8100,
    overlay: 8800,
    overlayBackdrop: 8790,
    dynamicBase: 8200,
    dynamicMax: 8890
};
var AL_CUSTOM_UI_DYNAMIC_Z_INDEX = AL_CUSTOM_UI_Z_INDEX.dynamicBase;

function alUiZIndex(layer) {
    return AL_CUSTOM_UI_Z_INDEX[layer] || AL_CUSTOM_UI_Z_INDEX.panel;
}

function alUiNextZIndex() {
    AL_CUSTOM_UI_DYNAMIC_Z_INDEX++;
    if (AL_CUSTOM_UI_DYNAMIC_Z_INDEX >= AL_CUSTOM_UI_Z_INDEX.dynamicMax) {
        AL_CUSTOM_UI_DYNAMIC_Z_INDEX = AL_CUSTOM_UI_Z_INDEX.dynamicBase + 1;
    }
    return AL_CUSTOM_UI_DYNAMIC_Z_INDEX;
}

var AL_LIFECYCLE_CHARACTER = typeof character !== "undefined" && character && character.name ? character.name : "unknown";
var AL_LIFECYCLE_KEY = "__adventureLandLifecycle_v1_" + AL_LIFECYCLE_CHARACTER;

function alLifecycleRemove(list, value) {
    if (!Array.isArray(list)) return;
    var index = list.indexOf(value);
    if (index !== -1) list.splice(index, 1);
}

function alLifecycleStopState(state) {
    if (!state || state.stopped) return;
    state.stopped = true;
    if (state.stopResolve) {
        var resolve = state.stopResolve;
        state.stopResolve = null;
        resolve();
    }
    (state.watches || []).slice().forEach(function (stop) { stop(); });
    state.watches = [];
    (state.intervals || []).forEach(function (id) { try { clearInterval(id); } catch (_) { } });
    (state.timeouts || []).forEach(function (id) { try { clearTimeout(id); } catch (_) { } });
    (state.frames || []).forEach(function (entry) {
        try {
            if (entry.kind === "frame" && entry.window && entry.window.cancelAnimationFrame) {
                entry.window.cancelAnimationFrame(entry.id);
            } else {
                clearTimeout(entry.id);
            }
        } catch (_) { }
    });
    (state.cleanups || []).slice().reverse().forEach(function (cleanup) {
        try { cleanup(); } catch (_) { }
    });
    state.intervals = [];
    state.timeouts = [];
    state.frames = [];
    state.cleanups = [];
}

function alLifecycleStart() {
    if (typeof parent === "undefined") return { version: 1, stopped: false, intervals: [], timeouts: [], frames: [], cleanups: [] };
    var previous = parent[AL_LIFECYCLE_KEY];
    if (previous) alLifecycleStopState(previous);
    var state = {
        version: 1,
        stopped: false,
        intervals: [],
        timeouts: [],
        frames: [],
        cleanups: [],
        stopPromise: null,
        stopResolve: null
    };
    parent[AL_LIFECYCLE_KEY] = state;
    return state;
}

var AL_LIFECYCLE_STATE = alLifecycleStart();

function alLifecycleState() {
    if (typeof parent !== "undefined" && parent[AL_LIFECYCLE_KEY]) return parent[AL_LIFECYCLE_KEY];
    return AL_LIFECYCLE_STATE;
}

function alIsStopped() {
    var state = alLifecycleState();
    return !!(state && state.stopped);
}

function alTrackTimeout(fn, ms) {
    var state = alLifecycleState();
    if (!state || state.stopped || typeof setTimeout !== "function") return null;
    var id = setTimeout(function () {
        alLifecycleRemove(state.timeouts, id);
        if (state.stopped) return;
        fn();
    }, ms);
    state.timeouts.push(id);
    return id;
}

function alTrackInterval(fn, ms) {
    var state = alLifecycleState();
    if (!state || state.stopped || typeof setInterval !== "function") return null;
    var id = setInterval(function () {
        if (!state.stopped) fn();
    }, ms);
    state.intervals.push(id);
    return id;
}

function alClearTimeout(id) {
    var state = alLifecycleState();
    alLifecycleRemove(state && state.timeouts, id);
    if (typeof clearTimeout === "function") clearTimeout(id);
}

function alClearInterval(id) {
    var state = alLifecycleState();
    alLifecycleRemove(state && state.intervals, id);
    if (typeof clearInterval === "function") clearInterval(id);
}

function alTrackAnimationFrame(fn) {
    var state = alLifecycleState();
    if (!state || state.stopped) return null;
    var win = typeof parent !== "undefined" && parent.window ? parent.window : null;
    if (win && typeof win.requestAnimationFrame === "function") {
        var entry = { kind: "frame", id: null, window: win };
        entry.id = win.requestAnimationFrame(function () {
            alLifecycleRemove(state.frames, entry);
            if (!state.stopped) fn();
        });
        state.frames.push(entry);
        return entry;
    }
    var timeoutEntry = { kind: "timeout", id: null };
    var timeoutId = alTrackTimeout(function () {
        alLifecycleRemove(state.frames, timeoutEntry);
        fn();
    }, 0);
    if (timeoutId === null) return null;
    timeoutEntry.id = timeoutId;
    state.frames.push(timeoutEntry);
    return timeoutEntry;
}

function alCancelAnimationFrame(entry) {
    if (!entry) return;
    var state = alLifecycleState();
    alLifecycleRemove(state && state.frames, entry);
    try {
        if (entry.kind === "frame" && entry.window && entry.window.cancelAnimationFrame) {
            entry.window.cancelAnimationFrame(entry.id);
        } else {
            alClearTimeout(entry.id);
        }
    } catch (_) { }
}

function alRegisterCleanup(cleanup) {
    var state = alLifecycleState();
    if (!state || state.stopped || typeof cleanup !== "function") return false;
    state.cleanups.push(cleanup);
    return true;
}

function alLifecycleStoppedPromise() {
    var state = alLifecycleState();
    if (!state || state.stopped) return Promise.resolve();
    if (!state.stopPromise) {
        state.stopPromise = new Promise(function (resolve) { state.stopResolve = resolve; });
    }
    return state.stopPromise;
}

/** One operation's own notice that the scripts stop: `promise` rejects then, after `onStop`. Call `off` when the operation is over, so that nothing of it stays behind. */
function alLifecycleStopWatch(onStop) {
    var state = alLifecycleState(), stop;
    var promise = new Promise(function (_, reject) {
        stop = function () {
            try { if (onStop) onStop(); } catch (_) { }
            reject(alLifecycleAbortError());
        };
    });
    promise.catch(function () { });
    if (!state || state.stopped) stop();
    else (state.watches = state.watches || []).push(stop);
    return { promise: promise, off: function () { alLifecycleRemove(state && state.watches, stop); } };
}

function alLifecycleAbortError() {
    var error = new Error("Adventure Land script stopped");
    error.alStopped = true;
    return error;
}

function alStopLifecycle() {
    alLifecycleStopState(alLifecycleState());
}

(function installAdventureLandLifecycleDestroyHook() {
    var previousOnDestroy = typeof on_destroy === "function" ? on_destroy : null;
    on_destroy = function () {
        try {
            if (previousOnDestroy) previousOnDestroy();
        } finally {
            alStopLifecycle();
        }
    };
})();

function now() { return Date.now(); }
function ratio(current, maximum) { return maximum ? current / maximum : 0; }
function itemLevel(item) { return item && item.level ? item.level : 0; }

var AL_NPC_RANGE_SKIP_WALK = true;
var AL_NPC_RANGE_DEFAULT = 400;
var AL_NPC_RANGE_BY_ID = { secondhands: 500, merrit: 300, anniversary_baker: 300 };
var AL_NPC_RANGE_MARGIN = 50;

function alNpcLocation(target) {
    var location = target;
    if (typeof target === "string") {
        try { location = typeof find_npc === "function" ? find_npc(target) : null; } catch (_) { location = null; }
    }
    if (!location || typeof location !== "object") return null;
    if (!Number.isFinite(Number(location.x)) || !Number.isFinite(Number(location.y))) return null;
    return location;
}

/** Centre-to-centre distance from the character to an NPC id or a location such as find_npc(id); Infinity when it is on another map. */
function alNpcDistance(target) {
    var location = alNpcLocation(target);
    if (!location || typeof character === "undefined" || !character) return Infinity;
    var map = location.map || location.in;
    if (map && character.map && map !== character.map) return Infinity;
    if (location.in && character.in && location.in !== character.in) return Infinity;
    var x = Number(character.real_x !== undefined ? character.real_x : character.x);
    var y = Number(character.real_y !== undefined ? character.real_y : character.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return Infinity;
    return Math.hypot(x - Number(location.x), y - Number(location.y));
}

function alNpcInteractRange(npcId) {
    return (typeof npcId === "string" && AL_NPC_RANGE_BY_ID[npcId]) || AL_NPC_RANGE_DEFAULT;
}

/**
 * True when the character already stands close enough to the NPC to use it. target: an NPC id or a location such as find_npc(id);
 * npcId names the NPC (for its range) when target is a location.
 */
function alNpcInRange(target, npcId) {
    if (!AL_NPC_RANGE_SKIP_WALK) return false;
    if (typeof character === "undefined" || !character || character.rip) return false;
    var id = typeof target === "string" ? target : npcId;
    return alNpcDistance(target) <= alNpcInteractRange(id) - AL_NPC_RANGE_MARGIN;
}

/**
 * Resolves true when the NPC can be used from where the character stands (a walk that is still running is stopped first) and false
 * when the character still has to walk there.
 */
async function alNpcReady(target, npcId) {
    if (!alNpcInRange(target, npcId)) return false;
    var walking = !!character.moving || (typeof smart !== "undefined" && !!smart && !!smart.moving);
    if (!walking) return true;
    try {
        var stopped = stop();
        if (stopped && typeof stopped.then === "function") await Promise.race([stopped, sleep(1000)]);
    } catch (_) { }
    var deadline = now() + 1000;
    while (character.moving && now() < deadline) await sleep(50);
    return !character.moving && alNpcInRange(target, npcId);
}

/** Same as smart_move(find_npc(npcId)) (Trio and Rogue scripts), but only as far as needed to use the NPC. */
async function alGoToNpc(npcId) {
    if (await alNpcReady(npcId)) return { success: true, inRange: true };
    var destination = find_npc(npcId);
    if (destination && Number.isFinite(destination.x)) destination = Object.assign({}, destination, { within: alNpcInteractRange(npcId) - AL_NPC_RANGE_MARGIN - 2 });
    return typeof trioServiceTravel === "function" ? trioServiceTravel(destination) : smart_move(destination);
}

var AL_STORAGE_MANAGED_KEYS = {};
var AL_STORAGE_LEGACY_KEYS = {};
var AL_STORAGE_BRIDGE_INSTALLED = false;
var AL_DURABLE_STATE_MAX_BYTES = 262144;
var AL_DURABLE_STATE_RECORDS = {
    "CaracAL.Bank.v2": { schema: "CaracAL.Bank.v2", version: 2 },
    "CaracAL.Loot.v2": { schema: "CaracAL.Loot.v2", version: 2 },
    "CaracAL.Tracktrix.v1": { schema: "CaracAL.Tracktrix.v1", version: 1 },
    "CaracAL.Exchange.v1": { schema: "CaracAL.Exchange.v1", version: 1 },
    "CaracAL.TracktrixSnapshot.v1": { schema: "CaracAL.TracktrixSnapshot.v1", version: 1 }
};

var AL_TEAM_KEY = "droid_team_v1";
var alTeamCache = null;

/**
 * Who plays together: the merchant and up to three fighters of any class, the leader first. A Warrior leads when there
 * is one, otherwise the first of the list. A place nobody fills gets a name that no player can have.
 */
function alTeam() {
    if (alTeamCache) return alTeamCache;
    var above = typeof parent !== "undefined" && parent ? parent : {}, saved = null;
    try { saved = typeof get === "function" ? get(AL_TEAM_KEY) : null; } catch (_) { }
    saved = saved || {};
    var given = above.CARACAL_TEAM || (typeof CARACAL_TEAM !== "undefined" ? CARACAL_TEAM : null) || {};
    var roster = above.X && Array.isArray(above.X.characters) ? above.X.characters : [];
    var self = typeof character !== "undefined" && character ? character : {}, classes = {};
    roster.forEach(function (entry) { if (entry) classes[entry.name] = entry.type || entry.ctype; });
    Object.assign(classes, given.classes);
    if (self.name) classes[self.name] = self.ctype;
    function named(name) { return typeof name === "string" && name && name.indexOf("no-") !== 0 ? name : ""; }
    function best(ctype) {
        var found = roster.filter(function (entry) { return entry && (entry.type || entry.ctype) === ctype; })
            .sort(function (left, right) { return (Number(right.level) || 0) - (Number(left.level) || 0); })[0];
        return found ? found.name : self.ctype === ctype ? self.name : "";
    }
    var merchant = named(given.merchant) || named(saved.merchant) || !given.members && best("merchant") || "no-merchant";
    var members = given.members || saved.members || ["warrior", "priest", "ranger"].map(function (ctype) {
        return given[ctype] || saved[ctype] || best(ctype);
    });
    if (!given.members && !saved.members && self.ctype && self.ctype !== "merchant" && members.indexOf(self.name) === -1 && !members.some(named)) members.push(self.name);
    members = members.filter(function (name, index) { return named(name) && name !== merchant && members.indexOf(name) === index; }).slice(0, 3);
    function first(ctype) { return members.filter(function (name) { return classes[name] === ctype; })[0]; }
    var leader = first("warrior") || members[0] || "no-leader";
    members = members.filter(function (name) { return name !== leader; });
    var ranger = first("ranger");
    if (leader !== "no-leader") members.unshift(leader);
    var team = { merchant: merchant, members: members, leader: leader, healer: first("priest") || "no-healer", ranger: ranger || "no-ranger", classes: classes, loneWolf: given.loneWolf === true, groupHunt: given.groupHunt === true };
    if (given.members || saved.members || roster.length) alTeamCache = team;
    return team;
}

function alSetTeam(team) {
    set(AL_TEAM_KEY, team || null);
    alTeamCache = null;
    game_log("Team saved. Restart the CODE of every character.", "green");
    return alTeam();
}

/** A name without what all names of the team begin with, for short messages. */
function alShortName(name) {
    var names = alTeam().members.concat(alTeam().merchant).filter(function (other) { return other.indexOf("no-") !== 0; }), length = 0;
    if (!names.length) return String(name || "");
    while (length < names[0].length && names.every(function (other) { return other[length] === names[0][length]; })) length++;
    name = String(name || "");
    return length >= 3 && name.length > length && name.slice(0, length) === names[0].slice(0, length) ? name.slice(length) : name;
}

function alStorageToken(value) {
    var token = String(value === undefined || value === null ? "unknown" : value);
    return token.replace(/[^A-Za-z0-9_-]/g, "_");
}

function alStorageKey(characterName, moduleName, dataName, legacyKey) {
    var key = alStorageToken(characterName) + "." + alStorageToken(moduleName) + "." + alStorageToken(dataName);
    AL_STORAGE_MANAGED_KEYS[key] = true;
    if (legacyKey) {
        AL_STORAGE_LEGACY_KEYS[key] = Array.isArray(legacyKey) ? legacyKey.slice() : [legacyKey];
    }
    return key;
}

/**
 * Account-wide records deliberately omit the character segment.  Use the
 * three-part Module.Setting.Version form for data shared by every character,
 * such as the bank snapshot.  Legacy keys are migrated into the new direct
 * localStorage entry on first read just like character-scoped records.
 */
function alSharedStorageKey(moduleName, settingName, settingValue, legacyKey) {
    var key = alStorageToken(moduleName) + "." + alStorageToken(settingName) + "." + alStorageToken(settingValue);
    AL_STORAGE_MANAGED_KEYS[key] = true;
    if (legacyKey) {
        AL_STORAGE_LEGACY_KEYS[key] = Array.isArray(legacyKey) ? legacyKey.slice() : [legacyKey];
    }
    return key;
}

/** Versioned storage helper to ensure bounded payloads and explicit versioning */
function alVersionedStorageKey(characterName, moduleName, dataName, version, legacyKey) {
    var key = alStorageToken(characterName) + "." + alStorageToken(moduleName) + "." + alStorageToken(dataName) + ".v" + version;
    AL_STORAGE_MANAGED_KEYS[key] = true;
    if (legacyKey) {
        AL_STORAGE_LEGACY_KEYS[key] = Array.isArray(legacyKey) ? legacyKey.slice() : [legacyKey];
    }
    return key;
}

/** Account-wide versioned storage helper */
function alSharedVersionedStorageKey(moduleName, settingName, settingValue, version, legacyKey) {
    var key = alStorageToken(moduleName) + "." + alStorageToken(settingName) + "." + alStorageToken(settingValue) + ".v" + version;
    AL_STORAGE_MANAGED_KEYS[key] = true;
    if (legacyKey) {
        AL_STORAGE_LEGACY_KEYS[key] = Array.isArray(legacyKey) ? legacyKey.slice() : [legacyKey];
    }
    return key;
}

/**
 * These account-wide records are the durable, read-only state consumed by the
 * dashboard. Keep their key family explicit so arbitrary game/client data is
 * never accidentally promoted into a shared cache.
 */
function alRegisterDurableStateKeys() {
    Object.keys(AL_DURABLE_STATE_RECORDS).forEach(function (key) {
        AL_STORAGE_MANAGED_KEYS[key] = true;
    });
}

/** True under CaracAL+, which counts damage, XP, kills and loot itself and keeps the records and logs. The scripts do it only in the plain game. */
function alNativeRecords() {
    try { return !!(parent && parent.caracalNative && parent.caracalNative.records); } catch (_) { return false; }
}

/** Only the two Loot.v2 item maps can hold these numeric game currency counts. */
function alDurableStateContainsSecretKey(value, depth, seen, lootPath) {
    if (depth > 8) return true;
    if (!value || typeof value !== "object") return false;
    seen = seen || [];
    if (seen.indexOf(value) !== -1) return false;
    seen.push(value);
    var keys = Object.keys(value);
    for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (lootPath === "counts" && /^(?:funtoken|pvptoken|monstertoken|friendtoken)$/.test(key) &&
            Number.isSafeInteger(value[key]) && value[key] >= 0) continue;
        if (/(?:password|passwd|secret|token|credential|cookie|authorization|access[_-]?key|api[_-]?key|private[_-]?key|refresh[_-]?token|session[_-]?id)/i.test(keys[i])) {
            seen.pop();
            return true;
        }
        var childPath = lootPath === "root" && (key === "monthly" || key === "totals") ? "summary" :
            lootPath === "summary" && key === "items" ? "counts" : null;
        if (alDurableStateContainsSecretKey(value[key], depth + 1, seen, childPath)) {
            seen.pop();
            return true;
        }
    }
    seen.pop();
    return false;
}

function alDurableStatePayload(key, value) {
    var expected = AL_DURABLE_STATE_RECORDS[key];
    if (!expected || !value || typeof value !== "object" || Array.isArray(value)) return null;
    if (value.schema !== expected.schema || Number(value.version) !== expected.version) return null;
    if (alDurableStateContainsSecretKey(value, 0, [], key === "CaracAL.Loot.v2" ? "root" : null)) return null;
    var serialized;
    try { serialized = JSON.stringify(value); } catch (_) { return null; }
    if (typeof serialized !== "string" || serialized.length > AL_DURABLE_STATE_MAX_BYTES) return null;
    return serialized;
}

alRegisterDurableStateKeys();

/** Helper to read versioned data with automatic migration */
function alReadVersionedStorage(key, version, fallback) {
    var storage = alStorageArea();
    if (!storage) return fallback;

    var raw = null;
    var migrated = false;
    try {
        raw = storage.getItem(key);
    } catch (_) {
        return fallback;
    }

    if (raw == null) {
        var legacyKeys = AL_STORAGE_LEGACY_KEYS[key] || [];
        for (var i = 0; i < legacyKeys.length && raw == null; i++) {
            var legacyKey = String(legacyKeys[i]);
            try {
                raw = storage.getItem("cstore_" + legacyKey);
            } catch (_) {
                raw = null;
            }
            if (raw == null) {
                try {
                    raw = storage.getItem(legacyKey);
                } catch (_) {
                    raw = null;
                }
            }
        }
        if (raw !== null) {
            migrated = true;
        }
    }

    if (raw == null) return fallback;
    try {
        var parsed = JSON.parse(raw);
        if (version !== undefined && (!parsed || typeof parsed !== "object" || Number(parsed.version) !== Number(version))) return fallback;
        if (AL_DURABLE_STATE_RECORDS[key]) {
            var durableRaw = alDurableStatePayload(key, parsed);
            if (!durableRaw) return fallback;
            if (migrated) {
                try { storage.setItem(key, durableRaw); } catch (_) { }
            }
        } else if (migrated) {
            try { storage.setItem(key, raw); } catch (_) { }
        }
        return parsed;
    } catch (_) { return AL_DURABLE_STATE_RECORDS[key] ? fallback : raw; }
}

/** Helper to write versioned data with bounded size */
function alWriteVersionedStorage(key, value, maxSize = 1000000) {
    var storage = alStorageArea();
    if (!storage) return false;

    try {
        if (!value || typeof value !== "object" || Number(value.version) !== Number((AL_DURABLE_STATE_RECORDS[key] || {}).version || value.version)) return false;
        var jsonValue = AL_DURABLE_STATE_RECORDS[key] ? alDurableStatePayload(key, value) : JSON.stringify(value);
        if (jsonValue === null || jsonValue === undefined) return false;
        if (jsonValue.length > maxSize) {
            console.warn("Storage value too large for key " + key + ", size: " + jsonValue.length);
            return false;
        }
        storage.setItem(key, jsonValue);
        return true;
    } catch (_) {
        return false;
    }
}

/** Helper to remove versioned data */
function alRemoveVersionedStorage(key) {
    var storage = alStorageArea();
    if (!storage) return false;
    try {
        storage.removeItem(key);
        return true;
    } catch (_) {
        return false;
    }
}

function alStorageArea() {
    try {
        if (typeof window !== "undefined" && window._localStorage &&
            typeof window._localStorage.getItem === "function" &&
            typeof window._localStorage.setItem === "function") {
            return window._localStorage;
        }
    } catch (_) { }
    try {
        if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    } catch (_) { }
    try {
        if (typeof parent !== "undefined" && parent.localStorage) return parent.localStorage;
    } catch (_) { }
    return null;
}

function alStorageRead(key, fallback) {
    var storage = alStorageArea();
    if (!storage) return fallback;
    var raw = null;
    var migrated = false;
    try { raw = storage.getItem(key); } catch (_) { return fallback; }
    if (raw == null) {
        var legacyKeys = AL_STORAGE_LEGACY_KEYS[key] || [];
        for (var i = 0; i < legacyKeys.length && raw == null; i++) {
            var legacyKey = String(legacyKeys[i]);
            try { raw = storage.getItem("cstore_" + legacyKey); } catch (_) { raw = null; }
            if (raw == null) {
                try { raw = storage.getItem(legacyKey); } catch (_) { raw = null; }
            }
        }
        if (raw !== null) {
            migrated = true;
        }
    }
    if (raw == null) return fallback;
    try {
        var parsed = JSON.parse(raw);
        if (AL_DURABLE_STATE_RECORDS[key]) {
            var durableRaw = alDurableStatePayload(key, parsed);
            if (!durableRaw) return fallback;
            if (migrated) {
                try { storage.setItem(key, durableRaw); } catch (_) { }
            }
        } else if (migrated) {
            try { storage.setItem(key, raw); } catch (_) { }
        }
        return parsed;
    } catch (_) { return AL_DURABLE_STATE_RECORDS[key] ? fallback : raw; }
}

function alStorageWrite(key, value) {
    var storage = alStorageArea();
    if (!storage) return false;
    try {
        var serialized = AL_DURABLE_STATE_RECORDS[key] ? alDurableStatePayload(key, value) : JSON.stringify(value);
        if (serialized === null || serialized === undefined) return false;
        storage.setItem(key, serialized);
        return true;
    } catch (_) {
        return false;
    }
}

function alStorageRemove(key) {
    var storage = alStorageArea();
    if (!storage) return false;
    try {
        storage.removeItem(key);
        return true;
    } catch (_) {
        return false;
    }
}

function alInstallStorageBridge() {
    if (AL_STORAGE_BRIDGE_INSTALLED || typeof window === "undefined") return;
    var nativeGet = window.get;
    var nativeSet = window.set;
    AL_STORAGE_BRIDGE_INSTALLED = true;
    window.get = function (key) {
        if (AL_STORAGE_MANAGED_KEYS[key]) return alStorageRead(key, null);
        return typeof nativeGet === "function" ? nativeGet(key) : null;
    };
    window.set = function (key, value) {
        if (AL_STORAGE_MANAGED_KEYS[key]) return alStorageWrite(key, value);
        return typeof nativeSet === "function" ? nativeSet(key, value) : false;
    };
}

alInstallStorageBridge();

function computedItemStats(item) {
    if (!item || !item.name) return null;
    if (typeof calculate_item_properties === "function") {
        return calculate_item_properties(item, { class: character.ctype });
    }
    if (typeof item_properties === "function") return item_properties(item);
    return null;
}

function computedItemValue(item) {
    if (!item || !item.name) return 0;
    if (typeof calculate_item_value === "function") return calculate_item_value(item);
    if (typeof item_value === "function") return item_value(item);
    var definition = G.items && G.items[item.name];
    return definition ? (definition.g || 0) : 0;
}

var TRIO_RAID_BOSS_TYPES = ["franky", "icegolem", "crabxx"];
var TRIO_HOPPING_EVENT_TYPES = ["grinch"];

var TRIO_GRINCH_KEY = "droid_trio_grinch_trip_v1";

/** The server the Trio is on or on its way to for the Grinch, or null. */
function trioGrinchTrip() {
    var trip = get(TRIO_GRINCH_KEY);
    return trip && trip.region && trip.id && trip.until > now() ? trip : null;
}

var TRIO_GRINCH_NEXT_KEY = "droid_trio_grinch_next_v1";

/** True on a trip for the Grinch, and while one the Trio will go to is up or due within the given time: nothing that takes long may start then. */
function trioGrinchSoon(ms) {
    if (trioGrinchTrip()) return true;
    var next = get(TRIO_GRINCH_NEXT_KEY);
    return !!next && now() - next.seen < 300000 && next.at - now() < ms;
}

var TRIO_CAVE_KEY = "droid_trio_cave_v1";
function trioCaveUnderway() {
    var run = get(TRIO_CAVE_KEY);
    return !!(run && run.phase && run.until > now() && now() - run.at < 90000);
}

function trioInArena() {
    return character.map === "abtesting";
}

/** True in the Goo Brawl, where everybody hits whatever is near: all goos there are shared. */
function trioInGooBrawl() {
    return character.map === "goobrawl";
}

var KANE_SPOT_KEY = "droid_kane_spot_v1";
var WITCH_BAG_KEY = "droid_witch_bag_v1";

/** The four things the Witch brews with, in the order the game counts them. */
function witchIngredients() {
    var event = G.events && G.events.witchcipher;
    return event && event.ingredients ? event.ingredients.map(function (entry) { return entry[0]; }) : [];
}

/** The Witch's Cipher of this server while it runs, or null. */
function witchRound() {
    var round = parent.S && parent.S.witchcipher;
    return round && round.live && Date.now() < round.end ? round : null;
}

var transportWatch = { socket: null, refusedAt: 0, askedAt: 0 };

/**
 * When a door refuses twice in a row while he stands still, the server has him somewhere else than this client: it missed a stop, and
 * the way on starts with the door, so nothing would ever correct that. A step on the spot makes the server send the true position.
 */
function noteRefusedTransport(data) {
    var reason = data && (data.response || data.reason) || data, at = Date.now();
    if (reason !== "transport_cant_reach") return;
    var again = at - transportWatch.refusedAt < 3000;
    transportWatch.refusedAt = at;
    if (!again || character.moving || at - transportWatch.askedAt < 1000) return;
    transportWatch.askedAt = at;
    var request = move(character.real_x, character.real_y);
    if (request && request.catch) request.catch(function () {});
}

function watchRefusedTransport() {
    var socket = parent && parent.socket;
    if (!socket || socket === transportWatch.socket || typeof socket.on !== "function") return;
    transportWatch.socket = socket;
    socket.on("game_response", noteRefusedTransport);
}

/** Shares with the other characters where Kane walks and, during the Witch's Cipher, what is in this bag for her. */
function noteEventSightings() {
    watchRefusedTransport();
    if (typeof character === "undefined" || !character || !character.items) return;
    var kane = parent.entities && parent.entities.$Kane;
    if (kane) set(KANE_SPOT_KEY, { at: Date.now(), realm: server.region + server.id, map: character.map, x: Math.round(kane.x), y: Math.round(kane.y) });
    if (!witchRound()) return;
    var bags = get(WITCH_BAG_KEY) || {}, mine = {};
    witchIngredients().forEach(function (name) {
        mine[name] = character.items.reduce(function (sum, item) { return sum + (item && item.name === name ? item.q || 1 : 0); }, 0);
    });
    if (JSON.stringify(bags[character.name]) === JSON.stringify(mine)) return;
    bags[character.name] = mine;
    set(WITCH_BAG_KEY, bags);
}
if (typeof setInterval === "function") setInterval(noteEventSightings, 5000);

var TRIO_BOSS_TIERS = [
    { label: "Easy", bosses: [
        { label: "Phoenix", type: "phoenix" },
        { label: "Mr. Dracul", type: "mvampire" }
    ] },
    { label: "Medium", bosses: [
        { label: "Ms. Dracul", type: "fvampire" },
        { label: "Skeletor", type: "skeletor" }
    ] },
    { label: "Hard", bosses: [
        { label: "Stompy", type: "stompy" }
    ] },
    { label: "Hard / Cooperative", bosses: [
        { label: "Giga Crab", type: "crabxx" },
        { label: "Ice Golem", type: "icegolem" }
    ] },
    { label: "Impossibly Hard / Raid", bosses: [
        { label: "Fairies", types: ["greenfairy", "redfairy", "bluefairy"] },
        { label: "Franky", type: "franky" },
        { label: "Dragold", type: "dragold" }
    ] },
    { label: "Halloween Event", bosses: [
        { label: "Mr. Pumpkin", type: "mrpumpkin" },
        { label: "Mr. Green", type: "mrgreen" },
        { label: "Jr.", type: "jr" },
        { label: "Green Jr.", type: "greenjr" },
        { label: "Slenderman", type: "slenderman" }
    ] },
    { label: "Holiday / Seasonal Event", bosses: [
        { label: "Snowman", type: "snowman" },
        { label: "Grinch", type: "grinch" },
        { label: "Wabbit", type: "wabbit" },
        { label: "Rudolph", type: "rudolph" },
        { label: "Love Goo", type: "pinkgoo" }
    ] },
    { label: "Goobrawl Event", bosses: [
        { label: "Brawl Goo", type: "bgoo" },
        { label: "Rainbow Goo", type: "rgoo" }
    ] }
];

function trioFlattenedBossChoices() {
    var seen = {};
    var choices = [];
    TRIO_BOSS_TIERS.forEach(function (tier) {
        tier.bosses.forEach(function (boss) {
            (boss.types || [boss.type]).forEach(function (type) {
                if (!type || seen[type]) return;
                seen[type] = true;
                choices.push({ type: type, label: boss.label, tier: tier.label });
            });
        });
    });
    return choices;
}

var alHolidayRetryAt = 0;
function alHolidayTree() {
    var events = typeof server !== "undefined" && server.status ||
        (typeof parent !== "undefined" && parent.S);
    if (!events || !events.holidayseason || typeof interact !== "function" ||
        character.rip || !character.s || character.s.holidayspirit || alIsStopped() ||
        (character.in && character.in !== character.map) || character.map === "jail") return null;
    var main = G.maps && G.maps.main;
    if (!main) return null;
    var tree = main.ref && main.ref.newyear_tree;
    if (!tree && Array.isArray(main.npcs)) tree = main.npcs.find(function (npc) {
        return npc && npc.id === "newyear_tree";
    });
    if (!tree) return null;
    var pos = tree.position || [tree.x, tree.y];
    if (!Number.isFinite(pos[0]) || !Number.isFinite(pos[1])) return null;
    var spawn = main.spawns && main.spawns[0];
    var nearSpawn = spawn && Math.hypot(spawn[0] - pos[0], spawn[1] - pos[1]) <= 200;
    return { map: "main", x: pos[0], y: pos[1],
        destination: { map: "main", x: nearSpawn ? spawn[0] : pos[0], y: nearSpawn ? spawn[1] : pos[1] } };
}

/** The rare title of an item, such as shiny or lucky, active or saved, or "". Cave finds are marked too but are nothing special. */
function alItemTitle(item) {
    return item && typeof item === "object" && [item.p].concat(item.ps || []).filter(function (title) { return typeof title === "string" && title && title !== "cavefound"; })[0] || "";
}

function alRareItem(item) {
    return !!alItemTitle(item);
}

/** The name settings use for an item: "coat", or "coat@shiny" for one with a rare title, which counts as an item of its own. */
function alItemKey(item) {
    var title = alItemTitle(item);
    return item.name + (title ? "@" + title : "");
}

async function alClaimHolidaySpirit() {
    var tree = alHolidayTree();
    if (!tree || alNpcDistance(tree) > 250) return;
    alHolidayRetryAt = now() + 60000;
    try {
        await interact("newyear_tree", 5000);
        if (character.s.holidayspirit) game_log("Holiday Spirit active: +20 luck, gold and XP.", "green");
    } catch (_) {
        if (!alIsStopped()) game_log("Holiday tree unavailable. Will retry after one minute.", "orange");
    }
}

var HOME_SERVER_SYNC_VERSION = 1;

var homeServerSyncState = {
    targetKey: null,
    phase: "idle",
    phaseAt: 0,
    retryAt: 0
};

function homeServerSyncNow() {
    return typeof now === "function" ? now() : new Date().getTime();
}

function homeServerSyncServerForKey(key) {
    if (!key) return null;

    var servers = [];
    try {
        servers = typeof get_servers === "function" ? (get_servers() || []) : [];
    } catch (_) {
        servers = [];
    }

    for (var i = 0; i < servers.length; i++) {
        var entry = servers[i];
        if (!entry || !entry.region || !entry.name) continue;
        if (String(entry.region) + String(entry.name) === String(key)) {
            return { key: String(key), region: entry.region, id: entry.name };
        }
    }

    if (typeof server !== "undefined" && server && server.region && server.id &&
        String(server.region) + String(server.id) === String(key)) {
        return { key: String(key), region: server.region, id: server.id };
    }
    return null;
}

function homeServerSyncOwnHome() {
    var key = typeof character !== "undefined" && character && character.home ?
        String(character.home) : null;
    var descriptor = homeServerSyncServerForKey(key);
    return {
        key: key,
        region: descriptor ? descriptor.region : null,
        id: descriptor ? descriptor.id : null
    };
}

function homeServerSyncTarget(leader) {
    if (!leader) return null;

    var key = typeof leader.homeServer === "string" && leader.homeServer ?
        leader.homeServer : (typeof leader.home === "string" ? leader.home : null);
    var region = leader.homeServerRegion || leader.homeRegion || null;
    var id = leader.homeServerId || leader.homeId || null;

    if (!key && region && id) key = String(region) + String(id);
    if ((!region || !id) && key) {
        var descriptor = homeServerSyncServerForKey(key);
        if (descriptor) {
            region = descriptor.region;
            id = descriptor.id;
        }
    }

    if (!key || !region || !id) return null;
    return { key: String(key), region: region, id: id };
}

function homeServerSyncBeanLocation() {
    try {
        return typeof find_npc === "function" ? find_npc("bean") : null;
    } catch (_) {
        return null;
    }
}

function homeServerSyncNearBean(location) {
    if (!location || !character || character.map !== location.map) return false;
    var dx = Number(character.x || 0) - Number(location.x || 0);
    var dy = Number(character.y || 0) - Number(location.y || 0);
    return Math.sqrt(dx * dx + dy * dy) <= 120;
}

function homeServerSyncReset(targetKey) {
    homeServerSyncState.targetKey = targetKey || null;
    homeServerSyncState.phase = "idle";
    homeServerSyncState.phaseAt = 0;
    homeServerSyncState.retryAt = 0;
}

function homeServerSyncBlock(message) {
    return { ready: false, blocking: true, message: message };
}

function homeServerSyncReady() {
    homeServerSyncState.phase = "ready";
    homeServerSyncState.phaseAt = homeServerSyncNow();
    homeServerSyncState.retryAt = 0;
    return { ready: true, blocking: false };
}

function ensureHomeServerWithWarrior(leader, enabled, label) {
    label = label || "Follower";
    if (!enabled) return { ready: true, blocking: false };
    if (!leader) return homeServerSyncBlock("Waiting for Warrior home server");

    var target = homeServerSyncTarget(leader);
    if (!target) return homeServerSyncBlock("Waiting for the Warrior's home server details");
    if (homeServerSyncState.targetKey !== target.key) homeServerSyncReset(target.key);

    if ((typeof trioLeads !== "undefined" && trioLeads) || character.home === target.key) {
        return homeServerSyncReady();
    }
    if (!target.region || !target.id) {
        return homeServerSyncBlock("Waiting for a live server entry for the Warrior's home");
    }

    var currentTime = homeServerSyncNow();
    if (homeServerSyncState.retryAt && currentTime < homeServerSyncState.retryAt) {
        return homeServerSyncBlock("Bean home-server change is waiting to be retried");
    }

    if (server.region !== target.region || server.id !== target.id) {
        if (homeServerSyncState.phase !== "changing_server" ||
            currentTime - homeServerSyncState.phaseAt > 15000) {
            homeServerSyncState.phase = "changing_server";
            homeServerSyncState.phaseAt = currentTime;
            game_log(label + " is going to the Warrior's home server before visiting Bean.", "orange");
            change_server(target.region, target.id);
        }
        return homeServerSyncBlock("Going to the Warrior's home server");
    }

    var bean = homeServerSyncBeanLocation();
    if (!bean) return homeServerSyncBlock("Waiting for Bean's location");
    if (!homeServerSyncNearBean(bean)) {
        if (typeof smart_move !== "function") {
            return homeServerSyncBlock("Bean travel is unavailable in this runtime");
        }
        var smartMoving = typeof smart !== "undefined" && smart && smart.moving;
        if (!smartMoving || homeServerSyncState.phase !== "moving_to_bean" ||
            currentTime - homeServerSyncState.phaseAt > 30000) {
            homeServerSyncState.phase = "moving_to_bean";
            homeServerSyncState.phaseAt = currentTime;
            game_log(label + " is traveling to Bean to set home server to " + target.key + ".", "orange");
            try {
                smart_move("bean");
            } catch (_) {
                homeServerSyncState.retryAt = currentTime + 60000;
            }
        }
        return homeServerSyncBlock("Traveling to Bean to set home server");
    }

    if (homeServerSyncState.phase === "setting_home" && currentTime - homeServerSyncState.phaseAt < 30000) {
        return homeServerSyncBlock("Talking to Bean to set home server");
    }

    if (typeof set_home !== "function") {
        return homeServerSyncBlock("The home-server API is unavailable in this runtime");
    }

    homeServerSyncState.phase = "setting_home";
    homeServerSyncState.phaseAt = currentTime;
    game_log(label + " is talking to Bean to set home server to " + target.key + ".", "orange");
    try {
        var request = set_home();
        if (request && typeof request.then === "function") {
            request.then(function () {
                homeServerSyncState.retryAt = 0;
            }, function () {
                homeServerSyncState.phase = "home_change_failed";
                homeServerSyncState.retryAt = homeServerSyncNow() + 60 * 60 * 1000;
            });
        }
    } catch (_) {
        homeServerSyncState.phase = "home_change_failed";
        homeServerSyncState.retryAt = currentTime + 60 * 60 * 1000;
    }
    return homeServerSyncBlock("Talking to Bean to set home server");
}

/** How far an item gets a slot in the gear guide: 3 end game, 2 mid game, 1 early game, 0 not in it or too low a level. */
function gearGuideTier(guide, item) {
    for (var tier = guide.tiers.length; item && tier > 0; tier--) {
        if (guide.tiers[tier - 1][0] === item.name && (Number(item.level) || 0) >= guide.tiers[tier - 1][1]) return tier;
    }
    return 0;
}

/**
 * Whether the gear guide puts an item above the worn one. A listed alternative and a piece with a stat scroll or title are never
 * traded away, and an early game item must also be worth more than the worn one.
 */
function gearGuideBeats(guide, item, worn, worthMore) {
    var tier = gearGuideTier(guide, item);
    return tier > gearGuideTier(guide, worn) && guide.keep.indexOf(worn.name) === -1 && !worn.p &&
        (!worn.stat_type || worn.stat_type === item.stat_type) && (tier > 1 || worthMore);
}
