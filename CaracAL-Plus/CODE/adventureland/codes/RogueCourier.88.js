var ROGUE_REQUEST_KEY = rogueRequestKey(character.name);

var ROGUE_MERCHANT_COURIER_KEY = rogueMerchantCourierKey();

var ROGUE_GOLD_KEY = rogueStorageKey(character.name, "goldTransfer");

var rogueCourierTransferActive = false;

var rogueCourierRetryAt = 0;

var rogueGoldTransfer = get(ROGUE_GOLD_KEY) || null;

var rogueGoldTransferActive = false;

var rogueLastPublishAt = 0;

var rogueEquipmentKeyName = null;

var rogueEquipmentSignature = null;

var rogueEquipmentPublishedAt = 0;

var rogueCriticalSince = 0;

var rogueLastCourierServiceAt = 0;

var rogueCourierStatus = "waiting for the first request";

function rogueFreeSlots() {
    if (typeof character.esize === "number") return character.esize;
    return (character.items || []).filter(function (item) { return !item; }).length;
}

function rogueInventoryBlocked() {
    return rogueFreeSlots() < ROGUE_CONFIG.combat.minFreeSlotsToFarm;
}

var rogueElixirUseActive = false;

var rogueElixirRetryAt = 0;

function rogueVitalityElixirName() {
    var configured = ROGUE_CONFIG.courier.vitalityElixirName || "hotchocolate";
    if ((ROGUE_CONFIG.courier.vitalityElixirLegacyNames || []).indexOf(configured) !== -1) return "hotchocolate";
    return configured;
}

/** The elixir used when there is no Hot Chocolate (the Elixir of Vitality). "" / the main name = no fallback. */
function rogueFallbackElixirName() {
    var name = ROGUE_CONFIG.courier.vitalityElixirFallbackName;
    return name && name !== rogueVitalityElixirName() ? name : "";
}

function rogueFallbackElixir(item) {
    var fallback = rogueFallbackElixirName();
    return !!item && !!fallback && item.name === fallback;
}

function rogueVitalityElixirSettings() {
    var cfg = ROGUE_CONFIG.courier;
    var restockAt = Math.max(0, Math.floor(rogueNumber(cfg.vitalityElixirRestockAt, 0)));
    return {
        name: rogueVitalityElixirName(),
        fallbackName: rogueFallbackElixirName(),
        restockAt: restockAt,
        target: Math.max(restockAt, Math.floor(rogueNumber(cfg.vitalityElixirTarget, 0)))
    };
}

/** How many elixirs of either kind the Rogue holds. */
function rogueElixirHeld() {
    var settings = rogueVitalityElixirSettings();
    return Math.max(0, quantity(settings.name)) + (settings.fallbackName ? Math.max(0, quantity(settings.fallbackName)) : 0);
}

/** A fallback elixir is only given back to the Merchant once the Rogue holds enough Hot Chocolate again (so it never gives away the elixir it is about to drink). */
function rogueSurplusFallbackElixir(item) {
    if (!rogueFallbackElixir(item)) return false;
    var settings = rogueVitalityElixirSettings();
    return quantity(settings.name) >= Math.max(1, settings.restockAt);
}

/** Same rule as a Trio member: below restockAt the request asks for target - held (Hot Chocolate and fallback elixirs together). */
function rogueVitalityElixirNeed() {
    var settings = rogueVitalityElixirSettings();
    var count = rogueElixirHeld();
    return count < settings.restockAt ? Math.max(0, settings.target - count) : 0;
}

function rogueElixirBuffActive() {
    var equipped = character.slots && character.slots.elixir;
    if (!equipped) return false;
    var expires = equipped.expires && new Date(equipped.expires).getTime();
    return !Number.isFinite(expires) || expires > Date.now();
}

