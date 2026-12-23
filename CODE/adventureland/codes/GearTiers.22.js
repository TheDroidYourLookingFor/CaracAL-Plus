var GEAR_TIER_SLOTS = [
    "earring1", "helmet", "earring2", "amulet",
    "mainhand", "chest", "offhand", "cape",
    "ring1", "pants", "ring2", "orb",
    "belt", "shoes", "gloves", "elixir"
];

var GEAR_TIER_SLOT_INDEX = {};
for (var gearTierSlotIndex = 0; gearTierSlotIndex < GEAR_TIER_SLOTS.length; gearTierSlotIndex++) {
    GEAR_TIER_SLOT_INDEX[GEAR_TIER_SLOTS[gearTierSlotIndex]] = gearTierSlotIndex;
}

function gearTierItem(name, level) {
    var item = { name: name };
    if (level !== undefined && level !== null) item.level = level;
    return item;
}

var GEAR_TIERS = {
    mage: [
        [

            gearTierItem("intearring", 1), gearTierItem("helmet", 6), gearTierItem("intearring", 1), gearTierItem("intamulet", 2),
            gearTierItem("firestaff", 5), gearTierItem("coat", 6), gearTierItem("wbook0", 2), gearTierItem("cape", 4),
            gearTierItem("intring", 2), gearTierItem("pants", 6), gearTierItem("intring", 2), gearTierItem("orbg", 1),
            gearTierItem("intbelt", 1), gearTierItem("shoes", 6), gearTierItem("gloves", 6), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 3), gearTierItem("mmhat", 7), gearTierItem("cearring", 3), gearTierItem("intamulet", 4),
            gearTierItem("firestaff", 9), gearTierItem("coat", 9), gearTierItem("wbook0", 4), gearTierItem("ecape", 7),
            gearTierItem("cring", 3), gearTierItem("pants", 9), gearTierItem("cring", 3), gearTierItem("jacko", 3),
            gearTierItem("intbelt", 4), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 5), gearTierItem("mmhat", 9), gearTierItem("cearring", 5), gearTierItem("intamulet", 5),
            gearTierItem("sparkstaff", 9), gearTierItem("tshirt9", 6), gearTierItem("wbook1", 0), gearTierItem("ecape", 9),
            gearTierItem("zapper", 1), gearTierItem("starkillers", 8), gearTierItem("cring", 5), gearTierItem("jacko", 5),
            gearTierItem("intbelt", 5), gearTierItem("wingedboots", 10), gearTierItem("supermittens", 8), gearTierItem("elixirvit0")
        ]
    ],

    paladin: [
        [

            gearTierItem("strearring", 1), gearTierItem("helmet", 6), gearTierItem("strearring", 1), gearTierItem("stramulet", 2),
            gearTierItem("mace", 7), gearTierItem("coat", 6), gearTierItem("wshield", 6), gearTierItem("cape", 4),
            gearTierItem("strring", 2), gearTierItem("pants", 6), gearTierItem("strring", 2), gearTierItem("orbg", 1),
            gearTierItem("strbelt", 1), gearTierItem("shoes", 6), gearTierItem("gloves", 6), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 3), gearTierItem("fury", 4), gearTierItem("cearring", 3), gearTierItem("northstar", 0),
            gearTierItem("maceofthedead", 8), gearTierItem("cdragon", 0), gearTierItem("exoarm", 0), gearTierItem("ecape", 7),
            gearTierItem("cring", 3), gearTierItem("pants", 9), gearTierItem("suckerpunch", 0), gearTierItem("orbofstr", 3),
            gearTierItem("strbelt", 4), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 5), gearTierItem("fury", 8), gearTierItem("cearring", 5), gearTierItem("mpxamulet", 1),
            gearTierItem("vhammer", 8), gearTierItem("tshirt9", 8), gearTierItem("exoarm", 2), gearTierItem("ecape", 9),
            gearTierItem("suckerpunch", 2), gearTierItem("pants", 10), gearTierItem("suckerpunch", 2), gearTierItem("orbofstr", 5),
            gearTierItem("strbelt", 5), gearTierItem("wingedboots", 10), gearTierItem("mpxgloves", 6), gearTierItem("elixirvit0")
        ]
    ],

    priest: [
        [

            gearTierItem("intearring", 1), gearTierItem("wcap", 5), gearTierItem("intearring", 1), gearTierItem("intamulet", 2),
            gearTierItem("firestaff", 5), gearTierItem("wattire", 5), gearTierItem("wshield", 5), gearTierItem("cape", 4),
            gearTierItem("intring", 2), gearTierItem("wbreeches", 5), gearTierItem("intring", 2), gearTierItem("orbg", 1),
            gearTierItem("intbelt", 1), gearTierItem("wshoes", 5), gearTierItem("wgloves", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 3), gearTierItem("hhelmet", 6), gearTierItem("cearring", 1), gearTierItem("intamulet", 4),
            gearTierItem("lmace", 6), gearTierItem("harmor", 6), gearTierItem("mshield", 6), gearTierItem("gcape", 7),
            gearTierItem("cring", 3), gearTierItem("starkillers", 5), gearTierItem("cring", 3), gearTierItem("rabbitsfoot", 1),
            gearTierItem("intbelt", 4), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 5), gearTierItem("xhelmet", 8), gearTierItem("cearring", 5), gearTierItem("mpxamulet", 1),
            gearTierItem("lmace", 9), gearTierItem("vattire", 8), gearTierItem("mshield", 9), gearTierItem("bcape", 8),
            gearTierItem("zapper", 1), gearTierItem("starkillers", 8), gearTierItem("zapper", 1), gearTierItem("rabbitsfoot", 3),
            gearTierItem("mpxbelt", 2), gearTierItem("wingedboots", 10), gearTierItem("mpxgloves", 6), gearTierItem("elixirvit0")
        ]
    ],

    ranger: [
        [

            gearTierItem("dexearring", 1), gearTierItem("helmet", 6), gearTierItem("dexearring", 1), gearTierItem("dexamulet", 2),
            gearTierItem("firebow", 5), gearTierItem("coat", 6), gearTierItem("quiver", 5), gearTierItem("cape", 4),
            gearTierItem("dexring", 2), gearTierItem("pants", 6), gearTierItem("dexring", 2), gearTierItem("orbg", 1),
            gearTierItem("dexbelt", 1), gearTierItem("shoes", 6), gearTierItem("gloves", 6), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("dexearring", 4), gearTierItem("fury", 4), gearTierItem("dexearring", 4), gearTierItem("dexamulet", 4),
            gearTierItem("firebow", 9), gearTierItem("coat", 9), gearTierItem("t2quiver", 7), gearTierItem("ecape", 7),
            gearTierItem("cring", 3), gearTierItem("pants", 9), gearTierItem("suckerpunch", 0), gearTierItem("orbofdex", 3),
            gearTierItem("dexbelt", 4), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("dexearring", 5), gearTierItem("fury", 8), gearTierItem("dexearring", 5), gearTierItem("dexamulet", 5),
            gearTierItem("firebow", 10), gearTierItem("tshirt9", 4), gearTierItem("alloyquiver", 9), gearTierItem("ecape", 9),
            gearTierItem("suckerpunch", 2), gearTierItem("pants", 10), gearTierItem("suckerpunch", 2), gearTierItem("orbofdex", 5),
            gearTierItem("dexbelt", 5), gearTierItem("wingedboots", 10), gearTierItem("supermittens", 8), gearTierItem("elixirvit0")
        ]
    ],

    rogue: [
        [

            gearTierItem("dexearring", 1), gearTierItem("helmet", 6), gearTierItem("dexearring", 1), gearTierItem("dexamulet", 2),
            gearTierItem("cclaw", 6), gearTierItem("coat", 6), gearTierItem("cclaw", 6), gearTierItem("cape", 4),
            gearTierItem("dexring", 2), gearTierItem("pants", 6), gearTierItem("dexring", 2), gearTierItem("orbg", 1),
            gearTierItem("dexbelt", 1), gearTierItem("shoes", 6), gearTierItem("gloves", 6), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("dexearring", 4), gearTierItem("fury", 4), gearTierItem("dexearring", 4), gearTierItem("amuletofm", 2),
            gearTierItem("daggerofthedead", 9), gearTierItem("coat", 9), gearTierItem("daggerofthedead", 9), gearTierItem("ecape", 7),
            gearTierItem("cring", 3), gearTierItem("pants", 9), gearTierItem("suckerpunch", 0), gearTierItem("orbofdex", 3),
            gearTierItem("mbelt", 0), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("dexearring", 5), gearTierItem("fury", 8), gearTierItem("dexearring", 5), gearTierItem("mpxamulet", 1),
            gearTierItem("vdagger", 8), gearTierItem("tshirt9", 7), gearTierItem("vdagger", 8), gearTierItem("ecape", 9),
            gearTierItem("suckerpunch", 2), gearTierItem("fallen", 8), gearTierItem("suckerpunch", 2), gearTierItem("orbofdex", 5),
            gearTierItem("mbelt", 0), gearTierItem("wingedboots", 10), gearTierItem("mpxgloves", 6), gearTierItem("elixirvit0")
        ]
    ],

    warrior: [
        [

            gearTierItem("strearring", 1), gearTierItem("helmet", 6), gearTierItem("strearring", 1), gearTierItem("stramulet", 2),
            gearTierItem("fireblade", 5), gearTierItem("coat", 6), gearTierItem("blade", 6), gearTierItem("cape", 4),
            gearTierItem("strring", 2), gearTierItem("pants", 6), gearTierItem("strring", 2), gearTierItem("orbg", 1),
            gearTierItem("strbelt", 1), gearTierItem("shoes", 6), gearTierItem("gloves", 6), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("strearring", 4), gearTierItem("fury", 4), gearTierItem("cearring", 3), gearTierItem("stramulet", 4),
            gearTierItem("fireblade", 9), gearTierItem("coat", 9), gearTierItem("fireblade", 9), gearTierItem("ecape", 7),
            gearTierItem("strring", 4), gearTierItem("pants", 9), gearTierItem("suckerpunch", 0), gearTierItem("orbofstr", 3),
            gearTierItem("strbelt", 4), gearTierItem("wingedboots", 8), gearTierItem("supermittens", 5), gearTierItem("elixirvit0")
        ],
        [

            gearTierItem("cearring", 5), gearTierItem("fury", 8), gearTierItem("cearring", 5), gearTierItem("stramulet", 5),
            gearTierItem("vhammer", 8), gearTierItem("tshirt9", 5), gearTierItem("ololipop", 10), gearTierItem("ecape", 9),
            gearTierItem("suckerpunch", 2), gearTierItem("fallen", 8), gearTierItem("suckerpunch", 2), gearTierItem("orbofstr", 5),
            gearTierItem("strbelt", 5), gearTierItem("wingedboots", 10), gearTierItem("supermittens", 8), gearTierItem("elixirvit0")
        ]
    ]
};

