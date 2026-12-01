// Paying in installments (2026-12-01): put crowns and materials toward a town project or an outpost as you get them,
// instead of saving everything up at once. What's put in is committed: it leaves the Storehouse, so commissions and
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

/** How much of each thing you could put in right now (what you have, up to what's still needed). */
export function canPutIn(s: GameState, key: string, crowns: number, items: Cost): { crowns: number; items: Cost } {
  const need = stillNeeded(s, key, crowns, items);
  const put: Cost = {};
  for (const [k, v] of Object.entries(need.items) as [ItemId, number][]) {
    const n = Math.min(v, have(s, k));
    if (n > 1e-9) put[k] = n;
  }
  return { crowns: Math.min(need.crowns, Math.max(0, Math.floor(s.crowns))), items: put };
}

/** Put in everything you can toward a build. Returns an error to show, or null. */
export function putIn(s: GameState, key: string, crowns: number, items: Cost): string | null {
  const put = canPutIn(s, key, crowns, items);
  if (put.crowns <= 0 && !Object.keys(put.items).length) return 'Nothing to put in yet';
  const f = fundOf(s, key);
  const next: Fund = { crowns: f.crowns + put.crowns, items: { ...f.items } };
  s.crowns -= put.crowns;
  for (const [k, v] of Object.entries(put.items) as [ItemId, number][]) {
    s.bank[k] = have(s, k) - v;
    next.items[k] = (next.items[k] ?? 0) + v;
  }
  s.funding = { ...(s.funding ?? {}), [key]: next };
  return null;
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
