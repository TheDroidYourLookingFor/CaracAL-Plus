(function checkTrioRogueCombatModules() {
    var required = [
        [94, "TrioRogueMember", "trioRogueTick"],
        [96, "RogueRange", "rogueAttackReach"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio Rogue combat parts not loaded: " + missing.join(", ") + ". Check the module table in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function recordObservedKill(elapsed) {
    if (!observedFight) return false;
    elapsed = Math.max(1, elapsed || 0);

    if (trioLeads) {
        var stats = trainingStats[observedFight.mtype] || { kills: 0, totalMs: 0 };
        stats.kills++;
        stats.totalMs += elapsed;
        stats.lastMs = elapsed;
        stats.averageMs = stats.averageMs ? stats.averageMs * 0.75 + elapsed * 0.25 : elapsed;
        trainingStats[observedFight.mtype] = stats;
        set(TRAINING_STATS_KEY, trainingStats);
        if (typeof rememberAutoPeak === "function") rememberAutoPeak(observedFight.mtype);
    }
    if (typeof sampleFarming === "function") sampleFarming();
    farmBucket().kills++;
    observedFight = null;
    return true;
}

function on_disappear(entity, data) {
    if (entity && entity.mtype === "rudolph" && data && data.reason === "rescued" &&
        bossInterruptState && bossInterruptState.type === "rudolph") bossInterruptState.rescued = true;
    if (entity && data && (data.death === true || data.reason === "dead") && typeof farmBucket === "function" && typeof multiTargetSkillsAllowed === "function" && multiTargetSkillsAllowed() &&
        entity.type === "monster" && currentCombatType(entity.mtype) && trioMayFight(entity) &&
        !(observedFight && observedFight.id === entity.id)) {
        farmBucket().kills++;
    }
    if (!observedFight || !entity || entity.id !== observedFight.id) return;

    var wasKilled = !!(data && (data.death === true || data.reason === "dead"));
    if (wasKilled) recordObservedKill(now() - observedFight.startedAt);

    observedFight = null;
}

function defenseMultiplier(defense) {

    if (typeof damage_multiplier === "function") return damage_multiplier(defense);

    if (!defenseMultiplier._warned) { defenseMultiplier._warned = true; game_log("defenseMultiplier: using inline fallback (damage_multiplier unavailable)", "orange"); }
    return Math.min(1.32, Math.max(0.05, 1 - (
        Math.max(0, Math.min(100, defense)) * 0.00100 +
        Math.max(0, Math.min(100, defense - 100)) * 0.00100 +
        Math.max(0, Math.min(100, defense - 200)) * 0.00095 +
        Math.max(0, Math.min(100, defense - 300)) * 0.00090 +
        Math.max(0, Math.min(100, defense - 400)) * 0.00082 +
        Math.max(0, Math.min(100, defense - 500)) * 0.00070 +
        Math.max(0, Math.min(100, defense - 600)) * 0.00060 +
        Math.max(0, Math.min(100, defense - 700)) * 0.00050 +
        Math.max(0, defense - 800) * 0.00040) +
        Math.max(0, Math.min(50, 0 - defense)) * 0.00100 +
        Math.max(0, Math.min(50, -50 - defense)) * 0.00075 +
        Math.max(0, Math.min(50, -100 - defense)) * 0.00050 +
        Math.max(0, -150 - defense) * 0.00025
    ));
}

function dealsMagic(state) {
    return state.damageType === "magical" || state.ctype === "mage" || state.ctype === "priest";
}

/** As on the server: evasion dodges physical hits only, avoidance dodges everything. */
function hitChance(state, monster) {
    return Math.max(0.01, (dealsMagic(state) ? 1 : 1 - (monster.evasion || 0) / 100) * (1 - (monster.avoidance || 0) / 100));
}

/** Sends back many times the damage of physical hits, but on the server only to who has less than 75 range: from afar and with magic it is harmless. */
function returnsDamage(monster) {
    return (monster.dreturn || (G.monsters[monster.mtype] || {}).dreturn || 0) > 100;
}

function hurtsItself(state, monster) {
    return returnsDamage(monster) && !dealsMagic(state) && !(state.range >= 75);
}

/** Only plain attacks and pierces_immunity skills damage these. */
function monsterIsImmune(monster) {
    return !!(monster.immune || (G.monsters[monster.mtype] || {}).immune);
}

/** True when the live skill metadata declares pierces_immunity, preserving piercing Ranger volleys. */
function skillPiercesImmunity(name) {
    var skill = G.skills && G.skills[name];
    if (skill && skill.pierces_immunity === true) return true;
    return (name === "3shot" || name === "5shot") && (!skill || skill.pierces_immunity !== false);
}

/** True when monster immunity blocks a damage skill (conservative fallback when metadata is missing). */
function skillBlockedByImmunity(target, name) {
    return !!target && monsterIsImmune(target) && !skillPiercesImmunity(name);
}

/** Expected damage of one hit matching server doubled piercing, 2 + bonus/100 crit, 1hp and invincibility rules. */
function trioExpectedHit(attacker, monster, options) {
    if (!attacker || !monster) return 0;
    var opts = options || {};
    if (monsterStat(monster, "invincible")) return 0;
    if (!opts.ignoreReflect && hurtsItself(attacker, monster)) return 0;
    var accuracy = opts.ignoreAccuracy ? 1 : hitChance(attacker, monster);
    var critChance = opts.noCrit ? 0 : Math.min(1, Math.max(0, (attacker.crit || 0) / 100));
    if (monsterStat(monster, "1hp")) return (1 + critChance) * accuracy;
    var magical = opts.magical !== undefined ? opts.magical : dealsMagic(attacker);
    var defense = monsterStat(monster, magical ? "resistance" : "armor") || 0;
    var piercing = (magical ? attacker.rpiercing : attacker.apiercing) || 0;
    var skillPierce = opts.skillPierce || 0;
    var mult = opts.multiplier != null ? opts.multiplier : 1;
    var mitigation = defenseMultiplier(defense - piercing * 2 - skillPierce);
    var critBonus = Math.max(0, Number(attacker.critdamage) || 0);
    var critMultiplier = opts.noCrit ? 1 : 1 + critChance * (1 + critBonus / 100);
    return (attacker.attack || 0) * mult * mitigation * accuracy * critMultiplier;
}

function effectiveDps(state, monster) {
    if (hurtsItself(state, monster) || monsterStat(monster, "invincible")) return 0;
    return Math.max(1, trioExpectedHit(state, monster) * (state.frequency || 1) * 0.75);
}

function readyTrainingStates() {
    var states = freshTeamStates();
    var party = currentPartyMembership();
    var warrior = null;
    states.forEach(function (state) {
        if (state.name === CONFIG.leader) warrior = state;
    });
    if (!warrior || !warrior.readyForParty) return [];

    var missingPartyMember = TEAM.some(function (name) {
        if (party[name]) return false;
        if (name === character.name) return false;
        return !(name === CONFIG.leader && character.party === CONFIG.leader);
    });
    if (missingPartyMember) return [];

    return states.filter(function (state) {
        var dx = (state.x || 0) - (warrior.x || 0);
        var dy = (state.y || 0) - (warrior.y || 0);
        return !state.rip && state.hp > 0 && state.readyForParty && state.setupComplete &&
            state.serverRegion === warrior.serverRegion && state.serverId === warrior.serverId &&
            state.map === warrior.map && state.instance === warrior.instance &&
            Math.sqrt(dx * dx + dy * dy) <= CONFIG.followDistance * 3;
    });
}

/** Live visible player entity for a team member without reading a stale entity snapshot. */
function liveTrioMemberEntity(name) {
    if (!name) return null;
    if (name === character.name) return character;
    var entities = typeof parent !== "undefined" && parent.entities ? parent.entities : null;
    if (entities) {
        var direct = entities[name];
        if (direct && direct.type === "character") return direct;
    }
    return null;
}

/** Validates the small team directly against live player objects, party, instance, life, readiness and distance. */
function combatFormationStates() {
    var states = freshTeamStates();
    var leaderLive = liveTrioMemberEntity(CONFIG.leader);
    var leaderState = teamState[CONFIG.leader];
    var anchor = leaderLive || leaderState;
    if (!anchor) return [];
    var anchorMap = anchor.map;
    var anchorInstance = anchor.in !== undefined ? anchor.in : anchor.instance;
    var maxGap = CONFIG.followDistance * 3;
    var ready = [];
    for (var i = 0; i < states.length; i++) {
        var state = states[i];
        var entity = liveTrioMemberEntity(state.name);
        if (!entity || entity.rip || entity.dead || !(entity.hp > 0) || entity.visible === false ||
            !state.readyForParty || state.scriptPaused || !isCurrentPartyMember(entity)) continue;
        var entityInstance = entity.in !== undefined ? entity.in : entity.instance;
        if (entity.map !== anchorMap || entityInstance !== anchorInstance) continue;
        if (distance(anchor, entity) <= maxGap) ready.push(state);
    }
    return ready;
}

function combatProjection(monster, states) {
    var tank = null;
    var priest = null;
    states.forEach(function (state) {
        if (state.name === CONFIG.leader && !state.rip && state.hp > 0) tank = state;
        if (state.name === CONFIG.healer && !state.rip && state.hp > 0) priest = state;
    });
    var duty = Math.max(0, Math.min(1, CONFIG.priestHealingDutyFraction));
    var canHeal = false;
    if (tank && priest) {
        var healRange = (G.skills.heal && G.skills.heal.range) || priest.range || 0;
        var enoughMp = priest.mp >= Math.max((priest.mp_cost || 0) * CONFIG.priestMinimumHealCasts,
            Math.min(CONFIG.priestHealingReserveMp, (priest.max_mp || 0) * trioClassOption("priest", "potionMpBelow", priest.name)));
        canHeal = enoughMp && priest.mp > 0 && priest.map === tank.map && priest.instance === tank.instance &&
            Math.hypot(priest.x - tank.x, priest.y - tank.y) <= healRange * 0.90;
    }
    var healingPerSecond = canHeal ? Math.max(0, priest.heal || 0) * (priest.frequency || 1) * duty : 0;
    var dps = 0;
    states.forEach(function (state) {
        if (state.rip || state.hp <= 0) return;

        dps += effectiveDps(state, monster) * (state === priest && canHeal ? 1 - duty : 1);
    });
    var incomingMultiplier = !tank ? 1 : (monster.damage_type === "magical" ?
        defenseMultiplier((tank.resistance || 0) - 2 * (monster.rpiercing || 0)) :
        defenseMultiplier((tank.armor || 0) - 2 * (monster.apiercing || 0)));
    var hit = (monster.attack || 0) * incomingMultiplier;
    var potionHps = 0;
    var potion = G.items.hpot0;
    if (tank && tank.hpPotionCount > 0 && potion && potion.cooldown > 0) {
        (potion.gives || []).forEach(function (gain) {

            if (gain[0] === "hp") potionHps = gain[1] / (potion.cooldown / 1000) * 0.5;
        });
    }
    return { tank: tank, healingPerSecond: healingPerSecond, potionHps: potionHps,
        seconds: (monster.hp || 1) / Math.max(1, dps), singleHit: hit,
        incomingDps: hit * (monster.frequency || 1) };
}

function survivableCombat(monster, states, manualTarget) {
    var projection = combatProjection(monster, states);
    var tank = projection.tank;
    if (!tank || states.length < trioQuorum("minimumCombatMembers") ||
        ratio(tank.hp, tank.max_hp) < CONFIG.minimumPullHpRatio) return false;

    if (projection.singleHit > tank.max_hp * 0.40 ||
        (!manualTarget && projection.seconds > CONFIG.maxQuickKillSeconds)) return false;
    var recovery = projection.healingPerSecond + projection.potionHps;
    if (projection.incomingDps > recovery * 1.8) return false;
    var healthBudget = Math.max(0, tank.hp - tank.max_hp * trioClassOption(tank.ctype || "warrior", "retreatBelow", tank.name)) * 0.70;
    if (projection.incomingDps * projection.seconds > healthBudget + projection.healingPerSecond * projection.seconds) return false;
    var dodges = (monster.evasion || 0) > 30 && !(manualTarget && states.some(function (state) { return !state.rip && state.hp > 0 && dealsMagic(state); }));
    var untouchable = returnsDamage(monster) && !(manualTarget && states.some(function (state) { return !state.rip && state.hp > 0 && !hurtsItself(state, monster); }));
    return !dodges && !untouchable && (monster.avoidance || 0) <= 30 && (monster.reflection || 0) <= 10;
}

function manualTargetCanEngage(monster, states) {
    if (monsterMode === "auto" || !monster ||
        !trioMayFight(monster) ||
        !states || states.length < trioQuorum("minimumCombatMembers")) return false;

    var tank = null;
    states.forEach(function (state) {
        if (state.name === CONFIG.leader && !state.rip && state.hp > 0) tank = state;
    });
    return !!tank && ratio(tank.hp, tank.max_hp) >= CONFIG.minimumPullHpRatio;
}

function autoTrialCanEngage(monster, states) {
    if (monsterMode !== "auto" || !autoTrial || !monster ||
        autoTrial.monster !== monster.mtype || !states ||
        states.length < trioQuorum("minimumCombatMembers")) return false;

    var warrior = null;
    states.forEach(function (state) {
        if (state.name === CONFIG.leader && !state.rip && state.hp > 0) warrior = state;
    });
    return !!warrior && ratio(warrior.hp, warrior.max_hp) >= CONFIG.minimumPullHpRatio;
}

function autoPredictionCalibration(states) {
    var current = monsterPlanningStats(selectedMonster);
    var observed = observedKillSeconds(selectedMonster);
    if (!current || !observed) return 1;

    var raw = combatProjection(current, states).seconds;
    if (!Number.isFinite(raw) || raw <= 0) return 1;

    return Math.max(0.55, Math.min(1.60, observed / raw));
}

function nearestConfiguredThreatTargeting(name) {
    var nearest = null;
    var nearestDistance = Infinity;
    var threats = tickThreatEntities();
    for (var i = 0; i < threats.length; i++) {
        var entity = threats[i];
        if (!entity.visible) continue;
        if (!currentCombatType(entity.mtype) || entity.target !== name || multiTargetSkillsAllowed() && harmlessBystander(entity, 3)) continue;
        var range = distance(character, entity);
        if (range < nearestDistance) {
            nearestDistance = range;
            nearest = entity;
        }
    }
    return nearest;
}

/** True when a teammate is currently channelling a revival. */
function trioRevivalChannelActive(entity) {
    var revival = entity && entity.c && entity.c.revival;
    return !!(revival && (revival.ms == null || Number(revival.ms) > 0));
}

/** True when a gravestone is live, visible, in range, same instance, party member and not already reviving. */
function trioReviveMemberEligible(candidate, requireFullHp) {
    if (!CONFIG.enablePriestRevive || !candidate || candidate.type !== "character" ||
        !candidate.name || candidate.name === character.name) return false;
    if (typeof quantity === "function" && !(quantity("essenceoflife") > 0)) return false;
    var liveTarget = liveTrioMemberEntity(candidate.name);
    if (!liveTarget && candidate.id != null && typeof get_entity === "function") {
        try { liveTarget = get_entity(candidate.id); } catch (_) { liveTarget = null; }
    }
    if (!liveTarget || liveTarget.type !== "character" || !liveTarget.rip || liveTarget.dead ||
        liveTarget.visible === false || !isCurrentPartyMember(liveTarget)) return false;
    if (liveTarget.map && liveTarget.map !== character.map) return false;
    if (liveTarget.in != null && character.in != null && liveTarget.in !== character.in) return false;
    if (trioRevivalChannelActive(liveTarget)) return false;
    if (requireFullHp && !((liveTarget.hp || 0) >= (liveTarget.max_hp || 1))) return false;
    return is_in_range(liveTarget, "revive");
}

/**
 * skillReady() owns cooldown, pending-action, class/weapon, level, and MP checks.
 * The game API still rejects targeted skills whose entity went stale or out of
 * range, so repeat those checks immediately before queueing and let callers fall
 * through to their next safe action when the preflight fails.
 */
function roleCombatTargetReady(target, name) {
    var targets = Array.isArray(target) ? target : [target];
    if (!targets.length) return false;
    for (var i = 0; i < targets.length; i++) {
        var candidate = targets[i];
        if (name === "revive") {
            if (!trioReviveMemberEligible(candidate, true)) return false;
            continue;
        }
        if (!candidate || candidate.dead || candidate.rip || candidate.visible === false) return false;
        if (candidate.id != null && typeof get_entity === "function") {
            var liveTarget = null;
            try { liveTarget = get_entity(candidate.id); } catch (_) { liveTarget = null; }
            if (!liveTarget || liveTarget.dead || liveTarget.rip || liveTarget.visible === false) return false;
            candidate = liveTarget;
        }
        if (candidate.type === "monster" && trioSeasonalHold(candidate)) return false;
        if (!is_in_range(candidate, name)) return false;
    }
    return true;
}

function castRoleCombatSkill(name, target, reserveMp) {
    if (!skillReady(name, reserveMp)) return false;
    if (target && !roleCombatTargetReady(target, name)) return false;
    return castCombatSkill(name, target);
}

function trioFollowerTargetMatchesWarrior(target, leader) {
    return !!trioFollowerCombatTarget(target, leader);
}

function trioFollowerCombatTarget(target, leader) {
    if (target && target === trioHopperInSight()) return target;
    if (typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(target)) return target;
    var liveTarget = null;
    if (target && typeof get_entity === "function") {
        try { liveTarget = get_entity(target.id); } catch (_) { liveTarget = null; }
    }
    if (!(liveTarget && liveTarget.id === (target && target.id) &&
        liveTarget.type === "monster" && !liveTarget.dead && liveTarget.visible !== false &&
        leader && leader.name === CONFIG.leader && leader.readyForParty && !leader.rip && leader.hp > 0 &&
        leader.targetId === liveTarget.id && trioWarriorHolds(liveTarget) &&
        currentCombatType(liveTarget.mtype) && monsterIsSafeToClaim(liveTarget, liveTarget.mtype))) return null;
    return liveTarget;
}

/**
 * Franky and the Ice Golem kill any of the Trio within seconds, so someone else must hold them. True when this member
 * must not attack now. Scare (the Jack-o' orb) makes everything on the wearer let go.
 */
function trioRaidStandDown(target) {
    if (!target || TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) === -1) return false;
    var orb = character.slots && character.slots.orb;
    var canScare = !!(orb && orb.name === "jacko") && skillReady("scare");
    var onMe = trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && entity.target === character.name;
    }).length;
    if (canScare && (target.target === character.name || onMe >= 3) && castCombatSkill("scare")) return true;
    if (target.target && !isCurrentPartyMember(target.target)) return false;
    if (target.target === character.name) retreatFrom(target);
    else if (role === "priest") priestCombat(null, true);
    return true;
}

/** A piercing shot replaces a normal shot. Compare both against the same doubled-pierce effective defense. */
function trioPiercingWins(target, name) {
    if (!skillReady(name) || skillBlockedByImmunity(target, name) ||
        monsterStat(target, "invincible") || monsterStat(target, "1hp")) return false;
    var skill = G.skills[name], magic = name === "arcane_needle";
    var defense = (monsterStat(target, magic ? "resistance" : "armor") || 0) -
        ((magic ? character.rpiercing : character.apiercing) || 0) * 2;
    var pierce = (magic ? skill.rpiercing : skill.apiercing) || 0;
    return !!(magic && monsterStat(target, "reflection") && skill.no_reflection) ||
        defense > 0 && skill.damage_multiplier * defenseMultiplier(defense - pierce) > defenseMultiplier(defense);
}

/** Spend only surplus MP on the approved target when the allocation is large enough to justify base cost, or lethal. */
function mageDamage(target) {
    if (!followerCanAttackWarriorTarget(target)) return false;
    mageEnergize();
    mageReflect(target);
    var floor = Math.max(character.mp_cost || 0, Math.ceil(character.max_mp * CONFIG.burstFloor));
    if (CONFIG.burstMana > 0 && !skillBlockedByImmunity(target, "cburst") &&
        !monsterStat(target, "invincible") && !monsterStat(target, "1hp") &&
        target.hp > character.attack &&
        skillReady("cburst", floor) && roleCombatTargetReady(target, "cburst")) {
        var base = skillMpCost("cburst");
        var amount = Math.floor(Math.min(CONFIG.burstMana, availableCombatMp() - floor - base));
        var burstRatio = (G.skills.cburst && G.skills.cburst.ratio) || 0.5;
        var res = (monsterStat(target, "resistance") || 0) - (character.rpiercing || 0) * 2;
        var estDmg = amount * burstRatio * defenseMultiplier(res);
        var minAlloc = Math.min(CONFIG.burstMana, Math.max(base, 80));
        if (amount >= minAlloc || (amount > 0 && estDmg * 0.9 >= target.hp)) {
            performCombatAction("cburst", function () {
                return use_skill("cburst", [[target.id, amount]]);
            }, base + amount, target);
        }
    }
    return trioPiercingWins(target, "arcane_needle") && castRoleCombatSkill("arcane_needle", target);
}

/** Fan of Knives replaces the swing as soon as it hits two non-immune monsters. With less than half mana it waits for three. */
function rogueFan(target) {
    if (!multiTargetSkillsAllowed() || !skillReady("fanofknives") || !followerCanAttackWarriorTarget(target)) return false;
    if (skillBlockedByImmunity(target, "fanofknives")) return false;
    if (target.hp > character.attack * 40 && character.mp < skillMpCost("fanofknives") + 10 * (character.mp_cost || 0)) return false;
    var pack = nearbyMonsterTargets(5, "fanofknives", target);
    if (!pack.includes(target)) return false;
    if (trioLeads) trioVisibleEntities().forEach(function (entity) {
        if (pack.length < 5 && entity && entity.type === "monster" && !entity.dead && entity.visible && !entity.target && !pack.includes(entity) &&
            !skillBlockedByImmunity(entity, "fanofknives") &&
            currentCombatType(entity.mtype) && !trioSeasonalHold(entity) && harmlessBystander(entity) && is_in_range(entity, "fanofknives")) pack.push(entity);
    });
    return pack.length >= (ratio(character.mp, character.max_mp) < 0.5 ? 3 : 2) && castRoleCombatSkill("fanofknives", pack);
}

var rogueRoamAt = 0;

/** The field of the hunted monster when it is small, the monsters are weak and Fan of Knives is ready to be used there; else null. */
function rogueFanField() {
    var skill = G.skills.fanofknives, belt = character.slots && character.slots.belt, hunted = G.monsters[selectedMonster];
    if (role !== "rogue" || !skill || !trioLeads || character.cave || character.rip || CONFIG.useFan === false || !multiTargetSkillsAllowed() || character.level < skill.level ||
        !belt || belt.name !== "knifebelt" || !hunted || is_transporting(character) || character.c && character.c.town ||
        !harmlessBystander({ mtype: selectedMonster, hp: hunted.hp, attack: hunted.attack, frequency: hunted.frequency })) return null;
    var field = findTrainingDestination(selectedMonster), edge = field && field.map === character.map && field.boundary;
    return edge && edge[2] - edge[0] <= skill.range * 3 && edge[3] - edge[1] <= skill.range * 3 &&
        character.x >= edge[0] - 60 && character.x <= edge[2] + 60 && character.y >= edge[1] - 60 && character.y <= edge[3] + 60 ? edge : null;
}

/**
 * On a small field of weak monsters he does not run after single ones. He keeps walking to the spot from which the knives reach most of them,
 * a short way being worth more than a long one, and hits what is in reach meanwhile. When a safe focus cannot be fanned or struck after a brief grace,
 * he hands focus back to the normal approach without cancelling active travel prematurely.
 */
function rogueRoam(target) {
    var edge = (!target || target.mtype === selectedMonster) && rogueFanField(), skill = G.skills.fanofknives;
    if (!edge) {
        rogueRoam._idleSince = 0;
        return false;
    }
    var free = trioVisibleEntities().filter(function (entity) {
        return entity && entity.type === "monster" && entity.mtype === selectedMonster && (!entity.target || isCurrentPartyMember(entity.target)) && monsterIsSafeToClaim(entity, entity.mtype);
    });
    var closest = null, closestAway = Infinity, inReach = 0;
    free.forEach(function (entity) {
        if (!is_in_range(entity, "fanofknives")) return;
        var gap = distance(character, entity);
        inReach++;
        if (!closest || gap < closestAway) { closest = entity; closestAway = gap; }
    });
    var canSwing = !!(closest && is_in_range(closest));
    var fanNeed = typeof ratio === "function" && character.max_mp > 0 && ratio(character.mp, character.max_mp) < 0.5 ? 3 : 2;
    var canFan = inReach >= fanNeed;
    var spot = null, wantMove = false;
    var dueMove = now() - rogueRoamAt >= 250;
    if (dueMove) {
        var middleX = (edge[0] + edge[2]) / 2, middleY = (edge[1] + edge[3]) / 2, swingRange = Math.max(0, (character.range || 0) - 10), fanRange = Math.max(0, skill.range - 10);
        swingRange *= swingRange;
        fanRange *= fanRange;
        for (var x = edge[0] + 15; x < edge[2]; x += 30) for (var y = edge[1] + 15; y < edge[3]; y += 30) {
            var reached = 0, swings = false;
            for (var i = 0; i < free.length && !(reached > 4 && swings); i++) {
                var awayX = free[i].x - x, awayY = free[i].y - y, away = awayX * awayX + awayY * awayY;
                if (away < fanRange) reached++;
                if (away < swingRange) swings = true;
            }
            var score = Math.min(5, reached) + (swings ? 0.5 : 0) - Math.hypot(character.x - x, character.y - y) / 80 - Math.hypot(middleX - x, middleY - y) / 100;
            if ((!spot || score > spot.score) && can_move_to(x, y)) spot = { x: x, y: y, score: score };
        }
        wantMove = !!(spot && Math.hypot(character.x - spot.x, character.y - spot.y) > 15 && !(is_moving(character) && Math.hypot(character.going_x - spot.x, character.going_y - spot.y) < 15));
    }
    if (target && !canSwing && !canFan && (!wantMove || free.length < fanNeed)) {
        if (!rogueRoam._idleSince) rogueRoam._idleSince = now();
        if (now() - rogueRoam._idleSince >= 350) {
            rogueRoam._idleSince = 0;
            return false;
        }
    } else {
        rogueRoam._idleSince = 0;
    }
    if (smart.moving || travelPromise) cancelSmartTravel();
    if (dueMove) {
        rogueRoamAt = now();
        if (wantMove) {
            var moved = move(spot.x, spot.y);
            if (moved && moved.catch) moved.catch(function () {});
        }
    }
    if (canSwing) plainStrike(closest);
    else if (inReach > 1) rogueFan(closest);
    return true;
}

var trioSwiftAt = 0;

/** Rogue Swiftness lasts 45 minutes and makes attacks and steps faster. The Rogue keeps it on himself first, then on the team and the Merchant beside him. */
function trioSwiftness() {
    if (role !== "rogue" || now() < trioSwiftAt || trioTownCasting() || is_transporting(character) || !skillReady("rspeed", character.max_mp * 0.3)) return false;
    trioSwiftAt = now() + 2000;
    var needs = [character.name].concat(TEAM, CONFIG.merchant || []).filter(function (name, index, names) {
        var mate = trioVisiblePlayer(name), left = mate && mate.s && mate.s.rspeed ? Number(mate.s.rspeed.ms) : 0;
        return names.indexOf(name) === index && mate && !mate.rip && left < 60000 && distance(character, mate) < G.skills.rspeed.range;
    })[0];
    return !!needs && castCombatSkill("rspeed", trioVisiblePlayer(needs));
}

/** Whether the target has more left than this many plain hits take, so that an extra one is no waste. Every hit takes one from the Snowman, whatever its strength. */
function outlastsHits(target, hits) {
    return target.hp > (monsterStat(target, "1hp") ? 5 : character.attack * hits);
}

/** Use independent Rogue cooldowns between swings. Fan replaces a swing only on a safe pack. */
function rogueDamage(target) {
    if (!followerCanAttackWarriorTarget(target)) return false;
    var reserve = character.mp_cost || 0;
    if (!skillBlockedByImmunity(target, "mentalburst") && !monsterStat(target, "invincible") &&
        (target.hp <= character.attack * 0.6 || ratio(character.mp, character.max_mp) > 0.60)) {
        castRoleCombatSkill("mentalburst", target, reserve);
    }
    if (rogueFan(target)) return true;
    if (!monsterStat(target, "invincible") && outlastsHits(target, 1) && ratio(availableCombatMp(), character.max_mp) >= CONFIG.quickMp) {
        var didQuick = !skillBlockedByImmunity(target, "quickstab") && castRoleCombatSkill("quickstab", target, reserve);
        if (!didQuick && !skillBlockedByImmunity(target, "quickpunch")) castRoleCombatSkill("quickpunch", target, reserve);
    }
    return false;
}

/** The normal swing has its own cooldown. Never delay it just for a buff or debuff. */
function trioBasicStrike(target) {
    var cost = character.mp_cost || 0;
    if (availableCombatMp() >= cost && !hurtsItself(character, target) && followerCanAttackWarriorTarget(target) && can_attack(target)) {
        return performCombatAction("attack", function () { return attack(target); }, cost, target);
    }
    return false;
}

var warriorGearKey = alStorageKey(character.name, "Trio", "warriorHands");
var warriorGearState = null;
var warriorGearBusy = false;
var warriorGearNext = 0;
var warriorSugarNext = 0;
var warriorHands = ["mainhand", "offhand"];

function warriorItem(item) {
    return item ? { name: item.name, level: itemLevel(item), stat: item.stat_type || "", title: item.p || "", rid: item.rid || "" } : null;
}

function warriorMatches(item, spec) {
    return !spec ? !item : !!item && item.name === spec.name && itemLevel(item) === spec.level &&
        (!spec.rid || item.rid === spec.rid) && (item.stat_type || "") === spec.stat && (item.p || "") === spec.title;
}

function warriorCurrent() {
    return warriorHands.map(function (slot) { return warriorItem(character.slots[slot]); });
}

function warriorWearing(pair) {
    return warriorHands.every(function (slot, i) { return warriorMatches(character.slots[slot], pair[i]); });
}

function warriorGearSave(state) {
    if (set(warriorGearKey, state) === false) throw Error("could not save recovery gear");
    warriorGearState = state;
}

function warriorGearSafe() {
    return !character.rip && !scriptPaused && setupComplete && !maintenanceActive && !alIsStopped() &&
        !courierTransferActive && !courierEquipmentActive && !safeCraftPreviewActive && !safeCraftState.pending &&
        !character.q?.upgrade && !character.q?.compound && !character.c?.town && !character.stunned;
}

function warriorWeaponType(item) {
    var def = item && G.items[item.name];
    return def && (def.wtype || def.type);
}

function warriorTwoHanded(item) {
    return !!item && Object.prototype.hasOwnProperty.call(G.classes.warrior.doublehand || {}, warriorWeaponType(item));
}

function warriorUsableWeapon(item) {
    var def = item && G.items[item.name];
    return def && !item.buying && !item.b && !item.q && (!def.level || character.level >= def.level) &&
        (!def.class || def.class.includes("warrior"));
}

function warriorWeapons() {
    return [character.slots.mainhand, character.slots.offhand].concat(character.items).filter(warriorUsableWeapon)
        .sort(function (a, b) { return itemLevel(b) - itemLevel(a); });
}

/** Attack of a weapon with shiny bonus and nonlinear +7..+12 upgrade weights, using the game calculator when available. */
function warriorWeaponAttack(item) {
    if (!item || !item.name) return 0;
    if (typeof computedItemStats === "function") {
        var stats = computedItemStats(item);
        if (stats && Number.isFinite(Number(stats.attack))) return Number(stats.attack);
    }
    var def = G.items[item.name] || {};
    var attack = Number(def.attack) || 0;
    var step = Number(def.upgrade && def.upgrade.attack) || 0;
    var level = itemLevel(item);
    if (step && level > 0) {
        var weights = [1, 1, 1, 1, 1, 1, 1.25, 1.5, 2, 3, 1.25, 1.25];
        var totalWeight = 0;
        for (var lv = 1; lv <= level; lv++) {
            totalWeight += lv <= weights.length ? weights[lv - 1] : 1.25;
        }
        attack += step * totalWeight;
    }
    if (item.p === "shiny") {
        attack += 4;
        if (warriorTwoHanded(item)) attack += 3;
    }
    return attack;
}

/** The strongest eligible weapon of these kinds worn or in the bag, selected in a single pass with deterministic ties. */
function warriorBestWeapon(types) {
    var best = null, bestAtk = -Infinity, bestLvl = -1;
    var slots = character.slots || {};
    var bag = character.items || [];
    var total = 2 + bag.length;
    for (var i = 0; i < total; i++) {
        var item = i === 0 ? slots.mainhand : (i === 1 ? slots.offhand : bag[i - 2]);
        var def = item && G.items[item.name];
        if (!def || item.buying || item.b || item.q) continue;
        if (def.level && character.level < def.level) continue;
        if (def.class && !def.class.includes("warrior")) continue;
        if (types.indexOf(def.wtype || def.type) === -1) continue;
        var atk = warriorWeaponAttack(item);
        var lvl = itemLevel(item);
        if (!best || atk > bestAtk || (atk === bestAtk && (lvl > bestLvl || (lvl === bestLvl && item.name < best.name)))) {
            best = item;
            bestAtk = atk;
            bestLvl = lvl;
        }
    }
    return best;
}

var warriorMissingSince = 0;

/**
 * A weapon that was worn before the swaps can be upgraded, given a stat or replaced meanwhile, and then the saved one is never found again. After three
 * minutes, in which the Merchant may have it, its place is taken by another copy of it or else by what is in that hand. An empty hand does not count, he may
 * still bring the weapon back; only an off-hand that is gone for 20 minutes is given up. True when something changed.
 */
function warriorAdoptsChanged(pieces) {
    if (!pieces) return false;
    var pool = warriorWeapons(), missing = [];
    pieces.forEach(function (piece, hand) {
        if (!piece) return;
        var index = pool.findIndex(function (item) { return warriorMatches(item, piece); });
        if (index >= 0) pool.splice(index, 1);
        else missing.push(hand);
    });
    if (!missing.length) { warriorMissingSince = 0; return false; }
    if (!warriorMissingSince) warriorMissingSince = now();
    if (now() - warriorMissingSince < 180000) return false;
    var changed = false;
    missing.forEach(function (hand) {
        var index = pool.findIndex(function (item) { return item.name === pieces[hand].name; });
        var copy = index >= 0 ? pool.splice(index, 1)[0] : character.slots[warriorHands[hand]];
        if (!copy) {
            if (!hand || missing[0] === 0 || now() - warriorMissingSince < 1200000) return;
            pieces[hand] = null;
            changed = true;
            return;
        }
        pieces[hand] = warriorItem(copy);
        changed = true;
    });
    if (changed && warriorTwoHanded(pieces[0])) pieces[1] = null;
    if (changed) warriorMissingSince = 0;
    return changed;
}

/** Validate both hands before moving either. Reserve the original hand first when the other is flexible. */
function warriorLoadout(boss, original) {
    var names = boss ? [CONFIG.bossMain, CONFIG.bossOff] : [CONFIG.farmMain, CONFIG.farmOff];
    if (names[0] === "original" && names[1] === "original") return original;
    var pool = warriorWeapons(), pair = [null, null];
    var two = warriorTwoHanded(names[0] === "original" ? original[0] : { name: names[0] });
    if (two) names[1] = "empty";
    for (var i of (names[1] === "original" ? [1, 0] : [0, 1])) {
        if (i && names[i] === "empty") continue;
        if (i && names[i] === "original" && !original[i]) continue;
        var index = pool.findIndex(function (item) {
            return names[i] === "original" ? warriorMatches(item, original[i]) : item.name === names[i];
        });
        if (index < 0) return null;
        var item = pool.splice(index, 1)[0];
        if (!(two && !i) && !Object.prototype.hasOwnProperty.call(G.classes.warrior[warriorHands[i]] || {}, warriorWeaponType(item))) return null;
        pair[i] = warriorItem(item);
    }
    return pair;
}

function warriorGearWait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/** Re-read the bag after every server acknowledgement, including swaps between hands. */
async function warriorWear(pair) {
    async function change(slot, spec) {
        if (!warriorGearSafe()) throw Error("equipment busy");
        if (character.slots[slot]?.b) throw Error("bound equipment");
        var index = spec ? character.items.findIndex(function (item) { return warriorMatches(item, spec); }) : -1;
        if (spec && (index < 0 || character.items[index].b)) throw Error("missing " + spec.name);
        if (!spec && character.esize < 1) throw Error("one free slot needed");
        var reply = await Promise.race([spec ? equip(index, slot) : unequip(slot), warriorGearWait(2500).then(function () { throw Error("equipment timeout"); })]);
        if (reply?.failed || !warriorMatches(character.slots[slot], spec)) throw Error("equipment unconfirmed");
    }
    var off = character.slots.offhand;
    if (off && (!pair[1] || (!warriorMatches(character.slots.mainhand, pair[0]) && warriorMatches(off, pair[0]) && !character.items.some(function (item) { return warriorMatches(item, pair[0]); })))) await change("offhand", null);
    for (var i = 0; i < 2; i++) {
        if (!warriorMatches(character.slots[warriorHands[i]], pair[i])) await change(warriorHands[i], pair[i]);
    }
}

function warriorEmergency() {
    return [character].concat(visibleTeammates()).some(function (mate) {
        return !mate.rip && mate.hp > 0 && ratio(mate.hp, mate.max_hp) < CONFIG.swapStompHp;
    });
}

function warriorCanSwapSkill(name) {
    var skill = G.skills[name];
    return !!skill && multiTargetSkillsAllowed() && character.level >= (skill.level || 0) && !is_on_cooldown(name) &&
        !Object.prototype.hasOwnProperty.call(pendingCombatActions, combatCooldownKey(name)) &&
        availableCombatMp() >= skillMpCost(name) + (name === "cleave" ? warriorManaFloor() : character.mp_cost || 0) &&
        (name === "stomp" ? CONFIG.useStomp && CONFIG.swapStomp && warriorEmergency() :
            CONFIG.useCleave && CONFIG.swapCleave && ratio(character.mp, character.max_mp) > CONFIG.cleaveMp) &&
        safeAreaSkillTargets(name).length >= (name === "stomp" ? 1 : 2);
}

/** With a slow connection a change of weapons never fits between two swings. Right after a swing it costs less than half of the next one, and hitting three or more is worth that. */
function warriorSlowCleaveWorth() {
    return msToNextAttack() >= 750 / (character.frequency || 1) && safeAreaSkillTargets("cleave").length >= 3;
}

/** Only use the time between swings. A defensive stun takes priority when the party is hurt. */
function warriorTemporary(pair) {
    if (!CONFIG.swapCleave && !CONFIG.swapStomp && !CONFIG.swapSugar) return null;
    var spare = msToNextAttack() - (character.ping || 0) * 2;
    for (var name of ["stomp", "cleave"]) {
        if (name === "cleave" && spare < (pair[1] ? 480 : 240) && !warriorSlowCleaveWorth()) continue;
        if (!warriorCanSwapSkill(name) || skillReady(name)) continue;
        var types = [].concat(G.skills[name].wtype);
        var weapon = warriorBestWeapon(types);
        if (weapon && (!pair[1] || character.esize > 0)) return { pair: [warriorItem(weapon), null], skill: name };
    }
    if (!CONFIG.swapSugar || now() < warriorSugarNext || spare < 250 || character.s?.sugarrush ||
        !pair[1] || warriorWeaponType(pair[1]) === "shield" || pair.some(function (item) { return item && G.items[item.name]?.ability === "sugarrush"; })) return null;
    var candy = null, candyLvl = -1;
    var slots = character.slots || {}, bag = character.items || [];
    for (var s = 0; s < 2 + bag.length; s++) {
        var entry = s === 0 ? slots.mainhand : (s === 1 ? slots.offhand : bag[s - 2]);
        var def = entry && G.items[entry.name];
        if (!def || entry.buying || entry.b || entry.q || (def.level && character.level < def.level)) continue;
        if (entry.name !== "candycanesword" && entry.name !== "ololipop") continue;
        var elvl = itemLevel(entry);
        if (!candy || elvl > candyLvl) { candy = entry; candyLvl = elvl; }
    }
    if (candy) return { pair: [pair[0], warriorItem(candy)], skill: "sugar" };
}

/** Save the recovery pair before the first change so reconnects can finish an interrupted swap. */
async function warriorGearTick() {
    if (!warriorGearState && !CONFIG.warriorSwap) return;
    if (warriorGearBusy || now() < warriorGearNext || !warriorGearSafe() || character.cc >= 100) return;
    if (warriorHands.some(function (slot) { return character.slots[slot]?.b; })) return;
    var plan = trioCombatPlan;
    var hold = (typeof trioHoldActive !== "undefined" && trioHoldActive) || !!(plan && plan.supportOnly);
    var target = !hold && plan && plan.id && now() - plan.at <= TRIO_COMBAT_PLAN_MAX_AGE_MS && get_entity(plan.id);
    var state = warriorGearState;
    if (!state?.restore && CONFIG.warriorSwap && (hold || !target || target.dead || character.cave || character.s?.penalty_cd || !trioMayFight(target))) return;
    if (!state && !character.slots.mainhand) return;
    warriorGearBusy = true;
    try {
        if (!state) {
            state = { original: warriorCurrent() };
            warriorGearSave(state);
        }
        if (warriorAdoptsChanged(state.original)) { state.restore = null; warriorGearSave(state); }
        if (state.restore || !CONFIG.warriorSwap) {
            await warriorWear(CONFIG.warriorSwap ? state.restore : state.original);
            state.restore = null;
            warriorGearSave(CONFIG.warriorSwap ? state : null);
            return;
        }
        var boss = isTrioListedBossType(target.mtype) || TRIO_RAID_BOSS_TYPES.includes(target.mtype) ||
            (typeof bossInterruptState !== "undefined" && bossInterruptState?.type === target.mtype && !bossInterruptState.gather);
        var pair = warriorLoadout(boss, state.original);
        if (!pair) {
            if (!warriorWearing(state.original)) await warriorWear(state.original);
            throw Error((boss ? "boss" : "farm") + " loadout unavailable");
        }
        var same = warriorWearing(pair);
        var temp = same && is_in_range(target) && warriorTemporary(pair);
        if (same && !temp) return;
        state.restore = warriorCurrent();
        warriorGearSave(state);
        await warriorWear(temp ? temp.pair : pair);
        if (temp) {
            try {
                if (temp.skill === "sugar") {
                    warriorSugarNext = now() + 3500;
                    await warriorGearWait(Math.min(1200, msToNextAttack() + (character.ping || 0) + 150));
                } else if (CONFIG.warriorSwap && warriorGearSafe() && !(typeof trioHoldActive !== "undefined" && trioHoldActive) && warriorCanSwapSkill(temp.skill)) {
                    var current = trioCombatPlan;
                    var live = current && current.id === plan.id && !current.supportOnly &&
                        now() - current.at <= TRIO_COMBAT_PLAN_MAX_AGE_MS && get_entity(current.id);
                    var victims = live && !live.dead && !character.cave &&
                        trioMayFight(live) && !monsterStat(live, "invincible") && safeAreaSkillTargets(temp.skill);
                    var minVictims = temp.skill === "stomp" ? 1 : 2;
                    if (victims && victims.length >= minVictims) {
                        castRoleCombatSkill(temp.skill, victims, temp.skill === "cleave" ? warriorManaFloor() : (character.mp_cost || 0));
                    }
                }
            } finally {
                await warriorWear(state.restore);
            }
        }
        state.restore = null;
        warriorGearSave(state);
        warriorGearNext = now() + (temp ? 500 : 750);
    } catch (error) {
        if (state?.restore && warriorGearSafe()) {
            try {
                await warriorWear(state.restore);
                state.restore = null;
                warriorGearSave(state);
            } catch (_) {}
        }
        warriorGearNext = now() + (state?.restore ? 3000 : 15000);
        trioActivity("gear", "Warrior swap paused · " + (error?.reason || error?.message || "equipment change failed"), "warning");
    } finally {
        warriorGearBusy = false;
    }
}

if (role === "warrior") {
    warriorGearState = get(warriorGearKey) || null;
    trioInterval(warriorGearTick, 125);
}

/** How far the rest of this map's route is walked: up to the next door, Town cast or the end. With whole, the walking on all maps to come counts too. */
function trioWalkLeft(whole) {
    var x = character.real_x, y = character.real_y, left = 0, steps = smart.moving && smart.plot || [];
    if (character.moving) {
        left = Math.hypot(character.going_x - x, character.going_y - y);
        x = character.going_x; y = character.going_y;
    }
    for (var i = 0; i < steps.length; i++) {
        var jump = steps[i].transport || steps[i].town;
        if (jump && !whole) break;
        if (!jump) left += Math.hypot(steps[i].x - x, steps[i].y - y);
        x = steps[i].x; y = steps[i].y;
    }
    return left;
}

/** War Cry makes everybody near faster for a few seconds: on the road it is called when all walk together and still have a way to go. */
function trioTravelWarcry() {
    if (!CONFIG.enableWarcry || character.rip || scriptPaused || !setupComplete || alIsStopped() || character.cave || !smart.moving || !smart.found ||
        trioTownCasting() || is_transporting(character) || character.s && character.s.warcry || TEAM.length < 2) return;
    var resting = trioRestingMembers();
    var expected = TEAM.length - resting.length;
    if (expected < 2) return;
    var mates = visibleTeammates().filter(function (mate) { return resting.indexOf(mate.name) < 0; });
    if (mates.length !== expected || !partyWithinRange(500, mates) || !mates.every(function (mate) {
        return mate.moving && !(mate.c && mate.c.town);
    })) return;
    if (trioWalkLeft() < 400) return;
    castRoleCombatSkill("warcry", null, warriorManaFloor());
}

if (role === "warrior") trioInterval(trioTravelWarcry, 400);

/** What damage skills leave the Warrior: enough for Hard Shell. In the long run they cost what the potions give, with or without it. */
function warriorManaFloor() {
    var shell = G.skills.hardshell;
    if (role !== "warrior" || !shell || character.level < (shell.level || 0)) return character.mp_cost || 0;
    return Math.min(skillMpCost("hardshell"), 0.35 * character.max_mp) + (character.mp_cost || 0);
}

function warriorDamage(target) {
    var reserve = character.mp_cost || 0, floor = warriorManaFloor();
    if (CONFIG.enableWarcry && !(character.s && character.s.warcry) && skillReady("warcry", floor) && partyWithinRange(600)) {
        castRoleCombatSkill("warcry", null, floor);
    }
    if (monsterStat(target, "1hp")) castRoleCombatSkill("taunt", target, reserve);
    if (!multiTargetSkillsAllowed() || warriorGearBusy || warriorGearState?.restore ||
        (typeof trioHoldActive !== "undefined" && trioHoldActive)) return;
    if (ratio(character.mp, character.max_mp) > CONFIG.cleaveMp && skillReady("cleave", floor)) {
        var cleaveVictims = safeAreaSkillTargets("cleave");
        if (cleaveVictims.length >= 2) castRoleCombatSkill("cleave", cleaveVictims, floor);
    }
    var stompNeed = CONFIG.warriorSwap ? (warriorEmergency() ? 1 : Infinity) : 2;
    if (stompNeed < Infinity && skillReady("stomp", reserve)) {
        var stompVictims = safeAreaSkillTargets("stomp");
        if (stompVictims.length >= stompNeed) castRoleCombatSkill("stomp", stompVictims, reserve);
    }
}

/** Hits warm the frozen Reindeer up instead of hurting it, and the healing earns the points. A Heal gives it 2.5 times what an attack does. */
function priestWarmsUp(target) {
    var definition = G.monsters[target.mtype];
    if (!definition || !definition.rescue) return false;
    var cost = character.mp_cost || 0;
    if (availableCombatMp() >= CONFIG.priestHealingReserveMp + cost && can_attack(target)) performCombatAction("heal", function () { return heal(target); }, cost);
    return true;
}

var PRIEST_HEAL_POINTS = 1.8;

/**
 * At a strong shared boss the server counts health that a heal really gives back 1.8 times, for everybody who has hit the boss, strangers too. A Priest helps
 * and earns far more that way than with an attack of his. Under 120 attack a hundredth of it counts, so the Grinch and the Snowman are left out. True when
 * the Heal was used instead of an attack. Party Heal has a cooldown of its own.
 */
function priestHealsFighters(target) {
    var definition = G.monsters[target.mtype] || {};
    if (!definition.cooperative || definition.rescue || definition["1hp"] || !((target.attack || definition.attack || 0) >= 120)) return false;
    var heals = character.heal || character.attack, partyHeals = trioPartyHealOutput(), gains = 0, patient = null, most = 0;
    trioVisibleEntities().concat(character).forEach(function (ally) {
        if (ally !== character && ally.type !== "character" || ally.rip || ally.npc || !ally.s || !ally.s.coop || String(ally.s.coop.id) !== String(target.id)) return;
        var missing = Math.max(0, ally.max_hp - ally.hp);
        if (ally === character || character.party && ally.party === character.party) gains += Math.min(missing, partyHeals);
        if (Math.min(missing, heals) > most && (ally === character || is_in_range(ally, "heal"))) {
            most = Math.min(missing, heals);
            patient = ally;
        }
    });
    var cost = character.mp_cost || 0, mana = ratio(character.mp, character.max_mp);
    if (gains >= 1.5 * partyHeals && mana > 0.45 && now() - lastPriestPartyHealAt >= 800 && skillReady("partyheal", 2 * cost) && castRoleCombatSkill("partyheal", null, 2 * cost)) {
        lastPriestPartyHealAt = now();
    }
    if (!patient || mana < 0.25 || most * PRIEST_HEAL_POINTS <= trioExpectedHit(character, target) * 1.15 || !can_heal(patient)) return false;
    return !!healWithoutInspecting(patient, target);
}

/** What Party Heal gives each member at this level. */
function trioPartyHealOutput() {
    return (G.skills.partyheal && G.skills.partyheal.levels || [[0, 400]]).reduce(function (output, step) { return character.level >= step[0] ? step[1] : output; }, 400);
}

function priestDamage(target) {
    if (priestWarmsUp(target)) return;
    var raidBoss = TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) !== -1 || (target.attack || 0) >= 800;
    var reserve = priestStrengthens(target, raidBoss);
    if (priestHealsFighters(target)) return;
    if (raidBoss && visibleTeammates().some(function (mate) { return !mate.rip && ratio(mate.hp, mate.max_hp) < 0.95; })) return;
    if (!(character.mp_cost > 0) || availableCombatMp() >= reserve) trioBasicStrike(target);
}

