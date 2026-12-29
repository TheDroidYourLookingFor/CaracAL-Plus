/** Deciding whether a hunt is worth doing */
function monsterHuntTraitProblem(monster) {
    if (monster.cute || monster.pet || monster.peaceful) return "it is a pet or peaceful creature";
    if (monster.abilities && Object.keys(monster.abilities).length) {
        return "it has special abilities (" + Object.keys(monster.abilities).join(", ") + ")";
    }
    if (monster.poisonous) return "it is poisonous";
    if (monster.rbuff || monster.cbuff) return "it buffs the players who attack it";
    if (monster.explosion || monster.trap) return "it explodes or sets traps";
    if (monster.goldsteal || monster.escapist || monster.supporter || monster.operator ||
        monster.drop_on_hit) return "it has hard-to-model tricks";
    if (monster.hide) return "it hides from view";
    var speed = monster.speed || 0;
    var charge = monster.charge || (
        speed >= 60 ? Math.round(speed * 1.20) :
        speed >= 50 ? Math.round(speed * 1.30) :
        speed >= 32 ? Math.round(speed * 1.40) :
        speed >= 20 ? Math.round(speed * 1.60) :
        speed >= 10 ? Math.round(speed * 1.70) :
        Math.round(speed * 2));
    if (charge > 160) return "it charges too fast";
    return null;
}

/**
 * The level of the monster Daisy picked, read back from the number she asks for: she divides a fixed amount of work by its HP, and
 * a level adds half the base HP. Null at her maximum of 500, where the number says nothing.
 */
function monsterHuntLevel(hunt) {
    var base = G.monsters[hunt.type] || {};
    if (!(hunt.c > 0) || hunt.c >= 500 || !(base.hp > 0)) return null;
    var spawns = 0;
    for (var mapName in G.maps) {
        var map = G.maps[mapName];
        if (!map || map.irregular) continue;
        (map.monsters || []).forEach(function (pack) { if (pack && pack.type === hunt.type) spawns += pack.count || 0; });
    }
    var hp = 1200000 * Math.max(1, spawns) / hunt.c / ((Number(base.respawn) || 0) + 0.25);
    return Math.max(1, Math.min(30, Math.round((hp / base.hp - 1) * 2 + 1)));
}

function monsterHuntPlanningMonster(type, level) {
    var monster = monsterPlanningStats(type);
    if (!monster) return null;
    var padded = Object.assign({}, monster);
    var base = G.monsters[type];
    if (level) {
        padded.hp = base.hp * (1 + (level - 1) / 2);
        padded.attack = (base.attack || 0) * (1 + (level > 1 ? Math.min(level, 12) * (monsterHuntSpawnSlots(type).grow ? 0.05 : 0.125) : 0));
    }
    padded.hp = Math.max(1, (padded.hp || 1) * MONSTER_HUNT_HEADROOM);
    padded.max_hp = padded.hp;
    padded.attack = (padded.attack || 0) * MONSTER_HUNT_HEADROOM;
    return padded;
}

/**
 * The Trio's HP/MP/position at this instant say nothing about whether a monster is safe (the
 * Warrior may be mid-fight, the Priest low on MP).  Plan with full bars and everybody together,
 * but only from members that are really alive, ready, on this server and on this map.
 */
function monsterHuntIdealStates() {
    var states = freshTeamStates();
    var warrior = null;
    states.forEach(function (state) {
        if (state.name === CONFIG.leader) warrior = state;
    });
    if (!warrior || warrior.rip || !(warrior.hp > 0)) {
        return { transient: true, reason: "the Warrior's state is not available" };
    }
    var ready = states.filter(function (state) {
        return !state.rip && state.hp > 0 && state.readyForParty && state.setupComplete &&
            !state.scriptPaused && state.serverRegion === warrior.serverRegion &&
            state.serverId === warrior.serverId && state.map === warrior.map &&
            state.instance === warrior.instance;
    });
    var needed = TEAM.length;
    if (ready.length < needed) {
        return { transient: true, reason: "waiting for the whole Trio (" + ready.length + "/" + needed + ")" };
    }
    return {
        states: ready.map(function (state) {
            var copy = Object.assign({}, state);
            copy.hp = copy.max_hp;
            copy.mp = copy.max_mp;
            copy.map = warrior.map;
            copy.instance = warrior.instance;
            copy.x = warrior.x;
            copy.y = warrior.y;
            copy.rip = false;
            return copy;
        })
    };
}

/** Monsters that take ten minutes and more to come back: only what already stands there can be killed. */
function monsterHuntIsRare(type) {
    return ((G.monsters[type] || {}).respawn || 0) > MONSTER_HUNT_MAX_RESPAWN_SECONDS;
}

/** The pack the Trio will actually hunt at: { count, grow }. A growing one refills at once while a third of it is dead. */
function monsterHuntSpawnSlots(type, destination) {
    var largest = null;
    var local = null;
    for (var mapName in G.maps) {
        var map = G.maps[mapName];
        if (!map || map.ignore || map.instance || map.pvp || map.event) continue;
        (map.monsters || []).forEach(function (pack) {
            if (!pack || pack.type !== type || !pack.count) return;
            var x, y;
            if (pack.boundary) {
                x = (pack.boundary[0] + pack.boundary[2]) / 2;
                y = (pack.boundary[1] + pack.boundary[3]) / 2;
            } else if (pack.position) {
                x = pack.position[0];
                y = pack.position[1];
            } else {
                return;
            }
            if (!largest || pack.count > largest.count) largest = pack;
            if (destination && destination.map === mapName &&
                Math.abs(destination.x - x) < 1 && Math.abs(destination.y - y) < 1) {
                if (!local || pack.count > local.count) local = pack;
            }
        });
    }
    var chosen = local || largest;
    return { count: Math.max(1, chosen ? chosen.count : 1), grow: !!(chosen && chosen.grow) };
}

function monsterHuntTravelSeconds(from, to) {
    if (!from || !to) return MONSTER_HUNT_CROSS_MAP_SECONDS;
    if (from.map !== to.map) return MONSTER_HUNT_CROSS_MAP_SECONDS;
    var speed = Math.max(20, Number(character.speed) || 50);
    return Math.hypot(from.x - to.x, from.y - to.y) / speed * 1.3 + 5;
}

/**
 * Realistic damage multiplier against a monster using Adventure Land's doubled piercing rule
 * (matching game damage_multiplier(defense - piercing * 2)).
 */
function monsterHuntMitigation(state, monster) {
    var magical = state.damageType === "magical" || state.ctype === "mage" || state.ctype === "priest";
    var defense = magical ? (monster.resistance || 0) : (monster.armor || 0);
    var piercing = magical ? (state.rpiercing || 0) : (state.apiercing || 0);
    var net = defense - piercing * 2;
    return typeof damage_multiplier === "function" ? damage_multiplier(net) : defenseMultiplier(net);
}

