"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { MARKET_TRENDS_KEY } = require("./MarketTrendStorage");
const { readSaved, writeInPieces } = require("./saved-file");

const REFRESH_MS = 2 * 60 * 1000;
const SAVE_MS = 10 * 60 * 1000;
const STEADY_SAMPLE_MS = 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 500;
const LISTING_HISTORY_LIMIT = 50;
const LISTING_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const LISTING_LIMIT = 4000;
const MAX_TREND_DELTAS = 32;
const OBSERVED = Symbol("feed observation");

const number = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));

function server_parts(value) {
  const match = /(US|EU|ASIA)[\s_|-]*(PVP|HARDCORE|DUNGEON|TEST|[IVX]+)/i.exec(String(value || ""));
  return match ? { region: match[1].toUpperCase(), id: match[2].toUpperCase() } : { region: "", id: String(value || "") };
}

function normalize_stands(chars, own_names = []) {
  const stands = [];
  for (const char of Array.isArray(chars) ? chars : []) {
    if (!char || !char.name || own_names.includes(char.name)) continue;
    const listings = [], trades = [];
    for (const [slot, raw] of Object.entries(char.slots || {})) {
      if (!/^trade\d+$/.test(slot)) continue;
      let item = raw;
      if (typeof raw === "string") {
        try { item = JSON.parse(raw); } catch (_) { continue; }
      }
      if (item && item.name && !item.giveaway && item.want && item.want.name) {
        trades.push({ name: String(item.name), level: number(item.level) || 0, p: item.p || "", quantity: number(item.q) || 1,
          want: { name: String(item.want.name), level: number(item.want.level) || 0, p: item.want.p || "", q: number(item.want.q) || 1 } });
        continue;
      }
      const price = number(item && item.price);
      if (!item || !item.name || item.giveaway || item.want || item.name === "placeholder" || !(price >= 0)) continue;
      const listing = { slot, rid: item.rid || null, name: String(item.name), price, pricePerItem: price,
        quantity: number(item.q) > 0 ? Number(item.q) : 1, side: item.b ? "BUY" : "SELL" };
      if (number(item.level) > 0) listing.level = Number(item.level);
      if (item.p) listing.p = item.p;
      if (item.name === "cxjar" && item.data) listing.data = String(item.data).slice(0, 60);
      listings.push(listing);
    }
    if (!listings.length && !trades.length) continue;
    stands.push({ name: String(char.name), level: number(char.level) || null, afk: Boolean(char.afk), map: char.map || null,
      x: Math.round(number(char.x) || 0), y: Math.round(number(char.y) || 0), server: server_parts(char.server), ...(char.seenAt && { seenAt: char.seenAt }), listings, ...(trades.length && { trades }) });
  }
  return stands.sort((left, right) => left.name.localeCompare(right.name));
}

