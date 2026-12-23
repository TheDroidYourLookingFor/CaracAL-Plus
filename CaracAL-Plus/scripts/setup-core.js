"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ENV_FILE = process.env.CARACAL_ENV_FILE || path.join(ROOT, ".env");
const CARACAL = path.join(ROOT, "vendor", "caracAL");
const SERVER_FILE = path.join(ROOT, "runtime", "setup.env");
const { MAX_FIGHTERS, named_team } = require("./site-config");
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

function read_env() {
  try { return require("node:util").parseEnv(fs.readFileSync(ENV_FILE, "utf8")); } catch (error) { if (error.code === "ENOENT") return {}; throw error; }
}

function configured() {
  const env = { ...read_env(), ...process.env };
  return ["AL_SESSION", "PI_AUTH_USER", "PI_AUTH_PASSWORD_HASH", "PI_AUTH_SECRET"].every((key) => String(env[key] || "").trim());
}

async function game_session({ email, password, session }) {
  if (session) {
    session = String(session).trim();
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(session)) throw new Error("That does not look like a session. It is made of letters, digits and a dash.");
    return session;
  }
  if (!email || !password) throw new Error("Enter the e-mail and password of your Adventure Land account.");
  const found = await require(path.join(CARACAL, "src", "ConfigUtil")).make_auth(String(email).trim(), String(password));
  if (!found) throw new Error("Adventure Land did not accept this e-mail and password.");
  return found;
}

async function read_account(session) {
  const info = await require(path.join(CARACAL, "account_info"))(session).catch((error) => {
    throw /not_logged_in/.test(error.message) ? Object.assign(new Error("Adventure Land does not accept this login. Enter your e-mail and password, or a new session."), { refused: true }) : error;
  });
  const { characters, servers } = info.response;
  info.destroy();
  return {
    characters: characters.map(({ name, type, level }) => ({ name, type, level })),
    servers: servers.map((server) => server.key),
  };
}

/** The part of two host names that a shared login needs: play.example.com and bots.example.com -> .example.com */
function shared_domain(left, right) {
  const a = left.split(".").reverse(), b = right.split(".").reverse(), same = [];
  for (let i = 0; i < Math.min(a.length, b.length) && a[i] === b[i]; i++) same.unshift(a[i]);
  return same.length >= 2 ? "." + same.join(".") : "";
}

/**
 * What the setup page may show of the saved answers. Secrets are only reported as present. On a server whose ports and
 * addresses are set elsewhere ("managed"), the answers are what the running program uses.
 */
function current({ managed = false } = {}) {
  const env = { ...process.env, ...(!managed && read_env()) }, value = (key) => String(env[key] || "").trim();
  return {
    managed,
    team: named_team(env),
    realm: value("TEAM_REALM"),
    autostart: value("TEAM_AUTOSTART") === "true",
    user: value("PI_AUTH_USER"),
    access: value("PI_PUBLIC_MONITOR_HOST") ? "domain" : ["0.0.0.0", "::"].includes(value("CARACAL_BIND_HOST")) ? "network" : "local",
    monitorHost: value("PI_PUBLIC_MONITOR_HOST"),
    clientHost: value("PI_PUBLIC_CLIENT_HOST"),
    publicView: !/^(0|false|no)$/i.test(value("PI_PUBLIC_VIEW")),
    monitorPort: value("PI_MONITOR_PORT") || "9024",
    clientPort: value("CLIENT_PORT") || "8088",
    hasToken: Boolean(value("AL_CODE_API_TOKEN")),
  };
}

/** The chosen merchant and fighters as settings. Adventure Land lets one merchant and three others play at a time. */
function team_settings(team, account, fail) {
  const chosen = [...new Set((Array.isArray(team) ? team : []).map(String))].map((name) => account.characters.find((entry) => entry.name === name) || fail(`${name} is not a character of this account.`));
  const merchants = chosen.filter((entry) => entry.type === "merchant"), fighters = chosen.filter((entry) => entry.type !== "merchant");
  if (!chosen.length) fail("Add at least one character.");
  if (merchants.length > 1) fail("Only one merchant can play at a time.");
  if (fighters.length > MAX_FIGHTERS) fail(`Only ${MAX_FIGHTERS} fighters can play at a time.`);
  return { TEAM_MERCHANT: merchants[0]?.name || "none", TEAM_TRIO: fighters.map((entry) => entry.name).join(",") || "none" };
}

