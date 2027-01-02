function readyForParty() {
    return setupComplete && !maintenanceActive && !scriptPaused &&
        !character.rip && character.hp > 0;
}

function isTeammate(name) {
    return TEAM.indexOf(name) !== -1;
}

function trioActiveCharacters() {

    try {
        var frameWindow = parent;
        var hostWindow = frameWindow && frameWindow.parent;
        if (hostWindow && hostWindow !== frameWindow &&
            typeof hostWindow.get_active_characters === "function" &&
            hostWindow.document && hostWindow.document.getElementById("iframelist")) {
            return hostWindow.get_active_characters() || {};
        }
    } catch (_) { }

    try { return get_active_characters() || {}; } catch (_) { return {}; }
}

function currentPartyMembership() {
    var timestamp = now();
    if (_partyMembershipCache && timestamp - _partyMembershipCacheAt < TRIO_PARTY_CACHE_MS) {
        return _partyMembershipCache;
    }

    var party = get_party() || {};
    var membership = {};
    for (var name in party) membership[name] = true;
    _partyMembershipCache = membership;
    _partyMembershipCacheAt = timestamp;
    return membership;
}

function trioVisibleEntities() {
    var timestamp = now();
    if (_trioVisibleEntitiesCache && timestamp - _trioVisibleEntitiesCacheAt < TRIO_ENTITY_CACHE_MS) {
        return _trioVisibleEntitiesCache;
    }

    var entities = typeof parent !== "undefined" && parent.entities ? parent.entities : {};
    var snapshot = [];
    var players = {};
    for (var id in entities) {
        var entity = entities[id];
        if (!entity) continue;
        snapshot.push(entity);
        if (entity.type === "character" && entity.name) players[entity.name] = entity;
    }
    _trioVisibleEntitiesCache = snapshot;
    _trioVisiblePlayersCache = players;
    _trioVisibleEntitiesCacheAt = timestamp;
    return snapshot;
}

function trioVisiblePlayer(name) {
    if (name === character.name) return character;
    trioVisibleEntities();
    return (_trioVisiblePlayersCache && _trioVisiblePlayersCache[name]) || null;
}

var monsterObservationsUnsaved = false;

function rememberVisibleMonsterStats() {
    if (!trioLeads) return;

    trioVisibleEntities().forEach(function (entity) {
        if (!entity || entity.type !== "monster" || !entity.mtype) return;

        var level = Number(entity.level);
        var maxHp = Number(entity.max_hp || entity.hp);
        var attack = Number(entity.attack);
        var xp = Number(entity.xp);
        if (!Number.isFinite(level) || level < 1) level = 1;

        if (!(maxHp > 0) || maxHp === Infinity) maxHp = 0;
        if (!(attack > 0) || attack === Infinity) attack = 0;
        if (!(xp > 0) || xp === Infinity) xp = 0;

        var previous = monsterObservations[entity.mtype];
        if (previous && level <= previous.level && maxHp <= previous.max_hp && attack <= previous.attack && xp <= previous.xp) return;
        previous = previous || {};
        var observation = {
            level: Math.max(previous.level || 1, level),
            max_hp: Math.max(previous.max_hp || 0, maxHp),
            attack: Math.max(previous.attack || 0, attack),
            xp: Math.max(previous.xp || 0, xp),
            updatedAt: now()
        };

        if (observation.level !== previous.level || observation.max_hp !== previous.max_hp ||
            observation.attack !== previous.attack || observation.xp !== previous.xp) {
            monsterObservations[entity.mtype] = observation;
            monsterObservationsUnsaved = true;
        }
    });

    if (monsterObservationsUnsaved && now() - lastMonsterObservationPersistAt >= 5000) {
        lastMonsterObservationPersistAt = now();
        try { monsterObservationsUnsaved = set(MONSTER_OBSERVATIONS_KEY, monsterObservations) === false; } catch (_) { }
    }
}

