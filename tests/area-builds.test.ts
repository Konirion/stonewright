// Area builds and cut stone (2026-12-01; design doc: Town, Area builds).
import { describe, expect, it } from 'vitest';
import { PROJECTS, RECIPES, areaBuild } from '../src/core/data';
import { gatherTime, nodeById, recipeLock } from '../src/core/engine';
import { areaTripMult } from '../src/core/journal';
import { newGame } from '../src/core/state';
import { buildProject, projectLock } from '../src/core/town';
import { xpForLevel } from '../src/core/formulas';

describe('Area builds', () => {
  it('there is one for each of the ten areas, smaller than its age project', () => {
    for (let a = 1; a <= 10; a++) expect(PROJECTS.filter((p) => p.area === a)).toHaveLength(1);
    // Cut stone only from Valley Head on, when the Mason's yard is open.
    for (const a of [1, 2]) expect(areaBuild(a)!.items.cutStone).toBeUndefined();
    for (const p of PROJECTS.filter((x) => x.gate && x.gate !== 'lastSeam')) {
      const rung = ['bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril', 'adamantine', 'orichalcum'].indexOf(p.gate!) + 1;
      const b = areaBuild(rung)!;
      expect(b.crowns).toBeLessThanOrEqual(Math.max(50, p.crowns / 2));
    }
  });

  it('the quarry steps make Kettle Hollow 10% faster and its trips 10% shorter', () => {
    const s = newGame(0);
    const quarry = nodeById('stone');
    const t0 = gatherTime(s, quarry);
    const trip0 = areaTripMult(s, 1);
    s.crowns = 50;
    s.bank = { planks: 30, nails: 30, stone: 40 };
    s.xp.construction = xpForLevel(3);
    expect(projectLock(s, 'quarrySteps')).toBeNull();
    expect(buildProject(s, 'quarrySteps')).toBeNull();
    expect(gatherTime(s, quarry)).toBeCloseTo(t0 / 1.1, 6);
    expect(areaTripMult(s, 1)).toBeCloseTo(trip0 - 0.1, 6);
    // Other areas are untouched.
    expect(areaTripMult(s, 2)).toBeCloseTo(trip0, 6);
  });

  it('waits until you have found the area', () => {
    const s = newGame(0);
    expect(projectLock(s, 'hillTrack')).toBe('Not found yet: keep exploring');
  });
});

describe('Cut stone', () => {
  it("is 4 quarry stone a block, cut at the Mason's yard", () => {
    const r = RECIPES.find((x) => x.id === 'cut-stone')!;
    expect(r.inputs).toEqual({ stone: 4 });
    expect(r.outputs).toEqual({ cutStone: 1 });
    const s = newGame(0);
    s.xp.construction = xpForLevel(12);
    expect(recipeLock(s, r)).toBe("Needs the Mason's yard");
    s.buildings.masons = true;
    expect(recipeLock(s, r)).toBeNull();
  });
});
