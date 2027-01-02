"use strict";

/**
 * Runs inside the game page (Live Hub view or playable client), so it must be self-contained: pi-client-server.js injects its source.
 * The world is built by the open source World Explorer of Alenael (MIT, vendor/al3d-world.LICENSE.txt) from the map data and tile sheets the
 * page already has. What lives in it - characters, monsters, names, numbers, chests - are the sprites of the game itself, drawn every frame.
 * Nothing is loaded before the view is switched on.
 */
function installHubView3D() {
  const DEFAULTS = { tilt: 40, yaw: 0, zoom: 1 };
  const LIGHTING = ["auto", "day", "sunset", "night"], WEATHER = ["auto", "clear", "rain", "snow"], QUALITIES = ["auto", "fast", "perf144", "balanced", "ultra"];
  const RANGE = 900;
  const MAPS_KEPT = [2, 4];

  let THREE = null, engine = null, loading = null;
  let enabled = false, failed = false;
  let options = readOptions(null), focus = "";
  let renderer = null, scene = null, camera = null, sun = null, hemi = null, ambient = null;
  let world = null, sky = null, post = null, weather = null, mood = null, gfx = null, mist = [], entityGroup = null, groundRing = null;
  let mirrorCamera = null, mirror = null, mirrorAt = 0;
  let builtMap = "", builtGeo = null, building = "", broken = null, buildNumber = 0;
  let raf = 0, retry = 0, drag = null, pinch = null;
  let orbitYaw = 0, orbitTilt = 0, wheelZoom = 1, distanceZoom = 1, groundY = 0;
  let lastFrame = 0, clock = 0, shadowAt = 0, shadowRadius = 0, frameNumber = 0;
  let originalVisibility = "";
  let sourceTex = new WeakMap();
  const ownedTextures = new Set(), plateTextures = new Map(), spritePool = [];
  let spriteUsed = 0, spriteShown = 0;
  const facing = new Float64Array(4);

  function clamp(v, lo, hi, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  }

  function readOptions(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    return {
      tilt: clamp(o.tilt, 18, 68, 40),
      yaw: clamp(o.yaw, -180, 180, 0),
      zoom: clamp(o.zoom, 0.4, 2.5, 1),
      lighting: LIGHTING.includes(o.lighting) ? o.lighting : "auto",
      weather: o.weather === "off" ? "clear" : WEATHER.includes(o.weather) ? o.weather : "auto",
      quality: QUALITIES.includes(o.quality) ? o.quality : "auto",
      shadows: o.shadows !== false,
      fog: o.fog !== false,
      marker: o.marker !== false,
    };
  }

  function loadEngine() {
    if (engine) return Promise.resolve();
    return loading ||= Promise.all([import("/vendor/three.module.min.mjs"), import("/vendor/al3d-world.min.mjs")]).then(([three, parts]) => {
      THREE = three;
      engine = parts;
    }).catch((error) => {
      loading = null;
      throw error;
    });
  }

  /** The map of the page in the form the world builder reads. */
  function worldMap(name) {
    const G = window.G, geo = G.geometry[name], def = G.maps?.[name] || {}, tilesets = {};
    const box = (d) => ({ x: d[0], y: d[1], w: d[2], h: d[3] });
    for (const tile of geo.tiles || []) if (tile && G.tilesets?.[tile[0]]) tilesets[tile[0]] = G.tilesets[tile[0]];
    return {
      key: name, name: def.name || name, outside: def.outside === true, tilesets,
      min_x: geo.min_x, max_x: geo.max_x, min_y: geo.min_y, max_y: geo.max_y, default_tile: geo.default ?? null,
      tiles: geo.tiles || [], placements: geo.placements || [], groups: geo.groups || [], animations: geo.animations || [],
      lights: geo.lights || [], nights: geo.nights || [], x_lines: geo.x_lines || [], y_lines: geo.y_lines || [],
      doors: (def.doors || []).map((d) => ({ ...box(d), to: d[4], spawn: d[5] || 0 })),
      npcs: (def.npcs || []).filter((npc) => npc.position || npc.positions?.[0]).map((npc) => {
        const [x, y] = npc.position || npc.positions[0];
        return { id: npc.id, name: npc.name || null, x, y };
      }),
      spawns: def.spawns || [], zones: def.zones || [], quirks: (def.quirks || []).map((d) => ({ ...box(d), kind: d[4], label: d[5] || null })),
    };
  }

  /** The tile sheets are in the page already: the builder gets the same images and downloads only what this map never drew. */
  function lendTilesets(map) {
    const textures = window.tile_textures?.[map.key] || [];
    map.tiles.forEach((tile, index) => {
      const source = textures[index]?.[0]?.baseTexture?.source, def = tile && map.tilesets[tile[0]];
      if (!def || world.tilesetCache.has(tile[0]) || !source || !(source.naturalWidth || source.width)) return;
      world.tilesetCache.set(tile[0], { img: source, def });
      const at = String(source.src || "").indexOf("/images/tiles/");
      if (at > 0) window.WORLD_IMAGE_BASE = source.src.slice(0, at);
    });
  }

  function applyQuality() {
    const preset = options.quality === "auto" ? engine.detectQuality(renderer).preset : options.quality;
    gfx = { ...engine.QUALITY_DEFAULTS, ...engine.QUALITY[preset] };
    if (!options.shadows) gfx.shadows = false;
    renderer.shadowMap.enabled = gfx.shadows;
    renderer.shadowMap.needsUpdate = gfx.shadows;
    sun.castShadow = gfx.shadows;
    if (sun.shadow.mapSize.x !== gfx.shadowSize) {
      sun.shadow.mapSize.set(gfx.shadowSize, gfx.shadowSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, gfx.maxDpr || 1.5) * gfx.renderScale);
    renderer.setSize(camera.userData.w || 1, camera.userData.h || 1, false);
    mist.forEach((layer, i) => { layer.mesh.userData.on = gfx.groundMist && i < gfx.mistLayers; });
    post.setEnabled(gfx.bloom || gfx.ssao || gfx.dof || gfx.godRays || gfx.hd2dContrast);
    if (post.enabled) post.resize();
    post.setBloomMultiplier(gfx.bloom ? gfx.bloomScale : 0);
    post.setSsaoStrength(gfx.ssao ? gfx.ssaoStrength : 0);
    post.setContrastStrength(gfx.hd2dContrast ? gfx.contrastStrength : 0);
    post.setDof(0);
    world.setGraphicsOptions({ cloudShadows: gfx.cloudShadows, ambientMotes: gfx.ambientMotes, ambientLife: gfx.ambientLife });
    if (!gfx.waterReflections) dropMirror();
  }

  /** How strong the lights are: with the contrast effect the sun carries more and the sky less. */
  function lightScale() {
    const indoors = mood.skyConfig?.indoor, s = gfx.hd2dContrast ? gfx.contrastStrength : 0;
    return { sun: 1 + (indoors ? 0.14 : 0.24) * s, hemi: 1 - (indoors ? 0.18 : 0.3) * s, ambient: 1 - (indoors ? 0.22 : 0.34) * s };
  }

  function applyMood(map) {
    mood = engine.moodFor(map.key, map, options.lighting);
    const scale = lightScale(), config = mood.skyConfig || {};
    scene.background = new THREE.Color(mood.sky);
    scene.fog = new THREE.Fog(mood.fog, mood.fogNear, mood.fogFar);
    sun.color.setHex(mood.sunColor);
    sun.intensity = mood.sunIntensity * scale.sun;
    hemi.color.setHex(mood.hemiSky);
    hemi.groundColor.setHex(mood.hemiGround);
    hemi.intensity = mood.hemiIntensity * scale.hemi;
    ambient.intensity = (mood.ambientIntensity ?? 0.55) * scale.ambient;
    post.setBloomStrength(mood.bloomStrength);
    post.setGrading(mood.gradeWarmth || 0, mood.gradeCoolness || 0);
    post.setBiomeGrading(gfx.biomeGrading ? 0.75 : 0, mood.biomeShadowTint ?? 14477567, mood.biomeHighTint ?? 16774885);
    sky.applyMood(mood);
    engine.envUniforms.uEnvSky.value.setHex(config.zenith ?? mood.sky);
    engine.envUniforms.uEnvHorizon.value.setHex(config.horizon ?? mood.fog);
    engine.envUniforms.uEnvStrength.value = config.indoor ? 0.2 : mood.timeOfDay === "sunset" ? 0.45 : 0.32;
    world.updateMood(mood);
    shadowAt = 0;
  }

  function initScene() {
    if (renderer) return true;
    const view = window.renderer?.view;
    if (!view || !view.parentNode) return false;
    originalVisibility = view.style.visibility;
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.id = "pi-hub-view-3d";
    renderer.domElement.addEventListener("webglcontextlost", fallback, { once: true });
    renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;visibility:hidden;";
    view.parentNode.insertBefore(renderer.domElement, view.nextSibling);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 5, 14000);
    mirrorCamera = new THREE.PerspectiveCamera(42, 1, 5, 14000);
    ambient = new THREE.AmbientLight(0xffffff, 0.55);
    hemi = new THREE.HemisphereLight(0xc2e4ff, 0x6b7c60, 1.45);
    sun = new THREE.DirectionalLight(0xfff6e0, 2.85);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 4200;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.22;
    for (const light of [ambient, hemi, sun]) { light.layers.enable(1); scene.add(light); }
    scene.add(sun.target);
    world = new engine.World(scene);
    world.setCacheCaps(...MAPS_KEPT);
    sky = new engine.Sky(scene);
    post = new engine.Post(renderer);
    weather = new engine.Weather(scene);
    const sheet = new THREE.PlaneGeometry(4000, 4000);
    sheet.rotateX(-Math.PI / 2);
    mist = [[1.4, 0.3, 1, 0], [3.8, 0.24, 0.88, 7.3], [6.5, 0.2, 0.78, 14.9], [9.6, 0.15, 0.7, 22.1], [13, 0.11, 0.62, 31.7]].map(([y, weight, pace, offset], i) => {
      const mesh = new THREE.Mesh(sheet, engine.mistMaterial(13362426, 0.12));
      mesh.position.y = y;
      mesh.renderOrder = 2 + i;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, weight, pace, offset };
    });
    entityGroup = new THREE.Group();
    scene.add(entityGroup);
    groundRing = new THREE.Mesh(new THREE.RingGeometry(12, 13.4, 40),
      new THREE.MeshBasicMaterial({ color: 0xffde70, transparent: true, opacity: 0.86, depthWrite: false, toneMapped: false }));
    groundRing.rotation.x = -Math.PI / 2;
    scene.add(groundRing);
    applyQuality();
    return true;
  }

  function dropMirror() {
    mirror?.dispose();
    mirror = null;
    world?.setWaterReflection(null, 0, 0, 0);
  }

  /** What the water shows: the scene from below its surface, in a quarter of the size and a few times a second. */
  function drawMirror(now) {
    if (!gfx.waterReflections || !world.hasWater() || now - mirrorAt < 120) return;
    mirrorAt = now;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(128, size.x >> 2), h = Math.max(128, size.y >> 2);
    mirror ||= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    if (mirror.width !== w || mirror.height !== h) mirror.setSize(w, h);
    mirrorCamera.fov = camera.fov;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.position.set(camera.position.x, -10 - camera.position.y, camera.position.z);
    mirrorCamera.lookAt(camera.userData.aim.x, -10 - camera.userData.aim.y, camera.userData.aim.z);
    mirrorCamera.updateProjectionMatrix();
    const hidden = [groundRing, weather.root, ...mist.map((layer) => layer.mesh)].filter((thing) => thing?.visible);
    for (const thing of hidden) thing.visible = false;
    world.setWaterVisible(false);
    const shadowsDue = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = shadowsDue;
    world.setWaterVisible(true);
    for (const thing of hidden) thing.visible = true;
    world.setWaterReflection(mirror.texture, 0.88, size.x, size.y);
  }

  function teardown() {
    window.__pi3DReady = false;
    clearTimeout(retry);
    retry = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (renderer && window.renderer?.view) window.renderer.view.style.visibility = originalVisibility;
    world?.clear();
    post?.disposeTargets();
    dropMirror();
    sun?.shadow.dispose();
    for (const slot of spritePool) {
      slot.mesh.geometry.dispose();
      slot.mesh.material.dispose();
    }
    spritePool.length = spriteUsed = spriteShown = 0;
    for (const entry of ownedTextures) releaseSource(entry);
    ownedTextures.clear();
    for (const tex of plateTextures.values()) tex.dispose();
    plateTextures.clear();
    sourceTex = new WeakMap();
    scene?.traverse((node) => {
      node.geometry?.dispose();
      for (const material of node.material ? [].concat(node.material) : []) { material.map?.dispose?.(); material.dispose(); }
    });
    if (renderer) {
      renderer.domElement.removeEventListener("webglcontextlost", fallback);
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    }
    renderer = scene = camera = mirrorCamera = sun = hemi = ambient = world = sky = post = weather = mood = gfx = entityGroup = groundRing = builtGeo = null;
    mist = [];
    builtMap = building = "";
    broken = null;
    buildNumber++;
    drag = pinch = null;
    lastFrame = shadowRadius = 0;
  }

  function fallback(error) {
    failed = true;
    teardown();
    console.warn("3D unavailable, restored game view", error?.message || error?.type);
  }

  /**
   * Builds a map over several frames while the flat view stays on. A generated floor can come back under its name with other walls. Nothing is built before
   * every tile sheet is there. One that does not load is asked for again after five seconds, three times; then the map stays flat.
   */
  async function buildWorld(name) {
    const geo = window.G.geometry[name], own = world, number = ++buildNumber, tries = broken?.name === name && broken.geo === geo ? broken.tries : 0;
    building = name;
    try {
      const map = worldMap(name);
      if (world.hasCached(name) && world.mapCache.get(name).source !== geo) world.invalidate(name);
      applyMood(map);
      if (world.hasCached(name)) world.activateCached(name, mood);
      else {
        lendTilesets(map);
        await world.loadTilesets(map.tilesets);
        if (own !== world || number !== buildNumber) return;
        const missing = Object.keys(map.tilesets).filter((sheet) => !world.tilesetCache.has(sheet));
        if (missing.length) throw new Error("Tiles not loaded: " + missing.join(", "));
        if (window.G.geometry[name] !== geo) return;
        if (await world.build(map, mood) === false || own !== world) return;
        const cached = world.mapCache.get(name);
        if (cached) cached.source = geo;
      }
      builtMap = name;
      builtGeo = geo;
      broken = null;
      mirrorAt = shadowAt = 0;
      groundY = world.getHeightAt(camera.userData.aim?.x || 0, camera.userData.aim?.z || 0);
    } catch (error) {
      if (own !== world || number !== buildNumber) return;
      broken = { name, geo, tries: tries + 1, until: tries < 3 ? Date.now() + 5000 : Infinity };
      world.clear();
      builtMap = "";
      builtGeo = null;
      console.warn("This map cannot be shown in 3D", name, error?.message || error);
    } finally {
      if (own === world && number === buildNumber) building = "";
    }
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

  function releaseSource(entry) {
    if (entry.onUpdate) entry.base.off("update", entry.onUpdate);
    entry.tex.dispose();
  }

  function getThreeTexture(base, smooth) {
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
      tex.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
      tex.minFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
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
      if (entry.w !== w || entry.h !== h) entry.tex.dispose();
      entry.tex.needsUpdate = true;
      entry.w = w;
      entry.h = h;
      entry.dirty = dirty;
    }
    entry.last = frameNumber;
    return entry;
  }

  /** One flat sprite. Names and numbers are drawn after everything else, in their own colors, so no house or light hides them. */
  function acquireBillboard(plain) {
    let slot = spritePool[spriteUsed];
    if (slot && slot.plain !== plain) {
      const other = spritePool.findIndex((entry, i) => i > spriteUsed && entry.plain === plain);
      if (other > 0) {
        [spritePool[spriteUsed], spritePool[other]] = [spritePool[other], slot];
        spriteShown = Math.max(spriteShown, other + 1);
      }
      slot = other > 0 ? spritePool[spriteUsed] : null;
    }
    if (!slot) {
      const geo = new THREE.PlaneGeometry(1, 1);
      const mat = plain ? new THREE.MeshBasicMaterial({ alphaTest: 0.1, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }) :
        new THREE.MeshLambertMaterial({ alphaTest: 0.3, transparent: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      if (plain) mesh.layers.set(1);
      entityGroup.add(mesh);
      slot = { mesh, plain, uvAttr: geo.attributes.uv };
      spritePool.splice(spriteUsed, 0, slot);
      spriteShown++;
    }
    spriteUsed++;
    slot.mesh.visible = true;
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
    const rx = facing[0], rz = facing[1], rise = facing[2], lean = facing[3];

    if (node.__piPlate) {
      const pw = node.__piPlate.w * 2 + 4, ph = 14;
      const pTex = getPlateTexture(node.__piPlate.w, node.__piPlate.color);
      const slot = acquireBillboard(true);
      const m = slot.mesh, mat = m.material;
      if (!mat.map) mat.needsUpdate = true;
      mat.map = pTex;
      mat.color.setHex(0xffffff);
      mat.opacity = a;
      const layer = state.layer++;
      m.renderOrder = 2000 + layer;
      setBillboardUV(slot.uvAttr, 0, 1, 1, 0);
      m.scale.set(pw, ph, 1);
      const toward = -ly * lean + layer * 0.16;
      m.position.set(wx + rx * lx - rz * toward, liftY - ly * rise, wz + rz * lx + rx * toward);
      m.rotation.set(pitchTilt, yawRad, 0, "YXZ");
    }

    const t = node.texture;
    if (t && t.baseTexture?.source && t.frame && t.frame.width > 0 && t.frame.height > 0) {
      const info = getThreeTexture(t.baseTexture, typeof node.updateText === "function");
      if (info) {
        const f = t.frame;
        const ax = node.anchor?.x || 0;
        const ay = node.anchor?.y || 0;
        const w = Math.abs(f.width * lsx);
        const h = Math.abs(f.height * lsy);
        if (w > 0.2 && h > 0.2) {
          const cx = lx + (0.5 - ax) * f.width * lsx;
          const cy = ly + (0.5 - ay) * f.height * lsy;
          const textLike = isText || depth > 0 && (typeof node.updateText === "function" || Boolean(state.inPlate));
          const slot = acquireBillboard(textLike);
          const m = slot.mesh;
          const mat = m.material;
          if (!mat.map) mat.needsUpdate = true;
          mat.map = info.tex;
          const tint = typeof node.tint === "number" ? node.tint : 0xffffff;
          mat.color.setHex(tint);
          mat.opacity = a;
          if (!textLike) {
            if (mat.emissiveMap !== info.tex) {
              if (!mat.emissiveMap) mat.needsUpdate = true;
              mat.emissiveMap = info.tex;
            }
            mat.emissive.setHex(tint);
            mat.emissiveIntensity = mood.timeOfDay === "night" ? 0.3 : 0.16;
            mat.depthWrite = true;
            m.castShadow = gfx.shadows && depth <= 1;
          }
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
          const toward = -cy * lean + layer * 0.16;
          m.position.set(wx + rx * cx - rz * toward, liftY - cy * rise, wz + rz * cx + rx * toward);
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

  function renderFrame(timeMs) {
    try { drawFrame(timeMs); } catch (error) { fallback(error); }
  }

  /** The flat view is shown while a map is not there yet, and on a map that cannot be built. */
  function showFlat() {
    window.__pi3DReady = false;
    if (renderer.domElement.style.visibility === "hidden") return;
    window.renderer.view.style.visibility = originalVisibility;
    renderer.domElement.style.visibility = "hidden";
  }

  function mapIsThere(name) {
    const geo = window.G?.geometry?.[name];
    return Boolean(name && geo?.placements && window.tile_textures?.[name]?.some((frames) => frames?.[0]?.baseTexture?.source));
  }

  function aimLights(now, x, z, dist) {
    const geo = builtGeo, half = Math.max(geo.max_x - geo.min_x, geo.max_y - geo.min_y) / 2 + 96;
    const wanted = Math.ceil(Math.min(2400, Math.max(320, dist * 1.35)) / 32) * 32;
    const whole = half <= wanted, radius = whole ? Math.max(220, half) : wanted, step = radius * 2 / gfx.shadowSize;
    const cx = whole ? (geo.min_x + geo.max_x) / 2 : Math.round(x / step) * step, cz = whole ? (geo.min_y + geo.max_y) / 2 : Math.round(z / step) * step;
    const far = Math.max(0.85, radius / 550), [sx, sy, sz] = mood.sunPos;
    sun.position.set(cx + sx * far, sy * far, cz + sz * far);
    sun.target.position.set(cx, 0, cz);
    if (Math.abs(radius - shadowRadius) > 8) {
      shadowRadius = radius;
      Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, far: Math.max(1400, radius * 2.6) });
      sun.shadow.camera.updateProjectionMatrix();
      shadowAt = 0;
    }
    if (gfx.shadows && now - shadowAt >= 1000 / gfx.shadowRate) {
      shadowAt = now;
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function updateAir(dt, aim, dist) {
    weather.setOptions({ weatherMode: options.weather, lightningFlashes: false, ambientLife: gfx.ambientLife });
    const air = weather.update(dt, clock, aim, mood, world, null, builtMap, camera.position), scale = lightScale();
    const away = Math.max(0, dist - 380), clear = Math.max(0.32, Math.min(1, air.fogScale ?? 1)), dim = 1 - (air.stormDim || 0);
    world.setWindMultiplier(air.windMult);
    world.setWeatherWetnessBoost(gfx.weatherWetness ? air.wetnessBoost : 0);
    sky.applyWeather(air.cloudBoost || 0, air.stormDim || 0);
    scene.fog.near = options.fog ? (mood.fogNear + away * 2.5) * clear : 9000;
    scene.fog.far = options.fog ? (mood.fogFar + away * 3.8) * (0.45 + 0.55 * clear) : 13000;
    world.setFogRange(scene.fog.near, scene.fog.far);
    sun.intensity = mood.sunIntensity * scale.sun * dim;
    hemi.intensity = mood.hemiIntensity * scale.hemi * (0.72 + 0.28 * dim);
    const thick = (mood.mistOpacity ?? 0.2) + (air.mistBoost || 0);
    for (const { mesh, weight, pace, offset } of mist) {
      mesh.visible = Boolean(mesh.userData.on) && options.fog && thick > 0.005;
      if (!mesh.visible) continue;
      const u = mesh.material.uniforms;
      mesh.position.x = aim.x;
      mesh.position.z = aim.z;
      u.uTime.value = clock * pace + offset;
      u.uMistColor.value.setHex(mood.mistColor ?? 13362426);
      u.uOpacity.value = Math.min(0.95, thick * gfx.groundMistStrength * 1.45) * weight;
      u.uFocusPos.value.copy(aim);
      u.uRadius.value = Math.max(950, Math.min(1900, dist * 2.5));
    }
    return air;
  }

  /** The glow around the sun and the light shafts, when he is in the picture. */
  function aimSunGlow(yawRad, dim) {
    const config = mood.skyConfig;
    if (!config || config.indoor) {
      post.setSunGlow(0.5, 0.5, 0, mood.sunColor);
      post.setGodRays(gfx.godRays ? gfx.godRayStrength * 0.28 : 0, 0.44);
      return;
    }
    const direction = sky.uniforms.uSunDir.value, left = Math.max(0.15, 1 - dim * 1.65), power = (config.celestialIntensity || 1) * left;
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(direction);
    const spot = camera.position.clone().addScaledVector(direction, 2000).project(camera);
    const glow = ahead > 0.25 && spot.z < 1 ? (config.isMoon ? 0.16 : mood.timeOfDay === "sunset" ? 0.42 : 0.24) * Math.min(1, (ahead - 0.25) / 0.55) * power : 0;
    post.setSunGlow(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5, glow, config.celestialColor ?? mood.sunColor);
    post.setGodRays(gfx.godRays ? gfx.godRayStrength * (mood.timeOfDay === "sunset" ? 1.15 : config.isMoon ? 0.42 : 0.8) * power : 0,
      0.52 + Math.sin(Math.atan2(direction.x, direction.z) - yawRad) * 0.42);
  }

  function drawFrame(timeMs) {
    raf = 0;
    if (!enabled || window.__piViewPaused || document.hidden) return;
    raf = requestAnimationFrame(renderFrame);
    if (!window.renderer || !window.map || !renderer) { window.__pi3DReady = false; return; }
    const view = window.renderer.view;
    const w = Math.max(1, Math.round(view.clientWidth || window.innerWidth || 800)), h = Math.max(1, Math.round(view.clientHeight || window.innerHeight || 600));
    if (camera.userData.w !== w || camera.userData.h !== h) {
      Object.assign(camera.userData, { w, h });
      renderer.setSize(w, h, false);
      if (post.enabled) post.resize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const target = watchedEntity(), pos = target ? entityPos(target) : null;
    const aim = camera.userData.aim ||= new THREE.Vector3();
    if (pos) { aim.x = pos.x; aim.z = pos.y; }
    const mapName = String(window.current_map || "");
    if (mapName !== builtMap || builtGeo !== window.G?.geometry?.[mapName]) {
      showFlat();
      const waits = broken?.name === mapName && broken.geo === window.G?.geometry?.[mapName] && Date.now() < broken.until;
      if (!waits && building !== mapName && mapIsThere(mapName)) void buildWorld(mapName);
      return;
    }

    const dt = lastFrame ? Math.min(0.05, Math.max(0, timeMs - lastFrame) / 1000) : 0;
    lastFrame = timeMs;
    clock += dt;
    const tiltRad = clamp(options.tilt + orbitTilt, 18, 68, DEFAULTS.tilt) * Math.PI / 180, yawRad = (options.yaw + orbitYaw) * Math.PI / 180;
    const zoom = clamp(options.zoom * wheelZoom, 0.4, 2.5, DEFAULTS.zoom);
    distanceZoom += (zoom - distanceZoom) * (dt ? 1 - Math.exp(-dt / 0.085) : 1);
    groundY += (world.getHeightAt(aim.x, aim.z) - groundY) * (dt ? 1 - Math.exp(-dt / 0.16) : 1);
    aim.y = groundY + 16;
    const dist = 475 / distanceZoom, flat = Math.cos(tiltRad) * dist;
    camera.position.set(aim.x + Math.sin(yawRad) * flat, aim.y + Math.sin(tiltRad) * dist, aim.z + Math.cos(yawRad) * flat);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    groundRing.visible = options.marker && Boolean(pos);
    groundRing.position.set(aim.x, groundY + 0.8, aim.z);

    aimLights(timeMs, aim.x, aim.z, dist);
    const air = updateAir(dt, aim, dist);
    sky.update(clock, camera.position);
    aimSunGlow(yawRad, air.stormDim || 0);
    const foe = target?.target && window.entities?.[target.target], there = foe && !foe.dead ? entityPos(foe) : null;
    world.setCutawayTargets(camera.position, [pos, there].filter(Boolean).map((at) => ({ x: at.x, y: world.getHeightAt(at.x, at.y) + 8, z: at.y, r: 95 })));
    world.update(dt, clock, aim, camera.position);
    placeEverybody(aim.x, aim.z, tiltRad, yawRad);
    post.setTime(clock);
    post.setCameraFocus(dist, camera.near, camera.far);
    drawMirror(timeMs);
    post.render(scene, camera);
    window.__pi3DReady = mapName;
    if (view.style.visibility !== "hidden") view.style.visibility = "hidden";
    if (renderer.domElement.style.visibility !== "visible") renderer.domElement.style.visibility = "visible";
  }

  /** Everything that lives on the map, from the same objects the flat view draws. */
  function placeEverybody(camX, camZ, tiltRad, yawRad) {
    spriteUsed = 0;
    frameNumber++;
    const pitchTilt = -Math.max(0, (tiltRad - 0.52) * 0.35);
    const camFwdX = Math.sin(yawRad), camFwdZ = Math.cos(yawRad);
    const camRightX = Math.cos(yawRad), camRightZ = -Math.sin(yawRad);
    const dirVec = [[0, 1], [-1, 0], [1, 0], [0, -1]];
    facing[0] = camRightX;
    facing[1] = camRightZ;
    facing[2] = Math.cos(pitchTilt);
    facing[3] = Math.sin(pitchTilt);
    const addNode = (node, liftY, isText) => {
      if (!node || node._destroyed || node.visible === false || node.__piPlacedAt === frameNumber) return;
      node.__piPlacedAt = frameNumber;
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
      placeSprites(node, wx, wz, liftY + world.getHeightAt(wx, wz), yawRad, pitchTilt, 0, 0, 1, 1, 1, 0, isText, { layer: 0, dirShift, inPlate: false });
    };

    if (window.character) addNode(window.character, 0, false);
    for (const npc of window.map_npcs || []) addNode(npc, 0, false);
    for (const id in window.animatables) addNode(window.animatables[id], 0, false);
    for (const id in window.entities) addNode(window.entities[id], 0, false);
    for (const id in window.chests) addNode(window.chests[id], 0, false);
    for (const id in window.map_animations) addNode(window.map_animations[id], 0, false);
    for (const id in window.projectiles) addNode(window.projectiles[id], 14, true);
    for (const child of window.map.children || []) {
      if (!child || child.__piPlacedAt === frameNumber || child._destroyed || child.visible === false) continue;
      if (window.text_layer && (child.parentGroup === window.text_layer || child.displayGroup === window.text_layer)) {
        addNode(child, 26, true);
      } else if (window.animation_layer && (child.parentGroup === window.animation_layer || child.displayGroup === window.animation_layer)) {
        addNode(child, 14, true);
      }
    }

    for (let i = spriteUsed; i < Math.min(spriteShown, spritePool.length); i++) spritePool[i].mesh.visible = false;
    spriteShown = spriteUsed;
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
  }

  function syncLoop() {
    if (!enabled || failed || window.__piViewPaused || document.hidden) {
      window.__pi3DReady = false;
      if (raf) cancelAnimationFrame(raf);
      raf = lastFrame = 0;
      return;
    }
    if (!engine) {
      void loadEngine().then(() => { if (enabled) syncLoop(); }).catch(fallback);
      return;
    }
    try {
      if (!initScene()) {
        retry ||= setTimeout(() => { retry = 0; syncLoop(); }, 200);
        return;
      }
    } catch (error) { fallback(error); return; }
    raf ||= requestAnimationFrame(renderFrame);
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
    const incoming = readOptions(event.data.options), old = options;
    if (old.yaw !== incoming.yaw) orbitYaw = 0;
    if (old.tilt !== incoming.tilt) orbitTilt = 0;
    if (old.zoom !== incoming.zoom) wheelZoom = 1;
    options = incoming;
    if (!event.data.enabled) {
      enabled = failed = false;
      teardown();
      return;
    }
    enabled = true;
    if (renderer && (old.quality !== incoming.quality || old.shadows !== incoming.shadows)) applyQuality();
    if (builtMap && (old.lighting !== incoming.lighting || old.quality !== incoming.quality)) applyMood(worldMap(builtMap));
    syncLoop();
  });
}

module.exports = { installHubView3D };
