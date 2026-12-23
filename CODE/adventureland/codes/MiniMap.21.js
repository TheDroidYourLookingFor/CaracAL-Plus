(function checkMiniMapModules() {
    var required = [
        [78, "MiniMapRender", "merchantMapPoint"]
    ];
    var missing = required.filter(function (entry) { return typeof globalThis[entry[2]] !== "function"; })
        .map(function (entry) { return entry[1] + " (slot " + entry[0] + ")"; });
    if (!missing.length) return;
    var message = "Mini-map parts not loaded: " + missing.join(", ") +
        ". Check merchantModuleSlotsFull / merchantModuleSlotsLite in the character loader.";
    game_log(message, "red");
    throw new Error(message);
})();

var MERCHANT_MINIMAP_OWNER = typeof MERCHANT_CONFIG !== "undefined" && MERCHANT_CONFIG.merchant ? MERCHANT_CONFIG.merchant : alTeam().merchant;

var MERCHANT_MINIMAP_POSITION_KEY = alStorageKey(MERCHANT_MINIMAP_OWNER, "MiniMap", "position", "merchant_minimap_position");

var MERCHANT_MINIMAP_SIZE_KEY = alStorageKey(MERCHANT_MINIMAP_OWNER, "MiniMap", "size", "merchant_minimap_size");

var MERCHANT_MAP_DRAW_INTERVAL_MS = 100;

var merchantMinimapLastDrawAt = 0;

var merchantLargeMapLastDrawAt = 0;

function merchantMinimapEnsure() {
    if (!game.html || !parent.$ || !parent.document) return false;
    var panel = parent.$("#merchant_minimap");
    if (!panel.length) {
        parent.$("body").append("<div id='merchant_minimap' style='position:fixed;top:12px;left:12px;z-index:" + alUiZIndex("panel") + ";width:260px;box-sizing:border-box;background:rgba(5,7,10,0.94);border:2px solid #808080;box-shadow:0 0 8px rgba(0,0,0,0.6);pointer-events:auto;font-family:Pixel,monospace;color:white;user-select:none'><div id='merchant_minimap_header' style='height:24px;line-height:24px;padding-left:7px;background:rgba(50,55,60,0.95);cursor:move;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'><span id='merchant_minimap_title'>Map</span></div><div style='height:27px;line-height:27px;padding:0 5px;text-align:right'><button id='merchant_minimap_zoom_out' type='button' style='width:24px;height:22px'>−</button><button id='merchant_minimap_zoom_in' type='button' style='width:24px;height:22px'>+</button><button id='merchant_minimap_recenter' type='button' title='Recenter on you' style='width:24px;height:22px;margin-left:5px'>⊙</button><button id='merchant_minimap_open' type='button' style='height:22px;margin-left:5px'>Open Map</button></div><canvas id='merchant_minimap_canvas' width='250' height='155' style='display:block;width:250px;height:155px;image-rendering:pixelated;cursor:grab'></canvas><div style='height:20px;line-height:20px;padding-left:7px;font-size:10px;color:#c8c8c8'>YOU <span style='color:#f5e45b'>●</span> TRIO <span style='color:#4bd6a1'>♟</span> HOSTILES <span style='color:#e25a5a'>●</span> EXITS <span style='color:#f2b84b'>▥</span></div><div id='merchant_minimap_resize' title='Drag to resize' style='position:absolute;right:1px;bottom:1px;width:13px;height:13px;cursor:nwse-resize;z-index:2;background:linear-gradient(135deg, transparent 0%, transparent 38%, #9a9a9a 38%, #9a9a9a 46%, transparent 46%, transparent 61%, #9a9a9a 61%, #9a9a9a 69%, transparent 69%, transparent 84%, #9a9a9a 84%, #9a9a9a 92%, transparent 92%)'></div></div>");
        merchantMinimapApplySavedPosition(parent.document.getElementById("merchant_minimap"));
        merchantMinimapApplySavedSize();
    }
    merchantMinimapState.canvas = parent.document.getElementById("merchant_minimap_canvas");
    merchantMinimapState.context = merchantMinimapState.canvas && merchantMinimapState.canvas.getContext("2d");
    merchantMinimapState.title = parent.$("#merchant_minimap_title");
    merchantMinimapBindUi();
    return !!merchantMinimapState.context;
}

