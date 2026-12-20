import { deserialize, serialize } from '../src/core/state';
import { RECIPES } from '../src/core/data';
import { recipeById } from '../src/core/engine';
import { buildProject } from '../src/core/town';
import { describe, expect, it } from 'vitest';
import {
  build, buildingLock, craftPack, craftRing, gatherTime, gatherYield, have, hirelingCarry, hirelingRate, level, nodeById,
  packCapacity, packLock, setBuff, setJob, stepDuration, tick, upgradeRing, upgradeWorkshop, wearRing,
} from '../src/core/engine';
import { ringUpgradeCost, workshopCost } from '../src/core/data';
import { earlyXpBoost, tripTime, xpForLevel, xpPerAction } from '../src/core/formulas';
import { GameState, newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

function crafter(): GameState {
  const s = newGame(0);
  s.seed = 2;
  s.buildings = { furnace: true, anvil: true, sawpit: true, plot: true };
  s.xp.construction = s.xp.crafting = s.xp.mining = s.xp.smithing = s.xp.farming = 1e6;
  s.bank = {
    steelBar: 10, ironBar: 10, hardPlanks: 100, cord: 200, rivets: 5000, hinges: 100, silverBar: 50, goldBar: 50, cutSapphire: 2, cutEmerald: 1,
    planks: 5000, nails: 5000, gears: 5000, bricks: 100, pipes: 40, stone: 200,
  };
  return s;
}

describe('Crafting', () => {
  it('the Bench (Iron age) needs Construction 5, iron bars and planks, and opens packs', () => {
    expect(buildingLock(newGame(0), 'bench')).toMatch(/Anvil/);
    const s = crafter();
    expect(packLock(s, 'satchel')).toMatch(/Bench/);
    expect(build(s, 'bench')).toBeNull();
    expect(craftPack(s, 'satchel')).toBeNull();
    expect(packCapacity(s)).toBe(20);
    expect(craftPack(s, 'backpack')).toBeNull();
    expect(craftPack(s, 'packFrame')).toBeNull();
    expect(packCapacity(s)).toBe(80);
  });

  it("rings: one worn at a time; Hauler's carry, Wayfarer's trips, Prospector's yield; +n upgrades", () => {
    const s = crafter();
    build(s, 'bench');
    craftPack(s, 'packFrame');
    expect(craftRing(s, 'hauler')).toBeNull();
    expect(s.ringOn).toBe('hauler');
    expect(packCapacity(s)).toBe(Math.floor(80 * 1.02));
    expect(craftRing(s, 'wayfarer')).toBeNull();
    expect(craftRing(s, 'prospector')).toBeNull();
    wearRing(s, 'wayfarer');
    expect(packCapacity(s)).toBe(80);
    const job = { kind: 'gather' as const, node: 'stone', phase: 'out' as const, t: 0 };
    expect(stepDuration(s, job)).toBeCloseTo((tripTime(1) / 2) * 0.98, 6);
    wearRing(s, 'prospector');
    const y0 = gatherYield(s, nodeById('stone'));
    s.bank.coal = 100; // +1 also takes coal (2026-12-03)
    expect(upgradeRing(s, 'prospector')).toBeNull();
    expect(s.bank.goldBar).toBe(50 - 3 - ringUpgradeCost(0));
    expect(gatherYield(s, nodeById('stone')) - y0).toBeCloseTo(0.02 * 0.15, 9); // 15% of base a level (2026-12-03)
    expect(ringUpgradeCost(0)).toBe(4);
    expect(ringUpgradeCost(10)).toBe(Math.ceil(4 * 1.25 ** 10));
  });

  it('sapphires drop while mining tier-3 nodes from Mining 26, guaranteed by the 800th action', () => {
    const s = crafter();
    s.sapphirePity = 790; // 10 swings short of the guarantee
    s.tools.pickaxe = { tier: 3, plus: 0 };
    s.packId = 'packFrame';
    s.storehouse.ore = 30;
    setJob(s, { kind: 'gather', node: 'coal', phase: 'out', t: 0 });
    tick(s, 15 * gatherTime(s, nodeById('coal')) + 400);
    expect(have(s, 'sapphire')).toBeGreaterThanOrEqual(1);
  });
});

describe('Workshop', () => {
  it('Mentors add rate, Harnesses carry; each track has its own materials, growing 1.15x a level (2026-12-06)', () => {
    const s = crafter();
    expect(upgradeWorkshop(s, 'mentors')).toMatch(/Workshop/);
    expect(buildProject(s, 'workshop')).toBeNull(); // a town project since 2026-12-02
    s.bank.bricks = 1000; s.bank.silverJewelry = 100; s.bank.clay = 150; // Mentors are paid in bricks and jewelry, and clay since 2026-12-06
    const r0 = hirelingRate(s);
    for (let i = 0; i < 4; i++) expect(upgradeWorkshop(s, 'mentors')).toBeNull();
    expect(hirelingRate(s) - r0).toBeCloseTo(4 * 0.01, 9); // +1 point a level (2026-12-06)
    s.workshop.harness = 20;
    expect(hirelingCarry(s)).toBe(24); // +20% at level 20 (the top is 40 since 2026-12-06)
    // Each track in its own materials (2026-12-01).
    expect(Object.keys(workshopCost('racks', 0))).toEqual(['planks', 'rivets', 'hardwood']); // and a raw item since 2026-12-06
    expect(Object.keys(workshopCost('racks', 12))).toEqual(['planks', 'hardPlanks', 'rivets', 'nails', 'hinges', 'gears', 'hardwood']);
    expect(Object.keys(workshopCost('harness', 0))).toEqual(['cord', 'leather', 'flax']); // leather since 2026-12-16
    expect(Object.keys(workshopCost('mentors', 0))).toEqual(['bricks', 'silverJewelry', 'clay']);
    expect(Object.keys(workshopCost('mentors', 10))).toEqual(['bricks', 'firebricks', 'silverJewelry', 'goldJewelry', 'clay']);
    const total = (n: number) => Object.entries(workshopCost('racks', n)).filter(([k]) => k !== 'hardwood').reduce((a, [, b]) => a + (b ?? 0), 0);
    expect(total(0)).toBe(120);
    expect(total(10)).toBeGreaterThan(480); // 120 × 1.15^10 ≈ 485
    expect(total(10)).toBeLessThan(495);
  });
});

describe('Herblore', () => {
  function herbalist(): GameState {
    const s = crafter();
    expect(build(s, 'still')).toBeNull();
    return s;
  }

  it('brews (0.5 + 0.01 × Herblore) × 1.2^(tier − 1) doses per herb', () => {
    const s = herbalist();
    s.bank.glimmerleaf = 10;
    setJob(s, { kind: 'craft', recipe: 'brew-glimmerleaf', t: 0 });
    tick(s, 12 * 1.2 * 1 + 0.01);
    expect(have(s, 'doses')).toBeCloseTo((0.5 + 0.01 * level(s, 'herblore')) * 1.2, 9);
  });

  it('potions drain by strength, strongest first, then plain doses at strength I, then switch off', () => {
    const s = herbalist();
    s.bank.doses = 2;
    expect(setBuff(s, 'learning', true)).toBeNull();
    expect(setBuff(s, 'haste', true)).toBe('Needs Herblore 15');
    s.xp.herblore = 1e6;
    s.potions = { haste: [0, 2, 0, 0] };
    expect(setBuff(s, 'haste', true)).toBeNull();
    const job = { kind: 'craft' as const, recipe: 'saw-softwood', t: 0 };
    expect(stepDuration(s, job)).toBeCloseTo(10 / 1.03, 6);
    const xp0 = s.xp.mining;
    s.xp.mining = 0;
    s.bank.stone = 0;
    s.job = { kind: 'gather', node: 'stone', phase: 'gather', t: 0 }; // already at the node
    tick(s, gatherTime(s, nodeById('stone')) + 0.01);
    expect(s.xp.mining).toBeCloseTo(0.8 * xpPerAction(1) * 1.02 * earlyXpBoost(1), 9); // level 1: the early boost doubles it
    s.xp.mining = xp0;
    setJob(s, null);
    tick(s, 3600); // an hour: 2 doses of Haste II, and one plain dose for Learning
    expect(s.potions.haste![1]).toBe(0);
    expect(have(s, 'doses')).toBeGreaterThan(0.9);
    expect(stepDuration(s, job)).toBeCloseTo(10 / 1.02, 6); // Haste is on plain doses now
    tick(s, 3600);
    expect(have(s, 'doses')).toBe(0);
    expect(s.buffs).toEqual({});
  });

  it('a save from before potions keeps its doses at the strength its buffs ran at', () => {
    const s = herbalist();
    s.xp.herblore = xpForLevel(87);
    s.bank.doses = 70;
    s.buffs = { haste: 3, harvest: 2 };
    const raw = JSON.parse(serialize(s)); delete raw.potions;
    raw.job = { kind: 'craft', recipe: 'brew-emberthyme-fang', t: 0 };
    const d = deserialize(JSON.stringify(raw))!;
    expect(d.potions!.haste).toEqual([0, 0, 0, 40]); // 4 an hour against 3
    expect(d.potions!.harvest).toEqual([0, 0, 30, 0]);
    expect(have(d, 'doses')).toBe(0);
    expect((d.job as { recipe: string }).recipe).toBe('brew-emberthyme');
    expect(deserialize(serialize(d))!.potions).toEqual(d.potions); // only once
    raw.buffs = {};
    expect(have(deserialize(JSON.stringify(raw))!, 'doses')).toBe(70); // nothing on: they stay plain
  });

  it('every potion is a herb and something added, and the herb sets the strength', () => {
    const p = RECIPES.filter((x) => x.potion);
    expect(p).toHaveLength(25);
    for (const x of p) expect(Object.keys(x.inputs)).toHaveLength(2);
    expect(recipeById('potion-learning-glimmerleaf')).toMatchObject({ level: 1, strength: 0, inputs: { glimmerleaf: 1, berries: 1 } });
    expect(recipeById('potion-haste-dragonroot')).toMatchObject({ level: 86, strength: 3 });
  });
});

describe('Chain targets', () => {
  it('a make job stops at the target you set', () => {
    const s = crafter();
    s.bank = {};
    s.crowns = 1e6;
    s.leadership = 2500;
    s.storehouse.timber = 10;
    s.projects.push('foreman');
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: { kind: 'chain', chain: 'make', item: 'planks', t: 0 }, pack: {}, unpaid: false, chainTarget: 25 });
    for (let i = 0; i < 60 * 6; i++) tick(s, 60);
    expect(have(s, 'planks')).toBeGreaterThanOrEqual(25);
    expect(have(s, 'planks')).toBeLessThan(27);
  });
});

