// Hireling trades (docs/PLAN_CREW_TRADES.md, 2026-12-14): a hireling takes a bundle of skills and keeps everything in it
// stocked, instead of one job. Every item has an amount to keep and a priority; the trade works with nothing set.
import { findCrop, findDish, nodeOf, recipesFor } from './lookup';
import { BUFFS, ENEMIES, POTION_EXTRA, POTION_FULL_H, POTION_HERBS_KEPT, POTION_LOW_H, type BuffId, BED_YIELD, CROPS, FOOD_CROP_PER_PICK, DISHES, ITEMS, itemName, METALS, NODES, PARTS, RECIPES, type ChainId, type ItemId, type RecipeDef, type SkillId } from './data';
import { buffOpen, found, potionSeconds, bestNode, cookInputs, cookLock, craftStep, crewLock, cropFound, cropById, gatherStep, have, held, goalMaker, makeOrder, hoeShort, inputsOf, farmPerPick, itemCap, level, nodeLock, recipeLock, recipeShort, type Step } from './engine';
import { hirelingRateFor, stepDuration, TRADE_SPEED } from './engine';
import { knownAreas } from './explore';
import { researchAmount } from './journal';
import { REFRESH_S, tradeCat, tradeFill, tradersOnDuty } from './town';
import type { GameState, Hireling, StockPick } from './state';

export type TradeId = 'metal' | 'wood' | 'food' | 'craft' | 'herb' | 'gather' | 'magic';
export interface TradeDef { id: TradeId; name: string; role: string; desc: string }
/**
 * Eight ways to use a slot, with the trader and the acolyte (2026-12-15), for five slots: what to go without is the choice. Makers (the
 * smith, builder and crafter) use your materials first and fetch only what their next batch needs. A gatherer is the one
 * who keeps the raw stores full. A cook and a herbalist look after their own crops.
 */
export const TRADES: TradeDef[] = [
  { id: 'gather', name: 'Gatherer', role: 'gatherer', desc: 'Fills your stores with ore, stone, clay, coal and logs. Doesn\'t make anything.' },
  { id: 'metal', name: 'Smith', role: 'smith', desc: 'Makes bars, charcoal and metal parts. Mines ore if you run short.' },
  { id: 'wood', name: 'Builder', role: 'builder', desc: 'Makes planks, bricks and cut stone. Gathers logs, clay and stone if you run short.' },
  { id: 'food', name: 'Cook', role: 'cook', desc: 'Grows crops, catches fish and cooks meals.' },
  { id: 'craft', name: 'Crafter', role: 'crafter', desc: 'Makes cord, rope and leather. Set an amount for lures or jewellery and they make those too.' },
  { id: 'herb', name: 'Herbalist', role: 'herbalist', desc: 'Grows herbs and brews potions.' },
  { id: 'magic', name: 'Acolyte', role: 'acolyte', desc: 'Tends the altar, and brings it raw items from stores over half full for mana and enchantment.' },
];
export const isTrade = (c: ChainId): c is TradeId => TRADES.some((t) => t.id === c);
export const tradeDef = (c: ChainId): TradeDef => TRADES.find((t) => t.id === c)!;

// ---------- What a trade covers ----------

