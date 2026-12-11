// Tool levels (Tools, 2026-12-10): four per metal, 3% each, kept when you forge the next metal.
import { describe, expect, it } from 'vitest';
import { METALS, PARTS } from '../src/core/data';
import { craftTool, toolUpgradeInfo, upgradeTool } from '../src/core/engine';
import { TOOL_MAX_PLUS, TOOL_PER_METAL, toolPower, toolUpgradeCost, xpForLevel } from '../src/core/formulas';
import { deserialize, newGame, serialize } from '../src/core/state';

const smithy = () => {
  const s = newGame(0);
  s.buildings = { ...s.buildings, furnace: true, anvil: true };
  s.xp.smithing = xpForLevel(20);
  return s;
};

describe('Tool levels', () => {
  it('each level is 3%, 32 in all', () => {
    expect(TOOL_MAX_PLUS).toBe(32);
    expect(toolPower(1, 0)).toBe(1);
    expect(toolPower(1, 1)).toBeCloseTo(1.03, 10);
    expect(toolPower(1, 32)).toBeCloseTo(1.96, 10);
  });

  it('a tool takes the levels of its own metal and below', () => {
    const s = smithy();
    s.tools.pickaxe = { tier: 1, plus: 3 };
    expect(toolUpgradeInfo(s, 'pickaxe').lock).toBeNull();
    s.tools.pickaxe = { tier: 1, plus: 4 };
    expect(toolUpgradeInfo(s, 'pickaxe').lock).toBe('Bronze tools stop at +4');
    s.tools.pickaxe = { tier: 2, plus: 4 };
    expect(toolUpgradeInfo(s, 'pickaxe').lock).toBeNull();
  });

  it("level L is paid in metal floor(L / 4)'s parts at a price that never changes", () => {
    const s = smithy();
    for (const tier of [3, 8]) {
      s.tools.axe = { tier, plus: 5 }; // the sixth level: Iron's second
      const iron = PARTS.find((p) => p.metal === 'iron')!;
      expect(toolUpgradeInfo(s, 'axe').cost[iron.id]).toBe(toolUpgradeCost(METALS[1].rung, 5, iron.perBar));
    }
  });

  it('upgrading pays and adds a level', () => {
    const s = smithy();
    s.tools.pickaxe = { tier: 1, plus: 0 };
    const { cost } = toolUpgradeInfo(s, 'pickaxe');
    s.bank = { ...s.bank, ...cost };
    expect(upgradeTool(s, 'pickaxe')).toBeNull();
    expect(s.tools.pickaxe.plus).toBe(1);
  });

  it('a new tool keeps its levels', () => {
    const s = smithy();
    s.trials.push('bronze', 'iron');
    s.tools.pickaxe = { tier: 2, plus: 7 };
    s.bank.steelBar = 10; s.bank.planks = 4;
    expect(craftTool(s, 'pickaxe', 3)).toBeNull();
    expect(s.tools.pickaxe).toEqual({ tier: 3, plus: 7 });
  });

  it('old saves turn +n into the level at least as fast, up to what the metal takes', () => {
    const old = newGame(0) as unknown as Record<string, unknown>;
    delete old.toolsV;
    (old.tools as Record<string, { tier: number; plus: number }>).pickaxe = { tier: 5, plus: 10 };
    (old.tools as Record<string, { tier: number; plus: number }>).axe = { tier: 1, plus: 10 };
    const s = deserialize(serialize(old as never))!;
    expect(s.tools.pickaxe.plus).toBe(10); // old +10 was 29.3% faster: 10 levels is 30%
    expect(s.tools.axe.plus).toBe(TOOL_PER_METAL); // Bronze takes 4
    expect(s.toolsV).toBe(1);
  });
});
