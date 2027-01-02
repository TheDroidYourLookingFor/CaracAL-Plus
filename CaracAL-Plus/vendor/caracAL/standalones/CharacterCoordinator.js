require("../../../scripts/load-env");
const child_process = require("node:child_process");
const { workerEnvironment, workerFlags } = require("../src/character-startup");

function create_native_control_ownership(sourceCurrent, clock = Date.now) {
  let latest = 0, activeGeneration = 0;
  const pending = new Map();
  function invalidate(entry) {
    entry.cancelled = true;
    clearTimeout(entry.timer);
    if (pending.get(entry.id) === entry) pending.delete(entry.id);
  }
  function clear() { [...pending.values()].forEach(invalidate); }
  return {
    register(generation) {
      if (!sourceCurrent() || !Number.isSafeInteger(generation) || generation <= latest) return false;
      clear(); latest = generation; activeGeneration = generation; return true;
    },
    release(generation) {
      if (!sourceCurrent() || generation !== activeGeneration) return false;
      activeGeneration = 0; clear(); return true;
    },
    cancel(generation, id) {
      if (!sourceCurrent() || generation !== activeGeneration) return false;
      const entry = pending.get(id); if (entry) invalidate(entry); return !!entry;
    },
    admit(message) {
      const now = clock();
      if (!sourceCurrent() || !activeGeneration || message.generation !== activeGeneration ||
          !/^[A-Za-z0-9_-]{1,100}$/.test(message.requestId || "") ||
          !Number.isFinite(message.expiresAt) || message.expiresAt <= now || message.expiresAt > now + 15000 ||
          pending.size >= 32 || pending.has(message.requestId)) return null;
      const entry = { id: message.requestId, generation: activeGeneration, expiresAt: Math.min(message.expiresAt, now + 15000), cancelled: false, timer: null };
      pending.set(entry.id, entry);
      entry.timer = setTimeout(() => invalidate(entry), Math.max(0, entry.expiresAt - now));
      return { active: () => sourceCurrent() && !entry.cancelled && entry.generation === activeGeneration && clock() < entry.expiresAt,
        finish: () => invalidate(entry) };
    },
    dispose() { activeGeneration = 0; clear(); },
  };
}

async function native_character_control(message, sourceName, characterManage, controls, ownership) {
  if (!message || !/^[A-Za-z0-9_-]{1,100}$/.test(message.requestId || "") ||
      typeof message.name !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(message.name) ||
      message.name === sourceName || !Object.prototype.hasOwnProperty.call(characterManage, message.name) ||
      (message.action !== "resume" && message.action !== "stop") || !controls ||
      typeof ownership !== "function" || !ownership()) {
    throw new Error("Invalid native character control request");
  }
  if (characterManage[message.name].held) throw new Error(`${message.name} was paused from the dashboard`);
  const result = await controls[message.action](message.name, ownership);
  return { name: message.name, action: message.action, accepted: true, connected: result.connected === true };
}
const account_info = require("../account_info");
const site_config = require("../../../scripts/site-config");
const game_files = require("../game_files");
const bwi = require("bot-web-interface");
require("../src/table-changes").sendOnlyChanges(require("bot-web-interface/Client"));
require("../src/viewer-list").oneEntryPerViewer(bwi, require("bot-web-interface/Publisher"));
const monitoring_util = require("../monitoring_util");
const express = require("express");
const fs_regular = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const net = require("node:net");
const vm = require("node:vm");
const os_regular = require("node:os");
const { URL } = require("node:url");
const fetch_remote = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));
const pi_auth = require("../../../scripts/pi-auth");
const update_client_cache = require("../../../scripts/update-client-cache");
const {
  LOCALSTORAGE_PATH,
  LOCALSTORAGE_ROTA_PATH,
  STAT_BEAT_INTERVAL,
} = require("../src/CONSTANTS");
const { log, console, ctype_to_clid } = require("../src/LogUtils");

const FileStoredKeyValues = require("../src/FileStoredKeyValues");
const { MARKET_TRENDS_KEY, mergeMarketTrendStorage } = require("../src/MarketTrendStorage");
const { start_market_feed, fetch_merchants, fetch_reported, cart_issues, checked_orders } = require("../src/MarketFeed");
const { readSaved, writeInPieces } = require("../src/saved-file");
const { forCharacters, isLiveKey, isServerKey, isStartKey, storageReaders } = require("../src/live-keys");
const { readiness, writeReady } = require("../src/ready-file");
const { chestsCleared } = require("../src/last-chests");
const { createStorageAlts } = require("../src/storage-alts");
const { createProfileReader } = require("../src/account-characters");
const { monitorStatsResponseAsync: monitorStatsResponse, appendEarnings, thinEarnings, restoreEarnings, thinSamples } = require("../src/MonitorStatsSummary");
const monitorStatsResponseCache = new Map();
const PROTECTED_SYNC_KEY = /^(?:[^.]+\.(?:Trio|LoneWolf)\.(?:autoPeakTarget|autoTargetGoal|deathProtection|interruptBossTypes|monsterMode|monsterObservations|selectedMonster|targetPerformance|trainingStats|teamOptions|options|monsterHuntOptions|loneWolfSetup|tutorialProgress|trainingGearSignature)|[^.]+\.MerchantStand\.cart|CaracAL\.MarketTrends\.v1|[^.]+\.MerchantConfigUI\.(?:settings|lootRules)|cstore_droid_merchant_v[23]_settings_v1|cstore_droid_merchant_v3_loot_rules_v1_.+|[^.]+\.(?:Trio\.(?:sessionOptions|monsterHuntOptions)|Combat\.(?:monsterMode|autoTargetGoal|selectedMonster|interruptBossTypes|trainingStats|targetPerformance|monsterObservations|trainingGearSignature|autoPeakTarget))|cstore_droid_(?:monster_mode_v1|auto_target_goal_v1|selected_monster_v3|trio_interrupt_bosses_v1|training_stats_v3|target_performance_v1|monster_observations_v1|training_gear_signature_v1|auto_peak_target_v1))$/;
const {
  SHARED_STORAGE_MODE,
  storage_paths,
  resolve_storage_mode,
  is_pi_shared_storage,
} = require("../src/StorageMode");

const MONITOR_WINDOW_LAYOUT_PATH = path.join(
  __dirname,
  "..",
  "pi-monitor-window-layout.json",
);
const PI_MONITOR_SETTINGS_PATH = path.join(
  __dirname,
  "..",
  "pi-monitor-settings.json",
);
const PI_PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..");
const PI_MONITOR_ACTIVITY_PATH = path.join(PI_PROJECT_ROOT, "runtime", "pi-monitor-activity.json");
const PI_MONITOR_ACTIVITY_LIMIT = 250;
const PI_MONITOR_STATS_PATH = path.join(PI_PROJECT_ROOT, "runtime", "pi-monitor-stats.json");
const PI_MONITOR_STATS_LIMIT = 10080;
const PI_MONITOR_DROPS_PATH = path.join(PI_PROJECT_ROOT, "runtime", "pi-monitor-drops.json");
const PI_MONITOR_SERVER_LATENCY_PATH = path.join(PI_PROJECT_ROOT, "runtime", "pi-monitor-server-latency.json");
const PI_MONITOR_SERVER_LATENCY_LIMIT = 2880;
const PI_MARKET_TRENDS_PATH = path.join(PI_PROJECT_ROOT, "runtime", "market-trends.json");
let pi_market_feed = null;
let storage_alts = null;
let read_profile = null;
const ACCOUNT_CODE_SYNC_PATH = path.join(PI_PROJECT_ROOT, "scripts", "sync-account-code.js");
const ACCOUNT_CODE_SYNC_TIMEOUT_MS = 5 * 60 * 1000;
let pi_monitor_activity_store = null;
let pi_monitor_activity_write = Promise.resolve();
let pi_monitor_activity_timer = null;
let pi_monitor_stats_store = null;
let pi_monitor_stats_write = Promise.resolve();
let pi_monitor_stats_collector = null;
let drop_tracker = null;
let craft_records = null;
const craft_holds = new Map();
const GPS_BUILD = (() => {
  try { return require("alpathfinder/package.json").version || null; } catch (_) { return null; }
})();
const { timerSnapshot } = require("../src/boss-timers");
const { createBossRadar } = require("../src/boss-radar");
const { createWolfSchedule, finishSwap, wolfRules, changeRules, EVENTS: WOLF_EVENTS } = require("../src/wolf-schedule");
const bossReports = new Map();
const bossRadar = createBossRadar({ fetch_list: async (url) => {
  const { default: fetch } = await import("node-fetch");
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("ALData answered HTTP " + response.status);
  return response.json();
} });
const latencyReports = new Map();
const { latencyRows, recordLatency, disconnectLatency } = require("../src/character-latency");
const spectatorFeed = require("./spectator-feed")();
const goldLedger = require("../src/GoldLedger").createGoldLedger(path.join(PI_PROJECT_ROOT, "runtime", "gold-ledger.json"));
process.on("exit", () => { try { goldLedger.save(); } catch (_) { } });
const serverHours = require("../src/server-hours")({ file: path.join(PI_PROJECT_ROOT, "runtime", "server-hours.json"), teamRss: () => [...latencyReports.values()].reduce((sum, report) => sum + (!report.offline && report.sample?.rssMiB || 0), 0) });
setInterval(() => { try { serverHours.look(); } catch (_) { } }, 60000).unref();
process.on("exit", () => { try { serverHours.save(); } catch (_) { } });
let pi_monitor_server_latency_store = null;
let pi_monitor_server_latency_write = Promise.resolve();
let account_code_sync_in_progress = null;

function normalize_monitor_activity_event(event) {
  if (!event || typeof event !== "object") return null;
  const message = String(event.message || "").trim().slice(0, 2000);
  const time = new Date(event.time || event.timestamp || 0);
  if (!message || Number.isNaN(time.getTime())) return null;
  return { message, time: time.toISOString() };
}

function normalize_monitor_activity_store(value) {
  const characters = {};
  const source = value && typeof value.characters === "object" ? value.characters : {};
  Object.entries(source).forEach(([name, events]) => {
    const safeName = String(name || "").trim().slice(0, 160);
    if (!safeName || !Array.isArray(events)) return;
    characters[safeName] = events
      .map(normalize_monitor_activity_event)
      .filter(Boolean)
      .sort((left, right) => Date.parse(right.time) - Date.parse(left.time))
      .slice(0, PI_MONITOR_ACTIVITY_LIMIT);
  });
  return {
    version: 1,
    updatedAt: Number(value && value.updatedAt) || 0,
    characters,
  };
}

const is_record = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** A damaged file is set aside. An error while reading is thrown on, so that an empty history never replaces a good file. */
async function read_monitor_activity_store() {
  if (pi_monitor_activity_store) return pi_monitor_activity_store;
  pi_monitor_activity_store = normalize_monitor_activity_store(readSaved(PI_MONITOR_ACTIVITY_PATH, is_record));
  return pi_monitor_activity_store;
}

/** The bots note something several times a second, so the file is written every 15 seconds and on exit instead of at each line. */
function save_monitor_activity() {
  if (!pi_monitor_activity_timer) return;
  clearTimeout(pi_monitor_activity_timer);
  pi_monitor_activity_timer = null;
  try {
    const tempPath = `${PI_MONITOR_ACTIVITY_PATH}.${process.pid}.tmp`;
    fs_regular.mkdirSync(path.dirname(PI_MONITOR_ACTIVITY_PATH), { recursive: true });
    fs_regular.writeFileSync(tempPath, JSON.stringify(pi_monitor_activity_store), { encoding: "utf8", mode: 0o600 });
    fs_regular.renameSync(tempPath, PI_MONITOR_ACTIVITY_PATH);
  } catch (error) { console.error("Could not save the activity log", error); }
}
process.on("exit", save_monitor_activity);

const monitor_activity_boot = Date.now().toString(36);
let monitor_activity_changes = 0;

/** Changes with every stored event and with every restart. A page that names the current one is told that nothing is new. */
function monitor_activity_revision() {
  return monitor_activity_boot + "-" + monitor_activity_changes;
}

async function append_monitor_activity(name, event) {
  const safeName = String(name || "").trim().slice(0, 160);
  const safeEvent = normalize_monitor_activity_event(event);
  if (!safeName || !safeEvent) throw new Error("Invalid monitor activity event");
  const job = async () => {
    const store = await read_monitor_activity_store();
    const events = Array.isArray(store.characters[safeName]) ? store.characters[safeName] : [];
    const duplicate = events.some((item) => item.time === safeEvent.time && item.message === safeEvent.message);
    if (!duplicate) {
      events.unshift(safeEvent);
      store.characters[safeName] = events
        .sort((left, right) => Date.parse(right.time) - Date.parse(left.time))
        .slice(0, PI_MONITOR_ACTIVITY_LIMIT);
      store.updatedAt = Date.now();
      monitor_activity_changes++;
      pi_monitor_activity_timer ||= setTimeout(save_monitor_activity, 15000).unref();
    }
    return store;
  };
  pi_monitor_activity_write = pi_monitor_activity_write.catch(() => {}).then(job);
  return pi_monitor_activity_write;
}

function finite_stat(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function finite_stat_map(value, limit = 250) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .slice(0, limit)
    .map(([key, item]) => [String(key).slice(0, 160), Math.max(0, finite_stat(item))])
    .filter(([, item]) => item > 0));
}

function normalize_monitor_stats_sample(sample) {
  if (!sample || typeof sample !== "object") return null;
  const at = new Date(sample.at || sample.time || sample.timestamp || 0);
  if (Number.isNaN(at.getTime())) return null;
  const sessionKey = String(sample.sessionKey || "").trim().slice(0, 300);
  if (!sessionKey) return null;
  const counter = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  const characters = Array.isArray(sample.characters) ? sample.characters.slice(0, 32).map((character) => {
    if (!character || typeof character !== "object") return null;
    const damage = character.damage && typeof character.damage === "object" ? Object.fromEntries(Object.entries(character.damage).slice(0, 64).map(([name, entry]) => [String(name).slice(0, 120), {
      dps: counter(entry?.dps),
      damage: counter(entry?.damage),
    }])) : {};
    return {
      name: String(character.name || "Unknown").slice(0, 160),
      role: String(character.role || "").slice(0, 32),
      startedAt: String(character.startedAt || "").slice(0, 40),
      goldEarned: counter(character.goldEarned),
      goldBanked: counter(character.goldBanked),
      xpGained: counter(character.xpGained),
      kills: counter(character.kills),
      mobKills: finite_stat_map(character.mobKills),
      itemCounts: finite_stat_map(character.itemCounts),
      damage,
    };
  }).filter(Boolean) : [];
  if (!characters.length) return null;
  const balance = sample.accountGold;
  const accountGold = balance !== null && balance !== undefined && balance !== "" && Number.isFinite(Number(balance))
    ? Math.max(0, Number(balance)) : null;
  const bankGold = sample.bankGold !== null && sample.bankGold !== undefined && sample.bankGold !== "" && Number.isFinite(Number(sample.bankGold))
    ? Math.max(0, Number(sample.bankGold)) : null;
  return { version: sample.version === 2 ? 2 : 1, at: at.toISOString(), sessionKey, characters, accountGold, bankGold };
}

const { restoreSamples, insertSample } = require("../src/StatsCollector");

function normalize_monitor_stats_store(value) {
  const samples = restoreSamples(value?.samples, normalize_monitor_stats_sample);
  return {
    version: 1,
    updatedAt: Number(value?.updatedAt) || 0,
    goldHistory: (Array.isArray(value?.goldHistory) ? value.goldHistory : []).map(point => ({
      at: new Date(point.at || 0).getTime(),
      bankGold: point.bankGold == null ? null : Number(point.bankGold),
      accountGold: point.accountGold == null ? null : Number(point.accountGold),
    })).filter(point => Number.isFinite(point.at) && Number.isFinite(point.bankGold) && point.bankGold >= 0)
      .sort((a, b) => a.at - b.at).slice(-43800),
    samples: thinSamples(samples, PI_MONITOR_STATS_LIMIT),
  };
}

async function read_monitor_stats_store() {
  if (pi_monitor_stats_store) return pi_monitor_stats_store;
  const saved = readSaved(PI_MONITOR_STATS_PATH, is_record);
  pi_monitor_stats_store = saved ? restoreEarnings(normalize_monitor_stats_store(saved), saved) : normalize_monitor_stats_store(null);
  return pi_monitor_stats_store;
}

const PI_MONITOR_STATS_PERSIST_MS = 30 * 60 * 1000;
let pi_monitor_stats_last_persist = 0;
let pi_monitor_stats_dirty = false;
let pi_monitor_stats_writing = false;

async function persist_monitor_stats_store() {
  pi_monitor_stats_dirty = true;
  if (pi_monitor_stats_writing || Date.now() - pi_monitor_stats_last_persist < PI_MONITOR_STATS_PERSIST_MS) return;
  pi_monitor_stats_dirty = false;
  pi_monitor_stats_last_persist = Date.now();
  await fs_regular.promises.mkdir(path.dirname(PI_MONITOR_STATS_PATH), { recursive: true });
  pi_monitor_stats_writing = true;
  try { await writeInPieces(PI_MONITOR_STATS_PATH, pi_monitor_stats_store); } catch (error) {
    pi_monitor_stats_dirty = true;
    throw error;
  } finally { pi_monitor_stats_writing = false; }
}

function flush_monitor_stats_store_sync() {
  if (!pi_monitor_stats_dirty && !pi_monitor_stats_writing || !pi_monitor_stats_store) return;
  try {
    const tempPath = `${PI_MONITOR_STATS_PATH}.${process.pid}.tmp`;
    fs_regular.writeFileSync(tempPath, `${JSON.stringify(pi_monitor_stats_store)}\n`, { encoding: "utf8", mode: 0o600 });
    fs_regular.renameSync(tempPath, PI_MONITOR_STATS_PATH);
    pi_monitor_stats_dirty = false;
  } catch (_) { }
}
process.on("exit", flush_monitor_stats_store_sync);

let message_failed_at = 0;

/** One message that cannot be handled must not end the coordinator and with it every character. */
function message_failed(name, message, error) {
  if (Date.now() - message_failed_at < 10000) return;
  message_failed_at = Date.now();
  console.error("A message of %s (%s) was not handled: %s", name, String(message?.type).slice(0, 40), error?.stack || error);
}

/** Only the internal collector calls this, after validating and normalizing the sample. */
async function append_monitor_stats_sample(safeSample) {
  const job = async () => {
    const store = await read_monitor_stats_store();
    const samples = insertSample(store.samples, safeSample);
    if (safeSample.bankGold !== null) {
      const at = Date.parse(safeSample.at);
      const hour = Math.floor(at / 3600000);
      store.goldHistory = store.goldHistory.filter(point => Math.floor(point.at / 3600000) !== hour);
      store.goldHistory.push({ at, bankGold: safeSample.bankGold, accountGold: safeSample.accountGold });
      store.goldHistory.sort((a, b) => a.at - b.at);
      store.goldHistory = store.goldHistory.slice(-43800);
    }
    store.samples = thinSamples(samples, PI_MONITOR_STATS_LIMIT);
    appendEarnings(store, safeSample);
    if (store.earnings) store.earnings = thinEarnings(store.earnings);
    store.updatedAt = Date.now();
    await persist_monitor_stats_store();
    return store;
  };
  pi_monitor_stats_write = pi_monitor_stats_write.catch(() => {}).then(job);
  return pi_monitor_stats_write;
}

/** One coordinator owns durable sampling; browser presence is irrelevant. */
function collect_monitor_stats_sample(local_storage, configured, now = Date.now()) {
  const characters = [];
  const timestamp = value => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= now;
  const readFresh = (key, schema) => {
    const raw = local_storage?.get(key);
    if (typeof raw !== "string" || raw.length > 524288) return null;
    let record;
    try { record = JSON.parse(raw); } catch (_) { return null; }
    return record?.schema === schema && timestamp(record.updatedAt) && now - record.updatedAt <= 120000 ? record : null;
  };
  const dashboardFor = (name, block) => {
    const dashboard = readFresh(name + ".CaracAL.Dashboard.v2", "CaracAL.Dashboard.v2");
    const realm = dashboard?.identity?.server;
    return dashboard?.characterName === name && typeof block?.realm === "string" && block.realm.length > 0 &&
      typeof realm?.region === "string" && realm.region.length > 0 && typeof realm?.id === "string" && realm.id.length > 0 &&
      realm.region + realm.id === block.realm.replace(/^SR_/, "") ? dashboard : null;
  };
  for (const [name, block] of Object.entries(configured || {}).slice(0, 32)) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(name) || !block?.connected) continue;
    const raw = local_storage?.get(name + ".CaracAL.Metrics.v2");
    if (typeof raw !== "string" || raw.length > 524288) continue;
    let metrics;
    try { metrics = JSON.parse(raw); } catch (_) { continue; }
    if (!metrics || metrics.schema !== "CaracAL.Metrics.v2" || metrics.characterName !== name) continue;
    const updatedAt = metrics.updatedAt, startedAt = metrics.startedAt;
    if (!timestamp(updatedAt) || now - updatedAt > 120000 || !timestamp(startedAt) || startedAt > updatedAt) continue;
    const dashboard = dashboardFor(name, block);
    if (!dashboard || typeof metrics.sessionId !== "string" || !metrics.sessionId || metrics.sessionId !== dashboard.sessionId ||
        !timestamp(metrics.sessionStartedAt) || metrics.sessionStartedAt > updatedAt ||
        !timestamp(dashboard.sessionStartedAt) || dashboard.sessionStartedAt > dashboard.updatedAt ||
        metrics.sessionStartedAt !== dashboard.sessionStartedAt) continue;
    characters.push({ name, role: block.ctype || "", startedAt,
      goldEarned: metrics.goldEarned ?? metrics.lootGold,
      goldBanked: metrics.goldBanked, xpGained: metrics.xpEarned,
      kills: metrics.kills, mobKills: metrics.killsByMonster,
      itemCounts: metrics.itemTotals || metrics.itemCounts,
      damage: { [name]: { damage: metrics.damage, dps: metrics.dps } },
    });
  }
  if (!characters.length) return null;
  const bankKeys = ["CaracAL.Bank.v2", ...Object.keys(configured || {}).slice(0, 32).map(name => name + ".CaracAL.Bank.v2")];
  let bankGold = null;
  let latestObservation = 0;
  for (const key of bankKeys) {
    let bank = null;
    try { bank = JSON.parse(local_storage?.get(key) || "null"); } catch (_) { }
    const observed = Number(bank?.sourceObservedAt), gold = bank?.accountGold;
    if (bank?.available === true && Number.isFinite(observed) && observed > 0 && observed <= now &&
        typeof gold === "number" && Number.isFinite(gold) && gold >= 0 && observed >= latestObservation) {
      bankGold = gold; latestObservation = observed;
    }
  }
  let carried = 0, carriedComplete = true;
  for (const name of Object.keys(configured || {}).slice(0, 32)) {
    if (!configured[name]?.connected) continue;
    const member = { name };
    const dashboard = dashboardFor(member.name, configured[name]);
    const gold = dashboard?.economy?.gold;
    if (dashboard?.characterName !== member.name || typeof gold !== "number" || !Number.isFinite(gold) || gold < 0) carriedComplete = false;
    else carried += gold;
  }
  return normalize_monitor_stats_sample({ version: 2,
    at: new Date(Math.floor(now / 60000) * 60000).toISOString(),
    sessionKey: "coordinator|" + characters.map(member => member.name + ":" + member.startedAt).sort().join(","),
    characters, bankGold, accountGold: bankGold !== null && carriedComplete ? bankGold + carried : null });
}

function start_monitor_stats_collector(local_storage, configured, append = append_monitor_stats_sample) {
  let pending = false;
  const state = { source: "coordinator", intervalMs: 60000, lastCollectedAt: null, lastErrorAt: null };
  const tick = async () => {
    if (pending) return;
    pending = true;
    try {
      const sample = collect_monitor_stats_sample(local_storage, configured);
      if (sample) { await append(sample); state.lastCollectedAt = Date.now(); }
    } catch (_) { state.lastErrorAt = Date.now(); }
    finally { pending = false; }
  };
  const timer = setInterval(tick, state.intervalMs);
  timer.unref?.();
  void tick();
  return { state, stop: () => clearInterval(timer), tick };
}

