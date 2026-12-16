// How long a Make has left (2026-12-15), yours or a hireling's: worked out from a copy of the game (core/skillinfo.ts
// makeEtaSteps), again every minute or when a Make starts or ends, and counted down in between.
import { makeEtaSteps } from '../core/skillinfo';
import { hrs } from './helpers';
import { lookahead } from './lookahead';
import { state } from './store';

const WARN = (t: string): string => `<span class="short">${t}</span>`;
// A long one is slower to look ahead for, and changes less: every five minutes.
const etas = lookahead(makeEtaSteps, (last) => ([...last.values()].some((x) => x.s === null) ? 300_000 : 60_000));
/** "Done in about 12 min", or what will stop it first. Empty when nothing is being made, or it isn't worked out yet. `who`: a hireling's id, or you. */
export function makeEta(who: number | 'you' = 'you'): string {
  const name = (g: { id?: number; act?: string } | undefined) => String(g ? g.act ?? g.id : '');
  if (who === 'you' ? !state.order : !state.hirelings.find((h) => h.id === who)?.make) return '';
  const work = new Map<number | 'you', string>([['you', name(state.order)], ...state.hirelings.map((h) => [h.id, `${name(h.make)}${h.unpaid ? 'u' : ''}`] as const)]);
  const got = etas(who, work);
  if (!got) return '';
  const e = got.value;
  if (e.s === null) return 'Over 12 h left';
  const left = hrs(Math.max(60, e.s - got.agoS));
  return e.end === 'late' ? WARN("Won't be done in time") : e.end === 'short' ? WARN(`Runs short in about ${left}`) : `Done in about ${left}`;
}
