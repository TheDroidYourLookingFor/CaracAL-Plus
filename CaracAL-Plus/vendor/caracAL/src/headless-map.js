"use strict";

const { createHash } = require("node:crypto");

const renderBlocks = new Set([
  "f6d0e7304674549aae6789c6d21e543571e0b432e26b48e6fc69c2981e94f4a8",
  "dc64b3c6d9f9782df0a7ab13c55b5d8077a5fcde5d2dcd1317cf1fe45ff3af9a",
]);

/** Guard only the reviewed PIXI tile and decoration block from builds 17397 and 18327.
 * Keep map setup, geometry, actors and doors. Unknown game code runs unchanged.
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
  return source.slice(0, start) + "if (!no_graphics) { " + block + "}\n\t" + source.slice(end);
}

module.exports = { optimizeHeadlessMap };
