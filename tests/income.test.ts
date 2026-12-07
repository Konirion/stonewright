import { describe, expect, it } from 'vitest';
import { assign, hirelingJobs } from '../src/core/hirelings';
import { GameState, newGame as freshGame } from '../src/core/state';
import { DAY_S, TRADER_SHARE, advance, itemValueSeconds, traderShare } from '../src/core/town';
import { have, itemCap } from '../src/core/engine';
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
    s.stores = { treasury: 20 }; // a purse big enough not to matter here (2026-12-06)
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

  it('while you are away, fills orders in ticked categories at full price; bounties and special orders stay yours (2026-12-03)', async () => {
    const { catchUp, refreshBoard } = await import('../src/core/town');
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    s.made = ['bronzeWeapon', 'planks'];
    s.bank.bronzeWeapon = 100; s.bank.planks = 10_000;
    s.lastTick = 0;
    catchUp(s, 3 * 3600 * 1000); // three hours away
    expect(s.stats.commissions).toBeGreaterThan(0);
    expect(have(s, 'planks')).toBe(10_000); // materials aren't ticked by default
    expect(s.board.list.every((c) => c.item !== 'bronzeWeapon')).toBe(true);
    // While you play, orders are yours to hand in.
    const before = s.stats.commissions;
    refreshBoard(s, s.board.refreshIdx + 1);
    advance(s, 1200);
    expect(s.stats.commissions).toBe(before);
  });

  it('sells a pack from a full raw store at each posting, keeping 40% (30% with the market hall)', () => {
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    const cap = itemCap(s, 'ironOre')!;
    s.bank.ironOre = cap;
    const c0 = s.crowns;
    advance(s, 600 - (s.time % 600) + 1); // one posting
    expect(have(s, 'ironOre')).toBe(cap - 20);
    expect(s.crowns - c0).toBeCloseTo(20 * itemValueSeconds('ironOre') / 10 * TRADER_SHARE, 6);
    advance(s, 600); // no longer full: nothing more sold
    expect(have(s, 'ironOre')).toBe(cap - 20);
    s.projects.push('marketHall');
    expect(traderShare(s)).toBe(0.7);
  });

  it('the morning ledger splits orders filled and what was sold from full stores', () => {
    const s = withTrader();
    s.achievements.push('regularSupplier');
    assign(s, 1, 'trade');
    s.bank.ironOre = itemCap(s, 'ironOre')!;
    toMorning(s);
    expect(s.ledger!.overflow).toBeGreaterThan(0);
    expect(s.log.some((l) => /sold 20 iron ore from full stores/.test(l.msg))).toBe(true);
  });
});

it('an item you hold an order of is 1.5x as likely on the board, on top of the newer-is-likelier weight (2026-12-04)', async () => {
  const { stockWeights, makeCommission, STOCKED_WEIGHT } = await import('../src/core/town');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  const pool = ['planks', 'rivets', 'bronzeWeapon'] as const;
  expect(stockWeights(s, [...pool])).toEqual([1, 3, 5]);
  s.bank.planks = makeCommission('planks', 0.5, 0, 0).qty;
  expect(stockWeights(s, [...pool])).toEqual([STOCKED_WEIGHT, 3, 5]);
  s.bank.planks -= 1; // just short of an order: no boost
  expect(stockWeights(s, [...pool])[0]).toBe(1);
});

it('a lapsed order counts as one you could have filled only if you held enough (2026-12-04)', async () => {
  const { refreshBoard } = await import('../src/core/town');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  s.board.unlocked = true;
  s.made = ['planks'];
  s.board.list = [
    { id: 1, item: 'planks', qty: 10, reward: 50, until: 1 },
    { id: 2, item: 'rivets', qty: 10, reward: 50, until: 1 },
  ];
  s.bank = { planks: 12, rivets: 3 };
  refreshBoard(s, 1);
  expect(s.stats.missed).toBe(2);
  expect(s.stats.missedHad).toBe(1); // the planks: you had 12 of 10
});

it('the board never asks for what the current age project still needs, paid into or not (2026-12-04)', async () => {
  const { refreshBoard } = await import('../src/core/town');
  const { currentQuest } = await import('../src/core/journal');
  const { PROJECTS } = await import('../src/core/data');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  s.trials = ['bronze', 'iron', 'steel'];
  s.projects = ['smithy', 'blastFurnace', 'bridge'];
  const age = PROJECTS.find((p) => p.gate === currentQuest(s)?.metal)!;
  const needs = Object.keys(age.items);
  expect(needs).toContain('firebricks');
  s.board.unlocked = true;
  s.made = ['planks', 'nails', 'firebricks'];
  for (let i = 0; i < 200; i++) {
    s.board.list = [];
    refreshBoard(s, i);
    expect(s.board.list.filter((c) => needs.includes(c.item))).toEqual([]);
  }
});

it('with the age project covered plus an order, its items are asked for again (2026-12-04)', async () => {
  const { refreshBoard, makeCommission } = await import('../src/core/town');
  const { currentQuest } = await import('../src/core/journal');
  const { PROJECTS } = await import('../src/core/data');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  s.trials = ['bronze', 'iron', 'steel'];
  s.projects = ['smithy', 'blastFurnace', 'bridge'];
  const age = PROJECTS.find((p) => p.gate === currentQuest(s)?.metal)!;
  s.board.unlocked = true;
  s.made = ['firebricks'];
  s.bank.firebricks = age.items.firebricks! + makeCommission('firebricks', 0.5, 0, 3).qty;
  refreshBoard(s, 0);
  expect(s.board.list.some((c) => c.item === 'firebricks')).toBe(true);
});