/** Dark Blessing and Curse have cooldowns of their own and take nothing from a heal but mana, which the returned reserve protects. */
function priestStrengthens(target, raidBoss) {
    var boss = isTrioListedBossType(target.mtype) || raidBoss;
    var reserve = Math.max(CONFIG.priestHealingReserveMp, boss ? 0.4 * character.max_mp : 0) + (character.mp_cost || 0);
    if (ratio(character.mp, character.max_mp) > 0.80 && ratio(character.hp, character.max_hp) > 0.80 &&
        !character.s?.darkblessing) castRoleCombatSkill("darkblessing", null, reserve);
    if (!monsterIsImmune(target) && !target.s?.cursed && ratio(character.mp, character.max_mp) > 0.50 &&
        ((target.attack || 0) > 80 || (target.max_hp || 0) > 3000)) {
        castRoleCombatSkill("curse", target, reserve);
    }
    return reserve;
}

var pullingOut = { id: null, since: 0 };

/** In a hunt fought one at a time the Warrior taunts from a distance and lets the monster come, away from its pack. True while he waits. */
function pullOneOut(target) {
    if (typeof monsterHuntOneAtATime !== "function" || !monsterHuntOneAtATime()) return false;
    var gap = distance(character, target);
    if (gap <= character.range + 10 || !is_in_range(target, "taunt")) return false;
    if (pullingOut.id !== target.id) pullingOut = { id: target.id, since: now() };
    if (now() - pullingOut.since > 5000) return false;
    if (!target.target) {
        if (skillReady("taunt")) castRoleCombatSkill("taunt", target);
        return true;
    }
    return target.target === character.name && (target.range || (G.monsters[target.mtype] || {}).range || 0) < 100;
}

