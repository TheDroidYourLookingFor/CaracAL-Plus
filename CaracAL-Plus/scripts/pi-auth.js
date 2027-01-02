#!/usr/bin/env node
const { requireEnv } = require("./load-env");
const writing_auth_env = require.main === module && ["--generate-env", "--write-env"].includes(process.argv[2]);
if (!writing_auth_env) requireEnv("PI_AUTH_USER", "PI_AUTH_PASSWORD_HASH", "PI_AUTH_SECRET");
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { URL } = require("node:url");

const AUTH_COOKIE = process.env.PI_AUTH_COOKIE || "pi_auth";
const DEFAULT_AUTH_TTL_SECONDS = 30 * 24 * 60 * 60;
const AUTH_RENEW_SECONDS = 24 * 60 * 60;
const configured_auth_ttl_seconds = Number(process.env.PI_AUTH_TTL_SECONDS || DEFAULT_AUTH_TTL_SECONDS);
const AUTH_TTL_SECONDS = Number.isFinite(configured_auth_ttl_seconds)
  ? Math.max(300, Math.floor(configured_auth_ttl_seconds))
  : DEFAULT_AUTH_TTL_SECONDS;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const LOGIN_MAX_BUCKETS = 4096;
const login_attempts = new Map();

function auth_config() {
  return {
    user: process.env.PI_AUTH_USER || "admin",
    password_hash: process.env.PI_AUTH_PASSWORD_HASH || "",
    secret: process.env.PI_AUTH_SECRET || "",
    cookie_domain: process.env.PI_AUTH_COOKIE_DOMAIN || "",
    secure_cookie: /^(1|true|yes)$/i.test(process.env.PI_AUTH_SECURE_COOKIE || ""),
  };
}

