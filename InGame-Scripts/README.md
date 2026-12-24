# 🗡️ In-game scripts | Merchant and Trio for Adventure Land

**A Merchant and up to three fighters of any class that fight, supply and equip each other.** A Rogue can also farm on his own. The same scripts run in the browser and in CaracAL+, which already contains them.

## Install in the game

1. Save every file in `codes` in the CODE slot that its name ends with: `Shared.1.js` goes into slot 1, `Combat.3.js` into slot 3.
2. Open the CODE of each character and paste its start file:

| Character | File |
| --- | --- |
| Merchant | `characters/MerchantMain.js` |
| Leader (the Warrior, if you have one), with all windows | `characters/TrioWarriorMain.js` |
| Other fighters, no windows | `characters/TrioFollowerMain.js` |
| Rogue | `characters/RogueMain.js` |

3. Start CODE on each character.

To choose between the windows and the light version, change one line in the start file: `var trioModuleSlots = trioModuleSlotsFull;` or `trioModuleSlotsLite`. In the Merchant's file it is `merchantModuleSlots`.

## Your characters

No names are written into the scripts. They take the highest character of each class in your account. To choose others, run this once in the CODE of each character:

```js
alSetTeam({ merchant: "Name", members: ["Name", "Name", "Name"] })
```

In CaracAL+ the team comes from its setup.

## Before the first run

Look at the Merchant's windows first. He banks, sells, buys and upgrades by the rules there, and keeps doing so on his own.

| Settings | File |
| --- | --- |
| Merchant: potions, bank, stand, upgrades, couriers | `MerchantConfig.80.js` |
| Team: healing limits, targets, supplies | `TrioConfig.48.js` |
| Rogue | `RogueConfig.85.js` |

Values changed in the windows are saved and win over the files.

## Extras

These are not part of the team and run alone:

| File | Does |
| --- | --- |
| `FireUpgrade.26.js` | Upgrades fire weapons in the bag |
| `Halloween-Combine.28.js` | Upgrades and compounds Halloween items |
| `Snippet-Dismantle.100.js` | Dismantles fire weapons |
| `Snippet-NewbieArmor.99.js` | Buys a set of basic armor and upgrades it to +7 |

## Credits and contributing

Part of [CaracAL+](https://github.com/TheDroidYourLookingFor/CaracAL-Plus). Fork and submit pull requests for additions, or create issues for questions, feedback, or help.

### Merchant boss fights and leveling

Load slots 81 and 84 with the merchant loader. Configure `bossHunt` and `donation` in `MerchantConfig.80.js` before starting. Saved settings take precedence. Both features start off with zero spending authority.

- Carry a Golden Dart Gun and select bosses on the current server. Set a default encounter budget or fill in individual limits. A zero individual limit uses the default. Uncheck a boss to skip it. Each shot reserves twice the current attack stat before firing. The game calculates the final charge, so a stat change in flight can change the cost. Failed or unconfirmed shots still count toward the limit. The Merchant yields to deliveries and stops firing at low HP or when targeted. Boss participation can earn loot but gives no combat XP.
- Set a level target, a minimum XP rate and a **cumulative** donation budget. The script requests only the gold still needed at the quoted rate, up to the available funds and limits. A daily cap of zero allows the whole budget in one day. There is no one-minute pause between successful donations. The game sets the final rate when it accepts the donation. A server can cross a treasury threshold after the quote.
- Keep the carried reserve below the gold the Merchant normally carries. Optional withdrawals also require banking enabled and respect the bank reserve. Optional Ponty checks use existing sweep stops at the best rate. They never initiate a server change.
- Budgets are recorded in the Merchant's script storage. Review reserved amounts and recent donation results before raising limits. An unconfirmed donation stays reserved. Disable spending before resetting or restoring storage, which can reset these records.

## Combat settings

Open the class options in CaracAL+ to choose skills and mana limits. Mage, Priest and Ranger can enable kiting independently. It starts off for all three. Orbit distance is a percentage of attack range (20–90%, default 40%). Raid bosses and cave runs keep their own positioning. The Priest prioritizes healing.

### Warrior weapons

In Warrior Options, select farming and boss hands, then enable Automatic weapon swaps and apply. Carry both sets and leave a bag slot free. The highest-level matching copies are used. Selecting the same weapon twice requires two copies. Original hand refers to what was equipped at activation. Disabling swaps restores those hands. A two-handed main weapon clears the off hand.

Cleave requires an axe or scythe and two safe targets. Stomp requires a Basher and a nearby party member below the configured HP threshold. Enable multi-target attacks and the corresponding skills. Optional Sugar Rush swaps use a Candy Cane Sword or Lolipop Mace in the off hand and leave shields alone. The courier keeps swap weapons on the Warrior while swapping is enabled.
