import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../src/core/formulas';
import { chainLock, have } from '../src/core/engine';
import { assign, hirelingJobs } from '../src/core/hirelings';
import { GameState, Job, deserialize, newGame as freshGame, serialize } from '../src/core/state';
import { DAY_S, advance, buildProject } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const HOUR = 3600;

/** A base with a hireling, plenty of crowns for wages, Leadership past 10 and the Foreman's Office built. */
function base(office = true): GameState {
  const s = newGame(0);
  s.seed = 4;
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.crowns = 1e6;
  s.leadership = 2500; // Leadership 12
  s.storehouse = { ore: 10, timber: 10, fish: 10, farm: 10 };
  s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
  if (office) s.projects.push('foreman');
  return s;
}

describe("The Foreman's Office", () => {
  it('is a Leadership 10 project; before it, hirelings work one step at a time', () => {
    const s = base(false);
    s.leadership = 0;
    s.bank = { planks: 60, bricks: 40, rivets: 40 };
    s.xp.construction = 1e6;
    expect(buildProject(s, 'foreman')).toMatch(/Leadership 10/);
    expect(chainLock(s, 'make')).toMatch(/foreman/);
    expect(hirelingJobs(s).map((o) => o.id)).toContain('craft:smelt-bronze');
    s.leadership = 2500;
    expect(buildProject(s, 'foreman')).toBeNull();
    const ids = hirelingJobs(s).map((o) => o.id);
    expect(ids).toContain('chain:make:bronzeBar'); // smelting now means making bars from scratch
    expect(ids).not.toContain('craft:smelt-bronze');
    expect(ids).toContain('chain:make:planks');
    expect(ids).not.toContain('chain:make:ironBar'); // Iron needs the Smithy
    expect(chainLock(s, 'kitchen')).toMatch(/Kitchen/);
  });
});