function normalize_server_latency_sample(sample) {
  if (!sample || typeof sample !== "object") return null;
  const time = new Date(sample.at || sample.time || sample.timestamp || 0);
  if (Number.isNaN(time.getTime())) return null;
  const pingMs = Number(sample.pingMs);
  return {
    at: time.toISOString(),
    pingMs: Number.isFinite(pingMs) ? Math.round(pingMs * 10) / 10 : null,
    status: String(sample.status || (Number.isFinite(pingMs) ? "online" : "offline")).slice(0, 32),
  };
}

function normalize_server_latency_store(value) {
  const servers = {};
  const source = value && typeof value.servers === "object" ? value.servers : {};
  Object.entries(source).forEach(([key, samples]) => {
    const safeKey = String(key || "").trim().slice(0, 160);
    if (!safeKey || !Array.isArray(samples)) return;
    servers[safeKey] = samples
      .map(normalize_server_latency_sample)
      .filter(Boolean)
      .sort((left, right) => Date.parse(left.at) - Date.parse(right.at))
      .slice(-PI_MONITOR_SERVER_LATENCY_LIMIT);
  });
  return {
    version: 1,
    updatedAt: Number(value && value.updatedAt) || 0,
    servers,
  };
}

async function read_server_latency_store() {
  if (pi_monitor_server_latency_store) return pi_monitor_server_latency_store;
  pi_monitor_server_latency_store = normalize_server_latency_store(readSaved(PI_MONITOR_SERVER_LATENCY_PATH, is_record));
  return pi_monitor_server_latency_store;
}

let server_latency_saved_at = 0;

async function append_server_latency_samples(samples) {
  const safeSamples = Array.isArray(samples)
    ? samples.map((sample) => ({ key: String(sample && sample.key || "").trim().slice(0, 160), sample: normalize_server_latency_sample(sample) }))
      .filter((entry) => entry.key && entry.sample)
    : [];
  const job = async () => {
    const store = await read_server_latency_store();
    safeSamples.forEach(({ key, sample }) => {
      const history = Array.isArray(store.servers[key]) ? store.servers[key] : [];
      history.push(sample);
      store.servers[key] = history
        .sort((left, right) => Date.parse(left.at) - Date.parse(right.at))
        .slice(-PI_MONITOR_SERVER_LATENCY_LIMIT);
    });
    if (safeSamples.length) store.updatedAt = Date.now();
    if (safeSamples.length && Date.now() - server_latency_saved_at >= 300000) {
      server_latency_saved_at = Date.now();
      await fs_regular.promises.mkdir(path.dirname(PI_MONITOR_SERVER_LATENCY_PATH), { recursive: true });
      const temporaryPath = `${PI_MONITOR_SERVER_LATENCY_PATH}.${process.pid}.tmp`;
      await fs_regular.promises.writeFile(temporaryPath, `${JSON.stringify(store)}\n`, { encoding: "utf8", mode: 0o600 });
      await fs_regular.promises.rename(temporaryPath, PI_MONITOR_SERVER_LATENCY_PATH);
    }
    return store;
  };
  pi_monitor_server_latency_write = pi_monitor_server_latency_write.catch(() => {}).then(job);
  return pi_monitor_server_latency_write;
}

const CHARACTER_SETTING_KEYS = [
  "realm",
  "script",
  "typescript",
  "enabled",
  "version",
];
const GLOBAL_SETTING_KEYS = [
  "cull_versions",
  "enable_TYPECODE",
  "use_pi_shared_local_storage",
  "log_level",
];
const WEB_APP_SETTING_KEYS = [
  "enable_bwi",
  "enable_minimap",
  "expose_CODE",
  "expose_TYPECODE",
  "port",
];

let previous_cpu_totals = null;
let trio_game_data_cache = null;
let trio_game_data_source = null;
let client_update_in_progress = null;
let client_update_last_error = null;

const TRIO_BOSS_TIERS = [
  {
    label: "Bosses",
    bosses: [
      { label: "Black Scorpion", type: "bscorpion" },
      { label: "Blue Fairy", type: "bluefairy" },
      { label: "Dragold", type: "dragold" },
      { label: "Giga Crab", type: "crabxx" },
      { label: "Golden Bot", type: "goldenbot" },
      { label: "Green Fairy", type: "greenfairy" },
      { label: "Ice Golem", type: "icegolem" },
      { label: "Mimic", type: "mimic" },
      { label: "Ms. Dracul", type: "fvampire" },
      { label: "Phoenix", type: "phoenix" },
      { label: "Red Fairy", type: "redfairy" },
      { label: "Skeletor", type: "skeletor" },
      { label: "Sneaky Goblin", type: "goblin" },
      { label: "Stompy", type: "stompy" },
      { label: "Tiny Fairy", type: "tinyp" },
    ],
  },
  {
    label: "Cave & Underground",
    bosses: [
      { label: "Franky", type: "franky" },
      { label: "Mr. Dracul", type: "mvampire" },
      { label: "Pink Goblin", type: "pinkgoblin" },
      { label: "Rebel Harpy", type: "rharpy" },
      { label: "Rime Djinn", type: "rimedjinn" },
    ],
  },
  {
    label: "Dungeons & Keyed",
    groups: [
      {
        label: "Lair of the Dark Mage",
        bosses: [
          { label: "Dark Mage", type: "xmagex" },
        ],
      },
      {
        label: "Mystical Forest",
        bosses: [
          { label: "Pale Dino", type: "paledino" },
        ],
      },
      {
        label: "The Crypt",
        bosses: [
          { label: "Angel", type: "a8" },
          { label: "Bill", type: "a2" },
          { label: "Elena", type: "a5" },
          { label: "Lestat", type: "a3" },
          { label: "Lucinda", type: "a7" },
          { label: "Marceline", type: "a6" },
          { label: "Orlok", type: "a4" },
          { label: "Spike", type: "a1" },
        ],
      },
      {
        label: "The Spider Den",
        bosses: [
          { label: "Black Spider Queen", type: "spiderbl" },
          { label: "Brown Spider Queen", type: "spiderbr" },
          { label: "Red Spider Queen", type: "spiderr" },
        ],
      },
      {
        label: "The Tomb",
        bosses: [
          { label: "Protector of Darkness", type: "gpurplepro" },
          { label: "Protector of Fire", type: "gredpro" },
          { label: "Protector of Frost", type: "gbluepro" },
          { label: "Protector of Nature", type: "ggreenpro" },
        ],
      },
      {
        label: "Underground [West]",
        bosses: [
          { label: "Many Eye", type: "manyeye" },
        ],
      },
    ],
    bosses: [
      { label: "Angel", type: "a8" },
      { label: "Bill", type: "a2" },
      { label: "Black Spider Queen", type: "spiderbl" },
      { label: "Brown Spider Queen", type: "spiderbr" },
      { label: "Dark Mage", type: "xmagex" },
      { label: "Elena", type: "a5" },
      { label: "Lestat", type: "a3" },
      { label: "Lucinda", type: "a7" },
      { label: "Many Eye", type: "manyeye" },
      { label: "Marceline", type: "a6" },
      { label: "Orlok", type: "a4" },
      { label: "Pale Dino", type: "paledino" },
      { label: "Protector of Darkness", type: "gpurplepro" },
      { label: "Protector of Fire", type: "gredpro" },
      { label: "Protector of Frost", type: "gbluepro" },
      { label: "Protector of Nature", type: "ggreenpro" },
      { label: "Red Spider Queen", type: "spiderr" },
      { label: "Spike", type: "a1" },
    ],
  },
  {
    label: "Halloween Event",
    bosses: [
      { label: "Gargoyle", type: "gargoyle" },
      { label: "Green Jr.", type: "greenjr" },
      { label: "Headless Horseman", type: "horseman" },
      { label: "Jr.", type: "jr" },
      { label: "Mr. Green", type: "mrgreen" },
      { label: "Mr. Pumpkin", type: "mrpumpkin" },
      { label: "Slenderman", type: "slenderman" },
    ],
  },
  {
    label: "Holiday / Seasonal Event",
    bosses: [
      { label: "Grinch", type: "grinch" },
      { label: "Love Goo", type: "pinkgoo" },
      { label: "Rudolph", type: "rudolph" },
      { label: "Snowman", type: "snowman" },
      { label: "Tiger", type: "tiger" },
      { label: "Wabbit", type: "wabbit" },
    ],
  },
  {
    label: "Goobrawl Event",
    bosses: [
      { label: "Brawl Goo", type: "bgoo" },
      { label: "Rainbow Goo", type: "rgoo" },
    ],
  },
];

