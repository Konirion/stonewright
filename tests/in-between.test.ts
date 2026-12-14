// In-between methods (2026-12-01): no long stretch of a skill without something new to train on.
import { expect, it } from 'vitest';
import { NODES, RECIPES } from '../src/core/data';
import { ALL_DISCOVERIES } from '../src/core/explore';

it('the farther spots give the same item at a higher tier, and exploring finds them', () => {
  const pairs: [string, string][] = [['hillPines', 'softwood'], ['coastOaks', 'hardwood'], ['mouthSalmon', 'salmon']];
  for (const [id, near] of pairs) {
    const n = NODES.find((x) => x.id === id)!;
    const base = NODES.find((x) => x.id === near)!;
    expect(n.item).toBe(base.item);
    expect(n.rung).toBe(base.rung + 1);
    expect(ALL_DISCOVERIES).toContain(id);
  }
});

it('Construction and Crafting have something new at 70, 80 and 90', () => {
  const at = (skill: string, lv: number) => RECIPES.some((r) => r.skill === skill && r.level >= lv && r.level < lv + 10);
  for (const lv of [80, 90]) expect(at('construction', lv)).toBe(true);
  for (const lv of [70, 80, 90]) expect(at('crafting', lv)).toBe(true);
});

it('every herb makes every potion, one tier above the plain brew for XP (glimmerleaf at the same tier)', () => {
  for (const r of RECIPES.filter((x) => x.brewTier && !x.brewMult)) {
    const f = RECIPES.find((x) => x.brewMult && x.brewTier === r.brewTier)!;
    expect(f).toBeDefined();
    expect(f.rung).toBe(r.brewTier === 2 ? r.rung : r.rung + 1);
  }
  // Every potion but Learning takes a drop from a fight.
  const cats = RECIPES.filter((x) => x.brewMult).map((x) => x.needsFound);
  expect(new Set(cats)).toEqual(new Set([undefined, 'bones', 'wolfFang', 'boarHide', 'goblinEar']));
});

it('potion buffs open one by one over Herblore 1 to 30, Learning first', async () => {
  const { BUFFS } = await import('../src/core/data');
  expect(BUFFS[0]).toMatchObject({ id: 'learning', herblore: 1 });
  const lv = BUFFS.map((b) => b.herblore);
  expect([...lv].sort((a, b) => a - b)).toEqual(lv);
  expect(Math.max(...lv)).toBe(30);
});

it('each buff tier has its own level, spread so something opens every few levels', async () => {
  const { BUFFS } = await import('../src/core/data');
  const all = BUFFS.flatMap((b) => b.tiers).sort((a, b) => a - b);
  expect(new Set(all).size).toBe(all.length); // no two on the same level
  for (let i = 1; i < all.length; i++) expect(all[i] - all[i - 1]).toBeLessThanOrEqual(8);
  for (const b of BUFFS) expect(b.tiers[0]).toBe(b.herblore);
});
