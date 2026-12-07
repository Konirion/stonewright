// Paying in installments (2026-12-01 to 2026-12-06): crowns and materials put toward a town project or an outpost.
// Since 2026-12-06 every build is paid all at once; this keeps the old saves' records readable and refunds them. What's put in is committed: it leaves the Storehouse, so commissions and
// other builds can't use it. Building pays only what's left. No DOM.
import { PROJECTS, type Cost, type ItemId } from './data';
import { OUTPOSTS } from './outposts';
const OUTPOSTS_REF = () => OUTPOSTS; // read lazily: outposts.ts imports this file too
import { have } from './engine';
import type { GameState } from './state';

export interface Fund { crowns: number; items: Partial<Record<ItemId, number>> }
/** Keys: 'proj:<project id>' or 'outpost:<area>'. */
export const projectKey = (id: string): string => `proj:${id}`;
export const outpostKey = (area: number): string => `outpost:${area}`;

export const fundOf = (s: GameState, key: string): Fund => s.funding?.[key] ?? { crowns: 0, items: {} };

/** What a build still needs after what's been put in. */
export function stillNeeded(s: GameState, key: string, crowns: number, items: Cost): { crowns: number; items: Cost } {
  const f = fundOf(s, key);
  const left: Cost = {};
  for (const [k, v] of Object.entries(items) as [ItemId, number][]) {
    const n = v - (f.items[k] ?? 0);
    if (n > 1e-9) left[k] = n;
  }
  return { crowns: Math.max(0, crowns - f.crowns), items: left };
}

/**
 * Paying bit by bit is gone (2026-12-06): every build is paid all at once, so the Storehouse limits big builds the
 * Kittens way. The board already leaves alone what the current age project needs (town.ts refreshBoard), which was
 * the other reason to put things in early. Old saves get what they'd put in back (refundFunding).
 */
export function refundFunding(s: GameState): boolean {
  const all = Object.values(s.funding ?? {});
  if (!all.length) return false;
  for (const f of all) {
    s.crowns += f.crowns;
    for (const [k, v] of Object.entries(f.items) as [ItemId, number][]) s.bank[k] = have(s, k) + v;
  }
  s.funding = {};
  return true;
}

/** The build is done: forget what was put in. */
export function clearFund(s: GameState, key: string): void {
  if (!s.funding?.[key]) return;
  const { [key]: _done, ...rest } = s.funding;
  s.funding = rest;
}

/** Items still needed by any build you've started paying into (commissions leave these alone). */
export function savingFor(s: GameState): Set<ItemId> {
  const out = new Set<ItemId>();
  for (const [key, f] of Object.entries(s.funding ?? {})) {
    const def = key.startsWith('proj:') ? PROJECTS.find((p) => `proj:${p.id}` === key) : OUTPOSTS_REF().find((o) => `outpost:${o.area}` === key);
    if (!def) continue;
    for (const [k, v] of Object.entries(def.items) as [ItemId, number][]) if ((f.items[k] ?? 0) + 1e-9 < v) out.add(k);
  }
  return out;
}
