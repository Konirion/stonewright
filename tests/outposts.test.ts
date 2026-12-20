import { describe, expect, it } from 'vitest';
import { gatherYield, have, hirelingRateFor, itemCap, nodeById, setJob, stepDuration, tick, tripFor } from '../src/core/engine';
import { eatRation, expedition, exploreLock } from '../src/core/explore';
import { OUTPOSTS, buildOutpost, outpostLock, outpostUpgradeCost, upgradeOutpost, pickRich, richPicks, richBonus, crewWage, upgradeLock, OUTPOST_MAX, migrateOutposts, pavedMult, campRate, outpostOrderLock } from '../src/core/outposts';
import { tripTime, xpForLevel } from '../src/core/formulas';
import { deserialize, newGame, serialize } from '../src/core/state';
import { advance, DAY_S } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';

/** Across the river with the Saltreach found, Construction for its outpost, and the money to build it. */
function saltreach() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.projects.push('bridge');
  s.trials.push('bronze', 'iron', 'steel');
  s.xp.construction = xpForLevel(30);
  s.xp.mining = xpForLevel(30);
  s.tools.pickaxe = { tier: 4, plus: 0 };
  const o = OUTPOSTS.find((x) => x.area === 4)!;
  s.crowns = o.crowns + 1000;
  for (const [k, v] of Object.entries(o.items)) s.bank[k as keyof typeof s.bank] = v;
  return s;
}

describe('Travel', () => {
  it('is quick in the valley and steps up once you leave it', () => {
    expect(tripTime(1)).toBe(20);
    expect(tripTime(3)).toBeCloseTo(33.8, 1);
    expect(tripTime(4)).toBe(88); // 2.6x the valley head
    expect(tripTime(6) / tripTime(5)).toBeCloseTo(1.8, 9);
  });
});

describe('Expeditions', () => {
  it('outside the valley, exploring needs food and eats the plainest first', () => {
    const s = saltreach();
    expect(expedition(s, 3)).toBe(false);
    expect(expedition(s, 4)).toBe(true);
    expect(exploreLock(s, 4)).toMatch(/Bring food/);
    s.bank.berries = 2;
    s.bank.shrimpHash = 5;
    expect(exploreLock(s, 4)).toBeNull();
    expect(eatRation(s)).toBe(true);
    expect(have(s, 'berries')).toBe(1); // berries before dishes
    expect(have(s, 'shrimpHash')).toBe(5);
  });

  it('the crossing is found from Valley Head, which is free; the Saltreach is an expedition (2026-12-04)', () => {
    const s = newGame(0);
    expect(expedition(s, 3)).toBe(false);
    expect(expedition(s, 4)).toBe(true);
  });

  it('a stretch eats one, and the job stops when the food runs out', () => {
    const s = saltreach();
    s.bank.berries = 2;
    setJob(s, { kind: 'explore', area: 4, t: 0 });
    tick(s, 3 * 300 + 5);
    expect(have(s, 'berries')).toBe(0);
    expect(s.job).toBeNull();
  });
});

describe('Outposts', () => {
  it('are expensive, need Construction, and then trips there end at the outpost', () => {
    const s = saltreach();
    s.xp.construction = 0;
    expect(outpostLock(s, 4)).toMatch(/Construction 20/);
    s.xp.construction = xpForLevel(30);
    const before = tripFor(s, 4);
    expect(buildOutpost(s, 4)).toBeNull();
    expect(have(s, 'hardPlanks')).toBe(0);
    expect(tripFor(s, 4)).toBeLessThan(before / 2);
    expect(tripFor(s, 4)).toBeCloseTo(tripTime(3), 9);
  });

  it('the crew carries your pack home straight away, and is paid only after a day the outpost is used', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    s.crowns = 10_000;
    const quiet = s.crowns;
    advance(s, DAY_S); // nobody there: no wage
    expect(s.crowns).toBe(quiet);
    setJob(s, { kind: 'gather', node: 'titaniumOre', phase: 'out', t: 0 });
    advance(s, 600);
    expect(have(s, 'titaniumOre')).toBeGreaterThan(0);
    expect(s.outposts[4].used).toBe(true);
    s.job = null;
    const before = s.crowns;
    advance(s, DAY_S);
    expect(before - s.crowns).toBe(15);
    expect(s.ledger?.crews).toBe(15); // the Board's ledger (2026-12-03)
    advance(s, DAY_S);
    expect(before - s.crowns).toBe(15);
  });

  it('an unpaid crew stops, so trips go all the way home, until a morning you can pay it', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    const short = tripFor(s, 4);
    s.crowns = 0;
    s.outposts[4].used = true;
    advance(s, DAY_S);
    expect(s.outposts[4].unpaid).toBe(true);
    expect(tripFor(s, 4)).toBeGreaterThan(short);
    s.crowns = 100;
    advance(s, DAY_S);
    expect(s.outposts[4].unpaid).toBeFalsy();
    expect(s.crowns).toBe(85);
    expect(tripFor(s, 4)).toBe(short);
  });
});