function configured() {
  const config = auth_config();
  return Boolean(config.user && config.password_hash && config.secret);
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function safe_equal(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const hash_password = require("./pi-auth-hash");

function shell_quote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function verify_password(password, encoded) {
  const parts = String(encoded || "").split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
  try {
    const derived = crypto.scryptSync(password, parts[4], 32, {
      N: n,
      r,
      p,
      maxmem: 64 * 1024 * 1024,
    });
    return safe_equal(derived.toString("base64url"), parts[5]);
  } catch (_) {
    return false;
  }
}

function parse_cookies(header) {
  const cookies = {};
  for (const item of String(header || "").split(";")) {
    const separator = item.indexOf("=");
    if (separator <= 0) continue;
    const key = item.slice(0, separator).trim();
    const value = item.slice(separator + 1).trim();
    if (key) cookies[key] = value;
  }
  return cookies;
}

function strip_local_auth_cookie(header) {
  return String(header || "")
    .split(";")
    .map((item) => item.trim())
    .filter((item) => item && !new RegExp(`^${AUTH_COOKIE}=`, "i").test(item))
    .join("; ");
}

function sign(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function create_token(username) {
  const config = auth_config();
  const payload = base64url(JSON.stringify({
    user: username,
    expires: Math.floor(Date.now() / 1000) + AUTH_TTL_SECONDS,
    nonce: crypto.randomBytes(12).toString("base64url"),
  }));
  return `${payload}.${sign(payload, config.secret)}`;
}

function token_payload(token) {
  const config = auth_config();
  if (!token || !config.secret) return null;
  const parts = String(token).split(".");
  if (parts.length !== 2 || !safe_equal(parts[1], sign(parts[0], config.secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (!payload || payload.user !== config.user || Number(payload.expires) <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function request_token(request) {
  return token_payload(parse_cookies(request.headers && request.headers.cookie)[AUTH_COOKIE]);
}

function authenticated(request) {
  return Boolean(request_token(request));
}

/** Somebody who uses the page stays signed in: a session that is a day old gets its full time again. */
function renewed_session(request) {
  const payload = request_token(request);
  const left = payload ? Number(payload.expires) - Math.floor(Date.now() / 1000) : Infinity;
  return left < AUTH_TTL_SECONDS - Math.min(AUTH_RENEW_SECONDS, AUTH_TTL_SECONDS / 2) ? { "set-cookie": set_cookie_header(create_token(payload.user)) } : {};
}

/** Phones like to start a name with a capital letter or add a space. */
function right_name(username, config) {
  return String(username).trim().toLowerCase() === config.user.toLowerCase();
}

function is_private_proxy_address(value) {
  let address = String(value || "").trim().toLowerCase();
  if (address.startsWith("::ffff:")) address = address.slice(7);
  if (net.isIP(address) === 4) {
    const octets = address.split(".").map(Number);
    return octets[0] === 10 || octets[0] === 127 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 169 && octets[1] === 254);
  }
  if (net.isIP(address) !== 6) return false;
  return address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe8") || address.startsWith("fe9") || address.startsWith("fea") || address.startsWith("feb");
}

function login_bucket_key(request, username) {
  const peerAddress = String(request.socket && request.socket.remoteAddress || "unknown");
  const forwardedAddress = String(request.headers && request.headers["x-auth-client-ip"] || "").trim();
  const address = is_private_proxy_address(peerAddress) && net.isIP(forwardedAddress)
    ? forwardedAddress
    : peerAddress;
  return address.slice(0, 128) + "|" + String(username || "").trim().toLowerCase().slice(0, 254);
}

function login_retry_after(request, username, now = Date.now()) {
  const key = login_bucket_key(request, username);
  const bucket = login_attempts.get(key);
  if (!bucket) return 0;
  if (now - bucket.startedAt >= LOGIN_WINDOW_MS) {
    login_attempts.delete(key);
    return 0;
  }
  return bucket.failures >= LOGIN_MAX_FAILURES
    ? Math.max(1, Math.ceil((bucket.startedAt + LOGIN_WINDOW_MS - now) / 1000))
    : 0;
}

function record_login_failure(request, username, now = Date.now()) {
  for (const [key, bucket] of login_attempts) {
    if (now - bucket.startedAt >= LOGIN_WINDOW_MS) login_attempts.delete(key);
  }
  const key = login_bucket_key(request, username);
  let bucket = login_attempts.get(key);
  if (!bucket || now - bucket.startedAt >= LOGIN_WINDOW_MS) bucket = { failures: 0, startedAt: now };
  bucket.failures += 1;
  login_attempts.delete(key);
  login_attempts.set(key, bucket);
  while (login_attempts.size > LOGIN_MAX_BUCKETS) login_attempts.delete(login_attempts.keys().next().value);
}

function clear_login_failures(request, username) {
  login_attempts.delete(login_bucket_key(request, username));
}

/**
 * The control panel is public for reading. Every path listed here has a
 * read-only GET/HEAD handler; all mutations, game clients, and game sockets
 * remain authenticated. Keep this list explicit so a new route is private
 * until it has been reviewed as safe for anonymous viewing.
 */
function public_monitor_read_path(method, pathname) {
  const verb = String(method || "").toUpperCase();
  if (verb !== "GET" && verb !== "HEAD") return false;
  const exact = new Set([
    "/",
    "/prompt-boxes.css",
    "/styles.css",
    "/socket.io.js",
    "/data.js",
    "/BotUI.js",
    "/Controller.js",
    "/sha512.js",
    "/prompt-boxes.js",
    "/favicon.ico",
    "/pi-monitor-bridge.js",
    "/pi-site.js",
    "/pi-script-dashboards.js",
    "/character-view",
    "/pi-monitor-character.js",
    "/pi-monitor/activity",
    "/pi-monitor/stats",
    "/pi-monitor/drops",
    "/pi-monitor/spectator/stream",
    "/pi-monitor/spectator/snapshot",
    "/pi-settings/state",
    "/pi-storage/state",
    "/pi-game-data/trio",
    "/pi-monitor/resources",
    "/pi-monitor/window-layout",
    "/pi-control/state",
    "/pi-monitor/server-latency",
    "/pi-client-update/check",
    "/pi-account/characters",
  ]);
  return exact.has(pathname)
    || /^\/pi-game-data\/items\/[A-Za-z0-9_-]{1,80}$/.test(pathname)
    || /^\/pi-game-data\/maps\/[A-Za-z0-9_-]{1,80}$/.test(pathname)
    || /^\/pi-account\/characters\/[A-Za-z0-9_-]{1,32}$/.test(pathname)
    || /^\/pi-merchant\/[^/]+\/(dashboard|stand|market|skills)$/.test(pathname)
    || pathname.startsWith("/pi-sprite/")
    || pathname.startsWith("/js/")
    || pathname.startsWith("/images/")
    || pathname.startsWith("/img/")
    || pathname.startsWith("/css/")
    || pathname.startsWith("/fonts/")
    || pathname.startsWith("/socket.io/");
}

function filter_public_storage_entries(entries) {
  return require("./public-storage").filter_public_storage_entries(entries);
}

function express_request_paths(request) {
  const values = [request.originalUrl, request.url, request.path];
  const paths = [];
  values.forEach((value) => {
    if (!value) return;
    try {
      const pathname = new URL(String(value), `http://${request.headers.host || "localhost"}`).pathname;
      if (!paths.includes(pathname)) paths.push(pathname);
    } catch (_) {
    }
  });
  return paths.length ? paths : ["/"];
}

/** PI_PUBLIC_VIEW=false: nobody sees anything without logging in. Otherwise visitors may look at the monitor, not touch it. */
function public_view() {
  return !/^(0|false|no)$/i.test(process.env.PI_PUBLIC_VIEW || "");
}

let serves_dashboard = true;

/** Called by the game client server: whatever host a request names, nothing there is part of the dashboard that visitors may read. */
function without_dashboard() {
  serves_dashboard = false;
}

function is_monitor_request(request) {
  if (!serves_dashboard) return false;
  const host = String(request.headers && request.headers.host || "").toLowerCase();
  const publicHost = String(process.env.PI_PUBLIC_MONITOR_HOST || "").trim().toLowerCase();
  return (publicHost !== "" && host.replace(/:\d+$/, "") === publicHost) || host.endsWith(":" + (Number(process.env.PI_MONITOR_PORT) || 9024));
}

function safe_next(value) {
  const candidate = String(value || "/");
  if (!candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("\\")) return "/";
  return candidate;
}

function escape_html(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function login_page(message = "", next = "/") {
  const error = message
    ? `<div class="error">${escape_html(message)}</div>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CaracAL+ login</title>
<style>
html,body{margin:0;min-height:100%;background:#111;color:#eee;font:16px system-ui,sans-serif}
body{display:grid;place-items:center;padding:24px;box-sizing:border-box}
main{width:min(390px,100%);border:2px solid #777;border-radius:8px;background:#1c1c1c;padding:24px;box-sizing:border-box;box-shadow:0 8px 32px #000}
h1{margin:0 0 8px;color:#f0c766;font-size:22px}p{color:#aaa;font-size:13px;line-height:1.4}
label{display:block;margin:14px 0 6px;color:#ccc;font-size:13px}input{width:100%;box-sizing:border-box;padding:10px;border:1px solid #666;border-radius:4px;background:#111;color:#fff;font:inherit}
button{width:100%;margin-top:18px;padding:10px;border:1px solid #999;border-radius:4px;background:#353535;color:#fff;cursor:pointer;font:inherit}.error{margin:12px 0;padding:9px;border:1px solid #b55;border-radius:4px;background:#321;color:#ffadad;font-size:13px}
</style></head><body><main><h1>CaracAL+</h1><p>Sign in to access the monitor, client, Hub, APIs, and character tools.</p>${error}
<form method="post" action="/login"><input type="hidden" name="next" value="${escape_html(next)}">
<label for="username">Username</label><input id="username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in</button></form></main></body></html>`;
}

function set_cookie_header(token, max_age = AUTH_TTL_SECONDS) {
  const config = auth_config();
  const domain = config.cookie_domain ? `; Domain=${config.cookie_domain}` : "";
  return `${AUTH_COOKIE}=${token}; Max-Age=${max_age}; Path=/; HttpOnly; SameSite=Lax${domain}${config.secure_cookie ? "; Secure" : ""}`;
}

function read_request_body(request, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("Request body is too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function login_redirect(request) {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  return `/login?next=${encodeURIComponent(safe_next(url.pathname + url.search))}`;
}

function wants_json(request) {
  const accept = String(request.headers.accept || "");
  const contentType = String(request.headers["content-type"] || "");
  return accept.includes("application/json") || contentType.includes("application/json");
}

async function parse_login_body(request) {
  const raw = await read_request_body(request);
  const contentType = String(request.headers["content-type"] || "");
  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw || "{}");
      return {
        username: String(parsed?.username || ""),
        password: String(parsed?.password || ""),
        next: safe_next(parsed?.next),
      };
    } catch {
      return { username: "", password: "", next: "/" };
    }
  }
  const form = new URLSearchParams(raw);
  return {
    username: String(form.get("username") || ""),
    password: String(form.get("password") || ""),
    next: safe_next(form.get("next")),
  };
}

async function handle_node_auth(request, response) {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/pi-auth/state" && (request.method === "GET" || request.method === "HEAD")) {
    const is_authenticated = authenticated(request);
    const body = JSON.stringify({ ok: true, authenticated: is_authenticated, viewOnly: !is_authenticated, canWrite: is_authenticated });
    response.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...renewed_session(request) });
    response.end(request.method === "HEAD" ? undefined : body);
    return true;
  }
  if (url.pathname === "/login") {
    if (request.method === "GET" || request.method === "HEAD") {
      if (authenticated(request)) {
        response.writeHead(302, { location: safe_next(url.searchParams.get("next")) });
        response.end();
      } else {
        const body = login_page("", safe_next(url.searchParams.get("next")));
        response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        response.end(request.method === "HEAD" ? undefined : body);
      }
      return true;
    }
    if (request.method === "POST") {
      const jsonMode = wants_json(request);
      const { username, password, next } = await parse_login_body(request);
      const retryAfter = login_retry_after(request, username);
      if (retryAfter) {
        const message = "Too many sign-in attempts. Try again later.";
        const body = jsonMode ? JSON.stringify({ ok: false, error: message }) : login_page(message, next);
        response.writeHead(429, { "content-type": jsonMode ? "application/json; charset=utf-8" : "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": String(retryAfter) });
        response.end(body);
        return true;
      }
      const config = auth_config();
      if (!configured()) {
        const message = "Authentication is not configured. Run the setup script first.";
        const body = jsonMode ? JSON.stringify({ ok: false, error: message }) : login_page(message, next);
        response.writeHead(503, { "content-type": jsonMode ? "application/json; charset=utf-8" : "text/html; charset=utf-8", "cache-control": "no-store" });
        response.end(body);
        return true;
      }
      if (!right_name(username, config) || !verify_password(password, config.password_hash)) {
        record_login_failure(request, username);
        const message = "Invalid username or password.";
        const body = jsonMode ? JSON.stringify({ ok: false, error: message }) : login_page(message, next);
        response.writeHead(401, { "content-type": jsonMode ? "application/json; charset=utf-8" : "text/html; charset=utf-8", "cache-control": "no-store" });
        response.end(body);
        return true;
      }
      clear_login_failures(request, username);
      if (jsonMode) {
        response.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "set-cookie": set_cookie_header(create_token(config.user)),
          "cache-control": "no-store",
        });
        response.end(JSON.stringify({ ok: true, authenticated: true, viewOnly: false, canWrite: true }));
        return true;
      }
      response.writeHead(302, {
        location: next,
        "set-cookie": set_cookie_header(create_token(config.user)),
        "cache-control": "no-store",
      });
      response.end();
      return true;
    }
  }
  if (url.pathname === "/logout") {
    if (wants_json(request) || request.method === "POST") {
      response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "set-cookie": set_cookie_header("", 0),
        "cache-control": "no-store",
      });
      response.end(JSON.stringify({ ok: true, authenticated: false, viewOnly: true, canWrite: false }));
      return true;
    }
    response.writeHead(302, {
      location: "/login",
      "set-cookie": set_cookie_header("", 0),
      "cache-control": "no-store",
    });
    response.end();
    return true;
  }
  if (authenticated(request)) return false;
  if (public_view() && is_monitor_request(request) && public_monitor_read_path(request.method, url.pathname)) return false;
  if (request.method === "GET" || request.method === "HEAD") {
    response.writeHead(302, { location: login_redirect(request), "cache-control": "no-store" });
    response.end();
  } else {
    const body = JSON.stringify({ ok: false, error: "Authentication required", login: "/login" });
    response.writeHead(401, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    response.end(body);
  }
  return true;
}

