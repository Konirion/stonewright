import { describe, expect, it } from 'vitest';
import { have, packCapacity, setJob, tick, tripFor } from '../src/core/engine';
import { eatRation, expedition, exploreLock } from '../src/core/explore';
import { OUTPOSTS, buildOutpost, outpostLock, outpostStock } from '../src/core/outposts';
import { tripTime, xpForLevel } from '../src/core/formulas';
import { newGame } from '../src/core/state';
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

  it('packs are left at the outpost and a paid crew carries them home', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    s.crowns = 10_000;
    setJob(s, { kind: 'gather', node: 'titaniumOre', phase: 'out', t: 0 });
    tick(s, 600);
    setJob(s, null);
    const waiting = outpostStock(s, 4) + have(s, 'titaniumOre');
    expect(waiting).toBeGreaterThan(0);
    s.job = null;
    advance(s, 3600);
    expect(have(s, 'titaniumOre')).toBeCloseTo(waiting, 6); // all carried home within the hour
    expect(outpostStock(s, 4)).toBe(0);
  });

  it('an unpaid crew stops carrying', () => {
    const s = saltreach();
    buildOutpost(s, 4);
    s.crowns = 0;
    s.outposts[4].stock.titaniumOre = 50;
    advance(s, DAY_S + 60); // a Morning comes and goes with no money for wages
    expect(s.outposts[4].unpaid).toBe(true);
    const left = outpostStock(s, 4);
    advance(s, 3600);
    expect(outpostStock(s, 4)).toBe(left);
  });
});

describe('Outpost levels', () => {
  it('each level: the crew carries 50% more and more of your packs, the walk is 10% shorter, and upkeep rises', async () => {
    const { haulRate, packHaul, outpostUpgradeCost, upgradeOutpost, upkeepFor, OUTPOST_MAX } = await import('../src/core/outposts');
    const s = saltreach();
    buildOutpost(s, 4);
    const o = OUTPOSTS.find((x) => x.area === 4)!;
    const walk0 = tripFor(s, 4);
    const pack = packCapacity(s); // 2 for each item it holds, and 1 more each level
    expect(packHaul(s, 4)).toBe(2 * pack);
    expect(haulRate(s, o)).toBe(200 + 2 * pack);
    const c = outpostUpgradeCost(s, 4);
    expect(c.items).toEqual({ hardPlanks: 20, hinges: 10, titaniumBar: 4 });
    s.xp.construction = xpForLevel(50);
    s.crowns = 1e6;
    s.bank = { hardPlanks: 999, hinges: 999, titaniumBar: 999 };
    expect(upgradeOutpost(s, 4)).toBeNull();
    expect(haulRate(s, o)).toBe(300 + 3 * pack);
    expect(tripFor(s, 4)).toBeCloseTo(walk0 * 0.9, 9);
    expect(upkeepFor(s, o)).toBe(Math.round(15 * 1.5));
    for (let i = 1; i < OUTPOST_MAX; i++) expect(upgradeOutpost(s, 4)).toBeNull();
    expect(upgradeOutpost(s, 4)).toBe('Top level');
    expect(haulRate(s, o)).toBe(200 * 3.5 + 7 * pack);
  });
});

describe('Outpost buildings', () => {
  it('the Harbour pays toward the crew (never more than 80% of it), and at level 3 adds a commission', async () => {
    const { upgradeBuilding, crewOffset, upkeepFor, buildingLevel } = await import('../src/core/outposts');
    const { boardSlots } = await import('../src/core/town');
    const s = saltreach();
    buildOutpost(s, 4);
    const o = OUTPOSTS.find((x) => x.area === 4)!;
    s.xp.construction = xpForLevel(60);
    s.crowns = 1e6;
    s.bank = { hardPlanks: 999, hinges: 999 };
    const slots = boardSlots(s);
    expect(upgradeBuilding(s, 4)).toBeNull();
    expect(crewOffset(s, o)).toBe(4);
    upgradeBuilding(s, 4); upgradeBuilding(s, 4);
    expect(buildingLevel(s, 4)).toBe(3);
    expect(boardSlots(s)).toBe(slots + 1);
    upgradeBuilding(s, 4); upgradeBuilding(s, 4);
    expect(crewOffset(s, o)).toBe(Math.floor(0.8 * upkeepFor(s, o))); // 20 a day, capped at 80% of 15
    s.outposts[4].stock = { titaniumOre: 20 }; // something to carry today
    const before = s.crowns;
    advance(s, DAY_S);
    expect(before - s.crowns).toBe(upkeepFor(s, o) - crewOffset(s, o)); // the crew still costs something
    expect(s.ledger?.crews).toBe(upkeepFor(s, o) - crewOffset(s, o)); // the Board's ledger (2026-12-03)
    const before2 = s.crowns; // nothing to carry the next day: still the full wage
    advance(s, DAY_S);
    expect(before2 - s.crowns).toBe(upkeepFor(s, o) - crewOffset(s, o));
  });

  it('the Dive Crew brings up sapphires, and rubies from level 3', async () => {
    const { upgradeBuilding } = await import('../src/core/outposts');
    const s = saltreach();
    s.projects.push('ferry');
    s.xp.construction = xpForLevel(70);
    s.crowns = 1e7;
    const o = OUTPOSTS.find((x) => x.area === 5)!;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as keyof typeof s.bank] = v;
    expect(buildOutpost(s, 5)).toBeNull();
    s.bank = { exoticPlanks: 999, bearings: 999 };
    for (let i = 0; i < 5; i++) expect(upgradeBuilding(s, 5)).toBeNull();
    s.bank.sapphire = 0; s.bank.ruby = 0;
    advance(s, 90 * DAY_S); // 90 days, so the random finds average out (30 failed about 1 run in 20)
    expect(have(s, 'sapphire')).toBeGreaterThan(60); // about 1 a day at level 5
    expect(have(s, 'ruby')).toBeGreaterThan(8); // about 1 in 5 days, so about 18
  });
});

