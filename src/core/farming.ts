// Plots: sowing, picking, who tends what, fertilised beds and irrigation. No DOM. (Split out of engine.ts, 2026-12-16.)
import { fail, tackleInfo } from './builds';
import { cookLock } from './cooking';
import { hallCrops } from './halls';
import { Cost, DISHES, FERTILE_FARMING, FERTILE_MAX, FERTILE_STEP, FOOD_CROP_PER_PICK, IRRIGATION_FARMING, IRRIGATION_MAX, IRRIGATION_STEP, ItemId, METALS, TOOL_TIERS, bedCost, fertileCost, irrigationCost, maxBeds } from './data';
import { accessTier, buildingLevel, canAfford, have, itemCap, level, log, overflow, pay, recipeById, withArticle } from './engine';
import { areaOpen, areaTo, exploreLock, exploredCount } from './explore';
import { growthHours, workbenchSpeed } from './formulas';
import { researchAmount } from './journal';
import { extraPlots } from './legacy';
import { findCrop, findDish, recipesFor } from './lookup';
import { GameState } from './state';
import { goalOf, isTrade, tradeCrop } from './trades';
import { fittingBonus } from './works';

// ---------- Farming ----------

/** A plot `owner` tends that needs sowing, or is ripe with room in the Storehouse for what it gives. */
export function farmNow(s: GameState, owner?: number): boolean {
  return !!s.buildings.plot && !!pickFarmTask(s, owner, true);
}

export const cropById = (id: ItemId) => findCrop(id)!;
/** The Farm's levels (1.5% each) and fittings (3% each) give more crops per pick (2026-12-10; they were speed). */
export const farmPerPick = (s: GameState): number => workbenchSpeed(buildingLevel(s, 'plot')) + fittingBonus(s, 'plot');
/**
 * The hoe (Tools, 2026-12-10): a crop needs a hoe of its rung's metal, like a pickaxe at a rock. One tier low still
 * works, with harvesting ×4 as long; two or more low can't plant it. Worn counts as Bronze.
 */
export const cropToolTier = (crop: ItemId): number => METALS.filter((m) => m.rung <= cropById(crop).rung).length;
export const hoeShort = (s: GameState, crop: ItemId): number => Math.max(0, cropToolTier(crop) - accessTier(s.tools.hoe.tier));
export const hoeLock = (s: GameState, crop: ItemId): string | null =>
  hoeShort(s, crop) >= 2 ? `Needs at least ${withArticle(TOOL_TIERS[cropToolTier(crop) - 1])} hoe` : null;
/**
 * Where each crop comes from (Farming; every crop but the first three since 2026-12-18, only the far areas' before).
 * It can be grown once that area is open and you've found something there. Holding some isn't enough.
 */
export const CROP_AREA: Partial<Record<ItemId, number>> = { wheat: 2, marshmint: 3, tomato: 4, emberthyme: 4, hemp: 4, cloudberries: 6, starfennel: 7, dragonroot: 9 };
/** Why a crop's area keeps you from growing it, or null: the way there isn't built, or nothing's been found there yet. */
export function cropLock(s: GameState, id: ItemId): string | null {
  const area = CROP_AREA[id];
  if (area === undefined) return null;
  if (!areaOpen(s, area)) return exploreLock(s, area);
  return exploredCount(s, area)[0] > 0 ? null : `Explore ${areaTo(area)} first`;
}
export const cropFound = (s: GameState, id: ItemId): boolean => cropLock(s, id) === null;
export const growthSeconds = (crop: ItemId): number => growthHours(cropById(crop).rung) * 3600;
export const bedReadyAt = (b: { crop: ItemId; plantedAt: number | null }): number | null =>
  b.plantedAt === null ? null : b.plantedAt + growthSeconds(b.crop);

/** Put items straight into the Storehouse (no trip): the farm is at home. Overflow feeds the altar or is lost. */
export function addToStorehouse(s: GameState, item: ItemId, n: number): void {
  const cap = itemCap(s, item) ?? Infinity;
  const next = have(s, item) + n;
  if (next > cap) s.lostToCap += overflow(s, item, next - cap);
  s.bank[item] = Math.min(cap, next);
}

export function farmTaskValid(s: GameState, i: number, task: 'plant' | 'harvest'): boolean {
  const b = s.beds[i];
  if (!b) return false;
  if (task === 'harvest') return b.plantedAt !== null && b.left > 0 && s.farmTime >= bedReadyAt(b)!;
  return b.plantedAt === null && level(s, 'farming') >= cropById(b.crop).level && hoeShort(s, b.crop) < 2;
}

/** Harvest the first ready bed, else plant the first empty one. */
/**
 * Plots for hirelings (design doc: Farming, Plots for hirelings): a hireling with plots of their own tends only
 * those; you and anyone without plots tend the unassigned ones.
 */
