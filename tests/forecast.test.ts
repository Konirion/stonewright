import { describe, expect, it } from 'vitest';
import { forecast } from '../src/core/forecast';
import { itemCap } from '../src/core/engine';
import { newGame, serialize } from '../src/core/state';
import { offlineLimit } from '../src/core/town';
import { ALL_DISCOVERIES } from '../src/core/explore';

describe('Away notifications', () => {
  it('notes when a hireling fills the Storehouse and stops, and when time away stops counting', () => {
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.hirelings.push({ id: 1, name: 'Mara Holt', story: 'used to quarry', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {}, unpaid: false });
    s.bank.clay = itemCap(s, 'clay')! - 3;
    const before = serialize(s);
    const now = 1_000_000;
    const notes = forecast(s, now);
    expect(serialize(s)).toBe(before); // the real game is untouched
    const full = notes.find((n) => n.tag === 'full-clay');
    const crew = notes.find((n) => n.tag === 'crew-1');
    expect(full).toBeDefined();
    expect(crew).toBeUndefined(); // the full note says it already (2026-12-03): no second buzz for Mara
    const last = notes[notes.length - 1];
    expect(last.tag).toBe('offline');
    expect(last.at).toBe(now + offlineLimit(s) * 1000);
  });

  it('merges notes that land within 10 minutes of each other (2026-12-03)', () => {
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.hirelings.push({ id: 1, name: 'Mara Holt', story: '', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {}, unpaid: false });
    s.hirelings.push({ id: 2, name: 'Bren Ash', story: '', job: { kind: 'gather', node: 'stone', phase: 'out', t: 0 }, pack: {}, unpaid: false });
    s.bank.clay = itemCap(s, 'clay')! - 2;
    s.bank.stone = itemCap(s, 'stone')! - 2;
    const notes = forecast(s, 0);
    const full = notes.filter((n) => n.title === 'Storehouse full');
    expect(full).toHaveLength(1);
    expect(full[0].body).toMatch(/^No room for more (clay and stone|stone and clay)\.$/);
    expect(notes.some((n) => n.tag.startsWith('crew-'))).toBe(false);
  });

  it('says nothing about things already stopped when you leave', () => {
    const s = newGame(0);
    s.hirelings.push({ id: 1, name: 'Bren Ash', story: 'fished the river', job: null, pack: {}, unpaid: false });
    const notes = forecast(s, 0);
    // Except your own job: leaving with none gets a reminder 5 minutes in (2026-12-04).
    expect(notes.map((n) => n.tag)).toEqual(['nojob', 'offline']);
    expect(notes[0].at).toBe(5 * 60 * 1000);
    s.discovered = [...ALL_DISCOVERIES];
    s.job = { kind: 'gather', node: 'clay', phase: 'out', t: 0 };
    expect(forecast(s, 0).map((n) => n.tag)).not.toContain('nojob');
  });
});

