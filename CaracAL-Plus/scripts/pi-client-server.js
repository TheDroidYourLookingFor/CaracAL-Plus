#!/usr/bin/env node
require("./load-env");

const http = require("node:http");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const pi_auth = require("./pi-auth");
pi_auth.without_dashboard();
const site_config = require("./site-config");
const { installBattleText } = require("./hub-battle-text");
const { VIEWER_KEY, useViewerFiles, buildViewerFile } = require("./hub-viewer-files");
const { installCowModels } = require("./hub-cow-models");
const { installHubView3D } = require("./hub-view-3d");
const WORLD_FILES = new Set(["/vendor/three.module.min.mjs", "/vendor/al3d-world.min.mjs"]);

const ROOT = path.resolve(__dirname, "..");
const { WebSocket, WebSocketServer } = require(path.join(
  ROOT,
  "vendor",
  "caracAL",
  "node_modules",
  "ws",
));
const PORT = Number(process.env.CLIENT_PORT || 8088);
function latestCachedVersion() {
  try {
    const version = fsSync
      .readFileSync(path.join(ROOT, "client", "export", "LATEST_VERSION.txt"), "utf8")
      .trim();
    if (/^\d+$/.test(version)) return version;
  } catch (_) {
  }
  return "16846";
}
const VERSION = process.env.CLIENT_VERSION || latestCachedVersion();
const CLIENT_ROOT = path.join(ROOT, "client", "export", VERSION);
const REMOTE_ORIGIN = "https://adventure.land";
const HUB_PARTY_PORTRAIT_CACHE_KEY = "20261003-2";
const PI_MONITOR_ORIGIN = process.env.PI_MONITOR_ORIGIN || "http://127.0.0.1:9024";
const PI_STORAGE_PATH = path.join(ROOT, "vendor", "caracAL", "localStorage", "caraGarage.jsonl");
const PI_STORAGE_ROTATION_PATH = path.join(ROOT, "vendor", "caracAL", "localStorage", "caraGarage.other.jsonl");
const REMOTE_FETCH_ATTEMPTS = Math.max(1, Number(process.env.REMOTE_FETCH_ATTEMPTS || 2));
const REMOTE_RETRY_DELAY_MS = Math.max(0, Number(process.env.REMOTE_RETRY_DELAY_MS || 300));

const PI_LAYOUT_STYLE = `<style id="pi-layout-fix">
  @media (max-width: 760px) {
    html, body { overflow-x: hidden; }
    #toprightcorner {
      left: 0;
      right: 0;
      width: 100%;
      max-width: 100vw;
      box-sizing: border-box;
      overflow: visible;
    }
    #toprightcorner .game-controls {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      margin-left: 0;
      justify-content: flex-end;
      flex-wrap: wrap;
      white-space: normal;
      gap: 2px;
    }
    #toprightcorner .game-controls .gamebutton {
      flex: 0 0 auto;
    }
    #toprightcorner .serverinfo-row { text-align: center; }
    #toprightcorner #serverinfo {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      overflow: visible;
    }
    #toprightcorner #serverinfo > * {
      box-sizing: border-box;
      max-width: 100%;
    }
  }

  .selection-character {
    box-sizing: border-box;
    max-width: calc(100vw - 16px);
  }
  .selection-character:has(.selection-home-server) {
    padding-top: 14px;
  }
  .selection-character .selection-home-server {
    top: 3px;
    right: 4px;
    z-index: 1;
    padding-left: 4px;
    background: #000;
    white-space: nowrap;
  }
  @media (max-width: 520px) {
    #pagewrapped {
      width: calc(100vw - 16px);
      max-width: 100%;
      box-sizing: border-box;
    }
    .selection-character { width: min(160px, calc(100vw - 24px)) !important; }
    .selection-character .selection-home-server {
      font-size: 14px;
      line-height: 12px;
    }
  }
</style>`;

const PI_HUB_MINIMAP_STYLE = `<style id="pi-hub-minimap-mode">
  html, body { width: 100% !important; height: 100% !important; min-width: 0 !important; min-height: 0 !important; overflow: hidden !important; background: #05080d !important; }
  #toprightcorner, #bottomrightcorner, #bottomleftcorner, #bottomleftcorner2, #topmid, #bottommid, #topleftcornerui,
  .gamebutton, button, input, select, textarea, [role="button"], .game-controls, #comm-chat, #comm {
    display: none !important; visibility: hidden !important; pointer-events: none !important;
  }
  #progressui { opacity: .01 !important; pointer-events: none !important; }
  canvas { display: block !important; max-width: 100vw !important; max-height: 100vh !important; }
</style>`;

const PI_SPECTATOR_SECRETS = { byId: new Map(), byName: new Map() };
const PI_REDACTED = "__PI_REDACTED__";

function cacheAndRedactCharacters(list) {
  if (!Array.isArray(list)) return [];
  return list.map((c) => {
    if (!c || typeof c !== "object") return c;
    if (typeof c.secret === "string" && c.secret && c.secret !== PI_REDACTED) {
      if (c.id) PI_SPECTATOR_SECRETS.byId.set(String(c.id), c.secret);
      if (c.name) PI_SPECTATOR_SECRETS.byName.set(String(c.name), c.secret);
    }
    return {
      id: c.id,
      name: c.name,
      level: c.level,
      type: c.type,
      online: c.online,
      server: c.server,
      secret: PI_REDACTED,
      skin: c.skin,
      cx: c.cx,
      in: c.in,
      map: c.map,
      x: c.x,
      y: c.y,
      home: c.home,
    };
  });
}

let _cachedSession = null;
let _cachedSessionAt = 0;
function getCachedSession() {
  const now = Date.now();
  if (_cachedSessionAt && now - _cachedSessionAt < 30000) return _cachedSession;
  _cachedSessionAt = now;
  _cachedSession = getConfiguredSession();
  return _cachedSession;
}

function redactKnownSecrets(text) {
  let out = String(text || "");
  if (!out) return out;
  const session = getCachedSession();
  if (session && session.userAuth && out.indexOf(session.userAuth) !== -1) {
    out = out.split(session.userAuth).join(PI_REDACTED);
  }
  for (const s of PI_SPECTATOR_SECRETS.byId.values()) {
    if (s && s.length >= 8 && out.indexOf(s) !== -1) {
      out = out.split(s).join(PI_REDACTED);
    }
  }
  return out;
}

function sanitizePublicHubHtml(html, defaultCharacterName) {
  let out = html.replace(
    /(\{[^}]*?"id"\s*:\s*"([^"]+)"[^}]*?"name"\s*:\s*"([^"]+)"[^}]*?"secret"\s*:\s*"([^"]+)"[^}]*?\})/g,
    (_m, obj, id, name, sec) => {
      if (sec && sec !== PI_REDACTED) {
        if (!PI_SPECTATOR_SECRETS.byId.has(id)) PI_SPECTATOR_SECRETS.byId.set(id, sec);
        if (!PI_SPECTATOR_SECRETS.byName.has(name)) PI_SPECTATOR_SECRETS.byName.set(name, sec);
      }
      return obj.replace(`"secret":"${sec}"`, `"secret":"${PI_REDACTED}"`).replace(`"secret": "${sec}"`, `"secret":"${PI_REDACTED}"`);
    },
  );
  out = out.replace(/"secret"\s*:\s*"([^"]+)"/g, (_m, sec) => {
    if (sec && sec !== PI_REDACTED && sec.length >= 12) return `"secret":"${PI_REDACTED}"`;
    return _m;
  });
  out = out.replace(/"code_list"\s*:\s*\{[^}]*\}/g, '"code_list":{}');
  out = redactKnownSecrets(out);
  const safeDefaultChar = JSON.stringify(String(defaultCharacterName || ""))
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  const wsBridge = `<script id="pi-spectator-ws-bridge">(function(){
  if (typeof window.__piSpecChar !== "string") window.__piSpecChar = ${safeDefaultChar};
  if (typeof window.io !== "function") return;
  var origIo = window.io;
  function attachSpecChar(opts) {
    var wantedChar = window.__piSpecChar || ${safeDefaultChar};
    if (!wantedChar) return;
    if (typeof opts.query === "string" && opts.query.indexOf("secret=") >= 0 && opts.query.indexOf("pi_spec_char=") < 0) {
      opts.query += "&pi_spec_char=" + encodeURIComponent(wantedChar);
    } else if (opts.query && typeof opts.query === "object" && opts.query.secret && !opts.query.pi_spec_char) {
      opts.query = Object.assign({}, opts.query, { pi_spec_char: wantedChar });
    }
  }
  window.io = function(url, options) {
    try {
      var opts = Object.assign({}, options || {});
      attachSpecChar(opts);
      if (typeof opts.path === "string" && opts.path.indexOf("/_pi_game_ws/") === 0) {
        opts.path = opts.path.replace("/_pi_game_ws/", "/_pi_spectator_ws/");
        return origIo(location.origin, opts);
      }
      var raw = String(url || "");
      var u = new URL(/^https?:\\/\\//i.test(raw) || /^wss?:\\/\\//i.test(raw) ? raw : "https://" + raw.replace(/^\\/+/, ""));
      if (/^[a-z0-9.-]+\\.adventure\\.land$/i.test(u.hostname)) {
        var origPath = opts.path || "/socket.io/";
        opts.path = "/_pi_spectator_ws/" + encodeURIComponent(u.hostname) + "/" + origPath.replace(/^\\/+/, "");
        return origIo(location.origin, opts);
      }
    } catch (_) {}
    return origIo(url, options);
  };
})();</script>`;
  out = /(<script[^>]+socket\.io[^>]*><\/script>)/i.test(out)
    ? out.replace(/(<script[^>]+socket\.io[^>]*><\/script>)/i, "$1" + wsBridge)
    : out.replace(/<\/head>/i, wsBridge + "</head>");
  return out;
}

const readPublicHub = require("./public-hub-cache")();

async function serveSanitizedServersAndCharacters(req, res) {
  const session = getConfiguredSession();
  if (!session) return sendText(res, 503, JSON.stringify({ success: false }), "application/json; charset=utf-8");
  const fresh = /[?&]pi_fresh=1(?:&|$)/.test(req.url);
  const result = await readPublicHub((fresh ? "characters-now:" : "characters:") + session.userId, fresh ? 1000 : 5000, () => loadPublicCharacters(session));
  return sendText(res, result.status, result.body.toString(), "application/json; charset=utf-8");
}

async function loadPublicCharacters(session) {
  const upstream = await fetch(REMOTE_ORIGIN + "/api/servers_and_characters", {
    method: "POST",
    headers: {
      cookie: `auth=${session.userId}-${session.userAuth}`,
      "content-type": "application/json; charset=utf-8",
    },
    body: "{}",
  });
  const payload = await upstream.json();
  const info = (payload.infs || []).find((item) => item && item.type === "servers_and_characters");
  const safe = {
    success: true,
    infs: info
      ? [{ type: "servers_and_characters", servers: info.servers || [], characters: cacheAndRedactCharacters(info.characters) }]
      : [],
  };
  return { status: upstream.ok && info ? 200 : 502, body: Buffer.from(JSON.stringify(safe)) };
}