/**
 * Estimates sustained kills per second for one party member against a pack, accounting for
 * doubled piercing, actual Priest heal share, and multi-target skills (Ranger 3shot/5shot,
 * Warrior cleave, Mage splash) without double-counting overkill on weak mobs.
 */
function monsterHuntMemberKillRate(state, monster, slots, healShare) {
    if (!state || state.rip || !(state.hp > 0) || hurtsItself(state, monster)) return { kps: 0, targets: 1 };
    if (monster.invincible || (monster.mtype && typeof monsterStat === "function" && monsterStat(monster, "invincible"))) {
        return { kps: 0, targets: 1 };
    }
    var hp = Math.max(1, Number(monster.hp) || 1);
    var freq = Math.max(0.1, Number(state.frequency) || 1);
    var accuracy = hitChance(state, monster);
    var critChance = Math.min(1, Math.max(0, (state.crit || 0) / 100));
    var critBonus = Math.max(0, Number(state.critdamage) || 0);
    var critMult = 1 + critChance * (1 + critBonus / 100);
    var oneHp = !!(monster["1hp"] || (monster.mtype && typeof monsterStat === "function" && monsterStat(monster, "1hp")));
    var hit = oneHp ? Math.max(0.01, (1 + critChance) * accuracy) :
        Math.max(1, (Number(state.attack) || 1) * monsterHuntMitigation(state, monster) * accuracy * critMult);
    var uptime = state.ctype === "priest" ? Math.max(0.25, 1 - healShare) : 1;
    var aoeAllowed = CONFIG.allowMultiTargetSkills !== false && slots.count >= 2 && !monsterIsImmune(monster);
    var targets = 1;
    var swingKps = Math.min(freq, (hit * freq) / hp);

    if (aoeAllowed && state.ctype === "ranger") {
        var lvl = Number(state.level) || 0;
        var s5 = G.skills && G.skills["5shot"];
        var s3 = G.skills && G.skills["3shot"];
        if (s5 && lvl >= (s5.level || 75) && slots.count >= 4) {
            var t5 = Math.min(5, slots.count);
            var h5 = oneHp ? hit : hit * (s5.damage_multiplier || 0.5);
            var k5 = Math.min(t5 * freq, (h5 * t5 * freq) / hp);
            if (k5 > swingKps) { swingKps = k5; targets = t5; }
        }
        if (s3 && lvl >= (s3.level || 60) && slots.count >= 2) {
            var t3 = Math.min(3, slots.count);
            var h3 = oneHp ? hit : hit * (s3.damage_multiplier || 0.7);
            var k3 = Math.min(t3 * freq, (h3 * t3 * freq) / hp);
            if (k3 > swingKps) { swingKps = k3; targets = t3; }
        }
    } else if (aoeAllowed && state.ctype === "mage") {
        targets = Math.min(2, slots.count);
        swingKps = Math.min(targets * freq, (hit * 1.25 * freq) / hp);
    }

    var totalKps = swingKps * uptime;
    if (aoeAllowed && state.ctype === "warrior" && CONFIG.useCleave !== false) {
        var cleave = G.skills && G.skills.cleave;
        var cleaveLvl = (cleave && cleave.level) || 52;
        if ((Number(state.level) || 0) >= cleaveLvl) {
            var cleaveCd = Math.max(1, ((cleave && cleave.cooldown) || 1200) / 1000);
            var cleaveTargets = Math.min(4, slots.count);
            var cleaveKps = Math.min(cleaveTargets / cleaveCd, (hit * cleaveTargets / cleaveCd) / hp) * 0.75;
            totalKps += cleaveKps;
            targets = Math.max(targets, cleaveTargets);
        }
    }
    return { kps: totalKps, targets: targets };
}

/** Computes realistic sustained party kills/sec for a hunt target and pack size. */
function monsterHuntPartyKillRate(monster, states, slots) {
    var projection = combatProjection(monster, states);
    var healDps = 0;
    states.forEach(function (state) {
        if (state && !state.rip && state.ctype === "priest") {
            healDps = Math.max(healDps, Math.max(0, state.heal || 0) * Math.max(0.1, state.frequency || 1));
        }
    });
    var healShare = healDps > 0 ? Math.min(0.65, (projection.incomingDps || 0) / healDps) : 0;
    var sumKps = 0;
    var maxTargets = 1;
    states.forEach(function (state) {
        var part = monsterHuntMemberKillRate(state, monster, slots, healShare);
        sumKps += part.kps;
        if (part.targets > maxTargets) maxTargets = part.targets;
    });
    return { kps: Math.max(0.01, sumKps * MONSTER_HUNT_EFFICIENCY), targets: maxTargets };
}

/**
 * What hunts of this kind really took, from the start of the way out to the last kill, for as many monsters as asked now: the middle one of the
 * last five, the faster one of two. A smaller number means stronger monsters, so a hunt for clearly more of them says nothing about this one. Null without any.
 */
function monsterHuntKnownSeconds(hunt) {
    var times = (monsterHuntState.history || []).filter(function (entry) {
        return entry.type === hunt.type && entry.outcome === "completed" && entry.ms > 0 && entry.count >= 5 &&
            entry.count <= hunt.c * 1.15;
    }).slice(0, 5).map(function (entry) { return entry.ms / 1000 * Math.max(1, hunt.c / entry.count); }).sort(function (a, b) { return a - b; });
    return times.length ? times[Math.floor((times.length - 1) / 2)] : null;
}

/**
 * How long a hunt takes. High levels are gone after the first two rounds of a pack: a new monster comes back at half the level, and each kill
 * of a level 1 takes one off all others of its kind.
 */
