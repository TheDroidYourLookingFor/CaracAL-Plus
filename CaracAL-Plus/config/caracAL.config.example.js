const { merchant, members = [] } = require("../../scripts/site-config").named_team();
const team = [[merchant, "Merchant.js"], ...members.map((name) => [name, "Trio.js"])].filter(([name]) => name && name !== "no-merchant");

module.exports = {
  session: (() => {
    const session = process.env.AL_SESSION;
    if (!session) throw new Error("Missing required environment variable AL_SESSION. Set it in .env.");
    return session;
  })(),
  use_pi_shared_local_storage: true,
  cull_versions: true,
  enable_TYPECODE: false,
  log_level: "info",
  log_sinks: [
    [
      "node",
      "./node_modules/logrotate-stream/bin/logrotate-stream",
      "./logs/caracAL.log.jsonl",
      "--keep",
      "3",
      "--size",
      "4500000",
    ],
    ["node", "./standalones/LogPrinter.js"],
  ],
  web_app: {
    enable_bwi: true,
    enable_minimap: true,
    expose_CODE: true,
    expose_TYPECODE: false,
    port: Number(process.env.PI_MONITOR_PORT || 9024),
  },
  characters: Object.fromEntries(team.map(([name, script]) => [name, {
    realm: process.env.TEAM_REALM || "USI",
    script: "adventureland/headless/" + script,
    enabled: /^(1|true|yes)$/i.test(process.env.TEAM_AUTOSTART || ""),
    version: 0,
  }])),
};