const makers = new Map<ItemId, RecipeDef[]>();
const covers = new Map<TradeId, ItemId[]>();
/** Worked out once, on first use (data.ts may still be loading when this module runs). */
function load(): void {
  if (covers.size) return;
  for (const r of RECIPES) {
    if (r.potion) continue; // a herbalist keeps plain doses; potions with a second ingredient are yours to ask for
    const item = Object.keys(r.outputs)[0] as ItemId;
    // The rough-gem recipe is a fallback for when there are no cut gems, never a first choice.
    makers.set(item, [...(makers.get(item) ?? []), r].sort((a, b) => makeOrder(a) - makeOrder(b)));
  }
  const nodes = (...skills: SkillId[]) => NODES.filter((n) => skills.includes(n.skill)).map((n) => n.item);
  const made = (...skills: SkillId[]) => RECIPES.filter((r) => skills.includes(r.skill)).map((r) => Object.keys(r.outputs)[0] as ItemId);
  const crops = (herbs: boolean) => CROPS.filter((c) => (c.use === 'Potions') === herbs).map((c) => c.id);
  const own: Record<TradeId, ItemId[]> = {
    gather: nodes('mining', 'woodcutting'),
    metal: [...nodes('mining').filter((k) => !MASONRY.includes(k)), 'softwood', ...made('smithing').filter((k) => !MASONRY.includes(k))], // softwood for charcoal
    wood: [...nodes('woodcutting'), ...MASONRY, ...made('construction')],
    food: [...crops(false), ...nodes('fishing'), 'bonemeal', ...DISHES.filter((d) => d.station !== 'firepit').map((d) => d.id)], // grilled fish isn't a meal
    craft: made('crafting'),
    herb: [...crops(true), ...made('herblore')],
    magic: [], // keeps nothing stocked: see engine.ts 'tend'
  };
  for (const t of TRADES) covers.set(t.id, [...new Set(own[t.id])]);
}
/** Stone and clay, and what they're baked into: the builder's, though baking is Smithing. */
const MASONRY: ItemId[] = ['stone', 'clay', 'fireClay', 'bricks', 'firebricks'];
const isRaw = (k: ItemId) => !!nodeOf(k);
/** Whether a trade keeps an item stocked, rather than only fetching it for what they make. */
const stocks = (t: TradeId, k: ItemId): boolean => { load(); return covers.get(t)!.includes(k) && (t === 'gather' || t === 'food' || !isRaw(k)); };
const isCrop = (k: ItemId) => !!findCrop(k);
const recipeFor = (s: GameState, k: ItemId): RecipeDef | null => {
  load();
  if (k === 'doses') { // the strongest herb they have, else the strongest they can grow. Fangs and ears are left to you.
    const open = (makers.get(k) ?? []).filter((r) => !r.needsFound && !recipeLock(s, r)).sort((a, b) => b.brewTier! - a.brewTier!);
    const herb = (r: RecipeDef) => Object.keys(r.inputs)[0] as ItemId;
    return open.find((r) => have(s, herb(r)) - reserveOf(s, herb(r)) >= 1) ?? open.find((r) => canGrow(s, herb(r))) ?? open[0] ?? null;
  }
  return (makers.get(k) ?? []).find((r) => !recipeLock(s, r)) ?? null;
};
const isGear = (k: ItemId): boolean => { load(); return !!makers.get(k)?.some((r) => r.group === 'gear'); };
/** Every trade that looks after an item (one, for now). */
export function tradesOf(k: ItemId): TradeId[] { load(); return TRADES.filter((t) => stocks(t.id, k)).map((t) => t.id); }
/** The trade an item belongs to, or null for things nobody makes (drops, rough gems). */
export function tradeOf(k: ItemId): TradeId | null { load(); return TRADES.find((t) => stocks(t.id, k))?.id ?? null; }

/** Why the crew can't work on an item yet: every spot for it is behind an unbeaten boss (engine.ts crewLock). */
export function stockLock(s: GameState, k: ItemId): string | null {
  const spots = NODES.filter((n) => n.item === k && !nodeLock(s, n));
  return spots.length && spots.every((n) => crewLock(s, n)) ? crewLock(s, spots[0]) : null;
}
const canGrow = (s: GameState, k: ItemId): boolean => !!s.buildings.plot && cropFound(s, k) && level(s, 'farming') >= cropById(k).level && hoeShort(s, k) < 2;
/** Could you get this item yourself right now? Anything else stays off the trade's list. */
function open(s: GameState, k: ItemId): boolean {
  if (isCrop(k)) return canGrow(s, k);
  // Made things also need everything that goes into them within reach (a tuna dish waits until there's tuna).
  const reach = (needs: Partial<Record<ItemId, number>>) => (Object.keys(needs) as ItemId[]).every((x) => have(s, x) > 0 || !tradeOf(x) || open(s, x));
  const d = findDish(k);
  if (d) return !cookLock(s, d) && reach(cookInputs(s, d));
  if (NODES.some((n) => n.item === k && !nodeLock(s, n))) return true;
  const r = recipeFor(s, k);
  return !!r && reach(inputsOf(s, r));
}
/** Everything in a trade you've reached. */
export function tradeItems(s: GameState, t: TradeId): ItemId[] { load(); return covers.get(t)!.filter((k) => stocks(t, k) && open(s, k)); }

