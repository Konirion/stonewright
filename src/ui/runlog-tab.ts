// The Run log tab (2026-12-01): this run's milestones in hours played, then past runs. A Copy button puts it on the
// clipboard as plain text, to paste somewhere (for balance checks against the design doc's targets).
import { dateAt, daysIn, runSeconds } from '../core/runlog';
import type { RunEntry } from '../core/state';
import { btn, section } from './helpers';
import { gi } from './icons';
import { state } from './store';


/** Something to show: a milestone this run, or a past run. */
export const runLogKnown = (): boolean => !!state.runLog?.length || !!state.legacy.runs?.length;

// By the calendar (2026-12-01): the date each milestone landed, and the day of the run it was.
const rows = (start: number, log: RunEntry[]): string => log.map((e) => `<div class="row slim"><div><div class="name">${e.label}</div>
  <div class="meta">${dateAt(start + e.t)} · day ${daysIn(e.t) + 1} of the run · total level ${e.lv}</div></div></div>`).join('');

export function renderRunLog(): string {
  const start = state.runStart ?? 0;
  const head = `<div class="board-head"><span>${gi('book')} Run ${state.legacy.retirements + 1} · began ${dateAt(start)} · day ${daysIn(runSeconds(state)) + 1}</span>${btn('copyrunlog', 'Copy')}</div>
    <p class="hint">The date each age, project and outpost landed in this run.</p>`;
  const mine = state.runLog?.length ? rows(start, state.runLog) : '<p class="empty">Nothing yet this run.</p>';
  const past = (state.legacy.runs ?? []).map((r) => section(`run-${r.n}`, `Run ${r.n} · ${daysIn(r.t)} days · total level ${r.lv}`, rows(r.start ?? 0, r.log) || '<p class="empty">No milestones logged.</p>', false)).join('');
  return head + mine + (past ? `<div class="section-label">Past runs</div>${past}` : '');
}
