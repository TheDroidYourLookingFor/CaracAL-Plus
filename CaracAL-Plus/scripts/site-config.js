"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

const MAX_FIGHTERS = 3;

/** The names written in the settings: TEAM_TRIO holds up to three fighters. Before it there was one setting for each class. */
function named_team(env = process.env) {
  const value = (key) => String(env[key] || "").trim();
  const old = ["TEAM_WARRIOR", "TEAM_PRIEST", "TEAM_RANGER"].map(value).filter(Boolean);
  const members = value("TEAM_TRIO") ? value("TEAM_TRIO").split(",") : old.length ? old : null;
  return {
    ...(value("TEAM_MERCHANT") && { merchant: value("TEAM_MERCHANT").replace(/^none$/, "no-merchant") }),
    ...(members && { members: [...new Set(members.map((name) => name.trim()).filter((name) => name && name !== "none"))].slice(0, MAX_FIGHTERS) }),
  };
}

/** The settings with the team as it was saved last: a swap of characters changes the file while the servers run. */
function latest_env() {
  const root = path.resolve(__dirname, "..");
  const file = process.env.CARACAL_LAUNCHER ? process.env.CARACAL_ENV_FILE || path.join(process.env.CARACAL_HOME || root, ".env") : path.join(root, "runtime", "setup.env");
  try { return { ...process.env, ...parseEnv(fs.readFileSync(file, "utf8")) }; } catch { return process.env; }
}

/**
 * The team with the class of everybody. Without settings it is the highest merchant, warrior, priest and ranger. A place
 * nobody fills gets a name that no player can have, so that nothing is ever sent to a stranger.
 */
function team(roster, env = process.env) {
  const characters = (Array.isArray(roster) ? roster : []).filter(Boolean);
  const best = (role) => characters.filter((entry) => (entry.type || entry.ctype) === role)
    .sort((left, right) => (Number(right.level) || 0) - (Number(left.level) || 0))[0]?.name;
  const { merchant = best("merchant") || "no-merchant", members = ["warrior", "priest", "ranger"].map(best).filter(Boolean) } = named_team(env);
  const classes = Object.fromEntries(characters.map((entry) => [entry.name, entry.type || entry.ctype]));
  const leader = members.find((name) => classes[name] === "warrior") || members[0] || "no-leader";
  return { merchant, leader, members: members.length ? [leader, ...members.filter((name) => name !== leader)] : [], classes };
}

function site(env = process.env) {
  const host = (name) => String(env[name] || "").trim().toLowerCase();
  return {
    monitorHost: host("PI_PUBLIC_MONITOR_HOST"),
    clientHost: host("PI_PUBLIC_CLIENT_HOST"),
    monitorPort: Number(env.PI_MONITOR_PORT) || 9024,
    clientPort: Number(env.CLIENT_PORT) || 8088,
  };
}

function script(values) {
  return Object.entries(values).map(([name, value]) => `window.${name} = ${JSON.stringify(value).replaceAll("<", "\\u003c")};\n`).join("");
}

module.exports = { MAX_FIGHTERS, named_team, latest_env, team, site, script };
