// Outposts (design doc: Gathering, hauling and travel, Outposts). No DOM.
// Past the valley, walking every pack home stops making sense. An Outpost is a camp in an outer area: your trips
// there end at the Outpost, a short walk, and a paid crew carries what you leave there home to the Storehouse.
// Expensive to start, because the benefit is big, and it costs a daily wage for the crew.
import { ItemId, ProjectId } from './data';
import { addXp, canAfford, have, hint, itemCap, level, log, packCapacity, pay } from './engine';
import { diaryDone, tally } from './journal';
import { rungForLevel, xpPerAction } from './formulas';
import { GameState } from './state';
import { clearFund, outpostKey, stillNeeded } from './funding';
import { noteMilestone } from './runlog';
import { challengeOn } from './challenges';

export interface OutpostDef {
  area: number; name: string; desc: string;
  crowns: number; items: Partial<Record<ItemId, number>>; construction: number;
  /** The town project that reaches the area. */
  requires: ProjectId;
  /** Crowns a game day (20 minutes) for the crew, paid each morning, about a skilled hireling's wage. Unpaid, they stop carrying. */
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
    crowns: 1500, items: { hardPlanks: 120, hinges: 60, titaniumBar: 30, firebricks: 40 }, construction: 20,
    requires: 'bridge', upkeep: 15, haulPerHour: 200, levelItems: { hardPlanks: 20, hinges: 10, titaniumBar: 4 },
    building: { name: 'The Harbour', desc: 'Fishing boats and river barges pay to tie up.', perLevel: 4, crowns: 300, items: { hardPlanks: 15, hinges: 8 }, construction: 20,
      extra: 'From level 3, coastal traders post one more commission on the board.' } },
  { area: 5, name: 'Bluewater outpost', desc: 'A store shed and a jetty crew on Bluewater Isle.',
    crowns: 3500, items: { hardPlanks: 120, bearings: 60, gears: 60, firebricks: 60 }, construction: 30,
    requires: 'ferry', upkeep: 30, haulPerHour: 200, levelItems: { exoticPlanks: 20, bearings: 10, gears: 10 },
    building: { name: 'The Dive Crew', desc: 'Island divers sell what they bring up from the reef.', perLevel: 8, crowns: 600, items: { exoticPlanks: 15, bearings: 8 }, construction: 30,
      extra: 'The divers bring up a sapphire now and then, and from level 3 a ruby too.' } },
  // Mistmere (plan: Outposts, the Mithril age): reached over the high pass, built from the high country's own wood.
  { area: 6, name: 'Mistmere outpost', desc: 'Log huts and a mule track on the shore of Mistmere.',
    crowns: 9000, items: { yewPlanks: 60, springs: 90, bearings: 60, firebricks: 80 }, construction: 45,
    requires: 'highPass', upkeep: 25, haulPerHour: 200, levelItems: { yewPlanks: 15, springs: 10, bearings: 10 },
    building: { name: 'The Smokehouse', desc: 'Traders over the pass buy smoked char.', perLevel: 12, crowns: 1000, items: { yewPlanks: 12, springs: 8 }, construction: 45,
      extra: 'From level 3, the smokers send some lake char home each morning.' } },
  // The Ashen Steps (plan: Adamantine): built from the high country's yew and the age's plates.
  { area: 7, name: 'Ashen Steps outpost', desc: 'Stone huts on the warm ground of the Ashen Steps, with a mule track down the ash road.',
    crowns: 12000, items: { yewPlanks: 80, plates: 60, springs: 60, firebricks: 100 }, construction: 55,
    requires: 'ashRoad', upkeep: 40, haulPerHour: 200, levelItems: { yewPlanks: 20, plates: 10, springs: 10 },
    building: { name: 'The Bathhouse', desc: 'Built over a hot spring. Travellers pay to bathe.', perLevel: 20, crowns: 1500, items: { yewPlanks: 15, plates: 8 }, construction: 55,
      extra: "From level 3, you're back to full health after every fighting trip on the Steps, with no rest at home." } },
  { area: 8, name: 'Hollowcrown outpost', desc: 'A timber hall raised on the roots of the old forest.',
    crowns: 15000, items: { ironwoodPlanks: 60, plates: 80, springs: 60, firebricks: 120 }, construction: 62,
    requires: 'gorgeBridge', upkeep: 55, haulPerHour: 200, levelItems: { ironwoodPlanks: 15, plates: 15, springs: 10 },
    building: { name: "The Woodsmen's Lodge", desc: 'Woodsmen from over the gorge lodge here and sell their work.', perLevel: 28, crowns: 2500, items: { ironwoodPlanks: 12, plates: 10 }, construction: 62,
      extra: 'From level 3, the woodsmen send some ironwood logs home each morning.' } },
  { area: 9, name: 'Emberfall outpost', desc: 'A camp in the old harbour master\'s house, the only roof left whole at Emberfall.',
    crowns: 24000, items: { ironwoodPlanks: 100, plates: 100, firebricks: 160 }, construction: 72,
    requires: 'oldWay', upkeep: 75, haulPerHour: 200, levelItems: { ironwoodPlanks: 20, plates: 20 },
    building: { name: 'The Coal Wharf', desc: 'Colliers bring coal round by sea and pay to unload at the old wharf.', perLevel: 40, crowns: 4000, items: { ironwoodPlanks: 15, plates: 15 }, construction: 72,
      extra: 'From level 3, the colliers leave coal for you each morning.' } },
  // The Last Seam (plan: docs/PLAN_LAST_SEAM.md): a camp at the top of the shaft behind the old forge.
  { area: 10, name: 'Seam Camp', desc: 'Tents and a winch at the top of the shaft behind the old forge.',
    crowns: 45000, items: { orichalcumBar: 8, sigils: 20, ironwoodPlanks: 200, firebricks: 200 }, construction: 85,
    requires: 'oldForge', upkeep: 100, haulPerHour: 200, levelItems: { ironwoodPlanks: 25, sigils: 6 },
    building: { name: 'The Lift', desc: 'A cage on a chain up the shaft. Miners from Emberfall pay to ride it.', perLevel: 55, crowns: 6000, items: { ironwoodPlanks: 20, sigils: 6 }, construction: 85,
      extra: 'From level 3, the Lift brings some seam ore up each morning.' } },
];

