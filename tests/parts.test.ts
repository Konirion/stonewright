// Signature parts (changed 2026-11-30): fewer parts per bar at each tier; tool upgrades keep their bar cost.
import { describe, expect, it } from 'vitest';
import { PARTS, RECIPES } from '../src/core/data';
import { toolUpgradeCost } from '../src/core/formulas';

describe('Parts per bar', () => {
  it('falls by tier, and the forge recipes use it', () => {
    expect(PARTS.map((p) => p.perBar)).toEqual([10, 8, 5, 4, 3, 3, 2, 2]);
    for (const p of PARTS) expect(RECIPES.find((r) => r.id === `forge-${p.id}`)!.outputs[p.id]).toBe(p.perBar);
  });

  it('tool upgrades cost about the same bars as before', () => {
    const steel = PARTS.find((p) => p.id === 'hinges')!;
    for (let n = 0; n < 40; n += 5) {
      const before = Math.ceil((40 * 1.2 ** n) / 4) / 10; // bars at 10 hinges a bar
      expect(toolUpgradeCost(3, n, steel.perBar) / steel.perBar).toBeCloseTo(before, 0);
    }
  });
});
