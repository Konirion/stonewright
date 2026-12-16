// What a hireling on a chain or a Make does next: working back from what's wanted to what can be done now. No DOM. (Split out of engine.ts, 2026-12-16.)
import { cookFood, cookLock, cookShort, fuelToCut } from './cooking';
import { ACOLYTE, BAR_TARGET, BUILDINGS, CHAINS, ChainId, DISHES, DISH_TARGET, GEAR_TARGET, ITEMS, ItemId, NODES, NodeDef, PLANK_TARGET, POTION_FULL_H, RECIPES, RecipeDef } from './data';
import { type Worker, type WorkerRules, crewLock, have, hint, hirelingRules, inputsOf, itemCap, level, nodeLock, potionSeconds, recipeById, recipeLock, recipeShort, runWorker, setWorkerJob } from './engine';
import { cropById, cropFound, farmNow, farms, pickFarmTask } from './farming';
import { findCrop, findDish, recipesFor } from './lookup';
import { growLock } from './makecrops';
import { spareOf } from './makes';
import { GameState, Job } from './state';
import { isTrade, tradeItems, tradeStep } from './trades';

// ---------- Hireling chains ----------

/** Chains need the foreman's office (a Leadership 10 project); the Kitchen hand also needs the Kitchen. */
export function chainLock(s: GameState, chain: ChainId): string | null {
  if (chain === 'magic') return !s.buildings.sanctum ? 'Needs the Sanctum' : level(s, 'magic') < ACOLYTE.magic ? `Needs Magic ${ACOLYTE.magic}` : null;
  if (isTrade(chain)) return tradeItems(s, chain).length ? null : 'Nothing in this trade yet';
  const c = CHAINS.find((x) => x.id === chain)!;
  if (!s.projects.includes('foreman')) return "Needs the foreman's office";
  if (c.station && !s.buildings[c.station]) return `Needs the ${BUILDINGS.find((b) => b.id === c.station)!.name}`;
  return null;
}

/** Where a make job stops unless you set it: bars and parts 100, planks 200, gear 5, dishes 50. */
export function makeTarget(item: ItemId): number {
  if (findDish(item)) return DISH_TARGET;
  if (RECIPES.some((r) => r.group === 'gear' && r.outputs[item])) return GEAR_TARGET;
  if (item === 'planks' || item === 'hardPlanks' || item === 'exoticPlanks') return PLANK_TARGET;
  return BAR_TARGET;
}

/**
 * Which of an item's recipes to try first: seam ore before scrap (a sixth of the digging for an Orichalcum bar;
 * 2026-12-15: a Make always dug the scrap), and rough gems only when there's nothing else.
 */
export const makeOrder = (r: RecipeDef): number => (r.id === 'smelt-seam' ? -1 : r.id.endsWith('-rough') ? 1 : 0);

/**
 * The recipe a Make or a hireling uses for `item`: the plain one you have unlocked, or the rough-gem one when the cut
 * gem can't be had (2026-12-15: a Make for a cobalt sword got the bars, then stopped for want of a cut sapphire, with
 * rough ones in the Storehouse).
 */
export const makerRecipe = (s: GameState, item: ItemId, qty = 1, you = false): RecipeDef | null => {
  const rs = recipesFor(item).filter((r) => !recipeLock(s, r)).sort((a, b) => makeOrder(a) - makeOrder(b));
  return (rs.length > 1 ? rs.find((r) => inputsMakeable(s, r, item, qty, you, 0)) : undefined) ?? rs[0] ?? null;
};

/**
 * Whether everything that goes into `qty` of an item is in hand or within reach (2026-12-15). planMake only finds the
 * first step, so a Make could set off for something it could never finish. Crops count even while they're growing.
 */
export function makeable(s: GameState, item: ItemId, qty: number, you: boolean, depth = 0): boolean {
  if (spareOf(s, item, !you) + 1e-9 >= qty) return true;
  if (depth > 6) return false;
  if (findCrop(item)) return !!s.buildings.plot && cropFound(s, item) && level(s, 'farming') >= cropById(item).level;
  const dish = findDish(item);
  if (dish) return !cookLock(s, dish) && makeable(s, dish.fish, 1, you, depth + 1) && (!dish.crop || makeable(s, dish.crop, 1, you, depth + 1));
  if (nodeFor(s, item, you)) return true;
  return recipesFor(item).some((r) => !recipeLock(s, r) && inputsMakeable(s, r, item, qty, you, depth));
}
function inputsMakeable(s: GameState, r: RecipeDef, item: ItemId, qty: number, you: boolean, depth: number): boolean {
  const runs = Math.max(1, Math.ceil((qty - spareOf(s, item, !you)) / (r.outputs[item] ?? 1) - 1e-9));
  return (Object.entries(inputsOf(s, r)) as [ItemId, number][]).every(([k, v]) => makeable(s, k, v * runs, you, depth + 1));
}

