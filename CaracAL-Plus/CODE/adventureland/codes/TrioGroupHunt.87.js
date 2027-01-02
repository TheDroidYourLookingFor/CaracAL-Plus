var TRIO_GROUP_CACHE_MS = 1500;
var TRIO_GROUP_LOST_MS = 20000;
var trioGroupCached = null;
var trioGroupCachedAt = 0;
var trioGroupFocusId = null;
var trioGroupFocusAt = 0;
var trioGroupHostSeenAt = 0;
var trioGroupRequestAt = 0;
var trioGroupLeaveAt = 0;
var trioGroupBareSince = { id: null, at: 0 };
var trioGroupTold = "";

/** Where the plan for a hunt with other players is kept, one for the whole team. */
function trioGroupStorageKey() {
    var team = typeof alTeam === "function" ? alTeam() : {};
    return alStorageKey(team.merchant && team.merchant !== "no-merchant" ? team.merchant : team.leader || character.name, "Trio", "groupHunt");
}

/** Turns what was saved into settings that are safe to use. */
function trioGroupNormalize(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var names = function (list) { return Array.isArray(list) ? list.map(String).map(function (name) { return name.trim(); }).filter(Boolean) : []; };
    var host = String(src.host || "").trim();
    return {
        host: host,
        monster: String(src.monster || "pinkgoblin").trim() || "pinkgoblin",
        inParty: String(src.inParty || "").trim(),
        allies: names(src.allies),
        events: src.events === true,
        loot: src.loot !== false,
        updatedAt: Number(src.updatedAt) || 0
    };
}

/** The saved plan, read again every second and a half. */
function trioGroupConfig() {
    var time = now();
    if (!trioGroupCached || time - trioGroupCachedAt >= TRIO_GROUP_CACHE_MS) {
        trioGroupCached = trioGroupNormalize(alStorageRead(trioGroupStorageKey(), null));
        trioGroupCachedAt = time;
    }
    return trioGroupCached;
}

/**
 * Whether this character hunts with the group now. CaracAL+ switches the mode on by starting only the one to three fighters who take part.
 * Without a host there is nobody to follow. Events come first if they were allowed.
 */
function trioGroupActive() {
    if (!character || character.cave || character.cave_entering || !alTeam().groupHunt) return false;
    var cfg = trioGroupConfig();
    if (!cfg.host) return false;
    if (!cfg.events) return true;
    if (typeof trioCaveUnderway === "function" && trioCaveUnderway()) return false;
    var leader = trioLeads ? null : freshWarriorState();
    return !(trioLeads ? typeof bossInterruptState !== "undefined" && bossInterruptState : leader && leader.bossInterruptActive);
}

/** True for the one character that has a place in the host's party. Somebody who comes alone always takes it. */
function trioGroupIsGuest(cfg) {
    return TEAM.length === 1 || cfg.inParty === character.name;
}

/** True for somebody on this map and in this copy of it. What is left over from the map before counts for nothing. */
function trioGroupHere(entity) {
    return (!entity.map || entity.map === character.map) && (!entity.in || !character.in || entity.in === character.in);
}

function trioGroupHost() {
    var host = get_player(trioGroupConfig().host);
    return host && !host.rip && trioGroupHere(host) ? host : null;
}

/** Whether somebody fights on the host's side with the right to the loot: the host, or anybody in the host's party. */
function trioGroupOwns(name) {
    var cfg = trioGroupConfig();
    if (!name) return false;
    if (name === cfg.host) return true;
    var host = get_player(cfg.host), player = name === character.name ? character : get_player(name);
    if (host && host.party) return !!player && player.party === host.party;
    return cfg.allies.indexOf(name) !== -1;
}

/**
 * The reward of a monster goes to the party of the player it is after. So nobody hits one that is free or after somebody else:
 * it would turn to us, and the group would get nothing.
 */
function trioGroupMayHit(target) {
    if (Array.isArray(target)) return target.length > 0 && target.every(trioGroupMayHit);
    return trioGroupAlive(target) && trioGroupOwns(target.target);
}

