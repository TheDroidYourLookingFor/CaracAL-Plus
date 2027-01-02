(function checkMerchantCourierModules() {
    var required = [
        [65, "MerchantCourierRequests", "courierTripNeeded"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Merchant courier parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function lootChests() {
    if (!MERCHANT_CONFIG.lootNearbyChests || mrt.courierTripId || mrt.phase === "Courier trip" || mrt.courierPhase !== "idle") return;

    var chests = parent.chests;
    if (!chests || typeof chests !== "object") return;
    var hasChests = false;
    for (var _cid in chests) { hasChests = true; break; }
    if (!hasChests) return;
    if (freeSlots() <= 2) return;
    loot();
}

var COURIER_RECEIPTS = 30;
var courierReceipts = null;

/** Notes what became of a transfer, for the Deliver window. The last thirty are kept and saved with the next one that has an end. */
function courierReceipt(status, receiver, what, quantity, asked, slot, reason) {
    var key = alStorageKey(character.name, "MerchantCourier", "receipts");
    if (!courierReceipts) courierReceipts = (get(key) || []).slice(0, COURIER_RECEIPTS);
    courierReceipts.unshift({ at: now(), to: receiver, what: what, q: quantity, asked: asked, slot: slot, status: status, reason: reason ? String(reason).slice(0, 80) : undefined });
    courierReceipts.length = Math.min(courierReceipts.length, COURIER_RECEIPTS);
    set(key, courierReceipts);
}

/** How much of exactly this item he carries: the same name, level, stat, title and jar. */
function courierCarried(signature, data) {
    return character.items.reduce(function (sum, item) {
        return sum + (item && courierItemSignature(item) === signature && (item.data || null) === data ? item.q || 1 : 0);
    }, 0);
}

/**
 * Sends one stack and says how much really left. The server's answer counts when it names this receiver, this item and an amount. Without such an answer
 * (lost, late, or one that belongs to an earlier order) only the missing pieces in his own bag count: loot, a deposit or a potion he drinks is no proof.
 * Null means nobody can say. Then nothing is sent again in this visit: what the receiver reports next decides.
 */
async function courierSend(receiver, slot, quantity, label, owner) {
    var item = character.items[slot], signature = courierItemSignature(item), data = item.data || null, before = courierCarried(signature, data);
    var wait = Math.max(2000, Math.min(10000, Number(MERCHANT_CONFIG.courier.pickupWaitMs) || 5000)), until = now() + wait, answer, failure, answered = false;
    var what = item.name + (itemLevel(item) ? " +" + itemLevel(item) : "");
    Promise.resolve(send_item(receiver, slot, quantity)).then(function (result) { answered = true; answer = result; }, function (error) { answered = true; failure = error || new Error("refused"); });
    while (!answered && now() < until) {
        await merchantOperationAwait(sleep(40), owner);
        if (before - courierCarried(signature, data) >= quantity) break;
    }
    if (!failure) {
        try { merchantRequireSuccess(answer, label); } catch (error) { failure = error; }
    }
    if (failure) {
        courierReceipt("refused", receiver, what, 0, quantity, slot, errMsg(failure.response || failure));
        throw failure;
    }
    var named = answer && answer.response === "item_sent" && answer.name === receiver && answer.item === item.name ? Number(answer.q) : 0;
    while (!(named > 0) && before - courierCarried(signature, data) < quantity && now() < until) await merchantOperationAwait(sleep(100), owner);
    var sent = named > 0 ? Math.min(named, quantity) : Math.min(quantity, Math.max(0, before - courierCarried(signature, data)));
    if (!(named > 0) && sent < quantity) {
        courierReceipt("uncertain", receiver, what, sent, quantity, slot, "no answer that names this transfer");
        merchantActivity("courier", label + ": nobody confirmed it, so it stays open until " + receiver + " reports his bag.", "warning");
        return null;
    }
    courierReceipt(sent < quantity ? "partial" : "confirmed", receiver, what, sent, quantity, slot);
    return sent;
}

/** Sends gold. True when the server names the receiver, or when that much gold is gone. */
async function courierSendGold(receiver, gold, owner) {
    var before = character.gold, until = now() + 5000;
    var answer = await merchantAwait("Gold transfer to " + receiver, Promise.race([send_gold(receiver, gold), sleep(5000)]), owner);
    var sure = !!(answer && answer.response === "gold_sent" && answer.name === receiver);
    while (!sure && !(sure = before - character.gold >= gold) && now() < until) await merchantOperationAwait(sleep(100), owner);
    courierReceipt(sure ? "confirmed" : "uncertain", receiver, "gold", sure ? gold : 0, gold, null);
    return sure;
}

async function deliverSupply(request) {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    if (!MERCHANT_CONFIG.supplies.enabled) return;
    setMerchantStep("Delivering " + (request.item || "gold") + " to " + request.receiver);
    var receiver = request.receiver;
    if (!isTrusted(receiver)) return;

    if (request.gold) {
        var gold = Math.min(
            Math.max(0, Math.floor(request.gold)),
            MERCHANT_CONFIG.supplies.maximumGoldPerRequest,
            Math.max(0, character.gold - MERCHANT_CONFIG.supplies.reserveGold)
        );
        if (!gold) return;
        if (!get_player(receiver)) {
            var state = get(MERCHANT_CONFIG.statePrefix);

            if (!state) throw new Error(receiver + " not visible");
        }
        var target = get_player(receiver);
        if (!target || distance(character, target) > 400) {
            throw new Error(receiver + " not in range for gold transfer");
        }
        merchantOperationCheckpoint(operationOwner);
        if (!await courierSendGold(receiver, gold, operationOwner)) return;
        merchantActivity("supplies", "Sent " + gold.toLocaleString() + " gold to " + receiver + ".", "success");
        return;
    }
    merchantOperationCheckpoint(operationOwner);

    if (!MERCHANT_CONFIG.supplies.allowedItems[request.item]) return;
    var qty = Math.min(
        Math.max(1, Math.floor(request.quantity || 1)),
        MERCHANT_CONFIG.supplies.maximumPerRequest
    );

    if (MERCHANT_CONFIG.supplies.buyMissingPotions &&
        (request.item === "hpot0" || request.item === "mpot0" ||
            request.item === "hpot1" || request.item === "mpot1")) {
        var reserve = merchantSupplyReserve(request.item);
        var missing = Math.max(0, qty + reserve - merchantTotalItemQuantity(request.item));
        if (missing) {
            var cost = (G.items[request.item].g || 0) * missing;
            if (character.gold - cost >= MERCHANT_CONFIG.supplies.reserveGold) {
                merchantOperationCheckpoint(operationOwner);
                await merchantOperationAwait(merchantGoNpc(find_npc("fancypots"), "fancypots"), operationOwner);
                merchantOperationCheckpoint(operationOwner);
                merchantOperationCheckpoint(operationOwner);
                await merchantAwait("Supply purchase of " + request.item, buy(request.item, missing), operationOwner);
                merchantOperationCheckpoint(operationOwner);
            }
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);

    var receiverEntity = get_player(receiver);
    if (!receiverEntity || distance(character, receiverEntity) > 400) {
        throw new Error(receiver + " not in range for item delivery");
    }

    var reserve = merchantSupplyReserve(request.item);
    var totalAvailable = Math.max(0, merchantTotalItemQuantity(request.item) - reserve);
    var deliverable = Math.min(qty, totalAvailable);
    if (deliverable <= 0) throw new Error("No " + request.item + " available above merchant reserve");

    var slots = merchantSupplyStacks(request.item);
    if (!slots.length) throw new Error("No " + request.item + " available");
    var remaining = deliverable;
    var sentQty = 0;
    for (var s = 0; s < slots.length && remaining > 0; s++) {
        var idx = slots[s];
        var stack = character.items[idx];
        if (!stack || stack.name !== request.item || stack.l || stack.b) continue;
        var stackQty = Math.min(remaining, itemQty(stack));
        if (stackQty <= 0) continue;
        merchantOperationCheckpoint(operationOwner);
        var sent = await courierSend(receiver, idx, stackQty, "Item transfer of " + request.item + " to " + receiver, operationOwner);
        if (sent === null) break;
        sentQty += sent;
        remaining -= sent;
    }
    merchantOperationCheckpoint(operationOwner);
    if (!sentQty) throw new Error("No " + request.item + " available above merchant reserve");
    game_log("Delivered " + request.item + " to " + receiver, "green");
    merchantActivity("supplies", "Delivered " + sentQty + " × " + request.item + " to " + receiver + ".", "success");
}

function courierShoppingPlan(requests) {
    var totals = combinedPotionNeeds(requests);
    var potionRefillRequested = requests.some(function (request) {
        return courierPotionNeedForVisit(request, "hpot0") > 0 ||
            courierPotionNeedForVisit(request, "mpot0") > 0;
    });
    var onHandHp = Math.max(0, quantity("hpot0"));
    var onHandMp = Math.max(0, quantity("mpot0"));
    var desiredHp = Math.max(0, totals.hpot0 - onHandHp);
    var desiredMp = Math.max(0, totals.mpot0 - onHandMp);

    var hpPrice = (G.items.hpot0 && G.items.hpot0.g) || 0;
    var mpPrice = (G.items.mpot0 && G.items.mpot0.g) || 0;
    var fullCost = desiredHp * hpPrice + desiredMp * mpPrice;
    var budget = Math.max(0, character.gold - MERCHANT_CONFIG.courier.shoppingGoldReserve);
    var buyHp = desiredHp;
    var buyMp = desiredMp;

    if (fullCost > budget && fullCost > 0) {
        var fraction = budget / fullCost;
        buyHp = hpPrice ? Math.floor(desiredHp * fraction) : desiredHp;
        buyMp = mpPrice ? Math.floor(desiredMp * fraction) : desiredMp;
        var remainingBudget = Math.max(0, budget - buyHp * hpPrice - buyMp * mpPrice);
        if (hpPrice && buyHp < desiredHp) {
            var extraHp = Math.min(desiredHp - buyHp, Math.floor(remainingBudget / hpPrice));
            buyHp += extraHp;
            remainingBudget -= extraHp * hpPrice;
        }
        if (mpPrice && buyMp < desiredMp) {
            var extraMp = Math.min(desiredMp - buyMp, Math.floor(remainingBudget / mpPrice));
            buyMp += extraMp;
        }
    }
    var spent = buyHp * hpPrice + buyMp * mpPrice;
    var large = [["hpot1", "large HP"], ["mpot1", "large MP"]].map(function (pair) {
        var price = (G.items[pair[0]] && G.items[pair[0]].g) || 0;
        var onHand = Math.max(0, quantity(pair[0]));
        var desired = price ? Math.max(0, (totals[pair[0]] || 0) - onHand) : 0;
        var bought = price ? Math.min(desired, Math.max(0, Math.floor((budget - spent) / price))) : 0;
        fullCost += desired * price;
        spent += bought * price;
        return { name: pair[0], label: pair[1], onHand: onHand, wanted: totals[pair[0]] || 0, desired: desired, buy: bought };
    });

    return {
        large: large,
        totals: totals,
        potionRefillRequested: potionRefillRequested,
        onHandHp: onHandHp,
        onHandMp: onHandMp,
        desiredHp: desiredHp,
        desiredMp: desiredMp,
        buyHp: buyHp,
        buyMp: buyMp,
        fullCost: fullCost,
        purchaseCost: spent
    };
}

async function buyCourierPotions(requests, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    var plan = courierShoppingPlan(requests);
    merchantActivity("courier", "Combined potion need: " + plan.totals.hpot0 + " HP / " +
        plan.totals.mpot0 + " MP" + plan.large.map(function (kind) { return kind.wanted ? " / " + kind.wanted + " " + kind.label : ""; }).join("") +
        "; on hand: " + plan.onHandHp + " HP / " + plan.onHandMp + " MP" +
        plan.large.map(function (kind) { return kind.onHand ? " / " + kind.onHand + " " + kind.label : ""; }).join("") + ".", "info");

    if (!plan.desiredHp && !plan.desiredMp && !plan.large.some(function (kind) { return kind.desired; })) {
        merchantActivity("courier", "On-hand potion stock covers the route; shopping skipped.", "success");
        return plan;
    }
    if (!plan.buyHp && !plan.buyMp && !plan.large.some(function (kind) { return kind.buy; })) {
        merchantActivity("courier", "Courier shopping budget is unavailable; continuing with on-hand stock.", "warning");
        return plan;
    }
    var strongText = plan.large.map(function (kind) { return kind.buy ? " / " + kind.buy + " " + kind.label : ""; }).join("");
    if (plan.buyHp < plan.desiredHp || plan.buyMp < plan.desiredMp || plan.large.some(function (kind) { return kind.buy < kind.desired; })) {
        merchantActivity("courier", "Buying a budget-limited order of " + plan.buyHp + " HP / " +
            plan.buyMp + " MP" + strongText + " potions, then continuing with on-hand stock.", "warning");
    } else {
        merchantActivity("courier", "Buying " + plan.buyHp + " HP / " + plan.buyMp +
            " MP" + strongText + " potions for " + plan.purchaseCost.toLocaleString() + " gold.", "info");
    }

    publishCourierState("shopping", null, plan.totals);
    try {
        merchantOperationCheckpoint(operationOwner);
        await merchantOperationAwait(merchantGoNpc(find_npc("fancypots"), "fancypots"), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (plan.buyHp) await merchantAwait("Courier HP purchase", buy("hpot0", plan.buyHp), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (plan.buyMp) await merchantAwait("Courier MP purchase", buy("mpot0", plan.buyMp), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        for (var kind of plan.large) {
            if (kind.buy) await merchantAwait("Courier " + kind.label + " purchase", buy(kind.name, kind.buy), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        }
    } catch (error) {
        merchantOperationCheckpoint(operationOwner);
        logError("Courier shopping", error, "courier");
        merchantActivity("courier", "Shopping failed; continuing the route with on-hand stock.", "warning");
    }
    merchantOperationCheckpoint(operationOwner);
    return plan;
}

/** Gets the tomes, boosters and chosen elixirs the route needs: from the bank first, the rest from the premium shop or the bartender, with gold from the bank when the purse is too light. */
async function courierBuyPremium(requests, operationOwner) {
    var wanted = {}, reserve = Number(MERCHANT_CONFIG.production.reserveGold) || 0;
    requests.forEach(function (request) {
        var needs = courierPremiumNeeds(request);
        Object.keys(needs).forEach(function (name) { wanted[name] = (wanted[name] || 0) + needs[name]; });
    });
    function missing(name) { return wanted[name] - merchantSupplyStacks(name).reduce(function (sum, slot) { return sum + itemQty(character.items[slot]); }, 0); }
    var names = Object.keys(wanted).filter(function (name) { return missing(name) > 0; });
    if (Object.keys(wanted).some(function (name) { return name !== COURIER_TOME; })) courierBoosterHeldUntil = now() + 30 * 60 * 1000;
    if (!names.length) return;
    try {
        var banked = {};
        names.forEach(function (name) { if (name !== COURIER_TOME && craftMaterialStock(name) > merchantTotalItemQuantity(name)) banked[name] = wanted[name]; });
        if (Object.keys(banked).length) await merchantOperationAwait(merchantFetchBankItems(banked, "courier", operationOwner), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        names = names.filter(function (name) { return missing(name) > 0; });
        var short = names.reduce(function (sum, name) { return sum + missing(name) * G.items[name].g; }, 0) + reserve - character.gold;
        if (names.length && short > 0 && MERCHANT_CONFIG.bank.enabled) {
            setMerchantStep("Fetching gold for tomes, boosters and elixirs");
            await merchantOperationAwait(merchantRefreshBank("courier", operationOwner), operationOwner);
            merchantOperationCheckpoint(operationOwner);
            short = Math.min(Math.floor(Number(character.bank && character.bank.gold) || 0), short);
            if (short > 0) await merchantAwait("Bank withdrawal", bank_withdraw(short), operationOwner);
            await merchantOperationAwait(sleep(500), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        }
        for (var i = 0; i < names.length; i++) {
            var name = names[i], price = G.items[name].g, stack = !!G.items[name].s;
            var count = Math.min(missing(name), Math.floor((character.gold - reserve) / price));
            if (count <= 0) throw new Error("not enough gold for " + G.items[name].name);
            setMerchantStep("Buying " + count + " × " + G.items[name].name);
            await merchantOperationAwait(merchantGoNpc(find_npc(COURIER_ELIXIR_SHOPS[name] || "premium"), COURIER_ELIXIR_SHOPS[name] || "premium"), operationOwner);
            for (var left = stack ? 1 : count; left > 0; left--) {
                merchantOperationCheckpoint(operationOwner);
                var before = missing(name), result = await merchantAwait("Premium purchase", buy(name, stack ? count : 1), operationOwner);
                if (result && (result.failed || result.success === false)) throw result;
                for (var until = now() + 2500; missing(name) >= before && now() < until;) await merchantOperationAwait(sleep(100), operationOwner);
            }
            merchantActivity("courier", "Bought " + count + " × " + G.items[name].name + " for " + (count * price).toLocaleString() + " gold.", "success");
        }
    } catch (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
        courierTomeRetryAt = now() + 30 * 60 * 1000;
        logError("Premium purchase", error, "courier");
        merchantActivity("courier", "Could not buy every tome, booster or elixir; trying again in 30 minutes.", "warning");
    }
}

/**
 * Sends the piece a fighter asked for: the lowest level that is enough, or else the highest there is when that is better than what he wears.
 * Never one that is kept or meant for somebody else.
 */
async function sendRequestedGear(receiver, request, operationOwner, member) {
    var slot = -1;
    function better(level, than) { return level >= request.level ? than < request.level || level < than : level > than && than < request.level; }
    character.items.forEach(function (item, index) {
        if (!item || item.name !== request.name || item.l || item.b || item.p || isProtectedMerchantItem(item) || reservedForReturn(item)) return;
        if (slot < 0 || better(itemLevel(item), itemLevel(character.items[slot]))) slot = index;
    });
    if (slot < 0) return 0;
    var piece = character.items[slot], worn = member && member.equipment;
    if (itemLevel(piece) < request.level && worn && !isUpgradeForMember(member, piece) && !slotsForItem(piece.name).some(function (place) {
        return !worn[place] || worn[place].name === piece.name && itemLevel(worn[place]) < itemLevel(piece);
    })) return 0;
    return courierSend(receiver, slot, 1, "Courier " + request.name + " transfer", operationOwner);
}

async function sendCourierItem(receiver, itemName, amount, personalReserve, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    amount = Math.max(0, Math.floor(amount || 0));
    if (!amount) return 0;
    var available = Math.max(0, quantity(itemName) - personalReserve);
    amount = Math.min(amount, available, MERCHANT_CONFIG.supplies.maximumPerRequest);
    if (!amount) return 0;
    var delivered = 0;
    var handoffUnverified = false;

    var attempts = 0;
    while (delivered < amount && attempts++ < character.items.length + 2) {
        var slots = merchantSupplyStacks(itemName);
        if (!slots.length) break;
        var slot = slots[0];
        var stack = itemQty(character.items[slot]);
        var sendQuantity = Math.min(stack, amount - delivered);
        if (!sendQuantity) break;
        merchantOperationCheckpoint(operationOwner);
        var sent = await courierSend(receiver, slot, sendQuantity, "Courier " + itemName + " transfer", operationOwner);
        if (sent === null) {
            handoffUnverified = true;
            break;
        }
        delivered += sent;
    }
    merchantOperationCheckpoint(operationOwner);
    return handoffUnverified ? null : delivered;
}

function merchantCourierServiceRange() {
    var configured = Number(MERCHANT_CONFIG.courier.serviceRange);
    return Number.isFinite(configured) ? Math.min(400, Math.max(50, configured)) : 350;
}

function merchantCourierStandOffDistance() {
    return Math.max(25, Math.min(300, merchantCourierServiceRange() - 50));
}

function merchantCourierPlayerInRange(name) {
    var player = get_player(name);
    if (!player || player.rip || player.map !== character.map ||
        (player.in && character.in && player.in !== character.in)) return null;
    return distance(character, player) <= merchantCourierServiceRange() ? player : null;
}

function merchantCourierMoveOptions(name, destination) {
    var outboundFromTown = destination && character.map === "main" && destination.map === "main" &&
        Math.hypot(Number(character.x), Number(character.y)) <= 250 &&
        Math.hypot(Number(destination.x) - Number(character.x),
            Number(destination.y) - Number(character.y)) >= 500;
    return {
        useTown: false,
        timeoutMs: Math.max(10000, Number(MERCHANT_CONFIG.courier.rendezvousTimeoutMs) || 180000),
        arrivalCheck: function () { return merchantCourierPlayerInRange(name); },
        recipient: name,
        serviceRange: merchantCourierServiceRange(),
        recipientPoint: function () {
            var live = typeof get_player === "function" ? get_player(name) : null;
            if (live && !live.rip && Number.isFinite(live.x) && Number.isFinite(live.y)) {
                return { map: live.map, in: live.in, x: live.x, y: live.y };
            }
            if (typeof freshTeamMemberState === "function") {
                var state = freshTeamMemberState(name);
                if (state && !state.rip && Number.isFinite(state.x) && Number.isFinite(state.y)) {
                    return { map: state.map, in: state.instance, x: state.x, y: state.y };
                }
            }
            return destination && Number.isFinite(Number(destination.x)) && Number.isFinite(Number(destination.y))
                ? { map: destination.map, in: destination.in, x: Number(destination.x), y: Number(destination.y) }
                : null;
        },
        cacheSmartRoute: outboundFromTown ? "courier-main-from-town" : null
    };
}

/**
 * True when the character can walk in a straight line from the member's spot to the point. can_move is the game's own wall check over
 * G.geometry (the check smart_move's search uses). The member stands on ground the merchant can reach, so a point that passes is reachable
 * too; a point inside a cliff, lake or wall fails. Without can_move there is no opinion and the point is accepted (the old behaviour).
 */
function merchantCourierStandPointReachable(memberSpot, point) {
    if (typeof can_move !== "function") return true;
    try {
        return !!can_move({
            map: memberSpot.map, x: Number(memberSpot.x), y: Number(memberSpot.y),
            going_x: point.x, going_y: point.y, base: character.base
        });
    } catch (_) {
        return true;
    }
}

function merchantCourierStandOffDestination(destination) {
    var targetX = Number(destination.x);
    var targetY = Number(destination.y);
    var dx = Number(character.x) - targetX;
    var dy = Number(character.y) - targetY;
    var length = Math.sqrt(dx * dx + dy * dy);

    if (destination.map !== character.map || !Number.isFinite(length) || length < 1) {
        dx = 1;
        dy = 0;
        length = 1;
    }

    var offset = merchantCourierStandOffDistance();
    var first = {
        map: destination.map,
        x: targetX + dx / length * offset,
        y: targetY + dy / length * offset
    };
    if (merchantCourierStandPointReachable(destination, first)) return first;

    var baseAngle = Math.atan2(dy, dx);
    var turns = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];
    var factors = [1, 2 / 3, 1 / 3];
    for (var t = 0; t < turns.length; t++) {
        var angle = baseAngle + turns[t] * Math.PI / 180;
        for (var f = 0; f < factors.length; f++) {
            if (!t && !f) continue;
            var point = {
                map: destination.map,
                x: targetX + Math.cos(angle) * offset * factors[f],
                y: targetY + Math.sin(angle) * offset * factors[f]
            };
            if (merchantCourierStandPointReachable(destination, point)) return point;
        }
    }
    return { map: destination.map, x: targetX, y: targetY };
}

async function rendezvousWithMember(request, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    if (!request || !request.name) throw new Error("Courier member is unavailable for handoff");
    var name = request.name;
    for (var attempt = 0; attempt < 3; attempt++) {
        var latest = currentCourierRequest(name, request, false);
        if (!latest) throw new Error(name + " is unavailable for courier handoff");
        var alreadyInRange = merchantCourierPlayerInRange(name);
        if (alreadyInRange) return alreadyInRange;
        publishCourierState("rendezvous", name);
        merchantOperationCheckpoint(operationOwner);

        var dest = { map: latest.map, x: latest.x, y: latest.y };
        if (latest.coordinatedHuntDestination &&
            Number.isFinite(latest.coordinatedHuntDestination.x) &&
            Number.isFinite(latest.coordinatedHuntDestination.y) &&
            latest.coordinatedHuntDestination.map) {
            dest = { map: latest.coordinatedHuntDestination.map,
                     x: latest.coordinatedHuntDestination.x,
                     y: latest.coordinatedHuntDestination.y };
        }
        var standOff = merchantCourierStandOffDestination(dest);
        try {
            await merchantOperationAwait(merchantGo(standOff, merchantCourierMoveOptions(name, standOff)), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        } catch (error) {
            merchantOperationCheckpoint(operationOwner);
            var errorText = error && (error.message || error.reason || String(error));
            if (/Merchant movement timed out/i.test(String(errorText))) {
                if (typeof merchantClearMovementFailure === "function") merchantClearMovementFailure(standOff);
                if (attempt < 2) {
                    merchantActivity("courier", "Rendezvous with " + name + " timed out; refreshing the member position and retrying (" +
                        (attempt + 2) + "/3).", "warning");
                    await merchantOperationAwait(sleep(500), operationOwner);
                    merchantOperationCheckpoint(operationOwner);
                    continue;
                }
                merchantOperationCheckpoint(operationOwner);
            }
            merchantOperationCheckpoint(operationOwner);
            if (!error || error.reason !== "failed") throw error;
            if (standOff.x === dest.x && standOff.y === dest.y) {
                var noPath = new Error("Path not found to " + name + " at " + merchantDestinationText(dest));
                noPath.reason = "failed";
                throw noPath;
            }
            merchantActivity("courier", "No path to the stand-off point " + merchantDestinationText(standOff) + " near " + name +
                "; walking to " + name + " itself.", "warning");
            try {
                await merchantOperationAwait(merchantGo({ map: dest.map, x: dest.x, y: dest.y }, merchantCourierMoveOptions(name, dest)), operationOwner);
                merchantOperationCheckpoint(operationOwner);
            } catch (exactError) {
                merchantOperationCheckpoint(operationOwner);
                if (exactError && exactError.reason === "failed") {
                    var noPathExact = new Error("Path not found to " + name + " at " + merchantDestinationText(dest));
                    noPathExact.reason = "failed";
                    throw noPathExact;
                }
                throw exactError;
            }
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
        latest = currentCourierRequest(name, request, true);
        if (!latest) throw new Error(name + " withdrew before courier handoff");
        var player = merchantCourierPlayerInRange(name);
        if (player) return player;
    }
    merchantOperationCheckpoint(operationOwner);
    throw new Error("Could not rendezvous with " + name);
}

var courierReceivedStacks = {};

function preparePendingCraftForPickup(request) {
    reconcileMerchantCraft();
    var pending = safeCraftState.pending;
    if (!pending || pending.inventoryUncertain) return;
    var held = pendingCraftItemNames();

    pending.quarantinedItems = {};
    character.items.forEach(function (item) {
        if (!item || (held && held.indexOf(item.name) === -1)) return;
        var identity = craftItemIdentity(item);
        pending.quarantinedItems[identity] = (pending.quarantinedItems[identity] || 0) + (item.q || 1);
    });
    pending.inventoryUncertain = true;
    set(SAFE_CRAFT_KEY, safeCraftState);
}

var courierActiveHandoff = null;

/** A successful send is not proof that the recipient equipped the piece. Keep only signatures for this visit. */
function courierRecordSent(handoff, state, item, slot) {
    var label = item.name + " +" + itemLevel(item) + (item.stat_type ? " " + item.stat_type : "") + (item.p ? " " + item.p : "");
    merchantActivity("courier", "Sent " + label + " to " + handoff.name + ".", "info");
    if (slot === "travelBroom") return;
    var slots = slotsForItem(item.name);
    slots.forEach(function (key) {
        if (!(key in handoff.before)) handoff.before[key] = courierItemSignature(state.equipment[key]);
    });
    handoff.sent.push({ label: label, signature: courierItemSignature(item), slots: slots });
}

/** Match return events by sender and inventory contents. A potion or some loot cannot acknowledge a swap. */
function courierReceiveGear(data) {
    var h = courierActiveHandoff;
    if (!h || h.name !== data.from || h.received.length >= h.sent.length) return;
    var item = character.items[data.num];
    if (!item || item.name !== (data.item || data.name)) return;
    var signature = courierItemSignature(item);
    if (Object.values(h.before).includes(signature) || h.sent.some(function (entry) { return entry.signature === signature; })) {
        h.received.push(signature);
    }
}

/** Match each changed slot once, even if two identical rings arrived before the next equipment snapshot. */
function courierCheckGear(h) {
    var state = readCourierRequest(h.name), equipment = state && state.equipment;
    for (var sent of h.sent) {
        if (!sent.slot && equipment) {
            var slot = sent.slots.find(function (key) {
                return !h.used[key] && h.before[key] !== sent.signature && courierItemSignature(equipment[key]) === sent.signature;
            });
            if (slot) {
                h.used[slot] = true;
                sent.slot = slot;
                merchantActivity("courier", h.name + " equipped " + sent.label + " in " + slot + ".", "success");
            }
        }
        if (!sent.slot || sent.collected || !h.before[sent.slot]) continue;
        var index = h.received.indexOf(h.before[sent.slot]);
        if (index < 0) continue;
        var old = JSON.parse(h.received.splice(index, 1)[0]);
        sent.collected = true;
        merchantActivity("courier", "Collected displaced " + old[0] + " +" + old[1] + " from " + h.name + " (" + sent.slot + ").", "success");
    }
    return h.sent.every(function (piece) { return piece.slot && (!h.before[piece.slot] || piece.collected); });
}

/** Flag a returned delivery without preventing a future copy from filling a different slot. */
function courierFinishGear(h) {
    if (courierActiveHandoff === h) courierActiveHandoff = null;
    if (!h.sent.length || courierCheckGear(h)) return;
    for (var sent of h.sent) {
        if (sent.slot) continue;
        var index = h.received.indexOf(sent.signature);
        if (index < 0) continue;
        h.received.splice(index, 1);
        var message = h.name + " returned " + sent.label + " without a confirmed equip.";
        var repeated = merchantActivityEntries.some(function (entry) {
            return entry.at >= now() - 600000 && entry.message.endsWith(message);
        });
        merchantActivity("courier", (repeated ? "Repeated return: " : "") + message, "warning");
    }
}

/** Stays with the fighter until he has changed and handed the old pieces over, 12 seconds at most. */
async function courierAwaitOldPieces(name, owner, handoff) {
    for (var until = now() + 12000; now() < until && freeSlots() > 1;) {
        merchantOperationCheckpoint(owner);
        if (courierCheckGear(handoff)) return true;
        if (!merchantCourierPlayerInRange(name)) {
            var request = readCourierRequest(name);
            if (!request) return false;
            await merchantOperationAwait(rendezvousWithMember(request, owner), owner);
        }
        publishCourierState("servicing", name);
        setMerchantStep("Waiting for the old gear of " + name);
        await merchantOperationAwait(sleep(500), owner);
    }
    return courierCheckGear(handoff);
}

async function serviceCourierMember(request, operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    var name = request.name;
    merchantOperationCheckpoint(operationOwner);
    var player = await merchantOperationAwait(rendezvousWithMember(request, operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    publishCourierState("delivering", name);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(sleep(750), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    player = get_player(name) || player;
    if (!player || distance(character, player) > MERCHANT_CONFIG.courier.serviceRange) {
        merchantOperationCheckpoint(operationOwner);
        var retryRequest = currentCourierRequest(name, request, false);
        if (!retryRequest) throw new Error(name + " withdrew before courier retry");
        await merchantOperationAwait(rendezvousWithMember(retryRequest, operationOwner), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        player = get_player(name);
    }
    merchantOperationCheckpoint(operationOwner);

    var latest = currentCourierRequest(name, request, true);
    if (!latest) throw new Error(name + " withdrew before courier delivery");
    await merchantOperationAwait(castMluckOnTarget(player, true), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    var initialPickupCount = Math.max(0, latest.courier.pickupCount || 0);
    var receivedBefore = courierReceivedStacks[name] || 0;
    preparePendingCraftForPickup(latest);
    publishCourierState("servicing", name);
    var deadline = now() + MERCHANT_CONFIG.courier.pickupWaitMs;
    var serviceLimit = deadline + character.items.length * 2000;
    var lastReceived = courierReceivedStacks[name] || 0;
    while (now() < deadline && now() < serviceLimit) {
        merchantOperationCheckpoint(operationOwner);
        await merchantOperationAwait(sleep(750), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (!merchantCourierPlayerInRange(name)) {
            var movingRequest = readCourierRequest(name);
            if (!movingRequest) break;
            try {
                await merchantOperationAwait(rendezvousWithMember(movingRequest, operationOwner), operationOwner);
                merchantOperationCheckpoint(operationOwner);
            } catch (error) {
                merchantOperationCheckpoint(operationOwner);
                logError("Courier follow-up for " + name, error, "courier");
                break;
            }
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
        latest = readCourierRequest(name) || latest;
        publishCourierState("servicing", name);
        var received = courierReceivedStacks[name] || 0;
        if (received > lastReceived) deadline = now() + MERCHANT_CONFIG.courier.pickupWaitMs;
        lastReceived = received;
        if (!latest) break;
        setMerchantStep("Collecting from " + name + " — " + (latest.courier.pickupCount || 0) +
            " stack(s) left; " + freeSlots() + " merchant slots free");
        var pickupComplete = !latest.courier.pickupCount;
        if (pickupComplete || freeSlots() < MERCHANT_CONFIG.courier.minimumPickupFreeSlots) break;
    }
    merchantOperationCheckpoint(operationOwner);
    var pickedUpSoFar = Math.max(0, (courierReceivedStacks[name] || 0) - receivedBefore);
    var remainingPickupCount = Math.min(
        latest && latest.courier ? Math.max(0, latest.courier.pickupCount || 0) : initialPickupCount,
        Math.max(0, initialPickupCount - pickedUpSoFar));

    latest = currentCourierRequest(name, request, true) || latest;
    publishCourierState("delivering", name);
    merchantOperationCheckpoint(operationOwner);
    var hpSent = await merchantOperationAwait(sendCourierItem(
        name, courierHealthPotion(latest), courierPotionNeedForVisit(latest, "hpot0"), 0
    , operationOwner).catch(function (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
         logError("Courier HP delivery to " + name, error, "courier"); return null; }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    merchantOperationCheckpoint(operationOwner);
    var mpSent = await merchantOperationAwait(sendCourierItem(
        name, courierManaPotion(latest), courierPotionNeedForVisit(latest, "mpot0"), 0
    , operationOwner).catch(function (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
         logError("Courier MP delivery to " + name, error, "courier"); return null; }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    var elixirName = courierVitalityElixirName(latest);
    var elixirNeed = courierVitalityElixirNeedForVisit(latest);
    var elixirSent = await merchantOperationAwait(sendCourierItem(
        name, elixirName, elixirNeed, 0
    , operationOwner).catch(function (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;

        logError("Courier vitality elixir delivery to " + name, error, "courier"); return null;
    }), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    var fallbackElixirName = courierMemberFallbackName(latest);
    if (fallbackElixirName && elixirSent !== null && elixirSent < elixirNeed) {
        var fallbackSent = await merchantOperationAwait(sendCourierItem(
            name, fallbackElixirName, elixirNeed - elixirSent, 0
        , operationOwner).catch(function (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;

            logError("Courier fallback elixir delivery to " + name, error, "courier"); return null;
        }), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (fallbackSent !== null && fallbackSent) {
            elixirSent += fallbackSent;
            merchantActivity("courier", "No more " + elixirName + " for " + name + "; gave " + fallbackSent + " " + fallbackElixirName + " instead.", "info");
        }
    }
    merchantOperationCheckpoint(operationOwner);
    var premium = courierPremiumNeeds(latest), premiumSent = 0;
    for (var premiumName in premium) {
        var given = await merchantOperationAwait(sendCourierItem(name, premiumName, premium[premiumName], 0, operationOwner).catch(function (error) {
            merchantOperationCheckpoint(operationOwner);
            if (error && error.merchantInterrupted) throw error;
            logError("Premium delivery to " + name, error, "courier"); return null;
        }), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (given) merchantActivity("courier", "Gave " + name + " " + given + " × " + G.items[premiumName].name + ".", "success");
        premiumSent = given === null || premiumSent === null ? null : premiumSent + given;
    }
    var gearRequest = courierValidGearRequest(latest);
    var gearSent = gearRequest ? await merchantOperationAwait(sendRequestedGear(name, gearRequest, operationOwner, latest).catch(function (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
        logError("Gear Tiers delivery to " + name, error, "courier"); return null;
    }), operationOwner) : 0;
    merchantOperationCheckpoint(operationOwner);
    if (gearRequest && !gearSent) {
        merchantActivity("courier", "Requested Gear Tiers item " + gearRequest.name +
            " was not available to deliver to " + name + ".", "warning");
    }
    publishCourierState("delivering", name, { hpSent: hpSent, mpSent: mpSent });

    var returnedItems = 0;
    merchantOperationCheckpoint(operationOwner);
    publishCourierState("delivering", name, { hpSent: hpSent, mpSent: mpSent });
    var handoff = { name: name, before: {}, used: {}, sent: [], received: [] };
    courierActiveHandoff = handoff;
    try {
        returnedItems = await merchantOperationAwait(deliverReturnItems(name, handoff), operationOwner);
        merchantOperationCheckpoint(operationOwner);
        if (handoff.sent.length && !await courierAwaitOldPieces(name, operationOwner, handoff) &&
            Object.values(handoff.before).some(Boolean)) remainingPickupCount = Math.max(1, remainingPickupCount);
    } catch (error) {
        merchantOperationCheckpoint(operationOwner);
        if (error && error.merchantInterrupted) throw error;
        logError("Equipment handoff to " + name, error, "courier");
    } finally {
        courierFinishGear(handoff);
    }
    mrt.courierPendingPickups[name] = remainingPickupCount > 0;
    var pickedUp = Math.max(0, (courierReceivedStacks[name] || 0) - receivedBefore);

    merchantOperationCheckpoint(operationOwner);
    var pickupAcknowledged = initialPickupCount === 0 || pickedUp > 0;
    var outboundAcknowledged = hpSent !== null && mpSent !== null && elixirSent !== null && premiumSent !== null && gearSent !== null;
    var stateVerified = outboundAcknowledged && pickupAcknowledged && !handoff.uncertain;
    var verifiedTransfers = (hpSent > 0 ? hpSent : 0) + (mpSent > 0 ? mpSent : 0) +
        (elixirSent > 0 ? elixirSent : 0) + (premiumSent > 0 ? premiumSent : 0) + (gearSent > 0 ? gearSent : 0) +
        pickedUp + returnedItems;
    if (!stateVerified || remainingPickupCount > 0) {
        mrt.courierPendingPickups[name] = true;
        if (!stateVerified) merchantActivity("courier", "One or more handoffs with " + name +
            " remain unverified; confirmed transfers still count and remaining supplies will retry.", "warning");
    } else {
        delete mrt.courierPendingPickups[name];
    }

    if (verifiedTransfers) mrt.sessionDeliveries++;
    if (stateVerified) mrt.courierServiceCount = (mrt.courierServiceCount || 0) + 1;
    mrt.lastCourierService = name;
    var transferred = verifiedTransfers > 0;
    if (transferred) delete courierEmptyVisits[name];
    else if (latest) {
        courierEmptyVisits[name] = { stamp: courierRequestStamp(latest),
            retryAt: now() + Math.max(5 * 60 * 1000, MERCHANT_CONFIG.courier.capacityRetryMs) };
        merchantActivity("courier", "No transfers with " + name + "; automatic retry waits for an inventory change or five minutes. Courier forces a retry.", "warning");
    }
    game_log("Courier visit to " + name + ": " + pickedUp + " pickup(s), " + returnedItems + " equipment return(s).",
        transferred ? "green" : "orange");
    merchantActivity("courier", "Serviced " + name + ": " + hpSent + " HP potions, " +
        mpSent + " MP potions, " + elixirSent + " vitality elixirs, " + pickedUp +
        " stack(s) collected; " + returnedItems + " equipment return(s).", transferred ? "success" : "warning");
    if (remainingPickupCount) {
        merchantActivity("courier", name + " still has " + remainingPickupCount +
            " stack(s) awaiting pickup.", "warning");
    }

    return { remainingPickupCount: remainingPickupCount, pickedUp: pickedUp, returnedItems: returnedItems,
        handoffAcknowledged: stateVerified, pickupAcknowledged: pickupAcknowledged,
        capacityLimited: freeSlots() < MERCHANT_CONFIG.courier.minimumPickupFreeSlots };
}

async function runCourierTrip(operationOwner) {
    operationOwner = operationOwner || merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    var forced = mrt.forceCourier;
    var warrior = readCourierRequest(MERCHANT_CONFIG.leader);
    if (warrior && (warrior.serverRegion !== server.region || warrior.serverId !== server.id)) return;
    var courierRegion = warrior ? warrior.serverRegion : server.region;
    var courierServerId = warrior ? warrior.serverId : server.id;
    var requests = freshCourierRequests(courierRegion, courierServerId);
    requests = requests.filter(function (request) {
        return (forced ? courierServiceableRequest(request) : courierActionableRequest(request)) &&
            !courierRequestBlocked(request);
    });
    if (!requests.length) {

        mrt.forceCourier = false;
        return;
    }

    var routeMembers = freshCourierRequests(courierRegion, courierServerId).filter(
        courierServiceableRequest
    );
    routeMembers.forEach(function (member) {
        if (!requests.some(function (request) { return request.name === member.name; })) {
            requests.push(member);
        }
    });

    var deliveriesBefore = mrt.sessionDeliveries;
    var courierServicesBefore = mrt.courierServiceCount || 0;
    var servicedMembers = [];
    var failedMembers = [];
    mrt.forceCourier = false;
    requests.sort(function (a, b) {
        return Number(!!b.courier.critical) - Number(!!a.courier.critical) ||
            (b.courier.pickupCount || 0) - (a.courier.pickupCount || 0);
    });

    var pickupSlots = requests.some(function (request) {
        return Number(request.courier.pickupCount) > 0;
    }) ? MERCHANT_CONFIG.courier.minimumPickupFreeSlots : 0;
    var hasCapacity = await merchantOperationAwait(prepareCourierCapacity(Math.max(MERCHANT_CONFIG.courier.minimumPickupFreeSlots,
        Math.min(character.items.length, pickupSlots)), forced, true), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (!hasCapacity && !forced && !requests.some(courierHasDelivery)) return;
    if (!hasCapacity && forced) {
        merchantActivity("courier", "Forced visit proceeding with pickups blocked; delivering available supplies and equipment.", "warning");
    }

    mrt.courierTripId = character.name + "-" + now();
    operationOwner.tripId = mrt.courierTripId;
    merchantTravelMluckSeen = {};
    queueReturnDeliveries();
    merchantActivity("courier", "Planned courier route: " + requests.map(function (r) {
        var reasons = courierRequestReasons(r);
        return r.name + " (" + (reasons.length ? reasons.join(", ") : "potion top-off") + ")";
    }).join(", ") + ".", "info");
    publishCourierState("planning", null, { members: requests.map(function (r) { return r.name; }) });

    var bankGearNeeds = {};
    requests.forEach(function (request) {
        var target = courierValidGearRequest(request);
        if (target && merchantTotalItemQuantity(target.name) < 1) bankGearNeeds[target.name] = 1;
    });
    if (Object.keys(bankGearNeeds).length && MERCHANT_CONFIG.bank.enabled) {
        try {
            await merchantOperationAwait(merchantFetchBankItems(bankGearNeeds, "courier", operationOwner), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        } catch (error) {
            merchantOperationCheckpoint(operationOwner);
            if (error && error.merchantInterrupted) throw error;
            merchantActivity("courier", "Could not retrieve requested Gear Tiers items from the bank: " +
                (error && (error.message || error.reason) || "bank unavailable") + ".", "warning");
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);

    await merchantOperationAwait(castMluckOnCourierTeam(), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(buyCourierPotions(requests, operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(courierFetchVitalityElixirs(requests, operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(courierBuyPremium(requests, operationOwner), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    var capacityAfterShopping = await merchantOperationAwait(prepareCourierCapacity(Math.max(
        MERCHANT_CONFIG.courier.minimumPickupFreeSlots,
        Math.min(character.items.length, pickupSlots)), forced), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    if (!capacityAfterShopping && !forced && !requests.some(courierHasDelivery)) return;

    for (var i = 0; i < requests.length; i++) {
        for (var pass = 0; pass < MERCHANT_CONFIG.courier.maxPickupPasses; pass++) {
            var current = readCourierRequest(requests[i].name);
            if (!courierServiceableRequest(current) || current.serverRegion !== server.region ||
                current.serverId !== server.id) break;
            if (pass > 0 && !current.courier.hpNeeded && !current.courier.mpNeeded &&
                !current.courier.vitalityElixirNeed && !courierPremiumNeeded(current) && !courierValidGearRequest(current) &&
                !current.courier.pickupCount) break;
            try {

                if (current.courier.pickupCount && freeSlots() < MERCHANT_CONFIG.courier.minimumPickupFreeSlots) {
                    var ready = await merchantOperationAwait(prepareCourierCapacity(MERCHANT_CONFIG.courier.minimumPickupFreeSlots), operationOwner);
                    merchantOperationCheckpoint(operationOwner);
                    if (!ready && !forced && !courierHasDelivery(current)) break;
                }
                merchantOperationCheckpoint(operationOwner);
                mrt.courierCurrentMember = current.name;
                merchantOperationCheckpoint(operationOwner);
                var result = await merchantOperationAwait(serviceCourierMember(current, operationOwner), operationOwner);
                merchantOperationCheckpoint(operationOwner);
                if (result.handoffAcknowledged && servicedMembers.indexOf(current.name) === -1) servicedMembers.push(current.name);
                failedMembers = failedMembers.filter(function (entry) { return entry.name !== current.name; });
                if (!result.handoffAcknowledged && !result.pickupAcknowledged) break;
                if (!result.remainingPickupCount) break;
                if (result.capacityLimited) {

                    if (!(await merchantOperationAwait(prepareCourierCapacity(MERCHANT_CONFIG.overflow.targetFreeSlots, false, true), operationOwner))) { merchantOperationCheckpoint(operationOwner); break; }
                    merchantOperationCheckpoint(operationOwner);
                } else if (!result.pickedUp && !result.returnedItems) break;
                merchantOperationCheckpoint(operationOwner);

            } catch (error) {
                merchantOperationCheckpoint(operationOwner);
                logError("Courier service for " + current.name, error, "courier");
                if (!failedMembers.some(function (entry) { return entry.name === current.name; })) {
                    failedMembers.push({
                        name: current.name,
                        message: error && (error.message || error.reason || String(error))
                    });
                }
                break;
            }
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);

    if (mrt.sessionDeliveries > deliveriesBefore ||
        (mrt.courierServiceCount || 0) > courierServicesBefore) {
        await merchantOperationAwait(returnFromCourierWithTown(), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
    mrt.courierCurrentMember = null;
    publishCourierState("cleanup", null);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(sellCourierJunk(), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(runInventoryCompounds(), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(doOverflowCleanup(), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(doExplicitSell(), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    merchantOperationCheckpoint(operationOwner);
    await merchantOperationAwait(processCourierItems(), operationOwner);
    merchantOperationCheckpoint(operationOwner);

    if (mrt.courierReturnQueue.length > 0) {
        publishCourierState("returning", null);
        for (var r = 0; r < requests.length; r++) {
            var returnMember = requests[r].name;
            var hasReturns = mrt.courierReturnQueue.some(function (q) {
                return q.member === returnMember && courierReturnReady(q, readCourierRequest(returnMember));
            });
            if (!hasReturns) continue;

            var memberState = readCourierRequest(returnMember) || requests[r];
            if (memberState && memberState.map) {
                mrt.courierCurrentMember = returnMember;
                publishCourierState("returning", returnMember);
                try {
                    merchantOperationCheckpoint(operationOwner);
                    await merchantOperationAwait(serviceCourierMember(memberState, operationOwner), operationOwner);
                    merchantOperationCheckpoint(operationOwner);
                } catch (error) {
                    merchantOperationCheckpoint(operationOwner);
                    logError("Equipment return to " + returnMember, error);
                }
                merchantOperationCheckpoint(operationOwner);
            }
            merchantOperationCheckpoint(operationOwner);
        }
        merchantOperationCheckpoint(operationOwner);
        mrt.courierCurrentMember = null;
    }
    merchantOperationCheckpoint(operationOwner);

    if (mrt.sessionDeliveries > deliveriesBefore) {
        await merchantOperationAwait(restockMerchantPotionReserve("Courier return"), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);

    merchantOperationCheckpoint(operationOwner);
    var postCourierBankNeeded = courierPostCleanupBankNeeded();
    if (postCourierBankNeeded) await merchantOperationAwait(doBank(), operationOwner);
    merchantOperationCheckpoint(operationOwner);
    mrt.sessionCourierTrips++;
    mrt.nextCourierAt = now() + MERCHANT_CONFIG.courier.tripCooldownMs;
    publishCourierState("complete", null);
    mrt.courierTripId = null;
    operationOwner.tripId = null;
    var notServiced = requests.map(function (request) { return request.name; }).filter(function (name) {
        return servicedMembers.indexOf(name) === -1;
    });
    var completionMessage = "Courier route completed for " + servicedMembers.length + "/" + requests.length + " client(s).";
    if (notServiced.length) {
        completionMessage += " Not fully serviced: " + notServiced.join(", ") +
            "; remaining work stays queued for the next courier.";
    }
    merchantActivity("courier", completionMessage, notServiced.length ? "warning" : "success");
}

function courierPostCleanupBankNeeded() {
    if (!MERCHANT_CONFIG.bank.enabled) return false;
    if (mrt.forceBank) return true;
    var stacks = bankItemStorageBlocked() ? 0 : merchantBankableStacks(false);
    return stacks > 0 && now() - (mrt.unloadedAt || 0) > 120000 || merchantBankTripWorth(stacks);
}

var grinchCourierDone = false;

/** On each server the Trio hops to for the Grinch the Merchant empties their bags once, as soon as they have something for him. */
function grinchCourierRun() {
    if (grinchCourierDone || !trioGrinchTrip() || !freshCourierRequests(server.region, server.id).some(function (request) {
        return Number(request.courier && request.courier.pickupCount) > 0 && courierServiceableRequest(request);
    })) return;
    grinchCourierDone = true;
    mrt.nextCourierAt = 0;
    mrt.courierCapacityBlocked = null;
    mrt.forceCourier = true;
    merchantActivity("courier", "The Trio is here for the Grinch: emptying their bags.", "info");
}

var merchantCourierStartedAt = now();

/** The server the Warrior plays on, from his last report. Null when it is old, or from before this start: it can be the one that both have just left. */
function warriorServer() {
    var warrior = get(MERCHANT_CONFIG.courier.warriorStateKey);
    return warrior && warrior.updatedAt > merchantCourierStartedAt && now() - warrior.updatedAt <= MERCHANT_CONFIG.courier.requestFreshMs &&
        warrior.serverRegion && warrior.serverId ? { region: warrior.serverRegion, id: warrior.serverId, at: warrior.updatedAt } : null;
}

/**
 * Where the Trio has just set out to for the Grinch, or home from him. It writes that down as it leaves, seconds before it can report from there. It no
 * longer counts once the Warrior still reports from elsewhere half a minute later: then his change of the server has failed.
 */
function trioHopTarget() {
    var trip = trioGrinchTrip(), warrior = warriorServer();
    if (!trip || !trip.left || now() - trip.hoppedAt > 120000) return null;
    return warrior && warrior.at > trip.hoppedAt + 30000 && (warrior.region !== trip.region || warrior.id !== trip.id) ? null : trip;
}

/**
 * Ends what he is doing when the Trio leaves the server, so that he hops with it. What the game is just working on is finished first, and so
 * are a cast, a delivery that was ordered, and a trip to the Rogue. True while that lasts.
 */
function merchantLeavesWithTrio() {
    mrt.leavesWithTrio = false;
    var hop = trioHopTarget(), rogue = typeof merchantRogueRecord === "function" && merchantRogueRecord().trip;
    if (!hop || hop.region === server.region && hop.id === server.id || rogue && rogue.away || gatheringChannel() || typeof lostFoundHolds === "function" && lostFoundHolds()) return false;
    if (!mrt.busy || mrt.action === "Joining trio server" || mrt.action === "Delivering" || !MERCHANT_CONFIG.courier.enabled || !MERCHANT_CONFIG.courier.autoJoinTrioServer || merchantServerSwitchRequest() ||
        typeof merchantPontyServerCycleActive === "function" && merchantPontyServerCycleActive()) return false;
    mrt.leavesWithTrio = true;
    setMerchantStep("The Trio changes the server: breaking off");
    if (smart.moving) Promise.resolve(stop("smart")).catch(function () {});
    return true;
}

var bossBags = { boss: null, at: 0, forced: false };

/** The boss the Trio goes to next on this server: up, or due within four minutes. The Grinch has his own rule. */
function bossBagsNext() {
    var warrior = readCourierRequest(MERCHANT_CONFIG.leader), chosen = warrior && warrior.interruptBossTypes;
    for (var boss in chosen || {}) {
        var event = chosen[boss] && boss !== "grinch" && parent.S && parent.S[boss];
        if (!event) continue;
        var left = event.live ? 0 : event.spawn ? new Date(event.spawn).getTime() - now() : Infinity;
        if (left > -60000 && left <= 240000) return boss;
    }
    return null;
}

/**
 * What a boss drops goes to the Lost and Found when nobody has room for it. So the Merchant empties every bag before the fight, however little is in
 * them, and again every three minutes while they fill up. Nobody meets him at a raid boss: there he collects during the fight (merchantFightPickup).
 * Asked in every round of the main loop, also while he works: long jobs end when a courier trip is ordered.
 */
function bossBagsRun() {
    if (!mrt.forceCourier) bossBags.forced = false;
    if (courierTrioAtRaidBoss()) {
        if (bossBags.forced) mrt.forceCourier = bossBags.forced = false;
        return;
    }
    var boss = bossBagsNext(), first = boss !== bossBags.boss;
    if (!boss) { bossBags.boss = null; return; }
    if (mrt.forceCourier || !first && now() - bossBags.at < 180000) return;
    if (!freshCourierRequests(server.region, server.id).some(function (request) {
        return Number(request.courier.pickupCount) >= (first ? 1 : 5) && courierServiceableRequest(request);
    })) return;
    bossBags = { boss: boss, at: now(), forced: true };
    mrt.nextCourierAt = 0;
    mrt.courierCapacityBlocked = null;
    mrt.forceCourier = true;
    merchantActivity("courier", "Emptying the Trio's bags before " + ((G.monsters[boss] || {}).name || boss) + ".", "info");
}

/** True when the trip before a boss has to start now, ahead of everything else. */
function bossBagsDue() {
    return bossBags.forced && mrt.forceCourier && courierTripNeeded();
}

/** Keeps the Merchant on the Trio's server, also on its trips for the Grinch: he empties their bags and brings potions. */
function ensureCourierServer() {
    if (!MERCHANT_CONFIG.courier.enabled || !MERCHANT_CONFIG.courier.autoJoinTrioServer) return false;

    if (merchantServerSwitchRequest()) return false;
    var target = trioHopTarget() || warriorServer();
    if (!target) return false;
    if (server.region === target.region && server.id === target.id) {
        grinchCourierRun();
        return false;
    }
    if (now() - mrt.lastServerJoinAt < 15000) return true;

    mrt.lastServerJoinAt = now();
    startAction("Joining trio server", async function () {
        await closeStand();
        merchantCheckpoint();
        publishCourierState("changing_server", null, {
            destinationRegion: target.region,
            destinationId: target.id
        });
        change_server(target.region, target.id);
    });
    return true;
}

async function executeCourierTrip() {
    var operationOwner = merchantOperationOwner();
    merchantOperationCheckpoint(operationOwner);
    var deliveriesBefore = mrt.sessionDeliveries;
    var courierServicesBefore = mrt.courierServiceCount || 0;
    var courierTripsBefore = mrt.sessionCourierTrips;
    var courierWasServiced = false;
    var urgentPickupBacklog = false;
    mrt.courierTownCastUsedThisTrip = false;
    mrt.courierTownCastMap = null;
    try {
        await merchantOperationAwait(runCourierTrip(operationOwner), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    } finally {
        merchantOperationAssertOwned(operationOwner);
        var wasInterrupted = !!mrt.courierTripId;
        try {

            courierWasServiced = mrt.sessionDeliveries > deliveriesBefore ||
                (mrt.courierServiceCount || 0) > courierServicesBefore;
            if (courierWasServiced) await merchantOperationAwait(returnFromCourierWithTown(), operationOwner);
            merchantOperationCheckpoint(operationOwner);
        } finally {
            merchantOperationAssertOwned(operationOwner);
            if (wasInterrupted) publishCourierState("interrupted", null);
            mrt.courierTripId = null;
            operationOwner.tripId = null;
            mrt.courierCurrentMember = null;
            mrt.courierPhase = "idle";
            urgentPickupBacklog = courierWasServiced && !wasInterrupted &&
                courierUrgentPickupPending();
            if (urgentPickupBacklog) {
                mrt.nextCourierAt = 0;
                merchantActivity("courier", "Pickup backlog remains; starting the next load without an idle detour.", "info");
            } else if (!wasInterrupted) {
                mrt.nextCourierAt = Math.max(mrt.nextCourierAt, now() + MERCHANT_CONFIG.courier.tripCooldownMs);
            }
        }
        merchantOperationCheckpoint(operationOwner);
        if (character.map === MERCHANT_CONFIG.idle.map || character.bank) mrt.homeDue = true;
        else if (!urgentPickupBacklog) await merchantOperationAwait(returnToIdleAfterTask(courierWasServiced ||
            mrt.sessionCourierTrips > courierTripsBefore), operationOwner);
        merchantOperationCheckpoint(operationOwner);
    }
    merchantOperationCheckpoint(operationOwner);
}

/** Refills the Merchant's personal potion reserve using the tier his team uses, taking from the bank first when available. */
async function restockMerchantPotionReserve(reason) {
    reason = reason || "Potion";
    var hpItem = typeof merchantHealthPotion === "function" ? merchantHealthPotion() : "hpot0";
    var mpItem = typeof merchantManaPotion === "function" ? merchantManaPotion() : "mpot0";
    var hpTarget = Math.max(0, Math.floor(Number(MERCHANT_CONFIG.courier.personalHpStock) || 0));
    var mpTarget = Math.max(0, Math.floor(Number(MERCHANT_CONFIG.courier.personalMpStock) || 0));
    var hpOnHand = Math.max(0, quantity(hpItem));
    var mpOnHand = Math.max(0, quantity(mpItem));
    if (hpOnHand >= 0.9 * hpTarget && mpOnHand >= 0.9 * mpTarget) return false;
    var needHp = Math.max(0, hpTarget - hpOnHand);
    var needMp = Math.max(0, mpTarget - mpOnHand);
    if (!needHp && !needMp) return false;

    var hpLabel = hpItem === "hpot1" ? "large HP" : "HP";
    var mpLabel = mpItem === "mpot1" ? "large MP" : "MP";
    merchantActivity("supplies", reason + " potion reserve restock requested.", "info");
    try {
        if (MERCHANT_CONFIG.bank && MERCHANT_CONFIG.bank.enabled &&
            typeof merchantBankSnapshotHas === "function" &&
            typeof merchantFetchBankItems === "function") {
            var bankNeeds = {};
            if (needHp && merchantBankSnapshotHas(hpItem)) bankNeeds[hpItem] = hpTarget;
            if (needMp && merchantBankSnapshotHas(mpItem)) bankNeeds[mpItem] = mpTarget;
            if (Object.keys(bankNeeds).length) {
                try {
                    await merchantFetchBankItems(bankNeeds, "supplies");
                } catch (bankError) {
                    if (bankError && bankError.merchantInterrupted) throw bankError;
                    logError(reason + " potion bank fetch", bankError, "supplies");
                }
                hpOnHand = Math.max(0, quantity(hpItem));
                mpOnHand = Math.max(0, quantity(mpItem));
                needHp = Math.max(0, hpTarget - hpOnHand);
                needMp = Math.max(0, mpTarget - mpOnHand);
                if (!needHp && !needMp) {
                    merchantActivity("supplies", reason + " potion reserve restored from bank to " +
                        hpTarget + " " + hpLabel + " / " + mpTarget + " " + mpLabel + ".", "success");
                    return true;
                }
            }
        }
        var reserveGold = Math.max(0, MERCHANT_CONFIG.courier.shoppingGoldReserve || 0);
        var hpPrice = Math.max(0, Number(G.items[hpItem] && G.items[hpItem].g) || 0);
        var mpPrice = Math.max(0, Number(G.items[mpItem] && G.items[mpItem].g) || 0);
        var preBudget = Math.max(0, Math.floor(character.gold - reserveGold));
        var minNeededPrice = Math.min(needHp && hpPrice ? hpPrice : Infinity, needMp && mpPrice ? mpPrice : Infinity);
        if (!(minNeededPrice < Infinity) || preBudget < minNeededPrice) {
            merchantActivity("supplies", reason + " potion reserve skipped: not enough gold above shopping reserve.", "warning");
            return false;
        }
        merchantCheckpoint();
        await merchantGoNpc(find_npc("fancypots"), "fancypots");
        merchantCheckpoint();
        var budget = Math.max(0, Math.floor(character.gold - reserveGold));
        var hpBuy = hpPrice ? needHp : 0;
        var mpBuy = mpPrice ? needMp : 0;
        var fullCost = hpBuy * hpPrice + mpBuy * mpPrice;
        if (fullCost > budget && fullCost > 0) {
            var fraction = budget / fullCost;
            hpBuy = hpPrice ? Math.floor(hpBuy * fraction) : 0;
            mpBuy = mpPrice ? Math.floor(mpBuy * fraction) : 0;
            var remainingBudget = Math.max(0, budget - hpBuy * hpPrice - mpBuy * mpPrice);
            if (hpPrice && hpBuy < needHp) {
                var extraHp = Math.min(needHp - hpBuy, Math.floor(remainingBudget / hpPrice));
                hpBuy += extraHp;
                remainingBudget -= extraHp * hpPrice;
            }
            if (mpPrice && mpBuy < needMp) {
                mpBuy += Math.min(needMp - mpBuy, Math.floor(remainingBudget / mpPrice));
            }
        }
        if (hpBuy && hpPrice) await merchantAwait(reason + " " + hpLabel + " purchase", buy(hpItem, hpBuy));
        merchantCheckpoint();
        if (mpBuy && mpPrice) await merchantAwait(reason + " " + mpLabel + " purchase", buy(mpItem, mpBuy));
        if (hpBuy < needHp || mpBuy < needMp) {
            merchantActivity("supplies", reason + " potion reserve was capped by available gold.", "warning");
        } else {
            merchantActivity("supplies", reason + " potion reserve restored to " + hpTarget + " " + hpLabel + " / " + mpTarget + " " + mpLabel + ".", "success");
        }
    } catch (error) {
        logError(reason + " potion restock", error, "supplies");
    }
    return true;
}

async function initialSetup() {
    mrt.lastStartupPotionAttempt = now();
    if (!startupPotionRestockNeeded() || !startupPotionRestockAffordable()) {
        mrt.phase = "Idle";
        return false;
    }
    game_log("Buying starter potions...", "#8888FF");
    await restockMerchantPotionReserve("Startup");
    mrt.phase = "Idle";
}

/** A few drunk potions are no reason for a purchase every minute. */
function startupPotionRestockNeeded() {
    var hpItem = typeof merchantHealthPotion === "function" ? merchantHealthPotion() : "hpot0";
    var mpItem = typeof merchantManaPotion === "function" ? merchantManaPotion() : "mpot0";
    return quantity(hpItem) < 0.9 * MERCHANT_CONFIG.courier.personalHpStock ||
        quantity(mpItem) < 0.9 * MERCHANT_CONFIG.courier.personalMpStock;
}

function startupPotionRestockAffordable() {
    var hpItem = typeof merchantHealthPotion === "function" ? merchantHealthPotion() : "hpot0";
    var mpItem = typeof merchantManaPotion === "function" ? merchantManaPotion() : "mpot0";
    var needHp = quantity(hpItem) < 0.9 * MERCHANT_CONFIG.courier.personalHpStock;
    var needMp = quantity(mpItem) < 0.9 * MERCHANT_CONFIG.courier.personalMpStock;
    if (MERCHANT_CONFIG.bank && MERCHANT_CONFIG.bank.enabled &&
        typeof merchantBankSnapshotHas === "function" &&
        ((needHp && merchantBankSnapshotHas(hpItem)) || (needMp && merchantBankSnapshotHas(mpItem)))) {
        return true;
    }
    var prices = [];
    var hpPrice = Math.max(0, Number(G.items[hpItem] && G.items[hpItem].g) || 0);
    var mpPrice = Math.max(0, Number(G.items[mpItem] && G.items[mpItem].g) || 0);
    if (needHp && hpPrice > 0) prices.push(hpPrice);
    if (needMp && mpPrice > 0) prices.push(mpPrice);
    var minimumPrice = prices.length ? Math.min.apply(Math, prices) : 0;
    return minimumPrice > 0 && character.gold -
        Math.max(0, MERCHANT_CONFIG.courier.shoppingGoldReserve || 0) >= minimumPrice;
}
