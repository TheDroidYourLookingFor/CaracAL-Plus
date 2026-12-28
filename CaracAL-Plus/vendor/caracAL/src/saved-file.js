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

module.exports = { readSaved };
