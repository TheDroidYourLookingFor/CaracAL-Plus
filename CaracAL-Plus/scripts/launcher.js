#!/usr/bin/env node
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline/promises");
const core = require("./setup-core");

const ROOT = core.ROOT, CARACAL = path.join(ROOT, "vendor", "caracAL");
const flags = process.argv.slice(2);
const running = new Set();
const CHANGED = path.join(ROOT, "runtime", "setup-changed");
const OUTSIDE = { ...process.env };
let stopping = false, changing = false;

/** Asks the setup's questions in the terminal, for computers without a browser. */
async function setup_in_terminal() {
  const lines = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (question, normal = "") => (await lines.question(question + (normal ? ` [${normal}]` : "") + ": ")).trim() || normal;
  const yes = async (question) => /^y/i.test(await ask(question + " (y/n)", "n"));
  /** Asks without showing what is typed. */
  const secret = async (question) => {
    const write = lines._writeToOutput;
    process.stdout.write(question + " (not shown): ");
    lines._writeToOutput = () => {};
    try { return (await lines.question("")).trim(); } finally { lines._writeToOutput = write; process.stdout.write("\n"); }
  };
  try {
    console.log("\nCaracAL+ setup. Your game password goes to adventure.land only and is not saved.\n");
    const session = await core.game_session({ email: await ask("Adventure Land e-mail"), password: await secret("Adventure Land password") });
    const account = await core.read_account(session);
    const own = [...account.characters].sort((a, b) => b.level - a.level);
    const merchants = own.filter((entry) => entry.type === "merchant").map((entry) => entry.name), fighters = own.filter((entry) => entry.type !== "merchant");
    const merchant = merchants.length ? await ask(`Merchant (${merchants.join(", ")}, or none)`, merchants[0]) : "none";
    if (fighters.length) console.log("Fighters: " + fighters.map((entry) => `${entry.name} (${entry.type} ${entry.level})`).join(", "));
    const trio = fighters.length ? await ask("Up to three fighters of any class, with commas between them, or none", fighters.slice(0, 3).map((entry) => entry.name).join(",")) : "none";
    const team = [merchant, ...trio.split(",")].map((name) => name.trim()).filter((name) => name && name !== "none");
    const answers = { team, realm: await ask(`Game server (${account.servers.join(", ")})`, account.servers[0]), autostart: await yes("Start the characters right away?") };
    answers.user = await ask("User name for the dashboard", "admin");
    answers.password = await secret("New password for the dashboard, at least 10 characters");
    answers.access = await ask("Who may open the pages: local, network or domain", "local");
    if (answers.access === "domain") {
      answers.monitorHost = await ask("Address of the dashboard, such as bots.example.com");
      answers.clientHost = await ask("Address of the game client, such as play.example.com");
    }
    answers.publicView = await yes("May visitors look without logging in?");
    answers.monitorPort = await ask("Port of the dashboard", "9024");
    answers.clientPort = await ask("Port of the game client", "8088");
    answers.codeToken = await secret("CODE API token, or empty");
    core.save(core.settings(answers, account, session));
  } finally {
    lines.close();
  }
}

/** Runs a script once and waits for it. */
function run(file, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "scripts", file), ...args], { cwd: ROOT, stdio: "inherit" });
    running.add(child);
    child.once("close", (code) => { running.delete(child); resolve(code === 0); });
  });
}

/** Keeps a process running: it starts again after a crash, and after a restart asked for in the dashboard. */
function keep(name, file, cwd, quick = 0) {
  if (stopping || changing) return;
  const started = Date.now();
  const child = spawn(process.execPath, [file], { cwd, stdio: "inherit" });
  running.add(child);
  child.once("close", async (code) => {
    running.delete(child);
    if (stopping) return;
    if (changing || fs.existsSync(CHANGED)) return apply_change();
    const failures = Date.now() - started < 30000 ? quick + 1 : 0, wait = Math.min(60, 2 ** failures);
    console.log(`${name} stopped (${code}); starting again in ${wait} s.`);
    if (failures === 2 && file.endsWith("main.js") && await login_refused()) return ask_again();
    setTimeout(() => keep(name, file, cwd, failures), wait * 1000);
  });
}

/** Tells whether the game refuses the saved login; a lost connection does not count. */
async function login_refused() {
  try { await core.read_account(process.env.AL_SESSION); return false; } catch (error) { return error.refused === true; }
}

