"use strict";

const WINDOW_MS = 1200000;
const CHEST_LIMIT = 1000;
const NAME = /^[A-Za-z0-9_-]{1,100}$/;
const amount = (value) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Counts what one character does, straight from the messages of the game server: his damage, healing, experience, kill credits, gold and items.
 * It runs beside the scripts and never touches the game. `totals` only grows until the process ends; the coordinator adds up the differences.
 */
module.exports = function telemetryCapture(game, now = Date.now) {
  const totals = { damage: 0, base: 0, burn: 0, blast: 0, cleave: 0, damageReturn: 0, reflect: 0, heal: 0, manaSteal: 0, xp: 0, gold: 0, kills: 0, deaths: 0, chests: 0, largestGold: 0, mobs: {}, items: {} };
  const visit = now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  const chests = new Map();
  let last = null, dead = false;
  const player = (id) => (id && id === game.character?.name ? game.character : id ? game.entities?.[id] : null);
  const missing = (who, field) => (who ? Math.max(0, (who["max_" + field] || 0) - (who[field] || 0)) : 0);
  const add = (map, name, count) => { if (NAME.test(name) && !["__proto__", "constructor", "prototype"].includes(name)) map[name] = (Object.hasOwn(map, name) ? map[name] : 0) + count; };

  /** Only his own hits count, so a blow that three fighters see is not counted three times. Thrown back damage belongs to whoever was hit. */
  function hit(data) {
    const me = game.character?.name;
    if (!data || !me) return;
    if (data.id === me && !player(data.hid)) {
      totals.damageReturn += amount(data.dreturn);
      totals.reflect += amount(data.reflect);
    }
    if (data.hid !== me) return;
    totals.heal += Math.min(amount(data.heal), missing(player(data.id), "hp")) + Math.min(amount(data.lifesteal), missing(game.character, "hp"));
    totals.manaSteal += Math.min(amount(data.manasteal), missing(game.character, "mp"));
    const damage = amount(data.damage);
    totals.damage += damage;
    totals[data.source === "burn" ? "burn" : data.splash ? "blast" : data.source === "cleave" ? "cleave" : "base"] += damage;
  }

  function kill(data) {
    if (!data?.mtype) return;
    totals.kills++;
    add(totals.mobs, String(data.mtype), 1);
  }

  /** The server tells everybody his own share of a chest. The same chest told twice counts once. */
  function chest(data) {
    const me = game.character?.name;
    if (!data || data.gone || !me) return;
    const at = now();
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
    for (const item of Array.isArray(data.items) ? data.items : []) {
      const mine = item && Object.hasOwn(item, "looter") ? item.looter === me : data.opener === me && !data.party && !game.character.party;
      const count = item?.q === undefined ? 1 : item.q;
      if (item && mine && !item.lostandfound && Number.isSafeInteger(count) && count > 0) add(totals.items, String(item.name), count);
    }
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

  function look() {
    const me = game.character;
    if (!me || !Number.isFinite(me.xp) || !Number.isFinite(me.level)) return;
    const current = { xp: me.xp, level: me.level, max: me.max_xp };
    if (last) totals.xp += gained(last, current);
    last = current;
    if (me.rip && !dead) totals.deaths++;
    dead = Boolean(me.rip);
  }

  /** Everything so far, with the look at the experience that belongs to it. */
  function report() {
    look();
    return { visit, at: now(), ...totals };
  }

  return { hit, kill, chest, look, report };
};