/** Drops aggro with Jack-o' Scare when a dangerous non-target mob (such as Fireroamer during Grinch) jumps the Warrior. */
function warriorScareUnwanted(target) {
    var orb = character.slots && character.slots.orb;
    if (!orb || orb.name !== "jacko" || !skillReady("scare")) return false;
    var hurt = ratio(character.hp, character.max_hp) < 0.70;
    var threat = trioVisibleEntities().some(function (entity) {
        if (!entity || entity.type !== "monster" || entity.dead || entity.target !== character.name) return false;
        if (target && entity.id === target.id) return false;
        if (currentCombatType(entity.mtype) || monsterIsImmune(entity)) return false;
        var attack = Number(entity.attack || (G.monsters[entity.mtype] || {}).attack || 0);
        return hurt || !trioMayFight(entity) || attack >= 400;
    });
    return threat && castCombatSkill("scare");
}

/** Hard Shell grants armor but cuts movement speed for eight seconds. Unknown attack types keep the defensive fallback. */
function warriorNeedsArmor(target) {
    function physicalThreat(entity) {
        if (!entity || entity.dead || entity.target !== character.name) return false;
        var damage = monsterStat(entity, "damage_type");
        return !damage || damage === "physical";
    }
    return physicalThreat(target) || trioVisibleEntities().some(function (entity) {
        return entity && entity.type === "monster" && physicalThreat(entity);
    });
}

