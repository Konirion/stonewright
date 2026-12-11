import { describe, expect, it } from 'vitest';
import {
  actionTime, coalPerBar, haulEfficiency, levelCost, levelFromXp, orePerBar, rungForLevel,
  smeltActionTime, smeltSlicesPerBar, storageCap, toolPower, xpForLevel, xpPerAction,
} from '../src/core/formulas';

// Same model as sim/sim2.py hours(): sum over levels of actions × action time, at 85% efficiency.
function hours(level: number, base: number, e = 0.85): number {
  let s = 0;
  for (let L = 1; L < level; L++) {
    const t = rungForLevel(L);
    s += (levelCost(L) / xpPerAction(t)) * actionTime(base, t);
  }
  return s / e / 3600;
}
const r1 = (x: number) => Math.round(x * 10) / 10;

describe('Levels and XP (matches sim2.py)', () => {
  it('total XP to 100 is about 2.57 million', () => {
    expect(Math.round(xpForLevel(100) / 10000) / 100).toBe(2.57);
    expect(Math.round(xpForLevel(99) / 10000) / 100).toBe(2.39); // the cap: 99
  });
  it('a new tier starts at 80 actions per level', () => {
    for (const L of [1, 10, 20, 50, 90]) expect(Math.round(levelCost(L) / xpPerAction(rungForLevel(L)))).toBe(80);
    expect(Math.round(levelCost(9) / xpPerAction(1))).toBe(143);
  });
  it('hours-to-level table', () => {
    expect([10, 20, 30, 50, 100].map((l) => Math.round(hours(l, 6) * 10) / 10)).toEqual([1.9, 4.6, 7.8, 16.2, 57.3]);
    expect(Math.round(hours(100, 12))).toBe(115);
    expect(Math.round(hours(100, 15))).toBe(143);
    expect(Math.round(hours(100, 10))).toBe(96);
  });
  it('levelFromXp inverts xpForLevel', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(xpForLevel(10) - 0.01)).toBe(9);
    expect(levelFromXp(xpForLevel(10))).toBe(10);
    expect(levelFromXp(1e12)).toBe(99); // the cap (2026-12-01)
  });
});

describe('Tiers table', () => {
  it('ore and coal per bar', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 9].map((t) => r1(orePerBar(t)))).toEqual([1, 2, 5, 12, 30, 75, 200, 1200]);
    expect([1, 2, 3, 4, 5, 6, 7, 9].map(coalPerBar)).toEqual([1, 2, 8, 16, 48, 96, 256, 1280]);
  });
  it('smelting time per bar', () => {
    expect(r1(smeltActionTime(2) * smeltSlicesPerBar(2))).toBe(28.8);
    expect(r1((smeltActionTime(9) * smeltSlicesPerBar(9)) / 3600)).toBe(3.7);
  });
});

describe('Hauling and storage', () => {
  it('efficiency table', () => {
    expect(Math.round(haulEfficiency(20, 1) * 100)).toBe(86);
    expect(Math.round(haulEfficiency(20, 3) * 100)).toBe(84); // the valley stays quick
    expect(Math.round(haulEfficiency(40, 4) * 100)).toBe(82); // leaving it needs a backpack
    expect(Math.round(haulEfficiency(150, 6) * 100)).toBe(89); // Mistmere: a Handcart
    expect(Math.round(haulEfficiency(20, 10) * 100)).toBe(17);
    expect(Math.round(haulEfficiency(1500, 10) * 100)).toBe(94);
    expect(Math.round(haulEfficiency(10, 1) * 100)).toBe(75); // Pockets (review #2)
  });
  it('storage cap', () => {
    expect(storageCap(0)).toBe(200);
    expect(storageCap(27)).toBe(2049);
  });
  it('tool power is about 2.4x at +40', () => {
    expect(r1(toolPower(1, 32))).toBe(2); // tool levels: 32 at 3% (2026-12-10)
  });
});

describe('Item names with a count', () => {
  it('pluralise countable names and singularise plural ones', async () => {
    const { itemName } = await import('../src/core/data');
    expect(itemName('bronzeBar', 4)).toBe('Bronze bars');
    expect(itemName('bronzeBar', 1)).toBe('Bronze bar');
    expect(itemName('bronzeBody', 2)).toBe('Bronze platebodies');
    expect(itemName('ruby', 3)).toBe('Rubies');
    expect(itemName('softwood', 1)).toBe('Softwood log');
    expect(itemName('softwood', 20)).toBe('Softwood logs');
    expect(itemName('clay', 20)).toBe('Clay'); // a mass noun stays as it is
    expect(itemName('bricks', 1)).toBe('Brick');
  });
});
