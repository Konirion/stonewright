import { describe, expect, it } from 'vitest';
import {
  build, buildingLock, buyBed, craftFishTool, have, level, nodeById, nodeLock, setJob, tick,
} from '../src/core/engine';
import { BED_YIELD, FOOD_CROP_PER_PICK } from '../src/core/data';
import { xpForLevel, burnChance, xpPerAction } from '../src/core/formulas';
import { dailyWage, mealFor, payWages } from '../src/core/hirelings';
import { hirelingRate, hirelingRateFor } from '../src/core/engine';
import { GameState, newGame as freshGame } from '../src/core/state';
import { FOOD_PREMIUM, advance, catchUp, itemValueSeconds, makeCommission } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const HOUR = 3600;

function withPlot(): GameState {
  const s = newGame(0);
  s.seed = 9;
  s.xp.mining = s.xp.smithing = 1e5; // well past 10
  s.xp.woodcutting = 1e4;
  s.bank = { nails: 500, planks: 500, stone: 500 };
  expect(build(s, 'plot')).toBeNull();
  s.tools.hoe = { tier: 1, plus: 0 }; // a Bronze hoe: power 1, so the times below are the listed ones (2026-12-10)
  return s;
}

describe('Farming', () => {
  it('the Plot needs Mining 10, Smithing 10 and Woodcutting 5, and comes with 3 beds', () => {
    const s = newGame(0);
    expect(buildingLock(s, 'plot')).toMatch(/Mining 10/);
    const p = withPlot();
    expect(p.beds).toHaveLength(3);
  });

  it('plant, grow for 2 hours, harvest 12 per bed; XP is 12 actions per planting and 5 per item', () => {
    const s = withPlot();
    s.time = 100 * 1200; // Summer: beds planted in Spring give one more
    s.event = { id: 'none', until: 1e12 }; // no town events (warm rain adds to the beds)
    const x0 = (s.xp.farming = xpForLevel(20)); // past the early-level boost, so XP is exact
    setJob(s, { kind: 'farm', t: 0 });
    advance(s, 3 * 30 + 1); // plant 3 beds
    expect(s.beds.every((b) => b.plantedAt !== null)).toBe(true);
    expect(s.job).toBeNull(); // nothing left to do while they grow
    const xpPlant = s.xp.farming;
    expect(xpPlant - x0).toBeCloseTo(3 * 12 * xpPerAction(1), 6);
    advance(s, 2 * HOUR);
    setJob(s, { kind: 'farm', t: 0 });
    advance(s, 3 * BED_YIELD * 6 + 3 * 30 + 5); // harvest 36 at 6 s, then replant
    expect(have(s, 'potato')).toBe(3 * BED_YIELD * FOOD_CROP_PER_PICK); // food crops give 3 a pick
    expect(s.xp.farming - xpPlant).toBeCloseTo(36 * 5 * xpPerAction(1) + 3 * 12 * xpPerAction(1), 6);
    expect(s.stats.crops).toBe(36);
  });

  it('keeps the review #4 pace: Farming 5 in a few hours and 10 in under half a day of tending', () => {
    const s = withPlot();
    const t = { l5: 0, l10: 0 };
    for (let i = 0; i < 24 * 60; i++) { // check every minute for a day
      if (!s.job && s.beds.some((b) => b.plantedAt === null || s.farmTime >= b.plantedAt + 2 * HOUR)) setJob(s, { kind: 'farm', t: 0 });
      buyBed(s);
      advance(s, 60);
      if (!t.l5 && level(s, 'farming') >= 5) t.l5 = s.time / HOUR;
      if (!t.l10 && level(s, 'farming') >= 10) t.l10 = s.time / HOUR;
    }
    console.log(`Farming 5 at ${t.l5.toFixed(1)} h, Farming 10 at ${t.l10.toFixed(1)} h (tending as crops ripen, no sleep)`);
    expect(t.l5).toBeGreaterThan(1);
    expect(t.l5).toBeLessThan(6);
    expect(t.l10).toBeLessThan(12);
  });

  it('crops keep growing past the offline limit', () => {
    const s = withPlot();
    s.beds[0].crop = 'potato';
    s.beds = [s.beds[0]];
    setJob(s, { kind: 'farm', t: 0 });
    advance(s, 31);
    s.beds[0].crop = 'potato';
    s.lastTick = 0;
    catchUp(s, 10 * HOUR * 1000); // 10 hours away, 4 simulated for jobs
    expect(s.time).toBeLessThan(5 * HOUR);
    expect(s.farmTime).toBeGreaterThan(9.9 * HOUR);
    s.beds[0].crop = 'tomato'; // locked crop choice doesn't matter for an already-planted bed
    expect(s.farmTime >= s.beds[0].plantedAt! + 2 * HOUR).toBe(true);
  });

  it('flax spins into cord at the Bench, and the Dock needs Farming 5 and 20 cord', () => {
    const s = withPlot();
    s.research.push('smelt1', 'smelt2', 'smelt3', 'saw1', 'saw2', 'saw3', 'spin1', 'spin2', 'spin3'); // the old ratios: every craft-efficiency book read (2026-12-06)
    s.buildings.bench = true;
    s.bank.flax = 30;
    setJob(s, { kind: 'craft', recipe: 'bench-cord', t: 0 });
    tick(s, 10 * 25 + 1);
    expect(have(s, 'cord')).toBe(25);
    expect(buildingLock(s, 'dock')).toMatch(/Farming 5/);
    s.xp.farming = 1e4;
    expect(build(s, 'dock')).toBeNull();
  });
});