function monsterPlanningStats(monsterType) {
    var base = G.monsters[monsterType];
    if (!base) return null;

    var stats = Object.assign({}, base);
    var observed = monsterObservations[monsterType];
    if (!observed) return stats;

    if (observed.max_hp > 0) stats.hp = Math.max(stats.hp || 0, observed.max_hp);
    if (observed.max_hp > 0) stats.max_hp = stats.hp;
    if (observed.attack > 0) stats.attack = Math.max(stats.attack || 0, observed.attack);
    if (observed.xp > 0) stats.xp = Math.max(stats.xp || 0, observed.xp);
    return stats;
}

function liveMonsterCombatStats(monster) {
    if (!monster) return null;
    var definition = G.monsters[monster.mtype] || {};
    var stats = Object.assign({}, definition, monster);
    var maxHp = Number(monster.max_hp || monster.hp || definition.hp);
    if (Number.isFinite(maxHp) && maxHp > 0) {

        stats.hp = maxHp;
        stats.max_hp = maxHp;
    }
    return stats;
}

/** One value of a monster in sight, or of its kind when it has none of its own. */
function monsterStat(monster, field) {
    if (field === "invincible" && monster.s?.invincible) return true;
    var own = monster[field];
    return own !== undefined ? own : (G.monsters[monster.mtype] || {})[field];
}

function isCurrentPartyMember(nameOrEntity) {
    var name = typeof nameOrEntity === "string" ? nameOrEntity :
        (nameOrEntity && nameOrEntity.name);
    if (!name || name === character.name) return true;
    if (!currentPartyMembership()[name]) return false;
    var entity = typeof nameOrEntity === "object" ? nameOrEntity : trioVisiblePlayer(name);
    if (entity && character.party && entity.party && entity.party !== character.party) return false;
    return true;
}

/** Event bosses are shared: everyone who hits one is paid, whoever it is chasing. */
function trioCooperativeBoss(monster) {
    var definition = monster && G.monsters && G.monsters[monster.mtype];
    return !!(definition && definition.cooperative && currentCombatType(monster.mtype) &&
        typeof isTrioListedBossType === "function" && isTrioListedBossType(monster.mtype));
}

function trioMayFight(monster) {
    return !monster.target || isCurrentPartyMember(monster.target) || trioCooperativeBoss(monster);
}

/** Monsters that dodge nearly every physical hit, or give it back, never turn to the Warrior, so the others do not wait for that. */
function trioWarriorHolds(monster) {
    var evasion = monster.evasion || (G.monsters[monster.mtype] || {}).evasion || 0;
    if (evasion > 50 && !monster.target || typeof trioPowerlevelOwn === "function" && trioPowerlevelOwn(monster)) return true;
    if (returnsDamage(monster) && trioMayFight(monster)) return true;
    return monster.target === CONFIG.leader || !trioLeaderTanks() && !!monster.target && isCurrentPartyMember(monster.target) || trioCooperativeBoss(monster);
}

function enabledInterruptBossTypes() {
    var enabled = [];
    if (typeof G === "undefined" || !G.monsters) return enabled;
    for (var type in interruptBossTypes) {
        if (interruptBossTypes[type] && G.monsters[type]) enabled.push(type);
    }
    return enabled;
}

function bossWatchFallbackType() {
    if (bossInterruptState && bossInterruptState.event) return null;
    if (monsterMode === "auto" || !isTrioListedBossType(selectedMonster) ||
        !bossFallbackMonster || !G.monsters[bossFallbackMonster]) return null;
    return bossFallbackMonster;
}

function currentCombatType(type) {
    if (!type || (CONFIG.neverAttackMonsterTypes || []).indexOf(type) !== -1) return false;
    return type === selectedMonster || type === bossWatchFallbackType() || typeof trioPowerlevelHunts === "function" && trioPowerlevelHunts(type);
}

function currentCombatMonsterTypes() {
    var types = [selectedMonster];
    var fallback = bossWatchFallbackType();
    if (fallback) types.push(fallback);
    return types;
}