function getGearTier(className, tierNumber) {
    var classTiers = GEAR_TIERS[String(className).toLowerCase()];
    var tierIndex = Number(tierNumber) - 1;
    if (!classTiers || tierIndex < 0 || tierIndex >= classTiers.length) return null;
    return classTiers[tierIndex];
}

function getGearTierItem(className, tierNumber, slotName) {
    var tier = getGearTier(className, tierNumber);
    var slotIndex = typeof slotName === "number"
        ? slotName
        : GEAR_TIER_SLOT_INDEX[String(slotName).toLowerCase()];
    if (!tier || slotIndex === undefined || slotIndex < 0 || slotIndex >= tier.length) return null;
    return tier[slotIndex];
}

var gearTiersPanel = null;
var gearTiersButtonRetry = null;
var gearTiersSelectedClass = null;
var gearTiersSelectedTier = 1;
var gearTiersWindowPosition = { top: 92, left: 38 };

var GEAR_TIER_CLASS_ORDER = ["mage", "paladin", "priest", "ranger", "rogue", "warrior"];
var GEAR_TIER_CLASS_LABELS = {
    mage: "Mage",
    paladin: "Paladin",
    priest: "Priest",
    ranger: "Ranger",
    rogue: "Rogue",
    warrior: "Warrior"
};
var GEAR_TIER_CLASS_COLORS = {
    mage: "#BFA7FF",
    paladin: "#FFD36A",
    priest: "#8EF1FF",
    ranger: "#76E6A3",
    rogue: "#FF91C8",
    warrior: "#FF9B73"
};
var GEAR_TIER_SLOT_LABELS = {
    earring1: "Earring I",
    helmet: "Helmet",
    earring2: "Earring II",
    amulet: "Amulet",
    mainhand: "Main Hand",
    chest: "Chest",
    offhand: "Off Hand",
    cape: "Cape",
    ring1: "Ring I",
    pants: "Pants",
    ring2: "Ring II",
    orb: "Orb",
    belt: "Belt",
    shoes: "Shoes",
    gloves: "Gloves",
    elixir: "Elixir"
};