/** Every quote counts with the time it was seen. A report of another player that was counted already, or that is older than what is known, changes nothing, and it never stands in for a listing the game itself shows. */
function record_trends(trends, stands, now, delta = null) {
  const best = new Map();
  for (const stand of stands) {
    const { region, id } = stand.server, seen = stand.seenAt || now, source = stand.seenAt ? "reported" : "realm";
    for (const listing of stand.listings) {
      const level = listing.level || 0;
      const base = { source, name: listing.name, level, side: listing.side, currency: "gold", serverRegion: region, serverId: id, map: stand.map || "" };
      const key = JSON.stringify([region, id, listing.name, level, listing.side, "gold"]);
      const row = best.get(key);
      if (!row || row.source !== source) {
        if (!row || source === "realm") best.set(key, { ...base, seen, price: listing.price, low: listing.price, high: listing.price });
      } else {
        row.seen = Math.max(row.seen, seen);
        row.low = Math.min(row.low, listing.price);
        row.high = Math.max(row.high, listing.price);
        row.price = listing.side === "BUY" ? row.high : row.low;
      }
      const listing_key = JSON.stringify([region, id, stand.name, listing.rid || "", listing.slot, listing.name, level, listing.side, "gold"]);
      const old = trends.listings[listing_key];
      if (old && old.lastSeenAt >= seen) continue;
      const history = (old && old.priceHistory) || [];
      const priceChanged = !old || old.lastPrice !== listing.price;
      const nextListing = { ...base, seller: stand.name, ownerId: stand.name, slot: listing.slot, rid: listing.rid || "",
        firstSeenAt: (old && old.firstSeenAt) || seen, lastSeenAt: seen, lastPrice: listing.price, seenCount: ((old && old.seenCount) || 0) + 1,
        priceHistory: priceChanged ? [...history, { at: seen, price: listing.price }].slice(-LISTING_HISTORY_LIMIT) : history };
      if (delta) nextListing[OBSERVED] = now;
      trends.listings[listing_key] = nextListing;
      if (delta && (priceChanged || old.source !== source || old.map !== base.map)) {
        delta.listings[listing_key] = nextListing;
        delta.changed = true;
      }
    }
  }
  for (const [key, { price, low, high, seen, ...base }] of best) {
    const old = trends.items[key] || {};
    if (old.lastSeenAt >= seen) continue;
    let history = Array.isArray(old.history) ? old.history : [];
    const last = history[history.length - 1];
    const sampled = !last || last.price !== price || seen - last.at >= STEADY_SAMPLE_MS;
    if (sampled) history = [...history, { at: seen, price }].slice(-HISTORY_LIMIT);
    const nextLow = Number.isFinite(old.lowestPrice) ? Math.min(old.lowestPrice, low) : low;
    const nextHigh = Number.isFinite(old.highestPrice) ? Math.max(old.highestPrice, high) : high;
    const itemChanged = !old.firstSeenAt || sampled || nextLow !== old.lowestPrice || nextHigh !== old.highestPrice || old.lastPrice !== price;
    const nextItem = { ...base, lastPrice: price,
      lowestPrice: nextLow,
      highestPrice: nextHigh,
      firstSeenAt: old.firstSeenAt || seen, lastSeenAt: seen, lastSampleAt: history[history.length - 1].at,
      samples: (old.samples || 0) + 1, history };
    if (delta) nextItem[OBSERVED] = now;
    trends.items[key] = nextItem;
    if (delta && (itemChanged || old.source !== base.source || old.map !== base.map)) {
      delta.items[key] = nextItem;
      delta.changed = true;
    }
  }
  const beforeKeys = delta ? Object.keys(trends.listings) : null;
  const recent = Object.entries(trends.listings).filter(([, listing]) => now - listing.lastSeenAt < LISTING_KEEP_MS);
  if (recent.length > LISTING_LIMIT) recent.sort((left, right) => right[1].lastSeenAt - left[1].lastSeenAt).length = LISTING_LIMIT;
  trends.listings = Object.fromEntries(recent);
  if (delta && beforeKeys) {
    for (const key of beforeKeys) {
      if (!(key in trends.listings)) {
        delete delta.listings[key];
        delta.removedListings.push(key);
        delta.changed = true;
      }
    }
  }
  trends.updatedAt = now;
  return trends;
}