function isPublicHubMinimapRequest(req) {
  const method = String(req.method || "").toUpperCase();
  let parsed;
  try {
    parsed = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  } catch (_) {
    return false;
  }
  const p = parsed.pathname;
  const referer = String(req.headers.referer || "");
  if (method === "GET" || method === "HEAD") {
    if (p === "/_alhub/hub" && parsed.searchParams.get("pi_minimap") === "1") return true;
    if (/^\/_alhub\/(js|css|images|img|fonts|sounds|phrases|socket\.io)\//.test(p)) return true;
    if (p.startsWith("/sounds/")) return true;
    if (p === "/_alhub/data.js" || p === "/_alhub/favicon.ico" || p === "/pi-localstorage-bridge.js" || p === "/fonts/inpin-hongmengti.ttf" || WORLD_FILES.has(p)) return true;
    return false;
  }
  if (referer.includes("pi_minimap=1")) {
    if (method === "POST" && p === "/api/servers_and_characters") return true;
    if (method === "POST" && (p === "/api/pull_chat" || p === "/api/pull_chats")) return true;
    if (method === "PUT" && p === "/pi-storage/sync") return true;
    if (method === "POST" && p === "/pi-perf") return true;
  }
  return false;
}

/**
 * Runs inside the cross-origin spectator frame. Only decorate existing player
 * tags so the Hub keeps ownership of sprite positioning and visibility.
 */
function installHubNameplates() {
  const plates = new Map();
  let party, colors, timer, font;
  window.__piPlateActivity = function (active) {
    clearInterval(timer);
    timer = null;
    if (active && party?.size && font?.status === "loaded") {
      update();
      timer = setInterval(update, 150);
    }
  };
  function restore(tag, plate) {
    if (!plate.native._destroyed) plate.native.renderable = plate.original;
    if (!plate.graphic._destroyed) plate.graphic.destroy({ children: true });
    plates.delete(tag);
  }
  function update() {
    const visible = new Set();
    for (const player of Object.values(window.entities || {})) {
      const tag = player.name_tag;
      if (player.type !== "character" || player.npc || !tag || tag._destroyed || !tag.children.length) continue;
      visible.add(tag);
      const member = party.has(player.name);
      const color = colors[player.ctype] || "#eeeeee";
      const current = plates.get(tag);
      if (current && current.member === member && current.color === color) continue;
      if (current) restore(tag, current);
      const graphic = new PIXI.Graphics();
      const label = new PIXI.Text(player.name, {
        fontFamily: "Inpin Hongmengti", fontSize: 32, fill: member ? "#0b0d10" : color,
        stroke: "#0b0d10", strokeThickness: member ? 0 : 5, lineJoin: "round",
      });
      label.anchor.set(0.5);
      label.scale.set(0.25);
      if (member) {
        const w = Math.ceil(label.width / 2) + 3;
        graphic.lineStyle(1, 0x0b0d10).beginFill(parseInt(color.slice(1), 16));
        graphic.drawPolygon([-w + 1, -5, w + 1, -5, w - 1, 5, -w - 1, 5, -w + 1, -5]);
        graphic.endFill();
        graphic.__piPlate = { w, color };
      }
      graphic.addChild(label);
      const native = tag.children[0];
      graphic.y = native.y + 5;
      tag.addChild(graphic);
      plates.set(tag, { graphic, native, original: native.renderable, member, color });
      native.renderable = false;
    }
    for (const [tag, plate] of plates) {
      if (!visible.has(tag)) restore(tag, plate);
    }
  }
  window.addEventListener("message", async event => {
    if (event.source !== window.parent || event.data?.type !== "caracal-moo") return;
    if (!Array.isArray(event.data.party) || !event.data.colors) return;
    party = new Set(event.data.party);
    colors = event.data.colors;
    if (!party.size) {
      clearInterval(timer);
      timer = null;
      for (const [tag, plate] of plates) restore(tag, plate);
      return;
    }
    if (!font) {
      font = new FontFace("Inpin Hongmengti", "url(/fonts/inpin-hongmengti.ttf)");
      document.fonts.add(font);
    }
    try { await font.load(); } catch { return; }
    if (!timer && party.size && !window.__piViewPaused) window.__piPlateActivity(true);
  });
}

/**
 * Runs inside a Live Hub view. The game draws every ground tile by itself on every frame, about 9,000 of them on a large
 * window. Here the tiles around the camera are drawn once into one picture per water frame, which stays until the game lays
 * its tiles again. Order, places and textures remain the game's own.
 */
function installHubGround() {
  const frames = [];
  let ground, picture, shown = null, tiles = null, tried = null, left = 0, top = 0, wide = 0, high = 0;
  function trimFrames(keep) {
    for (let i = 0; i < frames.length; i++) {
      if (!frames[i] || i === keep) continue;
      frames[i].texture.destroy?.(true);
      frames[i] = null;
    }
  }
  /** Gives the tiles back before the game takes them out of the map or puts them in again. */
  function release() {
    if (ground?.children.length) ground.removeChildren();
    if (picture?.parent) picture.parent.removeChild(picture);
    if (window.__piViewPaused || !window.water_tiles?.length) trimFrames(shown);
    shown = tiles = tried = null;
  }
  /** Takes the tiles the game has just laid out of the map and puts the picture in their place. */
  function collect() {
    const laid = tried = window.map_tiles;
    const start = laid.length ? window.map.children.indexOf(laid[0]) : -1;
    if (start < 0 || laid.some((tile, i) => tile.tilePosition || window.map.children[start + i] !== tile)) return;
    const border = window.mdraw_border * window.scale;
    left = Math.floor(window.map.last_max_x - window.width / window.scale - 2 * border);
    top = Math.floor(window.map.last_max_y - window.height / window.scale - 2 * border);
    wide = Math.ceil(window.map.last_max_x) - left + 1;
    high = Math.ceil(window.map.last_max_y) - top + 1;
    if (!(wide > 0 && high > 0 && wide <= 4096 && high <= 4096)) return;
    ground = ground || new PIXI.Container();
    for (const tile of window.map.removeChildren(start, start + laid.length)) ground.addChild(tile);
    ground.position.set(-left, -top);
    if (!picture || picture._destroyed) picture = new PIXI.Sprite();
    picture.position.set(left, top);
    window.map.addChildAt(picture, start);
    for (const frame of frames) if (frame) frame.fresh = false;
    shown = null;
    tiles = laid;
  }
  /** Shows the picture of the current water frame and draws it if the ground has changed since. */
  function show() {
    const animated = window.water_tiles.length > 0;
    const index = animated ? window.last_water_frame : 0;
    const single = !animated || wide * high * 3 > 4096 * 4096;
    if (single && !frames[index] && shown != null && frames[shown]) {
      frames[index] = frames[shown];
      frames[shown] = null;
      frames[index].fresh = false;
    }
    let frame = frames[index];
    if (frame?.fresh && shown === index) return;
    if (!frame) frame = frames[index] = { texture: PIXI.RenderTexture.create(wide, high, PIXI.SCALE_MODES.NEAREST, 1), fresh: false };
    if (!frame.fresh) {
      if (frame.texture.width !== wide || frame.texture.height !== high) frame.texture.resize(wide, high);
      window.renderer.render(ground, frame.texture, true);
      frame.fresh = true;
    }
    picture.texture = frame.texture;
    shown = index;
    if (single) trimFrames(index);
  }
  /** Follows after the game has looked at its tiles, on every frame. */
  function update() {
    if (window.map.cached || !window.map_tiles.length) return;
    if (window.map_tiles !== tried) collect();
    if (tiles && !window.__piViewPaused) show();
  }
  const timer = setInterval(() => {
    if (typeof window.retile_the_map !== "function" || typeof window.detach_map_tiles !== "function" || !window.renderer) return;
    clearInterval(timer);
    if (window.renderer.type !== PIXI.RENDERER_TYPE.WEBGL || window.mdraw_mode !== "redraw") return;
    let trimTimer;
    function trim() {
      clearTimeout(trimTimer);
      trimFrames(shown);
    }
    function activity(active) {
      clearTimeout(trimTimer);
      if (!active) trimTimer = setTimeout(() => { if (window.__piViewPaused) trim(); }, 1500);
    }
    window.piGround = { release, update, trim, activity };
    if (window.__piViewPaused) activity(false);
    window.document?.addEventListener("visibilitychange", () => { if (window.document.hidden) trim(); });
    if (window.piViewerFiles?.["/js/game.js"]) return;
    const detach = window.detach_map_tiles, retile = window.retile_the_map;
    window.detach_map_tiles = function () {
      release();
      return detach.apply(this, arguments);
    };
    window.retile_the_map = function () {
      const result = retile.apply(this, arguments);
      update();
      return result;
    };
  }, 100);
}

/** Runs inside every Hub view: hands the dashboard the drawing of a cave floor, which only a game client receives. */
function installHubZoneMap() {
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data?.type !== "caracal-zone-map" || !/^zone_[a-f0-9]+_\d+$/.test(event.data.key)) return;
    const geometry = window.G?.geometry?.[event.data.key];
    if (geometry?.tiles?.length) event.source.postMessage({ type: "caracal-zone-map", key: event.data.key, geometry }, event.origin);
  });
}

/** Draws the chests the dashboard reports for the character on screen, opens them with him and shows the gold, items and XP he gets: the game tells only him. */
function installHubChests() {
  const shown = new Map();
  let lastGain = 0;
  /** Gold and items rise from the chest, each with its icon. Without the styled text the game writes them its own way. */
  const spill = ({ x, y, gold, loot }) => {
    if (typeof window.d_text !== "function") return;
    if (gold > 0) window.d_text("+" + Math.round(gold), x, y - 10, { color: "+gold", size: "large" });
    for (const [name, quantity, level] of Array.isArray(loot) ? loot.slice(0, 8) : []) {
      const item = window.G?.items?.[name];
      if (item) window.d_text(item.name + (level > 0 ? " +" + level : "") + (quantity > 1 ? " x" + quantity : ""), x, y - 22, { color: "#4BAEAA", piKind: "loot", piSkin: item.skin });
    }
  };
  const open = (id, found) => {
    const chest = window.chests?.[id];
    if (!chest || chest.openning) return;
    spill(found);
    chest.openning = new Date();
    window.set_texture(chest, ++chest.frame);
    chest.alpha = 0.8;
  };
  const remove = (id) => {
    const chest = window.chests?.[id];
    if (!chest) return;
    window.destroy_sprite(chest);
    delete window.chests[id];
  };
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (event.source !== window.parent || data?.type !== "caracal-chests" || !Array.isArray(data.chests) || typeof window.add_chest !== "function") return;
    if (window.character || window.observing?.name !== data.character || !window.map) return;
    window.draw_trigger(() => {
      const here = data.map === window.current_map ? data.chests.slice(0, 40) : [], now = Date.now();
      const him = window.entities?.[data.character];
      for (const [id, amount] of Array.isArray(data.xp) ? data.xp : []) {
        if (!(id > lastGain) || !(amount > 0)) continue;
        lastGain = id;
        if (him && !him.dead && data.map === window.current_map) window.d_text?.("+" + Math.round(amount), him, { color: "#753D8C", size: "large", piKind: "xp" });
      }
      for (const found of here) {
        const { id, x, y, kind, open: opened } = found;
        if (typeof id !== "string" || !Number.isFinite(x) || !Number.isFinite(y) || !/^[a-z0-9_]{1,24}$/.test(kind)) continue;
        if (!window.chests[id]) {
          if (shown.has(id)) continue;
          window.add_chest({ id, x, y, chest: kind, items: 0, map: data.map });
          if (window.chests[id]) window.chests[id].interactive = window.chests[id].buttonMode = false;
          shown.set(id, now);
        }
        if (opened) setTimeout(() => window.draw_trigger(() => open(id, found)), Math.max(0, 450 - (now - shown.get(id))));
      }
      const listed = new Set(here.map((chest) => chest.id));
      for (const [id, at] of shown) {
        if (listed.has(id)) continue;
        remove(id);
        if (now - at > 60000) shown.delete(id);
      }
    });
  });
}

