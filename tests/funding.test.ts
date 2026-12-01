// Paying in installments (funding.ts): put crowns and materials toward a project or outpost as you go.
import { describe, expect, it } from 'vitest';
import { canPutIn, fundOf, outpostKey, projectKey, putIn, stillNeeded } from '../src/core/funding';
import { have } from '../src/core/engine';
import { buildOutpost, outpostDef } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { buildProject, deliver } from '../src/core/town';
import { PROJECTS } from '../src/core/data';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { xpForLevel } from '../src/core/formulas';

describe('Paying in installments', () => {
  it('puts in what you have toward the blast furnace, and building pays only the rest', () => {
    const s = newGame(0);
    const p = PROJECTS.find((x) => x.id === 'blastFurnace')!;
    const key = projectKey('blastFurnace');
    s.crowns = 100;
    s.bank = { ironBar: 10, planks: 60 };
    expect(putIn(s, key, p.crowns, p.items)).toBeNull();
    expect(s.crowns).toBe(0);
    expect(have(s, 'ironBar')).toBe(0); // committed: gone from the Storehouse
    expect(fundOf(s, key)).toEqual({ crowns: 100, items: { ironBar: 10, planks: 60 } });
    expect(stillNeeded(s, key, p.crowns, p.items).items).toEqual({ ironBar: p.items.ironBar! - 10, nails: p.items.nails, bricks: p.items.bricks });
    expect(putIn(s, key, p.crowns, p.items)).toBe('Nothing to put in yet');
    // Never more than the build needs.
    s.bank = { planks: 500 };
    expect(canPutIn(s, key, p.crowns, p.items).items).toEqual({});
    // Build with the rest.
    s.trials.push('bronze'); s.projects.push('smithy');
    s.xp.construction = xpForLevel(30); s.xp.smithing = xpForLevel(30);
    s.crowns = p.crowns; s.bank = { ironBar: 100, nails: 100, bricks: 100 };
    s.tally.ironOre = 1000; s.tally.nails = 1000;
    expect(buildProject(s, 'blastFurnace')).toBeNull();
    expect(s.crowns).toBe(100 + 80); // paid only what was left (plus the Iron quest's 80 crowns for finishing)
    expect(have(s, 'ironBar')).toBe(100 - (p.items.ironBar! - 10));
    expect(s.funding?.[key]).toBeUndefined();
  });

  it('works for outposts too, and what is put in is safe from commissions', () => {
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.projects.push('bridge'); s.trials.push('bronze', 'iron', 'steel');
    s.xp.construction = xpForLevel(30);
    const o = outpostDef(4)!;
    const key = outpostKey(4);
    s.bank = { hinges: 60 };
    s.board.unlocked = true;
    s.board.list = [{ id: 1, item: 'hinges', qty: 60, reward: 100, until: 99 }];
    expect(putIn(s, key, o.crowns, o.items)).toBeNull();
    expect(deliver(s, 1)).not.toBeNull(); // the hinges are committed to the outpost
    for (const [k, v] of Object.entries(o.items)) s.bank[k as keyof typeof s.bank] = (s.bank[k as keyof typeof s.bank] ?? 0) + v;
    s.crowns = o.crowns;
    expect(buildOutpost(s, 4)).toBeNull();
    expect(have(s, 'hinges')).toBe(60); // the build took only the hinges still needed: none
  });
});

it("the board doesn't post commissions for what a build you're paying into still needs", async () => {
  const { refreshBoard } = await import('../src/core/town');
  const s = newGame(0);
  s.board.unlocked = true;
  s.made = ['rivets', 'nails', 'bronzeWeapon'];
  s.inn = 5;
  const p = PROJECTS.find((x) => x.id === 'smithy')!; // needs bronze rivets
  s.crowns = 0; s.bank = { planks: 10 };
  putIn(s, projectKey('smithy'), p.crowns, p.items);
  for (let idx = 0; idx < 40; idx++) { refreshBoard(s, idx); expect(s.board.list.some((c) => c.item === 'rivets')).toBe(false); }
});
