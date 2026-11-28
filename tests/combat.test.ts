import { describe, expect, it } from 'vitest';
import { build, have, packCapacity, setJob, tick } from '../src/core/engine';
import { combatLevel, equip, fightJob, hitChance, maxHit, maxHp, strengthLevel, theirHitChance, xpPerDamage } from '../src/core/combat';
import { ENEMIES } from '../src/core/data';
import { xpForLevel } from '../src/core/formulas';
import { GameState, newGame } from '../src/core/state';

/** A fighter at combat level L in a full set of one metal, with plenty of Shrimp Hash and a 40-slot Backpack. */
function fighter(L: number, metal: 'bronze' | 'iron' | 'steel' | 'titanium' = 'bronze'): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true, kitchen: true, yard: true };
  s.xp.attack = s.xp.defence = xpForLevel(L);
  s.strength = xpForLevel(L);
  s.packId = 'backpack';
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm']) s.bank[`${metal}${slot}` as 'bronzeWeapon'] = 1;
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) expect(equip(s, slot, metal)).toBeNull();
  s.bank.shrimpHash = 1000;
  s.hp = maxHp(s);
  return s;
}

describe('Combat', () => {
  it('matches sim8_combat.py: stats at level 6 in Bronze against the quarry rat', () => {
    const s = fighter(6);
    const rat = ENEMIES[0];
    expect(combatLevel(s)).toBe(6);
    expect(maxHp(s)).toBe(14);
    expect(maxHit(s)).toBe(4); // floor(1 + (6 + 8) × 1 / 4)
    expect(hitChance(s, rat)).toBeCloseTo(14 / (14 + 14 * 1.25), 6); // 44%
    expect(theirHitChance(s, rat)).toBeCloseTo(9 / (9 + 14 * 1.25), 6); // 34%
    expect(xpPerDamage(1)).toBeCloseTo(0.46, 9);
    expect(xpPerDamage(4)).toBeCloseTo(0.46 * 1.25 ** 3, 9);
  });

  it('gear needs Attack or Defence at its metal level, and leaves the Storehouse while worn', () => {
    const s = fighter(5);
    s.bank.ironWeapon = 1;
    expect(equip(s, 'Weapon', 'iron')).toMatch(/Attack 10/);
    s.xp.attack = xpForLevel(10);
    expect(equip(s, 'Weapon', 'iron')).toBeNull();
    expect(have(s, 'ironWeapon')).toBe(0);
    expect(have(s, 'bronzeWeapon')).toBe(1);
  });

  it('an hour in area 1 at level 6 lands near the sim: kills, food and XP', () => {
    const s = fighter(6);
    setJob(s, fightJob(1));
    tick(s, 3600);
    const kills = s.stats.kills ?? 0;
    const eaten = s.stats.eaten ?? 0;
    // sim: 146 kills and 89 dishes an hour at 85% efficiency (here 100%, and you level up as you go)
    expect(kills).toBeGreaterThan(120);
    expect(kills).toBeLessThan(240);
    expect(eaten).toBeGreaterThan(40);
    expect(eaten).toBeLessThan(140);
    expect(s.xp.attack).toBeGreaterThan(xpForLevel(6));
    expect(s.xp.defence).toBe(xpForLevel(6)); // Accurate trains Attack, not Defence
    expect(s.crowns).toBeGreaterThan(0);
    expect((s.stats.knockouts ?? 0)).toBe(0);
  });

  it('styles route XP: Defensive trains Defence, Aggressive trains Strength', () => {
    const s = fighter(6);
    s.style = 'defensive';
    setJob(s, fightJob(1));
    tick(s, 600);
    expect(s.xp.defence).toBeGreaterThan(xpForLevel(6));
    expect(s.xp.attack).toBe(xpForLevel(6));
    const t = fighter(6);
    t.style = 'aggressive';
    setJob(t, fightJob(1));
    tick(t, 600);
    expect(t.strength).toBeGreaterThan(xpForLevel(6) + 50);
    expect(t.xp.attack).toBe(xpForLevel(6));
  });

  it('two areas up with no food gets you knocked out, and the spoils in your pack are lost', () => {
    const s = fighter(1);
    s.bank.shrimpHash = 0;
    setJob(s, fightJob(3));
    tick(s, 3600);
    expect(s.stats.knockouts ?? 0).toBeGreaterThan(0);
  });

  it('with no food you head home when hurt, heal, and go back out', () => {
    const s = fighter(6);
    s.bank.shrimpHash = 0;
    setJob(s, fightJob(1));
    tick(s, 1800);
    expect(s.stats.kills ?? 0).toBeGreaterThan(10);
    expect(s.job?.kind).toBe('fight');
    expect(s.log.some((l) => l.hint && l.msg.includes('run out of food'))).toBe(true);
  });

  it('switching jobs walks home first and deposits the spoils', () => {
    const s = fighter(6);
    setJob(s, fightJob(1));
    tick(s, 300);
    setJob(s, null);
    tick(s, 120);
    expect(s.job).toBeNull();
    expect(Object.keys(s.pack).length).toBe(0);
    expect((s.bank.stone ?? 0) + (s.bank.clay ?? 0) + (s.bank.bronzeOre ?? 0) + (s.bank.softwood ?? 0) + (s.bank.potato ?? 0) + (s.bank.flax ?? 0) + (s.bank.shrimp ?? 0)).toBeGreaterThan(0);
  });

  it('Strength takes 10% of gathering XP and adds 0.5% carry a level', () => {
    const s = newGame(0);
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tick(s, 600);
    expect(s.strength).toBeCloseTo(0.1 * s.xp.mining, 6);
    const t = newGame(0);
    t.packId = 'packFrame';
    t.strength = xpForLevel(21);
    expect(strengthLevel(t)).toBe(21);
    expect(packCapacity(t)).toBe(Math.floor(80 * 1.1));
  });

  it('the Training Yard needs a weapon to train with', () => {
    const s = newGame(0);
    s.buildings = { kitchen: true };
    s.xp.cooking = xpForLevel(10);
    s.bank = { titaniumBar: 6, firebricks: 20, hardPlanks: 30 };
    expect(build(s, 'yard')).toMatch(/weapon/);
    s.bank.bronzeWeapon = 1;
    expect(build(s, 'yard')).toBeNull();
  });
});
