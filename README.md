![CaracAL+](CaracAL-Plus/docs/banner.svg)

# ⚔️ CaracAL+ | Headless team runner for Adventure Land

**Run a Merchant and up to three fighters of any class without a browser window, and watch them from anywhere in a live dashboard.** The in-game scripts that play the characters are included.

![The Live view: the team in a fight, with health, bags and charts](CaracAL-Plus/docs/live.jpg)

[Play Adventure Land](https://adventure.land/) · [Quick start](#quick-start) · [In-game scripts](InGame-Scripts/README.md) · [Report a problem](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues)

CaracAL+ builds on [caracAL](https://github.com/numbereself/caracAL), the Node.js client for Adventure Land. It adds a dashboard, a setup page, the game client in your browser and a complete set of scripts for the whole team.

## What is inside

| Folder | For |
| --- | --- |
| [`CaracAL-Plus`](CaracAL-Plus/README.md) | Running the team without a browser, with the dashboard. Complete on its own: the scripts are already in its `CODE` folder |
| [`InGame-Scripts`](InGame-Scripts/README.md) | A clean copy of the Merchant and Trio scripts, to paste into the game's CODE. Works without CaracAL+ |

## Features

**Live view.** The camera stays centered on the selected character across maps and floors. Attacks and hits no longer shake the spectator camera. Your characters on the real game map, with health, gear, bags, bank, combat text, and charts for gold, XP, damage and kills.

![Combat text over a fight](CaracAL-Plus/docs/combat.gif)

**Any team.** Take a Warrior, a Priest and a Ranger, three Mages, or a single character. They hunt together, pick targets by XP and gold, take Daisy's monster hunts, fight world bosses and run the Cave of Many Dreams. Followers use the leader's turns around obstacles. CaracAL+ briefly waits at turns and map crossings for slower teammates when safe.

![Choosing the team in the setup](CaracAL-Plus/docs/team.gif)

**A working Merchant.** Banks, sells, upgrades, compounds, fishes, mines, exchanges, casts Merchant's Luck, checks Ponty and delivers potions and gear to the team, all by rules that you set.

**Settings in the browser.** Loot rules, upgrade lists with minimum chances and scroll limits, hunt choices and class options, without editing files.

![A tour of the windows: controls, merchant, hunt, crafting, bestiary, gear tiers, market and graphs](CaracAL-Plus/docs/menus.gif)

<details>
<summary>More pictures</summary>

![Graphs of gold, XP, damage, healing, kills and items](CaracAL-Plus/docs/graphs.jpg)

![The Live view in the ZZZ theme](CaracAL-Plus/docs/theme-zzz.jpg)

</details>

**Private by default.** The pages need a login and are open to your own computer only, until you choose otherwise.

## Quick start

1. Install [Node.js](https://nodejs.org/) 22 or newer.
2. Download this repository and unpack it, or clone it:

```text
git clone https://github.com/TheDroidYourLookingFor/CaracAL-Plus.git
```

3. Open the folder `CaracAL-Plus`. Windows: double-click `start.bat`. Linux and macOS: run `sh start.sh`.
4. Open the address that the window shows and type in the setup code beside it.

![Setup page](CaracAL-Plus/docs/setup.png)

The setup page asks for your Adventure Land login, your characters, a login for the dashboard and who may open it. Your game password goes to adventure.land only and is not saved. The first start downloads the game client, which takes a few minutes.

| Page | Address |
| --- | --- |
| Dashboard | `http://localhost:9024/` |
| Game client | `http://localhost:8088/` |

> **Look at the settings before you start the characters.** The Merchant sells, buys, banks and upgrades by the rules in the dashboard's Merchant windows. Unless you ticked "Start the characters right away", every character waits until you start it.

More: [start options, Docker, rented servers, settings and troubleshooting](CaracAL-Plus/README.md).

`CaracAL-Plus/.env` holds your game session, which opens your account. **Never share it.**

## Credits

- [caracAL](https://github.com/numbereself/caracAL) by numbereself, MIT licence, in `CaracAL-Plus/vendor/caracAL`.
- Parts of the Live view follow the caracAL version by MooTheCows, also MIT.
- The world of the 3D view is built by the [3D World Explorer](https://github.com/Alenael/alenael.github.io) by Alenael, MIT licence, and drawn with [three.js](https://threejs.org), MIT licence, both in `CaracAL-Plus/vendor/caracAL/vendor`.
- Adventure Land and its graphics belong to its makers. This repository contains none of them apart from the screenshots; the client is downloaded from adventure.land.

## Contributing

Fork and submit pull requests for additions. [Create issues](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues) for questions, feedback, or help. Leave `.env` and your logs out of both.

## License

GNU General Public License v3.0, see [LICENSE](LICENSE). The files taken from caracAL stay under the MIT licence in `CaracAL-Plus/vendor/caracAL/LICENSE`.
