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

async function doDonation() {
    setMerchantStep("Visiting Lost and Found to donate gold");
    if (!MERCHANT_CONFIG.donation.enabled) return;
    if (character.gold < MERCHANT_CONFIG.donation.goldThreshold) return;
    if (now() - mrt.lastDonation < 60000) return;

    var dest = find_npc("lostandfound");
    if (!dest) return;
    merchantCheckpoint();
    await merchantGoNpc(dest, "lostandfound");

    try {
        var goldBefore = character.gold;
        var amount = Math.min(MERCHANT_CONFIG.donation.donateAmount, character.gold);
        var result;
        if (typeof donate_gold === "function") result = await Promise.resolve(donate_gold(amount));
        else if (typeof donate === "function") result = await Promise.resolve(donate(amount));
        else result = await merchantDeferredSocket("donate", { gold: amount }, "donate");
        if (result && (result.failed || result.success === false)) throw result;
        await sleep(500);
        mrt.lastDonation = now();
        if (character.gold >= goldBefore || goldBefore - character.gold < amount) {
            game_log("Donation may have failed — gold did not decrease.", "orange");
            return;
        }
        game_log("Donated " + amount + " gold for XP.", "#FFD700");
        merchantActivity("donation", "Donated " + amount.toLocaleString() +
            " gold for XP.", "success");
    } catch (e) {
        logError("Donation", e);
    }
}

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

merchantInterval(function () {
    if (character.party && trioCaveUnderway()) leave_party();
}, 5000);