export const outpostDef = (area: number): OutpostDef | undefined => OUTPOSTS.find((o) => o.area === area);

/**
 * Outpost levels (design doc: Outposts): each of 5 levels makes the crew carry 50% more and 1 more for each item your pack holds (CREW_PACK), and cuts the walk to the
 * outpost by 10%. A bigger crew costs more: upkeep rises by half the base each level.
 */
export const OUTPOST_MAX = 5;
export const outpostLevel = (s: GameState, area: number): number => s.outposts?.[area]?.level ?? 0;
/** Fell bear pelts (plan: Outposts): lining an outpost's tents makes its crew carry 10% more a level, up to 5. */
export const PELT_MAX = 5;
export const PELT_STEP = 0.1;
export const peltLevel = (s: GameState, area: number): number => s.outposts?.[area]?.pelts ?? 0;
/** Level n takes 4n pelts and 5n rope. */
export const peltCost = (s: GameState, area: number): Partial<Record<ItemId, number>> => { const n = peltLevel(s, area) + 1; return { bearPelt: 4 * n, rope: 5 * n }; };
export function peltLock(s: GameState, area: number): string | null {
  if (!outpostAt(s, area)) return 'Needs the outpost';
  if (peltLevel(s, area) >= PELT_MAX) return 'Top level';
  if (!(s.tally.bearPelt ?? 0) && !have(s, 'bearPelt')) return 'Needs fell bear pelts';
  return null;
}
export function linePelts(s: GameState, area: number): string | null {
  const lock = peltLock(s, area);
  if (lock) return lock;
  const c = peltCost(s, area);
  if (!canAfford(s, c)) return 'Not enough pelts or rope';
  pay(s, c);
  const op = s.outposts[area];
  op.pelts = (op.pelts ?? 0) + 1;
  log(s, `The ${outpostDef(area)!.name} tents are lined with pelts (level ${op.pelts}). The crew carries more.`);
  return null;
}
/** The Mistmere diary's boon: every outpost crew carries 10% more. */
const diaryHaul = (s: GameState): number => (diaryDone(s, 6) ? 0.1 : 0);
/** Items an hour a crew carries for each item your own pack holds (2026-12-16), on top of the rest: 2, and 1 more each outpost level. */
export const CREW_PACK = 2;
export const packHaul = (s: GameState, area: number): number => (CREW_PACK + outpostLevel(s, area)) * packCapacity(s);
export const haulRate = (s: GameState, o: OutpostDef): number =>
  o.haulPerHour * (1 + 0.5 * outpostLevel(s, o.area)) * (1 + PELT_STEP * peltLevel(s, o.area) + diaryHaul(s)) + packHaul(s, o.area);
/** Seconds of carrying the crew has waiting, leaving out what has no room at home. */
export function crewBusyFor(s: GameState, area: number): number {
  const o = outpostDef(area);
  if (!o || !outpostWorks(s, area)) return 0;
  let n = 0;
  for (const [k, v] of Object.entries(s.outposts[area]!.stock) as [ItemId, number][]) n += Math.min(v, Math.max(0, (itemCap(s, k) ?? Infinity) - have(s, k)));
  return (3600 * n) / haulRate(s, o);
}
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
  if (!outpostAt(s, area)) return 'Needs the outpost';
  if (outpostLevel(s, area) >= OUTPOST_MAX) return 'Top level';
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
/** Is there an outpost in this area? (On an On Foot run it does nothing: trips go all the way home.) */
export const outpostAt = (s: GameState, area: number): boolean => !!s.outposts?.[area] && !challengeOn(s, 'light');
/**
 * Do trips to this area end at its outpost? Only while its crew is paid. Unpaid, nobody would carry home what you leave
 * there, so trips go all the way home (2026-12-16: goods piled up there and whoever needed them waited for good).
 */
