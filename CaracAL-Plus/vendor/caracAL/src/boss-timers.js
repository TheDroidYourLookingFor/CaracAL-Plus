"use strict";

const labels = {
  franky: "Franky", icegolem: "Ice Golem", crabxx: "Giga Crab", horseman: "Headless Horseman",
  snowman: "Snowman", grinch: "Grinch", rudolph: "Rudolph", mrpumpkin: "Mr. Pumpkin",
  mrgreen: "Mr. Green", slenderman: "Slenderman", dragold: "Dragold", tiger: "Tiger",
  wabbit: "Wabbit", pinkgoo: "Love Goo"
};
function timestamp(value) {
  const at = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(at) && at > 1e12 ? at : null;
}

function readBossTimers(game, now = Date.now()) {
  const info = game.S;
  const schedule = info?.schedule;
  if (!info || !game.socket?.connected || !schedule?.realm) return null;
  const clock = typeof game.schedule_now === "function" ? game.schedule_now() : now;
  const events = [...(schedule.events || []), ...(schedule.repeats || [])];
  const bosses = [];
  for (const [id, name] of Object.entries(labels)) {
    const status = info[id];
    const lineup = events.filter(e => e.event === id && timestamp(e.at)).sort((a,b) => a.at - b.at);
    const live = status?.live === true;
    const spawn = !live && timestamp(status?.spawn);
    const next = lineup.find(e => e.status === "scheduled" && e.at > clock);
    const slot = lineup.find(e => e.status === "live");
    if (!live && !spawn && !next && !slot && !["franky","icegolem","crabxx"].includes(id)) continue;
    bosses.push({
      id, name, live, next: spawn || next?.at || null, respawn: !!spawn,
      start: live ? timestamp(slot?.started || slot?.at) : null,
      end: live ? timestamp(status.end) : null,
      map: live && typeof status.map === "string" ? status.map : null,
      hp: live && Number.isFinite(status.hp) ? status.hp : null,
      maxHp: live && Number.isFinite(status.max_hp) ? status.max_hp : null
    });
  }
  const calendar = (schedule.events || []).filter(e => timestamp(e.at) && (e.status === "live" || e.status === "scheduled" && e.at > clock))
    .sort((a,b) => a.at - b.at).slice(0, 60).map(e => ({ event: String(e.event), at: e.at, live: e.status === "live" }));
  const repeats = (schedule.repeats || []).filter(e => timestamp(e.at)).map(e => ({ event: String(e.event), at: e.at, every: Number(e.every) || 0 }));
  return { realm: String(schedule.realm), clock, bosses, calendar, repeats };
}

/** Coalesce characters on the same realm. Drop stopped and stale sources. */
function timerSnapshot(reports, now = Date.now()) {
  const realms = new Map();
  for (const { at, report } of reports.values()) {
    if (now - at > 20000 || realms.get(report.realm)?.at >= at) continue;
    realms.set(report.realm, { ...report, at, clock: report.clock + now - at });
  }
  return [...realms.values()];
}
module.exports = { readBossTimers, timerSnapshot };
