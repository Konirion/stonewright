// Every balance formula lives here. Section names refer to docs/ADVENTURESCAPE_DESIGN.md.
// No DOM, no state: pure functions so tests can check them against sim/sim2.py.

/** Tiers: one rung every 10 levels. */
export const RUNG_LEVELS = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90] as const;
/** The level cap: 99, like RuneScape (changed 2026-12-01 from 100). XP keeps counting past it. */
export const MAX_LEVEL = 99;

/** The curve up to LATE_FROM, and what an action's XP is set by at every tier: 150 × 1.075^(L−1). */
const baseCost = (L: number): number => 150 * 1.075 ** (L - 1);
/**
 * The last levels (2026-12-19): from 80 on, each level takes 12% more XP than the one before, not 7.5%, so 99 takes 3.5
 * million instead of 2.4. With LATE_XP below, simulated players finish with two to four skills at 99 (it was about six),
 * and can get most others there in 40 to 100 hours during the last area. What an action teaches isn't changed by this.
 */
export const LATE_FROM = 80;
export const LATE_GROWTH = 1.12;
/**
 * Past LATE_FROM, what each skill's work teaches (engine.ts addXp). The slowest to train teach twice as much, or a 99 took
 * hundreds of hours. Woodcutting and Fishing teach half, or they reach 99 on the wood and fish the game asks for anyway.
 * Metals have their own (star.ts LATE_METAL_XP).
 */
export const LATE_XP: Partial<Record<string, number>> = { woodcutting: 0.5, fishing: 0.5, cooking: 2, farming: 2, herblore: 2 };
/** The same for enchanting you do yourself. The altar and spells teach Magic by themselves, so they don't get it. */
export const LATE_ENCHANT_XP = 2;
/** Levels and XP: levelCost(L), the XP to go from L to L+1. */
export const levelCost = (L: number): number => (L <= LATE_FROM ? baseCost(L) : baseCost(LATE_FROM) * LATE_GROWTH ** (L - LATE_FROM));

/** Total XP needed to reach `level` from level 1. */
export function xpForLevel(level: number): number {
  let s = 0;
  for (let L = 1; L < level; L++) s += levelCost(L);
  return s;
}

const XP_TABLE: number[] = Array.from({ length: MAX_LEVEL + 1 }, (_, l) => (l < 1 ? 0 : xpForLevel(l)));

export function levelFromXp(xp: number): number {
  // A binary search over the table (2026-12-06, for speed; it walked up from level 1 every time).
  let lo = 1, hi = MAX_LEVEL;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (xp >= XP_TABLE[mid]) lo = mid; else hi = mid - 1; }
  return lo;
}

/** XP from a save made before the last levels took more: the same level, and as far through it (state.ts). */
export function toLateCurve(xp: number): number {
  let lv = 1, at = 0;
  while (lv < MAX_LEVEL && xp >= at + baseCost(lv)) at += baseCost(lv++);
  return lv < LATE_FROM ? xp : lv >= MAX_LEVEL ? Math.max(xp, XP_TABLE[MAX_LEVEL]) : XP_TABLE[lv] + ((xp - at) / baseCost(lv)) * levelCost(lv);
}

/** Progress (0..1) through the current level. */
export function levelProgress(xp: number): number {
  const lv = levelFromXp(xp);
  if (lv >= MAX_LEVEL) return 1;
  return (xp - XP_TABLE[lv]) / (XP_TABLE[lv + 1] - XP_TABLE[lv]);
}

export function rungForLevel(L: number): number {
  let t = 1;
  RUNG_LEVELS.forEach((l, i) => { if (L >= l) t = i + 1; });
  return t;
}

/** Levels and XP: xpPerAction(tier) = levelCost(tierUnlockLevel) / 80. */
export const xpPerAction = (rung: number): number => baseCost(RUNG_LEVELS[rung - 1]) / 80;

/** Action time per item = base × 1.2^(tier−1). */
export const actionTime = (base: number, rung: number): number => base * 1.2 ** (rung - 1);

export const BASE_ACTION = { gather: 6, cooking: 10, smithing: 12, herblore: 12, construction: 12, crafting: 15 } as const;

/**
 * Speeds (Levels and XP, 2026-12-14): a spot or dish can be quicker or slower than its tier (time) and give more or less
 * XP an action (xpMult). Both default to 1. Ores for the metals keep 1, because the ages are paced on them.
 */
