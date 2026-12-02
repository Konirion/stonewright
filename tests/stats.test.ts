// Anonymous stats (2026-12-02): milestones queue in the save, and the queue and id survive retirement.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { addXp } from '../src/core/engine';
import { noteMilestone, statKey } from '../src/core/runlog';
import { retire } from '../src/core/legacy';
import { xpForLevel } from '../src/core/formulas';

describe('Anonymous stats', () => {
  it('turns run log labels into keys', () => {
    expect(statKey('Built the river bridge')).toBe('built-the-river-bridge');
    expect(statKey('Finished The Iron Age')).toBe('finished-the-iron-age');
    expect(statKey('Began A quiet life (a challenge run)')).toBe('began-a-quiet-life-a-challenge-run');
  });

  it('queues run log milestones and skill levels, once each', () => {
    const s = newGame(0);
    noteMilestone(s, 'Built the river bridge');
    addXp(s, 'mining', xpForLevel(11));
    addXp(s, 'mining', 5);
    const keys = s.statsQueue!.map((e) => e.k);
    expect(keys).toContain('built-the-river-bridge');
    expect(keys).toContain('lv:mining:10');
    expect(keys.filter((k) => k === 'lv:mining:10')).toHaveLength(1);
    expect(s.statsQueue!.every((e) => e.run === 1)).toBe(true);
  });

  it('queues nothing when sharing is off', () => {
    const s = newGame(0);
    s.statsOff = true;
    noteMilestone(s, 'Built the river bridge');
    expect(s.statsQueue ?? []).toHaveLength(0);
  });

  it('keeps the id, the setting and the queue through retirement', () => {
    const s = newGame(0);
    s.statsId = '00000000-0000-4000-8000-000000000000';
    s.projects.push('ferry');
    noteMilestone(s, 'Built the island ferry');
    const next = retire(s);
    expect(next.statsId).toBe(s.statsId);
    expect(next.statsQueue!.map((e) => e.k)).toEqual(expect.arrayContaining(['built-the-island-ferry', 'retired']));
  });
});

describe('Stats backfill', () => {
  it('queues what an existing save has done: logged ones with their hours, older ones marked unknown', async () => {
    const { backfillStats } = await import('../src/core/stats');
    const s = newGame(0);
    s.trials.push('bronze');                       // a quest finished before the run log
    s.runLog = [{ label: 'Built the river bridge', t: 3600 * 80, off: 3600 * 14, lv: 300 }];
    s.xp.mining = xpForLevel(31);
    s.legacy.runs = [{ n: 1, start: 0, t: 3600 * 500, off: 0, lv: 900, log: [{ label: 'Built the island ferry', t: 3600 * 490, off: 0, lv: 880 }] }];
    s.legacy.retirements = 1;
    backfillStats(s);
    const q = s.statsQueue!;
    const bridge = q.find((e) => e.k === 'built-the-river-bridge')!;
    expect(bridge).toMatchObject({ run: 2, t: 80, off: 14 });
    expect(bridge.bf).toBeUndefined();
    expect(q.find((e) => e.k === 'built-the-island-ferry')).toMatchObject({ run: 1, t: 490 });
    expect(q.find((e) => e.k === 'retired')).toMatchObject({ run: 1, t: 500 });
    expect(q.filter((e) => e.k.startsWith('finished-') && e.bf === 1).length).toBe(1);
    expect(q.filter((e) => e.k.startsWith('lv:mining:')).map((e) => e.k)).toEqual(['lv:mining:10', 'lv:mining:20', 'lv:mining:30']);
  });
});
