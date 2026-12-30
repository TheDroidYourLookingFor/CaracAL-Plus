var rogueTaskBusy = false;

var rogueTaskLabel = "";

var rogueTaskStartedAt = 0;

var roguePhase = "starting";

var rogueOccupiedNow = false;

var rogueOthersNow = [];

var rogueTargetId = null;

var rogueLastMoveAt = 0;

var ROGUE_SMART_MOVE_RETARGET_PX = 60;

var rogueLastLootAt = 0;

var rogueTravelRetryAt = 0;

var rogueTravelFailures = 0;

var rogueRetreating = false;

var rogueRetreatStartedAt = 0;

var rogueLastRespawnAt = 0;

var rogueDeaths = 0;

var rogueLastErrorText = "";

var rogueLastErrorAt = 0;

var rogueRecoveryInFlight = {};

var rogueCampBoundaryCache = null;

function rogueSetPhase(phase) {
    roguePhase = phase;
}

function rogueNoop() { }

function rogueLogError(label, error) {
    var text = label + ": " + ((error && (error.reason || error.message)) || String(error));
    if (text === rogueLastErrorText && now() - rogueLastErrorAt < 15000) return;
    rogueLastErrorText = text;
    rogueLastErrorAt = now();
    game_log("Rogue " + text, "orange");
}

/** One task at a time (travel, shopping, resting). The farm step waits while a task runs; a task that hangs is released by the watchdog. */
function rogueRunTask(label, fn) {
    if (rogueTaskBusy) return false;
    rogueTaskBusy = true;
    rogueTaskLabel = label;
    rogueTaskStartedAt = now();
    Promise.resolve().then(fn).catch(function (error) {
        if (error && error.alStopped) return;
        rogueLogError(label, error);
    }).then(function () {
        rogueTaskBusy = false;
        rogueTaskLabel = "";
    });
    return true;
}

function rogueTaskWatchdog() {
    if (!rogueTaskBusy || now() - rogueTaskStartedAt < ROGUE_CONFIG.combat.taskMaxMs) return;
    game_log("Rogue: task '" + rogueTaskLabel + "' took too long, releasing it.", "orange");
    try { if (typeof smart !== "undefined" && smart.moving) stop("smart"); } catch (_) { }
    rogueTaskBusy = false;
    rogueTaskLabel = "";
}

/** the camp */
function rogueCampBoundary() {
    if (rogueCampBoundaryCache) return rogueCampBoundaryCache;
    var target = ROGUE_CONFIG.target;
    var boundary = null;
    try {
        var packs = (G.maps[target.map] && G.maps[target.map].monsters) || [];
        for (var i = 0; i < packs.length && !boundary; i++) {
            var pack = packs[i];
            if (!pack || pack.type !== target.monster) continue;
            if (pack.boundary && pack.boundary.length >= 4) boundary = pack.boundary.slice(0, 4);
            else if (pack.boundaries && pack.boundaries.length && pack.boundaries[0][0] === target.map) {
                boundary = [pack.boundaries[0][1], pack.boundaries[0][2], pack.boundaries[0][3], pack.boundaries[0][4]];
            }
        }
    } catch (_) { }
    rogueCampBoundaryCache = boundary || target.fallbackBoundary.slice(0, 4);
    return rogueCampBoundaryCache;
}

function rogueCampCenter() {
    var b = rogueCampBoundary();
    return { map: ROGUE_CONFIG.target.map, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 };
}

function rogueInsideBoundary(x, y, pad) {
    var b = rogueCampBoundary();
    return x >= b[0] - pad && x <= b[2] + pad && y >= b[1] - pad && y <= b[3] + pad;
}

function rogueAtCamp() {
    return character.map === ROGUE_CONFIG.target.map && rogueInsideBoundary(character.x, character.y, 400);
}

