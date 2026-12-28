"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { bossShares } = require("./ledger-watch");

const LIMIT = 40000;
const BOSSES = 1000;
const LOOT = "Loot Gold";

const JOBS = { "Lucky slot search": "Lucky Slot Search", "Upgrade goal": "Upgrade Goal", "Leo crafting": "Leo Crafting" };
const GROUPS = {
  "Weapons": ["weapon", "shield", "quiver", "source", "misc_offhand"],
  "Armor": ["helmet", "chest", "pants", "gloves", "shoes", "cape"],
  "Jewelry": ["ring", "earring", "amulet", "belt", "orb"],
  "Upgrade Scrolls": ["uscroll"], "Compound Scrolls": ["cscroll"], "Stat Scrolls": ["pscroll"], "Offerings": ["offering"],
  "Potions": ["pot"], "Elixirs": ["elixir"], "Tomes of Protection": ["tome"], "Boosters": ["booster"],
  "Tools & Stands": ["tool", "stand", "computer", "tracker", "licence"], "Cosmetics": ["cosmetics"],
  "Materials": ["material", "quest", "gem", "box", "token", "misc", "throw"],
};
const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([group, types]) => types.map((type) => [type, group])));
const OLD = new Set(["Vendor Purchases", "Vendor Sales", "Scrolls & Upgrades", "Potions & Supplies"]);
const LOCKSMITH = new Set(["locksmith_unsealed", "locksmith_unlocked", "locksmith_locked", "locksmith_sealed"]);

/** What a trade with a vendor is filed under: the job it was made for, else the kind of item. */
function vendorCategory(name, G, sold, job) {
  const group = GROUP_OF[G?.items?.[name]?.type] || "Other Items";
  return JOBS[job] || (sold ? group + " Sold" : group);
}

/** Turns one message of the game server into a movement of gold, or null. `partner` is the other player, if there is one. */
function goldEvent(kind, data, game) {
  const { character, G } = game;
  if (!character || !data || (typeof data !== "object" && kind !== "game_response")) return null;
  const entry = (income, category, gold, item, more) => Number.isFinite(gold) && gold > 0
    ? { income, category, gold: Math.round(gold), item: item?.name || null, level: Number(item?.level) || 0, q: Number(item?.q) || 1, ...more } : null;
  if (kind === "chest_opened") return entry(true, LOOT, data.gold);
  if (kind === "ui") {
    if (data.type === "+$$") {
      const sold = data.seller === character.name;
      if (!sold && data.buyer !== character.name) return null;
      const total = data.item?.price * (data.item?.q || 1);
      return entry(sold, sold ? "Market Sales" : "Market Buys", sold ? total * (1 - (Number(character.tax) || 0)) : total, data.item, { partner: sold ? data.buyer : data.seller });
    }
    if ((data.type !== "+$p" && data.type !== "+$f") || data.name !== character.name || typeof game.calculate_item_value !== "function") return null;
    return entry(false, "Ponty Purchases", game.calculate_item_value(data.item) * (G?.items?.[data.item?.name]?.cash ? 3 : 2) * (data.item?.q || 1), data.item);
  }
  if (kind === "game_log") {
    return data.phrase === "server.game_log.received_gold" && data.color === "gold" ? entry(true, "Exchange Rewards", Number(String(data.phrase_args?.amount).replace(/,/g, "")), game.caracalExchange ? { name: game.caracalExchange } : null) : null;
  }
  if (kind === "action") {
    if (character.ctype !== "merchant" || data.attacker !== (character.id ?? character.name)) return null;
    return entry(false, "Merchant Shots", data.damage * 2, { name: data.source === "snowball" ? "snowball" : character.slots?.mainhand?.name }, { mob: game.entities?.[data.target]?.mtype || null });
  }
  const response = String(data.response || (typeof data === "string" ? data : "")), job = game.caracalGoldJob;
  if (LOCKSMITH.has(response)) return entry(false, "Locksmith", 250000);
  if (response === "buy_success") return entry(false, vendorCategory(data.name, G, false, job), data.cost, data);
  if (response === "gold_received" && (data.item || data.place === "sell")) return entry(true, vendorCategory(data.item?.name, G, true, job), data.gold, data.item);
  if (response === "gold_received") return entry(true, data.name ? "From Players" : "Alchemy", data.gold, null, { partner: data.name });
  if (response === "gold_sent") return entry(false, "Sent to Players", data.gold, null, { partner: data.name });
  if (response === "mail_item_taken") return entry(true, "Mail", data.gold);
  if (response === "craft") return entry(false, JOBS[job] || "Crafting Fees", G?.craft?.[data.name]?.cost, { name: data.name });
  if (response === "dismantle") return entry(false, "Dismantling Fees", G?.dismantle?.[data.name]?.cost, { name: data.name });
  if (response === "scrollsmith_success") return entry(false, "Scrollsmith", data.gold);
  if (response === "bank_new_pack") return entry(false, "Bank Space", data.gold);
  if (data.place === "item_title" && data.changed) return entry(false, "Title Fees", data.cost);
  if (response.startsWith("donate_") && Number.isFinite(data.xprate)) return entry(false, "Donations", data.gold);
  return null;
}