// ---------- Amounts and priorities ----------

export const MADE_KEEP = 100;
export const MEAL_KEEP = 20;
/** Things that cost gems or metal you may be saving: left to you until you set an amount. */
const OFF: ItemId[] = ['silverJewelry', 'goldJewelry', 'cutSapphire', 'cutEmerald', 'cutRuby', 'cutDiamond', 'lures', 'bonemeal', 'silverBar', 'goldBar'];
/** The newest metal's ore, bar and part are left to you, so a smith backfills (and costs less). */
function newest(s: GameState, k: ItemId): boolean {
  const done = METALS.filter((m) => s.trials.includes(m.id)).length;
  if (!done) return false; // in the Bronze age there's nothing older to make
  const m = METALS[Math.min(done, METALS.length - 1)];
  if (s.stock?.[m.bar]?.keep === undefined && recipesFor(k).some((r) => r.inputs[m.bar])) return true; // pipes used up the iron bars (2026-12-16)
  return k === m.bar || PARTS.some((p) => p.metal === m.id && p.id === k) || (k === m.ore && !METALS.some((o) => o.ore === k && o.rung < m.rung)); // iron ore also makes iron, so it stays theirs
}
/** Whatever the age: gear, the list above, and crafted things other than cord, rope and leather. */
const leftToYou = (() => {
  const seen = new Map<ItemId, boolean>();
  return (k: ItemId): boolean => {
    let off = seen.get(k);
    if (off === undefined) seen.set(k, off = OFF.includes(k) || isGear(k) || (!['cord', 'rope', 'leather'].includes(k) && recipesFor(k).some((r) => r.skill === 'crafting')));
    return off;
  };
})();
/** How many of an item the crew keeps by default: a full store, 100 of a made good, 20 of a meal, or none. */
export function defaultKeep(s: GameState, k: ItemId): number {
  if (leftToYou(k) || newest(s, k)) return 0;
  if (ITEMS[k].pool) return Infinity;
  return findDish(k) ? MEAL_KEEP : MADE_KEEP;
}
export type Priority = 1 | 0 | -1;
export const PRIORITIES: [Priority, string][] = [[1, 'High'], [0, 'Medium'], [-1, 'Low']];
export const priorityOf = (s: GameState, k: ItemId): Priority => s.stock?.[k]?.pri ?? 0;
/** The amount to keep: Infinity for "keep the store full", 0 for "left to you". */
export const keepOf = (s: GameState, k: ItemId): number => { const v = s.stock?.[k]?.keep; return v === 'full' ? Infinity : v ?? defaultKeep(s, k); };
/** The amount as a number: never more than the store holds. What's held for a Make (engine.ts held) comes on top. */
export const goalOf = (s: GameState, k: ItemId): number => { const n = keepOf(s, k); return n <= 0 ? 0 : Math.min(n + held(s, k, true), itemCap(s, k) ?? Infinity); };
const put = (s: GameState, k: ItemId, v: StockPick): void => { s.stock = { ...s.stock, [k]: { ...s.stock?.[k], ...v } }; };
export function setKeep(s: GameState, k: ItemId, n: number): void {
  const cap = itemCap(s, k);
  put(s, k, { keep: cap !== null && n >= cap ? 'full' : Math.max(0, Math.round(n)) });
}
export const setPriority = (s: GameState, k: ItemId, pri: Priority): void => put(s, k, { pri });

/** An item counts as short again below this share of its amount, so nobody swaps back and forth over one or two. */
export const SHORT_AT = 0.9;
export const shareOf = (s: GameState, k: ItemId): number => { const g = goalOf(s, k); return g > 0 ? have(s, k) / g : 1; };
/**
 * How much of an item the crew leaves alone when making something else: half its amount. (Half, as raw stores are kept
 * full: leaving all of it would mean no bars at all.) Crops and drops are there to be used, so none of those.
 * Whatever it is, all of what's held for a Make stays put.
 */
export const reserveOf = (s: GameState, k: ItemId): number =>
  Math.max(held(s, k, true), isCrop(k) ? (potionHerbs(s).includes(k) ? POTION_HERBS_KEPT : 0) : !tradeOf(k) ? 0 : Math.min(keepOf(s, k), itemCap(s, k) ?? Infinity) / 2);

