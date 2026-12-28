"use strict";

const fs = require("node:fs");
const path = require("node:path");

/** Who should play, when each of them last reported, and what must not be cut off now. `members` are { name, expected, connected, reportedAt }. */
function readiness({ members, caveUntil, switching, startedAt, now = Date.now() }) {
  const expected = members.filter((member) => member.expected);
  return { version: 1, at: now, startedAt, expected: expected.map((member) => member.name).sort(),
    online: expected.filter((member) => member.connected && member.reportedAt >= startedAt && now - member.reportedAt < 30000).map((member) => member.name).sort(),
    cave: Number(caveUntil) > now, switching: Boolean(switching) };
}

/** Writes it for tools on the same machine, such as the image update. A reader never sees half of it. */
function writeReady(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(state), { mode: 0o644 });
  fs.renameSync(file + ".tmp", file);
}

module.exports = { readiness, writeReady };
