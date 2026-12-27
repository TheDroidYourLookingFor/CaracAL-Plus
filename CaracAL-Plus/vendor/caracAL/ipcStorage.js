function make_IPC_storage(ident, options = {}) {
  const items = new Map();
  const storage_mode = options.storage_mode || "caracal-native";
  /**
   * Adventure Land's built-in local_cm_logic() refreshes activity<character>
   * heartbeats several times per second. They are only a liveness hint for
   * local chat routing, not durable application state. Keeping them inside
   * each headless client's IPC storage avoids broadcasting and persisting a
   * high-frequency runtime heartbeat through CaracAL's shared JSONL store.
   */
  const is_ephemeral_activity_key = (key) => ident === "ls" && key.startsWith("activity");
  const mock_parent = {
    setItem(_key, _val) {
      if (options.signal?.aborted) return;
      const key = String(_key);
      const val = String(_val);
      if (is_ephemeral_activity_key(key)) return items.set(key, val);
      process.send({
        type: "stor",
        op: "set",
        ident,
        storage_mode,
        data: { [key]: val },
      });
      return items.set(key, val);
    },
    getItem(_key) {
      const key = String(_key);
      return items.has(key) ? items.get(key) : null;
    },
    removeItem(_key) {
      if (options.signal?.aborted) return;
      const key = String(_key);
      if (is_ephemeral_activity_key(key)) {
        items.delete(key);
        return;
      }
      process.send({
        type: "stor",
        op: "del",
        ident,
        storage_mode,
        data: [key],
      });
      items.delete(key);
    },
    clear() {
      if (options.signal?.aborted) return;
      process.send({
        type: "stor",
        op: "clear",
        ident,
        storage_mode,
      });
      items.clear();
    },
    key(n) {
      return Array.from(items.keys())[n];
    },
    get length() {
      return items.size;
    },
  };
  const onMessage = (m) => {
    if (m.type == "stor" && m.ident == ident) {
      if (m.op === "statePrefix") {
        const tail = items.get(m.key)?.slice(-m.length);
        if (tail && require("crypto").createHash("sha256").update(tail).digest("base64") === m.digest) {
          items.set(m.key, m.prefix + tail);
        } else process.send({ type: "stor", op: "restoreState", ident, storage_mode, key: m.key });
        return;
      }
      if (m.op == "set") {
        for (let key in m.data) {
          items.set(key, m.data[key]);
        }
      }
      if (m.op == "del") {
        for (let key of m.data) {
          items.delete(key);
        }
      }
      if (m.op == "clear") {
        items.clear();
      }
    }
  };
  process.on("message", onMessage);
  options.signal?.addEventListener("abort", () => {
    process.off("message", onMessage);
    items.clear();
  }, { once: true });

  process.send({
    type: "stor",
    op: "init",
    ident,
    storage_mode,
  });

  return new Proxy(Object.create(mock_parent), {
    get: function (oTarget, sKey) {
      return sKey in mock_parent ? mock_parent[sKey] : mock_parent.getItem(sKey);
    },
    set: function (oTarget, sKey, vValue) {
      if (sKey == "length") return true;
      mock_parent.setItem(sKey, vValue);
      return true;
    },
    deleteProperty: function (oTarget, sKey) {
      if (sKey in mock_parent) {
        return true;
      }
      mock_parent.removeItem(sKey);
      return true;
    },
    /** return contents but not base keys */
    ownKeys: function (oTarget, sKey) {
      return Array.from(items.keys()).filter((key) => !(key in mock_parent));
    },
    has: function (oTarget, sKey) {
      return sKey in mock_parent || items.has(sKey);
    },
    getOwnPropertyDescriptor: function (oTarget, sKey) {
      if (sKey in mock_parent) {
        return undefined;
      }
      if (!items.has(sKey)) {
        return undefined;
      }
      return {
        value: mock_parent.getItem(sKey),
        writable: true,
        enumerable: true,
        configurable: true,
      };
    },
  });
}

exports.make_IPC_storage = make_IPC_storage;
