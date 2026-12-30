"use strict";

/**
 * Runs inside the game page (Live Hub view or playable client), so it must be self-contained:
 * pi-client-server.js injects its source. Lazy-loads the locally bundled Three.js r170 module
 * only when enabled and renders an HD-2D 3D world using strictly Adventure Land's own tilesets,
 * map geometry, standing props, and live sprites.
 */
function installHubView3D() {
  const DEFAULTS = { tilt: 40, yaw: 0, zoom: 1.0, lighting: "day", shadows: true, fog: true };
  const CHUNK = 1024;
  const CELL = 16;
  const WATER_Y = -8;
  const RANGE = 900;

  const LIGHT_PRESETS = {
    day: { sky: 0x8fb8de, fog: 0x9fc2e0, sun: 0xfff4dc, sunInt: 1.55, hemiSky: 0xdbeeff, hemiGnd: 0x6b604e, hemiInt: 0.95, exposure: 1.08, waterShallow: [0.24, 0.54, 0.78], waterDeep: [0.11, 0.28, 0.52] },
    sunset: { sky: 0xc97b63, fog: 0xd48d6a, sun: 0xffa45b, sunInt: 1.65, hemiSky: 0xffcdb2, hemiGnd: 0x4b384c, hemiInt: 0.85, exposure: 1.04, waterShallow: [0.38, 0.45, 0.62], waterDeep: [0.18, 0.2, 0.36] },
    night: { sky: 0x10182b, fog: 0x141f36, sun: 0x8fb2ff, sunInt: 0.85, hemiSky: 0x3b5284, hemiGnd: 0x161b26, hemiInt: 0.65, exposure: 0.96, waterShallow: [0.09, 0.2, 0.36], waterDeep: [0.04, 0.09, 0.19] },
  };

  let THREE = null;
  let threePromise = null;
  let enabled = false;
  let options = { ...DEFAULTS };
  let focus = "";
  let renderer = null;
  let scene = null;
  let camera = null;
  let sun = null;
  let hemi = null;
  let mapGroup = null;
  let entityGroup = null;
  let waterMesh = null;
  let waterUniforms = null;
  let builtMap = "";
  let raf = 0;
  let drag = null;
  let orbitYaw = 0;
  let orbitTilt = 0;
  let wheelZoom = 1;
  let sourceTex = new WeakMap();
  const ownedTextures = new Set();
  const spritePool = [];
  let spriteUsed = 0;

  function clamp(v, lo, hi, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  }

  function readOptions(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    const lighting = ["day", "sunset", "night"].includes(o.lighting) ? o.lighting : DEFAULTS.lighting;
    return {
      tilt: clamp(o.tilt, 18, 68, DEFAULTS.tilt),
      yaw: clamp(o.yaw, -180, 180, DEFAULTS.yaw),
      zoom: clamp(o.zoom, 0.4, 2.5, DEFAULTS.zoom),
      lighting,
      shadows: o.shadows !== false,
      fog: o.fog !== false,
    };
  }

  function loadThree() {
    if (THREE) return Promise.resolve(THREE);
    if (threePromise) return threePromise;
    threePromise = import("/vendor/three.module.min.mjs").then((mod) => {
      THREE = mod;
      return mod;
    }).catch((err) => {
      threePromise = null;
      throw err;
    });
    return threePromise;
  }

  function applyLighting() {
    if (!scene || !THREE) return;
    const p = LIGHT_PRESETS[options.lighting] || LIGHT_PRESETS.day;
    scene.background = new THREE.Color(p.sky);
    scene.fog = options.fog ? new THREE.FogExp2(p.fog, 0.00055) : null;
    if (renderer) renderer.toneMappingExposure = p.exposure;
    if (sun) {
      sun.color.setHex(p.sun);
      sun.intensity = p.sunInt;
      sun.castShadow = options.shadows;
    }
    if (hemi) {
      hemi.color.setHex(p.hemiSky);
      hemi.groundColor.setHex(p.hemiGnd);
      hemi.intensity = p.hemiInt;
    }
    if (waterUniforms) {
      waterUniforms.uShallow.value.set(...p.waterShallow);
      waterUniforms.uDeep.value.set(...p.waterDeep);
      waterUniforms.uFogColor.value.setHex(p.fog);
      waterUniforms.uFogDensity.value = options.fog ? 0.00055 : 0;
    }
  }

  function initScene() {
    if (renderer && scene) return true;
    const view = window.renderer?.view;
    if (!view || !view.parentNode || !THREE) return false;
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.id = "pi-hub-view-3d";
    renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;image-rendering:pixelated;";
    view.parentNode.insertBefore(renderer.domElement, view.nextSibling);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 5, 10000);
    hemi = new THREE.HemisphereLight(0xdbeeff, 0x6b604e, 0.95);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff4dc, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 40;
    sun.shadow.camera.far = 1600;
    sun.shadow.camera.left = -460;
    sun.shadow.camera.right = 460;
    sun.shadow.camera.top = 460;
    sun.shadow.camera.bottom = -460;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);

    mapGroup = new THREE.Group();
    entityGroup = new THREE.Group();
    scene.add(mapGroup);
    scene.add(entityGroup);
    applyLighting();
    return true;
  }

  function clearGroup(group) {
    if (!group) return;
    while (group.children.length) {
      const child = group.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => { m.map?.dispose?.(); m.dispose?.(); });
        else { child.material.map?.dispose?.(); child.material.dispose?.(); }
      }
    }
  }

  function teardown() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (window.renderer?.view) window.renderer.view.style.visibility = "";
    clearGroup(mapGroup);
    for (const item of spritePool) {
      item.mesh.geometry?.dispose?.();
      item.mesh.material?.dispose?.();
    }
    spritePool.length = 0;
    spriteUsed = 0;
    for (const tex of ownedTextures) {
      try { tex.dispose(); } catch (_) {}
    }
    ownedTextures.clear();
    sourceTex = new WeakMap();
    if (renderer) {
      renderer.domElement.remove();
      renderer.dispose();
    }
    renderer = scene = camera = sun = hemi = mapGroup = entityGroup = waterMesh = waterUniforms = null;
    builtMap = "";
    drag = null;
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

  function isWaterTile(geo, idx) {
    const def = geo?.tiles?.[idx];
    if (!def) return false;
    const set = String(def[0] || "").toLowerCase();
    if (set.includes("water")) return true;
    const frames = window.tile_textures?.[builtMap]?.[idx];
    return idx === geo.default && Array.isArray(frames) && frames.length > 1;
  }

  function drawTileToCtx(ctx, mapName, idx, dx, dy) {
    const frames = window.tile_textures?.[mapName]?.[idx];
    const tex = frames && frames[0];
    const src = tex?.baseTexture?.source;
    const f = tex?.frame;
    if (!src || !f || !f.width || !f.height) return false;
    try {
      ctx.drawImage(src, f.x, f.y, f.width, f.height, dx, dy, f.width, f.height);
      return true;
    } catch (_) {
      return false;
    }
  }

  function makeWaterShader(waterTileTex) {
    const p = LIGHT_PRESETS[options.lighting] || LIGHT_PRESETS.day;
    waterUniforms = {
      uTime: { value: 0 },
      uTex: { value: waterTileTex },
      uHasTex: { value: waterTileTex ? 1 : 0 },
      uShallow: { value: new THREE.Vector3(...p.waterShallow) },
      uDeep: { value: new THREE.Vector3(...p.waterDeep) },
      uFogColor: { value: new THREE.Color(p.fog) },
      uFogDensity: { value: options.fog ? 0.00055 : 0 },
    };
    return new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `
        varying vec2 vWorld;
        varying float vDist;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xz;
          vec4 mv = viewMatrix * wp;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uTex;
        uniform float uHasTex;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec2 vWorld;
        varying float vDist;
        void main() {
          vec2 uv = fract((vWorld + vec2(uTime * 6.0, uTime * 3.5)) / 32.0);
          float w1 = sin(vWorld.x * 0.045 + uTime * 1.8) * cos(vWorld.y * 0.045 - uTime * 1.3);
          float w2 = sin((vWorld.x - vWorld.y) * 0.07 + uTime * 2.4);
          float shimmer = smoothstep(0.55, 0.98, 0.5 + 0.3 * w1 + 0.2 * w2);
          vec3 base = mix(uDeep, uShallow, 0.5 + 0.22 * w1);
          if (uHasTex > 0.5) {
            vec3 t = texture2D(uTex, uv).rgb;
            base = mix(base, t * 1.08, 0.62);
          }
          vec3 col = base + vec3(0.22, 0.28, 0.34) * shimmer * 0.45;
          float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }

  function buildWaterTileTexture(mapName, idx) {
    const frames = window.tile_textures?.[mapName]?.[idx];
    const tex = frames && frames[0];
    const src = tex?.baseTexture?.source;
    const f = tex?.frame;
    if (!src || !f) return null;
    const c = document.createElement("canvas");
    c.width = f.width;
    c.height = f.height;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    return t;
  }

  function buildMap3D(mapName) {
    clearGroup(mapGroup);
    waterMesh = null;
    waterUniforms = null;
    builtMap = mapName;
    const geo = window.G?.geometry?.[mapName];
    const textures = window.tile_textures?.[mapName];
    if (!geo || !textures) return;

    const minX = Number(geo.min_x) || -1600, maxX = Number(geo.max_x) || 1600;
    const minY = Number(geo.min_y) || -1600, maxY = Number(geo.max_y) || 1600;
    const hasWaterDefault = geo.default !== undefined && isWaterTile(geo, geo.default);

    const chunks = new Map();
    const landCells = new Set();
    const cellKey = (cx, cy) => cx + "," + cy;

    const getChunk = (cx, cy) => {
      const k = cx + "," + cy;
      let ch = chunks.get(k);
      if (!ch) {
        const c = document.createElement("canvas");
        c.width = c.height = CHUNK;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        if (!hasWaterDefault && geo.default !== undefined) {
          const def = geo.tiles?.[geo.default];
          const tw = def?.[3] || 16, th = def?.[4] || tw;
          for (let y = 0; y < CHUNK; y += th) {
            for (let x = 0; x < CHUNK; x += tw) drawTileToCtx(ctx, mapName, geo.default, x, y);
          }
        }
        ch = { cx, cy, canvas: c, ctx, touched: !hasWaterDefault };
        chunks.set(k, ch);
      }
      return ch;
    };

    const drawStamp = (idx, wx, wy, tw, th, water) => {
      const c0x = Math.floor(wx / CHUNK), c1x = Math.floor((wx + tw - 1) / CHUNK);
      const c0y = Math.floor(wy / CHUNK), c1y = Math.floor((wy + th - 1) / CHUNK);
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const ch = getChunk(cx, cy);
          const lx = wx - cx * CHUNK, ly = wy - cy * CHUNK;
          if (water) {
            ch.ctx.clearRect(lx, ly, tw, th);
          } else if (drawTileToCtx(ch.ctx, mapName, idx, lx, ly)) {
            ch.touched = true;
          }
        }
      }
      if (hasWaterDefault) {
        const g0x = Math.floor(wx / CELL), g1x = Math.floor((wx + tw - 1) / CELL);
        const g0y = Math.floor(wy / CELL), g1y = Math.floor((wy + th - 1) / CELL);
        for (let gy = g0y; gy <= g1y; gy++) {
          for (let gx = g0x; gx <= g1x; gx++) {
            const ck = cellKey(gx, gy);
            if (water) landCells.delete(ck);
            else landCells.add(ck);
          }
        }
      }
    };

    let waterIdx = hasWaterDefault ? geo.default : -1;
    for (const pl of geo.placements || []) {
      const idx = pl[0], def = geo.tiles?.[idx];
      if (!def) continue;
      const tw = def[3] || 16, th = def[4] || tw;
      const water = isWaterTile(geo, idx);
      if (water && waterIdx < 0) waterIdx = idx;
      const x1 = pl[1], y1 = pl[2], x2 = pl[3] !== undefined ? pl[3] : x1, y2 = pl[4] !== undefined ? pl[4] : y1;
      for (let x = x1; x <= x2; x += tw) {
        for (let y = y1; y <= y2; y += th) {
          drawStamp(idx, x, y, tw, th, water);
        }
      }
    }

    if (waterIdx >= 0) {
      const waterW = Math.max(6000, (maxX - minX) + 3200);
      const waterH = Math.max(6000, (maxY - minY) + 3200);
      const wTex = buildWaterTileTexture(mapName, waterIdx);
      const wMat = makeWaterShader(wTex);
      const wGeo = new THREE.PlaneGeometry(waterW, waterH);
      wGeo.rotateX(-Math.PI / 2);
      waterMesh = new THREE.Mesh(wGeo, wMat);
      waterMesh.position.set((minX + maxX) / 2, WATER_Y, (minY + maxY) / 2);
      mapGroup.add(waterMesh);
    }

    for (const ch of chunks.values()) {
      if (!ch.touched) continue;
      const tex = new THREE.CanvasTexture(ch.canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.1, roughness: 0.92, metalness: 0.0 });
      const g = new THREE.PlaneGeometry(CHUNK, CHUNK);
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(ch.cx * CHUNK + CHUNK / 2, 0, ch.cy * CHUNK + CHUNK / 2);
      mesh.receiveShadow = true;
      mapGroup.add(mesh);
    }

    if (hasWaterDefault && landCells.size) {
      const positions = [];
      const normals = [];
      const pushFace = (x1, z1, x2, z2, nx, nz) => {
        positions.push(
          x1, 0, z1, x2, 0, z2, x2, WATER_Y, z2,
          x1, 0, z1, x2, WATER_Y, z2, x1, WATER_Y, z1,
        );
        for (let i = 0; i < 6; i++) normals.push(nx, 0, nz);
      };
      for (const ck of landCells) {
        const [gx, gy] = ck.split(",").map(Number);
        const x0 = gx * CELL, x1 = x0 + CELL, z0 = gy * CELL, z1 = z0 + CELL;
        if (!landCells.has(cellKey(gx, gy + 1))) pushFace(x0, z1, x1, z1, 0, 1);
        if (!landCells.has(cellKey(gx, gy - 1))) pushFace(x1, z0, x0, z0, 0, -1);
        if (!landCells.has(cellKey(gx + 1, gy))) pushFace(x1, z1, x1, z0, 1, 0);
        if (!landCells.has(cellKey(gx - 1, gy))) pushFace(x0, z0, x0, z1, -1, 0);
      }
      if (positions.length) {
        const bankGeo = new THREE.BufferGeometry();
        bankGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        bankGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
        const bankMat = new THREE.MeshStandardMaterial({ color: 0x5c5346, roughness: 0.95, metalness: 0 });
        const bankMesh = new THREE.Mesh(bankGeo, bankMat);
        bankMesh.receiveShadow = true;
        mapGroup.add(bankMesh);
      }
    }

    for (const grp of geo.groups || []) {
      if (!grp.length) continue;
      let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
      for (const tile of grp) {
        const def = geo.tiles?.[tile[0]];
        if (!def) continue;
        const tw = def[3] || 16, th = def[4] || tw;
        const x2 = tile[3] !== undefined ? tile[3] : tile[1];
        const y2 = tile[4] !== undefined ? tile[4] : tile[2];
        if (tile[1] < gx0) gx0 = tile[1];
        if (tile[2] < gy0) gy0 = tile[2];
        if (x2 + tw > gx1) gx1 = x2 + tw;
        if (y2 + th > gy1) gy1 = y2 + th;
      }
      const pw = Math.ceil(gx1 - gx0), ph = Math.ceil(gy1 - gy0);
      if (!(pw > 0 && ph > 0 && pw <= 512 && ph <= 512)) continue;
      const c = document.createElement("canvas");
      c.width = pw;
      c.height = ph;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      for (const tile of grp) {
        const def = geo.tiles?.[tile[0]];
        if (!def) continue;
        const tw = def[3] || 16, th = def[4] || tw;
        const x2 = tile[3] !== undefined ? tile[3] : tile[1];
        const y2 = tile[4] !== undefined ? tile[4] : tile[2];
        for (let x = tile[1]; x <= x2; x += tw) {
          for (let y = tile[2]; y <= y2; y += th) drawTileToCtx(ctx, mapName, tile[0], x - gx0, y - gy0);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 });
      const plane = new THREE.PlaneGeometry(pw, ph);
      const mesh = new THREE.Mesh(plane, mat);
      mesh.position.set(gx0 + pw / 2, ph / 2, gy1);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mapGroup.add(mesh);
      if (ph >= 40 && pw >= 32) {
        const cross = new THREE.Mesh(plane, mat);
        cross.position.copy(mesh.position);
        cross.rotation.y = Math.PI / 2;
        cross.castShadow = true;
        cross.receiveShadow = true;
        mapGroup.add(cross);
      }
    }
  }

  function getThreeTexture(base) {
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
      const tex = new THREE.Texture(src);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = false;
      tex.flipY = true;
      tex.needsUpdate = true;
      ownedTextures.add(tex);
      entry = { tex, w, h, dirty };
      sourceTex.set(src, entry);
    } else if (entry.dirty !== dirty) {
      entry.tex.needsUpdate = true;
      entry.w = w;
      entry.h = h;
      entry.dirty = dirty;
    }
    return entry;
  }

  function acquireBillboard() {
    if (spriteUsed < spritePool.length) {
      const slot = spritePool[spriteUsed++];
      slot.mesh.visible = true;
      return slot;
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ alphaTest: 0.15, transparent: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    entityGroup.add(mesh);
    const slot = { mesh, uvAttr: geo.attributes.uv };
    spritePool.push(slot);
    spriteUsed++;
    return slot;
  }

  function placeSprites(node, wx, wz, liftY, yawRad, pitchTilt, ox, oy, sx, sy, alpha, depth, isText) {
    if (!node || node._destroyed || node.visible === false || node.renderable === false || depth > 5) return;
    const a = alpha * (node.alpha === undefined ? 1 : Number(node.alpha));
    if (!(a > 0.04)) return;
    const lx = depth === 0 ? 0 : ox + (node.x || 0) * sx;
    const ly = depth === 0 ? 0 : oy + (node.y || 0) * sy;
    const lsx = (depth === 0 ? 1 : sx) * (node.scale?.x ?? 1);
    const lsy = (depth === 0 ? 1 : sy) * (node.scale?.y ?? 1);
    const t = node.texture;
    if (t && t.baseTexture?.source && t.frame && t.frame.width > 0 && t.frame.height > 0) {
      const info = getThreeTexture(t.baseTexture);
      if (info) {
        const f = t.frame;
        const ax = node.anchor?.x || 0;
        const ay = node.anchor?.y || 0;
        const w = Math.abs(f.width * lsx);
        const h = Math.abs(f.height * lsy);
        if (w > 0.2 && h > 0.2) {
          const cx = lx + (0.5 - ax) * f.width * lsx;
          const cy = ly + (0.5 - ay) * f.height * lsy;
          const slot = acquireBillboard();
          const m = slot.mesh;
          const mat = m.material;
          if (mat.map !== info.tex) { mat.map = info.tex; mat.needsUpdate = true; }
          const tint = typeof node.tint === "number" ? node.tint : 0xffffff;
          mat.color.setHex(tint);
          mat.opacity = a;
          mat.emissive.setHex(isText ? tint : 0x000000);
          mat.emissiveIntensity = isText ? 0.65 : 0;
          m.castShadow = options.shadows && !isText && depth <= 1;
          m.renderOrder = isText ? 10 : 1;

          const u0 = f.x / info.w, u1 = (f.x + f.width) / info.w;
          const vTop = 1 - f.y / info.h, vBot = 1 - (f.y + f.height) / info.h;
          const flipX = lsx < 0;
          const ua = flipX ? u1 : u0, ub = flipX ? u0 : u1;
          const uv = slot.uvAttr;
          uv.setXY(0, ua, vTop);
          uv.setXY(1, ub, vTop);
          uv.setXY(2, ua, vBot);
          uv.setXY(3, ub, vBot);
          uv.needsUpdate = true;

          const rx = Math.cos(yawRad), rz = -Math.sin(yawRad);
          m.scale.set(w, h, 1);
          m.position.set(wx + rx * cx, liftY - cy, wz + rz * cx + depth * 0.08);
          m.rotation.set(pitchTilt, yawRad, 0, "YXZ");
        }
      }
    }
    if (Array.isArray(node.children) && node.children.length) {
      for (let i = 0; i < node.children.length; i++) {
        placeSprites(node.children[i], wx, wz, liftY, yawRad, pitchTilt, lx, ly, lsx, lsy, a, depth + 1, isText);
      }
    }
  }

  function renderFrame(timeMs) {
    raf = 0;
    if (!enabled || window.__piViewPaused || document.hidden) return;
    raf = requestAnimationFrame(renderFrame);
    if (!window.renderer || !window.map || !renderer || !scene) return;

    const view = window.renderer.view;
    const w = Math.max(1, Math.round(view.clientWidth || window.innerWidth || 800));
    const h = Math.max(1, Math.round(view.clientHeight || window.innerHeight || 600));
    if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio()) ||
        renderer.domElement.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    if (view.style.visibility !== "hidden") view.style.visibility = "hidden";

    const mapName = String(window.current_map || "");
    if (mapName && mapName !== builtMap && window.G?.geometry?.[mapName] && window.tile_textures?.[mapName]) {
      buildMap3D(mapName);
    }

    if (waterUniforms) waterUniforms.uTime.value = (timeMs || 0) * 0.001;

    const target = watchedEntity();
    const pos = target ? entityPos(target) : null;
    const camX = pos ? pos.x : 0;
    const camZ = pos ? pos.y : 0;

    const tiltDeg = clamp(options.tilt + orbitTilt, 18, 68, DEFAULTS.tilt);
    const yawDeg = options.yaw + orbitYaw;
    const zoom = clamp(options.zoom * wheelZoom, 0.4, 2.5, DEFAULTS.zoom);
    const tiltRad = tiltDeg * Math.PI / 180;
    const yawRad = yawDeg * Math.PI / 180;
    const dist = 290 / zoom;
    const horiz = Math.cos(tiltRad) * dist;

    camera.position.set(camX + Math.sin(yawRad) * horiz, Math.sin(tiltRad) * dist, camZ + Math.cos(yawRad) * horiz);
    camera.lookAt(camX, 16, camZ);

    sun.position.set(camX + 260, 420, camZ + 220);
    sun.target.position.set(camX, 0, camZ);
    sun.target.updateMatrixWorld();

    spriteUsed = 0;
    const pitchTilt = -Math.max(0, (tiltRad - 0.52) * 0.35);
    const seen = new Set();
    const addNode = (node, liftY, isText) => {
      if (!node || node._destroyed || node.visible === false || seen.has(node)) return;
      seen.add(node);
      const p = entityPos(node);
      if (!p || Math.hypot(p.x - camX, p.y - camZ) > RANGE) return;
      placeSprites(node, p.x, p.y, liftY, yawRad, pitchTilt, 0, 0, 1, 1, 1, 0, isText);
    };

    if (window.character) addNode(window.character, 0, false);
    for (const ent of Object.values(window.entities || {})) addNode(ent, 0, false);
    for (const chest of Object.values(window.chests || {})) addNode(chest, 0, false);
    for (const anim of Object.values(window.map_animations || {})) addNode(anim, 0, false);
    for (const proj of Object.values(window.projectiles || {})) addNode(proj, 14, true);
    for (const child of window.map.children || []) {
      if (!child || seen.has(child) || child._destroyed || child.visible === false) continue;
      if (window.text_layer && (child.parentGroup === window.text_layer || child.displayGroup === window.text_layer)) {
        addNode(child, 26, true);
      } else if (window.animation_layer && (child.parentGroup === window.animation_layer || child.displayGroup === window.animation_layer)) {
        addNode(child, 14, true);
      }
    }

    for (let i = spriteUsed; i < spritePool.length; i++) spritePool[i].mesh.visible = false;
    renderer.render(scene, camera);
  }

  function syncLoop() {
    if (!enabled || window.__piViewPaused || document.hidden) {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      return;
    }
    if (!THREE) {
      void loadThree().then(() => { if (enabled) syncLoop(); }).catch(() => {});
      return;
    }
    if (!renderer && !initScene()) return;
    if (!raf) raf = requestAnimationFrame(renderFrame);
  }

  window.addEventListener("mousedown", (e) => {
    if (!enabled || e.button !== 2) return;
    drag = { x: e.clientX, y: e.clientY, yaw: orbitYaw, tilt: orbitTilt };
  });
  window.addEventListener("mousemove", (e) => {
    if (!enabled || !drag) return;
    orbitYaw = drag.yaw - (e.clientX - drag.x) * 0.35;
    orbitTilt = clamp(drag.tilt + (e.clientY - drag.y) * 0.25, -25, 30, 0);
  });
  window.addEventListener("mouseup", () => { drag = null; });
  window.addEventListener("contextmenu", (e) => { if (enabled && drag) e.preventDefault(); });
  window.addEventListener("wheel", (e) => {
    if (!enabled) return;
    wheelZoom = clamp(wheelZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.4, 2.5, 1);
  }, { passive: true });

  window.__piView3DActivity = syncLoop;
  document.addEventListener("visibilitychange", syncLoop);

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-3d-view") return;
    focus = String(event.data.focus || "");
    options = readOptions(event.data.options);
    orbitYaw = 0;
    orbitTilt = 0;
    wheelZoom = 1;
    const next = Boolean(event.data.enabled);
    if (!next) {
      enabled = false;
      teardown();
      return;
    }
    enabled = true;
    applyLighting();
    syncLoop();
  });
}

module.exports = { installHubView3D };
