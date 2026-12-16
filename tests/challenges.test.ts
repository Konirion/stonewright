// Challenge runs (2026-12-01): picked at retirement, one rule for the run, a project to finish it, a reward for good.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { retire, legacyBonus, heirloomLevel, ownedHeirloomLevel } from '../src/core/legacy';
import { cartLock, packCapacity, speedFor, hirelingCarry } from '../src/core/engine';
import { hireLock } from '../src/core/hirelings';
import { fightLock } from '../src/core/combat';
import { outpostAt } from '../src/core/outposts';
import { checkChallenge, deliver, giveUpChallenge, projectLock, DAY_S } from '../src/core/town';
import { researchAmount, rollMorning, eventOn } from '../src/core/journal';
import { CHALLENGES, OPEN_CHALLENGES } from '../src/core/challenges';

describe('Challenge runs', () => {
  it('ten of them (with the two ironman modes), each finished by a project', () => {
    expect(CHALLENGES).toHaveLength(10);
    for (const c of CHALLENGES) expect(['highPass', 'ferry', 'ashRoad', 'bridge']).toContain(c.goal);
  });

  it('the one you pick at retirement (the first one too) starts with the next run', () => {
    const s = newGame(0);
    expect(s.challenge).toBeUndefined(); // never the very first run
    s.legacy.nextChallenge = 'lone';
    const next = retire(s, 0);
    expect(next.challenge).toBe('lone');
    expect(next.legacy.nextChallenge).toBeUndefined();
    next.applicant = { name: 'Mara Holt', story: 'used to quarry', slot: 0 } as never;
    expect(hireLock(next)).toMatch(/One Pair of Hands/);
  });

  it('only three can be picked while the rest are shelved, and a finished one keeps its reward', () => {
    expect(OPEN_CHALLENGES.map((c) => c.id)).toEqual(['lone', 'noLegacy', 'ironman']);
    const s = newGame(0);
    s.legacy.nextChallenge = 'light';
    s.legacy.challengesDone = ['hardcore'];
    const next = retire(s, 0);
    expect(next.challenge).toBeUndefined();
    expect(next.legacy.challengesDone).toEqual(['hardcore']);
  });

  it('their rules hold', () => {
    const s = newGame(0);
    s.challenge = 'light';
    s.packId = 'packFrame';
    s.strength = 1e9;
    expect(packCapacity(s)).toBe(20);
    expect(hirelingCarry(s)).toBe(20);
    expect(cartLock(s)).toMatch(/On Foot/);
    s.outposts = { 4: { stock: {} } } as never;
    expect(outpostAt(s, 4)).toBe(false);
    s.challenge = 'noLegacy';
    s.legacy.held = 50;
    s.legacy.heirloomLevels = { inheritance: 2 };
    expect(legacyBonus(s)).toBe(0);
    expect(heirloomLevel(s, 'inheritance')).toBe(0);
    expect(ownedHeirloomLevel(s, 'inheritance')).toBe(2);
    s.challenge = 'peaceful';
    expect(fightLock(s, 1)).toMatch(/Quiet Life/);
    s.challenge = 'oldWays';
    s.research = ['almanac'];
    expect(researchAmount(s, 'speed')).toBe(0);
    expect(projectLock(s, 'quarrySteps')).toMatch(/By Hand and Habit/);
    s.challenge = 'winter';
    s.event = null;
    rollMorning(s, () => 0.99);
    expect(eventOn(s, 'storm')).toBe(true);
    s.challenge = 'purses';
    s.legacy.heirloomLevels = {}; // an inheritance pays a little more for orders
    s.board.list = [{ id: 1, item: 'planks', qty: 1, reward: 100, until: 99 }];
    s.bank = { planks: 1 };
    s.crowns = 0;
    deliver(s, 1);
    expect(s.crowns).toBe(50);
  });

  it('building the goal finishes it: the reward is kept and the rule lifts', () => {
    const s = newGame(0);
    s.challenge = 'lone';
    const before = speedFor(s, 'mining');
    checkChallenge(s, 'highPass');
    expect(s.challenge).toBeUndefined();
    expect(s.legacy.challengesDone).toEqual(['lone']);
    expect(speedFor(s, 'mining')).toBeCloseTo(before * 1.03, 6);
  });

  it('against the clock: too late earns nothing; giving up lifts the rule', () => {
    const s = newGame(0);
    s.challenge = 'clock';
    s.time = 300 * DAY_S;
    checkChallenge(s, 'ferry');
    expect(s.legacy.challengesDone ?? []).toEqual([]);
    s.challenge = 'peaceful';
    giveUpChallenge(s);
    expect(s.challenge).toBeUndefined();
  });
});

describe('Ironman modes', () => {
  it('ironman is the lone smith and no help from the past together', async () => {
    const { challengeOn } = await import('../src/core/challenges');
    const s = newGame(0);
    s.challenge = 'ironman';
    expect(challengeOn(s, 'lone')).toBe(true);
    expect(challengeOn(s, 'noLegacy')).toBe(true);
    expect(challengeOn(s, 'hardcore')).toBe(false);
  });

  it('hardcore halves the stores and caps time away at an hour; finishing it counts for Ironman too', async () => {
    const { itemCap } = await import('../src/core/engine');
    const { offlineLimit } = await import('../src/core/town');
    const s = newGame(0);
    const cap = itemCap(s, 'stone')!;
    s.challenge = 'hardcore';
    expect(itemCap(s, 'stone')).toBe(Math.floor(cap * 0.5));
    expect(offlineLimit(s)).toBe(3600);
    checkChallenge(s, 'ashRoad');
    expect(s.legacy.challengesDone).toEqual(['hardcore', 'ironman']); // counts for both
    expect(itemCap(s, 'stone')).toBe(Math.floor(cap * 1.1)); // Ironman's reward
  });
});