/** The same, for something being made: the fuel you picked for the cooking fire is there to burn, so a cook can use it all. */
const leaves = (s: GameState, k: ItemId, cooking: boolean): number => (cooking && k === s.fuelFrom ? held(s, k, true) : reserveOf(s, k));

/** A trade's items that have an amount, what's needed first on top: by priority, then the lowest share of its amount. */
export function tradeQueue(s: GameState, t: TradeId): ItemId[] {
  return tradeItems(s, t).filter((k) => keepOf(s, k) > 0 && !stockLock(s, k))
    .map((k) => ({ k, p: priorityOf(s, k), sh: shareOf(s, k) })).sort((a, b) => b.p - a.p || a.sh - b.sh).map((x) => x.k);
}

// ---------- Potions kept stocked ----------

/** Potions marked Keep stocked that are open to you. */
const keptPotions = (s: GameState): BuffId[] => (s.keepPotions ?? []).filter((id) => buffOpen(s, id));
/** The brews for a potion you could make now, strongest first. */
const potionBrews = (s: GameState, id: BuffId): RecipeDef[] =>
  RECIPES.filter((r) => r.potion === id && !recipeLock(s, r)).sort((a, b) => b.brewTier! - a.brewTier!);
const herbOf = (r: RecipeDef): ItemId => Object.keys(r.inputs)[0] as ItemId;
/** The herb each of those potions should be brewed from: the strongest you can grow. */
function potionHerbs(s: GameState): ItemId[] {
  if (!s.keepPotions?.length) return [];
  return [...new Set(keptPotions(s).flatMap((id) => { const r = potionBrews(s, id).find((x) => canGrow(s, herbOf(x))); return r ? [herbOf(r)] : []; }))];
}
/** Where a herbalist would look for a potion's second ingredient, or null: only for what you've found yourself, somewhere you can reach. */
export function scavengeArea(s: GameState, k: ItemId): number | null {
  const area = k === 'berries' ? 1 : ENEMIES.find((e) => e.drop === k)?.area;
  const seen = k === 'berries' ? have(s, k) > 0 || (s.tally.berries ?? 0) > 0 : found(s, k);
  return area && seen && knownAreas(s).includes(area) ? area : null;
}
/**
 * A herbalist's first work (2026-12-14): a potion you marked that's running low, from POTION_LOW_H hours up to POTION_FULL_H.
 * They use the herbs and drops in the Storehouse, and go out for a drop when there's none. Without a herb they wait for a crop.
 */
function potionStep(s: GameState, h: Hireling): Step | null {
  const was = h.potion;
  h.potion = undefined;
  const others = new Set(s.hirelings.filter((o) => o !== h && !o.unpaid && o.job?.kind === 'chain' && o.potion).map((o) => o.potion!));
  const low = keptPotions(s).filter((id) => !others.has(id) && potionSeconds(s, id) < (id === was ? POTION_FULL_H : POTION_LOW_H) * 3600)
    .sort((a, b) => Number(b === was) - Number(a === was) || potionSeconds(s, a) - potionSeconds(s, b));
  for (const id of low) {
    const r = potionBrews(s, id).find((x) => have(s, herbOf(x)) - held(s, herbOf(x), true) >= 1);
    if (!r) continue;
    const x = POTION_EXTRA[id];
    const drops = have(s, x.item) - held(s, x.item, true);
    const area = drops >= x.n - 1e-9 ? null : scavengeArea(s, x.item);
    if (drops < x.n - 1e-9 && area === null) continue;
    h.potion = id;
    return { job: area === null ? { kind: 'craft', recipe: r.id, t: 0 } : { kind: 'scavenge', item: x.item, area, t: 0 }, goal: null };
  }
  return null;
}
/** Mark a potion to be kept stocked, or not. */
export function keepPotion(s: GameState, id: BuffId, on: boolean): void {
  const rest = (s.keepPotions ?? []).filter((x) => x !== id);
  s.keepPotions = on ? BUFFS.map((b) => b.id).filter((x) => x === id || rest.includes(x)) : rest;
}
/** Is anyone working as a herbalist? */
export const hasHerbalist = (s: GameState): boolean => s.hirelings.some((h) => !h.unpaid && h.job?.kind === 'chain' && h.job.chain === 'herb');

