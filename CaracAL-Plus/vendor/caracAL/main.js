const { COORDINATOR_MODULE_PATH } = require("./src/CONSTANTS");
const ConfigUtil = require("./src/ConfigUtil");
const StreamMultiplexer = require("./src/StreamMultiplexer");
const fs = require("fs");

process.env.MALLOC_ARENA_MAX ||= "2";

async function get_webpack_started(cfg) {
  try {
    fs.rmSync("./TYPECODE.out", { recursive: true });
  } catch (error) {
  }
  if (cfg.enable_TYPECODE) {
    const webpack_log_output = [
      [
        "node",
        "./node_modules/logrotate-stream/bin/logrotate-stream",
        "./logs/webpack.log",
        "--keep",
        "3",
        "--size",
        "1500000",
      ],
      null,
    ];
    let wp_seed;
    console.log("Starting Initial WebPack");
    wp_seed = StreamMultiplexer.spawn_sink(
      "node",
      "./node_modules/webpack/bin/webpack",
      "--no-color",
    );

    await new Promise((resolve, reject) => {
      wp_seed.once("error", reject);
      wp_seed.once("close", (code, signal) => {
        if (code === 0) return resolve();
        reject(new Error(
          `Initial WebPack failed${signal ? ` with signal ${signal}` : ` with exit code ${code}`}`,
        ));
      });
    });
    console.log("Initial WebPack is done");
    wp_seed = StreamMultiplexer.setup_log_pipes(
      webpack_log_output,
      "./node_modules/webpack/bin/webpack",
      "--no-color",
      "--watch",
    );
  }
}

(async () => {
  await ConfigUtil.interactive();

  const cfg = require("./config");
  await get_webpack_started(cfg);

  const log_sinks = cfg.log_sinks || [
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
  ];
  StreamMultiplexer.forward_stop(StreamMultiplexer.setup_log_pipes(log_sinks, COORDINATOR_MODULE_PATH));
})();
