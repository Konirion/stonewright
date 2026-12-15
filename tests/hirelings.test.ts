import { describe, expect, it } from 'vitest';
import { LEADERSHIP_ACTIONS_PER_HOUR, addXp, nodeById, have, hirelingRate, leadershipLevel } from '../src/core/engine';
import { SLOTS, assign, dailyWage, hire, hireLock, applicantShown, slotGates, turnAway } from '../src/core/hirelings';
import { GameState, newGame as freshGame } from '../src/core/state';
import { DAY_S, LEADERSHIP_PER_CROWN, advance, deliver, taproomIncome } from '../src/core/town';
import { crewXpRates, trainingNow, xpRates } from '../src/core/skillinfo';
import { gatherXp, xpForLevel } from '../src/core/formulas';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

/** A save with the board open and the Inn built, delivering commissions until Leadership 2 (usually 1 or 2). */
function readyForSlot1(seed = 7): GameState {
  const s = newGame(0);
  s.seed = seed;
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.inn = 1;
  s.board.unlocked = true;
  s.made = ['planks', 'bricks', 'rivets']; // a few things, so orders stay one item each (the board merges repeats)
  advance(s, 1); // posts the first board
  while (leadershipLevel(s) < 2) {
    if (!s.board.list.length) advance(s, 600 - (s.time % 600) + 1);
    const c = s.board.list[0];
    s.bank[c.item] = c.qty;
    expect(deliver(s, c.id)).toBeNull();
  }
  return s;
}

describe('Leadership and achievements', () => {
  it('commissions give Leadership XP per crown, and First Deal and Builder give 50 each', () => {
    const s = readyForSlot1();
    expect(s.achievements).toContain('firstDeal');
    expect(s.achievements).toContain('builder');
    const reward = s.stats.crownsEarned;
    expect(s.leadership).toBeCloseTo(reward * LEADERSHIP_PER_CROWN + 50 + 50, 6);
  });
});

describe('Hireling slot 1', () => {
  it('needs First Deal, Leadership 2, Inn 1 and the fee; crowns are last', () => {
    const s = readyForSlot1();
    expect(leadershipLevel(s)).toBeGreaterThanOrEqual(2);
    expect(slotGates(s, 0).every((g) => g.met)).toBe(true);
    advance(s, 1);
    expect(s.applicant).toBeNull(); // no one comes until you have the fee (2026-12-03)
    s.crowns = SLOTS[0].fee + 100;
    advance(s, 1);
    expect(s.applicant).not.toBeNull();

    turnAway(s, Math.floor(s.time / 600));
    advance(s, 1);
    expect(s.applicant).toBeNull(); // waits for Morning
    advance(s, DAY_S);
    expect(s.applicant).not.toBeNull();
    const c = s.crowns;
    s.crowns = 0;
    expect(applicantShown(s)).toBe(false); // spent the fee: they wait out of sight
    expect(hireLock(s)).toMatch(new RegExp(`${SLOTS[0].fee} crowns`));
    s.crowns = c;
    expect(applicantShown(s)).toBe(true);
    s.crowns = SLOTS[0].fee + 100;
    expect(hire(s)).toBeNull();
    expect(s.crowns).toBe(100);
    expect(s.hirelings).toHaveLength(1);
    expect(s.achievements).toContain('employer');
  });

  it('slot 2 waits for the blast furnace, Leadership 12 and Inn 3', () => {
    const s = readyForSlot1();
    const labels = slotGates(s, 1).filter((g) => !g.met).map((g) => g.label);
    expect(labels).toEqual(['Build the blast furnace', 'Leadership 12', 'Inn level 3']);
  });
});

