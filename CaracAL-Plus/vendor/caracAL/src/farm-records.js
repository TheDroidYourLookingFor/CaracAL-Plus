"use strict";

const DAY = 86400000;
const POINTS = 300;
const FRESH = 120000;
const SAMPLE = 30000;
const LOG_LIMIT = 500;
const HOUR = 3600000;
const HOURS = 48;
const HOURS_EVERY = 300000;
const PONTY = { entries: 300, chars: 200000 };
const LOGS = { trio: ".TrioBase.activityLog", merchant: ".MerchantActivityLog.entries" };
const ITEM = /^(?!__proto__$|constructor$|prototype$)[A-Za-z0-9_-]{1,100}$/;
const FIGHT = ["damage", "base", "cleave", "blast", "burn", "heal", "manaSteal", "damageReturn", "reflect"];
const known = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const monthOf = (at) => new Date(at).toISOString().slice(0, 7);
const rate = (value, since, at) => (value === null || !(since > 0) || at <= since ? null : value * 3600000 / (at - since));
const plus = (left, right) => (left === null && right === null ? null : (left || 0) + (right || 0));

function parse(raw) {
  try { const value = JSON.parse(raw || "null"); return isObject(value) ? value : null; } catch { return null; }
}

/** What a counter gained since the last report of the same process. */
function growth(now, before) {
  const out = {};
  for (const [name, value] of Object.entries(isObject(now) ? now : {})) {
    const more = known(value) - known(before?.[name]);
    if (more > 0 && ITEM.test(name)) out[name] = more;
  }
  return out;
}

/** Adds counters. False when some had no room any more. */
function addAll(target, more, limit = 250) {
  let whole = true;
  for (const [name, count] of Object.entries(more)) {
    if (Object.hasOwn(target, name) || Object.keys(target).length < limit) target[name] = known(target[name]) + count;
    else whole = false;
  }
  return whole;
}

/** When a process began counting; its visit starts with that time. */
const begun = (visit) => parseInt(String(visit), 36) || 0;

/** Adds up several histories: at every time the last known value of each. Starts where all of them have one. */
function sumSeries(lists, at) {
  const tracks = lists.map((list) => list.filter((point) => point.at <= at && point.at >= at - DAY)).filter((list) => list.length);
  if (!tracks.length) return [];
  const first = Math.max(...tracks.map((list) => list[0].at)), next = tracks.map(() => 0);
  const times = [...new Set(tracks.flat().map((point) => point.at))].filter((time) => time >= first).sort((a, b) => a - b).slice(-POINTS);
  return times.map((time) => ({ at: time, value: tracks.reduce((sum, list, i) => {
    while (next[i] + 1 < list.length && list[next[i] + 1].at <= time) next[i]++;
    return sum + list[next[i]].value;
  }, 0) }));
}

/**
 * Keeps the farm records of all characters on the server: totals, histories, received items, the team's sum and the logs. The characters' processes only report what the
 * game told them (telemetry-capture.js), so it goes on without a dashboard or the Merchant. The records have the form the scripts used to write, and go on from their last ones.
 */
