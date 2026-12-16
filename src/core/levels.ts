// Everything you raise level by level (2026-12-16): where its level is kept, what the next one costs and what's in the
// way. "Get it made" uses it to run several levels one after another (makes.ts). Keys are the builds' action names, as in
// goals.ts. No DOM.
import { buildingLevel, buildingLevelCost_, buildingLevelLock, altarLock, fertileLock, goalLock, irrigationLock, ringPlusCost_, ringUpgradeLock, roomLock, storehouseCost_, strapLock, tackleInfo, toolUpgradeInfo, workshopCost_, workshopLock } from './engine';
import { altarCost, BUILDINGS, type BuildingId, type Cost, type ItemId, fertileCost, irrigationCost, levelKey, type PoolId, RINGS, type RingId, STORE_NAMES, strapCost, TOOL_NAMES, type ToolSlot, WORKSHOP_TRACKS, type WorkshopTrack, yardCost } from './data';
import { orderHooks } from './hooks';
import { strongroomCost, strongroomLock } from './legacy';
import { buildingCost, buildingLock, outpostDef, outpostUpgradeCost, upgradeLock } from './outposts';
import type { GameState } from './state';
import { innCost_, innLock, roadCost_, roadLock, treasuryCost, treasuryLevel, treasuryLock, yardLevelLock } from './town';
import { CART_SHED, STORE_BUILDINGS, storeCost, storeLevel, storeLock, worksCost, worksDef, worksLock } from './works';