export const outpostWorks = (s: GameState, area: number): boolean => outpostAt(s, area) && !s.outposts[area]!.unpaid;
/** Items waiting at an outpost for the crew to carry home. */
export const outpostStock = (s: GameState, area: number): number =>
  Object.values(s.outposts?.[area]?.stock ?? {}).reduce((a, b) => a + (b ?? 0), 0);

/** Whether the town would show this outpost yet: once the area itself is reachable. */
export const outpostVisible = (s: GameState, o: OutpostDef): boolean => s.projects.includes(o.requires);

export function outpostLock(s: GameState, area: number): string | null {
  const o = outpostDef(area);
  if (!o) return 'No outpost here';
  if (outpostAt(s, area)) return 'Built';
  if (!s.projects.includes(o.requires)) return o.requires === 'ferry' ? 'Needs the island ferry' : o.requires === 'highPass' ? 'Needs the high pass stabilised' : o.requires === 'ashRoad' ? 'Needs the ash road' : o.requires === 'gorgeBridge' ? 'Needs the gorge bridge' : o.requires === 'oldWay' ? 'Needs the old way cleared' : 'Needs the river bridge';
  if (level(s, 'construction') < o.construction) return `Needs Construction ${o.construction}`;
  return null;
}

export function buildOutpost(s: GameState, area: number): string | null {
  const lock = outpostLock(s, area);
  if (lock) return lock;
  const o = outpostDef(area)!;
  // Pay only what hasn't been put in already (funding.ts).
  const need = stillNeeded(s, outpostKey(area), o.crowns, o.items);
  if (s.crowns < need.crowns || !canAfford(s, need.items)) return 'Not enough crowns or materials';
  s.crowns -= need.crowns;
  pay(s, need.items);
  clearFund(s, outpostKey(area));
  s.outposts = { ...s.outposts, [area]: { stock: {} } };
  noteMilestone(s, `Built the ${o.name}`);
  addXp(s, 'construction', 50 * xpPerAction(rungForLevel(o.construction)));
  log(s, `The ${o.name} is built. Your trips there end at the outpost, and a crew carries the stock home.`);
  return null;
}

/** Leave a pack at the outpost instead of carrying it home. */
export function depositAtOutpost(s: GameState, area: number, pack: Partial<Record<ItemId, number>>): void {
  const op = s.outposts[area];
  for (const [k, v] of Object.entries(pack) as [ItemId, number][]) op.stock[k] = (op.stock[k] ?? 0) + v;
}

/**
 * The crews carry stock home, as much as the Storehouse has room for. A full Storehouse leaves that item waiting.
 * Each moment's carrying is shared equally between the items that can go home (2026-12-03; it used to work down the
 * items in the order they were first left there, so the first item ever left always went first). A share an item
 * can't use (it runs out, or its store fills) goes to the others.
 */
export function haulOutposts(s: GameState, dt: number): void {
  if (challengeOn(s, 'light')) return; // an On Foot run: the crews carry nothing
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o || op.unpaid) continue;
    let budget = (haulRate(s, o) * dt) / 3600;
    for (let pass = 0; pass < 20 && budget > 1e-9; pass++) {
      const room = (k: ItemId) => Math.max(0, (itemCap(s, k) ?? Infinity) - have(s, k));
      const movable = (Object.keys(op.stock) as ItemId[]).filter((k) => (op.stock[k] ?? 0) > 1e-9 && room(k) > 1e-9);
      if (!movable.length) break;
      const share = budget / movable.length;
      for (const k of movable) {
        const move = Math.min(op.stock[k]!, room(k), share);
        s.bank[k] = have(s, k) + move;
        op.stock[k] = op.stock[k]! - move;
        if (op.stock[k]! <= 1e-9) delete op.stock[k];
        budget -= move;
      }
    }
  }
}

/** One item waiting at an outpost: how many, and minutes until it's all home (null when its store is full or the crew has stopped). */
export interface WaitingItem { item: ItemId; n: number; mins: number | null; full: boolean }

/**
 * What's waiting at an outpost and when each item will be home, with the shares above: k items each get 1/k of the
 * crew's rate, so the smallest pile clears first and the rest speed up. Stores filling partway are not counted.
 */
