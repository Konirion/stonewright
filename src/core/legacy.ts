// Retirement and Legacy (design doc: Ascension, draft 2). No DOM.
// You hand the forge to an apprentice and start again. Legacy points you HOLD speed up every run; points you SPEND
// buy heirlooms (a better start), which lowers the bonus. Masteries, diaries, secrets and achievements are kept.
import { ENEMIES, ITEMS, ItemId, PACKS, SKILLS, SkillId } from './data';
import { GameState, Hireling, newGame } from './state';
import { RESEARCH, researched } from './journal';
import { canAfford, hint, log, pay } from './engine';
import { levelFromXp } from './formulas';
import { itemValueSeconds } from './town';
import { DISCOVERIES, EXPLORE } from './explore';
import { LATE_FROM, xpForLevel, xpPerAction } from './formulas';
import { RUNS_KEPT, finishedRun, queueStat } from './runlog';
import { CHALLENGE_REWARD, challengeDef, challengeDone, challengeOn } from './challenges';
import { noteMilestone } from './runlog';

// ---------- Legacy points ----------

/** Points for a retirement: √(XP earned this run / 5,000) + 2 per age cleared + new diaries + 1 per 5 new achievements. */
/** XP past level 80 counts this many times: metals teach less there (star.ts LATE_METAL_XP), and a long run should pay as before. */
export const LATE_LEGACY = 2.3;
/** A run's XP as Legacy counts it. A save converted to the new last levels has its extra taken off (state.ts xpGift). */
export const legacyRunXp = (s: GameState): number => {
  const late = xpForLevel(LATE_FROM);
  return SKILLS.reduce((a, k) => a + s.xp[k.id] + (LATE_LEGACY - 1) * Math.max(0, s.xp[k.id] - late), 0);
};
export function retirePoints(s: GameState): { total: number; xp: number; ages: number; diaries: number; achievements: number } {
  const runXp = Math.max(0, legacyRunXp(s) - (s.xpGift ?? 0));
  const xp = Math.floor(Math.sqrt(runXp / 5000));
  // Later ages are worth more (2026-11-29), so a long run pays about as well per hour as a short one, and more in all.
  // The Masterwork (the last quest) is worth 30, paid once ever (plan: The Last Seam).
  const ages = s.trials.reduce((a, t) => a + (t === 'lastSeam' ? (s.legacy.masterworkPaid ? 0 : MASTERWORK_LEGACY) : (AGE_LEGACY[t] ?? 2)), 0);
  const diaries = Math.max(0, s.diaries.length - s.legacy.diariesCounted);
  const achievements = Math.max(0, Math.floor(s.achievements.length / 5) - s.legacy.achievementsCounted);
  return { total: xp + ages + diaries + achievements, xp, ages, diaries, achievements };
}

/**
 * Held Legacy (changed 2026-12-01): mostly action speed, which already means more XP an hour, plus bigger stores so you
 * can idle longer, and only a little extra XP. A first retirement in the Mithril age (about 33 points): +18% speed,
 * +11% storage, +6% XP. (It used to be 4% to both XP and speed, which counted the speed twice.)
 */
export const LEGACY_PER_ROOT = { speed: 0.032, storage: 0.02, xp: 0.01 };
/** Held Legacy's action-speed bonus (the main one). */
// A Fresh Start (a challenge run) switches them all off; finishing it makes them 5% bigger.
const legacyOn = (s: GameState): number => (challengeOn(s, 'noLegacy') ? 0 : challengeDone(s, 'noLegacy') ? CHALLENGE_REWARD.legacyBonus : 1);
export const legacyBonus = (s: GameState): number => LEGACY_PER_ROOT.speed * Math.sqrt(s.legacy.held) * legacyOn(s);
export const legacyStorage = (s: GameState): number => LEGACY_PER_ROOT.storage * Math.sqrt(s.legacy.held) * legacyOn(s);
export const legacyXp = (s: GameState): number => LEGACY_PER_ROOT.xp * Math.sqrt(s.legacy.held) * legacyOn(s);
/** ...and adds 10 minutes of offline time per 10 points held. */
export const legacyOffline = (s: GameState): number => (challengeOn(s, 'noLegacy') ? 0 : Math.floor(s.legacy.held / 10) * 600);

