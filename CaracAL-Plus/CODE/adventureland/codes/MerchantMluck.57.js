var _merchantVisibleEntitiesCache = null;

var _merchantVisibleEntitiesCacheAt = 0;

var MERCHANT_ENTITY_CACHE_MS = 250;

var merchantMluckAttempts = Object.create(null);

var MERCHANT_MLUCK_LAST_PATROL_KEY = alStorageKey(MERCHANT_CONFIG.merchant, "MerchantMluck", "lastPatrol");

function merchantMluckGuardMs() {
    return Math.max(5000, Number(MERCHANT_CONFIG.mluck.recastGuardMs) || 90000);
}

function merchantVisibleEntities() {
    var timestamp = now();
    if (_merchantVisibleEntitiesCache && timestamp - _merchantVisibleEntitiesCacheAt < MERCHANT_ENTITY_CACHE_MS) {
        return _merchantVisibleEntitiesCache;
    }

    var entities = (typeof parent !== "undefined" && parent.entities) ? parent.entities : {};
    var snapshot = [];
    for (var id in entities) {
        var entity = entities[id];
        if (!entity) continue;
        snapshot.push(entity);
    }
    _merchantVisibleEntitiesCache = snapshot;
    _merchantVisibleEntitiesCacheAt = timestamp;
    return snapshot;
}

/** A Trio member for Mluck purposes: the fixed three, or the Rogue while it runs in trio mode (merchantTrioActiveTeam, MerchantTrioKeys.81.js). */
function merchantMluckIsTrioName(name) {
    return MERCHANT_TEAM.indexOf(name) !== -1 || merchantTrioActiveTeam().indexOf(name) !== -1;
}

function bestMluckTarget(includeStrangers) {
    var best = null;
    var bestRemaining = Infinity;

    function consider(player) {
        if (!merchantMluckTargetReady(player, true)) return false;
        var buff = player.s && player.s.mluck;
        var remaining = buff ? Math.max(0, Number(buff.ms) || 0) : 0;
        if (remaining < bestRemaining || !best) {
            best = player;
            bestRemaining = remaining;
        }
        return remaining === 0;
    }

    if (consider(character)) return best;
    var team = merchantTrioActiveTeam();
    for (var i = 0; i < team.length; i++) {
        var player = get_player(team[i]);
        if (player && consider(player)) return best;
    }
    if (includeStrangers || MERCHANT_CONFIG.mluck.mluckStrangers) {
        var entities = merchantVisibleEntities();
        for (var j = 0; j < entities.length; j++) {
            var ent = entities[j];
            if (ent.type === "character" && !ent.npc && !ent.rip && consider(ent)) break;
        }
    }
    return best;
}

function bestMluckVisitorTarget(includeTeam, ignoreExistingBuff, skipTravelSeen) {
    if (!MERCHANT_CONFIG.mluck.mluckStrangers && !ignoreExistingBuff) return null;
    var best = null;
    var bestRemaining = Infinity;
    var entities = merchantVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var player = entities[i];
        if (!player || player.type !== "character" || player.npc || player.rip ||
            player.name === character.name || (!includeTeam && merchantMluckIsTrioName(player.name))) continue;
        if (skipTravelSeen && player.name && merchantTravelMluckSeen[player.name]) continue;
        if (!merchantMluckTargetReady(player, ignoreExistingBuff)) continue;
        var buff = player.s && player.s.mluck;
        var remaining = buff ? Math.max(0, Number(buff.ms) || 0) : 0;
        if (!best || remaining < bestRemaining) {
            best = player;
            bestRemaining = remaining;
            if (!remaining) break;
        }
    }
    return best;
}

function recordMluckCast(target) {
    if (!target || target.name === character.name) return;
    if (merchantMluckIsTrioName(target.name)) mrt.sessionMluckTrio++;
    else mrt.sessionMluckOther++;
}

async function castMluck(includeStrangers) {
    if (MERCHANT_CONFIG.mluck.enabled === false) return false;
    if (!skillOk("mluck")) return false;
    var target = bestMluckTarget(includeStrangers === true);

    if (!target) return false;

    return await castMluckOnTarget(target, true);
}

async function castMluckOnTarget(player, ignoreExistingBuff) {
    if (MERCHANT_CONFIG.mluck.enabled === false || !merchantMluckTargetReady(player, ignoreExistingBuff) ||
        !skillOk("mluck")) return false;
    try {
        if (!merchantMluckTargetReady(player, ignoreExistingBuff) || !skillOk("mluck")) return false;
        var timestamp = now();
        Object.keys(merchantMluckAttempts).forEach(function (key) {
            if (timestamp - merchantMluckAttempts[key] >= merchantMluckGuardMs()) delete merchantMluckAttempts[key];
        });
        merchantMluckAttempts[player.name || player.id] = timestamp;
        var result = await use_skill("mluck", player);
        if (result && (result.failed || result.success === false || result.ok === false)) return false;
        recordMluckCast(player);
        return true;
    } catch (error) {
        logError("mluck on " + (player.name || "target"), error, "courier");
        return false;
    }
}

