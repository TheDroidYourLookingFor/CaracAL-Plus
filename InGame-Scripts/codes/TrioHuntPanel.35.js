function huntButtonStyle(isCurrent, locked) {
    if (locked) return "background:#171722;color:#666;border:1px solid #333;cursor:not-allowed;";
    if (isCurrent) return "background:#4A3518;color:#FFD98A;border:1px solid #CCAA22;cursor:pointer;";
    return "background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;cursor:pointer;";
}

var TRIO_GEAR_DROP_TYPES = {
    weapon: true, helmet: true, chest: true, pants: true, shoes: true,
    gloves: true, shield: true, source: true, quiver: true, ring: true,
    amulet: true, belt: true, earring: true, cape: true, orb: true,
    tome: true, misc_offhand: true
};

var TRIO_GENERIC_DROP_TABLES = { glitch: true, lglitch: true };

var trioDropInfoCache = {};

var trioDropInfoCacheRefs = { monsters: null, maps: null, world: null, items: null };

var TRIO_QUICK_GEAR_TARGETS = [
    { label: "Boars", type: "boar", slots: ["ring", "cape"], drops: "Rings / Leather (leather can be exchanged for capes)" },
    { label: "Arctic Bees", type: "arcticbee", slots: ["ring"], drops: "Rings" },
    { label: "Stone Snakes", type: "osnake", slots: ["belt"], drops: "Belts" },
    { label: "Phoenix", type: "phoenix", slots: ["earring", "weapon"], drops: "Earrings / Fire Staff / Fire Sword" },
    { label: "Bats", type: "bat", slots: ["source"], drops: "Book of Knowledge" },
    { label: "Ghosts", type: "ghost", slots: ["amulet"], drops: "Amulets" },
    { label: "Pink Pom Poms", type: "pppompom", slots: ["amulet"], drops: "Amulets" },
    { label: "Fire Spirits", type: "fireroamer", slots: ["orb"], drops: "STR / DEX Orbs" },
    { label: "Green Pom Poms", type: "bbpompom", slots: ["orb"], drops: "VIT / INT Orbs" },
    { label: "Scorpions", type: "scorpion", slots: ["quiver"], drops: "Quivers" },
    { label: "Tortoise", type: "tortoise", slots: ["shield"], drops: "Shield" },
    { label: "Armadillos", type: "armadillo", slots: ["shield"], drops: "Shield" }
];

var TRIO_GEAR_SLOT_ORDER = [
    "ring", "belt", "amulet", "earring", "orb", "weapon", "helmet", "chest",
    "pants", "shoes", "gloves", "shield", "quiver", "source", "cape", "tome",
    "misc_offhand"
];

function isTrioGearDrop(itemType) {
    var item = G.items && G.items[itemType];
    return !!(item && (item.upgrade || item.compound || TRIO_GEAR_DROP_TYPES[item.type]));
}

function trioDropName(itemType) {
    var item = G.items && G.items[itemType];
    return item && item.name ? item.name : itemType;
}

function trioMonsterDropMapNames(monsterType) {
    var names = [];
    var maps = G.maps || {};
    for (var mapName in maps) {
        var map = maps[mapName];
        if (!map || map.ignore || map.instance || map.pvp || map.event) continue;
        var hasMonster = (map.monsters || []).some(function (pack) {
            return pack && pack.type === monsterType && pack.count !== 0;
        });
        if (hasMonster) names.push(mapName);
    }
    return names;
}

function trioMonsterDropTables(monsterType) {
    var tables = [];
    var drops = G.drops || {};
    if (drops.monsters && drops.monsters[monsterType]) tables.push(drops.monsters[monsterType]);

    var home = drops.monsters_home_server && drops.monsters_home_server[monsterType];
    if (!home && G.drops_home && G.drops_home.monsters) home = G.drops_home.monsters[monsterType];
    if (!home && G.drops_home) home = G.drops_home[monsterType];
    if (home) tables.push(home);

    var mapDrops = drops.maps || {};
    ["global_static", "global"].forEach(function (mapName) {
        if (mapDrops[mapName]) tables.push(mapDrops[mapName]);
    });
    trioMonsterDropMapNames(monsterType).forEach(function (mapName) {
        if (mapDrops[mapName]) tables.push(mapDrops[mapName]);
    });
    return tables;
}

