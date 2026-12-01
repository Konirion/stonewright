import { describe, expect, it } from 'vitest';
import { agilityLevel, gatherTime, nodeById, setJob, shortcutChance, stepDuration, tick } from '../src/core/engine';
import { tripTime, xpPerAction, xpForLevel } from '../src/core/formulas';
import { newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

describe('Agility and shortcuts', () => {
  it('shortcut chance is about 0.5% per Agility level (50% at 99), and a shortcut halves the leg', () => {
    const s = newGame(0);
    expect(shortcutChance(s)).toBeCloseTo(0.5 / 99, 9);
    s.agility = 1e9;
    expect(agilityLevel(s)).toBe(99);
    expect(shortcutChance(s)).toBeCloseTo(0.5, 9);
    const leg = { kind: 'gather' as const, node: 'stone', phase: 'out' as const, t: 0 };
    expect(stepDuration(s, { ...leg, short: true })).toBeCloseTo(stepDuration(s, { ...leg, short: false }) / 2, 9);
  });

  it('each trip you walk gives 5 actions of Agility XP at the area tier', () => {
    const s = newGame(0);
    s.job = { kind: 'gather', node: 'stone', phase: 'back', t: 0, then: null, short: false };
    s.pack.stone = 10;
    tick(s, tripTime(1) / 2 + 0.01);
    expect(s.agility).toBeCloseTo(5 * xpPerAction(1), 9);
  });

  it('on average, Agility 99 cuts walking by about a quarter (the doc: −25%)', () => {
    const s = newGame(0);
    s.agility = xpForLevel(99);
    s.storehouse.ore = 40;
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    const trips = 2000;
    const fill = 10 * gatherTime(s, nodeById('stone'));
    // Keep room at home, so every trip is a real haul (a full Storehouse would switch you to dropping as you go).
    for (let i = 0; i < 100; i++) { s.bank.stone = 0; tick(s, (trips / 100) * (fill + tripTime(1) * 0.755)); }
    const done = s.stats.trips;
    const walked = trips * (fill + tripTime(1) * 0.755) - done * fill;
    const perTrip = walked / done;
    expect(perTrip / tripTime(1)).toBeGreaterThan(0.71);
    expect(perTrip / tripTime(1)).toBeLessThan(0.8);
    expect(s.stats.shortcuts).toBeGreaterThan(done * 0.8);
  });
});

describe('A nearly full Storehouse', () => {
  it('you fill it first, then drop as you go, and head home again once half a pack fits', async () => {
    const { newGame } = await import('../src/core/state');
    const { setJob, tick, itemCap, packCapacity, have } = await import('../src/core/engine');
    const s = newGame(0);
    const cap = itemCap(s, 'stone')!;
    const carry = packCapacity(s);
    s.bank.stone = cap - Math.floor(carry * 0.3); // room for less than half a pack
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tick(s, 600);
    expect(have(s, 'stone')).toBe(cap); // filled up, not left short
    expect(s.pack.stone ?? 0).toBeGreaterThan(0); // what didn't fit stayed in the pack, not on the ground
    expect(s.lostToCap).toBe(0);
    expect(s.job?.kind === 'gather' && s.job.dropping).toBe(true);
    s.bank.stone = cap - carry; // a hireling used a pack's worth
    tick(s, 600);
    expect(have(s, 'stone')).toBe(cap);
  });
});