// ---------- Masteries: a skill at 99 ----------

/** A mastered skill learns 10% faster in every future run, and each mastery adds 0.5% XP to every skill. */
export const masteryXpMult = (s: GameState, skill: SkillId): number =>
  (s.legacy.masteries.includes(skill) ? 1.1 : 1) * (1 + 0.005 * s.legacy.masteries.length);

export function checkMastery(s: GameState, skill: SkillId): void {
  if (s.legacy.masteries.includes(skill) || levelFromXp(s.xp[skill]) < 99) return;
  s.legacy.masteries.push(skill);
  const name = SKILLS.find((k) => k.id === skill)!.name;
  hint(s, `Mastery: ${name}. You keep it through every retirement.`);
}

// ---------- Heirlooms ----------

/**
 * Heirlooms (levelled 2026-12-01): each is a ladder, bought one level at a time at a rising price. `levels[i]` says
 * what level i+1 gives. Bought with Legacy held, so every level lowers the bonus a little.
 * Reworked 2026-12-15: early ages go by fast, so every heirloom now gives something that lasts the whole run. Prices are
 * set against the bonus: after a first retirement (20 to 35 Legacy) holding is about as good or better, and from the
 * second or third on (60 and up), where each point held adds less, the heirlooms win.
 */
export interface HeirloomDef { id: string; name: string; group: HeirloomGroup; costs: number[]; levels: string[] }
/** How the Legacy page sorts them: a better start, something in every run, or only for show. */
export type HeirloomGroup = 'start' | 'run' | 'show';
export const HEIRLOOMS: HeirloomDef[] = [
  { id: 'satchel', name: 'A good bag', group: 'start', costs: [8, 14, 22, 32],
    levels: ['Start every run with a Satchel. You carry 4% more.', 'Start with a Backpack, and carry 8% more.', 'Start with a Pack Frame, and carry 12% more.', 'Start with a Handcart as well, and carry 16% more.'] },
  { id: 'extraBed', name: 'A family plot', group: 'start', costs: [8, 14, 22, 32],
    levels: ['The Farm has one more plot, on top of the ones you can dig.', 'Two more plots.', 'Three more plots.', 'Good soil: every plot gives 2 more at harvest.'] },
  { id: 'freeHire', name: 'A word at the Inn', group: 'start', costs: [8, 14, 22, 32, 45],
    levels: ['Your first hireling of each run waives the fee. Every wage is 4% lower.', 'The first two waive it, and wages are 8% lower.', 'The first three, and 12% lower.', 'The first four, and 16% lower.', 'Every hireling, and 20% lower.'] },
  { id: 'keepHireling', name: 'A loyal hand', group: 'start', costs: [15, 35],
    levels: ['Your best hireling stays with you through each retirement, level and all. They take no wage until your smithy is built, and their work rate is 5 points higher than another hireling\'s.', 'Your two best hirelings stay.'] },
  { id: 'familyMap', name: 'The family map', group: 'start', costs: [10, 25],
    levels: ['Start every run with the valley explored (Kettle Hollow, Greyback Hills, Valley Head), and the Agility that took. Every trip is 4% shorter.', 'The coast too (the Saltreach and Bluewater Isle), and trips are 8% shorter.'] },
  { id: 'inheritance', name: 'An inheritance', group: 'start', costs: [8, 16, 28],
    levels: ['Start every run with 500 crowns, and your purse holds 500 more. Orders pay 3% more.', '2,000 crowns, a purse that holds 2,000 more, and orders pay 6% more.', '6,000 crowns, a purse that holds 6,000 more, and orders pay 9% more.'] },
  // Grows with the run: nothing at the start, most at the end.
  { id: 'masons', name: "Masons' marks", group: 'run', costs: [15, 30, 50],
    levels: ['For every age you finish in a run, your work is 0.5% faster until you retire. Strongroom upgrades take 20% fewer materials.', '1% faster for every age, and 40% fewer materials.', '1.5% faster for every age, and 60% fewer materials.'] },
  { id: 'familyWay', name: 'The family way of working', group: 'run', costs: [10, 16, 24, 32, 42],
    levels: ['Hirelings level up a little faster and their work rate is 1 point higher. Their work gives you 27% of its XP, not 25%.', '2 points higher, and 29% of the XP.', '3 points higher, and 31% of the XP.', '4 points higher, and 33% of the XP.', '5 points higher, and 35% of the XP.'] },
  // The Kittens reset hook (2026-12-06): every upgrade you buy again and again rises a little less in price.
  { id: 'knowhow', name: 'Family know-how', group: 'run', costs: [12, 24, 40],
    levels: ['Anything you upgrade level by level rises in price a little slower: level 20 costs about 14% less.', 'Level 20 costs about 26% less.', 'Level 20 costs about 37% less.'] },
  { id: 'cellars', name: 'Deep cellars', group: 'run', costs: [10, 18, 28, 40],
    levels: ['Every store holds 10% more, and time away counts for 30 minutes longer.', '20% more, and an hour longer.', '30% more, and an hour and a half longer.', '40% more, and two hours longer.'] },
  { id: 'yard', name: 'A bigger yard', group: 'run', costs: [10, 20, 35],
    levels: ['Works run 15% faster, and every store starts 25 bigger.', 'Works run 30% faster, and stores start 50 bigger.', 'Works run 45% faster, and stores start 100 bigger.'] },
  // 15 (was 5): not something a first retirement can easily buy.
  { id: 'strongroom', name: 'The Strongroom deed', group: 'run', costs: [15],
    levels: ['You may build a Strongroom. What it holds when you retire is waiting next time.'] },
  { id: 'name', name: 'A name over the door', group: 'show', costs: [10],
    levels: ['Your forge takes a family name, shown in the header and the log.'] },
  { id: 'statue', name: 'A statue in the square', group: 'show', costs: [25],
    levels: ['The town puts up a statue of you, and remembers every retirement since.'] },
];
/** Deep cellars: +10% to every store a level. */
export const cellarsBonus = (s: GameState): number => 0.1 * heirloomLevel(s, 'cellars');
/** A bigger yard: every store's base size is 25, 50 or 100 bigger. */
export const yardBase = (s: GameState): number => [0, 25, 50, 100][heirloomLevel(s, 'yard')] ?? 100;
/** Family know-how: each level of a repeat upgrade costs KNOWHOW_STEP less a heirloom level, compounding over the track's levels. */
export const KNOWHOW_STEP = 0.0075;
export const priceCut = (s: GameState, n: number): number => (1 - KNOWHOW_STEP * heirloomLevel(s, 'knowhow')) ** n;
/** A cost with Family know-how taken off, for level n + 1 of a repeat upgrade. */
export function cutCost<T extends Partial<Record<ItemId, number>>>(s: GameState, cost: T, n: number): T {
  const m = priceCut(s, n);
  if (m >= 1) return cost;
  return Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.max(1, Math.ceil((v as number) * m))])) as T;
}
/** Crowns with Family know-how taken off. */
export const cutCrowns = (s: GameState, crowns: number, n: number): number => Math.round(crowns * priceCut(s, n));
/** An inheritance: your purse holds this much more (2026-12-15: 6,000 crowns overfilled a new run's purse of 3,000, and a full purse can't take an order's pay). */
export const inheritedPurse = (s: GameState): number => INHERITANCE[heirloomLevel(s, 'inheritance')];
/** The family way of working: two points more of the XP your hirelings' work gives you, a level (2026-12-15). */
export const familyTeaching = (s: GameState): number => 0.02 * heirloomLevel(s, 'familyWay');
/** What each heirloom level adds for the whole run (2026-12-15). `masons` is for every age finished this run. */
export const HEIRLOOM_STEP = { carry: 0.04, wage: 0.04, loyal: 0.05, trips: 0.04, orders: 0.03, masons: 0.005, works: 0.15, crew: 0.01, offline: 1800 };
export const heirloomCarry = (s: GameState): number => HEIRLOOM_STEP.carry * heirloomLevel(s, 'satchel');
export const heirloomWage = (s: GameState): number => 1 - HEIRLOOM_STEP.wage * heirloomLevel(s, 'freeHire');
export const heirloomTrips = (s: GameState): number => HEIRLOOM_STEP.trips * heirloomLevel(s, 'familyMap');
export const heirloomOrders = (s: GameState): number => HEIRLOOM_STEP.orders * heirloomLevel(s, 'inheritance');
/** The family way of working: every hireling's work rate, before the soft cap. */
export const heirloomCrew = (s: GameState): number => HEIRLOOM_STEP.crew * heirloomLevel(s, 'familyWay');
/** Deep cellars: seconds more that time away counts for. */
export const heirloomOffline = (s: GameState): number => HEIRLOOM_STEP.offline * heirloomLevel(s, 'cellars');
export const heirloomWorks = (s: GameState): number => HEIRLOOM_STEP.works * heirloomLevel(s, 'yard');
/** Plots the Farm has on top of the ones Farming levels open. */
export const extraPlots = (s: GameState): number => Math.min(3, heirloomLevel(s, 'extraBed'));
/** Masons' marks: your speed from the ages finished this run (the Masterwork isn't an age). */
export const masonsSpeed = (s: GameState): number => { const lv = heirloomLevel(s, 'masons'); return lv ? HEIRLOOM_STEP.masons * lv * s.trials.filter((x) => x !== 'lastSeam').length : 0; };
/** Masons' marks: Strongroom upgrades take 20% fewer materials a level. */
export const masonsCut = (s: GameState): number => 0.2 * heirloomLevel(s, 'masons');
/** The forge's family name, once bought ("Ashgrove's Forge"), or null. */
export const forgeName = (s: GameState): string | null => (hasHeirloom(s, 'name') && s.legacy.forgeName ? s.legacy.forgeName : null);
/** An heirloom's level (0: not bought). Older saves kept a list of ids, which count as level 1. */
/** The heirloom level you own (for buying and showing). */
export const ownedHeirloomLevel = (s: GameState, id: string): number => s.legacy.heirloomLevels?.[id] ?? (s.legacy.heirlooms.includes(id) ? 1 : 0);
/** The heirloom level in effect this run: none on an A Fresh Start run. */
export const heirloomLevel = (s: GameState, id: string): number => (challengeOn(s, 'noLegacy') ? 0 : ownedHeirloomLevel(s, id));
export const hasHeirloom = (s: GameState, id: string): boolean => heirloomLevel(s, id) > 0;
/** The price of the next level, or null if it's at the top. */
export const heirloomNextCost = (s: GameState, id: string): number | null => HEIRLOOMS.find((h) => h.id === id)!.costs[ownedHeirloomLevel(s, id)] ?? null;
/** A family plot, level 4: good soil, every plot gives 2 more at harvest (2026-12-01; was faster growth). */
export const goodSoil = (s: GameState): number => (heirloomLevel(s, 'extraBed') >= 4 ? 2 : 0);

