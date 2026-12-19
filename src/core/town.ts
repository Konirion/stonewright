// Calendar, item values, the commission board and the Inn. No DOM.
// Design doc: "Town: calendar, commissions and crowns".
import { findCrop, findDish, findMetal, findNode, findRecipe, nodeOf, recipesFor } from './lookup';
import { perk } from './perks';
import { type Cost, MONUMENT, MONUMENTS_MAX, monumentBonus, ageProjectName, monumentCost, monumentMetal, PRICE_RATIO, STORE_OWN_GROWTH, YARD_MAX_LEVEL, yardCost, INN_MAX_LEVEL, INN_OFFLINE_S, ROADS_CONSTRUCTION, ROADS_MAX, roadCost, BED_YIELD,  GEAR_PIECES, innSlots, PLANT_SECONDS, itemName, ItemId, METALS,  PROJECTS, ProjectDef, ProjectId, projectRef, projectThing,  TROPHY_CROWNS, gearItem, innCost, ITEMS, PARTS } from './data';
import { orderHooks } from './hooks';
import { headedFor, beforeRaise, addLeadership, addToStorehouse, addXp, canAfford, growthRate, have, held, holders, hint, hirelingCarry, itemCap, leadershipLevel, level, log, pay, roomLock, setWorkerJob, tick, addCrowns, purseCap, payRite } from './engine';
import { active } from './makecrops';
import { fillOutpostOrder, harbourPay, harbourSlots, payOutposts, postOutpostOrders, OUTPOSTS } from './outposts';
import { checkAchievements, checkApplicant, payWages, remindApplicant } from './hirelings';
import { tally, QUESTS, checkDiaries, checkQuests, currentQuest, eventOn, researchAmount, rollMorning, season, stepDone } from './journal';
import { cutCost, cutCrowns, heirloomOffline, heirloomOrders, legacyOffline } from './legacy';
import { runWorks } from './works';
import { BASE_ACTION, OFFLINE_LIMIT_S, actionTime, cookBaseTime, foodPerFish, gatherBaseTime, rungForLevel, xpPerAction } from './formulas';
import { Commission, GameState } from './state';
import { areaLoot, enemyByArea, fightLock, hitChance, maxHit, RESPAWN, SWING } from './combat';
import { ENEMIES } from './data';
import { areaName } from './explore';
import { clearFund, projectKey, savingFor } from './funding';
import { STAGES, costWords, projectLeft, projectNeed, raisedOf, stageNow, underWay, workShare, workWords } from './staged';
import { noteMilestone } from './runlog';
import { keptBack } from './nudges';
import { CHALLENGE_REWARD, HARDCORE, challengeDef, challengeDone, challengeOn } from './challenges';
import { runSeconds } from './runlog';

// ---------- Calendar ----------

export const DAY_S = 20 * 60; // one in-game day is 20 real minutes
export const DAYS_PER_YEAR = 365;
export const PHASES = ['Morning', 'Day', 'Evening', 'Night'] as const;
export type Phase = (typeof PHASES)[number];

export interface CalendarDate { year: number; day: number; phase: Phase; dayFraction: number; absDay: number }

export function calendar(time: number): CalendarDate {
  const absDay = Math.floor(time / DAY_S); // 0-based
  const dayFraction = (time % DAY_S) / DAY_S;
  return {
    year: Math.floor(absDay / DAYS_PER_YEAR) + 1,
    day: (absDay % DAYS_PER_YEAR) + 1,
    phase: PHASES[Math.min(3, Math.floor(dayFraction * 4))],
    dayFraction,
    absDay,
  };
}

/** The board refreshes twice a day: at the start of morning and of evening. */
export const REFRESH_S = DAY_S / 2;
export const refreshIndex = (time: number): number => Math.floor(time / REFRESH_S);
export const secondsToRefresh = (time: number): number => REFRESH_S - (time % REFRESH_S);

// ---------- Item values ----------

/** Gathering efficiency assumed when pricing raw items (the hours tables use 85%). */
const PRICE_EFFICIENCY = 0.85;
/** One crown per 10 seconds of work that went into an item. */
export const SECONDS_PER_CROWN = 10;
/** Commissions pay a premium over the item's value. */
export const COMMISSION_PREMIUM = 1.25;
/** Fresh food sells well: commissions for dishes pay a bigger premium (tuned by tests/hireling-sim.test.ts). */
export const FOOD_PREMIUM = 1.6;

const valueCache = new Map<ItemId, number>();

/** Seconds of work that go into one item: gathering at 85% efficiency, plus every crafting step. */
export function itemValueSeconds(item: ItemId): number {
  const cached = valueCache.get(item);
  if (cached !== undefined) return cached;
  let v = 0;
  const node = nodeOf(item);
  const crop = findCrop(item);
  const dish = findDish(item);
  if (node) {
    v = gatherBaseTime(node) / PRICE_EFFICIENCY;
  } else if (item === 'berries') {
    // Foraged in Kettle Hollow: priced like any rung-1 gathering (2026-12-06; a full store of them sold by a Trader threw).
    v = actionTime(BASE_ACTION.gather, 1) / PRICE_EFFICIENCY;
  } else if (crop) {
    // Harvest time plus a share of the 30 s planting (growth itself is free).
    v = actionTime(BASE_ACTION.gather, crop.rung) + PLANT_SECONDS / BED_YIELD;
  } else if (dish) {
    // A fish serving, a crop, a log of fuel and the cook.
    const fish = nodeOf(dish.fish)!;
    v = itemValueSeconds(dish.fish) / foodPerFish(fish.rung) + (dish.crop ? itemValueSeconds(dish.crop) : 0) + itemValueSeconds('softwood')
      + cookBaseTime(dish);
  } else if (item === 'sapphire' || item === 'emerald' || item === 'ruby' || item === 'diamond') {
    // Gems: priced at 40 mining actions at their tier. Finds became 1 in 400 on 2026-11-30, but the price stayed,
    // because pricing them at 400 actions would double what Cobalt-and-up gear pays on commissions.
    v = 40 * actionTime(BASE_ACTION.gather, item === 'diamond' ? 7 : item === 'ruby' ? 5 : item === 'emerald' ? 4 : 3) / PRICE_EFFICIENCY;
  } else if (ENEMIES.some((e) => e.drop === item)) {
    // A hunting drop (2026-12-16, for the leather in platebodies): 8 kills at 18 s, 8% longer an area (Combat).
    v = 8 * 18 * 1.08 ** (ENEMIES.find((e) => e.drop === item)!.area - 1);
  } else {
    const r = recipesFor(item)[0];
    if (!r) throw new Error(`No way to make ${item}`);
    const inputs = (Object.entries(r.inputs) as [ItemId, number][]).reduce((a, [k, n]) => a + n * itemValueSeconds(k), 0);
    v = (inputs + actionTime(r.base, r.rung)) / r.outputs[item]!;
  }
  valueCache.set(item, v);
  return v;
}

