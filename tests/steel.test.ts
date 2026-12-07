import { describe, expect, it } from 'vitest';
import {
  UNDER_TIER_PENALTY, craftTool, gatherTime, have, nodeById, nodeLock, recipeById, recipeLock, setJob, tick,
  toolCraftLock,
} from '../src/core/engine';
import { coalPerBar, orePerBar, smeltActionTime, smeltSlicesPerBar } from '../src/core/formulas';
import { newGame as freshGame } from '../src/core/state';
import { itemValueSeconds } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

describe('Steel tier', () => {
  it('is locked behind Mining/Smithing 20 and the Iron trial', () => {
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    expect(nodeLock(s, nodeById('coal'))).toMatch(/Mining 20/);
    s.xp.smithing = 1e6;
    s.trials = ['bronze'];
    expect(recipeLock(s, recipeById('smelt-steel'))).toMatch(/blast furnace/);
    expect(toolCraftLock(s, 'pickaxe', 3)).toMatch(/blast furnace/);
    s.trials.push('iron');
    expect(recipeLock(s, recipeById('smelt-steel'))).toBeNull();
    expect(recipeLock(s, recipeById('gear-steel-weapon'))).toBeNull();
    expect(recipeById('gear-steel-weapon').inputs).toEqual({ steelBar: 10, ironBar: 2.5 });
  });

  it('Steel is iron ore and coal, matching the Tiers table: 4 slices of 1.25 iron ore + 2 coal, 17.3 s each', () => {
    const r = recipeById('smelt-steel');
    expect(smeltSlicesPerBar(3)).toBe(4);
    expect(r.inputs.ironOre! * 4).toBeCloseTo(orePerBar(3), 9);
    expect(r.inputs.charcoal).toBeUndefined(); // no charcoal from Steel on
    expect(r.inputs.coal! * 4).toBe(coalPerBar(3));
    expect(r.outputs.steelBar).toBe(0.25);
    expect(smeltActionTime(3)).toBeCloseTo(17.28, 2);
  });

  it('an Iron pickaxe mines coal at x4; a Steel one at full speed', () => {
    const s = newGame(0);
    s.xp.mining = 1e6;
    s.xp.smithing = 1e6;
    s.buildings = { furnace: true, anvil: true, sawpit: true };
    s.trials = ['bronze', 'iron'];
    s.tools.pickaxe = { tier: 2, plus: 0 };
    const slow = gatherTime(s, nodeById('coal'));
    s.bank.steelBar = 4; s.bank.planks = 4; // bars, and planks for the handle
    expect(craftTool(s, 'pickaxe', 3)).toBeNull();
    expect(slow / gatherTime(s, nodeById('coal'))).toBeCloseTo(UNDER_TIER_PENALTY * 1.15, 5);
  });

  it('hardwood saws 5 logs into 4 planks', () => {
    const s = newGame(0);
    s.research.push('smelt1', 'smelt2', 'smelt3', 'saw1', 'saw2', 'saw3', 'spin1', 'spin2', 'spin3'); // the old ratios: every craft-efficiency book read (2026-12-06)
    s.xp.construction = 1e6;
    s.buildings.sawpit = true;
    s.bank.hardwood = 10;
    setJob(s, { kind: 'craft', recipe: 'saw-hardwood', t: 0 });
    tick(s, 12 * 1.44 * 10 + 1);
    expect(have(s, 'hardPlanks')).toBeCloseTo(8, 6);
    expect(itemValueSeconds('steelWeapon')).toBeGreaterThan(itemValueSeconds('ironWeapon'));
  });
});