/** The Saltreach outpost built, with plenty to raise it. */
function camp(lv = 0) {
  const s = saltreach();
  buildOutpost(s, 4);
  s.xp.construction = xpForLevel(60);
  s.crowns = 1e6;
  Object.assign(s.bank, { hardPlanks: 999, hinges: 999 });
  for (let i = 0; i < lv; i++) expect(upgradeOutpost(s, 4)).toBeNull();
  return s;
}

describe('Outpost levels (2026-12-19)', () => {
  it('cost what the building did, shorten the walk and bring the wage down, up to five', () => {
    const s = camp();
    const o = OUTPOSTS.find((x) => x.area === 4)!, walk = tripFor(s, 4);
    expect(outpostUpgradeCost(s, 4)).toEqual({ crowns: 300, items: { hardPlanks: 15, hinges: 8 }, construction: 20 });
    expect(outpostUpgradeCost(s, 6).items.bearPelt).toBe(2); // pelts from Mistmere on
    expect(upgradeOutpost(s, 4)).toBeNull();
    expect(tripFor(s, 4)).toBeCloseTo(walk * 0.9, 9);
    expect(crewWage(s, o)).toBe(11);
    for (let i = 1; i < OUTPOST_MAX; i++) expect(upgradeOutpost(s, 4)).toBeNull();
    expect(upgradeLock(s, 4)).toBe('Top level');
    expect(crewWage(s, o)).toBe(3); // the building pays 80% of it at most
    expect(hirelingRateFor(s, {}, { kind: 'gather', node: 'titaniumOre', phase: 'out', t: 0 }) - hirelingRateFor(s, {})).toBeCloseTo(0.025, 9);
    expect(campRate(s, 5)).toBe(0);
  });

  it('a rich spot at level 3 and another at 5, and the same one twice counts twice', () => {
    const s = camp(2), n = nodeById('titaniumOre');
    expect(pickRich(s, 4, 'titaniumOre')).toBe('Nothing to pick yet');
    upgradeOutpost(s, 4);
    expect(richPicks(s, 4)).toBe(1);
    const was = gatherYield(s, n);
    expect(pickRich(s, 4, 'cobaltOre')).toBe('Not found yet'); // not the outpost's area
    expect(pickRich(s, 4, 'titaniumOre')).toBeNull();
    expect(gatherYield(s, n) - was).toBeCloseTo(0.1, 9);
    expect(pickRich(s, 4, 'titaniumOre')).toBe('Nothing to pick yet');
    upgradeOutpost(s, 4); upgradeOutpost(s, 4);
    expect(pickRich(s, 4, 'titaniumOre')).toBeNull();
    expect(richBonus(s, n)).toBeCloseTo(0.2, 9);
    expect(richBonus(s, nodeById('goldOre'))).toBe(0);
  });

  it('the Harbour: commissions pay more, and one more on the board from level 3', async () => {
    const { boardSlots, deliver } = await import('../src/core/town');
    const paid = (lv: number) => {
      const s = camp(lv);
      s.stores = { ...s.stores, treasury: 60 };
      s.board.list = [{ id: 1, item: 'hardPlanks', qty: 1, reward: 1000 }] as never;
      const was = s.crowns;
      expect(deliver(s, 1)).toBeNull();
      return s.crowns - was;
    };
    expect(paid(5) / paid(0)).toBeCloseTo(1.05, 6);
    expect(boardSlots(camp(2))).toBe(boardSlots(camp()));
    expect(boardSlots(camp(3))).toBe(boardSlots(camp()) + 1);
  });

  it('the other perks: gems, meals, health, planks, fuel and seam ore', async () => {
    const o = await import('../src/core/outposts');
    const s = camp();
    s.outposts = Object.fromEntries([5, 6, 7, 8, 9, 10].map((a) => [a, { level: 5 }]));
    expect([o.diveGems(s), o.smokeDays(s), o.bathHeal(s), o.lodgePlanks(s), o.wharfFuel(s), o.liftTime(s)].map((x) => Number(x.toFixed(6)))).toEqual([0.05, 1, 1, 0.03, 0.05, 0.05]);
    s.outposts = {};
    expect([o.diveGems(s), o.smokeDays(s), o.bathHeal(s), o.lodgePlanks(s), o.wharfFuel(s), o.liftTime(s)]).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('Orders from the outposts', () => {
  it('start once the age is done, one at a time, for about 12 crowns, and Deliver all fills them', async () => {
    const { deliverAll } = await import('../src/core/town');
    const s = camp();
    s.crowns = 100;
    advance(s, DAY_S);
    expect(s.outposts[4].order).toBeUndefined();
    s.trials.push('titanium');
    advance(s, DAY_S);
    const first = s.outposts[4].order!;
    expect(first.crowns).toBeGreaterThanOrEqual(8);
    expect(first.crowns).toBeLessThanOrEqual(16);
    expect(nodeById('titaniumOre') && ['titaniumOre', 'goldOre', 'hardwood', 'salmon']).toContain(first.item);
    advance(s, DAY_S);
    expect(s.outposts[4].order).toEqual(first);
    s.bank[first.item] = 0;
    expect(outpostOrderLock(s, 4)).toMatch(/^Needs/);
    s.bank[first.item] = first.qty;
    s.board.list = [];
    const was = s.crowns;
    expect(deliverAll(s)).toBe(1);
    expect(s.crowns - was).toBe(first.crowns);
    expect(have(s, first.item)).toBe(0);
    expect(s.outposts[4].order).toBeUndefined();
  });
});

describe('Saves from before 2026-12-19', () => {
  it('keep the higher level, get the other back with the pelts, and have what was waiting', () => {
    const s = saltreach();
    s.bank = {}; s.crowns = 0;
    s.order = { act: 'pelts:4', label: '', need: {}, prev: null, goal: null } as never;
    s.outposts = { 4: { level: 2, building: 3, pelts: 1, stock: { titaniumOre: 10, hardwood: 1e6 } } } as never;
    migrateOutposts(s);
    expect(s.outposts[4].level).toBe(3);
    expect(s.bank).toMatchObject({ hardPlanks: 60, hinges: 30, titaniumBar: 12, bearPelt: 4, rope: 5, titaniumOre: 10, hardwood: itemCap(s, 'hardwood') });
    expect(s.crowns).toBeGreaterThan(375 + 563); // and what didn't fit, at plain value
    expect(s.order).toBeUndefined();
    const t = saltreach();
    t.bank = {}; t.crowns = 0;
    t.outposts = { 4: { level: 2, building: 1, stock: {} } } as never;
    migrateOutposts(t);
    expect(t.outposts[4].level).toBe(2);
    expect([t.crowns, t.bank.hardPlanks, t.bank.hinges]).toEqual([300, 15, 8]);
  });
});

describe('Paved roads (2026-12-19)', () => {
  it('make every trip 1% shorter for each level of each outpost, but not on an On Foot run', () => {
    const s = saltreach(), stone = { kind: 'gather' as const, node: 'stone', phase: 'out' as const, t: 0 };
    expect(pavedMult(s)).toBe(1);
    const walk = stepDuration(s, stone);
    s.outposts = { 4: { level: 5 }, 5: { level: 3 } };
    expect(pavedMult(s)).toBeCloseTo(0.99 ** 8, 9);
    expect(stepDuration(s, stone) / walk).toBeCloseTo(0.99 ** 8, 9);
    s.challenge = 'light';
    expect(pavedMult(s)).toBe(1);
  });
  it('give back what a save put into roads, once', () => {
    const s = saltreach();
    s.crowns = 100; s.bank.bearings = 1;
    const raw = { ...JSON.parse(serialize(s)), roads: 3 };
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.crowns).toBe(100 + 300 + 330 + 363);
    expect(back.bank.bearings).toBe(1 + 5 + 6 + 7);
    expect(back.log[0].msg).toMatch(/Roads are part of your outposts now/);
    expect(deserialize(serialize(back))!.crowns).toBe(back.crowns);
  });
});
