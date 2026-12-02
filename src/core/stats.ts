// Anonymous stats backfill (2026-12-02). The first time a save gets a stats id, everything it has already done is
// queued, so players from before stats existed are counted too:
// - this run's log and past runs' logs, with the hours each was actually reached;
// - quests, projects and outposts done before the run log existed (2026-12-01), and skill levels already reached,
//   with the time unknown (`bf`), so they count towards "how many got here" but not towards average hours.
// No DOM. The queue is sent by ui/stats.ts.
import { PROJECTS, SKILLS, projectRef } from './data';
import { levelFromXp } from './formulas';
import { QUESTS, questDone } from './journal';
import { OUTPOSTS } from './outposts';
import { STAT_LEVELS, statKey } from './runlog';
import type { GameState, RunEntry, StatEvent } from './state';

const hours = (sec: number): number => Math.round(sec / 360) / 10;

export function backfillStats(s: GameState): void {
  if (s.statsOff) return;
  const q: StatEvent[] = [];
  const run = s.legacy.retirements + 1;
  const fromLog = (n: number, log: RunEntry[]) => {
    for (const e of log) q.push({ k: statKey(e.label), run: n, t: hours(e.t), off: hours(e.off), lv: e.lv });
  };
  for (const r of s.legacy.runs ?? []) {
    fromLog(r.n, r.log);
    q.push({ k: 'retired', run: r.n, t: hours(r.t), off: hours(r.off), lv: r.lv });
  }
  fromLog(run, s.runLog ?? []);
  // This run, from before the run log: time unknown.
  const logged = new Set(q.filter((e) => e.run === run).map((e) => e.k));
  const lv = SKILLS.reduce((a, k) => a + levelFromXp(s.xp[k.id]), 0);
  const unknown = (label: string) => { const k = statKey(label); if (!logged.has(k)) { logged.add(k); q.push({ k, run, t: 0, off: 0, lv, bf: 1 }); } };
  for (const qd of QUESTS) if (questDone(s, qd)) unknown(`Finished ${qd.name}`);
  for (const p of PROJECTS) if (s.projects.includes(p.id)) unknown(`Built ${projectRef(p)}`);
  for (const o of OUTPOSTS) if (s.outposts[o.area]) unknown(`Built the ${o.name}`);
  for (const sk of SKILLS) {
    const L = levelFromXp(s.xp[sk.id]);
    for (const T of STAT_LEVELS) if (L >= T) unknown(`lv:${sk.id}:${T}`);
  }
  // Anything queued already (since the id) goes after; the server ignores repeats.
  s.statsQueue = [...q, ...(s.statsQueue ?? [])];
}
