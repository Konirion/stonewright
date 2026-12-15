// How long a Make has left (2026-12-15), yours or a hireling's: worked out from a copy of the game (core/skillinfo.ts
// makeEtas), again every minute or when a Make starts or ends, and counted down in between.
import { makeEtas, type MakeEta } from '../core/skillinfo';
import { hrs } from './helpers';
import { state } from './store';

const WARN = (t: string): string => `<span class="short">${t}</span>`;
let cache = { key: '', at: 0, map: new Map<number | 'you', MakeEta>() };
/** "Done in about 12 min", or what will stop it first. Empty when nothing is being made. `who`: a hireling's id, or you. */
export function makeEta(who: number | 'you' = 'you'): string {
  const make = (g: { id?: number; act?: string } | undefined) => (g ? g.act ?? g.id : '');
  const key = [make(state.order), ...state.hirelings.map((h) => `${h.id}=${make(h.make)}${h.unpaid ? 'u' : ''}`)].join('|');
  if (who === 'you' ? !state.order : !state.hirelings.find((h) => h.id === who)?.make) return '';
  const now = performance.now();
  // A long one is slower to look ahead for, and changes less: every five minutes.
  const long = [...cache.map.values()].some((x) => x.s === null);
  if (key !== cache.key || now - cache.at > (long ? 300_000 : 60_000)) cache = { key, at: now, map: makeEtas(state) };
  const e = cache.map.get(who);
  if (!e) return '';
  if (e.s === null) return 'Over 12 h left';
  const left = hrs(Math.max(60, e.s - (now - cache.at) / 1000));
  return e.end === 'late' ? WARN("Won't be done in time") : e.end === 'short' ? WARN(`Runs short in about ${left}`) : `Done in about ${left}`;
}
