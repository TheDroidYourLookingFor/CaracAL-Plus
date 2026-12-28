"use strict";

/**
 * The entities a picture of the surroundings holds, `limit` at most. Everything fits as a rule. In a crowd the target, the own party, bosses that are up and
 * whoever attacks the party come first, then the nearest. `game` has `character`, `entities` and `S`.
 */
function pickNearby(game, limit = 140) {
  const me = game.character, all = Object.values(game.entities || {}).filter((entity) => entity && typeof entity === "object" && (entity.type === "character" || entity.type === "monster" || entity.mtype));
  if (all.length <= limit) return all;
  const party = new Set([me.name, me.id]), target = me.target == null ? "" : String(me.target);
  if (me.party) for (const entity of all) if (entity.type === "character" && entity.party === me.party) party.add(entity.name).add(entity.id);
  const chosen = [], rest = [], away = (entity) => Math.hypot((entity.real_x ?? entity.x ?? 0) - (me.real_x ?? me.x ?? 0), (entity.real_y ?? entity.y ?? 0) - (me.real_y ?? me.y ?? 0));
  for (const entity of all) {
    const own = entity.type === "character" && me.party && entity.party === me.party, wanted = String(entity.id) === target || own || entity.mtype && (game.S?.[entity.mtype]?.live || entity.target && party.has(entity.target));
    (wanted && chosen.length < limit ? chosen : rest).push(entity);
  }
  const room = limit - chosen.length;
  if (room <= 0) return chosen;
  const far = new Float64Array(rest.map(away)), edge = far.slice().sort()[room - 1];
  for (let i = 0; i < rest.length && chosen.length < limit; i++) if (far[i] < edge) chosen.push(rest[i]);
  for (let i = 0; i < rest.length && chosen.length < limit; i++) if (far[i] === edge) chosen.push(rest[i]);
  return chosen;
}

module.exports = { pickNearby };
