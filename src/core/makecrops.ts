// Crops for a Make (2026-12-16): which plots grow what it's short of, what to tend now, and how long until it's ripe. No DOM.
// Design doc: Assign, crops. A Make borrows plots: each goes back to the crop you had picked once it isn't needed.
import { makerRecipe, spotFor } from './chains';
import { cookFood, cookLock } from './cooking';
import { BED_YIELD, Cost, FOOD_CROP_PER_PICK, ItemId, itemName } from './data';
import { have, inputsOf, itemCap, level } from './engine';
import { bedReadyAt, cropById, cropLock, farmPerPick, farmTaskValid, growthRate, growthSeconds, hoeLock } from './farming';
import { findCrop, findDish } from './lookup';
import { spareOf } from './makes';
import type { Bed, GameState } from './state';

export type Make = NonNullable<GameState['order']>;
/** What a plot's loan is filed under: the build's action, or the board order's number. */
export const makeKey = (g: { id?: number; act?: string }): string => g.act ?? `#${g.id}`;
/** Being worked on now, rather than waiting for a crop. */
export const active = (g: Make | undefined): g is Make => !!g && !g.wait;

/** The crops `need` is short of, working back through everything it's made from (flax for the cord in a net). */
export function cropNeeds(s: GameState, need: Cost, crew: boolean): Cost {
  const left = new Map<ItemId, number>(), out: Cost = {};
  const walk = (item: ItemId, qty: number, depth: number): void => {
    const had = left.get(item) ?? spareOf(s, item, crew), short = qty - had;
    left.set(item, Math.max(0, -short));
    if (short <= 1e-9 || depth > 6) return;
    if (findCrop(item)) { out[item] = (out[item] ?? 0) + short; return; }
    const dish = findDish(item);
    if (dish) {
      if (!cookLock(s, dish)) for (const [k, v] of Object.entries(cookFood(s, dish)) as [ItemId, number][]) walk(k, v * Math.ceil(short - 1e-9), depth + 1);
      return;
    }
    if (spotFor(s, item, !crew)) return; // gathered
    const r = makerRecipe(s, item, qty, !crew);
    if (!r) return;
    const runs = Math.ceil(short / (r.outputs[item] ?? 1) - 1e-9);
    for (const [k, v] of Object.entries(inputsOf(s, r)) as [ItemId, number][]) walk(k, v * runs, depth + 1);
  };
  for (const [k, v] of Object.entries(need) as [ItemId, number][]) walk(k, v, 0);
  return out;
}

/** Plots a Make can use: unassigned ones, and for a hireling their own too. Never another hireling's. */
const tendable = (b: Bed, owner?: number): boolean => b.owner === undefined || b.owner === owner;
/** Why a Make can't grow a crop, or null. With `crew` and no `owner`, anyone in the crew will do. */
export function growLock(s: GameState, crop: ItemId, crew: boolean, owner?: number): string | null {
  const name = itemName(crop, 2).toLowerCase(), lv = cropById(crop).level;
  if (!s.buildings.plot) return `Needs the Farm, to grow ${name}`;
  if (level(s, 'farming') < lv) return `Needs Farming ${lv}, to grow ${name}`;
  const area = cropLock(s, crop);
  if (area) return `${area}, to grow ${name}`;
  const hoe = hoeLock(s, crop);
  if (hoe) return `${hoe}, to sow ${name}`;
  if (!s.beds.some((b) => tendable(b, owner) || (crew && owner === undefined))) return `No free plot for ${name}: every plot belongs to a hireling`;
  return null;
}
/** The first crop in `need` that can't be grown, as a reason. */
export function growWhy(s: GameState, need: Cost, crew: boolean, owner?: number): string | null {
  for (const k of Object.keys(cropNeeds(s, need, crew)) as ItemId[]) { const w = growLock(s, k, crew, owner); if (w) return w; }
  return null;
}

const readyIn = (s: GameState, b: Bed): number => (b.plantedAt === null ? 0 : Math.max(0, bedReadyAt(b)! - s.farmTime));
const growing = (b: Bed, crop: ItemId): boolean => b.plantedAt !== null && b.crop === crop;
/** Crops a plot still gives: what's left in it, or a fresh sowing. */
const gives = (s: GameState, crop: ItemId, b?: Bed): number =>
  (b ? b.left * (b.per ?? 1) : BED_YIELD) * (cropById(crop).use === 'Food' ? FOOD_CROP_PER_PICK : 1) * farmPerPick(s);

