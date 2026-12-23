# 🗡️ In-game scripts | Merchant and Trio for Adventure Land

**A Merchant and a team of Warrior, Priest and Ranger that fight, supply and equip each other.** An optional Rogue farms on its own or joins the team. The same scripts run in the browser and in [CaracAL+](../CaracAL-Plus/README.md), which takes them from this folder by itself.

## Install in the game

1. Save every file in `codes` in the CODE slot that its name ends with: `Shared.1.js` goes into slot 1, `Combat.3.js` into slot 3.
2. Open the CODE of each character and paste its start file:

| Character | File |
| --- | --- |
| Merchant | `characters/MerchantMain.js` |
| Warrior, with all windows | `characters/TrioWarriorMain.js` |
| Priest and Ranger, no windows | `characters/TrioFollowerMain.js` |
| Rogue | `characters/RogueMain.js` |

3. Start CODE on each character.

To choose between the windows and the light version, change one line in the start file: `var trioModuleSlots = trioModuleSlotsFull;` or `trioModuleSlotsLite`. In the Merchant's file it is `merchantModuleSlots`.

## Your characters

No names are written into the scripts. They take the highest character of each class in your account. To choose others, run this once in the CODE of each character:

```js
alSetTeam({ merchant: "Name", warrior: "Name", priest: "Name", ranger: "Name" })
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
