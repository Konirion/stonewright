// The fire, its fuel, burning, and what a dish takes. No DOM. (Split out of engine.ts, 2026-12-16.)
import { bestNode } from './chains';
import { Cost, DishDef, ItemId, NODES } from './data';
import { canAfford, have, itemCap, level, pay, speedFor } from './engine';
import { cookBaseTime, foodPerFish } from './formulas';
import { findDish, nodeOf } from './lookup';
import { heldWhy, spareOf } from './makes';
import { GameState } from './state';

// ---------- Cooking ----------

export const dishById = (id: ItemId): DishDef => findDish(id)!;
const fishNode = (fish: ItemId) => nodeOf(fish)!;

export function cookTime(s: GameState, d: DishDef): number {
  return cookBaseTime(d) / speedFor(s, 'cooking', undefined, d.station === 'firepit' ? 'firepit' : 'kitchen');
}

/** Cooking: Fuel. A log burns for ceil(rung ÷ 2) cooks: softwood 1, hardwood 2, teak and yew 3, ironwood 4. */
const FUEL_LOGS: ItemId[] = ['softwood', 'hardwood', 'exotic', 'yew', 'ironwood'];
export const cooksPerLog = (log: ItemId): number => Math.ceil(nodeOf(log)!.rung / 2);
/**
 * The log the next cook burns: the one whose store is fullest (as a share of its cap), so a full woodpile is used up
 * and scarce wood is saved for planks; ties go to the log that burns longest.
 */
export function fuelLog(s: GameState): ItemId {
  if (s.fuelFrom && have(s, s.fuelFrom) >= 1 / fuelCooks(s.fuelFrom) - 1e-9) return s.fuelFrom;
  const share = (k: ItemId) => have(s, k) / (itemCap(s, k) ?? Infinity);
  return FUEL_LOGS.filter((k) => have(s, k) >= 1 / cooksPerLog(k) - 1e-9)
    .sort((a, b) => share(b) - share(a) || cooksPerLog(b) - cooksPerLog(a))[0] ?? 'softwood';
}
/** The log a cook cuts for fuel: the best one they can cut, for the most cooks per trip. */
export const fuelToCut = (s: GameState): ItemId => [...FUEL_LOGS].reverse().find((k) => bestNode(s, k)) ?? 'softwood';

/**
 * The cooking fire (2026-12-14; each cook used to burn its own share of a log): it holds fuel for FUEL_CAP cooks. Below
 * half, whoever is cooking fills it before the next dish, FUEL_SECONDS for each log or piece of charcoal.
 */
export const FUEL_CAP = 20;
export const FUEL_SECONDS = 0.5;
/** Charcoal burns as long as a hardwood log. It's only used when you pick it, since smelting needs it. */
export const CHARCOAL_COOKS = 2;
export const FUELS: ItemId[] = [...FUEL_LOGS, 'charcoal'];
export const fuelCooks = (k: ItemId): number => (k === 'charcoal' ? CHARCOAL_COOKS : cooksPerLog(k));
export const fuelIn = (s: GameState): number => s.fuel ?? 0;
export const needsFuel = (s: GameState): boolean => fuelIn(s) < FUEL_CAP / 2;
/** What goes on the fire next: your pick while it lasts, then any wood. Null: nothing to burn. */
export function fuelSource(s: GameState, crew = false): ItemId | null {
  const k = fuelLog(s);
  if (spareOf(s, k, crew) > 1e-6) return k;
  return FUEL_LOGS.find((x) => spareOf(s, x, crew) > 1e-6) ?? null;
}
export function addFuel(s: GameState, crew: boolean): void {
  const k = fuelSource(s, crew);
  if (!k) return;
  const n = Math.min(1, spareOf(s, k, crew)); // the last piece may be part of a log
  pay(s, { [k]: n });
  s.fuel = Math.min(FUEL_CAP, fuelIn(s) + n * fuelCooks(k));
}
/** Enough fuel for one more cook, on the fire or in the Storehouse. */
const canFuel = (s: GameState, crew = false): boolean =>
  fuelIn(s) + FUELS.reduce((a, k) => a + (k === 'charcoal' && s.fuelFrom !== k ? 0 : spareOf(s, k, crew) * fuelCooks(k)), 0) >= 1 - 1e-9;

/** One fish serving (1 ÷ food per fish) and one crop. */
export const cookFood = (_s: GameState, d: DishDef): Cost => ({ [d.fish]: 1 / foodPerFish(fishNode(d.fish).rung), ...(d.crop ? { [d.crop]: 1 } : {}) });
/** What a cook uses, for planning: the food, and a share of a log when the fire is due more fuel. */
export function cookInputs(s: GameState, d: DishDef): Cost {
  const c = cookFood(s, d);
  if (needsFuel(s)) { const k = fuelLog(s); c[k] = 1 / fuelCooks(k); }
  return c;
}

export function cookLock(s: GameState, d: DishDef): string | null {
  if (d.station === 'firepit' ? !s.buildings.firepit && !s.buildings.kitchen : !s.buildings.kitchen) return d.station === 'firepit' ? 'Needs the Firepit' : 'Needs the Kitchen';
  if (level(s, 'cooking') < d.level) return `Needs Cooking ${d.level}`;
  // A fish you've never had from a spot you haven't found: hidden, like a recipe's (2026-12-04).
  if (have(s, d.fish) <= 0 && !NODES.some((n) => n.item === d.fish && s.discovered.includes(n.id))) return 'Not found yet';
  return null;
}

export function cookShort(s: GameState, d: DishDef, crew = false): string | null {
  if (!canAfford(s, cookFood(s, d), crew)) return heldWhy(s, cookFood(s, d), crew) ?? (d.crop ? 'Not enough fish or crops' : 'Not enough fish');
  return canFuel(s, crew) ? null : 'Nothing to burn on the fire';
}

/** Reproducible random number in [0, 1) (seeded by the save and a roll counter). */
export function rand01(s: GameState): number {
  let t = (s.seed ^ Math.imul(++s.cookRolls, 2654435761)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollUnder(s: GameState, p: number): boolean {
  return rand01(s) < p;
}