export const itemValueCrowns = (item: ItemId): number => itemValueSeconds(item) / SECONDS_PER_CROWN;

// ---------- Commission board ----------

/** Small seeded RNG so a save's board is reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const boardSlots = (s: GameState): number => 2 + innSlots(s.inn) + harbourSlots(s);

/** Each commission asks for about 10 to 30 minutes of work in the Bronze age, 25% more for each age since. */
export const COMMISSION_AGE_GROWTH = 1.25;
export function makeCommission(item: ItemId, roll: number, id: number, ages = 0): Commission {
  // Bigger orders as the ages go by (2026-12-03): more pieces at once and a bigger payout.
  const target = (600 + roll * 1200) * COMMISSION_AGE_GROWTH ** ages;
  const qty = Math.max(1, Math.round(target / itemValueSeconds(item)));
  const premium = findDish(item) ? FOOD_PREMIUM : COMMISSION_PREMIUM;
  const reward = Math.max(1, Math.round(qty * itemValueCrowns(item) * premium));
  return { id, item, qty, reward };
}

/** An item you hold at least one typical order of is this much more likely to be asked for (2026-12-04). */
export const STOCKED_WEIGHT = 1.5;

/**
 * How likely each made item is to be asked for: newer ones a little more (the i-th of n weighs 2i + 1, as the old
 * square-root pick did), and ×1.5 for anything you hold a typical order's worth of, so a pile of something you've
 * made is a bit more likely to find a buyer.
 */
export function stockWeights(s: GameState, pool: ItemId[]): number[] {
  return pool.map((k, i) => (2 * i + 1) * (have(s, k) >= makeCommission(k, 0.5, 0, s.trials.length).qty ? STOCKED_WEIGHT : 1));
}
function pickWeighted<T>(items: T[], weights: number[], u: number): T {
  let left = u * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { left -= weights[i]; if (left < 0) return items[i]; }
  return items[items.length - 1];
}

/** A commission stays up for 2 to 4 postings (one to two days), so the board changes a little at each posting. */
export const COMMISSION_POSTINGS: [number, number] = [2, 4];

/**
 * A posting (start of morning or evening): commissions that have been up long enough lapse, and every empty slot
 * gets a new one for something you've made before. Orders you're working toward stay up until they lapse.
 */
/** How much of each posting an order's timer skips during time away: half speed. */
export const AWAY_ORDER_SLOWDOWN = 0.5;
/** Back from time away, every order up has at least this many postings left (2: 10 to 20 minutes). */
export const AWAY_MIN_POSTINGS = 2;
/** True while time away is being caught up: order timers run at half speed (see refreshBoard). */
let catchingUp = false;

export function refreshBoard(s: GameState, idx: number): void {
  const prev = s.board.refreshIdx;
  s.board.refreshIdx = idx;
  if (!s.board.unlocked || s.made.length === 0) { s.board.list = []; return; }
  // Time away (2026-12-02): order timers run at half speed, so what's up when you come back is mostly recent orders
  // with time left, and bounties and special orders (longer to begin with) usually survive a few hours away. Older
  // orders still come down, so leaving the game idle doesn't stack up a full board.
  if (catchingUp && prev >= 0 && idx > prev) for (const c of s.board.list) if (!c.rush) c.until = (c.until ?? prev + 1) + AWAY_ORDER_SLOWDOWN * (idx - prev); // a rush still comes down at evening (2026-12-03)
  const r = rng(s.seed ^ (idx * 2654435761));
  const list = s.board.list.filter((c) => (c.until ?? 0) > idx);
  s.stats.missed = (s.stats.missed ?? 0) + s.board.list.length - list.length; // came down undelivered (anonymous stats)
  // The ones you could have filled: you held enough when it came down (2026-12-04). Most lapses are the board turning
  // over with orders you never had the goods for; these are the ones that cost you.
  s.stats.missedHad = (s.stats.missedHad ?? 0) + s.board.list.filter((c) => !list.includes(c) && !c.bounty && have(s, c.item) >= c.qty).length;
  const fresh: Commission[] = [];
  // Gear first: weight the newest items a little higher so the board follows your progress. Nothing a build you're
  // paying into still needs (funding.ts): the town doesn't ask for what you're saving up.
  const saving = savingFor(s);
  // Nor anything the current age project still needs, paid into or not, while filling an order would leave you short
  // of it (2026-12-04: firebricks were asked for while the ferry needed them). Hold the project's amount plus an
  // order's worth and orders come back, so early planks still sell.
  const age = PROJECTS.find((p) => p.gate === currentQuest(s)?.metal && !s.projects.includes(p.id));
  if (age) {
    for (const [k, n] of Object.entries(projectLeft(s, age).items) as [ItemId, number][]) {
      if (!s.made.includes(k)) continue; // never asked for anyway, and drops (guardian cores, heartstones) have no price (2026-12-15: the Orichalcum age threw here)
      if (have(s, k) < n + makeCommission(k, 0.5, 0, s.trials.length).qty) saving.add(k);
    }
  }
  const pool = s.made.filter((k) => !saving.has(k)).length ? s.made.filter((k) => !saving.has(k)) : s.made;
  const [lo, hi] = COMMISSION_POSTINGS;
  for (let i = list.length; i < boardSlots(s); i++) {
    let pick = pickWeighted(pool, stockWeights(s, pool), r());
    // Prefer something not already on the board. With few things made, a repeat of a new order becomes a bigger
    // order instead; a repeat of one already up leaves the slot empty until a later posting.
    for (let g = 0; g < 6 && [...list, ...fresh].some((c) => c.item === pick); g++) pick = pool[Math.floor(r() * pool.length)];
    const up = [...list, ...fresh];
    // A bounty or a special order in place of this commission, now and then. Only one tagged order (rush, special order
    // or bounty) is on the board at a time (2026-12-02).
    const tagged = up.some((c) => c.bounty || c.special || c.rush);
    if (!tagged && r() < BOUNTY.chance) {
      const b = makeBounty(s, r, s.board.nextId, idx);
      if (b) { s.board.nextId++; fresh.push(b); continue; }
    }
    if (s.projects.includes('marketHall') && !tagged && r() < SPECIAL.chance) {
      const o = makeSpecialOrder(pick, r(), s.board.nextId++);
      o.until = idx + SPECIAL.postings;
      fresh.push(o);
      continue;
    }
    const c = makeCommission(pick, r(), s.board.nextId++, s.trials.length);
    c.until = idx + lo + Math.floor(r() * (hi - lo + 1));
    const same = fresh.find((x) => x.item === pick);
    if (same) { same.qty += c.qty; same.reward += c.reward; } else if (!list.some((x) => x.item === pick)) fresh.push(c);
  }
  // Market hall: each morning posting adds one rush order on top of the slots, gone at evening.
  if (s.projects.includes('marketHall') && idx % 2 === 0 && ![...list, ...fresh].some((c) => c.bounty || c.special || c.rush)) { // not beside another tagged order, or another rush (2026-12-03: they stacked up over time away)
    const onBoard = [...list, ...fresh];
    let pick = pool[Math.floor(r() * pool.length)];
    for (let g = 0; g < 6 && onBoard.some((c) => c.item === pick); g++) pick = pool[Math.floor(r() * pool.length)];
    if (!onBoard.some((c) => c.item === pick)) {
      const c = makeCommission(pick, r(), s.board.nextId++, s.trials.length);
      c.rush = true;
      c.reward = Math.round(c.reward * RUSH_MULT);
      c.until = idx + 1;
      fresh.push(c);
    }
  }
  s.board.list = [...list, ...fresh];
}