function trioGroupAlive(target) {
    return !!target && target.type === "monster" && !target.dead && !target.rip && !(target.hp <= 0) && target.visible !== false && !!target.target && trioGroupHere(target);
}

/** The monster of the group for which `score` gives the highest number, of equal ones the first. Without a score it does not count. Every player is looked up once. */
function trioGroupPick(score) {
    var best = null, highest = -Infinity, owns = {}, entities = trioVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var entity = entities[i];
        if (!trioGroupAlive(entity)) continue;
        if (owns[entity.target] === undefined) owns[entity.target] = trioGroupOwns(entity.target);
        if (!owns[entity.target]) continue;
        var value = score(entity);
        if (value > highest) { highest = value; best = entity; }
    }
    return best;
}

/** The host's target. While he heals or has none, the last one goes on, then the cursed one, then the weakest. */
function trioGroupFocus() {
    var host = trioGroupHost(), wanted = host && host.target ? get_entity(host.target) : null;
    if (trioGroupMayHit(wanted)) {
        trioGroupFocusId = wanted.id;
        trioGroupFocusAt = now();
        return wanted;
    }
    var last = trioGroupFocusId && get_entity(trioGroupFocusId);
    if (trioGroupMayHit(last)) return last;
    trioGroupFocusId = null;
    return trioGroupPick(function (entity) {
        return (entity.s && entity.s.cursed ? 2 : 0) - entity.hp / (entity.max_hp || entity.hp);
    });
}

/** Everybody of the group who is in sight: the host, his party, the named allies and our own. */
function trioGroupPeople() {
    var cfg = trioGroupConfig(), people = [character], entities = parent.entities || {};
    for (var id in entities) {
        var player = entities[id];
        if (!player || player.type !== "character" || player.npc || player.rip || !(player.max_hp > 0)) continue;
        if (trioGroupOwns(player.name) || cfg.allies.indexOf(player.name) !== -1 || isTeammate(player.name)) people.push(player);
    }
    return people;
}

/** Who gets the next heal: whoever is about to die, then the host, who holds the monsters, then the one who misses most. */
function trioGroupPatient(people) {
    var cfg = trioGroupConfig(), best = null, bestScore = Infinity, gain = Math.max(1, (character.heal || character.attack || 0) * 0.6);
    people.forEach(function (player) {
        var share = ratio(player.hp, player.max_hp), host = player.name === cfg.host;
        if (share >= (host ? 0.95 : CONFIG.healBelow) || player.max_hp - player.hp < gain && share > 0.6 || !is_in_range(player, "heal")) return;
        var score = share - (host ? 0.25 : 0);
        if (score < bestScore) { best = player; bestScore = score; }
    });
    return best;
}

function trioGroupCast(name, target, reserve) {
    return skillReady(name, reserve || 0) && castRoleCombatSkill(name, target, reserve || 0);
}

/** A plain hit on a monster the group holds. */
function trioGroupStrike(target) {
    var cost = character.mp_cost || 0;
    return availableCombatMp() >= cost && can_attack(target) &&
        performCombatAction("attack", function () { return attack(target); }, cost, target);
}