describe('Make jobs', () => {
  it('planks: chops, saws, and stops at 200 when told to', () => {
    const s = base();
    expect(assign(s, 1, 'chain:make:planks')).toBeNull();
    s.hirelings[0].chainTarget = 200;
    advance(s, 24 * HOUR);
    expect(have(s, 'planks')).toBeGreaterThanOrEqual(200);
    expect(have(s, 'planks')).toBeLessThan(202);
    expect(s.hirelings[0].step).toBeNull(); // waiting at the target
    s.bank.planks = 0; // you used them
    advance(s, 600);
    expect(s.hirelings[0].step).not.toBeNull(); // back to work by itself
  });

  it('bars: from nothing, gathers ore and logs, burns charcoal and smelts', () => {
    const s = base();
    expect(assign(s, 1, 'chain:make:bronzeBar')).toBeNull();
    advance(s, 6 * HOUR);
    expect(have(s, 'bronzeBar')).toBeGreaterThan(10);
    expect(s.hirelings[0].job?.kind).toBe('chain');
  });

  it('keeps going by default: no stop value, no waiting', () => {
    const s = base();
    expect(assign(s, 1, 'chain:make:planks')).toBeNull();
    expect(s.hirelings[0].chainTarget).toBeUndefined();
    advance(s, 24 * HOUR);
    expect(have(s, 'planks')).toBeGreaterThan(400);
    expect(s.hirelings[0].step).not.toBeNull();
  });

  it('a finished product: ore to bars to a sword, stopping at 5', () => {
    const s = base();
    expect(assign(s, 1, 'chain:make:bronzeWeapon')).toBeNull();
    s.hirelings[0].chainTarget = 5;
    advance(s, 24 * HOUR);
    expect(have(s, 'bronzeWeapon')).toBe(5);
    expect(s.hirelings[0].step).toBeNull();
  });

  it('waits instead of stalling on something it can only find, not make', () => {
    const s = base();
    s.trials = ['bronze', 'iron', 'steel', 'titanium'];
    s.xp.smithing = 1e7;
    s.bank = { cobaltBar: 100, titaniumBar: 100 }; // bars, but no sapphires: they only drop
    expect(assign(s, 1, 'chain:make:cobaltWeapon')).toBeNull();
    advance(s, HOUR);
    expect(have(s, 'cobaltWeapon')).toBe(0);
    expect(s.hirelings[0].step).toBeNull();
  });

  it('Kitchen hand: keeps the farm, fish and dishes going toward a day of meals', () => {
    const s = base();
    s.xp.fishing = 0;
    s.xp.cooking = xpForLevel(5); // shrimp hash is a level 5 dish
    s.buildings = { ...s.buildings, plot: true, dock: true, kitchen: true };
    s.beds = [0, 1, 2].map(() => ({ crop: 'potato', plantedAt: null, left: 0 }));
    s.fishTools = ['net'];
    s.bank.softwood = 200;
    expect(assign(s, 1, 'chain:kitchen')).toBeNull();
    advance(s, 10 * HOUR);
    expect(have(s, 'shrimpHash')).toBeGreaterThan(5);
    expect(s.stats.crops).toBeGreaterThan(0);
    expect(s.stats.fish).toBeGreaterThan(0);
  });

  it('works at a specialist’s pace when inputs are plentiful (no penalty any more)', () => {
    const make = (job: Job) => {
      const s = base();
      s.bank = { bronzeOre: 1e4, charcoal: 1e4 };
      s.hirelings[0].job = job;
      advance(s, 15 * 60); // short enough that neither reaches the 100-bar target
      return have(s, 'bronzeBar');
    };
    const special = make({ kind: 'craft', recipe: 'smelt-bronze', t: 0 });
    const chain = make({ kind: 'chain', chain: 'make', item: 'bronzeBar', t: 0 });
    expect(chain / special).toBeCloseTo(1, 1);
  });

  it('old Smelter and Sawyer jobs load as make jobs, and keep the office', () => {
    const s = base(false);
    const raw = JSON.parse(serialize(s));
    raw.hirelings[0].job = { kind: 'chain', chain: 'smelter', metal: 'bronze', t: 0 };
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.hirelings[0].job).toEqual({ kind: 'chain', chain: 'make', item: 'bronzeBar', t: 0 });
    expect(back.projects).toContain('foreman');
  });
});

describe('Chains vs reassigning by hand', () => {
  /**
   * 24 hours of a hireling making Bronze bars from scratch while you check in every 2 hours. At each check-in you
   * take the bars and (manual) pick the job that's most short: ore, logs, charcoal or smelting. That job then runs
   * until the next check-in or until its inputs run out. The make job picks its own steps.
   */
  function run(chain: boolean): number {
    const s = base();
    s.storehouse = { ore: 20, timber: 20, fish: 0, farm: 0 };
    let bars = 0;
    for (let h = 0; h < 24; h += 2) {
      bars += have(s, 'bronzeBar');
      s.bank.bronzeBar = 0;
      let job: Job;
      if (chain) job = { kind: 'chain', chain: 'make', item: 'bronzeBar', t: 0 };
      else if (have(s, 'bronzeOre') < 20) job = { kind: 'gather', node: 'bronzeOre', phase: 'out', t: 0 };
      else if (have(s, 'charcoal') < 20) job = have(s, 'softwood') >= 5 ? { kind: 'craft', recipe: 'charcoal', t: 0 } : { kind: 'gather', node: 'softwood', phase: 'out', t: 0 };
      else job = { kind: 'craft', recipe: 'smelt-bronze', t: 0 };
      if (!chain || !s.hirelings[0].job) s.hirelings[0].job = job;
      advance(s, 2 * HOUR);
    }
    return bars + have(s, 'bronzeBar');
  }

  it('a make job makes more for a player who checks in every 2 hours, but not wildly more', () => {
    const manual = run(false);
    const chained = run(true);
    console.log(`Bronze bars in 24 h with check-ins every 2 h: reassigned by hand ${manual.toFixed(1)}, make job ${chained.toFixed(1)} (${(chained / manual).toFixed(2)}x)`);
    expect(chained).toBeGreaterThan(manual);
    expect(chained / manual).toBeLessThan(2.2);
    expect(DAY_S).toBe(1200);
  });
});