interface Levelled {
  at: (s: GameState, x: string) => number;
  /** The state it's kept in, at level n. Never changes the old value in place, so looking ahead can put it back. */
  with: (s: GameState, x: string, n: number) => Partial<GameState>;
  items: (s: GameState, x: string) => Cost;
  crowns?: (s: GameState, x: string) => number;
  lock: (s: GameState, x: string) => string | null;
  name: (s: GameState, x: string) => string;
  /** Counted as +1, +2 (tools, rings) instead of level 1, level 2. */
  plus?: boolean;
}
const storeName = (id: string): string => `the ${(id === CART_SHED.id ? CART_SHED : STORE_BUILDINGS.find((b) => b.id === id)!).name.toLowerCase()}`;
const outpostWith = (key: 'level' | 'building') => (s: GameState, x: string, n: number): Partial<GameState> => ({ outposts: { ...s.outposts, [x]: { ...s.outposts[Number(x)], [key]: n } } });
const LEVELS: Record<string, Levelled> = {
  store: { at: (s, x) => s.storehouse[x as PoolId], with: (s, x, n) => ({ storehouse: { ...s.storehouse, [x]: n } }), items: (s, x) => storehouseCost_(s, x as PoolId), lock: (s, x) => roomLock(s, storehouseCost_(s, x as PoolId)), name: (_s, x) => `the ${STORE_NAMES[x as PoolId].toLowerCase()}` },
  storeb: { at: storeLevel, with: (s, x, n) => ({ stores: { ...s.stores, [x]: n } }), items: storeCost, lock: storeLock, name: (_s, x) => storeName(x) },
  treasury: { at: treasuryLevel, with: (s, _x, n) => ({ stores: { ...s.stores, treasury: n } }), items: treasuryCost, lock: treasuryLock, name: () => 'the Treasury' },
  blvl: { at: (s, x) => buildingLevel(s, x as BuildingId), with: (s, x, n) => ({ buildingLevels: { ...s.buildingLevels, [levelKey(x as BuildingId)]: n } }), items: (s, x) => buildingLevelCost_(s, x as BuildingId), lock: (s, x) => buildingLevelLock(s, x as BuildingId), name: (_s, x) => `the ${BUILDINGS.find((b) => b.id === x)!.name}` },
  workshop: { at: (s, x) => s.workshop[x as WorkshopTrack], with: (s, x, n) => ({ workshop: { ...s.workshop, [x]: n } }), items: (s, x) => workshopCost_(s, x as WorkshopTrack), lock: (s, x) => workshopLock(s, x as WorkshopTrack) ?? roomLock(s, workshopCost_(s, x as WorkshopTrack)), name: (_s, x) => WORKSHOP_TRACKS.find((t) => t.id === x)!.name },
  fertile: { at: (s) => s.fertile ?? 0, with: (_s, _x, n) => ({ fertile: n }), items: (s) => fertileCost(s.fertile ?? 0), lock: fertileLock, name: () => 'Fertilised beds' },
  irrigation: { at: (s) => s.irrigation ?? 0, with: (_s, _x, n) => ({ irrigation: n }), items: (s) => irrigationCost(s.irrigation ?? 0), lock: irrigationLock, name: () => 'Irrigation' },
  tackle: { at: (s) => s.tackle, with: (_s, _x, n) => ({ tackle: n }), items: (s) => tackleInfo(s).cost, lock: (s) => tackleInfo(s).lock, name: () => 'your tackle', plus: true },
  upg: { at: (s, x) => s.tools[x as ToolSlot].plus, with: (s, x, n) => ({ tools: { ...s.tools, [x]: { ...s.tools[x as ToolSlot], plus: n } } }), items: (s, x) => toolUpgradeInfo(s, x as ToolSlot).cost, lock: (s, x) => toolUpgradeInfo(s, x as ToolSlot).lock, name: (_s, x) => `your ${TOOL_NAMES[x as ToolSlot].toLowerCase()}`, plus: true },
  ringup: { at: (s, x) => s.rings[x as RingId]?.plus ?? 0, with: (s, x, n) => ({ rings: { ...s.rings, [x]: { ...s.rings[x as RingId], plus: n } } }), items: (s, x) => ringPlusCost_(s, RINGS.find((r) => r.id === x)!, s.rings[x as RingId]?.plus ?? 0), lock: (s, x) => ringUpgradeLock(s, x as RingId), name: (_s, x) => `the ${RINGS.find((r) => r.id === x)!.name}`, plus: true },
  strap: { at: (s) => s.straps, with: (_s, _x, n) => ({ straps: n }), items: (s) => strapCost(s.straps), lock: strapLock, name: () => 'your pack straps' },
  altarup: { at: (s) => s.altarLevel, with: (_s, _x, n) => ({ altarLevel: n }), items: (s) => altarCost(s.altarLevel), lock: altarLock, name: () => 'the overflow altar' },
  inn: { at: (s) => s.inn, with: (_s, _x, n) => ({ inn: n }), items: (s) => innCost_(s).items, crowns: (s) => innCost_(s).crowns, lock: innLock, name: () => 'the Inn' },
  road: { at: (s) => s.roads, with: (_s, _x, n) => ({ roads: n }), items: (s) => roadCost_(s).items, crowns: (s) => roadCost_(s).crowns, lock: roadLock, name: () => 'the roads' },
  yardup: { at: (s) => s.yardLevel ?? 0, with: (_s, _x, n) => ({ yardLevel: n }), items: (s) => yardCost(s.yardLevel ?? 0).items, lock: yardLevelLock, name: () => 'the Training yard' },
  strongroom: { at: (s) => s.strongroom, with: (_s, _x, n) => ({ strongroom: n }), items: (s) => strongroomCost(s.strongroom, s).items, crowns: (s) => strongroomCost(s.strongroom, s).crowns, lock: strongroomLock, name: () => 'the Strongroom' },
  outpostup: { at: (s, x) => s.outposts[Number(x)]?.level ?? 0, with: outpostWith('level'), items: (s, x) => outpostUpgradeCost(s, Number(x)).items, crowns: (s, x) => outpostUpgradeCost(s, Number(x)).crowns, lock: (s, x) => upgradeLock(s, Number(x)), name: (_s, x) => `the ${outpostDef(Number(x))!.name}` },
  obuild: { at: (s, x) => s.outposts[Number(x)]?.building ?? 0, with: outpostWith('building'), items: (s, x) => buildingCost(s, Number(x)).items, crowns: (s, x) => buildingCost(s, Number(x)).crowns, lock: (s, x) => buildingLock(s, Number(x)), name: (_s, x) => `the ${outpostDef(Number(x))!.building.name}` },
  works: { at: (s, x) => s.works?.[x]?.level ?? 0, with: (s, x, n) => ({ works: { ...s.works, [x]: { on: true, ...s.works?.[x], level: n } } }), items: worksCost, lock: worksLock, name: (_s, x) => `the ${worksDef(x).name}` },
};
const find = (act: string): [Levelled | undefined, string] => { const [cmd, x = ''] = act.split(':'); return [LEVELS[cmd], x]; };

