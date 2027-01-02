/**
 * Per-character session. Only the attacker's own feed contributes damage;
 * other witnesses and the presentation queue must not affect this metric.
 */
function createRollingDps() {
  const hits = [];
  let total = 0;
  rollingDps.dealt = 0;
  return rollingDps;
  function rollingDps(now, name, hit) {
    while (hits.length && hits[0].at <= now - 10000) total -= hits.shift().damage;
    if (name && hit?.hid === name && Number.isFinite(hit.damage) && hit.damage > 0 && !hit.heal) {
      hits.push({ at: now, damage: hit.damage });
      total += hit.damage;
      rollingDps.dealt += hit.damage;
    }
    return Math.round(total) / 10;
  }
}

/** The XP won since the start. A new level starts the counter of the game at zero again, and what a death takes is not counted. */
function createXpGained() {
  let level = 0, xp = 0, most = 0, gained = 0;
  return function xpGained(character) {
    if (!(character?.level > 0) || !Number.isFinite(character.xp)) return gained;
    if (level && character.level > level) gained += Math.max(0, most - xp) + character.xp;
    else if (level === character.level && character.xp > xp) gained += character.xp - xp;
    level = character.level;
    xp = character.xp;
    most = Number(character.max_xp) || 0;
    return gained;
  };
}

/** The spectator HUD needs condition metadata, never arbitrary character.s fields. */
function spectatorEffects(status, definitions) {
  if (!status) return undefined;
  const out = [];
  for (const id of Object.keys(status)) {
    const effect = status[id], def = definitions?.[id];
    if (!effect || !def || def.technical || !(def.skin || def.ui || def.buff || def.debuff)) continue;
    const display = { name: id };
    if (Number.isFinite(effect.ms)) display.remainingMs = Math.max(0, Math.round(effect.ms / 100) * 100);
    if (Number.isFinite(effect.s)) display.stacks = effect.s;
    if (Number.isFinite(effect.c)) display.charges = effect.c;
    if (typeof effect.f === "string" && /^[a-z0-9_]{1,24}$/i.test(effect.f)) display.from = effect.f;
    if (effect.strong === true) display.strong = true;
    out.push(display);
    if (out.length >= 24) break;
  }
  return out.length ? out : undefined;
}

const vm = require("vm");
const io = require("socket.io-client");
const fs = require("fs").promises;
const fs_sync = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const node_query = require("jquery");
const game_files = require("../game_files");
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));
const monitoring_util = require("../monitoring_util");
const ipc_storage = require("../ipcStorage");
const { optimizeRunnerPathfinding } = require("./runner-pathfinding");
const { computeSmartPlot, releaseGameData, warmPathfinder } = require("./al-pathfinder-service");

const LogUtils = require("./LogUtils");
const { console } = LogUtils;

process.on("unhandledRejection", function (exception) {
  console.warn("promise rejected: \n", exception);
});

const html_spoof = `<!DOCTYPE html>
<html>
<head>
<title>Adventure Land</title>
</head>
<body>
</body>
</html>`;

function make_context(upper = null, storage_mode = "caracal-native", signal) {
  const dom = new JSDOM(html_spoof, { url: "https://adventure.land/" }).window;
  const result = require("./plain-window").plainWindow(dom) || dom;
  result.globalThis = result;
  result.fetch = fetch;
  result.$ = result.jQuery = node_query(result);
  result.console = console;
  result.__caracAL_storage_mode =
    (upper && upper.__caracAL_storage_mode) || storage_mode;
  if (upper) {
    Object.defineProperty(result, "parent", { value: upper });
    result._localStorage = upper._localStorage;
    result._sessionStorage = upper._sessionStorage;
  } else {
    result._localStorage = ipc_storage.make_IPC_storage("ls", {
      storage_mode: result.__caracAL_storage_mode, signal,
    });
    result._sessionStorage = ipc_storage.make_IPC_storage("ss", { signal });
  }
  if (!vm.isContext(result)) vm.createContext(result);

  result.eval = function (arg) {
    return vm.runInContext(arg, result);
  };

  return result;
}

async function ev_files(locations, context, is_current = null) {
  for (let location of locations) {
    const resolvedLocation = resolveCodeLocation(location);
    let text = await fs.readFile(resolvedLocation, "utf8");
    if (is_current && !is_current()) return;
    if (location.startsWith("./game_files/") && path.basename(location) === "data.js" &&
        require("./character-startup").loadGameData(text, context)) continue;
    if (context.parent && path.basename(location) === "runner_functions.js") {
      let reportedRoute = false;
      context.__caracalALPathfind = (from, to, opts) => {
        const plot = computeSmartPlot(from, to, opts, context.G || (context.parent && context.parent.G));
        if (plot && !reportedRoute) {
          console.info("ALPathfinder returned its first route");
          reportedRoute = true;
        }
        return plot;
      };
      const optimized = optimizeRunnerPathfinding(text);
      console.info(optimized !== text
        ? "Native pathfinding optimization active"
        : "Native pathfinding optimization skipped for an unfamiliar runner");
      text = optimized;
    }
    if (context.parent && location.endsWith("/common_functions.js")) {
      text = text.replace(
        'Object.defineProperty(String.prototype, "hashCode", {',
        'if (!String.prototype.hashCode) Object.defineProperty(String.prototype, "hashCode", {',
      );
    }
    if (location.endsWith("/old_common_functions.js")) {
      const cloneRealmChecks = [
        ["if (obj instanceof Date) {", 'if (Object.prototype.toString.call(obj) === "[object Date]") {'],
        ["if (obj instanceof Array) {", "if (Array.isArray(obj)) {"],
        ["if (obj instanceof Object) {", 'if (Object.prototype.toString.call(obj) === "[object Object]") {'],
      ];
      let patchedText = text;
      let allChecksFound = true;
      for (const [original, replacement] of cloneRealmChecks) {
        if (!patchedText.includes(original)) {
          allChecksFound = false;
          break;
        }
        patchedText = patchedText.replace(original, replacement);
      }
      if (allChecksFound) {
        text = patchedText;
      } else {
        console.warn(
          "Adventure Land clone() compatibility patch was not applied: helper source did not match",
        );
      }
    }
    if (location.startsWith("./game_files/")) text = require("./headless-map").optimizeHeadlessDraw(path.basename(location), text);
    if (path.basename(location) === "game.js") {
      const optimized = require("./headless-map").optimizeHeadlessMap(text);
      if (optimized !== text) console.info("Headless map tile optimization enabled");
      text = optimized;
    }
    if (path.basename(location) === "game.js" && text.includes("reindeer_")) {
      text = [
        'if (typeof reindeer_rescue_monster !== "function") { var reindeer_rescue_monster = function () { return false; }; }',
        'if (typeof reindeer_heal_fx !== "function") { var reindeer_heal_fx = function () {}; }',
        'if (typeof reindeer_takeoff !== "function") { var reindeer_takeoff = function () { return function () {}; }; }',
        'if (typeof reindeer_thaw !== "function") { var reindeer_thaw = function () {}; }',
        'if (typeof reindeer_effect !== "function") { var reindeer_effect = function () {}; }',
      ].join("\n") + "\n" + text;
    }
    vm.runInContext(text + "\n//# sourceURL=file://" + resolvedLocation, context);
  }
}

function localCodeRoot() {
  const configured = String(process.env.ADVENTURELAND_CODE_ROOT || "").trim();
  if (configured) return path.resolve(configured);
  const consolidated = path.resolve(process.cwd(), "../../../SYNC/adventureland");
  if (fs_sync.existsSync(consolidated)) return consolidated;
  return path.resolve(process.cwd(), "../../CODE/adventureland");
}

function localCodePath(relativeFile) {
  const normalized = String(relativeFile || "").replaceAll("\\", "/");
  if (normalized.startsWith("adventureland/")) {
    return path.join(path.dirname(localCodeRoot()), normalized);
  }
  return path.join(localCodeRoot(), normalized);
}

function resolveCodeLocation(location) {
  const raw = String(location || "");
  const normalized = raw.replaceAll("\\", "/");
  const prefix = "./CODE/";
  if (normalized.startsWith(prefix)) {
    const relative = normalized.slice(prefix.length);
    if (relative.startsWith("adventureland/")) {
      const local = localCodePath(relative);
      if (fs_sync.existsSync(local)) return local;
    }
  }
  return raw;
}

function getLocalCodeFile(nameOrSlot) {
  const wanted = String(nameOrSlot || "");
  const root = localCodeRoot();
  let metadata = null;
  try {
    metadata = JSON.parse(fs_sync.readFileSync(path.join(root, ".sync.json"), "utf8"));
  } catch (error) {
    metadata = null;
  }

  const entries = metadata && metadata.files && typeof metadata.files === "object"
    ? Object.entries(metadata.files)
    : [];
  for (const [slot, entry] of entries) {
    if (!entry || typeof entry !== "object") continue;
    if (String(slot) !== wanted && String(entry.slot || "") !== wanted && String(entry.name || "") !== wanted) continue;
    try {
      return fs_sync.readFileSync(localCodePath(entry.file), "utf8");
    } catch (error) {
      return null;
    }
  }

  for (const folder of ["codes", "characters"]) {
    const directory = path.join(root, folder);
    let files = [];
    try {
      files = fs_sync.readdirSync(directory);
    } catch (error) {
      continue;
    }
    for (const file of files) {
      const match = String(file).match(/^(.*)\.([^.]+)\.js$/);
      if (!match || (match[2] !== wanted && match[1] !== wanted)) continue;
      try {
        return fs_sync.readFileSync(path.join(directory, file), "utf8");
      } catch (error) {
        return null;
      }
    }
  }
  return null;
}

function create_native_character_controls(lifecycle, hostProcess = process) {
  const pending = new Map();
  let serial = 0;
  const generation = (create_native_character_controls.generation || 0) + 1;
  create_native_character_controls.generation = generation;
  function send(message, disposing = false) {
    if (lifecycle.active()) return lifecycle.send(message);
    if (disposing && hostProcess.connected !== false && typeof hostProcess.send === "function") {
      try { hostProcess.send(message, () => {}); return true; } catch (_) {}
    }
    return false;
  }
  send({ type: "native_character_control_register", generation });
  const finish = (id, error, result) => {
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    if (error) {
      send({ type: "native_character_control_cancel", generation, requestId: id }, true);
      entry.reject(new Error(error));
    }
    else entry.resolve(result);
  };
  const close = () => {
    send({ type: "native_character_control_release", generation }, true);
    for (const id of [...pending.keys()]) finish(id, "Character control connection closed");
  };
  lifecycle.listen("message", m => {
    if (m && m.type === "native_character_control_result") {
      finish(m.requestId, m.ok ? null : "Character control request failed", m.result);
    }
  });
  lifecycle.listen("disconnect", close);
  lifecycle.onDispose(close);
  function request(action, name) {
    if (!lifecycle.active() || hostProcess.connected === false) return Promise.reject(new Error("Character control connection closed"));
    if (typeof name !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(name)) return Promise.reject(new Error("Invalid character name"));
    if (pending.size >= 32) return Promise.reject(new Error("Too many character control requests"));
    const requestId = "native-" + generation + "-" + Date.now() + "-" + (++serial);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(requestId, "Character control acknowledgement timed out"), 15000);
      pending.set(requestId, { resolve, reject, timer });
      if (!send({ type: "native_character_control", requestId, generation, expiresAt: Date.now() + 15000, action, name })) finish(requestId, "Character control connection closed");
    });
  }
  return { start_character: name => request("resume", name), stop_character: name => request("stop", name) };
}

