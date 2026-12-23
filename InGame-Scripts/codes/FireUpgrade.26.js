const MAX_LEVEL      = 7;
const SCROLL_MIN     = 1;
const SCROLL_BUY     = 10;
const GOLD_WITHDRAW  = 2000000;
const KEEP_FREE      = 2;
const STORE_MAXED    = true;
const LOOP_MS        = 300;

const MIN_SCROLL_AT_LEVEL = { 5: 2 };

const LUCK_MODE        = "auto";
const LUCK_SLOTS       = null;
const LUCK_MIN_SAMPLES = 15;
const LUCK_Z_LOCK      = 3;
const LUCK_FORCE_SLOT  = null;

const EXTRA_WEAPONS  = [];

/** HELPERS */
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let running = true;
let stopReason = "";
function stop_upgrader(reason) { running = false; stopReason = reason; setStatus("Upgrader stopped"); game_log("Upgrader stopped: " + reason, "#ff6666"); renderGui(); }

function isFireWeapon(item) {
  if (!item) return false;
  const def = G.items[item.name];
  if (!def || !def.upgrade) return false;
  if (EXTRA_WEAPONS.includes(item.name)) return true;
  return def.type === "weapon" && /fire/i.test(item.name);
}

function needsUpgrade(item) {
  return isFireWeapon(item) && !item.l && (item.level || 0) < MAX_LEVEL;
}

function scrollFor(item) {
  const level = item.level || 0;
  let grade = Math.max(0, item_grade(item));
  for (const lvl of Object.keys(MIN_SCROLL_AT_LEVEL).map(Number)) {
    if (level >= lvl) grade = Math.max(grade, MIN_SCROLL_AT_LEVEL[lvl]);
  }
  const name = "scroll" + grade;
  return G.items[name] ? name : null;
}

function findInv(pred) {
  for (let i = 0; i < character.items.length; i++) if (pred(character.items[i], i)) return i;
  return -1;
}

function countItem(name) {
  return character.items.reduce((n, it) => n + (it && it.name === name ? (it.q || 1) : 0), 0);
}

function nearNPC(id, range = 250) {
  const map = G.maps[character.map];
  if (!map || !map.npcs) return false;
  const npc = map.npcs.find(n => n.id === id && n.position);
  return !!npc && Math.hypot(character.x - npc.position[0], character.y - npc.position[1]) < range;
}

async function goUpgrade() {
  if (nearNPC("newupgrade")) return;
  setStatus("To upgrader");
  await smart_move({ to: "upgrade" });
}

async function goBank() {
  if (character.map !== "bank" && !character.map.startsWith("bank")) {
    setStatus("To bank");
    await smart_move({ to: "bank" });
  }
  for (let i = 0; i < 20 && !character.bank; i++) await wait(250);
  return !!character.bank;
}

function bankPacks() {
  return Object.keys(character.bank || {}).filter(k => k.startsWith("items") && Array.isArray(character.bank[k]));
}

/** BANK */
async function bankGetGold(needed) {
  if (!(await goBank())) return false;
  const bankGold = character.bank.gold || 0;
  const amount = Math.min(bankGold, Math.max(GOLD_WITHDRAW, needed - character.gold));
  if (amount <= 0 || character.gold + amount < needed) { stop_upgrader("not enough gold in bank"); return false; }
  bank_withdraw(amount);
  await wait(500);
  S.goldWithdrawn += amount; S.bankTrips++; saveStats();
  game_log("Withdrew " + to_pretty_num(amount) + " gold");
  return true;
}

async function bankSwapWeapons() {
  if (!(await goBank())) return false;

  if (STORE_MAXED) {
    for (let i = 0; i < character.items.length; i++) {
      const it = character.items[i];
      if (isFireWeapon(it) && !it.l && (it.level || 0) >= MAX_LEVEL) { bank_store(i); S.stored++; await wait(250); }
    }
  }

  let pulled = 0;
  for (const pack of bankPacks()) {
    const items = character.bank[pack];
    for (let s = 0; s < items.length; s++) {
      if (character.esize <= KEEP_FREE) break;
      if (needsUpgrade(items[s])) { bank_retrieve(pack, s); pulled++; await wait(300); }
    }
  }
  S.bankTrips++; S.retrieved += pulled; saveStats();
  game_log("Retrieved " + pulled + " fire weapon(s) from bank");
  return pulled > 0;
}

