import { describe, expect, it } from 'vitest';
import { setJob } from '../src/core/engine';
import { newGame as freshGame } from '../src/core/state';
import {
  DAY_S, advance, boardSlots, calendar, deliver, itemValueCrowns, itemValueSeconds, offlineLimit, upgradeInn,
} from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

describe('Calendar', () => {
  it('20-minute days, four phases, 365-day years', () => {
    expect(DAY_S).toBe(1200);
    expect(calendar(0)).toMatchObject({ year: 1, day: 1, phase: 'Morning' });
    expect(calendar(300).phase).toBe('Day');
    expect(calendar(600).phase).toBe('Evening');
    expect(calendar(900).phase).toBe('Night');
    expect(calendar(1200)).toMatchObject({ day: 2, phase: 'Morning' });
    expect(calendar(365 * 1200)).toMatchObject({ year: 2, day: 1 });
  });
  it('time keeps moving while idle', () => {
    const s = newGame(0);
    advance(s, 650);
    expect(calendar(s.time).phase).toBe('Evening');
  });
});

describe('Item values', () => {
  it('prices follow the work that went in', () => {
    // Charcoal: 5 logs at 6 s / 85% plus one 10 s burn, for 5. Bronze bar: ore + charcoal + a 12 s smelt.
    expect(itemValueSeconds('charcoal')).toBeCloseTo((5 * 6 / 0.85 + 10) / 5, 6);
    expect(itemValueSeconds('bronzeBar')).toBeCloseTo(6 / 0.85 + itemValueSeconds('charcoal') + 12, 6);
    // Bronze sword: 8 bars plus 8 forging actions (10 until 2026-12-14).
    expect(itemValueSeconds('bronzeWeapon')).toBeCloseTo(8 * itemValueSeconds('bronzeBar') + 96, 6);
    expect(Math.round(itemValueCrowns('bronzeWeapon'))).toBe(32);
    expect(itemValueSeconds('ironWeapon')).toBeGreaterThan(itemValueSeconds('bronzeWeapon') * 2);
  });
});

describe('Commission board', () => {
  it('opens on the first gear piece, posts twice a day, and pays crowns', () => {
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    s.bank = { bronzeBar: 100 };
    expect(s.board.unlocked).toBe(false);
    setJob(s, { kind: 'craft', recipe: 'gear-bronze-helm', t: 0 });
    advance(s, 36); // a 3-bar helm (2026-12-14)
    expect(s.board.unlocked).toBe(true);
    expect(s.board.list).toHaveLength(1); // only one thing made: the board's two orders merge into one bigger one
    expect(s.board.list.every((c) => c.item === 'bronzeHelm')).toBe(true);

    const first = s.board.list.map((c) => c.id);
    setJob(s, null);
    advance(s, 600 - (s.time % 600) - 1); // just before evening: same board
    expect(s.board.list.map((c) => c.id)).toEqual(first);
    advance(s, 2 + 4 * 600); // four postings on: the order has lapsed and a new one is up
    expect(s.board.list.map((c) => c.id)).not.toEqual(first);

    const c = s.board.list[0];
    s.bank.bronzeHelm = c.qty;
    s.event = null; // a fair day (random, about 1 day in 10) would add 15%
    expect(deliver(s, c.id)).toBeNull();
    expect(s.crowns).toBe(c.reward);
    expect(s.board.list).toHaveLength(0); // the one (merged) order is filled
    expect(deliver(s, c.id)).toMatch(/gone/);
  });

  it('each commission asks for 10 to 30 minutes of work and pays a 25% premium', () => {
    const s = newGame(0);
    s.board.unlocked = true;
    s.made = ['planks', 'bronzeWeapon'];
    for (let i = 0; i < 20; i++) {
      advance(s, 600);
      for (const c of s.board.list) {
        const work = c.qty * itemValueSeconds(c.item);
        expect(work).toBeGreaterThan(400);
        expect(work).toBeLessThan(2000 * 2); // up to two orders merged (two things made, two or more slots)
        expect(c.reward / (c.qty * itemValueCrowns(c.item))).toBeCloseTo(1.25, 1);
      }
    }
  });
});

