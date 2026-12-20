// Outposts (design doc: Gathering, hauling and travel, Outposts). No DOM.
// An Outpost is a camp in an area past the valley. Reworked on 2026-12-19: trips there end at the outpost, a short walk,
// and the crew carries everything home straight away. One upgrade of five levels, the outpost's own building, shortens
// the walk, helps whoever works there and gives a small perk that lasts everywhere. The crew is paid only for days
// somebody gathered there. Once an area's age is done, its outpost asks for some of its goods each morning.
// (Before: a crew with an hourly limit and a waiting pile, outpost levels, a building and pelt linings all apart, and
// free goods each morning from level 3.)
import { ItemId, NODES, NodeDef, ProjectId } from './data';
import { addCrowns, addLeadership, addXp, canAfford, have, held, itemCap, level, log, pay, purseCap } from './engine';
import { diaryDone } from './journal';
import { rungForLevel, xpPerAction } from './formulas';
import { GameState } from './state';
import { clearFund, outpostKey, stillNeeded } from './funding';
import { noteMilestone } from './runlog';
import { challengeOn } from './challenges';
import { LEADERSHIP_PER_CROWN, itemValueCrowns, itemValueSeconds } from './town';
import { itemName } from './data';

export interface OutpostDef {
  area: number; name: string; desc: string;
  crowns: number; items: Partial<Record<ItemId, number>>; construction: number;
  /** The town project that reaches the area. */
  requires: ProjectId;
  /** Crowns a game day (20 minutes) for the crew, paid the morning after a day somebody gathered there. */
  upkeep: number;
  /** The outpost's own building, which its levels raise: it pays toward the crew's wage and has one perk of its own. */
  building: { name: string; desc: string; perLevel: number; crowns: number; items: Partial<Record<ItemId, number>>; construction: number; extra: string };
}

export const OUTPOSTS: OutpostDef[] = [
  { area: 4, name: 'Saltreach outpost', desc: 'A hut and a cart track on the Saltreach.',
    crowns: 1500, items: { hardPlanks: 120, hinges: 60, titaniumBar: 30, firebricks: 40 }, construction: 20,
    requires: 'bridge', upkeep: 15,
    building: { name: 'The Harbour', desc: 'Fishing boats and river barges pay to tie up.', perLevel: 4, crowns: 300, items: { hardPlanks: 15, hinges: 8 }, construction: 20,
      extra: 'Commissions pay 1% more each level. From level 3, coastal traders post one more commission on the board.' } },
  { area: 5, name: 'Bluewater outpost', desc: 'A store shed and a jetty crew on Bluewater Isle.',
    crowns: 3500, items: { hardPlanks: 120, bearings: 60, gears: 60, firebricks: 60 }, construction: 30,
    requires: 'ferry', upkeep: 30,
    building: { name: 'The Dive Crew', desc: 'Island divers sell what they bring up from the reef.', perLevel: 8, crowns: 600, items: { exoticPlanks: 15, bearings: 8 }, construction: 30,
      extra: 'The divers show you where to look: each level, gems turn up 1% more often wherever you mine.' } },
  // Mistmere (plan: Outposts, the Mithril age): reached over the high pass, built from the high country's own wood.
  { area: 6, name: 'Mistmere outpost', desc: 'Log huts and a mule track on the shore of Mistmere.',
    crowns: 9000, items: { yewPlanks: 60, springs: 90, bearings: 60, firebricks: 80 }, construction: 45,
    requires: 'highPass', upkeep: 25,
    building: { name: 'The Smokehouse', desc: 'Traders over the pass buy smoked char.', perLevel: 12, crowns: 1000, items: { yewPlanks: 12, springs: 8 }, construction: 45,
      extra: 'Smoked food keeps: each level, a crew meal lasts a fifth of a day longer, so a whole day longer at level 5.' } },
  // The Ashen Steps (plan: Adamantine): built from the high country's yew and the age's plates.
  { area: 7, name: 'Ashen Steps outpost', desc: 'Stone huts on the warm ground of the Ashen Steps, with a mule track down the ash road.',
    crowns: 12000, items: { yewPlanks: 80, plates: 60, springs: 60, firebricks: 100 }, construction: 55,
    requires: 'ashRoad', upkeep: 40,
    building: { name: 'The Bathhouse', desc: 'Built over a hot spring. Travellers pay to bathe.', perLevel: 20, crowns: 1500, items: { yewPlanks: 15, plates: 8 }, construction: 55,
      extra: "After every fighting trip, anywhere, you get back a third of your health a level. From level 3 you need no rest at home." } },
  { area: 8, name: 'Hollowcrown outpost', desc: 'A timber hall raised on the roots of the old forest.',
    crowns: 15000, items: { ironwoodPlanks: 60, plates: 80, springs: 60, firebricks: 120 }, construction: 62,
    requires: 'gorgeBridge', upkeep: 55,
    building: { name: "The Woodsmen's Lodge", desc: 'Woodsmen from over the gorge lodge here and sell their work.', perLevel: 28, crowns: 2500, items: { ironwoodPlanks: 12, plates: 10 }, construction: 62,
      extra: 'The woodsmen share their craft: each level, sawing gives 0.6% more planks.' } },
  { area: 9, name: 'Emberfall outpost', desc: 'A camp in the old harbour master\'s house, the only roof left whole at Emberfall.',
    crowns: 24000, items: { ironwoodPlanks: 100, plates: 100, firebricks: 160 }, construction: 72,
    requires: 'oldWay', upkeep: 75,
    building: { name: 'The Coal Wharf', desc: 'Colliers bring coal round by sea and pay to unload at the old wharf.', perLevel: 40, crowns: 4000, items: { ironwoodPlanks: 15, plates: 15 }, construction: 72,
      extra: 'The colliers know good coal: each level, smelting burns 1% less fuel.' } },
  // The Last Seam (plan: docs/PLAN_LAST_SEAM.md): a camp at the top of the shaft behind the old forge.
  { area: 10, name: 'Seam Camp', desc: 'Tents and a winch at the top of the shaft behind the old forge.',
    crowns: 45000, items: { orichalcumBar: 8, sigils: 20, ironwoodPlanks: 200, firebricks: 200 }, construction: 85,
    requires: 'oldForge', upkeep: 100,
    building: { name: 'The Lift', desc: 'A cage on a chain up the shaft. Miners from Emberfall pay to ride it.', perLevel: 55, crowns: 6000, items: { ironwoodPlanks: 20, sigils: 6 }, construction: 85,
      extra: 'Each level, seam ore takes 1% less time to mine.' } },
];