const STATS_KEY = "fire_upgrader_stats_v2_" + character.name;
const MAX_RUNS  = 100;
function freshStats() {
  return { char: character.name, since: Date.now(), attempts: 0, success: 0, fail: 0, byLevel: {}, byItem: {},
           bySlot: {}, runs: [], scrollsUsed: {}, scrollsBought: {}, goldSpent: 0, goldWithdrawn: 0, maxed: 0,
           stored: 0, retrieved: 0, bankTrips: 0, history: [], streak: 0, bestStreak: 0, worstStreak: 0 };
}
let S = (() => { try { const s = get(STATS_KEY); return s && s.byLevel ? Object.assign(freshStats(), s) : freshStats(); } catch (e) { return freshStats(); } })();
let RUN = null;
function startRun() {
  RUN = { id: (S.runs.length ? S.runs[S.runs.length - 1].id : 0) + 1, start: Date.now(), end: Date.now(),
          attempts: 0, success: 0, fail: 0, bySlot: {}, byLevel: {} };
  S.runs.push(RUN);
  if (S.runs.length > MAX_RUNS) S.runs.shift();
}
startRun();
const SESSION = { start: Date.now(), attempts: 0, success: 0, goldSpent: 0 };
let statusText = "Starting";

function saveStats() { try { set(STATS_KEY, S); } catch (e) {} }
function resetStats() { S = freshStats(); startRun(); saveStats(); renderGui(); game_log("Upgrader stats reset for " + character.name); }
function setStatus(m) { statusText = m; set_message(m); }

/**
 * Lucky slot math
 * Each slot is scored against the expected success rate for the levels it was used at,
 * so a slot isn't "lucky" just because it happened to get more low-level attempts.
 */
function levelRate(l) {
  const d = S.byLevel[l];
  if (d && d.a >= 3) return d.s / d.a;
  return S.attempts ? S.success / S.attempts : 0.5;
}
function slotLuck(slot) {
  const d = S.bySlot[slot];
  if (!d || !d.a) return { slot, a: 0, s: 0, rate: 0, luck: 0, z: 0 };
  let exp = 0, vari = 0;
  for (const [l, v] of Object.entries(d.lv)) { const p = levelRate(l); exp += v.a * p; vari += v.a * p * (1 - p); }
  const luck = d.s - exp;
  return { slot, a: d.a, s: d.s, rate: d.s / d.a, luck, z: vari > 0 ? luck / Math.sqrt(vari) : 0 };
}
function candidateSlots() { return (LUCK_SLOTS || [...Array(character.items.length).keys()]).filter(s => s < character.items.length); }
function rankedSlots() { return candidateSlots().map(slotLuck).filter(x => x.a > 0).sort((a, b) => b.z - a.z); }
function bestSlot() { const r = rankedSlots(); return r.length ? r[0].slot : null; }
function luckPhase() {
  if (LUCK_FORCE_SLOT != null) return "forced";
  if (LUCK_MODE !== "auto") return LUCK_MODE;
  const top = rankedSlots()[0];
  if (top && top.a >= 10 && top.z >= LUCK_Z_LOCK) return "exploit";
  return candidateSlots().every(s => ((S.bySlot[s] && S.bySlot[s].a) || 0) >= LUCK_MIN_SAMPLES) ? "exploit" : "explore";
}
function chooseSlot() {
  const ph = luckPhase();
  if (ph === "off") return null;
  if (ph === "forced") return LUCK_FORCE_SLOT;
  if (ph === "exploit") return bestSlot();
  let pick = null, min = Infinity;
  for (const s of candidateSlots()) { const a = (S.bySlot[s] && S.bySlot[s].a) || 0; if (a < min) { min = a; pick = s; } }
  return pick;
}
/** Type lucky_report() in the console for the full table */
function lucky_report() {
  const rows = rankedSlots().map(x => ({ slot: x.slot, attempts: x.a, success: x.s, rate: (x.rate * 100).toFixed(1) + "%",
                                         vsExpected: (x.luck >= 0 ? "+" : "") + x.luck.toFixed(2), z: x.z.toFixed(2) }));
  console.table(rows); return rows;
}

