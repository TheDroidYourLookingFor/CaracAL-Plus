(function checkTrioClientModules() {
    var required = [
        [69, "TrioMaintenance", "maintenanceNeeded"],
        [71, "TrioCourierService", "handleCourierService"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Trio client parts not loaded: " + missing.join(", ") +
        ". Check trioModuleSlotsFull / trioModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

function hasItemAnywhere(itemName) {
    if (locate_item(itemName) !== -1) return true;

    for (var slotName in character.slots) {
        var equipped = character.slots[slotName];
        if (equipped && equipped.name === itemName) return true;
    }

    return false;
}

function findUnlockedLevelZeroItem(itemName) {
    return character.items.findIndex(function (item) {
        return item && item.name === itemName && (item.level || 0) === 0 && !item.l;
    });
}

function cheapestRecoveredItem(items, itemName) {
    var matches = (items || []).filter(function (item) {
        return item && item.name === itemName && !item.l;
    });
    matches.sort(function (a, b) {
        return (a.q || 1) - (b.q || 1);
    });
    return matches.length ? matches[0] : null;
}

async function buyFireEssence() {
    if (findUnlockedLevelZeroItem("essenceoffire") !== -1) return true;

    if (tutorialProgress.firebladeSearched) return false;

    if (typeof get_secondhands === "function" && typeof buy_secondhand === "function") {
        try {
            await alGoToNpc("secondhands");
            var ponty = await get_secondhands();
            var secondhand = cheapestRecoveredItem(ponty.items, "essenceoffire");
            if (secondhand) {
                var pontyCost = (G.items.essenceoffire.g || 0) * 2 * (secondhand.q || 1);
                var craftCost = (G.craft.fireblade && G.craft.fireblade.cost) || 0;
                if (character.gold >= pontyCost + craftCost) {
                    await buy_secondhand(secondhand);
                    game_log("Bought Essence of Fire from Ponty.", "green");
                } else {
                    game_log("Need about " + (pontyCost + craftCost) +
                        " gold for Ponty's essence and the craft.", "orange");
                }
            }
        } catch (error) {
            game_log("Ponty essence search failed: " +
                (error.reason || error.message || "unavailable"), "orange");
        }
    }

    if (findUnlockedLevelZeroItem("essenceoffire") !== -1) return true;

    if (typeof get_lost_and_found === "function" &&
        typeof buy_lost_and_found === "function") {
        try {
            await alGoToNpc("lostandfound");
            var found = await get_lost_and_found();
            var recovered = cheapestRecoveredItem(found.items, "essenceoffire");
            if (recovered) {
                var recoveredCost = (G.items.essenceoffire.g || 0) * 4 * (recovered.q || 1);
                var recoveredCraftCost = (G.craft.fireblade && G.craft.fireblade.cost) || 0;
                if (character.gold >= recoveredCost + recoveredCraftCost) {
                    await buy_lost_and_found(recovered);
                    game_log("Bought Essence of Fire from Lost & Found.", "green");
                } else {
                    game_log("Need about " + (recoveredCost + recoveredCraftCost) +
                        " gold for the recovered essence and the craft.", "orange");
                }
            }
        } catch (error) {
            game_log("Lost & Found essence search failed: " +
                (error.reason || error.message || "unavailable"), "orange");
        }
    }

    if (findUnlockedLevelZeroItem("essenceoffire") === -1) {
        game_log("No Essence of Fire is currently listed for resale.", "orange");
        tutorialProgress.firebladeSearched = true;
        saveTutorialProgress();
        return false;
    }
    return true;
}

async function make_fireblade() {
    show_json(G.craft.fireblade);

    if (hasItemAnywhere("fireblade") || tutorialProgress.firebladeCrafted) {
        return false;
    }

    var blade = findUnlockedLevelZeroItem("blade");
    if (blade === -1) {
        await alGoToNpc("basics");
        await buy("blade", 1);
        blade = findUnlockedLevelZeroItem("blade");
    }

    await buyFireEssence();
    var essence = findUnlockedLevelZeroItem("essenceoffire");
    if (blade === -1 || essence === -1) {
        game_log("Missing an unlocked level-0 Blade or Essence of Fire", "orange");
        return;
    }

    var craftCost = G.craft.fireblade.cost || 0;
    if (character.gold < craftCost) {
        game_log("Need " + craftCost + " gold to craft a Fiery Blade", "orange");
        return;
    }

    await alGoToNpc("craftsman");

    var result = await craft(blade, essence, null, null, null, null, null, null, null);
    show_json(result);
    tutorialProgress.firebladeCrafted = true;
    saveTutorialProgress();
    return true;
}

async function inspect_fireblade_dismantle() {
    if (tutorialProgress.dismantleInspected) return;
    var slot = locate_item("fireblade");
    if (slot === -1) {
        game_log("No inventory Fiery Blade to inspect for dismantling", "gray");
        return;
    }
    if (character.items[slot].l) {
        game_log("The Fiery Blade is locked; it cannot be dismantled", "gray");
        return;
    }

    show_json(G.dismantle.fireblade);
    tutorialProgress.dismantleInspected = true;
    saveTutorialProgress();

    var CONFIRM_DISMANTLE = false;
    if (!CONFIRM_DISMANTLE) return;
    show_json(await dismantle(slot));
}

async function runWarriorTutorialExtras() {
    try {
        await make_fireblade();
    } catch (error) {
        game_log(error.reason || error.message || "Crafting could not start");
    }

    try {
        await inspect_fireblade_dismantle();
    } catch (error) {
        game_log(error.reason || error.message || "Dismantle inspection failed");
    }

}

async function runStartupSetup() {

    if (needsTownTrip()) {
        game_log("Startup town trip needed — " + startupTownReasonText() + ".", "gray");
        try {
            if (await stock_up()) game_log("Stocked basic HP and MP potions.", "green");
        } catch (error) {
            game_log(error.reason || error.message || "Potion stock-up failed", "orange");
        }
        if (scriptPaused) { setupStarted = false; return; }

        try {
            await setupStarterGear();
        } catch (error) {
            game_log(error.reason || error.message || "Starter gear setup failed", "orange");
        }
        if (scriptPaused) { setupStarted = false; return; }

        try {
            await sellJunkItems();
        } catch (error) {
            game_log(error.reason || error.message || "Junk selling failed", "orange");
        }
        if (scriptPaused) { setupStarted = false; return; }

        if (character.name === CONFIG.tutorialCharacter) {
            await runWarriorTutorialExtras();
        }
    } else {
        if (CONFIG.courierEnabled && inventoryNearlyFull() && courierTransferManifest().length) {
            game_log("Startup town trip skipped — requesting courier inventory service.", "green");
        } else {
            game_log("Potions and gear OK — skipping town trip.", "green");
        }
        await equipStarterLoadout();
    }
    if (scriptPaused) { setupStarted = false; return; }

    setupComplete = true;
    var stagger = role === "ranger" ? 5 * 60 * 1000 : (role === "priest" ? 10 * 60 * 1000 : (role === "rogue" ? 150 * 1000 : 0));
    nextMaintenanceAt = now() + CONFIG.maintenanceEveryMs + stagger;
    nextMaintenanceAttemptAt = now() + MAINTENANCE_RETRY_BACKOFF_MS;
    publishOwnState();
    maintainParty();
}

trioOn("item_received", queueCourierEquipment);

trioPersistLocalEquipmentSnapshot(true);

trioInterval(function () { trioPersistLocalEquipmentSnapshot(false); }, 30000);

trioOn("cm", function (msg) {
    if (!msg || msg.name !== TRIO_MERCHANT_NAME || !msg.message) return;
    var request = msg.message;
    if (request.type !== MERCHANT_TRIO_INVENTORY_REQUEST_TYPE || !request.requestId) return;
    var items = trioMerchantInventorySnapshot();
    send_cm(msg.name, {
        type: MERCHANT_TRIO_INVENTORY_RESPONSE_TYPE,
        requestId: request.requestId,
        name: character.name,
        items: items,
        size: items.length,
        slots: trioMerchantEquipmentSnapshot(),
        gold: Math.max(0, Math.round(character.gold || 0)),
        updatedAt: now()
    });
});

publishOwnState(ownState());

game_log("Beginner trio active as " + role + ".", "green");

trioActivity("system", "Trio automation started for " + character.name + " as " + role + ".", "success");

trioInterval(mainLoop, 300);

scheduleTrioCombat(300);

trioInterval(function () {
    var state = ownState();
    publishOwnState(state);
}, CONFIG.statePublishEveryMs);

trioInterval(maintainParty, 10000);

maintainParty();