/** Single-pass scan for camp occupancy and best unclaimed crab, ranking reachable targets ahead of out-of-reach stickiness. */
function rogueScanCamp() {
    var ignore = rogueIgnoredNames();
    var margin = ROGUE_CONFIG.camp.occupancyMargin;
    var monsterType = ROGUE_CONFIG.target.monster;
    var campMap = ROGUE_CONFIG.target.map;
    var reach = rogueAttackReach();
    var currentId = rogueTargetId;
    var others = [];
    var best = null, bestReachable = false, bestScore = Infinity;
    var entities = (typeof parent !== "undefined" && parent.entities) || {};
    for (var id in entities) {
        var e = entities[id];
        if (!e) continue;
        if (e.type === "character") {
            if (e.npc || e.rip || e.stand) continue;
            if (e.name === character.name || ignore.indexOf(e.name) !== -1) continue;
            if (e.map && e.map !== campMap) continue;
            if (!rogueInsideBoundary(e.x, e.y, margin)) continue;
            others.push(e.name || String(id));
            continue;
        }
        if (e.type !== "monster" || e.mtype !== monsterType || e.dead || e.rip || !e.visible) continue;
        if (e.target && e.target !== character.name && ignore.indexOf(e.target) === -1) continue;
        var d = distance(character, e);
        var reachable = d <= reach && is_in_range(e);
        var score = d - (currentId && e.id === currentId ? 40 : 0);
        if (!best || (reachable && !bestReachable) || (reachable === bestReachable && score < bestScore)) {
            best = e;
            bestReachable = reachable;
            bestScore = score;
        }
    }
    return { others: others, target: best };
}

/** Other players standing in the crab boundary (plus a margin): our own characters, dead players and merchant stalls do not count. */
function rogueCampOthers() {
    return rogueScanCamp().others;
}

/** crabs */
function rogueCrabs() {
    var list = [];
    var entities = (typeof parent !== "undefined" && parent.entities) || {};
    for (var id in entities) {
        var e = entities[id];
        if (!e || e.type !== "monster" || e.mtype !== ROGUE_CONFIG.target.monster || e.dead || e.rip || !e.visible) continue;
        list.push(e);
    }
    return list;
}

function rogueChooseTarget() {
    return rogueScanCamp().target;
}

function rogueMoveWithSmartMove(destination) {
    if (!destination || !Number.isFinite(Number(destination.x)) ||
        !Number.isFinite(Number(destination.y))) return false;
    var map = destination.map || character.map;
    var active = typeof smart !== "undefined" && smart && smart.moving;
    if (active) {
        var smartX = Number(smart.x), smartY = Number(smart.y);
        if (smart.map === map && Number.isFinite(smartX) && Number.isFinite(smartY) &&
            Math.hypot(smartX - Number(destination.x), smartY - Number(destination.y)) <
                ROGUE_SMART_MOVE_RETARGET_PX) return true;
    }
    var timestamp = now();
    if (timestamp - rogueLastMoveAt < ROGUE_CONFIG.combat.moveThrottleMs) return false;
    rogueLastMoveAt = timestamp;
    try {
        var request = smart_move({ map: map, x: Number(destination.x), y: Number(destination.y) });
        if (request && request.catch) request.catch(rogueNoop);
        return true;
    } catch (error) {
        rogueNoop(error);
        return false;
    }
}

/** Walk toward the crab until it is at the stand distance (edge to edge). resync = walk onto the crab itself. */
function rogueApproach(target, resync) {
    var cx = rogueCoord(character, "x"), cy = rogueCoord(character, "y");
    var tx = rogueCoord(target, "x"), ty = rogueCoord(target, "y");
    var x = tx, y = ty;
    if (!resync) {
        var stand = rogueStandDistance();
        var d = distance(character, target);
        var centres = Math.sqrt((tx - cx) * (tx - cx) + (ty - cy) * (ty - cy));
        if (d <= stand || centres < 0.5) return;
        var fraction = Math.min(1, (d - stand) / centres);
        x = cx + (tx - cx) * fraction;
        y = cy + (ty - cy) * fraction;
    }
    rogueMoveWithSmartMove({ map: target.map || character.map, x: x, y: y });
}

var rogueSkillOptionsAt = 0;
var rogueSkillOptions = {};

/** Solo farming uses the same saved Rogue preferences as the party when available. */
function rogueDamageOptions() {
    if (now() >= rogueSkillOptionsAt) {
        rogueSkillOptionsAt = now() + 3000;
        var leader = alTeam().leader;
        var snapshot = leader && (alStorageRead(alStorageKey(leader, alTeam().loneWolf ? "LoneWolf" : "Trio", "teamOptions"), null) || alStorageRead(alStorageKey(leader, "Trio", "sessionOptions"), null));
        rogueSkillOptions = Object.assign({}, snapshot?.classOptions?.rogue, snapshot?.characterOptions?.[character.name]);
    }
    return rogueSkillOptions;
}

