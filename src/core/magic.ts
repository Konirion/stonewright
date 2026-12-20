// Rites, enchanting and the overflow altar. Spells are in spells.ts. No DOM. (Split out of engine.ts, 2026-12-16.)
import { ENCHANT_ITEMS, EnchantTarget, ITEMS, ItemId, PEARL_ENCHANT_MULT, PoolId, RITES, RITE_BASE, RITE_COST, RITE_COST_STEP, RITE_STREAK, RITE_STREAK_DAYS, RITE_TOP, type RiteId, SCALE_ENCHANT_MULT } from './data';
import { enchantMissing, have, level, log } from './engine';
import { rungForLevel } from './formulas';
import { SECRET_EFFECT, hasSecret } from './journal';
import { findCrop, nodeOf } from './lookup';
import { spareOf } from './makes';
import { GameState } from './state';

// ---------- Rites ----------

/** What a rite gives at your Magic level: 3% to 5%. */
const riteTimes = (id: RiteId): number => RITES.find((x) => x.id === id)!.times ?? 1;
export const riteSize = (s: GameState, id: RiteId): number => riteTimes(id) * (RITE_BASE + ((RITE_TOP - RITE_BASE) * (level(s, 'magic') - 1)) / 98);
/** What the rite you hold has grown by, from the mornings you've paid for it. */
export const riteStreak = (s: GameState): number => (s.rite ? riteTimes(s.rite) : 1) * RITE_STREAK * Math.min(RITE_STREAK_DAYS, s.riteDays ?? 0);
/** The rite's effect while it's held and paid for. */
export const riteEffect = (s: GameState, id: RiteId): number => (s.rite === id && s.riteOk ? riteSize(s, id) + riteStreak(s) : 0);
/** Crowns a day: more with each age after the Sanctum's. */
export const riteCost = (s: GameState): number => Math.round(RITE_COST * RITE_COST_STEP ** Math.max(0, s.trials.length - 3));
export function riteLock(s: GameState, id: RiteId): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  const m = RITES.find((x) => x.id === id)!.magic;
  return level(s, 'magic') < m ? `Needs Magic ${m}` : null;
}
/** Hold a rite, paying for today, or stop with null. */
export function setRite(s: GameState, id: RiteId | null): string | null {
  if (id === null) { s.rite = undefined; s.riteOk = undefined; s.riteDays = undefined; return null; }
  const lock = riteLock(s, id);
  if (lock) return lock;
  if (s.rite === id && s.riteOk) return null;
  if (s.crowns < riteCost(s)) return `Needs ${riteCost(s)} crowns`;
  s.crowns -= riteCost(s);
  if (s.rite !== id) s.riteDays = 0;
  s.rite = id;
  s.riteOk = true;
  return null;
}
/** Each morning, after the wages: pay for the day, or go without until a morning you can. */
export function payRite(s: GameState): void {
  if (!s.rite) return;
  const ok = s.crowns >= riteCost(s);
  if (ok) { s.crowns -= riteCost(s); s.riteDays = Math.min(RITE_STREAK_DAYS, (s.riteDays ?? 0) + 1); }
  else if (s.riteOk) log(s, `Not enough crowns for the ${RITES.find((x) => x.id === s.rite)!.name} today.`);
  s.riteOk = ok;
}

// ---------- Magic ----------

/** Raw items of a pool at a tier (their gathering rung), with how many you have. */
/** A raw item's tier: the rung of the node or crop it comes from (0 if neither). */
export const rawRung = (item: ItemId): number => nodeOf(item)?.rung ?? findCrop(item)?.rung ?? 0;

export function rawOfTier(s: GameState, pool: PoolId, tier: number): { item: ItemId; have: number }[] {
  return (Object.keys(ITEMS) as ItemId[])
    .filter((k) => ITEMS[k].pool === pool && rawRung(k) === tier)
    .map((k) => ({ item: k, have: spareOf(s, k) }));
}

/** The highest tier your Magic level lets you spend: one per 10 levels. */
export const magicTier = (s: GameState): number => rungForLevel(level(s, 'magic'));

export function enchantLock(s: GameState, target: EnchantTarget, pool: PoolId, tier: number): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  if (tier > magicTier(s)) return `Tier ${tier} needs Magic ${(tier - 1) * 10}`;
  const missing = enchantMissing(s, target);
  if (missing) return missing;
  const total = rawOfTier(s, pool, tier).reduce((a, x) => a + x.have, 0);
  if (total < ENCHANT_ITEMS) return `Needs ${ENCHANT_ITEMS} of these to spend`;
  return null;
}

/** What the next enchant sets in, if anything: a moonpearl first, then a lurker scale. One at a time. */
export const enchantExtra = (s: GameState, scale: boolean, pearl: boolean): 'moonpearl' | 'lurkerScale' | null =>
  pearl && have(s, 'moonpearl') >= 1 ? 'moonpearl' : scale && have(s, 'lurkerScale') >= 1 ? 'lurkerScale' : null;

/** Enchantment points from one enchant by hand. */
export const enchantGain = (s: GameState, tier: number, scale: boolean, pearl = false): number =>
  1.2 ** (tier - 1) * (enchantExtra(s, scale, pearl) === 'moonpearl' ? PEARL_ENCHANT_MULT : enchantExtra(s, scale, pearl) ? SCALE_ENCHANT_MULT : 1) * (hasSecret(s, 'mistLights') ? SECRET_EFFECT.enchant : 1);

/** Spend 20 items of the tier, from whichever you have most of. */
export function spendForEnchant(s: GameState, pool: PoolId, tier: number): void {
  let left = ENCHANT_ITEMS;
  for (const x of rawOfTier(s, pool, tier).sort((a, b) => b.have - a.have)) {
    const take = Math.min(left, Math.floor(x.have));
    s.bank[x.item] = have(s, x.item) - take;
    left -= take;
    if (left <= 0) break;
  }
}
