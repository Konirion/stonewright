import { describe, expect, it } from 'vitest';
import {
  assignCart, wearRing, build, buildCart, buildingLock, freeCarts, craftRing, hirelingHasCart, stepDuration, enchantBonus, enchantLock, gatherTime, have, nodeById, packCapacity, ringEffect,
  level, setJob, tick,
} from '../src/core/engine';
import { MAGIC_XP_MULT, xpPerAction } from '../src/core/formulas';
import { NODES } from '../src/core/data';
import { GameState, Job, deserialize, newGame as freshGame, serialize } from '../src/core/state';
import { buildProject, upgradeInn } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

function mage(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true, bench: true };
  s.xp.crafting = s.xp.construction = 1e6;
  s.bank = { firebricks: 30, gears: 40, cutSapphire: 1, silverBar: 10, stone: 200, clay: 200, nails: 100, hardPlanks: 100 };
  return s;
}

describe('Magic', () => {
  it("the Sanctum needs Crafting 30, Construction 20 and a Hauler's Ring, which you keep (2026-12-05)", () => {
    expect(buildingLock(newGame(0), 'sanctum')).toMatch(/Crafting 30/);
    const s = mage();
    expect(build(s, 'sanctum')).toMatch(/Hauler's Ring/);
    craftRing(s, 'hauler');
    wearRing(s, 'hauler');
    expect(build(s, 'sanctum')).toBeNull();
    expect(s.rings.hauler).toBeDefined();
    expect(s.ringOn).toBe('hauler');
  });

  it("a save whose Sanctum took the Hauler's Ring gets it back, at the + the log shows (2026-12-05)", () => {
    const s = mage();
    s.buildings.sanctum = true;
    s.log = [{ at: 0, msg: "Hauler's Ring is now +10." }, { at: 0, msg: "Hauler's Ring is now +9." }];
    const back = deserialize(serialize(s))!;
    expect(back.rings.hauler).toEqual({ plus: 10 });
    expect(deserialize(serialize(back))!.rings.hauler).toEqual({ plus: 10 }); // only once
  });

  it('each Enchant action spends 20 raw items of one tier and adds 1.2^(tier − 1) enchantment', () => {
    const s = mage();
    craftRing(s, 'hauler');
    build(s, 'sanctum');
    expect(enchantLock(s, 'tool:pickaxe', 'ore', 2)).toMatch(/Magic 10/);
    const before = gatherTime(s, nodeById('stone'));
    setJob(s, { kind: 'enchant', target: 'tool:pickaxe', pool: 'ore', tier: 1, t: 0 });
    tick(s, 12 * 5 + 0.1);
    expect(s.enchant['tool:pickaxe']).toBeCloseTo(5, 9);
    expect(have(s, 'stone') + have(s, 'clay')).toBe(400 - 5 * 20);
    expect(s.xp.magic).toBeCloseTo(5 * xpPerAction(1) * MAGIC_XP_MULT * 2, 9); // level 1: the early boost doubles it
    expect(enchantBonus(s, 'tool:pickaxe')).toBeCloseTo(0.25 * 0.2 * (1 - 0.995 ** 5), 9); // Magic 1: a fifth of the cap
    expect(gatherTime(s, nodeById('stone'))).toBeCloseTo(before / (1 + enchantBonus(s, 'tool:pickaxe')), 9);
  });

  it('pack and ring enchantments add to carry and to the ring effect; Magic level adds to rings', () => {
    const s = mage();
    craftRing(s, 'hauler');
    build(s, 'sanctum');
    craftRing(s, 'prospector'); // no gold: stays unmade
    s.bank.cutSapphire = 1;
    craftRing(s, 'wayfarer');
    s.ringOn = null; // the Hauler's Ring stays after the Sanctum (2026-12-05): take it off to measure the pack alone
    s.enchant.pack = 300;
    s.packId = 'satchel';
    expect(packCapacity(s)).toBe(Math.floor(20 * (1 + enchantBonus(s, 'pack'))));
    s.ringOn = 'wayfarer';
    s.enchant['ring:wayfarer'] = 100;
    s.xp.magic = 1e6; // Magic well past 1
    expect(ringEffect(s, 'trip time')).toBeGreaterThan(0.02 * (1 + enchantBonus(s, 'ring:wayfarer')));
  });
});

describe('Slower enchanting and more to enchant (2026-12-15)', () => {
  const xpFor = (lv: number) => { const s = newGame(0); let x = 0; while (((s.xp.magic = x), level(s, 'magic')) < lv) x += 50; return x; };
  it('your Magic level sets the limit: a fifth of the cap at 1, all of it at 99', () => {
    const s = mage();
    s.enchant['tool:pickaxe'] = 1e5;
    expect(enchantBonus(s, 'tool:pickaxe')).toBeCloseTo(0.05, 6);
    s.xp.magic = 1e12;
    expect(enchantBonus(s, 'tool:pickaxe')).toBeCloseTo(0.25, 6);
    // The 209 enchants that reach Magic 7 gave +22% before; about +4% now.
    s.xp.magic = xpFor(7);
    s.enchant['tool:pickaxe'] = 209;
    expect(enchantBonus(s, 'tool:pickaxe')).toBeGreaterThan(0.035);
    expect(enchantBonus(s, 'tool:pickaxe')).toBeLessThan(0.045);
  });

  it('the hoe speeds planting and harvesting, and tackle speeds fishing', () => {
    const s = mage();
    s.buildings.sanctum = true;
    expect(enchantLock(s, 'tool:hoe', 'ore', 1)).toMatch(/Farm/);
    expect(enchantLock(s, 'tackle', 'ore', 1)).toMatch(/fishing tool/);
    s.buildings.plot = true;
    s.fishTools = ['net'];
    expect(enchantLock(s, 'tool:hoe', 'ore', 1)).toBeNull();
    expect(enchantLock(s, 'tackle', 'ore', 1)).toBeNull();
    const plant = { kind: 'farm' as const, task: 'plant' as const, t: 0 } as unknown as Job;
    const shrimp = NODES.find((n) => n.tool === 'net')!;
    const [p, f] = [stepDuration(s, plant), gatherTime(s, shrimp)];
    s.enchant = { 'tool:hoe': 300, tackle: 300 };
    expect(stepDuration(s, plant)).toBeCloseTo(p / (1 + enchantBonus(s, 'tool:hoe')), 9);
    expect(gatherTime(s, shrimp)).toBeCloseTo(f / (1 + enchantBonus(s, 'tackle')), 9);
  });

  it("a save's combat gear enchantment goes to both weapon and armour", () => {
    const s = mage();
    s.enchant = { gear: 40 } as never;
    s.altar = 'gear' as never;
    s.job = { kind: 'enchant', target: 'gear' as never, pool: 'ore', tier: 1, t: 0 };
    const back = deserialize(serialize(s))!;
    expect(back.enchant).toEqual({ weapon: 40, armour: 40 });
    expect(back.altar).toBe('weapon');
    expect(back.job).toMatchObject({ kind: 'enchant', target: 'weapon' });
  });
});

describe('Handcart and Construction XP', () => {
  it('a Handcart needs Construction 30: carry 100 and trips 15% shorter, yours first, then hirelings in order', () => {
    const s = mage();
    s.xp.construction = 0;
    expect(buildCart(s)).toMatch(/Construction 30/);
    s.xp.construction = 1e6;
    s.bank = { gears: 100, nails: 100, hardPlanks: 100 };
    s.packId = 'packFrame';
    const job = { kind: 'gather' as const, node: 'stone', phase: 'out' as const, t: 0, short: false };
    const walk = stepDuration(s, job);
    expect(buildCart(s)).toBeNull();
    expect(packCapacity(s)).toBe(100);
    expect(stepDuration(s, job)).toBeCloseTo(walk * 0.85, 9);
    s.hirelings.push({ id: 1, name: 'Ada', story: '', job: null, pack: {}, unpaid: false });
    expect(hirelingHasCart(s, 0)).toBe(false);
    expect(buildCart(s)).toBeNull();
    expect(hirelingHasCart(s, 0)).toBe(true);
  });

  it('carts can be reassigned: give your cart to a hireling instead', () => {
    const s = mage();
    s.xp.construction = 1e6;
    s.bank = { gears: 100, nails: 100, hardPlanks: 100 };
    s.packId = 'packFrame';
    s.hirelings.push({ id: 7, name: 'Bram', story: '', job: null, pack: {}, unpaid: false });
    buildCart(s);
    expect(s.cartHolders).toEqual(['you']);
    expect(assignCart(s, 7, true)).toMatch(/No free Handcart/);
    expect(assignCart(s, 'you', false)).toBeNull();
    expect(packCapacity(s)).toBe(80);
    expect(assignCart(s, 7, true)).toBeNull();
    expect(hirelingHasCart(s, 0)).toBe(true);
    expect(freeCarts(s)).toBe(0);
    buildCart(s); // the next one comes to you, since you have none
    expect(s.cartHolders).toEqual([7, 'you']);
  });

  it('Inn levels and town projects now give Construction XP', () => {
    const s = mage();
    s.xp.construction = 1e6;
    s.crowns = 1e5;
    s.bank = { planks: 9999, stone: 9999, bricks: 999, nails: 999 };
    const x0 = s.xp.construction;
    upgradeInn(s);
    const x1 = s.xp.construction;
    expect(x1).toBeGreaterThan(x0);
    buildProject(s, 'trophyHall');
    expect(s.xp.construction).toBeGreaterThan(x1);
  });
});
