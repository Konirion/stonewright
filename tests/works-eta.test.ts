// The time to full while a Works uses what you gather (2026-12-14). It looks ahead in 2-minute steps, and a Works could
// take ore between two looks, so the store seemed never to fill and the estimate jumped by hours.
import { describe, expect, it } from 'vitest';
import { newGame, serialize, deserialize, type GameState } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { forecast, jobRunway } from '../src/core/forecast';
import { advance } from '../src/core/town';
import { itemCap } from '../src/core/engine';
import { SKILLS } from '../src/core/data';

function mining(worksLevel: number, lv: number): GameState {
  const s = newGame(0);
  s.seed = 12345;
  s.discovered = [...ALL_DISCOVERIES];
  s.trials = ['bronze', 'iron', 'steel'];
  for (const k of SKILLS) s.xp[k.id] = xpForLevel(lv);
  s.tools.pickaxe.tier = 1;
  s.storehouse.ore = 6;
  s.buildings.furnace = true;
  s.works = { 'works-1': { level: worksLevel, on: true } };
  s.job = { kind: 'gather', node: 'bronzeOre', phase: 'out', t: 0 };
  return s;
}
const full = (s: GameState) => (s.bank.bronzeOre ?? 0) >= itemCap(s, 'bronzeOre')! - 1e-6;
/** When the store really fills, played a second at a time, or null within the limit. */
function plays(start: GameState, limit: number): number | null {
  const s = deserialize(serialize(start))!;
  for (let t = 1; t <= limit; t++) { advance(s, 1); if (full(s)) return t; }
  return null;
}

describe('Time to full with a bronze works smelting the ore you mine', () => {
  for (const [worksLevel, lv] of [[1, 40], [10, 25], [40, 15]] as const) {
    it(`stays within 4 minutes of the real time (Works level ${worksLevel}, Mining ${lv})`, () => {
      const s = mining(worksLevel, lv);
      const real = plays(s, 24 * 3600)!;
      expect(real).not.toBeNull();
      for (let t = 0; t < Math.min(real - 60, 3600); t += 300) {
        const r = jobRunway(s)!;
        expect(r.kind, `at ${t} s`).toBe('full');
        expect(Math.abs(t + r.seconds! - real), `at ${t} s: said ${t + r.seconds!}, really ${real}`).toBeLessThanOrEqual(240);
        for (let i = 0; i < 300; i++) advance(s, 1);
      }
    }, 60_000);
  }

  it('the phone note for a full store comes at that time too', () => {
    const s = mining(10, 25);
    const real = plays(s, 4 * 3600)!;
    const note = forecast(s, 0).find((n) => n.tag === 'full-bronzeOre')!;
    expect(note).toBeDefined();
    expect(Math.abs(note.at / 1000 - real)).toBeLessThanOrEqual(360);
  });
});
