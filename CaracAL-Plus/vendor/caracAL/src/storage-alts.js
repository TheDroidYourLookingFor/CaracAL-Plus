"use strict";

const fs = require("node:fs");

const HOLD_LIMIT_MS = 45 * 60 * 1000;
const WORK_LIMIT_MS = 8 * 60 * 1000;
const START_LIMIT_MS = 3 * 60 * 1000;
const MAX_ITEMS = 40, BAG_SIZE = 42;
const STAND = /^(stand\d|cstand)$/;
const MAX_QUEUE = 6;
const BAG_AGE_MS = 30 * 60 * 1000;
const NEED_AGE_MS = 10 * 60 * 1000;
const BLOCK_MS = 30 * 60 * 1000;

function refuse(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

const cleanItem = (item) => {
  if (!item || typeof item.name !== "string" || !/^[A-Za-z0-9_]{1,40}$/.test(item.name)) throw refuse("Unknown item");
  const result = { name: item.name, level: Math.max(0, Math.floor(Number(item.level) || 0)), q: Math.max(1, Math.floor(Number(item.q) || 1)) };
  if (/^items\d+$/.test(item.pack || "")) result.pack = item.pack;
  if (Number.isInteger(item.slot) && item.slot >= 0 && item.slot < 100) result.slot = item.slot;
  return result;
};

/**
 * Characters that only store things. Nobody is one until the user tags him, and only a merchant who is not on the team can be.
 * For a trip the Merchant logs off at a quiet moment, the storage character moves the items at the bank, and the Merchant returns.
 * What the Merchant's scripts miss and only a storage character holds is brought to the bank by itself, unless that is switched off.
 * `ports`: profile(name), publish(record), needs(), account(), team(), merchant(), running(name), ask(id), answered(id), pauseMerchant(), restoreMerchant(), startWorker(name, order), stopWorker(name), report(name), log(text).
 */
function createStorageAlts(file, ports, clock = Date.now) {
  let state = { tagged: [], order: null, last: null, auto: true, queue: [] }, busy = false, looking = false, shown = false;
  const bags = new Map(), served = new Map(), blocked = new Map(), keyOf = (item) => `${item.name}+${Number(item.level) || 0}`;
  let interrupted = null, stands = {};
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved.stands && typeof saved.stands === "object") stands = saved.stands;
    interrupted = saved.order?.phase === "waiting" ? null : saved.order || null;
    if (Array.isArray(saved.tagged)) state = { tagged: saved.tagged.map(String), order: null, last: saved.last || null, auto: saved.auto !== false, queue: [] };
    const waits = [...(saved.order?.phase === "waiting" ? [saved.order] : []), ...(Array.isArray(saved.queue) ? saved.queue : [])].filter((entry) => entry && !entry.auto && state.tagged.includes(entry.name));
    state.queue = waits.slice(0, MAX_QUEUE).map(({ id, phase, since, ...planned }) => planned);
    if (saved.order && saved.order.phase !== "waiting") state.last = { ...saved.order, finishedAt: clock(), ok: false, message: "Interrupted by a restart. Look at the character's bag to see what was moved." };
  } catch { }

  function save() {
    fs.writeFileSync(file + ".tmp", JSON.stringify({ ...state, stands }));
    fs.renameSync(file + ".tmp", file);
    publish();
  }

  /** What the page and the Merchant's scripts see of the storage characters. */
  function record() {
    const { order, last } = state;
    return {
      at: clock(), auto: state.auto, last, waiting: state.queue.map((entry) => entry.name),
      order: order && { name: order.name, phase: order.phase, auto: Boolean(order.auto), store: order.store.length, fetch: order.fetch.length, stand: order.stand },
      blocked: [...blocked].filter(([, until]) => until > clock()).map(([key]) => key),
      characters: state.tagged.filter((name) => bags.has(name)).map((name) => ({ name, size: bags.get(name).size, ...(bags.get(name).stand ? { stand: bags.get(name).stand } : {}), items: bags.get(name).items })),
    };
  }
  function publish() { if (ports.publish) ports.publish(record()); }

  /**
   * A bag with little in it arrives as a short list, but every character has 42 slots. The places after them are his merchant stand.
   * The game does not tell what lies in a closed stand, so what the last trip left there is remembered.
   */
  function keepBag(name, inventory, seen) {
    if (seen && inventory.length > BAG_SIZE) stands[name] = inventory.slice(BAG_SIZE);
    const bag = inventory.slice(0, BAG_SIZE), stand = bag.some((item) => item && STAND.test(item.name)) ? stands[name] || [] : [];
    const items = bag.concat(Array(BAG_SIZE - bag.length).fill(null), stand).map((item, slot) => item && { ...item, slot, ...(STAND.test(item.name) ? { l: item.l || "s" } : {}) }).filter(Boolean);
    bags.set(name, { at: clock(), size: BAG_SIZE + stand.length, stand: stand.length || undefined, items });
  }

  /** Reads the saved bags that are missing or old. */
  async function look() {
    if (looking || !ports.profile) return;
    looking = true;
    try {
      for (const name of state.tagged) {
        if (bags.has(name) && clock() - bags.get(name).at < BAG_AGE_MS) continue;
        try { keepBag(name, (await ports.profile(name)).inventory); } catch (error) {
          if (!bags.has(name)) bags.set(name, { at: 0, size: 0, items: [] });
          bags.get(name).at = clock() - BAG_AGE_MS + 60000;
          ports.log(`Could not read the bag of ${name}: ${error.message}`);
        }
        publish();
      }
    } finally { looking = false; }
  }

  /** The next trip: what the user lined up, else what the Merchant misses. */
  function next() {
    const planned = state.queue.shift();
    if (planned) { begin(planned); return; }
    if (!state.auto || !ports.needs) return;
    const needs = ports.needs().filter((need) => need && typeof need.name === "string" && clock() - need.at < NEED_AGE_MS && !(served.get(need.name) >= need.at));
    if (!needs.length) return;
    for (const name of state.tagged) {
      if (!usable(name) || !bags.has(name)) continue;
      const picked = new Set();
      for (const need of needs) {
        let left = Math.max(1, Number(need.q) || 1);
        const stacks = bags.get(name).items.filter((item) => !item.l && item.name === need.name && (need.level === null || need.level === undefined || (Number(item.level) || 0) === need.level) && !(blocked.get(keyOf(item)) > clock()));
        for (const item of stacks.sort((a, b) => (b.q || 1) - (a.q || 1))) {
          if (left <= 0 || picked.size >= MAX_ITEMS) break;
          picked.add(item);
          left -= item.q || 1;
        }
      }
      if (picked.size) { begin({ name, store: [], fetch: [...picked].map(cleanItem), auto: true }); return; }
    }
  }
  function begin(planned) {
    state.order = { id: "storage-" + clock(), ...planned, phase: "waiting", since: clock() };
    save();
  }
  const owned = (name) => (ports.account() || []).find((character) => character.name === name);

  /** Why this character cannot be a storage character, or null. */
  function problem(name) {
    const character = owned(name);
    if (!character) return "This character is not on your account";
    if (ports.team().includes(name)) return "Plays on your team";
    if ((character.type || character.ctype) !== "merchant") return "Only a merchant can take the Merchant's place for the trip";
    if (ports.running(name) && !(state.order && state.order.name === name)) return "Is switched on";
    return null;
  }
  const usable = (name) => state.tagged.includes(name) && !problem(name);

  function tag(name, on) {
    if (state.order && state.order.name === name) throw refuse("A trip with this character is running");
    if (on) {
      const reason = problem(name);
      if (reason) throw refuse(reason);
      if (!state.tagged.includes(name)) state.tagged.push(name);
    } else {
      state.tagged = state.tagged.filter((other) => other !== name);
      state.queue = state.queue.filter((entry) => entry.name !== name);
      bags.delete(name);
    }
    save();
  }

  function order({ name, store = [], fetch = [], stand = false, queue = false }) {
    if (state.order && !queue) throw refuse("Another trip is still running");
    if (state.queue.length >= MAX_QUEUE) throw refuse("Too many trips are waiting");
    if (!usable(name)) throw refuse(problem(name) || "This character is not tagged for storage");
    if (!Array.isArray(store) || !Array.isArray(fetch) || !store.length && !fetch.length && stand !== true) throw refuse("Nothing was picked");
    if (store.length > MAX_ITEMS || fetch.length > MAX_ITEMS) throw refuse(`At most ${MAX_ITEMS} items each way`);
    if (stand === true && [state.order, ...state.queue].some((entry) => entry && entry.stand && entry.name === name)) throw refuse("A stand for this character is already on its way");
    const planned = { name, store: store.map(cleanItem), fetch: fetch.map(cleanItem), ...(stand === true ? { stand: true } : {}) };
    if (!state.order) return begin(planned);
    state.queue.push(planned);
    save();
  }

  /** A trip that has not started yet can be called off. */
  function cancel() {
    if (!state.order) return;
    if (state.order.phase !== "waiting") throw refuse("The trip has already started");
    state.queue = [];
    finish(false, "Cancelled");
  }

  function finish(ok, message, more) {
    const { fetch, auto, phase, name } = state.order, left = phase === "working" && more && more.missed ? more.missed : fetch;
    if (auto) {
      fetch.forEach((item) => served.set(item.name, clock()));
      left.forEach((item) => blocked.set(keyOf(item), clock() + BLOCK_MS));
    }
    if (phase === "working") {
      if (more && more.bag) keepBag(name, more.bag, true); else if (bags.has(name)) bags.get(name).at = 0;
    }
    if (more) delete more.bag;
    state.last = { ...state.order, ...more, finishedAt: clock(), ok, message };
    state.order = null;
    save();
    ports.log(`Storage trip with ${state.last.name}: ${message}`);
  }

  /** Puts the storage character away and brings the Merchant back, whatever happened. */
  async function wrapUp(ok, message, more) {
    const { name } = state.order;
    try { await ports.stopWorker(name); } catch (error) { ports.log(`Could not stop ${name}: ${error.message}`); }
    try { await ports.restoreMerchant(); } catch (error) { ports.log(`Could not start the Merchant again: ${error.message}`); message += ". The Merchant did not start again by itself."; ok = false; }
    finish(ok, message, more);
  }

  /** One step of the running trip. Called every two seconds. */
  async function tick() {
    if (busy) return;
    if (!shown) {
      shown = true;
      const report = interrupted && ports.report && ports.report(interrupted.name);
      if (report && report.id === interrupted.id && Array.isArray(report.bag)) { keepBag(interrupted.name, report.bag, true); save(); }
      publish();
    }
    if (!state.order) {
      void look();
      next();
      return;
    }
    busy = true;
    const current = state.order, age = clock() - current.since;
    try {
      if (current.phase === "waiting") {
        if (!usable(current.name)) return finish(false, problem(current.name) || "The character is no longer tagged");
        if (age > HOLD_LIMIT_MS) return finish(false, "The Merchant had no quiet moment for 45 minutes");
        if (ports.merchantPlays()) {
          ports.ask(current.id);
          if (!ports.answered(current.id)) return;
        }
        Object.assign(current, { phase: "working", since: clock() });
        save();
        try {
          await ports.pauseMerchant();
          await ports.startWorker(current.name, { id: current.id, store: current.store, fetch: current.fetch, stand: current.stand });
        } catch (error) { await wrapUp(false, "Could not swap the characters: " + error.message); }
        return;
      }
      const report = ports.report(current.name);
      const mine = report && report.id === current.id ? report : null;
      if (mine && mine.done) {
        const missed = (mine.missed || []).length;
        return await wrapUp(!mine.error && !missed, mine.error ? "Stopped: " + mine.error : (current.stand ? "Merchant stand ready. " : "") + `${mine.stored || 0} stored, ${mine.fetched || 0} brought to the bank` + (missed ? `, ${missed} not moved` : ""), { missed: mine.missed || [], bag: mine.bag });
      }
      if (!mine && age > START_LIMIT_MS) return await wrapUp(false, "The storage character did not get into the game");
      if (age > WORK_LIMIT_MS) return await wrapUp(false, "The storage character took too long", mine && { bag: mine.bag });
    } finally { busy = false; }
  }

  return {
    tag, order, cancel, tick, problem, record,
    setAuto(on) { state.auto = Boolean(on); save(); },
    isTagged: (name) => state.tagged.includes(name),
    /** Throws when somebody wants to play a storage character, or to start the Merchant while one has his place. */
    assertPlayable(name) {
      if (state.order && state.order.phase === "working" && state.order.name !== name && (owned(name)?.type || owned(name)?.ctype) === "merchant") throw refuse("A storage character has the Merchant's place for a moment. He comes back by himself.");
      if (state.tagged.includes(name) && state.order?.name !== name) throw refuse("This character is tagged for storage. Take the tag off first if you want to play it.");
    },
    view: () => ({ order: state.order, last: state.last }),
  };
}

module.exports = { createStorageAlts };
