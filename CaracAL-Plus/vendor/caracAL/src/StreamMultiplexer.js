const { fork, spawn } = require("node:child_process");
const path = require("node:path");

function spawn_sink(command, ...args) {
  if (command === "node") {
    return fork(args[0], args.slice(1), {
      stdio: ["pipe", "inherit", "inherit", "ipc"],
    });
  } else {
    return spawn(command, args, {
      stdio: ["pipe", "inherit", "inherit", "ipc"],
    });
  }
}

const number_after = (args, flag, fallback) => Number(args[args.indexOf(flag) + 1]) > 0 && args.includes(flag) ? Number(args[args.indexOf(flag) + 1]) : fallback;

/**
 * The two usual sinks, the log file and the readable output, run in the first process, which has nothing else to do. Each in a process of its own
 * costs an idle Node.js. Null for every other command: that one is started as it is written.
 */
function own_sink(command, file, ...args) {
  if (command !== "node") return null;
  const script = String(file || "").replace(/\\/g, "/");
  let input = null;
  if (/(?:^|\/)logrotate-stream\/bin\/logrotate-stream$/.test(script) && args[0] && args.slice(1).every((arg, at) => at % 2 ? /^\d+$/.test(arg) : ["--keep", "--size"].includes(arg))) {
    input = require("logrotate-stream")({ file: args[0], keep: number_after(args, "--keep", 3), size: number_after(args, "--size", 52428800) });
  } else if (!args.length && path.basename(script) === "LogPrinter.js") input = require("../standalones/LogPrinter").printer();
  return input && { stdin: input, kill() { input.end(); } };
}

/** A sink shares one stdin between both output streams. Only the last EOF may close it. */
function redirect_into_process(stdout, stderr, target_proc) {
  if (!target_proc) {
    stdout.pipe(process.stdout, { end: false });
    stderr.pipe(process.stderr, { end: false });
    return;
  }
  const input = target_proc.stdin;
  let open = 2;
  const finish = () => { if (--open === 0 && !input.destroyed) input.end(); };
  input.on("error", error => {
    stdout.unpipe(input);
    stderr.unpipe(input);
    if (error.code !== "EPIPE") console.error("Log sink failed", error.message);
  });
  for (const stream of [stdout, stderr]) {
    stream.once("end", finish);
    stream.pipe(input, { end: false });
  }
}

function setup_log_pipes(log_sinks, module_path, ...args) {
  const log_sink_processes = [];
  let runner;
  try {
    for (const command of log_sinks.length ? log_sinks : [null]) log_sink_processes.push(command ? own_sink(...command) || spawn_sink(...command) : null);
    runner = fork(module_path, args, {
      stdio: ["inherit", "pipe", "pipe", "ipc"],
    });
  } catch (error) {
    log_sink_processes.forEach((sink) => sink?.kill());
    throw error;
  }
  for (const sink of log_sink_processes) redirect_into_process(runner.stdout, runner.stderr, sink);
  return runner;
}

/**
 * As process 1 of a container this process gets Docker's "stop" and, without a handler, ignores it until it is killed after 10 seconds.
 * Passed on, the coordinator logs the characters out and closes its files first.
 */
function forward_stop(runner, limit_ms = 8000, own = process, wait = setTimeout) {
  let stopping = false;
  ["SIGINT", "SIGTERM"].forEach((signal) =>
    own.on(signal, () => {
      if (stopping) return;
      stopping = true;
      if (runner.exitCode != null || runner.signalCode != null) return own.exit(0);
      runner.kill(signal);
      wait(() => own.exit(0), limit_ms);
    }),
  );
  runner.once("exit", () => {
    if (stopping) wait(() => own.exit(0), 100);
  });
}

module.exports = { own_sink, setup_log_pipes, spawn_sink, forward_stop };
