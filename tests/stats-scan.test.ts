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

describe('What\'s in the way (2026-12-02)', () => {
  it('lists the quest\'s unfinished steps and what its age project still needs', async () => {
    const { blockers } = await import('../src/core/stats');
    const s = newGame(0);
    const lines = blockers(s);
    expect(lines[0]).toBe('Quest: First Forge');
    expect(lines.some((l) => /^Build a Furnace and an Anvil/.test(l))).toBe(true);
    expect(lines.some((l) => /^the smithy short: .*bronze bars/.test(l))).toBe(true);
    expect(lines.length).toBeLessThanOrEqual(10);
  });

  it('names each level short for the project', async () => {
    const { blockers } = await import('../src/core/stats');
    const s = newGame(0);
    s.trials.push('bronze'); // on to Down the Vein: the blast furnace needs Smithing 18 and Construction 10
    const lines = blockers(s);
    expect(lines[0]).toBe('Quest: Down the Vein');
    expect(lines.some((l) => /the blast furnace: Smithing 1 of 18, Construction 1 of 10/.test(l))).toBe(true);
  });

  it('snapshots crew time and missed commissions', () => {
    const s = newGame(0);
    s.stats.crewWorkS = 7200; s.stats.crewRestS = 3600; s.stats.missed = 4; s.stats.commissions = 9;
    const snap = statSnapshot(s);
    expect(snap).toMatchObject({ crewWorkH: 2, crewRestH: 1, missed: 4, delivered: 9 });
  });
});

describe('Commissions during time away (2026-12-02)', () => {
  it('run at half speed: a short break keeps the board, a long one still turns it over', async () => {
    const { catchUp, refreshIndex, COMMISSION_POSTINGS } = await import('../src/core/town');
    const short = newGame(0);
    short.board.unlocked = true; short.made = ['planks']; short.lastTick = 0;
    catchUp(short, 20 * 60 * 1000); // 20 minutes away: two postings, at half speed one
    expect(short.stats.missed ?? 0).toBe(0);
    const long = newGame(0);
    long.board.unlocked = true; long.made = ['planks']; long.lastTick = 0;
    catchUp(long, 4 * 3600 * 1000); // four hours away: orders still come down, just more slowly
    expect(long.stats.missed ?? 0).toBeGreaterThan(0);
    expect(long.board.list.length).toBeGreaterThan(0);
    const now = refreshIndex(long.time + 1e-6);
    for (const c of long.board.list) expect((c.until ?? 0) - now).toBeGreaterThanOrEqual(2); // at least 10 minutes from your return
    expect(COMMISSION_POSTINGS[0]).toBe(2);
  });
});
