"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { MARKET_TRENDS_KEY } = require("./MarketTrendStorage");

const REFRESH_MS = 2 * 60 * 1000;
const SAVE_MS = 10 * 60 * 1000;
const STEADY_SAMPLE_MS = 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 500;
const LISTING_HISTORY_LIMIT = 50;
const LISTING_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const LISTING_LIMIT = 4000;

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
      listings.push(listing);
    }
    if (!listings.length && !trades.length) continue;
    stands.push({ name: String(char.name), level: number(char.level) || null, afk: Boolean(char.afk), map: char.map || null,
      x: Math.round(number(char.x) || 0), y: Math.round(number(char.y) || 0), server: server_parts(char.server), ...(char.seenAt && { seenAt: char.seenAt }), listings, ...(trades.length && { trades }) });
  }
  return stands.sort((left, right) => left.name.localeCompare(right.name));
}

function record_trends(trends, stands, now) {
  const best = new Map();
  for (const stand of stands) {
    const { region, id } = stand.server;
    for (const listing of stand.listings) {
      const level = listing.level || 0;
      const base = { name: listing.name, level, side: listing.side, currency: "gold", serverRegion: region, serverId: id, map: stand.map || "" };
      const key = JSON.stringify([region, id, listing.name, level, listing.side, "gold"]);
      const row = best.get(key);
      if (!row) best.set(key, { ...base, price: listing.price, low: listing.price, high: listing.price });
      else {
        row.low = Math.min(row.low, listing.price);
        row.high = Math.max(row.high, listing.price);
        row.price = listing.side === "BUY" ? row.high : row.low;
      }
      const listing_key = JSON.stringify([region, id, stand.name, listing.rid || "", listing.slot, listing.name, level, listing.side, "gold"]);
      const old = trends.listings[listing_key];
      const history = (old && old.priceHistory) || [];
      trends.listings[listing_key] = { ...base, seller: stand.name, ownerId: stand.name, slot: listing.slot, rid: listing.rid || "",
        firstSeenAt: (old && old.firstSeenAt) || now, lastSeenAt: now, lastPrice: listing.price, seenCount: ((old && old.seenCount) || 0) + 1,
        priceHistory: old && old.lastPrice === listing.price ? history : [...history, { at: now, price: listing.price }].slice(-LISTING_HISTORY_LIMIT) };
    }
  }
  for (const [key, { price, low, high, ...base }] of best) {
    const old = trends.items[key] || {};
    let history = Array.isArray(old.history) ? old.history : [];
    const last = history[history.length - 1];
    if (!last || last.price !== price || now - last.at >= STEADY_SAMPLE_MS) history = [...history, { at: now, price }].slice(-HISTORY_LIMIT);
    trends.items[key] = { ...base, lastPrice: price,
      lowestPrice: Number.isFinite(old.lowestPrice) ? Math.min(old.lowestPrice, low) : low,
      highestPrice: Number.isFinite(old.highestPrice) ? Math.max(old.highestPrice, high) : high,
      firstSeenAt: old.firstSeenAt || now, lastSeenAt: now, lastSampleAt: history[history.length - 1].at,
      samples: (old.samples || 0) + 1, history };
  }
  const recent = Object.entries(trends.listings).filter(([, listing]) => now - listing.lastSeenAt < LISTING_KEEP_MS);
  if (recent.length > LISTING_LIMIT) recent.sort((left, right) => right[1].lastSeenAt - left[1].lastSeenAt).length = LISTING_LIMIT;
  trends.listings = Object.fromEntries(recent);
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
  const extra = reported.filter((entry) => entry && entry.id && !known.has(entry.id) && now - Date.parse(entry.lastSeen) < REPORTED_FRESH_MS)
    .map((entry) => ({ name: entry.id, map: entry.map, x: entry.x, y: entry.y, server: `${entry.serverRegion} ${entry.serverIdentifier}`, slots: entry.slots, seenAt: Date.parse(entry.lastSeen) }));
  return chars.concat(extra);
}

function read_trends(file, seed) {
  for (const read of [() => fs.readFileSync(file, "utf8"), () => seed]) {
    try {
      const value = JSON.parse(read());
      if (value && value.items && typeof value.items === "object") return { ...value, listings: value.listings || {} };
    } catch (_) {}
  }
  return { schema: MARKET_TRENDS_KEY, version: 2, updatedAt: 0, items: {}, listings: {} };
}

/** Confirm the exact slots the Merchant will visit. A reported stand is not a live game listing. */
function cart_issue(job, stands, now = Date.now()) {
  const stand = stands.find(row => row.name === job.seller && row.server.region === job.region && row.server.id === job.server);
  if (!stand) return "Seller not found on this server.";
  if (stand.seenAt && (now - stand.seenAt > 5 * 60000 || stand.seenAt > now + 60000)) return "Unverified stand. No report in the last 5 minutes.";
  if (stand.map !== job.map || stand.x !== job.x || stand.y !== job.y) return "Stand moved. Add it again from the market.";
  if (!Array.isArray(job.parts) || !job.parts.length || job.parts.reduce((sum, part) => sum + part.q, 0) !== job.q) return "Invalid quantity.";
  for (const part of job.parts) {
    const item = stand.listings.find(entry => entry.slot === part.tradeSlot);
    if (!item || item.side !== "SELL" || item.name !== job.name || (item.level || 0) !== job.level || (item.p || "") !== job.p)
      return "The selected item is no longer in " + part.tradeSlot + ".";
    if (item.price !== job.price) return "Price changed to " + item.price.toLocaleString("en-US") + " gold each.";
    if (part.rid && item.rid !== part.rid) return "Listing replaced. Add it again from the market.";
    if (!Number.isSafeInteger(part.q) || part.q < 1 || item.quantity < part.q)
      return "Only " + item.quantity + " left in " + part.tradeSlot + " of " + part.q + " requested.";
  }
  return null;
}

function start_market_feed({ fetch_chars, fetch_reported = null, file, seed, own_names = [], log = console }) {
  const trends = read_trends(file, seed);
  let state = null;
  let running = null;
  let saved_at = Date.now();
  let dirty = false;

  function save() {
    if (!dirty) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(trends));
    fs.renameSync(file + ".tmp", file);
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
      record_trends(trends, stands, now);
      dirty = true;
      state = { live: true, source: "realm", updatedAt: now, visibleStandCount: stands.length, playerStands: stands };
      if (now - saved_at >= SAVE_MS) save();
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
  return {
    refresh, save,
    async check_cart(jobs) {
      const current = await refresh();
      if (!current) throw new Error("Market refresh failed. Try again shortly.");
      return jobs.map(job => cart_issue(job, current.playerStands));
    },
    /** `since` lets an open panel poll without downloading an unchanged market. */
    response(since, with_trends) {
      if (!state) return null;
      if (Number(since) === state.updatedAt) return { live: true, source: "realm", updatedAt: state.updatedAt, unchanged: true };
      return with_trends ? { ...state, playerStands: [], trends } : state;
    },
    stop() { clearInterval(timer); process.removeListener("exit", on_exit); on_exit(); },
  };
}

module.exports = { cart_issue, start_market_feed, fetch_merchants, fetch_reported, add_reported, normalize_stands, record_trends };