describe('Herblore buffs are worth running', () => {
  it('each tier costs well under half of what it gives, brewing the herb its level opens', async () => {
    const { BUFF_TIERS, CROPS, RECIPES, PLANT_SECONDS, BED_YIELD } = await import('../src/core/data');
    const { actionTime, BASE_ACTION } = await import('../src/core/formulas');
    for (const t of BUFF_TIERS) {
      // The best plain brew at this tier's level (glimmerleaf needs Farming 10, so tier I is checked at Herblore 10).
      const lv = Math.max(10, t.herblore);
      const r = RECIPES.filter((x) => x.brewTier && !x.brewMult && x.level <= lv).sort((a, b) => b.brewTier! - a.brewTier!)[0];
      const herb = Object.keys(r.inputs)[0];
      const crop = CROPS.find((c) => c.id === herb)!;
      const perHerb = actionTime(BASE_ACTION.gather, crop.rung) + PLANT_SECONDS / BED_YIELD + actionTime(r.base, r.rung);
      const dosesPerHerb = (0.5 + 0.01 * lv) * 1.2 ** (r.brewTier! - 1);
      const share = (t.perHour * perHerb / dosesPerHerb) / 3600; // share of an hour spent keeping it running
      expect(share).toBeLessThan(t.effect / 2);
    }
  });
});

