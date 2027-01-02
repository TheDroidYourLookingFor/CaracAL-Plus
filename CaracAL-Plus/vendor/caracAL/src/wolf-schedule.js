"use strict";

const MINUTE = 60000;
const EVENTS = { grinch: "Grinch", snowman: "Snowman", rudolph: "Rudolph", icegolem: "Ice Golem", franky: "Franky", crabxx: "Giga Crab",
  cave: "Cave of Many Dreams", witchcipher: "Witch's Cipher", goobrawl: "Goo Brawl", abtesting: "A/B Testing",
  wabbit: "Wabbit", pinkgoo: "Love Goo", mrpumpkin: "Mr. Pumpkin", mrgreen: "Mr. Green", slenderman: "Slenderman", dragold: "Dragold", tiger: "Tiger" };
const SEASONAL = ["wabbit", "pinkgoo", "mrpumpkin", "mrgreen", "slenderman", "dragold", "tiger"];
const JOINED = ["snowman", "rudolph", "wabbit", "pinkgoo", "goobrawl", "abtesting"];
const HOME_ONLY = ["cave", "witchcipher", "goobrawl", "abtesting"];
const SCOPES = ["home", "all_pve", "all_pvp", "custom"];
const LEAD = { grinch: 20, cave: 0, snowman: -3, rudolph: 3 };
const CAVE_BEFORE_GRINCH = 45 * MINUTE;
const RAIDS = ["franky", "icegolem", "crabxx"];
const DAY = 24 * 60 * MINUTE;
const FIGHT = 6 * MINUTE;
const JOIN_LIMIT = 90000;
const LONGEST = 45 * MINUTE;
const SHORTEST = 3 * MINUTE;

const clamp = (value, least, most, otherwise) => Number.isFinite(value) ? Math.max(least, Math.min(most, Math.round(value))) : otherwise;

/** The saved schedule with everything it lacks filled in. Without one, the ticked events of older versions are taken over. */
function wolfRules(saved, ticked = ["grinch", "cave"]) {
  const given = saved && typeof saved === "object" ? saved : {}, rules = {};
  for (const kind of Object.keys(EVENTS)) {
    const rule = given.rules?.[kind] || {}, home = HOME_ONLY.includes(kind);
    rules[kind] = { on: typeof rule.on === "boolean" ? rule.on : ticked.includes(kind),
      scope: home ? "home" : SCOPES.includes(rule.scope) ? rule.scope : kind === "grinch" ? "all_pve" : "home",
      servers: home || !Array.isArray(rule.servers) ? [] : [...new Set(rule.servers.map(String))].filter((realm) => /^[A-Z]{2,8}[A-Z0-9]{1,8}$/i.test(realm)).slice(0, 30),
      lead: clamp(rule.lead, -5, 30, LEAD[kind] ?? 6) };
  }
  return { paused: given.paused === true, stayGapMin: clamp(given.stayGapMin, 5, 60, 5), respectTrio: given.respectTrio !== false, autoReturn: given.autoReturn !== false, rules };
}

/** The schedule after a change from the window: only what the change names is different. */
function changeRules(schedule, change) {
  const rules = Object.fromEntries(Object.entries(schedule.rules).map(([kind, rule]) => [kind, { ...rule, ...(change?.rules && Object.hasOwn(change.rules, kind) ? change.rules[kind] : {}) }]));
  return wolfRules({ ...schedule, ...change, rules });
}

/** Whether a rule wants the boss on this server. */
function inScope(rule, realm, home) {
  if (rule.scope === "home") return realm === home;
  if (rule.scope === "custom") return rule.servers.includes(realm);
  return rule.scope === "all_pvp" || !/PVP$/i.test(realm);
}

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