export const outpostDef = (area: number): OutpostDef | undefined => OUTPOSTS.find((o) => o.area === area);

// ---------- Levels ----------

export const OUTPOST_MAX = 5;
/** Each level: the walk is this much shorter, and hirelings gathering there gain this much work rate (half a point). */
export const WALK_STEP = 0.1;
export const CAMP_RATE = 0.005;
/** ...and the road there is paved: every trip anywhere is this much shorter, of what's left (2026-12-19; it was the Roads upgrade). */
export const PAVED_STEP = 0.01;
/** From this level, food heals this much more in fights in the area. */
export const CAMP_FOOD = { level: 2, heal: 0.1 };
/** A rich spot gives this much more. One pick at level 3 and one at 5; picking the same spot twice doubles it. */
export const RICH = { bonus: 0.1, at: [3, 5] };
/** From Mistmere on, each level also takes this many fell bear pelts times the level, to line the crew's tents. */
export const PELTS = { from: 6, n: 2 };

export const outpostLevel = (s: GameState, area: number): number => s.outposts?.[area]?.level ?? 0;
/** The level that counts for bonuses: none on an On Foot run. */
const perkLevel = (s: GameState, area: number): number => (outpostAt(s, area) ? outpostLevel(s, area) : 0);
/** The walk to an outpost, as a share of the valley head's round trip. */
export const outpostWalk = (s: GameState, area: number): number => 1 - WALK_STEP * outpostLevel(s, area);
/** Every trip, for you and your hirelings: 1% shorter for each level of each outpost. 35 levels make them about 30% shorter. */
export const pavedMult = (s: GameState): number => (1 - PAVED_STEP) ** OUTPOSTS.reduce((a, o) => a + perkLevel(s, o.area), 0);
/** Work rate a hireling gains for gathering in this area. */
export const campRate = (s: GameState, area: number): number => CAMP_RATE * perkLevel(s, area);
/** How much more food heals in fights in this area. */
export const campHeal = (s: GameState, area: number): number => (perkLevel(s, area) >= CAMP_FOOD.level ? CAMP_FOOD.heal : 0);

