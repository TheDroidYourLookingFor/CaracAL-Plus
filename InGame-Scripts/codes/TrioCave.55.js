var CAVE_DORR = { map: "main", x: 816, y: 1200 };
var CAVE_GATHER_MS = 6 * 60 * 1000;
var CAVE_RETRY_MS = 60 * 60 * 1000;
var CAVE_VISIT_CHECK_MS = 10 * 60 * 1000;
var CAVE_HUNTS_FIRST_MS = 60 * 60 * 1000;
var CAVE_FLOOR_ENDS_AT_MS = [16.5 * 60 * 1000, 9 * 60 * 1000, 0];
var CAVE_HISTORY_KEY = "droid_trio_cave_history_v1";
var CAVE_CELL = 16;
var CAVE_HOSTILE_SIDES = { enemy: true, predator: true, duel_left: true, duel_right: true };

var CAVE_VISIT_KEY = "droid_trio_cave_visit_v1";

var caveNextTryAt = now() + 90000;
var caveVisitAt = now() + 20000;
var caveVisitBusy = false;
var caveEnterBusy = false;
var caveEnterTries = 0;
var caveGatherAt = 0;
var caveDueSince = 0;
var caveHuntSeenAt = 0;
var caveResumeCheckAt = 0;
var caveResumeUntil = 0;
var caveWasInside = false;
var caveRun = null;
var caveNav = {};
var cavePath = null;

function caveLog(message, level) {
    if (caveRun) caveRun.log = [{ at: now(), text: message }].concat(caveRun.log).slice(0, 14);
    trioActivity("cave", message, level || "info");
}

function caveSay(doing) {
    if (caveRun) caveRun.doing = doing;
    set_message("Cave: " + doing);
}

function caveWhy(error) {
    return error && (error.reason || error.message) || "unknown reason";
}

function caveQuiet(promise) {
    if (promise && promise.catch) promise.catch(function () { });
    return promise;
}

function freshCaveRun(id) {
    return { id: id, startedAt: now(), votedId: null, votedAt: 0, skipped: {}, arrivedAt: {}, shops: {}, talkAt: 0, buyAt: 0,
        doorAt: 0, exitAt: 0, leaveSince: 0, waitSince: 0, publishedAt: 0, focusId: null, deaths: 0, wasRip: false, chests: {}, items: {},
        lastState: null, doing: "", log: [], goalId: null, goalSince: 0, cleanSince: 0, amber: 0, purse: 0 };
}

/** Realm hour as a fraction. The nightly bosses come at 23:00 and 00:00. */
function caveRealmHour() {
    var schedule = parent.S && parent.S.schedule;
    var offset = schedule && Number.isFinite(schedule.time_offset) ? schedule.time_offset :
        { US: -5, EU: 1, ASIA: 7 }[server.region] || 0;
    return ((now() / 3600000 + offset) % 24 + 24) % 24;
}

function caveClashesWithRaid() {
    var ticked = TRIO_RAID_BOSS_TYPES.some(function (type) { return interruptBossTypes && interruptBossTypes[type]; });
    var hour = caveRealmHour();
    return ticked && (hour >= 22.4 || hour < 0.5);
}

/** Why the run cannot start now, or null. */
function caveNotNow() {
    if (!CONFIG.dailyCave) return "switched off";
    if (trioGrinchTrip()) return "the Trio is away for the Grinch";
    if (trioGrinchSoon(45 * 60000)) return "a Grinch is due within 45 minutes";
    if (typeof cave_info !== "function" || TEAM.length < 2 || TEAM.length > 3) return "needs two or three members";
    if (!setupComplete || scriptPaused || maintenanceActive || character.rip) return "Warrior is busy";
    if (bossInterruptState || (character.s && character.s.hopsickness) || parent.S && (parent.S.abtesting || parent.S.goobrawl)) return "event running";
    if (caveClashesWithRaid()) return "nightly bosses are due";
    var courier = freshCourierState();
    if (courier && ["rendezvous", "delivering", "servicing"].indexOf(courier.phase) !== -1) return "delivery running";
    if (trioRestingMembers().length) return trioRestingMembers().join(", ") + " is still too weak";
    var states = freshTeamStates().filter(function (state) {
        return state.readyForParty && !state.rip && state.serverRegion === server.region && state.serverId === server.id &&
            state.hpPotionCount >= 100 && state.mpPotionCount >= 100;
    });
    return states.length === TEAM.length ? null : "not everyone is ready with 100 potions";
}

function publishCaveRun(phase, forMs) {
    var status = phase === "inside" && character.cave ? caveStatus(character.cave) : undefined;
    set(TRIO_CAVE_KEY, { phase: phase, at: now(), until: now() + forMs, run: caveRun && caveRun.id || null, status: status });
}

/** For the Cave window of the dashboard. */
function caveStatus(cave) {
    var route;
    if (cavePath && cavePath.map === character.map && cavePath.points.length &&
        !character.rip && !cave.paused && !scriptPaused && character.moving) {
        route = [[Math.round(character.real_x), Math.round(character.real_y)]];
        for (var point of cavePath.points) route.push([Math.round(point.x), Math.round(point.y)]);
    }
    var items = {};
    Object.keys(caveRun.items).forEach(function (id) { var got = caveRun.items[id]; items[got.name] = (items[got.name] || 0) + got.q; });
    return {
        floor: cave.floor, ends: now() + caveTimeLeft(), started: caveRun.startedAt, doing: caveRun.doing, goal: caveRun.goalId, route: route,
        amber: caveRun.amber, gold: cave.gold || 0, deaths: caveRun.deaths, items: items, log: caveRun.log,
        day: cave.limits ? [cave.limits.amber_spawned || 0, cave.limits.amber || 0] : null,
        choice: cave.choice && !cave.choice.resolved ? cave.choice.title : null,
        rooms: (cave.objectives || []).filter(function (room) { return room.floor === cave.floor; }).map(function (room) {
            return { id: room.id, name: room.name || room.kind, x: Math.round(room.x), y: Math.round(room.y), done: !!room.done,
                required: !!room.required, skipped: caveRun.skipped[room.id] > now() };
        }),
        doors: (cave.doors || []).map(function (door) { return { x: Math.round(door.x), y: Math.round(door.y), down: !!door.down, locked: !!door.locked }; }),
        team: caveMates().concat([character]).map(function (mate) {
            return { name: mate.name, x: Math.round(mate.x), y: Math.round(mate.y), hp: Math.round(ratio(mate.hp, mate.max_hp) * 100), rip: !!mate.rip };
        })
    };
}

function endCaveRun(message, level, retryMs) {
    set(TRIO_CAVE_KEY, null);
    caveGatherAt = 0;
    caveEnterTries = 0;
    caveNextTryAt = now() + retryMs;
    caveVisitAt = now() + 5000;
    if (message) caveLog(message, level);
}

/** Tells the Timers window whether the daily visit is still open and when the next one comes, also when no run is planned. */
function noteCaveVisit() {
    if (now() < caveVisitAt || caveVisitBusy || typeof cave_info !== "function") return;
    caveVisitAt = now() + CAVE_VISIT_CHECK_MS;
    caveVisitBusy = true;
    caveQuiet(cave_info().then(function (visit) {
        if (visit && visit.resets) set(CAVE_VISIT_KEY, { at: now(), available: !!visit.available, resets: visit.resets, home: visit.home || "" });
    })).then(function () { caveVisitBusy = false; }, function () { caveVisitBusy = false; });
}

/** The daily cave is open but the hunts in hand are finished first, an hour at most: nobody asks Daisy for a new one meanwhile. */
function caveComesFirst() {
    if (!trioLeads) {
        var leader = freshWarriorState();
        return !!(leader && leader.monsterHunt && leader.monsterHunt.caveFirst);
    }
    return !!caveDueSince && CONFIG.dailyCave && now() - caveDueSince < CAVE_HUNTS_FIRST_MS;
}

/** Whether a hunt is still being fought or turned in: a run takes about 25 of the 30 minutes a hunt has. */
function caveHuntsRunning() {
    if (typeof monsterHuntState === "undefined" || !monsterHuntEnabled()) return false;
    if (caveDueSince && now() - caveDueSince >= CAVE_HUNTS_FIRST_MS) return false;
    if (monsterHuntState.handled || monsterHuntRuntime.visit || monsterHuntTeamHoldings(true).some(function (hunt) { return hunt.c <= 0; })) caveHuntSeenAt = now();
    return now() - caveHuntSeenAt < 8000;
}

/** Warrior: look once in a while whether today's visit is still open, and call the Trio together. */
function considerCave() {
    noteCaveVisit();
    if (now() < caveNextTryAt || caveVisitBusy) return;
    if (caveNotNow()) { caveNextTryAt = now() + 15000; return; }
    if (caveDueSince && caveHuntsRunning()) { caveNextTryAt = now() + 2000; return; }
    caveVisitBusy = true;
    caveNextTryAt = now() + CAVE_VISIT_CHECK_MS;
    cave_info().then(function (visit) {
        if (!visit || !visit.available) { caveDueSince = 0; return; }
        if (caveNotNow()) return;
        if (caveHuntsRunning()) {
            if (!caveDueSince) caveLog("The daily cave is open. The hunts in hand are finished first.");
            caveDueSince = caveDueSince || now();
            caveNextTryAt = now() + 2000;
            return;
        }
        caveDueSince = 0;
        caveGatherAt = now();
        caveEnterTries = 0;
        publishCaveRun("gather", CAVE_GATHER_MS);
        caveLog("Off to the Cave of Many Dreams.", "success");
    }).catch(function (error) {
        caveLog("Could not check the daily cave: " + caveWhy(error) + ".", "warning");
    }).then(function () { caveVisitBusy = false; });
}

function walkToDorr() {
    if (character.map === CAVE_DORR.map && distance(character, CAVE_DORR) < 70) {
        if (smart.moving) caveQuiet(stop("smart"));
        return true;
    }
    if (!smart.moving && !is_transporting(character) && !(character.c && character.c.town)) {
        cancelSmartTravel();
        justCancelledTravel = false;
        startSmartTravel(CAVE_DORR, true);
    }
    return false;
}

function cavePartyComplete() {
    var names = parent.party_list || [];
    return names.length === TEAM.length && TEAM.every(function (name) { return names.indexOf(name) !== -1; });
}

var caveKickedAt = 0;
/** The whole party goes in and Dorr takes three at most, so whoever else is still in it at the door is put out. */
function caveSendsOutsidersAway() {
    if (now() - caveKickedAt < 5000 || typeof kick_party_member !== "function") return;
    caveKickedAt = now();
    (parent.party_list || []).forEach(function (name) { if (TEAM.indexOf(name) === -1) caveQuiet(kick_party_member(name)); });
}

