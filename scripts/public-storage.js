"use strict";

/**
 * Anonymous snapshots are display records, never a dump of script-owned state.
 * Schemas describe every nested value; new publisher fields stay private until
 * deliberately added here. Authenticated snapshots retain the original records.
 */
const scalar = value => value === null || typeof value === "string" ||
  typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) ? value : undefined;
const number = value => value === null || (typeof value === "number" && Number.isFinite(value)) ? value : undefined;
const fields = names => Object.fromEntries(names.split(" ").map(name => [name, scalar]));
const object = schema => value => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value === null ? null : undefined;
  const result = {};
  for (const [key, project] of Object.entries(schema)) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
    const projected = project(value[key]);
    if (projected !== undefined) result[key] = projected;
  }
  return result;
};
const array = project => value => Array.isArray(value) ? value.map(project).filter(item => item !== undefined) : undefined;
const dictionary = project => value => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const result = Object.create(null);
  for (const [key, item] of Object.entries(value)) {
    if (!/^[A-Za-z0-9_.|:+-]{1,160}$/.test(key) || /^(?:__proto__|constructor|prototype)$/.test(key)) continue;
    const projected = project(item);
    if (projected !== undefined) result[key] = projected;
  }
  return result;
};
const position = object(fields("id type map instance x y z updatedAt"));
const source = object(fields("character module area"));
const server = object(fields("region id name key"));
const item = object({ ...fields("name skin slot level quantity q p price stat_type stat title locked bound achievement"),
  metadata: object(fields("stat_type stat title achievement v expires")) });
const equipment = object(Object.fromEntries("helmet chest pants shoes gloves mainhand offhand amulet ring1 ring2 belt earring1 earring2 cape orb elixir".split(" ").map(slot => [slot, item])));
const state = object({
  ...fields("name runtimeMode runtimeActive runtimeHasUi ctype skin level xp max_xp hp max_hp mp max_mp partyShare attack heal range mp_cost rip hpPotionCount mpPotionCount frequency armor resistance apiercing rpiercing crit critdamage damageType serverRegion serverId homeServer homeServerRegion homeServerId map instance x y setupComplete readyForParty partyLeader targetId targetType targetName targetHp targetMaxHp targetLevel targetLive selectedMonster monsterMode autoTargetGoal bossFallbackMonster bossInterruptActive scriptPaused regroupAtTownId town travelId updatedAt phase action currentStep actionStartedAt stepStartedAt courierPhase courierMember sessionCourierTrips sessionDeliveries sessionPickupStacks sessionJunkStacksSold lastCourierService sessionMluckTrio sessionMluckOther goldDelta"),
  cx: array(scalar), targetPosition: position, destination: position,
  interruptBossTypes: array(scalar), equipment,
  potions: object(fields("hp mp")),
  gatheringMetrics: object({
    mining: object(fields("status detail")),
    fishing: object(fields("status detail")),
  }),
  production: object(fields("label status detail")),
  market: object(fields("value status detail")),
});
const nearbyEntity = object({ ...fields("id name type level hp maxHp mp maxMp party alive map x y skin ctype"), cx: dictionary(scalar) });
const dashboard = object({
  ...fields("schema version characterName updatedAt sessionStartedAt lastSeenAt alive rip partyShare"),
  source,
  identity: object({ ...fields("name class ctype level skin"), cx: array(scalar), server: object(fields("region id name")) }),
  appearance: object({ ...fields("skin tskin ctype"), cx: array(scalar), tcx: array(scalar) }),
  location: position,
  vitals: object(fields("hp maxHp mp maxMp xp maxXp xpPercent cc maxCc resourceName partyShare")),
  economy: object(fields("gold goldPerHour")),
  party: object({ ...fields("leader partyLeader inParty share"), members: array(scalar) }),
  connection: object(fields("pingMs serverConnected uptimeMs")),
  status: object(fields("text phase currentAction paused")),
  target: object(fields("name type id level map x y alive")),
  inventory: object({ ...fields("used capacity free"), slots: array(item) }),
  equipment,
  effects: array(object(fields("name skin stacks remainingMs expiresAt"))),
  nearby: object({ monsters: array(nearbyEntity), players: array(nearbyEntity) }),
});
const point = object({ at: number, value: number });
const metrics = object({
  ...fields("schema version characterName sessionStartedAt startedAt updatedAt xpEarned xpPerHour lootGold goldBanked sessionGold goldEarned goldPerHour sessionGoldPerHour dps kills damage largestGoldDrop historySampleAt"),
  killsByMonster: dictionary(number), itemTotals: dictionary(number),
  accountingMonthly: object({ ...fields("month gold itemCount observedSince partial complete itemsClipped"), items: dictionary(number) }),
  source,
  totals: object({ ...fields("gold xp kills damage goldEarned xpEarned goldBanked sessionGold"), items: dictionary(number) }),
  rates: object(fields("goldPerHour xpPerHour sessionGoldPerHour dps ttluMs")),
  history: object({ gold: array(point), xp: array(point), kills: array(point), dps: array(point),
    items: array(object(fields("at item quantity source characterName monster"))) }),
});
const trioMetrics = value => {
  const result = metrics(value);
  if (!result || typeof result !== "object") return result;
  Object.assign(result, object({ ...fields("onlineCount activeCount unavailableReason"),
    killsByMonster: dictionary(number),
    members: dictionary(object({ ...fields("included unavailableReason"), dashboard, metrics })) })(value));
  return result;
};
const bank = object({ ...fields("schema version source updatedAt sourceDescription sourceObservedAt available accountGold capacity used unavailableReason"),
  tabs: array(object({ ...fields("name index capacity used"), slots: array(item) })) });