/** Drinks one elixir whenever none is active (like the Trio does). Called once a second from rogueHousekeeping (RogueCrabFarm.90). */
function rogueUseElixirIfNeeded() {
    if (character.rip || rogueElixirUseActive || now() < rogueElixirRetryAt || rogueElixirBuffActive()) return false;
    if (rogueCourierTransferActive) return false;
    var name = rogueVitalityElixirName();
    var slot = -1;
    var candidates = [name, rogueFallbackElixirName()];
    for (var c = 0; c < candidates.length && slot < 0; c++) {
        if (!candidates[c]) continue;
        for (var i = 0; i < (character.items || []).length; i++) {
            var item = character.items[i];
            if (item && item.name === candidates[c] && !item.l && !item.b) { slot = i; name = candidates[c]; break; }
        }
    }
    if (slot < 0) return false;
    rogueElixirUseActive = true;
    rogueElixirRetryAt = now() + 5000;
    Promise.resolve().then(function () { return consume(slot); }).then(function (result) {
        if (result && (result.failed || result.success === false)) throw result;
        game_log("Rogue: drank " + name + " because the elixir buff was down.", "green");
        roguePublishState(true);
    }).catch(function (error) {
        game_log("Rogue: elixir use failed: " + ((error && (error.reason || error.message)) || "consume failed"), "orange");
    }).then(function () { rogueElixirUseActive = false; });
    return true;
}

/** what may be handed to the Merchant */
function rogueKeepItem(item) {
    if (!item || !item.name) return true;
    if (item.l || item.b) return true;
    if (rogueIsRareItemName(item.name)) return true;
    if (ROGUE_CONFIG.courier.keepItems.indexOf(item.name) !== -1) return true;
    if (/^(hpot|mpot)/.test(item.name)) return true;
    if (rogueFallbackElixir(item)) return !rogueSurplusFallbackElixir(item);
    if (!rogueFallbackElixirName() && (ROGUE_CONFIG.courier.vitalityElixirLegacyNames || []).indexOf(item.name) !== -1 &&
        item.name !== rogueVitalityElixirName()) return false;
    var definition = G.items && G.items[item.name];
    return !!(definition && ["pot", "elixir", "tracker", "computer", "tool", "stand"].indexOf(definition.type) !== -1);
}

/** Like the Trio client: everything that is not kept goes to the Merchant (pickupEverything: false = only pickupItems and the Rogue's own loot). */
function roguePickupItem(item) {
    if (!item || rogueKeepItem(item)) return false;
    if (ROGUE_CONFIG.courier.pickupEverything !== false) return !!(G.items && G.items[item.name]);
    if (ROGUE_CONFIG.courier.pickupItems.indexOf(item.name) !== -1) return true;
    return !!rogueStats.lootNames[item.name];
}

function rogueCourierManifest() {
    var result = [];
    (character.items || []).forEach(function (item) {
        if (!roguePickupItem(item)) return;
        result.push({ name: item.name, level: itemLevel(item), quantity: item.q || 1, disposition: "bank" });
    });
    return result;
}

function rogueNextTransferSlot(excludedItems) {
    for (var i = (character.items || []).length - 1; i >= 0; i--) {
        var item = character.items[i];
        if (!item || (Array.isArray(excludedItems) && excludedItems.indexOf(item.name) !== -1)) continue;
        if (roguePickupItem(item)) return i;
    }
    return -1;
}

/** what the Rogue asks for (same rules as a Trio member) */
function roguePotionMaintenanceNeeded() {
    var cfg = ROGUE_CONFIG.courier;
    var target = Math.max(0, Math.floor(cfg.potionTarget));
    var tolerance = Math.max(1, Math.floor(cfg.potionTolerance));
    var hp = quantity("hpot0"), mp = quantity("mpot0");
    return (hp <= cfg.potionRestockAt && target - hp >= tolerance) || (mp <= cfg.potionRestockAt && target - mp >= tolerance);
}