function gatherForCave() {
    if (!walkToDorr()) { set_message("To the cave"); return; }
    var chaser = trioVisibleEntities().filter(function (entity) {
        return entity.type === "monster" && !entity.dead && TEAM.indexOf(entity.target) !== -1 && is_in_range(entity);
    })[0];
    if (chaser && can_attack(chaser)) { caveQuiet(attack(chaser)); return; }
    set_message("Waiting at the cave");
    if (!trioLeads || caveEnterBusy) return;
    var here = TEAM.every(function (name) {
        var mate = name === character.name ? character : trioVisiblePlayer(name);
        return mate && !mate.rip && distance(mate, CAVE_DORR) < 130;
    });
    if (!here) return;
    if (!cavePartyComplete()) { caveSendsOutsidersAway(); return; }
    caveEnterBusy = true;
    caveEnterTries++;
    cave_enter().then(function () { caveLog("Entered the cave.", "success"); }).catch(function (error) {
        caveLog("Dorr did not let us in: " + caveWhy(error) + ".", "warning");
        if (caveWhy(error) === "daily_opening_used" || caveEnterTries >= 6) endCaveRun("No cave run now.", "warning", CAVE_RETRY_MS);
    }).then(function () { trioTimeout(function () { caveEnterBusy = false; }, 5000); });
}

/** Thrown out by a disconnect or a script restart: the place is kept until the clock runs out. */
function resumeCave() {
    if (now() >= caveResumeCheckAt && !caveVisitBusy) {
        caveResumeCheckAt = now() + 15000;
        caveVisitBusy = true;
        cave_info().then(function (visit) {
            var open = visit && visit.resume;
            var ours = open && open.remaining_ms > 45000 && (!open.server || open.server === server.region + server.id);
            caveResumeUntil = ours ? now() + 25000 : 0;
        }).catch(function () { }).then(function () { caveVisitBusy = false; });
    }
    if (now() >= caveResumeUntil) return false;
    set_message("Back to the cave");
    if (!walkToDorr() || caveEnterBusy) return true;
    caveEnterBusy = true;
    caveQuiet(cave_enter()).then(function () { caveLog("Back in the cave.", "success"); }, function () { })
        .then(function () { trioTimeout(function () { caveEnterBusy = false; }, 5000); });
    return true;
}

var caveArrivingAt = 0;
/** The map changes a moment before the cave itself is known. Whoever goes on walking to Dorr then leaves through the entrance for good. */
function caveArriving() {
    if (!/^zone_/.test(character.map)) { caveArrivingAt = 0; return false; }
    if (!caveArrivingAt) { caveArrivingAt = now(); cancelSmartTravel(); }
    return now() - caveArrivingAt < 20000;
}

function trioCaveOutside() {
    if (caveArriving()) return true;
    var run = get(TRIO_CAVE_KEY);
    var fresh = !!(run && run.phase && run.until > now());
    if (caveWasInside) {
        caveWasInside = false;
        caveNav = {};
        cavePath = null;
        caveResumeCheckAt = 0;
        var over = caveRun && caveRun.lastState && caveRun.lastState.expires <= now() + 1000;
        if (caveRun && caveRun.leaveSince || over || !fresh) { finishCaveRun(); fresh = false; }
        nextMaintenanceAttemptAt = now() + 60000;
    }
    if (scriptPaused || character.rip) return false;
    if (fresh && run.phase === "gather") {
        if (trioLeads && !caveGatherAt) { endCaveRun(null, null, 60000); return false; }
        if (trioLeads && now() - caveGatherAt > CAVE_GATHER_MS - 5000) {
            endCaveRun("The Trio did not get together at Dorr in time" +
                (cavePartyComplete() ? "" : " (the party must be just the three of them)") + "; trying again in an hour.", "warning", CAVE_RETRY_MS);
            return false;
        }
        if (trioLeads && now() - run.at > 5000) publishCaveRun("gather", CAVE_GATHER_MS);
        maintainCaveParty();
        loot();
        usePotions();
        gatherForCave();
        return true;
    }
    if (fresh && run.phase === "inside") {
        if (resumeCave()) { usePotions(); return true; }
        return false;
    }
    if (trioLeads) considerCave();
    return false;
}

var cavePartyAt = 0;
function maintainCaveParty() {
    if (now() - cavePartyAt < 10000) return;
    cavePartyAt = now();
    maintainParty();
}

function caveMates() {
    return TEAM.filter(function (name) { return name !== character.name; }).map(trioVisiblePlayer).filter(function (mate) {
        return mate && !mate.rip && mate.map === character.map;
    });
}

function caveMonsters() {
    var choice = character.cave.choice;
    var all = [];
    for (var id in parent.entities) {
        var entity = parent.entities[id];
        if (!entity || entity.type !== "monster" || entity.dead || entity.visible === false || !entity.cave || entity.cave.citizen ||
            !CAVE_HOSTILE_SIDES[entity.cave.side] || entity.mtype === "cave_darkmage") continue;
        all.push(entity);
    }
    return all.filter(function (entity) {
        if (entity.cave.side === "duel_left" || entity.cave.side === "duel_right") return !all.some(function (other) {
            return other !== entity && other.cave.room === entity.cave.room && /^duel/.test(other.cave.side) &&
                (other.hp < entity.hp || (other.hp === entity.hp && other.id < entity.id));
        });
        if (entity.cave.side === "predator" && choice && choice.kind === "rogue" && choice.resolved && choice.result === "watch") {
            for (var id in parent.entities) {
                var other = parent.entities[id];
                if (other && !other.dead && other.mtype === "cave_rogue" && other.cave && other.cave.side === "victim" &&
                    other.cave.room === entity.cave.room) return false;
            }
        }
        return true;
    });
}

/** Monsters in the fight: after someone, or close enough to wake up anyway. */
function caveEngaged() {
    var anchor = trioLeads ? character : trioVisiblePlayer(CONFIG.leader) || character;
    return caveMonsters().filter(function (entity) {
        return (entity.target && distance(character, entity) < 600) || (distance(anchor, entity) < 240 && caveSameRoom(anchor, entity));
    });
}

var CAVE_NEAR_MS = 1500;
var caveNearby = { nav: null, place: "", turnedAt: 0, known: {}, before: {} };

/** Whether a short way leads from the anchor to a monster. An answer is good for 1.5 seconds on this floor and for this anchor; older ones are dropped by turning over two small tables. */
function caveSameRoom(anchor, entity) {
    var nav = caveNav[character.map] = caveNav[character.map] || {}, place = (character.in || "") + "|" + (anchor.name || anchor.id), time = now();
    if (caveNearby.nav !== nav || caveNearby.place !== place) caveNearby = { nav: nav, place: place, turnedAt: time, known: {}, before: {} };
    else if (time - caveNearby.turnedAt >= CAVE_NEAR_MS) {
        caveNearby.before = caveNearby.known;
        caveNearby.known = {};
        caveNearby.turnedAt = time;
    }
    var known = caveNearby.known[entity.id] || caveNearby.before[entity.id];
    if (known && time - known.at < CAVE_NEAR_MS) return known.near;
    var near = !!findCavePath(character.map, { x: anchor.x, y: anchor.y }, { x: entity.x, y: entity.y }, 380, true);
    caveNearby.known[entity.id] = { at: time, near: near };
    return near;
}

function pickCaveFocus(engaged) {
    var best = null, bestScore = Infinity;
    engaged.forEach(function (entity) {
        var score = distance(character, entity);
        if (entity.id === caveRun.focusId) score -= 80;
        if (entity.target && entity.target !== character.name && isTeammate(entity.target)) score -= 200;
        if (entity.max_hp > 30000) score += 60;
        if (score < bestScore) { bestScore = score; best = entity; }
    });
    return best;
}

function caveFocus(engaged) {
    if (trioLeads) {
        var focus = pickCaveFocus(engaged);
        var id = focus ? focus.id : null;
        if (id !== caveRun.focusId) {
            caveRun.focusId = id;
            if (focus) change_target(focus);
        }
        return focus;
    }
    var warrior = trioVisiblePlayer(CONFIG.leader);
    var his = warrior && engaged.filter(function (entity) { return entity.id === warrior.target; })[0];
    if (his && (is_in_range(his) || role === "priest")) return his;
    return engaged.filter(function (entity) { return is_in_range(entity); }).sort(function (a, b) { return a.hp - b.hp; })[0] || his || engaged[0] || null;
}

function caveAttack(target) {
    var cost = character.mp_cost || 0;
    return !!target && is_in_range(target) && can_attack(target) &&
        (typeof availableCombatMp !== "function" || availableCombatMp() >= cost) &&
        performCombatAction("attack", function () { return attack(target); }, cost, target);
}

function caveCast(name, target, reserveMp) {
    var checked = Array.isArray(target) ? target : target ? [target] : [];
    if (!skillReady(name, reserveMp) || !checked.every(function (entity) { return is_in_range(entity, name); })) return false;
    return castCombatSkill(name, target);
}

function caveWarriorFight(engaged, focus) {
    var onMates = engaged.filter(function (entity) {
        return entity.target && entity.target !== character.name && isTeammate(entity.target);
    });
    var near = engaged.filter(function (entity) { return distance(character, entity) < 150; });
    if (ratio(character.hp, character.max_hp) < 0.5 && character.targets > 0 && caveCast("hardshell")) return;
    if (!(character.s && character.s.warcry) && engaged.length && caveCast("warcry", null, 300)) return;
    if (onMates.length >= 2 && ratio(character.hp, character.max_hp) > 0.5 && caveCast("agitate", null, 100)) return;
    var stray = onMates.filter(function (entity) { return is_in_range(entity, "taunt"); })[0];
    if (stray && caveCast("taunt", stray)) return;
    if (near.length >= 3 && ratio(character.hp, character.max_hp) < 0.7 && caveCast("stomp")) return;
    if (near.length >= 2 && ratio(character.mp, character.max_mp) > 0.35 && caveCast("cleave")) return;
    if (focus && !(character.s && character.s.charge) && distance(character, focus) > character.range + 60 && caveCast("charge")) return;
    caveAttack(focus) || caveAttack(engaged.filter(function (entity) { return is_in_range(entity); })[0]);
}

function caveRangerFight(engaged, focus) {
    if (!focus) return;
    var mp = ratio(character.mp, character.max_mp);
    var seen = {};
    var inRange = [];
    var candidates = [focus].concat(engaged);
    for (var i = 0; i < candidates.length; i++) {
        var entity = candidates[i];
        if (!entity || seen[entity.id] || !is_in_range(entity, "3shot")) continue;
        seen[entity.id] = true;
        inRange.push(entity);
    }
    if (typeof trioBestRangerVolley === "function") {
        var volley = trioBestRangerVolley(focus, {
            candidates: inRange,
            mp3: 0.35,
            mp5: 0.45,
            min3: 2,
            min5: 4,
            checkSkill: function (name) { return skillReady(name); }
        });
        if (volley && caveCast(volley.skill, volley.pack)) return;
    } else {
        if (mp > 0.45 && inRange.length >= 5 && caveCast("5shot", inRange.slice(0, 5))) return;
        if (mp > 0.35 && inRange.length >= 2 && caveCast("3shot", inRange.slice(0, 3))) return;
    }
    if (focus.hp > character.attack * 6 && mp > 0.5 && !(focus.s && focus.s.marked) && caveCast("huntersmark", focus)) return;
    if (focus.hp > character.attack * 1.5 && mp > 0.5 && caveCast("supershot", focus)) return;
    caveAttack(focus);
}