function trioNestedDropTable(tableName) {
    var drops = G.drops || {};
    return drops[tableName] ||
        (drops.monsters && drops.monsters[tableName]) ||
        (drops.maps && drops.maps[tableName]) ||
        (G.drops_home && G.drops_home[tableName]);
}

function collectTrioDropItems(table, result, seenTables, depth) {
    if (!Array.isArray(table) || depth > 4) return;
    table.forEach(function (drop) {
        if (!drop || drop.length < 2) return;
        var kind = drop[1];
        if (kind === "open") {
            var nestedName = drop[2];
            if (!nestedName || TRIO_GENERIC_DROP_TABLES[nestedName] || seenTables[nestedName]) return;
            var nested = trioNestedDropTable(nestedName);
            if (nested) {
                seenTables[nestedName] = true;
                collectTrioDropItems(nested, result, seenTables, depth + 1);
            }
            return;
        }
        if (!G.items || !G.items[kind] || kind === "empty") return;
        result[kind] = true;
    });
}

function trioMonsterDropInfo(monsterType) {
    var currentDrops = G.drops || {};
    if (trioDropInfoCacheRefs.monsters !== currentDrops.monsters ||
        trioDropInfoCacheRefs.maps !== currentDrops.maps ||
        trioDropInfoCacheRefs.world !== G.maps ||
        trioDropInfoCacheRefs.items !== G.items) {
        trioDropInfoCache = {};
        trioDropInfoCacheRefs = {
            monsters: currentDrops.monsters,
            maps: currentDrops.maps,
            world: G.maps,
            items: G.items
        };
    }
    if (trioDropInfoCache[monsterType]) return trioDropInfoCache[monsterType];
    var all = {};
    var tables = trioMonsterDropTables(monsterType);
    tables.forEach(function (table) {
        collectTrioDropItems(table, all, {}, 0);
    });

    var gear = [], other = [];
    Object.keys(all).forEach(function (itemType) {
        var item = { type: itemType, name: trioDropName(itemType) };
        if (isTrioGearDrop(itemType)) gear.push(item);
        else other.push(item);
    });
    var sortDrops = function (a, b) {
        if (a.name !== b.name) return a.name < b.name ? -1 : 1;
        return a.type < b.type ? -1 : (a.type > b.type ? 1 : 0);
    };
    gear.sort(sortDrops);
    other.sort(sortDrops);
    var info = { gear: gear, other: other };

    if (tables.length) trioDropInfoCache[monsterType] = info;
    return info;
}

function trioDropSlotLabel(itemType) {
    var item = G.items && G.items[itemType];
    if (!item || !item.type) return "gear";
    return String(item.type).replace(/_/g, " ");
}

function trioBossPortraitHtml(type, label) {
    var monster = G.monsters && G.monsters[type];
    var skin = monster && monster.skin || type;
    var spriteHtml = "";
    if (skin && parent && typeof parent.sprite === "function") {
        try { spriteHtml = parent.sprite(skin, { scale: 1.7, height: 54, overflow: true }); } catch (_) { }
    }
    if (!spriteHtml && TRIO_METRICS_UI && typeof TRIO_METRICS_UI.sprite === "function") {
        try { spriteHtml = TRIO_METRICS_UI.sprite(skin, { scale: 1.7, height: 54, overflow: true }); } catch (_) { }
    }
    return "<span style='display:flex;align-items:center;justify-content:center;width:58px;height:58px;flex:0 0 58px;overflow:hidden;background:#0D0C17;border:1px solid #382A4D;border-radius:5px'>" +
        (spriteHtml || "<span style='color:#D39BFF;font-size:18px;font-weight:bold'>" + escapeTrioHtml((label || type || "?").charAt(0)) + "</span>") +
        "</span>";
}