it('outpost crews share their carrying equally, and the smallest pile is home first (2026-12-03)', async () => {
  const { haulOutposts, haulRate, outpostDef, outpostWaiting } = await import('../src/core/outposts');
  const { itemCap } = await import('../src/core/engine');
  const s = newGame(0);
  s.outposts = { 4: { stock: { titaniumOre: 180, coal: 60, hardwood: 120 } } };
  s.bank = {};
  const min = 300 / haulRate(s, outpostDef(4)!); // the times below are at 300 an hour, 5 a minute
  // Three piles: coal (60) clears at 36 min, logs (120) at 60, ore (180) at 72.
  const w = outpostWaiting(s, 4);
  expect(w.items.map((x) => x.item)).toEqual(['titaniumOre', 'hardwood', 'coal']);
  expect(w.items.map((x) => Math.round(x.mins! / min))).toEqual([72, 60, 36]);
  expect(Math.round(w.mins! / min)).toBe(72);
  haulOutposts(s, 36 * 60 * min);
  expect(have(s, 'coal')).toBeCloseTo(60, 6);
  expect(have(s, 'hardwood')).toBeCloseTo(60, 6);
  expect(have(s, 'titaniumOre')).toBeCloseTo(60, 6);
  // A full store waits, and its share goes to the rest.
  s.bank.hardwood = itemCap(s, 'hardwood')!;
  const before = have(s, 'titaniumOre');
  haulOutposts(s, 60 * min);
  expect(have(s, 'titaniumOre') - before).toBeCloseTo(5, 6);
  expect(outpostWaiting(s, 4).items.find((x) => x.item === 'hardwood')!.full).toBe(true);
  s.outposts[4].unpaid = true;
  expect(outpostWaiting(s, 4).mins).toBeNull();
});

it('while an outpost crew is unpaid, trips go all the way home (2026-12-16)', async () => {
  const { tripFor, deposit, have } = await import('../src/core/engine');
  const { newGame } = await import('../src/core/state');
  const s = newGame(0);
  s.outposts = { 4: { stock: {}, unpaid: false } } as never;
  const short = tripFor(s, 4);
  const drop = () => deposit(s, { job: null, pack: { titaniumOre: 5 } } as never, { name: null, carry: 10, player: true } as never, 4);
  drop();
  expect(have(s, 'titaniumOre')).toBe(0);
  expect(s.outposts[4]!.stock.titaniumOre).toBe(5);
  s.outposts[4]!.unpaid = true;
  expect(tripFor(s, 4)).toBeGreaterThan(short);
  drop();
  expect(have(s, 'titaniumOre')).toBe(5);
});

describe('An outpost crew that cannot keep up (2026-12-16)', () => {
  const rich = async (item: 'hardwood', bonus: number) => {
    const { NODES } = await import('../src/core/data');
    const s = saltreach();
    buildOutpost(s, 4);
    const n = NODES.find((x) => x.rung === 4 && x.skill === 'woodcutting')!;
    s.xp.woodcutting = xpForLevel(60); s.tools.axe.tier = 5; s.crowns = 1e6; s.storehouse.timber = 60;
    s.outposts[4].stock = { [item]: bonus };
    return { s, n };
  };
  it('you carry packs home while it is behind, and use the outpost while it is not', async () => {
    const { s, n } = await rich('hardwood', 2000);
    setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 });
    const waiting = outpostStock(s, 4);
    let went = false;
    for (let i = 0; i < 2400 && !went; i++) { tick(s, 1); went = s.job?.kind === 'gather' && s.job.phase === 'back' && !!s.job.home; }
    expect(went).toBe(true);
    for (let i = 0; i < 2400; i++) tick(s, 1);
    expect(outpostStock(s, 4)).toBeLessThanOrEqual(waiting + 1e-6); // nothing more was left there
    const b = await rich('hardwood', 0);
    setJob(b.s, { kind: 'gather', node: b.n.id, phase: 'out', t: 0 });
    let back = false;
    for (let i = 0; i < 2400 && !back; i++) { tick(b.s, 1); back = b.s.job?.kind === 'gather' && b.s.job.phase === 'back'; }
    expect(b.s.job?.kind === 'gather' && b.s.job.home).toBeFalsy();
  });
});