function cavePriestFight(engaged, focus) {
    var hurt = caveMates().concat([character]).filter(function (mate) { return ratio(mate.hp, mate.max_hp) < 0.85; })
        .sort(function (a, b) { return ratio(a.hp, a.max_hp) - ratio(b.hp, b.max_hp); });
    if (hurt.length >= 2 && ratio(hurt[1].hp, hurt[1].max_hp) < 0.7 && caveCast("partyheal")) return;
    var patient = hurt.filter(function (mate) { return mate === character || is_in_range(mate, "heal"); })[0];
    var cost = character.mp_cost || 0;
    if (patient && can_heal(patient) && (typeof availableCombatMp !== "function" || availableCombatMp() >= cost)) {
        performCombatAction("heal", function () { return heal(patient); }, cost);
        return;
    }
    if (!focus) return;
    if (focus.hp > 8000 && !(focus.s && focus.s.cursed) && caveCast("curse", focus, 600)) return;
    if (engaged.length >= 3 && caveCast("darkblessing", null, 1200)) return;
    caveAttack(focus);
}

/** Mental Burst and the quick weapon skill have cooldowns of their own, so they come on top of the swing. */
function caveRogueSkills(focus) {
    var mp = ratio(character.mp, character.max_mp), cost = character.mp_cost || 0;
    var may = function (name) { return typeof skillBlockedByImmunity !== "function" || !skillBlockedByImmunity(focus, name); };
    if ((mp > 0.5 || focus.hp <= character.attack * 0.6) && may("mentalburst")) caveCast("mentalburst", focus, cost);
    if (mp > 0.5 && focus.hp > character.attack && !(may("quickstab") && caveCast("quickstab", focus, cost)) && may("quickpunch")) caveCast("quickpunch", focus, cost);
}

function caveFightTick() {
    if (!character.cave || character.cave.paused || character.rip || scriptPaused || !caveRun) return;
    var engaged = caveEngaged();
    var focus = caveFocus(engaged);
    if (role === "priest") cavePriestFight(engaged, focus);
    else if (role === "warrior") caveWarriorFight(engaged, focus);
    else if (role === "ranger") caveRangerFight(engaged, focus);
    else {
        if (role === "rogue" && focus) caveRogueSkills(focus);
        caveAttack(focus);
    }
}

(function caveFightLoop() {
    var wait = 500;
    try {
        var besieging = !character.cave && siegeHunt();
        if ((character.cave || trioInArena() || trioInGooBrawl() || besieging) && !scriptPaused && typeof drinkPotion === "function") drinkPotion();
        if (character.cave) { wait = 70; caveFightTick(); }
        else if (trioInArena()) { wait = 70; arenaFightTick(); }
        else if (trioInGooBrawl()) { wait = 70; brawlFightTick(); }
        else if (besieging) { wait = 70; siegeFightTick(besieging); }
    } catch (error) {
        wait = 1000;
        console.log("cave fight failed", error);
    }
    trioTimeout(caveFightLoop, wait);
})();

function caveCanStep(nav, map, x, y, toX, toY) {
    var key = x + "," + y + ">" + toX + "," + toY;
    if (nav[key] === undefined) nav[key] = can_move({ map: map, x: x, y: y, going_x: toX, going_y: toY, base: character.base });
    return nav[key];
}

/**
 * A* over a 16 px grid, tested with the game's own collision check. Returns the corner points, or null.
 * With a limit: null when the way is longer than that. With onlyReach it answers true in place of the corners, which then need not be worked out.
 */
function findCavePath(map, from, to, limit, onlyReach) {
    var nav = caveNav[map] = caveNav[map] || {};
    var base = character.base;
    function free(ax, ay, bx, by) { return can_move({ map: map, x: ax, y: ay, going_x: bx, going_y: by, base: base }); }
    if (free(from.x, from.y, to.x, to.y)) return [{ x: to.x, y: to.y }];

    var heap = [], nodes = {}, opened = 0;
    function guess(x, y) { return Math.hypot(x - to.x, y - to.y); }
    function push(node) {
        var i = heap.push(node) - 1;
        while (i > 0) {
            var up = (i - 1) >> 1;
            if (heap[up].f <= heap[i].f) break;
            var swap = heap[up]; heap[up] = heap[i]; heap[i] = swap; i = up;
        }
    }
    function pop() {
        var top = heap[0], last = heap.pop();
        if (heap.length) {
            heap[0] = last;
            for (var i = 0; ;) {
                var left = i * 2 + 1, small = i;
                if (left < heap.length && heap[left].f < heap[small].f) small = left;
                if (left + 1 < heap.length && heap[left + 1].f < heap[small].f) small = left + 1;
                if (small === i) break;
                var swap = heap[small]; heap[small] = heap[i]; heap[i] = swap; i = small;
            }
        }
        return top;
    }
    function open(x, y, g, prev) {
        var key = x + "," + y, known = nodes[key];
        if (known && known.g <= g || limit && g + guess(x, y) > limit) return;
        var node = nodes[key] = { x: x, y: y, g: g, f: g + guess(x, y), prev: prev };
        push(node);
    }
    var sx = Math.round(from.x / CAVE_CELL) * CAVE_CELL, sy = Math.round(from.y / CAVE_CELL) * CAVE_CELL;
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
        var cx = sx + i * CAVE_CELL, cy = sy + j * CAVE_CELL;
        if (free(from.x, from.y, cx, cy)) open(cx, cy, Math.hypot(cx - from.x, cy - from.y), null);
    }
    var end = null, nearest = null;
    while (heap.length && opened < 60000) {
        var node = pop();
        if (node.closed || nodes[node.x + "," + node.y] !== node) continue;
        node.closed = true;
        opened++;
        var left = guess(node.x, node.y);
        if (!nearest || left < nearest.left) nearest = { left: left, node: node };
        if (left < CAVE_CELL * 1.5 && free(node.x, node.y, to.x, to.y)) { end = node; break; }
        for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
            if (!dx && !dy) continue;
            var x = node.x + dx * CAVE_CELL, y = node.y + dy * CAVE_CELL, there = nodes[x + "," + y];
            if (there && there.closed) continue;
            if (caveCanStep(nav, map, node.x, node.y, x, y)) open(x, y, node.g + (dx && dy ? 22.6 : 16), node);
        }
    }
    var points = [];
    if (end) points.push({ x: to.x, y: to.y });
    else if (nearest && nearest.left < (limit ? 30 : 90)) end = nearest.node;
    else return null;
    if (onlyReach) return true;
    for (; end; end = end.prev) points.push({ x: end.x, y: end.y });
    points.reverse();

    var corners = [], at = { x: from.x, y: from.y }, index = 0;
    while (index < points.length) {
        var next = index;
        for (var ahead = Math.min(points.length - 1, index + 60); ahead > index; ahead--) {
            if (free(at.x, at.y, points[ahead].x, points[ahead].y)) { next = ahead; break; }
        }
        corners.push(points[next]);
        at = points[next];
        index = next + 1;
    }
    return corners;
}

function caveStop() {
    cavePath = null;
    if (character.moving) caveQuiet(stop("move"));
}

/** Go to a spot on this map; true once within `slack` of it. */
function caveWalk(spot, slack) {
    var x = character.real_x, y = character.real_y;
    if (Math.hypot(spot.x - x, spot.y - y) <= slack) { caveStop(); return true; }
    if (!can_walk(character)) return false;
    var path = cavePath;
    if (path && path.map === character.map) {
        if (Math.hypot(path.x - x, path.y - y) > 3) { path.x = x; path.y = y; path.movedAt = now(); }
        if (now() - path.movedAt > 1500) { path = null; caveNav[character.map] = {}; }
    } else path = null;
    if (!path || Math.hypot(path.to.x - spot.x, path.to.y - spot.y) > 30) {
        var points = findCavePath(character.map, { x: x, y: y }, spot);
        if (!points) {
            if (caveRun && (!caveRun.lostAt || now() - caveRun.lostAt > 10000)) {
                caveRun.lostAt = now();
                caveLog("Found no way to (" + Math.round(spot.x) + ", " + Math.round(spot.y) + ").", "warning");
            }
            cavePath = null;
            return false;
        }
        path = cavePath = { map: character.map, to: { x: spot.x, y: spot.y }, points: points, x: x, y: y, movedAt: now() };
    }
    while (path.points.length > 1 && can_move_to(path.points[1].x, path.points[1].y)) path.points.shift();
    var next = path.points[0];
    if (Math.hypot(next.x - x, next.y - y) < 1) { cavePath = null; return false; }
    if (!character.moving || Math.hypot(character.going_x - next.x, character.going_y - next.y) > 4) caveQuiet(move(next.x, next.y));
    return false;
}

/** What a reply is worth, in Cave Amber. Null: never. */
function caveOptionValue(option, kind) {
    var worth = { cave_parcel: 1.5, cave_rescue: 2.5, cave_boss: 3 };
    if (option.effect === "wolves" || option.hazard === "wolves") return null;
    var value = -(option.amber || 0) - (option.cost || 0) / 15000;
    if (option.effect === "venture") {
        var total = 0, sum = 0;
        option.outcomes.forEach(function (outcome) {
            var gain = (worth[outcome.reward] || 0) + (outcome.amber || 0) + (outcome.gold || 0) / 15000 +
                (outcome.flags ? 0.3 : 0) + (outcome.join || outcome.ally ? 0.8 : 0) + (outcome.shadow ? 1.6 : 0);
            if (outcome.fight) gain += worth.cave_parcel + outcome.fight[1] * 0.08;
            total += outcome.weight;
            sum += outcome.weight * gain;
        });
        return value + sum / total;
    }
    if (/^hunt/.test(option.effect) && kind !== "hunt") return value + ({ hunt_quick: 2.1, hunt_helper: 2, hunt_late: 1.5, hunt: 1.4 }[option.effect] || 0);
    var effects = {
        save: 2.6, lure: 2.7, hire: 3, cover: 1.8, watch: 0.4, both: 0.3,
        left: 2.7, right: 2.7, testimony: 2.8, neither: 2.4, peace: 1,
        hunt_double: 5.2, hunt_helper: 4.4, hunt: 4, hunt_quick: 2.1, hunt_late: 2.1,
        plant: 3, practice: 1.6, careful: 1.3, use_tool: 1.6, exchange: 1.5, escort: 2.2, guide: 0.9,
        gift: 2, small_gift: 1, moths: 2, dice_room: 1.8, favor: 1.2, dice: 0.02, dice6: 0, die: 0.3, free_die: 0.2,
        bad_fight: 0.3, bad_double: 0.4, fight: 1.6, risk: 1.6, tool: 0.3, lamp: 0.4, decoy: 0.2, reveal: 0.7, appraise: 0.1,
        time: -(option.seconds || 45) / 30
    };
    return value + (effects[option.effect] || 0);
}

