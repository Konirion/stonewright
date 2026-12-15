// Make for a board order (2026-12-14): gather and make what's short, hand the order in, then go back to your old job.
import { describe, expect, it } from 'vitest';
import { have, makeLock, setJob, startOrder, tick } from '../src/core/engine';
import { newGame, type GameState } from '../src/core/state';
import { deliverAll } from '../src/core/town';

function smithy(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true };
  s.discovered.push('bronzeOre');
  s.board.unlocked = true;
  s.board.list = [{ id: 1, item: 'bronzeHelm', qty: 2, reward: 50, until: 1e9 }];
  return s;
}
const run = (s: GameState, h: number) => { for (let t = 0; t < h * 3600 && s.order; t += 10) tick(s, 10); };

describe('Make for a board order', () => {
  it('gathers ore and logs, smelts, forges, hands the order in, and goes back to the job you were on', () => {
    const s = smithy();
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    const crowns = s.crowns;
    expect(startOrder(s, 1)).toBeNull();
    run(s, 4);
    expect(s.order).toBeUndefined();
    expect(s.crowns).toBe(crowns + 50);
    expect(s.board.list).toHaveLength(0);
    expect(s.log.some((l) => /^Stopped:/.test(l.msg))).toBe(false);
    expect(have(s, 'bronzeHelm')).toBe(0);
    for (let t = 0; t < 120; t += 10) tick(s, 10); // walking home from the last trip, if any
    expect(s.job?.kind === 'gather' && s.job.node).toBe('stone');
  });

  it('makes only what the order needs', () => {
    const s = smithy();
    s.bank = { bronzeOre: 100, charcoal: 100 };
    expect(startOrder(s, 1)).toBeNull();
    run(s, 2);
    expect(s.order).toBeUndefined();
    expect(have(s, 'bronzeBar')).toBeLessThan(3); // 2 helms at 3 bars; a smelt can make 2 at once, but no batch of 30 like a hireling's
  });

  it('keeps what you made if the order comes down, and picking a job yourself ends it', () => {
    const s = smithy();
    s.bank = { bronzeOre: 100, charcoal: 100 };
    expect(startOrder(s, 1)).toBeNull();
    s.board.list = [];
    run(s, 1);
    expect(s.order).toBeUndefined();
    s.board.list = [{ id: 2, item: 'bronzeHelm', qty: 2, reward: 50, until: 1e9 }];
    expect(startOrder(s, 2)).toBeNull();
    setJob(s, null);
    expect(s.order).toBeUndefined();
  });

  it('says why not: a bounty, enough already, or something that only drops', () => {
    const s = smithy();
    s.bank.bronzeHelm = 2;
    expect(makeLock(s, s.board.list[0])).toBe('You have enough');
    expect(makeLock(s, { id: 3, item: 'bronzeHelm', qty: 1, reward: 1, bounty: { area: 1, kills: 5, start: 0 } })).toMatch(/bounty/);
  });

  it('says how long is left, and when it will stop or miss the order', async () => {
    const { makeEtas } = await import('../src/core/skillinfo');
    const posted = () => { const g = smithy(); g.board.refreshIdx = 0; g.made = ['bronzeHelm']; g.stats.commissions = 1; return g; };
    const s = posted();
    expect(makeEtas(s).size).toBe(0);
    expect(startOrder(s, 1)).toBeNull();
    const e = makeEtas(s).get('you')!;
    expect(e.end).toBe('done');
    const { advance } = await import('../src/core/town');
    let t = 0;
    for (; s.order && t < 4 * 3600; t += 10) advance(s, 10);
    expect(Math.abs(t - e.s!)).toBeLessThan(0.1 * t + 120);
    const late = posted();
    late.board.list[0].until = 1; // down at the next posting
    late.board.list[0].qty = 5;
    expect(startOrder(late, 1)).toBeNull();
    expect(makeEtas(late).get('you')!.end).toBe('late');
  });

  it('Deliver all hands in every order you can fill', () => {
    const s = smithy();
    s.board.list.push({ id: 2, item: 'bronzeHelm', qty: 1, reward: 20, until: 1e9 }, { id: 3, item: 'bronzeBody', qty: 1, reward: 30, until: 1e9 });
    s.bank.bronzeHelm = 3;
    expect(deliverAll(s)).toBe(2);
    expect(s.board.list.map((c) => c.id)).toEqual([3]);
  });
});

describe("Make what's missing for a build (2026-12-14)", () => {
  it('gathers stone, clay and logs for the Furnace, builds it, and goes back to the job you were on', async () => {
    await import('../src/core/goals');
    const { startGoal } = await import('../src/core/engine');
    const s = newGame(0);
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    expect(startGoal(s, 'build:furnace', 'the Furnace', { stone: 30, clay: 20, softwood: 20 })).toBeNull();
    run(s, 6);
    expect(s.order).toBeUndefined();
    expect(s.buildings.furnace).toBe(true);
    expect(s.log.some((l) => l.msg === 'Built the Furnace.')).toBe(true);
    for (let t = 0; t < 120; t += 10) tick(s, 10);
    expect(s.job?.kind === 'gather' && s.job.node).toBe('stone');
  });

  it('says why not: more than the Storehouse holds, or you already have it all', async () => {
    const { goalLock } = await import('../src/core/engine');
    const s = newGame(0);
    expect(goalLock(s, { stone: 100000 })).toMatch(/than your Storehouse holds/);
    s.bank.stone = 5;
    expect(goalLock(s, { stone: 5 })).toBe('You have everything');
  });
});

