"use strict";

/**
 * The realm server closes an address's connections that are not (yet) logged in, oldest first, once a new one makes
 * more than five. The four Hub views count as such, so characters log in one after the other. Idea: Moo's caracAL.
 */
module.exports = function createLoginTurn(grant, timeout_ms = 20000) {
  const queue = [];
  let current = null;
  let timer = null;

  function next() {
    if (current || !queue.length) return;
    current = queue.shift();
    timer = setTimeout(() => release(current), timeout_ms);
    timer.unref?.();
    grant(current);
  }
  function request(proc) {
    if (proc === current || queue.includes(proc)) return;
    queue.push(proc);
    next();
  }
  /** Logged in, disconnected or gone: whichever comes first. */
  function release(proc) {
    const waiting = queue.indexOf(proc);
    if (waiting >= 0) queue.splice(waiting, 1);
    if (proc !== current) return;
    clearTimeout(timer);
    current = null;
    next();
  }
  return { request, release };
};
