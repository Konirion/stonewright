// Speed bonuses in three groups (2026-12-01): gear multiplies, town and earned bonuses add, Legacy multiplies.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { speedFor, speedParts } from '../src/core/engine';

it("a building's level and other bonuses add together, and the parts explain the total", () => {
  const s = newGame(0);
  s.buildings.furnace = true;
  s.buildingLevels = { furnace: 10 }; // +15% at the Furnace (building levels, 2026-12-02)
  s.legacy.challengesDone = ['peaceful']; // A Quiet Life's reward: Smithing +3%, so there are two parts to add
  const parts = speedParts(s, 'smithing', undefined, 'furnace');
  expect(parts.find((p) => p.label.startsWith('Furnace level 10'))?.value).toBeCloseTo(0.15, 6);
  expect(speedParts(s, 'smithing', undefined, 'anvil').some((p) => p.label.startsWith('Furnace'))).toBe(false); // the Anvil has its own
  const sum = parts.reduce((a, p) => a + p.value, 0);
  expect(speedFor(s, 'smithing', undefined, 'furnace')).toBeCloseTo(1 + sum, 6); // no Legacy held: added up
  s.legacy.held = 25; // +16% Legacy, on top
  expect(speedFor(s, 'smithing', undefined, 'furnace')).toBeCloseTo((1 + sum) * (1 + 0.032 * 5), 6);
});

describe('Anvil work is faster (2026-12-02)', () => {
  it('forging takes 20% less time than listed, smelting a third less (2026-12-03), and prices stay the same', async () => {
    const { RECIPES } = await import('../src/core/data');
    const { ANVIL_SPEED, SMELT_SPEED, recipeTime } = await import('../src/core/engine');
    const { actionTime } = await import('../src/core/formulas');
    const { itemValueSeconds } = await import('../src/core/town');
    const { newGame } = await import('../src/core/state');
    const s = newGame(0);
    const nails = RECIPES.find((r) => r.id === 'forge-nails')!;
    const smelt = RECIPES.find((r) => r.id === 'smelt-iron')!;
    expect(recipeTime(s, nails)).toBeCloseTo(actionTime(nails.base, nails.rung) / ANVIL_SPEED, 6);
    expect(recipeTime(s, smelt)).toBeCloseTo(actionTime(smelt.base, smelt.rung) / SMELT_SPEED, 6);
    const ironBar = itemValueSeconds('ironBar');
    expect(itemValueSeconds('nails')).toBeCloseTo((nails.inputs.ironBar! * ironBar + actionTime(nails.base, nails.rung)) / nails.outputs.nails!, 6);
  });
});
