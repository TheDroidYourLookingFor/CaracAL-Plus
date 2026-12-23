"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const core = require("./setup-core");

const MAX_WRONG_CODES = 10;

/** Reads a small JSON body. */
function read_json(request) {
  return new Promise((resolve, reject) => {
    let text = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      text += chunk;
      if (text.length > 20000) { reject(new Error("The request is too long.")); request.destroy(); }
    });
    request.on("end", () => { try { resolve(JSON.parse(text)); } catch { reject(new Error("The request is not valid.")); } });
    request.on("error", reject);
  });
}

/**
 * Answers the setup page's requests: reads the account, then checks and saves the answers. With "keep", it changes an
 * existing setup, whose game login, dashboard password and token stay when they are left empty. A "managed" server has its
 * ports and addresses set elsewhere, so they are neither asked for nor changed.
 */
function setup_session({ keep = false, managed = false, extra = () => ({}) } = {}) {
  let session = null, account = null;
  const saved = () => (managed ? process.env : keep ? core.read_env() : null);
  return {
    async account(body) {
      const own = keep && !body.session && !body.email;
      session = own ? saved().AL_SESSION : await core.game_session(body);
      account = await core.read_account(session);
      return { ...account, ...(keep && { current: { ...core.current({ managed }), ...extra() } }) };
    },
    save(body) {
      if (!account) throw new Error("Read your characters first.");
      const values = core.settings(body, account, session, saved(), { managed });
      core.save(values, { managed });
      const names = [values.TEAM_MERCHANT, ...values.TEAM_TRIO.split(",")].filter((name) => name !== "none");
      return { monitorPort: values.PI_MONITOR_PORT, team: account.characters.filter((entry) => names.includes(entry.name)), realm: values.TEAM_REALM, autostart: Boolean(body.autostart) };
    },
  };
}

/**
 * Serves the setup page until the answers are saved. Every request needs the code that only the console shows,
 * so nobody else who finds the open port can set up the server or use the session.
 */
function run_setup({ port, host, keep = false, reason = "CaracAL+ is not set up yet.", log = console.log }) {
  const code = crypto.randomBytes(5).toString("hex").toUpperCase();
  const steps = setup_session({ keep });
  let wrong = 0;

  /** Checks the setup code; too many wrong ones close the page until CaracAL+ is restarted. */
  function check_code(given) {
    if (wrong >= MAX_WRONG_CODES) throw new Error("Too many wrong setup codes. Restart CaracAL+ for a new one.");
    const left = crypto.createHash("sha256").update(String(given || "").trim().toUpperCase()).digest();
    if (crypto.timingSafeEqual(left, crypto.createHash("sha256").update(code).digest())) return;
    wrong += 1;
    throw new Error("The setup code is wrong. It is printed in the window where CaracAL+ was started.");
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      const answer = (status, type, body) => {
        response.writeHead(status, {
          "Content-Type": type, "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
        });
        response.end(body);
      };
      const json = (status, value) => answer(status, "application/json; charset=utf-8", JSON.stringify(value));
      if (request.method === "GET") {
        if (request.url !== "/") { response.writeHead(302, { Location: "/" }); return response.end(); }
        return answer(200, "text/html; charset=utf-8", fs.readFileSync(path.join(__dirname, "setup-page.html")));
      }
      if (request.method !== "POST" || !/^application\/json/.test(request.headers["content-type"] || "")) return json(400, { ok: false, error: "Unknown request." });
      try {
        const body = await read_json(request);
        check_code(body.code);
        if (request.url === "/api/account") {
          return json(200, { ok: true, ...await steps.account(body) });
        }
        if (request.url !== "/api/save") return json(404, { ok: false, error: "Unknown request." });
        json(200, { ok: true, monitorPort: steps.save(body).monitorPort });
        server.close();
        setTimeout(() => { server.closeAllConnections(); resolve(); }, 500);
      } catch (error) {
        json(400, { ok: false, error: error.message });
      }
    });
    server.once("error", reject);
    server.listen(port, host, () => {
      const shown = ["0.0.0.0", "::"].includes(host) ? "<address of this computer>" : "localhost";
      log(`\n  ${reason}\n\n  Open   http://${shown}:${port}/\n  Code   ${code}\n`);
    });
  });
}

module.exports = { run_setup, setup_session };