describe('Plots for hirelings', () => {
  function farm(): GameState {
    const s = base();
    s.buildings = { ...s.buildings, plot: true };
    s.beds = [0, 1, 2, 3].map(() => ({ crop: 'potato' as const, plantedAt: null, left: 0 }));
    return s;
  }

  it('waiting on crops, a cook stocks up shrimp and logs instead of standing idle', async () => {
    const { setPlots, growthSeconds } = await import('../src/core/engine');
    const s = farm();
    s.xp.farming = 1e5; s.xp.cooking = 1e5; s.xp.fishing = 1e5;
    s.buildings = { ...s.buildings, dock: true, kitchen: true };
    s.fishTools = ['net'];
    s.bank = { shrimp: 5, softwood: 5 }; // no potatoes
    expect(assign(s, 1, 'chain:make:shrimpHash')).toBeNull();
    setPlots(s, 1, 2);
    for (const i of [2, 3]) s.beds[i] = { crop: 'potato', plantedAt: s.farmTime, left: 12, owner: 1 }; // just sown
    expect(growthSeconds('potato')).toBeGreaterThan(HOUR);
    advance(s, HOUR);
    expect(have(s, 'shrimp') + have(s, 'softwood')).toBeGreaterThan(30);
  });

  it('while waiting, a cook tops up the emptiest input first', async () => {
    const { setPlots, itemCap } = await import('../src/core/engine');
    const s = farm();
    s.xp.farming = 1e5; s.xp.cooking = 1e5; s.xp.fishing = 1e5; s.xp.woodcutting = 1e5;
    s.buildings = { ...s.buildings, dock: true, kitchen: true };
    s.fishTools = ['net'];
    const fishCap = itemCap(s, 'shrimp')!;
    s.bank = { shrimp: fishCap - 20, softwood: 2 }; // fish nearly full, logs nearly out, no potatoes
    expect(assign(s, 1, 'chain:make:shrimpHash')).toBeNull();
    setPlots(s, 1, 2);
    for (const i of [2, 3]) s.beds[i] = { crop: 'potato', plantedAt: s.farmTime, left: 12, owner: 1 };
    advance(s, 20 * 60);
    expect(have(s, 'softwood')).toBeGreaterThan(10); // went for logs, not the nearly full fish
    expect(have(s, 'shrimp')).toBe(fishCap - 20);
  });

  it('a cook breaks off cooking to reap and sow as soon as a plot is ready', async () => {
    const { setPlots } = await import('../src/core/engine');
    const s = farm();
    s.xp.farming = 1e5; s.xp.cooking = 1e5; s.xp.fishing = 1e5;
    s.buildings = { ...s.buildings, dock: true, kitchen: true };
    s.fishTools = ['net'];
    s.bank = { shrimp: 40, potato: 40, softwood: 100 };
    expect(assign(s, 1, 'chain:make:shrimpHash')).toBeNull();
    setPlots(s, 1, 2);
    const { growthSeconds } = await import('../src/core/engine');
    const ripeAt = s.farmTime + 300; // both plots ripen 5 minutes in
    for (const i of [2, 3]) s.beds[i] = { crop: 'potato', plantedAt: ripeAt - growthSeconds('potato'), left: 3, owner: 1 };
    s.hirelings[0].step = { kind: 'cook', dish: 'shrimpHash', t: 0 }; // cooking toward 60 dishes, which takes about an hour
    s.hirelings[0].stepGoal = { item: 'shrimpHash', qty: 60 };
    advance(s, 1800);
    expect(have(s, 'shrimpHash')).toBeLessThan(60); // still cooking...
    for (const i of [2, 3]) expect(s.beds[i].plantedAt).toBeGreaterThan(ripeAt - 1000); // ...but reaped and sowed again
  });

  it('a hireling tends only their own plots; you tend the rest', async () => {
    const { setPlots, plotsOf, pickFarmTask } = await import('../src/core/engine');
    const s = farm();
    expect(setPlots(s, 1, 2)).toBeNull();
    expect(plotsOf(s, 1)).toEqual([2, 3]); // the last ones first
    expect(pickFarmTask(s, 1)?.bed).toBe(2);
    expect(pickFarmTask(s)?.bed).toBe(0); // yours
    expect(setPlots(s, 1, 9)).toMatch(/Not enough/);
    expect(setPlots(s, 1, 0)).toBeNull();
    expect(plotsOf(s, 1)).toEqual([]);
  });

  it('their plots grow what their job needs: flax for cord, and they make the cord', async () => {
    const { setPlots, plotCrop } = await import('../src/core/engine');
    const s = farm();
    s.xp.farming = 1e5;
    s.xp.crafting = 1e5;
    s.buildings = { ...s.buildings, bench: true };
    expect(assign(s, 1, 'chain:make:cord')).toBeNull();
    setPlots(s, 1, 2);
    expect(plotCrop(s, 1)).toBe('flax');
    advance(s, 8 * HOUR);
    expect(s.beds[2].crop).toBe('flax');
    expect(s.beds[0].crop).toBe('potato'); // yours are left alone
    expect(have(s, 'cord')).toBeGreaterThan(0);
  });
});

