"use strict";

const TITLE = /^\S+ (?=\S)/;

/** What everybody earns of a boss, by the server's rule: points to the power of 0.65. Highest first. */
function bossShares(players) {
  const rows = Object.entries(players || {}).filter(([, points]) => points > 0).map(([name, points]) => ({ name, points, weight: points ** 0.65 }));
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return rows.map(({ name, points, weight }) => ({ name, points: Math.round(points), share: weight / total })).sort((a, b) => b.share - a.share);
}

/**
 * Reads two things from the messages of the game server that are more than a movement of gold: what an exchange gave for what was turned in,
 * and the points everybody had when a boss fell. `tell(kind, data)` gets each once it is complete. Asks the server for nothing.
 */
module.exports = function ledgerWatch(game, tell) {
  let turn = null, names = null, fought = { id: "", mob: "" };

  /** Prizes are announced by their display name, titled ones as "Shiny Bow", raised ones as "Bow +2". */
  function itemOf(label, reward) {
    const items = game.G?.items || {}, plain = String(label || "").replace(/ \+\d+$/, "");
    if (!names) {
      names = new Map();
      for (const [id, item] of Object.entries(items)) if (item?.name && !names.has(item.name)) names.set(item.name, id);
    }
    if (reward && items[reward]?.name && plain.endsWith(items[reward].name)) return reward;
    return names.get(plain) || names.get(plain.replace(TITLE, "")) || plain;
  }

  function finish(reward) {
    if (turn?.from && turn.prizes.length) tell("exchange", { from: turn.from, level: turn.level, cost: turn.cost, prizes: turn.prizes.map(({ label, got, q }) => ({ got: label ? itemOf(label, reward) : got, q })) });
    turn = null;
    game.caracalExchange = "";
  }

  /** The item turned in is only named in the running job, which arrives a moment before or after the server's answer. */
  function look() {
    const job = game.character?.q?.exchange;
    if (!turn || turn.from || !job?.name) return;
    Object.assign(turn, { from: String(job.name), level: Number(job.s) || 0, cost: Number(job.q) || 1 });
    game.caracalExchange = turn.from;
  }

  function response(data) {
    if (data?.response === "cx_new") return void turn?.prizes.push({ got: String(data.name), q: 1 });
    if (data?.place !== "exchange" || data.failed) return;
    finish(data.reward);
    if (!data.in_progress) return;
    turn = { from: "", level: 0, cost: 1, prizes: [] };
    look();
  }

  function log(data) {
    if (!turn) return;
    const phrase = String(data?.phrase || ""), args = data.phrase_args || {}, count = (value) => Number(String(value ?? "").replace(/,/g, "")) || 0;
    if (phrase.startsWith("server.item.received.")) turn.prizes.push({ label: args.item, q: count(args.quantity) || 1 });
    else if (phrase === "server.game_log.received_gold" && data.color === "gold") turn.prizes.push({ got: "gold", q: count(args.amount) });
    else if (phrase === "server.shells.received") turn.prizes.push({ got: "shells", q: count(args.amount) });
    else if (phrase === "server.game_log.didn_t_receive_anything") turn.prizes.push({ got: "nothing", q: 1 });
  }

  /** Everybody in sight who fights the same boss, or null. */
  function fight() {
    const me = game.character, own = me?.s?.coop, players = {};
    if (own?.id == null || !(own.p > 0)) return null;
    players[me.name] = own.p;
    for (const [id, other] of Object.entries(game.entities || {})) if (other?.s?.coop?.id === own.id && !other.npc && other.s.coop.p > 0) players[other.name || id] = other.s.coop.p;
    const mob = game.entities?.[own.id]?.mtype;
    if (mob) fought = { id: String(own.id), mob };
    return { id: String(own.id), players };
  }

  /** A credit for the kill comes before the server forgets the points. It can be for another boss that falls nearby while the own one is out of sight. */
  function kill(data) {
    if (!game.G?.monsters?.[data?.mtype]?.cooperative) return;
    const now = fight();
    if (!now || fought.id === now.id && fought.mob !== data.mtype) return;
    tell("boss", { ...now, mob: data.mtype, server: `${game.server_region || ""} ${game.server_identifier || ""}`.trim() });
  }

  /** The fight as things stand, or undefined: the part of the reward that goes to the own party, 0 to 1, and the first 30 players as [name, points, own party]. */
  function standing() {
    const now = fight(), me = game.character;
    if (!now) return undefined;
    const ours = (name) => name === me.name || me.party && game.entities?.[name]?.party === me.party;
    const rows = bossShares(now.players);
    return { id: now.id, mob: game.entities?.[now.id]?.mtype || "", share: Math.round(rows.reduce((sum, row) => sum + (ours(row.name) ? row.share : 0), 0) * 1000) / 1000,
      players: rows.slice(0, 30).map((row) => [row.name, row.points, ours(row.name) ? 1 : 0]) };
  }

  return { look, response, log, kill, standing };
};
module.exports.bossShares = bossShares;