function roguePotionNeed(itemName) {
    if (!roguePotionMaintenanceNeeded()) return 0;
    var cfg = ROGUE_CONFIG.courier;
    var missing = Math.max(0, Math.floor(cfg.potionTarget) - quantity(itemName));
    return missing >= Math.max(1, Math.floor(cfg.potionTolerance)) ? missing : 0;
}

function rogueCriticallyLowOnPotions() {
    var critical = Math.max(0, ROGUE_CONFIG.courier.potionCritical);
    return quantity("hpot0") <= critical || quantity("mpot0") <= critical;
}

function rogueLuckState() {
    var buff = character.s && character.s.mluck;
    var remaining = buff ? Math.max(0, rogueNumber(buff.ms, 0)) : 0;
    return { remainingMs: remaining, wanted: !!ROGUE_CONFIG.courier.wantMluck && remaining < ROGUE_CONFIG.courier.mluckRefreshBelowMs };
}

function rogueCourierAvailable() {
    if (character.rip || rogueHopping) return false;
    return !(typeof rogueTaskLabel === "string" && /^(town|restock|retreat)/i.test(rogueTaskLabel));
}

function rogueBuildRequest() {
    var cfg = ROGUE_CONFIG.courier;
    var items = rogueCourierManifest();
    var free = rogueFreeSlots();
    var luck = rogueLuckState();
    var potionTrigger = roguePotionMaintenanceNeeded();
    var elixir = rogueVitalityElixirSettings();
    var elixirNeed = rogueVitalityElixirNeed();
    return {
        name: character.name,
        ctype: character.ctype,
        level: character.level,
        skin: character.skin,
        cx: character.cx || [],
        xp: character.xp || 0,
        max_xp: character.max_xp || 1,
        hp: character.hp, max_hp: character.max_hp, mp: character.mp, max_mp: character.max_mp,
        rip: !!character.rip,
        hpPotionCount: quantity("hpot0"),
        mpPotionCount: quantity("mpot0"),
        vitalityElixirCount: quantity(elixir.name),
        vitalityElixirFallbackName: elixir.fallbackName,
        vitalityElixirFallbackCount: elixir.fallbackName ? quantity(elixir.fallbackName) : 0,
        serverRegion: server.region,
        serverId: server.id,
        map: character.map,
        instance: character.in,
        x: character.x,
        y: character.y,
        setupComplete: true,
        scriptPaused: false,
        rogue: true,
        courier: {
            enabled: !!cfg.enabled,
            pickupExclusionsVersion: 1,
            available: rogueCourierAvailable(),
            trigger: potionTrigger || elixirNeed > 0 || free <= cfg.lowFreeSlots || items.length >= cfg.pickupMinStacks,
            potionTrigger: potionTrigger,
            hpNeeded: roguePotionNeed("hpot0"),
            mpNeeded: roguePotionNeed("mpot0"),
            vitalityElixirName: elixir.name,
            vitalityElixirCount: quantity(elixir.name),
            vitalityElixirFallbackName: elixir.fallbackName,
            vitalityElixirFallbackCount: elixir.fallbackName ? quantity(elixir.fallbackName) : 0,
            vitalityElixirRestockAt: elixir.restockAt,
            vitalityElixirTarget: elixir.target,
            vitalityElixirTrigger: elixirNeed > 0,
            vitalityElixirNeed: elixirNeed,
            critical: rogueCriticallyLowOnPotions() || rogueInventoryBlocked(),
            pickupCount: items.length,
            pickupItems: items,
            gearEquipped: 0,
            autoEquipUpgrades: false,
            autoEquipEmptyItems: [],
            preferredGear: {},
            freeSlots: free,
            mluckWanted: luck.wanted,
            mluckRemainingMs: luck.remainingMs
        },
        equipment: {},
        updatedAt: now()
    };
}