/** How much of an input to make before going back up the chain: about 10 actions' worth, within its cap. */
const MAKE_BATCH = 10;

/**
 * The next step toward `target` of `item`, working back through what it needs: an input that's short is made
 * (or gathered) first, ore to bars, logs to charcoal and planks, bars to parts and gear. Null means wait:
 * the target is reached, or something it needs can't be made (a gem that only drops, a locked recipe).
 * `make`: for a Make, which tends its own plots (makecrops.ts). A crop that's short is noted there, and the rest is worked on.
 */
export function planMake(s: GameState, item: ItemId, target: number, depth = 0, owner?: number, you = false, make?: { wait?: ItemId }): Step | null {
  const spare = (k: ItemId): number => spareOf(s, k, !you); // what other Makes hold doesn't count (2026-12-16)
  if (depth > 6 || spare(item) >= target - 1e-9) return null;
  // You, making for a board order (2026-12-14): only as much of each input as the order needs, and every spot you can
  // reach (hirelings stay out of areas whose boss is unbeaten).
  const bestNode = (st: GameState, k: ItemId) => nodeFor(st, k, you);
  const crop = (k: ItemId): null => { if (make && !growLock(s, k, !you, owner)) make.wait ??= k; return null; };
  if (make && findCrop(item)) return crop(item);
  if (findCrop(item)) return pickFarmTask(s, owner, true) ? { job: { kind: 'farm', t: 0 }, goal: null } : null; // grown, not made
  const dish = findDish(item);
  if (dish) {
    if (cookLock(s, dish)) return null;
    // What one dish takes: more than one fish from salmon up (2026-12-15: with one tuna left this read as out of fuel, and
    // whoever was making the meal chopped wood for good).
    const food = cookFood(s, dish);
    const lacks = (k: ItemId) => spare(k) + 1e-9 < (food[k] ?? 0);
    if (lacks(dish.fish)) { const n = bestNode(s, dish.fish); return n ? gatherStep(n) : null; }
    if (make && dish.crop && lacks(dish.crop)) {
      crop(dish.crop); // meanwhile, the fish for all of them
      const all = (food[dish.fish] ?? 0) * (target - spare(item)), n = bestNode(s, dish.fish);
      return n && spare(dish.fish) < Math.min(all, (itemCap(s, dish.fish) ?? Infinity) - 1) - 1e-9 ? gatherStep(n) : null;
    }
    if (dish.crop && lacks(dish.crop)) { const f = pickFarmTask(s, owner, true); return f ? { job: { kind: 'farm', t: 0 }, goal: null } : null; }
    if (cookShort(s, dish, !you)) { const n = bestNode(s, fuelToCut(s)); return n ? gatherStep(n) : null; }
    return { job: { kind: 'cook', dish: dish.id, t: 0 }, goal: { item, qty: target } };
  }
  const r = makerRecipe(s, item, you ? target : spare(item) + 1, you);
  if (r) {
    let short = false;
    for (const [k, v] of Object.entries(inputsOf(s, r)) as [ItemId, number][]) {
      if (spare(k) + 1e-9 >= v) continue;
      const cap = itemCap(s, k) ?? Infinity;
      const runs = you ? Math.ceil((target - spare(item)) / (r.outputs[item] ?? 1) - 1e-9) : MAKE_BATCH;
      // A Make waiting on a crop gets on with the other inputs.
      const step = planMake(s, k, Math.min(cap, you ? v * runs : spare(k) + v * MAKE_BATCH), depth + 1, owner, you, make);
      if (step || !make) return step;
      short = true;
    }
    if (short) return null;
    if (recipeShort(s, r, !you)) return null; // its output has no room
    return craftStep(r.id, item, target);
  }
  const n = bestNode(s, item);
  return n ? gatherStep(n) : null;
}

/** About a day of meals for the whole crew (3 hirelings' meals a real hour, with dishes lasting 2 days). */
export const kitchenTarget = (s: GameState): number => 20 + 10 * s.hirelings.length;