function merchantMinimapApplySavedPosition(panel) {
    if (merchantMinimapState.positionLoaded || !panel) return;
    merchantMinimapState.positionLoaded = true;
    var x = 12, y = 12;
    try {
        var saved = alStorageRead(MERCHANT_MINIMAP_POSITION_KEY, null);
        if (saved && isFinite(saved.x) && isFinite(saved.y)) { x = saved.x; y = saved.y; }
    } catch (error) { }
    panel.style.left = x + "px";
    panel.style.top = y + "px";
    panel.style.right = "auto";
}

function merchantMinimapSetPosition(x, y, save) {
    var panel = parent.document.getElementById("merchant_minimap");
    if (!panel) return;
    var maxX = Math.max(0, (parent.window.innerWidth || 1280) - panel.offsetWidth);
    var maxY = Math.max(0, (parent.window.innerHeight || 720) - panel.offsetHeight);
    x = Math.max(0, Math.min(maxX, x));
    y = Math.max(0, Math.min(maxY, y));
    panel.style.left = Math.round(x) + "px";
    panel.style.top = Math.round(y) + "px";
    panel.style.right = "auto";
    if (save) {
        try { alStorageWrite(MERCHANT_MINIMAP_POSITION_KEY, { x: x, y: y }); } catch (error) { }
    }
}

var MERCHANT_MINIMAP_MIN_W = 160, MERCHANT_MINIMAP_MIN_H = 100;

var MERCHANT_MINIMAP_MAX_W = 640, MERCHANT_MINIMAP_MAX_H = 480;

function merchantMinimapApplySize(width, height) {
    var panel = parent.document.getElementById("merchant_minimap");
    var canvas = merchantMinimapState.canvas || parent.document.getElementById("merchant_minimap_canvas");
    if (!panel || !canvas) return;
    width = Math.round(Math.max(MERCHANT_MINIMAP_MIN_W, Math.min(MERCHANT_MINIMAP_MAX_W, width)));
    height = Math.round(Math.max(MERCHANT_MINIMAP_MIN_H, Math.min(MERCHANT_MINIMAP_MAX_H, height)));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    panel.style.width = (width + 10) + "px";
    merchantMinimapState.bounds = null;
    merchantMinimapDraw(true);
}

function merchantMinimapSaveSize(width, height) {
    try { alStorageWrite(MERCHANT_MINIMAP_SIZE_KEY, { w: width, h: height }); } catch (error) { }
}

function merchantMinimapApplySavedSize() {
    var width = 250, height = 155;
    if (!merchantMinimapState.sizeLoaded) {
        merchantMinimapState.sizeLoaded = true;
        try {
            var saved = alStorageRead(MERCHANT_MINIMAP_SIZE_KEY, null);
            if (saved && isFinite(saved.w) && isFinite(saved.h)) { width = saved.w; height = saved.h; }
        } catch (error) { }
    }
    merchantMinimapApplySize(width, height);
}

function merchantMinimapSetVisible(visible) {
    merchantMinimapState.visible = visible !== false;
    var panel = parent.document.getElementById("merchant_minimap");
    if (panel) panel.style.display = merchantMinimapState.visible ? "block" : "none";
    if (parent.$) parent.$("#merchant_minimap_toggle_button").css("border-color", merchantMinimapState.visible ? "#4D75B5" : "#666666");
    if (merchantMinimapState.visible) merchantMinimapDraw(true);
}

function merchantMinimapToggle() {
    merchantMinimapSetVisible(!merchantMinimapState.visible);
}

function merchantMinimapInstallButton() {
    var $ = parent.$;
    if (!game.html || !$ || !$("#toprightcorner").length) return;
    $("#merchant_minimap_toggle_button, .codebuttonmerchant_minimap_toggle").remove();
    if (typeof buttons !== "undefined" && buttons) delete buttons.merchant_minimap_toggle;
    var anchor = $("#merchant_trio_metrics_button").length ? $("#merchant_trio_metrics_button") :
        ($("#merchant_trio_dashboard_button").length ? $("#merchant_trio_dashboard_button") :
        ($("#merchant_trio_runtime_button").length ? $("#merchant_trio_runtime_button") :
        ($("#merchant_trio_inventory_button").length ? $("#merchant_trio_inventory_button") :
        ($("#bankbutton").length ? $("#bankbutton") :
        ($("#merchant_dashboard_button").length ? $("#merchant_dashboard_button") :
        $("#toprightcorner").children().first())))));
    $("<div id='merchant_minimap_toggle_button' class='gamebutton' title='Toggle Merchant Minimap' style='cursor:pointer;border-color:#666666'>🗺️</div>")
        .on("click", merchantMinimapToggle)
        .insertAfter(anchor);
}

