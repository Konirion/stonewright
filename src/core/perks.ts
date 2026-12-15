// Trade perks (2026-12-14, docs/PLAN_CREW_TRADES.md): a small bonus while someone works in a trade. It starts at nothing,
// builds up over a day of work and fades ten times as fast once they leave, so putting someone in a trade for a minute
// gives nothing: who does what is a choice for the long run. Two in one trade don't add up: the longest-serving counts.
import type { TradeId } from './trades';
import type { GameState, Hireling } from './state';

export type PerkId = TradeId | 'trade';
/** Hours of work in a trade for its whole perk, and how many times faster it goes. */
export const PERK_HOURS = 24;
export const PERK_FADE = 10;
/** Each perk when full. The herbalist's is a share of your Haste and Harvest potions; the acolyte's is on what overflow is worth. */
export const PERK_MAX: Record<PerkId, number> = { metal: 0.05, wood: 0.05, food: 0.1, craft: 0.05, herb: 0.5, gather: 0.05, trade: 0.05, magic: 0.5 };

/** The trade a hireling is in, or null (a single job has no perk). */
export const perkJob = (h: Hireling): PerkId | null =>
  h.job?.kind === 'trade' ? 'trade' : h.job?.kind === 'chain' && h.job.chain in PERK_MAX ? h.job.chain as PerkId : null;
/** How much of their trade's perk a hireling has built up, 0 to 1. Nothing while they wait for their wage. */
export const perkBuilt = (h: Hireling): number => (!h.unpaid && h.perk && h.perk.t === perkJob(h) ? Math.min(1, h.perk.h / PERK_HOURS) : 0);
/** A trade's perk right now. */
export function perk(s: GameState, t: PerkId): number {
  let best = 0;
  for (const h of s.hirelings) if (h.perk?.t === t) best = Math.max(best, perkBuilt(h));
  return best * PERK_MAX[t];
}
/** Time passing for one hireling: away from the trade their perk fades. */
export function fadePerk(h: Hireling, dt: number): void {
  if (!h.perk || h.perk.t === perkJob(h)) return;
  h.perk.h -= (dt * PERK_FADE) / 3600;
  if (h.perk.h <= 0) delete h.perk;
}
/** Time at work in a trade. The last trade's perk has to fade first. */
export function growPerk(h: Hireling, dt: number): void {
  const t = perkJob(h);
  if (!t || (h.perk && h.perk.t !== t)) return;
  h.perk ??= { t, h: 0 };
  h.perk.h = Math.min(PERK_HOURS, h.perk.h + dt / 3600);
}