function bump(obj, key, lvl, ok) {
  const d = obj[key] || (obj[key] = { a: 0, s: 0, f: 0, lv: {} });
  d.a++; ok ? d.s++ : d.f++;
  if (lvl != null) { const v = d.lv[lvl] || (d.lv[lvl] = { a: 0, s: 0 }); v.a++; if (ok) v.s++; }
}

function recordResult(name, lvl, ok, scroll, slot) {
  bump(S.bySlot, slot, lvl, ok);
  bump(RUN.bySlot, slot, lvl, ok);
  bump(RUN.byLevel, lvl, null, ok);
  RUN.attempts++; ok ? RUN.success++ : RUN.fail++; RUN.end = Date.now();
  S.attempts++; SESSION.attempts++;
  const L = S.byLevel[lvl] || (S.byLevel[lvl] = { a: 0, s: 0, f: 0 });
  const I = S.byItem[name] || (S.byItem[name] = { a: 0, s: 0, f: 0 });
  L.a++; I.a++;
  S.scrollsUsed[scroll] = (S.scrollsUsed[scroll] || 0) + 1;
  if (ok) {
    S.success++; SESSION.success++; L.s++; I.s++;
    S.streak = S.streak > 0 ? S.streak + 1 : 1;
    S.bestStreak = Math.max(S.bestStreak, S.streak);
    if (lvl + 1 >= MAX_LEVEL) S.maxed++;
  } else {
    S.fail++; L.f++; I.f++;
    S.streak = S.streak < 0 ? S.streak - 1 : -1;
    S.worstStreak = Math.max(S.worstStreak, -S.streak);
  }
  S.history.push({ t: Date.now(), n: name, l: lvl, ok, sc: scroll, slot });
  if (S.history.length > 200) S.history.shift();
  saveStats(); renderGui();
}

function recordBuy(scroll, qty, gold) {
  if (qty > 0) S.scrollsBought[scroll] = (S.scrollsBought[scroll] || 0) + qty;
  S.goldSpent += gold; SESSION.goldSpent += gold;
  saveStats(); renderGui();
}

const PD = parent.document;
const GUI_ID = "fireupg-gui";
let guiCollapsed = false, guiTimer = null;

const pct = (s, a) => a ? (100 * s / a).toFixed(1) + "%" : "-";
const fmtGold = (g) => to_pretty_num(Math.round(g || 0));
function fmtTime(ms) { const m = Math.floor(ms / 60000), h = Math.floor(m / 60); return h ? h + "h " + (m % 60) + "m" : m + "m"; }
function rateColor(r) { return r >= 0.7 ? "#5fd35f" : r >= 0.45 ? "#e5c33b" : "#ff5a4a"; }

function guiInit() {
  const old = PD.getElementById(GUI_ID); if (old) old.remove();
  const el = PD.createElement("div");
  el.id = GUI_ID;
  el.style.cssText = "position:fixed;top:70px;right:16px;width:320px;z-index:99999;background:rgba(18,14,12,.94);" +
    "border:2px solid #c25a26;border-radius:6px;color:#e8e2da;font:12px/1.4 monospace;box-shadow:0 4px 16px rgba(0,0,0,.6);";
  PD.body.appendChild(el);

  el.addEventListener("click", (ev) => {
    const act = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-act");
    if (act === "collapse") { guiCollapsed = !guiCollapsed; renderGui(); }
    if (act === "reset") resetStats();
    if (act === "stop") stop_upgrader("stopped from panel");
  });

  let drag = null;
  el.addEventListener("mousedown", (ev) => {
    if (!ev.target.closest || !ev.target.closest("[data-drag]") || ev.target.getAttribute("data-act")) return;
    const r = el.getBoundingClientRect();
    drag = { dx: ev.clientX - r.left, dy: ev.clientY - r.top };
    ev.preventDefault();
  });
  PD.addEventListener("mousemove", el._mm = (ev) => {
    if (!drag) return;
    el.style.left = (ev.clientX - drag.dx) + "px"; el.style.top = (ev.clientY - drag.dy) + "px"; el.style.right = "auto";
  });
  PD.addEventListener("mouseup", el._mu = () => { drag = null; });

  guiTimer = setInterval(renderGui, 1000);
  renderGui();
}

