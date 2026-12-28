"use strict";

const GLOVES_MS = 2500;
const LIMIT_MS = 6000;

/**
 * Opens what still lies on the ground before a character leaves the game, or it would be lost. For the first moments his own script does it, which puts gold gloves on;
 * after that everything left is opened at once. `tell` gets the number of chests left, 0 when he may go.
 */
function clearChests(game, tell, { now = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const begun = now(), left = () => Object.keys(game.chests || {});
  return (async () => {
    for (;;) {
      const ids = left(), spent = now() - begun;
      if (!ids.length || spent >= LIMIT_MS || game.character?.rip) return tell(0);
      tell(ids.length);
      if (spent >= GLOVES_MS) for (const id of ids) { try { Promise.resolve(game.open_chest(id)).catch(() => {}); } catch (_) {} }
      await wait(250);
    }
  })();
}

/** Waits until the process says that nothing is left. One that does not answer within half a second, or takes longer than the limit, is not waited for. */
function chestsCleared(proc, send, { limit = LIMIT_MS + 1000, answer = 500 } = {}) {
  return new Promise((resolve) => {
    let quiet = null;
    const done = () => { clearTimeout(quiet); clearTimeout(late); proc.removeListener("message", hear); proc.removeListener("exit", done); resolve(); };
    const late = setTimeout(done, limit);
    const hear = (message) => {
      if (message?.type !== "pi_chests") return;
      clearTimeout(quiet);
      if (!message.left) done();
    };
    proc.on("message", hear);
    proc.once("exit", done);
    quiet = setTimeout(done, answer);
    send(proc, { type: "clear_chests" });
  });
}

module.exports = { clearChests, chestsCleared };