function monsterHuntEstimate(hunt, monster, states, destination) {
    var base = G.monsters[hunt.type] || {};
    var slots = monsterHuntSpawnSlots(hunt.type, destination);
    var level = monsterHuntLevel(hunt);
    var evalMonster = level > 1 ? monsterHuntPlanningMonster(hunt.type, 1 + (level - 1) * Math.min(0.5, 2 * slots.count / hunt.c)) : monster;
    var observed = observedKillSeconds(hunt.type);
    var combatRate;
    var killSeconds;
    if (observed && !(level > 1)) {
        killSeconds = observed * 1.10;
        combatRate = 1 / Math.max(0.15, killSeconds);
    } else {
        var party = monsterHuntPartyKillRate(evalMonster, states, slots);
        var switchOverhead = MONSTER_HUNT_KILL_OVERHEAD_SECONDS / Math.max(1, party.targets);
        killSeconds = 1 / party.kps;
        combatRate = 1 / (killSeconds + switchOverhead);
    }
    var respawn = Math.max(0, Number(base.respawn) || 0);
    var standing = slots.count;
    if (respawn >= 20 && !slots.grow && destination && G.maps[destination.map]) {
        var toured = monsterHuntSlowPacks(hunt.type, destination.map);
        if (toured.length > 1) standing = monsterHuntNearPacks(toured, respawn).reduce(function (total, pack) { return total + pack.count; }, 0);
    }
    var spawnRate = monsterHuntIsRare(hunt.type) || slots.grow && slots.count >= 3 ? Infinity : 0.85 * standing / (respawn + 0.25 + killSeconds);
    var rate = Math.max(0.0001, Math.min(combatRate, spawnRate));
    var killTotalSeconds = hunt.c / rate;
    var oneWay = monsterHuntTravelSeconds(monsterHuntDaisy(), destination);
    var known = monsterHuntKnownSeconds(hunt);
    if (known) {
        return {
            known: true,
            killSeconds: known / hunt.c,
            slots: slots.count,
            killsPerMinute: hunt.c * 60 / known,
            travelSeconds: oneWay * 2,
            totalSeconds: known + oneWay
        };
    }
    return {
        killSeconds: killSeconds,
        slots: slots.count,
        killsPerMinute: rate * 60,
        travelSeconds: oneWay * 2,
        totalSeconds: oneWay * 2 + MONSTER_HUNT_SEARCH_SECONDS + killTotalSeconds
    };
}

function monsterHuntMinutes(seconds) {
    return Math.max(1, Math.round(seconds / 60));
}

/**
 * The gentlest pack of monsters that all attack at once whoever steps into their area: one that grows, since its levels add less than half the
 * damage, then the smallest. Null when the kind also lives somewhere calm, since it is hunted there.
 */
function monsterHuntRagePack(type) {
    var usual = findTrainingDestination(type);
    if (usual && !usual.rage) return null;
    var best = null;
    for (var mapName in G.maps) {
        var map = G.maps[mapName];
        if (!map || map.ignore || map.instance || map.pvp || map.event) continue;
        (map.monsters || []).forEach(function (pack) {
            if (!pack || pack.type !== type || !pack.count || !pack.boundary || !pack.rage) return;
            var place = { map: mapName, x: (pack.boundary[0] + pack.boundary[2]) / 2, y: (pack.boundary[1] + pack.boundary[3]) / 2,
                count: pack.count, grow: !!pack.grow, rage: true, box: Array.isArray(pack.rage) ? pack.rage.slice() : pack.boundary.slice() };
            if (!best || place.grow > best.grow || place.grow === best.grow && place.count < best.count) best = place;
        });
    }
    return best;
}

/**
 * How a pack like that is fought one by one from outside its area: { map, x, y, box }, or null when the Trio is not made for it. It takes a
 * Warrior who taunts, a Priest who heals well more than one of them deals, a second one who shoots, and a Jack-o Lantern on everybody.
 */
function monsterHuntSiege(place, monster, states, fight) {
    var of = function (type) { return states.filter(function (state) { return state.ctype === type; })[0]; };
    var warrior = of("warrior"), priest = of("priest");
    if (!warrior || warrior.name !== CONFIG.leader || !priest || states.filter(function (state) { return state.range >= 100; }).length < 2) return null;
    if (!states.every(function (state) { var orb = state.equipment && state.equipment.orb; return orb && orb.name === "jacko"; })) return null;
    var dps = monster.damage_type === "pure" ? (monster.attack || 0) * (monster.frequency || 1) : fight.incomingDps;
    if (dps > (priest.heal || 0) * (priest.frequency || 1) * 0.6 || monster.attack > warrior.max_hp * 0.1) return null;
    var spot = siegeSpot(place);
    return spot && { map: place.map, x: spot.x, y: spot.y, box: place.box };
}

/** True for monsters strong enough to attack as a pack at another place: at the calm one they are taken one at a time. */
function monsterHuntRagesElsewhere(type) {
    return Object.keys(G.maps).some(function (name) {
        return (G.maps[name].monsters || []).some(function (pack) { return pack.type === type && pack.count && pack.rage; });
    });
}

/** Whether the tank outlives a pack that attacks as one while it is killed one by one. */
function monsterHuntSurvivesPack(monster, count, fight) {
    var pure = monster.damage_type === "pure";
    var dps = pure ? (monster.attack || 0) * (monster.frequency || 1) : fight.incomingDps;
    var damage = dps * fight.seconds * count * (count + 1) / 2;
    return damage < fight.tank.max_hp * 0.60 + fight.healingPerSecond * fight.seconds * count;
}

/** True on every member while the Trio fights a hunt that asks for only a few kills: the multi-target switch rests then. */
function monsterHuntOneAtATime() {
    if (trioLeads) {
        var tracked = monsterHuntState.handled;
        return !!tracked && tracked.careful === true && tracked.decision === "hunt" && tracked.modeOwned === true && monsterMode === tracked.type;
    }
    var leader = teamState[CONFIG.leader];
    var pursuit = leader && leader.monsterHunt && leader.monsterHunt.pursuit;
    return !!pursuit && pursuit.careful === true && now() - (leader.updatedAt || 0) < 15000;
}

/**
 * Returns { ok, transient, reason, summary }.  "transient" means the answer may change in a few
 * seconds (Trio not gathered yet) rather than being a real no.
 */