function create_runner_lifecycle(runner_context, upper) {
  const previous = upper.caracAL.runner_lifecycle;
  if (previous) previous.dispose();
  let disposed = false;
  const listeners = [];
  const cleanups = [];
  const lifecycle = {
    active: () => !disposed && upper.caracAL.runner_lifecycle === lifecycle,
    listen(event, handler) {
      const listener = (...args) => {
        if (lifecycle.active()) handler(...args);
      };
      process.on(event, listener);
      const remove = () => {
        process.removeListener(event, listener);
        const index = listeners.indexOf(remove);
        if (index !== -1) listeners.splice(index, 1);
      };
      listeners.push(remove);
      return remove;
    },
    onDispose(cleanup) { cleanups.push(cleanup); },
    send(message) {
      if (!lifecycle.active() || process.connected === false) return false;
      try { process.send(message, () => {}); return true; }
      catch (_) { return false; }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      listeners.slice().forEach(remove => remove());
      cleanups.splice(0).forEach(cleanup => { try { cleanup(); } catch (_) {} });
      try {
        vm.runInContext('if (typeof alStopLifecycle === "function") alStopLifecycle();', runner_context);
      } catch (_) {}
      try { runner_context.close(); } catch (_) {}
      if (upper.caracAL.runner === runner_context) upper.caracAL.runner = null;
      if (upper.caracAL.runner_lifecycle === lifecycle) delete upper.caracAL.runner_lifecycle;
    },
  };
  upper.caracAL.runner_lifecycle = lifecycle;
  return lifecycle;
}

