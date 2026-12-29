"use strict";

/**
 * Runs inside the game page (Live Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. Renders an optional HD-2D / 2.5D perspective view
 * using strictly Adventure Land's own live 2D map tiles, sprites, and geometry.
 */
function installHubView3D() {
  const DEFAULTS = { tilt: 48, yaw: 0, zoom: 1.05, walls: true, shadows: true, fog: true };
  const GROUND_SIZE = 1024;
  const ENTITY_TEX = 128;
  const ENTITY_CAP = 64;
  const RANGE = 620;

  let enabled = false;
  let options = { ...DEFAULTS };
  let focus = "";
  let canvas = null;
  let gl = null;
  let program = null;
  let vbo = null;
  let raf = 0;
  let groundRT = null;
  let groundTex = null;
  let groundOrigin = { map: "", x: NaN, y: NaN, water: -1, at: 0 };
  let shadowTex = null;
  let wallVerts = new Float32Array(0);
  let wallKey = "";
  const spriteCache = new Map();

  const VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    uniform mat4 uMvp;
    varying vec2 vUv;
    varying float vDepth;
    void main() {
      vec4 clip = uMvp * vec4(aPos, 1.0);
      gl_Position = clip;
      vUv = aUv;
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
    varying float vDepth;
    void main() {
      vec4 c = texture2D(uTex, vUv);
      if (c.a < 0.02) discard;
      vec3 rgb = c.rgb * uShade;
      if (uFog > 0.5) {
        float f = clamp((vDepth - 0.84) / 0.15, 0.0, 1.0);
        rgb = mix(rgb, uFogColor, f * 0.65);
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
      tilt: clamp(o.tilt, 25, 65, DEFAULTS.tilt),
      yaw: clamp(o.yaw, -35, 35, DEFAULTS.yaw),
      zoom: clamp(o.zoom, 0.7, 1.8, DEFAULTS.zoom),
      walls: o.walls !== false,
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
    let zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    let xl = Math.hypot(xx, xy, xz) || 1;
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
    for (const entry of spriteCache.values()) {
      try { gl?.deleteTexture(entry.tex); } catch (_) {}
      try { entry.rt?.destroy(true); } catch (_) {}
    }
    spriteCache.clear();
    try { groundRT?.destroy(true); } catch (_) {}
    groundRT = null;
    try { if (groundTex) gl?.deleteTexture(groundTex); } catch (_) {}
    try { if (shadowTex) gl?.deleteTexture(shadowTex); } catch (_) {}
    try { if (vbo) gl?.deleteBuffer(vbo); } catch (_) {}
    try { if (program) gl?.deleteProgram(program); } catch (_) {}
    groundTex = shadowTex = vbo = program = null;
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

  function captureGround(camX, camY) {
    if (!window.map || !window.renderer || !window.PIXI) return false;
    const mapName = String(window.current_map || "");
    const water = Number(window.last_water_frame || 0);
    const now = performance.now();
    const moved = Math.hypot(camX - groundOrigin.x, camY - groundOrigin.y);
    if (groundOrigin.map === mapName && moved < 28 && groundOrigin.water === water && now - groundOrigin.at < 800) return true;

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
    if (window.text_layer) {
      for (const child of window.map.children || []) {
        if (child && (child.parentGroup === window.text_layer || child.displayGroup === window.text_layer)) hide(child);
      }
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
    const h = 22;
    const tris = [];
    const pushQuad = (x1, y1, x2, y2) => {
      const u1 = Math.max(0.002, Math.min(0.998, (x1 - gx + half) / GROUND_SIZE));
      const v1 = Math.max(0.002, Math.min(0.998, (y1 - gy + half) / GROUND_SIZE));
      const u2 = Math.max(0.002, Math.min(0.998, (x2 - gx + half) / GROUND_SIZE));
      const v2 = Math.max(0.002, Math.min(0.998, (y2 - gy + half) / GROUND_SIZE));
      const vt = Math.max(0.002, v1 - 0.015);
      const vt2 = Math.max(0.002, v2 - 0.015);
      tris.push(
        x1, -y1, 0, u1, v1,
        x2, -y2, 0, u2, v2,
        x2, -y2, h, u2, vt2,
        x1, -y1, 0, u1, v1,
        x2, -y2, h, u2, vt2,
        x1, -y1, h, u1, vt,
      );
    };
    const minX = gx - half + 16, maxX = gx + half - 16, minY = gy - half + 16, maxY = gy + half - 16;
    for (const line of geo.x_lines || []) {
      const [x, y1, y2] = line;
      if (x < minX || x > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
      pushQuad(x, Math.max(minY, y1), x, Math.min(maxY, y2));
      if (tris.length > 60000) break;
    }
    for (const line of geo.y_lines || []) {
      const [y, x1, x2] = line;
      if (y < minY || y > maxY || Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX) continue;
      pushQuad(Math.max(minX, x1), y, Math.min(maxX, x2), y);
      if (tris.length > 60000) break;
    }
    wallVerts = new Float32Array(tris);
  }

  function captureSprite(id, node, now) {
    let entry = spriteCache.get(id);
    if (entry && now - entry.at < 75) return entry;
    if (!entry) {
      if (spriteCache.size >= ENTITY_CAP) {
        let oldestKey = null, oldestAt = Infinity;
        for (const [k, v] of spriteCache) if (v.at < oldestAt) { oldestAt = v.at; oldestKey = k; }
        if (oldestKey !== null) {
          const old = spriteCache.get(oldestKey);
          try { gl.deleteTexture(old.tex); } catch (_) {}
          try { old.rt.destroy(true); } catch (_) {}
          spriteCache.delete(oldestKey);
        }
      }
      entry = {
        rt: PIXI.RenderTexture.create(ENTITY_TEX, ENTITY_TEX, PIXI.SCALE_MODES.NEAREST, 1),
        tex: createTexture(true),
        at: 0,
      };
      spriteCache.set(id, entry);
    }
    try {
      const ox = ENTITY_TEX / 2, oy = ENTITY_TEX - 14;
      const sx = node.scale?.x || 1, sy = node.scale?.y || 1;
      const matrix = new PIXI.Matrix(sx, 0, 0, sy, ox - (node.x || 0) * sx, oy - (node.y || 0) * sy);
      window.renderer.render(node, entry.rt, true, matrix, false);
      const extracted = window.renderer.extract.canvas(entry.rt);
      gl.bindTexture(gl.TEXTURE_2D, entry.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, extracted);
      entry.at = now;
      return entry;
    } catch (_) {
      return entry.at ? entry : null;
    }
  }

  function drawBuffer(verts, tex, shade, fog, mvp) {
    if (!verts.length) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, "uMvp"), false, mvp);
    gl.uniform1f(gl.getUniformLocation(program, "uShade"), shade);
    gl.uniform1f(gl.getUniformLocation(program, "uFog"), fog ? 1 : 0);
    gl.uniform3f(gl.getUniformLocation(program, "uFogColor"), 0.043, 0.051, 0.071);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(program, "uTex"), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    const aUv = gl.getAttribLocation(program, "aUv");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 5);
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
    if (!captureGround(camX, camY)) return;

    const tiltRad = options.tilt * Math.PI / 180;
    const yawRad = options.yaw * Math.PI / 180;
    const dist = 480 / options.zoom;
    const horiz = Math.cos(tiltRad) * dist;
    const eyeX = camX + Math.sin(yawRad) * horiz;
    const eyeY = -camY - Math.cos(yawRad) * horiz;
    const eyeZ = Math.sin(tiltRad) * dist;

    const proj = mat4Perspective(38 * Math.PI / 180, w / h, 10, 4000);
    const look = mat4LookAt([eyeX, eyeY, eyeZ], [camX, -camY, 10], [0, 0, 1]);
    const mvp = mat4Mul(proj, look);

    gl.viewport(0, 0, w, h);
    gl.clearColor(0.043, 0.051, 0.071, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const gx = groundOrigin.x, gy = groundOrigin.y, half = GROUND_SIZE / 2;
    const floorVerts = new Float32Array([
      gx - half, -(gy - half), 0, 0, 0,
      gx + half, -(gy - half), 0, 1, 0,
      gx + half, -(gy + half), 0, 1, 1,
      gx - half, -(gy - half), 0, 0, 0,
      gx + half, -(gy + half), 0, 1, 1,
      gx - half, -(gy + half), 0, 0, 1,
    ]);
    gl.depthMask(true);
    drawBuffer(floorVerts, groundTex, 1.0, options.fog, mvp);

    if (options.walls) {
      rebuildWalls(groundOrigin.map, gx, gy);
      if (wallVerts.length) drawBuffer(wallVerts, groundTex, 0.68, options.fog, mvp);
    }

    const now = performance.now();
    const items = [];
    const seen = new Set();
    const pushEntity = (id, node, isChest) => {
      if (!node || node._destroyed || node.visible === false || seen.has(node)) return;
      seen.add(node);
      const p = entityPos(node);
      if (!p || Math.hypot(p.x - camX, p.y - camY) > RANGE) return;
      const dx = p.x - eyeX, dy = -p.y - eyeY;
      items.push({ id, node, x: p.x, y: -p.y, distSq: dx * dx + dy * dy, isChest });
    };
    if (window.character) pushEntity("self:" + (window.character.name || "me"), window.character, false);
    for (const [id, ent] of Object.entries(window.entities || {})) pushEntity("e:" + id, ent, false);
    for (const [id, chest] of Object.entries(window.chests || {})) pushEntity("c:" + id, chest, true);
    items.sort((a, b) => b.distSq - a.distSq);

    const rx = Math.cos(yawRad), ry = Math.sin(yawRad);
    gl.depthMask(false);
    if (options.shadows && shadowTex) {
      for (const item of items) {
        const sr = item.isChest ? 10 : 14;
        const sv = new Float32Array([
          item.x - sr, item.y - sr * 0.7, 0.4, 0, 0,
          item.x + sr, item.y - sr * 0.7, 0.4, 1, 0,
          item.x + sr, item.y + sr * 0.7, 0.4, 1, 1,
          item.x - sr, item.y - sr * 0.7, 0.4, 0, 0,
          item.x + sr, item.y + sr * 0.7, 0.4, 1, 1,
          item.x - sr, item.y + sr * 0.7, 0.4, 0, 1,
        ]);
        drawBuffer(sv, shadowTex, 1.0, false, mvp);
      }
    }

    const halfW = ENTITY_TEX / 2;
    const footLift = -14;
    const topZ = ENTITY_TEX - 14;
    for (const item of items) {
      const sprite = captureSprite(item.id, item.node, now);
      if (!sprite) continue;
      const x1 = item.x - rx * halfW, y1 = item.y - ry * halfW;
      const x2 = item.x + rx * halfW, y2 = item.y + ry * halfW;
      const bv = new Float32Array([
        x1, y1, footLift, 0, 1,
        x2, y2, footLift, 1, 1,
        x2, y2, topZ, 1, 0,
        x1, y1, footLift, 0, 1,
        x2, y2, topZ, 1, 0,
        x1, y1, topZ, 0, 0,
      ]);
      drawBuffer(bv, sprite.tex, 1.0, options.fog, mvp);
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
