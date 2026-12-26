(() => {
  const {merchant: MERCHANT_NAME = "no-merchant", leader: LEADER_NAME = "no-leader"} = window.CARACAL_TEAM || {};
  const BUTTON_ID = "pi-monitor-tools-button";
  const MENU_ID = "pi-monitor-tools-menu";
  const OVERLAY_ID = "pi-character-overlay";
  const CHARACTER_WINDOWS_ID = "pi-character-windows";
  const CHARACTER_WINDOW_ATTR = "data-pi-character-window";
  const PI_WINDOW_KIND_ATTR = "data-pi-window-kind";
  const CHARACTER_WINDOW_STATE_PREFIX = "pi-character-window-state:";
  const CHARACTER_WINDOW_LAYOUT_ENDPOINT = "/pi-monitor/window-layout";
  const CHARACTER_CONTROL_ATTR = "data-pi-character-control";
  const CHARACTER_STOP_ATTR = "data-pi-character-stop";
  const CHARACTER_HUB_ATTR = "data-pi-character-hub";
  const CHARACTER_SETTINGS_ATTR = "data-pi-character-settings";
  const CHARACTER_CONTROLS_ID = "pi-character-controls";
  const CHARACTER_SETTINGS_MENU_ID = "pi-character-settings-menu";
  const SETTINGS_PANEL_ID = "pi-character-settings-panel";
  const HUB_MINIMAP_VIEW_KEY = "caracalHubViewInMinimap";
  const SETTINGS_ENDPOINT = "/pi-settings/state";
  const CLIENT_UPDATE_CHECK_ENDPOINT = "/pi-client-update/check";
  const CLIENT_UPDATE_APPLY_ENDPOINT = "/pi-client-update/apply";
  const SERVER_LATENCY_ENDPOINT = "/pi-monitor/server-latency";
  const SERVER_LATENCY_PANEL_ID = "pi-server-latency-panel";
  const RESOURCE_PANEL_ID = "pi-resource-panel";
  const RESOURCE_ENDPOINT = "/pi-monitor/resources";
  const OPERATIONS_DASHBOARD_ID = "caracal-operations-dashboard";
  const OPERATIONS_STORAGE_ENDPOINT = "/pi-storage/state";
  const OPERATIONS_STORAGE_SYNC_ENDPOINT = "/pi-storage/sync";
  const OPERATIONS_SESSION_METRICS_RESET_KEY = "CaracAL.Operations.metricsReset";
  const OPERATIONS_ACTIVITY_ENDPOINT = "/pi-monitor/activity";
  const OPERATIONS_STATS_ENDPOINT = "/pi-monitor/stats";
  const OPERATIONS_AUTH_ENDPOINT = "/pi-auth/state";
  const LAYOUT_MODE_STORAGE_KEY = "caracal-layout-mode";
  const DETAILED_TAB_STORAGE_KEY = "caracal-detailed-tab";
  const LIVE_SELECTED_CHAR_KEY = "caracal-live-selected-char";
  const LIVE_SIDEBAR_TAB_KEY = "caracal-live-sidebar-tab";
  const LIVE_CHART_TAB_KEY = "caracal-live-chart-tab";
  const LIVE_CHART_RANGE_KEY = "caracal-live-chart-range";
  const LIVE_BATTLE_TEXT_KEY = "caracal-live-battle-text-on";
  const LIVE_CLIENTS_KEY = "caracal-live-clients";
  const LIVE_VIEW_MODE_KEY = "caracal-live-view-mode";
  const LIVE_CARD_ORDER_KEY = "caracal-live-card-order";
  const LIVE_BG_MODE_KEY = "caracal-live-bg-mode";
  const LIVE_THEME_KEY = "caracal-live-theme";
  const LIVE_SIDEBAR_COLLAPSED_KEY = "caracal-live-sidebar-collapsed";
  const VALID_LAYOUT_MODES = ["classic", "detailed", "live"];

  function opsReadStorage(key, fallback) {
    try { return window.localStorage.getItem(key) || fallback; } catch (_) { return fallback; }
  }
  function opsWriteStorage(key, value) {
    try { window.localStorage.setItem(key, value); } catch (_) {}
  }

  let operationsLayoutMode = opsReadStorage(LAYOUT_MODE_STORAGE_KEY, "live");
  if (!VALID_LAYOUT_MODES.includes(operationsLayoutMode)) operationsLayoutMode = "classic";
  let operationsDetailedTab = opsReadStorage(DETAILED_TAB_STORAGE_KEY, "characters");
  let operationsLiveSelectedChar = opsReadStorage(LIVE_SELECTED_CHAR_KEY, "");
  let operationsLiveSidebarTab = opsReadStorage(LIVE_SIDEBAR_TAB_KEY, "character");
  if (operationsLiveSidebarTab === "storage") operationsLiveSidebarTab = "stats";
  let operationsLiveChartTab = opsReadStorage(LIVE_CHART_TAB_KEY, "gold");
  const operationsLiveChartRanges = {};
  const liveChartRange = (tab) => (operationsLiveChartRanges[tab] ||= opsReadStorage(`${LIVE_CHART_RANGE_KEY}-${tab}`, "24h"));
  let operationsLiveViewMode = opsReadStorage(LIVE_VIEW_MODE_KEY, "map");
  let operationsLiveBgMode = opsReadStorage(LIVE_BG_MODE_KEY, "hub");
  let operationsLiveTheme = opsReadStorage(LIVE_THEME_KEY, "default");
  let operationsLiveSidebarCollapsed = opsReadStorage(LIVE_SIDEBAR_COLLAPSED_KEY, "0") === "1";
  const liveListHidden = {
    nearby: opsReadStorage("caracal-live-nearby-hidden", "0") === "1",
    fighting: opsReadStorage("caracal-live-fighting-hidden", "0") === "1",
  };
  let liveBankSort = { running:false, message:"" };
  function paintBankSort(root) {
    const button = root.querySelector(".clive-sort-bank");
    if (!button) return;
    button.disabled = liveBankSort.running || operationsViewOnly;
    button.textContent = liveBankSort.running ? "Sorting…" : "Sort bank";
    button.parentElement.querySelector("[role=status]").textContent = liveBankSort.message;
  }
  async function requestBankSort(statusOnly = false) {
    if (operationsViewOnly || (!statusOnly && liveBankSort.running)) return;
    liveBankSort = { running:true, message:statusOnly ? liveBankSort.message : "Sending request…" };
    paintBankSort(document);
    try {
      const response = await fetch("/pi-merchant/" + MERCHANT_NAME + "/action", {
        method:"POST", headers:{ "Content-Type":"application/json" }, cache:"no-store",
        body:JSON.stringify({ action:"bank", payload:{ operation:statusOnly ? "sortStatus" : "sort" } }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !result.sort) throw new Error(result.error || "Sort status unavailable");
      liveBankSort = result.sort;
      if (liveBankSort.running) setTimeout(() => requestBankSort(true), 2500);
      else refreshOperationsStorage();
    } catch (error) {
      liveBankSort = { running:false, message:error.message || "Sort status unavailable" };
    }
    paintBankSort(document);
  }

  let operationsLiveBankSearch = "";
  let operationsLiveLogFilter = "All";
  let operationsLiveLogModalOpen = false;
  let operationsLiveTrackerModalOpen = false;
  let operationsLiveTrackerBounds = (() => { try { return JSON.parse(opsReadStorage("caracal-window-tracker", "null")); } catch (_) { return null; } })();
  let operationsLiveLedgerModalOpen = false;
  let operationsLiveLedgerBounds = (() => { try { return JSON.parse(opsReadStorage("caracal-window-ledger", "null")); } catch (_) { return null; } })();
  let operationsLiveLedgerTab = "overview";
  let operationsLiveLedgerRange = opsReadStorage("caracal-live-ledger-range", "24h");
  let operationsLiveLedgerTxFilter = "all";
  let operationsLiveLedgerSearch = "";
  let operationsLiveLedgerCategory = "";
  const operationsLiveLedger = { range: null, data: null, askedAt: 0, asking: false };
  const operationsLiveGear = new Map();
  let operationsLiveGearTimer = null;
  let operationsLiveControlsModalOpen = false;
  document.addEventListener("keydown", (evt) => {
    if (evt.key === "Escape" && operationsLiveGraphPanel?.classList.contains("is-expanded")) opsLiveExpandGraphs(false);
    if (evt.key === "Escape") document.getElementById("caracal-ui-settings")?.remove();
    if (evt.key === "Escape" && (operationsLiveLogModalOpen || operationsLiveTrackerModalOpen || operationsLiveLedgerModalOpen || operationsLiveControlsModalOpen)) {
      operationsLiveLogModalOpen = false;
      operationsLiveTrackerModalOpen = false;
      operationsLiveLedgerModalOpen = false;
      operationsLiveControlsModalOpen = false;
      operationsRequestLiveRender();
    }
  });
  let operationsLiveBalance = opsReadStorage("caracal-live-chart-balance", "accountGold");
  let operationsLiveGraphPanel = null;
  let operationsLiveBattleText = opsReadStorage(LIVE_BATTLE_TEXT_KEY, "");
  const liveBattleTextOn = () => operationsLiveBattleText !== "0";
  const LIVE_UI_KEY = "caracal-live-ui";
  const LIVE_UI_DEFAULTS = {
    bar: 16, party: 1, logs: 10, buffSize: 16, sharedBuffs: false, bossBars: true, lowPower: false,
    rotate: true, rotateSeconds: 30,
    text: {
      size: 1, time: 1, icons: true, iconSize: 1, debuffs: true,
      damage: { show: true, size: 1, color: "" }, crit: { show: true, size: 1, color: "" }, hurt: { show: true, size: 1, color: "" }, heal: { show: true, size: 1, color: "" },
      mp: { show: true, size: 1, color: "" }, gold: { show: true, size: 1, color: "" }, word: { show: true, size: 1, color: "" },
    },
  };
  const liveUiMerge = (base, saved) => Object.fromEntries(Object.entries(base).map(([key, standard]) => {
    const value = saved && typeof saved === "object" ? saved[key] : undefined;
    if (typeof standard === "object") return [key, liveUiMerge(standard, value)];
    return [key, typeof value === typeof standard ? value : standard];
  }));
  let liveUi = liveUiMerge(LIVE_UI_DEFAULTS, null);
  try { liveUi = liveUiMerge(LIVE_UI_DEFAULTS, JSON.parse(opsReadStorage(LIVE_UI_KEY, "null"))); } catch (_) {}
  function liveUiApply() {
    const style = document.documentElement.style;
    style.setProperty("--clive-bar-size", `${liveUi.bar}px`);
    document.documentElement.classList.toggle("live-reduced", liveUi.lowPower);
    style.setProperty("--fx-size", liveUi.buffSize + "px");
    style.setProperty("--fx-scale", (liveUi.buffSize - 2) / 24);
    style.setProperty("--clive-party-zoom", liveUi.party);
    style.setProperty("--clive-log-size", `${liveUi.logs}px`);
  }
  liveUiApply();
  const LIVE_NAMEPLATES_KEY = "caracal-live-nameplates-on";
  let liveNameplates = opsReadStorage(LIVE_NAMEPLATES_KEY, "");
  const liveNameplatesOn = () => liveNameplates !== "0";
  const liveLogClock = new Intl.DateTimeFormat([], { hour12:false, hour:"2-digit", minute:"2-digit", second:"2-digit" });
  let operationsLiveLastRenderAt = 0;
  let operationsLiveForceRender = true;
  let operationsLiveHubWarmTimer = null;
  const operationsLiveHubLoadedChars = new Set();

  function operationsRequestLiveRender() {
    operationsLiveForceRender = true;
    const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    if (dashboard) dashboard.dataset.layoutKey = "";
    renderOperationsDashboard();
  }

  function operationsApplyLayoutClasses() {
    if (!document.body) return;
    document.body.classList.toggle("caracal-detailed-layout", operationsLayoutMode === "detailed");
    document.body.classList.toggle("caracal-live-layout", operationsLayoutMode === "live");
    document.documentElement.dataset.caracalLiveTheme = operationsLiveTheme;
  }
  operationsApplyLayoutClasses();
  if (!document.body) document.addEventListener("DOMContentLoaded", operationsApplyLayoutClasses, { once: true });

  function operationsSetLayoutMode(mode) {
    const prev = operationsLayoutMode;
    const next = VALID_LAYOUT_MODES.includes(mode) ? mode : "classic";
    operationsLiveControlsModalOpen = false;
    operationsLayoutMode = next;
    if (next !== "live") opsSpectatorDisconnect();
    operationsLiveForceRender = true;
    operationsLastGraphDrawAt = 0;
    opsWriteStorage(LAYOUT_MODE_STORAGE_KEY, next);
    operationsApplyLayoutClasses();
    const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    if (dashboard) dashboard.dataset.layoutKey = "";
    renderOperationsDashboard();
    if (prev !== next) {
      bindPartyFrameTiles();
      bindCharacterNames();
      renderHubMinimapViews();
    }
    if (prev !== next && (prev === "live" || next === "live")) {
      refreshOperationsStorage();
    }
  }

  function operationsSetDetailedTab(tab) {
    operationsDetailedTab = tab;
    opsWriteStorage(DETAILED_TAB_STORAGE_KEY, tab);
    const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    if (dashboard) dashboard.dataset.layoutKey = "";
    renderOperationsDashboard();
  }

  function operationsSetLiveSelectedChar(name) {
    operationsLiveSelectedChar = name;
    opsWriteStorage(LIVE_SELECTED_CHAR_KEY, name);
  }

  const LIVE_PIN_KEY = "caracal-live-pin";
  let livePinned = opsReadStorage(LIVE_PIN_KEY, "1") !== "0";
  let liveViewNames = [];
  let liveViewSince = Date.now();
  function livePin(name) {
    livePinned = !(livePinned && operationsLiveSelectedChar === name) || !liveUi.rotate;
    opsWriteStorage(LIVE_PIN_KEY, livePinned ? "1" : "0");
    liveViewSince = Date.now();
    operationsSetLiveSelectedChar(name);
  }
  function liveRotate() {
    if (livePinned || !liveUi.rotate || operationsLayoutMode !== "live" || document.hidden || liveClients.has(operationsLiveSelectedChar) ||
        document.querySelector(".clive-modal-backdrop, #caracal-ui-settings, .clive-right:hover")) {
      liveViewSince = Math.max(liveViewSince, Date.now() - liveUi.rotateSeconds * 1000 + 5000);
      return;
    }
    if (Date.now() - liveViewSince < liveUi.rotateSeconds * 1000) return;
    const others = liveViewNames.filter((name) => name !== operationsLiveSelectedChar && !liveClients.has(name));
    liveViewSince = Date.now();
    if (!others.length) return;
    operationsSetLiveSelectedChar(others[Math.floor(Math.random() * others.length)]);
    operationsRequestLiveRender();
  }
  window.setInterval(liveRotate, 1000);

  /** Tells the view on screen what blocked the page, so that it can report a drop in frames (pi-client-server.js, /pi-perf). */
  function tellSlowFrame(text) {
    const frame = document.querySelector(".clive-hub-frame.is-active");
    try { frame?.contentWindow?.postMessage({ type: "caracal-slow-frame", text }, new URL(frame.src).origin); } catch (_) {}
  }
  /** The views name it in their report when the page is behind another window, where a system may slow it down. */
  function tellPageFocus() {
    document.querySelectorAll(".clive-hub-frame").forEach((frame) => {
      try { frame.contentWindow?.postMessage({ type: "caracal-page-focus", focused: document.hasFocus() }, new URL(frame.src).origin); } catch (_) {}
    });
  }
  window.setInterval(() => { if (!document.hidden) tellPageFocus(); }, 2000);
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.duration < 90) continue;
        const scripts = Array.from(entry.scripts || []).sort((a, b) => b.duration - a.duration).slice(0, 4).map((script) =>
          `${Math.round(script.duration)}ms ${script.invoker || script.invokerType} ${script.sourceFunctionName || ""}@${String(script.sourceURL || "").split("/").pop().split("?")[0]}:${script.sourceCharPosition} [${script.windowAttribution}]`);
        const drawing = entry.renderStart ? entry.startTime + entry.duration - entry.renderStart : 0;
        tellSlowFrame(`long frame ${Math.round(entry.duration)}ms, blocked ${Math.round(entry.blockingDuration || 0)}ms, drawing ${Math.round(drawing)}ms, ${scripts.join("; ") || "no page script"}`);
      }
    }).observe({ type: "long-animation-frame" });
  } catch (_) {}
  const OPERATIONS_GAME_DATA_ENDPOINT = "/pi-game-data/trio";
  const CLIENT_LAUNCH_MODE_STORAGE_KEY = "pi-client-launch-mode";
  const OPTIONAL_MENU_FEATURES_STORAGE_KEY = "pi-optional-menu-features";
  const SCRIPT_DASHBOARD_MENU_ID = "pi-ingame-scripts-menu";
  const INGAME_SCRIPT_DASHBOARDS = [
    { id: "merchant-dashboard", label: "Merchant Dashboard", shortLabel: "Dashboard", icon: "🏪", group: "Merchant" },
    { id: "merchant-config", label: "Merchant Configuration", shortLabel: "Settings", icon: "⚙️", group: "Merchant" },
    { id: "merchant-route", label: "Merchant Patrol Route Editor", shortLabel: "Patrol", icon: "🧭", group: "Merchant" },
    { id: "merchant-log", label: "Merchant Activity Log", shortLabel: "Activity", icon: "📜", group: "Merchant" },
    { id: "merchant-server", label: "Switch Trio Server", shortLabel: "Server", icon: "🌐", group: "Merchant" },
    { id: "merchant-loot", label: "Merchant V3 Loot Policies", shortLabel: "Loot rules", icon: "📦", group: "Merchant" },
    { id: "merchant-upgrade", label: "Merchant V3 Upgrade Rules", shortLabel: "Upgrades", icon: "🛠️", group: "Merchant" },
    { id: "merchant-anniversary", label: "Events", shortLabel: "Events", icon: "🎪", group: "Merchant" },
    { id: "merchant-ponty", label: "Merchant V3 Ponty Items", shortLabel: "Ponty", icon: "🛒", group: "Merchant" },
    { id: "merchant-deliver", label: "Merchant Gear Delivery", shortLabel: "Deliver", icon: "🎁", group: "Merchant" },
    { id: "merchant-craft", label: "Leo Crafting", shortLabel: "Craft", icon: "🔨", group: "Merchant" },
    { id: "gear-tiers", label: "Gear Tiers", shortLabel: "Gear tiers", icon: "⚔️", group: "Trio" },
    { id: "trio-options", label: "Session Options", shortLabel: "Options", icon: "⚙️", group: "Trio" },
    { id: "trio-warrior-options", label: "Warrior Options", shortLabel: "Warrior", icon: "⚔️", group: "Trio" },
    { id: "trio-priest-options", label: "Priest Options", shortLabel: "Priest", icon: "✚", group: "Trio" },
    { id: "trio-ranger-options", label: "Ranger Options", shortLabel: "Ranger", icon: "🏹", group: "Trio" },
    { id: "trio-rogue-options", label: "Rogue Options", shortLabel: "Rogue", icon: "🗡️", group: "Trio" },
    { id: "trio-mage-options", label: "Mage Options", shortLabel: "Mage", icon: "🔮", group: "Trio" },
    { id: "trio-hunt", label: "Trio Hunt", shortLabel: "Hunt", icon: "🎯", group: "Trio" },
    { id: "trio-hunt-menu", label: "Hunt Menu", shortLabel: "Targets", icon: "🐉", group: "Trio" },
    { id: "trio-log", label: "Trio Activity Log", shortLabel: "Activity", icon: "📜", group: "Trio" },
    { id: "trio-inventory", label: "Trio Inventory", shortLabel: "Inventory", icon: "🎒", group: "Trio" },
    { id: "trio-runtime", label: "Trio Runtime", shortLabel: "Runtime", icon: "🖥️", group: "Trio" },
    { id: "trio-stats", label: "Trio Stats", shortLabel: "Stats", icon: "📊", group: "Trio" },
    { id: "trio-graphs", label: "Trio Graphs", shortLabel: "Graphs", icon: "📈", group: "Trio" },
    { id: "trio-combat", label: "Combat & DPS", shortLabel: "Combat & DPS", icon: "⚔️", group: "Trio" },
    { id: "trio-dungeons", label: "Cave & Crypt", shortLabel: "Cave & Crypt", icon: "🗝️", group: "Trio" },
    { id: "trio-bosses", label: "Boss Radar", shortLabel: "Boss Radar", icon: "📡", group: "Trio" },
    { id: "trio-gear", label: "Gear & Loadout", shortLabel: "Gear & Loadout", icon: "🛡️", group: "Trio" },
    { id: "trio-map", label: "World Map", shortLabel: "World Map", icon: "🗺️", group: "Trio" },
    { id: "trio-ai", label: "Party AI", shortLabel: "Party AI", icon: "🧠", group: "Trio" },
    { id: "trio-timeline", label: "Session Replay", shortLabel: "Session Replay", icon: "🕒", group: "Trio" },
    { id: "trio-loot-feed", label: "Loot Feed", shortLabel: "Loot Feed", icon: "💎", group: "Other" },
    { id: "trio-xp-planner", label: "XP Planner", shortLabel: "XP Planner", icon: "📐", group: "Other" },
    { id: "trio-quick", label: "Quick Actions", shortLabel: "Quick Actions", icon: "⚡", group: "Other" },
    { id: "alts", label: "Characters", shortLabel: "Characters", icon: "🧳", group: "Other" },
    { id: "logistics", label: "Logistics", shortLabel: "Logistics", icon: "🚚", group: "Other" },
    { id: "drop-calculator", label: "Drop Calculator", shortLabel: "Drops", icon: "🎲", group: "Other" },
    { id: "script-storage", label: "Script Storage", shortLabel: "Storage", icon: "🗄️", group: "Other" },
  ];
  const boundNames = new WeakSet();
  const controlStates = new Map();
  let settingsSnapshot = null;
  function readOptionalMenuFeatures() {
    const defaults = { ingameScripts: true };
    try {
      const stored = JSON.parse(window.localStorage.getItem(OPTIONAL_MENU_FEATURES_STORAGE_KEY) || "null");
      if (!stored || typeof stored !== "object") return defaults;
      return Object.fromEntries(Object.keys(defaults).map((key) => [key, defaults[key] && stored[key] !== false]));
    } catch (_) {
      return defaults;
    }
  }
  const optionalMenuFeatures = readOptionalMenuFeatures();
  function optionalMenuFeatureEnabled(key) {
    return optionalMenuFeatures[key] === true;
  }
  function setOptionalMenuFeature(key, enabled) {
    if (!Object.prototype.hasOwnProperty.call(optionalMenuFeatures, key)) return;
    optionalMenuFeatures[key] = enabled === true;
    try {
      window.localStorage.setItem(OPTIONAL_MENU_FEATURES_STORAGE_KEY, JSON.stringify(optionalMenuFeatures));
    } catch (_) { }
    if (!enabled) {
      if (key === "ingameScripts") {
        closeIngameScriptMenu();
        if (window.PiScriptDashboards && typeof window.PiScriptDashboards.closeAll === "function") {
          window.PiScriptDashboards.closeAll();
        } else {
          document.querySelectorAll(".pi-script-dashboard-window").forEach((panel) => panel.remove());
        }
      }
    }
    if (document.getElementById(MENU_ID)) {
      document.getElementById(MENU_ID)?.remove();
      openToolsMenu();
    }
  }
  function readClientLaunchMode() {
    try {
      return window.localStorage.getItem(CLIENT_LAUNCH_MODE_STORAGE_KEY) === "official"
        ? "official"
        : "custom";
    } catch (_) {
      return "custom";
    }
  }
  let clientLaunchMode = readClientLaunchMode();
  let nextWindowZIndex = 2147483000;
  let activeWindowInteraction = null;
  let persistedWindowLayout = null;
  let persistedWindowLayoutReady = false;
  let persistedWindowRestoreAttempted = false;
  let restoringPersistedWindows = false;
  let persistWindowLayoutTimer = null;
  let resourceRefreshTimer = null;
  let scriptDashboardLoadPromise = null;
  let operationsStorageSnapshot = null;
  let operationsStorageRefresh = null;
  let operationsBankMovedAt = 0;
  const operationsPrevious = new Map();
  const operationsSeenCharActivity = new Map();
  let operationsLiveMerchantState = null;
  let operationsLiveMerchantStateAt = 0;
  let operationsLiveMerchantStateInFlight = false;
  let operationsLiveCharMetrics = null;
  let operationsLiveCharMetricsAt = 0;
  let operationsLiveCharMetricsInFlight = false;
  let operationsFullSeen = null;
  async function operationsReadFullStorage() {
    const had = operationsFullSeen;
    const response = await fetch(OPERATIONS_STORAGE_ENDPOINT + (had ? "?since=" + encodeURIComponent(had.revision) : ""), { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared script storage is unavailable");
    if (payload.base) {
      payload.entries = { ...had.entries, ...payload.entries };
      (payload.removed || []).forEach((key) => { delete payload.entries[key]; });
    }
    operationsFullSeen = { revision: payload.revision, entries: { ...payload.entries } };
    return payload;
  }
  function operationsEnsureLiveCharMetrics() {
    if (operationsLiveCharMetricsInFlight) return;
    if (Date.now() - operationsLiveCharMetricsAt < 5000) return;
    operationsLiveCharMetricsInFlight = true;
    operationsLiveCharMetricsAt = Date.now();
    operationsReadFullStorage()
      .then((payload) => {
        if (payload && payload.ok && payload.entries && typeof payload.entries === "object") {
          operationsLiveCharMetrics = payload.entries;
          operationsRequestLiveRender();
        }
      })
      .catch(() => {})
      .finally(() => {
        operationsLiveCharMetricsInFlight = false;
      });
  }
  function operationsEnsureLiveMerchantState(name) {
    if (!name || operationsLiveMerchantStateInFlight) return;
    if (Date.now() - operationsLiveMerchantStateAt < 2500) return;
    operationsLiveMerchantStateInFlight = true;
    operationsLiveMerchantStateAt = Date.now();
    fetch(`/pi-merchant/${encodeURIComponent(name)}/dashboard`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const nextState = payload && payload.ok
          ? (payload.state && typeof payload.state === "object" ? payload.state : payload)
          : null;
        if (nextState) {
          operationsLiveMerchantState = nextState;
          operationsRequestLiveRender();
        }
      })
      .catch(() => {})
      .finally(() => {
        operationsLiveMerchantStateInFlight = false;
      });
  }
  const operationsLastSnapshots = new Map();
  const operationsLastBoxes = new Map();
  const operationsActivity = [];
  let operationsActivityLoad = null;
  let operationsStatsLoad = null;
  let operationsStats = [];
  let operationsHistoryTotalsByRange = null;
  let operationsStatsRevision = "";
  let operationsGoldHistory = [];
  let operationsEarnings = [];
  let operationsBreakdowns = {};
  let operationsCharSeries = {};
  let operationsStatsLastSentAt = 0;
  let operationsHistoryRange = "month";
  let operationsLastGraphDrawAt = 0;
  let operationsLastGraphData = null;
  let operationsGraphMissingSince = 0;
  let operationsActivityHydrated = false;
  let operationsViewOnly = true;
  window.PiOperationsViewOnly = () => operationsViewOnly;
  window.PiOpenLogin = () => operationsOpenLoginModal();
  const fetchOfPage = window.fetch?.bind(window);
  if (fetchOfPage) window.fetch = (input, options) => {
    const method = String(options?.method || input?.method || "GET").toUpperCase(), address = new URL(String(input?.url || input), location.href);
    if (operationsViewOnly && operationsAuthLoaded && !["GET", "HEAD"].includes(method) && address.origin === location.origin && !["/login", "/logout"].includes(address.pathname)) {
      return Promise.reject(new Error("Sign in to change this."));
    }
    return fetchOfPage(input, options);
  };
  /** Keeps every control of a window switched off for visitors, also the ones that are drawn later. */
  function lockForVisitors(panel) {
    if (!operationsViewOnly) return;
    const lock = () => {
      if (!operationsViewOnly) return watch.disconnect();
      panel.querySelectorAll("input, select, textarea, button").forEach((control) => {
        if (control.disabled || control.dataset.visitorMay !== undefined || /^(?:close|×|check again|refresh|cancel)$/i.test(control.textContent.trim())) return;
        control.disabled = true;
        control.title = "Sign in to change this";
      });
    };
    const watch = new MutationObserver(lock);
    watch.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    lock();
  }
  let operationsAuthLoaded = false;
  let operationsBankViewMode = "tab";
  let operationsTrackerViewMode = "monsters";
  let equipmentWindow = null;

  function operationsMarkLayoutDirty() {
    const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    if (dashboard) delete dashboard.dataset.layoutKey;
  }

  /**
   * The monitor loads read-only for visitors who are not signed in. Offer a way to sign in from this page instead of
   * requiring a visit to another site first; the login page returns here afterwards.
   */
  function operationsSyncSignInLink() {
    const id = "caracal-sign-in-link";
    const existing = document.getElementById(id);
    if (!operationsViewOnly) { existing?.remove(); return; }
    if (existing || !document.body) return;
    const link = document.createElement("a");
    link.id = id;
    link.href = "/login?next=" + encodeURIComponent(location.pathname + location.search);
    link.textContent = "SIGN IN";
    link.title = "Sign in to use CaracAL controls";
    link.addEventListener("click", (event) => {
      event.preventDefault();
      operationsOpenLoginModal();
    });
    style(link, {
      position: "fixed", top: "8px", left: "8px", zIndex: "2147483645", cursor: "pointer", textDecoration: "none",
      background: "#3d3218", color: "#ffe093", border: "1px solid #d6a844", borderRadius: "4px",
      padding: "5px 10px", font: "11px 'Courier New', monospace",
    });
    document.body.append(link);
  }

  function operationsOpenLoginModal() {
    const existing = document.getElementById("caracal-live-login-modal");
    if (existing) {
      existing.querySelector("input[name='username']")?.focus();
      return;
    }
    const overlay = document.createElement("div");
    overlay.id = "caracal-live-login-modal";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "rgba(5, 8, 16, 0.72)",
      backdropFilter: "blur(4px)",
      padding: "16px",
    });

    const card = document.createElement("form");
    Object.assign(card.style, {
      width: "min(360px, 100%)",
      background: "linear-gradient(180deg, rgba(20, 24, 34, 0.98), rgba(12, 15, 22, 0.98))",
      border: "1px solid var(--clive-accent, #d9c83c)",
      borderRadius: "10px",
      boxShadow: "0 20px 60px rgba(0, 0, 0, 0.65)",
      padding: "18px 20px",
      color: "var(--clive-text, #f2f4f8)",
      fontFamily: "var(--clive-font, system-ui, -apple-system, sans-serif)",
      display: "flex",
      flexDirection: "column",
      gap: "12px",
    });

    const header = document.createElement("div");
    Object.assign(header.style, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" });
    const title = document.createElement("div");
    title.textContent = "Sign in to CaracAL+";
    Object.assign(title.style, { fontSize: "15px", fontWeight: "700", color: "var(--clive-accent, #d9c83c)", letterSpacing: "0.02em" });
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.title = "Close";
    Object.assign(closeBtn.style, {
      background: "transparent", border: "1px solid rgba(255,255,255,0.2)", color: "#e2e8f0",
      borderRadius: "5px", width: "26px", height: "26px", cursor: "pointer", fontSize: "16px", lineHeight: "1",
    });
    header.append(title, closeBtn);

    const makeField = (labelText, name, type, autocomplete) => {
      const label = document.createElement("label");
      Object.assign(label.style, { display: "flex", flexDirection: "column", gap: "5px", fontSize: "12px", color: "#cbd5e1" });
      label.textContent = labelText;
      const input = document.createElement("input");
      input.name = name;
      input.type = type;
      input.required = true;
      input.autocomplete = autocomplete;
      Object.assign(input.style, {
        width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: "6px",
        border: "1px solid rgba(255,255,255,0.22)", background: "rgba(8, 10, 16, 0.9)",
        color: "#f8fafc", fontSize: "13px", outline: "none",
      });
      label.appendChild(input);
      return { label, input };
    };
    const userField = makeField("Username", "username", "text", "username");
    const passField = makeField("Password", "password", "password", "current-password");

    const errorEl = document.createElement("div");
    Object.assign(errorEl.style, {
      display: "none", fontSize: "12px", color: "#fca5a5", background: "rgba(127, 29, 29, 0.35)",
      border: "1px solid rgba(248, 113, 113, 0.45)", borderRadius: "6px", padding: "7px 9px",
    });

    const actions = document.createElement("div");
    Object.assign(actions.style, { display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" });
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "Cancel";
    Object.assign(cancelBtn.style, {
      padding: "7px 14px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.2)",
      background: "rgba(255,255,255,0.06)", color: "#e2e8f0", cursor: "pointer", fontSize: "12px", fontWeight: "600",
    });
    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.textContent = "Sign in";
    Object.assign(submitBtn.style, {
      padding: "7px 16px", borderRadius: "6px", border: "1px solid var(--clive-accent, #d9c83c)",
      background: "var(--clive-accent, #d9c83c)", color: "#111318", cursor: "pointer", fontSize: "12px", fontWeight: "700",
    });
    actions.append(cancelBtn, submitBtn);

    card.append(header, userField.label, passField.label, errorEl, actions);
    overlay.appendChild(card);

    const onKeyDown = (event) => {
      if (event.key === "Escape") close();
    };
    const close = () => {
      window.removeEventListener("keydown", onKeyDown, true);
      overlay.remove();
    };
    window.addEventListener("keydown", onKeyDown, true);
    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });

    card.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorEl.style.display = "none";
      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in...";
      try {
        const response = await fetch("/login", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            username: userField.input.value.trim(),
            password: passField.input.value,
            next: location.pathname + location.search,
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.ok !== true) {
          throw new Error(payload.error || "Invalid username or password.");
        }
        close();
        await operationsRefreshAuthState();
        operationsRequestLiveRender();
        if (typeof showDashboardNotice === "function") showDashboardNotice("Signed in to CaracAL+ controls.");
      } catch (error) {
        errorEl.textContent = error.message || "Sign-in failed.";
        errorEl.style.display = "block";
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign in";
        passField.input.focus();
        passField.input.select();
      }
    });

    document.body.appendChild(overlay);
    userField.input.focus();
  }

  async function operationsPerformLogout(button) {
    if (button) button.disabled = true;
    try {
      const response = await fetch("/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { accept: "application/json" },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.ok !== true) {
        throw new Error(payload.error || "Sign-out failed.");
      }
      await operationsRefreshAuthState();
      operationsRequestLiveRender();
      if (typeof showDashboardNotice === "function") showDashboardNotice("Signed out.");
    } catch (error) {
      if (typeof showDashboardNotice === "function") showDashboardNotice(error.message || "Sign-out failed.", true);
    } finally {
      if (button) button.disabled = false;
    }
  }

  function operationsRefreshAuthState() {
    return fetch(OPERATIONS_AUTH_ENDPOINT, { cache: "no-store", credentials: "same-origin" })
      .then((response) => response.json().catch(() => ({})).then((payload) => {
        if (!response.ok || payload.ok !== true) throw new Error(payload.error || "Authentication state unavailable");
        const nextViewOnly = payload.viewOnly !== false;
        const changed = !operationsAuthLoaded || nextViewOnly !== operationsViewOnly;
        operationsViewOnly = nextViewOnly;
        operationsAuthLoaded = true;
        operationsSyncSignInLink();
        if (changed) {
          document.getElementById(MENU_ID)?.remove();
          operationsMarkLayoutDirty();
          mountToolsButton();
          bindCharacterNames();
          renderOperationsDashboard();
          window.PiScriptDashboards?.refresh?.();
        }
        return payload;
      }))
      .catch((error) => {
        if (!operationsAuthLoaded || !operationsViewOnly) {
          operationsViewOnly = true;
          operationsAuthLoaded = true;
          document.getElementById(MENU_ID)?.remove();
          operationsMarkLayoutDirty();
          mountToolsButton();
          bindCharacterNames();
          renderOperationsDashboard();
        }
        operationsSyncSignInLink();
        console.debug("CaracAL monitor authentication state unavailable", error);
        return { ok: false, viewOnly: true };
      });
  }

  async function operationsFetchJsonDeadline(endpoint, options = {}, timeoutMs = 10000) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timer;
    try {
      return await Promise.race([
        Promise.resolve().then(() => fetch(endpoint, { ...options,
          ...(controller ? { signal: controller.signal } : {}) }))
          .then(async response => ({ response, payload: await response.json().catch(() => ({})) })),
        new Promise((resolve, reject) => {
          timer = window.setTimeout(() => {
            if (controller) controller.abort();
            reject(new Error("Monitor request timed out; the next poll will retry."));
          }, timeoutMs);
        }),
      ]);
    } finally {
      window.clearTimeout(timer);
    }
  }

  let operationsActivityLoadedTo = 0;
  function operationsLoadActivity() {
    if (operationsActivityLoad) return operationsActivityLoad;
    const since = operationsActivityHydrated && operationsActivityLoadedTo ? `?since=${new Date(operationsActivityLoadedTo - 60000).toISOString()}` : "";
    operationsActivityLoad = operationsFetchJsonDeadline(OPERATIONS_ACTIVITY_ENDPOINT + since, { cache: "no-store" })
      .then(({ response, payload }) => {
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Server activity history is unavailable");
        const loaded = Object.entries(payload.characters || {}).flatMap(([name, events]) => (Array.isArray(events) ? events : [])
          .filter((event) => event && event.message && event.time)
          .map((event) => ({ name, message: String(event.message), time: new Date(event.time) }))
          .filter((event) => !Number.isNaN(event.time.getTime())));
        operationsActivityLoadedTo = loaded.reduce((latest, event) => Math.max(latest, Math.min(Date.now(), event.time.getTime())), operationsActivityLoadedTo);
        const seen = new Set();
        const merged = [...operationsActivity, ...loaded].filter((event) => {
          const key = `${event.name}\u0000${event.time.toISOString()}\u0000${event.message}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        operationsActivity.splice(0, operationsActivity.length, ...merged);
        operationsTrimActivity();
        operationsActivityHydrated = true;
        operationsSeedActivity();
        renderOperationsDashboard();
      })
      .catch((error) => {
        operationsActivityHydrated = true;
        console.debug("CaracAL server activity history unavailable", error);
      })
      .finally(() => {
        operationsActivityLoad = null;
      });
    return operationsActivityLoad;
  }

  function operationsPersistActivity(event) {
    if (!event || operationsViewOnly) return;
    fetch(OPERATIONS_ACTIVITY_ENDPOINT, {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ name: event.name, message: event.message, time: event.time.toISOString() }),
    })
      .then((response) => response.json().catch(() => ({})).then((payload) => {
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Server activity history write failed");
      }))
      .catch((error) => console.debug("CaracAL server activity history write unavailable", error));
  }

  function operationsHistorySample(snapshots) {
    const characters = [];
    const seen = new Set();
    snapshots.forEach((snapshot) => {
      const source = snapshot.shared?.metrics && typeof snapshot.shared.metrics === "object"
        ? snapshot.shared.metrics
        : {};
      const trio = snapshot.shared?.trio && typeof snapshot.shared.trio === "object" ? snapshot.shared.trio : null;
      const member = trio?.members?.[snapshot.name]?.metrics;
      const metrics = operationsGraphNormalizeMetrics(Object.keys(source).length ? source : member || {});
      if (!Object.keys(source).length && !member) return;
      const name = String(snapshot.name || metrics.characterName || "Unknown").slice(0, 160);
      if (seen.has(name)) return;
      seen.add(name);
      characters.push({
        name,
        role: snapshot.role || "",
        startedAt: metrics.startedAt || source.startedAt || source.sessionStartedAt || "",
        goldEarned: metrics.lootGold || 0,
        goldBanked: Number(source.goldBanked ?? member?.goldBanked) || 0,
        xpGained: metrics.xpGained || 0,
        kills: metrics.kills || Object.values(metrics.mobKills || {}).reduce((sum, value) => sum + (Number(value) || 0), 0),
        mobKills: metrics.mobKills || {},
        itemCounts: metrics.itemCounts || {},
        damage: metrics.damage || {},
      });
    });
    if (!characters.length) return null;
    const startedAt = characters.map((character) => operationsTimestamp(character.startedAt)).filter(Number.isFinite).sort((a, b) => a - b)[0] || 0;
    const sessionKey = `${characters.map((character) => character.name).sort().join(",")}|${startedAt || "unknown"}`;
    const minute = Math.floor(Date.now() / 60000) * 60000;
    const balance = operationsAccountGold(snapshots);
    return { version: 2, at: new Date(minute).toISOString(), sessionKey, characters,
      accountGold: balance.bankGold !== null ? balance.total : null, bankGold: balance.bankGold };
  }

  function operationsLoadStats() {
    if (operationsStatsLoad) return operationsStatsLoad;
    operationsStatsLoad = operationsFetchJsonDeadline(OPERATIONS_STATS_ENDPOINT + "?summary=1&monthStart=" + operationsHistoryRangeStart("month"), { cache: "no-store", credentials: "same-origin" })
      .then(({ response, payload }) => {
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Server statistics history is unavailable");
        operationsStats = Array.isArray(payload.samples) ? payload.samples : [];
        operationsHistoryTotalsByRange = payload.historyTotalsByRange || null;
        operationsStatsRevision = String(payload.updatedAt || "");
        operationsGoldHistory = Array.isArray(payload.goldHistory) ? payload.goldHistory : [];
        operationsEarnings = Array.isArray(payload.earnings) ? payload.earnings : [];
        operationsBreakdowns = payload.breakdowns || {};
        operationsCharSeries = payload.charSeries && typeof payload.charSeries === "object" ? payload.charSeries : {};
        operationsRequestLiveRender();
        const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
        if (dashboard) operationsUpdateHistoryPanel(dashboard, dashboard._caracalSnapshots || []);
      })
      .catch((error) => console.debug("CaracAL server statistics history unavailable", error))
      .finally(() => { operationsStatsLoad = null; });
    return operationsStatsLoad;
  }

  function operationsPersistStats(snapshots) {
    if (Date.now() - operationsStatsLastSentAt < 55000) return;
    operationsStatsLastSentAt = Date.now();
    operationsLoadStats();
  }

  function operationsTrimActivity() {
    const perCharacter = new Map();
    operationsActivity
      .slice()
      .sort((left, right) => right.time.getTime() - left.time.getTime())
      .forEach((event) => {
        const events = perCharacter.get(event.name) || [];
        if (events.length < 250) events.push(event);
        perCharacter.set(event.name, events);
      });
    const trimmed = Array.from(perCharacter.values()).flat().sort((left, right) => right.time.getTime() - left.time.getTime());
    operationsActivity.splice(0, operationsActivity.length, ...trimmed);
  }

  function operationsSeedActivity() {
    const snapshots = Array.from(document.querySelectorAll(".botUIContainer > .box")).map(operationsSnapshot);
    const seeded = [];
    snapshots.forEach((snapshot) => {
      if (!snapshot || !snapshot.name || operationsActivity.some((event) => event.name === snapshot.name)) return;
      const event = { name: snapshot.name, message: "Monitor connected", time: new Date() };
      operationsActivity.unshift(event);
      seeded.push(event);
    });
    if (!seeded.length) return;
    operationsTrimActivity();
    seeded.forEach(operationsPersistActivity);
  }

  function clientLaunchModeLabel() {
    return clientLaunchMode === "official"
      ? "Official Adventure Land"
      : "CaracAL+ client · shared server storage";
  }

  function clientLaunchModeTitle() {
    return clientLaunchMode === "official"
      ? "New client launches use Official Adventure Land and its separate browser storage. Click to switch to the CaracAL+ client."
      : "New client launches use the CaracAL+ client and shared server storage. Click to switch to Official Adventure Land.";
  }

  function setClientLaunchMode(button) {
    clientLaunchMode = clientLaunchMode === "custom" ? "official" : "custom";
    try { window.localStorage.setItem(CLIENT_LAUNCH_MODE_STORAGE_KEY, clientLaunchMode); } catch (_) { }
    if (button) {
      button.textContent = "Launch clients: " + clientLaunchModeLabel();
      button.title = clientLaunchModeTitle();
      button.setAttribute("aria-pressed", String(clientLaunchMode === "official"));
    }
  }

  function style(element, values) {
    Object.assign(element.style, values);
    return element;
  }

  const MONITOR_TILE_STYLE_ID = "caracal-party-frame-tile-styles";
  const SPRITE_ORIGIN = "https://adventure.land";
  const SPRITE_RENDERER_FILE_SETS = [
    [
      "/pi-sprite/common-functions",
      "/pi-sprite/legacy-functions",
      "/pi-sprite/data",
      "/pi-sprite/html",
    ],
    [
      "/js/common_functions.js",
      "/js/old_common_functions.js",
      "/data.js",
      "/js/html.js",
    ],
  ];
  let spriteRendererPromise = null;
  let operationsCatalogLoad = null;
  let operationsCatalogItems = [];
  let operationsCatalogMonsters = [];
  let operationsTrackerCatalogAttempted = false;
  let operationsTrackerMonsterWindow = null;
  const OPERATIONS_CATALOG_ALIASES = {
    ringjs: "ringsj",
    npbelt: "hpbelt",
    rawemerald: "gem0",
  };

  function installPartyFrameTileStyles() {
    document.body.classList.add("caracal-monitor-page");
    if (document.getElementById(MONITOR_TILE_STYLE_ID)) return;
    const styleNode = document.createElement("style");
    styleNode.id = MONITOR_TILE_STYLE_ID;
    styleNode.textContent = `
      body.caracal-monitor-page {
        padding-top: 56px !important;
        box-sizing: border-box;
      }
      body.caracal-monitor-page .botUIContainer {
        display: flex !important;
        flex-wrap: wrap !important;
        align-items: flex-start !important;
        gap: 8px !important;
        margin: 0 !important;
        padding: 0 8px 12px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box {
        box-sizing: border-box !important;
        display: block !important;
        flex: 1 1 255px !important;
        min-width: 235px !important;
        max-width: 315px !important;
        margin: 0 !important;
        padding: 5px !important;
        border: 3px solid #929292 !important;
        border-radius: 0 !important;
        background: #050505 !important;
        box-shadow: 0 0 0 1px #202020, 0 2px 0 #000 !important;
        vertical-align: top !important;
      }
      body.caracal-monitor-page .botUIContainer > .caracal-ops-paused-placeholder {
        position: relative !important;
        border-color: #b58b3e !important;
        opacity: .92;
      }
      body.caracal-monitor-page .caracal-paused-banner {
        grid-column: 1 / -1 !important;
        margin: 8px 0 2px !important;
        padding: 7px 9px !important;
        border: 1px solid #b58b3e !important;
        border-radius: 5px !important;
        background: #2a2111 !important;
        color: #f4d17a !important;
        font: 700 12px/16px system-ui, "Segoe UI", sans-serif !important;
        letter-spacing: .04em !important;
        text-align: center !important;
        text-transform: uppercase !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .boxRow {
        box-sizing: border-box !important;
        margin: 2px 0 !important;
        line-height: 16px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name {
        display: block !important;
        min-height: 18px !important;
        border-bottom: 1px solid #6d6d6d !important;
        font-size: 18px !important;
        line-height: 18px !important;
        text-align: center !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name .textDisplayLabel {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name .textDisplayValue {
        display: block !important;
        float: none !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .realm,
      body.caracal-monitor-page .botUIContainer > .box .not_rip,
      body.caracal-monitor-page .botUIContainer > .box .level,
      body.caracal-monitor-page .botUIContainer > .box .class_name {
        min-height: 15px !important;
        border-bottom: 1px dotted #444 !important;
        font-size: 13px !important;
        line-height: 15px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay {
        margin: 3px 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay .border {
        height: 20px !important;
        border: 3px solid #858585 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay .barLabel {
        top: -20px !important;
        height: 20px !important;
        overflow: hidden !important;
        font-size: 15px !important;
        line-height: 20px !important;
        text-align: center !important;
        text-shadow: 1px 1px #000 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay .barLabel .value {
        display: inline !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay:not(.name):not(.realm):not(.not_rip):not(.level) {
        display: grid !important;
        grid-template-columns: max-content minmax(0, 1fr) !important;
        gap: 6px !important;
        min-height: 16px !important;
        border-bottom: 1px dotted #393939 !important;
        font-size: 14px !important;
        line-height: 16px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay:not(.name):not(.realm):not(.not_rip):not(.level) .textDisplayValue {
        float: none !important;
        min-width: 0 !important;
        overflow: hidden !important;
        text-align: right !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .current_status .textDisplayValue {
        color: #f6d36a !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .sprite_skin,
      body.caracal-monitor-page .botUIContainer > .box .sprite_ctype,
      body.caracal-monitor-page .botUIContainer > .box .sprite_cx,
      body.caracal-monitor-page .botUIContainer > .box .sprite_cosmetic_head_y {
        display: none !important;
        visibility: hidden !important;
        width: 0 !important;
        min-width: 0 !important;
        height: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
      }
      .caracal-party-portrait {
        position: relative !important;
        display: flex !important;
        align-items: flex-end !important;
        justify-content: center !important;
        width: 56px !important;
        height: 58px !important;
        margin: 0 auto 3px !important;
        overflow: hidden !important;
        background: #050505 !important;
        image-rendering: pixelated !important;
      }
      .caracal-party-portrait-fallback {
        display: grid !important;
        width: 100% !important;
        height: 100% !important;
        place-items: center !important;
        color: #d9d9d9 !important;
        font-size: 22px !important;
        text-transform: uppercase !important;
      }
      .caracal-party-portrait img {
        image-rendering: pixelated !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .minimap {
        margin-top: 5px !important;
        border-top: 1px solid #555 !important;
        padding-top: 4px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .minimap img {
        display: block !important;
        width: 100% !important;
        height: 220px !important;
        max-height: none !important;
        object-fit: fill !important;
        image-rendering: pixelated !important;
      }

      body.caracal-monitor-page {
        background: #070b12 !important;
        color: #edf4f7 !important;
        font-family: system-ui, "Segoe UI", sans-serif !important;
      }
      body.caracal-monitor-page .botUIContainer {
        display: grid !important;
        grid-template-columns: repeat(var(--caracal-character-columns, 1), minmax(0, 1fr)) !important;
        align-items: stretch !important;
        box-sizing: border-box !important;
        width: min(1840px, calc(100vw - 28px)) !important;
        max-width: none !important;
        margin: 0 auto !important;
        padding: 12px 0 24px !important;
        gap: 12px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box {
        position: relative !important;
        min-width: 0 !important;
        max-width: none !important;
        width: auto !important;
        flex: none !important;
        padding: 14px !important;
        border: 1px solid #315164 !important;
        border-left: 4px solid #28c7b2 !important;
        border-radius: 10px !important;
        background: linear-gradient(180deg, #111b29 0%, #0b121d 100%) !important;
        box-shadow: 0 8px 26px rgba(0, 0, 0, .35) !important;
        font-family: system-ui, "Segoe UI", sans-serif !important;
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
      }
      body.caracal-monitor-page .botUIContainer > .box,
      body.caracal-monitor-page .botUIContainer > .caracal-character-activity {
        width: 100% !important;
        align-self: stretch !important;
      }
      body.caracal-monitor-page .caracal-character-activity {
        box-sizing: border-box;
        min-width: 0;
        padding: 12px 13px;
        border: 1px solid #2c4355;
        border-top: 2px solid #2c9eaa;
        border-radius: 10px;
        background: linear-gradient(180deg, #101d29 0%, #0b141f 100%);
        box-shadow: 0 6px 18px rgba(0, 0, 0, .2);
        color: #dbe8ec;
      }
      body.caracal-monitor-page .caracal-character-activity-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
      }
      body.caracal-monitor-page .caracal-character-activity-title {
        min-width: 0;
        overflow: hidden;
        color: #69d7df;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: .11em;
        text-overflow: ellipsis;
        text-transform: uppercase;
        white-space: nowrap;
      }
      body.caracal-monitor-page .caracal-character-activity-live {
        flex: 0 0 auto;
        color: #7ce8ae;
        font-size: 10px;
        font-weight: 750;
        letter-spacing: .05em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-character-activity-current {
        margin-top: 9px;
        padding: 9px 10px;
        border: 1px solid #1a6670;
        border-radius: 7px;
        background: #0c252d;
      }
      body.caracal-monitor-page .caracal-character-activity-current-label {
        color: #8fb7c1;
        font-size: 10px;
        letter-spacing: .08em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-character-activity-current-value {
        margin-top: 3px;
        color: #f3f8fa;
        font-size: 14px;
        font-weight: 700;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-character-activity-meta {
        margin-top: 4px;
        color: #8fa8b4;
        font-size: 10px;
        line-height: 1.3;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-character-activity-history {
        display: grid;
        gap: 4px;
        height: 220px;
        min-height: 220px;
        max-height: 220px;
        margin-top: 9px;
        overflow-y: auto;
        overflow-anchor: none;
        padding-right: 4px;
        scrollbar-color: #2c6674 #08131b;
        scrollbar-width: thin;
      }
      body.caracal-monitor-page .caracal-character-activity-event {
        display: grid;
        grid-template-columns: 58px minmax(0, 1fr);
        gap: 7px;
        padding-top: 4px;
        border-top: 1px solid rgba(101, 137, 156, .16);
        color: #c8d6dc;
        font-size: 10px;
        line-height: 1.3;
      }
      body.caracal-monitor-page .caracal-character-activity-event-time {
        color: #77c9d2;
      }
      body.caracal-monitor-page .caracal-character-activity-event-message {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait {
        position: absolute !important;
        left: 14px !important;
        top: 12px !important;
        width: 102px !important;
        height: 118px !important;
        margin: 0 !important;
        border: 1px solid #235e6b !important;
        border-radius: 8px !important;
        background: #08131b !important;
        box-shadow: inset 0 0 0 1px rgba(255,255,255,.04) !important;
        display: flex !important;
        align-items: flex-end !important;
        justify-content: center !important;
        overflow: visible !important;
        z-index: 4 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait {
        cursor: pointer !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait:focus-visible {
        outline: 2px solid #ffd34e !important;
        outline-offset: 2px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait > div:not(.caracal-party-portrait-fallback) {
        position: absolute !important;
        left: 0 !important;
        top: 0 !important;
        bottom: 0 !important;
        width: 100% !important;
        height: 100% !important;
        transform: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait-fallback {
        color: #9db4c2 !important;
        font: 700 18px system-ui, "Segoe UI", sans-serif !important;
      }
      body.caracal-monitor-page .caracal-equipment-modal {
        position: fixed;
        inset: 0;
        z-index: 2147482500;
        display: grid;
        place-items: center;
        padding: 18px;
        background: rgba(0, 0, 0, .68);
      }
      body.caracal-monitor-page .caracal-equipment-window {
        box-sizing: border-box;
        width: min(382px, calc(100vw - 36px));
        max-height: min(560px, calc(100vh - 36px));
        overflow: auto;
        padding: 10px;
        border: 3px solid #888;
        border-radius: 2px;
        background: #050505;
        color: #fff;
        box-shadow: 0 12px 34px rgba(0, 0, 0, .8);
        font-family: system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-equipment-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 8px;
      }
      body.caracal-monitor-page .caracal-equipment-title {
        min-width: 0;
        color: #fff;
        font-size: 16px;
        font-weight: 800;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-equipment-close {
        flex: 0 0 auto;
        width: 28px;
        height: 28px;
        border: 1px solid #777;
        border-radius: 2px;
        background: #171717;
        color: #fff;
        cursor: pointer;
        font-size: 18px;
        line-height: 24px;
      }
      body.caracal-monitor-page .caracal-equipment-close:hover,
      body.caracal-monitor-page .caracal-equipment-close:focus-visible {
        border-color: #ffd34e;
        color: #ffd34e;
        outline: none;
      }
      body.caracal-monitor-page .caracal-equipment-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(56px, 1fr));
        gap: 4px;
      }
      body.caracal-monitor-page .caracal-equipment-slot {
        position: relative;
        aspect-ratio: 1;
        min-width: 0;
        min-height: 56px;
        box-sizing: border-box;
        border: 2px solid #777;
        background: #080808;
        color: #fff;
        overflow: hidden;
      }
      body.caracal-monitor-page .caracal-equipment-slot.empty {
        border-color: #555;
      }
      body.caracal-monitor-page .caracal-equipment-slot-icon {
        display: grid;
        width: 100%;
        height: 100%;
        place-items: center;
        overflow: hidden;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-equipment-slot-icon > * {
        max-width: 100%;
        max-height: 100%;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-equipment-slot-level,
      body.caracal-monitor-page .caracal-equipment-slot-quantity {
        position: absolute;
        z-index: 2;
        min-width: 14px;
        padding: 0 2px;
        background: rgba(0, 0, 0, .8);
        color: #fff;
        font: 700 11px/14px ui-monospace, SFMono-Regular, Consolas, monospace;
        text-align: center;
        text-shadow: 1px 1px #000;
      }
      body.caracal-monitor-page .caracal-equipment-slot-level {
        top: 0;
        left: 0;
        color: #f6d36a;
      }
      body.caracal-monitor-page .caracal-equipment-slot-quantity {
        right: 0;
        bottom: 0;
      }
      body.caracal-monitor-page .caracal-equipment-slot-label {
        position: absolute;
        right: 2px;
        bottom: 1px;
        left: 2px;
        overflow: hidden;
        color: #dce6ea;
        font: 600 8px/10px system-ui, "Segoe UI", sans-serif;
        text-align: center;
        text-overflow: ellipsis;
        text-shadow: 1px 1px #000;
        white-space: nowrap;
      }
      body.caracal-monitor-page .botUIContainer > .box .name {
        display: grid !important;
        grid-template-columns: repeat(4, 27px) !important;
        grid-auto-rows: auto !important;
        align-items: center !important;
        gap: 2px !important;
        justify-content: start !important;
        align-content: start !important;
        min-height: 31px !important;
        margin-left: 120px !important;
        border: 0 !important;
        color: #f5f8fa !important;
        font: 700 18px/22px system-ui, "Segoe UI", sans-serif !important;
        text-align: left !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name .textDisplayValue {
        grid-column: 1 / -1 !important;
        width: max-content !important;
        overflow: visible !important;
        text-overflow: clip !important;
        flex: 1 1 auto !important;
        min-width: 0 !important;
        color: #f5f8fa !important;
        font: inherit !important;
        text-align: left !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name button {
        box-sizing: border-box !important;
        flex: 0 0 auto !important;
        width: 27px !important;
        min-width: 27px !important;
        height: 25px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 1px solid #456276 !important;
        border-radius: 5px !important;
        background: #172535 !important;
        color: #bfe9f0 !important;
        font: 13px/23px system-ui, "Segoe UI", sans-serif !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name [data-pi-script-shortcuts] {
        display: contents !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .realm,
      body.caracal-monitor-page .botUIContainer > .box .not_rip,
      body.caracal-monitor-page .botUIContainer > .box .level {
        margin-left: 120px !important;
        border: 0 !important;
        color: #8da3b2 !important;
        font: 12px/17px system-ui, "Segoe UI", sans-serif !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .realm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .not_rip .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .level .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .class_name .textDisplayValue {
        color: #e2edf1 !important;
        font-weight: 650 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay {
        clear: both !important;
        margin: 9px 0 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay .border {
        height: 15px !important;
        border: 1px solid #4d6170 !important;
        border-radius: 4px !important;
        background: #0a0f16 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay .barLabel {
        top: -18px !important;
        height: 15px !important;
        font: 650 12px/15px system-ui, "Segoe UI", sans-serif !important;
        text-shadow: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay:not(.name):not(.realm):not(.not_rip):not(.level) {
        min-height: 20px !important;
        border-bottom: 1px solid rgba(112, 145, 161, .16) !important;
        color: #8da3b2 !important;
        font: 12px/20px system-ui, "Segoe UI", sans-serif !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay:not(.name):not(.realm):not(.not_rip):not(.level) .textDisplayValue {
        color: #eef4f5 !important;
        font-weight: 600 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .current_status {
        margin: 12px 0 4px !important;
        padding: 8px 10px !important;
        border: 1px solid #1a6670 !important;
        border-radius: 7px !important;
        background: #0c252d !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .current_status .textDisplayValue {
        color: #8fe7dc !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .minimap {
        display: flex !important;
        box-sizing: border-box !important;
        width: 100% !important;
        height: 220px !important;
        min-height: 220px !important;
        margin-top: auto !important;
        align-self: end !important;
        overflow: hidden !important;
        border-top: 1px solid rgba(112, 145, 161, .3) !important;
        padding-top: 8px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box {
        padding-bottom: 246px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .minimap {
        position: absolute !important;
        left: 14px !important;
        right: 14px !important;
        bottom: 14px !important;
        width: auto !important;
        height: 220px !important;
        min-height: 220px !important;
        margin: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .minimap img {
        display: block !important;
        width: 100% !important;
        height: 100% !important;
        max-height: none !important;
        object-fit: fill !important;
        image-rendering: pixelated !important;
      }

      body.caracal-monitor-page .botUIContainer > .box {
        display: grid !important;
        grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        column-gap: 9px !important;
        row-gap: 0 !important;
        align-content: start !important;
        padding-top: 134px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait,
      body.caracal-monitor-page .botUIContainer > .box .name,
      body.caracal-monitor-page .botUIContainer > .box .realm,
      body.caracal-monitor-page .botUIContainer > .box .server,
      body.caracal-monitor-page .botUIContainer > .box .location,
      body.caracal-monitor-page .botUIContainer > .box .not_rip,
      body.caracal-monitor-page .botUIContainer > .box .level,
      body.caracal-monitor-page .botUIContainer > .box .class_name,
      body.caracal-monitor-page .botUIContainer > .box .uptime,
      body.caracal-monitor-page .botUIContainer > .box .progressBarDisplay,
      body.caracal-monitor-page .botUIContainer > .box .current_status,
      body.caracal-monitor-page .botUIContainer > .box .location,
      body.caracal-monitor-page .botUIContainer > .box .connection,
      body.caracal-monitor-page .botUIContainer > .box .modifiers,
      body.caracal-monitor-page .botUIContainer > .box .minimap {
        grid-column: 1 / -1 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-party-portrait {
        grid-row: auto !important;
        grid-column: auto !important;
        top: 14px !important;
        left: 14px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name,
      body.caracal-monitor-page .botUIContainer > .box .realm,
      body.caracal-monitor-page .botUIContainer > .box .server,
      body.caracal-monitor-page .botUIContainer > .box .location,
      body.caracal-monitor-page .botUIContainer > .box .not_rip,
      body.caracal-monitor-page .botUIContainer > .box .class_name,
      body.caracal-monitor-page .botUIContainer > .box .uptime {
        display: block !important;
        grid-column: 1 / -1 !important;
        margin-left: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name {
        position: absolute !important;
        top: 14px !important;
        left: 134px !important;
        right: 14px !important;
        grid-column: auto !important;
        grid-row: auto !important;
        margin: 0 !important;
        padding-top: 24px !important;
        display: grid !important;
        grid-template-columns: repeat(5, 27px) !important;
        grid-auto-flow: row !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name .textDisplayValue {
        position: absolute !important;
        grid-column: auto !important;
        grid-row: auto !important;
        top: 0 !important;
        left: 0 !important;
        max-width: calc(100% - 64px) !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay[hidden]:not(.name):not(.realm):not(.not_rip):not(.level) {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .level {
        position: absolute !important;
        top: 12px !important;
        right: 14px !important;
        z-index: 5 !important;
        display: flex !important;
        align-items: center !important;
        width: auto !important;
        min-height: 24px !important;
        margin: 0 !important;
        border: 0 !important;
        color: #8da3b2 !important;
        font: 750 17px/22px system-ui, "Segoe UI", sans-serif !important;
        letter-spacing: .04em !important;
        text-transform: uppercase !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .level .textDisplayLabel {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .level .textDisplayValue {
        color: #e2edf1 !important;
        font-weight: 800 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .level .textDisplayValue::before {
        content: "LV " !important;
        color: #8da3b2 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gold,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.party_leader,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.target,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ping,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gph,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpph,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ttlu,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.goldm,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpm,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.luckm,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.cc {
        display: block !important;
        min-width: 0 !important;
        min-height: 43px !important;
        box-sizing: border-box !important;
        padding: 7px 3px 5px !important;
        border-top: 1px solid rgba(112, 145, 161, .2) !important;
        border-bottom: 0 !important;
        overflow: hidden !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gold .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.party_leader .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.target .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ping .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gph .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpph .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ttlu .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.goldm .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpm .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.luckm .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.cc .textDisplayLabel {
        display: block !important;
        margin-bottom: 3px !important;
        color: #8197a8 !important;
        font-size: 10px !important;
        font-weight: 700 !important;
        letter-spacing: .08em !important;
        line-height: 12px !important;
        text-transform: uppercase !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gold .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.party_leader .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.target .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ping .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gph .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpph .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ttlu .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.goldm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.luckm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.cc .textDisplayValue {
        display: block !important;
        max-width: 100% !important;
        color: #edf4f7 !important;
        font-size: 14px !important;
        font-weight: 700 !important;
        line-height: 17px !important;
        overflow: visible !important;
        overflow-wrap: anywhere !important;
        text-align: left !important;
        text-overflow: clip !important;
        white-space: normal !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.goldm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpm .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.luckm .textDisplayValue {
        font-size: 12px !important;
        white-space: nowrap !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.party_leader {
        grid-column: span 2 !important;
        min-width: 0 !important;
        overflow: visible !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.party_leader .textDisplayValue {
        overflow: visible !important;
        overflow-wrap: anywhere !important;
        text-overflow: clip !important;
        white-space: normal !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gold .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.goldm .textDisplayLabel {
        color: #ffd34e !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ping .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ping .textDisplayValue {
        color: #36d7e8 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.target .textDisplayLabel {
        color: #f06b78 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.gph .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.ttlu .textDisplayLabel {
        color: #ffcf4f !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpph .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.xpm .textDisplayLabel {
        color: #58a9ff !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.luckm .textDisplayLabel {
        color: #52dc7a !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.cc .textDisplayLabel {
        color: #d7dee5 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .name::before {
        content: "" !important;
        position: absolute !important;
        top: 34px !important;
        right: 0 !important;
        display: inline-block !important;
        width: 8px !important;
        height: 8px !important;
        flex: 0 0 8px !important;
        border-radius: 50% !important;
        background: #39d98a !important;
        box-shadow: 0 0 8px rgba(57, 217, 138, .65) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .server .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .location .textDisplayValue {
        color: #86c5d5 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .uptime .textDisplayValue {
        color: #9fb4c1 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplayValue {
        overflow: visible !important;
        overflow-wrap: anywhere !important;
        text-overflow: clip !important;
        white-space: normal !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.server,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.uptime,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.location,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.connection {
        min-height: 20px !important;
        border-bottom: 1px solid rgba(112, 145, 161, .16) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.modifiers {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.connection {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.hp_potions,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.mp_potions {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.nearby {
        display: none !important;
        grid-column: 1 / -1 !important;
        min-width: 0 !important;
        overflow: hidden !important;
        padding: 7px 3px 5px !important;
        border-top: 1px solid rgba(112, 145, 161, .2) !important;
        border-bottom: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.nearby .textDisplayLabel {
        display: block !important;
        margin-bottom: 3px !important;
        color: #36d7e8 !important;
        font-size: 10px !important;
        font-weight: 700 !important;
        letter-spacing: .08em !important;
        line-height: 12px !important;
        text-transform: uppercase !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.nearby .textDisplayValue {
        display: block !important;
        min-width: 0 !important;
        overflow: hidden !important;
        color: #edf4f7 !important;
        font-size: 14px !important;
        font-weight: 700 !important;
        line-height: 17px !important;
        text-align: left !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.realm {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.effects,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.inventory_items,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.inventory_slots,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.dps_estimate {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-details {
        grid-column: 1 / -1 !important;
        min-width: 0 !important;
        margin-top: 10px !important;
        padding-top: 8px !important;
        border-top: 1px solid rgba(112, 145, 161, .3) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-section {
        min-width: 0 !important;
        margin-top: 7px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-section:first-child {
        margin-top: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-label {
        margin-bottom: 4px !important;
        color: #69d7df !important;
        font-size: 10px !important;
        font-weight: 800 !important;
        letter-spacing: .1em !important;
        line-height: 13px !important;
        text-transform: uppercase !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-list {
        display: flex !important;
        flex-wrap: wrap !important;
        align-items: center !important;
        gap: 5px !important;
        min-width: 0 !important;
        overflow: visible !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip {
        display: inline-flex !important;
        position: relative !important;
        align-items: center !important;
        justify-content: center !important;
        min-width: 0 !important;
        width: 36px !important;
        height: 36px !important;
        min-height: 36px !important;
        padding: 2px !important;
        border: 1px solid rgba(101, 137, 156, .38) !important;
        border-radius: 6px !important;
        background: rgba(8, 15, 24, .62) !important;
        color: #dce8ec !important;
        font: inherit !important;
        line-height: 1 !important;
        cursor: pointer !important;
        appearance: none !important;
        -webkit-appearance: none !important;
        box-sizing: border-box !important;
        overflow: visible !important;
        transition: border-color .15s ease, background .15s ease, transform .15s ease !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip:hover,
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip:focus-visible,
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip.is-open {
        border-color: #69d7df !important;
        background: rgba(11, 44, 54, .9) !important;
        outline: none !important;
        transform: translateY(-1px) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-icon {
        display: grid !important;
        flex: 0 0 32px !important;
        width: 32px !important;
        height: 32px !important;
        place-items: center !important;
        overflow: hidden !important;
        border-radius: 4px !important;
        background: #05090e !important;
        color: #91a8b4 !important;
        font-size: 9px !important;
        font-weight: 800 !important;
        text-align: center !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-icon img {
        display: block !important;
        max-width: none !important;
        max-height: none !important;
        image-rendering: pixelated !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip-text {
        position: absolute !important;
        width: 1px !important;
        height: 1px !important;
        padding: 0 !important;
        margin: -1px !important;
        overflow: hidden !important;
        clip: rect(0, 0, 0, 0) !important;
        white-space: nowrap !important;
        border: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip-popup {
        position: absolute !important;
        z-index: 30 !important;
        left: 50% !important;
        bottom: calc(100% + 7px) !important;
        display: block !important;
        max-width: min(260px, calc(100vw - 40px)) !important;
        padding: 5px 7px !important;
        border: 1px solid rgba(105, 215, 223, .72) !important;
        border-radius: 5px !important;
        background: #07131b !important;
        box-shadow: 0 5px 16px rgba(0, 0, 0, .4) !important;
        color: #f3f8fa !important;
        font-size: 10px !important;
        font-weight: 700 !important;
        line-height: 13px !important;
        text-align: center !important;
        white-space: normal !important;
        overflow-wrap: anywhere !important;
        pointer-events: none !important;
        transform: translateX(-50%) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-chip-popup[hidden] {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-empty {
        color: #8da3b2 !important;
        font-size: 10px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-grid {
        display: grid !important;
        grid-template-columns: repeat(7, minmax(0, 1fr)) !important;
        gap: 4px !important;
        width: 100% !important;
        min-width: 0 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-slot {
        position: relative !important;
        display: grid !important;
        place-items: center !important;
        aspect-ratio: 1 !important;
        min-width: 0 !important;
        min-height: 34px !important;
        padding: 2px !important;
        border: 1px solid rgba(151, 164, 176, .78) !important;
        border-radius: 0 !important;
        background: rgba(0, 0, 0, .56) !important;
        color: #dce8ec !important;
        cursor: pointer !important;
        appearance: none !important;
        -webkit-appearance: none !important;
        box-sizing: border-box !important;
        overflow: visible !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-slot:disabled {
        cursor: default !important;
        opacity: .92 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-slot:not(:disabled):hover,
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-slot:not(:disabled):focus-visible,
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-slot.is-open {
        border-color: #69d7df !important;
        background: rgba(11, 44, 54, .9) !important;
        outline: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-icon {
        display: grid !important;
        place-items: center !important;
        width: 42px !important;
        height: 42px !important;
        min-width: 0 !important;
        min-height: 0 !important;
        overflow: hidden !important;
        color: #91a8b4 !important;
        font-size: 8px !important;
        font-weight: 800 !important;
        line-height: 1 !important;
        text-align: center !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-icon img {
        display: block !important;
        max-width: none !important;
        max-height: none !important;
        image-rendering: pixelated !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-quantity,
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-level {
        position: absolute !important;
        z-index: 2 !important;
        padding: 0 2px !important;
        border-radius: 2px !important;
        background: rgba(0, 0, 0, .78) !important;
        color: #f5f8fa !important;
        font-size: 10px !important;
        font-weight: 800 !important;
        line-height: 13px !important;
        text-shadow: 1px 1px #000 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-quantity {
        right: 1px !important;
        bottom: 1px !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-level {
        left: 1px !important;
        top: 1px !important;
        color: #ffe183 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-name {
        position: absolute !important;
        z-index: 30 !important;
        left: 50% !important;
        bottom: calc(100% + 7px) !important;
        display: block !important;
        max-width: min(260px, calc(100vw - 40px)) !important;
        padding: 5px 7px !important;
        border: 1px solid rgba(105, 215, 223, .72) !important;
        border-radius: 5px !important;
        background: #07131b !important;
        box-shadow: 0 5px 16px rgba(0, 0, 0, .4) !important;
        color: #f3f8fa !important;
        font-size: 10px !important;
        font-weight: 700 !important;
        line-height: 13px !important;
        text-align: center !important;
        white-space: normal !important;
        overflow-wrap: anywhere !important;
        pointer-events: none !important;
        transform: translateX(-50%) !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-inventory-name[hidden] {
        display: none !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-dps {
        color: #f0c766 !important;
        font-size: 12px !important;
        font-weight: 750 !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .caracal-tile-detail-target {
        color: #f3f8fa !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        overflow-wrap: anywhere !important;
      }
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.server .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.uptime .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.location .textDisplayLabel,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.server .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.uptime .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.location .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.connection .textDisplayValue,
      body.caracal-monitor-page .botUIContainer > .box .textDisplay.modifiers .textDisplayValue {
        white-space: normal !important;
        overflow-wrap: anywhere !important;
      }
      @media (max-width: 820px) {
        body.caracal-monitor-page .botUIContainer > .box {
          min-width: min(350px, calc(100vw - 34px)) !important;
        }
      }

      .caracal-mode-switcher {
        display: inline-flex; align-items: center; gap: 2px;
        padding: 2px; border: 1px solid #2c4355; border-radius: 7px;
        background: rgba(10, 16, 24, .85); flex-shrink: 0;
      }
      .caracal-mode-btn {
        border: 0; border-radius: 5px; padding: 4px 10px;
        background: transparent; color: #9db3bf;
        font: 700 11px/1.2 system-ui, "Segoe UI", sans-serif;
        cursor: pointer; white-space: nowrap;
        transition: background .15s, color .15s;
      }
      .caracal-mode-btn:hover { color: #f4f8fa; background: rgba(255,255,255,.07); }
      .caracal-mode-btn.is-active { background: #2c4d63; color: #ffffff; }

      body.caracal-detailed-layout #caracal-monitor-loading,
      body.caracal-live-layout #caracal-monitor-loading { display: none !important; }
      body.caracal-detailed-layout {
        background: #0d0f13 !important;
        color: #e4e7ec !important;
        margin: 0 !important;
        overflow-x: hidden;
      }
      body.caracal-detailed-layout #${OPERATIONS_DASHBOARD_ID} {
        width: 100vw !important;
        max-width: none !important;
        min-height: 100vh;
        margin: 0 !important;
        background: #0d0f13;
        color: #e4e7ec;
        display: flex;
        flex-direction: column;
      }
      body.caracal-detailed-layout .botUIContainer { display: none !important; }
      body.caracal-detailed-layout .caracal-det-topbar {
        display: flex; align-items: center; justify-content: space-between; gap: 16px;
        height: 46px; padding: 0 18px;
        background: #14171d; border-bottom: 1px solid #232833;
        position: sticky; top: 0; z-index: 40;
      }
      body.caracal-detailed-layout .caracal-det-brand {
        display: flex; align-items: center; gap: 10px;
        font-weight: 800; font-size: 14px; color: #f3f4f6; white-space: nowrap;
      }
      body.caracal-detailed-layout .caracal-det-status-dot {
        font-size: 11px; font-weight: 600; color: #34d399;
      }
      body.caracal-detailed-layout .caracal-det-topbar-right {
        display: flex; align-items: center; gap: 16px;
      }
      body.caracal-detailed-layout .caracal-det-gold {
        font: 700 13px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: #f3f4f6; white-space: nowrap;
      }
      body.caracal-detailed-layout .caracal-det-shell {
        display: flex; flex: 1; min-height: calc(100vh - 46px);
      }
      body.caracal-detailed-layout .caracal-det-sidebar {
        width: 170px; flex-shrink: 0;
        padding: 12px 10px;
        background: #12151b; border-right: 1px solid #232833;
        display: flex; flex-direction: column; gap: 4px;
      }
      body.caracal-detailed-layout .caracal-det-nav-btn {
        display: flex; align-items: center; gap: 9px;
        width: 100%; padding: 9px 11px;
        border: 1px solid transparent; border-radius: 7px;
        background: transparent; color: #9ca3af;
        font: 600 13px/1.2 system-ui, "Segoe UI", sans-serif;
        text-align: left; cursor: pointer;
        transition: background .12s, color .12s, border-color .12s;
      }
      body.caracal-detailed-layout .caracal-det-nav-btn:hover {
        background: #1c212b; color: #f3f4f6;
      }
      body.caracal-detailed-layout .caracal-det-nav-btn.is-active {
        background: #222938; border-color: #344056; color: #ffffff;
      }
      body.caracal-detailed-layout .caracal-det-main {
        flex: 1; min-width: 0; padding: 16px 18px 28px; overflow-y: auto;
      }
      body.caracal-detailed-layout .caracal-det-cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
        gap: 14px;
        align-items: start;
      }
      body.caracal-detailed-layout .caracal-det-card {
        background: #161920; border: 1px solid #252a35; border-radius: 10px;
        padding: 12px 13px; display: flex; flex-direction: column; gap: 10px;
      }
      body.caracal-detailed-layout .caracal-det-card-head {
        display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
      }
      body.caracal-detailed-layout .caracal-det-char-name {
        font-size: 16px; font-weight: 800; color: #f9fafb;
      }
      body.caracal-detailed-layout .caracal-det-char-lv {
        font-size: 11px; font-weight: 600; color: #9ca3af;
      }
      body.caracal-detailed-layout .caracal-det-char-loc {
        width: 100%; font-size: 11px; color: #9ca3af; margin-top: -6px;
      }
      body.caracal-detailed-layout .caracal-det-bars {
        display: flex; flex-direction: column; gap: 4px;
      }
      body.caracal-detailed-layout .caracal-det-bar-row {
        display: grid; grid-template-columns: 36px 1fr 34px; align-items: center; gap: 6px;
        font-size: 10px; font-weight: 700;
      }
      body.caracal-detailed-layout .caracal-det-bar-label { color: #9ca3af; text-transform: uppercase; }
      body.caracal-detailed-layout .caracal-det-bar-pct { color: #d1d5db; text-align: right; font-variant-numeric: tabular-nums; }
      body.caracal-detailed-layout .caracal-det-bar-track {
        position: relative; height: 15px; border-radius: 3px;
        background: #0d1016; overflow: hidden; border: 1px solid #232833;
      }
      body.caracal-detailed-layout .caracal-det-bar-fill {
        height: 100%; transition: width .25s ease;
      }
      body.caracal-detailed-layout .caracal-det-bar-fill.hp { background: #dc2626; }
      body.caracal-detailed-layout .caracal-det-bar-fill.mp { background: #2563eb; }
      body.caracal-detailed-layout .caracal-det-bar-fill.xp { background: #16a34a; }
      body.caracal-detailed-layout .caracal-det-bar-fill.inv { background: #9333ea; }
      body.caracal-detailed-layout .caracal-det-bar-fill.gear { background: #0d9488; }
      body.caracal-detailed-layout .caracal-det-bar-fill.shop { background: #eab308; }
      body.caracal-detailed-layout .caracal-det-bar-fill.hunt { background: #2563eb; }
      body.caracal-detailed-layout .caracal-det-bar-fill.buff { background: #16a34a; }
      body.caracal-detailed-layout .caracal-det-bar-fill.cond { background: #2563eb; }
      body.caracal-detailed-layout .caracal-det-bar-fill.cd { background: #b45309; }
      body.caracal-detailed-layout .caracal-det-bar-text {
        position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
        font-size: 9px; font-weight: 700; color: #f9fafb; text-shadow: 0 1px 2px rgba(0,0,0,.85);
        font-variant-numeric: tabular-nums; pointer-events: none;
      }
      body.caracal-detailed-layout .caracal-det-gold-line {
        font-size: 12px; font-weight: 700; color: #f3f4f6;
      }
      body.caracal-detailed-layout .caracal-det-mods {
        flex-wrap: wrap;
        display: flex; justify-content: space-between; gap: 6px;
        font-size: 10px; color: #cbd5e1;
      }
      body.caracal-detailed-layout .caracal-det-minimap {
        width: 100%; height: 170px; display: block;
        border: 1px solid #262c38; border-radius: 6px; background: #0b0d11;
      }
      body.caracal-detailed-layout .caracal-det-section {
        border-top: 1px solid #232833; padding-top: 8px;
        display: flex; flex-direction: column; gap: 5px;
      }
      body.caracal-detailed-layout .caracal-det-sec-title {
        font-size: 11px; font-weight: 700; color: #e5e7eb;
      }
      body.caracal-detailed-layout .caracal-det-empty {
        font-size: 11px; color: #6b7280;
      }
      body.caracal-detailed-layout .caracal-det-target-head {
        display: flex; justify-content: space-between; gap: 6px; align-items: baseline;
      }
      body.caracal-detailed-layout .caracal-det-target-name {
        font-size: 12px; font-weight: 700; color: #f9fafb;
      }
      body.caracal-detailed-layout .caracal-det-target-meta {
        font-size: 10px; color: #9ca3af;
      }
      body.caracal-detailed-layout .caracal-det-target-foot {
        display: flex; justify-content: space-between; font-size: 10px; color: #9ca3af;
      }
      body.caracal-detailed-layout .caracal-det-pill-bar {
        position: relative; height: 22px; border-radius: 4px;
        background: #0d1016; border: 1px solid #232833; overflow: hidden;
        display: flex; align-items: center;
      }
      body.caracal-detailed-layout .caracal-det-pill-bar-fill {
        position: absolute; inset: 0 auto 0 0; opacity: .75;
      }
      body.caracal-detailed-layout .caracal-det-pill-bar-content {
        position: relative; z-index: 1; width: 100%;
        display: flex; justify-content: space-between; align-items: center;
        padding: 0 8px; font-size: 10px; font-weight: 700; color: #f9fafb;
        text-shadow: 0 1px 2px rgba(0,0,0,.85);
      }
      body.caracal-detailed-layout .caracal-det-stats-grid {
        display: grid; grid-template-columns: 1fr 1fr; gap: 3px 14px;
        font-size: 10px;
      }
      body.caracal-detailed-layout .caracal-det-stat-row {
        display: flex; justify-content: space-between; gap: 6px;
        border-bottom: 1px solid rgba(255,255,255,.03); padding: 1px 0;
      }
      body.caracal-detailed-layout .caracal-det-stat-k { color: #9ca3af; }
      body.caracal-detailed-layout .caracal-det-stat-v { color: #f3f4f6; font-weight: 700; font-variant-numeric: tabular-nums; }

      body.caracal-detailed-layout .caracal-det-bank-header {
        display: flex; align-items: baseline; justify-content: space-between; gap: 16px;
        margin-bottom: 14px; flex-wrap: wrap;
      }
      body.caracal-detailed-layout .caracal-det-bank-title {
        display: flex; align-items: baseline; gap: 12px;
        font-size: 18px; font-weight: 800; color: #f9fafb;
      }
      body.caracal-detailed-layout .caracal-det-bank-sub {
        font-size: 12px; font-weight: 600; color: #9ca3af;
      }
      body.caracal-detailed-layout .caracal-det-bank-packs {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 14px;
      }
      body.caracal-detailed-layout .caracal-det-bank-pack {
        background: #161920; border: 1px solid #252a35; border-radius: 10px; padding: 12px;
      }
      body.caracal-detailed-layout .caracal-det-bank-pack-head {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 8px; font-size: 12px; font-weight: 700; color: #e5e7eb;
      }
      body.caracal-detailed-layout .caracal-det-bank-pack-grid {
        display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px;
      }
      body.caracal-detailed-layout .caracal-det-bank-pack-grid .caracal-ops-bank-slot {
        width: 100%; aspect-ratio: 1; min-width: 0; min-height: 0;
        background: #0d1016; border: 1px solid #232833; border-radius: 4px;
        position: relative; display: flex; align-items: center; justify-content: center;
        padding: 0; cursor: default;
      }

      body.caracal-detailed-layout .caracal-det-bonuses {
        background: #161920; border: 1px solid #252a35; border-radius: 10px;
        padding: 10px 14px; margin-bottom: 14px;
      }
      body.caracal-detailed-layout .caracal-det-bonus-pills {
        display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;
      }
      body.caracal-detailed-layout .caracal-det-bonus-pill {
        padding: 3px 9px; border-radius: 999px;
        background: #1a2838; border: 1px solid #2e4866;
        color: #93c5fd; font-size: 11px; font-weight: 700;
      }
      body.caracal-detailed-layout .caracal-det-ach-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr));
        gap: 8px; margin-bottom: 16px;
      }
      body.caracal-detailed-layout .caracal-det-ach-card {
        background: #161920; border: 1px solid #252a35; border-radius: 8px;
        padding: 8px 9px; display: flex; flex-direction: column; gap: 4px;
      }
      body.caracal-detailed-layout .caracal-det-ach-head {
        display: flex; align-items: center; gap: 7px; min-width: 0;
      }
      body.caracal-detailed-layout .caracal-det-ach-head > div:last-child {
        min-width: 0; overflow: hidden; flex: 1;
      }
      body.caracal-detailed-layout .caracal-det-ach-icon {
        width: 26px; height: 26px; display: flex; align-items: center; justify-content: center;
        flex-shrink: 0; border-radius: 4px; background: #0d1016;
      }
      body.caracal-detailed-layout .caracal-det-ach-name {
        font-size: 11px; font-weight: 700; color: #f3f4f6; line-height: 1.15;
      }
      body.caracal-detailed-layout .caracal-det-ach-meta {
        font-size: 9px; color: #9ca3af;
      }
      body.caracal-detailed-layout .caracal-det-ach-bottom {
        display: grid; grid-template-columns: 1fr 1fr; gap: 14px;
      }
      body.caracal-detailed-layout .caracal-det-progress-panel {
        background: #161920; border: 1px solid #252a35; border-radius: 10px; padding: 12px;
        display: flex; flex-direction: column; gap: 8px;
      }
      body.caracal-detailed-layout .caracal-det-progress-row {
        display: grid; grid-template-columns: 110px 1fr 78px; align-items: center; gap: 8px;
        font-size: 11px;
      }
      body.caracal-detailed-layout .caracal-det-progress-track {
        height: 14px; border-radius: 3px; background: #0d1016; border: 1px solid #232833;
        overflow: hidden; position: relative;
      }
      body.caracal-detailed-layout .caracal-det-progress-fill {
        height: 100%; background: #2d8a8a;
      }

      body.caracal-detailed-layout .caracal-det-hub-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px;
      }
      body.caracal-detailed-layout .caracal-det-hub-card {
        background: #161920; border: 1px solid #252a35; border-radius: 9px;
        padding: 14px; text-align: left; cursor: pointer;
        color: #f3f4f6; display: flex; flex-direction: column; gap: 5px;
        transition: border-color .15s, background .15s;
      }
      body.caracal-detailed-layout .caracal-det-hub-card:hover {
        border-color: #3b82f6; background: #1d222d;
      }

      :root, html[data-caracal-live-theme="default"] {
        --clive-accent: #dfff4f;
        --clive-accent-ink: #0f1108;
        --clive-accent-soft: rgba(223, 255, 79, .18);
        --clive-bg: #0e1014;
        --clive-panel: rgba(15, 17, 21, .92);
        --clive-float: rgba(21, 24, 29, .84);
        --clive-border: rgba(223, 255, 79, .35);
        --clive-border-dim: rgba(255, 255, 255, .14);
        --clive-text: #f3f4f6;
        --clive-muted: #9ca3af;
        --clive-gold: #dfff4f;
      }
      html[data-caracal-live-theme="moo"] {
        --clive-accent: #e6ff3c;
        --clive-accent-ink: #0a0b07;
        --clive-accent-soft: rgba(230, 255, 60, .32);
        --clive-bg: #16181c;
        --clive-panel: rgba(28, 30, 34, .96);
        --clive-float: rgba(21, 24, 29, .84);
        --clive-border: #e6ff3c;
        --clive-border-dim: rgba(230, 255, 60, .28);
        --clive-text: #ffffff;
        --clive-muted: #c2c6cf;
        --clive-gold: #e6ff3c;
      }
      @font-face {
        font-family: "Inpin Hongmengti";
        src: url("/fonts/inpin-hongmengti.ttf") format("truetype");
        font-display: swap;
      }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout #${OPERATIONS_DASHBOARD_ID},
      html[data-caracal-live-theme="moo"] body.caracal-live-layout #${OPERATIONS_DASHBOARD_ID} * {
        font-family: "Inpin Hongmengti", Helvetica, Arial, sans-serif !important;
      }
      body.caracal-live-layout .clive-pcard-avatar .caracal-party-portrait,
      body.caracal-live-layout .clive-hero-avatar .caracal-party-portrait,
      body.caracal-live-layout .clive-nearby-avatar .caracal-party-portrait {
        background: transparent !important;
        border: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        width: 100% !important;
        height: 100% !important;
        flex: 0 0 100% !important;
      }
      body.caracal-live-layout .clive-right {
        border-left: 2px solid var(--clive-accent);
        border-bottom: 0;
        top: 0;
        bottom: 0;
        height: 100vh;
        width: clamp(320px, 19vw, 390px);
        box-shadow: -4px 0 18px rgba(0, 0, 0, .55);
      }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout .clive-right {
        background: rgba(26, 28, 32, .96);
      }
      body.caracal-live-layout .clive-right.is-collapsed {
        transform: translateX(100%);
      }
      body.caracal-live-layout .clive-panel-logs {
        flex: 1 1 160px;
        min-height: 140px;
        height: auto;
      }
      body.caracal-live-layout .clive-panel-main {
        flex: 0 1 auto;
        max-height: calc(100vh - 360px);
      }
      body.caracal-live-layout .clive-party-card .clive-pcard-top {
        transform: rotate(-2deg);
        transform-origin: left center;
      }
      body.caracal-live-layout .clive-party-card:hover .clive-pcard-top {
        transform: rotate(-2deg) translateX(3px);
      }
      body.caracal-live-layout .clive-slot-qty {
        font-size: 9px; right: 1px; bottom: 1px; padding: 0 1px;
        background: rgba(0,0,0,.62); color: #fff;
      }
      body.caracal-live-layout .clive-hero-name {
        display: none;
      }
      body.caracal-live-layout .clive-inv-label {
        display: none;
      }
      body.caracal-live-layout .clive-pcard-avatar {
        width: 46px; height: 46px;
      }
      body.caracal-live-layout .clive-panel-title,
      body.caracal-live-layout .clive-section-label,
      body.caracal-live-layout .clive-tab {
        text-transform: uppercase;
        font-weight: 900;
        letter-spacing: .05em;
      }
      body.caracal-live-layout .clive-tab.is-active {
        clip-path: polygon(0 0, 100% 0, 96% 100%, 0 100%);
      }

      body.caracal-live-layout .clive-list-toggle {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 3px 9px; margin-bottom: 5px;
        background: rgba(14, 16, 20, .82);
        border: 1px solid rgba(255, 255, 255, .14);
        border-radius: 2px; cursor: pointer;
        font: 900 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        letter-spacing: .07em; text-transform: uppercase;
        color: var(--clive-accent);
        text-shadow: 0 1px 2px #000;
      }
      body.caracal-live-layout .clive-list-toggle:hover {
        background: rgba(24, 28, 34, .92);
        border-color: var(--clive-accent);
      }
      body.caracal-live-layout .clive-list-scroll {
        box-sizing: border-box; max-height: 32vh; overflow-y: auto; overflow-x: hidden;
        overscroll-behavior-y: contain; scrollbar-width: thin;
        scrollbar-color: var(--clive-accent) rgba(0,0,0,.35);
        padding: 0 8px 4px 2px;
      }
      body.caracal-live-layout .clive-nearby-group-label {
        font: 900 10px/1.2 system-ui, -apple-system, sans-serif;
        letter-spacing: .04em; color: #f3f4f6;
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
        margin: 5px 0 3px;
      }
      body.caracal-live-layout .clive-nearby-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, 185px);
        gap: 7px 16px;
        margin-bottom: 4px;
      }
      body.caracal-live-layout .clive-nearby-card {
        display: grid;
        grid-template-columns: 30px 1fr;
        align-items: center;
        column-gap: 5px;
        width: 185px;
        transform: rotate(-1.5deg);
        transform-origin: left center;
      }
      body.caracal-live-layout .clive-nearby-avatar {
        width: 32px; height: 32px;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; background: transparent;
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .9));
      }
      body.caracal-live-layout .clive-nearby-avatar .caracal-party-portrait {
        align-items: flex-start !important;
        padding-top: 1px;
        box-sizing: border-box;
      }
      body.caracal-live-layout .clive-nearby-body {
        display: flex; flex-direction: column; gap: 2px; min-width: 0;
      }
      body.caracal-live-layout .clive-nearby-head {
        display: flex; align-items: center; gap: 4px;
        min-width: 0; white-space: nowrap; overflow: hidden;
      }
      body.caracal-live-layout .clive-nearby-lv-pill {
        display: inline-block; flex-shrink: 0;
        padding: 0 4px; line-height: 14px;
        background: #6b7280; color: #111318;
        font: 900 9px/14px system-ui, -apple-system, sans-serif;
        transform: skewX(-12deg);
        text-shadow: none;
        box-shadow: 0 1px 2px rgba(0, 0, 0, .7);
      }
      body.caracal-live-layout .clive-nearby-lv-pill.role-warrior { background: #ff9b54; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-ranger { background: #c59b6d; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-priest { background: #ff6ec7; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-rogue { background: #4ade80; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-mage { background: #67b7ff; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-paladin { background: #94a3b8; }
      body.caracal-live-layout .clive-nearby-lv-pill.role-merchant { background: #d6dae2; }
      body.caracal-live-layout .clive-nearby-name {
        font: 900 11px/1.15 system-ui, -apple-system, sans-serif;
        color: #f3f4f6; overflow: hidden; text-overflow: ellipsis;
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
      }
      body.caracal-live-layout .clive-nearby-name.role-warrior { color: #ff9b54; }
      body.caracal-live-layout .clive-nearby-name.role-ranger { color: #c59b6d; }
      body.caracal-live-layout .clive-nearby-name.role-priest { color: #ff6ec7; }
      body.caracal-live-layout .clive-nearby-name.role-rogue { color: #4ade80; }
      body.caracal-live-layout .clive-nearby-name.role-mage { color: #67b7ff; }
      body.caracal-live-layout .clive-nearby-name.role-paladin { color: #94a3b8; }
      body.caracal-live-layout .clive-nearby-name.role-merchant { color: #d6dae2; }
      body.caracal-live-layout .clive-nearby-hpbar {
        height: 7px; background: rgba(12, 14, 16, .88);
        border: 1.5px solid #090a0c;
        transform: skewX(-22deg); overflow: hidden;
      }
      body.caracal-live-layout .clive-nearby-hpfill {
        height: 100%;
        background: linear-gradient(90deg, #dc6b19 0%, #eca220 55%, #f5cb2e 100%);
      }
      body.caracal-live-layout .clive-nearby-mpbar {
        height: 5px; width: 72%; background: rgba(12, 14, 16, .88);
        border: 1px solid #090a0c;
        transform: skewX(-22deg); overflow: hidden;
      }
      body.caracal-live-layout .clive-nearby-mpfill {
        height: 100%;
        background: linear-gradient(90deg, #2794ee 0%, #52beff 100%);
      }
      html:is([data-caracal-live-theme="default"], [data-caracal-live-theme="cows"], [data-caracal-live-theme="moo"], [data-caracal-live-theme="tavern"], [data-caracal-live-theme="cyber"], [data-caracal-live-theme="glass"], [data-caracal-live-theme="crt"]) body.caracal-live-layout {
        & .clive-party-list:not(.is-gear-mode) { max-width: min(386px, 100%); }
        & .clive-pcard-info { max-width: 320px; }
        & .clive-pcard-head, & .clive-pcard-bottom-row, & .clive-skew-bar.hp {
          width: 80%;
        }
        & .clive-party-card.is-selected :is(.clive-pcard-head, .clive-pcard-bottom-row, .clive-skew-bar.hp) {
          width: 100%;
        }
        & .clive-pcard-head { transform: rotate(-1.6deg); transform-origin: right bottom; margin-bottom: 0; }
        & .clive-pcard-bottom-row { margin-top: -2px; align-items: flex-start; }
        & .clive-skew-bar, & .clive-nearby-hpbar, & .clive-nearby-mpbar {
          position: relative; box-sizing: border-box; margin: 0; transform: none;
          border: 0; background: #0b0d10; box-shadow: none; clip-path: var(--taper);
          --rim: 2px;
        }
        & .clive-party-card .clive-skew-bar.hp {
          height: 20px;
          --taper: polygon(0 8px,100% 0,calc(100% - 6px) 100%,0 100%);
        }
        & .clive-party-card .clive-pcard-bottom-row .clive-skew-bar.mp {
          height: 16px; flex: 0 0 65%;
          --taper: polygon(0 0,100% 0,calc(100% - 5px) 100%,0 calc(100% - 6px));
        }
        & .clive-party-card.is-selected .clive-skew-bar { background: var(--clive-accent); --rim: 3px; }
        & .clive-skew-bar.hp::after { content: none; }
        & .clive-tapered-track {
          position: absolute; inset: var(--rim); background: #292821;
          clip-path: var(--taper);
        }
        & .clive-tapered-track > div {
          clip-path: polygon(0 0,100% 0,max(0px, 100% - 5px) 100%,0 100%);
        }
        & .hp .clive-tapered-track::after {
          content: ""; position: absolute; inset: 0; transform: skewX(-25deg);
          background: repeating-linear-gradient(90deg,transparent 0 calc(10% - 1.5px),#17150ccc calc(10% - 1.5px) 10%);
        }
        & .clive-skew-text { transform: none; font-size: 13px; padding-right: 10px; }
        & .clive-nearby-body { gap: 0; }
        & .clive-nearby-hpbar {
          height: 12px; --taper: polygon(0 5px,100% 0,calc(100% - 4px) 100%,0 100%);
        }
        & .clive-nearby-mpbar {
          height: 10px; margin-top: -2px;
          --taper: polygon(0 0,100% 0,calc(100% - 3px) 100%,0 calc(100% - 3px));
        }
      }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout {
        & .clive-pcard-name { font-size: 15px; }
        & .clive-pcard-ping, & .clive-pcard-bottom-row .clive-pcard-meta { font-size: 12px; }
        & .clive-fighting-grid {
          width: 100%; max-width: 494px; gap: 2px 10px;
          grid-template-columns: repeat(auto-fit, minmax(min(242px, 100%), 1fr));
        }
        & .clive-target-row {
          grid-template-columns: 54px minmax(0,1fr); width: min(242px, 100%);
          box-sizing: border-box; font-size: 12px;
        }
        & .clive-target-icon { width: 54px; height: 54px; filter: drop-shadow(0 1px 1px #000); }
        & .clive-target-row > div { transform: rotate(-2deg); }
        & .clive-row-hpbar { height: 10px; }
      }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout :is(.clive-skew-fill.hp, .clive-nearby-hpfill) { background: linear-gradient(90deg, #ff6a14, #ffd630); }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout :is(.clive-skew-fill.mp, .clive-nearby-mpfill) { background: #3fa9ff; }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout .clive-row-hpfill { background: #ff4f6d; }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout :is(.clive-pcard-name, .clive-nearby-name, .clive-skew-text, .clive-pcard-meta, .clive-pcard-ping) { text-shadow: -1px -1px #111, 1px -1px #111, -1px 1px #111, 1px 1px #111; }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout .clive-pcard-meta { color: var(--clive-accent); }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout .clive-pcard-meta .xp { color: #ccc; }
      html[data-caracal-live-theme="night"] {
        --clive-accent: #59c2ff;
        --clive-accent-ink: #06131f;
        --clive-accent-soft: rgba(89, 194, 255, .18);
        --clive-bg: #09101c;
        --clive-panel: rgba(11, 18, 30, .92);
        --clive-float: rgba(11, 18, 30, .84);
        --clive-border: rgba(89, 194, 255, .42);
        --clive-border-dim: rgba(148, 197, 255, .18);
        --clive-text: #eaf4ff;
        --clive-muted: #93abc2;
        --clive-gold: #7dd3fc;
      }
      body.caracal-live-layout {
        margin: 0 !important;
        overflow: hidden !important;
        background: var(--clive-bg) !important;
      }
      body.caracal-live-layout .botUIContainer { display: none !important; }
      body.caracal-live-layout #${BUTTON_ID} { display: none !important; }
      body.caracal-live-layout #caracal-sign-in-link { display: none !important; }
      body.caracal-live-layout #${OPERATIONS_DASHBOARD_ID} {
        position: fixed !important; inset: 0 !important;
        width: 100vw !important; height: 100vh !important;
        max-width: none !important; margin: 0 !important;
        overflow: hidden; background: var(--clive-bg);
        color: var(--clive-text);
        font-family: ui-sans-serif, system-ui, "Segoe UI", sans-serif;
        z-index: 20;
      }
      body.caracal-live-layout .clive-canvas,
      body.caracal-live-layout .clive-hub-stack,
      body.caracal-live-layout .clive-hub-frame {
        position: absolute; inset: 0; width: 100%; height: 100%; display: block; border: 0; background: var(--clive-bg);
      }
      body.caracal-live-layout .clive-hub-frame {
        visibility: hidden; pointer-events: none; z-index: 0;
        will-change: visibility;
      }
      body.caracal-live-layout .clive-hub-frame.is-active {
        visibility: visible; pointer-events: auto; z-index: 1;
      }
      body.caracal-live-layout .clive-left-stack {
        position: absolute; top: 10px; left: 10px; bottom: 52px;
        width: min(620px, calc(100vw - 360px));
        display: flex; flex-direction: column; gap: 10px;
        overflow-y: auto; overflow-x: hidden; pointer-events: none; z-index: 5;
        padding-right: 4px;
        contain: layout style;
      }
      body.caracal-live-layout .clive-left-stack.has-signin {
        top: 42px;
      }
      body.caracal-live-layout .clive-left-stack.is-gear-mode {
        width: min(510px, calc(100vw - 344px));
      }
      body.caracal-live-layout .clive-party-list.is-gear-mode {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      body.caracal-live-layout .clive-party-list.is-gear-mode .clive-party-card {
        display: grid;
        grid-template-columns: 1fr 94px;
        align-items: center;
        column-gap: 12px;
        padding: 2px 4px;
        background: transparent;
        border: 0;
        border-radius: 0;
        box-shadow: none;
        transform: none;
      }
      body.caracal-live-layout .clive-party-list.is-gear-mode .clive-pcard-gear {
        display: grid;
        grid-template-columns: repeat(4, 22px);
        gap: 2px;
        padding: 0;
        margin: 0;
        border: 0;
      }
      body.caracal-live-layout .clive-party-list.is-gear-mode .clive-pcard-gear .clive-slot {
        width: 22px; height: 22px;
        box-sizing: border-box;
      }
      body.caracal-live-layout .clive-bank-actions{display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px}
      body.caracal-live-layout .clive-bank-actions button{padding:6px 11px;border:1px solid var(--clive-accent,#d4f84a);border-radius:6px;background:none;color:var(--clive-accent,#d4f84a);font:inherit;font-weight:700;cursor:pointer}
      body.caracal-live-layout .clive-bank-actions button:hover:not(:disabled){background:var(--clive-accent,#d4f84a);color:var(--clive-accent-ink,#12150a)}
      body.caracal-live-layout .clive-party-list.is-gear-mode .clive-pcard-gear .clive-slot .caracal-ops-bank-slot-icon {
        width: 36px;
        height: 36px;
        flex: 0 0 36px;
        transform: scale(0.55);
        transform-origin: center center;
        pointer-events: none;
      }
      body.caracal-live-layout .clive-party-list.is-gear-mode .clive-pcard-gear .clive-slot-lvl {
        font-size: 7px;
      }
      body.caracal-live-layout .clive-left-stack > * { pointer-events: auto; }
      body.caracal-live-layout .clive-section-label {
        font: 800 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        letter-spacing: .08em; text-transform: uppercase;
        color: var(--clive-text); text-shadow: 0 1px 3px rgba(0,0,0,.9);
        margin-bottom: 4px;
      }
      body.caracal-live-layout .clive-party-head { display: flex; align-items: center; gap: 8px; }
      body.caracal-live-layout .clive-gear-toggle {
        padding: 3px 8px; border: 1px solid var(--clive-border-dim); border-radius: 99px; background: rgba(10, 12, 16, .72); color: var(--clive-text);
        font: 700 10.5px/1.2 ui-sans-serif, system-ui, sans-serif; letter-spacing: .03em; text-transform: none; cursor: pointer;
      }
      body.caracal-live-layout .clive-gear-toggle:hover { border-color: var(--clive-accent); }
      body.caracal-live-layout .clive-gear-toggle.is-active { border-color: var(--clive-accent); background: var(--clive-accent); color: var(--clive-accent-ink); }
      body.caracal-live-layout .clive-party-list {
        display: flex; flex-direction: column; gap: 6px;
      }
      body.caracal-live-layout .clive-joining {
        display: flex; gap: 8px; align-items: baseline; width: 100%; padding: 3px 6px; color: #d3d6de; font: 700 13px system-ui, sans-serif;
        text-shadow: 0 0 2px #000, 0 1px 3px #000, 0 0 6px #000; animation: clive-joining 1.6s ease-in-out infinite alternate;
      }
      body.caracal-live-layout .clive-joining-name { color: #fff; font-size: 15px; }
      @keyframes clive-joining { to { opacity: .75; } }
      body.caracal-live-layout .clive-party-list:not(.is-gear-mode) {
        max-width: 318px;
      }
      body.caracal-live-layout .clive-fighting-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(192px, 100%), 1fr));
        gap: 8px 12px;
      }
      body.caracal-live-layout .clive-fighting-grid .clive-target-row {
        box-sizing: border-box; width: 100%; min-width: 0;
      }
      body.caracal-live-layout .clive-party-card {
        display: flex; flex-direction: column; gap: 4px;
        padding: 2px 4px; text-align: left; cursor: pointer;
        background: transparent; border: 0; border-radius: 0;
        color: var(--clive-text);
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 2px 4px #000;
        transition: transform .12s, filter .12s;
      }
      body.caracal-live-layout .clive-party-card:hover { transform: translateX(2px); }
      body.caracal-live-layout .clive-party-card.is-selected .clive-pcard-avatar {
        filter: drop-shadow(0 0 6px var(--clive-accent)) drop-shadow(0 0 12px var(--clive-accent));
      }
      body.caracal-live-layout .clive-party-card.is-selected .clive-pcard-name {
        color: var(--clive-accent);
      }
      body.caracal-live-layout .clive-party-card.is-dead { opacity: .62; }
      body.caracal-live-layout .clive-pcard-top {
        display: flex; align-items: center; gap: 7px;
      }
      body.caracal-live-layout .clive-pcard-avatar {
        width: 46px; height: 46px; border-radius: 0; flex-shrink: 0;
        background: transparent; border: 0;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; font-weight: 800; font-size: 11px; color: var(--clive-accent);
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.85));
      }
      body.caracal-live-layout .clive-pcard-avatar .caracal-party-portrait {
        width: 100%; height: 100%; display: flex; align-items: flex-start !important; justify-content: center;
        overflow: hidden; position: relative; image-rendering: pixelated;
        padding-top: 2px;
        box-sizing: border-box;
      }
      body.caracal-live-layout .clive-hero-avatar {
        width: 112px; height: 118px; border-radius: 0;
        background: transparent; border: 0;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden;
        filter: drop-shadow(0 2px 6px rgba(0,0,0,.85));
      }
      body.caracal-live-layout .clive-hero-avatar .caracal-party-portrait {
        width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
        overflow: hidden; position: relative; image-rendering: pixelated;
      }
      body.caracal-live-layout .clive-target-icon {
        width: 36px; height: 36px; flex-shrink: 0; overflow: hidden;
        display: inline-flex; align-items: center; justify-content: center;
        background: transparent; border: 0;
        filter: drop-shadow(0 1px 2px #000) drop-shadow(0 0 1px rgba(255,255,255,.55));
        image-rendering: pixelated;
      }
      body.caracal-live-layout .clive-pcard-info { flex: 1; min-width: 0; }
      body.caracal-live-layout .clive-pcard-head {
        display: flex; justify-content: space-between; align-items: baseline; gap: 6px;
        margin-bottom: 2px;
        width: calc(100% - 46px);
        transition: width .18s ease;
      }
      body.caracal-live-layout .clive-party-card.is-selected .clive-pcard-head {
        width: 100%;
      }
      body.caracal-live-layout .clive-pcard-name {
        font-size: 13px; font-weight: 900; color: #f9fafb; letter-spacing: .01em;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      body.caracal-live-layout .clive-pcard-pin { flex: none; margin: 0 auto 0 4px; font-size: 12px; line-height: 1; }
      body.caracal-live-layout .clive-pcard-ping {
        font: 800 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: #f3f4f6;
      }
      body.caracal-live-layout .clive-skew-bar {
        position: relative; height: 9px; margin-bottom: 2px;
        background: rgba(15, 17, 20, .86);
        border: 1.5px solid #0b0c0e;
        box-shadow: 0 1px 3px rgba(0, 0, 0, .7);
        transform: skewX(-20deg); overflow: hidden;
        transition: width .18s ease, height .18s ease, border-color .14s ease, box-shadow .14s ease;
      }
      body.caracal-live-layout .clive-skew-bar.hp,
      body.caracal-live-layout .clive-skew-bar.mp {
        width: calc(100% - 46px);
      }
      body.caracal-live-layout .clive-skew-bar.mp { height: 6px; }
      body.caracal-live-layout .clive-party-card.is-selected .clive-skew-bar.hp,
      body.caracal-live-layout .clive-party-card.is-selected .clive-skew-bar.mp {
        width: 100%;
        border-color: var(--clive-accent);
        box-shadow: 0 0 8px var(--clive-accent-soft);
      }
      body.caracal-live-layout .clive-skew-bar.hp::after {
        content: ""; position: absolute; inset: 0; pointer-events: none;
        background: repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 1.5px), rgba(0, 0, 0, .72) calc(10% - 1.5px), rgba(0, 0, 0, .72) 10%);
      }
      body.caracal-live-layout .clive-party-card.is-selected .clive-skew-bar.hp { height: 12px; }
      body.caracal-live-layout .clive-party-card.is-selected .clive-skew-bar.mp { height: 9px; }
      body.caracal-live-layout .clive-skew-fill { height: 100%; transition: width .25s ease; }
      body.caracal-live-layout .clive-skew-fill.hp { background: linear-gradient(90deg, #dc2626 0%, #f59e0b 65%, #facc15 100%); }
      body.caracal-live-layout .clive-skew-fill.mp { background: linear-gradient(90deg, #1d4ed8 0%, #38bdf8 100%); }
      body.caracal-live-layout .clive-skew-text {
        position: absolute; inset: 0; display: flex; align-items: center; justify-content: flex-end;
        padding-right: 8px; transform: skewX(20deg); z-index: 2;
        font: 900 9px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: #fff; text-shadow: -1px 0 0 #000, 1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000;
        white-space: nowrap;
      }
      body.caracal-live-layout .clive-pcard-meta {
        display: flex; justify-content: space-between; font-size: 10px; font-weight: 800;
        color: #facc15; margin-top: 1px;
      }
      body.caracal-live-layout .clive-pcard-meta .xp { color: #f3f4f6; }
      body.caracal-live-layout .clive-pcard-gear-legacy { display: none; }
      body.caracal-live-layout .clive-group-row {
        display: flex; align-items: center; gap: 6px; padding: 2px 4px;
        background: transparent; border: 0; border-radius: 0;
        font-size: 10px; font-weight: 800; margin-bottom: 3px;
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
      }
      body.caracal-live-layout .clive-pcard-bottom-row {
        display: flex; align-items: center; gap: 6px;
        width: calc(100% - 46px);
        transition: width .18s ease;
      }
      body.caracal-live-layout .clive-party-card.is-selected .clive-pcard-bottom-row {
        width: 100%;
      }
      body.caracal-live-layout .clive-pcard-bottom-row .clive-skew-bar.mp {
        flex: 1 1 auto; width: auto; margin-bottom: 0; height: 6px;
      }
      body.caracal-live-layout .clive-party-card.is-selected .clive-pcard-bottom-row .clive-skew-bar.mp {
        height: 9px;
      }
      body.caracal-live-layout .clive-pcard-bottom-row .clive-pcard-meta {
        margin: 0; flex-shrink: 0; gap: 4px; font-size: 10px; white-space: nowrap;
      }
      body.caracal-live-layout .clive-pcard-server {
        color: var(--clive-accent); font-weight: 900; margin-right: 4px; font-size: 10px;
      }
      body.caracal-live-layout .clive-target-lv-pill {
        display: inline-block; padding: 0 5px; line-height: 15px;
        background: #f3f4f6; color: #111318;
        font-weight: 900; font-size: 10px;
        transform: skewX(-12deg);
        text-shadow: none; box-shadow: 0 1px 2px rgba(0,0,0,.65);
      }
      body.caracal-live-layout .clive-target-arrow {
        color: #f87171; font-weight: 900;
      }
      body.caracal-live-layout .clive-target-row {
        display: grid; grid-template-columns: 36px 1fr; align-items: center;
        column-gap: 6px; width: 200px;
        padding: 2px 4px; background: transparent;
        border: 0; border-radius: 0;
        font-size: 10px; font-weight: 800; margin-bottom: 4px;
        text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;
      }
      body.caracal-live-layout .clive-target-top {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
      }
      body.caracal-live-layout .clive-row-hpbar {
        height: 7px; width: 100%; border-radius: 0;
        background: rgba(15, 17, 20, .86); border: 1.5px solid #0b0c0e;
        overflow: hidden; transform: skewX(-20deg);
      }
      body.caracal-live-layout .clive-row-hpfill {
        height: 100%; background: linear-gradient(90deg, #b91c1c, #ef4444);
      }
      body.caracal-live-layout .clive-row-hpfill.player {
        background: linear-gradient(90deg, #16a34a, #4ade80);
      }

      body.caracal-live-layout .clive-right {
        position: absolute; top: 0; right: 0; bottom: 0;
        width: clamp(320px, 19vw, 390px); height: 100vh;
        display: flex; flex-direction: column; gap: 0;
        justify-content: flex-start;
        z-index: 8; transition: transform .2s ease;
        background: rgba(18, 20, 24, .95);
        border-left: 2px solid var(--clive-accent);
        box-shadow: -4px 0 18px rgba(0, 0, 0, .55);
        contain: layout style;
        will-change: transform;
      }
      body.caracal-live-layout .clive-right.is-collapsed {
        transform: translateX(100%);
      }
      body.caracal-live-layout .clive-collapse-btn {
        position: absolute; left: -24px; top: 50%; transform: translateY(-50%);
        width: 24px; height: 48px; border: 1px solid var(--clive-border);
        border-right: 0; border-radius: 5px 0 0 5px;
        background: var(--clive-panel); color: var(--clive-accent);
        font-weight: 800; cursor: pointer; z-index: 9;
      }
      body.caracal-live-layout .clive-panel {
        background: transparent; border: 0; border-bottom: 2px solid var(--clive-accent);
        border-radius: 0; display: flex; flex-direction: column; overflow: hidden;
      }
      body.caracal-live-layout .clive-panel-logs { flex: 1 1 160px; min-height: 140px; height: auto; }
      body.caracal-live-layout .clive-panel-main { flex: 0 1 auto; min-height: 0; max-height: calc(100vh - 360px); display: flex; flex-direction: column; overflow: hidden; }
      body.caracal-live-layout .clive-tab-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 8px;
        display: flex; flex-direction: column; gap: 8px;
      }
      body.caracal-live-layout .clive-panel-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 5px 8px; border-bottom: 1px solid var(--clive-border-dim);
        background: rgba(0,0,0,.35);
      }
      body.caracal-live-layout .clive-panel-title {
        font: 800 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: var(--clive-accent); letter-spacing: .04em;
      }
      body.caracal-live-layout .clive-tabs {
        display: flex; align-items: stretch; border-bottom: 1px solid var(--clive-border-dim);
        background: rgba(0,0,0,.38);
      }
      body.caracal-live-layout .clive-tab {
        flex: 1; border: 0; padding: 7px 6px; cursor: pointer;
        background: transparent; color: var(--clive-muted);
        font: 800 11px/1 ui-sans-serif, system-ui, sans-serif;
        transition: background .12s, color .12s;
      }
      body.caracal-live-layout .clive-tab:hover { color: var(--clive-text); }
      body.caracal-live-layout .clive-tab.is-active {
        background: var(--clive-accent); color: var(--clive-accent-ink);
      }
      body.caracal-live-layout .clive-logs-body {
        flex: 1; overflow-y: auto; padding: 5px 7px;
        font: var(--clive-log-size, 10px)/1.45 ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      body.caracal-live-layout .clive-log-row {
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--clive-text);
      }
      body.caracal-live-layout .clive-log-time { color: var(--clive-muted); margin-right: 5px; }
      body.caracal-live-layout .clive-log-name { color: var(--clive-accent); font-weight: 700; margin-right: 5px; }
      body.caracal-live-layout .clive-icon-btn {
        border: 1px solid var(--clive-border-dim); border-radius: 4px;
        background: rgba(255,255,255,.06); color: var(--clive-text);
        font-size: 11px; padding: 1px 6px; cursor: pointer;
      }
      body.caracal-live-layout .clive-icon-btn:hover { border-color: var(--clive-accent); color: var(--clive-accent); }
      body.caracal-live-layout .clive-tab-body {
        flex: 1; overflow-y: auto; padding: 8px;
        display: flex; flex-direction: column; gap: 8px;
      }
      body.caracal-live-layout .clive-char-top {
        display: grid; grid-template-columns: minmax(112px, 3fr) 4fr; gap: 8px; align-items: stretch;
      }
      body.caracal-live-layout .clive-char-hero {
        display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 4px;
        padding: 4px 2px 2px; border: 0; border-radius: 0; background: transparent;
        text-align: center; min-width: 0; overflow: hidden; font-size: 11px; font-weight: 700;
        overflow-wrap: anywhere;
      }
      body.caracal-live-layout .clive-char-hero .clive-hero-avatar {
        margin: auto 0;
      }

      body.caracal-live-layout .clive-char-gold {
        font: 800 11px/1.2 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: var(--clive-gold);
      }
      body.caracal-live-layout .clive-slot-grid-4 {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px;
      }
      body.caracal-live-layout .clive-slot-grid-7 {
        display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px;
      }
      body.caracal-live-layout .clive-slot {
        aspect-ratio: 1; border: 1px solid rgba(255,255,255,.16); border-radius: 0;
        background: rgba(0,0,0,.78); position: relative;
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; min-width: 0; font-size: 9px; color: var(--clive-muted);
      }
      body.caracal-live-layout .clive-slot.grade-high { border-color: #eab308; }
      body.caracal-live-layout .clive-slot.grade-rare { border-color: #ef4444; }
      body.caracal-live-layout .clive-slot.grade-mythic { border-color: #e879f9; }
      body.caracal-live-layout .clive-slot:hover { border-color: var(--clive-accent); }
      body.caracal-live-layout .clive-slot-lvl {
        position: absolute; bottom: 1px; left: 2px;
        font: 800 8px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: #f87171; text-shadow: 0 1px 2px #000;
      }
      body.caracal-live-layout .clive-slot-qty {
        position: absolute; bottom: 1px; right: 2px;
        font: 800 8px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: #e5e7eb; text-shadow: 0 1px 2px #000;
      }
      body.caracal-live-layout .clive-search {
        width: 100%; box-sizing: border-box;
        padding: 5px 8px; border-radius: 4px;
        border: 1px solid var(--clive-border-dim);
        background: rgba(0,0,0,.55); color: var(--clive-text);
        font-size: 11px;
      }
      body.caracal-live-layout .clive-stat-grid {
        display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px;
      }
      body.caracal-live-layout .clive-stat {
        min-width: 0; padding: 6px 4px; text-align: center;
        background: rgba(0, 0, 0, .4); border: 1px solid var(--clive-border-dim);
      }
      body.caracal-live-layout .clive-stat span {
        display: block; margin-bottom: 4px; color: var(--clive-muted);
        font: 700 9px/1 ui-sans-serif, system-ui, sans-serif; text-transform: uppercase;
      }
      body.caracal-live-layout .clive-stat strong {
        display: block; color: var(--clive-text); overflow-wrap: anywhere;
        font: 800 13px/1.1 ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      body.caracal-live-layout .clive-panel-chart { flex: 1 0 215px; min-height: 215px; max-height: 360px; border-bottom: 0; }
      body.caracal-live-layout .clive-panel-chart .clive-icon-btn { flex: 0 0 26px; }
      body.caracal-live-layout .clive-panel-chart .clive-tab { padding: 7px 2px; font-size: 10px; letter-spacing: 0; }
      body.caracal-live-layout .clive-chart-options { display: flex; flex-wrap: wrap; gap: 2px; padding: 0 6px 3px; }
      body.caracal-live-layout .clive-bars { flex: 1; min-height: 0; overflow-y: auto; padding: 2px 8px 6px; scrollbar-width: thin; }
      body.caracal-live-layout .clive-bar {
        position: relative; display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px; padding: 5px 7px;
        background: rgba(0, 0, 0, .35); font: 700 11px/1.1 ui-monospace, SFMono-Regular, Consolas, monospace; color: var(--clive-text);
      }
      body.caracal-live-layout .clive-bar i { position: absolute; inset: 0 auto 0 0; opacity: .32; }
      body.caracal-live-layout .clive-bar span { position: relative; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      body.caracal-live-layout .clive-bar span:last-child { flex-shrink: 0; }
      body.caracal-live-layout .clive-bar .clive-bar-name { flex: 1; }
      body.caracal-live-layout .clive-bar:has(.clive-target-icon, .clive-bar-item) { align-items: center; padding: 2px 7px 2px 4px; }
      body.caracal-live-layout .clive-bars .clive-bar :is(.clive-target-icon, .clive-bar-item) {
        position: relative; display: flex; align-items: center; justify-content: center; flex: 0 0 30px; width: 30px; height: 30px; overflow: hidden;
      }
      body.caracal-live-layout .clive-chart-meta {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding: 4px 8px; font-size: 10px; font-weight: 800; color: var(--clive-gold);
      }
      body.caracal-live-layout .clive-range-btns { display: flex; gap: 2px; }
      body.caracal-live-layout .clive-range-btn {
        border: 0; border-radius: 3px; padding: 2px 5px; cursor: pointer;
        background: transparent; color: var(--clive-muted);
        font: 700 10px/1 ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      body.caracal-live-layout .clive-range-btn.is-active {
        background: var(--clive-accent); color: var(--clive-accent-ink);
      }
      body.caracal-live-layout .clive-chart-canvas {
        width: 100%; flex: 1; min-height: 0; display: block;
      }

      body.caracal-live-layout .clive-graphs:not(.is-expanded) { display: none; }
      body.caracal-live-layout .clive-right:has(.clive-graphs.is-expanded) {
        contain: none; will-change: auto; transform: none; transition: none; z-index: 60;
      }
      body.caracal-live-layout .clive-graphs.is-expanded {
        position: fixed; inset: 4vh 4vw; z-index: 10; overflow-y: auto;
        background: #0b1119; border: 1px solid var(--clive-border); border-radius: 8px;
        box-shadow: 0 0 0 100vmax rgba(0, 0, 0, .72);
      }
      body.caracal-live-layout .clive-graphs .clive-tabs {
        position: sticky; top: 0; z-index: 11; flex: 0 0 auto; justify-content: flex-end; background: #0b1119;
      }
      body.caracal-live-layout .clive-graphs .clive-icon-btn { padding: 6px 12px; }

      body.caracal-live-layout .clive-right {
        top: 12px; right: 12px; bottom: 12px; height: auto; gap: 8px;
        background: transparent; border: 0; box-shadow: none; pointer-events: none;
        & > * { pointer-events: auto; }
        & > .clive-panel:not(.is-expanded) {
          background: var(--clive-float); border: 0; border-right: 4px solid var(--clive-accent);
        }
        & > .clive-panel-main { max-height: calc(100vh - 392px); }
        & > .clive-panel-chart { min-height: 200px; }
        & .clive-panel-head { background: transparent; }
        & .clive-panel-head, & .clive-tabs { flex-shrink: 0; }
        & > .clive-collapse-btn { border-radius: 0; border-color: transparent; background: var(--clive-float); }
      }
      html[data-caracal-live-theme="moo"] body.caracal-live-layout .clive-right { background: transparent; }
      body.caracal-live-layout .clive-right.is-collapsed { transform: translateX(calc(100% + 12px)); }

      body.caracal-live-layout:not(.caracal-live-client) .clive-left-stack > * { zoom: var(--clive-party-zoom, 1); }
      .clive-ui-settings.clive-cave-guide { left: auto; right: max(12px, calc((100vw - 640px) / 2)); bottom: auto; top: 70px; width: min(640px, calc(100vw - 24px)); }
      .clive-cave-guide svg { display: block; width: 100%; height: 230px; background: #0c0f13; }
      .clive-cave-facts { display: flex; flex-wrap: wrap; gap: 4px 18px; padding: 2px 0 8px; }
      .clive-cave-facts b { color: var(--clive-accent); }
      .clive-cave-rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 2px 12px; }
      .clive-cave-rooms > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .clive-cave-rooms .is-done { color: #7f8894; }
      .clive-cave-rooms .is-goal { color: var(--clive-accent); font-weight: 800; }
      .clive-hunt { display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 2px 10px; align-items: center; padding: 7px 0; border-bottom: 1px solid #ffffff14; }
      .clive-hunt-icon { grid-row: span 3; display: grid; place-items: center; width: 38px; height: 40px; overflow: hidden; }
      .clive-hunt b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .clive-hunt time { color: #ffd080; font-weight: 700; font-variant-numeric: tabular-nums; }
      .clive-hunt small { grid-column: 2 / -1; color: #9fb0c0; font-size: 12.5px; }
      .clive-hunt.is-now small { color: var(--clive-accent); font-weight: 700; }
      .clive-hunt-bar { grid-column: 2 / -1; height: 7px; border-radius: 4px; overflow: hidden; background: #ffffff1c; }
      .clive-hunt-bar i { display: block; height: 100%; background: var(--clive-accent); }
      .clive-guide-tabs { display: flex; gap: 4px; padding: 0 12px 8px; border-bottom: 1px solid rgba(255, 255, 255, .12); flex-shrink: 0; }
      .clive-guide-tab {
        flex: 1; padding: 6px 8px; border: 1px solid rgba(255, 255, 255, .14); border-radius: 4px;
        background: rgba(255, 255, 255, .04); color: #9fb0c0; font: 700 12.5px/1.2 inherit; cursor: pointer;
        transition: background .12s, color .12s, border-color .12s;
      }
      .clive-guide-tab:hover { color: #eee; border-color: rgba(255, 255, 255, .28); }
      .clive-guide-tab.is-active { background: var(--clive-accent); color: var(--clive-accent-ink, #111); border-color: var(--clive-accent); }
      .clive-hunt-goal { padding: 8px 0 4px; }
      .clive-hunt-goal-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 5px; }
      .clive-hunt-goal-head b { color: var(--clive-accent); }
      .clive-hunt-goal-head small { color: #9fb0c0; font-size: 12px; }
      .clive-hunt-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 8px 0; }
      .clive-hunt-card { padding: 7px 9px; border-radius: 5px; background: rgba(255, 255, 255, .05); border: 1px solid rgba(255, 255, 255, .09); }
      .clive-hunt-card span { display: block; color: #9fb0c0; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
      .clive-hunt-card strong { display: block; margin-top: 2px; color: var(--clive-accent); font-size: 17px; font-variant-numeric: tabular-nums; }
      .clive-hunt-card small { display: block; margin-top: 1px; color: #b7c2ce; font-size: 11.5px; }
      .clive-hunt-stat-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; align-items: center; padding: 5px 0; border-bottom: 1px solid #ffffff12; font-size: 13px; }
      .clive-hunt-stat-row small { color: #9fb0c0; font-size: 12px; }
      .clive-hunt-stat-val { color: #ffd080; font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
      .clive-hunt-mon { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 2px 8px; align-items: center; padding: 5px 0; border-bottom: 1px solid #ffffff12; }
      .clive-hunt-mon .clive-hunt-icon { grid-row: span 2; width: 30px; height: 32px; }
      .clive-hunt-mon b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
      .clive-hunt-mon small { grid-column: 2 / -1; color: #9fb0c0; font-size: 12px; }
      .clive-hunt-mon .clive-hunt-stat-val { font-size: 13px; }
      .clive-cave-line { color: #c9d0d8; font-size: 13px; }
      .clive-witch-icon { position: relative; display: grid; place-items: center; flex: none; width: 34px; height: 34px; overflow: hidden; border: 1px solid var(--clive-border-dim, #3a4150); border-radius: 4px; background: #0a0c11; color: #98a1b6; font-size: 11px; }
      .clive-witch-row { display: grid; grid-template-columns: 34px minmax(0, 1fr) 90px 62px; gap: 10px; align-items: center; padding: 5px 7px; border-left: 3px solid transparent; }
      .clive-witch-row.is-goal { border-left-color: var(--clive-accent); background: rgba(255, 255, 255, .05); }
      .clive-witch-row small { display: block; color: #98a1b6; font-size: 12px; } .clive-witch-row strong { text-align: right; }
      .clive-witch-row > i { height: 7px; border-radius: 4px; background: rgba(255, 255, 255, .12); overflow: hidden; } .clive-witch-row > i > i { display: block; height: 100%; background: var(--clive-accent); }
      .clive-witch-mix { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 3px 0; } .clive-witch-mix b { margin-left: 8px; } .clive-witch-mix small { color: #98a1b6; }
      .clive-cave-line time { color: #7f8894; margin-right: 8px; }
      .caracal-scales > * { zoom: var(--window-zoom, 1); }
      .clive-ui-settings {
        position: fixed; left: 12px; bottom: 64px; z-index: 70; display: flex; flex-direction: column;
        width: min(470px, calc(100vw - 24px)); max-height: min(720px, calc(100vh - 84px)); box-sizing: border-box;
        background: rgba(21, 24, 29, .97); border-right: 4px solid var(--clive-accent); box-shadow: 0 8px 30px rgba(0, 0, 0, .6);
        color: #eee; font: 500 14px/1.35 ui-sans-serif, system-ui, sans-serif;
        & .clive-ui-head, & .clive-ui-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; flex-shrink: 0; }
        & .clive-ui-head strong { color: var(--clive-accent); font-size: 17px; }
        & .clive-ui-body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px 8px; scrollbar-width: thin; scrollbar-color: var(--clive-accent) transparent; }
        & .clive-ui-title { margin: 12px 0 4px; color: var(--clive-accent); font-weight: 800; border-bottom: 1px solid rgba(255, 255, 255, .14); }
        & .clive-ui-row { display: flex; align-items: center; gap: 10px; min-height: 32px; }
        & .clive-ui-label { flex: 1; min-width: 0; }
        & .clive-ui-group { border-top: 1px solid rgba(255, 255, 255, .08); }
        & .clive-ui-slider { display: flex; align-items: center; gap: 8px; }
        & .clive-ui-color { display: flex; align-items: center; gap: 4px; }
        & .clive-ui-color input { width: 34px; height: 24px; padding: 0; border: 1px solid rgba(255, 255, 255, .35); background: none; cursor: pointer; }
        & .clive-ui-slider input { width: 120px; accent-color: var(--clive-accent); }
        & .clive-ui-slider output { width: 46px; text-align: right; font-variant-numeric: tabular-nums; }
        & input[type="checkbox"] { width: 18px; height: 18px; margin: 0; accent-color: var(--clive-accent); }
        & .clive-ui-btn { min-width: 30px; padding: 3px 8px; background: rgba(255, 255, 255, .08); color: #eee; border: 1px solid rgba(255, 255, 255, .2); font: inherit; cursor: pointer; }
        & .clive-ui-btn:hover { border-color: var(--clive-accent); color: var(--clive-accent); }
        & .clive-ui-preview {
          position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; align-content: center; gap: 2px 14px; box-sizing: border-box;
          height: 128px; margin: 4px 0; padding: 6px; overflow: hidden; background: #55753f;
        }
        & .clive-ui-preview.is-off { filter: grayscale(1); opacity: .45; }
        & .clive-ui-preview span { font-family: "Inpin Hongmengti", "Arial Black", sans-serif; line-height: 1.1; white-space: nowrap; -webkit-text-stroke: .22em #14100c; paint-order: stroke fill; }
        & .clive-ui-preview img {
          margin-right: .15em; vertical-align: -.15em; image-rendering: pixelated;
        }
      }
      body:not(.caracal-live-layout) .clive-ui-settings:not(.clive-cave-guide) { display: none; }

      #caracal-live-clients { position: fixed; inset: 0; z-index: 19; visibility: hidden; pointer-events: none; }
      #caracal-live-clients iframe {
        position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #000;
        visibility: hidden; pointer-events: none;
      }
      body.caracal-live-layout.caracal-live-client #caracal-live-clients iframe.is-active { visibility: visible; pointer-events: auto; }
      body.caracal-live-client { --manual-right: 0px; }
      body.caracal-live-client:has(.clive-right:not(.is-collapsed)) { --manual-right: calc(clamp(320px, 19vw, 390px) + 24px); }
      body.caracal-live-layout.caracal-live-client #caracal-live-clients { inset: 78px var(--manual-right) 40px 0; }
      body.caracal-live-layout.caracal-live-client #${OPERATIONS_DASHBOARD_ID} {
        background: transparent; pointer-events: none;
        & .clive-hub-stack { visibility: hidden; pointer-events: none; }
        & :is(.clive-left-stack, .clive-bottom-bar, .clive-right, .clive-modal-backdrop) { pointer-events: auto; }
        & .clive-left-stack {
          inset: 0 var(--manual-right) auto 0; width: auto; height: 78px; box-sizing: border-box;
          padding: 10px 30px 0 8px; overflow: hidden; background: #14161a;
        }
        & :is(.clive-nearby-section, .clive-fighting-section, .clive-left-stack .clive-section-label, .clive-pcard-gear) { display: none; }
        & .clive-party-list { display: flex; flex-direction: row; gap: 10px; max-width: none; }
        & .clive-party-card { display: flex; flex: 1 1 0; min-width: 0; max-width: 330px; }
        & .clive-bottom-bar {
          left: 0; right: var(--manual-right); bottom: 0; height: 40px; max-width: none;
          box-sizing: border-box; border-width: 1px 0 0; border-radius: 0; background: #14161a;
        }
        & .clive-collapse-btn { top: 15px; transform: none; }
      }
      body.caracal-live-layout .clive-party-card.is-manual .clive-skew-bar { opacity: .4; }
      body.caracal-live-layout .clive-manual-tag {
        padding: 2px 5px; background: var(--clive-accent); color: var(--clive-accent-ink); text-shadow: none;
      }
      body.caracal-detailed-layout .caracal-det-nav-btn:disabled { opacity: .45; cursor: not-allowed; }
      body.caracal-detailed-layout .caracal-det-nav-label {
        padding: 12px 11px 4px; color: #6b7280; font: 700 10px/1 system-ui, "Segoe UI", sans-serif;
        letter-spacing: .08em; text-transform: uppercase;
      }

      body.caracal-live-layout .clive-bottom-bar {
        position: absolute; left: 12px; bottom: 12px;
        display: inline-flex; align-items: center; gap: 10px;
        padding: 4px 8px; border: 0; border-radius: 0; background: var(--clive-float);
        font: 600 var(--clive-bar-size, 16px)/1.5 ui-sans-serif, system-ui, sans-serif; font-variant-caps: small-caps;
        z-index: 8; box-sizing: border-box; flex-wrap: nowrap;
        max-width: calc(100vw - clamp(320px, 19vw, 390px) - 56px);
      }
      body.caracal-live-layout .clive-view-btn {
        flex-shrink: 0; border: 0; border-radius: 0; padding: 0 8px; cursor: pointer;
        background: transparent; color: #d4d4d4; font: inherit; white-space: nowrap;
      }
      body.caracal-live-layout .clive-view-btn + .clive-view-btn { margin-left: -10px; }
      body.caracal-live-layout .clive-view-btn:hover { color: #fff; }
      body.caracal-live-layout .clive-view-btn.is-active {
        background: var(--clive-accent); color: var(--clive-accent-ink);
      }
      body.caracal-live-layout .clive-telemetry {
        flex-shrink: 0; color: #e5e5e5; white-space: nowrap;
        &.is-dim { color: #a8acb3; }
        &:last-child { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
      }

      body.caracal-live-layout .clive-tooltip {
        position: fixed; z-index: 80; pointer-events: none;
        min-width: 170px; max-width: 240px;
        padding: 8px 10px; border-radius: 6px;
        background: rgba(10, 12, 16, .96);
        border: 1px solid var(--clive-accent);
        box-shadow: 0 8px 24px rgba(0, 0, 0, .65);
        font: 11px/1.35 ui-sans-serif, system-ui, sans-serif;
        color: #f3f4f6;
      }
      .clive-effect-strip .clive-effect { width:var(--fx-size); height:var(--fx-size); }
      .clive-effect-strip .clive-effect-face { width:calc(var(--fx-size) - 2px); height:calc(var(--fx-size) - 2px); font-size:8px; }
      .clive-effect-strip .clive-effect-face > * { transform:scale(var(--fx-scale)); }
      .clive-effect-strip .clive-effect b { font-size:9px; }
      .clive-effect-strip.is-shared { margin:6px 0; max-width:318px; }
      .clive-boss-vitals {
        display:flex; flex-wrap:wrap; align-items:center; gap:3px 10px; margin:7px 0;
        width:min(318px,100%); padding:6px 9px 10px; box-sizing:border-box;
        background:linear-gradient(90deg,#ff6054 var(--hp),#50282b 0) bottom/100% 5px no-repeat,#12121ded;
        color:white; font:12px/1.25 system-ui; font-variant-numeric:tabular-nums;
        border:1px solid #000; border-radius:5px;
      }
      .clive-boss-vitals strong { color:#ffcd80; margin-right:auto; }
      .clive-boss-vitals span:nth-child(3) { flex-basis:100%; }
      .clive-boss-vitals span:nth-child(5) { margin-left:auto; }
      .caracal-live-client .clive-boss-vitals { display:none; }
      html.live-reduced body.caracal-live-layout :is(.clive-left-stack,.clive-right,.clive-bottom-bar),
      html.live-reduced body.caracal-live-layout :is(.clive-left-stack,.clive-right,.clive-bottom-bar) * {
        transition:none !important; backdrop-filter:none !important; animation:none !important;
      }
      html.live-reduced body.caracal-live-layout .clive-party-card .clive-pcard-avatar { filter:none; }
      .clive-effect-strip { display:flex; flex-wrap:wrap; gap:3px; margin:1px 0 0; }
      .caracal-live-client .clive-effect-strip { display:none; }
      html[data-caracal-live-theme="zzz"][data-caracal-live-theme] {
        --clive-accent: #e6ff3c; --clive-accent-ink: #0b0d10; --clive-accent-soft: transparent;
        --clive-float: rgba(21, 24, 29, .94); --clive-panel: #15181d;
        --clive-border: rgba(255, 255, 255, .22); --clive-text: #fff; --clive-gold: #e6ff3c;
        --zzz-orange: #ff9d1e;
        --zzz-dots: radial-gradient(rgba(255, 255, 255, .045) 1px, transparent 1.6px) 0 0 / 6px 6px;
        --zzz-outline: -1px -1px #0b0d10, 1px -1px #0b0d10, -1px 1px #0b0d10, 1px 1px #0b0d10, 0 2px #0b0d10;
        & #${OPERATIONS_DASHBOARD_ID}, & #${OPERATIONS_DASHBOARD_ID} *, & .clive-ui-settings, & .clive-ui-settings * {
          font-family: "Inpin Hongmengti", Helvetica, Arial, sans-serif;
        }
        & body.caracal-live-layout {
          & .clive-left-stack { width: calc(100vw - clamp(320px, 19vw, 390px) - 60px); scrollbar-width: none; }
          & .clive-section-label { color: var(--clive-accent); font-size: 13px; font-variant-caps: small-caps; text-transform: none; text-shadow: var(--zzz-outline); }

          & .clive-party-list, & .clive-party-list:not(.is-gear-mode), & .clive-party-list.is-gear-mode {
            display: flex; flex-flow: row wrap; align-items: flex-start; gap: 6px 0; max-width: none; padding-right: 60px;
          }
          & .clive-party-card, & .clive-target-row, & .clive-nearby-card {
            --hp: 15px; --mp: 12px; --gap: 3px; --pad: 4px; --face: 36px; --title: 24px; --under: 18px;
            --face-h: calc(var(--hp) + var(--gap) + var(--mp));
            --plate: calc(var(--face-h) + 2 * var(--pad));
            --lean: calc((var(--plate) + var(--under)) * .364);
            --bars: calc(var(--lean) + .636 * var(--pad) + var(--face) + 5px);
            --bars-w: calc(var(--w) - var(--lean) - 2 * var(--pad) - var(--face) - 5px);
            --slant: skewX(-20deg);
            position: relative; display: block; box-sizing: border-box; width: var(--w); padding: 0;
            margin: 0 calc(-1px - var(--lean)) 0 0; transform: none; transition: none; isolation: isolate; pointer-events: none;
          }
          & .clive-party-card { --w: 252px; }
          & .clive-party-card.is-selected { --w: 356px; --face: 62px; --under: 20px; }
          & .clive-pcard-top {
            position: relative; display: block; transform: none; pointer-events: auto;
            padding-top: calc(var(--title) + var(--plate) + var(--under));
          }
          & .clive-party-card:hover .clive-pcard-top { transform: none; }
          & .clive-party-card:hover .clive-pcard-info::before { background: #2a2d33; }
          & .clive-pcard-info, & .clive-nearby-body { position: static; max-width: none; }
          & .clive-pcard-info::before, & .clive-nearby-body::before, & .clive-target-row > div::before {
            content: ""; position: absolute; z-index: -1; top: var(--title); left: var(--lean);
            width: calc(var(--w) - var(--lean)); height: var(--plate); background: #000; transform: var(--slant); transform-origin: 0 0;
          }
          & .clive-party-card:first-child .clive-pcard-info::before { border-radius: 8px 0 0 8px; }
          & .clive-party-card:last-child .clive-pcard-info::before { border-radius: 0 8px 8px 0; }
          & .clive-pcard-top::before, & .clive-nearby-card::before {
            content: ""; position: absolute; top: calc(var(--title) + var(--pad)); left: calc(var(--lean) + .636 * var(--pad));
            width: var(--face); height: var(--face-h); border-radius: 3px; background: var(--unit, #47484c);
            transform: var(--slant); transform-origin: 0 0;
          }
          & .clive-party-card.is-selected .clive-pcard-top::before { height: calc(var(--face-h) + var(--under)); }
          & .clive-party-card.is-selected .clive-pcard-top::after {
            content: ""; position: absolute; z-index: -1; top: calc(var(--title) + var(--plate)); left: calc(var(--lean) - .364 * var(--plate));
            width: calc(var(--bars) - var(--lean) + .52 * var(--bars-w)); height: var(--under); background: #000;
            border-radius: 0 0 8px 8px; transform: var(--slant); transform-origin: 0 0;
          }
          & .clive-pcard-avatar, & .clive-party-card.is-selected .clive-pcard-avatar {
            position: absolute; z-index: 1; width: 46px; height: 46px; filter: none; overflow: hidden;
            top: calc(var(--title) + var(--pad) + var(--face-h) - 46px);
            left: calc(var(--lean) + .636 * var(--pad) + var(--face) / 2 - .182 * var(--face-h) - 23px);
            transform: scale(1.3); transform-origin: 50% 100%;
          }
          & .clive-party-card.is-selected .clive-pcard-avatar {
            top: calc(var(--title) + var(--pad) + var(--face-h) + var(--under) - 46px);
            left: calc(var(--lean) + .636 * var(--pad) + var(--face) / 2 - .182 * (var(--face-h) + var(--under)) - 23px);
            transform: scale(1.85);
          }

          & .clive-pcard-head, & .clive-party-card.is-selected .clive-pcard-head {
            position: absolute; top: 0; left: calc(var(--lean) + var(--face) + 12px); width: calc(var(--w) - var(--lean) - var(--face) - 18px);
            height: var(--title); margin: 0; display: flex; align-items: center; justify-content: flex-start; transform: none;
          }
          & .clive-pcard-name, & .clive-party-card.is-selected .clive-pcard-name {
            color: var(--unit, #fff); font-size: 14px; font-weight: 400; font-variant-caps: small-caps; text-shadow: var(--zzz-outline);
          }
          & .clive-party-card.is-selected .clive-pcard-name { font-size: 17px; }
          & .clive-pcard-ping { margin-left: auto; flex: none; color: #a3a3a3; font-size: 12px; text-shadow: var(--zzz-outline); }
          & .clive-pcard-server { font-size: 12px; }
          & .clive-party-card:not(.is-selected) .clive-pcard-ping:not(.clive-manual-tag) {
            position: absolute; margin: 0; top: calc(var(--title) + var(--plate) + 3px); left: calc(46px - var(--face) - 12px - .1 * var(--lean));
          }

          & .clive-pcard-bottom-row { display: contents; }
          & .clive-party-card .clive-skew-bar.hp, & .clive-party-card.is-selected .clive-skew-bar.hp,
          & .clive-party-card .clive-pcard-bottom-row .clive-skew-bar.mp, & .clive-party-card.is-selected .clive-pcard-bottom-row .clive-skew-bar.mp,
          & .clive-nearby-hpbar, & .clive-nearby-mpbar, & .clive-row-hpbar {
            position: absolute; box-sizing: border-box; margin: 0; border: 0; border-radius: 3px; background: #47484c; box-shadow: none;
            overflow: visible; transition: none; transform: var(--slant); transform-origin: 0 0; clip-path: none;
            top: calc(var(--title) + var(--pad)); left: var(--bars); width: var(--bars-w); height: var(--hp);
          }
          & .clive-party-card .clive-pcard-bottom-row .clive-skew-bar.mp, & .clive-nearby-mpbar {
            top: calc(var(--title) + var(--pad) + var(--hp) + var(--gap)); left: calc(var(--bars) - .364 * (var(--hp) + var(--gap))); height: var(--mp);
          }
          & .clive-party-card.is-selected .clive-skew-bar.hp { height: var(--face-h); }
          & .clive-party-card.is-selected .clive-pcard-bottom-row .clive-skew-bar.mp {
            top: calc(var(--title) + var(--pad) + var(--hp) + var(--gap));
            left: calc(var(--bars) + .52 * var(--bars-w) - .364 * (var(--hp) + var(--gap))); width: calc(.48 * var(--bars-w)); height: var(--mp);
            box-shadow: 0 0 0 var(--gap) #000;
          }
          & .clive-skew-bar.hp::after { content: none; }
          & :is(.clive-skew-fill, .clive-nearby-hpfill, .clive-nearby-mpfill, .clive-row-hpfill) { height: 100%; border-radius: 3px; transition: none; }
          & :is(.clive-skew-fill.hp, .clive-nearby-hpfill) { background: linear-gradient(90deg, #00ff47, #b4f51a 60%, #f4ff00); }
          & :is(.clive-skew-fill.mp, .clive-nearby-mpfill) { background: linear-gradient(90deg, #a9a6ff, #f2b5dc); }
          & .clive-row-hpfill { background: #ff4f6d; }
          & .clive-skew-text { font-size: 12px; font-weight: 400; padding-right: 6px; text-shadow: var(--zzz-outline); }
          & .clive-party-card.is-selected .clive-skew-bar.hp .clive-skew-text {
            inset: calc(100% + var(--pad)) auto auto 2px; height: calc(var(--under) - 2px); padding: 0; font-size: 14px;
          }
          & .clive-pcard-meta, & .clive-pcard-bottom-row .clive-pcard-meta {
            position: absolute; top: calc(var(--title) + var(--plate) + 3px); left: calc(var(--lean) - .364 * var(--plate) + 4px);
            color: #fff; font-size: 12px; font-weight: 400; line-height: 1.2; text-shadow: var(--zzz-outline);
          }
          & .clive-pcard-meta .xp { display: none; }
          & .clive-party-card.is-selected .clive-pcard-meta { left: calc(var(--bars) + .52 * var(--bars-w)); gap: 6px; }
          & .clive-party-card.is-selected .clive-pcard-meta .xp { display: inline; color: #a3a3a3; }
          & .clive-effect-strip { padding-left: 8px; pointer-events: auto; }
          & .clive-pcard-info > .clive-effect-strip { max-width: calc(var(--w) - var(--lean) - 16px); margin-top: 4px; }
          & .clive-effect-strip.is-shared { max-width: 340px; padding-left: 4px; }
          & .clive-pcard-gear, & .clive-party-list.is-gear-mode .clive-pcard-gear {
            display: grid; grid-template-columns: repeat(8, 22px); gap: 2px; margin: 4px 0 0 8px; pointer-events: auto;
          }

          & .clive-list-toggle {
            padding: 9px 16px; border: 0; border-radius: 999px; background: #0b0d10; box-shadow: 0 0 0 2px #000; margin: 2px 2px 8px;
            color: #fff; font-size: 14px; font-weight: 400; letter-spacing: 0; text-transform: lowercase; font-variant-caps: small-caps;
          }
          & .clive-list-toggle:hover { background: var(--zzz-orange); color: #0b0d10; text-shadow: none; }
          & .clive-nearby-group-label { font-size: 14px; font-weight: 400; font-variant-caps: small-caps; text-shadow: var(--zzz-outline); margin: 6px 0 2px; }
          & .clive-nearby-grid, & .clive-fighting-grid { display: flex; flex-flow: row wrap; gap: 6px 0; width: auto; max-width: 660px; padding-right: 12px; }
          & .clive-nearby-card, & .clive-target-row {
            --w: 214px; --hp: 14px; --mp: 7px; --gap: 2px; --pad: 3px; --face: 34px; --title: 19px; --under: 0px;
            flex: none; height: calc(var(--title) + var(--plate)); text-shadow: none; pointer-events: auto;
          }
          & .clive-target-row { --mp: 6px; --gap: 0px; --hp: 14px; --face-h: 18px; }
          & .clive-nearby-avatar, & .clive-target-icon {
            position: absolute; z-index: 1; width: 36px; height: 36px; bottom: var(--pad); filter: none;
            left: calc(var(--lean) + .636 * var(--pad) + var(--face) / 2 - .182 * var(--face-h) - 18px);
          }
          & .clive-nearby-avatar { transform: scale(1.35); transform-origin: 50% 100%; }
          & .clive-target-icon { width: 44px; height: 44px; margin-left: -4px; }
          & .clive-nearby-head { position: absolute; top: 0; left: calc(var(--lean) + var(--face) + 6px); right: 14px; height: var(--title); }
          & .clive-target-row > div {
            box-sizing: border-box; height: var(--title); padding-left: calc(var(--lean) + var(--face) + 6px); padding-right: 12px; transform: none;
            overflow: visible; white-space: nowrap; line-height: var(--title);
          }
          & .clive-target-row, & .clive-nearby-name { color: #fff; font-size: 13px; font-weight: 400; font-variant-caps: small-caps; text-shadow: var(--zzz-outline); }
          & :is(.clive-nearby-lv-pill, .clive-target-lv-pill) {
            padding: 0 5px; line-height: 15px; border-radius: 2px; background: #fff; color: #0b0d10; font-size: 11px; font-weight: 400;
            font-variant-caps: normal; transform: none; text-shadow: none; box-shadow: none;
          }
          & .clive-row-hpbar { height: var(--face-h); }
          & :is(.clive-nearby-grid, .clive-fighting-grid) > :nth-child(3n + 1) > div::before { border-top-left-radius: 6px; border-bottom-left-radius: 6px; }
          & :is(.clive-nearby-grid, .clive-fighting-grid) > :is(:nth-child(3n), :last-child) > div::before { border-top-right-radius: 6px; border-bottom-right-radius: 6px; }

          & .clive-right { gap: 10px; }
          & .clive-right > .clive-panel:not(.is-expanded), & .clive-modal, & .clive-boss-vitals {
            position: relative; isolation: isolate; box-sizing: border-box; border: 2px solid #000; border-radius: 18px;
            background: var(--zzz-dots), var(--clive-float); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .1), 5px 5px 0 rgba(0, 0, 0, .45);
          }
          & .clive-panel-chart::before {
            content: attr(data-mark); position: absolute; right: -12px; bottom: -30px; z-index: -1; color: rgba(255, 255, 255, .05);
            font-size: 150px; font-style: italic; line-height: 1; text-transform: uppercase; white-space: nowrap; transform: rotate(-10deg); pointer-events: none;
          }
          & .clive-panel-head { padding: 9px 14px; border-bottom: 2px dashed rgba(255, 255, 255, .16); background: none; }
          & .clive-panel-title {
            padding: 0 4px 4px 0; color: #fff; font-size: 15px; font-weight: 400; font-style: italic; letter-spacing: 0;
            font-variant-caps: small-caps; text-transform: lowercase; text-shadow: 2px 2px #000;
            background: linear-gradient(var(--clive-accent), var(--clive-accent)) left bottom / 22px 3px no-repeat;
          }
          & .clive-logs-body { padding: 6px 14px 10px; font-weight: 400; }
          & .clive-icon-btn { border: 0; border-radius: 999px; background: #24272c; color: #fff; padding: 4px 9px; }
          & .clive-icon-btn:hover { background: var(--zzz-orange); color: #0b0d10; }

          & .clive-tabs { flex: none; gap: 2px; margin: 8px 8px 2px; padding: 6px; border: 0; border-radius: 999px; background: #000; }
          & .clive-tab, & .clive-panel-chart .clive-tab {
            position: relative; z-index: 0; padding: 9px 2px; color: #fff; font-size: 15px; font-weight: 400; font-style: italic; letter-spacing: 0;
            font-variant-caps: small-caps; text-transform: none; clip-path: none; background: none;
          }
          & .clive-panel-chart .clive-tab { font-size: 13px; }
          & .clive-tab:hover { color: var(--zzz-orange); }
          & .clive-tab.is-active { color: #0b0d10; background: none; clip-path: none; }
          & .clive-tab.is-active::before {
            content: ""; position: absolute; inset: -2px -7px; z-index: -1; background: var(--clive-accent);
            clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
          }
          & .clive-tab.is-active:first-child::before { left: -2px; border-radius: 999px 0 0 999px; clip-path: polygon(0 0, 100% 0, calc(100% - 12px) 100%, 0 100%); }
          & .clive-tab.is-active:last-child::before { right: -2px; border-radius: 0 999px 999px 0; clip-path: polygon(12px 0, 100% 0, 100% 100%, 0 100%); }
          & .clive-range-btn { border-radius: 999px; padding: 4px 8px; font-size: 11px; font-weight: 400; }
          & .clive-chart-meta { font-weight: 400; font-size: 13px; }
          & .clive-bar { border-radius: 999px; overflow: hidden; font-weight: 400; }

          & .clive-char-gold { padding: 4px 12px; border-radius: 999px; background: #000; box-shadow: inset 0 0 0 1px #33363c; font-size: 14px; font-weight: 400; }
          & :is(.clive-slot-grid-4, .clive-slot-grid-7) { gap: 4px; }
          & .clive-slot { border-width: 2px; }
          & .clive-slot:empty {
            --cross: transparent calc(50% - 1px), rgba(255, 255, 255, .13) calc(50% - .5px) calc(50% + .5px), transparent calc(50% + 1px);
            border-color: #2a2d33; background: linear-gradient(45deg, var(--cross)) center / 50% 50% no-repeat,
              linear-gradient(-45deg, var(--cross)) center / 50% 50% no-repeat, linear-gradient(#1b1d21, #0c0d0f);
          }
          & .clive-slot-lvl, & .clive-slot-qty { font-size: 11px; font-weight: 400; text-shadow: var(--zzz-outline); background: none; }
          & .clive-search, & .clive-stat { border-radius: 999px; background: #000; padding-inline: 12px; }
          & .clive-stat { border-radius: 12px; }
          & .clive-right > .clive-collapse-btn { width: 26px; left: -26px; border: 2px solid #000; border-right: 0; border-radius: 14px 0 0 14px; background: #0b0d10; }

          & .clive-bottom-bar { gap: 8px; padding: 5px 16px 5px 6px; border-radius: 999px; background: var(--zzz-dots), #0b0d10; box-shadow: 0 0 0 2px #000; font-weight: 400; }
          & .clive-view-btn, & .clive-view-btn + .clive-view-btn { margin: 0; padding: 0 12px; border-radius: 999px; background: #24272c; color: #fff; }
          & .clive-view-btn:hover { background: var(--zzz-orange); color: #0b0d10; }
          & .clive-view-btn.is-active { background: var(--clive-accent); color: #0b0d10; }
          & .clive-ui-settings { border: 2px solid #000; border-radius: 18px; background: var(--zzz-dots), rgba(21, 24, 29, .97); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .1), 5px 5px 0 rgba(0, 0, 0, .45); }
          & .clive-ui-btn { border-radius: 999px; }
        }
        @media (max-width: 760px) {
          & body.caracal-live-layout .clive-party-list { flex-direction: column; }
        }
      }
      html[data-caracal-live-theme="tavern"] {
        --clive-accent: #c9a14a; --clive-accent-ink: #1c1510; --clive-accent-soft: rgba(201, 161, 74, .25);
        --clive-window: #1f1711; --clive-window-2: #2b2018;
        --clive-bg: #1c1510; --clive-panel: rgba(34, 25, 18, .97); --clive-float: rgba(34, 25, 18, .92);
        --clive-border: rgba(201, 161, 74, .6); --clive-border-dim: rgba(201, 161, 74, .24);
        --clive-text: #f4e8d0; --clive-muted: #b9a583; --clive-gold: #f0c75e;
        --clive-radius: 6px; --clive-title: "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif;
        --clive-hp: linear-gradient(90deg, #8f2118, #c8452b 60%, #e0843a); --clive-mp: linear-gradient(90deg, #2d4f7c, #5b8fc4);
        --clive-corner: linear-gradient(var(--clive-accent), var(--clive-accent));
        --clive-skin: var(--clive-corner) 4px 4px / 14px 1px no-repeat, var(--clive-corner) 4px 4px / 1px 14px no-repeat, var(--clive-corner) calc(100% - 4px) 4px / 14px 1px no-repeat, var(--clive-corner) calc(100% - 4px) 4px / 1px 14px no-repeat,
          var(--clive-corner) 4px calc(100% - 4px) / 14px 1px no-repeat, var(--clive-corner) 4px calc(100% - 4px) / 1px 14px no-repeat, var(--clive-corner) calc(100% - 4px) calc(100% - 4px) / 14px 1px no-repeat, var(--clive-corner) calc(100% - 4px) calc(100% - 4px) / 1px 14px no-repeat,
          linear-gradient(180deg, rgba(74, 52, 32, .35), transparent 40%);
        --clive-glow: inset 0 0 26px rgba(0, 0, 0, .45), 0 6px 20px rgba(0, 0, 0, .55);
      }
      html[data-caracal-live-theme="cyber"] {
        --clive-accent: #00f0ff; --clive-accent-ink: #06121a; --clive-accent-soft: rgba(0, 240, 255, .28);
        --clive-window: #0f0d22; --clive-window-2: #1a1735;
        --clive-bg: #0b0a1a; --clive-panel: rgba(19, 17, 43, .97); --clive-float: rgba(14, 12, 34, .9);
        --clive-border: rgba(0, 240, 255, .55); --clive-border-dim: rgba(255, 42, 133, .32);
        --clive-text: #eef0ff; --clive-muted: #a29fd0; --clive-gold: #ff5fa8;
        --clive-radius: 3px; --clive-title: "Orbitron", "Bahnschrift", "Segoe UI", system-ui, sans-serif;
        --clive-hp: linear-gradient(90deg, #ff2a85, #ff5f6d 60%, #ffb347); --clive-mp: linear-gradient(90deg, #6a2cff, #00f0ff);
        --clive-skin: linear-gradient(135deg, rgba(255, 42, 133, .16), transparent 38%, rgba(0, 240, 255, .1));
        --clive-glow: 0 0 0 1px rgba(255, 42, 133, .28), 0 0 18px rgba(0, 240, 255, .22);
      }
      html[data-caracal-live-theme="glass"] {
        --clive-accent: #7dd3fc; --clive-accent-ink: #0b1b2a; --clive-accent-soft: rgba(125, 211, 252, .24);
        --clive-window: #152334; --clive-window-2: #1f3145;
        --clive-bg: #142030; --clive-panel: rgba(20, 32, 48, .86); --clive-float: rgba(20, 32, 48, .6);
        --clive-border: rgba(186, 230, 253, .35); --clive-border-dim: rgba(186, 230, 253, .18);
        --clive-text: #f3faff; --clive-muted: #b5cbdc; --clive-gold: #bae6fd;
        --clive-radius: 14px; --clive-title: ui-sans-serif, system-ui, "Segoe UI", sans-serif;
        --clive-hp: linear-gradient(90deg, #f87171, #fda4af); --clive-mp: linear-gradient(90deg, #38bdf8, #bae6fd);
        --clive-skin: linear-gradient(160deg, rgba(255, 255, 255, .14), transparent 30%);
        --clive-glow: 0 8px 28px rgba(3, 12, 24, .4), inset 0 1px 0 rgba(255, 255, 255, .18); --clive-blur: blur(12px);
      }
      html[data-caracal-live-theme="crt"] {
        --clive-accent: #22ff88; --clive-accent-ink: #03150a; --clive-accent-soft: rgba(34, 255, 136, .24);
        --clive-window: #060d08; --clive-window-2: #0c1a11;
        --clive-bg: #050b07; --clive-panel: rgba(5, 13, 8, .98); --clive-float: rgba(5, 13, 8, .93);
        --clive-border: rgba(34, 255, 136, .55); --clive-border-dim: rgba(34, 255, 136, .22);
        --clive-text: #c9ffdf; --clive-muted: #74b48f; --clive-gold: #f5b942;
        --clive-radius: 0px; --clive-title: ui-monospace, Consolas, "Courier New", monospace;
        --clive-hp: linear-gradient(90deg, #b67812, #f5b942); --clive-mp: linear-gradient(90deg, #0d7a42, #22ff88);
        --clive-skin: repeating-linear-gradient(0deg, rgba(34, 255, 136, .05) 0 1px, transparent 1px 3px);
        --clive-glow: 0 0 14px rgba(34, 255, 136, .16), inset 0 0 30px rgba(0, 0, 0, .5);
      }
      html:is([data-caracal-live-theme="tavern"], [data-caracal-live-theme="cyber"], [data-caracal-live-theme="glass"], [data-caracal-live-theme="crt"]) body.caracal-live-layout {
        & .clive-right > .clive-panel:not(.is-expanded), & .clive-bottom-bar, & .clive-modal-backdrop .clive-modal, & .clive-ui-settings, & .clive-graphs.is-expanded, & .clive-tooltip {
          background: var(--clive-skin), var(--clive-float); border: 1px solid var(--clive-border); border-radius: var(--clive-radius);
          box-shadow: var(--clive-glow); backdrop-filter: var(--clive-blur, none);
        }
        & .clive-modal-backdrop .clive-modal, & .clive-ui-settings, & .clive-graphs.is-expanded, & .clive-tooltip { background: var(--clive-skin), var(--clive-panel); }
        & .clive-unit-hint { background: var(--clive-panel); border-color: var(--clive-border); border-radius: var(--clive-radius); color: var(--clive-text); }
        & .clive-unit-hint .clive-detail-title { border-color: var(--clive-border-dim); color: var(--clive-accent); font-family: var(--clive-title); }
        & .clive-unit-hint .clive-detail-note { color: var(--clive-muted); }
        & .clive-graphs.is-expanded { box-shadow: 0 0 0 100vmax rgba(0, 0, 0, .72); }
        & .clive-graphs .clive-tabs { background: var(--clive-panel); }
        & .clive-ui-settings { color: var(--clive-text); }
        & :is(.clive-panel-title, .clive-section-label, .clive-tab, .clive-view-btn, .clive-ui-title, .clive-ui-head strong, .clive-guide-tab) { font-family: var(--clive-title); }
        & .clive-view-btn { color: var(--clive-text); }
        & .clive-view-btn:hover { color: var(--clive-accent); }
        & .clive-view-btn.is-active { color: var(--clive-accent-ink); border-radius: calc(var(--clive-radius) / 2); }
        & .clive-skew-fill.hp, & .clive-nearby-hpfill { background: var(--clive-hp); }
        & .clive-skew-fill.mp, & .clive-nearby-mpfill { background: var(--clive-mp); }
        & .clive-pcard-meta { color: var(--clive-gold); }
        & .clive-slot { border-radius: calc(var(--clive-radius) / 2.5); }
        & .clive-slot:not(.grade-high, .grade-rare, .grade-mythic) { border-color: var(--clive-border-dim); }
        & :is(.clive-search, .clive-stat, .clive-range-btn, .clive-icon-btn, .clive-bar, .clive-ctrl-tile) { border-radius: calc(var(--clive-radius) / 2); }
        & .clive-ctrl-tile { border-color: var(--clive-border-dim); color: var(--clive-text); }
        & .clive-collapse-btn { border: 1px solid var(--clive-border); border-right: 0; }
        & .clive-list-toggle { border-color: var(--clive-border); border-radius: calc(var(--clive-radius) / 2); }
      }
      html[data-caracal-live-theme="tavern"] body.caracal-live-layout { & .clive-tab.is-active { background: linear-gradient(180deg, #e2bf6b, #a97f30); clip-path: none; } & .clive-view-btn.is-active { background: linear-gradient(180deg, #e2bf6b, #a97f30); } }
      html[data-caracal-live-theme="cyber"] body.caracal-live-layout {
        & :is(.clive-panel-title, .clive-section-label, .clive-ui-title, .clive-ui-head strong) { text-shadow: 0 0 8px rgba(0, 240, 255, .75); }
        & .clive-tab.is-active, & .clive-view-btn.is-active, & .clive-range-btn.is-active { background: linear-gradient(90deg, #ff2a85, #00f0ff); }
        & .clive-panel { border-image: none; }
        & .clive-log-name, & .clive-pcard-server { color: #ff5fa8; }
      }
      html[data-caracal-live-theme="glass"] body.caracal-live-layout {
        & .clive-panel-head, & .clive-tabs { background: rgba(255, 255, 255, .06); }
        & .clive-slot, & .clive-bar, & .clive-stat, & .clive-search { background: rgba(8, 18, 30, .42); }
        & .clive-tab.is-active { clip-path: none; border-radius: 9px; margin: 3px; padding-block: 4px; }
      }
      html[data-caracal-live-theme="crt"] {
        & body.caracal-live-layout :is(#${OPERATIONS_DASHBOARD_ID}, .clive-ui-settings, .clive-ui-settings *), & body.caracal-live-layout #${OPERATIONS_DASHBOARD_ID} * { font-family: ui-monospace, Consolas, "Courier New", monospace; }
        & body.caracal-live-layout :is(.clive-panel-title, .clive-section-label, .clive-log-name) { text-shadow: 0 0 7px rgba(34, 255, 136, .6); }
        & body.caracal-live-layout .clive-tab.is-active { clip-path: none; }
      }
      .clive-theme-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 6px; padding: 4px 0 2px; }
      .clive-theme-pick {
        display: grid; grid-template-columns: 1fr; gap: 5px; padding: 6px 7px; border: 1px solid rgba(255, 255, 255, .2); border-radius: 5px; background: rgba(0, 0, 0, .28); color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer;
        & i { display: flex; height: 16px; border-radius: 3px; overflow: hidden; }
        & i > b { flex: 1; }
        &:hover { border-color: var(--clive-accent); }
        &.is-active { border-color: var(--clive-accent); box-shadow: 0 0 0 1px var(--clive-accent); color: var(--clive-accent); font-weight: 700; }
      }
      body.caracal-live-layout {
        & .clive-lg-card { padding: 10px 12px; border: 1px solid var(--clive-border-dim); border-radius: var(--clive-radius, 6px); background: rgba(0, 0, 0, .3); min-width: 0; & .clive-section-label { margin: 0 0 6px; } }
        & :is(.clive-lg-card, .clive-lg-list, .clive-lg-strip) .in { color: #4ade80; }
        & :is(.clive-lg-card, .clive-lg-list, .clive-lg-strip) .out { color: #f87171; }
        & .clive-lg-card .gold { color: #facc15; }
        & .clive-lg-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
        & .clive-lg-kpi {
          position: relative; display: flex; flex-direction: column; gap: 2px; overflow: hidden;
          & > span { font-size: 10px; color: var(--clive-muted); text-transform: uppercase; letter-spacing: .05em; }
          & > strong { font-size: 21px; line-height: 1.2; font-variant-numeric: tabular-nums; }
          & > small { font-size: 11px; color: var(--clive-muted); min-height: 14px; }
        }
        & .clive-lg-spark { position: absolute; right: 8px; top: 10px; width: 42%; height: 26px; & polyline { fill: none; stroke: var(--clive-accent); stroke-width: 1.5; vector-effect: non-scaling-stroke; } }
        & .clive-lg-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 4px; & .clive-section-label { flex: 1; } }
        & .clive-lg-key { font-size: 11px; color: var(--clive-muted); &::before { content: ""; display: inline-block; width: 9px; height: 9px; margin-right: 5px; border-radius: 2px; background: #22c55e; } &.is-out::before { background: #ef4444; } &.is-net::before { height: 3px; vertical-align: middle; background: var(--clive-accent); } }
        & .clive-lg-key.is-in, & .clive-lg-key.is-out { color: var(--clive-muted); }
        & .clive-lg-flow svg {
          display: block; width: 100%; height: 170px;
          & .in { fill: #22c55e; } & .out { fill: #ef4444; } & .axis { stroke: rgba(255, 255, 255, .28); }
          & .hover { fill: transparent; } & g:hover .hover { fill: rgba(255, 255, 255, .09); }
          & .net { fill: none; stroke: var(--clive-accent); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }
        }
        & .clive-lg-axis { display: flex; justify-content: space-between; font-size: 10px; color: var(--clive-muted); }
        & .clive-lg-pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 10px; align-items: start; }
        & .clive-lg-share { display: flex; gap: 1px; height: 9px; margin-bottom: 8px; border-radius: 5px; overflow: hidden; & i { background: #22c55e; min-width: 2px; } &.out i { background: #ef4444; } }
        & .clive-lg-bar { width: 100%; border: 0; text-align: left; cursor: pointer; & i.in { background: #22c55e; } & i.out { background: #ef4444; } &:hover { outline: 1px solid var(--clive-border); } }
        & .clive-lg-more { width: 100%; padding: 4px; border: 0; background: none; color: var(--clive-muted); font: inherit; font-size: 11px; cursor: pointer; &:hover { color: var(--clive-accent); } }
        & .clive-lg-job { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 8px; align-items: center; padding: 5px 0; font-size: 12px; border-bottom: 1px solid rgba(255, 255, 255, .07); & small { grid-column: 1 / -1; color: var(--clive-muted); font-size: 11px; } }
        & .clive-lg-jobbars { grid-column: 1 / -1; display: grid; gap: 2px; & i { height: 5px; min-width: 2px; border-radius: 3px; background: #22c55e; } & i.out { background: #ef4444; } }
        & .clive-lg-badge { padding: 1px 7px; border: 1px solid currentColor; border-radius: 999px; font-size: 10px; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        & .clive-lg-people { display: grid; grid-template-columns: minmax(0, 1fr) repeat(3, auto); gap: 6px 14px; font-size: 12px; & > :not(:nth-child(4n + 1)) { text-align: right; } & small { color: var(--clive-muted); } & b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
        & .clive-lg-months { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 12px; }
        & .clive-lg-tools {
          display: flex; flex-wrap: wrap; gap: 5px; align-items: center;
          & .clive-range-btn { padding: 6px 9px; border: 1px solid var(--clive-border-dim); font-size: 11px; }
          & select, & input { padding: 5px 8px; border: 1px solid var(--clive-border-dim); border-radius: 4px; background: rgba(0, 0, 0, .5); color: var(--clive-text); font: inherit; font-size: 12px; }
          & option { background: #14161c; color: #fff; } & input { flex: 1; min-width: 150px; }
        }
        & .clive-lg-gap { width: 12px; }
        & .clive-modal .clive-tab { white-space: nowrap; }
        & .clive-lg-strip { display: flex; flex-wrap: wrap; gap: 4px 18px; padding: 6px 10px; border-left: 3px solid var(--clive-accent); background: rgba(0, 0, 0, .3); font-size: 12px; font-variant-numeric: tabular-nums; }
        & .clive-lg-list { flex: 1; min-height: 160px; overflow: auto; border: 1px solid var(--clive-border-dim); border-radius: var(--clive-radius, 6px); background: rgba(0, 0, 0, .3); scrollbar-width: thin; scrollbar-gutter: stable; }
        & .clive-lg-row {
          display: grid; grid-template-columns: 62px minmax(70px, 110px) minmax(80px, 130px) 24px minmax(0, 1fr) 96px 60px; gap: 8px; align-items: center; width: 100%; box-sizing: border-box; min-height: 28px; padding: 2px 8px;
          border: 0; border-bottom: 1px solid rgba(255, 255, 255, .06); background: none; color: var(--clive-text); font: inherit; font-size: 12px; text-align: left;
          & time, & small { color: var(--clive-muted); font-variant-numeric: tabular-nums; } & small, & strong { text-align: right; font-size: 12px; } & b, & .clive-lg-what { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          &.is-batch { cursor: pointer; &:hover { background: rgba(255, 255, 255, .06); } } &.is-inside { background: rgba(255, 255, 255, .035); }
        }
        & .clive-lg-heads { min-height: 0; padding-right: 20px; margin-bottom: -8px; border: 0; color: var(--clive-muted); font-size: 11px; & button { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; } & button:nth-of-type(2) { text-align: right; } & button:hover { color: var(--clive-accent); } & small { font-size: 11px; } }
        & .clive-lg-icon { display: grid; place-items: center; width: 24px; height: 24px; overflow: hidden; }
        & .clive-lg-day { position: sticky; top: 0; z-index: 1; padding: 4px 8px; background: var(--clive-panel); color: var(--clive-accent); font-size: 10px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
        & .clive-lg-none { padding: 10px; }
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="ledger"] {
        & .clive-modal { border: 1px solid rgba(148, 163, 196, .32); border-radius: 14px; background: var(--clive-window, #10131b); box-shadow: 0 24px 70px rgba(0, 0, 0, .62); }
        & .clive-modal, & .clive-modal * { font-family: Inter, system-ui, "Segoe UI", sans-serif; }
        & .clive-panel-head { padding: 13px 16px; border-bottom: 1px solid rgba(148, 163, 196, .2); background: none; }
        & .clive-panel-title { color: var(--clive-text); font-size: 17px; font-weight: 700; letter-spacing: .01em; text-transform: uppercase; }
        & .clive-modal-body { gap: 11px !important; padding: 14px 16px !important; font-size: 13px; }
        & .clive-section-label { color: var(--clive-text); font: 600 13px/1.3 Inter, system-ui, "Segoe UI", sans-serif; letter-spacing: .02em; text-shadow: none; &.in { color: #34d399; } &.out { color: #f87171; } }
        & .in { color: #34d399; } & .out { color: #f87171; }
        & .clive-lg-card { padding: 12px 14px; border: 1px solid rgba(148, 163, 196, .2); border-radius: 9px; background: var(--clive-window-2, #181c28); }
        & .clive-lg-seg {
          display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border: 1px solid rgba(148, 163, 196, .22); border-radius: 8px; background: rgba(148, 163, 196, .08);
          & > button { padding: 6px 10px; border: 0; border-radius: 6px; background: none; clip-path: none; transform: none; color: var(--clive-muted); font-size: 12.5px; font-weight: 600; line-height: 1.25; letter-spacing: 0; cursor: pointer; }
          & > .clive-tab { text-transform: uppercase; } & > button:hover { color: var(--clive-text); }
          & > button.is-active { background: var(--clive-accent); color: var(--clive-accent-ink); }
        }
        & .clive-lg-kpi { gap: 3px; & > span { font-size: 12.5px; letter-spacing: .01em; } & > strong { font-size: 21px; font-weight: 700; } & > small { font-size: 12.5px; } &:has(.clive-lg-spark) > small:not(:empty) { align-self: flex-start; padding: 2px 8px; border-radius: 5px; background: rgba(34, 197, 94, .2); color: #5fe39a; } }
        & .clive-lg-spark { top: 22px; height: 28px; width: 34%; & polyline { stroke: #34d399; } }
        & .clive-lg-key { font-size: 12.5px; &::before { width: 9px; height: 9px; border-radius: 50%; background: #34d399; } &.is-out::before { background: #f87171; } &.is-net::before { width: 9px; height: 9px; vertical-align: baseline; background: var(--clive-accent); } }
        & .clive-lg-plot { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 5px 8px; & > svg { height: 150px; } & > .clive-lg-axis { grid-column: 2; font-size: 11.5px; } }
        & .clive-lg-scale { display: flex; flex-direction: column; justify-content: space-between; padding: 3px 0; color: var(--clive-muted); font-size: 11.5px; line-height: 1; text-align: right; }
        & .clive-lg-flow svg { & .in { fill: #34d399; } & .out { fill: #f87171; } & .grid { stroke: rgba(148, 163, 196, .16); stroke-dasharray: 4 4; } }
        & .clive-lg-share { gap: 2px; height: 9px; margin: 3px 0 10px; border-radius: 99px; }
        & .clive-lg-bar { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.2fr) minmax(96px, auto); gap: 12px; align-items: center; padding: 4px 0; background: none; color: var(--clive-text); font-size: 13px; &:hover { outline: 0; & .clive-lg-name { color: var(--clive-accent); } } }
        & .clive-lg-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        & .clive-lg-track { height: 8px; border-radius: 99px; background: rgba(148, 163, 196, .18); overflow: hidden; & i { display: block; height: 100%; border-radius: 99px; } & i.in { background: #34d399; } & i.out { background: #f87171; } }
        & .clive-lg-amount { text-align: right; font-variant-numeric: tabular-nums; & small { color: var(--clive-muted); font-size: 12px; } }
        & .clive-lg-more { padding: 7px 4px 0; font-size: 12.5px; }
        & .clive-lg-job { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) auto; gap: 4px 14px; padding: 9px 0; font-size: 13px; & b { font-weight: 500; } & small { font-size: 12.5px; } }
        & .clive-lg-jobbars { grid-column: auto; grid-template-columns: 1fr 1fr; gap: 1px; & > span { display: flex; height: 8px; background: rgba(148, 163, 196, .18); overflow: hidden; border-radius: 0 99px 99px 0; &:first-child { justify-content: flex-end; border-radius: 99px 0 0 99px; } } & i { height: 100%; min-width: 0; border-radius: 0; background: #34d399; } & i.out { background: #f87171; } }
        & .clive-lg-badge { justify-self: start; padding: 2px 8px; border: 1px solid rgba(52, 211, 153, .5); border-radius: 5px; background: rgba(52, 211, 153, .17); font-size: 12px; max-width: 100%; box-sizing: border-box; &.out { border-color: rgba(248, 113, 113, .5); background: rgba(248, 113, 113, .17); } &.batch { border-color: rgba(251, 191, 59, .6); background: rgba(251, 191, 59, .17); color: #fbc75a; } }
        & .clive-lg-people { gap: 7px 16px; font-size: 13px; & small { font-size: 12.5px; } }
        & .clive-lg-face { display: flex; align-items: center; gap: 8px; font-weight: 500; & .caracal-party-portrait { width: 24px !important; height: 24px !important; margin: 0 !important; background: none !important; border: 0 !important; } }
        & .clive-lg-filter { display: grid; gap: 11px; }
        & .clive-lg-filter > .clive-lg-tools:first-child { align-items: flex-end; gap: 9px 14px; padding-bottom: 11px; border-bottom: 1px solid rgba(148, 163, 196, .14); }
        & .clive-lg-field { display: grid; gap: 5px; & > small { color: var(--clive-muted); font-size: 12.5px; } }
        & .clive-lg-tools {
          gap: 7px; & .clive-range-btn { padding: 7px 10px; border: 1px solid rgba(148, 163, 196, .25); border-radius: 7px; background: rgba(148, 163, 196, .07); color: var(--clive-text); font-size: 12.5px; font-weight: 500; }
          & .clive-lg-tools .clive-range-btn.is-active { border-color: rgba(148, 163, 196, .5); background: rgba(148, 163, 196, .28); color: #fff; }
          & .clive-lg-seg .clive-range-btn { padding: 5px 10px; border: 0; background: none; } & .clive-lg-seg .clive-range-btn.is-active { background: var(--clive-accent); color: var(--clive-accent-ink); font-weight: 700; }
          & select, & input { padding: 8px 10px; border: 1px solid rgba(148, 163, 196, .28); border-radius: 7px; background: rgba(5, 7, 12, .45); font-size: 13px; }
        }
        & .clive-lg-switch { display: inline-flex; align-items: center; gap: 8px; margin-right: 10px; padding: 0; border: 0; background: none; color: var(--clive-text); font-size: 13px; cursor: pointer; & i { position: relative; width: 32px; height: 18px; border-radius: 99px; background: #3b4256; &::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #aab2c5; } } &.is-active i { background: #22c07a; &::after { left: 16px; background: #fff; } } }
        & .clive-lg-save { margin-left: auto; }
        & .clive-lg-strip { gap: 4px 6px; padding: 9px 13px; border: 0; border-radius: 7px; background: rgba(148, 163, 196, .1); color: #c6cddc; font-size: 13px; }
        & .clive-lg-tablebox { flex: 1; min-height: 200px; display: flex; flex-direction: column; overflow: hidden; border: 1px solid rgba(148, 163, 196, .2); border-radius: 9px; background: var(--clive-window-2, #181c28); }
        & .clive-lg-list { border: 0; border-radius: 0; background: none; }
        & .clive-lg-row { grid-template-columns: 78px minmax(80px, 128px) minmax(100px, 158px) 26px minmax(0, 1fr) 96px 62px; min-height: 31px; padding: 3px 12px; font-size: 13px; & small, & strong { font-size: 13px; font-weight: 500; }
          & b { color: var(--who, inherit); font-weight: 500; &:not(:empty)::before { content: ""; display: inline-block; width: 7px; height: 7px; margin-right: 7px; border-radius: 50%; background: currentColor; vertical-align: 1px; } }
          &.is-batch { background: rgba(148, 163, 196, .1); } &.is-inside { position: relative; background: none; &::before { content: ""; position: absolute; left: 20px; top: 0; width: 12px; height: 50%; border-left: 1px solid rgba(148, 163, 196, .4); border-bottom: 1px solid rgba(148, 163, 196, .4); } & time { visibility: hidden; } } }
        & .clive-lg-heads { margin: 0; min-height: 34px; padding-right: 26px; border-bottom: 1px solid rgba(148, 163, 196, .2); background: rgba(148, 163, 196, .08); font-size: 12px; letter-spacing: .03em; text-transform: uppercase; & small { font-size: 12px; } & button { text-transform: uppercase; } }
        & .clive-lg-day { padding: 6px 12px; background: var(--clive-window-2, #181c28); color: var(--clive-muted); font-size: 12px; font-weight: 600; }
      }
      body.caracal-live-layout .clive-modal-backdrop :is(.clive-modal-body, .clive-lg-list) { scrollbar-width: thin; scrollbar-color: #4a5268 transparent; }
      html[data-caracal-live-theme="cyber"] body.caracal-live-layout {
        & .clive-modal-backdrop:is([data-modal="ledger"], [data-modal="controls"]) .clive-modal { border: 1px solid transparent; border-radius: 10px; background: linear-gradient(#0f0d22, #0f0d22) padding-box, linear-gradient(135deg, #00f0ff, #7a3cff 45%, #ff2a85) border-box; box-shadow: 0 0 24px rgba(0, 240, 255, .2); }
      }
      .clive-effect {
        --tone:#76e6a5; display:inline-grid; place-items:center; position:relative;
        flex:none; width:24px; height:24px; border-radius:50%; cursor:help;
        background:conic-gradient(var(--tone) var(--remaining),#373946 0); box-shadow:0 0 0 1px #070910;
      }
      .clive-effect.harmful { --tone:#ff656d; }
      .clive-effect:hover { outline:2px solid white; }
      .clive-effect-face { display:grid; place-content:center; width:20px; height:20px; overflow:hidden; border-radius:50%; background:#161928; color:white; font:bold 10px monospace; pointer-events:none; }
      .clive-effect-face > * { transform:scale(.83); image-rendering:pixelated; }
      .clive-effect-face img { max-width:none; }
      .clive-effect b { position:absolute; right:-3px; bottom:-3px; color:white; font:bold 11px monospace; text-shadow:1px 1px 2px black; }
      .clive-unit-hint { display:none; }
      body.caracal-live-layout .clive-unit-hint {
        display:grid; gap:5px; position:fixed; z-index:2147483646; pointer-events:none;
        width:min(264px,95vw); max-height:96vh; overflow:hidden; box-sizing:border-box;
        padding:12px 14px; background:#111522fa; border:1px solid #56627b; border-radius:9px;
        color:#c9d4e8; font:14px/1.25 system-ui; box-shadow:0 6px 25px #0009;
      }
      .clive-detail-title,.clive-detail-line { display:flex; align-items:center; gap:7px; }
      .clive-detail-title { font-weight:750; color:#fff; font-size:16px; border-bottom:1px solid #394355; padding-bottom:6px; }
      .clive-detail-line strong { color:#fff; margin-left:auto; font-variant-numeric:tabular-nums; }
      .clive-detail-note { font-size:12px; color:#a9bad2; margin-top:4px; }
      .clive-set-icons { display:flex; flex-wrap:wrap; gap:3px; margin:5px 0; }
      .clive-set-icon,.clive-guide-icon {
        display:grid; place-content:center; width:24px; height:24px; overflow:hidden;
        border:1px solid #485064; background:#090c12; border-radius:3px; image-rendering:pixelated;
      }
      .clive-set-icon { position:relative; opacity:.7; }
      .clive-set-icon.is-equipped { opacity:1; border-color:#64ffac; box-shadow:0 0 4px #64ffac80; }
      .clive-set-icon.is-equipped::after {
        content:"✓"; position:absolute; bottom:0; right:0; color:#062619; background:#64ffac;
        border-radius:3px 0 0; font:bold 10px/11px system-ui;
      }
      .clive-item-guide {
        width:min(940px,94vw); max-height:86vh; padding:0; background:#10141e; color:#edf2ff;
        border:1px solid #49536d; border-radius:10px; font:13px/1.4 system-ui; overscroll-behavior:contain;
      }
      .clive-item-guide::backdrop { background:#050711ab; }
      .clive-guide-header {
        position:sticky; top:0; z-index:1; display:flex; align-items:center; justify-content:space-between;
        padding:10px 14px; background:#1e2536; font-size:16px;
      }
      .clive-guide-header button { color:white; background:#303c55; border:1px solid #52617d; border-radius:5px; padding:5px 12px; cursor:pointer; }
      .clive-guide-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(195px,100%),1fr)); gap:8px; padding:12px; }
      body.caracal-live-layout .clive-tooltip.clive-version {
        position:static; pointer-events:auto; min-width:0; max-width:none; z-index:auto; box-shadow:none;
        border-color:#37435b; background:#171e2c; display:flex; flex-direction:column; gap:3px;
      }
      .clive-version .clive-guide-icon { margin-bottom:3px; }
      body.caracal-live-layout .clive-version.is-current { border-color:#6fe3ac; background:#112b29; }
      .clive-version-location { margin-top:auto; padding-top:6px; color:#8be2bd; }
      .clive-version-location.is-missing { color:#98a3b5; }
      .clive-guide-set { padding:0 14px 14px; }
      .clive-slot[role=button] { cursor:pointer; }
      body.caracal-live-layout .clive-slot { user-select:none; }
      body.caracal-live-layout .clive-slot.is-gear-target { outline:2px dashed var(--clive-accent); outline-offset:-2px; }
      body.caracal-live-layout .clive-slot.is-gear-over { outline:2px solid var(--clive-accent); outline-offset:-2px; }
      body.caracal-live-layout .clive-slot.is-gear-ghost { position:fixed; z-index:2147483600; pointer-events:none; opacity:.85; margin:0; }
      body.caracal-live-layout .clive-slot.is-gear-pending { opacity:.45; }
      body.caracal-live-layout .clive-item-heading {
        border-top:1px solid #ffffff30; margin:5px 0 2px; padding-top:4px;
        font-size:12px; font-weight:750; color:#ffcd80;
      }
      body.caracal-live-layout .clive-item-note { color:#c4cede; overflow-wrap:anywhere; }
      body.caracal-live-layout .clive-set-tier { color:#c4cede; padding:2px 0; }
      body.caracal-live-layout .clive-set-tier > :first-child { white-space:nowrap; }
      body.caracal-live-layout .clive-set-tier > :last-child { text-align:right; }
      body.caracal-live-layout .clive-set-tier.is-active { color:#78f2ad; }
      body.caracal-live-layout .clive-tooltip-title {
        font-weight: 800; font-size: 12px; color: #ffffff; margin-bottom: 4px;
      }
      body.caracal-live-layout .clive-tooltip-stat {
        display: flex; justify-content: space-between; gap: 10px;
        font-size: 10px; font-weight: 600;
      }
      body.caracal-live-layout .clive-modal-backdrop:is([data-modal="tracker"], [data-modal="ledger"]) {
        display: block;
        background: transparent;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        pointer-events: none;
      }
      body.caracal-live-layout .clive-modal-backdrop:is([data-modal="tracker"], [data-modal="ledger"]) .clive-modal {
        position: fixed;
        top: 6vh;
        left: 50%;
        transform: translateX(-50%);
        width: min(1180px, calc(100vw - 32px));
        height: min(88vh, 920px);
        min-width: 380px;
        min-height: 260px;
        max-width: 98vw;
        max-height: 96vh;
        resize: both;
        overflow: hidden;
        pointer-events: auto;
        box-shadow: 0 12px 42px rgba(0, 0, 0, .72);
      }
      body.caracal-live-layout .clive-modal-backdrop:is([data-modal="tracker"], [data-modal="ledger"]) .clive-panel-head {
        cursor: move;
        user-select: none;
      }
      body.caracal-live-layout .clive-modal-body .caracal-ops-tracker-panel {
        border: 0;
        padding: 0;
        background: transparent;
        box-shadow: none;
      }
      body.caracal-live-layout .clive-modal-body .caracal-ops-tracker-heading > .caracal-ops-section-title {
        display: none;
      }
      body.caracal-live-layout .clive-modal-body .caracal-ops-tracker-grid {
        max-height: none;
        overflow: visible;
      }
      body.caracal-live-layout .clive-m-hero {
        margin: 6px 0 10px;
        padding: 9px 10px;
        border: 1px solid #35768b;
        border-radius: 6px;
        background: linear-gradient(180deg, rgba(20, 44, 58, .55), rgba(11, 16, 24, .75));
      }
      body.caracal-live-layout .clive-m-hero-head {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        font: 800 9px/1 ui-sans-serif, system-ui, sans-serif;
        letter-spacing: .09em; text-transform: uppercase;
        color: #7ee3f2;
      }
      body.caracal-live-layout .clive-m-live-dot {
        display: inline-block; width: 6px; height: 6px; border-radius: 50%;
        background: #45bd59; box-shadow: 0 0 6px #45bd59; margin-right: 4px;
      }
      body.caracal-live-layout .clive-m-hero-job {
        margin-top: 5px; font: 700 13px/1.2 ui-sans-serif, system-ui, sans-serif;
        color: var(--clive-text);
      }
      body.caracal-live-layout .clive-m-hero-step {
        margin-top: 2px; font: 400 10.5px/1.3 ui-sans-serif, system-ui, sans-serif;
        color: #b7c6d4;
      }
      body.caracal-live-layout .clive-m-hero-time {
        margin-top: 5px; font: 400 9.5px/1.2 ui-monospace, SFMono-Regular, Consolas, monospace;
        color: var(--clive-muted);
      }
      body.caracal-live-layout .clive-m-subhead {
        margin: 9px 0 4px;
        font: 700 9.5px/1 ui-sans-serif, system-ui, sans-serif;
        letter-spacing: .06em; text-transform: uppercase;
        color: #6bc6db;
      }
      body.caracal-live-layout .clive-m-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 5px;
      }
      body.caracal-live-layout .clive-m-card {
        padding: 6px 8px;
        border: 1px solid var(--clive-border-dim);
        border-radius: 5px;
        background: rgba(8, 12, 20, .62);
        text-align: left;
      }
      body.caracal-live-layout .clive-m-card-label {
        font: 700 8.5px/1.1 ui-sans-serif, system-ui, sans-serif;
        letter-spacing: .06em; text-transform: uppercase;
        color: var(--clive-muted);
      }
      body.caracal-live-layout .clive-m-card-val {
        margin-top: 3px; font: 700 12px/1.15 ui-sans-serif, system-ui, sans-serif;
        color: var(--clive-text);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      body.caracal-live-layout .clive-m-card-sub {
        margin-top: 2px; font: 400 9.5px/1.15 ui-sans-serif, system-ui, sans-serif;
        color: var(--clive-muted);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      body.caracal-live-layout .clive-m-card-sub.is-pos { color: #62d985; }
      body.caracal-live-layout .clive-m-card-sub.is-neg { color: #ff8a8a; }
      body.caracal-live-layout .clive-modal-backdrop {
        position: fixed; inset: 0; z-index: 50;
        background: rgba(0, 0, 0, .68);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center;
      }
      body.caracal-live-layout .clive-modal {
        box-sizing: border-box;
        width: min(920px, 92vw); height: min(78vh, 680px);
        background: var(--clive-panel);
        border: 1px solid var(--clive-border);
        border-radius: 10px;
        display: flex; flex-direction: column; overflow: hidden;
        box-shadow: 0 22px 60px rgba(0, 0, 0, .78), 0 0 0 1px rgba(255, 255, 255, .04) inset;
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-modal {
        width: min(860px, 94vw);
        background: linear-gradient(180deg, rgba(20, 22, 30, .97), rgba(11, 13, 19, .98));
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-panel-head {
        padding: 12px 16px;
        border-bottom: 1px solid var(--clive-border-dim);
        background: rgba(255, 255, 255, .025);
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-panel-title {
        font-size: 13px;
        letter-spacing: .09em;
      }
      body.caracal-live-layout .clive-modal-body {
        flex: 1; min-height: 0; overflow-y: auto; padding: 12px 16px;
        font: 11px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-modal-body {
        padding: 14px 16px 18px;
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-section-label {
        display: flex; align-items: center; gap: 8px;
        font-size: 10px; font-weight: 800; letter-spacing: .12em;
        color: var(--clive-accent);
        opacity: .92;
        margin: 14px 0 8px !important;
        padding-bottom: 5px;
        border-bottom: 1px solid var(--clive-border-dim);
      }
      body.caracal-live-layout .clive-modal-backdrop[data-modal="controls"] .clive-section-label:first-child {
        margin-top: 0 !important;
      }
      body.caracal-live-layout .clive-ctrl-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(154px, 1fr));
        gap: 8px; margin-bottom: 6px;
      }
      body.caracal-live-layout .clive-ctrl-tile {
        display: flex; align-items: center; gap: 9px;
        padding: 9px 12px;
        border: 1px solid var(--clive-border-dim);
        border-radius: 6px;
        background: linear-gradient(180deg, rgba(255, 255, 255, .045), rgba(0, 0, 0, .38));
        color: var(--clive-text);
        font: 700 11.5px/1.25 ui-sans-serif, system-ui, sans-serif;
        cursor: pointer; text-align: left;
        transition: border-color .14s ease, background .14s ease, color .14s ease, transform .12s ease, box-shadow .14s ease;
      }
      body.caracal-live-layout .clive-ctrl-tile > span:first-child {
        display: inline-flex; align-items: center; justify-content: center;
        width: 18px; flex: 0 0 18px; font-size: 13px;
      }
      body.caracal-live-layout .clive-ctrl-tile:hover:not(:disabled) {
        border-color: var(--clive-accent);
        color: var(--clive-accent);
        background: linear-gradient(180deg, rgba(255, 255, 255, .08), rgba(0, 0, 0, .32));
        box-shadow: 0 4px 12px rgba(0, 0, 0, .38);
        transform: translateY(-1px);
      }
      body.caracal-live-layout .clive-ctrl-tile:active:not(:disabled) {
        transform: translateY(0);
      }
      body.caracal-live-layout .clive-ctrl-tile:disabled {
        opacity: .42; cursor: not-allowed;
        background: rgba(0, 0, 0, .28);
      }
      body.caracal-live-layout .clive-char-ctrl-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 9px 12px;
        border: 1px solid var(--clive-border-dim);
        border-radius: 7px;
        background: linear-gradient(180deg, rgba(255, 255, 255, .04), rgba(0, 0, 0, .34));
        margin-bottom: 6px;
        font-family: ui-sans-serif, system-ui, sans-serif;
        transition: border-color .14s ease, background .14s ease;
      }
      body.caracal-live-layout .clive-char-ctrl-row:hover {
        border-color: var(--clive-border);
        background: linear-gradient(180deg, rgba(255, 255, 255, .065), rgba(0, 0, 0, .36));
      }
      body.caracal-live-layout .clive-char-ctrl-row[data-order-name] { cursor: grab; user-select: none; }
      body.caracal-live-layout .clive-char-ctrl-row.is-dragged { cursor: grabbing; border-color: var(--clive-accent); opacity: .75; }
      body.caracal-live-layout .clive-row-grip { display: inline-block; padding: 4px 8px 4px 0; opacity: .5; touch-action: none; }
      body.caracal-live-layout .clive-char-ctrl-row strong {
        font-size: 12.5px; letter-spacing: .01em;
      }
      body.caracal-live-layout .clive-char-ctrl-row .clive-ctrl-tile {
        width: 32px; height: 28px; padding: 0 !important;
        min-width: 32px !important;
        justify-content: center;
        border-radius: 5px;
        font-size: 12px;
      }
      body.caracal-live-layout .clive-char-ctrl-row .clive-ctrl-tile[aria-label^="Stop"]:hover:not(:disabled) {
        border-color: #f87171;
        color: #fca5a5;
        background: rgba(127, 29, 29, .45);
      }

      @media (max-width: 740px) {
        body.caracal-monitor-page .botUIContainer { grid-template-columns: minmax(0, 1fr) !important; }
        body.caracal-monitor-page .botUIContainer > :is(.box, .caracal-character-activity) {
          grid-column: 1 !important; grid-row: auto !important; min-width: 0 !important;
        }
        body.caracal-detailed-layout .caracal-det-topbar,
        body.caracal-detailed-layout .caracal-det-topbar-right {
          flex-wrap: wrap; gap: 6px; height: auto; padding: 6px 8px; min-width: 0;
        }
      }
      @media (max-width: 900px) {
        body.caracal-detailed-layout .caracal-det-shell { flex-direction: column; }
        body.caracal-detailed-layout .caracal-det-sidebar { width: auto; flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid #232833; }
        body.caracal-live-layout .clive-right { width: min(320px, 92vw); }
        body.caracal-live-layout .clive-left-stack { width: calc(100vw - 20px); bottom: 52px; }
      }

      body.caracal-monitor-page #${OPERATIONS_DASHBOARD_ID} {
        box-sizing: border-box;
        width: min(1840px, calc(100vw - 28px));
        margin: 0 auto 18px;
        color: #e7eef3;
        font-family: system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-ops-header {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
        padding: 0 2px 11px;
        border-bottom: 1px solid rgba(94, 132, 151, .32);
      }
      body.caracal-monitor-page .caracal-ops-heading {
        min-width: 150px;
        flex: 0 1 auto;
      }
      body.caracal-monitor-page .caracal-ops-header-actions {
        display: flex;
        flex: 1 1 auto;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;
      }
      body.caracal-monitor-page .caracal-ops-header-action {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-height: 32px;
        padding: 6px 7px;
        border: 1px solid #315164;
        border-radius: 9px;
        background: rgba(12, 24, 36, .8);
        color: #c9e8ed;
        cursor: pointer;
        font: 650 11px/16px system-ui, "Segoe UI", sans-serif;
        white-space: nowrap;
        transition: border-color .15s ease, background .15s ease, color .15s ease, transform .15s ease;
      }
      body.caracal-monitor-page .caracal-ops-header-action:hover,
      body.caracal-monitor-page .caracal-ops-header-action:focus-visible {
        border-color: #69d7df;
        background: #12313a;
        color: #fff;
        outline: none;
        transform: translateY(-1px);
      }
      body.caracal-monitor-page .caracal-ops-header-action:disabled,
      body.caracal-monitor-page .caracal-ops-header-action.view-only {
        border-color: #3b4650 !important;
        background: rgba(32, 39, 45, .72) !important;
        color: #7f8a91 !important;
        cursor: not-allowed;
        opacity: .72;
        transform: none;
      }
      body.caracal-monitor-page .caracal-ops-header-action.mail { border-color: #347b9c; color: #9cddf5; }
      body.caracal-monitor-page .caracal-ops-header-action.catalog { border-color: #2b95a5; color: #78e7ef; }
      body.caracal-monitor-page .caracal-ops-header-action.bestiary { border-color: #a74b68; color: #ff9fb8; }
      body.caracal-monitor-page .caracal-ops-header-action.skills { border-color: #7f56b4; color: #c9a9ff; }
      body.caracal-monitor-page .caracal-ops-header-action.stand { border-color: #a8791d; color: #ffd66b; }
      body.caracal-monitor-page .caracal-ops-header-action.market { border-color: #2b95a5; color: #78e7ef; }
      body.caracal-monitor-page .caracal-ops-header-action.bank { border-color: #258e72; color: #7eeac1; }
      body.caracal-monitor-page .caracal-ops-header-action.gear-tiers { border-color: #a8791d; color: #ffd66b; }
      body.caracal-monitor-page .caracal-ops-header-action.storage { border-color: #586b7c; color: #c6d5df; }
      body.caracal-monitor-page .caracal-ops-header-action.logs { border-color: #586b7c; color: #c6d5df; }
      body.caracal-monitor-page .caracal-ops-header-action.settings { border-color: #586b7c; color: #c6d5df; }
      body.caracal-monitor-page .caracal-ops-header-icon {
        display: inline-grid;
        width: 16px;
        place-items: center;
        font-size: 14px;
        line-height: 16px;
      }
      body.caracal-monitor-page .caracal-ops-account-gold {
        min-width: 108px;
        padding-left: 8px;
        border-left: 1px solid rgba(94, 132, 151, .35);
        color: #ffd34e;
        font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
        text-align: right;
        white-space: nowrap;
      }
      body.caracal-monitor-page .caracal-ops-account-gold-main {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 5px;
        font-size: 13px;
        font-weight: 800;
      }
      body.caracal-monitor-page .caracal-ops-account-gold-total {
        margin-top: 2px;
        color: #e7bd40;
        font-size: 10px;
      }
      body.caracal-monitor-page .caracal-ops-eyebrow,
      body.caracal-monitor-page .caracal-ops-section-title,
      body.caracal-monitor-page .caracal-ops-label {
        color: #69d7df;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: .13em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-title {
        margin: 0;
        color: #f5f8fa;
        font-size: clamp(24px, 3vw, 42px);
        font-weight: 750;
        letter-spacing: -.035em;
        line-height: 1.05;
      }
      body.caracal-monitor-page .caracal-ops-subtitle,
      body.caracal-monitor-page .caracal-ops-muted {
        color: var(--clive-muted, #8fa5b3);
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-uptime {
        min-width: 130px;
        text-align: right;
      }
      body.caracal-monitor-page .caracal-ops-uptime-value {
        margin-top: 4px;
        color: #f5f8fa;
        font-size: 20px;
        font-weight: 750;
      }
      body.caracal-monitor-page .caracal-ops-summary-grid,
      body.caracal-monitor-page .caracal-ops-character-grid,
      body.caracal-monitor-page .caracal-ops-metric-grid {
        display: grid;
        gap: 12px;
      }
      body.caracal-monitor-page .caracal-ops-summary-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
        margin: 16px 0 22px;
      }
      body.caracal-monitor-page .caracal-ops-summary-card,
      body.caracal-monitor-page .caracal-ops-panel,
      body.caracal-monitor-page .caracal-ops-character {
        box-sizing: border-box;
        border: 1px solid #2c4355;
        border-radius: 10px;
        background: linear-gradient(180deg, #111d2b 0%, #0c1520 100%);
        box-shadow: 0 8px 24px rgba(0, 0, 0, .22);
      }
      body.caracal-monitor-page .caracal-ops-summary-card {
        min-height: 78px;
        padding: 13px 15px;
      }
      body.caracal-monitor-page .caracal-ops-summary-value {
        margin-top: 5px;
        color: #f4f8fa;
        font-size: 23px;
        font-weight: 750;
        line-height: 1.1;
      }
      body.caracal-monitor-page .caracal-ops-character-grid {
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      }
      body.caracal-monitor-page .caracal-ops-character {
        min-width: 0;
        padding: 13px;
      }
      body.caracal-monitor-page .caracal-ops-character-head {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      body.caracal-monitor-page .caracal-ops-avatar {
        display: grid;
        flex: 0 0 54px;
        width: 54px;
        height: 58px;
        place-items: center;
        overflow: hidden;
        border: 1px solid #2c6a78;
        border-radius: 8px;
        background: #08131b;
        color: #a6bfca;
        font-size: 17px;
        font-weight: 750;
      }
      body.caracal-monitor-page .caracal-ops-avatar img,
      body.caracal-monitor-page .caracal-ops-avatar canvas,
      body.caracal-monitor-page .caracal-ops-avatar svg {
        max-width: 100%;
        max-height: 100%;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-identity {
        min-width: 0;
        flex: 1 1 auto;
      }
      body.caracal-monitor-page .caracal-ops-name {
        color: #f4f8fa;
        font-size: 19px;
        font-weight: 750;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-role {
        margin-top: 2px;
        color: #8fa5b3;
        font-size: 11px;
        letter-spacing: .05em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-state {
        flex: 0 0 auto;
        padding: 4px 7px;
        border: 1px solid rgba(57, 217, 138, .45);
        border-radius: 999px;
        color: #7ce8ae;
        font-size: 10px;
        font-weight: 750;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-progress {
        margin-top: 13px;
      }
      body.caracal-monitor-page .caracal-ops-progress-head {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        color: #9db3bf;
        font-size: 11px;
      }
      body.caracal-monitor-page .caracal-ops-progress-head strong {
        color: #e7eef3;
        font-weight: 650;
      }
      body.caracal-monitor-page .caracal-ops-track {
        height: 7px;
        margin-top: 5px;
        overflow: hidden;
        border-radius: 99px;
        background: #09111a;
      }
      body.caracal-monitor-page .caracal-ops-fill {
        height: 100%;
        border-radius: inherit;
      }
      body.caracal-monitor-page .caracal-ops-fill.xp {
        background: linear-gradient(90deg, #237fa6, #8c59d8);
      }
      body.caracal-monitor-page .caracal-ops-fill.hp {
        background: #32b878;
      }
      body.caracal-monitor-page .caracal-ops-fill.mp {
        background: #2499bf;
      }
      body.caracal-monitor-page .caracal-ops-hpmp {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-top: 10px;
      }
      body.caracal-monitor-page .caracal-ops-metric-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        margin-top: 12px;
      }
      body.caracal-monitor-page .caracal-ops-metric {
        min-width: 0;
        padding: 9px 10px;
        border: 1px solid rgba(101, 137, 156, .27);
        border-radius: 7px;
        background: rgba(8, 15, 24, .45);
      }
      body.caracal-monitor-page .caracal-ops-metric-value {
        margin-top: 3px;
        color: #edf4f7;
        font-size: 14px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-location {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid rgba(101, 137, 156, .3);
        color: #9db3bf;
        font-size: 11px;
      }
      body.caracal-monitor-page .caracal-ops-location strong {
        color: #f06b78;
        text-align: right;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-map {
        margin-top: 12px;
        overflow: hidden;
        border: 1px solid rgba(101, 137, 156, .3);
        border-radius: 7px;
        background: #07101a;
      }
      body.caracal-monitor-page .caracal-ops-map img {
        display: block;
        width: 100%;
        height: auto;
        max-height: 150px;
        object-fit: contain;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-items {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid rgba(101, 137, 156, .3);
      }
      body.caracal-monitor-page .caracal-ops-item-list {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 6px;
      }
      body.caracal-monitor-page .caracal-ops-item {
        max-width: 100%;
        padding: 4px 6px;
        border: 1px solid rgba(101, 137, 156, .32);
        border-radius: 5px;
        background: rgba(8, 15, 24, .56);
        color: #d5e1e6;
        font-size: 10px;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-bottom-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 16px;
        margin-top: 22px;
      }
      body.caracal-monitor-page .caracal-ops-party-details {
        grid-column: 1 / -1;
      }
      body.caracal-monitor-page .caracal-ops-graphs-panel {
        grid-column: 1 / -1;
      }
      body.caracal-monitor-page .caracal-ops-party-row {
        display: grid;
        grid-template-columns: minmax(180px, .75fr) minmax(0, 2.25fr);
        gap: 16px;
        padding: 12px 0;
        border-bottom: 1px solid rgba(101, 137, 156, .22);
      }
      body.caracal-monitor-page .caracal-ops-party-row:last-child {
        border-bottom: 0;
        padding-bottom: 0;
      }
      body.caracal-monitor-page .caracal-ops-party-identity {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        min-width: 0;
      }
      body.caracal-monitor-page .caracal-ops-party-avatar {
        display: grid;
        flex: 0 0 54px;
        place-items: center;
        width: 54px;
        height: 64px;
        overflow: hidden;
        border: 1px solid #2c8190;
        border-radius: 7px;
        background: #06121a;
      }
      body.caracal-monitor-page .caracal-ops-party-avatar .caracal-party-portrait {
        width: 48px;
        height: 58px;
      }
      body.caracal-monitor-page .caracal-ops-party-avatar img {
        max-width: 48px;
        max-height: 58px;
      }
      body.caracal-monitor-page .caracal-ops-party-name {
        color: #f3f6f8;
        font-size: 15px;
        font-weight: 750;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-party-role {
        margin-top: 4px;
        color: #8fb0be;
        font-size: 11px;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-party-state {
        display: inline-block;
        margin-top: 8px;
        padding: 3px 7px;
        border: 1px solid rgba(62, 204, 150, .5);
        border-radius: 999px;
        color: #63e2a8;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-party-progress {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      body.caracal-monitor-page .caracal-ops-party-metrics {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 7px 12px;
        margin-top: 10px;
      }
      body.caracal-monitor-page .caracal-ops-party-field {
        min-width: 0;
        color: #c9d6dc;
        font-size: 11px;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-party-field strong {
        display: block;
        margin-top: 2px;
        color: #f3f6f8;
        font-size: 12px;
        font-weight: 650;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-party-footer {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        gap: 10px;
        margin-top: 10px;
        padding-top: 9px;
        border-top: 1px solid rgba(101, 137, 156, .22);
        color: #9db3bf;
        font-size: 11px;
        line-height: 1.4;
      }
      body.caracal-monitor-page .caracal-ops-party-footer strong {
        color: #f06b78;
        text-align: right;
      }
      body.caracal-monitor-page .caracal-ops-chart-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px;
        margin-top: 18px;
      }
      body.caracal-monitor-page .caracal-ops-chart {
        min-width: 0;
        padding: 15px;
        border: 2px solid rgba(101, 137, 156, .3);
        border-radius: 8px;
        background: rgba(0, 0, 0, .3);
      }
      body.caracal-monitor-page .caracal-ops-chart[data-section="gold"] { border-color: rgba(255, 215, 0, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="xp"] { border-color: rgba(135, 206, 235, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="dps"] { border-color: rgba(255, 107, 107, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="kills"] { border-color: rgba(157, 78, 221, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="items"] { border-color: rgba(0, 229, 255, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="damage"] { border-color: rgba(255, 149, 0, .3); }
      body.caracal-monitor-page .caracal-ops-chart-metric-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin: 12px 0 15px;
      }
      body.caracal-monitor-page .caracal-ops-chart-metric {
        min-width: 0;
        padding: 12px;
        border: 1px solid rgba(101, 137, 156, .3);
        border-radius: 8px;
        background: rgba(0, 0, 0, .4);
        text-align: center;
      }
      body.caracal-monitor-page .caracal-ops-chart-metric-label {
        margin-bottom: 7px;
        color: #aaa;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .05em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-chart-metric-value {
        color: #f3f6f8;
        font-size: 20px;
        font-weight: 750;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-chart[data-section="gold"] .caracal-ops-chart-metric { border-color: rgba(255, 215, 0, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="gold"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="gold"] .caracal-ops-chart-title { color: #FFD700; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="balance"] { border-color: rgba(255, 215, 0, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="balance"] .caracal-ops-chart-title { color: #FFD700; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="xp"] .caracal-ops-chart-metric { border-color: rgba(135, 206, 235, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="xp"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="xp"] .caracal-ops-chart-title { color: #87CEEB; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="dps"] .caracal-ops-chart-metric { border-color: rgba(255, 107, 107, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="dps"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="dps"] .caracal-ops-chart-title { color: #FF6B6B; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="kills"] .caracal-ops-chart-metric { border-color: rgba(157, 78, 221, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="kills"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="kills"] .caracal-ops-chart-title { color: #9D4EDD; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="items"] .caracal-ops-chart-metric { border-color: rgba(0, 229, 255, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="items"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="items"] .caracal-ops-chart-title { color: #00E5FF; }
      body.caracal-monitor-page .caracal-ops-chart[data-section="damage"] .caracal-ops-chart-metric { border-color: rgba(255, 149, 0, .3); }
      body.caracal-monitor-page .caracal-ops-chart[data-section="damage"] .caracal-ops-chart-metric-value,
      body.caracal-monitor-page .caracal-ops-chart[data-section="damage"] .caracal-ops-chart-title { color: #FF9500; }
      body.caracal-monitor-page .caracal-ops-history-panel { grid-column: 1 / -1; padding: 16px; }
      body.caracal-monitor-page .caracal-ops-history-range { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
      body.caracal-monitor-page .caracal-ops-history-range-button { padding: 6px 12px; border: 1px solid #38566a; border-radius: 999px; background: #0d1925; color: #b9d0dc; cursor: pointer; }
      body.caracal-monitor-page .caracal-ops-history-range-button.is-active { border-color: #68d391; background: #173b2b; color: #eafff0; }
      body.caracal-monitor-page .caracal-ops-history-summary { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
      body.caracal-monitor-page .caracal-ops-history-card { padding: 12px; border: 1px solid rgba(101, 137, 156, .3); border-radius: 8px; background: rgba(0, 0, 0, .24); }
      body.caracal-monitor-page .caracal-ops-history-value { display: block; margin-top: 7px; color: #68d391; font-size: 20px; }
      body.caracal-monitor-page .caracal-ops-history-loot { margin-top: 18px; }
      body.caracal-monitor-page .caracal-ops-history-subtitle { color: #f3f6f8; font-size: 15px; font-weight: 700; }
      body.caracal-monitor-page .caracal-ops-history-month { padding: 10px 0 16px; border-bottom: 1px solid rgba(101, 137, 156, .2); color: #9db3bf; }
      body.caracal-monitor-page .caracal-ops-history-month strong { color: #f0c45c; }
      body.caracal-monitor-page .caracal-ops-history-month-grid { margin-top: 10px; }
      @media (max-width: 1000px) { body.caracal-monitor-page .caracal-ops-history-summary { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
      @media (max-width: 600px) { body.caracal-monitor-page .caracal-ops-history-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } body.caracal-monitor-page .caracal-ops-history-month { flex-direction: column; gap: 4px; } }
      body.caracal-monitor-page .caracal-ops-chart-title {
        font-size: 18px;
        font-weight: 750;
        letter-spacing: .05em;
        text-align: center;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-chart-subtitle {
        min-height: 18px;
        margin-top: 5px;
        color: #8fa8b4;
        font-size: 11px;
        text-align: center;
      }
      body.caracal-monitor-page .caracal-ops-chart canvas {
        display: block;
        width: 100%;
        height: 360px;
        margin-top: 8px;
        border-radius: 8px;
        background: rgba(0, 0, 0, .3);
      }
      body.caracal-monitor-page .caracal-ops-activity-panel,
      body.caracal-monitor-page .caracal-ops-loot-panel,
      body.caracal-monitor-page .caracal-ops-bank-panel {
        grid-column: 1 / -1;
      }
      body.caracal-monitor-page .caracal-ops-activity-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 12px;
      }
      body.caracal-monitor-page .caracal-ops-activity-panel .caracal-character-activity {
        height: 100%;
      }
      body.caracal-monitor-page .caracal-ops-collection-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
        gap: 7px;
        max-height: 360px;
        overflow-y: auto;
        padding-right: 4px;
        scrollbar-color: #2c6674 #08131b;
        scrollbar-width: thin;
      }
      body.caracal-monitor-page .caracal-ops-collection-card {
        min-width: 0;
        padding: 8px;
        border: 1px solid rgba(101, 137, 156, .3);
        border-radius: 7px;
        background: rgba(8, 15, 24, .56);
      }
      body.caracal-monitor-page .caracal-ops-collection-header {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }
      body.caracal-monitor-page .caracal-ops-collection-icon {
        display: grid;
        flex: 0 0 36px;
        place-items: center;
        width: 36px;
        height: 36px;
        overflow: hidden;
        border: 1px solid rgba(101, 137, 156, .35);
        border-radius: 5px;
        background: rgba(3, 9, 15, .8);
        color: #9db3bf;
        font-size: 10px;
        font-weight: 700;
      }
      body.caracal-monitor-page .caracal-ops-collection-icon img,
      body.caracal-monitor-page .caracal-ops-collection-icon .game-sprite {
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-collection-name {
        min-width: 0;
        color: #e7eef3;
        font-size: 11px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-collection-value {
        margin-top: 4px;
        color: #f0c766;
        font-size: 13px;
        font-weight: 750;
      }
      body.caracal-monitor-page .caracal-ops-collection-meta {
        margin-top: 2px;
        color: #8fa8b4;
        font-size: 10px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-panel {
        grid-column: 1 / -1;
      }
      body.caracal-monitor-page .caracal-ops-tracker-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 8px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-toolbar {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-mode {
        min-width: 92px;
        padding: 8px 12px;
        border: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 4px;
        background: var(--clive-window-2,#181c28);
        color: var(--clive-muted,#98a1b6);
        cursor: pointer;
        font: 700 12px/1 system-ui, "Segoe UI", sans-serif;
        text-transform: capitalize;
      }
      body.caracal-monitor-page .caracal-ops-tracker-mode:hover,
      body.caracal-monitor-page .caracal-ops-tracker-mode:focus-visible,
      body.caracal-monitor-page .caracal-ops-tracker-mode.is-active {
        border-color: var(--clive-accent,#d4f84a);
        background: var(--clive-accent,#d4f84a);
        color: var(--clive-accent-ink,#12150a);
        outline: none;
      }
      body.caracal-monitor-page .caracal-ops-tracker-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
        gap: 8px;
        padding: 2px 4px 3px 0;
      }
      body.caracal-monitor-page .caracal-ops-tracker-card {
        position: relative;
        min-width: 0;
        min-height: 88px;
        padding: 10px;
        border: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 5px;
        background: var(--clive-window-2,#181c28);
        cursor: pointer;
      }
      body.caracal-monitor-page .caracal-ops-tracker-card:hover {
        border-color: var(--clive-accent,#d4f84a);
        background: color-mix(in srgb,var(--clive-accent,#d4f84a) 10%,var(--clive-window-2,#181c28));
      }
      body.caracal-monitor-page .caracal-ops-tracker-card:focus-visible {
        outline: 2px solid var(--clive-accent,#d4f84a);
        outline-offset: 2px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-modal {
        position: fixed;
        inset: 0;
        z-index: 2147482500;
        display: grid;
        place-items: center;
        padding: 18px;
        background: rgba(0, 0, 0, .72);
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-window {
        box-sizing: border-box;
        width: min(760px, calc(100vw - 36px));
        max-height: min(820px, calc(100vh - 36px));
        overflow: auto;
        padding: 14px;
        border: 2px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 9px;
        background: var(--clive-window,#10131b);
        color: var(--clive-text,#eef1f8);
        box-shadow: 0 14px 42px rgba(0, 0, 0, .78);
        font: 12px/1.45 system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 10px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-title {
        color: var(--clive-accent,#d4f84a);
        font-size: 18px;
        font-weight: 800;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-close {
        width: 30px;
        height: 30px;
        border: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 5px;
        background: var(--clive-window-2,#181c28);
        color: var(--clive-text,#eef1f8);
        cursor: pointer;
        font-size: 18px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-hero {
        display: grid;
        grid-template-columns: 92px minmax(0, 1fr);
        gap: 12px;
        align-items: start;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-sprite {
        display: grid;
        min-height: 82px;
        place-items: center;
        overflow: hidden;
        border: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 6px;
        background: rgba(5,7,12,.45);
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-sprite img,
      body.caracal-monitor-page .caracal-ops-tracker-detail-sprite .game-sprite {
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-section {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-section-title {
        margin-bottom: 6px;
        color: var(--clive-accent,#d4f84a);
        font-weight: 800;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-drop {
        min-height: 48px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-drop > div {
        margin-bottom: 3px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-drop img {
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-tracker-detail-bonuses {
        font-size: 15px;
        line-height: 1.55;
      }
      body.caracal-monitor-page .caracal-ops-tracker-bonus-threshold {
        font-weight: 700;
      }
      body.caracal-monitor-page .caracal-ops-tracker-name {
        max-width: calc(100% - 36px);
        color: var(--clive-accent,#d4f84a);
        font-size: 11px;
        font-weight: 750;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-tracker-icon {
        position: absolute;
        top: 9px;
        right: 9px;
        display: grid;
        width: 30px;
        height: 30px;
        place-items: center;
        color: var(--clive-muted,#98a1b6);
        font: 700 8px/1 system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-ops-tracker-icon img {
        display: block;
        width: 30px;
        height: 30px;
        object-fit: contain;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-tracker-stat {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin-top: 16px;
        color: var(--clive-muted,#98a1b6);
        font-size: 10px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-stat + .caracal-ops-tracker-stat {
        margin-top: 5px;
      }
      body.caracal-monitor-page .caracal-ops-tracker-stat strong {
        color: var(--clive-text,#eef1f8);
        font-size: 11px;
        font-weight: 750;
        text-align: right;
      }
      body.caracal-monitor-page .caracal-ops-tracker-empty {
        grid-column: 1 / -1;
        min-height: 116px;
        display: grid;
        place-items: center;
        padding: 18px;
        border: 1px dashed color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent);
        border-radius: 6px;
        color: #8fa5b3;
        text-align: center;
      }
      body.caracal-monitor-page .caracal-ops-bonus-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; align-items: start; padding: 2px 4px 3px 0;
      }
      body.caracal-monitor-page .caracal-ops-bonus {
        min-width: 0; padding: 12px; border: 1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent); border-radius: 8px; background: var(--clive-window-2,#181c28); color: var(--clive-text,#eef1f8); font: 12px/1.4 system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-ops-bonus.is-empty { opacity: .6; }
      body.caracal-monitor-page .caracal-ops-bonus header { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      body.caracal-monitor-page .caracal-ops-bonus header strong { font-size: 13px; }
      body.caracal-monitor-page .caracal-ops-bonus header b { color: var(--clive-accent,#d4f84a); font-size: 19px; font-variant-numeric: tabular-nums; }
      body.caracal-monitor-page .caracal-ops-bonus small { color: var(--clive-muted,#98a1b6); font-size: 11px; font-weight: 400; }
      body.caracal-monitor-page .caracal-ops-bonus-bar { height: 6px; margin: 7px 0 9px; border-radius: 99px; overflow: hidden; background: color-mix(in srgb,var(--clive-text,#eef1f8) 12%,transparent); }
      body.caracal-monitor-page .caracal-ops-bonus-bar i { display: block; height: 100%; border-radius: 99px; background: var(--clive-accent,#d4f84a); }
      body.caracal-monitor-page .caracal-ops-bonus-line { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
      body.caracal-monitor-page .caracal-ops-bonus-line span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      body.caracal-monitor-page .caracal-ops-bonus-line span:last-child { flex: none; font-variant-numeric: tabular-nums; }
      body.caracal-monitor-page .caracal-ops-bonus-line.is-next { color: var(--clive-muted,#98a1b6); }
      body.caracal-monitor-page .caracal-ops-bonus details summary { margin-top: 4px; color: var(--clive-muted,#98a1b6); cursor: pointer; }
      body.caracal-monitor-page .caracal-ops-bank-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 8px;
      }
      body.caracal-monitor-page .caracal-ops-bank-toolbar {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      body.caracal-monitor-page .caracal-ops-bank-mode {
        min-width: 52px;
        padding: 5px 8px;
        border: 1px solid #2d4356;
        border-radius: 3px;
        background: #172230;
        color: #8fa8b4;
        cursor: pointer;
        font: 700 10px/1 system-ui, "Segoe UI", sans-serif;
        text-transform: capitalize;
      }
      body.caracal-monitor-page .caracal-ops-bank-mode:hover,
      body.caracal-monitor-page .caracal-ops-bank-mode:focus-visible,
      body.caracal-monitor-page .caracal-ops-bank-mode.is-active {
        border-color: #f0c766;
        background: #24242a;
        color: #f0c766;
        outline: none;
      }
      body.caracal-monitor-page .caracal-ops-bank-tabs {
        display: grid;
        gap: 14px;
        max-height: 680px;
        overflow-y: auto;
        padding-right: 6px;
        scrollbar-color: #2c6674 #08131b;
        scrollbar-width: thin;
      }
      body.caracal-monitor-page .caracal-ops-bank-tabs.is-tab-mode {
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        align-items: start;
      }
      body.caracal-monitor-page .caracal-ops-bank-tab,
      body.caracal-monitor-page .caracal-ops-bank-group {
        padding-top: 10px;
        border-top: 1px solid rgba(101, 137, 156, .22);
      }
      body.caracal-monitor-page .caracal-ops-bank-tabs.is-tab-mode .caracal-ops-bank-tab {
        min-width: 0;
        padding: 10px;
        border: 1px solid rgba(101, 137, 156, .32);
        border-radius: 5px;
        background: rgba(8, 19, 27, .24);
      }
      body.caracal-monitor-page .caracal-ops-bank-tab:first-child,
      body.caracal-monitor-page .caracal-ops-bank-group:first-child {
        padding-top: 0;
        border-top: 0;
      }
      body.caracal-monitor-page .caracal-ops-bank-tabs.is-tab-mode .caracal-ops-bank-tab:first-child {
        padding-top: 10px;
        border-top: 1px solid rgba(101, 137, 156, .32);
      }
      body.caracal-monitor-page .caracal-ops-bank-tab-title,
      body.caracal-monitor-page .caracal-ops-bank-group-title {
        margin-bottom: 7px;
        color: #f0c766;
        font-size: 11px;
        font-weight: 750;
        letter-spacing: .08em;
        text-transform: uppercase;
      }
      body.caracal-monitor-page .caracal-ops-bank-grid {
        display: grid;
        grid-template-columns: repeat(7, 42px);
        grid-auto-rows: 42px;
        gap: 4px;
        align-content: start;
        justify-content: start;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot {
        position: relative;
        width: 42px;
        height: 42px;
        padding: 0;
        overflow: hidden;
        border: 1px solid #455467;
        border-radius: 0;
        background: #080f18;
        color: #dce7ed;
        cursor: pointer;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot:disabled {
        cursor: default;
        opacity: .62;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot:not(:disabled):hover,
      body.caracal-monitor-page .caracal-ops-bank-slot:not(:disabled):focus-visible {
        z-index: 1;
        border-color: #42d9dc;
        outline: none;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot-icon {
        display: grid;
        width: 100%;
        height: 100%;
        place-items: center;
        color: #8fa8b4;
        font: 700 8px/1 system-ui, "Segoe UI", sans-serif;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot-icon img {
        display: block;
        width: 36px;
        height: 36px;
        object-fit: contain;
        image-rendering: pixelated;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot-quantity,
      body.caracal-monitor-page .caracal-ops-bank-slot-level {
        position: absolute;
        z-index: 2;
        padding: 0 2px;
        background: rgba(0, 0, 0, .72);
        color: #f5f8fa;
        font: 700 9px/13px ui-monospace, SFMono-Regular, Consolas, monospace;
        text-shadow: 0 1px 1px #000;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot-quantity {
        right: 1px;
        bottom: 0;
      }
      body.caracal-monitor-page .caracal-ops-bank-slot-level {
        top: 0;
        left: 0;
        color: #f0c766;
      }
      body.caracal-monitor-page .caracal-ops-bank-note {
        margin: 0 0 10px;
        color: #8fa8b4;
        font-size: 11px;
      }
      body.caracal-monitor-page .caracal-ops-panel {
        min-width: 0;
        padding: 15px;
      }
      body.caracal-monitor-page .caracal-ops-section-title {
        margin-bottom: 12px;
        color: #f0c766;
        font-size: 13px;
        letter-spacing: .08em;
      }
      body.caracal-monitor-page .caracal-ops-graphs-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      body.caracal-monitor-page .caracal-ops-graphs-heading .caracal-ops-section-title {
        margin: 0;
      }
      body.caracal-monitor-page .caracal-ops-reset-button {
        flex: 0 0 auto;
        padding: 7px 10px;
        border: 1px solid rgba(240, 199, 102, .55);
        border-radius: 6px;
        background: rgba(240, 199, 102, .08);
        color: #f0c766;
        font: 700 11px system-ui, sans-serif;
        cursor: pointer;
      }
      body.caracal-monitor-page .caracal-ops-reset-button:hover:not(:disabled) {
        background: rgba(240, 199, 102, .18);
      }
      body.caracal-monitor-page .caracal-ops-reset-button:disabled {
        cursor: not-allowed;
        opacity: .55;
      }
      body.caracal-monitor-page .caracal-ops-rate-row {
        display: grid;
        grid-template-columns: 90px minmax(0, 1fr) 80px;
        align-items: center;
        gap: 9px;
        min-height: 34px;
        border-bottom: 1px solid rgba(101, 137, 156, .16);
        color: #c8d6dc;
        font-size: 11px;
      }
      body.caracal-monitor-page .caracal-ops-rate-bar {
        height: 8px;
        overflow: hidden;
        border-radius: 99px;
        background: #0a111a;
      }
      body.caracal-monitor-page .caracal-ops-rate-fill {
        height: 100%;
        min-width: 2px;
        border-radius: inherit;
        background: linear-gradient(90deg, #3ba7cd, #8062d9);
      }
      body.caracal-monitor-page .caracal-ops-rate-value {
        color: #8fe7dc;
        text-align: right;
        overflow-wrap: anywhere;
      }
      body.caracal-monitor-page .caracal-ops-activity {
        display: grid;
        gap: 6px;
      }
      body.caracal-monitor-page .caracal-ops-event {
        display: grid;
        grid-template-columns: 70px 110px minmax(0, 1fr);
        gap: 8px;
        padding: 7px 0;
        border-bottom: 1px solid rgba(101, 137, 156, .16);
        color: #c8d6dc;
        font-size: 11px;
      }
      body.caracal-monitor-page .caracal-ops-event-time,
      body.caracal-monitor-page .caracal-ops-event-name {
        color: #77c9d2;
      }
      body.caracal-monitor-page .caracal-ops-event-message {
        overflow-wrap: anywhere;
      }
      @media (max-width: 900px) {
        body.caracal-monitor-page .caracal-ops-summary-grid,
        body.caracal-monitor-page .caracal-ops-bottom-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        body.caracal-monitor-page .caracal-ops-party-metrics {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        body.caracal-monitor-page .caracal-ops-chart-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        body.caracal-monitor-page .caracal-ops-chart-metric-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }
      @media (max-width: 620px) {
        body.caracal-monitor-page #${OPERATIONS_DASHBOARD_ID} {
          width: calc(100vw - 20px);
        }
        body.caracal-monitor-page .caracal-ops-header {
          align-items: flex-start;
          flex-direction: column;
        }
        body.caracal-monitor-page .caracal-ops-header-actions {
          flex-basis: 100%;
          justify-content: flex-start;
        }
        body.caracal-monitor-page .caracal-ops-account-gold {
          border-left: 0;
          padding-left: 0;
          text-align: left;
        }
        body.caracal-monitor-page .caracal-ops-account-gold-main {
          justify-content: flex-start;
        }
        body.caracal-monitor-page .caracal-ops-uptime {
          text-align: left;
        }
        body.caracal-monitor-page .caracal-ops-summary-grid,
        body.caracal-monitor-page .caracal-ops-bottom-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        body.caracal-monitor-page .caracal-ops-chart-metric-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        body.caracal-monitor-page .caracal-ops-chart canvas {
          height: 300px;
        }
        body.caracal-monitor-page .caracal-ops-party-row,
        body.caracal-monitor-page .caracal-ops-party-footer {
          grid-template-columns: minmax(0, 1fr);
        }
        body.caracal-monitor-page .caracal-ops-party-progress,
        body.caracal-monitor-page .caracal-ops-party-metrics {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        body.caracal-monitor-page .caracal-ops-party-footer strong {
          text-align: left;
        }
      }
    `;
    document.head.appendChild(styleNode);
  }

  function loadExternalScript(src, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const resolvedSrc = src.startsWith("/pi-sprite/") ? src : SPRITE_ORIGIN + src;
      const finish = (error) => {
        window.clearTimeout(timer);
        script.onload = null;
        script.onerror = null;
        if (error) { script.remove(); reject(error); }
        else resolve();
      };
      const timer = window.setTimeout(() => finish(new Error(`Sprite resource timed out: ${resolvedSrc}`)), timeoutMs);
      script.src = resolvedSrc;
      script.async = false;
      script.onload = () => finish();
      script.onerror = () => finish(new Error(`Adventure Land sprite resource failed: ${resolvedSrc}`));
      document.head.appendChild(script);
    });
  }

  function ensureSpriteRenderer() {
    if (
      typeof window.sprite === "function" &&
      window.G &&
      window.G.sprites
    ) {
      return Promise.resolve();
    }
    if (!spriteRendererPromise) {
      const deadline = Date.now() + 5000;
      const loadSet = (files) => files.reduce(
        (promise, file) => promise.then(() => {
          const remaining = deadline - Date.now();
          if (remaining <= 0) throw new Error("Sprite renderer loading timed out");
          return loadExternalScript(file, remaining);
        }),
        Promise.resolve(),
      ).then(() => {
        if (typeof window.process_game_data === "function" && window.T && !Object.keys(window.T).length) {
          window.process_game_data();
        }
        if (typeof window.precompute_image_positions === "function") {
          window.precompute_image_positions();
        }
        if (typeof window.sprite !== "function") {
          throw new Error("Adventure Land sprite renderer is unavailable");
        }
      }).catch((error) => {
        throw error;
      });
      spriteRendererPromise = SPRITE_RENDERER_FILE_SETS.reduce(
        (promise, files) => promise.catch(() => loadSet(files)),
        Promise.reject(new Error("No Adventure Land sprite renderer has loaded")),
      ).catch((error) => {
        spriteRendererPromise = null;
        console.debug("CaracAL sprite renderer could not initialize", error);
        throw error;
      });
    }
    return spriteRendererPromise;
  }

  function hideTileSpriteMetadata(box) {
    box.querySelectorAll(".sprite_skin, .sprite_ctype, .sprite_cx, .sprite_cosmetic_head_y").forEach((node) => {
      node.hidden = true;
      node.style.display = "none";
    });
  }

  function readTileSprite(box) {
    const skinNode = box.querySelector(".sprite_skin .textDisplayValue");
    const ctypeNode = box.querySelector(".sprite_ctype .textDisplayValue");
    const cxNode = box.querySelector(".sprite_cx .textDisplayValue");
    const cosmeticHeadYNode = box.querySelector(".sprite_cosmetic_head_y .textDisplayValue");
    const nameNode = box.querySelector(".name .textDisplayValue");
    const skin = skinNode ? skinNode.textContent.trim() : "";
    const ctype = ctypeNode ? ctypeNode.textContent.trim().toLowerCase() : "";
    let cx = {};
    if (cxNode) {
      try {
        const parsed = JSON.parse(cxNode.textContent || "{}");
        if (parsed && typeof parsed === "object") cx = parsed;
      } catch (_) {
        cx = {};
      }
    }
    return {
      skin,
      ctype,
      cx,
      cosmeticHeadY: Number(cosmeticHeadYNode?.textContent) || 0,
      fallback: (nameNode?.textContent || "?").slice(0, 2),
    };
  }

  function defaultSpriteForClass(ctype) {
    return ({
      warrior: "mwarrior",
      priest: "mpriest",
      ranger: "mranger",
      rogue: "mrogue",
      mage: "mmage",
      merchant: "mmerchant",
    })[ctype] || "";
  }

  function normalizeGameMarkupImages(root) {
    root.querySelectorAll("img").forEach((image) => {
      const source = image.getAttribute("src") || "";
      if (source && !/^(?:https?:|data:|blob:|\/\/)/i.test(source)) {
        image.src = new URL(source, `${SPRITE_ORIGIN}/`).href;
      }
    });
  }

  function renderTileSprite(box, portrait, spriteState, portraitSize) {
    const skin = spriteState.skin || defaultSpriteForClass(spriteState.ctype);
    if (!skin) {
      portrait.replaceChildren();
      const fallback = document.createElement("div");
      fallback.className = "caracal-party-portrait-fallback";
      fallback.textContent = spriteState.fallback;
      portrait.appendChild(fallback);
      return;
    }
    try {
      const size = portraitSize || { scale: 1.5, width: 56, height: 58 };
      const markup = window.sprite(skin, {
        cx: { ...spriteState.cx },
        cosmetic_head_y: spriteState.cosmeticHeadY,
        scale: size.scale,
        width: size.width,
        height: size.height,
        j: size.j || 0,
        overflow: true,
      });
       portrait.innerHTML = markup || "";
       normalizeGameMarkupImages(portrait);
       if (!portrait.firstElementChild) throw new Error("empty sprite");
    } catch (_) {
      portrait.replaceChildren();
      const fallback = document.createElement("div");
      fallback.className = "caracal-party-portrait-fallback";
      fallback.textContent = spriteState.fallback;
      portrait.appendChild(fallback);
    }
  }

  function bindPartyFrameTiles() {
    if (operationsLayoutMode !== "classic" || document.hidden || spectatorSuspended) return;
    document.querySelectorAll(".botUIContainer > .box").forEach((box) => {
      let portrait = box.querySelector(".caracal-party-portrait");
      if (!portrait) {
        portrait = document.createElement("div");
        portrait.className = "caracal-party-portrait";
        box.insertBefore(portrait, box.firstChild);
      }
      const spriteState = tileSpriteState(box);
      hideTileSpriteMetadata(box);
      normalizePartyFrameFields(box);
      renderPartyTileDetails(box);
      const characterName = operationsRead(box, "name", "Character");
      portrait.title = `View equipped equipment for ${characterName}`;
      portrait.setAttribute("role", "button");
      portrait.setAttribute("aria-label", `View equipped equipment for ${characterName}`);
      portrait.tabIndex = 0;
      if (!portrait.dataset.equipmentWindowBound) {
        portrait.dataset.equipmentWindowBound = "1";
        portrait.addEventListener("click", () => openEquipmentWindow(operationsSnapshot(box)));
        portrait.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          openEquipmentWindow(operationsSnapshot(box));
        });
      }
      const key = spriteState.skin + "|" + spriteState.ctype + "|" + spriteState.cosmeticHeadY + "|" + JSON.stringify(spriteState.cx);
      if (portrait.dataset.spriteKey === key) return;
      portrait.dataset.spriteKey = key;
      const dashboardPortraitSize = { scale: 3.2, width: 102, height: 118 };
      renderTileSprite(box, portrait, spriteState, dashboardPortraitSize);
      if (spriteState.skin || spriteState.ctype) {
        ensureSpriteRenderer().then(() => {
          if (portrait.dataset.spriteKey === key) renderTileSprite(box, portrait, spriteState, dashboardPortraitSize);
        }).catch(() => { });
      }
    });
  }

  function operationsMake(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }

  function operationsRead(box, name, fallback = "—") {
    const node = box.querySelector("." + name + " .textDisplayValue");
    const value = node && node.textContent ? node.textContent.trim() : "";
    return value || fallback;
  }

  function operationsParseNumber(value) {
    const text = String(value || "").replace(/,/g, "").trim();
    const match = text.match(/-?\d+(?:\.\d+)?/);
    if (!match) return Number.NaN;
    let number = Number(match[0]);
    const suffix = text.slice(match.index + match[0].length).toLowerCase();
    if (suffix.startsWith("bil") || suffix.startsWith("b")) number *= 1e9;
    else if (suffix.startsWith("mil") || suffix.startsWith("m")) number *= 1e6;
    else if (suffix.startsWith("k")) number *= 1e3;
    return Number.isFinite(number) ? number : Number.NaN;
  }

  function operationsFormatCompact(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "—";
    const absolute = Math.abs(number);
    if (absolute >= 1e9) return `${(number / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
    if (absolute >= 1e6) return `${(number / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (absolute >= 1e3) return `${(number / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
    return Math.round(number).toLocaleString();
  }

  function operationsParseProgress(value) {
    const text = String(value || "");
    const match = text.match(/:\s*([^/]+)\/\s*(.+)$/);
    if (!match) return { text: value || "—", percent: 0 };
    const current = operationsParseNumber(match[1]);
    const maximum = operationsParseNumber(match[2]);
    const percent = Number.isFinite(current) && Number.isFinite(maximum) && maximum > 0
      ? Math.max(0, Math.min(100, current * 100 / maximum))
      : 0;
    return { text: `${match[1].trim()} / ${match[2].trim()}`, percent };
  }

  function operationsStoredValue(raw) {
    if (raw && typeof raw === "object") return raw;
    if (typeof raw !== "string") return raw;
    try { return JSON.parse(raw); } catch (_) { return raw; }
  }

  function operationsTimestamp(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) return numeric;
      const parsed = Date.parse(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    return Number.NaN;
  }

  function operationsDurationSeconds(value) {
    const text = String(value || "").trim();
    const tokenPattern = /(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)\b/gi;
    const tokens = Array.from(text.matchAll(tokenPattern));
    if (!tokens.length || text.replace(tokenPattern, "").replace(/[\s,]+/g, "")) return Number.NaN;
    const multipliers = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400 };
    return tokens.reduce((seconds, token) => seconds + Number(token[1]) * multipliers[token[2].toLowerCase()], 0);
  }

  function operationsFiniteNumber(...values) {
    for (const value of values) {
      if (value === null || value === undefined || value === "") continue;
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
    return null;
  }

  function operationsSessionGoldValue(record) {
    return operationsEarnedGoldValue(record);
  }

  function operationsEarnedGoldValue(record) {
    if (!record || typeof record !== "object") return null;
    return operationsFiniteNumber(record.goldEarned, record.lootGold, record.loot?.gold);
  }

  function operationsSessionXpValue(record) {
    return operationsFiniteNumber(record?.xpEarned, record?.xpGained);
  }

  function operationsStoredObject(entries, key) {
    if (!entries || !key) return null;
    const value = operationsStoredValue(entries[key]);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  }

  function operationsStoredFirst(entries, keys) {
    for (const key of keys || []) {
      const value = operationsStoredObject(entries, key);
      if (value) return value;
    }
    return null;
  }

  function operationsStoredMerge(entries, keys) {
    const values = (keys || [])
      .filter(Boolean)
      .map((key) => operationsStoredObject(entries, key))
      .filter(Boolean)
      .sort((left, right) => (operationsTimestamp(left.updatedAt) || 0) - (operationsTimestamp(right.updatedAt) || 0));
    if (!values.length) return null;
    return Object.assign({}, ...values);
  }

  function operationsSharedCharacter(name) {
    const entries = operationsStorageSnapshot?.entries || {};
    const stateKeys = [
      `${name}.Trio.state`,
      name === MERCHANT_NAME ? MERCHANT_NAME + ".MerchantEvents.stateV3" : "",
      name === MERCHANT_NAME ? MERCHANT_NAME + ".MerchantEvents.state" : "",
      `cstore_droid_trio_state_v2_${name}`,
      name === LEADER_NAME ? "cstore_droid_warrior_live_state_v1" : "",
      name === MERCHANT_NAME ? "cstore_droid_merchant_state_v3" : "",
      name === MERCHANT_NAME ? "cstore_droid_merchant_state_v1" : "",
    ];
    const metrics = operationsStoredFirst(entries, [
      `${name}.CaracAL.Metrics.v2`,
    ]) || operationsStoredMerge(entries, [
      `${name}.CaracAL.Metrics.v1`,
      `${name}.Trio.metricsData`,
      `${name}.Trio.metricsState`,
      `cstore_droid_trio_metrics_state_v1_${name}`,
    ]) || {};
    const dashboard = operationsStoredFirst(entries, [
      `${name}.CaracAL.Dashboard.v2`,
    ]) || operationsStoredMerge(entries, [
      `${name}.CaracAL.Dashboard.v1`,
    ]) || {};
    const trio = operationsStoredFirst(entries, [
      "CaracAL.TrioMetrics.v2",
    ]) || operationsStoredMerge(entries, [
      "CaracAL.TrioMetrics.v1",
    ]) || {};
    const tracktrix = name === MERCHANT_NAME ? operationsStoredFirst(entries, [
      "CaracAL.Tracktrix.v1",
      MERCHANT_NAME + ".CaracAL.Tracktrix.v1",
    ]) || {} : {};
    const exchange = name === MERCHANT_NAME ? operationsStoredFirst(entries, [
      "CaracAL.Exchange.v1",
      MERCHANT_NAME + ".CaracAL.Exchange.v1",
    ]) || {} : {};
    const activity = operationsStoredFirst(entries, [
      `${name}.CaracAL.Activity.v1`,
    ]) || {};
    const equipment = operationsStoredFirst(entries, [
      `${name}.CaracAL.Equipment.v1`,
      `${name}.CaracAL.Equipment.v2`,
    ]) || operationsStoredMerge(entries, [
      `${name}.MerchantTrioUI.equipment`,
    ]) || {};
    const loot = operationsStoredFirst(entries, [
      "CaracAL.Loot.v2",
      MERCHANT_NAME + ".CaracAL.Loot.v2",
    ]) || operationsStoredMerge(entries, [
      "CaracAL.Loot.v1",
      MERCHANT_NAME + ".CaracAL.Loot.v1",
    ]) || {};
    const bank = operationsStoredFirst(entries, [
      "CaracAL.Bank.v2",
      MERCHANT_NAME + ".CaracAL.Bank.v2",
    ]) || operationsStoredMerge(entries, [
      "CaracAL.Bank.v1",
      MERCHANT_NAME + ".CaracAL.Bank.v1",
      "MerchantBankUI.BankSnapshot.v1",
      MERCHANT_NAME + ".MerchantBankUI.bankSnapshot",
    ]) || {};
    const inventory = operationsStoredMerge(entries, [
      `${name}.MerchantTrioUI.inventoryResponse`,
      `cstore_droid_merchant_trio_inventory_v1_${name}`,
    ]) || {};
    const position = operationsStoredMerge(entries, [
      `${name}.TrioMovement.position`,
      `cstore_droid_trio_position_v1_${name}`,
    ]) || {};
    const state = operationsStoredMerge(entries, stateKeys) || {};
    const updatedAt = Math.max(
      operationsTimestamp(state.updatedAt) || 0,
      operationsTimestamp(metrics.updatedAt) || 0,
      operationsTimestamp(dashboard.updatedAt) || 0,
      operationsTimestamp(activity.updatedAt) || 0,
      operationsTimestamp(trio.updatedAt) || 0,
      operationsTimestamp(tracktrix.updatedAt) || 0,
      operationsTimestamp(exchange.updatedAt) || 0,
      operationsTimestamp(loot.updatedAt) || 0,
      operationsTimestamp(bank.updatedAt) || 0,
      operationsTimestamp(inventory.updatedAt) || 0,
      operationsTimestamp(position.updatedAt) || 0,
    );
    if (!Object.keys(state).length && !Object.keys(metrics).length && !Object.keys(dashboard).length && !Object.keys(activity).length && !Object.keys(trio).length && !Object.keys(tracktrix).length && !Object.keys(exchange).length && !Object.keys(loot).length && !Object.keys(bank).length && !Object.keys(inventory).length && !Object.keys(position).length) return null;
    return { state, metrics, dashboard, activity, equipment, trio, tracktrix, exchange, loot, bank, inventory, position, updatedAt };
  }

  function operationsHas(value, key) {
    return value && Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined && value[key] !== null && value[key] !== "";
  }

  function operationsFirstShared(shared, keys) {
    const dashboard = shared?.dashboard || {};
    const identity = dashboard.identity || {};
    const appearance = dashboard.appearance || {};
    const location = dashboard.location || {};
    const vitals = dashboard.vitals || {};
    const economy = dashboard.economy || {};
    const connection = dashboard.connection || {};
    const status = dashboard.status || {};
    const modifiers = dashboard.modifiers || {};
    const target = dashboard.target || {};
    const server = dashboard.currentServer || identity.server || {};
    const nested = {
      name: dashboard.characterName ?? identity.name,
      characterName: dashboard.characterName ?? identity.name,
      ctype: identity.ctype ?? identity.class ?? appearance.ctype,
      class_name: identity.class ?? identity.ctype ?? appearance.ctype,
      level: identity.level,
      currentServer: server,
      homeServer: dashboard.homeServer || server,
      serverRegion: server.region,
      serverId: server.id ?? server.key,
      map: location.map,
      instance: location.instance,
      x: location.x,
      y: location.y,
      real_x: location.x,
      real_y: location.y,
      hp: vitals.hp,
      maxHp: vitals.maxHp,
      max_hp: vitals.maxHp,
      mp: vitals.mp,
      maxMp: vitals.maxMp,
      max_mp: vitals.maxMp,
      xp: vitals.xp,
      maxXp: vitals.maxXp,
      max_xp: vitals.maxXp,
      cc: vitals.cc,
      maxCc: vitals.maxCc,
      gold: economy.gold,
      goldPerHour: economy.goldPerHour,
      ping: connection.pingMs,
      pingMs: connection.pingMs,
      uptimeMs: connection.uptimeMs,
      serverConnected: connection.serverConnected,
      current_status: status.text,
      statusText: status.text,
      status: status.text,
      phase: status.phase,
      scriptPaused: status.paused,
      currentAction: status.currentAction,
      targetName: target.name,
      targetType: target.type,
      target: dashboard.target,
      alive: dashboard.alive,
      rip: dashboard.rip,
      skin: appearance.skin,
      tskin: appearance.tskin,
      cx: appearance.cx,
      tcx: appearance.tcx,
      goldm: modifiers.goldPercent,
      xpm: modifiers.xpPercent,
      luckm: modifiers.luckPercent,
      sessionStartedAt: dashboard.sessionStartedAt,
      startedAt: dashboard.sessionStartedAt,
    };
    for (const key of keys) {
      if (operationsHas(dashboard, key)) return dashboard[key];
      if (operationsHas(nested, key)) return nested[key];
    }
    for (const key of keys) if (operationsHas(shared?.state, key)) return shared.state[key];
    for (const key of keys) if (operationsHas(shared?.position, key)) return shared.position[key];
    return undefined;
  }

  function operationsServerText(value) {
    if (!value) return "—";
    if (typeof value === "string") return value;
    if (typeof value !== "object") return String(value);
    return [value.region, value.id, value.key].filter(Boolean).join(" ") || "—";
  }

  function operationsTargetText(value) {
    if (!value) return "None";
    const raw = typeof value === "string"
      ? value
      : typeof value !== "object"
        ? String(value)
        : value.name || value.type || value.id || "None";
    return String(raw).replace(/^Player\s+/i, "").trim() || "None";
  }

  function tileSpriteState(box) {
    const domState = readTileSprite(box);
    const name = operationsRead(box, "name", "");
    const shared = name ? operationsSharedCharacter(name) : null;
    const sharedCx = operationsFirstShared(shared, ["cx"]);
    const sharedCtype = operationsFirstShared(shared, ["ctype", "class_name"]);
    return {
      skin: operationsFirstShared(shared, ["skin"]) || domState.skin,
      ctype: String(sharedCtype || domState.ctype || operationsRead(box, "class_name", "")).toLowerCase(),
      cx: sharedCx && typeof sharedCx === "object" && !Array.isArray(sharedCx) ? sharedCx : domState.cx,
      cosmeticHeadY: Number(operationsFirstShared(shared, ["cosmetic_head_y"]) ?? domState.cosmeticHeadY) || 0,
      fallback: name.slice(0, 2).toUpperCase() || domState.fallback,
    };
  }

  function operationsFormatInteger(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number).toLocaleString() : "—";
  }

  function operationsPair(current, maximum, fallback = "—") {
    return Number.isFinite(Number(current)) && Number.isFinite(Number(maximum))
      ? `${operationsFormatInteger(current)} / ${operationsFormatInteger(maximum)}`
      : fallback;
  }

  function operationsHistoryRate(history) {
    if (!Array.isArray(history) || history.length < 2) return Number.NaN;
    const points = history.map((point) => {
      if (Array.isArray(point)) return { at: operationsTimestamp(point[0]), value: Number(point[1]) };
      return { at: operationsTimestamp(point?.at ?? point?.timestamp ?? point?.time), value: Number(point?.value ?? point?.amount ?? point?.total) };
    }).filter((point) => Number.isFinite(point.at) && Number.isFinite(point.value));
    if (points.length < 2) return Number.NaN;
    const first = points[0];
    const last = points[points.length - 1];
    const elapsed = last.at - first.at;
    if (elapsed <= 0) return Number.NaN;
    return (last.value - first.value) * 3600000 / elapsed;
  }

  function operationsInventorySlots(inventory) {
    const items = Array.isArray(inventory)
      ? inventory
      : Array.isArray(inventory?.items)
        ? inventory.items
        : Array.isArray(inventory?.slots)
          ? inventory.slots
        : [];
    return items.map((item, slot) => item ? {
        ...(typeof item === "object" ? item : {}),
        slot: typeof item === "object" && Number.isInteger(Number(item.slot)) ? Number(item.slot) : slot,
        name: typeof item === "string" ? item : item.name || "item",
        q: typeof item === "string" ? 1 : Number(item.q ?? item.quantity) || 1,
        quantity: typeof item === "string" ? 1 : Number(item.quantity ?? item.q) || 1,
        level: typeof item === "string" ? 0 : Number(item.level ?? item.upgradeLevel) || 0,
        skin: typeof item === "string" ? item : item.skin || item.name || "",
      } : null);
  }

  function operationsInventorySnapshotSlots(inventory) {
    if (!inventory) return [];
    const hasPublishedSlots = Array.isArray(inventory) || Array.isArray(inventory.items) || Array.isArray(inventory.slots);
    if (!hasPublishedSlots) return [];
    const slots = operationsInventorySlots(inventory);
    const capacity = Number(inventory.capacity);
    if (Number.isFinite(capacity) && capacity > slots.length) slots.push(...Array.from({ length: capacity - slots.length }, () => null));
    return slots;
  }

  function operationsInventoryItems(inventory) {
    return operationsInventorySlots(inventory).filter(Boolean);
  }

  function operationsInventorySlotsFromText(value) {
    const text = String(value || "").trim();
    if (!text) return [];
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? operationsInventorySlots(parsed) : [];
    } catch (_) {
      return [];
    }
  }

  function operationsInventoryItemsFromText(value) {
    const text = String(value || "").trim();
    if (!text || /^empty$/i.test(text) || text === "—") return [];
    return text.split(/\s+·\s+/).map((entry) => entry.trim()).filter(Boolean).map((entry) => {
      const match = entry.match(/^(.*?)(?:\s+\+(\d+))?(?:\s+[×x](\d+))?$/);
      return {
        name: (match?.[1] || entry).trim(),
        q: Number(match?.[3]) || 1,
        level: Number(match?.[2]) || 0,
        skin: "",
      };
    }).filter((item) => item.name);
  }

  function operationsEffectRecords(dashboard, state) {
    let raw = Array.isArray(dashboard?.effects) && dashboard.effects.length
      ? dashboard.effects
      : Array.isArray(state?.effects) && state.effects.length
        ? state.effects
        : null;
    if (!raw && state?.s && typeof state.s === "object") {
      raw = Object.entries(state.s).map(([name, effect]) => ({ name, ...(effect && typeof effect === "object" ? effect : {}) }));
    }
    if (!Array.isArray(raw)) return [];
    return raw.map((effect) => {
      const record = typeof effect === "string" ? { name: effect } : effect && typeof effect === "object" ? effect : {};
      const name = String(record.name || record.id || record.type || "effect");
      let remainingMs = Number(record.remainingMs ?? record.ms);
      if (!Number.isFinite(remainingMs) && Number.isFinite(Number(record.expiresAt))) remainingMs = Number(record.expiresAt) - Date.now();
      if (!Number.isFinite(remainingMs) && typeof record.expires === "string") {
        const expiresAt = Date.parse(record.expires);
        if (Number.isFinite(expiresAt)) remainingMs = expiresAt - Date.now();
      }
      return {
        name,
        skin: record.skin || "",
        stacks: Number.isFinite(Number(record.stacks ?? record.stack ?? record.count ?? record.n)) ? Number(record.stacks ?? record.stack ?? record.count ?? record.n) : null,
        remainingMs: Number.isFinite(remainingMs) ? Math.max(0, remainingMs) : null,
      };
    }).filter((effect) => effect.name);
  }

  function operationsItemText(item) {
    return `${item.name}${item.level ? ` +${item.level}` : ""}${item.q > 1 ? ` ×${item.q}` : ""}`;
  }

  function operationsActivityRecords(record, name) {
    const raw = Array.isArray(record?.events) ? record.events : Array.isArray(record?.entries) ? record.entries : Array.isArray(record?.activity) ? record.activity : [];
    return raw.map((event) => {
      const at = event?.at ?? event?.time ?? event?.updatedAt;
      const time = operationsTimestamp(at);
      return {
        name,
        message: String(event?.message || event?.text || event?.action || event?.type || "Activity"),
        time: new Date(Number.isFinite(time) ? time : Date.now()),
      };
    }).filter((event) => event.message);
  }

  function normalizePartyFrameFields(box) {
    box.querySelectorAll(".textDisplay").forEach((node) => {
      const label = node.querySelector(".textDisplayLabel");
      if (!label) return;
      const text = label.textContent || "";
      if (node.classList.contains("hp_potions") || node.classList.contains("mp_potions")) {
        node.style.setProperty("display", "none", "important");
        node.setAttribute("aria-hidden", "true");
        return;
      }
      if (/^\s*(?:modifiers?|gear|target|effects|inventory\s*(?:items|slots)|est\.?\s*dps|connection|realm)\s*:?\s*$/i.test(text)) {
        node.style.setProperty("display", "none", "important");
        node.setAttribute("aria-hidden", "true");
        return;
      }
      if (/modifier/i.test(text)) label.textContent = text.replace(/modifier/gi, "MOD");
    });
    const serverNode = box.querySelector(".textDisplay.server");
    const locationNode = box.querySelector(".textDisplay.location");
    if (serverNode && locationNode && serverNode.parentElement === locationNode.parentElement && serverNode.nextElementSibling !== locationNode) {
      serverNode.parentElement.insertBefore(locationNode, serverNode.nextElementSibling);
    }
  }

  function operationsNearbyPlayerNames(shared) {
    const candidates = [
      shared?.dashboard?.nearby?.players,
      shared?.state?.nearby?.players,
      shared?.position?.nearby?.players,
      shared?.dashboard?.nearbyPlayers,
      shared?.state?.nearbyPlayers,
    ];
    for (const candidate of candidates) {
      if (!Array.isArray(candidate)) continue;
      const names = [...new Set(candidate.map((player) => {
        if (typeof player === "string") return player.trim();
        return String(player?.name || player?.characterName || player?.id || "").trim();
      }).filter(Boolean))];
      if (names.length) return names.join(", ");
      if (candidate.length === 0) return "None";
    }
    return "None";
  }

  function operationsOnlineStatus(alive, serverConnected) {
    if (typeof serverConnected === "boolean") return serverConnected;
    return !["no", "offline"].includes(String(alive).toLowerCase());
  }

  function operationsDisplayRate(tile, value) {
    return /\d/.test(tile) ? tile : Number.isFinite(value) ? operationsFormatCompact(value) : "—";
  }

  function operationsModifierValues(box, dashboard, state) {
    const percent = (field, key) => {
      const tile = operationsRead(box, field, "");
      if (/\d/.test(tile)) return tile;
      const raw = dashboard.modifiers?.[key];
      const factor = state[field];
      const valid = value => value != null && value !== "" && Number.isFinite(Number(value));
      if (valid(raw)) return Math.round(Number(raw)) + "%";
      return valid(factor) ? Math.round(Number(factor) * 100) + "%" : "—";
    };
    return { gold: percent("goldm", "goldPercent"), xp: percent("xpm", "xpPercent"), luck: percent("luckm", "luckPercent") };
  }

  function operationsSnapshot(box) {
    const name = operationsRead(box, "name", "Character");
    const stored = operationsSharedCharacter(name);
    const liveGear = operationsLiveGear.get(name);
    const shared = stored && liveGear ? { ...stored, dashboard: { ...stored.dashboard, ...liveGear } } : stored;
    const dashboard = shared?.dashboard || {};
    const state = shared?.state || {};
    const metrics = shared?.metrics || {};
    const inventoryRecord = shared?.inventory || {};
    const dashboardInventory = dashboard.inventory && typeof dashboard.inventory === "object"
      ? dashboard.inventory
      : dashboard.inventorySlots && typeof dashboard.inventorySlots === "object"
        ? dashboard.inventorySlots
        : {};
    const dashboardInventorySlots = operationsInventorySnapshotSlots(dashboardInventory);
    const storedInventorySlots = dashboardInventorySlots.length ? dashboardInventorySlots : operationsInventorySnapshotSlots(inventoryRecord);
    const liveInventorySlots = liveGear ? [] : operationsInventorySlotsFromText(operationsRead(box, "inventory_slots", ""));
    const hasStoredInventorySnapshot = Boolean(
      dashboard.inventory && typeof dashboard.inventory === "object"
      || Array.isArray(inventoryRecord?.items)
      || Array.isArray(inventoryRecord?.slots),
    );
    const authoritativeInventorySlots = liveInventorySlots.length
      ? liveInventorySlots
      : hasStoredInventorySnapshot
        ? storedInventorySlots
        : [];
    const authoritativeInventoryItems = authoritativeInventorySlots.length
      ? authoritativeInventorySlots.filter(Boolean)
      : operationsInventoryItemsFromText(operationsRead(box, "inventory_items", ""));
    const storedInventoryItems = storedInventorySlots.filter(Boolean);
    const inventoryItems = authoritativeInventoryItems.length
      ? authoritativeInventoryItems
      : storedInventoryItems.length
        ? storedInventoryItems
        : operationsInventoryItems(inventoryRecord);
    let effectRecords = operationsEffectRecords(dashboard, state);
    const monitorEffects = operationsRead(box, "effects", "None");
    if (!effectRecords.length && monitorEffects && !/^none$/i.test(monitorEffects)) {
      effectRecords = operationsEffectRecords({ effects: monitorEffects.split(/\s*,\s*/) }, {});
    }
    const domAlive = operationsRead(box, "not_rip", "Unknown");
    const domStatus = operationsRead(box, "current_status", "Unknown");
    const domTarget = operationsRead(box, "target", "None");
    const sharedTarget = operationsFirstShared(shared, ["targetName", "targetType", "selectedMonster"]);
    const dashboardTarget = dashboard.target && typeof dashboard.target === "object" && (dashboard.target.name || dashboard.target.type || dashboard.target.id)
      ? dashboard.target
      : null;
    const target = operationsTargetText(dashboardTarget || sharedTarget || domTarget);
    const sharedStatus = operationsFirstShared(shared, ["current_status", "statusText", "status", "phase"]);
    const status = (domStatus !== "Unknown" && domStatus !== "—") ? domStatus : (sharedStatus || (state.scriptPaused ? "Paused" : state.town ? "In town" : target !== "None" ? `Hunting ${target}` : "Idle"));
    const sharedAlive = operationsHas(state, "rip") ? (state.rip ? "No" : "Yes") : (operationsHas(dashboard, "alive") ? (dashboard.alive ? "Yes" : "No") : domAlive);
    const hpValue = operationsFirstShared(shared, ["hp"]);
    const maxHpValue = operationsFirstShared(shared, ["maxHp", "max_hp"]);
    const mpValue = operationsFirstShared(shared, ["mp"]);
    const maxMpValue = operationsFirstShared(shared, ["maxMp", "max_mp"]);
    const xpValue = operationsFirstShared(shared, ["xp"]);
    const maxXpValue = operationsFirstShared(shared, ["maxXp", "max_xp"]);
    const health = operationsPair(hpValue, maxHpValue, operationsRead(box, "health", "—"));
    const mana = operationsPair(mpValue, maxMpValue, operationsRead(box, "mana", "—"));
    const xp = operationsPair(xpValue, maxXpValue, operationsRead(box, "xp", "—"));
    const inventorySize = Number(inventoryRecord.size) || (dashboardInventory.capacity !== null && dashboardInventory.capacity !== undefined ? Number(dashboardInventory.capacity) : 0) || Number(state.isize) || 0;
    const inventoryUsed = dashboardInventory.used !== null && dashboardInventory.used !== undefined && Number.isFinite(Number(dashboardInventory.used))
      ? Number(dashboardInventory.used)
      : authoritativeInventorySlots.length
        ? authoritativeInventoryItems.length
        : inventoryItems.length;
    const inventory = inventoryItems.length || inventorySize || inventoryUsed ? `${inventoryUsed}/${inventorySize || "?"}` : operationsRead(box, "inv", "—");
    const goldValue = operationsFirstShared(shared, ["gold"]) ?? inventoryRecord.gold;
    const gold = Number.isFinite(Number(goldValue)) ? operationsFormatInteger(goldValue) : operationsRead(box, "gold", "—");
    const xpRateNumber = operationsHas(metrics, "xpPerHour") && Number.isFinite(Number(metrics.xpPerHour)) ? Number(metrics.xpPerHour) : operationsHistoryRate(metrics.history?.xp);
    const goldRateNumber = operationsHas(metrics, "goldPerHour") && Number.isFinite(Number(metrics.goldPerHour)) ? Number(metrics.goldPerHour) : operationsHistoryRate(metrics.history?.gold);
    const domXpRate = operationsRead(box, "xpph", "—");
    const domGoldRate = operationsRead(box, "gph", "—");
    const effectiveXpRateNumber = Number.isFinite(xpRateNumber) ? xpRateNumber : operationsParseNumber(domXpRate);
    const effectiveGoldRateNumber = Number.isFinite(goldRateNumber) ? goldRateNumber : operationsParseNumber(domGoldRate);
    const xpRate = operationsDisplayRate(domXpRate, xpRateNumber);
    const goldRate = operationsDisplayRate(domGoldRate, goldRateNumber);
    const storedTtluSeconds = Number(metrics.ttluMs) > 0 ? Number(metrics.ttluMs) / 1000 : Number.NaN;
    const ttlSeconds = Number.isFinite(storedTtluSeconds) ? storedTtluSeconds : Number.isFinite(Number(maxXpValue)) && Number.isFinite(Number(xpValue)) && effectiveXpRateNumber > 0
      ? Math.max(0, (Number(maxXpValue) - Number(xpValue)) * 3600 / effectiveXpRateNumber)
      : Number.NaN;
    const tileTtl = operationsRead(box, "ttlu", "");
    const ttl = /\d/.test(tileTtl) ? tileTtl : Number.isFinite(ttlSeconds) ? formatResourceDuration(Math.round(ttlSeconds)) : "—";
    const map = operationsFirstShared(shared, ["map", "instance"]) || "";
    const x = operationsFirstShared(shared, ["x", "real_x"]);
    const y = operationsFirstShared(shared, ["y", "real_y"]);
    const location = map && Number.isFinite(Number(x)) && Number.isFinite(Number(y))
      ? `${map} (${Math.round(Number(x))}, ${Math.round(Number(y))})`
      : operationsRead(box, "location", "—");
    const equipmentRecord = shared?.equipment && typeof shared.equipment === "object" ? shared.equipment : {};
    const equipment = dashboard.equipment && typeof dashboard.equipment === "object"
      ? dashboard.equipment
      : state.equipment && typeof state.equipment === "object"
        ? state.equipment
        : equipmentRecord.slots && typeof equipmentRecord.slots === "object"
          ? equipmentRecord.slots
          : equipmentRecord;
    const effects = effectRecords.map((effect) => effect.name);
    const nearbyPlayers = operationsNearbyPlayerNames(shared);
    const hpPotions = dashboard.hpPotionCount !== null && dashboard.hpPotionCount !== undefined && Number.isFinite(Number(dashboard.hpPotionCount)) ? dashboard.hpPotionCount : operationsHas(state, "hpPotionCount") ? state.hpPotionCount : inventoryItems.filter((item) => item.name.startsWith("hpot")).reduce((sum, item) => sum + item.q, 0);
    const mpPotions = dashboard.mpPotionCount !== null && dashboard.mpPotionCount !== undefined && Number.isFinite(Number(dashboard.mpPotionCount)) ? dashboard.mpPotionCount : operationsHas(state, "mpPotionCount") ? state.mpPotionCount : inventoryItems.filter((item) => item.name.startsWith("mpot")).reduce((sum, item) => sum + item.q, 0);
    const dps = Number.isFinite(Number(metrics.dps))
      ? Number(metrics.dps)
      : Number.isFinite(Number(dashboard.dps))
        ? Number(dashboard.dps)
        : Number.isFinite(Number(state.attack)) && Number.isFinite(Number(state.frequency))
          ? Number(state.attack) * Number(state.frequency)
          : Number.NaN;
    const role = operationsFirstShared(shared, ["ctype", "class_name"]) || operationsRead(box, "class_name", operationsRead(box, "sprite_ctype", "Class unavailable"));
    const serverValue = operationsFirstShared(shared, ["currentServer"]);
    const server = operationsServerText(serverValue) !== "—" ? operationsServerText(serverValue) : [operationsFirstShared(shared, ["serverRegion"]), operationsFirstShared(shared, ["serverId"])].filter(Boolean).join(" ") || operationsRead(box, "server", operationsRead(box, "realm", "—"));
    const realm = operationsRead(box, "realm", server || "—");
    const uptimeMs = operationsFirstShared(shared, ["uptimeMs"]);
    const startedAt = operationsFirstShared(shared, ["startedAt"]);
    const uptimeSeconds = Number(uptimeMs) > 0 ? Number(uptimeMs) / 1000 : operationsTimestamp(startedAt) > 0 ? Math.max(0, (Date.now() - operationsTimestamp(startedAt)) / 1000) : Number.NaN;
    const uptime = Number.isFinite(uptimeSeconds) ? formatResourceDuration(Math.floor(uptimeSeconds)) : operationsRead(box, "uptime", "—");
    const mods = operationsModifierValues(box, dashboard, state);
    const modifiers = "Gold " + mods.gold + " · XP " + mods.xp + " · Luck " + mods.luck;
    const spriteState = {
      skin: operationsFirstShared(shared, ["skin"]) || readTileSprite(box).skin,
      ctype: String(role || "").toLowerCase(),
      cx: operationsFirstShared(shared, ["cx"]) || readTileSprite(box).cx,
      fallback: name.slice(0, 2).toUpperCase(),
    };
    const active = /fight|combat|travel|mov|gather|hunt|bank|courier|patrol/i.test(status) || target !== "None" || state.moving === true || state.runtimeActive === true;
    return {
      box,
      name,
      shared,
      role,
      realm,
      server,
      alive: sharedAlive,
      level: operationsFirstShared(shared, ["level"]) !== undefined ? String(operationsFirstShared(shared, ["level"])) : operationsRead(box, "level", "—"),
      uptime,
      health,
      mana,
      xp,
      inventory,
      gold,
      status,
      target,
      location,
      ping: Number.isFinite(Number(operationsFirstShared(shared, ["pingMs"]))) ? operationsFormatInteger(operationsFirstShared(shared, ["pingMs"])) + " ms" : operationsRead(box, "ping", "—"),
      goldRate,
      xpRate,
      ttl,
      mods,
      modifiers,
      connection: operationsFirstShared(shared, ["serverConnected"]) === true ? "Connected" : operationsFirstShared(shared, ["serverConnected"]) === false ? "Disconnected" : operationsRead(box, "connection", "—"),
      hpPotions: operationsHas(state, "hpPotionCount") || inventoryItems.length ? operationsFormatInteger(hpPotions) : operationsRead(box, "hp_potions", "—"),
      mpPotions: operationsHas(state, "mpPotionCount") || inventoryItems.length ? operationsFormatInteger(mpPotions) : operationsRead(box, "mp_potions", "—"),
      gear: equipment && typeof equipment === "object" ? String(Object.keys(equipment).filter((key) => equipment[key]).length) : operationsRead(box, "gear_count", "—"),
      effects: effects.length ? effects.join(", ") : operationsRead(box, "effects", "None"),
      effectRecords,
      nearby: operationsRead(box, "nearby", "—"),
      nearbyPlayers,
      inventoryItems: inventoryItems.length ? inventoryItems.map(operationsItemText).join(" · ") : operationsRead(box, "inventory_items", "Empty"),
      inventoryItemRecords: inventoryItems,
      inventorySlots: authoritativeInventorySlots.length ? authoritativeInventorySlots : inventoryItems,
      inventorySize,
      equipment,
      dps: Number.isFinite(dps) ? operationsFormatCompact(dps) : operationsRead(box, "dps_estimate", "N/A"),
      active,
      online: operationsOnlineStatus(sharedAlive, operationsFirstShared(shared, ["serverConnected"])),
      healthProgress: Number.isFinite(Number(hpValue)) && Number.isFinite(Number(maxHpValue)) ? { text: health, percent: Math.max(0, Math.min(100, Number(hpValue) * 100 / Number(maxHpValue))) } : operationsParseProgress(operationsRead(box, "health", "—")),
      manaProgress: Number.isFinite(Number(mpValue)) && Number.isFinite(Number(maxMpValue)) ? { text: mana, percent: Math.max(0, Math.min(100, Number(mpValue) * 100 / Number(maxMpValue))) } : operationsParseProgress(operationsRead(box, "mana", "—")),
      xpProgress: Number.isFinite(Number(xpValue)) && Number.isFinite(Number(maxXpValue)) ? { text: xp, percent: Math.max(0, Math.min(100, Number(xpValue) * 100 / Number(maxXpValue))) } : operationsParseProgress(operationsRead(box, "xp", "—")),
      goldNumber: Number.isFinite(Number(goldValue)) ? Number(goldValue) : operationsParseNumber(operationsRead(box, "gold", "")),
      xpNumber: Number.isFinite(Number(xpValue)) ? Number(xpValue) : operationsParseNumber(operationsRead(box, "xp", "")),
      xpRateNumber: effectiveXpRateNumber,
      goldRateNumber: effectiveGoldRateNumber,
      cc: operationsFirstShared(shared, ["cc"]) !== null && operationsFirstShared(shared, ["cc"]) !== undefined && operationsFirstShared(shared, ["maxCc"]) !== null && operationsFirstShared(shared, ["maxCc"]) !== undefined ? operationsPair(operationsFirstShared(shared, ["cc"]), operationsFirstShared(shared, ["maxCc"]), "—") : operationsRead(box, "cc", "—"),
      homeServer: operationsServerText(dashboard.homeServer),
      spriteState,
      activityEvents: operationsActivityRecords(shared?.activity, name),
    };
  }

  function operationsMinimalPausedSnapshot(name, state) {
    return {
      box: null,
      name,
      shared: {},
      role: "—",
      realm: "—",
      server: "—",
      alive: "Paused",
      level: "—",
      uptime: "—",
      health: "—",
      mana: "—",
      xp: "—",
      inventory: "—",
      gold: "—",
      status: state && state.stopped ? "Stopped" : "Paused",
      target: "None",
      location: "—",
      ping: "—",
      goldRate: "—",
      xpRate: "—",
      ttl: "—",
      modifiers: "—",
      connection: "Stopped",
      hpPotions: "—",
      mpPotions: "—",
      gear: "—",
      effects: "None",
      effectRecords: [],
      nearby: "—",
      nearbyPlayers: "None",
      inventoryItems: "Empty",
      inventoryItemRecords: [],
      inventorySlots: [],
      inventorySize: 0,
      equipment: {},
      dps: "N/A",
      active: false,
      online: false,
      healthProgress: { text: "—", percent: 0 },
      manaProgress: { text: "—", percent: 0 },
      xpProgress: { text: "—", percent: 0 },
      goldNumber: Number.NaN,
      xpNumber: Number.NaN,
      xpRateNumber: Number.NaN,
      goldRateNumber: Number.NaN,
      cc: "—",
      homeServer: "—",
      spriteState: { skin: "", ctype: "", cx: {}, fallback: String(name).slice(0, 2).toUpperCase() },
      activityEvents: [],
      paused: !(state && state.stopped),
      stopped: Boolean(state && state.stopped),
    };
  }

  function operationsPausedSnapshot(name, state, placeholder) {
    const cached = operationsLastSnapshots.get(name);
    const snapshot = cached
      ? { ...cached, box: placeholder }
      : operationsMinimalPausedSnapshot(name, state);
    snapshot.box = placeholder;
    snapshot.paused = !(state && state.stopped);
    snapshot.stopped = Boolean(state && state.stopped);
    snapshot.online = false;
    snapshot.active = false;
    snapshot.alive = snapshot.stopped ? "Stopped" : "Paused";
    snapshot.status = snapshot.stopped ? "Stopped" : "Paused";
    snapshot.connection = snapshot.stopped ? "Stopped" : "Paused";
    return snapshot;
  }

  function operationsPausedCharacterBox(snapshot, cachedBox) {
    const reusableBox = cachedBox && cachedBox.isConnected && cachedBox.classList.contains("caracal-ops-paused-placeholder")
      ? cachedBox
      : null;
    const box = reusableBox || (cachedBox ? cachedBox.cloneNode(true) : operationsMake("div", "box"));
    box.classList.add("caracal-ops-paused-placeholder");
    box.dataset.characterName = snapshot.name;
    box.querySelectorAll(".caracal-paused-banner").forEach((node) => node.remove());
    if (!reusableBox) {
      box.querySelectorAll(
        `[${CHARACTER_HUB_ATTR}], [${CHARACTER_SETTINGS_ATTR}], [${CHARACTER_CONTROL_ATTR}], [${CHARACTER_STOP_ATTR}]`,
      ).forEach((node) => node.remove());
    }
    const portrait = box.querySelector(".caracal-party-portrait");
    if (portrait) {
      delete portrait.dataset.equipmentWindowBound;
      delete portrait.dataset.spriteKey;
    }
    let nameNode = box.querySelector(".name .textDisplayValue");
    if (!nameNode) {
      const nameRow = operationsMake("div", "name");
      nameNode = operationsMake("span", "textDisplayValue", snapshot.name);
      nameRow.appendChild(nameNode);
      box.prepend(nameRow);
    } else {
      nameNode.textContent = snapshot.name;
    }
    const statusNode = box.querySelector(".current_status .textDisplayValue");
    if (statusNode) statusNode.textContent = snapshot.status;
    const banner = operationsMake("div", "caracal-paused-banner", snapshot.status + " · not running");
    box.appendChild(banner);
    return box;
  }

  function operationsCatalogToken(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function operationsCatalogDistance(left, right) {
    const a = operationsCatalogToken(left);
    const b = operationsCatalogToken(right);
    if (a === b) return 0;
    if (!a || !b) return Math.max(a.length, b.length);
    const row = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      let previous = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j += 1) {
        const saved = row[j];
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + cost);
        previous = saved;
      }
    }
    return row[b.length];
  }

  function operationsCatalogCandidates() {
    const candidates = [];
    const seen = new Set();
    const add = (id, definition, item = null) => {
      const key = String(id || "");
      if (!key || !definition || seen.has(key)) return;
      seen.add(key);
      candidates.push({ id: key, definition, item });
    };
    Object.entries(window.G?.items || {}).forEach(([id, definition]) => add(id, definition));
    operationsCatalogItems.forEach((item) => add(item?.id, item?.definition || item, item));
    return candidates;
  }

  function operationsCatalogRecord(name) {
    const key = String(name || "");
    if (!key) return null;
    const alias = OPERATIONS_CATALOG_ALIASES[key.toLowerCase()] || key;
    const direct = window.G?.items?.[alias];
    if (direct) return { id: alias, definition: direct, item: null };

    const candidates = operationsCatalogCandidates();
    const exact = candidates.find((candidate) => candidate.id === alias || candidate.definition?.skin === alias || candidate.item?.skin === alias);
    if (exact) return exact;

    const token = operationsCatalogToken(alias);
    const named = candidates.filter((candidate) => operationsCatalogToken(candidate.definition?.name) === token || operationsCatalogToken(candidate.item?.name) === token);
    if (named.length === 1) return named[0];

    /**
     * Loot counters written by older scripts contain a few transposed or
     * human-readable keys (for example ringjs/ringsj and rawemerald/gem0).
     * Use a small, unique fuzzy match only after exact ID/name/skin matches.
     */
    const fuzzyUnique = (field) => {
      const ranked = candidates
        .map((candidate) => ({ candidate, distance: operationsCatalogDistance(key, field(candidate)) }))
        .sort((left, right) => left.distance - right.distance);
      return ranked.length && ranked[0].distance <= 2 && ranked[0].distance < (ranked[1]?.distance ?? Infinity) ? ranked[0].candidate : null;
    };
    return fuzzyUnique((candidate) => candidate.id)
      || fuzzyUnique((candidate) => candidate.definition?.skin)
      || fuzzyUnique((candidate) => candidate.definition?.name)
      || null;
  }

  function operationsCatalogDefinition(name) {
    const key = String(name || "");
    const record = operationsCatalogRecord(key);
    if (record?.definition) return record.definition;
    const conditions = window.G?.conditions;
    const skills = window.G?.skills;
    return (conditions && conditions[key]) || (skills && skills[key]) || null;
  }

  function operationsCatalogLabel(name, fallback = "item") {
    const record = operationsCatalogRecord(name);
    return record?.definition?.name || record?.item?.name || String(name || fallback);
  }

  function operationsLoadCatalog() {
    if (operationsCatalogItems.length || operationsCatalogMonsters.length) return Promise.resolve(operationsCatalogItems);
    if (operationsCatalogLoad) return operationsCatalogLoad;
    operationsCatalogLoad = fetch(OPERATIONS_GAME_DATA_ENDPOINT, { cache: "no-store", credentials: "same-origin" })
      .then((response) => response.json().catch(() => ({})).then((payload) => {
        if (!response.ok || payload.ok !== true || !Array.isArray(payload.items)) throw new Error(payload.error || "Game item catalog unavailable");
        operationsCatalogItems = payload.items;
        operationsCatalogMonsters = Array.isArray(payload.bestiary) ? payload.bestiary : [];
        return operationsCatalogItems;
      }))
      .catch((error) => {
        console.debug("CaracAL item catalog unavailable", error);
        return operationsCatalogItems;
      })
      .finally(() => { operationsCatalogLoad = null; });
    return operationsCatalogLoad;
  }

  function operationsNormalizeItemContainerMarkup(markup, size) {
    const cell = Number(size) || 36;
    return String(markup || "")
      .replace(
        "margin: 2px; border: 2px solid",
        "margin: 0; box-sizing: border-box; border: 2px solid",
      )
      .replace(
        "background: black; position: absolute; bottom: -2px; left: -2px; border: 2px solid",
        `background: black; position: absolute; bottom: 0; left: 0; width: ${cell + 6}px; height: ${cell + 6}px; box-sizing: border-box; border: 2px solid`,
      )
      .replace(/border:\s*2px solid [^;]+;?/g, "border: 0;");
  }

  function operationsRenderCatalogIcon(target, skin, actual) {
    target.replaceChildren();
    const visualSkin = String(skin || "");
    if (!visualSkin) return false;
    try {
      const record = operationsCatalogRecord(visualSkin);
      const definition = record?.definition || operationsCatalogDefinition(visualSkin);
      const directPosition = window.G?.positions?.[visualSkin];
      const resolvedSkin = String(directPosition ? visualSkin : definition?.skin || visualSkin);
      const itemSize = actual ? 36 : 24;
      let markup = "";
      if (actual && typeof window.item_container === "function") {
        markup = window.item_container({ skin: resolvedSkin, size: itemSize, draggable: false }, { name: actual.name });
        markup = operationsNormalizeItemContainerMarkup(markup, itemSize);
      } else if (typeof window.item_container === "function" && window.G?.positions?.[resolvedSkin]) {
        markup = window.item_container({ skin: resolvedSkin, size: itemSize, draggable: false });
      } else if (typeof window.sprite === "function") {
        markup = window.sprite(resolvedSkin, { scale: 1.15, width: 24, height: 28, overflow: true });
      }
      target.innerHTML = markup || "";
      normalizeGameMarkupImages(target);
      return Boolean(target.querySelector("img") || target.firstElementChild);
    } catch (_) {
      target.replaceChildren();
      return false;
    }
  }

  function closeEquipmentWindow() {
    if (!equipmentWindow) return;
    const modal = equipmentWindow;
    equipmentWindow = null;
    if (modal._caracalEscapeHandler) document.removeEventListener("keydown", modal._caracalEscapeHandler);
    modal.remove();
  }

  function operationsEquipmentSlots(equipment) {
    const source = equipment?.slots && typeof equipment.slots === "object" ? equipment.slots : equipment || {};
    const order = [
      ["earring1", "Earring 1"],
      ["helmet", "Helmet"],
      ["earring2", "Earring 2"],
      ["amulet", "Amulet"],
      ["mainhand", "Main hand"],
      ["chest", "Chest"],
      ["offhand", "Off hand"],
      ["cape", "Cape"],
      ["ring1", "Ring 1"],
      ["pants", "Pants"],
      ["ring2", "Ring 2"],
      ["orb", "Orb"],
      ["belt", "Belt"],
      ["shoes", "Shoes"],
      ["gloves", "Gloves"],
      ["elixir", "Elixir"],
    ];
    return order.map(([key, label]) => {
      const raw = source[key];
      if (!raw) return { key, label, item: null };
      const item = typeof raw === "object" ? { ...raw } : { name: String(raw) };
      const name = String(item.name || item.skin || "").trim();
      if (!name) return { key, label, item: null };
      const levelValue = Number(item.level ?? item.upgradeLevel ?? 0);
      const quantityValue = Number(item.q ?? item.quantity ?? 1);
      return {
        key,
        label,
        item: {
          ...item,
          name,
          skin: item.skin || name,
          level: Number.isFinite(levelValue) ? levelValue : 0,
          q: Number.isFinite(quantityValue) && quantityValue > 0 ? quantityValue : 1,
        },
      };
    });
  }

  function openEquipmentWindow(snapshot) {
    closeEquipmentWindow();
    const modal = operationsMake("div", "caracal-equipment-modal");
    const panel = operationsMake("section", "caracal-equipment-window");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", `${snapshot?.name || "Character"} equipped equipment`);
    const header = operationsMake("div", "caracal-equipment-header");
    const title = operationsMake("div", "caracal-equipment-title", snapshot?.name || "Character");
    const close = operationsMake("button", "caracal-equipment-close", "×");
    close.type = "button";
    close.title = "Close equipment window";
    close.setAttribute("aria-label", "Close equipment window");
    close.addEventListener("click", closeEquipmentWindow);
    header.append(title, close);
    const grid = operationsMake("div", "caracal-equipment-grid");
    operationsEquipmentSlots(snapshot?.equipment).forEach((entry) => {
      const item = entry.item;
      const slot = operationsMake("div", `caracal-equipment-slot${item ? "" : " empty"}`);
      const label = item ? operationsCatalogLabel(item.name, item.name) : "Empty";
      const suffix = item?.level ? ` +${item.level}` : "";
      slot.title = `${entry.label}: ${label}${suffix}`;
      slot.setAttribute("aria-label", `${entry.label}: ${item ? `${label}${suffix}` : "Empty"}`);
      if (item) {
        const icon = operationsMake("span", "caracal-equipment-slot-icon", String(label || "?").slice(0, 2).toUpperCase());
        icon.setAttribute("aria-hidden", "true");
        const definition = operationsCatalogDefinition(item.name);
        const hasIcon = operationsRenderCatalogIcon(icon, item.skin || definition?.skin || item.name, item);
        if (!hasIcon) icon.textContent = String(label || "?").slice(0, 2).toUpperCase();
        slot.appendChild(icon);
        if (item.level) slot.appendChild(operationsMake("span", "caracal-equipment-slot-level", `+${item.level}`));
        if (item.q > 1) slot.appendChild(operationsMake("span", "caracal-equipment-slot-quantity", String(item.q)));
        slot.appendChild(operationsMake("span", "caracal-equipment-slot-label", label));
      }
      grid.appendChild(slot);
    });
    panel.append(header, grid);
    modal.appendChild(panel);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeEquipmentWindow();
    });
    modal._caracalEscapeHandler = (event) => {
      if (event.key === "Escape") closeEquipmentWindow();
    };
    document.addEventListener("keydown", modal._caracalEscapeHandler);
    document.body.appendChild(modal);
    equipmentWindow = modal;
    close.focus();
    if (snapshot?.equipment && (typeof window.sprite !== "function" || !window.G?.sprites)) {
      ensureSpriteRenderer().then(() => {
        if (equipmentWindow === modal && modal.isConnected) openEquipmentWindow(snapshot);
      }).catch(() => { });
    }
  }

  function operationsDetailChip(list, label, skin, suffix, title) {
    const chip = operationsMake("button", "caracal-tile-detail-chip");
    chip.type = "button";
    const fullLabel = `${label || "item"}${suffix || ""}`;
    if (title || fullLabel) {
      chip.title = title ? `${fullLabel} (${title})` : fullLabel;
      chip.setAttribute("aria-label", fullLabel);
    }
    const icon = operationsMake("span", "caracal-tile-detail-icon", String(label || "?").slice(0, 2).toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    const hasIcon = operationsRenderCatalogIcon(icon, skin);
    if (!hasIcon) icon.textContent = String(label || "?").slice(0, 2).toUpperCase();
    const text = operationsMake("span", "caracal-tile-detail-chip-text", fullLabel);
    text.setAttribute("aria-hidden", "true");
    const popup = operationsMake("span", "caracal-tile-detail-chip-popup", fullLabel);
    popup.hidden = true;
    popup.setAttribute("aria-hidden", "true");
    const closeOtherPopups = () => {
      list.querySelectorAll(".caracal-tile-detail-chip.is-open").forEach((other) => {
        if (other !== chip) {
          other.classList.remove("is-open");
          const otherPopup = other.querySelector(".caracal-tile-detail-chip-popup");
          if (otherPopup) otherPopup.hidden = true;
        }
      });
    };
    const togglePopup = () => {
      const open = !popup.hidden;
      closeOtherPopups();
      popup.hidden = open;
      chip.classList.toggle("is-open", !open);
    };
    chip.addEventListener("click", togglePopup);
    chip.append(icon, text, popup);
    list.appendChild(chip);
    return hasIcon;
  }

  function operationsInventorySlot(item, index, list) {
    const slot = operationsMake("button", "caracal-tile-inventory-slot");
    slot.type = "button";
    if (!item) {
      slot.disabled = true;
      slot.title = `Empty slot ${index + 1}`;
      slot.setAttribute("aria-label", `Empty inventory slot ${index + 1}`);
      return slot;
    }
    const definition = operationsCatalogDefinition(item.name);
    const label = operationsCatalogLabel(item.name, item.name);
    const suffix = `${item.level ? ` +${item.level}` : ""}${item.q > 1 ? ` ×${item.q}` : ""}`;
    const fullLabel = `${label}${suffix}`;
    slot.title = fullLabel;
    slot.setAttribute("aria-label", `Inventory slot ${index + 1}: ${fullLabel}`);
    const icon = operationsMake("span", "caracal-tile-inventory-icon", String(label || "?").slice(0, 2).toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    const hasIcon = operationsRenderCatalogIcon(icon, item.skin || definition?.skin || item.name, item);
    if (!hasIcon) icon.textContent = String(label || "?").slice(0, 2).toUpperCase();
    slot.dataset.iconRendered = hasIcon ? "1" : "0";
    slot.appendChild(icon);
    if (item.level) slot.appendChild(operationsMake("span", "caracal-tile-inventory-level", `+${item.level}`));
    if (item.q > 1) slot.appendChild(operationsMake("span", "caracal-tile-inventory-quantity", String(item.q)));
    const name = operationsMake("span", "caracal-tile-inventory-name", fullLabel);
    name.hidden = true;
    name.setAttribute("aria-hidden", "true");
    slot.appendChild(name);
    slot.addEventListener("click", () => {
      list.querySelectorAll(".caracal-tile-inventory-slot.is-open").forEach((other) => {
        if (other !== slot) {
          other.classList.remove("is-open");
          const otherName = other.querySelector(".caracal-tile-inventory-name");
          if (otherName) otherName.hidden = true;
        }
      });
      const open = !name.hidden;
      name.hidden = open;
      slot.classList.toggle("is-open", !open);
    });
    return slot;
  }

  function renderPartyTileDetails(box, force = false) {
    const snapshot = operationsSnapshot(box);
    const nearbyNode = box.querySelector(".textDisplay.nearby");
    if (nearbyNode) {
      nearbyNode.style.setProperty("display", "none", "important");
      nearbyNode.setAttribute("aria-hidden", "true");
    }
    let details = box.querySelector(".caracal-tile-details");
    if (!details) {
      details = operationsMake("div", "caracal-tile-details");
      const minimap = box.querySelector(".minimap");
      if (minimap) box.insertBefore(details, minimap);
      else box.appendChild(details);
    }
    const key = JSON.stringify({
      dps: snapshot.dps,
      nearbyPlayers: snapshot.nearbyPlayers,
      target: snapshot.target,
      effects: snapshot.effectRecords,
      inventory: snapshot.inventorySlots,
      inventorySize: snapshot.inventorySize,
    });
    if (!force && details.dataset.detailKey === key) return;
    if (details.dataset.detailKey !== key) delete details.dataset.iconsAttempted;
    details.dataset.detailKey = key;
    details.replaceChildren();
    let renderedIcons = 0;
    const visualRecords = snapshot.effectRecords.length + snapshot.inventoryItemRecords.length;

    const nearbySection = operationsMake("section", "caracal-tile-detail-section caracal-tile-nearby-section");
    nearbySection.append(
      operationsMake("div", "caracal-tile-detail-label", "Nearby:"),
      operationsMake("div", "caracal-tile-detail-target", snapshot.nearbyPlayers),
    );
    details.appendChild(nearbySection);

    const targetSection = operationsMake("section", "caracal-tile-detail-section");
    targetSection.append(
      operationsMake("div", "caracal-tile-detail-label", "Target"),
      operationsMake("div", "caracal-tile-detail-target", snapshot.target),
    );
    details.appendChild(targetSection);

    const effectsSection = operationsMake("section", "caracal-tile-detail-section");
    effectsSection.appendChild(operationsMake("div", "caracal-tile-detail-label", "Effects"));
    const effectsList = operationsMake("div", "caracal-tile-detail-list");
    snapshot.effectRecords.forEach((effect) => {
      const definition = operationsCatalogDefinition(effect.name);
      const label = operationsCatalogLabel(effect.name, effect.name);
      const suffix = `${effect.stacks && effect.stacks > 1 ? ` ×${effect.stacks}` : ""}${effect.remainingMs !== null ? ` · ${formatResourceDuration(Math.max(1, Math.ceil(effect.remainingMs / 1000)))}` : ""}`;
      if (operationsDetailChip(effectsList, label, effect.skin || definition?.skin || effect.name, suffix, effect.name)) renderedIcons += 1;
    });
    if (!effectsList.childElementCount) effectsList.appendChild(operationsMake("span", "caracal-tile-detail-empty", "None"));
    effectsSection.appendChild(effectsList);
    details.appendChild(effectsSection);

    const inventorySection = operationsMake("section", "caracal-tile-detail-section");
    inventorySection.appendChild(operationsMake("div", "caracal-tile-detail-label", "Inventory"));
    const inventoryList = operationsMake("div", "caracal-tile-inventory-grid");
    const inventorySlotCount = Math.max(Number(snapshot.inventorySize) || 0, snapshot.inventorySlots.length);
    for (let index = 0; index < inventorySlotCount; index += 1) {
      const item = snapshot.inventorySlots[index] || null;
      const slot = operationsInventorySlot(item, index, inventoryList);
      if (item && slot.dataset.iconRendered === "1") renderedIcons += 1;
      inventoryList.appendChild(slot);
    }
    if (!inventoryList.childElementCount) inventoryList.appendChild(operationsMake("span", "caracal-tile-detail-empty", "Empty"));
    inventorySection.appendChild(inventoryList);
    details.appendChild(inventorySection);

    if (visualRecords && renderedIcons < visualRecords && !details.dataset.iconsAttempted) {
      details.dataset.iconsAttempted = "1";
      ensureSpriteRenderer().then(() => {
        if (box.isConnected) renderPartyTileDetails(box, true);
      }).catch(() => { });
    }
  }

  async function refreshOperationsStorage() {
    if (operationsStorageRefresh) return operationsStorageRefresh;
    const isLite = typeof operationsLayoutMode !== "undefined" && operationsLayoutMode === "live";
    const known = operationsStorageSnapshot?.lite === isLite ? operationsStorageSnapshot.revision : "";
    const endpoint = `${OPERATIONS_STORAGE_ENDPOINT}?${isLite ? "lite=1&" : ""}since=${encodeURIComponent(known || "")}&revision=${encodeURIComponent(known || "")}`;
    operationsStorageRefresh = operationsFetchJsonDeadline(endpoint, { cache: "no-store" })
      .then(({ response, payload }) => {
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared character storage is unavailable");
        if (payload.changed === false && operationsStorageSnapshot) return;
        if (payload.base) {
          if (operationsStorageSnapshot?.revision !== payload.base || operationsStorageSnapshot.lite !== isLite) {
            operationsStorageSnapshot = operationsStorageSnapshot && { ...operationsStorageSnapshot, revision: "" };
            return;
          }
          const bankTabs = (entries) => JSON.stringify(operationsStoredObject(entries, "CaracAL.Bank.v2")?.tabs);
          if (payload.entries["CaracAL.Bank.v2"] && bankTabs(payload.entries) !== bankTabs(operationsStorageSnapshot.entries)) operationsBankMovedAt = Date.now();
          payload.entries = { ...operationsStorageSnapshot.entries, ...payload.entries };
          (payload.removed || []).forEach((key) => { delete payload.entries[key]; });
        }
        operationsStorageSnapshot = { ...payload, lite: isLite };
        bindPartyFrameTiles();
        renderOperationsDashboard();
      })
      .catch((error) => {
        console.debug("CaracAL shared character storage unavailable", error);
      })
      .finally(() => {
        operationsStorageRefresh = null;
      });
    return operationsStorageRefresh;
  }

  function operationsRecordActivity(snapshot) {
    const previous = operationsPrevious.get(snapshot.name);
    let recorded = false;
    let recordedEvent = null;
    if (!previous) {
      if (operationsActivityHydrated && !operationsActivity.some((event) => event.name === snapshot.name)) {
        recordedEvent = { name: snapshot.name, message: "Monitor connected", time: new Date() };
        operationsActivity.unshift(recordedEvent);
        recorded = true;
      }
    } else {
      const changes = [];
      if (previous.status !== snapshot.status) changes.push(`status: ${snapshot.status}`);
      if (previous.target !== snapshot.target) changes.push(`target: ${snapshot.target}`);
      if (previous.location !== snapshot.location) changes.push(`location: ${snapshot.location}`);
      if (changes.length) {
        recordedEvent = { name: snapshot.name, message: changes.join(" · "), time: new Date() };
        operationsActivity.unshift(recordedEvent);
        recorded = true;
      }
    }
    operationsPrevious.set(snapshot.name, {
      status: snapshot.status,
      target: snapshot.target,
      location: snapshot.location,
    });
    const charEvents = Array.isArray(snapshot.activityEvents) ? snapshot.activityEvents : [];
    if (charEvents.length) {
      let seen = operationsSeenCharActivity.get(snapshot.name);
      const isSeed = !seen;
      if (!seen) {
        seen = new Set();
        operationsSeenCharActivity.set(snapshot.name, seen);
      }
      charEvents.slice(0, 20).reverse().forEach((ev) => {
        const msg = String(ev?.message || "").trim();
        const at = ev?.time instanceof Date ? ev.time.getTime() : 0;
        if (!msg) return;
        const key = `${at}\u0000${msg}`;
        if (seen.has(key)) return;
        seen.add(key);
        if (seen.size > 400) {
          const oldest = seen.values().next().value;
          seen.delete(oldest);
        }
        if (isSeed) return;
        const entry = { name: snapshot.name, message: msg, time: ev?.time instanceof Date ? ev.time : new Date() };
        operationsActivity.unshift(entry);
        operationsTrimActivity();
        operationsPersistActivity(entry);
      });
    }
    if (recorded) {
      operationsTrimActivity();
      operationsPersistActivity(recordedEvent);
    }
  }

  function operationsCharacterActivityEvents(name, snapshot = null) {
    const stored = Array.isArray(snapshot?.activityEvents) ? snapshot.activityEvents : [];
    const live = operationsActivity.filter((event) => event.name === name);
    const seen = new Set();
    return [...stored, ...live]
      .filter((event) => {
        const key = `${event.time.toISOString()}\u0000${event.message}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((left, right) => right.time.getTime() - left.time.getTime())
      .slice(0, 25);
  }

  function operationsCharacterActivityKey(name, snapshot = null) {
    return operationsCharacterActivityEvents(name, snapshot)
      .map((event) => `${event.time.toISOString()}\u0000${event.message}`)
      .join("\u0001");
  }

  function operationsCharacterActivityTile(snapshot) {
    const tile = operationsMake("article", "caracal-character-activity");
    tile.dataset.characterName = snapshot.name;
    tile.dataset.activityKey = operationsCharacterActivityKey(snapshot.name, snapshot);
    const head = operationsMake("div", "caracal-character-activity-head");
    head.append(
      operationsMake("div", "caracal-character-activity-title", `${snapshot.name} · live activity`),
      operationsMake("div", "caracal-character-activity-live", snapshot.stopped ? "Stopped" : snapshot.paused ? "Paused" : snapshot.online ? "Live" : "Offline"),
    );

    const history = operationsMake("div", "caracal-character-activity-history");
    operationsCharacterActivityEvents(snapshot.name, snapshot).forEach((event) => {
      const row = operationsMake("div", "caracal-character-activity-event");
      row.append(
        operationsMake("span", "caracal-character-activity-event-time", event.time.toLocaleTimeString()),
        operationsMake("span", "caracal-character-activity-event-message", event.message),
      );
      history.appendChild(row);
    });
    if (!history.childElementCount) {
      history.appendChild(operationsMake("div", "caracal-ops-muted", "Waiting for live status changes…"));
    }

    tile.append(head, history);
    return tile;
  }

  function operationsRefreshCharacterActivityTiles(container, snapshots) {
    if (!container) return;
    const tiles = new Map(Array.from(container.querySelectorAll(":scope > .caracal-character-activity")).map((tile) => [tile.dataset.characterName, tile]));
    snapshots.forEach((snapshot) => {
      const tile = tiles.get(snapshot.name);
      if (!tile) return;
      const live = tile.querySelector(".caracal-character-activity-live");
      if (live) live.textContent = snapshot.online ? "Live" : "Offline";
      const history = tile.querySelector(".caracal-character-activity-history");
      const activityKey = operationsCharacterActivityKey(snapshot.name, snapshot);
      if (!history || tile.dataset.activityKey === activityKey) return;
      const wasAtBottom = history.scrollHeight - history.scrollTop - history.clientHeight <= 8;
      const savedScroll = history.scrollTop;
      history.replaceChildren();
      operationsCharacterActivityEvents(snapshot.name, snapshot).forEach((event) => {
        const row = operationsMake("div", "caracal-character-activity-event");
        row.append(
          operationsMake("span", "caracal-character-activity-event-time", event.time.toLocaleTimeString()),
          operationsMake("span", "caracal-character-activity-event-message", event.message),
        );
        history.appendChild(row);
      });
      if (!history.childElementCount) history.appendChild(operationsMake("div", "caracal-ops-muted", "Waiting for live status changes…"));
      history.scrollTop = wasAtBottom ? history.scrollHeight : Math.min(savedScroll, history.scrollHeight);
      tile.dataset.activityKey = activityKey;
    });
  }

  function operationsPanel(title, className) {
    const panel = operationsMake("section", `caracal-ops-panel ${className || ""}`.trim());
    panel.appendChild(operationsMake("div", "caracal-ops-section-title", title));
    return panel;
  }

  /**
   * Trio-wide hourly rate. The earned totals are the sum of each member's own counters, and each member's rate is measured against that
   * member's own (persisted) session start, so the sum of the member rates is the matching Trio rate. The merchant-published Trio
   * rate divides the same totals by the merchant's own session length, which is wrong whenever that session start is missing (0) or
   * much newer than the members' sessions, so it is only used when no member rate is available.
   */
  function operationsTrioRate(trio, snapshots, kind) {
    const key = kind === "xp" ? "xpRateNumber" : "goldRateNumber";
    let sum = 0;
    let any = false;
    snapshots.forEach((snapshot) => {
      const value = snapshot && snapshot[key];
      if (Number.isFinite(value)) { sum += value; any = true; }
    });
    if (any) return sum;
    const published = Number(kind === "xp" ? trio?.xpPerHour : trio?.goldPerHour);
    return Number.isFinite(published) ? published : 0;
  }

  function operationsTrioRecord(snapshots) {
    return snapshots.map((snapshot) => snapshot.shared?.trio).find((record) => record && Object.keys(record).length) || null;
  }

  function operationsCurrentCharacterUptime(snapshot) {
    const monitorUptime = operationsRead(snapshot?.box, "uptime", "");
    const monitorUptimeSeconds = operationsDurationSeconds(monitorUptime);
    if (Number.isFinite(monitorUptimeSeconds) && monitorUptimeSeconds >= 0) {
      return { seconds: monitorUptimeSeconds, text: monitorUptime };
    }
    return null;
  }

  function operationsSessionSummary(snapshots) {
    const trio = operationsTrioRecord(snapshots);
    const liveUptimes = snapshots
      .filter((snapshot) => snapshot.online)
      .map(operationsCurrentCharacterUptime)
      .filter((uptime) => uptime && Number.isFinite(uptime.seconds) && uptime.seconds >= 0);
    const longestUptime = liveUptimes.reduce((longest, uptime) => !longest || uptime.seconds > longest.seconds ? uptime : longest, null);
    if (trio) {
      return {
        longestUptimeText: longestUptime?.text || "—",
        goldEarned: operationsSessionGoldValue(trio),
        xpEarned: operationsSessionXpValue(trio),
      };
    }
    const summary = { longestUptimeText: longestUptime?.text || "—", goldEarned: null, xpEarned: null };
    let gold = 0;
    let xp = 0;
    let hasGold = false;
    let hasXp = false;
    snapshots.forEach((snapshot) => {
      const metrics = snapshot.shared?.metrics;
      if (!metrics || typeof metrics !== "object") return;
      const metricGold = operationsSessionGoldValue(metrics);
      if (metricGold !== null) {
        gold += metricGold;
        hasGold = true;
      }
      const metricXp = operationsSessionXpValue(metrics);
      if (metricXp !== null) {
        xp += metricXp;
        hasXp = true;
      }
    });
    summary.goldEarned = hasGold ? gold : null;
    summary.xpEarned = hasXp ? xp : null;
    return summary;
  }

  function operationsCollectionCard(name, value, meta) {
    const card = operationsMake("div", "caracal-ops-collection-card");
    const icon = operationsMake("span", "caracal-ops-collection-icon", String(name || "item").slice(0, 2).toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    const visualName = operationsCatalogLabel(name, name);
    const header = operationsMake("div", "caracal-ops-collection-header");
    const nameNode = operationsMake("div", "caracal-ops-collection-name", visualName);
    header.append(icon, nameNode);
    card.title = String(name || visualName);
    card.appendChild(header);
    if (!operationsRenderCatalogIcon(icon, name)) {
      icon.textContent = String(name || "item").slice(0, 2).toUpperCase();
    }
    Promise.all([operationsLoadCatalog(), ensureSpriteRenderer()]).then(() => {
      if (!icon.isConnected) return;
      nameNode.textContent = operationsCatalogLabel(name, name);
      if (!operationsRenderCatalogIcon(icon, name)) icon.textContent = String(name || "item").slice(0, 2).toUpperCase();
    }).catch(() => { });
    card.append(
      operationsMake("div", "caracal-ops-collection-value", value),
    );
    if (meta) card.appendChild(operationsMake("div", "caracal-ops-collection-meta", meta));
    return card;
  }

  function operationsTrackerNumeric(...values) {
    for (const value of values) {
      if (value === null || value === undefined || value === "") continue;
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
    return null;
  }

  function operationsEnsureTrackerCatalog() {
    if (operationsTrackerCatalogAttempted) return;
    const gameMonsters = Object.keys(window.G?.monsters || {});
    if (gameMonsters.length || operationsCatalogMonsters.length) return;
    operationsTrackerCatalogAttempted = true;
    Promise.all([
      operationsLoadCatalog().catch(() => null),
      ensureSpriteRenderer().catch(() => null),
    ]).then(() => {
      const panel = document.querySelector(".caracal-ops-tracker-panel");
      if (panel?._caracalSnapshots) {
        const trackerScroll = operationsTrackerScrollPosition(panel);
        const nextPanel = operationsTrackerPanel(panel._caracalSnapshots);
        panel.replaceWith(nextPanel);
        operationsRestoreTrackerScroll(nextPanel, trackerScroll);
      }
    });
  }

  function operationsTrackerMonsterCatalog() {
    const catalog = new Map();
    const add = (id, raw) => {
      const value = raw && typeof raw === "object" ? raw : {};
      const definition = value.definition && typeof value.definition === "object" ? value.definition : value;
      const monsterId = String(id || value.id || "").trim();
      if (!monsterId || !definition || typeof definition !== "object") return;
      if ((definition.cute && !definition.achievements) || definition.unlist) return;
      catalog.set(monsterId, {
        id: monsterId,
        name: String(value.name || definition.name || monsterId),
        skin: String(value.skin || definition.skin || monsterId),
        drops: Array.isArray(value.drops) ? value.drops : null,
        homeServerDrops: Array.isArray(value.homeServerDrops) ? value.homeServerDrops : null,
        definition,
      });
    };
    Object.entries(window.G?.monsters || {}).forEach(([id, definition]) => add(id, definition));
    operationsCatalogMonsters.forEach((monster) => add(monster?.id, monster));
    return catalog;
  }

  function operationsTrackerRecord(snapshots) {
    const trio = operationsTrioRecord(snapshots) || {};
    const merchant = snapshots.find((snapshot) => snapshot.name === MERCHANT_NAME)?.shared || {};
    const dashboard = merchant.dashboard || {};
    const state = merchant.state || {};
    const tracktrix = trio.tracktrix || merchant.tracktrix || dashboard.tracktrix || state.tracktrix || {};
    const exchangeRecord = merchant.exchange || {};
    const trackerCandidate = (tracktrix.available === true && tracktrix) || trio.monsterTracker || tracktrix.monsterTracker || tracktrix.tracker || dashboard.monsterTracker || state.monsterTracker || tracktrix;
    const tracker = trackerCandidate && (Array.isArray(trackerCandidate.monsters) || Array.isArray(trackerCandidate.entries) || trackerCandidate.scores || trackerCandidate.observations || trackerCandidate.available !== undefined) ? trackerCandidate : {};
    const exchangeCandidate = (exchangeRecord.available === true && { ...exchangeRecord, items: exchangeRecord.exchanges }) || trio.merchantExchange || tracktrix.merchantExchange || tracktrix.exchange || dashboard.merchantExchange || state.merchantExchange || {};
    const exchange = exchangeCandidate && (Array.isArray(exchangeCandidate.items) || Array.isArray(exchangeCandidate.entries) || Array.isArray(exchangeCandidate.listings) || exchangeCandidate.items) ? exchangeCandidate : (Array.isArray(exchangeRecord.exchanges) ? { ...exchangeRecord, items: exchangeRecord.exchanges } : exchangeRecord);
    return {
      trio,
      tracker,
      exchange,
    };
  }

  function operationsTrackerMonsterRows(snapshots) {
    const { trio, tracker } = operationsTrackerRecord(snapshots);
    const killsByMonster = trio.killsByMonster && typeof trio.killsByMonster === "object" ? trio.killsByMonster : {};
    const scores = tracker.scores && typeof tracker.scores === "object" ? tracker.scores : {};
    const observations = tracker.observations && typeof tracker.observations === "object" ? tracker.observations : {};
    const metadata = tracker.metadata && typeof tracker.metadata === "object" ? tracker.metadata : {};
    const maxMonsters = tracker.max?.monsters && typeof tracker.max.monsters === "object"
      ? tracker.max.monsters
      : metadata.max?.monsters && typeof metadata.max.monsters === "object"
        ? metadata.max.monsters
        : {};
    const drops = tracker.drops && typeof tracker.drops === "object"
      ? tracker.drops
      : metadata.drops && typeof metadata.drops === "object"
        ? metadata.drops
        : {};
    const dropsHome = tracker.drops_home && typeof tracker.drops_home === "object"
      ? tracker.drops_home
      : metadata.dropsHome && typeof metadata.dropsHome === "object"
        ? metadata.dropsHome
        : {};
    const monstersHomeServer = tracker.monsters_home_server && typeof tracker.monsters_home_server === "object"
      ? tracker.monsters_home_server
      : metadata.monstersHomeServer && typeof metadata.monstersHomeServer === "object"
        ? metadata.monstersHomeServer
        : {};
    const rows = new Map();
    const upsert = (key, raw, fallbackKills, fallbackScore) => {
      const record = raw && typeof raw === "object" ? raw : {};
      const id = String(record.id || record.monster || record.mtype || key || "").trim();
      const name = String(record.name || record.monsterName || record.mtypeName || id || "").trim();
      if (!name) return;
      const rowKey = id.toLowerCase() || name.toLowerCase();
      const previous = rows.get(rowKey) || {
        id,
        name,
        skin: name,
        kills: null,
        score: null,
        maxScore: null,
        maxOwner: null,
        drops: null,
        homeServerDrops: null,
        homeServerDropMetadata: null,
        record: {},
      };
      previous.id = id || previous.id;
      if (record.name || record.monsterName || record.mtypeName) previous.name = name;
      previous.skin = record.skin || record.monsterSkin || record.sprite || record.icon || previous.skin || name;
      const kills = operationsTrackerNumeric(record.kills, record.killCount, record.count, fallbackKills);
      const score = operationsTrackerNumeric(record.score, record.points, record.value, fallbackScore);
      if (kills !== null) previous.kills = kills;
      if (score !== null) previous.score = score;
      const maxEntry = record.maxScore !== undefined
        ? [record.maxScore, record.maxOwner]
        : maxMonsters[id] || maxMonsters[key];
      if (Array.isArray(maxEntry)) {
        const maxScore = operationsTrackerNumeric(maxEntry[0]);
        if (maxScore !== null) previous.maxScore = maxScore;
        if (maxEntry[1] !== null && maxEntry[1] !== undefined && maxEntry[1] !== "") previous.maxOwner = String(maxEntry[1]);
      }
      const regularDrops = record.drops !== undefined ? record.drops : drops[id] ?? drops[key];
      const homeDrops = record.homeServerDrops !== undefined ? record.homeServerDrops : dropsHome[id] ?? dropsHome[key];
      const homeDropMetadata = record.homeServerDropMetadata !== undefined
        ? record.homeServerDropMetadata
        : monstersHomeServer[id] ?? monstersHomeServer[key];
      if (regularDrops !== undefined) previous.drops = regularDrops;
      if (homeDrops !== undefined) previous.homeServerDrops = homeDrops;
      if (homeDropMetadata !== undefined) previous.homeServerDropMetadata = homeDropMetadata;
      previous.record = { ...previous.record, ...record };
      rows.set(rowKey, previous);
    };

    const includeCatalog = tracker.available === true || Object.keys(tracker).length > 0;
    if (includeCatalog) operationsTrackerMonsterCatalog().forEach((record) => upsert(record.id, record, 0, null));
    if (Array.isArray(tracker.monsters)) tracker.monsters.forEach((record) => upsert(record?.name || record?.monster || record?.id, record));
    if (Array.isArray(tracker.entries)) tracker.entries.forEach((record) => upsert(record?.name || record?.monster || record?.id, record));
    Object.entries(killsByMonster).forEach(([name, value]) => upsert(name, null, value, null));
    Object.entries(scores).forEach(([name, value]) => {
      const score = value && typeof value === "object" ? value.score ?? value.points ?? value.value : value;
      upsert(name, value, null, score);
    });
    Object.entries(observations).forEach(([name, value]) => upsert(name, value, null, null));

    return Array.from(rows.values()).sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
  }

  function operationsTrackerExchangeRows(snapshots) {
    const { exchange } = operationsTrackerRecord(snapshots);
    const rows = new Map();
    const upsert = (key, raw, fallbackCount) => {
      const record = raw && typeof raw === "object" ? raw : {};
      const id = String(record.id || key || record.item || record.itemName || "").trim();
      const name = String(record.name || record.item || record.itemName || record.id || key || "").trim();
      if (!name) return;
      const count = operationsTrackerNumeric(record.count, record.quantity, record.total, record.amount, record.value, record.exchangeCount, fallbackCount);
      if (count === null) return;
      const rowKey = id.toLowerCase() || name.toLowerCase();
      const previous = rows.get(rowKey) || { id, name, itemId: id, level: null, skin: name, count: 0, requiredQuantity: null, quantity: null, record: {} };
      previous.id = id || previous.id;
      previous.name = name || previous.name;
      previous.itemId = record.itemId || previous.itemId || id;
      previous.level = record.level !== undefined ? record.level : previous.level;
      previous.skin = record.skin || record.itemSkin || record.sprite || previous.skin || name;
      previous.count = count;
      if (record.requiredQuantity !== undefined) previous.requiredQuantity = record.requiredQuantity;
      if (record.quantity !== undefined) previous.quantity = record.quantity;
      previous.record = { ...previous.record, ...record };
      rows.set(rowKey, previous);
    };

    const rawItems = Array.isArray(exchange.items)
      ? exchange.items
      : Array.isArray(exchange.entries)
        ? exchange.entries
        : Array.isArray(exchange.listings)
          ? exchange.listings
          : Array.isArray(exchange.exchanges)
            ? exchange.exchanges
          : null;
    const knownExchangeIds = new Set((rawItems || []).map((record) => String(record?.id || "")).filter(Boolean));
    Object.keys(exchange.totals || {}).forEach((id) => knownExchangeIds.add(id));

    const addCatalogDefinition = (id, definition, item = null) => {
      const baseId = String(id || item?.id || "").trim();
      const value = definition && typeof definition === "object" ? definition : {};
      if (!baseId || !value.e || value.ignore) return;
      const levels = value.upgrade || value.compound
        ? Array.from({ length: 13 }, (_, level) => level).filter((level) => window.G?.drops?.[baseId + level] || knownExchangeIds.has(baseId + level))
        : [null];
      levels.forEach((level) => {
        const exchangeId = level === null ? baseId : baseId + level;
        upsert(exchangeId, {
          id: exchangeId,
          itemId: baseId,
          name: String(item?.name || value.name || baseId),
          skin: String(item?.skin || value.skin || baseId),
          level,
          exchangeCount: 0,
          quantity: null,
          requiredQuantity: value.e,
          definition: value,
        }, 0);
      });
    };
    const includeCatalog = exchange.available === true || Object.keys(exchange).length > 0;
    if (includeCatalog) {
      Object.entries(window.G?.items || {}).forEach(([id, definition]) => addCatalogDefinition(id, definition));
      operationsCatalogItems.forEach((item) => addCatalogDefinition(item?.id, item?.definition || item, item));
    }

    if (rawItems) rawItems.forEach((record) => upsert(record?.id || record?.name || record?.item || record?.itemName, record));
    else if (exchange.items && typeof exchange.items === "object") {
      Object.entries(exchange.items).forEach(([name, value]) => upsert(name, value, typeof value === "number" ? value : null));
    }

    const label = (row) => operationsCatalogLabel(row.itemId || row.name, row.name);
    return Array.from(rows.values()).sort((left, right) => label(left).localeCompare(label(right)) || (left.level ?? 0) - (right.level ?? 0));
  }

  function operationsRenderTrackerIcon(target, name, skin, actual) {
    const label = String(name || "?");
    target.replaceChildren();
    const fallback = label.slice(0, 2).toUpperCase();
    const visualSkin = String(skin || label);
    if (actual && operationsRenderCatalogIcon(target, visualSkin, actual)) return true;
    try {
      const monster = window.G?.monsters?.[visualSkin] || window.G?.monsters?.[label];
      const resolvedSkin = String(monster?.skin || visualSkin);
      if (typeof window.sprite === "function") {
        target.innerHTML = window.sprite(resolvedSkin, { scale: 1.1, width: 30, height: 30, overflow: true }) || "";
        normalizeGameMarkupImages(target);
        if (target.querySelector("img") || target.firstElementChild) return true;
      }
    } catch (_) { }
    target.textContent = fallback;
    return false;
  }

  function operationsTrackerStat(label, value) {
    const row = operationsMake("div", "caracal-ops-tracker-stat");
    row.append(operationsMake("span", "", label), operationsMake("strong", "", value));
    return row;
  }

  function closeOperationsTrackerMonsterWindow() {
    if (!operationsTrackerMonsterWindow) return;
    const modal = operationsTrackerMonsterWindow;
    operationsTrackerMonsterWindow = null;
    if (modal._caracalEscapeHandler) document.removeEventListener("keydown", modal._caracalEscapeHandler);
    modal.remove();
  }

  function operationsTrackerNativeMarkup(target, markup) {
    target.innerHTML = String(markup || "");
    target.querySelectorAll("*").forEach((element) => {
      Array.from(element.attributes).forEach((attribute) => {
        if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
      });
      if (element.tagName === "A") {
        element.removeAttribute("href");
        element.removeAttribute("target");
      }
      element.classList.remove("clickable");
    });
    normalizeGameMarkupImages(target);
  }

  function operationsTrackerDetailSection(container, title) {
    const section = operationsMake("section", "caracal-ops-tracker-detail-section");
    section.appendChild(operationsMake("div", "caracal-ops-tracker-detail-section-title", title));
    container.appendChild(section);
    return section;
  }

  function operationsTrackerDropEntries(list, drops, multiplier) {
    if (!Array.isArray(drops)) return;
    drops.forEach((drop) => {
      const entry = operationsMake("div", "");
      if (typeof window.render_drop === "function") {
        try {
          operationsTrackerNativeMarkup(entry, window.render_drop(drop, multiplier || 1, "#858B8E"));
        } catch (_) {
          entry.textContent = Array.isArray(drop) ? drop.slice(0, 4).join(" · ") : String(drop);
        }
      } else {
        entry.textContent = Array.isArray(drop) ? drop.slice(0, 4).join(" · ") : String(drop);
      }
      list.appendChild(entry);
    });
  }

  function operationsTrackerDropSection(container, title, drops, multiplier) {
    if (!Array.isArray(drops) || !drops.length) return;
    const section = operationsTrackerDetailSection(container, title);
    const list = operationsMake("div", "caracal-ops-tracker-detail-drop");
    operationsTrackerDropEntries(list, drops, multiplier);
    section.appendChild(list);
  }

  /**
   * The monster's Tracktrix achievements: a stat bonus for every kill-score threshold, as the game lists them under "Achievements:".
   * Thresholds already reached (by this account's score or the server's best score) are green. The list is static game data
   * (G.monsters[id].achievements), so it does not depend on what the merchant has published.
   */
  function operationsTrackerBonusSection(container, achievements, row, info) {
    if (!Array.isArray(achievements) || !achievements.length) return;
    if (info && /achievements:/i.test(info.textContent || "")) return;
    const section = operationsTrackerDetailSection(container, "Bonuses");
    const reached = Math.max(Number(row.score ?? row.record?.score) || 0, Number(row.maxScore ?? row.record?.maxScore) || 0);
    const statNames = (name) => {
      try {
        const defined = window.phrase?.definition?.("stat", name, "name", name);
        if (defined && typeof defined === "string") return defined;
      } catch (_) { }
      return String(name);
    };
    const list = operationsMake("div", "caracal-ops-tracker-detail-bonuses");
    achievements.forEach((entry) => {
      if (!Array.isArray(entry) || entry.length < 4) return;
      const [threshold, , stat, value] = entry;
      const line = operationsMake("div", "caracal-ops-tracker-bonus");
      const done = reached >= Number(threshold);
      const thresholdNode = operationsMake("span", "caracal-ops-tracker-bonus-threshold", `[${operationsFormatCompact(Number(threshold))}]`);
      thresholdNode.style.color = done ? "#2ea436" : "#ffffff";
      const statNode = operationsMake("span", "caracal-ops-tracker-bonus-stat", statNames(stat).toLocaleUpperCase());
      statNode.style.color = window.colors?.[stat] || "#9a9db3";
      line.append(thresholdNode, " ", statNode, " ", String(value));
      list.appendChild(line);
    });
    if (list.childElementCount) section.appendChild(list);
  }

  async function operationsOpenTrackerMonsterWindow(row, snapshots) {
    closeOperationsTrackerMonsterWindow();
    const label = String(row.name || row.id || "Monster");
    const modal = operationsMake("div", "caracal-ops-tracker-detail-modal");
    const panel = operationsMake("section", "caracal-ops-tracker-detail-window");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", `${label} Tracktrix details`);
    const header = operationsMake("div", "caracal-ops-tracker-detail-header");
    const title = operationsMake("div", "caracal-ops-tracker-detail-title", label);
    const close = operationsMake("button", "caracal-ops-tracker-detail-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close monster details");
    close.addEventListener("click", closeOperationsTrackerMonsterWindow);
    header.append(title, close);
    const content = operationsMake("div", "caracal-ops-tracker-detail-content", "Loading monster details…");
    panel.append(header, content);
    modal.appendChild(panel);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeOperationsTrackerMonsterWindow();
    });
    modal._caracalEscapeHandler = (event) => {
      if (event.key === "Escape") closeOperationsTrackerMonsterWindow();
    };
    document.addEventListener("keydown", modal._caracalEscapeHandler);
    document.body.appendChild(modal);
    operationsTrackerMonsterWindow = modal;
    close.focus();

    await Promise.allSettled([operationsLoadCatalog(), ensureSpriteRenderer()]);
    if (operationsTrackerMonsterWindow !== modal || !modal.isConnected) return;

    const { tracker } = operationsTrackerRecord(snapshots);
    const catalogEntry = operationsCatalogMonsters.find((monster) => monster?.id === row.id);
    const definition = window.G?.monsters?.[row.id] || catalogEntry?.definition || row.record?.definition || {};
    const monster = operationsMake("div", "caracal-ops-tracker-detail-hero");
    const sprite = operationsMake("div", "caracal-ops-tracker-detail-sprite", label.slice(0, 2).toUpperCase());
    if (typeof window.sprite === "function") {
      try {
        sprite.innerHTML = window.sprite(row.id, { full: true, scale: 2.4 }) || "";
        normalizeGameMarkupImages(sprite);
      } catch (_) { }
    }
    const info = operationsMake("div", "caracal-ops-tracker-detail-info");
    const score = row.score ?? row.record?.score ?? null;
    const detailHtml = typeof window.render_item === "function"
      ? (() => {
        try {
          return window.render_item("html", {
            pure: true,
            item: definition,
            prop: definition,
            monster: row.id,
            count: row.kills ?? row.record?.kills ?? 0,
            score,
            mcount: row.maxScore ?? row.record?.maxScore ?? 0,
            mowner: row.maxOwner || row.record?.maxOwner || "",
          });
        } catch (_) { return ""; }
      })()
      : "";
    if (detailHtml) operationsTrackerNativeMarkup(info, detailHtml);
    else {
      info.append(
        operationsTrackerStat("Kills", operationsFormatCompact(row.kills ?? 0)),
        operationsTrackerStat("Score", score === null ? "—" : operationsFormatCompact(score)),
        operationsTrackerStat("Max score", row.maxScore === null ? "—" : operationsFormatCompact(row.maxScore)),
      );
    }
    monster.append(sprite, info);

    const detail = operationsMake("div", "caracal-ops-tracker-detail-sections");
    const gameDrops = window.G?.drops || {};
    const regularDrops = Array.isArray(row.drops) && row.drops.length
      ? row.drops
      : tracker.metadata?.drops?.[row.id] || tracker.drops?.[row.id] || gameDrops.monsters?.[row.id] || [];
    const homeDrops = Array.isArray(row.homeServerDrops) && row.homeServerDrops.length
      ? row.homeServerDrops
      : tracker.metadata?.dropsHome?.[row.id] || tracker.drops_home?.[row.id] || gameDrops.monsters_home_server?.[row.id] || [];
    operationsTrackerBonusSection(detail, definition.achievements, row, info);
    operationsTrackerDropSection(detail, "Drops", regularDrops, 1);
    operationsTrackerDropSection(detail, "Home Server Drops", homeDrops, 1);

    const mapDrops = tracker.maps || tracker.metadata?.maps || gameDrops.maps || {};
    const mapCatalog = window.G?.maps || {};
    const monsterHp = Number(definition.hp || 0);
    Object.entries(mapCatalog).sort((left, right) => String(left[1]?.name || left[0]).localeCompare(String(right[1]?.name || right[0])))
      .forEach(([mapId, map]) => {
        if (map?.ignore || !(map?.monsters || []).some((pack) => pack?.type === row.id)) return;
        const drops = mapDrops[mapId];
        if (Array.isArray(drops) && drops.length) {
          operationsTrackerDropSection(detail, map.name || mapId, drops, monsterHp > 0 ? monsterHp / 1000 : 1);
        }
      });
    const globalStatic = mapDrops.global_static || tracker.metadata?.globalStatic || tracker.global_static || gameDrops.maps?.global_static || [];
    const globalDrops = mapDrops.global || tracker.metadata?.global || tracker.global || gameDrops.maps?.global || [];
    if (globalStatic.length || globalDrops.length) {
      const globalSection = operationsTrackerDetailSection(detail, "Global");
      const globalList = operationsMake("div", "caracal-ops-tracker-detail-drop");
      operationsTrackerDropEntries(globalList, globalStatic, definition["1hp"] ? 1000 : 1);
      operationsTrackerDropEntries(globalList, globalDrops, monsterHp > 0 ? monsterHp / 1000 * (definition["1hp"] ? 1000 : 1) : 1);
      globalSection.appendChild(globalList);
    }
    if (!detail.childElementCount) {
      detail.appendChild(operationsMake("div", "caracal-ops-muted", "No drop tables are available for this monster."));
    }
    content.replaceChildren(monster, detail);
  }

  function operationsTrackerCard(row, mode, snapshots) {
    const isExchange = mode === "exchange";
    const baseLabel = isExchange ? operationsCatalogLabel(row.itemId || row.name, row.name) : row.name;
    const label = isExchange && row.level !== null && row.level !== undefined ? `${baseLabel} +${row.level}` : baseLabel;
    const card = operationsMake("article", "caracal-ops-tracker-card");
    card.title = row.id ? `${label} (${row.id})` : label;
    if (!isExchange) {
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-label", `Show Tracktrix details for ${label}`);
      card.addEventListener("click", () => operationsOpenTrackerMonsterWindow(row, snapshots));
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          operationsOpenTrackerMonsterWindow(row, snapshots);
        }
      });
    }
    const name = operationsMake("div", "caracal-ops-tracker-name", label);
    const icon = operationsMake("span", "caracal-ops-tracker-icon", label.slice(0, 2).toUpperCase());
    icon.setAttribute("aria-hidden", "true");
    operationsRenderTrackerIcon(icon, isExchange ? row.itemId || row.name : row.name, row.skin, isExchange ? row.record || row : null);
    card.append(name, icon);
    if (isExchange) {
      card.append(
        operationsTrackerStat("Count", operationsFormatCompact(row.count)),
        operationsTrackerStat("Required", row.requiredQuantity === null || row.requiredQuantity === undefined ? "—" : operationsFormatCompact(row.requiredQuantity)),
        operationsTrackerStat("Quantity", row.quantity === null || row.quantity === undefined ? "—" : operationsFormatCompact(row.quantity)),
      );
    } else {
      card.append(
        operationsTrackerStat("Kills", row.kills === null ? "—" : operationsFormatCompact(row.kills)),
        operationsTrackerStat("Score", row.score === null ? "—" : operationsFormatCompact(row.score)),
      );
      if (row.maxScore !== null || row.maxOwner) {
        card.appendChild(operationsTrackerStat("Max", row.maxScore === null ? row.maxOwner : `${operationsFormatCompact(row.maxScore)}${row.maxOwner ? ` · ${row.maxOwner}` : ""}`));
      }
      if (Array.isArray(row.drops) || Array.isArray(row.homeServerDrops)) {
        const regularCount = Array.isArray(row.drops) ? row.drops.length : 0;
        const homeCount = Array.isArray(row.homeServerDrops) ? row.homeServerDrops.length : 0;
        card.appendChild(operationsTrackerStat("Drops", `${regularCount} · Home ${homeCount}`));
      }
    }
    return card;
  }

  const BONUS_NAMES = { hp: "HP", mp: "MP", str: "Strength", dex: "Dexterity", int: "Intelligence", vit: "Vitality", for: "Fortitude", attack: "Attack", armor: "Armor", resistance: "Resistance", apiercing: "Armor piercing", rpiercing: "Resistance piercing",
    luck: "Luck", gold: "Gold", xp: "XP", frequency: "Attack speed", crit: "Critical hits", critdamage: "Critical damage", evasion: "Evasion", reflection: "Reflection", dreturn: "Damage return", lifesteal: "Lifesteal", manasteal: "Manasteal", range: "Range", speed: "Speed", output: "Damage output", courage: "Courage",
    fzresistance: "Freeze resistance", stresistance: "Stun resistance", phresistance: "Impact resistance", pnresistance: "Poison resistance", firesistance: "Fire resistance", mcourage: "Magic courage", pcourage: "Pure courage" };
  const BONUS_PERCENT = new Set(["luck", "gold", "xp", "crit", "critdamage", "evasion", "reflection", "dreturn", "lifesteal", "manasteal", "output"]);

  /** Permanent stats from kill milestones. The best score of any character counts for the whole account. */
  function operationsAccountBonuses(rows) {
    const stats = new Map();
    const reached = new Map(rows.map((row) => [row.id, Math.max(Number(row.score) || 0, Number(row.maxScore) || 0)]));
    const monsters = new Map(operationsCatalogMonsters.map((monster) => [monster.id, monster]));
    Object.entries(window.G?.monsters || {}).forEach(([id, monster]) => { if (!monsters.has(id)) monsters.set(id, monster); });
    monsters.forEach((monster, id) => (monster.achievements || monster.definition?.achievements || []).forEach(([need, kind, stat, amount]) => {
      if (kind !== "stat") return;
      if (!stats.has(stat)) stats.set(stat, { stat, have: 0, max: 0, earned: [], next: [] });
      const row = stats.get(stat), score = reached.get(id) || 0, entry = { name: monster.name || id, need: Number(need), amount: Number(amount) || 0, missing: Number(need) - score };
      row.max += entry.amount;
      if (score >= need) { row.have += entry.amount; row.earned.push(entry); }
      else row.next.push(entry);
    }));
    return [...stats.values()].map((row) => ({ ...row, earned: row.earned.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)), next: row.next.sort((a, b) => a.missing - b.missing) }))
      .sort((a, b) => (b.have > 0) - (a.have > 0) || (BONUS_NAMES[a.stat] || a.stat).localeCompare(BONUS_NAMES[b.stat] || b.stat));
  }

  function operationsBonusGrid(rows) {
    const grid = operationsMake("div", "caracal-ops-bonus-grid"), number = (value) => String(Number(value.toFixed(3)));
    for (const row of operationsAccountBonuses(rows)) {
      const unit = BONUS_PERCENT.has(row.stat) ? "%" : "", card = operationsMake("article", `caracal-ops-bonus${row.have ? "" : " is-empty"}`), head = operationsMake("header"), bar = operationsMake("div", "caracal-ops-bonus-bar"), fill = operationsMake("i");
      head.append(operationsMake("strong", "", BONUS_NAMES[row.stat] || row.stat), operationsMake("b", "", row.have ? `+${number(row.have)}${unit}` : "—"));
      fill.style.width = `${Math.min(100, 100 * row.have / (row.max || 1))}%`;
      bar.append(fill);
      card.append(head, operationsMake("small", "", `${number(row.have)} of ${number(row.max)}${unit} · ${row.earned.length} of ${row.earned.length + row.next.length} milestones`), bar);
      const line = (entry, next) => {
        const node = operationsMake("div", `caracal-ops-bonus-line${next ? " is-next" : ""}`);
        node.append(operationsMake("span", "", next ? `Next: ${entry.name}, ${operationsFormatCompact(Math.ceil(entry.missing))} more kill${entry.missing > 1 ? "s" : ""}` : entry.name), operationsMake("span", "", `+${number(entry.amount)}${unit}`));
        node.title = `${entry.name}: ${entry.need.toLocaleString()} kills`;
        return node;
      };
      card.append(...row.earned.slice(0, 4).map((entry) => line(entry)));
      if (row.earned.length > 4) {
        const more = operationsMake("details");
        more.append(operationsMake("summary", "", `${row.earned.length - 4} more`), ...row.earned.slice(4).map((entry) => line(entry)));
        card.append(more);
      }
      if (row.next.length) card.append(line(row.next[0], true));
      grid.append(card);
    }
    return grid;
  }

  function operationsTrackerRenderKey(snapshots) {
    const record = operationsTrackerRecord(snapshots);
    const gameMonsters = Object.keys(window.G?.monsters || {}).length;
    const { trio, tracker, exchange } = record;
    return `${operationsTrackerViewMode}|${gameMonsters}|${operationsCatalogMonsters.length}|${JSON.stringify([trio.kills, trio.killsByMonster, tracker, exchange])}`;
  }

  function operationsTrackerPanel(snapshots) {
    const panel = operationsMake("section", "caracal-ops-panel caracal-ops-tracker-panel");
    panel.dataset.renderKey = operationsTrackerRenderKey(snapshots);
    const { trio, tracker, exchange } = operationsTrackerRecord(snapshots);
    const heading = operationsMake("div", "caracal-ops-tracker-heading");
    heading.appendChild(operationsMake("div", "caracal-ops-section-title", "Tracker & exchange"));
    const toolbar = operationsMake("div", "caracal-ops-tracker-toolbar");
    ["monsters", "exchange", "bonuses"].forEach((mode) => {
      const button = operationsMake("button", `caracal-ops-tracker-mode${operationsTrackerViewMode === mode ? " is-active" : ""}`, mode);
      button.type = "button";
      button.setAttribute("aria-pressed", operationsTrackerViewMode === mode ? "true" : "false");
      button.addEventListener("click", () => {
        operationsTrackerViewMode = mode;
        const currentPanel = button.closest(".caracal-ops-tracker-panel");
        if (currentPanel) currentPanel.replaceWith(operationsTrackerPanel(currentPanel._caracalSnapshots || snapshots));
      });
      toolbar.appendChild(button);
    });
    heading.appendChild(toolbar);
    panel.appendChild(heading);

    const rows = operationsTrackerViewMode === "exchange"
      ? operationsTrackerExchangeRows(snapshots)
      : operationsTrackerMonsterRows(snapshots);
    const observedKills = rows.some((row) => row.kills !== null)
      ? rows.reduce((sum, row) => sum + (row.kills || 0), 0)
      : null;
    const updatedAt = operationsTimestamp(
      operationsTrackerViewMode === "exchange"
        ? exchange.trackerObservedAt || exchange.updatedAt || tracker.trackerObservedAt || tracker.updatedAt
        : tracker.trackerObservedAt || tracker.updatedAt || exchange.trackerObservedAt || exchange.updatedAt,
    );
    const totalKills = operationsTrackerNumeric(trio.kills, tracker.totalKills, observedKills);
    const hasTrackerRecord = Object.keys(trio).length || tracker.available === true || exchange.available === true || rows.length;
    const dataTimestamp = Number.isFinite(updatedAt)
      ? `Data captured ${new Date(updatedAt).toLocaleTimeString()}`
      : "Data capture time unavailable";
    panel.appendChild(operationsMake(
      "div",
      "caracal-ops-muted",
      hasTrackerRecord
        ? `${operationsTrackerViewMode === "bonuses" ? "Permanent stats from kill milestones. Every character on the account has them." : operationsTrackerViewMode === "exchange" ? "Tracktrix exchange totals" : totalKills !== null ? `Total kills: ${operationsFormatCompact(totalKills)}` : "Tracktrix monster data"} · ${dataTimestamp}`
        : "Waiting for CaracAL.TrioMetrics.v2…",
    ));

    if (operationsTrackerViewMode === "bonuses" && rows.length) {
      const bonuses = operationsBonusGrid(rows);
      panel.append(bonuses.childElementCount ? bonuses : operationsMake("div", "caracal-ops-tracker-empty", "Loading the milestones…"));
      panel._caracalSnapshots = snapshots;
      operationsEnsureTrackerCatalog();
      return panel;
    }
    const grid = operationsMake("div", "caracal-ops-tracker-grid");
    const shared = (row) => operationsTrackerViewMode === "monsters" && rows.some((other) => other !== row && other.name === row.name);
    rows.forEach((row) => grid.appendChild(operationsTrackerCard(shared(row) ? { ...row, name: `${row.name} (${row.id})` } : row, operationsTrackerViewMode, snapshots)));
    if (!rows.length) {
      const reason = operationsTrackerViewMode === "exchange"
        ? exchange.unavailableReason || "Waiting for the merchant to publish Tracktrix exchange data…"
        : tracker.unavailableReason || "Waiting for the merchant to publish Tracktrix monster data…";
      grid.appendChild(operationsMake("div", "caracal-ops-tracker-empty", reason));
    }
    panel.appendChild(grid);
    panel._caracalSnapshots = snapshots;
    operationsEnsureTrackerCatalog();
    return panel;
  }

  function operationsLootTotals(snapshots, trio, loot) {
    const directTotals = operationsGraphItemTotals(loot);
    if (Object.keys(directTotals).length) return directTotals;
    const trioTotals = operationsGraphItemTotals(trio);
    if (Object.keys(trioTotals).length) return trioTotals;
    const totals = {};
    snapshots.forEach((snapshot) => {
      const metrics = operationsGraphNormalizeMetrics(snapshot.shared?.metrics || {});
      Object.entries(metrics.itemCounts || {}).forEach(([name, value]) => {
        const quantity = Number(value) || 0;
        if (quantity > 0) totals[name] = (totals[name] || 0) + quantity;
      });
    });
    return totals;
  }

  function operationsLootPanel(snapshots) {
    const panel = operationsPanel("Loot", "caracal-ops-loot-panel");
    const trio = operationsTrioRecord(snapshots);
    const loot = snapshots.map((snapshot) => snapshot.shared?.loot).find((record) => record && Object.keys(record).length) || {};
    const totals = operationsLootTotals(snapshots, trio, loot);
    const monthly = loot.monthly || {};
    const hasMonthlyItems = monthly.items && typeof monthly.items === "object" && (monthly.observedSince || Object.keys(monthly.items).length > 0);
    const title = hasMonthlyItems ? `${monthly.month || "Current month"} · observed ${operationsFormatCompact(Object.values(monthly.items).reduce((sum, value) => sum + (Number(value) || 0), 0))} items` : `Cumulative loot · ${operationsFormatCompact(Object.values(totals).reduce((sum, value) => sum + (Number(value) || 0), 0))} items`;
    panel.appendChild(operationsMake("div", "caracal-ops-muted", `${title}${monthly.gold !== null && monthly.gold !== undefined ? ` · ${operationsFormatCompact(monthly.gold)} gold` : ""}`));
    if (monthly.coverageReason || monthly.unavailableReason) panel.appendChild(operationsMake("div", "caracal-ops-muted", monthly.coverageReason || monthly.unavailableReason));
    const grid = operationsMake("div", "caracal-ops-collection-grid");
    Object.entries(hasMonthlyItems ? monthly.items : totals).filter(([, value]) => Number(value) > 0)
      .sort((left, right) => (Number(right[1]) || 0) - (Number(left[1]) || 0)).slice(0, 120).forEach(([name, value]) => {
      grid.appendChild(operationsCollectionCard(name, operationsFormatCompact(value), hasMonthlyItems ? "Observed this month" : "Saved cumulative total"));
    });
    if (!grid.childElementCount) grid.appendChild(operationsMake("div", "caracal-ops-muted", "No loot totals available."));
    panel.appendChild(grid);
    return panel;
  }

  const OPERATIONS_MIN_BANK_TAB_SLOTS = 42;

  function operationsBankTabs(bank) {
    if (Array.isArray(bank?.tabs) && bank.tabs.length) {
      return bank.tabs.map((tab, index) => {
        const rawSlots = Array.isArray(tab?.slots) ? tab.slots : null;
        const rawItems = Array.isArray(tab?.items) ? tab.items : [];
        const declaredCapacity = Number(tab?.capacity) || 0;
        const minimumCapacity = Math.max(OPERATIONS_MIN_BANK_TAB_SLOTS, declaredCapacity, rawSlots ? rawSlots.length : rawItems.length);
        const slots = rawSlots
          ? rawSlots.map((item) => operationsNormalizeBankItem(item))
          : Array.from({ length: minimumCapacity }, () => null);
        while (slots.length < minimumCapacity) slots.push(null);
        let nextOpen = 0;
        rawItems.forEach((item) => {
          const normalized = operationsNormalizeBankItem(item);
          if (!normalized) return;
          const slot = Number(item.slot ?? item.index);
          if (Number.isInteger(slot) && slot >= 0) {
            while (slots.length <= slot) slots.push(null);
            slots[slot] = normalized;
            nextOpen = Math.max(nextOpen, slot + 1);
            return;
          }
          while (nextOpen < slots.length && slots[nextOpen]) nextOpen += 1;
          if (nextOpen >= slots.length) slots.push(normalized);
          else slots[nextOpen] = normalized;
          nextOpen += 1;
        });
        const items = slots.filter(Boolean);
        return {
          ...tab,
          index: Number.isFinite(Number(tab?.index)) ? Number(tab.index) : index,
          name: tab?.name || `Items${index}`,
          slots,
          items,
          capacity: Math.max(OPERATIONS_MIN_BANK_TAB_SLOTS, Number(tab?.capacity) || 0, slots.length),
          used: Number.isFinite(Number(tab?.used)) ? Number(tab.used) : items.length,
        };
      });
    }
    return Object.keys(bank || {})
      .filter((key) => /^items\d+$/i.test(key) && Array.isArray(bank[key]))
      .sort((left, right) => Number(left.slice(5)) - Number(right.slice(5)))
      .map((key, index) => {
        const rawItems = bank[key];
        const capacity = Math.max(OPERATIONS_MIN_BANK_TAB_SLOTS, rawItems.length);
        const slots = rawItems.map((item) => operationsNormalizeBankItem(item));
        while (slots.length < capacity) slots.push(null);
        const items = slots.filter(Boolean);
        return {
          index,
          name: key.replace(/^items/i, "Items "),
          capacity,
          used: items.length,
          slots,
          items,
        };
      });
  }

  function operationsNormalizeBankItem(item) {
    if (!item || typeof item !== "object") return null;
    const quantityValue = item.quantity ?? item.q;
    const quantity = Number.isFinite(Number(quantityValue)) ? Number(quantityValue) : 1;
    const upgradeValue = item.upgradeLevel ?? item.level;
    const upgradeLevel = Number.isFinite(Number(upgradeValue)) ? Number(upgradeValue) : 0;
    return { ...item, quantity, q: quantity, upgradeLevel, level: upgradeLevel };
  }

  function operationsBankItems(tabs) {
    return tabs.flatMap((tab) => (Array.isArray(tab.slots) ? tab.slots : tab.items || [])
      .filter(Boolean)
      .map((item) => ({ ...item, _bankTab: tab.name })));
  }

  function operationsBankCategory(item) {
    const definition = operationsCatalogDefinition(item?.name);
    const name = String(item?.name || "").toLowerCase();
    const token = [
      item?.category,
      item?.type,
      item?.slot,
      definition?.category,
      definition?.type,
      definition?.slot,
      name,
    ].filter(Boolean).join(" ").toLowerCase();
    if (/helmet|headgear|hat\b/.test(token)) return "Helmets";
    if (/underarmor|under-armour|underarmour|underwear/.test(token)) return "Underarmors";
    if (/glove|gauntlet/.test(token)) return "Gloves";
    if (/shoe|boot|footwear/.test(token)) return "Shoes";
    if (/cape|cloak/.test(token)) return "Capes";
    if (/ring|amulet|necklace/.test(token)) return "Rings";
    if (/armor|armour|coat|shirt|chest|body/.test(token)) return "Armors";
    if (/weapon|bow|staff|sword|blade|mace|quiver|throwing/.test(token)) return "Weapons";
    if (/consume|potion|elixir|food|material|quest/.test(token)) return "Items";
    return "Other";
  }

  function operationsBankStackItems(items) {
    const merged = new Map();
    items.forEach((rawItem) => {
      const item = operationsNormalizeBankItem(rawItem);
      if (!item) return;
      const key = [item.name || "item", item.skin || "", item.upgradeLevel || 0].join("\u0000");
      const previous = merged.get(key);
      if (!previous) {
        merged.set(key, { ...item, quantity: Math.max(1, Number(item.quantity) || 1) });
        return;
      }
      previous.quantity += Math.max(1, Number(item.quantity) || 1);
      previous.q = previous.quantity;
    });
    return Array.from(merged.values());
  }

  function operationsHydrateBankSlot(button) {
    const item = button._caracalBankItem;
    const icon = button.querySelector(".caracal-ops-bank-slot-icon");
    if (!item || !icon) return;
    const name = String(item?.name || "item");
    const definition = operationsCatalogDefinition(name);
    const label = operationsCatalogLabel(name, name);
    const upgradeLevel = Number(item?.upgradeLevel) || 0;
    const quantity = Number(item?.quantity);
    const suffix = `${upgradeLevel > 0 ? ` +${upgradeLevel}` : ""}${quantity > 1 ? ` ×${quantity}` : ""}`;
    const fullLabel = `${label}${suffix}`;
    button.title = fullLabel;
    button.setAttribute("aria-label", fullLabel);
    const hasIcon = operationsRenderCatalogIcon(icon, item.skin || definition?.skin || name, item);
    if (!hasIcon) icon.textContent = String(label).slice(0, 2).toUpperCase();
  }

  function operationsBankSlot(grid, item, index) {
    const button = operationsMake("button", "caracal-ops-bank-slot");
    button.type = "button";
    if (!item) {
      button.disabled = true;
      button.title = `Empty bank slot ${index + 1}`;
      button.setAttribute("aria-label", `Empty bank slot ${index + 1}`);
      grid.appendChild(button);
      return;
    }
    button._caracalBankItem = item;
    const upgradeLevel = Number(item?.upgradeLevel) || 0;
    const quantity = Number(item?.quantity);
    const icon = operationsMake("span", "caracal-ops-bank-slot-icon");
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);
    operationsHydrateBankSlot(button);
    if (upgradeLevel > 0) button.appendChild(operationsMake("span", "caracal-ops-bank-slot-level", `+${upgradeLevel}`));
    if (quantity > 1) button.appendChild(operationsMake("span", "caracal-ops-bank-slot-quantity", String(quantity)));
    grid.appendChild(button);
  }

  /** The storage characters and their bags, as the coordinator publishes them. */
  function operationsStorageBags() {
    const record = operationsStoredObject(operationsStorageSnapshot?.entries, MERCHANT_NAME + ".StorageAlt.bags");
    return Array.isArray(record?.characters) ? record.characters : [];
  }

  function operationsBankRecord(snapshots) {
    return snapshots.map((snapshot) => snapshot.shared?.bank).find((record) => record && Object.keys(record).length) || {};
  }

  function operationsBankRenderKey(snapshots) {
    const bank = operationsBankRecord(snapshots);
    return JSON.stringify({ mode: operationsBankViewMode, storage: operationsStorageBags(), available: bank.available, schema: bank.schema,
      gold: bank.accountGold ?? bank.gold ?? bank.bankGold, used: bank.used, capacity: bank.capacity,
      tabs: operationsBankTabs(bank).map((tab) => ({ name: tab.name, index: tab.index,
        capacity: tab.capacity, used: tab.used, slots: tab.slots })) });
  }

  function operationsRefreshBankPanel(dashboard, snapshots) {
    const panel = dashboard.querySelector(".caracal-ops-bank-panel");
    if (panel && panel.dataset.renderKey !== operationsBankRenderKey(snapshots)) {
      panel.replaceWith(operationsBankPanel(snapshots));
    }
  }

  function operationsBankPanel(snapshots) {
    const panel = operationsMake("section", "caracal-ops-panel caracal-ops-bank-panel");
    const bank = operationsBankRecord(snapshots);
    panel.dataset.renderKey = operationsBankRenderKey(snapshots);
    const tabsData = operationsBankTabs(bank);
    const hasSnapshot = Boolean(bank.available) || tabsData.length > 0;
    const used = tabsData.length
      ? tabsData.reduce((sum, tab) => sum + tab.items.length, 0)
      : Number.isFinite(Number(bank.used)) ? Number(bank.used) : 0;
    const capacity = tabsData.length
      ? tabsData.reduce((sum, tab) => sum + tab.slots.length, 0)
      : Number.isFinite(Number(bank.capacity)) ? Number(bank.capacity) : 0;
    const heading = operationsMake("div", "caracal-ops-bank-heading");
    heading.appendChild(operationsMake("div", "caracal-ops-section-title", "Bank"));
    const toolbar = operationsMake("div", "caracal-ops-bank-toolbar");
    ["flat", "stack", "tab"].forEach((mode) => {
      const button = operationsMake("button", `caracal-ops-bank-mode${operationsBankViewMode === mode ? " is-active" : ""}`, mode);
      button.type = "button";
      button.setAttribute("aria-pressed", operationsBankViewMode === mode ? "true" : "false");
      button.addEventListener("click", () => {
        if (operationsBankViewMode === mode) return;
        operationsBankViewMode = mode;
        operationsMarkLayoutDirty();
        renderOperationsDashboard();
      });
      toolbar.appendChild(button);
    });
    heading.appendChild(toolbar);
    panel.appendChild(heading);
    const bankGold = bank.accountGold ?? bank.gold ?? bank.bankGold;
    const bankSchemaLabel = bank.schema === "CaracAL.Bank.v2" ? "CaracAL.Bank.v2" : "legacy bank snapshot";
    panel.appendChild(operationsMake("div", "caracal-ops-bank-note", hasSnapshot ? `${operationsFormatInteger(used)} / ${operationsFormatInteger(capacity)} slots · ${bankGold === null || bankGold === undefined ? "Gold unavailable" : `${operationsFormatCompact(bankGold)} gold`} · ${bankSchemaLabel}` : "Waiting for CaracAL.Bank.v2…"));
    const content = operationsMake("div", `caracal-ops-bank-tabs${operationsBankViewMode === "tab" ? " is-tab-mode" : ""}`);
    if (!tabsData.length) {
      content.appendChild(operationsMake("div", "caracal-ops-muted", "No bank snapshot available."));
      panel.appendChild(content);
      return panel;
    }
    if (operationsBankViewMode === "tab") {
      tabsData.forEach((tab) => {
        const section = operationsMake("section", "caracal-ops-bank-tab");
        const slots = Array.isArray(tab.slots) ? tab.slots : tab.items || [];
        const tabCapacity = Math.max(Number(tab.capacity) || 0, slots.length);
        const tabUsed = Number.isFinite(Number(tab.used)) ? Number(tab.used) : slots.filter(Boolean).length;
        section.appendChild(operationsMake("div", "caracal-ops-bank-tab-title", `${tab.name || `Items${tab.index}`} · ${tabUsed}/${tabCapacity}`));
        const grid = operationsMake("div", "caracal-ops-bank-grid");
        for (let index = 0; index < Math.min(tabCapacity, 250); index += 1) operationsBankSlot(grid, slots[index] || null, index);
        section.appendChild(grid);
        content.appendChild(section);
      });
    } else {
      const items = operationsBankItems(tabsData);
      const groups = new Map();
      if (operationsBankViewMode === "stack") {
        groups.set("Stacked items", operationsBankStackItems(items));
      } else {
        items.forEach((item) => {
          const category = operationsBankCategory(item);
          const group = groups.get(category) || [];
          group.push(item);
          groups.set(category, group);
        });
      }
      Array.from(groups.entries()).sort(([left], [right]) => left.localeCompare(right)).forEach(([name, groupItems]) => {
        const section = operationsMake("section", "caracal-ops-bank-group");
        section.appendChild(operationsMake("div", "caracal-ops-bank-group-title", `${name} · ${groupItems.length}`));
        const grid = operationsMake("div", "caracal-ops-bank-grid");
        groupItems.slice(0, 500).forEach((item, index) => operationsBankSlot(grid, item, index));
        section.appendChild(grid);
        content.appendChild(section);
      });
    }
    operationsStorageBags().forEach((character) => {
      const section = operationsMake("section", "caracal-ops-bank-group");
      section.appendChild(operationsMake("div", "caracal-ops-bank-group-title", `${character.name} · ${character.items.length}/${character.size}`));
      const grid = operationsMake("div", "caracal-ops-bank-grid");
      character.items.forEach((item, index) => operationsBankSlot(grid, operationsNormalizeBankItem(item), index));
      section.appendChild(grid);
      content.appendChild(section);
    });
    panel.appendChild(content);
    Promise.allSettled([operationsLoadCatalog(), ensureSpriteRenderer()]).then(() => {
      if (!panel.isConnected) return;
      panel.querySelectorAll(".caracal-ops-bank-slot").forEach(operationsHydrateBankSlot);
    });
    return panel;
  }

  function operationsOpenScriptDashboard(id, label, monsterId) {
    if (window.PiScriptDashboards && typeof window.PiScriptDashboards.open === "function") {
      window.PiScriptDashboards.open(id, monsterId);
      return;
    }
    showDashboardNotice("Loading " + label + "...");
    loadScriptDashboardHost()
      .then(() => window.PiScriptDashboards.open(id, monsterId))
      .catch((error) => showDashboardNotice(error.message || (label + " is unavailable."), true));
  }

  function operationsHeaderAction(label, icon, title, handler, tone) {
    const button = operationsMake("button", `caracal-ops-header-action ${tone || ""}`.trim());
    button.type = "button";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.append(
      operationsMake("span", "caracal-ops-header-icon", icon),
      document.createTextNode(label),
    );
    button.addEventListener("click", () => handler());
    return button;
  }

  function operationsAccountGold(snapshots) {
    const bank = snapshots
      .map((snapshot) => snapshot.shared?.bank)
      .find((record) => record && Object.keys(record).length) || {};
    const balances = snapshots.map((snapshot) => snapshot.goldNumber);
    const carried = balances.every((value) => Number.isFinite(Number(value)))
      ? balances.reduce((sum, value) => sum + Number(value), 0)
      : null;
    const bankBalance = bank.accountGold ?? bank.gold ?? bank.bankGold;
    const bankGold = Number.isFinite(Number(bankBalance)) ? Number(bankBalance) : null;
    return {
      bankGold,
      carried,
      total: bankGold !== null && carried !== null ? bankGold + carried : null,
    };
  }

  function operationsModeSwitcher() {
    const wrap = operationsMake("div", "caracal-mode-switcher");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Dashboard layout mode");
    [
      ["classic", "Classic", "Original CaracAL+ dashboard"],
      ["detailed", "Detailed", "Sidebar view of characters, bank, metrics and every panel"],
      ["live", "Live", "MooTheCows caracAL live full-viewport HUD"],
    ].forEach(([mode, label, title]) => {
      const btn = operationsMake("button", `caracal-mode-btn${operationsLayoutMode === mode ? " is-active" : ""}`, label);
      btn.type = "button";
      btn.title = title;
      btn.setAttribute("aria-pressed", operationsLayoutMode === mode ? "true" : "false");
      btn.addEventListener("click", () => operationsSetLayoutMode(mode));
      wrap.appendChild(btn);
    });
    return wrap;
  }

  function bossCountdown(ms) {
    if (ms <= 0) return "Due now";
    const seconds = Math.ceil(ms / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
  }

  const EVENT_NAMES = {franky:"Franky",icegolem:"Ice Golem",crabxx:"Giga Crab",goobrawl:"Goo Brawl",abtesting:"A/B Testing",witchcipher:"Witch's Cipher",horseman:"Headless Horseman",graveyard:"Graveyard"};

  /** Lets a window be dragged by its header, and opens it where it was and as big as it was last time. Returns a function that brings it back on the screen. */
  function floatingWindow(panel, header, key) {
    let saved = null, drag = null;
    try { saved = JSON.parse(opsReadStorage(key, "null")); } catch (_) { }
    const place = (x, y) => Object.assign(panel.style, { right: "auto", bottom: "auto", margin: "0", transform: "none", left: Math.max(0, Math.min(innerWidth - Math.min(panel.offsetWidth, 120), x)) + "px", top: Math.max(0, Math.min(innerHeight - 50, y)) + "px" });
    const keep = () => {
      if (!panel.isConnected) return;
      const { width, height } = panel.style, box = panel.getBoundingClientRect(), now = JSON.stringify({ left: Math.round(box.left), top: Math.round(box.top), width, height });
      if (now !== opsReadStorage(key, "")) opsWriteStorage(key, now);
    };
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      Object.assign(panel.style, { width: saved.width || "", height: saved.height || "" });
      place(saved.left, saved.top);
    }
    header.addEventListener("pointerdown", (event) => {
      if (event.target.closest("select,button") || event.button !== 0) return;
      const box = panel.getBoundingClientRect();
      drag = [event.clientX - box.left, event.clientY - box.top];
      header.setPointerCapture(event.pointerId);
    });
    header.addEventListener("pointermove", (event) => { if (drag) place(event.clientX - drag[0], event.clientY - drag[1]); });
    header.addEventListener("lostpointercapture", () => { drag = null; keep(); });
    panel.addEventListener("pointerdown", (event) => { if (event.target === panel) { const box = panel.getBoundingClientRect(); place(box.left, box.top); } }, true);
    new ResizeObserver(() => { if (panel.style.width || panel.style.height) keep(); }).observe(panel);
    return () => { if (panel.style.left) place(panel.offsetLeft, panel.offsetTop); };
  }

  /** Everything in a window grows and shrinks with its width, measured against the width it opens with. More height only shows more. */
  function scaleWithWidth(panel, width = panel.offsetWidth) {
    if (!width) return;
    panel.classList.add("caracal-scales");
    new ResizeObserver(() => panel.style.setProperty("--window-zoom", String(Math.round(Math.max(0.6, Math.min(2.5, panel.offsetWidth / width)) * 100) / 100))).observe(panel);
  }

  /** floatingWindow for a panel without rules of its own in the style sheet. */
  function resizableWindow(panel, header, key) {
    Object.assign(panel.style, { resize: "both", minWidth: "min(280px, calc(100vw - 24px))", minHeight: "140px" });
    scaleWithWidth(panel);
    if (getComputedStyle(panel).overflowY === "visible") panel.style.overflow = "hidden";
    Object.assign(header.style, { cursor: "move", userSelect: "none", touchAction: "none" });
    return floatingWindow(panel, header, key);
  }

  /** The daily visit to the Cave of Many Dreams as the Warrior last saw it, or null: is it open, and when does the next one come. */
  function caveVisitNow(at = Date.now()) {
    const visit = operationsStoredObject(operationsStorageSnapshot?.entries, "cstore_droid_trio_cave_visit_v1");
    if (!(visit?.resets > 0)) return null;
    const late = Math.max(0, Math.floor((at - visit.resets) / 86400000) + 1);
    return { inside: caveRunNow()?.phase === "inside", ready: visit.available || late > 0, next: visit.resets + late * 86400000, home: visit.home };
  }

  function eventIcon(target, id) {
    const sprite = window.G?.events?.[id]?.sprite || id;
    return window.G?.items?.[sprite] && !window.G?.monsters?.[sprite] ? operationsRenderCatalogIcon(target, sprite) : operationsRenderTrackerIcon(target, sprite);
  }

  /** All timers in one order: what runs now, then everything by its next start, the cave and the events that are no boss included. */
  function timerRows(source, cave, open) {
    const rows = source.bosses.slice(), known = new Set(rows.map((row) => row.id));
    for (const event of [...(source.calendar || []), ...(source.repeats || [])].filter((e) => !known.has(e.event) && (e.live || e.at > source.clock)).sort((a, b) => a.at - b.at)) {
      let row = rows.find((r) => r.id === event.event);
      if (!row) rows.push(row = { id: event.event, name: window.G?.events?.[event.event]?.name || EVENT_NAMES[event.event] || event.event, event: true });
      const seconds = Number(window.G?.events?.[event.event]?.duration) || 0;
      if (event.live) Object.assign(row, { live: true, start: event.at, end: seconds ? event.at + seconds * 1000 : null });
      else row.next ??= event.at;
    }
    rows.push({ id: "dreams", name: "Cave of Many Dreams", open, daily: true, live: !!cave?.inside, ready: !!cave?.ready && !cave.inside, next: cave ? cave.next : null });
    const upcoming = rows.filter((row) => row.next && !row.ready).sort((a, b) => a.next - b.next);
    return { active: rows.filter((row) => row.live), upcoming: [...rows.filter((row) => row.ready), ...upcoming], rest: rows.filter((row) => !row.live && !row.next && !row.ready) };
  }

  /** Days and times of the calendar in local time: one column a day, one line for each time something starts, and one for bosses that respawn at no fixed hour. */
  function eventCalendar(source, cave, days = 7) {
    const midnight = new Date(source.clock);
    midnight.setHours(0, 0, 0, 0);
    const dates = Array.from({ length: days }, (_, i) => new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() + i));
    const end = new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() + days).getTime();
    const events = (source.calendar || []).slice(), often = [];
    for (const repeat of source.repeats || []) {
      if (!(repeat.every >= 6 * 3600000)) { often.push(repeat); continue; }
      for (let at = repeat.at; at < end; at += repeat.every) events.push({ event: repeat.event, at, live: at <= source.clock });
    }
    if (cave) for (let at = cave.next; at < end; at += 86400000) events.push({ event: "dreams", at, live: false });
    const lines = new Map();
    for (const event of events.filter((e) => e.at >= midnight.getTime() && e.at < end).sort((a, b) => a.at - b.at)) {
      const start = new Date(event.at), minute = start.getHours() * 60 + start.getMinutes();
      if (!lines.has(minute)) lines.set(minute, dates.map(() => []));
      lines.get(minute)[dates.findLastIndex((date) => date.getTime() <= event.at)].push(event);
    }
    const next = events.filter((e) => !e.live && e.at > source.clock && e.event !== "dreams").sort((a, b) => a.at - b.at)[0] || null;
    const respawns = dates.map(() => []);
    for (const boss of (source.bosses || []).filter((b) => b.live ? !events.some((e) => e.event === b.id) : b.respawn && b.next).sort((a, b) => (a.live ? 0 : a.next) - (b.live ? 0 : b.next))) {
      const at = boss.live ? source.clock : boss.next;
      if (at < end) respawns[dates.findLastIndex((date) => date.getTime() <= at)]?.push({ event: boss.id, at, live: !!boss.live, respawn: true });
    }
    return { dates, lines: [...lines].sort((a, b) => a[0] - b[0]), next, often, respawns };
  }

  function openEventCalendar(realm) {
    document.getElementById("caracal-calendar")?.remove();
    const make = operationsMake, panel = make("section");
    panel.id = "caracal-calendar";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Event calendar");
    panel.tabIndex = -1;
    const style = make("style");
    style.textContent = `
      #caracal-calendar {position:fixed;z-index:2147483646;inset:0;margin:auto;width:min(1120px,calc(100vw - 20px));height:fit-content;max-height:96vh;max-height:96dvh;resize:both;min-width:300px;min-height:150px;
        box-sizing:border-box;overflow:hidden;outline:none;color:var(--clive-text,#eef1f8);font:14px/1.35 system-ui,sans-serif;text-align:left;
        background:radial-gradient(900px 320px at 12% -10%,#27406466,transparent),radial-gradient(700px 300px at 100% 0,#4b2f6455,transparent),#0c1420;
        border:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent);border-radius:16px;box-shadow:0 25px 90px #000c}
      #caracal-calendar .ec-all {display:flex;flex-direction:column;box-sizing:border-box}
      #caracal-calendar header {display:flex;gap:12px;align-items:center;padding:14px 18px 10px;cursor:move;touch-action:none;user-select:none}
      #caracal-calendar h2 {margin:0;font-size:20px;font-weight:750;letter-spacing:.2px;flex:1}
      #caracal-calendar h2 small {display:block;font-size:12px;font-weight:500;color:var(--clive-muted,#98a1b6);letter-spacing:0}
      #caracal-calendar header button {color:var(--clive-text,#eef1f8);background:var(--clive-window-2,#181c28);border:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent);border-radius:8px;width:34px;height:34px;font-size:20px;line-height:1;cursor:pointer}
      #caracal-calendar .ec-next {display:flex;gap:10px;align-items:center;border:1px solid var(--tone);background:color-mix(in srgb,var(--tone) 14%,transparent);border-radius:999px;padding:4px 14px 4px 6px;font-size:13px}
      #caracal-calendar .ec-next b {font-family:ui-monospace,monospace;color:var(--tone)}
      #caracal-calendar .ec-grid {flex:1 0 auto;display:grid;gap:6px;padding:4px 14px 10px;grid-template-columns:62px repeat(var(--days),minmax(0,1fr));grid-template-rows:auto;grid-auto-rows:auto;align-content:stretch}
      #caracal-calendar .ec-day {align-self:start;text-align:center;padding:7px 4px;border-radius:10px;background:var(--clive-window-2,#181c28);color:var(--clive-muted,#98a1b6);font-size:11px;text-transform:uppercase;letter-spacing:1.2px}
      #caracal-calendar .ec-day b {display:block;font-size:20px;line-height:1.1;color:var(--clive-text,#eef1f8);letter-spacing:0}
      #caracal-calendar .ec-day.is-today {background:linear-gradient(180deg,#2f6fb3,#1d4672);color:var(--clive-text,#eef1f8)}
      #caracal-calendar .ec-time {align-self:center;text-align:right;padding-right:6px;color:var(--clive-muted,#98a1b6);font:600 12px ui-monospace,monospace;white-space:nowrap}
      #caracal-calendar .ec-cell {display:flex;flex-direction:column;gap:5px;min-height:62px;padding:4px;border-radius:10px;background:#ffffff08}
      #caracal-calendar .ec-cell.is-today {background:#3d8de01c}
      #caracal-calendar .ec-event {flex:1;display:flex;gap:7px;align-items:center;width:100%;min-width:0;box-sizing:border-box;padding:6px 7px;cursor:pointer;color:var(--clive-text,#eef1f8);font:inherit;text-align:left;
        border:1px solid color-mix(in srgb,var(--tone) 45%,transparent);border-left:3px solid var(--tone);border-radius:9px;background:linear-gradient(135deg,color-mix(in srgb,var(--tone) 30%,var(--clive-window-2,#181c28)),color-mix(in srgb,var(--accent) 12%,var(--clive-window-2,#181c28)));transition:transform .12s,box-shadow .12s}
      #caracal-calendar .ec-event:is(:hover,:focus-visible) {transform:translateY(-1px);box-shadow:0 5px 18px color-mix(in srgb,var(--tone) 35%,transparent);outline:none;border-color:var(--tone)}
      #caracal-calendar .ec-event.is-next {box-shadow:0 0 0 1px var(--tone),0 0 16px color-mix(in srgb,var(--tone) 40%,transparent)}
      #caracal-calendar .ec-event.is-live {animation:ec-live 1.4s ease-in-out infinite alternate}
      @keyframes ec-live {to {box-shadow:0 0 0 2px #55e4b7,0 0 18px #55e4b788}}
      #caracal-calendar .ec-icon {flex:none;display:grid;place-items:center;width:32px;height:34px;overflow:hidden;font-size:11px;font-weight:700;color:var(--tone)}
      #caracal-calendar .ec-name {min-width:0;font-size:12.5px;font-weight:650;line-height:1.2;overflow-wrap:anywhere}
      #caracal-calendar .ec-name small {display:block;font-size:11px;font-weight:600;color:#55e4b7}
      #caracal-calendar footer {padding:9px 18px 12px;font-size:12px;color:var(--clive-muted,#98a1b6)}
      #caracal-calendar .ec-tip {position:fixed;z-index:5;width:270px;box-sizing:border-box;padding:12px 14px;pointer-events:none;border:1px solid var(--tone);border-radius:12px;background:#0b121dfa;box-shadow:0 14px 45px #000d;font-size:12.5px}
      #caracal-calendar .ec-tip strong {display:block;font-size:15px;color:var(--tone)}
      #caracal-calendar .ec-tip p {margin:2px 0 8px;color:var(--clive-muted,#98a1b6)}
      #caracal-calendar .ec-tip dl {display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0}
      #caracal-calendar .ec-tip dt {color:var(--clive-muted,#98a1b6)} #caracal-calendar .ec-tip dd {margin:0;text-align:right;font-weight:600}
      #caracal-calendar .ec-tip em {display:block;margin-top:8px;font-size:11.5px;color:var(--clive-muted,#98a1b6)}
      @media (prefers-reduced-motion:reduce) {#caracal-calendar .ec-event {animation:none;transition:none}}
    `;
    const header = make("header"), title = make("h2", "", "Event calendar"), sub = make("small"), nextUp = make("div", "ec-next"), close = make("button", "", "×");
    title.append(sub);
    nextUp.hidden = true;
    close.type = "button";
    close.setAttribute("aria-label", "Close calendar");
    header.append(title, nextUp, close);
    const all = make("div", "ec-all"), grid = make("div", "ec-grid"), foot = make("footer", "", "Reading the realm schedule…");
    all.append(header, grid, foot);
    panel.append(style, all);
    document.body.appendChild(panel);
    floatingWindow(panel, header, "caracal-window-calendar");
    panel.focus();
    /** Everything grows and shrinks with the window: laid out 1120 wide and as high as it needs, then zoomed until it fits both ways. */
    function fitAll() {
      if (!panel.isConnected) return;
      Object.assign(all.style, { zoom: 1, width: "1120px", height: "auto" });
      const natural = all.offsetHeight, width = panel.clientWidth, height = panel.style.height ? panel.clientHeight : Math.min(innerHeight * 0.96, natural * width / 1120);
      const zoom = Math.max(0.2, Math.min(width / 1120, height / natural * (panel.style.height ? 0.98 : 1)));
      Object.assign(all.style, { zoom, width: width / zoom + "px", height: panel.style.height ? height / zoom + "px" : "auto" });
    }
    const sized = new ResizeObserver(() => { hideTip(); fitAll(); });

    let source = null, received = 0, shown = "", tip = null, nextEvent = null, touched = "", loading = false;
    const clock = () => source.clock + performance.now() - received;
    const time = (at) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const about = (id) => {
      const event = window.G?.events?.[id], look = event?.announcement || {};
      return { name: event?.name || EVENT_NAMES[id] || source.bosses.find((b) => b.id === id)?.name || id, tone: look.color || (id === "dreams" ? "#C7A0FF" : "#8BB8E8"), accent: look.accent || "color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", duration: Number(event?.duration) || 0, type: event?.type,
        text: id === "dreams" ? "The daily visit opens again. One run per account and day, for a party of three." : look.text || "", monster: window.G?.monsters?.[id] };
    };
    const paint = (node, info) => { node.style.setProperty("--tone", info.tone); node.style.setProperty("--accent", info.accent); return node; };
    function hideTip() { tip?.remove(); tip = null; }
    function showTip(card, event) {
      hideTip();
      const info = about(event.event), facts = make("dl"), boss = source.bosses.find((b) => b.id === event.event && b.live && event.live);
      const fact = (name, value) => { if (value) facts.append(make("dt", "", name), make("dd", "", value)); };
      fact("Starts", new Date(event.at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + ", " + time(event.at));
      fact(event.live ? "Now" : "In", event.live ? (boss?.maxHp ? Math.ceil(100 * boss.hp / boss.maxHp) + "% HP left" : "In progress") : calendarWait(event.at - clock()));
      if (event.respawn && !event.live) fact("Kind", "Respawn");
      if (event.event !== "dreams") fact("Lasts up to", info.duration ? Math.round(info.duration / 60) + " min" : "");
      if (info.monster) {
        fact("Health", operationsFormatCompact(info.monster.hp));
        fact("Attack", operationsFormatCompact(info.monster.attack) + " " + (info.monster.damage_type || ""));
        fact("XP", operationsFormatCompact(info.monster.xp));
      }
      fact("Server", source.realm);
      tip = paint(make("div", "ec-tip"), info);
      tip.setAttribute("role", "tooltip");
      tip.append(make("strong", "", info.name));
      if (info.text) tip.append(make("p", "", info.text));
      tip.append(facts);
      if (info.monster) tip.append(make("em", "", "Click for loot and details"));
      panel.append(tip);
      const at = card.getBoundingClientRect(), side = at.right + 280 < innerWidth ? at.right + 8 : at.left - 278 > 0 ? at.left - 278 : Math.max(8, (innerWidth - 270) / 2);
      const box = panel.getBoundingClientRect(), top = Math.max(8, Math.min(innerHeight - tip.offsetHeight - 8, side === at.right + 8 || side === at.left - 278 ? at.top - 6 : at.bottom + 6));
      const moved = getComputedStyle(panel).transform !== "none" || getComputedStyle(panel).backdropFilter !== "none";
      Object.assign(tip.style, { left: side - (moved ? box.left : 0) + "px", top: top - (moved ? box.top : 0) + "px" });
    }
    function card(event) {
      const info = about(event.event), node = paint(make("button", "ec-event" + (event.live ? " is-live" : "") + (event === nextEvent ? " is-next" : "")), info), icon = make("span", "ec-icon"), name = make("span", "ec-name", info.name);
      node.type = "button";
      node.setAttribute("aria-label", info.name + ", " + new Date(event.at).toLocaleString());
      eventIcon(icon, event.event);
      if (event.respawn && !event.live) name.append(make("small", "", time(event.at)));
      if (event.live || event === nextEvent) name.append(make("small", "", event.live ? "● LIVE" : "Next"));
      node.append(icon, name);
      node.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") showTip(node, event); });
      node.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") hideTip(); });
      node.addEventListener("focus", () => { if (node.matches(":focus-visible")) showTip(node, event); });
      node.addEventListener("blur", hideTip);
      node.addEventListener("click", (e) => {
        const key = event.event + event.at;
        if (e.pointerType === "touch" && touched !== key) { touched = key; showTip(node, event); return; }
        if (!info.monster) return;
        close.click();
        document.getElementById("caracal-boss-timers")?.querySelector('[aria-label="Close timers"]')?.click();
        operationsOpenScriptDashboard("bestiary", "Bestiary", event.event);
      });
      return node;
    }
    function render() {
      const { dates, lines, next, often, respawns } = eventCalendar(source, caveVisitNow());
      const today = new Date(clock()).toDateString();
      nextEvent = next;
      sub.textContent = source.realm + " · in your local time";
      nextUp.hidden = !next;
      if (next) {
        const info = about(next.event);
        paint(nextUp, info).replaceChildren(make("span", "ec-icon"), make("span", "", info.name + " in "), make("b"));
        eventIcon(nextUp.firstChild, next.event);
      }
      hideTip();
      grid.style.setProperty("--days", dates.length);
      grid.replaceChildren(make("span"), ...dates.map((date) => {
        const day = make("div", "ec-day" + (date.toDateString() === today ? " is-today" : ""), date.toDateString() === today ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" }));
        day.prepend(make("b", "", String(date.getDate())));
        return day;
      }));
      for (const [minute, cells] of [...(respawns.some((day) => day.length) ? [[null, respawns]] : []), ...lines]) {
        grid.append(make("div", "ec-time", minute === null ? "Respawns" : new Date(2000, 0, 1, 0, minute).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })));
        cells.forEach((events, i) => {
          const cell = make("div", "ec-cell" + (dates[i].toDateString() === today ? " is-today" : ""));
          cell.append(...events.map(card));
          grid.append(cell);
        });
      }
      foot.textContent = "Hover over an event for details. " + often.map((e) => about(e.event).name + " comes every " + calendarWait(e.every) + ". ").join("") + "Respawning bosses show only their next time; it is known once the last one is dead.";
      tick();
      fitAll();
    }
    function tick() {
      const left = nextEvent && nextUp.querySelector("b");
      if (left) left.textContent = bossCountdown(nextEvent.at - clock());
    }
    async function refresh() {
      if (document.hidden || loading || !panel.isConnected) return;
      loading = true;
      try {
        const { response, payload } = await operationsFetchJsonDeadline("/pi-monitor/spectator/snapshot?timers=1", { cache: "no-store" }, 4500);
        if (!response.ok || !payload.realms?.length) throw Error();
        source = payload.realms.find((r) => r.realm === realm) || payload.realms[0];
        received = performance.now();
        const key = JSON.stringify([source.calendar, source.repeats, source.bosses.map((b) => [b.id, !!b.live, b.respawn && b.next]), caveVisitNow()?.next, new Date(source.clock).toDateString()]);
        if (key !== shown && panel.isConnected) { shown = key; render(); }
      } catch { if (!source) foot.textContent = "Schedule unavailable · Retrying…"; }
      finally { loading = false; }
    }
    const second = setInterval(tick, 1000), poll = setInterval(refresh, 10000);
    sized.observe(panel);
    panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close.click(); } });
    close.onclick = () => { clearInterval(second); clearInterval(poll); sized.disconnect(); panel.remove(); };
    refresh();
  }

  /** "3 h 20 min", "2 days 4 h" */
  function calendarWait(ms) {
    const minutes = Math.max(1, Math.round(ms / 60000)), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24);
    if (days) return days + (days === 1 ? " day" : " days") + (hours % 24 ? " " + (hours % 24) + " h" : "");
    return hours ? hours + " h" + (minutes % 60 ? " " + (minutes % 60) + " min" : "") : minutes + " min";
  }

  /** Servers none of our characters is on, from what other players' scripts report (boss radar): only their bosses are known, not the events. */
  function reportedRealms(bosses, known, now) {
    const realms = new Map();
    for (const boss of bosses || []) {
      const realm = boss.region + boss.id;
      if (known.includes(realm)) continue;
      if (!realms.has(realm)) realms.set(realm, { realm, clock: now, reported: true, calendar: [], repeats: [], bosses: [] });
      realms.get(realm).bosses.push({ id: boss.type, name: window.G?.monsters?.[boss.type]?.name || operationsCatalogLabel(boss.type), live: boss.live, next: boss.live ? null : boss.respawn, respawn: !boss.live,
        start: null, end: null, map: boss.map, hp: boss.hp, maxHp: boss.level === 1 ? window.G?.monsters?.[boss.type]?.hp || null : null });
    }
    return [...realms.values()];
  }

  function openBossTimers() {
    const existing = document.getElementById("caracal-boss-timers");
    if (existing) return existing.focus();
    const make = operationsMake;
    const panel = make("section");
    panel.id = "caracal-boss-timers";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "World boss timers");
    panel.tabIndex = -1;
    const style = make("style");
    style.textContent = `
      #caracal-boss-timers {
        position:fixed;z-index:2147483645;top:9vh;left:max(8px,calc(50vw - 235px));
        width:min(470px,calc(100vw - 16px));max-height:82vh;max-height:82dvh;resize:both;min-width:320px;min-height:180px;
        display:flex;flex-direction:column;background:var(--clive-window,#10131b);color:var(--clive-text,#eef1f8);
        border:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent);border-radius:12px;box-shadow:0 15px 55px #000a;
        font:14px/1.4 system-ui,sans-serif;text-align:left;outline:none;overflow:hidden;box-sizing:border-box;
      }
      #caracal-boss-timers header {display:flex;gap:10px;align-items:center;background:var(--clive-window-2,#181c28);padding:10px 14px;cursor:move;touch-action:none;user-select:none}
      #caracal-boss-timers header strong {font-size:16px;flex:1}
      #caracal-boss-timers :is(select,button) {color:var(--clive-text,#eef1f8);background:var(--clive-window-2,#181c28);border:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent);border-radius:6px;padding:5px 8px;cursor:pointer;font:inherit}
      #caracal-boss-timers header button {font-size:20px;line-height:20px}
      #caracal-boss-timers .bt-list {overflow:auto;overscroll-behavior:contain;padding:0 14px 8px}
      #caracal-boss-timers .bt-group {font-size:11px;font-weight:750;text-transform:uppercase;letter-spacing:1.4px;color:var(--clive-muted,#98a1b6);padding-top:13px}
      #caracal-boss-timers .bt-row {display:flex;gap:10px;align-items:center;text-align:left;width:100%;background:transparent;padding:10px 0;border:0;border-bottom:1px solid var(--clive-window-2,#181c28);border-radius:0}
      #caracal-boss-timers .bt-row::after {content:"›";font-size:18px;color:var(--clive-muted,#98a1b6)}
      #caracal-boss-timers .bt-row:is(:hover,:focus-visible) {background:color-mix(in srgb,var(--clive-accent,#d4f84a) 12%,var(--clive-window-2,#181c28));outline:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)}
      #caracal-boss-timers .bt-icon {display:grid;place-items:center;width:34px;height:36px;overflow:hidden;border-radius:6px;background:var(--clive-window-2,#181c28);color:var(--clive-muted,#98a1b6)}
      #caracal-boss-timers .bt-main {flex:1;min-width:0}
      #caracal-boss-timers .bt-sub,#caracal-boss-timers footer {font-size:12px;color:var(--clive-muted,#98a1b6)}
      #caracal-boss-timers .bt-time {font:600 16px ui-monospace,monospace;color:var(--clive-accent,#d4f84a)}
      #caracal-boss-timers .bt-live {color:#55e4b7;font-size:13px;font-weight:750}
      #caracal-boss-timers footer {padding:9px 14px;border-top:1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 18%,transparent)}
    `;
    const header = make("header"), realms = make("select"), close = make("button", "", "×");
    realms.setAttribute("aria-label", "Realm");
    close.setAttribute("aria-label", "Close timers");
    const view = make("button", "", "📅 Calendar");
    view.style.fontSize = "13px";
    view.title = "The events of the next seven days";
    view.onclick = () => openEventCalendar(realms.value);
    header.append(make("strong", "", "Timers"), view, realms, close);
    const list = make("div", "bt-list"), foot = make("footer", "", "Reading the realm schedule…");
    panel.append(style, header, list, foot);
    document.body.appendChild(panel);
    panel.focus();

    let data = [], received = 0, clocks = [], loading = false, reported = [], reportedAt = 0, reportedOffset = 0;
    scaleWithWidth(panel);
    const fit = floatingWindow(panel, header, "caracal-window-timers");

    const local = at => new Date(at).toLocaleString(undefined, {weekday:"short",hour:"numeric",minute:"2-digit"});
    function update() {
      if (document.hidden) return;
      const elapsed = performance.now() - received;
      if (elapsed > 20000 && data.length) {
        list.replaceChildren();
        foot.textContent = "Schedule offline · Retrying…";
        return;
      }
      for (const { node, remaining, live } of clocks) {
        const left = remaining - elapsed;
        const text = live ? (left > 0 ? "Ends in ~" + bossCountdown(left) : "In progress") : bossCountdown(left);
        if (node.textContent !== text) node.textContent = text;
      }
    }
    function render() {
      const source = data.find(r => r.realm === realms.value);
      const scroll = list.scrollTop;
      const focused = list.contains(document.activeElement) ? document.activeElement.dataset.timerKey : null;
      list.replaceChildren();
      clocks = [];
      if (!source) {
        foot.textContent = "Waiting for a connected realm…";
        return;
      }
      const cave = source.reported ? null : caveVisitNow(), shownRows = timerRows(source, cave, caveGuideOpen), { active, upcoming } = shownRows, rest = source.reported ? [] : shownRows.rest;
      function row(boss, detail, at, live) {
        const line = make("button", "bt-row"), icon = make("span", "bt-icon"), main = make("div","bt-main");
        line.type = "button";
        line.dataset.timerKey = boss.id + (live ? "-live" : "-next");
        line.title = boss.open ? "Open the cave window" : boss.event ? "Open the event calendar" : "View " + boss.name + " loot in the Bestiary";
        line.setAttribute("aria-label", line.title);
        line.addEventListener("click", () => {
          if (boss.open) return boss.open();
          if (boss.event) return openEventCalendar(realms.value);
          close.click();
          operationsOpenScriptDashboard("bestiary", "Bestiary", boss.id);
        });
        eventIcon(icon, boss.id);
        const sub = make("div", "bt-sub", live ? "In progress" : detail);
        main.append(make("strong", "", boss.name), sub);
        const time = make("span", live ? "bt-live" : "bt-time", live ? "LIVE" : "—");
        if (boss.ready) Object.assign(time, {className: "bt-live", textContent: "READY"});
        if (at) clocks.push({node: live ? sub : time, remaining: at - source.clock, live});
        if (live && detail) main.append(make("div","bt-sub",detail));
        line.append(icon, main, time);
        list.appendChild(line);
        if (focused === line.dataset.timerKey) line.focus({preventScroll:true});
      }
      if (active.length) {
        list.append(make("div", "bt-group", "Running now"));
        for (const b of active) {
          const hp = b.maxHp > 0 && b.hp != null ? Math.ceil(100 * b.hp / b.maxHp) + "% HP" : "";
          row(b, b.daily ? "Your team is inside" : [b.map, hp].filter(Boolean).join(" · "), b.end, true);
        }
      }
      if (upcoming.length) list.append(make("div","bt-group","Upcoming · local time"));
      let previous = Math.max(0, ...active.map(b => b.start || 0));
      for (const b of upcoming) {
        if (b.ready) { row(b, "Today's visit is open · renews " + local(b.next), null, false); continue; }
        const minutes = Math.round((b.next - previous) / 60000);
        const interval = minutes < 60 ? minutes + "m" :
          Math.floor(minutes / 60) + "h" + (minutes % 60 ? " " + (minutes % 60) + "m" : "");
        const gap = previous && minutes >= 0 ? " · +" + interval : "";
        row(b, local(b.next) + (b.respawn ? " · Respawn" : b.daily ? " · Once a day" : "") + gap, b.next, false);
        previous = b.next;
      }
      for (const b of rest) row(b, b.daily ? "Not checked yet" : "No published start", null, false);
      foot.textContent = source.reported ? "Reported by other players' scripts. Events are known only for servers your characters are on." : "+ shows the gap between starts. End times can extend.";
      update();
      list.scrollTop = scroll;
      fit();
    }
    async function refresh() {
      if (document.hidden || loading || !panel.isConnected) return;
      loading = true;
      try {
        const {response, payload} = await operationsFetchJsonDeadline("/pi-monitor/spectator/snapshot?timers=1", {cache:"no-store"}, 4500);
        if (!panel.isConnected) return;
        if (!response.ok || !Array.isArray(payload.realms)) throw Error();
        if (Date.now() - reportedAt > 60000) {
          reportedAt = Date.now();
          await operationsFetchJsonDeadline("/pi-monitor/spectator/snapshot?bosses=1", {cache:"no-store"}, 4500).then((radar) => {
            if (radar.response.ok && Array.isArray(radar.payload.bosses)) reported = radar.payload.bosses;
          }).catch(() => {});
          if (!panel.isConnected) return;
          if (payload.realms.length) reportedOffset = payload.realms[0].clock - Date.now();
        }
        received = performance.now();
        data = payload.realms.concat(reportedRealms(reported, payload.realms.map(r => r.realm), Date.now() + reportedOffset));
        const selected = realms.value;
        const names = data.map(r => r.realm).sort();
        if (names.join() !== Array.from(realms.options, o => o.value).join()) {
          realms.replaceChildren(...names.map(name => new Option(name, name)));
          if (names.includes(selected)) realms.value = selected;
        }
        realms.hidden = !names.length;
        render();
      } catch {
        foot.textContent = "Schedule unavailable · Retrying…";
      } finally { loading = false; }
    }
    realms.onchange = render;
    const tick = setInterval(update, 500), poll = setInterval(refresh, 5000);
    const escape = e => { if (e.key === "Escape") close.click(); };
    window.addEventListener("resize", fit);
    document.addEventListener("visibilitychange", refresh);
    panel.addEventListener("keydown", escape);
    close.onclick = () => {
      clearInterval(tick);
      clearInterval(poll);
      window.removeEventListener("resize", fit);
      document.removeEventListener("visibilitychange", refresh);
      panel.remove();
    };
    refresh();
  }

  /** [label, icon, title, handler, tone] */
  function operationsPanelActions() {
    const panel = (id, label) => () => operationsOpenScriptDashboard(id, label);
    return [
      ["Mail", "✉", "Open the server-backed CaracAL mail panel", panel("mail", "Mail"), "mail"],
      ["Catalog", "▦", "Open the client-free Adventure Land equipment catalog", panel("catalog", "Catalog"), "catalog", true],
      ["Timers", "◷", "Bosses, dungeons and the event calendar", openBossTimers, "market", true],
      ["Bestiary", "▤", "Open the client-free CaracAL bestiary", panel("bestiary", "Bestiary"), "bestiary", true],
      ["Drops", "🎲", "How many kills an item takes", panel("drop-calculator", "Drop Calculator"), "bestiary", true],
      ["Characters", "🧳", "Gear and bags of all your characters, and storage characters", panel("alts", "Characters"), "storage"],
      ["Logistics", "🚚", "Move items between your storage characters and the bank", panel("logistics", "Logistics"), "storage"],
      ["Skills", "✦", "Open the client-free Adventure Land skills catalog", panel("skills", "Skills"), "skills", true],
      ["Inspect stand", "🛒", "Show the items currently listed on the merchant stand", panel("merchant-stand", "Inspect stand"), "stand"],
      ["Market trends", "📈", "Show market price trends and player market", panel("merchant-market-trends", "Market trends"), "market", true],
      ["Inspect bank", "▥", "Open the server-persisted bank snapshot", panel("bank", "Inspect bank"), "bank"],
      ["Gear Tiers", "⚔", "Open Gear Tiers", panel("gear-tiers", "Gear Tiers"), "gear-tiers", true],
      ["Runtime", "🖥", "Open Trio Runtime", panel("trio-runtime", "Trio Runtime"), "runtime"],
      ["Storage", "▤", "Open shared script storage", panel("script-storage", "Script Storage"), "storage"],
      ["Logs", "≡", "Open server-persisted per-character activity logs", panel("logs", "Logs"), "logs", true],
      ["Settings", "⚙", "Open CaracAL settings", () => openSettingsPanel(), "settings"],
    ];
  }

  function operationsHeaderActions(snapshots) {
    const actions = operationsMake("nav", "caracal-ops-header-actions");
    actions.appendChild(operationsModeSwitcher());
    operationsPanelActions().forEach((action) => actions.append(operationsHeaderAction(...action)));
    return actions;
  }

  function operationsCharacterColumns(container, count) {
    const gap = Number.parseFloat(window.getComputedStyle(container).columnGap) || 16;
    const minimumTileWidth = 350;
    const availableWidth = Math.max(minimumTileWidth, container.clientWidth);
    return Math.max(1, Math.min(count || 1, Math.floor((availableWidth + gap) / (minimumTileWidth + gap))));
  }

  function operationsLayoutCharacterTiles(container, boxes, snapshots) {
    if (!container) return;
    container.querySelectorAll(":scope > .caracal-character-activity").forEach((tile) => tile.remove());
    const columns = operationsCharacterColumns(container, boxes.length);
    const characterRows = Math.ceil(boxes.length / columns);
    container.style.setProperty("--caracal-character-columns", String(columns));
    container.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    boxes.forEach((box, index) => {
      box.style.gridColumn = String((index % columns) + 1);
      box.style.gridRow = String(Math.floor(index / columns) + 1);
      box.style.width = "100%";
    });
    snapshots.forEach((snapshot, index) => {
      const tile = operationsCharacterActivityTile(snapshot);
      tile.style.gridColumn = String((index % columns) + 1);
      tile.style.gridRow = String(characterRows + Math.floor(index / columns) + 1);
      tile.style.width = "100%";
      container.appendChild(tile);
    });
  }

  function hubMinimapEnabled() {
    return hubMinimapPreferenceEnabled();
  }

  function hubMinimapPreferenceEnabled() {
    try { return localStorage.getItem(HUB_MINIMAP_VIEW_KEY) === "true"; } catch (_) { return false; }
  }

  function saveHubMinimapPreference(enabled) {
    try { localStorage.setItem(HUB_MINIMAP_VIEW_KEY, enabled ? "true" : "false"); } catch (_) { }
  }

  function hubMinimapUrl(name) {
    const url = new URL(characterHubUrl(name));
    url.searchParams.set("pi_minimap", "1");
    return url.toString();
  }

  function renderHubMinimapViews() {
    if (document.hidden || spectatorSuspended) return;
    const enabled = operationsLayoutMode === "classic" && hubMinimapEnabled();
    document.querySelectorAll(".botUIContainer > .box .minimap").forEach((map) => {
      let frame = map.querySelector(":scope > .caracal-hub-minimap");
      const image = map.querySelector("img");
      if (!enabled) {
        frame?.remove();
        if (image) image.style.removeProperty("display");
        map.classList.remove("caracal-hub-minimap-active");
        return;
      }
      const box = map.closest(".box");
      const name = operationsRead(box, "name", "");
      if (!name) return;
      const source = hubMinimapUrl(name);
      if (frame) frame.title = `Hub view of ${name}`;
      if (!frame) {
        frame = document.createElement("iframe");
        frame.className = "caracal-hub-minimap";
        frame.title = `Hub view of ${name}`;
        frame.loading = "lazy";
        Object.assign(frame.style, { display: "block", width: "100%", height: "100%", minHeight: "180px", border: "0", background: "#05080d" });
        map.appendChild(frame);
      }
      if (frame.dataset.characterName !== name || frame.dataset.source !== source) {
        frame.dataset.characterName = name;
        frame.dataset.source = source;
        frame.src = source;
      }
      if (image) image.style.setProperty("display", "none", "important");
      map.classList.add("caracal-hub-minimap-active");
    });
  }

  function operationsGraphPoints(history) {
    return (Array.isArray(history) ? history : [])
      .map((point) => ({
        time: operationsTimestamp(Array.isArray(point) ? point[0] : point?.time ?? point?.at ?? point?.timestamp),
        value: Array.isArray(point) ? point[1] : point?.value ?? point?.amount ?? point?.total,
      }))
      .filter((point) => Number.isFinite(point.time) && point.value !== null && point.value !== undefined &&
        point.value !== "" && typeof point.value !== "boolean" && Number.isFinite(Number(point.value)))
      .map(point => ({ time: point.time, value: Number(point.value) }))
      .sort((left, right) => left.time - right.time);
  }

  function operationsGraphDamageScore(entry) {
    if (!entry || typeof entry !== "object") return 0;
    return Math.max(0, Number(entry.dps) || 0) + ["damage", "burn", "blast", "base", "cleave", "heal", "manaSteal", "damageReturn", "reflect"]
      .reduce((sum, key) => sum + Math.max(0, Number(entry[key]) || 0), 0);
  }

  function operationsGraphItemTotals(source) {
    if (!source || typeof source !== "object") return {};
    const candidates = [
      source.itemTotals,
      source.itemCounts,
      source.loot?.itemTotals,
      source.loot?.itemCounts,
      source.totals?.items,
      source.loot?.totals?.items,
      source.items,
    ];
    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
      const entries = Object.entries(candidate).filter(([, value]) => Number(value) > 0);
      if (entries.length) return Object.fromEntries(entries);
    }
    return {};
  }

  function operationsGraphNormalizeMetrics(metrics) {
    const source = metrics && typeof metrics === "object" ? metrics : {};
    const normalized = { ...source };
    normalized.startedAt = operationsTimestamp(source.startedAt ?? source.sessionStartedAt) || 0;
    normalized.lootGold = operationsEarnedGoldValue(source);
    normalized.xpGained = operationsSessionXpValue(source);
    normalized.mobKills = source.killsByMonster && typeof source.killsByMonster === "object" ? source.killsByMonster : source.mobKills && typeof source.mobKills === "object" ? source.mobKills : {};
    normalized.itemCounts = operationsGraphItemTotals(source);
    normalized.damage = source.damage && typeof source.damage === "object" ? { ...source.damage } : {};
    Object.entries(source.dpsByCharacter || {}).forEach(([name, dps]) => {
      if (normalized.damage[name] || typeof dps !== "number" || !Number.isFinite(dps) || dps < 0) return;
      normalized.damage[name] = { dps, since: operationsTimestamp(source.startedAt) || 0 };
    });
    if (!Object.keys(normalized.damage).length && typeof source.dps === "number" && Number.isFinite(source.dps) && source.dps >= 0) {
      normalized.damage[source.characterName || "Trio"] = { dps: source.dps, since: operationsTimestamp(source.startedAt) || 0 };
    }
    return normalized;
  }

  function operationsGraphMemberDamage(source) {
    const members = source?.members;
    if (!members || typeof members !== "object" || Array.isArray(members)) return {};
    const damage = {};
    Object.entries(members).forEach(([name, member]) => {
      if (!member || member.included === false) return;
      const metrics = member.metrics && typeof member.metrics === "object" ? member.metrics : {};
      const dps = typeof metrics.dps === "number" && Number.isFinite(metrics.dps) && metrics.dps >= 0 ? metrics.dps : null;
      const directDamage = typeof metrics.damage === "number" && Number.isFinite(metrics.damage) && metrics.damage >= 0 ? metrics.damage : null;
      if (dps === null && directDamage === null) return;
      const since = operationsTimestamp(
        metrics.startedAt
        ?? metrics.sessionStartedAt
        ?? member.dashboard?.startedAt
        ?? source.startedAt
        ?? source.sessionStartedAt,
      ) || 0;
      damage[name] = {
        ...(dps !== null ? { dps } : {}),
        ...(directDamage !== null ? { damage: directDamage } : {}),
        since,
      };
    });
    return damage;
  }

  function operationsGraphFromTrio(trio, loot) {
    const trioItems = operationsGraphItemTotals(trio);
    const lootItems = operationsGraphItemTotals(loot);
    const itemTotals = Object.keys(trioItems).length ? trioItems : lootItems;
    const normalized = operationsGraphNormalizeMetrics({
      ...trio,
      lootGold: operationsEarnedGoldValue(trio),
      xpGained: trio.xpEarned,
      itemTotals,
    });
    normalized.startedAt = operationsTimestamp(trio.startedAt ?? trio.sessionStartedAt) || normalized.startedAt || 0;
    normalized.updatedAt = operationsTimestamp(trio.updatedAt) || 0;
    normalized.history = { ...(trio.history || {}) };
    const memberMetrics = Object.values(trio.members || {})
      .filter((member) => member?.included && member.metrics && typeof member.metrics === "object")
      .map((member) => ({ metrics: operationsGraphNormalizeMetrics(member.metrics) }));
    if (memberMetrics.length) {
      const memberGoldHistory = operationsGraphAggregateHistory(memberMetrics, "gold", normalized.updatedAt);
      const memberXpHistory = operationsGraphAggregateHistory(memberMetrics, "xp", normalized.updatedAt);
      if (memberGoldHistory.length) normalized.history.gold = memberGoldHistory;
      if (memberXpHistory.length) normalized.history.xp = memberXpHistory;
    }
    normalized.mobKills = trio.killsByMonster || normalized.mobKills;
    normalized.itemCounts = itemTotals;
    const memberDamage = operationsGraphMemberDamage(trio);
    if (Object.keys(memberDamage).length) {
      const existingDamage = Object.fromEntries(
        Object.entries(normalized.damage).filter(([name]) => name !== "Trio" && name !== trio.characterName),
      );
      normalized.damage = { ...existingDamage, ...memberDamage };
    }
    return normalized;
  }

  function operationsGraphAggregateHistory(records, name, updatedAt) {
    const lists = records.map(({ metrics }) => operationsGraphPoints(metrics?.history?.[name])).filter((points) => points.length);
    if (!lists.length) return [];
    const first = Math.min(...lists.map((points) => points[0].time));
    const last = Math.max(...lists.map((points) => points[points.length - 1].time), operationsTimestamp(updatedAt) || 0);
    const start = Math.floor(first / 60000) * 60000;
    const points = [];
    for (let time = start, index = 0; time <= last && index < 1440; time += 60000, index += 1) {
      const value = lists.reduce((sum, list) => {
        let carried = 0;
        for (const point of list) {
          if (point.time > time) break;
          carried = point.value;
        }
        return sum + carried;
      }, 0);
      points.push([time, value]);
    }
    return points;
  }

  function operationsGraphPrimary(snapshots) {
    const trio = snapshots.map((snapshot) => snapshot.shared?.trio).find((record) => record && (record.history || record.killsByMonster || record.loot));
    const loot = snapshots.map((snapshot) => snapshot.shared?.loot).find((record) => Object.keys(operationsGraphItemTotals(record)).length);
    if (trio) return operationsGraphFromTrio(trio, loot);
    const records = snapshots
      .map((snapshot) => ({ snapshot, metrics: operationsGraphNormalizeMetrics(snapshot.shared?.metrics || {}) }))
      .filter(({ metrics }) => metrics && (
        Object.keys(metrics.history || {}).length
        || Object.keys(metrics.damage || {}).length
        || Object.keys(metrics.mobKills || {}).length
        || Object.keys(metrics.itemCounts || {}).length
      ));
    if (!records.length) return null;

    const nonMerchants = records.filter(({ snapshot }) => String(snapshot.role || "").toLowerCase() !== "merchant");
    const source = nonMerchants.length ? nonMerchants : records;
    const aggregate = {
      members: Object.fromEntries(source.map(({ snapshot, metrics }) => [snapshot.name || metrics.characterName,
        { included: true, metrics }])),
      history: {},
      damage: {},
      mobKills: {},
      itemCounts: {},
      lootGold: null,
      xpGained: null,
      kills: 0,
      startedAt: 0,
      updatedAt: 0,
    };

    source.forEach(({ metrics }) => {
      const historyTimes = [
        ...operationsGraphPoints(metrics.history?.gold),
        ...operationsGraphPoints(metrics.history?.xp),
      ].map((point) => point.time);
      const startedAt = operationsTimestamp(metrics.startedAt) || (historyTimes.length ? Math.min(...historyTimes) : operationsTimestamp(metrics.updatedAt) || 0);
      if (startedAt > 0 && (!aggregate.startedAt || startedAt < aggregate.startedAt)) aggregate.startedAt = startedAt;
      aggregate.updatedAt = Math.max(aggregate.updatedAt, operationsTimestamp(metrics.updatedAt) || 0, ...historyTimes);
      const gold = operationsEarnedGoldValue(metrics), xp = operationsSessionXpValue(metrics);
      if (gold !== null) aggregate.lootGold = (aggregate.lootGold ?? 0) + gold;
      if (xp !== null) aggregate.xpGained = (aggregate.xpGained ?? 0) + xp;
      const credits = Number(metrics.kills);
      if (Number.isFinite(credits) && credits >= 0) aggregate.kills += credits;

      Object.entries(metrics.mobKills || {}).forEach(([name, value]) => {
        const credits = Number(value);
        if (Number.isFinite(credits) && credits >= 0) aggregate.mobKills[name] = (aggregate.mobKills[name] || 0) + credits;
      });
      Object.entries(metrics.itemCounts || {}).forEach(([name, value]) => {
        aggregate.itemCounts[name] = (aggregate.itemCounts[name] || 0) + (Number(value) || 0);
      });
      Object.entries(metrics.damage || {}).forEach(([name, entry]) => {
        if (operationsGraphDamageScore(entry) <= operationsGraphDamageScore(aggregate.damage[name])) return;
        aggregate.damage[name] = entry;
      });
    });

    aggregate.history.gold = operationsGraphAggregateHistory(source, "gold", aggregate.updatedAt);
    aggregate.history.xp = operationsGraphAggregateHistory(source, "xp", aggregate.updatedAt);
    return aggregate;
  }

  function operationsGraphHistory(metrics, name, unitSeconds, clock, startedAt, currentValue) {
    const points = operationsGraphPoints(metrics?.history?.[name]);
    const result = points
      .map((point) => ({
        time: point.time,
        value: (point.time - startedAt) > 0 ? point.value / ((point.time - startedAt) / 1000 / unitSeconds) : 0,
      }))
      .filter((point) => point.time - startedAt >= 60000);
    const elapsed = clock - startedAt;
    if (elapsed > 0 && Number.isFinite(Number(currentValue))) {
      result.push({ time: clock, value: Number(currentValue) / (elapsed / 1000 / unitSeconds) });
    }
    return result.slice(-60);
  }

  function operationsGraphGoldWindow(metrics, clock) {
    return operationsGraphCounterWindow(metrics, clock, "gold");
  }

  function operationsGraphCounterWindow(metrics, clock, name) {
    const members = metrics.members && typeof metrics.members === "object"
      ? Object.values(metrics.members).filter(member => member?.included && member.metrics).map(member => member.metrics)
      : [metrics];
    const tracks = members.map(member => ({
      total: name === "xp" ? operationsSessionXpValue(member) : operationsEarnedGoldValue(member),
      points: operationsGraphPoints(member.history?.[name]).filter(point => point.time <= clock),
    })).filter(track => track.total !== null);
    if (!tracks.length || tracks.some(track => !track.points.length)) return null;
    tracks.forEach(track => {
      let earned = 0;
      let previous = track.points[0].value;
      const rawLast = track.points[track.points.length - 1].value;
      track.points = track.points.map(point => {
        earned += point.value >= previous ? point.value - previous : Math.max(0, point.value);
        previous = point.value;
        return { time: point.time, value: earned };
      });
      track.total = earned + (track.total >= rawLast ? track.total - rawLast : Math.max(0, track.total));
    });
    const startedAt = Math.max(...tracks.map(track => track.points[0].time));
    if (startedAt > clock) return null;
    const valueAt = (track, time) => {
      let value = track.points[0].value;
      for (const point of track.points) {
        if (point.time > time) break;
        value = point.value;
      }
      return value;
    };
    const baselines = tracks.map(track => valueAt(track, startedAt));
    const delta = (value, baseline) => value >= baseline ? value - baseline : value;
    const times = [...new Set(tracks.flatMap(track => track.points.map(point => point.time)))]
      .filter(time => time >= startedAt && time <= clock).sort((a, b) => a - b);
    const history = times.map(time => [time, tracks.reduce((sum, track, index) => sum + delta(valueAt(track, time), baselines[index]), 0)]);
    const total = tracks.reduce((sum, track, index) => sum + delta(track.total, baselines[index]), 0);
    return { startedAt, total, history };
  }

  function operationsGraphResetBaseline(metrics) {
    const historyValue = (name) => {
      const points = operationsGraphPoints(metrics.history?.[name]);
      return points.length ? points[points.length - 1].value : 0;
    };
    const damageCounters = ["damage", "burn", "blast", "base", "cleave", "heal", "manaSteal", "damageReturn", "reflect"];
    return {
      gold: Math.max(Number(metrics.lootGold) || 0, historyValue("gold")),
      xp: Math.max(Number(metrics.xpGained) || 0, historyValue("xp")),
      kills: Number(metrics.kills) || 0,
      mobKills: { ...(metrics.mobKills || {}) },
      itemCounts: { ...(metrics.itemCounts || {}) },
      damage: Object.fromEntries(Object.entries(metrics.damage || {}).map(([name, entry]) => [name, Object.fromEntries(
        damageCounters.filter((key) => typeof entry?.[key] === "number" && Number.isFinite(entry[key]) && entry[key] >= 0)
          .map((key) => [key, entry[key]]).concat([["since", operationsTimestamp(entry?.since)]]),
      )])),
      members: Object.fromEntries(Object.entries(metrics.members || {}).filter(([, member]) => member?.included && member.metrics)
        .map(([name, member]) => {
          const source = member.metrics;
          const counter = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
          const map = source => source && typeof source === "object" && !Array.isArray(source)
            ? Object.fromEntries(Object.entries(source).filter(([, value]) => counter(value) !== null)) : null;
          return [name, { gold: operationsEarnedGoldValue(source), xp: operationsSessionXpValue(source),
            startedAt: operationsTimestamp(source.startedAt ?? source.sessionStartedAt),
            kills: counter(source.kills), mobKills: map(source.killsByMonster ?? source.mobKills),
            itemCounts: map(source.itemTotals ?? source.itemCounts) }];
        })),
    };
  }

  function operationsSessionMetricsReset(sample) {
    if (!sample?.sessionKey) return null;
    const marker = operationsStoredObject(operationsStorageSnapshot?.entries, OPERATIONS_SESSION_METRICS_RESET_KEY);
    const resetAt = operationsTimestamp(marker?.resetAt);
    const scopeMatches = marker?.version === 3
      ? String(marker.sessionKey || "").split("|")[0].split(",").some(name => name && String(sample.sessionKey).split("|")[0].split(",").includes(name))
      : marker?.sessionKey === sample.sessionKey;
    return (marker?.version === 1 || marker?.version === 2 || marker?.version === 3)
      && scopeMatches
      && Number.isFinite(resetAt)
      && marker.baseline && typeof marker.baseline === "object"
      ? { ...marker, resetAt }
      : null;
  }

  function operationsGraphResetCounterWindow(metrics, marker, clock, name) {
    const members = metrics.members && typeof metrics.members === "object"
      ? Object.entries(metrics.members).filter(([, member]) => member?.included && member.metrics)
      : [["aggregate", { included: true, metrics }]];
    const prepared = {};
    for (const [key, member] of members) {
      const epoch = operationsTimestamp(member.metrics.startedAt ?? member.metrics.sessionStartedAt);
      const newerCounter = epoch !== null && epoch > marker.resetAt;
      const points = operationsGraphPoints(member.metrics.history?.[name]).filter(point => point.time <= clock
        && (!newerCounter || point.time >= epoch));
      let baseline = marker.baseline?.members?.[key]?.[name];
      if (key === "aggregate") baseline = marker.baseline?.[name];
      if (newerCounter) baseline = 0;
      const priorEpoch = marker.baseline?.members?.[key]?.startedAt;
      if (!newerCounter && typeof priorEpoch === "number" && Number.isFinite(priorEpoch) && priorEpoch > 0 && priorEpoch !== epoch) return null;
      if (baseline === undefined || baseline === null) {
        const prior = points.filter(point => point.time <= marker.resetAt).at(-1);
        if (!prior) return null;
        baseline = prior.value;
      }
      if (typeof baseline !== "number" || !Number.isFinite(baseline) || baseline < 0) return null;
      prepared[key] = { included: true, metrics: { ...member.metrics,
        history: { ...member.metrics.history, [name]: [[marker.resetAt, baseline],
          ...points.filter(point => point.time > marker.resetAt).map(point => [point.time, point.value])] } } };
    }
    return operationsGraphCounterWindow({ members: prepared }, clock, name);
  }

  function operationsGraphResetMemberCounters(metrics, marker) {
    if (!metrics.members || typeof metrics.members !== "object") return null;
    const valid = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
    const result = { kills: null, mobKills: {}, itemCounts: {}, coverage: {
      partial: false, unavailableMembers: [], gapMembers: [], itemsUnavailable: true,
    } };
    const savedMembers = marker.baseline?.members || {};
    const present = new Set();
    Object.entries(metrics.members).forEach(([name, member]) => {
      if (!member?.included || !member.metrics) return;
      present.add(name);
      const source = member.metrics, before = savedMembers[name];
      const epoch = operationsTimestamp(source.startedAt ?? source.sessionStartedAt);
      const newer = epoch !== null && epoch > marker.resetAt;
      const incompatibleEpoch = valid(before?.startedAt) && before.startedAt > 0 && epoch !== before.startedAt && !newer;
      if (newer && before) result.coverage.gapMembers.push(name);
      if (incompatibleEpoch) result.coverage.gapMembers.push(name);
      const delta = (current, prior) => current >= prior ? current - prior : current;
      let priorKills = incompatibleEpoch ? null : before?.kills;
      if (!valid(priorKills) && !newer && !incompatibleEpoch) {
        const prior = operationsGraphPoints(source.history?.kills).filter(point => point.time <= marker.resetAt).at(-1);
        priorKills = prior?.value;
      }
      let hasCounter = false;
      if (valid(source.kills) && (newer || valid(priorKills))) {
        result.kills = (result.kills ?? 0) + (newer ? source.kills : delta(source.kills, priorKills));
        hasCounter = true;
      } else result.coverage.partial = true;
      for (const [field, current] of [["mobKills", source.killsByMonster ?? source.mobKills],
        ["itemCounts", source.itemTotals ?? source.itemCounts]]) {
        const previous = incompatibleEpoch ? null : before?.[field];
        const mapAvailable = current && typeof current === "object" && !Array.isArray(current);
        const baselineAvailable = previous && typeof previous === "object" && !Array.isArray(previous);
        if (!mapAvailable || !newer && !baselineAvailable) { result.coverage.partial = true; continue; }
        hasCounter = true;
        if (field === "itemCounts") result.coverage.itemsUnavailable = false;
        Object.entries(current).forEach(([key, value]) => {
          if (!valid(value)) { result.coverage.partial = true; return; }
          let prior = previous?.[key];
          if (!newer && prior === undefined && Object.keys(previous).length < 60) prior = 0;
          if (!newer && !valid(prior)) { result.coverage.partial = true; return; }
          const gain = newer ? value : delta(value, prior);
          if (gain > 0) result[field][key] = (result[field][key] || 0) + gain;
        });
      }
      if (!hasCounter) result.coverage.unavailableMembers.push(name);
    });
    Object.keys(savedMembers).forEach(name => {
      if (!present.has(name)) result.coverage.gapMembers.push(name);
    });
    result.coverage.partial = result.coverage.partial || result.coverage.gapMembers.length > 0 || result.coverage.unavailableMembers.length > 0;
    return result;
  }

  function operationsGraphMetricsAfterReset(metrics, marker) {
    const baseline = marker.baseline || {};
    const resetAt = marker.resetAt;
    const delta = (current, before) => {
      const value = Math.max(0, Number(current) || 0);
      const prior = Math.max(0, Number(before) || 0);
      return value >= prior ? value - prior : value;
    };
    const history = { ...(metrics.history || {}) };
    ["gold", "xp"].forEach((name) => {
      const prior = Number(baseline[name]) || 0;
      history[name] = [[resetAt, 0], ...operationsGraphPoints(metrics.history?.[name])
        .filter((point) => point.time > resetAt)
        .map((point) => [point.time, delta(point.value, prior)])];
    });
    const memberCounters = operationsGraphResetMemberCounters(metrics, marker);
    const mobKills = memberCounters ? memberCounters.mobKills : Object.fromEntries(Object.entries(metrics.mobKills || {})
      .map(([name, value]) => [name, delta(value, baseline.mobKills?.[name])]).filter(([, value]) => value > 0));
    const itemCounts = memberCounters ? memberCounters.itemCounts : Object.fromEntries(Object.entries(metrics.itemCounts || {})
      .map(([name, value]) => [name, delta(value, baseline.itemCounts?.[name])]).filter(([, value]) => value > 0));
    const damageCounters = ["damage", "burn", "blast", "base", "cleave", "heal", "manaSteal", "damageReturn", "reflect"];
    const damage = Object.fromEntries(Object.entries(metrics.damage || {}).map(([name, entry]) => {
      const adjusted = { ...entry, since: resetAt };
      delete adjusted.dps;
      const epoch = operationsTimestamp(metrics.members?.[name]?.metrics?.startedAt);
      const newerCounter = (operationsTimestamp(entry?.since) || 0) > resetAt || (epoch || 0) > resetAt;
      const priorEpoch = baseline.members?.[name]?.startedAt;
      const priorSince = baseline.damage?.[name]?.since;
      const incompatibleEpoch = !newerCounter && (typeof priorEpoch === "number" && priorEpoch > 0 && epoch !== priorEpoch
        || typeof priorSince === "number" && priorSince > 0 && operationsTimestamp(entry?.since) !== priorSince);
      damageCounters.forEach((key) => {
        const current = entry?.[key], before = baseline.damage?.[name]?.[key];
        adjusted[key] = typeof current === "number" && Number.isFinite(current) && current >= 0
          ? newerCounter ? current : !incompatibleEpoch && typeof before === "number" && Number.isFinite(before) && before >= 0
            ? delta(current, before) : null : null;
      });
      return [name, adjusted];
    }));
    return {
      ...metrics,
      startedAt: resetAt,
      updatedAt: Math.max(operationsTimestamp(metrics.updatedAt) || 0, resetAt),
      lootGold: delta(metrics.lootGold, baseline.gold),
      xpGained: delta(metrics.xpGained, baseline.xp),
      kills: memberCounters ? memberCounters.kills : delta(metrics.kills, baseline.kills),
      mobKills,
      itemCounts,
      damage,
      resetCoverage: memberCounters?.coverage || null,
      history,
    };
  }

  function operationsGraphData(snapshots) {
    const sourceMetrics = operationsGraphPrimary(snapshots);
    if (!sourceMetrics) return null;
    const reset = operationsSessionMetricsReset(operationsHistorySample(snapshots));
    const metrics = reset ? operationsGraphMetricsAfterReset(sourceMetrics, reset) : sourceMetrics;
    const history = metrics.history || {};
    const historyTimes = [
      ...(Array.isArray(history.gold) ? history.gold : []),
      ...(Array.isArray(history.xp) ? history.xp : []),
    ].map((point) => operationsTimestamp(Array.isArray(point) ? point[0] : point?.time ?? point?.at ?? point?.timestamp)).filter(Number.isFinite);
    const updatedAt = operationsTimestamp(metrics.updatedAt) || 0;
    const latestUpdate = Math.max(updatedAt, ...historyTimes, 0);
    const clock = latestUpdate && Date.now() - latestUpdate > 90000 ? latestUpdate : Date.now();
    const firstHistory = historyTimes.length ? Math.min(...historyTimes) : clock;
    const startedAt = Number(metrics.startedAt) || firstHistory;
    const elapsedMs = Math.max(1000, clock - startedAt);
    const roleMap = Object.fromEntries(snapshots.map((snapshot) => [snapshot.name, String(snapshot.role || "").toLowerCase()]));
    const allDamageRows = Object.entries(metrics.damage || {}).map(([name, entry]) => {
      const since = operationsTimestamp(entry?.since) || startedAt;
      const elapsed = Math.max(1000, clock - since);
      const counters = [entry?.damage, entry?.damageReturn, entry?.reflect]
        .filter(value => typeof value === "number" && Number.isFinite(value) && value >= 0);
      const damage = typeof entry?.damage === "number" && Number.isFinite(entry.damage) && entry.damage >= 0
        ? counters.reduce((sum, value) => sum + value, 0) : null;
      const directDps = typeof entry?.dps === "number" && Number.isFinite(entry.dps) && entry.dps >= 0 ? entry.dps : null;
      const value = directDps !== null ? directDps : damage !== null ? damage * 1000 / elapsed : null;
      const total = damage !== null ? damage : directDps !== null ? directDps * elapsed / 1000 : null;
      return { name, value, total, color: ({ warrior: "#C69B6D", priest: "#FFFFFF", ranger: "#AAD372", mage: "#3FC7EB", rogue: "#FFF468" })[roleMap[name]] || "#E53935" };
    });
    const damageRows = allDamageRows.filter((row) => row.value > 0).sort((left, right) => right.value - left.value);
    const elapsedDays = Math.max(elapsedMs / 86400000, 1 / 24);
    const kills = Object.entries(metrics.mobKills || {}).map(([name, value]) => ({ name, value: (Number(value) || 0) / elapsedDays, count: Number(value) || 0, color: "#9D4EDD" })).filter((row) => row.value > 0).sort((left, right) => right.value - left.value);
    const items = Object.entries(metrics.itemCounts || {}).map(([name, value]) => ({ name, value: (Number(value) || 0) / elapsedDays, count: Number(value) || 0, color: "#00E5FF" })).filter((row) => row.value > 0).sort((left, right) => right.value - left.value);
    const recordedKills = Number(metrics.kills) || 0;
    const mobKillTotal = kills.reduce((sum, row) => sum + row.count, 0);
    const totalKills = metrics.resetCoverage && metrics.kills === null && !kills.length ? null : recordedKills > 0 ? recordedKills : mobKillTotal;
    const totalItems = metrics.resetCoverage?.itemsUnavailable ? null : items.reduce((sum, row) => sum + row.count, 0);
    const totalDps = allDamageRows.some(row => row.value !== null) ? allDamageRows.reduce((sum, row) => sum + (row.value ?? 0), 0) : null;
    const totalDamage = allDamageRows.some(row => row.total !== null) ? allDamageRows.reduce((sum, row) => sum + (row.total ?? 0), 0) : null;
    const goldWindow = reset
      ? operationsGraphResetCounterWindow(sourceMetrics, reset, clock, "gold")
      : operationsGraphGoldWindow(sourceMetrics, clock);
    const xpWindow = reset
      ? operationsGraphResetCounterWindow(sourceMetrics, reset, clock, "xp")
      : operationsGraphCounterWindow(sourceMetrics, clock, "xp");
    return {
      gold: goldWindow ? operationsGraphHistory({ history: { gold: goldWindow.history } }, "gold", 3600, clock, goldWindow.startedAt, goldWindow.total) : [],
      goldElapsedMs: goldWindow ? Math.max(1000, clock - goldWindow.startedAt) : null,
      xp: xpWindow ? operationsGraphHistory({ history: { xp: xpWindow.history } }, "xp", 1, clock, xpWindow.startedAt, xpWindow.total) : [],
      xpElapsedMs: xpWindow ? Math.max(1000, clock - xpWindow.startedAt) : null,
      damage: damageRows,
      damageTotals: damageRows.map((row) => ({ name: row.name, value: row.total, color: row.color })),
      kills,
      items,
      roleMap,
      elapsedMs,
      totalGold: goldWindow?.total ?? null,
      totalXp: xpWindow?.total ?? null,
      totalKills,
      totalItems,
      totalDps,
      totalDamage,
      resetCoverage: metrics.resetCoverage || null,
    };
  }

  const operationsGraphColors = {
    gold: { primary: "#FFD700", axis: "rgba(255, 215, 0, .18)" },
    xp: { primary: "#87CEEB", axis: "rgba(135, 206, 235, .18)" },
    dps: { primary: "#FF6B6B", axis: "rgba(255, 107, 107, .18)" },
    kills: { primary: "#9D4EDD", axis: "rgba(157, 78, 221, .18)" },
    items: { primary: "#00E5FF", axis: "rgba(0, 229, 255, .18)" },
    damage: { primary: "#FF9500", axis: "rgba(255, 149, 0, .18)" },
  };
  const operationsGraphScrollOffsets = new Map();
  let operationsGoldHistoryRange = "all";
  let operationsGoldHistoryBalance = "bankGold";
  const operationsDpsComponents = new Set(["total"]);

  function operationsGoldBalanceHistory(snapshots, since = operationsHistoryRangeStart(operationsGoldHistoryRange), balanceField = operationsGoldHistoryBalance) {
    const points = new Map();
    [...operationsGoldHistory, ...operationsStats].forEach((sample) => {
      const time = operationsTimestamp(sample.at);
      const value = operationsFiniteNumber(sample[balanceField]);
      if (Number.isFinite(time) && time >= since && value !== null) points.set(time, { time, value });
    });
    const balance = operationsAccountGold(snapshots);
    if (balance.bankGold !== null && balance.total !== null) {
      const time = Math.floor(Date.now() / 60000) * 60000;
      points.set(time, { time, value: balanceField === "bankGold" ? balance.bankGold : balance.total });
    }
    return Array.from(points.values()).sort((a, b) => a.time - b.time);
  }

  function operationsDpsRows(snapshots, fallback) {
    if (operationsDpsComponents.size === 1 && operationsDpsComponents.has("total")) return fallback || [];
    const source = operationsGraphPrimary(snapshots);
    if (!source) return [];
    const componentDamage = { ...(source.damage || {}) };
    snapshots.forEach(snapshot => {
      const raw = operationsStoredFirst(operationsStorageSnapshot?.entries || {}, [`${snapshot.name}.Trio.metricsData`, `${snapshot.name}.Trio.metricsState`]);
      const entry = raw?.damage?.[snapshot.name];
      if (entry && typeof entry === "object") componentDamage[snapshot.name] = { ...entry, since: entry.since || raw.startedAt };
    });
    const reset = operationsSessionMetricsReset(operationsHistorySample(snapshots));
    const componentSource = { ...source, damage: componentDamage };
    const metrics = reset ? operationsGraphMetricsAfterReset(componentSource, reset) : componentSource;
    return Object.entries(metrics.damage || {}).map(([name, entry]) => {
      const seconds = Math.max(1, (Date.now() - (operationsTimestamp(entry.since) || metrics.startedAt || Date.now())) / 1000);
      const counters = Array.from(operationsDpsComponents).flatMap(key => key === "total"
        ? [entry.damage, entry.damageReturn, entry.reflect] : [entry[key]])
        .filter(value => typeof value === "number" && Number.isFinite(value) && value >= 0);
      if (!counters.length) return null;
      const total = counters.reduce((sum, value) => sum + value, 0);
      return { name, value: total / seconds, color: (fallback || []).find(row => row.name === name)?.color || "#3ba7cd" };
    }).filter(Boolean).sort((a, b) => b.value - a.value);
  }

  function operationsDpsSelection(snapshots, graphData) {
    const rows = operationsDpsRows(snapshots, graphData?.damage);
    const defaultTotal = operationsDpsComponents.size === 1 && operationsDpsComponents.has("total");
    const totalDps = defaultTotal
      ? typeof graphData?.totalDps === "number" && Number.isFinite(graphData.totalDps) && graphData.totalDps >= 0 ? graphData.totalDps : null
      : rows.length ? rows.reduce((sum, row) => sum + row.value, 0) : null;
    return { rows: rows.filter(row => row.value > 0), totalDps };
  }

  function operationsResetCoverageText(graphData) {
    return graphData?.resetCoverage?.partial === true
      ? "Partial reset coverage: restarted or missing member counters leave gaps in this interval."
      : "";
  }

  function operationsGraphNiceMax(raw) {
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    const steps = [1, 2, 2.5, 5, 10];
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    for (const step of steps) {
      const candidate = Math.ceil(raw / (magnitude * step)) * magnitude * step;
      if (candidate >= raw) return candidate;
    }
    return Math.ceil(raw / magnitude) * magnitude;
  }

  function operationsBindGraphScroll(canvas) {
    if (canvas.dataset.graphScrollBound === "true") return;
    canvas.dataset.graphScrollBound = "true";
    canvas.addEventListener("pointerdown", (event) => {
      const config = canvas._caracalGraphScroll;
      if (!config || config.total <= config.visibleCount) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = config.width / Math.max(1, rect.width);
      const scaleY = config.height / Math.max(1, rect.height);
      const x = (event.clientX - rect.left) * scaleX;
      const y = (event.clientY - rect.top) * scaleY;
      if (x < config.trackX || x > config.trackX + config.trackWidth || y < config.trackY || y > config.trackY + config.scrollBarHeight) return;
      const nextOffset = Math.round((x - config.trackX) * config.total / Math.max(1, config.trackWidth) - config.visibleCount / 2);
      operationsGraphScrollOffsets.set(config.key, Math.max(0, Math.min(config.maxOffset, nextOffset)));
      canvas._caracalGraphDrag = { startX: x, startOffset: operationsGraphScrollOffsets.get(config.key) };
      canvas.setPointerCapture?.(event.pointerId);
      config.redraw();
    });
    canvas.addEventListener("pointermove", (event) => {
      const config = canvas._caracalGraphScroll;
      const drag = canvas._caracalGraphDrag;
      if (!config || !drag) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = config.width / Math.max(1, rect.width);
      const x = (event.clientX - rect.left) * scaleX;
      const nextOffset = drag.startOffset + Math.round((x - drag.startX) * config.total / Math.max(1, config.trackWidth));
      operationsGraphScrollOffsets.set(config.key, Math.max(0, Math.min(config.maxOffset, nextOffset)));
      config.redraw();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((eventName) => {
      canvas.addEventListener(eventName, () => { canvas._caracalGraphDrag = null; });
    });
  }

  function operationsChartCanvas(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.floor(rect.width || 600));
    const height = Math.max(180, Math.floor(rect.height || 360));
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    const context = canvas.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    operationsBindGraphScroll(canvas);
    return { canvas, context, width, height };
  }

  function operationsChartEmpty(target, message) {
    if (!target) return;
    target.canvas._caracalGraphScroll = null;
    target.canvas._caracalGraphDrag = null;
    target.context.fillStyle = "#7f929d";
    target.context.font = "18px system-ui, sans-serif";
    target.context.textAlign = "center";
    target.context.fillText(message, target.width / 2, target.height / 2);
  }

  function operationsChartFormat(value) {
    if (value === null || value === undefined || typeof value === "boolean"
        || typeof value === "string" && !value.trim()) return "—";
    const number = Number(value);
    if (!Number.isFinite(number)) return "—";
    const absolute = Math.abs(number);
    if (absolute >= 1e9) return `${(number / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
    if (absolute >= 1e6) return `${(number / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (absolute >= 1e3) return `${(number / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
    return Math.round(number).toLocaleString();
  }

  function operationsChartLabel(value) {
    const text = String(value || "");
    return text.length > 13 ? `${text.slice(0, 12)}…` : text;
  }

  function operationsDrawLineChart(canvasId, series, color, emptyText, axisColor) {
    const target = operationsChartCanvas(canvasId);
    if (!target || !Array.isArray(series) || series.length < 2) return operationsChartEmpty(target, emptyText || "Collecting data…");
    const { context: ctx, width, height } = target;
    const rawMax = Math.max(1, ...series.map((point) => Number(point.value) || 0));
    const max = operationsGraphNiceMax(rawMax * 1.1);
    ctx.font = "12px system-ui, sans-serif";
    const left = Math.max(58, ctx.measureText(operationsChartFormat(max)).width + 18);
    const right = 18, top = 22, bottom = 42;
    const graphWidth = width - left - right, graphHeight = height - top - bottom;
    ctx.strokeStyle = axisColor || "rgba(143, 168, 180, .18)";
    ctx.fillStyle = color;
    ctx.textAlign = "right";
    for (let index = 0; index <= 5; index += 1) {
      const value = max * index / 5;
      const y = top + graphHeight - graphHeight * index / 5;
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke();
      ctx.fillText(operationsChartFormat(value), left - 8, y + 4);
    }
    ctx.strokeStyle = axisColor || "rgba(143, 168, 180, .18)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(left, top + graphHeight); ctx.lineTo(width - right, top + graphHeight); ctx.stroke();
    const timeStart = Number(series[0].time);
    const timeSpan = Math.max(1, Number(series[series.length - 1].time) - timeStart);
    const xAt = (index) => left + graphWidth * (Number(series[index].time) - timeStart) / timeSpan;
    target.canvas._lineHover = { series, left, graphWidth, width, timeStart, timeSpan };
    if (!target.canvas._lineHoverBound) {
      target.canvas._lineHoverBound = true;
      target.canvas.addEventListener("mousemove", event => {
        const data = target.canvas._lineHover;
        const rect = target.canvas.getBoundingClientRect();
        const x = (event.clientX - rect.left) * data.width / Math.max(1, rect.width);
        const time = data.timeStart + Math.max(0, Math.min(1, (x - data.left) / data.graphWidth)) * data.timeSpan;
        const closest = data.series.reduce((best, point) => Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best);
        target.canvas.title = `${new Date(closest.time).toLocaleString()}: ${Number(closest.value).toLocaleString()}`;
      });
    }
    const yAt = (value) => top + graphHeight - graphHeight * Math.max(0, Number(value) || 0) / max;
    const gradient = ctx.createLinearGradient(0, top, 0, top + graphHeight);
    gradient.addColorStop(0, `${color}55`); gradient.addColorStop(1, `${color}0D`);
    ctx.fillStyle = gradient; ctx.beginPath(); ctx.moveTo(left, top + graphHeight);
    series.forEach((point, index) => ctx.lineTo(xAt(index), yAt(point.value)));
    ctx.lineTo(left + graphWidth, top + graphHeight); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    series.forEach((point, index) => index ? ctx.lineTo(xAt(index), yAt(point.value)) : ctx.moveTo(xAt(index), yAt(point.value)));
    ctx.stroke();
    ctx.fillStyle = color;
    series.forEach((point, index) => {
      ctx.beginPath(); ctx.arc(xAt(index), yAt(point.value), 3, 0, Math.PI * 2); ctx.fill();
    });
    const last = series[series.length - 1];
    const firstTime = Number(series[0].time) || 0;
    const lastTime = Number(last.time) || firstTime;
    const lastMinutes = Math.max(0, Math.round((lastTime - firstTime) / 60000));
    ctx.fillStyle = "#e8f1f5"; ctx.textAlign = "right"; ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText(operationsChartFormat(last.value), width - right, top + 11);
    ctx.fillStyle = "#8fa8b4"; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "left";
    const dateLabel = time => lastMinutes >= 1440 ? new Date(time).toLocaleDateString() : new Date(time).toLocaleTimeString();
    ctx.fillText(dateLabel(series[0].time), left, height - 23);
    ctx.textAlign = "right"; ctx.fillText(dateLabel(last.time), width - right, height - 23);
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.font = "12px system-ui, sans-serif";
    ctx.fillText(lastMinutes >= 1440 ? `${Math.round(lastMinutes / 1440)} days` : `Last ${lastMinutes} min${lastMinutes === 1 ? "" : "s"}`, width / 2, height - 8);
  }

  function operationsDrawBarChart(canvasId, rows, emptyText, axisColor) {
    const target = operationsChartCanvas(canvasId);
    if (!target || !Array.isArray(rows) || !rows.length) return operationsChartEmpty(target, emptyText || "No data available");
    const { canvas, context: ctx, width, height } = target;
    const left = 58, right = 18, top = 22, bottom = 82, scrollBarHeight = 12;
    const graphWidth = width - left - right, graphHeight = height - top - bottom;
    const groupWidth = 80;
    const visibleCount = Math.max(1, Math.floor(graphWidth / groupWidth));
    const maxOffset = Math.max(0, rows.length - visibleCount);
    const offset = Math.max(0, Math.min(maxOffset, operationsGraphScrollOffsets.get(canvasId) || 0));
    operationsGraphScrollOffsets.set(canvasId, offset);
    const visible = rows.slice(offset, offset + visibleCount);
    const rawMax = Math.max(1, ...visible.map((row) => Number(row.value) || 0));
    const max = operationsGraphNiceMax(rawMax * 1.1);
    const centerOffset = visible.length < visibleCount ? (graphWidth - visible.length * groupWidth) / 2 : 0;
    ctx.font = "12px system-ui, sans-serif"; ctx.strokeStyle = axisColor || "rgba(143, 168, 180, .18)"; ctx.fillStyle = axisColor || "#8fa8b4"; ctx.textAlign = "right";
    for (let index = 0; index <= 5; index += 1) {
      const value = max * index / 5; const y = top + graphHeight - graphHeight * index / 5;
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke(); ctx.fillText(operationsChartFormat(value), left - 6, y + 3);
    }
    ctx.strokeStyle = axisColor || "rgba(143, 168, 180, .18)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(left, top); ctx.lineTo(left, top + graphHeight); ctx.lineTo(width - right, top + graphHeight); ctx.stroke();
    const barWidth = Math.min(50, groupWidth * .62);
    visible.forEach((row, index) => {
      const value = Number(row.value) || 0;
      const barHeight = graphHeight * value / max;
      const groupX = left + centerOffset + groupWidth * index;
      const x = groupX + (groupWidth - barWidth) / 2;
      const y = top + graphHeight - barHeight;
      ctx.fillStyle = row.color || "#3ba7cd"; ctx.fillRect(x, y, barWidth, barHeight);
      ctx.strokeStyle = "rgba(255,255,255,.28)"; ctx.strokeRect(x, y, barWidth, barHeight);
      ctx.fillStyle = "#e8f1f5"; ctx.textAlign = "center"; ctx.font = "700 12px system-ui, sans-serif"; ctx.fillText(operationsChartFormat(value), x + barWidth / 2, Math.max(16, y - 7));
      ctx.fillStyle = row.color || "#8fa8b4"; ctx.font = "12px system-ui, sans-serif"; ctx.fillText(operationsChartLabel(row.name), x + barWidth / 2, height - 45);
    });
    if (rows.length > visibleCount) {
      const trackX = left;
      const trackY = top + graphHeight + 12;
      const thumbWidth = Math.max(30, visibleCount / rows.length * graphWidth);
      const thumbX = trackX + offset / rows.length * graphWidth;
      ctx.fillStyle = "rgba(255,255,255,.1)";
      ctx.beginPath(); ctx.roundRect(trackX, trackY, graphWidth, scrollBarHeight, 6); ctx.fill();
      ctx.fillStyle = axisColor || "rgba(143, 168, 180, .65)";
      ctx.beginPath(); ctx.roundRect(thumbX, trackY, thumbWidth, scrollBarHeight, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "right";
      ctx.fillText(`${offset + 1}–${offset + visible.length} of ${rows.length}`, width - right, top - 6);
    }
    canvas._caracalGraphScroll = {
      key: canvasId,
      total: rows.length,
      visibleCount,
      maxOffset,
      width,
      height,
      trackX: left,
      trackY: top + graphHeight + 12,
      trackWidth: graphWidth,
      scrollBarHeight,
      redraw: () => operationsDrawBarChart(canvasId, rows, emptyText, axisColor),
    };
  }

  function operationsChartCard(section, title, subtitle, canvasId, metrics) {
    const card = operationsMake("article", "caracal-ops-chart");
    card.dataset.section = section;
    card.append(operationsMake("div", "caracal-ops-chart-title", title), operationsMake("div", "caracal-ops-chart-subtitle", subtitle));
    const metricGrid = operationsMake("div", "caracal-ops-chart-metric-grid");
    metrics.forEach(([key, label]) => {
      const metric = operationsMake("div", "caracal-ops-chart-metric");
      metric.dataset.metric = key;
      metric.append(
        operationsMake("div", "caracal-ops-chart-metric-label", label),
        operationsMake("div", "caracal-ops-chart-metric-value", "—"),
      );
      metricGrid.appendChild(metric);
    });
    card.appendChild(metricGrid);
    card.appendChild(operationsMake("canvas"));
    card.lastElementChild.id = canvasId;
    return card;
  }

  function operationsGraphsPanel(snapshots) {
    const panel = operationsMake("div", "caracal-ops-panel caracal-ops-graphs-panel");
    const heading = operationsMake("div", "caracal-ops-graphs-heading");
    const resetButton = operationsMake("button", "caracal-ops-reset-button", "Reset session metrics");
    resetButton.type = "button";
    resetButton.disabled = operationsViewOnly;
    resetButton.title = operationsViewOnly
      ? "Sign in to reset the current Trio Metrics session"
      : "Start a new metrics baseline for this Trio session; historical sessions stay unchanged";
    resetButton.addEventListener("click", () => { void operationsResetSessionMetrics(panel, resetButton); });
    heading.append(operationsMake("div", "caracal-ops-section-title", "Trio metrics"), resetButton);
    panel.append(
      heading,
      operationsMake("div", "caracal-ops-muted", "The same shared metrics records used by MerchantTrioGraphs.30.js."),
    );
    const coverage = operationsMake("div", "caracal-ops-muted caracal-ops-reset-coverage", "");
    coverage.hidden = true;
    panel.appendChild(coverage);
    const grid = operationsMake("div", "caracal-ops-chart-grid");
    grid.append(
      operationsChartCard("balance", "Gold History", "Saved bank balance over time; deposits move gold, spending lowers the balance", "caracal-ops-chart-balance", [["current", "Current"], ["min", "Minimum"], ["max", "Maximum"]]),
      operationsChartCard("gold", "Gold Tracking", "Loot gained since the first shared saved sample or manual reset; bank transfers are excluded", "caracal-ops-chart-gold", [["rate", "Gold / Hour"], ["total", "Gold Earned"], ["session", "Tracked Time"]]),
      operationsChartCard("xp", "XP Tracking", "Experience gained since the first shared saved sample or manual reset", "caracal-ops-chart-xp", [["rate", "XP / Second"], ["total", "XP Gained"], ["session", "Tracked Time"]]),
      operationsChartCard("dps", "DPS Tracking", "Recorded average damage per second by character", "caracal-ops-chart-dps", [["party", "Party Total"], ["top", "Top Member"], ["session", "Session Time"]]),
      operationsChartCard("kills", "Kill Credits", "Character kill credits by monster type; one party kill can credit several members", "caracal-ops-chart-kills", [["rate", "Credits / Day"], ["total", "Total Credits"], ["unique", "Monster Types"]]),
      operationsChartCard("items", "Item Tracking", "Loot rate by item", "caracal-ops-chart-items", [["total", "Total Looted"], ["unique", "Unique Items"], ["top", "Top Item"]]),
      operationsChartCard("damage", "Damage Totals", "Total damage recorded by character", "caracal-ops-chart-damage", [["total", "Party Total"], ["top", "Top Member"], ["session", "Session Time"]]),
    );
    const refreshCharts = () => { operationsLastGraphDrawAt = 0; operationsDrawGraphs(panel._caracalSnapshots || snapshots); };
    const balanceCard = grid.querySelector('[data-section="balance"]');
    const rangeBar = operationsMake("div", "caracal-ops-history-range");
    const balanceSelect = operationsMake("select", "caracal-ops-history-range-button");
    balanceSelect.setAttribute("aria-label", "Gold history balance");
    [["bankGold", "Bank"], ["accountGold", "Bank + carried"]].forEach(([value, label]) => {
      const option = operationsMake("option", "", label); option.value = value;
      option.selected = value === operationsGoldHistoryBalance; balanceSelect.append(option);
    });
    balanceSelect.addEventListener("change", () => { operationsGoldHistoryBalance = balanceSelect.value; refreshCharts(); });
    rangeBar.append(balanceSelect);
    ["all", "year", "month", "week", "day"].forEach(range => {
      const button = operationsMake("button", "caracal-ops-history-range-button" + (range === operationsGoldHistoryRange ? " is-active" : ""), range[0].toUpperCase() + range.slice(1));
      button.type = "button"; button.setAttribute("aria-pressed", String(range === operationsGoldHistoryRange));
      button.addEventListener("click", () => {
        operationsGoldHistoryRange = range;
        rangeBar.querySelectorAll("button").forEach(item => { item.setAttribute("aria-pressed", String(item === button)); item.classList.toggle("is-active", item === button); });
        refreshCharts();
      }); rangeBar.append(button);
    });
    balanceCard.insertBefore(rangeBar, balanceCard.querySelector(".caracal-ops-chart-metric-grid"));
    const dpsCard = grid.querySelector('[data-section="dps"]');
    const dpsHeading = operationsMake("div");
    Object.assign(dpsHeading.style, { display: "flex", justifyContent: "space-between", alignItems: "start", gap: "8px" });
    dpsHeading.append(dpsCard.firstElementChild);
    const dropdown = operationsMake("details");
    dropdown.style.position = "relative";
    const toggle = operationsMake("summary", "caracal-ops-history-range-button", "Total ▾");
    toggle.style.listStyle = "none";
    dropdown.append(toggle);
    const componentMenu = operationsMake("div");
    Object.assign(componentMenu.style, { position: "absolute", right: "0", top: "100%", zIndex: "10", minWidth: "155px", padding: "10px", background: "#0d1925", border: "1px solid #456276", borderRadius: "8px", color: "#e8f1f5", boxShadow: "0 8px 20px #0008" });
    dropdown.append(componentMenu);
    [["total", "Total"], ["base", "Base"], ["cleave", "Cleave"], ["blast", "Blast"], ["burn", "Burn"], ["damageReturn", "Damage return"], ["reflect", "Reflect"], ["heal", "Healing"]].forEach(([key, label]) => {
      const row = operationsMake("label"); row.style.display = "block";
      const input = operationsMake("input"); input.type = "checkbox"; input.checked = operationsDpsComponents.has(key);
      input.addEventListener("change", () => {
        if (input.checked) {
          if (key === "total") operationsDpsComponents.clear();
          else operationsDpsComponents.delete("total");
          operationsDpsComponents.add(key);
        } else operationsDpsComponents.delete(key);
        dropdown.querySelectorAll("input").forEach(item => { item.checked = operationsDpsComponents.has(item.dataset.component); });
        toggle.textContent = operationsDpsComponents.has("total") ? "Total ▾" : `${operationsDpsComponents.size} selected ▾`;
        refreshCharts();
      }); input.dataset.component = key; row.append(input, document.createTextNode(" " + label)); componentMenu.append(row);
    });
    dpsHeading.append(dropdown); dpsCard.prepend(dpsHeading);
    panel.appendChild(grid);
    panel._caracalSnapshots = snapshots;
    return panel;
  }

  async function operationsResetSessionMetrics(panel, button) {
    if (operationsViewOnly) {
      showDashboardNotice("Sign in to reset Trio session metrics.", true);
      return;
    }
    const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    const snapshots = dashboard?._caracalSnapshots || panel._caracalSnapshots || [];
    const sample = operationsHistorySample(snapshots);
    const metrics = operationsGraphPrimary(snapshots);
    if (!sample || sample.sessionKey.endsWith("|unknown") || !metrics) {
      showDashboardNotice("Current Trio session metrics are not available to reset yet.", true);
      return;
    }
    if (!window.confirm("Reset the Trio Metrics tile to zero from now for this current session? Historical session records and character data will remain unchanged.")) return;
    const marker = {
      version: 3,
      sessionKey: sample.sessionKey,
      resetAt: Date.now(),
      baseline: operationsGraphResetBaseline(metrics),
    };
    button.disabled = true;
    button.textContent = "Saving reset…";
    try {
      const response = await fetch(OPERATIONS_STORAGE_SYNC_ENDPOINT, {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ set: { [OPERATIONS_SESSION_METRICS_RESET_KEY]: JSON.stringify(marker) } }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || "The session metrics reset could not be saved");
      operationsStorageSnapshot = payload;
      operationsDrawGraphs(snapshots);
      showDashboardNotice("Trio Metrics now starts from zero for this session. Historical sessions are unchanged.");
    } catch (error) {
      showDashboardNotice(error?.message || "The session metrics reset could not be saved.", true);
    } finally {
      button.textContent = "Reset session metrics";
      button.disabled = operationsViewOnly;
    }
  }

  function operationsHistoryRangeStart(range) {
    const now = Date.now();
    if (range === "day") return now - 86400000;
    if (range === "week") return now - 7 * 86400000;
    if (range === "year") return now - 365 * 86400000;
    if (range === "month") {
      const date = new Date();
      return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
    }
    return 0;
  }

  function operationsHistoricalTotals(range) {
    const summary = operationsHistoryTotalsByRange?.[range];
    if (summary) return { ...summary, sessions: { size: summary.sessionCount } };
    const since = operationsHistoryRangeStart(range);
    const samples = operationsStats
      .filter((sample) => sample.version === 2 && Number.isFinite(Date.parse(sample.at)))
      .slice()
      .sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
    const previous = new Map();
    const totals = { gold: 0, banked: 0, kills: 0, drops: 0, damage: 0, dps: 0, dpsSamples: 0, sessions: new Set(), items: {}, months: {}, observedSince: null,
      legacyExcluded: operationsStats.some(sample => sample.version !== 2) };
    samples.forEach((sample) => {
      const inRange = Date.parse(sample.at) >= since;
      if (inRange) {
        totals.sessions.add(sample.sessionKey);
        if (!totals.observedSince) totals.observedSince = sample.at;
      }
      const month = String(sample.at).slice(0, 7);
      const monthItems = inRange ? totals.months[month] || (totals.months[month] = {}) : {};
      (sample.characters || []).forEach((character) => {
        const epoch = operationsTimestamp(character.startedAt);
        if (!Number.isFinite(epoch) || !epoch) return;
        const key = `${character.name}\u0000${epoch}`;
        const last = previous.get(key);
        const known = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
        /** The first observed counter is a baseline, never earned income. */
        const delta = (field) => {
          const current = character[field];
          const before = last?.[field];
          return inRange && known(current) && known(before) ? current >= before ? current - before : current : 0;
        };
        totals.gold += delta("goldEarned");
        totals.banked += delta("goldBanked");
        totals.kills += delta("kills");
        const itemCounts = character.itemCounts || {};
        Object.entries(itemCounts).forEach(([name, value]) => {
          const current = Math.max(0, Number(value) || 0);
          const prior = last?.itemCounts?.[name];
          const before = Math.max(0, Number(prior) || 0);
          const knownBaseline = last && (prior !== undefined || !last.itemsPartial);
          const amount = inRange && knownBaseline ? current >= before ? current - before : current : 0;
          totals.drops += amount;
          totals.items[name] = (totals.items[name] || 0) + amount;
          monthItems[name] = (monthItems[name] || 0) + amount;
        });
        Object.entries(character.damage || {}).forEach(([name, entry]) => {
          const dps = entry?.dps;
          if (inRange && typeof dps === "number" && Number.isFinite(dps) && dps >= 0) {
            totals.dps += dps;
            totals.dpsSamples += 1;
          }
          const current = entry?.damage;
          const before = last?.damage?.[name]?.damage;
          if (inRange && known(current) && known(before)) totals.damage += current >= before ? current - before : current;
        });
        const checkpoint = { ...last, ...character, itemsPartial: last?.itemsPartial || Object.keys(itemCounts).length >= 60,
          itemCounts: { ...(last?.itemCounts || {}), ...itemCounts }, damage: { ...(last?.damage || {}) } };
        ["goldEarned", "goldBanked", "xpGained", "kills"].forEach(field => { if (!known(character[field])) checkpoint[field] = last?.[field]; });
        Object.entries(character.damage || {}).forEach(([name, entry]) => {
          checkpoint.damage[name] = { ...last?.damage?.[name], ...entry };
          if (!known(entry?.damage)) checkpoint.damage[name].damage = last?.damage?.[name]?.damage;
        });
        previous.set(key, checkpoint);
      });
    });
    totals.avgDps = totals.dpsSamples ? totals.dps / totals.dpsSamples : null;
    return totals;
  }

  function operationsHistoryValue(value) {
    return operationsFormatCompact(Math.round(Number(value) || 0));
  }

  function operationsHistoricalPanel() {
    const panel = operationsMake("div", "caracal-ops-panel caracal-ops-history-panel");
    panel.append(
      operationsMake("div", "caracal-ops-section-title", "Historical sessions"),
      operationsMake("div", "caracal-ops-muted", "Durable CaracAL+ samples across bot restarts. Gold earned excludes merchant bank transfers."),
    );
    const controls = operationsMake("div", "caracal-ops-history-range");
    ["day", "week", "month", "year", "all"].forEach((range) => {
      const button = operationsMake("button", `caracal-ops-history-range-button${operationsHistoryRange === range ? " is-active" : ""}`, range[0].toUpperCase() + range.slice(1));
      button.type = "button";
      button.dataset.historyRange = range;
      button.setAttribute("aria-pressed", String(operationsHistoryRange === range));
      button.addEventListener("click", () => {
        operationsHistoryRange = range;
        controls.querySelectorAll(".caracal-ops-history-range-button").forEach((rangeButton) => {
          const isActive = rangeButton.dataset.historyRange === operationsHistoryRange;
          rangeButton.classList.toggle("is-active", isActive);
          rangeButton.setAttribute("aria-pressed", String(isActive));
        });
        const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
        if (dashboard) operationsUpdateHistoryPanel(dashboard, dashboard._caracalSnapshots || []);
      });
      controls.appendChild(button);
    });
    panel.appendChild(controls);
    panel.appendChild(operationsMake("div", "caracal-ops-history-content"));
    panel._caracalSnapshots = [];
    return panel;
  }

  function operationsUpdateHistoryPanel(dashboard, snapshots) {
    const panel = dashboard?.querySelector(".caracal-ops-history-panel");
    if (!panel) return;
    panel._caracalSnapshots = snapshots;
    panel.querySelectorAll(".caracal-ops-history-range-button").forEach((button) => {
      const isActive = button.dataset.historyRange === operationsHistoryRange;
      button.classList.toggle("is-active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });
    const content = panel.querySelector(".caracal-ops-history-content");
    if (!content) return;
    const latestSample = operationsStats.length ? operationsStats[operationsStats.length - 1] : null;
    const historyKey = `${operationsHistoryRange}|${operationsStatsRevision}|${operationsStats.length}|${latestSample?.sessionKey || ""}|${latestSample?.at || ""}`;
    if (panel.dataset.historyKey === historyKey) return;
    panel.dataset.historyKey = historyKey;
    const totals = operationsHistoricalTotals(operationsHistoryRange);
    const cards = [
      ["Gold earned", operationsHistoryValue(totals.gold)],
      ["Gold banked", operationsHistoryValue(totals.banked)],
      ["Kill credits", operationsHistoryValue(totals.kills)],
      ["Drops", operationsHistoryValue(totals.drops)],
      ["Average member DPS", totals.avgDps === null ? "—" : operationsHistoryValue(totals.avgDps)],
      ["Sessions", operationsHistoryValue(totals.sessions.size)],
    ];
    const grid = operationsMake("div", "caracal-ops-history-summary");
    cards.forEach(([label, value]) => {
      const card = operationsMake("div", "caracal-ops-history-card");
      card.append(operationsMake("div", "caracal-ops-label", label), operationsMake("strong", "caracal-ops-history-value", value));
      grid.appendChild(card);
    });
    const months = Object.entries(totals.months).sort((left, right) => right[0].localeCompare(left[0]));
    const loot = operationsMake("div", "caracal-ops-history-loot");
    loot.appendChild(operationsMake("div", "caracal-ops-history-subtitle", "Observed monthly loot"));
    loot.appendChild(operationsMake("div", "caracal-ops-muted", "Partial coverage: the server samples fresh character counters each minute. First observations establish baselines; older aggregate samples are excluded from earnings totals. Saved bank balance history remains available."));
    if (!months.length) loot.appendChild(operationsMake("div", "caracal-ops-muted", "No historical loot samples yet; the page will build this history while the monitor is running."));
    months.slice(0, 24).forEach(([month, items]) => {
      const row = operationsMake("div", "caracal-ops-history-month");
      row.appendChild(operationsMake("strong", "", month));
      const itemGrid = operationsMake("div", "caracal-ops-collection-grid caracal-ops-history-month-grid");
      Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 24).forEach(([name, count]) => {
        itemGrid.appendChild(operationsCollectionCard(name, operationsHistoryValue(count), "Observed total"));
      });
      if (!itemGrid.childElementCount) itemGrid.appendChild(operationsMake("div", "caracal-ops-muted", "No item drops recorded"));
      row.appendChild(itemGrid);
      loot.appendChild(row);
    });
    content.replaceChildren(grid, loot);
  }

  function operationsUpdateGraphMetricCards(graphData) {
    const lastValue = (series) => Array.isArray(series) && series.length ? Number(series[series.length - 1].value) || 0 : 0;
    const totalKillRate = graphData ? graphData.kills.reduce((sum, row) => sum + (Number(row.value) || 0), 0) : 0;
    const topDps = graphData?.damage?.[0];
    const topItem = graphData?.items?.slice().sort((left, right) => right.count - left.count)[0];
    const topDamage = graphData?.damageTotals?.slice().sort((left, right) => right.value - left.value)[0];
    const session = graphData ? formatResourceDuration(Math.floor(Math.max(0, graphData.elapsedMs) / 1000)) : "—";
    const values = graphData ? {
      gold: { rate: graphData.goldElapsedMs === null ? "—" : operationsChartFormat(lastValue(graphData.gold)), total: graphData.totalGold === null ? "—" : operationsChartFormat(graphData.totalGold), session: graphData.goldElapsedMs === null ? "—" : formatResourceDuration(Math.floor(graphData.goldElapsedMs / 1000)) },
      xp: { rate: graphData.xpElapsedMs === null ? "—" : operationsChartFormat(lastValue(graphData.xp)), total: graphData.totalXp === null ? "—" : operationsChartFormat(graphData.totalXp), session: graphData.xpElapsedMs === null ? "—" : formatResourceDuration(Math.floor(graphData.xpElapsedMs / 1000)) },
      dps: { party: operationsChartFormat(graphData.totalDps), top: topDps ? `${operationsChartLabel(topDps.name)} · ${operationsChartFormat(topDps.value)}` : "—", session },
      kills: { rate: operationsChartFormat(totalKillRate), total: operationsChartFormat(graphData.totalKills), unique: operationsChartFormat(graphData.kills.length) },
      items: { total: operationsChartFormat(graphData.totalItems), unique: operationsChartFormat(graphData.items.length), top: topItem ? `${operationsChartLabel(topItem.name)} · ${operationsChartFormat(topItem.count)}` : "—" },
      damage: { total: operationsChartFormat(graphData.totalDamage), top: topDamage ? `${operationsChartLabel(topDamage.name)} · ${operationsChartFormat(topDamage.value)}` : "—", session },
    } : null;
    document.querySelectorAll(".caracal-ops-chart[data-section]").forEach((card) => {
      if (card.dataset.section === "balance") return;
      const sectionValues = values?.[card.dataset.section] || {};
      card.querySelectorAll(".caracal-ops-chart-metric").forEach((metric) => {
        const value = metric.querySelector(".caracal-ops-chart-metric-value");
        if (value) value.textContent = sectionValues[metric.dataset.metric] ?? "—";
      });
    });
  }

  function operationsDrawGraphs(snapshots) {
    const graphData = operationsGraphData(snapshots);
    const rawDisplayData = graphData || operationsLastGraphData;
    const selectedDps = operationsDpsSelection(snapshots, rawDisplayData);
    const displayData = rawDisplayData ? { ...rawDisplayData, damage: selectedDps.rows,
      totalDps: selectedDps.totalDps } : null;
    operationsUpdateGraphMetricCards(displayData);
    document.querySelectorAll(".caracal-ops-reset-coverage").forEach(note => {
      note.textContent = operationsResetCoverageText(rawDisplayData);
      note.hidden = !note.textContent;
    });
    if (Date.now() - operationsLastGraphDrawAt < 5000) return;
    const balances = operationsGoldBalanceHistory(snapshots);
    const stride = Math.max(1, Math.ceil(balances.length / 1000));
    const plottedBalances = balances.filter((point, index) => index % stride === 0 || index === balances.length - 1);
    operationsDrawLineChart("caracal-ops-chart-balance", plottedBalances, operationsGraphColors.gold.primary, "Collecting balance history; historical balances cannot be reconstructed from loot totals.", operationsGraphColors.gold.axis);
    const balanceValues = balances.length ? { current: balances[balances.length - 1].value, min: Math.min(...balances.map(point => point.value)), max: Math.max(...balances.map(point => point.value)) } : {};
    document.querySelectorAll('[data-section="balance"] .caracal-ops-chart-metric').forEach(metric => {
      metric.querySelector(".caracal-ops-chart-metric-value").textContent = operationsFormatCompact(balanceValues[metric.dataset.metric]);
    });
    if (!graphData) {
      if (!operationsGraphMissingSince) operationsGraphMissingSince = Date.now();
      if (!operationsLastGraphData || Date.now() - operationsGraphMissingSince >= 15000) {
        ["gold", "xp", "dps", "kills", "items", "damage"].forEach((name) => operationsChartEmpty(operationsChartCanvas(`caracal-ops-chart-${name}`), "Waiting for shared metrics…"));
      }
      return;
    }
    operationsLastGraphData = graphData;
    operationsGraphMissingSince = 0;
    operationsLastGraphDrawAt = Date.now();
    operationsDrawLineChart("caracal-ops-chart-gold", graphData.gold, operationsGraphColors.gold.primary, "Collecting gold history…", operationsGraphColors.gold.axis);
    operationsDrawLineChart("caracal-ops-chart-xp", graphData.xp, operationsGraphColors.xp.primary, "Collecting XP history…", operationsGraphColors.xp.axis);
    const dpsSelection = operationsDpsSelection(snapshots, graphData);
    const dpsRows = dpsSelection.rows;
    const dpsValues = { party: operationsChartFormat(dpsSelection.totalDps), top: dpsRows[0] ? operationsChartLabel(dpsRows[0].name) : "—" };
    document.querySelectorAll('[data-section="dps"] .caracal-ops-chart-metric').forEach(metric => {
      if (metric.dataset.metric in dpsValues) metric.querySelector(".caracal-ops-chart-metric-value").textContent = dpsValues[metric.dataset.metric];
    });
    operationsDrawBarChart("caracal-ops-chart-dps", dpsRows, "No recorded data for the selected components", operationsGraphColors.dps.axis);
    operationsDrawBarChart("caracal-ops-chart-kills", graphData.kills, "No kills recorded", operationsGraphColors.kills.axis);
    operationsDrawBarChart("caracal-ops-chart-items", graphData.items, "No item history available", operationsGraphColors.items.axis);
    operationsDrawBarChart("caracal-ops-chart-damage", graphData.damageTotals, "No damage data available", operationsGraphColors.damage.axis);
  }

  function operationsDashboardLayoutKey(snapshots) {
    return JSON.stringify({
      characters: snapshots.map((snapshot) => ({
        name: snapshot.name,
        paused: snapshot.paused === true,
        stopped: snapshot.stopped === true,
        role: snapshot.role,
        server: snapshot.server,
        skin: snapshot.spriteState?.skin || "",
        ctype: snapshot.spriteState?.ctype || "",
      })),
    });
  }

  function operationsTrackerScrollPosition(panel) {
    const grid = panel?.querySelector(".caracal-ops-tracker-grid");
    return grid ? { left: grid.scrollLeft || 0, top: grid.scrollTop || 0 } : null;
  }

  function operationsRestoreTrackerScroll(panel, position) {
    if (!panel || !position) return;
    const grid = panel.querySelector(".caracal-ops-tracker-grid");
    if (!grid) return;
    const restore = () => {
      grid.scrollLeft = Math.min(position.left, Math.max(0, grid.scrollWidth - grid.clientWidth));
      grid.scrollTop = Math.min(position.top, Math.max(0, grid.scrollHeight - grid.clientHeight));
    };
    restore();
    window.requestAnimationFrame(restore);
  }

  function operationsUpdateDashboard(dashboard, snapshots) {
    dashboard._caracalSnapshots = snapshots;
    operationsRefreshBankPanel(dashboard, snapshots);
    operationsPersistStats(snapshots);
    operationsUpdateHistoryPanel(dashboard, snapshots);
    const trio = operationsTrioRecord(snapshots);
    const session = operationsSessionSummary(snapshots);
    const online = snapshots.filter((snapshot) => snapshot.online).length;
    const active = snapshots.filter((snapshot) => snapshot.active).length;
    const totalXpRate = operationsTrioRate(trio, snapshots, "xp");
    const accountGold = operationsAccountGold(snapshots);
    const summaryValues = dashboard.querySelectorAll(".caracal-ops-summary-card .caracal-ops-summary-value");
    if (summaryValues[0]) summaryValues[0].textContent = `${online} / ${snapshots.length}`;
    if (summaryValues[1]) summaryValues[1].textContent = operationsFormatCompact(session.xpEarned);
    if (summaryValues[2]) summaryValues[2].textContent = operationsFormatCompact(session.goldEarned);
    if (summaryValues[3]) summaryValues[3].textContent = `${active} · ${operationsFormatCompact(totalXpRate)} XP/h`;
    const bankGoldText = accountGold.bankGold === null ? "—" : operationsFormatCompact(accountGold.bankGold);
    const totalGoldText = accountGold.total === null ? "—" : operationsFormatCompact(accountGold.total);
    const carriedGoldText = accountGold.carried === null ? "—" : operationsFormatCompact(accountGold.carried);
    const accountGoldNode = dashboard.querySelector(".caracal-ops-account-gold");
    if (accountGoldNode) {
      accountGoldNode.title = `Bank: ${bankGoldText}; carried: ${carriedGoldText}; combined: ${totalGoldText} gold.`;
      const main = accountGoldNode.querySelector(".caracal-ops-account-gold-main");
      const total = accountGoldNode.querySelector(".caracal-ops-account-gold-total");
      if (main) main.textContent = `◉ ${bankGoldText}`;
      if (total) total.textContent = `(${totalGoldText} total)`;
    }
    const uptime = dashboard.querySelector(".caracal-ops-uptime-value");
    if (uptime) uptime.textContent = session.longestUptimeText;
    operationsRefreshCharacterActivityTiles(dashboard.querySelector(".botUIContainer"), snapshots);
    const trackerPanel = dashboard.querySelector(".caracal-ops-tracker-panel");
    const trackerScroll = operationsTrackerScrollPosition(trackerPanel);
    const pageScroller = document.scrollingElement || document.documentElement;
    const pageScrollX = window.scrollX;
    const pageScrollY = pageScroller ? Math.max(pageScroller.scrollTop || 0, window.scrollY || 0) : (window.scrollY || 0);
    const wasAtPageBottom = pageScroller
      ? pageScroller.scrollHeight - pageScrollY - window.innerHeight <= 24
      : false;
    if (trackerPanel && trackerPanel.dataset.renderKey !== operationsTrackerRenderKey(snapshots)) {
      const nextPanel = operationsTrackerPanel(snapshots);
      trackerPanel.replaceWith(nextPanel);
      operationsRestoreTrackerScroll(nextPanel, trackerScroll);
    }
    const nextScroller = document.scrollingElement || document.documentElement;
    const maxPageScroll = nextScroller ? Math.max(0, nextScroller.scrollHeight - window.innerHeight) : 0;
    window.scrollTo(pageScrollX, wasAtPageBottom ? maxPageScroll : Math.min(pageScrollY, maxPageScroll));
    operationsDrawGraphs(snapshots);
  }

  function opsNearbyList(snap) {
    const raw = snap?.nearbyPlayers;
    if (Array.isArray(raw)) return raw.map((v) => String(v || "").trim()).filter(Boolean);
    if (typeof raw === "string") {
      const cleaned = raw.trim();
      if (!cleaned || /^(none|—|-)$/i.test(cleaned)) return [];
      return cleaned.split(/\s*[,·|]\s*/).map((v) => v.trim()).filter((v) => v && !/^none$/i.test(v));
    }
    return [];
  }

  function opsParseNum(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  let opsLiveTooltipEl = null;
  function opsLiveHideTooltip() {
    if (opsLiveTooltipEl) opsLiveTooltipEl.remove();
    opsLiveTooltipEl = null;
  }
  function liveItemSpecials(tip, def, props, owner, labels, percentages, setSection) {
    const game = window.G;
    const heading = text => tip.appendChild(operationsMake("div", "clive-item-heading", text));
    const note = text => tip.appendChild(operationsMake("div", "clive-item-note", text));
    const title = id => id.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    const id = def.ability;
    if (id) {
      const skill = game?.skills?.[id];
      const names = { secondchance:"Second Chance", sugarrush:"Sugar Rush", restore_mp:"Restore MP", frenzy:"Primal Frenzy" };
      const chance = +(Number(props.attr0 ?? def.attr0 ?? 0).toFixed(3)) + "%";
      const duration = props.attr1 ?? def.attr1;
      const effects = {
        bash: "Stun the target for " + duration + " seconds.",
        freeze: "Freeze the target.", poison: "Poison the target.",
        burn: "Burn the target for damage over time.",
        secondchance: "Avoid death.", sugarrush: "Gain 240 attack speed for 10 seconds on attack.",
        charm: "Charm an enemy. Activate from Skills.",
        restore_mp: "Skills restore twice their MP cost instead of spending it." +
          (duration ? " This item's contribution caps the combined chance at 20%." : ""),
        petrify: "Turn the target to stone.", hex: "Curse the target.",
        shatter: "Magical hits expose the target.", sunder: "Physical hits sunder the target.",
        frenzy: "Hits trigger Primal Frenzy.",
      };
      heading("Ability · " + (names[id] || skill?.name || title(id)));
      if (id === "weave") note("Each hit slows the target further.");
      else if (effects[id]) note(chance + " chance · " + effects[id]);
      else if (skill) note("Activate from Skills." + (skill.explanation ? " " + skill.explanation : ""));
      else if (def.explanation) note(def.explanation);
    }
    if (def.aura) {
      const aura = game?.conditions?.[def.aura];
      heading("Aura · " + (aura?.name || title(def.aura)));
      if (aura?.explanation) note(aura.explanation);
    }
    const setId = props.set || def.set;
    const set = game?.sets?.[setId];
    if (!set || setSection?.childElementCount) return;
    if (setSection) tip = setSection;
    const count = owner?.equipment ? Object.values(owner.equipment).filter(piece =>
      piece && game.items[piece.name]?.set === setId).length : null;
    heading(set.name + (count == null ? " · Set" : " · " + count + " equipped"));
    if (set.items?.length) {
      const worn = new Set(Object.values(owner?.equipment || {}).map(piece => piece?.name));
      const grid = operationsMake("div", "clive-set-icons");
      for (const name of set.items) {
        const piece = game.items[name];
        const equipped = worn.has(name);
        const icon = operationsMake("span", "clive-set-icon" + (equipped ? " is-equipped" : ""));
        const label = (piece?.name || name) + (equipped ? " (equipped)" : "");
        icon.setAttribute("aria-label", label);
        icon.title = label;
        if (!operationsRenderCatalogIcon(icon, piece?.skin || name)) icon.textContent = name.slice(0,2);
        grid.appendChild(icon);
      }
      tip.appendChild(grid);
    }
    for (const [tier, bonus] of Object.entries(set)) {
      if (!/^\d+$/.test(tier) || !bonus) continue;
      const values = [];
      for (const [key, value] of Object.entries(bonus)) {
        if (!Number.isFinite(value) || !value) continue;
        const label = labels.find(([stat]) => stat === key)?.[1] || title(key);
        values.push((value > 0 ? "+" : "") + value + (percentages.has(key) ? "%" : "") + " " + label);
      }
      if (!values.length) continue;
      const active = count === Number(tier);
      const row = operationsMake("div", "clive-tooltip-stat clive-set-tier" + (active ? " is-active" : ""));
      row.append(operationsMake("span", "", (active ? "✓ " : "") + tier + (tier === "1" ? " piece" : " pieces")),
        operationsMake("span", "", values.join(", ")));
      tip.appendChild(row);
    }
    if (set.explanation) note(set.explanation);
  }

  function opsLiveShowTooltip(item, evt, owner) {
    opsLiveHideTooltip();
    if (!item || !item.name) return;
    const tip = liveItemCard(item, owner);
    positionLiveItemTip(tip, evt);
  }

  function liveItemCard(item, owner, setSection) {
    const def = window.G?.items?.[item.name] || {};
    const lvl = opsParseNum(item.level ?? item.upgradeLevel, 0);
    const tip = operationsMake("div", "clive-tooltip");
    tip.appendChild(operationsMake("div", "clive-tooltip-title", (def.name || item.name) + (lvl > 0 ? ` +${lvl}` : "")));
    const statLabels = [
      ["attack", "Attack", "#f87171"], ["dex", "Dexterity", "#4ade80"],
      ["str", "Strength", "#fb923c"], ["int", "Intelligence", "#60a5fa"],
      ["vit", "Vitality", "#facc15"], ["armor", "Armor", "#cbd5e1"],
      ["resistance", "Resistance", "#c084fc"], ["speed", "Speed", "#34d399"],
      ["frequency", "A.Speed", "#4ade80"], ["range", "Range", "#38bdf8"],
      ["hp", "HP", "#ef4444"], ["mp", "MP", "#3b82f6"],
      ["crit", "Crit", "#fde047"], ["evasion", "Evasion", "#67e8f9"],
      ["lifesteal", "Lifesteal", "#f472b6"], ["luck", "Luck", "#a3e635"],
      ["gold", "Gold", "#facc15"], ["xp", "XP", "#a78bfa"],
      ["stat", "Unassigned stat"], ["for", "Fortitude"],
      ["apiercing", "Armor piercing", "#cbd5e1"], ["rpiercing", "Resistance piercing", "#c084fc"],
      ["pnresistance", "Poison resistance"], ["firesistance", "Fire resistance"],
      ["fzresistance", "Freeze resistance"], ["phresistance", "Impact resistance"],
      ["stresistance", "Status resistance"], ["manasteal", "Mana steal"],
      ["mp_cost", "MP cost"], ["mp_reduction", "MP reduction"],
      ["critdamage", "Crit damage"], ["dreturn", "Damage return"],
      ["reflection", "Reflection"], ["avoidance", "Avoidance"], ["miss", "Miss"],
      ["output", "Damage output"], ["incdmgamp", "Incoming damage"],
      ["stun", "Stun"], ["blast", "Blast"], ["explosion", "Explosion"], ["breaks", "Breaks"],
      ["courage", "Courage"], ["mcourage", "Magic courage"], ["pcourage", "Pure courage"],
      ["charisma", "Charisma"], ["awesomeness", "Awesomeness"], ["bling", "Bling"],
      ["cuteness", "Cuteness"], ["intensity", "Intensity"],
    ];
    const percentages = new Set(["gold","luck","xp","lifesteal","manasteal","evasion","avoidance","miss",
      "reflection","dreturn","crit","critdamage","mp_reduction","output","incdmgamp","stun","explosion","blast","breaks"]);
    const actual = { ...item, level: lvl, stat_type: item.stat_type ?? item.metadata?.stat_type,
      p: item.p ?? item.metadata?.p };
    const self = opsSpectatorFrames.get(owner?.name)?.self;
    let props;
    if (window.G?.items?.[item.name] && typeof window.calculate_item_properties === "function") {
      try {
        props = window.calculate_item_properties(actual, {
          def, class: self?.ctype || owner?.ctype, map: self?.map || owner?.map,
        });
      } catch (_) { }
    }
    const upg = def.upgrade || def.compound || {};
    statLabels.forEach(([key, label, color]) => {
      const total = props ? props[key] : opsParseNum(item[key] ?? def[key], 0) + opsParseNum(upg[key], 0) * lvl;
      if (!Number.isFinite(total) || total === 0) return;
      const row = operationsMake("div", "clive-tooltip-stat");
      const kEl = operationsMake("span", "", label);
      kEl.style.color = color || "#dbeafe";
      row.append(kEl, operationsMake("span", "", String(Math.round(total * 1000) / 1000) + (percentages.has(key) ? "%" : "")));
      tip.appendChild(row);
    });
    if (Array.isArray(def.grades)) {
      const gIdx = def.grades.findIndex((th) => lvl < th);
      const grade = window.calculate_item_grade?.(def, actual) ?? (gIdx < 0 ? def.grades.length : gIdx);
      const gName = ["Common", "High", "Rare", "Legendary", "Exalted"][grade] || "Common";
      const gRow = operationsMake("div", "clive-tooltip-stat");
      const gk = operationsMake("span", "", "Grade");
      gk.style.color = "#60a5fa";
      gRow.append(gk, operationsMake("span", "", gName));
      tip.appendChild(gRow);
    }
    const qty = opsParseNum(item.q ?? item.quantity, 0);
    if (qty > 1) {
      const qRow = operationsMake("div", "clive-tooltip-stat");
      qRow.append(operationsMake("span", "", "Qty"), operationsMake("span", "", operationsFormatInteger(qty)));
      tip.appendChild(qRow);
    }
    if (actual.p) {
      const pRow = operationsMake("div", "clive-tooltip-stat");
      pRow.append(operationsMake("span", "", "Title"), operationsMake("span", "", String(actual.p)));
      tip.appendChild(pRow);
    }
    liveItemSpecials(tip, def, props || def, owner, statLabels, percentages, setSection);
    return tip;
  }

  function positionLiveItemTip(tip, evt) {
    document.body.appendChild(tip);
    opsLiveTooltipEl = tip;
    const spot = liveTipSpot(evt.clientX, evt.clientY, tip.offsetWidth, tip.offsetHeight, window.innerWidth, window.innerHeight);
    tip.style.left = `${spot.left}px`;
    tip.style.top = `${spot.top}px`;
  }

  /** Where the pointer never covers the text: above it, below its tip when there is no room, else beside it. */
  function liveTipSpot(x, y, width, height, viewWidth, viewHeight) {
    const left = Math.max(8, Math.min(viewWidth - width - 12, x + 14));
    if (y - height - 14 >= 8) return { left, top: y - height - 14 };
    if (y + 36 + height <= viewHeight - 8) return { left, top: y + 36 };
    return { left: x - width - 18 >= 8 ? x - width - 18 : Math.min(viewWidth - width - 8, x + 30), top: Math.max(8, viewHeight - height - 8) };
  }

  function liveItemLevels(def, grade) {
    const levels = [0];
    if (def?.upgrade || def?.compound) {
      while (levels.length <= 15) {
        const level = levels.length - 1;
        if (grade ? grade(def, { level }) === 4 : level >= (def.grades?.[3] ?? 12)) break;
        levels.push(level + 1);
      }
    }
    return levels;
  }

  function liveBankGuide(item, owner, tabs) {
    opsLiveHideTooltip();
    const def = window.G?.items?.[item.name];
    const levels = liveItemLevels(def, window.calculate_item_grade);
    const stored = operationsBankItems(tabs).filter(copy => copy.name === item.name);
    const panel = operationsMake("dialog", "clive-item-guide");
    const header = operationsMake("div", "clive-guide-header");
    const name = def?.name || item.name;
    panel.setAttribute("aria-label", name + " versions");
    const close = operationsMake("button", "", "Close");
    close.type = "button";
    close.addEventListener("click", () => panel.close());
    header.append(operationsMake("strong", "", name), close);
    panel.append(header);
    const grid = operationsMake("div", "clive-guide-grid");
    const section = operationsMake("div", "clive-guide-set");
    const addCard = (actual, caption, selected) => {
      const card = liveItemCard(actual, owner, section);
      card.classList.add("clive-version");
      if (selected) card.classList.add("is-current");
      const icon = operationsMake("span", "clive-guide-icon");
      operationsRenderCatalogIcon(icon, def?.skin || item.name);
      card.prepend(icon);
      card.append(operationsMake("div", "clive-version-location" + (caption ? "" : " is-missing"), caption || "Not in bank"));
      grid.append(card);
    };
    const byLevel = new Map(levels.map(level => [level, []]));
    for (const copy of stored) {
      if (!byLevel.has(copy.level)) byLevel.set(copy.level, []);
      byLevel.get(copy.level).push(copy);
    }
    for (const [level, copies] of byLevel) {
      const variants = new Map();
      for (const copy of copies) {
        const key = JSON.stringify([copy.stat_type ?? copy.metadata?.stat_type, copy.p ?? copy.metadata?.p]);
        if (!variants.has(key)) variants.set(key, []);
        variants.get(key).push(copy);
      }
      if (!copies.length) addCard({ name:item.name, level }, null, false);
      for (const group of variants.values()) {
        const locations = new Map();
        for (const copy of group) locations.set(copy._bankTab, (locations.get(copy._bankTab) || 0) + (copy.q || 1));
        const caption = [...locations].map(([tab, qty]) => tab + " ×" + qty).join(" · ");
        const actual = { ...group[0], q:1, quantity:1 };
        addCard(actual, caption, level === item.level &&
          (actual.stat_type ?? actual.metadata?.stat_type) === (item.stat_type ?? item.metadata?.stat_type) &&
          (actual.p ?? actual.metadata?.p) === (item.p ?? item.metadata?.p));
      }
    }
    panel.append(grid);
    if (section.childElementCount) panel.append(section);
    panel.addEventListener("click", event => { if (event.target === panel) panel.close(); });
    panel.addEventListener("close", () => panel.remove(), { once:true });
    document.body.append(panel);
    panel.showModal();
  }

  function opsSlotNode(item, owner, cls = "clive-slot") {
    const cell = operationsMake("div", cls);
    cell._owner = owner;
    cell._item = item;
    if (!item || !item.name) return cell;
    const def = window.G?.items?.[item.name];
    const lvl = opsParseNum(item.level ?? item.upgradeLevel, 0);
    if (Array.isArray(def?.grades)) {
      const gIdx = def.grades.findIndex((th) => lvl < th);
      if (gIdx === -1 || gIdx >= 3) cell.classList.add("grade-mythic");
      else if (gIdx === 2) cell.classList.add("grade-rare");
      else if (gIdx === 1) cell.classList.add("grade-high");
    }
    const icon = operationsMake("span", "caracal-ops-bank-slot-icon");
    icon.setAttribute("aria-hidden", "true");
    const hasIcon = operationsRenderCatalogIcon(icon, item.skin || item.name, item);
    if (!hasIcon) icon.textContent = String(item.name).slice(0, 2).toUpperCase();
    cell.appendChild(icon);
    const qty = opsParseNum(item.q ?? item.quantity, 0);
    if (lvl > 0) cell.appendChild(operationsMake("span", "clive-slot-lvl", lvl === 5 ? "V" : lvl === 10 ? "X" : String(lvl)));
    if (qty > 1) cell.appendChild(operationsMake("span", "clive-slot-qty", qty >= 1000 ? `${(qty / 1000).toFixed(1)}k` : String(qty)));
    const parts = [item.name + (lvl > 0 ? ` +${lvl}` : "")];
    if (qty > 1) parts.push(`x${qty}`);
    if (item.p) parts.push(`[${item.p}]`);
    cell.setAttribute("aria-label", parts.join(" "));
    cell.addEventListener("mouseenter", (e) => opsLiveShowTooltip(item, e, cell._owner));
    cell.addEventListener("mousemove", (e) => {
      if (!opsLiveTooltipEl) return;
      const spot = liveTipSpot(e.clientX, e.clientY, opsLiveTooltipEl.offsetWidth, opsLiveTooltipEl.offsetHeight, window.innerWidth, window.innerHeight);
      opsLiveTooltipEl.style.left = `${spot.left}px`;
      opsLiveTooltipEl.style.top = `${spot.top}px`;
    });
    cell.addEventListener("mouseleave", opsLiveHideTooltip);
    return cell;
  }

  /** Changes only the slots that hold something else than before. */
  function liveSlotsPatch(grid, items, owner) {
    const ready = window.G?.items ? 1 : 0;
    items.forEach((item, index) => {
      const key = ready + JSON.stringify(item ?? null);
      const old = grid.children[index];
      if (old && old._slotKey === key) { old._owner = owner; return; }
      const cell = opsSlotNode(item, owner);
      cell._slotKey = key;
      if (old) old.replaceWith(cell); else grid.appendChild(cell);
    });
    while (grid.children.length > items.length) grid.lastElementChild.remove();
  }

  const LIVE_GEAR_SLOTS = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand", "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves", "elixir"];
  const LIVE_GEAR_TYPES = { ring: ["ring1", "ring2"], earring: ["earring1", "earring2"], weapon: ["mainhand", "offhand"],
    shield: ["offhand"], source: ["offhand"], quiver: ["offhand"], misc_offhand: ["offhand"], tome: ["offhand"], tool: ["mainhand"] };
  function liveGearSlotsFor(item) {
    const type = window.G?.items?.[item?.name]?.type;
    if (!type) return window.G?.items ? [] : LIVE_GEAR_SLOTS;
    return LIVE_GEAR_TYPES[type] || LIVE_GEAR_SLOTS.filter((slot) => slot === type);
  }
  async function liveGearSend(owner, change, cell) {
    const id = "gear:" + Date.now() + ":" + Math.floor(Math.random() * 1000000);
    const text = change.off ? "take that off" : (change.slot ? "put on " : "move ") + (window.G?.items?.[change.item.name]?.name || change.item.name);
    cell.classList.add("is-gear-pending");
    try {
      const saved = await fetch(OPERATIONS_STORAGE_SYNC_ENDPOINT, { method: "PUT", credentials: "same-origin", cache: "no-store", headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ set: { [owner + ".CaracAL.gearRequest"]: JSON.stringify({ id, requestedAt: Date.now(), ...change }) } }) });
      if (!saved.ok) throw new Error((await saved.json().catch(() => ({}))).error || "The request could not be saved");
      for (let tries = 0; tries < 20; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const state = await operationsReadFullStorage();
        let ack = null;
        try { ack = JSON.parse(state.entries?.[owner + ".CaracAL.gearAck"] || "null"); } catch (_) {}
        if (ack?.id !== id) continue;
        if (!ack.ok) throw new Error(String(ack.reason).replaceAll("_", " "));
        return;
      }
      throw new Error("no answer from the character");
    } catch (error) {
      showDashboardNotice(`${owner} could not ${text}: ${error?.message || error}.`, true);
    } finally {
      cell.classList.remove("is-gear-pending");
    }
  }
  /** Plain mouse tracking instead of the browser's own drag and drop, which the game's icon markup and the game frames get in the way of. */
  function liveGearCellAt(x, y) {
    const cell = document.elementFromPoint(x, y)?.closest?.(".clive-panel-main .clive-slot");
    const grid = cell?.parentElement;
    const place = grid?.classList.contains("clive-slot-grid-4") ? "gear" : grid?.classList.contains("clive-slot-grid-7") ? "bag" : null;
    return place ? { cell, place, index: Array.prototype.indexOf.call(grid.children, cell) } : null;
  }
  /** The change that dropping the dragged item on this slot asks for, or null. */
  function liveGearChange(drag, target) {
    if (!target || target.cell._owner?.name !== drag.owner) return null;
    const item = { bag: drag.index, name: drag.item.name, level: Number(drag.item.level) || 0 };
    if (drag.place === "gear") return target.place === "bag" ? { slot: LIVE_GEAR_SLOTS[drag.index], off: true } : null;
    if (target.place === "bag") return target.index === drag.index ? null : { item, to: target.index };
    return liveGearSlotsFor(drag.item).includes(LIVE_GEAR_SLOTS[target.index]) ? { item, slot: LIVE_GEAR_SLOTS[target.index] } : null;
  }
  function liveGearDragEnable(gear, bag) {
    const begin = (event) => {
      const from = liveGearCellAt(event.clientX, event.clientY);
      if (event.button !== 0 || event.pointerType === "touch" || !from?.cell._item?.name) return;
      event.preventDefault();
      const drag = { place: from.place, index: from.index, item: from.cell._item, owner: from.cell._owner?.name };
      let ghost = null;
      const mark = () => document.querySelectorAll(".clive-panel-main .clive-slot").forEach((cell) => {
        const index = Array.prototype.indexOf.call(cell.parentElement.children, cell), place = cell.parentElement.classList.contains("clive-slot-grid-4") ? "gear" : "bag";
        cell.classList.toggle("is-gear-target", Boolean(ghost) && place === "gear" && Boolean(liveGearChange(drag, { cell, place, index })));
      });
      const move = (now) => {
        if (!ghost) {
          if (Math.hypot(now.clientX - event.clientX, now.clientY - event.clientY) < 5) return;
          if (operationsViewOnly) { end(); showDashboardNotice("Sign in to move items.", true); return; }
          ghost = from.cell.cloneNode(true);
          ghost.classList.add("is-gear-ghost");
          Object.assign(ghost.style, { width: from.cell.offsetWidth + "px", height: from.cell.offsetHeight + "px" });
          document.body.append(ghost);
          from.cell.classList.add("is-gear-pending");
          try { (from.place === "gear" ? gear : bag).setPointerCapture(event.pointerId); } catch (_) {}
          mark();
        }
        opsLiveHideTooltip();
        ghost.style.left = now.clientX - from.cell.offsetWidth / 2 + "px";
        ghost.style.top = now.clientY - from.cell.offsetHeight / 2 + "px";
        const over = liveGearCellAt(now.clientX, now.clientY);
        document.querySelectorAll(".clive-panel-main .is-gear-over").forEach((cell) => cell.classList.remove("is-gear-over"));
        if (liveGearChange(drag, over)) over.cell.classList.add("is-gear-over");
      };
      const end = () => {
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", drop, true);
        window.removeEventListener("pointercancel", end, true);
        ghost?.remove();
        ghost = null;
        from.cell.classList.remove("is-gear-pending");
        document.querySelectorAll(".clive-panel-main .is-gear-over").forEach((cell) => cell.classList.remove("is-gear-over"));
        mark();
      };
      const drop = (now) => {
        const moved = Boolean(ghost), target = moved ? liveGearCellAt(now.clientX, now.clientY) : null, change = moved && liveGearChange(drag, target);
        end();
        if (change) void liveGearSend(drag.owner, change, target.cell);
      };
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerup", drop, true);
      window.addEventListener("pointercancel", end, true);
    };
    [gear, bag].forEach((grid) => {
      grid.addEventListener("pointerdown", begin);
      grid.addEventListener("dragstart", (event) => event.preventDefault());
    });
  }

  function opsEquipmentSlots(snapshot) {
    const eq = snapshot?.equipment && typeof snapshot.equipment === "object" ? snapshot.equipment : {};
    const order = [
      "earring1", "helmet", "earring2", "amulet",
      "mainhand", "chest", "offhand", "cape",
      "ring1", "pants", "ring2", "orb",
      "belt", "shoes", "gloves", "elixir",
    ];
    return order.map((key) => {
      const val = eq[key];
      if (!val || typeof val !== "object") return null;
      return { slotKey: key, ...val };
    });
  }

  function opsDetailedBar(label, cls, pct, text, rightText) {
    const row = operationsMake("div", "caracal-det-bar-row");
    row.appendChild(operationsMake("span", "caracal-det-bar-label", label));
    const track = operationsMake("div", "caracal-det-bar-track");
    const fill = operationsMake("div", `caracal-det-bar-fill ${cls}`);
    fill.style.width = `${Math.max(0, Math.min(100, opsParseNum(pct, 0)))}%`;
    track.append(fill, operationsMake("span", "caracal-det-bar-text", text || ""));
    row.append(track, operationsMake("span", "caracal-det-bar-pct", rightText || ""));
    return row;
  }

  function opsDrawDetailedMinimap(canvas, snap, allSnaps) {
    if (!canvas) return;
    const w = canvas.clientWidth || 280;
    const h = canvas.clientHeight || 170;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#0b0d11";
    ctx.fillRect(0, 0, w, h);

    const state = snap.shared?.state || {};
    const map = String(operationsFirstShared(snap.shared, ["map", "instance"]) || "");
    const cx = opsParseNum(operationsFirstShared(snap.shared, ["x", "real_x"]), 0);
    const cy = opsParseNum(operationsFirstShared(snap.shared, ["y", "real_y"]), 0);
    const scale = 0.09;

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const step = 40;
    const ox = ((-cx * scale) % step + step) % step;
    const oy = ((-cy * scale) % step + step) % step;
    for (let x = ox; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = oy; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    ctx.strokeStyle = "rgba(229,231,235,0.45)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    const nearbyList = opsNearbyList(snap);
    nearbyList.slice(0, 24).forEach((p, idx) => {
      const ang = (idx / Math.max(1, nearbyList.length)) * Math.PI * 2;
      const dx = w / 2 + Math.cos(ang) * (28 + (idx % 3) * 14);
      const dy = h / 2 + Math.sin(ang) * (22 + (idx % 2) * 12);
      ctx.fillStyle = "#f97316";
      ctx.beginPath(); ctx.arc(dx, dy, 2.5, 0, Math.PI * 2); ctx.fill();
    });

    allSnaps.forEach((other) => {
      const oMap = String(operationsFirstShared(other.shared, ["map", "instance"]) || "");
      if (other.name === snap.name || (map && oMap && oMap !== map)) return;
      const px = opsParseNum(operationsFirstShared(other.shared, ["x", "real_x"]), cx);
      const py = opsParseNum(operationsFirstShared(other.shared, ["y", "real_y"]), cy);
      const sx = w / 2 + (px - cx) * scale;
      const sy = h / 2 + (py - cy) * scale;
      if (sx < 6 || sx > w - 6 || sy < 6 || sy > h - 6) return;
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
    });

    ctx.fillStyle = "#ef4444";
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.stroke();

    const tgt = snap.shared?.dashboard?.target || state.targetObj;
    if (tgt && Number.isFinite(Number(tgt.x)) && Number.isFinite(Number(tgt.y))) {
      const tx = w / 2 + (Number(tgt.x) - cx) * scale;
      const ty = h / 2 + (Number(tgt.y) - cy) * scale;
      ctx.strokeStyle = "rgba(239,68,68,0.65)";
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(tx, ty, 3, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = "rgba(156,163,175,0.85)";
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillText(map ? `${map} (${Math.round(cx)}, ${Math.round(cy)})` : "No map data", 8, h - 7);
  }

  function opsDetailedCharacterCard(snap, allSnaps) {
    const card = operationsMake("article", "caracal-det-card");
    const state = snap.shared?.state || {};
    const dash = snap.shared?.dashboard || {};
    const map = operationsFirstShared(snap.shared, ["map", "instance"]) || "";
    const head = operationsMake("div", "caracal-det-card-head");
    head.append(
      operationsMake("span", "caracal-det-char-name", snap.name),
      operationsMake("span", "caracal-det-char-lv", `lvl ${snap.level}`),
      operationsMake("span", "caracal-det-char-loc", snap.location || map || "—"),
    );
    card.appendChild(head);

    const hpPct = opsParseNum(snap.healthProgress?.percent, 0);
    const mpPct = opsParseNum(snap.manaProgress?.percent, 0);
    const xpPct = opsParseNum(snap.xpProgress?.percent, 0);
    const bars = operationsMake("div", "caracal-det-bars");
    bars.append(
      opsDetailedBar("HP", "hp", hpPct, snap.health || "—", `${Math.round(hpPct)}%`),
      opsDetailedBar("MP", "mp", mpPct, snap.mana || "—", `${Math.round(mpPct)}%`),
      opsDetailedBar("XP", "xp", xpPct, snap.xp || "—", `${Math.round(xpPct)}%`),
    );
    card.appendChild(bars);

    card.appendChild(operationsMake("div", "caracal-det-gold-line", `Gold: ${snap.gold || "0"}`));
    const mods = operationsMake("div", "caracal-det-mods");
    for (const [label, value] of [["Luck", snap.mods?.luck], ["Gold", snap.mods?.gold], ["XP", snap.mods?.xp],
        ["Gold/h", snap.goldRate], ["XP/h", snap.xpRate], ["TTLU", snap.ttl], ["CC", snap.cc]]) {
      mods.appendChild(operationsMake("span", "", label + " " + (value ?? "—")));
    }
    card.appendChild(mods);

    const minimap = operationsMake("canvas", "caracal-det-minimap");
    minimap.dataset.minimapChar = snap.name;
    card.appendChild(minimap);

    const invUsed = snap.inventoryItemRecords?.length || 0;
    const invSize = opsParseNum(snap.inventorySize, 42) || 42;
    const gearUsed = opsParseNum(snap.gear, 0);
    const capBars = operationsMake("div", "caracal-det-bars");
    capBars.append(
      opsDetailedBar("INV", "inv", (invUsed / invSize) * 100, `${invUsed} / ${invSize}`, `${Math.round((invUsed / invSize) * 100)}%`),
      opsDetailedBar("GEAR", "gear", (gearUsed / 16) * 100, `${gearUsed} / 16`, `${Math.round((gearUsed / 16) * 100)}%`),
    );
    if (/merchant/i.test(snap.role || "")) {
      const standCount = Array.isArray(dash.standItems) ? dash.standItems.length : 0;
      capBars.appendChild(opsDetailedBar("SHOP", "shop", (standCount / 16) * 100, `${standCount} / 16`, `${Math.round((standCount / 16) * 100)}%`));
    }
    card.appendChild(capBars);

    const huntState = state.s?.monsterhunt || dash.monsterHunt;
    if (huntState && typeof huntState === "object") {
      const hSec = operationsMake("div", "caracal-det-section");
      const hName = huntState.id || huntState.monster || "Monster Hunt";
      const hCount = opsParseNum(huntState.c ?? huntState.count, 0);
      const hMax = opsParseNum(huntState.max ?? huntState.total, 0);
      const hPct = hMax > 0 ? (hCount / hMax) * 100 : 0;
      hSec.appendChild(opsDetailedBar("HUNT", "hunt", hPct, `${hName}: ${hCount} / ${hMax || "?"}`, `${Math.round(hPct)}%`));
      card.appendChild(hSec);
    }

    const cds = state.cooldowns || dash.cooldowns || {};
    const cdEntries = Object.entries(cds).filter(([, v]) => Number(v) > 0).slice(0, 4);
    if (cdEntries.length) {
      const cdSec = operationsMake("div", "caracal-det-section");
      cdSec.appendChild(operationsMake("div", "caracal-det-sec-title", "Cooldowns"));
      cdEntries.forEach(([k, v]) => {
        const pill = operationsMake("div", "caracal-det-pill-bar");
        const fill = operationsMake("div", "caracal-det-pill-bar-fill");
        fill.style.width = "60%";
        fill.style.background = "#b45309";
        const content = operationsMake("div", "caracal-det-pill-bar-content");
        content.append(operationsMake("span", "", k), operationsMake("span", "", formatResourceDuration(Math.round(Number(v) / 1000))));
        pill.append(fill, content);
        cdSec.appendChild(pill);
      });
      card.appendChild(cdSec);
    }

    const tgtSec = operationsMake("div", "caracal-det-section");
    tgtSec.appendChild(operationsMake("div", "caracal-det-sec-title", "Target"));
    const dashTarget = dash.target && typeof dash.target === "object" ? dash.target : null;
    if (snap.target && snap.target !== "None") {
      const tHead = operationsMake("div", "caracal-det-target-head");
      tHead.append(
        operationsMake("span", "caracal-det-target-name", snap.target),
        operationsMake("span", "caracal-det-target-meta", dashTarget?.distance ? `${Math.round(dashTarget.distance)} px` : ""),
      );
      tgtSec.appendChild(tHead);
      if (dashTarget && Number.isFinite(Number(dashTarget.hp)) && Number.isFinite(Number(dashTarget.max_hp || dashTarget.maxHp))) {
        const thp = Number(dashTarget.hp);
        const tmax = Math.max(1, Number(dashTarget.max_hp || dashTarget.maxHp));
        const pct = (thp / tmax) * 100;
        tgtSec.appendChild(opsDetailedBar("HP", "hp", pct, `${operationsFormatCompact(thp)} / ${operationsFormatCompact(tmax)}`, `${Math.round(pct)}%`));
      }
      const tFoot = operationsMake("div", "caracal-det-target-foot");
      tFoot.append(
        operationsMake("span", "", `you ${snap.dps || "—"}`),
      );
      tgtSec.appendChild(tFoot);
    } else {
      tgtSec.appendChild(operationsMake("div", "caracal-det-empty", "No target"));
    }
    card.appendChild(tgtSec);

    const effectList = Array.isArray(snap.effectRecords) ? snap.effectRecords : [];
    const buffs = effectList.filter((e) => !/hunt|new_player|monsterhunt|poison|stun|burn|curse/i.test(e.id || e.name || ""));
    const conds = effectList.filter((e) => /hunt|new_player|monsterhunt|poison|stun|burn|curse/i.test(e.id || e.name || ""));
    if (buffs.length) {
      const bSec = operationsMake("div", "caracal-det-section");
      bSec.appendChild(operationsMake("div", "caracal-det-sec-title", "Buffs"));
      buffs.slice(0, 6).forEach((eff) => {
        const pill = operationsMake("div", "caracal-det-pill-bar");
        const fill = operationsMake("div", "caracal-det-pill-bar-fill");
        fill.style.width = "100%"; fill.style.background = "#16a34a";
        const content = operationsMake("div", "caracal-det-pill-bar-content");
        const ms = opsParseNum(eff.ms ?? eff.remainingMs, 0);
        content.append(operationsMake("span", "", eff.name || eff.id || "Buff"), operationsMake("span", "", ms > 0 ? formatResourceDuration(Math.round(ms / 1000)) : "active"));
        pill.append(fill, content);
        bSec.appendChild(pill);
      });
      card.appendChild(bSec);
    }
    if (conds.length) {
      const cSec = operationsMake("div", "caracal-det-section");
      cSec.appendChild(operationsMake("div", "caracal-det-sec-title", "Conditions"));
      conds.slice(0, 6).forEach((eff) => {
        const pill = operationsMake("div", "caracal-det-pill-bar");
        const fill = operationsMake("div", "caracal-det-pill-bar-fill");
        fill.style.width = "85%"; fill.style.background = "#2563eb";
        const content = operationsMake("div", "caracal-det-pill-bar-content");
        const ms = opsParseNum(eff.ms ?? eff.remainingMs, 0);
        content.append(operationsMake("span", "", eff.name || eff.id || "Condition"), operationsMake("span", "", ms > 0 ? formatResourceDuration(Math.round(ms / 1000)) : "active"));
        pill.append(fill, content);
        cSec.appendChild(pill);
      });
      card.appendChild(cSec);
    }

    const sSec = operationsMake("div", "caracal-det-section");
    sSec.appendChild(operationsMake("div", "caracal-det-sec-title", "Stats"));
    const grid = operationsMake("div", "caracal-det-stats-grid");
    const st = dash.stats && typeof dash.stats === "object" ? dash.stats : state;
    const fmt = (v) => (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) ? String(Math.round(Number(v) * 100) / 100) : "0";
    [
      ["Attack", fmt(st.attack)], ["Atk speed", fmt(st.frequency)],
      ["Range", fmt(st.range)], ["Move speed", fmt(st.speed)],
      ["Armor", fmt(st.armor)], ["Resist", fmt(st.resistance)],
      ["Evasion", fmt(st.evasion)], ["Reflect", fmt(st.reflection)],
      ["Crit", fmt(st.crit)], ["Crit dmg", fmt(st.critdamage)],
      ["Lifesteal", fmt(st.lifesteal)], ["Manasteal", fmt(st.manasteal)],
      ["A. pierce", fmt(st.apiercing)], ["R. pierce", fmt(st.rpiercing)],
    ].forEach(([k, v]) => {
      const r = operationsMake("div", "caracal-det-stat-row");
      r.append(operationsMake("span", "caracal-det-stat-k", k), operationsMake("span", "caracal-det-stat-v", v));
      grid.appendChild(r);
    });
    sSec.appendChild(grid);
    card.appendChild(sSec);

    return card;
  }

  function opsDetailedBankView(snapshots) {
    const wrap = operationsMake("div");
    const bank = operationsBankRecord(snapshots);
    const tabs = operationsBankTabs(bank);
    const goldVal = opsParseNum(bank.gold ?? bank.accountGold ?? operationsAccountGold(snapshots).bankGold, 0);
    const usedSlots = tabs.reduce((sum, t) => sum + (t.used || 0), 0);
    const capSlots = tabs.reduce((sum, t) => sum + (t.capacity || 42), 0);

    const head = operationsMake("div", "caracal-det-bank-header");
    const title = operationsMake("div", "caracal-det-bank-title");
    title.append(operationsMake("span", "", "Bank"), operationsMake("span", "caracal-det-bank-sub", `Gold: ${operationsFormatInteger(goldVal)}`));
    const updated = bank.updatedAt ? ` · updated ${new Date(bank.updatedAt).toLocaleString()}` : "";
    head.append(title, operationsMake("div", "caracal-det-bank-sub", `${usedSlots} / ${capSlots} slots${updated}`));
    wrap.appendChild(head);

    if (!tabs.length) {
      wrap.appendChild(operationsMake("div", "caracal-det-empty", "No bank snapshot loaded yet. Visit the bank with a character or sign in to inspect."));
      return wrap;
    }

    const packs = operationsMake("div", "caracal-det-bank-packs");
    const bags = operationsStorageBags().map((character) => ({ name: character.name, used: character.items.length, capacity: character.size,
      slots: Array.from({ length: character.size }, (_, slot) => operationsNormalizeBankItem(character.items.find((item) => item.slot === slot))) }));
    tabs.concat(bags).forEach((tab, idx) => {
      const pack = operationsMake("div", "caracal-det-bank-pack");
      const pHead = operationsMake("div", "caracal-det-bank-pack-head");
      pHead.append(operationsMake("span", "", tab.name || `Pack ${idx + 1}`), operationsMake("span", "caracal-det-bank-sub", `${tab.used} / ${tab.capacity}`));
      const grid = operationsMake("div", "caracal-det-bank-pack-grid");
      (tab.slots || []).forEach((item, sIdx) => operationsBankSlot(grid, item, sIdx));
      pack.append(pHead, grid);
      packs.appendChild(pack);
    });
    wrap.appendChild(packs);
    return wrap;
  }

  function opsDetailedAchievementsView(snapshots) {
    const wrap = operationsMake("div");
    const rows = operationsTrackerMonsterRows(snapshots);
    const totalKills = rows.reduce((sum, r) => sum + opsParseNum(r.kills, 0), 0);
    const earnedTotals = new Map();
    const cardData = rows.slice(0, 60).map((row) => {
      const kills = opsParseNum(row.kills, 0);
      const mDef = window.G?.monsters?.[row.id] || window.G?.monsters?.[String(row.name || "").toLowerCase()] || null;
      const achList = Array.isArray(mDef?.achievements) ? mDef.achievements : [];
      achList.forEach((entry) => {
        if (!Array.isArray(entry) || entry.length < 4) return;
        const reqKills = Number(entry[0]);
        const statType = String(entry[2] || "");
        const statVal = Number(entry[3]);
        if (Number.isFinite(reqKills) && kills >= reqKills && statType && statType !== "gold" && Number.isFinite(statVal)) {
          earnedTotals.set(statType, (earnedTotals.get(statType) || 0) + statVal);
        }
      });
      return { row, kills, achList };
    });

    const bonuses = operationsMake("div", "caracal-det-bonuses");
    bonuses.appendChild(operationsMake("div", "caracal-det-sec-title", "Bonuses earned"));
    const pills = operationsMake("div", "caracal-det-bonus-pills");
    if (earnedTotals.size) {
      Array.from(earnedTotals.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([stat, val]) => {
          const formatted = Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, "");
          pills.appendChild(operationsMake("span", "caracal-det-bonus-pill", `+${formatted} ${stat}`));
        });
    } else {
      pills.append(
        operationsMake("span", "caracal-det-bonus-pill", `${rows.length} monsters tracked`),
        operationsMake("span", "caracal-det-bonus-pill", `${operationsFormatInteger(totalKills)} total kills`),
      );
    }
    bonuses.appendChild(pills);
    wrap.appendChild(bonuses);

    if (!rows.length) {
      wrap.appendChild(operationsMake("div", "caracal-det-empty", "No Tracktrix achievement data recorded yet."));
      return wrap;
    }

    const grid = operationsMake("div", "caracal-det-ach-grid");
    const fallbackMilestones = [10, 100, 1000, 10000, 100000, 1000000];
    const progressItems = [];

    cardData.forEach(({ row, kills, achList }) => {
      const nextEntry = achList.find((e) => Array.isArray(e) && Number(e[0]) > kills);
      const nextMs = nextEntry ? Number(nextEntry[0]) : (fallbackMilestones.find((m) => m > kills) || 10000000);
      const pct = Math.min(100, (kills / nextMs) * 100);
      const nextReward = nextEntry && nextEntry.length >= 4 ? `+${nextEntry[3]} ${nextEntry[2]}` : "";
      progressItems.push({ name: row.name, kills, nextMs, pct, left: Math.max(0, nextMs - kills), owner: row.maxOwner || "", reward: nextReward });

      const card = operationsMake("div", "caracal-det-ach-card");
      const head = operationsMake("div", "caracal-det-ach-head");
      const icon = operationsMake("div", "caracal-det-ach-icon");
      const mCanvas = opsLiveMonsterIconCanvas(row.skin || row.id || row.name);
      if (mCanvas) {
        icon.appendChild(mCanvas);
      } else {
        const hasIcon = operationsRenderCatalogIcon(icon, row.skin || row.id || row.name, { name: row.name });
        if (!hasIcon) icon.textContent = row.name.slice(0, 2).toUpperCase();
      }
      const info = operationsMake("div");
      info.append(
        operationsMake("div", "caracal-det-ach-name", row.name),
        operationsMake("div", "caracal-det-ach-meta", `Kills: ${operationsFormatInteger(kills)}${row.maxOwner ? ` · Best: ${row.maxOwner}` : ""}`),
      );
      head.append(icon, info);
      card.appendChild(head);
      if (achList.length) {
        achList.slice(0, 5).forEach((entry) => {
          if (!Array.isArray(entry) || entry.length < 4) return;
          const req = Number(entry[0]);
          const unlocked = kills >= req;
          const msRow = operationsMake("div", "caracal-det-ach-meta");
          msRow.style.color = unlocked ? "#34d399" : "#6b7280";
          msRow.textContent = `(${operationsFormatCompact(req)}) ${String(entry[2]).toUpperCase()} +${entry[3]}`;
          card.appendChild(msRow);
        });
      } else {
        const msRow = operationsMake("div", "caracal-det-ach-meta");
        msRow.style.color = kills >= nextMs ? "#34d399" : "#9ca3af";
        msRow.textContent = `Next: ${operationsFormatCompact(nextMs)} (${pct.toFixed(0)}%)`;
        card.appendChild(msRow);
      }
      grid.appendChild(card);
    });
    wrap.appendChild(grid);

    const bottom = operationsMake("div", "caracal-det-ach-bottom");
    const makeProgressPanel = (titleText, list) => {
      const p = operationsMake("div", "caracal-det-progress-panel");
      p.appendChild(operationsMake("div", "caracal-det-sec-title", titleText));
      list.slice(0, 6).forEach((item) => {
        const r = operationsMake("div", "caracal-det-progress-row");
        const track = operationsMake("div", "caracal-det-progress-track");
        const fill = operationsMake("div", "caracal-det-progress-fill");
        fill.style.width = `${item.pct.toFixed(1)}%`;
        track.appendChild(fill);
        r.append(
          operationsMake("span", "", item.name),
          track,
          operationsMake("span", "caracal-det-ach-meta", `${operationsFormatCompact(item.left)} left${item.reward ? ` · ${item.reward}` : ""}`),
        );
        p.appendChild(r);
      });
      return p;
    };
    bottom.append(
      makeProgressPanel("Closest by progress", [...progressItems].sort((a, b) => b.pct - a.pct)),
      makeProgressPanel("Fewest kills left", [...progressItems].sort((a, b) => a.left - b.left)),
    );
    wrap.appendChild(bottom);
    return wrap;
  }

  function opsDetailedHubView() {
    const grid = operationsMake("div", "caracal-det-hub-grid");
    const cards = [
      ["Catalog", "Equipment & item catalog", () => operationsOpenScriptDashboard("catalog", "Catalog")],
      ["Timers", "Bosses, dungeons and the event calendar", openBossTimers],
      ["Bestiary", "Monster stats & drops", () => operationsOpenScriptDashboard("bestiary", "Bestiary")],
      ["Drop calculator", "Kills and hours until an item drops", () => operationsOpenScriptDashboard("drop-calculator", "Drop Calculator")],
      ["Characters", "Gear and bags of all characters, storage", () => operationsOpenScriptDashboard("alts", "Characters")],
      ["Logistics", "Move items between storage characters and the bank", () => operationsOpenScriptDashboard("logistics", "Logistics")],
      ["Skills", "Adventure Land skills", () => operationsOpenScriptDashboard("skills", "Skills")],
      ["Market trends", "Merchant price trends", () => operationsOpenScriptDashboard("merchant-market-trends", "Market trends")],
      ["Gear Tiers", "Gear progression tiers", () => operationsOpenScriptDashboard("gear-tiers", "Gear Tiers")],
      ["Runtime", "Trio runtime monitor", () => operationsOpenScriptDashboard("trio-runtime", "Trio Runtime")],
      ["Storage", "Shared script storage", () => operationsOpenScriptDashboard("script-storage", "Script Storage")],
      ["Logs", "Per-character activity logs", () => operationsOpenScriptDashboard("logs", "Logs")],
      ["Mail", "Server-backed mail panel", () => operationsOpenScriptDashboard("mail", "Mail")],
      ["Settings", "CaracAL+ settings", () => openSettingsPanel()],
      ["Switch to Classic", "Original CaracAL+ dashboard", () => operationsSetLayoutMode("classic")],
      ["Switch to Live", "MooTheCows caracAL live HUD", () => operationsSetLayoutMode("live")],
    ];
    cards.forEach(([title, desc, fn]) => {
      const btn = operationsMake("button", "caracal-det-hub-card");
      btn.type = "button";
      btn.append(operationsMake("strong", "", title), operationsMake("span", "caracal-det-ach-meta", desc));
      btn.addEventListener("click", fn);
      grid.appendChild(btn);
    });
    return grid;
  }

  function operationsRenderDetailedDashboard(dashboard, snapshots) {
    document.body.classList.add("caracal-detailed-layout");
    document.body.classList.remove("caracal-live-layout");
    const accountGold = operationsAccountGold(snapshots);
    const totalGold = accountGold.total !== null ? operationsFormatInteger(accountGold.total) : "—";
    const layoutKey = `${operationsDashboardLayoutKey(snapshots)}:detailed:${operationsDetailedTab}`;
    if (operationsDetailedTab === "metrics" && dashboard.dataset.layoutKey === layoutKey) {
      dashboard._caracalSnapshots = snapshots;
      dashboard.querySelector(".caracal-det-gold").textContent = `Gold: ${totalGold}`;
      dashboard.querySelector(".caracal-ops-graphs-panel")._caracalSnapshots = snapshots;
      operationsUpdateHistoryPanel(dashboard, snapshots);
      operationsDrawGraphs(snapshots);
      return;
    }

    const topbar = operationsMake("header", "caracal-det-topbar");
    const brand = operationsMake("div", "caracal-det-brand");
    const anyOnline = snapshots.some((s) => s.online);
    brand.append(
      operationsMake("span", "", "Adventure Land"),
      operationsMake("span", "caracal-det-status-dot", anyOnline ? "connected" : "offline"),
    );
    const right = operationsMake("div", "caracal-det-topbar-right");
    right.append(operationsModeSwitcher(), operationsMake("span", "caracal-det-gold", `Gold: ${totalGold}`));
    topbar.append(brand, right);

    const shell = operationsMake("div", "caracal-det-shell");
    const sidebar = operationsMake("aside", "caracal-det-sidebar");
    [
      ["characters", "👥", "Characters"],
      ["bank", "🏦", "Bank"],
      ["metrics", "📊", "Metrics"],
      ["hub", "🧭", "Hub"],
      ["achievements", "🏆", "Achievements"],
    ].forEach(([id, icon, label]) => {
      const btn = operationsMake("button", `caracal-det-nav-btn${operationsDetailedTab === id ? " is-active" : ""}`);
      btn.type = "button";
      btn.append(operationsMake("span", "", icon), operationsMake("span", "", label));
      btn.addEventListener("click", () => operationsSetDetailedTab(id));
      sidebar.appendChild(btn);
    });
    sidebar.appendChild(operationsMake("div", "caracal-det-nav-label", "Panels"));
    operationsPanelActions().forEach(([label, icon, title, handler]) => {
      const btn = operationsMake("button", "caracal-det-nav-btn");
      btn.type = "button";
      btn.title = title;
      btn.append(operationsMake("span", "", icon), operationsMake("span", "", label));
      btn.addEventListener("click", handler);
      sidebar.appendChild(btn);
    });

    const main = operationsMake("main", "caracal-det-main");
    if (operationsDetailedTab === "bank") {
      main.appendChild(opsDetailedBankView(snapshots));
    } else if (operationsDetailedTab === "achievements") {
      main.appendChild(opsDetailedAchievementsView(snapshots));
    } else if (operationsDetailedTab === "hub") {
      main.appendChild(opsDetailedHubView());
    } else if (operationsDetailedTab === "metrics") {
      const metrics = operationsMake("div", "caracal-ops-bottom-grid");
      metrics.append(operationsGraphsPanel(snapshots), operationsLootPanel(snapshots), operationsHistoricalPanel());
      main.appendChild(metrics);
    } else {
      const cards = operationsMake("div", "caracal-det-cards");
      snapshots.forEach((snap) => cards.appendChild(opsDetailedCharacterCard(snap, snapshots)));
      main.appendChild(cards);
    }

    shell.append(sidebar, main);
    dashboard.replaceChildren(topbar, shell);
    dashboard._caracalSnapshots = snapshots;
    dashboard.dataset.layoutKey = layoutKey;
    if (operationsDetailedTab === "metrics") {
      operationsLastGraphDrawAt = 0;
      operationsUpdateHistoryPanel(dashboard, snapshots);
      operationsDrawGraphs(snapshots);
    }
    if (operationsDetailedTab === "characters") {
      window.requestAnimationFrame(() => {
        snapshots.forEach((snap) => {
          const canvas = dashboard.querySelector(`canvas[data-minimap-char="${CSS.escape(snap.name)}"]`);
          if (canvas) opsDrawDetailedMinimap(canvas, snap, snapshots);
        });
      });
    }
  }

  const liveSeen = new Map();
  function opsLiveGetSelected(snapshots) {
    if (!snapshots.length) return null;
    const found = snapshots.find((s) => s.name === operationsLiveSelectedChar);
    if (found) return found;
    if (!operationsLiveSelectedChar) operationsSetLiveSelectedChar(snapshots[0].name);
    return snapshots[0];
  }

  const opsLiveTilesetCache = new Map();
  let opsLiveSpriteMatrix = null;

  function opsLiveGetSpriteEntry(skin) {
    if (!skin || !window.G?.sprites) return null;
    if (!opsLiveSpriteMatrix) {
      opsLiveSpriteMatrix = new Map();
      Object.entries(window.G.sprites).forEach(([key, def]) => {
        if (!def?.file || !Array.isArray(def.matrix)) return;
        const rows = def.rows || def.matrix.length || 1;
        const cols = def.columns || def.matrix[0]?.length || 1;
        def.matrix.forEach((rowArr, r) => {
          if (!Array.isArray(rowArr)) return;
          rowArr.forEach((name, c) => {
            if (name) opsLiveSpriteMatrix.set(name, { file: def.file, rows, cols, row: r, col: c, key });
          });
        });
      });
    }
    return opsLiveSpriteMatrix.get(skin) || opsLiveSpriteMatrix.get(String(skin).toLowerCase()) || null;
  }

  function opsLiveLoadImage(file, onLoad) {
    if (!file) return null;
    if (opsLiveTilesetCache.has(file)) {
      const entry = opsLiveTilesetCache.get(file);
      return entry.loaded ? entry.img : null;
    }
    const img = new Image();
    const entry = { img, loaded: false, failed: false };
    opsLiveTilesetCache.set(file, entry);
    img.onload = () => {
      entry.loaded = true;
      if (typeof onLoad === "function") onLoad();
    };
    img.onerror = () => { entry.failed = true; };
    img.src = file.startsWith("http") ? file : `${SPRITE_ORIGIN}${file}`;
    return null;
  }

  function opsLiveDrawSpriteSkin(ctx, skin, sx, sy, zoom, onLoad, dirRow = 0) {
    const meta = opsLiveGetSpriteEntry(skin);
    if (!meta) return false;
    const img = opsLiveLoadImage(meta.file, onLoad);
    if (!img || !img.naturalWidth) return false;
    const cellW = img.naturalWidth / meta.cols;
    const cellH = img.naturalHeight / meta.rows;
    const frameW = cellW / 3;
    const frameH = cellH / 4;
    const row = Math.max(0, Math.min(3, Number(dirRow) || 0));
    const srcX = meta.col * cellW + frameW;
    const srcY = meta.row * cellH + frameH * row;
    const dw = frameW * zoom;
    const dh = frameH * zoom;
    ctx.drawImage(img, srcX, srcY, frameW, frameH, Math.round(sx - dw / 2), Math.round(sy - dh + 6), Math.round(dw), Math.round(dh));
    return true;
  }

  function opsLiveFacingRow(ent) {
    if (!ent || !ent.moving || !Number.isFinite(ent.goingX) || !Number.isFinite(ent.goingY)) return 0;
    const dx = Number(ent.goingX) - Number(ent.x || 0);
    const dy = Number(ent.goingY) - Number(ent.y || 0);
    if (Math.hypot(dx, dy) < 1) return 0;
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 1 : 2;
    return dy < 0 ? 3 : 0;
  }

  function opsLiveDrawSpriteLayer(ctx, name, sx, bottomY, zoom, dirRow, onLoad, xOffset = 0, xDisp = 0, rheight = 0) {
    if (!name) return false;
    try {
      if (typeof window.precompute_image_positions === "function") window.precompute_image_positions();
    } catch (_) {}
    const info = window.IID?.[name];
    if (info && info[7]) {
      const img = opsLiveLoadImage(info[7], onLoad);
      if (!img || !img.naturalWidth) return false;
      const dim = window.G?.dimensions?.[name];
      const baseW = info[4];
      const baseH = info[5];
      const width = dim ? dim[0] : baseW;
      const height = dim ? dim[1] : baseH;
      const drawH = Math.max(1, height - rheight);
      const wDisp = info[6] == 1 ? width : 0;
      const j = Math.max(0, Math.min(3, Number(dirRow) || 0));
      const natScaleX = img.naturalWidth / info[0];
      const natScaleY = img.naturalHeight / info[1];
      const srcX = (info[2] + baseW - wDisp + (baseW - width + xDisp) / 2) * natScaleX;
      const srcY = (info[3] + baseH * (1 + j) - height) * natScaleY;
      const srcW = width * natScaleX;
      const srcH = drawH * natScaleY;
      const dw = width * zoom;
      const dh = drawH * zoom;
      const dx = Math.round(sx - dw / 2 + xOffset * zoom);
      const dy = Math.round(bottomY - dh - rheight * zoom);
      ctx.drawImage(img, srcX, srcY, srcW, srcH, dx, dy, Math.round(dw), Math.round(dh));
      return true;
    }
    return opsLiveDrawSpriteSkin(ctx, name, sx, bottomY, zoom, onLoad, dirRow);
  }

  function opsLiveDrawHeldWeapon(ctx, itemObj, hx, hy, size, angleRad, onLoad) {
    if (!itemObj || !itemObj.name) return false;
    const def = window.G?.items?.[itemObj.name];
    const skin = String(itemObj.skin || def?.skin || itemObj.name);
    const pos = window.G?.positions?.[skin];
    if (!Array.isArray(pos) || pos.length < 3) return false;
    const rawSheet = String(pos[0] || "");
    const sheetDef = window.G?.tilesets?.[rawSheet] || window.G?.images?.[rawSheet];
    const normalizedSheet = rawSheet === "rawitems" ? "raw_items" : rawSheet;
    const file = sheetDef?.file || (normalizedSheet ? `/images/tiles/items/${normalizedSheet}.png` : "");
    if (!file) return false;
    const img = opsLiveLoadImage(file, onLoad);
    if (!img || !img.naturalWidth) return false;
    const iconSize = pos[3] || 20;
    const sx = pos[1] * iconSize;
    const sy = pos[2] * iconSize;
    ctx.save();
    ctx.translate(Math.round(hx), Math.round(hy));
    if (angleRad) ctx.rotate(angleRad);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, sx, sy, iconSize, iconSize, -size / 2, -size / 2, size, size);
    ctx.restore();
    return true;
  }

  function opsLiveDrawCharacter(ctx, skin, cxRaw, sx, sy, zoom, dirRow, onLoad) {
    const bodySkin = skin || "naked";
    const cx = cxRaw && typeof cxRaw === "object" ? { ...cxRaw } : {};
    try {
      if (typeof window.prune_cx === "function") window.prune_cx(cx, bodySkin);
    } catch (_) {}
    const cDef = window.G?.cosmetics || {};
    const headAdj = (cDef.head_y && cDef.head_y[bodySkin]) || 0;
    const headP = (cDef.default_head_place ?? 7) - headAdj;
    const hairP = (cDef.default_hair_place ?? 7) - headAdj;
    const hatP = (cDef.default_hat_place ?? 7) - headAdj;
    const faceP = headP + (cDef.default_face_position ?? 7);
    const beardP = headP + (cDef.default_beard_position ?? 0);
    const makeupP = headP + (cDef.default_makeup_position ?? 0);
    const bodyDim = window.G?.dimensions?.[bodySkin];
    const rxDisp = bodyDim && bodyDim[3] ? -bodyDim[3] : 0;
    const headSkin = cx.head || "makeup117";
    const row = Math.max(0, Math.min(3, Number(dirRow) || 0));
    const bodyProp = Array.isArray(cDef.prop?.[bodySkin]) ? cDef.prop[bodySkin] : [];
    const hiddenHead = row === 3 || bodyProp.includes("covers");
    const noHair = bodyProp.includes("no_hair");
    const noHat = bodyProp.includes("no_hat");
    const bodyXDisp = window.IID?.[bodySkin] && !(window.IID[bodySkin][4] % 2) ? rxDisp - 0.5 : rxDisp;
    const footY = sy + 6;
    const drawLayer = (n, p, xOff, xDisp, rh) => opsLiveDrawSpriteLayer(ctx, n, sx, footY - (p || 0) * zoom, zoom, row, onLoad, xOff || 0, xDisp || 0, rh || 0);
    if (headSkin && hiddenHead) drawLayer(headSkin, headP, 0, 0, 0);
    if (cx.back && row !== 3) drawLayer(cx.back, 0, 0, 0, 0);
    const drewBody = drawLayer(bodySkin, 0, 0, bodyXDisp, 0);
    if (cx.upper) drawLayer(cx.upper, 0, 0, 0, 8);
    if (headSkin && !hiddenHead) drawLayer(headSkin, headP, 0, 0, 0);
    if (cx.hair && !noHair) drawLayer(cx.hair, hairP, 0, 0, 0);
    if (cx.face) drawLayer(cx.face, faceP, 0, 0, 0);
    if (cx.chin) drawLayer(cx.chin, beardP, 0, 0, 0);
    if (cx.hat && !noHat) drawLayer(cx.hat, hatP, 0, 0, 0);
    if (cx.makeup) drawLayer(cx.makeup, makeupP, 0, 0, 0);
    if (cx.back && row === 3) drawLayer(cx.back, 0, 0, 0, 0);
    return drewBody;
  }

  function opsLiveMonsterIconCanvas(skin, moo = false) {
    const size = moo ? 54 : 36;
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    c.className = "clive-target-icon";
    const meta = opsLiveGetSpriteEntry(skin);
    if (!meta) return null;
    const draw = () => {
      const img = opsLiveLoadImage(meta.file, draw);
      if (!img || !img.naturalWidth) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      const cellW = img.naturalWidth / meta.cols;
      const cellH = img.naturalHeight / meta.rows;
      const frameW = cellW / 3;
      const frameH = cellH / 4;
      if (moo) {
        const [w, h] = window.G?.dimensions?.[skin] || [frameW, frameH];
        const sw = Math.min(frameW, w + 6), sh = Math.min(frameH, h + 4);
        const zoom = Math.min(size / sw, size / sh);
        const width = Math.round(sw * zoom), height = Math.round(sh * zoom);
        ctx.drawImage(img, Math.round(meta.col * cellW + (3 * frameW - sw) / 2),
          meta.row * cellH + frameH - sh, sw, sh,
          Math.round((size - width) / 2), Math.round((size - height) / 2), width, height);
        return;
      }
      const cropW = frameW * 0.72;
      const cropH = frameH * 0.72;
      const srcX = meta.col * cellW + frameW + (frameW - cropW) / 2;
      const srcY = meta.row * cellH + (frameH - cropH) / 2 + frameH * 0.08;
      const scale = Math.min(size / cropW, size / cropH);
      const dw = Math.round(cropW * scale), dh = Math.round(cropH * scale);
      ctx.drawImage(img, srcX, srcY, cropW, cropH, Math.round((size - dw) / 2), Math.round((size - dh) / 2), dw, dh);
    };
    draw();
    return c;
  }

  function opsLiveLoadTileset(tilesetName, onLoad) {
    if (!tilesetName) return null;
    const def = window.G?.tilesets?.[tilesetName];
    if (!def?.file) return null;
    return opsLiveLoadImage(def.file, onLoad);
  }

  let opsLiveMapRedrawTimer = null;
  function opsLiveScheduleMapRedraw() {
    if (opsLiveMapRedrawTimer) return;
    opsLiveMapRedrawTimer = window.setTimeout(() => {
      opsLiveMapRedrawTimer = null;
      const canvas = document.getElementById("caracal-live-world-canvas");
      const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
      if (operationsLayoutMode === "live" && canvas && dashboard?._caracalSnapshots) {
        const snaps = dashboard._caracalSnapshots;
        opsLiveDrawWorldCanvas(canvas, opsLiveGetSelected(snaps), snaps);
      }
    }, 60);
  }

  function opsLiveDrawTile(ctx, tiles, entry, toScreenX, toScreenY, zoom, viewW, viewH, onLoad) {
    if (!Array.isArray(entry) || entry.length < 3) return;
    const def = tiles[entry[0]];
    if (!def) return;
    const tsName = def[0];
    const sx = def[1];
    const sy = def[2];
    const sw = def[3] || 16;
    const sh = def[4] || sw;
    const img = opsLiveLoadTileset(tsName, onLoad);
    if (!img) return;
    const dw = sw * zoom;
    const dh = sh * zoom;
    if (entry.length >= 5 && entry[3] !== null && entry[3] !== undefined && entry[4] !== null && entry[4] !== undefined && Number.isFinite(Number(entry[3])) && Number.isFinite(Number(entry[4]))) {
      const x1 = Number(entry[1]), y1 = Number(entry[2]);
      const x2 = Number(entry[3]), y2 = Number(entry[4]);
      const startX = Math.min(x1, x2), endX = Math.max(x1, x2);
      const startY = Math.min(y1, y2), endY = Math.max(y1, y2);
      for (let wy = startY; wy <= endY; wy += sh) {
        const py = toScreenY(wy);
        if (py + dh < 0 || py > viewH) continue;
        for (let wx = startX; wx <= endX; wx += sw) {
          const px = toScreenX(wx);
          if (px + dw < 0 || px > viewW) continue;
          ctx.drawImage(img, sx, sy, sw, sh, Math.round(px), Math.round(py), Math.ceil(dw), Math.ceil(dh));
        }
      }
    } else {
      const px = toScreenX(Number(entry[1]));
      const py = toScreenY(Number(entry[2]));
      if (px + dw < 0 || px > viewW || py + dh < 0 || py > viewH) return;
      ctx.drawImage(img, sx, sy, sw, sh, Math.round(px), Math.round(py), Math.ceil(dw), Math.ceil(dh));
    }
  }

  const COW_PORTRAIT_BASE = {
    o: "#241f24", w: "#f7f4ec", g: "#d9d3c6", b: "#2f2b36", k: "#19161e",
    h: "#e6d29c", p: "#f2a4b4", d: "#cf7488", s: "rgba(18, 16, 24, 0.34)",
  };
  const COW_PORTRAIT_CLASSES = {
    default: { palette: {}, down: [], left: [] },
    warrior: {
      palette: { w: "#c47448", g: "#9e5530", b: "#472518", h: "#f5dc8e", p: "#e89a90", d: "#bf6d65", a: "#d93232", c: "#8f99a8" },
      down: [[8, 3, "ccccccccc"], [9, 4, "ccaaacc"], [8, 12, "aaaaaaaaa"]],
      left: [[4, 4, "cccc"], [5, 5, "aa"], [5, 10, "aaa"]],
    },
    priest: {
      palette: { w: "#fcfaff", g: "#e2ddf2", b: "#c98ed8", h: "#f7eccb", p: "#f7adc2", d: "#d97a97", a: "#ffe052", c: "#fff5b8" },
      down: [[9, -2, "aaaaaaa"], [8, -1, "accccccca"], [9, 0, "aaaaaaa"]],
      left: [[3, -1, "aaaaa"], [2, 0, "accccca"], [3, 1, "aaaaa"]],
    },
    ranger: {
      palette: { w: "#dfb276", g: "#bd8d52", b: "#6e4626", h: "#efe0b4", p: "#eb9ca0", d: "#c77378", a: "#2e994f", c: "#63d97c" },
      down: [[9, 1, "aaaaaaa"], [8, 2, "aaaccaaaa"], [8, 3, "aaaaaaaaa"], [15, 0, "cc"]],
      left: [[4, 2, "aaaaa"], [3, 3, "aaacca"], [8, 1, "cc"], [5, 10, "aaa"]],
    },
    mage: {
      palette: { w: "#4c5db3", g: "#344187", b: "#82caff", h: "#9cf2ff", p: "#d49de8", d: "#a86bc2", a: "#273170", c: "#ffd24d" },
      down: [[11, -4, "aaa"], [10, -3, "aaaaa"], [9, -2, "aaaaaaa"], [8, -1, "aaaaaaaaa"], [8, 0, "ccccccccc"], [7, 1, "aaaaaaaaaaa"]],
      left: [[5, -2, "aaa"], [4, -1, "aaaaa"], [3, 0, "aaaaaaa"], [3, 1, "ccccccc"], [2, 2, "aaaaaaaaa"]],
    },
    rogue: {
      palette: { w: "#525766", g: "#3a3e4a", b: "#d8dde8", h: "#cfd6e3", p: "#d9929e", d: "#b36876", a: "#1b1922", c: "#e03e52" },
      down: [[6, 6, "aaaaaaaaaaaaa"], [6, 7, "aaa.aaaaa.aaa"], [7, 12, "ccccccccccc"]],
      left: [[2, 6, "aaaaaa"], [2, 7, "aa.aaa"], [5, 10, "cccc"]],
    },
    merchant: {
      palette: { w: "#f7f4ec", g: "#d9d3c6", b: "#2f2b36", h: "#e6d29c", p: "#f2a4b4", d: "#cf7488", a: "#d99b26", c: "#ffe066" },
      down: [[9, 1, "aaaaaaa"], [8, 2, "aacccaa"], [8, 12, "aaaaaaaaa"], [11, 13, "ccc"], [12, 14, "c"]],
      left: [[4, 2, "aaaaa"], [3, 3, "aacca"], [5, 10, "aaa"], [4, 11, "cc"]],
    },
    paladin: {
      palette: { w: "#fff6dc", g: "#e6d4a8", b: "#d9a230", h: "#ffe678", p: "#f5abb8", d: "#d17a8c", a: "#f2bd35", c: "#54b4ff" },
      down: [[9, 0, "a.a.a.a"], [9, 1, "aaaaaaa"], [9, 2, "aacccaa"], [11, 13, "ccc"]],
      left: [[4, 1, "a.a.a"], [4, 2, "aaaaa"], [4, 3, "accca"]],
    },
  };
  const COW_PORTRAIT_DOWN = [
    ".........................",
    ".........................",
    "......oo.........oo......",
    ".....ohho.......ohho.....",
    "....ooohoo.....oohoo.....",
    "..oowwoobbooooowwwoowoo..",
    ".owppowbbbwwwwwwwwwopwwo.",
    "..oo.owbbbwwwwwwwwwo.oo..",
    ".....owbbkwwwwwwkwwwo....",
    ".....owbwwwwwwwwwwwwo....",
    "....oopppppppppppppoo....",
    "....opppdppppppdppppo....",
    "....oopppppppppppppoo....",
    ".....oowwwwwbbbbwwwoo....",
    "....owwwwwwbbbbbbwwwwo...",
    "....owwwwwwbbbbbbwwwwo...",
    "....owwwwwwwbbbbgwwwwo...",
    "....ogwwwwwwwwwwgggwgo...",
    ".....ooggwwwwwwggggoo....",
    ".....owwooooggooowwo.....",
    ".....okko.......okko.....",
    "....sssssssssssssssss....",
    "......sssssssssssss......",
  ];
  const COW_PORTRAIT_LEFT = [
    ".........................",
    ".........................",
    ".........................",
    ".....oo..................",
    "....ohho.................",
    "...oowhoo................",
    "..owwwwwooo..............",
    ".owwkwwwopwo.............",
    "ooppwwwwwwooooooooo......",
    "opdpwwwwwwwwbbbbbbwoo....",
    "ooppwwwwwwwbbbbbbbbwwo...",
    ".ooowwwwwwbbbbbbbbbwwwo..",
    "....oowwwwwbbbbbbbwwwwwwo",
    ".....owwwwwwwbbbbwwwwwooo",
    ".....owwwwwwgwwwwwwwwo.bo",
    ".....ogwwwwggwwwwbggwo.ko",
    "......ooggggppggbbggo..oo",
    "......owwooppppoowwo.....",
    "......owwo.oooo.owwo.....",
    "......okko......okko.....",
    "....sssssssssssssssss....",
    "......sssssssssssss......",
    ".........................",
  ];

  /** Draws a crisp class-specific pixel-art cow portrait with equipped weapons, wings, and hat for Live cards and the Character panel. */
  function renderCowPortrait(portrait, role, size, snap, spriteState) {
    const key = COW_PORTRAIT_CLASSES[String(role || "").toLowerCase()] ? String(role).toLowerCase() : "default";
    const style = COW_PORTRAIT_CLASSES[key];
    const palette = Object.assign({}, COW_PORTRAIT_BASE, style.palette);
    const dir = Number(size?.j) || 0;
    const mirror = dir === 2;
    const side = dir === 1 || dir === 2;
    const grid = side
      ? (mirror ? COW_PORTRAIT_LEFT.map((row) => row.split("").reverse().join("")) : COW_PORTRAIT_LEFT)
      : COW_PORTRAIT_DOWN;
    const overlay = side ? style.left : style.down;
    const cw = 36;
    const ch = 34;
    const maxW = Math.max(24, Number(size?.width) || 46);
    const maxH = Math.max(24, Number(size?.height) || 46);
    const fit = Math.min(maxW / cw, maxH / ch, Number(size?.scale) || 2.5);
    const drawScale = Math.max(1, Math.round(fit * 2));
    const canvas = document.createElement("canvas");
    canvas.width = cw * drawScale;
    canvas.height = ch * drawScale;
    const ctx = canvas.getContext("2d");
    const eq = snap?.equipment && typeof snap.equipment === "object" ? snap.equipment : {};
    const cx = spriteState?.cx && typeof spriteState.cx === "object" ? spriteState.cx : {};
    const redraw = () => {
      if (!canvas.isConnected || operationsLiveTheme !== "cows") return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const sx = Math.round(canvas.width / 2);
      const bottomY = Math.round((ch - 2) * drawScale);
      const ox = Math.floor((cw - 25) / 2);
      const oy = 7;
      if (cx.wings || cx.back) {
        opsLiveDrawSpriteLayer(ctx, cx.wings || cx.back, sx, bottomY, drawScale, dir, redraw);
      }
      if (eq.offhand?.name) {
        const hx = side ? sx + (mirror ? -7 : 7) * drawScale : sx + 10 * drawScale;
        const hy = bottomY - 9 * drawScale;
        opsLiveDrawHeldWeapon(ctx, eq.offhand, hx, hy, Math.round(13 * drawScale), side ? (mirror ? 0.35 : -0.35) : 0.25, redraw);
      }
      for (let y = 0; y < grid.length; y += 1) {
        const line = grid[y];
        for (let x = 0; x < line.length; x += 1) {
          const color = palette[line[x]];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect((ox + x) * drawScale, (oy + y) * drawScale, drawScale, drawScale);
        }
      }
      for (const [x0, y0, pixels] of overlay) {
        for (let k = 0; k < pixels.length; k += 1) {
          const color = palette[pixels[k]];
          if (!color) continue;
          const px = mirror ? 24 - (x0 + k) : x0 + k;
          ctx.fillStyle = color;
          ctx.fillRect((ox + px) * drawScale, (oy + y0 + 1) * drawScale, drawScale, drawScale);
        }
      }
      if (cx.hat) {
        opsLiveDrawSpriteLayer(ctx, cx.hat, sx, bottomY - 12 * drawScale, drawScale, dir, redraw);
      }
      if (eq.mainhand?.name) {
        const hx = side ? sx + (mirror ? 8 : -8) * drawScale : sx - 10 * drawScale;
        const hy = bottomY - 9 * drawScale;
        opsLiveDrawHeldWeapon(ctx, eq.mainhand, hx, hy, Math.round(14 * drawScale), side ? (mirror ? -0.35 : 0.35) : -0.25, redraw);
      }
    };
    canvas.style.width = `${Math.round(cw * fit)}px`;
    canvas.style.height = `${Math.round(ch * fit)}px`;
    canvas.style.imageRendering = "pixelated";
    canvas.style.display = "block";
    canvas.style.margin = "auto";
    portrait.replaceChildren(canvas);
    redraw();
  }

  const liveAvatars = new Map();
  function liveKeptAvatar(id, look, make) {
    const key = JSON.stringify([operationsLiveTheme === "cows", look]);
    const kept = liveAvatars.get(id);
    if (kept && kept.key === key && !kept.node.querySelector(".caracal-party-portrait-fallback")) return kept.node;
    if (liveAvatars.size > 200) liveAvatars.clear();
    const node = make();
    liveAvatars.set(id, { key, node });
    return node;
  }
  function opsLiveAvatarNode(snap, size, cls) {
    const spriteState = snap.spriteState || readTileSprite(snap.box);
    const eqKey = operationsLiveTheme === "cows"
      ? [snap?.equipment?.mainhand?.name || "", snap?.equipment?.offhand?.name || ""]
      : null;
    return liveKeptAvatar(`${cls}:${snap.name}`, [spriteState, snap.role || "", eqKey, size], () => liveAvatarMake(snap, size, cls, spriteState));
  }
  function liveAvatarMake(snap, size, cls, spriteState) {
    const wrap = operationsMake("div", cls);
    const portrait = operationsMake("div", "caracal-party-portrait");
    if (operationsLiveTheme === "cows") {
      renderCowPortrait(portrait, snap?.role || spriteState?.ctype, size, snap, spriteState);
      wrap.appendChild(portrait);
      ensureSpriteRenderer().then(() => {
        if (portrait.isConnected && operationsLiveTheme === "cows") {
          renderCowPortrait(portrait, snap?.role || spriteState?.ctype, size, snap, spriteState);
        }
      }).catch(() => {});
      return wrap;
    }
    renderTileSprite(snap.box, portrait, spriteState, size);
    wrap.appendChild(portrait);
    if (spriteState?.skin || spriteState?.ctype) {
      ensureSpriteRenderer().then(() => {
        if (portrait.isConnected && operationsLiveTheme !== "cows") renderTileSprite(snap.box, portrait, spriteState, size);
      }).catch(() => {});
    }
    return wrap;
  }

  const opsSpectatorFrames = new Map();
  const opsSpectatorRelogs = new Set();
  const opsSpectatorPopups = [];
  const opsSpectatorBeams = [];
  let opsSpectatorSource = null;
  let opsSpectatorRafId = 0;
  let opsSpectatorCtxRef = { canvas: null, selected: null, snapshots: [] };

  function opsSpectatorIngest(msg) {
    const key = msg?.character || msg?.self?.name;
    if (!key) return;
    if (msg.gear) return operationsLiveGearShow(key, msg.gear);
    const prev = opsSpectatorFrames.get(key);
    if (prev && msg.sequence <= prev.sequence) return;
    if (msg.stopped) {
      opsSpectatorRelogs.add(key);
      operationsLiveGear.delete(key);
      return opsSpectatorFrames.delete(key);
    }
    if (!msg.self?.name) return;
    if (opsSpectatorRelogs.delete(key)) {
      const frame = document.querySelector(`.clive-hub-frame[data-hub-char="${CSS.escape(key)}"]`);
      try { frame?.contentWindow?.postMessage({ type: "caracal-hub-relogged" }, new URL(frame.src).origin); } catch (_) {}
    }
    msg._receivedAt = performance.now();
    opsSpectatorFrames.set(key, msg);
    if (Array.isArray(msg.events) && msg.events.length && prev) {
      msg.events.forEach((ev) => {
        if (ev && ev.heal > 0) opsLiveRecordHealEvent(ev.hid || msg.self.name, Number(ev.heal) || 0);
      });
    }
    if (opsSpectatorCtxRef.canvas?.isConnected && Array.isArray(msg.events) && msg.events.length && prev) {
      const entPos = new Map();
      entPos.set(msg.self.name, { x: msg.self.x, y: msg.self.y });
      (msg.entities || []).forEach((e) => {
        entPos.set(e.id, { x: e.x, y: e.y });
        if (e.name) entPos.set(e.name, { x: e.x, y: e.y });
      });
      const nowMs = performance.now();
      msg.events.forEach((ev) => {
        const tgt = entPos.get(ev.id);
        const src = entPos.get(ev.hid);
        if (tgt) {
          if (ev.heal > 0) {
            opsSpectatorPopups.push({ x: tgt.x + (Math.random() - 0.5) * 10, y: tgt.y - 26, text: `+${ev.heal}`, color: "#4ade80", crit: false, born: nowMs, life: 950, map: msg.self.map });
          } else if (ev.miss) {
            opsSpectatorPopups.push({ x: tgt.x, y: tgt.y - 26, text: "MISS", color: "#cbd5e1", crit: false, born: nowMs, life: 750, map: msg.self.map });
          } else if (ev.damage > 0) {
            opsSpectatorPopups.push({ x: tgt.x + (Math.random() - 0.5) * 12, y: tgt.y - 26, text: `-${ev.damage}`, color: ev.crit ? "#facc15" : "#ff4d4d", crit: Boolean(ev.crit), born: nowMs, life: 950, map: msg.self.map });
          }
          if (src && tgt) {
            opsSpectatorBeams.push({ x1: src.x, y1: src.y - 12, x2: tgt.x, y2: tgt.y - 10, color: ev.heal > 0 ? "#4ade80" : (ev.crit ? "#facc15" : "#ff6b6b"), born: nowMs, life: 220, map: msg.self.map });
          }
        }
      });
      if (opsSpectatorPopups.length > 60) opsSpectatorPopups.splice(0, opsSpectatorPopups.length - 60);
      if (opsSpectatorBeams.length > 40) opsSpectatorBeams.splice(0, opsSpectatorBeams.length - 40);
    }
  }

  /** Takes what the character on screen wears and carries from the live stream; the stored copy is up to 13 s old. Paints it at once, but not more than four times a second. */
  function operationsLiveGearShow(name, gear) {
    operationsLiveGear.set(name, gear);
    if (operationsLiveSidebarTab !== "character" || operationsLiveGearTimer) return;
    const wait = Math.max(0, operationsLiveLastRenderAt + 250 - Date.now());
    operationsLiveGearTimer = window.setTimeout(() => {
      operationsLiveGearTimer = null;
      const dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
      if (operationsLayoutMode !== "live" || !dashboard) return;
      dashboard.dataset.layoutKey = "";
      renderOperationsDashboard();
    }, wait);
  }

  const LEDGER_SVG = "http://www.w3.org/2000/svg";
  const ledgerUi = { character: "", open: new Set(), minor: new Set(), sort: "time", down: true, dust: opsReadStorage("caracal-ledger-dust", "") === "1", batch: opsReadStorage("caracal-ledger-batch", "1") === "1" };

  function ledgerNode(name, attributes, parent) {
    const node = document.createElementNS(LEDGER_SVG, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    parent?.append(node);
    return node;
  }

  /** A line of its own size for a card. Null when there is nothing to draw. */
  function ledgerSparkline(points) {
    if (points.length < 2) return null;
    const svg = ledgerNode("svg", { class: "clive-lg-spark", viewBox: "0 0 100 24", preserveAspectRatio: "none", "aria-hidden": "true" }), values = points.map((point) => point.value), low = Math.min(...values), high = Math.max(...values);
    const from = points[0].time, span = Math.max(1, points[points.length - 1].time - from), every = Math.max(1, Math.floor(points.length / 60));
    ledgerNode("polyline", { points: points.filter((point, i) => i % every === 0 || i === points.length - 1).map((point) => `${((point.time - from) / span * 100).toFixed(1)},${(22 - (point.value - low) / (high - low || 1) * 20).toFixed(1)}`).join(" ") }, svg);
    return svg;
  }

  /** Income above the middle line, spending below it, and the profit since the start as a line of its own scale. */
  function ledgerFlowChart(flow) {
    const card = operationsMake("div", "clive-lg-card clive-lg-flow"), head = operationsMake("div", "clive-lg-head");
    head.append(operationsMake("div", "clive-section-label", "Cashflow trend"), operationsMake("span", "clive-lg-key is-in", "Income"), operationsMake("span", "clive-lg-key is-out", "Expense"), operationsMake("span", "clive-lg-key is-net", "Net so far"));
    card.append(head);
    if (!flow?.income?.some((gold, i) => gold || flow.spending[i])) {
      card.append(operationsMake("div", "clive-pcard-ping", "Nothing recorded in this range yet."));
      return card;
    }
    const count = flow.income.length, most = Math.max(1, ...flow.income, ...flow.spending), width = 800, middle = 70, half = 60, step = width / count;
    const svg = ledgerNode("svg", { viewBox: `0 0 ${width} 140`, role: "img", "aria-label": "Income and spending over time", preserveAspectRatio: "none" });
    [10, 40, 100, 130].forEach((y) => ledgerNode("line", { x1: 0, x2: width, y1: y, y2: y, class: "grid" }, svg));
    ledgerNode("line", { x1: 0, x2: width, y1: middle, y2: middle, class: "axis" }, svg);
    const time = (index) => new Date(flow.from + index * flow.step), long = flow.step * count > 2 * 86400000;
    const label = (date) => long ? date.toLocaleDateString([], { month: "short", day: "numeric" }) : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    let sum = 0;
    const profit = flow.income.map((gold, i) => sum += gold - flow.spending[i]), low = Math.min(0, ...profit), high = Math.max(0, ...profit);
    flow.income.forEach((gold, i) => {
      const group = ledgerNode("g", {}, svg), out = flow.spending[i], x = i * step + step * 0.15, bar = step * 0.7;
      ledgerNode("title", {}, group).textContent = `${label(time(i))}: +${operationsFormatCompact(gold)} · -${operationsFormatCompact(out)}\nProfit so far: ${operationsFormatCompact(profit[i])}`;
      ledgerNode("rect", { x: i * step, y: 0, width: step, height: 140, class: "hover" }, group);
      if (gold) ledgerNode("rect", { x, width: bar, y: middle - gold / most * half, height: gold / most * half, class: "in" }, group);
      if (out) ledgerNode("rect", { x, width: bar, y: middle, height: out / most * half, class: "out" }, group);
    });
    ledgerNode("polyline", { class: "net", points: profit.map((gold, i) => `${((i + 0.5) * step).toFixed(1)},${(136 - (gold - low) / (high - low || 1) * 132).toFixed(1)}`).join(" ") }, svg);
    const axis = operationsMake("div", "clive-lg-axis");
    for (let i = 0; i <= 4; i++) axis.append(operationsMake("span", "", label(time(count * i / 4))));
    const plot = operationsMake("div", "clive-lg-plot"), scale = operationsMake("div", "clive-lg-scale");
    [1, .5, 0, -.5, -1].forEach((part) => scale.append(operationsMake("span", "", part ? (part < 0 ? "-" : "") + operationsFormatCompact(Math.abs(most * part)) : "0")));
    plot.append(scale, svg, axis);
    card.append(plot);
    return card;
  }

  function ledgerCard(title, value, tone, detail, extra) {
    const card = operationsMake("div", "clive-lg-card clive-lg-kpi"), sub = operationsMake("small", "", detail || "");
    card.append(operationsMake("span", "", title), operationsMake("strong", tone, value), sub);
    if (extra) card.append(extra);
    return card;
  }

  const LEDGER_COLORS = { in: ["#34d399", "#3b8fe0", "#8b5cf6", "#fbbf3b", "#a78bfa", "#84cc16", "#22d3ee"], out: ["#f87171", "#fb923c", "#4f9fe8", "#f5b02e", "#8b7cf6", "#c084fc", "#94a3b8"] };
  function ledgerBreakdown(title, totals, side) {
    const card = operationsMake("div", "clive-lg-card"), rows = Object.entries(totals).sort((a, b) => b[1] - a[1]), all = rows.reduce((sum, [, gold]) => sum + gold, 0);
    const head = operationsMake("div", "clive-lg-head");
    head.append(operationsMake("div", `clive-section-label ${side}`, `${title} (${side === "in" ? "+" : "-"}${operationsFormatCompact(all)})`));
    card.append(head);
    if (!rows.length) { card.append(operationsMake("div", "clive-pcard-ping", "No entries recorded in this range yet.")); return card; }
    const share = operationsMake("div", `clive-lg-share ${side}`);
    rows.slice(0, 8).forEach(([name, gold], i) => { const part = operationsMake("i"); part.style.width = `${gold / all * 100}%`; part.style.background = LEDGER_COLORS[side][i % 7]; part.title = `${name}: ${Math.round(gold / all * 100)}%`; share.append(part); });
    card.append(share);
    const small = rows.filter(([, gold]) => gold / all < 0.01), folded = small.length > 1, open = ledgerUi.minor.has(side);
    (folded && !open ? rows.filter((row) => !small.includes(row)) : rows).forEach(([name, gold]) => {
      const bar = operationsMake("button", "clive-lg-bar"), track = operationsMake("span", "clive-lg-track"), fill = operationsMake("i", side), part = gold / all * 100, amount = operationsMake("span", `clive-lg-amount ${side}`, `${side === "in" ? "+" : "-"}${operationsFormatCompact(gold)} `);
      bar.type = "button";
      fill.style.width = `${gold / rows[0][1] * 100}%`;
      bar.title = "Show these transactions";
      track.append(fill);
      amount.append(operationsMake("small", "", `(${part < 1 ? "<1" : Math.round(part)}%)`));
      bar.append(operationsMake("span", "clive-lg-name", name), track, amount);
      bar.addEventListener("click", () => {
        Object.assign(ledgerUi, { character: "" });
        operationsLiveLedgerTab = "transactions";
        operationsLiveLedgerTxFilter = side;
        operationsLiveLedgerCategory = name;
        operationsLiveLedgerSearch = "";
        operationsRequestLiveRender();
      });
      card.append(bar);
    });
    if (folded) {
      const more = operationsMake("button", "clive-lg-more", open ? "Hide the small ones ▴" : `+ ${small.length} minor categories (${operationsFormatCompact(small.reduce((sum, [, gold]) => sum + gold, 0))}) ▾`);
      more.type = "button";
      more.addEventListener("click", () => { if (!ledgerUi.minor.delete(side)) ledgerUi.minor.add(side); operationsRequestLiveRender(); });
      card.append(more);
    }
    return card;
  }

  function ledgerJobs(ledger, detail = false) {
    const card = operationsMake("div", "clive-lg-card"), jobs = (ledger?.jobs || []).filter((job) => ledger.income[job] || ledger.spending[job]);
    card.append(operationsMake("div", "clive-section-label", "Merchant jobs"));
    if (!jobs.length) card.append(operationsMake("div", "clive-pcard-ping", "No lucky slot searches or other jobs in this range."));
    for (const job of jobs) {
      const spent = ledger.spending[job] || 0, back = ledger.income[job] || 0, net = back - spent, most = Math.max(1, spent, back), row = operationsMake("div", "clive-lg-job"), bars = operationsMake("div", "clive-lg-jobbars");
      const percent = spent ? `${net >= 0 ? "+" : ""}${Math.round(net / spent * 100)}%` : "no costs";
      for (const [side, gold, text] of [["out", spent, "spent"], ["in", back, "back"]]) { const half = operationsMake("span"), bar = operationsMake("i", side); bar.style.width = `${gold / most * 100}%`; half.title = `${operationsFormatInteger(gold)} gold ${text}`; half.append(bar); bars.append(half); }
      row.append(operationsMake("b", "", job), bars, operationsMake("span", `clive-lg-badge ${net >= 0 ? "in" : "out"}`, `${net >= 0 ? "+" : "-"}${operationsFormatCompact(Math.abs(net))} · ${percent}`));
      if (detail) row.append(operationsMake("small", "", `Spent ${operationsFormatInteger(spent)} · came back ${operationsFormatInteger(back)}`));
      card.append(row);
    }
    return card;
  }

  const LEDGER_CLASS_ICONS = { warrior: "⚔️", priest: "✨", ranger: "🏹", rogue: "🗡️", mage: "🔮", paladin: "🛡️", merchant: "🏪" };
  const ledgerClassIcon = (name) => LEDGER_CLASS_ICONS[name === MERCHANT_NAME ? "merchant" : window.CARACAL_TEAM?.classes?.[name]] || "•";
  const ledgerSigned = (gold) => gold ? `${gold > 0 ? "+" : "-"}${operationsFormatCompact(Math.abs(gold))}` : "—";

  function ledgerCharacters(ledger, snapshots) {
    const card = operationsMake("div", "clive-lg-card"), table = operationsMake("div", "clive-lg-people");
    const label = operationsMake("div", "clive-section-label", "By character");
    label.title = "Carried gold moves with courier trips, banking and purchases. The last column is everything except loot.";
    ["Character", "Carried Gold", "Loot Gold", "Logged Net"].forEach((head) => table.append(operationsMake("small", "", head)));
    for (const snapshot of snapshots || []) {
      const carried = Number(snapshot.goldNumber), { loot = 0, net = 0 } = ledger?.characters?.[snapshot.name] || {};
      const who = operationsMake("b", "clive-lg-face", snapshot.name), face = window.caracalAvatar?.(snapshot.name, 24);
      who.prepend(face || operationsMake("span", "", ledgerClassIcon(snapshot.name)));
      table.append(who, operationsMake("span", "gold", Number.isFinite(carried) ? operationsFormatCompact(carried) : "—"), operationsMake("span", loot ? "in" : "", ledgerSigned(loot)), operationsMake("span", net > 0 ? "in" : net < 0 ? "out" : "", ledgerSigned(net)));
    }
    card.append(label, table);
    return card;
  }

  function ledgerMonths() {
    const months = Object.entries(operationsStoredObject(operationsStorageSnapshot?.entries, "CaracAL.LootLedger.v1")?.months || {}).sort((a, b) => b[0].localeCompare(a[0]));
    if (!months.length) return null;
    const card = operationsMake("div", "clive-lg-card"), line = operationsMake("div", "clive-lg-months");
    card.append(operationsMake("div", "clive-section-label", "Looted gold by month"), line);
    months.slice(0, 12).forEach(([month, data]) => { const item = operationsMake("span", "", `${month} `); item.append(operationsMake("b", "in", `+${operationsFormatCompact(Math.round(Number(data?.gold) || 0))}`)); line.append(item); });
    return card;
  }

  const ledgerItemText = (row) => row.item ? `${row.q > 1 ? `${operationsFormatInteger(row.q)} × ` : ""}${window.G?.items?.[row.item]?.name || row.item}${row.level ? ` +${row.level}` : ""}${row.partner ? ` · ${row.partner}` : ""}`
    : row.partner || (row.category === "Loot Gold" ? `${operationsFormatInteger(row.q)} chest${row.q === 1 ? "" : "s"}` : row.category);

  /** The lines that pass every filter of the Transactions tab. */
  function ledgerFiltered(rows, { side, category, character, dust, search }) {
    const wanted = String(search || "").trim().toLowerCase();
    return rows.filter((row) => (side === "all" || (side === "in") === !!row.income) && (!category || row.category === category) && (!character || row.name === character) && (!dust || row.gold >= 1000) &&
      (!wanted || `${row.name} ${row.category} ${ledgerItemText(row)}`.toLowerCase().includes(wanted)));
  }
  const LEDGER_DOTS = { warrior: "#fbbf3b", ranger: "#6ee787", priest: "#f472b6", mage: "#b17bff", rogue: "#fb923c", merchant: "#4f8ff7" };
  const ledgerDot = (name) => LEDGER_DOTS[name === MERCHANT_NAME ? "merchant" : window.CARACAL_TEAM?.classes?.[name]] || "#cbd5e1";

  /** Three or more sales of one character within five seconds of each other become one line that can be opened. */
  function ledgerBatches(rows) {
    const out = [];
    for (let i = 0; i < rows.length;) {
      const first = rows[i], sold = (row) => row.income && / Sold$/.test(row.category) && row.name === first.name;
      let end = i;
      while (sold(first) && end + 1 < rows.length && sold(rows[end + 1]) && Math.abs(rows[end].last - rows[end + 1].last) <= 5000) end++;
      if (end - i >= 2) out.push({ batch: rows.slice(i, end + 1), key: `${first.name}|${first.last}`, name: first.name, last: first.last, income: true, category: "Vendor batch", gold: rows.slice(i, end + 1).reduce((sum, row) => sum + row.gold, 0) });
      else for (let k = i; k <= end; k++) out.push(rows[k]);
      i = end + 1;
    }
    return out;
  }

  /** The account's gold as it was last noted before a time. */
  function ledgerBalanceAt(history, time) {
    let low = 0, high = history.length;
    while (low < high) { const middle = low + high >> 1; if (history[middle].time <= time) low = middle + 1; else high = middle; }
    return low ? history[low - 1].value : null;
  }

  function ledgerCsv(rows) {
    const cell = (value) => { const text = String(value ?? ""), safe = /^[=+@-]/.test(text) && !/^-?\d+$/.test(text) ? `'${text}` : text; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
    return ["time,character,type,category,item,level,quantity,partner,gold", ...rows.map((row) => [new Date(row.last).toISOString(), row.name, row.income ? "income" : "spending", row.category, row.item ? window.G?.items?.[row.item]?.name || row.item : "", row.level || "", row.q, row.partner, row.income ? row.gold : -row.gold].map(cell).join(","))].join("\r\n");
  }

  const ledgerFilters = () => ({ side: operationsLiveLedgerTxFilter, category: operationsLiveLedgerCategory, character: ledgerUi.character, dust: ledgerUi.dust, search: operationsLiveLedgerSearch });

  /** Fills the list and the line above it from the filters as they are now. Typing calls it on the page itself, a refresh on the new parts. */
  function ledgerFill(list, strip) {
    const ledger = operationsLiveLedger.data, rows = ledgerFiltered(ledger?.rows || [], ledgerFilters()), sum = (income) => rows.reduce((total, row) => total + (!!row.income === income ? row.gold : 0), 0), income = sum(true), spending = sum(false);
    const loaded = ledger?.rows?.length || 0;
    const part = (label, text, tone) => { const node = operationsMake("span", "", label); node.append(operationsMake("b", tone, text)); return node; }, net = income - spending;
    strip.replaceChildren(part("Showing ", operationsFormatInteger(rows.length), ""), part((ledger?.count || 0) > loaded ? `of the newest ${operationsFormatInteger(loaded)} entries · Income: ` : "entries · Income: ", `+${operationsFormatCompact(income)}`, "in"), part("· Spending: ", `-${operationsFormatCompact(spending)}`, "out"), part("· Filtered Net: ", ledgerSigned(net), net >= 0 ? "in" : "out"));
    list.replaceChildren();
    if (!rows.length) return void list.append(operationsMake("div", "clive-pcard-ping clive-lg-none", ledger ? "No gold transactions match this filter in the selected range." : "Reading the ledger..."));
    const byTime = ledgerUi.sort === "time", sorted = rows.slice().sort((a, b) => (byTime ? a.last - b.last : a.gold - b.gold) * (ledgerUi.down ? -1 : 1)), shown = (byTime && ledgerUi.batch ? ledgerBatches(sorted) : sorted).slice(0, 250);
    const history = operationsGoldBalanceHistory(operationsLiveLedger.snapshots || [], 0, "accountGold") || [], today = new Date().toDateString();
    let day = "";
    const line = (row, inside) => {
      const node = operationsMake(row.batch ? "button" : "div", `clive-lg-row${inside ? " is-inside" : ""}${row.batch ? " is-batch" : ""}`), icon = operationsMake("span", "clive-lg-icon"), side = row.income ? "in" : "out", balance = inside ? null : ledgerBalanceAt(history, row.last);
      const who = operationsMake("b", "", inside ? "" : row.name);
      if (!inside) who.style.setProperty("--who", ledgerDot(row.name));
      if (row.item) operationsRenderCatalogIcon(icon, row.item);
      else icon.textContent = row.batch ? ledgerUi.open.has(row.key) ? "▾" : "▸" : row.category === "Loot Gold" ? "🧰" : "";
      const text = row.batch ? `${[...new Set(row.batch.map((entry) => window.G?.items?.[entry.item]?.name || entry.item))].slice(0, 4).join(", ")}` : ledgerItemText(row), what = operationsMake("span", "clive-lg-what", text);
      what.title = text;
      node.append(operationsMake("time", "", new Date(row.last).toLocaleTimeString([], { hour12: false })), who, operationsMake("span", `clive-lg-badge ${row.batch ? "batch" : side}`, row.batch ? `Vendor Batch · ${row.batch.length} items` : row.category), icon, what, operationsMake("strong", side, `${row.income ? "+" : "-"}${operationsFormatInteger(row.gold)}`), operationsMake("small", "", balance === null ? "" : operationsFormatCompact(balance)));
      if (row.batch) {
        node.type = "button";
        node.dataset.batch = row.key;
      }
      return node;
    };
    for (const row of shown) {
      const date = new Date(row.last), name = date.toDateString();
      if (byTime && name !== day) list.append(operationsMake("div", "clive-lg-day", `${name === today ? "Today — " : ""}${date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}`));
      day = name;
      list.append(line(row));
      if (row.batch && ledgerUi.open.has(row.key)) row.batch.forEach((entry) => list.append(line(entry, true)));
    }
    if (rows.length > 250) list.append(operationsMake("div", "clive-pcard-ping clive-lg-none", "The first 250 are shown. The export holds all that match."));
  }

  function ledgerTransactions(body, ledger) {
    const chips = operationsMake("div", "clive-lg-tools"), tools = operationsMake("div", "clive-lg-tools"), strip = operationsMake("div", "clive-lg-strip"), list = operationsMake("div", "clive-ledger-rows clive-lg-list"), again = () => operationsRequestLiveRender();
    const chip = (parent, label, active, pick) => { const button = operationsMake("button", `clive-range-btn${active ? " is-active" : ""}`, label); button.type = "button"; button.setAttribute("aria-pressed", String(active)); button.addEventListener("click", () => { pick(); again(); }); parent.append(button); return button; };
    const field = (label, ...children) => { const node = operationsMake("div", "clive-lg-field"); node.append(operationsMake("small", "", label), ...children); return node; }, seg = operationsMake("div", "clive-lg-seg"), people = operationsMake("div", "clive-lg-tools");
    [["all", "All"], ["in", "Income"], ["out", "Spending"]].forEach(([id, label]) => chip(seg, label, operationsLiveLedgerTxFilter === id, () => { operationsLiveLedgerTxFilter = id; }));
    chip(people, "All", !ledgerUi.character, () => { ledgerUi.character = ""; });
    Object.keys(ledger?.characters || {}).sort().forEach((name) => chip(people, name, ledgerUi.character === name, () => { ledgerUi.character = name; }));
    const category = operationsMake("select"), search = operationsMake("input");
    category.setAttribute("aria-label", "Category");
    [...new Set(["", operationsLiveLedgerCategory, ...Object.keys({ ...ledger?.income, ...ledger?.spending }).sort()])].forEach((name) => { const option = Object.assign(operationsMake("option", "", name || "All categories"), { value: name }); if (name === operationsLiveLedgerCategory) option.setAttribute("selected", ""); category.append(option); });
    category.addEventListener("change", () => { operationsLiveLedgerCategory = category.value; category.blur(); again(); });
    Object.assign(search, { type: "search", placeholder: "Search items, players...", value: operationsLiveLedgerSearch });
    search.addEventListener("input", () => {
      operationsLiveLedgerSearch = search.value;
      const page = search.closest(".clive-modal-body");
      ledgerFill(page.querySelector(".clive-ledger-rows"), page.querySelector(".clive-lg-strip"));
    });
    chips.append(field("Type", seg), field("Character", people), field("Category", category), search);
    const toggle = (...values) => { const button = chip(...values), knob = operationsMake("i"); button.className = `clive-lg-switch${values[2] ? " is-active" : ""}`; button.prepend(knob); };
    toggle(tools, "Hide < 1k dust", ledgerUi.dust, () => { ledgerUi.dust = !ledgerUi.dust; opsWriteStorage("caracal-ledger-dust", ledgerUi.dust ? "1" : "0"); });
    toggle(tools, "Group burst sales", ledgerUi.batch, () => { ledgerUi.batch = !ledgerUi.batch; opsWriteStorage("caracal-ledger-batch", ledgerUi.batch ? "1" : "0"); });
    const save = operationsMake("button", "clive-range-btn clive-lg-save", "⬇ Export CSV");
    save.type = "button";
    save.addEventListener("click", () => {
      const link = operationsMake("a"), url = URL.createObjectURL(new Blob(["\ufeff", ledgerCsv(ledgerFiltered(operationsLiveLedger.data?.rows || [], ledgerFilters()))], { type: "text/csv" }));
      Object.assign(link, { href: url, download: `caracal-ledger-${new Date().toISOString().slice(0, 10)}.csv` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    tools.append(save);
    const heads = operationsMake("div", "clive-lg-row clive-lg-heads");
    const head = (label, key) => { const button = operationsMake("button", "", `${label}${ledgerUi.sort === key ? ledgerUi.down ? " ▾" : " ▴" : ""}`); button.type = "button"; button.title = "Sort"; button.addEventListener("click", () => { ledgerUi.down = ledgerUi.sort === key ? !ledgerUi.down : true; ledgerUi.sort = key; again(); }); return button; };
    const balance = operationsMake("small", "", "Balance");
    balance.title = "Gold of the whole account, as it was last noted before that moment";
    heads.append(head("Time", "time"), operationsMake("span", "", "Character"), operationsMake("span", "", "Category"), operationsMake("span"), operationsMake("span", "", "Item / details"), head("Amount", "gold"), balance);
    list.addEventListener("click", (event) => { const batch = event.target.closest("[data-batch]")?.dataset.batch; if (!batch) return; if (!ledgerUi.open.delete(batch)) ledgerUi.open.add(batch); again(); });
    ledgerFill(list, strip);
    const card = operationsMake("div", "clive-lg-card clive-lg-filter"), table = operationsMake("div", "clive-lg-tablebox");
    card.append(chips, tools);
    table.append(heads, list);
    body.append(card, strip, table);
  }

  function ledgerOverview(body, ledger, snapshots, range, history) {
    const sum = (side) => Object.values(side || {}).reduce((total, gold) => total + gold, 0), income = sum(ledger?.income), spending = sum(ledger?.spending), account = operationsAccountGold(snapshots), first = history[0], last = history[history.length - 1];
    const change = history.length > 1 ? last.value - first.value : null, hours = change === null ? 0 : (last.time - first.time) / 3600000, top = Object.entries(ledger?.spending || {}).sort((a, b) => b[1] - a[1])[0];
    const cards = operationsMake("div", "clive-lg-kpis"), pair = (...children) => { const row = operationsMake("div", "clive-lg-pair"); row.append(...children); return row; };
    cards.append(ledgerCard("Account gold", account.total === null ? "—" : operationsFormatCompact(account.total), "gold", account.total === null ? "" : `Bank ${operationsFormatCompact(account.bankGold)} · carried ${operationsFormatCompact(account.carried)}`),
      ledgerCard(`Net change (${range})`, change === null ? "—" : ledgerSigned(change), change === null ? "" : change >= 0 ? "in" : "out", hours >= 0.25 ? `${ledgerSigned(Math.round(change / hours))} / hr` : "", ledgerSparkline(history)),
      ledgerCard("Income tracked", `+${operationsFormatCompact(income)}`, "in", income ? `${Math.max(0, Math.round((income - spending) / income * 100))}% retention` : ""),
      ledgerCard("Spending tracked", `-${operationsFormatCompact(spending)}`, "out", top ? `Top: ${top[0]} (${Math.round(top[1] / spending * 100)}%)` : ""));
    body.append(cards, ledgerFlowChart(ledger?.flow), pair(ledgerBreakdown("Income", ledger?.income || {}, "in"), ledgerBreakdown("Expense", ledger?.spending || {}, "out")), pair(ledgerJobs(ledger), ledgerCharacters(ledger, snapshots)));
    const months = ledgerMonths();
    if (months) body.append(months);
  }

  function ledgerJobsPage(body, ledger) {
    const jobs = (ledger?.jobs || []).filter((job) => ledger.income[job] || ledger.spending[job]), sum = (side) => jobs.reduce((total, job) => total + (ledger[side][job] || 0), 0), spent = sum("spending"), back = sum("income"), cards = operationsMake("div", "clive-lg-kpis");
    cards.append(ledgerCard("Spent on jobs", `-${operationsFormatCompact(spent)}`, "out", ""), ledgerCard("Came back", `+${operationsFormatCompact(back)}`, "in", ""), ledgerCard("Result", ledgerSigned(back - spent), back >= spent ? "in" : "out", spent ? `${Math.round((back - spent) / spent * 100)}% return` : ""));
    body.append(cards, ledgerJobs(ledger, true), operationsMake("div", "clive-pcard-ping", "Only gold that came in while a job ran counts. Pieces that are kept or worn show as spending."));
  }

  /** Asks the server for the ledger of a time range. It is the server that keeps it, so nothing scrolls away. */
  async function operationsLoadLedger(range, since) {
    const ledger = operationsLiveLedger;
    if (ledger.asking || (ledger.range === range && Date.now() - ledger.askedAt < 5000)) return;
    ledger.asking = true;
    ledger.askedAt = Date.now();
    try {
      const { response, payload } = await operationsFetchJsonDeadline(`${OPERATIONS_STATS_ENDPOINT}?ledger=${since}`, { cache: "no-store", credentials: "same-origin" });
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || "The ledger could not be read");
      Object.assign(ledger, { range, data: payload });
    } catch (error) { console.warn("Ledger:", error?.message || error); }
    ledger.asking = false;
    if (operationsLiveLedgerModalOpen) operationsRequestLiveRender();
  }

  function opsSpectatorReset() {
    operationsLiveGear.clear();
    opsSpectatorFrames.clear();
    opsSpectatorPopups.length = opsSpectatorBeams.length = 0;
  }

  let opsSpectatorView = "";
  function opsSpectatorEnsureStream(view = opsSpectatorView) {
    if (document.hidden || spectatorSuspended || typeof EventSource === "undefined") return;
    const changedView = opsSpectatorSource && view !== opsSpectatorView;
    if (opsSpectatorSource && !changedView) return;
    opsSpectatorView = view;
    operationsLiveGear.clear();
    try {
      opsSpectatorSource?.close();
      const source = new EventSource(`/pi-monitor/spectator/stream?view=${encodeURIComponent(view || "")}`);
      opsSpectatorSource = source;
      let opened = changedView;
      source.onopen = () => { if (source === opsSpectatorSource && !opened) opsSpectatorReset(); opened = false; };
      source.onmessage = (ev) => {
        if (source !== opsSpectatorSource) return;
        try { opsSpectatorIngest(JSON.parse(ev.data)); } catch (_) {}
      };
      /** The browser reconnects by itself, except after a refused request: then the next refresh starts anew. */
      source.onerror = () => {
        if (source === opsSpectatorSource && source.readyState === EventSource.CLOSED) opsSpectatorDisconnect();
      };
    } catch (_) {
      opsSpectatorSource = null;
    }
  }

  function opsSpectatorDisconnect() {
    opsSpectatorSource?.close();
    opsSpectatorSource = null;
    opsSpectatorReset();
  }

  let spectatorParkTimer = null;
  let spectatorSuspended = false;
  function releaseSpectatorViews() {
    clearTimeout(spectatorParkTimer);
    spectatorParkTimer = null;
    document.querySelectorAll(".clive-hub-frame, iframe.caracal-hub-minimap").forEach(frame => frame.remove());
    operationsLiveHubLoadedChars.clear();
  }

  function suspendSpectators(immediate = false) {
    if (!spectatorSuspended) {
      spectatorSuspended = true;
      opsSpectatorDisconnect();
      clearTimeout(operationsLiveHubWarmTimer);
      operationsLiveHubWarmTimer = null;
      document.querySelectorAll(".clive-hub-frame.is-active").forEach(frame => {
        frame.dataset.hubActive = "0";
        frame.contentWindow?.postMessage({ type: "caracal-hub-active", active: false }, new URL(frame.src).origin);
      });
      spectatorParkTimer = window.setTimeout(releaseSpectatorViews, 12000);
    }
    if (immediate) releaseSpectatorViews();
  }

  function resumeSpectators() {
    if (document.hidden || !spectatorSuspended) return;
    spectatorSuspended = false;
    operationsRefreshAuthState();
    clearTimeout(spectatorParkTimer);
    spectatorParkTimer = null;
    operationsLiveForceRender = true;
    renderOperationsDashboard();
    renderHubMinimapViews();
    refreshCharacterControls();
    refreshOperationsStorage();
    operationsLoadActivity();
    operationsLoadStats();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspendSpectators();
    else resumeSpectators();
  });
  document.addEventListener("freeze", () => suspendSpectators(true));
  document.addEventListener("resume", resumeSpectators);
  window.addEventListener("pagehide", () => suspendSpectators(true));
  window.addEventListener("pageshow", resumeSpectators);

  function opsSpectatorInterpPos(e, nowPerf, receivedAt) {
    let x = Number(e.x) || 0;
    let y = Number(e.y) || 0;
    if (e.moving && Number.isFinite(e.goingX) && Number.isFinite(e.goingY) && Number(e.speed) > 0) {
      const dt = Math.max(0, Math.min(0.6, (nowPerf - (receivedAt || nowPerf)) / 1000));
      const dx = e.goingX - x;
      const dy = e.goingY - y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.5) {
        const step = Math.min(dist, Number(e.speed) * dt);
        x += (dx / dist) * step;
        y += (dy / dist) * step;
      }
    }
    return { x, y };
  }

  function opsLiveDrawWorldCanvas(canvas, selected, snapshots) {
    if (!canvas) return;
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const isNight = operationsLiveTheme === "night";
    const isMoo = operationsLiveTheme === "moo";
    const accent = liveAccent();
    ctx.fillStyle = isNight ? "#09111f" : "#111512";
    ctx.fillRect(0, 0, w, h);

    const nowPerf = performance.now();
    const selFrame = selected ? opsSpectatorFrames.get(selected.name) : null;
    const selPos = selFrame ? opsSpectatorInterpPos(selFrame.self, nowPerf, selFrame._receivedAt) : null;
    const cx = selPos ? selPos.x : opsParseNum(operationsFirstShared(selected?.shared, ["x", "real_x"]), 0);
    const cy = selPos ? selPos.y : opsParseNum(operationsFirstShared(selected?.shared, ["y", "real_y"]), 0);
    const map = String(selFrame?.self?.map || operationsFirstShared(selected?.shared, ["map", "instance"]) || "main");
    const zoom = 2;
    const centerX = operationsLiveSidebarCollapsed ? w * 0.5 : (w - 332) * 0.56;
    const centerY = h * 0.5;
    const toScreenX = (wx) => centerX + (wx - cx) * zoom;
    const toScreenY = (wy) => centerY + (wy - cy) * zoom;

    const geo = window.G?.geometry?.[map];
    if (geo && Array.isArray(geo.tiles)) {
      const cacheKey = `${map}:${opsLiveTilesetCache.size}`;
      const mapCache = window.__caracalLiveMapCache || (window.__caracalLiveMapCache = new Map());
      let cached = mapCache.get(map);
      if (cached && cached.loadedCount < Array.from(opsLiveTilesetCache.values()).filter((e) => e.loaded).length) {
        cached = null;
      }
      if (!cached && Number.isFinite(geo.min_x) && Number.isFinite(geo.max_x) && Number.isFinite(geo.min_y) && Number.isFinite(geo.max_y)) {
        const mw = Math.min(4096, Math.max(256, geo.max_x - geo.min_x));
        const mh = Math.min(4096, Math.max(256, geo.max_y - geo.min_y));
        const off = document.createElement("canvas");
        off.width = mw; off.height = mh;
        const octx = off.getContext("2d");
        if (octx) {
          octx.imageSmoothingEnabled = false;
          const offX = (wx) => wx - geo.min_x;
          const offY = (wy) => wy - geo.min_y;
          if (geo.default !== undefined && geo.default !== null && geo.tiles[geo.default]) {
            const def = geo.tiles[geo.default];
            const img = opsLiveLoadTileset(def[0], opsLiveScheduleMapRedraw);
            if (img) {
              const sw = def[3] || 16, sh = def[4] || sw;
              for (let py = 0; py < mh; py += sh) {
                for (let px = 0; px < mw; px += sw) {
                  octx.drawImage(img, def[1], def[2], sw, sh, px, py, sw, sh);
                }
              }
            }
          }
          if (Array.isArray(geo.placements)) {
            geo.placements.forEach((entry) => opsLiveDrawTile(octx, geo.tiles, entry, offX, offY, 1, mw, mh, opsLiveScheduleMapRedraw));
          }
          if (Array.isArray(geo.groups)) {
            geo.groups.forEach((layer) => {
              if (Array.isArray(layer)) {
                layer.forEach((entry) => opsLiveDrawTile(octx, geo.tiles, entry, offX, offY, 1, mw, mh, opsLiveScheduleMapRedraw));
              }
            });
          }
          const loadedCount = Array.from(opsLiveTilesetCache.values()).filter((e) => e.loaded).length;
          cached = { canvas: off, minX: geo.min_x, minY: geo.min_y, loadedCount };
          mapCache.set(map, cached);
        }
      }
      if (cached) {
        ctx.drawImage(cached.canvas, Math.round(toScreenX(cached.minX)), Math.round(toScreenY(cached.minY)), cached.canvas.width * zoom, cached.canvas.height * zoom);
      }
      if (isNight) {
        ctx.fillStyle = "rgba(8, 18, 38, 0.24)";
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ensureSpriteRenderer().then(() => opsLiveScheduleMapRedraw()).catch(() => {});
      const gridStep = 48;
      const ox = ((-cx * 0.55) % gridStep + gridStep) % gridStep;
      const oy = ((-cy * 0.55) % gridStep + gridStep) % gridStep;
      ctx.strokeStyle = isNight ? "rgba(89,194,255,0.08)" : "rgba(223,255,79,0.06)";
      ctx.lineWidth = 1;
      for (let x = ox; x < w; x += gridStep) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = oy; y < h; y += gridStep) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    }

    const partyNames = new Set(snapshots.map((s) => s.name));
    const drawnMonsters = new Set();
    const drawnPlayers = new Set();
    const targetedIds = new Set();
    snapshots.forEach((s) => {
      const sp = opsSpectatorFrames.get(s.name);
      if (sp?.self?.target) targetedIds.add(String(sp.self.target));
      const t = s.shared?.dashboard?.target;
      if (t?.id) targetedIds.add(String(t.id));
    });
    const drawMonsterEntity = (m, mx, my) => {
      const mSkin = m.skin || m.mtype || m.type || window.G?.monsters?.[String(m.name || "").toLowerCase()]?.skin || String(m.name || "").toLowerCase();
      const drew = opsLiveDrawSpriteSkin(ctx, mSkin, mx, my, zoom, opsLiveScheduleMapRedraw);
      if (!drew) {
        ctx.fillStyle = "#dc2626";
        ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fill();
      }
      const isTargeted = targetedIds.has(String(m.id)) || (m.target && partyNames.has(String(m.target)));
      if (Number.isFinite(Number(m.hp)) && Number.isFinite(Number(m.maxHp)) && Number(m.maxHp) > 0 && (isTargeted || Number(m.hp) < Number(m.maxHp))) {
        const pct = Math.max(0, Math.min(1, Number(m.hp) / Number(m.maxHp)));
        ctx.fillStyle = "rgba(0,0,0,0.85)";
        ctx.fillRect(mx - 16, my - 38, 32, 5);
        ctx.fillStyle = isMoo ? "#ff4769" : "#ef4444";
        ctx.fillRect(mx - 15, my - 37, 30 * pct, 3);
      }
      if (m.name && Math.hypot(mx - centerX, my - centerY) < 220) {
        ctx.font = isMoo ? "700 9px 'Inpin Hongmengti', Helvetica, Arial, sans-serif" : "700 9px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(0,0,0,0.85)";
        ctx.fillText(m.level ? `Lv.${m.level} ${m.name}` : m.name, mx + 1, my - 41);
        ctx.fillStyle = "#fca5a5";
        ctx.fillText(m.level ? `Lv.${m.level} ${m.name}` : m.name, mx, my - 42);
      }
    };
    const drawPlayerEntity = (p, px, py) => {
      const role = String(p.ctype || "").toLowerCase();
      const pSkin = p.skin || defaultSpriteForClass(role);
      const drew = opsLiveDrawCharacter(ctx, pSkin, p.cx, px, py, zoom, opsLiveFacingRow(p), opsLiveScheduleMapRedraw);
      if (!drew) {
        ctx.fillStyle = "#60a5fa";
        ctx.beginPath(); ctx.arc(px, py - 8, 7, 0, Math.PI * 2); ctx.fill();
      }
      if (Number.isFinite(Number(p.hp)) && Number.isFinite(Number(p.maxHp)) && Number(p.maxHp) > 0) {
        const pct = Math.max(0, Math.min(1, Number(p.hp) / Number(p.maxHp)));
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(px - 16, py - 48, 32, 4);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(px - 15, py - 47, 30 * pct, 2);
      }
      ctx.font = isMoo ? "800 10px 'Inpin Hongmengti', Helvetica, Arial, sans-serif" : "700 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0,0,0,0.9)";
      ctx.fillText(p.name, px + 1, py - 52);
      ctx.fillStyle = role.includes("warrior") ? "#ff9b54" : role.includes("priest") ? "#ff6ec7" : role.includes("ranger") ? "#65e88e" : role.includes("rogue") ? "#4ade80" : role.includes("mage") ? "#67b7ff" : "#93c5fd";
      ctx.fillText(p.name, px, py - 53);
    };
    if (selFrame && Array.isArray(selFrame.entities)) {
      selFrame.entities.forEach((e) => {
        if (!e || e.dead) return;
        const pos = opsSpectatorInterpPos(e, nowPerf, selFrame._receivedAt);
        const sxE = toScreenX(pos.x);
        const syE = toScreenY(pos.y);
        if (sxE < -80 || sxE > w + 80 || syE < -80 || syE > h + 80) return;
        if (e.kind === "monster") {
          drawnMonsters.add(e.id);
          drawMonsterEntity(e, sxE, syE);
        } else if (e.kind === "player" && !partyNames.has(e.name)) {
          drawnPlayers.add(e.name);
          drawPlayerEntity(e, sxE, syE);
        }
      });
    } else {
      snapshots.forEach((snap) => {
        const nb = snap.shared?.dashboard?.nearby;
        if (!nb || typeof nb !== "object") return;
        (Array.isArray(nb.monsters) ? nb.monsters : []).forEach((m) => {
          if (!m || drawnMonsters.has(m.id) || m.alive === false) return;
          if (map && m.map && m.map !== map) return;
          if (!Number.isFinite(Number(m.x)) || !Number.isFinite(Number(m.y))) return;
          drawnMonsters.add(m.id);
          const mx = toScreenX(Number(m.x));
          const my = toScreenY(Number(m.y));
          if (mx < -60 || mx > w + 60 || my < -60 || my > h + 60) return;
          drawMonsterEntity(m, mx, my);
        });
        (Array.isArray(nb.players) ? nb.players : []).forEach((p) => {
          if (!p || !p.name || partyNames.has(p.name) || drawnPlayers.has(p.name)) return;
          if (map && p.map && p.map !== map) return;
          if (!Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) return;
          drawnPlayers.add(p.name);
          const px = toScreenX(Number(p.x));
          const py = toScreenY(Number(p.y));
          if (px < -60 || px > w + 60 || py < -60 || py > h + 60) return;
          drawPlayerEntity(p, px, py);
        });
      });
    }

    for (let i = opsSpectatorBeams.length - 1; i >= 0; i -= 1) {
      const b = opsSpectatorBeams[i];
      const age = nowPerf - b.born;
      if (age >= b.life) { opsSpectatorBeams.splice(i, 1); continue; }
      if (b.map && map && b.map !== map) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / b.life);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(toScreenX(b.x1), toScreenY(b.y1));
      ctx.lineTo(toScreenX(b.x2), toScreenY(b.y2));
      ctx.stroke();
      ctx.restore();
    }

    const pendingNameplates = [];
    snapshots.forEach((snap) => {
      const spFrame = opsSpectatorFrames.get(snap.name);
      const spSelf = spFrame?.self;
      const spPos = spSelf ? opsSpectatorInterpPos(spSelf, nowPerf, spFrame._receivedAt) : null;
      const sMap = String(spSelf?.map || operationsFirstShared(snap.shared, ["map", "instance"]) || "");
      const px = spPos ? spPos.x : opsParseNum(operationsFirstShared(snap.shared, ["x", "real_x"]), cx);
      const py = spPos ? spPos.y : opsParseNum(operationsFirstShared(snap.shared, ["y", "real_y"]), cy);
      if (map && sMap && sMap !== map) return;
      const sx = toScreenX(px);
      const sy = toScreenY(py);
      const isSel = selected && snap.name === selected.name;

      if (!selFrame) {
        const tgt = snap.shared?.dashboard?.target;
        if (tgt && Number.isFinite(Number(tgt.x)) && Number.isFinite(Number(tgt.y))) {
          const tx = toScreenX(Number(tgt.x));
          const ty = toScreenY(Number(tgt.y));
          ctx.strokeStyle = "rgba(239,68,68,0.65)";
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
          const mSkin = tgt.mtype || window.G?.monsters?.[String(tgt.name || snap.target || "").toLowerCase()]?.skin || String(tgt.name || snap.target || "").toLowerCase();
          const drewMonster = opsLiveDrawSpriteSkin(ctx, mSkin, tx, ty, zoom, opsLiveScheduleMapRedraw);
          if (!drewMonster) {
            ctx.fillStyle = "#ef4444";
            ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5; ctx.stroke();
          }
        }
      }

      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, isSel ? 18 : 13, isSel ? 10 : 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.fill();
      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.strokeStyle = isSel ? accent : "rgba(255,255,255,0.7)";
      ctx.stroke();

      const role = String(snap.role || "").toLowerCase();
      const spriteState = snap.spriteState || readTileSprite(snap.box);
      const charSkin = spSelf?.skin || spriteState?.skin || defaultSpriteForClass(role);
      const charCx = spSelf?.cx || spriteState?.cx || {};
      const dirRow = opsLiveFacingRow(spSelf);
      const eq = snap.equipment || snap.shared?.dashboard?.equipment || {};
      const isFighting = Boolean(spSelf?.target || snap.target);
      const swing = isFighting ? Math.sin(nowPerf * 0.012) * 0.28 : 0;
      const drewChar = opsLiveDrawCharacter(ctx, charSkin, charCx, sx, sy, zoom, dirRow, opsLiveScheduleMapRedraw);
      if (eq.offhand) opsLiveDrawHeldWeapon(ctx, eq.offhand, sx + 12 * zoom * 0.85, sy - 11 * zoom * 0.85, 24, 0.25 - swing * 0.4, opsLiveScheduleMapRedraw);
      if (eq.mainhand) opsLiveDrawHeldWeapon(ctx, eq.mainhand, sx - 12 * zoom * 0.85, sy - 12 * zoom * 0.85, 26, -0.35 + swing, opsLiveScheduleMapRedraw);
      if (!drewChar) {
        const roleColor = role.includes("warrior") ? "#ef4444" : role.includes("priest") ? "#facc15" : role.includes("ranger") ? "#22c55e" : role.includes("merchant") ? "#f59e0b" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(sx, sy - 10, 9, 0, Math.PI * 2);
        ctx.fillStyle = roleColor;
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = "#000"; ctx.stroke();
      }

      pendingNameplates.push({ snap, role, sx, sy, isSel });
    });

    pendingNameplates.forEach(({ snap, role, sx, sy, isSel }) => {

      const hpPct = Math.max(0, Math.min(1, opsParseNum(snap.healthProgress?.percent, 100) / 100));
      if (operationsLiveTheme === "moo") {
        const classFill = mooColors[role] || accent;
        ctx.font = "11px 'Inpin Hongmengti', Helvetica, Arial, sans-serif";
        const textW = ctx.measureText(snap.name).width;
        const pw = Math.max(58, Math.round(textW + 16));
        const ph = 16;
        const bx = Math.round(sx - pw / 2);
        const by = Math.round(sy - 66);
        const sk = 4;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(bx + sk, by);
        ctx.lineTo(bx + pw + sk, by);
        ctx.lineTo(bx + pw - sk, by + ph);
        ctx.lineTo(bx - sk, by + ph);
        ctx.closePath();
        ctx.fillStyle = "rgba(15, 17, 20, 0.85)";
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = classFill;
        ctx.fillRect(bx - sk, by, (pw + sk * 2) * hpPct, ph);
        ctx.restore();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isSel ? "#090a0c" : "#0b0c0e";
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#0b0c0e";
        ctx.fillText(snap.name, sx, by + ph / 2 + 0.5);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(sx - 20, sy - 54, 40, 5);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(sx - 19, sy - 53, 38 * hpPct, 3);
        ctx.font = "800 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(0,0,0,0.9)";
        ctx.fillText(snap.name, sx + 1, sy - 58);
        ctx.fillStyle = isSel ? accent : "#ffffff";
        ctx.fillText(snap.name, sx, sy - 59);
      }
    });

    for (let i = opsSpectatorPopups.length - 1; i >= 0; i -= 1) {
      const pop = opsSpectatorPopups[i];
      const age = nowPerf - pop.born;
      if (age >= pop.life) { opsSpectatorPopups.splice(i, 1); continue; }
      if (pop.map && map && pop.map !== map) continue;
      const t = age / pop.life;
      const px = toScreenX(pop.x);
      const py = toScreenY(pop.y) - t * 34;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.font = `${pop.crit ? "900 16px" : "900 13px"} ${isMoo ? "'Inpin Hongmengti', Helvetica, Arial, sans-serif" : "system-ui, sans-serif"}`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#090a0c";
      ctx.strokeText(pop.text, px, py);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, px, py);
      ctx.restore();
    }
  }

  /**
   * Display only. Preserve real timestamps, bucket endpoints and spikes even
   * when sampling is uneven. Never interpolate across a long reporting gap.
   */
  function opsLiveChartSamples(points, buckets = 250) {
    if (points.length < 2) return points;
    const start = points[0].time;
    const span = Math.max(1, points[points.length - 1].time - start);
    const samples = [];
    let bucket = -1, first, low, high;
    function flush(last) {
      const indices = [...new Set([first, low, high, last])].sort((a, b) => a - b);
      for (const index of indices) samples.push(points[index]);
    }
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const next = Math.min(buckets - 1, Math.floor((point.time - start) * buckets / span));
      if (next !== bucket) {
        if (i) flush(i - 1);
        bucket = next;
        first = low = high = i;
      } else if (point.value < points[low].value) low = i;
      else if (point.value > points[high].value) high = i;
    }
    flush(points.length - 1);
    return samples;
  }

  /** Everything that decides how large the parts of the right column are. Measured again only when this changes. */
  function liveSizeKey(...more) {
    return [window.innerWidth, window.innerHeight, operationsLiveTheme, document.documentElement.style.cssText, document.fonts?.status, ...more].join("|");
  }
  let liveChartSize = { key: "" };
  function opsLiveClassColor(name, role) {
    const r = String(role || "").toLowerCase();
    const n = String(name || "").toLowerCase();
    if (r === "warrior" || n.includes("war")) return "#F97316";
    if (r === "ranger" || n.includes("rng") || n.includes("rang")) return "#3B82F6";
    if (r === "priest" || r === "cleric" || n.includes("clr") || n.includes("priest")) return "#EC4899";
    if (r === "mage" || n.includes("mag")) return "#22D3EE";
    if (r === "rogue" || n.includes("rog")) return "#FACC15";
    if (r === "merchant" || n.includes("mch") || n.includes("merch")) return "#9CA3AF";
    return "#38BDF8";
  }
  const opsLiveDpsRing = new Map();
  const opsLiveDmgRing = new Map();
  const opsLiveDmgBase = new Map();
  const opsLiveXpRing = new Map();
  const opsLiveXpPrev = new Map();
  const opsLiveHealEvents = new Map();
  const opsLiveHealTotals = new Map();
  const opsLiveHealRing = new Map();
  const opsLiveHpsRing = new Map();
  function opsLiveRecordHealEvent(sourceName, amount) {
    if (!sourceName || !(amount > 0)) return;
    const nowMs = Date.now();
    const total = (opsLiveHealTotals.get(sourceName) || 0) + amount;
    opsLiveHealTotals.set(sourceName, total);
    let evs = opsLiveHealEvents.get(sourceName);
    if (!evs) { evs = []; opsLiveHealEvents.set(sourceName, evs); }
    evs.push({ time: nowMs, amount });
    const cutoff = nowMs - 10000;
    while (evs.length && evs[0].time < cutoff) evs.shift();
  }
  function opsLiveRecordDpsSample(snapshots) {
    const nowMs = Date.now();
    const nowPerf = performance.now();
    (snapshots || []).forEach((snap) => {
      if (!snap || !snap.name) return;
      const sp = opsSpectatorFrames.get(snap.name);
      const dps10s = sp && nowPerf - sp._receivedAt < 5000 ? Number(sp.self?.dps10s) : NaN;
      const fallbackDps = Number(String(snap.dps || "").replace(/[^0-9.]/g, ""));
      const value = Number.isFinite(dps10s) && dps10s >= 0 ? dps10s : (Number.isFinite(fallbackDps) && fallbackDps >= 0 ? fallbackDps : NaN);
      if (Number.isFinite(value)) {
        let arr = opsLiveDpsRing.get(snap.name);
        if (!arr) { arr = []; opsLiveDpsRing.set(snap.name, arr); }
        const last = arr[arr.length - 1];
        if (!last || nowMs - last.time >= 4000) {
          arr.push({ time: nowMs, value });
          if (arr.length > 90) arr.shift();
        }
      }
      const mSource = snap.shared?.metrics && typeof snap.shared.metrics === "object" ? snap.shared.metrics : {};
      const mTrio = snap.shared?.trio && typeof snap.shared.trio === "object" ? snap.shared.trio : null;
      const mMember = mTrio?.members?.[snap.name]?.metrics || null;
      const rawMetrics = Object.keys(mSource).length ? mSource : (mMember || {});
      const normMetrics = typeof operationsGraphNormalizeMetrics === "function" ? operationsGraphNormalizeMetrics(rawMetrics) : rawMetrics;

      const dRaw = normMetrics?.damage?.[snap.name] ?? rawMetrics?.damage?.[snap.name];
      const dmgVal = dRaw && typeof dRaw === "object"
        ? [dRaw.damage, dRaw.damageReturn, dRaw.reflect].filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 0).reduce((s, v) => s + v, 0)
        : (typeof dRaw === "number" && Number.isFinite(dRaw) ? dRaw : NaN);
      if (Number.isFinite(dmgVal) && dmgVal > 0) {
        if (!opsLiveDmgBase.has(snap.name) || dmgVal < opsLiveDmgBase.get(snap.name)) {
          opsLiveDmgBase.set(snap.name, dmgVal);
          opsLiveDmgRing.set(snap.name, [{ time: nowMs, value: 0 }]);
        } else {
          const delta = Math.max(0, dmgVal - opsLiveDmgBase.get(snap.name));
          let dArr = opsLiveDmgRing.get(snap.name);
          if (!dArr) { dArr = []; opsLiveDmgRing.set(snap.name, dArr); }
          const dLast = dArr[dArr.length - 1];
          if (!dLast || nowMs - dLast.time >= 4000) {
            dArr.push({ time: nowMs, value: delta });
            if (dArr.length > 90) dArr.shift();
          }
        }
      }
      const xpVal = Number(normMetrics?.xpGained ?? rawMetrics?.xpGained);
      if (Number.isFinite(xpVal) && xpVal > 0) {
        const prev = opsLiveXpPrev.get(snap.name);
        if (!prev || xpVal < prev.total) {
          opsLiveXpPrev.set(snap.name, { time: nowMs, total: xpVal });
          if (!prev) opsLiveXpRing.set(snap.name, []);
        } else {
          const dtSec = (nowMs - prev.time) / 1000;
          if (dtSec >= 4) {
            const ratePerHr = ((xpVal - prev.total) * 3600) / dtSec;
            opsLiveXpPrev.set(snap.name, { time: nowMs, total: xpVal });
            let xArr = opsLiveXpRing.get(snap.name);
            if (!xArr) { xArr = []; opsLiveXpRing.set(snap.name, xArr); }
            xArr.push({ time: nowMs, value: ratePerHr });
            if (xArr.length > 90) xArr.shift();
          }
        }
      }
      const selfHealTotal = sp && nowPerf - sp._receivedAt < 5000 ? Number(sp.self?.healTotal) : NaN;
      const selfHps10s = sp && nowPerf - sp._receivedAt < 5000 ? Number(sp.self?.hps10s) : NaN;
      const healRaw = Number(normMetrics?.damage?.[snap.name]?.heal ?? rawMetrics?.damage?.[snap.name]?.heal);
      const healCum = Number.isFinite(selfHealTotal) && selfHealTotal > 0
        ? selfHealTotal
        : ((opsLiveHealTotals.get(snap.name) || 0) > 0
          ? opsLiveHealTotals.get(snap.name)
          : (Number.isFinite(healRaw) && healRaw > 0 ? healRaw : 0));
      if (healCum > 0) {
        let hArr = opsLiveHealRing.get(snap.name);
        if (!hArr) { hArr = [{ time: nowMs, value: 0 }]; opsLiveHealRing.set(snap.name, hArr); }
        const hLast = hArr[hArr.length - 1];
        if (!hLast || nowMs - hLast.time >= 4000) {
          hArr.push({ time: nowMs, value: healCum });
          if (hArr.length > 90) hArr.shift();
        }
      }
      const evs = opsLiveHealEvents.get(snap.name) || [];
      const hCutoff = nowMs - 10000;
      while (evs.length && evs[0].time < hCutoff) evs.shift();
      const hpsFallback = evs.reduce((s, e) => s + e.amount, 0) / 10;
      const hpsVal = Number.isFinite(selfHps10s) && selfHps10s >= 0 ? selfHps10s : hpsFallback;
      if (hpsVal > 0 || (opsLiveHpsRing.get(snap.name) || []).length > 0) {
        let pArr = opsLiveHpsRing.get(snap.name);
        if (!pArr) { pArr = []; opsLiveHpsRing.set(snap.name, pArr); }
        const pLast = pArr[pArr.length - 1];
        if (!pLast || nowMs - pLast.time >= 4000) {
          pArr.push({ time: nowMs, value: hpsVal });
          if (pArr.length > 90) pArr.shift();
        }
      }
    });
  }
  function opsLiveBuildCharRateSeries(since, field, roleColors) {
    const byChar = new Map();
    const seriesEntries = Object.entries(operationsCharSeries || {});
    if (seriesEntries.length) {
      seriesEntries.forEach(([name, tuples]) => {
        if (!Array.isArray(tuples)) return;
        const list = [];
        tuples.forEach((row) => {
          if (!Array.isArray(row)) return;
          const t = Number(row[0]);
          if (!Number.isFinite(t) || t < since) return;
          const val = field === "xp" ? Number(row[1]) : Number(row[2]);
          if (Number.isFinite(val)) list.push({ time: t, total: val });
        });
        if (list.length >= 2) byChar.set(name, list);
      });
    } else {
      const samples = Array.isArray(operationsStats) ? operationsStats : [];
      samples.forEach((sample) => {
        const t = operationsTimestamp(sample?.at);
        if (!Number.isFinite(t) || t < since) return;
        (sample?.characters || []).forEach((ch) => {
          const name = ch?.name;
          if (!name) return;
          let total = NaN;
          if (field === "xp") {
            total = Number(ch.xpGained);
          } else if (field === "dps" || field === "damage") {
            const dEntry = ch.damage && ch.damage[name];
            if (dEntry && typeof dEntry === "object") {
              const parts = [dEntry.damage, dEntry.damageReturn, dEntry.reflect].filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 0);
              if (parts.length) total = parts.reduce((s, v) => s + v, 0);
            } else if (typeof dEntry === "number" && Number.isFinite(dEntry)) {
              total = dEntry;
            }
          }
          if (!Number.isFinite(total)) return;
          let list = byChar.get(name);
          if (!list) { list = []; byChar.set(name, list); }
          list.push({ time: t, total });
        });
      });
    }
    const series = [];
    byChar.forEach((list, name) => {
      if (list.length < 2) return;
      list.sort((a, b) => a.time - b.time);
      const pts = [];
      if (field === "damage") {
        let base = list[0].total;
        for (let i = 0; i < list.length; i += 1) {
          if (i > 0 && list[i].total < list[i - 1].total) base = list[i].total;
          pts.push({ time: list[i].time, value: Math.max(0, list[i].total - base) });
        }
      } else {
        for (let i = 1; i < list.length; i += 1) {
          const prev = list[i - 1];
          const curr = list[i];
          const dtSec = (curr.time - prev.time) / 1000;
          if (dtSec < 1) continue;
          const delta = curr.total - prev.total;
          if (delta < 0) continue;
          const val = field === "xp" ? (delta * 3600) / dtSec : delta / dtSec;
          pts.push({ time: curr.time, value: val });
        }
      }
      if (pts.length >= 2) {
        series.push({
          name,
          color: opsLiveClassColor(name, roleColors.get(name)),
          points: pts,
        });
      }
    });
    return series;
  }
  function opsLiveNiceCeil(rawMax) {
    if (!Number.isFinite(rawMax) || rawMax <= 0) return 4;
    const stepRaw = rawMax / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
    const norm = stepRaw / mag;
    const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return niceNorm * mag * 4;
  }
  function opsLiveDrawMultiChart(canvas, seriesList) {
    const w = canvas.clientWidth || 310;
    const h = canvas.clientHeight || 118;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.font = "bold 10px ui-monospace, monospace";
    const valid = (seriesList || []).filter((s) => Array.isArray(s.points) && s.points.length >= 2);
    if (!valid.length) {
      ctx.fillStyle = "rgba(156,163,175,0.85)";
      ctx.textAlign = "center";
      ctx.fillText("Collecting history…", w / 2, h / 2);
      return;
    }
    const pad = { l: 42, r: 8, t: 8, b: 18 };
    const gw = w - pad.l - pad.r;
    const gh = h - pad.t - pad.b;
    let t0 = Infinity;
    let t1 = -Infinity;
    let rawMax = 0;
    valid.forEach((s) => s.points.forEach((p) => {
      if (p.time < t0) t0 = p.time;
      if (p.time > t1) t1 = p.time;
      if (p.value > rawMax) rawMax = p.value;
    }));
    const span = Math.max(1, t1 - t0);
    const maxV = opsLiveNiceCeil(rawMax);
    const xAt = (time) => pad.l + ((time - t0) / span) * gw;
    const yAt = (value) => pad.t + gh - Math.min(1, Math.max(0, value / maxV)) * gh;

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.fillStyle = "rgba(209,213,219,0.82)";
    for (let i = 0; i <= 4; i += 1) {
      const val = (maxV * i) / 4;
      const gy = Math.round(pad.t + gh - (gh * i) / 4) + 0.5;
      if (i > 0) {
        ctx.beginPath();
        ctx.moveTo(pad.l, gy);
        ctx.lineTo(pad.l + gw, gy);
        ctx.stroke();
      }
      ctx.textAlign = "right";
      ctx.fillText(i === 0 ? "0" : operationsFormatCompact(val), pad.l - 5, gy + 3);
    }

    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.moveTo(pad.l + 0.5, pad.t);
    ctx.lineTo(pad.l + 0.5, pad.t + gh + 0.5);
    ctx.lineTo(pad.l + gw, pad.t + gh + 0.5);
    ctx.stroke();

    for (let i = 0; i <= 3; i += 1) {
      const gx = pad.l + (gw * i) / 3;
      const date = new Date(t0 + (span * i) / 3);
      ctx.textAlign = i === 0 ? "left" : i === 3 ? "right" : "center";
      ctx.fillText(span > 2 * 86400000
        ? date.toLocaleDateString([], { month: "short", day: "numeric" })
        : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }), gx, h - 4);
    }

    const gapThreshold = Math.max(5 * 60000, span / 20);
    ctx.lineWidth = 2.1;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    valid.forEach((s) => {
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      s.points.forEach((p, idx) => {
        const x = xAt(p.time);
        const y = yAt(p.value);
        const gap = idx > 0 && (p.time - s.points[idx - 1].time) > gapThreshold;
        if (idx === 0 || gap) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    canvas.onmousemove = (event) => {
      const time = t0 + ((event.offsetX - pad.l) / gw) * span;
      const lines = [new Date(time).toLocaleString()];
      valid.forEach((s) => {
        const near = s.points.reduce((best, p) => (Math.abs(p.time - time) < Math.abs(best.time - time) ? p : best));
        lines.push(`${s.name}: ${operationsFormatCompact(near.value)}`);
      });
      canvas.title = lines.join("\n");
    };
  }
  function opsLiveDrawChart(canvas, points, forceSize = false) {
    const sizeKey = liveSizeKey(operationsLiveChartTab, operationsLiveSidebarCollapsed, liveMainSize.height);
    if (!forceSize && liveChartSize.key !== sizeKey) liveChartSize = { key: sizeKey, w: canvas.clientWidth, h: canvas.clientHeight };
    if (!forceSize && !liveChartSize.w) liveChartSize.key = "";
    const w = (forceSize ? canvas.clientWidth : liveChartSize.w) || 310;
    const h = (forceSize ? canvas.clientHeight : liveChartSize.h) || 120;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillStyle = "rgba(156,163,175,0.85)";
    if (points.length < 2) {
      ctx.textAlign = "center";
      ctx.fillText("No saved history for this range yet", w / 2, h / 2);
      return;
    }
    const accent = liveAccent();
    const pad = { l: 42, r: 8, t: 8, b: 18 };
    const gw = w - pad.l - pad.r;
    const gh = h - pad.t - pad.b;
    const t0 = points[0].time;
    const span = Math.max(1, points[points.length - 1].time - t0);
    let minV = Infinity;
    let maxV = -Infinity;
    points.forEach((p) => { minV = Math.min(minV, p.value); maxV = Math.max(maxV, p.value); });
    if (maxV <= minV) maxV = minV + 1;
    const xAt = (time) => pad.l + ((time - t0) / span) * gw;
    const yAt = (value) => pad.t + gh - ((value - minV) / (maxV - minV)) * gh;
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i += 1) {
      const gx = pad.l + (gw * i) / 3;
      const gy = pad.t + (gh * i) / 3;
      ctx.beginPath(); ctx.moveTo(pad.l, gy); ctx.lineTo(pad.l + gw, gy); ctx.moveTo(gx, pad.t); ctx.lineTo(gx, pad.t + gh); ctx.stroke();
      const date = new Date(t0 + (span * i) / 3);
      ctx.textAlign = i === 0 ? "left" : i === 3 ? "right" : "center";
      ctx.fillText(span > 2 * 86400000
        ? date.toLocaleDateString([], { month: "short", day: "numeric" })
        : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }), gx, h - 4);
    }
    ctx.textAlign = "right";
    ctx.fillText(operationsFormatCompact(maxV), pad.l - 4, pad.t + 8);
    ctx.fillText(operationsFormatCompact(minV), pad.l - 4, pad.t + gh);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.fillStyle = `${accent}26`;
    const spacing = points.slice(1).map((p, i) => p.time - points[i].time);
    const isGap = (i) => spacing[i] > Math.max(5 * 60000, span / 50) && spacing[i] > 4 * Math.max(...spacing.slice(Math.max(0, i - 4), i), ...spacing.slice(i + 1, i + 5), 0);
    let first = 0;
    points.forEach((p, i) => {
      const x = xAt(p.time), y = yAt(p.value);
      if (i === first) { ctx.beginPath(); ctx.moveTo(x, y); }
      else ctx.lineTo(x, y);
      if (points[i + 1] && !isGap(i)) return;
      if (first === i) ctx.lineTo(x + 1, y);
      ctx.stroke();
      ctx.lineTo(x, pad.t + gh);
      ctx.lineTo(xAt(points[first].time), pad.t + gh);
      ctx.closePath();
      ctx.fill();
      first = i + 1;
    });
    canvas.addEventListener("mousemove", (event) => {
      const time = t0 + ((event.offsetX - pad.l) / gw) * span;
      const near = points.reduce((best, p) => (Math.abs(p.time - time) < Math.abs(best.time - time) ? p : best));
      canvas.title = `${new Date(near.time).toLocaleString()}: ${Math.round(near.value).toLocaleString()}`;
    });
  }

  /** Hourly rate over the range from the server's running totals (field 1 = loot, 2 = XP). */
  function opsLiveEarningsRate(field, since) {
    const totals = operationsEarnings;
    if (totals.length < 2) return null;
    const end = totals[totals.length - 1][0];
    const start = Math.max(totals[0][0], since);
    if (end - start < 60000) return { points: [], gained: 0 };
    let index = 1;
    const totalAt = (time) => {
      while (index < totals.length - 1 && totals[index][0] < time) index += 1;
      const [from, to] = [totals[index - 1], totals[index]];
      return from[field] + (to[field] - from[field]) * Math.max(0, Math.min(1, (time - from[0]) / (to[0] - from[0])));
    };
    const steps = Math.max(1, Math.min(72, Math.floor((end - start) / 600000)));
    const step = (end - start) / steps;
    const first = totalAt(start);
    let previous = first;
    const points = [];
    for (let i = 1; i <= steps; i += 1) {
      const total = totalAt(start + step * i);
      points.push({ time: start + step * i, value: (total - previous) * 3600000 / step });
      previous = total;
    }
    return { points, gained: previous - first, rate: (previous - first) * 3600000 / (end - start) };
  }

  /** Compact version of the Classic graphs, reading the same saved metrics. */
  function opsLiveChartPanel(snapshots) {
    const charts = [["gold", "Gold"], ["xp", "XP"], ["dps", "DPS"], ["damage", "Dmg"], ["heal", "Heal"], ["hps", "HPS"], ["kills", "Kills"], ["items", "Items"]];
    if (!charts.some(([id]) => id === operationsLiveChartTab)) operationsLiveChartTab = "gold";
    const active = operationsLiveChartTab;
    const panel = operationsMake("section", "clive-panel clive-panel-chart");
    panel.dataset.mark = charts.find(([id]) => id === active)[1];
    const option = (label, on, handler, cls = "clive-range-btn") => {
      const button = operationsMake("button", `${cls}${on ? " is-active" : ""}`, label);
      button.type = "button";
      button.addEventListener("click", () => { handler(); operationsRequestLiveRender(); });
      return button;
    };
    const tabs = operationsMake("div", "clive-tabs");
    charts.forEach(([id, label]) => tabs.appendChild(option(label, id === active, () => {
      operationsLiveChartTab = id;
      opsWriteStorage(LIVE_CHART_TAB_KEY, id);
    }, "clive-tab")));
    const expand = operationsMake("button", "clive-icon-btn", "⤢");
    expand.type = "button";
    expand.title = "Show every graph full size with the session history";
    expand.setAttribute("aria-label", expand.title);
    expand.addEventListener("click", () => opsLiveExpandGraphs(true));
    tabs.appendChild(expand);
    const data = operationsGraphData(snapshots) || operationsLastGraphData;
    if (data) operationsLastGraphData = data;
    const format = operationsChartFormat;
    const tracked = (ms) => (ms ? ` · ${formatResourceDuration(Math.floor(ms / 1000))}` : "");
    const options = operationsMake("div", "clive-chart-options");
    let label = "";
    let points = null;
    let rows = [];
    let rowText = (row) => format(row.value);
    const hour = 3600000;
    const ranges = { "1h": hour, "6h": 6 * hour, "24h": 24 * hour, "7d": 168 * hour, "30d": 720 * hour, "1y": 8760 * hour, All: Infinity };
    const activeRanges = (active === "dps" || active === "damage" || active === "xp" || active === "heal" || active === "hps") ? { Live: 0, ...ranges } : ranges;
    const defaultRange = (active === "dps" || active === "heal" || active === "hps") ? "Live" : "24h";
    const savedRange = liveChartRange(active);
    const range = savedRange in activeRanges ? savedRange : defaultRange;
    const since = range === "All" || range === "Live" ? 0 : Date.now() - ranges[range];
    const addRanges = (rangeKeys = Object.keys(activeRanges)) => {
      options.appendChild(operationsMake("span")).style.flex = "1";
      rangeKeys.forEach((id) => options.appendChild(option(id, id === range, () => {
        operationsLiveChartRanges[active] = id;
        opsWriteStorage(`${LIVE_CHART_RANGE_KEY}-${active}`, id);
      })));
    };
    const earned = active === "xp" ? opsLiveEarningsRate(2, since) : null;
    if (active === "gold") {
      points = operationsGoldBalanceHistory(snapshots, since, "bankGold");
      addRanges();
    } else if (active === "heal") {
      const roleMap = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      rows = Array.from(opsLiveHealRing.entries()).map(([name, pts]) => ({
        name,
        value: pts.length ? pts[pts.length - 1].value : 0,
        color: opsLiveClassColor(name, roleMap.get(name)),
      })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
      const totalHeal = rows.reduce((sum, r) => sum + r.value, 0);
      rowText = (row) => `${format(row.value)} · ${Math.round(row.value / Math.max(1, totalHeal) * 100)}%`;
      addRanges();
    } else if (active === "hps") {
      const roleMap = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      rows = Array.from(opsLiveHpsRing.entries()).map(([name, pts]) => ({
        name,
        value: pts.length ? pts[pts.length - 1].value : 0,
        color: opsLiveClassColor(name, roleMap.get(name)),
      })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
      rowText = (row) => format(row.value);
      addRanges();
    } else if (active === "damage" && range === "Live") {
      const roleMap = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      const hasLiveDmg = Array.from(opsLiveDmgRing.values()).some((pts) => pts.length >= 2);
      if (hasLiveDmg) {
        rows = Array.from(opsLiveDmgRing.entries()).map(([name, pts]) => ({
          name,
          value: pts.length ? pts[pts.length - 1].value : 0,
          color: opsLiveClassColor(name, roleMap.get(name)),
        })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
      } else {
        const dmgRecent = opsLiveBuildCharRateSeries(Date.now() - 3600000, "damage", roleMap);
        rows = dmgRecent.map((s) => ({
          name: s.name,
          value: s.points.length ? s.points[s.points.length - 1].value : 0,
          color: s.color,
        })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
      }
      const totalDmg = rows.reduce((sum, r) => sum + r.value, 0);
      rowText = (row) => `${format(row.value)} · ${Math.round(row.value / Math.max(1, totalDmg) * 100)}%`;
      label = `Party ${format(totalDmg)} damage · Live`;
      addRanges();
    } else if (["kills", "items", "damage"].includes(active) && operationsBreakdowns[range]) {
      const breakdown = operationsBreakdowns[range];
      const days = Math.max(1 / 24, (Date.now() - breakdown.from) / 86400000);
      const colors = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      rows = Object.entries(breakdown[active])
        .map(([name, count]) => ({
          name,
          value: count,
          color: active === "kills" ? "#9D4EDD" : active === "items" ? "#00E5FF" : opsLiveClassColor(name, colors.get(name)),
        }))
        .sort((left, right) => right.value - left.value);
      const total = rows.reduce((sum, row) => sum + row.value, 0);
      rowText = (row) => (active === "damage" ? `${format(row.value)} · ${Math.round(row.value / Math.max(1, total) * 100)}%` : `${format(row.value)} · ${format(row.value / days)}/day`);
      label = active === "kills" ? `${format(total)} kill credits · ${rows.length} types`
        : active === "items" ? `${format(total)} looted · ${rows.length} items` : `Party ${format(total)} damage`;
      addRanges();
    } else if (earned) {
      points = earned.points;
      label = `${format(earned.gained)} XP · avg ${format(earned.rate)}/h`;
      addRanges();
    } else if (active === "xp") {
      points = (data?.xp || []).map((p) => ({ time: p.time, value: p.value * 3600 }));
      label = `${format(data?.totalXp)} XP · ${format(points[points.length - 1]?.value)}/h${tracked(data?.xpElapsedMs)}`;
    } else if (active === "dps") {
      const roleMap = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      const dpsColor = (name) => opsLiveClassColor(name, roleMap.get(name));
      if (range === "Live") {
        const nowPerf = performance.now();
        rows = (snapshots || []).map((snap) => {
          const sp = opsSpectatorFrames.get(snap.name);
          const dps10s = sp && nowPerf - sp._receivedAt < 5000 ? Number(sp.self?.dps10s) : NaN;
          const fallbackDps = Number(String(snap.dps || "").replace(/[^0-9.]/g, ""));
          const value = Number.isFinite(dps10s) && dps10s >= 0 ? dps10s : (Number.isFinite(fallbackDps) && fallbackDps > 0 ? fallbackDps : 0);
          return { name: snap.name, value, color: dpsColor(snap.name) };
        }).filter((row) => row.value > 0).sort((a, b) => b.value - a.value);
        const totalLive = rows.reduce((sum, row) => sum + row.value, 0);
        label = `Party ${format(totalLive)} DPS · Live (10s)`;
        addRanges();
      } else if (range !== "All" && operationsBreakdowns[range]?.damage) {
        const breakdown = operationsBreakdowns[range];
        const seconds = Math.max(1, (Date.now() - breakdown.from) / 1000);
        rows = Object.entries(breakdown.damage)
          .map(([name, dmg]) => ({ name, value: (Number(dmg) || 0) / seconds, color: dpsColor(name) }))
          .filter((row) => row.value > 0)
          .sort((a, b) => b.value - a.value);
        const totalDps = rows.reduce((sum, row) => sum + row.value, 0);
        label = `Party ${format(totalDps)} DPS · ${range}`;
        addRanges();
      } else {
        const selection = operationsDpsSelection(snapshots, data);
        rows = selection.rows;
        label = `Party ${format(selection.totalDps)} DPS${tracked(data?.elapsedMs)}`;
        [["total", "Total"], ["base", "Base"], ["cleave", "Cleave"], ["blast", "Blast"], ["burn", "Burn"], ["damageReturn", "Return"], ["reflect", "Reflect"], ["heal", "Heal"]].forEach(([key, text]) => {
          const on = operationsDpsComponents.has(key);
          options.appendChild(option(text, on, () => {
            if (on) operationsDpsComponents.delete(key);
            else {
              if (key === "total") operationsDpsComponents.clear();
              else operationsDpsComponents.delete("total");
              operationsDpsComponents.add(key);
            }
            if (!operationsDpsComponents.size) operationsDpsComponents.add("total");
            operationsLiveGraphPanel?.querySelectorAll("[data-component]").forEach((input) => { input.checked = operationsDpsComponents.has(input.dataset.component); });
          }));
        });
        addRanges();
      }
    } else if (active === "damage") {
      rows = data?.damageTotals || [];
      label = `Party ${format(data?.totalDamage)} damage${tracked(data?.elapsedMs)}`;
    } else {
      rows = data?.[active] || [];
      rowText = (row) => `${format(row.count)} · ${format(row.value)}/day`;
      label = active === "kills" ? `${format(data?.totalKills)} kill credits · ${rows.length} types` : `${format(data?.totalItems)} looted · ${rows.length} items`;
    }
    const meta = operationsMake("div", "clive-chart-meta");
    meta.appendChild(operationsMake("span", "", label));
    panel.append(tabs);
    if (options.childElementCount) panel.appendChild(options);
    opsLiveRecordDpsSample(snapshots);
    if (active === "xp") {
      const roleColors = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      const liveXpSeries = Array.from(opsLiveXpRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
      const hasLiveXp = liveXpSeries.some((s) => s.points.length >= 2);
      const xpSeries = range === "Live" && hasLiveXp
        ? liveXpSeries
        : opsLiveBuildCharRateSeries(range === "Live" ? Date.now() - 3600000 : since, "xp", roleColors);
      meta.remove();
      const xpBars = xpSeries.map((s) => {
        const val = range === "Live"
          ? (s.points.length ? s.points[s.points.length - 1].value : 0)
          : s.points.reduce((sum, p) => sum + p.value, 0) / Math.max(1, s.points.length);
        return { name: s.name, value: val, color: s.color };
      }).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
      if (xpBars.length) {
        const list = operationsMake("div", "clive-bars");
        list.dataset.chart = "xp";
        list.style.flex = "0 0 auto";
        list.style.maxHeight = "92px";
        const max = Math.max(1, ...xpBars.map((r) => r.value));
        xpBars.forEach((row) => {
          const bar = operationsMake("div", "clive-bar");
          const fill = operationsMake("i");
          fill.style.width = `${(row.value / max) * 100}%`;
          fill.style.background = row.color || "var(--clive-accent)";
          bar.append(fill, operationsMake("span", "clive-bar-name", row.name), operationsMake("span", "", `${format(row.value)}/h`));
          list.appendChild(bar);
        });
        panel.appendChild(list);
      }
      const canvas = operationsMake("canvas", "clive-chart-canvas");
      canvas.style.flex = "1 1 118px";
      canvas.style.minHeight = "112px";
      canvas.style.marginTop = "4px";
      panel.appendChild(canvas);
      return { panel, draw: () => opsLiveDrawMultiChart(canvas, xpSeries) };
    }
    if (points) {
      const canvas = operationsMake("canvas", "clive-chart-canvas");
      panel.appendChild(canvas);
      return { panel, draw: () => opsLiveDrawChart(canvas, opsLiveChartSamples(points)) };
    }
    const list = operationsMake("div", "clive-bars");
    list.dataset.chart = active;
    if (active === "dps" || active === "damage" || active === "heal" || active === "hps") {
      list.style.flex = "0 0 auto";
      list.style.maxHeight = "92px";
    }
    const max = Math.max(1, ...rows.map((row) => Number(row.value) || 0));
    rows.forEach((row) => {
      const bar = operationsMake("div", "clive-bar");
      const fill = operationsMake("i");
      fill.style.width = `${((Number(row.value) || 0) / max) * 100}%`;
      fill.style.background = row.color || "var(--clive-accent)";
      const name = active === "items" ? operationsCatalogLabel(row.name, row.name) : row.name;
      let icon = null;
      if (active === "kills") {
        icon = opsLiveMonsterIconCanvas(window.G?.monsters?.[row.name]?.skin || row.name, true);
      } else if (active === "items") {
        icon = operationsMake("b", "clive-bar-item");
        operationsRenderCatalogIcon(icon, row.name);
      }
      bar.append(fill, ...(icon ? [icon] : []), operationsMake("span", "clive-bar-name", name), operationsMake("span", "", rowText(row)));
      list.appendChild(bar);
    });
    if (!rows.length) list.appendChild(operationsMake("div", "clive-chart-meta", (operationsBreakdowns[range] ? "Nothing recorded in this range" : "No recorded data yet")));
    panel.appendChild(list);
    if (active === "heal" || active === "hps") {
      const roleColors = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      const ring = active === "heal" ? opsLiveHealRing : opsLiveHpsRing;
      const series = Array.from(ring.entries()).map(([name, pts]) => ({
        name,
        color: opsLiveClassColor(name, roleColors.get(name)),
        points: pts,
      }));
      const canvas = operationsMake("canvas", "clive-chart-canvas");
      canvas.style.flex = "1 1 118px";
      canvas.style.minHeight = "112px";
      canvas.style.marginTop = "4px";
      panel.appendChild(canvas);
      return { panel, draw: () => opsLiveDrawMultiChart(canvas, series) };
    }
    if (active === "dps" || active === "damage") {
      const roleColors = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
      const ring = active === "dps" ? opsLiveDpsRing : opsLiveDmgRing;
      const liveSeries = Array.from(ring.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
      const hasLive = liveSeries.some((s) => s.points.length >= 2);
      const series = range === "Live" && hasLive
        ? liveSeries
        : opsLiveBuildCharRateSeries(range === "Live" ? Date.now() - 3600000 : since, active === "dps" ? "dps" : "damage", roleColors);
      const canvas = operationsMake("canvas", "clive-chart-canvas");
      canvas.style.flex = "1 1 118px";
      canvas.style.minHeight = "112px";
      canvas.style.marginTop = "4px";
      panel.appendChild(canvas);
      return { panel, draw: () => opsLiveDrawMultiChart(canvas, series) };
    }
    return { panel, draw() {} };
  }

  let liveMainSize = { key: "", height: 0 };
  function opsLiveLockPanelHeight(panel, fillCharacter, slotCount) {
    const key = liveSizeKey(Math.max(42, slotCount));
    if (liveMainSize.key !== key) {
      const body = panel.querySelector(".clive-tab-body");
      const content = Array.from(body.childNodes);
      const scroll = body.scrollTop;
      panel.style.flexBasis = "";
      body.replaceChildren();
      fillCharacter(body, true);
      liveMainSize = { key, height: panel.firstElementChild.offsetHeight + body.scrollHeight };
      body.replaceChildren(...content);
      body.scrollTop = scroll;
    }
    const basis = `${liveMainSize.height}px`;
    if (panel.style.flexBasis === basis) return;
    panel.style.boxSizing = "content-box";
    panel.style.flexBasis = basis;
  }

  const liveScrolls = new WeakMap();
  function liveScrollTop(element) {
    if (!liveScrolls.has(element)) {
      liveScrolls.set(element, element.scrollTop);
      element.addEventListener("scroll", () => liveScrolls.set(element, element.scrollTop), { passive: true });
    }
    return liveScrolls.get(element);
  }

  /** Every scrolled part of a window: its place among the children, how far it is scrolled, and for a list the line on top. */
  function scrolledParts(root) {
    const found = [];
    const look = (node, path) => {
      if (node.scrollTop > 0) {
        const line = Array.from(node.children).find((child) => child.offsetTop + child.offsetHeight > node.offsetTop + node.scrollTop);
        found.push({ path, top: node.scrollTop, line: line?.textContent, into: line ? node.scrollTop - line.offsetTop : 0 });
      }
      Array.from(node.children).forEach((child, index) => look(child, path.concat(index)));
    };
    look(root, []);
    return found;
  }

  /** Puts the parts back. New lines above the one that was on top do not move it. */
  function scrollBack(root, parts) {
    parts.forEach(({ path, top, line, into }) => {
      const node = path.reduce((parent, index) => parent?.children[index], root);
      if (!node) return;
      const same = line && node.children.length > 20 && Array.from(node.children).find((child) => child.textContent === line);
      const wanted = same ? same.offsetTop + into : top;
      if (Math.abs(node.scrollTop - wanted) > 1) node.scrollTop = wanted;
    });
  }

  let opsLiveExpandedModal = null;
  const opsLiveExpandedRanges = {};
  function opsLiveGetExpandedRange(panelKey, allowed) {
    const saved = opsLiveExpandedRanges[panelKey] || liveChartRange(panelKey) || "1h";
    return allowed.includes(saved) ? saved : allowed[0];
  }
  function opsLiveCloseExpandedGraphs() {
    if (opsLiveExpandedModal) {
      opsLiveExpandedModal.remove();
      opsLiveExpandedModal = null;
    }
    if (operationsLiveGraphPanel) operationsLiveGraphPanel.classList.remove("is-expanded");
  }
  function opsLiveRenderExpandedGraphs(snapshots) {
    if (!opsLiveExpandedModal) return;
    const grid = opsLiveExpandedModal.querySelector("[data-expanded-grid]");
    if (!grid) return;
    grid.replaceChildren();
    const hour = 3600000;
    const ranges = { Live: 0, "1h": hour, "6h": 6 * hour, "24h": 24 * hour, "7d": 168 * hour, "30d": 720 * hour, "1y": 8760 * hour, All: Infinity };
    const roleColors = new Map((snapshots || []).map((s) => [s.name, s.role || ""]));
    const data = operationsGraphData(snapshots) || operationsLastGraphData;
    const draws = [];

    const makeCard = (panelKey, title, allowedRanges, contentNode) => {
      const card = operationsMake("div");
      Object.assign(card.style, {
        background: "#13161f",
        border: "1px solid #2b3040",
        borderRadius: "6px",
        padding: "10px 12px",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        minHeight: "0",
        overflow: "hidden",
      });
      const headRow = operationsMake("div");
      Object.assign(headRow.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "6px",
        flexWrap: "wrap",
        flexShrink: "0",
      });
      const head = operationsMake("div", "", title);
      Object.assign(head.style, {
        fontSize: "11px",
        fontWeight: "700",
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "var(--clive-accent)",
      });
      const rangeBar = operationsMake("div");
      Object.assign(rangeBar.style, { display: "flex", alignItems: "center", gap: "2px", flexWrap: "wrap" });
      const activeRange = opsLiveGetExpandedRange(panelKey, allowedRanges);
      allowedRanges.forEach((id) => {
        const btn = operationsMake("button", `clive-range-btn${id === activeRange ? " is-active" : ""}`, id);
        btn.type = "button";
        btn.style.padding = "1px 4px";
        btn.style.fontSize = "9px";
        btn.addEventListener("click", () => {
          opsLiveExpandedRanges[panelKey] = id;
          opsLiveRenderExpandedGraphs(document.getElementById(OPERATIONS_DASHBOARD_ID)?._caracalSnapshots || []);
        });
        rangeBar.appendChild(btn);
      });
      headRow.append(head, rangeBar);
      card.append(headRow, contentNode);
      grid.appendChild(card);
      return card;
    };

    const addMultiCard = (panelKey, title, allowedRanges, series, barRows = [], barFmt = (v) => operationsChartFormat(v)) => {
      const wrap = operationsMake("div");
      Object.assign(wrap.style, { display: "flex", flexDirection: "column", gap: "6px", flex: "1 1 auto", minHeight: "0" });
      if (barRows.length) {
        const list = operationsMake("div", "clive-bars");
        Object.assign(list.style, { flex: "0 0 auto", maxHeight: "86px", overflowY: "auto" });
        const max = Math.max(1, ...barRows.map((r) => r.value));
        barRows.forEach((row) => {
          const bar = operationsMake("div", "clive-bar");
          const fill = operationsMake("i");
          fill.style.width = `${(row.value / max) * 100}%`;
          fill.style.background = row.color || "var(--clive-accent)";
          bar.append(fill, operationsMake("span", "clive-bar-name", row.name), operationsMake("span", "", barFmt(row.value)));
          list.appendChild(bar);
        });
        wrap.appendChild(list);
      }
      const canvas = operationsMake("canvas");
      Object.assign(canvas.style, { width: "100%", flex: "1 1 auto", minHeight: "0", display: "block" });
      wrap.appendChild(canvas);
      makeCard(panelKey, title, allowedRanges, wrap);
      draws.push(() => opsLiveDrawMultiChart(canvas, series));
    };

    const allWithLive = ["Live", "1h", "6h", "24h", "7d", "30d", "1y", "All"];
    const histOnly = ["1h", "6h", "24h", "7d", "30d", "1y", "All"];
    const sinceFor = (r) => (r === "All" || r === "Live" ? 0 : Date.now() - ranges[r]);

    const goldRange = opsLiveGetExpandedRange("gold", histOnly);
    const goldPts = operationsGoldBalanceHistory(snapshots, sinceFor(goldRange), "bankGold");
    const goldCanvas = operationsMake("canvas");
    Object.assign(goldCanvas.style, { width: "100%", flex: "1 1 auto", minHeight: "0", display: "block" });
    makeCard("gold", "Gold (Bank)", histOnly, goldCanvas);
    draws.push(() => opsLiveDrawChart(goldCanvas, opsLiveChartSamples(goldPts || []), true));

    const xpRange = opsLiveGetExpandedRange("xp", allWithLive);
    const liveXpSeries = Array.from(opsLiveXpRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
    const xpSeries = xpRange === "Live" && liveXpSeries.some((s) => s.points.length >= 2)
      ? liveXpSeries
      : opsLiveBuildCharRateSeries(xpRange === "Live" ? Date.now() - hour : sinceFor(xpRange), "xp", roleColors);
    const xpBars = xpSeries.map((s) => ({
      name: s.name,
      color: s.color,
      value: xpRange === "Live" ? (s.points.length ? s.points[s.points.length - 1].value : 0) : s.points.reduce((sum, p) => sum + p.value, 0) / Math.max(1, s.points.length),
    })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    addMultiCard("xp", "XP / hour", allWithLive, xpSeries, xpBars, (v) => `${operationsChartFormat(v)}/h`);

    const dpsRange = opsLiveGetExpandedRange("dps", allWithLive);
    const liveDpsSeries = Array.from(opsLiveDpsRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
    const dpsSeries = dpsRange === "Live" && liveDpsSeries.some((s) => s.points.length >= 2)
      ? liveDpsSeries
      : opsLiveBuildCharRateSeries(dpsRange === "Live" ? Date.now() - hour : sinceFor(dpsRange), "dps", roleColors);
    const dpsBars = dpsSeries.map((s) => ({
      name: s.name,
      color: s.color,
      value: dpsRange === "Live" ? (s.points.length ? s.points[s.points.length - 1].value : 0) : s.points.reduce((sum, p) => sum + p.value, 0) / Math.max(1, s.points.length),
    })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    addMultiCard("dps", "DPS", allWithLive, dpsSeries, dpsBars, (v) => operationsChartFormat(v));

    const dmgRange = opsLiveGetExpandedRange("damage", allWithLive);
    const liveDmgSeries = Array.from(opsLiveDmgRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
    const dmgSeries = dmgRange === "Live" && liveDmgSeries.some((s) => s.points.length >= 2)
      ? liveDmgSeries
      : opsLiveBuildCharRateSeries(dmgRange === "Live" ? Date.now() - hour : sinceFor(dmgRange), "damage", roleColors);
    const dmgBars = dmgSeries.map((s) => ({
      name: s.name,
      color: s.color,
      value: s.points.length ? s.points[s.points.length - 1].value : 0,
    })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    const dmgTotal = Math.max(1, dmgBars.reduce((sum, r) => sum + r.value, 0));
    addMultiCard("damage", "Damage", allWithLive, dmgSeries, dmgBars, (v) => `${operationsChartFormat(v)} · ${Math.round((v / dmgTotal) * 100)}%`);

    const healSeries = Array.from(opsLiveHealRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
    const healBars = healSeries.map((s) => ({ name: s.name, color: s.color, value: s.points.length ? s.points[s.points.length - 1].value : 0 })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    const healTotal = Math.max(1, healBars.reduce((sum, r) => sum + r.value, 0));
    addMultiCard("heal", "Heal", allWithLive, healSeries, healBars, (v) => `${operationsChartFormat(v)} · ${Math.round((v / healTotal) * 100)}%`);

    const hpsSeries = Array.from(opsLiveHpsRing.entries()).map(([name, pts]) => ({ name, color: opsLiveClassColor(name, roleColors.get(name)), points: pts }));
    const hpsBars = hpsSeries.map((s) => ({ name: s.name, color: s.color, value: s.points.length ? s.points[s.points.length - 1].value : 0 })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
    addMultiCard("hps", "HPS", allWithLive, hpsSeries, hpsBars, (v) => operationsChartFormat(v));

    [["kills", "Kills", "#9D4EDD"], ["items", "Items", "#00E5FF"]].forEach(([key, title, col]) => {
      const kRange = opsLiveGetExpandedRange(key, histOnly);
      const breakdown = operationsBreakdowns[kRange];
      const days = breakdown ? Math.max(1 / 24, (Date.now() - breakdown.from) / 86400000) : 1;
      const rows = breakdown && breakdown[key]
        ? Object.entries(breakdown[key]).map(([name, count]) => ({ name, value: Number(count) || 0 })).sort((a, b) => b.value - a.value)
        : (data?.[key] || []).map((r) => ({ name: r.name, value: Number(r.count ?? r.value) || 0 }));
      const list = operationsMake("div", "clive-bars");
      Object.assign(list.style, { display: "flex", flexDirection: "column", gap: "4px", flex: "1 1 auto", minHeight: "0", overflowY: "auto" });
      if (!rows.length) {
        list.appendChild(operationsMake("div", "clive-chart-meta", "Nothing recorded in this range"));
      } else {
        const max = Math.max(1, ...rows.map((r) => r.value));
        rows.forEach((r) => {
          const bar = operationsMake("div", "clive-bar");
          const fill = operationsMake("i");
          fill.style.width = `${(r.value / max) * 100}%`;
          fill.style.background = col;
          let icon = null;
          if (key === "kills") {
            icon = opsLiveMonsterIconCanvas(window.G?.monsters?.[r.name]?.skin || r.name, true);
          } else if (key === "items") {
            icon = operationsMake("b", "clive-bar-item");
            operationsRenderCatalogIcon(icon, r.name);
          }
          const labelName = key === "items" ? operationsCatalogLabel(r.name, r.name) : r.name;
          bar.append(fill, ...(icon ? [icon] : []), operationsMake("span", "clive-bar-name", labelName), operationsMake("span", "", `${operationsChartFormat(r.value)} · ${operationsChartFormat(r.value / days)}/day`));
          list.appendChild(bar);
        });
      }
      makeCard(key, title, histOnly, list);
    });

    requestAnimationFrame(() => draws.forEach((fn) => fn()));
  }
  function opsLiveExpandGraphs(expanded) {
    if (!expanded) {
      opsLiveCloseExpandedGraphs();
      return;
    }
    opsLiveCloseExpandedGraphs();
    const overlay = operationsMake("div");
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483640",
      background: "rgba(8, 10, 15, 0.94)",
      display: "flex",
      flexDirection: "column",
      padding: "16px 20px",
      boxSizing: "border-box",
      gap: "12px",
      overflow: "hidden",
    });
    const top = operationsMake("div");
    Object.assign(top.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      flexShrink: "0",
    });
    const title = operationsMake("div", "", "Live Graphs");
    Object.assign(title.style, {
      fontSize: "16px",
      fontWeight: "700",
      color: "var(--clive-accent)",
      letterSpacing: "0.04em",
      textTransform: "uppercase",
    });
    const closeBtn = operationsMake("button", "clive-icon-btn", "×");
    closeBtn.type = "button";
    closeBtn.title = "Close expanded graphs";
    closeBtn.addEventListener("click", opsLiveCloseExpandedGraphs);
    top.append(title, closeBtn);
    const grid = operationsMake("div");
    grid.dataset.expandedGrid = "1";
    Object.assign(grid.style, {
      flex: "1 1 auto",
      minHeight: "0",
      overflow: "hidden",
      display: "grid",
      gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
      gridTemplateRows: "repeat(2, minmax(0, 1fr))",
      gap: "12px",
    });
    overlay.append(top, grid);
    document.body.appendChild(overlay);
    opsLiveExpandedModal = overlay;
    opsLiveRenderExpandedGraphs(document.getElementById(OPERATIONS_DASHBOARD_ID)?._caracalSnapshots || []);
  }

  /** The full Classic graphs, built once and kept mounted across refreshes. */
  function opsLiveGraphs(snapshots) {
    if (!operationsLiveGraphPanel) {
      operationsLiveGraphPanel = operationsMake("section", "clive-panel clive-graphs");
      const bar = operationsMake("div", "clive-tabs");
      const close = operationsMake("button", "clive-icon-btn", "Close");
      close.type = "button";
      close.addEventListener("click", () => opsLiveExpandGraphs(false));
      bar.appendChild(close);
      operationsLiveGraphPanel.append(bar, operationsGraphsPanel(snapshots), operationsHistoricalPanel());
    }
    operationsLiveGraphPanel.querySelector(".caracal-ops-graphs-panel")._caracalSnapshots = snapshots;
    operationsLiveGraphPanel.querySelector(".caracal-ops-reset-button").disabled = operationsViewOnly;
    return operationsLiveGraphPanel;
  }

  const liveClients = new Map();
  try {
    Object.entries(JSON.parse(window.sessionStorage.getItem(LIVE_CLIENTS_KEY) || "{}"))
      .forEach(([name, client]) => liveClients.set(name, { ...(typeof client === "string" ? { url: client } : client), at: 0 }));
  } catch (_) {}

  function liveClientsSave() {
    try {
      window.sessionStorage.setItem(LIVE_CLIENTS_KEY,
        JSON.stringify(Object.fromEntries(Array.from(liveClients, ([name, { url, before }]) => [name, { url, before }]))));
    } catch (_) {}
  }

  function liveClientFrame(name) {
    return Array.from(document.querySelectorAll("#caracal-live-clients iframe"))
      .find((frame) => frame.dataset.characterName === name);
  }

  function liveClientRelease(name) {
    if (!liveClients.delete(name)) return;
    liveClientFrame(name)?.remove();
    liveClientsSave();
  }

  /** Ends manual control: a character who was paused or stopped before goes back to that, all others back to their scripts. */
  async function liveClientReturn(name, button) {
    const before = liveClients.get(name)?.before;
    if (before === "stopped") return void stopCharacter(name, button);
    if (before !== "paused") return void toggleCharacter(name, button);
    liveClientRelease(name);
    operationsRequestLiveRender();
  }

  /** The Live list leaves out paused characters, but never one who is played by hand. */
  function liveListed(snapshots) {
    if (!snapshots.some((snap) => !snap.paused)) return snapshots;
    return snapshots.filter((snap) => !snap.paused || liveClients.has(snap.name) || liveClientsStarting.has(snap.name));
  }

  /** Repeated on every refresh because a frame may still be loading; only the visible one runs it. */
  function liveBattleTextSync(frame, active, focus, samples = false) {
    const enabled = active && liveBattleTextOn();
    if (!enabled && frame.dataset.battleText !== "1") return;
    frame.dataset.battleText = enabled ? "1" : "0";
    frame.contentWindow?.postMessage({ type: "caracal-battle-text", enabled, focus, samples, options: liveUi.text, colors: mooColors }, new URL(frame.src).origin);
  }

  /** Syncs the Live "Cows" player model swap to a Hub or playable client frame. */
  function liveCowModelsSync(frame, active) {
    const enabled = active && operationsLiveTheme === "cows";
    if (!enabled && frame.dataset.cowModels !== "1") return;
    frame.dataset.cowModels = enabled ? "1" : "0";
    try {
      frame.contentWindow?.postMessage({ type: "caracal-cow-models", enabled }, new URL(frame.src).origin);
    } catch (_) {}
  }

  function liveUiChanged(samples = false) {
    opsWriteStorage(LIVE_UI_KEY, JSON.stringify(liveUi));
    liveUiApply();
    document.querySelectorAll(".clive-hub-frame.is-active, #caracal-live-clients iframe.is-active").forEach((frame) => {
      liveBattleTextSync(frame, true, frame.dataset.hubChar || frame.dataset.characterName, samples);
    });
  }

  const LIVE_UI_ICONS = {
    cleave: [18, 19, "iVBORw0KGgoAAAANSUhEUgAAABIAAAATCAYAAACdkl3yAAABIElEQVR42pWULa7CQBSF74xC9CUVpQl1r0gEhhWgSFgCkj2QsAFI3h5YxBNYNE1qEJVIKoAEEhC4i7rDnUtnBo6bzPTrOWd+FHiUxBHy8fl6V/CNkjjCJI7wsOgg6bDooAQHIRyAiIjbXyT4x5A3Mcj/pO+EaQ45XW72bJFDe3Qy3Qx6R6cJTZDd7Odtst48zE9W4643jXGUzWvvQulGRtQuN1Dk3i5X464F0y43FItUVikAALgi6tBO+rrhrnQoEnUzXe+hrFJr7HUkI3FXBONjcqXk+amXWWOMskqNCw6iO6ho10zhRW654nEkkF9m1XSqm1zRrjVput6/OuIfZ8NW8EBKKeddExF9vZloHGb15QH2/27WY6dCr6JL8rV8AsTiyfHc/VhRAAAAAElFTkSuQmCC"],
    supershot: [22, 22, "iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADEtGw7AAACVElEQVR42q1Vv2vbQBT+ZAwVVMMNCg3ekpLFNoEsbnGnDKGQP6BjSbGaJasDzT/QDMmewTJJV29ZDC10q3+0SyCVPLSxs9kxNkQQCdzpdbDv/GRJTVN6i3TvdN/33nffO2kAYAqDMBtjz9fwH0baFAbV8xm4gQ7X13GGDi1+9C9kmikMOlpZRe7xJLTgBvr06es4G3XwUDLNFAbtLGXx6ol3bxYPIdOkxvV8BgBQGwrkjEmoAjfQsX/diwDxhPg3Y8/XIsBuoOPNxSUAoLxWCJHUhiI2052lLHLGJFSNAuY6F778QMVu4K31Qm2WJKqKBDkiGXPg2lDg+Oc3tNoDPH+2DLva/CsSrnGaL0pgvqn99QZWqQirNHWhXW3ioPwSGP3ZJSkZlGW5wZzAcXoKXA6rVMTo9g6j2zscHn9UcVMYxBtN4wv1fAbbTh/1fCYkByexSkXY1SYATDMHwB0lJUnH+VRajo9u9wqH71/PpWDlbzt9OlpZnVkvG+5eUxh0urFOsqTTjXUCQBW7Qa32gFrtAb07+EBEpN556XIfj6mF8lohBCznrfaAKnZDvSeB8HmKnyr3pevrITm63SsAwPn5JwDA7tYmdrc2FZi0rJyn4roIQMj8jtODfbKHsedr9snelOjmlyIwhUFjz9f2r3tK9whw3GUkD0tWNvZ87fP3Zix4RIq4rF1fV7F6PhP5IcSBJwK7wVzbxTblGsoMk8BTi23Jr0cOWhsK1ZH8oJLA07EXOpNAOQYdArIA+jIBpekMnIAini4/Sv5TREx+TzzuvvgNhN+gzjmCCzEAAAAASUVORK5CYII="],
    heal: [19, 17, "iVBORw0KGgoAAAANSUhEUgAAABMAAAARCAYAAAA/mJfHAAAA60lEQVR42q1UOw7CMAx9rRgjlCELM1dgZGLnAHCDnomdtUN3OrQjV+jcASToZzeTKzdt0oCwFKnOc55fXpoAIoxWhMDw1hqtKE1yCiH01hqtyGhFTdERf9uYHGmSU1N0U0IJ8uAibiCHJPxKGc9xMO7yLAaA57uPAOB2vUPmvliscXkjlUkLbHWRTVZl9ajBeq9GeVv2o3x73AwqV3MKbQIXZhPH+GPMKpMdl7YZfAghB+C8MTaw9J8xxnOxXHg5ZQi9m49XN1hQZTWMVhRLosN5hznCtuwnXvl8db4ELn+MVpOt49f3TDbi/AM+HhE+99SDmgAAAABJRU5ErkJggg=="],
    mana: [8, 20, "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAUCAYAAACwG3xrAAAA/0lEQVR42q2Sr0/DQBTHP9dUnqg4iSgCuRCS+gbJgidB7s+Y4k9AIeamsRuICVKBKgurIzTkECyI3sKS1R/iaOkPAoavuXff73vve7n3BF9QgbQ0YLalABCVeH95XovT+TuTxR1mWwq/IlfPO7K8BODwQMLC8Z4KpL191GR56QQgy0uKj52zVYG0qS5sF6kurAqk9QFmian9mzGAqCx+wsnRPh5AFCqqc5aYVhevW3Uaq9bd7yZEoSIKFQ+vpt3havIGwPHZNaPxqt9Bv+SMxt8x7PXf4IQ2PP7APyds1ks262X/Hy6mT8TDAcmNI+PhoD2T5kRTXdSTrDfqt5X7BIUhfQTgVGRFAAAAAElFTkSuQmCC"],
    coins: [16, 13, "iVBORw0KGgoAAAANSUhEUgAAABAAAAANCAYAAACgu+4kAAAA+klEQVR42p2ToW7DMBCGP0cDAYvUqg0xnMwDy4P2GEHVXmCFBSOTshewgvIk4YXlUWFIUylSAso2EOWUpG7Ajpztu//uP/u3Ymbb1esvC1Y3nRrv1Rx4LT8fUZujLMN1MCmkBrAAy5yquDu769gHk8DmSLgOqJtOKRdYx76zgMRM0rMxP3jOLk/MFfOGzgDsLlLdaSaReJVZAF6EXmbRcd4n7C794e3rcYzMTph4UnmUwOmN6lv3d5LZiZdx9h8jBmUuBxR2SQaS92QEXxK0wennI4gOzocAHfvyVEseIEpb6qZT3qCqKG0J36+L9KviTpS2Ap5I+b9/4Q8rS3dX3woIugAAAABJRU5ErkJggg=="],
  };

  const CAVE_GUIDE_SHOWN_KEY = "caracal-cave-guide-shown";
  /** The daily cave: what the Warrior publishes about the run (caveStatus in TrioCave.55.js) */
  function caveRunNow() {
    const run = operationsStoredObject(operationsStorageSnapshot?.entries, "cstore_droid_trio_cave_v1");
    return run?.phase && run.until > Date.now() ? run : null;
  }
  const caveClock = (ms) => `${Math.floor(Math.max(0, ms) / 60000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, "0")}`;
  const caveItems = (items) => Object.entries(items || {}).map(([id, count]) => `${count}× ${window.G?.items?.[id]?.name || id}`).join(", ") || "none yet";

  const caveFloors = new Map();
  let caveFloorsAt = 0;

  /** The drawing of a cave floor. Only the game clients of the Live view have it, so they are asked until one answers. */
  function caveFloor(key) {
    if (caveFloors.has(key)) return cavePaintFloor(caveFloors.get(key));
    document.querySelectorAll(".clive-hub-frame").forEach((frame) => {
      try { frame.contentWindow?.postMessage({ type: "caracal-zone-map", key }, new URL(frame.src).origin); } catch (_) {}
    });
    return null;
  }
  window.addEventListener("message", (event) => {
    if (event.data?.type !== "caracal-zone-map" || caveFloors.has(event.data.key)) return;
    if (!Array.from(document.querySelectorAll(".clive-hub-frame")).some((frame) => frame.contentWindow === event.source)) return;
    caveFloors.clear();
    caveFloors.set(event.data.key, { geometry: event.data.geometry });
    caveFloorsAt += 1;
  });

  /** Draws the floor at half size once its tile pictures are loaded. */
  function cavePaintFloor(floor) {
    if (floor.canvas) return floor;
    const { tiles, placements, groups, min_x: left, min_y: top, max_x: right, max_y: bottom } = floor.geometry;
    const sets = [...new Set(tiles.map((tile) => tile[0]))].filter((name) => window.G?.tilesets?.[name]?.file);
    if (!sets.length || sets.map((name) => opsLiveLoadTileset(name, () => { caveFloorsAt += 1; })).some((image) => !image)) return null;
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(4096, (right - left) / 2);
    canvas.height = Math.min(4096, (bottom - top) / 2);
    const ctx = canvas.getContext("2d");
    const draw = (entry) => opsLiveDrawTile(ctx, tiles, entry, (x) => (x - left) / 2, (y) => (y - top) / 2, .5, canvas.width, canvas.height, () => {});
    (placements || []).forEach(draw);
    (groups || []).forEach((layer) => Array.isArray(layer) && layer.forEach(draw));
    return Object.assign(floor, { canvas, left, top, width: canvas.width * 2, height: canvas.height * 2 });
  }

  function caveMap(status, floor) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const spots = [...status.rooms, ...status.doors, ...status.team];
    if (!spots.length) return svg;
    const xs = spots.map((spot) => spot.x), ys = spots.map((spot) => spot.y);
    const pad = 260;
    const left = floor ? floor.left : Math.min(...xs) - pad, top = floor ? floor.top : Math.min(...ys) - pad;
    const width = floor ? floor.width : Math.max(...xs) - left + pad, height = floor ? floor.height : Math.max(...ys) - top + pad;
    const unit = floor ? width / 600 : Math.max(width / 600, height / 230);
    svg.setAttribute("viewBox", `${left} ${top} ${width} ${height}`);
    const add = (tag, attributes, text) => {
      const node = document.createElementNS(ns, tag);
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
      if (text) node.textContent = text;
      svg.append(node);
    };
    if (floor) {
      svg.style.height = "auto";
      const picture = document.createElementNS(ns, "foreignObject");
      Object.entries({ x: left, y: top, width, height }).forEach(([key, value]) => picture.setAttribute(key, value));
      Object.assign(floor.canvas.style, { display: "block", width: `${width}px`, height: `${height}px`, filter: "brightness(.75)" });
      picture.append(floor.canvas);
      svg.append(picture);
    }
    const label = (spot, text, fill) => add("text", { x: spot.x, y: spot.y - 11 * unit, fill, "font-size": 10 * unit, "text-anchor": "middle",
      stroke: "#0c0f13", "stroke-width": 3 * unit, "paint-order": "stroke" }, text);
    const route = status.route;
    if (Array.isArray(route) && route.length > 1 && route.every(p =>
      Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) {
      const points = route.map(([x, y]) => x + "," + y).join(" ");
      const path = { points, fill: "none", "stroke-linejoin": "round", "stroke-linecap": "round", "pointer-events": "none" };
      add("polyline", { ...path, stroke: "#10141b", "stroke-width": 3.5 * unit, opacity: .8 });
      add("polyline", { ...path, stroke: "#d7ff3e", "stroke-width": 1.8 * unit, "stroke-dasharray": 4 * unit + " " + 3 * unit });
    }
    status.doors.forEach((door) => {
      add("rect", { x: door.x - 6 * unit, y: door.y - 6 * unit, width: 12 * unit, height: 12 * unit, fill: door.locked ? "#7a3b3b" : "#3d7ad6" });
      label(door, door.down ? (door.locked ? "stairs (locked)" : "stairs") : "way back", "#9fb6d8");
    });
    status.rooms.forEach((room) => {
      const color = room.done ? "#4d5661" : room.id === status.goal ? "#d7ff3e" : room.required ? "#ff9d3a" : "#c9d0d8";
      add("circle", { cx: room.x, cy: room.y, r: 7 * unit, fill: room.done ? color : "none", stroke: color, "stroke-width": 2 * unit });
      label(room, room.name, color);
    });
    status.team.forEach((mate) => add("circle", { cx: mate.x, cy: mate.y, r: 4 * unit,
      fill: mate.rip ? "#777" : /War/i.test(mate.name) ? "#f87171" : /CLR/i.test(mate.name) ? "#ff7ac6" : "#4ade80" }));
    return svg;
  }

  /** A character's picture, for the dashboard windows. */
  window.caracalAvatar = (name, size) => {
    const box = Array.from(document.querySelectorAll(".botUIContainer > .box")).find((candidate) => operationsSnapshot(candidate).name === name);
    if (!box) return null;
    const portrait = operationsMake("div", "caracal-party-portrait"), state = readTileSprite(box), look = { scale: size / 30, width: size, height: size, j: 2 };
    renderTileSprite(box, portrait, state, look);
    ensureSpriteRenderer().then(() => { if (portrait.isConnected) renderTileSprite(box, portrait, state, look); }).catch(() => { });
    return portrait;
  };
  window.caracalCaveMap = (status, run) => caveMap(status, caveFloor(`zone_${run}_${status.floor}`));
  window.caracalAlert = (text) => alertShow(text, alertSettings());
  /** For the button in the Trio Hunt window, which is a script of its own. */
  window.caracalCaveGuide = (above) => {
    document.getElementById("caracal-cave-guide")?.remove();
    caveGuideOpen();
    document.getElementById("caracal-cave-guide").style.zIndex = String((Number(above) || 70) + 1);
  };

  /** Opens the guide by itself once per run; closed by hand it stays closed until the next one. */
  function caveGuideAutoOpen(run) {
    if (!run?.status || !run.run || opsReadStorage(CAVE_GUIDE_SHOWN_KEY, "") === run.run) return false;
    opsWriteStorage(CAVE_GUIDE_SHOWN_KEY, run.run);
    if (!document.getElementById("caracal-cave-guide")) caveGuideOpen();
    return true;
  }

  /** What Daisy's hunts are at, from what the three fighters publish: a sentence on what happens now, and a line for each one's hunt. */
  function huntGuideView(states, now = Date.now(), abandoned = []) {
    const lead = states.find((state) => state.monsterHunt?.options !== undefined || state.monsterHunt?.pursuit !== undefined) || states[0];
    const hunt = lead?.monsterHunt;
    if (!hunt) return { now: "The fighters have not reported yet.", hunts: [], eta: null };
    const { pursuit, visit } = hunt, monster = (id) => window.G?.monsters?.[id]?.name || id, farm = monster(lead.selectedMonster || "its target");
    const boss = lead.bossInterruptActive && monster(lead.bossInterruptActive), done = pursuit ? Math.max(0, pursuit.total - pursuit.remaining) : 0;
    const hunts = states.map((state) => {
      const own = state.monsterHunt?.hunt;
      if (!own) return { who: state.name, status: hunt.enabled === false ? "Hunts are switched off" : "No hunt yet; gets one at the next visit to Daisy" };
      const judged = (hunt.options?.rows || []).find((row) => row.type === own.type && row.holders?.includes(state.name));
      const current = pursuit?.type === own.type && pursuit.holders?.includes(state.name);
      const total = Math.max(own.c, current ? pursuit.total : state.monsterHunt.total || 0);
      const status = own.c <= 0 ? "Finished: goes back to Daisy for the token" : current ? "Hunting now"
        : (abandoned || []).some((entry) => entry.name === state.name && entry.type === own.type && Math.abs(entry.expiresAt - 60000 - own.at - own.ms) < 120000) ? "Given up; runs out by itself"
        : !judged ? "Being looked at" : judged.ok ? `${judged.best ? "Next" : "Waits its turn"}${judged.minutes ? `, about ${judged.minutes} min` : ""}` : `Left to expire: ${judged.reason}`;
      return { who: state.name, type: own.type, name: monster(own.type), left: own.c, total, ends: own.at + own.ms, current: Boolean(current), finished: own.c <= 0, status };
    });
    const free = hunts.filter((entry) => entry.ends && !entry.finished).map((entry) => entry.ends);
    let text;
    if (hunt.enabled === false && !pursuit) text = "Monster Hunts are switched off. Tick them in the Trio Hunt window.";
    else if (boss) text = `Paused: the Trio is at ${boss}. The hunt goes on afterwards.`;
    else if (pursuit) text = `Hunting ${pursuit.name}: ${done} of ${pursuit.total} done.`;
    else if (visit) text = visit.arrived ? "At Daisy: turning in and choosing the next hunt." : visit.purpose === "turnin" ? "Taking the finished hunts to Daisy." : "On the way to Daisy for new hunts.";
    else if (free.length === states.length) text = `None of the held hunts can be done, so the Trio farms ${farm} until one runs out.`;
    else text = hunt.blocked ? `Farming ${farm}; the visit to Daisy waits: ${hunt.blocked}.` : `Farming ${farm}; Daisy is next.`;
    const elapsed = pursuit?.since ? now - pursuit.since : 0;
    return { now: text, hunts, paused: Boolean(boss),
      eta: pursuit && !boss && done >= 3 && elapsed > 30000 ? now + elapsed / done * pursuit.remaining : null,
      next: !pursuit && !visit && !boss && hunt.enabled !== false && free.length === states.length ? Math.min(...free) : null };
  }

  /** Monster Tokens in the bank and all bags. */
  function huntTokens() {
    const entries = operationsStorageSnapshot?.entries, bank = operationsStoredObject(entries, "CaracAL.Bank.v2");
    const slots = [...(bank?.tabs || []).flatMap((tab) => tab.slots || []), ...[MERCHANT_NAME, ...(window.CARACAL_TEAM?.members || [])].flatMap((name) => operationsStoredObject(entries, `${name}.CaracAL.Dashboard.v2`)?.inventory?.slots || [])];
    return slots.reduce((sum, item) => sum + (item?.name === "monstertoken" ? Number(item.q ?? item.quantity) || 1 : 0), 0);
  }

  /** Summarizes token pace, hunt durations, per-character counts, and top monsters for the Stats tab. */
  function huntGuideStats(team, states, savedByChar, tokens, now = Date.now()) {
    const HOUR_MS = 3600000, DAY_MS = 86400000, MIN_RATE_MS = 600000, GOAL = 2000;
    const monster = (id) => window.G?.monsters?.[id]?.name || id;
    const names = [...new Set([...(team || []), ...(states || []).map((s) => s.name), ...Object.keys(savedByChar || {})].filter(Boolean))];
    const byName = new Map((states || []).map((s) => [s.name, s.monsterHunt]));
    const allTurnins = [];
    let teamCompleted = 0, teamTokensEarned = 0, sessionTokens = 0, sessionSince = 0, trackingSince = 0;
    const noteSince = (ts) => { if (Number.isFinite(ts) && ts > 0 && (!trackingSince || ts < trackingSince)) trackingSince = ts; };
    const members = names.map((name) => {
      const saved = savedByChar?.[name] || null, live = byName.get(name) || null;
      const completed = Math.max(Number(saved?.stats?.completed) || 0, Number(live?.completed) || 0);
      const tokensEarned = Math.max(Number(saved?.stats?.tokens) || 0, Number(live?.tokens) || 0);
      const sessionDone = Number(live?.sessionCompleted) || 0;
      const sStart = Number(live?.sessionStartedAt) || 0;
      if (sStart > 0 && (!sessionSince || sStart < sessionSince)) sessionSince = sStart;
      noteSince(saved?.startedAt);
      const turnins = Array.isArray(saved?.turnins) ? saved.turnins.filter((t) => t && Number.isFinite(t.at)) : [];
      for (const entry of turnins) {
        noteSince(entry.at);
        allTurnins.push({ at: entry.at, type: entry.type || null, name });
      }
      teamCompleted += completed;
      teamTokensEarned += tokensEarned;
      sessionTokens += sessionDone;
      return {
        name,
        completed,
        tokensEarned,
        sessionCompleted: sessionDone,
        last1h: turnins.filter((t) => now - t.at <= HOUR_MS).length,
        last24h: turnins.filter((t) => now - t.at <= DAY_MS).length
      };
    });
    const leaderName = (states || []).find((s) => s.monsterHunt?.options !== undefined || s.monsterHunt?.pursuit !== undefined)?.name || names[0] || "";
    const leaderSaved = savedByChar?.[leaderName] || null;
    const leaderStats = leaderSaved?.stats || {};
    const history = Array.isArray(leaderSaved?.history) ? leaderSaved.history.filter((h) => h && Number.isFinite(h.at) && h.type) : [];
    for (const entry of history) noteSince(entry.at);
    const completedHistory = history.filter((h) => h.outcome === "completed");
    const tokens1h = allTurnins.filter((t) => now - t.at <= HOUR_MS).length;
    const tokens24h = allTurnins.filter((t) => now - t.at <= DAY_MS).length;
    const hunts1h = completedHistory.filter((h) => now - h.at <= HOUR_MS).length;
    const hunts24h = completedHistory.filter((h) => now - h.at <= DAY_MS).length;
    const trackedMs = trackingSince ? Math.max(0, now - trackingSince) : 0;
    const windowMs = Math.min(DAY_MS, trackedMs);
    const sessionMs = sessionSince ? Math.max(0, now - sessionSince) : 0;
    let tokensPerHour = null, huntsPerHour = null, rateWindowMs = 0, rateSource = "";
    if (windowMs >= MIN_RATE_MS && (tokens24h > 0 || hunts24h > 0 || windowMs >= 1800000)) {
      const hours = windowMs / HOUR_MS;
      tokensPerHour = tokens24h / hours;
      huntsPerHour = hunts24h / hours;
      rateWindowMs = windowMs;
      rateSource = "window";
    } else if (sessionTokens > 0 && sessionMs >= MIN_RATE_MS) {
      tokensPerHour = sessionTokens / (sessionMs / HOUR_MS);
      rateWindowMs = sessionMs;
      rateSource = "session";
    }
    const durations = completedHistory.map((h) => h.ms).filter((ms) => Number.isFinite(ms) && ms > 0);
    const avgHuntMs = durations.length ? durations.reduce((sum, ms) => sum + ms, 0) / durations.length : null;
    let fastestHunt = null;
    for (const entry of completedHistory) {
      if (!(entry.ms > 0)) continue;
      if (!fastestHunt || entry.ms < fastestHunt.ms) {
        fastestHunt = { type: entry.type, name: monster(entry.type), ms: entry.ms, count: entry.count || 0 };
      }
    }
    const multiHunts = completedHistory.filter((h) => (Number(h.holders) || 1) > 1).length;
    const grouped = new Map();
    const bump = (type, runs, tok, ms, count) => {
      if (!type) return;
      const row = grouped.get(type) || { type, name: monster(type), runs: 0, tokens: 0, kills: 0, minCount: 0, maxCount: 0, totalMs: 0, timedRuns: 0, timedKills: 0, timedKillMs: 0 };
      const c = Number(count) || 0;
      row.runs += runs;
      row.tokens += tok;
      if (c > 0) {
        row.kills += c;
        row.minCount = row.minCount ? Math.min(row.minCount, c) : c;
        row.maxCount = Math.max(row.maxCount, c);
      }
      if (ms > 0) {
        row.totalMs += ms;
        row.timedRuns += 1;
        if (c > 0) {
          row.timedKills += c;
          row.timedKillMs += ms;
        }
      }
      grouped.set(type, row);
    };
    if (completedHistory.length) {
      for (const entry of completedHistory) bump(entry.type, 1, Math.max(1, Number(entry.holders) || 1), entry.ms, entry.count);
    } else {
      for (const entry of allTurnins) bump(entry.type, 1, 1, 0, 0);
    }
    const topMonsters = [...grouped.values()]
      .map((row) => ({
        ...row,
        avgMs: row.timedRuns ? row.totalMs / row.timedRuns : null,
        killsPerMin: row.timedKillMs > 0 ? row.timedKills / (row.timedKillMs / 60000) : null
      }))
      .sort((a, b) => b.tokens - a.tokens || b.kills - a.kills || b.runs - a.runs || a.name.localeCompare(b.name))
      .slice(0, 6);
    const idle = (Array.isArray(leaderSaved?.idle) ? leaderSaved.idle : []).filter((span) => span?.ms >= 60000 && now - span.at - span.ms <= DAY_MS)
      .map((span) => ({ at: span.at, ms: span.ms, why: (span.why || []).map((entry) => `${monster(entry.type)}: ${entry.reason}`) }));
    const remaining = Math.max(0, GOAL - tokens);
    const seen = Number(leaderStats.seen) || 0;
    return {
      tokens,
      goal: GOAL,
      remaining,
      pct: Math.min(100, (tokens / GOAL) * 100),
      etaHours: remaining > 0 && tokensPerHour > 0 ? remaining / tokensPerHour : null,
      tokensPerHour,
      huntsPerHour,
      rateWindowMs,
      rateSource,
      tokens1h,
      tokens24h,
      hunts1h,
      hunts24h,
      sessionTokens,
      sessionMs,
      avgHuntMs,
      fastestHunt,
      multiHunts,
      teamCompleted,
      teamTokensEarned,
      seen,
      accepted: Number(leaderStats.accepted) || 0,
      skipped: Number(leaderStats.skipped) || 0,
      abandoned: Number(leaderStats.abandoned) || 0,
      expired: Number(leaderStats.expired) || 0,
      doneRate: seen > 0 ? Math.min(100, Math.round((teamCompleted / seen) * 100)) : null,
      members,
      topMonsters,
      idle,
      idleMs: idle.reduce((sum, span) => sum + span.ms, 0),
      trackingSince
    };
  }

  const huntDurationText = (ms) => {
    const sec = Math.max(0, Math.round(ms / 1000));
    const min = Math.floor(sec / 60), rem = sec % 60;
    return min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : min > 0 ? `${min}m ${String(rem).padStart(2, "0")}s` : `${rem}s`;
  };
  const huntEtaLong = (hours) => {
    if (!Number.isFinite(hours) || hours <= 0) return "—";
    if (hours >= 48) return `~${Math.floor(hours / 24)}d ${Math.round(hours % 24)}h`;
    if (hours >= 1) return `~${hours.toFixed(1)}h`;
    return `~${Math.max(1, Math.round(hours * 60))}m`;
  };
  const huntWindowText = (ms, source) => {
    if (source === "session") return "This session";
    if (ms >= 23.5 * 3600000) return "Last 24h";
    if (ms >= 3600000) return `Last ${(ms / 3600000).toFixed(1)}h`;
    return `Last ${Math.max(1, Math.round(ms / 60000))}m`;
  };

  /** For the button in the Trio Hunt window. */
  window.caracalHuntGuide = (above) => {
    document.getElementById("caracal-hunt-guide")?.remove();
    huntGuideOpen();
    document.getElementById("caracal-hunt-guide").style.zIndex = String((Number(above) || 70) + 1);
  };

  function huntGuideOpen() {
    const TAB_KEY = "caracal-hunt-guide-tab";
    const TABS = [["hunts", "Hunts"], ["log", "What happened"], ["stats", "Stats"]];
    let activeTab = opsReadStorage(TAB_KEY, "hunts");
    if (!TABS.some(([id]) => id === activeTab)) activeTab = "hunts";
    const panel = operationsMake("section", "clive-ui-settings clive-cave-guide");
    panel.id = "caracal-hunt-guide";
    const head = operationsMake("div", "clive-ui-head"), close = operationsMake("button", "clive-ui-btn", "×"), body = operationsMake("div", "clive-ui-body");
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => panel.remove());
    head.append(operationsMake("strong", "", "Daisy's Monster Hunts"), close);
    const tabBar = operationsMake("div", "clive-guide-tabs");
    const tabButtons = new Map();
    for (const [id, label] of TABS) {
      const btn = operationsMake("button", `clive-guide-tab${id === activeTab ? " is-active" : ""}`, label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        if (activeTab === id) return;
        activeTab = id;
        opsWriteStorage(TAB_KEY, id);
        for (const [tid, node] of tabButtons) node.classList.toggle("is-active", tid === id);
        shown = "";
        body.scrollTop = 0;
        fill();
      });
      tabButtons.set(id, btn);
      tabBar.append(btn);
    }
    panel.append(head, tabBar, body);
    document.body.append(panel);
    resizableWindow(panel, head, "caracal-window-hunt-guide");
    let shown = "", clocks = [];
    const fill = () => {
      if (!panel.isConnected) { clearInterval(timer); return; }
      const entries = operationsStorageSnapshot?.entries, team = window.CARACAL_TEAM?.members || [];
      const states = team.map((name) => operationsStoredObject(entries, `${name}.Trio.state`)).filter((state) => state?.monsterHunt && Date.now() - state.updatedAt < 120000);
      const savedByChar = Object.fromEntries(team.map((name) => [name, operationsStoredObject(entries, `${name}.Trio.monsterHunt`)]));
      const saved = savedByChar[LEADER_NAME] || operationsStoredObject(entries, `${LEADER_NAME}.Trio.monsterHunt`);
      const now = Date.now(), view = huntGuideView(states, now, saved?.abandoned), tokens = huntTokens();
      const stats = huntGuideStats(team, states, savedByChar, tokens, now);
      const key = activeTab === "hunts"
        ? JSON.stringify(["hunts", view.now, view.hunts.map((entry) => ({ ...entry, ends: Math.round(entry.ends / 5000) })), stats.teamCompleted, stats.skipped, tokens, Boolean(view.eta), Boolean(view.next)])
        : activeTab === "log"
          ? JSON.stringify(["log", saved?.log?.length || 0, saved?.log?.[0]?.at || 0, saved?.log?.[0]?.text || ""])
          : JSON.stringify(["stats", tokens, stats.teamCompleted, stats.tokens1h, stats.tokens24h, stats.hunts24h, stats.sessionTokens, stats.seen, stats.skipped, stats.abandoned, stats.expired, Math.floor(now / 15000), stats.topMonsters.map((m) => [m.type, m.runs, m.tokens, m.kills])]);
      if (key !== shown) {
        shown = key;
        clocks = [];
        const scroll = body.scrollTop, parts = [];
        if (activeTab === "hunts") {
          parts.push(operationsMake("div", "clive-ui-title", view.now));
          const facts = operationsMake("div", "clive-cave-facts");
          const fact = (name, value) => {
            const node = operationsMake("span", "", `${name} `);
            node.append(operationsMake("b", "", value));
            facts.append(node);
            return node.lastChild;
          };
          if (view.eta) clocks.push([fact("Done in about", ""), () => huntGuideView(states).eta]);
          if (view.next) clocks.push([fact("New hunt in", ""), () => view.next]);
          fact("Monster Tokens", `${tokens.toLocaleString()} of 2,000 for a Network Card`);
          if (stats.teamCompleted || stats.skipped) fact("Hunts", `${stats.teamCompleted} done, ${stats.skipped} left alone`);
          parts.push(facts);
          for (const entry of view.hunts) {
            const row = operationsMake("div", `clive-hunt${entry.current ? " is-now" : ""}`), icon = operationsMake("span", "clive-hunt-icon"), time = operationsMake("time", "");
            if (entry.type) operationsRenderTrackerIcon(icon, entry.type);
            row.append(icon, operationsMake("b", "", entry.type ? `${entry.who}: ${entry.finished ? entry.name : `${entry.left} × ${entry.name}`}` : entry.who), time);
            if (entry.current && entry.total > 0) {
              const bar = operationsMake("span", "clive-hunt-bar"), part = operationsMake("i");
              part.style.width = `${100 * (entry.total - entry.left) / entry.total}%`;
              bar.append(part);
              row.append(bar);
            }
            row.append(operationsMake("small", "", entry.status));
            if (entry.ends) clocks.push([time, () => entry.ends]);
            parts.push(row);
          }
        } else if (activeTab === "log") {
          if (!saved?.log?.length) parts.push(operationsMake("div", "clive-cave-line", "Nothing to report yet."));
          for (const entry of saved?.log || []) {
            const row = operationsMake("div", "clive-cave-line");
            row.append(operationsMake("time", "", liveLogClock.format(new Date(entry.at))), document.createTextNode(entry.text));
            parts.push(row);
          }
        } else {
          const goal = operationsMake("div", "clive-hunt-goal"), goalHead = operationsMake("div", "clive-hunt-goal-head");
          const goalTitle = operationsMake("span", "", "Network Card ");
          goalTitle.append(operationsMake("b", "", `${stats.tokens.toLocaleString()} / ${stats.goal.toLocaleString()}`));
          const goalMeta = stats.remaining === 0 ? "Ready to trade!" : `${stats.pct.toFixed(1)}% · ${stats.remaining.toLocaleString()} to go${stats.etaHours ? ` · ETA ${huntEtaLong(stats.etaHours)}` : ""}`;
          goalHead.append(goalTitle, operationsMake("small", "", goalMeta));
          const goalBar = operationsMake("span", "clive-hunt-bar"), goalFill = operationsMake("i");
          goalFill.style.width = `${stats.pct}%`;
          goalBar.append(goalFill);
          goal.append(goalHead, goalBar);
          parts.push(goal);

          const cards = operationsMake("div", "clive-hunt-cards");
          const addCard = (label, value, sub) => {
            const card = operationsMake("div", "clive-hunt-card");
            card.append(operationsMake("span", "", label), operationsMake("strong", "", value), operationsMake("small", "", sub));
            cards.append(card);
          };
          const rateSub = stats.tokensPerHour !== null ? huntWindowText(stats.rateWindowMs, stats.rateSource) : "Needs more data";
          addCard("Tokens / hr", stats.tokensPerHour !== null ? stats.tokensPerHour.toFixed(1) : "—", rateSub);
          addCard("Hunts / hr", stats.huntsPerHour !== null ? stats.huntsPerHour.toFixed(1) : "—", stats.huntsPerHour !== null ? `${stats.hunts24h} in 24h · ${stats.hunts1h} in 1h` : "Needs more data");
          addCard("Avg hunt", stats.avgHuntMs ? huntDurationText(stats.avgHuntMs) : "—", stats.fastestHunt ? `Best ${huntDurationText(stats.fastestHunt.ms)} (${stats.fastestHunt.count ? `${stats.fastestHunt.count} × ` : ""}${stats.fastestHunt.name})` : "No timed hunts yet");
          addCard("Last 24h", `${stats.tokens24h}`, `${stats.tokens1h} in the last hour`);
          addCard("This session", `${stats.sessionTokens}`, stats.sessionMs >= 60000 ? `${huntDurationText(stats.sessionMs)} uptime` : "Just started");
          addCard("Team total", `${stats.teamCompleted}`, stats.doneRate !== null ? `${stats.doneRate}% of ${stats.seen} seen` : "All-time turn-ins");
          parts.push(cards);

          parts.push(operationsMake("div", "clive-ui-title", "Hunt outcomes"));
          const outcomes = operationsMake("div", "clive-cave-facts");
          const outFact = (label, value) => {
            const node = operationsMake("span", "", `${label} `);
            node.append(operationsMake("b", "", String(value)));
            outcomes.append(node);
          };
          outFact("Seen", stats.seen);
          outFact("Attempted", stats.accepted);
          outFact("Left alone", stats.skipped);
          outFact("Abandoned", stats.abandoned);
          outFact("Expired", stats.expired);
          if (stats.multiHunts) outFact("Multi-token hunts", stats.multiHunts);
          parts.push(outcomes);

          parts.push(operationsMake("div", "clive-ui-title", `Time without a hunt: ${stats.idle.length ? huntDurationText(stats.idleMs) : "none"} in 24h`));
          for (const span of stats.idle.slice(0, 5)) {
            const row = operationsMake("div", "clive-cave-line");
            row.append(operationsMake("time", "", liveLogClock.format(new Date(span.at))), document.createTextNode(`${huntDurationText(span.ms)}. ${span.why.join("; ")}`));
            parts.push(row);
          }

          if (stats.members.length) {
            parts.push(operationsMake("div", "clive-ui-title", "By character"));
            for (const member of stats.members) {
              const row = operationsMake("div", "clive-hunt-stat-row");
              const left = operationsMake("div", "");
              left.append(operationsMake("b", "", member.name), operationsMake("small", "", ` · ${member.sessionCompleted} this session · ${member.last24h} in 24h`));
              row.append(left, operationsMake("span", "clive-hunt-stat-val", `${member.completed} tokens`));
              parts.push(row);
            }
          }

          parts.push(operationsMake("div", "clive-ui-title", "Top hunted monsters"));
          if (!stats.topMonsters.length) {
            parts.push(operationsMake("div", "clive-cave-line", "Completed hunts will show up here as they finish."));
          } else {
            for (const mon of stats.topMonsters) {
              const row = operationsMake("div", "clive-hunt-mon"), icon = operationsMake("span", "clive-hunt-icon");
              operationsRenderTrackerIcon(icon, mon.type);
              row.append(icon, operationsMake("b", "", mon.name), operationsMake("span", "clive-hunt-stat-val", `${mon.tokens} token${mon.tokens === 1 ? "" : "s"}`));
              const countText = mon.kills > 0
                ? (mon.runs > 1 && mon.minCount !== mon.maxCount
                  ? ` · ${mon.kills.toLocaleString()} kills (${mon.minCount}–${mon.maxCount})`
                  : ` · ${mon.kills.toLocaleString()} kills`)
                : "";
              const speedText = mon.killsPerMin ? ` · ${mon.killsPerMin >= 10 ? mon.killsPerMin.toFixed(0) : mon.killsPerMin.toFixed(1)}/min` : "";
              const timeText = mon.avgMs ? ` · ${mon.runs > 1 ? "avg " : ""}${huntDurationText(mon.avgMs)}` : "";
              row.append(operationsMake("small", "", `${mon.runs} hunt${mon.runs === 1 ? "" : "s"}${countText}${speedText}${timeText}`));
              parts.push(row);
            }
          }
        }
        body.replaceChildren(...parts);
        body.scrollTop = scroll;
      }
      for (const [node, at] of clocks) node.textContent = caveClock((at() || Date.now()) - Date.now());
    };
    const timer = setInterval(fill, 1000);
    fill();
  }

  /** The Witch's Cipher in plain numbers, from what the Warrior and the Merchant report. Null before the first round. */
  function witchGuideView(round, brew, now = Date.now()) {
    if (!round?.id) return null;
    const own = brew?.id === round.id ? brew : null, phase = now >= round.end ? "over" : now < round.gatherEnd ? "gathering" : "brewing", monster = (id) => window.G?.monsters?.[id]?.name || id, item = (id) => operationsCatalogLabel(id, id);
    const kinds = (round.kinds || []).map((kind) => ({ ...kind, label: item(kind.name), from: kind.types.map(monster).join(", "), current: phase === "gathering" && round.gather?.name === kind.name, enough: kind.stock >= round.goal }));
    const trio = phase === "over" ? "Back on its own target" : phase === "brewing" ? "Done gathering, back on its own target" : round.gather ? `Getting ${item(round.gather.name)} from ${monster(round.gather.type)}`
      : !round.wanted ? "Stays on its target: Witch's Cipher is switched off in Trio Hunt" : kinds.every((kind) => kind.enough) ? "Has enough of everything" : "Went for each ingredient once, back on its own target";
    return { phase, until: phase === "gathering" ? round.gatherEnd : round.end, kinds, trio, merchant: own?.step || (phase === "over" ? "Did not brew this time" : "Goes to the Witch when gathering ends"),
      left: own && round.left !== null ? Math.min(round.left, 5 - own.mixes.length) : round.left, parcels: own?.parcels || 0, cracked: Boolean(own?.cracked), brewed: own?.mixes || [],
      past: [...(own || !brew?.id ? [] : [{ at: brew.at, mixes: brew.mixes.length, parcels: brew.parcels, cracked: brew.cracked }]), ...(brew?.past || [])] };
  }
  const witchRecord = (name) => operationsStoredObject(operationsStorageSnapshot?.entries, `cstore_droid_${name}_witch_v1`);

  /** Opens by itself once per round; closed by hand it stays closed until the next one. */
  function witchGuideAutoOpen() {
    const round = witchRecord("trio"), key = "caracal-witch-guide-shown";
    if (!round?.id || Date.now() >= round.end || opsReadStorage(key, "") === String(round.id)) return;
    opsWriteStorage(key, String(round.id));
    if (!document.getElementById("caracal-witch-guide")) witchGuideOpen();
  }

  function witchGuideOpen(toggle) {
    const open = document.getElementById("caracal-witch-guide");
    if (open) { open.remove(); if (toggle) return; }
    const panel = operationsMake("section", "clive-ui-settings clive-cave-guide"), head = operationsMake("div", "clive-ui-head"), close = operationsMake("button", "clive-ui-btn", "×"), body = operationsMake("div", "clive-ui-body");
    panel.id = "caracal-witch-guide";
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => panel.remove());
    head.append(operationsMake("strong", "", "Witch's Cipher"), close);
    panel.append(head, body);
    document.body.append(panel);
    resizableWindow(panel, head, "caracal-window-witch-guide");
    const picture = (name) => {
      const icon = operationsMake("span", "clive-witch-icon");
      icon.title = operationsCatalogLabel(name, name);
      if (!operationsRenderCatalogIcon(icon, operationsCatalogDefinition(name)?.skin || name, { name })) icon.textContent = icon.title.slice(0, 2).toUpperCase();
      return icon;
    };
    let shown = "", clock = null, until = 0;
    const fill = () => {
      if (!panel.isConnected) { clearInterval(timer); return; }
      const round = witchRecord("trio"), brew = witchRecord("merchant"), view = witchGuideView(round, brew);
      if (clock) clock.textContent = caveClock(until - Date.now());
      const key = JSON.stringify([view, round?.board, round?.possible, Boolean(operationsCatalogDefinition("gloomfeather"))]);
      if (key === shown) return;
      shown = key;
      const scroll = body.scrollTop, parts = [], line = (text) => parts.push(operationsMake("div", "clive-cave-line", text)), title = (text) => parts.push(operationsMake("div", "clive-ui-title", text));
      clock = null;
      if (!view) line("No round has been seen yet. This window opens by itself when one starts.");
      else {
        const facts = operationsMake("div", "clive-cave-facts"), fact = (name, value) => { const node = operationsMake("span", "", `${name} `); node.append(operationsMake("b", "", value)); facts.append(node); return node.lastChild; };
        fact("Now", { gathering: "Gathering", brewing: "Brewing", over: "Over" }[view.phase]);
        if (view.phase !== "over") { until = view.until; clock = fact(view.phase === "gathering" ? "Ingredients drop for" : "Brewing ends in", caveClock(until - Date.now())); }
        fact("Trio", view.trio);
        fact("Merchant", view.merchant);
        if (Number.isFinite(view.left)) fact("Mixes left today", String(view.left));
        fact("Witch's Parcels", String(view.parcels));
        if (view.cracked) fact("Recipe", "cracked!");
        parts.push(facts);
        title("Ingredients");
        view.kinds.forEach((kind) => {
          const row = operationsMake("div", `clive-witch-row${kind.current ? " is-goal" : ""}`), text = operationsMake("div"), bar = operationsMake("i"), fillBar = operationsMake("i");
          text.append(operationsMake("b", "", kind.label), operationsMake("small", "", `from ${kind.from}`));
          fillBar.style.width = `${Math.min(100, kind.stock / round.goal * 100)}%`;
          bar.append(fillBar);
          row.append(picture(kind.name), text, bar, operationsMake("strong", "", `${kind.stock}${kind.enough ? " ✓" : ` / ${round.goal}`}`));
          parts.push(row);
        });
        const mixRow = (mix, right, note = "") => {
          const row = operationsMake("div", "clive-witch-mix");
          row.append(...mix.map(picture), operationsMake("b", "", Number.isFinite(right) ? `${right} in the right place` : "brewed"), operationsMake("small", "", note));
          parts.push(row);
        };
        title("What the Merchant brewed");
        if (!view.brewed.length) line(view.phase === "over" ? "Nothing in this round." : "Nothing yet.");
        view.brewed.forEach((entry) => mixRow(entry.mix, entry.right, entry.parcels ? `${entry.parcels} Parcel${entry.parcels > 1 ? "s" : ""}` : ""));
        title(`Clues of the whole server · ${round.possible === 1 ? "1 recipe fits" : `${Number(round.possible).toLocaleString()} recipes still fit`}`);
        if (round.cracked) line(`${round.cracked.by} cracked the last recipe; this board is for a new one.`);
        if (!round.board?.length) line("Nobody has brewed yet.");
        [...(round.board || [])].reverse().slice(0, 8).forEach((entry) => mixRow(entry.mix, entry.right));
      }
      title("How it works");
      line("For the first 20 minutes some monsters drop four ingredients. The Trio goes there before anything else and returns to its hunt afterwards.");
      line("Then the Merchant brews at the Witch. A mix has five ingredients, and she only says how many are in the right place. Every one in the right place pays a Witch's Parcel; cracking the recipe pays 50.");
      if (view?.past.length) {
        title("Earlier rounds");
        view.past.slice(0, 5).forEach((entry) => line(`${new Date(entry.at).toLocaleDateString([], { month: "short", day: "numeric" })}: ${entry.mixes} mixes, ${entry.parcels} Witch's Parcels${entry.cracked ? ", recipe cracked" : ""}`));
      }
      body.replaceChildren(...parts);
      body.scrollTop = scroll;
    };
    const timer = setInterval(fill, 1000);
    fill();
    void Promise.allSettled([operationsLoadCatalog(), ensureSpriteRenderer()]).then(() => { shown = ""; fill(); });
  }

  function caveGuideOpen() {
    const open = document.getElementById("caracal-cave-guide");
    if (open) { open.remove(); return; }
    const panel = operationsMake("section", "clive-ui-settings clive-cave-guide");
    panel.id = "caracal-cave-guide";
    const head = operationsMake("div", "clive-ui-head");
    const close = operationsMake("button", "clive-ui-btn", "×");
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => panel.remove());
    head.append(operationsMake("strong", "", "Cave of Many Dreams"), close);
    const body = operationsMake("div", "clive-ui-body");
    panel.append(head, body);
    document.body.append(panel);
    resizableWindow(panel, head, "caracal-window-cave-guide");
    let shown = "";
    let timeNode = null;
    const fill = () => {
      if (!panel.isConnected) { clearInterval(timer); return; }
      const run = caveRunNow();
      const status = run?.status;
      if (timeNode && status) timeNode.textContent = caveClock(status.ends - Date.now());
      const past = operationsStoredValue(operationsStorageSnapshot?.entries?.cstore_droid_trio_cave_history_v1);
      const floor = status ? caveFloor(`zone_${run.run}_${status.floor}`) : null;
      const key = JSON.stringify([run?.phase, run?.at, past?.[0]?.at, caveFloorsAt, Boolean(floor)]);
      if (key === shown) return;
      shown = key;
      const scroll = body.scrollTop;
      const parts = [];
      const title = (text) => parts.push(operationsMake("div", "clive-ui-title", text));
      const line = (at, text) => {
        const row = operationsMake("div", "clive-cave-line");
        row.append(operationsMake("time", "", at ? liveLogClock.format(new Date(at)) : ""), document.createTextNode(text));
        parts.push(row);
      };
      timeNode = null;
      if (status) {
        const facts = operationsMake("div", "clive-cave-facts");
        const fact = (name, value) => {
          const node = operationsMake("span", "", `${name} `);
          node.append(operationsMake("b", "", value));
          facts.append(node);
          return node.lastChild;
        };
        fact("Floor", `${status.floor + 1} of 3`);
        timeNode = fact("Time left", caveClock(status.ends - Date.now()));
        fact("Now", status.choice ? `deciding: ${status.choice}` : status.doing || "entering");
        fact("Amber", String(status.amber));
        if (status.day) fact("Found today", `${status.day[0]} of ${status.day[1]}`);
        fact("Cave gold", Number(status.gold).toLocaleString());
        fact("Warrior deaths", String(status.deaths));
        fact("Items", caveItems(status.items));
        parts.push(facts, caveMap(status, floor));
        title(`Rooms on this floor: ${status.rooms.filter((room) => room.done).length} of ${status.rooms.length} done`);
        const rooms = operationsMake("div", "clive-cave-rooms");
        status.rooms.forEach((room) => {
          const goal = room.id === status.goal && !room.done;
          rooms.append(operationsMake("span", room.done ? "is-done" : goal ? "is-goal" : "",
            `${room.done ? "✓" : goal ? "➤" : "○"} ${room.name}${!room.done && room.required ? " (opens stairs)" : ""}${room.skipped && !room.done ? " (skipped for now)" : ""}`));
        });
        parts.push(rooms);
        title("What happened");
        if (!status.log?.length) line(0, "Nothing to report yet.");
        (status.log || []).forEach((entry) => line(entry.at, entry.text));
      } else {
        parts.push(operationsMake("div", "clive-cave-facts", !run ? "No run right now." : run.phase === "gather" ? "The Trio is on its way to the cave."
          : run.phase === "leave" ? "The Trio is leaving the cave." : "The Trio is in the cave. Details come with the next bot restart."));
      }
      if (Array.isArray(past) && past.length) {
        title("Earlier runs");
        past.slice(0, 5).forEach((entry) => parts.push(operationsMake("div", "clive-cave-line",
          `${new Date(entry.at).toLocaleDateString([], { month: "short", day: "numeric" })}: floor ${entry.floor}, ${entry.amber} Amber, ${caveItems(entry.items)}, ${entry.deaths} Warrior deaths`)));
      }
      body.replaceChildren(...parts);
      body.scrollTop = scroll;
    };
    const timer = setInterval(fill, 1000);
    fill();
  }

  const ALERTS_KEY = "caracal-alerts";
  const ALERT_RULES = [["death", "A character dies"], ["offline", "A character stops reporting for two minutes"], ["drop", "A valuable drop (100,000 gold or more, and keys)"], ["boss", "A boss ticked in Trio Hunt appears on your server"],
    ["potions", "Potions are nearly gone"], ["hunt", "A Monster Hunt is finished or lost"], ["cave", "The daily cave starts or ends"]];
  const ALERT_KEYS = ["cryptkey", "tombkey", "frozenkey", "spiderkey"];
  let alertsPrevious = null, alertsBosses = { at: 0, live: [] };

  function alertSettings() {
    const saved = (() => { try { return JSON.parse(opsReadStorage(ALERTS_KEY, "")) || {}; } catch (_) { return {}; } })();
    return { on: saved.on === true, sound: saved.sound === true, system: saved.system === true, rules: { death: true, offline: true, drop: true, boss: true, potions: true, hunt: false, cave: false, ...saved.rules } };
  }

  /** What the alerts look at, taken out of the shared storage. */
  function alertView(entries, bosses, value, now = Date.now()) {
    const read = (key) => operationsStoredObject(entries, key), team = [...(window.CARACAL_TEAM?.members || []), MERCHANT_NAME], states = {};
    for (const name of team) {
      const state = name === MERCHANT_NAME ? read(`${name}.CaracAL.Dashboard.v2`) : read(`${name}.Trio.state`);
      if (state?.updatedAt) states[name] = { rip: !!state.rip, offline: now - Number(state.updatedAt) > 120000, low: Number.isFinite(state.hpPotionCount) && Math.min(state.hpPotionCount, state.mpPotionCount) < 100 };
    }
    const ticked = read(`${LEADER_NAME}.Trio.state`)?.interruptBossTypes || {}, history = read(`${LEADER_NAME}.Trio.monsterHunt`)?.history || [];
    const drops = (read("CaracAL.Loot.v2")?.events || []).filter((event) => value(event.item) >= 100000 || ALERT_KEYS.includes(event.item));
    return { states, drops, hunts: history.slice(0, 20), bosses: bosses.filter((boss) => ticked[boss.id]), cave: !!read("cstore_droid_trio_cave_v1")?.status };
  }

  /** The messages for what changed between two looks: [rule, text]. The first look only remembers. */
  function alertChanges(before, after, itemName, monsterName) {
    if (!before) return [];
    const out = [];
    for (const [name, state] of Object.entries(after.states)) {
      const old = before.states[name];
      if (!old) continue;
      if (state.rip && !old.rip) out.push(["death", `${name} died`]);
      if (state.offline && !old.offline) out.push(["offline", `${name} has not reported for two minutes`]);
      if (state.low && !old.low) out.push(["potions", `${name} has less than 100 potions left`]);
    }
    const newest = Math.max(0, ...before.drops.map((event) => event.at)), lastHunt = Math.max(0, ...before.hunts.map((hunt) => hunt.at));
    for (const event of after.drops) if (event.at > newest) out.push(["drop", `${event.characterName} found ${event.quantity > 1 ? event.quantity + " × " : ""}${itemName(event.item)}`]);
    for (const hunt of after.hunts) if (hunt.at > lastHunt) out.push(["hunt", `Hunt ${hunt.outcome === "completed" ? "done" : "lost"}: ${hunt.count} × ${monsterName(hunt.type)}`]);
    for (const boss of after.bosses) if (!before.bosses.some((old) => old.id === boss.id)) out.push(["boss", `${boss.name} is here`]);
    if (after.cave !== before.cave) out.push(["cave", after.cave ? "The daily cave has started" : "The daily cave is over"]);
    return out;
  }

  function alertBeep() {
    try {
      const audio = alertBeep.audio ||= new AudioContext(), at = audio.currentTime;
      void audio.resume();
      [660, 880].forEach((pitch, index) => {
        const tone = audio.createOscillator(), volume = audio.createGain();
        tone.frequency.value = pitch;
        volume.gain.setValueAtTime(0.12, at + index * 0.16);
        volume.gain.exponentialRampToValueAtTime(0.001, at + index * 0.16 + 0.15);
        tone.connect(volume).connect(audio.destination);
        tone.start(at + index * 0.16);
        tone.stop(at + index * 0.16 + 0.16);
      });
    } catch (_) { }
  }

  function alertShow(text, settings) {
    let stack = document.getElementById("caracal-alerts-stack");
    if (!stack) {
      stack = operationsMake("div");
      stack.id = "caracal-alerts-stack";
      stack.setAttribute("role", "status");
      Object.assign(stack.style, { position: "fixed", left: "50%", top: "14px", transform: "translateX(-50%)", zIndex: "2147483647", display: "grid", gap: "6px", maxWidth: "min(460px, calc(100vw - 24px))" });
      document.body.append(stack);
    }
    const toast = operationsMake("button", "", text);
    toast.type = "button";
    toast.title = "Close";
    Object.assign(toast.style, { padding: "9px 14px", border: "1px solid #ffd23f", borderRadius: "8px", background: "rgba(16,18,24,.96)", color: "#fff", font: "14px system-ui, sans-serif", textAlign: "left", cursor: "pointer", boxShadow: "0 5px 20px #000a" });
    toast.addEventListener("click", () => toast.remove());
    stack.append(toast);
    while (stack.children.length > 5) stack.firstChild.remove();
    setTimeout(() => toast.remove(), 12000);
    if (settings.sound) alertBeep();
    if (settings.system && document.hidden && window.Notification?.permission === "granted") new Notification("CaracAL+", { body: text });
  }

  async function alertsTick() {
    const settings = alertSettings();
    if (!settings.on) { alertsPrevious = null; return; }
    const entries = operationsStorageSnapshot?.entries;
    if (!entries) return;
    if (settings.rules.boss && Date.now() - alertsBosses.at > 25000) {
      alertsBosses.at = Date.now();
      await operationsFetchJsonDeadline("/pi-monitor/spectator/snapshot?timers=1", { cache: "no-store" }, 4500)
        .then(({ payload }) => { alertsBosses.live = (payload.realms || []).flatMap((realm) => realm.bosses || []).filter((boss) => boss.live); }).catch(() => {});
    }
    const after = alertView(entries, alertsBosses.live, (name) => Number(window.G?.items?.[name]?.g) || 0);
    alertChanges(alertsPrevious, after, (name) => window.G?.items?.[name]?.name || name, (type) => window.G?.monsters?.[type]?.name || type)
      .filter(([rule]) => settings.rules[rule]).forEach(([, text]) => alertShow(text, settings));
    alertsPrevious = after;
  }
  setInterval(() => { void alertsTick(); }, 5000);

  const WINDOW_GROUPS = [
    { title: "📚 Compendium", tabs: [["bestiary", "Bestiary"], ["catalog", "Catalog"], ["drop-calculator", "Drops"], ["skills", "Skills"]] },
    { title: "🛡️ Gear", tabs: [["trio-gear", "Equipped"], ["gear-tiers", "Gear Tiers"]] },
    { title: "🧳 Characters & Storage", tabs: [["alts", "Characters"], ["logistics", "Logistics"]] },
    { title: "UI & Alerts", tabs: [["ui", "Appearance & HUD", () => liveUiSettingsOpen(), "caracal-ui-settings"], ["alerts", "Alerts & Rules", () => alertsOpen(), "caracal-alerts"]] },
    { title: "System", tabs: [["resources", "Resources", () => openResourcePanel(), "pi-resource-panel"], ["update", "Updates", () => openClientUpdateCheck(), "pi-client-update-panel"], ["script-storage", "Storage"]] },
  ];
  /** Puts the window of another tab in the place of this one, just as big. */
  async function switchWindow(panel, [id, label, opener, elementId]) {
    const find = () => elementId ? document.getElementById(elementId) : document.querySelector(`.pi-script-dashboard-window[data-pi-dashboard-id="${id}"]`);
    const { left, top, width, height } = panel.getBoundingClientRect();
    find()?.remove();
    if (opener) opener();
    else operationsOpenScriptDashboard(id, label);
    let next = find();
    for (let tries = 0; !next && tries < 100; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      next = find();
    }
    if (!next) return;
    Object.assign(next.style, { transform: "none", right: "auto", bottom: "auto", margin: "0", left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
    const now = next.getBoundingClientRect();
    Object.assign(next.style, { width: 2 * width - now.width + "px", height: 2 * height - now.height + "px" });
    if (panel.id === RESOURCE_PANEL_ID) closeResourcePanel();
    else panel.remove();
  }
  /** The tabs of the group a window belongs to, for its title bar, or null. */
  function windowTabs(id, panel) {
    const group = WINDOW_GROUPS.find(({ tabs }) => tabs.some((tab) => tab[0] === id));
    if (!group) return null;
    if (!document.getElementById("caracal-window-tabs")) {
      const sheet = operationsMake("style", "", `.caracal-tabs{display:flex;gap:3px;margin:0 auto 0 14px;padding:3px;border-radius:9px;background:rgba(148,163,196,.12)}
        .caracal-tabs>button{box-sizing:border-box!important;height:auto!important;min-width:0!important;padding:5px 11px!important;border:0!important;border-radius:6px!important;background:none!important;box-shadow:none!important;color:var(--clive-muted,#98a1b6)!important;font:600 13px/1.25 var(--clive-font,system-ui),sans-serif!important;letter-spacing:normal!important;text-transform:none!important;white-space:nowrap;cursor:pointer}
        .caracal-tabs>button:hover{color:var(--clive-text,#eef1f8)!important}.caracal-tabs>button:focus-visible{outline:2px solid var(--clive-accent,#d4f84a)}
        .caracal-tabs>button[aria-selected=true]{background:var(--clive-accent,#d4f84a)!important;color:#14170a!important}`);
      sheet.id = "caracal-window-tabs";
      document.head.append(sheet);
    }
    const strip = operationsMake("div", "caracal-tabs");
    strip.setAttribute("role", "tablist");
    strip.title = group.title;
    for (const tab of group.tabs) {
      const button = operationsMake("button", "", tab[1]);
      button.type = "button";
      button.dataset.visitorMay = "";
      button.dataset.windowTab = tab[0];
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab[0] === id));
      button.addEventListener("click", () => { if (tab[0] !== id) void switchWindow(panel, tab); });
      strip.append(button);
    }
    return strip;
  }
  window.caracalWindowTabs = windowTabs;

  const OPEN_WINDOWS_KEY = "CaracAL.Operations.openWindows";
  const REMEMBERED_WINDOWS = {
    "caracal-calendar": () => openEventCalendar(), "caracal-boss-timers": () => openBossTimers(), "caracal-hunt-guide": () => huntGuideOpen(),
    "caracal-witch-guide": () => witchGuideOpen(), "caracal-cave-guide": () => caveGuideOpen(), "caracal-alerts": () => alertsOpen(),
    "caracal-ui-settings": () => liveUiSettingsOpen(), [RESOURCE_PANEL_ID]: () => openResourcePanel(), "pi-client-update-panel": () => openClientUpdateCheck(),
    [SERVER_LATENCY_PANEL_ID]: () => openServerLatencyPanel(), [SETTINGS_PANEL_ID]: () => openSettingsPanel(),
  };
  const windowScreen = () => window.matchMedia("(max-width: 780px)").matches ? "phone" : "desktop";
  /** The open windows in the order they were opened: a dashboard as [id, character], any other by the id of its element. */
  function openWindowList() {
    return Array.from(document.body.children).map((panel) => {
      const id = panel.classList.contains("pi-script-dashboard-window") && panel.dataset.piDashboardId;
      if (id) return id === "trio-hunt-sub" ? null : [id, panel._targetCharacterName || ""];
      return Object.hasOwn(REMEMBERED_WINDOWS, panel.id) ? panel.id : null;
    }).filter(Boolean);
  }
  /** Keeps the open windows on the server for everyone signed in, apart for phones and large screens. A visitor's stay in his browser. */
  function rememberWindows() {
    let known = null;
    let lists = {};
    let timer = 0;
    async function save() {
      const list = JSON.stringify(openWindowList());
      if (known === null || list === known) return;
      known = list;
      lists = { ...lists, [windowScreen()]: JSON.parse(list) };
      opsWriteStorage(OPEN_WINDOWS_KEY, JSON.stringify(lists));
      if (operationsViewOnly) return;
      try {
        await fetch(OPERATIONS_STORAGE_SYNC_ENDPOINT, { method: "PUT", credentials: "same-origin", cache: "no-store", keepalive: true,
          headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ set: { [OPEN_WINDOWS_KEY]: JSON.stringify(lists) } }) });
      } catch (_) {}
    }
    const start = setInterval(() => {
      if (!operationsAuthLoaded || !operationsViewOnly && !operationsStorageSnapshot?.entries) return;
      clearInterval(start);
      const saved = !operationsViewOnly && operationsStorageSnapshot.entries[OPEN_WINDOWS_KEY] || opsReadStorage(OPEN_WINDOWS_KEY, "{}");
      try { lists = JSON.parse(saved) || {}; } catch (_) {}
      const here = openWindowList().map(String);
      for (const entry of Array.isArray(lists[windowScreen()]) ? lists[windowScreen()] : []) {
        if (here.includes(String(entry))) continue;
        if (Array.isArray(entry)) operationsOpenScriptDashboard(entry[0], entry[0], entry[1] || undefined);
        else if (Object.hasOwn(REMEMBERED_WINDOWS, entry)) REMEMBERED_WINDOWS[entry]();
      }
      setTimeout(() => {
        known = "";
        void save();
        new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(save, 200);
        }).observe(document.body, { childList: true });
      }, 5000);
    }, 200);
  }
  rememberWindows();

  function alertsOpen() {
    document.getElementById("caracal-alerts")?.remove();
    const panel = operationsMake("section", "clive-ui-settings clive-cave-guide"), head = operationsMake("div", "clive-ui-head"), close = operationsMake("button", "clive-ui-btn", "×"), body = operationsMake("div", "clive-ui-body");
    panel.id = "caracal-alerts";
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => panel.remove());
    head.append(operationsMake("strong", "", "UI & Alerts"), windowTabs("alerts", panel), close);
    const settings = alertSettings(), save = () => { opsWriteStorage(ALERTS_KEY, JSON.stringify(settings)); alertsPrevious = null; };
    const option = (label, checked, change) => {
      const row = operationsMake("label"), box = operationsMake("input");
      Object.assign(row.style, { display: "flex", gap: "8px", alignItems: "center", padding: "5px 0", cursor: "pointer" });
      box.type = "checkbox";
      box.checked = checked;
      box.addEventListener("change", async () => { await change(box); save(); });
      row.append(box, document.createTextNode(label));
      return row;
    };
    const test = operationsMake("button", "clive-ui-btn", "Test");
    test.type = "button";
    test.addEventListener("click", () => alertShow("This is how an alert looks", settings));
    body.append(option("Show alerts on this page", settings.on, (box) => { settings.on = box.checked; }), option("Play a sound", settings.sound, (box) => { settings.sound = box.checked; }),
      option("Also as a message of the system when this tab is in the background", settings.system, async (box) => { if (box.checked && window.Notification && await Notification.requestPermission() !== "granted") box.checked = false; settings.system = box.checked && !!window.Notification; }),
      operationsMake("div", "clive-ui-title", "Tell me when"), ...ALERT_RULES.map(([rule, label]) => option(label, settings.rules[rule], (box) => { settings.rules[rule] = box.checked; })),
      operationsMake("div", "clive-cave-line", "Saved in this browser. Alerts work while this page is open."), test);
    panel.append(head, body);
    document.body.append(panel);
    resizableWindow(panel, head, "caracal-window-alerts");
  }

  window.caracalBossTimers = () => openBossTimers();

  const LIVE_THEMES = [["default", "Default", "#0e1014", "#15181d", "#dfff4f"], ["cyber", "Cyberpunk", "#13112b", "#ff2a85", "#00f0ff"], ["tavern", "Tavern Brass", "#1c1510", "#4a3420", "#c9a14a"], ["glass", "Frosted Glass", "#142030", "#48657f", "#7dd3fc"],
    ["crt", "CRT Terminal", "#050b07", "#f5b942", "#22ff88"], ["night", "Night", "#09101c", "#1b2f48", "#59c2ff"], ["zzz", "ZZZ", "#0b0d10", "#ff9d1e", "#e6ff3c"], ["moo", "Font", "#16181c", "#ff6a14", "#e6ff3c"], ["cows", "Moo", "#0e1014", "#f4f4f4", "#dfff4f"]];
  const liveAccent = () => getComputedStyle(document.documentElement).getPropertyValue("--clive-accent").trim() || "#dfff4f";

  function liveThemeSet(theme) {
    operationsLiveTheme = theme;
    opsWriteStorage(LIVE_THEME_KEY, theme);
    document.documentElement.dataset.caracalLiveTheme = theme;
    document.querySelectorAll(".clive-hub-frame, #caracal-live-clients iframe").forEach((frame) => { liveCowModelsSync(frame, frame.classList.contains("is-active")); });
    operationsRequestLiveRender();
  }

  function liveThemePicker() {
    const list = operationsMake("div", "clive-theme-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Theme");
    for (const [id, label, ...colors] of LIVE_THEMES) {
      const button = operationsMake("button", `clive-theme-pick${id === operationsLiveTheme ? " is-active" : ""}`), strip = operationsMake("i");
      button.type = "button";
      button.setAttribute("aria-pressed", String(id === operationsLiveTheme));
      colors.forEach((color) => { const part = operationsMake("b"); part.style.background = color; strip.append(part); });
      button.append(strip, document.createTextNode(label));
      button.addEventListener("click", () => {
        liveThemeSet(id);
        list.querySelectorAll("button").forEach((other) => { other.classList.toggle("is-active", other === button); other.setAttribute("aria-pressed", String(other === button)); });
      });
      list.append(button);
    }
    return list;
  }

  /** Lives outside the dashboard, so a refresh never interrupts a slider. The map stays visible beside it. */
  function liveUiSettingsOpen() {
    document.getElementById("caracal-ui-settings")?.remove();
    const panel = operationsMake("section", "clive-ui-settings");
    panel.id = "caracal-ui-settings";
    const head = operationsMake("div", "clive-ui-head");
    const close = operationsMake("button", "clive-ui-btn", "×");
    close.type = "button";
    close.title = "Close";
    close.addEventListener("click", () => panel.remove());
    head.append(operationsMake("strong", "", "UI & Alerts"), windowTabs("ui", panel), close);
    const fill = () => {
      const scroll = panel.querySelector(".clive-ui-body")?.scrollTop || 0;
      const text = liveUi.text;
      const preview = operationsMake("div", "clive-ui-preview");
      const samples = [
        ["damage", "1,240", "#ff8a3d", 11, "cleave"], ["crit", "3,580", "#ffcf3a", 15.4, "supershot"], ["hurt", "620 ×3", "#ff4646", 11],
        ["heal", "+860", "#ff5fa5", 10.5, "heal"], ["mp", "+300", "#5f93ff", 8.5, "mana"], ["gold", "+266", "#ffd23f", 8.5, "coins"], ["word", "MISS", "#c3ced8", 11],
      ];
      const update = () => {
        preview.replaceChildren(...samples.filter(([kind]) => text[kind].show).map(([kind, value, color, size, icon]) => {
          const node = operationsMake("span", "", value);
          if (text.icons && icon) {
            const [width, height, png] = LIVE_UI_ICONS[icon];
            const picture = operationsMake("img");
            picture.src = `data:image/png;base64,${png}`;
            picture.alt = "";
            const scale = 1.1 * text.iconSize / Math.max(width, height);
            picture.style.width = `${width * scale}em`;
            picture.style.height = `${height * scale}em`;
            node.prepend(picture);
          }
          node.style.color = text[kind].color || color;
          node.style.fontSize = `${Math.min(48, size * text.size * text[kind].size) * 1.7}px`;
          return node;
        }));
        for (let fit = 0.95; fit > 0.25 && (preview.scrollHeight > preview.clientHeight || preview.scrollWidth > preview.clientWidth); fit -= 0.05) {
          Array.from(preview.children).forEach((node) => { node.style.zoom = fit; });
        }
        preview.classList.toggle("is-off", !liveBattleTextOn());
        liveUiChanged();
      };
      const slider = (target, key, min, max, step, unit) => {
        const wrap = operationsMake("span", "clive-ui-slider");
        const input = operationsMake("input");
        Object.assign(input, { type: "range", min, max, step, value: target[key] });
        const show = () => (unit ? `${target[key]} ${unit}` : `${Math.round(target[key] * 100)}%`);
        const value = operationsMake("output", "", show());
        input.addEventListener("input", () => { target[key] = Number(input.value); value.textContent = show(); update(); });
        wrap.append(input, value);
        return wrap;
      };
      const toggle = (checked, change, title) => {
        const input = operationsMake("input");
        Object.assign(input, { type: "checkbox", checked, title });
        input.addEventListener("change", () => { change(input.checked); update(); });
        return input;
      };
      const colorPicker = (target, automatic, label) => {
        const wrap = operationsMake("span", "clive-ui-color");
        const input = operationsMake("input");
        Object.assign(input, { type: "color", value: target.color || automatic, title: `${label}: pick a color` });
        const auto = operationsMake("button", "clive-ui-btn", "↺");
        auto.type = "button";
        auto.title = "Back to the automatic color";
        const show = () => { auto.style.visibility = target.color ? "visible" : "hidden"; };
        input.addEventListener("input", () => { target.color = input.value; show(); update(); });
        auto.addEventListener("click", () => { target.color = ""; input.value = automatic; show(); update(); });
        show();
        wrap.append(input, auto);
        return wrap;
      };
      const row = (label, ...controls) => {
        const node = operationsMake("div", "clive-ui-row");
        node.append(operationsMake("span", "clive-ui-label", label), ...controls);
        return node;
      };
      const title = (label) => operationsMake("div", "clive-ui-title", label);

      const body = operationsMake("div", "clive-ui-body");
      body.append(
        title("Theme"),
        liveThemePicker(),
        title("Battle text"),
        row("Styled text in every theme", toggle(liveBattleTextOn(), (on) => {
          operationsLiveBattleText = on ? "1" : "0";
          opsWriteStorage(LIVE_BATTLE_TEXT_KEY, operationsLiveBattleText);
        }, "Damage, heals and crits in the styled look. Off shows the game's own text.")),
        preview,
        row("Overall size", slider(text, "size", 0.5, 2.5, 0.05)),
        row("Time on screen", slider(text, "time", 0.5, 2.5, 0.05)),
        row("Game icons", toggle(text.icons, (on) => { text.icons = on; }, "Show the skill, potion or coin beside its number"), slider(text, "iconSize", 0.5, 2.5, 0.05)),
        row("Debuff icons under the feet", toggle(text.debuffs, (on) => { text.debuffs = on; }, "Stunned, cursed, frozen and so on, until they wear off")),
      );
      [
        ["damage", "Damage"], ["crit", "Critical hits"], ["hurt", "Damage taken"], ["heal", "Healing"], ["mp", "Mana"], ["gold", "Gold"], ["word", "Words (Miss...)"],
      ].forEach(([kind, label]) => {
        const group = operationsMake("div", "clive-ui-group");
        group.append(row(label, toggle(text[kind].show, (on) => { text[kind].show = on; }, `Show ${label.toLowerCase()}`), colorPicker(text[kind], samples.find((sample) => sample[0] === kind)[2], label), slider(text[kind], "size", 0.5, 2.5, 0.05)));
        body.append(group);
      });
      const plates = toggle(liveNameplatesOn(), (on) => {
        liveNameplates = on ? "1" : "0";
        opsWriteStorage(LIVE_NAMEPLATES_KEY, liveNameplates);
        operationsRequestLiveRender();
      }, "Class-colored name bars for your party on the map. Off shows the game's own names.");
      body.append(
        title("Map"),
        row("Font nameplates in every theme", plates),
        row("Switch characters when none is pinned", toggle(liveUi.rotate, (on) => { liveUi.rotate = on; operationsRequestLiveRender(); }, "Click a character to pin the view, click again to unpin")),
        row("Time on each character", slider(liveUi, "rotateSeconds", 10, 120, 5, "s")),
        title("Dashboard"),
        row("Dashboard layout", operationsModeSwitcher()),
        row("Bottom bar text", slider(liveUi, "bar", 12, 22, 1, "px")),
        row("Party and fights", slider(liveUi, "party", 0.8, 1.6, 0.05)),
        row("Party buff size", slider(liveUi, "buffSize", 14, 24, 1, "px")),
        row("Combine party buffs", toggle(liveUi.sharedBuffs, on => { liveUi.sharedBuffs = on; operationsRequestLiveRender(); }, "One row for the whole party. Shows the longest remaining duration and lists recipients in the tooltip.")),
        row("Nearby boss health", toggle(liveUi.bossBars, on => { liveUi.bossBars = on; operationsRequestLiveRender(); }, "Health, target and estimated time to defeat based on recent damage")),
        row("Low power mode", toggle(liveUi.lowPower, on => { liveUi.lowPower = on; }, "Reduce panel effects and refresh dashboard panels less often")),
        row("Log text", slider(liveUi, "logs", 9, 18, 1, "px")),
      );
      const foot = operationsMake("div", "clive-ui-foot");
      const test = operationsMake("button", "clive-ui-btn", "Show samples on map");
      test.type = "button";
      test.addEventListener("click", () => liveUiChanged(true));
      const reset = operationsMake("button", "clive-ui-btn", "Reset to defaults");
      reset.type = "button";
      reset.addEventListener("click", () => { liveUi = liveUiMerge(LIVE_UI_DEFAULTS, null); fill(); operationsRequestLiveRender(); });
      foot.append(test, reset);
      panel.replaceChildren(head, body, foot);
      update();
      body.scrollTop = scroll;
    };
    document.body.appendChild(panel);
    fill();
    resizableWindow(panel, head, "caracal-window-ui-settings");
  }

  /** Mounts wanted clients, drops ones CaracAL+ has taken back, and shows the selected one. */
  function liveClientsSync(selectedName) {
    liveClients.forEach((client, name) => {
      const state = controlStates.get(name);
      if (!state) return;
      if (!state.paused && !state.stopped) {
        if (Date.now() - client.at > 15000) {
          liveClientRelease(name);
          showDashboardNotice(`${name}'s scripts were started, so the manual client was closed.`);
        }
        return;
      }
      if (liveClientFrame(name)) return;
      let stack = document.getElementById("caracal-live-clients");
      if (!stack) {
        stack = operationsMake("div");
        stack.id = "caracal-live-clients";
        document.body.appendChild(stack);
      }
      const frame = operationsMake("iframe");
      frame.title = `Adventure Land client for ${name}`;
      frame.allow = "autoplay; fullscreen";
      frame.dataset.characterName = name;
      frame.addEventListener("load", () => {
        if (!frame.isConnected) return;
        liveCowModelsSync(frame, frame.classList.contains("is-active"));
      });
      frame.src = client.url;
      stack.appendChild(frame);
    });
    document.querySelectorAll("#caracal-live-clients iframe").forEach((frame) => {
      const active = frame.dataset.characterName === selectedName;
      frame.classList.toggle("is-active", active);
      liveBattleTextSync(frame, active, selectedName);
      liveCowModelsSync(frame, active);
    });
    document.body.classList.toggle("caracal-live-client", Boolean(liveClientFrame(selectedName)));
  }

  const liveClientsStarting = new Set();
  const liveCardOrder = [];
  try { liveCardOrder.push(...JSON.parse(opsReadStorage(LIVE_CARD_ORDER_KEY, "[]")).filter((name) => typeof name === "string")); } catch (_) {}
  let liveCardDragged = "";

  /** Puts a character in the place of another one and remembers the order. Says whether anything moved. */
  function liveCardMove(name, target) {
    const [from, to] = [liveCardOrder.indexOf(name), liveCardOrder.indexOf(target)];
    if (from < 0 || to < 0 || from === to) return false;
    liveCardOrder.splice(from, 1);
    liveCardOrder.splice(to, 0, name);
    opsWriteStorage(LIVE_CARD_ORDER_KEY, JSON.stringify(liveCardOrder));
    return true;
  }

  /** Lets a row of the Character Controls list be dragged up or down: by the whole row with a mouse, by the grip on a touch screen. */
  function liveCardDragStart(event) {
    if (event.button !== 0 || event.target.closest("button")) return;
    if (event.pointerType === "touch" && !event.target.closest(".clive-row-grip")) return;
    event.preventDefault();
    const name = event.currentTarget.dataset.orderName;
    const move = (now) => {
      if (now.pointerId !== event.pointerId) return;
      if (!liveCardDragged) {
        if (Math.abs(now.clientY - event.clientY) < 5) return;
        liveCardDragged = name;
        operationsRequestLiveRender();
      }
      const over = Array.from(document.querySelectorAll(".clive-char-ctrl-row[data-order-name]")).find((row) => {
        const box = row.getBoundingClientRect();
        return now.clientY >= box.top && now.clientY <= box.bottom;
      });
      if (over && liveCardMove(name, over.dataset.orderName)) operationsRequestLiveRender();
    };
    const end = (now) => {
      if (now.pointerId !== event.pointerId) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      if (!liveCardDragged) return;
      liveCardDragged = "";
      const swallow = (click) => click.stopPropagation();
      window.addEventListener("click", swallow, true);
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      operationsRequestLiveRender();
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  }
  async function liveClientOpen(name) {
    if (operationsViewOnly || liveClientsStarting.has(name)) return;
    operationsSetLiveSelectedChar(name);
    if (!liveClients.has(name)) {
      liveClientsStarting.add(name);
      operationsRequestLiveRender();
      try {
        const state = controlStates.get(name), before = state?.stopped ? "stopped" : state?.paused ? "paused" : "running";
        const url = characterClientUrl(name, findCharacterNameElement(name));
        if (before !== "paused") {
          await characterControlRequest(name, "pause");
        }
        closeCharacterWindow(findCharacterWindow(name));
        liveClients.set(name, { url, before, at: Date.now() });
        liveClientsSave();
      } catch (error) {
        if (error.auth) markCharacterControlsViewOnly();
        showDashboardNotice(`${name} client was not opened: ${error.message}`, true);
      } finally {
        liveClientsStarting.delete(name);
      }
    }
    operationsRequestLiveRender();
    if (operationsLiveSelectedChar === name) liveClientFrame(name)?.focus();
  }

  const mooColors = {
    warrior: "#ff8026", ranger: "#d2a273", priest: "#ff4986", mage: "#527fff",
    merchant: "#aaa69d", paladin: "#99b4ce", rogue: "#48df80",
  };

  /** Keep only recent, consecutive observations. Healing invalidates the old pace. */
  function liveBossEstimate(samples, hp, now) {
    const last = samples.at(-1);
    if (last && (hp > last.hp || now - last.at > 5000)) samples.length = 0;
    while (samples.length && now - samples[0].at > 10000) samples.shift();
    if (!samples.length || now - samples.at(-1).at >= 250) samples.push({ hp, at: now });
    const elapsed = now - samples[0].at;
    const loss = samples[0].hp - hp;
    return elapsed >= 2000 && loss > 0 && samples.some(s => now - s.at <= 3500 && s.hp > hp)
      ? hp * elapsed / loss : null;
  }

  const liveBossSamples = new Map();
  function appendLiveBossBars(parent, frame, server) {
    const seen = new Set();
    const now = performance.now();
    for (const mob of liveUi.bossBars ? frame?.entities || [] : []) {
      if (mob.kind !== "monster" || mob.dead || !(mob.hp > 0 && mob.maxHp > 0)) continue;
      const def = window.G?.monsters?.[mob.mtype];
      if (!def?.cooperative && !/^a[1-8]$/.test(mob.mtype)) continue;
      const key = [server, frame.self.map, mob.mtype, mob.id].join(":");
      seen.add(key);
      if (!liveBossSamples.has(key)) liveBossSamples.set(key, []);
      const eta = liveBossEstimate(liveBossSamples.get(key), mob.hp, now);
      const bar = operationsMake("div", "clive-boss-vitals");
      const pct = Math.min(100, 100 * mob.hp / mob.maxHp);
      bar.style.setProperty("--hp", pct + "%");
      bar.append(operationsMake("strong", "", def?.name || mob.name),
        operationsMake("span", "", pct.toFixed(1) + "%"),
        operationsMake("span", "", mob.hp.toLocaleString() + " / " + mob.maxHp.toLocaleString()));
      if (mob.target) bar.append(operationsMake("span", "", "→ " + mob.target));
      if (eta) bar.append(operationsMake("span", "", "Est. " + bossCountdown(eta)));
      bindUnitHint(bar, "boss:" + key, mob);
      parent.append(bar);
    }
    for (const key of liveBossSamples.keys()) if (!seen.has(key)) liveBossSamples.delete(key);
  }

  function liveFightGroups(snapshots, selected, frames) {
    const monsters = new Map(), attackers = new Map(), groups = new Map();
    const focus = frames.get(selected?.name)?.self;
    for (const s of [selected, ...snapshots.filter(x => x !== selected)]) {
      if (!s || (selected?.server && s.server && selected.server !== s.server)) continue;
      const frame = frames.get(s.name), dash = s.shared?.dashboard;
      if (focus && frame && focus.map !== frame.self.map) continue;
      const target = frame ? frame.self.target : dash?.target?.id;
      if (target) {
        const key = String(target);
        if (!attackers.has(key)) attackers.set(key, []);
        attackers.get(key).push(s.name);
      }
      for (const e of frame?.entities || dash?.nearby?.monsters || []) {
        if (!e || (frame && e.kind !== "monster") || e.id == null) continue;
        const key = String(e.id);
        if (!monsters.has(key)) monsters.set(key, e);
      }
    }
    for (const [id, e] of monsters) {
      if (e.dead || e.hp === 0 || (!e.target && !attackers.has(id))) continue;
      const victim = e.target || "";
      if (!groups.has(victim)) groups.set(victim, []);
      groups.get(victim).push({ ...e, attackers: attackers.get(id) || [] });
    }
    for (const list of groups.values()) list.sort((a,b) => b.maxHp - a.maxHp || b.hp - a.hp);
    const rank = name => name === selected?.name ? 0 : snapshots.some(s => s.name === name) ? 1 : name ? 2 : 3;
    return [...groups].sort(([a],[b]) => rank(a) - rank(b) || a.localeCompare(b));
  }

  const liveEffectArt = new Map();
  const liveEffectShown = new Map();
  function liveEffectBadge(effect, id) {
    const def = window.G?.conditions?.[effect.name] || {};
    const skin = def.skin || effect.skin || window.G?.skills?.[effect.name]?.skin || effect.name;
    const badge = operationsMake("span", "clive-effect" + (def.debuff ? " harmful" : ""));
    const duration = Math.max(def.duration || 0, effect.remainingMs || 0);
    const fraction = duration && effect.remainingMs != null ? effect.remainingMs / duration : 1;
    badge.style.setProperty("--remaining", fraction * 100 + "%");
    let art = liveEffectArt.get(skin);
    if (!art && window.G?.positions?.[skin]) {
      const tmp = operationsMake("span");
      operationsRenderCatalogIcon(tmp, skin);
      art = tmp.querySelector("img")?.parentElement;
      if (art) liveEffectArt.set(skin, art);
    }
    const face = operationsMake("span", "clive-effect-face");
    if (art && id) {
      const shownKey = `${id}:${skin}`;
      if (liveEffectShown.size > 300) liveEffectShown.clear();
      if (!liveEffectShown.has(shownKey)) liveEffectShown.set(shownKey, art.cloneNode(true));
      face.append(liveEffectShown.get(shownKey));
    } else if (art) face.append(art.cloneNode(true));
    else face.textContent = effect.name.slice(0,2).toUpperCase();
    badge.append(face);
    const count = effect.stacks > 1 ? effect.stacks : effect.charges;
    if (count != null) badge.append(operationsMake("b", "", String(count)));
    return badge;
  }

  let activeUnitHint;
  function closeUnitHint() {
    activeUnitHint?.tip.remove();
    activeUnitHint = null;
  }
  function renderUnitHint(node) {
    const { tip } = activeUnitHint;
    const { unit, effect, hint } = node.liveDetails;
    tip.replaceChildren();
    const line = (label, value) => {
      if (value == null || value === "") return;
      const row = operationsMake("div", "clive-detail-line", label);
      row.append(operationsMake("strong", "", String(value)));
      tip.append(row);
    };
    const title = operationsMake("div", "clive-detail-title");
    tip.append(title);
    if (effect) {
      const def = window.G?.conditions?.[effect.name] || {};
      title.append(liveEffectBadge(effect), def.name || effect.name);
      line(def.debuff ? "Debuff" : def.buff ? "Buff" : "Effect", unit.name);
      if (unit.recipients) {
        for (const [name, duration] of unit.recipients) line(name, duration);
      } else line("Applied by", effect.from);
      if (!unit.recipients && effect.remainingMs != null) line("Remaining", bossCountdown(effect.remainingMs));
      if (effect.stacks > 1) line("Stacks", effect.stacks);
      line("Charges", effect.charges);
      if (effect.strong) line("Strength", "Strong");
      for (const key of ["attack","armor","resistance","speed","frequency","luck","gold","xp","str","dex","int","vit","hp","mp","crit","evasion","lifesteal","range"]) {
        if (typeof def[key] === "number" && def[key]) line(key.toUpperCase(), (def[key] > 0 ? "+" : "") + def[key]);
      }
      if (def.explanation) tip.append(operationsMake("div","clive-detail-note", def.explanation));
    } else {
      const def = window.G?.monsters?.[unit.mtype] || {};
      title.textContent = def.name || unit.name;
      line(unit.ctype || unit.mtype || "Level", unit.level ? "Lv. " + unit.level : "");
      if (unit.maxHp) line("HP", unit.hp + " / " + unit.maxHp);
      if (unit.maxMp) line("MP", unit.mp + " / " + unit.maxMp);
      for (const key of ["attack","armor","resistance","range","frequency","speed"]) {
        const value = unit[key] ?? def[key];
        if (Number.isFinite(value)) line(key[0].toUpperCase() + key.slice(1), +value.toFixed(2));
      }
      line("Damage", def.damage_type);
      line("Target", unit.target);
      line("Attacked by", unit.attackers?.join(", "));
      line("Party", unit.party);
      for (const fx of unit.effects || []) {
        const row = operationsMake("div","clive-detail-line");
        row.append(liveEffectBadge(fx), window.G?.conditions?.[fx.name]?.name || fx.name);
        if (fx.remainingMs != null) row.append(operationsMake("strong","",bossCountdown(fx.remainingMs)));
        tip.append(row);
      }
      if (hint) tip.append(operationsMake("div","clive-detail-note",hint));
    }
    const box = node.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, box.right + 10)) + "px";
    const y = box.right + tip.offsetWidth + 16 <= innerWidth ? box.top
      : box.top > tip.offsetHeight ? box.top - tip.offsetHeight - 6 : box.bottom + 5;
    tip.style.top = Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, y)) + "px";
  }
  function bindUnitHint(node, key, unit, effect, hint) {
    node.dataset.liveHint = key;
    node.liveDetails = { unit, effect, hint };
    const show = () => {
      if (activeUnitHint?.key === key) return;
      closeUnitHint();
      const tip = operationsMake("div","clive-unit-hint");
      tip.setAttribute("role","tooltip");
      document.body.append(tip);
      activeUnitHint = { key, tip };
      renderUnitHint(node);
    };
    node.addEventListener("pointerover", e => {
      if (e.pointerType !== "touch" && e.target.closest("[data-live-hint]") === node) show();
    });
    node.addEventListener("pointerleave", e => {
      if (e.pointerType !== "touch" && activeUnitHint?.key === key) closeUnitHint();
    });
    node.addEventListener("click", e => {
      if (hint && !(e.pointerType === "touch" && e.target.closest(".clive-pcard-avatar"))) return;
      e.stopPropagation();
      show();
    });
  }
  document.addEventListener("pointerdown", closeUnitHint, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeUnitHint(); });
  document.addEventListener("scroll", closeUnitHint, true);
  document.addEventListener("visibilitychange", closeUnitHint);

  /** Someone who only changes the server keeps his place for a minute; someone who was stopped does not. */
  function liveSwitchedOff(name) {
    const state = controlStates.get(name);
    return Boolean(state && (state.stopped || (state.enabled === false && !state.paused)));
  }

  /** What a character who is switched on but not in the game yet is doing, or "". */
  function liveJoining(state) {
    if (!state || state.stopped || state.paused || state.enabled === false || state.connected !== false || liveClients.has(state.name)) return "";
    return state.switching ? "switching to " + String(state.realm || "").replace(/^(US|EU|ASIA)(?=.)/, "$1 ") + "\u2026" : "logging in\u2026";
  }

  /** One line in the place of a card while somebody logs in or changes the server. */
  function liveJoiningRow(name, text) {
    const row = operationsMake("div", "clive-joining");
    row.append(operationsMake("span", "clive-joining-name", name), operationsMake("span", "", text));
    return row;
  }

  function operationsRenderLiveDashboard(dashboard, snapshots) {
    const now = Date.now();
    if (!operationsLiveForceRender && dashboard.dataset.layoutKey?.endsWith(":live") && (now - operationsLiveLastRenderAt) < (liveUi.lowPower ? 1600 : 800)) {
      return;
    }
    const forceChart = operationsLiveForceRender;
    operationsLiveForceRender = false;
    operationsLiveLastRenderAt = now;
    document.body.classList.add("caracal-live-layout");
    document.body.classList.remove("caracal-detailed-layout");
    document.documentElement.dataset.caracalLiveTheme = operationsLiveTheme;
    snapshots = liveListed(snapshots);
    snapshots.forEach((snap) => liveSeen.set(snap.name, { snap, at: Date.now() }));
    const away = Array.from(liveSeen.values()).filter(({ snap, at }) => Date.now() - at < 60000 && !liveSwitchedOff(snap.name) && !snapshots.some((s) => s.name === snap.name));
    snapshots = snapshots.concat(away.map(({ snap }) => snap));
    snapshots.forEach((snap) => { if (!liveCardOrder.includes(snap.name)) liveCardOrder.push(snap.name); });
    snapshots = snapshots.slice().sort((a, b) => liveCardOrder.indexOf(a.name) - liveCardOrder.indexOf(b.name));
    const selected = opsLiveGetSelected(snapshots);
    liveViewNames = snapshots.filter((s) => !s.paused && s.status !== "Stopped").map((s) => s.name);
    function colorName(node, name, role = snapshots.find(s => s.name === name)?.role) {
      if (operationsLiveTheme === "moo" || operationsLiveTheme === "zzz") node.style.color = mooColors[String(role).toLowerCase()] || "#eee";
      return node;
    }
    function barTrack(fill) {
      if (operationsLiveTheme === "zzz" || operationsLiveTheme === "night") return fill;
      const track = operationsMake("div", "clive-tapered-track");
      track.appendChild(fill);
      return track;
    }
    opsSpectatorEnsureStream(selected?.name);
    liveClientsSync(selected?.name);
    let bgNode = null;
    if (selected) {
      let hubStack = dashboard.querySelector("#caracal-live-hub-stack");
      if (!hubStack) {
        hubStack = operationsMake("div", "clive-hub-stack");
        hubStack.id = "caracal-live-hub-stack";
      }
      const activeNames = new Set(snapshots.map(s => s.name).filter(name => !liveClients.has(name)));
      Array.from(hubStack.querySelectorAll(".clive-hub-frame")).forEach((el) => {
        if (!activeNames.has(el.dataset.hubChar)) {
          operationsLiveHubLoadedChars.delete(el.dataset.hubChar);
          el.remove();
        }
      });
      const mountHubFrame = (charName) => {
        let frame = hubStack.querySelector(`.clive-hub-frame[data-hub-char="${CSS.escape(charName)}"]`);
        if (frame) return frame;
        const hubUrl = new URL(hubMinimapUrl(charName));
        hubUrl.searchParams.set("pi_fullview", "1");
        frame = operationsMake("iframe", "clive-hub-frame");
        frame.title = `Live Hub view of ${charName}`;
        frame.allow = "autoplay; fullscreen";
        frame.dataset.hubChar = charName;
        frame.addEventListener("load", () => {
          if (!frame.isConnected) return;
          operationsLiveHubLoadedChars.add(charName);
          const isNowActive = !document.hidden && !spectatorSuspended && frame.classList.contains("is-active");
          frame.dataset.hubActive = isNowActive ? "1" : "0";
          try {
            frame.contentWindow?.postMessage({ type: "caracal-hub-active", active: isNowActive }, new URL(frame.src).origin);
          } catch (_) {}
          liveCowModelsSync(frame, isNowActive);
          scheduleNextWarm();
        });
        frame.src = hubUrl.toString();
        hubStack.appendChild(frame);
        return frame;
      };
      const scheduleNextWarm = () => {
        if (document.hidden || spectatorSuspended || operationsLiveHubWarmTimer) return;
        const nextChar = snapshots.find((s) => activeNames.has(s.name) &&
          !hubStack.querySelector(`.clive-hub-frame[data-hub-char="${CSS.escape(s.name)}"]`),
        );
        if (!nextChar) return;
        operationsLiveHubWarmTimer = window.setTimeout(() => {
          operationsLiveHubWarmTimer = null;
          if (document.hidden || spectatorSuspended || operationsLayoutMode !== "live" || !hubStack.isConnected) return;
          if (!liveClients.has(nextChar.name)) mountHubFrame(nextChar.name);
        }, 1200);
      };
      if (activeNames.has(selected.name)) mountHubFrame(selected.name);
      Array.from(hubStack.querySelectorAll(".clive-hub-frame")).forEach((frame) => {
        const active = frame.dataset.hubChar === selected.name;
        frame.classList.toggle("is-active", active);
        const activeStr = active ? "1" : "0";
        if (frame.dataset.hubActive !== activeStr) {
          frame.dataset.hubActive = activeStr;
          try {
            frame.contentWindow?.postMessage({ type: "caracal-hub-active", active }, new URL(frame.src).origin);
          } catch (_) {}
        }
        const enabled = active && liveNameplatesOn();
        if (enabled || frame.dataset.moo === "1") {
          frame.dataset.moo = enabled ? "1" : "0";
          const party = enabled ? snapshots.map(s => s.name) : [];
          frame.contentWindow?.postMessage({ type: "caracal-moo", party, colors: mooColors }, new URL(frame.src).origin);
        }
        liveBattleTextSync(frame, active, selected.name);
        liveCowModelsSync(frame, active);
      });
      if (operationsLiveHubLoadedChars.has(selected.name)) {
        scheduleNextWarm();
      } else if (!operationsLiveHubWarmTimer) {
        operationsLiveHubWarmTimer = window.setTimeout(() => {
          operationsLiveHubWarmTimer = null;
          scheduleNextWarm();
        }, 4000);
      }
      bgNode = hubStack;
    }
    const canvas = null;

    const left = operationsMake("div", `clive-left-stack${operationsLiveViewMode === "gear" ? " is-gear-mode" : ""}`);
    const partyWrap = operationsMake("div");
    const partyHead = operationsMake("div", "clive-section-label clive-party-head", `PARTY · ${selected ? selected.name : "—"}`), gearShown = operationsLiveViewMode === "gear", gearToggle = operationsMake("button", `clive-gear-toggle${gearShown ? " is-active" : ""}`, "🛡️ Gear");
    gearToggle.type = "button";
    gearToggle.title = gearShown ? "Hide everybody's gear" : "Show everybody's gear";
    gearToggle.setAttribute("aria-pressed", String(gearShown));
    gearToggle.addEventListener("click", () => {
      operationsLiveViewMode = operationsLiveViewMode === "gear" ? "map" : "gear";
      opsWriteStorage(LIVE_VIEW_MODE_KEY, operationsLiveViewMode);
      operationsRequestLiveRender();
    });
    partyHead.append(gearToggle);
    partyWrap.appendChild(partyHead);
    const combined = new Map();
    const freshFrames = new Map([...opsSpectatorFrames].filter(([, f]) => performance.now() - f._receivedAt < 6000));
    const partyList = operationsMake("div", `clive-party-list${operationsLiveViewMode === "gear" ? " is-gear-mode" : ""}`);
    Array.from(controlStates.values()).filter((state) => liveJoining(state) && !snapshots.some((snap) => snap.name === state.name))
      .forEach((state) => partyList.appendChild(liveJoiningRow(state.name, liveJoining(state))));
    snapshots.forEach((snap) => {
      const joining = liveJoining(controlStates.get(snap.name));
      if (joining) return void partyList.appendChild(liveJoiningRow(snap.name, joining));
      const isSel = selected && snap.name === selected.name;
      const manual = liveClients.has(snap.name);
      const card = operationsMake("button", `clive-party-card${isSel ? " is-selected" : ""}${snap.alive === "No" ? " is-dead" : ""}${manual ? " is-manual" : ""}`);
      card.type = "button";
      card.style.setProperty("--unit", mooColors[String(snap.role).toLowerCase()] || "#eee");
      const top = operationsMake("div", "clive-pcard-top");
      top.appendChild(opsLiveAvatarNode(snap, { scale: 2.35, width: 46, height: 66, j: 2 }, "clive-pcard-avatar"));
      const info = operationsMake("div", "clive-pcard-info");
      const head = operationsMake("div", "clive-pcard-head");
      const roleClass = String(snap.role || "").toLowerCase();
      const pingWrap = operationsMake("span", "clive-pcard-ping");
      if (manual || liveClientsStarting.has(snap.name)) {
        pingWrap.className = "clive-pcard-ping clive-manual-tag";
        pingWrap.textContent = manual ? "MANUAL" : "OPENING…";
      } else if (snap.server && snap.server !== "—") {
        const cleanPing = String(snap.ping || "").replace(/\s+/g, "");
        pingWrap.append(operationsMake("span", "clive-pcard-server", String(snap.server).replace(/\s+/g, "")), document.createTextNode(cleanPing ? `· ${cleanPing}` : ""));
      } else {
        pingWrap.textContent = snap.ping || "";
      }
      const nameEl = colorName(operationsMake("span", `clive-pcard-name${roleClass ? ` role-${roleClass}` : ""}`, snap.name), snap.name);
      head.append(nameEl);
      if (isSel && livePinned && liveUi.rotate) head.append(operationsMake("span", "clive-pcard-pin", "📌"));
      if (!manual && !liveClientsStarting.has(snap.name)) {
        pingWrap.title = "Open character and server latency";
        pingWrap.style.cursor = "pointer";
        pingWrap.addEventListener("click", event => {
          event.stopPropagation();
          openServerLatencyPanel();
        });
      }
      head.append(pingWrap);
      card.title = !liveUi.rotate ? "" : isSel && livePinned ? "The view stays here. Click to let it move between characters" : `Keep the view on ${snap.name}`;
      const compactHp = String(snap.health || "").replace(/[\s,]+/g, "");
      const compactMp = String(snap.mana || "").replace(/[\s,]+/g, "");
      const hpBar = operationsMake("div", "clive-skew-bar hp");
      const hpFill = operationsMake("div", "clive-skew-fill hp");
      hpFill.style.width = `${opsParseNum(snap.healthProgress?.percent, 0)}%`;
      hpBar.append(barTrack(hpFill), ...(isSel ? [operationsMake("span", "clive-skew-text", compactHp)] : []));
      const mpBar = operationsMake("div", "clive-skew-bar mp");
      const mpFill = operationsMake("div", "clive-skew-fill mp");
      mpFill.style.width = `${opsParseNum(snap.manaProgress?.percent, 0)}%`;
      mpBar.append(barTrack(mpFill), ...(isSel ? [operationsMake("span", "clive-skew-text", compactMp)] : []));
      const meta = operationsMake("div", "clive-pcard-meta");
      meta.append(
        operationsMake("span", "", `Lv.${snap.level}`),
        operationsMake("span", "xp", `${opsParseNum(snap.xpProgress?.percent, 0).toFixed(1)}%`),
      );
      const bRow = operationsMake("div", "clive-pcard-bottom-row");
      bRow.append(mpBar, meta);
      info.append(head, hpBar, bRow);
      const self = freshFrames.get(snap.name)?.self;
      const unit = { name:snap.name, level:snap.level, ctype:snap.role, ...self, effects:self?.effects ?? snap.effectRecords ?? [] };
      bindUnitHint(top, "party:" + snap.name, unit, null, card.title || "Select " + snap.name);
      card.removeAttribute("title");
      if (liveUi.sharedBuffs) {
        for (const fx of unit.effects) {
          if (!combined.has(fx.name)) combined.set(fx.name, []);
          combined.get(fx.name).push({ unit, fx });
        }
      } else if (unit.effects.length) {
        const strip = operationsMake("span", "clive-effect-strip");
        for (const fx of unit.effects) {
          const badge = liveEffectBadge(fx, snap.name);
          badge.setAttribute("aria-label", window.G?.conditions?.[fx.name]?.name || fx.name);
          bindUnitHint(badge, snap.name + ":" + fx.name, unit, fx);
          strip.append(badge);
        }
        info.append(strip);
      }
      top.appendChild(info);
      card.appendChild(top);
      if (operationsLiveViewMode === "gear") {
        const gearRow = operationsMake("div", "clive-pcard-gear");
        opsEquipmentSlots(snap).forEach((item) => gearRow.appendChild(opsSlotNode(item, snap)));
        card.appendChild(gearRow);
      }
      card.addEventListener("click", () => {
        livePin(snap.name);
        operationsRequestLiveRender();
        liveClientFrame(snap.name)?.focus();
      });
      partyList.appendChild(card);
    });
    partyWrap.appendChild(partyList);
    if (combined.size) {
      const strip = operationsMake("div", "clive-effect-strip is-shared");
      for (const [name, entries] of combined) {
        const recipients = entries.map(({ unit, fx }) => [unit.name, fx.remainingMs == null ? "Active" : bossCountdown(fx.remainingMs)]);
        const longest = entries.reduce((a,b) => (b.fx.remainingMs ?? Infinity) > (a.fx.remainingMs ?? Infinity) ? b : a);
        const badge = liveEffectBadge(longest.fx, "shared");
        badge.setAttribute("aria-label", window.G?.conditions?.[name]?.name || name);
        bindUnitHint(badge, "shared:" + name, { name:"Party", recipients }, longest.fx);
        strip.append(badge);
      }
      partyWrap.append(strip);
    }
    appendLiveBossBars(partyWrap, freshFrames.get(selected?.name), selected?.server);
    left.appendChild(partyWrap);

    const partySet = new Set(snapshots.map((s) => s.name));
    const nearbyPlayerMap = new Map();
    const selSpFrame = selected ? freshFrames.get(selected.name) : null;
    if (selSpFrame && Array.isArray(selSpFrame.entities)) {
      selSpFrame.entities.forEach((p) => {
        if (!p || p.kind !== "player" || p.npc || p.dead || !p.name || partySet.has(p.name) || nearbyPlayerMap.has(p.name)) return;
        nearbyPlayerMap.set(p.name, p);
      });
    }
    const selNearbyPlayers = selected?.shared?.dashboard?.nearby?.players;
    if (!selSpFrame && !nearbyPlayerMap.size && Array.isArray(selNearbyPlayers)) {
      selNearbyPlayers.forEach((p) => {
        if (!p || !p.name || partySet.has(p.name) || nearbyPlayerMap.has(p.name)) return;
        nearbyPlayerMap.set(p.name, p);
      });
    }
    const nearbyPlayersList = Array.from(nearbyPlayerMap.values());
    if (selSpFrame?.self) {
      const distance = p => Math.hypot(p.x - selSpFrame.self.x, p.y - selSpFrame.self.y);
      nearbyPlayersList.sort((a, b) => distance(a) - distance(b));
    }
    function liveList(key, label, count) {
      if (!count) return null;
      const section = operationsMake("div", "clive-" + key + "-section");
      left.appendChild(section);
      const hidden = liveListHidden[key];
      const toggle = operationsMake("button", "clive-list-toggle clive-" + key + "-toggle",
        (hidden ? "› " : "‹ ") + key.toUpperCase() + " · " + count);
      toggle.type = "button";
      toggle.title = (hidden ? "Show " : "Hide ") + label.toLowerCase();
      toggle.setAttribute("aria-expanded", String(!hidden));
      toggle.addEventListener("click", () => {
        liveListHidden[key] = !liveListHidden[key];
        opsWriteStorage("caracal-live-" + key + "-hidden", liveListHidden[key] ? "1" : "0");
        operationsRequestLiveRender();
      });
      section.appendChild(toggle);
      if (hidden) return null;
      const list = operationsMake("div", "clive-list-scroll clive-" + key + "-scroll");
      list.setAttribute("role", "region");
      list.setAttribute("aria-label", label);
      list.tabIndex = 0;
      section.appendChild(list);
      return list;
    }
    const list = liveList("nearby", "Nearby players", nearbyPlayersList.length);
    if (list) {
        const groups = new Map();
        const solo = [];
        nearbyPlayersList.forEach((p) => {
          const leader = p.party ? String(p.party) : "";
          if (leader) {
            if (!groups.has(leader)) groups.set(leader, []);
            groups.get(leader).push(p);
          } else {
            solo.push(p);
          }
        });
        const renderGroup = (title, members) => {
          if (title) list.appendChild(operationsMake("div", "clive-nearby-group-label", title));
          const grid = operationsMake("div", "clive-nearby-grid");
          members.forEach((p) => {
            const card = operationsMake("div", "clive-nearby-card");
            const role = String(p.ctype || "").toLowerCase();
            card.style.setProperty("--unit", mooColors[role] || "#eee");
            const pSkin = p.skin || defaultSpriteForClass(role);
            const spriteState = { skin: pSkin, ctype: role, cx: (p.cx && typeof p.cx === "object") ? p.cx : {}, cosmeticHeadY: 0, fallback: String(p.name || "?").slice(0, 2).toUpperCase() };
            const nbSize = { scale: 1.7, width: 32, height: 48, j: 2 };
            const avatar = liveKeptAvatar(`near:${p.name}`, [spriteState], () => liveAvatarMake({ box: null }, nbSize, "clive-nearby-avatar", spriteState));
            const body = operationsMake("div", "clive-nearby-body");
            const head = operationsMake("div", "clive-nearby-head");
            const lvNumP = p.level !== null && p.level !== undefined && p.level !== "" && p.level !== "null" ? Number(p.level) : NaN;
            if (Number.isFinite(lvNumP) && lvNumP > 0) {
              head.appendChild(operationsMake("span", `clive-nearby-lv-pill${role ? ` role-${role}` : ""}`, `Lv.${lvNumP}`));
            }
            const nameEl = operationsMake("span", `clive-nearby-name${role ? ` role-${role}` : ""}`, p.name);
            colorName(nameEl, p.name, role);
            bindUnitHint(card, "near:" + p.name, p);
            head.appendChild(nameEl);
            body.appendChild(head);
            if (Number.isFinite(Number(p.hp)) && Number.isFinite(Number(p.maxHp)) && Number(p.maxHp) > 0) {
              const hpBar = operationsMake("div", "clive-nearby-hpbar");
              const hpFill = operationsMake("div", "clive-nearby-hpfill");
              hpFill.style.width = `${Math.max(0, Math.min(100, (Number(p.hp) / Number(p.maxHp)) * 100))}%`;
              hpBar.appendChild(barTrack(hpFill));
              body.appendChild(hpBar);
            }
            if (Number.isFinite(Number(p.mp)) && Number.isFinite(Number(p.maxMp)) && Number(p.maxMp) > 0) {
              const mpBar = operationsMake("div", "clive-nearby-mpbar");
              const mpFill = operationsMake("div", "clive-nearby-mpfill");
              mpFill.style.width = `${Math.max(0, Math.min(100, (Number(p.mp) / Number(p.maxMp)) * 100))}%`;
              mpBar.appendChild(barTrack(mpFill));
              body.appendChild(mpBar);
            }
            card.append(avatar, body);
            grid.appendChild(card);
          });
          list.appendChild(grid);
        };
        Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0])).forEach(([leader, members]) => {
          renderGroup(`PARTY · ${leader}`, members);
        });
        if (solo.length) {
          renderGroup("NO PARTY", solo);
        }

    }

    const groups = liveFightGroups(snapshots, selected, freshFrames);
    const fighting = liveList("fighting", "Fighting targets", groups.reduce((n, [,list]) => n + list.length, 0));
    if (fighting) for (const [victim, monsters] of groups) {
      const label = operationsMake("div", "clive-nearby-group-label", (victim ? "→ " + victim : "No target") + " · " + monsters.length);
      fighting.append(colorName(label, victim));
      const grid = operationsMake("div", "clive-fighting-grid");
      for (const t of monsters) {
        const type = t.mtype || t.type;
        const def = window.G?.monsters?.[type];
        const row = operationsMake("div", "clive-target-row");
        bindUnitHint(row, "fight:" + t.id, { ...t, mtype:type });
        row.append(opsLiveMonsterIconCanvas(def?.skin || t.skin || type, operationsLiveTheme === "moo" || operationsLiveTheme === "zzz") || operationsMake("span"));
        const info = operationsMake("div");
        info.style.minWidth = "0";
        if (t.level > 0) info.append(operationsMake("span", "clive-target-lv-pill", "Lv." + t.level));
        info.append(" " + (def?.name || t.name || type));
        if (t.maxHp > 0) {
          const bar = operationsMake("div", "clive-row-hpbar");
          const fill = operationsMake("div", "clive-row-hpfill");
          fill.style.width = Math.max(0, Math.min(100, t.hp / t.maxHp * 100)) + "%";
          bar.append(fill);
          info.append(bar);
        }
        row.append(info);
        grid.append(row);
      }
      fighting.append(grid);
    }

    const bottomBar = operationsMake("div", "clive-bottom-bar");
    const ctrlBtn = operationsMake("button", `clive-view-btn${operationsLiveControlsModalOpen ? " is-active" : ""}`, "Controls");
    ctrlBtn.type = "button";
    ctrlBtn.title = "Dashboard layout, panels and character controls";
    ctrlBtn.addEventListener("click", () => {
      operationsLiveControlsModalOpen = !operationsLiveControlsModalOpen;
      operationsRequestLiveRender();
    });
    bottomBar.appendChild(ctrlBtn);
    caveGuideAutoOpen(caveRunNow());
    witchGuideAutoOpen();
    const authBtn = operationsMake("button", "clive-view-btn", operationsViewOnly ? "Login" : "Logout");
    authBtn.type = "button";
    authBtn.title = operationsViewOnly ? "Sign in to CaracAL+ controls" : "Sign out of CaracAL+";
    authBtn.addEventListener("click", () => {
      if (operationsViewOnly) operationsOpenLoginModal();
      else void operationsPerformLogout(authBtn);
    });
    bottomBar.appendChild(authBtn);
    if (selected && liveClients.has(selected.name)) {
      const reload = operationsMake("button", "clive-view-btn", "Reload client");
      reload.type = "button";
      reload.title = `Reconnect ${selected.name}'s client`;
      reload.addEventListener("click", () => {
        liveClientFrame(selected.name)?.remove();
        operationsRequestLiveRender();
      });
      const giveBack = operationsMake("button", "clive-view-btn is-active", "Return to CaracAL+");
      giveBack.type = "button";
      giveBack.dataset.characterName = selected.name;
      const before = liveClients.get(selected.name).before;
      if (before === "paused" || before === "stopped") giveBack.textContent = "Close client";
      giveBack.title = before === "paused" || before === "stopped" ? `Close ${selected.name}'s client; ${selected.name} stays ${before}` : `Close ${selected.name}'s client and resume its scripts`;
      giveBack.addEventListener("click", () => liveClientReturn(selected.name, giveBack));
      bottomBar.append(reload, giveBack);
    } else if (selected) {
      const fullStatus = String(selected.status || "Idle");
      const place = String(selected.location || "—").replace(/^./, (c) => c.toUpperCase()).replace(/ \((.*)\)$/, " · $1");
      const where = operationsMake("span", "clive-telemetry", place);
      where.append(operationsMake("span", "clive-telemetry is-dim", ` · ${fullStatus.split("|")[0].trim()}`));
      where.title = fullStatus;
      bottomBar.append(where);
    }

    const barKey = JSON.stringify([selected?.name, operationsViewOnly, operationsLiveTheme,
      Array.from(bottomBar.querySelectorAll("button"), (button) => [button.className, button.textContent.replace(/[\d:]+/g, ""), button.disabled])]);
    bottomBar.dataset.key = barKey;
    const shownBar = dashboard.querySelector(":scope > .clive-bottom-bar");
    const keepBar = shownBar && shownBar.dataset.key === barKey && bgNode?.parentElement === dashboard ? shownBar : null;
    if (keepBar) {
      const [before, after] = [keepBar, bottomBar].map((bar) => bar.querySelector(":scope > .clive-telemetry"));
      const buttons = bottomBar.querySelectorAll("button");
      keepBar.querySelectorAll("button").forEach((button, index) => {
        if (button.textContent !== buttons[index].textContent) button.textContent = buttons[index].textContent;
      });
      if (before && after && before.outerHTML !== after.outerHTML) before.replaceWith(after);
    }

    const right = operationsMake("aside", `clive-right${operationsLiveSidebarCollapsed ? " is-collapsed" : ""}`);
    const collapseBtn = operationsMake("button", "clive-collapse-btn", operationsLiveSidebarCollapsed ? "<" : ">");
    collapseBtn.type = "button";
    collapseBtn.title = operationsLiveSidebarCollapsed ? "Show the side panels" : "Hide the side panels";
    collapseBtn.addEventListener("click", () => {
      operationsLiveSidebarCollapsed = !operationsLiveSidebarCollapsed;
      opsWriteStorage(LIVE_SIDEBAR_COLLAPSED_KEY, operationsLiveSidebarCollapsed ? "1" : "0");
      operationsRequestLiveRender();
    });
    right.appendChild(collapseBtn);

    const logsPanel = operationsMake("section", "clive-panel clive-panel-logs");
    const logsHead = operationsMake("div", "clive-panel-head");
    const expandBtn = operationsMake("button", "clive-icon-btn", "⤢");
    expandBtn.type = "button";
    expandBtn.title = "Open the whole caracAL log";
    expandBtn.addEventListener("click", () => {
      operationsLiveLogModalOpen = true;
      dashboard.dataset.layoutKey = "";
      renderOperationsDashboard();
    });
    logsHead.append(operationsMake("span", "clive-panel-title", "caracAL thread's logs"), expandBtn);
    const logsBody = operationsMake("div", "clive-logs-body");
    const logEvents = operationsActivity.slice(0, 100);
    const lastLogs = dashboard.querySelector(".clive-logs-body");
    const logKey = JSON.stringify([operationsLiveTheme, snapshots.map(s => s.role), logEvents.map(e => [e.time?.valueOf(), e.name, e.message])]);
    logsBody.dataset.logKey = logKey;
    const reuseLogs = lastLogs?.dataset.logKey === logKey && dashboard.querySelector("#caracal-live-hub-stack") === bgNode &&
      operationsLiveGraphPanel?.parentElement === lastLogs.closest(".clive-right");
    /** New lines are put on top of the ones already there. */
    const lineKey = (ev) => `${ev.time?.valueOf()}|${ev.name}|${ev.message}`;
    const oldLines = !reuseLogs && lastLogs && lastLogs._lines && lastLogs._look === operationsLiveTheme ? lastLogs._lines : null;
    const lines = logEvents.map(lineKey);
    const fresh = oldLines?.length ? lines.indexOf(oldLines[0]) : -1;
    const onTop = fresh > 0 && lines.slice(fresh).every((line, index) => line === oldLines[index]) && lastLogs.children.length === oldLines.length;
    if (!reuseLogs) (onTop ? logEvents.slice(0, fresh) : logEvents).forEach((ev) => {
      const row = operationsMake("div", "clive-log-row");
      const ts = ev.time instanceof Date ? liveLogClock.format(ev.time) : "";
      const nameEl = operationsMake("span", "clive-log-name", ev.name || "caracAL");
      const nLower = String(ev.name || "").toLowerCase();
      nameEl.style.color = nLower.includes("war") ? "#f87171"
        : (nLower.includes("rng") || nLower.includes("rang")) ? "#4ade80"
        : (nLower.includes("clr") || nLower.includes("pri")) ? "#f472b6"
        : (nLower.includes("mch") || nLower.includes("merc")) ? "#facc15"
        : (nLower.includes("mag") || nLower.includes("wiz")) ? "#60a5fa"
        : "var(--clive-accent)";
      row.append(
        operationsMake("span", "clive-log-time", ts),
        colorName(nameEl, ev.name),
        operationsMake("span", "", ev.message || ""),
      );
      logsBody.appendChild(row);
    });
    logsPanel.append(logsHead, logsBody);
    right.appendChild(logsPanel);

    const mainPanel = operationsMake("section", "clive-panel clive-panel-main");
    const mainTabs = operationsMake("div", "clive-tabs");
    [["character", "Character"], ["bank", "Bank"], ["stats", "Stats"]].forEach(([id, label]) => {
      const btn = operationsMake("button", `clive-tab${operationsLiveSidebarTab === id ? " is-active" : ""}`, label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        operationsLiveSidebarTab = id;
        opsWriteStorage(LIVE_SIDEBAR_TAB_KEY, id);
        operationsRequestLiveRender();
      });
      mainTabs.appendChild(btn);
    });
    const graphPanel = opsLiveGraphs(snapshots);
    const oldRight = graphPanel.parentElement;
    const keepRight = oldRight && oldRight.parentElement === dashboard && bgNode?.parentElement === dashboard;
    const searchFocused = Boolean(document.activeElement?.classList.contains("clive-search"));
    const sameTab = dashboard.dataset.liveTab === operationsLiveSidebarTab + selected?.name;
    const mainBody = operationsMake("div", "clive-tab-body");
    const bagSlots = () => Array.from({ length: Math.max(42, (selected.inventorySlots || []).length) }, (_, i) => (selected.inventorySlots || [])[i]);
    const patchCharacter = (body) => {
      const hero = body.querySelector(".clive-char-hero");
      const avatar = opsLiveAvatarNode(selected, { scale: 3.0, width: 100, height: 114 }, "clive-hero-avatar");
      if (hero.firstElementChild !== avatar) {
        hero.querySelector(".clive-hero-avatar")?.remove();
        hero.prepend(avatar);
      }
      const gold = `${selected.gold || "0"} gold`;
      const goldNode = hero.querySelector(".clive-char-gold");
      if (goldNode.textContent !== gold) goldNode.textContent = gold;
      liveSlotsPatch(body.querySelector(".clive-slot-grid-4"), opsEquipmentSlots(selected), selected);
      liveSlotsPatch(body.querySelector(".clive-slot-grid-7"), bagSlots(), selected);
    };
    const fillCharacter = (body, measuring) => {
      const top = operationsMake("div", "clive-char-top");
      const hero = operationsMake("div", "clive-char-hero");
      hero.append(
        measuring ? operationsMake("div", "clive-hero-avatar") : opsLiveAvatarNode(selected, { scale: 3.0, width: 100, height: 114 }, "clive-hero-avatar"),
        operationsMake("div", "clive-hero-name", selected.name),
        operationsMake("div", "clive-char-gold", `${selected.gold || "0"} gold`),
      );
      const gearGrid = operationsMake("div", "clive-slot-grid-4");
      liveSlotsPatch(gearGrid, opsEquipmentSlots(selected), selected);
      top.append(hero, gearGrid);
      body.appendChild(top);
      const invLbl = operationsMake("div", "clive-section-label clive-inv-label", `Inventory (${selected.inventory || "—"})`);
      body.appendChild(invLbl);
      const invGrid = operationsMake("div", "clive-slot-grid-7");
      liveSlotsPatch(invGrid, bagSlots(), selected);
      body.appendChild(invGrid);
      if (!measuring) liveGearDragEnable(gearGrid, invGrid);
    };
    if (operationsLiveSidebarTab === "bank") {
      const search = operationsMake("input", "clive-search");
      search.type = "search";
      search.placeholder = "search by item id or name";
      search.value = operationsLiveBankSearch;
      search.addEventListener("input", () => {
        operationsLiveBankSearch = search.value;
        dashboard.dataset.layoutKey = "";
        renderOperationsDashboard();
      });
      const bank = operationsBankRecord(snapshots);
      const bankTabs = operationsBankTabs(bank);
      const bankUsed = bankTabs.reduce((sum, t) => sum + (t.used || 0), 0);
      const bankCap = bankTabs.reduce((sum, t) => sum + (t.capacity || 42), 0);
      const bankGoldVal = opsParseNum(bank.gold ?? bank.accountGold ?? operationsAccountGold(snapshots).bankGold, 0);
      mainBody.append(search, operationsMake("div", "clive-char-gold", `${operationsFormatInteger(bankGoldVal)} gold · ${bankUsed}/${bankCap} slots`));
      if (!operationsViewOnly) {
        const actions = operationsMake("div", "clive-bank-actions");
        const sort = operationsMake("button", "clive-ui-btn clive-sort-bank");
        sort.type = "button";
        sort.title = "Send the Merchant to organize the main bank. High-stack materials first, Pouches of Poof last. Needs one free bag slot.";
        sort.addEventListener("click", () => requestBankSort());
        const status = operationsMake("span");
        status.setAttribute("role", "status");
        const move = operationsMake("button", "clive-ui-btn", "Logistics");
        move.type = "button";
        move.title = "Move items between your storage characters and the bank";
        move.addEventListener("click", () => operationsOpenScriptDashboard("logistics", "Logistics"));
        actions.append(sort, move, status);
        mainBody.append(actions);
        paintBankSort(actions);
      }
      const q = operationsLiveBankSearch.trim().toLowerCase();
      const bags = operationsStorageBags();
      mainBody.dataset.signature = JSON.stringify([q, bags, operationsViewOnly, selected?.name, selected?.equipment, bankUsed, bankCap, bankTabs.map((tab) => [tab.name, tab.slots])]);
      const previousBank = keepRight && sameTab && oldRight.querySelector(".clive-tab-body");
      const redraw = previousBank?.dataset?.signature !== mainBody.dataset.signature;
      if (redraw) bankTabs.forEach((tab) => {
        const filtered = q
          ? (tab.items || []).filter((it) => String(it?.name || "").toLowerCase().includes(q))
          : (tab.slots || []);
        if (q && !filtered.length) return;
        mainBody.appendChild(operationsMake("div", "clive-section-label", tab.name || "ITEMS"));
        const g = operationsMake("div", "clive-slot-grid-7");
        filtered.forEach(item => {
          const cell = opsSlotNode(item, selected);
          if (item?.name) {
            cell.setAttribute("role", "button");
            cell.tabIndex = 0;
            cell.addEventListener("click", () => liveBankGuide(item, selected, bankTabs));
            cell.addEventListener("keydown", event => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              cell.click();
            });
          }
          g.appendChild(cell);
        });
        mainBody.appendChild(g);
      });
      if (redraw) bags.forEach((character) => {
        const items = q ? character.items.filter((item) => item.name.toLowerCase().includes(q)) : character.items;
        if (q && !items.length) return;
        mainBody.appendChild(operationsMake("div", "clive-section-label", `${character.name} · ${character.items.length}/${character.size}`));
        const grid = operationsMake("div", "clive-slot-grid-7");
        items.forEach((item) => {
          const cell = opsSlotNode(item, selected);
          if (!operationsViewOnly && !item.l) {
            const pick = () => operationsOpenScriptDashboard("logistics", "Logistics", { owner: character.name, item });
            cell.setAttribute("role", "button");
            cell.tabIndex = 0;
            cell.addEventListener("click", pick);
            cell.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); } });
          }
          grid.appendChild(cell);
        });
        mainBody.appendChild(grid);
      });
    } else if (selected && operationsLiveSidebarTab === "stats") {
      const statGrid = (rows) => {
        const grid = operationsMake("div", "clive-stat-grid");
        rows.forEach(([label, value]) => {
          const cell = operationsMake("div", "clive-stat");
          cell.append(operationsMake("span", "", label), operationsMake("strong", "", String(value ?? "—")));
          grid.appendChild(cell);
        });
        return grid;
      };
      const impacts = selected.shared?.state?.impactSummary;
      const dps10s = selSpFrame && performance.now() - selSpFrame._receivedAt < 5000
        ? selSpFrame.self?.dps10s : null;
      mainBody.append(
        operationsMake("div", "clive-section-label", selected.name),
        statGrid([
          ["Gold/hr", selected.goldRate], ["XP/hr", selected.xpRate], ["TTLU", selected.ttl], ["CC", selected.cc],
          ["Gold mod", selected.mods?.gold], ["XP mod", selected.mods?.xp], ["Luck mod", selected.mods?.luck], ["DPS", selected.dps],
          ["DPS (10s)", Number.isFinite(dps10s) ? dps10s : "—"],
          ...(impacts ? [
            ["Recent impacts", impacts.samples], ["Avg HP error", impacts.meanHpError],
            ["Est. overheal", impacts.estimatedOverheal], ["Missed low HP", impacts.emergencyMisses],
            ["Expired shots", impacts.expired],
            ...(/warrior/i.test(selected.role) ? [["Pull holds", impacts.pressureEnabled ? impacts.pressureHolds : "Off"]] : []),
          ] : []),
        ]),
      );
      const rawMState = selected.shared?.state && typeof selected.shared.state === "object" ? selected.shared.state : {};
      const isMerchant = selected.ctype === "merchant" || selected.name === MERCHANT_NAME || "courierPhase" in rawMState || "sessionMluckTrio" in rawMState;
      if (isMerchant) operationsEnsureLiveMerchantState(selected.name);
      const mState = isMerchant ? { ...rawMState, ...(operationsLiveMerchantState || {}) } : rawMState;
      if (isMerchant && Object.keys(mState).length) {
        const fmtDur = (ms) => {
          const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
          const h = Math.floor(s / 3600);
          const m = Math.floor((s % 3600) / 60);
          const sec = s % 60;
          return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
        };
        const mCard = (label, value, sub, subCls) => {
          const card = operationsMake("div", "clive-m-card");
          card.append(
            operationsMake("div", "clive-m-card-label", label),
            operationsMake("div", "clive-m-card-val", String(value ?? "—")),
          );
          if (sub) {
            const subEl = operationsMake("div", "clive-m-card-sub" + (subCls ? ` ${subCls}` : ""), String(sub));
            card.appendChild(subEl);
          }
          return card;
        };
        const mGroup = (title, cards) => {
          const g = operationsMake("div", "clive-m-grid");
          cards.forEach((c) => g.appendChild(c));
          return [operationsMake("div", "clive-m-subhead", title), g];
        };
        const jobTitle = mState.action || mState.phase || selected.status || "Idle";
        const jobStep = mState.currentStep || "";
        const ageSec = mState.updatedAt ? Math.max(0, Math.floor((Date.now() - Number(mState.updatedAt)) / 1000)) : null;
        const hero = operationsMake("div", "clive-m-hero");
        const heroHead = operationsMake("div", "clive-m-hero-head");
        const leftLbl = operationsMake("span", "", "Currently doing");
        const rightLbl = operationsMake("span");
        if (ageSec !== null && ageSec < 120) {
          rightLbl.append(operationsMake("span", "clive-m-live-dot"), `Live · ${ageSec}s`);
        } else {
          rightLbl.textContent = "Stored state";
        }
        heroHead.append(leftLbl, rightLbl);
        hero.append(heroHead, operationsMake("div", "clive-m-hero-job", String(jobTitle)));
        if (jobStep) hero.append(operationsMake("div", "clive-m-hero-step", String(jobStep)));
        const jobElapsed = mState.actionStartedAt ? `Job: ${fmtDur(Date.now() - Number(mState.actionStartedAt))}` : "";
        const stepElapsed = mState.stepStartedAt ? `Step: ${fmtDur(Date.now() - Number(mState.stepStartedAt))}` : "";
        if (jobElapsed || stepElapsed) {
          hero.append(operationsMake("div", "clive-m-hero-time", [jobElapsed, stepElapsed].filter(Boolean).join(" · ")));
        }
        const courierStatus = !mState.courierPhase || mState.courierPhase === "idle"
          ? "Standing by"
          : String(mState.courierPhase).replace(/_/g, " ");
        const gMining = mState.gatheringMetrics?.mining || {};
        const gFishing = mState.gatheringMetrics?.fishing || {};
        const prod = mState.production || {};
        const mkt = mState.market || {};
        const mActionRow = operationsMake("div", "clive-m-actions");
        Object.assign(mActionRow.style, {
          display: "flex",
          flexWrap: "wrap",
          gap: "4px",
          marginBottom: "6px",
        });
        const mActionStatus = operationsMake("div", "clive-m-action-status");
        Object.assign(mActionStatus.style, {
          fontSize: "10px",
          color: "#8eff8e",
          marginBottom: "6px",
          display: "none",
        });
        const sendSidebarMerchantAction = async (actionLabel, actionKey) => {
          mActionStatus.style.display = "block";
          mActionStatus.style.color = "#8ef1ff";
          mActionStatus.textContent = `Sending ${actionLabel}...`;
          try {
            const response = await fetch(`/pi-merchant/${encodeURIComponent(selected.name)}/action`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: actionKey, payload: {} }),
              cache: "no-store",
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.ok) throw new Error(result.error || `${actionLabel} was rejected`);
            mActionStatus.style.color = "#8eff8e";
            mActionStatus.textContent = `${actionLabel} accepted by CaracAL.`;
          } catch (error) {
            mActionStatus.style.color = "#ff8b8b";
            mActionStatus.textContent = error.message || `${actionLabel} failed.`;
          }
        };
        const mActionBtn = (label, bg, fg, border, handler) => {
          const b = operationsMake("button", "clive-m-action-btn", label);
          b.type = "button";
          b.disabled = !!operationsViewOnly;
          Object.assign(b.style, {
            background: bg,
            color: fg,
            border: `1px solid ${border}`,
            borderRadius: "4px",
            padding: "4px 6px",
            fontSize: "10px",
            fontWeight: "700",
            letterSpacing: "0.3px",
            cursor: operationsViewOnly ? "not-allowed" : "pointer",
            opacity: operationsViewOnly ? "0.5" : "1",
            flex: "1 1 auto",
            whiteSpace: "nowrap",
          });
          if (operationsViewOnly) b.title = "Sign in to use this control";
          b.addEventListener("click", handler);
          return b;
        };
        mActionRow.append(
          mActionBtn("CONFIG", "#292342", "#d4b9ff", "#8b6dcc", () => operationsOpenScriptDashboard("merchant-config", "Merchant Configuration")),
          mActionBtn("PONTY", "#3d3218", "#ffe093", "#d6a844", () => { void sendSidebarMerchantAction("PONTY", "ponty"); }),
          mActionBtn("COURIER", "#1a2f1a", "#8eff8e", "#44bb44", () => { void sendSidebarMerchantAction("COURIER", "courier"); }),
          mActionBtn("PATROL", "#2f2440", "#e1c7ff", "#a56dcc", () => { void sendSidebarMerchantAction("PATROL", "patrol"); }),
          mActionBtn("BANK NOW", "#3d3218", "#ffe093", "#d6a844", () => { void sendSidebarMerchantAction("BANK NOW", "bank"); }),
        );
        mainBody.append(
          mActionRow,
          mActionStatus,
          hero,
          ...mGroup("Courier", [
            mCard("Status", courierStatus, `Current: ${mState.courierMember || "—"}`),
            mCard("Trips", mState.sessionCourierTrips ?? "—", `${mState.sessionDeliveries ?? "—"} deliveries`),
            mCard("Pickups", mState.sessionPickupStacks ?? "—", "Stacks collected"),
            mCard("Junk sold", mState.sessionJunkStacksSold ?? "—", "Protected loot banked"),
          ]),
          ...mGroup("Gathering", [
            mCard("Mining", gMining.status || "—", gMining.detail || ""),
            mCard("Fishing", gFishing.status || "—", gFishing.detail || ""),
          ]),
          ...mGroup("Automation", [
            mCard("Production", prod.label || prod.status || "—", prod.detail || ""),
            mCard("Market", mkt.value || mkt.status || (selected.stand ? "Stand open" : "Stand closed"), mkt.detail || ""),
          ]),
          ...mGroup("Merchant's Luck", [
            mCard("Trio casts", mState.sessionMluckTrio ?? "—", "This session"),
            mCard("Other players", mState.sessionMluckOther ?? "—", "This session"),
          ]),
        );
      } else if (!isMerchant) {
        operationsEnsureLiveCharMetrics();
        const extraEntries = operationsLiveCharMetrics || {};
        const parseEntry = (key) => {
          const raw = extraEntries[key];
          if (!raw) return null;
          if (typeof raw === "object") return raw;
          try { return JSON.parse(raw); } catch (_) { return null; }
        };
        const metricsV2 = parseEntry(`${selected.name}.CaracAL.Metrics.v2`) || {};
        const metricsData = parseEntry(`${selected.name}.Trio.metricsData`) || {};
        const trioAll = parseEntry("CaracAL.TrioMetrics.v2") || {};
        const trioMember = trioAll?.members?.[selected.name]?.metrics || {};
        const baseCm = selected.shared?.metrics && typeof selected.shared.metrics === "object" ? selected.shared.metrics : {};
        const cm = { ...trioMember, ...metricsData, ...metricsV2, ...baseCm };
        const mCard = (label, value, sub) => {
          const card = operationsMake("div", "clive-m-card");
          card.append(
            operationsMake("div", "clive-m-card-label", label),
            operationsMake("div", "clive-m-card-val", String(value ?? "—")),
          );
          if (sub) card.appendChild(operationsMake("div", "clive-m-card-sub", String(sub)));
          return card;
        };
        const mGroup = (title, cards) => {
          const g = operationsMake("div", "clive-m-grid");
          cards.forEach((c) => g.appendChild(c));
          return [operationsMake("div", "clive-m-subhead", title), g];
        };
        const startedAt = Number(cm.startedAt || cm.sessionStartedAt || 0);
        const updatedAt = Number(cm.updatedAt || Date.now());
        const elapsedMs = startedAt > 0 && updatedAt > startedAt ? Math.max(1000, updatedAt - startedAt) : 0;
        const kills = Number(cm.kills ?? cm.totals?.kills) || 0;
        const killRate = elapsedMs && kills ? `${operationsFormatCompact(kills / elapsedMs * 3600000)} / hr` : "Tracked kills";
        const lootGold = Number(cm.lootGold ?? cm.goldEarned ?? cm.totals?.goldEarned ?? cm.totals?.gold) || 0;
        const xpEarned = Number(cm.xpEarned ?? cm.totals?.xpEarned ?? cm.totals?.xp) || 0;
        const totalDmg = Number(cm.damage ?? cm.totals?.damage) || 0;
        const largestDrop = Number(metricsData.largestGoldDrop ?? cm.largestGoldDrop);
        const itemTotals = cm.itemTotals && typeof cm.itemTotals === "object" && Object.keys(cm.itemTotals).length
          ? cm.itemTotals
          : (metricsData.itemCounts && typeof metricsData.itemCounts === "object" ? metricsData.itemCounts : (cm.totals?.items || {}));
        const itemEntries = Object.entries(itemTotals).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
        const itemsTotal = itemEntries.reduce((sum, [, v]) => sum + (Number(v) || 0), 0);
        const mobKills = cm.killsByMonster && typeof cm.killsByMonster === "object" && Object.keys(cm.killsByMonster).length
          ? cm.killsByMonster
          : (metricsData.mobKills && typeof metricsData.mobKills === "object" ? metricsData.mobKills : {});
        const topMobs = Object.entries(mobKills).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 4);
        const topLoot = itemEntries.slice(0, 4);
        mainBody.append(
          ...mGroup("Session & Loot", [
            mCard("Kills", kills ? operationsFormatCompact(kills) : "—", killRate),
            mCard("Loot gold", lootGold ? operationsFormatCompact(lootGold) : "—", "Total tracked"),
            mCard("Largest gold drop", Number.isFinite(largestDrop) && largestDrop > 0 ? operationsFormatInteger(largestDrop) : "—", "Biggest single drop"),
            mCard("Items looted", itemsTotal ? operationsFormatCompact(itemsTotal) : "—", itemEntries.length ? `${itemEntries.length} kinds` : "No items yet"),
            mCard("XP earned", xpEarned ? operationsFormatCompact(xpEarned) : "—", "Total tracked"),
            mCard("Total damage", totalDmg ? operationsFormatCompact(totalDmg) : "—", "Lifetime tracked"),
          ]),
        );
        if (topMobs.length) {
          mainBody.append(...mGroup("Top kills", topMobs.map(([id, count]) => mCard(id, operationsFormatCompact(Number(count)), "killed"))));
        }
        if (topLoot.length) {
          mainBody.append(...mGroup("Top loot", topLoot.map(([id, count]) => mCard(operationsCatalogLabel(id, id), operationsFormatCompact(Number(count)), "looted"))));
        }
      }
    } else if (selected) {
      const shownBody = keepRight && sameTab && oldRight.querySelector(".clive-tab-body");
      if (shownBody && shownBody.querySelector(".clive-char-hero")) {
        patchCharacter(shownBody);
        mainBody.dataset.patched = "1";
      } else fillCharacter(mainBody);
    }
    mainPanel.append(mainTabs, mainBody);
    right.appendChild(mainPanel);

    const oldChart = keepRight && oldRight.querySelector(".clive-panel-chart");
    const liveChartActive = ["dps", "damage", "xp", "heal", "hps"].includes(operationsLiveChartTab) && liveChartRange(operationsLiveChartTab) === "Live";
    const reuseChart = oldChart && !forceChart && !liveChartActive &&
      now - Number(oldChart.dataset.drawnAt) < 15000;
    const chart = reuseChart ? null : opsLiveChartPanel(snapshots);
    if (chart) {
      chart.panel.dataset.drawnAt = String(now);
      right.appendChild(chart.panel);
    }

    dashboard.dataset.liveTab = operationsLiveSidebarTab + selected?.name;

    const children = [left, bottomBar, right];
    let keptModal = null;
    /** An open window stays in place across refreshes: only the lines that changed are swapped, so it can be scrolled. */
    const showModal = (kind, backdrop) => {
      backdrop.dataset.modal = kind;
      const old = dashboard.querySelector(`:scope > .clive-modal-backdrop[data-modal="${kind}"]`);
      if (!old || bgNode?.parentElement !== dashboard) {
        if (kind === "ledger" || kind === "tracker") scaleWithWidth(backdrop.firstElementChild, Math.min(kind === "ledger" ? 980 : 1180, innerWidth - 32));
        return void children.push(backdrop);
      }
      keptModal = old;
      children.push(old);
      if (kind === "ledger" && document.activeElement?.type === "search" && old.contains(document.activeElement)) return;
      const swap = (previous, next) => {
        if (previous.outerHTML !== next.outerHTML) previous.replaceWith(next);
      };
      const [oldModal, newModal] = [old.firstElementChild, backdrop.firstElementChild], places = scrolledParts(oldModal);
      const [oldBody, newBody] = [oldModal, newModal].map((modal) => modal.querySelector(".clive-modal-body"));
      Array.from(newModal.children).forEach((part, index) => { if (part !== newBody) swap(oldModal.children[index], part); });
      const [before, after] = [Array.from(oldBody.children), Array.from(newBody.children)];
      if (kind === "tracker") {
        const oldKey = before[0]?.dataset?.renderKey;
        const newKey = after[0]?.dataset?.renderKey;
        if (oldKey && oldKey === newKey) return;
        oldBody.replaceChildren(...after);
      } else if (before.length === after.length && kind === "controls") before.forEach((line, index) => swap(line, after[index]));
      else if (before.length === after.length && kind === "ledger") before.forEach((line, index) => {
        const [rows, next] = [line, after[index]].map((part) => part.querySelector(".clive-ledger-rows"));
        if (!rows || !next) return swap(line, after[index]);
        swap(rows.previousElementSibling, next.previousElementSibling);
        if (rows.innerHTML !== next.innerHTML) rows.replaceChildren(...next.childNodes);
      });
      else if (oldBody.innerHTML !== newBody.innerHTML) oldBody.replaceChildren(...after);
      scrollBack(oldModal, places);
    };
    const opsLiveLogNameColor = (charName) => {
      const n = String(charName || "").toLowerCase();
      if (n.includes("war")) return "#f87171";
      if (n.includes("rng") || n.includes("rang")) return "#4ade80";
      if (n.includes("clr") || n.includes("pri")) return "#f472b6";
      if (n.includes("mch") || n.includes("merc")) return "#facc15";
      if (n.includes("mag") || n.includes("wiz")) return "#60a5fa";
      return "var(--clive-accent)";
    };
    if (operationsLiveLogModalOpen) {
      const backdrop = operationsMake("div", "clive-modal-backdrop");
      const closeModal = () => {
        operationsLiveLogModalOpen = false;
        operationsRequestLiveRender();
      };
      backdrop.addEventListener("click", (evt) => {
        if (evt.target === backdrop) closeModal();
      });
      const modal = operationsMake("div", "clive-modal");
      const mHead = operationsMake("div", "clive-panel-head");
      const closeBtn = operationsMake("button", "clive-icon-btn", "×");
      closeBtn.type = "button";
      closeBtn.addEventListener("click", closeModal);
      mHead.append(operationsMake("span", "clive-panel-title", "caracAL log"), closeBtn);
      const filterRow = operationsMake("div", "clive-tabs");
      ["All", ...snapshots.map((s) => s.name)].forEach((name) => {
        const btn = operationsMake("button", `clive-tab${operationsLiveLogFilter === name ? " is-active" : ""}`, name);
        btn.type = "button";
        btn.addEventListener("click", () => {
          operationsLiveLogFilter = name;
          operationsRequestLiveRender();
        });
        filterRow.appendChild(btn);
      });
      const mBody = operationsMake("div", "clive-modal-body");
      operationsActivity
        .filter((ev) => operationsLiveLogFilter === "All" || ev.name === operationsLiveLogFilter)
        .slice(0, 1000)
        .forEach((ev) => {
          const row = operationsMake("div", "clive-log-row");
          const ts = ev.time instanceof Date ? liveLogClock.format(ev.time) : "";
          const nameEl = operationsMake("span", "clive-log-name", ev.name || "caracAL");
          nameEl.style.color = opsLiveLogNameColor(ev.name);
          colorName(nameEl, ev.name);
          row.append(
            operationsMake("span", "clive-log-time", ts),
            nameEl,
            operationsMake("span", "", ev.message || ""),
          );
          mBody.appendChild(row);
        });
      modal.append(mHead, filterRow, mBody);
      backdrop.appendChild(modal);
      showModal("logs", backdrop);
    }

    if (operationsLiveTrackerModalOpen) {
      const backdrop = operationsMake("div", "clive-modal-backdrop");
      const closeTracker = () => {
        operationsLiveTrackerModalOpen = false;
        operationsRequestLiveRender();
      };
      backdrop.addEventListener("click", (evt) => {
        if (evt.target === backdrop) closeTracker();
      });
      const modal = operationsMake("div", "clive-modal");
      if (operationsLiveTrackerBounds) {
        modal.style.left = `${operationsLiveTrackerBounds.left}px`;
        modal.style.top = `${operationsLiveTrackerBounds.top}px`;
        modal.style.transform = "none";
        if (operationsLiveTrackerBounds.width) modal.style.width = `${operationsLiveTrackerBounds.width}px`;
        if (operationsLiveTrackerBounds.height) modal.style.height = `${operationsLiveTrackerBounds.height}px`;
      }
      const mHead = operationsMake("div", "clive-panel-head");
      const closeBtn = operationsMake("button", "clive-icon-btn", "×");
      closeBtn.type = "button";
      closeBtn.addEventListener("pointerdown", (evt) => evt.stopPropagation());
      closeBtn.addEventListener("click", closeTracker);
      mHead.append(operationsMake("span", "clive-panel-title", "Tracker & exchange"), closeBtn);
      mHead.addEventListener("pointerdown", (evt) => {
        if (evt.button !== 0 || evt.target.closest("button")) return;
        evt.preventDefault();
        const rect = modal.getBoundingClientRect();
        modal.style.left = `${rect.left}px`;
        modal.style.top = `${rect.top}px`;
        modal.style.width = `${rect.width}px`;
        modal.style.height = `${rect.height}px`;
        modal.style.transform = "none";
        const startX = evt.clientX;
        const startY = evt.clientY;
        const originLeft = rect.left;
        const originTop = rect.top;
        const onMove = (moveEvt) => {
          const maxLeft = Math.max(0, window.innerWidth - 80);
          const maxTop = Math.max(0, window.innerHeight - 40);
          const nextLeft = Math.max(0, Math.min(maxLeft, originLeft + moveEvt.clientX - startX));
          const nextTop = Math.max(0, Math.min(maxTop, originTop + moveEvt.clientY - startY));
          modal.style.left = `${nextLeft}px`;
          modal.style.top = `${nextTop}px`;
          operationsLiveTrackerBounds = {
            left: nextLeft,
            top: nextTop,
            width: Math.round(modal.getBoundingClientRect().width),
            height: Math.round(modal.getBoundingClientRect().height),
          };
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
      modal.addEventListener("pointerup", () => {
        const rect = modal.getBoundingClientRect();
        operationsLiveTrackerBounds = {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
        opsWriteStorage("caracal-window-tracker", JSON.stringify(operationsLiveTrackerBounds));
      });
      const mBody = operationsMake("div", "clive-modal-body");
      mBody.appendChild(operationsTrackerPanel(snapshots));
      modal.append(mHead, mBody);
      backdrop.appendChild(modal);
      showModal("tracker", backdrop);
    }

    if (operationsLiveLedgerModalOpen) {
      const backdrop = operationsMake("div", "clive-modal-backdrop");
      const closeLedger = () => {
        operationsLiveLedgerModalOpen = false;
        operationsRequestLiveRender();
      };
      backdrop.addEventListener("click", (evt) => {
        if (evt.target === backdrop) closeLedger();
      });
      const modal = operationsMake("div", "clive-modal");
      modal.style.width = "min(980px, calc(100vw - 32px))";
      modal.style.height = "min(760px, calc(100vh - 48px))";
      modal.style.resize = "both";
      modal.style.overflow = "hidden";
      modal.style.display = "flex";
      modal.style.flexDirection = "column";
      if (operationsLiveLedgerBounds) {
        modal.style.left = `${operationsLiveLedgerBounds.left}px`;
        modal.style.top = `${operationsLiveLedgerBounds.top}px`;
        modal.style.transform = "none";
        if (operationsLiveLedgerBounds.width) modal.style.width = `${operationsLiveLedgerBounds.width}px`;
        if (operationsLiveLedgerBounds.height) modal.style.height = `${operationsLiveLedgerBounds.height}px`;
      }
      const mHead = operationsMake("div", "clive-panel-head");
      const closeBtn = operationsMake("button", "clive-icon-btn", "×");
      closeBtn.type = "button";
      closeBtn.addEventListener("pointerdown", (evt) => evt.stopPropagation());
      closeBtn.addEventListener("click", closeLedger);
      mHead.append(operationsMake("span", "clive-panel-title", "📒 Ledger — Income & Spending"), closeBtn);
      mHead.addEventListener("pointerdown", (evt) => {
        if (evt.button !== 0 || evt.target.closest("button")) return;
        evt.preventDefault();
        const rect = modal.getBoundingClientRect();
        modal.style.left = `${rect.left}px`;
        modal.style.top = `${rect.top}px`;
        modal.style.width = `${rect.width}px`;
        modal.style.height = `${rect.height}px`;
        modal.style.transform = "none";
        const startX = evt.clientX;
        const startY = evt.clientY;
        const originLeft = rect.left;
        const originTop = rect.top;
        const onMove = (moveEvt) => {
          const maxLeft = Math.max(0, window.innerWidth - 80);
          const maxTop = Math.max(0, window.innerHeight - 40);
          const nextLeft = Math.max(0, Math.min(maxLeft, originLeft + moveEvt.clientX - startX));
          const nextTop = Math.max(0, Math.min(maxTop, originTop + moveEvt.clientY - startY));
          modal.style.left = `${nextLeft}px`;
          modal.style.top = `${nextTop}px`;
          operationsLiveLedgerBounds = {
            left: nextLeft,
            top: nextTop,
            width: Math.round(modal.getBoundingClientRect().width),
            height: Math.round(modal.getBoundingClientRect().height),
          };
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
      modal.addEventListener("pointerup", () => {
        const rect = modal.getBoundingClientRect();
        operationsLiveLedgerBounds = {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
        opsWriteStorage("caracal-window-ledger", JSON.stringify(operationsLiveLedgerBounds));
      });

      const mBody = operationsMake("div", "clive-modal-body");
      mBody.style.cssText = "flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:12px;";

      const hour = 3600000;
      const ranges = { "1h": hour, "6h": 6 * hour, "24h": 24 * hour, "7d": 168 * hour, "30d": 720 * hour, "1y": 8760 * hour, All: Infinity };
      const range = ranges[operationsLiveLedgerRange] ? operationsLiveLedgerRange : "24h";
      const since = range === "All" ? 0 : Date.now() - ranges[range];

      const topBar = operationsMake("div");
      topBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;";
      const rangeRow = operationsMake("div");
      rangeRow.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;";
      Object.keys(ranges).forEach((id) => {
        const b = operationsMake("button", `clive-range-btn${id === range ? " is-active" : ""}`, id);
        b.type = "button";
        b.addEventListener("click", () => {
          operationsLiveLedgerRange = id;
          opsWriteStorage("caracal-live-ledger-range", id);
          operationsRequestLiveRender();
        });
        rangeRow.appendChild(b);
      });

      void operationsLoadLedger(range, since);
      const ledger = operationsLiveLedger.range === range ? operationsLiveLedger.data : null;
      operationsLiveLedger.snapshots = snapshots;
      const history = operationsGoldBalanceHistory(snapshots, ledger?.recordedFrom ? Math.max(since, ledger.recordedFrom) : since, "accountGold") || [];

      const tabRow = operationsMake("div");
      tabRow.style.cssText = "display:flex;gap:6px;";
      [["overview", "Overview"], ["transactions", `Transactions (${operationsFormatInteger(ledger?.count || 0)})`], ["jobs", "Jobs & ROI"]].forEach(([id, label]) => {
        const b = operationsMake("button", `clive-tab${operationsLiveLedgerTab === id ? " is-active" : ""}`, label);
        b.type = "button";
        b.addEventListener("click", () => {
          operationsLiveLedgerTab = id;
          operationsRequestLiveRender();
        });
        tabRow.appendChild(b);
      });
      tabRow.className = rangeRow.className = "clive-lg-seg";
      topBar.append(tabRow, rangeRow);
      mBody.appendChild(topBar);

      if (operationsLiveLedgerTab === "jobs") ledgerJobsPage(mBody, ledger);
      else if (operationsLiveLedgerTab === "overview") ledgerOverview(mBody, ledger, snapshots, range, history);
      else ledgerTransactions(mBody, ledger);

      modal.append(mHead, mBody);
      backdrop.appendChild(modal);
      showModal("ledger", backdrop);
    }

    if (operationsLiveControlsModalOpen) {
      const backdrop = operationsMake("div", "clive-modal-backdrop");
      const closeCtrl = () => {
        operationsLiveControlsModalOpen = false;
        operationsRequestLiveRender();
      };
      backdrop.addEventListener("click", (evt) => {
        if (evt.target === backdrop) closeCtrl();
      });
      const modal = operationsMake("div", "clive-modal");
      modal.style.height = "auto";
      modal.style.maxHeight = "92vh";
      const mHead = operationsMake("div", "clive-panel-head");
      const closeBtn = operationsMake("button", "clive-icon-btn", "×");
      closeBtn.type = "button";
      closeBtn.addEventListener("click", closeCtrl);
      mHead.append(operationsMake("span", "clive-panel-title", "🎮 CaracAL+ Controls & Panels"), closeBtn);
      const mBody = operationsMake("div", "clive-modal-body");

      const classSettingsFor = (charName, ctype, isStorage) => {
        if (isStorage) return { id: "alts", label: "Characters", icon: "🧳" };
        const role = String(ctype || "").toLowerCase();
        if (role === "merchant") {
          const teamMerchant = String(window.CARACAL_TEAM?.merchant || "").trim();
          if (teamMerchant && charName && charName !== teamMerchant) {
            return { id: "alts", label: "Characters", icon: "🧳" };
          }
          return { id: "merchant-config", label: "Merchant Settings", icon: "🏪" };
        }
        return ({
          warrior: { id: "trio-warrior-options", label: "Warrior Options", icon: "⚔️" },
          priest: { id: "trio-priest-options", label: "Priest Options", icon: "✚" },
          ranger: { id: "trio-ranger-options", label: "Ranger Options", icon: "🏹" },
          rogue: { id: "trio-rogue-options", label: "Rogue Options", icon: "🗡️" },
          mage: { id: "trio-mage-options", label: "Mage Options", icon: "🔮" },
        })[role] || null;
      };
      const makeClassSettingsButton = (charName, ctype, isStorage) => {
        const target = classSettingsFor(charName, ctype, isStorage);
        if (!target) return null;
        const btn = operationsMake("button", "clive-ctrl-tile", target.icon);
        btn.type = "button";
        btn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
        btn.title = `Open ${target.label} (${charName})`;
        btn.setAttribute("aria-label", btn.title);
        btn.addEventListener("click", () => { closeCtrl(); operationsOpenScriptDashboard(target.id, target.label, charName); });
        return btn;
      };
      mBody.appendChild(operationsMake("div", "clive-section-label", operationsViewOnly ? "Character Controls (sign in to use the buttons)" : "Character Controls"));
      snapshots.forEach((s) => {
        const row = operationsMake("div", `clive-char-ctrl-row${liveCardDragged === s.name ? " is-dragged" : ""}`);
        row.dataset.orderName = s.name;
        row.addEventListener("pointerdown", liveCardDragStart);
        const grip = operationsMake("span", "clive-row-grip", "⠿");
        grip.title = "Drag to change the order";
        const meta = operationsMake("div");
        meta.append(
          grip,
          operationsMake("strong", "", s.name),
          operationsMake("span", "clive-pcard-ping", ` · Lv.${s.level} · ${s.status || "Idle"}`),
        );
        const btns = operationsMake("div");
        btns.style.cssText = "display:flex;gap:5px;flex-wrap:wrap;";
        const settingsBtn = operationsMake("button", "clive-ctrl-tile", "⚙");
        settingsBtn.type = "button";
        settingsBtn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
        settingsBtn.title = `Open ${s.name} Settings`;
        settingsBtn.setAttribute("aria-label", settingsBtn.title);
        settingsBtn.addEventListener("click", () => { closeCtrl(); openSettingsPanel(s.name); });
        const cState = controlStates.get(s.name);
        const pausedOrStopped = Boolean(cState && (cState.paused || cState.stopped));
        const toggleBtn = operationsMake("button", "clive-ctrl-tile", pausedOrStopped ? "▶" : "⏸");
        toggleBtn.type = "button";
        toggleBtn.dataset.characterName = s.name;
        toggleBtn.disabled = operationsViewOnly;
        toggleBtn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
        toggleBtn.title = operationsViewOnly
          ? `${pausedOrStopped ? "Play" : "Pause"} ${s.name} · Sign in required`
          : (pausedOrStopped ? `Resume ${s.name}` : `Pause ${s.name}`);
        toggleBtn.setAttribute("aria-label", toggleBtn.title);
        toggleBtn.addEventListener("click", () => toggleCharacter(s.name, toggleBtn));
        const stopBtn = operationsMake("button", "clive-ctrl-tile", "■");
        stopBtn.type = "button";
        stopBtn.dataset.characterName = s.name;
        stopBtn.disabled = operationsViewOnly;
        stopBtn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
        stopBtn.title = operationsViewOnly ? `Stop ${s.name} · Sign in required` : `Stop ${s.name}`;
        stopBtn.setAttribute("aria-label", stopBtn.title);
        stopBtn.addEventListener("click", () => stopCharacter(s.name, stopBtn));
        const manual = liveClients.has(s.name);
        const manualBtn = operationsMake("button", "clive-ctrl-tile", manual ? "↩" : "🎮");
        manualBtn.type = "button";
        manualBtn.dataset.characterName = s.name;
        manualBtn.disabled = operationsViewOnly;
        manualBtn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
        manualBtn.title = operationsViewOnly
          ? `Manual control ${s.name} · Sign in required`
          : (manual ? `Return ${s.name} to CaracAL+` : `Manual control ${s.name}`);
        manualBtn.setAttribute("aria-label", manualBtn.title);
        manualBtn.addEventListener("click", () => {
          if (manual) return void liveClientReturn(s.name, manualBtn);
          operationsLiveControlsModalOpen = false;
          void liveClientOpen(s.name);
        });
        const classBtn = makeClassSettingsButton(s.name, s.ctype || cState?.ctype, Boolean(cState?.storage));
        const wolfBtn = makeLoneWolfButton(s.name, s.ctype || cState?.ctype);
        btns.append(manualBtn, ...[classBtn, wolfBtn].filter(Boolean), settingsBtn, toggleBtn, stopBtn);
        row.append(meta, btns);
        mBody.appendChild(row);
      });

      const activeNames = new Set(snapshots.map((s) => s.name));
      const allControlStates = Array.from(controlStates.values());
      const combatUsed = allControlStates.filter((c) => !c.isMerchant && (liveClients.has(c.name) || c.running || (c.enabled && !c.paused && !c.stopped))).length;
      const merchantUsed = allControlStates.filter((c) => c.isMerchant && (liveClients.has(c.name) || c.running || (c.enabled && !c.paused && !c.stopped))).length;
      const inactiveChars = allControlStates
        .filter((c) => !activeNames.has(c.name))
        .sort((a, b) => a.name.localeCompare(b.name));
      if (inactiveChars.length) {
        const subLbl = operationsMake("div", "clive-section-label");
        subLbl.style.cssText = "margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
        const slotSummary = operationsMake("span", "clive-pcard-ping", `Combat ${combatUsed}/3 · Merchant ${merchantUsed}/1`);
        slotSummary.style.cssText = "font-size:10px;font-weight:600;letter-spacing:0.03em;text-transform:none;";
        subLbl.append(operationsMake("span", "", "Other Characters"), slotSummary);
        mBody.appendChild(subLbl);
        const inactiveGrid = operationsMake("div", "clive-other-chars-grid");
        Object.assign(inactiveGrid.style, {
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(min(290px, 100%), 1fr))",
          gap: "8px",
          marginTop: "4px",
        });
        inactiveChars.forEach((c) => {
          const row = operationsMake("div", "clive-char-ctrl-row");
          Object.assign(row.style, {
            opacity: "0.9",
            margin: "0",
            padding: "8px 10px",
            gap: "8px",
            minWidth: "0",
          });
          const meta = operationsMake("div");
          Object.assign(meta.style, {
            minWidth: "0",
            overflow: "hidden",
          });
          const clsLabel = c.ctype ? (c.ctype[0].toUpperCase() + c.ctype.slice(1)) : "Combat";
          const lvLabel = c.level > 0 ? ` · Lv.${c.level}` : "";
          const stateLabel = c.running ? (c.stopped ? "Stopping" : "Starting") : c.stopped ? "Stopped" : c.paused ? "Paused" : "Offline";
          const sub = operationsMake("div", "clive-pcard-ping", `${clsLabel}${lvLabel} · ${stateLabel}`);
          sub.style.cssText = "font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
          meta.append(
            operationsMake("strong", "", c.name),
            sub,
          );
          const btns = operationsMake("div");
          btns.style.cssText = "display:flex;gap:5px;flex-wrap:nowrap;flex-shrink:0;";
          const wolfHolds = Boolean(loneWolfName) && !c.isMerchant && c.name !== loneWolfName;
          const slotFull = c.storage || wolfHolds || (c.isMerchant ? merchantUsed >= 1 : combatUsed >= 3);
          const slotReason = wolfHolds ? `${loneWolfName} is playing as a Lone Wolf. Switch that off first.` : c.isMerchant
            ? c.storage ? "Tagged for storage in the Characters window" : `Merchant slot in use (${merchantUsed}/1). Stop or pause the active merchant first.`
            : `Combat slots full (${combatUsed}/3). Stop or pause a combat character first.`;
          const startBtn = operationsMake("button", "clive-ctrl-tile", "▶");
          startBtn.type = "button";
          startBtn.disabled = operationsViewOnly || slotFull;
          startBtn.style.cssText = `padding:4px 8px;min-width:30px;justify-content:center;${slotFull ? "opacity:0.4;cursor:not-allowed;" : ""}`;
          startBtn.title = operationsViewOnly
            ? `Start ${c.name} · Sign in required`
            : slotFull ? slotReason : `Start ${c.name}`;
          startBtn.setAttribute("aria-label", startBtn.title);
          startBtn.addEventListener("click", async () => {
            startBtn.disabled = true;
            try {
              const result = await characterControlRequest(c.name, "resume");
              if (result && result.character) controlStates.set(c.name, result.character);
              await refreshCharacterControls();
              operationsRequestLiveRender();
            } catch (error) {
              if (typeof showDashboardNotice === "function") showDashboardNotice(error.message || `Unable to start ${c.name}`, true);
              startBtn.disabled = operationsViewOnly || slotFull;
            }
          });
          const settingsBtn = operationsMake("button", "clive-ctrl-tile", "⚙");
          settingsBtn.type = "button";
          settingsBtn.style.cssText = "padding:4px 8px;min-width:30px;justify-content:center;";
          settingsBtn.title = `Open ${c.name} Settings`;
          settingsBtn.setAttribute("aria-label", settingsBtn.title);
          settingsBtn.addEventListener("click", () => { closeCtrl(); openSettingsPanel(c.name); });
          const manualFull = wolfHolds || (c.isMerchant ? merchantUsed >= 1 : combatUsed >= 3);
          const manualBtn = operationsMake("button", "clive-ctrl-tile", "🎮");
          manualBtn.type = "button";
          manualBtn.disabled = operationsViewOnly || manualFull;
          manualBtn.style.cssText = `padding:4px 8px;min-width:30px;justify-content:center;${manualFull ? "opacity:0.4;cursor:not-allowed;" : ""}`;
          manualBtn.title = operationsViewOnly ? `Manual control ${c.name} · Sign in required`
            : wolfHolds ? slotReason : manualFull ? `The game allows 3 fighters and 1 merchant at a time. Pause or stop a ${c.isMerchant ? "merchant" : "fighter"} first.`
              : `Manual control ${c.name}`;
          manualBtn.setAttribute("aria-label", manualBtn.title);
          manualBtn.addEventListener("click", () => {
            operationsLiveControlsModalOpen = false;
            void liveClientOpen(c.name);
          });
          const classBtn = makeClassSettingsButton(c.name, c.ctype, Boolean(c.storage));
          const wolfBtn = makeLoneWolfButton(c.name, c.ctype);
          btns.append(manualBtn, ...[classBtn, wolfBtn].filter(Boolean), settingsBtn, startBtn);
          row.append(meta, btns);
          inactiveGrid.appendChild(row);
        });
        mBody.appendChild(inactiveGrid);
      }

      const LIVE_HIDDEN_DASHBOARD_IDS = new Set([
        "gear-tiers", "trio-log", "trio-inventory", "trio-runtime", "trio-graphs", "trio-stats", "trio-hunt-menu", "merchant-log", "merchant-server",
        "trio-bosses", "trio-timeline", "trio-map", "trio-gear", "trio-combat",
      ]);
      const addDashboardGroup = (heading, groupKey) => {
        const items = INGAME_SCRIPT_DASHBOARDS.filter((d) => d.group === groupKey && !LIVE_HIDDEN_DASHBOARD_IDS.has(d.id));
        if (groupKey === "Merchant") {
          items.push({ id: "merchant-stand", label: "Inspect stand", shortLabel: "Inspect stand", icon: "🛒", group: "Merchant" });
        }
        if (groupKey === "Trio") {
          items.push({ id: "cave-guide", label: "Cave of Many Dreams guide", shortLabel: "Cave Guide", icon: "🕳️", open: () => window.caracalCaveGuide() },
            { id: "hunt-guide", label: "Daisy's Monster Hunts guide", shortLabel: "Hunt Guide", icon: "📋", open: () => window.caracalHuntGuide() },
            { id: "witch-guide", label: "Witch's Cipher guide", shortLabel: "Witch Guide", icon: "🧙", open: () => witchGuideOpen(true) });
        }
        const rank = (d) => ["Dashboard", "Hunt"].includes(d.shortLabel) ? 0 : (d.shortLabel === "Options" || d.shortLabel === "Settings") ? 1 : 2;
        items.sort((a, b) => rank(a) - rank(b) || String(a.shortLabel || a.label).localeCompare(String(b.shortLabel || b.label)));
        if (!items.length) return;
        const lbl = operationsMake("div", "clive-section-label", heading);
        lbl.style.marginTop = "12px";
        mBody.appendChild(lbl);
        const TRIO_CLASS_IDS = new Set([
          "trio-priest-options", "trio-mage-options", "trio-ranger-options", "trio-rogue-options", "trio-warrior-options",
        ]);
        const renderTile = (d) => {
          const tile = operationsMake("button", "clive-ctrl-tile");
          tile.type = "button";
          tile.title = d.label;
          tile.append(operationsMake("span", "", d.icon || "•"), operationsMake("span", "", d.shortLabel || d.label));
          tile.addEventListener("click", () => {
            closeCtrl();
            if (d.open) d.open();
            else operationsOpenScriptDashboard(d.id, d.label);
          });
          return tile;
        };
        const mainItems = groupKey === "Trio" ? items.filter((d) => !TRIO_CLASS_IDS.has(d.id)) : items;
        const g = operationsMake("div", "clive-ctrl-grid");
        mainItems.forEach((d) => g.appendChild(renderTile(d)));
        mBody.appendChild(g);
      };

      addDashboardGroup("Trio Dashboards", "Trio");
      addDashboardGroup("Merchant Dashboards", "Merchant");

      const refLbl = operationsMake("div", "clive-section-label", "Reference & Info");
      refLbl.style.marginTop = "12px";
      mBody.appendChild(refLbl);
      const refGrid = operationsMake("div", "clive-ctrl-grid");
      [
        ["Timers", "◷", openBossTimers],
        ["Boss Radar", "📡", () => operationsOpenScriptDashboard("trio-bosses", "Boss Radar")],
        ["Characters & Storage", "🧳", () => operationsOpenScriptDashboard("alts", "Characters")],
        ["Compendium", "▤", () => operationsOpenScriptDashboard("bestiary", "Bestiary")],
        ["Ledger", "📒", () => { operationsLiveLedgerModalOpen = true; operationsRequestLiveRender(); }],
        ["Mail", "✉", () => operationsOpenScriptDashboard("mail", "Mail")],
        ["Market trends", "📈", () => operationsOpenScriptDashboard("merchant-market-trends", "Market trends")],
        ["Session & Loot", "🕒", () => operationsOpenScriptDashboard("trio-timeline", "Session & Loot")],
        ["Tracktrix", "🐾", () => { operationsLiveTrackerModalOpen = true; operationsRequestLiveRender(); }],
        ["World Map", "🗺️", () => operationsOpenScriptDashboard("trio-map", "World Map")],
      ].forEach(([label, icon, handler]) => {
        const tile = operationsMake("button", "clive-ctrl-tile");
        tile.type = "button";
        tile.title = label;
        tile.append(operationsMake("span", "", icon), operationsMake("span", "", label));
        tile.addEventListener("click", () => {
          closeCtrl();
          handler();
        });
        refGrid.appendChild(tile);
      });
      mBody.appendChild(refGrid);

      const spacer = operationsMake("div", "clive-section-label", "Panels & Tools");
      spacer.style.marginTop = "12px";
      mBody.appendChild(spacer);
      const grid = operationsMake("div", "clive-ctrl-grid");
      [
        ["Combat & XP", "⚔️", () => operationsOpenScriptDashboard("trio-combat", "Combat & XP")],
        ["Gear", "🛡️", () => operationsOpenScriptDashboard("trio-gear", "Gear")],
        ["Server & Ping", "📶", () => openServerLatencyPanel()],
        ["Settings", "⚙", () => openSettingsPanel()],
        ["System", "📈", () => openResourcePanel()],
        ["UI & Alerts", "🎨", liveUiSettingsOpen],
      ].forEach(([label, icon, handler]) => {
        const tile = operationsMake("button", "clive-ctrl-tile");
        tile.type = "button";
        tile.title = label;
        tile.append(operationsMake("span", "", icon), operationsMake("span", "", label));
        tile.addEventListener("click", () => {
          closeCtrl();
          handler();
        });
        grid.appendChild(tile);
      });
      mBody.appendChild(grid);
      modal.append(mHead, mBody);
      backdrop.appendChild(modal);
      showModal("controls", backdrop);
    }

    left.dataset.character = selected?.name || "";
    const oldLeft = dashboard.querySelector(".clive-left-stack");
    const keepList = oldLeft && oldLeft.dataset.character === left.dataset.character &&
      bgNode?.parentElement === dashboard;
    if (keepList) {
      oldLeft.className = left.className;
      oldLeft.querySelector(".clive-party-list").parentElement.replaceWith(partyWrap);
      for (const key of ["fighting", "nearby"]) {
        const selector = ".clive-" + key + "-section";
        const previous = oldLeft.querySelector(selector);
        const next = left.querySelector(selector);
        if (!next) {
          previous?.remove();
        } else if (!previous) {
          oldLeft.insertBefore(next, key === "nearby" ? oldLeft.querySelector(".clive-fighting-section") : null);
        } else {
          const scroll = previous.querySelector(".clive-list-scroll");
          const updated = next.querySelector(".clive-list-scroll");
          if (!!scroll !== !!updated) previous.replaceWith(next);
          else {
            previous.firstElementChild.textContent = next.firstElementChild.textContent;
            if (scroll) scroll.replaceChildren(...updated.children);
          }
        }
      }
    }
    if (keepRight) {
      if (oldRight.className !== right.className) {
        oldRight.className = right.className;
        oldRight.querySelector(".clive-collapse-btn").replaceWith(collapseBtn);
      }
      [logsBody, mainBody].forEach((next) => {
        if (next === logsBody) {
          if (reuseLogs) return;
          lastLogs.dataset.logKey = logKey;
          lastLogs._lines = lines;
          lastLogs._look = operationsLiveTheme;
          if (onTop) {
            lastLogs.prepend(...logsBody.childNodes);
            while (lastLogs.children.length > lines.length) lastLogs.lastElementChild.remove();
            return;
          }
        }
        if (next.dataset.patched) return;
        const previous = oldRight.querySelector("." + next.className);
        if (next === mainBody && !sameTab) previous.previousElementSibling.replaceWith(next.previousElementSibling);
        const signature = next.dataset.signature || "";
        const unchanged = next === mainBody && sameTab && signature && previous.dataset.signature === signature;
        if (next === mainBody) previous.dataset.signature = signature;
        if (unchanged) {
          previous.querySelector(".clive-char-gold").textContent = next.querySelector(".clive-char-gold").textContent;
          return;
        }
        const scroll = next === mainBody && !sameTab ? 0 : liveScrollTop(previous);
        const search = next === mainBody && sameTab && signature ? previous.querySelector(".clive-search") : null;
        if (search) {
          while (search.nextSibling) search.nextSibling.remove();
          previous.append(...Array.from(next.childNodes).slice(1));
        } else previous.replaceChildren(...next.childNodes);
        if (scroll || !sameTab) previous.scrollTop = scroll;
      });
      if (chart) {
        const oldBars = oldRight.querySelector(".clive-bars");
        const barsScroll = oldBars ? liveScrollTop(oldBars) : 0;
        oldRight.querySelector(".clive-panel-chart").replaceWith(chart.panel);
        const bars = chart.panel.querySelector(".clive-bars");
        if (bars && bars.dataset.chart === oldBars?.dataset.chart && barsScroll) bars.scrollTop = barsScroll;
      }
    } else {
      right.appendChild(graphPanel);
    }
    if (bgNode && bgNode.id === "caracal-live-hub-stack" && bgNode.parentElement === dashboard) {
      Array.from(dashboard.children).forEach((el) => {
        if (el !== bgNode && el !== keptModal && el !== keepBar && !(keepList && el === oldLeft) && !(keepRight && el === oldRight)) el.remove();
      });
      children.forEach((el) => {
        if (el !== keptModal && !(keepBar && el === bottomBar) && !(keepList && el === left) && !(keepRight && el === right)) dashboard.appendChild(el);
      });
    } else {
      dashboard.replaceChildren(bgNode, ...children);
    }
    dashboard._caracalSnapshots = snapshots;
    if (activeUnitHint) {
      const anchor = [...dashboard.querySelectorAll("[data-live-hint]")].find(el => el.dataset.liveHint === activeUnitHint.key);
      if (anchor) renderUnitHint(anchor); else closeUnitHint();
    }
    dashboard.dataset.layoutKey = `${operationsDashboardLayoutKey(snapshots)}:live`;
    if (selected) opsLiveLockPanelHeight(dashboard.querySelector(".clive-panel-main"), fillCharacter, (selected.inventorySlots || []).length);
    chart?.draw();
    operationsUpdateHistoryPanel(dashboard, snapshots);
    if (graphPanel.classList.contains("is-expanded")) operationsDrawGraphs(snapshots);
    window.requestAnimationFrame(() => {
      if (canvas) opsLiveDrawWorldCanvas(canvas, selected, snapshots);
      if (operationsLiveSidebarTab === "bank" && searchFocused) {
        const input = dashboard.querySelector(".clive-search");
        if (input && input !== document.activeElement) {
          input.focus({ preventScroll: true });
          const len = input.value.length;
          try { input.setSelectionRange(len, len); } catch (_) {}
        }
      }
    });
  }

  function renderOperationsDashboard() {
    if (document.hidden || spectatorSuspended) return;
    if (operationsLayoutMode === "live" && !operationsLiveForceRender &&
        Date.now() - operationsLiveLastRenderAt < (liveUi.lowPower ? 1600 : 800) &&
        document.getElementById(OPERATIONS_DASHBOARD_ID)?.dataset.layoutKey?.endsWith(":live")) return;
    const started = performance.now();
    try { return paintOperationsDashboard(); } finally {
      const spent = performance.now() - started;
      if (spent > 40) tellSlowFrame(`dashboard update ${Math.round(spent)}ms`);
    }
  }

  function paintOperationsDashboard() {
    const container = document.querySelector(".botUIContainer");
    const existingPausedBoxes = new Map(
      Array.from(container?.querySelectorAll(":scope > .caracal-ops-paused-placeholder") || []).map((box) => [box.dataset.characterName, box]),
    );
    const allBoxes = container
      ? Array.from(container.querySelectorAll(":scope > .box:not(.caracal-ops-paused-placeholder)"))
      : [];
    const boxes = [];
    allBoxes.forEach((box) => {
      const name = operationsRead(box, "name", "");
      if (!name) return;
      const control = controlStates.get(name);
      if (control && (control.paused || control.stopped)) {
        box.remove();
        return;
      }
      boxes.push(box);
    });
    let dashboard = document.getElementById(OPERATIONS_DASHBOARD_ID);
    const pageScroller = operationsLayoutMode === "live" ? null : document.scrollingElement || document.documentElement;
    const pageScrollX = pageScroller ? window.scrollX : 0;
    const pageScrollY = pageScroller ? Math.max(pageScroller.scrollTop || 0, window.scrollY || 0) : 0;
    const wasAtPageBottom = pageScroller
      ? pageScroller.scrollHeight - pageScrollY - window.innerHeight <= 24
      : false;
    const activityScroll = new Map(
      Array.from(dashboard?.querySelectorAll(".caracal-character-activity") || []).map((tile) => [
        tile.dataset.characterName,
        tile.querySelector(".caracal-character-activity-history")?.scrollTop || 0,
      ]),
    );
    const trackerScroll = operationsTrackerScrollPosition(dashboard?.querySelector(".caracal-ops-tracker-panel"));
    if (!dashboard) {
      dashboard = operationsMake("section");
      dashboard.id = OPERATIONS_DASHBOARD_ID;
      if (container && container.parentNode && container.parentNode !== dashboard) {
        container.parentNode.insertBefore(dashboard, container);
      }
      else if (document.body) document.body.prepend(dashboard);
    }
    dashboard.hidden = false;
    if (operationsLayoutMode !== "classic" && container && dashboard.contains(container)) {
      dashboard.after(container);
    }
    const liveSnapshots = boxes.map(operationsSnapshot);
    liveSnapshots.forEach((snapshot) => {
      const control = controlStates.get(snapshot.name);
      snapshot.paused = Boolean(control && control.paused);
      snapshot.stopped = Boolean(control && control.stopped);
      operationsLastSnapshots.set(snapshot.name, snapshot);
      if (Date.now() - (operationsLastBoxes.get(snapshot.name)?._copiedAt || 0) > 20000) {
        const copy = snapshot.box.cloneNode(true);
        copy._copiedAt = Date.now();
        operationsLastBoxes.set(snapshot.name, copy);
      }
    });
    const liveNames = new Set(liveSnapshots.map((snapshot) => snapshot.name));
    const pausedStates = Array.from(controlStates.values())
      .filter((state) => state && state.paused && !state.stopped && !liveNames.has(state.name))
      .sort((left, right) => left.name.localeCompare(right.name));
    const pausedNames = new Set(pausedStates.map((state) => state.name));
    existingPausedBoxes.forEach((box, name) => {
      if (!pausedNames.has(name)) box.remove();
    });
    const pausedBoxes = [];
    const pausedSnapshots = pausedStates.map((state) => {
      const pausedPreview = operationsPausedSnapshot(state.name, state, null);
      const placeholder = operationsPausedCharacterBox(
        pausedPreview,
        existingPausedBoxes.get(state.name) || operationsLastBoxes.get(state.name),
      );
      pausedBoxes.push(placeholder);
      return operationsPausedSnapshot(state.name, state, placeholder);
    });
    pausedBoxes.forEach((box) => {
      if (box.parentElement !== container) container?.appendChild(box);
    });
    const snapshots = [...liveSnapshots, ...pausedSnapshots];
    if (!snapshots.length) {
      dashboard.hidden = true;
      return;
    }
    snapshots.forEach((snapshot) => {
      operationsRecordActivity(snapshot);
    });
    if (operationsLayoutMode === "detailed") {
      operationsRenderDetailedDashboard(dashboard, snapshots);
      operationsPersistStats(snapshots);
      return;
    }
    if (operationsLayoutMode === "live") {
      operationsRenderLiveDashboard(dashboard, snapshots);
      operationsPersistStats(snapshots);
      return;
    }
    document.body.classList.remove("caracal-detailed-layout", "caracal-live-layout");
    const layoutKey = operationsDashboardLayoutKey(snapshots);
    if (dashboard.dataset.layoutKey === layoutKey) {
      operationsUpdateDashboard(dashboard, snapshots);
      return;
    }
    const online = snapshots.filter((snapshot) => snapshot.online).length;
    const active = snapshots.filter((snapshot) => snapshot.active).length;
    const trio = operationsTrioRecord(snapshots);
    const session = operationsSessionSummary(snapshots);
    const totalGoldRate = operationsTrioRate(trio, snapshots, "gold");
    const totalXpRate = operationsTrioRate(trio, snapshots, "xp");
    const maxRate = Math.max(1, ...snapshots.map((snapshot) => snapshot.xpRateNumber || 0), ...snapshots.map((snapshot) => snapshot.goldRateNumber || 0));
    const accountGold = operationsAccountGold(snapshots);

    const header = operationsMake("div", "caracal-ops-header");
    const heading = operationsMake("div", "caracal-ops-heading");
    heading.append(
      operationsMake("div", "caracal-ops-title", "CaracAL+"),
    );
    const headerActions = operationsHeaderActions(snapshots);
    const accountGoldNode = operationsMake("div", "caracal-ops-account-gold");
    const bankGoldText = accountGold.bankGold === null ? "—" : operationsFormatCompact(accountGold.bankGold);
    const totalGoldText = accountGold.total === null ? "—" : operationsFormatCompact(accountGold.total);
    const carriedGoldText = accountGold.carried === null ? "—" : operationsFormatCompact(accountGold.carried);
    accountGoldNode.title = `Bank: ${bankGoldText}; carried: ${carriedGoldText}; combined: ${totalGoldText} gold.`;
    accountGoldNode.append(
      operationsMake("div", "caracal-ops-account-gold-main", `◉ ${bankGoldText}`),
      operationsMake("div", "caracal-ops-account-gold-total", `(${totalGoldText} total)`),
    );
    const uptime = operationsMake("div", "caracal-ops-uptime");
    uptime.append(
      operationsMake("div", "caracal-ops-label", "Longest character uptime"),
      operationsMake("div", "caracal-ops-uptime-value", session.longestUptimeText),
    );
    header.append(heading, headerActions, accountGoldNode, uptime);

    const summary = operationsMake("div", "caracal-ops-summary-grid");
    summary.append(
      (() => { const card = operationsMake("div", "caracal-ops-summary-card"); card.append(operationsMake("div", "caracal-ops-label", "Online"), operationsMake("div", "caracal-ops-summary-value", `${online} / ${snapshots.length}`)); return card; })(),
       (() => { const card = operationsMake("div", "caracal-ops-summary-card"); card.title = "XP earned from saved character metrics, which persist across restarts and may have different start dates."; card.append(operationsMake("div", "caracal-ops-label", "Tracked XP"), operationsMake("div", "caracal-ops-summary-value", operationsFormatCompact(session.xpEarned))); return card; })(),
       (() => { const card = operationsMake("div", "caracal-ops-summary-card"); card.title = "Gross loot gold from saved character metrics, which persist across restarts and may have different start dates. Transfers and bank deposits are excluded; spending does not reduce this total."; card.append(operationsMake("div", "caracal-ops-label", "Tracked loot gold"), operationsMake("div", "caracal-ops-summary-value", operationsFormatCompact(session.goldEarned))); return card; })(),
      (() => { const card = operationsMake("div", "caracal-ops-summary-card"); card.append(operationsMake("div", "caracal-ops-label", "Active / rates"), operationsMake("div", "caracal-ops-summary-value", `${active} · ${operationsFormatCompact(totalXpRate)} XP/h`)); return card; })(),
    );

    const bottom = operationsMake("div", "caracal-ops-bottom-grid");
    const graphs = operationsGraphsPanel(snapshots);
    bottom.append(graphs, operationsLootPanel(snapshots), operationsBankPanel(snapshots), operationsHistoricalPanel(), operationsTrackerPanel(snapshots));
    if (container) {
      container.hidden = false;
      operationsLayoutCharacterTiles(container, [...boxes, ...pausedBoxes], snapshots);
    }
    const dashboardChildren = [header, summary];
    if (container) dashboardChildren.push(container);
    dashboardChildren.push(bottom);
    dashboard.replaceChildren(...dashboardChildren);
    dashboard.dataset.layoutKey = layoutKey;
    dashboard._caracalSnapshots = snapshots;
    operationsPersistStats(snapshots);
    operationsUpdateHistoryPanel(dashboard, snapshots);
    operationsDrawGraphs(snapshots);
    const restoreScroll = () => {
      const nextScroller = document.scrollingElement || document.documentElement;
      const maxPageScroll = nextScroller ? Math.max(0, nextScroller.scrollHeight - window.innerHeight) : 0;
      const nextPageScroll = wasAtPageBottom ? maxPageScroll : Math.min(pageScrollY, maxPageScroll);
      window.scrollTo(pageScrollX, nextPageScroll);
      dashboard.querySelectorAll(".caracal-character-activity").forEach((tile) => {
        const history = tile.querySelector(".caracal-character-activity-history");
        const savedScroll = activityScroll.get(tile.dataset.characterName);
        if (history && savedScroll !== undefined) history.scrollTop = Math.min(savedScroll, history.scrollHeight);
      });
      operationsRestoreTrackerScroll(dashboard, trackerScroll);
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(restoreScroll));
  }

  function updateCharacterControlButton(button) {
    const name = button.dataset.characterName || "character";
    const state = controlStates.get(name);
    const paused = state ? state.paused : false;
    const stopped = state ? state.stopped : false;
    const label = paused || stopped ? "▶" : "⏸";
    if (button.textContent !== label) button.textContent = label;
    button.title = stopped
      ? "Start " + name + " on the server"
      : paused
      ? "Resume " + name + " on the server"
      : "Pause " + name + " on the server before logging in elsewhere";
    button.setAttribute("aria-label", stopped ? "Start " + name : paused ? "Resume " + name : "Pause " + name);
  }

  function updateCharacterStopButton(button) {
    const name = button.dataset.characterName || "character";
    const state = controlStates.get(name);
    const stopped = state ? state.stopped : false;
    button.disabled = stopped;
    button.title = stopped ? name + " is already stopped" : "Stop " + name + " and remove its tile";
    button.setAttribute("aria-label", button.title);
  }

  function markCharacterControlsViewOnly() {
    const changed = !operationsViewOnly || !operationsAuthLoaded;
    operationsViewOnly = true;
    operationsAuthLoaded = true;
    if (changed) {
      document.getElementById(MENU_ID)?.remove();
      operationsMarkLayoutDirty();
      mountToolsButton();
      bindCharacterNames();
      renderOperationsDashboard();
    }
  }

  /** Every window is built for the team the page was opened with, so after a swap the page loads itself again, at most once in 20 seconds. */
  function reloadForNewTeam(members) {
    const own = window.CARACAL_TEAM?.members;
    if (!Array.isArray(members) || !Array.isArray(own) || [...members].sort().join() === [...own].sort().join()) return false;
    try {
      if (Date.now() - Number(sessionStorage.getItem("caracal-team-reload")) < 20000) return false;
      sessionStorage.setItem("caracal-team-reload", String(Date.now()));
    } catch { return false; }
    setTimeout(() => location.reload(), 1500);
    return true;
  }

  let loneWolfName = null;

  /** Switches Lone Wolf on or off for this fighter. Null for merchants. */
  function makeLoneWolfButton(name, ctype) {
    if (!ctype || ctype === "merchant") return null;
    const on = loneWolfName === name, button = operationsMake("button", "clive-ctrl-tile", "🐺");
    button.type = "button";
    button.dataset.loneWolf = name;
    button.style.cssText = `padding:4px 8px;min-width:30px;justify-content:center;${on ? "outline:2px solid #facc15;" : ""}`;
    button.disabled = operationsViewOnly || Boolean(loneWolfName && !on);
    button.title = on ? `Lone Wolf is on: end it and bring the team back`
      : loneWolfName ? `${loneWolfName} is playing as a Lone Wolf. Switch that off first.`
        : `Lone Wolf: only ${name} and the Merchant play, for 3× gold, XP and luck${operationsViewOnly ? " · Sign in required" : ""}`;
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(on));
    button.addEventListener("click", async () => {
      if (!on && !window.confirm(`Start Lone Wolf with ${name}?\n\nAll other fighters are stopped and miss bosses and events until you switch it off. The game gives the bonus (3× gold, XP and luck) within about five minutes.`)) return;
      button.disabled = true;
      try {
        if (!on) controlStates.forEach((state) => { if (!state.isMerchant) liveClientRelease(state.name); });
        await characterControlRequest(name, on ? "lonewolf-off" : "lonewolf-on");
        showDashboardNotice(on ? "Lone Wolf is off. The team is starting." : `Lone Wolf is on. ${name} is starting.`);
      } catch (error) {
        showDashboardNotice(`Lone Wolf failed: ${error?.message || "unknown error"}`, true);
      }
      await refreshCharacterControls();
      operationsRequestLiveRender();
    });
    return button;
  }

  async function refreshCharacterControls() {
    if (operationsViewOnly) return;
    try {
      const response = await fetch("/pi-control/state", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401 || response.status === 403) {
        markCharacterControlsViewOnly();
        return;
      }
      if (!response.ok) return;
      const payload = await response.json();
      loneWolfName = payload.loneWolf || null;
      reloadForNewTeam(payload.team);
      (payload.characters || []).forEach((state) => {
        if (state && state.name) controlStates.set(state.name, state);
      });
      document.querySelectorAll("[" + CHARACTER_CONTROL_ATTR + "]").forEach(updateCharacterControlButton);
      document.querySelectorAll("[" + CHARACTER_STOP_ATTR + "]").forEach(updateCharacterStopButton);
      renderCharacterControls();
    } catch (error) {
      console.debug("Character control state unavailable", error);
    }
  }

  function renderCharacterControls() {
    const container = document.getElementById(CHARACTER_CONTROLS_ID);
    if (!container) return;
    while (container.firstChild) container.removeChild(container.firstChild);
    Array.from(controlStates.values())
      .sort((left, right) => left.name.localeCompare(right.name))
      .forEach((state) => {
        const row = style(document.createElement("div"), {
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) 28px 28px",
          alignItems: "center",
          gap: "5px",
          margin: "3px 0",
          minHeight: "28px",
          color: "#eee",
          font: "12px system-ui, sans-serif",
        });
        const label = style(document.createElement("span"), {
          minWidth: "0",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          lineHeight: "18px",
        });
        label.textContent = state.name + (state.stopped ? " (stopped)" : state.paused ? " (paused)" : "");
        label.title = label.textContent;
        const button = makeCharacterControlButton(state.name);
        const stopButton = makeCharacterStopButton(state.name);
        button.style.margin = "0";
        stopButton.style.margin = "0";
        row.append(label, button, stopButton);
        container.appendChild(row);
      });
  }

  async function characterControlRequest(name, action) {
    const response = await fetch(
      "/pi-control/" + action + "/" + encodeURIComponent(name),
      {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { accept: "application/json" },
      },
    );
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      const error = new Error("Your CaracAL session has expired. Sign in again to use character controls.");
      error.auth = true;
      throw error;
    }
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "The server did not accept the character control request");
    }
    if (payload.character) controlStates.set(name, payload.character);
  }

  async function toggleCharacter(name, button) {
    if (operationsViewOnly) return;
    const current = controlStates.get(name);
    const action = current && (current.paused || current.stopped) ? "resume" : "pause";
    button.disabled = true;
    button.textContent = "…";
    try {
      if (action === "resume") liveClientRelease(name);
      await characterControlRequest(name, action);
      operationsLiveForceRender = true;
      renderOperationsDashboard();
    } catch (error) {
      console.error("Character control failed", name, error);
      if (error && error.auth) markCharacterControlsViewOnly();
      showDashboardNotice(`${name} control failed: ${error && error.message ? error.message : "unknown error"}`, true);
    } finally {
      button.disabled = false;
      updateCharacterControlButton(button);
      await refreshCharacterControls();
    }
  }

  async function stopCharacter(name, button) {
    if (operationsViewOnly) return;
    button.disabled = true;
    try {
      liveClientRelease(name);
      const known = controlStates.get(name);
      if (known) controlStates.set(name, { ...known, stopped: true, paused: false, enabled: false });
      operationsRequestLiveRender();
      await characterControlRequest(name, "stop");
      operationsRequestLiveRender();
    } catch (error) {
      console.error("Character stop failed", name, error);
      if (error && error.auth) markCharacterControlsViewOnly();
      showDashboardNotice(`${name} stop failed: ${error && error.message ? error.message : "unknown error"}`, true);
    } finally {
      button.disabled = false;
      updateCharacterStopButton(button);
      await refreshCharacterControls();
      operationsRequestLiveRender();
    }
  }

  function makeCharacterControlButton(name) {
    const button = style(document.createElement("button"), {
      display: "inline-block",
      boxSizing: "border-box",
      width: "28px",
      minWidth: "28px",
      height: "24px",
      margin: "0 0 0 4px",
      padding: "0",
      cursor: "pointer",
      border: "1px solid #777",
      borderRadius: "3px",
      background: "#353535",
      color: "#fff",
      font: "14px system-ui, sans-serif",
      lineHeight: "18px",
      verticalAlign: "middle",
    });
    button.type = "button";
    button.setAttribute(CHARACTER_CONTROL_ATTR, "");
    button.dataset.characterName = name;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleCharacter(button.dataset.characterName, button);
    });
    updateCharacterControlButton(button);
    return button;
  }

  function makeCharacterStopButton(name) {
    const button = style(document.createElement("button"), {
      display: "inline-block",
      boxSizing: "border-box",
      width: "28px",
      minWidth: "28px",
      height: "24px",
      margin: "0 0 0 4px",
      padding: "0",
      cursor: "pointer",
      border: "1px solid #8b4d54",
      borderRadius: "3px",
      background: "#3a1d22",
      color: "#ffd8d8",
      font: "14px system-ui, sans-serif",
      lineHeight: "18px",
      verticalAlign: "middle",
    });
    button.type = "button";
    button.textContent = "■";
    button.setAttribute(CHARACTER_STOP_ATTR, "");
    button.dataset.characterName = name;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      stopCharacter(button.dataset.characterName, button);
    });
    updateCharacterStopButton(button);
    return button;
  }

  function makeCharacterHubButton(name) {
    const button = style(document.createElement("button"), {
      display: "inline-block",
      width: "auto",
      minWidth: "24px",
      margin: "0 0 0 8px",
      padding: "2px 5px",
      cursor: "pointer",
      border: "1px solid #777",
      borderRadius: "3px",
      background: "#353535",
      color: "#fff",
      font: "13px system-ui, sans-serif",
      lineHeight: "1",
      verticalAlign: "middle",
    });
    button.type = "button";
    button.textContent = "🔍";
    button.title = "Open the Character Hub focused on " + name;
    button.setAttribute("aria-label", "Open Character Hub focused on " + name);
    button.setAttribute(CHARACTER_HUB_ATTR, "");
    button.dataset.characterName = name;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const nameElement = button.parentElement && button.parentElement.querySelector(".textDisplayValue");
      openHub(button.dataset.characterName, nameElement);
    });
    return button;
  }

  function makeCharacterSettingsButton(name) {
    const button = style(document.createElement("button"), {
      display: "inline-block",
      width: "auto",
      minWidth: "24px",
      margin: "0 0 0 8px",
      padding: "2px 5px",
      cursor: "pointer",
      border: "1px solid #777",
      borderRadius: "3px",
      background: "#353535",
      color: "#fff",
      font: "13px system-ui, sans-serif",
      lineHeight: "1",
      verticalAlign: "middle",
    });
    button.type = "button";
    button.textContent = "⚙";
    button.title = "Edit CaracAL settings for " + name;
    button.setAttribute("aria-label", "Edit CaracAL settings for " + name);
    button.setAttribute(CHARACTER_SETTINGS_ATTR, "");
    button.dataset.characterName = name;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openSettingsPanel(button.dataset.characterName);
    });
    return button;
  }

  function makeCharacterScriptShortcut(name, dashboard) {
    const button = style(document.createElement("button"), {
      display: "inline-block",
      boxSizing: "border-box",
      width: "24px",
      minWidth: "24px",
      height: "24px",
      margin: "0 0 0 3px",
      padding: "0",
      cursor: "pointer",
      border: "1px solid #456276",
      borderRadius: "5px",
      background: "#172535",
      color: "#bfe9f0",
      font: "13px system-ui, sans-serif",
      lineHeight: "21px",
      verticalAlign: "middle",
    });
    button.type = "button";
    button.textContent = dashboard.icon;
    button.title = dashboard.label;
    button.setAttribute("aria-label", dashboard.label);
    button.setAttribute("data-pi-script-shortcut", dashboard.id);
    button.dataset.characterName = name;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      operationsOpenScriptDashboard(dashboard.id, dashboard.label);
    });
    return button;
  }

  const CHARACTER_SCRIPT_SHORTCUTS = {
    [LEADER_NAME]: [
      { id: "trio-hunt", label: "Trio Hunt", icon: "🎯" },
      { id: "trio-inventory", label: "Trio Inventory", icon: "🎒" },
      ...INGAME_SCRIPT_DASHBOARDS.filter((dashboard) => [
        "trio-options", "trio-hunt-menu", "trio-log", "trio-stats", "trio-graphs",
      ].includes(dashboard.id)),
    ],
    [MERCHANT_NAME]: [
      { id: "merchant-dashboard", label: "Merchant Dashboard", icon: "🏪" },
      { id: "merchant-route", label: "Merchant Patrol Route Editor", icon: "🧭" },
      ...INGAME_SCRIPT_DASHBOARDS.filter((dashboard) => [
        "merchant-config", "merchant-log", "merchant-server", "merchant-loot",
        "merchant-upgrade", "merchant-anniversary", "merchant-ponty", "merchant-deliver", "merchant-craft",
      ].includes(dashboard.id)),
    ],
  };

  function closeOverlay() {
    document.getElementById(OVERLAY_ID)?.remove();
  }

  function characterWindowElements() {
    return Array.from(document.querySelectorAll("[" + CHARACTER_WINDOW_ATTR + "]"));
  }

  function findCharacterWindow(name, kind = "character") {
    return characterWindowElements().find((element) =>
      element.dataset.characterName === name && element.dataset.windowKind === kind,
    );
  }

  function findCharacterNameElement(name) {
    return Array.from(document.querySelectorAll(".botUIContainer > .box .name .textDisplayValue"))
      .find((element) => element.textContent.trim() === name) || null;
  }

  function characterWindowLayout() {
    return {
      version: 1,
      windows: characterWindowElements().filter((windowElement) =>
        windowElement.dataset.windowKind === "character",
      ).map((windowElement) => {
        const rect = windowElement.getBoundingClientRect();
        return {
          name: windowElement.dataset.characterName,
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      }),
    };
  }

  function persistCharacterWindowLayout() {
    if (restoringPersistedWindows) return;
    if (!persistedWindowLayoutReady) return;
    if (persistWindowLayoutTimer) window.clearTimeout(persistWindowLayoutTimer);
    persistWindowLayoutTimer = window.setTimeout(async () => {
      persistWindowLayoutTimer = null;
      try {
        const response = await fetch(CHARACTER_WINDOW_LAYOUT_ENDPOINT, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(characterWindowLayout()),
          cache: "no-store",
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
      } catch (error) {
        console.debug("Character window layout could not be saved", error);
      }
    }, 100);
  }

  async function loadPersistedCharacterWindowLayout() {
    try {
      const response = await fetch(CHARACTER_WINDOW_LAYOUT_ENDPOINT, { cache: "no-store" });
      if (!response.ok) return;
      const payload = await response.json();
      persistedWindowLayout = payload && Array.isArray(payload.windows)
        ? { version: 1, windows: payload.windows }
        : { version: 1, windows: [] };
      persistedWindowLayoutReady = true;
      restorePersistedCharacterWindows();
    } catch (error) {
      console.debug("Character window layout unavailable", error);
    }
  }

  function restorePersistedCharacterWindows() {
    if (persistedWindowRestoreAttempted || !persistedWindowLayout) return;
    const availableNames = new Set(
      Array.from(document.querySelectorAll(".botUIContainer > .box .name .textDisplayValue"))
        .map((element) => element.textContent.trim())
        .filter(Boolean),
    );
    if (!availableNames.size) return;
    persistedWindowRestoreAttempted = true;
    restoringPersistedWindows = true;
    try {
      persistedWindowLayout.windows
        .filter((windowState) => windowState && availableNames.has(windowState.name) && !liveClients.has(windowState.name))
        .forEach((windowState) => {
          const nameElement = findCharacterNameElement(windowState.name);
          const windowElement = openCharacterWindow(windowState.name, nameElement);
          if (windowElement) {
            windowElement.style.left = Number(windowState.left) + "px";
            windowElement.style.top = Number(windowState.top) + "px";
            windowElement.style.width = Number(windowState.width) + "px";
            windowElement.style.height = Number(windowState.height) + "px";
            clampCharacterWindow(windowElement);
          }
        });
    } finally {
      restoringPersistedWindows = false;
    }
  }

  function ensureCharacterWindowsLayer() {
    let layer = document.getElementById(CHARACTER_WINDOWS_ID);
    if (layer) return layer;
    layer = style(document.createElement("div"), {
      position: "fixed",
      inset: "0",
      zIndex: "2147483000",
      pointerEvents: "none",
    });
    layer.id = CHARACTER_WINDOWS_ID;
    document.body.appendChild(layer);
    return layer;
  }

  function bringCharacterWindowToFront(windowElement) {
    nextWindowZIndex += 1;
    windowElement.style.zIndex = String(nextWindowZIndex);
  }

  function characterWindowStateKey(name, kind = "character") {
    return CHARACTER_WINDOW_STATE_PREFIX + kind + ":" + encodeURIComponent(name);
  }

  function readCharacterWindowState(name, kind = "character") {
    try {
      const stored = JSON.parse(window.localStorage.getItem(characterWindowStateKey(name, kind)) || "null");
      if (!stored || typeof stored !== "object") return null;
      const numeric = [stored.left, stored.top, stored.width, stored.height];
      if (!numeric.every((value) => Number.isFinite(Number(value)))) return null;
      return {
        left: Number(stored.left),
        top: Number(stored.top),
        width: Number(stored.width),
        height: Number(stored.height),
      };
    } catch (error) {
      return null;
    }
  }

  function saveCharacterWindowState(windowElement) {
    if (!windowElement || !windowElement.isConnected) return;
    const rect = windowElement.getBoundingClientRect();
    try {
      window.localStorage.setItem(
        characterWindowStateKey(
          windowElement.dataset.characterName,
          windowElement.dataset.windowKind || "character",
        ),
        JSON.stringify({
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        }),
      );
    } catch (error) {
      console.debug("Character window position could not be saved", error);
    }
  }

  function clampCharacterWindow(windowElement) {
    if (!windowElement || !windowElement.isConnected) return;
    const margin = 8;
    const rect = windowElement.getBoundingClientRect();
    const maxWidth = Math.max(360, window.innerWidth - margin * 2);
    const maxHeight = Math.max(260, window.innerHeight - margin * 2);
    const width = Math.min(Math.max(rect.width, 360), maxWidth);
    const height = Math.min(Math.max(rect.height, 260), maxHeight);
    const left = Math.min(Math.max(rect.left, margin), Math.max(margin, window.innerWidth - width - margin));
    const top = Math.min(Math.max(rect.top, margin), Math.max(margin, window.innerHeight - height - margin));
    windowElement.style.width = Math.round(width) + "px";
    windowElement.style.height = Math.round(height) + "px";
    windowElement.style.left = Math.round(left) + "px";
    windowElement.style.top = Math.round(top) + "px";
  }

  function closeCharacterWindow(windowElement) {
    if (!windowElement) return;
    saveCharacterWindowState(windowElement);
    windowElement.remove();
    const layer = document.getElementById(CHARACTER_WINDOWS_ID);
    if (layer && !layer.children.length) layer.remove();
    persistCharacterWindowLayout();
  }

  function resetCharacterWindow(windowElement) {
    const index = characterWindowElements().indexOf(windowElement);
    windowElement.style.left = Math.min(24 + Math.max(index, 0) * 34, Math.max(8, window.innerWidth - 768)) + "px";
    windowElement.style.top = Math.min(58 + Math.max(index, 0) * 34, Math.max(8, window.innerHeight - 548)) + "px";
    windowElement.style.width = Math.min(760, Math.max(360, window.innerWidth - 32)) + "px";
    windowElement.style.height = Math.min(540, Math.max(260, window.innerHeight - 82)) + "px";
    clampCharacterWindow(windowElement);
    saveCharacterWindowState(windowElement);
    bringCharacterWindowToFront(windowElement);
    persistCharacterWindowLayout();
  }

  function finishCharacterWindowInteraction() {
    if (!activeWindowInteraction) return;
    saveCharacterWindowState(activeWindowInteraction.windowElement);
    persistCharacterWindowLayout();
    document.body.style.userSelect = "";
    activeWindowInteraction = null;
  }

  function updateCharacterWindowInteraction(event) {
    const interaction = activeWindowInteraction;
    if (!interaction || (interaction.pointerId !== undefined && interaction.pointerId !== event.pointerId)) return;
    const deltaX = event.clientX - interaction.startX;
    const deltaY = event.clientY - interaction.startY;
    if (interaction.kind === "drag") {
      interaction.windowElement.style.left = Math.round(interaction.left + deltaX) + "px";
      interaction.windowElement.style.top = Math.round(interaction.top + deltaY) + "px";
    } else {
      interaction.windowElement.style.width = Math.round(interaction.width + deltaX) + "px";
      interaction.windowElement.style.height = Math.round(interaction.height + deltaY) + "px";
    }
    clampCharacterWindow(interaction.windowElement);
  }

  function beginCharacterWindowInteraction(event, windowElement, kind) {
    if (event.button !== undefined && event.button !== 0) return;
    if (kind === "drag" && event.target.closest("button")) return;
    const rect = windowElement.getBoundingClientRect();
    activeWindowInteraction = {
      kind,
      pointerId: event.pointerId,
      windowElement,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    bringCharacterWindowToFront(windowElement);
    document.body.style.userSelect = "none";
    event.preventDefault();
  }

  document.addEventListener("pointermove", updateCharacterWindowInteraction);
  document.addEventListener("pointerup", finishCharacterWindowInteraction);
  document.addEventListener("pointercancel", finishCharacterWindowInteraction);

  function openCharacterWindow(name, nameElement, options = {}) {
    const kind = options.kind || "character";
    const source = options.source || characterClientUrl(name, nameElement);
    const existing = findCharacterWindow(name, kind);
    if (existing) {
      const frame = existing.querySelector("iframe");
      if (frame && frame.src !== source) frame.src = source;
      bringCharacterWindowToFront(existing);
      return existing;
    }

    const layer = ensureCharacterWindowsLayer();
    const windowElement = style(document.createElement("section"), {
      position: "fixed",
      left: "24px",
      top: "58px",
      width: "760px",
      height: "540px",
      minWidth: "360px",
      minHeight: "260px",
      maxWidth: "calc(100vw - 16px)",
      maxHeight: "calc(100vh - 16px)",
      display: "flex",
      flexDirection: "column",
      boxSizing: "border-box",
      pointerEvents: "auto",
      background: "#111",
      border: "2px solid #777",
      borderRadius: "6px",
      boxShadow: "0 8px 30px rgba(0, 0, 0, .7)",
      overflow: "hidden",
      resize: "both",
    });
    windowElement.className = "pi-character-window";
    windowElement.setAttribute(CHARACTER_WINDOW_ATTR, "");
    windowElement.dataset.characterName = name;
    windowElement.dataset.windowKind = kind;

    const titlebar = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      flex: "0 0 34px",
      minHeight: "34px",
      padding: "4px 6px 4px 10px",
      boxSizing: "border-box",
      cursor: "move",
      background: "#202020",
      color: "#eee",
      font: "bold 13px system-ui, sans-serif",
      userSelect: "none",
    });
    titlebar.className = "pi-character-titlebar";
    titlebar.title = options.dragTitle || "Drag to move this window";

    const title = document.createElement("span");
    title.textContent = options.title || (name + " — Adventure Land client");
    title.style.overflow = "hidden";
    title.style.textOverflow = "ellipsis";
    title.style.whiteSpace = "nowrap";

    const actions = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      flex: "0 0 auto",
    });

    const actionButton = (label, titleText, onClick) => {
      const button = style(document.createElement("button"), {
        cursor: "pointer",
        border: "1px solid #777",
        borderRadius: "3px",
        padding: "2px 7px",
        background: "#333",
        color: "#fff",
        font: "12px system-ui, sans-serif",
      });
      button.type = "button";
      button.textContent = label;
      button.title = titleText;
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      });
      return button;
    };

    actions.append(
      actionButton("Reset", "Reset position and size", () => resetCharacterWindow(windowElement)),
      actionButton("Close", options.closeTitle || "Close this window", () => closeCharacterWindow(windowElement)),
    );
    titlebar.append(title, actions);
    titlebar.addEventListener("pointerdown", (event) => beginCharacterWindowInteraction(event, windowElement, "drag"));

    const frame = style(document.createElement("iframe"), {
      flex: "1 1 auto",
      minHeight: "0",
      width: "100%",
      border: "0",
      background: "#111",
    });
    frame.title = options.frameTitle || ("Adventure Land client for " + name);
    frame.src = source;

    const resizeHandle = style(document.createElement("div"), {
      position: "absolute",
      right: "1px",
      bottom: "1px",
      width: "18px",
      height: "18px",
      cursor: "nwse-resize",
      background: "linear-gradient(135deg, transparent 0 45%, #aaa 46% 51%, transparent 52% 62%, #aaa 63% 68%, transparent 69% 79%, #aaa 80% 85%, transparent 86%)",
      zIndex: "2",
    });
    resizeHandle.title = options.resizeTitle || "Drag to resize this window";
    resizeHandle.addEventListener("pointerdown", (event) => beginCharacterWindowInteraction(event, windowElement, "resize"));

    windowElement.append(titlebar, frame, resizeHandle);
    layer.appendChild(windowElement);

    const serverState = kind === "character" && persistedWindowLayout && persistedWindowLayout.windows
      .find((windowState) => windowState && windowState.name === name);
    const savedState = serverState || readCharacterWindowState(name, kind);
    if (savedState) {
      windowElement.style.left = savedState.left + "px";
      windowElement.style.top = savedState.top + "px";
      windowElement.style.width = savedState.width + "px";
      windowElement.style.height = savedState.height + "px";
    } else {
      resetCharacterWindow(windowElement);
    }
    clampCharacterWindow(windowElement);
    bringCharacterWindowToFront(windowElement);
    persistCharacterWindowLayout();
    return windowElement;
  }

  function makeMenuIconButton(icon, label, shortLabel, onClick) {
    const button = style(document.createElement("button"), {
      display: "flex",
      minWidth: "0",
      minHeight: "52px",
      boxSizing: "border-box",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "3px",
      padding: "5px 3px",
      cursor: "pointer",
      border: "1px solid #555",
      borderRadius: "5px",
      background: "#30323a",
      color: "#fff",
      font: "11px system-ui, sans-serif",
      lineHeight: "1.1",
      textAlign: "center",
    });
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    const glyph = style(document.createElement("span"), { fontSize: "17px", lineHeight: "1" });
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = icon;
    const caption = style(document.createElement("span"), { overflowWrap: "anywhere" });
    caption.textContent = shortLabel;
    button.append(glyph, caption);
    button.addEventListener("click", onClick);
    return button;
  }

  function appendMenuSection(parent, label, columns = 2) {
    const heading = style(document.createElement("div"), {
      margin: "8px 2px 4px",
      color: "#f0c766",
      font: "bold 11px system-ui, sans-serif",
      letterSpacing: ".04em",
      textTransform: "uppercase",
    });
    heading.textContent = label;
    const grid = style(document.createElement("div"), {
      display: "grid",
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gap: "4px",
    });
    parent.append(heading, grid);
    return grid;
  }

  function makeOptionalMenuToggle(label, key) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = optionalMenuFeatureEnabled(key);
    input.setAttribute("aria-label", "Enable " + label);
    input.style.accentColor = "#62c462";
    input.addEventListener("change", () => setOptionalMenuFeature(key, input.checked));
    return settingsRow(label, input);
  }

  function formatResourceBytes(value) {
    const bytes = Number(value);
    if (!Number.isFinite(bytes)) return "Unavailable";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let amount = Math.max(0, bytes);
    let unit = 0;
    while (amount >= 1024 && unit < units.length - 1) {
      amount /= 1024;
      unit += 1;
    }
    return amount.toFixed(amount >= 100 || unit === 0 ? 0 : 1) + " " + units[unit];
  }

  function formatResourcePercent(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toFixed(1) + "%" : "Sampling...";
  }

  function formatResourceDuration(value) {
    const seconds = Math.max(0, Number(value) || 0);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return (days ? days + "d " : "") + String(hours).padStart(2, "0") + "h " + String(minutes).padStart(2, "0") + "m";
  }

  function resourceTone(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "#f0c766";
    return amount >= 90 ? "#ff8d8d" : amount >= 75 ? "#f0c766" : "#8fe388";
  }

  function closeResourcePanel() {
    if (resourceRefreshTimer) {
      window.clearInterval(resourceRefreshTimer);
      resourceRefreshTimer = null;
    }
    document.getElementById(RESOURCE_PANEL_ID)?.remove();
  }

  const RESOURCE_STYLE = `
    #pi-resource-panel .rs-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid var(--rs-line)}
    #pi-resource-panel .rs-head strong{color:var(--clive-accent,#d4f84a);font:700 18px/1.2 var(--clive-font,system-ui),sans-serif;text-transform:uppercase}
    #pi-resource-panel .rs-pill{display:inline-flex;align-items:center;gap:7px;padding:4px 11px;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);border-radius:99px;background:color-mix(in srgb,var(--c) 16%,transparent);color:var(--c);font-weight:600;font-size:12.5px}
    #pi-resource-panel .rs-pill.dot::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--c)}
    #pi-resource-panel .rs-pill.sq{border-radius:7px;font-size:13px}
    #pi-resource-panel .rs-when{flex:1;color:var(--clive-muted,#98a1b6);text-align:right;font:12px ui-monospace,Consolas,monospace}
    #pi-resource-panel .rs-head button{padding:7px 13px;border:1px solid var(--rs-line);border-radius:8px;background:var(--clive-window-2,#181c28);color:inherit;font:600 13px system-ui,sans-serif;cursor:pointer}
    #pi-resource-panel .rs-body{display:grid;gap:13px;padding:16px 18px;overflow:auto;scrollbar-width:thin}
    #pi-resource-panel .rs-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
    #pi-resource-panel .rs-card{display:grid;gap:8px;align-content:start;min-width:0;padding:14px 15px;border:1px solid var(--rs-line);border-radius:9px;background:var(--clive-window-2,#181c28)}
    #pi-resource-panel .rs-card h4{margin:0;font:600 13px/1.3 system-ui,sans-serif;letter-spacing:.02em;text-transform:uppercase}
    #pi-resource-panel .rs-card .big{color:var(--c);font:700 24px/1.15 system-ui,sans-serif}
    #pi-resource-panel .rs-card .big small{font-size:15px}
    #pi-resource-panel .rs-card p{margin:0;color:var(--clive-muted,#98a1b6);font:12px/1.5 ui-monospace,Consolas,monospace}
    #pi-resource-panel .rs-bar{height:7px;border-radius:99px;background:color-mix(in srgb,var(--clive-text,#eef1f8) 13%,transparent);overflow:hidden}
    #pi-resource-panel .rs-bar i{display:block;height:100%;border-radius:99px;background:var(--c)}
    #pi-resource-panel .rs-pills{display:flex;flex-wrap:wrap;gap:8px}
    #pi-resource-panel .rs-charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
    #pi-resource-panel .rs-charts header{display:flex;flex-wrap:wrap;gap:4px 12px;font:600 13px system-ui,sans-serif}
    #pi-resource-panel .rs-charts header span:first-child{flex:1}
    #pi-resource-panel .rs-key{color:var(--clive-muted,#98a1b6);font-weight:400;font-size:12px}
    #pi-resource-panel .rs-key::before{content:"";display:inline-block;width:8px;height:8px;margin-right:6px;border-radius:50%;background:var(--c)}
    #pi-resource-panel svg{display:block;width:100%;height:auto;margin-top:6px}
    #pi-resource-panel svg text{fill:var(--clive-muted,#98a1b6);font:10.5px system-ui,sans-serif}
    #pi-resource-panel svg .g{stroke:color-mix(in srgb,var(--clive-text,#eef1f8) 13%,transparent)}
    #pi-resource-panel .rs-host{padding:10px 14px;border:1px solid var(--rs-line);border-radius:8px;background:var(--clive-window-2,#181c28);color:var(--clive-muted,#98a1b6);font:12.5px/1.5 ui-monospace,Consolas,monospace}
    #pi-resource-panel .rs-host b{color:var(--clive-text,#eef1f8);font-weight:500}
    @media(max-width:760px){#pi-resource-panel .rs-cards{grid-template-columns:repeat(2,minmax(0,1fr))}#pi-resource-panel .rs-charts{grid-template-columns:1fr}}`;

  /** A chart of the last minutes: filled curves, four height marks and the time below. */
  function resourceChart(history, series, format) {
    const space = "http://www.w3.org/2000/svg", svg = document.createElementNS(space, "svg"), wide = 430, high = 172, left = 62, right = 10, top = 10, floor = high - 24;
    const add = (tag, attributes, text) => { const node = document.createElementNS(space, tag); Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value)); if (text !== undefined) node.textContent = text; svg.append(node); return node; };
    svg.setAttribute("viewBox", `0 0 ${wide} ${high}`);
    const most = Math.max(...history.flatMap((point) => series.map((line) => Number(point[line.key]) || 0)), 0) * 1.12 || 1, x = (index) => left + index / Math.max(1, history.length - 1) * (wide - left - right), y = (value) => floor - Math.max(0, Math.min(1, (Number(value) || 0) / most)) * (floor - top);
    for (let mark = 0; mark <= 3; mark++) {
      const line = y(most * mark / 3);
      add("line", { class: "g", x1: left, x2: wide - right, y1: line, y2: line });
      add("text", { x: left - 7, y: line + 4, "text-anchor": "end" }, format(most * mark / 3));
    }
    if (history.length < 2) { add("text", { x: (left + wide) / 2, y: high / 2, "text-anchor": "middle" }, "Collecting samples…"); return svg; }
    const marks = Math.min(6, history.length - 1);
    for (let mark = 0; mark <= marks; mark++) {
      const index = Math.round(mark / marks * (history.length - 1));
      add("line", { class: "g", x1: x(index), x2: x(index), y1: top, y2: floor });
      add("text", { x: x(index), y: high - 6, "text-anchor": mark === marks ? "end" : "middle" }, new Date(history[index].ts).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" }));
    }
    for (const line of series) {
      const points = history.map((point, index) => `${x(index).toFixed(1)},${y(point[line.key]).toFixed(1)}`).join(" ");
      add("polygon", { points: `${left},${floor} ${points} ${wide - right},${floor}`, fill: line.color, "fill-opacity": "0.2" });
      add("polyline", { points, fill: "none", stroke: line.color, "stroke-width": "2", "stroke-linejoin": "round" });
    }
    return svg;
  }

  function renderResourcePanel(body, payload) {
    const make = operationsMake, tone = (node, color) => { node.style.setProperty("--c", color); return node; };
    const host = payload.host || {}, cpu = payload.cpu || {}, memory = payload.memory || {}, disk = payload.disk, process = payload.process || {}, telemetry = payload.telemetry;
    const card = (title, value, unit, share, color, text, note) => {
      const box = tone(make("section", "rs-card"), color), big = make("div", "big", value), bar = make("div", "rs-bar"), fill = make("i");
      if (unit) big.append(" ", make("small", "", unit));
      fill.style.width = Math.max(0, Math.min(100, Number(share) || 0)) + "%";
      bar.append(fill);
      box.append(make("h4", "", title), big, bar, make("p", "", text));
      if (note) box.title = note;
      return box;
    };
    const load = Array.isArray(cpu.loadAverage) ? cpu.loadAverage.map((value) => Number(value).toFixed(2)).join(" / ") : "unavailable", cards = make("div", "rs-cards");
    cards.append(
      card("CPU utilization", formatResourcePercent(cpu.utilizationPercent), "", cpu.utilizationPercent, resourceTone(cpu.utilizationPercent), `${host.cpuCount || "?"} cores · Steal ${cpu.stealPercent == null ? "unknown" : formatResourcePercent(cpu.stealPercent)} · Load ${load}`, "Load for each core: " + formatResourcePercent(cpu.normalizedLoadPercent)),
      card("Memory", formatResourcePercent(memory.usedPercent), "", memory.usedPercent, resourceTone(memory.usedPercent), `${formatResourceBytes(memory.usedBytes)} / ${formatResourceBytes(memory.totalBytes)} · ${formatResourceBytes(memory.availableBytes)} free`),
      disk ? card("Root disk", formatResourcePercent(disk.usedPercent), "", disk.usedPercent, resourceTone(disk.usedPercent), `${formatResourceBytes(disk.usedBytes)} / ${formatResourceBytes(disk.totalBytes)} · ${formatResourceBytes(disk.availableBytes)} free`) : card("Root disk", "—", "", 0, "#98a1b6", "Unavailable"),
      card("CaracAL process", formatResourceBytes(process.rssBytes), "RSS", process.heapUsedBytes / process.heapTotalBytes * 100, "#5fb0f5", `Heap ${formatResourceBytes(process.heapUsedBytes)} / ${formatResourceBytes(process.heapTotalBytes)} · Node ${process.nodeVersion || "?"} · PID ${process.pid || "?"}`));
    const parts = [cards];
    if (telemetry) {
      const box = make("section", "rs-card"), pills = make("div", "rs-pills"), charts = make("div", "rs-charts"), history = Array.isArray(telemetry.history) ? telemetry.history : [], number = (value) => Number(value || 0).toLocaleString("en-US");
      const rate = (value) => value >= 1048576 ? (value / 1048576).toFixed(1) + " MB/s" : value >= 1024 ? (value / 1024).toFixed(value >= 10240 ? 0 : 1) + " kB/s" : Math.round(value) + " B/s";
      for (const [label, value, color] of [["Requests Sent", number(telemetry.totalRequests), "#4ade80"], ["Dropped", number(telemetry.droppedRequests), "#fbb03b"], ["Failed (5xx)", number(telemetry.failedRequests), "#f87171"], ["Avg Duration", Number(telemetry.avgDurationMs || 0).toFixed(1) + " ms", "#5fb0f5"]]) pills.append(tone(make("span", "rs-pill sq", label + ": " + value), color));
      for (const [title, series, format] of [["Request Throughput (req/s)", [{ key: "acceptedPerSec", label: "Accepted", color: "#4ade80" }, { key: "sentPerSec", label: "Sent", color: "#2cc9d8" }], (value) => value.toFixed(value >= 10 ? 0 : 1) + " req/s"], ["Data Throughput", [{ key: "bytesPerSec", label: "Outbound", color: "#5fb0f5" }], rate]]) {
        const chart = make("div"), head = make("header");
        head.append(make("span", "", title), ...series.map((line) => tone(make("span", "rs-key", line.label), line.color)));
        chart.append(head, resourceChart(history, series, format));
        charts.append(chart);
      }
      box.append(make("h4", "", "HTTP telemetry (CaracAL+ dashboard)"), pills, charts);
      parts.push(box);
    }
    const foot = make("div", "rs-host");
    foot.append("Host: ", make("b", "", (host.hostname || "Unknown") + " (" + (host.arch || "unknown") + ")"), " · CPU: ", make("b", "", (host.cpuCount || "?") + " cores " + (host.cpuModel || "")), " · Uptime: ", make("b", "", formatResourceDuration(host.uptimeSeconds)));
    body.replaceChildren(...parts, foot);
    return Math.max(...[cpu.utilizationPercent, memory.usedPercent, disk?.usedPercent].map((value) => Number(value) || 0));
  }

  async function openResourcePanel() {
    closeResourcePanel();
    const make = operationsMake, panel = style(make("section"), {
      position: "fixed", left: "max(12px, calc(50vw - 465px))", top: "7vh", width: "min(930px, calc(100vw - 24px))", maxHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden", zIndex: "2147483647", boxSizing: "border-box",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", borderRadius: "var(--clive-radius,13px)", background: "var(--clive-window,#10131b)", color: "var(--clive-text,#eef1f8)", boxShadow: "0 24px 70px rgba(0,0,0,.62)", font: "13px system-ui, sans-serif",
    });
    panel.id = RESOURCE_PANEL_ID;
    panel.style.setProperty("--rs-line", "color-mix(in srgb,var(--clive-text,#eef1f8) 17%,transparent)");
    const header = make("div", "rs-head"), pill = make("span", "rs-pill dot", "Reading…"), when = make("span", "rs-when"), pause = make("button", "", "⏸ Pause"), close = make("button", "", "× Close"), body = make("div", "rs-body");
    let paused = false, level = 0;
    pause.type = close.type = "button";
    close.addEventListener("click", closeResourcePanel);
    header.append(make("strong", "", "System"), windowTabs("resources", panel), pill, when, pause, close);
    panel.append(make("style", "", RESOURCE_STYLE), header, body);
    document.body.appendChild(panel);
    resizableWindow(panel, header, "caracal-window-machine");
    const say = (text, color) => { pill.textContent = text; pill.style.setProperty("--c", color); };
    const state = () => paused ? say("PAUSED", "#98a1b6") : level >= 90 ? say("CRITICAL · 5s refresh", "#f87171") : level >= 75 ? say("BUSY · 5s refresh", "#fbb03b") : say("HEALTHY · 5s refresh", "#4ade80");
    const refresh = async () => {
      try {
        const response = await fetch(RESOURCE_ENDPOINT, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Resource information is unavailable");
        level = renderResourcePanel(body, payload);
        when.textContent = "Updated " + new Date(payload.checkedAtUtc || Date.now()).toLocaleTimeString();
        state();
      } catch (error) {
        say("NO ANSWER", "#f87171");
        when.textContent = error && error.message ? error.message : String(error);
      }
    };
    pause.addEventListener("click", () => { paused = !paused; pause.textContent = paused ? "▶ Resume" : "⏸ Pause"; state(); if (!paused) refresh(); });
    await refresh();
    resourceRefreshTimer = window.setInterval(() => { if (!document.hidden && !paused) refresh(); }, 5000);
  }

  function characterRealm(nameElement) {
    const card = nameElement && nameElement.closest(".box");
    const cardText = card ? (card.innerText || card.textContent) : "";
    const match = cardText.match(
      /Realm:\s*SR_(US|EU|ASIA)(PVP|HARDCORE|DUNGEON|TEST|[IVX]+)(?=\s|Alive|Level|Health|Mana|$)/i,
    );
    return {
      region: match ? match[1].toUpperCase() : "US",
      server: match ? match[2].toUpperCase() : "III",
    };
  }

  function characterClientUrl(name, nameElement) {
    const known = /^(US|EU|ASIA)(.+)$/.exec(controlStates.get(name)?.realm || "");
    const realm = known ? { region: known[1], server: known[2] } : characterRealm(nameElement);
    const pathname = "/character/" +
        encodeURIComponent(name) +
        "/in/" +
        encodeURIComponent(realm.region) +
        "/" +
        encodeURIComponent(realm.server) +
        "/";
    if (clientLaunchMode === "official") {
      return new URL(pathname, "https://adventure.land/").toString();
    }
    const url = new URL(piClientUrl("/_alhub" + pathname));
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  function piClientUrl(pathname) {
    const url = new URL(window.location.href);
    const site = window.CARACAL_SITE || {};
    const clientHost = site.clientHost && url.hostname === site.monitorHost ? site.clientHost : url.hostname.replace(/-ctrl(?=\.)/i, "");
    if (clientHost !== url.hostname) {
      url.protocol = "https:";
      url.hostname = clientHost;
      url.port = "";
    } else {
      url.port = String(site.clientPort || 8088);
    }
    url.pathname = pathname;
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  function openOverlay(title, source, frameTitle, compact = false, closeLabel = "Back to Monitor") {
    closeOverlay();
    const overlay = style(document.createElement("div"), {
      position: "fixed",
      left: compact ? "6vw" : "0",
      top: compact ? "5vh" : "0",
      width: compact ? "88vw" : "100vw",
      height: compact ? "90vh" : "100vh",
      zIndex: "2147483646",
      display: "flex",
      flexDirection: "column",
      background: "var(--clive-window,#10131b)",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "6px",
      boxShadow: "0 8px 30px rgba(0, 0, 0, .65)",
      overflow: "hidden",
    });
    overlay.id = OVERLAY_ID;

    const toolbar = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "42px",
      padding: "6px 10px",
      boxSizing: "border-box",
      background: "var(--clive-window-2,#181c28)",
      color: "var(--clive-text,#eef1f8)",
      font: "14px system-ui, sans-serif",
    });

    const close = style(document.createElement("button"), {
      cursor: "pointer",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      padding: "6px 10px",
      background: "var(--clive-window-2,#181c28)",
      color: "var(--clive-text,#eef1f8)",
      font: "inherit",
    });
    close.type = "button";
    close.textContent = closeLabel;
    close.addEventListener("click", closeOverlay);

    const label = document.createElement("span");
    label.textContent = title;
    toolbar.append(close, label);

    const frame = style(document.createElement("iframe"), {
      flex: "1 1 auto",
      width: "100%",
      border: "0",
      background: "var(--clive-window,#10131b)",
    });
    frame.title = frameTitle;
    frame.src = source;

    overlay.append(toolbar, frame);
    document.body.appendChild(overlay);
  }

  function openCharacterView(name, nameElement) {
    if (operationsViewOnly) return;
    liveClientRelease(name);
    openCharacterWindow(name, nameElement);
  }

  function characterHubUrl(name) {
    const url = new URL(piClientUrl("/_alhub/hub"));
    if (name) url.searchParams.set("pi_character", name);
    return url.toString();
  }

  function openHub(name, nameElement) {
    if (operationsViewOnly) return;
    if (name) {
      return openCharacterWindow(name, nameElement, {
        kind: "hub",
        source: characterHubUrl(name),
        title: name + " — Character Hub",
        frameTitle: "Adventure Land Character Hub for " + name,
        dragTitle: "Drag to move this Character Hub window",
        resizeTitle: "Drag to resize this Character Hub window",
        closeTitle: "Close this Character Hub window",
      });
    }
    openOverlay(
      "Character Hub (this server)",
      characterHubUrl(),
      "Adventure Land Character Hub",
    );
  }

  function showDashboardNotice(message, isError = false) {
    document.getElementById("pi-dashboard-notice")?.remove();
    const notice = style(document.createElement("div"), {
      position: "fixed",
      left: "50%",
      bottom: "18px",
      transform: "translateX(-50%)",
      zIndex: "2147483647",
      maxWidth: "min(620px, calc(100vw - 32px))",
      padding: "10px 14px",
      border: "1px solid " + (isError ? "#b45d5d" : "color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)"),
      borderRadius: "5px",
      background: "rgba(24, 24, 24, .97)",
      color: isError ? "#ffb0b0" : "var(--clive-text,#eef1f8)",
      font: "13px system-ui, sans-serif",
      lineHeight: "1.35",
      boxShadow: "0 4px 18px rgba(0, 0, 0, .55)",
    });
    notice.id = "pi-dashboard-notice";
    notice.textContent = message;
    document.body.appendChild(notice);
    window.setTimeout(() => notice.remove(), 8000);
  }

  function loadScriptDashboardHost() {
    if (window.PiScriptDashboards && typeof window.PiScriptDashboards.open === "function") {
      return Promise.resolve();
    }
    if (scriptDashboardLoadPromise) return scriptDashboardLoadPromise;
    scriptDashboardLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector("script[data-pi-script-dashboard-host]");
      const script = existing || document.createElement("script");
      const finish = () => {
        if (window.PiScriptDashboards && typeof window.PiScriptDashboards.open === "function") resolve();
        else reject(new Error("The script windows did not initialize"));
      };
      script.addEventListener("load", finish, { once: true });
      script.addEventListener("error", () => reject(new Error("The script windows could not be loaded")), { once: true });
      if (!existing) {
        script.src = "/pi-script-dashboards.js?v=caracal-v2-165";
        script.dataset.piScriptDashboardHost = "";
        document.head.appendChild(script);
      } else if (window.PiScriptDashboards) {
        finish();
      }
    }).catch((error) => {
      scriptDashboardLoadPromise = null;
      throw error;
    });
    return scriptDashboardLoadPromise;
  }

  function closeIngameScriptMenu() {
    document.getElementById(SCRIPT_DASHBOARD_MENU_ID)?.remove();
  }

  function openFullClient() {
    const source = clientLaunchMode === "official"
      ? "https://adventure.land/"
      : piClientUrl("/");
    openOverlay(
      "Full Game Client (" + clientLaunchModeLabel() + ")",
      source,
      "Adventure Land full client",
    );
  }

  function makeClientUpdateRow(label, value, color = "var(--clive-text,#eef1f8)") {
    const row = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "space-between",
      gap: "12px",
      padding: "5px 0",
      borderBottom: "1px dotted color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      font: "12px system-ui, sans-serif",
    });
    const name = document.createElement("span");
    name.textContent = label;
    name.style.color = "var(--clive-muted,#98a1b6)";
    const result = document.createElement("strong");
    result.textContent = value;
    result.style.color = color;
    row.append(name, result);
    return row;
  }

  async function openClientUpdateCheck() {
    const existing = document.getElementById("pi-client-update-panel");
    if (existing) existing.remove();

    const panel = style(document.createElement("section"), {
      position: "fixed",
      left: "50%",
      top: "12vh",
      transform: "translateX(-50%)",
      width: "min(930px, calc(100vw - 24px))",
      maxHeight: "88vh",
      overflowY: "auto",
      zIndex: "2147483647",
      boxSizing: "border-box",
      padding: "12px",
      border: "2px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "6px",
      background: "var(--clive-window,#10131b)",
      color: "var(--clive-text,#eef1f8)",
      boxShadow: "0 8px 32px rgba(0,0,0,.75)",
    });
    panel.id = "pi-client-update-panel";

    const header = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
      marginBottom: "8px",
    });
    const title = style(document.createElement("div"), {
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 15px system-ui, sans-serif",
    });
    title.textContent = "System";
    const close = settingsPanelButton("Close", () => panel.remove(), true);
    header.append(title, windowTabs("update", panel), close);

    const status = style(document.createElement("div"), {
      minHeight: "18px",
      margin: "0 2px 8px",
      color: "var(--clive-muted,#98a1b6)",
      font: "12px system-ui, sans-serif",
    });
    const body = document.createElement("div");
    const actions = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      marginTop: "12px",
    });
    const checkAgain = settingsPanelButton("Check again", () => runCheck(), false);
    let updateButton = null;
    actions.append(checkAgain);
    panel.append(header, status, body, actions);
    document.body.appendChild(panel);
    lockForVisitors(panel);
    resizableWindow(panel, header, "caracal-window-updates");

    async function runCheck() {
      checkAgain.disabled = true;
      if (updateButton) {
        updateButton.remove();
        updateButton = null;
      }
      status.textContent = "Checking the live game version and server caches...";
      status.style.color = "var(--clive-muted,#98a1b6)";
      while (body.firstChild) body.removeChild(body.firstChild);
      try {
        const response = await fetch(CLIENT_UPDATE_CHECK_ENDPOINT, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error || "The server could not check the client version");
        }
        const remoteVersion = payload.remote && payload.remote.latestVersion;
        const full = payload.fullClient || {};
        const runtime = payload.caracALRuntime || {};
        const updateStatus = payload.updateStatus || {};
        const updateNeeded = payload.needsUpdate === true;
        status.textContent = updateStatus.inProgress
          ? "A client cache update is running. This can take several minutes."
          : updateStatus.error
            ? `The last client cache update failed: ${updateStatus.error}`
            : updateNeeded
          ? "An update is available for one or more client caches."
          : "Both client caches match the live game version.";
        status.style.color = updateStatus.inProgress || updateNeeded
          ? "var(--clive-accent,#d4f84a)"
          : updateStatus.error
            ? "#ff8585"
            : "#73d273";
        body.append(
          makeClientUpdateRow("Live game version", String(remoteVersion), "#73d273"),
          makeClientUpdateRow(
            "Full browser client in 8088",
            full.activeVersion === null || full.activeVersion === undefined ? "Missing" : String(full.activeVersion),
            full.needsUpdate ? "var(--clive-accent,#d4f84a)" : "#73d273",
          ),
          makeClientUpdateRow(
            "CaracAL runtime cache",
            runtime.latestCachedVersion === null || runtime.latestCachedVersion === undefined ? "Missing" : String(runtime.latestCachedVersion),
            runtime.needsUpdate ? "var(--clive-accent,#d4f84a)" : "#73d273",
          ),
        );
        const note = style(document.createElement("div"), {
          marginTop: "10px",
          color: "var(--clive-muted,#98a1b6)",
          font: "11px system-ui, sans-serif",
          lineHeight: "1.35",
        });
        note.textContent = updateNeeded
          ? "Updating downloads a new versioned client cache, preserves older caches and localStorage, then restarts the browser client and CaracAL service."
          : "Both client caches are current. No service restart is needed.";
        body.appendChild(note);
        if (updateStatus.inProgress) {
          updateButton = settingsPanelButton("Update running…", () => {}, false);
          updateButton.disabled = true;
          actions.insertBefore(updateButton, checkAgain);
        } else if (updateNeeded) {
          updateButton = settingsPanelButton("Update and restart services", applyUpdate, false);
          updateButton.style.background = "#4a3518";
          updateButton.style.borderColor = "#ccaa22";
          updateButton.style.color = "#ffd98a";
          actions.insertBefore(updateButton, checkAgain);
        }
      } catch (error) {
        status.textContent = error && error.message ? error.message : String(error);
        status.style.color = "#ff8585";
      } finally {
        checkAgain.disabled = false;
      }
    }

    async function applyUpdate() {
      if (updateButton) updateButton.disabled = true;
      checkAgain.disabled = true;
      status.textContent = "Downloading the latest Adventure Land client and runtime cache...";
      status.style.color = "var(--clive-accent,#d4f84a)";
      try {
        const response = await fetch(CLIENT_UPDATE_APPLY_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || "The server could not update the client cache");
        if (payload.updating) {
          if (updateButton) updateButton.textContent = "Update running…";
          status.textContent = "Downloading the latest client cache. This may take several minutes; the services restart after it finishes.";
          status.style.color = "var(--clive-accent,#d4f84a)";
          const startedAt = Date.now();
          const pollUpdate = async () => {
            if (!panel.isConnected) return;
            if (Date.now() - startedAt > 15 * 60 * 1000) {
              status.textContent = "Update status could not be confirmed. Use Check again to inspect the caches.";
              status.style.color = "#ff8585";
              if (updateButton) updateButton.disabled = false;
              checkAgain.disabled = false;
              return;
            }
            try {
              const checkResponse = await fetch(CLIENT_UPDATE_CHECK_ENDPOINT, { cache: "no-store" });
              const check = await checkResponse.json().catch(() => ({}));
              if (checkResponse.ok && check.ok) {
                if (check.updateStatus && check.updateStatus.inProgress) {
                  status.textContent = "Downloading the latest client cache. This may take several minutes; the services restart after it finishes.";
                } else if (check.updateStatus && check.updateStatus.error) {
                  status.textContent = `The client cache update failed: ${check.updateStatus.error}`;
                  status.style.color = "#ff8585";
                  if (updateButton) updateButton.disabled = false;
                  checkAgain.disabled = false;
                  return;
                } else if (check.needsUpdate === false) {
                  status.textContent = "Caches updated. Services have restarted.";
                  status.style.color = "#73d273";
                  if (updateButton) updateButton.remove();
                  await runCheck();
                  return;
                }
              }
            } catch (_) {
              status.textContent = "The services are restarting or reconnecting. Checking again shortly…";
            }
            window.setTimeout(pollUpdate, 10000);
          };
          window.setTimeout(pollUpdate, 5000);
          return;
        }
        status.textContent = payload.updated
          ? (payload.clientRestarted === false ? "Caches updated, but the browser client restart was not confirmed." : "Caches updated. Browser client and CaracAL are restarting now...")
          : "The caches were already current; no restart was needed.";
        status.style.color = payload.clientRestarted === false ? "#ff8585" : "#73d273";
        if (updateButton) updateButton.textContent = "Update requested";
        window.setTimeout(() => { if (panel.isConnected) runCheck(); }, 7000);
      } catch (error) {
        status.textContent = error && error.message ? error.message : String(error);
        status.style.color = "#ff8585";
        if (updateButton) updateButton.disabled = false;
        checkAgain.disabled = false;
      }
    }

    await runCheck();
  }

  function serverLatencyTone(server) {
    if (!server || server.status !== "online") return "#ffadad";
    const ping = Number(server.pingMs);
    if (!Number.isFinite(ping)) return "var(--clive-accent,#d4f84a)";
    return ping >= 250 ? "#ffadad" : ping >= 100 ? "var(--clive-accent,#d4f84a)" : "#73d273";
  }

  function serverLatencyHistorySamples(payload, key) {
    const servers = payload?.history?.servers;
    return Array.isArray(servers?.[key]) ? servers[key] : [];
  }

  function serverLatencyValue(value) {
    const number = Number(value);
    return Number.isFinite(number) ? `${number.toFixed(1).replace(/\.0$/, "")} ms` : "—";
  }

  function renderServerLatencyHistory(body, payload, server, onBack) {
    while (body.firstChild) body.removeChild(body.firstChild);
    const samples = serverLatencyHistorySamples(payload, server.key);
    const valid = samples.filter((sample) => Number.isFinite(Number(sample.pingMs)) && sample.status === "online");
    const failed = samples.filter((sample) => sample.status !== "online").length;
    const latest = valid.length ? valid[valid.length - 1].pingMs : null;
    const values = valid.map((sample) => Number(sample.pingMs));
    const minimum = values.length ? Math.min(...values) : null;
    const maximum = values.length ? Math.max(...values) : null;
    const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const loss = samples.length ? failed * 100 / samples.length : null;

    const heading = style(document.createElement("div"), {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: "10px",
      flexWrap: "wrap",
      marginBottom: "10px",
    });
    const headingName = style(document.createElement("strong"), {
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 14px system-ui, sans-serif",
    });
    headingName.textContent = server.name || server.key || "Unknown server";
    const headingEndpoint = style(document.createElement("span"), {
      color: "var(--clive-muted,#98a1b6)",
      font: "12px ui-monospace, SFMono-Regular, Consolas, monospace",
    });
    headingEndpoint.textContent = server.endpoint || "Unavailable";
    const back = settingsPanelButton("All servers", onBack, true);
    heading.append(headingName, headingEndpoint, back);
    body.appendChild(heading);

    const stats = style(document.createElement("div"), {
      display: "grid",
      gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
      gap: "6px",
      marginBottom: "10px",
    });
    [
      ["Current", latest === null ? "—" : serverLatencyValue(latest), latest === null ? "var(--clive-accent,#d4f84a)" : serverLatencyTone({ status: "online", pingMs: latest })],
      ["Minimum", serverLatencyValue(minimum), "#73d273"],
      ["Average", serverLatencyValue(average), "var(--clive-accent,#d4f84a)"],
      ["Maximum", serverLatencyValue(maximum), "#ffadad"],
      ["Loss", loss === null ? "—" : `${loss.toFixed(1)}%`, loss !== null && loss > 0 ? "#ffadad" : "#73d273"],
    ].forEach(([label, value, color]) => {
      const card = style(document.createElement("div"), {
        minWidth: "0",
        padding: "7px 8px",
        border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
        borderRadius: "4px",
        background: "var(--clive-window-2,#181c28)",
      });
      const labelNode = style(document.createElement("div"), { color: "var(--clive-muted,#98a1b6)", font: "10px system-ui, sans-serif" });
      labelNode.textContent = label;
      const valueNode = style(document.createElement("strong"), { display: "block", marginTop: "3px", color, font: "bold 13px ui-monospace, SFMono-Regular, Consolas, monospace" });
      valueNode.textContent = value;
      card.append(labelNode, valueNode);
      stats.appendChild(card);
    });
    body.appendChild(stats);

    const graph = style(document.createElement("div"), {
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      background: "var(--clive-window,#10131b)",
      overflow: "hidden",
    });
    const graphHeader = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "space-between",
      gap: "8px",
      padding: "7px 9px",
      color: "var(--clive-muted,#98a1b6)",
      font: "11px system-ui, sans-serif",
    });
    const graphTitle = document.createElement("span");
    graphTitle.textContent = "TCP latency history";
    const graphRange = document.createElement("span");
    graphRange.textContent = samples.length
      ? `${samples.length} samples · ${new Date(samples[0].at).toLocaleTimeString()} – ${new Date(samples[samples.length - 1].at).toLocaleTimeString()}`
      : "Collecting samples";
    graphHeader.append(graphTitle, graphRange);
    graph.appendChild(graphHeader);

    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 900 310");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ping history for ${server.name || server.key || "server"}`);
    svg.style.display = "block";
    svg.style.width = "100%";
    svg.style.height = "310px";
    const svgNode = (tag, attributes = {}) => {
      const node = document.createElementNS(namespace, tag);
      Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
      return node;
    };
    const left = 54, right = 18, top = 18, bottom = 34;
    const plotWidth = 900 - left - right, plotHeight = 310 - top - bottom;
    const finiteValues = values.length ? values : [0];
    const rawMin = Math.min(...finiteValues), rawMax = Math.max(...finiteValues);
    const padding = Math.max(10, (rawMax - rawMin) * 0.18);
    const low = Math.max(0, rawMin - padding);
    const high = Math.max(low + 10, rawMax + padding);
    const xAt = (index) => left + plotWidth * (samples.length <= 1 ? 0.5 : index / (samples.length - 1));
    const yAt = (value) => top + plotHeight - (Number(value) - low) * plotHeight / (high - low);
    for (let index = 0; index <= 4; index += 1) {
      const value = low + (high - low) * (4 - index) / 4;
      const y = top + plotHeight * index / 4;
      svg.appendChild(svgNode("line", { x1: left, y1: y, x2: 900 - right, y2: y, stroke: "color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", "stroke-width": 1 }));
      const label = svgNode("text", { x: left - 8, y: y + 4, fill: "var(--clive-muted,#98a1b6)", "font-size": 11, "text-anchor": "end" });
      label.textContent = `${Math.round(value)} ms`;
      svg.appendChild(label);
    }
    if (valid.length) {
      const validPoints = samples.map((sample, index) => ({ sample, index })).filter(({ sample }) => sample.status === "online" && Number.isFinite(Number(sample.pingMs)));
      const line = validPoints.map(({ sample, index }, pointIndex) => `${pointIndex ? "L" : "M"}${xAt(index).toFixed(1)} ${yAt(sample.pingMs).toFixed(1)}`).join(" ");
      const area = `${line} L ${xAt(validPoints[validPoints.length - 1].index).toFixed(1)} ${(top + plotHeight).toFixed(1)} L ${xAt(validPoints[0].index).toFixed(1)} ${(top + plotHeight).toFixed(1)} Z`;
      svg.appendChild(svgNode("path", { d: area, fill: "#3ba7cd22", stroke: "none" }));
      svg.appendChild(svgNode("path", { d: line, fill: "none", stroke: "#61d4e4", "stroke-width": 2 }));
      validPoints.slice(-180).forEach(({ sample, index }) => {
        svg.appendChild(svgNode("circle", { cx: xAt(index), cy: yAt(sample.pingMs), r: 2.5, fill: serverLatencyTone({ status: "online", pingMs: sample.pingMs }) }));
      });
    }
    const firstLabel = svgNode("text", { x: left, y: 300, fill: "var(--clive-muted,#98a1b6)", "font-size": 11 });
    firstLabel.textContent = samples.length ? new Date(samples[0].at).toLocaleTimeString() : "No samples yet";
    const lastLabel = svgNode("text", { x: 900 - right, y: 300, fill: "var(--clive-muted,#98a1b6)", "font-size": 11, "text-anchor": "end" });
    lastLabel.textContent = samples.length ? new Date(samples[samples.length - 1].at).toLocaleTimeString() : "Keep this window open to collect data";
    svg.append(firstLabel, lastLabel);
    if (!valid.length) {
      const empty = svgNode("text", { x: 450, y: 160, fill: "var(--clive-muted,#98a1b6)", "font-size": 14, "text-anchor": "middle" });
      empty.textContent = "No successful samples yet";
      svg.appendChild(empty);
    }
    graph.appendChild(svg);
    body.appendChild(graph);
  }

  function renderServerLatency(body, payload, onSelect) {
    while (body.firstChild) body.removeChild(body.firstChild);
    const servers = Array.isArray(payload && payload.servers) ? payload.servers : [];
    if (!servers.length) {
      body.textContent = "No Adventure Land servers were returned for this account.";
      return;
    }
    const table = style(document.createElement("div"), {
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      overflow: "hidden",
      font: "12px system-ui, sans-serif",
    });
    const header = style(document.createElement("div"), {
      display: "grid",
      gridTemplateColumns: "minmax(130px, 1fr) minmax(150px, 1.2fr) 76px 64px",
      gap: "8px",
      padding: "7px 8px",
      background: "var(--clive-window-2,#181c28)",
      color: "var(--clive-accent,#d4f84a)",
      fontWeight: "bold",
    });
    ["Server", "Endpoint", "Ping", "Samples"].forEach((label) => {
      const cell = document.createElement("span");
      cell.textContent = label;
      header.appendChild(cell);
    });
    table.appendChild(header);
    servers.forEach((server) => {
      const row = style(document.createElement("div"), {
        display: "grid",
        gridTemplateColumns: "minmax(130px, 1fr) minmax(150px, 1.2fr) 76px 64px",
        gap: "8px",
        alignItems: "center",
        padding: "7px 8px",
        borderTop: "1px dotted color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      });
      const name = style(document.createElement("button"), {
        border: "0",
        padding: "0",
        background: "transparent",
        color: "var(--clive-text,#eef1f8)",
        cursor: "pointer",
        font: "inherit",
        textAlign: "left",
        textDecoration: "underline dotted color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      });
      name.type = "button";
      name.textContent = server.name || server.key || "Unknown server";
      name.title = server.key || "";
      name.addEventListener("click", () => onSelect?.(server));
      const endpoint = style(document.createElement("span"), {
        color: "var(--clive-muted,#98a1b6)",
        overflowWrap: "anywhere",
      });
      endpoint.textContent = server.endpoint || "Unavailable";
      const ping = style(document.createElement("strong"), {
        color: serverLatencyTone(server),
        textAlign: "right",
      });
      ping.textContent = server.status === "online"
        ? String(server.pingMs) + " ms"
        : String(server.status || "Unavailable");
      if (server.error) ping.title = server.error;
      const history = serverLatencyHistorySamples(payload, server.key);
      const samples = style(document.createElement("span"), { color: "var(--clive-muted,#98a1b6)", textAlign: "right" });
      samples.textContent = history.length ? String(history.length) : "—";
      row.append(name, endpoint, ping, samples);
      table.appendChild(row);
    });
    body.appendChild(table);
  }

  window.addEventListener("message", ({ data, source }) => {
    if (data?.type !== "caracal-hub-diagnostics" || !Array.from(document.querySelectorAll(".clive-hub-frame")).some((frame) => frame.contentWindow === source)) return;
    const whole = (value) => (Number.isFinite(value) ? Math.round(value) : null);
    characterLatencyPanel.drawing = { at: Date.now(), medianMs: whole(data.medianMs), p95Ms: whole(data.p95Ms), wakeMs: whole(data.wakeMs), visible: whole(data.visibleBytes), hidden: whole(data.hiddenBytes) };
  });
  function characterLatencyPanel() {
    const box = style(document.createElement("section"), {
      margin: "0 0 14px", color: "var(--clive-text,#eef1f8)", font: "13px system-ui, sans-serif", fontVariantNumeric: "tabular-nums",
    });
    const note = style(document.createElement("div"), { color: "var(--clive-muted,#98a1b6)", margin: "7px 0", fontSize: "12px", lineHeight: "1.45" });
    note.textContent = "Current is the latest game reply. Average and jitter use up to 40 replies. Jitter is the mean change between consecutive pings. Loop shows average and peak timer delay on the VPS over 10 seconds.";
    const table = style(document.createElement("div"), { display: "grid", gap: "5px" });
    const heading = style(document.createElement("div"), { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" });
    const label = style(document.createElement("strong"), { color: "var(--clive-accent,#d4f84a)" });
    label.textContent = "Character latency and pathfinding";
    const updated = style(document.createElement("span"), { fontSize: "12px", color: "var(--clive-muted,#98a1b6)" });
    updated.textContent = "Reading…";
    heading.append(label, updated);
    box.append(heading, table, note);

    const traffic = style(document.createElement("div"), { background: "var(--clive-window-2,#181c28)", border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", borderRadius: "5px", padding: "8px 10px", margin: "5px 0 0", fontSize: "12px", lineHeight: "1.5", color: "var(--clive-muted,#98a1b6)" });
    box.append(traffic);
    /** What the pages cost: data sent by the server, and how smoothly the game view on screen draws. */
    function showTraffic(network) {
      const lines = [], drawing = characterLatencyPanel.drawing, rate = (bytes) => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB/s" : (bytes / 1024).toFixed(1) + " KB/s";
      if (network) lines.push("Data sent, before compression: Live view " + rate(network.streamBytesPerSec) + " · saved data " + rate(network.storageBytesPerSec) + " · other " + rate(network.otherBytesPerSec) + " · " + network.viewers + (network.viewers === 1 ? " viewer" : " viewers") + (network.pendingViewers ? ", " + network.pendingViewers + " with a slow connection" : ""));
      if (drawing && Date.now() - drawing.at < 15000) lines.push("Game view: usually " + drawing.medianMs + " ms between pictures, 95% within " + drawing.p95Ms + " ms" + (drawing.wakeMs == null ? "" : " · " + drawing.wakeMs + " ms to come back after a pause"));
      if (drawing?.visible != null && Date.now() - drawing.at < 15000) lines.push("Selected view · received since load · active " +
        (drawing.visible / 1024).toFixed(1) + " KB · background " + (drawing.hidden / 1024).toFixed(1) + " KB (WebSocket payloads)");
      traffic.hidden = !lines.length;
      traffic.textContent = "";
      for (const line of lines) traffic.append(Object.assign(document.createElement("div"), { textContent: line }));
    }
    function render(rows, network) {
      const fragment = document.createDocumentFragment();
      const compact = box.clientWidth < 680;
      for (const row of rows) {
        const card = style(document.createElement("div"), {
          display: "grid", gridTemplateColumns: compact ? "repeat(3,minmax(0,1fr))" : "minmax(130px,1.6fr) repeat(5,minmax(0,1fr))",
          gap: "8px", background: "var(--clive-window-2,#181c28)", border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", borderRadius: "5px", padding: "8px 10px",
        });
        const who = style(document.createElement("div"), { gridColumn: compact ? "1 / -1" : "auto", overflowWrap: "anywhere" });
        const name = document.createElement("strong");
        name.textContent = row.name;
        const age = style(document.createElement("div"), { fontSize: "11px", color: row.stale ? "#ffadad" : "var(--clive-muted,#98a1b6)" });
        age.textContent = row.offline ? "Disconnected · last reading" : row.loading ? "Connecting" : row.stale ? "Stale · waiting for data" : !row.count ? "Waiting for ping" :
          row.count + (row.count === 1 ? " reply" : " replies") + " · " + Math.floor(row.ageMs / 1000) + "s ago";
        who.append(name, age);
        if (row.reports) {
          const history = style(document.createElement("div"), { gridColumn: "1 / -1", order: "1", fontSize: "11px", color: "var(--clive-muted,#98a1b6)" });
          history.textContent = "2 min · " + row.reports + " loop reports · avg " + serverLatencyValue(row.recentLoopMs) +
            " · peak " + serverLatencyValue(row.recentPeakMs) + " · last " + Math.floor(row.lastLoopAgeMs / 1000) + "s ago";
          history.title = "Includes rolling 10-second readings across server changes. Gaps are excluded.";
          card.append(history);
        }
        if (row.paths) {
          const paths = style(document.createElement("div"), {
            gridColumn: "1 / -1", order: "2", fontSize: "12px", lineHeight: "1.5", color: "var(--clive-muted,#98a1b6)",
          });
          const p = row.paths;
          paths.textContent = "Paths this session · Plans " + p.plans + " · Rejected " + p.rejected +
            " · Lost " + p.lost + " · Stalls " + p.stalls + " · Native fallbacks " + p.fallbacks +
            " · Recovered " + p.recovered;
          paths.title = "Counts reset when the game runner restarts. A fallback uses the game's built-in pathfinder.";
          const lines = [], time = (value) => value == null ? "—" : value + " s", route = p.route;
          if (route) lines.push((route.took == null ? "Now: " : "Last trip: ") + (route.maps || route.to) + " · " + route.reason + " · planned " + time(route.seconds) +
            (route.took == null ? "" : ", took " + time(route.took)) + (route.slowest ? " · slowest is " + route.slowest + " with " + time(route.team) : ""));
          if (p.hold) lines.push(p.hold);
          if (p.crossed) lines.push("Crossed " + p.crossed.from + " → " + p.crossed.map + " in " + time(p.crossed.seconds) + " at " + new Date(p.crossed.at).toLocaleTimeString());
          if (p.arrival) {
            const a = p.arrival;
            const times = rows.map(r => r.paths?.arrival).filter(b => b?.map === a.map && Math.abs(a.at-b.at) < 60000 && Math.hypot(a.x-b.x,a.y-b.y) <= 60).map(b => b.at);
            lines.push("Arrived " + a.map + " (" + a.x + ", " + a.y + ") at " + new Date(a.at).toLocaleTimeString() + " after " + time(a.seconds) +
              (times.length > 1 ? " · " + times.length + " nearby arrivals within " + time(((Math.max(...times)-Math.min(...times))/1000).toFixed(1)) : ""));
          }
          for (const h of p.history || []) lines.push("Fallback " + new Date(h.at).toLocaleTimeString() + " · " + h.from + " → " + h.map + " · " + h.reason);
          if (p.trips) lines.push(p.trips + (p.trips === 1 ? " trip" : " trips") + " · planned " + time(p.planned) + " on average, took " + time(p.took) + " (waiting for the team included)");
          if (p.town || p.door) lines.push("Measured: Town " + time(p.town) + " · door " + time(p.door) + ". The planner counts with these.");
          for (const line of lines) paths.append(style(Object.assign(document.createElement("div"), { textContent: line }), { color: "var(--clive-muted,#98a1b6)" }));
          card.append(paths);
        }
        card.append(who);
        for (const [title, key, warn, high] of [
          ["Current", "pingMs", 100, 250], ["Average", "averageMs", 100, 250], ["Jitter", "jitterMs", 20, 60],
          ["Loop avg", "loopMs", 10, 50], ["Loop peak", "peakMs", 50, 150],
        ]) {
          const cell = document.createElement("div");
          const caption = style(document.createElement("div"), { fontSize: "11px", color: "var(--clive-muted,#98a1b6)", marginBottom: "2px" });
          caption.textContent = title;
          const value = row.stale ? null : row[key];
          const result = style(document.createElement("strong"), {
            color: value == null ? "var(--clive-muted,#98a1b6)" : value >= high ? "#ffadad" : value >= warn ? "var(--clive-accent,#d4f84a)" : "#86dfb2",
          });
          result.textContent = value == null ? "—" : serverLatencyValue(value);
          cell.append(caption, result);
          card.append(cell);
        }
        fragment.append(card);
      }
      table.replaceChildren(fragment);
      if (!rows.length) table.textContent = "No active characters reporting.";
      showTraffic(network);
      updated.textContent = "Updated " + new Date().toLocaleTimeString();
    }

    let pending = false;
    async function update() {
      if (pending || !box.isConnected || box.hidden || document.hidden) return;
      pending = true;
      try {
        const response = await fetch("/pi-monitor/spectator/snapshot?latency=1", {
          cache: "no-store", signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (box.isConnected) render(data.characters, data.network);
      } catch (_) {
        table.textContent = "Character latency unavailable. Retrying…";
        updated.textContent = "Offline";
      } finally { pending = false; }
    }
    return { box, update };
  }

  async function openServerLatencyPanel() {
    document.getElementById(SERVER_LATENCY_PANEL_ID)?.remove();
    let latestPayload = null;
    let selectedServerKey = null;
    let pollTimer = null;
    const panel = style(document.createElement("section"), {
      position: "fixed",
      left: "50%",
      top: "12vh",
      transform: "translateX(-50%)",
      width: "min(960px, calc(100vw - 24px))",
      maxHeight: "84vh",
      overflowY: "auto",
      zIndex: "2147483647",
      boxSizing: "border-box",
      padding: "12px",
      border: "2px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "6px",
      background: "var(--clive-window,#10131b)",
      color: "var(--clive-text,#eef1f8)",
      boxShadow: "0 8px 32px rgba(0,0,0,.75)",
    });
    panel.id = SERVER_LATENCY_PANEL_ID;
    const header = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
      marginBottom: "8px",
    });
    const title = style(document.createElement("div"), {
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 15px system-ui, sans-serif",
    });
    title.textContent = "Server & Ping";
    const close = settingsPanelButton("Close", () => panel.remove(), true);
    header.append(title, close);
    const status = style(document.createElement("div"), {
      minHeight: "18px",
      margin: "0 2px 8px",
      color: "var(--clive-muted,#98a1b6)",
      font: "12px system-ui, sans-serif",
    });
    const body = document.createElement("div");
    const actions = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      marginTop: "12px",
    });
    const refresh = settingsPanelButton("Refresh", () => { diagnostics.update(); runCheck(); }, false);
    const closePanel = () => {
      window.clearInterval(characterTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      panel.remove();
    };
    const closeButton = header.querySelector("button");
    if (closeButton) closeButton.onclick = closePanel;
    actions.appendChild(refresh);
    const diagnostics = characterLatencyPanel();
    const serverHeading = style(document.createElement("strong"), { color: "var(--clive-accent,#d4f84a)", font: "bold 13px system-ui, sans-serif" });
    serverHeading.textContent = "Server TCP latency";
    const switcher = style(document.createElement("div"), { display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center", margin: "0 0 12px" });
    panel.append(header, switcher, diagnostics.box, serverHeading, status, body, actions);
    document.body.appendChild(panel);
    loadScriptDashboardHost().then(() => window.PiScriptDashboards.serverSwitch()).then((row) => {
      const label = style(document.createElement("strong"), { color: "var(--clive-accent,#d4f84a)", font: "bold 13px system-ui, sans-serif" });
      label.textContent = "Move the team to";
      style(row.firstChild, { display: "flex", gap: "8px" });
      row.querySelectorAll("select, button").forEach((control) => style(control, { padding: "7px 12px", border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", borderRadius: "7px", background: "var(--clive-window-2,#181c28)", color: "var(--clive-text,#eef1f8)", font: "600 13px system-ui, sans-serif", cursor: "pointer" }));
      switcher.append(label, row);
      lockForVisitors(switcher);
    }).catch(() => { switcher.textContent = "The server list is there again when the Merchant runs."; });
    resizableWindow(panel, header, "caracal-window-ping");
    diagnostics.update();
    const characterTimer = window.setInterval(() => {
      if (!panel.isConnected) window.clearInterval(characterTimer);
      else diagnostics.update();
    }, 2000);

    const showOverview = () => {
      selectedServerKey = null;
      diagnostics.box.hidden = serverHeading.hidden = false;
      diagnostics.update();
      title.textContent = "Server & Ping";
      if (latestPayload) renderServerLatency(body, latestPayload, showHistory);
    };
    const showHistory = (server) => {
      diagnostics.box.hidden = serverHeading.hidden = true;
      selectedServerKey = server.key;
      title.textContent = `Ping history — ${server.name || server.key || "server"}`;
      renderServerLatencyHistory(body, latestPayload || {}, server, showOverview);
    };

    async function runCheck() {
      refresh.disabled = true;
      status.textContent = "Checking every Adventure Land server from this host...";
      status.style.color = "var(--clive-muted,#98a1b6)";
      try {
        const response = await fetch(SERVER_LATENCY_ENDPOINT, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Server ping information is unavailable");
        latestPayload = payload;
        if (selectedServerKey) {
          const selected = payload.servers.find((server) => server.key === selectedServerKey);
          if (selected) showHistory(selected);
          else showOverview();
        } else {
          renderServerLatency(body, payload, showHistory);
        }
        status.textContent = (payload.measurement || "Latency check") + " — updated " + new Date(payload.checkedAtUtc || Date.now()).toLocaleTimeString();
        status.style.color = "var(--clive-muted,#98a1b6)";
      } catch (error) {
        status.textContent = error && error.message ? error.message : String(error);
        status.style.color = "#ffadad";
      } finally {
        refresh.disabled = false;
      }
    }

    pollTimer = window.setInterval(() => {
      if (!panel.isConnected) {
        window.clearInterval(pollTimer);
        return;
      }
      runCheck();
    }, 30000);
    await runCheck();
  }

  function closeSettingsPanel() {
    document.getElementById(SETTINGS_PANEL_ID)?.remove();
  }

  function settingsPanelButton(label, onClick, secondary = false) {
    const button = style(document.createElement("button"), {
      cursor: "pointer",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      padding: "6px 10px",
      background: secondary ? "var(--clive-window-2,#181c28)" : "var(--clive-window-2,#181c28)",
      color: "var(--clive-text,#eef1f8)",
      font: "12px system-ui, sans-serif",
    });
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  function settingsTextInput(value, type = "text") {
    return style(Object.assign(document.createElement("input"), {
      type,
      value: value === undefined || value === null ? "" : String(value),
    }), {
      width: "100%",
      boxSizing: "border-box",
      padding: "5px 6px",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "3px",
      background: "var(--clive-window,#10131b)",
      color: "var(--clive-text,#eef1f8)",
      font: "12px system-ui, sans-serif",
    });
  }

  function settingsSelect(values, selected) {
    const select = style(document.createElement("select"), {
      width: "100%",
      boxSizing: "border-box",
      padding: "5px 6px",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "3px",
      background: "var(--clive-window,#10131b)",
      color: "var(--clive-text,#eef1f8)",
      font: "12px system-ui, sans-serif",
    });
    values.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      option.selected = value === selected;
      select.appendChild(option);
    });
    return select;
  }

  function settingsCodeSelect(paths, selected) {
    const selectedValue = String(selected || "").trim();
    const available = Array.isArray(paths)
      ? paths.map((value) => String(value || "").trim()).filter(Boolean)
      : [];
    const values = Array.from(new Set(["", ...available, ...(selectedValue ? [selectedValue] : [])]));
    const select = settingsSelect(values, selectedValue);
    const selectedIsMissing = selectedValue && !available.includes(selectedValue);
    Array.from(select.options).forEach((option) => {
      if (option.value === "") option.textContent = "— No JavaScript CODE —";
      else if (option.value === selectedValue && selectedIsMissing) {
        option.textContent = option.value + " (saved path not currently synced)";
      }
    });
    return select;
  }

  function settingsCheckbox(checked) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked === true;
    input.style.accentColor = "#62c462";
    input.style.transform = "scale(1.15)";
    return input;
  }

  async function storageTagRequest(body) {
    const response = await fetch(body ? "/pi-account/storage" : "/pi-account/characters", body
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" } : { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The storage tag could not be read or saved");
    return payload.characters || [];
  }

  /** The checkbox that tags a character as bank storage, the same tag as in the Characters window. `change()` is null while nothing is to be saved. */
  function settingsStorageTag(name) {
    const input = settingsCheckbox(false);
    input.disabled = true;
    const row = settingsRow("Bank storage", input, "Reading...");
    const note = row.lastElementChild;
    let saved = null;
    void storageTagRequest().then((list) => {
      const character = list.find((entry) => entry.name === name);
      if (!character) throw new Error("This character is not on your account.");
      saved = input.checked = character.tagged === true;
      input.disabled = !saved && !!character.problem;
      note.textContent = input.disabled ? "Not possible: " + character.problem + "." : "Only stores items for the Merchant. It can't be started to play while this is on.";
    }).catch((error) => { note.textContent = error.message; });
    return { row, input, change: () => (saved === null || input.checked === saved ? null : { op: input.checked ? "tag" : "untag", name }) };
  }

  function settingsRow(label, control, note = "") {
    const row = style(document.createElement("label"), {
      display: "grid",
      gridTemplateColumns: "minmax(150px, 0.8fr) minmax(180px, 1.2fr)",
      alignItems: "center",
      gap: "10px",
      margin: "6px 0",
      color: "var(--clive-text,#eef1f8)",
      font: "12px system-ui, sans-serif",
    });
    const labelText = document.createElement("span");
    labelText.textContent = label;
    const value = style(document.createElement("div"), {
      minWidth: "0",
    });
    value.appendChild(control);
    if (note) {
      const help = style(document.createElement("div"), {
        gridColumn: "2",
        marginTop: "-4px",
        color: "var(--clive-muted,#98a1b6)",
        fontSize: "11px",
        lineHeight: "1.3",
      });
      help.textContent = note;
      row.append(labelText, value, help);
    } else {
      row.append(labelText, value);
    }
    return row;
  }

  function settingsSection(title, note = "") {
    const section = style(document.createElement("section"), {
      margin: "12px 0 0",
      padding: "8px 10px 10px",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      background: "var(--clive-window-2,#181c28)",
    });
    const heading = style(document.createElement("div"), {
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 13px system-ui, sans-serif",
      marginBottom: "5px",
    });
    heading.textContent = title;
    section.appendChild(heading);
    if (note) {
      const description = style(document.createElement("div"), {
        color: "var(--clive-muted,#98a1b6)",
        font: "11px system-ui, sans-serif",
        lineHeight: "1.35",
        marginBottom: "6px",
      });
      description.textContent = note;
      section.appendChild(description);
    }
    return section;
  }

  function settingsStatus(panel, message, isError = false) {
    const status = panel.querySelector("[data-pi-settings-status]");
    if (!status) return;
    status.textContent = message || "";
    status.style.color = isError ? "#ff8b8b" : "#9cde9c";
  }

  async function fetchSettingsState() {
    const response = await fetch(SETTINGS_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "The server could not load CaracAL settings");
    }
    return payload;
  }

  function renderSettingsForm(panel, snapshot, selectedName) {
    const body = panel.querySelector("[data-pi-settings-body]");
    if (!body) return;
    while (body.firstChild) body.removeChild(body.firstChild);

    const globals = snapshot.globals || {};
    const webApp = globals.web_app || {};
    const characters = Array.isArray(snapshot.characters) ? snapshot.characters : [];
    const codePaths = Array.isArray(snapshot.codePaths) ? snapshot.codePaths : [];
    const selected = characters.find((entry) => entry.name === selectedName) || characters[0];
    const selectedCharacterName = selected ? selected.name : "";
    let characterInputs = null;
    let pendingSave = null;
    let saveFailed = false;
    let restartButton = null;
    let characterSelect = null;
    const characterOnly = panel.dataset.settingsMode === "character";

    const form = document.createElement("form");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const characterName = characterSelect ? characterSelect.value : selectedCharacterName;
      if (!characterInputs || !characterName) {
        settingsStatus(panel, "No configured character is available to edit.", true);
        return;
      }
      if (pendingSave) return;
      const storageChange = characterInputs.storage.change();
      if (storageChange?.op === "tag" && characterInputs.enabled.checked) {
        settingsStatus(panel, "A bank storage character can't also be enabled. Turn one of the two off.", true);
        return;
      }
      const characterPatch = {
        realm: characterInputs.realm.value,
        enabled: characterInputs.enabled.checked,
        version: characterInputs.version.value,
        script: characterInputs.script.value,
        typescript: characterInputs.typescript.value,
      };
      const globalPatch = {
        cull_versions: globalInputs.cull_versions.checked,
        enable_TYPECODE: globalInputs.enable_TYPECODE.checked,
        use_pi_shared_local_storage: globalInputs.use_pi_shared_local_storage.checked,
        log_level: globalInputs.log_level.value,
        web_app: {
          enable_bwi: globalInputs.enable_bwi.checked,
          enable_minimap: globalInputs.enable_minimap.checked,
          expose_CODE: globalInputs.expose_CODE.checked,
          expose_TYPECODE: globalInputs.expose_TYPECODE.checked,
          port: globalInputs.port.value,
        },
      };
      saveButton.disabled = true;
      if (restartButton) restartButton.disabled = true;
      settingsStatus(panel, "Saving settings...");
      saveFailed = false;
      const saveTask = (async () => {
        try {
        if (storageChange?.op === "untag") await storageTagRequest(storageChange);
        const characterResponse = await fetch(
          "/pi-settings/character/" + encodeURIComponent(characterName),
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(characterPatch),
            cache: "no-store",
          },
        );
        const characterPayload = await characterResponse.json().catch(() => ({}));
        if (!characterResponse.ok || !characterPayload.ok) {
          throw new Error(characterPayload.error || "The character settings were not accepted");
        }
        if (storageChange?.op === "tag") await storageTagRequest(storageChange);
        let globalPayload = {};
        if (!characterOnly) {
          const globalResponse = await fetch("/pi-settings/global", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(globalPatch),
            cache: "no-store",
          });
          globalPayload = await globalResponse.json().catch(() => ({}));
          if (!globalResponse.ok || !globalPayload.ok) {
            throw new Error(globalPayload.error || "The global settings were not accepted");
          }
        }
        settingsSnapshot = globalPayload.settings || characterPayload.settings || snapshot;
        renderHubMinimapViews();
        if (characterPayload.character) controlStates.set(characterName, characterPayload.character);
        refreshCharacterControls();
        const messages = ["Settings saved."];
        if (characterPayload.restarted) messages.push("The character client is restarting.");
        if (globalPayload.restartRequired) messages.push("Restart CaracAL to apply global changes.");
        renderSettingsForm(panel, settingsSnapshot, characterName);
        settingsStatus(panel, messages.join(" "));
        } catch (error) {
          saveFailed = true;
          settingsStatus(panel, error && error.message ? error.message : String(error), true);
        } finally {
          saveButton.disabled = false;
          if (restartButton) restartButton.disabled = false;
        }
      })();
      pendingSave = saveTask;
      try {
        await saveTask;
      } finally {
        if (pendingSave === saveTask) pendingSave = null;
      }
    });

    const characterSection = settingsSection(
      "Character settings",
      "These are the per-character fields CaracAL reads from config.js. Saving a running character's realm, script, TypeScript path, or version restarts its headless client.",
    );
    if (!characterOnly) {
      characterSelect = settingsSelect(
        characters.map((entry) => entry.name),
        selectedCharacterName,
      );
      characterSection.appendChild(settingsRow("Character", characterSelect));
    }
    const syncRow = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "flex-end",
      margin: "8px 0 4px",
    });
    const syncButton = settingsPanelButton("Sync characters from game", async () => {
      syncButton.disabled = true;
      settingsStatus(panel, "Refreshing the character list from Adventure Land...");
      try {
        const response = await fetch("/pi-settings/sync-characters", {
          method: "POST",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error || "The server could not refresh the character list");
        }
        settingsSnapshot = payload.settings || snapshot;
        renderSettingsForm(panel, settingsSnapshot, selectedCharacterName);
        const added = Array.isArray(payload.added) ? payload.added : [];
        settingsStatus(
          panel,
          added.length
            ? "Added " + added.join(", ") + " as disabled character settings."
            : "Character list is already up to date.",
        );
      } catch (error) {
        settingsStatus(panel, error && error.message ? error.message : String(error), true);
      } finally {
        syncButton.disabled = false;
      }
    }, true);
    syncButton.title = "Refresh the character list from the game account";
    syncRow.appendChild(syncButton);
    if (!characterOnly) characterSection.appendChild(syncRow);
    const characterFields = style(document.createElement("div"), { marginTop: "6px" });
    characterSection.appendChild(characterFields);

    function renderCharacterFields(name) {
      while (characterFields.firstChild) characterFields.removeChild(characterFields.firstChild);
      const entry = characters.find((candidate) => candidate.name === name);
      if (!entry) {
        characterInputs = null;
        return;
      }
      const values = entry.settings || {};
      const realm = settingsTextInput(values.realm);
      const enabled = settingsCheckbox(values.enabled);
      const version = settingsTextInput(values.version);
      const script = settingsCodeSelect(codePaths, values.script);
      const typescript = settingsTextInput(values.typescript);
      const storage = settingsStorageTag(name);
      characterInputs = { realm, enabled, version, script, typescript, storage };
      characterFields.append(
        settingsRow("Realm", realm, "Example: SR_USIII"),
        settingsRow("Enabled", enabled, "Controls whether CaracAL starts this character."),
        storage.row,
        settingsRow("Client version", version, "0 means the latest cached game client."),
        settingsRow("JavaScript CODE path", script, "Select a synchronized .js file relative to the server's CODE directory."),
        settingsRow("TypeScript path", typescript, "Relative to TYPECODE.out; setting one code path clears the other."),
      );
    }
    characterSelect?.addEventListener("change", () => renderCharacterFields(characterSelect.value));
    renderCharacterFields(selectedCharacterName);

    const globalInputs = {
      cull_versions: settingsCheckbox(globals.cull_versions),
      enable_TYPECODE: settingsCheckbox(globals.enable_TYPECODE),
      use_pi_shared_local_storage: settingsCheckbox(globals.use_pi_shared_local_storage !== false),
      log_level: settingsSelect(["debug", "info", "warn", "error"], globals.log_level || "info"),
      enable_bwi: settingsCheckbox(webApp.enable_bwi),
      enable_minimap: settingsCheckbox(webApp.enable_minimap),
      use_hub_view: settingsCheckbox(hubMinimapPreferenceEnabled()),
      expose_CODE: settingsCheckbox(webApp.expose_CODE),
      expose_TYPECODE: settingsCheckbox(webApp.expose_TYPECODE),
      port: settingsTextInput(webApp.port, "number"),
    };
    globalInputs.port.min = "1";
    globalInputs.port.max = "65535";
    globalInputs.use_hub_view.addEventListener("change", () => {
      saveHubMinimapPreference(globalInputs.use_hub_view.checked);
      renderHubMinimapViews();
    });
    const globalSection = settingsSection(
      "Global CaracAL settings",
      "These fields apply to the whole service. They are saved immediately but require a CaracAL restart before they change the running service. The session key and command-based log sinks stay hidden.",
    );
    globalSection.append(
      settingsRow("Cull old client versions", globalInputs.cull_versions),
      settingsRow("Enable TypeScript", globalInputs.enable_TYPECODE),
      settingsRow("Use shared server storage", globalInputs.use_pi_shared_local_storage, "CaracAL and the CaracAL+ client use caraGarage.jsonl; requires restart."),
      settingsRow("Log level", globalInputs.log_level),
      settingsRow("Web monitor", globalInputs.enable_bwi),
      settingsRow("Minimap", globalInputs.enable_minimap),
      settingsRow("Use Hub character view in minimap", globalInputs.use_hub_view, "Saved in this browser. Requires the server MiniMap option; Hub controls are hidden in this view."),
      settingsRow("Expose CODE", globalInputs.expose_CODE),
      settingsRow("Expose TypeScript output", globalInputs.expose_TYPECODE),
      settingsRow("Monitor port", globalInputs.port),
    );

    const optionalMenusSection = settingsSection(
      "Optional Menus",
      "Choose which optional panels are available from the + menu. These choices are saved in this browser. Disabled menus close their active panels and stop refresh work.",
    );
    optionalMenusSection.append(
      makeOptionalMenuToggle("Ingame Scripts", "ingameScripts"),
    );

    const setupSection = settingsSection(
      "Team, account and login",
      "Choose who plays, or enter a new game password, session, API token or dashboard login. Everything saved is filled in already.",
    );
    setupSection.appendChild(settingsPanelButton("Open setup", openSetupWindow));

    const launchSection = settingsSection("Client launches", "Which game client opens from this page: the CaracAL+ one with the shared storage, or the official one with its own.");
    const launchButton = settingsPanelButton("Launch clients: " + clientLaunchModeLabel(), () => setClientLaunchMode(launchButton));
    launchButton.title = clientLaunchModeTitle();
    launchButton.dataset.visitorMay = "";
    launchSection.appendChild(launchButton);

    const codeSyncSection = settingsSection(
      "CODE downloads",
      "Download the latest CODE slots and libraries from Adventure Land into CaracAL's local CODE tree. This never uploads local files, and running characters are not restarted automatically.",
    );
    const codeSyncButton = settingsPanelButton("Download latest CODE", async () => {
      codeSyncButton.disabled = true;
      settingsStatus(panel, "Downloading latest CODE scripts from Adventure Land...");
      try {
        const response = await fetch("/pi-settings/sync-code", {
          method: "POST",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) {
          const detail = payload.error || `${response.status} ${response.statusText || "CODE Sync request failed"}`;
          throw new Error(detail);
        }
        try {
          settingsSnapshot = await fetchSettingsState();
          renderSettingsForm(panel, settingsSnapshot, selectedCharacterName);
        } catch (_) {
        }
        const summary = payload.summary ? ` ${payload.summary}` : "";
        settingsStatus(panel, `CODE download complete.${summary} Restart CaracAL to load changed scripts.`);
      } catch (error) {
        settingsStatus(panel, error && error.message ? error.message : String(error), true);
      } finally {
        codeSyncButton.disabled = false;
      }
    }, false);
    codeSyncButton.title = "Download the online CODE slots and libraries into CaracAL without uploading local files or restarting characters";
    codeSyncSection.appendChild(codeSyncButton);

    const securityNote = style(document.createElement("div"), {
      margin: "10px 2px 0",
      color: "var(--clive-muted,#98a1b6)",
      font: "11px system-ui, sans-serif",
      lineHeight: "1.35",
    });
    securityNote.textContent = "Your account session is never sent to or displayed by this editor.";

    const actions = style(document.createElement("div"), {
      display: "flex",
      justifyContent: "flex-end",
      gap: "8px",
      marginTop: "12px",
    });
    restartButton = settingsPanelButton("Restart CaracAL", async () => {
      if (!window.confirm("Restart CaracAL now? All headless characters will briefly reconnect.")) return;
      if (pendingSave) {
        settingsStatus(panel, "Finishing the character save before restarting...");
        await pendingSave;
      }
      if (saveFailed) {
        settingsStatus(panel, "Restart canceled because the last save failed. Fix the error and save again.", true);
        return;
      }
      restartButton.disabled = true;
      settingsStatus(panel, "Restarting CaracAL; the monitor will reconnect shortly...");
      try {
        const response = await fetch("/pi-settings/restart", {
          method: "POST",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) {
          throw new Error(payload.error || "The server did not accept the restart request");
        }
      } catch (error) {
        settingsStatus(panel, error && error.message ? error.message : String(error), true);
        restartButton.disabled = false;
        return;
      }
      window.setTimeout(() => window.location.reload(), 1800);
    }, true);
    restartButton.title = "Reload CaracAL so saved global settings take effect";
    restartButton.style.marginRight = "auto";
    const saveButton = settingsPanelButton("Save settings", () => form.requestSubmit());
    const closeButton = settingsPanelButton("Close", closeSettingsPanel, true);
    actions.append(restartButton, closeButton, saveButton);
    if (characterOnly) {
      form.append(characterSection, securityNote, actions);
    } else {
      form.append(setupSection, characterSection, globalSection, optionalMenusSection, launchSection, codeSyncSection, securityNote, actions);
    }
    body.appendChild(form);
  }

  /** The setup wizard in a window of its own, over the dashboard. */
  function openSetupWindow() {
    if (operationsViewOnly) {
      showDashboardNotice("The setup holds your game login, so it needs a sign-in first.");
      return operationsOpenLoginModal();
    }
    closeSettingsPanel();
    document.getElementById("pi-setup-window")?.remove();
    const backdrop = style(document.createElement("div"), { position: "fixed", inset: "0", zIndex: "2147483647", display: "grid", placeItems: "center", background: "rgba(0,0,0,.65)" });
    backdrop.id = "pi-setup-window";
    const box = style(document.createElement("section"), {
      display: "flex", flexDirection: "column", width: "min(720px, calc(100vw - 20px))", height: "min(900px, calc(100vh - 20px))", overflow: "hidden",
      border: "2px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)", borderRadius: "8px", background: "var(--clive-window,#10131b)", boxShadow: "0 8px 32px rgba(0,0,0,.75)",
    });
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "CaracAL+ setup");
    const header = style(document.createElement("div"), { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: "1px solid var(--clive-window-2,#181c28)" });
    const title = style(document.createElement("div"), { color: "var(--clive-accent,#d4f84a)", font: "bold 15px system-ui, sans-serif" });
    title.textContent = "CaracAL+ setup";
    const close = () => { backdrop.remove(); document.removeEventListener("keydown", escape, true); };
    const escape = (event) => { if (event.key === "Escape") close(); };
    header.append(title, settingsPanelButton("Close", close, true));
    const frame = style(document.createElement("iframe"), { flex: "1", width: "100%", border: "0" });
    frame.title = "CaracAL+ setup";
    frame.src = "/setup";
    box.append(header, frame);
    backdrop.append(box);
    document.addEventListener("keydown", escape, true);
    document.body.append(backdrop);
    const at = box.getBoundingClientRect();
    Object.assign(box.style, { position: "fixed", left: at.left + "px", top: at.top + "px" });
    resizableWindow(box, header, "caracal-window-setup");
  }

  async function openSettingsPanel(initialName = "") {
    closeSettingsPanel();
    const panel = style(document.createElement("section"), {
      position: "fixed",
      left: "50%",
      top: "5vh",
      transform: "translateX(-50%)",
      width: "min(760px, calc(100vw - 24px))",
      maxHeight: "90vh",
      overflowY: "auto",
      zIndex: "2147483647",
      boxSizing: "border-box",
      padding: "12px",
      border: "2px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "6px",
      background: "var(--clive-window,#10131b)",
      color: "var(--clive-text,#eef1f8)",
      boxShadow: "0 8px 32px rgba(0,0,0,.75)",
    });
    panel.id = SETTINGS_PANEL_ID;
    panel.dataset.settingsMode = initialName ? "character" : "full";

    const header = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "10px",
      marginBottom: "8px",
    });
    const title = style(document.createElement("div"), {
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 15px system-ui, sans-serif",
    });
    title.textContent = initialName ? `CaracAL settings — ${initialName}` : "CaracAL settings";
    header.append(title, settingsPanelButton("Close", closeSettingsPanel, true));
    const status = style(document.createElement("div"), {
      minHeight: "16px",
      margin: "0 2px 4px",
      color: "var(--clive-muted,#98a1b6)",
      font: "11px system-ui, sans-serif",
    });
    status.setAttribute("data-pi-settings-status", "");
    const body = document.createElement("div");
    body.setAttribute("data-pi-settings-body", "");
    panel.append(header, status, body);
    document.body.appendChild(panel);
    resizableWindow(panel, header, initialName ? "caracal-window-character-settings" : "caracal-window-settings");
    settingsStatus(panel, "Loading settings...");
    try {
      settingsSnapshot = await fetchSettingsState();
      renderHubMinimapViews();
      renderSettingsForm(panel, settingsSnapshot, initialName);
      settingsStatus(panel, operationsViewOnly ? "You can look at everything here. Sign in to change something." : "");
    } catch (error) {
      settingsStatus(panel, error && error.message ? error.message : String(error), true);
    }
    lockForVisitors(panel);
  }

  function openToolsMenu() {
    if (operationsViewOnly) return;
    const current = document.getElementById(MENU_ID);
    if (current) {
      current.remove();
      return;
    }

    const menu = style(document.createElement("div"), {
      position: "fixed",
      top: "44px",
      left: "8px",
      zIndex: "2147483645",
      width: "235px",
      maxHeight: "calc(100vh - 54px)",
      overflowY: "auto",
      padding: "8px",
      boxSizing: "border-box",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "5px",
      background: "rgba(28, 28, 28, .98)",
      color: "var(--clive-text,#eef1f8)",
      boxShadow: "0 2px 12px rgba(0,0,0,.45)",
    });
    menu.id = MENU_ID;

    const title = style(document.createElement("div"), {
      padding: "2px 4px 7px",
      color: "var(--clive-accent,#d4f84a)",
      font: "bold 14px system-ui, sans-serif",
    });
    title.textContent = "CaracAL+";
    menu.appendChild(title);
    const workspace = appendMenuSection(menu, "Workspace");
    workspace.appendChild(makeMenuIconButton("🧭", "Character Hub", "Hub", () => openHub()));
    workspace.appendChild(makeMenuIconButton("🎮", "Full Game Client", "Game", openFullClient));
    const tools = appendMenuSection(menu, "Tools");
    const clientModeButton = makeMenuIconButton("🧩", "Launch clients: " + clientLaunchModeLabel(), "Client mode",
      () => setClientLaunchMode(clientModeButton));
    clientModeButton.title = clientLaunchModeTitle();
    clientModeButton.setAttribute("aria-pressed", String(clientLaunchMode === "official"));
    tools.appendChild(clientModeButton);
    tools.appendChild(makeMenuIconButton("⬆️", "Check Client Update", "Update", openClientUpdateCheck));
    tools.appendChild(makeMenuIconButton("📶", "Character and server latency", "Ping", openServerLatencyPanel));
    tools.appendChild(makeMenuIconButton("📈", "Resources", "Resources", openResourcePanel));
    tools.appendChild(makeMenuIconButton("⚙️", "CaracAL Settings", "Settings", () => openSettingsPanel()));
    tools.appendChild(makeMenuIconButton("↻", "Refresh Monitor", "Refresh", () => window.location.reload()));

    const controlsSection = appendMenuSection(menu, "Character Controls", 1);

    const controls = document.createElement("div");
    controls.id = CHARACTER_CONTROLS_ID;
    controlsSection.appendChild(controls);
    renderCharacterControls();

    const note = style(document.createElement("div"), {
      margin: "8px 4px 2px",
      color: "var(--clive-muted,#98a1b6)",
      font: "11px system-ui, sans-serif",
      lineHeight: "1.35",
    });
    note.textContent = "Click a character name to open its client. Use the magnifier for Hub and the gear for settings. Pause before logging into that character elsewhere; Play resumes it and Stop removes its tile.";
    menu.appendChild(note);
    document.body.appendChild(menu);
  }

  function mountToolsButton() {
    if (operationsViewOnly) {
      document.getElementById(BUTTON_ID)?.remove();
      document.getElementById(MENU_ID)?.remove();
      return;
    }
    if (!document.body || document.getElementById(BUTTON_ID)) return;
    const button = style(document.createElement("button"), {
      position: "fixed",
      top: "8px",
      left: "8px",
      zIndex: "2147483645",
      cursor: "pointer",
      border: "1px solid color-mix(in srgb,var(--clive-text,#eef1f8) 24%,transparent)",
      borderRadius: "4px",
      padding: "7px 10px",
      background: "rgba(32, 32, 32, .92)",
      color: "#fff",
      font: "14px system-ui, sans-serif",
      boxShadow: "0 2px 8px rgba(0,0,0,.35)",
    });
    button.id = BUTTON_ID;
    button.type = "button";
    button.textContent = "+";
    button.title = "Open CaracAL+ tools, the Character Hub, and full client";
    button.addEventListener("click", openToolsMenu);
    document.body.appendChild(button);
  }

  function bindCharacterNames() {
    if (operationsLayoutMode !== "classic" || document.hidden || spectatorSuspended) return;
    document.querySelectorAll(".botUIContainer > .box .name .textDisplayValue").forEach((element) => {
      const name = element.textContent.trim();
      const nameContainer = element.parentElement;
      if (!nameContainer || !name) return;
      if (!boundNames.has(element)) {
        boundNames.add(element);
        const activate = () => {
          if (operationsViewOnly) return;
          openCharacterView(element.textContent.trim(), element);
        };
        element.addEventListener("click", activate);
        element.addEventListener("keydown", (event) => {
          if (operationsViewOnly) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
      }
      if (operationsViewOnly) {
        style(element, { cursor: "default", textDecoration: "none" });
        element.removeAttribute("title");
        element.removeAttribute("role");
        element.removeAttribute("tabindex");
      } else {
        style(element, {
          cursor: "pointer",
          textDecoration: "underline",
          textDecorationStyle: "dotted",
        });
        element.title = "Open this character in the selected Adventure Land client";
        element.setAttribute("role", "button");
        element.tabIndex = 0;
      }
      let hubButton = nameContainer.querySelector("[" + CHARACTER_HUB_ATTR + "]");
      const existingSettingsButton = nameContainer.querySelector("[" + CHARACTER_SETTINGS_ATTR + "]");
      const existingControlButton = nameContainer.querySelector("[" + CHARACTER_CONTROL_ATTR + "]");
      const existingStopButton = nameContainer.querySelector("[" + CHARACTER_STOP_ATTR + "]");
      if (operationsViewOnly) {
        hubButton?.remove();
        existingSettingsButton?.remove();
        existingControlButton?.remove();
        existingStopButton?.remove();
        nameContainer.querySelector("[data-pi-script-shortcuts]")?.remove();
        return;
      }
      if (!hubButton) {
        hubButton = makeCharacterHubButton(name);
        nameContainer.appendChild(hubButton);
      }
      hubButton.dataset.characterName = name;
      hubButton.title = "Open the Character Hub focused on " + name;
      hubButton.setAttribute("aria-label", "Open Character Hub focused on " + name);
      let settingsButton = existingSettingsButton;
      if (!settingsButton) {
        settingsButton = makeCharacterSettingsButton(name);
        nameContainer.appendChild(settingsButton);
      }
      settingsButton.dataset.characterName = name;
      settingsButton.title = "Edit CaracAL settings for " + name;
      settingsButton.setAttribute("aria-label", "Edit CaracAL settings for " + name);
      let controlButton = existingControlButton;
      if (!controlButton) {
        controlButton = makeCharacterControlButton(name);
        nameContainer.appendChild(controlButton);
      }
      controlButton.dataset.characterName = name;
      updateCharacterControlButton(controlButton);
      let stopButton = existingStopButton;
      if (!stopButton) {
        stopButton = makeCharacterStopButton(name);
        nameContainer.appendChild(stopButton);
      }
      stopButton.dataset.characterName = name;
      updateCharacterStopButton(stopButton);
      const shortcutDashboards = CHARACTER_SCRIPT_SHORTCUTS[name] || [];
      let shortcutGroup = nameContainer.querySelector("[data-pi-script-shortcuts]");
      if (shortcutDashboards.length && !shortcutGroup) {
        shortcutGroup = style(document.createElement("div"), {
          display: "grid",
          flex: "0 0 100%",
          gridTemplateColumns: "repeat(4, 27px)",
          gridAutoRows: "25px",
          alignItems: "center",
          gap: "4px 6px",
          marginLeft: "2px",
        });
        shortcutGroup.setAttribute("data-pi-script-shortcuts", "");
        shortcutGroup.setAttribute("aria-label", name + " script shortcuts");
        nameContainer.appendChild(shortcutGroup);
      }
      const currentShortcuts = new Map(Array.from(shortcutGroup?.querySelectorAll("[data-pi-script-shortcut]") || [])
        .map((button) => [button.getAttribute("data-pi-script-shortcut"), button]));
      shortcutDashboards.forEach((dashboard) => {
        let shortcut = currentShortcuts.get(dashboard.id);
        if (!shortcut) {
          shortcut = makeCharacterScriptShortcut(name, dashboard);
          shortcutGroup.appendChild(shortcut);
        }
        shortcut.dataset.characterName = name;
        shortcut.title = dashboard.label;
        shortcut.setAttribute("aria-label", dashboard.label);
        currentShortcuts.delete(dashboard.id);
      });
      currentShortcuts.forEach((button) => button.remove());
      if (!shortcutDashboards.length) shortcutGroup?.remove();
    });
    restorePersistedCharacterWindows();
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.getElementById(MENU_ID)?.remove();
      closeOverlay();
      closeResourcePanel();
    }
  });
  installPartyFrameTileStyles();
  mountToolsButton();
  bindCharacterNames();
  bindPartyFrameTiles();
  renderOperationsDashboard();
  window.addEventListener("storage", (event) => {
    if (event.key === HUB_MINIMAP_VIEW_KEY) renderHubMinimapViews();
  });
  fetchSettingsState().then((snapshot) => {
    settingsSnapshot = snapshot;
    renderHubMinimapViews();
    renderOperationsDashboard();
  }).catch(() => {});
  operationsRefreshAuthState();
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) operationsRefreshAuthState(); }, 30000);
  operationsLoadActivity();
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) operationsLoadActivity(); }, 5000);
  operationsLoadStats();
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) operationsLoadStats(); }, 180000);
  refreshOperationsStorage();
  loadPersistedCharacterWindowLayout();
  refreshCharacterControls();
  new MutationObserver(bindCharacterNames).observe(document.body, { childList: true, subtree: true });
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) mountToolsButton(); }, 1000);
  window.setInterval(bindCharacterNames, 1000);
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) bindPartyFrameTiles(); }, 1000);
  window.setInterval(renderOperationsDashboard, 2000);
  window.setInterval(renderHubMinimapViews, 2000);
  let storageTicks = 0;
  window.setInterval(() => {
    storageTicks += 1;
    const bankMoves = liveBankSort.running || Date.now() - operationsBankMovedAt < 15000;
    if (!document.hidden && !spectatorSuspended && (bankMoves || storageTicks % 3 === 0)) refreshOperationsStorage();
  }, 1000);
  window.setInterval(() => { if (!document.hidden && !spectatorSuspended) refreshCharacterControls(); }, 3000);
})();
