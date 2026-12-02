// Purchases, unlocks and the daily snapshot (2026-12-02).
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { scanStats, statSnapshot, statsHave } from '../src/core/stats';
import { retire } from '../src/core/legacy';

describe('Stats scan', () => {
  it('reports a purchase once, with the time it was seen', () => {
    const s = newGame(0);
    scanStats(s); // a new game: nothing backfilled
    expect(s.statsQueue!.every((e) => !e.bf)).toBe(true);
    s.statsQueue = [];
    s.buildings.furnace = true;
    s.time = 3600 * 5;
    scanStats(s);
    expect(s.statsQueue).toEqual([expect.objectContaining({ k: 'bld:furnace', run: 1, t: 5 })]);
    scanStats(s);
    expect(s.statsQueue).toHaveLength(1);
  });

  it('marks everything as backfilled on a save that was already under way', () => {
    const s = newGame(0);
    s.stats.trips = 50;
    s.buildings.furnace = true;
    s.achievements.push('firstTrip');
    scanStats(s);
    expect(s.statsQueue!.length).toBeGreaterThan(1);
    expect(s.statsQueue!.every((e) => e.bf === 1)).toBe(true);
    expect(s.statsQueue!.find((e) => e.k === 'a:ach:firsttrip')!.run).toBe(0);
  });

  it('keeps account-wide unlocks reported through retirement, and reports the rest again', () => {
    const s = newGame(0);
    s.stats.trips = 50;
    s.buildings.furnace = true;
    s.achievements.push('firstTrip');
    s.projects.push('ferry');
    scanStats(s);
    const next = retire(s);
    next.statsQueue = [];
    next.buildings.furnace = true;
    scanStats(next);
    const keys = next.statsQueue!.map((e) => e.k);
    expect(keys).toContain('bld:furnace');
    expect(keys).not.toContain('a:ach:firsttrip');
  });

  it('keys fit the server\'s pattern', () => {
    const s = newGame(0);
    s.legacy.heirlooms.push('oldBellows');
    for (const k of statsHave(s)) expect(k).toMatch(/^[a-z0-9:-]{1,80}$/);
  });

  it('snapshots plain numbers', () => {
    const s = newGame(0);
    s.stats.jobS = { mining: 7200, idle: 360 };
    s.stats.lostByPool = { ore: 1234.4 };
    const snap = statSnapshot(s);
    expect(snap.job).toEqual({ mining: 2, idle: 0.1 });
    expect(snap.lost).toBe(1234);
    expect(JSON.stringify(snap).length).toBeLessThan(4000);
  });
});
