import { expect, it } from 'vitest';
import { build, craftRing, itemCap, setJob, tick } from '../src/core/engine';
import { ALTAR_ITEMS } from '../src/core/data';
import { GameState, newGame } from '../src/core/state';

function full(altar: boolean): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true, bench: true };
  s.xp.crafting = s.xp.construction = 1e6;
  s.bank = { firebricks: 30, gears: 40, cutSapphire: 1, silverBar: 10 };
  craftRing(s, 'hauler');
  expect(build(s, 'sanctum')).toBeNull();
  if (altar) s.altar = 'tool:pickaxe';
  s.bank.stone = itemCap(s, 'stone')!;
  return s;
}

it('the overflow altar turns items past the cap into enchantment at half the hand rate, with no Magic XP', () => {
  const s = full(true);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 1800);
  expect(s.altarItems).toBeGreaterThan(0);
  expect(s.lostToCap).toBe(0);
  expect(s.enchant['tool:pickaxe']).toBeCloseTo(s.altarItems / ALTAR_ITEMS, 9); // tier 1: 1 E per 40 items (by hand: per 20)
  expect(s.xp.magic ?? 0).toBe(0);
  expect(s.log.some((l) => l.hint && l.msg.includes('altar hums'))).toBe(true);
});

it('without a target, or past your Magic tier, overflow is still lost', () => {
  const s = full(false);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 1800);
  expect(s.lostToCap).toBeGreaterThan(0);
  expect(s.altarItems).toBe(0);

  const t = full(true);
  t.altar = 'ring:wayfarer'; // not made yet: nothing to feed
  setJob(t, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(t, 1800);
  expect(t.altarItems).toBe(0);
  expect(t.lostToCap).toBeGreaterThan(0);
});
