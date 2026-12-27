(function checkTrioRogueMemberModules() {
    var required = [
        [85, "RogueConfig", "ROGUE_CONFIG", "declared"],
        [47, "TrioBase", "trioInterval", "function"],
        [48, "TrioConfig", "TEAM", "declared"]
    ];
    var missing = required.filter(function (entry) {
        return entry[3] === "declared" ? typeof globalThis[entry[2]] === "undefined" : typeof globalThis[entry[2]] !== "function";
    }).map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio Rogue member parts not loaded: " + missing.join(", ") + ". Check the module table in the character loader (85 and 96 load before 47, 94 right after 48).";
    game_log(message, "red");
    throw new Error(message);
})();

var TRIO_ROGUE_ROLE = "rogue";

var TRIO_ROGUE_BASE_TEAM = TEAM.slice();

var trioRogueCurrent = null;

var trioRogueLastCheckAt = 0;

var trioRoguePublishedAt = 0;

var trioRogueEquipmentKeyName = null;

var trioRogueEquipmentSignature = null;

var trioRogueEquipmentPublishedAt = 0;

/** True on the Rogue character when its loader says rogueMode = "trio". */
function trioRogueOwnModeIsTrio() {
    return typeof rogueMode !== "undefined" && rogueMode === "trio" && character.ctype === "rogue";
}

/** Names that can never be "the Rogue": the chosen Trio members and the Merchant. */
function trioRogueFixedNames() {
    return TRIO_ROGUE_BASE_TEAM.concat(CONFIG.merchant);
}

/** The Rogue that is currently counted as a Trio member (null = none). */
function trioRogueName() {
    return trioRogueCurrent;
}

/**
 * True while the Ranger is not part of the running Trio: a Rogue is a member and the Ranger has not reported for a while (no heartbeat, a stopped one, or an old one).
 * The Ranger never drops itself (false on its own character), and it is back as soon as it reports again.
 */
function trioRogueRangerLeftOut() {
    if (!trioRogueCurrent || character.name === CONFIG.ranger) return false;
    var state = null;
    try { state = get(teamStateKey(CONFIG.ranger)); } catch (_) { }
    if (!state || state.name !== CONFIG.ranger || typeof state.updatedAt !== "number") return true;
    if (state.runtimeActive === false) return true;
    return now() - state.updatedAt > ROGUE_CONFIG.trio.presenceMaxAgeMs;
}

/** The team that should be running: the fixed three, with the Rogue in the Ranger's place while the Ranger is left out (or as an extra member while the Ranger reports too). */
function trioRogueDesiredTeam() {
    var team = TRIO_ROGUE_BASE_TEAM.slice();
    if (!trioRogueCurrent) return team;
    var index = team.indexOf(CONFIG.ranger);
    if (index !== -1 && trioRogueRangerLeftOut()) team[index] = trioRogueCurrent;
    else team.push(trioRogueCurrent);
    return team;
}

/** Rebuilds TEAM in place (every module that holds a reference or walks TEAM sees it). Returns true when TEAM changed. */
function trioRogueApplyRoster() {
    var desired = trioRogueDesiredTeam();
    var same = desired.length === TEAM.length && desired.every(function (name, index) { return TEAM[index] === name; });
    if (same) return false;
    var removed = TEAM.filter(function (name) { return desired.indexOf(name) === -1; });
    var added = desired.filter(function (name) { return TEAM.indexOf(name) === -1; });
    TEAM.length = 0;
    desired.forEach(function (name) { TEAM.push(name); });
    if (trioRogueCurrent) ROLE_BY_NAME[trioRogueCurrent] = TRIO_ROGUE_ROLE;
    removed.forEach(function (name) {
        if (typeof teamState === "object" && teamState) delete teamState[name];
    });
    if (typeof invalidateTrioStateCache === "function") invalidateTrioStateCache();
    if (typeof trioActivity === "function" && character.name !== CONFIG.ranger) {
        if (removed.indexOf(CONFIG.ranger) !== -1) {
            trioActivity("party", "The Ranger " + CONFIG.ranger + " is left out of the Trio: it is not reporting and the Rogue " + trioRogueCurrent + " takes its place.", "info");
        }
        if (added.indexOf(CONFIG.ranger) !== -1) {
            trioActivity("party", "The Ranger " + CONFIG.ranger + " is reporting again and counts as a Trio member.", "success");
        }
    }
    return true;
}