function currentTargetSnapshot() {
    var targetType = selectedMonster;
    var target = null;
    if (trioLeads && leaderTargetId && typeof get_entity === "function") {
        try { target = get_entity(leaderTargetId); } catch (_) { }
    }

    var live = !!(target && currentCombatType(target.mtype) && !target.dead && target.visible !== false);
    var liveType = live ? target.mtype : targetType;
    var definition = G.monsters && G.monsters[liveType];
    var targetMap = live ? (target.map || character.map) : null;
    var x = live ? Number(target.x) : NaN;
    var y = live ? Number(target.y) : NaN;
    var positionValid = !!(live && targetMap && Number.isFinite(x) && Number.isFinite(y));
    var hp = live ? Number(target.hp) : null;
    var maxHp = live ? Number(target.max_hp || target.hp) : Number(definition && (definition.max_hp || definition.hp));
    if (!Number.isFinite(hp) || hp < 0) hp = null;
    if (!Number.isFinite(maxHp) || maxHp <= 0) maxHp = hp || 0;

    return {
        id: live ? target.id : null,
        type: liveType || null,
        name: (definition && definition.name) || liveType || null,
        hp: hp,
        max_hp: maxHp,
        level: live && Number(target.level) > 0 ? Number(target.level) : null,
        live: live,
        map: positionValid ? targetMap : null,
        instance: positionValid ? (target.in !== undefined ? target.in : character.in) : null,
        x: positionValid ? x : null,
        y: positionValid ? y : null
    };
}

function trioTravelDiagnosticsSnapshot(timestamp) {
    function read(object, key) { try { return object == null ? undefined : object[key]; } catch (_) { return undefined; } }
    function finite(value) { return typeof value === "number" && Number.isFinite(value) ? value : null; }
    function flag(value) { return typeof value === "boolean" ? value : null; }
    function mapName(value) { return typeof value === "string" ? value.slice(0, 80) : null; }
    function position(object, xKey, yKey) {
        if (!object || typeof object !== "object") return null;
        return { map: mapName(read(object, "map")), x: finite(read(object, xKey || "x")),
            y: finite(read(object, yKey || "y")) };
    }
    function age(value) {
        var at = finite(value), current = finite(timestamp);
        return at !== null && at > 0 && current !== null && current >= at ?
            Math.min(3600000, current - at) : null;
    }
    var route = typeof smart !== "undefined" && smart && typeof smart === "object" ? smart : null;
    var player = typeof character !== "undefined" && character && typeof character === "object" ? character : null;
    var plot = read(route, "plot");
    var next = Array.isArray(plot) ? read(plot, 0) : null;
    var waypoint = position(next);
    if (waypoint) {
        waypoint.town = flag(read(next, "town"));
        waypoint.transport = flag(read(next, "transport"));
    }
    var plotCount = Array.isArray(plot) ? finite(read(plot, "length")) : null;
    var town = read(read(player, "c"), "town");
    var retries = typeof travelRetryCount !== "undefined" ? finite(travelRetryCount) : null;
    var transporting = null;
    try { if (player && typeof is_transporting === "function") transporting = flag(is_transporting(player)); } catch (_) { }
    return {
        version: 1, observedAt: finite(timestamp),
        routeActive: typeof travelPromise !== "undefined" ? Boolean(travelPromise) : null,
        nativeMoving: flag(read(route, "moving")), nativeSearching: flag(read(route, "searching")),
        nativeFound: flag(read(route, "found")), characterMoving: flag(read(player, "moving")),
        transporting: transporting, town: town === undefined ? null : Boolean(town),
        destination: position(route), activeMoveGoal: position(player, "going_x", "going_y"),
        waypointCount: plotCount === null ? null : Math.max(0, Math.min(10000, Math.floor(plotCount))),
        nextWaypoint: waypoint,
        retries: retries === null ? null : Math.max(0, Math.min(100, Math.floor(retries))),
        retryBlocked: typeof travelRetryBlockedDestination !== "undefined" ? Boolean(travelRetryBlockedDestination) : null,
        attemptAgeMs: typeof lastTravelAttempt !== "undefined" ? age(lastTravelAttempt) : null,
        followerProgressAgeMs: typeof trioLeaderHandoffProgressAt !== "undefined" ? age(trioLeaderHandoffProgressAt) : null,
        followerSearchAgeMs: typeof trioLeaderHandoffSearchAt !== "undefined" ? age(trioLeaderHandoffSearchAt) : null
    };
}

