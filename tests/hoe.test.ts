// The hoe and crops per pick (Tools and Farming, 2026-12-10).
import { describe, expect, it } from 'vitest';
import { BED_YIELD, FOOD_CROP_PER_PICK, PLANT_SECONDS } from '../src/core/data';
import { UNDER_TIER_PENALTY, farmPerPick, hoeLock, hoeShort, setBedCrop, stepDuration, toolCraftLock } from '../src/core/engine';
import { BASE_ACTION, actionTime, toolPower, xpForLevel } from '../src/core/formulas';
import { deserialize, newGame, serialize } from '../src/core/state';

const farm = () => {
  const s = newGame(0);
  s.buildings = { ...s.buildings, plot: true, anvil: true };
  s.xp.farming = xpForLevel(99);
  s.xp.smithing = xpForLevel(99);
  s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }];
  s.discovered.push('bronzeOre', 'ironOre', 'coal'); // up to Valley Head, where marshmint grows
  return s;
};

describe('The hoe', () => {
  it('a crop needs a hoe of its metal: one tier low is slower, two or more low cannot plant', () => {
    const s = farm();
    expect(hoeShort(s, 'potato')).toBe(0); // Worn counts as Bronze
    expect(hoeShort(s, 'wheat')).toBe(1); // rung 2: Iron
    expect(hoeLock(s, 'wheat')).toBeNull();
    expect(hoeLock(s, 'marshmint')).toBe('Needs at least an Iron hoe'); // rung 3: Steel
    expect(setBedCrop(s, 0, 'marshmint')).toBe('Needs at least an Iron hoe');
    s.tools.hoe = { tier: 2, plus: 0 };
    expect(setBedCrop(s, 0, 'marshmint')).toBeNull();
  });

  it('speeds planting and harvesting like a pickaxe, and one tier low makes harvesting ×4', () => {
    const s = farm();
    s.tools.hoe = { tier: 1, plus: 4 };
    const p = toolPower(1, 4);
    expect(stepDuration(s, { kind: 'farm', t: 0, task: 'plant', bed: 0 })).toBeCloseTo(PLANT_SECONDS / p, 6);
    s.beds[0] = { crop: 'potato', plantedAt: 0, left: 12 };
    expect(stepDuration(s, { kind: 'farm', t: 0, task: 'harvest', bed: 0 })).toBeCloseTo(actionTime(BASE_ACTION.gather, 1) / p, 6);
    s.beds[0] = { crop: 'wheat', plantedAt: 0, left: 12 };
    expect(stepDuration(s, { kind: 'farm', t: 0, task: 'harvest', bed: 0 })).toBeCloseTo((actionTime(BASE_ACTION.gather, 2) * UNDER_TIER_PENALTY) / p, 6);
  });

  it('is forged once the Farm is built', () => {
    const s = farm();
    s.buildings.plot = false;
    expect(toolCraftLock(s, 'hoe', 1)).toBe('Needs the Farm');
    s.buildings.plot = true;
    expect(toolCraftLock(s, 'hoe', 1)).toBeNull();
  });

  it('old saves with a farm get a hoe of their pickaxe metal', () => {
    const old = newGame(0) as unknown as Record<string, unknown>;
    old.toolsV = 1;
    (old.buildings as Record<string, boolean>).plot = true;
    (old.tools as Record<string, unknown>).pickaxe = { tier: 4, plus: 6 };
    delete (old.tools as Record<string, unknown>).hoe;
    const s = deserialize(serialize(old as never))!;
    expect(s.tools.hoe).toEqual({ tier: 4, plus: 0 });
  });
});

describe('Crops per pick', () => {
  it("the Farm's levels and fittings give more per pick, not speed", () => {
    const s = farm();
    expect(farmPerPick(s)).toBe(1);
    s.buildingLevels = { plot: 10 };
    expect(farmPerPick(s)).toBeCloseTo(1.15, 10);
    s.tools.hoe = { tier: 1, plus: 0 };
    expect(stepDuration(s, { kind: 'farm', t: 0, task: 'plant', bed: 0 })).toBeCloseTo(PLANT_SECONDS, 6); // no faster
  });

  it('extra crops come as more per pick, so a plot still takes 12 picks', async () => {
    const { tick, setJob, have } = await import('../src/core/engine');
    const s = farm();
    s.tools.hoe = { tier: 1, plus: 0 };
    s.time = 100 * 1200; // Summer
    s.event = { id: 'none', until: 1e12 };
    s.bank.bonemeal = 1;
    s.useBonemeal = true;
    setJob(s, { kind: 'farm', t: 0 });
    tick(s, PLANT_SECONDS + 1);
    expect(s.beds[0].left).toBe(BED_YIELD);
    s.farmTime += 10 * 3600;
    setJob(s, { kind: 'farm', t: 0 });
    tick(s, BED_YIELD * actionTime(BASE_ACTION.gather, 1) + 1);
    expect(have(s, 'potato')).toBeCloseTo((BED_YIELD + 1) * FOOD_CROP_PER_PICK, 6);
    expect(s.stats.crops).toBe(BED_YIELD);
  });
});
