// The run log (2026-12-01): when each age, project and outpost lands in a run, by the in-game calendar (a day is 20
// minutes, so 3 days make an hour), so real play can be checked against the design doc's targets (Tiers: about 150,
// 300 and 600 hours for Mithril, Adamantine and Orichalcum). Past runs are kept through retirement. No DOM.
import { SKILLS } from './data';
import { levelFromXp } from './formulas';
import { GameState, RunEntry } from './state';
import { DAY_S, calendar } from './town';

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
export function finishedRun(s: GameState): { n: number; start: number; t: number; off: number; lv: number; log: RunEntry[] } {
  return { n: s.legacy.retirements + 1, start: s.runStart ?? 0, t: Math.round(runSeconds(s)), off: Math.round(runOffline(s)), lv: totalLevel(s), log: s.runLog ?? [] };
}

/** A calendar date: "Day 157, year 1". */
export const dateAt = (time: number): string => { const c = calendar(time); return `Day ${c.day}, year ${c.year}`; };
/** Whole in-game days in a span of seconds. */
export const daysIn = (sec: number): number => Math.floor(sec / DAY_S);

/** The log as plain text, to copy and paste: this run, then past runs. */
export function runLogText(s: GameState): string {
  const lines = (start: number, log: RunEntry[]) => log.map((e) => `  ${dateAt(start + e.t)} (${daysIn(e.t)} days in, ${daysIn(e.off)} of them away) · total level ${e.lv} · ${e.label}`);
  const start = s.runStart ?? 0;
  const out = [`Stonewright run log`, `This run (run ${s.legacy.retirements + 1}): began ${dateAt(start)}, now ${dateAt(s.time)} (${daysIn(runSeconds(s))} days, ${daysIn(runOffline(s))} away), total level ${totalLevel(s)}`, ...lines(start, s.runLog ?? [])];
  for (const r of s.legacy.runs ?? []) out.push(`Run ${r.n}: began ${dateAt(r.start ?? 0)}, ${daysIn(r.t)} days (${daysIn(r.off)} away), total level ${r.lv}`, ...lines(r.start ?? 0, r.log));
  return out.join('\n');
}
