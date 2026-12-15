import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { tick, itemCap } from '../src/core/engine';
import { projectNudge, skillNudge, storeNudge, workNudges } from '../src/core/nudges';

/** The Iron age, working on the blast furnace (60 planks, 60 bricks, 40 iron bars, 80 nails). */
function ironAge() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.trials = ['bronze'];
  s.projects = ['smithy'];
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.xp.smithing = 1e6; s.xp.construction = 1e6; // past the project's levels
  s.bank = { ironBar: 40, nails: 80 };
  return s;
}

describe('Early nudges (2026-12-03)', () => {
  it('the project nudge names what is short and where to make it', () => {
    const s = ironAge();
    expect(projectNudge(s)).toBe('The blast furnace needs 20 more bricks. You can make it now: bricks at the Furnace.'); // its first stage
    s.raising = { blastFurnace: { stage: 3 } }; s.bank.nails = 0; // the ramp
    expect(projectNudge(s)).toBe('The blast furnace needs 45 more softwood planks and 80 more iron nails. You can make all of them now: softwood planks at the Sawpit and iron nails at the Anvil.');
    s.buildings.sawpit = false; // planks can't be made now: no nudge
    expect(projectNudge(s)).toBeNull();
  });

  it('a full store that feeds the project gets a nudge', () => {
    const s = ironAge();
    s.bank.clay = itemCap(s, 'clay')!;
    expect(storeNudge(s)).toMatch(/^Your clay store is full .*Fire bricks at the Furnace makes room, and the blast furnace needs bricks\.$/);
  });

  it('a level the project needs', () => {
    const s = ironAge();
    s.xp.smithing = 0;
    expect(skillNudge(s)).toBe('The blast furnace needs Smithing 18. You\'re at Smithing 1.');
  });

  it('the whole first run, and nothing on a later run (2026-12-12; was until the Steel age)', async () => {
    const { nudgesOn } = await import('../src/core/nudges');
    const s = ironAge();
    s.bank.clay = itemCap(s, 'clay')!;
    s.xp.smithing = 0;
    expect(nudgesOn(s)).toBe(true);
    s.trials = ['bronze', 'iron', 'steel'];
    expect(nudgesOn(s)).toBe(true);
    const t = ironAge();
    t.legacy.retirements = 1;
    expect(nudgesOn(t)).toBe(false);
    expect(workNudges(t, 1e6)).toEqual([]);
  });

  it('a hireling resting beside a full store for 15 minutes gets one log line', () => {
    const s = ironAge();
    s.hirelings = [{ name: 'Bram Holt', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {} } as never];
    s.bank.clay = itemCap(s, 'clay')!;
    for (let i = 0; i < 20 * 60; i++) tick(s, 1);
    const lines = s.log.filter((l) => l.msg.startsWith('Bram has rested for 15 minutes'));
    expect(lines).toHaveLength(1);
    expect(lines[0].msg).toMatch(/no room for more clay.*give Bram a job that makes something: made goods have no limit\.$/);
  });
});

it('the bunkhouse slot gate reads ??? until the bunkhouse shows in Town (2026-12-03)', async () => {
  const { slotGates } = await import('../src/core/hirelings');
  const s = newGame(0);
  s.bank = { hardPlanks: 5, hinges: 5, stone: 5 };
  expect(slotGates(s, 2)[2].label).toBe('???');
  s.bank.firebricks = 1;
  expect(slotGates(s, 2)[2].label).toBe('Bunkhouse');
});

it('Town gets a placeholder for the hidden bunkhouse the next slot needs (2026-12-03)', async () => {
  const { hiddenSlotProject } = await import('../src/core/hirelings');
  const s = newGame(0);
  s.trials = ['bronze', 'iron', 'steel'];
  s.achievements = ['trial-steel'];
  s.hirelings = [{} as never, {} as never]; // slot 3 is next
  s.bank = { hardPlanks: 5, hinges: 5, stone: 5 };
  expect(hiddenSlotProject(s)).toEqual({ id: 'bunkhouse', missing: ['firebricks'] });
  s.bank.firebricks = 1;
  expect(hiddenSlotProject(s)).toBeNull();
  s.bank.firebricks = 0; s.trials = ['bronze', 'iron']; // the river bridge not built yet: no placeholder
  expect(hiddenSlotProject(s)).toBeNull();
});

it('Fertilised beds: 3% faster growth a level, bonemeal and crops, a level every 6 Farming (2026-12-03)', async () => {
  const { upgradeFertile, growthRate, fertileLock } = await import('../src/core/engine');
  const { fertileCost } = await import('../src/core/data');
  const s = newGame(0);
  expect(fertileLock(s)).toBe('Needs the Farm');
  s.buildings = { plot: true };
  expect(fertileLock(s)).toBe('Needs Farming 6');
  s.xp.farming = 1e7;
  expect(fertileCost(0)).toEqual({ bonemeal: 10, potato: 30 });
  expect(fertileCost(3)).toEqual({ bonemeal: 22, wheat: 66 });
  expect(Object.keys(fertileCost(9))).toEqual(['bonemeal', 'tomato']);
  expect(upgradeFertile(s)).toBe('Not enough materials');
  s.bank = { bonemeal: 1000, potato: 1000, wheat: 1000, tomato: 1000 };
  for (let i = 0; i < 10; i++) expect(upgradeFertile(s)).toBeNull();
  expect(growthRate(s)).toBeCloseTo(1.3, 9);
  expect(fertileLock(s)).toBe('As rich as it gets');
});

it('the fairy ring circles a new plot each time it comes back (2026-12-03)', async () => {
  const { ringAPlot, fairyBed } = await import('../src/core/engine');
  const s = newGame(0);
  s.beds = [0, 1, 2].map(() => ({ crop: 'potato' as const, plantedAt: null, left: 0 }));
  s.tally.fairyBed = 2; // an old save's ring, on plot 2
  s.secrets.push('fairyRing');
  ringAPlot(s, 1); // harvesting plot 2, which has one: it goes round plot 1
  expect([0, 1, 2].map((i) => fairyBed(s, i))).toEqual([true, true, false]);
  ringAPlot(s, 2);
  expect([0, 1, 2].map((i) => fairyBed(s, i))).toEqual([true, true, true]);
  ringAPlot(s, 0); // every plot has one: no change
  expect(s.log[0].msg).toBe('The fairy rings are back round your plots.');
});

it('the crew resting nudge stays on after the blast furnace (2026-12-03)', () => {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.projects = ['smithy', 'blastFurnace'];
  s.trials = ['bronze', 'iron'];
  s.hirelings = [{ name: 'Bram Holt', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {} } as never];
  s.bank = { clay: itemCap(s, 'clay')! };
  for (let i = 0; i < 20 * 60; i++) tick(s, 1);
  expect(s.log.filter((l) => l.msg.startsWith('Bram has rested for 15 minutes'))).toHaveLength(1);
});
