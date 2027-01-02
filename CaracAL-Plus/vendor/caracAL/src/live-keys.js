"use strict";

const LIVE = /\.Trio\.(?:state|warriorState|metricsData|metricsState)$|\.TrioMovement\.position$|(?:^|\.)CaracAL\.(?:Metrics|TrioMetrics|Dashboard|Activity|Loot|Stand|Market|Mail)\.v\d$|(?:activityLog|ActivityLog\.entries|PontyLog\.entries)$/;

/**
 * State that is published again within seconds. The file gets it once a minute and at the end instead of on every change; after a crash
 * the bots publish it anew. Everything else (ledgers, plans, settings) is written at once.
 */
function isLiveKey(key) {
  return LIVE.test(key);
}

/** Records that the server writes itself (farm-records.js and character-records.js). What a script sends for them is ignored, so that there is only one writer. */
function isServerKey(key) {
  return /\.Trio\.metricsData$|(?:^|\.)CaracAL\.(?:Metrics|TrioMetrics|Loot|Bank|Dashboard)\.v2$|(?:^|\.)CaracAL\.(?:Stand|Market|Mail|Tracktrix|Exchange)\.v1$|\.FarmMetrics\.(?:deaths|close|hours)$|\.CaracAL\.Activity\.v1$|^CaracAL\.LootLedger\.v1$|\.(?:TrioBase\.activityLog|MerchantActivityLog\.entries|MerchantPontyLog\.entries)$/.test(key);
}

/** Read by the dashboards alone; the characters need no copy. */
function isDashboardOnlyKey(key) {
  return key === "CaracAL.MarketTrends.v1" || /\.MerchantCourier\.receipts$/.test(key) || isServerKey(key);
}

/** What a character gets at his start: nothing that only the dashboards read except the receipts he goes on writing, and the long history of upgrades only for the one it belongs to. */
function isStartKey(key, name) {
  const history = /^(?:cstore_)?event_upgrader_(?:stats|runs)_v1_(.+)$/.exec(key);
  if (key === name + ".MerchantCourier.receipts") return true;
  return !isDashboardOnlyKey(key) && (!history || history[1] === name);
}

/**
 * Who has to hear about a stored change. A character's own live state does not go back to him: he has it already, and the old copy
 * would overwrite a newer one for a moment.
 */
function storageReaders(message, sender, blocks) {
  const keys = message.op === "set" ? Object.keys(message.data || {}) : [];
  if (message.ident !== "ls" || !keys.length) return Object.values(blocks);
  if (keys.every(isDashboardOnlyKey)) return [];
  const own = keys.every((key) => key.startsWith(sender + ".") && isLiveKey(key));
  return Object.entries(blocks).filter(([name]) => !own || name !== sender).map(([, block]) => block);
}

/** A stored change as the characters get it: without what only the dashboards read. Null when nothing is left. */
function forCharacters(message) {
  if (message?.ident !== "ls" || message.op !== "set" && message.op !== "del") return message;
  const keys = Array.isArray(message.data) ? message.data : Object.keys(message.data || {}), wanted = keys.filter((key) => !isDashboardOnlyKey(key));
  if (wanted.length === keys.length) return message;
  return wanted.length ? { ...message, data: Array.isArray(message.data) ? wanted : Object.fromEntries(wanted.map((key) => [key, message.data[key]])) } : null;
}

module.exports = { forCharacters, isLiveKey, isServerKey, isDashboardOnlyKey, isStartKey, storageReaders };
