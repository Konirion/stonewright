// Carry-over (Tools, added 2026-11-30): forging the next metal's pickaxe or axe never makes you slower.
import { describe, expect, it } from 'vitest';
import { METALS } from '../src/core/data';
import { carriedPlus, craftTool, toolRung } from '../src/core/engine';
import { TOOL_MAX_PLUS, toolPower, xpForLevel } from '../src/core/formulas';
import { newGame } from '../src/core/state';

describe('Tool carry-over', () => {
  it('a new tool is never slower than the one it replaces, and only just as fast', () => {
    const s = newGame(0);
    for (let tier = 1; tier < METALS.length; tier++) {
      for (let plus = 0; plus <= TOOL_MAX_PLUS; plus++) {
        s.tools.pickaxe = { tier, plus };
        const p = carriedPlus(s, 'pickaxe', tier + 1);
        const was = toolPower(toolRung(tier), plus);
        expect(toolPower(toolRung(tier + 1), p)).toBeGreaterThanOrEqual(was - 1e-9);
        if (p > 0) expect(toolPower(toolRung(tier + 1), p - 1)).toBeLessThan(was);
      }
    }
  });

  it('keeps about 5 or 6 below the old +', () => {
    const s = newGame(0);
    s.tools.axe = { tier: 2, plus: 10 };
    expect(carriedPlus(s, 'axe', 3)).toBe(5);
    s.tools.axe = { tier: 2, plus: 20 };
    expect(carriedPlus(s, 'axe', 3)).toBe(14);
    s.tools.axe = { tier: 2, plus: 3 };
    expect(carriedPlus(s, 'axe', 3)).toBe(0);
  });

  it('forging uses it', () => {
    const s = newGame(0);
    s.buildings = { ...s.buildings, furnace: true, anvil: true };
    s.xp.smithing = xpForLevel(20);
    s.trials.push('bronze', 'iron');
    s.tools.pickaxe = { tier: 2, plus: 12 };
    s.bank.steelBar = 10; s.bank.planks = 4; // and planks for the handle (2026-12-02)
    expect(craftTool(s, 'pickaxe', 3)).toBeNull();
    expect(s.tools.pickaxe).toEqual({ tier: 3, plus: carriedPlus({ ...s, tools: { ...s.tools, pickaxe: { tier: 2, plus: 12 } } }, 'pickaxe', 3) });
    expect(s.tools.pickaxe.plus).toBeGreaterThan(0);
  });
});
