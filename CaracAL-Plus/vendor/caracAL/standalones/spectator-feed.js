"use strict";

/** Each client keeps at most one replacement per character while TCP is blocked. */
module.exports = function createSpectatorFeed() {
  const frames = new Map();
  const clients = new Set();
  const pendingViewers = new Set();
  const gears = new Map();
  const active = new Set();
  let revision = 0;
  const wardrobes = new Set();
  const encode = frame => "data: " + JSON.stringify(frame) + "\n\n";
  const compact = new WeakMap();
  const { Z_SYNC_FLUSH } = require("node:zlib").constants;
  let sequence = 0;
  let lastFullAt = 0;
  /** Worker rows retain exact positions and movement. Expand once for all snapshot and stream readers. */
  function unpack(row) {
    return { id: row[0], kind: row[1], x: row[2], y: row[3], hp: row[4], maxHp: row[5],
      speed: row[6], name: row[7], mtype: row[8], ctype: row[9], skin: row[10], cx: row[11],
      party: row[12], level: row[13], mp: row[14], maxMp: row[15], target: row[16],
      effects: row[17] ?? undefined, npc: row[18] || undefined, dead: row[19],
      moving: row[20], goingX: row[21], goingY: row[22] };
  }
  function publish(character, frame) {
    if (Array.isArray(frame.entityRows)) {
      const rows = frame.entityRows;
      for (let i = 0; i < rows.length; i++) rows[i] = unpack(rows[i]);
      frame.entities = rows;
      frame.entityRows = undefined;
    }
    const live = { ...frame, character, sequence: ++sequence };
    if (!live.stopped && Array.isArray(frame?.entities)) lastFullAt = Math.max(lastFullAt, Number(frame.at) || Date.now());
    live.nearbyAt = Array.isArray(frame.entities) ? frame.at : frames.get(character)?.nearbyAt;
    if (!live.stopped && !live.entities) live.entities = frames.get(character)?.entities || [];
    if (live.stopped) gears.delete(character);
    if (live.stopped) frames.delete(character);
    else frames.set(character, { ...live, events: [] });
    if (!clients.size) return;
    let payload;
    const full = () => (payload ??= encode(live));
    for (const send of clients) send(character, full, live);
  }

  /** What a character wears and carries goes out the moment it changes, to the pages that show that character. */
  function wear(character, gear) {
    const old = gears.get(character), next = { gear, revision: ++revision };
    gears.set(character, next);
    let diff;
    const patch = () => {
      if (diff) return diff;
      const before = old?.gear?.inventory?.slots, after = gear?.inventory?.slots;
      if (!before || !after || before.length !== after.length) return null;
      const slots = [], equipment = {};
      for (let i = 0; i < after.length; i++) {
        if (JSON.stringify(before[i]) !== JSON.stringify(after[i])) slots.push([i, after[i]]);
      }
      for (const [key, item] of Object.entries(gear.equipment || {})) {
        if (JSON.stringify(old.gear.equipment?.[key]) !== JSON.stringify(item)) equipment[key] = item;
      }
      const { used, free } = gear.inventory;
      return diff = { count: slots.length + Object.keys(equipment).length,
        text: encode({ character, gearPatch: { from: old.revision, to: next.revision, slots, equipment, used, free } }) };
    };
    for (const show of wardrobes) show(character, old?.revision, patch);
  }

  /**
   * For the Live page: at most one picture per character in `every` ms, and the surroundings only of the character on
   * screen. The game view draws the world from its own feed, so eight full pictures a second were wasted.
   */
  function slim(frame, view, rows) {
    if (frame.stopped) return frame;
    const round = (thing) => ({ ...thing, x: Math.round(thing.x), y: Math.round(thing.y),
      goingX: undefined, goingY: undefined, moving: undefined });
    return { at: frame.at, nearbyAt: frame.character === view ? frame.nearbyAt : undefined, character: frame.character, sequence: frame.sequence, self: round(frame.self || {}),
      entities: frame.character === view && !rows ? (frame.entities || []).map(round) : undefined,
      nearbyV1: frame.character === view && rows ? (frame.entities || []).map(e => [
        e.id, e.kind, Math.round(e.x), Math.round(e.y), e.hp, e.maxHp, e.speed, e.name, e.mtype,
        e.ctype, e.skin, e.cx, e.party, e.level, e.mp, e.maxMp, e.target, e.effects, e.npc, e.dead
      ]) : undefined,
      chests: frame.character === view ? frame.chests : undefined, xp: frame.character === view ? frame.xp : undefined };
  }

  function subscribeSlim(res, view, every, delta = false, gzip = false, rows = false) {
    const meter = { view, gzip, bytes: 0, full: 0, slots: 0, skipped: 0 };
    active.add(meter);
    const count = data => { meter.bytes += data.length; };
    if (gzip) res.on("data", count);
    const sentAt = new Map();
    const waiting = new Map();
    const dirty = new Map();
    let blocked = false;
    let closed = false;
    const timer = setInterval(() => { if (!blocked) write(": keepalive\n\n"); }, 15000);
    timer.unref?.();
    const write = (text) => {
      if (closed) return;
      try {
        blocked = !res.write(text);
        if (!gzip) meter.bytes += Buffer.byteLength(text);
        if (blocked && !closed) pendingViewers.add(send);
        res.flush?.(Z_SYNC_FLUSH);
      } catch { close(); }
    };
    const put = (name) => {
      const frame = frames.get(name);
      if (!frame || closed) return;
      if (blocked) return dirty.set(name, { stop: dirty.get(name)?.stop, live: true });
      sentAt.set(name, Date.now());
      let cached = compact.get(frame);
      if (!cached) compact.set(frame, cached = {});
      const key = frame.character === view ? (rows ? "rows" : "nearby") : "self";
      write(cached[key] ??= encode(slim(frame, view, rows)));
    };
    const send = (name, _payload, frame) => {
      if (frame.stopped) {
        clearTimeout(waiting.get(name));
        waiting.delete(name);
        sentAt.delete(name);
        if (view === name) gearWaits = false;
        if (blocked) return dirty.set(name, { stop: frame, live: false });
        return write(encode(frame));
      }
      if (waiting.has(name)) { meter.skipped++; return; }
      if (blocked && dirty.get(name)?.live) meter.skipped++;
      const wait = (sentAt.get(name) || 0) + every - Date.now();
      if (wait <= 0) return put(name);
      const later = setTimeout(() => { waiting.delete(name); put(name); }, wait);
      later.unref?.();
      waiting.set(name, later);
    };
    let gearWaits = false;
    let sentRevision = 0;
    const show = (name, base, patch) => {
      if (name !== view || !gears.has(name)) return;
      if (blocked && gearWaits) meter.skipped++;
      gearWaits = blocked;
      if (blocked) return;
      const next = gears.get(name);
      const change = delta && base === sentRevision && patch?.();
      sentRevision = next.revision;
      if (change) {
        meter.slots += change.count;
        write(change.text);
      } else {
        meter.full++;
        write(encode({ character: name, gear: next.gear, gearRevision: delta ? sentRevision : undefined }));
      }
    };
    const drain = () => {
      blocked = false;
      pendingViewers.delete(send);
      for (const [name, change] of dirty) {
        if (blocked || closed) break;
        if (!change.stop) continue;
        write(encode(change.stop));
        if (change.live) dirty.set(name, { live: true });
        else dirty.delete(name);
      }
      if (gearWaits && !blocked && !closed) show(view);
      for (const name of dirty.keys()) {
        if (blocked || closed) break;
        dirty.delete(name);
        put(name);
      }
    };
    function close() {
      closed = true;
      active.delete(meter);
      if (gzip) res.off("data", count);
      wardrobes.delete(show);
      pendingViewers.delete(send);
      dirty.clear();
      clearInterval(timer);
      for (const later of waiting.values()) clearTimeout(later);
      waiting.clear();
      clients.delete(send);
      res.off("drain", drain);
    }
    res.once("close", close);
    res.once("error", close);
    res.on("drain", drain);
    clients.add(send);
    wardrobes.add(show);
    for (const name of frames.keys()) put(name);
    show(view);
    return close;
  }

  function subscribe(res, wanted) {
    const pending = new Map();
    let blocked = false;
    let closed = false;
    const heartbeat = setInterval(() => {
      if (!blocked) write(": keepalive\n\n");
    }, 15000);
    heartbeat.unref?.();

    function close() {
      closed = true;
      clearInterval(heartbeat);
      clients.delete(send);
      pendingViewers.delete(send);
      pending.clear();
      res.off("drain", drain);
    }
    function write(payload) {
      try {
        blocked = !res.write(payload);
        if (blocked && !closed) pendingViewers.add(send);
      }
      catch { close(); }
    }
    function send(name, full, frame) {
      if (closed || (wanted && wanted !== name)) return;
      const payload = full();
      if (!blocked) return write(payload);
      const stop = frame?.stopped ? payload : pending.get(name)?.stop;
      pending.set(name, { stop, live: frame?.stopped ? undefined : payload });
    }
    function drain() {
      blocked = false;
      pendingViewers.delete(send);
      for (const [name, change] of pending) {
        if (change.stop) write(change.stop);
        if (closed) break;
        if (change.live && blocked) { pending.set(name, { live: change.live }); break; }
        pending.delete(name);
        if (change.live) write(change.live);
        if (blocked || closed) break;
      }
    }
    res.once("close", close);
    res.once("error", close);
    res.on("drain", drain);
    clients.add(send);
    for (const [name, frame] of frames) send(name, () => encode(frame));
  }
  function stats() {
    return {
      viewers: clients.size,
      pendingViewers: pendingViewers.size,
      lastFullAt: lastFullAt || null,
      lastFullAgeMs: lastFullAt ? Math.max(0, Date.now() - lastFullAt) : null,
    };
  }
  return { frames, publish, wear, subscribe, subscribeSlim, stats, traffic: () => Array.from(active, row => ({ ...row })) };
};
