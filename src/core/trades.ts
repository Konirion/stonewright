// Hireling trades (docs/PLAN_CREW_TRADES.md, 2026-12-14): a hireling takes a bundle of skills and keeps everything in it
// stocked, instead of one job. Every item has an amount to keep and a priority; the trade works with nothing set.
import { BED_YIELD, CROPS, FOOD_CROP_PER_PICK, DISHES, ITEMS, itemName, METALS, NODES, PARTS, RECIPES, type ChainId, type ItemId, type RecipeDef, type SkillId } from './data';
import { bestNode, cookInputs, cookLock, craftStep, crewLock, cropFound, cropById, gatherStep, have, hoeShort, inputsOf, itemCap, level, nodeLock, recipeLock, recipeShort, type Step } from './engine';
import type { GameState, Hireling, StockPick } from './state';

export type TradeId = 'metal' | 'wood' | 'food' | 'craft' | 'herb' | 'gather';
export interface TradeDef { id: TradeId; name: string; role: string; desc: string }
/**
 * Seven ways to use a slot, with the trader (2026-12-14), for five slots: what to go without is the choice. Makers (the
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
    const item = Object.keys(r.outputs)[0] as ItemId;
    // The rough-gem recipe is a fallback for when there are no cut gems, never a first choice.
    makers.set(item, [...(makers.get(item) ?? []), r].sort((a, b) => Number(a.id.endsWith('-rough')) - Number(b.id.endsWith('-rough'))));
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
  };
  for (const t of TRADES) covers.set(t.id, [...new Set(own[t.id])]);
}
/** Stone and clay, and what they're baked into: the builder's, though baking is Smithing. */
const MASONRY: ItemId[] = ['stone', 'clay', 'fireClay', 'bricks', 'firebricks'];
const isRaw = (k: ItemId) => NODES.some((n) => n.item === k);
/** Whether a trade keeps an item stocked, rather than only fetching it for what they make. */
const stocks = (t: TradeId, k: ItemId): boolean => { load(); return covers.get(t)!.includes(k) && (t === 'gather' || t === 'food' || !isRaw(k)); };
const isCrop = (k: ItemId) => CROPS.some((c) => c.id === k);
const recipeFor = (s: GameState, k: ItemId): RecipeDef | null => {
  load();
  if (k === 'doses') { // the strongest herb they have, else the strongest they can grow. Fangs and ears are left to you.
    const open = (makers.get(k) ?? []).filter((r) => !r.needsFound && !recipeLock(s, r)).sort((a, b) => b.brewTier! - a.brewTier!);
    const herb = (r: RecipeDef) => Object.keys(r.inputs)[0] as ItemId;
    return open.find((r) => have(s, herb(r)) >= 1) ?? open.find((r) => canGrow(s, herb(r))) ?? open[0] ?? null;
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
  const d = DISHES.find((x) => x.id === k);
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
  return k === m.bar || PARTS.some((p) => p.metal === m.id && p.id === k) || (k === m.ore && !METALS.some((o) => o.ore === k && o.rung < m.rung)); // iron ore also makes iron, so it stays theirs
}
/** How many of an item the crew keeps by default: a full store, 100 of a made good, 20 of a meal, or none. */
export function defaultKeep(s: GameState, k: ItemId): number {
  if (OFF.includes(k) || isGear(k) || newest(s, k) || RECIPES.some((r) => r.skill === 'crafting' && (r.outputs[k] ?? 0) > 0 && !['cord', 'rope', 'leather'].includes(k))) return 0;
  if (ITEMS[k].pool) return Infinity;
  return DISHES.some((d) => d.id === k) ? MEAL_KEEP : MADE_KEEP;
}
export type Priority = 1 | 0 | -1;
export const PRIORITIES: [Priority, string][] = [[1, 'High'], [0, 'Medium'], [-1, 'Low']];
export const priorityOf = (s: GameState, k: ItemId): Priority => s.stock?.[k]?.pri ?? 0;
/** The amount to keep: Infinity for "keep the store full", 0 for "left to you". */
export const keepOf = (s: GameState, k: ItemId): number => { const v = s.stock?.[k]?.keep; return v === 'full' ? Infinity : v ?? defaultKeep(s, k); };
/** The amount as a number: never more than the store holds. */
export const goalOf = (s: GameState, k: ItemId): number => Math.min(keepOf(s, k), itemCap(s, k) ?? Infinity);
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
 */
export const reserveOf = (s: GameState, k: ItemId): number => (isCrop(k) || !tradeOf(k) ? 0 : goalOf(s, k) / 2);

/** A trade's items that have an amount, what's needed first on top: by priority, then the lowest share of its amount. */
export function tradeQueue(s: GameState, t: TradeId): ItemId[] {
  return tradeItems(s, t).filter((k) => keepOf(s, k) > 0 && !stockLock(s, k))
    .map((k) => ({ k, p: priorityOf(s, k), sh: shareOf(s, k) })).sort((a, b) => b.p - a.p || a.sh - b.sh).map((x) => x.k);
}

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
  const dish = DISHES.find((d) => d.id === k);
  const r = dish ? null : recipeFor(s, k);
  if (!dish && !r) { const n = bestNode(s, k); return n ? gatherStep(n) : null; }
  if (dish ? cookLock(s, dish) : recipeLock(s, r!)) return null;
  let times = BATCH;
  // When two things are missing, fetch the one nobody is already out for.
  const out = (x: ItemId): number => (s.hirelings.some((o) => !o.unpaid && o.job?.kind === 'chain' && o.job.chain === 'gather' && o.aim === x) ? 1 : 0);
  const inputs = (Object.entries(dish ? cookInputs(s, dish) : inputsOf(s, r!)) as [ItemId, number][]).sort((a, b) => out(a[0]) - out(b[0]));
  for (const [x, v] of inputs) {
    const spare = Math.floor((have(s, x) - reserveOf(s, x) + 1e-9) / v);
    if (spare < 1) return fetch(x, reserveOf(s, x) + v * 10);
    times = Math.min(times, spare);
  }
  if (r && recipeShort(s, r)) return null;
  const qty = Math.min(target, have(s, k) + times * (dish ? 1 : r!.outputs[k] ?? 1));
  return dish ? { job: { kind: 'cook', dish: k, t: 0 }, goal: { item: k, qty } } : craftStep(r!.id, k, qty);
}