// ---------- Choosing work ----------

/**
 * How long a hireling stays on one item while others are short (2026-12-14). Without turns, a gatherer stayed on coal for as
 * long as a smith burned it, and going by the lowest share only swapped between the two ores the smith was using.
 */
const TURN = 3600;

/** Crafts in one go before looking again at what's needed most. */
const BATCH = 20;

/** The step that brings in `k`, working back through what it needs, or null when it can't be made now. */
export function stockStep(s: GameState, t: TradeId, k: ItemId, target: number, depth = 0): Step | null {
  if (depth > 6 || have(s, k) >= target - 1e-9 || isCrop(k)) return null; // crops are tended on their own (runChain)
  // The foreman's office lets them fetch what belongs to another trade; before it they work with what's in the store.
  const fetch = (x: ItemId, need: number): Step | null => {
    const mine = covers.get(t)!.includes(x);
    if (!mine && !s.projects.includes('foreman')) return null;
    if (mine && keepOf(s, x) <= 0) return null; // left to you
    return stockStep(s, t, x, Math.min(itemCap(s, x) ?? Infinity, need), depth + 1);
  };
  const dish = findDish(k);
  const r = dish ? null : recipeFor(s, k);
  if (!dish && !r) { const n = bestNode(s, k); return n ? gatherStep(n) : null; }
  if (dish ? cookLock(s, dish) : recipeLock(s, r!)) return null;
  let times = BATCH;
  // When two things are missing, fetch the one nobody is already out for.
  const out = (x: ItemId): number => (s.hirelings.some((o) => !o.unpaid && o.job?.kind === 'chain' && o.job.chain === 'gather' && o.aim === x) ? 1 : 0);
  const inputs = (Object.entries(dish ? cookInputs(s, dish) : inputsOf(s, r!)) as [ItemId, number][]).sort((a, b) => out(a[0]) - out(b[0]));
  for (const [x, v] of inputs) {
    const keep = leaves(s, x, !!dish);
    const spare = Math.floor((have(s, x) - keep + 1e-9) / v);
    if (spare < 1) return fetch(x, keep + v * 10);
    times = Math.min(times, spare);
  }
  if (r && recipeShort(s, r, true)) return null;
  const qty = Math.min(target, have(s, k) + times * (dish ? 1 : r!.outputs[k] ?? 1));
  return dish ? { job: { kind: 'cook', dish: k, t: 0 }, goal: { item: k, qty } } : craftStep(r!.id, k, qty);
}

/** What a short item is waiting for when nobody can work on it now ("iron ore and charcoal"), or null. */
export function stockWait(s: GameState, t: TradeId, k: ItemId): string | null {
  if (keepOf(s, k) <= 0 || isCrop(k) || stockLock(s, k) || shareOf(s, k) >= SHORT_AT || stockStep(s, t, k, goalOf(s, k))) return null;
  const dish = findDish(k);
  const r = dish ? null : recipeFor(s, k);
  const need = Object.entries(dish ? cookInputs(s, dish) : r ? inputsOf(s, r) : {}) as [ItemId, number][];
  const names = need.filter(([x, v]) => have(s, x) - leaves(s, x, !!dish) < v - 1e-9).map(([x]) => itemName(x, 2).toLowerCase());
  return names.length ? names.join(' and ') : null;
}

/** Whether the crew makes goods for orders now: the Order Book is read, it's switched on, and a trader is working. */
export const makingOrders = (s: GameState): boolean => !!s.makeOrders && researchAmount(s, 'orders') > 0 && tradersOnDuty(s).length > 0;

/**
 * Goods for an order on the Board (the Order Book, 2026-12-14), soonest to come down first. Only what their trade makes, in
 * the categories the trader fills, from what's in the Storehouse above the half the crew leaves alone. Nobody gathers for
 * an order, and anything left to you (no amount set: the newest metal's bars, silver, gold, cut gems) is never used. They
 * start only if they can finish before it comes down. Bounties and special orders are yours.
 */