describe('Hirelings at work', () => {
  function withHireling(): GameState {
    const s = readyForSlot1();
    s.crowns = SLOTS[0].fee;
    advance(s, 1);
    s.crowns = SLOTS[0].fee;
    expect(hire(s)).toBeNull();
    return s;
  }

  it('gather at 20% speed, with no yield bonus, teach you a quarter of the XP, and train Leadership', () => {
    const s = withHireling();
    expect(hirelingRate(s)).toBeCloseTo(0.2 + 0.001 * leadershipLevel(s), 9); // 20% + 0.1 points per level
    const h = s.hirelings[0];
    expect(assign(s, h.id, 'gather:stone')).toBeNull();
    s.crowns = 1000; // enough for wages
    const mining0 = s.xp.mining;
    const lead0 = s.leadership;
    // At about 20%, one 20-item trip (20 × 7.5 s + 20 s walk) takes about 850 s of real time.
    advance(s, 3000);
    const mined = have(s, 'stone') + (h.pack.stone ?? 0);
    const full = newGame(0); addXp(full, 'mining', gatherXp(nodeById('stone'))); // one swing of your own
    expect((s.xp.mining - mining0) / mined / full.xp.mining).toBeCloseTo(0.25, 1);
    expect(h.taught!.mining).toBeCloseTo(s.xp.mining - mining0, 6); // and it's kept on them
    expect(have(s, 'stone') % 1).toBe(0); // whole items: no yield bonus
    expect(have(s, 'stone')).toBeGreaterThanOrEqual(60);
    expect(have(s, 'stone')).toBeLessThanOrEqual(80);
    expect(s.leadership - lead0).toBeCloseTo((LEADERSHIP_ACTIONS_PER_HOUR * 150 / 80) * 3000 / 3600, 0);
  });

  it('are paid each Morning, and stop when you cannot pay', () => {
    const s = withHireling();
    const h = s.hirelings[0];
    assign(s, h.id, 'gather:stone');
    const wage = dailyWage(s);
    expect(wage).toBe(Math.round(0.3 * hirelingRate(s) * 120 * 1.5)); // 30% of a day of their work, ×1.5 without a Kitchen
    expect(wage).toBe(11);
    s.crowns = wage;
    advance(s, DAY_S - (s.time % DAY_S) + 1); // next Morning
    expect(s.crowns).toBe(taproomIncome(s)); // wage paid, then nothing but the Inn's 2 crowns left
    expect(h.unpaid).toBe(false);
    advance(s, DAY_S); // the Morning after: can't pay
    expect(h.unpaid).toBe(true);
    const stone = have(s, 'stone');
    advance(s, 2000);
    expect(have(s, 'stone')).toBe(stone); // waiting, not working
    s.crowns = 100;
    advance(s, DAY_S); // paid the next Morning
    expect(h.unpaid).toBe(false);
  });
});

it("wages rise 1.2x per tier, billed at the average of the day's work (2026-12-14)", async () => {
  const { newGame } = await import('../src/core/state');
  const { payWages, dailyWage, wageTier } = await import('../src/core/hirelings');
  const { tick } = await import('../src/core/engine');
  const s = newGame(0);
  s.trials = ['bronze', 'iron', 'steel'];
  s.xp.mining = 1e7;
  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: { kind: 'gather', node: 'coal', phase: 'out', t: 0 }, pack: {}, unpaid: false });
  tick(s, 60);
  s.hirelings[0].job = { kind: 'gather', node: 'stone', phase: 'out', t: 0 }; // switched to cheap work before Morning
  tick(s, 60);
  // Half the day on tier 3, half on tier 1: (1.44 + 1) / 2 of the tier-1 wage, not all of it at tier 3.
  const mixed = wageTier(s.hirelings[0]);
  expect(1.2 ** (mixed - 1)).toBeCloseTo(1.22, 6);
  expect(dailyWage(s, false, 3) / dailyWage(s, false, 1)).toBeCloseTo(1.44, 1); // Steel: 1.2^2
  s.crowns = 1000;
  payWages(s);
  expect(1000 - s.crowns).toBe(dailyWage(s, false, mixed));
  expect(s.hirelings[0].dayS).toBeUndefined();
});

it('slot 4 needs the high pass stabilised, Leadership 50 and the Bunkhouse extension', async () => {
  const { newGame } = await import('../src/core/state');
  const { slotGates } = await import('../src/core/hirelings');
  const { projectLock } = await import('../src/core/town');
  const s = newGame(0);
  expect(slotGates(s, 3).map((g) => g.label)).toEqual(['Stabilise the high pass', 'Leadership 50', '???']); // hidden in Town yet (2026-12-03)
  s.projects = ['bunkhouse']; s.revealed.push('proj:bunkhouse2');
  expect(slotGates(s, 3).map((g) => g.label)).toEqual(expect.arrayContaining(['Bunkhouse extension']));
  s.projects = [];
  expect(projectLock(s, 'bunkhouse2')).toMatch(/bunkhouse/);
  s.projects = ['bunkhouse'];
  expect(projectLock(s, 'bunkhouse2')).toMatch(/island ferry/);
});