export const gatherBaseTime = (n: { rung: number; time?: number }): number => actionTime(BASE_ACTION.gather, n.rung) * (n.time ?? 1);
export const cookBaseTime = (d: { level: number; time?: number }): number => actionTime(BASE_ACTION.cooking, rungForLevel(d.level)) * (d.time ?? 1);
/** XP for one action on a gathering spot, or one action's worth on a crop. */
export const gatherXp = (n: { rung: number; xpMult?: number }): number => xpPerAction(n.rung) * (n.xpMult ?? 1);
/** Enchanting gives half as much again as the plain curve: each action uses up 20 raw items. */
export const MAGIC_XP_MULT = 1.5;
/**
 * Magic and enchanting (2026-12-15: 209 enchants, about 40 minutes, gave +22% of the pickaxe's +25% at Magic 7). Your
 * Magic level sets how much of a target's cap you can reach: a fifth at level 1, rising evenly to all of it at 99.
 */
export const enchantReach = (magic: number): number => 0.2 + (0.8 * (Math.min(magic, MAX_LEVEL) - 1)) / (MAX_LEVEL - 1);
/** How much of that limit E enchantment points give (0.99^E until 2026-12-15, so half as fast now). */
export const enchantShare = (E: number): number => 1 - 0.995 ** E;

/**
 * Early levels (Levels and XP: early boost): skill XP is doubled at level 1, fading evenly to normal at level 20,
 * so the opening goes quicker without touching the long game. Hidden from the player.
 */
export const EARLY_BOOST_UNTIL = 20;
export const earlyXpBoost = (level: number): number => (level >= EARLY_BOOST_UNTIL ? 1 : 1 + (EARLY_BOOST_UNTIL - level) / (EARLY_BOOST_UNTIL - 1));

/** Each skill level gives gather yield, +25% at 99 (changed 2026-12-01 from 0.25% a level, +25% at 100). */
export const yieldBonus = (level: number): number => (0.25 * level) / MAX_LEVEL;

/** Gathering, hauling and travel: round-trip time in seconds. */
/** The valley (areas 1 to 3) is on foot and close; from the river crossing on, trips jump and then grow fast. */
export const VALLEY_AREAS = 3;
export const tripTime = (rung: number): number =>
  rung <= VALLEY_AREAS ? 20 * 1.3 ** (rung - 1) : 88 * 1.8 ** (rung - VALLEY_AREAS - 1);

/** Steady-state hauling efficiency for a pack at an area. */
export function haulEfficiency(capacity: number, rung: number, secondsPerItem = actionTime(BASE_ACTION.gather, rung)): number {
  const fill = capacity * secondsPerItem;
  return fill / (fill + tripTime(rung));
}

/** Tiers: ore and fuel per bar. Fuel is charcoal for rungs 1 and 2 and coal from rung 3 (Steel) on. */
// Ore per bar (Tiers, rounded 2026-11-30 to easy numbers, each within 4% of 2.5x a tier from Steel).
const ORE_PER_BAR: Record<number, number> = { 1: 1, 2: 2, 3: 5, 4: 12, 5: 30, 6: 75, 7: 200, 8: 200, 9: 1200, 10: 1200 };
export const orePerBar = (t: number): number => ORE_PER_BAR[t];
export const coalPerBar = (t: number): number => Math.ceil(t / 2) * 2 ** (t - 1);
/** Smithing recipes, Smelting: one action makes 1 / 2^(rung−1) of a bar. */
export const smeltSlicesPerBar = (t: number): number => 2 ** (t - 1);
export const smeltActionTime = (t: number): number => actionTime(BASE_ACTION.smithing, t);

/** Storage and offline: cap(n) = 200 × 1.09^n per raw item. */
export const storageCap = (n: number): number => Math.floor(200 * 1.09 ** n);
export const OFFLINE_LIMIT_S = 4 * 3600;

/** Camps, tools: toolPower(t, n). Tier 0 is the Worn starter tool (review item 1). */
export function toolPower(t: number, n: number): number {
  if (t === 0) return 0.8;
  return 1.15 ** (t - 1) * (1 + TOOL_STEP * n);
}

/**
 * Tool levels (Tools, 2026-12-10; was an open +n to +40 at about 2.75% each, partly lost on each new metal). Like
 * Tackle: four levels per metal, 32 in all, each 3% faster. Level L is paid in the parts of metal floor(L / 4) at
 * toolUpgradeCost(rung, L), so its price never changes, and a new tool keeps its levels. A tool only takes the levels
 * of its own metal and those below.
 */
