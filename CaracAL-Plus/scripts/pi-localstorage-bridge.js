(() => {
  "use strict";

  if (window.__piLocalStorageBridgeInstalled) return;
  window.__piLocalStorageBridgeInstalled = true;

  const STATE_ENDPOINT = "/pi-storage/state";
  const SYNC_ENDPOINT = "/pi-storage/sync";
  const POLL_INTERVAL_MS = 1500;
  const FLUSH_DELAY_MS = 120;
  const FULL_READ_MS = 120000;
  const PROTECTED_SYNC_KEY = /^(?:[^.]+\.(?:Trio|LoneWolf)\.(?:autoPeakTarget|autoTargetGoal|deathProtection|interruptBossTypes|monsterMode|monsterObservations|selectedMonster|targetPerformance|trainingStats|teamOptions|options|monsterHuntOptions|loneWolfSetup|tutorialProgress|trainingGearSignature)|[^.]+\.MerchantStand\.cart|CaracAL\.MarketTrends\.v1|[^.]+\.MerchantConfigUI\.(?:settings|lootRules)|cstore_droid_merchant_v[23]_settings_v1|cstore_droid_merchant_v3_loot_rules_v1_.+|[^.]+\.(?:Trio\.(?:sessionOptions|monsterHuntOptions)|Combat\.(?:monsterMode|autoTargetGoal|selectedMonster|interruptBossTypes|trainingStats|targetPerformance|monsterObservations|trainingGearSignature|autoPeakTarget))|cstore_droid_(?:monster_mode_v1|auto_target_goal_v1|selected_monster_v3|trio_interrupt_bosses_v1|training_stats_v3|target_performance_v1|monster_observations_v1|training_gear_signature_v1|auto_peak_target_v1))$/;
  const nativeStorage = {
    setItem: Storage.prototype.setItem,
    getItem: Storage.prototype.getItem,
    removeItem: Storage.prototype.removeItem,
    clear: Storage.prototype.clear,
    key: Storage.prototype.key,
  };
  let suppressSync = 0;
  let initialized = false;
  let piSharedStorageEnabled = true;
  let revision = window.__piStorageRevision || "";
  let fullReadAt = Date.now();
  let knownPiKeys = new Set();
  let observedEntries = new Map();
  let flushTimer = null;
  let pendingSet = new Map();
  let pendingRemove = new Set();
  let syncInFlight = false;
  let inFlightPayload = null;
  const JOURNAL = "CaracAL.pendingWrite.v1";
  const MAX_JOURNAL = 32768;
  let session = null, writer = "", sequence = 0, hidden = false, epoch = 0;
  let saved = null;
  try {
    session = window.sessionStorage;
    const raw = session?.getItem(JOURNAL);
    if (raw && raw.length <= MAX_JOURNAL) {
      const data = JSON.parse(raw);
      if (typeof data?.write?.id === "string" && data.write.id.length <= 64 && Number.isSafeInteger(data.write.seq) &&
          data.write.seq > 0 && data.set && typeof data.set === "object" && Array.isArray(data.remove)) saved = data;
    }
  } catch {}
  let opening = Boolean(session);

  function permitted(key) {
    return typeof key === "string" && key.length <= 512 && !PROTECTED_SYNC_KEY.test(key) &&
      !/(?:auth|password|secret|token|session|api[_-]?key|credential|request|order|command|^__proto__$)/i.test(key);
  }

  function forgetSaved() {
    saved = null;
    try { session?.removeItem(JOURNAL); } catch {}
  }

  function saveFinal(payload) {
    if (!session || !payload.write) return false;
    const set = Object.fromEntries(Object.entries(payload.set).filter(([key]) => permitted(key)));
    const remove = payload.remove.filter(permitted);
    if (!Object.keys(set).length && !remove.length) {
      forgetSaved();
      return true;
    }
    const next = { write: payload.write, set, remove };
    const raw = JSON.stringify(next);
    try {
      if (raw.length <= MAX_JOURNAL) {
        session.setItem(JOURNAL, raw);
        saved = next;
        return true;
      }
    } catch {}
    forgetSaved();
    return false;
  }

  function restoreWriter(payload) {
    if (!opening) return;
    opening = false;
    writer = payload.writer || "";
    sequence = payload.ack || 0;
    if (!saved) return;
    if (saved.write.id !== writer || saved.write.seq <= sequence) {
      forgetSaved();
      return;
    }
    sequence = saved.write.seq - (pendingSet.size || pendingRemove.size ? 0 : 1);
    for (const [key, value] of Object.entries(saved.set)) {
      if (permitted(key) && !pendingSet.has(key) && !pendingRemove.has(key)) queueSet(key, value);
    }
    for (const key of saved.remove) {
      if (permitted(key) && !pendingSet.has(key) && !pendingRemove.has(key)) queueRemove(key);
    }
  }

  function isLocalStorage(target) {
    try {
      return target === window.localStorage;
    } catch (_) {
      return false;
    }
  }

  function localKeys() {
    const keys = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = nativeStorage.key.call(window.localStorage, index);
      if (key !== null) keys.push(key);
    }
    return keys;
  }

  function localSnapshot() {
    const entries = new Map();
    for (const key of localKeys()) {
      const value = nativeStorage.getItem.call(window.localStorage, key);
      if (value !== null) entries.set(key, value);
    }
    return entries;
  }

  function queueSet(key, value) {
    if (!piSharedStorageEnabled || String(key).endsWith(".MerchantStand.cart")) return;
    pendingRemove.delete(key);
    pendingSet.set(key, value);
    scheduleFlush();
  }

  function queueRemove(key) {
    if (!piSharedStorageEnabled) return;
    if (PROTECTED_SYNC_KEY.test(String(key))) return;
    pendingSet.delete(key);
    pendingRemove.add(key);
    scheduleFlush();
  }

  function scheduleFlush() {
    if (flushTimer !== null) return;
    flushTimer = window.setTimeout(() => {
      flushTimer = null;
      void flushPending();
    }, FLUSH_DELAY_MS);
  }

  function applyRemoteEntries(entries) {
    const nextKeys = new Set(Object.keys(entries || {}));
    suppressSync += 1;
    try {
      for (const [key, value] of Object.entries(entries || {})) {
        if (pendingSet.has(key) || pendingRemove.has(key)) continue;
        const stringValue = String(value);
        if (observedEntries.get(key) !== stringValue) {
          nativeStorage.setItem.call(window.localStorage, key, stringValue);
          observedEntries.set(key, stringValue);
        }
      }
      for (const key of knownPiKeys) {
        if (!nextKeys.has(key) && !pendingSet.has(key)) {
          nativeStorage.removeItem.call(window.localStorage, key);
          observedEntries.delete(key);
        }
      }
    } finally {
      suppressSync -= 1;
    }
    knownPiKeys = nextKeys;
  }

  function applyRemoteChanges(entries, removed) {
    suppressSync += 1;
    try {
      for (const [key, value] of Object.entries(entries || {})) {
        knownPiKeys.add(key);
        if (pendingSet.has(key) || pendingRemove.has(key)) continue;
        if (observedEntries.get(key) !== String(value)) {
          nativeStorage.setItem.call(window.localStorage, key, String(value));
          observedEntries.set(key, String(value));
        }
      }
      for (const key of removed || []) {
        if (knownPiKeys.delete(key) && !pendingSet.has(key)) {
          nativeStorage.removeItem.call(window.localStorage, key);
          observedEntries.delete(key);
        }
      }
    } finally {
      suppressSync -= 1;
    }
  }

  function adoptPayload(payload, force = false) {
    if (!payload) return;
    if (Object.prototype.hasOwnProperty.call(payload, "sharedWithPiClient")) {
      piSharedStorageEnabled = payload.sharedWithPiClient !== false;
      window.__piStorageMode = payload.storageMode || null;
      if (!piSharedStorageEnabled) {
        pendingSet = new Map();
        pendingRemove = new Set();
        if (flushTimer !== null) {
          window.clearTimeout(flushTimer);
          flushTimer = null;
        }
        console.warn("Shared server storage is disabled by CaracAL configuration");
        return;
      }
    }
    if (payload.changed === false) return;
    reconcileDirectChanges();
    if (!force && (syncInFlight || pendingSet.size || pendingRemove.size)) return;
    if (payload.base) {
      if (payload.base !== revision) return;
      applyRemoteChanges(payload.entries, payload.removed);
    } else if (payload.entries && typeof payload.entries === "object") {
      applyRemoteEntries(payload.entries);
      fullReadAt = Date.now();
    }
    if (payload.revision) revision = String(payload.revision);
  }

  async function flushPending() {
    if (hidden || opening || !piSharedStorageEnabled || syncInFlight || !initialized || (!pendingSet.size && !pendingRemove.size)) return;
    const started = epoch;
    const set = Object.fromEntries(pendingSet.entries());
    const remove = Array.from(pendingRemove);
    pendingSet = new Map();
    pendingRemove = new Set();
    inFlightPayload = { set, remove };
    if (writer) inFlightPayload.write = { id: writer, seq: ++sequence };
    syncInFlight = true;
    try {
      const response = await fetch(SYNC_ENDPOINT, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(inFlightPayload),
        cache: "no-store",
      });
      if (started !== epoch) return;
      const payload = await response.json();
      if (started !== epoch) return;
      if (response.status === 409 && payload.resetWriter) {
        forgetSaved();
        writer = "";
        revision = "";
        opening = true;
        pendingSet.clear();
        pendingRemove.clear();
        return;
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      if (writer && !(payload.ack >= sequence)) throw new Error("Missing storage acknowledgement");
      if (saved) forgetSaved();
      adoptPayload(payload, true);
    } catch (error) {
      if (started !== epoch) return;
      for (const [key, value] of Object.entries(set)) {
        if (!pendingSet.has(key) && !pendingRemove.has(key)) queueSet(key, value);
      }
      for (const key of remove) {
        if (!pendingSet.has(key) && !pendingRemove.has(key)) queueRemove(key);
      }
      console.debug("Server storage sync unavailable", error);
    } finally {
      if (started === epoch) {
        syncInFlight = false;
        inFlightPayload = null;
        if (pendingSet.size || pendingRemove.size) scheduleFlush();
      }
    }
  }

  function sendPendingBeacon() {
    if (!piSharedStorageEnabled || !initialized || opening) return;
    const set = { ...(inFlightPayload && inFlightPayload.set), ...Object.fromEntries(pendingSet.entries()) };
    const remove = new Set([
      ...((inFlightPayload && inFlightPayload.remove) || []),
      ...pendingRemove,
    ]);
    for (const key of pendingRemove) delete set[key];
    for (const key of Object.keys(set)) remove.delete(key);
    if (!Object.keys(set).length && !remove.size) return clearBrowserMirror();
    const final = { set, remove: Array.from(remove) };
    if (writer) final.write = { id: writer, seq: ++sequence };
    const recorded = saveFinal(final);
    const body = JSON.stringify(final);
    let sent = false;
    try { sent = navigator.sendBeacon?.(SYNC_ENDPOINT, new Blob([body], { type: "application/json" })); } catch {}
    if (!sent) {
      void fetch(SYNC_ENDPOINT, { method: "PUT", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
    }
    if (recorded) {
      clearBrowserMirror();
      pendingSet.clear();
      pendingRemove.clear();
    } else {
      pendingSet = new Map(Object.entries(set));
      pendingRemove = remove;
    }
  }

  function clearBrowserMirror() {
    const keys = new Set([
      ...knownPiKeys,
      ...Object.keys((inFlightPayload && inFlightPayload.set) || {}),
      ...((inFlightPayload && inFlightPayload.remove) || []),
      ...pendingSet.keys(),
      ...pendingRemove,
    ]);
    suppressSync += 1;
    try {
      for (const key of keys) {
        if (!PROTECTED_SYNC_KEY.test(key)) nativeStorage.removeItem.call(window.localStorage, key);
      }
    } finally {
      suppressSync -= 1;
    }
    knownPiKeys = new Set();
    revision = "";
    observedEntries = localSnapshot();
  }

  function reconcileDirectChanges() {
    if (!initialized || suppressSync || !piSharedStorageEnabled) return;
    const storage = window.localStorage;
    const count = storage.length;
    for (let index = 0; index < count; index++) {
      const key = nativeStorage.key.call(storage, index);
      if (key === null) continue;
      const value = nativeStorage.getItem.call(storage, key);
      if (value !== null && observedEntries.get(key) !== value) {
        observedEntries.set(key, value);
        queueSet(key, value);
      }
    }
    if (observedEntries.size <= count) return;
    for (const key of observedEntries.keys()) {
      if (nativeStorage.getItem.call(storage, key) !== null) continue;
      observedEntries.delete(key);
      queueRemove(key);
    }
  }

  function seedFromServer() {
    const seed = window.__piStorageSeed;
    if (!seed || typeof seed !== "object") return {};
    const local = localSnapshot();
    const missing = {};
    const entries = seed.entries && typeof seed.entries === "object" ? seed.entries : {};
    observedEntries = local;
    for (const [key, value] of local) {
      if (!Object.prototype.hasOwnProperty.call(entries, key)) missing[key] = value;
    }
    applyRemoteEntries(entries);
    initialized = true;
    if (!saved) for (const [key, value] of Object.entries(missing)) queueSet(key, value);
    return missing;
  }

  async function initializeFromServer() {
    if (!initialized || opening) {
      const started = epoch;
      try {
        const suffix = opening ? "?writer=" + encodeURIComponent(saved?.write.id || "1") +
          (revision && !saved ? "&revision=" + encodeURIComponent(revision) : "") : "";
        const response = await fetch(STATE_ENDPOINT + suffix, { cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const payload = await response.json();
        if (started !== epoch) return;
        const recovering = Boolean(saved);
        if (recovering && payload.writer && payload.writer !== saved.write.id && payload.entries) {
          for (const key of localKeys()) if (PROTECTED_SYNC_KEY.test(key)) knownPiKeys.add(key);
        }
        restoreWriter(payload);
        if (initialized) {
          adoptPayload(payload, true);
          return flushPending();
        }
        const local = localSnapshot();
        const entries = payload.entries && typeof payload.entries === "object" ? payload.entries : {};
        const missing = {};
        observedEntries = local;
        for (const [key, value] of local) {
          if (!Object.prototype.hasOwnProperty.call(entries, key)) missing[key] = value;
        }
        adoptPayload(payload, true);
        initialized = true;
        if (!recovering) for (const [key, value] of Object.entries(missing)) queueSet(key, value);
      } catch (error) {
        console.debug("Server storage bridge unavailable", error);
      }
    }
    void flushPending();
  }

  async function pollServer() {
    const started = epoch;
    try {
      if (hidden) return;
      if (opening) return await initializeFromServer();
      const known = encodeURIComponent(revision);
      const suffix = revision ? "?revision=" + known + (Date.now() - fullReadAt < FULL_READ_MS ? "&since=" + known : "") : "";
      const response = await fetch(STATE_ENDPOINT + suffix, { cache: "no-store" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const payload = await response.json();
      if (started !== epoch || opening) return;
      adoptPayload(payload);
      initialized = true;
    } catch (error) {
      console.debug("Server storage poll unavailable", error);
    } finally {
      window.setTimeout(pollServer, POLL_INTERVAL_MS);
    }
  }

  Storage.prototype.setItem = function (key, value) {
    const stringKey = String(key);
    const stringValue = String(value);
    nativeStorage.setItem.call(this, stringKey, stringValue);
    if (isLocalStorage(this)) observedEntries.set(stringKey, stringValue);
    if (isLocalStorage(this) && !suppressSync) queueSet(stringKey, stringValue);
  };

  Storage.prototype.removeItem = function (key) {
    const stringKey = String(key);
    if (isLocalStorage(this) && PROTECTED_SYNC_KEY.test(stringKey) &&
        observedEntries.has(stringKey)) {
      nativeStorage.setItem.call(this, stringKey, observedEntries.get(stringKey));
      return;
    }
    nativeStorage.removeItem.call(this, stringKey);
    if (isLocalStorage(this)) observedEntries.delete(stringKey);
    if (isLocalStorage(this) && !suppressSync) queueRemove(stringKey);
  };

  Storage.prototype.clear = function () {
    const keys = isLocalStorage(this) ? localKeys() : [];
    const preserved = isLocalStorage(this)
      ? Object.fromEntries(keys
        .filter((key) => PROTECTED_SYNC_KEY.test(key))
        .map((key) => [key, nativeStorage.getItem.call(this, key)]))
      : {};
    nativeStorage.clear.call(this);
    if (isLocalStorage(this)) {
      for (const [key, value] of Object.entries(preserved)) {
        if (value !== null) nativeStorage.setItem.call(this, key, value);
      }
      observedEntries = new Map(Object.entries(preserved));
    }
    if (isLocalStorage(this) && !suppressSync) keys.forEach(queueRemove);
  };

  seedFromServer();
  window.__piStorageReady = initializeFromServer();
  window.setTimeout(pollServer, POLL_INTERVAL_MS);
  window.setInterval(reconcileDirectChanges, 250);
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== window.localStorage || suppressSync) return;
    if (event.key === null) observedEntries = localSnapshot();
    else if (event.newValue === null) observedEntries.delete(event.key);
    else observedEntries.set(event.key, event.newValue);
  });
  window.addEventListener("pagehide", () => {
    if (hidden) return;
    reconcileDirectChanges();
    hidden = true;
    epoch++;
    sendPendingBeacon();
    syncInFlight = false;
    inFlightPayload = null;
  });
  window.addEventListener("pageshow", () => {
    if (!hidden) return;
    hidden = false;
    opening = Boolean(session);
    void initializeFromServer();
  });
})();