function merchantMinimapResetView() {
    merchantMinimapState.zoom = 1;
    merchantMinimapState.panX = 0;
    merchantMinimapState.panY = 0;
}

function merchantMinimapRecenter() {
    var canvas = merchantMinimapState.canvas;
    var info = merchantMinimapGeometry();
    if (!canvas || !info) return;
    var x = parent.character && parseFloat(parent.character.real_x);
    var y = parent.character && parseFloat(parent.character.real_y);
    if (parent.character && (!parent.character.map || parent.character.map === parent.current_map) && isFinite(x) && isFinite(y)) {
        var scale = merchantMapBuildBounds(info, canvas, { zoom: merchantMinimapState.zoom, panX: 0, panY: 0 }).scaleX;
        var mapCenterX = (info.minX + info.maxX) / 2, mapCenterY = (info.minY + info.maxY) / 2;
        merchantMinimapState.panX = -(x - mapCenterX) * scale;
        merchantMinimapState.panY = -(y - mapCenterY) * scale;
    } else {
        merchantMinimapState.panX = 0;
        merchantMinimapState.panY = 0;
    }
    merchantMinimapDraw(true);
}

function merchantMapZoom(view, info, canvas, factor, pointX, pointY) {
    var oldZoom = Math.max(0.15, Math.min(12, parseFloat(view.zoom) || 1));
    var newZoom = Math.max(0.15, Math.min(12, oldZoom * factor));
    if (newZoom === oldZoom) return;
    var oldBounds = merchantMapBuildBounds(info, canvas, { zoom: oldZoom, panX: view.panX, panY: view.panY });
    var oldMapX = oldBounds.mapCenterX + (pointX - oldBounds.centerX) / oldBounds.scaleX;
    var oldMapY = oldBounds.mapCenterY + (pointY - oldBounds.centerY) / oldBounds.scaleY;
    var newScale = merchantMapBuildBounds(info, canvas, { zoom: newZoom, panX: 0, panY: 0 }).scaleX;
    view.zoom = newZoom;
    view.panX = pointX - canvas.width / 2 - (oldMapX - oldBounds.mapCenterX) * newScale;
    view.panY = pointY - canvas.height / 2 - (oldMapY - oldBounds.mapCenterY) * newScale;
}

function merchantCanvasPoint(canvas, event) {
    var rect = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - rect.left) * canvas.width / Math.max(1, rect.width),
        y: (event.clientY - rect.top) * canvas.height / Math.max(1, rect.height)
    };
}

function merchantMinimapPlayerPoint() {
    var canvas = merchantMinimapState.canvas, bounds = merchantMinimapState.bounds;
    if (!canvas || !bounds || !parent.character) return null;
    if (parent.character.map && parent.current_map && parent.character.map !== parent.current_map) return null;
    var x = parseFloat(parent.character.real_x), y = parseFloat(parent.character.real_y);
    if (!isFinite(x) || !isFinite(y)) return null;
    return merchantMapPoint(bounds, x, y);
}

function merchantMinimapZoom(factor, event) {
    var info = merchantMinimapGeometry();
    if (!info || !merchantMinimapState.canvas) return;
    var point = merchantMinimapPlayerPoint();
    if (!point) point = event ? merchantCanvasPoint(merchantMinimapState.canvas, event) : { x: merchantMinimapState.canvas.width / 2, y: merchantMinimapState.canvas.height / 2 };
    merchantMapZoom(merchantMinimapState, info, merchantMinimapState.canvas, factor, point.x, point.y);
    merchantMinimapDraw(true);
}

function merchantMinimapRebuild() {
    var info = merchantMinimapGeometry();
    if (!info || !merchantMinimapEnsure()) return false;
    merchantMinimapState.bounds = merchantMapBuildBounds(info, merchantMinimapState.canvas, merchantMinimapState);
    merchantMinimapState.map = info.map;
    merchantMinimapState.title.text(merchantMapDisplayName(info.map));
    return true;
}