export const RUSH_MULT = 1.5;

// ---------- Special orders and bounties (2026-12-01; design doc: Town, Special orders and bounties) ----------
// Each takes the place of one normal commission when a slot is filled, and at most one of each is up at a time.

/** Special orders: from the Market Hall on, 1 slot-fill in 10. Big (1.5 to 2.5 hours of work), up for 7 days, 1.5× value. */
export const SPECIAL = { chance: 1 / 80, minS: 5400, maxS: 9000, postings: 14, premium: 1.5 }; // 1 in 80 (was 1 in 10, 2026-12-02)
/** Bounties: once you can fight, 1 slot-fill in 6. About 20 to 40 minutes of fighting, up for 3 days, 1.5× its worth. */
export const BOUNTY = { chance: 1 / 40, minS: 1200, maxS: 2400, postings: 6, premium: 1.5, bossChance: 0.2 }; // 1 in 40 (was 1 in 6)

export function makeSpecialOrder(item: ItemId, roll: number, id: number): Commission {
  const target = SPECIAL.minS + roll * (SPECIAL.maxS - SPECIAL.minS);
  const qty = Math.max(2, Math.round(target / itemValueSeconds(item)));
  return { id, item, qty, reward: Math.max(1, Math.round(qty * itemValueCrowns(item) * SPECIAL.premium)), special: true };
}

/** Seconds of fighting a kill takes you now (swings to wear it down, plus the wait for the next one). */
export function secondsPerKill(s: GameState, area: number): number {
  const e = enemyByArea(area);
  const perSwing = Math.max(0.05, hitChance(s, e)) * (maxHit(s) + 1) / 2;
  return SWING * Math.ceil(e.hp / perSwing) + RESPAWN;
}

/** Hunting grounds you could take a bounty for right now: found and open to you. */
export const bountyAreas = (s: GameState): number[] => ENEMIES.map((e) => e.area).filter((a) => s.discovered.includes(`enemy:${a}`) && !fightLock(s, a));

export function makeBounty(s: GameState, r: () => number, id: number, idx: number): Commission | null {
  const areas = bountyAreas(s);
  if (!areas.length) return null;
  // Mostly the furthest three grounds you can fight in, so the board follows your progress.
  const top = areas.slice(-3);
  const area = top[Math.floor(r() * top.length)];
  const boss = (s.bosses[area] ?? 0) > 0 && r() < BOUNTY.bossChance;
  const target = BOUNTY.minS + r() * (BOUNTY.maxS - BOUNTY.minS);
  const per = secondsPerKill(s, area);
  const kills = boss ? 1 : Math.max(5, Math.min(200, Math.round(target / per)));
  // Worth the fighting time it asks for, like goods: a boss counts as 25 ordinary kills.
  const work = boss ? 25 * per : kills * per;
  const loot = areaLoot(area);
  const item = loot[Math.floor(r() * loot.length)];
  const qty = Math.max(5, Math.round(work / 60));
  const start = boss ? s.bosses[area] ?? 0 : s.tally[`kill:${area}`] ?? 0;
  return { id, item, qty, reward: Math.max(1, Math.round((work / SECONDS_PER_CROWN) * BOUNTY.premium)), until: idx + BOUNTY.postings, bounty: { area, kills, start, boss: boss || undefined } };
}

/** How far a bounty has got: [done, needed]. */
export function bountyProgress(s: GameState, c: Commission): [number, number] {
  const b = c.bounty!;
  const now = b.boss ? s.bosses[b.area] ?? 0 : s.tally[`kill:${b.area}`] ?? 0;
  return [Math.min(b.kills, now - b.start), b.kills];
}

/** A bounty's task, for the board: "12 hill boars" or "Ironbristle". */
export function bountyTask(c: Commission): string {
  const b = c.bounty!;
  const e = enemyByArea(b.area);
  return b.boss ? `${e.boss}, ${areaName(b.area)}` : `${b.kills} ${e.name.toLowerCase()}${b.kills === 1 ? '' : 's'}`;
}

/** When a commission comes down, for the board: "this evening", "tomorrow morning", "morning in 2 days". */
export function commissionUntil(s: GameState, c: Commission): string {
  const u = c.until ?? refreshIndex(s.time) + 1;
  const d = Math.floor(u / 2) - Math.floor(refreshIndex(s.time) / 2);
  const ph = u % 2 ? 'evening' : 'morning';
  return d <= 0 ? `this ${ph}` : d === 1 ? `tomorrow ${ph}` : `${ph} in ${d} days`;
}

/** Commissions train Leadership: 0.75 XP per crown earned (tuned by tests/hireling-sim.test.ts). */
export const LEADERSHIP_PER_CROWN = 0.75;