function caveChoiceDefinition(choice) {
    var encounters = G.events.dreams && G.events.dreams.encounters || [];
    return encounters.filter(function (encounter) {
        return encounter.kind === choice.kind && encounter.name === choice.title && choice.options.every(function (option) {
            return encounter.options.some(function (known) { return known.id === option.id; });
        });
    })[0];
}

function pickCaveOption(choice) {
    var open = choice.options.filter(function (option) { return !option.unavailable; });
    var landing = open.filter(function (option) { return option.id === "landing"; })[0];
    if (landing) return landing;
    var definition = caveChoiceDefinition(choice);
    if (choice.kind === "rogue") {
        var armed = (choice.scene || []).some(function (actor) {
            return Object.keys(actor.slots || {}).some(function (slot) { return actor.slots[slot] && actor.slots[slot].name === "cave_backstabber"; });
        });
        var watch = open.filter(function (option) { return option.id === "watch"; })[0];
        if (armed && watch) return watch;
    }
    var best = null, bestValue = -Infinity;
    open.forEach(function (option) {
        var known = definition && definition.options.filter(function (entry) { return entry.id === option.id; })[0];
        var value = known ? caveOptionValue(known, definition.kind) : -(option.amber || 0) - (option.cost || 0) / 15000;
        if (value !== null && value > bestValue) { bestValue = value; best = option; }
    });
    return best || open[open.length - 1] || null;
}

function voteInCave(choice) {
    if (!choice || choice.resolved || choice.id === caveRun.votedId || now() - caveRun.votedAt < 2000) return;
    var option = pickCaveOption(choice);
    if (!option) return;
    caveRun.votedAt = now();
    cave_reply(choice.id, option.id).then(function () {
        caveRun.votedId = choice.id;
    }).catch(function (error) {
        if (["vote_closed", "already_voted", "stale_choice"].indexOf(caveWhy(error)) !== -1) caveRun.votedId = choice.id;
        else caveLog("Vote refused: " + caveWhy(error) + ".", "warning");
    });
}

function lootCaveChests(tried) {
    for (var id in parent.chests) {
        var chest = parent.chests[id];
        if (chest.map && chest.map !== character.map || distance(character, chest) > 380 || now() - (tried[id] || 0) < 1500) continue;
        tried[id] = now();
        caveQuiet(parent.open_chest(id));
        return;
    }
}

function nearestCaveChest() {
    return Object.keys(parent.chests).map(function (id) { return parent.chests[id]; }).filter(function (chest) {
        return !chest.map || chest.map === character.map;
    }).sort(function (a, b) { return distance(character, a) - distance(character, b); })[0];
}

var CAVE_SHOP_SKIP = { broom: true, tshirt0: true, tshirt1: true, tshirt2: true };
function buyInCaveShop(objective) {
    var cave = character.cave;
    var shop = cave.choice && cave.choice.shop;
    var seen = caveRun.shops[objective.id] = caveRun.shops[objective.id] || { since: now(), tries: 0 };
    if (seen.price && cave.gold >= seen.price) Object.assign(seen, { price: 0, since: now() });
    if (seen.done) return true;
    if (now() - seen.since > 20000) return seen.done = true;
    if (!shop || shop.room !== objective.id) {
        if (now() - caveRun.talkAt > 2000) {
            caveRun.talkAt = now();
            caveQuiet(cave_talk(objective.id));
        }
        return false;
    }
    if (shop.sold || CAVE_SHOP_SKIP[shop.name] || seen.tries >= 3) return seen.done = true;
    if (cave.gold < shop.price) { seen.price = shop.price; return true; }
    if (now() - caveRun.buyAt > 3000) {
        caveRun.buyAt = now();
        seen.tries++;
        cave_buy(objective.id).then(function (bought) {
            seen.done = true;
            caveLog("Bought " + (G.items[bought.item] && G.items[bought.item].name || bought.item) + " for cave gold.", "success");
        }).catch(function () { });
    }
    return false;
}

function caveTimeLeft() {
    return Math.max(0, character.cave.expires - now() - (character.cave.server_time ? character.cave.server_time - caveRun.stateAt : 0));
}

function caveEscort(objective) {
    for (var id in parent.entities) {
        var entity = parent.entities[id];
        if (entity && !entity.dead && entity.type === "monster" && entity.cave && entity.cave.side === "ally" && entity.cave.room === objective.id) return entity;
    }
    return null;
}

/** Where the escort was last seen, until the Warrior has looked there: a fight can draw them apart far from the room. */
function caveLostEscort(objective) {
    var trail = caveRun.escort;
    if (!trail || trail.id !== objective.id || trail.looked) return null;
    if (Math.hypot(character.x - trail.x, character.y - trail.y) < 80) { trail.looked = true; return null; }
    return Object.assign({}, objective, { x: trail.x, y: trail.y });
}

function caveNearest(list) {
    return list.sort(function (a, b) { return distance(character, a) - distance(character, b); })[0];
}

function caveWayLength(spot) {
    var at = { x: character.real_x, y: character.real_y }, points = findCavePath(character.map, at, spot), length = 0;
    if (!points) return Infinity;
    points.forEach(function (point) { length += Math.hypot(point.x - at.x, point.y - at.y); at = point; });
    return length;
}

/**
 * The next room, by the way there and not in a straight line, and then kept until it is done or skipped. Choosing again on
 * every step sent the Warrior back and forth between two camps: the way round a wall to one brought the other closer.
 */
function caveChooseRoom(rooms) {
    var kept = rooms.filter(function (room) { return room.id === caveRun.goalId; })[0];
    if (kept) return kept;
    var best = null, bestLength = Infinity;
    rooms.forEach(function (room) {
        var length = caveWayLength(room);
        if (!best || length < bestLength) { best = room; bestLength = length; }
    });
    caveRun.goalId = best ? best.id : null;
    caveRun.goalSince = now();
    return best;
}

/** Time the open jobs and the way to the stairs will take, going from one to the nearest next. */
function caveTimeNeeded(jobs, last) {
    var left = jobs.slice(), at = { x: character.x, y: character.y }, way = 0;
    while (left.length) {
        left.sort(function (a, b) { return Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y); });
        way += Math.hypot(left[0].x - at.x, left[0].y - at.y);
        at = left.shift();
    }
    if (last) way += Math.hypot(last.x - at.x, last.y - at.y);
    return jobs.length * 40000 + way * 1.5 / Math.max(30, character.speed) * 1000;
}

/**
 * Every room that opens the stairs was given up for now. First the Amber camps that are left, then a walk to the stairs, on
 * which somebody lost on the way may turn up, and only then the given up rooms again.
 */
function caveNothingLeft(extras, stairs) {
    var camp = caveChooseRoom(extras);
    if (camp) return { type: "room", spot: camp, id: camp.id };
    if (!caveRun.searched && distance(character, stairs) > 120) return { type: "search", spot: stairs };
    caveRun.searched = !caveRun.searched;
    caveRun.skipped = {};
    caveRun.cleanSince = now();
    return null;
}

/** The dealer of a floor, and the two encounters that turn into one when they are over. */
function caveIsShop(objective) {
    if (/:shop$/.test(objective.id)) return true;
    var dreams = objective.done && G.events && G.events.dreams;
    return !!dreams && (dreams.encounters || []).some(function (encounter) { return encounter.kind === "merchant" && encounter.name === objective.name; });
}

/** A shop is worth the way while nothing is known against it. One that was too dear is visited again when the gold is there and the floor still gets done in time. */
function caveShopWanted(objective, timeLeft, needed) {
    var seen = caveRun.shops[objective.id], cave = character.cave;
    if (seen && seen.done) return false;
    if (!seen || !seen.price) return distance(character, objective) < 900;
    if (cave.gold < seen.price) return false;
    return timeLeft - needed - 2 * caveWayLength(objective) / Math.max(30, character.speed) * 1000 > CAVE_FLOOR_ENDS_AT_MS[cave.floor] + 30000;
}

function nextCaveGoal() {
    var cave = character.cave, timeLeft = caveTimeLeft();
    var todo = (cave.objectives || []).filter(function (objective) {
        return objective.floor === cave.floor && !objective.done && !(caveRun.skipped[objective.id] > now());
    });
    var shops = (cave.objectives || []).filter(function (objective) {
        return objective.floor === cave.floor && caveIsShop(objective);
    });
    var doors = cave.doors || [];
    var down = doors.filter(function (door) { return door.down; })[0];
    todo = todo.map(function (objective) {
        var escort = objective.required && caveRun.arrivedAt[objective.id] && caveEscort(objective);
        var stairs = escort && (down || doors[0]);
        return stairs ? { id: objective.id, required: true, escort: escort, x: stairs.x, y: stairs.y } : caveLostEscort(objective) || objective;
    }).filter(function (objective) { return !/:shop$/.test(objective.id) && objective.kind !== "citizen"; });
    var required = todo.filter(function (objective) { return objective.required; });
    var extras = todo.filter(function (objective) { return !objective.required; });
    if (cave.gold >= 2000 && timeLeft > 30000) {
        var needed = shops.length && caveTimeNeeded(required, down);
        var shop = shops.filter(function (objective) { return caveShopWanted(objective, timeLeft, needed); })[0];
        if (shop) return { type: "shop", spot: shop, id: shop.id };
    }
    var onExtra = extras.some(function (objective) { return objective.id === caveRun.goalId; });
    var timeForExtras = timeLeft - caveTimeNeeded(required, down) + (onExtra ? 30000 : 0) >
        CAVE_FLOOR_ENDS_AT_MS[cave.floor] + (cave.floor === 2 ? 40000 : 0);
    if (cave.limits && cave.limits.amber_spawned >= cave.limits.amber && cave.floor < 2) timeForExtras = false;
    var goal = caveChooseRoom(cave.floor === 2 && required.length || !timeForExtras ? required : required.concat(extras));
    if (goal && goal.escort) return { type: "escort", spot: goal, escort: goal.escort };
    if (goal) return { type: "room", spot: goal, id: goal.id };
    if (down && down.locked) return caveNothingLeft(extras, down);
    var chest = nearestCaveChest();
    if (down) return chest && timeLeft > CAVE_FLOOR_ENDS_AT_MS[cave.floor] - 150000 ? { type: "chest", spot: chest } : { type: "door", spot: down };
    if (chest && timeLeft > 15000 && !(caveRun.leaveSince && now() - caveRun.leaveSince > 20000)) return { type: "chest", spot: chest };
    return { type: "leave" };
}

function takeCaveDoor(door) {
    if (!caveWalk(door, 8) || now() - caveRun.doorAt < 3000) return;
    var exits = G.maps[character.map] && G.maps[character.map].doors || [];
    caveRun.doorAt = now();
    caveQuiet(transport(door.to, exits[door.id] && exits[door.id][5] || 0));
}

function leaveCave() {
    if (!caveRun.leaveSince) caveRun.leaveSince = now();
    set_message("Leaving the cave");
    if (trioLeads) publishCaveRun("leave", 30000);
    if (now() - caveRun.leaveSince < (trioLeads ? 4000 : 1000) || now() - caveRun.exitAt < 5000) return;
    caveRun.exitAt = now();
    cave_exit().catch(function (error) { caveLog("Could not leave: " + caveWhy(error) + ".", "warning"); });
}

