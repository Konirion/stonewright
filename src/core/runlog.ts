// The run log (2026-12-01): when each age, project and outpost lands in a run, in hours played, so real play can
// be checked against the design doc's targets (Tiers: about 150, 300 and 600 hours for Mithril, Adamantine and
// Orichalcum). Past runs are kept through retirement. No DOM.
import { SKILLS } from './data';
import { levelFromXp } from './formulas';
import { GameState, RunEntry } from './state';

/** Seconds into this run (the calendar keeps turning through retirement, so a run starts at `runStart`). */
export const runSeconds = (s: GameState): number => s.time - (s.runStart ?? 0);
/** Seconds of this run that were offline catch-up. */
export const runOffline = (s: GameState): number => s.stats.offlineS ?? 0;
const totalLevel = (s: GameState): number => SKILLS.reduce((a, k) => a + levelFromXp(s.xp[k.id]), 0);

/** Note a milestone in this run's log. */
export function noteMilestone(s: GameState, label: string): void {
  (s.runLog ??= []).push({ label, t: Math.round(runSeconds(s)), off: Math.round(runOffline(s)), lv: totalLevel(s) });
}

/** How many past runs are kept. */
export const RUNS_KEPT = 10;

/** At retirement: this run's log, for the account's list of past runs (newest first). */
export function finishedRun(s: GameState): { n: number; t: number; off: number; lv: number; log: RunEntry[] } {
  return { n: s.legacy.retirements + 1, t: Math.round(runSeconds(s)), off: Math.round(runOffline(s)), lv: totalLevel(s), log: s.runLog ?? [] };
}

const h = (sec: number): string => `${(sec / 3600).toFixed(1)} h`;

/** The log as plain text, to copy and paste: this run, then past runs. */
export function runLogText(s: GameState): string {
  const lines = (log: RunEntry[]) => log.map((e) => `  ${h(e.t)} (${h(e.off)} away) · total level ${e.lv} · ${e.label}`);
  const out = [`Stonewright run log`, `This run (run ${s.legacy.retirements + 1}): ${h(runSeconds(s))} so far (${h(runOffline(s))} away), total level ${totalLevel(s)}`, ...lines(s.runLog ?? [])];
  for (const r of s.legacy.runs ?? []) out.push(`Run ${r.n}: ${h(r.t)} (${h(r.off)} away), total level ${r.lv}`, ...lines(r.log));
  return out.join('\n');
}
