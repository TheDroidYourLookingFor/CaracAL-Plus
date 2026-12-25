/**
 * Keep the game's route queue, edge rules and movement executor intact.
 * When CaracAL+ injects __caracalALPathfind (Rust/WASM ALPathfinder), try it
 * first inside start_pathfinding() and fall back seamlessly to the optimized bfs().
 */
function optimizeRunnerPathfinding(source) {
  const goal = "if (c_dist < smart.edge) {";
  const edge = "if (can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(";
  if (source.split(goal).length !== 2 || source.split(edge).length !== 2) return source;

  let out = source
    .replace("if (mssince(timer) > ((!parent.is_hidden() && 40) || 500)) return;",
      "if (mssince(timer) > 40) return;")
    .replace(goal, `if (c_dist < smart.edge ||
          (start % 16 === 0 && can_move({ map: current.map, x: current.x, y: current.y,
            going_x: smart.x, going_y: smart.y, base: character.base }))) {`)
    .replace(edge, `if (!visited[current.map + "-" + new_x + "-" + new_y] &&
          can_move({ map: current.map, x: current.x, y: current.y, going_x: new_x, going_y: new_y, base: character.base })) qpush(`);

  const startIdx = out.indexOf("function start_pathfinding()");
  if (startIdx !== -1) {
    const tail = out.slice(startIdx, startIdx + 700);
    const bfsMatch = /([ \t]*)bfs\(\);/.exec(tail);
    if (bfsMatch) {
      const indent = bfsMatch[1];
      const absIdx = startIdx + bfsMatch.index;
      const alpfHook = `${indent}if (typeof __caracalALPathfind === "function") {
${indent}\ttry {
${indent}\t\tvar _alpfPlot = __caracalALPathfind(
${indent}\t\t\t{ map: character.map, in: character.in, x: character.real_x, y: character.real_y },
${indent}\t\t\t{ map: smart.map, in: smart.in, x: smart.x, y: smart.y },
${indent}\t\t\t{ speed: character.speed, useTown: smart.use_town, routeMaps: smart.flags && smart.flags.trioRoute, getWithin: smart.edge, canStep: typeof can_move_to === "function" ? can_move_to : null, keys: (character.items || []).filter(Boolean).map(function (item) { return item.name; }) }
${indent}\t\t);
${indent}\t\tif (_alpfPlot && _alpfPlot.length) {
${indent}\t\t\tsmart.plot = _alpfPlot;
${indent}\t\t\t// Like the native search, finish on the exact spot instead of within smart.edge of it.
${indent}\t\t\tvar _alpfLast = _alpfPlot[_alpfPlot.length - 1];
${indent}\t\t\tif (_alpfLast.map === smart.map && (_alpfLast.x !== smart.x || _alpfLast.y !== smart.y)) {
${indent}\t\t\t\tsmart.try_exact_spot = true;
${indent}\t\t\t\tsmart.plot.push({ map: smart.map, x: smart.x, y: smart.y });
${indent}\t\t\t}
${indent}\t\t\tsmart.found = true;
${indent}\t\t\tsmart.searching = false;
${indent}\t\t\tif (code_settings.log_smart_move !== false) game_log(parent.phrase("code.path_found"), "#C882D1");
${indent}\t\t\treturn;
${indent}\t\t}
${indent}\t} catch (_alpfErr) {}
${indent}}
${indent}bfs();`;
      out = out.slice(0, absIdx) + alpfHook + out.slice(absIdx + bfsMatch[0].length);
    }
  }
  return out;
}

module.exports = { optimizeRunnerPathfinding };
