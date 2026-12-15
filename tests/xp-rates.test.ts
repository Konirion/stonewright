// Levels and XP: Speeds (2026-12-14). Every repeatable activity's XP per second, against plain gathering at its tier (= 1).
import { describe, expect, it } from 'vitest';
import { CROPS, DISHES, NODES, RECIPES } from '../src/core/data';
import { actionTime, cookBaseTime, cookXp, gatherBaseTime, gatherXp, rungForLevel, xpPerAction } from '../src/core/formulas';
import { ANVIL_SPEED, FORGE_XP, SMELT_SPEED, isSmelt } from '../src/core/engine';

const plain = (rung: number): number => xpPerAction(rung) / actionTime(6, rung);
const nodeRate = (id: string): number => { const n = NODES.find((x) => x.id === id)!; return gatherXp(n) / gatherBaseTime(n) / plain(n.rung); };
const recipeRate = (id: string): number => {
  const r = RECIPES.find((x) => x.id === id)!;
  const forged = r.skill === 'smithing' && r.station === 'anvil';
  const time = actionTime(r.base, r.rung) / (isSmelt(r) ? SMELT_SPEED : 1) / (forged ? ANVIL_SPEED : 1);
  return (xpPerAction(r.rung) * (r.xpMult ?? 1) * (forged ? FORGE_XP : 1)) / time / plain(r.rung);
};
const dishRate = (d: (typeof DISHES)[number]): number => cookXp(d.level, d.xpMult) / cookBaseTime(d) / plain(rungForLevel(d.level));

describe('XP rates make sense next to each other', () => {
  it('gathering stays within about a fifth of plain, and the metal ores are plain', () => {
    for (const n of NODES) { expect(nodeRate(n.id), n.id).toBeGreaterThan(0.85); expect(nodeRate(n.id), n.id).toBeLessThan(1.25); }
    for (const id of ['bronzeOre', 'ironOre', 'titaniumOre', 'cobaltOre', 'mithrilOre', 'adamantineOre', 'orichalcumOre', 'seamOre']) expect(nodeRate(id), id).toBeCloseTo(1, 9);
  });

  it('nothing made pays less than half of plain gathering or more than about twice it', () => {
    for (const r of RECIPES) { expect(recipeRate(r.id), r.id).toBeGreaterThanOrEqual(0.5 - 1e-9); expect(recipeRate(r.id), r.id).toBeLessThan(2.15); }
    for (const d of DISHES) { expect(dishRate(d), d.id).toBeGreaterThan(0.7); expect(dishRate(d), d.id).toBeLessThan(1.55); } // 1.3 until Cooking XP went up (2026-12-15)
    for (const c of CROPS) { expect(c.xpMult ?? 1).toBeGreaterThanOrEqual(0.9); expect(c.xpMult ?? 1).toBeLessThanOrEqual(1.2); }
  });

  it('leather pays 10.8 XP, under silver jewellery; rarer inputs pay more', () => {
    expect(xpPerAction(2) * 3).toBeCloseTo(10.8, 1);
    expect(recipeRate('tan-leather')).toBeCloseTo(1.2, 9);
    expect(recipeRate('tan-leather')).toBeLessThan(recipeRate('silver-jewelry'));
    expect(recipeRate('cut-diamond')).toBeGreaterThan(recipeRate('cut-sapphire'));
    expect(recipeRate('potion-learning-glimmerleaf')).toBeGreaterThan(recipeRate('brew-glimmerleaf'));
    expect(recipeRate('gear-iron-body')).toBeGreaterThan(recipeRate('forge-nails'));
  });

  it('a later method for the same thing is never worse XP an hour', () => {
    const perSec = (id: string): number => { const n = NODES.find((x) => x.id === id)!; return gatherXp(n) / gatherBaseTime(n); };
    for (const [a, b] of [['softwood', 'hillPines'], ['hardwood', 'coastOaks'], ['salmon', 'mouthSalmon'], ['ironOre', 'deepIron'], ['coal', 'cinderSeam']]) expect(perSec(b), b).toBeGreaterThan(perSec(a));
  });
});