/** `crew`: a trader is filling it, so what your own Make needs is out of bounds too. */
export function deliverLock(s: GameState, c: Commission, crew = false): string | null {
  if (s.crowns >= purseCap(s)) return 'Your purse is full: build up the Treasury'; // 2026-12-06
  if (c.bounty) {
    const [done, need] = bountyProgress(s, c);
    return done >= need ? null : c.bounty.boss ? `Beat ${enemyByArea(c.bounty.area).boss} first` : `${need - done} more to go`;
  }
  if (have(s, c.item) >= c.qty && have(s, c.item) - held(s, c.item, crew, { id: c.id }) < c.qty) return `Held for ${holders(s, crew, { id: c.id }).find((g) => g.need[c.item])!.label}`;
  return have(s, c.item) >= c.qty ? null : `Needs ${c.qty} ${itemName(c.item, c.qty).toLowerCase()}`;
}

/** Lean Times (a challenge run): commissions and bounties pay half. Its reward: they pay 5% more for good. */
const purseMult = (s: GameState): number => (challengeOn(s, 'purses') ? 0.5 : 1);
/** ...and town monuments bring better customers: 0.2% more each (2026-12-15). */
const purseBonus = (s: GameState): number => (challengeDone(s, 'purses') ? CHALLENGE_REWARD.purses : 0) + monumentBonus(s.monuments) + heirloomOrders(s);

/** Hand over a commission's goods and collect `share` of its reward. */
function settle(s: GameState, c: Commission, share: number): number {
  // Journal: Ledgers research and fair days pay a little more.
  const paid = Math.round(c.reward * share * purseMult(s) * (1 + researchAmount(s, 'commissions') + (eventOn(s, 'fair') ? 0.15 : 0) + harbourPay(s) + purseBonus(s)));
  pay(s, { [c.item]: c.qty });
  addCrowns(s, paid);
  s.stats.commissions += 1;
  tally(s, 'order');
  s.stats.crownsEarned += paid;
  s.board.list = s.board.list.filter((x) => x.id !== c.id);
  addLeadership(s, paid * LEADERSHIP_PER_CROWN);
  return paid;
}

export function deliver(s: GameState, id: number): string | null {
  const c = s.board.list.find((x) => x.id === id);
  if (!c) return 'That commission is gone';
  const lock = deliverLock(s, c);
  if (lock) return lock;
  if (c.bounty) { // Hand in a bounty: crowns, and the materials it promised
    const paid = Math.round(c.reward * purseMult(s) * (1 + researchAmount(s, 'commissions') + purseBonus(s)));
    addCrowns(s, paid);
    s.stats.commissions += 1;
    tally(s, 'order');
    s.stats.crownsEarned += paid;
    s.board.list = s.board.list.filter((x) => x.id !== c.id);
    addLeadership(s, paid * LEADERSHIP_PER_CROWN);
    addToStorehouse(s, c.item, c.qty);
    log(s, `Bounty done: ${bountyTask(c)}. Paid ${paid} crowns and ${c.qty} ${itemName(c.item, c.qty).toLowerCase()}.`);
    checkAchievements(s);
    return null;
  }
  settle(s, c, 1);
  log(s, `Delivered ${c.qty} ${itemName(c.item, c.qty).toLowerCase()} for ${c.reward} crowns.`);
  checkAchievements(s);
  return null;
}

/** Hand in every order you can right now (2026-12-14: Deliver all ready). Returns how many went in. */
export function deliverAll(s: GameState): number {
  let n = 0;
  for (const c of [...s.board.list]) if (!deliverLock(s, c) && !deliver(s, c.id)) n++;
  for (const o of OUTPOSTS) if (s.outposts[o.area]?.order && !fillOutpostOrder(s, o.area)) n++;
  return n;
}
// A Make for a board order hands in through here (engine.ts runOrder).
orderHooks.deliver = deliver;

// ---------- Traders ----------

/**
 * Traders (reworked 2026-12-03; was a market stall selling a list). At each posting (morning and evening):
 * - While you're away, they fill any order your Storehouse covers in the categories you've ticked, at full price
 *   (their wage is their pay). Bounties and special orders stay yours. While you play, delivering is yours too.
 * - Each trader takes one pack from a full raw store to market and sells it at plain value, keeping 40% (30% with
 *   the market hall). Only full stores, so they never sell what you're saving.
 */
export const TRADER_SHARE = 0.6;
export const TRADER_SHARE_MARKET = 0.7;
export const traderShare = (s: GameState): number => (s.projects.includes('marketHall') ? TRADER_SHARE_MARKET : TRADER_SHARE);

export type TradeCat = 'gear' | 'jewellery' | 'food' | 'parts' | 'materials';
export const TRADE_CATS: [TradeCat, string][] = [['gear', 'Gear'], ['jewellery', 'Jewellery'], ['food', 'Food'], ['parts', 'Parts'], ['materials', 'Materials']];
/** Gear and jewellery are mostly made to sell; food, parts and materials go into other things, so they start off. */
export const TRADE_CATS_DEFAULT: TradeCat[] = ['gear', 'jewellery'];
export function tradeCat(item: ItemId): TradeCat {
  if (/(Weapon|Body|Shield|Helm)$/.test(item)) return 'gear';
  if (item === 'silverJewelry' || item === 'goldJewelry') return 'jewellery';
  if (findDish(item)) return 'food';
  if (PARTS.some((p) => p.id === item)) return 'parts';
  return 'materials';
}
export const tradeFill = (s: GameState): TradeCat[] => s.tradeFill ?? TRADE_CATS_DEFAULT;
export function toggleTradeCat(s: GameState, c: TradeCat): void {
  const f = tradeFill(s);
  s.tradeFill = f.includes(c) ? f.filter((x) => x !== c) : [...f, c];
}

export const tradersOnDuty = (s: GameState) => s.hirelings.filter((h) => !h.unpaid && h.job?.kind === 'trade');

/** The fullest full raw store with more than the age project still takes (`holds`), or null. */
function fullStore(s: GameState, kept: (k: ItemId) => number): ItemId | null {
  let best: ItemId | null = null, bestN = 0;
  for (const k of Object.keys(s.bank) as ItemId[]) {
    const cap = ITEMS[k]?.pool ? itemCap(s, k) : null;
    if (!cap || have(s, k) < cap - 1 || have(s, k) - kept(k) < 1) continue;
    if (have(s, k) > bestN) { best = k; bestN = have(s, k); }
  }
  return best;
}