module.exports = function farmRecords({ read, write, share = write, append = () => {}, clock = Date.now }) {
  const members = new Map();
  const logs = new Map(), looks = new Map();
  let ledger = null, ledgerAt = 0, lootPrint = "", lootAt = 0;

  function series(saved) {
    return (Array.isArray(saved) ? saved : []).filter((point) => Number.isFinite(point?.at) && Number.isFinite(point.value)).map(({ at, value }) => ({ at, value })).slice(-POINTS);
  }

  function open(name, me, at) {
    const saved = parse(read(name + ".Trio.metricsData")), old = parse(read(name + ".CaracAL.Metrics.v2"))?.history || {}, farm = saved?.v === 1 ? saved : {};
    const accounting = isObject(farm.accounting) && isObject(farm.accounting.months) ? farm.accounting : { schema: "FarmMetrics.Accounting.v1", observedSince: at, partial: true, items: {}, itemsClipped: false, months: {}, seenChests: {} };
    accounting.items = isObject(accounting.items) ? accounting.items : {};
    accounting.seenChests = {};
    const own = farm.damage?.[name];
    return { visit: null, report: null, me, sampledAt: 0, hours: savedList(name + ".FarmMetrics.hours").filter((hour) => Number.isFinite(hour?.at)), hoursAt: 0,
      farm: { v: 1, name, startedAt: known(farm.startedAt) || at, startLevel: farm.startLevel ?? me.level, xpGained: known(farm.xpGained), lootGold: known(farm.lootGold), largestGoldDrop: known(farm.largestGoldDrop),
        kills: known(farm.kills), mobKills: isObject(farm.mobKills) ? farm.mobKills : {}, itemCounts: accounting.items, accounting, coop: null, session: farm.session,
        damage: { [name]: { since: known(own?.since) || at, ...Object.fromEntries(FIGHT.map((field) => [field, known(own?.[field])])) } },
        history: Object.fromEntries(["gold", "xp", "kills"].map((field) => [field, Array.isArray(farm.history?.[field]) ? farm.history[field] : []])) },
      history: { xp: series(old.xp), gold: series(old.gold), sessionGold: series(old.sessionGold), dps: series(old.dps), kills: series(old.kills), items: Array.isArray(old.items) ? old.items.slice(-POINTS) : [] } };
  }

  function savedList(key) {
    try { const list = JSON.parse(read(key) || "[]"); return Array.isArray(list) ? list : []; } catch { return []; }
  }

  /** Puts new events in front of the saved ones of a character. */
  function note(key, events, limit) {
    write(key, JSON.stringify([...events].reverse().concat(savedList(key)).slice(0, limit)));
  }

  /** What he did in each of the last 48 hours, and how long his attack was in use or waited for what; for the Merchant how long he worked, and on what. It only holds measured time: hours without him have no line. */
  function hourly(name, member, report, before, more) {
    const at = Math.floor(report.at / HOUR) * HOUR, ms = Math.max(0, known(report.time?.ms) - known(before?.time?.ms));
    let hour = member.hours[member.hours.length - 1];
    if (hour?.at !== at) {
      if (!ms) return;
      member.hours.push(hour = { at, ms: 0, used: 0, lost: {} });
      member.hours = member.hours.filter((old) => old.at > at - HOURS * HOUR);
      member.hoursAt = 0;
    }
    hour.ms += ms;
    hour.used += Math.max(0, known(report.time?.used) - known(before?.time?.used));
    for (const [why, total] of Object.entries(report.time?.lost || {})) {
      const lost = known(total) - known(before?.time?.lost?.[why]);
      if (lost > 0 && why.length < 30) hour.lost[why] = known(hour.lost[why]) + lost;
    }
    for (const field of ["damage", "heal", "xp", "gold", "kills", "deaths"]) hour[field] = known(hour[field]) + more(field);
    if (report.at - member.hoursAt >= HOURS_EVERY) saveHours(name, member, report.at);
  }

  function saveHours(name, member, at) {
    member.hoursAt = at;
    if (member.hours.length) write(name + ".FarmMetrics.hours", JSON.stringify(member.hours));
  }

  function month(months, at) {
    const id = monthOf(at), share = months[id] ??= { gold: 0, items: {}, itemCount: 0, observedSince: at, partial: true, itemsClipped: false };
    for (const past of Object.keys(months).sort().slice(0, -3)) delete months[past];
    return share;
  }

  function sharedLedger() {
    if (ledger) return ledger;
    const saved = parse(read("CaracAL.LootLedger.v1"));
    return ledger = { schema: "CaracAL.LootLedger.v1", months: isObject(saved?.months) ? saved.months : {}, members: {} };
  }

  /**
   * A report holds everything since its process started, so one that comes late or twice, or from a process that was replaced, adds nothing. When somebody clears
   * a fighter's totals they start at zero, but what this process had already counted is not counted again. The Merchant's farming is not counted, as before.
   */
  function learn(name, report) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(name) || !report?.visit || !isObject(report.me)) return false;
    let member = members.get(name);
    if (member && begun(report.visit) < begun(member.visit)) return false;
    if (!member || read(name + ".Trio.metricsData") === undefined && member.saved) {
      const last = member;
      members.set(name, member = open(name, report.me, report.at));
      if (last) Object.assign(member, { visit: last.visit, report: last.report });
    }
    const before = member.visit === report.visit ? member.report : null;
    if (before && report.at <= before.at) return false;
    Object.assign(member, { visit: report.visit, report, me: report.me, changed: true });
    if (report.died?.length) note(name + ".FarmMetrics.deaths", report.died, 40);
    if (report.close?.length) note(name + ".FarmMetrics.close", report.close, 20);
    const more = (field) => Math.max(0, known(report[field]) - known(before?.[field]));
    hourly(name, member, report, before, more);
    if (report.me.ctype === "merchant") return true;
    const { farm } = member, gold = more("gold"), items = growth(report.items, before?.items), fight = farm.damage[name];
    farm.xpGained += more("xp");
    farm.lootGold += gold;
    farm.kills += more("kills");
    farm.largestGoldDrop = Math.max(farm.largestGoldDrop, known(report.largestGold));
    farm.coop = report.coop || null;
    addAll(farm.mobKills, growth(report.mobs, before?.mobs));
    if (!addAll(farm.accounting.items, items)) farm.accounting.itemsClipped = true;
    for (const field of FIGHT) fight[field] += more(field);
    for (const share of [month(farm.accounting.months, report.at), month(sharedLedger().months, report.at)]) {
      share.gold = known(share.gold) + gold;
      share.items ??= {};
      if (!addAll(share.items, items)) share.itemsClipped = true;
      share.itemCount = known(share.itemCount) + Object.values(items).reduce((sum, count) => sum + count, 0);
    }
    for (const drop of report.loot || []) member.history.items.push({ at: drop.at, item: drop.item, quantity: drop.quantity, source: "CaracAL+", characterName: name, monster: null, receiptId: drop.receipt || null });
    if (member.history.items.length > POINTS) member.history.items.splice(0, member.history.items.length - POINTS);
    return true;
  }

  function sample(member, at, values) {
    if (at - member.sampledAt < SAMPLE) return;
    member.sampledAt = at;
    for (const [field, value] of Object.entries(values)) {
      const list = member.history[field];
      if (value !== null) list.push({ at, value });
      while (list.length > POINTS || list[0]?.at < at - DAY) list.shift();
    }
    while (member.history.items[0]?.at < at - DAY) member.history.items.shift();
    for (const [field, value] of [["gold", member.farm.lootGold], ["xp", member.farm.xpGained], ["kills", member.farm.kills]]) {
      const list = member.farm.history[field];
      list.push([at, value]);
      if (list.length > 120) list.splice(0, list.length - 120);
    }
  }

  function record(name, member, dashboard, at) {
    const { farm, me } = member, merchant = me.ctype === "merchant", fight = farm.damage[name];
    const banked = merchant && Number.isFinite(dashboard.economy?.goldBanked) ? dashboard.economy.goldBanked : null, since = merchant ? dashboard.sessionStartedAt : farm.startedAt;
    const gold = merchant ? null : farm.lootGold, xp = merchant ? null : farm.xpGained, kills = merchant ? null : farm.kills;
    const goldPerHour = rate(gold, since, at), dps = merchant || at <= fight.since ? null : (fight.damage + fight.damageReturn + fight.reflect) * 1000 / (at - fight.since);
    const sessionGold = plus(gold, banked), share = farm.accounting.months[monthOf(at)];
    sample(member, at, { xp, gold, sessionGold, dps, kills });
    return { schema: "CaracAL.Metrics.v2", version: 2, characterName: name, sessionId: dashboard.sessionId, sessionStartedAt: dashboard.sessionStartedAt, startedAt: since, updatedAt: at,
      source: { character: name, module: "CaracAL+", area: "farm-records" }, xpEarned: xp, xpPerHour: rate(xp, since, at), lootGold: gold, goldBanked: banked, sessionGold, goldEarned: gold, goldPerHour,
      sessionGoldPerHour: plus(goldPerHour, rate(banked, dashboard.sessionStartedAt, at)), dps, kills, killsByMonster: merchant ? null : farm.mobKills, damage: merchant ? null : fight.damage,
      itemTotals: merchant ? null : farm.accounting.items, accountingMonthly: merchant || !share ? null : { month: monthOf(at), ...share, partial: true, complete: false }, history: member.history, historySampleAt: member.sampledAt,
      unavailableReason: null };
  }

  /** The sum of the fighters that play together on one server, and what the Merchant banked when he is there too. While he looks at other servers it goes on without him. */
  function team(rows, at) {
    const home = (rows.find((row) => row.metrics && !row.merchant) || rows.find((row) => row.metrics))?.realm, counted = rows.filter((row) => row.metrics && row.realm === home).map((row) => row.metrics);
    const sum = (field) => counted.reduce((total, metrics) => plus(total, metrics[field] ?? null), null), maps = (field) => { const total = {}; for (const metrics of counted) addAll(total, metrics[field] || {}, 500); return total; };
    const lead = rows.find((row) => row.merchant && row.metrics)?.metrics || counted[0], itemTotals = maps("itemTotals"), history = (field) => sumSeries(counted.map((metrics) => metrics.history[field]), at);
    return { schema: "CaracAL.TrioMetrics.v2", version: 2, updatedAt: at, sessionId: lead?.sessionId ?? null, sessionStartedAt: lead?.sessionStartedAt ?? null, source: { character: null, module: "CaracAL+", area: "farm-records" },
      members: Object.fromEntries(rows.map((row) => [row.name, { included: counted.includes(row.metrics), unavailableReason: counted.includes(row.metrics) ? null : row.metrics ? "On another server." : "Not playing." }])),
      onlineCount: counted.length, activeCount: rows.filter((row) => counted.includes(row.metrics) && row.active).length, goldRates: Object.fromEntries(rows.filter((row) => row.metrics?.goldPerHour != null).map((row) => [row.name, Math.round(row.metrics.goldPerHour)])),
      ...Object.fromEntries(["xpEarned", "xpPerHour", "goldEarned", "goldPerHour", "goldBanked", "sessionGold", "sessionGoldPerHour", "kills", "dps"].map((field) => [field, sum(field)])),
      killsByMonster: maps("killsByMonster"), itemTotals: Object.keys(itemTotals).length ? itemTotals : null,
      history: { xp: history("xp"), gold: history("gold"), dps: history("dps"), kills: history("kills"), items: counted.flatMap((metrics) => metrics.history.items).sort((a, b) => a.at - b.at).slice(-POINTS) },
      unavailableReason: counted.length ? null : "Nobody is playing." };
  }

  /** This month's income is saved once a minute and at the end. */
  function saveLedger() {
    if (!ledger) return;
    ledger.updatedAt = ledgerAt = clock();
    write("CaracAL.LootLedger.v1", JSON.stringify(ledger));
  }

  /** Written when something in it changed, or every 45 seconds to show that it is current. */
  function publishLoot(all, at) {
    const share = month(sharedLedger().months, at), events = all.history.items, print = JSON.stringify([all.goldEarned, all.goldBanked, all.itemTotals, events.length, events.at(-1)]);
    if (print === lootPrint && at - lootAt < 45000) return;
    [lootPrint, lootAt] = [print, at];
    if (at - ledgerAt >= 60000) saveLedger();
    write("CaracAL.Loot.v2", JSON.stringify({ schema: "CaracAL.Loot.v2", version: 2, updatedAt: at, source: "CaracAL+", sourceDescription: "Loot the game server gave to the characters.",
      totals: { gold: all.goldEarned, goldBanked: all.goldBanked, sessionGold: all.sessionGold, items: all.itemTotals }, events, monthly: { month: monthOf(at), ...share, itemsAvailable: true, partial: true, complete: false }, unavailableReason: null }));
  }

  /** The totals of every fighter who gained something, whether his dashboard record is there or not. Also at the end, so that a stop loses nothing. */
  function saveTotals(ending = true) {
    for (const [name, member] of members) {
      const { me, report } = member;
      if (ending && member.changed) saveHours(name, member, report.at);
      if (!member.changed || me.ctype === "merchant") continue;
      write(name + ".Trio.metricsData", JSON.stringify({ ...member.farm, role: me.ctype, mode: "headless", updatedAt: report.at, map: me.map, level: me.level, xp: me.xp, maxXp: me.maxXp, gold: me.gold }));
      Object.assign(member, { changed: false, saved: true });
    }
  }

  /** Writes the records of everybody who plays. `roster` lists the characters with their server. One whose scripts do not report is left out. */
  function publish(roster) {
    const at = clock(), rows = [];
    for (const { name, realm, connected } of roster) {
      const member = connected && members.get(name), dashboard = member && at - member.report.at < FRESH ? parse(read(name + ".CaracAL.Dashboard.v2")) : null;
      const metrics = dashboard?.sessionId && at - dashboard.updatedAt < FRESH ? record(name, member, dashboard, at) : null;
      rows.push({ name, realm, metrics, merchant: member?.me?.ctype === "merchant", active: dashboard?.alive !== false && dashboard?.status?.paused !== true });
      if (!metrics) continue;
      write(name + ".CaracAL.Metrics.v2", JSON.stringify(metrics));
    }
    saveTotals(false);
    if (!rows.some((row) => row.metrics)) return null;
    const all = team(rows, at);
    write("CaracAL.TrioMetrics.v2", JSON.stringify(all));
    publishLoot(all, at);
    return all;
  }

  /** True when somebody else emptied or replaced a stored log. Then that counts, and the lines kept here are forgotten. */
  function changedOutside(key, book) {
    return read(key) !== book.raw;
  }

  /** One line of a script's log. The script sends only the new line, never the whole log. */
  function log(name, kind, line) {
    if (!LOGS[kind] || !line?.message) return false;
    const key = name + LOGS[kind];
    let book = logs.get(key);
    if (!book || changedOutside(key, book)) {
      const entries = (parse(read(key))?.entries || []).filter((entry) => entry?.message).slice(-LOG_LIMIT);
      logs.set(key, book = { name, entries, id: entries.reduce((max, entry) => Math.max(max, Number(entry.id) || 0), 0), changed: false, raw: read(key) });
    }
    const entry = { id: ++book.id, at: Number.isFinite(line.at) ? line.at : clock(), category: String(line.category || "system").slice(0, 40), message: String(line.message).slice(0, 2000), level: String(line.level || "info").slice(0, 20) };
    book.entries.push(entry);
    if (book.entries.length > LOG_LIMIT) book.entries.splice(0, book.entries.length - LOG_LIMIT);
    book.changed = true;
    append(name, { message: entry.message, time: new Date(entry.at).toISOString() });
    return true;
  }

  const effect = (run) => ["error", "interrupted"].includes(run.outcome) || run.bought?.length || run.failed?.length || run.bank?.withdrew > 0;

  /** One look at Ponty's list, or a line about the round over the servers. The merchant sends only the new entry. */
  function ponty(name, entry) {
    if (!isObject(entry) || !["run", "event"].includes(entry.kind) || !Number.isFinite(entry.at)) return false;
    if (!looks.has(name)) looks.set(name, []);
    looks.get(name).push(entry);
    return true;
  }

  /** What the looks since the beginning of a round did, for the line at its end. */
  function roundTotals(entries, since) {
    const runs = entries.filter((entry) => entry.kind === "run" && (entry.lastAt ?? entry.at) >= since - 1000), many = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;
    const servers = new Set(runs.map((run) => run.server).filter(Boolean)).size, bought = runs.flatMap((run) => run.bought || []), gold = bought.reduce((sum, item) => sum + known(Number(item.price)), 0);
    const problems = runs.filter((run) => ["error", "interrupted"].includes(run.outcome) || run.failed?.length).length;
    return { problems, text: `${many(servers, "server")} checked, ${many(bought.length, "listing")} bought for ${gold.toLocaleString("en-US")} gold${problems ? `, ${many(problems, "check")} with errors` : ""}.` };
  }

  /** Looks without a purchase that found the same as the one before are counted there instead of filling the log. */
  function saveLooks() {
    for (const [name, fresh] of looks) {
      const key = name + ".MerchantPontyLog.entries", saved = parse(read(key));
      let entries = saved?.version === 1 && Array.isArray(saved.entries) ? saved.entries : [];
      for (const { since, ...entry } of fresh) {
        const last = entries.at(-1);
        if (entry.kind === "event" && Number.isFinite(since)) {
          const { problems, text } = roundTotals(entries, since);
          Object.assign(entry, { text: `${String(entry.text).replace(/\.$/, "")}: ${text}` }, problems && { level: "warning" });
        }
        if (entry.kind === "run" && last?.kind === "run" && last.sig === entry.sig && !effect(last) && !effect(entry)) {
          Object.assign(last, { count: (Number(last.count) || 1) + 1, lastAt: entry.end, end: entry.end, listings: entry.listings }, entry.goldAfter === undefined ? {} : { goldAfter: entry.goldAfter });
        } else entries.push(entry);
      }
      entries = entries.slice(-PONTY.entries);
      while (entries.length > 1 && JSON.stringify(entries).length > PONTY.chars) entries = entries.slice(Math.ceil(entries.length / 10));
      write(key, JSON.stringify({ version: 1, entries }));
    }
    looks.clear();
  }

  /** The logs in the store, for the dashboards. */
  function saveLogs() {
    saveLooks();
    for (const [key, book] of logs) {
      if (changedOutside(key, book)) {
        logs.delete(key);
        book.entries = parse(read(key))?.entries || [];
      } else if (!book.changed) continue;
      else {
        book.changed = false;
        book.raw = JSON.stringify({ version: 1, entries: book.entries });
        write(key, book.raw);
      }
      const events = book.entries.slice(-25).map((entry) => {
        const outcome = /^\[(bank|loot|courier|craft|upgrade)\]\[(success|error|no-op|warning)\]/.exec(entry.message);
        return { id: String(entry.id), at: entry.at, type: entry.category, message: entry.message, job: outcome?.[1] || null, outcome: outcome?.[2] || null, level: entry.level, map: null, x: null, y: null, target: null, details: entry };
      });
      write(book.name + ".CaracAL.Activity.v1", JSON.stringify({ schema: "CaracAL.Activity.v1", version: 1, characterName: book.name, updatedAt: clock(), source: { character: book.name, module: "CaracAL+", area: "farm-records" }, events, unavailableReason: null }));
    }
  }

  /** The bank as somebody of the account just saw it. Nobody else can change it, so it stays right until the next visit. The Merchant plans with the second record. */
  function bank(name, seen) {
    if (!Array.isArray(seen?.tabs) || !seen.tabs.length) return;
    const at = clock(), tabs = seen.tabs, count = (field) => tabs.reduce((sum, tab) => sum + tab[field], 0);
    write("CaracAL.Bank.v2", JSON.stringify({ schema: "CaracAL.Bank.v2", version: 2, source: name, updatedAt: at, sourceDescription: `Seen by ${name} in the bank.`, sourceObservedAt: at, available: true,
      accountGold: seen.gold, capacity: count("capacity"), used: count("used"), tabs, unavailableReason: null }));
    if (isObject(seen.raw)) share("MerchantBankUI.BankSnapshot.v1", JSON.stringify({ ...seen.raw, __refresh: { status: "ready", seenAt: at, error: null } }));
  }

  /** What a character's process read from the game client. A closed stand shows no listings, although they are kept, so the last known ones stay. */
  function character(name, records) {
    for (const [kind, record] of Object.entries(records)) {
      if (!/^(?:Dashboard\.v2|(?:Stand|Market|Mail|Tracktrix|Exchange)\.v1)$/.test(kind) || !isObject(record)) continue;
      if (kind === "Stand.v1" && !record.open && !record.listings?.length) record.listings = parse(read("CaracAL.Stand.v1"))?.listings || [];
      write((kind === "Dashboard.v2" ? name + "." : "") + "CaracAL." + kind, JSON.stringify(record));
    }
  }

  return { learn, publish, log, ponty, saveLogs, saveLedger, saveTotals, bank, character };
};
