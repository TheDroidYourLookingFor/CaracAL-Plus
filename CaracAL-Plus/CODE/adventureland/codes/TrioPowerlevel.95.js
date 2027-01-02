var TRIO_POWERLEVEL_CACHE_MS = 1500;
var trioPowerlevelCached = null;
var trioPowerlevelCachedAt = 0;
var trioPowerlevelSafeTown = { map: "main", x: 0, y: -80 };
var TRIO_POWERLEVEL_SKIP_MAPS = {
    arena: true, jail: true, crypt: true, tomb: true, cyberland: true,
    test: true, abtesting: true, goobrawl: true, duelland: true, d_e: true,
    spider_instance: true, winter_instance: true, ship0: true
};

/** Returns the shared CaracAL storage key used by the Powerlevel module and dashboard. */
function trioPowerlevelStorageKey() {
    var team = typeof alTeam === "function" ? alTeam() : {};
    var owner = (team.merchant && team.merchant !== "no-merchant") ? team.merchant :
        (team.leader || (typeof character !== "undefined" && character && character.name) || "trio");
    return alStorageKey(owner, "Trio", "powerlevel");
}

/** Normalizes a raw saved powerlevel config into a safe runtime object. */
function trioPowerlevelNormalize(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var levelers = Array.isArray(src.levelers) ? src.levelers.map(String).filter(Boolean) : [];
    var trainees = Array.isArray(src.trainees) ? src.trainees.map(String).filter(Boolean) : [];
    trainees = trainees.filter(function (name) { return levelers.indexOf(name) === -1; });
    var action = src.traineeAction === "follow" || src.traineeAction === "idle" ? src.traineeAction : "hunt";
    var stopAt = Math.max(0, Math.min(99, Math.floor(Number(src.stopAtLevel) || 0)));
    return {
        enabled: src.enabled === true && levelers.length > 0 && trainees.length > 0,
        levelers: levelers,
        trainees: trainees,
        levelerMob: String(src.levelerMob || "crab").trim() || "crab",
        traineeAction: action,
        traineeMob: String(src.traineeMob || "bee").trim() || "bee",
        stopAtLevel: stopAt,
        updatedAt: Number(src.updatedAt) || 0
    };
}

/** Reads the cached powerlevel configuration from shared storage. */
function trioPowerlevelConfig(force) {
    var ts = typeof now === "function" ? now() : Date.now();
    if (!force && trioPowerlevelCached && ts - trioPowerlevelCachedAt < TRIO_POWERLEVEL_CACHE_MS) {
        return trioPowerlevelCached;
    }
    var raw = typeof alStorageRead === "function" ? alStorageRead(trioPowerlevelStorageKey(), null) : null;
    trioPowerlevelCached = trioPowerlevelNormalize(raw);
    trioPowerlevelCachedAt = ts;
    return trioPowerlevelCached;
}

/** Returns this character's active powerlevel role: "leveler", "trainee", or null. */
function trioPowerlevelRole(cfg) {
    var config = cfg || trioPowerlevelConfig();
    if (!config.enabled || !character || !character.name) return null;
    if (config.levelers.indexOf(character.name) !== -1) return "leveler";
    if (config.trainees.indexOf(character.name) !== -1) return "trainee";
    return null;
}

/** Picks the primary power leveler (prefers a Warrior if one is among the levelers). */
function trioPowerlevelPrimaryLeveler(cfg) {
    if (!cfg || !cfg.levelers.length) return null;
    var classes = (typeof alTeam === "function" && alTeam().classes) || {};
    for (var i = 0; i < cfg.levelers.length; i++) {
        var name = cfg.levelers[i];
        var st = typeof teamState !== "undefined" && teamState && teamState[name];
        if ((st && st.ctype === "warrior") || classes[name] === "warrior") return name;
    }
    return cfg.levelers[0];
}

/** Returns true when powerlevel mode allows this character to attack the given target. */
function trioPowerlevelAllowsAttack(target) {
    var cfg = trioPowerlevelConfig();
    var plRole = trioPowerlevelRole(cfg);
    if (!plRole || !target || target.dead) return false;
    if (plRole === "leveler") return target.mtype === cfg.levelerMob || (typeof monsterIsSafeToClaim === "function" && monsterIsSafeToClaim(target, target.mtype));
    if (cfg.traineeAction === "hunt") return target.mtype === cfg.traineeMob;
    if (cfg.traineeAction === "follow") return target.mtype === cfg.levelerMob;
    return false;
}