export const plotsOf = (s: GameState, owner: number): number[] => s.beds.flatMap((b, i) => (b.owner === owner ? [i] : []));
const tends = (s: GameState, i: number, owner?: number): boolean =>
  owner !== undefined && plotsOf(s, owner).length ? s.beds[i].owner === owner : s.beds[i].owner === undefined;

/** Whether a hireling's job looks after plots. */
export function farms(s: GameState, h: GameState['hirelings'][number]): boolean {
  if (h.job?.kind === 'farm') return true;
  if (h.job?.kind !== 'chain') return false;
  const { chain, item } = h.job;
  return chain === 'kitchen' || chain === 'food' || chain === 'herb' || (isTrade(chain) && plotsOf(s, h.id).length > 0) || (chain === 'make' && !!item && !!cropIn(item));
}
/** Whether someone will harvest a plot without you coming back: a working hireling who looks after it, or your own farm job. */
export const plotTended = (s: GameState, i: number): boolean =>
  (s.job?.kind === 'farm' && tends(s, i)) || s.hirelings.some((h) => !h.unpaid && farms(s, h) && tends(s, i, h.id));

/** Crops the next pick of a plot gives, and the fraction it still owes. Whole crops only: the last pick rounds what's left. */
export function nextPick(s: GameState, b: GameState['beds'][number]): { got: number; frac: number } {
  const n = (b.frac ?? 0) + (cropById(b.crop).use === 'Food' ? FOOD_CROP_PER_PICK : 1) * (b.per ?? 1) * farmPerPick(s);
  const got = b.left <= 1 ? Math.round(n) : Math.floor(n + 1e-9);
  return { got, frac: b.left <= 1 ? 0 : n - got };
}
/**
 * Whether a hireling would pick plot `i` now (2026-12-16): only when the whole pick fits in the Storehouse, and in a
 * trade, within the amount you keep. Until then the crop stands ripe, so none is wasted.
 */
export function crewPicks(s: GameState, i: number, owner: number): boolean {
  const k = s.beds[i].crop, h = s.hirelings.find((x) => x.id === owner), cap = itemCap(s, k) ?? Infinity;
  if (h?.make && !h.make.wait) return have(s, k) < cap; // something you asked for may need a full store of it
  const { got } = nextPick(s, s.beds[i]);
  const keep = h?.job?.kind === 'chain' && isTrade(h.job.chain) ? goalOf(s, k) || cap : cap;
  return have(s, k) + got <= Math.max(keep, Math.min(cap, got)) + 1e-9;
}

/**
 * `room`: only harvest crops the Storehouse has room for, so one full crop doesn't hold up the others (2026-12-14).
 * A hireling never picks more than there's room for (crewPicks). They always sow, so ripe plots are a reserve.
 */
export function pickFarmTask(s: GameState, owner?: number, room = false): { bed: number; task: 'plant' | 'harvest' } | null {
  const fits = (i: number) => owner !== undefined ? crewPicks(s, i, owner) : !room || have(s, s.beds[i].crop) < (itemCap(s, s.beds[i].crop) ?? Infinity);
  for (let i = 0; i < s.beds.length; i++) if (tends(s, i, owner) && farmTaskValid(s, i, 'harvest') && fits(i)) return { bed: i, task: 'harvest' };
  for (let i = 0; i < s.beds.length; i++) if (tends(s, i, owner) && farmTaskValid(s, i, 'plant')) return { bed: i, task: 'plant' };
  return null;
}

/** The crop somewhere in what `item` is made from (potatoes for crispy shrimp hash, flax for rope's cord), or null. */
export function cropIn(item: ItemId, depth = 0): ItemId | null {
  if (depth > 5) return null;
  if (findCrop(item)) return item;
  const dish = findDish(item);
  if (dish) return dish.crop ?? null;
  const r = recipesFor(item).find((x) => !x.id.endsWith('-rough'));
  for (const k of Object.keys(r?.inputs ?? {}) as ItemId[]) { const c = cropIn(k, depth + 1); if (c) return c; }
  return null;
}

/** What a hireling's plots should grow: the crop their product needs, or for the Kitchen hand the dish crop that's lowest. */
export function plotCrop(s: GameState, owner: number): ItemId | null {
  const h = s.hirelings.find((x) => x.id === owner);
  const j = h?.job;
  if (!j) return null;
  if (j.kind === 'chain' && isTrade(j.chain)) return tradeCrop(s, j.chain);
  if (j.kind === 'chain' && j.chain === 'make' && j.item) return cropIn(j.item);
  if (j.kind === 'cook') return findDish(j.dish)?.crop ?? null;
  if (j.kind === 'craft') return cropIn(Object.keys(recipeById(j.recipe).outputs)[0] as ItemId);
  if (j.kind === 'chain' && j.chain === 'kitchen') {
    const crops = [...new Set(DISHES.filter((d) => d.crop && !cookLock(s, d) && cropFound(s, d.crop)).map((d) => d.crop!))];
    return crops.sort((a, b) => have(s, a) - have(s, b))[0] ?? null;
  }
  return null;
}