function monsterHuntAssess(hunt) {
    if (bossInterruptState) {
        return { ok: false, transient: true, reason: "a boss interrupt is in progress" };
    }
    var serverName = monsterHuntServerName();
    if (hunt.sn && serverName && hunt.sn !== serverName) {
        return { ok: false, transient: false, reason: "the hunt belongs to another server (" + hunt.sn + ")" };
    }
    var base = G.monsters[hunt.type];
    if (!base) return { ok: false, transient: false, reason: "unknown monster type " + hunt.type };
    if ((CONFIG.neverAttackMonsterTypes || []).indexOf(hunt.type) !== -1) {
        return { ok: false, transient: false, reason: "it is on the never-attack list" };
    }
    if (typeof isTrioListedBossType === "function" && isTrioListedBossType(hunt.type)) {
        return { ok: false, transient: false, reason: "it is a boss (left to the boss auto-interrupt)" };
    }
    if (!isManualMonsterChoice(hunt.type) && !isTrainingDummy(hunt.type)) {
        return { ok: false, transient: false, reason: "it is not a huntable type (special, cooperative, immune or no known spawn)" };
    }
    if ((CONFIG.neverHuntMonsterTypes || []).indexOf(hunt.type) !== -1) {
        return { ok: false, transient: false, reason: "it is too strong, so it is never hunted" };
    }
    if (monsterHuntBarred(hunt.type)) {
        return { ok: false, transient: false, reason: "somebody died to it not long ago" };
    }
    var trait = monsterHuntTraitProblem(base);
    if (trait) return { ok: false, transient: false, reason: trait };
    var destination = monsterHuntRagePack(hunt.type) || findTrainingDestination(hunt.type);
    if (!destination) return { ok: false, transient: false, reason: "no known spawn location" };
    if (monsterHuntIsRare(hunt.type) && hunt.c > monsterHuntSpawnSlots(hunt.type, destination).count) {
        return { ok: false, transient: false, reason: "it is a rare spawn and more are asked for than can stand there" };
    }

    var ideal = monsterHuntIdealStates();
    if (!ideal.states) return { ok: false, transient: true, reason: ideal.reason };

    var monster = monsterHuntPlanningMonster(hunt.type, monsterHuntLevel(hunt));
    if (!monster) return { ok: false, transient: false, reason: "no combat data" };
    if (!survivableCombat(monster, ideal.states, true)) {
        return { ok: false, transient: false, reason: "the Trio cannot fight it safely (damage, evasion or reflection)" };
    }
    var fight = combatProjection(monster, ideal.states);
    var siege = destination.rage && hunt.c <= MONSTER_HUNT_FEW_KILLS && hunt.c <= destination.count ? monsterHuntSiege(destination, monster, ideal.states, fight) : null;
    if (destination.rage && !siege && !monsterHuntSurvivesPack(monster, destination.count, fight)) {
        return { ok: false, transient: false, reason: "all " + destination.count + " attack at once there, more than the Trio survives" };
    }
    var regained = fight.incomingDps * (monster.lifesteal || 0) / 100 * fight.seconds / monster.hp;
    if (regained > 0.5) return { ok: false, transient: false, reason: "it steals back more life than the Trio can take" };
    var careful = hunt.c <= MONSTER_HUNT_FEW_KILLS || !destination.rage && monsterHuntRagesElsewhere(hunt.type);

    var estimate = monsterHuntEstimate(hunt, monster, ideal.states, destination);
    if (regained > 0 && !estimate.known) {
        estimate.totalSeconds += hunt.c * estimate.killSeconds * regained / (1 - regained);
        estimate.killSeconds /= 1 - regained;
    }
    var limitSeconds = Math.min(monsterHuntMaxMs(), hunt.ms - MONSTER_HUNT_RETURN_MARGIN_MS) / 1000;
    var detail = hunt.c + " x " + monsterHuntMonsterName(hunt.type) + " (about " +
        monsterHuntMinutes(estimate.totalSeconds) + " min, limit " + monsterHuntMinutes(limitSeconds) +
        " min, ~" + estimate.killSeconds.toFixed(1) + "s per kill)";
    if (estimate.totalSeconds > limitSeconds) {
        return { ok: false, transient: false, reason: "it would take about " +
            monsterHuntMinutes(estimate.totalSeconds) + " min but only " + monsterHuntMinutes(limitSeconds) +
            " min are usable", detail: detail };
    }
    return { ok: true, summary: detail + (siege ? ", one by one from outside" : careful ? ", one at a time" : ""), careful: careful, siege: siege, estimate: estimate, destination: destination };
}

/** Mode handling */
function monsterHuntRestoreMode(tracked) {
    if (!tracked || !tracked.modeOwned) return;
    tracked.modeOwned = false;
    var previous = tracked.previousSelected;
    var chosen = tracked.previousMode && tracked.previousMode !== "auto" ? tracked.previousMode : null;
    monsterHuntState.returning = { from: tracked.type, mode: chosen || "auto", selected: previous || null };
    if (chosen && isManualMonsterChoice(chosen)) {
        if (monsterMode === tracked.type) {
            applyMonsterMode(chosen, { skipRegroup: true });
            trioActivity("targeting", "Monster Hunt: back to " + monsterHuntMonsterName(chosen) + ".", "info");
        } else if (bossInterruptState && bossInterruptState.previousMode === tracked.type) {
            bossInterruptState.previousMode = chosen;
            bossInterruptState.previousSelectedMonster = chosen;
        }
        return;
    }
    if (monsterMode === tracked.type) {
        var restored = applyMonsterMode("auto", {
            skipRegroup: true,
            preserveSelectedMonster: previous || undefined
        });
        if (!restored) applyMonsterMode("auto", { skipRegroup: true });
        trioActivity("targeting", "Monster Hunt: back to Auto mode" +
            (previous ? " (resuming " + monsterHuntMonsterName(previous) + ")." : "."), "info");
    } else if (bossInterruptState && bossInterruptState.previousMode === tracked.type) {
        bossInterruptState.previousMode = "auto";
        if (previous) bossInterruptState.previousSelectedMonster = previous;
    }
}

/** The Trio's hunts (every member's hunt is visible through the shared Trio state) */
function monsterHuntStateOf(states, name) {
    for (var i = 0; i < states.length; i++) {
        if (states[i].name === name) return states[i];
    }
    return null;
}

/**
 * Every hunt held by a Trio member on this server: [{name, type, c, ms, sn, startedAt}].
 * `ms` is projected forward from the moment the member published it.
 */
function monsterHuntTeamHoldings(includeFinished) {
    var timestamp = now();
    var serverName = monsterHuntServerName();
    var states = freshTeamStates();
    var list = [];
    TEAM.forEach(function (name) {
        var hunt = null;
        if (name === character.name) {
            hunt = monsterHuntOwnHunt();
        } else {
            var state = monsterHuntStateOf(states, name);
            var published = state && state.monsterHunt && state.monsterHunt.hunt;
            if (published && published.type) {
                var at = Number(published.at) || state.updatedAt || timestamp;
                var remaining = Math.max(0, (Number(published.ms) || 0) - Math.max(0, timestamp - at));
                hunt = {
                    type: published.type,
                    c: Math.max(0, Number(published.c) || 0),
                    sn: published.sn || null,
                    ms: remaining,
                    startedAt: timestamp - (MONSTER_HUNT_DURATION_MS - remaining)
                };
            }
        }
        if (!hunt || hunt.ms <= 0) return;
        if (hunt.sn && serverName && hunt.sn !== serverName) return;
        if (!includeFinished && hunt.c <= 0) return;
        list.push({ name: name, type: hunt.type, c: hunt.c, ms: hunt.ms, sn: hunt.sn, startedAt: hunt.startedAt });
    });
    return list;
}

function monsterHuntIsSnubbed(name) {
    var until = monsterHuntRuntime.snubbed[name];
    if (!until) return false;
    if (until <= now()) {
        delete monsterHuntRuntime.snubbed[name];
        return false;
    }
    return true;
}

