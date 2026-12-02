// Speed bonuses in three groups (2026-12-01): gear multiplies, town and earned bonuses add, Legacy multiplies.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { speedFor, speedParts } from '../src/core/engine';

it('the workbench and research add together, and the parts explain the total', () => {
  const s = newGame(0);
  s.workbench.mining = 10; // +15%
  s.research = ['whetstones'];
  const parts = speedParts(s, 'mining');
  expect(parts.find((p) => p.label.startsWith('Workbench'))?.value).toBeCloseTo(0.15, 6);
  const sum = parts.reduce((a, p) => a + p.value, 0);
  expect(speedFor(s, 'mining')).toBeCloseTo(1 + sum, 6); // no Legacy held: town and earned only, added up
  s.legacy.held = 25; // +16% Legacy, on top
  expect(speedFor(s, 'mining')).toBeCloseTo((1 + sum) * (1 + 0.032 * 5), 6);
});

describe('Anvil work is faster (2026-12-02)', () => {
  it('forging takes 20% less time than listed, smelting is unchanged, and prices stay the same', async () => {
    const { RECIPES } = await import('../src/core/data');
    const { ANVIL_SPEED, recipeTime } = await import('../src/core/engine');
    const { actionTime } = await import('../src/core/formulas');
    const { itemValueSeconds } = await import('../src/core/town');
    const { newGame } = await import('../src/core/state');
    const s = newGame(0);
    const nails = RECIPES.find((r) => r.id === 'forge-nails')!;
    const smelt = RECIPES.find((r) => r.id === 'smelt-iron')!;
    expect(recipeTime(s, nails)).toBeCloseTo(actionTime(nails.base, nails.rung) / ANVIL_SPEED, 6);
    expect(recipeTime(s, smelt)).toBeCloseTo(actionTime(smelt.base, smelt.rung), 6);
    const ironBar = itemValueSeconds('ironBar');
    expect(itemValueSeconds('nails')).toBeCloseTo((nails.inputs.ironBar! * ironBar + actionTime(nails.base, nails.rung)) / nails.outputs.nails!, 6);
  });
});
