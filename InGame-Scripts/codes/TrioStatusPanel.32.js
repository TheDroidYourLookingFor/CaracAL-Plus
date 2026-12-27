function buildTrioStatusHtml() {
    freshTeamStates();
    var currentTime = now();
    var sessionMs = currentTime - sessionStartedAt;
    var sessionMin = sessionMs / 60000;
    var sessionHrs = sessionMs / 3600000;

    var css = [
        "<style>",
        ".trio-panel { font-family: 'Courier New', monospace; color: #D0D0D0; padding: 8px; }",
        ".trio-header { font-size: 18px; color: #51D2E1; border-bottom: 1px solid #444; padding-bottom: 6px; margin-bottom: 10px; }",
        ".trio-header .sub { color: #888; font-size: 12px; }",
        ".trio-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }",
        ".trio-card { min-width: 0; background: #1a1a2e; border: 1px solid #333; border-radius: 6px; padding: 8px; }",
        "@media (max-width: 520px) { .trio-cards { grid-template-columns: 1fr; } }",
        ".trio-card.offline { opacity: 0.45; }",
        ".trio-name { font-size: 14px; font-weight: bold; margin-bottom: 4px; }",
        ".trio-name .role-tag { font-size: 10px; padding: 1px 4px; border-radius: 3px; margin-left: 4px; }",
        ".role-warrior { background: #8B2020; color: #FFB0B0; }",
        ".role-priest { background: #2D5A1E; color: #B0FFB0; }",
        ".role-ranger { background: #1E3A5A; color: #B0D0FF; }",
        ".role-rogue { background: #4A3A1E; color: #FFD9A0; }",
        ".role-merchant { background: #5A3F1E; color: #FFDFA8; }",
        ".trio-bar-wrap { height: 8px; background: #111; border-radius: 3px; margin: 2px 0; overflow: hidden; }",
        ".trio-bar { height: 100%; border-radius: 3px; transition: width 0.3s; }",
        ".trio-bar-label { font-size: 9px; color: #999; }",
        ".trio-xp-bar { background: #1E73DE; }",
        ".trio-stat-row { font-size: 11px; color: #AAA; margin: 2px 0; }",
        ".trio-stat-row .val { color: #EEE; }",
        ".trio-status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; }",
        ".dot-ready { background: #44BB44; }",
        ".dot-setup { background: #CCAA22; }",
        ".dot-maintenance { background: #CC8822; }",
        ".dot-paused { background: #66AAFF; }",
        ".dot-offline { background: #666; }",
        ".dot-dead { background: #CC3333; }",
        ".trio-section { margin-top: 10px; border-top: 1px solid #333; padding-top: 8px; }",
        ".trio-section-title { font-size: 13px; color: #51D2E1; margin-bottom: 6px; }",
        ".trio-target { display: flex; align-items: center; gap: 10px; background: #1a1a2e; border: 1px solid #333; border-radius: 6px; padding: 8px 12px; }",
        ".trio-target .monster-name { font-size: 15px; color: #EF7A4D; font-weight: bold; }",
        ".trio-target .monster-detail { font-size: 11px; color: #999; }",
        ".trio-stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 14px; font-size: 11px; }",
        ".trio-stats-grid .trio-label { color: #888; }",
        ".trio-stats-grid .trio-value { color: #EEE; text-align: right; }",
        ".trio-stats-wide { grid-template-columns: 1fr 1fr 1fr; }",
        ".trio-context-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }",
        ".trio-context-item { background: #121222; border: 1px solid #29293D; border-radius: 5px; padding: 6px 8px; min-width: 0; }",
        ".trio-context-label { display: block; color: #777; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; }",
        ".trio-context-value { display: block; color: #EEE; font-size: 11px; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }",
        ".trio-metric-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }",
        ".trio-metric-card { background: #1A1A2E; border: 1px solid #333; border-radius: 6px; padding: 8px 10px; }",
        ".trio-metric-label { color: #888; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; }",
        ".trio-metric-value { color: #EEE; font-size: 16px; font-weight: bold; margin: 3px 0 4px; }",
        ".trio-metric-detail { color: #888; font-size: 10px; line-height: 1.45; }",
        ".trio-delta-positive { color: #66DD66; }",
        ".trio-delta-negative { color: #FF6666; }",
        ".trio-delta-neutral { color: #EEE; }",
        ".trio-inv { font-size: 11px; margin-top: 3px; }",
        ".trio-inv .low { color: #CC3333; }",
        ".trio-inv .ok { color: #44BB44; }",
        ".trio-inv .warn { color: #CCAA22; }",
        ".trio-ttl { font-size: 11px; color: #1E73DE; margin-top: 3px; }",
        ".trio-highlight { color: #FFD700; }",
        ".trio-dim { color: #555; }",
        "</style>"
    ].join("\n");

    var roleColors = { warrior: "#FF6666", priest: "#66DD66", ranger: "#66AAFF", rogue: "#E8B65A", mage: "#C58CFF", paladin: "#FFD27A" };
    var roleLabels = { warrior: "WAR", priest: "CLR", ranger: "RNG", rogue: "ROG", mage: "MAG", paladin: "PAL" };

    var cards = "";
    TEAM.forEach(function (name) {
        var state = teamState[name];
        var charRole = ROLE_BY_NAME[name];
        var isSelf = name === character.name;
        var live = trioVisiblePlayer(name);
        var fresh = state && (currentTime - state.updatedAt < CONFIG.teammateTimeoutMs);
        var available = isSelf || !!live || !!fresh;

        if (!available) {
            cards += "<div class='trio-card offline'>";
            cards += "<div class='trio-name' style='color:" + roleColors[charRole] + "'>" + name;
            cards += " <span class='role-tag role-" + charRole + "'>" + roleLabels[charRole] + "</span></div>";
            cards += "<div class='trio-stat-row'><span class='trio-status-dot dot-offline'></span>Offline</div>";
            cards += "</div>";
            return;
        }

        var hp = isSelf ? character.hp : (live ? live.hp : (state ? state.hp : 0));
        var maxHp = isSelf ? character.max_hp : (live ? live.max_hp : (state ? state.max_hp : 1));
        var mp = isSelf ? character.mp : (live ? live.mp : (state ? state.mp : 0));
        var maxMp = isSelf ? character.max_mp : (live ? live.max_mp : (state ? state.max_mp : 1));
        var level = isSelf ? character.level : (live ? live.level : (state ? state.level : "?"));
        var atk = isSelf ? character.attack : (live ? live.attack : (state ? state.attack : 0));
        var map = isSelf ? character.map : (live ? live.map : (state ? state.map : "?"));
        var isDead = isSelf ? character.rip : !!(live ? live.rip : state && state.rip);

        var charXp = isSelf ? (character.xp || 0) : (state ? (state.xp || 0) : 0);
        var charMaxXp = isSelf ? (character.max_xp || 1) : (state ? (state.max_xp || 1) : 1);
        var xpPct = Math.round(charXp / charMaxXp * 100);

        var hpPct = maxHp ? Math.round(hp / maxHp * 100) : 0;
        var mpPct = maxMp ? Math.round(mp / maxMp * 100) : 0;

        if (!sessionXpSnapshots[name]) {
            sessionXpSnapshots[name] = {
                startXp: charXp,
                startLevel: level,
                startMaxXp: charMaxXp
            };
        }

        var snap = sessionXpSnapshots[name];
        var ttlStr = "--";
        if (sessionMs > 10000 && typeof level === "number") {
            var levelsGained = (typeof level === "number" && typeof snap.startLevel === "number") ?
                level - snap.startLevel : 0;
            var xpGained;
            if (levelsGained > 0) {
                xpGained = charXp + (charMaxXp * levelsGained) - snap.startXp;
            } else {
                xpGained = charXp - snap.startXp;
            }
            if (xpGained > 0) {
                var xpPerMs = xpGained / sessionMs;
                var xpRemaining = charMaxXp - charXp;
                var msToLevel = xpRemaining / xpPerMs;
                ttlStr = formatDuration(msToLevel);
            }
        }

        var statusDot = "dot-ready";
        var statusText = "Hunting";
        if (isDead) { statusDot = "dot-dead"; statusText = "Dead"; }
        else if (isSelf ? scriptPaused : (state && state.scriptPaused)) {
            statusDot = "dot-paused"; statusText = "Paused";
        }
        else if (!isSelf && !live && fresh) { statusText = "Remote"; }
        else if (isSelf && !setupComplete) { statusDot = "dot-setup"; statusText = "Setting up"; }
        else if (isSelf && maintenanceActive) { statusDot = "dot-maintenance"; statusText = "Town run"; }
        else if (state && !state.readyForParty) { statusDot = "dot-setup"; statusText = "Not ready"; }

        cards += "<div class='trio-card'>";
        cards += "<div class='trio-name' style='color:" + roleColors[charRole] + "'>" + name;
        cards += " <span class='role-tag role-" + charRole + "'>" + roleLabels[charRole] + "</span></div>";

        cards += "<div class='trio-bar-label'>HP " + hp + " / " + maxHp + "</div>";
        cards += "<div class='trio-bar-wrap'><div class='trio-bar' style='width:" + hpPct + "%; background: " +
            (hpPct < 30 ? "#CC3333" : hpPct < 60 ? "#CCAA22" : "#44BB44") + "'></div></div>";

        cards += "<div class='trio-bar-label'>MP " + mp + " / " + maxMp + "</div>";
        cards += "<div class='trio-bar-wrap'><div class='trio-bar' style='width:" + mpPct + "%; background: #3388CC'></div></div>";

        cards += "<div class='trio-bar-label'>XP " + formatBigNum(charXp) + " / " + formatBigNum(charMaxXp) + " (" + xpPct + "%)</div>";
        cards += "<div class='trio-bar-wrap'><div class='trio-bar trio-xp-bar' style='width:" + xpPct + "%'></div></div>";

        cards += "<div class='trio-stat-row'><span class='trio-status-dot " + statusDot + "'></span>" + statusText + "</div>";
        cards += "<div class='trio-stat-row'>Lv <span class='val'>" + level + "</span> &middot; ATK <span class='val'>" + atk + "</span> &middot; " + map + "</div>";
        cards += "<div class='trio-ttl'>Next level: <span class='val'>" + ttlStr + "</span></div>";

        if (isSelf) {
            var hpots = quantity(trioHealthPotion());
            var mpots = quantity(trioManaPotion());
            var slots = character.esize || 0;
            var hpotClass = hpots <= CONFIG.potionRestockAt ? "low" : "ok";
            var mpotClass = mpots <= CONFIG.potionRestockAt ? "low" : "ok";
            var slotClass = slots <= 3 ? "low" : slots <= 8 ? "warn" : "ok";
            cards += "<div class='trio-inv'>";
            cards += "Pots: <span class='" + hpotClass + "'>" + hpots + " HP</span> / <span class='" + mpotClass + "'>" + mpots + " MP</span>";
            cards += " &middot; Slots: <span class='" + slotClass + "'>" + slots + " free</span>";
            cards += "</div>";
        }

        cards += "</div>";
    });

    if (CONFIG.merchant) {
        var merchantName = CONFIG.merchant;
        var merchantLive = trioVisiblePlayer(merchantName);
        var merchantCourier = freshCourierState();
        var merchantStatus = get(MERCHANT_STATE_V3_KEY);
        if (!merchantStatus || merchantStatus.name !== merchantName || !merchantStatus.updatedAt ||
            currentTime - merchantStatus.updatedAt > CONFIG.courierStateMaxAgeMs) merchantStatus = null;
        var merchantVisibleOrFresh = !!merchantLive || !!merchantCourier || !!merchantStatus;
        var merchantHp = merchantLive ? merchantLive.hp : (merchantStatus ? merchantStatus.hp : 0);
        var merchantMaxHp = merchantLive ? merchantLive.max_hp : (merchantStatus ? merchantStatus.max_hp : 1);
        var merchantMp = merchantLive ? merchantLive.mp : (merchantStatus ? merchantStatus.mp : 0);
        var merchantMaxMp = merchantLive ? merchantLive.max_mp : (merchantStatus ? merchantStatus.max_mp : 1);
        var merchantHpPct = merchantMaxHp ? Math.round(merchantHp / merchantMaxHp * 100) : 0;
        var merchantMpPct = merchantMaxMp ? Math.round(merchantMp / merchantMaxMp * 100) : 0;
        var merchantPhase = merchantCourier ? merchantCourier.phase :
            (merchantStatus ? merchantStatus.courierPhase : (merchantLive ? "visible" : "offline"));
        var merchantPhaseLabels = {
            idle: "Ready", visible: "Visible", planning: "Planning route", shopping: "Shopping",
            rendezvous: "Meeting trio", delivering: "Delivering", servicing: "Servicing",
            cleanup: "Cleanup", returning: "Returning gear", changing_server: "Changing server",
            complete: "Complete", interrupted: "Interrupted"
        };
        var merchantStatusText = merchantPhaseLabels[merchantPhase] || merchantPhase;
        var merchantStatusDot = !merchantVisibleOrFresh ? "dot-offline" :
            (merchantPhase === "interrupted" ? "dot-setup" :
                (merchantPhase === "cleanup" || merchantPhase === "returning" ? "dot-maintenance" : "dot-ready"));
        var merchantMap = merchantLive ? merchantLive.map :
            (merchantStatus ? merchantStatus.map : (merchantCourier ? merchantCourier.map : "?"));
        var merchantLevel = merchantLive ? merchantLive.level : (merchantStatus ? merchantStatus.level : "?");
        var merchantAttack = merchantLive ? merchantLive.attack : (merchantStatus ? merchantStatus.attack : "?");
        var merchantSlots = merchantCourier ? merchantCourier.freeSlots :
            (merchantStatus ? merchantStatus.freeSlots : "?");

        cards += "<div class='trio-card" + (merchantVisibleOrFresh ? "" : " offline") + "'>";
        cards += "<div class='trio-name' style='color:#D6A15E'>" + merchantName;
        cards += " <span class='role-tag role-merchant'>MCH</span></div>";
        if (!merchantVisibleOrFresh) {
            cards += "<div class='trio-stat-row'><span class='trio-status-dot dot-offline'></span>Offline</div>";
        } else {
            cards += "<div class='trio-bar-label'>HP " + merchantHp + " / " + merchantMaxHp + "</div>";
            cards += "<div class='trio-bar-wrap'><div class='trio-bar' style='width:" + merchantHpPct +
                "%; background: " + (merchantHpPct < 30 ? "#CC3333" : merchantHpPct < 60 ? "#CCAA22" : "#44BB44") + "'></div></div>";
            cards += "<div class='trio-bar-label'>MP " + merchantMp + " / " + merchantMaxMp + "</div>";
            cards += "<div class='trio-bar-wrap'><div class='trio-bar' style='width:" + merchantMpPct + "%; background: #3388CC'></div></div>";
            cards += "<div class='trio-stat-row'><span class='trio-status-dot " + merchantStatusDot + "'></span>" + merchantStatusText;
            if (merchantCourier && merchantCourier.currentMember) cards += " · " + merchantCourier.currentMember;
            cards += "</div>";
            cards += "<div class='trio-stat-row'>Lv <span class='val'>" + merchantLevel + "</span> &middot; ATK <span class='val'>" +
                merchantAttack + "</span> &middot; " + merchantMap + "</div>";
            cards += "<div class='trio-inv'>Slots: <span class='ok'>" + merchantSlots + " free</span></div>";
        }
        cards += "</div>";
    }

    var monsterInfo = G.monsters[selectedMonster];
    var liveTarget = leaderTargetId ? get_entity(leaderTargetId) : trioNearbyMonster(selectedMonster);
    if (liveTarget && (liveTarget.mtype !== selectedMonster || liveTarget.dead || liveTarget.visible === false)) liveTarget = null;
    var displayedMonster = liveTarget ? liveMonsterCombatStats(liveTarget) : monsterPlanningStats(selectedMonster);
    var monsterName = monsterInfo ? monsterInfo.name : selectedMonster;
    var monsterHp = displayedMonster ? displayedMonster.hp : "?";
    var monsterXp = displayedMonster ? displayedMonster.xp : "?";
    var monsterAtk = displayedMonster ? (displayedMonster.attack || 0) : "?";
    var monsterLevel = liveTarget && Number(liveTarget.level) > 1 ? " · Lv " + liveTarget.level : "";
    var monsterStatsSource = liveTarget ? "LIVE" :
        (monsterObservations[selectedMonster] ? "OBSERVED MAX" : "BASE");
    var mStats = trainingStats[selectedMonster] || { kills: 0, totalMs: 0 };
    var avgKillSec = mStats.kills ? ((mStats.averageMs || mStats.totalMs / mStats.kills) / 1000).toFixed(1) : "--";
    var xpPerSec = mStats.kills && displayedMonster ?
        Math.round(displayedMonster.xp / ((mStats.averageMs || mStats.totalMs / mStats.kills) / 1000)) : "--";
    var measuredRates = measuredFarmRates(selectedMonster);
    var targetTier = monsterTierNumber(selectedMonster);

    var targetHtml = "<div class='trio-section'>";
    targetHtml += "<div class='trio-section-title'>Current Target " +
        "<span style='color:#777;font-size:10px'>&middot; " +
        (monsterMode === "auto" ? autoTargetGoalLabel(autoTargetGoal).toUpperCase() : "MANUAL") +
        (targetTier ? " · TIER " + targetTier : "") + "</span></div>";
    targetHtml += "<div class='trio-target'>";
    targetHtml += "<div><div class='monster-name'>" + monsterName + monsterLevel + "</div>";
    targetHtml += "<div class='monster-detail'>" + monsterStatsSource + " · HP " + monsterHp + " &middot; ATK " + monsterAtk + " &middot; XP " + monsterXp + "</div></div>";
    targetHtml += "<div style='margin-left:auto'>";
    targetHtml += "<div class='trio-stats-grid'>";
    targetHtml += "<span class='trio-label'>Kills</span><span class='trio-value'>" + mStats.kills + "</span>";
    targetHtml += "<span class='trio-label'>Avg kill</span><span class='trio-value'>" + avgKillSec + "s</span>";
    targetHtml += "<span class='trio-label'>XP/sec</span><span class='trio-value'>" + xpPerSec + "</span>";
    if (monsterMode === "auto") {
        if (measuredRates) {
            targetHtml += "<span class='trio-label'>Farm rate</span><span class='trio-value'>" +
                Math.round(measuredRates.xpPerSecond * 60) + " XP/m</span>";
            targetHtml += "<span class='trio-label'></span><span class='trio-value'>" +
                Math.round(measuredRates.goldPerSecond * 60) + " gold/m</span>";
        } else {
            targetHtml += "<span class='trio-label'>Farm rate</span><span class='trio-value'>learning</span>";
        }
    }
    var tracktrixProgress = monsterMode === "auto" && autoTargetGoal === "tracktrix" &&
        typeof trioTracktrixProgress === "function" ? trioTracktrixProgress() : null;
    targetHtml += tracktrixProgress ?
        "<span class='trio-label'>Tracktrix</span><span class='trio-value'>" +
        escapeTrioHtml(tracktrixProgress.ready && tracktrixProgress.tier ?
            Math.floor(tracktrixProgress.score || 0).toLocaleString() + " / " + tracktrixProgress.tier.toLocaleString() :
            tracktrixProgress.reason || "Waiting for Tracktrix") + "</span>" : monsterMode === "auto" ?
        "<span class='trio-label'>To promote</span><span class='trio-value'>" +
            Math.max(0, CONFIG.minimumKillsBeforePromotion - mStats.kills) + " kills</span>" :
        "<span class='trio-label'>Selection</span><span class='trio-value'>Locked</span>";
    targetHtml += "</div></div></div></div>";

    var goldGained = character.gold - sessionStartGold;
    var goldPerMin = sessionMin > 0.5 ? Math.round(goldGained / sessionMin) : 0;
    var xpGainedSelf = (character.xp || 0) - sessionStartXp;
    var levelsGainedSelf = character.level - sessionStartLevel;
    if (levelsGainedSelf > 0) {
        xpGainedSelf = (character.xp || 0) + ((character.max_xp || 0) * levelsGainedSelf) - sessionStartXp;
    }
    var xpPerMin = sessionMin > 0.5 ? Math.round(xpGainedSelf / sessionMin) : 0;
    var killsPerMin = sessionMin > 0.5 ? (sessionTotalKills / sessionMin).toFixed(1) : "0";
    var levelsPerHr = sessionHrs > 0.01 ? (levelsGainedSelf / sessionHrs).toFixed(2) : "0";
    var goldDeltaClass = goldGained > 0 ? "trio-delta-positive" :
        (goldGained < 0 ? "trio-delta-negative" : "trio-delta-neutral");
    var xpDeltaClass = xpGainedSelf > 0 ? "trio-delta-positive" :
        (xpGainedSelf < 0 ? "trio-delta-negative" : "trio-delta-neutral");
    var goldDeltaText = (goldGained > 0 ? "+" : "") + goldGained.toLocaleString();
    var xpDeltaText = (xpGainedSelf > 0 ? "+" : "") + formatBigNum(xpGainedSelf);
    var nextMaint = Math.max(0, Math.round((nextMaintenanceAt - currentTime) / 60000));
    var nextMaintText = maintenanceActive ? "Now" : nextMaint + " min";

    var sessionHtml = "<div class='trio-section'>";
    sessionHtml += "<div class='trio-section-title'>Session Statistics</div>";
    sessionHtml += "<div class='trio-context-grid'>";
    sessionHtml += "<div class='trio-context-item'><span class='trio-context-label'>Uptime</span>" +
        "<span class='trio-context-value'>" + formatDuration(sessionMs) + "</span></div>";
    sessionHtml += "<div class='trio-context-item'><span class='trio-context-label'>Server</span>" +
        "<span class='trio-context-value'>" + server.region + " " + server.id + "</span></div>";
    sessionHtml += "<div class='trio-context-item'><span class='trio-context-label'>Party</span>" +
        "<span class='trio-context-value'>" + (character.party || "None") + "</span></div>";
    sessionHtml += "</div>";

    sessionHtml += "<div class='trio-metric-grid'>";
    sessionHtml += "<div class='trio-metric-card'><div class='trio-metric-label'>Gold</div>" +
        "<div class='trio-metric-value trio-highlight'>" + character.gold.toLocaleString() + "</div>" +
        "<div class='trio-metric-detail'><span class='" + goldDeltaClass + "'>Wallet change " + goldDeltaText + "</span><br>" +
        "<span class='" + goldDeltaClass + "'>" + goldPerMin.toLocaleString() + "/min</span></div></div>";

    sessionHtml += "<div class='trio-metric-card'><div class='trio-metric-label'>Experience</div>" +
        "<div class='trio-metric-value " + xpDeltaClass + "'>" + xpDeltaText + " XP</div>" +
        "<div class='trio-metric-detail'>" + formatBigNum(xpPerMin) + "/min &middot; " +
        levelsGainedSelf + " levels &middot; " + levelsPerHr + "/hr</div></div>";

    sessionHtml += "<div class='trio-metric-card'><div class='trio-metric-label'>Combat</div>" +
        "<div class='trio-metric-value'>" + sessionTotalKills + " kills</div>" +
        "<div class='trio-metric-detail'>" + killsPerMin + "/min &middot; " + sessionDeaths + " deaths</div></div>";

    sessionHtml += "<div class='trio-metric-card'><div class='trio-metric-label'>Maintenance</div>" +
        "<div class='trio-metric-value'>" + nextMaintText + "</div>" +
        "<div class='trio-metric-detail'>Next visit &middot; " + sessionTownTrips + " town trips</div></div>";
    sessionHtml += "</div></div>";

    return css +
        "<div class='trio-panel'>" +
        "<div class='trio-header'>Live Trio Status <span class='sub'>&middot; " + character.name + "</span></div>" +
        "<div class='trio-cards'>" + cards + "</div>" +
        targetHtml +
        sessionHtml +
        "</div>";
}