/** Research tiers set the price of keeping a book for good, tripling each tier: 2, 6, 18, 54 points. */
export const RESEARCH_TIER: Record<string, number> = {
  almanac: 1, whetstones: 1, bellows: 1, ledgers: 2, tideTables: 2, kitchenNotes: 2, herbal: 2,
  surveying: 3, drills: 3, foreman: 3, orderBook: 3, shelving: 4, deepCharts: 4, crates: 3, cooper: 4, framing: 4,
  smelt1: 2, smelt2: 3, smelt3: 4, saw1: 2, saw2: 3, saw3: 4, spin1: 2, spin2: 3, spin3: 4, // craft efficiency (2026-12-06)
  boneBeds: 2, aprons: 2, fangTinctures: 2, warPaint: 3, scaleNets: 3, peltPacks: 4, crystalFurnace: 4, seasonedRange: 4, guardianCogs: 4,
};
/** The Legacy of the Old Smiths (finishing the Orichalcum quest): smelting 5% faster and Smithing XP 5% higher, in every run. */
export const oldSmithsMult = (s: GameState): number => (s.legacy.oldSmiths ? 1.05 : 1);
export const keepBookCost = (id: string): number => 2 * 3 ** ((RESEARCH_TIER[id] ?? 2) - 1);

export function buyHeirloom(s: GameState, id: string): string | null {
  const h = HEIRLOOMS.find((x) => x.id === id)!;
  const lv = ownedHeirloomLevel(s, id);
  const cost = h.costs[lv];
  if (cost === undefined) return 'Top level';
  if (s.legacy.held < cost) return `Needs ${cost} Legacy`;
  s.legacy.held -= cost;
  s.legacy.heirloomLevels = { ...(s.legacy.heirloomLevels ?? {}), [id]: lv + 1 };
  if (!s.legacy.heirlooms.includes(id)) s.legacy.heirlooms.push(id);
  if (heirloomLevel(s, id) > lv) giveStart(s, id, lv, lv + 1);
  log(s, `Heirloom: ${h.name}${h.costs.length > 1 ? ` (level ${lv + 1})` : ''}. ${h.levels[lv]}`);
  return null;
}

