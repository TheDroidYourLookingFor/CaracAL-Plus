"use strict";

const EVERY = 10000;
const REPEAT = 450000;
const WORN = ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand", "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb", "elixir"];
const TRACKED = ["monsters", "monsters_diff", "exchanges", "max", "maps", "tables"];
const finite = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const text = (value) => (value === null || value === undefined || value === "" ? null : String(value));
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const own = (map, id) => (isObject(map) && Object.hasOwn(map, id) ? map[id] : null);

/**
 * The records of one character for the dashboards, read from the game client: how he stands, and for a merchant also his stand, the stands around him,
 * the unread mail and the account's Tracktrix. No script is needed. One that runs may add what it is doing with `caracalNative.describe`.
 */
module.exports = function characterRecords(game, clock = Date.now) {
  const { gearItem } = require("./live-gear"), started = clock();
  let due = 0, asked = false, baseline = null, answer = null, seenAt = null, toldAt = 0, toldFrom = "";

  const place = () => ({ region: text(game.server_region), id: text(game.server_identifier), name: text(game.server_name) });
  const spot = (who) => ({ map: text(who.map), x: finite(who.real_x ?? who.x), y: finite(who.real_y ?? who.y) });
  const shown = (item) => { const known = gearItem(item, null, game.G); return known && { name: known.name, skin: known.skin, quantity: known.quantity, q: known.q, level: known.level }; };
  const percent = (value) => (finite(value) === null ? null : (value - 1) * 100);

  /** What the script says about itself. Whatever it leaves out has a plain answer here. */
  function told() {
    let said = null;
    try { said = game.caracalNative?.describe?.(); } catch (_) {}
    said = isObject(said) ? said : {};
    const at = clock(), since = finite(said.startedAt) > 0 && said.startedAt <= at ? said.startedAt : started;
    return { since, banked: finite(said.goldBanked), status: { text: text(said.text), phase: text(said.phase), paused: typeof said.paused === "boolean" ? said.paused : null, currentAction: text(said.currentAction) } };
  }

  function others() {
    const nearby = { monsters: [], players: [] };
    for (const [id, one] of Object.entries(game.entities || {})) {
      const monster = one?.type === "monster" || Boolean(one?.mtype);
      if (!one || !monster && one.type !== "character") continue;
      nearby[monster ? "monsters" : "players"].push({ id: String(one.id ?? id), name: text(one.name || one.mtype), type: text(one.mtype || one.type), level: finite(one.level), hp: finite(one.hp), maxHp: finite(one.max_hp),
        mp: finite(one.mp), maxMp: finite(one.max_mp), party: text(one.party), alive: !(one.dead || one.rip), ...spot(one), skin: text(one.skin), ctype: text(one.ctype), cx: isObject(one.cx) ? one.cx : null });
    }
    return nearby;
  }

  function target(me) {
    const aim = game.ctarget?.type === "monster" && !game.ctarget.dead ? game.ctarget : me.target ? game.entities?.[me.target] : null;
    if (!aim) return { name: null, type: null, id: text(me.target), level: null, map: null, x: null, y: null, alive: null };
    return { name: text(aim.name || aim.mtype || aim.type), type: text(aim.mtype || aim.type), id: text(aim.id), level: finite(aim.level), ...spot(aim), alive: !(aim.dead || aim.rip) };
  }

  function dashboard(me) {
    const at = clock(), { since, banked, status } = told(), server = place(), slots = (me.items || []).map((item, slot) => gearItem(item, slot, game.G)), used = slots.filter(Boolean).length;
    const members = Array.isArray(game.party_list) ? [...game.party_list] : Object.keys(game.party || {});
    if (status.text === null) status.text = me.rip ? "Dead" : status.paused ? "Paused" : status.currentAction || status.phase;
    return { schema: "CaracAL.Dashboard.v2", version: 2, characterName: me.name, updatedAt: at, sessionId: [me.name, since, server.region, server.id].join("|"), sessionStartedAt: since, lastSeenAt: at,
      source: { character: me.name, module: "CaracAL+", area: "character-records" }, identity: { name: me.name, class: text(me.ctype), ctype: text(me.ctype), level: finite(me.level), server },
      appearance: { skin: text(me.skin), tskin: text(me.tskin), ctype: text(me.ctype), cx: isObject(me.cx) ? me.cx : null, tcx: isObject(me.tcx) ? me.tcx : null },
      location: { ...spot(me), instance: text(me.in) }, alive: !me.rip, rip: Boolean(me.rip),
      vitals: { hp: finite(me.hp), maxHp: finite(me.max_hp), mp: finite(me.mp), maxMp: finite(me.max_mp), xp: finite(me.xp), maxXp: finite(me.max_xp), xpPercent: me.max_xp > 0 ? me.xp * 100 / me.max_xp : null, cc: finite(me.cc), maxCc: null, resourceName: finite(me.cc) === null ? null : "cc" },
      economy: { gold: finite(me.gold), goldPerHour: null, goldBanked: me.ctype === "merchant" ? banked : null }, party: { inParty: Boolean(me.party), partyLeader: text(me.party), members },
      connection: { pingMs: finite(game.pings?.at?.(-1)), uptimeMs: Math.max(0, at - since), serverConnected: Boolean(game.socket?.connected) }, status,
      modifiers: { goldPercent: percent(me.goldm), xpPercent: percent(me.xpm), luckPercent: percent(me.luckm) }, target: target(me),
      effects: Object.entries(me.s || {}).filter(([, effect]) => isObject(effect)).map(([name, effect]) => ({ name, skin: text(effect.skin), stacks: finite(effect.s ?? effect.stacks ?? effect.count), remainingMs: finite(effect.ms), expiresAt: finite(effect.ms) === null ? null : at + effect.ms })),
      inventory: { used, capacity: slots.length, free: finite(me.esize) ?? slots.length - used, slots }, equipment: Object.fromEntries(WORN.map((slot) => [slot, gearItem(me.slots?.[slot], null, game.G)])), nearby: others() };
  }

  const trades = (who) => Object.keys(who.slots || {}).filter((slot) => /^trade\d+$/.test(slot) && who.slots[slot]).sort((a, b) => a.slice(5) - b.slice(5)).map((slot) => [Number(slot.slice(5)), who.slots[slot]]);

  /** His own listings. A closed stand shows none although they are kept; the server then keeps the last known ones. */
  function stand(me) {
    return { schema: "CaracAL.Stand.v1", version: 1, owner: me.name, updatedAt: clock(), sourceDescription: "The stand and the trade slots of the merchant.", ...spot(me), open: Boolean(me.stand), unavailableReason: null,
      listings: trades(me).map(([slot, sale]) => ({ slot, item: shown(sale), price: finite(sale.price), pricePerItem: finite(sale.price), currency: text(sale.currency), property: text(sale.p), rid: text(sale.rid), buyerOnly: sale.b === undefined ? null : Boolean(sale.b),
        want: sale.want?.name ? { name: String(sale.want.name), level: finite(sale.want.level) || 0, p: sale.want.p || "", q: finite(sale.want.q) || 1 } : null, giveaway: finite(sale.giveaway) || null, joined: Array.isArray(sale.list) ? sale.list.length : null })) };
  }

  function market(me) {
    const at = clock(), here = spot(me), listings = [];
    for (const seller of Object.values(game.entities || {})) {
      if (seller?.type !== "character" || !seller.name || seller.name === me.name || !seller.stand) continue;
      const there = spot(seller);
      for (const [slot, sale] of trades(seller)) {
        if (!sale.b) listings.push({ seller: String(seller.name), sellerType: "character", sellerSkin: text(seller.skin), sellerCtype: text(seller.ctype), ...there, distance: Math.hypot(there.x - here.x, there.y - here.y), slot, item: shown(sale),
          price: finite(sale.price), pricePerItem: finite(sale.price), currency: text(sale.currency), lastSeenAt: at });
      }
    }
    return { schema: "CaracAL.Market.v1", version: 1, source: me.name, updatedAt: at, sourceDescription: "The stands the merchant can see.", server: place(), map: here.map, listings, unavailableReason: null };
  }

  function mail(me) {
    return { schema: "CaracAL.Mail.v1", version: 1, updatedAt: clock(), source: me.name, sourceDescription: "The unread count the game client shows.", unreadCount: finite(game.X?.unread), messages: [],
      unavailableReason: "The game client only shows how many mails are unread." };
  }

  /**
   * The account's kill scores and exchanges. The game answers once per start, and only when he carries a Tracktrix. They are worked out
   * for a new answer, on another server, and again every few minutes.
   */
  function tracker(me) {
    if (!asked && game.socket?.emit) { asked = true; baseline = game.tracker || null; game.socket.emit("tracker"); }
    const data = game.tracker;
    if (!isObject(data) || data === baseline || !TRACKED.some((field) => field in data)) return {};
    const at = clock(), from = [game.server_region, game.server_identifier].join("|");
    if (data !== answer) { answer = data; seenAt = at; toldAt = 0; }
    if (toldAt && toldFrom === from && at - toldAt < REPEAT) return {};
    toldAt = at; toldFrom = from;
    const base = { version: 1, source: me.name, updatedAt: seenAt, trackerObservedAt: seenAt, server: place(), available: true, unavailableReason: null };
    const ids = new Set([data.monsters, data.monsters_diff, data.monsters_home_server, data.max?.monsters].flatMap((map) => (isObject(map) ? Object.keys(map) : [])));
    const monsters = [...ids].sort().map((id) => {
      const known = game.G?.monsters?.[id], kills = finite(own(data.monsters, id)), scoreAdjustment = finite(own(data.monsters_diff, id)), best = own(data.max?.monsters, id);
      return { id, name: text(known?.name), skin: known ? text(known.skin || id) : null, kills, scoreAdjustment, score: kills === null && scoreAdjustment === null ? null : (kills || 0) + (scoreAdjustment || 0),
        maxScore: finite(best?.[0]), maxOwner: text(best?.[1]), drops: own(data.drops, id), homeServerDrops: own(data.drops_home, id), homeServerDropMetadata: own(data.monsters_home_server, id) };
    });
    return {
      "Tracktrix.v1": { schema: "CaracAL.Tracktrix.v1", ...base, sourceDescription: "The answer of the game to the Tracktrix.", monsters, metadata: { responseFields: Object.keys(data), maps: data.maps ?? null, max: data.max ?? null, tables: data.tables ?? null, global: data.global ?? null,
        globalStatic: data.global_static ?? null, drops: data.drops ?? null, dropsHome: data.drops_home ?? null, monstersHomeServer: data.monsters_home_server ?? null, hasDrops: Boolean(data.drops), hasHomeServerDrops: Boolean(data.drops_home), hasMonsterHomeServerMetadata: Boolean(data.monsters_home_server) } },
      ...(isObject(data.exchanges) && { "Exchange.v1": { schema: "CaracAL.Exchange.v1", ...base, sourceDescription: "Completed exchanges from the Tracktrix.", totals: data.exchanges, exchanges: Object.keys(data.exchanges).sort().map((id) => exchange(id, data.exchanges[id])) } }),
    };
  }

  /** An exchange is counted by the item, or by the item with its level behind the name. */
  function exchange(id, count) {
    const items = game.G?.items || {}, levelled = !items[id] && game.G?.drops?.[id] && /^(.+?)(\d{1,2})$/.exec(id), base = levelled && items[levelled[1]], fits = base && (base.upgrade || base.compound) && levelled[2] <= 12;
    const known = items[id] || (fits ? base : null), itemId = fits ? levelled[1] : id;
    return { id, itemId, name: text(known?.name), skin: known ? text(known.skin || itemId) : null, level: fits ? Number(levelled[2]) : null, exchangeCount: finite(count), quantity: null, requiredQuantity: finite(known?.e),
      quantityUnavailableReason: "The Tracktrix counts completed exchanges, not what is in the bag.", definition: known ? { type: known.type, e: known.e, upgrade: Boolean(known.upgrade), compound: Boolean(known.compound), quest: known.quest || null } : null };
  }

  /** The records that are due, by name, or nothing. The ones that hardly change are repeated only every few minutes. */
  function report() {
    const me = game.character, at = clock();
    if (!me?.name || at < due) return undefined;
    due = at + EVERY;
    const records = { "Dashboard.v2": dashboard(me) };
    if (me.ctype === "merchant") {
      Object.assign(records, { "Stand.v1": stand(me), "Market.v1": market(me), "Mail.v1": mail(me) });
      Object.assign(records, tracker(me));
    }
    return records;
  }

  return { report, hurry: () => { due = 0; } };
};
