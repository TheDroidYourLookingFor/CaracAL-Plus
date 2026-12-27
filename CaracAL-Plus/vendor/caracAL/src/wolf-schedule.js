"use strict";

const MINUTE = 60000;
const EVENTS = { grinch: "Grinch", snowman: "Snowman", rudolph: "Rudolph", icegolem: "Ice Golem", franky: "Franky", crabxx: "Giga Crab",
  cave: "Cave of Many Dreams", witchcipher: "Witch's Cipher", goobrawl: "Goo Brawl", abtesting: "A/B Testing",
  wabbit: "Wabbit", pinkgoo: "Love Goo", mrpumpkin: "Mr. Pumpkin", mrgreen: "Mr. Green", slenderman: "Slenderman", dragold: "Dragold", tiger: "Tiger" };
const SEASONAL = ["wabbit", "pinkgoo", "mrpumpkin", "mrgreen", "slenderman", "dragold", "tiger"];
const JOINED = ["snowman", "rudolph", "wabbit", "pinkgoo", "goobrawl", "abtesting"];
const LEAD = { grinch: 20 * MINUTE, cave: 0 };
const LEAD_HOME = 6 * MINUTE;
const STAY = { grinch: 35 * MINUTE, cave: 30 * MINUTE };
const CAVE_BEFORE_GRINCH = 45 * MINUTE;
const RAIDS = ["franky", "icegolem", "crabxx"];
const DAY = 24 * 60 * MINUTE;
const STAY_HOME = 16 * MINUTE;
const FIGHT = 6 * MINUTE;
const JOIN_LIMIT = 90000;
const LONGEST = 45 * MINUTE;
const SHORTEST = 3 * MINUTE;

const lead = (kind) => LEAD[kind] ?? LEAD_HOME;
const stay = (kind) => STAY[kind] || STAY_HOME;

/** Whether the Trio goes to this event by its own settings: a swap for one it ignores would only cost the bonus. */
function hunts(kind, leader) {
  const options = leader?.sessionOptions || {}, ticked = leader?.interruptBossTypes || {};
  if (kind === "grinch") return ticked.grinch === true;
  if (kind === "cave") return options.dailyCave !== false;
  if (options.joinLiveEvents === false) return false;
  if (kind === "witchcipher") return options.witchCipher !== false;
  return JOINED.includes(kind) || ticked[kind] === true;
}

/** Remembers when the Grinch is due: the list drops a server the moment he appears there. */
function noteGrinches(known, rows, now) {
  for (const row of rows) if (row.type === "grinch" && row.respawn) known.set(row.region + row.id, row.respawn);
  for (const [realm, at] of known) if (at < now - FIGHT) known.delete(realm);
}

/**
 * When the Trio can start its daily cave run: once the visit is open, but not around the nightly bosses, and not when the Grinch
 * would come in the middle of it. The same rules as `caveNotNow` in the scripts, so nobody is swapped in only to wait.
 */
function caveStart({ visit, known, leader, home, now }) {
  if (!(visit?.resets > 0)) return null;
  const late = Math.max(0, Math.floor((now - visit.resets) / DAY) + 1), ticked = leader?.interruptBossTypes || {};
  const offset = /^US/.test(home) ? -5 : /^EU/.test(home) ? 1 : 7, grinches = ticked.grinch ? [...known.values()].sort((left, right) => left - right) : [];
  let at = visit.available || late > 0 ? now : visit.resets;
  for (let tries = 0; tries < 20; tries += 1) {
    const hour = ((at / 3600000 + offset) % 24 + 24) % 24, before = at;
    if (RAIDS.some((type) => ticked[type]) && (hour >= 22.4 || hour < 0.5)) at += Math.ceil(((24.5 - hour) % 24) * 60) * MINUTE;
    const grinch = grinches.find((time) => time > at - FIGHT && time - at <= CAVE_BEFORE_GRINCH);
    if (grinch) at = grinch + 2 * FIGHT;
    if (at === before) return at;
  }
  return null;
}

/** The next time of every kind, the soonest first. What is running counts as due now. */
function upcoming({ rows = [], known = new Map(), realms = [], home, leader, visit, now }) {
  const found = new Map(), add = (kind, at, place) => { if (EVENTS[kind] && !(found.get(kind)?.at <= at)) found.set(kind, { kind, at, place }); };
  const options = leader?.sessionOptions || {}, far = options.grinchHop !== false;
  const allowed = (realm) => realm === home || far && (options.bossPvpServers === true || !/PVP$/i.test(realm));
  const here = realms.find((report) => report.realm === home);
  for (const [realm, at] of known) if (allowed(realm)) add("grinch", Math.max(at, now), realm);
  for (const row of rows) if (row.type === "grinch" && row.live && now - row.seen < 150000 && allowed(row.region + row.id)) add("grinch", now, row.region + row.id);
  for (const boss of here?.bosses || []) {
    if (boss.live) add(boss.id, now, home);
    else if (boss.next > now - MINUTE) add(boss.id, Math.max(boss.next, now), home);
  }
  for (const entry of here?.calendar || []) {
    if (!entry.live) add(entry.event, Math.max(entry.at, now), home);
    else if (entry.event !== "abtesting" || now - entry.at < JOIN_LIMIT) add(entry.event, now, home);
  }
  const cave = caveStart({ visit, known: new Map([...known].filter(([realm]) => allowed(realm))), leader, home, now });
  if (cave !== null) add("cave", cave, visit.home || home);
  return [...found.values()].sort((left, right) => left.at - right.at);
}

/**
 * Brings the Trio in for the ticked events while one fighter plays as a Lone Wolf, and lets him go on when they are over.
 * `ports`: wolf() {name, event}, active(name), held(), leader(), states(), home(), trip(), radar(), realms(), visit(), picks(), swap(kind or null), publish(record), log(text),
 * missing() the characters that should be in the game and are not, history() what was logged before a restart.
 */
