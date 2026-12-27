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

  async function visit(floor) {
    if (character.map !== floor) await smart_move(floor);
    if (!await until(() => character.map === floor && character.bank, 8000)) throw new Error("the bank did not open");
  }
  /** Moves one stack and checks that the bag changed. */
  async function move(wanted, change) {
    const before = count(wanted);
    Promise.resolve(change()).catch(() => {});
    return until(() => count(wanted) !== before, 4000);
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
    await smart_move("main").catch(() => {});
    report({ done: true, bag: bagNow() });
  } catch (error) {
    report({ done: true, bag: bagNow(), error: String(error && (error.message || error.reason) || error) });
  }
})();
