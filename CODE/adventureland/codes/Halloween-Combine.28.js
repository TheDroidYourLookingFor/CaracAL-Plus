(function () {
  const EVENT_ITEMS = {
    skullamulet: 3,
    spookyamulet: 3,
    jacko: 3,
    lantern: 3,
    bfangamulet: 3,
    phelmet: 7,
    broom: 7,
    daggerofthedead: 7, bowofthedead: 7, spearofthedead: 7, swordofthedead: 7,
    staffofthedead: 7, maceofthedead: 7, pmaceofthedead: 7,
  };

  const AUTO_DETECT = true;
  const AUTO_NAME_MATCH = /pumpkin|lantern|jack.?o|skull|spook|of the dead/i;
  const AUTO_MAX_UPGRADE = 7;
  const AUTO_MAX_COMPOUND = 3;
  const FIRE_MAX_UPGRADE = 7;
  const FIRE_EXTRA_WEAPONS = [];
  const FIRE_LUCK_MIN_SAMPLES = 15;
  const FIRE_LUCK_Z_LOCK = 3;
  const FIRE_STATS_KEY = "fire_upgrader_stats_v2_" + character.name;
  const oldFireStats = (() => { try { return get(FIRE_STATS_KEY) || {}; } catch (e) { return {}; } })();
  let fireSlotStats = oldFireStats.bySlot || {};
  const FIRE_PREFS_KEY = "event_upgrader_fire_prefs_v1_" + character.name;
  let firePrefs = (() => { try { return Object.assign({ slotMode: "calibration" }, get(FIRE_PREFS_KEY) || {}); } catch (e) { return { slotMode: "calibration" }; } })();
  function saveFirePrefs() { try { set(FIRE_PREFS_KEY, firePrefs); } catch (e) { } }
  function isFireId(id) { const d = G.items[id]; return !!(d && d.upgrade && ((d.type === "weapon" && /fire/i.test(id)) || FIRE_EXTRA_WEAPONS.includes(id))); }
  function addFireTargets() {
    let count = 0;
    for (const id of Object.keys(G.items)) if (isFireId(id) && !TARGETS[id]) {
      if (addTarget(id, FIRE_MAX_UPGRADE)) count++;
    }
    saveTargets(); return count;
  }
  function recordFireSlot(slot, level, ok) {
    const d = fireSlotStats[slot] || (fireSlotStats[slot] = { a: 0, s: 0, f: 0, lv: {} });
    d.a++; if (ok) d.s++; else d.f++;
    const v = d.lv[level] || (d.lv[level] = { a: 0, s: 0 });
    v.a++; if (ok) v.s++;
    try { set("event_upgrader_fire_slots_v1_" + character.name, fireSlotStats); } catch (e) { }
  }
  try { fireSlotStats = get("event_upgrader_fire_slots_v1_" + character.name) || fireSlotStats; } catch (e) { }
  function rankedFireSlots() {
    const global = Object.values(fireSlotStats).reduce((a, d) => ({ a: a.a + (d.a || 0), s: a.s + (d.s || 0) }), { a: 0, s: 0 });
    const fallback = global.a ? global.s / global.a : 0.5;
    return [...Array(character.items.length).keys()].map(slot => {
      const d = fireSlotStats[slot] || { a: 0, s: 0, lv: {} };
      let exp = 0, variance = 0;
      for (const [level, v] of Object.entries(d.lv || {})) {
        const stats = S.byLevel.upgrade[level];
        const rate = stats && stats.a >= 3 ? stats.s / stats.a : fallback;
        exp += v.a * rate; variance += v.a * rate * (1 - rate);
      }
      return { slot, a: d.a || 0, z: variance ? ((d.s || 0) - exp) / Math.sqrt(variance) : 0 };
    });
  }
  const CALIBRATION_KEY = String(character.name).replace(/[^A-Za-z0-9_-]/g, "_") +
    ".LuckySlotCalibration.lucky_slot_calibration_rolls_v2";
  let calibrationInfo = { available: 0, best: null, samples: 0 };
  function rankedCalibratedSlots() {
    let data = null;
    try {
      const raw = window.localStorage.getItem(CALIBRATION_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { }
    if (!data || typeof data !== "object") {
      calibrationInfo = { available: 0, best: null, samples: 0 }; return [];
    }
    const scores = Object.entries(data).filter(([slot, d]) =>
      /^\d+$/.test(slot) && Number(slot) < character.items.length && d &&
      Number(d.total) >= FIRE_LUCK_MIN_SAMPLES).map(([slot, d]) => {
        const total = Number(d.total), high = Math.min(total, Number(d.high) || 0);
        const score = (high + 1) / (total + 2);
        return { slot: Number(slot), high, total, score };
      }).sort((a, b) => b.score - a.score || b.total - a.total || a.slot - b.slot);
    calibrationInfo = {
      available: scores.length, best: scores[0] || null,
      samples: scores.reduce((n, d) => n + d.total, 0)
    };
    return scores;
  }
  function chooseFireSlot() {
    if (firePrefs.slotMode === "off") return null;
    if (firePrefs.slotMode === "calibration") {
      const calibrated = rankedCalibratedSlots();
      return calibrated.length ? calibrated[0].slot : null;
    }
    const slots = rankedFireSlots();
    if (!slots.length) return null;
    const best = slots.filter(s => s.a).sort((a, b) => b.z - a.z)[0];
    let mode = firePrefs.slotMode;
    if (mode === "auto") mode = (best && best.a >= 10 && best.z >= FIRE_LUCK_Z_LOCK) || slots.every(s => s.a >= FIRE_LUCK_MIN_SAMPLES) ? "exploit" : "explore";
    return mode === "exploit" ? (best ? best.slot : null) : slots.sort((a, b) => a.a - b.a)[0].slot;
  }

  const EXCLUDE = ["gphelmet"];

  const SKIP_RARE_FROM_ZERO = true;

  const MAX_REQUIRED_SCROLL_PRICE = 500000;

  const UPGRADE_MIN_SCROLL = { 5: 2 };
  const COMPOUND_MIN_SCROLL = {};

  const SCROLL_MIN = 1;
  const SCROLL_BUY = 10;
  const SCROLL_BUDGET = 5000000;
  const GOLD_WITHDRAW = 5000000;
  const KEEP_FREE = 3;
  const LOOP_MS = 300;

  const BOX_ITEMS = 120, BOX_LEVELS = 100, BOX_LOG = 90;

  /** HELPERS */
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  let running = true, stopReason = "", statusText = "Starting";
  function setStatus(m) { statusText = m; set_message(m); }
  function stop_event_upgrader(reason) { if (typeof archiveRun === "function") archiveRun(); running = false; stopReason = reason; setStatus("Stopped"); game_log("Event upgrader stopped: " + reason, "#ff6666"); renderGui(true); }

  const TARGETS = {};
  const SKIPPED = [];
  /** Scroll grade the game requires to go +0 -> +1 (2 = Rare scroll needed from the start) */
  function gradeAtZero(id) {
    const gr = G.items[id] && G.items[id].grades;
    let g = 0;
    if (Array.isArray(gr)) g = 0 >= gr[1] ? 2 : 0 >= gr[0] ? 1 : 0;
    try { g = Math.max(g, item_grade({ name: id, level: 0 })); } catch (e) { }
    return g;
  }
  const TARGETS_KEY = "event_upgrader_targets_v2_" + character.name;
  let savedTargets;
  try { savedTargets = get(TARGETS_KEY); } catch (e) { savedTargets = null; }
  function itemDefinition(id) {
    const def = G.items[id];
    if (!def) return null;
    const kind = def.upgrade ? "upgrade" : def.compound ? "compound" : null;
    return kind ? { kind, label: def.name || id } : null;
  }
  function addTarget(id, max) {
    const d = itemDefinition(id);
    if (!d) return false;
    TARGETS[id] = { ...d, max: Math.max(1, Math.min(99, Math.floor(Number(max) || 1))) };
    return true;
  }
  function saveTargets() {
    const values = {};
    for (const [id, t] of Object.entries(TARGETS)) values[id] = t.max;
    try { set(TARGETS_KEY, values); } catch (e) { }
  }
  (function buildTargets() {
    if (savedTargets && typeof savedTargets === "object" && !Array.isArray(savedTargets)) {
      for (const [id, max] of Object.entries(savedTargets)) addTarget(id, max);
    } else {
      for (const [id, max] of Object.entries(EVENT_ITEMS)) {
        if (EXCLUDE.includes(id) || (SKIP_RARE_FROM_ZERO && gradeAtZero(id) >= 2)) continue;
        addTarget(id, max);
      }
      if (AUTO_DETECT) {
        for (const [id, def] of Object.entries(G.items)) {
          if (!def || !def.name || TARGETS[id] || EXCLUDE.includes(id) || !AUTO_NAME_MATCH.test(def.name)) continue;
          if (SKIP_RARE_FROM_ZERO && gradeAtZero(id) >= 2) continue;
          addTarget(id, def.upgrade ? AUTO_MAX_UPGRADE : AUTO_MAX_COMPOUND);
        }
      }
      addFireTargets();
      saveTargets();
    }
    game_log("Upgrader targets: " + Object.keys(TARGETS).length + " selected", "#ff9900");
  })();

  const lvlOf = (it) => (it && it.level) || 0;
  const isEvent = (it) => !!(it && TARGETS[it.name] && !it.l);
  /** Price of the cheapest scroll the game allows for this item at its current level */
  function requiredScrollPrice(it) {
    const base = TARGETS[it.name].kind === "upgrade" ? "scroll" : "cscroll";
    const def = G.items[base + Math.max(0, item_grade(it))];
    return def ? (def.g || 0) : Infinity;
  }
  const tooExpensive = (it) => requiredScrollPrice(it) > MAX_REQUIRED_SCROLL_PRICE;
  const needsWork = (it) => isEvent(it) && lvlOf(it) < TARGETS[it.name].max && !tooExpensive(it) && !(SKIP_RARE_FROM_ZERO && lvlOf(it) === 0 && gradeAtZero(it.name) >= 2);

  function scrollFor(name, level, item) {
    const t = TARGETS[name];
    const base = t.kind === "upgrade" ? "scroll" : "cscroll";
    let grade = Math.max(0, item_grade(item || { name, level }));
    const map = t.kind === "upgrade" ? UPGRADE_MIN_SCROLL : COMPOUND_MIN_SCROLL;
    for (const l of Object.keys(map).map(Number)) if (level >= l) grade = Math.max(grade, map[l]);
    while (grade >= 0 && !G.items[base + grade]) grade--;
    return grade >= 0 ? base + grade : null;
  }

  function findInv(pred) { for (let i = 0; i < character.items.length; i++) if (pred(character.items[i], i)) return i; return -1; }
  function countItem(name) { return character.items.reduce((n, it) => n + (it && it.name === name ? (it.q || 1) : 0), 0); }
  function countAt(name, level) { return character.items.filter(it => it && it.name === name && lvlOf(it) === level).length; }

  /** Every job available in the inventory right now, lowest level first (batch order) */
  function inventoryJobs() {
    const jobs = [], groups = {};
    character.items.forEach((it, i) => {
      if (!needsWork(it)) return;
      if (TARGETS[it.name].kind === "upgrade") jobs.push({ kind: "upgrade", name: it.name, level: lvlOf(it), slots: [i] });
      else (groups[it.name + "|" + lvlOf(it)] = groups[it.name + "|" + lvlOf(it)] || []).push(i);
    });
    for (const [key, slots] of Object.entries(groups)) {
      const [name, level] = key.split("|");
      for (let k = 0; k + 3 <= slots.length; k += 3) jobs.push({ kind: "compound", name, level: +level, slots: slots.slice(k, k + 3) });
    }
    return jobs.sort((a, b) => a.level - b.level || a.slots[0] - b.slots[0]);
  }

  function nearNPC(id, range = 250) {
    const map = G.maps[character.map];
    const npc = map && map.npcs && map.npcs.find(n => n.id === id && n.position);
    return !!npc && Math.hypot(character.x - npc.position[0], character.y - npc.position[1]) < range;
  }
  async function goUpgrade() { if (!nearNPC("newupgrade")) { setStatus("To upgrader"); await smart_move({ to: "upgrade" }); } }
  async function goBank() {
    if (!character.map.startsWith("bank")) { setStatus("To bank"); await smart_move({ to: "bank" }); }
    for (let i = 0; i < 20 && !bankData(); i++) await wait(250);
    await wait(300);
    return !!bankData();
  }
  /** Bank contents live on character.bank (newer clients) or character.user (older) */
  function bankData() {
    const c = character, pc = parent && parent.character;
    return c.bank || c.user || (pc && (pc.bank || pc.user)) || null;
  }
  function bankGoldNow() { const b = bankData(); return (b && (b.gold || 0)) || 0; }
  /** How many scrolls to buy: SCROLL_BUY, but never more than SCROLL_BUDGET gold worth (min 1) */
  function scrollQty(scroll) { const g = G.items[scroll].g || 1; return Math.max(1, Math.min(SCROLL_BUY, Math.floor(SCROLL_BUDGET / g))); }
  const bankPacks = () => { const b = bankData() || {}; return Object.keys(b).filter(k => k.startsWith("items") && Array.isArray(b[k])); };

  const STATS_KEY = "event_upgrader_stats_v1_" + character.name;
  function freshStats() {
    return {
      char: character.name, since: Date.now(), attempts: 0, success: 0, fail: 0, itemsLost: 0,
      byItem: {}, byLevel: { upgrade: {}, compound: {} }, scrollsUsed: {}, goldSpent: 0,
      bankTrips: 0, maxed: 0, history: [], streak: 0, bestStreak: 0, worstStreak: 0
    };
  }
  let S = (() => {
    let s = null;
    try { s = JSON.parse(window.localStorage.getItem(STATS_KEY) || "null"); } catch (e) { }
    if (!s) try { s = get(STATS_KEY); } catch (e) { }
    return s && s.byItem ? Object.assign(freshStats(), s) : freshStats();
  })();
  const SESSION = { start: Date.now(), attempts: 0, success: 0, fail: 0, goldSpent: 0 };
  const RUNS_KEY = "event_upgrader_runs_v1_" + character.name;
  function readRuns() {
    try {
      const v = JSON.parse(window.localStorage.getItem(RUNS_KEY) || "null");
      if (v && Array.isArray(v.runs)) return v;
    } catch (_) { }
    try { const v = get(RUNS_KEY); if (v && Array.isArray(v.runs)) return v; } catch (_) { }
    return { runs: [], active: null };
  }
  let runStore = readRuns();
  function persistRuns() {
    try { window.localStorage.setItem(RUNS_KEY, JSON.stringify(runStore)); } catch (_) { }
    try { set(RUNS_KEY, runStore); } catch (_) { }
  }
  function createRun() {
    const now = Date.now();
    return {
      id: now + "-" + Math.random().toString(36).slice(2, 7),
      start: now, end: null, attempts: 0, success: 0, fail: 0,
      goldSpent: 0, byItem: {}, byLevel: { upgrade: {}, compound: {} }, history: []
    };
  }
  function archiveRun() {
    if (!runStore.active) return;
    runStore.active.end = Date.now();
    runStore.runs.unshift(runStore.active);
    runStore.runs = runStore.runs.slice(0, 75);
    runStore.active = null;
    persistRuns();
  }
  if (runStore.active) archiveRun();
  runStore.active = createRun(); persistRuns();
  function saveStats() {
    try { set(STATS_KEY, S); } catch (e) { }
    try { window.localStorage.setItem(STATS_KEY, JSON.stringify(S)); } catch (e) { }
  }
  function resetStats() { S = freshStats(); saveStats(); renderGui(true); game_log("Cumulative upgrader stats reset; saved run history retained"); }
  function recordRunResult(job, ok, scroll) {
    const r = runStore.active; if (!r) return;
    const bump = (o, k) => {
      const d = o[k] || (o[k] = { a: 0, s: 0, f: 0 });
      d.a++; if (ok) d.s++; else d.f++;
    };
    r.attempts++; if (ok) r.success++; else r.fail++;
    bump(r.byItem, job.name); bump(r.byLevel[job.kind], job.level);
    r.history.push({ t: Date.now(), n: job.name, l: job.level, k: job.kind, ok, sc: scroll });
    if (r.history.length > 200) r.history.shift();
    persistRuns();
  }

  function recordResult(job, ok, scroll) {
    const bump = (o, k) => { const d = o[k] || (o[k] = { a: 0, s: 0, f: 0 }); d.a++; ok ? d.s++ : d.f++; };
    bump(S.byItem, job.name); bump(S.byLevel[job.kind], job.level);
    if (job.kind === "upgrade" && isFireId(job.name) && job.slots.length) recordFireSlot(job.slots[0], job.level, ok);
    S.attempts++; SESSION.attempts++;
    if (ok) SESSION.success++; else SESSION.fail++;
    recordRunResult(job, ok, scroll);
    S.scrollsUsed[scroll] = (S.scrollsUsed[scroll] || 0) + 1;
    if (ok) {
      S.success++; S.streak = S.streak > 0 ? S.streak + 1 : 1; S.bestStreak = Math.max(S.bestStreak, S.streak);
      if (TARGETS[job.name] && job.level + 1 >= TARGETS[job.name].max) S.maxed++;
    } else {
      S.fail++; S.itemsLost += job.kind === "compound" ? 3 : 1;
      S.streak = S.streak < 0 ? S.streak - 1 : -1; S.worstStreak = Math.max(S.worstStreak, -S.streak);
    }
    S.history.push({ t: Date.now(), n: job.name, k: job.kind, l: job.level, ok, sc: scroll });
    if (S.history.length > 200) S.history.shift();
    saveStats(); renderGui();
  }

  /** BANK */
  async function bankGetGold(needed) {
    if (!(await goBank()) || !running) return false;
    const inBank = bankGoldNow();
    const amount = Math.min(inBank, Math.max(GOLD_WITHDRAW, needed - character.gold));
    if (amount <= 0 || character.gold + amount < needed) {
      stop_event_upgrader(`not enough gold (bank shows ${to_pretty_num(inBank)}, need ${to_pretty_num(needed)})`); return false;
    }
    bank_withdraw(amount); await wait(500);
    S.bankTrips++; saveStats();
    game_log("Withdrew " + to_pretty_num(amount) + " gold");
    return true;
  }

  /** Drop off every event item, then pull out the next batch of work (lowest levels first) */
  async function bankRefill() {
    if (!(await goBank()) || !running) return false;
    setStatus("Banking selected items");
    for (let i = 0; running && i < character.items.length; i++) if (isEvent(character.items[i])) { bank_store(i); await wait(250); }
    await wait(500);

    const found = [];
    for (const pack of bankPacks()) bankData()[pack].forEach((it, s) => {
      if (needsWork(it)) found.push({ pack, slot: s, name: it.name, level: lvlOf(it), kind: TARGETS[it.name].kind });
    });

    const groups = {};
    for (const f of found) (groups[f.name + "|" + f.level] = groups[f.name + "|" + f.level] || []).push(f);
    const units = [];
    for (const list of Object.values(groups)) {
      if (list[0].kind === "upgrade") list.forEach(f => units.push({ level: f.level, items: [f] }));
      else for (let k = 0; k + 3 <= list.length; k += 3) units.push({ level: list[0].level, items: list.slice(k, k + 3) });
    }
    units.sort((a, b) => a.level - b.level);

    let pulled = 0;
    for (const u of units) {
      if (!running) break;
      if (character.esize - u.items.length < KEEP_FREE) break;
      for (const f of u.items) { if (!running) break; bank_retrieve(f.pack, f.slot); pulled++; await wait(300); }
    }
    S.bankTrips++; saveStats();
    game_log("Pulled " + pulled + " event item(s) from the bank");
    return running && pulled > 0;
  }

  let mainActive = false;
  function startUpgrader() {
    if (running) return;
    if (!runStore.active) { runStore.active = createRun(); persistRuns(); }
    SESSION.start = Date.now(); SESSION.attempts = 0; SESSION.success = 0; SESSION.fail = 0; SESSION.goldSpent = 0;
    running = true; stopReason = ""; setStatus("Starting");
    if (!mainActive) main();
    renderGui(true);
  }
  async function main() {
    if (mainActive) return;
    mainActive = true;
    try {
      if (!Object.keys(TARGETS).length) { stop_event_upgrader("none of the configured items exist"); return; }
      game_log("Event upgrader started", "#ff9900");
      while (running) {
        try {
          if (character.rip) { await wait(1000); continue; }
          if (character.q && (character.q.upgrade || character.q.compound)) { await wait(LOOP_MS); continue; }

          let jobs = inventoryJobs();
          if (!jobs.length) {
            if (!(await bankRefill())) { stop_event_upgrader("nothing left to upgrade or combine"); break; }
            continue;
          }
          let job = jobs[0];
          const scroll = scrollFor(job.name, job.level, character.items[job.slots[0]]);
          if (!scroll) { stop_event_upgrader("no scroll for " + job.name); break; }

          if (countItem(scroll) < SCROLL_MIN) {
            const qty = scrollQty(scroll), cost = (G.items[scroll].g || 0) * qty;
            if (character.gold < cost) { if (!(await bankGetGold(cost))) break; continue; }
            if (character.esize < 1 && findInv(it => it && it.name === scroll) === -1) { stop_event_upgrader("inventory full"); break; }
            if (!running) break;
            await goUpgrade();
            if (!running) break;
            setStatus("Buying " + G.items[scroll].name);
            const g0 = character.gold;
            await buy(scroll, qty); await wait(300);
            const spent = Math.max(0, g0 - character.gold); S.goldSpent += spent; SESSION.goldSpent += spent;
            if (runStore.active) { runStore.active.goldSpent += spent; persistRuns(); } saveStats();
            continue;
          }

          if (!running) break;
          await goUpgrade();
          if (!running) break;
          job = inventoryJobs()[0]; if (!job) continue;
          if (job.kind === "upgrade" && (firePrefs.slotMode === "calibration" || isFireId(job.name))) {
            const wanted = chooseFireSlot();
            if (wanted != null && wanted !== job.slots[0] && wanted >= 0 && wanted < character.items.length &&
              !(character.items[wanted] && /^(?:c?scroll)[0-9]+$/.test(character.items[wanted].name))) {
              const beforeItem = character.items[job.slots[0]];
              swap(job.slots[0], wanted); await wait(400);
              if (!running) break;
              if (!character.items[wanted] || character.items[wanted].name !== beforeItem.name || lvlOf(character.items[wanted]) !== job.level) continue;
              job.slots = [wanted];
            }
          }
          const sc = scrollFor(job.name, job.level, character.items[job.slots[0]]);
          const sSlot = findInv(it => it && it.name === sc);
          if (sSlot === -1) continue;

          if (!running) break;
          const before = countAt(job.name, job.level + 1);
          const label = TARGETS[job.name] ? TARGETS[job.name].label : job.name;
          setStatus((job.kind === "upgrade" ? "Upgrade " : "Combine ") + label + " +" + job.level);
          let res = null;
          try {
            res = job.kind === "upgrade" ? await upgrade(job.slots[0], sSlot)
              : await compound(job.slots[0], job.slots[1], job.slots[2], sSlot);
          } catch (err) { res = err; }
          await wait(300);

          const ok = countAt(job.name, job.level + 1) > before;
          const lost = job.kind === "upgrade" ? !character.items[job.slots[0]] || character.items[job.slots[0]].name !== job.name
            : job.slots.every(s => !character.items[s] || character.items[s].name !== job.name || lvlOf(character.items[s]) !== job.level);
          if (ok || lost || (res && res.success === false)) {
            recordResult(job, ok, sc);
            game_log(`${label} +${job.level} ${job.kind === "compound" ? "x3 " : ""}${ok ? "-> +" + (job.level + 1) : "FAILED"}`, ok ? "#66ff66" : "#ff4444");
          }
        } catch (e) {
          game_log("Event upgrader: " + (e && (e.reason || e.message) || JSON.stringify(e)), "#ffaa00");
          await wait(1000);
        }
        await wait(LOOP_MS);
      }
    } finally { mainActive = false; }
  }

  const PD = parent.document;
  const GUI_ID = "eventupg-gui";
  const GUI_PREFS_KEY = "event_upgrader_gui_prefs";
  let guiPrefs = (() => { try { return get(GUI_PREFS_KEY) || {}; } catch (e) { return {}; } })();
  guiPrefs.folded = guiPrefs.folded || {};
  const saveGuiPrefs = () => { try { set(GUI_PREFS_KEY, guiPrefs); } catch (e) { } };
  let guiCollapsed = false, guiTimer = null, guiMouseDown = false;
  let optionsOpen = false;
  const htmlEscape = (v) => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const pct = (s, a) => a ? (100 * s / a).toFixed(1) + "%" : "-";
  const fmtGold = (g) => to_pretty_num(Math.round(g || 0));
  const rateColor = (r) => r >= 0.7 ? "#5fd35f" : r >= 0.45 ? "#e5c33b" : "#ff5a4a";

  function guiInit() {
    const old = PD.getElementById(GUI_ID); if (old) old.remove();
    const el = PD.createElement("div"); el.id = GUI_ID;
    el.style.cssText = "position:fixed;top:70px;left:16px;width:330px;z-index:99999;background:rgba(16,12,20,.94);" +
      "border:2px solid #8a4fd1;border-radius:6px;color:#e8e2f0;font:12px/1.4 monospace;box-shadow:0 4px 16px rgba(0,0,0,.6);" +
      "display:flex;flex-direction:column;max-height:calc(100vh - 20px);overflow:hidden;";
    if (guiPrefs.left != null) { el.style.left = guiPrefs.left + "px"; el.style.top = guiPrefs.top + "px"; }
    PD.body.appendChild(el);

    if (!PD.getElementById("eventupg-style")) {
      const st = PD.createElement("style"); st.id = "eventupg-style";
      st.textContent = `#${GUI_ID} .eu-scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#8a4fd1 #1c1424}
      #${GUI_ID} .eu-scroll::-webkit-scrollbar{width:7px} #${GUI_ID} .eu-scroll::-webkit-scrollbar-track{background:#1c1424}
      #${GUI_ID} .eu-scroll::-webkit-scrollbar-thumb{background:#8a4fd1;border-radius:4px}
      #${GUI_ID} .eu-box{background:rgba(0,0,0,.25);border:1px solid #33263f;border-radius:3px;padding:2px 4px}
      #${GUI_ID} [data-sec]{cursor:pointer} #${GUI_ID} [data-sec]:hover{color:#ffb070}`;
      PD.head.appendChild(st);
    }

    el.addEventListener("click", (ev) => {
      const act = ev.target.getAttribute && ev.target.getAttribute("data-act");
      if (act === "add-fire") { const count = addFireTargets(); game_log("Added " + count + " fire-weapon targets", "#ff9900"); renderGui(true); return; }
      if (act === "options") { optionsOpen = !optionsOpen; renderGui(true); return; }
      if (act === "add-target") {
        const id = ev.target.getAttribute("data-id");
        if (addTarget(id, G.items[id].compound ? AUTO_MAX_COMPOUND : AUTO_MAX_UPGRADE)) {
          saveTargets(); renderGui(true);
        }
        return;
      }
      if (act === "remove-target") {
        delete TARGETS[ev.target.getAttribute("data-id")];
        saveTargets(); renderGui(true); return;
      }
      if (act === "start") { startUpgrader(); return; }
      if (act === "collapse") { guiCollapsed = !guiCollapsed; renderGui(true); }
      if (act === "reset") resetStats();
      if (act === "stop") stop_event_upgrader("stopped from panel");
      const sec = ev.target.closest && ev.target.closest("[data-sec]");
      if (sec) { const k = sec.getAttribute("data-sec"); guiPrefs.folded[k] = !guiPrefs.folded[k]; saveGuiPrefs(); renderGui(true); }
    });

    el.addEventListener("change", (ev) => {
      const input = ev.target;
      if (input.id === "eu-fire-mode") { firePrefs.slotMode = input.value; saveFirePrefs(); renderGui(true); return; }
      if (input.getAttribute("data-max")) {
        const id = input.getAttribute("data-max");
        if (TARGETS[id]) { TARGETS[id].max = Math.max(1, Math.min(99, Math.floor(Number(input.value) || 1))); saveTargets(); }
        renderGui(true);
      }
    });
    el.addEventListener("input", (ev) => {
      if (ev.target.id !== "eu-search") return;
      const q = ev.target.value.trim().toLowerCase();
      el.querySelectorAll("[data-candidate]").forEach(n => {
        n.style.display = n.getAttribute("data-candidate").includes(q) ? "flex" : "none";
      });
    });

    let drag = null;
    el.addEventListener("mousedown", (ev) => {
      guiMouseDown = true;
      if (!ev.target.closest || !ev.target.closest("[data-drag]") || ev.target.getAttribute("data-act")) return;
      const r = el.getBoundingClientRect(); drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }; ev.preventDefault();
    });
    PD.addEventListener("mousemove", el._mm = (ev) => {
      if (!drag) return;
      const W = PD.documentElement.clientWidth, H = PD.documentElement.clientHeight;
      const x = Math.min(Math.max(0, ev.clientX - drag.dx), W - el.offsetWidth), y = Math.min(Math.max(0, ev.clientY - drag.dy), H - 40);
      el.style.left = x + "px"; el.style.top = y + "px"; el.style.maxHeight = (H - y - 10) + "px";
    });
    PD.addEventListener("mouseup", el._mu = () => {
      if (drag) { const r = el.getBoundingClientRect(); guiPrefs.left = Math.round(r.left); guiPrefs.top = Math.round(r.top); saveGuiPrefs(); }
      drag = null;
      guiMouseDown = false;
    });

    guiTimer = setInterval(() => renderGui(), 1000);
    renderGui(true);
  }

  function setHtml(el, html) {
    const pos = {};
    el.querySelectorAll("[data-scroll]").forEach(n => { pos[n.getAttribute("data-scroll")] = n.scrollTop; });
    el.innerHTML = html;
    el.querySelectorAll("[data-scroll]").forEach(n => { const k = n.getAttribute("data-scroll"); if (pos[k] != null) n.scrollTop = pos[k]; });
  }

  function renderGui(force) {
    const el = PD.getElementById(GUI_ID); if (!el || (guiMouseDown && !force)) return;
    if (!force && optionsOpen && el.contains(PD.activeElement) && PD.activeElement.matches("input")) return;
    const btn = (act, label, color) => `<span data-act="${act}" style="cursor:pointer;padding:0 6px;margin-left:4px;border:1px solid ${color};border-radius:3px;color:${color}">${label}</span>`;
    const title = (key, label) => `<div data-sec="${key}" style="color:#c99bff;margin-bottom:2px;display:flex"><span style="flex:1">${label}</span><span style="color:#776">${guiPrefs.folded[key] ? "▸" : "▾"}</span></div>`;
    const folded = (key) => !!guiPrefs.folded[key];
    const box = (key, h, inner) => `<div class="eu-scroll eu-box" data-scroll="${key}" style="max-height:${h}px">${inner}</div>`;
    const row = (k, v) => `<div style="display:flex"><span style="flex:1;color:#a39ab0">${k}</span><span>${v}</span></div>`;
    const sect = (inner) => `<div style="padding:4px 8px;border-top:1px solid #33263f">${inner}</div>`;
    const bar = (r) => `<span style="flex:1;height:8px;background:#33263f;border-radius:2px;overflow:hidden;margin:0 4px"><span style="display:block;height:100%;width:${(r * 100).toFixed(0)}%;background:${rateColor(r)}"></span></span>`;

    let html = `<div data-drag style="cursor:move;padding:6px 8px;background:#2a1640;border-bottom:1px solid #8a4fd1;display:flex;align-items:center">
      <b style="color:#ff9a3d;flex:1">🎃 Event + Fire Upgrader</b>${btn("options", optionsOpen ? "Stats" : "Options", "#c99bff")}${btn(running ? "stop" : "start", running ? "Stop" : "Start", running ? "#ff7a6a" : "#5fd35f")}${btn("reset", "Reset", "#aaa")}${btn("collapse", guiCollapsed ? "+" : "−", "#aaa")}</div>
    <div style="padding:4px 8px;color:${running ? "#5fd35f" : "#ff5a4a"}">● ${running ? statusText : "Stopped: " + stopReason}</div>`;
    if (guiCollapsed) { setHtml(el, html); return; }
    if (optionsOpen) {
      const selected = Object.entries(TARGETS).sort((a, b) => a[1].label.localeCompare(b[1].label));
      const selectedRows = selected.map(([id, t]) => `<div style="display:flex;align-items:center;gap:5px;padding:3px 0;border-bottom:1px solid #30253a">
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis" title="${htmlEscape(id)}">${htmlEscape(t.label)} <small style="color:#9987aa">(${t.kind === "compound" ? "C" : "U"})</small></span>
        <label>+<input data-max="${htmlEscape(id)}" type="number" min="1" max="99" value="${t.max}" style="width:42px;background:#20182b;color:#fff;border:1px solid #765a91;border-radius:3px;padding:2px"></label>
        ${btn("remove-target", "✕", "#ff7a6a").replace("data-act=", `data-id="${htmlEscape(id)}" data-act=`)}</div>`).join("");
      const candidates = Object.entries(G.items).filter(([id, d]) => itemDefinition(id) && !TARGETS[id])
        .sort((a, b) => (a[1].name || a[0]).localeCompare(b[1].name || b[0]));
      const candidateRows = candidates.map(([id, d]) => `<div data-candidate="${htmlEscape(((d.name || id) + " " + id).toLowerCase())}" style="display:flex;align-items:center;gap:4px;padding:3px 0;border-bottom:1px solid #30253a">
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis" title="${htmlEscape(id)}">${htmlEscape(d.name || id)}</span>
        <small style="color:#9987aa">${d.compound ? "C" : "U"}</small>
        ${btn("add-target", "+ Add", "#5fd35f").replace("data-act=", `data-id="${htmlEscape(id)}" data-act=`)}</div>`).join("");
      html += `<div class="eu-scroll" data-scroll="options" style="flex:1;min-height:0;padding:8px">
        <div style="color:#c99bff;font-weight:bold;margin-bottom:3px">Upgrade list (${selected.length})</div>
        <div style="display:flex;align-items:center;gap:6px;margin:5px 0">${btn("add-fire", "+ Add All Fire Weapons", "#ff9a3d")}</div>
        <div style="font-size:10px;color:#a39ab0;margin-bottom:6px">Fire weapons default to +${FIRE_MAX_UPGRADE}, can be changed individually, and use the same bank/scroll/stop controls.</div>
        <label style="display:flex;align-items:center;gap:5px;margin-bottom:8px">Fire slot strategy:
          <select id="eu-fire-mode" style="background:#20182b;color:#fff;border:1px solid #765a91">${["calibration", "off", "auto", "explore", "exploit"].map(v => `<option value="${v}" ${firePrefs.slotMode === v ? "selected" : ""}>${v}</option>`).join("")}</select>
        </label>
        <div style="font-size:10px;color:#a39ab0;margin-bottom:6px">Calibration mode reads LuckySlotCalibrationLive's saved q_data slot rolls (minimum ${FIRE_LUCK_MIN_SAMPLES} per slot). Higher observed high-roll rate is not guaranteed to improve upgrade success. No data = no slot move.</div>
        <div style="color:#a39ab0;margin-bottom:5px">Set each item's final target level. Changes save automatically.</div>
        <div class="eu-scroll eu-box" data-scroll="selected" style="max-height:210px">${selectedRows || '<span style="color:#9987aa">No items selected. Add one below.</span>'}</div>
        <div style="color:#c99bff;font-weight:bold;margin:10px 0 4px">Add items</div>
        <input id="eu-search" placeholder="Search all upgradeable items..." style="width:100%;box-sizing:border-box;padding:5px;color:#fff;background:#20182b;border:1px solid #765a91;border-radius:3px;margin-bottom:4px">
        <div class="eu-scroll eu-box" data-scroll="candidates" style="max-height:220px">${candidateRows || 'All items added'}</div>
        <div style="font-size:10px;color:#9987aa;margin-top:8px">U = upgrade, C = compound (3 items). Existing scroll-cost and rare-scroll safety limits still apply. Only listed items are processed.</div>
      </div>`;
      setHtml(el, html); return;
    }
    html += `<div class="eu-scroll" data-scroll="body" style="flex:1;min-height:0">`;

    rankedCalibratedSlots();
    html += sect(title("runs", "Saved runs (" + (runStore.runs.length + (runStore.active ? 1 : 0)) + ")") +
      (folded("runs") ? "" : box("runs", 125,
        (runStore.active ? [runStore.active] : []).concat(runStore.runs).slice(0, 15).map(r =>
          `<div style="padding:2px 0;border-bottom:1px solid #30253a">${new Date(r.start).toLocaleString()} ${r.end ? "✓" : "●"} · ${r.success}/${r.attempts} (${pct(r.success, r.attempts)}) · ${fmtGold(r.goldSpent)} gold</div>`
        ).join("") || "No runs")));
    const c = calibrationInfo.best;
    html += sect(title("calibration", "Lucky slot calibration") + (folded("calibration") ? "" :
      `<div>Mode: ${firePrefs.slotMode} · Qualified slots: ${calibrationInfo.available}</div>` +
      (c ? `<div>Top slot: ${c.slot} · ${c.high}/${c.total} high rolls (${pct(c.high, c.total)})</div>` :
        `<div style="color:#ffaa55">No qualified saved calibration data found for this character.</div>`) +
      `<div style="color:#9987aa;font-size:10px">Empirical roll ranking only; not a proven higher upgrade success rate.</div>`));
    const overall = S.attempts ? S.success / S.attempts : 0;
    const recent = S.history.slice(-20), recentRate = recent.length ? recent.filter(h => h.ok).length / recent.length : 0;
    const trend = recent.length < 5 ? "" : recentRate > overall + 0.05 ? `<span style="color:#5fd35f">▲</span>` : recentRate < overall - 0.05 ? `<span style="color:#ff5a4a">▼</span>` : `<span style="color:#aaa">▬</span>`;
    const streak = S.streak > 0 ? `<span style="color:#5fd35f">${S.streak} wins</span>` : S.streak < 0 ? `<span style="color:#ff5a4a">${-S.streak} fails</span>` : "-";
    const hrs = (Date.now() - SESSION.start) / 3600000;
    html += sect(title("overview", "Overview") + (folded("overview") ? "" : `
    <div style="display:flex;gap:6px;text-align:center;margin-bottom:4px">
      <div style="flex:1;background:#1f2a1f;border-radius:4px;padding:3px"><div style="font-size:16px;color:#5fd35f">${S.success}</div>success</div>
      <div style="flex:1;background:#2a1c1c;border-radius:4px;padding:3px"><div style="font-size:16px;color:#ff5a4a">${S.fail}</div>failed</div>
      <div style="flex:1;background:#221e28;border-radius:4px;padding:3px"><div style="font-size:16px;color:${rateColor(overall)}">${pct(S.success, S.attempts)}</div>rate</div></div>
    ${row("Last 20 rate", `<span style="color:${rateColor(recentRate)}">${recent.length ? (recentRate * 100).toFixed(0) + "%" : "-"}</span> ${trend}`)}
    ${row("Current streak", streak)}
    ${row("Best win / worst fail streak", `${S.bestStreak} / ${S.worstStreak}`)}
    ${row("Items reached max", S.maxed)}
    ${row("Items destroyed", S.itemsLost)}
    ${row("Session attempts / hr", hrs > 0.01 ? (SESSION.attempts / hrs).toFixed(0) : "-")}`));

    const jobs = inventoryJobs();
    const queue = {};
    jobs.forEach(j => { const k = `${TARGETS[j.name].label} +${j.level}`; queue[k] = (queue[k] || 0) + 1; });
    const qRows = Object.entries(queue).map(([k, n]) => `<div style="display:flex"><span style="flex:1">${k}</span><span style="color:#a39ab0">${n} job${n > 1 ? "s" : ""}</span></div>`).join("") || `<div style="color:#776">nothing in inventory - next bank trip refills</div>`;
    html += sect(title("queue", jobs.length ? `Current batch: +${jobs[0].level} → +${jobs[0].level + 1}` : "Current batch") +
      (folded("queue") ? "" : box("queue", BOX_LEVELS, qRows)));

    const items = Object.entries(S.byItem).sort((a, b) => b[1].a - a[1].a);
    if (items.length) {
      let rows = "";
      for (const [id, d] of items) {
        const r = d.a ? d.s / d.a : 0, t = TARGETS[id];
        rows += `<div style="display:flex;align-items:center"><span style="width:118px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis" title="${id}">${t ? t.label : id}</span>
        <span style="width:26px;color:#5fd35f">${d.s}</span><span style="width:26px;color:#ff5a4a">${d.f}</span>${bar(r)}<span style="width:34px;text-align:right">${(r * 100).toFixed(0)}%</span></div>`;
      }
      html += sect(title("items", "By item") + (folded("items") ? "" : box("items", BOX_ITEMS, rows)));
    }

    for (const kind of ["upgrade", "compound"]) {
      const lv = Object.keys(S.byLevel[kind]).map(Number).sort((a, b) => a - b);
      if (!lv.length) continue;
      let rows = "";
      for (const l of lv) {
        const d = S.byLevel[kind][l], r = d.a ? d.s / d.a : 0;
        rows += `<div style="display:flex;align-items:center"><span style="width:52px">+${l}→${l + 1}</span><span style="width:30px;color:#5fd35f">${d.s}</span><span style="width:30px;color:#ff5a4a">${d.f}</span>${bar(r)}<span style="width:34px;text-align:right">${(r * 100).toFixed(0)}%</span></div>`;
      }
      html += sect(title("lv_" + kind, (kind === "upgrade" ? "Upgrade" : "Compound") + " by level") + (folded("lv_" + kind) ? "" : box("lv_" + kind, BOX_LEVELS, rows)));
    }

    const used = Object.entries(S.scrollsUsed).map(([k, v]) => `${k}:${v}`).join(" ") || "-";
    html += sect(title("econ", "Economy") + (folded("econ") ? "" : `
    ${row("Gold spent (all / session)", `${fmtGold(S.goldSpent)} / ${fmtGold(SESSION.goldSpent)}`)}
    ${row("Gold per success", S.success ? fmtGold(S.goldSpent / S.success) : "-")}
    ${row("Gold per maxed item", S.maxed ? fmtGold(S.goldSpent / S.maxed) : "-")}
    <div style="color:#a39ab0">Scrolls used</div><div style="word-break:break-all">${used}</div>
    ${row("Bank trips", S.bankTrips)}
    ${row("Gold on hand", fmtGold(character.gold))}`));

    const last = S.history.slice(-40);
    if (last.length) {
      const dots = `<div style="display:flex;flex-wrap:wrap;gap:2px;margin-bottom:4px">` + last.map(h =>
        `<span title="${h.n} +${h.l} (${h.sc})" style="width:10px;height:10px;border-radius:${h.k === "compound" ? "50%" : "2px"};background:${h.ok ? "#5fd35f" : "#ff5a4a"}"></span>`).join("") + `</div>`;
      const log = S.history.slice(-50).reverse().map(h => {
        const t = new Date(h.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const lbl = TARGETS[h.n] ? TARGETS[h.n].label : h.n;
        return `<div><span style="color:#776">${t}</span> ${lbl} +${h.l}${h.k === "compound" ? " ×3" : ""} <span style="color:${h.ok ? "#5fd35f" : "#ff5a4a"}">${h.ok ? "✔ +" + (h.l + 1) : "✖"}</span></div>`;
      }).join("");
      html += sect(title("hist", `Last ${last.length} attempts <span style="color:#776">(■ upgrade ● compound)</span>`) + (folded("hist") ? "" : dots + box("log", BOX_LOG, log)));
    }

    html += `<div style="padding:3px 8px;color:#665;font-size:10px;border-top:1px solid #33263f">${character.name} · since ${new Date(S.since).toLocaleString()} · click a title to fold</div></div>`;
    setHtml(el, html);
  }

  function cleanup() {
    running = false; archiveRun(); saveStats();
    if (guiTimer) clearInterval(guiTimer);
    const el = PD.getElementById(GUI_ID);
    if (el) { PD.removeEventListener("mousemove", el._mm); PD.removeEventListener("mouseup", el._mu); el.remove(); }
  }

  window.__alCleanups = window.__alCleanups || {};
  if (window.__alCleanups.event) { try { window.__alCleanups.event(); } catch (e) { } }
  window.__alCleanups.event = cleanup;
  window.on_destroy = function () { for (const f of Object.values(window.__alCleanups || {})) { try { f(); } catch (e) { } } window.__alCleanups = {}; };
  window.stop_event_upgrader = stop_event_upgrader;

  guiInit();
  main();
})();