function rogueQuickSkill(options) {
    var weapon = character.slots && character.slots.mainhand;
    var definition = weapon && G.items[weapon.name];
    var type = definition && definition.wtype;
    var name = type === "dagger" ? "quickstab" : (type === "fist" ? "quickpunch" : null);
    var skill = name && G.skills[name];
    if (!skill || character.level < (skill.level || 0) || is_on_cooldown(name)) return null;
    if (!character.max_mp || character.mp / character.max_mp < (options.quickMp ?? ROGUE_CONFIG.combat.quickSkillMinMpRatio) ||
        character.mp < rogueAttackMpCost() + (skill.mp || 0)) return null;
    return name;
}

/** MP one plain attack costs (the server answers "no_mp" and does nothing when the character has less). */
function rogueAttackMpCost() {
    return Math.max(0, rogueNumber(character.mp_cost, 0));
}

function rogueAttack(target) {
    var request = null;
    var cost = rogueAttackMpCost();
    if (cost && character.mp < cost) {
        rogueSetPhase("waiting for mana");
        return;
    }
    var options = rogueDamageOptions();
    var burst = G.skills.mentalburst;
    var useBurst = (options.useMentalBurst ?? ROGUE_CONFIG.combat.useMentalBurst) && burst &&
        !target.immune && character.int >= (burst.requirements?.int || 64) &&
        character.mp >= cost + burst.mp && !is_on_cooldown("mentalburst") &&
        (target.hp <= character.attack * 0.6 || character.mp > character.max_mp * 0.6);
    var quick = !useBurst && (options.useQuickSkill ?? ROGUE_CONFIG.combat.useQuickSkill) &&
        target.hp > character.attack && rogueQuickSkill(options);
    if (useBurst || quick) {
        request = use_skill(useBurst ? "mentalburst" : quick, target);
        if (request && request.catch) request.catch(rogueNoop);
    }
    if (can_attack(target)) {
        var sentDistance = distance(character, target);
        request = attack(target);
        rogueWatchAttack(request, sentDistance);
    }
}

/** potions, loot, death */
function rogueUsePotions() {
    var t = now();
    if (character.rip ||
        (rogueRecoveryInFlight.use_hp && t - rogueRecoveryInFlight.use_hp < 2500) ||
        (rogueRecoveryInFlight.use_mp && t - rogueRecoveryInFlight.use_mp < 2500)) return;
    var c = ROGUE_CONFIG.combat;
    var hp = ratio(character.hp, character.max_hp);
    var cost = rogueAttackMpCost();
    var mpLow = character.mp < Math.max(c.mpPotionBelow * character.max_mp, cost * c.mpPotionMinAttacks);
    var mpEmergency = character.mp < Math.max(0.2 * character.max_mp, cost * c.mpEmergencyAttacks);
    var skill = null;
    if (hp < c.retreatBelow) skill = "use_hp";
    else if (mpEmergency) skill = "use_mp";
    else if (hp < c.hpPotionBelow) skill = "use_hp";
    else if (mpLow) skill = "use_mp";
    else if (hp < 1) skill = "use_hp";
    else if (character.mp < character.max_mp) skill = "use_mp";
    if (!skill || is_on_cooldown(skill)) return;
    if (skill === "use_hp" && quantity("hpot0") + quantity("hpot1") <= 0) {
        if (character.mp < character.max_mp && !is_on_cooldown("use_mp") && quantity("mpot0") + quantity("mpot1") > 0) skill = "use_mp";
        else return;
    }
    if (skill === "use_mp" && quantity("mpot0") + quantity("mpot1") <= 0) {
        if (hp < 1 && !is_on_cooldown("use_hp") && quantity("hpot0") + quantity("hpot1") > 0) skill = "use_hp";
        else return;
    }
    rogueRecoveryInFlight[skill] = now();
    Promise.resolve(use_skill(skill)).catch(rogueNoop).then(function () { rogueRecoveryInFlight[skill] = 0; });
}