export const TOOL_PER_METAL = 4;
export const TOOL_STEP = 0.03;

/** upgradeCost(n) = ceil(40 × 1.2^n ÷ 2^(t−1) × perBar ÷ 10) signature parts of tier t (review #11). The perBar factor
 *  (added 2026-11-30, when parts per bar began to fall by tier) keeps each upgrade's bar and ore cost where it was. */
export const toolUpgradeCost = (t: number, n: number, perBar = 10): number => Math.ceil(((40 * 1.2 ** n) / 2 ** (t - 1)) * (perBar / 10));

/** Camps: Workbench gives +1.5% action speed per level. Returns the speed multiplier. */
export const workbenchSpeed = (n: number): number => 1 + 0.015 * n;
export const TOOL_MAX_PLUS = 8 * TOOL_PER_METAL; // eight metals

/**
 * Tackle (Tools, added 2026-11-30): one upgrade track for every fishing tool. Four levels per metal (two until 2026-12-10), each paid in
 * that metal's part on the pickaxe's level cost curve (level L costs as a +L upgrade would), so level 5 is always iron.
 * Each level makes every fishing tool 3% faster, the same as a pickaxe or axe level.
 */
export const TACKLE_PER_METAL = 4;
export const TACKLE_STEP = 0.03;
export const tackleMult = (level: number): number => 1 + TACKLE_STEP * level;

/** Farming: growthHours(t) = 2 × 1.25^(t−1). */
export const growthHours = (t: number): number => 2 * 1.25 ** (t - 1);

/** Fishing: food per fish is 1.0 up to rung 2, then 0.8 per rung (a shark needs about 5 fish per serving). */
export const foodPerFish = (rung: number): number => (rung <= 2 ? 1 : 0.8 ** (rung - 2));

/** Cooking: burn = clamp(0.5 − 0.012 × (cookingLevel − dishLevel), 0.01, 0.5). */
/** Cooking XP is 1.4× the level curve's (2026-12-04: players found Cooking slow next to the other skills). */
export const COOK_XP_MULT = 1.4; // 1.2 until 2026-12-15: a level still took about twice as long as a Smithing one
/** A burnt dish gives half the XP (2026-12-15; it was a tenth, so a dish at its own level paid little over half). */
export const BURNT_XP = 0.5;
/** XP for one cook of a dish (a burnt one gives BURNT_XP of it): levelCost(dish level) / 80, × the dish's own bonus, × COOK_XP_MULT. */
export const cookXp = (dishLevel: number, xpMult = 1): number => (levelCost(dishLevel) / 80) * xpMult * COOK_XP_MULT;

/** Levels above a dish at which it stops burning (2026-12-04; it used to fall 1.2 points a level to a 1% floor at +41). */
export const NO_BURN_LEVELS = 20;
/** How much of a dish's starting burn chance is left at your level: all of it at the dish's level, none 20 above. */
export const burnLeft = (cookingLevel: number, dishLevel: number): number =>
  Math.min(1, Math.max(0, 1 - (cookingLevel - dishLevel) / NO_BURN_LEVELS));
/** A kitchen dish's burn chance: 50% at its level, falling in a straight line to none 20 levels above it. */
export const burnChance = (cookingLevel: number, dishLevel: number): number => 0.5 * burnLeft(cookingLevel, dishLevel);

/** Cooking: heal = 4 × 1.2^(fishRung−1) + 2 × 1.2^(cropRung−1). */
// Food heals a whole number of HP (2026-11-29): the formula, rounded up, so a better dish never heals less than a plainer one.
export const healFor = (fishRung: number, cropRung: number): number => Math.ceil(4 * 1.2 ** (fishRung - 1) + 2 * 1.2 ** (cropRung - 1) - 1e-9);
/** Grilled fish (the Firepit): the fish part alone, so 4 for shrimp against 6 for a hash. */
export const healGrilled = (fishRung: number): number => Math.ceil(4 * 1.2 ** (fishRung - 1) - 1e-9);
/** The Firepit starts 15 points higher than a kitchen (up to FIREPIT_BURN_CAP), and also stops burning 20 levels above. Its XP is the same as a kitchen dish's. */
export const FIREPIT_BURN = 0.15;
export const FIREPIT_BURN_CAP = 0.6;

