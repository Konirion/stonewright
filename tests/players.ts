// Player types for the sims (2026-12-06): people don't buy upgrades in the best order. Each type weighs quick
// purchases (what's affordable now) against longer plans (saving and gathering toward something bigger), with seeded
// randomness so two runs of the same type differ but stay repeatable. Not a test file: tests/hireling-sim.test.ts uses it.
import {
  buildingLevel, buildingLevelCost_, buildingLevelLock, canAfford, have, nodeLock, storehouseCost_, toolUpgradeInfo, upgradeBuildingLevel,
  upgradeStorehouse, upgradeTool, upgradeWorkshop, workshopCost_, workshopLock,
} from '../src/core/engine';
import { BUILDINGS, BUILDING_WORK, NODES, PROJECTS, WORKSHOP_TRACKS, irrigationCost, type Cost, type ItemId, type PoolId } from '../src/core/data';
import { RESEARCH, currentQuest, doResearch, researchCrowns, researchLock } from '../src/core/journal';
import { irrigationLock, upgradeIrrigation } from '../src/core/engine';
import { buildMonument, monumentCost_, monumentLock, monumentShown, buildRoad, innCost_, innLock, itemValueSeconds, roadCost_, roadLock, treasuryCost, treasuryLock, upgradeInn, upgradeTreasury } from '../src/core/town';
import {
  CART_SHED, STORE_BUILDINGS, buildFitting, buildStore, buildWorks, fittingCost, nextFitting, storeCost, storeLock, worksCost, worksLock,
  worksShown,
} from '../src/core/works';
import type { GameState } from '../src/core/state';

export interface Persona {
  name: string;
  /** Chance each round of buying something affordable right now. */
  impulse: number;
  /** Chance each round of picking a bigger goal and gathering toward it. */
  plan: number;
  /** Keep this share of the current age project's crowns back (planners save; impulsive players don't). */
  reserve: number;
  /** Chance each round of a side task instead of only the main line. */
  wander: number;
  /** What the side tasks lean toward: weights for each kind (2026-12-06: combat, fishing, cooking and crafting too). */
  tastes: Partial<Record<SideTask, number>>;
}
export type SideTask = 'gather' | 'farm' | 'fight' | 'fish' | 'cook' | 'craft';
export const PERSONAS: Persona[] = [
  // Impulsive players like a fight; planners lean to gathering and crafting; everyone dabbles.
  { name: 'Impulsive', impulse: 0.9, plan: 0.1, reserve: 0, wander: 0.4, tastes: { fight: 6, gather: 2, fish: 2, cook: 1, craft: 1, farm: 1 } },
  { name: 'Balanced', impulse: 0.5, plan: 0.4, reserve: 0.5, wander: 0.3, tastes: { fight: 2, gather: 2, fish: 2, cook: 2, craft: 2, farm: 2 } },
  // Planners were 0.15 impulse and saved all of the age project's crowns, and bought almost nothing in 150 hours (2026-12-06).
  { name: 'Planner', impulse: 0.3, plan: 0.8, reserve: 0.6, wander: 0.2, tastes: { fight: 1, gather: 3, fish: 1, cook: 1, craft: 3, farm: 2 } },
];

/** A small seeded random number generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Something to buy: what kind it is (for the report), its price, a lock (or null), and how to buy it. */
export interface Buy { kind: string; label: string; crowns: number; items: Cost; lock: string | null; buy: () => string | null; long: boolean }

