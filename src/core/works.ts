// Fittings, storage buildings and Works (docs/PLAN_BUILDINGS.md, 2026-12-06): Camp buildings that follow how Kittens
// Game's buildings work together. Fittings bring each age's goods into old buildings, storage buildings add a % on
// top of Storehouse levels, and Works make resources two ages behind you with no job and no hireling.
import { findNode, findRecipe } from './lookup';
import { actionTime, gatherBaseTime, xpPerAction, rungForLevel } from './formulas';
import { BUILDINGS, type NodeDef, BuildingId, Cost, ItemId, ageProjectName, METALS, NODES, PARTS, PRICE_RATIO, PoolId, RECIPES, RecipeDef, TOOL_WOOD, itemName, levelKey } from './data';
import { oreWall } from './star';
import { recipeWall, ANVIL_SPEED, SMELT_SPEED, addXp, canAfford, crewBoss, have, inputsOf, isSmelt, itemCap, leadershipLevel, level, log, pay, recipeLock, roomLock, softRate } from './engine';
import { areaName } from './explore';
import { cutCost, heirloomWorks } from './legacy';
import { itemValueSeconds } from './town';
import type { GameState } from './state';
import { goalOf, reserveOf } from './trades';
import { held } from './engine';

/** Is a metal's age open: Bronze from the start, each later one once the age before it is finished. */
const ageOpen = (s: GameState, i: number): boolean => i === 0 || s.trials.includes(METALS[i - 1].id);
const scale = (c: Cost, m: number): Cost => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.ceil((v as number) * m)]));

// ---------- Fittings ----------

/** The age each building is from (an index into METALS). Fittings come from the ages after it. */
export const BUILDING_AGE: Record<BuildingId, number> = {
  furnace: 0, sawpit: 0, anvil: 0, masons: 0, plot: 1, dock: 1, bench: 1, still: 1, kitchen: 2, firepit: 2, sanctum: 3,
};
/** Each fitting makes its building's own work this much faster (plan: "when in doubt, halve it", so 3%, not a book's 5%). */
export const FITTING_STEP = 0.03;
const fittingId = (b: BuildingId, metal: string) => `${levelKey(b)}:${metal}`;
/** The fittings a building can take: one for each age after its own. */
export const fittingMetals = (b: BuildingId) => METALS.slice(BUILDING_AGE[levelKey(b)] + 1);
export const fittingsBuilt = (s: GameState, b: BuildingId): number => (s.fittings ?? []).filter((f) => f.startsWith(`${levelKey(b)}:`)).length;
export const fittingBonus = (s: GameState, b: BuildingId): number => FITTING_STEP * fittingsBuilt(s, b);
/** The next fitting you could build for a building (its age open, not built yet), or null. */
export function nextFitting(s: GameState, b: BuildingId): (typeof METALS)[number] | null {
  if (!s.buildings[b]) return null;
  return fittingMetals(b).find((m) => !(s.fittings ?? []).includes(fittingId(b, m.id)) && ageOpen(s, METALS.indexOf(m))) ?? null;
}
/** A fitting's price: that age's bars, its part and its planks (6 bars, 3 bars' worth of parts, 12 planks). */
export function fittingCost(metal: (typeof METALS)[number]): Cost {
  const part = PARTS.find((p) => p.metal === metal.id)!;
  return { [metal.bar]: 6, [part.id]: 3 * part.perBar, [TOOL_WOOD[metal.id]]: 12 };
}
export function buildFitting(s: GameState, b: BuildingId): string | null {
  const m = nextFitting(s, b);
  if (!m) return 'Nothing to fit yet';
  const cost = fittingCost(m);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.fittings = [...(s.fittings ?? []), fittingId(b, m.id)];
  addXp(s, 'construction', 10 * xpPerAction(m.rung));
  log(s, `${m.name} fittings for the ${BUILDINGS.find((x) => x.id === levelKey(b))!.name}. Its work is ${Math.round(FITTING_STEP * 100)}% faster.`);
  return null;
}

