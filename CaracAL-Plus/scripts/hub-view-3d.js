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
  const CELL = 8;
  const WATER_Y = -15;
  let indoor = false;
  const RANGE = 900;

  const LIGHT_PRESETS = {
    day: { sky: 0x8fb8de, fog: 0x9fc2e0, sun: 0xfff8ea, sunInt: 0.85, hemiSky: 0xffffff, hemiGnd: 0xd8dee6, hemiInt: 1.5, spriteGlow: 0.24, exposure: 1.08, waterShallow: [0.24, 0.54, 0.78], waterDeep: [0.11, 0.28, 0.52] },
    sunset: { sky: 0xc97b63, fog: 0xd48d6a, sun: 0xffae6b, sunInt: 1.05, hemiSky: 0xffdec9, hemiGnd: 0x9a7b82, hemiInt: 1.25, spriteGlow: 0.16, exposure: 1.04, waterShallow: [0.38, 0.45, 0.62], waterDeep: [0.18, 0.2, 0.36] },
    night: { sky: 0x10182b, fog: 0x141f36, sun: 0x8fb2ff, sunInt: 0.6, hemiSky: 0x526da3, hemiGnd: 0x2c384f, hemiInt: 0.9, spriteGlow: 0.12, exposure: 0.98, waterShallow: [0.09, 0.2, 0.36], waterDeep: [0.04, 0.09, 0.19] },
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
  let distanceZoom = 1;
  let lastFrame = 0;
  let originalVisibility = "";
  let retry = 0;
  let failed = false;
  let frameNumber = 0;
  let groundRing = null;
  let weather = null;
  let weatherKind = "";
  const props = [];
  let sourceTex = new WeakMap();
  const ownedTextures = new Set();
  const plateTextures = new Map();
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
      weather: ["auto", "snow", "rain", "off"].includes(o.weather) ? o.weather : "auto",
      marker: o.marker !== false,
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
    const interior = indoor;
    scene.background = new THREE.Color(interior ? 0x15141e : p.sky);
    scene.fog = options.fog ? new THREE.FogExp2(interior ? 0x15141e : p.fog, 0.00078) : null;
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
      waterUniforms.uFogDensity.value = options.fog ? 0.00078 : 0;
    }
  }

  function initScene() {
    if (renderer && scene) return true;
    const view = window.renderer?.view;
    if (!view || !view.parentNode || !THREE) return false;
    originalVisibility = view.style.visibility;
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.id = "pi-hub-view-3d";
    renderer.domElement.addEventListener("webglcontextlost", fallback, { once: true });
    renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;image-rendering:pixelated;";
    renderer.domElement.style.visibility = "hidden";
    view.parentNode.insertBefore(renderer.domElement, view.nextSibling);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 15, 5000);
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
    groundRing = new THREE.Mesh(new THREE.RingGeometry(12, 13.4, 40),
      new THREE.MeshBasicMaterial({ color: 0xffde70, transparent: true, opacity: 0.86, depthWrite: false, toneMapped: false }));
    groundRing.rotation.x = -Math.PI / 2;
    scene.add(groundRing);
    applyLighting();
    return true;
  }

  function clearGroup(group) {
    if (!group) return;
    props.length = 0;
    waterUniforms?.uTex.value?.dispose();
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
    indoor = false;
    window.__pi3DReady = false;
    if (retry) clearTimeout(retry);
    retry = 0;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (renderer && window.renderer?.view) window.renderer.view.style.visibility = originalVisibility;
    sun?.shadow.dispose();
    groundRing?.geometry.dispose();
    groundRing?.material.dispose();
    groundRing = null;
    weather?.geometry.dispose();
    weather?.material.dispose();
    weather = null;
    weatherKind = "";
    clearGroup(mapGroup);
    for (const item of spritePool) {
      item.mesh.geometry?.dispose?.();
      item.mesh.material?.dispose?.();
    }
    spritePool.length = 0;
    spriteUsed = 0;
    for (const entry of ownedTextures) {
      releaseSource(entry);
    }
    ownedTextures.clear();
    for (const tex of plateTextures.values()) tex.dispose();
    plateTextures.clear();
    sourceTex = new WeakMap();
    if (renderer) {
      renderer.domElement.remove();
      renderer.domElement.removeEventListener("webglcontextlost", fallback);
      renderer.dispose();
      renderer.forceContextLoss();
    }
    renderer = scene = camera = sun = hemi = mapGroup = entityGroup = waterMesh = waterUniforms = null;
    builtMap = "";
    drag = null;
    lastFrame = 0;
  }

  function fallback(error) {
    failed = true;
    teardown();
    console.warn("3D unavailable, restored game view", error?.message || error?.type);
  }

  function watchedEntity() {
    const selected = focus && window.entities?.[focus];
    if (selected && !selected._destroyed && !selected.dead) return selected;
    if (window.character && !window.character._destroyed) return window.character;
    if (window.observing && !window.observing._destroyed) return window.observing;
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
      uFogDensity: { value: options.fog ? 0.00078 : 0 },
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
          #include <colorspace_fragment>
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

  /** Build fixed world meshes in local coordinates, with UVs in the original sprite's pixel space. */
  function sceneryGeometry(canvas, kind, eave) {
    const w = canvas.width, h = canvas.height, xyz = [], uv = [];
    let width = w, height = h, depth = 0;
    function quad(a, b, c, d) {
      for (const v of [a, b, c, a, c, d]) {
        xyz.push(v[0], v[1], v[2]);
        uv.push(v[3] / w, 1 - v[4] / h);
      }
    }
    if (kind === "tree" || kind === "dome") {
      const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
      const rows = [];
      for (let y = 0; y < h; y++) {
        let l = 0, r = w - 1;
        while (l < w && pixels[(y * w + l) * 4 + 3] < 150) l++;
        while (r > l && pixels[(y * w + r) * 4 + 3] < 150) r--;
        if (l <= r) rows.push({ y, l, r });
      }
      if (rows.length < 2) return null;
      height = rows.length;
      const sides = 12, step = Math.max(2, Math.round(h / 18));
      const ring = (row, level, i) => {
        const angle = i * 2 * Math.PI / sides;
        const radius = (row.r - row.l + 1) / 2;
        const mid = (row.l + row.r + 1) / 2;
        const scale = level === 0 ? 0 : radius;
        const u = mid + Math.sin(angle) * (radius - 0.5) * 0.91;
        return [scale * Math.sin(angle), height - level, scale * Math.cos(angle), u, row.y + 0.5];
      };
      for (let a = 0; a < height; a += step) {
        const b = Math.min(height, a + step);
        const top = rows[a], bottom = rows[Math.min(height - 1, b)];
        for (let i = 0; i < sides; i++) {
          quad(ring(top, a, i), ring(bottom, b, i), ring(bottom, b, i + 1), ring(top, a, i + 1));
        }
      }
      depth = w;
    } else if (kind === "cross") {
      const half = w / 2;
      quad([-half, 0, 0, 0, h], [half, 0, 0, w, h], [half, h, 0, w, 0], [-half, h, 0, 0, 0]);
      quad([0, 0, half, 0, h], [0, 0, -half, w, h], [0, h, -half, w, 0], [0, h, half, 0, 0]);
      depth = w;
    } else if (kind === "statue") {
      const half = w / 2;
      depth = Math.max(8, Math.min(18, Math.round(w * 0.45)));
      const z = depth / 2;
      const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
      let uL = 2, uR = Math.max(6, Math.round(w * 0.3));
      for (let x = 0; x < w; x++) {
        let solid = 0;
        for (let y = Math.floor(h * 0.3); y < h; y++) if (pixels[(y * w + x) * 4 + 3] >= 150) solid++;
        if (solid >= h * 0.45) { uL = x; uR = Math.min(w - 1, x + 6); break; }
      }
      quad([-half, 0, z, 0, h], [half, 0, z, w, h], [half, h, z, w, 0], [-half, h, z, 0, 0]);
      quad([half, 0, -z, w, h], [-half, 0, -z, 0, h], [-half, h, -z, 0, 0], [half, h, -z, w, 0]);
      quad([half, 0, z, uR, h], [half, 0, -z, uL, h], [half, h, -z, uL, 0], [half, h, z, uR, 0]);
      quad([-half, 0, -z, uL, h], [-half, 0, z, uR, h], [-half, h, z, uR, 0], [-half, h, -z, uL, 0]);
      quad([-half, h, z, 0, 2], [half, h, z, w, 2], [half, h, -z, w, 0], [-half, h, -z, 0, 0]);
    } else if (kind === "cave") {
      const half = w / 2;
      depth = Math.round(w * 0.72);
      const z = depth / 2;
      height = h;
      const uL = 1, uR = Math.max(8, Math.round(w * 0.28));
      const topH = Math.round(h * 0.72);
      quad([-half, 0, z, 0, h], [half, 0, z, w, h], [half, topH, z, w, h - topH], [-half, topH, z, 0, h - topH]);
      quad([-half, topH, z, 0, h - topH], [half, topH, z, w, h - topH], [half * 0.78, height, 0, w - 4, 2], [-half * 0.78, height, 0, 4, 2]);
      quad([half, 0, -z, uR, h], [-half, 0, -z, uL, h], [-half, topH, -z, uL, h - topH], [half, topH, -z, uR, h - topH]);
      quad([half, topH, -z, uR, h - topH], [-half, topH, -z, uL, h - topH], [-half * 0.78, height, 0, uL, 2], [half * 0.78, height, 0, uR, 2]);
      quad([half, 0, z, uR, h], [half, 0, -z, uL, h], [half, topH, -z, uL, h - topH], [half, topH, z, uR, h - topH]);
      quad([half, topH, z, uR, h - topH], [half, topH, -z, uL, h - topH], [half * 0.78, height, 0, uL, 2], [half * 0.78, height, 0, uR, 2]);
      quad([-half, 0, -z, uL, h], [-half, 0, z, uR, h], [-half, topH, z, uR, h - topH], [-half, topH, -z, uL, h - topH]);
      quad([-half, topH, -z, uL, h - topH], [-half, topH, z, uR, h - topH], [-half * 0.78, height, 0, uR, 2], [-half * 0.78, height, 0, uL, 2]);
    } else {
      const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
      const wallStart = Math.max(0, Math.min(h - 1, eave));
      const wallRows = Math.max(1, h - wallStart);
      const colOpaque = new Uint8Array(w);
      for (let x = 0; x < w; x++) {
        let solid = 0;
        for (let y = wallStart; y < h; y++) {
          if (pixels[(y * w + x) * 4 + 3] >= 150) solid++;
        }
        if (solid >= wallRows * 0.72) colOpaque[x] = 1;
      }
      let bestL = 0, bestR = 0, runL = -1;
      for (let x = 0; x <= w; x++) {
        if (x < w && colOpaque[x]) {
          if (runL < 0) runL = x;
        } else if (runL >= 0) {
          if (x - runL > bestR - bestL) { bestL = runL; bestR = x; }
          runL = -1;
        }
      }
      let solidCols = 0;
      for (let x = 0; x < w; x++) solidCols += colOpaque[x];
      const openFront = solidCols < w * 0.75;
      let sideL = bestL + 1, sideR = bestR - 1;
      if (sideR - sideL < 6) { sideL = 2; sideR = Math.max(8, Math.min(w - 2, Math.round(w * 0.25))); }
      else if (sideR - sideL > w * 0.36) sideR = sideL + Math.round(w * 0.36);

      let roofTop = 0;
      while (roofTop < wallStart - 2) {
        let opaque = 0;
        for (let x = 0; x < w; x++) if (pixels[(roofTop * w + x) * 4 + 3] >= 150) opaque++;
        if (opaque >= w * 0.25) break;
        roofTop++;
      }

      const half = w / 2, wall = h - eave, ridge = Math.min(32, w * 0.245);
      depth = Math.min(w * 0.76, eave * 1.12);
      const z = depth / 2;
      height = wall + ridge;
      for (const sign of [-1, 1]) {
        const face = sign * z, x = sign * half;
        const backU0 = sign < 0 && openFront ? sideL : 0;
        const backU1 = sign < 0 && openFront ? sideR : w;
        if (sign > 0) {
          quad([-half, 0, face, backU0, h], [half, 0, face, backU1, h], [half, wall, face, backU1, eave], [-half, wall, face, backU0, eave]);
          quad([x, 0, z, sideR, h - 1], [x, 0, -z, sideL, h - 1], [x, wall, -z, sideL, eave + 1], [x, wall, z, sideR, eave + 1]);
        } else {
          quad([half, 0, face, backU1, h], [-half, 0, face, backU0, h], [-half, wall, face, backU0, eave], [half, wall, face, backU1, eave]);
          quad([x, 0, -z, sideL, h - 1], [x, 0, z, sideR, h - 1], [x, wall, z, sideR, eave + 1], [x, wall, -z, sideL, eave + 1]);
        }
        if (kind === "shed") {
          const rTop = Math.min(eave - 2, roofTop + 2);
          if (sign > 0) quad([-half, wall, face, 1, eave - 1], [half, wall, face, w - 1, eave - 1], [half, height, 0, w - 1, rTop], [-half, height, 0, 1, rTop]);
          else quad([half, wall, face, w - 1, eave - 1], [-half, wall, face, 1, eave - 1], [-half, height, 0, 1, rTop], [half, height, 0, w - 1, rTop]);
          const midU = (sideL + sideR) / 2;
          if (sign > 0) quad([x, wall, z, sideR, eave + 1], [x, wall, -z, sideL, eave + 1], [x, height, 0, midU, h - 1], [x, height, 0, midU, h - 1]);
          else quad([x, wall, -z, sideL, eave + 1], [x, wall, z, sideR, eave + 1], [x, height, 0, midU, h - 1], [x, height, 0, midU, h - 1]);
        } else {
          const top = eave - ridge;
          const gableU0 = sign < 0 && openFront ? sideL : 0;
          const gableU1 = sign < 0 && openFront ? sideR : w;
          const gableMid = (gableU0 + gableU1) / 2;
          if (sign > 0) quad([-half, wall, face, gableU0, eave], [half, wall, face, gableU1, eave], [0, height, face, gableMid, top], [0, height, face, gableMid, top]);
          else quad([half, wall, face, gableU1, eave], [-half, wall, face, gableU0, eave], [0, height, face, gableMid, top], [0, height, face, gableMid, top]);
          const edge = half + sign * (half - 3);
          if (sign > 0) quad([0, height, z, half, top], [0, height, -z, half, Math.max(roofTop + 2, 5)], [x, wall, -z, edge, ridge + 4], [x, wall, z, edge, eave - 1]);
          else quad([0, height, -z, half, Math.max(roofTop + 2, 5)], [0, height, z, half, top], [x, wall, z, edge, eave - 1], [x, wall, -z, edge, ridge + 4]);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    geometry.parameters = { width, height, depth };
    return geometry;
  }

  /** Atlas coordinates identify art across map versions without relying on local tile indices. */
  function collectScenery(geo, mapName) {
    const roofs = {
      "house:32:160": [0, 112, 80, 64], "house:736:256": [16, 112, 80, 48],
      "house:32:16": [0, 144, 64, 48, "shed"], "house:592:464": [16, 112, 80, 48],
      "house:736:464": [16, 112, 80, 48], "house:592:144": [0, 80, 80, 48],
      "house:320:464": [0, 112, 80, 40], "house:176:304": [32, 116, 112, 32],
      "winter:560:448": [0, 112, 80, 48], "winter:560:384": [0, 144, 64, 64, "shed"], "fort:160:608": [16, 112, 96, 48],
    };
    const caves = new Set(["outside:512:224", "outside:512:88", "outside:480:88", "winter:496:96", "winter:512:256", "doors:128:128"]);
    const trees = new Set([
      "outside:752:16", "outside:744:16", "outside:752:80", "outside:744:80",
      "outside:544:432", "outside:552:432", "outside:608:432", "outside:616:432", "outside:672:448", "outside:704:448",
      "outside:848:80", "outside:848:88", "outside:848:104", "outside:848:112", "outside:848:120", "outside:848:152",
      "outside:800:608", "outside:768:608", "outside:864:640", "outside:832:640", "outside:832:592",
      "winter:64:512", "winter:64:448", "winter:64:456", "winter:16:512", "winter:16:560", "winter:288:496", "winter:416:496",
      "winter:112:480", "winter:144:400", "winter:176:400", "winter:208:400", "winter:240:400", "winter:240:432", "winter:240:440",
      "winter:592:16", "winter:656:16", "winter:720:16", "winter:592:80", "winter:656:80", "winter:720:80",
      "winter:144:464", "winter:192:464", "winter:240:464",
      "jungle:240:80", "jungle:160:64", "jungle:16:304", "jungle:48:304",
      "beach:112:80", "beach:192:48",
      "custom2:112:384", "custom2:144:384", "custom2:208:384",
      "new:352:80", "new:400:80", "new:288:48", "new:160:256", "fort:80:544",
      "dungeon:224:352", "dungeon:240:352", "dungeon:208:320", "dungeon:816:168", "dungeon:848:200", "dungeon:64:128",
    ]);
    const crosses = new Set([
      "winter:192:352", "winter:144:352", "winter:152:352", "winter:288:352", "winter:416:352",
      "outside:680:312", "outside:608:320", "outside:624:320",
      "custom2:168:304", "custom2:176:304", "custom2:216:304",
    ]);
    const statues = new Set([
      "dungeon:720:128", "dungeon:752:304", "outside:688:144",
      "dungeon:16:304", "dungeon:16:312", "dungeon:400:256", "dungeon:400:272", "dungeon:416:288", "dungeon:800:200",
      "dark:208:272", "dark:256:272", "fort:544:112", "fort:528:112",
      "inside:144:488", "inside:304:480", "inside:528:144", "inside:528:208",
    ]);
    const isCanopyTile = (t) => t && t[0] === "outside" && t[1] >= 752 && t[1] <= 880 && t[2] >= 192 && t[2] <= 288 && (t[3] || 16) === 16 && (t[4] || 16) === 16;
    const isCliffTile = (t) => t && (t[3] || 16) === 16 && (t[4] || 16) === 16 && (
      (t[0] === "outside" && t[1] >= 464 && t[1] <= 576 && t[2] >= 16 && t[2] <= 416) ||
      (t[0] === "winter" && t[1] >= 480 && t[1] <= 592 && t[2] >= 16 && t[2] <= 304)
    );
    const keys = geo.tiles.map(t => t && t.slice(0, 3).join(":"));
    const buildings = [], models = new Map(), placed = new Set(), bushCells = new Map(), cliffCells = new Map();
    const canvasFor = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    const register = ([id, x, y]) => {
      const k = keys[id];
      if (caves.has(k)) {
        const bx = x - 16, top = y - 16;
        if (buildings.some(b => b.kind === "cave" && Math.abs(b.x - bx) < 32 && Math.abs(b.top - top) < 32)) return;
        const canvas = canvasFor(48, 48), ctx = canvas.getContext("2d");
        buildings.push({ x: bx, top, w: 48, eave: 16, kind: "cave", canvas, ctx, bottom: top + 48 });
        return;
      }
      const recipe = roofs[k];
      if (!recipe) return;
      const [offset, w, eave, wall, kind = "house"] = recipe;
      if (geo.tiles[id][3] < Math.min(64, w) && kind !== "shed") return;
      const top = y - offset;
      if (buildings.some(b => b.x === x && b.top === top)) return;
      const canvas = canvasFor(w, eave + wall), ctx = canvas.getContext("2d");
      buildings.push({ x, top, w, eave, kind, canvas, ctx, bottom: top + canvas.height });
    };
    for (const tile of geo.placements || []) register(tile);
    for (const group of geo.groups || []) for (const tile of group) register(tile);

    function add(canvas, kind, eave, x, z, key) {
      let template = models.get(key);
      if (!template) {
        const geometry = sceneryGeometry(canvas, kind, eave);
        if (!geometry) return false;
        const texture = new THREE.CanvasTexture(canvas);
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false;
        const material = new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, alphaTest: 0.28, roughness: 0.94 });
        models.set(key, template = { geometry, material });
      }
      const mesh = new THREE.Mesh(template.geometry, template.material);
      mesh.position.set(x, 0, z);
      mesh.castShadow = mesh.receiveShadow = true;
      mapGroup.add(mesh);
      props.push(mesh);
      return true;
    }
    function liftProp(id, x, y, w, h, kind) {
      const at = kind + ":" + x + ":" + y;
      if (placed.has(at)) return true;
      const mKey = kind + ":" + id;
      let canvas;
      if (!models.has(mKey)) {
        canvas = canvasFor(w, h);
        if (!drawTileToCtx(canvas.getContext("2d"), mapName, id, 0, 0)) return false;
      }
      if (!add(canvas, kind, 0, x + w / 2, y + h - Math.min(4, h * 0.15), mKey)) return false;
      placed.add(at);
      return true;
    }
    function lift(id, x, y, w, h) {
      const k = keys[id], t = geo.tiles[id];
      if (trees.has(k) && w >= 16 && h >= 16) return liftProp(id, x, y, w, h, "tree");
      if (crosses.has(k) && w >= 16 && h >= 16) return liftProp(id, x, y, w, h, "cross");
      if (statues.has(k) && w >= 16 && h >= 16) return liftProp(id, x, y, w, h, "statue");
      if (isCanopyTile(t)) {
        bushCells.set(Math.floor(x / 16) + "," + Math.floor(y / 16), { gx: Math.floor(x / 16), gy: Math.floor(y / 16), id, bark: t[2] >= 240 });
        return false;
      }
      const set = t[0];
      for (const b of buildings) {
        if (x < b.x || x >= b.x + b.w || y < b.top || y >= b.bottom) continue;
        if (b.kind === "cave") {
          const isRock = (set === "outside" && t[1] >= 448 && t[1] <= 592 && t[2] <= 304) ||
            (set === "winter" && t[1] >= 464 && t[1] <= 592 && t[2] <= 304) || set === "doors";
          if (!isRock) continue;
          return drawTileToCtx(b.ctx, mapName, id, x - b.x, y - b.top);
        }
        if (set !== "house" && set !== "winter" && set !== "doors" && set !== "fort") continue;
        if (set === "winter" && Math.max(w, h) < 64 && y < b.top + b.eave) continue;
        return drawTileToCtx(b.ctx, mapName, id, x - b.x, y - b.top);
      }
      if (isCliffTile(t) && !caves.has(k)) {
        const sideKind = set === "winter" ? "winter" : t[2] >= 304 ? "sand" : t[2] >= 144 ? "gray" : "brown";
        cliffCells.set(Math.floor(x / 16) + "," + Math.floor(y / 16), { gx: Math.floor(x / 16), gy: Math.floor(y / 16), id, set, sideKind });
        return false;
      }
      return false;
    }
    function group(grp) {
      const [id, x, y] = grp[0], t = geo.tiles[id];
      if (!t) return false;
      const k = keys[id];
      if (grp.length === 1 && (trees.has(k) || crosses.has(k) || statues.has(k))) return lift(id, x, y, t[3], t[4] || t[3]);
      if (k === "winter:632:160") {
        const c = canvasFor(64, 64);
        for (const [i, a, b] of grp) drawTileToCtx(c.getContext("2d"), mapName, i, a - x, b - y);
        return add(c, "dome", 0, x + 32, y + 60, id);
      }
      if (!grp.some(([i]) => roofs[keys[i]] || keys[i] === "house:176:160")) return false;
      let drawn = false;
      for (const [i, a, b] of grp) {
        const def = geo.tiles[i];
        drawn = lift(i, a, b, def[3], def[4] || def[3]) || drawn;
      }
      return drawn;
    }
    function fillFootprints(chunks, getChunk, markLand) {
      const samplePatch = (sx, sy) => {
        const cx = Math.floor(sx / CHUNK), cy = Math.floor(sy / CHUNK);
        const ch = chunks.get(cx + "," + cy);
        if (!ch) return null;
        const lx = sx - cx * CHUNK, ly = sy - cy * CHUNK;
        if (lx < 0 || ly < 0 || lx + 16 > CHUNK || ly + 16 > CHUNK) return null;
        const data = ch.ctx.getImageData(lx, ly, 16, 16).data;
        for (let i = 3; i < data.length; i += 4) if (data[i] < 220) return null;
        const patch = canvasFor(16, 16);
        patch.getContext("2d").drawImage(ch.canvas, lx, ly, 16, 16, 0, 0, 16, 16);
        return patch;
      };
      for (const b of buildings) {
        const fx0 = b.x - 8, fx1 = b.x + b.w + 8, fy0 = b.top - 8, fy1 = b.bottom + 8;
        markLand(fx0, fy0, fx1 - fx0, fy1 - fy0, false);
        const probes = [
          [b.x + Math.floor(b.w / 2), b.bottom + 8], [b.x + Math.floor(b.w / 2), b.top - 24],
          [b.x - 24, b.bottom - 16], [b.x + b.w + 8, b.bottom - 16],
          [b.x - 24, b.top], [b.x + b.w + 8, b.top],
        ];
        let patch = null;
        for (const [px, py] of probes) {
          patch = samplePatch(px, py);
          if (patch) break;
        }
        if (!patch) continue;
        const c0x = Math.floor(fx0 / CHUNK), c1x = Math.floor((fx1 - 1) / CHUNK);
        const c0y = Math.floor(fy0 / CHUNK), c1y = Math.floor((fy1 - 1) / CHUNK);
        for (let cy = c0y; cy <= c1y; cy++) {
          for (let cx = c0x; cx <= c1x; cx++) {
            const ch = getChunk(cx, cy);
            const x0 = Math.max(fx0, cx * CHUNK), x1 = Math.min(fx1, (cx + 1) * CHUNK);
            const y0 = Math.max(fy0, cy * CHUNK), y1 = Math.min(fy1, (cy + 1) * CHUNK);
            ch.ctx.save();
            ch.ctx.beginPath();
            ch.ctx.rect(x0 - cx * CHUNK, y0 - cy * CHUNK, x1 - x0, y1 - y0);
            ch.ctx.clip();
            ch.ctx.globalCompositeOperation = "destination-over";
            for (let y = y0; y < y1; y += 16) {
              for (let x = x0; x < x1; x += 16) ch.ctx.drawImage(patch, x - cx * CHUNK, y - cy * CHUNK);
            }
            ch.ctx.restore();
            touchChunk(ch, x0 - cx * CHUNK, y0 - cy * CHUNK, x1 - x0, y1 - y0);
          }
        }
      }
    }
    function buildBushes() {
      if (!bushCells.size) return;
      const sample = bushCells.values().next().value;
      const src = window.tile_textures?.[mapName]?.[sample.id]?.[0]?.baseTexture?.source;
      const iw = src?.naturalWidth || src?.width || 0, ih = src?.naturalHeight || src?.height || 0;
      if (!src || !(iw > 0 && ih > 0)) return;
      const bushTex = new THREE.Texture(src);
      bushTex.magFilter = THREE.NearestFilter;
      bushTex.minFilter = THREE.NearestFilter;
      bushTex.colorSpace = THREE.SRGBColorSpace;
      bushTex.generateMipmaps = false;
      bushTex.needsUpdate = true;
      const xyz = [], uv = [];
      const h = 24;
      const push = (a, b, c, d, f) => {
        const u0 = f.x / iw, u1 = (f.x + f.width) / iw;
        const v1 = 1 - f.y / ih, v0 = 1 - (f.y + f.height) / ih;
        const pts = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          xyz.push(pts[i][0][0], pts[i][0][1], pts[i][0][2]);
          uv.push(pts[i][1], pts[i][2]);
        }
      };
      const leafFrame = { x: 768, y: 208, width: 16, height: 16 };
      const barkFrame = { x: 800, y: 272, width: 16, height: 16 };
      for (const cell of bushCells.values()) {
        const frame = window.tile_textures?.[mapName]?.[cell.id]?.[0]?.frame;
        if (!frame) continue;
        const side = cell.bark ? barkFrame : leafFrame;
        const x0 = cell.gx * 16, x1 = x0 + 16, z0 = cell.gy * 16, z1 = z0 + 16;
        push([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], frame);
        if (!bushCells.has(cell.gx + "," + (cell.gy + 1))) push([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], side);
        if (!bushCells.has(cell.gx + "," + (cell.gy - 1))) push([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], side);
        if (!bushCells.has((cell.gx + 1) + "," + cell.gy)) push([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], side);
        if (!bushCells.has((cell.gx - 1) + "," + cell.gy)) push([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], side);
      }
      if (!xyz.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ map: bushTex, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.94 });
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mapGroup.add(mesh);
    }
    function buildCliffs() {
      if (!cliffCells.size) return;
      const bySet = new Map();
      for (const cell of cliffCells.values()) {
        if (!bySet.has(cell.set)) bySet.set(cell.set, []);
        bySet.get(cell.set).push(cell);
      }
      const sideFrames = {
        brown: { x: 480, y: 96, width: 16, height: 16 },
        gray: { x: 480, y: 240, width: 16, height: 16 },
        sand: { x: 480, y: 368, width: 16, height: 16 },
        winter: { x: 496, y: 112, width: 16, height: 16 },
      };
      for (const [, list] of bySet) {
        const src = window.tile_textures?.[mapName]?.[list[0].id]?.[0]?.baseTexture?.source;
        const iw = src?.naturalWidth || src?.width || 0, ih = src?.naturalHeight || src?.height || 0;
        if (!src || !(iw > 0 && ih > 0)) continue;
        const cliffTex = new THREE.Texture(src);
        cliffTex.magFilter = THREE.NearestFilter;
        cliffTex.minFilter = THREE.NearestFilter;
        cliffTex.colorSpace = THREE.SRGBColorSpace;
        cliffTex.generateMipmaps = false;
        cliffTex.needsUpdate = true;
        const xyz = [], uv = [];
        const h = 24;
        const push = (a, b, c, d, f) => {
          const u0 = f.x / iw, u1 = (f.x + f.width) / iw;
          const v1 = 1 - f.y / ih, v0 = 1 - (f.y + f.height) / ih;
          const pts = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]];
          for (const i of [0, 1, 2, 0, 2, 3]) {
            xyz.push(pts[i][0][0], pts[i][0][1], pts[i][0][2]);
            uv.push(pts[i][1], pts[i][2]);
          }
        };
        for (const cell of list) {
          const frame = window.tile_textures?.[mapName]?.[cell.id]?.[0]?.frame;
          if (!frame) continue;
          const side = sideFrames[cell.sideKind] || frame;
          const x0 = cell.gx * 16, x1 = x0 + 16, z0 = cell.gy * 16, z1 = z0 + 16;
          push([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], frame);
          if (!cliffCells.has(cell.gx + "," + (cell.gy + 1))) push([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], side);
          if (!cliffCells.has(cell.gx + "," + (cell.gy - 1))) push([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], side);
          if (!cliffCells.has((cell.gx + 1) + "," + cell.gy)) push([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], side);
          if (!cliffCells.has((cell.gx - 1) + "," + cell.gy)) push([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], side);
        }
        if (!xyz.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({ map: cliffTex, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.94 });
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = mesh.receiveShadow = true;
        mapGroup.add(mesh);
      }
    }
    function finish() {
      for (const b of buildings) {
        const depth = b.kind === "cave" ? Math.round(b.w * 0.72) : Math.min(b.w * 0.76, b.eave * 1.12);
        add(b.canvas, b.kind, b.eave, b.x + b.w / 2, b.bottom - depth / 2, b);
      }
      buildBushes();
      buildCliffs();
    }
    return { lift, group, fillFootprints, finish };
  }

  function touchChunk(ch, x, y, w, h) {
    ch.left = Math.min(ch.left, x);
    ch.top = Math.min(ch.top, y);
    ch.right = Math.max(ch.right, x + w);
    ch.bottom = Math.max(ch.bottom, y + h);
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

    const defaultSet = geo.tiles?.[geo.default]?.[0] || "";
    const isIndoorMap = mapName !== "mforest" && (/^(inside|dungeon|dark|biocaves|fort)$/.test(defaultSet) || /^winter_(cave|cove|instance)$/.test(mapName));
    const chunks = new Map();
    const landCells = new Set();
    const roomCells = new Set();
    const scenery = collectScenery(geo, mapName);
    const stride = 1048576;
    const cellKey = (cx, cy) => cy * stride + cx + stride / 2;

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
        ch = { cx, cy, canvas: c, ctx, left: CHUNK, top: CHUNK, right: 0, bottom: 0 };
        if (!hasWaterDefault) touchChunk(ch, 0, 0, CHUNK, CHUNK);
        chunks.set(k, ch);
      }
      return ch;
    };

    const markLand = (wx, wy, tw, th, water) => {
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
      if (isIndoorMap && !water) {
        const r0x = Math.floor(wx / 16), r1x = Math.floor((wx + tw - 1) / 16);
        const r0y = Math.floor(wy / 16), r1y = Math.floor((wy + th - 1) / 16);
        for (let gy = r0y; gy <= r1y; gy++) {
          for (let gx = r0x; gx <= r1x; gx++) roomCells.add(cellKey(gx, gy));
        }
      }
    };

    const drawStamp = (idx, wx, wy, tw, th, water) => {
      const c0x = Math.floor(wx / CHUNK), c1x = Math.floor((wx + tw - 1) / CHUNK);
      const c0y = Math.floor(wy / CHUNK), c1y = Math.floor((wy + th - 1) / CHUNK);
      for (let cy = c0y; cy <= c1y; cy++) {
        for (let cx = c0x; cx <= c1x; cx++) {
          const ch = water && hasWaterDefault ? chunks.get(cx + "," + cy) : getChunk(cx, cy);
          if (!ch) continue;
          const lx = wx - cx * CHUNK, ly = wy - cy * CHUNK;
          if (water) {
            ch.ctx.clearRect(lx, ly, tw, th);
          } else if (drawTileToCtx(ch.ctx, mapName, idx, lx, ly)) {
            touchChunk(ch, lx, ly, tw, th);
          }
        }
      }
      markLand(wx, wy, tw, th, water);
    };

    let waterIdx = hasWaterDefault ? geo.default : -1;
    for (const pl of geo.placements || []) {
      const idx = pl[0], def = geo.tiles?.[idx];
      if (!def) continue;
      const tw = def[3] || 16, th = def[4] || tw;
      const water = isWaterTile(geo, idx);
      if (water && waterIdx < 0) waterIdx = idx;
      const x1 = pl[1], y1 = pl[2], x2 = pl[3] ?? x1, y2 = pl[4] ?? y1;
      for (let x = x1; x <= x2; x += tw) {
        for (let y = y1; y <= y2; y += th) {
          if (scenery.lift(idx, x, y, tw, th)) markLand(x, y, tw, th, false);
          else drawStamp(idx, x, y, tw, th, water);
        }
      }
    }
    scenery.fillFootprints(chunks, getChunk, markLand);

    if (waterIdx >= 0) {
      const waterW = maxX - minX + 24000;
      const waterH = maxY - minY + 24000;
      const wTex = buildWaterTileTexture(mapName, waterIdx);
      const wMat = makeWaterShader(wTex);
      const wGeo = new THREE.PlaneGeometry(waterW, waterH);
      wGeo.rotateX(-Math.PI / 2);
      waterMesh = new THREE.Mesh(wGeo, wMat);
      waterMesh.position.set((minX + maxX) / 2, WATER_Y, (minY + maxY) / 2);
      mapGroup.add(waterMesh);
    }

    indoor = isIndoorMap;
    applyLighting();
    for (const ch of chunks.values()) {
      if (ch.right <= ch.left || ch.bottom <= ch.top) continue;
      const left = Math.max(0, Math.floor((ch.left - 2) / 16) * 16);
      const top = Math.max(0, Math.floor((ch.top - 2) / 16) * 16);
      const width = Math.min(CHUNK, Math.ceil((ch.right + 2) / 16) * 16) - left;
      const height = Math.min(CHUNK, Math.ceil((ch.bottom + 2) / 16) * 16) - top;
      if (width < CHUNK || height < CHUNK) {
        const cropped = document.createElement("canvas");
        cropped.width = width;
        cropped.height = height;
        cropped.getContext("2d").drawImage(ch.canvas, -left, -top);
        ch.canvas.width = 0;
        ch.canvas = cropped;
        ch.ctx = null;
      }
      const tex = new THREE.CanvasTexture(ch.canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.1, roughness: 0.92, metalness: 0.0 });
      const g = new THREE.PlaneGeometry(width, height);
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(ch.cx * CHUNK + left + width / 2, 0, ch.cy * CHUNK + top + height / 2);
      mesh.receiveShadow = true;
      mapGroup.add(mesh);
    }

    if (hasWaterDefault && landCells.size) {
      const positions = [];
      const normals = [];
      const pushFace = (x1, z1, x2, z2, nx, nz) => {

        positions.push(
          x1, 0, z1, x2, WATER_Y, z2, x2, 0, z2,
          x1, 0, z1, x1, WATER_Y, z1, x2, WATER_Y, z2,
        );
        for (let i = 0; i < 6; i++) normals.push(nx, 0, nz);
      };
      for (const ck of landCells) {
        const gy = Math.floor(ck / stride), gx = ck - gy * stride - stride / 2;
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

    if (isIndoorMap && roomCells.size) {
      const wallH = defaultSet === "inside" || defaultSet === "fort" ? 40 : 48;
      const styles = {
        inside: ["#5a4636", "#463528", "#6d5642"], fort: ["#524d47", "#3f3b36", "#645e57"],
        winter: ["#4b6278", "#394d60", "#5f7a94"], dark: ["#211f33", "#161524", "#2e2b47"],
        biocaves: ["#2d3f37", "#202e28", "#3b5247"], dungeon: ["#3a3642", "#2b2833", "#494454"],
      };
      const [base, mortar, hi] = styles[defaultSet] || styles.dungeon;
      const wc = document.createElement("canvas");
      wc.width = 32;
      wc.height = 32;
      const wctx = wc.getContext("2d");
      wctx.fillStyle = base;
      wctx.fillRect(0, 0, 32, 32);
      wctx.fillStyle = mortar;
      for (let y = 0; y < 32; y += 8) {
        wctx.fillRect(0, y, 32, 1);
        const off = (y / 8) % 2 ? 8 : 0;
        for (let x = off; x < 32; x += 16) wctx.fillRect(x, y, 1, 8);
      }
      wctx.fillStyle = hi;
      for (let y = 1; y < 32; y += 8) wctx.fillRect(0, y, 32, 1);
      wctx.fillStyle = "rgba(0,0,0,0.28)";
      wctx.fillRect(0, 26, 32, 6);
      const wallTex = new THREE.CanvasTexture(wc);
      wallTex.magFilter = THREE.NearestFilter;
      wallTex.minFilter = THREE.NearestFilter;
      wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
      wallTex.colorSpace = THREE.SRGBColorSpace;
      wallTex.generateMipmaps = false;

      const smooth = new Set(roomCells);
      for (const ck of roomCells) {
        const gy = Math.floor(ck / stride), gx = ck - gy * stride - stride / 2;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nk = cellKey(gx + dx, gy + dy);
          if (smooth.has(nk)) continue;
          let adj = 0;
          for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (roomCells.has(cellKey(gx + dx + ax, gy + dy + ay))) adj++;
          if (adj >= 3) smooth.add(nk);
        }
      }

      const positions = [], normals = [], uvs = [];
      const pushWall = (x1, z1, x2, z2, nx, nz) => {
        positions.push(
          x1, 0, z1, x2, 0, z2, x2, wallH, z2,
          x1, 0, z1, x2, wallH, z2, x1, wallH, z1,
        );
        uvs.push(0, 0, 0.5, 0, 0.5, wallH / 32, 0, 0, 0.5, wallH / 32, 0, wallH / 32);
        for (let i = 0; i < 6; i++) normals.push(nx, 0, nz);
      };
      for (const ck of smooth) {
        const gy = Math.floor(ck / stride), gx = ck - gy * stride - stride / 2;
        const x0 = gx * 16, x1 = x0 + 16, z0 = gy * 16, z1 = z0 + 16;
        const n = !smooth.has(cellKey(gx, gy - 1)), s = !smooth.has(cellKey(gx, gy + 1));
        const w = !smooth.has(cellKey(gx - 1, gy)), e = !smooth.has(cellKey(gx + 1, gy));
        if (n && (!smooth.has(cellKey(gx - 1, gy - 1)) || !smooth.has(cellKey(gx + 1, gy - 1)))) pushWall(x0, z0, x1, z0, 0, 1);
        if (s && (!smooth.has(cellKey(gx - 1, gy + 1)) || !smooth.has(cellKey(gx + 1, gy + 1)))) pushWall(x1, z1, x0, z1, 0, -1);
        if (w && (!smooth.has(cellKey(gx - 1, gy - 1)) || !smooth.has(cellKey(gx - 1, gy + 1)))) pushWall(x0, z1, x0, z0, 1, 0);
        if (e && (!smooth.has(cellKey(gx + 1, gy - 1)) || !smooth.has(cellKey(gx + 1, gy + 1)))) pushWall(x1, z0, x1, z1, -1, 0);
      }
      if (positions.length) {
        const wallGeo = new THREE.BufferGeometry();
        wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        wallGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
        wallGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.94, metalness: 0, side: THREE.FrontSide });
        const wallMesh = new THREE.Mesh(wallGeo, wallMat);
        wallMesh.receiveShadow = true;
        mapGroup.add(wallMesh);
      }
    }

    for (const grp of geo.groups || []) {
      if (!grp.length || scenery.group(grp)) continue;
      let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
      for (const tile of grp) {
        const def = geo.tiles?.[tile[0]];
        if (!def) continue;
        const tw = def[3] || 16, th = def[4] || tw;
        const x2 = tile[3] ?? tile[1];
        const y2 = tile[4] ?? tile[2];
        if (tile[1] < gx0) gx0 = tile[1];
        if (tile[2] < gy0) gy0 = tile[2];
        if (x2 + tw > gx1) gx1 = x2 + tw;
        if (y2 + th > gy1) gy1 = y2 + th;
      }
      const pw = Math.ceil(gx1 - gx0), ph = Math.ceil(gy1 - gy0);
      if (!(pw > 0 && ph > 0 && pw <= 4096 && ph <= 1024 && pw * ph <= 524288)) continue;
      const c = document.createElement("canvas");
      c.width = pw;
      c.height = ph;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      for (const tile of grp) {
        const def = geo.tiles?.[tile[0]];
        if (!def) continue;
        const tw = def[3] || 16, th = def[4] || tw;
        const x2 = tile[3] ?? tile[1];
        const y2 = tile[4] ?? tile[2];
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
      const solidProp = pw >= 12 && ph >= 14 && pw <= 64 && ph <= 80 && pw < ph * 2.2;
      const geoProp = solidProp ? sceneryGeometry(c, "statue", 0) : new THREE.PlaneGeometry(pw, ph);
      const mesh = new THREE.Mesh(geoProp, mat);
      mesh.position.set(gx0 + pw / 2, solidProp ? 0 : ph / 2, gy1 - (Number(grp[0][5]) || 0));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mapGroup.add(mesh);
      props.push(mesh);
    }
    scenery.finish();
  }

  function releaseSource(entry) {
    if (entry.onUpdate) entry.base.off("update", entry.onUpdate);
    entry.tex.dispose();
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
      entry = { tex, w, h, dirty, src, last: frameNumber };
      if (!isImg && base.dirtyId == null && typeof base.on === "function" && typeof base.off === "function") {
        entry.base = base;
        entry.onUpdate = () => { tex.needsUpdate = true; };
        base.on("update", entry.onUpdate);
      }
      ownedTextures.add(entry);
      sourceTex.set(src, entry);
    } else if (entry.dirty !== dirty || entry.w !== w || entry.h !== h) {
      entry.tex.needsUpdate = true;
      entry.w = w;
      entry.h = h;
      entry.dirty = dirty;
    }
    entry.last = frameNumber;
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

  /** Reuse the pooled plane's existing float32 UVs until its atlas rectangle or flip changes. */
  function setBillboardUV(uv, left, right, top, bottom) {
    const values = uv.array;
    if (values[0] === Math.fround(left) && values[2] === Math.fround(right) &&
        values[1] === Math.fround(top) && values[5] === Math.fround(bottom)) return;
    uv.setXY(0, left, top);
    uv.setXY(1, right, top);
    uv.setXY(2, left, bottom);
    uv.setXY(3, right, bottom);
    uv.needsUpdate = true;
  }

  function getPlateTexture(w, color) {
    const key = w + ":" + color;
    let tex = plateTextures.get(key);
    if (tex) return tex;
    const scale = 2;
    const cw = Math.max(8, (w * 2 + 4) * scale);
    const ch = 14 * scale;
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext("2d");
    const cx = cw / 2, cy = ch / 2, hw = w * scale, hh = 5 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - hw + scale, cy - hh);
    ctx.lineTo(cx + hw + scale, cy - hh);
    ctx.lineTo(cx + hw - scale, cy + hh);
    ctx.lineTo(cx - hw - scale, cy + hh);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = scale;
    ctx.strokeStyle = "#0b0d10";
    ctx.stroke();
    tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    plateTextures.set(key, tex);
    return tex;
  }

  function placeSprites(node, wx, wz, liftY, yawRad, pitchTilt, ox, oy, sx, sy, alpha, depth, isText, state) {
    if (!node || node._destroyed || node.visible === false || node.renderable === false || depth > 5) return;
    const a = alpha * (node.alpha === undefined ? 1 : Number(node.alpha));
    if (!(a > 0.04)) return;
    const lx = depth === 0 ? 0 : ox + (node.x || 0) * sx;
    const ly = depth === 0 ? 0 : oy + (node.y || 0) * sy;
    const lsx = (depth === 0 ? 1 : sx) * (node.scale?.x ?? 1);
    const lsy = (depth === 0 ? 1 : sy) * (node.scale?.y ?? 1);
    if (typeof node.updateText === "function") node.updateText(true);
    const rx = Math.cos(yawRad), rz = -Math.sin(yawRad);

    if (node.__piPlate) {
      const pw = node.__piPlate.w * 2 + 4, ph = 14;
      const pTex = getPlateTexture(node.__piPlate.w, node.__piPlate.color);
      const slot = acquireBillboard();
      const m = slot.mesh, mat = m.material;
      if (!mat.map) mat.needsUpdate = true;
      mat.map = pTex;
      mat.color.setHex(0xffffff);
      mat.opacity = a;
      if (mat.emissiveMap !== pTex) {
        if (!mat.emissiveMap) mat.needsUpdate = true;
        mat.emissiveMap = pTex;
      }
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 0.85;
      mat.depthWrite = false;
      m.castShadow = false;
      const layer = state.layer++;
      m.renderOrder = 2000 + layer;
      setBillboardUV(slot.uvAttr, 0, 1, 1, 0);
      m.scale.set(pw, ph, 1);
      const toward = -ly * Math.sin(pitchTilt) + layer * 0.16;
      m.position.set(wx + rx * lx - rz * toward, liftY - ly * Math.cos(pitchTilt), wz + rz * lx + rx * toward);
      m.rotation.set(pitchTilt, yawRad, 0, "YXZ");
    }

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
          if (!mat.map) mat.needsUpdate = true;
          mat.map = info.tex;
          const tint = typeof node.tint === "number" ? node.tint : 0xffffff;
          mat.color.setHex(tint);
          mat.opacity = a;
          const preset = LIGHT_PRESETS[options.lighting] || LIGHT_PRESETS.day;
          const textLike = isText || typeof node.updateText === "function" || Boolean(state.inPlate);
          const glow = textLike ? 0.8 : preset.spriteGlow;
          if (mat.emissiveMap !== info.tex) {
            if (!mat.emissiveMap) mat.needsUpdate = true;
            mat.emissiveMap = info.tex;
          }
          mat.emissive.setHex(tint);
          mat.emissiveIntensity = glow;
          mat.depthWrite = !textLike;
          m.castShadow = options.shadows && !textLike && depth <= 1;
          const layer = state.layer++;
          m.renderOrder = (textLike ? 2000 : 100) + layer;

          let fy = f.y;
          if (state.dirShift && !textLike && depth <= 1 && info.h >= f.height * 4) {
            const shifted = f.y + state.dirShift * f.height;
            if (shifted >= 0 && shifted + f.height <= info.h && Math.floor(f.y / (f.height * 4)) === Math.floor(shifted / (f.height * 4))) {
              fy = shifted;
            }
          }
          const u0 = f.x / info.w, u1 = (f.x + f.width) / info.w;
          const vTop = 1 - fy / info.h, vBot = 1 - (fy + f.height) / info.h;
          const flipX = lsx < 0;
          const ua = flipX ? u1 : u0, ub = flipX ? u0 : u1;
          setBillboardUV(slot.uvAttr, ua, ub, vTop, vBot);

          m.scale.set(w, h, 1);
          const toward = -cy * Math.sin(pitchTilt) + layer * 0.16;
          m.position.set(wx + rx * cx - rz * toward, liftY - cy * Math.cos(pitchTilt), wz + rz * cx + rx * toward);
          m.rotation.set(pitchTilt, yawRad, 0, "YXZ");
        }
      }
    }
    if (Array.isArray(node.children) && node.children.length) {
      const wasPlate = state.inPlate;
      if (node.__piPlate) state.inPlate = true;
      for (let i = 0; i < node.children.length; i++) {
        placeSprites(node.children[i], wx, wz, liftY, yawRad, pitchTilt, lx, ly, lsx, lsy, a, depth + 1, isText, state);
      }
      state.inPlate = wasPlate;
    }
  }

  function updateWeather(mapName, time, x, z) {
    const kind = options.weather === "auto" ? (!indoor && /winter|snow|ice/.test(mapName) ? "snow" : "off") : options.weather;
    if (kind !== weatherKind) {
      if (weather) {
        scene.remove(weather);
        weather.geometry.dispose();
        weather.material.dispose();
        weather = null;
      }
      weatherKind = kind;
      if (kind === "off") return;
      const rain = kind === "rain";
      const positions = new Float32Array(650 * (rain ? 6 : 3));
      for (let i = 0; i < positions.length; i += rain ? 6 : 3) {
        positions[i] = Math.random() * 1000;
        positions[i + 1] = Math.random() * 380;
        positions[i + 2] = Math.random() * 1000;
        if (rain) {
          positions[i + 3] = positions[i] - 2;
          positions[i + 4] = positions[i + 1] + 12;
          positions[i + 5] = positions[i + 2];
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const material = { transparent: true, depthWrite: false, opacity: rain ? 0.36 : 0.85, color: rain ? 0xc2e1ff : 0xf0faff };
      weather = rain ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial(material)) :
        new THREE.Points(geo, new THREE.PointsMaterial({ ...material, size: 2.4 }));
      weather.frustumCulled = false;
      scene.add(weather);
    }
    if (!weather) return;
    const attr = weather.geometry.attributes.position;
    const dt = Math.min(60, time - (lastFrame || time)) / 1000;
    const rain = kind === "rain";
    for (let i = 0; i < attr.count; i += rain ? 2 : 1) {
      const px = attr.getX(i) + dt * (rain ? 65 : 12 + Math.sin(i + time / 800) * 14);
      const py = (attr.getY(i) + 380 - dt * (rain ? 390 : 42)) % 380;
      const pz = attr.getZ(i);
      const wx = px - 1000 * Math.floor((px - x + 500) / 1000);
      const wz = pz - 1000 * Math.floor((pz - z + 500) / 1000);
      attr.setXYZ(i, wx, py, wz);
      if (rain) attr.setXYZ(i + 1, wx - 2, py + 12, wz);
    }
    attr.needsUpdate = true;
  }

  function renderFrame(timeMs) {
    try { drawFrame(timeMs); } catch (error) { fallback(error); }
  }

  function drawFrame(timeMs) {
    raf = 0;
    if (!enabled || window.__piViewPaused || document.hidden) return;
    raf = requestAnimationFrame(renderFrame);
    if (!window.renderer || !window.map || !renderer || !scene) {
      window.__pi3DReady = false;
      return;
    }

    const view = window.renderer.view;
    const w = Math.max(1, Math.round(view.clientWidth || window.innerWidth || 800));
    const h = Math.max(1, Math.round(view.clientHeight || window.innerHeight || 600));
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) ||
        renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const mapName = String(window.current_map || "");
    if (mapName !== builtMap || !builtMap) {
      window.__pi3DReady = false;
      const geo = window.G?.geometry?.[mapName];
      const tiles = window.tile_textures?.[mapName];
      if (!mapName || !geo || !tiles || !tiles.some(t => t?.[0]?.baseTexture?.source)) {
        view.style.visibility = originalVisibility;
        renderer.domElement.style.visibility = "hidden";
        return;
      }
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
    distanceZoom += (zoom - distanceZoom) * (lastFrame ? 1 - Math.exp(-Math.max(0, timeMs - lastFrame) / 85) : 1);
    const dist = 475 / distanceZoom;
    const horiz = Math.cos(tiltRad) * dist;

    camera.position.set(camX + Math.sin(yawRad) * horiz, Math.sin(tiltRad) * dist, camZ + Math.cos(yawRad) * horiz);
    camera.lookAt(camX, 16, camZ);
    groundRing.visible = options.marker && !!pos;
    groundRing.position.set(camX, 0.8, camZ);
    updateWeather(mapName, timeMs, camX, camZ);
    lastFrame = timeMs;
    const forwardX = Math.sin(yawRad) || 1e-9, forwardZ = Math.cos(yawRad) || 1e-9;
    for (const prop of props) {
      const dx = prop.position.x - camX, dz = prop.position.z - camZ;
      const { width, height, depth = 1 } = prop.geometry.parameters;
      const near = Math.max(0, (dx - Math.sign(forwardX) * width / 2) / forwardX || 0, (dz - Math.sign(forwardZ) * depth / 2) / forwardZ || 0);
      const far = Math.min((dx + Math.sign(forwardX) * width / 2) / forwardX, (dz + Math.sign(forwardZ) * depth / 2) / forwardZ);
      prop.visible = !(far > near && near < horiz && height > 14 + near * (camera.position.y - 16) / horiz);
    }

    sun.position.set(camX + 260, 420, camZ + 220);
    sun.target.position.set(camX, 0, camZ);
    sun.target.updateMatrixWorld();

    spriteUsed = 0;
    frameNumber++;
    const pitchTilt = -Math.max(0, (tiltRad - 0.52) * 0.35);
    const camFwdX = Math.sin(yawRad), camFwdZ = Math.cos(yawRad);
    const camRightX = Math.cos(yawRad), camRightZ = -Math.sin(yawRad);
    const dirVec = [[0, 1], [-1, 0], [1, 0], [0, -1]];
    const seen = new Set();
    const addNode = (node, liftY, isText) => {
      if (!node || node._destroyed || node.visible === false || seen.has(node)) return;
      seen.add(node);
      const p = entityPos(node);
      if (!p || Math.hypot(p.x - camX, p.y - camZ) > RANGE) return;
      let wx = p.x, wz = p.y, dirShift = 0;
      const tgt = !isText && node.target ? (window.entities?.[node.target] || (window.character?.name === node.target ? window.character : null)) : null;
      const tp = tgt && !tgt._destroyed ? entityPos(tgt) : null;
      if (!isText && node.type === "monster" && tp) {
        let dx = wx - tp.x, dz = wz - tp.y;
        const dist = Math.hypot(dx, dz);
        if (dist < 14) {
          if (dist > 0.5) { dx /= dist; dz /= dist; }
          else {
            let h = 0;
            const s = String(node.id || "");
            for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
            const ang = (Math.abs(h) % 360) * Math.PI / 180;
            dx = Math.cos(ang);
            dz = Math.sin(ang);
          }
          wx = tp.x + dx * 14;
          wz = tp.y + dz * 14;
        }
      }
      if (!isText && typeof node.direction === "number" && node.direction >= 0 && node.direction <= 3) {
        let fx = dirVec[node.direction][0], fz = dirVec[node.direction][1];
        if (node.moving && Number.isFinite(node.going_x) && Number.isFinite(node.going_y)) {
          const mdx = node.going_x - wx, mdz = node.going_y - wz;
          if (Math.hypot(mdx, mdz) > 1) { fx = mdx; fz = mdz; }
        } else if (tp) {
          const tdx = tp.x - wx, tdz = tp.y - wz;
          if (Math.hypot(tdx, tdz) > 1) { fx = tdx; fz = tdz; }
        }
        const viewToward = fx * camFwdX + fz * camFwdZ;
        const viewRight = fx * camRightX + fz * camRightZ;
        const desiredDir = Math.abs(viewRight) > Math.abs(viewToward) ? (viewRight > 0 ? 2 : 1) : (viewToward >= 0 ? 0 : 3);
        dirShift = desiredDir - node.direction;
      }
      placeSprites(node, wx, wz, liftY, yawRad, pitchTilt, 0, 0, 1, 1, 1, 0, isText, { layer: 0, dirShift, inPlate: false });
    };

    if (window.character) addNode(window.character, 0, false);
    for (const npc of window.map_npcs || []) addNode(npc, 0, false);
    for (const obj of Object.values(window.animatables || {})) addNode(obj, 0, false);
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
    if (frameNumber % 120 === 0) {
      for (const entry of ownedTextures) {
        if (entry.last > frameNumber - 120) continue;
        releaseSource(entry);
        sourceTex.delete(entry.src);
        ownedTextures.delete(entry);
      }
      while (spritePool.length > spriteUsed + 48) {
        const { mesh } = spritePool.pop();
        entityGroup.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
    renderer.render(scene, camera);
    window.__pi3DReady = mapName;
    if (view.style.visibility !== "hidden") {
      view.style.visibility = "hidden";
    }
    renderer.domElement.style.visibility = "visible";
  }

  function syncLoop() {
    if (!enabled || failed || window.__piViewPaused || document.hidden) {
      window.__pi3DReady = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      lastFrame = 0;
      return;
    }
    if (!THREE) {
      void loadThree().then(() => { if (enabled) syncLoop(); }).catch(fallback);
      return;
    }
    try {
      if (!renderer && !initScene()) {
        if (!retry) retry = setTimeout(() => { retry = 0; syncLoop(); }, 200);
        return;
      }
    } catch (error) { fallback(error); return; }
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
  window.addEventListener("contextmenu", (e) => { if (enabled && renderer) e.preventDefault(); });
  window.addEventListener("wheel", (e) => {
    if (!enabled || !renderer || e.ctrlKey) return;
    e.preventDefault();
    wheelZoom = clamp(wheelZoom * Math.exp(-Math.sign(e.deltaY) * 0.1), 0.4 / options.zoom, 2.5 / options.zoom, 1);
  }, { passive: false });

  let pinch = null;
  function gesture(e) {
    if (!enabled || !renderer || e.touches.length !== 2) { pinch = null; return; }
    e.preventDefault();
    const [a, b] = e.touches;
    const x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2;
    const span = Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
    if (pinch) {
      orbitYaw -= (x - pinch.x) * 0.35;
      orbitTilt = clamp(orbitTilt + (y - pinch.y) * 0.25, 18 - options.tilt, 68 - options.tilt, 0);
      wheelZoom = clamp(wheelZoom * span / pinch.span, 0.4 / options.zoom, 2.5 / options.zoom, 1);
    }
    pinch = { x, y, span };
  }
  for (const event of ["touchstart", "touchmove", "touchend", "touchcancel"]) window.addEventListener(event, gesture, { passive: false });
  window.addEventListener("dblclick", () => {
    if (enabled) { orbitYaw = orbitTilt = 0; wheelZoom = 1; }
  });

  window.__piView3DActivity = syncLoop;
  document.addEventListener("visibilitychange", syncLoop);

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== "caracal-3d-view") return;
    focus = String(event.data.focus || "");
    const incoming = readOptions(event.data.options);
    if (options.yaw !== incoming.yaw) orbitYaw = 0;
    if (options.tilt !== incoming.tilt) orbitTilt = 0;
    if (options.zoom !== incoming.zoom) wheelZoom = 1;
    const changedLight = incoming.lighting !== options.lighting || incoming.shadows !== options.shadows || incoming.fog !== options.fog;
    options = incoming;
    const next = Boolean(event.data.enabled);
    if (!next) {
      enabled = false;
      failed = false;
      pinch = null;
      teardown();
      return;
    }
    enabled = true;
    if (changedLight) applyLighting();
    syncLoop();
  });
}

module.exports = { installHubView3D };
