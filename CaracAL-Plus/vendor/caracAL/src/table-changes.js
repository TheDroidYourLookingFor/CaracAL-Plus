"use strict";

const text = (value) => value !== null && typeof value === "object" ? JSON.stringify(value) : value;

/** Keeps in mind what a page already has of one table and returns only the values that differ, or null. */
function changedValues(known, data) {
  let changes = null;
  for (const [name, value] of Object.entries(data)) {
    const now = text(value);
    if (now === undefined || known.get(name) === now) continue;
    known.set(name, now);
    (changes ||= {})[name] = value;
  }
  return changes;
}

/** The bot tables of the page are sent twice a second. Each page gets them whole once and then only what changed. */
function sendOnlyChanges(Client) {
  const { sendSetup, removeInterface, createInterface } = Client.prototype;
  Client.prototype.sendSetup = function (structure, data) {
    this.knownTables = new Map();
    return sendSetup.call(this, structure, data);
  };
  Client.prototype.removeInterface = function (ids) {
    for (const id of ids) this.knownTables?.delete(Number(id));
    return removeInterface.call(this, ids);
  };
  Client.prototype.createInterface = function (table) {
    this.knownTables?.delete(Number(table.id));
    return createInterface.call(this, table);
  };
  Client.prototype.sendUpdate = function (tables) {
    if (!this.setupSend) return;
    const changes = {};
    let any = false;
    for (const id of Object.keys(tables)) {
      if (!tables[id]) continue;
      let known = this.knownTables.get(Number(id));
      if (!known) this.knownTables.set(Number(id), known = new Map());
      const changed = changedValues(known, tables[id]);
      if (changed) { changes[id] = changed; any = true; }
    }
    if (any) this.socket.emit("updateBotUI", changes);
  };
}

module.exports = { changedValues, sendOnlyChanges };
