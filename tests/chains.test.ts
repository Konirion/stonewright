import { describe, expect, it } from 'vitest';
import { chainLock, have } from '../src/core/engine';
import { assign, hirelingJobs } from '../src/core/hirelings';
import { GameState, Job, newGame as freshGame } from '../src/core/state';
import { DAY_S, advance } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const HOUR = 3600;

/** A base with a hireling, plenty of crowns for wages, and Leadership past 10. */
function base(): GameState {
  const s = newGame(0);
  s.seed = 4;
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.crowns = 1e6;
  s.leadership = 2500; // Leadership 12
  s.storehouse = { ore: 10, timber: 10, fish: 10, farm: 10 };
  s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
  return s;
}

describe('Hireling chains', () => {
  it('unlock at Leadership 10 and need their station', () => {
    const s = base();
    s.leadership = 0;
    expect(chainLock(s, 'sawyer')).toMatch(/Leadership 10/);
    expect(hirelingJobs(s).some((o) => o.id.startsWith('chain:'))).toBe(false);
    s.leadership = 2500;
    expect(chainLock(s, 'kitchen')).toMatch(/Kitchen/);
    const ids = hirelingJobs(s).map((o) => o.id);
    expect(ids).toContain('chain:sawyer');
    expect(ids).toContain('chain:smelter:bronze');
    expect(ids).not.toContain('chain:smelter:iron'); // Iron needs the Bronze trial
  });

  it('Sawyer: chops, saws, and stops at 200 planks', () => {
    const s = base();
    expect(assign(s, 1, 'chain:sawyer')).toBeNull();
    advance(s, 24 * HOUR);
    expect(have(s, 'planks')).toBeGreaterThanOrEqual(200);
    expect(have(s, 'planks')).toBeLessThan(202);
    expect(s.hirelings[0].step).toBeNull(); // waiting at the target
    s.bank.planks = 0; // you used them
    advance(s, 600);
    expect(s.hirelings[0].step).not.toBeNull(); // back to work by itself
  });

  it('Smelter: from nothing, gathers ore and logs, burns charcoal and smelts, and never stops while short', () => {
    const s = base();
    expect(assign(s, 1, 'chain:smelter:bronze')).toBeNull();
    advance(s, 6 * HOUR);
    expect(have(s, 'bronzeBar')).toBeGreaterThan(10);
    expect(s.hirelings[0].job?.kind).toBe('chain');
  });

  it('Kitchen hand: keeps the farm, fish and dishes going toward a day of meals', () => {
    const s = base();
    s.xp.fishing = 0;
    s.buildings = { ...s.buildings, plot: true, dock: true, kitchen: true };
    s.beds = [0, 1, 2].map(() => ({ crop: 'potato', plantedAt: null, left: 0 }));
    s.fishTools = ['net'];
    s.bank.softwood = 200;
    expect(assign(s, 1, 'chain:kitchen')).toBeNull();
    advance(s, 10 * HOUR);
    expect(have(s, 'shrimpHash')).toBeGreaterThan(5);
    expect(s.stats.crops).toBeGreaterThan(0);
    expect(s.stats.fish).toBeGreaterThan(0);
  });

  it('works 10% slower than a specialist when inputs are plentiful', () => {
    const make = (job: Job) => {
      const s = base();
      s.bank = { bronzeOre: 1e4, charcoal: 1e4 };
      s.hirelings[0].job = job;
      advance(s, 15 * 60); // short enough that neither reaches the 100-bar target
      return have(s, 'bronzeBar');
    };
    const special = make({ kind: 'craft', recipe: 'smelt-bronze', t: 0 });
    const chain = make({ kind: 'chain', chain: 'smelter', metal: 'bronze', t: 0 });
    expect(chain / special).toBeCloseTo(0.9, 1);
  });
});

describe('Chains vs reassigning by hand', () => {
  /**
   * 24 hours of a hireling making Bronze bars from scratch while you check in every 2 hours. At each check-in you
   * take the bars and (manual) pick the job that's most short: ore, logs, charcoal or smelting. That job then runs
   * until the next check-in or until its inputs run out. The chain picks its own steps.
   */
  function run(chain: boolean): number {
    const s = base();
    s.storehouse = { ore: 20, timber: 20, fish: 0, farm: 0 };
    let bars = 0;
    for (let h = 0; h < 24; h += 2) {
      bars += have(s, 'bronzeBar');
      s.bank.bronzeBar = 0;
      let job: Job;
      if (chain) job = { kind: 'chain', chain: 'smelter', metal: 'bronze', t: 0 };
      else if (have(s, 'bronzeOre') < 20) job = { kind: 'gather', node: 'bronzeOre', phase: 'out', t: 0 };
      else if (have(s, 'charcoal') < 20) job = have(s, 'softwood') >= 5 ? { kind: 'craft', recipe: 'charcoal', t: 0 } : { kind: 'gather', node: 'softwood', phase: 'out', t: 0 };
      else job = { kind: 'craft', recipe: 'smelt-bronze', t: 0 };
      if (!chain || !s.hirelings[0].job) s.hirelings[0].job = job;
      advance(s, 2 * HOUR);
    }
    return bars + have(s, 'bronzeBar');
  }

  it('a chain makes more for a player who checks in every 2 hours, but not wildly more', () => {
    const manual = run(false);
    const chained = run(true);
    console.log(`Bronze bars in 24 h with check-ins every 2 h: reassigned by hand ${manual.toFixed(1)}, chain ${chained.toFixed(1)} (${(chained / manual).toFixed(2)}x)`);
    expect(chained).toBeGreaterThan(manual);
    expect(chained / manual).toBeLessThan(2);
    expect(DAY_S).toBe(1200);
  });
});
