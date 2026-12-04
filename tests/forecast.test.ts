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