it("ring levels take the ring's metal, a gem and a material that fits it (2026-12-03)", async () => {
  const { RINGS, ringPlusCost, ringUpgradeCost } = await import('../src/core/data');
  const r = (id: string) => RINGS.find((x) => x.id === id)!;
  expect(ringPlusCost(r('hauler'), 0)).toEqual({ silverBar: 4, leather: 2 }); // +1: no gem
  expect(ringPlusCost(r('hauler'), 1)).toEqual({ silverBar: 5, leather: 3, cutSapphire: 1 }); // +2
  expect(ringPlusCost(r('wayfarer'), 10)).toEqual({ silverBar: ringUpgradeCost(10), rope: Math.ceil(3 * 1.2 ** 10), cutSapphire: 1 }); // +11
  expect(ringPlusCost(r('prospector'), 12).coal).toBe(Math.ceil(10 * 1.2 ** 12));
  expect(ringPlusCost(r('warrior'), 19)).toEqual({ goldBar: ringUpgradeCost(19), goblinEar: Math.ceil(2 * 1.2 ** 19), cutRuby: 1 });
});

it("emeralds: Mining 36 at tier-4 spots, cut at Crafting 40; the Scholar's Ring adds XP (2026-12-03)", async () => {
  const { EMERALD, RECIPES, RINGS, ringPlusCost } = await import('../src/core/data');
  const { addXp, craftRing } = await import('../src/core/engine');
  expect(EMERALD).toMatchObject({ mining: 36, minRung: 4 });
  expect(RECIPES.find((r) => r.id === 'cut-emerald')).toMatchObject({ level: 40, inputs: { emerald: 1 }, outputs: { cutEmerald: 1 } });
  expect(RINGS.find((r) => r.id === 'prospector')!.cost).toEqual({ goldBar: 3, cutEmerald: 1 });
  expect(ringPlusCost(RINGS.find((r) => r.id === 'prospector')!, 1).cutEmerald).toBe(1);
  expect(ringPlusCost(RINGS.find((r) => r.id === 'scholar')!, 1)).toEqual({ goldBar: 5, cutStone: 5, cutDiamond: 1 });
  const s = crafter();
  build(s, 'bench');
  s.bank.cutDiamond = 1;
  expect(craftRing(s, 'scholar')).toBeNull();
  const x0 = s.xp.mining;
  addXp(s, 'mining', 100);
  expect(s.xp.mining - x0).toBeCloseTo(101, 6); // +1% XP
});

