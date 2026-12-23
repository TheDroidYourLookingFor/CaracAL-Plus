function merchantFormatNumber(value) {
    value = Math.round(value || 0);
    if (Math.abs(value) >= 1000000) return (value / 1000000).toFixed(1) + "M";
    if (Math.abs(value) >= 1000) return (value / 1000).toFixed(1) + "K";
    return value.toLocaleString();
}

function merchantEscape(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

function merchantV3Id(value) { return String(value).replace(/[^a-z0-9]/gi, "_"); }

var merchantV3WindowPositions = typeof merchantV3WindowPositions === "object" && merchantV3WindowPositions ? merchantV3WindowPositions : {};

try {
    var savedMerchantV3Positions = typeof get === "function" ? get(MERCHANT_V3_WINDOW_POSITIONS_KEY) : null;
    if (savedMerchantV3Positions && typeof savedMerchantV3Positions === "object") {
        merchantV3WindowPositions = savedMerchantV3Positions.positions || savedMerchantV3Positions;
    }
} catch (_) { }

function merchantV3WindowViewport() {
    var win = typeof parent !== "undefined" && parent.window ? parent.window : null;
    var doc = typeof parent !== "undefined" && parent.document ? parent.document : null;
    var width = win && Number(win.innerWidth);
    var height = win && Number(win.innerHeight);
    if (!Number.isFinite(width) && doc && doc.documentElement) width = Number(doc.documentElement.clientWidth);
    if (!Number.isFinite(height) && doc && doc.documentElement) height = Number(doc.documentElement.clientHeight);
    return { width: Math.max(320, Number.isFinite(width) ? width : 1280), height: Math.max(240, Number.isFinite(height) ? height : 720) };
}

function merchantV3ClampWindowPosition(panel, left, top) {
    var viewport = merchantV3WindowViewport();
    var element = panel && panel[0];
    var width = element && Number(element.offsetWidth);
    var height = element && Number(element.offsetHeight);
    if (!Number.isFinite(width) || width <= 0) width = parseFloat(panel.css("width")) || Math.min(860, viewport.width - 24);
    if (!Number.isFinite(height) || height <= 0) height = parseFloat(panel.css("height")) || Math.min(640, viewport.height - 24);
    var maxLeft = Math.max(0, viewport.width - Math.min(width, viewport.width));
    var maxTop = Math.max(0, viewport.height - Math.min(height, viewport.height));
    left = Number(left); top = Number(top);
    if (!Number.isFinite(left)) left = 12;
    if (!Number.isFinite(top)) top = 40;
    return {
        left: Math.round(Math.max(0, Math.min(maxLeft, left))),
        top: Math.round(Math.max(0, Math.min(maxTop, top)))
    };
}

function merchantV3NormalizeWindowPosition(panel) {
    if (!panel || !panel.length) return null;
    var viewport = merchantV3WindowViewport();
    var left = parseFloat(panel.css("left"));
    var top = parseFloat(panel.css("top"));
    if (!Number.isFinite(left)) left = Math.max(12, (viewport.width - (panel[0].offsetWidth || 560)) / 2);
    if (!Number.isFinite(top)) top = Math.max(12, (viewport.height - (panel[0].offsetHeight || 420)) / 2);
    var position = merchantV3ClampWindowPosition(panel, left, top);
    panel.css({ left: position.left + "px", top: position.top + "px", right: "auto", transform: "none" });
    return position;
}

function merchantV3SaveWindowPosition(id, panel, position) {
    var left = position && Number(position.left);
    var top = position && Number(position.top);
    if (!Number.isFinite(left)) left = parseFloat(panel.css("left"));
    if (!Number.isFinite(top)) top = parseFloat(panel.css("top"));
    var clamped = merchantV3ClampWindowPosition(panel, left, top);
    panel.css({ left: clamped.left + "px", top: clamped.top + "px", right: "auto", transform: "none" });
    merchantV3WindowPositions[id] = clamped;
    try { set(MERCHANT_V3_WINDOW_POSITIONS_KEY, { version: 1, updatedAt: Date.now(), positions: merchantV3WindowPositions }); } catch (_) { }
}

function merchantV3EnablePersistentDrag(panel, handle, id) {
    panel.css("transform", "none");
    var saved = merchantV3WindowPositions[id];
    if (saved && Number.isFinite(Number(saved.left)) && Number.isFinite(Number(saved.top))) {
        var clamped = merchantV3ClampWindowPosition(panel, saved.left, saved.top);
        panel.css({ left: clamped.left + "px", top: clamped.top + "px", right: "auto" });
    } else {
        merchantV3NormalizeWindowPosition(panel);
    }
    try {
        panel.draggable({
            handle: handle,
            containment: "window",
            stop: function (_event, ui) { merchantV3SaveWindowPosition(id, panel, ui && ui.position); }
        });
    } catch (_) { }
}

function merchantV3ItemLabel(name) {
    var def = G.items[name] || {};
    var label = def.name || String(name).replace(/[_-]+/g, " ").replace(/\b\w/g, function (letter) { return letter.toUpperCase(); });
    var scrollMatch = /^(cscroll|scroll)(\d+)$/.exec(String(name));
    if (scrollMatch && (!def.name || def.name === name || def.name === "Scroll" || def.name === "Compound Scroll")) {
        label = (scrollMatch[1] === "cscroll" ? "Compound Scroll " : "Upgrade Scroll ") + scrollMatch[2];
    }
    return label;
}

function merchantV3ItemCompare(a, b) {
    return merchantV3ItemLabel(a).localeCompare(merchantV3ItemLabel(b)) || String(a).localeCompare(String(b));
}

/**
 * Shared clipboard hand-off box, used by the Loot window (prefix "m3_loot") and the Configuration window (prefix "m3_config").
 * Elements: #<prefix>_status, #<prefix>_io_box, #<prefix>_io_label, #<prefix>_io_text, #<prefix>_io_go, #<prefix>_io_cancel.
 */
function merchantV3IoStatus(prefix, message, ok) {
    parent.$("#" + prefix + "_status").css("color", ok === false ? "#ff8a8a" : "#66dd66").text(message || "").toggle(!!message);
}

function merchantV3ShowIoBox(prefix, mode, text, what) {
    var area = parent.$("#" + prefix + "_io_text");
    parent.$("#" + prefix + "_io_box").attr("data-mode", mode).show();
    if (mode === "export") {
        parent.$("#" + prefix + "_io_label").text("Automatic copy was blocked by the browser. Select all of the text below and copy it:");
        area.prop("readonly", true).val(text || "");
        parent.$("#" + prefix + "_io_go").text("COPY");
    } else {
        parent.$("#" + prefix + "_io_label").text("Paste the exported " + what + " below, then press LOAD SETTINGS:");
        area.prop("readonly", false).val("");
        parent.$("#" + prefix + "_io_go").text("LOAD SETTINGS");
    }
    area.trigger("focus");
    if (mode === "export" && area[0]) area[0].select();
}

function merchantV3HideIoBox(prefix) {
    parent.$("#" + prefix + "_io_box").hide();
}

function merchantV3BindIoBox(prefix, importText) {
    parent.$("#" + prefix + "_io_cancel").on("click", function () {
        merchantV3HideIoBox(prefix);
        merchantV3IoStatus(prefix, "");
    });
    parent.$("#" + prefix + "_io_go").on("click", function () {
        var text = parent.$("#" + prefix + "_io_text").val();
        if (parent.$("#" + prefix + "_io_box").attr("data-mode") === "export") {
            merchantV3CopyText(text).then(function () {
                merchantV3HideIoBox(prefix);
                merchantV3IoStatus(prefix, "Copied to the clipboard.", true);
            }, function () {
                merchantV3IoStatus(prefix, "Still blocked - select the text and copy it manually.", false);
                var area = parent.$("#" + prefix + "_io_text")[0];
                if (area) { area.focus(); area.select(); }
            });
        } else importText(text);
    });
}

function merchantV3IoBoxHtml(prefix) {
    return "<div id='" + prefix + "_io_box' data-mode='import' style='display:none;padding:8px 12px;border-top:1px solid #343752;background:#0d0d1a;flex-shrink:0'>" +
        "<div id='" + prefix + "_io_label' style='color:#9a9db3;font-size:10px;margin-bottom:4px'></div>" +
        "<textarea id='" + prefix + "_io_text' spellcheck='false' style='width:100%;height:96px;box-sizing:border-box;background:#17182a;color:#f0f1fa;border:1px solid #444861;border-radius:4px;padding:6px;font:10px Courier New,monospace;resize:vertical'></textarea>" +
        "<div style='display:flex;gap:8px;margin-top:6px'>" +
        "<button class='m3-button' id='" + prefix + "_io_go' style='background:#173d46;color:#8ef1ff;border:1px solid #51d2e1;border-radius:4px;padding:5px 10px;cursor:pointer;font:600 10px Courier New,monospace'></button>" +
        "<button class='m3-button' id='" + prefix + "_io_cancel' style='background:#17182a;color:#d7d9e8;border:1px solid #555b73;border-radius:4px;padding:5px 10px;cursor:pointer;font:600 10px Courier New,monospace'>CANCEL</button>" +
        "</div></div>";
}

function merchantV3CopyText(text) {
    return new Promise(function (resolve, reject) {
        function legacyCopy() {
            try {
                var doc = parent.document;
                var area = doc.createElement("textarea");
                area.value = text;
                area.setAttribute("readonly", "");
                area.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
                doc.body.appendChild(area);
                area.focus();
                area.select();
                area.setSelectionRange(0, text.length);
                var ok = doc.execCommand("copy");
                doc.body.removeChild(area);
                if (ok) resolve(); else reject(new Error("copy command was refused"));
            } catch (error) { reject(error); }
        }
        var nav = parent.navigator;
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
            try { nav.clipboard.writeText(text).then(resolve, legacyCopy); }
            catch (_) { legacyCopy(); }
        } else legacyCopy();
    });
}

function merchantV3ReadClipboardText() {
    var nav = parent.navigator;
    if (!nav || !nav.clipboard || typeof nav.clipboard.readText !== "function") {
        return Promise.reject(new Error("clipboard read is not available"));
    }
    try { return nav.clipboard.readText(); }
    catch (error) { return Promise.reject(error); }
}

function merchantFormatDuration(milliseconds) {
    var seconds = Math.max(0, Math.floor(milliseconds / 1000));
    if (seconds < 60) return seconds + "s";
    var minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + "m " + (seconds % 60) + "s";
    return Math.floor(minutes / 60) + "h " + (minutes % 60) + "m";
}