/** A posting's trading: orders while you're away, then a pack from a full store each. */
export function runTraders(s: GameState, away: boolean): void {
  const ts = tradersOnDuty(s);
  if (!ts.length) return;
  const today = (s.tradeToday ??= { orders: 0, overflow: 0, sold: {} });
  if (away) {
    const fill = tradeFill(s);
    for (const c of [...s.board.list]) {
      if (c.bounty || c.special || !fill.includes(tradeCat(c.item)) || deliverLock(s, c, true)) continue;
      const paid = settle(s, c, 1 + perk(s, 'trade'));
      today.orders += paid;
      s.stats.traderOrders = (s.stats.traderOrders ?? 0) + 1; // the crowns are in crownsEarned, like any commission
      log(s, `${ts[0].name.split(' ')[0]} filled an order for ${c.qty} ${itemName(c.item, c.qty).toLowerCase()} while you were away: ${paid} crowns.`);
    }
  }
  // The outposts' orders, at any time: they ask for a little of something old (outposts.ts, 2026-12-19).
  for (const o of OUTPOSTS) {
    const want = s.outposts[o.area]?.order, was = s.crowns;
    if (want && have(s, want.item) - keptBack(s)(want.item) >= want.qty && !fillOutpostOrder(s, o.area, true)) today.orders += s.crowns - was;
  }
  for (const h of ts) {
    void h;
    const kept = keptBack(s);
    const k = fullStore(s, kept);
    if (!k) break;
    const n = Math.min(hirelingCarry(s), Math.floor(have(s, k) - kept(k)));
    if (n < 1) break;
    pay(s, { [k]: n });
    const crowns = n * itemValueCrowns(k) * traderShare(s) * (1 + perk(s, 'trade'));
    addCrowns(s, crowns);
    today.overflow += crowns;
    today.sold[k] = (today.sold[k] ?? 0) + n;
    s.stats.traderCrowns = (s.stats.traderCrowns ?? 0) + crowns;
  }
}

/** Each morning: the day's trading goes into the ledger, with one log line for what was sold from full stores. */
function closeTradingDay(s: GameState): { traderOrders: number; overflow: number } {
  const t = s.tradeToday;
  s.tradeToday = undefined;
  if (!t) return { traderOrders: 0, overflow: 0 };
  const sold = (Object.entries(t.sold) as [ItemId, number][]).map(([k, n]) => `${n} ${itemName(k, n).toLowerCase()}`);
  if (sold.length) log(s, `Your traders sold ${sold.join(', ')} from full stores yesterday, for ${Math.round(t.overflow)} crowns.`);
  return { traderOrders: t.orders, overflow: t.overflow };
}

// ---------- Town projects and the trophy hall ----------

export const projectById = (id: ProjectId) => PROJECTS.find((p) => p.id === id)!;

export function projectLock(s: GameState, id: ProjectId): string | null {
  const p = projectById(id);
  if (s.projects.includes(id)) return 'Built';
  if (p.area && challengeOn(s, 'oldWays')) return 'No area builds on a By Hand and Habit run';
  if (p.discovery && !s.discovered.includes(p.discovery)) return 'Not found yet: keep exploring';
  if (p.outpost && !s.outposts?.[p.outpost] && !(p.gate && s.trials.includes(p.gate))) return `Needs the ${OUTPOSTS.find((o) => o.area === p.outpost)!.name}`;
  if (p.requires && !s.projects.includes(p.requires)) return `Needs ${projectRef(projectById(p.requires))}`;
  if (p.trial && !s.trials.includes(p.trial)) return `Needs ${projectRef(ageProject(p.trial))}`;
  if (p.gate && !s.trials.includes(p.gate)) { // (an old save may have opened the age the old way, by forging a set)
    // An age project comes when its age does: after the one before, and once its quest's other steps are done.
    const q = QUESTS.find((x) => x.metal === p.gate)!;
    if (currentQuest(s) !== q) return `Needs ${projectRef(ageProject(QUESTS[QUESTS.indexOf(q) - 1].metal))}`;
    const left = q.steps.filter((st) => !st.gate && !stepDone(s, st)).length;
    if (left) return `Finish ${q.name} first (${left} step${left === 1 ? '' : 's'} left)`;
  }
  if (id === 'yard') { // what the Training Yard needed as a building
    if (!s.buildings.kitchen) return 'Needs the Kitchen';
    if (level(s, 'cooking') < 5) return 'Needs Cooking 5';
    if (!s.equip.Weapon && !METALS.some((m) => have(s, gearItem(m.id, 'Weapon')) >= 1)) return 'Needs a weapon to train with';
  }
  if (p.smithing && level(s, 'smithing') < p.smithing) return `Needs Smithing ${p.smithing}`;
  if (p.leadership && leadershipLevel(s) < p.leadership) return `Needs Leadership ${p.leadership}`;
  if (level(s, 'construction') < p.construction) return `Needs Construction ${p.construction}`;
  // Raw items go in all at once (2026-12-06): say so if the Storehouse can't hold what's still needed.
  return underWay(s, id) ? null : roomLock(s, projectNeed(s, p).items);
}

/** The project that opens the age after `metal`. */
export const ageProject = (metal: string): ProjectDef => PROJECTS.find((p) => p.gate === metal)!;

/**
 * Build a project, or put in what its next stage takes and get to work on it (staged.ts). `by`: you, the end of your
 * Make ('make'), or the name of the hireling who made the materials: they go in, and the work waits for you.
 */
export function buildProject(s: GameState, id: ProjectId, by: 'you' | 'make' | (string & {}) = 'you'): string | null {
  const lock = projectLock(s, id);
  if (lock) return lock;
  const p = projectById(id);
  if (STAGES[id]) {
    if (!underWay(s, id)) {
      const why = payStage(s, p);
      if (why) return why;
    }
    if (by === 'you' || by === 'make') workOn(s, id, by === 'make');
    else log(s, `${by} brought what ${projectThing(p)} needs for its next stage: ${stageNow(s, id)!.name}. It's ready for you to work on.`);
    return null;
  }
  const need = projectNeed(s, p);
  if (s.crowns < need.crowns || !canAfford(s, need.items)) return 'Not enough crowns or materials';
  s.crowns -= need.crowns;
  pay(s, need.items);
  finishProject(s, id);
  // Town projects are the biggest builds: 50 actions' Construction XP at the project's level.
  addXp(s, 'construction', PROJECT_XP * xpPerAction(rungForLevel(p.construction)));
  return null;
}
const PROJECT_XP = 50;