export function outpostUpgradeCost(s: GameState, area: number): { crowns: number; items: Partial<Record<ItemId, number>>; construction: number } {
  const b = outpostDef(area)!.building;
  const n = outpostLevel(s, area) + 1;
  const items: Partial<Record<ItemId, number>> = Object.fromEntries(Object.entries(b.items).map(([k, v]) => [k, (v ?? 0) * n]));
  if (area >= PELTS.from) items.bearPelt = PELTS.n * n;
  return { crowns: Math.round(b.crowns * 1.5 ** (n - 1)), items, construction: b.construction + 2 * (n - 1) };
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
  const o = outpostDef(area)!;
  log(s, `${op.level === 1 ? `${o.building.name} opens at the ${o.name}` : `${o.building.name} is bigger (level ${op.level})`}. The walk there is shorter.${richPicks(s, area) ? ' You can pick a rich spot there.' : ''}`);
  return null;
}

// ---------- The perks, one each, in force everywhere ----------

/** The Harbour: commissions pay 1% more a level, and from level 3 the board has one more. */
export const harbourPay = (s: GameState): number => 0.01 * perkLevel(s, 4);
export const harbourSlots = (s: GameState): number => (perkLevel(s, 4) >= 3 ? 1 : 0);
/** The Dive Crew: gems turn up 1% more often a level. */
export const diveGems = (s: GameState): number => 0.01 * perkLevel(s, 5);
/** The Smokehouse: days a crew meal lasts past the usual, a fifth a level. */
export const smokeDays = (s: GameState): number => 0.2 * perkLevel(s, 6);
/** The Bathhouse: the share of your health you get back after a fighting trip, a third a level. */
export const bathHeal = (s: GameState): number => Math.min(1, perkLevel(s, 7) / 3);
/** The Woodsmen's Lodge: 0.6% more planks a level. */
export const lodgePlanks = (s: GameState): number => 0.006 * perkLevel(s, 8);
/** The Coal Wharf: smelting burns 1% less fuel a level. */
export const wharfFuel = (s: GameState): number => 0.01 * perkLevel(s, 9);
/** The Lift: seam ore takes 1% less time a level. */
export const liftTime = (s: GameState): number => 0.01 * perkLevel(s, 10);

// ---------- Rich spots ----------

/** Spots you could pick: the ones in the outpost's area you've found. */
export const richSpots = (s: GameState, area: number): NodeDef[] => NODES.filter((n) => n.rung === area && s.discovered.includes(n.id));
/** Picks still to make. */
export const richPicks = (s: GameState, area: number): number => Math.max(0, RICH.at.filter((l) => outpostLevel(s, area) >= l).length - (s.outposts[area]?.rich?.length ?? 0));
export const richTimes = (s: GameState, n: NodeDef): number => { const r = s.outposts?.[n.rung]?.rich; return r && outpostAt(s, n.rung) ? r.filter((x) => x === n.id).length : 0; };
/** How much more a spot gives, for you and your hirelings. */
export const richBonus = (s: GameState, n: NodeDef): number => RICH.bonus * richTimes(s, n);
export function pickRich(s: GameState, area: number, node: string): string | null {
  if (!richPicks(s, area)) return 'Nothing to pick yet';
  const n = richSpots(s, area).find((x) => x.id === node);
  if (!n) return 'Not found yet';
  const op = s.outposts[area];
  op.rich = [...(op.rich ?? []), node];
  log(s, `${n.name} is a rich spot now: it gives ${Math.round(100 * richBonus(s, n))}% more.`);
  return null;
}

// ---------- The outpost and its crew ----------

/** Is there an outpost in this area? (On an On Foot run it does nothing: trips go all the way home.) */
export const outpostAt = (s: GameState, area: number): boolean => !!s.outposts?.[area] && !challengeOn(s, 'light');
/** Do trips to this area end at its outpost? Only while its crew is paid: unpaid, you carry your own packs all the way home. */
export const outpostWorks = (s: GameState, area: number): boolean => outpostAt(s, area) && !s.outposts[area]!.unpaid;
/** A pack was handed to the crew, so today is paid for. */
export const useOutpost = (s: GameState, area: number): void => { if (outpostWorks(s, area)) s.outposts[area]!.used = true; };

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
  s.outposts = { ...s.outposts, [area]: {} };
  noteMilestone(s, `Built the ${o.name}`);
  addXp(s, 'construction', 50 * xpPerAction(rungForLevel(o.construction)));
  log(s, `The ${o.name} is built. Your trips there end at the outpost, and a crew carries everything home.`);
  return null;
}