/**
 * Whoever is escorted follows the nearest player over any distance, but only one who is more than 65 px away; with somebody
 * closer he walks back to where he came from. So the Warrior goes ahead, waits when the gap grows, and never comes right up to
 * him. Without any headway for 90 seconds the room is left for later.
 */
function caveLeadEscort(goal) {
    var ally = goal.escort, trail = caveRun.escort;
    if (!trail || trail.id !== goal.spot.id) trail = caveRun.escort = { id: goal.spot.id, cells: {}, newAt: now(), x: ally.x, y: ally.y, movedAt: now() };
    var cell = Math.round(ally.x / 80) + "," + Math.round(ally.y / 80);
    if (!trail.cells[cell]) { trail.cells[cell] = true; trail.newAt = now(); }
    if (Math.hypot(ally.x - trail.x, ally.y - trail.y) > 15) { trail.x = ally.x; trail.y = ally.y; trail.movedAt = now(); }
    trail.looked = false;
    if (now() - trail.newAt > 90000) {
        caveRun.skipped[goal.spot.id] = now() + 180000;
        caveRun.escort = null;
        caveLog("The escort makes no headway; going on.", "warning");
        return;
    }
    var gap = distance(character, ally);
    if (gap > 100 && now() - trail.movedAt > 8000) { caveWalk(ally, 90); return; }
    if (gap > 250) { caveStop(); return; }
    caveWalk(goal.spot, 5);
}

function caveLead(engaged) {
    var focus = engaged.length ? caveFocus(engaged) : null;
    if (focus) {
        caveRun.waitSince = 0;
        caveRun.goalSince = now();
        caveSay(G.monsters[focus.mtype] && G.monsters[focus.mtype].name || "fight");
        caveWalk(focus, Math.max(12, character.range * 0.7));
        return;
    }
    if (caveTimeLeft() < 20000) { leaveCave(); return; }
    var goal = nextCaveGoal();
    if (!goal) return;
    if (goal.type === "leave") { leaveCave(); return; }

    var mates = caveMates();
    var behind = (character.cave.roster || []).filter(function (member) { return !member.left && !member.disconnected; }).length - 1 - mates.length;
    var apart = behind > 0 || mates.some(function (mate) { return distance(character, mate) > 260; });
    var tired = goal.type === "room" && distance(character, goal.spot) > 230 && mates.concat([character]).some(function (mate) {
        return ratio(mate.hp, mate.max_hp) < 0.7 || (mate.name === CONFIG.healer && mate.max_mp && ratio(mate.mp, mate.max_mp) < 0.4);
    });
    if (apart || tired) {
        if (!caveRun.waitSince) caveRun.waitSince = now();
        if (now() - caveRun.waitSince < (behind > 0 ? 40000 : 12000)) {
            caveSay(apart ? "waiting for the others" : "catching breath");
            caveStop();
            return;
        }
    } else caveRun.waitSince = 0;

    if (goal.type === "door") { caveSay("next floor"); if (!apart || behind > 0) takeCaveDoor(goal.spot); return; }
    if (goal.type === "escort") {
        caveSay("escort");
        caveLeadEscort(goal);
        return;
    }
    if (goal.type === "shop") {
        caveSay("shop");
        if (caveWalk(goal.spot, 90) && buyInCaveShop(goal.spot)) caveRun.shops[goal.id].done = !caveRun.shops[goal.id].price;
        return;
    }
    if (goal.type === "search") { caveSay("looking around"); caveWalk(goal.spot, 100); return; }
    if (goal.type === "chest") { caveSay("chests"); caveWalk(goal.spot, 150); return; }

    caveSay(goal.spot.name || goal.id);
    var walking = cavePath && now() - cavePath.movedAt < 1500 && now() - caveRun.goalSince < 300000;
    if (!caveRun.arrivedAt[goal.id] && !walking && now() - caveRun.goalSince > 90000) {
        caveRun.skipped[goal.id] = now() + 90000;
        caveLog("Could not reach " + (goal.spot.name || goal.id) + "; going on.", "warning");
        return;
    }
    if (!caveWalk(goal.spot, 60)) {
        if (distance(character, goal.spot) > 130) { caveRun.cleanSince = now(); return; }
    }
    caveRun.arrivedAt[goal.id] = caveRun.arrivedAt[goal.id] || now();
    if (now() - caveRun.cleanSince > 45000) {
        caveRun.skipped[goal.id] = now() + 90000;
        caveLog("Nothing happens at " + (goal.spot.name || goal.id) + "; going on.", "warning");
    }
}

function caveFollow(engaged) {
    var run = get(TRIO_CAVE_KEY);
    if (run && run.phase === "leave" && run.until > now()) { leaveCave(); return; }
    var warrior = trioVisiblePlayer(CONFIG.leader);
    var focus = engaged.length ? caveFocus(engaged) : null;
    if (warrior && warrior.map === character.map) {
        if (focus && !warrior.rip) {
            caveSay("fighting");
            var away = distance(character, warrior);
            if (role === "priest" && away > 130) caveWalk(warrior, 90);
            else if (!is_in_range(focus)) caveWalk(focus, character.range * 0.8);
            else caveStop();
            return;
        }
        caveSay("following");
        var escorting = (character.cave.objectives || []).some(function (objective) {
            return objective.required && !objective.done && objective.floor === character.cave.floor && caveEscort(objective);
        });
        if (distance(character, warrior) > (escorting ? 25 : 70)) caveWalk(warrior, escorting ? 15 : 45);
        return;
    }
    var state = freshWarriorState();
    if (!state || !state.map || (run && run.phase !== "inside")) { if (caveTimeLeft() < 20000) leaveCave(); return; }
    if (state.map === character.map) { caveWalk(state, 60); return; }
    var door = (character.cave.doors || []).filter(function (entry) { return entry.to === state.map && !entry.locked; })[0];
    if (door) { caveSay("next floor"); takeCaveDoor(door); }
}

function noteCaveState(cave) {
    if (cave === caveRun.lastState) return;
    caveRun.lastState = cave;
    caveRun.stateAt = now();
    caveRun.amber += Math.max(0, (cave.amber || 0) - caveRun.purse);
    caveRun.purse = cave.amber || 0;
    var choice = cave.choice;
    if (trioLeads && choice && choice.resolved && choice.id !== caveRun.loggedId) {
        caveRun.loggedId = choice.id;
        caveLog(choice.title + ": " + (choice.result_label || choice.result));
    }
    (cave.rewards || []).forEach(function (receipt) {
        if (receipt && receipt.item && receipt.id) caveRun.items[receipt.id] = { name: receipt.item.name, q: receipt.item.q || 1, to: receipt.recipient };
    });
}

function finishCaveRun() {
    var last = caveRun && caveRun.lastState;
    if (trioLeads) {
        if (last) {
            var items = {};
            Object.keys(caveRun.items).forEach(function (id) { var got = caveRun.items[id]; items[got.name] = (items[got.name] || 0) + got.q; });
            var entry = { at: now(), minutes: Math.round((now() - caveRun.startedAt) / 6000) / 10, floor: last.floor + 1,
                amber: caveRun.amber, deaths: caveRun.deaths, items: items };
            var history = get(CAVE_HISTORY_KEY);
            set(CAVE_HISTORY_KEY, [entry].concat(Array.isArray(history) ? history : []).slice(0, 30));
            var found = Object.keys(items).map(function (name) {
                return items[name] + "x " + (G.items[name] && G.items[name].name || name);
            }).join(", ");
            caveLog("Cave run over: floor " + entry.floor + ", " + entry.amber + " Amber" + (found ? ", " + found : "") + ", " +
                entry.deaths + " Warrior deaths, " + entry.minutes + " minutes.", "success");
        }
        endCaveRun(null, null, CAVE_VISIT_CHECK_MS);
    }
    caveRun = null;
}

function trioCaveInside() {
    var cave = character.cave;
    if (!caveRun || caveRun.id !== cave.run) {
        caveRun = freshCaveRun(cave.run);
        caveNav = {};
        cavePath = null;
        cancelSmartTravel();
    }
    caveWasInside = true;
    noteCaveState(cave);
    if (trioLeads && !caveRun.leaveSince && now() - caveRun.publishedAt > 3000) {
        caveRun.publishedAt = now();
        publishCaveRun("inside", caveTimeLeft() + 60000);
    }
    if (typeof applyMerchantDashboardControl === "function") applyMerchantDashboardControl();
    voteInCave(cave.choice);
    if (scriptPaused) { set_message("Paused"); return; }
    if (character.rip && !caveRun.wasRip) { caveRun.deaths++; cavePath = null; }
    caveRun.wasRip = !!character.rip;
    if (character.rip) {
        caveSay("fallen");
        if (!cave.paused && now() - lastRespawnAt > 8000) { lastRespawnAt = now(); caveQuiet(respawn()); }
        return;
    }
    if (cave.paused) { cavePath = null; caveRun.cleanSince = now(); caveSay("deciding"); return; }
    lootCaveChests(caveRun.chests);
    usePotions();
    var engaged = caveEngaged();
    if (engaged.length || !caveRun.cleanSince) caveRun.cleanSince = now();
    if (trioLeads) caveLead(engaged);
    else caveFollow(engaged);
}

var ARENA_ROLE_WORTH = { priest: 30, mage: 22, ranger: 20, rogue: 16, paladin: 12, warrior: 10, merchant: 5 };
var ARENA_LOOP = [{ x: -250, y: -150 }, { x: 250, y: -150 }, { x: 480, y: 0 }, { x: 250, y: 150 }, { x: -250, y: 150 }, { x: -480, y: 0 }];
var arena = null;
var arenaJoinAt = 0;
var arenaRefusedId = null;

/** Everybody in sight on this side or the other. Our own characters may be on either; they never fight each other. */
function arenaPlayers(ours) {
    return Object.keys(parent.entities).map(function (id) { return parent.entities[id]; }).filter(function (player) {
        return player && player.type === "character" && !player.npc && player.team && !player.rip && player.hp > 0 &&
            (player.team === character.team) === ours && (ours || !isTeammate(player.name) && player.name !== CONFIG.merchant);
    });
}

function arenaFoes() {
    return arenaPlayers(false).filter(function (foe) { return !(foe.s && (foe.s.invincible || foe.s.stoned)); });
}

/** Damage per second one player does to another, by what the game shows of them. */
function arenaDps(attacker, target) {
    var magical = (G.classes[attacker.ctype] || {}).damage_type === "magical";
    return (attacker.attack || 0) * (attacker.frequency || 1) *
        damage_multiplier((magical ? target.resistance : target.armor) || 0);
}

