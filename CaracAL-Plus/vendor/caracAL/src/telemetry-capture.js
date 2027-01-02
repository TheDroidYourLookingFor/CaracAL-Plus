"use strict";

const WINDOW_MS = 1200000;
const CHEST_LIMIT = 1000;
const PAIR_MS = 1000;
const BLOW_MS = 12000;
const BLOW_LIMIT = 60;
const NAME = /^[A-Za-z0-9_-]{1,100}$/;
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);
const amount = (value) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Counts what one character does, straight from the messages of the game server: his damage, healing, experience, kill credits, gold and items.
 * It never touches the game. `totals` only grows until the process ends; the coordinator adds up the differences (farm-records.js).
 */
module.exports = function telemetryCapture(game, now = Date.now) {
  const totals = { damage: 0, base: 0, burn: 0, blast: 0, cleave: 0, damageReturn: 0, reflect: 0, heal: 0, manaSteal: 0, xp: 0, gold: 0, kills: 0, deaths: 0, chests: 0, largestGold: 0, mobs: {}, items: {} };
  const visit = now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  const chests = new Map();
  const dropped = new Map();
  let last = null, dead = false, blows = [], close = [], danger = null, wellAt = 0, loot = [], chestDrops = [], struck = null, fallen = null, died = [], pendingDrops = [], recentKills = [], lastHitAt = 0;
  const player = (id) => (id && id === game.character?.name ? game.character : id ? game.entities?.[id] : null);
  const fighter = (id) => { const who = player(id); return who === game.character || who?.type === "character" ? who : null; };
  const missing = (who, field) => (who ? Math.max(0, (who["max_" + field] || 0) - (who[field] || 0)) : 0);
  const validName = (name) => typeof name === "string" && NAME.test(name) && !UNSAFE.has(name);
  const add = (map, name, count) => { if (validName(name)) map[name] = (Object.hasOwn(map, name) ? map[name] : 0) + count; };

  /** Finds the closest monster near a dropped chest's coordinates as a fallback attribution hint. */
  function monsterHint(data) {
    if (typeof data?.x !== "number" || typeof data?.y !== "number") return null;
    let best = null, bestScore = Infinity;
    for (const entity of Object.values(game.entities || {})) {
      if (entity?.type !== "monster" || !validName(entity.mtype)) continue;
      if (data.map && entity.map && entity.map !== data.map) continue;
      const dist = Math.hypot((entity.x ?? entity.real_x ?? Infinity) - data.x, (entity.y ?? entity.real_y ?? Infinity) - data.y);
      if (dist > 50) continue;
      const score = (entity.hp <= 0 ? 0 : 100) + dist;
      if (score < bestScore) { bestScore = score; best = entity.mtype; }
    }
    return best;
  }

  /** Returns effective chest drop luck including active encouragement multipliers such as Lone Wolf. */
  function effectiveLuck(character) {
    const base = amount(character?.luckm) || 1;
    const total = amount(character?.encouragement?.totals?.luck);
    if (total >= 1) return base * total;
    let bonus = 1;
    const buffs = character?.s;
    if (buffs && typeof buffs === "object") {
      for (const key of ["encouragement_new", "encouragement_lonewolf", "encouragement_returning"]) {
        const mult = amount(buffs[key]?.luck_multiplier);
        if (mult > 1) bonus *= mult;
      }
    }
    return base * bonus;
  }

  /** Tracks a dropped monster chest so its items can be attributed to the monster when opened. */
  function drop(data) {
    if (!data?.id || data.chest === "chest8" || data.chest === "chest1") return;
    const at = now(), id = String(data.id);
    for (const [key, entry] of dropped) if (at - entry.at > WINDOW_MS || dropped.size >= CHEST_LIMIT) dropped.delete(key); else break;
    recentKills = recentKills.filter((entry) => at - entry.at <= PAIR_MS);
    if (dropped.has(id)) return;
    const hint = validName(data.mtype) ? data.mtype : monsterHint(data);
    let mtype = null;
    let match = hint ? recentKills.findIndex((entry) => entry.mtype === hint) : -1;
    if (!hint && recentKills.length === 1 && at - recentKills[0].at <= 500) match = 0;
    if (match >= 0) mtype = recentKills.splice(match, 1)[0].mtype;
    const passive = game.character?.ctype === "merchant" && at - lastHitAt > 15000;
    dropped.set(id, { at, mtype, hint, luckm: effectiveLuck(game.character), passive });
    if (!mtype) {
      pendingDrops = pendingDrops.filter((key) => dropped.has(key) && at - dropped.get(key).at <= PAIR_MS);
      pendingDrops.push(id);
    }
  }

  /** Only his own hits count, so a blow that three fighters see is not counted three times. Thrown back damage belongs to whoever was hit, when no player struck him. */
  function hit(data) {
    const me = game.character?.name;
    if (!data || !me) return;
    if (data.id === me && data.hid && amount(data.damage)) struck = String(game.entities?.[data.hid]?.mtype || data.hid);
    if (data.id === me && amount(data.damage)) {
      blows.push({ at: now(), from: String(data.hid || ""), damage: amount(data.damage) });
      if (blows.length > BLOW_LIMIT) blows.shift();
    }
    if (data.id === me && !fighter(data.hid)) {
      totals.damageReturn += amount(data.dreturn);
      totals.reflect += amount(data.reflect);
    }
    if (data.hid !== me) return;
    totals.heal += Math.min(amount(data.heal), missing(player(data.id), "hp")) + Math.min(amount(data.lifesteal), missing(game.character, "hp"));
    totals.manaSteal += Math.min(amount(data.manasteal), missing(game.character, "mp"));
    const damage = amount(data.damage);
    if (damage > 0) lastHitAt = now();
    totals.damage += damage;
    totals[data.source === "burn" ? "burn" : data.splash ? "blast" : data.source === "cleave" ? "cleave" : "base"] += damage;
  }

  function kill(data) {
    if (!data?.mtype) return;
    const mtype = String(data.mtype), at = now();
    totals.kills++;
    add(totals.mobs, mtype, 1);
    if (!validName(mtype)) return;
    pendingDrops = pendingDrops.filter((key) => dropped.has(key) && at - dropped.get(key).at <= PAIR_MS);
    let match = pendingDrops.findIndex((key) => dropped.get(key)?.hint === mtype);
    if (match < 0 && pendingDrops.length === 1 && !dropped.get(pendingDrops[0]).hint) match = 0;
    if (match >= 0) {
      const id = pendingDrops.splice(match, 1)[0];
      dropped.get(id).mtype = mtype;
    } else {
      recentKills = recentKills.filter((entry) => at - entry.at <= PAIR_MS).slice(-31);
      recentKills.push({ at, mtype });
    }
  }

  /** The server tells everybody his own share of a chest. The same chest told twice counts once; a message without gold and items does not use it up. */
  function chest(data) {
    const me = game.character?.name;
    if (!data || data.gone || !me) return;
    const at = now();
    if (data.id !== undefined) {
      const id = String(data.id);
      const info = dropped.get(id);
      if (info && (amount(data.gold) > 0 || data.items?.length > 0 || data.opener !== undefined || typeof data.gold === "number")) {
        dropped.delete(id);
        const mtype = info.mtype;
        if (!validName(mtype)) {
          const key = [game.server_region || "", game.server_identifier || "", id].join(":").slice(0, 200);
          chestDrops.push({ id: key, at, uncertain: true });
          if (chestDrops.length > 400) chestDrops.splice(0, chestDrops.length - 400);
        } else {
          const items = [];
          for (const item of Array.isArray(data.items) ? data.items : []) {
            const count = item?.q === undefined ? 1 : item.q;
            if (!item || item.pvp_loot || !Number.isSafeInteger(count) || count <= 0 || !validName(item.name)) continue;
            items.push({ name: item.name, q: count });
          }
          const key = [game.server_region || "", game.server_identifier || "", id].join(":").slice(0, 200);
          const record = { id: key, at, mtype, luckm: info.luckm, items };
          if (info.passive) record.passive = true;
          chestDrops.push(record);
          if (chestDrops.length > 400) chestDrops.splice(0, chestDrops.length - 400);
        }
      }
    }
    if (!amount(data.gold) && !data.items?.length) return;
    for (const [id, seen] of chests) if (at - seen > WINDOW_MS || chests.size > CHEST_LIMIT) chests.delete(id); else break;
    if (data.id !== undefined) {
      const id = String(data.id);
      if (chests.has(id)) return;
      chests.set(id, at);
    }
    const gold = Math.round(amount(data.gold));
    totals.chests++;
    totals.gold += gold;
    totals.largestGold = Math.max(totals.largestGold, gold);
    for (const [index, item] of (Array.isArray(data.items) ? data.items : []).entries()) {
      const mine = item && Object.hasOwn(item, "looter") ? item.looter === me : data.opener === me && !data.party && !game.character.party;
      const count = item?.q === undefined ? 1 : item.q;
      if (!item || !mine || item.lostandfound || !Number.isSafeInteger(count) || count <= 0 || typeof item.name !== "string" || !NAME.test(item.name)) continue;
      add(totals.items, item.name, count);
      loot.push({ at, item: item.name, quantity: count, receipt: data.id === undefined ? null : [game.server_region, game.server_identifier, data.id, index].join(":").slice(0, 200) });
    }
  }

  /** What a death cost: the server says it in several messages right before he falls. A Tome of Protection takes most of the lost experience off. */
  function fate(data) {
    const phrase = data?.phrase, value = Number(String(data?.phrase_args?.amount ?? "").replace(/,/g, "")) || 0;
    const note = (more) => { if (!fallen || now() - fallen.at > 5000) fallen = { at: now() }; Object.assign(fallen, more); };
    if (data?.response === "defeated_by_a_monster") note({ xp: amount(data.xp), by: String(data.monster || "") || undefined });
    else if (phrase === "server.game_log.a_tome_fades_away") note({ tome: true });
    else if (phrase === "server.game_log.slain_by") note({ by: String(data.phrase_args?.attacker || ""), player: true });
    else if (phrase === "server.game_log.lost_gold") note({ gold: value });
    else if (phrase === "server.game_log.lost_experience") note({ xp: value });
  }

  /** Experience between two looks. A lost level or experience lost by dying is no gain; it does not take anything back either. */
  function gained(before, after) {
    let gain = after.xp - before.xp;
    for (let level = before.level; level < after.level; level++) {
      const needed = game.G?.levels?.[level] ?? (level === before.level ? before.max : NaN);
      if (!Number.isFinite(needed)) return 0;
      gain += needed;
    }
    return after.level < before.level ? 0 : Math.max(0, gain);
  }

  /** What struck him in the last seconds: how much, by how many, the hardest blow, and for how long he had not been well. */
  function beating(me) {
    const at = now(), recent = blows.filter((blow) => at - blow.at < BLOW_MS);
    return { took: Math.round(recent.reduce((sum, blow) => sum + blow.damage, 0)), attackers: new Set(recent.map((blow) => blow.from)).size, hardest: Math.round(Math.max(0, ...recent.map((blow) => blow.damage))), maxHp: me.max_hp, ms: wellAt && at - wellAt < 120000 ? at - wellAt : undefined };
  }

  /** Notes when he was below a quarter of his health and came through: how low it went, where, and because of whom. It is over at half of it. */
  function narrow(me) {
    const share = me.max_hp > 0 ? me.hp / me.max_hp : 1;
    if (me.rip) { danger = null; return; }
    if (share >= 0.9) wellAt = now();
    if (share < 0.25 && (!danger || share < danger.share)) danger = { share, at: danger?.at || now(), map: me.map, x: Math.round(me.real_x ?? me.x), y: Math.round(me.real_y ?? me.y), by: struck, ...beating(me) };
    else if (danger && share > 0.5) {
      const { share: low, ...told } = danger;
      close.push({ ...told, percent: Math.max(1, Math.round(low * 100)) });
      if (close.length > 20) close.shift();
      danger = null;
    }
  }

  function look() {
    const me = game.character;
    if (!me || !Number.isFinite(me.xp) || !Number.isFinite(me.level)) return;
    const current = { xp: me.xp, level: me.level, max: me.max_xp };
    if (last) totals.xp += gained(last, current);
    last = current;
    narrow(me);
    if (me.rip && !dead) {
      totals.deaths++;
      died.push({ at: now(), map: me.map, x: Math.round(me.real_x ?? me.x), y: Math.round(me.real_y ?? me.y), by: struck, ...beating(me) });
      if (fallen && now() - fallen.at < 5000) Object.assign(died.at(-1), { ...fallen, at: now(), by: fallen.by || struck, server: `${game.server_region || ""} ${game.server_identifier || ""}`.trim() });
      fallen = null;
    }
    dead = Boolean(me.rip);
  }

  /** The points everybody has in the fight for the boss he is in, or null. */
  function coop() {
    const me = game.character, own = me?.s?.coop, players = {};
    if (own?.id == null || !(own.p > 0)) return null;
    players[me.name] = own.p;
    for (const [id, other] of Object.entries(game.entities || {})) {
      if (other?.s?.coop?.id === own.id && !other.npc && other.s.coop.p > 0 && Object.keys(players).length < 30) players[id] = other.s.coop.p;
    }
    return { id: own.id, players };
  }

  /** Everything so far, how he stands, and what he received since the last report. */
  function report() {
    look();
    const me = game.character || {}, fresh = loot, drops = chestDrops, deaths = died, escaped = close;
    close = [];
    loot = [];
    chestDrops = [];
    died = [];
    return { visit, at: now(), ...totals, coop: coop(), loot: fresh.length ? fresh.slice(-200) : undefined, chestDrops: drops.length ? drops.slice(-400) : undefined, died: deaths.length ? deaths : undefined, close: escaped.length ? escaped : undefined,
      me: { ctype: me.ctype, map: me.map, level: me.level, xp: me.xp, maxXp: me.max_xp, gold: me.gold } };
  }

  return { hit, drop, kill, chest, fate, look, report };
};