/** Keep a book of research for good: it's known at the start of every future run. Costs more for deeper books. */
export function keepBook(s: GameState, id: string): string | null {
  if (s.legacy.keptResearch.includes(id)) return 'Already kept';
  if (!researched(s, id)) return 'Study it first';
  const cost = keepBookCost(id);
  if (s.legacy.held < cost) return `Needs ${cost} Legacy`;
  s.legacy.held -= cost;
  s.legacy.keptResearch.push(id);
  log(s, `You copy ${RESEARCH.find((r) => r.id === id)!.name} into the family library.`);
  return null;
}

// ---------- The Strongroom ----------

export const STRONGROOM_MAX = 10;
/** It starts small (50 items) and grows 1.4x a level, to about 1,000 at level 10. */
export const strongroomCap = (level: number): number => (level <= 0 ? 0 : Math.floor(50 * 1.4 ** (level - 1)));
export const strongroomCost = (n: number, s?: GameState): { crowns: number; items: Partial<Record<ItemId, number>> } => {
  // Each level costs 1.4x the last, as its space grows 1.4x, so every slot costs the same (2026-12-06; the crowns used
  // to double and the parts grow 1.8x, which put level 10 at 5 million crowns). Masons' marks cut the materials.
  const m = (1 - (s ? masonsCut(s) : 0)) * (s ? priceCut(s, n) : 1);
  return {
    crowns: Math.round(10000 * 1.4 ** n * (s ? priceCut(s, n) : 1)),
    items: { bearings: Math.ceil(40 * 1.4 ** n * m), exoticPlanks: Math.ceil(40 * 1.4 ** n * m), firebricks: Math.ceil(60 * 1.4 ** n * m) },
  };
};
export function strongroomLock(s: GameState): string | null {
  if (!hasHeirloom(s, 'strongroom')) return 'Needs the Strongroom deed (Legacy)';
  if (!s.trials.includes('titanium')) return 'Needs the island ferry';
  if (s.strongroom >= STRONGROOM_MAX) return 'Top level';
  return null;
}
export function buildStrongroom(s: GameState): string | null {
  const lock = strongroomLock(s);
  if (lock) return lock;
  const c = strongroomCost(s.strongroom, s);
  if (s.crowns < c.crowns || !canAfford(s, c.items)) return 'Not enough crowns or materials';
  s.crowns -= c.crowns;
  pay(s, c.items);
  s.strongroom += 1;
  log(s, s.strongroom === 1 ? 'The Strongroom is built.' : `The Strongroom is bigger (level ${s.strongroom}).`);
  return null;
}