/** The foe to hit: soon dead, important, already fought by others or hurting one of us; the one in hand is kept unless another is clearly better. */
function pickArenaFoe(foes, allies) {
    var best = null, bestScore = -Infinity;
    foes.forEach(function (foe) {
        var side = allies.concat([character]);
        var seconds = foe.hp / Math.max(1, side.reduce(function (sum, ally) { return sum + arenaDps(ally, foe); }, 0));
        var helpers = allies.filter(function (ally) { return ally.target === foe.id; }).length;
        var victim = side.filter(function (ally) { return ally.name === foe.target; })[0];
        var score = (ARENA_ROLE_WORTH[foe.ctype] || 10) + 40 * (1 - ratio(foe.hp, foe.max_hp)) + 30 / (1 + seconds) + 20 * Math.min(helpers, 3) +
            (victim ? 20 + (victim.ctype === "priest" ? 15 : 0) + (ratio(victim.hp, victim.max_hp) < 0.5 ? 15 : 0) : 0) +
            (arena.foeId === foe.id ? 15 : 0) - distance(character, foe) / 20 - (can_move_to(foe.x, foe.y) ? 0 : 25);
        if (score > bestScore) { bestScore = score; best = foe; }
    });
    return best;
}

function arenaHeal(allies) {
    var hurt = allies.concat([character]).filter(function (ally) { return ratio(ally.hp, ally.max_hp) < 0.85; })
        .sort(function (a, b) { return ratio(a.hp, a.max_hp) - ratio(b.hp, b.max_hp); });
    if (hurt.filter(function (ally) { return isTeammate(ally.name) && ratio(ally.hp, ally.max_hp) < 0.65; }).length >= 2 && caveCast("partyheal")) return true;
    var patient = hurt.filter(function (ally) { return ally === character || is_in_range(ally, "heal"); })[0];
    var cost = character.mp_cost || 0;
    return !!patient && can_heal(patient) && (typeof availableCombatMp !== "function" || availableCombatMp() >= cost) &&
        performCombatAction("heal", function () { return heal(patient); }, cost);
}

function arenaFightTick() {
    if (!arena || character.rip || scriptPaused) return;
    var allies = arenaPlayers(true), foes = arenaFoes();
    if (role === "priest" && arenaHeal(allies)) return;
    var foe = foes.filter(function (entry) { return entry.id === arena.foeId; })[0];
    if (!foe) return;
    var life = ratio(character.hp, character.max_hp);
    if (life < 0.5 && caveCast("hardshell")) return;
    if (is_in_range(foe) || distance(character, foe) < 200) {
        if (role === "warrior" && !(character.s && character.s.warcry) && caveCast("warcry", null, 300)) return;
        if (distance(character, foe) > character.range + 40 && caveCast("charge")) return;
        if (!(foe.s && foe.s.cursed) && caveCast("curse", foe, 600)) return;
        if (!(foe.s && foe.s.marked) && foe.hp > character.attack * 3 && caveCast("huntersmark", foe)) return;
        if (caveCast("supershot", foe) || caveCast("mentalburst", foe) || caveCast("quickstab", foe) || caveCast("smash", foe)) return;
    }
    if (arenaVolley(foes, foe)) return;
    if (!is_in_range(foe)) foe = foes.filter(function (entry) { return is_in_range(entry); }).sort(function (a, b) { return a.hp - b.hp; })[0];
    caveAttack(foe);
}

/** The Ranger's volley, when several are in reach and none of them is close to dead. */
function arenaVolley(foes, foe) {
    if (role !== "ranger" || ratio(character.mp, character.max_mp) < 0.4 || foe.hp < character.attack * 2) return false;
    var reach = [foe].concat(foes.filter(function (entry) { return entry !== foe; })).filter(function (entry) { return is_in_range(entry, "3shot"); });
    return reach.length >= 5 && caveCast("5shot", reach.slice(0, 5)) || reach.length >= 3 && caveCast("3shot", reach.slice(0, 3));
}

/** Nobody in sight: to an ally whose fight is out of sight, to where a foe was last seen, to the others, else round the middle room. */
function arenaRoam(allies) {
    var names = {};
    allies.concat([character]).forEach(function (ally) { names[ally.name] = true; });
    var busy = allies.filter(function (ally) {
        return ally.target && !names[ally.target] && !parent.entities[ally.target] && distance(character, ally) > 80;
    }).sort(function (a, b) { return distance(character, a) - distance(character, b); })[0];
    if (busy) { caveWalk(busy, 60); return; }
    if (arena.seen && now() - arena.seen.at < 20000) {
        if (!caveWalk(arena.seen, 50)) return;
        arena.seen = null;
    }
    var mate = !trioLeads && allies.filter(function (ally) { return isTeammate(ally.name); })[0];
    if (mate) { if (distance(character, mate) > 80) caveWalk(mate, 60); return; }
    if (caveWalk(ARENA_LOOP[arena.leg], 40)) arena.leg = (arena.leg + 1) % ARENA_LOOP.length;
}

/** Shooters keep their distance, fighters close in. Whoever stands alone against several or is badly hurt falls back to the others. */
function arenaMove(foes, allies) {
    var foe = foes.filter(function (entry) { return entry.id === arena.foeId; })[0];
    if (!foe) { arenaRoam(allies); return; }
    set_message("A/B Testing: " + foe.name);
    var near = foes.filter(function (entry) { return distance(character, entry) < 220; }).length;
    var friends = allies.filter(function (ally) { return distance(character, ally) < 260; });
    var shelter = allies.slice().sort(function (a, b) {
        return (a.ctype === "priest" ? 0 : 1) - (b.ctype === "priest" ? 0 : 1) || distance(character, a) - distance(character, b);
    })[0];
    if (shelter && distance(character, shelter) > 90 && (near > friends.length + 2 || ratio(character.hp, character.max_hp) < 0.3)) { caveWalk(shelter, 60); return; }
    var away = distance(character, foe), reach = character.range;
    if (reach > 60 && away < reach * 0.45 && !character.moving) {
        var angle = Math.atan2(character.y - foe.y, character.x - foe.x);
        for (var i = 0; i < 5; i++) {
            var turn = angle + [0, 0.7, -0.7, 1.4, -1.4][i], x = character.x + Math.cos(turn) * 60, y = character.y + Math.sin(turn) * 60;
            if (can_move_to(x, y)) { cavePath = null; caveQuiet(move(x, y)); return; }
        }
    }
    if (away > reach * 0.9) caveWalk(foe, reach * 0.8);
    else if (reach <= 60 || away > reach * 0.6) caveStop();
}

/**
 * The game sends everybody home at the end, unless its clean-up fails, and the arena has no way out. Logging in again puts a
 * character back where he joined from. It is tried every two minutes at most, also over a restart.
 */
function arenaLeaveAfterEnd() {
    if (!parent.S || parent.S.abtesting) { arena.overAt = 0; return false; }
    if (!arena.overAt) arena.overAt = now();
    var key = "droid_trio_arena_left_" + character.name;
    if (now() - arena.overAt < 10000 || now() - (Number(alStorageRead(key, 0)) || 0) < 120000 || typeof change_server !== "function") return false;
    alStorageWrite(key, now());
    trioActivity("targeting", "A/B Testing is over, but the game left us in the arena: logging in again to get out.", "warning");
    change_server(server.region, server.id);
    return true;
}

/** The whole time in the arena. A death there costs nothing, and whoever is in it at the end gets PvP Tokens. */
function trioArenaInside() {
    if (!arena) {
        arena = { startedAt: now(), leg: character.x < 0 ? 5 : 2, seen: null, foeId: null, deaths: 0, rip: false, respawnAt: 0 };
        caveNav = {};
        cavePath = null;
        cancelSmartTravel();
        caveQuiet(stop("move"));
        trioActivity("targeting", "In the A/B Testing arena, team " + character.team + ".", "success");
    }
    var score = parent.S && parent.S.abtesting;
    if (score && character.team) arena.score = { A: score.A || 0, B: score.B || 0, team: character.team };
    if (typeof applyMerchantDashboardControl === "function") applyMerchantDashboardControl();
    if (scriptPaused) { set_message("Paused"); return; }
    if (arenaLeaveAfterEnd()) return;
    if (character.rip) {
        if (!arena.rip) { arena.deaths++; cavePath = null; }
        arena.rip = true;
        set_message("A/B Testing: fallen");
        if (now() > arena.respawnAt) { arena.respawnAt = now() + 2000; caveQuiet(respawn()); }
        return;
    }
    arena.rip = false;
    usePotions();
    var allies = arenaPlayers(true), foes = arenaFoes(), foe = pickArenaFoe(foes, allies);
    if ((foe && foe.id) !== arena.foeId) {
        arena.foeId = foe ? foe.id : null;
        if (foe) change_target(foe);
    }
    if (foe) arena.seen = { x: foe.x, y: foe.y, at: now() };
    else set_message("A/B Testing: looking for somebody");
    if (!(character.cc > 125)) arenaMove(foes, allies);
}

/** Latecomers are refused two minutes after the start, so everybody goes at once, by himself: the game picks the teams by lot. */
function trioArenaJoin() {
    var event = parent.S && parent.S.abtesting;
    if (!event || !event.end || !CONFIG.joinLiveEvents || arenaRefusedId === (event.id || event.end) || now() < arenaJoinAt || trioGrinchSoon(25 * 60000)) return false;
    if (character.rip || scriptPaused || !setupComplete || character.s && character.s.hopsickness || trioCaveUnderway() || typeof join !== "function") return false;
    arenaJoinAt = now() + 4000;
    if (!(character.esize > 0)) trioActivity("targeting", "A/B Testing: the bag is full, so there is no room for the prize.", "warning");
    trioActivity("targeting", "Joining live event A/B Testing.", "info");
    cancelSmartTravel();
    Promise.resolve(join("abtesting")).catch(function (error) {
        var reason = caveWhy(error);
        if (/late/.test(reason)) arenaRefusedId = event.id || event.end;
        trioActivity("targeting", "A/B Testing: could not join (" + reason + ").", "warning");
    });
    return true;
}

function trioArenaTick() {
    if (trioInArena()) { trioArenaInside(); return true; }
    if (arena) {
        var score = arena.score;
        trioActivity("targeting", "A/B Testing is over" + (score ? ": A " + score.A + ", B " + score.B + ", we were " + score.team : "") + "; " +
            arena.deaths + " deaths, which cost nothing there.", "success");
        arena = null;
        caveNav = {};
        cavePath = null;
        change_target(null);
    }
    return trioArenaJoin();
}

var brawl = null;
var brawlJoinAt = 0;

function brawlGoos() {
    return Object.keys(parent.entities).map(function (id) { return parent.entities[id]; }).filter(function (entity) {
        return entity && entity.type === "monster" && !entity.dead && entity.hp > 0 && (entity.mtype === "bgoo" || entity.mtype === "rgoo");
    });
}

function brawlMates() {
    return Object.keys(parent.entities).map(function (id) { return parent.entities[id]; }).filter(function (player) {
        return player && player.type === "character" && !player.rip && isTeammate(player.name);
    });
}

