"use strict";

/**
 * Share in-flight reads as well as completed responses. Keep viewer cookies,
 * request headers and private client responses out of the cache.
 */
module.exports = function publicCache(maxBytes = 64 * 1024 * 1024) {
  const entries = new Map();
  const pending = new Map();
  let bytes = 0;
  function remove(key) {
    bytes -= entries.get(key).value.body.length;
    entries.delete(key);
  }
  return async function read(key, ttl, load) {
    const hit = entries.get(key);
    if (hit && hit.until > Date.now()) return hit.value;
    if (hit) remove(key);
    if (pending.has(key)) {
      const result = await pending.get(key);
      return result.cacheable === false ? load() : result;
    }
    const task = Promise.resolve().then(load).then(value => {
      if (value.cacheable !== false && value.status === 200 && value.body.length <= maxBytes) {
        bytes += value.body.length;
        entries.set(key, { value, until: Date.now() + Math.min(ttl, value.ttl ?? ttl) });
        while (bytes > maxBytes || entries.size > 512) remove(entries.keys().next().value);
      }
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
};