function gearTiersEscape(value) {
    return String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function gearTiersJsQuote(value) {
    return String(value).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function gearTiersItemDefinition(name) {
    try {
        if (typeof G !== "undefined" && G.items && G.items[name]) return G.items[name];
    } catch (_) { }
    try {
        if (typeof parent !== "undefined" && parent.G && parent.G.items && parent.G.items[name]) return parent.G.items[name];
    } catch (_) { }
    return null;
}

function gearTiersCurrentClass() {
    if (gearTiersSelectedClass && GEAR_TIERS[gearTiersSelectedClass]) return gearTiersSelectedClass;
    var candidate = null;
    try { candidate = character && character.ctype; } catch (_) { }
    if (candidate && GEAR_TIERS[String(candidate).toLowerCase()]) return String(candidate).toLowerCase();
    return "warrior";
}

function gearTiersItemName(item) {
    var definition = gearTiersItemDefinition(item && item.name);
    return definition && (definition.name || definition.n) || item && item.name || "Unknown item";
}

function gearTiersItemIcon(item) {
    var definition = gearTiersItemDefinition(item && item.name);
    var name = item && item.name || "";
    try {
        var itemContainer = typeof parent !== "undefined" && parent.item_container;
        if (!itemContainer && typeof item_container === "function") itemContainer = item_container;
        if (itemContainer && definition && definition.skin) {
            var actual = { name: name };
            if (item.level !== undefined && item.level !== null) actual.level = item.level;
            return itemContainer({
                skin: definition.skin,
                size: 40,
                draggable: false,
                onclick: "render_item_info('" + gearTiersJsQuote(name) + "')"
            }, actual);
        }
    } catch (_) { }
    return "<div style='width:40px;height:40px;display:flex;align-items:center;justify-content:center;color:#8EF1FF;font-size:8px;text-align:center;word-break:break-all;background:#090B14;border:1px solid #343752'>" +
        gearTiersEscape(name) + "</div>";
}

function gearTiersLevelText(item) {
    return item && item.level !== undefined && item.level !== null ? "+" + item.level : "BASE";
}

function gearTiersCard(slotName, item, color) {
    var definition = gearTiersItemDefinition(item && item.name);
    var itemName = gearTiersItemName(item);
    var type = definition && definition.type || "gear";
    return [
        "<div style='min-width:0;position:relative;background:linear-gradient(145deg,#15182A,#0D0F1C);border:1px solid #343752;border-top:2px solid " + color + ";border-radius:6px;padding:4px 3px 5px;text-align:center;box-sizing:border-box;box-shadow:inset 0 0 12px rgba(255,255,255,.025)'>",
        "<div style='color:#777B93;font-size:8px;letter-spacing:.4px;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:2px'>" + gearTiersEscape(GEAR_TIER_SLOT_LABELS[slotName] || slotName) + "</div>",
        "<div style='height:44px;display:flex;align-items:center;justify-content:center;overflow:visible'>" + gearTiersItemIcon(item) + "</div>",
        "<div style='color:#E7E9F3;font-size:8px;line-height:10px;min-height:20px;display:flex;align-items:center;justify-content:center;word-break:break-word;margin-top:2px'>" + gearTiersEscape(itemName) + "</div>",
        "<div style='display:flex;align-items:center;justify-content:center;gap:3px;margin-top:3px'><span style='display:inline-block;padding:1px 4px;border:1px solid " + color + ";border-radius:3px;color:" + color + ";font-size:8px;font-weight:bold'>" + gearTiersEscape(gearTiersLevelText(item)) + "</span><span style='color:#555B74;font-size:7px;text-transform:uppercase'>" + gearTiersEscape(type) + "</span></div>",
        "</div>"
    ].join("");
}

function gearTiersRememberWindowPosition() {
    try {
        if (!gearTiersPanel || !gearTiersPanel.length) return;
        var top = parseFloat(gearTiersPanel.css("top"));
        var left = parseFloat(gearTiersPanel.css("left"));
        if (!isFinite(top) || !isFinite(left)) {
            var offset = gearTiersPanel.offset();
            top = offset && parseFloat(offset.top);
            left = offset && parseFloat(offset.left);
        }
        if (isFinite(top) && isFinite(left)) {
            gearTiersWindowPosition = { top: Math.max(8, top), left: Math.max(8, left) };
        }
    } catch (_) { }
}

function gearTiersWindowPositionStyle() {
    var top = gearTiersWindowPosition && isFinite(gearTiersWindowPosition.top) ? gearTiersWindowPosition.top : 92;
    var left = gearTiersWindowPosition && isFinite(gearTiersWindowPosition.left) ? gearTiersWindowPosition.left : 38;
    return "top:" + Math.max(8, top) + "px;left:" + Math.max(8, left) + "px;";
}

function gearTiersPanelHtml() {
    if (!gearTiersSelectedClass || !GEAR_TIERS[gearTiersSelectedClass]) {
        gearTiersSelectedClass = gearTiersCurrentClass();
    }
    var classTiers = getGearTier(gearTiersSelectedClass, gearTiersSelectedTier);
    if (!classTiers) {
        gearTiersSelectedTier = 1;
        classTiers = getGearTier(gearTiersSelectedClass, gearTiersSelectedTier) || [];
    }
    var color = GEAR_TIER_CLASS_COLORS[gearTiersSelectedClass] || "#8EF1FF";
    var classButtons = GEAR_TIER_CLASS_ORDER.map(function (className) {
        if (!GEAR_TIERS[className]) return "";
        var active = className === gearTiersSelectedClass;
        var classColor = GEAR_TIER_CLASS_COLORS[className];
        return "<button type='button' data-gear-class='" + className + "' style='border:1px solid " + (active ? classColor : "#343752") + ";background:" + (active ? classColor + "22" : "#111326") + ";color:" + (active ? classColor : "#9A9EB4") + ";border-radius:4px;padding:5px 8px;cursor:pointer;font:10px \"Courier New\",monospace;letter-spacing:.3px'>" + GEAR_TIER_CLASS_LABELS[className] + "</button>";
    }).join("");
    var tierButtons = [1, 2, 3].map(function (tierNumber) {
        var active = tierNumber === gearTiersSelectedTier;
        return "<button type='button' data-gear-tier='" + tierNumber + "' style='border:1px solid " + (active ? color : "#343752") + ";background:" + (active ? color + "22" : "#111326") + ";color:" + (active ? color : "#9A9EB4") + ";border-radius:4px;padding:5px 11px;cursor:pointer;font:10px \"Courier New\",monospace'>TIER " + tierNumber + "</button>";
    }).join("");
    var cards = [];
    GEAR_TIER_SLOTS.forEach(function (slotName, index) {
        cards.push(gearTiersCard(slotName, classTiers[index], color));
    });
    return [
        "<div id='gear_tiers_float' style='position:fixed;" + gearTiersWindowPositionStyle() + "z-index:" + alUiZIndex("panel") + ";width:480px;max-width:calc(100vw - 16px);max-height:66vh;display:flex;flex-direction:column;overflow:hidden;background:#0A0C16;border:2px solid " + color + ";border-radius:8px;box-sizing:border-box;box-shadow:0 0 24px " + color + "33, inset 0 0 24px rgba(255,255,255,.02);font-family:\"Courier New\",monospace;color:#E7E9F3'>",
        "<div class='gear_tiers_head' style='padding:6px 8px;cursor:move;border-radius:6px 6px 0 0;display:flex;align-items:center;gap:6px;border-bottom:1px solid #343752;background:linear-gradient(135deg," + color + "22,#101225 55%,#0A0C16);user-select:none'>",
        "<span style='font-size:14px;color:" + color + ";text-shadow:0 0 8px " + color + "88'>⚔</span><span style='color:#F5F6FF;font-size:13px;font-weight:bold;letter-spacing:1px'>GEAR TIERS</span><span id='gear_tiers_close' style='margin-left:auto;color:#9A9EB4;font-size:18px;cursor:pointer;padding:0 2px'>&times;</span>",
        "</div>",
        "<div style='padding:6px 8px 5px;border-bottom:1px solid #25283D;background:#0D0F1C'>",
        "<div style='display:flex;align-items:center;gap:4px;flex-wrap:wrap'><span style='color:#777B93;font-size:8px;text-transform:uppercase;margin-right:1px'>CLASS</span>" + classButtons + "</div>",
        "<div style='display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px'><span style='color:#777B93;font-size:8px;text-transform:uppercase;margin-right:1px'>PATH</span>" + tierButtons + "</div>",
        "</div>",
        "<div style='overflow-y:auto;flex:1;min-height:0;padding:6px 8px 8px'>",
        "<div style='margin-bottom:4px'><span style='color:" + color + ";font-size:12px;font-weight:bold'>" + GEAR_TIER_CLASS_LABELS[gearTiersSelectedClass] + "</span></div>",
        "<div style='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px'>" + cards.join("") + "</div>",
        "</div>",
        "</div>"
    ].join("");
}

function closeGearTiersWindow() {
    gearTiersRememberWindowPosition();
    try { if (gearTiersPanel) gearTiersPanel.remove(); } catch (_) { }
    gearTiersPanel = null;
    try { if (typeof parent !== "undefined" && parent.$) parent.$("#gear_tiers_float").remove(); } catch (_) { }
}

function refreshGearTiersWindow() {
    var wasOpen = !!(gearTiersPanel && gearTiersPanel.length);
    closeGearTiersWindow();
    if (wasOpen) openGearTiersWindow();
}

function openGearTiersWindow() {
    if (gearTiersPanel && gearTiersPanel.length) {
        closeGearTiersWindow();
        return;
    }
    try {
        if (typeof parent === "undefined" || !parent.$ || !parent.document || !parent.document.body) return;
        parent.$("#gear_tiers_float").remove();
        parent.$("body").append(gearTiersPanelHtml());
        gearTiersPanel = parent.$("#gear_tiers_float");
        try { gearTiersPanel.draggable({ handle: ".gear_tiers_head", containment: "window" }); } catch (_) { }
        parent.$("#gear_tiers_close").on("click", closeGearTiersWindow);
        gearTiersPanel.find("[data-gear-class]").on("click", function () {
            gearTiersSelectedClass = parent.$(this).attr("data-gear-class");
            gearTiersSelectedTier = Math.max(1, Math.min(3, gearTiersSelectedTier));
            refreshGearTiersWindow();
        });
        gearTiersPanel.find("[data-gear-tier]").on("click", function () {
            gearTiersSelectedTier = parseInt(parent.$(this).attr("data-gear-tier"), 10) || 1;
            refreshGearTiersWindow();
        });
    } catch (error) {
        game_log("Gear Tiers window failed to open: " + (error.message || error), "red");
    }
}

function gearTiersInstallButton() {
    try {
        if (typeof parent === "undefined" || !parent.$) return false;
        var $ = parent.$;
        var corner = $("#toprightcorner");
        if (!corner.length) return false;
        $("#gear_tiers_button, .codebuttongear_tiers").remove();
        if (typeof buttons !== "undefined" && buttons) delete buttons.gear_tiers;
        var anchor = corner.children().first();
        var button = $("<div id='gear_tiers_button' class='gamebutton' title='Gear Tiers' style='cursor:pointer'>⚔️</div>");
        button.on("click", openGearTiersWindow);
        if (anchor.length) button.insertAfter(anchor);
        else corner.prepend(button);
        if (!button.parent().length) return false;
        try {
            if (!parent.__gearTiersReadyLogged && typeof game_log === "function") {
                game_log("Gear Tiers ready — click GT (slot 22).", "#8EF1FF");
                parent.__gearTiersReadyLogged = true;
            }
        } catch (_) { }
        return true;
    } catch (_) {
        return false;
    }
}

function gearTiersAutoInstallButton() {
    if (gearTiersInstallButton()) return;
    if (gearTiersButtonRetry) return;
    gearTiersButtonRetry = alTrackInterval(function () {
        if (gearTiersInstallButton()) {
            clearInterval(gearTiersButtonRetry);
            gearTiersButtonRetry = null;
        }
    }, 500);
}

function gearTiersCleanup() {
    if (gearTiersButtonRetry !== null && typeof clearInterval === "function") {
        clearInterval(gearTiersButtonRetry);
        gearTiersButtonRetry = null;
    }
    closeGearTiersWindow();
    try {
        if (typeof parent !== "undefined" && parent.$) {
            parent.$("#gear_tiers_button, .codebuttongear_tiers, #gear_tiers_float").remove();
        }
    } catch (_) { }
    try {
        if (typeof buttons !== "undefined" && buttons) delete buttons.gear_tiers;
    } catch (_) { }
    try {
        if (typeof parent !== "undefined") delete parent.__gearTiersReadyLogged;
    } catch (_) { }
}

function gearTiersInstallDestroyHook() {
    try {
        if (typeof on_destroy !== "function" || on_destroy.__gearTiersCleanupHook === true) return;
        var previousOnDestroy = on_destroy;
        var wrappedOnDestroy = function () {
            try {
                previousOnDestroy();
            } catch (error) {
                try { if (typeof console !== "undefined") console.log("Gear Tiers destroy hook error: " + error); } catch (_) { }
            }
            gearTiersCleanup();
        };
        wrappedOnDestroy.__gearTiersCleanupHook = true;
        on_destroy = wrappedOnDestroy;
    } catch (_) { }
}

if ((typeof TRIO_RUNTIME_HEADLESS === "undefined" || !TRIO_RUNTIME_HEADLESS) &&
    (typeof TRIO_UI_DISABLED === "undefined" || !TRIO_UI_DISABLED)) {
    gearTiersAutoInstallButton();
}
gearTiersInstallDestroyHook();
