// Retirement and Legacy (design doc: Ascension, draft 2). No DOM.
// You hand the forge to an apprentice and start again. Legacy points you HOLD speed up every run; points you SPEND
// buy heirlooms (a better start), which lowers the bonus. Masteries, diaries, secrets and achievements are kept.
import { ITEMS, ItemId, SKILLS, SkillId } from './data';
import { GameState, Hireling, newGame } from './state';
import { RESEARCH, researched } from './journal';
import { canAfford, hint, log, pay } from './engine';
import { levelFromXp } from './formulas';
import { itemValueSeconds } from './town';

// ---------- Legacy points ----------

/** Points for a retirement: √(XP earned this run / 5,000) + 2 per age cleared + new diaries + 1 per 5 new achievements. */
export function retirePoints(s: GameState): { total: number; xp: number; ages: number; diaries: number; achievements: number } {
  const runXp = SKILLS.reduce((a, k) => a + s.xp[k.id], 0);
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
export const legacyBonus = (s: GameState): number => LEGACY_PER_ROOT.speed * Math.sqrt(s.legacy.held);
export const legacyStorage = (s: GameState): number => LEGACY_PER_ROOT.storage * Math.sqrt(s.legacy.held);
export const legacyXp = (s: GameState): number => LEGACY_PER_ROOT.xp * Math.sqrt(s.legacy.held);
/** ...and adds 10 minutes of offline time per 10 points held. */
export const legacyOffline = (s: GameState): number => Math.floor(s.legacy.held / 10) * 600;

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

export interface HeirloomDef { id: string; name: string; desc: string; cost: number }
export const HEIRLOOMS: HeirloomDef[] = [
  { id: 'satchel', name: 'A good satchel', desc: 'Start every run with a Satchel.', cost: 2 },
  { id: 'extraBed', name: 'A family plot', desc: 'The Farm comes with one more plot.', cost: 2 },
  { id: 'freeHire', name: 'A word at the Inn', desc: 'Your first hireling of each run waives the fee.', cost: 3 },
  { id: 'keepHireling', name: 'A loyal hand', desc: 'Your best hireling stays with you through each retirement, level and all.', cost: 8 },
  { id: 'strongroom', name: 'The Strongroom deed', desc: 'You may build a Strongroom. What it holds when you retire is waiting next time.', cost: 5 },
];
export const hasHeirloom = (s: GameState, id: string): boolean => s.legacy.heirlooms.includes(id);

/** Research tiers set the price of keeping a book for good, tripling each tier: 2, 6, 18, 54 points. */
export const RESEARCH_TIER: Record<string, number> = {
  almanac: 1, whetstones: 1, bellows: 1, ledgers: 2, tideTables: 2, kitchenNotes: 2, herbal: 2,
  surveying: 3, drills: 3, foreman: 3, shelving: 4, deepCharts: 4,
  boneBeds: 2, aprons: 2, fangTinctures: 2, warPaint: 3, scaleNets: 3, peltPacks: 4, crystalFurnace: 4, seasonedRange: 4, guardianCogs: 4,
};
/** The Legacy of the Old Smiths (finishing the Orichalcum quest): smelting 5% faster and Smithing XP 5% higher, in every run. */
export const oldSmithsMult = (s: GameState): number => (s.legacy.oldSmiths ? 1.05 : 1);
export const keepBookCost = (id: string): number => 2 * 3 ** ((RESEARCH_TIER[id] ?? 2) - 1);

export function buyHeirloom(s: GameState, id: string): string | null {
  const h = HEIRLOOMS.find((x) => x.id === id)!;
  if (hasHeirloom(s, id)) return 'Already yours';
  if (s.legacy.held < h.cost) return `Needs ${h.cost} Legacy`;
  s.legacy.held -= h.cost;
  s.legacy.heirlooms.push(id);
  log(s, `Heirloom: ${h.name}.`);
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
export const strongroomCost = (n: number): { crowns: number; items: Partial<Record<ItemId, number>> } => ({
  // Expensive on purpose: each level doubles the crowns and costs 1.8x the parts and planks.
  crowns: Math.round(10000 * 2 ** n),
  items: { bearings: Math.ceil(40 * 1.8 ** n), exoticPlanks: Math.ceil(40 * 1.8 ** n), firebricks: Math.ceil(60 * 1.5 ** n) },
});
export function strongroomLock(s: GameState): string | null {
  if (!hasHeirloom(s, 'strongroom')) return 'Needs the Strongroom deed (Legacy)';
  if (!s.trials.includes('titanium')) return 'Needs the island ferry';
  if (s.strongroom >= STRONGROOM_MAX) return 'As big as it gets';
  return null;
}
export function buildStrongroom(s: GameState): string | null {
  const lock = strongroomLock(s);
  if (lock) return lock;
  const c = strongroomCost(s.strongroom);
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
const have = (s: GameState, k: ItemId): number => s.bank[k] ?? 0;
const safeValue = (k: ItemId): number => { try { return itemValueSeconds(k); } catch { return 0; } };

// ---------- Retiring ----------

/** Legacy for each age opened, by the metal whose quest opened it: Bronze opens Iron (1), ... Adamantine opens Orichalcum (15). */
export const MASTERWORK_LEGACY = 30;
export const AGE_LEGACY: Record<string, number> = { bronze: 1, iron: 1, steel: 2, titanium: 3, cobalt: 6, mithril: 10, adamantine: 15, orichalcum: 20 };

export function retireLock(s: GameState): string | null {
  // From the Cobalt age (the island ferry built): about when the soft wall in the 40s bites (2026-11-29; was the Iron age).
  if (!s.trials.includes('titanium') && s.legacy.retirements === 0) return 'Build the island ferry first'; // after a first retirement, earlier is fine
  return null;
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
  };
  next.achievements = [...s.achievements];
  next.secrets = [...s.secrets];
  next.diaries = [...s.diaries];
  next.trophies = [...s.trophies];
  next.time = s.time; // the calendar keeps turning
  next.wageDay = s.wageDay;
  next.lastTick = s.lastTick;
  next.seenEnd = s.seenEnd;
  next.tally = Object.fromEntries(Object.entries(s.tally).filter(([k]) => k.startsWith('secret:')));
  // Heirlooms.
  next.research = [...s.legacy.keptResearch];
  if (hasHeirloom(next, 'satchel')) next.packId = 'satchel';
  if (hasHeirloom(next, 'keepHireling') && s.hirelings.length) {
    const best = [...s.hirelings].sort((a, b) => (b.workHours ?? 0) - (a.workHours ?? 0))[0];
    const kept: Hireling = { id: 1, name: best.name, story: best.story, job: null, pack: {}, unpaid: false, workHours: best.workHours, jobHours: best.jobHours };
    next.hirelings = [kept];
    next.nextHirelingId = 2;
  }
  // The Strongroom stands through retirement (the building and its size); only what's inside changes hands.
  next.strongroom = s.strongroom;
  if (s.strongroom > 0) {
    const kept = strongroomKeeps(s);
    for (const [k, v] of Object.entries(kept) as [ItemId, number][]) next.bank[k] = (next.bank[k] ?? 0) + v;
  }
  next.log = [{ at: now, msg: `You hand the forge to an apprentice and start again. Legacy +${pts.total} (${next.legacy.held} held).` }];
  return next;
}
