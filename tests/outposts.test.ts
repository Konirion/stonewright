import { describe, expect, it } from 'vitest';
import { have, setJob, tick, tripFor } from '../src/core/engine';
import { eatRation, expedition, exploreLock } from '../src/core/explore';
import { OUTPOSTS, buildOutpost, outpostLock, outpostStock } from '../src/core/outposts';
import { tripTime, xpForLevel } from '../src/core/formulas';
import { newGame } from '../src/core/state';
import { advance, DAY_S } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';

/** Across the river with the Saltreach found, Construction for its outpost, and the money to build it. */
function saltreach() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.projects.push('bridge');
  s.trials.push('bronze', 'iron', 'steel');
  s.xp.construction = xpForLevel(30);
  s.xp.mining = xpForLevel(30);
  s.tools.pickaxe = { tier: 4, plus: 0 };
  const o = OUTPOSTS.find((x) => x.area === 4)!;
  s.crowns = o.crowns + 1000;
  for (const [k, v] of Object.entries(o.items)) s.bank[k as keyof typeof s.bank] = v;
  return s;
}

describe('Travel', () => {
  it('is quick in the valley and steps up once you leave it', () => {
    expect(tripTime(1)).toBe(20);
    expect(tripTime(3)).toBeCloseTo(33.8, 1);
    expect(tripTime(4)).toBe(88); // 2.6x the valley head
    expect(tripTime(6) / tripTime(5)).toBeCloseTo(1.8, 9);
  });
});

describe('Expeditions', () => {
  it('outside the valley, exploring needs food and eats the plainest first', () => {
    const s = saltreach();
    expect(expedition(s, 3)).toBe(false);
    expect(expedition(s, 4)).toBe(true);
    expect(exploreLock(s, 4)).toMatch(/Bring food/);
    s.bank.berries = 2;
    s.bank.shrimpHash = 5;
    expect(exploreLock(s, 4)).toBeNull();
    expect(eatRation(s)).toBe(true);
    expect(have(s, 'berries')).toBe(1); // berries before dishes
    expect(have(s, 'shrimpHash')).toBe(5);
  });

  it('looking for the crossing, from the valley side, is free', () => {
    const s = newGame(0);
    expect(expedition(s, 4)).toBe(false); // no bridge yet
  });

  it('a stretch eats one, and the job stops when the food runs out', () => {
    const s = saltreach();
    s.bank.berries = 2;
    setJob(s, { kind: 'explore', area: 4, t: 0 });
    tick(s, 3 * 300 + 5);
    expect(have(s, 'berries')).toBe(0);
    expect(s.job).toBeNull();
  });
});

describe('Outposts', () => {
  it('are expensive, need Construction, and then trips there end at the outpost', () => {
    const s = saltreach();
    s.xp.construction = 0;
    expect(outpostLock(s, 4)).toMatch(/Construction 30/);
    s.xp.construction = xpForLevel(30);
    const before = tripFor(s, 4);
    expect(buildOutpost(s, 4)).toBeNull();
    expect(have(s, 'hardPlanks')).toBe(0);
    expect(tripFor(s, 4)).toBeLessThan(before / 2);
    expect(tripFor(s, 4)).toBeCloseTo(tripTime(3), 9);
  });

  it('packs are left at the outpost and a paid crew carries them home', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    s.crowns = 10_000;
    setJob(s, { kind: 'gather', node: 'titaniumOre', phase: 'out', t: 0 });
    tick(s, 600);
    setJob(s, null);
    const waiting = outpostStock(s, 4) + have(s, 'titaniumOre');
    expect(waiting).toBeGreaterThan(0);
    s.job = null;
    advance(s, 3600);
    expect(have(s, 'titaniumOre')).toBeCloseTo(waiting, 6); // all carried home within the hour
    expect(outpostStock(s, 4)).toBe(0);
  });

  it('an unpaid crew stops carrying', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    s.crowns = 0;
    s.outposts[4].stock.titaniumOre = 50;
    advance(s, DAY_S + 60); // a Morning comes and goes with no money for wages
    expect(s.outposts[4].unpaid).toBe(true);
    const left = outpostStock(s, 4);
    advance(s, 3600);
    expect(outpostStock(s, 4)).toBe(left);
  });
});