function trioBossEntryButtonHtml(type, label, locked) {
    var monster = G.monsters && G.monsters[type];
    var selectable = !!monster && isManualMonsterChoice(type);
    var canSelect = !locked && selectable;
    var active = monsterMode === type;
    var detail = monster ? "HP " + (monster.hp || 0).toLocaleString() +
        " · ATK " + (monster.attack || 0).toLocaleString() +
        " · XP " + (monster.xp || 0).toLocaleString() : "Not present in current game data";
    var nearby = !!trioNearbyMonster(type);
    var hasStaticSpawn = !!trioStaticBossDestination(type);
    if (monster && isTrioListedBossType(type) && !nearby) {
        detail += hasStaticSpawn ? " · Static spawn - travel available" : " · Select when nearby";
    } else if (monster && !selectable) {
        detail += " · Event/raid target";
    }
    if (active) detail += " · ACTIVE";

    return "<button class='trio_hunt_choice' data-monster-type='" + escapeTrioHtml(type || "") + "' title='" + escapeTrioHtml(detail) + "'" +
        (canSelect ? "" : " disabled") +
        " style='box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:76px;text-align:left;border-radius:5px;padding:7px;" +
        huntButtonStyle(active, !canSelect) + "font:11px \"Courier New\",monospace'>" +
        trioBossPortraitHtml(type, label) +
        "<span style='display:flex;flex-direction:column;gap:4px;min-width:0;overflow:hidden'>" +
        "<span style='color:" + (active ? "#FFD98A" : "#EEE") + ";font-size:12px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'>" + escapeTrioHtml(label || (monster && monster.name) || type) + "</span>" +
        "<span style='color:" + (active ? "#C8A76A" : "#9A98A8") + ";font-size:9px;line-height:1.35;white-space:normal'>" + escapeTrioHtml(detail) + "</span>" +
        "</span></button>";
}

function trioBossButtonHtml(boss, locked) {
    var types = boss.types || [boss.type];
    var available = types.filter(function (type) { return !!(G.monsters && G.monsters[type]); });
    if (boss.types && !available.length) {
        return "<div style='color:#666;font-size:10px;padding:5px 0'>" + escapeTrioHtml(boss.label) + ": not present in current game data</div>";
    }
    var typesToRender = boss.types ? available : types;
    return typesToRender.map(function (type) {
        var monster = G.monsters && G.monsters[type];
        var label = boss.types ? (monster && monster.name || type) : boss.label || (monster && monster.name) || type;
        return trioBossEntryButtonHtml(type, label, locked);
    }).join("");
}

function buildTrioBossListHtml(locked) {
    var html = "<div style='color:#D39BFF;font-size:13px;font-weight:bold;margin:12px 0 4px'>Bosses</div>";
    html += "<div style='color:#777;font-size:10px;margin-bottom:6px'>Bosses are separate from normal gear-progression tiers.</div>";
    TRIO_BOSS_TIERS.forEach(function (tier) {
        html += "<div style='margin-top:8px;padding:7px 8px 8px;background:#161323;border:1px solid #382A4D;border-radius:5px'>";
        html += "<div style='color:#D39BFF;font-size:12px;font-weight:bold;margin-bottom:5px'>" + escapeTrioHtml(tier.label) + "</div>";
        html += "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:5px'>";
        tier.bosses.forEach(function (boss) { html += trioBossButtonHtml(boss, locked); });
        html += "</div></div>";
    });
    return html;
}