// ---------- Storage buildings ----------

export interface StoreBuildingDef { id: string; name: string; desc: string; pool: PoolId | 'all'; step: number; max: number; trial: string; construction: number; cost: Cost }
/** Each takes a raw item it holds, planks and one thing that suits it, like the Storehouse levels (2026-12-16). Storage in layers (plan: Storage): each adds a % to a pool on top of Storehouse levels. Levels cost 1.15x more each. */
export const STORE_BUILDINGS: StoreBuildingDef[] = [
  // They come in slowly from the Steel age (2026-12-06), when the river bridge's 600 stone and the ferry's 500 logs make
  // the Storehouse a wall: the Ore yard first, then the Log shed and Smokehouse, the Granary in the Cobalt age.
  { id: 'oreYard', name: 'Ore yard', desc: 'A walled yard for ore and stone. The ore store holds 3% more a level.', pool: 'ore', step: 0.03, max: 10, trial: 'steel', construction: 12, cost: { stone: 20, planks: 7, ironBar: 8 } },
  { id: 'logShed', name: 'Log shed', desc: 'A roofed shed for logs. The timber store holds 3% more a level.', pool: 'timber', step: 0.03, max: 10, trial: 'steel', construction: 18, cost: { hardwood: 20, hardPlanks: 15, cord: 8 } },
  { id: 'smokehouse', name: 'Smokehouse', desc: 'Fish keep longer smoked. The fish store holds 3% more a level.', pool: 'fish', step: 0.03, max: 10, trial: 'steel', construction: 18, cost: { salmon: 20, hardPlanks: 6, charcoal: 12 } },
  { id: 'granary', name: 'Granary', desc: 'A dry floor off the ground for crops and herbs. The crop store holds 3% more a level.', pool: 'farm', step: 0.03, max: 10, trial: 'titanium', construction: 25, cost: { wheat: 30, hardPlanks: 10, bricks: 15 } },
  { id: 'warehouse', name: 'Warehouse', desc: 'A big shared store. Every store holds 2% more a level.', pool: 'all', step: 0.02, max: 10, trial: 'titanium', construction: 30, cost: { stone: 40, exoticPlanks: 20, bearings: 6 } },
];
/** The Cart shed: every Handcart adds 50 to every store, every Ox cart 150 (Kittens' Harbour holds more for each ship). */
export const CART_SHED = { id: 'cartShed', name: 'Cart shed', desc: 'Carts parked under cover hold goods too. Every store holds 50 more for each Handcart and 150 for each Ox cart.', trial: 'steel', construction: 20, cost: { hardPlanks: 20, hinges: 10, gears: 6 } as Cost, perCart: 50, perOx: 150 };

export const storeLevel = (s: GameState, id: string): number => s.stores?.[id] ?? 0;
/** Levels open a few at a time (2026-12-06): 4 in the age a storage building opens, 4 more each age after, up to its max. */
export const STORE_LEVELS_PER_AGE = 4;
export function storeLevelsOpen(s: GameState, trial: string, max: number): number {
  const done = METALS.filter((m) => s.trials.includes(m.id)).length;
  const since = done - (METALS.findIndex((m) => m.id === trial) + 1); // ages finished since it opened
  return since < 0 ? 0 : Math.min(max, STORE_LEVELS_PER_AGE * (since + 1));
}
/** The % the storage buildings add to a pool. */
export const storeBonus = (s: GameState, pool: PoolId): number =>
  STORE_BUILDINGS.reduce((a, b) => a + (b.pool === pool || b.pool === 'all' ? b.step * storeLevel(s, b.id) : 0), 0);