async function read_trio_game_data() {
  const versions = await game_files.available_versions();
  const version = versions[0];
  if (!Number.isInteger(version)) throw new Error("No cached Adventure Land client data is available");
  if (trio_game_data_cache && trio_game_data_cache.version === version) return trio_game_data_cache;
  const data_path = game_files.locate_game_file("/data.js", version);
  const source = await fs_regular.promises.readFile(data_path, "utf8");
  const context = {};
  vm.runInNewContext(`${source}\n;this.__adventure_land_data = G;`, context, { timeout: 5000 });
  const monsters = context.__adventure_land_data && context.__adventure_land_data.monsters;
  if (!monsters || typeof monsters !== "object") throw new Error("Cached Adventure Land data has no monster catalog");
  const game_data = context.__adventure_land_data || {};
  trio_game_data_source = game_data;
  const copy_value = (value) => {
    try { return JSON.parse(JSON.stringify(value)); } catch (_) { return null; }
  };
  const choices = Object.entries(monsters)
    .filter(([, monster]) => monster && !monster.stationary && !monster.immune && !monster.special && !monster.cooperative && Number(monster.hp || 0) > 0 && Number(monster.xp || 0) > 0 && !(Number(monster.respawn) < 0))
    .map(([type, monster]) => ({ type, name: String(monster.name || type), hp: Number(monster.hp || 0), attack: Number(monster.attack || 0), xp: Number(monster.xp || 0) }))
    .sort((left, right) => left.hp - right.hp || left.name.localeCompare(right.name))
    .map((monster, index) => ({ ...monster, tier: index + 1 }));
  const bestiary = Object.entries(monsters)
    .map(([id, monster]) => ({
      id,
      name: String(monster && monster.name || id),
      hp: Number(monster && monster.hp || 0),
      attack: Number(monster && monster.attack || 0),
      xp: Number(monster && monster.xp || 0),
      range: Number(monster && monster.range || 0),
       respawn: Number(monster && monster.respawn || 0),
      achievements: copy_value(monster && monster.achievements) || [],
       skin: String(monster && monster.skin || id),
       drops: copy_value(game_data.drops?.monsters?.[id]) || [],
       definition: copy_value(monster) || {},
     }))
    .filter((monster) => monster.hp > 0 || monster.xp > 0)
    .sort((left, right) => left.name.localeCompare(right.name));
  const items = Object.entries(game_data.items || {})
    .map(([id, item]) => ({
      id,
      name: String(item && item.name || id),
      type: String(item && item.type || "item"),
      skin: String(item && (item.skin || item.skin_a) || id),
      value: Number(item && item.g || 0),
      stack: Number(item && item.s || 0),
      grade: Number(item && item.grade || 0),
      explanation: String(item && item.explanation || ""),
      definition: copy_value(item) || {},
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const gear_drop_types = new Set(["weapon", "helmet", "chest", "pants", "shoes", "gloves", "shield", "source", "quiver", "ring", "amulet", "belt", "earring", "cape", "orb", "tome", "misc_offhand"]);
  const nested_drop_tables = game_data.drops || {};
  const quick_gear_drop_info = choices.map((monster) => {
    const tables = [];
    const monster_drops = nested_drop_tables.monsters || {};
    if (monster_drops[monster.type]) tables.push(monster_drops[monster.type]);
    let home = (nested_drop_tables.monsters_home_server || {})[monster.type];
    if (!home && game_data.drops_home && game_data.drops_home.monsters) home = game_data.drops_home.monsters[monster.type];
    if (!home && game_data.drops_home) home = game_data.drops_home[monster.type];
    if (home) tables.push(home);
    const monster_maps = Object.entries(game_data.maps || {}).filter(([, map]) => map && !map.ignore && !map.instance && !map.pvp && !map.event &&
      (map.monsters || []).some((pack) => pack && pack.type === monster.type && pack.count !== 0)).map(([name]) => name);
    const map_drops = nested_drop_tables.maps || {};
    ["global_static", "global", ...monster_maps].forEach((name) => { if (map_drops[name]) tables.push(map_drops[name]); });
    const found = new Set();
    const generic_tables = new Set(["glitch", "lglitch"]);
    const nested = (name) => nested_drop_tables[name] || (nested_drop_tables.monsters || {})[name] || (nested_drop_tables.maps || {})[name] || (game_data.drops_home || {})[name];
    const visit = (table, seen, depth) => {
      if (!Array.isArray(table) || depth > 4) return;
      table.forEach((drop) => {
        if (!Array.isArray(drop) || drop.length < 2) return;
        const kind = drop[1];
        if (kind === "open") {
          const name = drop[2];
          if (!name || generic_tables.has(name) || seen.has(name)) return;
          const child = nested(name);
          if (child) { const next_seen = new Set(seen); next_seen.add(name); visit(child, next_seen, depth + 1); }
          return;
        }
        const item = game_data.items && game_data.items[kind];
        if (!item || kind === "empty") return;
        if (item.upgrade || item.compound || gear_drop_types.has(item.type)) found.add(kind);
      });
    };
    tables.forEach((table) => visit(table, new Set(), 0));
    return { type: monster.type, gear: Array.from(found).map((id) => ({
      id,
      name: String(game_data.items[id] && game_data.items[id].name || id),
      type: String(game_data.items[id] && game_data.items[id].type || "item"),
      tier: Number.isFinite(Number(game_data.items[id] && game_data.items[id].tier)) ? Number(game_data.items[id].tier) : null,
    })).sort((left, right) => left.name.localeCompare(right.name)) };
  });
  const skills = Object.entries(game_data.skills || {})
    .map(([id, skill]) => ({
      id,
      name: String(skill && skill.name || id),
      type: String(skill && skill.type || "ability"),
      skin: String(skill && skill.skin || id),
      classes: Array.isArray(skill && skill.class) ? skill.class.map(String) : [],
      range: Number(skill && skill.range || 0),
      mp: Number(skill && skill.mp || 0),
      cooldown: Number(skill && skill.cooldown || 0),
      explanation: String(skill && skill.explanation || ""),
      definition: copy_value(skill) || {},
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const classes = Object.entries(game_data.classes || {})
    .map(([id, definition]) => ({
      id,
      name: String(definition && definition.name || id),
      description: String(definition && definition.description || ""),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
  trio_game_data_cache = {
    ok: true,
    version,
    monsters: choices,
    bestiary,
    items,
    dropInfo: quick_gear_drop_info,
    levels: copy_value(game_data.levels) || {},
    skills,
    classes,
    bossTiers: TRIO_BOSS_TIERS,
    drops: { maps: copy_value(game_data.drops?.maps) || {}, tables: opened_drop_tables(game_data.drops, copy_value), spawns: monster_maps(game_data.maps) },
    craft: copy_value(game_data.craft) || {},
    vendorPrices: town_vendor_prices(game_data),
  };
  return trio_game_data_cache;
}

/** The tables that a drop can open, such as a weapon box, by name. */
function opened_drop_tables(drops, copy_value) {
  const found = {};
  const visit = (table) => (Array.isArray(table) ? table : []).forEach((drop) => {
    if (!Array.isArray(drop) || drop[1] !== "open" || found[drop[2]] || !Array.isArray(drops[drop[2]])) return;
    found[drop[2]] = copy_value(drops[drop[2]]);
    visit(drops[drop[2]]);
  });
  [...Object.values(drops?.monsters || {}), ...Object.values(drops?.maps || {})].forEach(visit);
  return found;
}

/** On which open maps each monster lives. */
function monster_maps(maps) {
  const found = {};
  for (const [name, map] of Object.entries(maps || {})) {
    if (!map || map.ignore || map.instance || map.pvp) continue;
    for (const pack of map.monsters || []) if (pack && pack.type && pack.count !== 0) (found[pack.type] = found[pack.type] || []).includes(name) || found[pack.type].push(name);
  }
  return found;
}

/** What the town vendors sell for up to 100,000 gold, with the price. The Merchant buys the same for Leo's recipes. */
function town_vendor_prices(game_data) {
  const prices = {};
  for (const { id } of game_data.maps?.main?.npcs || []) {
    const npc = game_data.npcs?.[id];
    if (npc?.role !== "merchant") continue;
    for (const name of npc.items || []) {
      const price = Number(game_data.items?.[name]?.g);
      if (price > 0 && price <= 100000) prices[name] = price;
    }
  }
  return prices;
}

function read_trio_item_details(item_id, class_name) {
  const game_data = trio_game_data_source;
  const id = String(item_id || "");
  const definition = game_data && game_data.items && Object.prototype.hasOwnProperty.call(game_data.items, id) && game_data.items[id];
  if (!definition) return null;
  const item_class = game_data.classes && game_data.classes[class_name] ? class_name : "";
  const version = trio_game_data_cache && trio_game_data_cache.version;
  const export_root = path.join(PI_PROJECT_ROOT, "client", "export");
  let version_root = path.join(export_root, String(version), "js", "progression");
  if (!fs_regular.existsSync(path.join(version_root, "stats.js"))) {
    const candidates = fs_regular.readdirSync(export_root).filter((name) => /^\d+$/.test(name))
      .sort((a, b) => Number(b) - Number(a))
      .filter((name) => fs_regular.existsSync(path.join(export_root, name, "js", "progression", "stats.js")));
    if (candidates.length) version_root = path.join(export_root, candidates[0], "js", "progression");
  }
  const stats = require(path.join(version_root, "stats.js"));
  const sources = require(path.join(version_root, "sources.js")).get(game_data);
  const helpers = stats.helpers(game_data, { doublehandTypes: [], characterSlots: [] });
  const round = Math.round;
  const itemValue = (level) => {
    let value = definition.cash && definition.g || definition.g;
    if (definition.markup) value /= definition.markup;
    if (definition.compound && level) {
      const grades = definition.grades || [11, 12];
      for (let i = 1; i <= level; i++) {
        let grade = 0;
        if (i > grades[1]) grade = 2;
        else if (i > grades[0]) grade = 1;
        if (definition.cash) value *= 1.5;
        else value *= 3.2;
        if (definition.type !== "booster") value += Number(game_data.items["cscroll" + grade]?.g || 0) / 2.4;
        else value *= 0.75;
      }
    }
    if (definition.upgrade && level) {
      const grades = definition.grades || [11, 12];
      let scrollValue = 0;
      for (let i = 1; i <= level; i++) {
        let grade = 0;
        if (i > grades[1]) grade = 2;
        else if (i > grades[0]) grade = 1;
        scrollValue += Number(game_data.items["scroll" + grade]?.g || 0) / 2;
        if (i >= 7) value *= 3, scrollValue *= 1.32;
        else if (i === 6) value *= 2.4;
        else if (i >= 4) value *= 2;
        if (i === 9) value *= 2.64, value += 400000;
        if (i === 10) value *= 5;
        if (i === 12) value *= 0.8;
      }
      value += scrollValue;
    }
    return round(value) || 0;
  };
  const levels = [];
  const maxLevel = definition.upgrade || definition.compound ? 15 : 0;
  for (let level = 0; level <= maxLevel; level++) {
    const actual = { name: id, level };
    const grade = helpers.itemGrade(actual);
    levels.push({ level, grade, value: itemValue(level), properties: helpers.itemProperties(actual, item_class ? { class: item_class } : undefined) });
    if ((definition.upgrade || definition.compound) && grade === 4) break;
  }
  const npcLocations = sources.locations;
  const itemSources = sources.sources(id).map((source) => {
    const npc = source.npc && game_data.npcs && game_data.npcs[source.npc];
    const locations = (npcLocations[source.npc] || []).map((location) => ({ map: location.map, mapName: game_data.maps?.[location.map]?.name || location.map, position: location.position }));
    const enriched = { ...source, npcName: npc && (npc.name || source.npc) || source.npc, npcSkin: npc && npc.skin || null };
    if (locations.length) enriched.locations = locations;
    if (source.monster) {
      enriched.monsterName = game_data.monsters?.[source.monster]?.name || source.monster;
      enriched.monsterMaps = Object.entries(game_data.maps || {}).filter(([, map]) => !map.ignore && (map.monsters || []).some((spawn) => spawn.type === source.monster && spawn.count > 0)).map(([mapName, map]) => ({ map: mapName, mapName: map.name || mapName }));
    }
    if (source.map) enriched.mapName = game_data.maps?.[source.map]?.name || source.map;
    if (source.name && game_data.items[source.name]) enriched.itemName = game_data.items[source.name].name || source.name;
    if (source.token) enriched.tokenName = game_data.items[source.token]?.name || source.token;
    if (source.recipe) {
      const recipe = game_data.craft?.[source.recipe];
      enriched.recipeName = source.recipe;
      enriched.inputs = (recipe?.items || []).map((ingredient) => ({ quantity: ingredient[0], name: ingredient[1], itemName: game_data.items[ingredient[1]]?.name || ingredient[1], level: ingredient[2] || 0 }));
    }
    return enriched;
  });
  const uses = sources.uses(id).map((recipeId) => {
    const recipe = game_data.craft?.[recipeId];
    return { recipe: recipeId, output: recipe?.output?.name || recipeId, outputName: game_data.items[recipe?.output?.name || recipeId]?.name || recipeId, cost: recipe?.cost || 0 };
  });
  return {
    ok: true,
    version,
    item: { id, name: definition.name || id, type: definition.type || "item", skin: definition.skin || definition.skin_a || id, definition },
    levels,
    sources: itemSources,
    uses,
    progression: {
      method: definition.compound ? "compound" : definition.upgrade ? "upgrade" : null,
      upgradeNpc: game_data.npcs?.newupgrade ? { id: "newupgrade", name: game_data.npcs.newupgrade.name || "Upgrade NPC", skin: game_data.npcs.newupgrade.skin } : null,
      scrollShop: game_data.npcs?.scrolls ? { id: "scrolls", name: game_data.npcs.scrolls.name || "Scrolls", skin: game_data.npcs.scrolls.skin } : null,
    },
  };
}

async function read_account_mail(session, account) {
  if (!session) throw new Error("Account session is not configured");
  const owned = new Set((account && account.characters || []).map((character) =>
    String(character && character.name || "").toLowerCase().replace(/\s/g, ""),
  ));
  const messages = new Map();
  const cursors = new Set();
  let cursor = null;
  do {
    const raw = await fetch_remote("https://adventure.land/api/pull_mail", {
      method: "POST",
      headers: {
        Cookie: "auth=" + session,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(cursor ? { cursor } : {}),
    });
    if (!raw.ok) throw new Error("Mail request failed: " + raw.status);
    const payload = await raw.json();
    if (payload && payload.failed) throw new Error(payload.reason || "Mail request failed");
    const page = Array.isArray(payload) ? payload.find((entry) => entry && entry.type === "mail") : null;
    if (!page || !Array.isArray(page.mail)) throw new Error("Mail response was malformed");
    page.mail.forEach((mail) => {
      if (!mail || !mail.id || !owned.has(String(mail.to || "").toLowerCase().replace(/\s/g, ""))) return;
      let item = mail.item || null;
      if (typeof item === "string") {
        try { item = JSON.parse(item); } catch (_) { item = null; }
      }
      messages.set(String(mail.id), {
        id: String(mail.id),
        from: String(mail.fro || mail.from || ""),
        to: String(mail.to || ""),
        subject: String(mail.subject || ""),
        message: String(mail.message || ""),
        sent: mail.sent || null,
        taken: mail.taken === true,
        item: item && typeof item === "object" ? item : null,
      });
    });
    cursor = page.more ? page.cursor : null;
    if (cursor && cursors.has(cursor)) throw new Error("Mail pagination repeated a cursor");
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return {
    ok: true,
    updatedAt: Date.now(),
    count: messages.size,
    messages: [...messages.values()].sort((left, right) => Date.parse(right.sent || 0) - Date.parse(left.sent || 0)),
  };
}

function read_cpu_totals() {
  if (os_regular.platform() !== "linux") return null;
  try {
    const line = fs_regular
      .readFileSync("/proc/stat", "utf8")
      .split(/\r?\n/)
      .find((entry) => /^cpu\s/.test(entry));
    if (!line) return null;
    const values = line.trim().split(/\s+/).slice(1).map(Number);
    if (values.length < 4 || values.some((value) => !Number.isFinite(value))) return null;
    return {
      steal: values[7] || 0,
      total: values.slice(0, 8).reduce((sum, value) => sum + value, 0),
      idle: values[3] + (values[4] || 0),
    };
  } catch (_) {
    return null;
  }
}

function disk_snapshot() {
  try {
    const stats = fs_regular.statfsSync("/");
    const block_size = Number(stats.bsize || stats.frsize || 4096);
    const total = Number(stats.blocks) * block_size;
    const available = Number(stats.bavail ?? stats.bfree) * block_size;
    if (!Number.isFinite(total) || !Number.isFinite(available) || total <= 0) return null;
    const used = Math.max(0, total - available);
    return {
      path: "/",
      totalBytes: total,
      availableBytes: available,
      usedBytes: used,
      usedPercent: (used / total) * 100,
    };
  } catch (_) {
    return null;
  }
}

const TELEMETRY_SAMPLE_MS = 5000;
const TELEMETRY_MAX_POINTS = 120;
const httpTelemetry = {
  totalRequests: 0,
  droppedRequests: 0,
  failedRequests: 0,
  durationSumMs: 0,
  durationCount: 0,
  windowAccepted: 0,
  windowSent: 0,
  bytes: { stream: 0, storage: 0, other: 0 },
  traffic: [],
  windowDurationSumMs: 0,
  windowDurationCount: 0,
  lastSampleAt: Date.now(),
  history: [],
};
let httpTelemetryTimer = null;

function sampleHttpTelemetry() {
  const now = Date.now();
  const elapsedSec = Math.max(0.5, (now - httpTelemetry.lastSampleAt) / 1000);
  const { stream, storage, other } = httpTelemetry.bytes;
  httpTelemetry.traffic.push({ start: httpTelemetry.lastSampleAt, stream, storage, other });
  if (httpTelemetry.traffic.length > 5) httpTelemetry.traffic.shift();
  const avgMs = httpTelemetry.windowDurationCount > 0
    ? httpTelemetry.windowDurationSumMs / httpTelemetry.windowDurationCount
    : 0;
  httpTelemetry.history.push({
    ts: now,
    acceptedPerSec: Math.round((httpTelemetry.windowAccepted / elapsedSec) * 100) / 100,
    sentPerSec: Math.round((httpTelemetry.windowSent / elapsedSec) * 100) / 100,
    bytesPerSec: Math.round((stream + storage + other) / elapsedSec),
    avgDurationMs: Math.round(avgMs * 10) / 10,
  });
  if (httpTelemetry.history.length > TELEMETRY_MAX_POINTS) {
    httpTelemetry.history.splice(0, httpTelemetry.history.length - TELEMETRY_MAX_POINTS);
  }
  httpTelemetry.windowAccepted = 0;
  httpTelemetry.windowSent = 0;
  httpTelemetry.bytes = { stream: 0, storage: 0, other: 0 };
  httpTelemetry.windowDurationSumMs = 0;
  httpTelemetry.windowDurationCount = 0;
  httpTelemetry.lastSampleAt = now;
}

function ensureHttpTelemetryTimer() {
  if (httpTelemetryTimer) return;
  httpTelemetry.lastSampleAt = Date.now();
  httpTelemetryTimer = setInterval(sampleHttpTelemetry, TELEMETRY_SAMPLE_MS);
  if (typeof httpTelemetryTimer.unref === "function") httpTelemetryTimer.unref();
}

function recordHttpTelemetryMiddleware(req, res, next) {
  ensureHttpTelemetryTimer();
  const startedAt = process.hrtime.bigint();
  httpTelemetry.windowAccepted += 1;
  const is_stream = String(req.url).startsWith("/pi-monitor/spectator/stream");
  const bucket = is_stream ? "stream" : String(req.url).startsWith("/pi-storage/") ? "storage" : "other";
  let finalized = false;
  const origWrite = res.write;
  const origEnd = res.end;
  res.write = function (chunk, encoding, cb) {
    if (chunk) httpTelemetry.bytes[bucket] += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk, typeof encoding === "string" ? encoding : undefined);
    return origWrite.apply(this, arguments);
  };
  res.end = function (chunk, encoding, cb) {
    if (chunk) httpTelemetry.bytes[bucket] += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk, typeof encoding === "string" ? encoding : undefined);
    return origEnd.apply(this, arguments);
  };
  const finalize = (aborted) => {
    if (finalized) return;
    finalized = true;
    const durMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    httpTelemetry.totalRequests += 1;
    httpTelemetry.windowSent += 1;
    if (is_stream) return;
    httpTelemetry.durationSumMs += durMs;
    httpTelemetry.durationCount += 1;
    httpTelemetry.windowDurationSumMs += durMs;
    httpTelemetry.windowDurationCount += 1;
    if (aborted || res.statusCode === 429 || res.statusCode === 503) httpTelemetry.droppedRequests += 1;
    else if (res.statusCode >= 500) httpTelemetry.failedRequests += 1;
  };
  res.on("finish", () => finalize(false));
  res.on("close", () => finalize(!res.writableEnded));
  next();
}

/** Count body bytes when written, including open streams. The reverse proxy may compress the response further. */
function network_snapshot(feed) {
  const { traffic, bytes, lastSampleAt } = httpTelemetry;
  const windowMs = Math.max(1, Date.now() - (traffic[0]?.start ?? lastSampleAt));
  const rate = key => Math.round(traffic.reduce((sum, point) => sum + point[key], bytes[key]) * 1000 / windowMs);
  return { ...feed.stats(), windowMs, streamBytesPerSec: rate("stream"),
    storageBytesPerSec: rate("storage"), otherBytesPerSec: rate("other") };
}

function telemetry_snapshot() {
  const avgDurationMs = httpTelemetry.durationCount > 0
    ? Math.round((httpTelemetry.durationSumMs / httpTelemetry.durationCount) * 10) / 10
    : 0;
  return {
    totalRequests: httpTelemetry.totalRequests,
    droppedRequests: httpTelemetry.droppedRequests,
    failedRequests: httpTelemetry.failedRequests,
    avgDurationMs,
    sampleIntervalMs: TELEMETRY_SAMPLE_MS,
    history: httpTelemetry.history.slice(),
  };
}

function resource_snapshot() {
  const cpu_list = os_regular.cpus();
  const cpu_count = Math.max(1, cpu_list.length || 1);
  const load_average = os_regular.loadavg();
  const current_cpu_totals = read_cpu_totals();
  let cpu_percent = null, steal_percent = null;
  if (current_cpu_totals && previous_cpu_totals) {
    const total_delta = current_cpu_totals.total - previous_cpu_totals.total;
    const idle_delta = current_cpu_totals.idle - previous_cpu_totals.idle;
    if (total_delta > 0) {
      const stolen = Math.max(0, current_cpu_totals.steal - previous_cpu_totals.steal);
      steal_percent = 100 * stolen / total_delta;
      cpu_percent = Math.max(0, 100 * (total_delta - idle_delta - stolen) / total_delta);
    }
  }
  previous_cpu_totals = current_cpu_totals;

  const memory_total = os_regular.totalmem();
  const memory_free = os_regular.freemem();
  const memory_used = Math.max(0, memory_total - memory_free);
  const process_memory = process.memoryUsage();
  return {
    ok: true,
    version: 1,
    checkedAtUtc: new Date().toISOString(),
    host: {
      hostname: os_regular.hostname(),
      platform: os_regular.platform(),
      release: os_regular.release(),
      arch: os_regular.arch(),
      cpuCount: cpu_count,
      cpuModel: (cpu_list[0] && cpu_list[0].model) || null,
      uptimeSeconds: os_regular.uptime(),
    },
    cpu: {
      utilizationPercent: cpu_percent,
      stealPercent: steal_percent,
      normalizedLoadPercent: Math.min(100, (load_average[0] / cpu_count) * 100),
      loadAverage: load_average,
    },
    memory: {
      totalBytes: memory_total,
      availableBytes: memory_free,
      usedBytes: memory_used,
      usedPercent: (memory_used / memory_total) * 100,
    },
    disk: disk_snapshot(),
    process: {
      pid: process.pid,
      rssBytes: process_memory.rss,
      heapUsedBytes: process_memory.heapUsed,
      heapTotalBytes: process_memory.heapTotal,
      nodeVersion: process.version,
    },
    telemetry: telemetry_snapshot(),
  };
}

function empty_pi_monitor_settings() {
  return { version: 1, global: {}, characters: {} };
}

function read_pi_monitor_settings() {
  try {
    const parsed = readSaved(PI_MONITOR_SETTINGS_PATH, is_record);
    return {
      version: 1,
      global: parsed && parsed.global && typeof parsed.global === "object" ? parsed.global : {},
      characters:
        parsed && parsed.characters && typeof parsed.characters === "object"
          ? parsed.characters
          : {},
      ...(parsed && parsed.lone_wolf && Array.isArray(parsed.lone_wolf.members) && { lone_wolf: parsed.lone_wolf }),
      ...(parsed && Array.isArray(parsed.lone_wolf_events) && { lone_wolf_events: parsed.lone_wolf_cave ? parsed.lone_wolf_events : [...new Set([...parsed.lone_wolf_events, "cave"])] }),
      lone_wolf_cave: true,
      ...(parsed && parsed.lone_wolf_schedule && typeof parsed.lone_wolf_schedule === "object" && { lone_wolf_schedule: parsed.lone_wolf_schedule }),
      ...(parsed && typeof parsed.lone_wolf_name === "string" && { lone_wolf_name: parsed.lone_wolf_name }),
      ...(parsed && parsed.group_hunt && Array.isArray(parsed.group_hunt.crew) && parsed.group_hunt.before && Array.isArray(parsed.group_hunt.before.members) && { group_hunt: parsed.group_hunt }),
    };
  } catch (_) {
    return empty_pi_monitor_settings();
  }
}

function write_pi_monitor_settings(settings) {
  const temporary_path = PI_MONITOR_SETTINGS_PATH + ".tmp";
  fs_regular.writeFileSync(temporary_path, JSON.stringify(settings, null, 2) + "\n", "utf8");
  fs_regular.renameSync(temporary_path, PI_MONITOR_SETTINGS_PATH);
}

function apply_pi_monitor_settings(cfg, settings) {
  const global = settings && settings.global && typeof settings.global === "object"
    ? settings.global
    : {};
  for (const key of GLOBAL_SETTING_KEYS) {
    if (Object.prototype.hasOwnProperty.call(global, key)) cfg[key] = global[key];
  }
  if (!cfg.web_app || typeof cfg.web_app !== "object") cfg.web_app = {};
  const web_app = global.web_app && typeof global.web_app === "object" ? global.web_app : {};
  for (const key of WEB_APP_SETTING_KEYS) {
    if (Object.prototype.hasOwnProperty.call(web_app, key)) cfg.web_app[key] = web_app[key];
  }
  const characters = settings && settings.characters && typeof settings.characters === "object"
    ? settings.characters
    : {};
  for (const [name, saved] of Object.entries(characters)) {
    if (!saved || typeof saved !== "object") continue;
    if (!cfg.characters || typeof cfg.characters !== "object") cfg.characters = {};
    const character = cfg.characters[name] || (cfg.characters[name] = {
      realm: saved.realm || "EUI",
      script: saved.script || "caracAL/examples/crabs.js",
      typescript: saved.typescript || null,
      enabled: saved.enabled === true,
      version: saved.version ?? 0,
    });
    for (const key of CHARACTER_SETTING_KEYS) {
      if (Object.prototype.hasOwnProperty.call(saved, key)) character[key] = saved[key];
    }
    if (Object.prototype.hasOwnProperty.call(saved, "stopped")) {
      character.stopped = saved.stopped === true;
    }
  }
}

function settings_error(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalize_script_path(value, field) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const normalized = String(value).trim().replaceAll("\\", "/");
  if (
    normalized.length > 512 ||
    normalized.startsWith("/") ||
    normalized.includes("../") ||
    normalized.includes("..\\") ||
    normalized.includes("\0")
  ) {
    throw settings_error(`${field} must be a relative CODE path`);
  }
  return normalized;
}

function normalize_character_settings_patch(raw_patch) {
  const patch = raw_patch && typeof raw_patch === "object" ? raw_patch : {};
  const normalized = {};
  if (Object.prototype.hasOwnProperty.call(patch, "realm")) {
    const realm = String(patch.realm || "").trim();
    if (!realm || realm.length > 64 || /[\\/\0]/.test(realm)) {
      throw settings_error("realm must be a valid server key");
    }
    normalized.realm = realm;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "enabled")) {
    if (typeof patch.enabled !== "boolean") throw settings_error("enabled must be true or false");
    normalized.enabled = patch.enabled;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "version")) {
    const version = String(patch.version ?? "").trim();
    if (!version) {
      normalized.version = 0;
    } else if (/^-?\d+$/.test(version)) {
      normalized.version = Number(version);
    } else if (version.length <= 128 && !/[\\/\0]/.test(version)) {
      normalized.version = version;
    } else {
      throw settings_error("version must be a numeric or named client version");
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "script")) {
    normalized.script = normalize_script_path(patch.script, "script");
  }
  if (Object.prototype.hasOwnProperty.call(patch, "typescript")) {
    normalized.typescript = normalize_script_path(patch.typescript, "typescript");
  }
  if (normalized.script) normalized.typescript = null;
  else if (normalized.typescript) normalized.script = null;
  return normalized;
}

function normalize_global_settings_patch(raw_patch) {
  const patch = raw_patch && typeof raw_patch === "object" ? raw_patch : {};
  const normalized = {};
  for (const key of ["cull_versions", "enable_TYPECODE", "use_pi_shared_local_storage"]) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      if (typeof patch[key] !== "boolean") throw settings_error(`${key} must be true or false`);
      normalized[key] = patch[key];
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, "log_level")) {
    const log_level = String(patch.log_level || "").trim().toLowerCase();
    if (!["debug", "info", "warn", "error"].includes(log_level)) {
      throw settings_error("log_level must be debug, info, warn, or error");
    }
    normalized.log_level = log_level;
  }
  const web_app_patch = patch.web_app && typeof patch.web_app === "object" ? patch.web_app : {};
  const web_app = {};
  for (const key of ["enable_bwi", "enable_minimap", "expose_CODE", "expose_TYPECODE"]) {
    if (Object.prototype.hasOwnProperty.call(web_app_patch, key)) {
      if (typeof web_app_patch[key] !== "boolean") throw settings_error(`web_app.${key} must be true or false`);
      web_app[key] = web_app_patch[key];
    }
  }
  if (Object.prototype.hasOwnProperty.call(web_app_patch, "port")) {
    const port = Number(web_app_patch.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw settings_error("web_app.port must be an integer from 1 to 65535");
    }
    web_app.port = port;
  }
  if (Object.keys(web_app).length) normalized.web_app = web_app;
  return normalized;
}

function local_code_root() {
  const configured = String(process.env.ADVENTURELAND_CODE_ROOT || "").trim();
  return configured
    ? path.resolve(configured)
    : path.join(PI_PROJECT_ROOT, "CODE", "adventureland");
}

function collect_local_javascript_files(directory, relative_directory, result) {
  let entries;
  try {
    entries = fs_regular.readdirSync(directory, { withFileTypes: true });
  } catch (_) {
    return;
  }
  entries.sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }));
  for (const entry of entries) {
    if (!entry.name || entry.name.startsWith(".")) continue;
    const absolute = path.join(directory, entry.name);
    const relative = path.posix.join(relative_directory, entry.name);
    if (entry.isDirectory()) {
      collect_local_javascript_files(absolute, relative, result);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".js")) {
      result.add(path.posix.join("adventureland", relative));
    }
  }
}

function local_javascript_code_paths() {
  const code_root = local_code_root();
  const paths = new Set();
  for (const folder of ["codes", "characters", "headless"]) {
    collect_local_javascript_files(path.join(code_root, folder), folder, paths);
  }
  paths.delete("adventureland/headless/AccountCodeMap.js");
  return [...paths].sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}

function monitor_settings_snapshot(cfg, character_manage) {
  const web_app = cfg.web_app && typeof cfg.web_app === "object" ? cfg.web_app : {};
  return {
    version: 1,
    globals: {
      cull_versions: cfg.cull_versions !== false,
      enable_TYPECODE: cfg.enable_TYPECODE === true,
      use_pi_shared_local_storage: cfg.use_pi_shared_local_storage !== false,
      log_level: cfg.log_level || "info",
      web_app: {
        enable_bwi: web_app.enable_bwi === true,
        enable_minimap: web_app.enable_minimap === true,
        expose_CODE: web_app.expose_CODE === true,
        expose_TYPECODE: web_app.expose_TYPECODE === true,
        port: Number(web_app.port) || 0,
      },
    },
    characters: Object.entries(character_manage || {})
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([name, character]) => ({
        name,
        settings: {
          realm: character.realm || "",
          enabled: character.enabled !== false,
          version: character.version ?? 0,
          script: character.script || "",
          typescript: character.typescript || "",
        },
       })),
    codePaths: local_javascript_code_paths(),
    editable: {
      global: [...GLOBAL_SETTING_KEYS, "web_app.enable_bwi", "web_app.enable_minimap", "web_app.expose_CODE", "web_app.expose_TYPECODE", "web_app.port"],
      character: [...CHARACTER_SETTING_KEYS],
    },
    security: {
      session: "hidden",
      log_sinks: "not editable from the browser",
    },
    restartRequiredForGlobalChanges: true,
  };
}

function read_monitor_window_layout() {
  try {
    const value = JSON.parse(fs_regular.readFileSync(MONITOR_WINDOW_LAYOUT_PATH, "utf8"));
    return value && typeof value === "object" && Array.isArray(value.windows)
      ? { version: 1, windows: value.windows }
      : { version: 1, windows: [] };
  } catch (_) {
    return { version: 1, windows: [] };
  }
}

