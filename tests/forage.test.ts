import { describe, expect, it } from 'vitest';
import { have, setJob, tick } from '../src/core/engine';
import { FORAGE, exploreLock, exploreSeconds, foraging, nextDiscovery } from '../src/core/explore';
import { BERRY_HEAL, dishHeal, equip, foods } from '../src/core/combat';
import { newGame } from '../src/core/state';

/** A fresh game with Kettle Hollow searched as far as it goes for now (copper and tin, and the quarry rats). */
function hollowDone() {
  const s = newGame(0);
  s.seed = 5;
  s.made = ['bronzeWeapon'];
  s.bank.bronzeWeapon = 1;
  equip(s, 'Weapon', 'bronze');
  s.discovered.push('bronzeOre', 'enemy:1');
  return s;
}

describe('Foraging and wild berries', () => {
  it('once an area has nothing new, exploring there forages instead of stopping', () => {
    const s = hollowDone();
    expect(nextDiscovery(s, 1)).toBeNull();
    expect(exploreLock(s, 1)).toBeNull();
    expect(foraging(s, 1)).toBe(true);
    setJob(s, { kind: 'explore', area: 1, t: 0 });
    tick(s, 60 * exploreSeconds(1) + 1); // an hour
    expect(s.job?.kind).toBe('explore'); // still going
    // About 0.5 × 3 = 1.5 berries a stretch: 60 to 120 in an hour.
    expect(have(s, 'berries')).toBeGreaterThan(50);
    expect(have(s, 'berries')).toBeLessThan(130);
    // A little of what's lying about too, far below gathering.
    const raw = have(s, 'stone') + have(s, 'clay') + have(s, 'bronzeOre') + have(s, 'softwood');
    expect(raw).toBeGreaterThan(15);
    expect(raw).toBeLessThan(70);
  });

  it('berries only grow in Kettle Hollow', () => {
    const s = hollowDone();
    s.discovered.push('ironOre', 'silverOre', 'enemy:2');
    s.xp.mining = 1e9; // levels for everything, so the hills can run out of finds
    while (nextDiscovery(s, 2)) s.discovered.push(nextDiscovery(s, 2)!.id);
    setJob(s, { kind: 'explore', area: 2, t: 0 });
    tick(s, 30 * exploreSeconds(2) + 1);
    expect(have(s, 'berries')).toBe(0);
  });

  it('berries are raw food, a third of a Shrimp Hash, eaten after any dish', () => {
    expect(dishHeal('berries')).toBe(BERRY_HEAL);
    expect(BERRY_HEAL / dishHeal('shrimpHash')).toBeCloseTo(1 / 3, 6);
    expect(foods().at(-1)).toBe('berries');
    expect(FORAGE.berryChance).toBeLessThan(1);
  });

  it('a fight packs berries when there are no dishes, and eats them', () => {
    const s = hollowDone();
    s.bank.berries = 40;
    setJob(s, { kind: 'fight', area: 1, phase: 'out', t: 0 });
    tick(s, 1800);
    expect(have(s, 'berries') + (s.pack.berries ?? 0)).toBeLessThan(40);
  });
});

describe('Foraging gets better with Agility', () => {
  it('+4% berries per Agility level: about twice as many at Agility 25', async () => {
    const { berryMult } = await import('../src/core/explore');
    const { xpForLevel } = await import('../src/core/formulas');
    const count = (agility: number) => {
      const s = hollowDone();
      s.agility = xpForLevel(agility);
      setJob(s, { kind: 'explore', area: 1, t: 0 });
      tick(s, 60 * exploreSeconds(1) + 1);
      return have(s, 'berries');
    };
    const s = hollowDone();
    s.agility = xpForLevel(25);
    expect(berryMult(s)).toBeCloseTo(1.96, 6);
    s.agility = xpForLevel(60);
    expect(berryMult(s)).toBeCloseTo(1.96, 6); // tops out at Agility 25
    s.agility = xpForLevel(25);
    const low = count(1), high = count(25);
    expect(high / low).toBeGreaterThan(1.6);
    expect(high / low).toBeLessThan(2.4);
  });
});
