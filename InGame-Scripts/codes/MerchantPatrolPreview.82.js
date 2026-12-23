var merchantPatrolRoutePreviewState = {
    open: false,
    map: null,
    route: null,
    canvas: null,
    context: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: null,
    bounds: null,
    backgroundCanvas: null,
    backgroundKey: null,
    uiBound: false,
    drawPending: false,
    drawHandle: null,
    statusText: ""
};

function merchantPatrolRoutePreviewWorldMaps() {
    if (typeof parent !== "undefined" && parent.G && parent.G.maps) return parent.G.maps;
    if (typeof G !== "undefined" && G.maps) return G.maps;
    return {};
}

function merchantPatrolRoutePreviewTown(mapName, label, kind) {
    var maps = merchantPatrolRoutePreviewWorldMaps();
    var mapData = maps[mapName];
    var spawn = mapData && mapData.spawns && mapData.spawns[0];
    var x = spawn && Number(spawn[0]), y = spawn && Number(spawn[1]);
    return {
        map: mapName,
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
        label: label || "Town",
        kind: kind || "town"
    };
}

function merchantPatrolRoutePreviewGroup(route, mapName) {
    if (!route.groups[mapName]) {
        route.groups[mapName] = { map: mapName, points: [], segments: [] };
        route.maps.push(mapName);
    }
    return route.groups[mapName];
}

function merchantPatrolRoutePreviewAppendPoint(group, point) {
    var previous = group.points[group.points.length - 1];
    if (previous && previous.map === point.map && previous.x === point.x && previous.y === point.y &&
        (previous.kind === "town-start" || previous.kind === "town") && point.kind === "town") {
        return previous;
    }
    group.points.push(point);
    return point;
}

function merchantPatrolRoutePreviewAppendSegment(group, from, to, returnSegment) {
    if (!from || !to || from.map !== to.map || from.x === to.x && from.y === to.y) return;
    group.segments.push({ from: from, to: to, returnSegment: returnSegment === true });
}

function merchantPatrolRoutePreviewBuild() {
    var patrol = MERCHANT_CONFIG.mluck && MERCHANT_CONFIG.mluck.patrol || {};
    var route = { groups: {}, maps: [], invalid: [], waypointCount: 0, startMap: String(patrol.map || "main") };
    var currentMap = route.startMap;
    var current = null;
    var startGroup = merchantPatrolRoutePreviewGroup(route, currentMap);
    current = merchantPatrolRoutePreviewAppendPoint(startGroup, merchantPatrolRoutePreviewTown(currentMap, "Town start", "town-start"));

    (merchantPatrolRouteDraft || []).forEach(function (entry, index) {
        if (merchantPatrolRouteIsTown(entry)) {
            var townGroup = merchantPatrolRoutePreviewGroup(route, currentMap);
            var town = merchantPatrolRoutePreviewTown(currentMap, String(entry.label || "Town"), "town");
            merchantPatrolRoutePreviewAppendSegment(townGroup, current, town, false);
            current = merchantPatrolRoutePreviewAppendPoint(townGroup, town);
            return;
        }

        var mapName = String(entry && entry.map || route.startMap).trim();
        var x = Number(entry && entry.x), y = Number(entry && entry.y);
        if (!mapName || !Number.isFinite(x) || !Number.isFinite(y)) {
            route.invalid.push(index + 1);
            return;
        }

        var mapGroup = merchantPatrolRoutePreviewGroup(route, mapName);
        if (mapName !== currentMap) {
            currentMap = mapName;
            var entryTown = merchantPatrolRoutePreviewTown(mapName, "Map entry", "map-entry");
            current = merchantPatrolRoutePreviewAppendPoint(mapGroup, entryTown);
        }

        var waypoint = {
            map: mapName,
            x: x,
            y: y,
            label: String(entry.label || ("Waypoint " + (index + 1))),
            kind: "waypoint",
            number: ++route.waypointCount,
            sourceIndex: index
        };
        merchantPatrolRoutePreviewAppendSegment(mapGroup, current, waypoint, false);
        current = merchantPatrolRoutePreviewAppendPoint(mapGroup, waypoint);
    });

    if (patrol.returnToTown !== false && current && current.kind !== "town" && current.kind !== "town-start") {
        var returnGroup = merchantPatrolRoutePreviewGroup(route, currentMap);
        var returnTown = merchantPatrolRoutePreviewTown(currentMap, "Return to town", "town-return");
        merchantPatrolRoutePreviewAppendSegment(returnGroup, current, returnTown, true);
        merchantPatrolRoutePreviewAppendPoint(returnGroup, returnTown);
    }
    return route;
}

