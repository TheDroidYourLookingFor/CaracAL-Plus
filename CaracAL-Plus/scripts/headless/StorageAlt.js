(async function () {
  const read = (key) => { try { return JSON.parse(window.localStorage.getItem(character.name + ".StorageAlt." + key) || "null"); } catch (_) { return null; } };
  const order = read("request");
  if (!order || !order.id || read("status")?.id === order.id && read("status").done) return;
  const status = { id: order.id, done: false, stored: 0, fetched: 0, missed: [] };
  const report = (more) => window.localStorage.setItem(character.name + ".StorageAlt.status", JSON.stringify(Object.assign(status, more, { bag: bagNow(), at: Date.now() })));
  const BAG = 42, TOP_PRICE = 99999999999, STAND = "stand0";
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await pause(150)) if (test()) return true; return Boolean(test()); };
  const same = (wanted) => (item) => item && item.name === wanted.name && Number(item.level || 0) === wanted.level && Number(item.q || 1) === wanted.q;
  const free = () => Math.max(character.isize || 42, character.items.length) - character.items.filter(Boolean).length;
  const floorOf = (pack) => bank_packs[pack] && bank_packs[pack][0] || "bank";
  const count = (wanted) => character.items.reduce((sum, item) => sum + (item && item.name === wanted.name && Number(item.level || 0) === wanted.level ? Number(item.q || 1) : 0), 0);

  const shown = (item) => item && item.name !== "placeholder" ? { name: item.name, level: item.level, q: item.q, p: item.p, l: item.l, stat_type: item.stat_type, data: item.data } : null;
  let shelf = null, standFailed = false;
  /** The bag, and from place 42 on what lies in the merchant stand. */
  function bagNow() {
    const bag = Array.from({ length: Math.max(BAG, character.items.length) }, (_, slot) => shown(character.items[slot]));
    return shelf ? bag.slice(0, BAG).concat(shelf.map(shown)) : bag;
  }

  const isStand = (item) => Boolean(item && G.items[item.name] && G.items[item.name].stand);
  const standSlot = () => character.items.findIndex(isStand);
  const standSize = () => character.level >= 80 ? 30 : character.level >= 70 ? 24 : 16;
  const onStand = (place) => (character.slots || {})["trade" + (place + 1)] || null;
  const look = () => { shelf = Array.from({ length: standSize() }, (_, place) => onStand(place)); };
  /** Opens the stand, in the bank only: nobody else is in there, so nobody can see or buy anything. */
  async function openStand() {
    if (character.stand) return true;
    if (!character.bank || standFailed || standSlot() < 0) return false;
    Promise.resolve(open_stand(standSlot())).catch(() => {});
    if (!await until(() => character.stand, 4000)) { standFailed = true; return false; }
    await pause(300);
    look();
    return true;
  }
  async function closeStand() {
    if (!character.stand) return;
    Promise.resolve(close_stand()).catch(() => {});
    if (!await until(() => !character.stand, 4000)) throw new Error("the merchant stand did not close");
  }
  /** Takes one listing back into the bag. Needs a free slot. */
  async function unlist(place) {
    if (!free()) return false;
    Promise.resolve(unequip("trade" + (place + 1))).catch(() => {});
    const gone = await until(() => !onStand(place), 4000);
    look();
    return gone;
  }
  /** Puts what lies in the bag on the stand, at the highest price the game allows. What cannot be listed stays in the bag. */
  async function fillStand() {
    if (standSlot() < 0 || !await openStand()) return;
    const order = character.items.map((item, slot) => ({ item, slot })).filter(({ item }) => item && item.name !== "placeholder" && !item.l && !item.b && !item.v && !item.acl && !isStand(item))
      .sort((a, b) => Boolean(a.item.q) - Boolean(b.item.q));
    for (const { item, slot } of order) {
      const place = shelf.findIndex((listed) => !listed);
      if (place < 0) break;
      Promise.resolve(trade(slot, place + 1, TOP_PRICE, item.q || 1)).catch(() => {});
      if (!await until(() => onStand(place), 4000)) { await pause(250); continue; }
      if (!(Number(onStand(place).price) >= TOP_PRICE) || onStand(place).giveaway) { await unlist(place); throw new Error("the stand took a wrong price"); }
      look();
      await pause(200);
    }
    report();
  }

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
    if (character.map !== floor) { await closeStand(); await smart_move(floor); }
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
  /** From the stand into the bag. With a full bag one stack waits in the bank for that moment. */
  async function fromStand(wanted) {
    if (!await openStand()) return false;
    const place = same(wanted)(shelf[wanted.slot - BAG]) ? wanted.slot - BAG : shelf.findIndex(same(wanted));
    if (place < 0) return false;
    if (!free()) {
      const spare = character.items.findIndex((item) => item && !item.l && !item.b && !isStand(item));
      if (spare < 0) return false;
      const { name, level, q } = character.items[spare], parked = { name, level: Number(level || 0), q: Number(q || 1) };
      if (!await move(parked, () => bank_store(spare))) return false;
      const done = await fromStand(wanted) && await store(wanted);
      await take(parked);
      return done && "stored";
    }
    return unlist(place);
  }
  async function store(wanted) {
    const fits = (item) => item && item.name === wanted.name && Number(item.level || 0) === wanted.level && Number(item.q || 1) >= wanted.q;
    const slot = character.items.findIndex(same(wanted)) >= 0 ? character.items.findIndex(same(wanted)) : character.items.findIndex(fits);
    if (slot >= 0) await roomyFloor();
    return slot >= 0 && move(wanted, () => bank_store(slot));
  }
  /** Goes to another floor of the bank when every tab on this one is full: items can only be put into the tabs of the floor he stands on. */
  async function roomyFloor() {
    const open = Object.keys(character.bank).filter((pack) => /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]) && character.bank[pack].filter(Boolean).length < BAG);
    if (!open.length || open.some((pack) => floorOf(pack) === character.map)) return;
    await visit(floorOf(open[0]));
  }
  async function bring(wanted) {
    if (isStand(wanted)) return false;
    if (wanted.slot >= BAG) {
      const taken = await fromStand(wanted);
      return taken === "stored" || Boolean(taken) && store(wanted);
    }
    const slot = same(wanted)(character.items[wanted.slot]) ? wanted.slot : character.items.findIndex(same(wanted));
    if (slot >= 0) await roomyFloor();
    return slot >= 0 && move(wanted, () => bank_store(slot));
  }
  async function take(wanted) {
    const packs = Object.keys(character.bank).filter((pack) => /^items\d+$/.test(pack) && Array.isArray(character.bank[pack]));
    const pack = packs.find((name) => name === wanted.pack && character.bank[name].some(same(wanted))) || packs.find((name) => character.bank[name].some(same(wanted)));
    if (!pack) return false;
    if (free() < 2) await fillStand();
    if (!free()) return false;
    await visit(floorOf(pack));
    const items = character.bank[pack] || [], slot = same(wanted)(items[wanted.slot]) ? wanted.slot : items.findIndex(same(wanted));
    return slot >= 0 && move(wanted, () => bank_retrieve(pack, slot));
  }
  async function round(list, act, counter) {
    const left = [];
    for (const wanted of list) {
      if (await act(wanted)) status[counter]++; else left.push(wanted);
      report();
      await pause(250);
    }
    return left;
  }

  /** Gets a stand for a character without one: from the bank, else from the shop with gold from the bank. */
  async function getStand() {
    if (standSlot() >= 0) return;
    let parked = null;
    const known = Object.keys(character.bank).filter((pack) => /^items\d+$/.test(pack) && Array.isArray(character.bank[pack])).flatMap((pack) => character.bank[pack].map((item, slot) => ({ item, slot, pack }))).find(({ item }) => item && item.name === STAND && !item.l);
    if (!free()) {
      const slot = character.items.findIndex((item) => item && !item.l && !item.b);
      if (slot < 0) throw new Error("the bag is full of locked items");
      const { name, level, q } = character.items[slot];
      parked = { name, level: Number(level || 0), q: Number(q || 1) };
      if (!await move(parked, () => bank_store(slot))) throw new Error("the bag and the bank are full, one free slot is needed");
    }
    if (known) await take({ name: STAND, level: 0, q: 1, pack: known.pack, slot: known.slot });
    if (standSlot() < 0) {
      const short = G.items[STAND].g - character.gold;
      if (short > 0) {
        Promise.resolve(bank_withdraw(short)).catch(() => {});
        if (!await until(() => character.gold >= G.items[STAND].g, 5000)) throw new Error("there is not enough gold in the bank for a stand");
      }
      await smart_move(find_npc("standmerchant"));
      Promise.resolve(buy(STAND, 1)).catch(() => {});
      const bought = await until(() => standSlot() >= 0, 6000);
      await smart_move("bank");
      await visit("bank");
      if (bought) await fillStand();
      if (parked) await take(parked);
      if (!bought) throw new Error("the stand could not be bought");
    } else if (parked) { await fillStand(); await take(parked); }
  }

  try {
    await closeStand();
    report();
    if (character.rip) { respawn(); await until(() => !character.rip, 20000); }
    await smart_move("bank");
    await visit("bank");
    if (order.stand) await getStand();
    await openStand();
    let fetch = await round(order.fetch, bring, "fetched");
    const store = await round(order.store, take, "stored");
    if (fetch.length) { await visit("bank"); fetch = await round(fetch, bring, "fetched"); }
    report({ missed: fetch.concat(store).map(({ name, level }) => ({ name, level })) });
    if (character.map !== "bank") await visit("bank");
    await fillStand();
    await pause(300);
    saveBank(true);
    await closeStand();
    await smart_move("main").catch(() => {});
    report({ done: true });
  } catch (error) {
    await closeStand().catch(() => {});
    report({ done: true, error: String(error && (error.message || error.reason) || error) });
  }
})();
