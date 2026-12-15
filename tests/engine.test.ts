import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { UNDER_TIER_PENALTY, upgradeBuildingLevel, recipeTime, recipeById, recipeLock, toolCraftLock, build, craftTool, gatherTime, have, level, nodeById, nodeLock, setJob, tick, upgradeStorehouse } from '../src/core/engine';
import { newGame as freshGame } from '../src/core/state';
import { catchUp } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const runGather = (s: ReturnType<typeof newGame>, node: string, seconds: number) => {
  setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
  tick(s, seconds);
  setJob(s, null);
  tick(s, 120); // walk home and deposit
};

describe('Bronze age bootstrap', () => {
  it('the Smithy opens the Iron age (a gear set does not), and gear gives one action of XP per bar', () => {
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    s.tools.pickaxe = { tier: 1, plus: 0 }; // the First Forge quest also asks for a Bronze pickaxe
    s.xp.smithing = 1e6; // Smithing well past 10
    s.bank = { bronzeBar: 24 };
    expect(recipeLock(s, recipeById('smelt-iron'))).toMatch(/smithy/);
    expect(toolCraftLock(s, 'pickaxe', 2)).toMatch(/smithy/);
    const xp0 = s.xp.smithing;
    for (const piece of ['weapon', 'body', 'shield', 'helm']) {
      setJob(s, { kind: 'craft', recipe: `gear-bronze-${piece}`, t: 0 });
      tick(s, 12 * 10);
      setJob(s, null);
    }
    expect(have(s, 'bronzeBar')).toBe(0);
    expect(s.xp.smithing - xp0).toBeCloseTo(24 * 150 / 80 * 1.2 * 1.2, 6); // forging gives 20% more XP (2026-12-03), and gear 20% more again (2026-12-14)
    expect(s.trials).not.toContain('bronze'); // a set is just gear now
    s.discovered.push('bronzeOre');
    s.bank = { bronzeBar: 30, rivets: 40, planks: 60, bricks: 40, stone: 100 };
    expect(raiseProject(s, 'smithy')).toBeNull();
    expect(s.trials).toContain('bronze');
    expect(recipeLock(s, recipeById('smelt-iron'))).toBeNull();
    expect(recipeById('gear-iron-weapon').inputs).toEqual({ ironBar: 8, bronzeBar: 2 });
  });

  it('building levels speed the work done there; Construction only gates building it (2026-12-06)', () => {
    const s = newGame(0);
    s.bank = { softwood: 150, rivets: 50 };
    s.buildings.sawpit = true;
    const saw = recipeById('saw-softwood');
    const before = recipeTime(s, saw);
    expect(upgradeBuildingLevel(s, 'sawpit')).toBeNull();
    expect(recipeTime(s, saw)).toBeCloseTo(before / 1.015, 6);
    expect(upgradeBuildingLevel(s, 'sawpit')).toBeNull(); // level 2 at Construction 1 (it needed Construction 2 before)
    expect(upgradeBuildingLevel(s, 'anvil')).toMatch(/Not built/);
  });

  it('old saves turn workbench levels into building levels and tool +levels', async () => {
    const { deserialize, serialize } = await import('../src/core/state');
    const old = newGame(0) as unknown as Record<string, unknown>;
    old.workbench = { ...(old.workbench as object), smithing: 6, cooking: 2, mining: 10 };
    (old.tools as Record<string, { tier: number; plus: number }>).pickaxe = { tier: 2, plus: 3 };
    delete old.buildingLevels; delete old.toolsV;
    const s = deserialize(serialize(old as never))!;
    expect(s.buildingLevels).toMatchObject({ furnace: 6, anvil: 6, kitchen: 2 });
    expect(s.tools.pickaxe.plus).toBe(8); // old +9, then tool levels: an Iron pickaxe takes 8
  });

  it('the kiln burns 5 logs into 5 charcoal per action and stops when logs run out', () => {
    const s = newGame(0);
    s.buildings.furnace = true;
    s.bank = { softwood: 12 };
    setJob(s, { kind: 'craft', recipe: 'charcoal', t: 0 });
    tick(s, 12 * 5);
    expect(have(s, 'charcoal')).toBe(10);
    expect(have(s, 'softwood')).toBe(2);
    expect(s.job).toBeNull();
  });

  it('coal is the Steel age resource: Mining 20, area 3', () => {
    const s = newGame(0);
    expect(nodeLock(s, nodeById('coal'))).toMatch(/Mining 20/);
    expect(nodeById('coal').rung).toBe(3);
  });

  it('can go from nothing to a Bronze pickaxe and Iron ore', () => {
    const s = newGame(0);
    expect(nodeLock(s, nodeById('ironOre'))).toMatch(/Mining 10/);
    runGather(s, 'stone', 900);
    runGather(s, 'clay', 600);
    runGather(s, 'softwood', 900);
    expect(build(s, 'furnace')).toBeNull();
    runGather(s, 'stone', 600);
    runGather(s, 'softwood', 900);
    expect(build(s, 'sawpit')).toBeNull();
    setJob(s, { kind: 'craft', recipe: 'saw-softwood', t: 0 });
    tick(s, 10 * 15 + 1);
    expect(Math.floor(have(s, 'planks'))).toBe(15);
    runGather(s, 'bronzeOre', 1200);
    runGather(s, 'softwood', 1200);
    setJob(s, { kind: 'craft', recipe: 'charcoal', t: 0 });
    tick(s, 10 * 6);
    expect(have(s, 'charcoal')).toBe(30);
    setJob(s, { kind: 'craft', recipe: 'smelt-bronze', t: 0 });
    tick(s, 8 * 20); // 8 s a heat: smelting is a third faster than listed (2026-12-03)
    expect(Math.floor(have(s, 'bronzeBar'))).toBe(20);
    expect(build(s, 'anvil')).toBeNull();
    expect(craftTool(s, 'pickaxe', 1)).toBeNull();
    expect(s.tools.pickaxe.tier).toBe(1);
    s.xp.mining = 1e9;
    expect(nodeLock(s, nodeById('ironOre'))).toBeNull();
  });

  it('tool rule: same tier full speed, one below x4, two below locked', () => {
    const s = newGame(0);
    s.xp.mining = 1e9;
    const iron = nodeById('ironOre');
    s.tools.pickaxe = { tier: 1, plus: 0 };
    const slow = gatherTime(s, iron);
    s.tools.pickaxe = { tier: 2, plus: 0 };
    expect(nodeLock(s, iron)).toBeNull();
    expect(slow / gatherTime(s, iron)).toBeCloseTo(UNDER_TIER_PENALTY * 1.15, 5); // Iron tool also has 1.15 power
    s.tools.pickaxe = { tier: 0, plus: 0 }; // Worn counts as tier 1
    expect(nodeLock(s, iron)).toBeNull();
    expect(nodeLock(s, { ...iron, rung: 3 })).toMatch(/Needs at least/);
    expect(gatherTime(s, nodeById('bronzeOre'))).toBeCloseTo(6 / 0.8, 5);
  });

  it('pack-and-trip efficiency matches the formula with pockets', () => {
    const s = newGame(0);
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    const cycle = 10 * gatherTime(s, nodeById('stone')) + 20; // close enough at level 1
    tick(s, cycle * 10 + 0.01);
    expect(have(s, 'stone')).toBeGreaterThan(95);
    expect(have(s, 'stone')).toBeLessThan(105);
    expect(level(s, 'mining')).toBeGreaterThan(1);
  });

  it('raw items are capped and the overflow is counted', () => {
    const s = newGame(0);
    s.bank.stone = 199;
    s.pack.stone = 10;
    s.job = { kind: 'gather', node: 'stone', phase: 'back', t: 0, then: null };
    tick(s, 20);
    expect(have(s, 'stone')).toBe(200);
    expect(Math.round(s.lostToCap)).toBe(9);
    s.bank = { stone: 100, planks: 100 };
    expect(upgradeStorehouse(s, 'ore')).toBeNull();
    expect(s.storehouse.ore).toBe(1);
  });

  it('offline catch-up stops at 4 hours', () => {
    const s = newGame(0);
    s.storehouse.ore = 40;
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    const simulated = catchUp(s, 10 * 3600 * 1000);
    expect(simulated).toBe(4 * 3600);
    expect(s.lastTick).toBe(10 * 3600 * 1000);
  });
});