/** Put in everything the next stage needs (staged.ts). */
function payStage(s: GameState, p: ProjectDef): string | null {
  const need = projectNeed(s, p);
  if (s.crowns < need.crowns || !canAfford(s, need.items)) return 'Not enough crowns or materials';
  s.crowns -= need.crowns;
  pay(s, need.items);
  (s.raising ??= {})[p.id] = { stage: raisedOf(s, p.id).stage, t: 0 };
  return null;
}
/** Get to work on the stage that's paid for, then go back to what you were doing. */
function workOn(s: GameState, id: ProjectId, making: boolean): void {
  const queued = headedFor(s);
  if (queued?.kind === 'raise' && queued.project === id) return; // on it, or on your way to it
  const then = beforeRaise(active(s.order) ? s.order.prev : queued);
  if (!making && active(s.order)) s.order = undefined; // your own pick ends a Make (a Make's end clears it in the engine)
  setWorkerJob(s, { kind: 'raise', project: id, t: 0, then });
}
orderHooks.stageDone = (s, id) => {
  const p = projectById(id);
  const all = STAGES[id]!, r = raisedOf(s, id), x = all[r.stage];
  addXp(s, 'construction', (PROJECT_XP * xpPerAction(rungForLevel(p.construction)) * x.secs) / all.reduce((a, y) => a + y.secs, 0));
  if (r.stage + 1 >= all.length) { finishProject(s, id); return 'done'; }
  s.raising![id] = { stage: r.stage + 1 };
  const name = projectThing(p), next = all[r.stage + 1].name;
  const line = `${x.name} finished. ${name[0].toUpperCase()}${name.slice(1)} is ${Math.round(workShare(s, id) * 100)}% ${workWords(id)[1]}.`;
  if (!projectLock(s, id) && !payStage(s, p)) { log(s, `${line} You had what the next stage takes, so work has started on it: ${next}.`); return 'next'; }
  log(s, `${line} Next is ${next}: ${costWords(projectNeed(s, p).items)}.`);
  return 'short';
};

/** The project stands: what it opens, quests, the log. */
function finishProject(s: GameState, id: ProjectId): void {
  const p = projectById(id);
  clearFund(s, projectKey(id));
  if (s.raising) delete s.raising[id];
  s.projects.push(id);
  noteMilestone(s, `Built ${projectRef(p)}`); // "Built the river bridge", the same wording as the rest of the game
  checkChallenge(s, id);
  log(s, `The town finished ${projectRef(p)}. ${p.desc}`);
  if (p.gate) checkQuests(s); // finishes the quest and opens the next age
  checkAchievements(s);
}

/** Roads: a levelled town build (Cobalt age), -1% trip time per level for you and your hirelings. */
export function roadLock(s: GameState): string | null {
  if (s.roads >= ROADS_MAX) return 'Top level';
  if (!s.trials.includes('titanium')) return 'Needs the island ferry (roads need cobalt bearings)';
  if (level(s, 'construction') < ROADS_CONSTRUCTION) return `Needs Construction ${ROADS_CONSTRUCTION}`;
  return null;
}

export function buildRoad(s: GameState): string | null {
  const lock = roadLock(s);
  if (lock) return lock;
  const c = roadCost_(s);
  if (s.crowns < c.crowns || !canAfford(s, c.items)) return 'Not enough crowns or materials';
  s.crowns -= c.crowns;
  pay(s, c.items);
  s.roads += 1;
  addXp(s, 'construction', (5 + s.roads) * xpPerAction(5));
  log(s, s.roads === 1 ? 'The first stretch of road is laid. Trips are a little shorter.' : `Road level ${s.roads}.`);
  return null;
}

/** Town monuments (2026-12-15; data.ts MONUMENT): 0.2% more work speed, XP and commission pay each, built from bars two ages behind you. */
export const monumentShown = (s: GameState): boolean => s.trials.includes(METALS[1].id) || !!s.monuments;
export function monumentLock(s: GameState): string | null {
  const n = s.monuments ?? 0;
  if (n >= MONUMENTS_MAX) return 'All built';
  const after = METALS[METALS.indexOf(monumentMetal(n)) + 1]; // finishing the next metal's age puts you two past this one
  return s.trials.includes(after.id) ? null : `The ${monumentMetal(n).name} monuments need ${ageProjectName(after.id)}`;
}
export const monumentCost_ = (s: GameState): Cost => cutCost(s, monumentCost(s.monuments ?? 0), (s.monuments ?? 0) % MONUMENT.perMetal);
export function buildMonument(s: GameState): string | null {
  const lock = monumentLock(s);
  if (lock) return lock;
  const cost = monumentCost_(s);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  const m = monumentMetal(s.monuments ?? 0);
  s.monuments = (s.monuments ?? 0) + 1;
  addXp(s, 'construction', 20 * xpPerAction(m.rung));
  log(s, `A ${m.name} monument stands in the town. Work speed, XP and commission pay are up ${(monumentBonus(s.monuments) * 100).toFixed(1)}%.`);
  return null;
}

/** Display a metal's full set: one of each piece and some crowns. */
export function trophyLock(s: GameState, metal: string): string | null {
  if (!s.projects.includes('trophyHall')) return 'Needs the trophy hall';
  if (s.trophies.includes(metal)) return 'On display';
  const missing = GEAR_PIECES.filter((p) => have(s, gearItem(metal as 'bronze', p.slot)) < 1);
  if (missing.length) return `Needs one of each piece (missing ${missing.map((p) => p.slot.toLowerCase()).join(', ')})`;
  if (s.crowns < TROPHY_CROWNS) return `Needs ${TROPHY_CROWNS.toLocaleString()} crowns`;
  return null;
}

export function displayTrophy(s: GameState, metal: string): string | null {
  const lock = trophyLock(s, metal);
  if (lock) return lock;
  s.crowns -= TROPHY_CROWNS;
  for (const p of GEAR_PIECES) pay(s, { [gearItem(metal as 'bronze', p.slot)]: 1 });
  s.trophies.push(metal);
  log(s, `The ${findMetal(metal)!.name} set now stands in the trophy hall.`);
  checkAchievements(s);
  return null;
}

// ---------- Inn taproom ----------

/** The Inn's taproom pays 2 crowns per in-game day per Inn level. */
export const TAPROOM_PER_LEVEL = 2;
export const taproomIncome = (s: GameState): number => TAPROOM_PER_LEVEL * s.inn;

// ---------- Inn ----------

