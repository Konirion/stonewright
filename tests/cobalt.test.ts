import { describe, expect, it } from 'vitest';
import { craftFishTool, craftTool, have, nodeById, recipeById, recipeLock, setJob, stepDuration, tick, trialProgress } from '../src/core/engine';
import { buildRoad, roadLock } from '../src/core/town';
import { roadCost } from '../src/core/data';
import { tripTime, xpForLevel } from '../src/core/formulas';
import { GameState, newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

function smith(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true, bench: true, dock: true };
  s.trials = ['bronze', 'iron', 'steel', 'titanium'];
  s.projects = ['bridge', 'ferry']; // Bluewater Isle
  for (const k of ['mining', 'smithing', 'crafting', 'construction', 'fishing', 'woodcutting'] as const) s.xp[k] = xpForLevel(50);
  return s;
}

describe('Cobalt age', () => {
  it('a Cobalt bar is 16 heats: 30 ore and 48 coal, once the Island Ferry opens the Cobalt age', () => {
    const s = smith();
    s.research.push('smelt1', 'smelt2', 'smelt3', 'saw1', 'saw2', 'saw3', 'spin1', 'spin2', 'spin3'); // the old ratios: every craft-efficiency book read (2026-12-06)
    s.bank = { cobaltOre: 100, coal: 100 };
    s.trials = ['bronze', 'iron', 'steel'];
    expect(recipeLock(s, recipeById('smelt-cobalt'))).toMatch(/island ferry/);
    s.trials.push('titanium');
    setJob(s, { kind: 'craft', recipe: 'smelt-cobalt', t: 0 });
    tick(s, (16 * 12 * 1.2 ** 4) / 1.5 + 1); // smelting is a third faster than listed (2026-12-03)
    expect(have(s, 'cobaltBar')).toBeCloseTo(1, 9);
    expect(100 - have(s, 'cobaltOre')).toBeCloseTo(30, 6);
    // 48 coal, less any heats that burned none (a Smithing level's chance, 2026-12-03): 3 a heat.
    const coal = 100 - have(s, 'coal');
    expect(coal).toBeLessThanOrEqual(48 + 1e-6);
    expect(coal % 3).toBeCloseTo(0, 6);
  });

  it('a Cobalt sword and platebody take a cut sapphire (2026-12-14: every piece did), and a full set no longer opens an age', () => {
    const s = smith();
    s.bank = { cobaltBar: 200, titaniumBar: 100, cutSapphire: 12, leather: 2 };
    s.tally.bearings = 40; // the Into the Deep quest's other steps
    s.tools.pickaxe = { tier: 5, plus: 0 };
    for (const p of ['weapon', 'body', 'shield', 'helm']) {
      expect(recipeById(`gear-cobalt-${p}`).inputs.cutSapphire).toBe(p === 'weapon' || p === 'body' ? 1 : undefined);
      const item = `cobalt${p[0].toUpperCase()}${p.slice(1)}` as 'cobaltWeapon';
      setJob(s, { kind: 'craft', recipe: `gear-cobalt-${p}`, t: 0 });
      for (let t = 0; t < 600 && have(s, item) < 1; t += 1) tick(s, 1);
      setJob(s, null);
    }
    expect(trialProgress(s, 'cobalt')).toBe(4);
    expect(s.trials).not.toContain('cobalt'); // the high pass does that now
    expect(have(s, 'cutSapphire')).toBe(12 - 2);
    expect(have(s, 'leather')).toBe(0); // the platebody's two (2026-12-16)
    expect(recipeById('gear-iron-body').inputs.leather).toBeUndefined(); // not before Steel: iron armour is for hunting boars
  });

  it('soft gate: without cut sapphires, a sword or platebody takes 3 rough ones and 1.5x the Cobalt bars', () => {
    const r = recipeById('gear-cobalt-weapon-rough');
    expect(r.inputs.sapphire).toBe(3);
    expect(r.inputs.cutSapphire).toBeUndefined();
    expect(r.inputs.cobaltBar).toBe(12);
    expect(r.inputs.titaniumBar).toBe(2);
    const s = smith();
    s.xp.crafting = 0; // no Crafting at all
    s.bank = { cobaltBar: 100, titaniumBar: 100, sapphire: 12, leather: 2 };
    s.tally.bearings = 40;
    s.tools.pickaxe = { tier: 5, plus: 0 };
    for (const p of ['weapon', 'body', 'shield', 'helm']) {
      const item = `cobalt${p[0].toUpperCase()}${p.slice(1)}` as 'cobaltWeapon';
      setJob(s, { kind: 'craft', recipe: `gear-cobalt-${p}${p === 'weapon' || p === 'body' ? '-rough' : ''}`, t: 0 });
      for (let t = 0; t < 600 && have(s, item) < 1; t += 1) tick(s, 1);
      setJob(s, null);
    }
    expect(trialProgress(s, 'cobalt')).toBe(4);
    expect(have(s, 'sapphire')).toBe(12 - 6);
  });

  it('a Cobalt pickaxe opens the black-rock seam on Bluewater Isle, where rubies turn up from Mining 47', () => {
    const s = smith();
    s.bank = { cobaltBar: 4 };
    expect(craftTool(s, 'pickaxe', 5)).toMatch(/planks/); // a hardwood handle too (2026-12-02)
    s.bank.hardPlanks = 4;
    expect(craftTool(s, 'pickaxe', 5)).toBeNull();
    s.xp.mining = xpForLevel(47);
    s.rubyPity = 720; // 80 swings short of the guarantee (1 in 400, sure by the 800th)
    setJob(s, { kind: 'gather', node: 'cobaltOre', phase: 'gather', t: 0 });
    tick(s, 81 * 13 * 1.2 ** 4);
    expect(have(s, 'ruby')).toBeGreaterThanOrEqual(1); // pity by the 800th action
  });

  it('the Drift Net (2 cobalt bars, 20 rope) catches tuna; rope is twisted from hemp', () => {
    const s = smith();
    s.bank = { cobaltBar: 2, rope: 19 };
    expect(craftFishTool(s, 'driftNet')).toMatch(/Not enough/);
    s.bank.rope = 20;
    expect(craftFishTool(s, 'driftNet')).toBeNull();
    expect(nodeById('tuna').tool).toBe('driftNet');
    expect(recipeById('twist-rope').outputs.rope! / recipeById('twist-rope').inputs.hemp!).toBeCloseTo(0.8, 9);
  });

  it('roads cost crowns and bearings, and cut every trip leg by 1% of what is left, with no cap (2026-12-06)', () => {
    const s = smith();
    s.stores = { treasury: 30 }; // a purse that holds a million crowns
    s.crowns = 1e6;
    s.bank = { bearings: 1000, stone: 10000 };
    const job = { kind: 'gather' as const, node: 'stone', phase: 'out' as const, t: 0 };
    const before = stepDuration(s, job);
    expect(before).toBeCloseTo(tripTime(1) / 2, 6);
    for (let i = 0; i < 25; i++) expect(buildRoad(s)).toBeNull();
    expect(roadLock(s)).toBeNull(); // no top level any more
    expect(stepDuration(s, job)).toBeCloseTo(before * 0.99 ** 25, 6); // about 22% shorter
    const total = Array.from({ length: 25 }, (_, n) => roadCost(n).crowns).reduce((a, b) => a + b, 0);
    expect(1e6 - s.crowns).toBe(total);
    expect(total).toBeGreaterThan(25_000);
    expect(total).toBeLessThan(35_000);
  });
});

it('the tuna banks work like every other fishing spot (the Drift Net counts as a fishing tool)', async () => {
  const { nodeLock, gatherTime } = await import('../src/core/engine');
  const s = newGame(0);
  s.buildings = { dock: true };
  s.xp.fishing = xpForLevel(40);
  s.projects = ['ferry'];
  expect(() => nodeLock(s, nodeById('tuna'))).not.toThrow();
  expect(nodeLock(s, nodeById('tuna'))).toMatch(/Drift Net/);
  s.fishTools = ['net', 'driftNet'];
  expect(nodeLock(s, nodeById('tuna'))).toBeNull();
  expect(gatherTime(s, nodeById('tuna'))).toBeGreaterThan(0);
});
