"use strict";

const LIVE = /\.Trio\.(?:state|warriorState|metricsData|metricsState)$|\.TrioMovement\.position$|(?:^|\.)CaracAL\.(?:Metrics|TrioMetrics|Dashboard|Activity)\.v\d$|(?:activityLog|ActivityLog\.entries|PontyLog\.entries)$/;

/**
 * State that is published again within seconds. The file gets it once a minute and at the end instead of on every change; after a crash
 * the bots publish it anew. Everything else (ledgers, plans, settings) is written at once.
 */
function isLiveKey(key) {
  return LIVE.test(key);
}

/** The party's joined metrics are read by the dashboards alone; the fighters need no copy. */
function isDashboardOnlyKey(key) {
  return /^CaracAL\.TrioMetrics\.v\d$/.test(key);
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

module.exports = { isLiveKey, isDashboardOnlyKey, storageReaders };