/**
 * What each member needs from Daisy: [{name, want:"request"|"turnin"}].  Members that are dead, paused
 * or in maintenance are not waited for, nor are members that failed to show up at the last visit.
 */
function monsterHuntTeamWants() {
    var states = freshTeamStates();
    var wants = [];
    TEAM.forEach(function (name) {
        var want = null;
        if (name === character.name) {
            want = monsterHuntOwnWant(false);
        } else {
            var state = monsterHuntStateOf(states, name);
            if (state && state.readyForParty && state.monsterHunt && state.monsterHunt.enabled !== false) {
                want = state.monsterHunt.want || null;
            }
        }
        if (want && (name === character.name || !monsterHuntIsSnubbed(name))) wants.push({ name: name, want: want });
    });
    return wants;
}

/** A hunt given up over its pace or a stall is judged once more after three minutes: whatever held the Trio up may be over. */
function monsterHuntIsAbandoned(holding) {
    var entries = monsterHuntState.abandoned.filter(function (entry) {
        return entry.name === holding.name && monsterHuntSameHunt(entry, holding);
    });
    return entries.length > 1 || entries.length === 1 && !(entries[0].retryAt <= now());
}

function monsterHuntPruneMemory(holdings) {
    var timestamp = now();
    var list = monsterHuntState.abandoned;
    var kept = list.filter(function (entry) { return !entry.expiresAt || entry.expiresAt > timestamp; });
    if (kept.length !== list.length) monsterHuntState.abandoned = kept;
    var judged = monsterHuntRuntime.judged;
    Object.keys(judged).forEach(function (name) {
        var mine = holdings.filter(function (holding) { return holding.name === name; })[0];
        if (!mine || mine.type !== judged[name].type) delete judged[name];
    });
}

/**
 * The held hunts (finished ones excluded) grouped by monster type: several members can end up with
 * the same type, and one fight then advances all of their counters.
 */
function monsterHuntGroups() {
    var holdings = monsterHuntTeamHoldings(false);
    monsterHuntPruneMemory(holdings);
    var groups = [];
    holdings.forEach(function (holding) {
        if (monsterHuntIsAbandoned(holding)) return;
        var group = groups.filter(function (entry) { return entry.type === holding.type; })[0];
        if (!group) {
            group = { type: holding.type, sn: holding.sn, holders: [], c: 0, ms: Infinity, startedAt: holding.startedAt };
            groups.push(group);
        }
        group.holders.push(holding.name);
        group.c = Math.max(group.c, holding.c);
        group.ms = Math.min(group.ms, holding.ms);
        group.startedAt = Math.min(group.startedAt, holding.startedAt);
    });
    return groups;
}

function monsterHuntNameList(names) {
    return names.map(function (name) { return alShortName(name); }).join(" + ");
}

/** Logs each newly seen hunt and each new verdict once, and keeps a compact summary for the dashboards. */
function monsterHuntNoteJudgements(evaluated, best) {
    var runtime = monsterHuntRuntime;
    var stats = monsterHuntState.stats;
    var rows = [];
    evaluated.forEach(function (entry) {
        var group = entry.group;
        var reason = entry.verdict.ok ? "" : entry.verdict.reason;
        group.holders.forEach(function (holder) {
            var previous = runtime.judged[holder];
            var isNew = !previous || previous.type !== group.type ||
                group.startedAt - (previous.startedAt || 0) > MONSTER_HUNT_IDENTITY_TOLERANCE_MS;
            if (isNew) {
                stats.seen++;
                monsterHuntLog("Daisy gave " + alShortName(holder) + " " + group.c + " x " +
                    monsterHuntMonsterName(group.type) + " (about " + Math.round(group.ms / 60000) + " min on the clock).",
                    "info", "cyan");
            }
            if (reason && (isNew || previous.reason !== reason)) {
                if (isNew || !previous.reason) stats.skipped++;
                monsterHuntLog("Not attempting " + group.c + " x " + monsterHuntMonsterName(group.type) + " (" +
                    alShortName(holder) + "): " + reason + ". It is left to expire.", "warning", "orange");
            }
            runtime.judged[holder] = {
                type: group.type,
                reason: reason,
                startedAt: isNew ? group.startedAt : previous.startedAt
            };
        });
        rows.push({
            holders: group.holders.slice(),
            type: group.type,
            name: monsterHuntMonsterName(group.type),
            c: group.c,
            msLeft: Math.round(group.ms),
            ok: !!entry.verdict.ok,
            best: !!best && best === entry,
            reason: reason,
            minutes: entry.verdict.estimate ? monsterHuntMinutes(entry.verdict.estimate.totalSeconds) : null
        });
    });
    runtime.lastChoice = { at: now(), rows: rows };
    monsterHuntSave(false);
}

/** The hunt that would run out while the best one is fought, if it can go first and the best one still be finished after it. */
function monsterHuntUrgent(evaluated, best) {
    var needed = function (entry) { return entry.verdict.estimate.totalSeconds * 1000; };
    return evaluated.filter(function (entry) {
        if (entry === best || !entry.verdict.ok) return false;
        var both = needed(entry) + needed(best) + MONSTER_HUNT_RETURN_MARGIN_MS;
        return entry.group.ms < both && best.group.ms > both;
    }).sort(function (a, b) { return a.group.ms - b.group.ms; })[0] || null;
}

/**
 * Assesses every held hunt and picks the best one: the most tokens per minute among the hunts the Trio
 * can safely finish in time, but first the one that would run out meanwhile.  Returns {groups, evaluated, best, transient, blocked, reason}.
 */
function monsterHuntChoose() {
    var groups = monsterHuntGroups();
    if (!groups.length) return { groups: groups, evaluated: [], best: null };
    var evaluated = [];
    for (var i = 0; i < groups.length; i++) {
        var group = groups[i];
        var verdict = monsterHuntAssess({ type: group.type, c: group.c, ms: group.ms, sn: group.sn });
        if (verdict.transient) {
            return { groups: groups, evaluated: [], best: null, transient: true, reason: verdict.reason };
        }
        evaluated.push({ group: group, verdict: verdict });
    }
    var best = null;
    evaluated.forEach(function (entry) {
        if (!entry.verdict.ok) return;
        entry.score = entry.group.holders.length / Math.max(30, entry.verdict.estimate.totalSeconds);
        if (!best || entry.score > best.score) best = entry;
    });
    best = best && monsterHuntUrgent(evaluated, best) || best;
    monsterHuntNoteJudgements(evaluated, best);
    return { groups: groups, evaluated: evaluated, best: best };
}

