const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { entries } = Object;

class FileStoredKeyValues {
  static #LOCK_STALE_MS = 120000;
  static #LOCK_RETRY_MS = 5;
  static #LOCK_WAIT_MS = 180000;
  #main_path;
  #replacer_path;
  #lock_path;
  #backend;
  #main_signature;
  #refactorTask;
  #isLive;
  #waiting = new Set();
  #generation = 0;

  constructor(
    main_path = "garage.jsonl",
    replacer_path = "garage.new.jsonl",
    refactor_interval = 30e3,
    is_live = () => false,
  ) {
    this.#isLive = is_live;
    if (main_path === replacer_path) {
      throw new Error(
        `Please choose different main path and replacer path: ${main_path}`,
      );
    }
    this.#main_path = main_path;
    this.#replacer_path = replacer_path;
    this.#lock_path = `${replacer_path}.lock`;
    this.#backend = new Map();
    this.#main_signature = null;
    this.#initializeStore();
    this.#refactorTask = setInterval(() => this.refactor(), refactor_interval);
    this.refactor();
  }

  #checkFileExistence(path) {
    let handle = null;
    try {
      handle = fs.openSync(path, "r");
    } catch (err) {
      return false;
    } finally {
      if (handle !== null) {
        fs.closeSync(handle);
      }
    }
    return true;
  }

  #readFromDisk(locked = false) {
    const backend = new Map();
    if (!this.#checkFileExistence(this.#main_path)) {
      this.#backend = backend;
      this.#main_signature = null;
      return;
    }
    const input = fs.readFileSync(this.#main_path);
    const contents = input.toString("utf8");
    const lines = contents.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (!line.length) continue;
      let record;
      try {
        record = entries(JSON.parse(line))[0];
        if (!record) throw new Error("Empty storage record");
      } catch (error) {
        if (!(error instanceof SyntaxError) || !locked || index !== lines.length - 1 || contents.endsWith("\n")) throw error;
        const backup = `${this.#main_path}.damaged-${randomUUID()}`;
        const backupHandle = fs.openSync(backup, "wx", 0o600);
        try {
          fs.writeFileSync(backupHandle, input);
          fs.fsyncSync(backupHandle);
        } finally {
          fs.closeSync(backupHandle);
        }
        if (process.platform !== "win32") {
          const directoryHandle = fs.openSync(path.dirname(backup), "r");
          try { fs.fsyncSync(directoryHandle); } finally { fs.closeSync(directoryHandle); }
        }
        const lastNewline = input.lastIndexOf(10);
        fs.truncateSync(this.#main_path, lastNewline + 1);
        break;
      }
      const [key, value] = record;
      if (value === null) backend.delete(key);
      else backend.set(key, value);
    }
    if (locked && contents.length && !contents.endsWith("\n") && fs.statSync(this.#main_path).size === input.length) {
      fs.appendFileSync(this.#main_path, "\n");
    }
    this.#backend = backend;
    this.#main_signature = this.#readMainSignature();
  }

  #readMainSignature() {
    try {
      const stat = fs.statSync(this.#main_path);
      return `${stat.ino}:${stat.size}:${stat.mtimeMs}`;
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  /** Another process may have written the file. Live values that are not in it yet are kept. */
  #refreshFromDiskIfChanged() {
    if (this.#readMainSignature() === this.#main_signature) return;
    const waiting = [...this.#waiting].map((key) => [key, this.#backend.get(key)]);
    this.#readFromDisk(true);
    this.#generation++;
    for (const [key, value] of waiting) this.#backend.set(key, value);
  }

  #acquireLock() {
    const directory = path.dirname(this.#lock_path);
    fs.mkdirSync(directory, { recursive: true });
    for (let attempt = 0; attempt < FileStoredKeyValues.#LOCK_WAIT_MS / FileStoredKeyValues.#LOCK_RETRY_MS; attempt += 1) {
      try {
        return fs.openSync(this.#lock_path, "wx", 0o600);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        try {
          const lock = fs.statSync(this.#lock_path);
          if (Date.now() - lock.mtimeMs > FileStoredKeyValues.#LOCK_STALE_MS) {
            fs.unlinkSync(this.#lock_path);
            continue;
          }
        } catch (lockError) {
          if (lockError.code !== "ENOENT") throw lockError;
          continue;
        }
        Atomics.wait(
          new Int32Array(new SharedArrayBuffer(4)),
          0,
          0,
          FileStoredKeyValues.#LOCK_RETRY_MS,
        );
      }
    }
    throw new Error(`Timed out waiting for storage lock: ${this.#lock_path}`);
  }

  #releaseLock(handle) {
    try {
      fs.closeSync(handle);
    } finally {
      try {
        fs.unlinkSync(this.#lock_path);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }

  #withLock(callback) {
    const lockHandle = this.#acquireLock();
    try {
      return callback();
    } finally {
      this.#releaseLock(lockHandle);
    }
  }

  #initializeStore() {
    this.#withLock(() => {
      if (
        this.#checkFileExistence(this.#replacer_path) &&
        !this.#checkFileExistence(this.#main_path)
      ) {
        fs.renameSync(this.#replacer_path, this.#main_path);
      }
      if (!this.#checkFileExistence(this.#main_path)) {
        fs.mkdirSync(path.dirname(this.#main_path), { recursive: true });
        fs.writeFileSync(this.#main_path, "", { encoding: "utf8" });
      }
      this.#readFromDisk(true);
    });
  }

  refactor() {
    this.#withLock(() => {
      if (
        this.#checkFileExistence(this.#replacer_path) &&
        !this.#checkFileExistence(this.#main_path)
      ) {
        fs.renameSync(this.#replacer_path, this.#main_path);
      }
      if (!this.#checkFileExistence(this.#main_path)) {
        fs.mkdirSync(path.dirname(this.#main_path), { recursive: true });
        fs.writeFileSync(this.#main_path, "", { encoding: "utf8" });
      }
      this.#refreshFromDiskIfChanged();
      const k_v_list = [];
      for (const [key, value] of this.#backend.entries()) {
        k_v_list.push(JSON.stringify({ [key]: value }) + "\n");
      }
      fs.writeFileSync(this.#replacer_path, k_v_list.join(""), {
        encoding: "utf8",
      });
      try {
        fs.renameSync(this.#replacer_path, this.#main_path);
      } catch (error) {
        if (!(["EEXIST", "EPERM", "ENOTEMPTY"].includes(error.code))) throw error;
        fs.unlinkSync(this.#main_path);
        fs.renameSync(this.#replacer_path, this.#main_path);
      }
      this.#main_signature = this.#readMainSignature();
      this.#waiting.clear();
    });
  }

  /** Writes the live values that have only been kept in memory so far. */
  flush() {
    if (this.#waiting.size) this.refactor();
  }

  close() {
    clearInterval(this.#refactorTask);
    this.flush();
  }

  /** i dont guarantee functionality if you set values that are not strings */
  set(key, value) {
    if (this.#isLive(key)) {
      if (this.#backend.get(key) !== value) {
        this.#backend.set(key, value);
        this.#generation++;
        this.#waiting.add(key);
      }
      return this;
    }
    return this.#withLock(() => {
      this.#refreshFromDiskIfChanged();
      if (this.#backend.get(key) !== value) {
        fs.appendFileSync(this.#main_path, JSON.stringify({ [key]: value }) + "\n", {
          encoding: "utf8",
        });
        this.#backend.set(key, value);
        this.#generation++;
        this.#main_signature = this.#readMainSignature();
      }
      return this;
    });
  }

  delete(key) {
    return this.#withLock(() => {
      this.#refreshFromDiskIfChanged();
      fs.appendFileSync(this.#main_path, JSON.stringify({ [key]: null }) + "\n", {
        encoding: "utf8",
      });
      if (this.#backend.delete(key)) this.#generation++;
      this.#waiting.delete(key);
      this.#main_signature = this.#readMainSignature();
      return this;
    });
  }

  clear() {
    return this.#withLock(() => {
      this.#refreshFromDiskIfChanged();
      const tombstones = Array.from(this.#backend.keys(), (key) =>
        JSON.stringify({ [key]: null }),
      );
      if (tombstones.length) {
        fs.appendFileSync(this.#main_path, tombstones.join("\n") + "\n", {
          encoding: "utf8",
        });
      }
      if (this.#backend.size) this.#generation++;
      this.#backend.clear();
      this.#waiting.clear();
      this.#main_signature = this.#readMainSignature();
      return this;
    });
  }

  get(key) {
    return this.#backend.get(key);
  }

  get generation() {
    return this.#generation;
  }

  entries() {
    return this.#backend.entries();
  }
}

module.exports = FileStoredKeyValues;