describe('The 2-second action floor', () => {
  it('stops actions at 2 s and turns the extra speed into yield, at the same rate', async () => {
    const { MIN_ACTION_S, floorMult, gatherTime, gatherYield, nodeById, setJob, tick } = await import('../src/core/engine');
    const { newGame } = await import('../src/core/state');
    const s = newGame(0);
    s.tools.pickaxe = { tier: 5, plus: 60 }; // absurdly fast, well under the floor
    const n = nodeById('stone');
    const raw = gatherTime(s, n);
    expect(raw).toBeLessThan(MIN_ACTION_S);
    expect(floorMult(raw)).toBeCloseTo(MIN_ACTION_S / raw, 9);
    s.dropMode = true; // no trips: every second is gathering
    setJob(s, { kind: 'gather', node: 'stone', phase: 'gather', t: 0 });
    while (s.job?.kind === 'gather' && s.job.phase !== 'gather') tick(s, 0.5); // the walk out comes first
    if (s.job?.kind === 'gather') s.job.t = 0;
    const before = s.tally.stone ?? 0;
    const y = gatherYield(s, n);
    s.xp.mining = 1e12; // level 99 (the cap) from the start, so the yield bonus doesn't change mid-test
    const y100 = gatherYield(s, n);
    tick(s, 600);
    const got = (s.tally.stone ?? 0) - before;
    const actions = Math.floor(600 / MIN_ACTION_S);
    expect(y100).toBeGreaterThan(y);
    expect(got).toBeCloseTo(actions * floorMult(gatherTime(s, n)) * y100, 3); // same items as 600 / raw actions
  });
});