/** Keeps the last 200 hunt outcomes on the leader for the Hunt Guide stats tab. */
function monsterHuntRecordHistory(tracked, outcome) {
    if (!trioLeads || !tracked) return;
    var timestamp = now();
    var ms = tracked.activatedAt ? Math.max(0, timestamp - tracked.activatedAt - (tracked.awayMs || 0)) : 0;
    monsterHuntState.history = [{
        at: timestamp,
        type: tracked.type,
        count: tracked.initialCount || 0,
        holders: Array.isArray(tracked.holders) ? tracked.holders.length : 1,
        ms: Math.round(ms),
        outcome: outcome
    }].concat(monsterHuntState.history || []).slice(0, 200);
}

/** Pursuit: the one hunt the whole Trio is currently fighting (Warrior only) */
function monsterHuntFinishTracked(outcome) {
    var tracked = monsterHuntState.handled;
    if (!tracked) return;
    monsterHuntRuntime.finishedAt = now();
    var name = monsterHuntMonsterName(tracked.type);
    if (outcome === "completed") {
        monsterHuntRecordHistory(tracked, "completed");
        monsterHuntLog("Hunt target reached: " + name + " is done for " + monsterHuntNameList(tracked.holders) +
            ".", "success", "green");
    } else if (outcome === "gone") {
        monsterHuntRecordHistory(tracked, "expired");
        monsterHuntState.stats.expired++;
        monsterHuntLog("The " + name + " hunt ran out of time before it was finished.", "warning", "orange");
    }
    monsterHuntRestoreMode(tracked);
    monsterHuntState.handled = null;
    monsterHuntRuntime.goneSince = 0;
    monsterHuntRuntime.nextEvalAt = 0;
    monsterHuntSave(true);
    monsterHuntPublishNow();
}

function monsterHuntAbandon(tracked, reason, keepMode) {
    var timestamp = now();
    if (keepMode) tracked.modeOwned = false;
    monsterHuntTeamHoldings(true).forEach(function (holding) {
        if (holding.type !== tracked.type) return;
        monsterHuntState.abandoned.push({
            name: holding.name,
            type: holding.type,
            sn: holding.sn,
            startedAt: holding.startedAt,
            lastCount: holding.c,
            retryAt: /^(no kills|none was there|at the current pace)/.test(reason) ? timestamp + 180000 : undefined,
            expiresAt: timestamp + holding.ms + 60000
        });
    });
    monsterHuntState.abandoned = monsterHuntState.abandoned.slice(-12);
    monsterHuntState.stats.abandoned++;
    monsterHuntRecordHistory(tracked, "abandoned");
    monsterHuntLog("Abandoning the " + monsterHuntMonsterName(tracked.type) + " hunt: " + reason +
        ". Back to normal farming until it expires.", "warning", "orange");
    monsterHuntRestoreMode(tracked);
    monsterHuntState.handled = null;
    monsterHuntRuntime.goneSince = 0;
    monsterHuntRuntime.nextEvalAt = 0;
    monsterHuntSave(true);
    monsterHuntPublishNow();
}

/** Switches the Trio to the chosen hunt.  Returns true when the Trio is now hunting it. */
function monsterHuntActivate(entry, optionCount) {
    var group = entry.group;
    var timestamp = now();
    var queued = pendingMonsterModeChange;
    var previousMode = queued ? (/^auto/.test(queued.mode) ? "auto" : queued.mode) : monsterMode;
    var previousSelected = queued && (queued.options.preserveSelectedMonster || previousMode !== "auto" && previousMode) || selectedMonster;
    var returning = monsterHuntState.returning;
    if (returning && previousMode === returning.from) {
        previousMode = returning.mode;
        previousSelected = returning.selected || previousSelected;
    }
    if (!applyMonsterMode(group.type, { skipRegroup: true, finishActiveTarget: false })) {
        monsterHuntLog("The " + monsterHuntMonsterName(group.type) + " hunt target could not be selected; leaving it.",
            "warning", "orange");
        monsterHuntRuntime.judged[group.holders[0]] = { type: group.type, reason: "could not be selected" };
        return false;
    }
    monsterHuntState.handled = {
        type: group.type,
        sn: group.sn || null,
        holders: group.holders.slice(),
        startedAt: group.startedAt,
        seenAt: timestamp,
        initialCount: group.c,
        lastCount: group.c,
        lastProgressAt: timestamp,
        watchedAt: timestamp,
        progressBase: null,
        progressStartedAt: 0,
        decision: "hunt",
        reason: entry.verdict.summary || "",
        careful: entry.verdict.careful === true,
        siege: entry.verdict.siege || null,
        activatedAt: timestamp,
        deathsAtStart: monsterHuntDeaths(),
        modeOwned: true,
        previousSelected: previousSelected,
        previousMode: previousMode,
        completedAt: 0
    };
    monsterHuntRuntime.goneSince = 0;
    monsterHuntState.stats.accepted++;
    monsterHuntSave(true);
    var others = (optionCount || 1) - 1;
    monsterHuntLog("Taking the best hunt" + (others > 0 ? " of " + optionCount : "") + ": " + entry.verdict.summary +
        " (" + monsterHuntNameList(group.holders) + "). The Trio is heading out." +
        (others > 0 ? " The other " + (others === 1 ? "hunt is" : others + " hunts are") + " left for later." : ""),
        "success", "green");
    monsterHuntPublishNow();
    return true;
}

/** A target picked by hand during a hunt is kept for the time between hunts. True when it was noted here. */
function monsterHuntHoldsTarget(mode, options) {
    var tracked = monsterHuntState.handled;
    if (!tracked || !tracked.modeOwned || !monsterHuntEnabled() || bossInterruptState || mode === tracked.type ||
        options.skipRegroup || options.interrupt || options.deathProtection) return false;
    tracked.previousMode = mode;
    if (mode !== "auto") tracked.previousSelected = mode;
    monsterHuntSave(true);
    monsterHuntLog((mode === "auto" ? "Auto" : monsterHuntMonsterName(mode)) +
        " is the target between Monster Hunts now. Switch the hunts off to go there at once.", "info", "cyan");
    return true;
}

/** True while a kind of monster is left alone because the Warrior died to it: at most four hours after one death to what was beaten three times before. A death in a raging pack says nothing about the calm place it is hunted at now. */
function monsterHuntBarred(type) {
    var death = monsterHuntState.deadly[type];
    if (!death || !death.calm && monsterHuntRagesElsewhere(type) && !monsterHuntRagePack(type)) return false;
    var known = (monsterHuntState.history || []).filter(function (entry) { return entry.type === type && entry.outcome === "completed" && entry.count > MONSTER_HUNT_FEW_KILLS; }).length;
    var until = known >= 3 && death.until - death.at <= MONSTER_HUNT_DEADLY_MS ? Math.min(death.until, death.at + MONSTER_HUNT_UNLUCKY_MS) : death.until;
    return now() < until;
}

