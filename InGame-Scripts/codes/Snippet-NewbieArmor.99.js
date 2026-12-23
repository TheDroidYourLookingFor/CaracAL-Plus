if (typeof newbie_armor_upgrade_running === "undefined") {
	newbie_armor_upgrade_running = false;
}

if (newbie_armor_upgrade_running) {
	game_log("Gear upgrade script is already running.");
} else {
	newbie_armor_upgrade_running = true;

	(async function () {
		var TARGET_LEVEL = 7;
		var GEAR = ["coat", "pants", "gloves", "shoes", "helmet"];
		var SCROLL = "scroll0";
		var SCROLL_BATCH = 20;
		var BANK_TOP_UP = 100000;

		function level_of(item) {
			return (item && item.level) || 0;
		}

		function best_item_index(name) {
			var best = -1;
			var best_level = -1;

			for (var i = 0; i < character.items.length; i++) {
				var item = character.items[i];

				if (item && item.name === name && level_of(item) > best_level) {
					best = i;
					best_level = level_of(item);
				}
			}

			return best;
		}

		function price_of(name) {
			return (G.items[name] && G.items[name].g) || 0;
		}

		function error_text(error) {
			if (!error) return "unknown error";
			if (error.message) return error.message;
			if (error.reason) return error.reason;

			try {
				return JSON.stringify(error);
			} catch (e) {
				return String(error);
			}
		}

		async function ensure_gold(amount) {
			if (character.gold >= amount) return;

			var needed = amount - character.gold;

			await smart_move("bank");

			if (!character.bank) {
				throw new Error("Could not access the bank.");
			}

			var bank_gold = character.bank.gold || 0;

			if (bank_gold < needed) {
				throw new Error(
					"Not enough gold. Need " + needed +
					", but the bank only has " + bank_gold + "."
				);
			}

			var withdrawal = Math.min(
				bank_gold,
				Math.max(needed, BANK_TOP_UP)
			);

			await bank_withdraw(withdrawal);
			await smart_move("main");

			if (character.gold < amount) {
				throw new Error("Bank withdrawal did not provide enough gold.");
			}
		}

		async function buy_at(place, name, quantity_to_buy) {
			var total_cost = price_of(name) * quantity_to_buy;

			await smart_move(place);
			await ensure_gold(total_cost);
			await smart_move(place);

			var result = await buy(name, quantity_to_buy);

			game_log(
				"Bought " + quantity_to_buy + " " + name +
				" for " + total_cost + " gold."
			);

			return result;
		}

		async function ensure_gear(name) {
			if (best_item_index(name) === -1) {
				await buy_at("basics", name, 1);
			}
		}

		async function ensure_scrolls() {
			if (quantity(SCROLL) <= 0) {
				await buy_at("scrolls", SCROLL, SCROLL_BATCH);
			}
		}

		async function upgrade_gear(name) {
			while (true) {
				var item_index = best_item_index(name);

				if (item_index === -1) {
					await buy_at("basics", name, 1);
					continue;
				}

				if (level_of(character.items[item_index]) >= TARGET_LEVEL) {
					return;
				}

				await ensure_scrolls();
				await smart_move("upgrade");

				item_index = best_item_index(name);
				var scroll_index = locate_item(SCROLL);

				if (item_index === -1 || scroll_index === -1) {
					continue;
				}

				var result = await upgrade(item_index, scroll_index);

				if (result && result.success) {
					game_log(
						name + " upgraded to +" + result.level + "."
					);
				} else {
					game_log(
						name + " upgrade failed; the item was destroyed."
					);
				}
			}
		}

		try {
			game_log("Starting the newbie armor upgrade script.");

			for (var i = 0; i < GEAR.length; i++) {
				await ensure_gear(GEAR[i]);
			}

			for (var j = 0; j < GEAR.length; j++) {
				await upgrade_gear(GEAR[j]);
			}

			game_log("All gear has been upgraded to +" + TARGET_LEVEL + ".");
		} catch (error) {
			game_log("Script stopped: " + error_text(error));
		} finally {
			newbie_armor_upgrade_running = false;
		}
	})();
}