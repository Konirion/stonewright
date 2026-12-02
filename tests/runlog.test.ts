// The run log (2026-12-01): milestones in hours played, kept through retirement.
import { expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { catchUp } from '../src/core/town';
import { noteMilestone, runLogText, runSeconds } from '../src/core/runlog';
import { retire } from '../src/core/legacy';

it('notes milestones with hours played and time away, and keeps them through retirement', () => {
  const s = newGame(0);
  s.time = 7200;
  noteMilestone(s, 'Built the smithy');
  expect(s.runLog).toEqual([{ label: 'Built the smithy', t: 7200, off: 0, lv: expect.any(Number) }]);
  // An hour away counts toward the run and toward "away".
  catchUp(s, s.lastTick + 3600 * 1000);
  expect(s.stats.offlineS).toBe(3600);
  expect(runSeconds(s)).toBeCloseTo(10800, 0);
  expect(runLogText(s)).toMatch(/Day 7, year 1 \(6 days in, 0 of them away\).*Built the smithy/); // 7,200 s = 6 days of 20 min
  const next = retire(s, s.lastTick);
  expect(next.legacy.runs?.[0].log[0].label).toBe('Built the smithy');
  expect(next.legacy.runs?.[0].start).toBe(0);
  expect(next.runStart).toBe(s.time);
  expect(runSeconds(next)).toBe(0);
  expect(next.runLog ?? []).toHaveLength(0);
});
