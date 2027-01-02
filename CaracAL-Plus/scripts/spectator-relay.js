"use strict";

const REPLAY_LIMIT = 2 * 1024 * 1024;
const REPLAY_FRAME_LIMIT = 120;
const SNAPSHOT_WAIT_MS = 5000;
const VIEWER_LIMIT = 4 * 1024 * 1024;
const FLOOR_LIMIT = 16 * 1024 * 1024;
const FLOOR_WIRE_LIMIT = 24 * 1024 * 1024;
const FLOOR_TIMEOUT_MS = 15000;
const HOME_IDLE_MS = 25000;
const HOME_MIN_MS = 800;
const HOME_LOST_MS = 250;
const HOME_LOST_TRIES = 12;
const HOME_DISTANCE = 280;
const HOME_ANSWER_MS = 15000;
const LOBBY_LIMIT = 4;
const CHARACTER_LIMIT = 3;

function mapName(packet) {
  return typeof packet === "string" && packet.startsWith('42["new_map"') ? /"name":"([^"]+)"/.exec(packet)?.[1] || "" : "";
}

/** Both the public lobby and server-resolved character views are read-only. */
module.exports = function spectatorRelay(WebSocket, redact, now = Date.now, { mapsOnWake = false } = {}) {
  const feeds = new Map();
  const rooms = new Set();
  function join(url, client) {
    const target = new URL(url);
    target.searchParams.delete("t");
    target.searchParams.sort();
    const key = target.href;
    if (feeds.has(key)) return feeds.get(key)(client);
    const who = target.searchParams.get("secret") || "";
    if ([...rooms].filter((open) => open.who === who).length >= (who ? CHARACTER_LIMIT : LOBBY_LIMIT)) {
      client.on("error", () => {});
      return client.close();
    }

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
    let snapshotOverflow = false;
    let refreshTimer = null;
    let refreshDue = 0;
    let retried = false;
    let lastFullAt = 0;
    let floor = null;
    const room = { who, viewers, waiting, lastFullAt: () => lastFullAt };
    rooms.add(room);
    let arriving = null;
    let floorTimeout;
    let welcomeFloor = false;
    const viewerFloor = new WeakMap();
    let heartbeat;
    let timeout;
    let ended = false;

    function goHome(snapshotOnly = false) {
      if (ended || upstream.readyState !== WebSocket.OPEN) return;
      homeAt = now();
      homeWanted = false;
      if (!snapshotOnly) unansweredAt = unansweredAt || homeAt;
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

    function trackCharacter(packet, decoded) {
      if (!packet.startsWith("42[")) return;
      const welcome = packet.startsWith('42["welcome"');
      const map = packet.startsWith('42["new_map"');
      const entities = packet.startsWith('42["entities"');
      const gone = packet.startsWith('42["disappear"');
      if (!(welcome || map || ((entities || gone) && watched && packet.includes(JSON.stringify(watched))))) return;
      let data;
      try { data = decoded ?? JSON.parse(packet.slice(2))[1]; } catch { return; }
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

    /** Buffer one ordered bundle until its matching welcome or new_map, so a late join never starts halfway through a floor. */
    function keepFloor(packet) {
      let piece;
      try { piece = JSON.parse(packet.slice(2))[1]; } catch { return discardIncoming(); }
      if (!piece || typeof piece.run !== "string" || !/^[a-f0-9]{1,24}$/.test(piece.run) ||
          !Number.isInteger(piece.count) || piece.count < 1 || piece.count > 1400 ||
          typeof piece.text !== "string" || piece.text.length > 12000) return discardIncoming();
      if (piece.index === 0) {
        discardIncoming();
        const key = /"floors":\[\{"key":"(zone_[a-f0-9]+_\d+)"/.exec(piece.text)?.[1];
        arriving = { key, run: piece.run, count: piece.count, parts: [], bytes: 0, wireBytes: 0 };
        floorTimeout = setTimeout(discardIncoming, FLOOR_TIMEOUT_MS);
        floorTimeout.unref?.();
      }
      if (!arriving || piece.run !== arriving.run || piece.count !== arriving.count ||
          piece.index !== arriving.parts.length || piece.index >= piece.count ||
          (arriving.bytes += Buffer.byteLength(piece.text)) > FLOOR_LIMIT ||
          (arriving.wireBytes += Buffer.byteLength(packet)) > FLOOR_WIRE_LIMIT) return discardIncoming();
      arriving.parts.push(packet);
    }

    function discardIncoming() {
      clearTimeout(floorTimeout);
      arriving = null;
    }

    function selectFloor(name) {
      if (arriving && arriving.parts.length === arriving.count && name.startsWith("zone_" + arriving.run + "_") &&
          (!arriving.key || name === arriving.key)) floor = { name, parts: arriving.parts, wireBytes: arriving.wireBytes };
      discardIncoming();
      if (floor?.name !== name) floor = null;
      return !name.startsWith("zone_") || !!floor;
    }

    function write(viewer, packet, binary = false, floorPiece = false) {
      if (viewer.readyState !== WebSocket.OPEN || !viewers.has(viewer)) return false;
      const queued = viewer.bufferedAmount || 0;
      const pending = viewerFloor.get(viewer);
      const bytes = Buffer.byteLength(packet);
      if (pending) pending.allowance = Math.min(pending.allowance, queued);
      if (queued + bytes > VIEWER_LIMIT + (floorPiece ? floor.wireBytes : pending?.allowance || 0)) {
        viewer.terminate();
        return false;
      }
      viewer.send(packet, { binary });
      return true;
    }

    function sendFloor(viewer) {
      if (!floor) {
        viewerFloor.delete(viewer);
        return true;
      }
      if (viewerFloor.get(viewer)?.name === floor.name) return true;
      for (const piece of floor.parts) if (!write(viewer, piece, false, true)) return false;
      viewerFloor.set(viewer, { name: floor.name, allowance: floor.wireBytes });
      return true;
    }

    function cancelRefresh() {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }

    /** A short sleep can reuse an outstanding request. Heartbeats and partial frames never extend its deadline. */
    function requestSnapshot(viewer) {
      waiting.add(viewer);
      if (refreshTimer !== null) return;
      const nowMs = now();
      if (refreshDue <= nowMs) {
        retried = false;
        sendSnapshotRequest();
      } else {
        refreshTimer = setTimeout(refreshExpired, refreshDue - nowMs);
        refreshTimer.unref?.();
      }
    }

    function sendSnapshotRequest() {
      refreshDue = now() + SNAPSHOT_WAIT_MS;
      refreshTimer = setTimeout(refreshExpired, SNAPSHOT_WAIT_MS);
      refreshTimer.unref?.();
      if (follows) goHome(true);
      else if (upstream.readyState === WebSocket.OPEN) upstream.send('42["send_updates",{}]');
    }

    function refreshExpired() {
      refreshTimer = null;
      if (ended || !waiting.size) return;
      if (!retried) {
        retried = true;
        sendSnapshotRequest();
        return;
      }
      refreshDue = 0;
      for (const viewer of waiting) {
        waiting.delete(viewer);
        viewer.terminate();
      }
    }

    function stop() {
      if (ended) return;
      ended = true;
      feeds.delete(key);
      rooms.delete(room);
      clearInterval(homeTimer);
      clearInterval(heartbeat);
      clearTimeout(timeout);
      cancelRefresh();
      discardIncoming();
      floor = null;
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
        if (!waiting.size) cancelRefresh();
        asleep.delete(viewer);
        if (!viewers.size) stop();
      }
      viewer.on("close", leave);
      viewer.on("error", leave);
      viewer.on("message", (data, binary) => {
        if (binary || ended || !viewers.has(viewer)) return;
        const packet = data.toString();
        if (packet === "2") return write(viewer, "3");
        if (packet === '42["pi:sleep"]') {
          if (ready.delete(viewer) || waiting.delete(viewer)) asleep.set(viewer, mapName(snapshot[0]));
          if (!waiting.size) cancelRefresh();
          return;
        }
        if (packet === '42["pi:wake"]') {
          if (!asleep.delete(viewer)) return;
          if (snapshotOverflow || snapshotBytes > REPLAY_LIMIT || snapshot.length > REPLAY_FRAME_LIMIT) return requestSnapshot(viewer);
          ready.add(viewer);
          if (!sendFloor(viewer)) return;
          for (const frame of snapshot) if (!write(viewer, frame)) break;
          return;
        }
        if (upstream.readyState !== WebSocket.OPEN) return;
        if (packet === "40" && !connecting && !handshake.has("40")) {
          connecting = true;
          upstream.send("40");
        } else if (packet.startsWith('42["loaded"') && !ready.has(viewer) && !waiting.has(viewer) && !asleep.has(viewer) && handshake.has("welcome")) {
          if (snapshotOverflow || snapshotBytes > REPLAY_LIMIT || snapshot.length > REPLAY_FRAME_LIMIT) return requestSnapshot(viewer);
          ready.add(viewer);
          if (!loaded) {
            loaded = true;
            upstream.send('42["loaded",{"success":1}]');
            if (follows) {
              homeAt = now();
              homeTimer = setInterval(followCharacter, 200);
            }
          } else {
            if (!sendFloor(viewer)) return;
            for (const frame of snapshot) if (!write(viewer, frame)) break;
          }
        }
      });
      for (const [name, packet] of handshake) {
        if (name === "welcome" && welcomeFloor && !sendFloor(viewer)) break;
        if (!write(viewer, packet)) break;
      }
    }

    feeds.set(key, attach);
    attach(client);
    upstream.on("error", stop);
    upstream.on("close", stop);
    upstream.on("message", (data, binary) => {
      if (ended) return;
      if (!binary && !ready.size && data.toString("utf8", 0, 9).startsWith('42["hit",')) return;
      const packet = binary ? data : redact(data.toString());
      let decoded;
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
        else if (packet.startsWith('42["welcome"')) {
          let name;
          try { decoded = JSON.parse(packet.slice(2))[1]; name = decoded?.map || ""; } catch { return stop(); }
          if (typeof name !== "string" || !selectFloor(name)) return stop();
          welcomeFloor = !!floor;
          handshake.set("welcome", packet);
        }
      }
      if (!binary && ((welcomeFloor && packet.startsWith('42["new_map"')) ||
          (packet.startsWith('42["entities"') && packet.includes('"type":"all"')))) {
        try { decoded = JSON.parse(packet.slice(2))[1]; } catch { return packet.startsWith('42["new_map"') ? stop() : undefined; }
      }
      if (!binary && follows) trackCharacter(packet, decoded);
      if (!binary && packet.startsWith('42["map_chunk"')) return keepFloor(packet);
      const protocol = !binary && (packet === "2" || packet.startsWith("0") ||
        packet.startsWith("40") || packet.startsWith('42["welcome"'));
      if (!binary && (packet.startsWith('42["new_map"') || packet.startsWith('42["entities"') ||
          packet.startsWith('42["disappear"') || packet.startsWith('42["death"'))) {
        const map = packet.startsWith('42["new_map"');
        if (map) {
          if (!selectFloor(mapName(packet))) return stop();
          if (welcomeFloor) {
            const welcome = JSON.parse(handshake.get("welcome").slice(2));
            const here = decoded;
            if (!here?.name) return stop();
            Object.assign(welcome[1], { map: here.name, in: here.in, x: here.x, y: here.y });
            handshake.set("welcome", "42" + JSON.stringify(welcome));
            welcomeFloor = !!floor;
          }
        }
        const full = packet.startsWith('42["entities"') && decoded?.type === "all";
        if (map || full) {
          lastFullAt = now();
          cancelRefresh();
          refreshDue = 0;
          const base = !map && snapshot[0]?.startsWith('42["new_map"') ? snapshot[0] : null;
          for (const viewer of waiting) {
            if (base && viewer.readyState === WebSocket.OPEN) {
              if (!sendFloor(viewer)) continue;
              if (!write(viewer, base)) continue;
            }
            ready.add(viewer);
          }
          waiting.clear();
          snapshot = [];
          snapshotBytes = 0;
          snapshotOverflow = false;
          if (base) {
            snapshot.push(base);
            snapshotBytes = Buffer.byteLength(base);
          }
        }
        snapshotBytes += Buffer.byteLength(packet);
        if (!snapshotOverflow && snapshotBytes <= REPLAY_LIMIT && snapshot.length < REPLAY_FRAME_LIMIT) snapshot.push(packet);
        else {
          snapshotOverflow = true;
          snapshot = snapshot[0]?.startsWith('42["new_map"') ? [snapshot[0]] : [];
        }
      }
      const nextMap = !binary ? mapName(packet) : "";
      for (const viewer of viewers) {
        if (!mapsOnWake && nextMap && asleep.has(viewer) && asleep.get(viewer) !== nextMap) asleep.set(viewer, nextMap);
        else if (!protocol && !ready.has(viewer)) continue;
        if (viewer.readyState === WebSocket.OPEN) {
          if ((nextMap || (!binary && packet.startsWith('42["welcome"'))) && !sendFloor(viewer)) continue;
          write(viewer, packet, binary);
        }
      }
    });
  }
  join.metrics = () => {
    let viewers = 0, waiting = 0, lastFullAt = 0;
    for (const room of rooms) {
      viewers += room.viewers.size;
      waiting += room.waiting.size;
      lastFullAt = Math.max(lastFullAt, room.lastFullAt());
    }
    return {
      rooms: rooms.size,
      viewers,
      waiting,
      lastFullAt: lastFullAt || null,
      lastFullAgeMs: lastFullAt ? Math.max(0, now() - lastFullAt) : null,
    };
  };
  return join;
};