/** What the Strongroom keeps when you retire: bars and parts first, then raw items, the most valuable first. No gear, tools or crowns. */
export function strongroomKeeps(s: GameState): Partial<Record<ItemId, number>> {
  let room = strongroomCap(s.strongroom);
  const out: Partial<Record<ItemId, number>> = {};
  const isGear = (k: ItemId) => /(Weapon|Body|Shield|Helm)$/.test(k);
  const kind = (k: ItemId) => (ITEMS[k].pool ? 1 : 0); // bars and parts (no pool) before raw items
  const items = (Object.keys(s.bank) as ItemId[])
    .filter((k) => have(s, k) >= 1 && !isGear(k) && ITEMS[k].tab !== 'cooking' && k !== 'doses')
    .sort((a, b) => kind(a) - kind(b) || safeValue(b) - safeValue(a));
  for (const k of items) {
    if (room <= 0) break;
    const n = Math.min(room, Math.floor(have(s, k)));
    out[k] = n;
    room -= n;
  }
  return out;
}
const packDef = (id: string) => PACKS.find((p) => p.id === id)!;
const have = (s: GameState, k: ItemId): number => s.bank[k] ?? 0;
/** Hunting drops and what's made straight from them come last: the Strongroom is for bars and parts (drops have had a value since 2026-12-16). */
const hunted = (k: ItemId): boolean => k === 'leather' || k === 'bonemeal' || ENEMIES.some((e) => e.drop === k);
const safeValue = (k: ItemId): number => { if (hunted(k)) return 0; try { return itemValueSeconds(k); } catch { return 0; } };