/**
 * Keeps every movement of gold in one file. Equal ones close together become one line, loot one line per hour. Next to them what exchanges gave,
 * one line per hour and prize (a line without a prize counts the turn-ins and the pieces they took), and the points of everybody at every boss.
 */
function createGoldLedger(file, { saveEvery = 120000, clock = Date.now } = {}) {
  let rows = null, prizes = [], bosses = [], dirty = false, savedAt = 0;

  function load() {
    if (rows) return rows;
    rows = [];
    let text = "";
    try { text = fs.readFileSync(file, "utf8"); } catch { return rows; }
    try {
      const saved = JSON.parse(text);
      if (!Array.isArray(saved.rows)) throw new Error("no rows");
      rows = saved.rows;
      if (Array.isArray(saved.prizes)) prizes = saved.prizes;
      if (Array.isArray(saved.bosses)) bosses = saved.bosses;
    } catch { fs.renameSync(file, `${file}.damaged-${clock()}`); }
    return rows;
  }

  function save() {
    if (!dirty) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify({ version: 1, rows, prizes, bosses }), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
    dirty = false;
    savedAt = clock();
  }

  function add(name, entry, own = []) {
    if (!name || !entry || !(entry.gold > 0) || own.includes(entry.partner)) return;
    const at = clock(), loot = entry.category === LOOT;
    load();
    for (let i = rows.length - 1, seen = 0; i >= 0 && seen < 60; i--, seen++) {
      const row = rows[i];
      if (row.name !== name || row.category !== entry.category || row.income !== entry.income || row.item !== entry.item || row.level !== entry.level || row.partner !== entry.partner || (row.mob || null) !== (entry.mob || null)) continue;
      if (loot ? Math.floor(row.at / 3600000) !== Math.floor(at / 3600000) : at - row.at > 300000) break;
      Object.assign(row, { last: at, gold: row.gold + entry.gold, q: row.q + entry.q });
      return changed();
    }
    rows.push({ at, last: at, name, ...entry });
    if (rows.length > LIMIT) rows.splice(0, rows.length - LIMIT);
    changed();
  }

  function count(name, from, level, got, times, q) {
    const hour = Math.floor(clock() / 3600000) * 3600000;
    for (let i = prizes.length - 1; i >= 0 && prizes[i].at === hour; i--) {
      const row = prizes[i];
      if (row.name === name && row.from === from && row.level === level && row.got === got) return void Object.assign(row, { times: row.times + times, q: row.q + q });
    }
    prizes.push({ at: hour, name, from, level, got, times, q });
  }

  /** One turn-in with everything it gave. */
  function exchanged(name, { from, level = 0, cost = 1, prizes: got } = {}) {
    if (!name || !from || !Array.isArray(got)) return;
    load();
    count(name, from, level, "", 1, cost);
    for (const prize of got) count(name, from, level, prize.got, 1, prize.q);
    if (prizes.length > LIMIT) prizes.splice(0, prizes.length - LIMIT);
    changed();
  }

  /** Every own character reports the same boss with the players he saw. They become one line. */
  function boss(name, { id, mob, server = "", players } = {}) {
    if (!name || !mob || !players) return;
    load();
    let row = bosses.slice(-8).find((other) => other.id === id && other.server === server && clock() - other.at < 900000);
    if (!row) bosses.push(row = { at: clock(), id, mob, server, own: [], players: {} });
    if (!row.own.includes(name)) row.own.push(name);
    for (const [who, points] of Object.entries(players)) row.players[who] = Math.max(row.players[who] || 0, points);
    if (bosses.length > BOSSES) bosses.splice(0, bosses.length - BOSSES);
    changed();
  }

  /** What was turned in since a time, and what came out, the most used first. */
  function exchanges(since) {
    const found = new Map();
    for (const row of prizes) {
      if (row.at + 3600000 <= since) continue;
      const key = row.from + "+" + row.level, source = found.get(key) || { from: row.from, level: row.level, turns: 0, spent: 0, prizes: {} };
      found.set(key, source);
      if (!row.got) Object.assign(source, { turns: source.turns + row.times, spent: source.spent + row.q });
      else {
        const prize = source.prizes[row.got] ??= { got: row.got, times: 0, q: 0 };
        prize.times += row.times;
        prize.q += row.q;
      }
    }
    return [...found.values()].map((source) => ({ ...source, prizes: Object.values(source.prizes).sort((a, b) => b.times - a.times) })).sort((a, b) => b.turns - a.turns);
  }

  function changed() {
    dirty = true;
    if (clock() - savedAt >= saveEvery) try { save(); } catch (error) { savedAt = clock(); console.warn("gold ledger was not saved: %s", error.message); }
  }

  /** True while lines from before the finer categories are left. */
  function outdated() { return load().some((row) => OLD.has(row.category)); }

  /** Files old lines under today's categories. Helmets, and the scrolls bought next to them, were the lucky slot search. */
  function refine(G) {
    const old = load().filter((row) => OLD.has(row.category)), helmets = old.filter((row) => row.item === "helmet" && row.category === "Vendor Purchases");
    for (const row of old) {
      const search = row.item === "helmet" || row.item === "scroll0" && row.q >= 100 && helmets.some((other) => other.name === row.name && row.at >= other.at - 600000 && row.at <= other.last + 600000);
      row.category = vendorCategory(row.item, G, row.income, search && helmets.length ? "Lucky slot search" : "");
    }
    if (old.length) changed();
  }

  /** Income and spending over the range in equal steps. A line that was added up over a while is spread over that while. */
  function flow(found, since, steps = 40) {
    const now = clock(), from = Math.max(since, found.reduce((first, row) => Math.min(first, row.at), now - 3600000)), step = Math.max(1, (now - from) / steps), income = Array(steps).fill(0), spending = Array(steps).fill(0);
    const place = (time) => Math.max(0, Math.min(steps - 1, Math.floor((time - from) / step)));
    for (const row of found) {
      const first = place(row.at), last = place(row.last), side = row.income ? income : spending;
      for (let i = first; i <= last; i++) side[i] += row.gold / (last - first + 1);
    }
    return { from, step, income: income.map(Math.round), spending: spending.map(Math.round) };
  }

  /** Totals of everything since a time, and its newest lines. With `after` all lines that changed since then instead, for a page that has the others; NaN stands for none. */
  function read(since = 0, limit = 1000, after) {
    const found = load().filter((row) => row.last >= since);
    const sum = { income: {}, spending: {}, characters: {}, items: { income: {}, spending: {} } };
    for (const row of found) {
      const side = row.income ? sum.income : sum.spending;
      side[row.category] = (side[row.category] || 0) + row.gold;
      if (row.item) {
        const items = (sum.items[row.income ? "income" : "spending"][row.category] ??= {});
        items[row.item] = (items[row.item] || 0) + row.gold;
      }
      const own = (sum.characters[row.name] ??= { loot: 0, net: 0, in: 0, out: 0 });
      own[row.income ? "in" : "out"] += row.gold;
      if (row.category === LOOT) own.loot += row.gold;
      else own.net += row.income ? row.gold : -row.gold;
    }
    return { recordedFrom: rows[0]?.at || null, count: found.length, jobs: Object.values(JOBS), ...sum, flow: flow(found, since),
      exchangesFrom: prizes[0]?.at || null, exchanges: exchanges(since), bosses: bosses.filter((row) => row.at >= since).slice(-100).reverse().map(({ players, ...row }) => ({ ...row, shares: bossShares(players) })), rows: (after === undefined ? found : found.filter((row) => row.last >= after)).sort((a, b) => b.last - a.last).slice(0, after === undefined ? limit : LIMIT) };
  }

  return { add, boss, exchanged, outdated, read, refine, save };
}

module.exports = { goldEvent, createGoldLedger };