function merchantMinimapDraw(force) {
    if (!merchantMinimapState.visible) {
        if (merchantLargeMapState.open) merchantLargeMapDraw(force);
        return;
    }
    var timestamp = now();
    if (!force && timestamp - merchantMinimapLastDrawAt < MERCHANT_MAP_DRAW_INTERVAL_MS) return;
    merchantMinimapLastDrawAt = timestamp;
    if (!merchantMinimapEnsure()) return;
    var mapName = parent.current_map, info = merchantMinimapGeometry(mapName);
    if (!info) return;
    if (merchantMinimapState.map !== mapName || !merchantMinimapState.bounds) {
        merchantMinimapResetView();
        if (!merchantMinimapRebuild()) return;
    } else {
        merchantMinimapState.bounds = merchantMapBuildBounds(info, merchantMinimapState.canvas, merchantMinimapState);
    }
    merchantMapDrawBackground(info, merchantMinimapState.canvas, merchantMinimapState.context, merchantMinimapState.bounds, merchantMinimapState);
    merchantMapDrawDoors(merchantMinimapState.context, merchantMinimapState.bounds, parent.map_doors || []);
    merchantMapDrawLiveEntities(merchantMinimapState.context, merchantMinimapState.bounds, mapName);
    if (merchantLargeMapState.open) merchantLargeMapDraw(force);
}

function merchantLargeMapEnsure() {
    if (!parent.$ || !parent.document) return false;
    var modal = parent.$("#merchant_large_map");
    if (!modal.length) {
        parent.$("body").append("<div id='merchant_large_map' style='display:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:" + alUiZIndex("dialog") + ";width:860px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);box-sizing:border-box;background:rgba(5,7,10,0.97);border:2px solid #9a9a9a;box-shadow:0 0 18px rgba(0,0,0,0.8);font-family:Pixel,monospace;color:white'><div id='merchant_large_map_header' style='height:30px;line-height:30px;padding:0 8px;background:rgba(50,55,60,0.98);font-size:16px'><span id='merchant_large_map_title'>Map</span><button id='merchant_large_map_close' type='button' style='float:right;margin-top:4px;height:22px'>Close</button></div><div style='height:32px;line-height:32px;padding:0 7px;white-space:nowrap'><select id='merchant_large_map_select' style='max-width:240px'></select><button id='merchant_large_map_zoom_out' type='button' style='width:26px;height:24px;margin-left:8px'>−</button><button id='merchant_large_map_zoom_in' type='button' style='width:26px;height:24px'>+</button><button id='merchant_large_map_reset' type='button' style='height:24px;margin-left:6px'>Reset View</button><button id='merchant_large_map_recenter' type='button' style='display:none;height:24px;margin-left:6px'>Re-center</button><span style='float:right;color:#bdbdbd;font-size:11px'>Drag to pan · Scroll or use +/- to zoom · Exits use ladder icons</span></div><div style='padding:0 7px 7px;overflow:auto'><canvas id='merchant_large_map_canvas' width='820' height='570' style='display:block;width:100%;height:auto;background:#10191e;cursor:grab'></canvas></div></div>");
        merchantLargeMapPopulateMaps();
    }
    merchantLargeMapState.canvas = parent.document.getElementById("merchant_large_map_canvas");
    merchantLargeMapState.context = merchantLargeMapState.canvas && merchantLargeMapState.canvas.getContext("2d");
    if (merchantLargeMapState.canvas) merchantLargeMapState.canvas.style.touchAction = "none";
    merchantLargeMapState.title = parent.$("#merchant_large_map_title");
    merchantLargeMapState.selector = parent.document.getElementById("merchant_large_map_select");
    merchantLargeMapBindUi();
    return !!merchantLargeMapState.context;
}

function merchantLargeMapPopulateMaps() {
    var select = parent.document.getElementById("merchant_large_map_select");
    if (!select || !parent.G || !parent.G.maps) return;
    var currentValue = select.value, names = [];
    for (var mapName in parent.G.maps) names.push(mapName);
    names.sort(function (a, b) { return merchantMapDisplayName(a).localeCompare(merchantMapDisplayName(b)); });
    var snapshots = merchantMapReadTrioPositions(), trioNames = merchantMapTrioNames();
    var positionSignature = trioNames.map(function (name) {
        var saved = snapshots[name];
        return name + ":" + (saved ? [saved.map, saved.updatedAt, saved.ctype].join(",") : "");
    }).join("|");
    var signature = names.join("|") + "||" + positionSignature;
    if (merchantLargeMapState.mapOptionsSignature === signature && select.options.length === names.length) return;
    select.innerHTML = "";
    names.forEach(function (mapName) {
        var option = parent.document.createElement("option");
        option.value = mapName;
        var displayName = merchantMapDisplayName(mapName), indicators = merchantMapTrioMapIndicators(mapName, snapshots);
        option.textContent = (indicators.text ? indicators.text + "  " : "") + displayName + (displayName === mapName ? "" : " (" + mapName + ")");
        if (indicators.title) option.title = "Trio: " + indicators.title;
        select.appendChild(option);
    });
    var desiredValue = currentValue || merchantLargeMapState.map;
    if (desiredValue && parent.G.maps[desiredValue]) select.value = desiredValue;
    merchantLargeMapState.mapOptionsSignature = signature;
}

