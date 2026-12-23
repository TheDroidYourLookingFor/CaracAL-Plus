function formatDuration(ms) {
    var sec = Math.floor(ms / 1000);
    if (sec < 60) return sec + "s";
    var min = Math.floor(sec / 60);
    if (min < 60) return min + "m " + (sec % 60) + "s";
    var hrs = Math.floor(min / 60);
    return hrs + "h " + (min % 60) + "m";
}

function formatBigNum(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
    if (n >= 1000) return (n / 1000).toFixed(1) + "K";
    return String(n);
}

var trioOptionsPanel = null;

var trioServerPanel = null;

var trioHuntPanel = null;

var trioHuntSubPanel = null;

function escapeTrioHtml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}

var TRIO_METRICS_UI = TRIO_RUNTIME_HEADLESS && parent.parent &&
    (parent.parent.jQuery || parent.parent.$) ? parent.parent : parent;

function trioDashboardNativeSelection(selector, ui) {
    ui = ui || (TRIO_RUNTIME_HEADLESS && TRIO_METRICS_UI ? TRIO_METRICS_UI : parent);
    var doc = ui && ui.document ? ui.document : parent.document;
    var nodes = [];

    if (typeof selector === "string") {
        try { nodes = Array.prototype.slice.call(doc.querySelectorAll(selector)); } catch (_) { }
    } else if (selector && selector.nodeType) {
        nodes = [selector];
    } else if (selector && typeof selector.length === "number") {
        for (var i = 0; i < selector.length; i++) {
            if (selector[i] && selector[i].nodeType) nodes.push(selector[i]);
        }
    }

    var selection = { length: nodes.length };
    nodes.forEach(function (node, index) { selection[index] = node; });

    function styleName(name) {
        return String(name).replace(/-([a-z])/g, function (_, letter) { return letter.toUpperCase(); });
    }

    function eventType(name) {
        return String(name || "").split(".")[0];
    }

    selection.each = function (handler) {
        nodes.forEach(function (node, index) { handler.call(node, index, node); });
        return selection;
    };

    selection.remove = function () {
        nodes.forEach(function (node) {
            if (node.parentNode) node.parentNode.removeChild(node);
        });
        return selection;
    };

    selection.val = function (value) {
        if (!arguments.length) return nodes[0] ? nodes[0].value : undefined;
        nodes.forEach(function (node) { node.value = value; });
        return selection;
    };

    selection.prop = function (name, value) {
        if (!arguments.length || arguments.length === 1) {
            return nodes[0] ? nodes[0][name] : undefined;
        }
        nodes.forEach(function (node) { node[name] = value; });
        return selection;
    };

    selection.attr = function (name, value) {
        if (!arguments.length || arguments.length === 1) {
            return nodes[0] ? nodes[0].getAttribute(name) : undefined;
        }
        nodes.forEach(function (node) {
            if (value === null || typeof value === "undefined") node.removeAttribute(name);
            else node.setAttribute(name, value);
        });
        return selection;
    };

    selection.css = function (name, value) {
        if (typeof name === "string" && arguments.length === 1) {
            return nodes[0] ? nodes[0].style[styleName(name)] : undefined;
        }
        var styles = typeof name === "object" ? name : { [name]: value };
        nodes.forEach(function (node) {
            Object.keys(styles).forEach(function (key) {
                node.style[styleName(key)] = styles[key];
            });
        });
        return selection;
    };

    selection.text = function (value) {
        if (!arguments.length) return nodes[0] ? nodes[0].textContent : undefined;
        nodes.forEach(function (node) { node.textContent = value; });
        return selection;
    };

    selection.html = function (value) {
        if (!arguments.length) return nodes[0] ? nodes[0].innerHTML : undefined;
        nodes.forEach(function (node) { node.innerHTML = value; });
        return selection;
    };

    selection.append = function (content) {
        nodes.forEach(function (node) {
            if (typeof content === "string") {
                node.insertAdjacentHTML("beforeend", content);
            } else if (content && content.nodeType) {
                node.appendChild(content.cloneNode(true));
            } else if (content && typeof content.length === "number") {
                for (var i = 0; i < content.length; i++) {
                    if (content[i] && content[i].nodeType) node.appendChild(content[i].cloneNode(true));
                }
            }
        });
        return selection;
    };

    selection.on = function (name, handler) {
        if (typeof handler !== "function") return selection;
        var type = eventType(name);
        nodes.forEach(function (node) {
            var registry = node.__trioDashboardNativeEvents || (node.__trioDashboardNativeEvents = []);
            node.addEventListener(type, handler);
            registry.push({ name: String(name), type: type, handler: handler });
        });
        return selection;
    };

    selection.off = function (name) {
        var requested = String(name || "");
        var type = eventType(requested);
        nodes.forEach(function (node) {
            var registry = node.__trioDashboardNativeEvents || [];
            var keep = [];
            registry.forEach(function (record) {
                var matchesType = !type || record.type === type;
                var matchesName = requested.indexOf(".") === -1 || record.name === requested;
                if (matchesType && matchesName) node.removeEventListener(record.type, record.handler);
                else keep.push(record);
            });
            node.__trioDashboardNativeEvents = keep;
        });
        return selection;
    };

    selection.draggable = function (options) {
        options = options || {};
        var handleSelector = options.handle || null;
        nodes.forEach(function (node) {
            if (!node || !node.addEventListener) return;
            if (typeof node.__trioDashboardDragCleanup === "function") node.__trioDashboardDragCleanup();

            var doc = node.ownerDocument || ui.document || parent.document;
            var view = doc.defaultView || ui;
            var pointerEvents = !!(view && view.PointerEvent);
            var downEvent = pointerEvents ? "pointerdown" : "mousedown";
            var moveEvent = pointerEvents ? "pointermove" : "mousemove";
            var upEvents = pointerEvents ? ["pointerup", "pointercancel"] : ["mouseup"];
            var drag = null;

            function stopDrag(event) {
                if (!drag) return;
                if (pointerEvents && event && event.pointerId !== drag.pointerId) return;
                doc.removeEventListener(moveEvent, move);
                upEvents.forEach(function (type) { doc.removeEventListener(type, stopDrag); });
                drag = null;
            }

            function move(event) {
                if (!drag || (pointerEvents && event.pointerId !== drag.pointerId)) return;
                var viewportWidth = Math.max(0, Number(view && view.innerWidth) || doc.documentElement.clientWidth || 0);
                var viewportHeight = Math.max(0, Number(view && view.innerHeight) || doc.documentElement.clientHeight || 0);
                var maxLeft = Math.max(0, viewportWidth - node.offsetWidth);
                var maxTop = Math.max(0, viewportHeight - node.offsetHeight);
                var left = Math.max(0, Math.min(maxLeft, drag.left + event.clientX - drag.x));
                var top = Math.max(0, Math.min(maxTop, drag.top + event.clientY - drag.y));
                node.style.left = left + "px";
                node.style.top = top + "px";
                node.style.right = "auto";
                node.style.bottom = "auto";
            }

            function start(event) {
                if (event.button !== undefined && event.button !== 0) return;
                var target = event.target;
                var handle = null;
                if (handleSelector) {
                    try { handle = target && target.closest ? target.closest(handleSelector) : null; } catch (_) { }
                    if (!handle || !node.contains(handle)) return;
                } else if (target !== node && !node.contains(target)) {
                    return;
                }
                if (target && target.closest && target.closest("button,a,input,select,textarea,[contenteditable='true']")) return;

                var rect = node.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                drag = {
                    x: event.clientX,
                    y: event.clientY,
                    left: rect.left,
                    top: rect.top,
                    pointerId: event.pointerId
                };
                node.style.left = rect.left + "px";
                node.style.top = rect.top + "px";
                node.style.right = "auto";
                node.style.bottom = "auto";
                doc.addEventListener(moveEvent, move);
                upEvents.forEach(function (type) { doc.addEventListener(type, stopDrag); });
                if (event.preventDefault) event.preventDefault();
            }

            node.addEventListener(downEvent, start);
            node.__trioDashboardDragCleanup = function () {
                stopDrag();
                node.removeEventListener(downEvent, start);
                delete node.__trioDashboardDragCleanup;
            };
        });
        return selection;
    };

    selection.find = function (subselector) {
        var found = [];
        nodes.forEach(function (node) {
            try { found = found.concat(Array.prototype.slice.call(node.querySelectorAll(subselector))); } catch (_) { }
        });
        return trioDashboardNativeSelection(found, ui);
    };

    selection.show = function () {
        nodes.forEach(function (node) { node.style.display = ""; });
        return selection;
    };

    selection.hide = function () {
        nodes.forEach(function (node) { node.style.display = "none"; });
        return selection;
    };

    return selection;
}

function removeTrioDashboardNodes(selector) {
    var ui = TRIO_RUNTIME_HEADLESS && TRIO_METRICS_UI ? TRIO_METRICS_UI : parent;
    var doc = ui && ui.document ? ui.document : parent.document;
    var nodes = [];
    try { nodes = Array.prototype.slice.call(doc.querySelectorAll(selector)); } catch (_) { }
    nodes.forEach(function (node) {
        if (node.parentNode) node.parentNode.removeChild(node);
    });
}