export function orderStep(s: GameState, h: Hireling, t: TradeId, taken: Set<ItemId>): { k: ItemId; want: number; step: Step } | null {
  if (!makingOrders(s)) return null;
  load();
  const cats = tradeFill(s);
  const list = s.board.list.filter((c) => !c.bounty && !c.special && !goalMaker(s, { id: c.id })).sort((a, b) => (a.until ?? 0) - (b.until ?? 0));
  const want: Partial<Record<ItemId, number>> = {};
  for (const c of list) {
    const k = c.item;
    want[k] = (want[k] ?? held(s, k, true)) + c.qty; // two orders for the same thing need both amounts
    const need = want[k]! - have(s, k);
    if (need <= 0 || taken.has(k) || !covers.get(t)!.includes(k) || isRaw(k) || isCrop(k) || !cats.includes(tradeCat(k))) continue;
    const dish = findDish(k);
    const r = dish ? null : recipeFor(s, k);
    if (dish ? cookLock(s, dish) : !r || recipeLock(s, r) || recipeShort(s, r, true)) continue;
    const per = dish ? 1 : r!.outputs[k] ?? 1;
    const times = Math.ceil(need / per - 1e-9);
    const inputs = Object.entries(dish ? cookInputs(s, dish) : inputsOf(s, r!)) as [ItemId, number][];
    if (inputs.some(([x, v]) => (tradeOf(x) && !isCrop(x) && keepOf(s, x) <= 0) || have(s, x) - leaves(s, x, !!dish) < v * times - 1e-9)) continue;
    const job = dish ? { kind: 'cook' as const, dish: k, t: 0 } : { kind: 'craft' as const, recipe: r!.id, t: 0 };
    const takes = (times * stepDuration(s, job, false)) / (hirelingRateFor(s, h) * TRADE_SPEED);
    if (s.time + takes > (c.until ?? Math.floor(s.time / REFRESH_S) + 1) * REFRESH_S) continue;
    return { k, want: want[k]!, step: { job, goal: { item: k, qty: want[k]! } } };
  }
  return null;
}

/** What a hireling in a trade does next. Sets their `aim`, the item they're stocking. Null: nothing they can do. */
export function tradeStep(s: GameState, h: Hireling, t: TradeId): Step | null {
  if (t === 'magic') { h.aim = undefined; h.order = undefined; return { job: { kind: 'tend', t: 0 }, goal: null }; }
  const potion = t === 'herb' ? potionStep(s, h) : null;
  if (potion) { h.aim = undefined; h.order = undefined; return potion; }
  const taken = new Set(s.hirelings.filter((o) => o !== h && !o.unpaid && o.job?.kind === 'chain' && isTrade(o.job.chain) && o.aim).map((o) => o.aim!));
  const queue = tradeQueue(s, t).filter((k) => !taken.has(k));
  h.order = undefined;
  const top = (k: ItemId): number => (ITEMS[k].pool ? Math.max(1, goalOf(s, k) - 1) : goalOf(s, k));
  // Orders come before ordinary stock, and after anything you've marked high that's short.
  const order1 = queue.some((k) => priorityOf(s, k) > 0 && shareOf(s, k) < SHORT_AT && stockStep(s, t, k, top(k))) ? null : orderStep(s, h, t, taken);
  if (order1) { h.aim = order1.k; h.order = order1.want; return order1.step; }
  // Everything short gets a turn before anything gets a second one, highest priority first, then lowest share.
  const had = new Set(h.turn?.had);
  const low = queue.filter((k) => shareOf(s, k) < SHORT_AT && stockStep(s, t, k, top(k))); // what can't be made now doesn't hold up a round
  const short = low.filter((k) => !had.has(k) || !low.some((o) => !had.has(o) && priorityOf(s, o) === priorityOf(s, k)));
  const again = low.filter((k) => !short.includes(k));
  // Stay on the item until it's stocked or its turn is over, unless something of a higher priority is short.
  const on = h.aim && queue.includes(h.aim) && have(s, h.aim) < top(h.aim) ? h.aim : null;
  const aim = on && s.time - (h.turn?.from ?? s.time) < TURN ? on : null;
  const above = aim ? low.filter((k) => priorityOf(s, k) > priorityOf(s, aim)) : [];
  const take = (k: ItemId): void => {
    if (k !== h.aim || !h.turn || !aim) {
      const round = low.filter((o) => priorityOf(s, o) === priorityOf(s, k)).every((o) => had.has(o)) ? [] : [...had];
      h.turn = { from: s.time, had: [...new Set([...round, k])] };
    }
    h.aim = k;
  };
  const order = [...above, ...(aim ? [aim] : []), ...[...short, ...again].sort((a, b) => priorityOf(s, b) - priorityOf(s, a))];
  for (const k of order) {
    const step = stockStep(s, t, k, top(k));
    if (step) { take(k); return step; }
  }
  // Everything is stocked: carry on making goods, which have no limit (not gear, and not meals nobody would eat).
  for (const k of queue) {
    if (ITEMS[k].pool || isGear(k) || findDish(k)) continue;
    const step = stockStep(s, t, k, Math.max(goalOf(s, k), have(s, k) + BATCH));
    if (step) { h.aim = k; return step; }
  }
  // Nothing to make: fill the raw stores to the top, then rest.
  for (const k of queue) {
    if (!ITEMS[k].pool || have(s, k) >= goalOf(s, k) - 5) continue;
    const step = stockStep(s, t, k, top(k));
    if (step) { h.aim = k; return step; }
  }
  h.aim = undefined;
  return null;
}

