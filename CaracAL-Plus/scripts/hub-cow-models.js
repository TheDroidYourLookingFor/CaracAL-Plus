"use strict";

/**
 * Runs inside the game page (Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. When enabled by the Live "Cows" theme, every
 * player character's model is swapped to a 3x4 pixel-art cow while keeping nameplates,
 * HP bars, stands, and effects intact; switching off restores the original skins.
 */
function installCowModels() {
  const FRAME_W = 27;
  const FRAME_H = 36;
  const DRAW_X = 1;
  const DRAW_Y = 12;
  const PALETTE = {
    o: "#241f24",
    w: "#f7f4ec",
    g: "#d9d3c6",
    b: "#2f2b36",
    k: "#19161e",
    h: "#e6d29c",
    p: "#f2a4b4",
    d: "#cf7488",
    s: "rgba(18, 16, 24, 0.34)",
  };

  const DOWN_FRAMES = [
    [
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoobbooooowwwoowoo..",
      ".owppowbbbwwwwwwwwwopwwo.",
      "..oo.owbbbwwwwwwwwwo.oo..",
      ".....owbbkwwwwwwkwwwo....",
      ".....owbwwwwwwwwwwwwo....",
      "....oopppppppppppppoo....",
      "....opppdppppppdppppo....",
      "....oopppppppppppppoo....",
      ".....oowwwwwbbbbwwwoo....",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwwbbbbgwwwwo...",
      "....ogwwwwwwwwwwgggwgo...",
      ".....ooggwwwwwwggggoo....",
      ".....owwooooggooowwo.....",
      ".....okko.......owwo.....",
      "......oo........okko.....",
      ".....ssss......sssss.....",
      "......sssssssssssss......",
    ],
    [
      ".........................",
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoobbooooowwwoowoo..",
      ".owppowbbbwwwwwwwwwopwwo.",
      "..oo.owbbbwwwwwwwwwo.oo..",
      ".....owbbkwwwwwwkwwwo....",
      ".....owbwwwwwwwwwwwwo....",
      "....oopppppppppppppoo....",
      "....opppdppppppdppppo....",
      "....oopppppppppppppoo....",
      ".....oowwwwwbbbbwwwoo....",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwwbbbbgwwwwo...",
      "....ogwwwwwwwwwwgggwgo...",
      ".....ooggwwwwwwggggoo....",
      ".....owwooooggooowwo.....",
      ".....okko.......okko.....",
      "....sssssssssssssssss....",
      "......sssssssssssss......",
    ],
    [
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoobbooooowwwoowoo..",
      ".owppowbbbwwwwwwwwwopwwo.",
      "..oo.owbbbwwwwwwwwwo.oo..",
      ".....owbbkwwwwwwkwwwo....",
      ".....owbwwwwwwwwwwwwo....",
      "....oopppppppppppppoo....",
      "....opppdppppppdppppo....",
      "....oopppppppppppppoo....",
      ".....oowwwwwbbbbwwwoo....",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwbbbbbbwwwwo...",
      "....owwwwwwwbbbbgwwwwo...",
      "....ogwwwwwwwwwwgggwgo...",
      ".....ooggwwwwwwggggoo....",
      ".....owwooooggooowwo.....",
      ".....owwo.......okko.....",
      ".....okko........oo......",
      "....sssss......ssss......",
      "......sssssssssssss......",
    ],
  ];

  const LEFT_FRAMES = [
    [
      ".........................",
      ".........................",
      ".....oo..................",
      "....ohho.................",
      "...oowhoo................",
      "..owwwwwooo..............",
      ".owwkwwwopwo.............",
      "ooppwwwwwwooooooooo......",
      "opdpwwwwwwwwbbbbbbwoo....",
      "ooppwwwwwwwbbbbbbbbwwo...",
      ".ooowwwwwwbbbbbbbbbwwwo..",
      "....oowwwwwbbbbbbbwwwwwwo",
      ".....owwwwwwwbbbbwwwwwooo",
      ".....owwwwwwgwwwwwwwwo.bo",
      ".....ogwwwwggwwwwbggwo.ko",
      "......ooggggppggbbggo..oo",
      ".....owwoooppppoowwwo....",
      "....owwo..ooooo..owwo....",
      "....okko..........okko...",
      ".....oo............oo....",
      "...ssssss........ssssss..",
      ".....ssssssssssssssss....",
      ".........................",
    ],
    [
      ".........................",
      ".........................",
      ".........................",
      ".....oo..................",
      "....ohho.................",
      "...oowhoo................",
      "..owwwwwooo..............",
      ".owwkwwwopwo.............",
      "ooppwwwwwwooooooooo......",
      "opdpwwwwwwwwbbbbbbwoo....",
      "ooppwwwwwwwbbbbbbbbwwo...",
      ".ooowwwwwwbbbbbbbbbwwwo..",
      "....oowwwwwbbbbbbbwwwwwwo",
      ".....owwwwwwwbbbbwwwwwooo",
      ".....owwwwwwgwwwwwwwwo.bo",
      ".....ogwwwwggwwwwbggwo.ko",
      "......ooggggppggbbggo..oo",
      "......owwooppppoowwo.....",
      "......owwo.oooo.owwo.....",
      "......okko......okko.....",
      "....sssssssssssssssss....",
      "......sssssssssssss......",
      ".........................",
    ],
    [
      ".........................",
      ".........................",
      ".....oo..................",
      "....ohho.................",
      "...oowhoo................",
      "..owwwwwooo..............",
      ".owwkwwwopwo.............",
      "ooppwwwwwwooooooooo......",
      "opdpwwwwwwwwbbbbbbwoo....",
      "ooppwwwwwwwbbbbbbbbwwo...",
      ".ooowwwwwwbbbbbbbbbwwwo..",
      "....oowwwwwbbbbbbbwwwwwwo",
      ".....owwwwwwwbbbbwwwwwooo",
      ".....owwwwwwgwwwwwwwwo.oo",
      ".....ogwwwwggwwwwbggwo.bo",
      "......ooggggppggbbggo..ko",
      ".......owwooppppoowwo..oo",
      "........owwooooowwo......",
      "........okko...okko......",
      ".........oo.....oo.......",
      ".....ssssssssssssssss....",
      "......sssssssssssss......",
      ".........................",
    ],
  ];

  const UP_FRAMES = [
    [
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoowwooooobbbwoowoo.",
      ".owwpowwwwwwwbbbbbbowwwo.",
      "..oo.owwwwwwwbbbbbbwo.oo.",
      ".....owwwwwwwwbbbbwwo....",
      ".....oowwwwwwwwbbwwoo....",
      "....owwwbbbbwwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwwbbbbwoowwwwwwo...",
      "....ogwwwwwwowwogwwwgo...",
      ".....ooggwwowwogggggo....",
      ".....owwoooobbgooowwo....",
      ".....okko..okko..owwo....",
      "......oo....oo...okko....",
      "..................oo.....",
      ".....ssss......sssss.....",
      "......sssssssssssss......",
      ".........................",
      ".........................",
    ],
    [
      ".........................",
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoowwooooobbbwoowoo.",
      ".owwpowwwwwwwbbbbbbowwwo.",
      "..oo.owwwwwwwbbbbbbwo.oo.",
      ".....owwwwwwwwbbbbwwo....",
      ".....oowwwwwwwwbbwwoo....",
      "....owwwbbbbwwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwwbbbbwoowwwwwwo...",
      "....ogwwwwwwwowwgwwwgo...",
      ".....ooggwwwwowwggggo....",
      ".....owwooooobbooowwo....",
      ".....okko...okko.okko....",
      "......oo.....oo...oo.....",
      "....sssssssssssssssss....",
      "......sssssssssssss......",
      ".........................",
      ".........................",
    ],
    [
      ".........................",
      "......oo.........oo......",
      ".....ohho.......ohho.....",
      "....ooohoo.....oohoo.....",
      "..oowwoowwooooobbbwoowoo.",
      ".owwpowwwwwwwbbbbbbowwwo.",
      "..oo.owwwwwwwbbbbbbwo.oo.",
      ".....owwwwwwwwbbbbwwo....",
      ".....oowwwwwwwwbbwwoo....",
      "....owwwbbbbwwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwbbbbbbwwwwwwwwo...",
      "....owwwbbbbwoowwwwwwo...",
      "....ogwwwwwwwowwgwwwgo...",
      ".....ooggwwwwwowwgggo....",
      ".....owwoooogobboowwo....",
      ".....owwo....okko.okko...",
      ".....okko.....oo...oo....",
      "......oo.................",
      "....sssss......ssss......",
      "......sssssssssssss......",
      ".........................",
      ".........................",
    ],
  ];

  let enabled = false;
  let cowTextures = null;
  let stockUpdate = null;
  let waitTimer = null;

  function mirrorGrid(grid) {
    return grid.map((row) => row.split("").reverse().join(""));
  }

  function buildCowTextures() {
    if (cowTextures) return cowTextures;
    const PIXI = window.PIXI;
    if (!PIXI || typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_W * 3;
    canvas.height = FRAME_H * 4;
    const ctx = canvas.getContext("2d");
    const rows = [DOWN_FRAMES, LEFT_FRAMES, LEFT_FRAMES.map(mirrorGrid), UP_FRAMES];
    for (let dir = 0; dir < 4; dir += 1) {
      for (let frame = 0; frame < 3; frame += 1) {
        const grid = rows[dir][frame];
        const ox = frame * FRAME_W + DRAW_X;
        const oy = dir * FRAME_H + DRAW_Y;
        for (let y = 0; y < grid.length; y += 1) {
          const line = grid[y];
          for (let x = 0; x < line.length; x += 1) {
            const color = PALETTE[line[x]];
            if (!color) continue;
            ctx.fillStyle = color;
            ctx.fillRect(ox + x, oy + y, 1, 1);
          }
        }
      }
    }
    const base = typeof PIXI.BaseTexture.fromCanvas === "function"
      ? PIXI.BaseTexture.fromCanvas(canvas, PIXI.SCALE_MODES ? PIXI.SCALE_MODES.NEAREST : undefined)
      : new PIXI.BaseTexture(canvas);
    if (PIXI.SCALE_MODES) base.scaleMode = PIXI.SCALE_MODES.NEAREST;
    cowTextures = [[], [], []];
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        cowTextures[i][j] = new PIXI.Texture(base, new PIXI.Rectangle(i * FRAME_W, j * FRAME_H, FRAME_W, FRAME_H));
      }
    }
    return cowTextures;
  }

  function allCharacters() {
    const list = [];
    if (window.entities && typeof window.entities === "object") {
      for (const entity of Object.values(window.entities)) {
        if (entity && entity.type === "character") list.push(entity);
      }
    }
    if (window.character && window.character.type === "character" && !list.includes(window.character)) {
      list.push(window.character);
    }
    return list;
  }

  function restoreCharacter(sprite) {
    if (!sprite || !sprite._caracalCow) return;
    if (sprite.cxc) {
      for (const child of Object.values(sprite.cxc)) {
        if (child) child.renderable = true;
      }
    }
    delete sprite._caracalCow;
    if (!sprite.rip && typeof window.set_texture === "function") {
      sprite.cskin = null;
      const i = Number.isInteger(sprite.i) ? sprite.i : 1;
      const j = Number.isInteger(sprite.j) ? sprite.j : 0;
      try { window.set_texture(sprite, i, j); } catch (_) {}
    }
  }

  function applyCow(sprite) {
    if (!sprite || sprite.type !== "character" || sprite._destroyed) return;
    if (sprite.rip) {
      restoreCharacter(sprite);
      return;
    }
    const sheet = buildCowTextures();
    if (!sheet) return;
    if (sprite.cxc) {
      for (const child of Object.values(sprite.cxc)) {
        if (child) child.renderable = false;
      }
    }
    const i = Math.max(0, Math.min(2, Number.isInteger(sprite.i) ? sprite.i : 1));
    const j = Math.max(0, Math.min(3, Number.isInteger(sprite.j) ? sprite.j : 0));
    sprite.texture = sheet[i][j];
    sprite._caracalCow = true;
  }

  function wrappedUpdateSprite(sprite) {
    const result = stockUpdate.apply(this, arguments);
    if (enabled && sprite && sprite.type === "character") applyCow(sprite);
    return result;
  }

  function ensureHook() {
    if (typeof window.update_sprite !== "function" || !window.PIXI) return false;
    if (window.update_sprite !== wrappedUpdateSprite) {
      stockUpdate = window.update_sprite;
      window.update_sprite = wrappedUpdateSprite;
    }
    allCharacters().forEach(applyCow);
    return true;
  }

  function disable() {
    enabled = false;
    if (waitTimer) {
      clearInterval(waitTimer);
      waitTimer = null;
    }
    if (stockUpdate && window.update_sprite === wrappedUpdateSprite) {
      window.update_sprite = stockUpdate;
      stockUpdate = null;
    }
    allCharacters().forEach(restoreCharacter);
  }

  window.addEventListener("message", (message) => {
    if (message.source !== window.parent || !message.data || message.data.type !== "caracal-cow-models") return;
    if (!message.data.enabled) {
      disable();
      return;
    }
    enabled = true;
    if (!ensureHook() && !waitTimer) {
      waitTimer = setInterval(() => {
        if (!enabled) {
          clearInterval(waitTimer);
          waitTimer = null;
          return;
        }
        if (ensureHook()) {
          clearInterval(waitTimer);
          waitTimer = null;
        }
      }, 150);
    }
  });
}

module.exports = { installCowModels };
