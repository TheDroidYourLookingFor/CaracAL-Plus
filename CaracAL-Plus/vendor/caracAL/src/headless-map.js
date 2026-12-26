"use strict";

const { createHash } = require("node:crypto");

const renderBlocks = new Set([
  "f6d0e7304674549aae6789c6d21e543571e0b432e26b48e6fc69c2981e94f4a8",
  "dc64b3c6d9f9782df0a7ab13c55b5d8077a5fcde5d2dcd1317cf1fe45ff3af9a",
]);

/** Skip the reviewed decoration block and unmounted toolbar layout. A welcome
 * map can return before creating its container, which the first draw requires.
 * Keep map geometry, actors and doors. Unknown render blocks run unchanged.
 */
function optimizeHeadlessMap(source) {
  const fn = source.indexOf("function create_map()");
  const start = source.indexOf("if (!tile_sprites[current_map])", fn);
  const end = source.indexOf("map_info = G.maps[current_map];", start);
  if (fn < 0 || start < fn || end <= start ||
      !/function retile_the_map\(\)\s*\{\s*if \(no_graphics \|\| paused\) return;/.test(source)) return source;
  const block = source.slice(start, end);
  const fingerprint = createHash("sha256").update(block.replace(/\r/g, "")).digest("hex");
  if (!renderBlocks.has(fingerprint)) return source;
  const patched = source.slice(0, start) + "if (!no_graphics) { " + block + "}\n\t" + source.slice(end);
  return patched
    .replace(/function reposition_ui\(\) \{(?=\s*var w1 = \$\("#topmid"\)\.outerWidth\(\),\s*w2 = \$\("#bottommid"\)\.outerWidth\(\);)/,
      "$&\n\tif (no_html && no_graphics) return;")
    .replace(/function launch_game\(\) \{\s*create_map\(\);(?=\s*if \(!draws\) draw\(\);)/,
      `$&
    if (no_graphics && !map) {
      map = new PIXI.Container();
      map.map_name = current_map;
      map.real_x = first_x || 0;
      map.real_y = first_y || 0;
      (window.inner_stage || stage).addChild(map);
    }`);
}

const drawGuards = {
  "game.js": [[/function update_sprite\(sprite\) \{\s*if \(!sprite \|\| sprite\._destroyed \|\| !sprite\.stype\) return;/,
    '$&\n\tif (no_graphics && (sprite.type === "character" || sprite.type === "monster" || sprite.type === "npc")) return;'],
  [/setTimeout\(draw, 16\);/, "setTimeout(draw, 25);"]],
  "functions.js": [[/function tint_logic\(\) \{(?=\s*var start = new Date\(\),\s*to_delete = \[\];\s*for \(var i = 0; i < tints\.length; i\+\+\))/,
    "$&\n\tif (no_html && no_graphics) { tints.length = 0; return; }"]],
  "runner_functions.js": [[/setTimeout\(local_cm_logic, min\(120, max\(16, mssince\(start\) \* 10\)\)\);/,
    "setTimeout(local_cm_logic, 100);"]],
};

/**
 * Without a screen the picture of every entity and the cooldown shades of the toolbar need no update sixty times a second. Leaving
 * sight is handled elsewhere, and positions are moved on forty times a second instead of sixty. Messages between own characters are looked for ten times a
 * second instead of sixty. Code that looks different from the reviewed one runs unchanged.
 */
function optimizeHeadlessDraw(name, source) {
  return (drawGuards[name] || []).reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), source);
}

module.exports = { optimizeHeadlessMap, optimizeHeadlessDraw };
