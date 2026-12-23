![CaracAL+](docs/banner.svg)

# ⚔️ CaracAL+ | Headless team runner for Adventure Land

**Run a Merchant, Warrior, Priest and Ranger without a browser window, and watch them from anywhere in a live dashboard.** The in-game scripts that play the characters are included.

[Play Adventure Land](https://adventure.land/) · [Quick start](#quick-start) · [In-game scripts](CODE/adventureland/README.md) · [Report a problem](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues)

CaracAL+ builds on [caracAL](https://github.com/numbereself/caracAL), the Node.js client for Adventure Land. It adds a dashboard, a setup page, the game client in your browser and a complete set of scripts for a team of four.

## Features

**Live view.** Your characters on the real game map, with health, gear, bags, bank, combat text, and charts for gold, XP, damage and kills.

**Team play.** The Warrior, Priest and Ranger hunt together, pick targets by XP and gold, take Daisy's monster hunts, fight world bosses and run the Cave of Many Dreams.

**A working Merchant.** Banks, sells, upgrades, compounds, fishes, mines, exchanges, casts Merchant's Luck, checks Ponty and delivers potions and gear to the team, all by rules that you set.

**Settings in the browser.** Loot rules, upgrade lists with minimum chances and scroll limits, hunt choices and class options, without editing files.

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

## Change the setup later

Open the dashboard's **CaracAL Settings** and choose **Change setup**. The setup page opens with your saved answers, so you only fill in what changed: a new game password, another API token, other characters, ports or a new dashboard password. CaracAL+ then restarts by itself.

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
| `TEAM_MERCHANT`, `TEAM_WARRIOR`, `TEAM_PRIEST`, `TEAM_RANGER` | Your characters. `none` leaves a role empty |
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
- Adventure Land and its graphics belong to its makers. This repository contains none of them; the client is downloaded from adventure.land.

## Contributing

Fork and submit pull requests for additions. [Create issues](https://github.com/TheDroidYourLookingFor/CaracAL-Plus/issues) for questions, feedback, or help. Leave `.env` and your logs out of both.

## License

GNU General Public License v3.0, see [LICENSE](LICENSE). The files taken from caracAL stay under the MIT licence in `vendor/caracAL/LICENSE`.