describe('Fishing', () => {
  it('needs the Dock and the right tool from the tool belt', () => {
    const s = withPlot();
    expect(nodeLock(s, nodeById('shrimp'))).toMatch(/Dock/);
    s.buildings.dock = true;
    expect(nodeLock(s, nodeById('shrimp'))).toMatch(/Bronze Net/);
    s.buildings.anvil = true;
    s.bank.bronzeBar = 2;
    s.bank.cord = 8;
    expect(craftFishTool(s, 'net')).toBeNull();
    expect(nodeLock(s, nodeById('shrimp'))).toBeNull();
    expect(nodeLock(s, nodeById('salmon'))).toMatch(/Fishing 20/);
    s.xp.fishing = 1e5;
    expect(nodeLock(s, nodeById('salmon'))).toMatch(/Steel Rod/);
    setJob(s, { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 });
    advance(s, 600);
    setJob(s, null);
    advance(s, 60);
    expect(have(s, 'shrimp')).toBeGreaterThan(20);
    expect(s.stats.fish).toBeGreaterThan(20);
  });
});

describe('Cooking', () => {
  function kitchen(): GameState {
    const s = withPlot();
    s.buildings.dock = true;
    s.buildings.kitchen = true;
    s.xp.cooking = xpForLevel(5); // shrimp hash is a level 5 dish
    s.bank = { shrimp: 500, potato: 500, softwood: 500, hardwood: 10 };
    return s;
  }

  it('cooks fish + crop over a log; burns about half the time at the dish level', () => {
    const s = kitchen();
    setJob(s, { kind: 'cook', dish: 'shrimpHash', t: 0 });
    advance(s, 8.5 * 200 + 1);
    const tries = 500 - have(s, 'shrimp');
    expect(tries).toBeGreaterThan(185); // 200, less half a second for each log put on the fire
    expect(tries).toBeLessThan(200);
    expect(have(s, 'softwood')).toBe(500 - tries - s.fuel!); // the fuller woodpile burns first; the rest is on the fire
    expect(have(s, 'hardwood')).toBe(10); // the scarce wood is saved
    const made = have(s, 'shrimpHash');
    expect(made).toBeGreaterThan(70); // burn starts at 50% and improves with levels
    expect(made).toBeLessThan(170);
    expect(level(s, 'cooking')).toBeGreaterThan(1);
    expect(burnChance(1, 1)).toBe(0.5);
    expect(burnChance(11, 1)).toBeCloseTo(0.25, 9); // halfway to 20 above (2026-12-04)
    expect(burnChance(21, 1)).toBe(0); // 20 levels above: no burning
  });

  it('fills the fire below half, one piece at a time, with what you picked (2026-12-14)', async () => {
    const { CHARCOAL_COOKS, FUEL_CAP, FUEL_SECONDS, cookShort, dishById } = await import('../src/core/engine');
    const s = kitchen();
    s.bank.charcoal = 12;
    s.fuelFrom = 'charcoal';
    setJob(s, { kind: 'cook', dish: 'shrimpHash', t: 0 });
    advance(s, FUEL_SECONDS * 3 + 0.01);
    expect(s.fuel).toBe(3 * CHARCOAL_COOKS);
    expect(have(s, 'charcoal')).toBe(9);
    advance(s, FUEL_SECONDS * 7);
    expect(s.fuel).toBe(FUEL_CAP); // full, and no dish yet
    expect(have(s, 'shrimp')).toBe(500);
    advance(s, 100 * 8.5);
    expect(have(s, 'charcoal')).toBe(0); // then wood, once the charcoal is gone
    expect(have(s, 'softwood')).toBeLessThan(500);
    // With nothing to burn, what's on the fire is used first, then the job stops.
    for (const k of ['softwood', 'hardwood']) s.bank[k as 'softwood'] = 0;
    s.fuel = 2; s.job = null;
    const before = have(s, 'shrimp');
    setJob(s, { kind: 'cook', dish: 'shrimpHash', t: 0 });
    advance(s, 60);
    expect(before - have(s, 'shrimp')).toBe(2);
    expect(s.job).toBeNull();
    expect(cookShort(s, dishById('shrimpHash'))).toBe('Nothing to burn on the fire');
    s.bank.charcoal = 5; s.fuelFrom = undefined;
    expect(cookShort(s, dishById('shrimpHash'))).not.toBeNull(); // charcoal only when you pick it
  });

  it('hirelings eat a dish a day once there is a Kitchen, and cost the base wage', () => {
    const s = kitchen();
    s.crowns = 100;
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
    expect(mealFor(s)).toBeNull();
    s.bank.shrimpHash = 1;
    expect(mealFor(s)).toBe('shrimpHash');
    const fed = dailyWage(s, true);
    expect(dailyWage(s, false)).toBeGreaterThan(fed);
    payWages(s);
    expect(have(s, 'shrimpHash')).toBe(0);
    expect(s.crowns).toBe(100 - fed);
    payWages(s); // the dish lasts 2 days: still the fed wage
    expect(s.crowns).toBe(100 - 2 * fed);
    payWages(s); // no food left: Inn rate
    expect(s.crowns).toBe(100 - 2 * fed - dailyWage(s, false));
  });

  it('a fed hireling eats your best dish, works faster (+4 points, +2 per tier) and a dish lasts 2 days', () => {
    const s = kitchen();
    s.crowns = 100;
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
    s.bank.shrimpHash = 5;
    s.bank.salmonTomato = 1; // level 30, tier 4
    const base = hirelingRate(s);
    payWages(s);
    expect(have(s, 'salmonTomato')).toBe(0); // best dish first
    expect(s.hirelings[0].fedBonus).toBeCloseTo(0.10, 9);
    expect(hirelingRateFor(s, s.hirelings[0])).toBeCloseTo(base + 0.10, 9);
    payWages(s); // day 2 of the same meal
    expect(have(s, 'shrimpHash')).toBe(5);
    expect(s.hirelings[0].fedBonus).toBeCloseTo(0.10, 9);
    payWages(s); // eats again: Shrimp Hash, a different dish, so +2 for variety
    expect(have(s, 'shrimpHash')).toBe(4);
    expect(s.hirelings[0].fedBonus).toBeCloseTo(0.04 + 0.02, 9);
    payWages(s);
    payWages(s); // Shrimp Hash again: no variety bonus
    expect(s.hirelings[0].fedBonus).toBeCloseTo(0.04, 9);
    expect(dailyWage(s, true)).toBe(Math.round(0.3 * base * 120)); // wages ignore the bonus
    s.bank.shrimpHash = 0;
    payWages(s); // still fed from yesterday
    payWages(s); // nothing left: Inn
    expect(s.hirelings[0].fedBonus).toBe(0);
  });

  it('fed hirelings earn 50% more Leadership XP', () => {
    const s = kitchen();
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, pack: {}, unpaid: false });
    advance(s, 1); // let one-off achievements (Employer and so on) fire first
    const l0 = s.leadership;
    advance(s, 300); // both halves inside one in-game day, so no Morning resets anything
    const unfed = s.leadership - l0;
    s.hirelings[0].fedBonus = 0.04;
    const l1 = s.leadership;
    advance(s, 300);
    expect((s.leadership - l1) / unfed).toBeCloseTo(1.5, 1);
  });

  it('dishes have a value, so the board can ask for them', () => {
    expect(itemValueSeconds('shrimpHash')).toBeGreaterThan(itemValueSeconds('shrimp') + itemValueSeconds('potato'));
    const c = makeCommission('shrimpHash', 0.5, 1);
    expect(c.reward / (c.qty * itemValueSeconds('shrimpHash') / 10)).toBeCloseTo(FOOD_PREMIUM, 1); // fresh food pays 1.6x
  });
});

