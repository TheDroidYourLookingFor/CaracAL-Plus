(function checkTrioCombatModules() {
    var required = [
        [47, "TrioBase", "trioInterval"],
        [48, "TrioConfig", "sessionOptionSnapshot"],
        [50, "TrioState", "saveTutorialProgress"],
        [52, "TrioTeamState", "publishOwnState"],
        [53, "TrioServerSwitch", "handlePendingServerSwitch"],
        [56, "TrioRoleCombat", "priestCombat"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio combat modules not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull / trioModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var COMBAT_REPLY_TIMEOUT_MS = 3000;
var pendingCombatTokens = {};
var combatActionSeq = 0;

var MULTI_TARGET_COMBAT_SKILLS = {
    fanofknives: true,
    stomp: true,
    cleave: true,
    "3shot": true,
    "5shot": true
};

var AREA_UNTARGETED_COMBAT_SKILLS = {
    cleave: true,
    stomp: true
};

var FOLLOWER_HOSTILE_COMBAT_SKILLS = {
    fanofknives: true,
    cburst: true,
    arcane_needle: true,
    huntersmark: true,
    supershot: true,
    stomp: true,
    cleave: true,
    "3shot": true,
    "5shot": true,
    piercingshot: true,
    curse: true,
    mentalburst: true,
    quickstab: true,
    quickpunch: true,
    smash: true,
    purify: true
};

function multiTargetSkillsAllowed() {
    if (typeof trioGroupActive === "function" && trioGroupActive()) return false;
    return CONFIG.allowMultiTargetSkills === true && !(typeof monsterHuntOneAtATime === "function" && monsterHuntOneAtATime()) || !!character.cave || trioInArena() || trioInGooBrawl();
}

function skillMpCost(name) {
    var skill = G.skills[name] || {};

    return Math.max(0, (skill.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
}

function combatCooldownKey(name) {
    return (G.skills[name] && G.skills[name].share) || name;
}

function availableCombatMp() {
    var reserved = 0;
    for (var key in pendingCombatActions) reserved += pendingCombatActions[key];
    return Math.max(0, character.mp - reserved);
}

function followerCanAttackWarriorTarget(target) {
    if (target && hurtsItself(character, target)) return false;
    if (trioLeads || target && target === trioHopperInSight()) return true;
    if (typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(target)) return true;
    var leader = freshWarriorState();
    return !!(target && leader && leader.name === CONFIG.leader &&
        leader.readyForParty && !leader.rip && leader.hp > 0 &&
        leader.targetId === target.id && trioWarriorHolds(target) &&
        monsterIsSafeToClaim(target, target.mtype));
}

/** The Warrior's target, or with multi-target on, also what the party already holds and what dies at once. */
function followerMayHit(target, name) {
    if (typeof trioGroupActive === "function" && trioGroupActive()) return trioGroupMayHit(target);
    if (typeof trioPowerlevelAllowsAttack === "function" && trioPowerlevelAllowsAttack(target)) return true;
    if (character.cave || trioInArena() || trioInGooBrawl() || siegeHunt() || target && target === clearingBystander) return true;
    if (Array.isArray(target)) {
        return target.length > 0 && target.every(function (entry) { return followerMayHit(entry, name); });
    }
    if (followerCanAttackWarriorTarget(target)) return true;
    if (!target || !multiTargetSkillsAllowed()) return false;
    var multiplier = (G.skills[name] || {}).damage_multiplier || 1;
    return !!approvedExtraTarget(target) || looseAndDying(target, multiplier);
}

function combatAttackErrorType(error) {
    var messages = [];
    function collect(value, depth) {
        if (depth > 1) return;
        if (typeof value === "string") {
            messages.push(value);
            return;
        }
        if (!value || typeof value !== "object") return;
        ["reason", "response", "type", "message"].forEach(function (key) {
            if (typeof value[key] === "string") messages.push(value[key]);
        });
        if (value.data && value.data !== value) collect(value.data, depth + 1);
    }
    collect(error, 0);

    for (var i = 0; i < messages.length; i++) {
        var normalized = messages[i].toLowerCase()
            .replace(/[_-]+/g, " ").replace(/[^a-z0-9 ]+/g, " ")
            .replace(/\s+/g, " ").trim();
        if (normalized === "not there" || normalized === "not found" ||
            normalized === "no target" || normalized === "stale target" ||
            normalized === "invalid target" ||
            normalized.indexOf("target gone") !== -1 || normalized.indexOf("target missing") !== -1) return "stale_target";
        if (normalized.indexOf("too far") !== -1 || normalized.indexOf("out of range") !== -1) return "out_of_range";
        if (normalized.indexOf("cooldown") !== -1) return "cooldown";
        if (normalized === "no mp" || normalized === "not enough mp" ||
            normalized.indexOf("insufficient mp") !== -1 || normalized.indexOf("out of mana") !== -1) return "no_mp";
    }
    return null;
}

/**
 * How long to wait before trying a rejected action again. A dead target needs no wait: the next
 * monster can be attacked at once. The server says how much of a cooldown is left.
 */
function combatRetryDelay(error) {
    var errorType = combatAttackErrorType(error);
    if (errorType === "stale_target") return 60;
    if (errorType === "cooldown") {
        var left = Number(error && (error.ms || error.data && error.data.ms));
        return left > 0 ? Math.min(left, 1500) : 250;
    }
    if (errorType === "no_mp") return 1000;
    return 400;
}

function recoverCombatAttackError(target, error) {
    var errorType = combatAttackErrorType(error);
    if (!errorType) return;
    if (errorType === "stale_target" && target && lastPrivateTargetId === target.id) setPrivateCombatTarget(null);

    var recoveryKey = "attack:" + errorType;
    var errorAt = now();
    if (lastCombatErrorAt[recoveryKey] && errorAt - lastCombatErrorAt[recoveryKey] < 1000) return;
    lastCombatErrorAt[recoveryKey] = errorAt;
    if (typeof errlog_count === "function") errlog_count("combat attack rejection " + errorType);

    switch (errorType) {
        case "stale_target":
            trioActivity("combat", "attack rejected: stale target; target cleared", "warning");
            break;
        case "out_of_range":
            trioActivity("combat", "attack rejected: target out of range; movement will retry", "warning");
            break;
        case "cooldown":
            trioActivity("combat", "attack rejected: cooldown; waiting for readiness", "warning");
            break;
        case "no_mp":
            trioActivity("combat", "attack rejected: insufficient MP; waiting for resources", "warning");
            break;
    }
}

function performCombatAction(name, action, mpCost, target) {

    if (MULTI_TARGET_COMBAT_SKILLS[name] && !multiTargetSkillsAllowed()) return false;
    if (!trioLeads &&
        (name === "attack" || FOLLOWER_HOSTILE_COMBAT_SKILLS[name]) &&
        !followerMayHit(target, name)) return false;
    var key = combatCooldownKey(name);

    if (now() < combatActionBusyUntil || now() < (combatRetryAt[key] || 0) ||
        Object.prototype.hasOwnProperty.call(pendingCombatActions, key)) return false;
    var token = ++combatActionSeq;
    pendingCombatActions[key] = mpCost || 0;
    pendingCombatTokens[key] = token;
    pendingCombatActionCount++;
    var measuredPotion = potionMeasurement(name);
    var result;
    try { result = action(); } catch (error) { result = Promise.reject(error); }

    var answered = false;
    var guardId = null;
    function release() {
        if (answered) return;
        answered = true;
        if (guardId !== null) {
            var id = guardId;
            guardId = null;
            if (typeof trioClearTimeout === "function") trioClearTimeout(id);
            else if (typeof alClearTimeout === "function") alClearTimeout(id);
            else if (typeof clearTimeout === "function") clearTimeout(id);
        }
        if (pendingCombatTokens[key] === token) {
            delete pendingCombatTokens[key];
            delete pendingCombatActions[key];
            pendingCombatActionCount = Math.max(0, pendingCombatActionCount - 1);
        }
    }
    guardId = trioTimeout(release, COMBAT_REPLY_TIMEOUT_MS);

    Promise.all(Array.isArray(result) ? result : [result]).then(function (results) {
        if (answered || pendingCombatTokens[key] !== token) return;
        var rejected = results.filter(function (entry) { return entry && (entry.failed || entry.success === false); });
        if (rejected.length && rejected.length === results.length) {
            combatRetryAt[key] = now() + combatRetryDelay(rejected[0]);
            if (!lastCombatErrorAt[name] || now() - lastCombatErrorAt[name] >= 5000) {
                lastCombatErrorAt[name] = now();
                trioActivity("combat", name + " was rejected by the game runner.", "warning");
            }

            results.forEach(function (entry) {
                if (name === "attack") recoverCombatAttackError(target, entry);
            });

            return;
        }
        recordFarmingAction(name, measuredPotion, results.some(function (entry) { return entry && entry.success === true; }));

        var cooldownCompensationExcluded = ["partyheal", "use_hp", "use_mp",
            "regen_hp", "regen_mp"].indexOf(name) !== -1;
        if (!cooldownCompensationExcluded && typeof reduce_cooldown === "function" && character.ping >= 20) {
            reduce_cooldown(key, combatCooldownLead());
        }
    }).catch(function (error) {
        if (answered || pendingCombatTokens[key] !== token) return;
        combatRetryAt[key] = now() + combatRetryDelay(error);
        if (name === "attack") recoverCombatAttackError(target, error);
        if (!lastCombatErrorAt[name] || now() - lastCombatErrorAt[name] >= 5000) {
            lastCombatErrorAt[name] = now();
            game_log(name + ": " + (error && (error.reason || error.message) || "action failed"), "gray");
            trioActivity("combat", name + ": " + (error && (error.reason || error.message) || "action failed"), "error");
        }
    }).then(function () {
        release();
    });
    return true;
}

/**
 * The client starts a cooldown when the reply arrives, about one round trip late. Leading it by the
 * fastest recent ping sends the next action on time; leading by the average is often too early.
 */
function combatCooldownLead() {
    var pings = parent && Array.isArray(parent.pings) ? parent.pings : null;
    var best = Infinity;
    if (pings) {
        for (var i = 0; i < pings.length; i++) {
            if (pings[i] > 0 && pings[i] < best) best = pings[i];
        }
    }
    var lead = best < Infinity ? best * 0.9 : character.ping * 0.75;
    return Math.max(0, Math.min(lead, 200));
}

function castCombatSkill(name, target) {
    var untargeted = !!AREA_UNTARGETED_COMBAT_SKILLS[name];
    var send = untargeted ? function () { return use_skill(name); } : function () { return use_skill(name, target); };
    if (MULTI_TARGET_COMBAT_SKILLS[name] && multiTargetSkillsAllowed()) {
        if (!skillReady(name)) return false;
        return performCombatAction(name, send, skillMpCost(name), target);
    }
    if (MULTI_TARGET_COMBAT_SKILLS[name]) return false;
    if (!skillReady(name)) return false;
    return performCombatAction(name, send, skillMpCost(name), target);
}

var trioSkillSwitch = {
    agitate: "useAgitate", stomp: "useStomp", cleave: "useCleave", curse: "useCurse", darkblessing: "useDarkBlessing",
    huntersmark: "useHuntersMark", supershot: "useSupershot", piercingshot: "usePiercingShot",
    "3shot": "useThreeShot", "5shot": "useFiveShot", energize: "useEnergize", arcane_needle: "useNeedle",
    mentalburst: "useMentalBurst", quickstab: "useQuickSkill", quickpunch: "useQuickSkill", fanofknives: "useFan"
};

function skillReady(name, reserveMp) {
    if (CONFIG[trioSkillSwitch[name]] === false) return false;
    var skill = G.skills[name];
    if (MULTI_TARGET_COMBAT_SKILLS[name] && !multiTargetSkillsAllowed()) return false;
    if (!skill || character.rip || character.stunned || is_on_cooldown(name)) return false;
    if (typeof parent.is_disabled === "function" && parent.is_disabled(character)) return false;
    if (Object.prototype.hasOwnProperty.call(pendingCombatActions, combatCooldownKey(name))) return false;
    if (now() < (combatRetryAt[combatCooldownKey(name)] || 0)) return false;
    if (skill.level && character.level < skill.level) return false;
    if (availableCombatMp() < skillMpCost(name) + (reserveMp || 0)) return false;
    if (skill.class && !skill.class.includes(character.ctype)) return false;
    if (skill.requirements && Object.keys(skill.requirements).some(function (stat) {
        return !(character[stat] >= skill.requirements[stat]);
    })) return false;
    if (skill.slot && !skill.slot.some(function (pair) {
        return character.slots[pair[0]]?.name === pair[1];
    })) return false;
    if (skill.wtype) {
        var weapon = character.slots.mainhand;
        var weaponType = weapon && G.items[weapon.name] && G.items[weapon.name].wtype;
        var allowed = Array.isArray(skill.wtype) ? skill.wtype : [skill.wtype];
        if (allowed.indexOf(weaponType) === -1) return false;
    }
    return true;
}

function setPrivateCombatTarget(target) {
    if (!trioLeads && target && !followerTargetMatchesWarrior(target)) target = null;
    var targetId = target && target.id || null;
    if (lastPrivateTargetId === targetId) return false;
    lastPrivateTargetId = targetId;
    if (typeof change_target_privately === "function") change_target_privately(target || null);
    else change_target(target || null);
    return true;
}