async function fetch_merchants(session, method = "pull_merchants") {
  const { default: fetch } = await import("node-fetch");
  const response = await fetch("https://adventure.land/api/" + method, {
    method: "POST",
    headers: { Cookie: "auth=" + session, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`merchant list request failed: HTTP ${response.status}`);
  const payload = await response.json();
  const info = ((payload && payload.infs) || (Array.isArray(payload) ? payload : [])).find((entry) => entry && entry.type === "merchants");
  if (!info || !Array.isArray(info.chars)) throw new Error(`merchant list request failed: ${(payload && payload.reason) || "malformed response"}`);
  return info.chars;
}

const REPORTED_FRESH_MS = 60 * 60 * 1000;

/** Stands that other players' scripts reported to ALData (aldata.earthiverse.ca). It covers sellers the game's own list leaves out. Nothing of ours is sent. */
async function fetch_reported() {
  const { default: fetch } = await import("node-fetch");
  const response = await fetch("https://aldata.earthiverse.ca/merchants", { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("ALData answered HTTP " + response.status);
  const list = await response.json();
  return Array.isArray(list) ? list : [];
}

/** Adds reported sellers that the game's list does not have, with the time they were last seen. */
function add_reported(chars, reported, now) {
  const known = new Set(chars.map((char) => char && char.name));
  const extra = reported.filter((entry) => entry && entry.id && !known.has(entry.id) && now - Date.parse(entry.lastSeen) < REPORTED_FRESH_MS && Date.parse(entry.lastSeen) <= now + 60000)
    .map((entry) => ({ name: entry.id, map: entry.map, x: entry.x, y: entry.y, server: `${entry.serverRegion} ${entry.serverIdentifier}`, slots: entry.slots, seenAt: Math.min(now, Date.parse(entry.lastSeen)) }));
  return chars.concat(extra);
}

/** Throws when the file is there but cannot be read, so that nobody writes over it. */
function read_trends(file, seed) {
  const valid = (value) => value && value.items && typeof value.items === "object";
  let value = readSaved(file, valid);
  if (!value) try { value = JSON.parse(seed); } catch (_) {}
  return valid(value) ? { ...value, listings: value.listings || {} } : { schema: MARKET_TRENDS_KEY, version: 2, updatedAt: 0, items: {}, listings: {} };
}

const slots_of = (job) => (Array.isArray(job?.parts) ? job.parts : [job]).map((part) => job.region + job.server + "|" + job.seller + "|" + part?.tradeSlot);

/** The problem of every order, or null, for orders that are sent together. No slot may be asked for twice, not within an order, among them, or by one that is waiting already. */
function cart_issues(jobs, stands, waiting = [], now = Date.now()) {
  const taken = new Set(waiting.filter((job) => job?.op === "buyfrom").flatMap(slots_of));
  return jobs.map((job) => {
    const slots = slots_of(job), twice = new Set(slots).size < slots.length || slots.some((slot) => taken.has(slot));
    const issue = twice ? "A slot from " + job.seller + " is ordered twice or already waiting." : cart_issue(job, stands, now);
    if (!issue) slots.forEach((slot) => taken.add(slot));
    return issue;
  });
}

/** Checks the whole list of orders for the Merchant before it is stored: 60 at most, each with its own ID, and none that he has finished. Throws what is wrong, else returns the list. */
function checked_orders(text, status) {
  const request = JSON.parse(text), done = (() => { try { return JSON.parse(status || "null")?.done || {}; } catch { return {}; } })();
  if (request === null) return { text, jobs: [] };
  if (!Array.isArray(request?.jobs)) throw new Error("Could not read the orders.");
  const jobs = request.jobs.filter((job) => !(job && done[job.id])), ids = new Set(jobs.map((job) => (typeof job?.id === "string" ? job.id : "")));
  if (jobs.length > 60) throw new Error("There is room for 60 orders. Wait until some are done.");
  if (ids.size !== jobs.length || ids.has("")) throw new Error("Two orders have the same ID. Send them again.");
  return { text: jobs.length === request.jobs.length ? text : JSON.stringify({ ...request, jobs }), jobs };
}

/** Confirm the exact slots the Merchant will visit. A reported stand is not a live game listing. */
function cart_issue(job, stands, now = Date.now()) {
  const stand = stands.find(row => row.name === job.seller && row.server.region === job.region && row.server.id === job.server);
  if (!stand) return "Seller not found on this server.";
  if (stand.seenAt && (now - stand.seenAt > 5 * 60000 || stand.seenAt > now + 60000)) return "Unverified stand. No report in the last 5 minutes.";
  if (stand.map !== job.map || stand.x !== job.x || stand.y !== job.y) return "Stand moved. Add it again from the market.";
  if (!Array.isArray(job.parts) || !job.parts.length || job.parts.some((part) => !Number.isSafeInteger(part?.q) || part.q < 1) || new Set(job.parts.map((part) => part.tradeSlot)).size < job.parts.length ||
    job.parts.reduce((sum, part) => sum + part.q, 0) !== job.q || !Number.isSafeInteger(job.q * job.price)) return "Invalid quantity.";
  for (const part of job.parts) {
    const item = stand.listings.find(entry => entry.slot === part.tradeSlot);
    if (!item || item.side !== "SELL" || item.name !== job.name || (item.level || 0) !== job.level || (item.p || "") !== job.p || (item.data || "") !== (job.data || ""))
      return "The selected item is no longer in " + part.tradeSlot + ".";
    if (item.price !== job.price) return "Price changed to " + item.price.toLocaleString("en-US") + " gold each.";
    if (part.rid && item.rid !== part.rid) return "Listing replaced. Add it again from the market.";
    if (item.quantity < part.q)
      return "Only " + item.quantity + " left in " + part.tradeSlot + " of " + part.q + " requested.";
  }
  return null;
}

function start_market_feed({ fetch_chars, fetch_reported = null, file, seed, own_names = [], log = console }) {
  let trends = null, unread = false;
  function known_trends() {
    if (trends && !unread) return trends;
    try {
      trends = read_trends(file, seed);
      unread = false;
    } catch (error) {
      if (!unread) log.warn("The price history cannot be read and is left alone: " + error.message);
      trends ||= { schema: MARKET_TRENDS_KEY, version: 2, updatedAt: 0, items: {}, listings: {} };
      unread = true;
    }
    return trends;
  }
  known_trends();
  let state = null;
  let running = null;
  let saved_at = Date.now();
  let dirty = false;
  const boot = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  let standsRevision = "";
  let trendsSeq = 0;
  let trendsRevision = boot + "-0";
  const trendDeltas = [];

  function save() {
    if (!dirty || unread) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(trends));
    fs.renameSync(file + ".tmp", file);
    dirty = false;
    saved_at = Date.now();
  }
  /** The same between two refreshes, in pieces: the price history is several megabytes. */
  async function save_calmly() {
    if (!dirty || unread) return;
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    await writeInPieces(file, trends, 0o666);
    dirty = false;
    saved_at = Date.now();
  }
  function refresh() {
    if (!running) running = update().finally(() => { running = null; });
    return running;
  }
  async function update() {
    try {
      const [chars, reported] = await Promise.all([fetch_chars(), fetch_reported ? fetch_reported().catch((error) => { log.warn("ALData is not available: " + error.message); return []; }) : []]);
      const now = Date.now();
      const stands = normalize_stands(add_reported(chars, reported, now), own_names);
      const nextStandsRev = crypto.createHash("sha1").update(JSON.stringify(stands)).digest("base64url");
      const delta = { items: {}, listings: {}, removedListings: [], changed: false };
      const hadTrends = Boolean(state);
      record_trends(known_trends(), stands, now, delta);
      if (!hadTrends || delta.changed) {
        const base = trendsRevision;
        trendsSeq += 1;
        trendsRevision = boot + "-" + trendsSeq;
        if (hadTrends) {
          trendDeltas.push({ base, revision: trendsRevision, items: delta.items, listings: delta.listings, removedListings: delta.removedListings });
          if (trendDeltas.length > MAX_TREND_DELTAS) trendDeltas.shift();
        }
      }
      standsRevision = nextStandsRev;
      dirty = true;
      state = { live: true, source: "realm", updatedAt: now, observedAt: now, standsRevision, trendsRevision, visibleStandCount: stands.length, playerStands: stands };
      if (now - saved_at >= SAVE_MS) await save_calmly();
      return state;
    } catch (error) {
      log.warn("market feed refresh failed: " + (error && error.message ? error.message : error));
      return null;
    }
  }
  refresh();
  const timer = setInterval(refresh, REFRESH_MS);
  timer.unref();
  const on_exit = () => { try { save(); } catch (_) {} };
  process.on("exit", on_exit);
  /** Merges sequential cached trend deltas from a client's revision to current, or null if outside the window. */
  function trendsDeltaSince(rev) {
    const start = trendDeltas.findIndex((entry) => entry.base === rev);
    if (start < 0) return null;
    const items = {}, listings = {}, removed = new Set();
    for (let i = start; i < trendDeltas.length; i += 1) {
      const step = trendDeltas[i];
      Object.assign(items, step.items);
      for (const [k, v] of Object.entries(step.listings)) {
        removed.delete(k);
        listings[k] = v;
      }
      for (const k of step.removedListings) {
        delete listings[k];
        removed.add(k);
      }
    }
    return { base: rev, revision: trendsRevision, items, listings, removedListings: Array.from(removed) };
  }
  /** Only changed sightings since the last read, including reports whose game timestamp predates that read. */
  function freshness(since, patch) {
    if (!(since > 0 && since < state.updatedAt)) return undefined;
    const result = {};
    for (const table of ["items", "listings"]) {
      for (const key in trends[table]) {
        const row = trends[table][key];
        if (!(row[OBSERVED] > since)) continue;
        if (patch?.[table]?.[key]) {
          patch[table][key] = row;
          continue;
        }
        (result[table] ||= []).push([key, row.lastSeenAt, table === "items" ? row.samples : row.seenCount]);
      }
    }
    return result;
  }
  return {
    refresh, save,
    async check_cart(jobs, waiting) {
      const current = await refresh();
      if (!current) throw new Error("Market refresh failed. Try again shortly.");
      return cart_issues(jobs, current.playerStands, waiting);
    },
    /** `since` and `rev` let an open panel poll without downloading unchanged stands or full price histories. */
    response(since, with_trends, rev) {
      if (!state) return null;
      const meta = { live: true, source: "realm", updatedAt: state.updatedAt, observedAt: state.observedAt, standsRevision, trendsRevision, visibleStandCount: state.visibleStandCount };
      if (with_trends) {
        if ((rev && rev === trendsRevision) || (!rev && Number(since) === state.updatedAt)) return { ...meta, unchanged: true, freshness: freshness(Number(since)) };
        const patch = rev ? trendsDeltaSince(rev) : null;
        if (patch) return { ...meta, playerStands: [], trendsDelta: patch, freshness: freshness(Number(since), patch) };
        return { ...state, playerStands: [], trends };
      }
      if ((rev && rev === standsRevision) || (!rev && Number(since) === state.updatedAt)) return { ...meta, unchanged: true };
      return state;
    },
    stop() { clearInterval(timer); process.removeListener("exit", on_exit); on_exit(); },
  };
}

module.exports = { cart_issue, cart_issues, checked_orders, start_market_feed, fetch_merchants, fetch_reported, add_reported, normalize_stands, record_trends };
