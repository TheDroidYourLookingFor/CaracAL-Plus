"use strict";

const fs = require("node:fs");

/**
 * Reads a JSON file that is written anew as a whole. Returns null when there is none. One that holds no sense is copied to "<file>.damaged-<time>" first and
 * then counts as none. Any other failure is thrown: the file may be fine, so it must not be replaced.
 */
function readSaved(file, valid, clock = Date.now) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  try {
    const value = JSON.parse(text);
    if (valid(value)) return value;
  } catch (_) {}
  fs.copyFileSync(file, `${file}.damaged-${clock()}`);
  return null;
}

const PIECE = 100;

/** The text of a record in pieces of 100 entries of each list or table in it. Together they are what JSON.stringify gives for it. */
function* textInPieces(value) {
  let text = "{", first = true;
  for (const key of Object.keys(value)) {
    const part = value[key];
    if (!part || typeof part !== "object" || typeof part.toJSON === "function") {
      const plain = JSON.stringify(part);
      if (plain !== undefined) text += (first ? "" : ",") + JSON.stringify(key) + ":" + plain, first = false;
      continue;
    }
    const list = Array.isArray(part), entries = list ? part.slice() : Object.keys(part);
    text += (first ? "" : ",") + JSON.stringify(key) + ":" + (list ? "[" : "{");
    first = false;
    let between = "";
    for (let from = 0; from < entries.length; from += PIECE) {
      for (const entry of entries.slice(from, from + PIECE)) {
        const one = JSON.stringify(list ? entry : part[entry]);
        if (one === undefined && !list) continue;
        text += between + (list ? one ?? "null" : JSON.stringify(entry) + ":" + one);
        between = ",";
      }
      yield text;
      text = "";
    }
    text += list ? "]" : "}";
  }
  yield text + "}\n";
}

/** Writes a large record to a file anew without holding up everything else: a piece at a time, next to the old file, which it replaces at the end. */
async function writeInPieces(file, value, mode = 0o600) {
  const temporary = `${file}.${process.pid}.part`, handle = await fs.promises.open(temporary, "w", mode);
  try {
    for (const text of textInPieces(value)) await handle.appendFile(text);
  } finally { await handle.close(); }
  await fs.promises.rename(temporary, file);
}

module.exports = { readSaved, textInPieces, writeInPieces };