const tracktrix = object({ ...fields("schema version source sourceDescription updatedAt trackerObservedAt available unavailableReason"),
  server, monsters: array(object(fields("id name skin kills scoreAdjustment score maxScore maxOwner"))),
  metadata: object({ ...fields("runtimeObject hasDrops hasHomeServerDrops hasMonsterHomeServerMetadata"), responseFields: array(scalar) }) });
const exchange = object({ ...fields("schema version source sourceDescription updatedAt trackerObservedAt available unavailableReason"), server,
  exchanges: array(object({ ...fields("id itemId name skin level exchangeCount quantity requiredQuantity quantityUnavailableReason"),
    definition: object(fields("type e upgrade compound quest")) })), totals: dictionary(number) });
const tracktrixSnapshot = object({ ...fields("schema version source sourceDescription updatedAt unavailableReason"), server,
  tracktrix, exchange });
const trendItem = object({
  ...fields("name level skin seller server region serverId map x y quantity q buying firstSeenAt lastSeenAt lastSampleAt lastPrice lowestPrice highestPrice lastQuantity lastSeller lastServer listingId"),
  history: array(object(fields("at price quantity"))), priceHistory: array(object(fields("at price quantity"))),
});
const trends = object({ ...fields("schema version updatedAt"), items: dictionary(trendItem), listings: dictionary(trendItem) });
const runtimeStatus = object({ ...fields("updatedAt mode leader"), activeTeam: array(scalar) });
const loot = object({ ...fields("schema version updatedAt source sourceDescription unavailableReason"),
  totals: object({ ...fields("gold goldBanked sessionGold"), items: dictionary(number) }),
  monthly: object({ ...fields("month gold itemCount itemsAvailable partial complete itemsClipped observedSince coverageReason unavailableReason"), items: dictionary(number) }) });

function filter_public_storage_entries(entries) {
  const result = {};
  for (const [key, raw] of Object.entries(entries || {})) {
    let project;
    const match = /^([A-Za-z0-9_-]{1,32})\.(Trio\.state|MerchantEvents\.stateV3|CaracAL\.Dashboard\.v2|CaracAL\.Metrics\.v2|TrioRuntime\.status)$/.exec(key);
    const sharedRecords = { "CaracAL.TrioMetrics.v2": trioMetrics, "CaracAL.Bank.v2": bank,
      "CaracAL.Tracktrix.v1": tracktrix, "CaracAL.Exchange.v1": exchange, "CaracAL.TracktrixSnapshot.v1": tracktrixSnapshot,
      "CaracAL.Loot.v2": loot };
    if (key === "CaracAL.MarketTrends.v1") project = trends;
    else if (Object.prototype.hasOwnProperty.call(sharedRecords, key)) project = sharedRecords[key];
    else if (/^[A-Za-z0-9_-]{1,32}\./.test(key) && Object.prototype.hasOwnProperty.call(sharedRecords, key.slice(key.indexOf(".") + 1))) project = sharedRecords[key.slice(key.indexOf(".") + 1)];
    else if (match) project = ({ "Trio.state": state, "MerchantEvents.stateV3": state,
      "CaracAL.Dashboard.v2": dashboard, "CaracAL.Metrics.v2": metrics, "TrioRuntime.status": runtimeStatus })[match[2]];
    if (!project || typeof raw !== "string") continue;
    let value;
    try { value = JSON.parse(raw); } catch (_) { continue; }
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    result[key] = JSON.stringify(project(value));
  }
  return result;
}

module.exports = { filter_public_storage_entries };
