"use strict";

/**
 * Runs inside the game page (Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. It restyles the game's own floating text and hands
 * everything back when it is switched off. In the Live view the game's code calls it (hub-viewer-files.js), a playable
 * client gets its d_text wrapped.
 */
function installBattleText() {
  const FONT = "Inpin Hongmengti";
  const OUTLINE = "#14100c";
  const MERGE_MS = 450;
  const HIT_MEMORY_MS = 400;
  const LIMIT = 70;
  const PALETTE = {
    damage: "#ff8a3d", hurt: "#ff4646", heal: "#ff5fa5", hp: "#ff5fa5", mp: "#5f93ff", mana: "#5f93ff",
    gold: "#ffd23f", "+gold": "#ffd23f", crit: "#ffcf3a", evade: "#c3ced8", reflect: "#a99cff", stun: "#ffb03a",
    freeze: "#7fd6ff", burn: "#ff9a3d", poison: "#6fdc5c", burst: "#4fd0e6", sneak: "#5fd67a", sugar: "#ff8fb4",
    elixir: "#ff9a93", supershot: "#ff6f8c", quickpunch: "#9a8cff", mentalburst: "#7dc0ff", "1mxp": "#ffffff", xp: "#c79bff", loot: "#e8edf2",
  };
  const DEFAULTS = {
    size: 1, time: 1, icons: true, iconSize: 1, debuffs: true, combo: "×",
    damage: { show: true, size: 1, mark: "", color: "" }, crit: { show: true, size: 1, mark: "", color: "" }, hurt: { show: true, size: 1, mark: "", color: "" },
    heal: { show: true, size: 1, mark: "+", color: "" }, mp: { show: true, size: 1, mark: "+", color: "" }, gold: { show: true, size: 1, mark: "+", color: "" },
    loot: { show: true, size: 1, mark: "", color: "" }, xp: { show: true, size: 1, mark: "+", color: "" }, word: { show: true, size: 1, mark: "", color: "" },
  };
  let options = DEFAULTS;
  let enabled = false;
  let classColors = {};
  let focus = "";
  let font = null;
  let stock = null;
  let boundSocket = null;
  let frame = 0;
  let side = 1;
  let floats = [];
  let hits = [];
  let pendingCrit = null;
  const textures = new Map();

  const STROKE = 0.28;
  const SHEET = 2048;
  let sheet = null;
  const letters = new Map();
  /** Starts a picture for more letters. The full ones stay in use. */
  function newSheet() {
    const canvas = Object.assign(document.createElement("canvas"), { width: SHEET, height: SHEET });
    sheet = { base: PIXI.BaseTexture.fromCanvas(canvas), context: canvas.getContext("2d"), x: 0, y: 0, row: 0 };
  }
  /**
   * Letters are drawn once, outline and body apart, and kept on a picture that all numbers share. The body is white and
   * takes its color as a tint; only the gradient of a critical hit has letters of its own. A hit then costs no new picture.
   */
  function glyph(letter, pixels, fill) {
    if (!sheet) newSheet();
    const gradient = Array.isArray(fill);
    const key = pixels + (gradient ? fill.join() : "") + letter;
    if (letters.has(key)) return letters.get(key);
    const face = `${pixels}px "${FONT}", "Arial Black", sans-serif`;
    const metrics = PIXI.TextMetrics.measureFont(face);
    const line = pixels * STROKE;
    sheet.context.font = face;
    const advance = sheet.context.measureText(letter).width;
    const margin = Math.ceil(line / 2) + 3;
    const width = Math.ceil(advance) + margin * 2;
    const height = Math.ceil(metrics.fontSize) + margin * 2;
    if (sheet.x + width * 2 > SHEET) { sheet.x = 0; sheet.y += sheet.row; sheet.row = 0; }
    if (sheet.y + height > SHEET) newSheet();
    const { context, base } = sheet;
    const cut = (paint) => {
      const texture = new PIXI.Texture(base, new PIXI.Rectangle(sheet.x, sheet.y, width, height));
      context.save();
      context.beginPath();
      context.rect(sheet.x, sheet.y, width, height);
      context.clip();
      context.translate(sheet.x + margin, sheet.y + margin + metrics.ascent);
      context.font = face;
      paint();
      context.restore();
      sheet.x += width;
      return texture;
    };
    const outline = cut(() => {
      context.lineJoin = "round";
      context.strokeStyle = OUTLINE;
      context.lineWidth = line;
      context.strokeText(letter, 0, 0);
    });
    const body = cut(() => {
      context.fillStyle = "#ffffff";
      if (gradient) {
        const shade = context.createLinearGradient(0, -metrics.ascent, 0, metrics.descent);
        fill.forEach((color, index) => shade.addColorStop((index + 1) / (fill.length + 1), color));
        context.fillStyle = shade;
      }
      context.fillText(letter, 0, 0);
    });
    sheet.row = Math.max(sheet.row, height);
    base.update();
    const made = { outline, body, advance, margin, metrics, line };
    letters.set(key, made);
    return made;
  }
  const tints = new Map();
  /** The game also names colors in words, which only the canvas can translate. */
  function tintOf(color) {
    if (!tints.has(color)) {
      sheet.context.fillStyle = "#ffffff";
      sheet.context.fillStyle = color;
      tints.set(color, parseInt(sheet.context.fillStyle.slice(1), 16) || 0);
    }
    return tints.get(color);
  }
  /** Lays a text out from kept letters, with the middle of its foot at 0, 0. */
  function setLetters(box, text, size, fill) {
    const pixels = size > 24 ? 96 : 48;
    const word = Array.from(text || " ", (letter) => glyph(letter, pixels, fill));
    const { metrics, margin, line } = word[0];
    const scale = size / pixels;
    const length = word.reduce((sum, letter) => sum + letter.advance, 0);
    const tint = Array.isArray(fill) ? 0xffffff : tintOf(fill);
    while (box.children.length > word.length * 2) box.removeChildAt(box.children.length - 1).destroy();
    while (box.children.length < word.length * 2) box.addChild(new PIXI.Sprite());
    let x = -length / 2 - margin;
    word.forEach((letter, index) => {
      for (const [sprite, texture, color] of [[box.children[index], letter.outline, 0xffffff], [box.children[index + word.length], letter.body, tint]]) {
        sprite.texture = texture;
        sprite.tint = color;
        sprite.scale.set(scale);
        sprite.position.set(x * scale, -(metrics.fontSize + line / 2 + margin) * scale);
      }
      x += letter.advance;
    });
    box.wide = (length + line) * scale;
  }
  /** Draws the usual letters ahead, so that the first fight does not have to. */
  function warmLetters() {
    for (const letter of "0123456789,.+-×ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz !") glyph(letter, 48, "");
    const crit = options.crit.color;
    for (const letter of "0123456789,") {
      glyph(letter, 48, ["#fffbe0", crit || PALETTE.crit, crit || PALETTE.damage]);
      glyph(letter, 96, "");
    }
  }

  function readOptions(given, base) {
    const result = {};
    for (const [key, standard] of Object.entries(base)) {
      const value = given && typeof given === "object" ? given[key] : undefined;
      if (typeof standard === "object") result[key] = readOptions(value, standard);
      else if (typeof value !== typeof standard) result[key] = standard;
      else if (typeof standard === "number") result[key] = value >= 0.4 && value <= 3 ? value : standard;
      else if (key === "color") result[key] = /^#[0-9a-f]{6}$/i.test(value) ? value : standard;
      else result[key] = typeof standard === "string" ? value.slice(0, 4) : value;
    }
    return result;
  }
  const styleOf = (item) => options[item.crit ? "crit" : item.hurt ? "hurt" : item.kind];

  const easeOut = (p) => 1 - (1 - p) ** 3;
  const clamp = (value) => Math.max(0, Math.min(1, value));

  /** The text call carries no attacker, so remember recent hits and match them up. */
  function rememberHit(data) {
    if (!data || data.id === undefined) return;
    const amount = data.heal !== undefined ? Math.abs(data.heal) : data.damage;
    if (!(amount > 0)) return;
    const now = performance.now();
    hits = hits.filter((hit) => now - hit.at < HIT_MEMORY_MS).slice(-80);
    hits.push({ at: now, id: String(data.id), from: String(data.hid || ""), amount: Math.round(amount), heal: data.heal !== undefined, skill: data.splash ? "" : data.source });
  }
  function bindSocket() {
    const socket = window.socket;
    if (!socket || socket === boundSocket || typeof socket.on !== "function") return;
    if (boundSocket && typeof boundSocket.off === "function") boundSocket.off("hit", rememberHit);
    boundSocket = socket;
    socket.on("hit", rememberHit);
  }
  function takeHit(entity, amount, heal) {
    const id = String(entity.id !== undefined ? entity.id : entity.name || "");
    const index = hits.findIndex((hit) => hit.id === id && hit.heal === heal && Math.round(hit.amount) === amount);
    return index < 0 ? null : hits.splice(index, 1)[0];
  }

  function lookup(id) {
    const list = window.entities || {};
    if (list[id]) return list[id];
    const me = window.character;
    return me && (me.id === id || me.name === id) ? me : null;
  }

  const COINS = "coins";
  const ICON_DETAIL = 4;
  function iconTexture(skin) {
    if (!skin || !window.G) return null;
    if (textures.has(skin)) return textures.get(skin);
    let texture = null;
    try {
      const position = skin === COINS ? ["", 0, 0] : G.positions && G.positions[skin];
      const sheet = skin === COINS ? G.animations && G.animations.gold && { file: G.animations.gold.file, size: 20 } : position && G.imagesets && G.imagesets[position[0] || "pack_20"];
      if (sheet) {
        const base = PIXI.BaseTexture.fromImage(/^\/(?!\/|_alhub\/)/.test(sheet.file) ? "/_alhub" + sheet.file : sheet.file);
        if (!base.hasLoaded) return null;
        texture = PIXI.Texture.fromCanvas(cutIcon(base.source, position, sheet.size || 20));
      }
    } catch (_) {}
    textures.set(skin, texture);
    return texture;
  }
  function cutIcon(image, position, size) {
    const canvas = (width, height) => Object.assign(document.createElement("canvas"), { width, height });
    const art = canvas(size, size);
    const context = art.getContext("2d");
    context.drawImage(image, position[1] * size, position[2] * size, size, size, 0, 0, size, size);
    const pixels = context.getImageData(0, 0, size, size);
    const { data } = pixels;
    const queue = [];
    for (let i = 0; data[3] > 0 && i < size; i += 1) queue.push([i, 0], [i, size - 1], [0, i], [size - 1, i]);
    const seen = new Set();
    while (queue.length) {
      const [x, y] = queue.pop();
      const at = (y * size + x) * 4;
      if (x < 0 || y < 0 || x >= size || y >= size || seen.has(at)) continue;
      seen.add(at);
      if (data[at + 3] && Math.max(data[at], data[at + 1], data[at + 2]) > 24) continue;
      data[at + 3] = 0;
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    context.putImageData(pixels, 0, 0);
    let [left, top, right, bottom] = [size, size, -1, -1];
    for (let i = 0; i < size * size; i += 1) {
      if (!data[i * 4 + 3]) continue;
      left = Math.min(left, i % size); right = Math.max(right, i % size);
      top = Math.min(top, Math.floor(i / size)); bottom = Math.max(bottom, Math.floor(i / size));
    }
    if (right < 0) [left, top, right, bottom] = [0, 0, size - 1, size - 1];
    const small = canvas(right - left + 3, bottom - top + 3);
    const edge = small.getContext("2d");
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) edge.drawImage(art, dx - left, dy - top);
    edge.globalCompositeOperation = "source-in";
    edge.fillStyle = OUTLINE;
    edge.fillRect(0, 0, small.width, small.height);
    edge.globalCompositeOperation = "source-over";
    edge.drawImage(art, 1 - left, 1 - top);
    const large = canvas(small.width * ICON_DETAIL, small.height * ICON_DETAIL);
    const enlarge = large.getContext("2d");
    enlarge.imageSmoothingEnabled = false;
    enlarge.drawImage(small, 0, 0, large.width, large.height);
    return large;
  }
  const first = (skin) => (Array.isArray(skin) ? skin[0] : skin);
  function skillSkin(skill) {
    if (!skill || skill === "attack" || !window.G) return "";
    const id = skill === "burn" ? "burned" : skill;
    return first((G.skills && G.skills[id] && G.skills[id].skin) || (G.conditions && G.conditions[id] && G.conditions[id].skin)) || "";
  }
  /** What restored the amount: the potion that gives as much, or else the regeneration skill. */
  function potionSkin(kind, amount) {
    const potion = Object.values((window.G && G.items) || {}).find((item) => item.type === "pot" && item.gives && item.gives.some(([stat, given]) => stat === kind && given === amount));
    return potion ? potion.skin : skillSkin("regen_" + kind);
  }
  const skinOf = (item) => (item.kind === "gold" ? COINS : item.skin || skillSkin(item.skill));
  function iconSprite(texture, size) {
    const sprite = new PIXI.Sprite(texture);
    sprite.scale.set(size / Math.max(texture.width, texture.height));
    return sprite;
  }
  /** Loads the sheets ahead, so that the first icons are not missing. */
  function warmIcons() {
    for (const list of [window.G && G.skills, window.G && G.conditions]) Object.values(list || {}).forEach((entry) => iconTexture(first(entry.skin)));
    iconTexture(COINS);
    for (const { load, file } of Object.values((window.G && G.imagesets) || {})) if (load) PIXI.BaseTexture.fromImage(/^\/(?!\/|_alhub\/)/.test(file) ? "/_alhub" + file : file);
    iconTexture(potionSkin("hp", 200));
  }

  const DEBUFFS = ["stunned", "deepfreezed", "fingered", "frozen", "scared"];
  const DEBUFF_SKILLS = { tangled: "entangle", fingered: "4fingers" };
  const isDebuff = (key) => key !== "penalty_cd" && (DEBUFFS.includes(key) || Boolean(G.conditions && G.conditions[key] && G.conditions[key].debuff));
  const debuffRows = new Map();
  let debuffTimer = 0, wanted = false;
  function dropDebuffRow(entity) {
    const row = debuffRows.get(entity);
    debuffRows.delete(entity);
    if (row && row.node && !row.node._destroyed) row.node.destroy({ children: true });
  }
  function watchDebuffs() {
    if (!window.G || !window.map) return;
    const here = new Set(Object.values(window.entities || {}).concat(window.character || []).filter((entity) => entity && !entity.dead && !entity._destroyed && typeof entity.addChild === "function"));
    for (const entity of debuffRows.keys()) if (!here.has(entity)) dropDebuffRow(entity);
    for (const entity of here) {
      const keys = Object.keys(entity.s || {}).filter((key) => entity.s[key] && isDebuff(key));
      let row = debuffRows.get(entity);
      if (!row) debuffRows.set(entity, row = { known: keys, shown: "", node: null });
      const skins = keys.map((key) => skillSkin(DEBUFF_SKILLS[key]) || skillSkin(key)).filter(Boolean);
      for (const key of keys) {
        if (row.known.includes(key)) continue;
        const name = String((G.conditions[key] && G.conditions[key].name) || key).toUpperCase();
        add({ kind: "word", text: name, color: PALETTE.stun, weight: 0.9, skin: skillSkin(DEBUFF_SKILLS[key]) || skillSkin(key) }, entity, get_x(entity), get_y(entity) - (entity.aheight || entity.height || 14) - 4);
      }
      row.known = keys;
      const pictures = skins.map(iconTexture).filter(Boolean);
      const size = Math.min(24, 10 * options.size * options.iconSize);
      const shown = pictures.length ? skins.join() + size + pictures.length : "";
      if (shown === row.shown && !(row.node && row.node._destroyed)) continue;
      row.shown = shown;
      if (row.node && !row.node._destroyed) row.node.destroy({ children: true });
      row.node = null;
      if (!pictures.length) continue;
      row.node = new PIXI.Container();
      pictures.forEach((texture, index) => {
        const icon = iconSprite(texture, size);
        icon.anchor.set(0.5, 0);
        icon.x = (index - (pictures.length - 1) / 2) * (size + 1);
        row.node.addChild(icon);
      });
      row.node.y = 2;
      entity.addChild(row.node);
    }
  }
  /** Asleep views look for nothing; after waking, what is already there gets its icon but no word. */
  function syncDebuffs() {
    const scan = enabled && options.icons && options.debuffs && !window.__piViewPaused;
    if (scan && !debuffTimer) debuffTimer = setInterval(() => { try { watchDebuffs(); } catch (_) {} }, 200);
    if (scan || !debuffTimer) return;
    clearInterval(debuffTimer);
    debuffTimer = 0;
    for (const entity of [...debuffRows.keys()]) dropDebuffRow(entity);
  }

  window.__piBattleActivity = syncDebuffs;

  function resolveColor(name) {
    if (!name) return "#e8edf2";
    if (PALETTE[name]) return PALETTE[name];
    const named = window.colors && window.colors[name];
    const value = String(named || name);
    if (window.colors && window.colors.heal && value === window.colors.heal) return PALETTE.heal;
    if (value === "red") return PALETTE.damage;
    if (value === "green") return PALETTE.heal;
    const match = /^#([0-9a-f]{6})$/i.exec(value);
    if (!match) return value;
    const channels = [0, 2, 4].map((at) => parseInt(match[1].slice(at, at + 2), 16));
    const light = channels[0] * 0.3 + channels[1] * 0.59 + channels[2] * 0.11;
    const lift = light < 140 ? (140 - light) / (255 - light) : 0;
    return "#" + channels.map((c) => Math.round(c + (255 - c) * lift).toString(16).padStart(2, "0")).join("");
  }

  /** Turns the game's text call into one of our events. */
  function read(message, target, args) {
    const text = String(message);
    if (args && args.piKind === "loot") return { kind: "loot", text, color: PALETTE.loot, skin: args.piSkin };
    if (args && args.piKind === "xp") return { kind: "xp", amount: Number(text), sign: "+", color: PALETTE.xp };
    const color = (args && args.color) || "";
    const number = /^([+-])\s?([\d,]+)$/.exec(text.trim());
    if (color === "crit" && /^[\d.]+x$/i.test(text.trim())) {
      pendingCrit = { target, at: performance.now() };
      return null;
    }
    if (!number) return { kind: "word", text: text.toUpperCase() === "OOPS" ? "MISS" : text, color: resolveColor(color), weight: args && args.size === "huge" ? 1.25 : 1 };
    const amount = Number(number[2].replace(/,/g, ""));
    if (number[1] === "+") {
      const tone = resolveColor(color);
      const kind = tone === PALETTE.mp ? "mp" : tone === PALETTE.gold ? "gold" : "heal";
      const hit = kind === "heal" && target.name !== undefined ? takeHit(target, amount, true) : null;
      return { kind, amount, sign: "+", color: tone, from: hit && hit.from, skill: hit && hit.skill,
        skin: args && (args.s === "hp" || args.s === "mp") ? potionSkin(args.s, amount) : "" };
    }
    if (resolveColor(color) === PALETTE.gold) return { kind: "gold", amount, sign: "-", color: PALETTE.gold };
    const hit = takeHit(target, amount, false);
    const attacker = hit && lookup(hit.from);
    const crit = Boolean(pendingCrit && pendingCrit.target === target && performance.now() - pendingCrit.at < 60);
    pendingCrit = null;
    return { kind: "damage", amount, sign: "-", crit, hurt: target.type === "character", from: hit && hit.from, skill: hit && hit.skill,
      color: target.type === "character" ? PALETTE.hurt : (attacker && classColors[String(attacker.ctype || "").toLowerCase()]) || PALETTE.damage };
  }

  function label(item) {
    if (item.kind === "word" || item.kind === "loot") return item.text;
    const mark = item.sign === "+" || item.kind === "damage" ? styleOf(item).mark : "";
    return mark + (/^[+-]?$/.test(mark) ? "" : " ") + Math.round(item.amount).toLocaleString("en-US") + (item.kind === "xp" ? " XP" : item.hits > 1 ? " " + options.combo + item.hits : "");
  }
  const fontSize = (item) => Math.min(48, naturalSize(item) * options.size * styleOf(item).size);
  function naturalSize(item) {
    if (item.kind === "word") return 11 * item.weight;
    if (item.kind === "loot") return 8;
    const base = item.kind === "damage" ? 11 : item.kind === "heal" ? 10.5 : 8.5;
    const size = base * (1 + Math.min(0.35, Math.max(0, Math.log10(Math.max(1, item.amount)) - 2.5) * 0.14));
    return (item.crit ? size * 1.4 : size) * (item.mine ? 1 : 0.86);
  }
  function draw(item) {
    const size = fontSize(item);
    const chosen = styleOf(item).color;
    const fill = item.crit ? ["#fffbe0", chosen || PALETTE.crit, chosen || item.color] : chosen || item.color;
    if (!item.node) {
      item.node = new PIXI.Container();
      item.label = new PIXI.Container();
      item.node.addChild(item.label);
      const texture = options.icons ? iconTexture(skinOf(item)) : null;
      if (texture) {
        item.icon = iconSprite(texture, 1);
        item.icon.anchor.set(1, 1);
        item.node.addChild(item.icon);
      }
      const layer = window.text_layer;
      if (layer) {
        if (window.use_layers) item.node.parentGroup = layer;
        else item.node.displayGroup = layer;
      }
      window.map.addChild(item.node);
    }
    setLetters(item.label, label(item), size, fill);
    item.width = item.label.wide;
    item.height = size;
    if (item.icon) {
      const texture = item.icon.texture;
      const largest = size * 1.1 * options.iconSize;
      item.icon.scale.set(largest / Math.max(texture.width, texture.height));
      const edge = item.icon.width;
      item.label.x = edge / 2;
      item.icon.x = edge / 2 - item.width / 2 - 1;
      item.icon.y = (item.icon.height - size * 1.15) / 2;
      item.width += edge + 1;
    }
  }

  let area = null;
  let areaAt = 0;
  function visibleArea() {
    if (performance.now() - areaAt < 100) return area;
    areaAt = performance.now();
    area = null;
    const transform = window.map?.worldTransform;
    if (!transform || !(transform.a > 0 && transform.d > 0)) return null;
    const rect = (x, y, width, height) => ({
      left: (x - transform.tx) / transform.a, top: (y - transform.ty) / transform.d,
      right: (x + width - transform.tx) / transform.a, bottom: (y + height - transform.ty) / transform.d,
    });
    const screen = window.renderer?.screen || window;
    const view = rect(0, 0, screen.width || window.innerWidth, screen.height || window.innerHeight);
    const blocked = [];
    function reserve(node) {
      if (!node?.visible || node._destroyed || !node.parent) return;
      const bounds = node.getBounds(true);
      if (bounds.width && bounds.height) blocked.push(rect(bounds.x, bounds.y, bounds.width, bounds.height));
    }
    reserve(window.character?.name_tag);
    for (const entity of Object.values(window.entities || {})) reserve(entity?.name_tag);
    for (const row of debuffRows.values()) reserve(row.node);
    area = { view, blocked };
    return area;
  }

  /** Where the text comes to rest: alternate sides, then step around whatever is already there. */
  function place(item, moving) {
    const wide = ["word", "gold", "loot", "xp"].includes(item.kind) ? 0 : item.kind === "damage" ? (item.crit ? 9 : 17) : 11;
    if (wide && !moving) side = -side;
    const start = moving ? { x: item.dx, y: item.dy } : { x: side * (wide + Math.random() * wide * 0.5), y: item.kind === "word" ? -13 : item.kind === "damage" ? -5 : -9 };
    const busy = floats.filter((other) => other !== item && Math.abs(other.x - item.x) < 140 && Math.abs(other.y - item.y) < 110);
    const { view, blocked } = visibleArea() || { view: null, blocked: [] };
    const covered = (dx, dy) => blocked.some((box) => item.x + dx - item.width / 2 < box.right && item.x + dx + item.width / 2 > box.left
      && item.y + dy - item.height < box.bottom && item.y + dy > box.top);
    const free = (dx, dy) => !covered(dx, dy) && busy.every((other) => Math.abs(item.x + dx - other.x - other.dx) > (item.width + other.width) * 0.5
      || Math.abs(item.y + dy - other.y - other.dy) > (item.height + other.height) * 0.5);
    const step = item.height * 0.9;
    let best = start;
    search: for (let ring = 0; ring < 8; ring += 1) {
      for (const lean of [0, 1, -1]) {
        const dx = start.x + lean * item.width * 0.5;
        const dy = start.y - ring * step;
        if (free(dx, dy)) { best = { x: dx, y: dy }; break search; }
      }
    }
    if (view && item.x > view.left && item.x < view.right && item.y > view.top && item.y < view.bottom + item.height) {
      const half = item.width / 2 + 2;
      best.x = Math.max(view.left + half - item.x, Math.min(view.right - half - item.x, best.x));
      best.y = Math.max(view.top + item.height * 2 - item.y, best.y);
    }
    item.dx = best.x;
    item.dy = best.y;
  }

  function add(event, target, x, y) {
    if (!styleOf(event).show) return;
    const now = performance.now();
    const me = window.character && window.character.name;
    const mine = !event.from || event.from === focus || event.from === me || (target && target.name === focus);
    const key = event.kind === "word" ? "word:" + event.text : event.kind + ":" + (event.from || "");
    const same = floats.find((item) => item.target === target && target && item.key === key && now - item.touched < MERGE_MS && (item.kind === "word" || (item.hits < 30 && Boolean(item.crit) === Boolean(event.crit))));
    if (same) {
      same.touched = now;
      same.pop = now;
      same.life = Math.max(same.life, now - same.born + 850 * options.time);
      if (event.kind === "word") return;
      same.amount += event.amount;
      same.hits += 1;
      const width = same.width;
      draw(same);
      if (same.width > width + 1) place(same, true);
      return;
    }
    if (floats.length >= LIMIT) {
      const victim = floats.find((item) => !important(item));
      if (!victim && !important(event)) return;
      remove(victim || floats[0]);
    }
    const item = { ...event, key, target, mine, x, y, hits: 1, born: now, pop: now, touched: now,
      life: (event.kind === "loot" ? 2200 : event.crit ? 1500 : event.kind === "word" ? 1300 : 1100) * options.time };
    draw(item);
    place(item);
    floats.push(item);
    pose(item, now);
    if (!frame && !inFrame()) frame = requestAnimationFrame(tick);
  }
  function remove(item) {
    floats = floats.filter((other) => other !== item);
    if (!item.node || item.node._destroyed) return;
    item.node.destroy({ children: true });
  }
  function pose(item, now) {
    const p = clamp((now - item.born) / item.life);
    const popMs = item.crit ? 230 : 150;
    const pop = clamp((now - item.pop) / popMs);
    const peak = item.crit ? 0.75 : 0.32;
    const swell = pop < 0.3 ? easeOut(pop / 0.3) : (1 - (pop - 0.3) / 0.7) ** 2;
    const flight = easeOut(clamp(p / 0.35));
    const arc = item.kind === "damage" ? Math.sin(Math.min(1, p / 0.5) * Math.PI) * 9 : 0;
    const drift = item.kind === "damage" ? -4 * p : -12 * p;
    item.node.x = item.x + item.dx * flight;
    item.node.y = item.y + item.dy * flight - arc + drift;
    item.node.scale.set(1 + peak * swell);
    item.node.rotation = item.crit ? Math.sin(clamp((now - item.pop) / 260) * Math.PI * 4) * 0.07 * (1 - pop) : 0;
    item.node.alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    return p < 1;
  }
  function important(item) {
    return item.crit || item.kind === "heal";
  }

  /** The Live view's copy of the game moves the texts itself, right before it draws. */
  const inFrame = () => Boolean(window.piViewerFiles?.["/js/game.js"]);
  function move() {
    const now = performance.now();
    for (const item of floats.slice()) {
      if (item.node._destroyed || !item.node.parent || !pose(item, now)) remove(item);
    }
  }
  function tick() {
    move();
    frame = floats.length ? requestAnimationFrame(tick) : 0;
  }
  window.piFrame = move;

  /** Shows a text of the game in our way. False leaves it to the game. */
  function takeText(message, x, y, args) {
    if (!enabled || !window.map || window.no_graphics || window.paused) return false;
    try {
      const target = x && typeof x === "object" ? x : null;
      if (target && target._destroyed) return true;
      const call = (target ? y : args) || {};
      if (call.dont_animate || call.parent || typeof message === "object") return false;
      const trimmed = String(message).trim();
      if (call.piKind !== "loot" && call.piKind !== "xp" && !/^([+-])\s?([\d,]+)$/.test(trimmed) &&
          !(call.color === "crit" && /^[\d.]+x$/i.test(trimmed)) &&
          (target?.npc || trimmed.length > 16 || /\s+\S+\s+/.test(trimmed) || /[a-z]{2}/.test(trimmed))) return false;
      const event = read(message, target || {}, call);
      if (!event) return true;
      let left = target ? get_x(target) : Number(x);
      let top = target ? get_y(target) - (target.aheight || target.height || 14) - 4 : Number(y);
      if (call.y) top -= call.y;
      if (!Number.isFinite(left) || !Number.isFinite(top)) return false;
      add(event, target, left, top);
      if (call.s && typeof window.sfx === "function") window.sfx(call.s, left, top);
      return true;
    } catch (_) {
      return false;
    }
  }
  function battleText(message, x, y, args) {
    return takeText(message, x, y, args) ? undefined : stock.apply(this, arguments);
  }

  /** One of everything above the watched character, so that a setting can be judged in place. */
  function showSamples() {
    const target = lookup(focus);
    if (!target || !window.map) return;
    [
      { kind: "damage", amount: 1240, sign: "-", color: PALETTE.damage, skill: "cleave" }, { kind: "damage", amount: 3580, sign: "-", crit: true, color: PALETTE.damage },
      { kind: "heal", amount: 860, sign: "+", color: PALETTE.heal, skill: "heal" }, { kind: "damage", amount: 620, sign: "-", color: PALETTE.hurt, hurt: true, from: "sample" },
      { kind: "damage", amount: 640, sign: "-", color: PALETTE.hurt, hurt: true, from: "sample" }, { kind: "mp", amount: 300, sign: "+", color: PALETTE.mp, skin: potionSkin("mp", 300) },
      { kind: "gold", amount: 266, sign: "+", color: PALETTE.gold }, { kind: "word", text: "MISS", color: PALETTE.evade, weight: 1 },
    ].forEach((sample, index) => setTimeout(() => {
      if (enabled && window.map && !target._destroyed) add(sample, target, get_x(target), get_y(target) - (target.aheight || target.height || 14) - 4);
    }, index * 180));
  }

  window.addEventListener("message", async (message) => {
    if (message.source !== window.parent || !message.data || message.data.type !== "caracal-battle-text") return;
    classColors = message.data.colors || {};
    focus = String(message.data.focus || "");
    options = readOptions(message.data.options, DEFAULTS);
    wanted = Boolean(message.data.enabled);
    if (!wanted) {
      enabled = false;
      syncDebuffs();
      floats.slice().forEach(remove);
      window.piText = null;
      if (stock && window.d_text === battleText) window.d_text = stock;
      return;
    }
    if (typeof window.d_text !== "function" || !window.PIXI) return;
    bindSocket();
    if (!font) {
      font = new FontFace(FONT, "url(/fonts/inpin-hongmengti.ttf)");
      document.fonts.add(font);
      try { await font.load(); } catch (_) {}
      if (!wanted) return;
    }
    if (window.piViewerFiles?.["/js/functions.js"]) window.piText = takeText;
    else if (window.d_text !== battleText) {
      stock = window.d_text;
      window.d_text = battleText;
    }
    if (!enabled) {
      warmIcons();
      warmLetters();
    }
    enabled = true;
    syncDebuffs();
    if (message.data.samples) showSamples();
  });
}

module.exports = { installBattleText };
