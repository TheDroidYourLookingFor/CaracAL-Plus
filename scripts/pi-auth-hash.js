"use strict";
const crypto = require("node:crypto");

/** How the password of the pages is kept: only this hash is written to .env. */
function hash_password(password) {
  const salt = crypto.randomBytes(16).toString("base64url");
  const derived = crypto.scryptSync(password, salt, 32, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$16384$8$1$${salt}$${derived.toString("base64url")}`;
}

module.exports = hash_password;