/** Equipped gear for the Merchant's Party Frames (click the Rogue's portrait). Written when it changes and at least once a minute. */
function roguePublishEquipment(t) {
    if (typeof rogueEquipmentKey !== "function" || typeof ROGUE_EQUIPMENT_SLOTS === "undefined") return;
    var slots = {};
    ROGUE_EQUIPMENT_SLOTS.forEach(function (slot) {
        var item = character.slots && character.slots[slot];
        slots[slot] = item ? JSON.parse(JSON.stringify(item)) : null;
    });
    var signature = JSON.stringify(slots);
    if (signature === rogueEquipmentSignature && t - rogueEquipmentPublishedAt < 60000) return;
    if (!rogueEquipmentKeyName) rogueEquipmentKeyName = rogueEquipmentKey(character.name);
    set(rogueEquipmentKeyName, { name: character.name, slots: slots, updatedAt: t });
    rogueEquipmentSignature = signature;
    rogueEquipmentPublishedAt = t;
}

function roguePublishState(force) {
    var t = now();
    if (!force && t - rogueLastPublishAt < ROGUE_CONFIG.courier.publishEveryMs) return;
    rogueLastPublishAt = t;
    var w = rogueWindow(ROGUE_CONFIG.server.sampleWindowMs);
    set(ROGUE_REQUEST_KEY, rogueBuildRequest());
    set(ROGUE_PRESENCE_KEY, {
        name: character.name,
        ctype: character.ctype,
        serverRegion: server.region,
        serverId: server.id,
        map: character.map,
        x: character.x,
        y: character.y,
        phase: typeof roguePhase === "string" ? roguePhase : "",
        kph: Math.round(w.kph),
        mode: "solo",
        updatedAt: t
    });
    try { roguePublishEquipment(t); } catch (_) { }
}

/** during a Merchant visit */
function rogueMerchantCourierState() {
    var state = get(ROGUE_MERCHANT_COURIER_KEY);
    if (!state || state.merchant !== ROGUE_CONFIG.merchant || !state.updatedAt || now() - state.updatedAt > 15000) return null;
    return state;
}

function rogueCollectGold(courier) {
    if (!ROGUE_CONFIG.courier.sendGold) return false;
    var tripId = courier && courier.tripId;
    if (!tripId) return false;
    if (rogueGoldTransferActive) return true;
    if (rogueGoldTransfer && rogueGoldTransfer.tripId === tripId &&
        ["pending", "paid"].indexOf(rogueGoldTransfer.status) !== -1) return false;
    if (rogueGoldTransfer && rogueGoldTransfer.tripId === tripId && rogueGoldTransfer.status === "failed" &&
        now() < (rogueGoldTransfer.retryAt || 0)) return false;
    var reserve = Math.max(0, Math.floor(rogueNumber(courier.goldReserve, 250000)));
    var amount = Math.max(0, Math.floor(character.gold) - reserve);
    if (!amount) return false;

    rogueGoldTransfer = { tripId: tripId, amount: amount, status: "pending", startedAt: now() };
    set(ROGUE_GOLD_KEY, rogueGoldTransfer);
    rogueGoldTransferActive = true;
    send_gold(ROGUE_CONFIG.merchant, amount)
        .then(function (result) {
            if (result && (result.failed || result.success === false)) throw result;
            rogueGoldTransfer.status = "paid";
            rogueGoldTransfer.paidAt = now();
            set(ROGUE_GOLD_KEY, rogueGoldTransfer);
            game_log("Rogue: handed " + amount.toLocaleString() + " gold to " + ROGUE_CONFIG.merchant + ".", "green");
        })
        .catch(function (error) {
            rogueGoldTransfer.status = "failed";
            rogueGoldTransfer.retryAt = now() + 5000;
            set(ROGUE_GOLD_KEY, rogueGoldTransfer);
            game_log("Rogue: gold hand-over failed: " + ((error && (error.reason || error.message)) || "send failed"), "orange");
        })
        .then(function () { rogueGoldTransferActive = false; });
    return true;
}