function warriorCombat(target) {
    if (warriorScareUnwanted(target)) return;
    if (target && !trioMayFight(target)) {
        setPrivateCombatTarget(null);
        return;
    }

    var warriorState = freshWarriorState();
    if (warriorState && warriorState.targetId && target && target.id !== warriorState.targetId && !(typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(target))) {
        setPrivateCombatTarget(null);
        return;
    }

    if (target && !currentCombatType(target.mtype)) {
        setPrivateCombatTarget(null);
        return;
    }

    if (!target) return;
    if (typeof grinchHold === "function" && grinchHold(target)) return;
    if (typeof grinchLead !== "undefined" && grinchLead) {
        if (is_in_range(target)) trioBasicStrike(target);
        return;
    }
    if (hurtsItself(character, target)) {
        gatherWarriorPack(target);
        if (distance(character, target) > 60) moveToward(target, 40, true);
        return;
    }
    if (!is_in_range(target) && distance(character, target) > character.range + 50 &&
        !(typeof monsterHuntOneAtATime === "function" && monsterHuntOneAtATime()) && skillReady("charge")) {

        if (castRoleCombatSkill("charge")) return;
    }

    if (target.target && target.target !== character.name && isCurrentPartyMember(target.target) &&
        skillReady("taunt") && is_in_range(target, "taunt")) {
        if (castRoleCombatSkill("taunt", target)) return;
    }

    if (!target.target && TEAM.length > 1 && !(typeof trioHoldActive !== "undefined" && trioHoldActive) && distance(character, target) > character.range + 15 && is_in_range(target, "taunt") &&
        !trioCooperativeBoss(target) && !(typeof monsterHuntOneAtATime === "function" && monsterHuntOneAtATime())) castRoleCombatSkill("taunt", target);

    if (ratio(character.hp, character.max_hp) < 0.55 && character.level >= 60 &&
        skillReady("hardshell") && warriorNeedsArmor(target)) {
        if (castRoleCombatSkill("hardshell")) return;
    }

    if (pullOneOut(target)) return;

    gatherWarriorPack(target);
    warriorDamage(target);

    if (!is_in_range(target)) {
        if (warriorChases(target)) moveToward(warriorChasePoint(target), 5);
        else moveToward(target, Math.max(10, character.range * 0.65), true);
    } else {
        trioBasicStrike(target);
        if (warriorChases(target) && distance(character, target) > character.range * 0.4) moveToward(warriorChasePoint(target), 5);
    }
}

/** Where a walking boss will be in 0.8 seconds. */
function warriorChasePoint(target) {
    var dx = (target.going_x ?? target.x) - target.x, dy = (target.going_y ?? target.y) - target.y, left = Math.hypot(dx, dy) || 1;
    var ahead = Math.min(left, (target.speed || 0) * 0.8) / left;
    return { map: target.map, x: target.x + dx * ahead, y: target.y + dy * ahead };
}

/** True for a walking shared boss that is after somebody else. */
function warriorChases(target) {
    return !!target.moving && target.target !== character.name && trioCooperativeBoss(target) && TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) === -1;
}

function approvedExtraTarget(entity) {
    return entity && entity.type === "monster" && !entity.dead && entity.visible && !hurtsItself(character, entity) &&
        !trioSeasonalHold(entity) && currentCombatType(entity.mtype) && entity.target && isCurrentPartyMember(entity.target);
}

/** Dies to one hit of this strength without relying on crits, using doubled piercing. */
function dyingToOneShot(entity, multiplier) {
    if (monsterStat(entity, "invincible")) return false;
    if (monsterStat(entity, "avoidance") || monsterStat(entity, "evasion") || monsterStat(entity, "reflection")) return false;
    if (monsterStat(entity, "1hp")) return (entity.hp || Infinity) <= 1;
    var magic = role === "priest" || role === "mage";
    var defense = (monsterStat(entity, magic ? "resistance" : "armor") || 0) -
        ((magic ? character.rpiercing : character.apiercing) || 0) * 2;
    return character.attack * multiplier * 0.9 * defenseMultiplier(defense) >= (entity.hp || Infinity);
}

/** A loose monster of the hunted kind that a volley may hit: it dies at once, or in a few hits without hurting anyone. */
function looseAndDying(entity, multiplier) {
    return !!entity && entity.type === "monster" && !entity.dead && !!entity.visible && !hurtsItself(character, entity) &&
        !trioSeasonalHold(entity) && currentCombatType(entity.mtype) && !entity.target &&
        (dyingToOneShot(entity, multiplier) || harmlessBystander(entity, 3));
}

/** A weak monster of any kind that dies in a few hits and hardly hurts. */
function harmlessBystander(entity, hits) {
    var definition = G.monsters[entity.mtype] || {};
    return !definition.cooperative && !definition.special && !hurtsItself(character, entity) && (entity.attack || definition.attack || 0) * (entity.frequency || definition.frequency || 1) < character.max_hp * 0.01 &&
        (entity.hp || 0) <= (character.attack || 0) * (hits || 4);
}

var clearingBystander = null;

/** Single hits on what stands in reach while the hunted monster is not: first what bites one of ours, and while there is no target at all also what does not. */
function clearBystanders(target) {
    if ((typeof trioHoldActive !== "undefined" && trioHoldActive) || character.c && character.c.town || is_transporting(character)) return false;
    var cost = character.mp_cost || 0;
    if (availableCombatMp() < cost) return false;
    var idlePullOk = !(typeof monsterHuntOneAtATime === "function" && monsterHuntOneAtATime());
    if (idlePullOk && !trioLeads) {
        var leader = freshWarriorState();
        if (!leader || leader.rip || !leader.readyForParty || !(leader.hp > 0) ||
            combatFormationStates().length < trioQuorum("minimumCombatMembers")) idlePullOk = false;
    } else if (idlePullOk && trioLeads && combatFormationStates().length < trioQuorum("minimumCombatMembers")) {
        idlePullOk = false;
    }
    var best = null, bestScore = Infinity, entities = trioVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        if (!entity || entity.type !== "monster" || entity.dead || !entity.visible || trioSeasonalHold(entity) ||
            (CONFIG.neverAttackMonsterTypes || []).indexOf(entity.mtype) !== -1 || !harmlessBystander(entity, now() - trioFillAt < 1000 ? TRIO_FILL_HITS : 4)) continue;
        var bites = !!entity.target && isCurrentPartyMember(entity.target);
        if (!bites && (!idlePullOk || target || entity.target || now() - trioFillAt < 1000 && !trioSameField(entity, findTrainingDestination(selectedMonster))) || !trioMayFight(entity) || !can_attack(entity)) continue;
        var score = distance(character, entity) + (bites ? 0 : 10000);
        if (score < bestScore) { best = entity; bestScore = score; }
    }
    if (!best) return false;
    clearingBystander = best;
    try { return performCombatAction("attack", function () { return attack(best); }, cost, best); } finally { clearingBystander = null; }
}