function merchantLargeMapUpdateFollowButton() {
    var button = parent.document.getElementById("merchant_large_map_recenter");
    if (!button) return;
    button.style.display = "inline-block";
    button.textContent = "⊙ Center";
    button.title = "Center on you";
}

function merchantLargeMapSyncToMinimap() {
    if (!merchantLargeMapState.canvas || !merchantMinimapState.canvas) return;
    merchantLargeMapState.map = parent.current_map;
    merchantLargeMapState.zoom = merchantMinimapState.zoom;
    merchantLargeMapState.panX = merchantMinimapState.panX * merchantLargeMapState.canvas.width / merchantMinimapState.canvas.width;
    merchantLargeMapState.panY = merchantMinimapState.panY * merchantLargeMapState.canvas.height / merchantMinimapState.canvas.height;
    if (merchantLargeMapState.selector) merchantLargeMapState.selector.value = merchantLargeMapState.map;
}

function merchantLargeMapMarkManual() {
    if (merchantLargeMapState.followMinimap) {
        merchantLargeMapState.followMinimap = false;
        merchantLargeMapUpdateFollowButton();
    }
}

function merchantLargeMapRecenter() {
    var mapName = parent.current_map, info = merchantMinimapGeometry(mapName), canvas = merchantLargeMapState.canvas;
    var x = parent.character && parseFloat(parent.character.real_x), y = parent.character && parseFloat(parent.character.real_y);
    merchantLargeMapState.map = mapName;
    merchantLargeMapState.followMinimap = false;
    if (info && canvas && isFinite(x) && isFinite(y)) {
        var zoom = Math.max(0.15, Math.min(12, parseFloat(merchantLargeMapState.zoom) || 1));
        var neutralBounds = merchantMapBuildBounds(info, canvas, { zoom: zoom, panX: 0, panY: 0 });
        merchantLargeMapState.zoom = zoom;
        merchantLargeMapState.panX = -(x - neutralBounds.mapCenterX) * neutralBounds.scaleX;
        merchantLargeMapState.panY = -(y - neutralBounds.mapCenterY) * neutralBounds.scaleY;
        if (merchantLargeMapState.selector) merchantLargeMapState.selector.value = mapName;
    } else {
        merchantLargeMapState.followMinimap = true;
        merchantLargeMapSyncToMinimap();
    }
    merchantLargeMapUpdateFollowButton();
    merchantLargeMapDraw(true);
}

function merchantLargeMapResetView() {
    if (merchantLargeMapState.followMinimap) {
        merchantLargeMapSyncToMinimap();
    } else {
        merchantLargeMapState.zoom = 1;
        merchantLargeMapState.panX = 0;
        merchantLargeMapState.panY = 0;
    }
    merchantLargeMapDraw(true);
}

function merchantLargeMapSetMap(mapName) {
    if (!parent.G || !parent.G.maps || !parent.G.maps[mapName]) return;
    merchantLargeMapMarkManual();
    merchantLargeMapState.map = mapName;
    merchantLargeMapResetView();
}

function merchantLargeMapOpen(mapName) {
    if (!merchantLargeMapEnsure()) return;
    merchantLargeMapPopulateMaps();
    merchantLargeMapState.open = true;
    merchantLargeMapState.followMinimap = true;
    merchantLargeMapState.map = mapName || parent.current_map;
    parent.$("#merchant_large_map").css("display", "block");
    merchantLargeMapSyncToMinimap();
    merchantLargeMapUpdateFollowButton();
    merchantLargeMapDraw(true);
}

function merchantLargeMapClose() {
    merchantLargeMapState.open = false;
    merchantLargeMapState.dragging = null;
    merchantLargeMapState.windowDragging = null;
    if (parent.$) parent.$("#merchant_large_map").css("display", "none");
}