/** The fastest unlocked node for an item (speed is all that matters here, not XP). */
export function bestNode(s: GameState, item: ItemId): NodeDef | null {
  // Chains are only ever a hireling's job, so spots behind an unbeaten boss are left out (crewLock).
  return nodeFor(s, item, false);
}
const nodeFor = (s: GameState, item: ItemId, you: boolean): NodeDef | null =>
  NODES.filter((n) => n.item === item && !nodeLock(s, n) && (you || !crewLock(s, n))).sort((a, b) => a.rung - b.rung)[0] ?? null;

export const spotFor = nodeFor;

export type Step = { job: Job; goal: { item: ItemId; qty: number } | null };
export const gatherStep = (n: NodeDef): Step => ({ job: { kind: 'gather', node: n.id, phase: 'out', t: 0, then: null }, goal: null });
export const craftStep = (recipe: string, item: ItemId, qty: number): Step => ({ job: { kind: 'craft', recipe, t: 0 }, goal: { item, qty } });

/** The next step of a chain: whatever is short, nearest the finished good first. Null means nothing to do. */
export function chooseChainStep(s: GameState, job: Extract<Job, { kind: 'chain' }>, stockTarget?: number, owner?: number): Step | null {
  if (chainLock(s, job.chain)) return null;
  // No stop value means keep going until something runs out (changed 2026-11-30: hirelings are meant to be left alone).
  if (job.chain === 'make') {
    if (!job.item) return null;
    const target = stockTarget ?? Infinity;
    // Waiting on something that grows (or drops): rather than stand idle, stock up the raw things it's made from
    // that can be gathered, until their store is full (2026-11-30).
    // Nothing to make right now (waiting on crops or drops, or the stock is reached): top up the raw inputs
    // instead, so a hireling only stands idle once every input's store is full.
    return planMake(s, job.item, target, 0, owner) ?? stockUp(s, [job.item]);
  }
  // Kitchen hand: crops, then fish, then whichever dish is lowest.
  const target = kitchenTarget(s);
  const dishes = DISHES.filter((d) => d.station !== 'firepit' && !cookLock(s, d)); // meals: grilled fish isn't one
  if (!dishes.length) return null;
  const cookable = dishes.filter((d) => !cookShort(s, d, true) && spareOf(s, d.id, true) < target).sort((a, b) => have(s, a.id) - have(s, b.id));
  const cropsLow = dishes.some((d) => !!d.crop && have(s, d.crop) < target);
  if (cropsLow && pickFarmTask(s, owner, true)) return { job: { kind: 'farm', t: 0 }, goal: null };
  const fishLow = dishes.map((d) => d.fish).find((f) => have(s, f) < target && bestNode(s, f));
  if (fishLow && !cookable.length) return gatherStep(bestNode(s, fishLow)!);
  if (cookable.length) return { job: { kind: 'cook', dish: cookable[0].id, t: 0 }, goal: { item: cookable[0].id, qty: target } };
  if (fishLow) return gatherStep(bestNode(s, fishLow)!);
  // Dishes stocked (or waiting on crops): keep the fish and fuel topped up rather than stand idle.
  return stockUp(s, dishes.map((d) => d.id));
}

/** The gatherable raw items `item` is made from (fish and fuel for a dish, ore and logs for bars). */
function rawInputs(s: GameState, item: ItemId, depth = 0): ItemId[] {
  if (depth > 6) return [];
  if (bestNode(s, item)) return [item];
  const dish = findDish(item);
  if (dish) return [dish.fish, fuelToCut(s)];
  const r = makerRecipe(s, item);
  return r ? [...new Set((Object.keys(inputsOf(s, r)) as ItemId[]).flatMap((k) => rawInputs(s, k, depth + 1)))] : [];
}

/**
 * Nothing else to do: a gathering step for the raw input of `item` that is emptiest as a share of its store,
 * so every input stays topped up instead of one filling before the next starts. Null when they're all full.
 */
function stockUp(s: GameState, items: ItemId[]): Step | null {
  const share = (x: ItemId) => have(s, x) / (itemCap(s, x) ?? Infinity);
  const k = [...new Set(items.flatMap((i) => rawInputs(s, i)))]
    .filter((x) => have(s, x) < (itemCap(s, x) ?? Infinity) - 1)
    .sort((a, b) => share(a) - share(b))[0];
  const n = k ? bestNode(s, k) : null;
  return n ? gatherStep(n) : null;
}