function trioQuickTargetButtonHtml(target, locked, slot) {
    var monster = G.monsters && G.monsters[target.type];
    var selectable = !!monster &&
        (isManualMonsterChoice(target.type) || isTrioListedBossType(target.type));
    var active = monsterMode === target.type;
    var canSelect = !locked && selectable;
    var detail = (slot ? trioQuickTargetTierLabel(target, slot) + " · " : "") + "Drops: " + target.drops;
    if (monster) detail += " · HP " + (monster.hp || 0).toLocaleString() +
        " · ATK " + (monster.attack || 0).toLocaleString();
    else detail += " · Not present in current game data";
    if (monster && isTrioListedBossType(target.type) && !isManualMonsterChoice(target.type)) {
        detail += " · Select when nearby";
    } else if (monster && !selectable) detail += " · Not available as a normal target";
    if (active) detail += " · ACTIVE";
    return "<button class='trio_hunt_choice' data-monster-type='" + escapeTrioHtml(target.type) + "'" +
        (canSelect ? "" : " disabled") +
        " style='box-sizing:border-box;width:100%;text-align:left;border-radius:5px;padding:7px 9px;margin:4px 0;" +
        huntButtonStyle(active, !canSelect) + "font:11px \"Courier New\",monospace'>" +
        "<span style='display:inline-block;width:112px;color:#8EF1FF;font-weight:bold'>" + escapeTrioHtml(target.label) + "</span>" +
        "<span style='color:" + (active ? "#FFD98A" : "#EEE") + ";font-weight:bold'>" + escapeTrioHtml(target.drops) + "</span>" +
        "<span style='display:block;margin:3px 0 0 112px;color:" + (active ? "#C8A76A" : "#888") + ";font-size:10px'>" +
        detail + "</span></button>";
}

function trioHuntNavButtonHtml(view, label, detail) {
    return "<button class='trio_hunt_nav' data-hunt-view='" + escapeTrioHtml(view) + "'" +
        " style='box-sizing:border-box;text-align:left;border-radius:5px;padding:8px 9px;background:#173D46;color:#8EF1FF;" +
        "border:1px solid #51D2E1;cursor:pointer;font:11px \"Courier New\",monospace'>" +
        "<span style='display:block;font-weight:bold'>" + escapeTrioHtml(label) + "</span>" +
        "<span style='display:block;margin-top:3px;color:#888;font-size:10px'>" + escapeTrioHtml(detail) + "</span></button>";
}

function buildTrioHuntNavigationHtml() {
    var html = "<div style='color:#51D2E1;font-size:13px;font-weight:bold;margin:12px 0 5px'>Open a target list</div>";
    html += "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:7px'>";
    html += trioHuntNavButtonHtml("bosses", "BOSS LIST", "Easy → raid tiers");
    html += trioHuntNavButtonHtml("quick", "QUICK GEAR", "Your upgrade checklist");
    html += "</div>";
    html += "<div style='color:#51D2E1;font-size:13px;font-weight:bold;margin:14px 0 5px'>Gear by slot</div>";
    html += "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px'>";
    TRIO_GEAR_SLOT_ORDER.forEach(function (slot) {
        html += trioHuntNavButtonHtml("slot:" + slot, trioGearSlotLabel(slot), "View drops by tier");
    });
    html += "</div>";
    return html;
}

function buildTrioQuickGearListHtml(locked) {
    var html = "<div style='color:#8EF1FF;font-size:13px;font-weight:bold;margin:12px 0 4px'>Quick Gear Targets</div>";
    html += "<div style='color:#777;font-size:10px;margin-bottom:6px'>Quick references for the next upgrade. Click a row to use its mob as the manual target.</div>";
    TRIO_QUICK_GEAR_TARGETS.forEach(function (target) {
        html += trioQuickTargetButtonHtml(target, locked);
    });
    return html;
}

function trioGearSlotLabel(slot) {
    var labels = {
        ring: "Rings", belt: "Belts", amulet: "Amulets", earring: "Earrings",
        orb: "Orbs", weapon: "Weapons", helmet: "Helmets", chest: "Chests",
        pants: "Pants", shoes: "Shoes", gloves: "Gloves", shield: "Shields",
        quiver: "Quivers", source: "Books / Sources", cape: "Capes", tome: "Tomes",
        misc_offhand: "Other Offhands"
    };
    return labels[slot] || String(slot).replace(/_/g, " ");
}

function trioQuickTargetTier(target, slot) {
    var info = trioMonsterDropInfo(target.type);
    var tiers = (info.gear || []).filter(function (itemType) {
        var item = G.items && G.items[itemType.type];
        return item && item.type === slot && typeof item.tier === "number";
    }).map(function (itemType) { return G.items[itemType.type].tier; });
    return tiers.length ? Math.min.apply(null, tiers) : Infinity;
}

function trioQuickTargetTierLabel(target, slot) {
    var tier = trioQuickTargetTier(target, slot);
    return tier === Infinity ? "Item tier unavailable" : "Item tier " + tier;
}

