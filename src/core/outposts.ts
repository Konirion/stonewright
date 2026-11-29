// Outposts (design doc: Gathering, hauling and travel, Outposts). No DOM.
// Past the valley, walking every pack home stops making sense. An Outpost is a camp in an outer area: your trips
// there end at the Outpost, a short walk, and a paid crew carries what you leave there home to the Storehouse.
// Expensive to start, because the benefit is big, and it costs a daily wage for the crew.
import { ItemId, ProjectId } from './data';
import { addXp, canAfford, have, hint, itemCap, level, log, pay } from './engine';
import { tally } from './journal';
import { rungForLevel, xpPerAction } from './formulas';
import { GameState } from './state';

export interface OutpostDef {
  area: number; name: string; desc: string;
  crowns: number; items: Partial<Record<ItemId, number>>; construction: number;
  /** The town project that reaches the area. */
  requires: ProjectId;
  /** Crowns a game day (20 minutes) for the crew, paid each Morning, about a skilled hireling's wage. Unpaid, they stop carrying. */
  upkeep: number;
  /** Items the crew carries home an hour. */
  haulPerHour: number;
  /** What each level costs per level number n (1 to 5): the area's own materials. */
  levelItems: Partial<Record<ItemId, number>>;
  /** The outpost's own building: it pays toward the crew's wage (never more than the wage) and has one unique extra. */
  building: { name: string; desc: string; perLevel: number; crowns: number; items: Partial<Record<ItemId, number>>; construction: number; extra: string };
}

export const OUTPOSTS: OutpostDef[] = [
  { area: 4, name: 'Saltreach outpost', desc: 'A hut and a cart track on the Saltreach.',
    crowns: 2500, items: { hardPlanks: 120, hinges: 60, titaniumBar: 30, firebricks: 40 }, construction: 30,
    requires: 'bridge', upkeep: 15, haulPerHour: 300, levelItems: { hardPlanks: 20, hinges: 10, titaniumBar: 4 },
    building: { name: 'The Harbour', desc: 'Fishing boats and river barges pay to tie up.', perLevel: 4, crowns: 300, items: { hardPlanks: 15, hinges: 8 }, construction: 30,
      extra: 'From level 3, coastal traders post one more commission on the board.' } },
  { area: 5, name: 'Bluewater outpost', desc: 'A store shed and a jetty crew on Bluewater Isle.',
    crowns: 5000, items: { exoticPlanks: 90, bearings: 60, gears: 60, firebricks: 60 }, construction: 40,
    requires: 'ferry', upkeep: 30, haulPerHour: 300, levelItems: { exoticPlanks: 20, bearings: 10, gears: 10 },
    building: { name: 'The Dive Crew', desc: 'Island divers sell what they bring up from the reef.', perLevel: 8, crowns: 600, items: { exoticPlanks: 15, bearings: 8 }, construction: 40,
      extra: 'The divers bring up a sapphire now and then, and from level 3 a ruby too.' } },
];

export const outpostDef = (area: number): OutpostDef | undefined => OUTPOSTS.find((o) => o.area === area);

/**
 * Outpost levels (design doc: Outposts): each of 5 levels makes the crew carry 50% more and cuts the walk to the
 * outpost by 10%. A bigger crew costs more: upkeep rises by half the base each level.
 */