/** Heals, then Dark Blessing, then a curse on a second monster. The host keeps his own curse on the first, ours only steps in when that one has gone. No Absorb. */
function trioGroupPriest(target) {
    var people = trioGroupPeople(), patient = trioGroupPatient(people), cost = character.mp_cost || 0, reserve = (CONFIG.priestHealingReserveMp || 0) + cost;
    var own = people.filter(function (player) { return character.party && player.party === character.party && ratio(player.hp, player.max_hp) < 0.75; });
    if (own.length >= 3) trioGroupCast("partyheal", null, 0);
    if (target && !(character.s && character.s.darkblessing && character.s.darkblessing.ms > 800)) trioGroupCast("darkblessing", null, reserve);
    if (target) {
        if (target.s && target.s.cursed || trioGroupBareSince.id !== target.id) trioGroupBareSince = { id: target.id, at: now() };
        var bare = skillReady("curse", reserve) ? trioGroupPick(function (entity) {
            return entity.id !== target.id && !(entity.s && entity.s.cursed) && is_in_range(entity, "curse") ? entity.hp : undefined;
        }) : null;
        if (!bare && now() - trioGroupBareSince.at > 1500 && !monsterIsImmune(target)) bare = target;
        if (bare) trioGroupCast("curse", bare, reserve);
    }
    if (patient && availableCombatMp() >= cost && can_heal(patient)) return performCombatAction("heal", function () { return heal(patient); }, cost);
    if (target && is_in_range(target) && availableCombatMp() >= reserve) return trioGroupStrike(target);
    return false;
}

/** One action on the monster of the group: single target only, nothing that pulls. */
function trioGroupFight(target) {
    target = trioGroupMayHit(target) ? target : null;
    if (role === "priest") return trioGroupPriest(target);
    if (!target) return false;
    var cost = character.mp_cost || 0, mana = ratio(character.mp, character.max_mp), plain = monsterIsImmune(target);
    if (role === "warrior" && !(character.s && character.s.warcry)) trioGroupCast("warcry", null, 0);
    if (role === "ranger" && !plain && !(target.s && target.s.marked && target.s.marked.ms > 400) && is_in_range(target, "huntersmark")) trioGroupCast("huntersmark", target, 0);
    if (!is_in_range(target)) return false;
    if (role === "ranger" && !plain) {
        if (mana > 0.5 && is_in_range(target, "supershot")) trioGroupCast("supershot", target, cost);
        if (mana > 0.35 && trioPiercingWins(target, "piercingshot") && is_in_range(target, "piercingshot") && trioGroupCast("piercingshot", target, 0)) return true;
    }
    if (role === "rogue" && !plain && mana > 0.3) {
        ["quickstab", "quickpunch"].some(function (name) { return G.skills[name] && is_in_range(target, name) && trioGroupCast(name, target, cost); });
        if (mana > 0.5 && is_in_range(target, "mentalburst")) trioGroupCast("mentalburst", target, cost);
    }
    if (role === "mage" && mana > 0.5 && skillReady("energize", cost)) {
        var friend = trioGroupPeople().filter(function (player) { return player !== character && player.ctype !== "merchant" && !(player.s && player.s.energized) && is_in_range(player, "energize"); })
            .sort(function (a, b) { return (b.attack || 0) * (b.frequency || 1) - (a.attack || 0) * (a.frequency || 1); })[0];
        if (friend) trioGroupCast("energize", friend, cost);
    }
    return trioGroupStrike(target);
}

/** The guest leaves our party and joins the host's, the others stay out of it. True when the usual party rules must not run. */
function trioGroupParty() {
    if (!trioGroupActive()) return false;
    var cfg = trioGroupConfig();
    if (!trioGroupIsGuest(cfg)) return true;
    var host = get_player(cfg.host), together = !!(parent.party && parent.party[cfg.host]) || !!(character.party && host && host.party === character.party);
    if (together) return true;
    if (character.party && now() - trioGroupLeaveAt > 15000) {
        trioGroupLeaveAt = now();
        Promise.resolve(leave_party()).catch(function () { });
    } else if (!character.party && host && now() - trioGroupRequestAt > 60000) {
        trioGroupRequestAt = now();
        send_party_request(cfg.host);
        trioActivity("party", "Asked " + cfg.host + " for a place in the party.", "info");
    }
    return true;
}

/** An invitation is only for the guest, and only from the host or the party he is in. Null when the group hunt is off. */
function trioGroupInvited(name) {
    if (!trioGroupActive()) return null;
    var cfg = trioGroupConfig(), host = get_player(cfg.host);
    return trioGroupIsGuest(cfg) && (name === cfg.host || !!(host && host.party && host.party === name));
}

