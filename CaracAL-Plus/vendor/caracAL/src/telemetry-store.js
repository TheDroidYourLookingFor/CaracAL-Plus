"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MONTHS = 3;
const FIELDS = ["damage", "base", "burn", "blast", "cleave", "damageReturn", "reflect", "heal", "manaSteal", "xp", "gold", "kills", "deaths", "chests"];
const known = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);

/**
 * The lasting totals of every character, added up from what the characters' processes report. A process starts at zero, so only the growth since its
 * last report counts, and a report that comes late or twice adds nothing. Written once a minute and at the end; a damaged file is set aside, never overwritten.
 */
module.exports = function telemetryStore(file, { saveEvery = 60000, clock = Date.now } = {}) {
  let data = null, dirty = false, savedAt = clock(), error = "";
  const visits = new Map();

  function load() {
    if (data) return data;
    data = { version: 1, characters: {} };
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch { return data; }
    try {
      const saved = JSON.parse(text);
      if (saved?.version !== 1 || !saved.characters || typeof saved.characters !== "object") throw new Error("unknown content");
      data = saved;
    } catch (reason) {
      error = reason.message;
      fs.renameSync(file, `${file}.damaged-${clock()}`);
    }
    return data;
  }

  function save() {
    if (!dirty) return;
    savedAt = clock();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
    dirty = false;
    error = "";
  }

  function grow(target, now, before) {
    for (const [name, value] of Object.entries(now || {})) {
      const more = known(value) - known(before?.[name]);
      if (more > 0) target[name] = known(target[name]) + more;
    }
  }

  function add(name, report) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(name) || !report?.visit) return null;
    const characters = load().characters;
    const total = characters[name] ??= { startedAt: report.at, ...Object.fromEntries(FIELDS.map((field) => [field, 0])), largestGold: 0, mobs: {}, items: {}, months: {} };
    const seen = visits.get(name), before = seen?.visit === report.visit ? seen : null;
    if (before && report.at <= before.at) return total;
    const month = new Date(report.at).toISOString().slice(0, 7), share = total.months[month] ??= { gold: 0, xp: 0, kills: 0, items: {}, since: report.at };
    for (const field of FIELDS) {
      const more = known(report[field]) - known(before?.[field]);
      if (!(more > 0)) continue;
      total[field] = known(total[field]) + more;
      if (field in share) share[field] += more;
    }
    total.largestGold = Math.max(known(total.largestGold), known(report.largestGold));
    grow(total.mobs, report.mobs, before?.mobs);
    grow(total.items, report.items, before?.items);
    grow(share.items, report.items, before?.items);
    for (const old of Object.keys(total.months).sort().slice(0, -MONTHS)) delete total.months[old];
    total.updatedAt = report.at;
    visits.set(name, report);
    dirty = true;
    if (clock() - savedAt >= saveEvery) try { save(); } catch (reason) { error = reason.message; savedAt = clock(); }
    return total;
  }

  return { add, save, get: (name) => load().characters[name] || null, status: () => ({ error, unsaved: dirty, savedAt, characters: Object.keys(load().characters) }) };
};