function brawlFightTick() {
    if (!brawl || character.rip || scriptPaused) return;
    if (role === "priest" && arenaHeal(brawlMates())) return;
    var goos = brawlGoos(), goo = goos.filter(function (entry) { return entry.id === brawl.gooId; })[0];
    if (!goo) return;
    if (is_in_range(goo)) {
        if (role === "warrior" && !(character.s && character.s.warcry) && caveCast("warcry", null, 300)) return;
        if (goos.filter(function (entry) { return distance(character, entry) < 150; }).length >= 2 && ratio(character.mp, character.max_mp) > 0.35 && caveCast("cleave")) return;
        if (!(goo.s && goo.s.cursed) && caveCast("curse", goo, 600)) return;
        if (!(goo.s && goo.s.marked) && caveCast("huntersmark", goo)) return;
        if (caveCast("supershot", goo) || caveCast("mentalburst", goo) || caveCast("quickstab", goo) || caveCast("smash", goo)) return;
    }
    if (goo.mtype !== "rgoo" && arenaVolley(goos, goo)) return;
    if (!is_in_range(goo)) goo = goos.filter(function (entry) { return is_in_range(entry); })[0];
    caveAttack(goo);
}

/** The Rainbow Goo is worth 480 ordinary ones, so everybody turns to it at once; otherwise each takes the nearest. */
function trioBrawlInside() {
    if (!brawl) {
        brawl = { gooId: null, chests: {}, respawnAt: 0, rainbow: false, transportAt: 0 };
        caveNav = {};
        cavePath = null;
        cancelSmartTravel();
        trioActivity("targeting", "In the Goo Brawl.", "success");
    }
    if (typeof applyMerchantDashboardControl === "function") applyMerchantDashboardControl();
    if (scriptPaused) { set_message("Paused"); return; }
    if (character.rip) {
        set_message("Goo Brawl: fallen");
        if (now() > brawl.respawnAt) { brawl.respawnAt = now() + 2000; caveQuiet(respawn()); }
        return;
    }
    usePotions();
    lootCaveChests(brawl.chests);
    var goos = brawlGoos().sort(function (a, b) {
        return (a.mtype === "rgoo" ? 0 : 1) - (b.mtype === "rgoo" ? 0 : 1) || (a.id === brawl.gooId ? 0 : 1) - (b.id === brawl.gooId ? 0 : 1) || distance(character, a) - distance(character, b);
    }), goo = goos[0], over = !(parent.S && parent.S.goobrawl);
    if (goo && goo.mtype === "rgoo" && !brawl.rainbow) {
        brawl.rainbow = true;
        trioActivity("targeting", "A Rainbow Goo appeared.", "success");
    }
    if (over && !(goo && goo.mtype === "rgoo")) { leaveBrawl(); return; }
    set_message("Goo Brawl");
    if (!goo) { brawl.gooId = null; caveWalk({ x: 0, y: 0 }, 120); return; }
    if (goo.id !== brawl.gooId) { brawl.gooId = goo.id; change_target(goo); }
    caveWalk(goo, character.range * 0.8);
}

/** Nothing sends anybody home at the end, and the island has no door: the way out is the transporter on it. */
function leaveBrawl() {
    var alia = (G.maps.goobrawl.npcs || []).filter(function (npc) { return npc.id === "transporter"; })[0];
    set_message("Leaving the Goo Brawl");
    if (!alia || !caveWalk({ x: alia.position[0], y: alia.position[1] }, 110) || now() < brawl.transportAt) return;
    brawl.transportAt = now() + 3000;
    caveQuiet(transport("main", G.npcs.transporter.places.main));
}

function trioBrawlTick() {
    if (trioInGooBrawl()) { trioBrawlInside(); return true; }
    if (brawl) {
        trioActivity("targeting", "The Goo Brawl is over; back to the hunt.", "info");
        brawl = null;
        caveNav = {};
        cavePath = null;
        change_target(null);
    }
    var event = parent.S && parent.S.goobrawl;
    if (!event || !(new Date(event.end).getTime() - now() > 30000) || !CONFIG.joinLiveEvents || now() < brawlJoinAt || trioGrinchSoon(25 * 60000) || character.rip || scriptPaused ||
        !setupComplete || character.s && character.s.hopsickness || trioCaveUnderway() || typeof join !== "function") return false;
    brawlJoinAt = now() + 5000;
    trioActivity("targeting", "Joining live event Goo Brawl.", "info");
    cancelSmartTravel();
    Promise.resolve(join("goobrawl")).catch(function (error) {
        trioActivity("targeting", "Goo Brawl: could not join (" + caveWhy(error) + ").", "warning");
    });
    return true;
}

var SIEGE_GAP = 70;
var siegeSpots = {};
var siegePullAt = 0;
var siegeLast = null;

function siegeGap(box, x, y) {
    return Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));
}

/** The closest a way on this map comes to the pack's area. Within 64 px of a monster it can turn on somebody, in the area all of them do. */
function siegeWayGap(place, from, steps) {
    var closest = Infinity, at = from;
    (steps || []).forEach(function (step) {
        if (!step.transport && !step.town && step.map === place.map && at.map === step.map) {
            var parts = Math.max(1, Math.ceil(Math.hypot(step.x - at.x, step.y - at.y) / 8));
            for (var i = 0; i <= parts; i++) closest = Math.min(closest, siegeGap(place.box, at.x + (step.x - at.x) * i / parts, at.y + (step.y - at.y) * i / parts));
        }
        at = step;
    });
    return closest;
}

/** Where to stand just outside a pack's area with as much of it as possible in reach, on a way from every entrance of the map that keeps clear of it. */
function siegeSpot(place) {
    var key = place.map + place.box.join();
    if (siegeSpots[key] !== undefined) return siegeSpots[key];
    if (typeof __caracalALPathfind !== "function") return null;
    var box = place.box, best = null, doors = (G.maps[place.map].spawns || []).map(function (spawn) { return { map: place.map, x: spawn[0], y: spawn[1] }; });
    var plan = function (from, to) { return __caracalALPathfind(from, to, { speed: 60, useTown: false, exact: true }); };
    for (var x = box[0] - 120; x <= box[2] + 120; x += 24) for (var y = box[1] - 120; y <= box[3] + 120; y += 24) {
        var gap = siegeGap(box, x, y), reach = 0;
        if (gap < SIEGE_GAP + 2 || gap > 115) continue;
        for (var inX = box[0] + 10; inX < box[2]; inX += 20) for (var inY = box[1] + 10; inY < box[3]; inY += 20) if (Math.hypot(inX - x, inY - y) <= 190) reach++;
        if (best && reach <= best.reach) continue;
        var spot = { map: place.map, x: x, y: y }, safe = doors.every(function (door) {
            var way = plan(door, spot), last = way && way[way.length - 1];
            if (!last || Math.hypot(last.x - x, last.y - y) > 8) return false;
            return siegeWayGap(place, door, way) >= SIEGE_GAP - 8;
        });
        if (safe) best = { x: x, y: y, reach: reach };
    }
    return siegeSpots[key] = best;
}

/**
 * The hunt that is fought one by one from outside the pack's area now, as { type, map, x, y, box, leaving }, the same on every member.
 * When it is over it holds on, with `leaving`, until nothing of the pack is after them: otherwise the Warrior walks up to the next one.
 */
function siegeHunt() {
    if (!trioLeads) {
        var leader = freshWarriorState();
        return leader && !leader.bossInterruptActive && leader.monsterHunt && leader.monsterHunt.siege || null;
    }
    if (typeof monsterHuntState === "undefined") return null;
    var tracked = monsterHuntState.handled;
    if (bossInterruptState) return siegeLast = null;
    if (tracked && tracked.siege && tracked.modeOwned && monsterMode === tracked.type) return siegeLast = Object.assign({ type: tracked.type, leaving: false }, tracked.siege);
    if (!siegeLast) return null;
    if (!siegeLast.leaving) siegeLast = Object.assign({}, siegeLast, { leaving: now() });
    if (now() - siegeLast.leaving > 30000 || character.rip || monsterMode !== siegeLast.type && !siegeFoes(siegeLast).some(function (foe) { return foe.target === character.name; })) siegeLast = null;
    return siegeLast;
}

function siegeArrived(hunt) {
    return character.map === hunt.map && Math.hypot(character.x - hunt.x, character.y - hunt.y) <= 30;
}

function siegeFoes(hunt) {
    return Object.keys(parent.entities).map(function (id) { return parent.entities[id]; }).filter(function (entity) {
        return entity && entity.type === "monster" && entity.mtype === hunt.type && !entity.dead && entity.hp > 0;
    });
}

/** All there, healthy, with mana for the Priest and the lanterns ready: only then the next one is called. */
function siegeReady(hunt) {
    if (now() < siegePullAt || !skillReady("scare", 200)) return false;
    var states = freshTeamStates();
    return TEAM.every(function (name) {
        var mate = name === character.name ? character : trioVisiblePlayer(name), state = states.filter(function (entry) { return entry.name === name; })[0];
        return mate && !mate.rip && state && !state.scriptPaused && Math.hypot(mate.x - hunt.x, mate.y - hunt.y) <= 60 && ratio(mate.hp, mate.max_hp) >= 0.85 &&
            (name !== CONFIG.healer || ratio(state.mp, state.max_mp) >= 0.4);
    });
}

/** Movement of a siege: to the spot by a way that keeps clear of the pack, and then not one step. True while it has this character. */
function trioSiegeTick() {
    var hunt = character.cave ? null : siegeHunt();
    if (!hunt) return false;
    trioCombatPlan = null;
    if (character.rip) return true;
    if (trioLeads) setCoordinatedHuntDestination({ map: hunt.map, x: hunt.x, y: hunt.y });
    var here = { map: character.map, x: character.x, y: character.y };
    if (siegeArrived(hunt)) {
        if (smart.moving || travelPromise || is_moving(character)) holdTrioPosition();
        if (trioLeads) {
            var held = siegeFoes(hunt).filter(function (foe) { return foe.target && isTeammate(foe.target); })[0];
            leaderTargetId = held ? held.id : null;
            if (hunt.leaving) processPendingMonsterModeChange();
        }
        set_message("Calling them out one by one");
        return true;
    }
    if (smart.moving && smart.found && siegeGap(hunt.box, character.x, character.y) >= SIEGE_GAP - 8 && siegeWayGap(hunt, here, smart.plot) < SIEGE_GAP - 12) {
        holdTrioPosition();
        set_message("No safe way to the pack");
        return true;
    }
    set_message("Going to the edge of the pack");
    if (is_transporting(character) || trioTownCasting() || smart.moving || travelPromise) return true;
    if (character.map === hunt.map && siegeWayGap(hunt, here, [{ map: hunt.map, x: hunt.x, y: hunt.y }]) < SIEGE_GAP - 12 && can_move_to(hunt.x, hunt.y)) return true;
    startSmartTravel({ map: hunt.map, x: hunt.x, y: hunt.y });
    return true;
}