/** Storage and offline: 4 hours, plus 20 minutes per Inn level (2026-12-02; was 6). */
export const offlineLimit = (s: GameState): number => (challengeOn(s, 'hardcore') ? HARDCORE.offlineS // Hardcore ironman: 1 hour at most
  : Math.min(24 * 3600, OFFLINE_LIMIT_S + s.inn * INN_OFFLINE_S + legacyOffline(s) + heirloomOffline(s) + (challengeDone(s, 'hardcore') ? CHALLENGE_REWARD.hardcoreOffline : 0)));

/** Training yard levels (2026-12-03). */
export function yardLevelLock(s: GameState): string | null {
  if (!s.projects.includes('yard')) return 'Needs the training yard';
  if ((s.yardLevel ?? 0) >= YARD_MAX_LEVEL) return 'Top level';
  const c = yardCost(s.yardLevel ?? 0);
  if (level(s, 'construction') < c.construction) return `Needs Construction ${c.construction}`;
  return null;
}

export function upgradeYard(s: GameState): string | null {
  const lock = yardLevelLock(s);
  if (lock) return lock;
  const c = yardCost(s.yardLevel ?? 0);
  if (!canAfford(s, c.items)) return 'Not enough materials';
  pay(s, c.items);
  s.yardLevel = (s.yardLevel ?? 0) + 1;
  log(s, `The training yard is now level ${s.yardLevel}.`);
  return null;
}

/** Road and Inn costs for this save, with Family know-how taken off (legacy.ts). */
export const roadCost_ = (s: GameState): ReturnType<typeof roadCost> => { const c = roadCost(s.roads); return { crowns: cutCrowns(s, c.crowns, s.roads), items: cutCost(s, c.items, s.roads) }; };
export const innCost_ = (s: GameState): ReturnType<typeof innCost> => { const c = innCost(s.inn); return { ...c, crowns: cutCrowns(s, c.crowns, s.inn), items: cutCost(s, c.items, s.inn) }; };

/**
 * The Treasury (2026-12-06): each level lets the purse hold 25% more crowns (engine.ts purseCap). It opens in the Iron
 * age; Construction 10 to build, none to level. Each level is the same recipe, ×1.15 a level, with stone that has to fit.
 * The star's heart (star.ts) takes its crowns a little at a time, so no purse level is needed for it.
 */
export const TREASURY = { name: 'Treasury', trial: 'bronze', construction: 10, cost: { stone: 40, ironBar: 5, planks: 20 } as Cost };
/**
 * Precious things in the higher levels (2026-12-16): silver from level 6, gold from 11 and cut emeralds from 16, which had
 * few other uses. A few of each, growing 6% a level from there like a store's own material (data.ts STORE_OWN_GROWTH),
 * and none before you could have any: gold and emeralds come from past the river.
 */
export const TREASURY_FINE: { item: ItemId; n: number; from: number; project?: ProjectId }[] = [
  { item: 'silverBar', n: 3, from: 5 },
  { item: 'goldBar', n: 2, from: 10, project: 'bridge' },
  { item: 'cutEmerald', n: 1, from: 15, project: 'bridge' },
];
export const treasuryLevel = (s: GameState): number => s.stores?.treasury ?? 0;
export const treasuryCost = (s: GameState): Cost => {
  const n = treasuryLevel(s);
  const fine = TREASURY_FINE.filter((x) => n >= x.from && (!x.project || s.projects.includes(x.project))).map((x) => [x.item, Math.ceil(x.n * STORE_OWN_GROWTH ** (n - x.from) - 1e-9)]);
  return { ...cutCost(s, Object.fromEntries(Object.entries(TREASURY.cost).map(([k, v]) => [k, Math.ceil((v as number) * PRICE_RATIO ** n)])), n), ...Object.fromEntries(fine) };
};
export function treasuryLock(s: GameState): string | null {
  if (!s.trials.includes(TREASURY.trial)) return 'Not open yet';
  if (treasuryLevel(s) === 0 && level(s, 'construction') < TREASURY.construction) return `Needs Construction ${TREASURY.construction}`;
  return roomLock(s, treasuryCost(s));
}
export function upgradeTreasury(s: GameState): string | null {
  const lock = treasuryLock(s);
  if (lock) return lock;
  const cost = treasuryCost(s);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  const n = treasuryLevel(s) + 1;
  s.stores = { ...(s.stores ?? {}), treasury: n };
  addXp(s, 'construction', (5 + n) * xpPerAction(rungForLevel(TREASURY.construction)));
  log(s, n === 1 ? `Built the Treasury. Your purse holds ${purseCap(s).toLocaleString('en-GB')} crowns.` : `Treasury level ${n}. Your purse holds ${purseCap(s).toLocaleString('en-GB')} crowns.`);
  return null;
}

export function innLock(s: GameState): string | null {
  if (s.inn >= INN_MAX_LEVEL) return 'Top level';
  const c = innCost_(s);
  if (level(s, 'construction') < c.construction) return `Needs Construction ${c.construction}`;
  return null;
}

export function upgradeInn(s: GameState): string | null {
  const lock = innLock(s);
  if (lock) return lock;
  const c = innCost_(s);
  if (!canAfford(s, c.items) || s.crowns < c.crowns) return 'Not enough crowns or materials';
  pay(s, c.items);
  s.crowns -= c.crowns;
  s.inn += 1;
  addXp(s, 'construction', (5 + s.inn) * xpPerAction(rungForLevel(c.construction)));
  log(s, s.inn === 1 ? 'Built the Inn: one more commission on the board.' : `Inn level ${s.inn}.`);
  checkAchievements(s);
  return null;
}

// ---------- Time ----------

/**
 * Advance everything by dt seconds: jobs, the clock, the board, wages, applicants and achievements.
 * Steps stop at every morning and evening so long catch-ups pay wages and post boards in order.
 */
/** One phase of the day (Morning, Day, Evening, Night): a quarter of DAY_S. */
const PHASE_S = DAY_S / 4;