/** Whether this fighter is the one the others follow in Powerlevel mode, who need not be the leader of the Trio. */
function trioPowerlevelCarries() {
    var cfg = trioPowerlevelConfig();
    return trioPowerlevelRole(cfg) === "leveler" && trioPowerlevelPrimaryLeveler(cfg) === character.name;
}

/** Whether Powerlevel mode has this fighter kill this kind, whatever the team hunts otherwise. */
function trioPowerlevelHunts(type) {
    var cfg = trioPowerlevelConfig(), plRole = trioPowerlevelRole(cfg);
    return !!plRole && !!type && (type === cfg.levelerMob || plRole === "trainee" && cfg.traineeAction === "hunt" && type === cfg.traineeMob);
}

/** A monster this fighter may hit without the leader of the Trio: his own in Powerlevel mode, or the one that the fighter he follows holds. */
function trioPowerlevelOwn(monster) {
    var cfg = trioPowerlevelConfig(), plRole = trioPowerlevelRole(cfg);
    if (!plRole || !monster) return false;
    if (plRole === "trainee" && cfg.traineeAction === "hunt") return monster.mtype === cfg.traineeMob;
    var primary = trioPowerlevelPrimaryLeveler(cfg);
    if (monster.mtype !== cfg.levelerMob || plRole === "trainee" && cfg.traineeAction !== "follow") return false;
    var carry = primary !== character.name && typeof teamState !== "undefined" && teamState && teamState[primary];
    return primary === character.name || !!(carry && carry.targetId === monster.id && monster.target && isCurrentPartyMember(monster.target));
}

/** Finds a safe spawn point for the given monster type across non-instance maps. */
function trioPowerlevelSpawnFor(mtype) {
    if (!mtype || typeof G === "undefined" || !G.maps) return null;
    var lookup = trioPowerlevelSpawnFor;
    if (lookup.maps !== G.maps || lookup.version !== G.version || lookup.instance !== character.in) {
        lookup.byType = Object.create(null);
        for (var name in G.maps) {
            var packs = G.maps[name] && G.maps[name].monsters;
            if (!Array.isArray(packs)) continue;
            for (var j = 0; j < packs.length; j++) {
                if (!packs[j]) continue;
                var key = packs[j].type;
                (lookup.byType[key] || (lookup.byType[key] = [])).push(name, j);
            }
        }
        lookup.maps = G.maps;
        lookup.version = G.version;
        lookup.instance = character.in;
    }
    var candidates = lookup.byType[mtype];
    if (!candidates) return null;
    var best = null;
    var bestScore = -Infinity;
    for (var i = 0; i < candidates.length; i += 2) {
            var mapName = candidates[i], map = G.maps[mapName];
            if (TRIO_POWERLEVEL_SKIP_MAPS[mapName] || !map || map.ignore || map.instance || !map.monsters) continue;
            var pack = map.monsters[candidates[i + 1]];
            if (!pack || pack.type !== mtype || pack.count === 0) continue;
            var x, y;
            if (Array.isArray(pack.boundary) && pack.boundary.length >= 4) {
                x = Math.round((pack.boundary[0] + pack.boundary[2]) / 2);
                y = Math.round((pack.boundary[1] + pack.boundary[3]) / 2);
            } else if (Array.isArray(pack.boundaries) && pack.boundaries.length && pack.boundaries[0].length >= 5) {
                var b = pack.boundaries[0];
                x = Math.round((b[1] + b[3]) / 2);
                y = Math.round((b[2] + b[4]) / 2);
            } else {
                continue;
            }
            var count = Number(pack.count) || 1;
            var score = count * 10 + (mapName === character.map ? 500 : 0) + (mapName === "main" ? 100 : 0);
            if (score > bestScore) {
                bestScore = score;
                best = { map: mapName, x: x, y: y };
            }
    }
    return best;
}

var trioPowerlevelRoute = null;

