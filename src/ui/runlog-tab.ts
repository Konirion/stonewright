// The Run log tab (2026-12-01): this run's milestones in hours played, then past runs. A Copy button puts it on the
// clipboard as plain text, to paste somewhere (for balance checks against the design doc's targets).
import { runOffline, runSeconds } from '../core/runlog';
import type { RunEntry } from '../core/state';
import { btn, section } from './helpers';
import { gi } from './icons';
import { state } from './store';

const h = (sec: number): string => `${(sec / 3600).toFixed(1)} h`;

/** Something to show: a milestone this run, or a past run. */
export const runLogKnown = (): boolean => !!state.runLog?.length || !!state.legacy.runs?.length;

const rows = (log: RunEntry[]): string => log.map((e) => `<div class="row slim"><div><div class="name">${e.label}</div>
  <div class="meta">${h(e.t)} in${e.off >= 360 ? ` (${h(e.off)} of it away)` : ''} · total level ${e.lv}</div></div></div>`).join('');

export function renderRunLog(): string {
  const now = runSeconds(state);
  const head = `<div class="board-head"><span>${gi('book')} Run ${state.legacy.retirements + 1} · ${h(now)} played${runOffline(state) >= 360 ? ` (${h(runOffline(state))} away)` : ''}</span>${btn('copyrunlog', 'Copy')}</div>
    <p class="hint">When each age, project and outpost landed in this run, in hours since the run began.</p>`;
  const mine = state.runLog?.length ? rows(state.runLog) : '<p class="empty">Nothing yet this run.</p>';
  const past = (state.legacy.runs ?? []).map((r) => section(`run-${r.n}`, `Run ${r.n} · ${h(r.t)} · total level ${r.lv}`, rows(r.log) || '<p class="empty">No milestones logged.</p>', false)).join('');
  return head + mine + (past ? `<div class="section-label">Past runs</div>${past}` : '');
}