/** While nobody leads, a follower strikes back at what bites him, and steps away from it when he is badly hurt. */
function followerDefends() {
    var biter = tickThreatEntities().filter(function (entity) { return entity.target === character.name && entity.visible && !entity.dead; }).sort(function (a, b) { return distance(character, a) - distance(character, b); })[0];
    if (!biter) return false;
    if (ratio(character.hp, character.max_hp) < CONFIG.retreatBelow) {
        set_message("Retreating");
        retreatFrom(biter);
        return true;
    }
    var cost = character.mp_cost || 0;
    if (returnsDamage(biter) || TRIO_RAID_BOSS_TYPES.indexOf(biter.mtype) !== -1 || (CONFIG.neverAttackMonsterTypes || []).indexOf(biter.mtype) !== -1 || availableCombatMp() < cost) return false;
    clearingBystander = biter;
    try { if (can_attack(biter)) performCombatAction("attack", function () { return attack(biter); }, cost, biter); } finally { clearingBystander = null; }
    return false;
}

var trioFillAt = 0;
var TRIO_FILL_HITS = 20;

/** Whether this kind lives in the same field as the hunted monster. Neighbours from the next field are left alone. */
function trioSameField(entity, field) {
    var edge = field && field.boundary, x = edge ? (edge[0] + edge[2]) / 2 : field && field.x, y = edge ? (edge[1] + edge[3]) / 2 : field && field.y;
    return !!field && ((G.maps[field.map] || {}).monsters || []).some(function (pack) {
        return pack.type === entity.mtype && (pack.boundaries || (pack.boundary ? [[field.map].concat(pack.boundary)] : [])).some(function (area) {
            return area[0] === field.map && x >= area[1] && y >= area[2] && x <= area[3] && y <= area[4];
        });
    });
}

/**
 * A fighter who plays alone does not stand still while the hunted monster is on its way back: he walks to the nearest weak
 * monster of the same field and kills it. The hunted one comes first again as soon as it is there.
 */
function trioFillWait() {
    if (!trioLeads || TEAM.length > 1 || character.cave || character.c && character.c.town || is_transporting(character)) return false;
    var field = findTrainingDestination(selectedMonster), near = null, nearest = Infinity;
    if (!field || field.map !== character.map) return false;
    var edge = field.boundary || [field.x - 250, field.y - 250, field.x + 250, field.y + 250];
    if (character.x < edge[0] - 150 || character.x > edge[2] + 150 || character.y < edge[1] - 150 || character.y > edge[3] + 150) return false;
    var started = trioVisibleEntities().filter(trioHalfDone)[0];
    if (started) {
        moveToward(started, Math.max(10, character.range * 0.8));
        return true;
    }
    trioVisibleEntities().forEach(function (entity) {
        if (!entity || entity.type !== "monster" || entity.dead || !entity.visible || trioSeasonalHold(entity) || !trioMayFight(entity) ||
            (CONFIG.neverAttackMonsterTypes || []).indexOf(entity.mtype) !== -1 || !harmlessBystander(entity, TRIO_FILL_HITS) || !trioSameField(entity, field) ||
            entity.x < edge[0] - 60 || entity.x > edge[2] + 60 || entity.y < edge[1] - 60 || entity.y > edge[3] + 60) return;
        var away = distance(character, entity);
        if (away < nearest) { near = entity; nearest = away; }
    });
    if (!near) return false;
    trioFillAt = now();
    if (is_in_range(near)) holdTrioPosition();
    else moveToward(near, Math.max(10, character.range * 0.8));
    return true;
}

/**
 * Followers have nothing to do while the Warrior has no target for them, so with multi-target on they shoot
 * what the party already holds and clear the ones around them that die at once.
 */
function sweepWeakMonsters() {
    if ((typeof trioHoldActive !== "undefined" && trioHoldActive) || !multiTargetSkillsAllowed() || parent.is_pvp ||
        (G.maps[character.map] && G.maps[character.map].pvp)) return false;
    var leader = freshWarriorState();
    if (!leader || leader.rip || !leader.readyForParty ||
        (!trioLeads && ((leader.map && leader.map !== character.map) ||
            (leader.destination && leader.destination.map && leader.destination.map !== character.map))) ||
        combatFormationStates().length < trioQuorum("minimumCombatMembers")) return false;
    var mpRatio = ratio(character.mp, character.max_mp);
    if (role === "ranger" && mpRatio > 0.30) {
        if (typeof trioBestRangerVolley === "function") {
            var volley = trioBestRangerVolley(null, { mp3: 0.30, mp5: 0.30, min3: 2, min5: 4 });
            if (volley && castRoleCombatSkill(volley.skill, volley.pack)) return true;
        } else {
            var volleys = [["5shot", 5, 4], ["3shot", 3, 2]];
            for (var i = 0; i < volleys.length; i++) {
                if (!skillReady(volleys[i][0])) continue;
                var pack = nearbyMonsterTargets(volleys[i][1], volleys[i][0], null);
                if (pack.length >= volleys[i][2] && castRoleCombatSkill(volleys[i][0], pack)) return true;
            }
        }
    }
    var cost = character.mp_cost || 0;
    if (typeof availableCombatMp === "function" && availableCombatMp() < cost) return false;
    var weak = null, nearest = Infinity;
    var entities = trioVisibleEntities();
    for (var j = 0; j < entities.length; j++) {
        var entity = entities[j];
        if (!entity || (weak && weak.target && !entity.target)) continue;
        if (!(approvedExtraTarget(entity) || looseAndDying(entity, 1)) || !can_attack(entity)) continue;
        var range = distance(character, entity);
        if (!weak || (entity.target && !weak.target) || range < nearest) {
            weak = entity;
            nearest = range;
        }
    }
    return !!weak && performCombatAction("attack", function () { return attack(weak); }, cost, weak);
}

/** Burning or petrifying monsters are never pulled on purpose. */
function riskyPull(entity) {
    var abilities = entity.abilities || (G.monsters[entity.mtype] || {}).abilities || {};
    return Object.keys(abilities).some(function (name) { return /burn|stone|freeze|poison|curse/.test(name); });
}

var trioImpactStats = null;
function trioImpactWindow() {
    var key = character.map + "/" + character.in;
    if (!trioImpactStats || trioImpactStats.zone !== key || trioImpactStats.rip !== character.rip) {
        trioImpactStats = { zone: key, rip: character.rip, pending: new Map(), seen: new Map(),
            samples: [], damage: [], expired: 0, emergencyMisses: 0, estimatedOverheal: 0 };
    }
    return trioImpactStats;
}

/** Only compact totals leave the runner. Raw samples and projectile IDs stay local. */
function trioImpactSummary() {
    if (role !== "priest" && !trioLeads) return null;
    var state = trioImpactWindow();
    var error = 0;
    for (var sample of state.samples) error += Math.abs(sample.predictedHp - sample.actualHp);
    return {
        samples: state.samples.length,
        meanHpError: state.samples.length ? Math.round(error / state.samples.length) : null,
        expired: state.expired,
        emergencyMisses: state.emergencyMisses,
        estimatedOverheal: Math.round(state.estimatedOverheal),
        pressureEnabled: trioLeads && CONFIG.pullPressureVeto === true,
        pressureHolds: state.pressureHolds || 0
    };
}

function trioImpactCleanup() {
    var state = trioImpactWindow();
    var at = now();
    state.pending.forEach(function (shot, pid) {
        if (shot.arrival + 500 < at) { state.pending.delete(pid); state.expired++; }
    });
    state.seen.forEach(function (until, pid) { if (until < at) state.seen.delete(pid); });
    while (state.damage.length && state.damage[0].at <= at - 6000) state.damage.shift();
}

function trioImpactAction(event) {
    if (!event || !event.pid || event.instant || TEAM.indexOf(event.target) < 0 ||
        !Number.isFinite(event.eta) || event.eta < 0 || event.eta > 5000) return;
    var state = trioImpactWindow();
    if (state.pending.has(event.pid) || state.seen.has(event.pid) || state.pending.size >= 128) return;
    var member = trioVisiblePlayer(event.target);
    if (!member || member.rip || !(member.max_hp > 0)) return;
    var value = event.heal != null ? Math.abs(event.heal) : -event.damage;
    if (!Number.isFinite(value) || !value) return;
    var arrival = now() + event.eta;
    var predicted = member.hp + value;
    state.pending.forEach(function (shot) {
        if (shot.name === event.target && shot.arrival <= arrival && shot.arrival >= now()) predicted += shot.value;
    });
    state.pending.set(event.pid, { name: event.target, arrival: arrival, value: value,
        predictedHp: Math.max(0, Math.min(member.max_hp, predicted)) });
}

function trioImpactHit(event) {
    if (!event || TEAM.indexOf(event.id) < 0) return;
    var state = trioImpactWindow();
    if (state.seen.has(event.pid)) return;
    var shot = state.pending.get(event.pid);
    if (shot && shot.name !== event.id) return;
    var at = now();
    if (event.pid != null) {
        state.pending.delete(event.pid);
        if (state.seen.size >= 256) state.seen.delete(state.seen.keys().next().value);
        state.seen.set(event.pid, at + 6000);
    }
    if (event.evade || event.avoid || event.miss || event.reflect) return;
    if (event.id === CONFIG.leader && Number.isFinite(event.damage) && event.damage > 0) {
        if (state.damage.length >= 128) state.damage.shift();
        state.damage.push({ at: at, amount: event.damage });
    }
    if (!shot || shot.arrival + 500 < at) return;
    var before = trioVisiblePlayer(event.id);
    if (!before) return;
    var excess = event.heal > 0 ? Math.max(0, before.hp + event.heal - before.max_hp) : 0;
    trioTimeout(function () {
        if (state !== trioImpactWindow() || alIsStopped()) return;
        var member = trioVisiblePlayer(shot.name);
        if (!member || !(member.max_hp > 0)) return;
        state.estimatedOverheal += excess;
        if (shot.predictedHp > member.max_hp * 0.3 && member.hp <= member.max_hp * 0.3) state.emergencyMisses++;
        if (state.samples.length >= 64) state.samples.shift();
        state.samples.push({ name: shot.name, at: at, predictedHp: shot.predictedHp,
            actualHp: member.hp, estimatedOverheal: excess });
    }, 150);
}

if (role === "priest" || trioLeads) {
    trioSocketOn("action", trioImpactAction);
    trioSocketOn("hit", trioImpactHit);
    trioInterval(trioImpactCleanup, 1000);
}

/**
 * Require excess confirmed tank damage in all three two-second windows.
 * No observations can increase the existing projection or courage limit.
 */
function trioPullPressure(recovery) {
    var buckets = [0, 0, 0];
    var at = now();
    trioImpactWindow().damage.forEach(function (hit) {
        var i = Math.floor((at - hit.at) / 2000);
        if (i >= 0 && i < buckets.length) buckets[i] += hit.amount;
    });
    return buckets.every(function (damage) { return damage > recovery * 2; });
}

function warriorPackLimit(monster) {
    var projection = combatProjection(liveMonsterCombatStats(monster), combatFormationStates());
    if (CONFIG.pullPressureVeto === true && (!projection.tank || !(projection.healingPerSecond > 0) ||
        trioPullPressure(projection.healingPerSecond + projection.potionHps))) {
        var state = trioImpactWindow();
        if (!state.lastHold || now() - state.lastHold > 2000) state.pressureHolds = (state.pressureHolds || 0) + 1;
        state.lastHold = now();
        return 0;
    }
    if (!projection.tank || !(projection.healingPerSecond > 0)) return 1;
    var magical = (monster.damage_type || (G.monsters[monster.mtype] || {}).damage_type) === "magical";
    var courage = Number(magical ? character.mcourage : character.courage);
    if (!Number.isFinite(courage)) courage = magical ? 2 : 5;
    var byHealing = projection.incomingDps > 0 ?
        Math.floor((projection.healingPerSecond + projection.potionHps) / projection.incomingDps) : courage;
    return Math.max(1, Math.min(courage, byHealing));
}

function gatherWarriorPack(target) {
    if (!multiTargetSkillsAllowed() || isTrioListedBossType(target.mtype) || riskyPull(target)) return false;
    if (parent.is_pvp || (G.maps[character.map] && G.maps[character.map].pvp)) return false;
    if (ratio(character.hp, character.max_hp) < CONFIG.minimumPullHpRatio) return false;
    var room = warriorPackLimit(target);
    if (room < 1) return false;
    var agitate = skillReady("agitate", warriorManaFloor());
    var taunt = skillReady("taunt", 100);
    if (!agitate && !taunt) return false;

    var loose = 0, worthwhile = 0, next = null, nearest = Infinity;
    var entities = trioVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        if (!entity || entity.type !== "monster" || entity.dead || !entity.visible) continue;
        if (entity.target === character.name) {
            if (--room < 1) return false;
            continue;
        }
        if (entity.target && !isCurrentPartyMember(entity.target)) continue;
        var range = distance(character, entity);
        if (range > G.skills.agitate.range + 30) continue;
        if (!currentCombatType(entity.mtype)) {
            agitate = false;
            continue;
        }
        loose++;
        if (dyingToOneShot(entity, 1)) continue;
        worthwhile++;
        if (taunt && entity.id !== target.id && (!next || range < nearest) && is_in_range(entity, "taunt")) {
            next = entity;
            nearest = range;
        }
    }
    if (agitate && worthwhile >= 2 && loose <= room && castRoleCombatSkill("agitate", undefined, warriorManaFloor())) return true;
    return !!next && castRoleCombatSkill("taunt", next, 100);
}

function safeAreaSkillTargets(skillName) {
    if ((typeof trioHoldActive !== "undefined" && trioHoldActive) || parent.is_pvp ||
        (G.maps[character.map] && G.maps[character.map].pvp)) return [];
    if (!trioLeads) {
        var leader = freshWarriorState();
        if (!leader || leader.rip || !leader.readyForParty || !(leader.hp > 0)) return [];
        if (leader.map && leader.map !== character.map) return [];
        if (leader.instance != null && character.in != null && leader.instance !== character.in) return [];
    }
    var targets = [];
    var nonImmune = 0;
    var entities = trioVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        if (!entity || entity.type !== "monster" || entity.dead || !entity.visible ||
            !is_in_range(entity, skillName)) continue;
        if (hurtsItself(character, entity) || trioSeasonalHold(entity) || !trioMayFight(entity)) return [];
        var allowed = approvedExtraTarget(entity) || looseAndDying(entity, 0.1) ||
            (!trioLeads && followerCanAttackWarriorTarget(entity));
        if (!allowed) return [];
        if (!monsterIsImmune(entity)) nonImmune++;
        targets.push(entity);
    }
    if (skillName === "stomp" && nonImmune < 1) return [];
    return targets;
}

