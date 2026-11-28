import { describe, expect, it } from 'vitest';
import { assign, hirelingJobs } from '../src/core/hirelings';
import { GameState, newGame as freshGame } from '../src/core/state';
import { DAY_S, TRADER_SHARE, advance, itemValueSeconds, toggleSell, traderBudget, traderShare } from '../src/core/town';
import { have, hirelingRate } from '../src/core/engine';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const toMorning = (s: GameState) => advance(s, DAY_S - (s.time % DAY_S) + 1);

describe('Inn taproom', () => {
  it('pays 2 crowns per Inn level each Morning', () => {
    const s = newGame(0);
    s.inn = 3;
    toMorning(s);
    expect(s.crowns).toBe(6);
    toMorning(s);
    expect(s.crowns).toBe(12);
  });
});

describe('Trader duty', () => {
  function withTrader(): GameState {
    const s = newGame(0);
    s.seed = 5;
    s.board.unlocked = true;
    s.made = ['planks'];
    s.crowns = 1000; // wages
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
    return s;
  }

  it('unlocks with Regular Supplier', () => {
    const s = withTrader();
    expect(hirelingJobs(s).some((o) => o.id === 'trade')).toBe(false);
    expect(assign(s, 1, 'trade')).toMatch(/locked/);
    s.achievements.push('regularSupplier');
    expect(assign(s, 1, 'trade')).toBeNull();
    expect(s.hirelings[0].job?.kind).toBe('trade');
  });

  it('sells whole items at a stall, up to a day of their work, at plain value, keeping 40%', () => {
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    s.bank.planks = 10_000;
    toggleSell(s, 'planks');
    toMorning(s);
    // Budget = 20% of a 1,200 s day = 240 s of work; a plank is worth about 19 s, so 12 sell, at 60% of value.
    // (The trader's own hours nudge Leadership up, so the budget is a little over 240.)
    expect(traderBudget(s)).toBeCloseTo(hirelingRate(s) * DAY_S, 6);
    const sold = 10_000 - have(s, 'planks');
    expect(sold).toBe(Math.floor(traderBudget(s) / itemValueSeconds('planks')));
    expect(s.stats.traderCrowns).toBeCloseTo((sold * itemValueSeconds('planks') / 10) * TRADER_SHARE, 6);
    expect(s.stats.commissions).toBe(0); // traders never fill commissions
  });

  it('unused budget carries over, up to 5 days', () => {
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    for (let d = 0; d < 8; d++) toMorning(s); // nothing listed for 8 days
    expect(s.hirelings[0].tradeCredit).toBeCloseTo(5 * traderBudget(s, s.hirelings[0]), 0); // their own rate, which grows as they level
  });

  it('saves budget for a bigger item, and the Market Hall lowers their cut to 30%', () => {
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    s.bank.bronzeWeapon = 5;
    toggleSell(s, 'bronzeWeapon');
    expect(itemValueSeconds('bronzeWeapon')).toBeGreaterThan(240); // more than one day of budget
    toMorning(s);
    expect(have(s, 'bronzeWeapon')).toBe(5);
    toMorning(s);
    expect(have(s, 'bronzeWeapon')).toBe(4); // sold on the second day
    s.projects.push('marketHall');
    expect(traderShare(s)).toBe(0.7);
  });

  it('the budget grows with Leadership', () => {
    const s = withTrader();
    const base = traderBudget(s);
    s.leadership = 1e6; // Leadership well past 50
    expect(traderBudget(s)).toBeGreaterThan(base);
    expect(traderBudget(s)).toBeCloseTo(hirelingRate(s) * DAY_S, 6);
  });
});