function ownState() {

    var stateTime = now();
    var visitingDaisy = trioLeads && typeof monsterHuntRuntime !== "undefined" &&
        monsterHuntRuntime && monsterHuntRuntime.visit && typeof monsterHuntDaisy === "function";
    if (!cachedStateCourierItems || !cachedStateEquipment ||
        stateTime - cachedStateInventoryAt >= 3000) {
        cachedStateCourierItems = courierTransferManifest();
        cachedStateEquipment = equippedGearSnapshot();
        cachedStateInventoryAt = stateTime;
    }
    var courierItems = cachedStateCourierItems;
    var primary = configuredVitalityElixirName(), fallback = configuredVitalityFallbackElixirName();
    var manaPotion = trioManaPotion(), healthPotion = trioHealthPotion(), hpCount = 0, mpCount = 0, primaryCount = 0, fallbackCount = 0, tomes = 0;
    var items = character.items;
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (!item) continue;
        var qty = item.q || 1;
        if (item.name === healthPotion) hpCount += qty;
        if (item.name === manaPotion) mpCount += qty;
        if (item.name === primary) primaryCount += qty;
        if (fallback && item.name === fallback) fallbackCount += qty;
        if (item.name === "xptome") tomes += qty;
    }
    var vitalityNeed = vitalityElixirRestockNeeded(Math.max(0, primaryCount) + Math.max(0, fallbackCount));
    var needsPotions = potionMaintenanceNeeded(hpCount, mpCount);
    var nearlyFull = inventoryNearlyFull();
    var targetSnapshot = currentTargetSnapshot();
    var ownHome = typeof homeServerSyncOwnHome === "function" ? homeServerSyncOwnHome() : {
        key: character.home || null,
        region: null,
        id: null
    };
    return {
        name: character.name,
        runtimeMode: TRIO_RUNTIME_MODE,
        runtimeActive: true,
        runtimeHasUi: !TRIO_RUNTIME_HEADLESS,
        ctype: character.ctype,
        skin: character.skin,
        cx: character.cx || [],
        level: character.level,
        xp: character.xp || 0,
        max_xp: character.max_xp || 1,
        hp: character.hp,
        max_hp: character.max_hp,
        mp: character.mp,
        max_mp: character.max_mp,
        partyShare: (function () {
            try {
                var partyMember = parent && parent.party && parent.party[character.name];
                return partyMember && typeof partyMember.share === "number" ? partyMember.share : null;
            } catch (_) { return null; }
        })(),
        attack: character.attack || 1,
        heal: character.heal || 0,
        range: character.range || 0,
        mp_cost: character.mp_cost || 0,
        rip: !!character.rip,
        goldBonus: typeof trioGoldBonus === "function" ? trioGoldBonus() : 1,
        hpPotionCount: hpCount,
        mpPotionCount: mpCount,
        vitalityElixirCount: primaryCount,
        vitalityElixirFallbackName: fallback,
        vitalityElixirFallbackCount: fallbackCount,
        frequency: character.frequency || 1,
        armor: character.armor || 0,
        resistance: character.resistance || 0,
        apiercing: character.apiercing || 0,
        rpiercing: character.rpiercing || 0,
        crit: character.crit || 0,
        critdamage: character.critdamage || 0,
        damageType: role === "priest" || role === "mage" ? "magical" : "physical",
        serverRegion: server.region,
        serverId: server.id,
        homeServer: ownHome.key,
        homeServerRegion: ownHome.region,
        homeServerId: ownHome.id,
        map: character.map,
        instance: character.in,
        x: character.x,
        y: character.y,
        speed: character.speed,
        targets: character.targets || 0,
        dampenedUntil: character.s?.dampened ? (Number(character.s.dampened.ms) > 0 ?
            stateTime + Number(character.s.dampened.ms) : true) : undefined,
        setupComplete: setupComplete,
        readyForParty: readyForParty(),
        resting: typeof trioResting !== "undefined" && trioResting,
        partyLeader: character.party || (trioLeads ? CONFIG.leader : null),
        targetId: trioLeads || typeof trioPowerlevelCarries === "function" && trioPowerlevelCarries() ? leaderTargetId : null,
        targetType: trioLeads ? targetSnapshot.type : null,
        targetName: trioLeads ? targetSnapshot.name : null,
        targetHp: trioLeads ? targetSnapshot.hp : null,
        targetMaxHp: trioLeads ? targetSnapshot.max_hp : null,
        targetLevel: trioLeads ? targetSnapshot.level : null,
        targetLive: trioLeads ? targetSnapshot.live : false,
        targetPosition: trioLeads && targetSnapshot.map ? {
            id: targetSnapshot.id,
            type: targetSnapshot.type,
            map: targetSnapshot.map,
            instance: targetSnapshot.instance,
            x: targetSnapshot.x,
            y: targetSnapshot.y,
            updatedAt: stateTime
        } : null,
        selectedMonster: selectedMonster,
        monsterMode: trioLeads ? monsterMode : null,
        autoTargetGoal: trioLeads ? autoTargetGoal : null,
        bossFallbackMonster: trioLeads ? bossFallbackMonster : null,
        interruptBossTypes: trioLeads ? interruptBossTypes : null,
        bossInterruptActive: trioLeads ? (bossInterruptState ? bossInterruptState.type : null) : null,
        monsterHunt: typeof monsterHuntPublicState === "function" ? monsterHuntPublicState() : null,
        scriptPaused: scriptPaused,
        travelPlan: trioLeads ? regroupTravelPlan : null,
        impactSummary: typeof trioImpactSummary === "function" ? trioImpactSummary() : null,
        travelDiagnostics: trioTravelDiagnosticsSnapshot(stateTime),
        regroupAtTownId: regroupAtTownId,
        town: !!(character.c && character.c.town),
        destination: trioLeads && setupComplete && !maintenanceActive &&
            !scriptPaused && !character.rip && (visitingDaisy || coordinatedHuntDestination ||
            (!is_transporting(character) && !(character.c && character.c.town))) ? (function () {
                var destination = visitingDaisy ? monsterHuntDaisy() : coordinatedHuntDestination || (smart.moving ? {
                    map: smart.map,
                    x: smart.x,
                    y: smart.y,
                    instance: smart.instance !== undefined ? smart.instance :
                        (smart.in !== undefined ? smart.in : undefined),
                    z: smart.z
                } : null);
                if (!destination) return null;
                var snapshot = {
                    map: destination.map,
                    x: destination.x,
                    y: destination.y
                };
                if (smart.moving && smart.found && smart.map === destination.map &&
                    Array.isArray(smart.plot) &&
                    (!is_transporting(character) || smart.town || character.c?.town) && !trioCaveUnderway()) {
                    var route = [character.map], doors = [], approach = null;
                    for (var step of smart.plot) {
                        if (!step.transport) { approach = step.town ? null : step; continue; }
                        if (route.length >= 12 || route.includes(step.map) && route[route.length - 2] !== step.map || /^zone_/.test(step.map)) break;
                        doors.push([step.s || 0, approach?.x, approach?.y]);
                        approach = null;
                        route.push(step.map);
                    }
                    if (route.length > 1 && route[route.length - 1] === smart.map) {
                        snapshot.routeMaps = route;
                        snapshot.routeDoors = doors;
                        snapshot.routeRevision = route.join(">") + ":" + doors.map(d => d[0]).join(",");
                    }
                }
                if (destination.instance !== undefined) snapshot.instance = destination.instance;
                else if (destination.in !== undefined) snapshot.instance = destination.in;
                else if (destination.map === character.map && character.in !== undefined) {
                    snapshot.instance = character.in;
                }
                if (destination.z !== undefined && destination.z !== null) snapshot.z = destination.z;
                else if (destination.map === character.map) {
                    if (character.z !== undefined && character.z !== null) snapshot.z = character.z;
                    else if (character.in !== undefined) snapshot.z = character.in;
                }
                return snapshot;
            })() : null,
        travelId: CONFIG.synchronizedTravel && trioLeads ? coordinatedTravelId : null,
        updatedAt: stateTime,
        courier: {

            enabled: CONFIG.courierEnabled || nearlyFull,
            pickupExclusionsVersion: 1,
            travelBroomLevel: typeof travelBroomBestLevel === "function" ? travelBroomBestLevel() : null,
            available: (setupComplete || nearlyFull) && !maintenanceActive &&
                !scriptPaused && !character.rip,
            trigger: needsPotions || vitalityNeed > 0 || nearlyFull || items.some(trioSurplusPotion),
            potionTrigger: needsPotions,
            hpNeeded: courierPotionNeed(healthPotion, needsPotions, hpCount),
            hpItem: healthPotion,
            mpNeeded: courierPotionNeed(manaPotion, needsPotions, mpCount),
            mpItem: manaPotion,
            vitalityElixirName: primary,
            vitalityElixirCount: primaryCount,
            vitalityElixirFallbackName: fallback,
            vitalityElixirFallbackCount: fallbackCount,
            vitalityElixirRestockAt: Math.max(0, Math.floor(CONFIG.vitalityElixirRestockAt || 0)),
            vitalityElixirTarget: Math.max(
                Math.max(0, Math.floor(CONFIG.vitalityElixirRestockAt || 0)),
                Math.floor(CONFIG.vitalityElixirTarget || 0)
            ),
            boostersMissing: trioBoostersMissing(),
            elixirMissing: trioElixirMissing(),
            goldGloves: trioLeads && !character.items.concat(character.slots.gloves).some(function (item) { return item && item.name === "handofmidas"; }),
            tomeCount: tomes,
            tomeTarget: CONFIG.useTomes ? Math.max(0, Math.floor(CONFIG.xpTomeTarget || 0)) : 0,
            vitalityElixirTrigger: vitalityNeed > 0,
            vitalityElixirNeed: vitalityNeed,
            critical: criticallyLowOnPotions(),
            pickupCount: courierItems.length,
            pickupItems: courierItems,
            gearEquipped: sessionCourierEquips,
            autoEquipUpgrades: CONFIG.autoEquipCourierUpgrades,
            autoEquipEmptyItems: starterLoadout().map(function (spec) { return spec.name; })
                .concat(COMPOUND_ACCESSORIES.map(function (spec) { return spec.name; }))
                .concat(gearGuideNames()),
            preferredGear: gearGuidePreferences(),
            gearRequest: typeof trioGearUpgradeRequestForCharacter === "function" ?
                trioGearUpgradeRequestForCharacter() : null,
            freeSlots: typeof character.esize === "number" ? character.esize : 0
        },
        equipment: cachedStateEquipment,

        sessionOptions: trioLeads ? sessionOptionSnapshot() : null
    };
}

