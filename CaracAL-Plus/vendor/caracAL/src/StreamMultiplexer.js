const { fork, spawn } = require("node:child_process");
const { pipeline } = require("node:stream");
const cloneable = require("cloneable-readable");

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

function redirect_into_process(stdout, stderr, target_proc) {
  function err_handler(err) {
    if (err) throw err;
  }
  if (target_proc) {
    pipeline(stdout, target_proc.stdin, err_handler);
    pipeline(stderr, target_proc.stdin, err_handler);
  } else {
    pipeline(stdout, process.stdout, err_handler);
    pipeline(stderr, process.stderr, err_handler);
  }
}

function setup_log_pipes(log_sinks, module_path, ...args) {
  const log_sink_processes = [];
  let runner;
  try {
    for (const command of log_sinks.length ? log_sinks : [null]) log_sink_processes.push(command ? spawn_sink(...command) : null);
    runner = fork(module_path, args, {
      stdio: ["inherit", "pipe", "pipe", "ipc"],
    });
  } catch (error) {
    log_sink_processes.forEach((sink) => sink?.kill());
    throw error;
  }
  const stdout_clone = cloneable(runner.stdout);
  const stderr_clone = cloneable(runner.stderr);

  for (let i = 1; i < log_sink_processes.length; i++) {
    redirect_into_process(
      stdout_clone.clone(),
      stderr_clone.clone(),
      log_sink_processes[i],
    );
  }
  redirect_into_process(stdout_clone, stderr_clone, log_sink_processes[0]);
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

module.exports = { setup_log_pipes, spawn_sink, forward_stop };
