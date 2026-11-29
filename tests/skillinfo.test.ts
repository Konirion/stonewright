import { describe, expect, it } from 'vitest';
import { howToTrain, nextUnlockLevels, timeToLevel, trainingNow } from '../src/core/skillinfo';
import { newGame, serialize } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';

describe('Skill details', () => {
  it('measures what your job trains from a copy of the game, without changing it', () => {
    const s = newGame(0);
    expect(trainingNow(s).skill).toBeNull(); // idle
    s.job = { kind: 'gather', node: 'stone', phase: 'out', t: 0 };
    const before = serialize(s);
    const t = trainingNow(s);
    expect(serialize(s)).toBe(before);
    expect(t.skill).toBe('mining');
    expect(t.rates.strength).toBeGreaterThan(0); // gathering trains Strength too
    expect(t.rates.agility).toBeGreaterThan(0); // and trips train Agility
    expect(t.perHour).toBeGreaterThan(300);
    const sec = timeToLevel(s, 'mining', t.perHour);
    expect(sec).toBeCloseTo((xpForLevel(2) / t.perHour) * 3600, 6);
  });

  it('lists ways to train a skill, best first, and only the levels of what comes next', () => {
    const s = newGame(0);
    const how = howToTrain(s, 'mining');
    expect(how.length).toBeGreaterThan(0);
    expect(how.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < how.length; i++) expect(how[i - 1].perHour).toBeGreaterThanOrEqual(how[i].perHour);
    const next = nextUnlockLevels(s, 'mining');
    expect(next.length).toBe(2);
    expect(next[0]).toBeGreaterThan(1);
    expect(next[1]).toBeGreaterThan(next[0]);
  });
});

describe('Hireling output', () => {
  it('counts what one hireling brings in an hour, and nothing while idle', async () => {
    const { hirelingOutput } = await import('../src/core/skillinfo');
    const s = newGame(0);
    s.hirelings.push({ id: 1, name: 'Mara Holt', story: 'used to quarry', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {}, unpaid: false });
    s.hirelings.push({ id: 2, name: 'Bren Ash', story: 'fished the river', job: null, pack: {}, unpaid: false });
    s.job = { kind: 'gather', node: 'clay', phase: 'out', t: 0 }; // your own work doesn't count toward theirs
    const before = serialize(s);
    const out = hirelingOutput(s, 1);
    expect(serialize(s)).toBe(before);
    expect(out[0].item).toBe('clay');
    expect(out[0].perHour).toBeGreaterThan(20);
    expect(out[0].perHour).toBeLessThan(150); // a fifth of your speed, minus walking
    expect(hirelingOutput(s, 2)).toEqual([]);
  });
});

describe('Your job picker', () => {
  it('lists what you can do now by skill, with XP rates, without changing the game', async () => {
    const { playerJobs } = await import('../src/core/skillinfo');
    const s = newGame(0);
    const before = serialize(s);
    const jobs = playerJobs(s);
    expect(serialize(s)).toBe(before);
    expect(jobs.some((j) => j.id === 'gather:stone' && j.group === 'Mining' && j.perHour > 0)).toBe(true);
    expect(jobs.some((j) => j.group === 'Explore')).toBe(true);
    expect(jobs.some((j) => j.id.startsWith('craft:'))).toBe(false); // no Furnace yet
  });
});
