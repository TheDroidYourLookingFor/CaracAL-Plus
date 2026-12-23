"use strict";

/** Serialized into the Merchant runner by CharacterThread. No browser-provided code or destinations. */
module.exports = function bankSort(statusOnly) {
  if (character.ctype !== "merchant" || typeof startAction !== "function" || typeof mrt === "undefined")
    throw new Error("Merchant automation is not running");
  if (statusOnly || mrt.bankSort?.running) return { sort: mrt.bankSort || null };
  const job = mrt.bankSort = { running:true, message:"Waiting for the Merchant", moves:0 };
  const owner = merchantOperationOwner();
  const report = message => { job.message = message; setMerchantStep(message); };
  const fail = message => { throw new Error(message); };
  async function sort() {
    report("Traveling to the bank");
    await merchantRefreshBank("banking", owner);
    merchantOperationCheckpoint(owner);
    if (character.map !== "bank" || !character.bank) fail("Bank not available");
    const defs = G.items;
    const slots = [];
    const packs = Object.keys(character.bank).filter(key => /^items[0-7]$/.test(key) &&
      Array.isArray(character.bank[key])).sort();
    for (const pack of packs) {
      for (let index = 0; index < 42; index++) {
        const item = character.bank[pack][index];
        if (item?.b || item?.name === "placeholder" || (item && !defs[item.name])) continue;
        slots.push({ pack, index, item });
      }
    }
    if (!slots.length) fail("No accessible bank tabs");
    /** Compare server-stable fields only. Inventory bookkeeping (m/v) changes on deposit. */
    const key = item => item ? JSON.stringify([item.name,item.level || 0,item.q || 1,item.stat_type,item.p,item.l,item.rid,item.data,item.ps,!!item.acl]) : "";
    const bag = character.items.slice(0, character.isize || 42).findIndex(i => !i);
    const check = () => {
      merchantOperationCheckpoint(owner);
      if (character.map !== "bank" || !character.bank || character.rip) fail("Merchant left the bank");
    };
    const read = slot => key(character.bank[slot.pack]?.[slot.index]);
    const spare = character.items.slice(0, character.isize || 42).findIndex((item,i) => !item && i !== bag);
    const capacity = item => defs[item.name].s === true ? 9999 : Number(defs[item.name].s);
    const stackKey = item => JSON.stringify([item.name, item.level || 0, item.stat_type, item.data,
      !!item.acl, item.p, item.ps]);
    const groups = new Map();
    for (const slot of slots) {
      const item = slot.item;
      if (!item || item.l || item.v || !(item.q > 0 && item.q < capacity(item))) continue;
      const group = stackKey(item);
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(slot);
    }
    let freed = 0, needsSpace = false;
    async function confirmed(action, matches) {
      await merchantAwait("Combine stacks", action, owner);
      for (let i = 0; i < 25; i++) {
        check();
        if (matches()) {
          job.moves++;
          if (job.moves % 5 === 0) await sleep(160);
          return;
        }
        await sleep(100);
      }
      fail("Bank did not confirm the stack change");
    }
    const at = slot => character.bank[slot.pack][slot.index];
    async function combine(target, source, amount) {
      check();
      const a = target.item, b = source.item;
      const part = { ...b, q:amount };
      const remainder = b.q === amount ? null : { ...b, q:b.q - amount };
      const result = { ...a, q:a.q + amount };
      if (read(target) !== key(a) || read(source) !== key(b)) fail("Bank changed before merging");
      if (!remainder && target.pack === source.pack) {
        await confirmed(bank_swap(target.pack, source.index, target.index),
          () => !at(source) && read(target) === key(result));
      } else {
        if (bag < 0 || character.items[bag] || (remainder && character.items[spare]))
          fail("Merchant needs free bag space");
        const first = character.bank[target.pack].findIndex((item,i) =>
          !(target.pack === source.pack && i === source.index) && item && can_stack(item, part));
        if (first !== target.index) fail("Unexpected stack destination");
        await confirmed(bank_retrieve(source.pack, source.index, bag),
          () => !at(source) && key(character.items[bag]) === key(b));
        let index = bag;
        if (remainder) {
          await confirmed(split(bag, amount),
            () => key(character.items[bag]) === key(remainder) && key(character.items[spare]) === key(part));
          if (at(source)) fail("Source slot changed");
          await confirmed(bank_store(bag, source.pack, source.index),
            () => !character.items[bag] && read(source) === key(remainder));
          index = spare;
        }
        if (read(target) !== key(a) || key(character.items[index]) !== key(part))
          fail("Stack changed before deposit");
        await confirmed(bank_store(index, target.pack),
          () => !character.items[index] && read(target) === key(result));
      }
      target.item = at(target);
      source.item = at(source);
      if (!remainder) freed++;
      report("Combining stacks · " + freed + " slots freed");
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const limit = capacity(group[0].item);
      const minimum = Math.ceil(group.reduce((sum, s) => sum + s.item.q, 0) / limit);
      let occupied = group.length;
      for (const target of group) {
        while (occupied > minimum && target.item && target.item.q < limit) {
          const space = limit - target.item.q;
          const candidates = group.filter(s => s !== target && s.item && s.item.q < limit &&
            can_stack(target.item, { ...s.item, q:Math.min(space, s.item.q) }));
          const source = candidates.filter(s => s.item.q <= space)
            .sort((x,y) => y.item.q - x.item.q)[0] || candidates[0];
          if (!source) break;
          const amount = Math.min(space, source.item.q);
          if (amount < source.item.q && spare < 0) { needsSpace = true; break; }
          if (amount === source.item.q) occupied--;
          await combine(target, source, amount);
        }
      }
    }
    const rank = item => {
      const def = defs[item.name];
      if (def.type === "uscroll") return -5;
      if (def.type === "cscroll") return -4;
      if (item.name === "offeringp") return -3;
      if (def.type === "offering") return -2.5;
      if (def.type === "dungeon_key" || def.type === "bank_key") return -2;
      if (def.type === "box" || item.name.endsWith("box")) return -1;
      if (item.name === "smoke") return 5;
      if (capacity(item) >= 999) return def.type === "material" ? 0 : 1;
      if (def.s > 1) return 3;
      return 2;
    };
    const ordered = slots.filter(s => s.item).sort((a,b) => {
      const x = a.item, y = b.item, dx = defs[x.name], dy = defs[y.name];
      return rank(x) - rank(y) || String(dx.type).localeCompare(String(dy.type)) ||
        x.name.localeCompare(y.name) || (y.level || 0) - (x.level || 0) ||
        String(x.stat_type || "").localeCompare(String(y.stat_type || "")) || (y.q || 1) - (x.q || 1);
    });
    let tail = slots.length;
    while (ordered.length && rank(ordered[ordered.length - 1].item) === 5)
      ordered.pop().destination = slots[--tail];
    const front = slots.filter(slot => ["items0", "items1", "items2"].includes(slot.pack)).length;
    const priority = ordered.filter(slot => rank(slot.item) <= 1).length;
    const gap = Math.min(Math.max(0, front - priority), tail - ordered.length);
    ordered.forEach((slot,i) => { slot.destination = slots[i < priority ? i : i + gap]; });
    for (const slot of slots) slot.expected = key(slot.item);
    for (const slot of slots) if (slot.item) slot.destination.goal = slot.expected;
    async function swap(slot, held) {
      check();
      if (read(slot) !== slot.expected || key(character.items[bag]) !== held)
        fail("Inventory changed during sorting");
      const previous = slot.expected;
      const action = held ? bank_store(bag, slot.pack, slot.index) : bank_retrieve(slot.pack, slot.index, bag);
      await merchantAwait("Bank sort", action, owner);
      for (let i = 0; i < 25; i++) {
        check();
        if (read(slot) === held && key(character.items[bag]) === previous) {
          slot.expected = held;
          job.moves++;
          if (job.moves % 5 === 0) await sleep(160);
          if (job.moves % 10 === 0) report("Sorting bank · " + job.moves + " moves");
          return;
        }
        await sleep(100);
      }
      fail("Bank did not confirm the move");
    }
    report("Sorting bank");
    for (const first of slots) {
      if (first.done || !first.item || first.destination === first) continue;
      if (bag < 0 || character.esize === 0) fail("Merchant needs one empty inventory slot");
      const heldKey = first.expected;
      let source = first, held = heldKey;
      await swap(first, "");
      try {
        while (held) {
          const dest = source.destination;
          const next = dest.expected;
          if (next !== held) await swap(dest, held);
          dest.done = true;
          held = next;
          source = dest;
        }
      } catch (error) {
        check();
        if (!read(first) && !first.expected && held && key(character.items[bag]) === held &&
            (error?.failed || error?.success === false || error?.reason)) await swap(first, held);
        throw error;
      }
      first.item = null;
    }
    check();
    if (slots.some(slot => read(slot) !== (slot.goal || ""))) fail("Bank changed before verification");
    report("Bank sorted · " + freed + " slots freed" + (needsSpace ? " · Free two bag slots to finish merging" : ""));
  }
  const deadline = Date.now() + 120000;
  function finish(error) {
    job.running = false;
    if (error) job.message = "Sort stopped · " + (error.message || error.reason || String(error));
  }
  function launch() {
    try {
      merchantOperationCheckpoint(owner);
      if (Date.now() >= deadline) fail("Merchant is busy. Try again later.");
      if (!startAction("Bank sort", async () => {
        try {
          await runFiniteTask(async () => {
            try { await sort(); }
            finally {
              if (character.bank && merchantOperationOwned(owner)) {
                merchantBankCountsRefresh();
                if (typeof merchantBankViewerSaveLocal === "function") merchantBankViewerSaveLocal(character.bank);
              }
            }
          }, { allowTownReturn:false });
          finish();
        } catch (error) { finish(error); throw error; }
      })) setTimeout(launch, 500);
    } catch (error) { finish(error); }
  }
  launch();
  return { sort: job };
};
