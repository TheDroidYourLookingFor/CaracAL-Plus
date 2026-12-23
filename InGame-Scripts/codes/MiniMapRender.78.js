var merchantMinimapState = {
    map: null,
    bounds: null,
    canvas: null,
    context: null,
    title: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: null,
    panDragging: null,
    resizing: null,
    uiBound: false,
    uiDocument: null,
    documentMouseMove: null,
    documentMouseUp: null,
    positionLoaded: false,
    sizeLoaded: false,
    backgroundCanvas: null,
    backgroundKey: null,
    visible: false
};

var merchantLargeMapState = {
    map: null,
    bounds: null,
    canvas: null,
    context: null,
    title: null,
    selector: null,
    mapOptionsSignature: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: null,
    windowDragging: null,
    uiBound: false,
    uiDocument: null,
    documentMouseMove: null,
    documentMouseUp: null,
    followMinimap: true,
    open: false,
    backgroundCanvas: null,
    backgroundKey: null
};

var merchantMapTextureCache = {};

var MERCHANT_TRIO_POSITION_LEGACY_PREFIX = "droid_trio_position_v1_";

var MERCHANT_TRIO_POSITION_MAX_AGE_MS = 30 * 60 * 1000;

var merchantMapTrioPositionCache = { at: 0, entries: {} };

var merchantMapAvatarCache = {};

function merchantMapDisplayName(mapName) {
    var mapData = parent.G && parent.G.maps && parent.G.maps[mapName];
    return mapData && mapData.name || mapName;
}

function merchantMapDimension(value, fallback) {
    if (Array.isArray(value)) value = value[0];
    value = parseFloat(value);
    return isFinite(value) && value > 0 ? value : fallback;
}

function merchantMinimapGeometry(mapName) {
    mapName = mapName || parent.current_map;
    var geometry = parent.G && parent.G.geometry && parent.G.geometry[mapName];
    if (!geometry) return null;
    var data = geometry.data || {};
    var placements = geometry.placements && geometry.placements.length ? geometry.placements : data.placements || [];
    var tiles = geometry.tiles && geometry.tiles.length ? geometry.tiles : data.tiles || [];
    var minX = parseFloat(geometry.min_x), minY = parseFloat(geometry.min_y);
    var maxX = parseFloat(geometry.max_x), maxY = parseFloat(geometry.max_y);
    if (!isFinite(minX)) minX = parseFloat(data.min_x);
    if (!isFinite(minY)) minY = parseFloat(data.min_y);
    if (!isFinite(maxX)) maxX = parseFloat(data.max_x);
    if (!isFinite(maxY)) maxY = parseFloat(data.max_y);

    placements.forEach(function (tile) {
        var definition = tiles && tiles[tile[0]];
        var tileWidth = merchantMapDimension(definition && definition[3], 32);
        var tileHeight = merchantMapDimension(definition && definition[4], 32);
        var x = parseFloat(tile[1]), y = parseFloat(tile[2]);
        if (!isFinite(x) || !isFinite(y)) return;
        var endX = tile[3] === undefined || tile[3] === null ? x + tileWidth : parseFloat(tile[3]) + tileWidth;
        var endY = tile[4] === undefined || tile[4] === null ? y + tileHeight : parseFloat(tile[4]) + tileHeight;
        if (!isFinite(minX) || x < minX) minX = x;
        if (!isFinite(minY) || y < minY) minY = y;
        if (!isFinite(maxX) || endX > maxX) maxX = endX;
        if (!isFinite(maxY) || endY > maxY) maxY = endY;
    });

    if (!isFinite(minX) || !isFinite(minY) || !isFinite(maxX) || !isFinite(maxY)) return null;
    return { map: mapName, geometry: geometry, data: data, placements: placements, tiles: tiles, defaultTile: geometry.default === undefined ? data.default : geometry.default, minX: minX, minY: minY, maxX: maxX, maxY: maxY };
}