it('fish bite at their time of day: shrimp by day, salmon in the morning, tuna at night (1.25x as fast)', async () => {
  const { gatherTime, nodeById, biting } = await import('../src/core/engine');
  const s = newGame(0);
  s.buildings = { dock: true };
  s.fishTools = ['net'];
  const n = nodeById('shrimp');
  s.time = 0; // Morning
  const slow = gatherTime(s, n);
  expect(biting(s, n)).toBe(false);
  s.time = 400; // Day (5 to 10 minutes into the 20-minute day)
  expect(biting(s, n)).toBe(true);
  expect(slow / gatherTime(s, n)).toBeCloseTo(1.25, 9);
  expect(nodeById('salmon').bite).toBe('Morning');
  expect(nodeById('tuna').bite).toBe('Night');
});

it('frenzies only start while the fish are biting, and make 20 catches 1.5x faster again', async () => {
  const { setJob, tick } = await import('../src/core/engine');
  const day = newGame(0);
  day.buildings = { dock: true };
  day.fishTools = ['net'];
  day.packId = 'packFrame';
  day.time = 400; // Day: shrimp are biting (tick doesn't move the clock)
  setJob(day, { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 });
  tick(day, 4 * 3600);
  expect(day.stats.frenzies ?? 0).toBeGreaterThan(0);
  const morning = newGame(0);
  morning.buildings = { dock: true };
  morning.fishTools = ['net'];
  morning.packId = 'packFrame';
  morning.time = 0;
  setJob(morning, { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 });
  tick(morning, 4 * 3600);
  expect(morning.stats.frenzies ?? 0).toBe(0);
  expect(day.stats.fish).toBeGreaterThan(morning.stats.fish * 1.25);
});