function merchantMluckPatrolTargets(seen) {
    var targets = [];
    var entities = merchantVisibleEntities();
    for (var i = 0; i < entities.length; i++) {
        var player = entities[i];
        var key = player && (player.name || player.id);
        if (!player || player.type !== "character" || player.npc || player.rip ||
            player.name === character.name || (key && seen[key])) continue;

        if (merchantMluckTargetReady(player, true)) targets.push(player);
    }
    return targets;
}

async function castMluckOnPatrolTargets(seen) {
    if (merchantMluckCastBusy || MERCHANT_CONFIG.mluck.enabled === false) return 0;
    if (!skillOk("mluck")) return 0;
    var targets = merchantMluckPatrolTargets(seen);
    if (!targets.length) return 0;
    merchantMluckCastBusy = true;
    var castCount = 0;
    try {
        for (var i = 0; i < targets.length; i++) {
            merchantCheckpoint();

            if (!skillOk("mluck")) break;
            var target = targets[i];
            if (await castMluckOnTarget(target, true)) {
                var key = target.name || target.id;
                if (key) seen[key] = now();
                castCount++;
            }
        }
    } finally {
        merchantMluckCastBusy = false;
    }
    return castCount;
}

function merchantOpportunisticMluck() {
    if (mrt.mluckPatrolActive || merchantMluckCastBusy || MERCHANT_CONFIG.mluck.enabled === false || character.rip) return;

    if (!skillOk("mluck")) return;
    var target = bestMluckTarget(true);
    if (!target) return;

    merchantMluckCastBusy = true;
    Promise.resolve(castMluckOnTarget(target, true)).then(function () {
    }, function (error) {
        logError("opportunistic mluck", error, "mluck");
    }).then(function () {
        merchantMluckCastBusy = false;
    });
}

async function castMluckOnCourierTeam() {
    if (MERCHANT_CONFIG.mluck.enabled === false) return false;
    var cast = false;
    var team = merchantTrioActiveTeam();
    for (var i = 0; i < team.length; i++) {
        var player = get_player(team[i]);
        if (await castMluckOnTarget(player, true)) cast = true;
    }
    return cast;
}

function merchantMluckPatrolPoint(pack, mapName) {
    if (!pack) return null;
    var boundary = pack.boundary;
    if (Array.isArray(boundary) && boundary.length >= 4) {
        var x1 = Number(boundary[0]), y1 = Number(boundary[1]);
        var x2 = Number(boundary[2]), y2 = Number(boundary[3]);
        if (Number.isFinite(x1) && Number.isFinite(y1) &&
            Number.isFinite(x2) && Number.isFinite(y2)) {
            return { map: mapName, x: (x1 + x2) / 2, y: (y1 + y2) / 2,
                label: String(pack.type || "area") };
        }
    }
    if (Array.isArray(pack.position) && pack.position.length >= 2) {
        var px = Number(pack.position[0]), py = Number(pack.position[1]);
        if (Number.isFinite(px) && Number.isFinite(py)) {
            return { map: mapName, x: px, y: py, label: String(pack.type || "area") };
        }
    }
    return null;
}

function merchantMluckPatrolWaypoints() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol;
    var mapName = patrol && patrol.map || "main";

    if (patrol && Array.isArray(patrol.waypoints)) {
        var configured = [];
        patrol.waypoints.forEach(function (point, index) {
            if (!point || typeof point !== "object") return;
            var action = String(point.action || point.type || point.to || "").toLowerCase();
            if (action === "town" || point.town === true) {
                configured.push({
                    action: "town",
                    label: String(point.label || "Town")
                });
                return;
            }
            var x = Number(point.x), y = Number(point.y);
            if (!Number.isFinite(x) || !Number.isFinite(y)) return;
            configured.push({
                map: String(point.map || mapName),
                x: x,
                y: y,
                label: String(point.label || ("Waypoint " + (index + 1)))
            });
        });
        return configured;
    }

    var mapData = G.maps && G.maps[mapName];
    if (!mapData || !Array.isArray(mapData.monsters)) return [];
    var targetTypes = Array.isArray(patrol.targetTypes) ? patrol.targetTypes : [];
    var points = [];
    mapData.monsters.forEach(function (pack) {
        if (!pack || !pack.type || targetTypes.indexOf(pack.type) === -1 || pack.count === 0) return;
        var point = merchantMluckPatrolPoint(pack, mapName);
        if (!point) return;

        var duplicate = points.some(function (existing) {
            return existing.x === point.x && existing.y === point.y && existing.map === point.map;
        });
        if (!duplicate) points.push(point);
    });

    var ordered = [];
    var cursor = { x: Number(character.x) || 0, y: Number(character.y) || 0 };
    while (points.length) {
        var bestIndex = 0;
        var bestDistance = Infinity;
        for (var i = 0; i < points.length; i++) {
            var dx = points[i].x - cursor.x, dy = points[i].y - cursor.y;
            var d = dx * dx + dy * dy;
            if (d < bestDistance) { bestDistance = d; bestIndex = i; }
        }
        var next = points.splice(bestIndex, 1)[0];
        ordered.push(next);
        cursor = next;
    }
    return ordered;
}