/** After a death: four hours off when the hunt went well until then, a day when it hardly began or asked for few kills, a week for a second one within a week. */
function monsterHuntNoteDeath(tracked) {
    var timestamp = now(), before = monsterHuntState.deadly[tracked.type];
    var again = before && timestamp - before.at < MONSTER_HUNT_DEADLY_AGAIN_MS;
    var wentWell = (tracked.initialCount || 0) - (tracked.lastCount || 0) >= 10;
    monsterHuntState.deadly[tracked.type] = { at: timestamp, calm: !monsterHuntRagePack(tracked.type), until: timestamp +
        (again ? MONSTER_HUNT_DEADLY_AGAIN_MS : wentWell ? MONSTER_HUNT_UNLUCKY_MS : MONSTER_HUNT_DEADLY_MS) };
}

/** Keeps the last 60 stretches in which every held hunt was turned down, with the reasons, for the Hunt Guide. */
function monsterHuntNoteIdle() {
    var timestamp = now(), choice = monsterHuntRuntime.lastChoice;
    if (!trioLeads || !monsterHuntEnabled() || monsterHuntState.handled || monsterHuntRuntime.visit || bossInterruptState || character.cave ||
        !choice || timestamp - choice.at > 120000 || !choice.rows.length || choice.rows.some(function (row) { return row.ok; })) return;
    var list = monsterHuntState.idle, span = list[0];
    if (!span || timestamp - span.at - span.ms > 90000) {
        span = { at: timestamp, ms: 0, why: [] };
        monsterHuntState.idle = [span].concat(list).slice(0, 60);
    }
    span.ms = timestamp - span.at;
    choice.rows.forEach(function (row) {
        span.why = span.why.filter(function (entry) { return entry.type !== row.type; }).concat({ type: row.type, reason: row.reason }).slice(-5);
    });
    if (timestamp - monsterHuntRuntime.savedAt > 60000) monsterHuntSave(true);
}

/** Drops the hunt as soon as the Warrior dies in it, before the way back from town begins. True when there was one. */
function monsterHuntDroppedByDeath() {
    var tracked = monsterHuntState.handled;
    if (!trioLeads || !tracked || monsterMode !== tracked.type) return false;
    monsterHuntNoteDeath(tracked);
    monsterHuntAbandon(tracked, "the Warrior died");
    return true;
}

/** Time spent away from the hunt (an event, a boss, the cave, a restart) counts neither as minutes without a kill nor in the pace or the time the hunt took. */
function monsterHuntSkipAway(tracked, timestamp) {
    var away = timestamp - (tracked.watchedAt || timestamp);
    tracked.watchedAt = timestamp;
    if (away < 5000) return;
    tracked.awayMs = (tracked.awayMs || 0) + away;
    tracked.lastProgressAt = Math.min(timestamp, tracked.lastProgressAt + away);
    if (tracked.progressStartedAt) tracked.progressStartedAt = Math.min(timestamp, tracked.progressStartedAt + away);
}

/** True for a moment after a hunt ended: the next hunt or the way to Daisy is about to be chosen, so nobody sets off for the old target. */
function monsterHuntChoosingNext() {
    return trioLeads && monsterHuntEnabled() && now() - (monsterHuntRuntime.finishedAt || 0) < (monsterHuntRuntime.wantSince ? 15000 : 3000);
}

/** The way back to the user's own target can wait for a fight and is lost in a restart: it is done once nothing is left to wait for. */
function monsterHuntReturnHome() {
    var returning = monsterHuntState.returning;
    if (!returning || pendingMonsterModeChange || bossInterruptState) return;
    monsterHuntState.returning = null;
    if (monsterMode === returning.from && returning.mode !== returning.from) {
        applyMonsterMode(returning.mode, { skipRegroup: true, preserveSelectedMonster: returning.mode === "auto" && returning.selected || undefined });
    }
    monsterHuntSave(true);
}

/** Runs each tick while the Trio is fighting a hunt. */
function monsterHuntWatch(tracked) {
    var runtime = monsterHuntRuntime;
    var timestamp = now();
    var holdings = monsterHuntTeamHoldings(true).filter(function (holding) { return holding.type === tracked.type; });
    if (!holdings.length) {
        if (!runtime.goneSince) runtime.goneSince = timestamp;
        if (timestamp - runtime.goneSince >= MONSTER_HUNT_GONE_GRACE_MS) monsterHuntFinishTracked("gone");
        return;
    }
    runtime.goneSince = 0;
    var active = holdings.filter(function (holding) { return holding.c > 0; });
    if (!active.length) {
        tracked.completedAt = timestamp;
        monsterHuntFinishTracked("completed");
        return;
    }
    var count = 0;
    var msLeft = Infinity;
    active.forEach(function (holding) {
        count = Math.max(count, holding.c);
        msLeft = Math.min(msLeft, holding.ms);
    });

    if (bossInterruptState) {
        tracked.deathsAtStart = monsterHuntDeaths();
        return;
    }
    monsterHuntSkipAway(tracked, timestamp);
    if (pendingMonsterModeChange && pendingMonsterModeChange.mode === tracked.type) {
        tracked.lastProgressAt = timestamp;
        return;
    }
    if (monsterHuntDeaths() > tracked.deathsAtStart) {
        monsterHuntNoteDeath(tracked);
        monsterHuntAbandon(tracked, "the Warrior died");
        return;
    }
    if (monsterMode !== tracked.type) {
        monsterHuntAbandon(tracked, "the hunt target was changed", true);
        return;
    }
    if (count < tracked.lastCount) {
        if (tracked.progressBase === null) {
            tracked.progressBase = count;
            tracked.progressStartedAt = timestamp;
        }
        tracked.lastCount = count;
        tracked.lastProgressAt = timestamp;
        monsterHuntSave(false);
    }

    var serverName = monsterHuntServerName();
    var hunted = active[0];
    if (hunted.sn && serverName && hunted.sn !== serverName) {
        monsterHuntAbandon(tracked, "the Trio left the server the hunt was started on");
        return;
    }
    if (monsterHuntIsRare(tracked.type) && timestamp - tracked.lastProgressAt > MONSTER_HUNT_RARE_WAIT_MS) {
        monsterHuntAbandon(tracked, "none was there; somebody else may be hunting them");
        return;
    }
    if (timestamp - tracked.lastProgressAt > MONSTER_HUNT_NO_PROGRESS_MS) {
        monsterHuntAbandon(tracked, "no kills counted for " +
            Math.round(MONSTER_HUNT_NO_PROGRESS_MS / 60000) + " minutes");
        return;
    }
    if (tracked.progressBase !== null) {
        var done = tracked.progressBase - count;
        var elapsed = timestamp - tracked.progressStartedAt;
        if (done >= MONSTER_HUNT_MIN_ETA_KILLS && elapsed >= MONSTER_HUNT_MIN_ETA_MS) {
            var perKillMs = elapsed / done;
            var etaMs = count * perKillMs;
            var returnMs = monsterHuntTravelSeconds(character, monsterHuntDaisy()) * 1000;
            if (etaMs * 0.85 + returnMs > msLeft) {
                monsterHuntAbandon(tracked, "at the current pace " + count + " more kills need about " +
                    Math.round(etaMs / 60000) + " min but only " + Math.round(msLeft / 60000) + " min are left");
            }
        }
    }
}