function trioQuickTargetsForSlot(slot) {
    return TRIO_QUICK_GEAR_TARGETS.filter(function (target) {
        return (target.slots || []).indexOf(slot) !== -1;
    }).sort(function (a, b) {
        var at = trioQuickTargetTier(a, slot), bt = trioQuickTargetTier(b, slot);
        if (at !== bt) return at - bt;
        var an = a.label.toLowerCase(), bn = b.label.toLowerCase();
        return an < bn ? -1 : (an > bn ? 1 : 0);
    });
}

function buildTrioQuickGearBySlotHtml(slot, locked) {
    var slots = slot ? [slot] : TRIO_GEAR_SLOT_ORDER;
    var html = "";
    slots.forEach(function (slotName) {
        var targets = trioQuickTargetsForSlot(slotName);
        if (!targets.length) return;
        html += "<div style='color:#8EF1FF;font-size:12px;font-weight:bold;margin:8px 0 3px'>" +
            escapeTrioHtml(trioGearSlotLabel(slotName)) + "</div>";
        html += "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:6px'>";
        targets.forEach(function (target) { html += trioQuickTargetButtonHtml(target, locked, slotName); });
        html += "</div>";
    });
    return html;
}

function trioGearGroupsForSlot(choices, slot) {
    return trioDropGroups(choices, "gear").filter(function (group) {
        var item = G.items && G.items[group.type];
        return item && item.type === slot;
    });
}

function buildTrioGearSlotBodyHtml(slot, locked) {
    var choices = [];
    try { choices = manualMonsterChoices(); } catch (error) {}
    var html = "<div id='trio_hunt_sub_body'>";
    html += "<div style='font-size:10px;color:" + (locked ? "#CCAA22" : "#888") + ";line-height:1.4;margin-bottom:8px'>";
    html += locked ? "The Warrior controls the trio's hunting target."
        : "Targets are sorted by item tier when the game provides tier data. Formation, anti-steal, and emergency-retreat checks remain active.";
    html += "</div>";
    html += buildTrioQuickGearBySlotHtml(slot, locked);

    var groups = trioGearGroupsForSlot(choices, slot);
    html += "<div style='color:#FFD98A;font-size:13px;font-weight:bold;margin:12px 0 4px'>Live drop data</div>";
    if (!groups.length) {
        html += "<div style='color:#777;font-size:10px;padding:8px 0'>No matching drops are available in the current game data.</div>";
    } else {
        html += "<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px'>";
        groups.forEach(function (group) {
            html += "<div style='padding:6px 8px 2px;background:#121222;border:1px solid #29293D;border-radius:5px'>";
            html += "<div style='color:#FFD98A;font-size:11px;font-weight:bold'>" + escapeTrioHtml(group.name) +
                (group.tier !== null ? " <span style='color:#888;font-size:10px'>Tier " + group.tier + "</span>" : "") + "</div>";
            group.monsters.forEach(function (monster) {
                html += trioHuntChoiceButtonHtml(monster, locked, group.name);
            });
            html += "</div>";
        });
        html += "</div>";
    }
    html += "</div>";
    return html;
}