async function make_runner(upper, CODE_file, version, is_typescript, storage_mode) {
  const runner_sources = game_files
    .get_runner_files()
    .map((f) => game_files.locate_game_file(f, version));
  console.log("constructing runner instance");
  console.debug("source files:\n%s", runner_sources);
  const runner_context = make_context(upper, storage_mode);
  const runner_lifecycle = create_runner_lifecycle(runner_context, upper);
  const nativeControls = create_native_character_controls(runner_lifecycle);
  upper.caracAL.start_character = nativeControls.start_character;
  upper.caracAL.stop_character = nativeControls.stop_character;
  try {
  runner_context.Place = "code";
  runner_context.Dev = upper.Dev || "";
  vm.runInContext(
    "var active=false,catch_errors=true,is_code=1,is_server=0,is_game=0,is_bot=parent.is_bot,is_cli=parent.is_cli,is_sdk=parent.is_sdk;",
    runner_context,
  );
  await ev_files(runner_sources, runner_context, runner_lifecycle.active);
  if (!runner_lifecycle.active()) return null;
  /**
   * The stock runner's change_server() only assigns parent.window.location.href,
   * which does nothing in the headless jsdom window, so scripts that hop servers
   * (Ponty sweep, Trio switch, couriers) would wait forever. CaracAL switches realms by
   * redeploying this character; the coordinator restarts it on the new server with
   * the same script. The coordinator resolves "USIII" to the realm key "SR_USIII".
   */
  runner_context.change_server = function (region, name) {
    if (!runner_lifecycle.active()) throw new Error("Server change ignored: runner was replaced");
    const regionText = String(region || "").trim();
    const nameText = String(name || "").trim();
    if (!regionText || !nameText) throw new Error("change_server needs a region and a server name");
    const realm = nameText.startsWith(regionText) ? nameText : regionText + nameText;
    console.log("change_server: redeploying %s on realm %s", upper.character_to_load || "character", realm);
    upper.caracAL.deploy(null, realm);
  };
  /**
   * The browser implementation of load_code() appends a script element to
   * document.head. CaracAL uses jsdom without script execution enabled, so
   * that append is inert and account loaders such as TrioLoader never run.
   * Evaluate the already-synced local CODE directly in this runner context so
   * native Adventure Land loaders behave the same way in headless mode.
   */
  const evaluateLocalCode = (name_or_slot, onerror) => {
    if (!runner_lifecycle.active()) return null;
    const code = upper.get_code_file(name_or_slot);
    if (code === null) {
      const error = new Error(`Local CODE slot not found: ${name_or_slot}`);
      if (typeof onerror === "function") {
        onerror(error);
        return;
      }
      throw error;
    }
    try {
      return vm.runInContext(
        code + `\n//# sourceURL=CODE/${String(name_or_slot)}`,
        runner_context,
      );
    } catch (error) {
      console.warn("local load_code failed for %s: %s", name_or_slot, error.stack || error);
      if (typeof onerror === "function") {
        onerror(error);
        return;
      }
      throw error;
    }
  };
  runner_context.load_code = evaluateLocalCode;
  runner_context.require_code = (name_or_slot) => {
    const code = upper.get_code_file(name_or_slot);
    if (code === null) {
      throw new Error(`Local CODE slot not found: ${name_or_slot}`);
    }
    const sourceKey = "__caracal_require_source";
    runner_context[sourceKey] = code;
    try {
      return vm.runInContext(
        `(function() { var module = { exports: {} }; var exports = module.exports; eval(${sourceKey}); return module.exports; })()`,
        runner_context,
        { filename: `CODE/${String(name_or_slot)}` },
      );
    } finally {
      delete runner_context[sourceKey];
    }
  };
  runner_context.send_cm = function (to, data) {
    if (!runner_lifecycle.active()) return;
    process.send({
      type: "cm",
      to,
      data,
    });
  };
  /** we need to do this here because of scoping */
  upper.caracAL.load_scripts = async function (locations) {
    if (!is_typescript) {
      return await ev_files(
        locations.map((x) => "./CODE/" + x),
        runner_context,
        runner_lifecycle.active,
      );
    } else {
      throw new Exception(
        "Runtime Loading Code is not supported in Typescript Mode.\nUse an import instead",
      );
    }
  };
  vm.runInContext(
    "active = true;parent.code_active = true;set_message('Code Active');if (character.rip) character.trigger('death', {past: true});",
    runner_context,
  );

  runner_lifecycle.listen("message", (m) => {
    switch (m.type) {
      case "closing_client":
        console.log("terminating self");
        try { vm.runInContext("on_destroy()", runner_context); }
        catch (error) { console.warn("runner cleanup failed:", error); }
        runner_lifecycle.dispose();
        process.exit();
        break;
      case "runner_action":
        Promise.resolve()
          .then(() => runner_lifecycle.active() ? run_runner_action(m.action, m.payload || {}) : undefined)
          .then((result) => runner_lifecycle.send({ type: "runner_action_result", requestId: m.requestId, ok: true, result }))
          .catch((error) => runner_lifecycle.send({
            type: "runner_action_result",
            requestId: m.requestId,
            ok: false,
            error: error && error.message ? error.message : String(error),
          }));
        break;
    }
  });

  ["SIGINT", "SIGTERM", "SIGQUIT"].forEach((signal) =>
    runner_lifecycle.listen(signal, () => {
      console.log(`Received ${signal} on client. Requesting termination`);
      runner_lifecycle.send({
        type: "shutdown",
      });
    }),
  );

  const connected_signoff = new Promise((resolve) => {
    const remove = runner_lifecycle.listen("message", (m) => {
      switch (m.type) {
        case "siblings_and_acc":
          remove();
          resolve(true);
          break;
      }
    });
    runner_lifecycle.onDispose(() => resolve(false));
  });

  runner_lifecycle.send({ type: "connected" });

  console.log("runner instance constructed");
  monitoring_util.register_stat_beat(upper);
  const stat_beat = upper.caracAL.stat_beat;
  runner_lifecycle.onDispose(() => {
    clearInterval(stat_beat);
    if (upper.caracAL.stat_beat === stat_beat) delete upper.caracAL.stat_beat;
  });

  let saved_delivery_checked = 0;

  /**
   * Starts the saved gear delivery when it never ran (the Merchant was busy, switched off or restarted) or could not reach somebody.
   * The Merchant's main loop calls it between two jobs. Returns true when the delivery was started.
   */
  runner_context.caracalRunSavedDelivery = () => {
    if (Date.now() - saved_delivery_checked < 2000) return false;
    saved_delivery_checked = Date.now();
    const read = (key) => {
      try { return JSON.parse(runner_context.localStorage.getItem(runner_context.character.name + ".MerchantDeliver." + key) || "null"); } catch (_) { return null; }
    };
    const saved = read("queueRequest"), last = read("lastResult");
    if (!saved || !saved.id || !Array.isArray(saved.queue) || !saved.queue.length || !(Date.now() - Number(saved.requestedAt) < 86400000)) return false;
    if (last && last.id === saved.id &&
      !((last.summary || []).some((entry) => entry.error) && Date.now() - last.completedAt > 180000)) return false;
    const result = run_runner_action("deliver", saved);
    return Boolean(result && result.applied);
  };

  function run_runner_action(action, payload) {
    if (action === "gear") {
      if (!runner_context.__piChangeGear) throw new Error("Inventory is still loading");
      return runner_context.__piChangeGear(payload);
    }
    if (action === "bank" && ["sort", "sortStatus"].includes(payload?.operation)) {
      const bankSort = require("./BankSort");
      return vm.runInContext(`(${bankSort.toString()})(${payload.operation === "sortStatus"})`, runner_context);
    }
    runner_context.__pi_runner_action_payload = payload && typeof payload === "object" ? payload : {};
    const actionSource = JSON.stringify(String(action || ""));
    const expression = `(function() {
      const action = ${actionSource};
      const payload = globalThis.__pi_runner_action_payload || {};
      const safe = (callback, fallback) => {
        try { const value = callback(); return value === undefined ? fallback : value; }
        catch (_) { return fallback; }
      };
      if (action === "dashboard") {
        const base = safe(() => typeof statusSnapshot === "function" ? statusSnapshot() : {}, {});
        const production = safe(() => typeof productionStatus === "function" ? productionStatus() : {}, {});
        const gatherSkill = safe(() => typeof gatheringSkill === "function" ? gatheringSkill() : null, null);
        const gatherWait = gatherSkill ? safe(() => typeof gatheringCooldownMs === "function" ? gatheringCooldownMs(gatherSkill) : 0, 0) : 0;
        const marketReward = safe(() => typeof merchantMerritRewardTimer === "function" ? merchantMerritRewardTimer() : null, null);
        const marketEnabled = !!(typeof MERCHANT_CONFIG !== "undefined" && MERCHANT_CONFIG.market && MERCHANT_CONFIG.market.enabled);
        const formatDuration = (milliseconds) => {
          const seconds = Math.max(0, Math.floor((Number(milliseconds) || 0) / 1000));
          if (seconds < 60) return seconds + "s";
          const minutes = Math.floor(seconds / 60);
          if (minutes < 60) return minutes + "m " + (seconds % 60) + "s";
          return Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
        };
        const gatheringMetric = (skill) => {
          const label = skill.charAt(0).toUpperCase() + skill.slice(1);
          return safe(() => {
            const toolList = skill === "fishing" ? FISHING_RODS : PICKAXES;
            const definition = G.skills && G.skills[skill];
            const wait = gatheringCooldownMs(skill);
            const channel = gatheringChannel();
            let status = "Ready";
            let detail = hasToolEquipped(toolList) ? "Tool equipped" : "Tool in inventory";
            if (!MERCHANT_CONFIG.gathering.enabled) { status = "Disabled"; detail = "Gathering automation off"; }
            else if (!definition) { status = "Unavailable"; detail = "Skill is not available"; }
            else if (character.level < (definition.level || 0)) { status = "Level " + definition.level + "+"; detail = "Character level is too low"; }
            else if (!hasToolAnywhere(toolList)) { status = "Needs tool"; detail = skill === "fishing" ? "Fishing rod required" : "Pickaxe required"; }
            else if (channel === skill) { status = "Cast in progress"; detail = "Waiting for the current result"; }
            else if (wait > 0) { status = "Wait " + formatDuration(wait); detail = "Next " + label.toLowerCase() + " attempt"; }
            else {
              const mpCost = Math.max(0, (definition.mp || 0) * (1 - (character.mp_reduction || 0) / 100));
              if (character.mp < mpCost) { status = "Needs MP"; detail = Math.ceil(mpCost) + " MP required"; }
              else if (channel) { detail = channel.charAt(0).toUpperCase() + channel.slice(1) + " cast in progress"; }
            }
            return { label, status, detail };
          }, { label, status: "—", detail: "" });
        };
        const marketValue = marketEnabled ? (marketReward ? "Gift in " + formatDuration(marketReward.remainingMs) : "Enabled") : "Off";
        const marketDetail = marketEnabled ? (marketReward ? "Stand out · Merrit reward cycle" : "Stand closed") : "Stand automation";
        const activeJob = character.rip ? "Respawning" : (mrt.escapePromise ? "Escaping" : mrt.action);
        let activeStep = character.rip ? "Waiting to respawn before resuming merchant work" :
          (mrt.escapePromise ? "Interrupting the current job to escape a threat" : mrt.currentStep);
        if (!character.rip && mrt.action === "Idle" && MERCHANT_CONFIG.gathering && MERCHANT_CONFIG.gathering.enabled && gatherSkill && gatherWait > 0) {
          activeStep = "Waiting " + gatherWait + "ms before the next " + gatherSkill + " attempt. Courier and other jobs can run meanwhile.";
        }
        const servers = safe(() => typeof merchantAvailableServers === "function" ? merchantAvailableServers().map((item) => ({
          region: item.region, id: item.name, players: typeof item.players === "number" ? item.players : null,
          pvp: !!item.pvp, bonus: item.bonus || item.bonuses || item.serverBonus || item.server_bonus || null,
        })) : [], []);
        return Object.assign({}, base, {
          live: true, phase: safe(() => mrt.escapePromise ? "Escaping" : mrt.phase, base.phase || "Idle"),
          action: activeJob || "Idle", currentStep: activeStep || "Idle",
          actionStartedAt: mrt.actionStartedAt || null, stepStartedAt: mrt.stepStartedAt || null,
          sessionStartedAt: mrt.sessionStartedAt || null, sessionStartGold: mrt.sessionStartGold || 0,
          sessionGoldBanked: mrt.sessionGoldBanked || 0, sessionCourierTrips: mrt.sessionCourierTrips || 0,
          sessionDeliveries: mrt.sessionDeliveries || 0, sessionPickupStacks: mrt.sessionPickupStacks || 0,
          sessionJunkStacksSold: mrt.sessionJunkStacksSold || 0, sessionMluckTrio: mrt.sessionMluckTrio || 0,
          sessionMluckOther: mrt.sessionMluckOther || 0, lastCourierService: mrt.lastCourierService || "None",
          courierPhase: mrt.courierPhase || "idle", courierMember: mrt.courierCurrentMember || null,
          freeSlots: safe(() => typeof freeSlots === "function" ? freeSlots() : null, base.freeSlots),
          potions: {
            hp: safe(() => typeof quantity === "function" ? quantity(typeof merchantHealthPotion === "function" ? merchantHealthPotion() : "hpot0") : null, null),
            mp: safe(() => typeof quantity === "function" ? quantity(typeof merchantManaPotion === "function" ? merchantManaPotion() : "mpot0") : null, null),
          },
          goldDelta: character.gold - (mrt.sessionStartGold || character.gold) + (mrt.sessionGoldBanked || 0),
          gathering: { skill: gatherSkill, waitMs: gatherWait,
            mining: safe(() => typeof gatheringCooldownMs === "function" ? gatheringCooldownMs("mining") : null, null),
            fishing: safe(() => typeof gatheringCooldownMs === "function" ? gatheringCooldownMs("fishing") : null, null) },
         production, market: { enabled: marketEnabled, value: marketValue, detail: marketDetail },
          name: character.name, level: character.level, hp: character.hp, max_hp: character.max_hp, mp: character.mp, max_mp: character.max_mp,
          map: character.map, x: Math.round(Number(character.x) || 0), y: Math.round(Number(character.y) || 0),
          serverRegion: safe(() => server.region, null), serverId: safe(() => server.id, null),
          gatheringMetrics: { mining: gatheringMetric("mining"), fishing: gatheringMetric("fishing") },
          anniversary: safe(() => {
            const event = typeof anniversaryEvent === "function" ? anniversaryEvent() : null;
            const counts = typeof anniversaryCounts === "function" ? anniversaryCounts() : {};
            const ticket = character.s && character.s.anniversary_visit;
            const status = typeof anniversaryStatusText === "function" && mrt.anniversaryStatus
              ? anniversaryStatusText(mrt.anniversaryStatus)
              : "No event action recorded";
            return {
              event: event ? {
                active: event.active !== false,
                live: event.live !== false,
                round: event.round === undefined ? null : event.round,
                target: event.target || null,
                available: event.available !== false,
                expires: event.expires || null,
              } : null,
              counts,
              ticket: ticket ? {
                ms: ticket.ms || 0,
                round: ticket.round || null,
                realm: ticket.realm || null,
                expires: ticket.expires || null,
              } : null,
              statusText: status,
              gold: character.gold,
              freeSlots: typeof freeSlots === "function" ? freeSlots() : null,
            };
          }, { event: null, counts: {}, ticket: null, statusText: "Not detected", gold: character.gold, freeSlots: null }),
          deferredCraft: safe(() => typeof activeCraftDeferral === "function" ? activeCraftDeferral() : null, null),
          servers, currentServer: { region: server.region, id: server.id }, updatedAt: Date.now(),
        });
      }
      if (action === "skills") {
        const skills = safe(() => Object.entries(G && G.skills || {}).map(([id, skill]) => ({
          id, name: String(skill && skill.name || id), type: String(skill && skill.type || "ability"),
          classes: Array.isArray(skill && skill.class) ? skill.class.map(String) : [],
          range: Number(skill && skill.range || 0), mp: Number(skill && skill.mp || 0), cooldown: Number(skill && skill.cooldown || 0),
          explanation: String(skill && skill.explanation || ""), definition: skill || {},
        })), []);
        return { live: true, updatedAt: Date.now(), character: character.name, skills };
      }
      if ((action === "stand" || action === "market") && (!payload.operation || payload.operation === "state")) {
        const describeItem = (item, slot, owner, side, ownerId) => {
          if (!item || typeof item !== "object" || !item.name) return null;
          const definition = safe(() => G && G.items && G.items[item.name] ? G.items[item.name] : {}, {});
          return {
             slot: String(slot || ""), owner: owner || null, ownerId: ownerId || null, rid: item.rid || null, side: side || (item.b ? "BUY" : "SELL"),
            name: String(item.name), skin: item.skin || definition.skin || String(item.name),
            quantity: item.q === undefined ? (item.quantity === undefined ? 1 : item.quantity) : item.q,
            price: item.price === undefined ? null : item.price,
            level: item.level === undefined ? null : item.level,
            giveaway: item.giveaway || null,
            want: item.want || null,
          };
        };
        const describeSlots = (owner, slots, ownerId) => {
          const result = [];
          Object.keys(slots || {}).filter((slot) => /^trade\\d+$/.test(slot)).sort((a, b) => Number(a.slice(5)) - Number(b.slice(5))).forEach((slot) => {
            const item = slots[slot];
            const described = describeItem(item, slot, owner, undefined, ownerId);
            if (described) result.push(described);
          });
          return result;
        };
        const ownItems = describeSlots(character.name, character.slots, character.id);
        const playerStands = [];
        const entities = safe(() => parent && parent.entities ? parent.entities : {}, {});
        Object.keys(entities || {}).forEach((id) => {
          const entity = entities[id];
          if (!entity || entity.type !== "character" || !entity.stand || entity.name === character.name) return;
          if (entity.map && character.map && entity.map !== character.map) return;
           const listings = describeSlots(entity.name, entity.slots, entity.id);
          if (!listings.length) return;
          playerStands.push({
             name: entity.name, id: entity.id || null, map: entity.map || null, x: Math.round(Number(entity.x) || 0), y: Math.round(Number(entity.y) || 0),
            stand: entity.stand, level: entity.level || null, ctype: entity.ctype || null, listings,
          });
        });
        playerStands.sort((a, b) => String(a.name).localeCompare(String(b.name)));
        return {
          live: true, updatedAt: Date.now(), character: character.name, stand: character.stand || false,
          map: character.map || null, x: Math.round(Number(character.x) || 0), y: Math.round(Number(character.y) || 0),
          server: { region: server.region, id: server.id }, ownItems,
          playerStands: action === "market" ? playerStands.slice(0, 100) : [],
          visibleStandCount: playerStands.length,
        };
      }
       if (action === "bank") {
         const operation = String(payload.operation || "now");
         if (operation === "now") {
           if (typeof merchant_bank_now === "function") { merchant_bank_now(); return { applied: true, operation }; }
           mrt.forceBank = true; return { applied: true, operation };
         }
         if (operation === "deposit" || operation === "withdraw") {
           const amount = Math.max(0, Math.floor(Number(payload.amount)));
           if (!amount) throw new Error("Enter a positive gold amount");
           const fn = operation === "deposit" ? bank_deposit : bank_withdraw;
           if (typeof fn !== "function") throw new Error("Bank gold control is unavailable");
           return Promise.resolve(fn(amount)).then((result) => ({ applied: true, operation, amount, result }));
         }
         if (operation === "retrieve") {
           const pack = String(payload.pack || ""), slot = Number(payload.bankSlot);
           if (!pack || !Number.isInteger(slot) || slot < 0) throw new Error("Select a valid bank slot");
           if (typeof bank_retrieve !== "function") throw new Error("Bank item retrieval is unavailable");
           return Promise.resolve(bank_retrieve(pack, slot)).then((result) => ({ applied: true, operation, pack, slot, result }));
         }
         if (operation === "store") {
           const inventorySlot = Number(payload.inventorySlot);
           if (!Number.isInteger(inventorySlot) || inventorySlot < 0) throw new Error("Select a valid inventory slot");
           if (typeof bank_store !== "function") throw new Error("Bank item storage is unavailable");
           return Promise.resolve(bank_store(inventorySlot, payload.pack || undefined, Number.isInteger(Number(payload.bankSlot)) ? Number(payload.bankSlot) : undefined)).then((result) => ({ applied: true, operation, inventorySlot, result }));
         }
         throw new Error("Unknown bank operation");
       }
       if (action === "stand") {
         const operation = String(payload.operation || "state");
         if (operation === "open" || operation === "close") {
           const fn = operation === "open" ? open_stand : close_stand;
           if (typeof fn !== "function") throw new Error("Stand control is unavailable");
           return Promise.resolve(fn(operation === "open" ? (Number.isInteger(Number(payload.inventorySlot)) ? Number(payload.inventorySlot) : undefined) : undefined)).then((result) => ({ applied: true, operation, result }));
         }
         if (operation === "publish") {
           const inventorySlot = Number(payload.inventorySlot), tradeSlot = String(payload.tradeSlot || ""), price = Number(payload.price), quantity = Math.max(1, Math.floor(Number(payload.quantity) || 1));
           if (!Number.isInteger(inventorySlot) || inventorySlot < 0 || !/^trade\\d+$/.test(tradeSlot) || !Number.isFinite(price) || price <= 0) throw new Error("Enter a valid inventory slot, trade slot, price, and quantity");
           if (typeof trade !== "function") throw new Error("Stand listing control is unavailable");
           return Promise.resolve(trade(inventorySlot, tradeSlot, price, quantity)).then((result) => ({ applied: true, operation, result }));
         }
         return { applied: false, operation };
       }
       if (action === "market") {
         const operation = String(payload.operation || "state");
         if (operation !== "buy") return { applied: false, operation };
         const ownerId = String(payload.ownerId || ""), tradeSlot = String(payload.tradeSlot || ""), rid = String(payload.rid || ""), quantity = Math.max(1, Math.floor(Number(payload.quantity) || 1));
         const entities = safe(() => parent && parent.entities ? parent.entities : {}, {});
         const target = Object.values(entities || {}).find((entity) => entity && (String(entity.id || "") === ownerId || String(entity.name || "") === String(payload.owner || "")));
         if (!target || !target.slots || !target.slots[tradeSlot]) throw new Error("That player stand is no longer visible to the merchant");
         if (rid && String(target.slots[tradeSlot].rid || "") !== rid) throw new Error("That listing changed; refresh the market first");
         if (typeof parent.trade_buy !== "function") throw new Error("Market purchase control is unavailable");
         return Promise.resolve(parent.trade_buy(tradeSlot, target.id, target.slots[tradeSlot].rid, quantity)).then((result) => ({ applied: true, operation, result }));
       }
       if (action === "mail") {
         const operation = String(payload.operation || "");
         if (operation === "send") {
           const to = String(payload.to || "").trim(), subject = String(payload.subject || "").trim(), message = String(payload.message || "");
           if (!to || !subject) throw new Error("Recipient and subject are required");
           if (typeof send_mail !== "function") throw new Error("Mail sending is unavailable");
           const slot = payload.inventorySlot === undefined || payload.inventorySlot === null ? null : Number(payload.inventorySlot);
           if (slot !== null && slot !== 0) throw new Error("Mail attachments must currently be in inventory slot 0");
           return Promise.resolve(send_mail(to, subject, message, slot === 0)).then((result) => ({ applied: true, operation, result }));
         }
         const id = String(payload.id || "");
         if (!id) throw new Error("Select a mail message first");
         if (operation === "delete") {
           if (typeof api_call !== "function") throw new Error("Mail deletion is unavailable");
           return Promise.resolve(api_call("delete_mail", { mid: id }, { promise: true, silent: true })).then((result) => ({ applied: true, operation, result }));
         }
         if (operation === "take") {
           if (!parent || !parent.socket) throw new Error("Mail attachment collection is unavailable");
           parent.socket.emit("mail_take_item", { id });
           return { applied: true, operation };
         }
         throw new Error("Unknown mail operation");
       }
       if (action === "navigate") {
         const destination = payload.destination && typeof payload.destination === "object" ? payload.destination : null;
         if (!destination || !destination.map || typeof smart_move !== "function") throw new Error("That destination is unavailable");
         return Promise.resolve(smart_move(destination)).then((result) => ({ applied: true, destination, result }));
       }
      if (action === "anniversary") {
        const operation = String(payload.operation || "");
        const recipe = String(payload.recipe || "");
        const item = String(payload.item || "");
        const recipes = new Set(["sixcake", "homecomingcape", "makeawishjar"]);
        const rewards = new Set(["sixcake", "anniversarygift"]);
        const operations = {
          visit: () => typeof visitAnniversaryFeaturedPlayer === "function" ? visitAnniversaryFeaturedPlayer() : (() => { throw new Error("Anniversary visit is unavailable"); })(),
          craft: () => { if (!recipes.has(recipe)) throw new Error("Select a supported anniversary recipe"); if (typeof craftAnniversaryRecipe !== "function") throw new Error("Anniversary craft is unavailable"); return craftAnniversaryRecipe(recipe); },
          preview: () => typeof compoundAnniversaryCopies === "function" ? compoundAnniversaryCopies(true) : (() => { throw new Error("Anniversary compound is unavailable"); })(),
          compound: () => typeof compoundAnniversaryCopies === "function" ? compoundAnniversaryCopies(false) : (() => { throw new Error("Anniversary compound is unavailable"); })(),
          open: () => { if (!rewards.has(item)) throw new Error("Select a supported anniversary reward"); if (typeof openAnniversaryReward !== "function") throw new Error("Anniversary reward opening is unavailable"); return openAnniversaryReward(item); },
        };
        if (!operations[operation]) throw new Error("Unknown anniversary operation");
        if (typeof startAction !== "function") throw new Error("Merchant action queue is unavailable");
        const applied = startAction("Anniversary " + operation, operations[operation]);
        return { applied: applied !== false, queued: applied === false, operation };
      }
      if (action === "deliver") {
        const queue = Array.isArray(payload.queue) ? payload.queue : [];
        if (!queue.length) throw new Error("Delivery queue is empty");
        if (typeof startAction !== "function") throw new Error("Merchant action queue is unavailable");
        const runDeliver = async () => {
          const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
          const readCharState = (name) => {
            try {
              const raw = window.localStorage.getItem(name + ".Trio.state");
              if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.map && typeof parsed.x === "number" && typeof parsed.y === "number") return parsed;
              }
            } catch (_) {}
            return null;
          };
          const logStep = (msg) => {
            try { if (typeof setMerchantStep === "function") setMerchantStep(msg); } catch (_) {}
            try { if (typeof game_log === "function") game_log("Gear Delivery: " + msg, "#8ef1ff"); } catch (_) {}
          };
          const ensureStandClosed = async () => {
            if (!character.stand) return;
            logStep("Closing merchant stand before moving...");
            try {
              if (typeof close_stand === "function") await close_stand();
            } catch (_) {}
            const until = Date.now() + 2500;
            while (character.stand && Date.now() < until) await sleepMs(150);
          };
          const summary = [], refused = [];
          const cannotWear = (target, it) => {
            const def = typeof G !== "undefined" && G.items && G.items[it.name];
            const state = target === character.name ? { ctype: character.ctype, level: character.level, equipment: character.slots } : readCharState(target);
            const ctype = state?.ctype;
            const cls = def && G.classes && G.classes[ctype];
            if (!it.targetSlot) return null;
            if (typeof courierItemFitsSlot === "function" && !courierItemFitsSlot(it, state, it.targetSlot)) return target + " cannot wear " + (def?.name || it.name) + " in " + it.targetSlot;
            if (!cls) return typeof G === "undefined" ? null : "cannot verify class or item";
            const type = def.wtype || def.type, hand = String(it.targetSlot);
            const fits = hand === "mainhand" ? (cls.mainhand || {})[type] || (cls.doublehand || {})[type] :
              hand === "offhand" ? (cls.offhand || {})[type] : hand.replace(/[12]$/, "") === def.type;
            if (fits && !(Array.isArray(def.class) && !def.class.includes(ctype))) return null;
            return target + " (" + ctype + ") cannot wear " + (def.name || it.name) + ", so it stays with the Merchant";
          };
          const { matches, label, check, unique, wear } = (${manualGear})();
          const consumed = new Set(), claims = new Map(), recorded = new Set();
          const history = (target, it, outcome, fail = false) => {
            recorded.add(it);
            const text = target + " " + label(it) + " from " + (it.origin || it.tab + "#" + it.slot) +
              (claims.has(it) ? " via bag#" + claims.get(it) : "") + " to " + (it.targetSlot || "inventory") + ": " + outcome;
            if (fail) refused.push(text);
            logStep(text);
            try { if (typeof merchantActivity === "function") merchantActivity("courier", text, fail ? "warn" : "info"); } catch (_) {}
          };
          const finishHistory = reason => queue.forEach(batch => batch.items.forEach(it => {
            if (it && !recorded.has(it)) history(batch.targetChar, it, reason, true);
          }));
          const saveRest = () => {
            const savedKey = window.character.name + ".MerchantDeliver.queueRequest";
            const saved = JSON.parse(window.localStorage.getItem(savedKey) || "null");
            if (saved && saved.id !== payload.id) throw new Error("delivery replaced");
            const rest = queue.map((b) => Object.assign({}, b, { items: (b.items || []).filter((it) => !consumed.has(it)) })).filter((b) => b.items.length);
            window.localStorage.setItem(savedKey, JSON.stringify(Object.assign({}, payload, { queue: rest })));
          };
          try {
            const claimed = new Set(), toFetch = new Set();
            const wearable = queue.map((batch) => Object.assign({}, batch, { items: (batch.items || []).filter((it) => {
              if (!it || !it.name) return false;
              const target = batch.targetChar, key = (it.source === "inventory" ? "bag" : it.tab) + "#" + it.slot;
              const reason = cannotWear(target, it) ||
                (!Number.isInteger(it.slot) || it.slot < 0 || !Object.hasOwn(it, "locked") ? "reselect item in dashboard" :
                  it.locked ? "protected" : claimed.has(key) ? "slot already claimed" :
                  it.source === "bank" && /^items[0-9]+$/.test(it.tab) ? null :
                  it.source === "inventory" && matches(character.items[it.slot], it) ? null : "source changed");
              if (reason) { history(target, it, reason, true); return false; }
              claimed.add(key);
              if (it.source === "bank") toFetch.add(it);
              else claims.set(it, it.slot);
              return true;
            }) })).filter((batch) => batch.items.length);
            const needsBank = toFetch.size > 0;
            if (needsBank) {
              const bankData = () => {
                const candidates = [];
                try {
                  candidates.push(character && character.bank);
                  candidates.push(typeof parent !== "undefined" && parent && parent.character && parent.character.bank);
                  candidates.push(character && character.user);
                  candidates.push(typeof parent !== "undefined" && parent && parent.character && parent.character.user);
                } catch (_) {}
                for (const c of candidates) {
                  if (c && typeof c === "object" && Object.keys(c).some((k) => k.startsWith("items") && Array.isArray(c[k]))) {
                    return c;
                  }
                }
                return null;
              };
              const waitForBank = async (pack) => {
                const until = Date.now() + 6000;
                while (Date.now() < until) {
                  const b = bankData();
                  if (b && (!pack || Array.isArray(b[pack]))) return b;
                  await sleepMs(200);
                }
                return bankData();
              };
              const bankFloorOf = (pack) => {
                try {
                  if (typeof bank_packs !== "undefined" && bank_packs && bank_packs[pack] && bank_packs[pack][0]) {
                    return String(bank_packs[pack][0]);
                  }
                } catch (_) {}
                return "bank";
              };
              if (!character.map || !character.map.startsWith("bank")) {
                await ensureStandClosed();
                logStep("Moving to bank to withdraw queued gear...");
                await smart_move("bank");
                await waitForBank(null);
              }
              for (const batch of wearable) {
                for (const it of (batch.items || [])) {
                  if (!toFetch.has(it)) continue;
                  const targetFloor = it.tab ? bankFloorOf(it.tab) : "bank";
                  if (character.map !== targetFloor) {
                    await ensureStandClosed();
                    logStep("Moving to " + targetFloor + " for " + (it.tab || it.name) + "...");
                    await smart_move(targetFloor);
                  }
                  const b = (await waitForBank(it.tab)) || {};
                  if (character.map !== targetFloor || !matches(b[it.tab]?.[it.slot], it)) {
                    history(batch.targetChar, it, "bank slot changed", true);
                    continue;
                  }
                  const before = character.items.map(Boolean);
                  try {
                    check(await bank_retrieve(it.tab, it.slot));
                    await sleepMs(450);
                    const idx = unique(it, before);
                    claims.set(it, idx);
                    it.origin = it.tab + "#" + it.slot;
                    Object.assign(it, { source: "inventory", tab: "bag", slot: idx });
                  } catch (error) {
                    history(batch.targetChar, it, error.reason || error.message || error, true);
                  }
                  saveRest();
                }
              }
            }
            for (const batch of wearable) {
              const target = String(batch.targetChar || "");
              if (!target || !Array.isArray(batch.items) || !batch.items.length) continue;
              const availableItems = batch.items.filter(it => claims.has(it));
              if (!availableItems.length) {
                summary.push({ target, sent: 0, skipped: true });
                continue;
              }
              if (target === character.name) {
                let equippedCount = 0;
                let keptCount = 0;
                for (const it of availableItems) {
                  const slot = claims.get(it);
                  try {
                    if (!matches(character.items[slot], it)) throw new Error("bag changed");
                    if (it.targetSlot) {
                      const { prev } = await wear(slot, it);
                      equippedCount++;
                      history(target, it, "equipped" + (prev ? ", displaced " + label(prev) : ""));
                    } else {
                      keptCount++;
                      history(target, it, "kept");
                    }
                    consumed.add(it);
                  } catch (error) {
                    history(target, it, error.reason || error.message || error, true);
                  }
                  saveRest();
                }
                summary.push({ target, sent: equippedCount + keptCount, equippedRequested: equippedCount });
                continue;
              }
              let live = typeof get_player === "function" ? get_player(target) : null;
              const near = () => live && typeof distance === "function" && distance(character, live) <= 220;
              let lost = false;
              for (let tries = 0; tries < 4 && !near(); tries++) {
                const st = readCharState(target);
                const dest = live ? { map: character.map, x: live.x, y: live.y } : (st ? { map: st.map, x: st.x, y: st.y } : null);
                if (!dest) {
                  logStep("Cannot locate " + target + " — skipping batch");
                  lost = true;
                  break;
                }
                await ensureStandClosed();
                logStep("Traveling to " + target + " (" + dest.map + ")...");
                await smart_move(dest);
                await sleepMs(500);
                live = typeof get_player === "function" ? get_player(target) : null;
              }
              if (lost || !near()) {
                if (!lost) logStep("Could not catch up with " + target + "; kept for the next run");
                summary.push({ target, sent: 0, error: lost ? "location unknown" : "not reached" });
                continue;
              }
              let sentCount = 0;
              const equipItems = [];
              for (const it of availableItems) {
                const slot = claims.get(it);
                try {
                  const reason = cannotWear(target, it);
                  if (reason || !matches(character.items[slot], it)) throw new Error(reason || "bag changed");
                  check(await send_item(target, slot, Number(it.q || 1)));
                  await sleepMs(350);
                  if (matches(character.items[slot], it)) throw new Error("send unconfirmed");
                  sentCount++;
                  consumed.add(it);
                  if (it.targetSlot) equipItems.push(it);
                  else history(target, it, "sent");
                } catch (error) {
                  history(target, it, error.reason || error.message || error, true);
                }
                saveRest();
              }
              if (equipItems.length) {
                const reqId = (payload.id || "deliver") + ":" + target + ":" + Date.now();
                const reqKey = target + ".MerchantDeliver.equipRequest";
                const ackKey = target + ".MerchantDeliver.equipAck";
                try {
                  window.localStorage.setItem(reqKey, JSON.stringify({
                    id: reqId,
                    merchant: character.name,
                    requestedAt: Date.now(),
                    manual: true, items: equipItems,
                  }));
                } catch (_) {}
                logStep("Waiting for " + target + " to equip " + equipItems.length + " item(s) and return replaced gear...");
                let response;
                const deadline = Date.now() + 8000 + equipItems.length * 800;
                while (Date.now() < deadline) {
                  try {
                    const ackRaw = window.localStorage.getItem(ackKey);
                    if (ackRaw) {
                      const ack = JSON.parse(ackRaw);
                      if (ack && ack.id === reqId) { response = ack.results; break; }
                    }
                  } catch (_) {}
                  await sleepMs(350);
                }
                equipItems.forEach((it, i) => {
                  const result = response?.[i];
                  const ok = result?.ok && result.slot === it.targetSlot && result.name === it.name;
                  history(target, it, ok ? "equipped from #" + result.index + (result.displaced ? ", displaced " + result.displaced + (result.returnedPrev ? " returned" : result.reason ? " return failed: " + result.reason : " kept") : "") : result?.reason || "sent, equip unconfirmed", !ok || Boolean(result?.reason));
                });
              }
              summary.push({ target, sent: sentCount, equippedRequested: equipItems.length });
            }
            finishHistory("not reached");
            logStep("Finished gear delivery (" + summary.map((s) => s.target + ": " + s.sent).join(", ") + ")");
            try {
              window.localStorage.setItem(window.character.name + ".MerchantDeliver.lastResult", JSON.stringify({
                id: payload.id || null,
                completedAt: Date.now(),
                ok: !refused.length,
                error: refused.length ? refused.join(". ") : undefined,
                summary,
              }));
            } catch (_) {}
          } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            finishHistory(msg);
            logStep("Failed: " + msg);
            try {
              window.localStorage.setItem(window.character.name + ".MerchantDeliver.lastResult", JSON.stringify({
                id: payload.id || null,
                completedAt: Date.now(),
                ok: false,
                error: msg,
              }));
            } catch (_) {}
          }
        };
        const applied = startAction("Gear Delivery", runDeliver);
        return { applied: applied !== false, queued: applied === false, batches: queue.length };
      }
      const actionFunctions = { courier: "requestCourierTrip", patrol: "requestMluckPatrol", ponty: "requestPontyRun" };
      if (actionFunctions[action]) {
        const functionName = actionFunctions[action];
        if (typeof globalThis[functionName] !== "function") throw new Error(functionName + " is not available in this merchant runtime");
        return { applied: globalThis[functionName]() !== false };
      }
      if (action === "server") {
        const region = String(payload.region || ""); const id = String(payload.id || "");
        if (!region || !id || typeof requestMerchantServerSwitch !== "function") throw new Error("Merchant server switching is not available");
        return { applied: requestMerchantServerSwitch(region, id), region, id };
      }
      throw new Error("Unsupported runner action");
    })()`;
    try {
      return vm.runInContext(expression, runner_context);
    } finally {
      delete runner_context.__pi_runner_action_payload;
    }
  }

  await connected_signoff;
  if (!runner_lifecycle.active()) return null;
  await ev_files([CODE_file], runner_context, runner_lifecycle.active);
  if (!runner_lifecycle.active()) return null;
  try {
    vm.runInContext(`(function() {
      if (globalThis.__piDeliverEquipTimer) return;
      const gear = (${manualGear})();
      let busy = false;
      let lastId = null;
      const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
      globalThis.__piDeliverEquipTimer = setInterval(async () => {
        if (busy || typeof character === "undefined" || !character || !character.name || typeof equip !== "function") return;
        const reqKey = character.name + ".MerchantDeliver.equipRequest";
        const ackKey = character.name + ".MerchantDeliver.equipAck";
        let req = null;
        try {
          const raw = window.localStorage.getItem(reqKey);
          if (raw) req = JSON.parse(raw);
        } catch (_) { return; }
        if (!req || !req.id || req.handledAt || req.id === lastId || !Array.isArray(req.items) || !req.items.length) return;
        busy = true;
        lastId = req.id;
        const results = [];
        try {
          for (const it of req.items) {
            if (!it || !it.name || !it.targetSlot) continue;
            const targetSlot = String(it.targetSlot);
            const wantLevel = Number(it.level || 0);
            if (req.manual || !String(req.id).startsWith("stat:")) {
              const result = { name: it.name, slot: targetSlot, ok: false };
              results.push(result);
              try {
                if (!req.manual || !req.requestedAt || Date.now() - req.requestedAt > 30000) throw new Error("expired request");
                const idx = gear.unique(it);
                result.index = idx;
                const { prev, before } = await gear.wear(idx, it);
                result.ok = true;
                if (prev) result.displaced = gear.label(prev);
                if (prev && req.merchant && !(typeof trioKeepsSpare === "function" && trioKeepsSpare(prev))) {
                  const prevIdx = gear.unique(prev, before);
                  gear.check(await send_item(req.merchant, prevIdx, 1));
                  await sleepMs(300);
                  if (gear.matches(character.items[prevIdx], prev)) throw new Error("return unconfirmed");
                  result.returnedPrev = true;
                }
              } catch (error) {
                result.reason = String(error.reason || error.message || error);
              }
              continue;
            }
            if (it.take) {
              const mine = (x) => x && x.name === it.name && Number(x.level || 0) === wantLevel;
              try {
                if (!mine(character.slots[targetSlot])) throw new Error("not_worn");
                await unequip(targetSlot);
                await sleepMs(300);
                const index = (character.items || []).findIndex(mine);
                if (index === -1) throw new Error("not_in_bag");
                try {
                  await send_item(req.merchant, index, 1);
                } catch (error) {
                  await equip(index, targetSlot);
                  throw error;
                }
                results.push({ name: it.name, slot: targetSlot, ok: true, taken: true });
              } catch (error) {
                results.push({ name: it.name, slot: targetSlot, ok: false, reason: String(error && (error.reason || error.message) || error) });
              }
              await sleepMs(300);
              continue;
            }
            const prev = character.slots && character.slots[targetSlot]
              ? { name: character.slots[targetSlot].name, level: Number(character.slots[targetSlot].level || 0) }
              : null;
            const bagIdx = (character.items || []).findIndex((x) => x && x.name === it.name && Number(x.level || 0) === wantLevel);
            if (bagIdx === -1) {
              results.push({ name: it.name, slot: targetSlot, ok: false, reason: "not_in_bag" });
              continue;
            }
            try {
              await equip(bagIdx, targetSlot);
              await sleepMs(350);
              let returnedPrev = false;
              if (prev && req.merchant && typeof send_item === "function" && !(prev.name === it.name && prev.level === wantLevel)) {
                const prevIdx = (character.items || []).findIndex((x) => x && x.name === prev.name && Number(x.level || 0) === prev.level);
                if (prevIdx !== -1 && !(typeof trioKeepsSpare === "function" && trioKeepsSpare(character.items[prevIdx]))) {
                  try {
                    await send_item(req.merchant, prevIdx, 1);
                    returnedPrev = true;
                    await sleepMs(300);
                  } catch (_) {}
                }
              }
              if (typeof game_log === "function") {
                game_log("Equipped delivered " + it.name + (wantLevel ? " +" + wantLevel : "") + " in " + targetSlot + (returnedPrev ? " (returned old " + prev.name + ")" : ""), "#8eff8e");
              }
              results.push({ name: it.name, slot: targetSlot, ok: true, replaced: prev ? prev.name : null, returnedPrev });
            } catch (err) {
              results.push({ name: it.name, slot: targetSlot, ok: false, reason: err && err.message ? err.message : String(err) });
            }
          }
          try {
            req.handledAt = Date.now();
            window.localStorage.setItem(reqKey, JSON.stringify(req));
            window.localStorage.setItem(ackKey, JSON.stringify({ id: req.id, ok: results.every(result => result.ok && !result.reason), completedAt: Date.now(), results }));
          } catch (_) {}
        } finally {
          busy = false;
        }
      }, 1200);
    })()`, runner_context);
  } catch (_) {}
  try {
    vm.runInContext(`(function() {
      if (globalThis.__piChangeGear) return;
      const slots = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand", "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves", "elixir"];
      let busy = false;
      const crafting = () => Boolean(character.q && (character.q.upgrade || character.q.compound)) ||
        Boolean(typeof safeCraftState !== "undefined" && safeCraftState && safeCraftState.pending && !safeCraftState.pending.unresolved);
      const note = (req, outcome, level) => {
        const item = req.item || {}, what = (item.name || "the item in " + req.slot) + (item.level ? " +" + item.level : "");
        const where = Number.isInteger(req.to) ? "moved to bag slot " + (req.to + 1) : req.off ? "taken off " + req.slot : "put on as " + req.slot;
        try { (typeof merchantActivity === "function" ? merchantActivity : trioActivity)("equipment", "From the Character tab: " + what + " " + where + ": " + outcome + ".", level); } catch (_) {}
      };
      const change = async (req) => {
        const moving = Number.isInteger(req.to);
        if (moving ? req.to < 0 || req.to >= character.items.length : !slots.includes(req.slot)) throw new Error("Unknown slot");
        for (const until = Date.now() + 7000; crafting();) {
          if (Date.now() > until) throw new Error("busy upgrading, try again");
          await new Promise((resolve) => setTimeout(resolve, 15));
        }
        const wanted = req.item || {};
        const same = (x) => x && x.name === wanted.name && Number(x.level || 0) === Number(wanted.level || 0) &&
          (wanted.p === undefined || (x.p || "") === wanted.p) && (wanted.stat === undefined || (x.stat_type || "") === wanted.stat);
        if (req.off) {
          if (!character.slots[req.slot]) throw new Error("Nothing is worn there");
          if (req.item && !same(character.slots[req.slot])) throw new Error("Another item is worn there now. Check it and try again");
          return unequip(req.slot);
        }
        if (!Number.isInteger(wanted.bag) || wanted.bag < 0 || wanted.bag >= character.items.length) throw new Error("Unknown bag slot");
        const index = same(character.items[wanted.bag]) ? wanted.bag : moving ? -1 : character.items.findIndex(same);
        if (moving && index === req.to) throw new Error("Choose another slot");
        if (index === -1) throw new Error("The item moved. Check the bag and try again");
        return moving ? swap(index, req.to) : equip(index, req.slot);
      };
      globalThis.__piChangeGear = async (req) => {
        if (busy) throw new Error("Another inventory change is pending");
        if (!character?.name || !Array.isArray(character.items)) throw new Error("Inventory is still loading");
        busy = true;
        let timer;
        try {
          const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Move not confirmed. Check the inventory before retrying")), 10500);
          });
          const result = await Promise.race([change(req), timeout]);
          if (result && (result.failed || result.success === false)) throw result;
          note(req, "confirmed", "success");
          return { applied: true };
        } catch (error) {
          const reason = String(error && (error.reason || error.response || error.message) || "refused").replaceAll("_", " ");
          note(req, /not confirmed/.test(reason) ? "not confirmed" : "refused (" + reason + ")", "warning");
          throw new Error(reason);
        } finally {
          clearTimeout(timer);
          busy = false;
        }
      };
    })()`, runner_context);
  } catch (_) {}

  return runner_context;
  } catch (error) {
    runner_lifecycle.dispose();
    throw error;
  }
}