/**
 * The packs that are fought in turn. The biggest and those near it, when they hold at least half of the monsters: a pack far away costs more
 * than its respawns are worth. All of them, near ones side by side, when the whole round is walked before the first pack is back.
 */
function monsterHuntNearPacks(packs, respawn) {
    var sum = function (list) { return list.reduce(function (total, pack) { return total + pack.count; }, 0); };
    var gap = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
    var biggest = packs.slice().sort(function (a, b) { return b.count - a.count; })[0];
    var near = packs.filter(function (pack) { return gap(pack, biggest) <= MONSTER_HUNT_NEAR_PACK_PX; });
    if (sum(near) * 2 < sum(packs)) return packs;
    if (near.length === packs.length) return near;
    var round = [biggest], left = packs.filter(function (pack) { return pack !== biggest; });
    while (left.length) {
        var last = round[round.length - 1];
        left.sort(function (a, b) { return gap(last, a) - gap(last, b); });
        round.push(left.shift());
    }
    var way = round.reduce(function (total, pack, index) { return total + gap(pack, round[(index + 1) % round.length]); }, 0);
    var seconds = way * 1.2 / (character.speed || 60) + sum(packs) * 2;
    if (seconds > (respawn || 0)) return near;
    round.whole = true;
    return round;
}

/** All packs of a kind on one map that do not refill by themselves, with their middle. */
function monsterHuntSlowPacks(type, mapName) {
    return (G.maps[mapName].monsters || []).filter(function (pack) {
        return pack.type === type && pack.count && pack.boundary && !pack.grow;
    }).map(function (pack) {
        return { map: mapName, x: (pack.boundary[0] + pack.boundary[2]) / 2, y: (pack.boundary[1] + pack.boundary[3]) / 2, count: pack.count };
    });
}

/**
 * The pack to stand at while a hunt is on: monsters that take long to come back are fought pack by pack on their map, moving on once
 * one has been empty for a few seconds, longer when the next one is far. Null when one pack is all there is or it refills quickly.
 */
function monsterHuntPack(type) {
    if (!monsterHuntSearchesSpawn() || monsterMode !== type) return null;
    var raging = monsterHuntRagePack(type);
    if (raging) return raging;
    var base = findTrainingDestination(type);
    var definition = G.monsters[type] || {};
    if (!base || !((definition.respawn || 0) >= 20)) return null;
    var packs = monsterHuntSlowPacks(type, base.map);
    if (packs.length < 2) return null;
    var place = monsterHuntRuntime.pack;
    if (!place || place.type !== type) place = monsterHuntRuntime.pack = { type: type, index: 0, emptySince: 0, seenAt: 0 };
    packs = place.packs = place.packs || monsterHuntNearPacks(packs, definition.respawn);
    var here = packs[place.index % packs.length];
    if (character.map !== here.map || distance(character, here) > 200) place.emptySince = 0;
    else if (!place.emptySince || now() - place.seenAt > 2000) place.emptySince = now();
    else if (packs.length > 1 && now() - place.emptySince > (packs.whole ? 1500 : Math.hypot(here.x - packs[(place.index + 1) % packs.length].x,
        here.y - packs[(place.index + 1) % packs.length].y) > MONSTER_HUNT_NEAR_PACK_PX ? 12000 : 5000)) {
        place.index = (place.index + 1) % packs.length;
        place.emptySince = 0;
    }
    place.seenAt = now();
    return packs[place.index % packs.length];
}

/** True for hunted monsters at a pack across the map that is left out: seen from here, but not worth the way. */
function monsterHuntOutOfTheWay(monster) {
    var place = monsterHuntRuntime.pack;
    if (!place || !place.packs || place.type !== monster.mtype || !monsterHuntSearchesSpawn()) return false;
    return place.packs[0].map === character.map && place.packs.every(function (pack) {
        return Math.hypot(monster.x - pack.x, monster.y - pack.y) > MONSTER_HUNT_NEAR_PACK_PX - 50;
    });
}

/**
 * Manual targets have no built-in "look around" behaviour; while a hunt is being fought the Warrior
 * uses the same spawn-search pattern Auto mode uses (TrioMovement.5 travelToTeamOrMonsters).
 */
function monsterHuntSearchesSpawn() {
    if (!trioLeads) return false;
    var tracked = monsterHuntState.handled;
    return !!tracked && tracked.decision === "hunt" && tracked.modeOwned === true &&
        monsterMode === tracked.type;
}

var monsterHuntTargetCache = {};

function monsterHuntTargetIsSafe(monster, liveStats) {
    if (!trioLeads || !monster || !liveStats) return true;
    var tracked = monsterHuntState.handled;
    if (!tracked || tracked.decision !== "hunt" || tracked.modeOwned !== true ||
        monster.mtype !== tracked.type || monsterMode !== tracked.type) return true;
    var timestamp = now();
    var cached = monsterHuntTargetCache[monster.id];
    if (cached && timestamp - cached.at < 5000) return cached.ok;
    var ideal = monsterHuntIdealStates();
    if (!ideal.states) return true;
    var ok = survivableCombat(Object.assign({}, liveStats), ideal.states, true);
    monsterHuntTargetCache[monster.id] = { ok: ok, at: timestamp };
    var ids = Object.keys(monsterHuntTargetCache);
    if (ids.length > 200) {
        ids.forEach(function (id) {
            if (timestamp - monsterHuntTargetCache[id].at > 30000) delete monsterHuntTargetCache[id];
        });
    }
    if (!ok && timestamp - monsterHuntRuntime.lastTooStrongLogAt > 60000) {
        monsterHuntRuntime.lastTooStrongLogAt = timestamp;
        trioActivity("targeting", "Monster Hunt: leaving a too-strong " + monsterHuntMonsterName(tracked.type) +
            " (level " + (monster.level || "?") + ", " + Math.round(liveStats.attack || 0) + " ATK, " +
            Math.round(liveStats.hp || 0) + " HP) alone.", "warning");
    }
    return ok;
}
