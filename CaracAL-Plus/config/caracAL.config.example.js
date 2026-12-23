const team = [
  ["TEAM_MERCHANT", "Merchant.js"],
  ["TEAM_WARRIOR", "Trio.js"],
  ["TEAM_PRIEST", "Trio.js"],
  ["TEAM_RANGER", "Trio.js"],
].map(([key, script]) => [String(process.env[key] || "").trim(), script]).filter(([name]) => name && name !== "none");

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
