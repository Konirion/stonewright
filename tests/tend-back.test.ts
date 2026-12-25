// Tending the farm yourself goes back to your earlier job once nothing is left to sow or pick (2026-12-25).
import { describe, expect, it } from 'vitest';
import { setJob, tendFarm, tick } from '../src/core/engine';
import { newGame } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';

function farmGame() {
  const s = newGame(0);
  s.buildings = { ...s.buildings, plot: true };
  s.xp.farming = xpForLevel(30);
  s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }];
  return s;
}

describe('Tend the farm, then back', () => {
  it('goes back to the job you had once the plot is sown', () => {
    const s = farmGame();
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tendFarm(s); // you walk home first, tend, then head back out
    expect(s.job).toMatchObject({ kind: 'gather', phase: 'back', then: { kind: 'farm' } });
    tick(s, 600);
    expect(s.beds[0].plantedAt).not.toBeNull();
    expect(s.job).toMatchObject({ kind: 'gather', node: 'stone' });
  });

  it('stops as before when you had no job', () => {
    const s = farmGame();
    tendFarm(s);
    tick(s, 120);
    expect(s.beds[0].plantedAt).not.toBeNull();
    expect(s.job).toBeNull();
  });
});