it('a gathering hireling rests instead of mining into a full Storehouse, and goes back out when there is room', async () => {
  const { newGame } = await import('../src/core/state');
  const { tick, itemCap } = await import('../src/core/engine');
  const s = newGame(0);
  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, pack: {}, unpaid: false });
  s.bank.stone = itemCap(s, 'stone')!;
  const lead = s.leadership;
  tick(s, 600);
  const j = s.hirelings[0].job as { resting?: boolean };
  expect(j.resting).toBe(true);
  expect(s.lostToCap).toBe(0);
  expect(s.leadership).toBe(lead); // no Leadership XP while resting
  expect(s.log.some((l) => l.hint && l.msg.includes('sits down'))).toBe(true);
  s.bank.stone = 0;
  tick(s, 600);
  expect(j.resting).toBeUndefined();
  expect(s.leadership).toBeGreaterThan(lead);
});

it('reassigning a resting hireling switches them straight away (they are already home)', async () => {
  const { newGame } = await import('../src/core/state');
  const { tick, itemCap } = await import('../src/core/engine');
  const { assign } = await import('../src/core/hirelings');
  const s = newGame(0);
  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, pack: {}, unpaid: false });
  s.bank.stone = itemCap(s, 'stone')!;
  tick(s, 60);
  expect(assign(s, 1, 'gather:softwood')).toBeNull();
  expect(s.hirelings[0].job).toMatchObject({ kind: 'gather', node: 'softwood', phase: 'out' });
  tick(s, 1800); // hirelings work at about a fifth of your speed: one full pack and a trip home
  expect(s.bank.softwood ?? 0).toBeGreaterThan(0);
});

it('hirelings level up from hours worked: half a point of rate a level, soft-capped', async () => {
  const { newGame } = await import('../src/core/state');
  const { tick, hirelingLevel, hirelingRateFor, hirelingLevelHours } = await import('../src/core/engine');
  const s = newGame(0);
  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: { kind: 'gather', node: 'softwood', phase: 'out', t: 0 }, pack: {}, unpaid: false });
  const h = s.hirelings[0];
  const r0 = hirelingRateFor(s, h);
  expect(hirelingLevel(h)).toBe(1);
  for (let i = 0; i < 2 * 60 + 1; i++) tick(s, 60); // just over two hours of work
  expect(hirelingLevel(h)).toBe(2);
  expect(hirelingRateFor(s, h) - r0).toBeCloseTo(0.005, 9);
  expect(hirelingLevelHours(10)).toBeCloseTo(2 * 1.2 ** 9, 9); // about 10 hours for level 10 to 11
  h.workHours = 1e9;
  expect(hirelingRateFor(s, h)).toBeGreaterThan(0.4); // past the soft cap, but only half counts...
  expect(hirelingRateFor(s, h)).toBeLessThanOrEqual(0.6); // ...and never past 60%
});

it("a hireling's 'about N an hour' matches what they bring in over a long stretch, outpost or not", async () => {
  const { hirelingOutput } = await import('../src/core/skillinfo');
  const { assign } = await import('../src/core/hirelings');
  const { advance } = await import('../src/core/town');
  const { buildOutpost, outpostDef } = await import('../src/core/outposts');
  const { ALL_DISCOVERIES } = await import('../src/core/explore');
  const { xpForLevel } = await import('../src/core/formulas');
  for (const withOutpost of [false, true]) {
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.projects.push('bridge');
    s.trials.push('bronze', 'iron', 'steel');
    s.xp.construction = xpForLevel(30); s.xp.mining = xpForLevel(30);
    s.tools.pickaxe = { tier: 4, plus: 0 };
    s.crowns = 1e6;
    s.storehouse.ore = 40;
    if (withOutpost) { for (const [k, v] of Object.entries(outpostDef(4)!.items)) s.bank[k as keyof typeof s.bank] = v; expect(buildOutpost(s, 4)).toBeNull(); }
    s.hirelings.push({ id: 1, name: 'Ada Fenwick', story: '', job: null, pack: {}, unpaid: false });
    s.bosses[4] = 1; // the crew needs Chief Skabble beaten (2026-12-07)
    expect(assign(s, 1, 'gather:titaniumOre')).toBeNull();
    const shown = hirelingOutput(s, 1).find((o) => o.item === 'titaniumOre')!.perHour;
    const before = s.bank.titaniumOre ?? 0;
    advance(s, 12 * 3600);
    const real = ((s.bank.titaniumOre ?? 0) - before + (s.hirelings[0].pack.titaniumOre ?? 0) + (s.outposts[4]?.stock.titaniumOre ?? 0)) / 12;
    expect(shown / real).toBeGreaterThan(0.85);
    expect(shown / real).toBeLessThan(1.15);
  }
});