export const OUTPOST_MAX = 5;
export const outpostLevel = (s: GameState, area: number): number => s.outposts?.[area]?.level ?? 0;
export const haulRate = (s: GameState, o: OutpostDef): number => o.haulPerHour * (1 + 0.5 * outpostLevel(s, o.area));
export const upkeepFor = (s: GameState, o: OutpostDef): number => Math.round(o.upkeep * (1 + 0.5 * outpostLevel(s, o.area)));
/** The walk to an outpost, as a share of the valley head's round trip. */
export const outpostWalk = (s: GameState, area: number): number => 1 - 0.1 * outpostLevel(s, area);
export function outpostUpgradeCost(s: GameState, area: number): { crowns: number; items: Partial<Record<ItemId, number>>; construction: number } {
  const o = outpostDef(area)!;
  const n = outpostLevel(s, area) + 1;
  return {
    crowns: Math.round(o.crowns * 0.25 * 1.5 ** (n - 1)),
    items: Object.fromEntries(Object.entries(o.levelItems).map(([k, v]) => [k, (v ?? 0) * n])),
    construction: o.construction + 2 * n,
  };
}
export function upgradeLock(s: GameState, area: number): string | null {
  if (!outpostAt(s, area)) return 'Build it first';
  if (outpostLevel(s, area) >= OUTPOST_MAX) return 'As big as it gets';
  const c = outpostUpgradeCost(s, area);
  if (level(s, 'construction') < c.construction) return `Needs Construction ${c.construction}`;
  return null;
}
export function upgradeOutpost(s: GameState, area: number): string | null {
  const lock = upgradeLock(s, area);
  if (lock) return lock;
  const c = outpostUpgradeCost(s, area);
  if (s.crowns < c.crowns || !canAfford(s, c.items)) return 'Not enough crowns or materials';
  s.crowns -= c.crowns;
  pay(s, c.items);
  const op = s.outposts[area];
  op.level = (op.level ?? 0) + 1;
  addXp(s, 'construction', (5 + op.level) * xpPerAction(rungForLevel(c.construction)));
  log(s, `The ${outpostDef(area)!.name} is bigger (level ${op.level}). The crew carries more, and the walk is shorter.`);
  return null;
}
/** Is there a working outpost in this area (built and its crew paid)? Trips there end at it. */
export const outpostAt = (s: GameState, area: number): boolean => !!s.outposts?.[area];
/** Items waiting at an outpost for the crew to carry home. */
export const outpostStock = (s: GameState, area: number): number =>
  Object.values(s.outposts?.[area]?.stock ?? {}).reduce((a, b) => a + (b ?? 0), 0);

/** Whether the town would show this outpost yet: once the area itself is reachable. */
export const outpostVisible = (s: GameState, o: OutpostDef): boolean => s.projects.includes(o.requires);

export function outpostLock(s: GameState, area: number): string | null {
  const o = outpostDef(area);
  if (!o) return 'No outpost here';
  if (outpostAt(s, area)) return 'Built';
  if (!s.projects.includes(o.requires)) return o.requires === 'ferry' ? 'Needs the Ferry' : 'Needs the River Bridge';
  if (level(s, 'construction') < o.construction) return `Needs Construction ${o.construction}`;
  return null;
}

export function buildOutpost(s: GameState, area: number): string | null {
  const lock = outpostLock(s, area);
  if (lock) return lock;
  const o = outpostDef(area)!;
  if (s.crowns < o.crowns || !canAfford(s, o.items)) return 'Not enough crowns or materials';
  s.crowns -= o.crowns;
  pay(s, o.items);
  s.outposts = { ...s.outposts, [area]: { stock: {} } };
  addXp(s, 'construction', 50 * xpPerAction(rungForLevel(o.construction)));
  log(s, `The ${o.name} is built. Your trips there end at the outpost, and a crew carries the stock home.`);
  return null;
}

/** Leave a pack at the outpost instead of carrying it home. */
export function depositAtOutpost(s: GameState, area: number, pack: Partial<Record<ItemId, number>>): void {
  const op = s.outposts[area];
  for (const [k, v] of Object.entries(pack) as [ItemId, number][]) op.stock[k] = (op.stock[k] ?? 0) + v;
}

/** The crews carry stock home, as much as the Storehouse has room for. A full Storehouse leaves it waiting. */
export function haulOutposts(s: GameState, dt: number): void {
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o || op.unpaid) continue;
    let budget = (haulRate(s, o) * dt) / 3600;
    for (const [k, v] of Object.entries(op.stock) as [ItemId, number][]) {
      if (budget <= 1e-9) break;
      const cap = itemCap(s, k) ?? Infinity;
      const move = Math.min(v, Math.max(0, cap - have(s, k)), budget);
      if (move <= 0) continue;
      s.bank[k] = have(s, k) + move;
      op.stock[k] = v - move;
      if (op.stock[k]! <= 1e-9) delete op.stock[k];
      budget -= move;
    }
  }
}

