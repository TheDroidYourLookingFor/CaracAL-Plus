const fs = require("node:fs");
const os = require("node:os");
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
  #retryTask = null;
  #base = 0;
  #journal = 0;
  #stats = { compactions: 0, appends: 0, deferred: 0, failed: 0, waited: 0, longestLock: 0, longestCompaction: 0 };
  #isLive;
  #waiting = new Set();
  #toldAt = 0;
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
    this.#refactorTask = setInterval(() => this.#tidy(0), refactor_interval);
    this.refactor();
  }

  /** False only when there is no such file. A file that cannot be read at the moment is not a missing one. */
  #checkFileExistence(path) {
    try {
      fs.closeSync(fs.openSync(path, "r"));
      return true;
    } catch (error) {
      if (error.code === "ENOENT") return false;
      throw error;
    }
  }

  /** Makes sure that there is a main file: the one of an interrupted change, else an empty one. Never touches one that is there. */
  #ensureMain() {
    if (this.#checkFileExistence(this.#main_path)) return;
    const left = [this.#replacer_path, `${this.#main_path}.old`].find((path) => this.#checkFileExistence(path));
    if (left) return fs.renameSync(left, this.#main_path);
    fs.mkdirSync(path.dirname(this.#main_path), { recursive: true });
    fs.closeSync(fs.openSync(this.#main_path, "wx"));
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
        } catch (failure) {
          fs.closeSync(backupHandle);
          fs.unlinkSync(backup);
          throw failure;
        }
        fs.closeSync(backupHandle);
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
    for (const [key, value] of waiting) {
      if (value === undefined) this.#backend.delete(key);
      else this.#backend.set(key, value);
    }
  }

  /** True when the process that holds the lock ran on this machine and is not there any more, as after a crash. */
  #ownerIsGone() {
    try {
      const owner = JSON.parse(fs.readFileSync(this.#lock_path, "utf8"));
      if (owner.host !== os.hostname() || !(owner.pid > 0) || owner.pid === process.pid) return false;
      process.kill(owner.pid, 0);
      return false;
    } catch (error) {
      return error.code === "ESRCH";
    }
  }

  /** With `once` it does not wait and returns null while another process has the lock. */
  #acquireLock(once = false) {
    const directory = path.dirname(this.#lock_path);
    fs.mkdirSync(directory, { recursive: true });
    for (let attempt = 0; attempt < FileStoredKeyValues.#LOCK_WAIT_MS / FileStoredKeyValues.#LOCK_RETRY_MS; attempt += 1) {
      try {
        const handle = fs.openSync(this.#lock_path, "wx", 0o600);
        try { fs.writeSync(handle, JSON.stringify({ host: os.hostname(), pid: process.pid })); }
        catch (error) {
          this.#releaseLock(handle);
          throw error;
        }
        return handle;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        if (once) return null;
        try {
          const lock = fs.statSync(this.#lock_path);
          if (Date.now() - lock.mtimeMs > FileStoredKeyValues.#LOCK_STALE_MS || attempt % 50 === 0 && this.#ownerIsGone()) {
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

  #withLock(callback, once = false) {
    const asked = performance.now(), lockHandle = this.#acquireLock(once);
    if (lockHandle === null) return false;
    const waited = performance.now() - asked;
    if (waited > 4) this.#stats.waited += 1;
    this.#stats.longestLock = Math.max(this.#stats.longestLock, waited);
    try {
      return callback();
    } finally {
      this.#releaseLock(lockHandle);
    }
  }

  #initializeStore() {
    this.#withLock(() => {
      this.#ensureMain();
      this.#readFromDisk(true);
    });
  }

  /**
   * The regular upkeep. The file is written anew only when what was added to it is as large as the rest; until then the live values are added too, and
   * without any change nothing is written. It never waits for another process: it tries again soon, and an error leaves everything for the next time.
   */
  #tidy(attempt) {
    if (this.#retryTask) clearTimeout(this.#retryTask);
    this.#retryTask = null;
    let done = false;
    try {
      let size = this.#journal;
      for (const key of this.#waiting) size += this.#backend.get(key)?.length || 0;
      done = size > this.#base ? this.refactor(true) : this.#appendWaiting(true);
      if (done === false) this.#stats.deferred += 1;
    } catch (error) {
      this.#stats.failed += 1;
      console.error("Storage upkeep failed, it is tried again:", error.message);
    }
    if (done === false && attempt < 5) {
      this.#retryTask = setTimeout(() => this.#tidy(attempt + 1), 1000 * 2 ** attempt);
      this.#retryTask.unref?.();
    }
    return done;
  }

  #append(text) {
    fs.appendFileSync(this.#main_path, text, { encoding: "utf8" });
    this.#journal += Buffer.byteLength(text);
    this.#stats.appends += 1;
  }

  /** Adds the live values that are only in memory to the file. */
  #appendWaiting(once = false) {
    if (!this.#waiting.size) return true;
    return this.#withLock(() => {
      this.#ensureMain();
      this.#refreshFromDiskIfChanged();
      this.#append([...this.#waiting].map((key) => JSON.stringify({ [key]: this.#backend.get(key) ?? null }) + "\n").join(""));
      this.#waiting.clear();
      this.#main_signature = this.#readMainSignature();
      return true;
    }, once);
  }

  /** Writes the file anew with one line per key. With `once` it returns false instead of waiting for the lock. */
  refactor(once = false) {
    const started = performance.now();
    return this.#withLock(() => {
      this.#ensureMain();
      this.#refreshFromDiskIfChanged();
      const k_v_list = [];
      for (const [key, value] of this.#backend.entries()) {
        k_v_list.push(JSON.stringify({ [key]: value }) + "\n");
      }
      const text = k_v_list.join("");
      fs.writeFileSync(this.#replacer_path, text, {
        encoding: "utf8",
      });
      try {
        fs.renameSync(this.#replacer_path, this.#main_path);
      } catch (error) {
        if (!(["EEXIST", "EPERM", "ENOTEMPTY"].includes(error.code))) throw error;
        const old = `${this.#main_path}.old`;
        fs.renameSync(this.#main_path, old);
        try {
          fs.renameSync(this.#replacer_path, this.#main_path);
        } catch (failure) {
          fs.renameSync(old, this.#main_path);
          throw failure;
        }
        fs.unlinkSync(old);
      }
      this.#main_signature = this.#readMainSignature();
      this.#waiting.clear();
      this.#base = Buffer.byteLength(text);
      this.#journal = 0;
      this.#stats.compactions += 1;
      this.#stats.longestCompaction = Math.max(this.#stats.longestCompaction, performance.now() - started);
      return true;
    }, once);
  }

  /** What the upkeep cost since the start: times in milliseconds, sizes in bytes. */
  get stats() {
    return { ...this.#stats, bytes: this.#base, journal: this.#journal };
  }

  /** Writes the live values that have only been kept in memory so far. */
  flush() {
    this.#appendWaiting();
  }

  close() {
    clearInterval(this.#refactorTask);
    clearTimeout(this.#retryTask);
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
    try {
      return this.#withLock(() => {
        this.#refreshFromDiskIfChanged();
        if (this.#backend.get(key) !== value) {
          this.#append(JSON.stringify({ [key]: value }) + "\n");
          this.#backend.set(key, value);
          this.#waiting.delete(key);
          this.#generation++;
          this.#main_signature = this.#readMainSignature();
        }
        return this;
      });
    } catch (error) { return this.#keepForLater(key, value, error); }
  }

  /** The disk is full or busy: the change stays in memory, counts as not saved and goes into the file with the next upkeep. */
  #keepForLater(key, value, error) {
    if (value === undefined) this.#backend.delete(key);
    else this.#backend.set(key, value);
    this.#generation++;
    this.#waiting.add(key);
    this.#stats.failed += 1;
    if (Date.now() - this.#toldAt > 60000) {
      this.#toldAt = Date.now();
      console.error("Storage could not be written, the change is kept in memory and tried again:", error.message);
    }
    return this;
  }

  /** True while a change is only in memory. */
  unsaved(key) {
    return this.#waiting.has(key);
  }

  delete(key) {
    try {
      return this.#withLock(() => {
        this.#refreshFromDiskIfChanged();
        this.#append(JSON.stringify({ [key]: null }) + "\n");
        if (this.#backend.delete(key)) this.#generation++;
        this.#waiting.delete(key);
        this.#main_signature = this.#readMainSignature();
        return this;
      });
    } catch (error) { return this.#keepForLater(key, undefined, error); }
  }

  clear() {
    return this.#withLock(() => {
      this.#refreshFromDiskIfChanged();
      const tombstones = Array.from(this.#backend.keys(), (key) =>
        JSON.stringify({ [key]: null }),
      );
      if (tombstones.length) {
        this.#append(tombstones.join("\n") + "\n");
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
