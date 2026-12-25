"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
let cacheDirectory;

/** Share compiled dependencies across character processes for this coordinator's lifetime. */
function workerEnvironment() {
  if (!require("node:module").enableCompileCache || process.env.NODE_COMPILE_CACHE ||
      process.env.NODE_DISABLE_COMPILE_CACHE) return process.env;
  try {
    if (!cacheDirectory) {
      cacheDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "caracal-modules-"));
      process.once("exit", () => {
        try { fs.rmSync(cacheDirectory, { recursive: true, force: true }); } catch {}
      });
    }
    return { ...process.env, NODE_COMPILE_CACHE: cacheDirectory };
  } catch {
    return process.env;
  }
}

/** Parse plain game data in the game's own realm. Leave executable variants to the regular script loader. */
function loadGameData(text, context) {
  const source = text.trim();
  if (!source.startsWith("var G={") || !source.endsWith("};") || source.includes("__proto__")) return false;
  let data;
  try {
    data = vm.runInContext("JSON.parse", context)(source.slice(6, -1));
  } catch {
    return false;
  }
  vm.runInContext("var G;", context);
  context.G = data;
  return true;
}

module.exports = { workerEnvironment, loadGameData };