function trioPowerlevelStopRoute() {
    if (trioPowerlevelRoute && trioPowerlevelRoute.request === travelPromise) cancelSmartTravel();
    trioPowerlevelRoute = null;
}

/** Disables powerlevel mode automatically once all trainees reach stopAtLevel. */
function trioPowerlevelCheckGoal(cfg) {
    if (!cfg.enabled || !(cfg.stopAtLevel > 0) || !cfg.trainees.length) return false;
    var known = 0;
    for (var i = 0; i < cfg.trainees.length; i++) {
        var name = cfg.trainees[i];
        var lvl = name === character.name ? Number(character.level) :
            Number(typeof teamState !== "undefined" && teamState && teamState[name] && teamState[name].level);
        if (!(lvl > 0)) return false;
        if (lvl < cfg.stopAtLevel) return false;
        known++;
    }
    if (!known) return false;
    trioPowerlevelStopRoute();
    var next = Object.assign({}, cfg, { enabled: false, updatedAt: now() });
    if (typeof alStorageWrite === "function") alStorageWrite(trioPowerlevelStorageKey(), next);
    trioPowerlevelCached = next;
    trioPowerlevelCachedAt = now();
    if (typeof trioActivity === "function") {
        trioActivity("powerlevel", "All trainees reached Lv " + cfg.stopAtLevel + "; Powerlevel mode stopped.", "success");
    }
    return true;
}

/** Finds the nearest safe visible monster of the requested type. */
function trioPowerlevelPickMonster(mtype) {
    var list = typeof trioVisibleEntities === "function" ? trioVisibleEntities() :
        Object.values((typeof parent !== "undefined" && parent.entities) || {});
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < list.length; i++) {
        var ent = list[i];
        if (!ent || ent.type !== "monster" || ent.mtype !== mtype || ent.dead) continue;
        if (typeof monsterIsSafeToClaim === "function" && !monsterIsSafeToClaim(ent, mtype)) continue;
        var d = distance(character, ent);
        if (d < bestDist) {
            bestDist = d;
            best = ent;
        }
    }
    return best;
}

/** Hunts a single monster type independently with retreat protection and looting. */
function trioPowerlevelFightMob(mtype, prefix, isPrimary) {
    var mobName = (G.monsters && G.monsters[mtype] && G.monsters[mtype].name) || mtype;
    var target = trioPowerlevelPickMonster(mtype);
    if (trioPowerlevelRoute && (target || trioPowerlevelRoute.type !== mtype || trioPowerlevelRoute.request !== travelPromise)) trioPowerlevelStopRoute();
    if (isPrimary && typeof leaderTargetId !== "undefined") {
        var prev = leaderTargetId;
        leaderTargetId = target ? target.id : null;
        if (typeof publishMovingWarriorTarget === "function") {
            publishMovingWarriorTarget(leaderTargetId !== prev, target);
        }
    }
    if (target && ratio(character.hp, character.max_hp) < CONFIG.retreatBelow) {
        set_message(prefix + ": Retreating");
        if (typeof retreatFrom === "function") retreatFrom(target);
        return true;
    }
    if (!target) {
        if (role === "priest" && typeof priestCombat === "function") priestCombat(null, true);
        var spawn = trioPowerlevelSpawnFor(mtype);
        if (trioPowerlevelRoute && (!spawn || spawn.map !== trioPowerlevelRoute.map ||
            spawn.x !== trioPowerlevelRoute.x || spawn.y !== trioPowerlevelRoute.y)) trioPowerlevelStopRoute();
        set_message(prefix + ": Moving to " + mobName);
        if (spawn && (character.map !== spawn.map || distance(character, spawn) > 140)) {
            if (typeof startSmartTravel === "function" && (typeof travelPromise === "undefined" || !travelPromise) &&
                startSmartTravel(spawn) && typeof travelPromise !== "undefined" && travelPromise) {
                trioPowerlevelRoute = { type: mtype, map: spawn.map, x: spawn.x, y: spawn.y, request: travelPromise };
            }
        }
        return true;
    }
    if (typeof setPrivateCombatTarget === "function") setPrivateCombatTarget(target);
    var desiredRange = Math.max(24, (character.range || 50) * 0.8);
    if (distance(character, target) > desiredRange) {
        if (typeof moveToward === "function") moveToward(target, desiredRange);
    }
    if (typeof trioCombatPlan !== "undefined") trioCombatPlan = { id: target.id, at: now() };
    if (role === "priest" && typeof priestCombat === "function") priestCombat(target, false);
    else if (typeof runRoleCombat === "function") runRoleCombat(target, false);
    else if (is_in_range(target) && !is_on_cooldown("attack")) attack(target);
    set_message(prefix + ": " + mobName);
    return true;
}