// ---------- Retiring ----------

/** Legacy for each age opened, by the metal whose quest opened it: Bronze opens Iron (1), ... Adamantine opens Orichalcum (15). */
export const MASTERWORK_LEGACY = 30;
export const AGE_LEGACY: Record<string, number> = { bronze: 1, iron: 1, steel: 2, titanium: 3, cobalt: 6, mithril: 10, adamantine: 15, orichalcum: 20 };

export function retireLock(s: GameState): string | null {
  // From the Cobalt age (the island ferry built): about when the soft wall in the 40s bites (2026-11-29; was the Iron age).
  if (!s.trials.includes('titanium') && s.legacy.retirements === 0) return 'Build the island ferry first'; // after a first retirement, earlier is fine
  return null;
}

/**
 * What an heirloom hands you at the start of a run, for its levels past `from` up to `to`. Bought during a run, it hands
 * them over there and then (2026-12-15): before, the Legacy from one retirement bought nothing until the next.
 */
const INHERITANCE = [0, 500, 2000, 6000];
function giveStart(s: GameState, id: string, from: number, to: number): void {
  if (to <= from) return;
  if (id === 'satchel') { // a Satchel, Backpack or Pack Frame, and from level 4 a Handcart too
    const bag = (['satchel', 'backpack', 'packFrame', 'packFrame'] as const)[to - 1];
    if (packDef(bag).carry > packDef(s.packId).carry) s.packId = bag;
    if (to >= 4 && from < 4 && !challengeOn(s, 'light')) { s.carts += 1; if (!s.cartHolders.includes('you')) s.cartHolders.push('you'); }
  }
  if (id === 'familyMap') { // the valley (and at level 2 the coast) explored, with the Agility that exploring gives
    const areas = to >= 2 ? [1, 2, 3, 4, 5] : [1, 2, 3];
    const found = areas.flatMap((a) => (DISCOVERIES[a] ?? []).map((d) => ({ a, id: d.id }))).filter((d) => !s.discovered.includes(d.id));
    s.discovered.push(...found.map((d) => d.id));
    for (const d of found) s.agility += EXPLORE.agilityActions * xpPerAction(Math.max(1, d.a));
  }
  // New plots in a Farm that's already built (2026-12-15); one built later comes with them (engine.ts buildBuilding).
  if (id === 'extraBed' && s.buildings.plot) for (let i = Math.min(3, from); i < Math.min(3, to); i++) s.beds.push({ crop: 'potato', plantedAt: null, left: 0 });
  if (id === 'inheritance') s.crowns += INHERITANCE[to] - INHERITANCE[from];
  if (id === 'keepHireling' && !challengeOn(s, 'lone')) { // your best hireling (two at level 2) stays, level and all
    for (const b of (s.legacy.lastCrew ?? []).slice(from, to)) {
      if (s.hirelings.length >= 5) break;
      s.hirelings.push({ ...b, pack: {}, id: s.nextHirelingId++, kept: true });
    }
  }
}

