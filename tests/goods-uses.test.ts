// Uses for crafted goods (2026-12-15): irrigation, town monuments and moonpearls in enchanting. And the secrets' odds table.
import { expect, it } from 'vitest';
import { MONUMENT, MONUMENTS_MAX, irrigationCost, monumentCost } from '../src/core/data';
import { advance, buildMonument, deliver, monumentLock, monumentShown } from '../src/core/town';
import { addXp, enchantGain, growthRate, irrigationLock, speedFor, upgradeIrrigation } from '../src/core/engine';
import { runWorks, worksParts, worksStalled } from '../src/core/works';
import { setKeep } from '../src/core/trades';
import { SECRETS, SECRET_ODDS, secretChance, secretFound } from '../src/core/journal';
import { deserialize, newGame, serialize } from '../src/core/state';

it('Irrigation: 1% faster growth a level for pipes and bricks, added to Fertilised beds', () => {
  const s = newGame(0);
  expect(irrigationLock(s)).toBe('Needs the Farm');
  s.buildings = { plot: true };
  expect(irrigationLock(s)).toBe('Needs Farming 6');
  s.xp.farming = 1e7;
  expect(irrigationCost(0)).toEqual({ pipes: 20, bricks: 10 });
  expect(upgradeIrrigation(s)).toBe('Not enough materials');
  s.bank = { pipes: 2000, bricks: 2000 };
  s.fertile = 10;
  for (let i = 0; i < 10; i++) expect(upgradeIrrigation(s)).toBeNull();
  expect(growthRate(s)).toBeCloseTo(1.4, 9);
  expect(irrigationLock(s)).toBe('Top level');
  expect(deserialize(serialize(s))!.irrigation).toBe(10);
});

it('Monuments: five in each metal, two ages behind you, 0.2% more work speed, XP and commission pay each', () => {
  const s = newGame(0);
  s.trials = ['bronze'];
  expect(monumentShown(s)).toBe(false);
  s.trials = ['bronze', 'iron'];
  expect(monumentShown(s)).toBe(true);
  expect(monumentLock(s)).toBeNull();
  expect(buildMonument(s)).toBe('Not enough materials');
  expect(monumentCost(0)).toEqual({ bronzeBar: 200, planks: 60, bricks: 60 });
  expect(monumentCost(5)).toEqual({ ironBar: 100, planks: 60, bricks: 60 });
  s.bank = { bronzeBar: 1e5, ironBar: 1e5, steelBar: 1e5, titaniumBar: 1e5, cobaltBar: 1e5, mithrilBar: 1e5, planks: 1e5, hardPlanks: 1e5, exoticPlanks: 1e5, bricks: 1e5 };
  const was = speedFor(s, 'mining');
  for (let i = 0; i < MONUMENT.perMetal; i++) expect(buildMonument(s)).toBeNull();
  expect(speedFor(s, 'mining')).toBeCloseTo(was + 0.01, 9);
  expect(monumentLock(s)).toMatch(/^The Iron monuments need/);
  s.trials = ['bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril', 'adamantine'];
  while (s.monuments! < MONUMENTS_MAX) expect(buildMonument(s)).toBeNull();
  expect(monumentLock(s)).toBe('All built');
  expect(deserialize(serialize(s))!.monuments).toBe(30);
});

it('A moonpearl makes one enchant count as five, and goes before a lurker scale', () => {
  const s = newGame(0);
  s.buildings = { sanctum: true };
  s.xp.magic = 1e7;
  s.bank = { moonpearl: 1, lurkerScale: 5, softwood: 100 };
  const plain = enchantGain(s, 1, false);
  expect(enchantGain(s, 1, true, true)).toBeCloseTo(plain * 5, 9);
  s.job = { kind: 'enchant', target: 'tool:axe', pool: 'timber', tier: 1, t: 0, scale: true, pearl: true };
  while (s.bank.lurkerScale === 5 && s.job) advance(s, 1);
  expect(s.bank.moonpearl).toBe(0);
  expect(s.enchant['tool:axe']).toBeCloseTo(plain * 6.5, 9); // the pearl first, then a scale
});

it('every secret has odds, and they get better once it is found', () => {
  expect(new Set(Object.keys(SECRET_ODDS))).toEqual(new Set(Object.keys(SECRETS)));
  const s = newGame(0);
  for (const id of Object.keys(SECRETS)) {
    const first = secretChance(s, id);
    secretFound(s, id);
    expect(secretChance(s, id)).toBeGreaterThan(first);
  }
});

it('a Works stops at the amount you keep, and an item set to None is left alone', () => {
  const s = newGame(0);
  s.trials = ['bronze', 'iron', 'steel'];
  s.xp.smithing = s.xp.construction = 1e6;
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.storehouse.timber = 40;
  s.works = { 'works-1': { level: 1, on: true } };
  s.discovered.push('stone');
  const run = () => { for (let i = 0; i < 400; i++) { s.bank.softwood = 1e5; s.bank.clay = 1e5; s.bank.bronzeOre = 1e5; runWorks(s, 3600); } };
  setKeep(s, 'rivets', 0);
  run();
  expect(s.bank.charcoal).toBe(100); // the default for a made good
  expect(s.bank.planks).toBe(100);
  expect(s.bank.rivets ?? 0).toBe(0);
  expect(worksParts(s, 'works-1').find((p) => p.item === 'charcoal')!.why).toBe('Stocked');
  expect(worksStalled(s, 'works-1')).toBe('Everything is stocked');
  setKeep(s, 'charcoal', 250);
  run();
  expect(s.bank.charcoal).toBe(250);
  // Raw materials: a crew stops at a lower amount too.
  s.works = { 'crew-1': { level: 1, on: true } };
  s.bank = {};
  setKeep(s, 'stone', 50);
  runWorks(s, 3600 * 1000);
  expect(s.bank.stone).toBe(50);
});

it('Monuments add to XP and to what commissions pay', () => {
  const xp = (n: number) => { const s = newGame(0); s.xp.mining = 1e6; s.monuments = n; addXp(s, 'mining', 1000); return s.xp.mining - 1e6; };
  expect(xp(30) / xp(0)).toBeCloseTo(1.06, 6);
  const paid = (n: number) => {
    const s = newGame(0);
    s.board = { unlocked: true, refreshIdx: 0, nextId: 2, list: [{ id: 1, item: 'planks', qty: 10, reward: 1000 }] } as typeof s.board;
    s.bank.planks = 10;
    s.monuments = n;
    expect(deliver(s, 1)).toBeNull();
    return s.stats.crownsEarned;
  };
  expect(paid(0)).toBe(1000);
  expect(paid(5)).toBe(1010);
});