async function handle_express_auth(request, response) {
  const paths = express_request_paths(request);
  const url = new URL(request.originalUrl || request.url || "/", `http://${request.headers.host || "localhost"}`);
  const send = (status, body, headers = {}) => {
    response.statusCode = status;
    for (const [key, value] of Object.entries(headers)) response.setHeader(key, value);
    response.end(request.method === "HEAD" ? undefined : body);
    return response;
  };
  const redirect = (location, headers = {}) => send(302, "", { ...headers, location });
  if (url.pathname === "/login") {
    if (request.method === "GET" || request.method === "HEAD") {
      if (authenticated(request)) return redirect(safe_next(url.searchParams.get("next")));
      return send(200, login_page("", safe_next(url.searchParams.get("next"))), {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
    }
    if (request.method === "POST") {
      const jsonMode = wants_json(request);
      const { username, password, next } = await parse_login_body(request);
      const retryAfter = login_retry_after(request, username);
      if (retryAfter) return send(429, JSON.stringify({ ok: false, error: "Too many sign-in attempts. Try again later." }), {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": String(retryAfter),
      });
      const config = auth_config();
      if (!configured()) {
        const message = "Authentication is not configured. Run the setup script first.";
        return send(503, jsonMode ? JSON.stringify({ ok: false, error: message }) : login_page(message, next), {
          "content-type": jsonMode ? "application/json; charset=utf-8" : "text/html; charset=utf-8",
          "cache-control": "no-store",
        });
      }
      if (!right_name(username, config) || !verify_password(password, config.password_hash)) {
        record_login_failure(request, username);
        const message = "Invalid username or password.";
        return send(401, jsonMode ? JSON.stringify({ ok: false, error: message }) : login_page(message, next), {
          "content-type": jsonMode ? "application/json; charset=utf-8" : "text/html; charset=utf-8",
          "cache-control": "no-store",
        });
      }
      clear_login_failures(request, username);
      if (jsonMode) {
        return send(200, JSON.stringify({ ok: true, authenticated: true, viewOnly: false, canWrite: true }), {
          "content-type": "application/json; charset=utf-8",
          "set-cookie": set_cookie_header(create_token(config.user)),
          "cache-control": "no-store",
        });
      }
      return redirect(next, { "set-cookie": set_cookie_header(create_token(config.user)) });
    }
  }
  if (url.pathname === "/logout") {
    if (wants_json(request) || request.method === "POST") {
      return send(200, JSON.stringify({ ok: true, authenticated: false, viewOnly: true, canWrite: false }), {
        "content-type": "application/json; charset=utf-8",
        "set-cookie": set_cookie_header("", 0),
        "cache-control": "no-store",
      });
    }
    return redirect("/login", { "set-cookie": set_cookie_header("", 0) });
  }
  if (paths.includes("/pi-auth/state") && (request.method === "GET" || request.method === "HEAD")) {
    const is_authenticated = authenticated(request);
    return send(200, JSON.stringify({ ok: true, authenticated: is_authenticated, viewOnly: !is_authenticated, canWrite: is_authenticated }), {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...renewed_session(request),
    });
  }
  if (authenticated(request)) return false;
  if (public_view() && is_monitor_request(request) && public_monitor_read_path(request.method, url.pathname)) return false;
  if (request.method === "GET" || request.method === "HEAD") return redirect(login_redirect(request), { "cache-control": "no-store" });
  return send(401, JSON.stringify({ ok: false, error: "Authentication required", login: "/login" }), {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
}

function express_middleware() {
  return (request, response, next) => {
    handle_express_auth(request, response)
      .then((handled) => {
        if (!handled) next();
      })
      .catch(next);
  };
}

function protect_express_router(router) {
  if (!router || router.__pi_auth_protected) return;
  const middleware = express_middleware();
  const stack = router.stack || (router._router && router._router.stack);
  if (Array.isArray(stack) && typeof router.use === "function") {
    const originalLength = stack.length;
    router.use(middleware);
    stack.unshift(...stack.splice(originalLength));
  } else if (typeof router.use === "function") {
    router.use(middleware);
  }
  router.__pi_auth_protected = true;
}

function authorize_websocket(request, socket) {
  if (authenticated(request)) return true;
  try {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  } catch (_) {
  }
  socket.destroy();
  return false;
}

async function write_auth_env(outputPath, username, password) {
  if (!username || !password) throw new Error("A non-empty username and password are required");
  if (!/^[A-Za-z0-9._-]+$/.test(username)) throw new Error("Username may contain only letters, numbers, dot, underscore, and hyphen");
  const secure_cookie = process.env.PI_AUTH_SECURE_COOKIE === undefined
    ? "true"
    : process.env.PI_AUTH_SECURE_COOKIE;
  const cookie_domain = process.env.PI_AUTH_COOKIE_DOMAIN === undefined
    ? ""
    : process.env.PI_AUTH_COOKIE_DOMAIN;
  const authLines = [
    `PI_AUTH_USER=${shell_quote(username)}`,
    `PI_AUTH_SECRET=${shell_quote(crypto.randomBytes(32).toString("base64url"))}`,
    `PI_AUTH_PASSWORD_HASH=${shell_quote(hash_password(password))}`,
    `PI_AUTH_TTL_SECONDS=${AUTH_TTL_SECONDS}`,
    `PI_AUTH_COOKIE_DOMAIN=${shell_quote(cookie_domain)}`,
    `PI_AUTH_SECURE_COOKIE=${shell_quote(secure_cookie)}`,
    "",
  ].join("\n");
  let existing = "";
  try {
    existing = fs.readFileSync(outputPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const authKeys = new Set(authLines.split("\n").filter(Boolean).map((line) => line.split("=", 1)[0]));
  const records = existing.match(/[^\n]*(?:\n|$)/g) || [];
  const kept = [];
  for (let index = 0; index < records.length; index += 1) {
    let record = records[index];
    const assignment = record.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([\s\S]*)$/);
    if (assignment) {
      const value = assignment[2].trimStart();
      const quote = value[0];
      if (["'", '"', "`"].includes(quote)) {
        while (!record.slice(record.indexOf(quote) + 1).includes(quote) && index + 1 < records.length) {
          record += records[++index];
        }
      }
      if (authKeys.has(assignment[1])) continue;
    }
    kept.push(record);
  }
  const preserved = kept.join("");
  const body = preserved + (preserved && !preserved.endsWith("\n") ? "\n" : "") + authLines;
  fs.mkdirSync(path.dirname(outputPath), { recursive: true, mode: 0o700 });
  const temporaryPath = `${outputPath}.${crypto.randomBytes(8).toString("hex")}.tmp`;
  let handle;
  try {
    handle = fs.openSync(temporaryPath, "wx", 0o600);
    fs.writeFileSync(handle, body, "utf8");
    fs.fsyncSync(handle);
    fs.closeSync(handle);
    handle = undefined;
    fs.renameSync(temporaryPath, outputPath);
    fs.chmodSync(outputPath, 0o600);
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
    try { fs.unlinkSync(temporaryPath); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
}

if (require.main === module && process.argv[2] === "--generate-env") {
  const outputPath = path.resolve(process.argv[3] || path.join(__dirname, "..", "config", "pi-auth.env"));
  const passwordPath = path.resolve(process.argv[4] || path.join(__dirname, "..", "config", "pi-auth-password.txt"));
  const username = String(process.argv[5] || "admin").trim();
  const password = crypto.randomBytes(18).toString("base64url");
  try {
    write_auth_env(outputPath, username, password).then(() => {
      fs.writeFileSync(passwordPath, password, { mode: 0o600 });
      fs.chmodSync(passwordPath, 0o600);
      process.stdout.write(`Authentication configuration written to ${outputPath}\n`);
    }).catch((error) => {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    });
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
} else if (require.main === module && process.argv[2] === "--write-env") {
  const outputPath = path.resolve(process.argv[3] || path.join(__dirname, "..", "config", "pi-auth.env"));
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => { input += chunk; });
  process.stdin.on("end", async () => {
    const lines = input.split(/\r?\n/);
    try {
      await write_auth_env(outputPath, String(lines[0] || "").trim(), String(lines[1] || ""));
      process.stdout.write(`Authentication configuration written to ${outputPath}\n`);
    } catch (error) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    }
  });
}

module.exports = {
  authenticated,
  authorize_websocket,
  express_middleware,
  without_dashboard,
  filter_public_storage_entries,
  handle_node_auth,
  public_view,
  public_monitor_read_path,
  protect_express_router,
  strip_local_auth_cookie,
};