/** Retire: a new run starts, carrying Legacy and everything account-wide. Returns the new game. */
export function retire(s: GameState, now = Date.now()): GameState {
  const pts = retirePoints(s);
  const next = newGame(now);
  // Account-wide: kept through every retirement.
  next.legacy = {
    ...s.legacy,
    held: s.legacy.held + pts.total,
    earned: s.legacy.earned + pts.total,
    retirements: s.legacy.retirements + 1,
    diariesCounted: s.diaries.length,
    achievementsCounted: Math.floor(s.achievements.length / 5),
    masterworkPaid: s.legacy.masterworkPaid || s.trials.includes('lastSeam'),
    star: s.legacy.star && { ...s.legacy.star, home: true }, // the town brings the star home (star.ts)
    runs: [finishedRun(s), ...(s.legacy.runs ?? [])].slice(0, RUNS_KEPT),
  };
  next.achievements = [...s.achievements];
  next.secrets = [...s.secrets];
  next.tipsSeen = [...(s.tipsSeen ?? [])]; next.tipsOff = s.tipsOff; next.notesSeen = s.notesSeen; // tips you've seen stay seen
  queueStat(s, 'retired'); // anonymous stats: the id, the setting and anything not yet sent carry on
  next.statsId = s.statsId; next.statsOff = s.statsOff; next.statsQueue = [...(s.statsQueue ?? [])];
  next.statsSeen = (s.statsSeen ?? []).filter((k) => k.startsWith('a:')); // achievements and the like stay reported
  next.diaries = [...s.diaries];
  next.trophies = [...s.trophies];
  // A challenge run picked for this run (challenges.ts): in force from the start, before heirlooms are handed out.
  next.challenge = s.legacy.nextChallenge && !challengeDef(s.legacy.nextChallenge).shelved ? s.legacy.nextChallenge : undefined; // any retirement can start one (never the very first run)
  next.legacy.nextChallenge = undefined;
  if (next.challenge) noteMilestone(next, `Began ${challengeDef(next.challenge).name} (a challenge run)`);
  next.time = s.time; // the calendar keeps turning
  next.runStart = s.time; // ...and the run log's clock starts again
  next.wageDay = s.wageDay;
  next.lastTick = s.lastTick;
  next.seenEnd = s.seenEnd;
  next.tally = Object.fromEntries(Object.entries(s.tally).filter(([k]) => k.startsWith('secret:') || k.startsWith('secretAt:') || k.startsWith('goblinLetter:')));
  // Heirlooms.
  next.research = [...s.legacy.keptResearch];
  const best = [...s.hirelings].sort((a, b) => (b.workHours ?? 0) - (a.workHours ?? 0)).slice(0, 2);
  next.legacy.lastCrew = best.map((b): Hireling => ({ id: 0, name: b.name, story: b.story, job: null, pack: {}, unpaid: false, workHours: b.workHours, jobHours: b.jobHours }));
  for (const id of ['satchel', 'familyMap', 'inheritance', 'keepHireling']) giveStart(next, id, 0, heirloomLevel(next, id));
  // The Strongroom stands through retirement (the building and its size); only what's inside changes hands.
  next.strongroom = s.strongroom;
  if (s.strongroom > 0) {
    const kept = strongroomKeeps(s);
    for (const [k, v] of Object.entries(kept) as [ItemId, number][]) next.bank[k] = (next.bank[k] ?? 0) + v;
  }
  next.log = [{ at: now, msg: `You hand ${forgeName(next) ?? 'the forge'} to an apprentice and start again. Legacy +${pts.total} (${next.legacy.held} held).` }];
  return next;
}