/** Turns the answers into .env values. With "saved" values, an empty password or token keeps the old one. */
function settings(answers, account, session, saved = null, { managed = false } = {}) {
  const fail = (message) => { throw new Error(message); };
  const team = team_settings(answers.team, account, fail);
  if (!account.servers.includes(answers.realm)) fail("Choose a server.");
  const user = String(answers.user || "").trim(), password = String(answers.password || "");
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(user)) fail("The user name may contain letters, digits, dot, dash and underscore.");
  const keepPassword = saved && !password && saved.PI_AUTH_PASSWORD_HASH;
  if (!keepPassword && password.length < 10) fail("The dashboard password needs at least 10 characters.");
  const token = answers.removeToken ? "" : String(answers.codeToken || (saved && saved.AL_CODE_API_TOKEN) || "").trim();
  if (token && !/^mcp_[A-Za-z0-9_-]+$/.test(token)) fail("The CODE token starts with mcp_.");
  const personal = {
    AL_SESSION: session,
    AL_CODE_API_TOKEN: token,
    ...team,
    TEAM_REALM: answers.realm,
    TEAM_AUTOSTART: answers.autostart ? "true" : "false",
    PI_AUTH_USER: user,
    PI_AUTH_PASSWORD_HASH: keepPassword ? saved.PI_AUTH_PASSWORD_HASH : require("./pi-auth-hash")(password),
    PI_AUTH_SECRET: keepPassword ? saved.PI_AUTH_SECRET : crypto.randomBytes(32).toString("base64url"),
    PI_PUBLIC_VIEW: answers.publicView ? "true" : "false",
  };
  if (managed) return personal;
  const port = (value, normal, label) => {
    const number = Number(value || normal);
    return Number.isInteger(number) && number > 0 && number < 65536 ? number : fail(`The ${label} port must be a number up to 65535.`);
  };
  const monitorPort = port(answers.monitorPort, 9024, "dashboard"), clientPort = port(answers.clientPort, 8088, "game client");
  if (monitorPort === clientPort) fail("The two ports must differ.");
  const access = answers.access;
  if (!["local", "network", "domain"].includes(access)) fail("Choose who may open the pages.");
  const monitorHost = access === "domain" ? String(answers.monitorHost || "").trim().toLowerCase() : "";
  const clientHost = access === "domain" ? String(answers.clientHost || "").trim().toLowerCase() : "";
  if (access === "domain") {
    if (!HOST.test(monitorHost) || !HOST.test(clientHost) || monitorHost === clientHost) fail("Enter two different host names, such as bots.example.com and play.example.com.");
    if (!shared_domain(monitorHost, clientHost)) fail("Both host names must belong to the same domain, so that one login works for both.");
  }
  return {
    ...personal,
    PI_AUTH_COOKIE_DOMAIN: access === "domain" ? shared_domain(monitorHost, clientHost) : "",
    PI_AUTH_SECURE_COOKIE: access === "domain" ? "true" : "false",
    PI_PUBLIC_MONITOR_HOST: monitorHost,
    PI_PUBLIC_CLIENT_HOST: clientHost,
    CARACAL_BIND_HOST: access === "network" ? "0.0.0.0" : "127.0.0.1",
    PI_MONITOR_PORT: String(monitorPort),
    CLIENT_PORT: String(clientPort),
    PI_MONITOR_ORIGIN: `http://127.0.0.1:${monitorPort}`,
    PI_CLIENT_CONTROL_ORIGIN: `http://127.0.0.1:${clientPort}`,
  };
}

/** Other lines of an existing file stay as they are. A managed server keeps the answers in runtime/setup.env, which is read after its .env. */
function save(values, { managed = false } = {}) {
  const file = managed ? SERVER_FILE : ENV_FILE;
  for (const [key, value] of Object.entries(values)) if (/['\r\n]/.test(value)) throw new Error(`${key} contains a character that cannot be saved.`);
  let kept = "# Written by the CaracAL+ setup. Keep this file private: AL_SESSION gives access to your game account.\n";
  try {
    kept = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((line) => !Object.hasOwn(values, line.split("=")[0].trim()) && !/^TEAM_(WARRIOR|PRIEST|RANGER)=/.test(line)).join("\n").trimEnd() + "\n";
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  const temporary = file + ".new";
  fs.writeFileSync(temporary, kept + Object.entries(values).map(([key, value]) => `${key}='${value}'\n`).join(""), { mode: 0o600 });
  fs.renameSync(temporary, file);
  if (managed) return;
  const config = path.join(CARACAL, "config.js");
  if (!fs.existsSync(config)) fs.copyFileSync(path.join(ROOT, "config", "caracAL.config.example.js"), config);
}

module.exports = { ROOT, ENV_FILE, read_env, current, configured, game_session, read_account, settings, save, shared_domain };