function merchantLargeMapPlayerPoint() {
    var canvas = merchantLargeMapState.canvas, bounds = merchantLargeMapState.bounds;
    var mapName = merchantLargeMapState.map || parent.current_map;
    if (!canvas || !bounds || !parent.character || mapName !== parent.current_map) return null;
    if (parent.character.map && parent.character.map !== mapName) return null;
    var x = parseFloat(parent.character.real_x), y = parseFloat(parent.character.real_y);
    if (!isFinite(x) || !isFinite(y)) return null;
    return merchantMapPoint(bounds, x, y);
}

function merchantLargeMapZoom(factor, event) {
    merchantLargeMapMarkManual();
    var info = merchantMinimapGeometry(merchantLargeMapState.map || parent.current_map);
    if (!info || !merchantLargeMapState.canvas) return;
    var point = merchantLargeMapPlayerPoint();
    if (!point) point = event ? merchantCanvasPoint(merchantLargeMapState.canvas, event) : { x: merchantLargeMapState.canvas.width / 2, y: merchantLargeMapState.canvas.height / 2 };
    merchantMapZoom(merchantLargeMapState, info, merchantLargeMapState.canvas, factor, point.x, point.y);
    merchantLargeMapDraw(true);
}

function merchantLargeMapDraw(force) {
    if (!merchantLargeMapState.open || !merchantLargeMapState.canvas || !merchantLargeMapState.context) return;
    var timestamp = now();
    if (!force && timestamp - merchantLargeMapLastDrawAt < MERCHANT_MAP_DRAW_INTERVAL_MS) return;
    merchantLargeMapLastDrawAt = timestamp;
    if (merchantLargeMapState.followMinimap) merchantLargeMapSyncToMinimap();
    merchantLargeMapPopulateMaps();
    var mapName = merchantLargeMapState.map || parent.current_map, info = merchantMinimapGeometry(mapName);
    if (!info) return;
    merchantLargeMapState.bounds = merchantMapBuildBounds(info, merchantLargeMapState.canvas, merchantLargeMapState);
    merchantLargeMapState.title.text(merchantMapDisplayName(mapName));
    merchantLargeMapUpdateFollowButton();
    merchantMapDrawBackground(info, merchantLargeMapState.canvas, merchantLargeMapState.context, merchantLargeMapState.bounds, merchantLargeMapState);
    merchantMapDrawDoors(merchantLargeMapState.context, merchantLargeMapState.bounds, parent.G.maps[mapName] && parent.G.maps[mapName].doors || []);
    merchantMapDrawLiveEntities(merchantLargeMapState.context, merchantLargeMapState.bounds, mapName);
}

function merchantMinimapBindUi() {
    if (merchantMinimapState.uiBound) return;
    merchantMinimapState.uiBound = true;
    var doc = parent.document, header = doc.getElementById("merchant_minimap_header"), canvas = doc.getElementById("merchant_minimap_canvas"), resizeHandle = doc.getElementById("merchant_minimap_resize");
    header.addEventListener("mousedown", function (event) {
        if (event.button !== 0 || event.target.tagName === "BUTTON") return;
        var panel = doc.getElementById("merchant_minimap");
        merchantMinimapState.dragging = { x: event.clientX, y: event.clientY, left: panel.offsetLeft, top: panel.offsetTop };
        event.preventDefault();
    });
    if (resizeHandle) {
        resizeHandle.addEventListener("mousedown", function (event) {
            if (event.button !== 0) return;
            merchantMinimapState.resizing = { x: event.clientX, y: event.clientY, w: merchantMinimapState.canvas.width, h: merchantMinimapState.canvas.height };
            event.preventDefault();
            event.stopPropagation();
        });
    }
    canvas.addEventListener("mousedown", function (event) {
        if (event.button !== 0) return;
        merchantMinimapState.panDragging = { x: event.clientX, y: event.clientY, panX: merchantMinimapState.panX, panY: merchantMinimapState.panY };
        canvas.style.cursor = "grabbing";
        event.preventDefault();
    });
    canvas.addEventListener("wheel", function (event) { event.preventDefault(); merchantMinimapZoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event); }, { passive: false });
    doc.getElementById("merchant_minimap_zoom_in").addEventListener("click", function () { merchantMinimapZoom(1.25); });
    doc.getElementById("merchant_minimap_zoom_out").addEventListener("click", function () { merchantMinimapZoom(1 / 1.25); });
    doc.getElementById("merchant_minimap_recenter").addEventListener("click", merchantMinimapRecenter);
    doc.getElementById("merchant_minimap_open").addEventListener("click", function () { merchantLargeMapOpen(parent.current_map); });
    merchantMinimapState.uiDocument = doc;
    merchantMinimapState.documentMouseMove = function (event) {
        if (merchantMinimapState.resizing) {
            var r = merchantMinimapState.resizing;
            merchantMinimapApplySize(r.w + (event.clientX - r.x), r.h + (event.clientY - r.y));
            return;
        }
        if (merchantMinimapState.panDragging) {
            var d = merchantMinimapState.panDragging;
            merchantMinimapState.panX = d.panX + event.clientX - d.x;
            merchantMinimapState.panY = d.panY + event.clientY - d.y;
            merchantMinimapDraw(true);
            return;
        }
        if (!merchantMinimapState.dragging) return;
        merchantMinimapSetPosition(merchantMinimapState.dragging.left + event.clientX - merchantMinimapState.dragging.x, merchantMinimapState.dragging.top + event.clientY - merchantMinimapState.dragging.y, false);
    };
    merchantMinimapState.documentMouseUp = function () {
        if (merchantMinimapState.resizing) {
            merchantMinimapSaveSize(merchantMinimapState.canvas.width, merchantMinimapState.canvas.height);
            merchantMinimapState.resizing = null;
            return;
        }
        if (merchantMinimapState.panDragging) {
            merchantMinimapState.panDragging = null;
            if (canvas) canvas.style.cursor = "grab";
            return;
        }
        if (!merchantMinimapState.dragging) return;
        var panel = doc.getElementById("merchant_minimap");
        merchantMinimapSetPosition(panel.offsetLeft, panel.offsetTop, true);
        merchantMinimapState.dragging = null;
    };
    doc.addEventListener("mousemove", merchantMinimapState.documentMouseMove);
    doc.addEventListener("mouseup", merchantMinimapState.documentMouseUp);
}

