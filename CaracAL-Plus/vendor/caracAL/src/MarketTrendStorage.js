"use strict";

const MARKET_TRENDS_KEY = "CaracAL.MarketTrends.v1";
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
function parse(value) {
  try {
    const result = typeof value === "string" ? JSON.parse(value) : value;
    return object(result) && object(result.items) ? result : null;
  } catch (_) { return null; }
}
function timestamp(value) {
  const number = Number(value);
  if (Number.isFinite(number) && number > 0) return number < 1e12 ? number * 1000 : number;
  return Date.parse(String(value || "")) || 0;
}
function history(record, field) {
  const points = Array.isArray(record[field]) ? [...record[field]] : [];
  if (field === "history" && record.lastSampleAt) points.push({ at: record.lastSampleAt, price: record.lastPrice });
  const unique = new Map();
  for (const point of points) {
    if (!object(point) || point.price === null || point.price === undefined || point.price === "") continue;
    const at = timestamp(point.at), price = Number(point.price);
    if (at > 0 && Number.isFinite(price) && price >= 0) unique.set(`${at}:${price}`, { at, price });
  }
  return [...unique.values()].sort((a, b) => a.at - b.at || a.price - b.price);
}
function mergeRecords(left, right, field) {
  const records = { ...left };
  for (const [key, incoming] of Object.entries(right || {})) {
    if (!object(incoming)) continue;
    const previous = object(records[key]) ? records[key] : {};
    const latest = timestamp(incoming.lastSeenAt) >= timestamp(previous.lastSeenAt) ? incoming : previous;
    const points = history({ [field]: [...history(previous, field), ...history(incoming, field)] }, field);
    const firstSeen = [timestamp(previous.firstSeenAt), timestamp(incoming.firstSeenAt)].filter((at) => at > 0);
    const merged = { ...previous, ...latest, [field]: points,
      firstSeenAt: firstSeen.length ? Math.min(...firstSeen) : 0,
      lastSeenAt: Math.max(timestamp(previous.lastSeenAt), timestamp(incoming.lastSeenAt)),
    };
    if (field === "history") {
      for (const [name, aggregate] of [["lowestPrice", Math.min], ["highestPrice", Math.max]]) {
        const prices = [previous[name], incoming[name]].filter((price) => price !== null && price !== undefined && price !== "").map(Number).filter((price) => Number.isFinite(price) && price >= 0);
        merged[name] = prices.length ? aggregate(...prices) : null;
      }
      merged.lastSampleAt = Math.max(timestamp(previous.lastSampleAt), timestamp(incoming.lastSampleAt), points.at(-1)?.at || 0);
      merged.samples = Math.max(Number(previous.samples) || 0, Number(incoming.samples) || 0, points.length);
    } else merged.seenCount = Math.max(Number(previous.seenCount) || 0, Number(incoming.seenCount) || 0);
    records[key] = merged;
  }
  return records;
}
function mergeMarketTrendStorage(previousValue, incomingValue) {
  const previous = parse(previousValue), incoming = parse(incomingValue);
  if (!incoming) {
    if (previous) return previousValue;
    throw new Error("Invalid market trend history");
  }
  return JSON.stringify({ schema: MARKET_TRENDS_KEY, version: 2,
    updatedAt: Math.max(timestamp(previous?.updatedAt), timestamp(incoming.updatedAt)),
    items: mergeRecords(previous?.items || {}, incoming.items, "history"),
    listings: mergeRecords(previous?.listings || {}, object(incoming.listings) ? incoming.listings : {}, "priceHistory"),
  });
}
module.exports = { MARKET_TRENDS_KEY, mergeMarketTrendStorage };