/** What the Cart shed adds to every store. */
export const cartShedRoom = (s: GameState): number => (storeLevel(s, CART_SHED.id) ? CART_SHED.perCart * s.carts + CART_SHED.perOx * s.oxcarts : 0);
export const storeShown = (s: GameState, trial: string): boolean => s.trials.includes(trial);
export function storeCost(s: GameState, id: string): Cost {
  if (id === CART_SHED.id) return CART_SHED.cost;
  const b = STORE_BUILDINGS.find((x) => x.id === id)!;
  const n = storeLevel(s, id);
  return cutCost(s, scale(b.cost, PRICE_RATIO ** n), n);
}
export function storeLock(s: GameState, id: string): string | null {
  const b = id === CART_SHED.id ? CART_SHED : STORE_BUILDINGS.find((x) => x.id === id)!;
  const n = storeLevel(s, id);
  if (!storeShown(s, b.trial)) return 'Not open yet';
  const max = 'max' in b ? b.max : 1;
  if (n >= max) return 'Top level';
  if (n >= storeLevelsOpen(s, b.trial, max)) return `Level ${n + 1} needs ${ageProjectName(METALS[METALS.filter((m) => s.trials.includes(m.id)).length].id)}`;
  // Construction gates the first build only (2026-12-06).
  if (n === 0 && level(s, 'construction') < b.construction) return `Needs Construction ${b.construction}`;
  return roomLock(s, storeCost(s, id));
}
export function buildStore(s: GameState, id: string): string | null {
  const lock = storeLock(s, id);
  if (lock) return lock;
  const cost = storeCost(s, id);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  const n = storeLevel(s, id) + 1;
  s.stores = { ...(s.stores ?? {}), [id]: n };
  const b = id === CART_SHED.id ? CART_SHED : STORE_BUILDINGS.find((x) => x.id === id)!;
  addXp(s, 'construction', (5 + n) * xpPerAction(rungForLevel(b.construction)));
  log(s, n === 1 ? `Built the ${b.name}.` : `${b.name} level ${n}.`);
  return null;
}

// ---------- Works ----------

/** A Works runs at this share of a level-1 hireling's rate, since it's fully automatic (half from 2026-12-06, 30% faster since 2026-12-15). */
export const WORKS_SHARE = 0.65;
/** Each Works level past the first adds this much of its base rate (level 10 is about 94% of a new hireling). */
export const WORKS_STEP = 0.05;
/**
 * No cap (2026-12-06): a Works only makes older things, so it may pass a hireling. Past this level each one costs twice
 * as much again on top of the usual 1.15x, so going far past it is a big spend.
 */
export const WORKS_SOFT = 10;
/** Kept for the UI's "top level" checks: there is none now. */
export const WORKS_MAX = Infinity;
/** The Foreman's office makes every Works this much faster (of its base), the way Steamworks make Magnetos stronger. */
export const WORKS_FOREMAN = 0.1;
/** About how much work a Works takes to build, in seconds of base work (2.5 hours), in the goods of the age it opens in. */
const WORKS_BUILD_S = 2.5 * 3600;
/** Each level costs this share of the build, times 1.15 a level. */
const WORKS_LEVEL_SHARE = 0.4;
/** Stations a conversion Works can run (no gear, rings or brews: bars, parts, planks, charcoal, bricks, cut stone). */
const WORKS_STATIONS: BuildingId[] = ['furnace', 'anvil', 'sawpit', 'masons'];

export type WorksKind = 'gather' | 'convert';
export interface WorksDef { id: string; kind: WorksKind; rung: number; name: string }
/** One gathering crew and one conversion Works for each area and age: rung r opens once the age two after it is finished. */
// Names are getters: areaName comes from explore.ts, which may not be loaded yet when this module first runs.
export const WORKS: WorksDef[] = METALS.flatMap((m) => [
  { id: `crew-${m.rung}`, kind: 'gather' as const, rung: m.rung, get name() { return `${areaName(m.rung)} crew`; } },
  { id: `works-${m.rung}`, kind: 'convert' as const, rung: m.rung, name: `${m.name} works` },
]);
export const worksDef = (id: string): WorksDef => WORKS.find((w) => w.id === id)!;
/** A Works for rung r opens once the age two after its own is finished being reached: the trial of METALS[r + 1]
 *  (Bronze's open when the Steel age is done, so in the Titanium age). Its price is in that new age's goods. */