var trioPanel = null;

var trioPanelInterval = null;

var trioPanelLastHtml = null;

var trioPanelLastRenderAt = 0;

function renderTrioPanelContent(element, force) {
    if (!element || !element.length) return false;
    var timestamp = now();

    if (!force && !_dashboardDirty && timestamp - trioPanelLastRenderAt < 5000) return true;
    var html = buildTrioStatusHtml();
    if (html !== trioPanelLastHtml) {
        element.html(html);
        trioPanelLastHtml = html;
    }
    trioPanelLastRenderAt = timestamp;
    _dashboardDirty = false;
    return true;
}

function refreshDashboardControls() {
    var pauseButton = trioDashboardNativeSelection("#trio_pause");
    if (pauseButton.length) {
        pauseButton.text(scriptPaused ? "PLAY" : "PAUSE");
        pauseButton.css({
            background: scriptPaused ? "#204A2B" : "#4A3518",
            color: scriptPaused ? "#9CFFAE" : "#FFD98A",
            borderColor: scriptPaused ? "#66DD66" : "#CCAA22"
        });
    }

    var switchStatus = trioDashboardNativeSelection("#trio_server_status");
    if (switchStatus.length) {
        var request = recentServerSwitchRequest();
        if (request && request.cancelled) {
            switchStatus.css("color", "#FF7777").text("Cancelled: trio stayed busy");
            trioDashboardNativeSelection("#trio_server_switch").prop("disabled", false);
        } else if (request && request.switchAt) {
            switchStatus.css("color", "#CCAA22").text("All ready; switching...");
        } else if (request) {
            switchStatus.css("color", "#CCAA22").text(serverSwitchReadyCount(request) + "/" +
                serverSwitchExpectedNames().length + " ready");
        }
    }

    var huntButton = trioDashboardNativeSelection("#trio_hunt, #trio_hunt_dashboard");
    if (huntButton.length) {
        var huntName = G.monsters[selectedMonster] ? G.monsters[selectedMonster].name : selectedMonster;
        huntButton.attr("title", "Current target: " + huntName +
            (monsterMode === "auto" ? " (" + autoTargetGoalLabel(autoTargetGoal) + ")" : " (Manual)"));
        huntButton.css({
            background: monsterMode === "auto" ? "#173D46" : "#4A3518",
            color: monsterMode === "auto" ? "#8EF1FF" : "#FFD98A",
            borderColor: monsterMode === "auto" ? "#51D2E1" : "#CCAA22"
        });
    }
}