/** Ends the other processes and waits until they are gone. */
async function clear() {
  changing = true;
  for (let waited = 0; running.size && waited < 15000; waited += 200) {
    if (waited === 8000) for (const child of running) child.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  for (const child of running) child.kill("SIGKILL");
}

/** Starts everything again with the new answers from the setup page. */
async function apply_change() {
  if (changing) return;
  changing = true;
  console.log("The setup was changed. Starting again with the new settings.");
  for (const child of running) child.kill("SIGTERM");
  await clear();
  fs.rmSync(CHANGED, { force: true });
  await start();
}

/** Opens the setup page when the saved game login no longer works, because the dashboard cannot start without one. */
async function ask_again() {
  if (changing) return;
  changing = true;
  for (const child of running) child.kill("SIGTERM");
  await clear();
  await require("./setup-server").run_setup({ port: Number(process.env.PI_MONITOR_PORT) || 9024, host: process.env.CARACAL_BIND_HOST || "127.0.0.1", keep: true,
    reason: "Adventure Land no longer accepts your saved login. Enter it again; everything else is kept." });
  await start();
}

/** Loads .env into the environment, in place of what an earlier version of the file had set. */
function load_settings() {
  for (const key of Object.keys(process.env)) if (!(key in OUTSIDE)) delete process.env[key];
  Object.assign(process.env, OUTSIDE);
  for (const [key, value] of Object.entries(core.read_env())) if (!(key in OUTSIDE)) process.env[key] = value;
  process.env.CARACAL_LAUNCHER = "1";
  for (const key of ["AL_SESSION", "PI_AUTH_USER", "PI_AUTH_PASSWORD_HASH", "PI_AUTH_SECRET"]) if (!process.env[key]) throw new Error(`${key} is missing in .env. Start with --setup.`);
}

/** Stops everything this launcher started. */
function stop() {
  if (stopping) process.exit(1);
  stopping = true;
  for (const child of running) child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 8000).unref();
  const wait = setInterval(() => { if (!running.size) { clearInterval(wait); process.exit(0); } }, 100);
}

/**
 * Chooses the scripts that the characters run. With a token, the CODE of the game account is downloaded into a folder
 * of its own and runs from there. Otherwise, or when that download never worked, it is the included CODE folder,
 * which nothing overwrites.
 */
async function choose_scripts() {
  if (process.env.ADVENTURELAND_CODE_ROOT) return;
  if (process.env.AL_CODE_API_TOKEN) {
    const account = process.env.ADVENTURELAND_CODE_ROOT = path.join(ROOT, "runtime", "account-code", "adventureland");
    await run("sync-account-code.js", ["--root", ROOT, "--quiet"]);
    if (fs.existsSync(path.join(account, "headless", "AccountCodeMap.js"))) return console.log("The characters run the CODE of your game account.");
    console.log("The CODE of your game account could not be downloaded.");
  }
  process.env.ADVENTURELAND_CODE_ROOT = path.join(ROOT, "CODE", "adventureland");
  console.log("The characters run the included scripts.");
}

/** Puts the start files of the characters beside the in-game scripts. */
function install_headless_entries() {
  const code = process.env.ADVENTURELAND_CODE_ROOT;
  fs.mkdirSync(path.join(code, "headless"), { recursive: true });
  for (const file of ["Merchant.js", "Trio.js"]) fs.copyFileSync(path.join(ROOT, "scripts", "headless", file), path.join(code, "headless", file));
}

/** Runs the bots with their dashboard, and the game client. */
async function start() {
  load_settings();
  for (const folder of [path.join(CARACAL, "logs"), path.join(CARACAL, "localStorage"), path.join(CARACAL, "game_files"), path.join(ROOT, "runtime"), path.join(ROOT, "client", "export")]) fs.mkdirSync(folder, { recursive: true });
  fs.rmSync(CHANGED, { force: true });
  console.log("Checking the game client. The first download takes a few minutes.");
  if (!await run("update-client-cache.js") && !fs.existsSync(path.join(ROOT, "client", "export", "LATEST_VERSION.txt"))) throw new Error("The game client could not be downloaded. Check the internet connection and start again.");
  await choose_scripts();
  install_headless_entries();
  if (stopping) return;
  changing = false;
  keep("Bots and dashboard", path.join(CARACAL, "main.js"), CARACAL);
  keep("Game client", path.join(ROOT, "scripts", "pi-client-server.js"), ROOT);
  const site = require("./site-config").site();
  console.log(site.monitorHost ? `\n  Dashboard    https://${site.monitorHost}/\n  Game client  https://${site.clientHost}/\n`
    : `\n  Dashboard    http://localhost:${site.monitorPort}/\n  Game client  http://localhost:${site.clientPort}/\n`);
}

/** Sets CaracAL+ up when needed, then starts it. */
async function main() {
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  if (flags.includes("--setup-terminal")) await setup_in_terminal();
  else if (flags.includes("--setup") || !core.configured()) {
    await require("./setup-server").run_setup({ port: Number(process.env.PI_MONITOR_PORT) || 9024, host: flags.includes("--remote") ? "0.0.0.0" : process.env.CARACAL_BIND_HOST || "127.0.0.1" });
  }
  await start();
}

main().catch((error) => { console.error("\n" + error.message); process.exit(1); });