describe('The family way of working (heirloom, 2026-12-02)', () => {
  it('flattens the hireling level curve by a point a level', async () => {
    const { hirelingGrowth, hirelingLevel, hirelingLevelHours } = await import('../src/core/engine');
    const { newGame } = await import('../src/core/state');
    const s = newGame(0);
    expect(hirelingGrowth(s)).toBeCloseTo(1.2, 9);
    const h = { workHours: 300 };
    expect(hirelingLevel(h, hirelingGrowth(s))).toBe(19);
    s.legacy.heirlooms.push('familyWay');
    s.legacy.heirloomLevels = { familyWay: 5 };
    expect(hirelingGrowth(s)).toBeCloseTo(1.15, 9);
    expect(hirelingLevel(h, hirelingGrowth(s))).toBe(23);
    expect(hirelingLevelHours(10, 1.15)).toBeLessThan(hirelingLevelHours(10));
    s.challenge = 'noLegacy'; // A Fresh Start: heirlooms do nothing
    expect(hirelingGrowth(s)).toBeCloseTo(1.2, 9);
  });
});

describe('Harder work teaches hirelings more (2026-12-02)', () => {
  it('counts each hour 5% more per job tier above the first', async () => {
    const { hirelingXpMult } = await import('../src/core/engine');
    expect(hirelingXpMult(1)).toBe(1);
    expect(hirelingXpMult(4)).toBeCloseTo(1.15, 9);
    expect(hirelingXpMult(10)).toBeCloseTo(1.45, 9);
    expect(hirelingXpMult(0)).toBe(1);
  });

  it('a hireling on a harder job gains experience faster than on an easy one', async () => {
    const { NODES } = await import('../src/core/data');
    const { tick } = await import('../src/core/engine');
    const easy = NODES.find((n) => n.rung === 1 && n.skill === 'mining')!;
    const hard = NODES.find((n) => n.rung >= 3 && n.skill === 'mining')!;
    const hours = (node: typeof easy) => {
      const s = freshGame(0);
      s.tools.pickaxe.tier = node.rung; // a pickaxe good enough for the spot
      s.discovered.push(node.id);
      s.xp.mining = 1e9; // and the level for it
      s.bosses[node.rung] = 1; // the crew needs the area's boss beaten (2026-12-07)
      s.hirelings = [{ id: 1, name: 'Lio Test', story: '', job: { kind: 'gather', node: node.id, phase: 'gather', t: 0 }, pack: {}, unpaid: false } as never];
      for (let i = 0; i < 60; i++) tick(s, 60);
      return s.hirelings[0].workHours ?? 0;
    };
    expect(hours(hard)).toBeGreaterThan(hours(easy));
  });
});

describe("What their work teaches you (2026-12-15)", () => {
  it('a cook raises your Cooking, Works and idle hirelings raise nothing, and your own rates leave the crew out', () => {
    const s = newGame(0);
    s.buildings = { kitchen: true, dock: true, plot: true };
    s.xp.cooking = xpForLevel(30);
    s.crowns = 1e6;
    s.bank = { shrimp: 1e5, potato: 1e5, softwood: 1e5 } as never;
    s.hirelings = [{ id: 1, name: 'Ada Fenwick', story: '', job: { kind: 'cook', dish: 'shrimpHash', t: 0 } as never, pack: {}, unpaid: false }];
    const all = trainingNow(s);
    expect(all.rates.cooking).toBeGreaterThan(0);
    expect(all.skill).toBeNull(); // you're idle: the crew's share isn't your job
    expect(xpRates(s).cooking).toBeUndefined();
    const card = crewXpRates(s).get(1)!;
    expect(card[0].skill).toBe('cooking');
    const before = s.xp.cooking;
    advance(s, 3600);
    expect(s.xp.cooking - before).toBeGreaterThan(card[0].perHour * 0.7);
    s.hirelings[0].job = null;
    const idle = s.xp.cooking;
    advance(s, 3600);
    expect(s.xp.cooking).toBe(idle);
  });
});
