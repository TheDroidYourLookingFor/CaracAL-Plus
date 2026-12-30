"use strict";

const WORN = ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand", "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb", "elixir"];

/** One item in the form of the stored dashboard, so that the page reads both alike. */
function gearItem(item, slot, G) {
  if (!item || typeof item !== "object" || !item.name) return null;
  const { name, skin, q, level, l, b, p, ...metadata } = item;
  const quantity = Number.isFinite(q) ? q : null;
  return { slot, name: String(name), skin: skin || G?.items?.[name]?.skin || null, quantity, q: quantity, level: Number.isFinite(level) ? level : null,
    locked: l === undefined ? null : Boolean(l), bound: b === undefined ? null : Boolean(b), price: Number.isFinite(p) ? p : null, property: typeof p === "string" ? p : null, metadata };
}

/** Returns a function that gives the worn items and the bag when they changed since its last call, and nothing otherwise. */
function gearWatch(changes, now = Date.now) {
  let due = 0, owner;
  let last = "";
  return (character, G) => {
    if (!Array.isArray(character?.items) || !character.slots) return undefined;
    if (changes) {
      const time = now();
      if (owner === character && !changes.gear && time < due) return;
      if (owner !== character) last = "";
      owner = character;
      changes.gear = false;
      due = time + 1000;
    }
    const key = JSON.stringify([character.items, WORN.map((slot) => character.slots[slot] || null)]);
    if (key === last) return undefined;
    last = key;
    const slots = character.items.map((item, slot) => gearItem(item, slot, G));
    const used = slots.filter(Boolean).length;
    return { inventory: { used, capacity: slots.length, free: slots.length - used, slots },
      equipment: Object.fromEntries(WORN.map((slot) => [slot, gearItem(character.slots[slot], null, G)])) };
  };
}

/** Returns a function that gives the bank when something in it changed. It reconciles periodically while inside, and once more when he has left. */
function bankWatch(now = Date.now, changes) {
  let last = "", at = 0, held = null;
  return (character, G) => {
    const inside = character?.bank, bank = inside || held;
    const entering = inside && !held;
    held = inside || null;
    if (!bank || typeof bank !== "object" || inside && !entering && now() - at < (changes && !changes.bank ? 1000 : 250)) return undefined;
    if (changes) changes.bank = false;
    at = now();
    const key = JSON.stringify(bank);
    if (key === last) return undefined;
    last = key;
    const tabs = Object.keys(bank).filter((name) => /^items\d+$/.test(name) && Array.isArray(bank[name])).sort((a, b) => a.slice(5) - b.slice(5)).map((name) => {
      const slots = Array.from({ length: Math.max(42, bank[name].length) }, (_, slot) => {
        const item = gearItem(bank[name][slot], slot, G);
        if (item) delete item.price;
        return item;
      });
      return { name, index: Number(name.slice(5)), capacity: slots.length, used: slots.filter(Boolean).length, slots };
    });
    return tabs.length ? { gold: Number.isFinite(bank.gold) ? bank.gold : null, tabs, raw: bank } : undefined;
  };
}

module.exports = { gearItem, gearWatch, bankWatch };