export function advance(s: GameState, dt: number): void {
  let guard = 0;
  while (dt > 1e-9 && guard++ < 100_000) {
    // Steps end at each posting and at each phase of the day (2026-12-04): with postings alone, a 10-minute step began
    // in Morning or Evening and ran on through Day or Night, so time away never had a Day or a Night (no shrimp bite,
    // no frenzies, no night secrets).
    const step = Math.min(dt, REFRESH_S - (s.time % REFRESH_S), PHASE_S - (s.time % PHASE_S));
    const jb = jobBucket(s);
    const js = (s.stats.jobS ??= {}); js[jb] = (js[jb] ?? 0) + step; // anonymous stats: where your time goes
    if (catchingUp) { const ja = (s.stats.jobAwayS ??= {}); ja[jb] = (ja[jb] ?? 0) + step; } // ...and how much of it was time away
    tick(s, step);
    runWorks(s, step); // Works (2026-12-06): automation of resources two ages behind
    s.time += step;
    s.farmTime += step * growthRate(s); // Bonemeal Beds and Fertilised beds: the farm's clock runs a little faster
    dt -= step;
    const idx = refreshIndex(s.time + 1e-6);
    if (s.board.unlocked && idx !== s.board.refreshIdx) { refreshBoard(s, idx); runTraders(s, catchingUp); }
    const day = Math.floor((s.time + 1e-6) / DAY_S);
    if (day > s.wageDay) {
      // Each morning: the taproom pays out, then wages are due. (Traders work at each posting.)
      for (let d = s.wageDay; d < day; d++) {
        // The ledger (2026-12-03): what each part of the morning brought in or cost, for the Board.
        let c = s.crowns;
        const step = () => { const d0 = s.crowns - c; c = s.crowns; return d0; };
        const trade = closeTradingDay(s);
        addCrowns(s, taproomIncome(s) * (eventOn(s, 'caravan') ? 2 : 1) * (season(s) === 'Winter' ? 1.5 : 1));
        const taproom = step();
        postOutpostOrders(s, rng(s.seed ^ Math.imul(d + 1, 7919)));
        rollMorning(s, rng(s.seed ^ Math.imul(d + 1, 40503)));
        const other = step();
        payWages(s);
        const wages = -step();
        payOutposts(s);
        const crews = -step();
        payRite(s);
        const rites = -step();
        s.ledger = { taproom, ...trade, other, wages, crews, rites };
        remindApplicant(s);
      }
      s.wageDay = day;
    }
    checkAchievements(s);
    checkQuests(s);
    checkDiaries(s);
    checkApplicant(s, idx);
  }
}

/** Your job for the stats' time split: the skill it trains, or its kind ('explore', 'idle'). */
function jobBucket(s: GameState): string {
  const j = s.job;
  if (!j) return 'idle';
  if ((j.kind === 'gather' || j.kind === 'fight' || j.kind === 'explore') && (j.phase === 'out' || j.phase === 'back')) return 'walking';
  if (j.kind === 'gather') return findNode(j.node)?.skill ?? 'gather';
  if (j.kind === 'craft') return findRecipe(j.recipe)?.skill ?? 'craft';
  if (j.kind === 'cook') return 'cooking';
  if (j.kind === 'farm') return 'farming';
  if (j.kind === 'enchant') return 'magic';
  if (j.kind === 'raise') return 'construction';
  return j.kind; // explore, fight, chain, trade
}

/** Run time forward under the rules for time away (for the look ahead behind the away alerts). */
export function advanceAway(s: GameState, dt: number): void {
  catchingUp = true;
  try { advance(s, dt); } finally { catchingUp = false; }
}

/** Catch up after time away, capped at the offline limit. Returns the seconds simulated. */
export function catchUp(s: GameState, now: number): number {
  const elapsed = Math.max(0, (now - s.lastTick) / 1000);
  const sim = Math.min(elapsed, offlineLimit(s));
  if (elapsed - sim > 60) { s.stats.capHits = (s.stats.capHits ?? 0) + 1; s.stats.capLostS = (s.stats.capLostS ?? 0) + elapsed - sim; }
  s.stats.offlineS = (s.stats.offlineS ?? 0) + sim; // the run log's time away
  const missed = s.stats.missed ?? 0;
  const missedHad = s.stats.missedHad ?? 0;
  catchingUp = true;
  try { advance(s, sim); } finally { catchingUp = false; }
  // Back from a while away: every order up gets at least two postings (10 minutes) from now, so a board of old
  // orders doesn't empty the moment you look at it.
  if (sim >= REFRESH_S) { const idx = refreshIndex(s.time + 1e-6); for (const c of s.board.list) if (!c.rush) c.until = Math.max(c.until ?? 0, idx + AWAY_MIN_POSTINGS); } // a rush keeps its evening end (2026-12-03)
  s.stats.missedAway = (s.stats.missedAway ?? 0) + (s.stats.missed ?? 0) - missed; // orders that came down while you were away (none now)
  s.stats.missedHadAway = (s.stats.missedHadAway ?? 0) + (s.stats.missedHad ?? 0) - missedHad; // of those, ones you held the goods for
  // Farming: crops keep growing on the clock past the offline limit, then wait, never spoiling.
  s.farmTime += elapsed - sim;
  s.lastTick = now;
  return sim;
}

// ---------- Challenge runs (challenges.ts) ----------

/** Building a project may finish this run's challenge: its reward is kept for good, and the rule lifts. */
export function checkChallenge(s: GameState, id: ProjectId): void {
  if (!s.challenge) return;
  const c = challengeDef(s.challenge);
  if (c.goal !== id) return;
  s.challenge = undefined; // the rest of the run plays as normal
  if (c.byDay && runSeconds(s) > c.byDay * DAY_S) {
    log(s, `${c.name}: built on day ${Math.floor(runSeconds(s) / DAY_S) + 1} of the run, too late for day ${c.byDay}. The challenge is over.`);
    noteMilestone(s, `Missed ${c.name}`);
    return;
  }
  if (challengeDone(s, c.id)) { log(s, `${c.name} done again.`); noteMilestone(s, `Finished ${c.name} again`); return; }
  (s.legacy.challengesDone ??= []).push(c.id);
  // Hardcore ironman includes Ironman: finishing it counts for both.
  if (c.id === 'hardcore' && !challengeDone(s, 'ironman')) s.legacy.challengesDone.push('ironman');
  if (c.id === 'noLegacy') { s.legacy.held += CHALLENGE_REWARD.legacyPoints; s.legacy.earned += CHALLENGE_REWARD.legacyPoints; }
  noteMilestone(s, `Finished ${c.name}`);
  hint(s, `Challenge finished: ${c.name}. ${c.reward} That stays with you through every retirement.`);
  checkAchievements(s);
}

/** Give up this run's challenge: the rule lifts, and there's no reward. */
export function giveUpChallenge(s: GameState): void {
  if (!s.challenge) return;
  log(s, `You give up ${challengeDef(s.challenge).name}. The rest of the run plays as normal.`);
  noteMilestone(s, `Gave up ${challengeDef(s.challenge).name}`);
  s.challenge = undefined;
}