/** The Warrior taunts one that is in reach and it comes to him; all hit it there. Too many or too little life left: the lantern makes them let go. */
function siegeFightTick(hunt) {
    if (character.rip || scriptPaused) return;
    var foes = siegeFoes(hunt), life = ratio(character.hp, character.max_hp);
    var onMe = foes.filter(function (foe) { return foe.target === character.name; }).length;
    if ((onMe >= 3 || onMe === 2 && life < 0.6 || onMe && life < 0.45 || onMe && hunt.leaving) && caveCast("scare")) {
        siegePullAt = now() + 5000;
        return;
    }
    if (role === "priest" && arenaHeal(brawlMates())) return;
    if (!siegeArrived(hunt)) return;
    var ours = foes.filter(function (foe) { return foe.target && isTeammate(foe.target); }).sort(function (a, b) { return a.hp - b.hp; });
    if (role === "warrior") {
        var stray = ours.filter(function (foe) { return foe.target !== character.name && is_in_range(foe, "taunt"); })[0];
        if (stray && caveCast("taunt", stray)) return;
        if (!ours.length && !hunt.leaving && siegeReady(hunt)) {
            var next = foes.filter(function (foe) { return !foe.target && is_in_range(foe, "taunt"); }).sort(function (a, b) { return distance(character, a) - distance(character, b); })[0];
            if (next && caveCast("taunt", next)) siegePullAt = now() + 3000;
            return;
        }
    }
    var foe = ours.filter(function (entry) { return entry.target === CONFIG.leader; })[0];
    if (!foe) return;
    if (role === "warrior" && !(character.s && character.s.warcry) && caveCast("warcry", null, 300)) return;
    if (role === "priest" && !(foe.s && foe.s.cursed) && caveCast("curse", foe, 1200)) return;
    if (role === "ranger" && (!(foe.s && foe.s.marked) && foe.hp > character.attack * 4 && caveCast("huntersmark", foe) || caveCast("supershot", foe))) return;
    caveAttack(foe);
}

var KANE_BOSSES = { crabxx: true, franky: true, grinch: true };
var KANE_WAY_OUT = { main: null, level2w: { length: 1270, x: 1937, y: -12 } };
var KANE_REACH = 200;
var KANE_LONGEST_WAY_MS = 90000;
var KANE_STAY_MS = 60000;
var KANE_MOST_LOST = 0.15;
var kaneVisit = null;
var kaneFight = { id: null, at: 0 };
var kaneBossId = null;
var kaneAskedAt = 0;
var KANE_TRUST_MS = 6 * 60 * 60 * 1000;
var kaneMissedAt = 0;

/**
 * Where Kane is or was: in sight, seen by one of ours, or reported by other players to ALData. He strolls at 30 px a second and often stands on one spot for hours,
 * so an old sighting is worth the walk. It is struck out when somebody stands there and does not see him.
 */
function kaneSpot() {
    var kane = parent.entities.$Kane;
    if (kane) return { map: character.map, x: kane.x, y: kane.y, seen: true };
    var spot = get(KANE_SPOT_KEY);
    if (!spot || spot.gone || spot.realm !== server.region + server.id || now() - spot.at > KANE_TRUST_MS) return null;
    if (now() - spot.at < 10000 || spot.map !== character.map || distance(character, spot) > 250) { kaneMissedAt = 0; return spot; }
    if (!kaneMissedAt) kaneMissedAt = now();
    if (now() - kaneMissedAt < 1500) return spot;
    kaneMissedAt = 0;
    set(KANE_SPOT_KEY, { at: now(), realm: spot.realm, gone: true });
    return null;
}

function askForKane() {
    if (!trioLeads || now() - kaneAskedAt < 30000 || typeof fetch !== "function") return;
    kaneAskedAt = now();
    fetch("https://aldata.earthiverse.ca/npcs/Kane/").then(function (response) { return response.json(); }).then(function (list) {
        var seen = (Array.isArray(list) ? list : []).filter(function (entry) { return entry && entry.serverRegion === server.region && entry.serverIdentifier === server.id; })[0];
        var at = seen ? Date.parse(seen.lastSeen) : 0, known = get(KANE_SPOT_KEY);
        if (!(at > 0) || at > now() + 60000 || typeof seen.map !== "string" || !Number.isFinite(seen.x) || !Number.isFinite(seen.y) ||
            known && known.realm === server.region + server.id && known.at >= at) return;
        set(KANE_SPOT_KEY, { at: at, realm: server.region + server.id, map: seen.map, x: seen.x, y: seen.y });
    }).catch(function () {});
}

/** Milliseconds from here to Kane, or Infinity where the way is not known. */
function kaneWayMs(spot) {
    if (!(character.map in KANE_WAY_OUT) || spot.map !== "main") return Infinity;
    var way = KANE_WAY_OUT[character.map];
    var length = way ? way.length + Math.hypot(way.x - spot.x, way.y - spot.y) : distance(character, spot);
    return Math.max(0, length - KANE_REACH) * 1.3 / Math.max(20, character.speed) * 1000;
}

/**
 * Whoever has hit a shared boss gets his part of the loot with the luck he has at the moment it dies, wherever he is. Kane gives 200%
 * luck to everybody near him, so each goes there for the last seconds when enough others stay to finish the boss, and only while the hits he misses
 * on the way are at most KANE_MOST_LOST of his whole part.
 */
function trioKaneTick(leader) {
    var type = trioLeads ? bossInterruptState && bossInterruptState.event && bossInterruptState.type : leader && leader.bossInterruptActive;
    var status = type && KANE_BOSSES[type] && parent.S && parent.S[type];
    if (!status || !status.live || character.rip || scriptPaused || trioCaveUnderway()) {
        if (kaneVisit) { kaneVisit = null; cancelSmartTravel(); }
        return false;
    }
    trioWatchRaidHp(type);
    askForKane();
    var left = trioRaidMsToDeath(type), spot = kaneSpot(), mark = character.s && character.s.coop;
    if (mark && mark.id !== kaneFight.id) kaneFight = { id: mark.id, at: now() };
    if (!kaneVisit) {
        if (!mark || mark.id === kaneBossId || !(mark.p >= status.max_hp * 0.003) || !spot || !(left < KANE_LONGEST_WAY_MS + 10000)) return false;
        var way = kaneWayMs(spot), boss = parent.entities[mark.id];
        if (spot.seen && distance(character, spot) < 300) return false;
        if (way > KANE_LONGEST_WAY_MS || left > way + 10000 || left < way * 0.7 || left > (now() - kaneFight.at + left) * KANE_MOST_LOST || !boss || type !== "grinch" && isCurrentPartyMember(boss.target)) return false;
        var others = Object.keys(parent.entities).filter(function (id) {
            var player = parent.entities[id];
            return player.type === "character" && !player.npc && !player.rip && !isCurrentPartyMember(player.name) && distance(player, boss) < 500;
        });
        if (others.length < 3) return false;
        kaneBossId = mark.id;
        kaneVisit = { at: now(), arrivedAt: 0, walkAt: 0 };
        trioActivity("movement", (G.monsters[type].name || type) + " is nearly dead: going to Kane for his luck.", "info");
    }
    if (!spot || left > 120000 && left < Infinity || now() - kaneVisit.at > KANE_LONGEST_WAY_MS + KANE_STAY_MS || kaneVisit.arrivedAt && now() - kaneVisit.arrivedAt > KANE_STAY_MS) {
        kaneVisit = null;
        cancelSmartTravel();
        trioActivity("movement", "Back to " + (G.monsters[type].name || type) + ".", "info");
        return false;
    }
    set_message("At Kane for his luck");
    var near = character.map === spot.map && distance(character, spot) < KANE_REACH;
    if (near && spot.seen && !kaneVisit.arrivedAt) kaneVisit.arrivedAt = now();
    if (near) { if (smart.moving) cancelSmartTravel(); return true; }
    if (is_transporting(character) || smart.moving && now() - kaneVisit.walkAt < 20000 || now() - kaneVisit.walkAt < 1000) return true;
    kaneVisit.walkAt = now();
    if (smart.moving) cancelSmartTravel();
    if (character.map === spot.map && can_move_to(spot.x, spot.y)) caveQuiet(move(spot.x, spot.y));
    else caveQuiet(smart_move({ map: spot.map, x: spot.x, y: spot.y }));
    return true;
}

var GRINCH_LEAD_MS = 45000;
var grinchLead = null;
var grinchHoldAt = 0;

/**
 * The Grinch lets go of his target about every 20 seconds and picks another player anywhere in the world a second later. Agitate in that moment
 * makes the Warrior his target, so he stays. Not when it would also wake monsters around that hurt.
 */
function grinchHold(target) {
    var skill = G.skills.agitate;
    if (role !== "warrior" || !skill || target.mtype !== "grinch" || target.dead || target.target || now() - grinchHoldAt < 400 || character.level < skill.level ||
        is_on_cooldown("agitate") || character.mp < skill.mp || distance(character, target) > skill.range - 15) return false;
    var pain = trioVisibleEntities().reduce(function (sum, entity) {
        if (entity.type !== "monster" || entity === target || entity.dead || entity.target || distance(character, entity) > skill.range + 20) return sum;
        var stats = G.monsters[entity.mtype] || {};
        return sum + (entity.attack || stats.attack || 0) * (entity.frequency || stats.frequency || 1);
    }, 0);
    if (pain > character.max_hp * 0.05) return false;
    grinchHoldAt = now();
    caveQuiet(use_skill("agitate"));
    return true;
}

/** A Warrior whom the Grinch is after walks to Kane, whose luck counts for everybody's loot near him. The Grinch teleports to a target that gets away. */
function grinchLeadTick() {
    var grinch = role === "warrior" && !character.rip && !scriptPaused && !trioCaveUnderway() && trioHopperInSight(), spot = grinch && kaneSpot();
    var mine = grinch && grinch.target === character.name, away = spot && spot.map === character.map ? distance(character, spot) : Infinity;
    if (!grinchLead) {
        var way = away * 1.3 / Math.max(20, character.speed) * 1000;
        if (!mine || away < 260 || way > GRINCH_LEAD_MS || trioRaidMsToDeath("grinch") < way) return false;
        grinchLead = { at: now(), seenAt: now(), walkAt: 0 };
        trioActivity("movement", "The Grinch is after the Warrior: leading him to Kane for the luck.", "info");
    }
    if (mine) grinchLead.seenAt = now();
    if (away < 120 || away === Infinity || now() - grinchLead.seenAt > 4000 || now() - grinchLead.at > GRINCH_LEAD_MS * 1.5) {
        grinchLead = null;
        cancelSmartTravel();
        return false;
    }
    set_message("Leading the Grinch to Kane");
    if (is_transporting(character) || now() - grinchLead.walkAt < 1500 || smart.moving && now() - grinchLead.walkAt < 8000) return true;
    grinchLead.walkAt = now();
    if (smart.moving) cancelSmartTravel();
    if (can_move_to(spot.x, spot.y)) caveQuiet(move(spot.x, spot.y));
    else caveQuiet(smart_move({ map: spot.map, x: spot.x, y: spot.y }));
    return true;
}

/** Called first in mainLoop. True: the cave has this character, skip everything else. */
function trioCaveTick() {
    if (character.cave) { trioCaveInside(); return true; }
    if (character.cave_entering) return true;
    if (trioArenaTick()) return true;
    if (trioBrawlTick()) return true;
    return trioCaveOutside();
}
