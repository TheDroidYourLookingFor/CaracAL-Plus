"use strict";

/**
 * Runs inside the game page (Live Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. Renders an optional HD-2D / 2.5D perspective view
 * using strictly Adventure Land's own live 2D map tiles, spritesheets, effects, and geometry.
 */
function installHubView3D() {
  const DEFAULTS = { tilt: 36, yaw: 0, zoom: 1.0, walls: false, shadows: true, fog: true };
  const GROUND_SIZE = 1536;
  const RANGE = 720;

  let enabled = false;
  let options = { ...DEFAULTS };
  let focus = "";
  let canvas = null;
  let gl = null;
  let program = null;
  let locs = null;
  let vbo = null;
  let raf = 0;
  let groundRT = null;
  let groundTex = null;
  let groundOrigin = { map: "", x: NaN, y: NaN, water: -1, at: 0 };
  let shadowTex = null;
  let wallVerts = new Float32Array(0);
  let wallKey = "";
  let sourceTex = new WeakMap();
  const ownedTex = new Set();

  const VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    attribute vec4 aColor;
    uniform mat4 uMvp;
    varying vec2 vUv;
    varying vec4 vColor;
    varying float vDepth;
    void main() {
      vec4 clip = uMvp * vec4(aPos, 1.0);
      gl_Position = clip;
      vUv = aUv;
      vColor = aColor;
      vDepth = clip.z / max(clip.w, 0.0001);
    }
  `;
  const FS = `
    precision mediump float;
    uniform sampler2D uTex;
    uniform float uShade;
    uniform float uFog;
    uniform vec3 uFogColor;
    varying vec2 vUv;
    varying vec4 vColor;
    varying float vDepth;
    void main() {
      vec4 c = texture2D(uTex, vUv) * vColor;
      if (c.a < 0.04) discard;
      vec3 rgb = c.rgb * uShade;
      if (uFog > 0.5) {
        float f = clamp((vDepth - 0.86) / 0.13, 0.0, 1.0);
        rgb = mix(rgb, uFogColor, f * 0.6);
      }
      gl_FragColor = vec4(rgb, c.a);
    }
  `;

  function clamp(v, lo, hi, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  }

  function readOptions(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    return {
      tilt: clamp(o.tilt, 18, 65, DEFAULTS.tilt),
      yaw: clamp(o.yaw, -35, 35, DEFAULTS.yaw),
      zoom: clamp(o.zoom, 0.5, 2.0, DEFAULTS.zoom),
      walls: o.walls === true,
      shadows: o.shadows !== false,
      fog: o.fog !== false,
    };
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        out[col * 4 + row] =
          a[row] * b[col * 4] +
          a[4 + row] * b[col * 4 + 1] +
          a[8 + row] * b[col * 4 + 2] +
          a[12 + row] * b[col * 4 + 3];
      }
    }
    return out;
  }

  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    const m = new Float32Array(16);
    m[0] = f / Math.max(0.01, aspect);
    m[5] = f;
    m[10] = (far + near) * nf;
    m[11] = -1;
    m[14] = 2 * far * near * nf;
    return m;
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    const xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    const m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
    m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
    m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
    m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[15] = 1;
    return m;
  }

  function compile(type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    return shader;
  }

  function createTexture(nearest = true) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const mode = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mode);
    ownedTex.add(tex);
    return tex;
  }

  function buildShadowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    g.addColorStop(0, "rgba(0,0,0,0.48)");
    g.addColorStop(0.65, "rgba(0,0,0,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = createTexture(false);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    return tex;
  }

  function initGL() {
    if (canvas && gl) return true;
    const view = window.renderer?.view;
    if (!view || !view.parentNode) return false;
    canvas = document.createElement("canvas");
    canvas.id = "pi-hub-view-3d";
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;image-rendering:pixelated;";
    view.parentNode.insertBefore(canvas, view.nextSibling);
    gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) {
      canvas.remove();
      canvas = null;
      return false;
    }
    const vs = compile(gl.VERTEX_SHADER, VS);
    const fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) { teardown(); return false; }
    program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { teardown(); return false; }
    locs = {
      aPos: gl.getAttribLocation(program, "aPos"),
      aUv: gl.getAttribLocation(program, "aUv"),
      aColor: gl.getAttribLocation(program, "aColor"),
      uMvp: gl.getUniformLocation(program, "uMvp"),
      uShade: gl.getUniformLocation(program, "uShade"),
      uFog: gl.getUniformLocation(program, "uFog"),
      uFogColor: gl.getUniformLocation(program, "uFogColor"),
      uTex: gl.getUniformLocation(program, "uTex"),
    };
    vbo = gl.createBuffer();
    groundTex = createTexture(true);
    shadowTex = buildShadowTexture();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    return true;
  }

  function teardown() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (window.renderer?.view) window.renderer.view.style.visibility = "";
    for (const tex of ownedTex) {
      try { gl?.deleteTexture(tex); } catch (_) {}
    }
    ownedTex.clear();
    sourceTex = new WeakMap();
    try { groundRT?.destroy(true); } catch (_) {}
    groundRT = null;
    try { if (vbo) gl?.deleteBuffer(vbo); } catch (_) {}
    try { if (program) gl?.deleteProgram(program); } catch (_) {}
    groundTex = shadowTex = vbo = program = locs = null;
    if (canvas) { canvas.remove(); canvas = null; }
    gl = null;
    groundOrigin = { map: "", x: NaN, y: NaN, water: -1, at: 0 };
    wallVerts = new Float32Array(0);
    wallKey = "";
  }

  function watchedEntity() {
    if (window.character && !window.character._destroyed) return window.character;
    if (window.observing && !window.observing._destroyed) return window.observing;
    if (focus && window.entities?.[focus]) return window.entities[focus];
    return null;
  }

  function entityPos(entity) {
    const x = typeof window.get_x === "function" ? window.get_x(entity) : Number(entity?.x);
    const y = typeof window.get_y === "function" ? window.get_y(entity) : Number(entity?.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  function isDynamicMapChild(child, tileSet) {
    if (!child || child._destroyed) return false;
    if (tileSet && tileSet.has(child)) return false;
    if (child === window.dtile || child === window.wtile || child === window.ftile || child === window.ftile2 || child === window.ftile3 || child === window.tiles) return false;
    if (child.tilePosition) return false;
    if (window.text_layer && (child.parentGroup === window.text_layer || child.displayGroup === window.text_layer)) return true;
    if (window.animation_layer && (child.parentGroup === window.animation_layer || child.displayGroup === window.animation_layer)) return true;
    if (window.player_layer && (child.parentGroup === window.player_layer || child.displayGroup === window.player_layer)) return true;
    if (window.monster_layer && (child.parentGroup === window.monster_layer || child.displayGroup === window.monster_layer)) return true;
    return false;
  }

  function textureForSource(base) {
    const src = base?.source;
    if (!src) return null;
    const isImg = typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement;
    if (isImg && (!src.complete || !src.naturalWidth)) return null;
    const w = src.naturalWidth || src.width || base.realWidth || base.width || 0;
    const h = src.naturalHeight || src.height || base.realHeight || base.height || 0;
    if (!(w > 0 && h > 0)) return null;
    let entry = sourceTex.get(src);
    const dirty = base.dirtyId || 0;
    if (!entry) {
      entry = { tex: createTexture(true), w, h, dirty: -1 };
      sourceTex.set(src, entry);
    }
    if (entry.dirty !== dirty) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, entry.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        entry.w = w;
        entry.h = h;
        entry.dirty = dirty;
      } catch (_) {
        return null;
      }
    }
    return entry;
  }

  function captureGround(camX, camY, tileSet) {
    if (!window.map || !window.renderer || !window.PIXI) return false;
    const mapName = String(window.current_map || "");
    const water = Number(window.last_water_frame || 0);
    const now = performance.now();
    const moved = Math.hypot(camX - groundOrigin.x, camY - groundOrigin.y);
    const waterChanged = groundOrigin.water !== water && now - groundOrigin.at >= 400;
    if (groundOrigin.map === mapName && moved < 120 && !waterChanged) return true;

    if (!groundRT) groundRT = PIXI.RenderTexture.create(GROUND_SIZE, GROUND_SIZE, PIXI.SCALE_MODES.NEAREST, 1);
    const hidden = [];
    const hide = (node) => {
      if (node && !node._destroyed && node.renderable !== false) {
        node.renderable = false;
        hidden.push(node);
      }
    };
    for (const e of Object.values(window.entities || {})) hide(e);
    if (window.character) hide(window.character);
    for (const c of Object.values(window.chests || {})) hide(c);
    for (const p of Object.values(window.projectiles || {})) hide(p);
    for (const child of window.map.children || []) {
      if (!child || child._destroyed) continue;
      if (isDynamicMapChild(child, tileSet)) hide(child);
      else if (typeof PIXI.Graphics === "function" && child instanceof PIXI.Graphics) hide(child);
    }

    const oldX = window.map.x, oldY = window.map.y, oldSX = window.map.scale.x, oldSY = window.map.scale.y;
    const gx = Math.round(camX), gy = Math.round(camY);
    try {
      window.map.scale.set(1, 1);
      window.map.position.set(GROUND_SIZE / 2 - gx, GROUND_SIZE / 2 - gy);
      window.renderer.render(window.map, groundRT, true);
      const extracted = window.renderer.extract.canvas(groundRT);
      gl.bindTexture(gl.TEXTURE_2D, groundTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, extracted);
      groundOrigin = { map: mapName, x: gx, y: gy, water, at: now };
    } catch (_) {
      return false;
    } finally {
      window.map.position.set(oldX, oldY);
      window.map.scale.set(oldSX, oldSY);
      for (const node of hidden) node.renderable = true;
    }
    return true;
  }

  function rebuildWalls(mapName, gx, gy) {
    const key = mapName + ":" + gx + ":" + gy;
    if (wallKey === key) return;
    wallKey = key;
    const geo = window.G?.geometry?.[mapName];
    if (!geo) { wallVerts = new Float32Array(0); return; }
    const half = GROUND_SIZE / 2;
    const h = 10;
    const tris = [];
    const pushQuad = (x1, y1, x2, y2) => {
      const u1 = Math.max(0.002, Math.min(0.998, (x1 - gx + half) / GROUND_SIZE));
      const v1 = Math.max(0.002, Math.min(0.998, (y1 - gy + half) / GROUND_SIZE));
      const u2 = Math.max(0.002, Math.min(0.998, (x2 - gx + half) / GROUND_SIZE));
      const v2 = Math.max(0.002, Math.min(0.998, (y2 - gy + half) / GROUND_SIZE));
      const vt = Math.max(0.002, v1 - 0.008);
      const vt2 = Math.max(0.002, v2 - 0.008);
      tris.push(
        x1, -y1, 0, u1, v1, 1, 1, 1, 1,
        x2, -y2, 0, u2, v2, 1, 1, 1, 1,
        x2, -y2, h, u2, vt2, 1, 1, 1, 1,
        x1, -y1, 0, u1, v1, 1, 1, 1, 1,
        x2, -y2, h, u2, vt2, 1, 1, 1, 1,
        x1, -y1, h, u1, vt, 1, 1, 1, 1,
      );
    };
    const minX = gx - half + 16, maxX = gx + half - 16, minY = gy - half + 16, maxY = gy + half - 16;
    for (const line of geo.x_lines || []) {
      const [x, y1, y2] = line;
      if (x < minX || x > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
      pushQuad(x, Math.max(minY, y1), x, Math.min(maxY, y2));
      if (tris.length > 90000) break;
    }
    for (const line of geo.y_lines || []) {
      const [y, x1, x2] = line;
      if (y < minY || y > maxY || Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX) continue;
      pushQuad(Math.max(minX, x1), y, Math.min(maxX, x2), y);
      if (tris.length > 90000) break;
    }
    wallVerts = new Float32Array(tris);
  }

  function pushEntitySprites(node, worldX, worldY, liftZ, rx, ry, ox, oy, sx, sy, alpha, depth, drawList) {
    if (!node || node._destroyed || node.visible === false || node.renderable === false || depth > 5) return;
    const a = alpha * (node.alpha === undefined ? 1 : Number(node.alpha));
    if (!(a > 0.02)) return;
    const lx = depth === 0 ? 0 : ox + (node.x || 0) * sx;
    const ly = depth === 0 ? 0 : oy + (node.y || 0) * sy;
    const lsx = (depth === 0 ? 1 : sx) * (node.scale?.x ?? 1);
    const lsy = (depth === 0 ? 1 : sy) * (node.scale?.y ?? 1);
    const t = node.texture;
    if (t && t.baseTexture?.source && t.frame && t.frame.width > 0 && t.frame.height > 0) {
      const info = textureForSource(t.baseTexture);
      if (info) {
        const f = t.frame;
        const ax = node.anchor?.x || 0;
        const ay = node.anchor?.y || 0;
        const w = f.width * lsx;
        const h = f.height * lsy;
        const left = lx - ax * w;
        const right = left + w;
        const topY = ly - ay * h;
        const botY = topY + h;
        const zTop = liftZ - topY;
        const zBot = liftZ - botY;
        const u0 = f.x / info.w, v0 = f.y / info.h;
        const u1 = (f.x + f.width) / info.w, v1 = (f.y + f.height) / info.h;
        const x1 = worldX + rx * left, y1 = worldY + ry * left;
        const x2 = worldX + rx * right, y2 = worldY + ry * right;
        const tint = typeof node.tint === "number" ? node.tint : 0xffffff;
        const r = ((tint >> 16) & 255) / 255;
        const g = ((tint >> 8) & 255) / 255;
        const b = (tint & 255) / 255;
        let last = drawList[drawList.length - 1];
        if (!last || last.tex !== info.tex) drawList.push(last = { tex: info.tex, verts: [] });
        last.verts.push(
          x1, y1, zBot, u0, v1, r, g, b, a,
          x2, y2, zBot, u1, v1, r, g, b, a,
          x2, y2, zTop, u1, v0, r, g, b, a,
          x1, y1, zBot, u0, v1, r, g, b, a,
          x2, y2, zTop, u1, v0, r, g, b, a,
          x1, y1, zTop, u0, v0, r, g, b, a,
        );
      }
    }
    if (Array.isArray(node.children) && node.children.length) {
      for (let i = 0; i < node.children.length; i++) {
        pushEntitySprites(node.children[i], worldX, worldY, liftZ, rx, ry, lx, ly, lsx, lsy, a, depth + 1, drawList);
      }
    }
  }

  function drawBuffer(verts, tex, shade, fog, mvp) {
    if (!verts.length) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(locs.uMvp, false, mvp);
    gl.uniform1f(locs.uShade, shade);
    gl.uniform1f(locs.uFog, fog ? 1 : 0);
    gl.uniform3f(locs.uFogColor, 0.043, 0.051, 0.071);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(locs.uTex, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locs.aPos);
    gl.vertexAttribPointer(locs.aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(locs.aUv);
    gl.vertexAttribPointer(locs.aUv, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(locs.aColor);
    gl.vertexAttribPointer(locs.aColor, 4, gl.FLOAT, false, 36, 20);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 9);
  }

  function renderFrame() {
    raf = 0;
    if (!enabled || window.__piViewPaused || document.hidden) return;
    raf = requestAnimationFrame(renderFrame);
    if (!window.renderer || !window.map || !gl) return;

    const view = window.renderer.view;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round((view.clientWidth || window.innerWidth || 800) * dpr));
    const h = Math.max(1, Math.round((view.clientHeight || window.innerHeight || 600) * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (view.style.visibility !== "hidden") view.style.visibility = "hidden";

    const target = watchedEntity();
    const pos = target ? entityPos(target) : null;
    const camX = pos ? pos.x : (window.map ? (window.width / 2 - window.map.x) / (window.scale || 1) : 0);
    const camY = pos ? pos.y : (window.map ? (window.height / 2 - window.map.y) / (window.scale || 1) : 0);
    const tileSet = Array.isArray(window.map_tiles) ? new Set(window.map_tiles) : null;
    if (!captureGround(camX, camY, tileSet)) return;

    const tiltRad = options.tilt * Math.PI / 180;
    const yawRad = options.yaw * Math.PI / 180;
    const dist = 280 / options.zoom;
    const horiz = Math.cos(tiltRad) * dist;
    const eyeX = camX + Math.sin(yawRad) * horiz;
    const eyeY = -camY - Math.cos(yawRad) * horiz;
    const eyeZ = Math.sin(tiltRad) * dist;

    const proj = mat4Perspective(45 * Math.PI / 180, w / h, 10, 4000);
    const look = mat4LookAt([eyeX, eyeY, eyeZ], [camX, -camY, 18], [0, 0, 1]);
    const mvp = mat4Mul(proj, look);

    gl.viewport(0, 0, w, h);
    gl.clearColor(0.043, 0.051, 0.071, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const gx = groundOrigin.x, gy = groundOrigin.y, half = GROUND_SIZE / 2;
    const floorVerts = new Float32Array([
      gx - half, -(gy - half), 0, 0, 0, 1, 1, 1, 1,
      gx + half, -(gy - half), 0, 1, 0, 1, 1, 1, 1,
      gx + half, -(gy + half), 0, 1, 1, 1, 1, 1, 1,
      gx - half, -(gy - half), 0, 0, 0, 1, 1, 1, 1,
      gx + half, -(gy + half), 0, 1, 1, 1, 1, 1, 1,
      gx - half, -(gy + half), 0, 0, 1, 1, 1, 1, 1,
    ]);
    gl.depthMask(true);
    drawBuffer(floorVerts, groundTex, 1.0, options.fog, mvp);

    if (options.walls) {
      rebuildWalls(groundOrigin.map, gx, gy);
      if (wallVerts.length) drawBuffer(wallVerts, groundTex, 0.72, options.fog, mvp);
    }

    const items = [];
    const seen = new Set();
    const pushItem = (node, kind) => {
      if (!node || node._destroyed || node.visible === false || seen.has(node)) return;
      seen.add(node);
      const p = entityPos(node);
      if (!p || Math.hypot(p.x - camX, p.y - camY) > RANGE) return;
      const dx = p.x - eyeX, dy = -p.y - eyeY;
      items.push({ node, x: p.x, y: -p.y, distSq: dx * dx + dy * dy, kind });
    };
    if (window.character) pushItem(window.character, "entity");
    for (const ent of Object.values(window.entities || {})) pushItem(ent, "entity");
    for (const chest of Object.values(window.chests || {})) pushItem(chest, "chest");
    for (const projItem of Object.values(window.projectiles || {})) pushItem(projItem, "proj");
    for (const child of window.map.children || []) {
      if (!child || seen.has(child) || child._destroyed || child.visible === false) continue;
      if (window.text_layer && (child.parentGroup === window.text_layer || child.displayGroup === window.text_layer)) {
        pushItem(child, "text");
      } else if (isDynamicMapChild(child, tileSet)) {
        pushItem(child, "fx");
      }
    }
    items.sort((a, b) => {
      const aTop = a.kind === "text" ? 1 : 0;
      const bTop = b.kind === "text" ? 1 : 0;
      return aTop !== bTop ? aTop - bTop : b.distSq - a.distSq;
    });

    const rx = Math.cos(yawRad), ry = Math.sin(yawRad);
    gl.depthMask(false);
    if (options.shadows && shadowTex) {
      const shadowVerts = [];
      for (const item of items) {
        if (item.kind !== "entity" && item.kind !== "chest") continue;
        const sr = item.kind === "chest" ? 10 : 14;
        shadowVerts.push(
          item.x - sr, item.y - sr * 0.7, 0.4, 0, 0, 1, 1, 1, 1,
          item.x + sr, item.y - sr * 0.7, 0.4, 1, 0, 1, 1, 1, 1,
          item.x + sr, item.y + sr * 0.7, 0.4, 1, 1, 1, 1, 1, 1,
          item.x - sr, item.y - sr * 0.7, 0.4, 0, 0, 1, 1, 1, 1,
          item.x + sr, item.y + sr * 0.7, 0.4, 1, 1, 1, 1, 1, 1,
          item.x - sr, item.y + sr * 0.7, 0.4, 0, 1, 1, 1, 1, 1,
        );
      }
      if (shadowVerts.length) drawBuffer(new Float32Array(shadowVerts), shadowTex, 1.0, false, mvp);
    }

    const drawList = [];
    for (const item of items) {
      const liftZ = item.kind === "text" ? 28 : item.kind === "proj" || item.kind === "fx" ? 14 : 0;
      pushEntitySprites(item.node, item.x, item.y, liftZ, rx, ry, 0, 0, 1, 1, 1, 0, drawList);
    }
    for (const batch of drawList) {
      drawBuffer(new Float32Array(batch.verts), batch.tex, 1.0, options.fog, mvp);
    }
    gl.depthMask(true);
  }

  function syncLoop() {
    if (!enabled || window.__piViewPaused || document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      return;
    }
    if (!gl && !initGL()) return;
    if (!raf) raf = requestAnimationFrame(renderFrame);
  }

  window.__piView3DActivity = syncLoop;
  document.addEventListener("visibilitychange", syncLoop);

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-3d-view") return;
    focus = String(event.data.focus || "");
    options = readOptions(event.data.options);
    const next = Boolean(event.data.enabled);
    if (!next) {
      enabled = false;
      teardown();
      return;
    }
    enabled = true;
    syncLoop();
  });
}

module.exports = { installHubView3D };