/** Every crop in what an item is made from, however far back (rope: flax and hemp). */
function cropsIn(s: GameState, k: ItemId, depth = 0): ItemId[] {
  if (depth > 5) return [];
  if (isCrop(k)) return [k];
  const dish = findDish(k);
  const r = dish ? null : recipeFor(s, k);
  return (Object.keys(dish ? cookInputs(s, dish) : r ? inputsOf(s, r) : {}) as ItemId[]).flatMap((x) => cropsIn(s, x, depth + 1));
}
/** The crops a trade's goods are made from, for goods it has an amount for. */
const cropsFor = (s: GameState, t: TradeId): ItemId[] => [...new Set(tradeQueue(s, t).filter((k) => !isCrop(k)).flatMap((k) => cropsIn(s, k)))].filter((k) => open(s, k) && keepOf(s, k) > 0);
/** How full a crop's store will be once every plot of it is picked, so four bare plots aren't all sown with the same thing. */
function cropShare(s: GameState, k: ItemId): number {
  const growing = s.beds.filter((b) => b.crop === k && b.plantedAt !== null).reduce((a, b) => a + (b.left || BED_YIELD) * (b.per ?? 1), 0);
  const pick = (cropById(k).use === 'Food' ? FOOD_CROP_PER_PICK : 1) * farmPerPick(s);
  return (have(s, k) + growing * pick) / Math.max(1, goalOf(s, k));
}
/** Enough of a crop, counting what's growing and what stands ripe. */
const cropStocked = (s: GameState, k: ItemId): boolean => cropShare(s, k) >= SHORT_AT;

/**
 * What a hireling sows in the plots you gave them (2026-12-14). Each trade grows only its own crops: a cook food crops,
 * a crafter flax and hemp, a herbalist herbs. First the crops their goods are using, then the rest of their kind.
 * A crop that's stocked comes after every crop that's short, whatever its priority (2026-12-16). Priority orders the
 * short ones; then the crop that's lowest, counting what's growing. They pick only what there's room for (engine.ts
 * pickFarmTask), so once everything is stocked the plots stand ripe as a reserve, a mix of crops. (Until 2026-12-14 a cook farmed for the
 * whole crew, so a cook's plots grew a crafter's flax and hemp.)
 */
export function tradeCrop(s: GameState, t: TradeId): ItemId | null {
  const used = new Set(t === 'herb' ? [...cropsFor(s, t), ...potionHerbs(s)] : cropsFor(s, t));
  const own = t === 'food' || t === 'herb'
    ? tradeItems(s, t).filter((k) => isCrop(k) && keepOf(s, k) > 0 && (t === 'herb' || cropById(k).use === 'Food'))
    : [];
  const wanted = [...new Set([...own, ...used])];
  const rank = (k: ItemId): number => (cropStocked(s, k) ? -9 : 2 * priorityOf(s, k) + (used.has(k) ? 1 : 0)); // stocked crops are all equal
  return wanted.sort((a, b) => rank(b) - rank(a) || cropShare(s, a) - cropShare(s, b))[0] ?? null;
}