function renderGui() {
  const el = PD.getElementById(GUI_ID); if (!el) return;
  const btn = (act, label, color) => `<span data-act="${act}" style="cursor:pointer;padding:0 6px;margin-left:4px;border:1px solid ${color};border-radius:3px;color:${color}">${label}</span>`;
  const statusColor = running ? "#5fd35f" : "#ff5a4a";

  let html = `<div data-drag style="cursor:move;padding:6px 8px;background:#3a1a0c;border-bottom:1px solid #c25a26;display:flex;align-items:center">
      <b style="color:#ff8a3d;flex:1">🔥 Fire Upgrader</b>${btn("stop", "Stop", "#ff7a6a")}${btn("reset", "Reset", "#aaa")}${btn("collapse", guiCollapsed ? "+" : "−", "#aaa")}
    </div>`;

  const statusLine = running ? statusText : "Stopped: " + stopReason;
  html += `<div style="padding:4px 8px;color:${statusColor}">● ${statusLine}</div>`;
  if (guiCollapsed) { el.innerHTML = html; return; }

  const overall = S.attempts ? S.success / S.attempts : 0;
  const recent = S.history.slice(-20);
  const recentRate = recent.length ? recent.filter(h => h.ok).length / recent.length : 0;
  const trend = recent.length < 5 || !S.attempts ? "" :
    recentRate > overall + 0.05 ? `<span style="color:#5fd35f">▲</span>` :
    recentRate < overall - 0.05 ? `<span style="color:#ff5a4a">▼</span>` : `<span style="color:#aaa">▬</span>`;
  const sessHrs = (Date.now() - SESSION.start) / 3600000;
  const streakTxt = S.streak > 0 ? `<span style="color:#5fd35f">${S.streak} wins</span>` :
                    S.streak < 0 ? `<span style="color:#ff5a4a">${-S.streak} fails</span>` : "-";
  const toDo = character.items.filter(needsUpgrade).length;

  const row = (k, v) => `<div style="display:flex"><span style="flex:1;color:#a89b8e">${k}</span><span>${v}</span></div>`;
  html += `<div style="padding:4px 8px;border-top:1px solid #3a2a20">
    <div style="display:flex;gap:6px;text-align:center;margin-bottom:4px">
      <div style="flex:1;background:#1f2a1f;border-radius:4px;padding:3px"><div style="font-size:16px;color:#5fd35f">${S.success}</div>success</div>
      <div style="flex:1;background:#2a1c1c;border-radius:4px;padding:3px"><div style="font-size:16px;color:#ff5a4a">${S.fail}</div>failed</div>
      <div style="flex:1;background:#262220;border-radius:4px;padding:3px"><div style="font-size:16px;color:${rateColor(overall)}">${pct(S.success, S.attempts)}</div>rate</div>
    </div>
    ${row("Last 20 rate", `<span style="color:${rateColor(recentRate)}">${recent.length ? (recentRate * 100).toFixed(0) + "%" : "-"}</span> ${trend}`)}
    ${row("Current streak", streakTxt)}
    ${row("Best win / worst fail streak", `${S.bestStreak} / ${S.worstStreak}`)}
    ${row("Reached +" + MAX_LEVEL, S.maxed)}
    ${row("Left to upgrade (inv)", toDo)}
    ${row("Session attempts / hr", sessHrs > 0.01 ? (SESSION.attempts / sessHrs).toFixed(0) : "-")}
  </div>`;

  const levels = Object.keys(S.byLevel).map(Number).sort((a, b) => a - b);
  if (levels.length) {
    html += `<div style="padding:4px 8px;border-top:1px solid #3a2a20"><div style="color:#ff8a3d;margin-bottom:2px">By level</div>
      <div style="display:flex;color:#a89b8e"><span style="width:48px">lvl</span><span style="width:30px">✔</span><span style="width:30px">✖</span><span style="flex:1">rate</span></div>`;
    for (const l of levels) {
      const d = S.byLevel[l], r = d.a ? d.s / d.a : 0;
      html += `<div style="display:flex;align-items:center">
        <span style="width:48px">+${l}→${l + 1}</span><span style="width:30px;color:#5fd35f">${d.s}</span><span style="width:30px;color:#ff5a4a">${d.f}</span>
        <span style="flex:1;display:flex;align-items:center;gap:4px">
          <span style="flex:1;height:8px;background:#3a2a20;border-radius:2px;overflow:hidden"><span style="display:block;height:100%;width:${(r * 100).toFixed(0)}%;background:${rateColor(r)}"></span></span>
          <span style="width:38px;text-align:right">${(r * 100).toFixed(0)}%</span></span></div>`;
    }
    html += `</div>`;
  }

  {
    const phase = luckPhase(), ranked = rankedSlots(), cands = candidateSlots();
    const tested = cands.filter(s => ((S.bySlot[s] && S.bySlot[s].a) || 0) >= LUCK_MIN_SAMPLES).length;
    const phaseColor = { explore: "#e5c33b", exploit: "#5fd35f", forced: "#6ab0ff", off: "#888" }[phase] || "#aaa";
    const next = chooseSlot();
    html += `<div style="padding:4px 8px;border-top:1px solid #3a2a20"><div style="color:#ff8a3d;margin-bottom:2px">Lucky slot · ${character.name}</div>
      ${row("Mode", `<span style="color:${phaseColor}">${phase}</span>${next != null ? " → slot " + next : ""}`)}
      ${row("Slots tested (≥" + LUCK_MIN_SAMPLES + ")", `${tested} / ${cands.length}`)}
      ${row("Run #" + RUN.id + " (this run)", `${RUN.success}✔ ${RUN.fail}✖ · ${pct(RUN.success, RUN.attempts)}`)}
      ${row("Runs saved", S.runs.length)}`;
    if (ranked.length) {
      const show = ranked.length > 6 ? ranked.slice(0, 4).concat([null], ranked.slice(-2)) : ranked;
      html += `<div style="display:flex;color:#a89b8e;margin-top:3px"><span style="width:40px">slot</span><span style="width:44px">tries</span><span style="width:48px">rate</span><span style="width:56px">vs exp</span><span style="flex:1;text-align:right">z</span></div>`;
      for (const x of show) {
        if (!x) { html += `<div style="color:#665;text-align:center">⋯</div>`; continue; }
        const c = x.z >= 2 ? "#5fd35f" : x.z <= -2 ? "#ff5a4a" : "#e8e2da";
        const star = x.slot === ranked[0].slot ? "★" : "";
        html += `<div style="display:flex;color:${c}"><span style="width:40px">${star}${x.slot}</span><span style="width:44px">${x.a}</span>
          <span style="width:48px">${(x.rate * 100).toFixed(0)}%</span><span style="width:56px">${x.luck >= 0 ? "+" : ""}${x.luck.toFixed(1)}</span>
          <span style="flex:1;text-align:right">${x.z.toFixed(2)}</span></div>`;
      }
      html += `<div style="color:#665;font-size:10px">vs exp = extra successes vs. average for those levels · z ≥ 2 is a strong signal</div>`;
    }
    html += `</div>`;
  }

  const scrollsUsed = Object.entries(S.scrollsUsed).map(([k, v]) => `${k.replace("scroll", "s")}:${v}`).join("  ") || "-";
  html += `<div style="padding:4px 8px;border-top:1px solid #3a2a20"><div style="color:#ff8a3d;margin-bottom:2px">Economy</div>
    ${row("Gold spent (all / session)", `${fmtGold(S.goldSpent)} / ${fmtGold(SESSION.goldSpent)}`)}
    ${row("Gold per success", S.success ? fmtGold(S.goldSpent / S.success) : "-")}
    ${row("Gold per +" + MAX_LEVEL + " item", S.maxed ? fmtGold(S.goldSpent / S.maxed) : "-")}
    ${row("Scrolls used", scrollsUsed)}
    ${row("Bank: trips / pulled / stored", `${S.bankTrips} / ${S.retrieved} / ${S.stored}`)}
    ${row("Gold on hand", fmtGold(character.gold))}
  </div>`;

  const last = S.history.slice(-40);
  if (last.length) {
    html += `<div style="padding:4px 8px;border-top:1px solid #3a2a20"><div style="color:#ff8a3d;margin-bottom:3px">Last ${last.length} attempts</div>
      <div style="display:flex;flex-wrap:wrap;gap:2px">` +
      last.map(h => `<span title="${h.n} +${h.l} (${h.sc}) slot ${h.slot}" style="width:10px;height:10px;border-radius:2px;background:${h.ok ? "#5fd35f" : "#ff5a4a"};opacity:${0.45 + Math.min(h.l, 9) * 0.06}"></span>`).join("") +
      `</div><div style="margin-top:4px">` +
      S.history.slice(-5).reverse().map(h => {
        const t = new Date(h.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        return `<div><span style="color:#776">${t}</span> <span style="color:#998">s${h.slot}</span> ${h.n} +${h.l} <span style="color:${h.ok ? "#5fd35f" : "#ff5a4a"}">${h.ok ? "✔ +" + (h.l + 1) : "✖ destroyed"}</span></div>`;
      }).join("") + `</div></div>`;
  }

  html += `<div style="padding:3px 8px;color:#665;font-size:10px;border-top:1px solid #3a2a20">Tracking since ${new Date(S.since).toLocaleString()} · drag header to move</div>`;
  el.innerHTML = html;
}

/** Clean up the panel when the code is stopped / reloaded */
function on_destroy() {
  running = false;
  if (RUN) { RUN.end = Date.now(); saveStats(); }
  if (guiTimer) clearInterval(guiTimer);
  const el = PD.getElementById(GUI_ID);
  if (el) { PD.removeEventListener("mousemove", el._mm); PD.removeEventListener("mouseup", el._mu); el.remove(); }
}

/** MAIN LOOP */
async function main() {
  game_log("Fire weapon upgrader started (max +" + MAX_LEVEL + ")", "#ff9900");
  while (running) {
    try {
      if (character.rip) { await wait(1000); continue; }
      if (character.q && character.q.upgrade) { await wait(LOOP_MS); continue; }

      let slot = findInv(needsUpgrade);
      if (slot === -1) {
        if (!(await bankSwapWeapons())) { stop_upgrader("no more fire weapons to upgrade"); break; }
        continue;
      }

      const item = character.items[slot];
      const scroll = scrollFor(item);
      if (!scroll) { game_log("No scroll for " + item.name + " grade " + item_grade(item)); stop_upgrader("unknown grade"); break; }

      if (countItem(scroll) < SCROLL_MIN) {
        const cost = (G.items[scroll].g || 0) * SCROLL_BUY;
        if (character.gold < cost) {
          if (!(await bankGetGold(cost))) break;
          continue;
        }
        if (character.esize < 1 && findInv(it => it && it.name === scroll) === -1) { stop_upgrader("inventory full"); break; }
        await goUpgrade();
        setStatus("Buying " + scroll);
        const g0 = character.gold, q0 = countItem(scroll);
        await buy(scroll, SCROLL_BUY);
        await wait(300);
        recordBuy(scroll, countItem(scroll) - q0, Math.max(0, g0 - character.gold));
        continue;
      }

      await goUpgrade();
      slot = findInv(needsUpgrade);
      if (slot === -1) continue;

      const want = chooseSlot();
      if (want != null && want !== slot) {
        setStatus("Moving to slot " + want);
        const movingName = character.items[slot].name, movingLvl = character.items[slot].level || 0;
        swap(slot, want);
        await wait(400);
        const moved = character.items[want];
        if (!moved || moved.name !== movingName || (moved.level || 0) !== movingLvl) continue;
        slot = want;
      }
      const target = character.items[slot];
      const sSlot = findInv(it => it && it.name === scrollFor(target));
      if (sSlot === -1) continue;

      const name = target.name, lvl = target.level || 0, scrollName = character.items[sSlot].name;
      setStatus("+" + lvl + " " + name);
      let res = null;
      try { res = await upgrade(slot, sSlot); } catch (err) { res = err; }
      await wait(250);

      const after = character.items[slot];
      let ok = null;
      if (after && after.name === name && (after.level || 0) > lvl) ok = true;
      else if (!after || after.name !== name || (res && res.success === false)) ok = false;

      if (ok !== null) {
        recordResult(name, lvl, ok, scrollName, slot);
        if (ok) game_log(name + " +" + lvl + " -> +" + (lvl + 1), "#66ff66");
        else    game_log(name + " +" + lvl + " FAILED (destroyed)", "#ff4444");
      }
    } catch (e) {
      game_log("Upgrader: " + (e && (e.reason || e.message) || JSON.stringify(e)), "#ffaa00");
      await wait(1000);
    }
    await wait(LOOP_MS);
  }
}

guiInit();
main();