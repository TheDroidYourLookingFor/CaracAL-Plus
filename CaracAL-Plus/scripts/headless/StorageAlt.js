(async function () {
  const read = (key) => { try { return JSON.parse(window.localStorage.getItem(character.name + ".StorageAlt." + key) || "null"); } catch (_) { return null; } };
  const order = read("request");
  if (!order || !order.id || read("status")?.id === order.id && read("status").done) return;
  const status = { id: order.id, done: false, stored: 0, fetched: 0, missed: [] };
  const report = (more) => window.localStorage.setItem(character.name + ".StorageAlt.status", JSON.stringify(Object.assign(status, more, { at: Date.now() })));
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await pause(150)) if (test()) return true; return Boolean(test()); };
  const same = (wanted) => (item) => item && item.name === wanted.name && Number(item.level || 0) === wanted.level && Number(item.q || 1) === wanted.q;
  const free = () => Math.max(character.isize || 42, character.items.length) - character.items.filter(Boolean).length;
  const floorOf = (pack) => bank_packs[pack] && bank_packs[pack][0] || "bank";
  const count = (wanted) => character.items.reduce((sum, item) => sum + (item && item.name === wanted.name && Number(item.level || 0) === wanted.level ? Number(item.q || 1) : 0), 0);

  const bagNow = () => Array.from(character.items, (item) => item && item.name !== "placeholder" ? { name: item.name, level: item.level, q: item.q, p: item.p, l: item.l, stat_type: item.stat_type } : null);

  let bankSavedAt = 0;
  /** Saves how the bank looks now for the page and the Merchant, as the Merchant does on his own visits. At most every 1.5 seconds during the work. */
  function saveBank(force) {
    const bank = character.bank, now = Date.now();
    if (!bank || !force && now - bankSavedAt < 1500) return;
    bankSavedAt = now;
    try {
      const write = (key, value) => window.localStorage.setItem(key, JSON.stringify(value));
      const packs = Object.keys(bank).filter((key) => /^items\d+$/.test(key) && Array.isArray(bank[key])).sort((a, b) => a.slice(5) - b.slice(5));
      if (!packs.length) return;
      write("MerchantBankUI.BankSnapshot.v1", { ...bank, __refresh: { status: "ready", seenAt: now, error: null } });
      const old = JSON.parse(window.localStorage.getItem("CaracAL.Bank.v2") || "null") || {};
      const flag = (value) => value === undefined ? null : Boolean(value), number = (value) => Number.isFinite(value) ? value : null;
      const tabs = packs.map((name) => {
        const slots = Array.from({ length: Math.max(42, bank[name].length) }, (_, slot) => {
          const item = bank[name][slot];
          if (!item) return null;
          const { name: id, level, q, l, b, p, s, ...metadata } = item;
          return { slot, name: id, skin: G.items[id]?.skin || id, quantity: number(q), q: number(q), level: number(level), property: p, locked: flag(l), bound: flag(b), metadata };
        });
        return { name, index: Number(name.slice(5)), capacity: slots.length, used: slots.filter(Boolean).length, slots };
      });
      const sum = (key) => tabs.reduce((total, tab) => total + tab[key], 0);
      write("CaracAL.Bank.v2", { ...old, schema: "CaracAL.Bank.v2", version: old.version || 2, source: old.source || character.name, updatedAt: now, sourceObservedAt: now, available: true, unavailableReason: null, accountGold: number(bank.gold), capacity: sum("capacity"), used: sum("used"), tabs });
    } catch (_) { }
  }

  async function visit(floor) {
    if (character.map !== floor) await smart_move(floor);
    if (!await until(() => character.map === floor && character.bank, 8000)) throw new Error("the bank did not open");
    saveBank(true);
  }
  /** Moves one stack and checks that the bag changed. */
  async function move(wanted, change) {
    const before = count(wanted);
    Promise.resolve(change()).catch(() => {});
    const moved = await until(() => count(wanted) !== before, 4000);
    saveBank();
    return moved;
  }
  async function bring(wanted) {
    const slot = same(wanted)(character.items[wanted.slot]) ? wanted.slot : character.items.findIndex(same(wanted));
    return slot >= 0 && move(wanted, () => bank_store(slot));
  }
  async function take(wanted) {
    const packs = Object.keys(character.bank).filter((pack) => /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]));
    const pack = packs.find((name) => name === wanted.pack && character.bank[name].some(same(wanted))) || packs.find((name) => character.bank[name].some(same(wanted)));
    if (!pack || !free()) return false;
    await visit(floorOf(pack));
    const items = character.bank[pack] || [], slot = same(wanted)(items[wanted.slot]) ? wanted.slot : items.findIndex(same(wanted));
    return slot >= 0 && move(wanted, () => bank_retrieve(pack, slot));
  }
  async function round(list, act, counter) {
    const left = [];
    for (const wanted of list) {
      if (await act(wanted)) { status[counter]++; report(); } else left.push(wanted);
      await pause(250);
    }
    return left;
  }

  try {
    report();
    if (character.rip) { respawn(); await until(() => !character.rip, 20000); }
    await smart_move("bank");
    await visit("bank");
    let fetch = await round(order.fetch, bring, "fetched");
    const store = await round(order.store, take, "stored");
    if (fetch.length) { await visit("bank"); fetch = await round(fetch, bring, "fetched"); }
    report({ missed: fetch.concat(store).map(({ name, level }) => ({ name, level })) });
    await pause(300);
    saveBank(true);
    await smart_move("main").catch(() => {});
    report({ done: true, bag: bagNow() });
  } catch (error) {
    report({ done: true, bag: bagNow(), error: String(error && (error.message || error.reason) || error) });
  }
})();