function trioRogueSetMember(name) {
    if (!name || name === trioRogueCurrent || trioRogueFixedNames().indexOf(name) !== -1) return false;
    var previous = trioRogueCurrent;
    if (previous) delete ROLE_BY_NAME[previous];
    trioRogueCurrent = name;
    trioRogueApplyRoster();
    if (name !== character.name && typeof trioActivity === "function") {
        trioActivity("party", "The Rogue " + name + " joined the Trio (trio mode).", "success");
    }
    return true;
}

function trioRogueClearMember() {
    var name = trioRogueCurrent;
    if (!name) return false;
    trioRogueCurrent = null;
    delete ROLE_BY_NAME[name];
    trioRogueApplyRoster();
    if (name !== character.name && typeof trioActivity === "function") {
        trioActivity("party", "The Rogue " + name + " left the Trio (no longer announcing trio mode).", "warning");
    }
    return true;
}

/** The name of a Rogue that announced trio mode recently, or null. */
function trioRogueAnnouncedName() {
    var announcement = get(ROGUE_PRESENCE_KEY);
    if (!announcement || announcement.mode !== "trio" || announcement.ctype !== "rogue" || !announcement.name || !announcement.updatedAt) return null;
    if (now() - announcement.updatedAt > ROGUE_CONFIG.trio.presenceMaxAgeMs) return null;
    var names = ROGUE_CONFIG.rogueNames || [];
    if (names.length && names.indexOf(announcement.name) === -1) return null;
    if (trioRogueFixedNames().indexOf(announcement.name) !== -1) return null;
    return announcement.name;
}

function trioRogueRefreshMembership() {
    if (trioRogueOwnModeIsTrio()) trioRogueSetMember(character.name);
    else {
        var name = trioRogueAnnouncedName();
        if (name) trioRogueSetMember(name);
        else trioRogueClearMember();
    }
    trioRogueApplyRoster();
}

/** Equipped gear for the Merchant's Party Frames (click the Rogue's portrait): same record and key the solo farmer writes. */
function trioRoguePublishEquipment(t) {
    var slots = {};
    ROGUE_EQUIPMENT_SLOTS.forEach(function (slot) {
        var item = character.slots && character.slots[slot];
        slots[slot] = item ? JSON.parse(JSON.stringify(item)) : null;
    });
    var signature = JSON.stringify(slots);
    if (signature === trioRogueEquipmentSignature && t - trioRogueEquipmentPublishedAt < 60000) return;
    if (!trioRogueEquipmentKeyName) trioRogueEquipmentKeyName = rogueEquipmentKey(character.name);
    set(trioRogueEquipmentKeyName, { name: character.name, slots: slots, updatedAt: t });
    trioRogueEquipmentSignature = signature;
    trioRogueEquipmentPublishedAt = t;
}

/** Rogue in trio mode: tell everybody (Trio characters, Merchant) that this character is here and in trio mode. */
function trioRoguePublishPresence(force) {
    if (!trioRogueOwnModeIsTrio()) return;
    var t = now();
    if (!force && t - trioRoguePublishedAt < ROGUE_CONFIG.trio.presenceEveryMs) return;
    trioRoguePublishedAt = t;
    set(ROGUE_PRESENCE_KEY, {
        name: character.name,
        ctype: character.ctype,
        serverRegion: server.region,
        serverId: server.id,
        map: character.map,
        x: character.x,
        y: character.y,
        phase: "Trio member",
        kph: 0,
        mode: "trio",
        updatedAt: t
    });
    try { trioRoguePublishEquipment(t); } catch (_) { }
}

function trioRogueTick() {
    var t = now();
    trioRoguePublishPresence(false);
    if (t - trioRogueLastCheckAt < ROGUE_CONFIG.trio.membershipCheckMs) return;
    trioRogueLastCheckAt = t;
    trioRogueRefreshMembership();
}

if (typeof TRIO_ROLE === "undefined" || TRIO_ROLE !== "LoneWolf") {
    trioRogueRefreshMembership();
    trioRoguePublishPresence(true);
    trioInterval(trioRogueTick, 1000);
}