/** Center each spectator frame on the drawn character. Keep the game's arrival coordinates while the new entity loads. */
function installHubFollow() {
  function steer() {
    const map = window.map;
    if (window.character || !map || !window.observing) return;
    const target = window.entities?.[window.observing.name];
    if (!target || target.dead || !Number.isFinite(target.real_x) || !Number.isFinite(target.real_y)) return;
    if (target.map != null && target.map !== window.current_map) return;
    if (target.in != null && target.in !== window.current_in) return;
    map.real_x = target.real_x;
    map.real_y = target.real_y;
  }

  const stageEffects = ["v_shake", "v_shake_minor", "v_dive", "h_shake", "h_minor"];
  window.piSteer = () => { try { steer(); } catch (_) {} };
  window.piStill = (name, sprite) => Boolean(!window.character && window.observing && (stageEffects.includes(name) ||
    sprite && sprite === window.entities?.[window.observing.name] && !(name === "attack_animation_logic" && sprite.attack_motion)));

  const timer = setInterval(() => {
    if (typeof window.position_map !== "function") return;
    clearInterval(timer);
    const effects = [...stageEffects, "attack_animation_logic", "v_shake_i", "v_shake_i2", "v_shake_i_minorX",
      "rshake_i_major", "v_dive_i", "sway", "mojo", "flurry", "bump_up"];
    if (!window.piViewerFiles?.["/js/functions.js"]) for (const name of effects) {
      const effect = window[name];
      if (typeof effect === "function") window[name] = function (sprite) {
        return window.piStill(name, sprite) ? undefined : effect.apply(this, arguments);
      };
    }
    const handle = window.handle_entities;
    if (typeof handle === "function") window.handle_entities = function (data, args) {
      if (!window.character && args?.new_map && data && (Array.isArray(data.players) || Array.isArray(data.monsters))) {
        const live = new Set();
        for (const p of data.players || []) if (p && p.id != null) live.add(String(p.id));
        for (const m of data.monsters || []) if (m && m.id != null) live.add(String(m.id));
        for (const [id, ent] of Object.entries(window.entities || {})) {
          if (!ent || ent.dead || id.startsWith("DEAD") || live.has(String(id))) continue;
          if (typeof window.on_disappear === "function") window.on_disappear({ id, reason: "stale" });
          else ent.dead = "vision";
        }
      }
      return handle.apply(this, arguments);
    };
    if (window.piViewerFiles?.["/js/game.js"]) return;
    const place = window.position_map;
    window.position_map = function () {
      window.piSteer();
      return place.apply(this, arguments);
    };
  }, 100);
}

/**
 * Runs inside every Hub view. The Live page keeps all four open so that switching is instant, but they share one browser
 * thread: a view that is not on screen draws nothing, runs its game loop once a second, and after a few seconds asks the
 * relay to stop sending (pi:sleep, spectator-relay.js). Shown again, it gets the current picture at once.
 * The view on screen reports what held it up (see /pi-perf below), so that a drop in frames can be explained.
 */
function installHubActiveGate() {
  let active = true;
  let patched = false;
  const parked = new Map();
  let parkedId = 0;
  let parkTimer = 0;
  let busy = 0;
  let drawing = 0;
  let focused = "?";
  const nextFrame = window.requestAnimationFrame.bind(window);
  const cancelFrame = window.cancelAnimationFrame.bind(window);
  const run = (callback) => (time) => {
    const started = performance.now();
    try { callback(time); } finally { busy += performance.now() - started; }
  };
  function unpark(now) {
    clearTimeout(parkTimer);
    parkTimer = 0;
    for (const [id, entry] of [...parked]) {
      if (!parked.has(id) || entry.scheduled != null) continue;
      if (now) {
        entry.scheduled = nextFrame((time) => {
          if (parked.delete(id)) run(entry.callback)(time);
        });
      } else {
        parked.delete(id);
        try { entry.callback(performance.now()); } catch (error) { console.error(error); }
      }
    }
  }
  let slowMs = 0;
  let slowAt = 0;
  /** While another window is in use, the frames in between are left out, for everything that draws. */
  function slowFrame(callback) {
    const id = --parkedId, entry = { callback };
    const wait = (time) => {
      if (!parked.has(id)) return;
      if (time !== slowAt && time - slowAt < slowMs - 3) { entry.scheduled = nextFrame(wait); return; }
      parked.delete(id);
      slowAt = time;
      run(callback)(time);
    };
    parked.set(id, entry);
    entry.scheduled = nextFrame(wait);
    return id;
  }
  window.requestAnimationFrame = (callback) => {
    if (active) return slowMs ? slowFrame(callback) : nextFrame(run(callback));
    const id = --parkedId;
    parked.set(id, { callback });
    if (!parkTimer) parkTimer = setTimeout(unpark, asleepOn ? 1000 : 250);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (id >= 0) return cancelFrame(id);
    const entry = parked.get(id);
    if (entry?.scheduled != null) cancelFrame(entry.scheduled);
    parked.delete(id);
    if (!parked.size && parkTimer) {
      clearTimeout(parkTimer);
      parkTimer = 0;
    }
  };
  let hiddenAt = 0, meterSocket, visibleBytes = 0, hiddenBytes = 0;
  function measurePacket({data}) {
    let bytes = typeof data === "string" ? data.length : data?.byteLength ?? data?.size ?? 0;
    if (typeof data === "string") {
      for (let i = data.search(/[^\x00-\x7f]/); i >= 0 && i < data.length; i++) {
        const code = data.codePointAt(i);
        if (code > 65535) { bytes += 2; i++; }
        else if (code > 127) bytes += code > 2047 ? 2 : 1;
      }
    }
    if (active) visibleBytes += bytes;
    else hiddenBytes += bytes;
  }
  let asleepOn = "";
  let selected = true;
  setInterval(() => {
    const socket = window.socket;
    const ws = socket?.io?.engine?.transport?.ws;
    if (ws !== meterSocket) {
      meterSocket?.removeEventListener?.("message", measurePacket);
      meterSocket = ws;
      ws?.addEventListener?.("message", measurePacket);
    }
    if (active || !socket?.connected || asleepOn === socket.id || performance.now() - hiddenAt < 3000 || !patched || (!window.game_loaded && !Object.keys(window.entities || {}).length)) return;
    asleepOn = socket.id;
    socket.emit("pi:sleep");
  }, 1000);
  function patch() {
    if (patched || !window.renderer || typeof window.renderer.render !== "function") return patched;
    const render = window.renderer.render;
    window.renderer.render = function () {
      if (!active) return;
      const started = performance.now();
      const root = arguments[0];
      let result;
      if (!wakeReady && window.__pi3DReady && window.__pi3DReady === window.current_map &&
          !arguments[1] && root && root === window.stage && root._tempDisplayObjectParent &&
          typeof root.updateTransform === "function") {
        if (root.isStage) root.updateStage();
        const parent = root.parent;
        root.parent = root._tempDisplayObjectParent;
        try { root.updateTransform(); } finally { root.parent = parent; }
      } else result = render.apply(this, arguments);
      drawing += performance.now() - started;
      if (wakeReady) {
        wakeMs = Math.round(performance.now() - wakeAt);
        wakeReady = false;
        emitDiagnostics(performance.now());
      }
      return result;
    };
    return patched = true;
  }
  function updateActive() {
    const next = selected && !document.hidden;
    if (next === active) return;
    active = next;
    window.__piViewPaused = !active;
    window.piGround?.activity?.(active);
    window.__piPlateActivity?.(active);
    window.__piBattleActivity?.();
    window.__piView3DActivity?.();
    patch();
    if (!active) {
      hiddenAt = performance.now();
      window.cancelAnimationFrame(counter);
      stopWakeProbe();
      return;
    }
    startDiagnostics();
    wakeAt = performance.now();
    wakeReady = true;
    if (asleepOn) {
      if (window.socket?.id === asleepOn) {
        if (window.socket.on && window.socket.off) {
          wakeReady = false;
          wakeSocket = window.socket;
          wakeSocket.on("entities", received);
          wakeSocket.on("new_map", received);
          wakeSocket.on("disconnect", stopWakeProbe);
        }
        window.socket.emit("pi:wake");
      }
      asleepOn = "";
    }
    window.force_draw_on = true;
    window.last_count = null;
    quietUntil = performance.now() + 1500;
    unpark(true);
  }
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-hub-active") return;
    selected = Boolean(event.data.active);
    updateActive();
  });
  document.addEventListener("visibilitychange", updateActive);
  const timer = setInterval(() => { if (patch()) clearInterval(timer); }, 250);

  let counter;
  let stuck = 0, longTasks = false;
  try {
    new PerformanceObserver((list) => { for (const task of list.getEntries()) stuck = Math.max(stuck, task.duration); }).observe({ entryTypes: ["longtask"] });
    longTasks = Boolean(PerformanceObserver.supportedEntryTypes?.includes("longtask"));
  } catch (_) {}
  let quietUntil = 15000;
  let sentAt = 0;
  function report(text, more) {
    if (!active || document.hidden || performance.now() < quietUntil || performance.now() - sentAt < 3000) return;
    sentAt = performance.now();
    const seen = Object.values(window.entities || {}).length;
    fetch("/pi-perf", { method: "POST", body: `${window.observing?.name || "?"} on ${window.current_map || "?"}, ${seen} around, ${window.innerWidth}x${window.innerHeight}: ${text}${more ? more() : ""}`.slice(0, 1400) }).catch(() => {});
  }
  /** What a drop needs to be explained: drawing time, focus and browser. */
  function circumstances() {
    return `drawing ${(drawing / frames).toFixed(1)}ms, ${window.renderer?.type === 1 ? "WebGL" : "canvas"}, ${window.map?.children?.length} on the map, window in focus: ${focused}, ${/(Firefox|Edg|OPR|Chrome)\/\d+/.exec(navigator.userAgent)?.[0] || "?"}`;
  }
  let page = "";
  let pageAt = 0;
  window.addEventListener("message", (event) => {
    if (event.source === window.parent && event.data?.type === "caracal-page-focus") {
      focused = event.data.focused ? "yes" : "no";
      const wanted = !event.data.focused && event.data.rate > 0 ? 1000 / event.data.rate : 0;
      if (wanted !== slowMs) {
        slowMs = wanted;
        best = 0;
        quietUntil = performance.now() + 2000;
      }
    }
  });
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-slow-frame") return;
    page = String(event.data.text || "");
    pageAt = performance.now();
  });
  let frames = 0;
  let best = 0;
  let countedAt = performance.now();
  let shownAt = countedAt;
  let busyAtLast = 0;
  let total = 0;
  let wakeAt = 0, wakeMs = null, wakeReady = false, wakeSocket = null, diagnosticsAt = 0;
  const gaps = new Uint16Array(180);
  let samples = 0;
  function stopWakeProbe() {
    wakeReady = false;
    if (!wakeSocket) return;
    wakeSocket.off("entities", received);
    wakeSocket.off("new_map", received);
    wakeSocket.off("disconnect", stopWakeProbe);
    wakeSocket = null;
  }
  function received() {
    stopWakeProbe();
    wakeReady = true;
  }
  function emitDiagnostics(time) {
    diagnosticsAt = time;
    const recent = gaps.slice(0, Math.min(samples, gaps.length)).sort();
    const percentile = (p) => recent[Math.ceil(recent.length * p) - 1] ?? null;
    window.parent.postMessage({ type: "caracal-hub-diagnostics", wakeMs,
      visibleBytes, hiddenBytes, p95Ms: percentile(.95), medianMs: percentile(.5), health: window.__piHubHealth }, "*");
  }
  function startDiagnostics() {
    countedAt = shownAt = diagnosticsAt = performance.now();
    frames = best = busy = drawing = busyAtLast = total = stuck = samples = 0;
    counter = window.requestAnimationFrame(count);
  }
  function count(time) {
    if (!active) return;
    frames += 1;
    const gap = time - shownAt;
    if (gap > 0) gaps[samples++ % gaps.length] = Math.min(65535, Math.round(gap));
    if (time - diagnosticsAt >= 3000) emitDiagnostics(time);
    const own = total + busy - busyAtLast;
    shownAt = time;
    busyAtLast = total + busy;
    if (gap > 90 && time > quietUntil) setTimeout(() => {
      const late = longTasks ? `${Math.round(stuck)}ms` : "unknown";
      stuck = 0;
      report(`${Math.round(gap)}ms without a frame; this view's game loop ${Math.round(own)}ms; page thread busy ${late}; page: ${performance.now() - pageAt < 1500 ? page : "nothing long"}`);
    }, 300);
    if (time - countedAt >= 1000) {
      const rate = frames * 1000 / (time - countedAt);
      if (time > quietUntil) best = Math.max(best * 0.999, rate);
      if (rate < best * 0.6) report(`${Math.round(rate)} FPS instead of ${Math.round(best)}; this view's own work ${Math.round(busy / frames)}ms per frame; `, circumstances);
      frames = drawing = 0;
      total += busy;
      busy = 0;
      countedAt = time;
    }
    counter = window.requestAnimationFrame(count);
  }
  startDiagnostics();
  updateActive();
}