function nearbyMonsterTargets(maxCount, skillName, focus) {
    var multiplier = (G.skills[skillName] || {}).damage_multiplier || 1;
    var targets = [];
    var seen = {};
    if (focus && !skillBlockedByImmunity(focus, skillName) && monsterIsSafeToClaim(focus, focus.mtype) && is_in_range(focus, skillName)) {
        targets.push(focus);
        seen[focus.id] = true;
    }
    var entities = trioVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        if (targets.length >= maxCount) break;
        if (!entity || seen[entity.id]) continue;
        if (skillBlockedByImmunity(entity, skillName)) continue;
        if (!approvedExtraTarget(entity) && !looseAndDying(entity, multiplier)) continue;
        if (is_in_range(entity, skillName)) {
            targets.push(entity);
            seen[entity.id] = true;
        }
    }
    return targets;
}

/** Scores a volley pack by HP-capped useful damage and conservative guaranteed kills. */
function trioScoreVolleyPack(pack, skillName) {
    var skill = G.skills && G.skills[skillName];
    var mult = (skill && skill.damage_multiplier) || (skillName === "5shot" ? 0.5 : 0.7);
    var useful = 0, kills = 0;
    for (var i = 0; i < pack.length; i++) {
        var mob = pack[i];
        var hit = trioExpectedHit(character, mob, { multiplier: mult, noCrit: true });
        var hp = Number(mob.hp) || 0;
        useful += Math.min(hp, hit);
        if (hp > 0 && hit * 0.9 >= hp) kills++;
    }
    return { skill: skillName, pack: pack, useful: useful, kills: kills };
}

/** Compares eligible 3-Shot and 5-Shot choices by HP-capped useful damage and guaranteed kills. */
function trioBestRangerVolley(focus, opts) {
    var options = opts || {};
    var mpRatio = ratio(character.mp, character.max_mp);
    var checkSkill = options.checkSkill || function (name) { return skillReady(name); };
    var min3 = options.min3 != null ? options.min3 : 2;
    var min5 = options.min5 != null ? options.min5 : 4;
    var mp3 = options.mp3 != null ? options.mp3 : 0.40;
    var mp5 = options.mp5 != null ? options.mp5 : 0.50;
    var c3 = null, c5 = null;

    if (mpRatio > mp3 && checkSkill("3shot")) {
        var pack3 = options.candidates ? options.candidates.slice(0, 3) : nearbyMonsterTargets(3, "3shot", focus);
        if (pack3.length >= min3) c3 = trioScoreVolleyPack(pack3, "3shot");
    }
    if (mpRatio > mp5 && checkSkill("5shot")) {
        var pack5 = options.candidates ? options.candidates.slice(0, 5) : nearbyMonsterTargets(5, "5shot", focus);
        if (pack5.length >= min5) c5 = trioScoreVolleyPack(pack5, "5shot");
    }
    if (!c3) return c5;
    if (!c5) return c3;
    if (c5.kills > c3.kills && c5.useful >= c3.useful) return c5;
    if (c5.useful > c3.useful * 1.02) return c5;
    return c3;
}

/** Fires long-range Ranger skills (3x range + 20) while closing on an already-engaged approved focus. */
function rangerClosingCast(target) {
    if (role !== "ranger" || !target || target.dead || target.visible === false) return false;
    if ((typeof trioHoldActive !== "undefined" && trioHoldActive) || trioTownCasting() || is_transporting(character)) return false;
    if (TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) !== -1 && typeof trioRaidStack === "function" && !trioRaidStack(target)) return false;
    if (!target.target || (!isCurrentPartyMember(target.target) && !trioCooperativeBoss(target))) return false;
    if (!followerCanAttackWarriorTarget(target)) return false;
    var reserve = character.mp_cost || 0;
    if (!monsterIsImmune(target) && target.hp > character.attack * 3 && !(target.s && target.s.marked) &&
        ratio(character.mp, character.max_mp) > 0.50 && skillReady("huntersmark", reserve) &&
        is_in_range(target, "huntersmark")) {
        if (castRoleCombatSkill("huntersmark", target, reserve)) return true;
    }
    if (!skillBlockedByImmunity(target, "supershot") && !monsterStat(target, "invincible") &&
        character.max_mp >= 700 && ratio(character.mp, character.max_mp) > 0.75 &&
        outlastsHits(target, 1.5) && skillReady("supershot", reserve) &&
        is_in_range(target, "supershot")) {
        if (castRoleCombatSkill("supershot", target, reserve)) return true;
    }
    return false;
}

/** How everyone but the Priest and the Rogue follows the leader into a fight; the strike is what the class does once in range. */
function followerCombat(target, strike) {
    var warrior = trioVisiblePlayer(CONFIG.leader);

    var leader = freshWarriorState();
    target = trioFollowerCombatTarget(target, leader);
    if (!target) {
        setPrivateCombatTarget(null);
        sweepWeakMonsters();
        return;
    }

    var personalThreat = nearestConfiguredThreatTargeting(character.name);

    if (is_in_range(target) && mageKite(target)) {
        if (trioWarriorHolds(target)) strike(target);
        return;
    }

    if (personalThreat && !returnsDamage(personalThreat) && warrior && trioLeaderTanks() && !(typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(personalThreat))) {
        if (personalThreat !== target && is_in_range(target) && trioWarriorHolds(target)) strike(target);
        moveToward(warrior, typeof trioFollowerAnchorDistance === "function" ?
            trioFollowerAnchorDistance() : Math.max(20, warrior.range), true);
        return;
    }

    if (!trioWarriorHolds(target)) return;

    if (!is_in_range(target)) {
        if (role === "ranger") rangerClosingCast(target);
        var sameAreaAsWarrior = warrior && warrior.map === character.map &&
            (!warrior.in || !character.in || warrior.in === character.in);
        var anchorDistance = typeof trioFollowerAnchorDistance === "function" ?
            trioFollowerAnchorDistance() : Math.max(40, Math.min(CONFIG.followDistance,
                character.range * 0.75));
        if (sameAreaAsWarrior && distance(character, warrior) > anchorDistance + 20) {
            moveToward(warrior, anchorDistance, true);
        } else {
            moveToward(target, Math.max(20, character.range * 0.85), true);
        }
        return;
    }

    strike(target);
}

var MAGE_STAFF_HOLD_MS = 3000;
var MAGE_OFFHAND_KEY = alStorageKey(character.name, "Trio", "mageOffhand");
var mageStaffBusy = false;
var mageStaffNextAt = 0;

/** The best weapon the Mage has for one target and the best one whose hits splash, worn or in the bag. */
function mageStaffs() {
    var cls = (G.classes || {})[character.ctype] || {};
    var best = { single: null, blast: null };
    [character.slots && character.slots.mainhand].concat(character.items || []).forEach(function (item, i) {
        var def = item && G.items[item.name];
        if (!def || def.type !== "weapon" || (def.level && character.level < def.level)) return;
        var twoHanded = !!(cls.doublehand && cls.doublehand[def.wtype]);
        if (!twoHanded && !(cls.mainhand && cls.mainhand[def.wtype])) return;
        var level = itemLevel(item), up = def.upgrade || {};
        var blast = (def.blast || 0) + (up.blast || 0) * level;
        var score = ((def.attack || 0) + (up.attack || 0) * level) * (def.ability === "burn" ? 1.15 : 1);
        var kind = blast ? "blast" : "single";
        if (!best[kind] || score > best[kind].score) best[kind] = { item: item, index: i - 1, twoHanded: twoHanded, blast: blast, score: score };
    });
    return best;
}

/** Keep the best usable copies for either set. On ties the loadout prefers worn hands, then bag order. */
function warriorSetWeapon(item) {
    var name = item.name;
    var farm = Number(CONFIG.farmMain === name) + Number(CONFIG.farmOff === name);
    var boss = Number(CONFIG.bossMain === name) + Number(CONFIG.bossOff === name);
    var wanted = Math.max(farm, boss);
    if (CONFIG.swapSugar && (name === "candycanesword" || name === "ololipop")) wanted = 2;
    if (!wanted) return false;
    if (item.l || item.p || item.stat_type || warriorGearBusy || !warriorUsableWeapon(item)) return true;
    var slots = character.slots || {};
    if (item === slots.mainhand || item === slots.offhand) return true;
    var original = warriorGearState?.original, reserved = null;
    if (!original && wanted === 1 && (slots.mainhand?.name === name || slots.offhand?.name === name)) original = warriorCurrent();
    if (original && wanted === 1) {
        if (original[0]?.name === name && ((farm && CONFIG.farmMain === "original") || (boss && CONFIG.bossMain === "original"))) reserved = original[0];
        if (original[1]?.name === name && ((farm && CONFIG.farmOff === "original") || (boss && CONFIG.bossOff === "original")) &&
            (!reserved || original[1].level > reserved.level)) reserved = original[1];
    }
    var bag = character.items || [], level = itemLevel(item), earlier = CONFIG.warriorSwap && CONFIG.sendEqualSpareWeapons === true;
    for (var i = -2; i < bag.length; i++) {
        var other = i === -2 ? slots.mainhand : i === -1 ? slots.offhand : bag[i];
        if (other === item) { earlier = false; continue; }
        if (!other || other.name !== name || !warriorUsableWeapon(other)) continue;
        if (reserved && warriorMatches(other, reserved)) { reserved = null; continue; }
        var otherLevel = itemLevel(other);
        if ((otherLevel > level || (earlier && otherLevel === level)) && --wanted === 0) return false;
    }
    return true;
}

/** A recovery pair without unique IDs needs only its first matching copies, in the same order used for equipping. */
function warriorRecoveryWeapon(item, pair) {
    if (!pair) return false;
    var first = warriorMatches(item, pair[0]), second = warriorMatches(item, pair[1]);
    var wanted = Number(first) + Number(second);
    if (!wanted) return false;
    if (!CONFIG.warriorSwap || CONFIG.sendEqualSpareWeapons !== true || item.l || item.b || item.stat_type || item.p || item.rid || warriorGearBusy) return true;
    for (var i = -2; i < character.items.length; i++) {
        var other = i === -2 ? character.slots.mainhand : i === -1 ? character.slots.offhand : character.items[i];
        if (other === item) break;
        if (other && warriorUsableWeapon(other) && ((first && warriorMatches(other, pair[0])) || (second && warriorMatches(other, pair[1]))) && --wanted === 0) return false;
    }
    return true;
}

/** The Rogue keeps two good weapons of each kind he can use: Quick Stab needs daggers, Quick Punch fists, and stars throw. What he finds of the simple ones still goes to the Merchant. */
function rogueSpareWeapon(item) {
    var kind = item && G.items[item.name] || {};
    if (["dagger", "stars", "fist"].indexOf(kind.wtype) === -1 || !(kind.tier >= 2)) return false;
    var power = function (other) { return G.items[other.name].attack + ((G.items[other.name].upgrade || {}).attack || 0) * itemLevel(other); };
    return character.items.filter(function (other) {
        var same = other && G.items[other.name] || {};
        return same.wtype === kind.wtype && same.tier >= 2;
    }).sort(function (a, b) { return power(b) - power(a); }).slice(0, 2).indexOf(item) !== -1;
}

/** The staff the Mage does not wear now, the Priest's travel broom / combat weapon, and the Warrior's swap weapons, of each kind the strongest. Nobody may take or sell them. */
function trioKeepsSpare(item) {
    if (role === "rogue" && rogueSpareWeapon(item)) return true;
    if (role === "warrior" && item && (CONFIG.warriorSwap || warriorGearState)) {
        if (warriorSetWeapon(item)) return true;
        if (warriorGearState && (warriorRecoveryWeapon(item, warriorGearState.original) || warriorRecoveryWeapon(item, warriorGearState.restore))) return true;
        var type = warriorWeaponType(item);
        var swaps = CONFIG.swapCleave && ["axe", "scythe"].includes(type) ? ["axe", "scythe"] : CONFIG.swapStomp && type === "basher" ? ["basher"] : null;
        if (swaps && (item === warriorBestWeapon(swaps) || warriorGearBusy)) return true;
    }
    if (travelBroomSupported() && item) {
        if (item.name === "broom" && !item.l && !item.b) {
            var bestBroom = travelBroomBestIndex();
            if (bestBroom >= 0 && character.items[bestBroom] === item) return true;
        }
        var storedWeapon = get(TRAVEL_BROOM_WEAPON_KEY);
        if (storedWeapon && travelBroomMatches(item, storedWeapon)) return true;
    }
    if (role !== "mage" || !item) return false;
    var staffs = mageStaffs();
    if (staffs.single && staffs.blast && (staffs.single.item === item || staffs.blast.item === item)) return true;
    var offhand = get(MAGE_OFFHAND_KEY);
    return !!offhand && offhand.name === item.name && offhand.level === itemLevel(item);
}

/** Splash staff while multi-target is on for the Mage, he has mana for it and nobody idle stands in the splash; else the other one. */
function mageWantsBlast(blast) {
    if (!multiTargetSkillsAllowed()) return false;
    if (ratio(character.mp, character.max_mp) < (blast.index < 0 ? 0.2 : 0.5)) return false;
    var target = typeof get_targeted_monster === "function" ? get_targeted_monster() : null;
    if (!target || character.cave) return true;
    return !trioVisibleEntities().some(function (entity) {
        return entity.type === "monster" && !entity.dead && entity.id !== target.id && distance(entity, target) < blast.blast / 3.6 + 4 &&
            !approvedExtraTarget(entity) && !looseAndDying(entity, 0.5);
    });
}

async function mageStaffTick() {
    if (mageStaffBusy || trioTownCasting() || now() < mageStaffNextAt || character.rip || scriptPaused || !setupComplete || maintenanceActive || alIsStopped() ||
        courierTransferActive || courierEquipmentActive || safeCraftPreviewActive || (safeCraftState.pending && !safeCraftState.pending.unresolved) ||
        (character.q && (character.q.upgrade || character.q.compound))) return;
    var staffs = mageStaffs();
    if (!staffs.single || !staffs.blast) return;
    var want = mageWantsBlast(staffs.blast) ? staffs.blast : staffs.single;
    var stored = get(MAGE_OFFHAND_KEY);
    if (want.index < 0 && !(stored && !want.twoHanded)) return;
    mageStaffBusy = true;
    mageStaffNextAt = now() + MAGE_STAFF_HOLD_MS;
    try {
        if (want.index >= 0) {
            var offhand = character.slots.offhand;
            if (want.twoHanded && offhand) {
                if (!(character.esize > 0)) throw { reason: "no free bag slot for the offhand" };
                set(MAGE_OFFHAND_KEY, { name: offhand.name, level: itemLevel(offhand) });
                await unequip("offhand");
            }
            var index = character.items.indexOf(want.item);
            if (index < 0) index = character.items.findIndex(function (item) {
                return item && item.name === want.item.name && itemLevel(item) === itemLevel(want.item);
            });
            if (index < 0) return;
            var result = await equip(index, "mainhand");
            if (result && result.failed) throw result;
            trioActivity("gear", "Mage switched to " + ((G.items[want.item.name] || {}).name || want.item.name) + " +" + itemLevel(want.item) + ".", "info");
        }
        stored = get(MAGE_OFFHAND_KEY);
        if (stored && !want.twoHanded) {
            var bag = character.items.findIndex(function (item) { return item && item.name === stored.name && itemLevel(item) === stored.level; });
            if (bag >= 0 && !character.slots.offhand) await equip(bag, "offhand");
            set(MAGE_OFFHAND_KEY, null);
        }
    } catch (error) {
        mageStaffNextAt = now() + 15000;
        trioActivity("gear", "Mage kept his staff: " + (error && (error.reason || error.message) || "equip failed"), "warning");
    } finally {
        mageStaffBusy = false;
    }
}