describe('Job runway', () => {
  it('says when what you gather will be full, without changing the game', async () => {
    const { jobRunway } = await import('../src/core/forecast');
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.job = { kind: 'gather', node: 'clay', phase: 'out', t: 0 };
    const before = serialize(s);
    const r = jobRunway(s)!;
    expect(serialize(s)).toBe(before);
    expect(r.kind).toBe('full');
    expect(r.item).toBe('clay');
    expect(r.seconds).toBeGreaterThan(0);
    s.bank.clay = itemCap(s, 'clay')!;
    expect(jobRunway(s)).toEqual({ seconds: 0, kind: 'full', item: 'clay' });
    s.job = null;
    expect(jobRunway(s)).toBeNull();
  });

  it('looks 24 hours ahead fast enough to run in the UI', async () => {
    const { jobRunway } = await import('../src/core/forecast');
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.job = { kind: 'gather', node: 'clay', phase: 'out', t: 0 };
    s.storehouse.ore = 30; // a huge pool: nothing fills, so it runs the whole horizon
    const t0 = performance.now();
    jobRunway(s);
    const ms = performance.now() - t0;
    console.log(`24 h runway: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(250);
  });
});

describe('Farm alert', () => {
  it('sends one alert for the next plot, counting plots that finish just after it', async () => {
    const { farmNote } = await import('../src/core/forecast');
    const { growthSeconds } = await import('../src/core/engine');
    const s = newGame(0);
    const g = growthSeconds('potato');
    s.farmTime = 1000;
    s.beds = [
      { crop: 'potato', plantedAt: 1000 - g + 600, left: 3 } as never, // ready in 10 min
      { crop: 'potato', plantedAt: 1000 - g + 1200, left: 3 } as never, // 10 min after that: same alert
      { crop: 'potato', plantedAt: 1000 - g + 7200, left: 3 } as never, // much later: not in this one
    ];
    const n = farmNote(s, 0)!;
    expect(n.title).toBe('2 plots are ready');
    expect(n.at).toBe(1200 * 1000);
    expect(n.tag).toBe('farm');
    s.beds[1] = { ...s.beds[1], owner: 1 } as never; // a hireling's plot: no alert for it
    expect(farmNote(s, 0)!.title).toBe('A plot is ready');
    s.beds = s.beds.map((b) => ({ ...b, owner: 1 })) as never;
    expect(farmNote(s, 0)).toBeNull(); // only hirelings' plots growing
    s.beds = s.beds.map((b) => ({ ...b, owner: undefined })) as never;
    s.job = { kind: 'farm', t: 0 }; // you're tending it: no alert
    expect(farmNote(s, 0)).toBeNull();
  });
});

it("a craft's runway names what runs out first", async () => {
  const { jobRunway } = await import('../src/core/forecast');
  const { setJob } = await import('../src/core/engine');
  const s = newGame(0);
  s.buildings = { ...s.buildings, furnace: true };
  s.bank = { bronzeOre: 200, charcoal: 6 };
  setJob(s, { kind: 'craft', recipe: 'smelt-bronze', t: 0 });
  const r = jobRunway(s)!;
  expect(r.kind).toBe('out');
  expect(r.short).toBe('charcoal');
});

it('the runway names what ran out even when a hireling brings more in soon after (2026-12-03)', async () => {
  const { jobRunway } = await import('../src/core/forecast');
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { furnace: true };
  s.xp.smithing = 1e6;
  s.trials = ['bronze', 'iron', 'steel'];
  s.bank = { clay: 400, titaniumOre: 3 };
  s.hirelings.push({ id: 1, name: 'Dov Ash', story: '', job: { kind: 'gather', node: 'titaniumOre', phase: 'out', t: 0 }, pack: {}, unpaid: false });
  s.xp.mining = 1e6;
  s.job = { kind: 'craft', recipe: 'mix-fireclay', t: 0 };
  const r = jobRunway(s)!;
  expect(r.kind).toBe('out');
  expect(r.short).toBe('titaniumOre');
});

it('a fight has no runway, and its key ignores the foe, so a hit never sets off a new look ahead (2026-12-03)', async () => {
  const { jobRunway, runwayKey } = await import('../src/core/forecast');
  const { newGame: fresh } = await import('../src/core/state');
  const s = fresh(0);
  s.job = { kind: 'fight', area: 3, phase: 'fight', t: 1, foe: 20, packed: true };
  expect(jobRunway(s)).toBeNull();
  const a = runwayKey(s.job);
  s.job.foe = 12; s.job.eating = true; s.job.t = 0.3;
  expect(runwayKey(s.job)).toBe(a);
  s.job.area = 4;
  expect(runwayKey(s.job)).not.toBe(a);
});

it('lures work only while switched on (missing means on), and need one in the Storehouse (2026-12-04)', async () => {
  const { luring } = await import('../src/core/engine');
  const { FRENZY } = await import('../src/core/data');
  const s = newGame(0);
  expect(luring(s)).toBe(false); // none
  s.bank.lures = 3;
  expect(luring(s)).toBe(true);
  s.useLures = false;
  expect(luring(s)).toBe(false);
  expect(FRENZY.lureChance).toBe(1 / 15);
  expect(FRENZY.lureCatches).toBe(25);
});

it('frenzies and lures work during time away, the same as while playing (2026-12-04)', async () => {
  const { catchUp } = await import('../src/core/town');
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { ...s.buildings, dock: true };
  s.fishTools = ['net'];
  s.storehouse = { ore: 30, timber: 30, fish: 30, farm: 30 }; // room for 4 hours of shrimp
  s.bank.lures = 100;
  s.job = { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 };
  s.lastTick = 0;
  catchUp(s, 4 * 3600 * 1000);
  expect(s.stats.frenzies ?? 0).toBeGreaterThan(0);
  expect(s.bank.lures).toBe(100 - (s.stats.frenzies ?? 0)); // one lure for each frenzy
});

describe('Away alerts with trades (2026-12-14)', () => {
  const crew = (id: number, chain: string) => ({ id, name: `Ada${id} Fen`, story: '', job: { kind: 'chain', chain, t: 0 }, pack: {}, unpaid: false }) as never;
  const base = () => {
    const s = newGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.buildings = { plot: true, furnace: true, kitchen: true, sawpit: true } as never;
    s.crowns = 2000;
    s.job = { kind: 'gather', node: 'stone', phase: 'out', t: 0 };
    return s;
  };
  const tags = (s: ReturnType<typeof newGame>) => forecast(s, 0).map((n) => n.tag);
  it('no farm alert for plots a hireling looks after, but one for yours when the cook has plots of their own', async () => {
    const { farmNote } = await import('../src/core/forecast');
    const s = base();
    s.beds = [0, 1].map(() => ({ crop: 'potato', plantedAt: 0, left: 3 })) as never;
    expect(farmNote(s, 0)).not.toBeNull();
    s.hirelings.push(crew(1, 'food'));
    expect(farmNote(s, 0)).toBeNull();
    s.hirelings[0].job = { kind: 'chain', chain: 'herb', t: 0 } as never;
    expect(farmNote(s, 0)).toBeNull();
    s.beds[0].owner = 1; // now they tend only theirs
    expect(farmNote(s, 0)!.title).toBe('A plot is ready');
    s.hirelings[0].unpaid = true;
    expect(farmNote(s, 0)!.title).toBe('A plot is ready'); // theirs is never yours to pick
  });
  it('a gatherer filling stores is quiet; the store you fill yourself is not', () => {
    const s = base();
    s.hirelings.push(crew(1, 'gather'));
    for (const k of ['clay', 'bronzeOre', 'softwood', 'stone'] as const) s.bank[k] = itemCap(s, k)! - 5;
    const t = tags(s);
    expect(t).toContain('full-stone');
    expect(t.filter((x) => x.startsWith('full-'))).toEqual(['full-stone']);
  });
  it('a cook waiting on crops has not stopped, and no one is reported twice', () => {
    const s = base();
    s.hirelings.push(crew(1, 'food'));
    s.beds = [0, 1].map(() => ({ crop: 'potato', plantedAt: 0, left: 3 })) as never;
    expect(tags(s).filter((x) => x.startsWith('crew-'))).toEqual([]);
    s.hirelings.push(crew(2, 'gather'));
    expect(tags(s).filter((x) => x === 'crew-2').length).toBeLessThanOrEqual(1);
  });
  it('tells you when your purse fills, once', () => {
    const s = base();
    s.hirelings.push({ ...(crew(1, 'x') as object), job: { kind: 'trade', t: 0 } } as never); // the trader hands in the order
    s.crowns = 2990;
    s.made = ['planks'];
    s.bank.planks = 50;
    s.board = { ...s.board, unlocked: true, refreshIdx: 0, list: [{ id: 1, item: 'planks', qty: 20, reward: 400, until: 400 }] } as never;
    expect(tags(s).filter((t) => t === 'purse')).toEqual(['purse']);
    s.crowns = 3000; // already full when you leave: you've seen it
    expect(tags(s)).not.toContain('purse');
  });
  it('tells you when the project that ends the age can be built', () => {
    const s = base();
    s.buildings = { ...s.buildings, furnace: true, anvil: true } as never;
    s.tools.pickaxe.tier = 1;
    s.tally = { ...s.tally, bronzeWeapon: 1 } as never;
    s.xp.smithing = 1e6; s.xp.construction = 1e6;
    Object.assign(s.storehouse, { ore: 10, timber: 10 });
    s.bank = { bronzeBar: 30, rivets: 40, planks: 60, bricks: 40, stone: 90 };
    const n = forecast(s, 0).find((x) => x.tag === 'project')!;
    expect(n.body).toBe('You can now build the smithy.');
    s.bank.stone = 100; // it was ready before you left
    expect(tags(s)).not.toContain('project');
  });
  it('tells you about an order you can fill before it comes down', () => {
    const s = base();
    s.made = ['planks'];
    s.bank.planks = 50;
    s.board = { ...s.board, unlocked: true, refreshIdx: 0, list: [{ id: 1, item: 'planks', qty: 20, reward: 90, until: 4 }] } as never;
    const n = forecast(s, 0).find((x) => x.tag === 'order-1')!;
    expect(n.title).toBe('An order is about to come down');
    expect(n.body).toBe('You have the goods to fill it: 20 softwood planks.');
    s.bank.planks = 0;
    expect(forecast(s, 0).some((x) => x.tag === 'order-1' && /20 softwood/.test(x.body))).toBe(false);
  });
});

it('walking home to another job, the runway is about that job (2026-12-16)', async () => {
  const { jobRunway } = await import('../src/core/forecast');
  const { setJob, tick } = await import('../src/core/engine');
  const s = newGame(0);
  s.buildings = { ...s.buildings, furnace: true };
  s.bank = { bronzeOre: 400, charcoal: 400 };
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 60);
  setJob(s, { kind: 'craft', recipe: 'smelt-bronze', t: 0 });
  expect(s.job?.kind).toBe('gather'); // still on the way home
  const walking = jobRunway(s)!;
  expect(walking.item).toBe('bronzeBar');
  expect(walking.seconds === null || walking.seconds > 600).toBe(true);
  s.job = { kind: 'craft', recipe: 'smelt-bronze', t: 0 };
  expect(Math.abs((jobRunway(s)!.seconds ?? 0) - (walking.seconds ?? 0))).toBeLessThanOrEqual(240);
  setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
  tick(s, 10);
  setJob(s, null); // stopping: nothing to say
  expect(jobRunway(s)).toBeNull();
});
