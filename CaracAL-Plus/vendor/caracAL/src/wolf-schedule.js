"use strict";

const MINUTE = 60000;
const EVENTS = { grinch: "Grinch", snowman: "Snowman", rudolph: "Rudolph", icegolem: "Ice Golem", franky: "Franky", crabxx: "Giga Crab",
  witchcipher: "Witch's Cipher", goobrawl: "Goo Brawl", abtesting: "A/B Testing",
  wabbit: "Wabbit", pinkgoo: "Love Goo", mrpumpkin: "Mr. Pumpkin", mrgreen: "Mr. Green", slenderman: "Slenderman", dragold: "Dragold", tiger: "Tiger" };
const SEASONAL = ["wabbit", "pinkgoo", "mrpumpkin", "mrgreen", "slenderman", "dragold", "tiger"];
const JOINED = ["snowman", "rudolph", "wabbit", "pinkgoo", "goobrawl", "abtesting"];
const LEAD = { grinch: 20 * MINUTE };
const LEAD_HOME = 6 * MINUTE;
const STAY = { grinch: 35 * MINUTE };
const STAY_HOME = 16 * MINUTE;
const FIGHT = 6 * MINUTE;
const JOIN_LIMIT = 90000;
const LONGEST = 45 * MINUTE;
const SHORTEST = 3 * MINUTE;

const lead = (kind) => LEAD[kind] || LEAD_HOME;
const stay = (kind) => STAY[kind] || STAY_HOME;

/** Whether the Trio goes to this event by its own settings: a swap for one it ignores would only cost the bonus. */
function hunts(kind, leader) {
  const options = leader?.sessionOptions || {}, ticked = leader?.interruptBossTypes || {};
  if (kind === "grinch") return ticked.grinch === true;
  if (options.joinLiveEvents === false) return false;
  if (kind === "witchcipher") return options.witchCipher !== false;
  return JOINED.includes(kind) || ticked[kind] === true;
}

/** Remembers when the Grinch is due: the list drops a server the moment he appears there. */
function noteGrinches(known, rows, now) {
  for (const row of rows) if (row.type === "grinch" && row.respawn) known.set(row.region + row.id, row.respawn);
  for (const [realm, at] of known) if (at < now - FIGHT) known.delete(realm);
}

/** The next time of every kind, the soonest first. What is running counts as due now. */
function upcoming({ rows = [], known = new Map(), realms = [], home, leader, now }) {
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
  return [...found.values()].sort((left, right) => left.at - right.at);
}

/**
 * Brings the Trio in for the ticked events while one fighter plays as a Lone Wolf, and lets him go on when they are over.
 * `ports`: wolf() {name, event}, active(name), held(), leader(), states(), home(), trip(), radar(), realms(), picks(), swap(kind or null), publish(record), log(text).
 */
function createWolfSchedule(ports, clock = Date.now) {
  const known = new Map(), skipped = new Map();
  let busy = false, shown = "", note = "";

  function record(next, now) {
    const wolf = ports.wolf(), leader = ports.leader(), picks = ports.picks(), times = Object.fromEntries(next.map((entry) => [entry.kind, entry]));
    return { name: wolf?.name || null, event: wolf?.event?.kind || null, note, lead: LEAD_HOME / MINUTE, grinchLead: LEAD.grinch / MINUTE,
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
    const next = upcoming({ rows, known, realms: ports.realms(), home: ports.home(), leader, now });
    for (const [kind, until] of skipped) if (until < now) skipped.delete(kind);
    const wanted = next.filter(({ kind }) => picks.includes(kind) && hunts(kind, leader) && !skipped.has(kind));
    let swap;
    note = "";
    if (wolf && !wolf.event) {
      const due = wanted.find(({ kind, at }) => at - now <= lead(kind));
      if (due && !ports.active(wolf.name)) note = `${wolf.name} is paused or stopped, so nobody is swapped`;
      else if (due && !ports.team()) note = "No fighter of the team was playing before, so there is nobody to swap in";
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
      await ports.swap(swap);
    }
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
