import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { have, nodeById, nodeLock, recipeById, recipeLock, setJob, tick, toolCraftLock } from '../src/core/engine';
import { coalPerBar, orePerBar, smeltActionTime } from '../src/core/formulas';
import { slotGates } from '../src/core/hirelings';
import { GameState, newGame as freshGame } from '../src/core/state';
import {
  DAY_S, RUSH_MULT, advance, buildProject, displayTrophy, trophyLock,
} from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const rich = (): GameState => {
  const s = newGame(0);
  s.seed = 3;
  s.xp.construction = 1e7;
  s.crowns = 50_000;
  s.bank = { planks: 999, stone: 999, nails: 999, bricks: 999, hardPlanks: 999, hinges: 999, firebricks: 999, steelBar: 999 };
  // In the Steel age with Coal and Fire's other steps done, so the River Bridge (its age project) can be built.
  s.trials = ['bronze', 'iron'];
  s.tally.coal = 100; s.tally.steelBar = 25; s.bosses[2] = 1; // Coal and Fire: 25 bars and Ironbristle since 2026-12-06
  s.xp.smithing = 1e7;
  s.storehouse.ore = 15; // room for the river bridge's 600 stone in one go (2026-12-06)
  s.stores = { treasury: 20 }; // and a purse that holds 50,000 crowns and more
  return s;
};

describe('Town projects', () => {
  it('need Construction, crowns and materials, and are built once', () => {
    const s = newGame(0);
    expect(raiseProject(s, 'bridge')).toMatch(/blast furnace/); // an age project waits for its age
    const r = rich();
    expect(raiseProject(r, 'bridge')).toBeNull();
    expect(r.crowns).toBe(48_000 + 200); // the bridge finishes Coal and Fire, which pays 200
    expect(r.bank.hinges).toBe(939);
    expect(r.trials).toContain('steel'); // the bridge opens the Titanium age
    expect(buildProject(r, 'bridge')).toBe('Built');
    r.crowns = 10;
    expect(buildProject(r, 'marketHall')).toMatch(/Not enough/);
  });

  it('the River Bridge opens the Titanium lode', () => {
    const s = rich();
    s.xp.mining = 1e7;
    expect(nodeLock(s, nodeById('titaniumOre'))).toMatch(/river bridge/);
    raiseProject(s, 'bridge');
    s.tools.pickaxe = { tier: 3, plus: 0 };
    expect(nodeLock(s, nodeById('titaniumOre'))).toBeNull();
  });

  it('the Bunkhouse is the lodging gate for hireling slot 3', () => {
    const s = rich();
    expect(slotGates(s, 2).find((g) => g.label.startsWith('Bunkhouse'))!.met).toBe(false);
    buildProject(s, 'bunkhouse');
    expect(slotGates(s, 2).find((g) => g.label.startsWith('Bunkhouse'))!.met).toBe(true);
  });

  it('the Market Hall posts one extra 1.5× rush order each morning, gone at evening', () => {
    const s = rich();
    s.board.unlocked = true;
    s.made = ['planks', 'bricks', 'nails', 'rivets'];
    buildProject(s, 'marketHall');
    advance(s, DAY_S - (s.time % DAY_S) + 1); // Morning posting
    const rush = s.board.list.filter((c) => c.rush);
    expect(rush).toHaveLength(1);
    advance(s, DAY_S / 2); // Evening posting
    expect(s.board.list.some((c) => c.rush)).toBe(false);
    expect(RUSH_MULT).toBe(1.5);
  });

  it('rush orders never stack up over time away: at most one, gone at evening (2026-12-03)', async () => {
    const { catchUp } = await import('../src/core/town');
    const s = rich();
    s.board.unlocked = true;
    s.made = ['planks', 'bricks', 'nails', 'rivets', 'ironBar', 'steelBar'];
    buildProject(s, 'marketHall');
    for (let away = 0; away < 40; away++) { // many short times away: each used to give every order 2 more postings
      catchUp(s, s.lastTick + (away % 3 === 0 ? 4 * 3600 : 15 * 60) * 1000);
      expect(s.board.list.filter((c) => c.rush).length).toBeLessThanOrEqual(1);
    }
  });

  it('the Trophy Hall takes a full set and 1,000 crowns per metal', () => {
    const s = rich();
    s.trials = ['bronze'];
    expect(trophyLock(s, 'bronze')).toMatch(/trophy hall/);
    buildProject(s, 'trophyHall');
    expect(trophyLock(s, 'bronze')).toMatch(/missing weapon, body, shield, helm/);
    Object.assign(s.bank, { bronzeWeapon: 2, bronzeBody: 1, bronzeShield: 1, bronzeHelm: 1 });
    const crowns = s.crowns;
    expect(displayTrophy(s, 'bronze')).toBeNull();
    expect(s.crowns).toBe(crowns - 1000);
    expect(have(s, 'bronzeWeapon')).toBe(1);
    expect(have(s, 'bronzeHelm')).toBe(0);
    expect(trophyLock(s, 'bronze')).toBe('On display');
  });
});

describe('Titanium tier', () => {
  it('is gated by the River Bridge and matches the Tiers table', () => {
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    s.xp.smithing = 1e7;
    s.trials = ['bronze', 'iron'];
    expect(recipeLock(s, recipeById('smelt-titanium'))).toMatch(/river bridge/);
    expect(toolCraftLock(s, 'pickaxe', 4)).toMatch(/river bridge/);
    s.trials.push('steel');
    expect(recipeLock(s, recipeById('smelt-titanium'))).toBeNull();
    const r = recipeById('smelt-titanium');
    expect(r.inputs.titaniumOre! * 8).toBeCloseTo(orePerBar(4), 9);
    expect(r.inputs.coal! * 8).toBe(coalPerBar(4));
    expect(smeltActionTime(4)).toBeCloseTo(20.736, 3);
    expect(recipeById('gear-titanium-weapon').inputs).toEqual({ titaniumBar: 8, steelBar: 2 });
  });

  it('clay recipes: bricks, fire clay and firebricks', () => {
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    s.xp.smithing = 1e7;
    s.trials = ['bronze', 'iron', 'steel'];
    s.bank = { clay: 100, coal: 100, charcoal: 10, titaniumOre: 10 };
    setJob(s, { kind: 'craft', recipe: 'mix-fireclay', t: 0 });
    tick(s, 8 * 1.2 ** 3 * 2 + 0.1);
    expect(have(s, 'fireClay')).toBe(8); // 4 clay + 1 titanium ore make 4 fire clay
    setJob(s, { kind: 'craft', recipe: 'fire-firebricks', t: 0 });
    tick(s, 14 * 1.2 ** 3 * 4 + 0.1);
    expect(have(s, 'firebricks')).toBe(4); // 2 fire clay + 1 coal make 1 firebrick
    setJob(s, { kind: 'craft', recipe: 'bake-bricks', t: 0 });
    tick(s, 12 * 3 + 0.1);
    expect(have(s, 'bricks')).toBe(3); // 2 clay + 1 charcoal make 1 brick
  });
});
