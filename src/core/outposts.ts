// Outposts (design doc: Gathering, hauling and travel, Outposts). No DOM.
// Past the valley, walking every pack home stops making sense. An Outpost is a camp in an outer area: your trips
// there end at the Outpost, a short walk, and a paid crew carries what you leave there home to the Storehouse.
// Expensive to start, because the benefit is big, and it costs a daily wage for the crew.
import { ItemId, ProjectId } from './data';
import { addXp, canAfford, have, itemCap, level, log, pay } from './engine';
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
}

export const OUTPOSTS: OutpostDef[] = [
  { area: 4, name: 'Saltreach outpost', desc: 'A hut and a cart track on the Saltreach.',
    crowns: 6000, items: { hardPlanks: 80, hinges: 40, titaniumBar: 20, firebricks: 30 }, construction: 30,
    requires: 'bridge', upkeep: 15, haulPerHour: 300 },
  { area: 5, name: 'Bluewater outpost', desc: 'A store shed and a jetty crew on Bluewater Isle.',
    crowns: 12000, items: { exoticPlanks: 60, bearings: 40, gears: 40, firebricks: 40 }, construction: 40,
    requires: 'ferry', upkeep: 30, haulPerHour: 300 },
];

export const outpostDef = (area: number): OutpostDef | undefined => OUTPOSTS.find((o) => o.area === area);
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
    let budget = (o.haulPerHour * dt) / 3600;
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

/** Each Morning: pay the crews. Unpaid, a crew stops carrying until the next Morning you can pay. */
export function payOutposts(s: GameState): void {
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o) continue;
    if (s.crowns >= o.upkeep) {
      s.crowns -= o.upkeep;
      if (op.unpaid) log(s, `The ${o.name} crew is paid and carrying again.`);
      op.unpaid = false;
    } else if (!op.unpaid) {
      op.unpaid = true;
      log(s, `The ${o.name} crew stops carrying: you can't pay them today.`);
    }
  }
}