describe('Coal instead of charcoal', () => {
  it('with the toggle on, Bronze bars burn coal and a make job mines coal instead of burning logs', async () => {
    const { inputsOf, recipeById, tick, setJob } = await import('../src/core/engine');

    const s = base();
    s.research.push('smelt1', 'smelt2', 'smelt3', 'saw1', 'saw2', 'saw3', 'spin1', 'spin2', 'spin3'); // the old ratios: every craft-efficiency book read (2026-12-06)
    s.xp.mining = xpForLevel(25);
    s.tools.pickaxe = { tier: 3, plus: 0 };
    const r = recipeById('smelt-bronze');
    expect(inputsOf(s, r)).toEqual({ bronzeOre: 1, charcoal: 1 });
    s.coalFuel = true;
    expect(inputsOf(s, r)).toEqual({ bronzeOre: 1, coal: 1 });
    expect(inputsOf(s, recipeById('charcoal'))).toEqual({ softwood: 5 }); // the kiln itself still burns logs
    s.bank = { bronzeOre: 5, coal: 5 };
    setJob(s, { kind: 'craft', recipe: 'smelt-bronze', t: 0 });
    tick(s, 60);
    expect(have(s, 'bronzeBar')).toBeGreaterThan(0);
    expect(have(s, 'coal')).toBeLessThan(5);
    setJob(s, null);
    s.bank = {};
    expect(assign(s, 1, 'chain:make:bronzeBar')).toBeNull();
    advance(s, HOUR);
    expect(have(s, 'bronzeBar')).toBeGreaterThan(5);
    expect(have(s, 'charcoal')).toBe(0);
    expect(have(s, 'softwood')).toBe(0);
  });
});