function await_login_turn() {
  return new Promise((resolve) => {
    const on_message = (m) => {
      if (m.type !== "login_turn_grant") return;
      process.off("message", on_message);
      resolve();
    };
    process.on("message", on_message);
    process.send({ type: "login_turn_request" });
  });
}
const release_login_turn = () => process.send({ type: "login_turn_release" }, () => {});

/** Copy only the current runner's numeric counters into the once-per-second diagnostic sample. */
function reportPathfinding(sample, runner, start = {}) {
  try {
    const counters = runner?.__caracalPathStats;
    if (start.at) sample.start = { ...start, ...(Number.isSafeInteger(counters?.firstAt) && { first: Math.max(0, Math.round((counters.firstAt - start.at) / 100) / 10) }) };
    if (!counters) return;
    const paths = {};
    for (const key of ["plans", "rejected", "lost", "stalls", "fallbacks", "recovered"]) {
      const count = counters[key];
      if (!Number.isSafeInteger(count) || count < 0) return;
      paths[key] = count;
    }
    const seconds = (value) => (Number.isFinite(value) && value >= 0 && value < 100000 ? Math.round(value * 10) / 10 : null);
    const usual = (list) => (Array.isArray(list) && list.length >= 3 ? seconds(list.slice().sort((a, b) => a - b)[list.length >> 1]) : null);
    const { route, trips, planned, took } = counters, times = runner.__caracalTravelTimes;
    if (route) paths.route = { to: String(route.to).slice(0, 40), maps: String(route.maps).slice(0, 160), reason: String(route.reason).slice(0, 40), slowest: String(route.slowest).slice(0, 20),
      seconds: seconds(route.seconds), team: seconds(route.team), took: seconds(route.took), x: Math.round(route.x) || 0, y: Math.round(route.y) || 0,
      asked: seconds(route.asked), miss: seconds(route.miss), ...(route.shortcut && { shortcut: String(route.shortcut).slice(0, 60) }), ...(route.planner && { planner: String(route.planner).slice(0, 20) }),
      ...(route.took != null && { town: seconds(route.town), door: seconds(route.door), wait: seconds(route.wait) }) };
    if (trips > 0) Object.assign(paths, { trips, planned: seconds(planned / trips), took: seconds(took / trips) });
    if (times) Object.assign(paths, { town: usual(times.town), door: usual(times.door) });
    for (const key of ["arrival", "crossed"]) {
      const event = counters[key];
      if (event && Number.isSafeInteger(event.at)) paths[key] = { at: event.at, map: String(event.map).slice(0,40), seconds: seconds(event.seconds),
        ...(key === "arrival" ? { x: Math.round(event.x), y: Math.round(event.y) } : { from: String(event.from).slice(0,40) }) };
    }
    if (Array.isArray(counters.history)) paths.history = counters.history.slice(0,3).map(h => ({ at: Number(h.at),
      from: String(h.from).slice(0,40), map: String(h.map).slice(0,40), reason: String(h.reason).slice(0,60) }));
    if (runner.trioRouteWait && Date.now() - runner.trioRouteWait.at < 2000) paths.hold = runner.trioRouteWait.reason;
    else if (runner.packHold?.since && !runner.packHold.cleared) paths.hold = "Regrouping outside " + String(runner.selectedMonster || "pack").slice(0,32);
    sample.paths = paths;
  } catch (_) {}
}