function invalidateTrioStateCache() {
    cachedStateCourierItems = null;
    cachedStateEquipment = null;
    cachedStateInventoryAt = 0;
    _freshTeamStatesCache = null;
    _freshTeamStatesCacheAt = 0;
}

function mergeVisiblePartyState(state, visible) {
    var fields = ["hp", "max_hp", "mp", "max_mp", "range", "attack", "frequency",
        "armor", "resistance", "apiercing", "rpiercing", "x", "y"];
    fields.forEach(function (field) {
        if (Object.prototype.hasOwnProperty.call(visible, field) && visible[field] !== undefined) {
            state[field] = visible[field];
        }
    });
    if (Object.prototype.hasOwnProperty.call(visible, "heal") && typeof visible.heal === "number") {
        state.heal = visible.heal;
    }
    if (Object.prototype.hasOwnProperty.call(visible, "rip")) state.rip = !!visible.rip;
    if (Object.prototype.hasOwnProperty.call(visible, "map") && visible.map !== undefined) {
        state.map = visible.map;
    }
    if (Object.prototype.hasOwnProperty.call(visible, "in") && visible.in !== undefined) {
        state.instance = visible.in;
    }
}

function rememberState(state) {
    if (!state || !isTeammate(state.name)) return;
    if (!Number.isFinite(state.updatedAt) || state.updatedAt <= 0 || state.updatedAt > now() + 1000) return;
    var previous = teamState[state.name];
    if (previous && previous.updatedAt && state.updatedAt < previous.updatedAt) return;
    teamState[state.name] = state;
    _dashboardDirty = true;
}