/** Give a hireling `n` plots: claim unassigned ones (the last first) or hand back their own. */
export function setPlots(s: GameState, owner: number, n: number): string | null {
  if (!s.hirelings.some((h) => h.id === owner)) return 'No such hireling';
  const mine = plotsOf(s, owner);
  if (n < mine.length) { for (const i of mine.slice(n)) delete s.beds[i].owner; return null; }
  const free = s.beds.flatMap((b, i) => (b.owner === undefined ? [i] : [])).reverse();
  if (n - mine.length > free.length) return 'Not enough free plots';
  for (const i of free.slice(0, n - mine.length)) s.beds[i].owner = owner;
  return null;
}

export function setBedCrop(s: GameState, i: number, crop: ItemId): string | null {
  const b = s.beds[i];
  if (!b) return 'No such plot';
  const c = cropById(crop);
  if (!c) return 'Unknown crop';
  if (level(s, 'farming') < c.level) return `Needs Farming ${c.level}`;
  const al = cropLock(s, crop);
  if (al) return al;
  const hl = hoeLock(s, crop);
  if (hl) return hl;
  if (b.lent) { b.lent.back = crop; if (b.next !== b.lent.crop && b.plantedAt !== null) b.next = crop; return null; } // once the Make is done with it
  // A sown plot keeps growing what's in it; the pick is sown after the harvest.
  if (b.plantedAt === null) { b.crop = crop; delete b.next; } else if (crop === b.crop) delete b.next; else b.next = crop;
  return null;
}

export function bedLock(s: GameState): string | null {
  if (!s.buildings.plot) return 'Needs the Farm';
  const own = s.beds.length - extraPlots(s); // the family plot's are on top of these
  if (own >= maxBeds(level(s, 'farming'))) {
    return own >= 12 ? `All ${s.beds.length} plots dug` : `Next plot at Farming ${(own - 2) * 8}`;
  }
  return null;
}

/** The next plot's price; the family plot's don't make it dearer. */
export const bedPrice = (s: GameState): Cost => bedCost(s.beds.length - extraPlots(s));
export function buyBed(s: GameState): string | null {
  const lock = bedLock(s);
  if (lock) return lock;
  const cost = bedPrice(s);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.beds.push({ crop: 'potato', plantedAt: null, left: 0 });
  log(s, `Dug plot ${s.beds.length}.`);
  return null;
}

// ---------- Fertilised beds (2026-12-03) ----------

/** How fast the farm's clock runs: Bonemeal Beds research, Fertilised beds and Irrigation levels, added together. */
export const growthRate = (s: GameState): number => 1 + researchAmount(s, 'growth') + FERTILE_STEP * (s.fertile ?? 0) + IRRIGATION_STEP * (s.irrigation ?? 0) + hallCrops(s);

export function fertileLock(s: GameState): string | null {
  const n = s.fertile ?? 0;
  if (!s.buildings.plot) return 'Needs the Farm';
  if (n >= FERTILE_MAX) return 'As rich as it gets';
  if (level(s, 'farming') < FERTILE_FARMING * (n + 1)) return `Needs Farming ${FERTILE_FARMING * (n + 1)}`;
  return null;
}

export function upgradeFertile(s: GameState): string | null {
  const lock = fertileLock(s);
  if (lock) return fail(lock);
  const cost = fertileCost(s.fertile ?? 0);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.fertile = (s.fertile ?? 0) + 1;
  log(s, `Dug bonemeal and old crops into the beds. Crops grow ${Math.round(FERTILE_STEP * s.fertile * 100)}% faster.`);
  return null;
}

// ---------- Irrigation (2026-12-15) ----------

export function irrigationLock(s: GameState): string | null {
  const n = s.irrigation ?? 0;
  if (!s.buildings.plot) return 'Needs the Farm';
  if (n >= IRRIGATION_MAX) return 'Top level';
  if (level(s, 'farming') < IRRIGATION_FARMING * (n + 1)) return `Needs Farming ${IRRIGATION_FARMING * (n + 1)}`;
  return null;
}

export function upgradeIrrigation(s: GameState): string | null {
  const lock = irrigationLock(s);
  if (lock) return fail(lock);
  const cost = irrigationCost(s.irrigation ?? 0);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.irrigation = (s.irrigation ?? 0) + 1;
  log(s, `Laid more pipe to the beds. Irrigation makes crops grow ${Math.round(IRRIGATION_STEP * s.irrigation * 100)}% faster.`);
  return null;
}

export function upgradeTackle(s: GameState): string | null {
  const { cost, lock } = tackleInfo(s);
  if (lock) return lock;
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.tackle += 1;
  log(s, `Upgraded your tackle to +${s.tackle}.`);
  return null;
}
