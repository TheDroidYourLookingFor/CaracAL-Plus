"use strict";

/**
 * Runs inside the game page (Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. When enabled by the Live "Moo" theme, every
 * player character's model is swapped to a class-specific 3x4 pixel-art cow while
 * keeping nameplates, HP bars, stands, and effects intact; switching off restores the
 * original skins.
 */
function installCowModels() {
  const FRAME_W = 27;
  const FRAME_H = 36;
  const DRAW_X = 1;
  const DRAW_Y = 12;
  const BASE_PALETTE = {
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

  const CLASS_STYLES = {
    default: {
      palette: {},
      down: [],
      left: [],
      up: [],
    },
    warrior: {
      palette: { w: "#c47448", g: "#9e5530", b: "#472518", h: "#f5dc8e", p: "#e89a90", d: "#bf6d65", a: "#d93232", c: "#8f99a8" },
      down: [
        [8, 3, "ccccccccc"],
        [9, 4, "ccaaacc"],
        [8, 12, "aaaaaaaaa"],
      ],
      left: [
        [4, 4, "cccc"],
        [5, 5, "aa"],
        [5, 10, "aaa"],
      ],
      up: [
        [8, 3, "ccccccccc"],
        [8, 4, "caaaaaaac"],
      ],
    },
    priest: {
      palette: { w: "#fcfaff", g: "#e2ddf2", b: "#c98ed8", h: "#f7eccb", p: "#f7adc2", d: "#d97a97", a: "#ffe052", c: "#fff5b8" },
      down: [
        [9, -2, "aaaaaaa"],
        [8, -1, "accccccca"],
        [9, 0, "aaaaaaa"],
      ],
      left: [
        [3, -1, "aaaaa"],
        [2, 0, "accccca"],
        [3, 1, "aaaaa"],
      ],
      up: [
        [9, -2, "aaaaaaa"],
        [8, -1, "accccccca"],
        [9, 0, "aaaaaaa"],
      ],
    },
    ranger: {
      palette: { w: "#dfb276", g: "#bd8d52", b: "#6e4626", h: "#efe0b4", p: "#eb9ca0", d: "#c77378", a: "#2e994f", c: "#63d97c" },
      down: [
        [9, 1, "aaaaaaa"],
        [8, 2, "aaaccaaaa"],
        [8, 3, "aaaaaaaaa"],
        [15, 0, "cc"],
      ],
      left: [
        [4, 2, "aaaaa"],
        [3, 3, "aaacca"],
        [8, 1, "cc"],
        [5, 10, "aaa"],
      ],
      up: [
        [9, 1, "aaaaaaa"],
        [8, 2, "aaaaaaaaa"],
        [8, 3, "aaaccaaaa"],
      ],
    },
    mage: {
      palette: { w: "#4c5db3", g: "#344187", b: "#82caff", h: "#9cf2ff", p: "#d49de8", d: "#a86bc2", a: "#273170", c: "#ffd24d" },
      down: [
        [11, -4, "aaa"],
        [10, -3, "aaaaa"],
        [9, -2, "aaaaaaa"],
        [8, -1, "aaaaaaaaa"],
        [8, 0, "ccccccccc"],
        [7, 1, "aaaaaaaaaaa"],
      ],
      left: [
        [5, -2, "aaa"],
        [4, -1, "aaaaa"],
        [3, 0, "aaaaaaa"],
        [3, 1, "ccccccc"],
        [2, 2, "aaaaaaaaa"],
      ],
      up: [
        [11, -4, "aaa"],
        [10, -3, "aaaaa"],
        [9, -2, "aaaaaaa"],
        [8, -1, "aaaaaaaaa"],
        [8, 0, "ccccccccc"],
        [7, 1, "aaaaaaaaaaa"],
      ],
    },
    rogue: {
      palette: { w: "#525766", g: "#3a3e4a", b: "#d8dde8", h: "#cfd6e3", p: "#d9929e", d: "#b36876", a: "#1b1922", c: "#e03e52" },
      down: [
        [6, 6, "aaaaaaaaaaaaa"],
        [6, 7, "aaa.aaaaa.aaa"],
        [7, 12, "ccccccccccc"],
      ],
      left: [
        [2, 6, "aaaaaa"],
        [2, 7, "aa.aaa"],
        [5, 10, "cccc"],
      ],
      up: [
        [7, 11, "ccccccccccc"],
        [11, 12, "ccc"],
      ],
    },
    merchant: {
      palette: { w: "#f7f4ec", g: "#d9d3c6", b: "#2f2b36", h: "#e6d29c", p: "#f2a4b4", d: "#cf7488", a: "#d99b26", c: "#ffe066" },
      down: [
        [9, 1, "aaaaaaa"],
        [8, 2, "aacccaa"],
        [8, 12, "aaaaaaaaa"],
        [11, 13, "ccc"],
        [12, 14, "c"],
      ],
      left: [
        [4, 2, "aaaaa"],
        [3, 3, "aacca"],
        [5, 10, "aaa"],
        [4, 11, "cc"],
      ],
      up: [
        [9, 1, "aaaaaaa"],
        [8, 2, "aacccaa"],
      ],
    },
    paladin: {
      palette: { w: "#fff6dc", g: "#e6d4a8", b: "#d9a230", h: "#ffe678", p: "#f5abb8", d: "#d17a8c", a: "#f2bd35", c: "#54b4ff" },
      down: [
        [9, 0, "a.a.a.a"],
        [9, 1, "aaaaaaa"],
        [9, 2, "aacccaa"],
        [11, 13, "ccc"],
      ],
      left: [
        [4, 1, "a.a.a"],
        [4, 2, "aaaaa"],
        [4, 3, "accca"],
      ],
      up: [
        [9, 0, "a.a.a.a"],
        [9, 1, "aaaaaaa"],
        [9, 2, "aacccaa"],
      ],
    },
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
  const cowSheets = new Map();
  let stockUpdate = null;
  let stockCosmetics = null;
  let waitTimer = null;

  function mirrorGrid(grid) {
    return grid.map((row) => row.split("").reverse().join(""));
  }

  function normalizeRole(role) {
    const key = String(role || "").toLowerCase();
    return CLASS_STYLES[key] ? key : "default";
  }

  function drawOverlay(ctx, ox, oy, overlay, palette, mirror, bobY) {
    for (const [x0, y0, pixels] of overlay || []) {
      for (let k = 0; k < pixels.length; k += 1) {
        const ch = pixels[k];
        const color = palette[ch];
        if (!color) continue;
        const px = mirror ? 24 - (x0 + k) : x0 + k;
        ctx.fillStyle = color;
        ctx.fillRect(ox + px, oy + y0 + bobY, 1, 1);
      }
    }
  }

  function buildCowTextures(role) {
    const key = normalizeRole(role);
    if (cowSheets.has(key)) return cowSheets.get(key);
    const PIXI = window.PIXI;
    if (!PIXI || typeof document === "undefined") return null;
    const style = CLASS_STYLES[key];
    const palette = Object.assign({}, BASE_PALETTE, style.palette);
    const canvas = document.createElement("canvas");
    canvas.width = FRAME_W * 3;
    canvas.height = FRAME_H * 4;
    const ctx = canvas.getContext("2d");
    const rows = [
      { frames: DOWN_FRAMES, overlay: style.down, mirror: false },
      { frames: LEFT_FRAMES, overlay: style.left, mirror: false },
      { frames: LEFT_FRAMES.map(mirrorGrid), overlay: style.left, mirror: true },
      { frames: UP_FRAMES, overlay: style.up, mirror: false },
    ];
    for (let dir = 0; dir < 4; dir += 1) {
      const row = rows[dir];
      for (let frame = 0; frame < 3; frame += 1) {
        const grid = row.frames[frame];
        const ox = frame * FRAME_W + DRAW_X;
        const oy = dir * FRAME_H + DRAW_Y;
        for (let y = 0; y < grid.length; y += 1) {
          const line = grid[y];
          for (let x = 0; x < line.length; x += 1) {
            const color = palette[line[x]];
            if (!color) continue;
            ctx.fillStyle = color;
            ctx.fillRect(ox + x, oy + y, 1, 1);
          }
        }
        const bobY = frame === 1 ? 1 : 0;
        drawOverlay(ctx, ox, oy, row.overlay, palette, row.mirror, bobY);
      }
    }
    const base = typeof PIXI.BaseTexture.fromCanvas === "function"
      ? PIXI.BaseTexture.fromCanvas(canvas, PIXI.SCALE_MODES ? PIXI.SCALE_MODES.NEAREST : undefined)
      : new PIXI.BaseTexture(canvas);
    if (PIXI.SCALE_MODES) base.scaleMode = PIXI.SCALE_MODES.NEAREST;
    const textures = [[], [], []];
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        textures[i][j] = new PIXI.Texture(base, new PIXI.Rectangle(i * FRAME_W, j * FRAME_H, FRAME_W, FRAME_H));
      }
    }
    cowSheets.set(key, textures);
    return textures;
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

  function isKeptCowEquipment(cid, child) {
    if (!child) return false;
    if (cid.startsWith("wea")) return true;
    return child.stype === "hat" || child.stype === "a_hat" || child.stype === "wings" || child.stype === "s_wings";
  }

  function restoreCharacter(sprite) {
    if (!sprite || !sprite._caracalCow) return;
    if (sprite.cxc) {
      for (const child of Object.values(sprite.cxc)) {
        if (!child) continue;
        child.renderable = true;
        if (child._caracalCowHatShift) {
          child.y -= child._caracalCowHatShift;
          delete child._caracalCowHatShift;
        }
      }
    }
    delete sprite._caracalCow;
    if (!sprite.rip && typeof window.set_texture === "function") {
      sprite.cskin = null;
      const i = Number.isInteger(sprite.i) ? sprite.i : 1;
      const j = Number.isInteger(sprite.j) ? sprite.j : 0;
      try { window.set_texture(sprite, i, j); } catch (_) {}
    }
    if (typeof window.cosmetics_logic === "function") {
      try { window.cosmetics_logic(sprite); } catch (_) {}
    }
  }

  function applyCow(sprite) {
    if (!sprite || sprite.type !== "character" || sprite._destroyed) return;
    if (sprite.rip) {
      restoreCharacter(sprite);
      return;
    }
    const sheet = buildCowTextures(sprite.ctype);
    if (!sheet) return;
    const i = Math.max(0, Math.min(2, Number.isInteger(sprite.i) ? sprite.i : 1));
    const j = Math.max(0, Math.min(3, Number.isInteger(sprite.j) ? sprite.j : 0));
    const cowTexture = sheet[i][j];
    const PIXI = window.PIXI;
    let hasCopy = false;
    if (sprite.cxc) {
      for (const [cid, child] of Object.entries(sprite.cxc)) {
        if (!child) continue;
        if (child.stype === "copy") {
          hasCopy = true;
          child.renderable = true;
          child.texture = cowTexture;
          continue;
        }
        if (isKeptCowEquipment(cid, child)) {
          child.renderable = true;
          if ((child.stype === "hat" || child.stype === "a_hat") && !child._caracalCowHatShift) {
            child.y = (Number(child.y) || 0) + 4;
            child._caracalCowHatShift = 4;
          }
          continue;
        }
        child.renderable = false;
      }
    }
    sprite.texture = hasCopy && PIXI && PIXI.Texture && PIXI.Texture.EMPTY ? PIXI.Texture.EMPTY : cowTexture;
    sprite._caracalCow = normalizeRole(sprite.ctype);
  }

  function wrappedUpdateSprite(sprite) {
    const result = stockUpdate.apply(this, arguments);
    if (enabled && sprite && sprite.type === "character") applyCow(sprite);
    return result;
  }

  function wrappedCosmeticsLogic(sprite) {
    if (sprite && sprite.cxc) {
      for (const child of Object.values(sprite.cxc)) {
        if (child && child._caracalCowHatShift) {
          delete child._caracalCowHatShift;
        }
      }
    }
    const result = stockCosmetics.apply(this, arguments);
    if (enabled && sprite && sprite.type === "character") applyCow(sprite);
    return result;
  }

  function ensureHook() {
    if (typeof window.update_sprite !== "function" || !window.PIXI) return false;
    if (window.update_sprite !== wrappedUpdateSprite) {
      stockUpdate = window.update_sprite;
      window.update_sprite = wrappedUpdateSprite;
    }
    if (typeof window.cosmetics_logic === "function" && window.cosmetics_logic !== wrappedCosmeticsLogic) {
      stockCosmetics = window.cosmetics_logic;
      window.cosmetics_logic = wrappedCosmeticsLogic;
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
    if (stockCosmetics && window.cosmetics_logic === wrappedCosmeticsLogic) {
      window.cosmetics_logic = stockCosmetics;
      stockCosmetics = null;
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