describe('Inn', () => {
  it('adds board slots and 20 minutes of time away per level, up to level 20 (2026-12-02)', () => {
    const s = newGame(0);
    s.bank = { planks: 1000, stone: 1000, nails: 1000 };
    expect(boardSlots(s)).toBe(2);
    expect(upgradeInn(s)).toBeNull(); // building it costs no crowns
    expect(boardSlots(s)).toBe(3);
    expect(offlineLimit(s)).toBe(4 * 3600 + 20 * 60);
    expect(upgradeInn(s)).toMatch(/Construction 5/);
    s.xp.construction = 1e6;
    expect(upgradeInn(s)).toMatch(/crowns/);
    s.crowns = 1000;
    expect(upgradeInn(s)).toBeNull();
    expect(s.crowns).toBe(1000 - Math.round(150 * 1.3));
    s.inn = 20;
    expect(upgradeInn(s)).toMatch(/Top level/);
    expect(offlineLimit(s)).toBe(4 * 3600 + 20 * 20 * 60); // 10 h 40 min
  });
});

it('commissions stay up one to two days, so each posting changes only part of the board', async () => {
  const { refreshBoard } = await import('../src/core/town');
  const s = newGame(0);
  s.board.unlocked = true;
  s.made = ['planks', 'bronzeWeapon', 'bronzeHelm', 'nails', 'hinges', 'rivets', 'bronzeShield'];
  s.inn = 10; // 6 slots
  refreshBoard(s, 0);
  const first = new Set(s.board.list.map((c) => c.id));
  const life = new Map<number, number>();
  let kept = 0, posts = 0;
  for (let idx = 1; idx < 200; idx++) {
    const before = new Set(s.board.list.map((c) => c.id));
    refreshBoard(s, idx);
    const now = s.board.list.map((c) => c.id);
    kept += now.filter((id) => before.has(id)).length / now.length;
    posts++;
    for (const id of now) if (!first.has(id)) life.set(id, (life.get(id) ?? 0) + 1);
    expect(now.length).toBeGreaterThanOrEqual(3); // repeats merge into one order, and only 7 goods here (was 4, which failed now and then)
  }
  for (const n of [...life.values()].slice(0, -10)) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(4); }
  expect(kept / posts).toBeGreaterThan(0.4); // most postings keep a good part of the board
  expect(kept / posts).toBeLessThan(0.85);
});

it('the board never lists the same item twice: a repeat becomes a bigger order', async () => {
  const { newGame } = await import('../src/core/state');
  const { refreshBoard } = await import('../src/core/town');
  const s = newGame(0);
  s.board.unlocked = true;
  s.made = ['bronzeWeapon', 'bronzeHelm'];
  s.inn = 5;
  for (let idx = 0; idx < 20; idx++) {
    refreshBoard(s, idx);
    const items = s.board.list.map((c) => c.item);
    expect(new Set(items).size).toBe(items.length);
  }
});

it('sawing teak waits until you have found the teak forest (2026-12-03)', async () => {
  const { recipeLock } = await import('../src/core/engine');
  const { RECIPES } = await import('../src/core/data');
  const s = newGame(0);
  s.discovered = s.discovered.filter((d) => d !== 'exotic');
  s.buildings = { sawpit: true };
  s.xp.construction = 1e7;
  const saw = RECIPES.find((r) => r.id === 'saw-exotic')!;
  expect(recipeLock(s, saw)).toBe('Not found yet');
  s.discovered.push('exotic');
  expect(recipeLock(s, saw)).toBeNull();
});

it('items you have not come across show as ??? in costs (2026-12-03)', async () => {
  const { itemKnown } = await import('../src/core/engine');
  const s = freshGame(0);
  expect(itemKnown(s, 'stone')).toBe(true); // the quarry is known from the start
  expect(itemKnown(s, 'exoticPlanks')).toBe(false);
  s.buildings = { sawpit: true };
  expect(itemKnown(s, 'planks')).toBe(true); // you can saw them now
  s.bank.exoticPlanks = 1;
  expect(itemKnown(s, 'exoticPlanks')).toBe(true);
});

it('commissions ask for 25% more work each age (2026-12-03)', async () => {
  const { makeCommission, itemValueSeconds } = await import('../src/core/town');
  const work = (ages: number) => { const c = makeCommission('planks', 1, 1, ages); return c.qty * itemValueSeconds('planks'); };
  expect(work(0)).toBeCloseTo(1800, -2); // 30 minutes at the top of the roll
  expect(work(2) / work(0)).toBeCloseTo(1.5625, 1);
  // A steel sword is about 30 minutes of work since swords went to 8 bars (2026-12-14): two in the Steel age, and a
  // titanium one (about 70) goes from one in the Titanium age to two by the Adamantine age.
  expect(makeCommission('steelWeapon', 1, 1, 2).qty).toBe(2);
  expect(makeCommission('titaniumWeapon', 1, 1, 3).qty).toBeLessThan(makeCommission('titaniumWeapon', 1, 1, 6).qty);
});