function openTrioPanel() {
    if (trioPanel) {
        trioPanel.remove();
        trioPanel = null;
        if (trioOptionsPanel) { trioOptionsPanel.remove(); trioOptionsPanel = null; }
        if (trioServerPanel) { trioServerPanel.remove(); trioServerPanel = null; }
        if (trioPanelInterval) { clearInterval(trioPanelInterval); trioPanelInterval = null; }
        return;
    }

    if (trioHuntPanel) {
        closeTrioHuntSubPanel();
        trioHuntPanel.remove();
        trioHuntPanel = null;
    }

    removeTrioDashboardNodes("#trio_float, #trio_hunt_float");

    var html = [
        "<div id='trio_float' style='",
        "  position: fixed; top: 80px; right: 40px; z-index: " + alUiZIndex("panel") + ";",
        "  width: 520px; max-height: 80vh; display: flex; flex-direction: column;",
        "  background: #0d0d1a; border: 2px solid #51D2E1; border-radius: 10px;",
        "  box-shadow: 0 0 30px rgba(81,210,225,0.25);",
        "  font-family: \"Courier New\", monospace;",
        "'>",
        "  <div class='trio_head' style='",
        "    background: linear-gradient(135deg, #111133, #0d0d1a);",
        "    padding: 8px 12px; cursor: move; border-radius: 8px 8px 0 0;",
        "    display: flex; justify-content: space-between; align-items: center;",
        "    border-bottom: 1px solid #333;",
        "    user-select: none; flex-shrink: 0;",
        "  '>",
        "    <span style='color: #51D2E1; font-size: 16px; font-weight: bold;'>Trio Dashboard</span>",
         "    <span style='display:flex;align-items:center;gap:6px'>",
         "      <button id='trio_hunt_dashboard' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;",
         "        border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>HUNT</button>",
         "      <button id='trio_log' style='background:#172f3d;color:#8edfff;border:1px solid #4599bb;",
         "        border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>LOG</button>",
         "      <button id='trio_options' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;",
        "        border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>OPTIONS</button>",
        "      <button id='trio_server' style='background:#173D46;color:#8EF1FF;border:1px solid #51D2E1;",
        "        border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>SERVER</button>",
        "      <button id='trio_pause' style='background:#4A3518;color:#FFD98A;border:1px solid #CCAA22;",
        "        border-radius:4px;padding:3px 8px;cursor:pointer;font:10px \"Courier New\",monospace'>PAUSE</button>",
        "      <span id='trio_close' style='color: #888; font-size: 20px; cursor: pointer; padding: 0 4px;'>&times;</span>",
        "    </span>",
        "  </div>",
        "  <div id='trio_content' style='overflow-y: auto; flex: 1; min-height: 0;'></div>",
        "</div>"
    ].join("\n");

    trioDashboardNativeSelection("body").append(html);
    trioPanel = trioDashboardNativeSelection("#trio_float");

    try { trioPanel.draggable({ handle: ".trio_head", containment: "window" }); } catch (e) {}

    trioDashboardNativeSelection("#trio_close").on("click", function () {
        openTrioPanel();
    });
    trioDashboardNativeSelection("#trio_hunt_dashboard").on("click", openTrioHuntPanel);
    trioDashboardNativeSelection("#trio_log").on("click", openTrioLogPanel);
    trioDashboardNativeSelection("#trio_options").on("click", openTrioOptionsPanel);
    trioDashboardNativeSelection("#trio_server").on("click", openTrioServerPanel);
    trioDashboardNativeSelection("#trio_pause").on("click", toggleTrioPause);
    refreshDashboardControls();

    _dashboardDirty = true;
    trioPanelLastHtml = null;
    trioPanelLastRenderAt = 0;
    renderTrioPanelContent(trioDashboardNativeSelection("#trio_content"), true);
    trioPanelInterval = trioInterval(function () {
        var el = trioDashboardNativeSelection("#trio_content");
        if (el.length) {
            renderTrioPanelContent(el, false);
            refreshDashboardControls();
        } else {
            clearInterval(trioPanelInterval);
            trioPanelInterval = null;
            trioPanel = null;
        }
    }, 2000);
}

function bindTrioDashboardButton() {
    if (TRIO_RUNTIME_HEADLESS) return false;
    try {
        var $ = parent && parent.$;
        if (!$) return false;

        var buttons = $(".codebuttontrio_status");
        if (!buttons.length) return false;

        buttons.each(function () {
            var buttonElement = this;
            var button = $(buttonElement);
            button.removeAttr("onclick");
            button.off(".trioDashboard");
            button.css({ cursor: "pointer", "pointer-events": "auto" });
            buttonElement.onclick = function (event) {
                if (event) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                openTrioPanel();
                return false;
            };
        });
        return true;
    } catch (e) {
        return false;
    }
}

function exposeTrioDashboardLauncher() {
    if (!TRIO_RUNTIME_HEADLESS || !TRIO_METRICS_UI || !TRIO_METRICS_UI.$) return;
    TRIO_METRICS_UI.__trioDashboardToggle = function () { openTrioPanel(); };
    TRIO_METRICS_UI.__trioDashboardReady = true;
}