/** The next level of something: what it costs and what's in the way. `n` is the level it brings. */
export interface NextLevel { n: number; name: string; label: string; items: Cost; crowns: number; lock: string | null }
/** "level 5", or "+5" for a tool or ring. */
export const levelText = (act: string, n: number): string => (find(act)[0]?.plus ? `+${n}` : `level ${n}`);
/** Null when the build has no levels. At the top, `lock` says so and it costs nothing. */
export function nextLevel(s: GameState, act: string): NextLevel | null {
  const [l, x] = find(act);
  if (!l) return null;
  const n = l.at(s, x) + 1, lock = l.lock(s, x);
  const top = lock === 'Top level' || lock === 'As rich as it gets';
  const name = l.name(s, x);
  return { n, name, label: `${name} ${levelText(act, n)}`, items: top ? {} : l.items(s, x), crowns: top ? 0 : l.crowns?.(s, x) ?? 0, lock };
}
/** The most levels handed over at once. */
export const LEVELS_AT_ONCE = 10;
/**
 * The levels that could be made one after another from here, and why they stop. Each is looked at with the one before it
 * built. `crew`: what a hireling can make; otherwise you.
 */
export function levelsAhead(s: GameState, act: string, crew: boolean): { list: NextLevel[]; why: string | null } {
  const [l, x] = find(act);
  const list: NextLevel[] = [];
  if (!l) return { list, why: null };
  const was = { ...s };
  const put = (n: number): (keyof GameState)[] => { const p = l.with(s, x, n); Object.assign(s, p); return Object.keys(p) as (keyof GameState)[]; };
  let changed: (keyof GameState)[] = [], crowns = 0, why: string | null = null;
  try {
    while (list.length < LEVELS_AT_ONCE) {
      const next = nextLevel(s, act)!;
      crowns += next.crowns;
      why = next.lock ?? canMakeLevel(s, next, crew) ?? (crowns > s.crowns ? "You don't have the crowns" : null);
      if (why) break;
      list.push(next);
      changed = put(next.n);
    }
  } finally {
    for (const k of changed) if (was[k] === undefined) delete s[k]; else (s as unknown as Record<string, unknown>)[k] = was[k];
  }
  return { list, why };
}
/** Why a level's materials can't be made. Having them all already is fine. */
function canMakeLevel(s: GameState, next: NextLevel, crew: boolean): string | null {
  const why = goalLock(s, next.items, crew);
  return why === 'You have everything' ? null : why;
}
/** The materials of several levels together. */
export function addUp(list: NextLevel[]): Cost {
  const all: Cost = {};
  for (const x of list) for (const [k, v] of Object.entries(x.items) as [ItemId, number][]) all[k] = (all[k] ?? 0) + v;
  return all;
}

orderHooks.level = nextLevel;
orderHooks.levelWhy = (s, act, crew) => { const n = nextLevel(s, act); return n ? n.lock ?? canMakeLevel(s, n, crew) ?? (n.crowns > s.crowns ? "You don't have the crowns" : null) : null; };