function finite_layout_number(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalize_monitor_window_layout(value, allowed_names) {
  const seen = new Set();
  const windows = Array.isArray(value && value.windows) ? value.windows : [];
  return {
    version: 1,
    windows: windows
      .map((window_value) => {
        const name = String(window_value && window_value.name || "");
        if (!name || seen.has(name) || !allowed_names.has(name)) return null;
        seen.add(name);
        return {
          name,
          left: Math.max(-2000, Math.min(10000, finite_layout_number(window_value.left, 24))),
          top: Math.max(-2000, Math.min(10000, finite_layout_number(window_value.top, 58))),
          width: Math.max(360, Math.min(4000, finite_layout_number(window_value.width, 760))),
          height: Math.max(260, Math.min(4000, finite_layout_number(window_value.height, 540))),
        };
      })
      .filter(Boolean),
  };
}

function write_monitor_window_layout(layout) {
  const temporary_path = MONITOR_WINDOW_LAYOUT_PATH + ".tmp";
  fs_regular.writeFileSync(temporary_path, JSON.stringify(layout, null, 2) + "\n", "utf8");
  fs_regular.renameSync(temporary_path, MONITOR_WINDOW_LAYOUT_PATH);
}

function local_storage_snapshot(local_storage, storage_mode = SHARED_STORAGE_MODE, project = entries => entries) {
  const entries = {};
  if (local_storage && typeof local_storage.entries === "function") {
    for (const [key, value] of local_storage.entries()) {
      entries[String(key)] = String(value);
    }
  }
  const sorted_entries = {};
  Object.keys(entries).sort().forEach((key) => {
    sorted_entries[key] = entries[key];
  });
  const projected = project(sorted_entries);
  const revision = crypto.createHash("sha1");
  for (const [key, value] of Object.entries(projected)) revision.update(key + "\0" + storage_print(key, value) + "\n");
  return {
    version: 1,
    storageMode: storage_mode,
    sharedWithPiClient: is_pi_shared_storage(storage_mode),
    revision: revision.digest("hex"),
    entries: projected,
  };
}

/** Fingerprint of one stored value. The last few values of a key are remembered, since each kind of view may show another cut of it, so what did not change is not hashed again. */
function storage_print(key, value) {
  const storage_prints = storage_print.known ||= new Map();
  let known = storage_prints.get(key);
  if (!known) {
    if (storage_prints.size > 4000) storage_prints.clear();
    storage_prints.set(key, known = []);
  }
  const match = known.find((entry) => entry.value === value);
  if (match) return match.print;
  const print = crypto.createHash("sha1").update(value).digest("base64");
  known.unshift({ value, print });
  known.length = Math.min(known.length, 4);
  return print;
}

/** Leaves out the logs that no open window shows: 1 the Merchant's, 2 Ponty's, 4 the fighters'. */
function without_logs(entries, logs) {
  return Object.fromEntries(Object.entries(entries).filter(([key]) =>
    !(!(logs & 1) && key.endsWith(".MerchantActivityLog.entries") || !(logs & 2) && key.endsWith(".MerchantPontyLog.entries") || !(logs & 4) && key.endsWith(".TrioBase.activityLog"))));
}

/** The dashboard windows' share of the storage: no joined metrics, no replaced formats, and one long history per character only while a window with graphs is open. */
function window_storage_entries(entries, metrics, logs = 7) {
  return Object.fromEntries(Object.entries(without_logs(entries, logs)).filter(([key]) => {
    const old = /^(.*CaracAL\.\w+)\.v1$/.exec(key);
    if (old && entries[old[1] + ".v2"] || /(?:^|\.)CaracAL\.TrioMetrics\.v\d$/.test(key)) return false;
    const history = /^(.+)\.(?:CaracAL\.Metrics\.v\d|Trio\.metricsData)$/.exec(key);
    return !history || metrics && (key.endsWith("metricsData") || !entries[history[1] + ".Trio.metricsData"]);
  }));
}

/** The Live page's share of the storage: no logs, price history or old formats, which it never reads. */
function lite_storage_entries(entries) {
  const lite = {}, small_trio_metrics = lite_storage_entries.trioMetrics ||= { raw: null, text: null };
  for (const [key, value] of Object.entries(entries)) {
    if (/(?:\.|^)CaracAL\.Metrics\.v2$|activityLog$|ActivityLog\.entries$|PontyLog\.entries$|watchdogLog$|CaracAL\.MarketTrends\.v1$|Trio\.metrics(?:Data|State)$|FarmMetrics\.(?!deaths$)|Trio\.warriorState$/.test(key)) continue;
    const old = /^(.*CaracAL\.(?:Metrics|TrioMetrics|Loot|Bank|Dashboard))\.v1$/.exec(key);
    if (old && entries[old[1] + ".v2"]) continue;
    if (/(?:\.|^)CaracAL\.TrioMetrics\.v2$/.test(key)) {
      if (small_trio_metrics.raw === value) { lite[key] = small_trio_metrics.text; continue; }
      try {
        const whole = JSON.parse(value);
        const small = Object.fromEntries(Object.entries(whole).filter(([, part]) => part === null || typeof part !== "object"));
        if (whole.killsByMonster) small.killsByMonster = whole.killsByMonster;
        if (whole.goldRates) small.goldRates = whole.goldRates;
        lite[key] = JSON.stringify(small);
        Object.assign(small_trio_metrics, { raw: value, text: lite[key] });
      } catch (_) { }
      continue;
    }
    lite[key] = value;
  }
  return lite;
}

const storage_versions = {
  known: new Map(),
  changes(snapshot, since, scope = "", previous) {
    const revision = scope + snapshot.revision;
    const prior = previous && this.known.get(scope + previous.revision);
    const prints = this.known.get(revision) || new Map(Object.entries(snapshot.entries).map(([key, value]) =>
      [key, prior && previous.entries[key] === value && prior.has(key) ? prior.get(key) : storage_print(key, value)]));
    const before = typeof since === "string" && this.known.get(scope + since);
    this.known.delete(revision);
    this.known.set(revision, prints);
    while (this.known.size > 60) this.known.delete(this.known.keys().next().value);
    if (!before) return null;
    return {
      base: since,
      entries: Object.fromEntries(Object.entries(snapshot.entries).filter(([key]) => before.get(key) !== prints.get(key))),
      removed: [...before.keys()].filter((key) => !prints.has(key)),
    };
  },
};

const STORAGE_BASES = 8;

/**
 * STORAGE_BASES older pictures of the quickly changing records are kept, so that several pages that ask at different moments all get only the changed fields.
 * Share one synchronous projection per storage generation, never across accounts, permissions or view types.
 */
function create_storage_reader(publicEntries) {
  const versions = { known: new Map(), changes: storage_versions.changes };
  const projections = new Map(), bases = new Map(), counts = {};
  let source, mode, account, generation;
  const read = (store, storageMode, owner, authenticated, query) => {
    if (source !== store || mode !== storageMode || account !== owner) {
      versions.known.clear();
      bases.clear();
      projections.clear();
      source = store;
      mode = storageMode;
      account = owner;
    }
    if (query.focus !== undefined) {
      const name = String(query.focus);
      if (!name || name.length > 128 || /[.\x00-\x1f]/.test(name)) return { ok: false, error: "Invalid character" };
      const gear = query.ack !== undefined;
      const projected = local_storage_snapshot(store, storageMode, raw => {
        const entries = authenticated ? raw : publicEntries(raw);
        const result = {};
        if (gear) {
          const key = name + ".CaracAL.gearAck";
          try {
            const { id, ok, reason } = JSON.parse(entries[key] || "null") || {};
            if (authenticated && id && id === query.ack) result[key] = JSON.stringify({ id, ok, reason });
          } catch {}
          return result;
        }
        for (const key of [name + ".CaracAL.Metrics.v2", name + ".Trio.metricsData", "CaracAL.TrioMetrics.v2"]) {
          if (!entries[key]) continue;
          try {
            const record = JSON.parse(entries[key]);
            const joined = key === "CaracAL.TrioMetrics.v2";
            const data = joined ? record?.members?.[name]?.metrics : record;
            if (!data) continue;
            const metrics = {};
            for (const field of ["startedAt", "sessionStartedAt", "updatedAt", "kills", "lootGold", "goldEarned", "xpEarned", "xpGained", "damage", "largestGoldDrop", "itemTotals", "itemCounts", "killsByMonster", "mobKills", "totals", "goldPerHour", "xpPerHour", "dps", "killsPerHour"]) {
              if (data[field] !== undefined) metrics[field] = data[field];
            }
            result[key] = JSON.stringify(joined ? { members: { [name]: { metrics } } } : metrics);
          } catch {}
        }
        return result;
      });
      const revision = JSON.stringify([account || "", authenticated, name, gear ? String(query.ack) : "", projected.revision]);
      return query.revision === revision ? { ok: true, revision, changed: false } :
        { ok: true, revision, changed: true, entries: projected.entries };
    }
    const view = query.lite === "1" ? "lite" : query.metrics === undefined ? "full" : query.metrics === "1" ? "metrics" : "windows";
    const liveFields = view === "lite" && query.fields === "1";
    const compact = liveFields || ((view === "windows" || view === "metrics") && /^[0-7]$/.test(query.logs));
    const scope = (authenticated ? "private:" : "public:") + view + ":" + (liveFields ? "fields" : compact ? query.logs : "");
    const current = store.generation;
    let previous;
    if (!Number.isSafeInteger(current) || generation !== current) {
      previous = projections.get(scope);
      projections.clear();
      generation = current;
    }
    let snapshot = projections.get(scope);
    if (!snapshot) {
      snapshot = local_storage_snapshot(store, storageMode, entries => {
        const logs = compact ? Number(query.logs) : 7;
        if (view === "lite") entries = lite_storage_entries(entries);
        if (view === "windows") entries = window_storage_entries(entries, false, logs);
        if (view === "metrics") entries = without_logs(entries, logs);
        if (!authenticated) entries = publicEntries(entries);
        return view === "metrics" ? window_storage_entries(entries, true, logs) : entries;
      });
      projections.set(scope, snapshot);
    }
    const count = counts[(authenticated ? "owner " : "visitor ") + view + (liveFields ? " live" : "")] ||= { asked: 0, unchanged: 0, first: 0, missed: 0, changed: 0, patched: 0, whole: 0, characters: 0 };
    count.asked += 1;
    if (query.revision === snapshot.revision) {
      count.unchanged += 1;
      const { entries, ...metadata } = snapshot;
      return { ok: true, ...metadata, changed: false };
    }
    const delta = versions.changes(snapshot, query.since, scope, previous);
    if (compact) {
      const base = delta && bases.get(scope + delta.base);
      if (base) {
        for (const [key, raw] of Object.entries(delta.entries)) {
          if (!base[key]) continue;
          try {
            const old = JSON.parse(base[key]), next = JSON.parse(raw);
            if (!old || !next || Array.isArray(next) || typeof next !== "object") continue;
            const patch = { fields: {}, remove: Object.keys(old).filter(k => !Object.hasOwn(next, k)) };
            for (const k of Object.keys(next)) {
              if (!liveFields && k === "entries" && Array.isArray(next.entries) && Array.isArray(old.entries) && next.entries.length) {
                const offset = old.entries.findIndex(row => row?.at === next.entries[0]?.at);
                let count = 0;
                while (offset >= 0 && count < next.entries.length && offset + count < old.entries.length &&
                  JSON.stringify(old.entries[offset + count]) === JSON.stringify(next.entries[count])) count++;
                if (count) {
                  patch.rows = [offset, count, next.entries.slice(count)];
                  continue;
                }
              }
              if (JSON.stringify(old[k]) !== JSON.stringify(next[k])) patch.fields[k] = next[k];
            }
            if (JSON.stringify(patch).length >= raw.length) continue;
            (delta.patches ||= {})[key] = patch;
            delete delta.entries[key];
          } catch {}
        }
      }
      const own = scope + snapshot.revision, held = bases.get(own) || Object.fromEntries(Object.entries(snapshot.entries)
        .filter(([key]) => liveFields ? /\.(Trio\.state|CaracAL\.Dashboard\.v2)$/.test(key) :
          /\.(Trio\.state|TrioBase\.activityLog|Merchant(Activity|Ponty)Log\.entries)$/.test(key)));
      bases.delete(own);
      bases.set(own, held);
      while (bases.size > STORAGE_BASES) bases.delete(bases.keys().next().value);
    }
    count[delta ? "changed" : query.since ? "missed" : "first"] += 1;
    if (delta) {
      count.patched += Object.keys(delta.patches || {}).length;
      count.whole += Object.keys(delta.entries).length;
    }
    for (const value of Object.values((delta || snapshot).entries)) count.characters += value.length;
    return { ok: true, ...snapshot, ...delta, changed: true };
  };
  /** How often each kind of view asked, what it got, and how many characters of whole values that were. At most ten kinds. */
  read.counts = () => ({ ...counts });
  return read;
}

function clear_local_storage_entries(local_storage) {
  const keys = typeof local_storage?.entries === "function"
    ? Array.from(local_storage.entries(), ([key]) => key)
    : [];
  if (typeof local_storage?.clear === "function") {
    local_storage.clear();
  } else {
    keys.forEach((key) => local_storage.delete(key));
  }
  return keys.length;
}

function partition(a, fun) {
  const ret = [[], []];
  for (let i = 0; i < a.length; i++)
    if (fun(a[i])) ret[0].push(a[i]);
    else ret[1].push(a[i]);
  return ret;
}

function migrate_old_storage(path, localStorage) {
  let file_contents;
  try {
    file_contents = fs_regular.readFileSync(path, "utf8");
  } catch (err) {
    log.info(
      { type: "ls_migration_none", path },
      "localStorage migration unnecessary",
    );
    return;
  }
  if (file_contents.length > 0) {
    const json_object = JSON.parse(file_contents);
    for (let [key, value] of Object.entries(json_object)) {
      localStorage.set(key, value);
    }
    log.info(
      { type: "ls_migration", path, value: Object.keys(json_object).length },
      "localStorage migrated",
    );
  }
  fs_regular.unlinkSync(path);
  log.info({ type: "ls_migration_done", path }, "old localStorage deleted");
  return;
}

const PI_CLIENT_EXPORT_ROOT = path.join(PI_PROJECT_ROOT, "client", "export");
const CLIENT_VERSION_REQUEST_HEADERS = {
  "user-agent": "CaracALPlus-client-cache-check/1.0",
};

function parse_client_version(value) {
  const match = String(value || "").match(/\d+/);
  return match ? Number(match[0]) : null;
}

async function read_local_client_versions() {
  let entries = [];
  try {
    entries = await fs_regular.promises.readdir(PI_CLIENT_EXPORT_ROOT, {
      withFileTypes: true,
    });
  } catch (error) {
    if (error && error.code === "ENOENT") return [];
    throw error;
  }
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => parse_client_version(entry.name))
    .filter((version) => Number.isInteger(version))
    .sort((left, right) => right - left);
}

async function fetch_client_version_source(url) {
  const response = await fetch(url, {
    headers: CLIENT_VERSION_REQUEST_HEADERS,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}`);
  }
  return response.text();
}

let client_update_check = { at: 0, answer: null };

/** The game's pages are read once in five minutes for everybody who asks. */
function shared_client_update_check() {
  if (!client_update_check.answer || Date.now() - client_update_check.at > 300000) {
    const check = client_update_check = { at: Date.now(), answer: check_pi_client_update() };
    check.answer.catch(() => { if (client_update_check === check) client_update_check = { at: 0, answer: null }; });
  }
  return client_update_check.answer;
}

async function check_pi_client_update() {
  const [homepage, comm] = await Promise.all([
    fetch_client_version_source("https://adventure.land/"),
    fetch_client_version_source("https://adventure.land/comm"),
  ]);
  const homepageMatch = homepage.match(/game\.js\?v=([0-9]+)/);
  const commMatch = comm.match(/var\s+VERSION\s*=\s*['\"]([0-9]+)/);
  const homepageVersion = homepageMatch ? Number(homepageMatch[1]) : null;
  const commVersion = commMatch ? Number(commMatch[1]) : null;
  const latestVersion = commVersion || homepageVersion;
  if (!Number.isInteger(latestVersion)) {
    throw new Error("Adventure Land did not publish a recognizable client version");
  }

  const fullClientVersions = await read_local_client_versions();
  const configuredClientVersion = parse_client_version(process.env.CLIENT_VERSION);
  const fullClientVersion = configuredClientVersion || fullClientVersions[0] || null;
  const runtimeVersions = await game_files.available_versions();
  const runtimeClientVersion = runtimeVersions[0] || null;

  return {
    ok: true,
    checkedAtUtc: new Date().toISOString(),
    remote: {
      latestVersion,
      homepageVersion,
      commVersion,
    },
    fullClient: {
      activeVersion: fullClientVersion,
      latestCachedVersion: fullClientVersions[0] || null,
      cachedVersions: fullClientVersions,
      needsUpdate: fullClientVersion === null || fullClientVersion < latestVersion,
      source: "client/export",
    },
    caracALRuntime: {
      latestCachedVersion: runtimeClientVersion,
      cachedVersions: runtimeVersions,
      needsUpdate: runtimeClientVersion === null || runtimeClientVersion < latestVersion,
      source: "vendor/caracAL/game_files",
    },
    needsUpdate:
      fullClientVersion === null ||
      fullClientVersion < latestVersion ||
      runtimeClientVersion === null ||
      runtimeClientVersion < latestVersion,
  };
}

function server_endpoint(server) {
  const raw_address = String(
    server && (server.address || server.addr || server.host || server.hostname) || "",
  ).trim();
  if (!raw_address) return null;
  let parsed;
  try {
    parsed = new URL(
      /^[a-z][a-z\d+.-]*:\/\//i.test(raw_address)
        ? raw_address
        : `https://${raw_address}`,
    );
  } catch (_) {
    return null;
  }
  const host = String(parsed.hostname || "").replace(/^\[|\]$/g, "");
  const port = Number(
    server.port ||
      parsed.port ||
      (parsed.protocol === "http:" || parsed.protocol === "ws:" ? 80 : 443),
  );
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    host,
    port,
    display: `${host.includes(":") ? `[${host}]` : host}:${port}`,
  };
}

function probe_server_latency(server) {
  const endpoint = server_endpoint(server);
  const result = {
    key: String(server && server.key || ""),
    name: String(server && (server.name || server.key) || "Unknown server"),
    endpoint: endpoint && endpoint.display,
    status: endpoint ? "checking" : "unavailable",
    pingMs: null,
    error: endpoint ? null : "The server did not publish a reachable address",
  };
  if (!endpoint) return Promise.resolve(result);

  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    let settled = false;
    let socket;
    const finish = (status, error = null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
      resolve({
        ...result,
        status,
        pingMs: status === "online" ? Math.round(elapsedMs * 10) / 10 : null,
        error,
      });
    };
    socket = net.createConnection({ host: endpoint.host, port: endpoint.port });
    socket.setTimeout(5000, () => finish("timeout", "Connection timed out"));
    socket.once("connect", () => finish("online"));
    socket.once("error", (error) => finish("offline", error && (error.code || error.message) || "Connection failed"));
  });
}

let server_latency_check = { at: 0, answer: null };

/** One measurement serves everybody who has the window open: it is made again after 25 seconds. */
function shared_server_latency(servers) {
  if (!server_latency_check.answer || Date.now() - server_latency_check.at > 25000) {
    const check = server_latency_check = { at: Date.now(), answer: check_server_latency(servers) };
    check.answer.catch(() => { if (server_latency_check === check) server_latency_check = { at: 0, answer: null }; });
  }
  return server_latency_check.answer;
}

async function check_server_latency(servers) {
  if (!Array.isArray(servers)) throw new Error("Adventure Land server information is not available");
  const checkedAtUtc = new Date().toISOString();
  const results = await Promise.all(servers.map((server) => probe_server_latency(server)));
  let history = normalize_server_latency_store(null);
  try {
    history = await append_server_latency_samples(results.map((server) => ({
      key: server.key,
      at: checkedAtUtc,
      pingMs: server.pingMs,
      status: server.status,
    })));
  } catch (_) {
    history = await read_server_latency_store();
  }
  return {
    ok: true,
    checkedAtUtc,
    host: process.env.PI_HOST_LABEL || "current host",
    measurement: "TCP connection latency from the CaracAL host",
    timeoutMs: 5000,
    history: {
      version: history.version,
      updatedAt: history.updatedAt,
      servers: history.servers,
    },
    servers: results,
  };
}

/** Asks the game client, which runs on its own, to start again with the current files and settings. */
async function restart_game_client() {
  const client_origin = String(process.env.PI_CLIENT_CONTROL_ORIGIN || "http://localhost:8088").replace(/\/$/, "");
  const service_secret = String(process.env.PI_AUTH_SECRET || "");
  let client_restarted = false;
  let client_restart_error = null;
  if (service_secret) {
    try {
      const response = await fetch(`${client_origin}/__pi_client_restart`, {
        method: "POST",
        headers: { "x-pi-service-secret": service_secret },
        signal: AbortSignal.timeout(5000),
      });
      client_restarted = response.ok;
      if (!response.ok) client_restart_error = `client restart returned HTTP ${response.status}`;
    } catch (error) {
      client_restart_error = error && error.message ? error.message : String(error);
    }
  } else {
    client_restart_error = "PI_AUTH_SECRET is not configured for the internal client restart request";
  }
  return { client_restarted, client_restart_error };
}

async function restart_after_client_update(result) {
  const { client_restarted, client_restart_error } = await restart_game_client();
  setTimeout(() => (process.env.CARACAL_LAUNCHER ? process.emit("SIGTERM", "SIGTERM") : process.exit(0)), 1200);
  return { ...result, restartRequested: true, clientRestarted: client_restarted, clientRestartError: client_restart_error };
}

function account_code_sync_summary(stdout, stderr) {
  const lines = `${String(stdout || "")}\n${String(stderr || "")}`
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return (lines[lines.length - 1] || "CODE Sync completed.").slice(0, 1000);
}

function account_code_sync_configuration_error() {
  const token = String(process.env.AL_CODE_API_TOKEN || "").trim();
  if (!token) {
    return "CODE Sync is not configured on this host. Set AL_CODE_API_TOKEN in config/code-sync.env, then restart CaracAL.";
  }
  if (!/^mcp_[A-Za-z0-9_-]+$/.test(token)) {
    return "CODE Sync has an invalid Adventure Land API token. It must start with mcp_.";
  }
  return null;
}

function run_account_code_sync() {
  if (account_code_sync_in_progress) return account_code_sync_in_progress;
  const configurationError = account_code_sync_configuration_error();
  if (configurationError) return Promise.reject(new Error(configurationError));
  account_code_sync_in_progress = new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = child_process.spawn(
      process.execPath,
      [ACCOUNT_CODE_SYNC_PATH, "--root", PI_PROJECT_ROOT, "--quiet"],
      {
        cwd: PI_PROJECT_ROOT,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, ACCOUNT_CODE_SYNC_TIMEOUT_MS);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("close", (code, signal) => {
      clearTimeout(timeout);
      if (timedOut) {
        reject(new Error(`CODE Sync timed out after ${ACCOUNT_CODE_SYNC_TIMEOUT_MS / 60000} minutes.`));
        return;
      }
      if (code !== 0) {
        const detail = account_code_sync_summary(stdout, stderr);
        reject(new Error(detail || `CODE Sync exited with code ${code || "unknown"}${signal ? ` (${signal})` : ""}.`));
        return;
      }
      resolve({
        summary: account_code_sync_summary(stdout, stderr),
        durationMs: Date.now() - startedAt,
      });
    });
  }).finally(() => {
    account_code_sync_in_progress = null;
  });
  return account_code_sync_in_progress;
}