if (role === "mage") trioInterval(mageStaffTick, 500);

var TRAVEL_BROOM_WEAPON_KEY = alStorageKey(character.name, "Trio", "travelBroomWeapon");
var travelBroomBusy = false;
var travelBroomNextAt = 0;

/** True when this character is a Priest whose class can wield a staff (broom) in mainhand for travel. */
function travelBroomSupported() {
    var cls = G.classes && G.classes[character.ctype];
    return role === "priest" && !!(cls && cls.mainhand && cls.mainhand.staff);
}

function travelBroomHeld() {
    return !!(character.slots && character.slots.mainhand && character.slots.mainhand.name === "broom");
}

function travelBroomMatches(item, spec) {
    return !!item && !!spec && item.name === spec.name && itemLevel(item) === spec.level &&
        (item.stat_type || null) === (spec.stat_type || null) && (item.p || null) === (spec.p || null);
}

/** Bag slot of the highest-level non-locked broom, or -1. */
function travelBroomBestIndex() {
    var best = -1;
    (character.items || []).forEach(function (item, index) {
        if (!item || item.name !== "broom" || item.l || item.b) return;
        if (best === -1 || itemLevel(item) > itemLevel(character.items[best])) best = index;
    });
    return best;
}

/** Highest broom level worn or in the bag (-1 if none, null if not applicable to this class). */
function travelBroomBestLevel() {
    if (!travelBroomSupported()) return null;
    var best = travelBroomHeld() ? itemLevel(character.slots.mainhand) : -1;
    var bag = travelBroomBestIndex();
    if (bag >= 0) best = Math.max(best, itemLevel(character.items[bag]));
    return best;
}

/** Bag slot of the saved combat weapon, or the best non-broom mainhand weapon in the bag as a fallback. */
function travelBroomFindCombatWeapon() {
    var stored = get(TRAVEL_BROOM_WEAPON_KEY);
    var items = character.items || [];
    if (stored) {
        for (var i = 0; i < items.length; i++) {
            if (items[i] && !items[i].b && travelBroomMatches(items[i], stored)) return i;
        }
    }
    var cls = G.classes && G.classes[character.ctype];
    var best = -1, bestScore = -Infinity;
    for (var j = 0; j < items.length; j++) {
        var item = items[j], def = item && G.items && G.items[item.name];
        if (!item || !def || item.l || item.b || item.name === "broom" || def.type !== "weapon") continue;
        if (def.level && character.level < def.level) continue;
        if (!(cls && cls.mainhand && cls.mainhand[def.wtype])) continue;
        var level = itemLevel(item), up = def.upgrade || {};
        var score = (def.attack || 0) + (up.attack || 0) * level + level * 2;
        if (score > bestScore) { best = j; bestScore = score; }
    }
    return best;
}

var TRAVEL_BROOM_MIN_WALK = 500;

/** True while the Priest is actively traveling (including safe cave navigation) and nobody nearby needs a heal. For a short way she does not take the broom out; one she holds stays until she arrives or combat starts. */
function travelBroomWantsBroom() {
    if (!travelBroomSupported()) return false;
    if (ratio(character.hp, character.max_hp) < 0.85) return false;
    if (visibleTeammates().some(function (mate) { return !mate.rip && ratio(mate.hp, mate.max_hp) < 0.85; })) return false;
    if (character.cave) {
        var entities = typeof trioVisibleEntities === "function" ? trioVisibleEntities() : [];
        var reach = Math.max(220, (Number(character.range) || 200) + 40);
        for (var i = 0; i < entities.length; i++) {
            var m = entities[i];
            if (!m || m.type !== "monster" || m.dead || m.visible === false) continue;
            if ((typeof isCurrentPartyMember === "function" && isCurrentPartyMember(m.target)) ||
                (typeof distance === "function" && distance(character, m) <= reach)) return false;
        }
        var caveMoving = Boolean(character.moving || (typeof smart !== "undefined" && smart.moving) || travelPromise);
        if (!caveMoving) return false;
        if (travelBroomHeld()) return true;
        var leg = character.moving && Number.isFinite(character.going_x) && Number.isFinite(character.going_y)
            ? Math.hypot(character.going_x - character.x, character.going_y - character.y) : 0;
        var hasPath = typeof cavePath !== "undefined" && cavePath && Array.isArray(cavePath.points) && cavePath.points.length > 0;
        return leg >= 80 || hasPath || Boolean((typeof smart !== "undefined" && smart.moving) || travelPromise);
    }
    var traveling = Boolean((typeof smart !== "undefined" && smart.moving) || travelPromise);
    if (!traveling) return false;
    if (!travelBroomHeld() && trioWalkLeft(true) < TRAVEL_BROOM_MIN_WALK) return false;
    return true;
}

/** Swaps the Priest's mainhand to a broom while traveling and back to her combat weapon on arrival or heal need. */
async function travelBroomTick() {
    if (!travelBroomSupported() || travelBroomBusy || typeof trioTownCasting === "function" && trioTownCasting() || now() < travelBroomNextAt || character.rip || scriptPaused ||
        !setupComplete || maintenanceActive || alIsStopped() || courierTransferActive || courierEquipmentActive ||
        safeCraftPreviewActive || (safeCraftState.pending && !safeCraftState.pending.unresolved) ||
        (character.q && (character.q.upgrade || character.q.compound))) return;
    var wantBroom = travelBroomWantsBroom();
    var held = travelBroomHeld();
    if (wantBroom === held) return;
    var targetIndex = wantBroom ? travelBroomBestIndex() : travelBroomFindCombatWeapon();
    if (targetIndex < 0) return;
    travelBroomBusy = true;
    travelBroomNextAt = now() + 500;
    try {
        var targetItem = character.items[targetIndex];
        if (!targetItem) return;
        if (wantBroom) {
            var worn = character.slots && character.slots.mainhand;
            if (worn && worn.name !== "broom") {
                set(TRAVEL_BROOM_WEAPON_KEY, {
                    name: worn.name,
                    level: itemLevel(worn),
                    stat_type: worn.stat_type || null,
                    p: worn.p || null
                });
            }
        }
        var result = await equip(targetIndex, "mainhand");
        if (result && result.failed) throw result;
        if (wantBroom) {
            trioActivity("gear", "Priest equipped +" + itemLevel(targetItem) + " Broom for travel.", "info");
        } else {
            set(TRAVEL_BROOM_WEAPON_KEY, null);
            trioActivity("gear", "Priest switched back to " + ((G.items[targetItem.name] || {}).name || targetItem.name) +
                " +" + itemLevel(targetItem) + ".", "info");
        }
    } catch (error) {
        travelBroomNextAt = now() + 5000;
        trioActivity("gear", "Priest travel broom swap skipped: " + (error && (error.reason || error.message) || "equip failed"), "warning");
    } finally {
        travelBroomBusy = false;
    }
}

if (travelBroomSupported()) trioInterval(travelBroomTick, 350);

var mageStepAt = 0;
var mageStepAngle = null;
var mageOrbitTurn = 1;
var mageOrbitLast = null;
var mageOrbitStuck = 0;

/**
 * How far a ranged fighter stays from a monster: far from one that chases him. He ignores the others, except that he goes round
 * one that nobody fights and that could kill him, while it looks his way (it notices who is within about 64 px and 45 degrees).
 */
function mageGap(entity) {
    var def = G.monsters[entity.mtype] || {};
    if (entity.target === character.name) return (entity.range || def.range || 20) + 70;
    if (entity.target || !(def.aggro > 0) || (entity.attack || def.attack || 0) * 20 < character.hp) return 0;
    if (typeof entity.angle !== "number") return 45;
    var toMe = Math.atan2(character.y - entity.y, character.x - entity.x) * 180 / Math.PI;
    var off = Math.abs(((entity.angle - toMe) % 360 + 540) % 360 - 180);
    return off <= 60 ? 66 : 0;
}

/** Points on the circle ahead of the ranged fighter, the nearest first, on wider and closer circles too, then the other way round. */
function mageOrbitStep(target, room, reach) {
    var speed = character.speed || 50;
    var last = mageOrbitLast;
    if (last && last.map === character.map && now() - last.at < 700) {
        var walked = Math.hypot(character.x - last.x, character.y - last.y);
        mageOrbitStuck = walked < Math.min(last.length, speed * (now() - last.at) / 1000) * 0.2 ? mageOrbitStuck + 1 : 0;
        if (mageOrbitStuck >= 3) { mageOrbitTurn = -mageOrbitTurn; mageOrbitStuck = 0; }
    }
    var radius = Math.min(reach * 0.9, Math.max((character.range || 0) * CONFIG.kiteRadius, (target.range || (G.monsters[target.mtype] || {}).range || 20) + 45));
    var angle = Math.atan2(character.y - target.y, character.x - target.x);
    var circles = [1, 1.3, 1.6, 0.75];
    var fallback = null;
    for (var turn of [mageOrbitTurn, -mageOrbitTurn]) {
        for (var i = 0; i < 12; i++) {
            var circle = Math.min(reach, radius * circles[i % 4]);
            var at = angle + turn * (Math.min(0.8, speed * 0.6 / circle) + Math.floor(i / 4) * Math.PI / 9);
            var x = target.x + Math.cos(at) * circle, y = target.y + Math.sin(at) * circle;
            var gap = Math.hypot(x - character.x, y - character.y);
            var share = Math.min(1, speed * 0.6 / (gap || 1));
            var stepX = character.x + (x - character.x) * share, stepY = character.y + (y - character.y) * share;
            if (gap < 3 || !can_move_to(stepX, stepY)) continue;
            if (room(stepX, stepY) < 0) {
                fallback = fallback || { x: stepX, y: stepY };
                continue;
            }
            mageOrbitTurn = turn;
            return { x: stepX, y: stepY };
        }
    }
    return fallback;
}

/**
 * An opted-in ranged fighter circles while shooting. From monsters that chase him
 * he steps away first. A leader stands still for his team until he is hurt. Returns true while he walks.
 */
function mageKite(target) {
    if (!CONFIG.kiteEnabled || !["mage", "ranger", "priest"].includes(role) || !target || character.cave || smart.moving || travelPromise || is_transporting(character) ||
        (character.c && character.c.town) || TRIO_RAID_BOSS_TYPES.indexOf(target.mtype) !== -1) return false;
    if (role === "priest" && visibleTeammates().some(function (mate) {
        return mate.rip || ratio(mate.hp, mate.max_hp) < CONFIG.healBelow;
    })) return false;
    if (trioLeads && TEAM.length > 1 && ratio(character.hp, character.max_hp) > 0.5) return false;
    if (now() - mageStepAt < 140) return true;
    var close = trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && entity.visible !== false && (entity.attack || (G.monsters[entity.mtype] || {}).attack) > 0 &&
            distance(character, entity) < 400;
    }).map(function (entity) {
        return { x: entity.x, y: entity.y, need: mageGap(entity), chases: entity.target === character.name };
    });
    var reach = (character.range || 0) * 0.92;
    function room(x, y) {
        return close.reduce(function (least, entity) { return Math.min(least, Math.hypot(x - entity.x, y - entity.y) - entity.need); }, 80);
    }
    var best = null;
    var chased = close.some(function (entity) {
        return entity.chases && Math.hypot(character.x - entity.x, character.y - entity.y) < entity.need;
    });
    if (!chased) {
        mageStepAngle = null;
        best = mageOrbitStep(target, room, reach);
    } else {
        if (mageStepAngle !== null && now() - mageStepAt < 300) return true;
        var support = TEAM.length > 1 && visibleTeammates().find(function (mate) {
            return mate !== character && (role === "priest" ? mate.name === CONFIG.leader : mate.ctype === "priest");
        });
        var supportRange = support && ((G.skills.heal && G.skills.heal.range) || (role === "priest" ? character : support).range);
        var supported = null;
        for (var i = 0; i < 16; i++) {
            var angle = i * Math.PI / 8;
            for (var step of [90, 45]) {
                var x = character.x + Math.cos(angle) * step, y = character.y + Math.sin(angle) * step;
                if (Math.hypot(x - target.x, y - target.y) > reach || !can_move_to(x, y)) continue;
                var score = room(x, y) + (mageStepAngle === null ? 0 : Math.cos(angle - mageStepAngle) * 15);
                if (supportRange && score >= 15 && (!supported || score > supported.score) &&
                    Math.hypot(x - support.x, y - support.y) <= supportRange * 0.95)
                    supported = { x: x, y: y, score: score, angle: angle };
                if (!best || score > best.score) best = { x: x, y: y, score: score, angle: angle };
            }
        }
        if (supported) best = supported;
        if (best) mageStepAngle = best.angle;
    }
    if (!best) { mageOrbitLast = null; return false; }
    mageStepAt = now();
    mageOrbitLast = { map: character.map, x: character.x, y: character.y, length: Math.hypot(best.x - character.x, best.y - character.y), at: now() };
    if (is_moving(character) && Math.hypot((character.going_x || 0) - best.x, (character.going_y || 0) - best.y) < 4) return true;
    var moved = move(best.x, best.y);
    if (moved && moved.catch) moved.catch(function () {});
    return true;
}

if (["mage", "ranger", "priest"].includes(role)) trioInterval(function () {
    if (!CONFIG.kiteEnabled) return;
    var plan = typeof trioCombatPlan !== "undefined" ? trioCombatPlan : null;
    if (!plan || !plan.id || now() - plan.at > TRIO_COMBAT_PLAN_MAX_AGE_MS || character.rip || scriptPaused || alIsStopped()) return;
    var target = get_entity(plan.id);
    if (target && !target.dead && is_in_range(target)) mageKite(target);
}, 150);

/**
 * Gives mana to a teammate who runs dry. Otherwise the short haste of Energize goes, for 1 MP, to whoever deals the most extra damage with it:
 * the Mage always has a swing ready, a teammate's swing falls into the 0.8 seconds only most of the time.
 */
function mageEnergize() {
    if (!skillReady("energize")) return false;
    var mates = visibleTeammates().filter(function (mate) { return mate.name !== character.name && !mate.rip && is_in_range(mate, "energize"); });
    var spare = Math.floor(availableCombatMp() - Math.max(character.mp_cost || 0, character.max_mp * 0.6));
    var dry = spare < 200 ? null : mates.filter(function (mate) {
        return mate.max_mp - mate.mp > 300 && ratio(mate.mp, mate.max_mp) < 0.5;
    }).sort(function (a, b) { return ratio(a.mp, a.max_mp) - ratio(b.mp, b.max_mp); })[0];
    var haste = ((G.conditions && G.conditions.energized || {}).frequency || 80) / 100;
    var gain = function (unit) { return (unit.attack || 0) * haste / ((unit.frequency || 1) + haste); };
    var best = dry || mates.filter(function (mate) { return mate.target && mate.ctype !== "merchant"; }).reduce(function (top, mate) {
        return gain(mate) * 0.7 > (top === character ? gain(top) : gain(top) * 0.7) ? mate : top;
    }, character);
    var mana = dry ? Math.min(spare, dry.max_mp - dry.mp) : 1;
    return performCombatAction("energize", function () { return use_skill("energize", best, mana); }, mana);
}