const gateMetal = (r: number) => METALS[r + 1];
const priceMetal = (r: number) => METALS[Math.min(r + 2, METALS.length - 1)];
export const worksOpen = (s: GameState, w: WorksDef): boolean => !!gateMetal(w.rung) && s.trials.includes(gateMetal(w.rung).id);
export const worksConstruction = (w: WorksDef): number => 12 + 8 * w.rung;

/** Every spot and recipe of a Works' age, whether you have it yet or not. Looked up each frame, so worked out once. */
const rungs = new Map<number, { nodes: NodeDef[]; recipes: RecipeDef[] }>();
function atRung(w: WorksDef): { nodes: NodeDef[]; recipes: RecipeDef[] } {
  let at = rungs.get(w.rung);
  if (!at) rungs.set(w.rung, at = { nodes: NODES.filter((n) => n.rung === w.rung), recipes: RECIPES.filter((r) => r.rung === w.rung && WORKS_STATIONS.includes(r.station) && r.group !== 'gear') });
  return at;
}
/** What a Works can make: the spots in its area you've found, or the recipes of its age you can run. */
export function worksOptions(s: GameState, w: WorksDef): { id: string; label: string }[] {
  if (w.kind === 'gather') {
    return atRung(w).nodes.filter((n) => s.discovered.includes(n.id) && (!n.building || s.buildings[n.building]))
      .map((n) => ({ id: n.id, label: itemName(n.item, 2).toLowerCase() }));
  }
  return atRung(w).recipes.filter((r) => !recipeLock(s, r))
    .map((r) => ({ id: r.id, label: r.name[0].toLowerCase() + r.name.slice(1) }));
}

/** The build price: the bars, part and planks of the age you're in when it opens, worth about 2.5 hours of work. */
function worksBuildCost(w: WorksDef): Cost {
  const m = priceMetal(w.rung);
  const part = PARTS.find((p) => p.metal === m.id)!;
  const items: ItemId[] = [m.bar, part.id, TOOL_WOOD[m.id]];
  return Object.fromEntries(items.map((k) => [k, Math.max(1, Math.ceil(WORKS_BUILD_S / 3 / itemValueSeconds(k)))]));
}
export function worksCost(s: GameState, id: string): Cost {
  const w = worksDef(id);
  const built = s.works?.[id];
  if (!built) return worksBuildCost(w);
  const n = built.level - 1; // upgrades so far
  const steep = 2 ** Math.max(0, built.level + 1 - WORKS_SOFT); // level 11 costs 2x, 12 4x, 13 8x...
  return cutCost(s, scale(worksBuildCost(w), WORKS_LEVEL_SHARE * PRICE_RATIO ** n * steep), n);
}
export function worksLock(s: GameState, id: string): string | null {
  const w = worksDef(id);
  const built = s.works?.[id];
  if (!worksOpen(s, w)) return 'Not open yet';
  const boss = crewBoss(s, w.rung);
  if (boss) return `No one will work there until ${boss} is beaten`;
  if (built && built.level >= WORKS_MAX) return 'Top level';
  if (!built && level(s, 'construction') < worksConstruction(w)) return `Needs Construction ${worksConstruction(w)}`;
  if (!built && !worksOptions(s, w).length) return 'Nothing it could make yet';
  return null;
}
/** Build a Works, or put it up a level. */
export function buildWorks(s: GameState, id: string): string | null {
  const lock = worksLock(s, id);
  if (lock) return lock;
  const cost = worksCost(s, id);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  const w = worksDef(id);
  const cur = s.works?.[id];
  const next = cur ? { ...cur, level: cur.level + 1 } : { level: 1, on: true };
  s.works = { ...(s.works ?? {}), [id]: next };
  addXp(s, 'construction', (10 + next.level) * xpPerAction(rungForLevel(worksConstruction(w))));
  log(s, cur ? `${w.name} level ${next.level}.` : `Built the ${w.name}. It works on its own, about two thirds as fast as a new hireling.`);
  return null;
}
export function toggleWorks(s: GameState, id: string): void {
  const w = s.works?.[id];
  if (w) s.works = { ...s.works, [id]: { ...w, on: !w.on } };
}

