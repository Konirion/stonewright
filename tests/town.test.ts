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
    // Charcoal: 5 logs at 6 s / 85% plus one 12 s burn, for 5. Bronze bar: ore + charcoal + a 12 s smelt.
    expect(itemValueSeconds('charcoal')).toBeCloseTo((5 * 6 / 0.85 + 12) / 5, 6);
    expect(itemValueSeconds('bronzeBar')).toBeCloseTo(6 / 0.85 + itemValueSeconds('charcoal') + 12, 6);
    // Bronze sword: 10 bars plus 10 forging actions.
    expect(itemValueSeconds('bronzeWeapon')).toBeCloseTo(10 * itemValueSeconds('bronzeBar') + 120, 6);
    expect(Math.round(itemValueCrowns('bronzeWeapon'))).toBe(41);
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
    advance(s, 24);
    expect(s.board.unlocked).toBe(true);
    expect(s.board.list).toHaveLength(1); // only one thing made: the board's two orders merge into one bigger one
    expect(s.board.list.every((c) => c.item === 'bronzeHelm')).toBe(true);

    const first = s.board.list.map((c) => c.id);
    setJob(s, null);
    advance(s, 600 - (s.time % 600) - 1); // just before evening: same board
    expect(s.board.list.map((c) => c.id)).toEqual(first);
    advance(s, 2); // evening: new board
    expect(s.board.list.map((c) => c.id)).not.toEqual(first);

    const c = s.board.list[0];
    s.bank.bronzeHelm = c.qty;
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
  it('adds a board slot and 6 minutes of offline time per level', () => {
    const s = newGame(0);
    s.bank = { planks: 1000, stone: 1000, nails: 1000 };
    expect(boardSlots(s)).toBe(2);
    expect(upgradeInn(s)).toBeNull(); // building it costs no crowns
    expect(boardSlots(s)).toBe(3);
    expect(offlineLimit(s)).toBe(4 * 3600 + 360);
    expect(upgradeInn(s)).toMatch(/Construction 5/);
    s.xp.construction = 1e6;
    expect(upgradeInn(s)).toMatch(/crowns/);
    s.crowns = 100;
    expect(upgradeInn(s)).toBeNull();
    expect(s.crowns).toBe(100 - Math.ceil(40 * 1.15));
  });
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
