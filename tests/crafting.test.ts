import { describe, expect, it } from 'vitest';
import {
  build, buildingLock, craftPack, craftRing, gatherTime, gatherYield, have, hirelingCarry, hirelingRate, level, nodeById,
  packCapacity, packLock, setBuff, setJob, stepDuration, tick, upgradeRing, upgradeWorkshop, wearRing,
} from '../src/core/engine';
import { ringUpgradeCost, workshopCost } from '../src/core/data';
import { earlyXpBoost, tripTime, xpPerAction } from '../src/core/formulas';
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
    steelBar: 10, ironBar: 10, hardPlanks: 100, cord: 200, rivets: 5000, hinges: 100, silverBar: 50, goldBar: 50, cutSapphire: 2,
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
    expect(upgradeRing(s, 'prospector')).toBeNull();
    expect(s.bank.goldBar).toBe(50 - 3 - ringUpgradeCost(0));
    expect(gatherYield(s, nodeById('stone')) - y0).toBeCloseTo(0.02 * 0.05, 9);
    expect(ringUpgradeCost(0)).toBe(2);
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
  it('Mentors add rate, Harnesses carry; costs grow 1.15x and move up the part tiers', () => {
    const s = crafter();
    expect(upgradeWorkshop(s, 'mentors')).toMatch(/Workshop/);
    expect(build(s, 'workshop')).toBeNull();
    const r0 = hirelingRate(s);
    for (let i = 0; i < 4; i++) expect(upgradeWorkshop(s, 'mentors')).toBeNull();
    expect(hirelingRate(s) - r0).toBeCloseTo(4 * 0.0025, 9);
    s.workshop.harness = 40;
    expect(hirelingCarry(s)).toBe(22);
    expect(Object.keys(workshopCost(0))).toEqual(['planks', 'rivets']);
    expect(Object.keys(workshopCost(12))).toEqual(['planks', 'rivets', 'nails', 'hinges', 'gears']);
    const total = (n: number) => Object.values(workshopCost(n)).reduce((a, b) => a + (b ?? 0), 0);
    expect(total(10)).toBeGreaterThan(1550);
    expect(total(10)).toBeLessThan(1700);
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

  it('buffs drain doses every minute and all switch off at 0; Learning adds XP, Haste speeds you up', () => {
    const s = herbalist();
    s.bank.doses = 3;
    expect(setBuff(s, 'learning', 0)).toBeNull();
    expect(setBuff(s, 'haste', 1)).toMatch(/Herblore 20/);
    s.xp.herblore = 1e6;
    expect(setBuff(s, 'haste', 1)).toBeNull();
    const job = { kind: 'craft' as const, recipe: 'saw-softwood', t: 0 };
    expect(stepDuration(s, job)).toBeCloseTo(12 / 1.02, 6);
    const xp0 = s.xp.mining;
    s.xp.mining = 0;
    s.bank.stone = 0;
    s.job = { kind: 'gather', node: 'stone', phase: 'gather', t: 0 }; // already at the node
    tick(s, gatherTime(s, nodeById('stone')) + 0.01);
    expect(s.xp.mining).toBeCloseTo(xpPerAction(1) * 1.01 * earlyXpBoost(1), 9); // level 1: the early boost doubles it
    s.xp.mining = xp0;
    setJob(s, null);
    tick(s, 2 * 60); // 2.6 doses a minute
    expect(have(s, 'doses')).toBe(0);
    expect(s.buffs).toEqual({});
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