/**
 * A new hireling's rate from Leadership alone: 20% + 0.1 points a Leadership level, soft-capped. Works scale with
 * Leadership (you run them), but not with the crew's own upgrades: Mentors, Foreman's Notes or the diary bonus (2026-12-06).
 */
export const worksBaseRate = (s: GameState): number => softRate(0.2 + 0.001 * leadershipLevel(s));
/** A Works's rate as a share of your base speed: 65% of a new hireling's, +5% of that a level past the first, +10% with the Foreman's office. */
export const worksRate = (s: GameState, id: string): number => {
  const w = s.works?.[id];
  if (!w) return 0;
  return WORKS_SHARE * worksBaseRate(s) * (1 + WORKS_STEP * (w.level - 1) + (s.projects.includes('foreman') ? WORKS_FOREMAN : 0) + heirloomWorks(s));
};
/** Seconds of base work for one gather or one recipe step (no tools, buildings or potions: a Works has none). */
function stepSeconds(s: GameState, w: WorksDef, pick: string): number {
  if (w.kind === 'gather') { const n = findNode(pick)!; return gatherBaseTime(n) * oreWall(s, n); }
  const r = findRecipe(pick)!;
  return (actionTime(r.base, r.rung) * recipeWall(s, r)) / (isSmelt(r) ? SMELT_SPEED : 1) / (r.skill === 'smithing' && r.station === 'anvil' ? ANVIL_SPEED : 1);
}
/** What one step of a Works gives. */
function stepOutput(w: WorksDef, id: string): [ItemId, number] {
  if (w.kind === 'gather') return [findNode(id)!.item, 1];
  return Object.entries(findRecipe(id)!.outputs)[0] as [ItemId, number];
}
/**
 * A Works tops things up to the amount you keep, the same amount your crew works to, and stops there (2026-12-15; it
 * made charcoal and parts for as long as it had spare materials). An item set to None is left to you.
 */
const stocked = (s: GameState, k: ItemId): string | null => { const g = goalOf(s, k); return g <= 0 ? 'Left to you' : have(s, k) >= g - 1e-9 ? 'Stocked' : null; };
/** Why a Works leaves one of its products alone right now, or null. */
function partStalled(s: GameState, w: WorksDef, id: string): string | null {
  if (w.kind === 'gather') {
    const item = stepOutput(w, id)[0], cap = itemCap(s, item);
    return cap !== null && have(s, item) >= cap - 1e-9 ? 'Full' : stocked(s, item);
  }
  const done = stocked(s, stepOutput(w, id)[0]);
  if (done) return done;
  // A raw material only above half its store, and a made one only above half of what your crew keeps: a Works uses up
  // what's spare and never drains what you're saving (2026-12-14).
  const short = (Object.entries(worksInputs(s, findRecipe(id)!)) as [ItemId, number][]).filter(([k, v]) => have(s, k) - worksReserve(s, k) < v - 1e-9);
  return short.length ? `Low on ${short.map(([k]) => itemName(k, 2).toLowerCase()).join(' and ')}` : null;
}
const worksReserve = (s: GameState, k: ItemId): number => { const cap = itemCap(s, k); return cap !== null ? Math.max(cap / 2, held(s, k, true)) : reserveOf(s, k); };
/** Each thing a Works can make: how many an hour right now (its time is shared equally), or why it's skipped. */
export function worksParts(s: GameState, id: string): { id: string; item: ItemId; perHour: number; why: string | null }[] {
  const b = s.works?.[id];
  if (!b) return [];
  const w = worksDef(id);
  const parts = worksOptions(s, w).map((o) => ({ id: o.id, why: partStalled(s, w, o.id) }));
  const open = parts.filter((p) => !p.why).length;
  return parts.map((p) => {
    const [item, out] = stepOutput(w, p.id);
    return { ...p, item, perHour: p.why ? 0 : (3600 * worksRate(s, id) * out) / open / stepSeconds(s, w, p.id) };
  });
}
/** Why a Works isn't making anything right now, or null. */
export function worksStalled(s: GameState, id: string): string | null {
  const b = s.works?.[id];
  if (!b) return null;
  const boss = crewBoss(s, worksDef(id).rung);
  if (boss) return `No one will work there until ${boss} is beaten`;
  if (!b.on) return 'Switched off';
  const whys = worksParts(s, id).map((p) => p.why);
  if (whys.some((w) => !w)) return null;
  return whys.some((w) => w!.startsWith('Low on')) ? 'Waiting for spare materials' : 'Everything is stocked';
}