/** Every upgrade a player could buy right now (locks included, so planners can aim at them). */
export function candidates(s: GameState): Buy[] {
  const out: Buy[] = [];
  for (const b of BUILDINGS) {
    if (!s.buildings[b.id] || !BUILDING_WORK[b.id] || (b.id === 'firepit' && s.buildings.kitchen)) continue;
    out.push({ kind: 'building level', label: `${b.name} ${buildingLevel(s, b.id) + 1}`, crowns: 0, items: buildingLevelCost_(s, b.id), lock: buildingLevelLock(s, b.id), buy: () => upgradeBuildingLevel(s, b.id), long: false });
    const m = nextFitting(s, b.id);
    if (m) out.push({ kind: 'fitting', label: `${m.name} fittings: ${b.name}`, crowns: 0, items: fittingCost(m), lock: null, buy: () => buildFitting(s, b.id), long: true });
  }
  for (const p of ['ore', 'timber', 'fish', 'farm'] as PoolId[]) {
    if (p === 'fish' && !s.buildings.dock) continue;
    if (p === 'farm' && !s.buildings.plot) continue;
    out.push({ kind: 'storehouse', label: `${p} store ${s.storehouse[p] + 1}`, crowns: 0, items: storehouseCost_(s, p), lock: null, buy: () => upgradeStorehouse(s, p), long: false });
  }
  for (const b of [...STORE_BUILDINGS, CART_SHED]) {
    const lock = storeLock(s, b.id);
    if (lock === 'Not open yet' || lock === 'Top level' || lock?.startsWith('Level')) continue;
    out.push({ kind: 'storage building', label: b.name, crowns: 0, items: storeCost(s, b.id), lock, buy: () => buildStore(s, b.id), long: true });
  }
  if (s.projects.includes('workshop')) for (const t of WORKSHOP_TRACKS) {
    out.push({ kind: 'workshop', label: t.name, crowns: 0, items: workshopCost_(s, t.id), lock: workshopLock(s, t.id), buy: () => upgradeWorkshop(s, t.id), long: true });
  }
  for (const r of RESEARCH) {
    const lock = researchLock(s, r);
    if (lock === 'Done' || lock?.startsWith('Needs') || lock?.startsWith('No research')) continue;
    out.push({ kind: 'research', label: r.name, crowns: researchCrowns(s, r), items: r.items, lock, buy: () => doResearch(s, r.id), long: true });
  }
  if (s.trials.includes('bronze')) out.push({ kind: 'treasury', label: 'Treasury', crowns: 0, items: treasuryCost(s), lock: treasuryLock(s), buy: () => upgradeTreasury(s), long: true });
  if (s.board.unlocked) { const c = innCost_(s); out.push({ kind: 'inn', label: `Inn ${s.inn + 1}`, crowns: c.crowns, items: c.items, lock: innLock(s), buy: () => upgradeInn(s), long: false }); }
  if (s.trials.includes('titanium')) { const c = roadCost_(s); out.push({ kind: 'roads', label: `Roads ${s.roads + 1}`, crowns: c.crowns, items: c.items, lock: roadLock(s), buy: () => buildRoad(s), long: true }); }
  if (monumentShown(s)) out.push({ kind: 'monument', label: 'Monument', crowns: 0, items: monumentCost_(s), lock: monumentLock(s), buy: () => buildMonument(s), long: true });
  if (s.buildings.plot && s.trials.includes('bronze')) out.push({ kind: 'irrigation', label: 'Irrigation', crowns: 0, items: irrigationCost(s.irrigation ?? 0), lock: irrigationLock(s), buy: () => upgradeIrrigation(s), long: true });
  for (const w of worksShown(s)) {
    out.push({ kind: 'works', label: w.name, crowns: 0, items: worksCost(s, w.id), lock: worksLock(s, w.id), buy: () => buildWorks(s, w.id), long: true });
  }
  for (const slot of ['pickaxe', 'axe'] as const) {
    const t = toolUpgradeInfo(s, slot);
    out.push({ kind: 'tool +n', label: `${slot} +${s.tools[slot].plus + 1}`, crowns: 0, items: t.cost, lock: t.lock, buy: () => upgradeTool(s, slot), long: false });
  }
  return out;
}

/** Hours of base work a price is worth (crowns at 10 seconds each, like commissions). */
export const worth = (k: ItemId): number => { try { return itemValueSeconds(k); } catch { return 60; } }; // drops (wolf fangs) have no price: call them a minute each
const hoursOf = (b: Buy) => (b.crowns * 10 + Object.entries(b.items).reduce((a, [k, v]) => a + (v as number) * worth(k as ItemId), 0)) / 3600;

/** Crowns to keep back for the current age project (planners save; impulsive players spend). */
function reserveFor(s: GameState, p: Persona): number {
  const q = currentQuest(s);
  const proj = q && PROJECTS.find((x) => x.gate === q.metal && !s.projects.includes(x.id));
  return proj ? proj.crowns * p.reserve : 0;
}

export interface Shopper { bought: Record<string, number>; goal: Buy | null; goalSince: number; /** Materials put aside for a build: not spent on anything else. */ hold?: Cost; /** Crowns being saved for a build or a hireling. */ keep?: number }

/** Pick one from a list, weighted. */
function pick<T>(xs: T[], w: (x: T) => number, rnd: () => number): T | null {
  const ws = xs.map(w);
  const total = ws.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let r = rnd() * total;
  for (let i = 0; i < xs.length; i++) { r -= ws[i]; if (r <= 0) return xs[i]; }
  return xs[xs.length - 1];
}

/**
 * One round of shopping. A quick buy: something affordable now, cheaper things more likely (people grab what they
 * can). A plan: pick a bigger goal (long-term things weigh more for planners), then spend a little time each round
 * gathering what it needs (stockUp), and buy it when it's in hand. Planners also hold crowns back for the age project.
 */
