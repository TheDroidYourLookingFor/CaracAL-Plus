"use strict";

/**
 * The entities a picture of the surroundings holds, `limit` at most. Everything fits as a rule. In a crowd the target, the own party, bosses that are up and
 * whoever attacks the party come first, then the nearest. `game` has `character`, `entities` and `S`.
 */
function pickNearby(game, limit = 140) {
  const me = game.character, all = Object.values(game.entities || {});
  let valid = 0;
  for (const entity of all) {
    if (entity && typeof entity === "object" && (entity.type === "character" || entity.type === "monster" || entity.mtype)) all[valid++] = entity;
  }
  all.length = valid;
  if (all.length <= limit) return all;
  const party = new Set([me.name, me.id]), target = me.target == null ? "" : String(me.target);
  if (me.party) for (const entity of all) if (entity.type === "character" && entity.party === me.party) party.add(entity.name).add(entity.id);
  const chosen = [], x = me.real_x ?? me.x ?? 0, y = me.real_y ?? me.y ?? 0;
  let remaining = 0;
  for (const entity of all) {
    if (target && String(entity.id) === target) chosen.unshift(entity);
    else if (entity.type === "character" && me.party && entity.party === me.party) chosen.push(entity);
    else all[remaining++] = entity;
  }
  if (chosen.length >= limit) return chosen.slice(0, limit);
  let rest = 0;
  for (let i = 0; i < remaining; i++) {
    const entity = all[i];
    if (entity.mtype && (game.S?.[entity.mtype]?.live || entity.target && party.has(entity.target))) {
      chosen.push(entity);
      if (chosen.length === limit) return chosen;
    } else all[rest++] = entity;
  }
  const room = limit - chosen.length;
  const far = new Float64Array(rest);
  for (let i = 0; i < rest; i++) {
    const entity = all[i], dx = (entity.real_x ?? entity.x ?? 0) - x, dy = (entity.real_y ?? entity.y ?? 0) - y;
    far[i] = dx * dx + dy * dy;
  }
  const edge = far.slice().sort()[room - 1];
  for (let i = 0; i < rest && chosen.length < limit; i++) if (far[i] < edge) chosen.push(all[i]);
  for (let i = 0; i < rest && chosen.length < limit; i++) if (far[i] === edge) chosen.push(all[i]);
  return chosen;
}

module.exports = { pickNearby };