function merchantMapBuildBounds(info, canvas, view) {
    var width = Math.max(1, info.maxX - info.minX), height = Math.max(1, info.maxY - info.minY);
    var padding = canvas.width < 300 ? 4 : 10;
    var largeMap = view === merchantLargeMapState;
    var baseScale = Math.min((canvas.width - padding * 2) / width, (canvas.height - padding * 2) / height);
    var zoom = Math.max(0.15, Math.min(12, parseFloat(view.zoom) || 1));
    var scale = baseScale * zoom;
    var centerX = canvas.width / 2 + (parseFloat(view.panX) || 0);
    var centerY = canvas.height / 2 + (parseFloat(view.panY) || 0);
    var mapCenterX = (info.minX + info.maxX) / 2, mapCenterY = (info.minY + info.maxY) / 2;
    var mapWidth = width * scale, mapHeight = height * scale;
    return {
        minX: info.minX, minY: info.minY, maxX: info.maxX, maxY: info.maxY,
        scaleX: scale, scaleY: scale, left: centerX - mapWidth / 2, top: centerY - mapHeight / 2,
        right: centerX + mapWidth / 2, bottom: centerY + mapHeight / 2, zoom: zoom, largeMap: largeMap,
        centerX: centerX, centerY: centerY, mapCenterX: mapCenterX, mapCenterY: mapCenterY
    };
}

function merchantMapPoint(bounds, x, y) {
    if (!bounds || !isFinite(x) || !isFinite(y)) return null;
    return {
        x: Math.round(bounds.centerX + (x - bounds.mapCenterX) * bounds.scaleX),
        y: Math.round(bounds.centerY + (y - bounds.mapCenterY) * bounds.scaleY)
    };
}

function merchantMapTextures(info) {
    if (merchantMapTextureCache[info.map]) return merchantMapTextureCache[info.map];
    var textures = parent.tile_textures && parent.tile_textures[info.map];
    if (textures && textures.length) {
        merchantMapTextureCache[info.map] = textures;
        return textures;
    }

    textures = [];
    var tilesets = parent.G && parent.G.tilesets || {};
    for (var i = 0; i < info.tiles.length; i++) {
        var definition = info.tiles[i];
        if (!definition) continue;
        var tileset = tilesets[definition[0]], source = tileset && parent.C && parent.C[tileset.file];
        if (!source || !parent.PIXI || !parent.PIXI.Texture || !parent.PIXI.Rectangle) continue;
        var width = merchantMapDimension(definition[3], 32), height = merchantMapDimension(definition[4], 32);
        try {
            textures[i] = [new parent.PIXI.Texture(source, new parent.PIXI.Rectangle(parseFloat(definition[1]) || 0, parseFloat(definition[2]) || 0, width, height))];
        } catch (error) { }
    }
    merchantMapTextureCache[info.map] = textures;
    return textures;
}

function merchantMapTextureSource(texture) {
    var baseTexture = texture && (texture.baseTexture || texture._baseTexture);
    return baseTexture && (baseTexture.source || baseTexture.resource && baseTexture.resource.source);
}

function merchantMapDrawTexture(info, canvas, ctx, bounds, tileIndex, x, y, width, height) {
    var textures = merchantMapTextures(info), tileTextures = textures && textures[tileIndex];
    var texture = tileTextures && tileTextures[0], source = merchantMapTextureSource(texture);
    var frame = texture && (texture.frame || texture.orig);
    var start = merchantMapPoint(bounds, x, y), end = merchantMapPoint(bounds, x + width, y + height);
    if (!start || !end || !source || !frame || !frame.width || !frame.height) return false;
    try {
        ctx.drawImage(source, frame.x, frame.y, frame.width, frame.height, start.x, start.y, end.x - start.x, end.y - start.y);
        return true;
    } catch (error) {
        return false;
    }
}

function merchantMapDrawPlacement(info, canvas, ctx, bounds, tile) {
    var definition = info.tiles && info.tiles[tile[0]];
    var tileWidth = merchantMapDimension(definition && definition[3], 32);
    var tileHeight = merchantMapDimension(definition && definition[4], 32);
    var x = parseFloat(tile[1]), y = parseFloat(tile[2]);
    if (!isFinite(x) || !isFinite(y)) return;
    var endX = tile[3] === undefined || tile[3] === null ? x : parseFloat(tile[3]);
    var endY = tile[4] === undefined || tile[4] === null ? y : parseFloat(tile[4]);
    if (!isFinite(endX)) endX = x;
    if (!isFinite(endY)) endY = y;
    for (var drawX = x; drawX <= endX; drawX += tileWidth) {
        for (var drawY = y; drawY <= endY; drawY += tileHeight) {
            var drawWidth = Math.min(tileWidth, endX - drawX + tileWidth);
            var drawHeight = Math.min(tileHeight, endY - drawY + tileHeight);
            if (!merchantMapDrawTexture(info, canvas, ctx, bounds, tile[0], drawX, drawY, drawWidth, drawHeight)) {
                var start = merchantMapPoint(bounds, drawX, drawY), end = merchantMapPoint(bounds, drawX + drawWidth, drawY + drawHeight);
                if (!start || !end) continue;
                ctx.fillStyle = tile[0] === info.defaultTile ? "#3e5e49" : "#66735b";
                ctx.fillRect(start.x, start.y, Math.max(1, end.x - start.x), Math.max(1, end.y - start.y));
            }
        }
    }
}