function merchantPatrolRoutePreviewMapLabel(mapName) {
    try {
        if (typeof merchantMapDisplayName === "function") return merchantMapDisplayName(mapName);
    } catch (_) { }
    return mapName;
}

function merchantPatrolRoutePreviewUpdateMapSelect() {
    var doc = parent.document, select = doc.getElementById("mpr_preview_map"), route = merchantPatrolRoutePreviewState.route;
    if (!select || !route) return;
    select.innerHTML = "";
    route.maps.forEach(function (mapName) {
        var option = doc.createElement("option");
        option.value = mapName;
        option.textContent = merchantPatrolRoutePreviewMapLabel(mapName) +
            (merchantPatrolRoutePreviewMapLabel(mapName) === mapName ? "" : " (" + mapName + ")");
        select.appendChild(option);
    });
    if (route.maps.indexOf(merchantPatrolRoutePreviewState.map) === -1) {
        merchantPatrolRoutePreviewState.map = route.maps[0] || route.startMap;
    }
    select.value = merchantPatrolRoutePreviewState.map;
}

function merchantPatrolRoutePreviewCanvasPoint(canvas, event) {
    var rect = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - rect.left) * canvas.width / Math.max(1, rect.width),
        y: (event.clientY - rect.top) * canvas.height / Math.max(1, rect.height)
    };
}

function merchantPatrolRoutePreviewScreenPoint(point) {
    var bounds = merchantPatrolRoutePreviewState.bounds;
    if (!bounds || !point) return null;
    if (Number.isFinite(Number(bounds.scaleX)) && typeof merchantMapPoint === "function") {
        return merchantMapPoint(bounds, point.x, point.y);
    }
    if (!Number.isFinite(Number(bounds.scale))) return null;
    return merchantPatrolRoutePreviewFallbackPoint(bounds, point.x, point.y);
}

function merchantPatrolRoutePreviewWorldPoint(screen) {
    var bounds = merchantPatrolRoutePreviewState.bounds;
    if (!bounds || !screen) return null;
    var scaleX = Number(bounds.scaleX || bounds.scale), scaleY = Number(bounds.scaleY || bounds.scale);
    if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY) || !scaleX || !scaleY) return null;
    return {
        x: bounds.mapCenterX + (screen.x - bounds.centerX) / scaleX,
        y: bounds.mapCenterY + (screen.y - bounds.centerY) / scaleY
    };
}

function merchantPatrolRoutePreviewWaypointAt(screen) {
    var state = merchantPatrolRoutePreviewState, group = state.route && state.route.groups[state.map];
    if (!group) return null;
    var closest = null, closestDistance = Infinity;
    group.points.forEach(function (point) {
        if (point.kind !== "waypoint") return;
        var marker = merchantPatrolRoutePreviewScreenPoint(point);
        if (!marker) return;
        var dx = marker.x - screen.x, dy = marker.y - screen.y;
        var distance = Math.sqrt(dx * dx + dy * dy);
        var label = String(point.label || "");
        var labelHit = screen.x >= marker.x - 8 && screen.x <= marker.x + 14 + label.length * 7 &&
            screen.y >= marker.y - 25 && screen.y <= marker.y + 8;
        if (labelHit) distance = 0;
        if (distance < closestDistance) {
            closest = point;
            closestDistance = distance;
        }
    });
    return closestDistance <= 28 ? closest : null;
}

function merchantPatrolRoutePreviewMoveWaypoint(screen) {
    var state = merchantPatrolRoutePreviewState, drag = state.dragging;
    if (!drag || drag.mode !== "waypoint") return false;
    var world = merchantPatrolRoutePreviewWorldPoint(screen), entry = merchantPatrolRouteDraft[drag.sourceIndex];
    if (!world || !entry || merchantPatrolRouteIsTown(entry)) return false;
    var nextX = Math.round(world.x), nextY = Math.round(world.y);
    if (Number(entry.x) === nextX && Number(entry.y) === nextY) return false;
    entry.x = nextX;
    entry.y = nextY;
    if (drag.point) {
        drag.point.x = entry.x;
        drag.point.y = entry.y;
    }
    if (merchantPatrolRouteSelectedIndex === drag.sourceIndex) {
        var xField = parent.document.getElementById("mpr_editor_x"), yField = parent.document.getElementById("mpr_editor_y");
        if (xField) xField.value = entry.x;
        if (yField) yField.value = entry.y;
    }
    drag.moved = true;
    return true;
}

