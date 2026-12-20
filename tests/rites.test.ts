// Rites at the Sanctum (design doc: Magic and enchanting, Rites; 2026-12-14): one at a time, paid for each morning.
import { describe, expect, it } from 'vitest';
import { RITES } from '../src/core/data';
import { gatherYield, hirelingRateFor, nodeById, riteCost, riteEffect, riteSize, setRite, stepDuration } from '../src/core/engine';
import { xpForLevel } from '../src/core/formulas';
import { deserialize, newGame, serialize, type GameState } from '../src/core/state';
import { DAY_S, advance } from '../src/core/town';

function mage(magic = 45): GameState {
  const s = newGame(0);
  s.buildings = { sanctum: true, sawpit: true };
  s.trials = ['bronze', 'iron', 'steel'];
  s.xp.magic = xpForLevel(magic);
  s.crowns = 100;
  return s;
}

describe('Rites', () => {
  it('cost 8 crowns a day in the Titanium age and 15% more with each age, and give 6% to 10%, the Road twice that and Lore half as much again', () => {
    const s = mage(1);
    expect(riteCost(s)).toBe(8);
    s.trials.push('titanium');
    expect(riteCost(s)).toBe(9);
    expect(riteSize(s, 'plenty')).toBeCloseTo(0.06, 9);
    s.xp.magic = xpForLevel(99);
    expect(riteSize(s, 'plenty')).toBeCloseTo(0.1, 9);
    expect(riteSize(s, 'road')).toBeCloseTo(0.2, 9);
    expect(riteSize(s, 'lore')).toBeCloseTo(0.15, 9);
  });
  it('need the Sanctum, the Magic level and the crowns; one at a time', () => {
    const s = mage(1);
    expect(setRite(s, 'plenty')).toBe('Needs Magic 10');
    expect(setRite(s, 'road')).toBeNull();
    expect(s.crowns).toBe(92);
    expect(setRite(s, 'road')).toBeNull(); // already held: no second charge
    expect(s.crowns).toBe(92);
    s.xp.magic = xpForLevel(45);
    expect(setRite(s, 'plenty')).toBeNull();
    expect(riteEffect(s, 'road')).toBe(0);
    expect(s.crowns).toBe(84);
    s.crowns = 5;
    expect(setRite(s, 'lore')).toBe('Needs 8 crowns');
    expect(s.rite).toBe('plenty');
    s.buildings = {};
    expect(setRite(s, 'road')).toBe('Needs the Sanctum');
  });
  it('is paid for each morning, lapses when you are short, and comes back when you are not', () => {
    const s = mage();
    s.crowns = 21;
    setRite(s, 'plenty');
    advance(s, DAY_S);
    expect(Math.round(s.crowns)).toBe(5);
    expect(s.ledger!.rites).toBe(8);
    expect(riteEffect(s, 'plenty')).toBeGreaterThan(0);
    advance(s, DAY_S);
    expect(riteEffect(s, 'plenty')).toBe(0);
    expect(s.log.some((e) => /Not enough crowns for the Rite of Plenty/.test(e.msg))).toBe(true);
    s.crowns = 500;
    advance(s, DAY_S);
    expect(riteEffect(s, 'plenty')).toBeGreaterThan(0);
    expect(deserialize(serialize(s))!.rite).toBe('plenty');
    setRite(s, null);
    const c = s.crowns;
    advance(s, DAY_S);
    expect(s.crowns).toBeGreaterThanOrEqual(c);
  });
  it('each one does what it says', () => {
    const with_ = (id: (typeof RITES)[number]['id'], f: (s: GameState) => number) => { const s = mage(); const a = f(s); setRite(s, id); return f(s) / a; };
    const k = 1 + riteSize(mage(), 'plenty');
    const y = mage(); const y0 = gatherYield(y, nodeById('stone')); setRite(y, 'plenty');
    expect(gatherYield(y, nodeById('stone')) - y0).toBeCloseTo(k - 1, 6); // adds to the other yield bonuses
    expect(gatherYield(y, nodeById('stone'))).toBeGreaterThan(y0);
    expect(with_('maker', (s) => stepDuration(s, { kind: 'craft', recipe: 'saw-softwood', t: 0 }))).toBeCloseTo(1 / k, 6);
    expect(with_('road', (s) => stepDuration(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 }))).toBeCloseTo(1 - riteSize(mage(), 'road'), 6);
    expect(with_('road', (s) => stepDuration(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, false))).toBeCloseTo(1 - riteSize(mage(), 'road'), 6); // hirelings walk less too
    expect(with_('crew', (s) => hirelingRateFor(s, {}))).toBeCloseTo(k, 6);
  });
});