/**
 * What one step of a works takes: the recipe's inputs without its fuel (decided 2026-12-06). A Works is slow and costs
 * a lot to build, so it needs no charcoal or coal: otherwise a hireling would have to mine coal just to keep it going.
 */
export function worksInputs(s: GameState, r: RecipeDef): Record<ItemId, number> {
  const all = inputsOf(s, r) as Record<ItemId, number>;
  if (!isSmelt(r)) return all;
  return Object.fromEntries(Object.entries(all).filter(([k]) => k !== 'charcoal' && k !== 'coal')) as Record<ItemId, number>;
}

/** Add up to n of an item, as much as its store has room for; returns how many went in. */
function addRoom(s: GameState, item: ItemId, n: number): number {
  const cap = itemCap(s, item);
  const room = cap === null ? n : Math.max(0, Math.min(n, cap - have(s, item)));
  s.bank[item] = have(s, item) + room;
  return room;
}

/**
 * Every Works, for dt seconds (called from the game loop next to the outposts, so time away counts too). Since 2026-12-14
 * a Works makes a little of everything: its time is shared between its products, leaving out full stores and anything
 * whose materials aren't spare.
 */
export function runWorks(s: GameState, dt: number): void {
  for (const [id, b] of Object.entries(s.works ?? {})) {
    if (!b || !b.on) continue;
    const w = worksDef(id);
    if (!w || crewBoss(s, w.rung)) continue;
    const open = worksOptions(s, w).filter((o) => !partStalled(s, w, o.id));
    const ts = (b.ts ??= {});
    for (const o of open) {
      ts[o.id] = (ts[o.id] ?? 0) + (dt * worksRate(s, id)) / open.length / stepSeconds(s, w, o.id);
      const n = Math.floor(ts[o.id]);
      if (n <= 0) continue;
      ts[o.id] -= n;
      const [made, each] = stepOutput(w, o.id);
      const want = Math.ceil((goalOf(s, made) - have(s, made)) / each - 1e-9); // steps until it's stocked
      if (w.kind === 'gather') { addRoom(s, made, Math.min(n, want)); continue; }
      const r: RecipeDef = findRecipe(o.id)!;
      const inputs = worksInputs(s, r);
      const k = Math.min(n, want, ...(Object.entries(inputs) as [ItemId, number][]).map(([it, v]) => Math.floor((have(s, it) - worksReserve(s, it) + 1e-9) / v)));
      if (k <= 0) continue;
      pay(s, Object.fromEntries(Object.entries(inputs).map(([it, v]) => [it, v * k])));
      for (const [it, v] of Object.entries(r.outputs) as [ItemId, number][]) addRoom(s, it, v * k);
    }
  }
}
/** Works open now that aren't built yet, and built ones (for the Camp tab). */
export const worksShown = (s: GameState): WorksDef[] => WORKS.filter((w) => s.works?.[w.id] || worksOpen(s, w));
/** The running Works that makes an item, by name, or null. */
export const worksMaking = (s: GameState, k: ItemId): string | null => WORKS.find((w) => s.works?.[w.id]?.on && worksOptions(s, w).some((o) => stepOutput(w, o.id)[0] === k))?.name ?? null;