export interface CropPlan { crop: ItemId; qty: number; /** Plots it takes. */ plots: number; /** Seconds until the last of it is ripe; Infinity with no plot to spare. */ s: number; /** Plots to borrow. */ borrow: number[] }
/** How each missing crop gets grown: what's already growing first, then empty plots, then those due for picking soonest. */
export function cropPlans(s: GameState, need: Cost, crew: boolean, owner?: number, key?: string, most = Infinity): CropPlan[] {
  const taken = new Set<number>();
  return (Object.entries(cropNeeds(s, need, crew)) as [ItemId, number][]).map(([crop, qty]) => {
    const open = s.beds.flatMap((b, i) => (tendable(b, owner) && !taken.has(i) && (!b.lent || b.lent.key === key) ? [i] : []))
      .sort((x, y) => readyIn(s, s.beds[x]) - readyIn(s, s.beds[y]) || Number(!!s.beds[y].lent) - Number(!!s.beds[x].lent)
        || Number(s.beds[y].owner !== undefined) - Number(s.beds[x].owner !== undefined) || x - y);
    let got = 0, wait = 0, used = 0;
    for (const i of open) {
      if (got >= qty - 1e-9) break;
      if (!growing(s.beds[i], crop)) continue;
      got += gives(s, crop, s.beds[i]); wait = readyIn(s, s.beds[i]); used += 1; taken.add(i);
    }
    const sowings = got >= qty - 1e-9 ? 0 : Math.ceil((qty - got) / gives(s, crop) - 1e-9);
    const borrow = open.filter((i) => !growing(s.beds[i], crop)).slice(0, Math.max(0, Math.min(sowings, most - taken.size)));
    for (const i of borrow) taken.add(i);
    const plots = used + borrow.length;
    if (sowings) wait = plots ? Math.max(wait, ...borrow.map((i) => readyIn(s, s.beds[i]))) + Math.ceil(sowings / (borrow.length || plots)) * growthSeconds(crop) : Infinity;
    return { crop, qty, plots, s: wait / growthRate(s), borrow };
  });
}

/** Back to the crop you had picked: at once if the plot's empty, else after what's in it. */
function giveBack(b: Bed): void {
  const back = b.lent!.back;
  if (b.plantedAt === null) { b.crop = back; delete b.next; }
  else if (b.crop === back) delete b.next; else b.next = back;
}
/** Plots borrowed by a Make that has ended, whatever ended it. */
export function freePlots(s: GameState): void {
  if (!s.beds.some((b) => b.lent)) return;
  const on = new Set([s.order, ...s.hirelings.map((h) => h.make)].flatMap((g) => (g ? [makeKey(g)] : [])));
  for (const b of s.beds) if (b.lent && !on.has(b.lent.key)) { giveBack(b); delete b.lent; }
}

/** Borrow the plots a Make needs and give back those it doesn't. */
function borrowPlots(s: GameState, g: Make, owner?: number): CropPlan[] {
  const key = makeKey(g), plans = cropPlans(s, g.need, owner !== undefined, owner, key, g.plots);
  const want = new Map(plans.flatMap((p) => p.borrow.map((i) => [i, p.crop] as const)));
  s.beds.forEach((b, i) => {
    const crop = want.get(i);
    if (crop) {
      b.lent = { key, crop, back: b.lent?.back ?? b.next ?? b.crop };
      if (b.plantedAt === null) { b.crop = crop; delete b.next; } else b.next = crop;
    } else if (b.lent?.key === key) {
      giveBack(b);
      if (b.plantedAt === null) b.lent.done = true; // emptied for the Make: sown again before they finish
      else if (b.crop !== b.lent.crop) delete b.lent; // never got as far as sowing it
    }
  });
  return plans;
}
/** What a Make can do on the farm now: pick what it's short of, clear a ripe plot it has borrowed, or sow one. */
export function makeTask(s: GameState, g: Make, owner?: number): { bed: number; task: 'plant' | 'harvest' } | null {
  if (!s.beds.length) return null;
  const key = makeKey(g), short = new Set(borrowPlots(s, g, owner).map((p) => p.crop));
  if (!short.size && !s.beds.some((b) => b.lent?.key === key)) return null;
  const find = (task: 'plant' | 'harvest', ok: (b: Bed) => boolean) => {
    const bed = s.beds.findIndex((b, i) => tendable(b, owner) && (!b.lent || b.lent.key === key) && ok(b) && farmTaskValid(s, i, task));
    return bed < 0 ? null : { bed, task };
  };
  return find('harvest', (b) => short.has(b.crop) && have(s, b.crop) < (itemCap(s, b.crop) ?? Infinity) - 1e-9)
    ?? find('harvest', (b) => !!b.lent && b.next === b.lent.crop)
    ?? find('plant', (b) => !!b.lent);
}
