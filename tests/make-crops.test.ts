// Assign for things that take crops (2026-12-16): plant what's short, do your own job while it grows, then finish.
import { describe, expect, it } from 'vitest';
import { goalLock, have, setBedCrop, setJob, startCrewGoal, startGoal, stopOrder } from '../src/core/engine';
import { cropNeeds, cropPlans } from '../src/core/makecrops';
import { deserialize, newGame, serialize, type GameState } from '../src/core/state';
import { advance } from '../src/core/town';
import type { ItemId } from '../src/core/data';

/** Three potato plots, plenty of nails and planks: the Farm's next level only lacks 30 potatoes. */
function farm(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true, plot: true, bench: true };
  s.beds = [0, 1, 2].map(() => ({ crop: 'flax' as ItemId, plantedAt: null, left: 0 }));
  s.storehouse = { ...s.storehouse, ore: 8, wood: 8, farm: 8 } as GameState['storehouse'];
  s.xp.farming = 100_000; s.xp.construction = 100_000; s.xp.crafting = 100_000;
  s.tools.hoe.tier = 3;
  s.discovered.push('bronzeOre', 'ironOre'); // Greyback Hills, where wheat grows
  return s;
}
const NEED = { potato: 30, stone: 1 };
const run = (s: GameState, sec: number, step = 10, until: () => boolean = () => false) => { for (let t = 0; t < sec && !until(); t += step) advance(s, step); };
const start = (s: GameState, need = NEED as Record<string, number>, plots?: number) => startGoal(s, 'blvl:plot', 'the Farm', need, undefined, plots);

describe('a Make that needs crops', () => {
  it('finds the crops behind what it is made from', () => {
    const s = farm();
    expect(cropNeeds(s, { cord: 12 }, false)).toEqual({ flax: 24 });
    s.bank.cord = 4; s.bank.flax = 5;
    expect(cropNeeds(s, { cord: 12 }, false)).toEqual({ flax: 11 });
  });

  it('borrows only the plots it needs, works on your own job while it grows, then puts the plots back', () => {
    const s = farm();
    setJob(s, { kind: 'gather', node: 'softwood', phase: 'out', t: 0 });
    expect(goalLock(s, NEED)).toBeNull();
    expect(start(s)).toBeNull();
    run(s, 1800, 10, () => !!s.order?.wait);
    expect(s.order?.wait).toBe('potato');
    expect(have(s, 'stone')).toBeGreaterThanOrEqual(1); // the rest came first
    expect(s.beds.filter((b) => b.crop === 'potato')).toHaveLength(1); // one plot gives 36
    run(s, 300);
    expect(s.job?.kind === 'gather' && s.job.node).toBe('softwood');
    run(s, 3 * 3600, 10, () => !s.order);
    expect(s.order).toBeUndefined();
    run(s, 300);
    expect(s.job?.kind === 'gather' && s.job.node).toBe('softwood');
    expect(s.beds.every((b) => b.crop === 'flax' || b.next === 'flax')).toBe(true);
    expect(s.beds.some((b) => b.lent)).toBe(false);
  });

  it('never pulls up what is growing, and takes the plot due soonest', () => {
    const s = farm();
    s.farmTime = 7000;
    s.beds.forEach((b, i) => { b.plantedAt = i * 1000; b.left = 12; });
    start(s);
    advance(s, 1);
    expect(s.beds.map((b) => b.crop)).toEqual(['flax', 'flax', 'flax']);
    expect(s.beds.map((b) => b.next)).toEqual(['potato', undefined, undefined]);
  });

  it('keeps to the number of plots picked, and takes longer', () => {
    const s = farm(), need = { potato: 100 };
    const all = cropPlans(s, need, false)[0], one = cropPlans(s, need, false, undefined, undefined, 1)[0];
    expect(all.plots).toBe(3);
    expect(one.plots).toBe(1);
    expect(one.s).toBeGreaterThan(all.s * 2.5);
    start(s, need, 1);
    run(s, 120);
    expect(s.beds.filter((b) => b.lent)).toHaveLength(1);
  });

  it('gives the plots back when it is stopped, and keeps the job you are on', () => {
    const s = farm();
    start(s);
    run(s, 1800, 10, () => !!s.order?.wait);
    setJob(s, { kind: 'gather', node: 'softwood', phase: 'out', t: 0 });
    expect(s.order).toBeDefined(); // picking a job while it waits leaves it waiting
    setBedCrop(s, s.beds.findIndex((b) => b.lent), 'wheat');
    stopOrder(s);
    advance(s, 1);
    expect(s.job?.kind).toBe('gather');
    expect(s.beds.some((b) => b.lent)).toBe(false);
    expect(s.beds.find((b) => b.crop === 'potato')?.next).toBe('wheat');
  });

  it('says what is in the way: no Farm, or no free plot', () => {
    const s = farm();
    s.beds.forEach((b) => { b.owner = 7; });
    expect(goalLock(s, NEED)).toMatch(/No free plot for potatoes/);
    s.buildings.plot = false;
    expect(goalLock(s, NEED)).toMatch(/Needs the Farm/);
  });
});

describe("a hireling's Make that needs crops", () => {
  const crew = () => {
    const s = farm();
    s.crowns = 1e5; s.inn = 1;
    s.hirelings = [1, 2].map((id) => ({ id, name: `P${id} X`, job: { kind: 'gather', node: 'softwood', phase: 'out', t: 0 }, pack: {} })) as unknown as GameState['hirelings'];
    return s;
  };
  const give = (s: GameState, id: number) => startCrewGoal(s, id, { act: 'blvl:plot', label: 'the Farm', need: NEED });

  it('uses their own plots and unassigned ones, never another hireling\'s', () => {
    const s = crew();
    s.beds[0].owner = 2; s.beds[1].owner = 2; s.beds[2].owner = 1;
    expect(give(s, 1)).toBeNull();
    run(s, 900);
    expect(s.beds[2].lent?.crop).toBe('potato');
    expect(s.beds[0].lent ?? s.beds[1].lent).toBeUndefined();
    const t = crew();
    t.beds.forEach((b) => { b.owner = 2; });
    expect(give(t, 1)).toMatch(/No free plot/);
  });

  it('does their own job while it grows, and finishes, through a save', () => {
    let s = crew();
    expect(give(s, 1)).toBeNull();
    run(s, 4 * 3600, 10, () => !!s.hirelings[0].make?.wait);
    expect(s.hirelings[0].make?.wait).toBe('potato');
    s = deserialize(serialize(s))!;
    run(s, 600);
    expect(s.hirelings[0].job?.kind).toBe('gather');
    expect(s.hirelings[0].make?.wait).toBe('potato');
    run(s, 8 * 3600, 30, () => !s.hirelings[0].make);
    expect(s.hirelings[0].make).toBeUndefined();
    advance(s, 1);
    expect(s.beds.some((b) => b.lent)).toBe(false);
  });
});
