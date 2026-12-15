import { expect, it } from 'vitest';
import { build, craftRing, itemCap, setJob, tick, upgradeAltar } from '../src/core/engine';
import { ALTAR_ITEMS } from '../src/core/data';
import { GameState, newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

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

it('the overflow altar turns items past the cap into enchantment at half the hand rate, with a quarter of the Magic XP', () => {
  const s = full(true);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 1800);
  expect(s.altarItems).toBeGreaterThan(0);
  expect(s.lostToCap).toBe(0);
  expect(s.enchant['tool:pickaxe']).toBeCloseTo(s.altarItems / ALTAR_ITEMS, 9); // tier 1: 1 E per 40 items (by hand: per 20)
  expect(s.xp.magic).toBeGreaterThan(0); // the exact share: spells.test.ts
  expect(s.log.some((l) => l.hint && l.msg.includes('The altar takes'))).toBe(true);
});

it('without a target, or past your Magic tier, overflow has nowhere to go, so you drop as you go instead', () => {
  const s = full(false);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 1800);
  expect(s.job?.kind === 'gather' && s.job.dropping).toBe(true);
  expect(s.lostToCap).toBe(0);
  expect(s.altarItems).toBe(0);

  const t = full(true);
  t.altar = 'ring:wayfarer'; // not made yet: nothing to feed
  setJob(t, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(t, 1800);
  expect(t.altarItems).toBe(0);
  expect(t.job?.kind === 'gather' && t.job.dropping).toBe(true);
});

it('attuning the altar needs Magic 10 per level and lifts overflow from 50% to 75% of the hand rate', () => {
  const s = full(true);
  expect(upgradeAltar(s)).toMatch(/Magic 10/);
  s.xp.magic = 1e9;
  s.bank.cutSapphire = 100;
  s.bank.titaniumBar = 1000;
  for (let i = 0; i < 5; i++) expect(upgradeAltar(s)).toBeNull();
  expect(upgradeAltar(s)).toBe('Top level');
  expect(s.bank.cutSapphire).toBe(100 - 15);
  expect(s.bank.titaniumBar).toBe(1000 - 150);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 1800);
  expect(s.enchant['tool:pickaxe']).toBeCloseTo((s.altarItems * 0.75) / 20, 9);
});
