// Speed bonuses in three groups (2026-12-01): gear multiplies, town and earned bonuses add, Legacy multiplies.
import { expect, it } from 'vitest';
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