export function outpostWaiting(s: GameState, area: number): { items: WaitingItem[]; mins: number | null } {
  const o = outpostDef(area);
  const op = s.outposts?.[area];
  if (!o || !op) return { items: [], mins: null };
  const stopped = !!op.unpaid || challengeOn(s, 'light');
  const items: WaitingItem[] = (Object.entries(op.stock) as [ItemId, number][]).filter(([, n]) => n >= 1)
    .map(([item, n]) => ({ item, n, mins: null, full: (itemCap(s, item) ?? Infinity) - have(s, item) < 1 }));
  const going = items.filter((x) => !x.full).sort((a, b) => a.n - b.n);
  const perMin = haulRate(s, o) / 60;
  let t = 0; let prev = 0; let k = going.length;
  for (const x of going) {
    t += ((x.n - prev) * k) / perMin;
    if (!stopped) x.mins = t;
    prev = x.n; k--;
  }
  items.sort((a, b) => b.n - a.n);
  return { items, mins: stopped || !going.length ? null : t };
}

// ---------- The outpost buildings: the Harbour and the Dive Crew ----------

export const BUILDING_MAX = 5;
export const buildingLevel = (s: GameState, area: number): number => s.outposts?.[area]?.building ?? 0;
/** What the building pays toward the crew each morning: its level's share, never more than 80% of the crew's wage (it helps, it doesn't make transit free). */
export const OFFSET_CAP = 0.8;
export const crewOffset = (s: GameState, o: OutpostDef): number => Math.min(Math.floor(OFFSET_CAP * upkeepFor(s, o)), o.building.perLevel * buildingLevel(s, o.area));
export function buildingCost(s: GameState, area: number): { crowns: number; items: Partial<Record<ItemId, number>>; construction: number } {
  const b = outpostDef(area)!.building;
  const n = buildingLevel(s, area) + 1;
  return { crowns: Math.round(b.crowns * 1.5 ** (n - 1)), items: Object.fromEntries(Object.entries(b.items).map(([k, v]) => [k, (v ?? 0) * n])), construction: b.construction + 2 * (n - 1) };
}
export function buildingLock(s: GameState, area: number): string | null {
  if (!outpostAt(s, area)) return 'Needs the outpost';
  if (buildingLevel(s, area) >= BUILDING_MAX) return 'Top level';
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
/** The Dive Crew's extra, each morning: a sapphire about 1 day in 2 at level 1 (+1 in 8 a level), and from level 3 a ruby 1 day in 10 (+1 in 20 a level). */
function diveFinds(s: GameState, roll: () => number): void {
  const lv = buildingLevel(s, 5);
  if (!lv || s.outposts[5]?.unpaid) return;
  if (roll() < 0.5 + 0.125 * (lv - 1)) { s.bank.sapphire = have(s, 'sapphire') + 1; tally(s, 'gem:sapphire:dive'); hint(s, 'The divers bring up a sapphire.'); }
  if (lv >= 3 && roll() < 0.1 + 0.05 * (lv - 3)) { s.bank.ruby = have(s, 'ruby') + 1; tally(s, 'gem:ruby:dive'); hint(s, 'The divers bring up a ruby.'); }
}

/** The Smokehouse's extra, each morning from level 3: 4 lake char, and 2 more a level past 3. */
function smokeFinds(s: GameState): void {
  const lv = buildingLevel(s, 6);
  if (lv < 3 || s.outposts[6]?.unpaid) return;
  const n = 4 + 2 * (lv - 3);
  const cap = itemCap(s, 'lakeChar') ?? Infinity;
  s.bank.lakeChar = Math.min(cap, have(s, 'lakeChar') + n);
}

/** Each morning: pay the crews (less what the outpost's building brings in). Unpaid, a crew stops carrying until the next morning you can pay. */
export function payOutposts(s: GameState, roll: () => number = Math.random): void {
  if (challengeOn(s, 'light')) return; // ...and aren't paid to stand about
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o) continue;
    // The full wage every day, busy or not: the outpost's building already brings it down (the idle retainer of
    // 2026-12-03 was dropped the same day).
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
  smokeFinds(s);
  morningDelivery(s, 8, 'ironwood', (lv) => 6 + 3 * (lv - 3));
  morningDelivery(s, 9, 'coal', (lv) => 100 + 50 * (lv - 3));
  morningDelivery(s, 10, 'seamOre', (lv) => 40 + 20 * (lv - 3));
}
/** The Woodsmen's Lodge and the Coal Wharf from level 3: a delivery each morning, as the Storehouse has room. */
function morningDelivery(s: GameState, area: number, item: ItemId, amount: (lv: number) => number): void {
  const lv = buildingLevel(s, area);
  if (lv < 3 || s.outposts[area]?.unpaid) return;
  const cap = itemCap(s, item) ?? Infinity;
  s.bank[item] = Math.min(cap, have(s, item) + amount(lv));
}
