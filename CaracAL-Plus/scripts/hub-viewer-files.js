"use strict";

const crypto = require("node:crypto");

const still = (names) => names.map((name) => [new RegExp(`^function ${name}\\((\\w*)\\) \\{$`, "m"), (line) => line + ` if (window.piStill && piStill("${name}", arguments[0])) return;`]);

const EDITS = {
  "/js/functions.js": [
    [/^function d_text\(message, x, y, args\) \{$/m, (line) => line + " if (window.piText && piText(message, x, y, args)) return;"],
    ...still(["v_shake", "v_shake_minor", "v_dive", "h_shake", "h_minor", "v_shake_i", "v_shake_i2", "v_shake_i_minorX", "rshake_i_major", "v_dive_i", "sway", "mojo", "flurry"]),
    [/^function bump_up\(entity, amount\) \{$/m, (line) => line + ' if (window.piStill && piStill("bump_up", entity)) return;'],
    [/^function attack_animation_logic\(sprite, source\) \{$/m, (line) => line + ' if (window.piStill && piStill("attack_animation_logic", sprite)) return;'],
  ],
  "/js/game.js": [
    [/^function position_map\(\) \{$/m, (line) => line + " if (window.piSteer) piSteer();"],
    [/^function detach_map_tiles\(tiles\) \{$/m, (line) => line + " if (window.piGround) piGround.release();"],
    [/^function retile_the_map\(\) \{$/m, (line) => line + " lay_map_tiles(); if (window.piGround) piGround.update(); }\nfunction lay_map_tiles() {"],
    [/^\t\trenderer\.render\(stage\);$/m, (line) => "\t\tif (window.piFrame) piFrame();\n" + line],
  ],
};

const VIEWER_KEY = crypto.createHash("sha1").update(Object.values(EDITS).flat().map(([place, edit]) => place + edit("")).join()).digest("hex").slice(0, 10);

/** Lets a Live view load its own copies of the two files. Other pages keep the game's. */
function useViewerFiles(html) {
  return html.replace(/(\/js\/(?:game|functions)\.js\?v=\d+)(?=["'])/g, `$1&pi_viewer=${VIEWER_KEY}`);
}

/** Builds the Live view's copy of a game file. A file that a game update has changed too much is passed on untouched. */
function buildViewerFile(body, remotePath) {
  const url = new URL(remotePath, "https://adventure.land");
  const edits = url.searchParams.has("pi_viewer") && EDITS[url.pathname];
  if (!edits) return body;
  let text = Buffer.from(body).toString("utf8").replace(/\r\n/g, "\n");
  for (const [place, edit] of edits) {
    if (text.match(new RegExp(place.source, "gm"))?.length !== 1) {
      console.warn(`Live view: ${url.pathname} no longer has ${place.source}; the effects are attached while the page runs.`);
      return body;
    }
    text = text.replace(place, edit);
  }
  return Buffer.from(text + `\n(window.piViewerFiles = window.piViewerFiles || {})["${url.pathname}"] = true;\n`, "utf8");
}

module.exports = { VIEWER_KEY, useViewerFiles, buildViewerFile };
