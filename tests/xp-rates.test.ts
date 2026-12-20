// Levels and XP: Speeds (2026-12-14). Every repeatable activity's XP per second, against plain gathering at its tier (= 1).
import { describe, expect, it } from 'vitest';
import { CROPS, DISHES, METALS, NODES, RECIPES, type SkillId } from '../src/core/data';
import { actionTime, cookBaseTime, cookXp, gatherBaseTime, gatherXp, rungForLevel, xpForLevel, xpPerAction } from '../src/core/formulas';
import { ANVIL_SPEED, FORGE_XP, SMELT_SPEED, addXp, isSmelt, nodeXp, recipeWall, recipeXp } from '../src/core/engine';
import { WALL_XP_STEP, oreWall } from '../src/core/star';
import { newGame } from '../src/core/state';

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
    for (const n of NODES.filter((x) => !['cinderSeam', 'shark'].includes(x.id))) { expect(nodeRate(n.id), n.id).toBeGreaterThan(0.85); expect(nodeRate(n.id), n.id).toBeLessThan(1.25); }
    for (const id of ['bronzeOre', 'ironOre', 'titaniumOre', 'cobaltOre', 'mithrilOre', 'adamantineOre', 'orichalcumOre', 'seamOre']) expect(nodeRate(id), id).toBeCloseTo(1, 9);
  });

  it('the cinder seam gives 3 coal a swing, so about half the XP', () => expect(nodeRate('cinderSeam')).toBeCloseTo(0.45, 9));

  it('sharks pay less for their tier: no fish sits between them and crayfish, so they paid over four times as much (2026-12-19)', () => {
    expect(nodeRate('shark')).toBeCloseTo(0.4, 9);
    const perSec = (id: string) => { const n = NODES.find((x) => x.id === id)!; return gatherXp(n) / gatherBaseTime(n); };
    expect(perSec('shark') / perSec('crayfish')).toBeGreaterThan(1.05);
  });

  it('past level 80, metal ore teaches a fifth and forging three quarters, and coal as much as ever', () => {
    const s = newGame(0), low = newGame(0);
    s.xp.mining = s.xp.smithing = xpForLevel(80); low.xp.mining = low.xp.smithing = xpForLevel(80) - 1;
    const node = (id: string) => NODES.find((x) => x.id === id)!, bar = RECIPES.find((x) => x.id === 'smelt-iron')!;
    expect(nodeXp(s, node('ironOre')) / nodeXp(low, node('ironOre'))).toBeCloseTo(0.2, 9);
    expect(nodeXp(s, node('coal'))).toBe(nodeXp(low, node('coal')));
    expect(recipeXp(s, bar) / recipeXp(low, bar)).toBeCloseTo(0.75, 9);
  });

  it('past level 80, the slow skills teach twice as much, Woodcutting and Fishing half, and the rest as much as ever', () => {
    const gain = (k: SkillId, from: number) => { const s = newGame(0); s.xp[k] = xpForLevel(from); addXp(s, k, 100); return s.xp[k] - xpForLevel(from); };
    for (const k of ['cooking', 'farming', 'herblore'] as const) { expect(gain(k, 79), k).toBeCloseTo(100, 6); expect(gain(k, 80), k).toBeCloseTo(200, 6); }
    for (const k of ['woodcutting', 'fishing'] as const) { expect(gain(k, 79), k).toBeCloseTo(100, 6); expect(gain(k, 80), k).toBeCloseTo(50, 6); }
    for (const k of ['attack', 'defence', 'construction', 'crafting', 'magic'] as const) expect(gain(k, 80), k).toBeCloseTo(100, 6); // Magic's extra is for enchanting by hand only
  });

  it('a newer metal always pays more XP an hour than the one before, however much Legacy you have earned', () => {
    const s = newGame(0);
    for (const earned of [0, 30, 60, 90, 120, 160, 200, 250, 300, 1000]) {
      s.legacy.earned = earned;
      const ore = METALS.filter((m) => m.id !== 'steel').map((m) => m.ore as string).concat('seamOre').map((id) => { const n = NODES.find((x) => x.id === id)!; return nodeXp(s, n) / (gatherBaseTime(n) * oreWall(s, n)); });
      const bar = [...METALS.map((m) => `smelt-${m.id}`), 'smelt-seam'].map((id) => { const r = RECIPES.find((x) => x.id === id)!; return recipeXp(s, r) / (actionTime(r.base, r.rung) * recipeWall(s, r)); });
      for (const rates of [ore, bar]) rates.slice(1).forEach((x, i) => expect(x, `${earned} ${i}`).toBeGreaterThanOrEqual(rates[i] * WALL_XP_STEP - 1e-9));
    }
    for (const n of NODES) expect(nodeXp(s, n), n.id).toBe(gatherXp(n)); // and nothing is added once the slowness has gone
  });

  it('nothing made pays less than half of plain gathering or more than about twice it', () => {
    for (const r of RECIPES) { expect(recipeRate(r.id), r.id).toBeGreaterThanOrEqual(0.5 - 1e-9); expect(recipeRate(r.id), r.id).toBeLessThan(2.15); }
    for (const d of DISHES) { expect(dishRate(d), d.id).toBeGreaterThan(0.7); expect(dishRate(d), d.id).toBeLessThan(1.55); } // 1.3 until Cooking XP went up (2026-12-15)
    for (const c of CROPS) { expect(c.xpMult ?? 1).toBeGreaterThanOrEqual(0.9); expect(c.xpMult ?? 1).toBeLessThanOrEqual(c.rung >= 6 ? 2.4 : 1.2); } // the late crops pay double (2026-12-19)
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
