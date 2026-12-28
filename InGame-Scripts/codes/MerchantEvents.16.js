(function checkMerchantEventModules() {
    var required = [
        [83, "MerchantServices", "runAnniversaryServices"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant event parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function statusSnapshot() {
    return {
        craftSafety: safeCraftState,
        name: character.name,
        phase: mrt.escapePromise ? "Escaping" : mrt.phase,
        serverRegion: server.region,
        serverId: server.id,
        map: character.map,
        x: Math.round(character.x),
        y: Math.round(character.y),
        hp: character.hp,
        mp: character.mp,
        gold: character.gold,
        craftingFund: { balance: Math.max(0, character.gold - MERCHANT_CONFIG.production.reserveGold), received: 0, saleFunding: 0,
            materials: craftLedger.materials, fees: craftLedger.fees, pending: craftLedger.pending },
        level: character.level,
        freeSlots: freeSlots(),
        stand: character.stand || false,
        busy: mrt.busy,
        gathering: mrt.gatheringActive,
        courierPhase: mrt.courierPhase,
        courierMember: mrt.courierCurrentMember,
        updatedAt: now()
    };
}

function publishState() {
    var snapshot = statusSnapshot();
    set(MERCHANT_CONFIG.statePrefix, snapshot);

    set(MERCHANT_STATE_V3_KEY, Object.assign({ version: 3 }, snapshot));
    publishCourierState(mrt.courierPhase, mrt.courierCurrentMember);
}

function merchant_status() { show_json(statusSnapshot()); }

function merchant_bank_now() {
    mrt.forceBank = true;
    merchantActivity("banking", "Bank run queued from the console.", "info");
}

function enqueuePendingDelivery(delivery) {
    if (!delivery || !isTrusted(delivery.receiver)) return false;
    var normalized;
    if (delivery.gold !== undefined) {
        var gold = Math.max(0, Math.floor(Number(delivery.gold) || 0));
        if (!gold) return false;
        normalized = { receiver: delivery.receiver, gold: gold };
    } else {
        if (!MERCHANT_CONFIG.supplies.allowedItems[delivery.item]) return false;
        var quantity = Math.max(1, Math.floor(Number(delivery.quantity) || 1));
        normalized = { receiver: delivery.receiver, item: delivery.item, quantity: quantity };
    }
    mrt.pendingDeliveries.push(normalized);
    mrt.pendingDelivery = mrt.pendingDeliveries[0];
    return true;
}

function dequeuePendingDelivery() {
    var delivery = mrt.pendingDeliveries.shift() || null;
    mrt.pendingDelivery = mrt.pendingDeliveries[0] || null;
    return delivery;
}

function merchant_send(receiver, item, qty) {
    if (!enqueuePendingDelivery({ receiver: receiver, item: item, quantity: qty })) return false;
    merchantActivity("supplies", "Queued console delivery: " + (qty || 1) + " × " + item +
        " to " + receiver + ".", "info");
    return true;
}

function merchant_v2_status() { merchant_status(); }

function merchant_v2_service() { requestCourierTrip(); return true; }

function merchant_v2_bank() { merchant_bank_now(); return true; }

function merchant_v2_send(receiver, item, qty) { return merchant_send(receiver, item, qty); }

function on_party_invite(name) {
    if (isTrusted(name) && !trioCaveUnderway()) accept_party_invite(name);
}

function on_party_request(name) {
    if (isTrusted(name)) accept_party_request(name);
}

var merchantPartyLeftAt = 0;
/** The cave takes three, so he leaves the party while the Trio gathers for it. Called by the main loop, also while he is busy. */
function merchantLeavesForCave() {
    if (!character.party || now() - merchantPartyLeftAt < 5000 || !trioCaveUnderway()) return;
    merchantPartyLeftAt = now();
    Promise.resolve(leave_party()).catch(function () { });
}
