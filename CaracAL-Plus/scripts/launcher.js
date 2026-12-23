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
let stopping = false;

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
    const team = {};
    for (const role of ["merchant", "warrior", "priest", "ranger"]) {
      const own = account.characters.filter((entry) => entry.type === role).sort((a, b) => b.level - a.level).map((entry) => entry.name);
      const name = own.length ? await ask(`${role} (${own.join(", ")}, or none)`, own[0]) : "";
      team[role] = name === "none" ? "" : name;
    }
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
  if (stopping) return;
  const started = Date.now();
  const child = spawn(process.execPath, [file], { cwd, stdio: "inherit" });
  running.add(child);
  child.once("close", (code) => {
    running.delete(child);
    if (stopping) return;
    const failures = Date.now() - started < 30000 ? quick + 1 : 0, wait = Math.min(60, 2 ** failures);
    console.log(`${name} stopped (${code}); starting again in ${wait} s.`);
    if (failures === 3) console.log("It keeps stopping. If the session is no longer valid, stop CaracAL+ and start it with --setup.");
    setTimeout(() => keep(name, file, cwd, failures), wait * 1000);
  });
}

/** Stops everything this launcher started. */
function stop() {
  if (stopping) process.exit(1);
  stopping = true;
  for (const child of running) child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 8000).unref();
  const wait = setInterval(() => { if (!running.size) { clearInterval(wait); process.exit(0); } }, 100);
}

/** Copies new and changed scripts and removes those that are gone, so that an edit counts at the character's next start. */
function mirror(from, to) {
  fs.mkdirSync(to, { recursive: true });
  const names = fs.readdirSync(from).filter((name) => name.endsWith(".js"));
  for (const name of fs.readdirSync(to)) if (!names.includes(name)) fs.rmSync(path.join(to, name), { force: true });
  for (const name of names) {
    const source = path.join(from, name), target = path.join(to, name), old = fs.statSync(target, { throwIfNoEntry: false });
    if (!old || old.size !== fs.statSync(source).size || old.mtimeMs < fs.statSync(source).mtimeMs) fs.copyFileSync(source, target);
  }
}

/**
 * Chooses the scripts that the characters run. The account's own CODE is used once it has been downloaded with a token,
 * and stays in CODE. Otherwise it is the InGame-Scripts folder, through a working copy in runtime/code.
 */
function choose_scripts() {
  if (process.env.ADVENTURELAND_CODE_ROOT) return;
  const account = path.join(ROOT, "CODE", "adventureland");
  if (process.env.AL_CODE_API_TOKEN && fs.existsSync(path.join(account, "headless", "AccountCodeMap.js"))) {
    process.env.ADVENTURELAND_CODE_ROOT = account;
    console.log("The characters run the CODE of your game account.");
    return;
  }
  const source = path.join(ROOT, "..", "InGame-Scripts", "codes"), copy = path.join(ROOT, "runtime", "code", "adventureland");
  if (!fs.existsSync(source)) throw new Error("The folder InGame-Scripts is missing. Keep it beside the CaracAL-Plus folder.");
  mirror(source, path.join(copy, "codes"));
  setInterval(() => { try { mirror(source, path.join(copy, "codes")); } catch (error) { console.log("InGame-Scripts could not be read: " + error.message); } }, 5000).unref();
  process.env.ADVENTURELAND_CODE_ROOT = copy;
  console.log("The characters run the scripts in InGame-Scripts.");
}

/** Puts the start files of the characters beside the in-game scripts. */
function install_headless_entries() {
  const code = process.env.ADVENTURELAND_CODE_ROOT;
  fs.mkdirSync(path.join(code, "headless"), { recursive: true });
  for (const file of ["Merchant.js", "Trio.js"]) fs.copyFileSync(path.join(ROOT, "scripts", "headless", file), path.join(code, "headless", file));
}

/** Sets CaracAL+ up when needed, then runs the bots with their dashboard and the game client. */
async function main() {
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  if (flags.includes("--setup-terminal")) await setup_in_terminal();
  else if (flags.includes("--setup") || !core.configured()) {
    await require("./setup-server")({ port: Number(process.env.PI_MONITOR_PORT) || 9024, host: flags.includes("--remote") ? "0.0.0.0" : process.env.CARACAL_BIND_HOST || "127.0.0.1" });
  }
  require("./load-env").requireEnv("AL_SESSION", "PI_AUTH_USER", "PI_AUTH_PASSWORD_HASH", "PI_AUTH_SECRET");
  for (const folder of [path.join(CARACAL, "logs"), path.join(CARACAL, "localStorage"), path.join(CARACAL, "game_files"), path.join(ROOT, "runtime"), path.join(ROOT, "client", "export")]) fs.mkdirSync(folder, { recursive: true });
  console.log("Checking the game client. The first download takes a few minutes.");
  if (!await run("update-client-cache.js") && !fs.existsSync(path.join(ROOT, "client", "export", "LATEST_VERSION.txt"))) throw new Error("The game client could not be downloaded. Check the internet connection and start again.");
  if (process.env.AL_CODE_API_TOKEN) await run("sync-account-code.js", ["--root", ROOT, "--quiet"]);
  choose_scripts();
  install_headless_entries();
  keep("Bots and dashboard", path.join(CARACAL, "main.js"), CARACAL);
  keep("Game client", path.join(ROOT, "scripts", "pi-client-server.js"), ROOT);
  const site = require("./site-config").site();
  console.log(site.monitorHost ? `\n  Dashboard    https://${site.monitorHost}/\n  Game client  https://${site.clientHost}/\n`
    : `\n  Dashboard    http://localhost:${site.monitorPort}/\n  Game client  http://localhost:${site.clientPort}/\n`);
}

main().catch((error) => { console.error("\n" + error.message); process.exit(1); });