/** Where the group is: at the host in sight, where the party list shows him, otherwise at the field of the monster. */
function trioGroupPlace(cfg) {
    var host = get_player(cfg.host), listed = parent.party && parent.party[cfg.host];
    if (host) return { map: character.map, x: host.x, y: host.y, near: 90 };
    if (listed && G.maps[listed.map] && Number.isFinite(listed.x) && Number.isFinite(listed.y)) return { map: listed.map, x: listed.x, y: listed.y, near: 90 };
    var field = trioPowerlevelSpawnFor(cfg.monster);
    return field && { map: field.map, x: field.x, y: field.y, near: 160 };
}

function trioGroupTell(text, level) {
    if (trioGroupTold === text) return;
    trioGroupTold = text;
    trioActivity("group", text, level || "info");
}

/** Called by the main loop. True while this character hunts with the group: he stays with the host, takes his target and keeps out of everything else. */
function trioGroupTick() {
    if (!trioGroupActive() || !setupComplete || maintenanceActive) return false;
    var cfg = trioGroupConfig(), host = trioGroupHost(), target = trioGroupFocus();
    if (host) trioGroupHostSeenAt = now();
    if (cfg.events && trioLeads) maybeInterruptForBoss();
    if (is_transporting(character) || character.c && character.c.town) { set_message("Group: traveling"); return true; }
    if (trioLeads) {
        leaderTargetId = target ? target.id : null;
        if (typeof publishMovingWarriorTarget === "function") publishMovingWarriorTarget(false, target);
    }
    var chaser = trioVisibleEntities().find(function (entity) { return entity.type === "monster" && !entity.dead && entity.target === character.name; });
    if (chaser && !trioGroupOwns(character.name)) {
        var orb = character.slots && character.slots.orb;
        if (orb && orb.name === "jacko" && skillReady("scare") && castCombatSkill("scare")) return true;
        trioGroupTell("A monster is after " + character.name + ", who is not in the host's party. Standing back until the group has it.", "warning");
    } else if (!chaser) trioGroupTold = trioGroupTold.indexOf("A monster is after") === 0 ? "" : trioGroupTold;
    if (chaser && ratio(character.hp, character.max_hp) < Math.max(0.35, CONFIG.retreatBelow)) {
        trioCombatPlan = { id: null, at: now(), supportOnly: true };
        set_message("Group: stepping back");
        retreatFrom(chaser);
        return true;
    }
    trioCombatPlan = { id: target ? target.id : null, at: now(), supportOnly: !target };
    var place = trioGroupPlace(cfg);
    if (!place) { trioGroupTell("No way to " + cfg.monster + " is known and " + cfg.host + " is not in sight.", "warning"); set_message("Group: no place"); return true; }
    var away = character.map === place.map ? distance(character, place) : Infinity;
    if (!target && away > place.near || !host && away > 400) {
        if (away > 250) { if (!travelPromise) startSmartTravel({ map: place.map, x: place.x, y: place.y }); }
        else moveToward(place, place.near * 0.7);
        set_message("Group: to " + (host ? cfg.host : G.monsters[cfg.monster] && G.monsters[cfg.monster].name || cfg.monster));
        return true;
    }
    if ((smart.moving || travelPromise) && (target || host)) cancelSmartTravel();
    if (role === "priest" && host && !is_in_range(host, "heal")) moveToward(host, Math.max(30, character.range * 0.7));
    else if (target && !is_in_range(target)) moveToward(target, Math.max(10, character.range * (character.range > 60 ? 0.85 : 0.65)));
    if (host) trioGroupTell("With " + cfg.host + "'s group.", "success");
    else if (now() - trioGroupHostSeenAt > TRIO_GROUP_LOST_MS) trioGroupTell("Waiting at the field: " + cfg.host + " is not here yet.", "info");
    set_message(target ? "Group: " + (target.name || target.mtype) : host ? "Group: ready" : "Group: waiting");
    return true;
}