/** What the building pays toward the crew, never more than 80% of the wage (it helps, it doesn't make transit free). */
export const OFFSET_CAP = 0.8;
export const crewOffset = (s: GameState, o: OutpostDef): number => Math.min(Math.floor(OFFSET_CAP * o.upkeep), o.building.perLevel * outpostLevel(s, o.area));
/** The wage for a day the outpost is used. */
export const crewWage = (s: GameState, o: OutpostDef): number => o.upkeep - crewOffset(s, o);

/** Each morning: pay the crews that worked yesterday. One you couldn't pay stops until a morning you can. */
export function payOutposts(s: GameState): void {
  if (challengeOn(s, 'light')) return; // an On Foot run: the crews carry nothing and aren't paid
  for (const [a, op] of Object.entries(s.outposts ?? {})) {
    const o = outpostDef(Number(a));
    if (!o || (!op.used && !op.unpaid)) continue;
    const wage = crewWage(s, o);
    if (s.crowns >= wage) {
      s.crowns -= wage;
      if (op.unpaid) log(s, `The ${o.name} crew is paid and carrying again.`);
      op.unpaid = op.used = undefined;
    } else if (!op.unpaid) {
      op.unpaid = true;
      log(s, `The ${o.name} crew stops carrying: you can't pay them today.`);
    }
  }
}

// ---------- Orders from the outposts ----------

/** The age's trial that has to be done before an outpost asks for goods. The Last Seam has no age after it. */
const ORDER_AFTER: Record<number, string> = { 4: 'titanium', 5: 'cobalt', 6: 'mithril', 7: 'adamantine', 8: 'adamantine', 9: 'orichalcum' };
/** Each asks for this many seconds of listed work, about 12 crowns at plain value. One at a time: they don't pile up. */
export const OUTPOST_ORDER_S = 120;
export interface OutpostOrder { item: ItemId; qty: number; crowns: number }
export const ordersOpen = (s: GameState, area: number): boolean => outpostAt(s, area) && s.trials.includes(ORDER_AFTER[area]);
/** Each morning: an outpost with nothing on order asks for one of its area's goods. */
export function postOutpostOrders(s: GameState, roll: () => number): void {
  for (const o of OUTPOSTS) {
    const op = s.outposts?.[o.area];
    if (!op || op.order || !ordersOpen(s, o.area)) continue;
    const goods = [...new Set(NODES.filter((n) => n.rung === o.area && s.discovered.includes(n.id)).map((n) => n.item))];
    if (!goods.length) continue;
    const item = goods[Math.min(goods.length - 1, Math.floor(roll() * goods.length))];
    const qty = Math.max(1, Math.round(OUTPOST_ORDER_S / itemValueSeconds(item)));
    op.order = { item, qty, crowns: Math.max(1, Math.round(qty * itemValueCrowns(item))) };
  }
}
/** The Mistmere diary's boon: the outposts' orders pay 10% more. */
export const outpostOrderPay = (s: GameState, o: OutpostOrder): number => Math.round(o.crowns * (diaryDone(s, 6) ? 1.1 : 1));
/** `crew`: a trader is filling it, so what your own Make needs is out of bounds too. */
export function outpostOrderLock(s: GameState, area: number, crew = false): string | null {
  const o = s.outposts[area]?.order;
  if (!o) return 'Nothing on order';
  if (s.crowns >= purseCap(s)) return 'Your purse is full: build up the Treasury';
  if (have(s, o.item) < o.qty) return `Needs ${o.qty} ${itemName(o.item, o.qty).toLowerCase()}`;
  return have(s, o.item) - held(s, o.item, crew) < o.qty ? 'Held for something being made' : null;
}
export function fillOutpostOrder(s: GameState, area: number, crew = false): string | null {
  const lock = outpostOrderLock(s, area, crew);
  if (lock) return lock;
  const op = s.outposts[area], o = op.order!, paid = outpostOrderPay(s, o);
  pay(s, { [o.item]: o.qty });
  s.stats.crownsEarned += addCrowns(s, paid);
  addLeadership(s, paid * LEADERSHIP_PER_CROWN);
  op.order = undefined;
  if (!crew) log(s, `Sent ${o.qty} ${itemName(o.item, o.qty).toLowerCase()} to the ${outpostDef(area)!.name} for ${paid} crowns.`);
  return null;
}