function install_monitor_wrapper(
  bwi_instance,
  get_monitor_controls,
  get_local_storage,
  get_storage_mode,
  get_monitor_settings,
  get_account_info,
  get_account_session,
  broadcast_local_storage,
) {
  if (!bwi_instance || !bwi_instance.app || !bwi_instance.router) return;
  const wrapper = express.Router();
  wrapper.use(recordHttpTelemetryMiddleware);
  const wrapperRoot = path.join(__dirname, "..");
  wrapper.get("/", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "monitor-index.html"));
  });
  wrapper.get("/pi-monitor-bridge.js", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "pi-monitor-bridge.js"), {
      cacheControl: false,
      headers: { "Cache-Control": "no-cache" },
    });
  });
  wrapper.get("/pi-site.js", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.type("text/javascript").send(site_config.script({ CARACAL_TEAM: JSON.parse(process.env.CARACAL_TEAM || "{}"), CARACAL_SITE: site_config.site() }));
  });
  wrapper.get("/fonts/inpin-hongmengti.ttf", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "fonts", "inpin-hongmengti.ttf"), {
      headers: { "Cache-Control": "public, max-age=2592000, immutable" },
    }, (error) => { if (error && !res.headersSent) res.status(404).send("Not found"); });
  });
  wrapper.get("/pi-monitor/spectator/snapshot", (req, res) => {
    if (req.query.bosses === "1") {
      res.setHeader("Cache-Control", "no-store");
      return bossRadar().then((radar) => res.json(radar), () => res.status(502).json({ error: "The boss list of the other servers is not available" }));
    }
    if (req.query.latency === "1") {
      res.setHeader("Cache-Control", "no-store");
      return res.json({ characters: latencyRows(latencyReports),
        network: pi_auth.authenticated(req) ? network_snapshot(spectatorFeed) : undefined });
    }
    if (req.query.timers === "1") {
      res.setHeader("Cache-Control", "no-store");
      return res.json({ realms: timerSnapshot(bossReports) });
    }
    const out = {};
    for (const [k, v] of spectatorFeed.frames.entries()) out[k] = v;
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ ok: true, frames: out });
  });
  let spectator_streams = 0;
  wrapper.get("/pi-monitor/spectator/stream", (req, res) => {
    const wanted = typeof req.query.character === "string" && req.query.character.trim() ? req.query.character.trim() : "";
    const view = typeof req.query.view === "string" ? req.query.view.trim() : null;
    if (spectator_streams >= 100 || view === null && !pi_auth.authenticated(req)) return res.status(view === null ? 401 : 503).json({ ok: false, error: view === null ? "Sign in for the whole feed" : "Too many viewers at the moment" });
    spectator_streams += 1;
    res.once("close", () => { spectator_streams -= 1; });
    const packed = view !== null && /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...(packed && { "Content-Encoding": "gzip", Vary: "Accept-Encoding" }),
    });
    res.flushHeaders?.();
    if (view === null) return spectatorFeed.subscribe(res, wanted);
    const delta = req.query.gearDelta === "1";
    const rows = req.query.nearby === "1";
    if (!packed) return spectatorFeed.subscribeSlim(res, view, 1000, delta, false, rows);
    const zip = zlib.createGzip({ level: 1 });
    zip.pipe(res);
    const leave = spectatorFeed.subscribeSlim(zip, view, 1000, delta, true, rows);
    res.once("close", () => { leave(); zip.destroy(); });
  });
  const sprite_resources = {
    "common-functions": "/js/common_functions.js",
    "legacy-functions": "/js/old_common_functions.js",
    data: "/data.js",
    html: "/js/html.js",
  };
  wrapper.get("/pi-sprite/:resource", async (req, res) => {
    const resource = sprite_resources[req.params.resource];
    if (!resource) return res.status(404).send("Unknown sprite resource");
    try {
      const versions = await game_files.available_versions();
      const version = versions[0];
      if (!Number.isInteger(version)) return res.status(503).send("Sprite data is not cached");
      const resource_path = path.resolve(game_files.locate_game_file(resource, version));
      return res.sendFile(resource_path, {
        headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
      });
    } catch (error) {
      return res.status(503).send(error && error.message ? error.message : "Sprite data is unavailable");
    }
  });
  wrapper.get("/pi-script-dashboards.js", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "pi-script-dashboards.js"), {
      cacheControl: false,
      headers: { "Cache-Control": "no-cache" },
    });
  });
  wrapper.use(express.json({ limit: "4mb" }));
  const read_storage = create_storage_reader(entries => pi_auth.filter_public_storage_entries(entries));
  const browser_writes = new Map();
  wrapper.get("/pi-storage/state", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const local_storage = get_local_storage && get_local_storage();
    if (!local_storage) return res.status(503).json({ ok: false, error: "Storage is not ready" });
    const storage_mode = get_storage_mode ? get_storage_mode() : SHARED_STORAGE_MODE;
    const authenticated = pi_auth.authenticated(req);
    const state = read_storage(local_storage, storage_mode, get_account_info?.(), authenticated, req.query);
    if (!authenticated || !req.query.writer || !is_pi_shared_storage(storage_mode)) return res.json(state);
    const writer = browser_writes.has(req.query.writer) ? req.query.writer : crypto.randomUUID();
    const ack = browser_writes.get(writer) || 0;
    browser_writes.delete(writer);
    if (browser_writes.size >= 128) browser_writes.delete(browser_writes.keys().next().value);
    browser_writes.set(writer, ack);
    return res.json({ ...state, writer, ack });
  });
  wrapper.post("/pi-storage/clear-all", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    const local_storage = get_local_storage && get_local_storage();
    if (!controls || typeof controls.stop_all !== "function") return res.status(503).json({ ok: false, error: "CaracAL controls are not ready" });
    if (!local_storage) return res.status(503).json({ ok: false, error: "Storage is not ready" });
    const storage_mode = get_storage_mode ? get_storage_mode() : SHARED_STORAGE_MODE;
    if (!is_pi_shared_storage(storage_mode)) {
      return res.status(409).json({
        ok: false,
        error: "Shared server storage is disabled by CaracAL configuration",
        storageMode: storage_mode,
        sharedWithPiClient: false,
      });
    }
    try {
      const stopped = await controls.stop_all();
      const cleared_count = clear_local_storage_entries(local_storage);
      browser_writes.clear();
      if (typeof broadcast_local_storage === "function") {
        broadcast_local_storage({
          type: "stor",
          op: "clear",
          ident: "ls",
          storage_mode,
        });
      }
      return res.json({
        ok: true,
        ...local_storage_snapshot(local_storage, storage_mode),
        changed: true,
        completed: true,
        stoppedCharacters: stopped,
        stoppedCount: Array.isArray(stopped) ? stopped.length : 0,
        clearedCount: cleared_count,
      });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-monitor/activity", async (req, res) => {
    try {
      const store = await read_monitor_activity_store();
      const revision = monitor_activity_revision();
      if (req.query.revision === revision) return res.json({ ok: true, unchanged: true, native: true, revision });
      const clientBoot = req.query.revision ? String(req.query.revision).split("-")[0] : "";
      const reset = Boolean(clientBoot && clientBoot !== String(monitor_activity_boot));
      const since = reset ? Number.NaN : Date.parse(String(req.query.since || ""));
      if (!Number.isFinite(since)) return res.json({ ok: true, ...store, native: true, revision, ...(reset ? { reset: true } : {}) });
      const newer = (events) => (Array.isArray(events) ? events.filter((event) => Date.parse(event?.time) >= since) : events);
      return res.json({ ok: true, ...store, native: true, revision, characters: Object.fromEntries(Object.entries(store.characters || {}).map(([name, events]) => [name, newer(events)])) });
    } catch (error) {
      return res.status(503).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.post("/pi-monitor/activity", (req, res) => res.json({ ok: true, native: true }));
  wrapper.get("/pi-monitor/drops", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!drop_tracker) return res.json({ ok: true, version: 1, startedAt: null, updatedAt: null, totalChests: 0, totalItems: 0, mobs: {} });
    res.json({ ok: true, ...drop_tracker.summary(req.query.since) });
  });
  wrapper.post("/pi-monitor/drops/reset", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!drop_tracker) return res.status(503).json({ ok: false, error: "Drop tracker not ready." });
    const result = drop_tracker.reset(req.body);
    if (result === false) return res.status(400).json({ ok: false, error: "Choose a tracked monster or explicitly reset all." });
    if (!result) return res.status(500).json({ ok: false, error: "Could not save reset. Counts are unchanged." });
    res.json({ ok: true, ...drop_tracker.summary() });
  });
  wrapper.get("/pi-monitor/stats", async (req, res) => {
    try {
      if (req.query.ledger !== undefined) {
        res.setHeader("Cache-Control", "no-store");
        if (goldLedger.outdated()) {
          try { await read_trio_game_data(); goldLedger.refine(trio_game_data_source); } catch (error) { console.warn("Ledger: %s", error.message); }
        }
        return res.json({ ok: true, ...goldLedger.read(Number(req.query.ledger) || 0, 1000, req.query.after === undefined ? undefined : Number(req.query.after)) });
      }
      const store = { ...await read_monitor_stats_store() };
      if (Number(req.query.since) > 0) {
        res.setHeader("Cache-Control", "no-store");
        return res.json({ ok: true, ...require("../src/MonitorStatsSummary").monitorStatsReport(store, Number(req.query.since)) });
      }
      if (req.query.summary !== "1" && typeof pi_auth !== "undefined" && !pi_auth.authenticated(req)) return res.status(403).json({ ok: false, error: "Sign in for the whole history" });
      if (req.query.summary === "1") {
        const now = Date.now();
        const monthStart = Number(req.query.monthStart);
        const key = JSON.stringify([2, store.updatedAt, Math.floor(now / 60000), monthStart, Boolean(typeof pi_auth !== "undefined" && pi_auth?.authenticated?.(req))]);
        if (req.query.revision === key) return res.json({ ok: true, revision: key, unchanged: true });
        const existing = monitorStatsResponseCache.get(key);
        if (existing) {
          const cached = await existing;
          if (typeof res.set === "function") {
            res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
          }
          if (typeof res.type === "function" && typeof res.send === "function" && typeof cached._json === "string") {
            return res.type("application/json").send(cached._json);
          }
          return res.json(cached);
        }
        const pending = (async () => {
          const projection = await monitorStatsResponse({ ...store, earnings: store.earnings?.slice() }, { now, monthStart });
          const charSeries = {};
          const allSamples = Array.isArray(store.samples) ? store.samples : [];
          const cutoff7d = now - 7 * 86400000;
          const cutoff24h = now - 24 * 3600000;
          const cutoff6h = now - 6 * 3600000;
          const cutoff90m = now - 90 * 60000;
          const recentSamples = allSamples.filter((s) => {
            const t = Date.parse(s?.at);
            return Number.isFinite(t) && t >= cutoff7d;
          });
          for (let i = 0; i < recentSamples.length; i += 1) {
            const s = recentSamples[i];
            const t = Date.parse(s.at);
            const isLast = i === recentSamples.length - 1;
            if (!isLast) {
              if (t < cutoff24h && i % 60 !== 0) continue;
              if (t >= cutoff24h && t < cutoff6h && i % 15 !== 0) continue;
              if (t >= cutoff6h && t < cutoff90m && i % 5 !== 0) continue;
            }
            (s.characters || []).forEach((ch) => {
              const name = ch?.name;
              if (!name) return;
              const xp = Number.isFinite(Number(ch.xpGained)) ? Number(ch.xpGained) : null;
              const dEntry = ch.damage && ch.damage[name];
              let dmg = null;
              if (dEntry && typeof dEntry === "object") {
                const parts = [dEntry.damage, dEntry.damageReturn, dEntry.reflect].filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 0);
                if (parts.length) dmg = parts.reduce((sum, v) => sum + v, 0);
              } else if (typeof dEntry === "number" && Number.isFinite(dEntry)) {
                dmg = dEntry;
              }
              if (xp === null && dmg === null) return;
              if (!charSeries[name]) charSeries[name] = [];
              charSeries[name].push([t, xp, dmg]);
            });
          }
          const payload = { ok: true, version: store.version, updatedAt: store.updatedAt,
            ...projection, charSeries, revision: key, collector: pi_monitor_stats_collector?.state || null };

          if (typeof res.type === "function" && typeof res.send === "function") {
            Object.defineProperty(payload, "_json", { value: JSON.stringify(payload), enumerable: false });
          }
          return payload;
        })();
        if (monitorStatsResponseCache.size >= 4) monitorStatsResponseCache.clear();
        monitorStatsResponseCache.set(key, pending);
        let payload;
        try { payload = await pending; }
        catch (error) {
          if (monitorStatsResponseCache.get(key) === pending) monitorStatsResponseCache.delete(key);
          throw error;
        }
        if (typeof res.set === "function") {
          res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        }
        if (typeof res.type === "function" && typeof res.send === "function") {
          return res.type("application/json").send(payload._json);
        }
        return res.json(payload);
      }
      const since = Date.parse(String(req.query.since || ""));
      const until = Date.parse(String(req.query.until || ""));
      const samples = store.samples.filter((sample) =>
        (!Number.isFinite(since) || Date.parse(sample.at) >= since)
        && (!Number.isFinite(until) || Date.parse(sample.at) <= until),
      );
      return res.json({ ok: true, version: store.version, updatedAt: store.updatedAt, samples, goldHistory: store.goldHistory, collector: pi_monitor_stats_collector?.state || null });
    } catch (error) {
      return res.status(503).json({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  });
  wrapper.post("/pi-monitor/stats", (req, res) => {
    return res.status(410).json({ ok: false, error: "Statistics are collected by the coordinator; browser writes are retired." });
  });
  const sync_pi_storage = (req, res) => {
    const local_storage = get_local_storage && get_local_storage();
    if (!local_storage) return res.status(503).json({ ok: false, error: "Storage is not ready" });
    const storage_mode = get_storage_mode ? get_storage_mode() : SHARED_STORAGE_MODE;
    if (!is_pi_shared_storage(storage_mode)) {
      return res.status(409).json({
        ok: false,
        error: "Shared server storage is disabled by CaracAL configuration",
        storageMode: storage_mode,
        sharedWithPiClient: false,
      });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const write = body.write;
    if (write) {
      if (!pi_auth.authenticated(req) || !browser_writes.has(write.id) ||
          !Number.isSafeInteger(write.seq) || write.seq <= 0 || body.clear) {
        return res.status(409).json({ ok: false, resetWriter: true });
      }
      const ack = browser_writes.get(write.id);
      if (ack >= write.seq) return res.json({ ok: true, changed: false, ack });
    }
    const expected = body.expected || {};
    const cartKeys = Object.keys(body.set || {}).filter(key => key.endsWith(".MerchantStand.cart"));
    if (cartKeys.some(key => !Object.hasOwn(expected, key)) ||
        Object.entries(expected).some(([key, value]) => (local_storage.get(key) ?? null) !== value)) {
      return res.status(409).json({ ok: false, error: "The cart or pending orders changed on another device. Review the latest entries and try again." });
    }
    const queues = {};
    for (const queueKey of Object.keys(body.set || {}).filter(key => key.endsWith(".MerchantStand.request"))) {
      try {
        queues[queueKey] = checked_orders(String(body.set[queueKey]), local_storage.get(queueKey.slice(0, -7) + "status"));
        body.set[queueKey] = queues[queueKey].text;
      } catch (error) {
        return res.status(409).json({ ok: false, error: error instanceof SyntaxError ? "Could not read the orders." : error.message });
      }
    }
    for (const cartKey of cartKeys) {
      const queueKey = cartKey.slice(0, -4) + "request";
      if (!queues[queueKey]) continue;
      try {
        const previous = new Set((JSON.parse(local_storage.get(queueKey) || "{}").jobs || []).map(job => job.id));
        const orders = queues[queueKey].jobs.filter(job => job.op === "buyfrom" && !previous.has(job.id));
        const market = pi_market_feed?.response(0, false);
        if (!orders.length || !market || Date.now() - market.updatedAt > 30000 || cart_issues(orders, market.playerStands, queues[queueKey].jobs.filter(job => previous.has(job.id))).some(Boolean))
          return res.status(409).json({ ok: false, error: "Market data changed or expired. Check out again to verify the listings." });
      } catch {
        return res.status(400).json({ ok: false, error: "Could not validate the purchase orders." });
      }
    }
    if (body.clear === true && typeof local_storage.entries === "function") {
      browser_writes.clear();
      const removed_keys = Array.from(local_storage.entries(), ([key]) => key)
        .filter((key) => !PROTECTED_SYNC_KEY.test(key));
      removed_keys.forEach((key) => local_storage.delete(key));
      if (typeof broadcast_local_storage === "function") {
        broadcast_local_storage({ type: "stor", op: "del", ident: "ls", storage_mode, data: removed_keys });
      }
    }
    const set_values = body.set && typeof body.set === "object" ? body.set : {};
    const accepted_set = {}, replaced = [];
    try {
      for (const [key, value] of Object.entries(set_values)) {
        if (!key || key.length > 512 || value === undefined || value === null) continue;
        const string_value = key === MARKET_TRENDS_KEY
          ? mergeMarketTrendStorage(local_storage.get(key), String(value))
          : String(value);
        if (cartKeys.length) replaced.push([key, local_storage.get(key)]);
        local_storage.set(key, string_value);
        if (!cartKeys.includes(key)) accepted_set[key] = string_value;
      }
    } catch (error) {
      for (const [key, before] of replaced.reverse()) {
        try {
          if (before === undefined) local_storage.delete(key);
          else local_storage.set(key, before);
        } catch (_) {}
      }
      return res.status(500).json({ ok: false, error: "The change could not be saved, nothing was ordered. Try again." });
    }
    if (Object.keys(accepted_set).length && typeof broadcast_local_storage === "function") {
      broadcast_local_storage({
        type: "stor",
        op: "set",
        ident: "ls",
        storage_mode,
        data: accepted_set,
      });
    }
    const remove_values = Array.isArray(body.remove) ? body.remove : [];
    const accepted_remove = [];
    for (const key of remove_values) {
      if (typeof key === "string" && key.length <= 512 && !PROTECTED_SYNC_KEY.test(key)) {
        local_storage.delete(key);
        accepted_remove.push(key);
      }
    }
    if (accepted_remove.length && typeof broadcast_local_storage === "function") {
      broadcast_local_storage({
        type: "stor",
        op: "del",
        ident: "ls",
        storage_mode,
        data: accepted_remove,
      });
    }
    if (write) {
      browser_writes.delete(write.id);
      browser_writes.set(write.id, write.seq);
    }
    return res.json({
      ok: true,
      ...(write && { ack: write.seq }),
      ...local_storage_snapshot(local_storage, storage_mode),
      changed: true,
    });
  };
  wrapper.put("/pi-storage/sync", sync_pi_storage);
  wrapper.post("/pi-storage/sync", sync_pi_storage);
  wrapper.get("/pi-merchant/:character/dashboard", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls || typeof controls.runner_action !== "function") {
      return res.status(503).json({ ok: false, error: "CaracAL runtime controls are not ready" });
    }
    try {
      const result = await controls.runner_action(req.params.character, "dashboard");
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 502;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-merchant/:character/stand", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls || typeof controls.runner_action !== "function") {
      return res.status(503).json({ ok: false, error: "CaracAL runtime controls are not ready" });
    }
    try {
      const result = await controls.runner_action(req.params.character, "stand");
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 502;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.post("/pi-merchant/:character/market/check", async (req, res) => {
    if (!pi_auth.authenticated(req)) return res.status(401).json({ ok: false, error: "Log in first." });
    const jobs = req.body?.jobs;
    if (!Array.isArray(jobs) || !jobs.length || jobs.length > 60 || jobs.some(job => job?.op !== "buyfrom" || !Array.isArray(job.parts)))
      return res.status(400).json({ ok: false, error: "Check between 1 and 60 purchase orders at a time." });
    if (!pi_market_feed) return res.status(503).json({ ok: false, error: "Market feed is not ready." });
    try {
      const storage = get_local_storage && get_local_storage(), waiting = JSON.parse(storage?.get(req.params.character + ".MerchantStand.request") || "{}")?.jobs || [];
      const done = JSON.parse(storage?.get(req.params.character + ".MerchantStand.status") || "{}")?.done || {};
      const issues = await pi_market_feed.check_cart(jobs, waiting.filter(job => job && !done[job.id]));
      return res.json({ ok: true, issues });
    } catch {
      return res.status(503).json({ ok: false, error: "Could not verify the market. Try again shortly." });
    }
  });
  wrapper.get("/pi-merchant/:character/market", async (req, res) => {
    const market = pi_market_feed && pi_market_feed.response(req.query.since, req.query.trends === "1", req.query.rev);
    if (market) return res.json({ ok: true, ...market });
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls || typeof controls.runner_action !== "function") {
      return res.status(503).json({ ok: false, error: "CaracAL runtime controls are not ready" });
    }
    try {
      const result = await controls.runner_action(req.params.character, "market");
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 502;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-merchant/:character/skills", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls || typeof controls.runner_action !== "function") {
      return res.status(503).json({ ok: false, error: "CaracAL runtime controls are not ready" });
    }
    try {
      const result = await controls.runner_action(req.params.character, "skills");
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 502;
      return res.status(status).json({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  });
  wrapper.post("/pi-merchant/:character/action", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls || typeof controls.runner_action !== "function") {
      return res.status(503).json({ ok: false, error: "CaracAL runtime controls are not ready" });
    }
    const action = req.body && typeof req.body.action === "string" ? req.body.action : "";
    const payload = req.body && req.body.payload && typeof req.body.payload === "object"
      ? req.body.payload
      : {};
    try {
      const result = await controls.runner_action(req.params.character, action, payload);
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 502;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-monitor/window-layout", (req, res) => {
    return res.json({ ok: true, ...read_monitor_window_layout() });
  });
  wrapper.put("/pi-monitor/window-layout", (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    const allowed_names = new Set(controls.list().map((character) => character.name));
    const layout = normalize_monitor_window_layout(req.body, allowed_names);
    try {
      write_monitor_window_layout(layout);
      return res.json({ ok: true, ...layout });
    } catch (error) {
      return res.status(500).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/character-view", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "monitor-character.html"));
  });
  wrapper.get("/pi-monitor-character.js", (req, res) => {
    res.sendFile(path.join(wrapperRoot, "pi-monitor-character.js"));
  });
  wrapper.get("/pi-control/state", (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    const activeTeam = JSON.parse(process.env.CARACAL_TEAM || "{}");
    return res.json({
      ok: true,
      characters: controls.list(),
      slots: typeof controls.slots === "function" ? controls.slots() : undefined,
      team: activeTeam.members,
      loneWolfActive: activeTeam.loneWolf === true,
      loneWolf: controls.lone_wolf(),
    });
  });
  wrapper.get("/pi-client-update/check", async (req, res) => {
    try {
      return res.json({
        ...await shared_client_update_check(),
        updateStatus: {
          inProgress: Boolean(client_update_in_progress),
          error: client_update_last_error,
        },
      });
    } catch (error) {
      return res.status(502).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-monitor/server-latency", async (req, res) => {
    try {
      const account = get_account_info && get_account_info();
      return res.json(await shared_server_latency(account && account.servers));
    } catch (error) {
      return res.status(503).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.post("/pi-client-update/apply", async (req, res) => {
    if (client_update_in_progress) {
      return res.status(202).json({ ok: true, updating: true });
    }
    client_update_last_error = null;
    client_update_in_progress = (async () => {
      try {
        const result = await update_client_cache();
        if (result.updated) {
          await restart_after_client_update(result);
        } else {
          client_update_in_progress = null;
        }
      } catch (error) {
        client_update_last_error = error && error.message ? error.message : String(error);
        console.error("Game client cache update failed:", error);
        client_update_in_progress = null;
      }
    })();
    return res.status(202).json({ ok: true, updating: true });
  });
  wrapper.get("/pi-game-data/trio", async (req, res) => {
    try {
      const catalog = await read_trio_game_data();
      const tag = 'W/"catalog-2-' + catalog.version + '"';
      res.set("ETag", tag);
      res.set("Cache-Control", "private, no-cache");
      if (req.fresh) return res.status(304).end();
      if (typeof res.type === "function" && typeof res.send === "function") {
        if (!Object.prototype.hasOwnProperty.call(catalog, "_json")) {
          Object.defineProperty(catalog, "_json", { value: JSON.stringify(catalog), enumerable: false });
        }
        return res.type("application/json").send(catalog._json);
      }
      return res.json(catalog);
    } catch (error) {
      return res.status(503).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
function read_trio_map_details(map_id) {
  const game_data = trio_game_data_source;
  if (!game_data || typeof game_data !== "object") return null;
  const id = String(map_id || "").trim();
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  const maps = game_data.maps && typeof game_data.maps === "object" ? game_data.maps : {};
  const geometries = game_data.geometry && typeof game_data.geometry === "object" ? game_data.geometry : {};
  const all_tilesets = game_data.tilesets && typeof game_data.tilesets === "object" ? game_data.tilesets : {};
  const map = maps[id];
  const geom = geometries[id];
  if (!map && !geom) return null;
  const raw_data = geom && geom.data && typeof geom.data === "object" ? geom.data : {};
  const tiles = Array.isArray(geom?.tiles) && geom.tiles.length ? geom.tiles : (Array.isArray(raw_data.tiles) ? raw_data.tiles : []);
  const placements = Array.isArray(geom?.placements) && geom.placements.length ? geom.placements : (Array.isArray(raw_data.placements) ? raw_data.placements : []);
  const used_tilesets = {};
  tiles.forEach((tile) => {
    const key = Array.isArray(tile) ? tile[0] : null;
    if (key && all_tilesets[key] && !used_tilesets[key]) {
      used_tilesets[key] = all_tilesets[key];
    }
  });
  return {
    ok: true,
    map: id,
    name: (map && map.name) || id,
    spawns: Array.isArray(map?.spawns) ? map.spawns : [],
    doors: Array.isArray(map?.doors) ? map.doors : [],
    packs: (Array.isArray(map?.monsters) ? map.monsters : []).filter((pack) => pack && pack.type && Array.isArray(pack.boundary)).map(({ type, count, boundary }) => ({ type, count, boundary })),
    geometry: geom ? {
      min_x: Number.isFinite(Number(geom.min_x)) ? Number(geom.min_x) : Number(raw_data.min_x),
      min_y: Number.isFinite(Number(geom.min_y)) ? Number(geom.min_y) : Number(raw_data.min_y),
      max_x: Number.isFinite(Number(geom.max_x)) ? Number(geom.max_x) : Number(raw_data.max_x),
      max_y: Number.isFinite(Number(geom.max_y)) ? Number(geom.max_y) : Number(raw_data.max_y),
      default: geom.default === undefined ? raw_data.default : geom.default,
      tiles,
      placements,
      x_lines: Array.isArray(geom.x_lines) ? geom.x_lines : (Array.isArray(raw_data.x_lines) ? raw_data.x_lines : []),
      y_lines: Array.isArray(geom.y_lines) ? geom.y_lines : (Array.isArray(raw_data.y_lines) ? raw_data.y_lines : []),
    } : null,
    tilesets: used_tilesets,
  };
}

  wrapper.get("/pi-game-data/items/:item", async (req, res) => {
    try {
      await read_trio_game_data();
      const details = read_trio_item_details(req.params.item, req.query.class);
      if (!details) return res.status(404).json({ ok: false, error: "Item not found in cached game data" });
      return res.json(details);
    } catch (error) {
      return res.status(503).json({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  });
  wrapper.get("/pi-game-data/maps/:map", async (req, res) => {
    try {
      await read_trio_game_data();
      const details = read_trio_map_details(req.params.map);
      if (!details) return res.status(404).json({ ok: false, error: "Map not found in cached game data" });
      return res.json(details);
    } catch (error) {
      return res.status(503).json({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  });
  wrapper.get("/pi-account/mail", async (req, res) => {
    try {
      const session = get_account_session && get_account_session();
      const account = get_account_info && get_account_info();
      return res.json(await read_account_mail(session, account));
    } catch (error) {
      return res.status(502).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  read_profile = createProfileReader(fetch_remote, () => get_account_session());
  const account_answer = (action) => async (req, res) => {
    try {
      if (!storage_alts) throw new Error("The characters are not ready yet");
      res.setHeader("Cache-Control", "no-store");
      return res.json({ ok: true, ...await action(req) });
    } catch (error) {
      return res.status(error && error.statusCode || 502).json({ ok: false, error: error && error.message ? error.message : String(error) });
    }
  };
  const account_characters = () => ({
    ...storage_alts.view(), storage: storage_alts.record(),
    characters: ((get_account_info() || {}).characters || []).map(({ name, type, level, online }) => ({ name, class: type, level, online: Number(online) > 0, tagged: storage_alts.isTagged(name), problem: storage_alts.problem(name) })),
  });
  wrapper.get("/pi-account/characters", account_answer(account_characters));
  wrapper.get("/pi-account/characters/:name", account_answer(async (req) => {
    if (!((get_account_info() || {}).characters || []).some((character) => character.name === req.params.name)) throw Object.assign(new Error("This character is not on your account"), { statusCode: 404 });
    return { profile: await read_profile(req.params.name) };
  }));
  wrapper.post("/pi-account/storage", account_answer((req) => {
    const { op, name, store, fetch, stand, on } = req.body && typeof req.body === "object" ? req.body : {};
    if (op === "tag" || op === "untag") storage_alts.tag(String(name || ""), op === "tag");
    else if (op === "order") storage_alts.order({ name: String(name || ""), store, fetch, stand, queue: true });
    else if (op === "auto") storage_alts.setAuto(on === true);
    else if (op === "cancel") storage_alts.cancel();
    else throw Object.assign(new Error("Unknown request"), { statusCode: 400 });
    return account_characters();
  }));
  wrapper.get("/pi-monitor/resources", (req, res) => {
    const storage = get_local_storage && get_local_storage();
    const hold = craft_holds.values().next().value || null;
    const craft = {
      pendingReason: hold ? [hold.kind, hold.name, hold.level != null ? "+" + hold.level : "", hold.reason].filter(Boolean).join(" ") : null,
      lastSuccess: craft_records ? craft_records.summary([...craft_holds.keys(), ...spectatorFeed.frames.keys()]) : { upgrade: null, compound: null },
    };
    const spectator = spectatorFeed.stats();
    const drops = drop_tracker ? drop_tracker.counts() : { totalChests: 0, uncertain: 0, mobs: 0 };
    return res.json({
      ...resource_snapshot(),
      hours: serverHours.read(),
      health: {
        gpsBuild: GPS_BUILD,
        spectator: { traffic: spectatorFeed.traffic(), viewers: spectator.viewers, waiting: spectator.pendingViewers, lastFullAt: spectator.lastFullAt, lastFullAgeMs: spectator.lastFullAgeMs },
        craft,
        drops,
      },
      storage: { file: storage?.stats || null, views: read_storage.counts() },
    });
  });
  wrapper.post("/pi-control/team-roles", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    if (!Array.isArray(req.body?.trio)) return res.status(400).json({ ok: false, error: "No team was supplied" });
    try {
      return res.json({ ok: true, ...await controls.team_roles(req.body.trio.map(String), req.body.wolf ? String(req.body.wolf) : null) });
    } catch (error) {
      return res.status(error.statusCode || 500).json({ ok: false, error: error.message });
    }
  });
  wrapper.post("/pi-control/lone-wolf-events", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    if (!Array.isArray(req.body?.events)) return res.status(400).json({ ok: false, error: "No events were supplied" });
    return res.json({ ok: true, events: controls.lone_wolf_events(req.body.events) });
  });
  wrapper.post("/pi-control/lone-wolf-schedule", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) return res.status(400).json({ ok: false, error: "No schedule was supplied" });
    return res.json({ ok: true, schedule: controls.lone_wolf_schedule(req.body) });
  });
  wrapper.post("/pi-control/lone-wolf-swap", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    if (!["trio", "wolf"].includes(req.body?.mode)) return res.status(400).json({ ok: false, error: "Choose trio or wolf" });
    try { return res.json({ ok: true, mode: controls.lone_wolf_swap(req.body.mode) }); }
    catch (error) { return res.status(error.statusCode || 500).json({ ok: false, error: error.message }); }
  });
  wrapper.post("/pi-control/group-hunt", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    try { return res.json({ ok: true, group: await controls.group_hunt(req.body?.on === true, (Array.isArray(req.body?.members) ? req.body.members : []).map(String), req.body?.realm ? String(req.body.realm) : "") }); }
    catch (error) { return res.status(error.statusCode || 500).json({ ok: false, error: error.message }); }
  });
  wrapper.post("/pi-control/:action/:character", async (req, res) => {
    const controls = get_monitor_controls && get_monitor_controls();
    if (!controls) return res.status(503).json({ ok: false, error: "Controls are not ready" });
    const action = req.params.action;
    if (action !== "pause" && action !== "resume" && action !== "stop" && action !== "lonewolf-on" && action !== "lonewolf-off") {
      return res.status(400).json({ ok: false, error: "Unknown character control" });
    }
    try {
      const state = await controls[action](req.params.character);
      return res.json({ ok: true, character: state });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.get("/pi-settings/state", (req, res) => {
    const settings = get_monitor_settings && get_monitor_settings();
    if (!settings) return res.status(503).json({ ok: false, error: "Settings are not ready" });
    try {
      return res.json({ ok: true, ...settings.state() });
    } catch (error) {
      return res.status(500).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.put("/pi-settings/global", async (req, res) => {
    const settings = get_monitor_settings && get_monitor_settings();
    if (!settings) return res.status(503).json({ ok: false, error: "Settings are not ready" });
    try {
      const result = await settings.update_global(req.body || {});
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.put("/pi-settings/character/:character", async (req, res) => {
    const settings = get_monitor_settings && get_monitor_settings();
    if (!settings) return res.status(503).json({ ok: false, error: "Settings are not ready" });
    try {
      const result = await settings.update_character(req.params.character, req.body || {});
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.post("/pi-settings/sync-characters", async (req, res) => {
    const settings = get_monitor_settings && get_monitor_settings();
    if (!settings) return res.status(503).json({ ok: false, error: "Settings are not ready" });
    try {
      const result = await settings.sync_characters();
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  wrapper.post("/pi-settings/sync-code", async (req, res) => {
    try {
      const result = await run_account_code_sync();
      return res.json({ ok: true, ...result });
    } catch (error) {
      return res.status(502).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });
  {
    const managed = !process.env.CARACAL_LAUNCHER;
    const setup = require("../../../scripts/setup-server").setup_session({ keep: true, managed, extra: () => get_monitor_settings().team() });
    const answer = (action) => async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      if (!pi_auth.authenticated(req)) return res.status(401).json({ ok: false, error: "Log in first." });
      try {
        return res.json({ ok: true, ...await action(req.body || {}) });
      } catch (error) {
        return res.status(400).json({ ok: false, error: error.message });
      }
    };
    wrapper.get("/setup", (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      res.sendFile(path.join(PI_PROJECT_ROOT, "scripts", "setup-page.html"));
    });
    wrapper.post("/setup/account", answer((body) => setup.account(body)));
    wrapper.post("/setup/save", answer(async (body) => {
      const result = setup.save(body);
      get_monitor_settings().set_team(result);
      if (managed) await restart_game_client();
      else fs_regular.writeFileSync(path.join(PI_PROJECT_ROOT, "runtime", "setup-changed"), "");
      get_monitor_settings().restart();
      return { monitorPort: result.monitorPort };
    }));
  }
  wrapper.post("/pi-settings/restart", async (req, res) => {
    const settings = get_monitor_settings && get_monitor_settings();
    if (!settings) return res.status(503).json({ ok: false, error: "Settings are not ready" });
    try {
      const result = await settings.restart();
      return res.json({ ok: true, ...result });
    } catch (error) {
      const status = error && error.statusCode ? error.statusCode : 500;
      return res.status(status).json({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
  });

  const stack = (bwi_instance.app._router && bwi_instance.app._router.stack) ||
    (bwi_instance.app.router && bwi_instance.app.router.stack);
  const bwiIndex = stack && stack.findIndex((layer) => layer.handle === bwi_instance.router);
  if (!stack || bwiIndex < 0) {
    bwi_instance.app.use(wrapper);
    return;
  }
  stack.splice(bwiIndex, 0, ...wrapper.stack);
}

(async () => {
  const cfg = require("../config");
  const pi_monitor_settings = read_pi_monitor_settings(), half_swap = pi_monitor_settings.lone_wolf?.swapping;
  finishSwap(pi_monitor_settings);
  if (half_swap?.team?.length) {
    process.env.TEAM_TRIO = half_swap.team.join(",");
    try { require("../../../scripts/setup-core").save({ TEAM_TRIO: process.env.TEAM_TRIO }, { managed: !process.env.CARACAL_LAUNCHER }); }
    catch (error) { console.error(`Could not save the team after an interrupted swap: ${error.message}`); }
  }
  apply_pi_monitor_settings(cfg, pi_monitor_settings);
  const storage_mode = resolve_storage_mode(cfg);
  const configured_storage_paths = storage_paths(storage_mode);
  const localStorage = new FileStoredKeyValues(
    storage_mode === SHARED_STORAGE_MODE
      ? LOCALSTORAGE_PATH
      : configured_storage_paths.main,
    storage_mode === SHARED_STORAGE_MODE
      ? LOCALSTORAGE_ROTA_PATH
      : configured_storage_paths.rotation,
    60e3,
    isLiveKey,
  );
  const save_live_state = () => {
    try { localStorage.flush(); } catch (error) { console.error("Could not save the live state", error); }
  };
  const farm_records = require("../src/farm-records")({ read: (key) => localStorage.get(key), write: (key, value) => localStorage.set(key, value), share: (key, value) => { localStorage.set(key, value); broadcast_local_storage({ type: "stor", op: "set", ident: "ls", storage_mode, data: { [key]: value } }); }, append: (name, event) => { append_monitor_activity(name, event).catch(() => {}); } });
  craft_records = require("../src/craft-records")({ read: (key) => localStorage.get(key), write: (key, value) => localStorage.set(key, value) });
  drop_tracker = require("../src/drop-tracker")({ file: PI_MONITOR_DROPS_PATH });
  setInterval(() => { craft_records.save(); drop_tracker.save(); }, 30000).unref();
  process.on("exit", () => {
    for (const save of [craft_records.save, drop_tracker.save, farm_records.saveLogs, farm_records.saveTotals, farm_records.saveLedger, save_live_state]) {
      try { save(); } catch (error) { console.error("Could not save at the end:", error?.message || error); }
    }
  });
  process.on("SIGUSR2", save_live_state);

  log.info(
    {
      type: "localStorage_mode",
      storage_mode,
      shared_with_pi_client: is_pi_shared_storage(storage_mode),
      path: configured_storage_paths.main,
    },
    "CaracAL localStorage authority selected",
  );

  migrate_old_storage("./localStorage/storage.json", localStorage);

  const sessionStorage = new Map();
  localStorage.set("caracAL", "Yeah");
  sessionStorage.set("caracAL", "Yup");

  const version = await game_files.ensure_latest();

  if (cfg.cull_versions) {
    await game_files.cull_versions([version]);
  }
  const sess = process.env.AL_SESSION || cfg.session;
  const my_acc = await account_info(sess);
  const default_realm = my_acc.response.servers[0];
  const publish_team = () => {
    process.env.CARACAL_TEAM = JSON.stringify({ ...site_config.team(my_acc.response.characters), ...(pi_monitor_settings.lone_wolf && !pi_monitor_settings.lone_wolf.event && { loneWolf: true }), ...(pi_monitor_settings.group_hunt && { groupHunt: true }) });
  };
  publish_team();

  const character_manage = cfg.characters;
  pi_monitor_stats_collector = start_monitor_stats_collector(localStorage, character_manage);
  pi_market_feed = start_market_feed({
    fetch_chars: () => fetch_merchants(sess),
    fetch_reported: /^(0|false|no|off)$/i.test(process.env.ALDATA_MARKET || "") ? null : fetch_reported,
    file: PI_MARKET_TRENDS_PATH,
    seed: localStorage.get(MARKET_TRENDS_KEY),
    own_names: Object.keys(character_manage),
    log: console,
  });

  let bwi_instance = {};
  let monitor_controls = null;
  let monitor_settings = null;
  let restart_requested = false;
  try {
    if (cfg.web_app && (cfg.web_app.enable_bwi || cfg.web_app.enable_minimap)) {
      const http = require("node:http"), create_server = http.createServer;
      http.createServer = (...args) => {
        const server = create_server(...args), listen = server.listen;
        server.listen = (port, ...rest) => listen.call(server, port, ...(process.env.CARACAL_BIND_HOST ? [process.env.CARACAL_BIND_HOST] : []), ...rest);
        return server;
      };
      try {
        bwi_instance = new bwi({
          port: cfg.web_app.port,
          password: null,
          updateRate: STAT_BEAT_INTERVAL,
        });
      } finally {
        http.createServer = create_server;
      }
      if (!pi_auth.public_view()) bwi_instance.io.engine.opts.allowRequest = (request, done) => done(null, pi_auth.authenticated(request));
      pi_auth.protect_express_router(bwi_instance.app);
      pi_auth.protect_express_router(bwi_instance.router);
      install_monitor_wrapper(
        bwi_instance,
        () => monitor_controls,
        () => localStorage,
        () => storage_mode,
        () => monitor_settings,
        () => my_acc.response,
        () => sess,
        broadcast_local_storage,
      );
    }
    let express_inst = bwi_instance.router;
    let standalone_express = false;
    if (!express_inst && cfg.web_app && (cfg.web_app.expose_CODE || (cfg.web_app.expose_TYPECODE && cfg.enable_TYPECODE))) {
      express_inst = express();
      standalone_express = true;
    }
    if (express_inst) pi_auth.protect_express_router(express_inst);
    if (cfg.web_app && cfg.web_app.expose_CODE) {
      const code_static_root = path.dirname(local_code_root());
      log.info(
        { type: "CODE_exposed", src_path: code_static_root },
        "Serving CODE statically",
      );
      express_inst.use("/CODE", express.static(code_static_root));
    }
    if (cfg.web_app && cfg.web_app.expose_TYPECODE && cfg.enable_TYPECODE) {
      log.info(
        { type: "TYPECODE_exposed", src_path: __dirname + "/../TYPECODE.out" },
        "Serving TYPECODE statically",
      );
      express_inst.use(
        "/TYPECODE",
        express.static(__dirname + "/../TYPECODE.out"),
      );
    }
    if (standalone_express) express_inst.listen(cfg.web_app.port, process.env.CARACAL_BIND_HOST || "::");
  } catch (e) {
    console.error(`failed to start web services.`, e);
    console.error(`no web services will be available`);
  }

  function safe_send(target, data) {
    if (target) {
      target.send(data, undefined, undefined, (e) => {
        if (e) {
        }
      });
    }
  }

  const login_turn = require("../src/LoginTurn")((proc) => safe_send(proc, { type: "login_turn_grant" }));

  function broadcast_local_storage(change) {
    const message = forCharacters(change);
    if (!message) return;
    Object.values(character_manage)
      .filter((block) => block && block.instance)
      .forEach((block) => {
        safe_send(block.instance, message);
      });
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function process_has_exited(proc) {
    return Boolean(proc && (proc.exitCode !== null || proc.signalCode !== null));
  }

  function wait_for_process_exit(proc, timeout_ms) {
    if (!proc || process_has_exited(proc)) return Promise.resolve(true);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (exited) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(exited);
      };
      const timer = setTimeout(() => finish(process_has_exited(proc)), timeout_ms);
      proc.once("exit", () => finish(true));
    });
  }

  /**
   * attempts to softkill child processes
   * by sending an ipc if the client is connected and giving some timeout
   * why not actual SIGTERM? cause windows cant even
   */
  async function softkill_block(char_block) {
    const proc = char_block.instance;
    if (!proc) return;
    if (char_block.stop_promise) return char_block.stop_promise;

    char_block.stop_requested = proc;
    const stop_promise = (async () => {
      if (char_block.connected && !process_has_exited(proc)) {
        await chestsCleared(proc, safe_send);
        console.log("telling client to self-terminate");
        safe_send(proc, {
          type: "closing_client",
        });
        if (await wait_for_process_exit(proc, 750)) {
          console.log("Client terminated gracefully");
          return;
        }
      }
      if (!process_has_exited(proc)) {
        console.log("Hard-terminating client");
        proc.kill("SIGKILL");
      }
      if (!await wait_for_process_exit(proc, 5000)) {
        throw new Error("CaracAL client did not terminate after the control request");
      }
    })();
    char_block.stop_promise = stop_promise;
    try {
      await stop_promise;
    } finally {
      if (char_block.stop_promise === stop_promise) char_block.stop_promise = null;
      if (char_block.instance === proc && process_has_exited(proc)) {
        char_block.instance = null;
        char_block.connected = false;
      }
      if (char_block.stop_requested === proc && process_has_exited(proc)) {
        char_block.stop_requested = null;
      }
    }
  }

  function update_siblings_and_acc(info) {
    const sib_names = Object.keys(character_manage)
      .filter((x) => character_manage[x].connected)
      .sort();

    sib_names.forEach((char) => {
      safe_send(character_manage[char].instance, {
        type: "siblings_and_acc",
        account: info,
        siblings: sib_names,
      });
    });
  }

  function start_char(char_name) {
    const char_block = character_manage[char_name];
    if (char_block.instance) {
      console.warn(`not starting ${char_name}: an existing client is still running`);
      return char_block.instance;
    }
    const realm = my_acc.resolve_realm(char_block.realm) || my_acc.resolve_realm("SR_" + char_block.realm);
    if (!realm) {
      console.warn(`realm ${char_block.realm} is not listed, ${char_name} waits for it`);
      if (!char_block.realm_wait) {
        char_block.realm_wait = setTimeout(() => {
          char_block.realm_wait = null;
          if (character_manage[char_name] === char_block && !char_block.instance &&
              char_block.enabled !== false && !char_block.paused && !char_block.stopped) start_char(char_name);
        }, 10000);
      }
      return;
    }
    const char = my_acc.resolve_char(char_name);
    if (!char) {
      console.error(
        `could not resolve character ${char_name}`,
        `this character will not be started`,
      );
      console.error(
        "are you sure you own this character and have not deleted it?",
      );
      char_block.enabled = false;
      return;
    }
    const g_version = char_block.version || version;
    console.log(
      `starting ${char_name} running version ${g_version} in ${char_block.realm}`,
    );
    const args = {
      version: g_version,
      realm_addr: realm.address || realm.addr,
      realm_port: realm.port,
      realm_path: realm.path,
      sess: sess,
      cid: char.id,
      script_file: char_block.script,
      enable_map: !!(cfg.web_app && cfg.web_app.enable_minimap),
      cname: char_name,
      clid: ctype_to_clid[char.type] || -1,
      ctype: char.type || "",
      storage_mode,
    };
    if (cfg.enable_TYPECODE) {
      args.typescript_file = char_block.typescript;
    }

    const team = process.env.CARACAL_TEAM;
    const readVisit = (realm, previous) => require("../src/ponty-visit").pontyVisit(
      localStorage.get(char_name + ".MerchantPontyServerCycle.state"), realm, previous);
    let visit = char.type === "merchant" && !args.typescript_file &&
      JSON.parse(team || "{}")?.merchant === char_name && readVisit(char_block.realm);
    args.pontyVisit = !!visit;
    const result = child_process.fork("./src/CharacterThread.js", [], {
      env: workerEnvironment(),
      execArgv: workerFlags(visit ? require("../src/ponty-visit").visitFlags(process.execArgv) : process.execArgv),
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });

    result.stdout.pipe(process.stdout);
    result.stderr.pipe(process.stderr);
    char_block.instance = result;
    char_block.liveProcess = null;
    let hopTimeout;
    if (visit) result.tryPontyHop = patch => {
      if (!patch.realm || Object.keys(patch).length !== 1 || !char_block.connected ||
          char_block.stop_requested || char_block.runner_action_waiters?.size ||
          char_block.script !== args.script_file || (char_block.version || version) !== g_version ||
          process.env.CARACAL_TEAM !== team || !result.connected) return false;
      const next = readVisit(patch.realm, visit);
      const destination = next && my_acc.resolve_realm(patch.realm);
      if (!destination) return false;
      const fallback = () => {
        if (char_block.instance === result && visit === next && !char_block.connected) {
          console.warn("Ponty visit failed to connect, restarting", char_name);
          result.kill("SIGKILL");
        }
      };
      try {
        result.send({ type: "ponty_hop", realm_addr: destination.address || destination.addr,
          realm_port: destination.port, realm_path: destination.path }, error => { if (error) fallback(); });
      } catch { return false; }
      visit = next;
      hopTimeout = setTimeout(fallback, 25000).unref();
      disconnectLatency(latencyReports, char_name);
      bossReports.delete(char_name);
      spectatorFeed.publish(char_name, { stopped: true });
      console.log("Ponty visit", patch.realm, "pid", result.pid);
      return true;
    };
    const native_ownership = create_native_control_ownership(() => char_block.instance === result && !process_has_exited(result));
    result.on("exit", () => {
      clearTimeout(hopTimeout);
      login_turn.release(result);
      native_ownership.dispose();
      const is_current_process = char_block.instance === result;
      const was_stop_requested = char_block.stop_requested === result;
      if (is_current_process && char_block.monitor) {
        char_block.monitor.destroy();
        char_block.monitor = null;
      }
      if (is_current_process) {
        bossReports.delete(char_name);
        craft_holds.delete(char_name);
        if (!char_block.enabled || char_block.paused) latencyReports.delete(char_name);
        else disconnectLatency(latencyReports, char_name);
        spectatorFeed.publish(char_name, { stopped: true });
        char_block.connected = false;
        char_block.instance = null;
      }
      if (was_stop_requested) char_block.stop_requested = null;
      if (is_current_process && char_block.enabled && !char_block.paused && !was_stop_requested) {
        start_char(char_name);
      }
    });
    result.on("error", (error) => {
      console.error("The process of %s failed: %s", char_name, error.message);
      if (result.pid || char_block.instance !== result) return;
      char_block.instance = null;
      char_block.connected = false;
      setTimeout(() => { if (char_block.enabled && !char_block.paused && !char_block.instance) start_char(char_name); }, 10000).unref();
    });
    const take_message = (m) => {
      switch (m.type) {
        case "native_character_control_register":
          native_ownership.register(m.generation);
          break;
        case "native_character_control_release":
          native_ownership.release(m.generation);
          break;
        case "native_character_control_cancel":
          native_ownership.cancel(m.generation, m.requestId);
          break;
        case "native_character_control": {
          const ownership = native_ownership.admit(m);
          if (!ownership) {
            safe_send(result, { type: "native_character_control_result", requestId: m.requestId, ok: false });
            break;
          }
          native_character_control(m, char_name, character_manage, monitor_controls, ownership.active)
            .then(response => safe_send(result, { type: "native_character_control_result", requestId: m.requestId, ok: true, result: response }))
            .catch(() => safe_send(result, { type: "native_character_control_result", requestId: m.requestId, ok: false }))
            .finally(ownership.finish);
          break;
        }
        case "process_ready":
          safe_send(result, {
            type: "process_args",
            arguments: args,
          });
          break;
        case "initialized":
          break;
        case "login_turn_request":
          login_turn.request(result);
          break;
        case "login_turn_release":
          login_turn.release(result);
          break;
        case "pi_boss_timers":
          if (char_block.instance === result) {
            if (m.report) bossReports.set(char_name, { at: Date.now(), report: m.report });
            else bossReports.delete(char_name);
          }
          break;
        case "pi_gold":
          if (char_block.instance === result) goldLedger.add(char_name, m.entry, (my_acc.response.characters || []).map((character) => character.name));
          break;
        case "pi_ledger":
          if (char_block.instance === result) goldLedger[m.kind === "boss" ? "boss" : "exchanged"](char_name, m.data);
          break;
        case "pi_log":
          if (char_block.instance === result) farm_records.log(char_name, char_block.ctype === "merchant" || m.kind === "merchant" ? "merchant" : "trio", m.line);
          break;
        case "pi_craft":
          if (char_block.instance === result) craft_records.learn(char_name, m.outcome);
          break;
        case "pi_stored":
          safe_send(result, { type: "pi_stored", id: m.id, ok: typeof m.key === "string" && !!m.mark && !localStorage.unsaved?.(m.key) && String(localStorage.get(m.key) ?? "").includes(m.mark) });
          break;
        case "pi_ponty":
          if (char_block.instance === result) farm_records.ponty(char_name, m.entry);
          break;
        case "pi_latency":
          if (char_block.instance === result && m.latency) recordLatency(latencyReports, char_name, m.latency);
          break;
        case "stat_beat":
          if (char_block.instance === result) char_block.activityBeat = { status: m.current_status, target: m.t_name || m.t_mtype };
          break;
        case "pi_spectator_frame":
          if (m.frame && typeof m.frame === "object" && m.frame.self && m.frame.self.name) {
            if (char_block.instance === result) {
              if (m.frame.self.name === char_name) char_block.liveProcess = result.pid;
              if (m.latency) recordLatency(latencyReports, char_name, m.latency);
              spectatorFeed.publish(char_name, m.frame);
              if (m.gear) spectatorFeed.wear(char_name, m.gear);
              if (m.totals) {
                farm_records.learn(char_name, m.totals);
                if (m.totals.chestDrops?.length) drop_tracker.learn(m.totals.chestDrops);
              }
              if (m.craftHold !== undefined) {
                if (m.craftHold && typeof m.craftHold === "object" && m.craftHold.reason) craft_holds.set(char_name, m.craftHold);
                else craft_holds.delete(char_name);
              }
              if (m.bank) farm_records.bank(char_name, m.bank);
              if (m.records) farm_records.character(char_name, m.records);
            }
          }
          break;
        case "connected":
          if (char_block.instance !== result) break;
          clearTimeout(hopTimeout);
          char_block.connected = true;
          char_block.switching = false;
          update_siblings_and_acc(my_acc.response);
          break;
        case "deploy":
        case "shutdown":
          legacy_character_lifecycle(m, char_name, result)
            .catch(() => console.warn(`legacy ${m.type} request from ${char_name} was rejected`));
          break;
        case "cm":
          let recipients = m.to;
          if (!Array.isArray(recipients)) {
            recipients = [recipients];
          }
          const [locs, globs] = partition(
            recipients,
            (x) => character_manage[x] && character_manage[x].connected,
          );
          if (globs.length > 0) {
            safe_send(char_block.instance, {
              type: "send_cm",
              to: globs,
              data: m.data,
            });
          }
          locs.forEach((blk) => {
            safe_send(character_manage[blk].instance, {
              type: "receive_cm",
              name: char_name,
              data: m.data,
            });
          });
          break;
        case "stor":
          if (
            m.ident == "ls" &&
            m.storage_mode &&
            m.storage_mode !== storage_mode
          ) {
            console.warn(
              `ignoring localStorage IPC from ${char_name}: ` +
              `child=${m.storage_mode}, coordinator=${storage_mode}`,
            );
            break;
          }
          const trg_store = m.ident == "ls" ? localStorage : sessionStorage;
          if (m.op === "set" && m.ident === "ls") {
            for (const key of Object.keys(m.data)) if (isServerKey(key)) delete m.data[key];
            if (!Object.keys(m.data).length) break;
          }
          if (m.op === "restoreState" && m.ident === "ls" && typeof m.key === "string" && m.key.endsWith(".Trio.state")) {
            const value = trg_store.get(m.key);
            if (typeof value === "string") safe_send(result, { ...m, op: "set", data: { [m.key]: value } });
            break;
          }
          let outgoing = m;
          if (m.op === "set" && m.ident === "ls" && Object.keys(m.data).length === 1) {
            const key = char_name + ".Trio.state", value = m.data[key];
            if (typeof value === "string" && value.length > 3000) {
              const offset = value.indexOf(',"courier":{'), before = trg_store.get(key);
              if (offset > 0 && typeof before === "string" && before.endsWith(value.slice(offset))) {
                const tail = value.slice(offset);
                outgoing = { type: "stor", ident: "ls", storage_mode, op: "statePrefix", key,
                  prefix: value.slice(0, offset), length: tail.length, digest: crypto.createHash("sha256").update(tail).digest("base64") };
              }
            }
          }
          switch (m.op) {
            case "set":
              for (let key in m.data) {
                trg_store.set(key, m.data[key]);
              }
              break;
            case "del":
              for (let key of m.data) {
                trg_store.delete(key);
              }
              break;
            case "clear":
              for (let [key, value] of trg_store.entries()) {
                trg_store.delete(key);
              }
              break;
            case "init":
              const catchup_data = {};
              for (let [key, value] of trg_store.entries()) {
                if (m.ident !== "ls" || isStartKey(key, char_name)) catchup_data[key] = value;
              }
              safe_send(char_block.instance, {
                type: "stor",
                op: "set",
                ident: m.ident,
                ...(m.ident == "ls" && { storage_mode }),
                data: catchup_data,
              });
              break;
            default:
              break;
          }
          const shared = m.op != "init" && forCharacters(outgoing);
          if (shared) {
            storageReaders(m, char_name, character_manage)
              .filter((x) => x.instance)
              .forEach((block) => {
                safe_send(block.instance, shared);
              });
          }
          break;
        case "runner_action_result": {
          const waiter = char_block.runner_action_waiters &&
            char_block.runner_action_waiters.get(m.requestId);
          if (!waiter) break;
          char_block.runner_action_waiters.delete(m.requestId);
          clearTimeout(waiter.timer);
          if (m.ok) waiter.resolve(m.result || {});
          else {
            const error = new Error(m.error || "CaracAL runner action failed");
            error.statusCode = 502;
            waiter.reject(error);
          }
          break;
        }
        default:
          break;
      }
    };
    result.on("message", (m) => {
      try { take_message(m); } catch (error) { message_failed(char_name, m, error); }
    });
    if (bwi_instance.publisher) {
      char_block.monitor = monitoring_util.create_monitor_ui(
        bwi_instance,
        char_name,
        char_block,
        cfg.web_app.enable_minimap,
      );
    }

    return result;
  }

  const control_locks = new Map();

  function character_account_meta(char_name) {
    const list = Array.isArray(my_acc?.response?.characters) ? my_acc.response.characters : [];
    const found = list.find((item) => item && String(item.name || "").toLowerCase() === String(char_name || "").toLowerCase());
    const ctype = String(found?.type || found?.ctype || "").toLowerCase();
    return {
      ctype,
      level: Number(found?.level) || 0,
      isMerchant: ctype === "merchant",
    };
  }

  const MAX_COMBAT_SLOTS = 3;
  const MAX_MERCHANT_SLOTS = 1;

  function active_slot_usage(exclude_name = null) {
    let combat = 0;
    let merchant = 0;
    for (const [name, block] of Object.entries(character_manage || {})) {
      if (exclude_name && name === exclude_name) continue;
      if (!block) continue;
      const isActive = Boolean(block.instance) || (block.enabled !== false && block.paused !== true && block.stopped !== true);
      if (!isActive) continue;
      const meta = character_account_meta(name);
      if (meta.isMerchant) merchant += 1;
      else combat += 1;
    }
    return {
      combat,
      combatMax: MAX_COMBAT_SLOTS,
      merchant,
      merchantMax: MAX_MERCHANT_SLOTS,
      total: combat + merchant,
      totalMax: MAX_COMBAT_SLOTS + MAX_MERCHANT_SLOTS,
    };
  }

  function assert_slot_available(char_name) {
    if (storage_alts) storage_alts.assertPlayable(char_name);
    const meta = character_account_meta(char_name);
    const usage = active_slot_usage(char_name), lone_wolf = pi_monitor_settings.lone_wolf;
    if (lone_wolf && !lone_wolf.event && !meta.isMerchant && char_name !== lone_wolf.name) {
      const error = new Error(`${lone_wolf.name} is playing as a Lone Wolf. Switch Lone Wolf off first.`);
      error.statusCode = 409;
      throw error;
    }
    if (pi_monitor_settings.group_hunt && !meta.isMerchant && !pi_monitor_settings.group_hunt.crew.includes(char_name)) {
      const error = new Error("The Group Hunt is on without this character. End it first.");
      error.statusCode = 409;
      throw error;
    }
    if (meta.isMerchant && usage.merchant >= MAX_MERCHANT_SLOTS) {
      const error = new Error(`Merchant slot is already in use (${usage.merchant}/${MAX_MERCHANT_SLOTS}). Stop or pause the active merchant first.`);
      error.statusCode = 409;
      throw error;
    }
    if (!meta.isMerchant && usage.combat >= MAX_COMBAT_SLOTS) {
      const error = new Error(`All ${MAX_COMBAT_SLOTS} combat slots are already in use (${usage.combat}/${MAX_COMBAT_SLOTS}). Stop or pause a combat character first.`);
      error.statusCode = 409;
      throw error;
    }
  }

  /** What a Ponty server run is doing: "run" on its way round, "home" on its way back, "" without one. A sales trip is no Ponty run. */
  function ponty_run(char_name) {
    try {
      const run = JSON.parse(localStorage.get(char_name + ".MerchantPontyServerCycle.state"));
      return !run || run.sale ? "" : run.phase === "returning" ? "home" : "run";
    } catch (_) { return ""; }
  }

  function character_control_state(char_name, char_block) {
    const stopped = char_block.stopped === true;
    const meta = character_account_meta(char_name);
    return {
      name: char_name,
      paused: !stopped && (char_block.paused === true || char_block.enabled === false),
      stopped,
      storage: Boolean(storage_alts && storage_alts.isTagged(char_name)),
      enabled: char_block.enabled !== false,
      connected: char_block.connected === true,
      switching: char_block.switching === true && char_block.connected !== true && !stopped,
      ponty: meta.isMerchant ? ponty_run(char_name) : "",
      realm: String(char_block.realm || "").replace(/^SR_/, ""),
      running: !!char_block.instance,
      ctype: meta.ctype,
      level: meta.level,
      isMerchant: meta.isMerchant,
    };
  }

  const RUNNER_ACTIONS = new Set(["gear", "dashboard", "skills", "stand", "market", "bank", "mail", "navigate", "courier", "patrol", "ponty", "server", "anniversary", "deliver"]);
  const RUNNER_ACTION_TIMEOUT_MS = 5000;

  function runner_action(char_name, action, payload = {}) {
    const char_block = character_manage[char_name];
    if (!char_block) throw missing_character_error(char_name);
    if (!RUNNER_ACTIONS.has(action)) {
      const error = new Error("Unknown CaracAL runner action");
      error.statusCode = 400;
      throw error;
    }
    if (!char_block.instance || !char_block.connected) {
      const error = new Error(`${char_name} is not connected to CaracAL`);
      error.statusCode = 409;
      throw error;
    }
    if (!char_block.runner_action_waiters) char_block.runner_action_waiters = new Map();
    const request_id = `PiTools:${Date.now()}:${Math.floor(Math.random() * 1000000)}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        char_block.runner_action_waiters.delete(request_id);
        const error = new Error(action === "gear" ? "Move not confirmed. Check the inventory before retrying" : "CaracAL did not answer the merchant action in time");
        error.statusCode = 504;
        reject(error);
      }, action === "gear" ? 12000 : RUNNER_ACTION_TIMEOUT_MS);
      char_block.runner_action_waiters.set(request_id, { resolve, reject, timer });
      safe_send(char_block.instance, {
        type: "runner_action",
        requestId: request_id,
        action,
        payload: payload && typeof payload === "object" ? payload : {},
      });
    });
  }

  function missing_character_error(char_name) {
    const error = new Error(`Unknown configured character: ${char_name}`);
    error.statusCode = 404;
    return error;
  }

  function with_control_lock(char_name, task) {
    const previous = control_locks.get(char_name) || Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    control_locks.set(char_name, next);
    next.then(
      () => {
        if (control_locks.get(char_name) === next) control_locks.delete(char_name);
      },
      () => {
        if (control_locks.get(char_name) === next) control_locks.delete(char_name);
      },
    );
    return next;
  }

  function legacy_character_lifecycle(message, sourceName, sourceProcess) {
    const source = character_manage[sourceName];
    const current = () => source && source.instance === sourceProcess && !process_has_exited(sourceProcess);
    if (!current()) return Promise.reject(new Error("Superseded lifecycle source"));
    const targetName = message.character || sourceName;
    if (typeof targetName !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(targetName) ||
        !Object.prototype.hasOwnProperty.call(character_manage, targetName) ||
        (message.type !== "deploy" && message.type !== "shutdown")) {
      return Promise.reject(new Error("Unknown configured lifecycle target"));
    }
    const self = targetName === sourceName;
    const request = { ...message };
    const operation = with_control_lock(targetName, async () => {
      if (!current()) throw new Error("Superseded lifecycle source");
      const target = character_manage[targetName];
      if (!self && target.held) throw new Error(`${targetName} was paused from the dashboard`);
      if (request.type === "shutdown") {
        target.enabled = false;
        target.paused = false;
        target.stopped = true;
        await softkill_block(target);
        target.connected = false;
      } else {
        if (self && (target.enabled === false || target.paused || target.stopped)) {
          throw new Error("Automatic deployment of an inactive character refused");
        }
        const rawPatch = {};
        if (request.realm !== undefined) {
          let realm = request.realm;
          if (typeof realm !== "string") throw new Error("Invalid lifecycle realm");
          if (!my_acc.resolve_realm(realm) && my_acc.resolve_realm("SR_" + realm)) realm = "SR_" + realm;
          if (!my_acc.resolve_realm(realm)) throw new Error("Unknown lifecycle realm");
          rawPatch.realm = realm;
        }
        if (request.script !== undefined) rawPatch[target.typescript ? "typescript" : "script"] = request.script;
        if (request.version !== undefined) rawPatch.version = request.version;
        const patch = Object.keys(rawPatch).length ? normalize_character_settings_patch(rawPatch) : {};
        const script = Object.prototype.hasOwnProperty.call(patch, "script") ? patch.script : target.script;
        const typescript = Object.prototype.hasOwnProperty.call(patch, "typescript") ? patch.typescript : target.typescript;
        if (!script && !typescript) {
          throw new Error("Configured lifecycle target has no CODE");
        }
        const reused = self && !request.character && !request.recycleVisit &&
          control_locks.get(targetName) === operation &&
          sourceProcess.tryPontyHop?.(patch);
        if (!reused) await softkill_block(target);
        if (self && control_locks.get(targetName) !== operation) {
          throw new Error("Automatic deployment superseded by a newer control request");
        }
        if (!self && !current()) throw new Error("Superseded lifecycle source");
        if (patch.realm && patch.realm !== target.realm) target.switching = true;
        Object.assign(target, patch);
        target.enabled = true;
        target.paused = false;
        target.stopped = false;
        target.connected = false;
        if (!target.instance) start_char(targetName);
      }
      persist_character_settings(targetName, target);
      write_pi_monitor_settings(pi_monitor_settings);
      return character_control_state(targetName, target);
    });
    return operation;
  }

  function list_character_controls() {
    return Object.entries(character_manage)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([char_name, char_block]) => character_control_state(char_name, char_block));
  }

  function pause_character(char_name) {
    return with_control_lock(char_name, async () => {
      const char_block = character_manage[char_name];
      if (!char_block) throw missing_character_error(char_name);
      char_block.paused = true;
      char_block.held = true;
      char_block.stopped = false;
      char_block.enabled = false;
      await softkill_block(char_block);
      char_block.connected = false;
      persist_character_settings(char_name, char_block);
      write_pi_monitor_settings(pi_monitor_settings);
      return character_control_state(char_name, char_block);
    });
  }

  function save_team(merchant, members) {
    process.env.TEAM_MERCHANT = merchant === "no-merchant" ? "none" : merchant;
    process.env.TEAM_TRIO = members.join(",") || "none";
    publish_team();
    try {
      require("../../../scripts/setup-core").save({ TEAM_MERCHANT: process.env.TEAM_MERCHANT, TEAM_TRIO: process.env.TEAM_TRIO }, { managed: !process.env.CARACAL_LAUNCHER });
    } catch (error) {
      throw new Error("Could not save the new team: " + error.message);
    }
    console.log(`Team is now ${process.env.TEAM_TRIO}`);
  }

  let lone_wolf_change = false;

  function is_switched_on(name) {
    const block = character_manage[name];
    return Boolean(block && block.enabled !== false && !block.paused && !block.stopped);
  }

  function playing_fighters() {
    return Object.keys(character_manage).filter((name) => is_switched_on(name) && !character_account_meta(name).isMerchant);
  }

  /** Saves the team, starts the Merchant again so that he knows it, and starts these fighters. With a realm they all begin there. */
  async function start_team(merchant, members, names, realm, release) {
    if (realm) for (const name of [merchant, ...names]) if (character_manage[name]) character_manage[name].realm = realm;
    write_pi_monitor_settings(pi_monitor_settings);
    save_team(merchant, members);
    if (is_switched_on(merchant)) {
      await with_control_lock(merchant, async () => {
        await softkill_block(character_manage[merchant]);
        persist_character_settings(merchant, character_manage[merchant]);
        if (!character_manage[merchant].instance) start_char(merchant);
      });
    }
    const expected = [...names];
    if (is_switched_on(merchant)) expected.push(merchant);
    const failed = new Map();
    for (const name of names) {
      try { await resume_character(name); }
      catch (error) { failed.set(name, error.message); }
    }
    const limit = 80 + 20 * expected.length;
    for (let tick = 0; tick <= limit; tick++) {
      const missing = expected.filter(name => {
        const block = character_manage[name];
        return !block?.instance || !block.connected || block.liveProcess !== block.instance.pid;
      });
      if (release && missing.every(name => name === merchant)) {
        release();
        release = null;
      }
      if (!missing.length) return;
      if (tick === limit) throw new Error("Team startup failed: " + missing.map(name => name + " (" + (failed.get(name) || "no connection heartbeat") + ")").join(", "));
      if (tick === 20) for (const name of missing) {
        if (character_manage[name]?.instance || !failed.has(name) && !is_switched_on(name)) continue;
        try { await resume_character(name); failed.delete(name); }
        catch (error) { failed.set(name, error.message); }
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  /** Restores the previous team and its active subset after an unsuccessful switch. */
  function team_recovery(merchant, members) {
    const running = playing_fighters(), wolf = pi_monitor_settings.lone_wolf && { ...pi_monitor_settings.lone_wolf }, group = pi_monitor_settings.group_hunt;
    const realms = Object.fromEntries(Object.entries(character_manage).map(([name, block]) => [name, block.realm]));
    return async error => {
      for (const name of playing_fighters()) await stop_character(name);
      if (wolf) pi_monitor_settings.lone_wolf = wolf;
      else delete pi_monitor_settings.lone_wolf;
      if (group) pi_monitor_settings.group_hunt = group;
      else delete pi_monitor_settings.group_hunt;
      for (const name of Object.keys(realms)) character_manage[name].realm = realms[name];
      try { await start_team(merchant, members, running); }
      catch (restore) { throw new Error(error.message + ". Recovery failed: " + restore.message); }
      throw new Error(error.message + ". Previous team restored");
    };
  }

  /** The fighters who come in for an event: those who played before Lone Wolf, or the whole team when everybody was switched off then. */
  function wolf_crew(wolf) {
    return wolf.running.length ? wolf.running : wolf.members.filter((name) => character_manage[name]);
  }

  /** While Lone Wolf is on: with an event the team plays in the wolf's place on its home server, without one he goes on alone on the home server: the Merchant may have been on a Ponty run when the Trio came in. */
  async function swap_lone_wolf(event, home, place) {
    const wolf = pi_monitor_settings.lone_wolf;
    if (!wolf || lone_wolf_change || !event && !wolf.event || event && wolf.event && (!place || (wolf.event.place || place) === place) || storage_alts && storage_alts.record().order) return false;
    const { merchant, members } = JSON.parse(process.env.CARACAL_TEAM), block = character_manage[wolf.name];
    const recover = team_recovery(merchant, members);
    lone_wolf_change = true;
    try {
      const fighters = playing_fighters(), coming = event ? { kind: event, since: Date.now(), realm: wolf.event?.realm || (character_manage[merchant] || block).realm, ...(place && { place }) } : null;
      wolf.swapping = { event: coming, crew: event ? [...wolf_crew(wolf)] : [wolf.name], others: fighters, merchant, team: event ? [...wolf.members] : [wolf.name],
        realm: home || (event ? null : wolf.event.realm), ...(!event && members.length > 1 && { members }) };
      write_pi_monitor_settings(pi_monitor_settings);
      for (const name of fighters) await stop_character(name);
      if (event) {
        wolf.event = coming;
        const crew = wolf_crew(wolf);
        let waiting = crew.length > 1;
        const release = () => {
          if (waiting) share("CaracAL.Departure", null);
          waiting = false;
        };
        try {
          if (waiting) share("CaracAL.Departure", { names: crew, until: Date.now() + 45000 });
          await start_team(merchant, wolf.members, crew, home, release);
        } finally {
          release();
        }
      } else {
        const { realm } = wolf.event;
        delete wolf.event;
        Object.assign(wolf, { members, running: fighters.length && wolf.running.length ? fighters : wolf.running });
        await start_team(merchant, [wolf.name], [wolf.name], home || realm);
      }
      delete wolf.swapping;
      write_pi_monitor_settings(pi_monitor_settings);
    } catch (error) {
      await recover(error);
    } finally {
      lone_wolf_change = false;
    }
    return true;
  }

  /** Gives a fighter the script and the server of the team. */
  function ready_fighter(name, team) {
    const mates = team.map((mate) => character_manage[mate]).filter(Boolean), block = character_manage[name];
    Object.assign(block, { typescript: null, realm: (mates.find((entry) => entry.realm) || block).realm,
      script: mates.map((entry) => entry.script).find((script) => /Trio[^/]*\.js$/.test(script || "")) || team_script(false) });
  }

  /**
   * Who plays in the Trio and who as the Lone Wolf; one fighter can be both. What plays now changes at once, the other role is
   * only noted for its next turn.
   */
  async function set_team_roles(trio, wolf_name) {
    const refuse = (message, code = 400) => { throw Object.assign(new Error(message), { statusCode: code }); };
    const fighter = (name) => { const meta = character_manage[name] && character_account_meta(name); return Boolean(meta && meta.ctype && !meta.isMerchant && !(storage_alts && storage_alts.isTagged(name))); };
    if (!trio.length || trio.length > MAX_COMBAT_SLOTS || new Set(trio).size !== trio.length || !trio.every(fighter)) refuse("Choose one to three different fighters for the Trio");
    if (wolf_name && !fighter(wolf_name)) refuse("Only a fighter can be the Lone Wolf");
    if (!wolf_name && pi_monitor_settings.lone_wolf) refuse("Lone Wolf is on. End it before you choose nobody.", 409);
    const wolf = pi_monitor_settings.lone_wolf, { merchant, members } = JSON.parse(process.env.CARACAL_TEAM);
    if (lone_wolf_change) refuse("The team is just being switched. Try again in a moment.", 409);
    if (pi_monitor_settings.group_hunt) refuse("The Group Hunt is on. End it before you change the team.", 409);
    if (wolf?.event) refuse("The Trio is in for an event. Change the team when it is over.", 409);
    if (storage_alts && storage_alts.record().order) refuse("A storage trip is running. Try again when the Merchant is back.", 409);
    const lead_of = (names) => names.find((name) => character_account_meta(name).ctype === "warrior") || names[0];
    const same = (left, right) => [...left].sort().join() === [...right].sort().join() && lead_of(left) === lead_of(right);
    const recover = team_recovery(merchant, members);
    const active = (previous, running) => trio.filter(name => previous.includes(name) ? running.includes(name) : running.length > 0);
    lone_wolf_change = true;
    try {
      if (wolf) {
        if (!same(wolf.members, trio)) Object.assign(wolf, { members: trio, running: active(wolf.members, wolf.running) });
        for (const name of trio) if (!character_manage[name].script) ready_fighter(name, [merchant, ...members]);
        if (wolf_name && wolf_name !== wolf.name) {
          const playing = is_switched_on(wolf.name);
          if (playing) await stop_character(wolf.name);
          ready_fighter(wolf_name, [merchant, ...members]);
          wolf.name = wolf_name;
          await start_team(merchant, [wolf_name], playing ? [wolf_name] : []);
        }
      } else if (!same(members, trio)) {
        const playing = playing_fighters();
        for (const name of playing) await stop_character(name);
        for (const name of trio) if (!members.includes(name)) ready_fighter(name, [merchant, ...members]);
        await start_team(merchant, trio, active(members, playing));
      }
      if (wolf_name) pi_monitor_settings.lone_wolf_name = wolf_name;
      else if (!wolf) delete pi_monitor_settings.lone_wolf_name;
      write_pi_monitor_settings(pi_monitor_settings);
    } catch (error) {
      await recover(error);
    } finally {
      lone_wolf_change = false;
    }
    return { trio, wolf: wolf_name };
  }

  /**
   * On: every other fighter is stopped, and this one plays alone with the Merchant for the game's Lone Wolf bonus. Off: the team
   * from before comes back, and those who played then start again. The Merchant starts again both times to know the new team.
   */
  async function set_lone_wolf(char_name, on) {
    const refuse = (message, code = 409) => { throw Object.assign(new Error(message), { statusCode: code }); };
    const block = character_manage[char_name], meta = character_account_meta(char_name), before = pi_monitor_settings.lone_wolf;
    if (!block) throw missing_character_error(char_name);
    if (lone_wolf_change) refuse("Lone Wolf is just being switched");
    if (on && pi_monitor_settings.group_hunt) refuse("The Group Hunt is on. End it first.");
    if (on ? before : !before) return character_control_state(char_name, block);
    if (on && (!meta.ctype || meta.isMerchant)) refuse("Only a fighter can be a Lone Wolf", 400);
    if (storage_alts && storage_alts.record().order) refuse("A storage trip is running. Try again when the Merchant is back.");
    const fighters = playing_fighters();
    const { merchant, members } = JSON.parse(process.env.CARACAL_TEAM);
    if (before?.event) {
      delete pi_monitor_settings.lone_wolf;
      write_pi_monitor_settings(pi_monitor_settings);
      return character_control_state(char_name, block);
    }
    const recover = team_recovery(merchant, members);
    lone_wolf_change = true;
    try {
      for (const name of on ? fighters : [before.name]) if (is_switched_on(name)) await stop_character(name);
      if (on) {
        pi_monitor_settings.lone_wolf = { name: char_name, members, running: fighters };
        pi_monitor_settings.lone_wolf_name = char_name;
        ready_fighter(char_name, [merchant, ...members]);
      } else delete pi_monitor_settings.lone_wolf;
      await start_team(merchant, on ? [char_name] : before.members, on ? [char_name] : before.running);
    } catch (error) {
      await recover(error);
    } finally {
      lone_wolf_change = false;
    }
    return character_control_state(char_name, block);
  }

  /**
   * A mode of its own beside the Trio and the Lone Wolf. On: only these one to three fighters and the Merchant play, on this server, and the
   * Lone Wolf schedule rests. Off: whoever played before comes back, as Trio or as Lone Wolf, on the server they came from.
   */
  async function set_group_hunt(on, crew, realm) {
    const refuse = (message, code = 409) => { throw Object.assign(new Error(message), { statusCode: code }); };
    const before = pi_monitor_settings.group_hunt, { merchant, members } = JSON.parse(process.env.CARACAL_TEAM);
    if (lone_wolf_change) refuse("The team is just being switched. Try again in a moment.");
    if (!on && !before) return null;
    if (storage_alts && storage_alts.record().order) refuse("A storage trip is running. Try again when the Merchant is back.");
    const fighter = (name) => { const meta = character_manage[name] && character_account_meta(name); return Boolean(meta && meta.ctype && !meta.isMerchant && !(storage_alts && storage_alts.isTagged(name))); };
    if (on && (!crew.length || crew.length > MAX_COMBAT_SLOTS || new Set(crew).size !== crew.length || !crew.every(fighter))) refuse("Choose one to three different fighters for the Group Hunt", 400);
    const playing = playing_fighters(), place = (character_manage[merchant] || character_manage[playing[0]] || character_manage[members[0]] || {}).realm;
    const same = on && before && [...before.crew].sort().join() === [...crew].sort().join() && (!realm || realm === place);
    if (same) return before.crew;
    const recover = team_recovery(merchant, members);
    lone_wolf_change = true;
    try {
      for (const name of playing) await stop_character(name);
      if (on) {
        pi_monitor_settings.group_hunt = { crew, before: before ? before.before : { members, running: playing, realm: place, ...(pi_monitor_settings.lone_wolf && { wolf: pi_monitor_settings.lone_wolf }) } };
        delete pi_monitor_settings.lone_wolf;
        for (const name of crew) if (!members.includes(name)) ready_fighter(name, [merchant, ...members]);
        await start_team(merchant, crew, crew, realm || place);
      } else {
        delete pi_monitor_settings.group_hunt;
        if (before.before.wolf) pi_monitor_settings.lone_wolf = before.before.wolf;
        await start_team(merchant, before.before.members, before.before.running, before.before.realm);
      }
    } catch (error) {
      await recover(error);
    } finally {
      lone_wolf_change = false;
    }
    return on ? crew : null;
  }

  /**
   * A fighter who is switched on joins the team: on a free place, else on the place of a member who is switched off. The
   * others start again to know him. One who runs a script of his own stays by himself.
   */
  function take_team_place(char_name) {
    const { merchant, members } = JSON.parse(process.env.CARACAL_TEAM), meta = character_account_meta(char_name), block = character_manage[char_name];
    if (!meta.ctype || meta.isMerchant || members.includes(char_name) || block.typescript ||
      (block.script && !/Trio[^/]*\.js$|^caracAL\/examples\//.test(block.script))) return;
    const active = (name) => character_manage[name] && character_manage[name].enabled !== false && !character_manage[name].paused && !character_manage[name].stopped;
    const place = members.length < MAX_COMBAT_SLOTS ? members.length : members.findLastIndex((name) => !active(name));
    if (place < 0) return;
    const mates = [merchant, ...members.filter((name, index) => index !== place)].filter(active);
    members[place] = char_name;
    save_team(merchant, members);
    block.script = mates.map((name) => character_manage[name].script).find((script) => /Trio[^/]*\.js$/.test(script || "")) || team_script(false);
    for (const name of mates) {
      with_control_lock(name, async () => {
        if (!active(name)) return;
        await softkill_block(character_manage[name]);
        if (!character_manage[name].instance) start_char(name);
      }).catch((error) => console.error(`Could not restart ${name} for the new team`, error));
    }
  }

  function resume_character(char_name, ownership) {
    return with_control_lock(char_name, async () => {
      if (ownership && !ownership()) throw new Error("Native character control ownership expired");
      const char_block = character_manage[char_name];
      if (!char_block) throw missing_character_error(char_name);
      if (!char_block.instance || char_block.enabled === false || char_block.paused === true || char_block.stopped === true) {
        assert_slot_available(char_name);
        take_team_place(char_name);
      }
      char_block.paused = false;
      char_block.held = false;
      char_block.stopped = false;
      char_block.enabled = true;
      if (!char_block.instance) {
        char_block.connected = false;
        if (char_block.monitor) {
          char_block.monitor.destroy();
          char_block.monitor = null;
        }
        start_char(char_name);
      }
      persist_character_settings(char_name, char_block);
      write_pi_monitor_settings(pi_monitor_settings);
      return character_control_state(char_name, char_block);
    });
  }

  function persist_character_settings(char_name, char_block) {
    pi_monitor_settings.characters[char_name] = {};
    for (const key of CHARACTER_SETTING_KEYS) {
      if (key === "script" || key === "typescript") {
        pi_monitor_settings.characters[char_name][key] = char_block[key] || null;
      } else if (Object.prototype.hasOwnProperty.call(char_block, key)) {
        pi_monitor_settings.characters[char_name][key] = char_block[key];
      }
    }
    pi_monitor_settings.characters[char_name].stopped = char_block.stopped === true;
  }

  function stop_character(char_name, ownership) {
    return with_control_lock(char_name, async () => {
      if (ownership && !ownership()) throw new Error("Native character control ownership expired");
      const char_block = character_manage[char_name];
      if (!char_block) throw missing_character_error(char_name);
      char_block.paused = false;
      char_block.held = false;
      char_block.stopped = true;
      char_block.enabled = false;
      await softkill_block(char_block);
      char_block.connected = false;
      persist_character_settings(char_name, char_block);
      write_pi_monitor_settings(pi_monitor_settings);
      return character_control_state(char_name, char_block);
    });
  }

  async function stop_all_characters() {
    const states = [];
    for (const char_name of Object.keys(character_manage).sort()) {
      states.push(await stop_character(char_name));
    }
    return states;
  }

  async function update_character_settings(char_name, raw_patch) {
    return with_control_lock(char_name, async () => {
      const char_block = character_manage[char_name];
      if (!char_block) throw missing_character_error(char_name);
      const patch = normalize_character_settings_patch(raw_patch);
      if (!Object.keys(patch).length) throw settings_error("No character settings were supplied");

      const runtime_keys = ["realm", "script", "typescript", "version"];
      const runtime_changed = runtime_keys.some((key) =>
        Object.prototype.hasOwnProperty.call(patch, key) && patch[key] !== char_block[key],
      );
      const enabled_was_requested = Object.prototype.hasOwnProperty.call(patch, "enabled");
      Object.assign(char_block, patch);

      let restarted = false;
      if (enabled_was_requested && patch.enabled === false) {
        char_block.paused = true;
        char_block.stopped = false;
        await softkill_block(char_block);
        char_block.connected = false;
      } else if (enabled_was_requested && patch.enabled === true) {
        if (!char_block.instance || char_block.enabled === false || char_block.paused === true || char_block.stopped === true) {
          assert_slot_available(char_name);
          take_team_place(char_name);
        }
        char_block.paused = false;
        char_block.held = false;
        char_block.stopped = false;
        char_block.enabled = true;
        char_block.connected = false;
        if (char_block.instance) {
          await softkill_block(char_block);
          restarted = true;
        }
        if (!char_block.instance) start_char(char_name);
      } else if (runtime_changed && char_block.enabled !== false && char_block.instance) {
        char_block.paused = false;
        char_block.connected = false;
        await softkill_block(char_block);
        restarted = true;
        if (!char_block.instance) start_char(char_name);
      }

      persist_character_settings(char_name, char_block);
      write_pi_monitor_settings(pi_monitor_settings);
      return {
        settings: monitor_settings_snapshot(cfg, character_manage),
        character: character_control_state(char_name, char_block),
        restarted,
      };
    });
  }

  async function update_global_settings(raw_patch) {
    const patch = normalize_global_settings_patch(raw_patch);
    if (!Object.keys(patch).length) throw settings_error("No global settings were supplied");
    Object.assign(cfg, patch);
    if (patch.web_app) {
      if (!cfg.web_app || typeof cfg.web_app !== "object") cfg.web_app = {};
      Object.assign(cfg.web_app, patch.web_app);
    }
    for (const key of GLOBAL_SETTING_KEYS) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) pi_monitor_settings.global[key] = patch[key];
    }
    if (patch.web_app) {
      pi_monitor_settings.global.web_app = {
        ...(pi_monitor_settings.global.web_app || {}),
        ...patch.web_app,
      };
    }
    write_pi_monitor_settings(pi_monitor_settings);
    return {
      settings: monitor_settings_snapshot(cfg, character_manage),
      restartRequired: true,
    };
  }

  function team_script(is_merchant) {
    return "adventureland/headless/" + (is_merchant ? "Merchant.js" : "Trio.js");
  }

  /** The team as it plays now: who is on it, and the server the characters start on. */
  function current_team() {
    const { merchant, members } = JSON.parse(process.env.CARACAL_TEAM);
    const names = [merchant, ...members].filter((name) => character_manage[name]);
    return { team: { merchant, members }, realm: names.map((name) => character_manage[name].realm).find(Boolean) || process.env.TEAM_REALM || "" };
  }

  /**
   * Saves who plays after the next start. New members get the script of their kind and start by themselves when that was
   * asked for; everybody who is not on the team stays off, so that the game's limit of characters is never passed.
   */
  function set_team({ team, realm, autostart }) {
    const before = current_team(), saved = pi_monitor_settings.characters;
    const old_names = [before.team.merchant, ...before.team.members], names = team.map((entry) => entry.name);
    for (const { name, type } of team) {
      const block = character_manage[name];
      saved[name] = { typescript: null, version: 0, enabled: false, script: team_script(type === "merchant"), ...(block && Object.fromEntries(CHARACTER_SETTING_KEYS.filter((key) => key in block).map((key) => [key, block[key]]))), ...saved[name] };
      if (!old_names.includes(name)) Object.assign(saved[name], { script: team_script(type === "merchant"), typescript: null, enabled: autostart, stopped: !autostart });
      if (!block || !old_names.includes(name) || realm.replace(/^SR_/, "") !== before.realm.replace(/^SR_/, "")) saved[name].realm = realm;
    }
    for (const name of new Set([...Object.keys(character_manage), ...Object.keys(saved)])) {
      if (!names.includes(name)) saved[name] = { ...saved[name], enabled: false, stopped: true };
    }
    delete pi_monitor_settings.lone_wolf;
    delete pi_monitor_settings.group_hunt;
    write_pi_monitor_settings(pi_monitor_settings);
  }

  /** Characters of the account that are not in the settings yet are added, switched off. Returns the added names. */
  function add_account_characters(account) {
    const account_names = (account && account.characters || []).map((character) => character && character.name).filter(Boolean);
    const added = [];
    for (const name of account_names) {
      if (character_manage[name]) continue;
      const character = {
        realm: current_team().realm || default_realm.key,
        script: team_script(character_account_meta(name).isMerchant),
        typescript: null,
        enabled: false,
        version: 0,
        paused: false,
        stopped: true,
        connected: false,
        instance: null,
        monitor: null,
      };
      character_manage[name] = character;
      pi_monitor_settings.characters[name] = {
        realm: character.realm,
        script: character.script,
        typescript: character.typescript,
        enabled: false,
        stopped: true,
        version: 0,
      };
      added.push(name);
    }
    if (added.length) {
      write_pi_monitor_settings(pi_monitor_settings);
      console.log(`Added ${added.join(", ")} to the character list`);
    }
    return added;
  }

  add_account_characters(my_acc.response);
  my_acc.add_listener(add_account_characters);

  async function sync_character_settings() {
    const known = new Set(Object.keys(character_manage)), account = await my_acc.updateInfo();
    const account_names = account.characters.map((character) => character && character.name).filter(Boolean);
    const account_name_set = new Set(account_names), added = account_names.filter((name) => !known.has(name));
    return {
      settings: monitor_settings_snapshot(cfg, character_manage),
      added,
      accountCharacters: account_names,
      existingConfiguredCharacters: Object.keys(character_manage).filter((name) => account_name_set.has(name)),
    };
  }

  async function restart_caracAL() {
    if (restart_requested) return { restarting: true, alreadyRequested: true };
    restart_requested = true;
    if (fs_regular.existsSync("/.dockerenv")) {
      setTimeout(() => process.exit(0), 250);
      return { restarting: true, supervisor: "docker" };
    }
    if (process.env.CARACAL_LAUNCHER) {
      setTimeout(() => process.emit("SIGTERM", "SIGTERM"), 500);
      return { restarting: true, supervisor: "launcher" };
    }
    setTimeout(() => {
      const restart_process = child_process.spawn(
        "systemctl",
        ["--user", "restart", "caracalplus-headless.service"],
        { detached: true, stdio: "ignore" },
      );
      restart_process.unref();
    }, 250);
    return { restarting: true };
  }

  monitor_settings = {
    state: () => monitor_settings_snapshot(cfg, character_manage),
    update_character: update_character_settings,
    update_global: update_global_settings,
    sync_characters: sync_character_settings,
    restart: restart_caracAL,
    team: current_team,
    set_team,
  };

  const playing = (name) => { const block = character_manage[name]; return Boolean(block && (block.instance || (block.enabled !== false && !block.paused && !block.stopped))); };
  const team_merchant = () => JSON.parse(process.env.CARACAL_TEAM).merchant;
  const stored_json = (key) => { try { return JSON.parse(localStorage.get(key)); } catch (_) { return null; } };
  const share = (key, value) => {
    localStorage.set(key, JSON.stringify(value));
    broadcast_local_storage({ type: "stor", op: "set", ident: "ls", storage_mode, data: { [key]: JSON.stringify(value) } });
  };
  let swapped_out = null;
  storage_alts = createStorageAlts(path.join(PI_PROJECT_ROOT, "runtime", "storage-alts.json"), {
    account: () => my_acc.response.characters,
    team: () => { const { merchant, members } = JSON.parse(process.env.CARACAL_TEAM); return [merchant, ...members]; },
    running: playing,
    profile: (name) => read_profile(name),
    publish: (record) => share(team_merchant() + ".StorageAlt.bags", record),
    needs: () => { const wants = stored_json(team_merchant() + ".StorageAlt.wants"); return Array.isArray(wants) ? wants : []; },
    merchantPlays: () => playing(team_merchant()),
    ask: (id) => share(team_merchant() + ".StorageAlt.hold", { id, at: Date.now() }),
    answered: (id) => { const ready = stored_json(team_merchant() + ".StorageAlt.ready"); return Boolean(ready && ready.id === id && Date.now() - ready.at < 10000); },
    pauseMerchant: () => {
      const name = team_merchant();
      if (!playing(name)) return;
      return with_control_lock(name, async () => {
        swapped_out = name;
        character_manage[name].paused = true;
        await softkill_block(character_manage[name]);
      });
    },
    restoreMerchant: () => {
      const name = swapped_out;
      if (!name) return;
      return with_control_lock(name, async () => {
        swapped_out = null;
        if (character_manage[name].held || character_manage[name].stopped) return;
        character_manage[name].paused = false;
        if (!character_manage[name].instance) start_char(name);
      });
    },
    startWorker: async (name, order) => {
      const block = character_manage[name], script = "adventureland/headless/StorageAlt.js";
      const target = path.join(local_code_root(), "headless", "StorageAlt.js");
      fs_regular.mkdirSync(path.dirname(target), { recursive: true });
      fs_regular.copyFileSync(path.join(PI_PROJECT_ROOT, "scripts", "headless", "StorageAlt.js"), target);
      share(name + ".StorageAlt.request", order);
      Object.assign(block, { own: { script: block.script, typescript: block.typescript, realm: block.realm }, script, typescript: null, realm: character_manage[team_merchant()]?.realm || block.realm, enabled: true, paused: false, stopped: false });
      start_char(name);
    },
    stopWorker: async (name) => {
      const block = character_manage[name];
      Object.assign(block, { enabled: false, stopped: true });
      await softkill_block(block);
      Object.assign(block, block.own);
      delete block.own;
    },
    report: (name) => stored_json(name + ".StorageAlt.status"),
    log: (text) => console.log(text),
  });
  const wolf_team = () => pi_monitor_settings.group_hunt ? (pi_monitor_settings.group_hunt.before.wolf || pi_monitor_settings.group_hunt.before).members : pi_monitor_settings.lone_wolf && !pi_monitor_settings.lone_wolf.event ? pi_monitor_settings.lone_wolf.members : JSON.parse(process.env.CARACAL_TEAM).members;
  const wolf_leader = () => {
    const members = wolf_team();
    const leader = members.find((name) => character_account_meta(name).ctype === "warrior") || members[0], state = stored_json(leader + ".Trio.state");
    return state && { ...state, interruptBossTypes: stored_json(leader + ".Trio.interruptBossTypes") || stored_json(leader + ".Combat.interruptBossTypes") || state.interruptBossTypes, sessionOptions: stored_json(leader + ".Trio.teamOptions") || stored_json(leader + ".Trio.sessionOptions") || state.sessionOptions };
  };
  const wolf_home = () => { const state = wolf_leader(); return state && (state.homeServer || state.serverRegion + state.serverId) || ""; };
  const wolf_schedule = () => wolfRules(pi_monitor_settings.lone_wolf_schedule, pi_monitor_settings.lone_wolf_events);
  const save_wolf_schedule = (change) => {
    pi_monitor_settings.lone_wolf_schedule = changeRules(wolf_schedule(), change);
    write_pi_monitor_settings(pi_monitor_settings);
    run_wolf_tick();
    return pi_monitor_settings.lone_wolf_schedule;
  };
  const wolf_tick = createWolfSchedule({
    wolf: () => pi_monitor_settings.lone_wolf || null,
    active: is_switched_on,
    team: () => wolf_crew(pi_monitor_settings.lone_wolf).some((name) => name !== pi_monitor_settings.lone_wolf.name),
    held: () => wolf_crew(pi_monitor_settings.lone_wolf).some((name) => character_manage[name]?.paused && !character_manage[name].stopped),
    leader: wolf_leader,
    states: () => wolf_team().map((name) => stored_json(name + ".Trio.state")),
    home: wolf_home,
    trip: () => stored_json("cstore_droid_trio_grinch_trip_v1"),
    radar: async () => (await bossRadar()).bosses,
    realms: () => timerSnapshot(bossReports),
    roles: () => {
      const trio = wolf_team();
      return { trio, leader: trio.find((name) => character_account_meta(name).ctype === "warrior") || trio[0] || null, wolf: pi_monitor_settings.lone_wolf?.name || pi_monitor_settings.lone_wolf_name || null, group: pi_monitor_settings.group_hunt?.crew || null };
    },
    visit: () => stored_json("cstore_droid_trio_cave_visit_v1"),
    schedule: wolf_schedule,
    swap: (kind, place = wolf_home()) => {
      const trip = kind && place !== wolf_home() && stored_json("cstore_droid_trio_grinch_trip_v1");
      if (trip?.left) share("cstore_droid_trio_grinch_trip_v1", { hoppedAt: trip.hoppedAt, known: trip.known });
      return swap_lone_wolf(kind, my_acc.resolve_realm("SR_" + place) ? "SR_" + place : undefined, place);
    },
    publish: (record) => share("CaracAL.LoneWolf", record),
    log: (text) => console.log(text),
    missing: () => { const wolf = pi_monitor_settings.lone_wolf; return !wolf ? [] : (wolf.event ? wolf_crew(wolf) : [wolf.name]).filter((name) => !character_manage[name]?.connected); },
    history: () => stored_json("CaracAL.LoneWolf")?.log,
  });
  const run_wolf_tick = (wish) => wolf_tick(wish).catch((error) => console.error("Lone Wolf schedule failed", error));
  const activity_watch = require("../src/activity-watch")({ append: (name, event) => { append_monitor_activity(name, event).catch(() => {}); } });
  setInterval(() => {
    for (const [name, block] of Object.entries(character_manage)) {
      if (!block?.instance) { activity_watch.forget(name); continue; }
      const self = spectatorFeed.frames.get(name)?.self;
      activity_watch.observe(name, { ...block.activityBeat, map: self?.map, x: self?.x, y: self?.y });
    }
    farm_records.saveLogs();
  }, 2000).unref();
  setInterval(() => {
    try { farm_records.publish(Object.entries(character_manage).map(([name, block]) => ({ name, realm: String(block?.realm || "").replace(/^SR_/, ""), connected: Boolean(block?.connected) }))); }
    catch (error) { console.error("Farm records failed", error); }
  }, 10000).unref();
  const ready_since = Date.now();
  let ready_failed = false;
  setInterval(() => {
    try {
      writeReady(path.join(PI_PROJECT_ROOT, "runtime", "ready.json"), readiness({ startedAt: ready_since, caveUntil: stored_json("cstore_droid_trio_cave_v1")?.until, switching: lone_wolf_change || storage_alts.record().order,
        members: Object.entries(character_manage).map(([name, block]) => ({ name, expected: is_switched_on(name), connected: Boolean(block?.connected), reportedAt: spectatorFeed.frames.get(name)?.at || 0 })) }));
      ready_failed = false;
    } catch (error) {
      if (!ready_failed) console.warn("Could not write runtime/ready.json: %s", error.message);
      ready_failed = true;
    }
  }, 10000).unref();
  setInterval(() => run_wolf_tick(), 10000).unref();
  setInterval(() => storage_alts.tick().catch((error) => console.error("Storage trip failed", error)), 2000).unref();

  monitor_controls = {
    list: list_character_controls,
    slots: () => active_slot_usage(),
    pause: pause_character,
    resume: resume_character,
    "lonewolf-on": (name) => set_lone_wolf(name, true),
    "lonewolf-off": (name) => set_lone_wolf(name, false),
    lone_wolf: () => pi_monitor_settings.lone_wolf?.name || null,
    team_roles: async (trio, wolf) => { const answer = await set_team_roles(trio, wolf); run_wolf_tick(); return answer; },
    group_hunt: async (on, members, realm) => {
      const place = realm && my_acc.resolve_realm("SR_" + realm) ? "SR_" + realm : "";
      if (on && realm && !place) throw Object.assign(new Error("This server is not known"), { statusCode: 400 });
      const answer = await set_group_hunt(on, members, place);
      run_wolf_tick();
      return answer;
    },
    lone_wolf_events: (events) => {
      const rules = save_wolf_schedule({ rules: Object.fromEntries(Object.keys(WOLF_EVENTS).map((kind) => [kind, { on: events.map(String).includes(kind) }])) }).rules;
      return Object.keys(rules).filter((kind) => rules[kind].on);
    },
    lone_wolf_schedule: save_wolf_schedule,
    lone_wolf_swap: (mode) => {
      const wolf = pi_monitor_settings.lone_wolf, refuse = (message) => { throw Object.assign(new Error(message), { statusCode: 409 }); };
      if (!wolf) refuse("Lone Wolf is off");
      if (lone_wolf_change) refuse("The team is just being switched. Try again in a moment.");
      if (storage_alts.record().order) refuse("A storage trip is running. Try again when the Merchant is back.");
      if (Boolean(wolf.event) === (mode === "trio")) refuse(mode === "trio" ? "The Trio is already in" : `${wolf.name} already plays alone`);
      void run_wolf_tick(mode);
      return mode;
    },
    stop: stop_character,
    stop_all: stop_all_characters,
    runner_action,
  };

  ["SIGINT", "SIGTERM", "SIGQUIT"].forEach((signal) =>
    process.on(signal, async () => {
      pi_monitor_stats_collector?.stop();
      console.log(`Received ${signal} on master. Rounding up clients`);
      await Promise.all(
        Object.values(character_manage).map((char_block) => {
          char_block.enabled = false;
          return softkill_block(char_block);
        }),
      );
      console.log("now truly exiting");
      process.exit();
    }),
  );

  const initial_start_delay_ms = 2500;
  let initial_start_index = 0;
  const tasks = Object.keys(character_manage).forEach((c_name) => {
    const char = character_manage[c_name];
    char.connected = false;
    char.paused = char.enabled === false;
    if (char.enabled) {
      const delay = initial_start_index++ * initial_start_delay_ms;
      setTimeout(() => {
        if (char.enabled && !char.instance) start_char(c_name);
      }, delay);
    }
  });
  my_acc.add_listener(update_siblings_and_acc);
})().catch((e) => {
  console.error("failed to start caracAL", e);
  setTimeout(() => process.exit(1), 1000);
});