/**
 * Suppresses spurious empty-queue deferred warnings for game_response places
 * that the upstream Adventure Land client resolves via socket listeners
 * (secondhands, town, and request_id-correlated interaction/mainframe calls)
 * instead of push_deferred().
 */
function installDeferredResponseGuards(game_context) {
  const ignoreEmpty = (name, data) => {
    const pending = game_context.deferreds && game_context.deferreds[name];
    if (pending && pending.length > 0) return false;
    if (name === "secondhands" || name === "town") return true;
    return !!(data && data.request_id && (name === "interaction" || name === "mainframe"));
  };
  const resolveDeferred = game_context.resolve_deferred;
  if (typeof resolveDeferred === "function") {
    game_context.resolve_deferred = function (name, data) {
      if (ignoreEmpty(name, data)) return;
      return resolveDeferred(name, data);
    };
  }
  const rejectDeferred = game_context.reject_deferred;
  if (typeof rejectDeferred === "function") {
    game_context.reject_deferred = function (name, data) {
      if (ignoreEmpty(name, data)) return;
      return rejectDeferred(name, data);
    };
  }
}

async function make_game(proc_args, reusedVisit = false) {
  const game_sources = game_files
    .get_game_files()
    .map((f) => game_files.locate_game_file(f, proc_args.version))
    .concat(["./html_vars.js"]);
  console.log("constructing game instance");
  console.debug("source files:\n%s", game_sources);
  const session = new AbortController();
  let spectatorTimer;
  const game_context = make_context(null, proc_args.storage_mode, session.signal);
  const closeWindow = game_context.close.bind(game_context);
  game_context.caracAL_character_type = proc_args.ctype || "";
  game_context.io = proc_args.pontyVisit ? (url, options) => io(url, { ...options, forceNew: true }) : io;
  game_context.bowser = {};
  const realm_address = /:\/\//.test(proc_args.realm_addr || "")
    ? proc_args.realm_addr
    : `https://${proc_args.realm_addr}`;
  game_context.Local = "";
  game_context.Dev = "";
  game_context.Prod = "true";
  game_context.Staging = "";
  game_context.is_tauri = "";
  game_context.music_volume = 100;
  game_context.sfx_volume = 100;
  game_context.close_buttons_enabled = true;
  game_context.proximity_guides = "1";
  game_context.last_deploy = "";
  game_context.update_notes_more = false;
  game_context.server_address = realm_address;
  game_context.server_path = proc_args.realm_path || "/socket.io/";
  game_context.server_addr = realm_address;
  game_context.server_port = proc_args.realm_port;
  await ev_files(game_sources, game_context);
  installDeferredResponseGuards(game_context);
  game_context.VERSION = "" + game_context.G.version;
  game_context.server_address = realm_address;
  game_context.server_path = proc_args.realm_path || "/socket.io/";
  game_context.server_addr = realm_address;
  game_context.server_port = proc_args.realm_port;
  game_context.user_id = proc_args.sess.split("-")[0];
  game_context.user_auth = proc_args.sess.split("-")[1];
  game_context.character_to_load = proc_args.cid;

  const extensions = {};

  extensions.log = LogUtils.log;
  extensions.storage_mode = proc_args.storage_mode || "caracal-native";
  extensions.shared_with_pi_client = extensions.storage_mode === "pi-shared-localstorage";

  extensions.deploy = function (char_name, realm, script_file, game_version) {
    if (session.signal.aborted) return;
    let recycleVisit = false;
    if (proc_args.pontyVisit && !char_name && realm) {
      const peakKiB = process.resourceUsage().maxRSS;
      recycleVisit = peakKiB >= 216 * 1024;
      console.info("Ponty worker peak KiB", peakKiB, "recycle", recycleVisit);
    }
    process.send({
      type: "deploy",
      ...(recycleVisit && { recycleVisit }),
      ...(char_name && { character: char_name }),
      ...(realm && { realm }),
      ...(script_file && { script: script_file }),
      ...(game_version && { version: game_version }),
    });
  };
  extensions.shutdown = function (char_name) {
    if (session.signal.aborted) return;
    process.send({
      type: "shutdown",
      character: char_name,
    });
  };
  extensions.map_enabled = function () {
    return proc_args.enable_map;
  };

  game_context.caracAL = extensions;
  game_context.CARACAL_TEAM = JSON.parse(process.env.CARACAL_TEAM || "null");

  const old_ng_logic = game_context.new_game_logic;
  game_context.new_game_logic = function () {
    if (session.signal.aborted) return;
    old_ng_logic();
    clearTimeout(reload_task);
    release_login_turn();
    vm.runInContext("pause()", game_context);

    const is_typescript =
      proc_args.typescript_file && proc_args.typescript_file.length > 0;
    const target_script = is_typescript
      ? "./TYPECODE.out/" + proc_args.typescript_file
      : "./CODE/" + proc_args.script_file;
    (async function () {
      const runner_context = await make_runner(
        game_context,
        target_script,
        proc_args.version,
        is_typescript,
        proc_args.storage_mode,
      );
      if (runner_context) extensions.runner = runner_context;
    })().catch(error => console.warn("runner construction failed:", error));
  };
  const old_dc = game_context.disconnect;
  game_context.disconnect = function () {
    if (session.signal.aborted) return;
    old_dc();
    release_login_turn();
    const crowded = String(game_context.disconnect_reason || "").startsWith("Too many loose connections");
    setTimeout(() => extensions.deploy(), crowded ? 1000 + Math.random() * 2000 : 0);
  };
  const old_api = game_context.api_call;
  game_context.api_call = function (method, args, r_args) {
    if (method == "servers_and_characters") {
      console.debug("filtered s&c call");
      return Promise.resolve({ success: true });
    }
    if (method == "load_code") {
      console.debug("filtered local load_code call");
      return Promise.resolve({ success: true });
    }
    return old_api(method, args, r_args);
  };
  game_context.get_code_file = getLocalCodeFile;
  game_context.get_code_function = function (f_name) {
    return (extensions.runner && extensions.runner[f_name]) || function () {};
  };

  vm.runInContext(
    `
  (function() {
    const old_add_log = add_log;
    const routine = /^[\\d,.]+ gold$| killed an? /;
    add_log = function(msg, col) {
      old_add_log(msg,col);
      for(let [msg, col] of game_logs) {
        if (!routine.test(msg)) caracAL.log.info({col:col, type:"game_logs"}, msg);
      }
      game_logs = [];
    }
  })();
  `,
    game_context,
  );
  vm.runInContext(
    'show_json = function(json) {caracAL.log.warn({data:json, type:"AL", func:"show_json"});}',
    game_context,
  );
  process.send({ type: "initialized" });
  const storedAsked = new Map();
  /** Resolves true once the coordinator has a value with this mark in its storage file, false when it does not answer. */
  function storedOnDisk(key, mark) {
    if (process.connected === false) return Promise.resolve(false);
    return new Promise((resolve) => {
      const id = `${Date.now()}:${storedAsked.size}:${mark}`, answer = (ok) => { clearTimeout(timer); storedAsked.delete(id); resolve(ok); }, timer = setTimeout(answer, 3500, false);
      storedAsked.set(id, answer);
      process.send({ type: "pi_stored", id, key: String(key), mark: String(mark) }, () => {});
    });
  }
  function gameMessage(m) {
    switch (m.type) {
      case "pi_stored":
        storedAsked.get(m.id)?.(m.ok === true);
        break;
      case "clear_chests":
        void require("./last-chests").clearChests(game_context, (left) => { if (process.connected !== false) process.send({ type: "pi_chests", left }, () => {}); });
        break;
      case "ponty_hop": {
        if (!proc_args.pontyVisit) return;
        try {
          if (!extensions.runner_lifecycle?.active() || !extensions.runner || !game_context.socket?.connected)
            throw new Error("No active Ponty session");
          const retiringRunner = extensions.runner;
          vm.runInContext('if (typeof on_destroy === "function") on_destroy()', retiringRunner);
          extensions.runner_lifecycle.dispose();
          session.abort();
          process.off("message", gameMessage);
          clearInterval(spectatorTimer);
          clearTimeout(reload_task);
          game_context.socket.removeAllListeners();
          game_context.socket.disconnect();
          closeWindow();
          releaseGameData(game_context.G);
          retiringRunner.G = null;
          game_context.G = null;
          console.info("Ponty cleanup", process.listenerCount("message"), "listeners, RSS MiB", Math.round(process.memoryUsage().rss / 1048576));
          setImmediate(startPontyVisit, { ...proc_args, realm_addr: m.realm_addr,
            realm_port: m.realm_port, realm_path: m.realm_path });
        } catch (error) {
          console.warn("Ponty cleanup failed", error);
          process.exit(1);
        }
        break;
      }
      case "siblings_and_acc":
        extensions.siblings = m.siblings;
        game_context.handle_information([m.account]);
        break;
      case "receive_cm":
        game_context.call_code_function("trigger_character_event", "cm", {
          name: m.name,
          message: m.data,
          caracAL: true,
        });
        break;
      case "send_cm":
        game_context.send_code_message(m.to, m.data);
        break;
    }
  }
  process.on("message", gameMessage);
  game_context.caracalNative = { records: true, log: (kind, at, category, message, level) => {
    if (process.connected !== false) process.send({ type: "pi_log", kind: String(kind), line: { at: Number(at), category: String(category), message: String(message), level: String(level) } }, () => {});
  }, ponty: (entry) => {
    if (process.connected !== false) process.send({ type: "pi_ponty", entry }, () => {});
  }, craft: (outcome) => {
    if (process.connected === false) return false;
    process.send({ type: "pi_craft", outcome }, () => {});
    return true;
  }, stored: storedOnDisk };
  await await_login_turn();
  vm.runInContext("the_game()", game_context);
  game_context.socket?.once("start", release_login_turn);
  const warmStart = performance.now(), start = { at: 0, visit: Boolean(proc_args.pontyVisit) };
  if (warmPathfinder(game_context.G, game_context._localStorage, proc_args.cname)) {
    start.scenery = Math.round(performance.now() - warmStart);
    console.info("ALPathfinder ready with scenery in " + Math.round(performance.now() - warmStart) + " ms");
  }
  if (reusedVisit) void collectRetiredVisit();
  const reload_timeout = 14;
  const reload_task = setTimeout(
    function () {
      console.warn(
        `game not loaded after ${reload_timeout} seconds, reloading`,
      );
      extensions.deploy();
    },
    reload_timeout * 1000 + 100,
  );
  console.log("game instance constructed");
  try {
    const { readBossTimers } = require("./boss-timers");
    const frameInterval = 125;
    const nearbyInterval = 500;
    let nearbyAt = 0, nearbyMap = "", nearbyInstance;
    const latency = require("./character-latency").characterLatency(frameInterval, performance.now());
    let nextTimersAt = 0;
    const changes = { gear: true, bank: true };
    const gearChange = require("./live-gear").gearWatch(changes);
    const { pickNearby } = require("./nearby-pick");
    const { goldEvent } = require("./GoldLedger");
    const ledgerWatch = require("./ledger-watch")(game_context, (kind, data) => { if (process.connected !== false) process.send({ type: "pi_ledger", kind, data }, () => {}); });
    let bossShare;
    const chestsSeen = require("./chest-watch")();
    const telemetry = require("./telemetry-capture")(game_context);
    const bankChange = require("./live-gear").bankWatch(Date.now, changes);
    const records = require("./character-records")(game_context);
    game_context.caracalNative.hurry = records.hurry;
    let telemetryAt = 0;
    const spectatorEvents = [];
    const rollingDps = createRollingDps(), xpGained = createXpGained(), uptime = require("./attack-uptime")(), jobs = require("./job-time")();
    const healHits = [];
    let totalHealDone = 0;
    const rollingHps = (nowMs) => {
      const cutoff = nowMs - 10000;
      while (healHits.length && healHits[0].at < cutoff) healHits.shift();
      const sum = healHits.reduce((s, h) => s + h.amount, 0);
      return Math.round((sum / 10) * 10) / 10;
    };
    let spectatorSocketBound = false;
    const scalarCx = (raw) => {
      if (!raw || typeof raw !== "object") return null;
      const out = {};
      for (const [k, v] of Object.entries(raw)) {
        if (typeof v === "string" && v.length <= 48 && /^[a-z_]+$/i.test(k)) out[k] = v;
      }
      return Object.keys(out).length ? out : null;
    };
    const num = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
    const bindSpectatorSocket = () => {
      if (spectatorSocketBound || !game_context.socket || typeof game_context.socket.on !== "function") return;
      spectatorSocketBound = true;
      game_context.socket.on("disconnect", latency.reset);
      game_context.socket.on("start", () => { changes.gear = changes.bank = true; });
      game_context.socket.on("player", data => {
        if (data?.items || data?.slots) changes.gear = true;
        if (data?.bank || data?.user) changes.bank = true;
      });
      game_context.socket.on("skill_timeout", (data) => uptime.timeout(data));
      game_context.socket.on("drop", (data) => chestsSeen.drop(data));
      for (const [kind, count] of [["hit", telemetry.hit], ["drop", telemetry.drop], ["kill_credit", telemetry.kill], ["chest_opened", telemetry.chest]]) {
        game_context.socket.on(kind, (data) => { try { count(data); } catch (_) {} });
      }
      game_context.socket.on("chest_opened", (data) => chestsSeen.opened(data));
      game_context.socket.on("disappearing_text", (data) => chestsSeen.floated(data, game_context.character?.id));
      for (const [kind, count] of [["kill_credit", ledgerWatch.kill], ["game_response", ledgerWatch.response], ["game_response", telemetry.fate], ["game_log", telemetry.fate]]) {
        game_context.socket.on(kind, (data) => { try { count(data); } catch (_) {} });
      }
      ["game_response", "ui", "chest_opened", "game_log", "action"].forEach((kind) => game_context.socket.on(kind, (data) => {
        try {
          const entry = goldEvent(kind, data, game_context);
          if (entry && process.connected !== false) process.send({ type: "pi_gold", entry }, () => {});
        } catch (_) {}
      }));
      game_context.socket.on("game_log", (data) => { try { ledgerWatch.log(data); } catch (_) {} });
      game_context.socket.on("ping_ack", () => {
        const samples = game_context.pings;
        if (samples?.length && game_context.character) latency.reply(samples[samples.length - 1]);
      });
      game_context.socket.on("hit", (d) => {
        try {
          if (!d || typeof d !== "object") return;
          rollingDps(Date.now(), game_context.character?.name, d);
          if (d.hid && d.hid === game_context.character?.name && typeof d.heal === "number" && Number.isFinite(d.heal) && d.heal > 0) {
            healHits.push({ at: Date.now(), amount: d.heal });
            totalHealDone += d.heal;
          }
          spectatorEvents.push({
            at: Date.now(),
            hid: d.hid ? String(d.hid) : "",
            id: d.id ? String(d.id) : "",
            damage: typeof d.damage === "number" && Number.isFinite(d.damage) ? Math.round(d.damage) : 0,
            heal: typeof d.heal === "number" && Number.isFinite(d.heal) ? Math.round(d.heal) : 0,
            crit: Boolean(d.crit),
            miss: Boolean(d.miss),
            projectile: d.projectile ? String(d.projectile).slice(0, 32) : "",
            source: d.source ? String(d.source).slice(0, 32) : "",
          });
          if (spectatorEvents.length > 32) spectatorEvents.splice(0, spectatorEvents.length - 32);
        } catch (_) {}
      });
    };
    spectatorTimer = setInterval(() => {
      try {
        if (process.connected === false) return;
        bindSpectatorSocket();
        const sample = latency.tick();
        if (sample) {
          sample.rssMiB = Math.round(process.memoryUsage.rss() / 1048576);
          start.at ||= game_context.character?.name ? Date.now() : 0;
          reportPathfinding(sample, extensions.runner, start);
        }
        const ch = game_context.character;
        if (!ch || !ch.name) {
          if (sample) process.send({ type: "pi_latency", latency: { ...sample, loading: true } }, () => {});
          return;
        }
        if (Date.now() >= nextTimersAt) {
          nextTimersAt = Date.now() + 5000;
          try {
            process.send({ type: "pi_boss_timers", report: readBossTimers(game_context) }, () => {});
          } catch (_) { }
        }
        ledgerWatch.look();
        (ch.ctype === "merchant" ? jobs : uptime).look(game_context);
        const self = {
          name: String(ch.name),
          bossShare,
          effects: spectatorEffects(ch.s, game_context.G?.conditions) || [],
          attack: num(ch.attack), armor: num(ch.armor), resistance: num(ch.resistance),
          frequency: num(ch.frequency), range: num(ch.range),
          holidaySeason: Boolean(game_context.S?.holidayseason),
          dps10s: rollingDps(Date.now()),
          hps10s: rollingHps(Date.now()),
          healTotal: Math.round(totalHealDone),
          uptime: ch.ctype === "merchant" ? undefined : uptime.read() || undefined,
          damageTotal: Math.round(rollingDps.dealt),
          xpTotal: Math.round(xpGained(ch)),
          holidaySpiritMs: Math.max(0, num(ch.s?.holidayspirit?.ms) || 0),
          ctype: ch.ctype ? String(ch.ctype) : "",
          skin: ch.skin ? String(ch.skin) : "",
          cx: scalarCx(ch.cx),
          map: ch.map ? String(ch.map) : "",
          x: num(ch.real_x !== undefined ? ch.real_x : ch.x) ?? 0,
          y: num(ch.real_y !== undefined ? ch.real_y : ch.y) ?? 0,
          goingX: ch.moving ? num(ch.going_x) : null,
          goingY: ch.moving ? num(ch.going_y) : null,
          moving: Boolean(ch.moving),
          speed: num(ch.speed) ?? 0,
          hp: num(ch.hp) ?? 0,
          maxHp: num(ch.max_hp) ?? 1,
          mp: num(ch.mp) ?? 0,
          maxMp: num(ch.max_mp) ?? 1,
          level: num(ch.level) ?? 1,
          party: ch.party ? String(ch.party) : "",
          target: ch.target ? String(ch.target) : "",
          ping: num(ch.ping),
          rip: Boolean(ch.rip),
        };
        const nearbyDue = Date.now() - nearbyAt >= nearbyInterval - 5 || nearbyMap !== self.map || nearbyInstance !== ch.in;
        if (nearbyDue) { nearbyAt = Date.now(); nearbyMap = self.map; nearbyInstance = ch.in; }
        const ents = nearbyDue ? [] : undefined;
        for (const e of nearbyDue ? pickNearby(game_context) : []) {
          const kind = e.type === "character" ? "player" : "monster";
          ents.push([
            String(e.id), kind, num(e.real_x !== undefined ? e.real_x : e.x) ?? 0, num(e.real_y !== undefined ? e.real_y : e.y) ?? 0,
            num(e.hp) ?? 0, num(e.max_hp) ?? 0, num(e.speed) ?? 0, String(e.name || e.mtype || ""), String(e.mtype || ""),
            String(e.ctype || ""), String(e.skin || ""), kind === "player" ? scalarCx(e.cx) : null,
            kind === "player" && e.party ? String(e.party) : "", num(e.level),
            kind === "player" ? (num(e.mp) ?? 0) : 0, kind === "player" ? (num(e.max_mp) ?? 0) : 0,
            String(e.target || ""), kind === "player" || e.target || ch.target === e.id
              ? spectatorEffects(e.s, game_context.G?.conditions) : undefined,
            Boolean(e.npc), Boolean(e.dead || e.rip), Boolean(e.moving),
            e.moving ? num(e.going_x) : null, e.moving ? num(e.going_y) : null
          ]);
        }
        const events = spectatorEvents.splice(0, spectatorEvents.length);
        const totalsDue = Date.now() - telemetryAt >= 1000;
        if (totalsDue) {
          telemetryAt = Date.now();
          bossShare = ledgerWatch.standing();
        }
        let craftHold;
        if (totalsDue && typeof game_context.activeCraftDeferral === "function") {
          try {
            const held = game_context.activeCraftDeferral();
            craftHold = held && typeof held === "object"
              ? { kind: String(held.kind || "").slice(0, 24), name: String(held.name || "").slice(0, 64),
                level: Number.isFinite(held.level) ? held.level : null, reason: String(held.reason || "").slice(0, 120) }
              : null;
          } catch (_) { craftHold = null; }
        }
        process.send({
          type: "pi_spectator_frame",
          latency: sample,
          gear: gearChange(ch, game_context.G),
          totals: totalsDue ? { ...telemetry.report(), time: (ch.ctype === "merchant" ? jobs : uptime).totals() } : undefined,
          craftHold,
          bank: bankChange(ch, game_context.G),
          records: records.report(),
          frame: { at: Date.now(), self, entityRows: ents, events, chests: chestsSeen.list(self.map), xp: chestsSeen.xp() },
        }, () => {});
      } catch (_) {}
    }, frameInterval).unref();
  } catch (_) {}
  return game_context;
}
/** Collect closed windows while the next socket handshake is in flight. */
async function collectRetiredVisit() {
  try {
    const sample = await require("./ponty-visit").collectVisit();
    if (sample) console.info("Ponty collection", sample.ms, "ms, freed MiB", sample.freedMiB,
      "heap MiB", sample.heapMiB, "contexts", sample.contexts);
  } catch (error) {
    console.warn("Ponty collection skipped", error);
  }
}