/** Follows the primary power leveler, heals if Priest, and assists on their target. */
function trioPowerlevelFollowLeveler(primaryName, mobHint) {
    var live = (typeof parent !== "undefined" && parent.entities && parent.entities[primaryName]) || null;
    var st = (typeof teamState !== "undefined" && teamState && teamState[primaryName]) || null;
    var targetId = st && st.targetId;
    var assist = targetId && typeof get_entity === "function" ? get_entity(targetId) : null;
    if (assist && (assist.dead || (typeof monsterIsSafeToClaim === "function" && !monsterIsSafeToClaim(assist, assist.mtype)))) {
        assist = null;
    }
    if (assist && ratio(character.hp, character.max_hp) < CONFIG.retreatBelow) {
        set_message("PL: Retreating");
        if (typeof retreatFrom === "function") retreatFrom(assist);
        return true;
    }
    if (role === "priest" && typeof priestCombat === "function") {
        trioCombatPlan = { id: assist ? assist.id : null, at: now(), supportOnly: !assist };
        priestCombat(assist, !assist);
    }
    var dest = live ? { map: character.map, x: live.x, y: live.y } :
        (st && st.map && isFinite(Number(st.x)) && isFinite(Number(st.y)) ? { map: st.map, x: Number(st.x), y: Number(st.y) } :
            trioPowerlevelSpawnFor(mobHint));
    if (dest && (character.map !== dest.map || distance(character, dest) > Math.max(120, CONFIG.followDistance || 160))) {
        if (typeof startSmartTravel === "function") startSmartTravel(dest);
        set_message("PL: Following " + primaryName);
        return true;
    }
    if (assist) {
        if (typeof setPrivateCombatTarget === "function") setPrivateCombatTarget(assist);
        var desiredRange = Math.max(24, (character.range || 50) * 0.8);
        if (distance(character, assist) > desiredRange && typeof moveToward === "function") {
            moveToward(assist, desiredRange);
        }
        if (role !== "priest" && typeof runRoleCombat === "function") {
            trioCombatPlan = { id: assist.id, at: now() };
            runRoleCombat(assist, false);
        }
        set_message("PL: Assisting " + primaryName);
        return true;
    }
    set_message("PL: Waiting with " + primaryName);
    return true;
}

/** Main tick hook called from TrioMovement. Returns true when Powerlevel mode owns this tick. */
function trioPowerlevelTick() {
    var cfg = trioPowerlevelConfig();
    var plRole = trioPowerlevelRole(cfg);
    if (!plRole) return false;
    if (typeof freshTeamStates === "function") freshTeamStates();
    if (trioPowerlevelCheckGoal(cfg)) return false;
    if (is_transporting(character) || (character.c && character.c.town) || (typeof smart !== "undefined" && smart.moving && smart.town)) {
        set_message("Powerlevel: Traveling");
        return true;
    }
    var primary = trioPowerlevelPrimaryLeveler(cfg);
    if (plRole === "leveler") {
        if (character.name === primary) return trioPowerlevelFightMob(cfg.levelerMob, "PL Carry", true);
        return trioPowerlevelFollowLeveler(primary, cfg.levelerMob);
    }
    if (cfg.traineeAction === "hunt") {
        return trioPowerlevelFightMob(cfg.traineeMob, "PL Hunt", false);
    }
    if (cfg.traineeAction === "follow") {
        return trioPowerlevelFollowLeveler(primary, cfg.levelerMob);
    }
    if (character.map !== trioPowerlevelSafeTown.map || distance(character, trioPowerlevelSafeTown) > 90) {
        if (typeof startSmartTravel === "function") startSmartTravel(trioPowerlevelSafeTown);
    } else if (typeof holdTrioPosition === "function") {
        holdTrioPosition();
    }
    set_message("PL: Safe in town");
    return true;
}