function merchantLargeMapBindUi() {
    if (merchantLargeMapState.uiBound) return;
    merchantLargeMapState.uiBound = true;
    var doc = parent.document, modal = doc.getElementById("merchant_large_map"), header = doc.getElementById("merchant_large_map_header"), canvas = doc.getElementById("merchant_large_map_canvas");
    doc.getElementById("merchant_large_map_close").addEventListener("click", merchantLargeMapClose);
    doc.getElementById("merchant_large_map_select").addEventListener("change", function (event) { merchantLargeMapSetMap(event.target.value); });
    doc.getElementById("merchant_large_map_zoom_in").addEventListener("click", function () { merchantLargeMapZoom(1.25); });
    doc.getElementById("merchant_large_map_zoom_out").addEventListener("click", function () { merchantLargeMapZoom(1 / 1.25); });
    doc.getElementById("merchant_large_map_reset").addEventListener("click", merchantLargeMapResetView);
    doc.getElementById("merchant_large_map_recenter").addEventListener("click", merchantLargeMapRecenter);
    header.style.cursor = "move";
    header.addEventListener("pointerdown", function (event) {
        var target = event.target;
        if (event.button !== undefined && event.button !== 0 || target && (target.tagName === "BUTTON" || target.closest && target.closest("button"))) return;
        var rect = modal.getBoundingClientRect();
        merchantLargeMapState.windowDragging = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, pointerId: event.pointerId };
        modal.style.transform = "none";
        modal.style.left = rect.left + "px";
        modal.style.top = rect.top + "px";
        if (header.setPointerCapture && event.pointerId !== undefined) {
            try { header.setPointerCapture(event.pointerId); } catch (_) { }
        }
        event.preventDefault();
    });
    header.addEventListener("pointermove", function (event) {
        var drag = merchantLargeMapState.windowDragging;
        if (!drag || drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        modal.style.left = drag.left + event.clientX - drag.x + "px";
        modal.style.top = drag.top + event.clientY - drag.y + "px";
        event.preventDefault();
    });
    var largeMapWindowDragEnd = function (event) {
        var drag = merchantLargeMapState.windowDragging;
        if (!drag || event && drag.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        merchantLargeMapState.windowDragging = null;
    };
    header.addEventListener("pointerup", largeMapWindowDragEnd);
    header.addEventListener("pointercancel", largeMapWindowDragEnd);
    header.addEventListener("lostpointercapture", largeMapWindowDragEnd);
    canvas.addEventListener("wheel", function (event) { event.preventDefault(); merchantLargeMapZoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event); }, { passive: false });
    canvas.addEventListener("pointerdown", function (event) {
        if (event.button !== undefined && event.button !== 0) return;
        var point = merchantCanvasPoint(canvas, event);
        merchantLargeMapState.dragging = { x: point.x, y: point.y, panX: merchantLargeMapState.panX, panY: merchantLargeMapState.panY, moved: false, pointerId: event.pointerId };
        if (canvas.setPointerCapture && event.pointerId !== undefined) {
            try { canvas.setPointerCapture(event.pointerId); } catch (_) { }
        }
        canvas.style.cursor = "grabbing";
        event.preventDefault();
    });
    canvas.addEventListener("pointermove", function (event) {
        var drag = merchantLargeMapState.dragging;
        if (!drag || drag.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        var point = merchantCanvasPoint(canvas, event), dx = point.x - drag.x, dy = point.y - drag.y;
        if (!drag.moved && (dx || dy)) {
            drag.moved = true;
            merchantLargeMapMarkManual();
        }
        merchantLargeMapState.panX = drag.panX + dx;
        merchantLargeMapState.panY = drag.panY + dy;
        merchantLargeMapDraw(true);
        event.preventDefault();
    });
    var largeMapPanEnd = function (event) {
        var drag = merchantLargeMapState.dragging;
        if (!drag || event && drag.pointerId !== undefined && event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        merchantLargeMapState.dragging = null;
        canvas.style.cursor = "grab";
    };
    canvas.addEventListener("pointerup", largeMapPanEnd);
    canvas.addEventListener("pointercancel", largeMapPanEnd);
    canvas.addEventListener("lostpointercapture", largeMapPanEnd);
}

var merchantMinimapDrawHook = function () {
    try { merchantMinimapDraw(); } catch (error) { console.log("Merchant minimap error: " + error); }
};

function merchantMinimapCleanupUi() {

    if (merchantMinimapState.uiDocument) {
        if (merchantMinimapState.documentMouseMove) merchantMinimapState.uiDocument.removeEventListener("mousemove", merchantMinimapState.documentMouseMove);
        if (merchantMinimapState.documentMouseUp) merchantMinimapState.uiDocument.removeEventListener("mouseup", merchantMinimapState.documentMouseUp);
    }
    if (merchantLargeMapState.uiDocument) {
        if (merchantLargeMapState.documentMouseMove) merchantLargeMapState.uiDocument.removeEventListener("mousemove", merchantLargeMapState.documentMouseMove);
        if (merchantLargeMapState.documentMouseUp) merchantLargeMapState.uiDocument.removeEventListener("mouseup", merchantLargeMapState.documentMouseUp);
    }
    merchantMinimapState.uiDocument = null;
    merchantMinimapState.documentMouseMove = null;
    merchantMinimapState.documentMouseUp = null;
    merchantMinimapState.uiBound = false;
    merchantLargeMapState.uiDocument = null;
    merchantLargeMapState.documentMouseMove = null;
    merchantLargeMapState.documentMouseUp = null;
    merchantLargeMapState.uiBound = false;
}

var merchantMinimapDestroyHook = function () {
    merchantMinimapCleanupUi();
    try { parent.$("#merchant_minimap").remove(); } catch (error) { }
    try { parent.$("#merchant_large_map").remove(); } catch (error) { }
    try { parent.$("#merchant_minimap_toggle_button, .codebuttonmerchant_minimap_toggle").remove(); } catch (error) { }
    if (typeof buttons !== "undefined" && buttons) delete buttons.merchant_minimap_toggle;
    merchantMinimapState.dragging = null;
    merchantMinimapState.panDragging = null;
    merchantMinimapState.resizing = null;
    merchantLargeMapState.dragging = null;
    merchantLargeMapState.windowDragging = null;
    merchantMinimapLastDrawAt = 0;
    merchantLargeMapLastDrawAt = 0;
};

function merchantMinimapInstallHooks() {
    var previousOnDraw = typeof on_draw === "function" && on_draw !== merchantMinimapDrawHook ? on_draw : null;
    var previousOnDestroy = typeof on_destroy === "function" && on_destroy !== merchantMinimapDestroyHook ? on_destroy : null;

    on_draw = function () {
        if (previousOnDraw) {
            try { previousOnDraw(); } catch (error) { console.log("Merchant module draw error: " + error); }
        }
        merchantMinimapDrawHook();
    };

    on_destroy = function () {
        if (previousOnDestroy) {
            try { previousOnDestroy(); } catch (error) { console.log("Merchant module destroy error: " + error); }
        }
        merchantMinimapDestroyHook();
    };
}

merchantTimeout(function () {
    merchantMinimapInstallHooks();
    merchantMinimapInstallButton();
}, 0);