it('silver lures (Crafting 20) make frenzies likelier, one lure per frenzy', async () => {
  const { setJob, tick, recipeById } = await import('../src/core/engine');
  expect(recipeById('craft-lures').outputs.lures).toBe(5);
  const run = (lures: number) => {
    const s = newGame(0);
    s.seed = 7;
    s.buildings = { dock: true };
    s.fishTools = ['net'];
    s.packId = 'packFrame';
    s.time = 400; // shrimp biting
    s.bank.lures = lures;
    setJob(s, { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 });
    tick(s, 20 * 3600);
    return s;
  };
  const without = run(0);
  const withLures = run(1000);
  expect(withLures.stats.frenzies!).toBeGreaterThan(without.stats.frenzies!);
  expect(1000 - withLures.bank.lures!).toBe(withLures.stats.frenzies);
});

describe('The Firepit', () => {
  it('grills fish before the Kitchen: no crop, heals less, burns more, full XP; hirelings will not eat it', async () => {
    const { cookLock, cookInputs, dishById, setJob, tick, have } = await import('../src/core/engine');
    const { dishHeal } = await import('../src/core/combat');
    const { burnChance, FIREPIT_BURN } = await import('../src/core/formulas');
    const { mealFor } = await import('../src/core/hirelings');
    const { newGame } = await import('../src/core/state');
    const s = newGame(0);
    const d = dishById('grilledShrimp');
    expect(cookLock(s, d)).toMatch(/Firepit/);
    s.buildings = { ...s.buildings, plot: true, dock: true, firepit: true };
    expect(cookLock(s, d)).toBe('Not found yet'); // no shrimp found or caught yet (2026-12-04)
    s.discovered.push('shrimp');
    expect(cookLock(s, d)).toBeNull();
    expect(cookLock(s, dishById('shrimpHash'))).toMatch(/Kitchen/);
    expect(Object.keys(cookInputs(s, d))).not.toContain('potato'); // fish alone
    expect(dishHeal('grilledShrimp')).toBeCloseTo(4, 9);
    expect(dishHeal('grilledShrimp')).toBeLessThan(dishHeal('shrimpHash'));
    s.bank = { shrimp: 200, softwood: 200 };
    s.seed = 9;
    setJob(s, { kind: 'cook', dish: 'grilledShrimp', t: 0 });
    tick(s, 3600);
    const made = have(s, 'grilledShrimp');
    const tries = 200 - have(s, 'shrimp');
    expect(made).toBeGreaterThan(0);
    // burns about as often as a kitchen's chance plus the Firepit's 15 points (0.5 + 0.15 at level 1, capped at 0.6)
    expect(1 - made / tries).toBeGreaterThan(burnChance(1, 1) + FIREPIT_BURN - 0.15);
    expect(1 - made / tries).toBeLessThan(0.7);
    expect(s.xp.cooking).toBeGreaterThan(tries * 1.875 * 0.4); // at least 40% of attempts' full XP
    s.buildings.kitchen = true;
    expect(mealFor(s)).toBeNull(); // grilled fish is not a meal
  });
});