/** Turns /_alhub/hub?pi_chat=1 into a full-bleed native World Chat view using the hub's real chat UI. */
function injectHubChatStyle(html, remotePath) {
  let isChat = false;
  try {
    isChat = new URL(remotePath, REMOTE_ORIGIN).searchParams.get("pi_chat") === "1";
  } catch (_) {}
  if (!isChat || html.includes('id="pi-hub-chat-mode"')) return html;
  const style = `<style id="pi-hub-chat-mode">
html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; height: 100% !important; overflow: hidden !important; background: #0b0e14 !important; }
body > :not(#comm-chat) { display: none !important; }
#comm-chat { position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; margin: 0 !important; border: 0 !important; border-radius: 0 !important; display: flex !important; flex-direction: column !important; z-index: 9999 !important; box-sizing: border-box !important; }
#comm-chat.hidden { display: flex !important; }
#comm-chat-expand, #comm-chat .comm-chat-heading button[aria-label="Hide chat"] { display: none !important; }
#comm-chat .comm-chat-body { flex: 1 1 auto !important; min-height: 0 !important; height: auto !important; max-height: none !important; }
</style><script id="pi-hub-chat-init">
(function () {
  function openChat() {
    var panel = document.getElementById("comm-chat");
    if (!panel) return;
    if (panel.classList && panel.classList.contains("hidden")) {
      if (typeof window.toggle_comm_chat === "function") {
        try { window.toggle_comm_chat(); } catch (_) { panel.classList.remove("hidden"); }
      } else {
        panel.classList.remove("hidden");
      }
    }
  }
  document.addEventListener("DOMContentLoaded", openChat);
  window.addEventListener("load", function () { openChat(); setTimeout(openChat, 400); });
})();
</script>`;
  return html.replace(/<\/head>/i, (tag) => style + tag);
}