describe('A cook with nothing to cook keeps the stores topped up', () => {
  it('dishes stocked: fish and fuel fill up, and the cook only stops once both are full', async () => {
    const { itemCap } = await import('../src/core/engine');
    const { forecast } = await import('../src/core/forecast');
    const s = base();
    s.xp.cooking = 1e5; s.xp.fishing = 1e5; s.xp.farming = 1e5;
    s.buildings = { ...s.buildings, dock: true, kitchen: true, plot: true };
    s.fishTools = ['net'];
    s.bank = { shrimpHash: 500, shrimp: 2, softwood: 2 };
    expect(assign(s, 1, 'chain:make:shrimpHash')).toBeNull();
    s.hirelings[0].chainTarget = 10; // already well past the stop amount
    const notes = forecast(s, 0).filter((n) => n.title.includes('Ada'));
    expect(notes.some((n) => n.at < 30 * 60 * 1000)).toBe(false); // no "stopped" note while there's topping up to do
    advance(s, 2 * HOUR);
    expect(have(s, 'shrimp') + have(s, 'softwood')).toBeGreaterThan(40);
    s.bank.shrimp = itemCap(s, 'shrimp')!; s.bank.softwood = itemCap(s, 'softwood')!;
    advance(s, 30 * 60); // the trip under way finishes first
    expect(s.hirelings[0].step).toBeFalsy(); // everything full: now they wait
  });
});

it('changing a make job ends the old step: a trip turns home, a craft stops (2026-12-03)', () => {
  const s = base();
  expect(assign(s, 1, 'chain:make:planks')).toBeNull();
  advance(s, 5);
  const h = s.hirelings[0];
  expect(h.step).toMatchObject({ kind: 'gather', node: 'softwood' });
  s.bank.bronzeOre = 50; s.bank.charcoal = 50;
  expect(assign(s, 1, 'chain:make:bronzeBar')).toBeNull();
  expect(h.step).toMatchObject({ kind: 'gather', phase: 'back', then: null }); // walks home with what it has
  advance(s, 120);
  expect(h.step).toMatchObject({ kind: 'craft', recipe: 'smelt-bronze' });
  // Now sawing, with logs for days: switching stops the saw at once.
  s.bank.softwood = 200;
  expect(assign(s, 1, 'chain:make:planks')).toBeNull();
  advance(s, 30);
  expect(h.step).toMatchObject({ kind: 'craft' });
  expect(assign(s, 1, 'chain:make:bronzeBar')).toBeNull();
  expect(h.step).toBeNull();
  advance(s, 1);
  expect(h.step).toMatchObject({ kind: 'craft', recipe: 'smelt-bronze' });
});

it('a title follows the current job, a make job counting as what it makes (2026-12-04)', async () => {
  const { hirelingTitle } = await import('../src/core/engine');
  const h = { workHours: 0, jobHours: { construction: 50 }, job: { kind: 'gather', node: 'coal', phase: 'out', t: 0 } } as never as Parameters<typeof hirelingTitle>[0];
  expect(hirelingTitle(h)).toBe('Green miner');
  h.job = { kind: 'chain', chain: 'make', item: 'planks', t: 0 };
  expect(hirelingTitle(h)).toBe('Green sawyer');
  h.job = { kind: 'gather', node: 'coal', phase: 'back', t: 0, then: { kind: 'trade', t: 0 } };
  expect(hirelingTitle(h)).toBe('Green trader'); // walking home to start trading
  h.job = null;
  expect(hirelingTitle(h)).toBe('Green sawyer'); // no job: the work done most
});

it('steel stays hidden until you find coal or have some, for you and the crew (2026-12-04)', async () => {
  const { recipeLock, recipeById } = await import('../src/core/engine');
  const s = base();
  s.trials = ['bronze', 'iron'];
  s.projects.push('smithy', 'blastFurnace');
  s.xp.smithing = xpForLevel(25);
  s.discovered = s.discovered.filter((d) => d !== 'coal' && d !== 'cinderSeam');
  const steel = recipeById('smelt-steel');
  expect(recipeLock(s, steel)).toBe('Not found yet');
  expect(hirelingJobs(s).map((o) => o.id)).not.toContain('chain:make:steelBar');
  s.discovered.push('coal');
  expect(recipeLock(s, steel)).toBeNull();
  expect(hirelingJobs(s).map((o) => o.id)).toContain('chain:make:steelBar');
});
