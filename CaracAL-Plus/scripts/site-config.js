"use strict";

const ROLES = ["merchant", "warrior", "priest", "ranger"];

/** A role nobody fills gets a name that no player can have, so that nothing is ever sent to a stranger. */
function team(roster, env = process.env) {
  const characters = Array.isArray(roster) ? roster : [];
  return Object.fromEntries(ROLES.map((role) => {
    const named = String(env["TEAM_" + role.toUpperCase()] || "").trim();
    const best = characters.filter((entry) => entry && (entry.type || entry.ctype) === role)
      .sort((left, right) => (Number(right.level) || 0) - (Number(left.level) || 0))[0];
    return [role, named === "none" ? "no-" + role : named || (best && best.name) || "no-" + role];
  }));
}

function site(env = process.env) {
  const host = (name) => String(env[name] || "").trim().toLowerCase();
  return {
    monitorHost: host("PI_PUBLIC_MONITOR_HOST"),
    clientHost: host("PI_PUBLIC_CLIENT_HOST"),
    canChangeSetup: Boolean(env.CARACAL_LAUNCHER),
    monitorPort: Number(env.PI_MONITOR_PORT) || 9024,
    clientPort: Number(env.CLIENT_PORT) || 8088,
  };
}

function script(values) {
  return Object.entries(values).map(([name, value]) => `window.${name} = ${JSON.stringify(value).replaceAll("<", "\\u003c")};\n`).join("");
}

module.exports = { ROLES, team, site, script };