/** Milliseconds between luck patrols, from the minutes in the settings (1 minute to 1 day, normally 45). */
function merchantMluckPatrolEveryMs(patrol) {
    var minutes = Number(patrol && patrol.everyMinutes);
    return (minutes > 0 ? Math.max(1, Math.min(1440, minutes)) : 45) * 60000;
}

/** True when enough time passed since the last luck patrol. The time is stored, so a server change does not restart the wait. */
function merchantMluckPatrolDue(patrol) {
    var last = alStorageRead(MERCHANT_MLUCK_LAST_PATROL_KEY, null);
    var at = Number(last && last.at) || 0;
    return at > now() || now() - at >= merchantMluckPatrolEveryMs(patrol);
}

function merchantMluckPatrolNeeded() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol;
    var forced = !!mrt.forceMluckPatrol;
    if (MERCHANT_CONFIG.mluck.enabled === false || !patrol || !patrol.enabled ||
        character.rip || (character.in && character.in !== character.map) || (!forced && character.map !== (patrol.map || "main")) ||
        mrt.courierTripId || mrt.gatheringActive || gatheringChannel() || hasQueue() ||
        (!forced && !merchantMluckPatrolDue(patrol))) return false;
    return merchantMluckPatrolWaypoints().length > 0;
}

async function runMluckPatrol() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol;
    var waypoints = merchantMluckPatrolWaypoints();
    if (!patrol || !waypoints.length) return;
    mrt.mluckPatrolActive = true;
    var patrolSeen = {};
    merchantActivity("system", "Starting Merchant's Luck patrol through " +
        waypoints.length + " configured Mainland route actions.", "info");
    try {
        if (character.map !== (patrol.map || "main")) {

            await merchantGo("town", { useTown: true });
        }
        var lastActionWasTown = false;
        for (var i = 0; i < waypoints.length; i++) {
            var point = waypoints[i];
            merchantCheckpoint();
            setMerchantStep("Mluck patrol: " + point.label);
            if (point.action === "town") {
                setMerchantStep("Mluck patrol: " + point.label);
                await merchantGo("town", { useTown: true });
                lastActionWasTown = true;
                continue;
            }
            lastActionWasTown = false;
            try {
                await merchantGo(point, { useTown: false, mluckPatrolSeen: patrolSeen });
            } catch (error) {
                if (error && error.merchantInterrupted) throw error;
                logError("Mluck patrol at " + point.label, error, "system");
                continue;
            }

            var dwellUntil = now() + Math.max(1000, Number(patrol.dwellMs) || 7000);
            while (now() < dwellUntil) {
                merchantCheckpoint();
                setMerchantStep("Mluck patrol: " + point.label + " — scanning nearby players");
                var castCount = await castMluckOnPatrolTargets(patrolSeen);
                if (castCount) {
                    merchantActivity("mluck", "Patrol cast Merchant's Luck on " + castCount +
                        " nearby player" + (castCount === 1 ? "" : "s") + " at " + point.label + ".", "success");
                }

                if (!merchantMluckPatrolTargets(patrolSeen).length) break;
                await sleep(250);
            }
        }
        if (patrol.returnToTown !== false && !lastActionWasTown) {
            merchantCheckpoint();
            setMerchantStep("Returning to town after Mluck patrol");
            await merchantGo("town", { useTown: true });
        }
    } finally {
        mrt.mluckPatrolActive = false;
        alStorageWrite(MERCHANT_MLUCK_LAST_PATROL_KEY, { at: now() });
    }
}

function merchantMluckTargetReady(player, ignoreExistingBuff) {
    if (!player || player.rip) return false;
    var key = player.name || player.id;
    if (!key) return false;
    if (Object.prototype.hasOwnProperty.call(merchantMluckAttempts, key)) {
        var elapsed = now() - merchantMluckAttempts[key];
        if (elapsed < 0 || elapsed < merchantMluckGuardMs()) return false;
    }

    if (player.map && character.map && player.map !== character.map) return false;
    if (player.in && player.in !== character.in) return false;

    if (player !== character && player.visible === false) return false;
    var inRange = typeof is_in_range === "function" && is_in_range(player, "mluck");
    if (!inRange) {
        var range = G.skills.mluck ? G.skills.mluck.range : 320;
        if (distance(character, player) > range) return false;
    }

    var buff = player.s && player.s.mluck;
    var remaining = buff ? Math.max(0, Number(buff.ms) || 0) : 0;

    if (buff && buff.strong && buff.f !== character.name) return false;
    if (ignoreExistingBuff) {
        if (!buff) return true;

        var baseDuration = merchantMluckBaseDurationMs();
        var guardMs = Math.max(0, Number(MERCHANT_CONFIG.mluck.recastGuardMs) || 90 * 1000);
        return remaining <= baseDuration - guardMs;
    }

    return !buff || remaining < MERCHANT_CONFIG.mluck.refreshBelowMs;
}

function merchantMluckBaseDurationMs() {

    var condition = G.conditions && G.conditions.mluck;
    var duration = condition && Number(condition.duration);
    return Number.isFinite(duration) && duration > 0 ? duration : 60 * 60 * 1000;
}