function freshTeamStates() {
    var timestamp = now();
    if (_freshTeamStatesCache && timestamp - _freshTeamStatesCacheAt < TRIO_STATE_CACHE_MS) {
        return _freshTeamStatesCache;
    }

    var states = [];
    var currentTime = timestamp;

    rememberState(ownState());
    TEAM.forEach(function (name) {
        if (name !== character.name) {
            var stored = get(teamStateKey(name));
            if (stored && stored.name === name) rememberState(stored);
        }
        var state = teamState[name];
        var visible = trioVisiblePlayer(name);
        if (state && visible) {
            mergeVisiblePartyState(state, visible);
        }
        if (state && currentTime - state.updatedAt <= CONFIG.teammateTimeoutMs) {
            states.push(state);
        }
    });

    _freshTeamStatesCache = states;
    _freshTeamStatesCacheAt = timestamp;
    return states;
}

var warriorStateSeen = null;

/** The Warrior's published state, or null while it is still the text that was read last time: most calls come between two of his updates. */
function newWarriorState(known) {
    var storage = alStorageArea(), raw = null;
    try { raw = storage && storage.getItem(WARRIOR_STATE_KEY); } catch (_) { }
    if (known && raw && raw === warriorStateSeen) return null;
    warriorStateSeen = raw;
    return get(WARRIOR_STATE_KEY);
}