/** Puts the Reflective Shield on whoever a strong magical monster is attacking, as long as there is plenty of mana. */
function mageReflect(target) {
    var victim = target.target && (target.target === character.name ? character : visibleTeammates().find(function (mate) { return mate.name === target.target; }));
    if (!victim || victim.rip || victim.s && victim.s.reflection || ratio(character.mp, character.max_mp) < 0.75 || !skillReady("reflection") || !is_in_range(victim, "reflection")) return false;
    var stats = G.monsters[target.mtype] || {}, attack = target.attack || stats.attack || 0;
    if (stats.damage_type !== "magical" || attack * 8 < victim.max_hp || target.hp < character.attack * 6) return false;
    return castCombatSkill("reflection", victim);
}

/** The Mana Shield turns 1 MP into more than 1 HP: on when the Paladin is hurt and has mana, off again when he is well or needs the mana to fight. */
function paladinShield() {
    var hp = ratio(character.hp, character.max_hp), mp = ratio(character.mp, character.max_mp), on = !!(character.s && character.s.mshield);
    if (on ? hp > 0.85 || mp < 0.2 : hp < 0.5 && mp > 0.45) castCombatSkill("mshield");
}

/** Shield and healing for himself, also on the way and while he retreats. */
function paladinMends() {
    if (role !== "paladin" || character.rip || character.c && character.c.town || is_transporting(character)) return false;
    paladinShield();
    return ratio(character.hp, character.max_hp) < 0.75 && !!castCombatSkill("selfheal");
}

/** Keeps a Paladin alive, and as leader he takes monsters off the others: several with Pull, up to three with Intervene, one with Command. */
function paladinGuard() {
    if (paladinMends()) return;
    if (!trioLeads || ratio(character.hp, character.max_hp) < 0.6) return;
    var mates = visibleTeammates().filter(function (mate) { return mate.name !== character.name && !mate.rip; });
    var chasers = trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && mates.some(function (mate) { return entity.target === mate.name; });
    });
    if (!chasers.length) return;
    if (chasers.filter(function (entity) { return is_in_range(entity, "pull"); }).length > 1 && castCombatSkill("pull")) return;
    var chased = mates.filter(function (mate) {
        return is_in_range(mate, "intervene") && chasers.some(function (entity) { return entity.target === mate.name; });
    }).sort(function (a, b) { return ratio(a.hp, a.max_hp) - ratio(b.hp, b.max_hp); })[0];
    if (chased && castCombatSkill("intervene", chased)) return;
    var near = chasers.find(function (entity) { return is_in_range(entity, "command"); });
    if (near) castCombatSkill("command", near);
}

/** The attack of every class without a routine of its own, with the skills that are worth their mana. */
function plainStrike(target) {
    if (role === "mage" && mageDamage(target)) return;
    if (role === "rogue" && rogueDamage(target)) return;
    if (role === "warrior") warriorDamage(target);
    if (role === "paladin") paladinGuard();
    var mp = ratio(character.mp, character.max_mp);
    var tough = target.hp > character.attack * 1.5;
    if (role === "paladin" && tough && mp > 0.6 && followerCanAttackWarriorTarget(target)) {
        ["purify", "smash"].some(function (name) {
            return (name !== "purify" || target.hp > 4000) && skillReady(name) && is_in_range(target, name) && castRoleCombatSkill(name, target);
        });
    }
    trioBasicStrike(target);
}

function rangerCombat(target) {
    followerCombat(target, rangerStrike);
}

/** A leader who is no Warrior: he picks the target and attacks first. A Priest also keeps the others alive. */
function leaderCombat(target) {
    if (!trioMayFight(target) || !currentCombatType(target.mtype)) {
        setPrivateCombatTarget(null);
        return;
    }
    if (role === "priest" && priestTriage(target, false)) return;
    if (rogueRoam(target)) return;
    if (!is_in_range(target)) {
        if (role === "rogue") rogueFan(target);
        else if (role === "ranger") rangerClosingCast(target);
        moveToward(target, Math.max(10, character.range * (character.range > 60 ? 0.85 : 0.65)), true);
    } else {
        mageKite(target);
        if (role === "ranger") rangerStrike(target);
        else if (role === "priest") priestDamage(target);
        else plainStrike(target);
    }
}

function rangerStrike(target) {
    if (!monsterIsImmune(target) && target.hp > character.attack * 3 && !(target.s && target.s.marked) &&
        skillReady("huntersmark") && is_in_range(target, "huntersmark") &&
        ratio(character.mp, character.max_mp) > 0.50) {
        if (followerCanAttackWarriorTarget(target)) castRoleCombatSkill("huntersmark", target, character.mp_cost || 0);
    }

    if (!skillBlockedByImmunity(target, "supershot") && !monsterStat(target, "invincible") &&
        character.max_mp >= 700 && ratio(character.mp, character.max_mp) > 0.75 &&
        outlastsHits(target, 1.5) && skillReady("supershot") &&
        is_in_range(target, "supershot")) {
        if (followerCanAttackWarriorTarget(target)) castRoleCombatSkill("supershot", target, character.mp_cost || 0);
    }

    if (multiTargetSkillsAllowed()) {
        var volley = trioBestRangerVolley(target, { mp3: 0.40, mp5: 0.50, min3: 2, min5: 4 });
        if (volley && followerMayHit(volley.pack, volley.skill) && castRoleCombatSkill(volley.skill, volley.pack)) return;
    }

    if (trioPiercingWins(target, "piercingshot") && is_in_range(target, "piercingshot") &&
        ratio(character.mp, character.max_mp) > 0.35) {
        if (followerCanAttackWarriorTarget(target) && castRoleCombatSkill("piercingshot", target)) return;
    }

    trioBasicStrike(target);
}

function countInjuredTeammates(threshold, teammates) {
    var count = 0;

    (teammates || visibleTeammates()).forEach(function (teammate) {
        if (character.party && teammate.party === character.party &&
            ratio(teammate.hp, teammate.max_hp) < threshold) count++;
    });
    return count;
}

function partyWithinRange(maxRange, visible) {
    var teammates = visible || visibleTeammates();
    if (teammates.length < trioQuorum("minimumCombatMembers")) return false;
    for (var i = 0; i < teammates.length; i++) {
        if (distance(character, teammates[i]) > maxRange) return false;
    }
    return true;
}

/** Returns a fallen party member only when revival is feasible (opt-in, Essence, MP, live visible grave in range, no active revival). */
function reviveTarget() {
    if (!CONFIG.enablePriestRevive || !G.skills.revive) return null;
    if (typeof quantity === "function" && !(quantity("essenceoflife") > 0)) return null;
    if (Object.prototype.hasOwnProperty.call(pendingCombatActions, combatCooldownKey("revive"))) return null;
    if (availableCombatMp() < skillMpCost("revive")) return null;
    for (var i = 0; i < TEAM.length; i++) {
        var name = TEAM[i];
        if (name === character.name) continue;
        var teammate = liveTrioMemberEntity(name);
        if (!trioReviveMemberEligible(teammate, false)) continue;
        return teammate;
    }
    return null;
}

/** True for a mate out of heal range whom nothing attacks while the Priest is on a route: they meet at its end, chasing him only breaks it off again and again. */
function trioPatientTravels(patient) {
    return Boolean(travelPromise || typeof smart !== "undefined" && smart.moving) && ratio(patient.hp, patient.max_hp) >= 0.4 &&
        !tickThreatEntities().some(function (entity) { return entity.target === patient.name; });
}

/** Shared Priest triage for both leaders and followers: living emergencies first, then feasible Revive work. */
function priestTriage(target, supportOnly) {
    if (travelBroomHeld() && !travelBroomWantsBroom()) travelBroomTick();
    var cachedTeammates = visibleTeammates();
    var patient = mostInjuredTeammate(true, cachedTeammates) || mostInjuredTeammate(false, cachedTeammates);
    var warrior = liveTrioMemberEntity(CONFIG.leader);
    var needsLivingHeal = !!(patient && ratio(patient.hp, patient.max_hp) < CONFIG.healBelow);

    var lowestRatio = patient ? ratio(patient.hp, patient.max_hp) : 1;
    var urgent = lowestRatio < 0.65;
    var partyDeficit = 0;
    cachedTeammates.forEach(function (teammate) {
        partyDeficit += Math.max(0, 1 - ratio(teammate.hp, teammate.max_hp));
    });
    var partyHealInterval = urgent ? Math.min(CONFIG.priestPartyHealMinIntervalMs, 350) :
        Math.min(CONFIG.priestPartyHealMinIntervalMs, 800);
    var partyHealReserve = urgent ? (is_in_range(patient, "heal") ? 2 * (character.mp_cost || 0) : 0) : Math.min(CONFIG.priestHealingReserveMp, 150);
    var wantsPartyHeal = (countInjuredTeammates(CONFIG.healBelow, cachedTeammates) >= 2 &&
        partyDeficit >= CONFIG.priestPartyHealMinAggregateDeficit) ||
        (urgent && countInjuredTeammates(0.85, cachedTeammates) >= 1);
    var castPartyHeal = false;
    if (wantsPartyHeal &&
        now() - lastPriestPartyHealAt >= partyHealInterval &&
        skillReady("partyheal", partyHealReserve)) {
        if (castRoleCombatSkill("partyheal", null, partyHealReserve)) {
            lastPriestPartyHealAt = now();
            castPartyHeal = true;
        }
    }

    if (needsLivingHeal) {
        if (can_heal(patient)) {
            if (healWithoutInspecting(patient, target)) return true;
        }
        if (castPartyHeal) return true;
        if (!supportOnly && !is_in_range(patient, "heal") && !trioPatientTravels(patient)) {
            moveToward(patient, Math.max(40, character.range * 0.75), true);
            return true;
        }
    }
    if (castPartyHeal) return true;

    if (CONFIG.allowPriestAbsorb && warrior && !warrior.rip &&
        ratio(character.hp, character.max_hp) > 0.80 &&
        skillReady("absorb", CONFIG.priestHealingReserveMp)) {
        for (var i = 0; i < cachedTeammates.length; i++) {
            var mate = cachedTeammates[i];
            if (mate.name !== character.name && mate.name !== CONFIG.leader &&
                is_in_range(mate, "absorb")) {
                var entities = trioVisibleEntities();
                for (var entityIndex = 0; entityIndex < entities.length; entityIndex++) {
                    var entity = entities[entityIndex];
                    if (entity && entity.type === "monster" && !entity.dead &&
                        entity.target === mate.name) {
                        if (castRoleCombatSkill("absorb", mate, CONFIG.priestHealingReserveMp)) return true;
                    }
                }
            }
        }
    }

    if (needsLivingHeal) {
        var held = !supportOnly && !urgent && target ? trioFollowerCombatTarget(target, freshWarriorState()) : null;
        if (held && !held.dead && is_in_range(held, "curse") && followerCanAttackWarriorTarget(held)) priestStrengthens(held, (held.attack || 0) >= 800);
        return true;
    }

    var fallen = reviveTarget();
    if (fallen) {
        if ((fallen.hp || 0) >= (fallen.max_hp || 1)) {
            if (castRoleCombatSkill("revive", fallen)) return true;
        } else if (is_in_range(fallen, "heal")) {
            if (can_heal(fallen) && healWithoutInspecting(fallen, target)) return true;
        } else if (!supportOnly) {
            moveToward(fallen, Math.max(40, character.range * 0.75), true);
            return true;
        }
    }

    return false;
}

function priestCombat(target, supportOnly) {
    if (priestTriage(target, supportOnly)) return;
    if (supportOnly || (typeof trioHoldActive !== "undefined" && trioHoldActive)) return;

    var warrior = liveTrioMemberEntity(CONFIG.leader);
    var personalThreat = nearestConfiguredThreatTargeting(character.name);
    if (personalThreat && !returnsDamage(personalThreat) && warrior && trioLeaderTanks() && !(typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(personalThreat))) {
        var held = target && trioFollowerCombatTarget(target, freshWarriorState());
        if (held && held !== personalThreat && followerCanAttackWarriorTarget(held) && is_in_range(held)) priestDamage(held);
        moveToward(warrior, typeof trioFollowerAnchorDistance === "function" ?
            trioFollowerAnchorDistance() : Math.max(20, warrior.range), true);
        return;
    }

    if (!target) {
        sweepWeakMonsters();
        return;
    }

    var warriorState = freshWarriorState();
    target = trioFollowerCombatTarget(target, warriorState);
    if (!target) {
        setPrivateCombatTarget(null);
        sweepWeakMonsters();
        return;
    }

    if (!followerCanAttackWarriorTarget(target)) {
        setPrivateCombatTarget(null);
        return;
    }

    if (!is_in_range(target)) {
        moveToward(target, Math.max(40, character.range * 0.80), true);
        return;
    }

    mageKite(target);
    priestDamage(target);
}

function healWithoutInspecting(patient, combatTarget) {
    if (trioTownCasting() && ratio(patient.hp, patient.max_hp) >= 0.5) return false;
    var cost = character.mp_cost || 0;
    if (availableCombatMp() < cost) return false;

    var result = performCombatAction("heal", function () { return heal(patient); }, cost);
    var targetToRestore = combatTarget && !combatTarget.dead ? combatTarget : null;
    setPrivateCombatTarget(targetToRestore);
    return result;
}

function rogueTrioCombat(target) {
    var warrior = trioVisiblePlayer(CONFIG.leader);

    var leader = freshWarriorState();
    target = trioFollowerCombatTarget(target, leader);
    if (!target) {
        setPrivateCombatTarget(null);
        return;
    }

    var personalThreat = nearestConfiguredThreatTargeting(character.name);
    if (personalThreat && !returnsDamage(personalThreat) && warrior && trioLeaderTanks() && !(typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(personalThreat))) {
        if (personalThreat !== target && distance(character, target) <= rogueAttackReach() && is_in_range(target) && trioWarriorHolds(target) &&
            !rogueDamage(target)) trioBasicStrike(target);
        moveToward(warrior, Math.max(20, warrior.range));
        return;
    }

    if (!trioWarriorHolds(target)) return;

    var d = distance(character, target);
    var inReach = d <= rogueAttackReach() && is_in_range(target);
    if (inReach && rogueDamage(target)) return;
    if (!inReach) rogueFan(target);
    var cost = character.mp_cost || 0;
    if (inReach && followerCanAttackWarriorTarget(target) && can_attack(target) && availableCombatMp() >= cost) {
        performCombatAction("attack", function () {
            var request = attack(target);
            rogueWatchAttack(request, d);
            return request;
        }, cost, target);
    }

    if (rogueTooFarResync()) moveToward(target, 0);
    else if (!inReach) moveToward(target, rogueStandDistance());
}