it('better logs burn for more cooks: softwood 1, hardwood 2, teak and yew 3, ironwood 4', async () => {
  const { cooksPerLog, cookInputs, fuelLog } = await import('../src/core/engine');
  const { DISHES } = await import('../src/core/data');
  const { newGame } = await import('../src/core/state');
  expect(['softwood', 'hardwood', 'exotic', 'yew', 'ironwood'].map((k) => cooksPerLog(k as never))).toEqual([1, 2, 3, 3, 4]);
  const s = newGame(0);
  const d = DISHES.find((x) => x.id === 'shrimpHash')!;
  s.bank = { hardwood: 10 };
  expect(cookInputs(s, d).hardwood).toBe(0.5);
  s.bank = { softwood: 5, ironwood: 100 }; // ironwood's store is fuller here
  expect(fuelLog(s)).toBe('ironwood');
  expect(cookInputs(s, d).ironwood).toBe(0.25);
});

it('nothing burns 20 levels above the dish, on the Firepit too; before that it never drops below 1% (2026-12-04)', async () => {
  const { dishBurn, dishById } = await import('../src/core/engine');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  s.xp.cooking = xpForLevel(25);
  expect(dishBurn(s, dishById('grilledShrimp'))).toBe(0); // level 1, 24 above
  expect(dishBurn(s, dishById('shrimpHash'))).toBe(0); // level 5, 20 above
  expect(dishBurn(s, dishById('shrimpDumplings'))).toBeCloseTo(0.25, 9); // level 15, 10 above: half of 50%
  expect(dishBurn(s, dishById('grilledSalmon'))).toBeCloseTo(0.6 * 0.35, 9); // Firepit, level 12, 13 above
});

it('every crop past the first three waits for its area to open and be explored (2026-12-18)', async () => {
  const { CROP_AREA, cropLock } = await import('../src/core/farming');
  const { ALL_DISCOVERIES } = await import('../src/core/explore');
  const { CROPS } = await import('../src/core/data');
  const { newGame } = await import('../src/core/state');
  const s = newGame(0);
  expect(CROPS.filter((c) => !cropLock(s, c.id)).map((c) => c.id)).toEqual(['potato', 'flax', 'glimmerleaf']);
  s.discovered = [...ALL_DISCOVERIES]; // the family map finds the coast before there's a bridge to it
  expect(cropLock(s, 'wheat')).toBeNull();
  expect(cropLock(s, 'tomato')).toBe('Needs the river bridge');
  expect(cropLock(s, 'dragonroot')).toBe('Needs the old way cleared');
  s.projects = ['bridge', 'highPass', 'ashRoad', 'oldWay'];
  expect(Object.keys(CROP_AREA).filter((k) => cropLock(s, k as 'wheat'))).toEqual([]);
});

it('cooking gives 1.4x the level curve\'s XP per cook (2026-12-15)', async () => {
  const { cookXp, levelCost, COOK_XP_MULT } = await import('../src/core/formulas');
  expect(COOK_XP_MULT).toBe(1.4);
  expect(cookXp(15)).toBeCloseTo((levelCost(15) / 80) * 1.4, 9);
  expect(cookXp(5, 1.25)).toBeCloseTo((levelCost(5) / 80) * 1.25 * 1.4, 9);
});

it("a far area's crop needs that area found, not only the Farming level (2026-12-04)", async () => {
  const { cropFound, setBedCrop } = await import('../src/core/engine');
  const { newGame } = await import('../src/core/state');
  const { xpForLevel } = await import('../src/core/formulas');
  const s = newGame(0);
  s.xp.farming = xpForLevel(50);
  s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }];
  expect(cropFound(s, 'potato')).toBe(true);
  expect(cropFound(s, 'cloudberries')).toBe(false);
  expect(setBedCrop(s, 0, 'cloudberries')).toBe('Needs the high pass stabilised');
  s.bank.cloudberries = 5; // holding some isn't enough (2026-12-18)
  expect(cropFound(s, 'cloudberries')).toBe(false);
  s.projects.push('highPass');
  expect(setBedCrop(s, 0, 'cloudberries')).toBe('Explore Mistmere first');
  s.discovered.push('mithrilOre'); // something found at Mistmere
  expect(cropFound(s, 'cloudberries')).toBe(true);
  expect(setBedCrop(s, 0, 'cloudberries')).toBe('Needs at least a Cobalt hoe'); // the hoe (2026-12-10)
  s.tools.hoe = { tier: 5, plus: 0 };
  expect(setBedCrop(s, 0, 'cloudberries')).toBeNull();
});