// ---------- Older saves ----------

/** What each outpost level cost until 2026-12-19, for giving it back. */
const OLD_LEVEL: Record<number, Partial<Record<ItemId, number>>> = {
  4: { hardPlanks: 20, hinges: 10, titaniumBar: 4 },
  5: { exoticPlanks: 20, bearings: 10, gears: 10 },
  6: { yewPlanks: 15, springs: 10, bearings: 10 },
  7: { yewPlanks: 20, plates: 10, springs: 10 },
  8: { ironwoodPlanks: 15, plates: 15, springs: 10 },
  9: { ironwoodPlanks: 20, plates: 20 },
  10: { ironwoodPlanks: 25, sigils: 6 },
};
/**
 * Saves from before 2026-12-19: the outpost level and the building become one, the higher of the two. What was spent on
 * the lower one and on pelt linings comes back, and what was waiting to be carried is home (what doesn't fit is paid for).
 */
export function migrateOutposts(s: GameState): void {
  let crowns = 0, any = false;
  const back: Partial<Record<ItemId, number>> = {};
  const add = (items: Partial<Record<ItemId, number>>, times: number) => { for (const [k, v] of Object.entries(items) as [ItemId, number][]) back[k] = (back[k] ?? 0) + v * times; };
  const out: GameState['outposts'] = {};
  for (const [a, old] of Object.entries(s.outposts ?? {}) as unknown as [string, { level?: number; building?: number; pelts?: number; unpaid?: boolean; stock?: Partial<Record<ItemId, number>> }][]) {
    const o = outpostDef(Number(a));
    if (!o) continue;
    any = true;
    const lv = old.level ?? 0, b = old.building ?? 0;
    if (lv > b) for (let n = 1; n <= b; n++) { crowns += Math.round(o.building.crowns * 1.5 ** (n - 1)); add(o.building.items, n); }
    else for (let n = 1; n <= lv; n++) { crowns += Math.round(o.crowns * 0.25 * 1.5 ** (n - 1)); add(OLD_LEVEL[o.area], n); }
    for (let n = 1; n <= (old.pelts ?? 0); n++) add({ bearPelt: 4, rope: 5 }, n);
    for (const [k, v] of Object.entries(old.stock ?? {}) as [ItemId, number][]) {
      const fits = Math.min(v, Math.max(0, (itemCap(s, k) ?? Infinity) - have(s, k)));
      s.bank[k] = have(s, k) + fits;
      crowns += Math.round((v - fits) * itemValueCrowns(k));
    }
    out[o.area] = { level: Math.max(lv, b), unpaid: old.unpaid || undefined };
  }
  s.outposts = out;
  for (const [k, v] of Object.entries(back) as [ItemId, number][]) s.bank[k] = have(s, k) + v;
  s.crowns += crowns;
  // A Make for an upgrade that has changed starts over.
  const gone = (act?: string) => !!act && /^(obuild|outpostup|pelts):/.test(act);
  if (gone(s.order?.act)) s.order = undefined;
  s.hirelings = s.hirelings.map((h) => (gone(h.make?.act) ? { ...h, make: undefined, step: undefined } : h));
  if (any) s.log = [{ at: s.lastTick, msg: `Outposts have changed: the outpost and its building are one upgrade now, at the higher of your two levels.${crowns || Object.keys(back).length ? ` What you spent on the other${crowns ? `, ${crowns} crowns` : ''}, is back.` : ''}` }, ...s.log];
}

/** Roads went into the outposts (2026-12-19): the crowns and bearings a save put into them come back, purse limit or not. */
export function refundRoads(s: GameState): void {
  const old = s as GameState & { roads?: number };
  const n = old.roads ?? 0;
  delete old.roads;
  if (s.order?.act === 'road') s.order = undefined;
  s.hirelings = s.hirelings.map((h) => (h.make?.act === 'road' ? { ...h, make: undefined, step: undefined } : h));
  if (!n) return;
  let crowns = 0, bearings = 0;
  for (let i = 0; i < n; i++) { crowns += Math.round(300 * 1.1 ** i); bearings += 5 + i; } // the old price
  s.crowns += crowns;
  s.bank.bearings = have(s, 'bearings') + bearings;
  s.log = [{ at: s.lastTick, msg: `Roads are part of your outposts now: every outpost level makes every trip 1% shorter. The ${crowns} crowns and ${bearings} bearings you put into roads are back.` }, ...s.log];
}
