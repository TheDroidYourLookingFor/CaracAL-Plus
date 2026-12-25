"use strict";

const fs = require("node:fs");

const HOLD_LIMIT_MS = 45 * 60 * 1000;
const WORK_LIMIT_MS = 8 * 60 * 1000;
const START_LIMIT_MS = 3 * 60 * 1000;
const MAX_ITEMS = 40;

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
 * `ports`: account(), team(), merchant(), running(name), ask(id), answered(id), pauseMerchant(), restoreMerchant(), startWorker(name, order), stopWorker(name), report(name), log(text).
 */
function createStorageAlts(file, ports, clock = Date.now) {
  let state = { tagged: [], order: null, last: null }, busy = false;
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(saved.tagged)) state = { tagged: saved.tagged.map(String), order: null, last: saved.last || null };
    if (saved.order) state.last = { ...saved.order, finishedAt: clock(), ok: false, message: "Interrupted by a restart. Look at the character's bag to see what was moved." };
  } catch { }

  function save() {
    fs.writeFileSync(file + ".tmp", JSON.stringify(state));
    fs.renameSync(file + ".tmp", file);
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
    } else state.tagged = state.tagged.filter((other) => other !== name);
    save();
  }

  function order({ name, store = [], fetch = [] }) {
    if (state.order) throw refuse("Another trip is still running");
    if (!usable(name)) throw refuse(problem(name) || "This character is not tagged for storage");
    if (!Array.isArray(store) || !Array.isArray(fetch) || !store.length && !fetch.length) throw refuse("Nothing was picked");
    if (store.length > MAX_ITEMS || fetch.length > MAX_ITEMS) throw refuse(`At most ${MAX_ITEMS} items each way`);
    state.order = { id: "storage-" + clock(), name, store: store.map(cleanItem), fetch: fetch.map(cleanItem), phase: "waiting", since: clock() };
    save();
  }

  /** A trip that has not started yet can be called off. */
  function cancel() {
    if (!state.order) return;
    if (state.order.phase !== "waiting") throw refuse("The trip has already started");
    finish(false, "Cancelled");
  }

  function finish(ok, message, more) {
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
    if (busy || !state.order) return;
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
          await ports.startWorker(current.name, { id: current.id, store: current.store, fetch: current.fetch });
        } catch (error) { await wrapUp(false, "Could not swap the characters: " + error.message); }
        return;
      }
      const report = ports.report(current.name);
      const mine = report && report.id === current.id ? report : null;
      if (mine && mine.done) {
        const missed = (mine.missed || []).length;
        return await wrapUp(!mine.error && !missed, mine.error ? "Stopped: " + mine.error : `${mine.stored || 0} stored, ${mine.fetched || 0} brought to the bank` + (missed ? `, ${missed} not moved` : ""), { missed: mine.missed });
      }
      if (!mine && age > START_LIMIT_MS) return await wrapUp(false, "The storage character did not get into the game");
      if (age > WORK_LIMIT_MS) return await wrapUp(false, "The storage character took too long");
    } finally { busy = false; }
  }

  return {
    tag, order, cancel, tick, problem,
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