describe("Make what's missing for the age project (2026-12-14)", () => {
  it('makes bars, rivets, planks, bricks and stone for the smithy, then builds it', async () => {
    await import('../src/core/goals');
    const { startGoal, goalLock } = await import('../src/core/engine');
    const { projectLock } = await import('../src/core/town');
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true, kiln: true } as never;
    s.discovered.push('bronzeOre');
    s.xp.smithing = 1e5; s.xp.construction = 1e5; // past the levels the smithy asks for
    s.tools.pickaxe.tier = 1; s.tally.bronzeWeapon = 1; // the First Forge steps before it
    const need = { bronzeBar: 30, rivets: 40, planks: 60, bricks: 40, stone: 100 };
    expect(projectLock(s, 'smithy')).toBeNull();
    expect(goalLock(s, need)).toBeNull();
    expect(startGoal(s, 'project:smithy', 'the smithy', need)).toBeNull();
    run(s, 40);
    expect(s.order).toBeUndefined();
    tick(s, 1600); // 26 minutes of work on it, in five stages (staged.ts)
    expect(s.projects).toContain('smithy');
  });
});

describe('Hand a Make to a hireling (2026-12-14)', () => {
  it('a hireling makes the Furnace for you, builds it, and goes back to their own job; you keep yours', async () => {
    await import('../src/core/goals');
    const { startCrewGoal, goalMaker, startGoal } = await import('../src/core/engine');
    const s = newGame(0);
    s.hirelings.push({ id: 7, name: 'Mara Hale', job: { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, pack: {} } as never);
    setJob(s, { kind: 'gather', node: 'clay', phase: 'out', t: 0 });
    const need = { stone: 30, clay: 20, softwood: 20 };
    expect(startCrewGoal(s, 7, { act: 'build:furnace', label: 'the Furnace', need })).toBeNull();
    expect(goalMaker(s, { act: 'build:furnace' })).toBe('Mara');
    expect(startGoal(s, 'build:furnace', 'the Furnace', need)).toBe('Mara is already making it');
    const h = s.hirelings[0];
    for (let t = 0; t < 12 * 3600 && h.make; t += 10) tick(s, 10);
    expect(h.make).toBeUndefined();
    expect(s.buildings.furnace).toBe(true);
    expect(s.log.some((l) => l.msg === 'Mara built the Furnace.')).toBe(true);
    expect(h.job?.kind === 'gather' && h.job.node).toBe('stone');
    expect(s.job?.kind === 'gather' && s.job.node).toBe('clay');
  });

  it('a hireling fills a board order and the crowns are yours', async () => {
    const { startCrewGoal } = await import('../src/core/engine');
    const s = smithy();
    s.bank = { bronzeOre: 100, charcoal: 100 };
    s.hirelings.push({ id: 7, name: 'Mara Hale', job: null, pack: {} } as never);
    const crowns = s.crowns;
    expect(startCrewGoal(s, 7, { id: 1 })).toBeNull();
    for (let t = 0; t < 6 * 3600 && s.hirelings[0].make; t += 10) tick(s, 10);
    expect(s.board.list).toHaveLength(0);
    expect(s.crowns).toBe(crowns + 50);
  });

  it('carries materials home with "Drop as you go" on (2026-12-15)', () => {
    const s = smithy();
    s.dropMode = true;
    expect(startOrder(s, 1)).toBeNull();
    run(s, 4);
    expect(s.order).toBeUndefined();
    expect(s.board.list).toHaveLength(0);
  });

  it('a gem-set sword uses rough sapphires when you can\'t cut them, and isn\'t offered without any (2026-12-15)', async () => {
    const { goalLock, startGoal } = await import('../src/core/engine');
    const { xpForLevel } = await import('../src/core/formulas');
    const s = smithy();
    s.trials = ['bronze', 'iron', 'steel', 'titanium'] as never;
    s.xp.smithing = xpForLevel(45);
    s.bank = { cobaltBar: 100, titaniumBar: 10 };
    const need = { cobaltWeapon: 1 };
    expect(goalLock(s, need)).toMatch(/from scratch yet/); // no sapphires, and no way to cut one
    s.bank.sapphire = 20;
    expect(goalLock(s, need)).toBeNull();
    expect(startGoal(s, 'sim', 'a sword', need)).toBeNull();
    run(s, 4);
    expect(have(s, 'cobaltWeapon')).toBe(1);
    expect(have(s, 'sapphire')).toBeLessThan(20);
  });

  it('a dish that takes two fish goes fishing with one left, not for firewood (2026-12-15)', async () => {
    const { planMake } = await import('../src/core/engine');
    const { xpForLevel } = await import('../src/core/formulas');
    const s = smithy();
    Object.assign(s.buildings, { firepit: true, dock: true });
    s.projects = ['bridge', 'ferry'] as never;
    s.discovered.push('tuna');
    s.fishTools = ['driftNet'] as never;
    s.xp.cooking = s.xp.fishing = xpForLevel(45);
    s.bank = { tuna: 1.6, softwood: 50 };
    const step = planMake(s, 'grilledTuna', 60, 0, undefined, true);
    expect(step?.job.kind === 'gather' && step.job.node).toBe('tuna');
  });
});