it('Smithing levels sometimes save a smelt its fuel; Crafting levels sometimes double a craft and its XP (2026-12-03)', async () => {
  const { fuelSaveChance, craftDoubleChance, setJob, tick, level } = await import('../src/core/engine');
  const s = crafter();
  expect(fuelSaveChance(s)).toBeCloseTo(0.0025 * level(s, 'smithing'), 9);
  expect(craftDoubleChance(s)).toBeCloseTo(0.0025 * level(s, 'crafting'), 9);
  s.bank = { bronzeOre: 1000, charcoal: 1000 };
  setJob(s, { kind: 'craft', recipe: 'smelt-bronze', t: 0 });
  tick(s, 8 * 400 + 1); // 400 heats
  const bars = have(s, 'bronzeBar');
  const used = 1000 - have(s, 'charcoal');
  expect(bars).toBeGreaterThan(390);
  const save = fuelSaveChance(s);
  expect(used / bars).toBeGreaterThan(1 - save - 0.07); // about that share of heats burn nothing
  expect(used / bars).toBeLessThan(1 - save + 0.07);
});

it('marshmint: grown from Farming 20, brewed from Herblore 15 (2026-12-03)', async () => {
  const { CROPS, RECIPES } = await import('../src/core/data');
  expect(CROPS.find((c) => c.id === 'marshmint')).toMatchObject({ level: 20, rung: 3, use: 'Potions' });
  expect(RECIPES.find((r) => r.id === 'brew-marshmint')).toMatchObject({ level: 15, brewTier: 3, inputs: { marshmint: 1 } });
  // Herblore steps up often before 30.
  const steps = [...new Set(RECIPES.filter((r) => r.skill === 'herblore' && r.level < 30).map((r) => r.level))].sort((a, b) => a - b);
  expect(steps).toEqual([1, 8, 15, 20, 22, 24, 28]);
});

describe('Upgrade costs (2026-12-06)', () => {
  it('old saves keep half their Workshop levels, rounded up', async () => {
    const { deserialize, newGame, serialize } = await import('../src/core/state');
    const s = newGame(0);
    s.workshop = { racks: 5, harness: 40, mentors: 0 };
    const raw = JSON.parse(serialize(s));
    delete raw.workshopV;
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.workshop).toEqual({ racks: 3, harness: 20, mentors: 0 });
    expect(deserialize(serialize(back))!.workshop).toEqual({ racks: 3, harness: 20, mentors: 0 }); // only once
  });

  it('the Strongroom costs 1.4x a level, as its space grows', async () => {
    const { strongroomCost, strongroomCap } = await import('../src/core/legacy');
    expect(strongroomCost(0).crowns).toBe(10000);
    expect(strongroomCost(9).crowns).toBe(Math.round(10000 * 1.4 ** 9)); // about 207,000 (was 5 million)
    expect(strongroomCap(10) / strongroomCap(9)).toBeCloseTo(1.4, 1);
  });

  it('Family know-how makes repeat upgrades cheaper, more so at higher levels', async () => {
    const { newGame } = await import('../src/core/state');
    const { workshopCost_ } = await import('../src/core/engine');
    const { buyHeirloom } = await import('../src/core/legacy');
    const s = newGame(0);
    s.workshop.harness = 15;
    const before = workshopCost_(s, 'harness');
    s.legacy.held = 100;
    expect(buyHeirloom(s, 'knowhow')).toBeNull();
    const after = workshopCost_(s, 'harness');
    const sum = (c: object) => Object.values(c).reduce((a: number, b) => a + (b as number), 0);
    expect(sum(after) / sum(before)).toBeCloseTo(0.9925 ** 15, 2);
    s.workshop.harness = 0;
    expect(workshopCost_(s, 'harness')).toEqual({ cord: 102, leather: 3, flax: 20 }); // level 1 is the same
  });

  it('a full store whose next level you can pay for says so', async () => {
    const { newGame } = await import('../src/core/state');
    const { storehouseNudge } = await import('../src/core/nudges');
    const { itemCap } = await import('../src/core/engine');
    const s = newGame(0);
    expect(storehouseNudge(s)).toBeNull();
    s.bank.stone = itemCap(s, 'stone')!;
    s.bank.planks = 100;
    expect(storehouseNudge(s)).toMatch(/stone store is full .* next Storehouse level/);
    s.bank.planks = 0;
    expect(storehouseNudge(s)).toBeNull(); // can't pay for it: say nothing
  });
});
