"use strict";

const REPLAY_LIMIT = 2 * 1024 * 1024;
const HOME_IDLE_MS = 25000;
const HOME_MIN_MS = 800;
const HOME_LOST_MS = 250;
const HOME_LOST_TRIES = 12;
const HOME_DISTANCE = 280;
const HOME_ANSWER_MS = 15000;

function mapName(packet) {
  return typeof packet === "string" && packet.startsWith('42["new_map"') ? /"name":"([^"]+)"/.exec(packet)?.[1] || "" : "";
}

/** Both the public lobby and server-resolved character views are read-only. */
module.exports = function spectatorRelay(WebSocket, redact, now = Date.now) {
  const feeds = new Map();
  return function join(url, client) {
    const target = new URL(url);
    target.searchParams.delete("t");
    target.searchParams.sort();
    const key = target.href;
    if (feeds.has(key)) return feeds.get(key)(client);

    const upstream = new WebSocket(url, { headers: { origin: "https://adventure.land" } });
    const viewers = new Set();
    const ready = new Set();
    const waiting = new Set();
    const asleep = new Map();
    const handshake = new Map();
    const legacy = target.searchParams.get("EIO") === "3";
    let connecting = false;
    let loaded = false;
    let homeTimer;
    const follows = target.searchParams.has("secret");
    let watched = "";
    let home = null;
    let last = null;
    let homeAt = 0;
    let homeWanted = false;
    let lostTries = 0;
    let unansweredAt = 0;
    let snapshot = [];
    let snapshotBytes = 0;
    let floor = [];
    let arriving = [];
    let heartbeat;
    let timeout;
    let ended = false;

    function goHome() {
      if (ended || upstream.readyState !== WebSocket.OPEN) return;
      homeAt = now();
      homeWanted = false;
      unansweredAt = unansweredAt || homeAt;
      upstream.send('42["o:home"]');
    }

    /** Position updates only come when the course changes, so walk it forward in between. */
    function characterPosition() {
      if (!last) return null;
      const length = last.moving ? Math.hypot(last.going_x - last.x, last.going_y - last.y) : 0;
      if (!(length > 0)) return last;
      const share = Math.min(1, ((now() - last.at) / 1000) * (last.speed || 0) / length);
      return { x: last.x + (last.going_x - last.x) * share, y: last.y + (last.going_y - last.y) * share };
    }

    function followCharacter() {
      if (unansweredAt && now() - unansweredAt > HOME_ANSWER_MS) return stop();
      const waited = now() - homeAt;
      if (waited < (homeWanted ? HOME_LOST_MS : HOME_MIN_MS)) return;
      const at = characterPosition();
      const away = at && home ? Math.hypot(at.x - home.x, at.y - home.y) : 0;
      if (homeWanted || away > HOME_DISTANCE || waited >= HOME_IDLE_MS) goHome();
    }

    function trackCharacter(packet) {
      if (!packet.startsWith("42[")) return;
      const welcome = packet.startsWith('42["welcome"');
      const map = packet.startsWith('42["new_map"');
      const entities = packet.startsWith('42["entities"');
      const gone = packet.startsWith('42["disappear"');
      if (!(welcome || map || ((entities || gone) && watched && packet.includes(JSON.stringify(watched))))) return;
      let data;
      try { data = JSON.parse(packet.slice(2))[1]; } catch { return; }
      if (!data) return;
      if (welcome) {
        watched = data.character?.name || "";
        home = { x: data.x, y: data.y };
        return;
      }
      if (gone) {
        if (data.id === watched && !data.invis) {
          last = null;
          homeWanted = true;
          lostTries = 0;
          if (now() - homeAt >= HOME_LOST_MS) goHome();
        }
        return;
      }
      if (map) {
        unansweredAt = 0;
        home = { x: data.x, y: data.y };
        last = null;
      }
      const list = (map ? data.entities?.players : data.players) || [];
      const player = list.find((entry) => entry && entry.id === watched);
      if (!player) {
        if (map && lostTries++ < HOME_LOST_TRIES) homeWanted = true;
        return;
      }
      lostTries = 0;
      last = { ...last, ...characterPosition(), ...player, at: now() };
      for (const field of player["~"] || []) delete last[field];
      if (map) home = { x: last.x, y: last.y };
    }

    /** The game sends the drawing of a cave floor once, in pieces; a viewer who comes later gets the last complete one from here. */
    function keepFloor(packet) {
      let piece;
      try { piece = JSON.parse(packet.slice(2))[1]; } catch { return; }
      if (piece?.index === 0) arriving = [];
      arriving.push(packet);
      if (arriving.length === piece?.count) floor = arriving;
    }

    function stop() {
      if (ended) return;
      ended = true;
      feeds.delete(key);
      clearInterval(homeTimer);
      clearInterval(heartbeat);
      clearTimeout(timeout);
      upstream.terminate();
      for (const viewer of viewers) viewer.close();
      viewers.clear();
    }

    function attach(viewer) {
      viewers.add(viewer);
      function leave() {
        viewers.delete(viewer);
        ready.delete(viewer);
        waiting.delete(viewer);
        asleep.delete(viewer);
        if (!viewers.size) stop();
      }
      viewer.on("close", leave);
      viewer.on("error", leave);
      viewer.on("message", (data, binary) => {
        if (binary || ended || !viewers.has(viewer)) return;
        const packet = data.toString();
        if (packet === "2") return viewer.send("3");
        if (packet === '42["pi:sleep"]') {
          if (ready.delete(viewer)) asleep.set(viewer, mapName(snapshot[0]));
          return;
        }
        if (packet === '42["pi:wake"]') {
          if (!asleep.delete(viewer)) return;
          ready.add(viewer);
          for (const frame of snapshot) viewer.send(frame);
          if (snapshotBytes > REPLAY_LIMIT && follows) goHome();
          return;
        }
        if (upstream.readyState !== WebSocket.OPEN) return;
        if (packet === "40" && !connecting && !handshake.has("40")) {
          connecting = true;
          upstream.send("40");
        } else if (packet.startsWith('42["loaded"') && !ready.has(viewer) && !waiting.has(viewer) && !asleep.has(viewer) && handshake.has("welcome")) {
          if (snapshotBytes > REPLAY_LIMIT) {
            waiting.add(viewer);
            if (waiting.size === 1) {
              if (follows) goHome();
              else upstream.send('42["send_updates",{}]');
            }
            return;
          }
          ready.add(viewer);
          if (!loaded) {
            loaded = true;
            upstream.send('42["loaded",{"success":1}]');
            if (follows) {
              homeAt = now();
              homeTimer = setInterval(followCharacter, 200);
            }
          } else {
            if (mapName(snapshot[0]).startsWith("zone_")) for (const piece of floor) viewer.send(piece);
            for (const frame of snapshot) viewer.send(frame);
          }
        }
      });
      for (const packet of handshake.values()) viewer.send(packet);
    }

    feeds.set(key, attach);
    attach(client);
    upstream.on("error", stop);
    upstream.on("close", stop);
    upstream.on("message", (data, binary) => {
      if (ended) return;
      const packet = binary ? data : redact(data.toString());
      if (!binary) {
        if (packet.startsWith("0")) {
          let config;
          try { config = JSON.parse(packet.slice(1)); } catch { return stop(); }
          handshake.set("0", packet);
          const interval = config.pingInterval || 25000;
          timeout = setTimeout(stop, interval + (config.pingTimeout || 20000));
          upstream.on("message", () => { if (!ended) timeout.refresh(); });
          if (legacy) heartbeat = setInterval(() => upstream.send("2"), interval);
        } else if (packet === "2") upstream.send("3");
        else if (packet === "3") return;
        else if (packet.startsWith("40")) handshake.set("40", packet);
        else if (packet.startsWith('42["welcome"')) handshake.set("welcome", packet);
      }
      if (!binary && follows) trackCharacter(packet);
      if (!binary && packet.startsWith('42["map_chunk"')) keepFloor(packet);
      const protocol = !binary && (packet === "2" || packet.startsWith('42["map_chunk"') || packet.startsWith("0") ||
        packet.startsWith("40") || packet.startsWith('42["welcome"'));
      if (!binary && (packet.startsWith('42["new_map"') || packet.startsWith('42["entities"') ||
          packet.startsWith('42["disappear"') || packet.startsWith('42["death"'))) {
        const map = packet.startsWith('42["new_map"');
        let full = false;
        if (packet.startsWith('42["entities"') && packet.includes('"type":"all"')) {
          try { full = JSON.parse(packet.slice(2))[1]?.type === "all"; } catch { return; }
        }
        if (map || full) {
          const base = !map && snapshot[0]?.startsWith('42["new_map"') ? snapshot[0] : null;
          for (const viewer of waiting) {
            if (base && viewer.readyState === WebSocket.OPEN) viewer.send(base);
            ready.add(viewer);
          }
          waiting.clear();
          snapshot = [];
          snapshotBytes = 0;
          if (base) {
            snapshot.push(base);
            snapshotBytes = Buffer.byteLength(base);
          }
        }
        snapshotBytes += Buffer.byteLength(packet);
        if (snapshotBytes <= REPLAY_LIMIT) snapshot.push(packet);
        else snapshot = snapshot[0]?.startsWith('42["new_map"') ? [snapshot[0]] : [];
      }
      const nextMap = !binary && asleep.size ? mapName(packet) : "";
      for (const viewer of viewers) {
        if (nextMap && asleep.has(viewer) && asleep.get(viewer) !== nextMap) asleep.set(viewer, nextMap);
        else if (!protocol && !ready.has(viewer)) continue;
        if (viewer.bufferedAmount > 4 * 1024 * 1024) viewer.terminate();
        else if (viewer.readyState === WebSocket.OPEN) viewer.send(packet, { binary });
      }
    });
  };
};