export function shop(s: GameState, p: Persona, rnd: () => number, me: Shopper, stockUp: (item: ItemId, n: number) => void): void {
  const keep = reserveFor(s, p);
  const spare = (b: Buy) => !me.hold || (Object.entries(b.items) as [ItemId, number][]).every(([k, v]) => !me.hold![k] || have(s, k) - v >= me.hold![k]!);
  const fits = (b: Buy) => !b.lock && (me.keep ? b.crowns === 0 || s.crowns - b.crowns >= Math.max(keep, me.keep) : s.crowns - b.crowns >= keep) && canAfford(s, b.items) && spare(b);
  const done = (b: Buy) => { if (b.buy() === null) me.bought[b.kind] = (me.bought[b.kind] ?? 0) + 1; };
  if (rnd() < p.impulse) {
    const now = candidates(s).filter(fits);
    const b = pick(now, (x) => 1 / (0.2 + hoursOf(x)), rnd);
    if (b) done(b);
  }
  if (me.goal && (me.goalSince++ > 24 || !candidates(s).some((x) => x.label === me.goal!.label))) me.goal = null; // gave up, or done
  if (!me.goal && rnd() < p.plan) {
    const all = candidates(s).filter((x) => !x.lock || x.lock.startsWith('Not enough') || x.lock.startsWith('Needs a bigger'));
    me.goal = pick(all, (x) => (x.long ? 3 : 1) * (p.name === 'Planner' && x.long ? 2 : 1) * (0.5 + rnd()), rnd);
    me.goalSince = 0;
  }
  if (me.goal) {
    const g = candidates(s).find((x) => x.label === me.goal!.label);
    if (!g) { me.goal = null; return; }
    // A little time toward it each round: the raw items and goods it still needs.
    for (const [k, v] of Object.entries(g.items) as [ItemId, number][]) if (have(s, k) < v) { stockUp(k, v); break; }
    if (fits(g)) { done(g); me.goal = null; }
  }
}

/** The sim's own helpers for side tasks (tests/hireling-sim.test.ts passes them in). */
export interface SideHelpers {
  gatherTo: (node: string, n: number, maxS: number) => void;
  tendFarm: () => void;
  fight: (maxS: number) => void;
  cook: (maxS: number) => boolean;
  craft: (recipe: string, maxS: number) => void;
}

/**
 * A side task now and then, chosen by taste, the way people wander off: gathering something handy, the farm, a
 * fight (levelling Attack, Defence and Strength), fishing, cooking or crafting. Only tasks that can run now are offered.
 */
export function wander(s: GameState, p: Persona, rnd: () => number, h: SideHelpers): SideTask | null {
  if (rnd() >= p.wander) return null;
  const mins = (a: number, b: number) => (a + Math.floor(rnd() * (b - a))) * 60;
  const open = (skill: string) => NODES.filter((n) => !nodeLock(s, n) && n.skill === skill);
  const armed = !!s.equip.Weapon || ['bronze', 'iron', 'steel', 'titanium'].some((m) => have(s, `${m}Weapon` as ItemId) >= 1) || have(s, 'bronzeBar') >= 10;
  const can: Record<SideTask, boolean> = {
    gather: open('mining').length + open('woodcutting').length > 0,
    farm: !!s.buildings.plot,
    fight: armed,
    fish: open('fishing').length > 0,
    cook: !!(s.buildings.firepit || s.buildings.kitchen),
    craft: !!s.buildings.bench && have(s, 'silverBar') >= 2,
  };
  const task = pick((Object.keys(can) as SideTask[]).filter((k) => can[k]), (k) => p.tastes[k] ?? 0, rnd);
  if (!task) return null;
  if (task === 'gather') {
    const nodes = [...open('mining'), ...open('woodcutting')];
    const n = nodes[Math.floor(rnd() * nodes.length)];
    h.gatherTo(n.id, have(s, n.item) + 60 + Math.floor(rnd() * 120), mins(15, 45));
  } else if (task === 'fish') {
    const nodes = open('fishing');
    const n = nodes[Math.floor(rnd() * nodes.length)];
    h.gatherTo(n.id, have(s, n.item) + 40 + Math.floor(rnd() * 80), mins(15, 45));
  } else if (task === 'farm') h.tendFarm();
  else if (task === 'fight') {
    if (!s.equip.Weapon && !['bronze', 'iron', 'steel', 'titanium'].some((m) => have(s, `${m}Weapon` as ItemId) >= 1)) h.craft('gear-bronze-weapon', 600);
    h.fight(mins(45, 120)); // a proper session: an hour or so
  } else if (task === 'cook') { if (!h.cook(mins(15, 30))) return null; }
  else if (task === 'craft') h.craft('silver-jewelry', mins(15, 40));
  return task;
}