function merchantPatrolRoutePreviewScheduleDraw() {
    var state = merchantPatrolRoutePreviewState;
    if (!state.open || state.drawPending) return;
    state.drawPending = true;
    var draw = function () {
        state.drawHandle = null;
        state.drawPending = false;
        merchantPatrolRoutePreviewDraw();
    };
    state.drawHandle = alTrackAnimationFrame(draw);
    if (state.drawHandle === null) state.drawPending = false;
}

function merchantPatrolRoutePreviewFallbackBounds(group, canvas) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (group && group.points || []).forEach(function (point) {
        minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
        maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
    });
    if (!Number.isFinite(minX)) minX = -100;
    if (!Number.isFinite(minY)) minY = -100;
    if (!Number.isFinite(maxX)) maxX = 100;
    if (!Number.isFinite(maxY)) maxY = 100;
    var width = Math.max(200, maxX - minX), height = Math.max(200, maxY - minY), padding = 42;
    var baseScale = Math.min((canvas.width - padding * 2) / width, (canvas.height - padding * 2) / height);
    var zoom = Math.max(0.15, Math.min(12, Number(merchantPatrolRoutePreviewState.zoom) || 1));
    var scale = baseScale * zoom, centerX = canvas.width / 2 + (Number(merchantPatrolRoutePreviewState.panX) || 0);
    var centerY = canvas.height / 2 + (Number(merchantPatrolRoutePreviewState.panY) || 0);
    var mapCenterX = (minX + maxX) / 2, mapCenterY = (minY + maxY) / 2;
    return {
        minX: minX, minY: minY, maxX: maxX, maxY: maxY, scale: scale,
        centerX: centerX, centerY: centerY, mapCenterX: mapCenterX, mapCenterY: mapCenterY,
        left: centerX - width * scale / 2, top: centerY - height * scale / 2,
        right: centerX + width * scale / 2, bottom: centerY + height * scale / 2
    };
}

function merchantPatrolRoutePreviewFallbackPoint(bounds, x, y) {
    return {
        x: Math.round(bounds.centerX + (x - bounds.mapCenterX) * bounds.scale),
        y: Math.round(bounds.centerY + (y - bounds.mapCenterY) * bounds.scale)
    };
}

function merchantPatrolRoutePreviewDrawFallback(group, canvas, ctx, bounds) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#10191e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#253c36";
    ctx.fillRect(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
    ctx.save();
    ctx.strokeStyle = "rgba(190,220,195,0.16)";
    ctx.lineWidth = 1;
    for (var i = 1; i < 8; i++) {
        var x = bounds.left + (bounds.right - bounds.left) * i / 8;
        var y = bounds.top + (bounds.bottom - bounds.top) * i / 8;
        ctx.beginPath(); ctx.moveTo(x, bounds.top); ctx.lineTo(x, bounds.bottom); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bounds.left, y); ctx.lineTo(bounds.right, y); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.strokeRect(bounds.left + 0.5, bounds.top + 0.5, bounds.right - bounds.left - 1, bounds.bottom - bounds.top - 1);
    ctx.restore();
}