/** Non-blocking: farming continues while the Merchant is next to us. One stack per call, like the Trio client. */
function rogueHandleCourierService() {
    if (!ROGUE_CONFIG.courier.enabled || character.rip) return;
    var courier = rogueMerchantCourierState();
    if (!courier || ["rendezvous", "delivering", "servicing"].indexOf(courier.phase) === -1 ||
        courier.currentMember !== character.name || !courier.tripId ||
        courier.serverRegion !== server.region || courier.serverId !== server.id) return;
    var merchant = get_player(ROGUE_CONFIG.merchant);
    var range = rogueClamp(rogueNumber(ROGUE_CONFIG.courier.serviceRange, 350), 50, 400);
    if (!merchant || merchant.rip || merchant.map !== character.map || distance(character, merchant) > range) {
        rogueCourierStatus = "Merchant on its way";
        return;
    }
    rogueLastCourierServiceAt = now();
    rogueCourierStatus = "Merchant here (" + courier.phase + ")";
    if (courier.phase !== "servicing" || rogueCourierTransferActive || now() < rogueCourierRetryAt) return;
    if (rogueCollectGold(courier)) return;
    var slot = courier.pickupAllowed === false ? -1 : rogueNextTransferSlot(courier.pickupExcludedItems);
    if (slot === -1) return;
    if (typeof courier.freeSlots !== "number" || courier.freeSlots <= 0) return;
    var item = character.items[slot];
    if (!item || !roguePickupItem(item)) return;
    rogueCourierTransferActive = true;
    send_item(ROGUE_CONFIG.merchant, slot, item.q || 1)
        .then(function (result) {
            if (result && (result.failed || result.success === false)) throw result;
        })
        .catch(function (error) {
            rogueCourierRetryAt = now() + 1500;
            game_log("Rogue: courier pickup failed: " + ((error && (error.reason || error.message)) || "send failed"), "orange");
        })
        .then(function () { rogueCourierTransferActive = false; roguePublishState(true); });
}

/** no Merchant: buy potions ourselves */
function rogueSelfRestockDue() {
    if (!rogueCriticallyLowOnPotions()) { rogueCriticalSince = 0; return false; }
    var cfg = ROGUE_CONFIG.courier;
    if (!rogueCriticalSince) rogueCriticalSince = now();
    if (now() - rogueCriticalSince < cfg.selfRestockAfterMs) return false;
    if (now() - rogueLastCourierServiceAt < cfg.selfRestockAfterMs) return false;
    if (rogueMerchantHoldsHop()) return false;
    return character.gold > cfg.selfRestockGoldReserve + 1000;
}

async function rogueSelfRestock() {
    var cfg = ROGUE_CONFIG.courier;
    var npc = typeof find_npc === "function" ? find_npc("fancypots") : null;
    if (!npc) throw new Error("the potion seller was not found");
    game_log("Rogue: the Merchant has not helped for a while, buying potions myself.", "orange");
    if (!(await alNpcReady(npc, "fancypots"))) await smart_move({ map: npc.map, x: npc.x, y: npc.y });
    var price = Math.max(1, (G.items.hpot0 && G.items.hpot0.g) || 20);
    var budget = Math.max(0, character.gold - cfg.selfRestockGoldReserve);
    var wantHp = Math.max(0, Math.floor(cfg.potionTarget) - quantity("hpot0"));
    var wantMp = Math.max(0, Math.floor(cfg.potionTarget) - quantity("mpot0"));
    var affordable = Math.floor(budget / price);
    var buyHp = Math.min(wantHp, Math.floor(affordable / 2));
    var buyMp = Math.min(wantMp, Math.max(0, affordable - buyHp));
    if (buyHp > 0) await buy("hpot0", buyHp);
    if (buyMp > 0) await buy("mpot0", buyMp);
    rogueCriticalSince = 0;
    game_log("Rogue: bought " + buyHp + " HP and " + buyMp + " MP potions.", "green");
}