/** What a short item is waiting for when nobody can work on it now ("iron ore and charcoal"), or null. */
export function stockWait(s: GameState, t: TradeId, k: ItemId): string | null {
  if (keepOf(s, k) <= 0 || isCrop(k) || stockLock(s, k) || shareOf(s, k) >= SHORT_AT || stockStep(s, t, k, goalOf(s, k))) return null;
  const dish = DISHES.find((d) => d.id === k);
  const r = dish ? null : recipeFor(s, k);
  const need = Object.entries(dish ? cookInputs(s, dish) : r ? inputsOf(s, r) : {}) as [ItemId, number][];
  const names = need.filter(([x, v]) => have(s, x) - reserveOf(s, x) < v - 1e-9).map(([x]) => itemName(x, 2).toLowerCase());
  return names.length ? names.join(' and ') : null;
}

/** What a hireling in a trade does next. Sets their `aim`, the item they're stocking. Null: nothing they can do. */
export function tradeStep(s: GameState, h: Hireling, t: TradeId): Step | null {
  const taken = new Set(s.hirelings.filter((o) => o !== h && !o.unpaid && o.job?.kind === 'chain' && isTrade(o.job.chain) && o.aim).map((o) => o.aim!));
  const queue = tradeQueue(s, t).filter((k) => !taken.has(k));
  const top = (k: ItemId): number => (ITEMS[k].pool ? Math.max(1, goalOf(s, k) - 1) : goalOf(s, k));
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
    if (ITEMS[k].pool || isGear(k) || DISHES.some((d) => d.id === k)) continue;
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
  const dish = DISHES.find((d) => d.id === k);
  const r = dish ? null : recipeFor(s, k);
  return (Object.keys(dish ? cookInputs(s, dish) : r ? inputsOf(s, r) : {}) as ItemId[]).flatMap((x) => cropsIn(s, x, depth + 1));
}
/** The crops a trade's goods are made from, for goods it has an amount for. */
const cropsFor = (s: GameState, t: TradeId): ItemId[] => [...new Set(tradeQueue(s, t).filter((k) => !isCrop(k)).flatMap((k) => cropsIn(s, k)))].filter((k) => open(s, k) && keepOf(s, k) > 0);
/** How full a crop's store will be once every plot of it is picked, so four bare plots aren't all sown with the same thing. */
function cropShare(s: GameState, k: ItemId): number {
  const growing = s.beds.filter((b) => b.crop === k && b.plantedAt !== null).reduce((a, b) => a + (b.left || BED_YIELD) * (b.per ?? 1), 0);
  return (have(s, k) + growing * (cropById(k).use === 'Food' ? FOOD_CROP_PER_PICK : 1)) / Math.max(1, goalOf(s, k));
}

/**
 * What a hireling sows in the plots you gave them (2026-12-14). A cook farms for the whole crew: first the crops someone
 * is using (food for the meals, flax and hemp with a crafter, herbs with a herbalist), then the rest. Anyone else with
 * plots, grows only what their own goods need. Priority comes first, then the crop that's lowest, counting what's growing.
 */
export function tradeCrop(s: GameState, t: TradeId): ItemId | null {
  const used = t === 'food' ? new Set(s.hirelings.flatMap((h) => {
    if (h.job?.kind !== 'chain') return [];
    if (isTrade(h.job.chain)) return cropsFor(s, h.job.chain);
    return h.job.item ? cropsIn(s, h.job.item) : [];
  })) : new Set(cropsFor(s, t));
  const own = t === 'food' || t === 'herb' ? tradeItems(s, t).filter((k) => isCrop(k) && keepOf(s, k) > 0) : [];
  const wanted = [...new Set([...own, ...used])];
  const use = (k: ItemId): number => (used.has(k) && cropShare(s, k) < SHORT_AT ? 1 : 0); // once those are stocked, the others get a turn
  return wanted.sort((a, b) => priorityOf(s, b) - priorityOf(s, a) || use(b) - use(a) || cropShare(s, a) - cropShare(s, b))[0] ?? null;
}