/** The same for the other bosses on other servers. */
function noteSpawns(others, rows, now) {
  for (const row of rows) if (row.type !== "grinch" && row.respawn && EVENTS[row.type]) others.set(row.type + "@" + row.region + row.id, { kind: row.type, realm: row.region + row.id, at: row.respawn });
  for (const [key, { at }] of others) if (at < now - 2 * MINUTE) others.delete(key);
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

/** Everything known for the next 24 hours that the rules allow by server, the soonest first. What is running counts as due now. */
function upcoming({ rows = [], known = new Map(), others = new Map(), realms = [], home, leader, visit, now, schedule = wolfRules() }) {
  const found = [], options = leader?.sessionOptions || {}, here = realms.find((report) => report.realm === home);
  const add = (kind, at, place) => {
    if (!EVENTS[kind] || at > now + DAY || !inScope(schedule.rules[kind], place, home)) return;
    const same = found.find((entry) => entry.kind === kind && entry.place === place && Math.abs(entry.at - at) < 10 * MINUTE);
    if (!same) found.push({ kind, at, place });
    else if (at < same.at) same.at = at;
  };
  const grinch = (realm) => realm === home || options.grinchHop !== false && (options.bossPvpServers === true || !/PVP$/i.test(realm));
  for (const [realm, at] of known) if (grinch(realm)) add("grinch", Math.max(at, now), realm);
  for (const { kind, realm, at } of others.values()) if (realm !== home || !here) add(kind, Math.max(at, now), realm);
  for (const row of rows) {
    const realm = row.region + row.id;
    if (row.live && now - row.seen < 150000 && (row.type === "grinch" ? grinch(realm) : realm !== home || !here)) add(row.type, now, realm);
  }
  for (const boss of here?.bosses || []) {
    if (boss.live) add(boss.id, now, home);
    else if (boss.next > now - MINUTE) add(boss.id, Math.max(boss.next, now), home);
  }
  for (const entry of here?.calendar || []) {
    if (!entry.live) add(entry.event, Math.max(entry.at, now), home);
    else if (entry.event !== "abtesting" || now - entry.at < JOIN_LIMIT) add(entry.event, now, home);
  }
  const cave = caveStart({ visit, known: new Map([...known].filter(([realm]) => grinch(realm))), leader, home, now });
  if (cave !== null) add("cave", cave, visit.home || home);
  return found.sort((left, right) => left.at - right.at);
}

/**
 * Brings the Trio in for the ticked events while one fighter plays as a Lone Wolf, and lets him go on when they are over.
 * `ports`: wolf() {name, event}, active(name), held(), leader(), states(), home(), trip(), radar(), realms(), visit(), schedule(), swap(kind or null, realm), publish(record), log(text),
 * missing() the characters that should be in the game and are not, history() what was logged before a restart.
 */
function createWolfSchedule(ports, clock = Date.now) {
  const known = new Map(), others = new Map(), skipped = new Map(), waiting = new Map(), appeared = new Map(), servers = new Set(), idOf = ({ kind, place }) => kind + "@" + place;
  const started = clock();
  let failures = 0, retryAt = 0;
  let busy = false, again = false, shown = "", note = "", noted = "", arriving = null, asked = null;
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

  function record(next, now, schedule) {
    const wolf = ports.wolf(), leader = ports.leader(), first = new Map(), shown = (at) => at <= now ? 0 : Math.round(at / 10000) * 10000;
    for (const entry of next) if (!first.has(entry.kind)) first.set(entry.kind, entry);
    const { rules, ...choices } = schedule, wants = ({ kind }) => rules[kind].on && (!schedule.respectTrio || hunts(kind, leader));
    return { name: wolf?.name || null, event: wolf?.event?.kind || null, place: wolf?.event?.place || null, ...ports.roles?.(), note, since: Math.max(started, wolf?.event?.since || history.find((entry) => entry.back)?.at || 0), log: history.map(({ at, text }) => ({ at, text })),
      home: ports.home(), servers: [...servers].sort(), ...choices,
      events: Object.entries(EVENTS).filter(([kind]) => !SEASONAL.includes(kind) || first.has(kind)).map(([kind, name]) => ({ kind, name, group: HOME_ONLY.includes(kind) ? "event" : "boss", ...rules[kind],
        hunted: hunts(kind, leader), at: first.has(kind) ? shown(first.get(kind).at) : null, place: first.get(kind)?.place || null })),
      timeline: next.filter((entry) => wants(entry) && !skipped.has(idOf(entry))).slice(0, 25).map((entry) => ({ kind: entry.kind, name: EVENTS[entry.kind], place: entry.place, at: shown(entry.at), lead: rules[entry.kind].lead })) };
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
    const rows = await ports.radar().catch(() => []);
    const now = clock(), wolf = ports.wolf(), leader = ports.leader(), home = ports.home(), schedule = ports.schedule(), realms = ports.realms();
    noteGrinches(known, rows, now);
    noteSpawns(others, rows, now);
    for (const row of rows) servers.add(row.region + row.id);
    for (const report of realms) servers.add(report.realm);
    if (home) servers.add(home);
    const next = upcoming({ rows, known, others, realms, home, leader, visit: ports.visit?.(), now, schedule });
    for (const [id, until] of skipped) if (until < now) skipped.delete(id);
    for (const entry of next) {
      const id = idOf(entry);
      if (!wolf?.event || entry.at > now) waiting.delete(id);
      else if (!waiting.has(id)) waiting.set(id, now);
      else if (entry.kind !== "grinch" && now - waiting.get(id) > 60 * MINUTE) skipped.set(id, now + 60 * MINUTE);
    }
    for (const entry of next) if (entry.at <= now && !appeared.has(idOf(entry))) appeared.set(idOf(entry), now);
    for (const id of appeared.keys()) if (!next.some((entry) => entry.at <= now && idOf(entry) === id)) appeared.delete(id);
    const swapIn = (entry) => (schedule.rules[entry.kind].lead < 0 && appeared.get(idOf(entry)) || entry.at) - schedule.rules[entry.kind].lead * MINUTE, standAt = ({ kind, place }) => kind === "grinch" || HOME_ONLY.includes(kind) ? home : place;
    const wanted = next.filter(({ kind }) => schedule.rules[kind].on && (!schedule.respectTrio || hunts(kind, leader)));
    const open = () => wanted.filter((entry) => !skipped.has(idOf(entry))).sort((left, right) => (swapIn(right) <= now && right.kind === "grinch") - (swapIn(left) <= now && left.kind === "grinch") || Math.max(now, swapIn(left)) - Math.max(now, swapIn(right)));
    const manual = asked;
    let swap, place;
    asked = null;
    note = "";
    if (wolf && !wolf.event) {
      const due = manual === "trio" ? { kind: "manual" } : open().find((entry) => swapIn(entry) <= now);
      if (due && !ports.active(wolf.name)) note = `${wolf.name} is paused or stopped, so nobody is swapped`;
      else if (due && !ports.team()) note = "The team has nobody else to swap in";
      else if (schedule.paused && !manual) note = "The schedule is paused";
      else if (due) { swap = due.kind; place = manual ? home : standAt(due); }
    } else if (wolf) {
      const { kind, since } = wolf.event, age = now - since, stands = wolf.event.place || home;
      if (manual === "wolf") {
        for (const entry of wanted) if (swapIn(entry) <= now) skipped.set(idOf(entry), Math.max(now, entry.at) + 60 * MINUTE);
        swap = null;
      } else {
        if (kind !== "grinch" && kind !== "manual" && age > LONGEST) for (const entry of wanted) if (entry.kind === kind && entry.at <= now) skipped.set(idOf(entry), now + 60 * MINUTE);
        const more = open().find((entry) => swapIn(entry) - now <= schedule.stayGapMin * MINUTE), idle = !working(now);
        const elsewhere = more && standAt(more) !== stands && swapIn(more) <= now && (idle || more.kind === "grinch" && more.at - now < 12 * MINUTE);
        if (ports.held()) note = "A fighter is paused, so the Trio stays until you let him go on";
        else if (schedule.paused) note = "The Trio is held, so it stays until you let it go";
        else if (elsewhere) { swap = more.kind; place = standAt(more); }
        else if (more) note = `${EVENTS[more.kind]}${more.at <= now ? " is up" : ` is due in ${Math.ceil((more.at - now) / MINUTE)} min`}`;
        else if (kind === "manual") note = "You swapped the Trio in, so it stays until you send it back";
        else if (!schedule.autoReturn) note = "Auto-return is off, so the Trio stays until you send it back";
        else if (age > SHORTEST && (idle || age > 10 * MINUTE && !(now - ports.leader()?.updatedAt < 10 * MINUTE))) swap = null;
        else note = "Finishing up";
      }
    }
    if (manual) retryAt = 0;
    if (swap !== undefined && now < retryAt) {
      note = `The last swap failed, next try in ${Math.ceil((retryAt - now) / MINUTE)} min`;
      swap = undefined;
    }
    if (swap !== undefined) {
      const moves = Boolean(swap && wolf.event), why = swap === "manual" ? "because you asked" : swap ? `for ${EVENTS[swap]}` : "", where = place && place !== home ? ` on ${place.replace(/^(US|EU|ASIA)(?=.)/, "$1 ")}` : "";
      ports.log(moves ? `Lone Wolf: the Trio moves ${why}` : swap ? `Lone Wolf: the Trio comes in ${why}` : `Lone Wolf: ${wolf.name} goes on alone`);
      try {
        const done = await ports.swap(swap, place);
        failures = 0;
        if (done !== false) {
          remember(moves ? `The Trio changes to ${place.replace(/^(US|EU|ASIA)(?=.)/, "$1 ")} ${why}` : swap ? `Swap: ${wolf.name} logs out, the Trio logs in ${why}${where}` : `Swap: the Trio logs out, ${wolf.name} logs in and goes on alone`, now);
          if (!swap) history[0].back = true;
          arriving = { at: clock() };
        }
      } catch (error) {
        const pause = Math.min(15, 2 ** failures++);
        retryAt = clock() + pause * MINUTE;
        remember(`The swap failed: ${error.message}. Trying again in ${pause} min.`, now);
        throw error;
      }
    }
    followArrival(clock());
    const trouble = /paused|nobody/.test(note) ? note : "";
    if (trouble && trouble !== noted) remember(trouble, now);
    noted = trouble;
    const seen = record(next, now, schedule), text = JSON.stringify(seen);
    if (text !== shown) { shown = text; ports.publish(seen); }
  }

  /** `wish` is "trio" or "wolf" for a swap by hand; it is done at the next free moment. A call while one runs makes it look once more afterwards. */
  async function tick(wish) {
    if (wish) asked = wish;
    again = busy;
    if (busy) return;
    busy = true;
    try {
      do {
        again = false;
        await step();
      } while (asked || again);
    } finally { busy = false; }
  }

  return tick;
}

/** A swap that a restart cut off: switches on those who were to play after it, and the others off. */
function finishSwap(settings) {
  const wolf = settings.lone_wolf, half = wolf?.swapping;
  if (!half) return settings;
  delete wolf.swapping;
  if (!Array.isArray(half.crew) || !half.crew.length) return settings;
  if (half.event) wolf.event = half.event;
  else delete wolf.event;
  if (half.members?.length) wolf.members = half.members;
  for (const name of half.realm ? [half.merchant, ...half.crew] : []) if (settings.characters[name]) settings.characters[name].realm = half.realm;
  for (const name of new Set([...wolf.members, ...half.others || [], ...half.crew])) {
    const saved = settings.characters[name], plays = half.crew.includes(name);
    if (saved) Object.assign(saved, { enabled: plays, stopped: !plays }, plays && { paused: false });
  }
  return settings;
}

module.exports = { createWolfSchedule, finishSwap, wolfRules, changeRules, upcoming, noteGrinches, hunts, EVENTS };