// ---------- The outpost buildings: the Harbour and the Dive Crew ----------

export const BUILDING_MAX = 5;
export const buildingLevel = (s: GameState, area: number): number => s.outposts?.[area]?.building ?? 0;
/** What the building pays toward the crew each Morning: its level's share, never more than 80% of the crew's wage (it helps, it doesn't make transit free). */
export const OFFSET_CAP = 0.8;
export const crewOffset = (s: GameState, o: OutpostDef): number => Math.min(Math.floor(OFFSET_CAP * upkeepFor(s, o)), o.building.perLevel * buildingLevel(s, o.area));
export function buildingCost(s: GameState, area: number): { crowns: number; items: Partial<Record<ItemId, number>>; construction: number } {
  const b = outpostDef(area)!.building;
  const n = buildingLevel(s, area) + 1;
  return { crowns: Math.round(b.crowns * 1.5 ** (n - 1)), items: Object.fromEntries(Object.entries(b.items).map(([k, v]) => [k, (v ?? 0) * n])), construction: b.construction + 2 * (n - 1) };
}
export function buildingLock(s: GameState, area: number): string | null {
  if (!outpostAt(s, area)) return 'Build the outpost first';
  if (buildingLevel(s, area) >= BUILDING_MAX) return 'As big as it gets';
  const c = buildingCost(s, area);
  if (level(s, 'construction') < c.construction) return `Needs Construction ${c.construction}`;
  return null;
}
export function upgradeBuilding(s: GameState, area: number): string | null {
  const lock = buildingLock(s, area);
  if (lock) return lock;
  const c = buildingCost(s, area);
  if (s.crowns < c.crowns || !canAfford(s, c.items)) return 'Not enough crowns or materials';
  s.crowns -= c.crowns;
  pay(s, c.items);
  const op = s.outposts[area];
  op.building = (op.building ?? 0) + 1;
  addXp(s, 'construction', (5 + op.building) * xpPerAction(rungForLevel(c.construction)));
  const b = outpostDef(area)!.building;
  log(s, op.building === 1 ? `${b.name} opens at the ${outpostDef(area)!.name}. It pays toward the crew's wages.` : `${b.name} is bigger (level ${op.building}).`);
  return null;
}
/** The Harbour's extra: one more commission on the board from level 3. */
export const harbourSlots = (s: GameState): number => (buildingLevel(s, 4) >= 3 ? 1 : 0);
/** The Dive Crew's extra, each Morning: a sapphire about 1 day in 2 at level 1 (+1 in 8 a level), and from level 3 a ruby 1 day in 10 (+1 in 20 a level). */
function diveFinds(s: GameState, roll: () => number): void {
  const lv = buildingLevel(s, 5);
  if (!lv || s.outposts[5]?.unpaid) return;
  if (roll() < 0.5 + 0.125 * (lv - 1)) { s.bank.sapphire = have(s, 'sapphire') + 1; tally(s, 'gem:sapphire:dive'); hint(s, 'The divers bring up a sapphire.'); }
  if (lv >= 3 && roll() < 0.1 + 0.05 * (lv - 3)) { s.bank.ruby = have(s, 'ruby') + 1; tally(s, 'gem:ruby:dive'); hint(s, 'The divers bring up a ruby.'); }
}

/** Each Morning: pay the crews (less what the outpost's building brings in). Unpaid, a crew stops carrying until the next Morning you can pay. */
export function payOutposts(s: GameState, roll: () => number = Math.random): void {
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o) continue;
    const wage = upkeepFor(s, o) - crewOffset(s, o);
    if (s.crowns >= wage) {
      s.crowns -= wage;
      if (op.unpaid) log(s, `The ${o.name} crew is paid and carrying again.`);
      op.unpaid = false;
    } else if (!op.unpaid) {
      op.unpaid = true;
      log(s, `The ${o.name} crew stops carrying: you can't pay them today.`);
    }
  }
  diveFinds(s, roll);
}