function merchantPatrolRoutePreviewDrawRoute(group, project, ctx) {
    if (!group) return;
    group.segments.forEach(function (segment) {
        var from = project(segment.from), to = project(segment.to);
        if (!from || !to) return;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 8;
        ctx.strokeStyle = "rgba(8,12,18,0.72)";
        if (segment.returnSegment) ctx.setLineDash([10, 7]);
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = segment.returnSegment ? "#f2b84b" : "#51d2e1";
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
        ctx.restore();
    });

    group.points.forEach(function (point) {
        var screen = project(point);
        if (!screen || screen.x < -60 || screen.y < -40 || screen.x > ctx.canvas.width + 60 || screen.y > ctx.canvas.height + 40) return;
        ctx.save();
        if (point.kind === "town-start" || point.kind === "town" || point.kind === "town-return") {
            ctx.fillStyle = point.kind === "town-return" ? "#f2b84b" : "#ffe093";
            ctx.strokeStyle = "#3b2410";
            ctx.lineWidth = 2;
            ctx.fillRect(screen.x - 6, screen.y - 6, 12, 12);
            ctx.strokeRect(screen.x - 6, screen.y - 6, 12, 12);
            ctx.fillStyle = "#3b2410";
            ctx.font = "bold 9px 'Courier New', monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("T", screen.x, screen.y + 0.5);
        } else if (point.kind === "map-entry") {
            ctx.fillStyle = "#b991ff";
            ctx.strokeStyle = "#22183d";
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(screen.x, screen.y - 7); ctx.lineTo(screen.x + 7, screen.y);
            ctx.lineTo(screen.x, screen.y + 7); ctx.lineTo(screen.x - 7, screen.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
            ctx.fillStyle = "#51d2e1";
            ctx.strokeStyle = "#0c3037";
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(screen.x, screen.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#082126";
            ctx.font = "bold 9px 'Courier New', monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(point.number || ""), screen.x, screen.y + 0.5);
        }

        var label = String(point.label || "");
        if (label) {
            ctx.font = "10px 'Courier New', monospace";
            ctx.textAlign = "left";
            ctx.textBaseline = "bottom";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(8,12,18,0.9)";
            ctx.strokeText(label, screen.x + 10, screen.y - 5);
            ctx.fillStyle = "#f0f1fa";
            ctx.fillText(label, screen.x + 10, screen.y - 5);
        }
        ctx.restore();
    });
}

function merchantPatrolRoutePreviewDraw() {
    var state = merchantPatrolRoutePreviewState;
    if (!state.open || !state.canvas || !state.context || !state.route) return;
    var canvas = state.canvas, ctx = state.context, group = state.route.groups[state.map];
    var info = null, usingGameMap = false;
    try {
        info = typeof merchantMinimapGeometry === "function" ? merchantMinimapGeometry(state.map) : null;
        usingGameMap = !!(info && typeof merchantMapBuildBounds === "function" && typeof merchantMapPoint === "function");
    } catch (_) { info = null; usingGameMap = false; }

    var bounds, project;
    if (usingGameMap) {
        bounds = merchantMapBuildBounds(info, canvas, state);
        state.bounds = bounds;
        try {
            merchantMapDrawBackground(info, canvas, ctx, bounds, state);
            var maps = merchantPatrolRoutePreviewWorldMaps();
            if (typeof merchantMapDrawDoors === "function") merchantMapDrawDoors(ctx, bounds, maps[state.map] && maps[state.map].doors || []);
            project = function (point) { return merchantMapPoint(bounds, point.x, point.y); };
        } catch (_) {
            usingGameMap = false;
        }
    }
    if (!usingGameMap) {
        bounds = merchantPatrolRoutePreviewFallbackBounds(group, canvas);
        state.bounds = bounds;
        merchantPatrolRoutePreviewDrawFallback(group, canvas, ctx, bounds);
        project = function (point) { return merchantPatrolRoutePreviewFallbackPoint(bounds, point.x, point.y); };
    }
    merchantPatrolRoutePreviewDrawRoute(group, project, ctx);

    var status = parent.document.getElementById("mpr_preview_status");
    if (status) {
        var pointCount = group ? group.points.filter(function (point) { return point.kind === "waypoint"; }).length : 0;
        var text = pointCount + " waypoint" + (pointCount === 1 ? "" : "s") + " · Town start · Drag markers to move";
        if (state.route.invalid.length) text += " · skipped row(s): " + state.route.invalid.join(", ");
        if (!usingGameMap) text += " · map texture unavailable; coordinate preview shown";
        if (state.statusText !== text) {
            state.statusText = text;
            status.textContent = text;
        }
    }
}

function merchantPatrolRoutePreviewResetView() {
    merchantPatrolRoutePreviewState.zoom = 1;
    merchantPatrolRoutePreviewState.panX = 0;
    merchantPatrolRoutePreviewState.panY = 0;
    merchantPatrolRoutePreviewDraw();
}

function merchantPatrolRoutePreviewZoom(factor, event) {
    var state = merchantPatrolRoutePreviewState, canvas = state.canvas;
    if (!canvas) return;
    var oldZoom = Math.max(0.15, Math.min(12, Number(state.zoom) || 1));
    var newZoom = Math.max(0.15, Math.min(12, oldZoom * factor));
    if (newZoom === oldZoom) return;
    var point = event ? merchantPatrolRoutePreviewCanvasPoint(canvas, event) : { x: canvas.width / 2, y: canvas.height / 2 };
    try {
        if (typeof merchantMapZoom === "function" && typeof merchantMinimapGeometry === "function") {
            var info = merchantMinimapGeometry(state.map);
            if (info) {
                merchantMapZoom(state, info, canvas, factor, point.x, point.y);
                merchantPatrolRoutePreviewDraw();
                return;
            }
        }
    } catch (_) { }
    state.zoom = newZoom;
    merchantPatrolRoutePreviewDraw();
}

function merchantPatrolRoutePreviewBindUi() {
    var state = merchantPatrolRoutePreviewState;
    if (state.uiBound) return;
    state.uiBound = true;
    var doc = parent.document, canvas = doc.getElementById("mpr_preview_canvas");
    state.canvas = canvas;
    state.context = canvas && canvas.getContext("2d");
    doc.getElementById("mpr_preview_close").addEventListener("click", merchantPatrolRoutePreviewClose);
    doc.getElementById("mpr_preview_map").addEventListener("change", function (event) {
        state.map = event.target.value;
        state.zoom = 1; state.panX = 0; state.panY = 0; state.backgroundCanvas = null; state.backgroundKey = null;
        merchantPatrolRoutePreviewDraw();
    });
    doc.getElementById("mpr_preview_zoom_out").addEventListener("click", function () { merchantPatrolRoutePreviewZoom(1 / 1.25); });
    doc.getElementById("mpr_preview_zoom_in").addEventListener("click", function () { merchantPatrolRoutePreviewZoom(1.25); });
    doc.getElementById("mpr_preview_reset").addEventListener("click", merchantPatrolRoutePreviewResetView);
    canvas.addEventListener("wheel", function (event) {
        event.preventDefault();
        merchantPatrolRoutePreviewZoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event);
    }, { passive: false });
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", function (event) {
        if (event.button !== 0 && event.pointerType !== "touch") return;
        var screen = merchantPatrolRoutePreviewCanvasPoint(canvas, event), waypoint = merchantPatrolRoutePreviewWaypointAt(screen);
        if (waypoint) {
            merchantPatrolRouteCaptureDraft();
            state.dragging = { mode: "waypoint", pointerId: event.pointerId, sourceIndex: waypoint.sourceIndex, point: waypoint, moved: false };
            canvas.style.cursor = "grabbing";
            try { canvas.setPointerCapture(event.pointerId); } catch (_) { }
            event.preventDefault();
            return;
        }
        state.dragging = { mode: "pan", pointerId: event.pointerId, x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
        canvas.style.cursor = "grabbing";
        try { canvas.setPointerCapture(event.pointerId); } catch (_) { }
        event.preventDefault();
    });
    canvas.addEventListener("pointermove", function (event) {
        if (!state.dragging) {
            var screen = merchantPatrolRoutePreviewCanvasPoint(canvas, event);
            canvas.style.cursor = merchantPatrolRoutePreviewWaypointAt(screen) ? "pointer" : "grab";
            return;
        }
        if (state.dragging.pointerId !== undefined && state.dragging.pointerId !== event.pointerId) return;
        if (state.dragging.mode === "waypoint") {
            if (merchantPatrolRoutePreviewMoveWaypoint(merchantPatrolRoutePreviewCanvasPoint(canvas, event))) {
                merchantPatrolRoutePreviewScheduleDraw();
            }
            return;
        }
        state.panX = state.dragging.panX + event.clientX - state.dragging.x;
        state.panY = state.dragging.panY + event.clientY - state.dragging.y;
        merchantPatrolRoutePreviewScheduleDraw();
    });
    var finishPointer = function (event) {
        if (!state.dragging) return;
        if (state.dragging.pointerId !== undefined && event && state.dragging.pointerId !== event.pointerId) return;
        var drag = state.dragging, wasWaypoint = drag.mode === "waypoint", moved = drag.moved;
        state.dragging = null;
        if (event) {
            try { canvas.releasePointerCapture(event.pointerId); } catch (_) { }
        }
        if (canvas) canvas.style.cursor = "grab";
        if (wasWaypoint && moved) {
            state.route = merchantPatrolRoutePreviewBuild();
            merchantPatrolRouteRender();
            merchantPatrolRoutePreviewScheduleDraw();
        }
    };
    canvas.addEventListener("pointerup", finishPointer);
    canvas.addEventListener("pointercancel", finishPointer);
}