function injectHubMinimapStyle(html, remotePath) {
  let minimap = false;
  let fullview = false;
  try {
    const params = new URL(remotePath, REMOTE_ORIGIN).searchParams;
    minimap = params.get("pi_minimap") === "1";
    fullview = params.get("pi_fullview") === "1";
  } catch (_) {}
  if (!minimap || html.includes('id="pi-hub-minimap-mode"')) return html;
  if (fullview) html = useViewerFiles(html).replace("</head>", () => `<script>(${installHubNameplates.toString()})();(${installHubGround.toString()})();</script></head>`);
  html = html.replace("</head>", `<script>(${installHubFollow.toString()})();(${installHubZoneMap.toString()})();(${installHubChests.toString()})();</script></head>`);
  if (!fullview) {
    html = html.replace(/(\bscale\s*=\s*['"])(\d+)(['"])/, (_match, prefix, value, quote) =>
      `${prefix}${Math.max(1, Math.floor(Number(value) * 0.8))}${quote}`,
    );
  }
  const activeGateScript = `<script id="pi-hub-active-gate">(${installHubActiveGate.toString()})();</script>`;
  return /<\/head>/i.test(html)
    ? html.replace(/<\/head>/i, PI_HUB_MINIMAP_STYLE + activeGateScript + "</head>")
    : PI_HUB_MINIMAP_STYLE + activeGateScript + html;
}

function isInternalClientRestartRequest(req) {
  return req.method === "POST" && req.url && req.url.split("?", 1)[0] === "/__pi_client_restart" &&
    process.env.PI_AUTH_SECRET && req.headers["x-pi-service-secret"] === process.env.PI_AUTH_SECRET;
}

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function loadPiConfig() {
  try {
    const configPath = path.join(ROOT, "vendor", "caracAL", "config.js");
    delete require.cache[require.resolve(configPath)];
    return require(configPath);
  } catch (_) {
    return {};
  }
}

function getConfiguredSession() {
  const configured = process.env.AL_SESSION || loadPiConfig().session || "";
  const separator = configured.indexOf("-");
  if (separator <= 0 || separator >= configured.length - 1) return null;
  return {
    userId: configured.slice(0, separator),
    userAuth: configured.slice(separator + 1),
  };
}

function isConfiguredCharacter(characterName) {
  const characters = loadPiConfig().characters || {};
  return Object.prototype.hasOwnProperty.call(characters, characterName);
}

function parseRealmKey(realmKey) {
  const match = String(realmKey || "").match(/^SR_(US|EU|ASIA)(.+)$/i);
  if (!match) return null;
  return { region: match[1].toUpperCase(), server: match[2].toUpperCase() };
}

async function getCharacterRealm(characterName, session) {
  const configured = loadPiConfig().characters || {};
  const realmKey = configured[characterName] && configured[characterName].realm;
  if (!realmKey || !session) return null;
  try {
    const raw = await fetch(REMOTE_ORIGIN + "/api/servers_and_characters", {
      method: "POST",
      headers: {
        cookie: `auth=${session.userId}-${session.userAuth}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: "{}",
    });
    const payload = await raw.json();
    const info = (payload.infs || []).find((item) => item && item.type === "servers_and_characters");
    return (info && info.servers || []).find((server) => server.key === realmKey) || null;
  } catch (_) {
    return null;
  }
}

function sendText(res, status, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "content-type": contentType,
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function requestBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request body is too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function upstreamHeaders(req, preferConfiguredSession = false) {
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (["connection", "content-length", "host"].includes(key)) continue;
    headers[key] = value;
  }
  const configuredSession = process.env.AL_SESSION || loadPiConfig().session || "";
  const incomingCookie = pi_auth.strip_local_auth_cookie(String(headers.cookie || ""));
  const hasAuthCookie = /(?:^|;\s*)auth=/.test(incomingCookie);
  if (configuredSession && (preferConfiguredSession || !hasAuthCookie)) {
    const otherCookies = incomingCookie
      .split(";")
      .map((cookie) => cookie.trim())
      .filter((cookie) => cookie && !/^auth=/i.test(cookie));
    headers.cookie = [...otherCookies, "auth=" + configuredSession].join("; ");
  }
  headers.host = "adventure.land";
  headers["accept-encoding"] = "identity";
  return headers;
}

function rewriteSetCookie(cookie) {
  return cookie
    .replace(/;\s*Domain=[^;]+/gi, "")
    .replace(/;\s*Secure/gi, "")
    .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
}

function copyResponseHeaders(upstream, res) {
  const skip = new Set([
    "connection",
    "content-encoding",
    "content-length",
    "set-cookie",
    "transfer-encoding",
  ]);
  for (const [key, value] of upstream.headers) {
    if (!skip.has(key.toLowerCase())) res.setHeader(key, value);
  }
  const cookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  if (cookies.length) res.setHeader("set-cookie", cookies.map(rewriteSetCookie));
}

function addPiAssetCacheBust(body, remotePath, contentType) {
  if (!contentType.includes("javascript")) return body;
  let pathname;
  try {
    pathname = new URL(remotePath, REMOTE_ORIGIN).pathname;
  } catch (_) {
    return body;
  }
  if (pathname !== "/data.js") return body;

  const text = Buffer.from(body).toString("utf8");
  const dataVersion = text.match(
    /\bvar\s+G\s*=\s*\{\s*["']version["']\s*:\s*([0-9]+)/,
  );
  const version = encodeURIComponent(dataVersion ? dataVersion[1] : VERSION);
  const rewritten = text.replace(
    /(["'])(\/images\/[^"'\s)]+\.(?:png|gif|jpe?g|webp)(?:\?[^"'\s)]*)?)\1(?!\s*:)/gi,
    (_match, quote, imagePath) => quote + imagePath + (imagePath.includes("?") ? "&" : "?") + "pi_asset_version=" + version + quote,
  );
  return Buffer.from(rewritten, "utf8");
}

function rewriteProxiedAssetPaths(body, contentType) {
  if (!/(?:javascript|css)/i.test(contentType)) return body;
  const text = Buffer.from(body).toString("utf8");
  const rewritten = text.replace(
    /(^|[^A-Za-z0-9_])\/images\//g,
    "$1/_alhub/images/",
  );
  return Buffer.from(rewritten, "utf8");
}

function patchHubPortraitRenderers(body, remotePath, contentType) {
  if (!/javascript/i.test(contentType)) return body;
  let pathname;
  try {
    pathname = new URL(remotePath, REMOTE_ORIGIN).pathname;
  } catch (_) {
    return body;
  }
  if (pathname !== "/js/html.js" && pathname !== "/js/comm.js") return body;

  let text = Buffer.from(body).toString("utf8");
  const replacement = (character) =>
    `sprite(${character}.skin, { cx: clone(${character}.cx || {}), cosmetic_head_y: ${character}.cosmetic_head_y, rip: ${character}.rip, scale: 3, width: 40, height: 50, overflow: true })`;
  let patchedCount = 0;
  if (pathname === "/js/comm.js") {
    text = text.replace(
      /sprite\(char\.skin,\s*\{\s*cx:\s*char\.cx,\s*rip:\s*char\.rip\s*\}\)/,
      () => {
        patchedCount += 1;
        return replacement("char");
      },
    );
  } else {
    text = text.replace(
      /sprite\(member\.skin,\s*\{\s*cx:\s*(?:member\.cx\s*\|\|\s*(?:\[\]|\{\})|clone\(member\.cx\s*\|\|\s*\{\}\)),\s*(?:cosmetic_head_y:\s*member\.cosmetic_head_y,\s*)?rip:\s*member\.rip,[^}]*\}\s*\)/,
      () => {
        patchedCount += 1;
        return replacement("member");
      },
    );
  }
  if (!patchedCount) {
    console.warn(
      `Adventure Land ${pathname} portrait renderer did not match the expected source; no Hub portrait patch was applied.`,
    );
    return body;
  }
  return Buffer.from(text, "utf8");
}

function setProxyAssetCachePolicy(res, contentType) {
  if (
    /^(?:image|font)\//i.test(contentType) ||
    /(?:javascript|css)/i.test(contentType)
  ) {
    res.setHeader("cache-control", "no-cache, must-revalidate");
  }
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchRemote(remotePath, init) {
  let lastError;
  for (let attempt = 1; attempt <= REMOTE_FETCH_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(REMOTE_ORIGIN + remotePath, init);
      if (response.status < 500 || attempt === REMOTE_FETCH_ATTEMPTS) return response;
      await response.arrayBuffer();
    } catch (error) {
      lastError = error;
      if (attempt === REMOTE_FETCH_ATTEMPTS) throw error;
    }
    await delay(REMOTE_RETRY_DELAY_MS * attempt);
  }
  throw lastError || new Error("Remote Adventure Land request failed");
}

/** Sends the page's game connection through this server, to whichever game server it asks for: a character who hops is followed there. */
function rewriteCharacterSocket(html) {
  const match = html.match(
    /var server_address=(['"])([^'"]*)\1,server_path=(['"])([^'"]*)\3;/,
  );
  if (!match || !match[2] || !match[4]) return html;
  const remoteHost = match[2];
  const remotePath = "/" + match[4].replace(/^\/+|\/+$/g, "") + "/";
  const localPath =
    "/_pi_game_ws/" + encodeURIComponent(remoteHost) + remotePath;
  const socketBridge = `<script>
(function () {
  var piOrigin = location.origin;
  var piPath = ${JSON.stringify(localPath)};
  if (typeof window.io === "function") {
    var originalIo = window.io;
    window.io = function (url, options) {
      var host = /^(?:(?:https?|wss?):)?(?:\\/\\/)?([a-z0-9.-]+\\.adventure\\.land)\\/?$/i.exec(String(url || ""));
      var path = options && options.path;
      if (host) url = piOrigin;
      path = host && path ? "/_pi_game_ws/" + encodeURIComponent(host[1]) + "/" + String(path).replace(/^\\/+/, "") : piPath;
      options = Object.assign({}, options || {}, { path: path });
      return originalIo(url, options);
    };
  }
})();
</script>`;
  const bootstrap = html.replace(
    /(<script[^>]+socket\.io[^>]*><\/script>)/i,
    "$1" + socketBridge,
  );
  const autoLogin = `<script>
(function () {
  var attempts = 0;
  var timer = setInterval(function () {
    if (typeof character !== "undefined" && character) return clearInterval(timer);
    if (++attempts > 30) return clearInterval(timer);
    if (typeof socket === "undefined" || !socket || !socket_welcomed || !game_loaded) return;
    if (typeof log_in !== "function" || !user_id || !user_auth || !url_character) return;
    clearInterval(timer);
    log_in(user_id, url_character, user_auth);
  }, 1000);
})();
</script>`;
  return bootstrap.replace(/<\/body>/i, autoLogin + "</body>");
}

function injectHubCharacterSelection(html, characterName) {
  if (!characterName) return html;
  const selectedName = JSON.stringify(characterName)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  const script = `<script>
(function () {
  var wanted = ${selectedName};
  var attempts = 0;
  var selected = false;
  var selectionRequested = false;
  var previousCharacter = window.character || null;
  var previousObserving = window.observing || null;
  var selectionTimer = null;
  var homeInTimer = null;
  var homeInStartTimer = null;
  var chatHideTimer = null;
  var chatHideAttempts = 0;
  var homeInIntervalMs = 5000;

  function isWantedCharacter(value, previousValue) {
    if (!value || value.name !== wanted) return false;
    return !selectionRequested || value !== previousValue || (previousValue && previousValue.name === wanted);
  }

  function wantedCharacterIsActive() {
    return (
      isWantedCharacter(window.character, previousCharacter) ||
      isWantedCharacter(window.observing, previousObserving)
    );
  }

  function hideChat() {
    var panel = document.getElementById("comm-chat");
    if (!panel) return false;
    if (panel.classList && panel.classList.contains("hidden")) return true;

    try {
      if (typeof window.toggle_comm_chat === "function") {
        window.toggle_comm_chat();
      } else {
        var hideButton = Array.prototype.slice.call(panel.querySelectorAll("button")).find(function (button) {
          var label = (button.getAttribute("aria-label") || "").toLowerCase();
          var text = (button.textContent || "").replace(/\s+/g, " ").trim().toUpperCase();
          return label === "hide chat" || text === "HIDE";
        });
        if (hideButton) hideButton.click();
      }
    } catch (_) {
      return false;
    }
    return !!(panel.classList && panel.classList.contains("hidden"));
  }

  function keepChatHidden() {
    if (hideChat() || chatHideTimer) return;
    chatHideAttempts = 0;
    chatHideTimer = window.setInterval(function () {
      if (hideChat() || ++chatHideAttempts >= 40) {
        window.clearInterval(chatHideTimer);
        chatHideTimer = null;
      }
    }, 250);
  }

  function requestSelection() {
    selectionRequested = true;
    keepChatHidden();
  }

  function clickHomeIn() {
    if (!window.socket || !window.socket.connected) return false;
    var controls = Array.prototype.slice.call(
      document.querySelectorAll("#observeui .gamebutton, .gamebutton"),
    );
    var homeIn = controls.find(function (control) {
      return (control.textContent || "").replace(/\\s+/g, " ").trim().toUpperCase() === "HOME IN";
    });
    if (!homeIn) return false;
    homeIn.click();
    return true;
  }

  function startHomeInRefresh() {
    if (homeInTimer) return;
    homeInStartTimer = window.setTimeout(clickHomeIn, 3000);
    homeInTimer = window.setInterval(clickHomeIn, homeInIntervalMs);
  }

  function markSelected() {
    if (selected) return true;
    selected = true;
    if (selectionTimer) window.clearInterval(selectionTimer);
    selectionTimer = null;
    startHomeInRefresh();
    return true;
  }

  function selectCharacter() {
    if (wantedCharacterIsActive()) {
      keepChatHidden();
      return markSelected();
    }
    if (selectionRequested) return false;

    if (!window.socket_welcomed || !window.socket || !window.socket.connected) return false;

    if (typeof init_socket === "function" && typeof X === "object") {
      requestSelection();
      follow();
      return false;
    }

    if (typeof window.observe_character === "function") {
      try {
        window.__piSpecChar = wanted;
        if (window.observe_character(wanted)) {
          requestSelection();
          if (wantedCharacterIsActive()) return markSelected();
          return false;
        }
      } catch (_) {
      }
    }

    var targets = Array.prototype.slice.call(document.querySelectorAll("[onclick]"));
    var target = targets.find(function (candidate) {
      var onclick = candidate.getAttribute("onclick") || "";
      return onclick.indexOf("observe_character") >= 0 && onclick.indexOf(wanted) >= 0;
    });
    if (!target) return false;
    target.scrollIntoView({ block: "center", inline: "center" });
    target.click();
    requestSelection();
    return wantedCharacterIsActive() && markSelected();
  }

  var following = false;
  var followAgain = false;
  var followedAt = 0;
  var followMisses = 0;
  function onCharacter() {
    return !!(window.socket && window.socket.connected && window.observing && window.observing.name === wanted);
  }
  function follow() {
    if (typeof init_socket !== "function") return;
    if (following) { followAgain = true; return; }
    following = true;
    followedAt = Date.now();
    fetch("/api/servers_and_characters?pi_fresh=1", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
      .then(function (response) { return response.json(); })
      .then(function (payload) {
        var info = (payload.infs || [])[0] || {};
        var him = (info.characters || []).find(function (entry) { return entry.name === wanted; });
        var where = him && (info.servers || []).find(function (entry) { return entry.key === him.server; });
        if (!where || followAgain) return;
        X.servers = info.servers;
        X.characters = info.characters;
        window.__piSpecChar = wanted;
        server_address = where.address;
        server_path = where.path;
        socket_welcomed = true;
        init_socket({ secret: him.secret });
        if (window.is_comm && typeof hide_nav === "function") hide_nav();
        requestSelection();
      })
      .catch(function () {})
      .then(function () {
        following = false;
        if (followAgain) { followAgain = false; follow(); }
      });
  }
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-hub-relogged") return;
    followMisses = 0;
    follow();
  });
  var seenAt = 0;
  var travelNote = null;
  function showTravel(on) {
    if (on && !travelNote && document.body) {
      travelNote = document.createElement("div");
      travelNote.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#0d0f1d;color:#d8ff3e;font:600 20px sans-serif;pointer-events:none";
      travelNote.textContent = wanted + " is changing servers\u2026";
      document.body.appendChild(travelNote);
    }
    if (travelNote) travelNote.style.display = on ? "flex" : "none";
  }
  window.setInterval(function () {
    var there = onCharacter();
    if (there) seenAt = Date.now();
    showTravel(!!seenAt && Date.now() - seenAt > 1200);
    if (there) { followMisses = 0; return; }
    if (!followedAt || Date.now() - followedAt < Math.min(20000, 3000 * Math.pow(2, followMisses))) return;
    followMisses += 1;
    follow();
  }, 500);

  function trySelection() {
    if (selected || selectCharacter() || ++attempts > 120) {
      if (selectionTimer) window.clearInterval(selectionTimer);
      selectionTimer = null;
    }
  }

  selectionTimer = window.setInterval(trySelection, 500);
  if (document.readyState !== "loading") trySelection();
  else document.addEventListener("DOMContentLoaded", trySelection, { once: true });

  if (window.MutationObserver) {
    new MutationObserver(function () {
      if (!selected) trySelection();
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  window.addEventListener("beforeunload", function () {
    if (selectionTimer) window.clearInterval(selectionTimer);
    if (homeInTimer) window.clearInterval(homeInTimer);
    if (homeInStartTimer) window.clearTimeout(homeInStartTimer);
    if (chatHideTimer) window.clearInterval(chatHideTimer);
  });
})();
</script>`;
  return /<\/body>/i.test(html)
    ? html.replace(/<\/body>/i, script + "</body>")
    : html + script;
}

async function getPiStorageSeed() {
  const localSeed = readLocalStorageSeed();
  if (localSeed) return localSeed;
  try {
    const response = await fetch(PI_MONITOR_ORIGIN + "/pi-storage/state", { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload || !payload.entries || typeof payload.entries !== "object") return null;
    return {
      revision: String(payload.revision || ""),
      entries: payload.entries,
    };
  } catch (_) {
    return null;
  }
}

function readLocalStorageSeed() {
  const mainPath = fsSync.existsSync(PI_STORAGE_PATH)
    ? PI_STORAGE_PATH
    : PI_STORAGE_ROTATION_PATH;
  if (!fsSync.existsSync(mainPath)) return null;

  const entries = {};
  try {
    const contents = fsSync.readFileSync(mainPath, "utf8");
    for (const line of contents.split(/\r?\n/)) {
      if (!line) continue;
      try {
        const record = JSON.parse(line);
        const key = Object.keys(record || {})[0];
        if (!key) continue;
        if (record[key] === null) delete entries[key];
        else entries[String(key)] = String(record[key]);
      } catch (_) {
      }
    }
  } catch (_) {
    return null;
  }

  const sortedEntries = {};
  Object.keys(entries).sort().forEach((key) => {
    sortedEntries[key] = entries[key];
  });
  const revision = crypto
    .createHash("sha1")
    .update(JSON.stringify(sortedEntries))
    .digest("hex");
  return { revision, entries: sortedEntries };
}

function injectPiClientScripts(html, storageSeed, includeClientBridge = true) {
  const seedJson = JSON.stringify(storageSeed || null)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  const scripts =
    `<script>window.__piStorageSeed=${seedJson};window.__piStorageRevision=window.__piStorageSeed && window.__piStorageSeed.revision || "";</script>` +
    `<script src="/pi-localstorage-bridge.js?v=6"></script>` +
    (includeClientBridge ? `<script src="/pi-client-bridge.js?v=1"></script>` : "");
  const commonScript = /<script[^>]+src=["'][^"']*\/js\/common_functions\.js[^>]*><\/script>/i;
  if (commonScript.test(html)) return html.replace(commonScript, scripts + "$&");
  return html.replace(/<\/head>/i, scripts + "</head>");
}

/** Hub views in Live and playable clients listen for the dashboard's battle text switch. */
function injectBattleText(html, remotePath) {
  const url = new URL(remotePath, REMOTE_ORIGIN);
  if (url.searchParams.get("pi_fullview") !== "1" && !url.pathname.startsWith("/character/")) return html;
  return html.replace(/<\/head>/i, (tag) => `<script id="pi-battle-text">(${installBattleText.toString()})();</script>` + tag);
}

/** Hub views in Live and playable clients listen for the Live "Cows" player model swap. */
function injectCowModels(html, remotePath) {
  const url = new URL(remotePath, REMOTE_ORIGIN);
  if (url.searchParams.get("pi_fullview") !== "1" && !url.pathname.startsWith("/character/")) return html;
  if (html.includes('id="pi-cow-models"')) return html;
  return html.replace(/<\/head>/i, (tag) => `<script id="pi-cow-models">(${installCowModels.toString()})();</script>` + tag);
}

/** Hub views in Live and playable clients listen for the optional HD-2D / 3D perspective viewer toggle. */
function injectView3D(html, remotePath) {
  const url = new URL(remotePath, REMOTE_ORIGIN);
  if (url.searchParams.get("pi_fullview") !== "1" && !url.pathname.startsWith("/character/")) return html;
  if (html.includes('id="pi-view-3d"')) return html;
  return html.replace(/<\/head>/i, (tag) => `<script id="pi-view-3d">(${installHubView3D.toString()})();</script>` + tag);
}

/**
 * The game page never reconnects by itself: a Hub view that lost its connection loads itself again. Each view counts its own tries, and only a minute of
 * unbroken connection clears them. Nothing is loaded while the page is not on screen; after that, or after the computer slept, the connection gets ten
 * seconds to come back. A view in the background waits half a minute, so that a short break does not make it load again and again.
 */
function recoverHubView() {
  const key = "pi-hub-reloads:" + location.pathname + location.search;
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(key)) || {}; } catch (_) {}
  let waits = Number(saved.waits) || 0, lostAt = 0, wellSince = 0, graceUntil = 0, last = Date.now(), broke = false, rested = false;
  const health = window.__piHubHealth = { reloads: waits, reason: String(saved.reason || ""), reconnects: 0, parkedMs: 0 };
  setInterval(() => {
    const now = Date.now(), gap = now - last, resting = Boolean(window.document?.hidden), parked = resting || Boolean(window.__piViewPaused);
    last = now;
    if (parked) health.parkedMs += gap;
    if (resting) { rested = true; lostAt = 0; return; }
    if (rested || gap > 5000) { graceUntil = now + 10000; lostAt = 0; }
    rested = false;
    if (window.socket?.connected) {
      if (broke) health.reconnects++;
      broke = false;
      lostAt = 0;
      wellSince ||= now;
      if (waits && now - wellSince >= 60000) {
        waits = 0;
        try { sessionStorage.removeItem(key); } catch (_) {}
      }
      return;
    }
    if (wellSince) broke = true;
    wellSince = 0;
    if (now < graceUntil) return;
    lostAt ||= now;
    const patience = Math.max(parked ? 30000 : 0, Math.min(60000, (window.first_welcome || waits ? 3000 : 30000) * 2 ** Math.min(waits, 5)));
    if (now - lostAt < patience) return;
    try { sessionStorage.setItem(key, JSON.stringify({ waits: waits + 1, reason: broke ? "connection lost" : "never connected" })); } catch (_) {}
    location.reload();
  }, 1000);
}

/**
 * The game's night lighting (mode.ltbl) reads as a haze over the map. Turn it off
 * right after game.js defines it, for Hub views and playable clients alike.
 */
function disableNightLighting(html) {
  return html.replace(/<script[^>]+src=["'][^"']*\/js\/game\.js(?:\?[^"']*)?["'][^>]*><\/script>/i,
    (tag) => tag + `<script id="pi-no-haze">if (window.mode) window.mode.ltbl = 0;</script>`);
}

function injectPiLayoutStyle(html) {
  if (html.includes('id="pi-layout-fix"')) return html;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, PI_LAYOUT_STYLE + "</head>");
  return PI_LAYOUT_STYLE + html;
}

function transformHubAsset(body, remotePath, contentType, status) {
  body = addPiAssetCacheBust(body, remotePath, contentType);
  body = rewriteProxiedAssetPaths(body, contentType);
  body = patchHubPortraitRenderers(body, remotePath, contentType);
  return status === 200 ? buildViewerFile(body, remotePath) : body;
}

function staticAssetType(type) {
  return /^(?:image\/|font\/|audio\/|(?:application|text)\/(?:javascript|x-javascript|css|font-woff)(?:;|$))/i.test(type);
}

function assetTag(body) {
  return 'W/"' + crypto.createHash("sha256").update(body).digest("base64url") + '"';
}

function assetUnchanged(req, res, tag) {
  if (!tag || !["GET", "HEAD"].includes(req.method)) return false;
  res.setHeader("etag", tag);
  res.setHeader("vary", "Accept-Encoding");
  const matches = String(req.headers["if-none-match"] || "").split(",").some(value =>
    value.trim() === "*" || value.trim().replace(/^W\//, "") === tag.slice(2));
  if (matches) {
    res.statusCode = 304;
    res.end();
  }
  return matches;
}

let hubPage = { at: 0, answer: null };

/** The game's page for the Hub is asked for once in ten seconds, however many views are opened. */
async function readHubPage() {
  if (!hubPage.answer || Date.now() - hubPage.at > 10000) {
    const asked = hubPage = { at: Date.now(), answer: fetchRemote("/hub", { method: "GET", headers: upstreamHeaders({ headers: {} }, true), redirect: "manual" })
      .then(async (response) => ({ status: response.status, headers: response.headers, body: await response.arrayBuffer() })) };
    asked.answer.then((page) => { if (page.status !== 200 && hubPage === asked) hubPage = { at: 0, answer: null }; }, () => { if (hubPage === asked) hubPage = { at: 0, answer: null }; });
  }
  const { status, headers, body } = await hubPage.answer;
  return { status, headers, arrayBuffer: async () => body.slice(0) };
}

async function readHubAsset(remotePath) {
  const url = new URL(remotePath, REMOTE_ORIGIN);
  const page = url.pathname === "/hub";
  for (const name of new Set(url.searchParams.keys())) if (!page && name !== "v" && !name.startsWith("pi_")) url.searchParams.delete(name);
  const key = url.pathname + url.search;
  url.searchParams.delete("pi_viewer");
  const source = page ? "/hub" : url.pathname + url.search;
  const load = async () => {
    const response = page ? await readHubPage() : await fetchRemote(source, { method: "GET", headers: {}, redirect: "manual" });
    const type = response.headers.get("content-type") || "application/octet-stream";
    const headers = new Headers({ "content-type": type });
    const policy = response.headers.get("cache-control") || "";
    const age = Number(response.headers.get("age")) || 0;
    const maxAge = policy.match(/(?:^|,)\s*max-age\s*=\s*"?(\d+)/i);
    const ttl = maxAge ? Math.max(0, Number(maxAge[1]) - age) * 1000 : 300000;
    const cacheable = !page && response.status === 200 && staticAssetType(type) &&
      !response.headers.has("set-cookie") && !/private|no-store|no-cache/i.test(policy);
    const body = transformHubAsset(Buffer.from(await response.arrayBuffer()), remotePath, type, response.status);
    return { status: response.status, headers, body, cacheable, ttl, tag: cacheable ? assetTag(body) : null };
  };
  return page ? load() : readPublicHub(JSON.stringify([VERSION, HUB_PARTY_PORTRAIT_CACHE_KEY, VIEWER_KEY, key]), 300000, load);
}

async function proxyRemote(
  req,
  res,
  remotePath,
  rewriteHubHtml = false,
  preferConfiguredSession = false,
  rewriteCharacterSocketTarget = false,
  injectStorageBridge = false,
) {
  const body = ["GET", "HEAD"].includes(req.method)
    ? undefined
    : await requestBody(req);
  let upstream;
  let responseBody;
  if (isPublicHubMinimapRequest(req) && ["GET", "HEAD"].includes(req.method)) {
    upstream = await readHubAsset(remotePath);
    responseBody = upstream.body;
  } else {
    upstream = await fetchRemote(remotePath, {
      method: req.method,
      headers: upstreamHeaders(req, preferConfiguredSession),
      body,
      redirect: "manual",
    });
    responseBody = transformHubAsset(Buffer.from(await upstream.arrayBuffer()), remotePath, upstream.headers.get("content-type") || "", upstream.status);
  }
  const contentType = upstream.headers.get("content-type") || "";
  if (rewriteHubHtml && contentType.includes("text/html")) {
    let html = responseBody.toString("utf8");
    html = html.replace(
      /(\b(?:src|href|action)=['"])\/(?!_alhub\/)([^'"]*)/gi,
      "$1/_alhub/$2",
    );
    html = html.replace(
      /https:\/\/adventure\.land\/api\//g,
      "/api/",
    );
    html = html.replace(
      /(src=["']\/_alhub\/js\/(?:html|comm)\.js(?:\?[^"']*)?)(["'])/gi,
      (match, asset, quote) => {
        if (/[?&]pi_party_portraits=/.test(asset)) return match;
        return (
          asset +
          (asset.includes("?") ? "&" : "?") +
          "pi_party_portraits=" +
          HUB_PARTY_PORTRAIT_CACHE_KEY +
          quote
        );
      },
    );
    html = html.replace(
      /var base_url\s*=\s*["']https:\/\/adventure\.land["']/g,
      "var base_url=location.origin",
    );
    const isMinimapHub = new URL(remotePath, REMOTE_ORIGIN).searchParams.get("pi_minimap") === "1";
    const isChatHub = new URL(remotePath, REMOTE_ORIGIN).searchParams.get("pi_chat") === "1";
    if (rewriteCharacterSocketTarget) {
      html = rewriteCharacterSocket(html);
      if (!isMinimapHub && !isChatHub) html = injectPiClientScripts(html, await getPiStorageSeed(), false);
    } else if (injectStorageBridge) {
      html = injectPiClientScripts(html, (isMinimapHub || isChatHub) ? null : await getPiStorageSeed());
    }
    const hubCharacter = new URL(remotePath, REMOTE_ORIGIN).searchParams.get("pi_character");
    if (isMinimapHub) {
      html = sanitizePublicHubHtml(html, hubCharacter);
      html = html.replace(/<\/head>/i, (tag) => `<script id="pi-hub-recover">(${recoverHubView.toString()})();</script>` + tag);
    }
    if (hubCharacter) html = injectHubCharacterSelection(html, hubCharacter);
    html = injectHubChatStyle(html, remotePath);
    html = injectHubMinimapStyle(html, remotePath);
    if (!isChatHub) {
      html = disableNightLighting(html);
      html = injectBattleText(html, remotePath);
      html = injectCowModels(html, remotePath);
      html = injectView3D(html, remotePath);
      html = injectPiLayoutStyle(html);
    }
    responseBody = Buffer.from(html, "utf8");
  }
  copyResponseHeaders(upstream, res);
  setProxyAssetCachePolicy(res, contentType);
  if (upstream.cacheable === false) res.setHeader("cache-control", "no-store");
  const policy = upstream.headers.get("cache-control") || "";
  const proxyTag = upstream.tag !== undefined ? upstream.tag : (upstream.status === 200 && staticAssetType(contentType) &&
    !upstream.headers.has("set-cookie") && !/private|no-store/i.test(policy) ? assetTag(responseBody) : null);
  if (assetUnchanged(req, res, proxyTag)) return;
  res.statusCode = upstream.status;
  res.setHeader("content-length", responseBody.length);
  res.end(req.method === "HEAD" ? undefined : responseBody);
}

const joinSpectator = require("./spectator-relay")(WebSocket, redactKnownSecrets, Date.now, { mapsOnWake: process.env.PI_SLEEPING_VIEWS === "maps-on-wake" });

const SPECTATOR_PARAMETERS = new Set(["EIO", "transport", "t", "secret", "desktop", "map_protocol", "no_graphics", "entity_delta", "pi_spec_char"]);

function handleGameWebSocketUpgrade(req, socket, head) {
  const parsed = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const isSpectator = parsed.pathname.startsWith("/_pi_spectator_ws/");
  if ((!isSpectator || !pi_auth.public_view()) && !pi_auth.authorize_websocket(req, socket)) return;
  const prefix = isSpectator ? "/_pi_spectator_ws/" : "/_pi_game_ws/";
  if (!parsed.pathname.startsWith(prefix)) {
    socket.destroy();
    return;
  }

  const encodedTarget = parsed.pathname.slice(prefix.length);
  const separator = encodedTarget.indexOf("/");
  if (separator <= 0) {
    socket.destroy();
    return;
  }
  const remoteHost = decodeURIComponent(encodedTarget.slice(0, separator));
  const remotePath = encodedTarget.slice(separator) || "/socket.io/";
  if (!/^[a-z0-9.-]+\.adventure\.land$/i.test(remoteHost)) {
    socket.destroy();
    return;
  }

  const upstreamUrl = new URL(`wss://${remoteHost}${remotePath}`);
  upstreamUrl.search = parsed.search;
  if (isSpectator) {
    if (!/^\/(?:ws\d+(?:-msgpack)?|socket\.io)\/?$/.test(remotePath)) return socket.destroy();
    for (const name of new Set(upstreamUrl.searchParams.keys())) {
      const value = upstreamUrl.searchParams.get(name);
      if (!SPECTATOR_PARAMETERS.has(name) || !/^(?:t|secret|pi_spec_char)$/.test(name) && !/^(?:\d?|true|false|null|undefined|websocket|polling)$/.test(value)) upstreamUrl.searchParams.delete(name);
      else upstreamUrl.searchParams.set(name, value);
    }
    const specChar = upstreamUrl.searchParams.get("pi_spec_char") || "";
    upstreamUrl.searchParams.delete("pi_spec_char");
    const secretParam = upstreamUrl.searchParams.get("secret");
    if (secretParam === PI_REDACTED || (specChar && secretParam)) {
      const realSec = specChar ? PI_SPECTATOR_SECRETS.byName.get(specChar) : null;
      if (realSec) {
        upstreamUrl.searchParams.set("secret", realSec);
      } else {
        upstreamUrl.searchParams.delete("secret");
      }
      console.log(`Spectator WS target=${remoteHost}${remotePath} char=${specChar || "none"} hasSecret=${Boolean(realSec)}`);
    } else if (secretParam) {
      upstreamUrl.searchParams.delete("secret");
    }
  }
  const websocketServer = new WebSocketServer({ noServer: true, maxPayload: isSpectator ? 65536 : 4194304, perMessageDeflate: { threshold: 200, zlibDeflateOptions: { level: 4 } } });
  websocketServer.handleUpgrade(req, socket, head, (client) => {
    client.on("error", () => {});
    if (isSpectator) {
      return joinSpectator(upstreamUrl, client);
    }
    const upstream = new WebSocket(upstreamUrl, {
      headers: { origin: "https://adventure.land" },
    });
    const pending = [];
    let clientMessages = 0;
    let upstreamMessages = 0;
    let closed = false;

    const closeBoth = () => {
      if (closed) return;
      closed = true;
      if (client.readyState === WebSocket.OPEN || client.readyState === WebSocket.CONNECTING) {
        client.close();
      }
      if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
        upstream.close();
      }
      console.log(`Game relay closed ${remoteHost}${remotePath} client_messages=${clientMessages} upstream_messages=${upstreamMessages}`);
    };

    client.on("message", (data, isBinary) => {
      clientMessages += 1;
      if (upstream.readyState === WebSocket.OPEN) {
        upstream.send(data, { binary: isBinary });
      } else if (pending.length < 32) {
        pending.push({ data, isBinary });
      }
    });
    upstream.on("open", () => {
      console.log(`Game relay upstream open ${remoteHost}${remotePath}`);
      setTimeout(() => {
        if (!closed) console.log(`Game relay summary client_messages=${clientMessages} upstream_messages=${upstreamMessages}`);
      }, 5000);
      while (pending.length && upstream.readyState === WebSocket.OPEN) {
        const message = pending.shift();
        upstream.send(message.data, { binary: message.isBinary });
      }
    });
    upstream.on("message", (data, isBinary) => {
      upstreamMessages += 1;
      const packet = Buffer.isBuffer(data) ? data.toString("utf8") : String(data);
      if (packet.startsWith("41")) console.log("Game relay upstream disconnect packet");
      else if (packet.startsWith("44")) console.log("Game relay upstream error packet");
      else if (packet.startsWith('42["start"')) console.log("Game relay start packet");
      if (client.readyState === WebSocket.OPEN) {
        client.send(data, { binary: isBinary });
      }
    });
    client.on("close", closeBoth);
    upstream.on("close", closeBoth);
    client.on("error", closeBoth);
    upstream.on("error", closeBoth);
  });
}

function safeClientPath(requestPath) {
  const decoded = decodeURIComponent(requestPath.split("?")[0]);
  const candidate = path.resolve(CLIENT_ROOT, "." + decoded);
  if (candidate !== CLIENT_ROOT && !candidate.startsWith(CLIENT_ROOT + path.sep)) {
    return null;
  }
  return candidate;
}

function hasVersionedClientAssetUrl(req, filePath) {
  if (path.basename(filePath).toLowerCase() === "index.html") return false;
  const requestUrl = new URL(req.url, "http://127.0.0.1");
  if (requestUrl.searchParams.has("v")) return true;

  const relativePath = path.relative(CLIENT_ROOT, filePath).split(path.sep);
  return relativePath.some((segment) =>
    /^\d+(?:\.\d+)+(?:[-+][a-z\d.-]+)?$/i.test(segment) || /-\d+(?:\.\d+)+/i.test(segment),
  );
}

async function serveClientFile(req, res, requestPath) {
  const requested = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = safeClientPath(requested);
  if (!filePath) return sendText(res, 400, "Invalid path");
  try {
    let body = await fs.readFile(filePath);
    if (path.basename(filePath).toLowerCase() === "index.html") {
      let html = body.toString("utf8");
      html = html.replace(
        /var base_url\s*=\s*["']https:\/\/adventure\.land["']/g,
        "var base_url=location.origin",
      );
      html = rewriteCharacterSocket(html);
      html = injectPiClientScripts(html, await getPiStorageSeed());
      body = Buffer.from(injectPiLayoutStyle(html), "utf8");
    }
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.setHeader("cache-control", "no-cache");
    if (staticAssetType(type) && assetUnchanged(req, res, assetTag(body))) return;
    res.writeHead(200, {
      "content-type": type,
      "content-length": body.length,
      "cache-control": "no-cache",
      ...(hasVersionedClientAssetUrl(req, filePath)
        ? { "cdn-cache-control": "public, max-age=31536000, immutable" }
        : {}),
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error.code === "ENOENT") return sendText(res, 404, "Not found");
    throw error;
  }
}

async function serveCharacterClient(req, res, characterName) {
  if (!isConfiguredCharacter(characterName)) return sendText(res, 404, "Unknown character");
  const session = getConfiguredSession();
  if (!session) return sendText(res, 503, "The game session is not configured");
  const realm = await getCharacterRealm(characterName, session);

  const filePath = safeClientPath("/index.html");
  try {
    let html = await fs.readFile(filePath, "utf8");
    html = html.replace(/var inside="[^"]*";/, 'var inside="selection";');
    html = html.replace(
      /var user_id="[^"]*",user_auth="[^"]*";/,
      `var user_id=${JSON.stringify(session.userId)},user_auth=${JSON.stringify(session.userAuth)};`,
    );
    if (realm && realm.address && realm.path) {
      html = html.replace(
        /var server_address="[^"]*",server_path="[^"]*";/,
        `var server_address=${JSON.stringify(realm.address)},server_path=${JSON.stringify(realm.path)};`,
      );
    }
    html = html.replace(
      /character_to_load\s*=\s*(['"])[^'"]*\1/,
      `character_to_load=${JSON.stringify(characterName)}`,
    );
    html = injectPiClientScripts(html, await getPiStorageSeed());
    html = injectCowModels(html, `/character/${encodeURIComponent(characterName)}`);
    html = injectView3D(html, `/character/${encodeURIComponent(characterName)}`);
    html = injectPiLayoutStyle(html);
    const body = Buffer.from(html, "utf8");
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "content-length": body.length,
      "cache-control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error.code === "ENOENT") return sendText(res, 404, "Not found");
    throw error;
  }
}

async function serveBridge(req, res, fileName = "pi-client-bridge.js") {
  const filePath = path.join(ROOT, "scripts", fileName);
  try {
    const site = fileName === "pi-client-bridge.js" ? site_config.script({ CARACAL_TEAM: site_config.named_team(site_config.latest_env()), CARACAL_SITE: site_config.site() }) : "";
    const body = Buffer.concat([Buffer.from(site), await fs.readFile(filePath)]);
    res.writeHead(200, {
      "content-type": "text/javascript; charset=utf-8",
      "content-length": body.length,
      "cache-control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error.code === "ENOENT") return sendText(res, 404, "Not found");
    throw error;
  }
}

/**
 * Older read-only Hub frames keep polling until the parent reloads. Their
 * writes are already ignored. Never use the referrer to grant access.
 */
function legacyViewerPoll(req, parsed) {
  if (req.method !== "GET" || parsed.pathname !== "/pi-storage/state" || !parsed.searchParams.get("revision")) return false;
  try {
    const from = new URL(req.headers.referer);
    return from.pathname === "/_alhub/hub" && from.searchParams.get("pi_minimap") === "1";
  } catch { return false; }
}

async function proxyPiStorage(req, res, remotePath) {
  const body = ["GET", "HEAD"].includes(req.method) ? undefined : await requestBody(req);
  const upstream = await fetch(PI_MONITOR_ORIGIN + remotePath, {
    method: req.method,
    headers: {
      "content-type": req.headers["content-type"] || "application/json; charset=utf-8",
      cookie: req.headers.cookie || "",
    },
    body,
  });
  const responseBody = Buffer.from(await upstream.arrayBuffer());
  res.writeHead(upstream.status, {
    "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
    "content-length": responseBody.length,
    "cache-control": "no-store",
  });
  res.end(req.method === "HEAD" ? undefined : responseBody);
}

let perfWindow = 0;
let perfCount = 0;
function logHubPerformance(req, res) {
  if (Date.now() - perfWindow > 60000) { perfWindow = Date.now(); perfCount = 0; }
  if (req.method !== "POST" || ++perfCount > 20) { req.resume(); return sendText(res, 204, ""); }
  let text = "";
  req.setEncoding("utf8");
  req.on("data", (chunk) => { if (text.length < 1500) text += chunk; });
  req.on("end", () => {
    console.log("Hub performance: " + text.slice(0, 1500).replace(/[^\x20-\x7e]+/g, " "));
    sendText(res, 204, "");
  });
}

async function handler(req, res) {
  const parsed = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (parsed.pathname === "/fonts/inpin-hongmengti.ttf") {
    const font = await fs.readFile(path.join(ROOT, "vendor/caracAL/fonts/inpin-hongmengti.ttf")).catch(() => null);
    if (!font) return sendText(res, 404, "Not found");
    res.setHeader("cache-control", "public, max-age=2592000");
    return sendText(res, 200, font, "font/ttf");
  }
  if (WORLD_FILES.has(parsed.pathname)) {
    const lib = await fs.readFile(path.join(ROOT, "vendor/caracAL", parsed.pathname)).catch(() => null);
    if (!lib) return sendText(res, 404, "Not found");
    res.setHeader("cache-control", "public, max-age=2592000");
    return sendText(res, 200, lib, "application/javascript; charset=utf-8");
  }
  if (parsed.pathname === "/__pi_client_restart") {
    if (!isInternalClientRestartRequest(req)) return sendText(res, 403, "Forbidden");
    sendText(res, 202, JSON.stringify({ ok: true, restarting: true }), "application/json; charset=utf-8");
    setTimeout(() => process.exit(0), 250);
    return;
  }
  if (parsed.pathname === "/pi-perf") return logHubPerformance(req, res);
  if (parsed.pathname === "/__pi_client_health") {
    return sendText(res, 200, JSON.stringify({ ok: true, version: VERSION }), "application/json; charset=utf-8");
  }
  if (parsed.pathname === "/pi-client-bridge.js") {
    return serveBridge(req, res);
  }
  if (parsed.pathname === "/pi-localstorage-bridge.js") {
    return serveBridge(req, res, "pi-localstorage-bridge.js");
  }
  if (parsed.pathname === "/pi-storage/state" || parsed.pathname === "/pi-storage/sync" || parsed.pathname === "/pi-monitor/activity") {
    if (legacyViewerPoll(req, parsed)) {
      res.setHeader("cache-control", "no-store");
      return sendText(res, 200, '{"ok":true,"changed":false}', "application/json");
    }
    return proxyPiStorage(req, res, parsed.pathname + parsed.search);
  }
  if (parsed.pathname === "/hub") {
    res.writeHead(302, { location: "/_alhub/hub" });
    return res.end();
  }
  if (parsed.pathname === "/runner" || parsed.pathname === "/executor") {
    return proxyRemote(req, res, parsed.pathname + parsed.search, true, true, false, true);
  }
  if (parsed.pathname === "/code.js") {
    return proxyRemote(req, res, parsed.pathname + parsed.search, false, true);
  }
  if (parsed.pathname.startsWith("/_pi_character/")) {
    const encodedName = parsed.pathname.slice("/_pi_character/".length);
    let characterName;
    try {
      characterName = decodeURIComponent(encodedName);
    } catch (_) {
      return sendText(res, 400, "Invalid character name");
    }
    return serveCharacterClient(req, res, characterName);
  }
  if (parsed.pathname.startsWith("/_alhub/")) {
    const remotePath = parsed.pathname.slice("/_alhub".length) + parsed.search;
    return proxyRemote(
      req,
      res,
      remotePath,
      true,
      true,
      true,
    );
  }
  if (parsed.pathname.startsWith("/character/")) {
    return proxyRemote(req, res, parsed.pathname + parsed.search, true, true, true);
  }
  if (parsed.pathname.startsWith("/api/")) {
    const preferAuth = /^\/api\/(?:pull_chat|pull_chats|send_message|servers_and_characters)$/.test(parsed.pathname);
    return proxyRemote(req, res, parsed.pathname + parsed.search, false, preferAuth);
  }
  if (parsed.pathname.startsWith("/json_api/")) {
    return proxyRemote(req, res, parsed.pathname + parsed.search);
  }
  if (parsed.pathname === "/steam-signup" || parsed.pathname.startsWith("/docs")) {
    return proxyRemote(req, res, parsed.pathname + parsed.search, parsed.pathname === "/docs");
  }
  return serveClientFile(req, res, parsed.pathname);
}

fs.access(path.join(CLIENT_ROOT, "index.html"))
  .then(() => true, () => false)
  .then((found) => {
    if (!found) throw new Error(`Missing client export: ${path.join(CLIENT_ROOT, "index.html")}`);
    const server = http.createServer((req, res) => {
      if (isInternalClientRestartRequest(req)) return handler(req, res);
      if (isPublicHubMinimapRequest(req) && (pi_auth.public_view() || pi_auth.authenticated(req))) {
        const pubUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
        if (req.method === "POST" && pubUrl.pathname === "/api/servers_and_characters") {
          return serveSanitizedServersAndCharacters(req, res).catch((error) => {
            console.error(error);
            if (!res.headersSent) sendText(res, 502, "Spectator API error");
          });
        }
        if (req.method === "POST" && (pubUrl.pathname === "/api/pull_chat" || pubUrl.pathname === "/api/pull_chats")) {
          return sendText(res, 200, '{"success":true,"infs":[],"characters":[],"chats":[],"messages":[]}', "application/json; charset=utf-8");
        }
        if (req.method === "PUT" && pubUrl.pathname === "/pi-storage/sync") {
          return sendText(res, 200, '{"ok":true}', "application/json; charset=utf-8");
        }
        return handler(req, res).catch((error) => {
          console.error(error);
          if (!res.headersSent) sendText(res, 502, "Game client proxy error");
          else res.destroy();
        });
      }
      pi_auth.handle_node_auth(req, res)
        .then((handled) => {
          if (handled) return;
          return handler(req, res);
        })
        .catch((error) => {
          console.error(error);
          if (!res.headersSent) sendText(res, 502, "Game client proxy error");
          else res.destroy();
        });
    });
    server.on("upgrade", (req, socket, head) => {
      socket.on("error", () => {});
      try { handleGameWebSocketUpgrade(req, socket, head); } catch { socket.destroy(); }
    });
    server.listen(PORT, process.env.CARACAL_BIND_HOST || "::", () => {
      console.log(`Game client server listening on http://localhost:${PORT}/ (version ${VERSION})`);
    });
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
