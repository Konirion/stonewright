// Special orders and bounties (2026-12-01; design doc: Town, Special orders and bounties).
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { BOUNTY, SPECIAL, bountyProgress, deliver, deliverLock, itemValueCrowns, makeBounty, makeSpecialOrder, refreshBoard } from '../src/core/town';
import { have } from '../src/core/engine';

/** A game partway in: a sword and a few things made, the board open, the hill boars found. */
function midGame() {
  const s = newGame(0);
  s.board.unlocked = true;
  s.made = ['bronzeWeapon', 'bronzeHelm', 'planks', 'nails'];
  s.equip.Weapon = 'bronze';
  s.bank = { bronzeWeapon: 1 };
  s.discovered.push('enemy:1', 'enemy:2');
  return s;
}

describe('Special orders', () => {
  it('are big, pay 1.5x the goods, and stay up for 7 days', () => {
    const o = makeSpecialOrder('planks', 0.5, 1);
    expect(o.special).toBe(true);
    expect(o.reward).toBeCloseTo(o.qty * itemValueCrowns('planks') * SPECIAL.premium, -1);
    expect(SPECIAL.postings).toBe(14);
  });

  it('only come from the Market Hall on, one at a time, in place of a commission', () => {
    const s = midGame();
    s.seed = 12345; // fixed, so the dice repeat
    let any = false;
    for (let i = 0; i < 200; i++) { refreshBoard(s, i); any ||= s.board.list.some((c) => c.special); }
    expect(any).toBe(false);
    s.projects.push('marketHall');
    for (let i = 200; i < 4200; i++) { // 4,000 postings: special orders are rare now (1 slot-fill in 80)
      refreshBoard(s, i);
      expect(s.board.list.filter((c) => c.special).length).toBeLessThanOrEqual(1);
      any ||= s.board.list.some((c) => c.special);
    }
    expect(any).toBe(true);
  });
});

describe('Bounties', () => {
  it('ask for kills of an enemy you can fight, and pay crowns and that area\'s spoils', () => {
    const s = midGame();
    let r = 0.3;
    const b = makeBounty(s, () => (r = (r * 9301 + 49297) % 233280 / 233280), 7, 10)!;
    expect(b.bounty).toBeDefined();
    expect([1, 2]).toContain(b.bounty!.area);
    expect(b.until).toBe(10 + BOUNTY.postings);
    s.board.list = [b];
    expect(deliverLock(s, b)).toMatch(/more to go/);
    s.tally[`kill:${b.bounty!.area}`] = (s.tally[`kill:${b.bounty!.area}`] ?? 0) + b.bounty!.kills;
    expect(bountyProgress(s, b)).toEqual([b.bounty!.kills, b.bounty!.kills]);
    const crowns = s.crowns;
    expect(deliver(s, b.id)).toBeNull();
    expect(s.crowns).toBeGreaterThan(crowns);
    expect(have(s, b.item)).toBeGreaterThan(0);
    expect(s.board.list).toHaveLength(0);
  });

  it('turn up on the board now and then, one at a time', () => {
    const s = midGame();
    s.seed = 12345; // fixed, so the dice repeat
    let any = false;
    for (let i = 0; i < 300; i++) {
      refreshBoard(s, i);
      expect(s.board.list.filter((c) => c.bounty).length).toBeLessThanOrEqual(1);
      any ||= s.board.list.some((c) => c.bounty);
    }
    expect(any).toBe(true);
  });
});
