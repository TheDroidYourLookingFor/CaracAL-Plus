![CaracAL+](docs/banner.svg)

# ⚔️ CaracAL+ | Headless team runner for Adventure Land

**Run a Merchant and up to three fighters of any class without a browser window, and watch them from anywhere in a live dashboard.** The in-game scripts that play the characters are included.

![The Live view: the team in a fight, with health, bags and charts](docs/live.jpg)

[Play Adventure Land](https://adventure.land/) · [Quick start](#quick-start) · [In-game scripts](CODE/adventureland/README.md) · [Report a problem](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues)

CaracAL+ builds on [caracAL](https://github.com/numbereself/caracAL), the Node.js client for Adventure Land. It adds a dashboard, a setup page, the game client in your browser and a complete set of scripts for the whole team.

## Features

Merchant Hub and Combat Hub each remember one window size and position per browser. Resize either Hub once and its tabs share that layout. Switching tabs also keeps the window maximized until you restore it.

**Live view.** Your characters on the real game map, with health, gear, bags, bank, combat text, and charts for gold, XP, damage and kills.

In Live settings, enable **3D View** to follow the selected character in perspective. Right-drag or drag with two fingers to orbit, use the wheel or pinch to zoom, and double-click to reset. Adjust lighting, shadows and the focus ring there. Auto weather adds snow in winter areas. These effects run in your browser. The standard view remains available if WebGL is unavailable.

![Combat text over a fight](docs/combat.gif)

The 3D viewer estimates slopes, shorelines and interior walls from the game's 2D tiles. Elevation is visual only. Movement, combat range and pathfinding still use the original map.

**Any team.** Take a Warrior, a Priest and a Ranger, three Mages, or a single character. They hunt together, pick targets by XP and gold, take Daisy's monster hunts, fight world bosses and run the Cave of Many Dreams.

![Choosing the team in the setup](docs/team.gif)

**A working Merchant.** Banks, sells, upgrades, compounds, fishes, mines, exchanges, casts Merchant's Luck, checks Ponty and delivers potions and gear to the team, all by rules that you set.

**Settings in the browser.** Loot rules, upgrade lists with minimum chances and scroll limits, hunt choices and class options, without editing files.

![A tour of the windows: controls, merchant, hunt, crafting, bestiary, gear tiers, market and graphs](docs/menus.gif)

<details>
<summary>More pictures</summary>

![Graphs of gold, XP, damage, healing, kills and items](docs/graphs.jpg)

![The Live view in the ZZZ theme](docs/theme-zzz.jpg)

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

![Setup page](docs/setup.png)

The setup page asks for your Adventure Land login, your characters, a login for the dashboard and who may open it. Your game password goes to adventure.land only and is not saved. The first start downloads the game client, which takes a few minutes.

| Page | Address |
| --- | --- |
| Dashboard | `http://localhost:9024/` |
| Game client | `http://localhost:8088/` |

> **Look at the settings before you start the characters.** The Merchant sells, buys, banks and upgrades by the rules in the dashboard's Merchant windows. Unless you ticked "Start the characters right away", every character waits until you start it.

## Start options

`start.bat` takes the same options.

| Command | Use |
| --- | --- |
| `sh start.sh` | Start. Opens the setup page the first time |
| `sh start.sh --setup` | Set up again, for example when the session is no longer valid |
| `sh start.sh --setup-terminal` | Answer the questions in the terminal, without a browser |
| `sh start.sh --setup --remote` | Open the setup page from another device on your home network |

## Your team

In Combat Hub, select **Trio** or **Lone Wolf** before editing a hunt or class options. Each solo fighter has a separate target and settings queue. You can set a target before the first solo run. Team actions follow the active roster, including temporary event swaps. If a role changes while a form is open, check the selected role before saving.

When Lone Wolf switches to a team for an event, fighters wait for the other active fighters to log in before traveling. They can defend themselves during the wait. The wait expires after 45 seconds if the coordinator stops responding.

One merchant and up to three fighters play at a time, the limit of the game. Any mix works: a merchant with three Mages, a Warrior and a Priest, or a single character without a merchant.

- A Warrior leads and takes the hits. Without one, the first fighter of the list chooses the targets.
- Warrior settings leave **Send equal-level spare weapons to Merchant** off by default. Enable it only if you want the courier to collect extra matching copies beyond the weapons needed for your loadouts.
- A Priest heals everybody. Teams without one hunt weaker monsters in Auto mode.
- Without a merchant, each fighter buys potions and sells junk himself.
- The daily cave needs three fighters.

## Change the setup later

Open the dashboard's **CaracAL Settings** and choose **Open setup**. The setup opens in a window with your saved answers, so you only fill in what changed: a new game password, another API token, other characters, ports or a new dashboard password. CaracAL+ then restarts by itself.

When Adventure Land no longer accepts your saved login, the setup page opens instead of the dashboard, with a new setup code in the start window.

## Docker

```text
docker compose up -d
docker compose logs caracal
```

The log shows the setup code. The pages are published on this computer only; set `PUBLISH_ADDRESS=0.0.0.0` to open them to your network. The folder must belong to user 1000, or set `APP_UID` and `APP_GID`. Keep the ports at 9024 and 8088 in the setup.

## On a rented server

Do not send your login over plain http. Choose one of these:

- **Tunnel:** run `ssh -L 9024:localhost:9024 -L 8088:localhost:8088 you@your-server` and use the pages on your own computer.
- **Your own domain:** choose "The internet, with my own domain" in the setup and put a web server with https in front. `Caddyfile.example` shows the two addresses it needs.

## Settings file

The setup writes `.env`. You can change it by hand and start again.

| Name | Meaning |
| --- | --- |
| `TEAM_MERCHANT` | Your merchant, or `none` |
| `TEAM_TRIO` | Up to three fighters of any class, with commas between the names, or `none` |
| `TEAM_REALM` | Server a character starts on until you choose another in the dashboard |
| `TEAM_AUTOSTART` | `true` starts the characters together with CaracAL+ |
| `PI_PUBLIC_VIEW` | `true` lets visitors look without logging in. They cannot change anything |
| `CARACAL_BIND_HOST` | `127.0.0.1` for this computer only, `0.0.0.0` for your network |
| `PI_MONITOR_PORT`, `CLIENT_PORT` | Ports of the dashboard and the game client |
| `AL_CODE_API_TOKEN` | Optional. Downloads the CODE of your game account into `runtime/account-code` at each start and runs that. The included `CODE` folder is never overwritten |

## Keep private

`.env` holds your game session, which opens your account. **Never share it**, and delete it before you pass the folder on. `vendor/caracAL/localStorage`, `vendor/caracAL/logs`, `runtime` and the `pi-monitor-*.json` files hold your characters' data. Git ignores all of them.

## Repository map

```text
/
├── start.sh, start.bat          start here
├── docker-compose.yml           the same in Docker
├── CODE/adventureland/          in-game scripts, also usable without CaracAL+
├── scripts/                     setup, game client and login
└── vendor/caracAL/              caracAL with the dashboard
```

## Troubleshooting

| Problem | Try |
| --- | --- |
| "It keeps stopping" | Look at the message above it in the start window. If your game login changed, run `start.sh --setup` |
| The setup code is refused | After ten wrong codes, stop CaracAL+ and start it again for a new one |
| A character does not start | Start it in the dashboard, and check that it is not played elsewhere |
| A port is in use | Choose other ports under "More options" in the setup |

## Credits

- [caracAL](https://github.com/numbereself/caracAL) by numbereself, MIT licence, in `vendor/caracAL`.
- Parts of the Live view follow the caracAL version by MooTheCows, also MIT.
- The world of the 3D view is built by the [3D World Explorer](https://github.com/Alenael/alenael.github.io) by Alenael, MIT licence, and drawn with [three.js](https://threejs.org), MIT licence, both in `vendor/caracAL/vendor`.
- Adventure Land and its graphics belong to its makers. This repository contains none of them apart from the screenshots; the client is downloaded from adventure.land.

## Contributing

Fork and submit pull requests for additions. [Create issues](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues) for questions, feedback, or help. Leave `.env` and your logs out of both.

## License

GNU General Public License v3.0, see [LICENSE](LICENSE). The files taken from caracAL stay under the MIT licence in `vendor/caracAL/LICENSE`.

### Player Market and Market Trends

Select an item in Player Market to compare grouped offers by trader, server and price. Full History opens that item in Market Trends. Buy and Sell send the Merchant to the selected stand, including on other non-PVP servers. Use **+ Cart** to collect items from multiple sellers in either market window. The server saves one cart per Merchant. Sign in on another browser or phone to access it. Open market windows refresh automatically. If another device changes the cart before you check out, review the updated cart and try again. Open **Cart** to edit quantities, remove items and review totals by server. **Check out** refreshes the market and verifies every selected slot, price and quantity before confirmation. Third-party reports older than five minutes cannot confirm stock. For an unavailable item, checkout looks for another seller with the same item, level and variant at the same price or less. Select the replacements you want and confirm the revised total. Skipped items stay in your cart. When only some items are available, you can confirm the smaller total and leave highlighted items in the shared cart for later. Each order must be available in its full requested quantity. If nothing is available or the market check fails, no orders are sent. Confirming a verified cart queues one visit per server. Review individual results in Merchant Stand.

Enter a quantity up to the combined stock at the selected price. The Merchant buys from the largest stacks first in one trip, taking only what you requested from the last stack. Confirm the total before buying. If a later purchase fails, earlier purchases are kept. The Merchant can withdraw missing gold when banking is enabled and skips changed or unavailable listings. Check the Merchant Stand window for pending orders and results.

Market Trends hides extreme asking prices from the chart and usual price by default. Select Show raw to include those prices in the chart, calculations and order book. Use the level and time filters to compare equivalent items.

### Merchant boss fights and leveling

In **Merchant Configuration**, open **Golden Dart Gun** or **Merchant Leveling** and choose **Apply and Save**. Both features start off with zero spending authority.

- Carry a Golden Dart Gun and select bosses on the current server. Set a default encounter budget or fill in individual limits. A zero individual limit uses the default. Uncheck a boss to skip it. Each shot reserves twice the current attack stat before firing. The game calculates the final charge, so a stat change in flight can change the cost. Failed or unconfirmed shots still count toward the limit. The Merchant yields to deliveries and stops firing at low HP or when targeted. Boss participation can earn loot but gives no combat XP.
- Set a level target, a minimum XP rate and a **cumulative** donation budget. The script requests only the gold still needed at the quoted rate, up to the available funds and limits. A daily cap of zero allows the whole budget in one day. There is no one-minute pause between successful donations. The game sets the final rate when it accepts the donation. A server can cross a treasury threshold after the quote.
- Keep the carried reserve below the gold the Merchant normally carries. Optional withdrawals also require banking enabled and respect the bank reserve. Optional Ponty checks use existing sweep stops at the best rate. They never initiate a server change.
- Budgets are recorded in the Merchant's script storage. Review reserved amounts and recent donation results before raising limits. An unconfirmed donation stays reserved. Disable spending before resetting or restoring storage, which can reset these records.

## Combat settings

Open the class options in CaracAL+ to choose skills and mana limits. Mage, Priest and Ranger can enable kiting independently. It starts off for all three. Orbit distance is a percentage of attack range (20–90%, default 40%). Raid bosses and cave runs keep their own positioning. The Priest prioritizes healing.

### Warrior weapons

In Warrior Options, select farming and boss hands, then enable Automatic weapon swaps and apply. Carry both sets and leave a bag slot free. The highest-level matching copies are used. Selecting the same weapon twice requires two copies. Original hand refers to what was equipped at activation. Disabling swaps restores those hands. A two-handed main weapon clears the off hand.

Cleave requires an axe or scythe and two safe targets. Stomp requires a Basher and a nearby party member below the configured HP threshold. Enable multi-target attacks and the corresponding skills. Optional Sugar Rush swaps use a Candy Cane Sword or Lolipop Mace in the off hand and leave shields alone. The courier keeps swap weapons on the Warrior while swapping is enabled.

### Pathfinding

The headless runner prepares map geometry before login so the first trip can use it immediately. Short Ponty visits skip this step when the sweep is active. Routes can still initialize the planner on demand.

CaracAL+ uses ALPathfinder 0.8.0 for headless movement and falls back to the game’s search when a route cannot be followed. Run the start script after updating to refresh the installed packages.

The Trio and Merchant compare walking time at their current speed with Town's three-second cast, an estimated 200 ms for the response, and the walk from spawn. The Trio can reconsider Town once attackers are clear. The planner excludes Town in jail, generated zones and event maps.

The runner remembers bank floors confirmed unlocked during the current session. Visit the ordinary bank to refresh access if a floor reports `bank_access_unverified`. Carrying a bank key is not proof of access. Redeem it yourself before requesting the locked floor.

For a keyed dungeon, a missing key ends the trip with `missing_key`. With the key in inventory the runner routes to the entrance and reports `entry_required`. The caller decides whether to enter. Navigation never consumes the key.

### Character latency and pathfinding

Open **Ping** to see pathfinding counts for each character. Plans counts route searches. Rejected counts routes that failed collision or waypoint checks before use. Lost counts steps the game refused during travel. Stalls counts six seconds without meaningful movement on a planned route. Native fallbacks counts searches handed to the game's built-in planner. Recovered counts trips that resumed moving after a problem, including a map change or at least 12 units of movement. Counts reset when the character runner restarts.

Ping estimates FPS from the median frame interval of the selected Hub view. Each character shows resident memory (RSS) in MiB and the change over up to two minutes while the panel is open. Shared memory can be counted in multiple processes.

Team switches check that each expected character connects and reports live game state. A failed switch attempts to restore the previous team. Editing roles preserves paused fighters who remain on the team.

Dashboard windows share a refresh cycle. Hidden and minimized windows suspend automatic refresh. Log windows request only the history they use and receive incremental updates when available.

Ping shows the latest crossing and arrival, pack waits and up to three recent native fallbacks. The arrival spread compares latest destinations within 60 units on the same map and under a minute apart. Separate trips can overlap. The selected Hub view counts WebSocket payload bytes while active and in the background, starting when its socket is detected. These totals exclude wire overhead and reset on reload.

The two-minute summary keeps rolling loop readings across server changes, including readings while connecting. It shows how many reports arrived and the age of the last one. Connection gaps contribute no samples. Ping history resets on each switch.

Open Ping in the control panel or click the server and ping on a Live party card. Each running character shows the latest game round trip, average over the last 40 replies, and jitter (mean absolute change between successive replies). Loop avg and Loop peak measure how late the character process ran its 125 ms spectator timer over the last ten seconds. High loop delay can indicate local processing stalls. The separate server list measures TCP latency. The panel refreshes character readings every two seconds while visible.
