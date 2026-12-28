"use strict";

const WORN = ["helmet", "chest", "pants", "shoes", "gloves", "mainhand", "offhand", "amulet", "ring1", "ring2", "belt", "earring1", "earring2", "cape", "orb", "elixir"];

/** One item in the form of the stored dashboard (caracalV2Item in CaracALPublisher.98.js), so that the page reads both alike. */
function gearItem(item, slot, G) {
  if (!item || typeof item !== "object" || !item.name) return null;
  const { name, skin, q, level, l, b, p, ...metadata } = item;
  const quantity = Number.isFinite(q) ? q : null;
  return { slot, name: String(name), skin: skin || G?.items?.[name]?.skin || null, quantity, q: quantity, level: Number.isFinite(level) ? level : null,
    locked: l === undefined ? null : Boolean(l), bound: b === undefined ? null : Boolean(b), price: Number.isFinite(p) ? p : null, property: typeof p === "string" ? p : null, metadata };
}

/** Returns a function that gives the worn items and the bag when they changed since its last call, and nothing otherwise. */
function gearWatch() {
  let last = "";
  return (character, G) => {
    if (!Array.isArray(character?.items) || !character.slots) return undefined;
    const key = JSON.stringify([character.items, WORN.map((slot) => character.slots[slot] || null)]);
    if (key === last) return undefined;
    last = key;
    const slots = character.items.map((item, slot) => gearItem(item, slot, G));
    const used = slots.filter(Boolean).length;
    return { inventory: { used, capacity: slots.length, free: slots.length - used, slots },
      equipment: Object.fromEntries(WORN.map((slot) => [slot, gearItem(character.slots[slot], null, G)])) };
  };
}

module.exports = { gearWatch };