function merchantMapRenderBackground(info, canvas, ctx, bounds) {
    var width = canvas.width, height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#10191e";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#2b4539";
    ctx.fillRect(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);

    (info.placements || []).forEach(function (tile) { merchantMapDrawPlacement(info, canvas, ctx, bounds, tile); });

    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bounds.left + 0.5, bounds.top + 0.5, bounds.right - bounds.left - 1, bounds.bottom - bounds.top - 1);
}

function merchantMapBackgroundKey(info, canvas, bounds) {
    return info.map + "|" + canvas.width + "x" + canvas.height + "|" +
        bounds.left.toFixed(2) + "," + bounds.top.toFixed(2) + "," +
        bounds.right.toFixed(2) + "," + bounds.bottom.toFixed(2) + "|" +
        info.placements.length + "|" + (merchantMapTextureCache[info.map] ? "textures" : "fallback");
}

function merchantMapDrawBackground(info, canvas, ctx, bounds, viewState) {
    var key = merchantMapBackgroundKey(info, canvas, bounds);
    if (!viewState || viewState.backgroundKey !== key || !viewState.backgroundCanvas) {
        var background = viewState && viewState.backgroundCanvas;
        if (!background) background = parent.document.createElement("canvas");
        background.width = canvas.width;
        background.height = canvas.height;
        var backgroundContext = background.getContext("2d");
        merchantMapRenderBackground(info, canvas, backgroundContext, bounds);
        if (viewState) {
            viewState.backgroundCanvas = background;
            viewState.backgroundKey = key;
        }
    }
    if (viewState && viewState.backgroundCanvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(viewState.backgroundCanvas, 0, 0);
    } else {
        merchantMapRenderBackground(info, canvas, ctx, bounds);
    }
}