async function startPontyVisit(args) {
  try { await make_game(args, true); }
  catch (error) {
    console.warn("Ponty restart failed", error);
    process.exit(1);
  }
}

process.once("disconnect", () => process.exit(0));
process.on("message", async (msg) => {
  if (msg.type == "process_args") {
    const { cname, clid } = msg.arguments;
    console.debug(
      "starting character thread with arguments: %O",
      { cname: msg.arguments.cname, clid: msg.arguments.clid,
        version: msg.arguments.version, ctype: msg.arguments.ctype,
        script_file: msg.arguments.script_file, storage_mode: msg.arguments.storage_mode },
    );
    const new_log = LogUtils.log.child({ cname, clid });
    LogUtils.log = new_log;
    await make_game(msg.arguments);
  }
});

if (process.env.NODE_COMPILE_CACHE) require("node:module").flushCompileCache?.();
process.send({
  type: "process_ready",
});

/** Shared by the sender and recipient in their respective game contexts. */
function manualGear() {
  const protectedItem = x => !x || x.l || x.locked || x.b || x.bound || x.acl;
  const signature = x => JSON.stringify([x.name, Number(x.level || 0), Number(x.q || 1), x.stat_type, x.p, x.rid, x.data, x.ps]);
  const matches = (x, it) => !protectedItem(x) && !protectedItem(it) && signature(x) === signature(it);
  const label = x => [x.name + "+" + (x.level || 0), x.stat_type, x.p, x.rid, x.ps && JSON.stringify(x.ps), x.data && JSON.stringify(x.data)].filter(Boolean).join(" ");
  const check = result => {
    if (result === false || result?.failure || result?.ok === false || result?.success === false || result?.failed || result?.error || result?.reason)
      throw new Error(String(result?.reason || result?.error || "operation refused"));
  };
  const unique = (it, before = []) => {
    const slots = [];
    character.items.forEach((x, i) => { if (!before[i] && matches(x, it)) slots.push(i); });
    if (slots.length !== 1) throw new Error("expected one unlocked copy, found " + slots.length);
    return slots[0];
  };
  const wear = async (idx, it) => {
    const slot = it.targetSlot;
    if (!matches(character.items[idx], it)) throw new Error("bag slot changed");
    const prev = character.slots[slot];
    if (prev && (protectedItem(prev) || matches(prev, it))) throw new Error("protected or identical item equipped");
    const before = character.items.map(Boolean);
    before[idx] = false;
    check(await equip(idx, slot));
    await new Promise(resolve => setTimeout(resolve, 350));
    if (!matches(character.slots[slot], it)) throw new Error("equip unconfirmed");
    return { prev, before };
  };
  return { matches, label, check, unique, wear };
}