/** Your Storehouse filled while you gather: you carry on and drop the rest (the log line and the away alert). */
export function fullKeepGoing(n: NodeDef): string {
  const [verb, what] = n.skill === 'mining' ? ['mining', 'mine'] : n.skill === 'fishing' ? ['fishing', 'catch'] : ['chopping', 'cut'];
  return `Storehouse full of ${ITEMS[n.item].name.toLowerCase()}: you keep ${verb} and drop what you ${what}.`;
}

/** What a hireling's time is counted under in the anonymous stats: their trade, or trader, maker (a make job), make (a Make you handed them) or single. */
export const crewJobKey = (h: GameState['hirelings'][number]): string =>
  h.make && !h.make.wait ? 'make' : h.job?.kind === 'trade' ? 'trader' : h.job?.kind === 'chain' ? (isTrade(h.job.chain) ? h.job.chain : 'maker') : 'single';
export function countCrew(s: GameState, key: string, work: number, rest: number, lost = 0): void {
  const c = ((s.stats.crewJobs ??= {})[key] ??= { work: 0, rest: 0, lost: 0 });
  c.work += work; c.rest += rest; c.lost += lost;
}

/** Hirelings who found nothing to do when they last looked (runChain). */
const waiting = new WeakSet<object>();
/** Run a chained hireling for dt seconds of their own time, switching steps as each one finishes. Returns the time they had nothing to do. */
export function runChain(s: GameState, h: GameState['hirelings'][number], dt: number): number {
  const job = h.job as Extract<Job, { kind: 'chain' }>;
  const rules: WorkerRules = hirelingRules(s, s.hirelings.indexOf(h), true);
  let left = dt;
  // Crops take hours, so a hireling whose job grows something reaps and sows the moment a plot is ready or empty,
  // breaking off cooking or crafting at home to do it. On a trip they turn for home with what they have (2026-12-14): a
  // slow hireling takes a quarter of an hour to fill a pack, and an empty plot grows nothing.
  const trade = isTrade(job.chain) ? job.chain : null;
  const grows = farms(s, h);
  for (let guard = 0; left > 1e-9 && guard < 10_000; guard++) {
    if (grows && (!h.step || h.step.kind === 'cook' || h.step.kind === 'craft') && farmNow(s, h.id)) {
      h.step = { kind: 'farm', t: 0 }; h.stepGoal = null;
    }
    if (grows && h.step?.kind === 'gather' && h.step.phase !== 'back' && farmNow(s, h.id)) {
      const w: Worker = { job: h.step, pack: h.pack };
      setWorkerJob(w, null, s);
      h.step = w.job; h.stepGoal = null;
      continue;
    }
    // A potion's doses aren't in the Storehouse: a herbalist topping one up stops at its hours (trades.ts potionStep).
    const full = h.step?.kind === 'craft' && h.potion && recipeById(h.step.recipe).potion === h.potion && potionSeconds(s, h.potion) >= POTION_FULL_H * 3600;
    const reached = full || (h.stepGoal && (trade ? have(s, h.stepGoal.item) : spareOf(s, h.stepGoal.item, true)) >= h.stepGoal.qty);
    if (!h.step || reached) {
      // With nothing to do last time, look again once a second, not every frame (2026-12-16).
      if (!h.step && waiting.has(h) && Math.floor(s.time) === Math.floor(s.time + dt)) return left;
      const next = trade ? tradeStep(s, h, trade) : chooseChainStep(s, job, h.chainTarget, h.id);
      if (!next) { // nothing short: wait
        if (h.step && !trade) hint(s, `${h.name} has filled the stockpile and is waiting.`);
        h.step = null; h.stepGoal = null; waiting.add(h); return left;
      }
      waiting.delete(h);
      h.step = next.job;
      h.stepGoal = next.goal;
    }
    const inner: Worker = { job: h.step, pack: h.pack };
    // A trade looks up often while crafting, so it stops at the stock it leaves alone.
    const slice = Math.min(left, trade && (h.step?.kind === 'craft' || h.step?.kind === 'cook') ? 20 : 120);
    const rest = runWorker(s, inner, rules, slice);
    h.pack = inner.pack;
    h.step = inner.job;
    left -= slice - rest;
    if (rest > 1e-9 && slice - rest < 1e-9 && !inner.job) return left; // stopped without doing anything: wait
  }
  return 0;
}