function merchantPatrolRoutePreviewOpen() {
    merchantPatrolRouteCaptureDraft();
    var state = merchantPatrolRoutePreviewState, existing = parent.$("#merchant_patrol_route_preview_float");
    state.route = merchantPatrolRoutePreviewBuild();
    state.open = true;
    if (existing.length) merchantV3NormalizeWindowPosition(existing);
    if (!existing.length) {
        parent.$("body").append([
            "<div id='merchant_patrol_route_preview_float' style='display:block;position:fixed;left:12px;top:40px;transform:none;z-index:" + alUiZIndex("overlay") + ";width:860px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);box-sizing:border-box;background:rgba(5,7,10,0.98);border:2px solid #51d2e1;box-shadow:0 0 24px rgba(81,210,225,0.3);font-family:\"Courier New\",monospace;color:#f0f1fa'>",
            "<div class='merchant_patrol_route_preview_head' style='height:32px;line-height:32px;padding:0 10px;background:linear-gradient(135deg,#111133,#0d0d1a);font-size:15px;font-weight:bold;cursor:move;user-select:none'><span>Patrol Route Preview</span><button id='mpr_preview_close' type='button' style='float:right;margin-top:5px;height:22px;background:#3b1e27;color:#ff9eac;border:1px solid #c55a6b;border-radius:4px;cursor:pointer;font:10px \"Courier New\",monospace'>CLOSE</button></div>",
            "<div style='height:34px;line-height:34px;padding:0 8px;white-space:nowrap;background:#0d0d1a;border-bottom:1px solid #343752'><span style='color:#898ca3;font-size:10px'>MAP</span><select id='mpr_preview_map' style='margin-left:6px;max-width:240px;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:4px;font:10px \"Courier New\",monospace'></select><button id='mpr_preview_zoom_out' type='button' style='width:26px;height:24px;margin-left:8px'>−</button><button id='mpr_preview_zoom_in' type='button' style='width:26px;height:24px'>+</button><button id='mpr_preview_reset' type='button' style='height:24px;margin-left:6px'>FIT ROUTE</button><span id='mpr_preview_status' style='float:right;color:#8edfff;font-size:10px'></span></div>",
            "<div style='padding:0 8px 8px;overflow:auto'><canvas id='mpr_preview_canvas' width='820' height='570' style='display:block;width:100%;height:auto;background:#10191e;cursor:grab'></canvas></div>",
            "<div style='padding:5px 9px 7px;border-top:1px solid #343752;color:#bdbdbd;font-size:10px'>",
            "<span style='color:#ffe093'>■ TOWN</span>&nbsp;&nbsp; <span style='color:#51d2e1'>● WAYPOINT</span>&nbsp;&nbsp; <span style='color:#b991ff'>◆ MAP ENTRY</span>&nbsp;&nbsp; <span style='color:#f2b84b'>- - RETURN TO TOWN</span>&nbsp;&nbsp; Drag waypoint markers to reposition · Drag empty map to pan · Scroll or +/- to zoom</div>",
            "</div>"
        ].join(""));
        existing = parent.$("#merchant_patrol_route_preview_float");
        merchantV3EnablePersistentDrag(existing, ".merchant_patrol_route_preview_head", "patrolRoutePreview");
        merchantPatrolRoutePreviewBindUi();
    }
    merchantPatrolRoutePreviewUpdateMapSelect();
    state.zoom = 1; state.panX = 0; state.panY = 0; state.backgroundCanvas = null; state.backgroundKey = null;
    existing.css("display", "block");
    merchantPatrolRoutePreviewDraw();
}

function merchantPatrolRoutePreviewClose() {
    var state = merchantPatrolRoutePreviewState;
    if (state.drawHandle) {
        try { alCancelAnimationFrame(state.drawHandle); } catch (_) { }
        state.drawHandle = null;
    }
    state.drawPending = false;
    state.open = false;
    state.dragging = null;
    if (parent.$) parent.$("#merchant_patrol_route_preview_float").css("display", "none");
}

function merchantPatrolRoutePreviewCleanup() {
    var state = merchantPatrolRoutePreviewState;
    if (state.drawHandle) {
        try { alCancelAnimationFrame(state.drawHandle); } catch (_) { }
        state.drawHandle = null;
    }
    state.drawPending = false;
    state.open = false;
    state.dragging = null;
    state.canvas = null;
    state.context = null;
}
