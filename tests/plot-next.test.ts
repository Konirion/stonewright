// Plots: changing a sown plot's crop waits until it's harvested (2026-11-30).
import { describe, expect, it } from 'vitest';
import { setBedCrop, setJob, tick, have } from '../src/core/engine';
import { newGame } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';

describe('Plot crop changes', () => {
  it('a growing plot finishes its crop, then sows the new pick', () => {
    const s = newGame(0);
    s.buildings = { ...s.buildings, plot: true };
    s.xp.farming = xpForLevel(30);
    s.beds = [{ crop: 'flax', plantedAt: 0, left: 2 }];
    s.farmTime = 1e9; // ripe
    expect(setBedCrop(s, 0, 'potato')).toBeNull();
    expect(s.beds[0].crop).toBe('flax');
    expect(s.beds[0].next).toBe('potato');
    setJob(s, { kind: 'farm', t: 0 } as never);
    tick(s, 600);
    expect(have(s, 'flax')).toBeGreaterThanOrEqual(2);
    expect(have(s, 'potato')).toBe(0);
    expect(s.beds[0].crop).toBe('potato');
    expect(s.beds[0].next).toBeUndefined();
  });

  it('an empty plot changes at once', () => {
    const s = newGame(0);
    s.xp.farming = xpForLevel(30);
    s.beds = [{ crop: 'flax', plantedAt: null, left: 0 }];
    setBedCrop(s, 0, 'potato');
    expect(s.beds[0].crop).toBe('potato');
  });
});