function trioDropGroups(choices, key) {
    var groupsByItem = {};
    choices.forEach(function (monster) {
        var info = trioMonsterDropInfo(monster.type);
        (info[key] || []).forEach(function (item) {
            if (!groupsByItem[item.type]) {
                var itemDef = G.items && G.items[item.type];
                groupsByItem[item.type] = {
                    type: item.type,
                    name: item.name,
                    tier: itemDef && typeof itemDef.tier === "number" ? itemDef.tier : null,
                    monsters: []
                };
            }
            groupsByItem[item.type].monsters.push(monster);
        });
    });

    var groups = Object.keys(groupsByItem).map(function (itemType) { return groupsByItem[itemType]; });
    groups.sort(function (a, b) {
        if (a.tier !== null && b.tier !== null && a.tier !== b.tier) return a.tier - b.tier;
        if (a.tier !== null) return -1;
        if (b.tier !== null) return 1;
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    return groups;
}

function trioHuntChoiceButtonHtml(monster, locked, dropName) {
    var isCurrent = monsterMode === monster.type;
    var detail = "HP " + monster.hp + " · ATK " + monster.attack + " · XP " + monster.xp;
    if (dropName) detail = "Drops: " + escapeTrioHtml(dropName) + " · " + detail;
    if (isCurrent) detail += " · ACTIVE";
    return "<button class='trio_hunt_choice' data-monster-type='" + escapeTrioHtml(monster.type) + "'" +
        (locked ? " disabled" : "") +
        " style='box-sizing:border-box;width:100%;text-align:left;border-radius:5px;padding:7px 9px;margin:4px 0;" +
        huntButtonStyle(isCurrent, locked) + "font:11px \"Courier New\",monospace'>" +
        "<span style='display:inline-block;width:58px;color:" + (isCurrent ? "#FFD98A" : "#51D2E1") + ";font-weight:bold'>TIER " +
        monster.tier + "</span>" +
        "<span style='color:" + (isCurrent ? "#FFD98A" : "#EEE") + ";font-weight:bold'>" + escapeTrioHtml(monster.name) + "</span>" +
        "<span style='display:block;margin:3px 0 0 58px;color:" + (isCurrent ? "#C8A76A" : "#888") + ";font-size:10px'>" +
        detail + "</span></button>";
}

function trioHuntAutoButtonHtml(goal, locked) {
    var mode = "auto_" + goal;
    var active = monsterMode === "auto" && autoTargetGoal === goal;
    var detail = goal === "exp" ? "Measured or estimated XP per second" :
        goal === "gold" ? "Gold plus NPC-valued loot per second" :
        goal === "upgrade" ? "Hunt for the next Gear Tiers items" :
        goal === "tracktrix" ? "Each safe monster to 1k, then the next achievement tier" : "Highest NPC-value wearable upgrade the trio can grind";
    return "<button class='trio_hunt_choice' data-monster-type='" + mode + "'" +
        (locked ? " disabled" : "") +
        " style='box-sizing:border-box;width:100%;text-align:left;border-radius:5px;padding:7px 9px;margin:0 0 5px;" +
        huntButtonStyle(active, locked) + "font:11px \"Courier New\",monospace'>" +
        "<span style='font-weight:bold'>" + autoTargetGoalLabel(goal).toUpperCase() + "</span>" +
        "<span style='float:right;color:" + (active ? "#FFD98A" : "#777") + "'>" +
        (active ? "ACTIVE" : escapeTrioHtml(detail)) + "</span></button>";
}

function buildTrioHuntBodyHtml() {
    var locked = role !== "warrior";
    var html = "<div id='trio_hunt_body'>";
    html += "<div style='font-size:10px;color:" + (locked ? "#CCAA22" : "#888") + ";line-height:1.4;margin-bottom:8px'>";
    html += locked ?
        "The Warrior controls the trio's hunting target. Open HUNT on " + escapeTrioHtml(CONFIG.warrior) + " to change it." :
        "Choose an automatic goal or pick a manual target. Auto - Gear prioritizes the highest NPC-value wearable drop that improves the trio and can be safely farmed; every mode keeps the existing safety and formation checks.";
    html += "</div>";

    html += trioHuntAutoButtonHtml("exp", locked);
    html += trioHuntAutoButtonHtml("gold", locked);
    html += trioHuntAutoButtonHtml("gear", locked);
    html += trioHuntAutoButtonHtml("upgrade", locked);
    html += trioHuntAutoButtonHtml("tracktrix", locked);
    html += "<div style='margin:8px 0;border-top:1px solid #333'></div>";
    html += buildTrioHuntNavigationHtml();
    html += "<div style='color:#666;font-size:10px;line-height:1.35;margin-top:12px'>" +
        "Gear-slot lists use G.drops.monsters plus G.drops.maps for matching spawn maps and global loot, including nested tables. Generic glitch pools are omitted. Bosses remain separate from normal progression." +
        "</div></div>";
    return html;
}

function buildTrioHuntHtml() {
    return [
        "<div id='trio_hunt_float' style='",
        "  position:fixed;top:95px;right:40px;z-index:" + alUiZIndex("dialog") + ";width:460px;max-height:82vh;",
        "  display:flex;flex-direction:column;",
        "  background:#0d0d1a;border:2px solid #51D2E1;border-radius:10px;",
        "  box-shadow:0 0 30px rgba(81,210,225,0.25);font-family:\"Courier New\",monospace;color:#D0D0D0;",
        "'>",
        "  <div class='trio_hunt_head' style='background:linear-gradient(135deg,#111133,#0d0d1a);",
        "    padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;",
        "    justify-content:space-between;align-items:center;border-bottom:1px solid #333;user-select:none;flex-shrink:0'>",
        "    <span style='color:#51D2E1;font-size:16px;font-weight:bold'>Hunt Menu</span>",
        "    <span id='trio_hunt_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span>",
        "  </div>",
        "  <div style='overflow-y:auto;flex:1;min-height:0;padding:10px 12px'>",
        buildTrioHuntBodyHtml(),
        "  </div>",
        "</div>"
    ].join("\n");
}

function trioHuntSubTitle(view) {
    if (view === "bosses") return "Boss List";
    if (view === "quick") return "Quick Gear Targets";
    if (view.indexOf("slot:") === 0) return trioGearSlotLabel(view.slice(5)) + " Targets";
    return "Target List";
}

function buildTrioHuntSubBodyHtml(view) {
    var locked = role !== "warrior";
    if (view === "bosses") return "<div id='trio_hunt_sub_body'>" + buildTrioBossListHtml(locked) + "</div>";
    if (view === "quick") return "<div id='trio_hunt_sub_body'>" +
        "<div style='font-size:10px;color:" + (locked ? "#CCAA22" : "#888") + ";line-height:1.4;margin-bottom:8px'>" +
        "Quick references are grouped by the equipment slot they help upgrade. Click a row to use its mob as the manual target." +
        "</div>" + buildTrioQuickGearBySlotHtml(null, locked) + "</div>";
    if (view.indexOf("slot:") === 0) return buildTrioGearSlotBodyHtml(view.slice(5), locked);
    return "<div id='trio_hunt_sub_body'>No target list selected.</div>";
}

function buildTrioHuntSubHtml(view) {
    return [
        "<div id='trio_hunt_sub_float' style='",
        "position:fixed;top:120px;right:70px;z-index:" + alUiZIndex("dialogRaised") + ";width:620px;max-height:78vh;",
        "display:flex;flex-direction:column;background:#0d0d1a;border:2px solid #8EF1FF;",
        "border-radius:10px;box-shadow:0 0 30px rgba(142,241,255,0.22);",
        "font-family:\"Courier New\",monospace;color:#D0D0D0'>",
        "<div class='trio_hunt_sub_head' style='background:linear-gradient(135deg,#111133,#0d0d1a);",
        "padding:8px 12px;cursor:move;border-radius:8px 8px 0 0;display:flex;",
        "justify-content:space-between;align-items:center;border-bottom:1px solid #333;user-select:none;flex-shrink:0'>",
        "<span style='color:#8EF1FF;font-size:16px;font-weight:bold'>" + escapeTrioHtml(trioHuntSubTitle(view)) + "</span>",
        "<span style='display:flex;align-items:center;gap:8px'>",
        "<button id='trio_hunt_sub_back' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>BACK</button>",
        "<span id='trio_hunt_sub_close' style='color:#888;font-size:20px;cursor:pointer;padding:0 4px'>&times;</span>",
        "</span></div>",
        "<div style='overflow-y:auto;flex:1;min-height:0;padding:10px 12px'>",
        buildTrioHuntSubBodyHtml(view),
        "</div></div>"
    ].join("\n");
}

function bindTrioHuntTargetButtons(selector) {
    trioDashboardNativeSelection(selector + " .trio_hunt_choice").off("click.trioHunt").on("click.trioHunt", function () {
        if (role !== "warrior") return;
        var nextMode = trioDashboardNativeSelection(this).attr("data-monster-type") || "auto";
        var requestedAutoGoal = nextMode === "auto" ? autoTargetGoal : autoTargetGoalFromMode(nextMode);
        var nextIsAuto = nextMode === "auto" || requestedAutoGoal !== null;
        if (!applyMonsterMode(nextMode)) {
            game_log("That hunting target is not available in the current game data.", "orange");
            trioActivity("targeting", "Rejected unavailable hunt target " + nextMode + ".", "error");
            return;
        }
        game_log(nextIsAuto ? "Hunting goal set to " + autoTargetGoalLabel(requestedAutoGoal) + "." :
            "Trio hunting target manually set to " + G.monsters[nextMode].name + ".", "green");
        trioActivity("targeting", nextIsAuto ? "Hunt goal set to " + autoTargetGoalLabel(requestedAutoGoal) + "." :
            "Manual hunt target selected: " + G.monsters[nextMode].name + ".", "success");
        refreshTrioHuntPanel();
        refreshDashboardControls();
    });
}

function bindTrioHuntSubPanel() {
    trioDashboardNativeSelection("#trio_hunt_sub_close, #trio_hunt_sub_back").off("click.trioHunt").on("click.trioHunt", closeTrioHuntSubPanel);
    bindTrioHuntTargetButtons("#trio_hunt_sub_float");
}

function refreshTrioHuntSubPanel() {
    if (!trioHuntSubPanel || !trioHuntSubPanel.length || !trioHuntSubPanel.attr("data-trio-hunt-view")) return;
    var body = trioDashboardNativeSelection("#trio_hunt_sub_body");
    if (!body.length) return;
    var view = trioHuntSubPanel.attr("data-trio-hunt-view");
    body[0].outerHTML = buildTrioHuntSubBodyHtml(view);
    bindTrioHuntSubPanel();
}

function closeTrioHuntSubPanel() {
    if (trioHuntSubPanel) {
        trioHuntSubPanel.remove();
        trioHuntSubPanel = null;
    }
    removeTrioDashboardNodes("#trio_hunt_sub_float");
}

function openTrioHuntSubPanel(view) {
    closeTrioHuntSubPanel();
    trioDashboardNativeSelection("body").append(buildTrioHuntSubHtml(view));
    trioHuntSubPanel = trioDashboardNativeSelection("#trio_hunt_sub_float");
    trioHuntSubPanel.attr("data-trio-hunt-view", view);
    try { trioHuntSubPanel.draggable({ handle: ".trio_hunt_sub_head", containment: "window" }); } catch (e) {}
    bindTrioHuntSubPanel();
}

function bindTrioHuntPanel() {
    trioDashboardNativeSelection("#trio_hunt_close").off("click.trioHunt").on("click.trioHunt", openTrioHuntPanel);
    trioDashboardNativeSelection("#trio_hunt_float .trio_hunt_nav").off("click.trioHunt").on("click.trioHunt", function () {
        openTrioHuntSubPanel(trioDashboardNativeSelection(this).attr("data-hunt-view") || "quick");
    });
    bindTrioHuntTargetButtons("#trio_hunt_float");
}

function refreshTrioHuntPanel() {
    if (!trioHuntPanel || !trioHuntPanel.length) return;
    var body = trioDashboardNativeSelection("#trio_hunt_body");
    if (!body.length) return;
    body[0].outerHTML = buildTrioHuntBodyHtml();
    bindTrioHuntPanel();
    refreshTrioHuntSubPanel();
}

function openTrioHuntPanel() {
    if (trioHuntPanel) {
        closeTrioHuntSubPanel();
        trioHuntPanel.remove();
        trioHuntPanel = null;
        return;
    }

    if (trioServerPanel) {
        trioServerPanel.remove();
        trioServerPanel = null;
    }

    closeTrioHuntSubPanel();
    removeTrioDashboardNodes("#trio_hunt_float");
    trioDashboardNativeSelection("body").append(buildTrioHuntHtml());
    trioHuntPanel = trioDashboardNativeSelection("#trio_hunt_float");
    try { trioHuntPanel.draggable({ handle: ".trio_hunt_head", containment: "window" }); } catch (e) {}
    bindTrioHuntPanel();
}
