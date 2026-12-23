var rogueTooFarStrikes = 0;

var rogueTooFarAt = 0;

var rogueTooFarTotal = 0;

var rogueTooFarLoggedAt = 0;

/** range: how close the Rogue attacks from and where it stands */
function rogueOwnRange() {
    return Math.max(10, rogueNumber(character.range, 15));
}

function rogueCoord(entity, axis) {
    var real = entity["real_" + axis];
    return typeof real === "number" ? real : rogueNumber(entity[axis], 0);
}

/** True for a few seconds after the server answered "too_far". */
function rogueTooFarActive() {
    return rogueTooFarAt > 0 && now() - rogueTooFarAt < ROGUE_CONFIG.combat.tooFarMemoryMs;
}

/** Farthest (edge to edge, like the game's distance()) distance an attack is sent from. */
function rogueAttackReach() {
    var c = ROGUE_CONFIG.combat;
    return Math.max(3, rogueOwnRange() * (rogueTooFarActive() ? c.tooFarReachFraction : c.attackFraction));
}

/** Distance the Rogue closes in to when a crab is out of reach; always inside the attack reach. */
function rogueStandDistance() {
    var c = ROGUE_CONFIG.combat;
    var stand = rogueOwnRange() * (rogueTooFarActive() ? c.tooFarStandFraction : c.approachFraction);
    return Math.max(0, Math.min(stand, rogueAttackReach() - 1));
}

/** The server refused an attack with "too_far" (sentDistance = what the client measured when it sent it). */
function rogueNoteTooFar(sentDistance) {
    var t = now();
    rogueTooFarStrikes++;
    rogueTooFarTotal++;
    rogueTooFarAt = t;
    if (t - rogueTooFarLoggedAt < 30000) return;
    rogueTooFarLoggedAt = t;
    game_log("Rogue: the server said 'too far' although the client measured " + (Math.round(rogueNumber(sentDistance, 0) * 10) / 10) + " px (range " + rogueOwnRange() +
        "); closing in to " + (Math.round(rogueAttackReach() * 10) / 10) + " px. " + rogueTooFarTotal + " so far.", "orange");
}

/** Watches one attack: an answer of "too_far" tightens the range, an accepted attack ends the "in a row" count. */
function rogueWatchAttack(request, sentDistance) {
    if (!request || typeof request.then !== "function") return;
    request.then(function () {
        rogueTooFarStrikes = 0;
    }, function (error) {
        try {
            if (error && error.reason === "too_far") rogueNoteTooFar(sentDistance);
        } catch (_) { }
    });
}

/** True after combat.tooFarResyncAfter "too_far" answers in a row: the caller walks onto the target every step, which also gives the server a fresh position of the character. */
function rogueTooFarResync() {
    return rogueTooFarActive() && rogueTooFarStrikes >= ROGUE_CONFIG.combat.tooFarResyncAfter;
}