/** Number of chests lying on the ground of this server (they disappear when the Rogue changes server). */
function rogueChestsOnGround() {
    var chests = typeof parent !== "undefined" ? parent.chests : null;
    var count = 0;
    if (!chests) return 0;
    for (var id in chests) count++;
    return count;
}

function rogueLootChests() {
    var t = now();
    if (t - rogueLastLootAt < ROGUE_CONFIG.combat.lootEveryMs) return;
    var chests = typeof parent !== "undefined" ? parent.chests : null;
    if (!chests) return;
    var any = false;
    for (var id in chests) { any = true; break; }
    if (!any || rogueFreeSlots() < 1) return;
    rogueLastLootAt = t;
    try {
        var request = loot();
        if (request && request.catch) request.catch(rogueNoop);
    } catch (_) { }
}

function rogueHandleDeath() {
    rogueSetPhase("dead, respawning");
    rogueRetreating = false;
    rogueTargetId = null;
    if (now() - rogueLastRespawnAt < 4000) return;
    rogueLastRespawnAt = now();
    rogueDeaths++;
    try {
        var request = respawn();
        if (request && request.catch) request.catch(function (error) { rogueLogError("respawn", error); });
    } catch (error) {
        rogueLogError("respawn", error);
    }
}

/** Low on HP with no potion left: Town out, rest until healthy, then the farm step walks back. Returns true while resting. */
function rogueRetreatStep() {
    var c = ROGUE_CONFIG.combat;
    var hp = ratio(character.hp, character.max_hp);
    if (rogueRetreating) {
        if (hp >= c.resumeAbove || now() - rogueRetreatStartedAt > 5 * 60 * 1000) { rogueRetreating = false; return false; }
        rogueSetPhase("resting");
        return true;
    }
    if (hp >= c.retreatBelow || quantity("hpot0") + quantity("hpot1") > 0) return false;
    rogueRetreating = true;
    rogueRetreatStartedAt = now();
    rogueSetPhase("retreating");
    game_log("Rogue: low on HP and out of potions, retreating to town.", "orange");
    rogueRunTask("town retreat", async function () {
        change_target(null);
        await smart_move("town");
    });
    return true;
}

/** one farming step (called every loop while nothing else is going on) */
function rogueTravelToCamp() {
    if (rogueTaskBusy || now() < rogueTravelRetryAt) return;
    var camp = rogueCampCenter();
    rogueSetPhase("travelling to the crabs");
    rogueRunTask("travel", async function () {
        try {
            await smart_move({ map: camp.map, x: camp.x, y: camp.y });
            rogueTravelFailures = 0;
        } catch (error) {
            rogueTravelFailures++;
            rogueTravelRetryAt = now() + Math.min(60000, 3000 * rogueTravelFailures);
            throw error;
        }
    });
}

function rogueIdleInCamp() {
    rogueSetPhase("waiting for crabs to respawn");
    var camp = rogueCampCenter();
    if (distance(character, camp) > 150) rogueMoveWithSmartMove(camp);
}

function rogueFarmStep(dtMs) {
    if (rogueInventoryBlocked()) {
        rogueSetPhase("waiting for inventory space");
        return;
    }
    if (!rogueAtCamp()) {
        rogueTravelToCamp();
        return;
    }
    rogueSetPhase("farming");
    var scan = rogueScanCamp();
    rogueOthersNow = scan.others;
    rogueOccupiedNow = rogueOthersNow.length >= ROGUE_CONFIG.camp.minOtherPlayers;
    rogueRecordActive(dtMs, rogueOccupiedNow);
    var crab = scan.target;
    if (!crab) {
        rogueTargetId = null;
        rogueIdleInCamp();
        return;
    }
    rogueTargetId = crab.id;
    rogueNoteTarget(crab);
    var focused = typeof get_targeted_monster === "function" ? get_targeted_monster() : null;
    if (!focused || focused.id !== crab.id) change_target(crab);
    var inReach = !crab.dead && !crab.rip && (!crab.target || crab.target === character.name) &&
        distance(character, crab) <= rogueAttackReach() && is_in_range(crab);
    if (inReach) rogueAttack(crab);
    if (rogueTooFarResync()) rogueApproach(crab, true);
    else if (!inReach) rogueApproach(crab, false);
}