function createWolfSchedule(ports, clock = Date.now) {
  const known = new Map(), skipped = new Map(), waiting = new Map();
  const started = clock();
  let busy = false, shown = "", note = "", noted = "", arriving = null;
  const history = [...(ports.history?.() || [])].slice(0, 40);

  /** Keeps what happened for the guide, the newest first. */
  function remember(text, now) {
    history.unshift({ at: now, text });
    history.length = Math.min(history.length, 40);
  }

  /** Follows a swap until everybody it calls is in the game, and says so when somebody is missing for long. */
  function followArrival(now) {
    if (!arriving) return;
    const missing = ports.missing?.() || [];
    if (!missing.length) { remember("Everybody who should play is in the game", now); arriving = null; }
    else if (!arriving.late && now - arriving.at > 2 * MINUTE) { arriving.late = true; remember(`${missing.join(", ")} still not in the game after 2 minutes`, now); }
  }

  function record(next, now) {
    const wolf = ports.wolf(), leader = ports.leader(), picks = ports.picks(), times = Object.fromEntries(next.map((entry) => [entry.kind, entry]));
    return { name: wolf?.name || null, event: wolf?.event?.kind || null, ...ports.roles?.(), note, since: Math.max(started, wolf?.event?.since || history.find((entry) => entry.back)?.at || 0), log: history.map(({ at, text }) => ({ at, text })), lead: LEAD_HOME / MINUTE, grinchLead: LEAD.grinch / MINUTE,
      events: Object.entries(EVENTS).filter(([kind]) => !SEASONAL.includes(kind) || times[kind]).map(([kind, name]) => ({ kind, name, on: picks.includes(kind),
        hunted: hunts(kind, leader), at: times[kind] ? times[kind].at <= now ? 0 : Math.round(times[kind].at / 10000) * 10000 : null, place: times[kind]?.place || null })) };
  }

  /** True while the Trio is still at something that a swap would cut off. */
  function working(now) {
    const trip = ports.trip();
    if (trip?.left && trip.until > now - 2 * MINUTE) return true;
    const leader = ports.leader();
    if (!leader || now - leader.updatedAt > MINUTE) return true;
    return Boolean(leader.bossInterruptActive) || ports.states().some((state) => state && now - state.updatedAt < MINUTE && /^(zone_|abtesting|goobrawl)/.test(state.map || ""));
  }

  async function step() {
    const now = clock(), wolf = ports.wolf(), leader = ports.leader(), picks = ports.picks();
    const rows = await ports.radar().catch(() => []);
    noteGrinches(known, rows, now);
    const next = upcoming({ rows, known, realms: ports.realms(), home: ports.home(), leader, visit: ports.visit?.(), now });
    for (const [kind, until] of skipped) if (until < now) skipped.delete(kind);
    for (const { kind, at } of next) {
      if (!wolf?.event || at > now) waiting.delete(kind);
      else if (!waiting.has(kind)) waiting.set(kind, now);
      else if (kind !== "grinch" && now - waiting.get(kind) > 60 * MINUTE) skipped.set(kind, now + 60 * MINUTE);
    }
    const wanted = next.filter(({ kind }) => picks.includes(kind) && hunts(kind, leader) && !skipped.has(kind));
    let swap;
    note = "";
    if (wolf && !wolf.event) {
      const due = wanted.find(({ kind, at }) => at - now <= lead(kind));
      if (due && !ports.active(wolf.name)) note = `${wolf.name} is paused or stopped, so nobody is swapped`;
      else if (due && !ports.team()) note = "The team has nobody else to swap in";
      else if (due) swap = due.kind;
    } else if (wolf) {
      const { kind, since } = wolf.event, age = now - since;
      if (kind !== "grinch" && age > LONGEST) skipped.set(kind, now + 60 * MINUTE);
      const more = wanted.find((entry) => !skipped.has(entry.kind) && entry.at - now <= stay(entry.kind));
      if (ports.held()) note = "A fighter is paused, so the Trio stays until you let him go on";
      else if (!more && age > SHORTEST && (!working(now) || age > 10 * MINUTE && !(now - ports.leader()?.updatedAt < 10 * MINUTE))) swap = null;
      else note = more ? `${EVENTS[more.kind]}${more.at <= now ? " is up" : ` is due in ${Math.ceil((more.at - now) / MINUTE)} min`}` : "Finishing up";
    }
    if (swap !== undefined) {
      ports.log(swap ? `Lone Wolf: the Trio comes in for ${EVENTS[swap]}` : `Lone Wolf: ${wolf.name} goes on alone`);
      try {
        const done = await ports.swap(swap);
        if (done !== false) {
          remember(swap ? `Swap: ${wolf.name} logs out, the Trio logs in for ${EVENTS[swap]}` : `Swap: the Trio logs out, ${wolf.name} logs in and goes on alone`, now);
          if (!swap) history[0].back = true;
          arriving = { at: clock() };
        }
      } catch (error) {
        remember(`The swap failed: ${error.message}. Trying again.`, now);
        throw error;
      }
    }
    followArrival(clock());
    const trouble = /paused|nobody/.test(note) ? note : "";
    if (trouble && trouble !== noted) remember(trouble, now);
    noted = trouble;
    const seen = record(next, now), text = JSON.stringify(seen);
    if (text !== shown) { shown = text; ports.publish(seen); }
  }

  return async function tick() {
    if (busy) return;
    busy = true;
    try { await step(); } finally { busy = false; }
  };
}

module.exports = { createWolfSchedule, upcoming, noteGrinches, hunts, EVENTS };