function freshWarriorState() {
    var timestamp = now();
    function heartbeatTime(state) {
        var updatedAt = state && state.updatedAt;
        if (!state || state.name !== CONFIG.leader || typeof updatedAt !== "number" ||
            !Number.isFinite(updatedAt) || updatedAt <= 0 || updatedAt > timestamp ||
            timestamp - updatedAt > CONFIG.teammateTimeoutMs) return null;
        return updatedAt;
    }

    var leader = teamState[CONFIG.leader];
    var leaderTime = heartbeatTime(leader);
    var storedLeader = newWarriorState(leaderTime !== null);
    var storedTime = heartbeatTime(storedLeader);
    if (storedTime !== null && (leaderTime === null || storedTime > leaderTime)) {
        leader = storedLeader;
        leaderTime = storedTime;
        teamState[CONFIG.leader] = leader;
        _freshTeamStatesCache = null;
        _freshTeamStatesCacheAt = 0;
        _dashboardDirty = true;
    }
    return leaderTime === null ? null : leader;
}

var trioLastFullAt = 0;

/** Only suppress redundant idle writes between full heartbeats. Movement, combat and inventory changes always go out immediately. */
function publishOwnState(state) {
    state = state || ownState();
    rememberState(state);

    var key = teamStateKey(character.name);
    var travel = state.travelDiagnostics;
    var idle = !state.targetLive && !state.targetPosition && !state.destination && !state.town &&
        !(travel && (travel.characterMoving || travel.nativeMoving || travel.routeActive || travel.transporting));
    var signature = idle ? JSON.stringify({
        ...state, updatedAt: 0, travelDiagnostics: travel && {
            ...travel, observedAt: 0, attemptAgeMs: 0, followerProgressAgeMs: 0, followerSearchAgeMs: 0
        }
    }) : null;
    if (signature && signature === _lastPublishedStateJSON && state.updatedAt >= trioLastFullAt &&
        state.updatedAt - trioLastFullAt < 1000) return;
    if (set(key, state) === false) return;
    _lastPublishedStateJSON = signature;
    trioLastFullAt = state.updatedAt;
}
