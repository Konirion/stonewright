import { describe, expect, it } from 'vitest';
import { howToTrain, nextUnlockLevels, timeToLevel, trainingNow } from '../src/core/skillinfo';
import { newGame, serialize } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';

describe('Skill details', () => {
  it('measures what your job trains from a copy of the game, without changing it', () => {
    const s = newGame(0);
    expect(trainingNow(s)).toBeNull(); // idle
    s.job = { kind: 'gather', node: 'stone', phase: 'out', t: 0 };
    const before = serialize(s);
    const t = trainingNow(s)!;
    expect(serialize(s)).toBe(before);
    expect(t.skill).toBe('mining');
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
