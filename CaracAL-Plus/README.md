# 🖥️ CaracAL+ | Headless runner and dashboard

**Runs your characters without a browser window and shows them in a live dashboard.** New here? Follow the [quick start](../README.md#quick-start) first.

Keep this folder beside `InGame-Scripts`: that is where the characters' scripts come from.

## Start options

`start.bat` takes the same options.

| Command | Use |
| --- | --- |
| `sh start.sh` | Start. Opens the setup page the first time |
| `sh start.sh --setup` | Set up again, for example when the session is no longer valid |
| `sh start.sh --setup-terminal` | Answer the questions in the terminal, without a browser |
| `sh start.sh --setup --remote` | Open the setup page from another device on your home network |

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
| `AL_CODE_API_TOKEN` | Optional. Runs the CODE of your game account instead of `InGame-Scripts` |

## Keep private

`.env` holds your game session, which opens your account. **Never share it**, and delete it before you pass the folder on. `vendor/caracAL/localStorage`, `vendor/caracAL/logs`, `runtime`, `CODE` and the `pi-monitor-*.json` files hold your characters' data. Git ignores all of them.

## Which scripts the characters run

| Setup | Scripts |
| --- | --- |
| Without a CODE token (default) | The files in `../InGame-Scripts/codes`. After an edit, restart the character in the dashboard |
| With a CODE token | The CODE of your game account, downloaded into `CODE` at each start. Change it in the game, not there |

`InGame-Scripts` is never written to, whichever you use. To run these scripts from your game account, save them there as its [README](../InGame-Scripts/README.md) describes.

## Troubleshooting

| Problem | Try |
| --- | --- |
| "It keeps stopping" | The session has probably expired. Run `start.sh --setup` |
| The setup code is refused | After ten wrong codes, stop CaracAL+ and start it again for a new one |
| A character does not start | Start it in the dashboard, and check that it is not played elsewhere |
| A port is in use | Choose other ports under "More options" in the setup |