function merchantMapMarker(ctx, bounds, x, y, color, radius, outline) {
    var point = merchantMapPoint(bounds, x, y);
    if (!point || point.x < -radius || point.y < -radius || point.x > ctx.canvas.width + radius || point.y > ctx.canvas.height + radius) return;
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    if (outline) {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.fill();
}

function merchantMapDoorPosition(door) {
    var x = Array.isArray(door) ? door[0] : door && door.x;
    var y = Array.isArray(door) ? door[1] : door && door.y;
    return { x: parseFloat(x), y: parseFloat(y) };
}

function merchantMapDrawDoors(ctx, bounds, doors) {
    (doors || []).forEach(function (door) {
        var position = merchantMapDoorPosition(door);
        var point = merchantMapPoint(bounds, position.x, position.y);
        if (!point || point.x < -12 || point.y < -12 || point.x > ctx.canvas.width + 12 || point.y > ctx.canvas.height + 12) return;
        var size = ctx.canvas.width < 300 ? 5 : 10;
        ctx.save();
        ctx.translate(point.x, point.y);
        ctx.fillStyle = "#f2b84b";
        ctx.strokeStyle = "#3b2410";
        ctx.lineWidth = ctx.canvas.width < 300 ? 1 : 2;
        ctx.fillRect(-size * 0.55, -size, size * 1.1, size * 2);
        ctx.strokeRect(-size * 0.55, -size, size * 1.1, size * 2);
        ctx.strokeStyle = "#fff1a8";
        ctx.lineWidth = ctx.canvas.width < 300 ? 1 : 1.5;
        ctx.beginPath();
        ctx.moveTo(-size * 0.28, -size * 0.78);
        ctx.lineTo(-size * 0.28, size * 0.78);
        ctx.moveTo(size * 0.28, -size * 0.78);
        ctx.lineTo(size * 0.28, size * 0.78);
        for (var rung = -0.5; rung <= 0.5; rung += 0.5) {
            ctx.moveTo(-size * 0.28, rung * size);
            ctx.lineTo(size * 0.28, rung * size);
        }
        ctx.stroke();
        ctx.restore();
    });
}

function merchantMapTrioNames() {
    var configured = typeof merchantTrioActiveTeam === "function" ? merchantTrioActiveTeam() :
        (typeof MERCHANT_TEAM !== "undefined" && Array.isArray(MERCHANT_TEAM) ? MERCHANT_TEAM :
            [alTeam().warrior, alTeam().priest, alTeam().ranger]);
    var names = [];
    configured.forEach(function (name) {
        if (name && names.indexOf(name) === -1) names.push(name);
    });
    return names;
}

function merchantMapIsTrioName(name) {
    return merchantMapTrioNames().indexOf(name) !== -1;
}

function merchantMapTrioStorage() {
    return alStorageArea();
}

function merchantMapTrioStorageKey(name) {
    return alStorageKey(name, "TrioMovement", "position", MERCHANT_TRIO_POSITION_LEGACY_PREFIX + encodeURIComponent(String(name)));
}

function merchantMapReadTrioPositions() {
    var timestamp = now();
    if (timestamp - merchantMapTrioPositionCache.at < 500) return merchantMapTrioPositionCache.entries;

    var entries = {};
    var storage = merchantMapTrioStorage();
    if (storage) {
        merchantMapTrioNames().forEach(function (name) {
            try {
                var saved = alStorageRead(merchantMapTrioStorageKey(name), null);
                var updatedAt = parseInt(saved && saved.updatedAt, 10);
                var x = parseFloat(saved && saved.x), y = parseFloat(saved && saved.y);
                if (!saved || saved.name !== name || !saved.map || !isFinite(x) || !isFinite(y) ||
                    !updatedAt || timestamp - updatedAt > MERCHANT_TRIO_POSITION_MAX_AGE_MS) return;
                saved.x = x;
                saved.y = y;
                saved.updatedAt = updatedAt;
                entries[name] = saved;
            } catch (_) { }
        });
    }
    merchantMapTrioPositionCache = { at: timestamp, entries: entries };
    return entries;
}

function merchantMapCurrentServerRegion() {
    return parent.server_region || parent.serverRegion || "";
}

function merchantMapCurrentServerId() {
    return parent.server_identifier || parent.serverId || "";
}

function merchantMapTrioServerMatches(position) {
    if (!position) return false;
    var region = merchantMapCurrentServerRegion(), id = merchantMapCurrentServerId();
    if (position.serverRegion && region && position.serverRegion !== region) return false;
    if (position.serverId && id && position.serverId !== id) return false;
    return true;
}

function merchantMapTrioPositionMatchesMap(position, mapName) {
    if (!position || position.map !== mapName || !merchantMapTrioServerMatches(position)) return false;

    if (mapName === parent.current_map) {
        var currentInstance = parent.current_in;
        if (currentInstance === undefined && parent.character) currentInstance = parent.character.in;
        if (currentInstance !== undefined && currentInstance !== null &&
            position.instance !== undefined && position.instance !== null &&
            String(position.instance) !== String(currentInstance)) return false;
    }
    return true;
}

function merchantMapAvatarSignature(source) {
    if (!source) return "";
    var cx = "", slots = "";
    try { cx = JSON.stringify(source.cx || {}); } catch (_) { }
    if (source.slots) {
        var slotParts = [];
        for (var slotName in source.slots) {
            var item = source.slots[slotName];
            if (item && item.name) slotParts.push(slotName + ":" + item.name + ":" + (item.level || 0));
        }
        slots = slotParts.sort().join(",");
    }
    return (source.name || "") + "|" + (source.skin || "") + "|" + (source.ctype || "") + "|" + cx + "|" + slots;
}

function merchantMapExtractAvatarCanvas(entity) {
    if (!entity || !parent.renderer || typeof parent.renderer.generateTexture !== "function") return null;
    var extractor = parent.renderer.extract || parent.renderer.plugins && parent.renderer.plugins.extract;
    if (!extractor || typeof extractor.canvas !== "function") return null;

    var hidden = [], renderTexture = null, canvas = null;
    try {
        var children = entity.children || [], cxc = entity.cxc || {};
        children.forEach(function (child) {
            var avatarChild = false;
            for (var childName in cxc) {
                if (cxc[childName] === child) { avatarChild = true; break; }
            }
            if (!avatarChild && child.visible !== false) {
                hidden.push({ child: child, visible: child.visible });
                child.visible = false;
            }
        });
        var nearest = parent.PIXI && parent.PIXI.SCALE_MODES && parent.PIXI.SCALE_MODES.NEAREST;
        renderTexture = parent.renderer.generateTexture(entity, nearest, 1);
        canvas = extractor.canvas(renderTexture);
        return canvas && canvas.width && canvas.height ? canvas : null;
    } catch (_) {
        return null;
    } finally {
        hidden.forEach(function (entry) { entry.child.visible = entry.visible; });
        if (renderTexture && typeof renderTexture.destroy === "function") {
            try { renderTexture.destroy(true); } catch (_) { }
        }
    }
}

function merchantMapAvatarCanvas(entity, snapshot) {
    var source = entity || snapshot;
    if (!source) return null;
    var name = source.name || "unknown", signature = merchantMapAvatarSignature(source);
    var cached = merchantMapAvatarCache[name];
    if (cached && cached.signature === signature) return cached.canvas;

    if (source.skin && typeof parent.new_sprite === "function" && typeof parent.cosmetics_logic === "function") {
        var preview = null;
        try {
            preview = parent.new_sprite(source.skin, "full");
            preview.name = source.name;
            preview.ctype = source.ctype;
            preview.cx = {};
            for (var cxName in source.cx || {}) preview.cx[cxName] = source.cx[cxName];
            preview.slots = source.slots || {};
            if (preview.anchor && typeof preview.anchor.set === "function") preview.anchor.set(0.5, 1);
            preview.x = 0;
            preview.y = 0;
            parent.cosmetics_logic(preview);
            var rebuilt = merchantMapExtractAvatarCanvas(preview);
            if (rebuilt) {
                merchantMapAvatarCache[name] = { signature: signature, canvas: rebuilt };
                return rebuilt;
            }
        } catch (_) { }
        finally {
            if (preview && typeof preview.destroy === "function") {
                try { preview.destroy({ children: true }); } catch (_) { }
            }
        }
    }

    var live = merchantMapExtractAvatarCanvas(entity);
    if (live) {
        merchantMapAvatarCache[name] = { signature: signature, canvas: live };
        return live;
    }
    return cached && cached.canvas || null;
}

function merchantMapStoredSkinTexture(snapshot) {
    if (!snapshot || !snapshot.skin || !parent.textures) return null;
    var textureSet = parent.textures[snapshot.skin], texture = null;
    if (textureSet && textureSet[1] && textureSet[1][0]) texture = textureSet[1][0];
    else if (textureSet && textureSet[0] && textureSet[0][0]) texture = textureSet[0][0];
    else if (textureSet && textureSet[0] && textureSet[0].baseTexture) texture = textureSet[0];
    var source = merchantMapTextureSource(texture), frame = texture && (texture.frame || texture.orig);
    return source && frame && frame.width && frame.height ? { source: source, frame: frame } : null;
}

function merchantMapTrioColor(source) {
    var type = source && source.ctype;
    if (type === "warrior") return "#e07523";
    if (type === "priest") return "#cb83ac";
    if (type === "ranger") return "#58b9e8";
    if (type === "rogue" || (typeof merchantTrioRogueName === "function" && source && source.name && source.name === merchantTrioRogueName())) return "#e8b65a";
    return "#4bd6a1";
}

function merchantMapTrioIcon(source, index) {
    var type = source && String(source.ctype || "").toLowerCase();
    if (type === "warrior") return "⚔";
    if (type === "priest") return "✚";
    if (type === "ranger") return "🏹";
    if (type === "rogue") return "🗡";
    var name = source && String(source.name || "");
    if (name && typeof merchantTrioRogueName === "function" && name === merchantTrioRogueName()) return "🗡";
    if (/warrior|war/i.test(name)) return "⚔";
    if (/priest|clr/i.test(name)) return "✚";
    if (/ranger|rng/i.test(name)) return "🏹";
    if (/rogue|rog/i.test(name)) return "🗡";
    return ["⚔", "✚", "🏹"][index % 3];
}

function merchantMapTrioMapIndicators(mapName, snapshots) {
    var names = merchantMapTrioNames(), live = {}, entities = parent.entities || {};
    if (mapName === parent.current_map) {
        for (var id in entities) {
            var entity = entities[id];
            if (!entity || entity.type !== "character" || !merchantMapIsTrioName(entity.name) || entity.dead) continue;
            if (entity.map && entity.map !== mapName) continue;
            live[entity.name] = entity;
        }
    }

    var icons = [], labels = [];
    names.forEach(function (name, index) {
        var source = live[name], saved = snapshots && snapshots[name];
        if (!source && (!saved || saved.map !== mapName || !merchantMapTrioServerMatches(saved))) return;
        source = source || saved;
        icons.push(merchantMapTrioIcon(source, index));
        labels.push(name);
    });
    return { text: icons.join(" "), title: labels.join(", ") };
}

function merchantMapDrawTrioAvatar(ctx, bounds, x, y, entity, snapshot) {
    var point = merchantMapPoint(bounds, x, y);
    if (!point) return;

    var source = entity || snapshot || {};
    var age = snapshot && snapshot.updatedAt ? Math.max(0, now() - snapshot.updatedAt) : 0;
    var alpha = entity ? 1 : Math.max(0.35, 1 - age / MERCHANT_TRIO_POSITION_MAX_AGE_MS * 0.65);

    var avatarZoom = Math.max(1, Math.min(3, parseFloat(bounds.zoom) || 1));

    var maxWidth = (bounds.largeMap ? 36 : 18) * avatarZoom;
    var maxHeight = (bounds.largeMap ? 49 : 25) * avatarZoom;
    var avatar = merchantMapAvatarCanvas(entity, snapshot);
    var drawnWidth = maxWidth, drawnHeight = maxHeight;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (avatar && avatar.width && avatar.height) {
        var scale = Math.min(maxWidth / avatar.width, maxHeight / avatar.height);
        drawnWidth = Math.max(2, avatar.width * scale);
        drawnHeight = Math.max(2, avatar.height * scale);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(avatar, point.x - drawnWidth / 2, point.y - drawnHeight, drawnWidth, drawnHeight);
    } else {
        var texture = merchantMapStoredSkinTexture(source);
        if (texture) {
            var scale = Math.min(maxWidth / texture.frame.width, maxHeight / texture.frame.height);
            drawnWidth = Math.max(2, texture.frame.width * scale);
            drawnHeight = Math.max(2, texture.frame.height * scale);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(texture.source, texture.frame.x, texture.frame.y, texture.frame.width, texture.frame.height,
                point.x - drawnWidth / 2, point.y - drawnHeight, drawnWidth, drawnHeight);
        } else {
            ctx.fillStyle = merchantMapTrioColor(source);
            ctx.beginPath();
            ctx.arc(point.x, point.y - maxHeight / 2, Math.max(3, maxWidth / 3), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.strokeStyle = merchantMapTrioColor(source);
    ctx.lineWidth = ctx.canvas.width < 300 ? 2 : 3;
    if (!entity && ctx.setLineDash) ctx.setLineDash([2, 2]);
    ctx.strokeRect(point.x - drawnWidth / 2 - 1, point.y - drawnHeight - 1, drawnWidth + 2, drawnHeight + 2);
    ctx.restore();
}

function merchantMapDrawLiveEntities(ctx, bounds, mapName) {
    var entities = parent.entities || {}, snapshots = merchantMapReadTrioPositions();
    var trioNames = merchantMapTrioNames(), trioSeen = {};
    var currentMap = mapName === parent.current_map;
    for (var id in entities) {
        var entity = entities[id];
        if (!entity || entity.me) continue;
        if (entity.type === "character" && merchantMapIsTrioName(entity.name)) {
            if (!currentMap) continue;
            trioSeen[entity.name] = true;
            if (entity.dead || entity.map && entity.map !== mapName) continue;
            var trioX = parseFloat(entity.real_x), trioY = parseFloat(entity.real_y);
            if (isFinite(trioX) && isFinite(trioY)) merchantMapDrawTrioAvatar(ctx, bounds, trioX, trioY, entity, snapshots[entity.name]);
            continue;
        }
        if (!currentMap || entity.dead || entity.map && entity.map !== mapName) continue;
        var x = parseFloat(entity.real_x), y = parseFloat(entity.real_y);
        if (!isFinite(x) || !isFinite(y)) continue;
        if (entity.type === "monster") merchantMapMarker(ctx, bounds, x, y, "#e25a5a", 3);
        else if (entity.type === "character") merchantMapMarker(ctx, bounds, x, y, entity.party && parent.character.party && entity.party === parent.character.party ? "#4bd6a1" : "#4c9be8", 3);
    }

    trioNames.forEach(function (name) {
        if (trioSeen[name]) return;
        var saved = snapshots[name];
        if (!merchantMapTrioPositionMatchesMap(saved, mapName)) return;
        merchantMapDrawTrioAvatar(ctx, bounds, saved.x, saved.y, null, saved);
    });

    if (currentMap && parent.character && parent.character.map === mapName) {
        merchantMapMarker(ctx, bounds, parseFloat(parent.character.real_x), parseFloat(parent.character.real_y), "#f5e45b", 4, "#ffffff");
    }
}
