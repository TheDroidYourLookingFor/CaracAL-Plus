(async function () {
    var fieryWeapons = {
        fireblade: true,
        firebow: true,
        firestaff: true,
        firestars: true
    };

    var count = 0;

    while (true) {
        var slot = -1;

        for (var i = 0; i < character.items.length; i++) {
            var item = character.items[i];

            if (item &&
                fieryWeapons[item.name] &&
                !item.l && !item.b) {
                slot = i;
                break;
            }
        }

        if (slot === -1) break;

        var itemName = character.items[slot].name;
        var result = await Promise.resolve(dismantle(slot));

        if (result && (result.failed || result.success === false)) {
            game_log("Dismantling stopped: " + (result.reason || "request failed"), "orange");
            break;
        }

        count++;
        game_log("Dismantled " + itemName, "green");
    }

    game_log("Finished. Dismantled " + count + " fiery weapon(s).", "gray");
})();