describe('Building level costs (2026-12-06)', () => {
  it('each building has its own recipe, growing 1.15x a level, walled by the Storehouse, not by Construction', async () => {
    const { buildingLevelCost, BUILDING_MAX_LEVEL } = await import('../src/core/data');
    const { buildingLevelLock } = await import('../src/core/engine');
    expect(BUILDING_MAX_LEVEL).toBe(40);
    expect(buildingLevelCost('furnace', 0)).toEqual({ stone: 20, clay: 15, bronzeBar: 4 });
    expect(buildingLevelCost('firepit', 3)).toEqual(buildingLevelCost('kitchen', 3)); // one level for both
    expect(buildingLevelCost('furnace', 10).stone).toBe(Math.ceil(20 * 1.15 ** 10));
    const s = newGame(0);
    s.buildings.furnace = true;
    expect(buildingLevelLock(s, 'furnace')).toBeNull(); // Construction 1 is enough: it only gates building it
    s.buildingLevels = { furnace: 25 }; // level 26 asks for about 660 stone; a new Storehouse holds 200
    expect(buildingLevelLock(s, 'furnace')).toMatch(/Needs a bigger Storehouse: it holds 200 stone, this needs \d/);
    s.buildings.sawpit = true;
    s.buildingLevels = { sawpit: 40 };
    expect(upgradeBuildingLevel(s, 'sawpit')).toMatch(/Top level/);
  });
});

describe('Storehouse level costs (2026-12-06)', () => {
  it('follow a material ladder, with a small extra of each store\'s own', async () => {
    const { storehouseCost } = await import('../src/core/data');
    expect(storehouseCost('ore', 0)).toEqual({ stone: 20, planks: 8 });
    expect(storehouseCost('ore', 11).leather).toBeUndefined(); // ore crates: leather straps from level 13 (2026-12-06; was 8)
    expect(storehouseCost('ore', 12).leather).toBe(3);
    expect(storehouseCost('timber', 3).cord).toBe(3); // lumber racks: cord from level 4...
    expect(storehouseCost('timber', 21).rope).toBe(3); // ...then rope from 22
    expect(storehouseCost('fish', 2).charcoal).toBe(3); // fish barrels: charcoal for pitch
    expect(storehouseCost('farm', 3).bricks).toBe(3); // crop bins: bricks
    expect(Object.keys(storehouseCost('ore', 29))).toEqual(['stone', 'planks', 'leather']); // its own recipe at every level (2026-12-06)
    expect(storehouseCost('ore', 10).stone).toBe(Math.ceil(20 * 1.15 ** 10));
    expect(storehouseCost('ore', 39).leather!).toBeLessThanOrEqual(25); // the extra stays small
  });
});
