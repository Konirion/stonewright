// Tackle (Tools, added 2026-11-30): one upgrade for every fishing tool, two levels per metal, each level always
// paid in the same metal's part, and locked until you can smith that metal.
import { describe, expect, it } from 'vitest';
import { ItemId, METALS, NODES } from '../src/core/data';
import { gatherTime, tackleInfo, upgradeTackle } from '../src/core/engine';
import { TACKLE_PER_METAL, tackleMult, xpForLevel } from '../src/core/formulas';
import { deserialize, newGame, serialize } from '../src/core/state';

function fisher(smithing: number) {
  const s = newGame(0);
  s.buildings = { ...s.buildings, anvil: true, dock: true };
  s.fishTools.push('net');
  s.xp.smithing = xpForLevel(smithing);
  return s;
}
const stock = (s: ReturnType<typeof newGame>) => { for (const k of ['rivets', 'nails', 'hinges', 'gears', 'bearings', 'springs', 'plates', 'sigils', 'cord', 'rope'] as ItemId[]) s.bank[k] = 10_000; };

describe('Tackle', () => {
  it('has two levels per metal, each always in the same part', () => {
    const s = fisher(99);
    stock(s);
    const parts: string[] = [];
    while (tackleInfo(s).metal) {
      const { cost } = tackleInfo(s);
      parts.push(Object.keys(cost).find((k) => k !== 'cord' && k !== 'rope')!);
      expect(upgradeTackle(s)).toBeNull();
    }
    expect(s.tackle).toBe(METALS.length * TACKLE_PER_METAL);
    expect(parts).toEqual(['rivets', 'rivets', 'nails', 'nails', 'hinges', 'hinges', 'gears', 'gears', 'bearings', 'bearings', 'springs', 'springs', 'plates', 'plates', 'sigils', 'sigils']);
    expect(tackleInfo(s).lock).toBe('Top level');
  });

  it('uses cord up to Titanium and rope after', () => {
    const s = fisher(99);
    s.tackle = 7;
    expect(tackleInfo(s).cost.cord).toBe(6);
    s.tackle = 8;
    expect(tackleInfo(s).cost.rope).toBe(6);
  });

  it('stops at the band of the best metal you can smith', () => {
    const s = fisher(15); // iron (Smithing 10) but not steel (20)
    stock(s);
    while (!tackleInfo(s).lock) upgradeTackle(s);
    expect(s.tackle).toBe(4);
    expect(tackleInfo(s).lock).toBe('Needs Smithing 20');
  });

  it('needs a fishing tool and the Anvil', () => {
    const s = newGame(0);
    expect(tackleInfo(s).lock).toBe('Needs a fishing tool');
    s.fishTools.push('net');
    expect(tackleInfo(s).lock).toBe('Needs the Anvil');
  });

  it('makes every fishing spot faster, 3% a level', () => {
    const s = fisher(99);
    const shrimp = NODES.find((n) => n.tool === 'net')!;
    const before = gatherTime(s, shrimp);
    s.tackle = 10;
    expect(gatherTime(s, shrimp)).toBeCloseTo(before / tackleMult(10), 9);
    expect(tackleMult(10)).toBeCloseTo(1.3, 9);
  });

  it('starts at 0 for old saves', () => {
    const raw = JSON.parse(serialize(newGame(0)));
    delete raw.tackle;
    expect(deserialize(JSON.stringify(raw))!.tackle).toBe(0);
  });
});
