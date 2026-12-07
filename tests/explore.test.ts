import { describe, expect, it } from 'vitest';
import { nodeById, nodeLock, setJob, tick } from '../src/core/engine';
import { DISCOVERIES, EXPLORE, STARTING_DISCOVERIES, areaName, exploreLock, exploreSeconds, nextDiscovery } from '../src/core/explore';
import { projectLock } from '../src/core/town';
import { deserialize, newGame, serialize } from '../src/core/state';
import { xpForLevel } from '../src/core/formulas';

describe('Exploration', () => {
  it('areas have names, and only Kettle Hollow is known at the start', () => {
    expect(areaName(1)).toBe('Kettle Hollow');
    expect(areaName(5)).toBe('Bluewater Isle');
    const s = newGame(0);
    expect(s.discovered).toEqual(STARTING_DISCOVERIES);
    expect(exploreLock(s, 2)).toMatch(/closer to home/);
    expect(nextDiscovery(s, 1)?.id).toBe('bronzeOre');
    s.xp.mining = xpForLevel(20);
    expect(nodeLock(s, nodeById('ironOre'))).toMatch(/Not found yet: explore Greyback Hills/);
  });

  it('stretches are short in the valley and long outside it, finds the next spot 1 time in 4, and always by the 6th', () => {
    expect(exploreSeconds(2)).toBe(90);
    expect(exploreSeconds(3)).toBe(120);
    expect(exploreSeconds(4)).toBe(300); // leaving the valley
    expect(exploreSeconds(5)).toBeCloseTo(540, 6);
    const s = newGame(0);
    s.seed = 3;
    s.discovered.push('bronzeOre'); // copper and tin open the Greyback Hills
    s.xp.mining = xpForLevel(15); // you only find what you have the level for
    setJob(s, { kind: 'explore', area: 2, t: 0 });
    tick(s, EXPLORE.pity * exploreSeconds(2) + 1);
    expect(s.discovered).toContain('ironOre'); // the pity guarantees it
    expect(s.agility).toBeGreaterThan(0); // exploring trains Agility
  });

  it("the crossing is Valley Head's last find; the bridge opens the Saltreach; the Ferry needs the island (2026-12-04)", () => {
    const s = newGame(0);
    s.xp.construction = xpForLevel(30);
    s.discovered.push(...DISCOVERIES[3].map((d) => d.id).filter((id) => id !== 'crossing'));
    expect(DISCOVERIES[3].at(-1)!.id).toBe('crossing');
    expect(nextDiscovery(s, 3)).toBeNull(); // the crossing turns up in the Steel age
    expect(exploreLock(s, 4)).toMatch(/river bridge/); // the Saltreach is over the river
    s.trials = ['bronze', 'iron'];
    s.tally.coal = 100; s.tally.steelBar = 25; s.bosses[2] = 1; // Coal and Fire: 25 bars and Ironbristle since 2026-12-06 // the Coal and Fire quest's other steps
    s.xp.smithing = xpForLevel(30);
    s.xp.mining = xpForLevel(30);
    expect(projectLock(s, 'bridge')).toMatch(/Not found yet/);
    expect(nextDiscovery(s, 3)?.id).toBe('crossing');
    s.discovered.push('crossing');
    s.storehouse.ore = 13; // room for 600 stone in one go
    expect(projectLock(s, 'bridge')).toBeNull();
    expect(exploreLock(s, 4)).toMatch(/river bridge/);
    expect(nextDiscovery(s, 4)).toBeNull();
    s.projects.push('bridge');
    s.trials.push('steel');
    expect(nextDiscovery(s, 4)?.id).toBe('titaniumOre');
    expect(exploreLock(s, 5)).toMatch(/ferry/);
    expect(DISCOVERIES[5].map((d) => d.id)).toContain('cobaltOre');
  });

  it('old saves count everything already reached as found', () => {
    const s = newGame(0);
    s.xp.mining = xpForLevel(25);
    s.trials = ['bronze', 'iron', 'steel'];
    const raw = JSON.parse(serialize(s));
    delete raw.discovered;
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.discovered).toEqual(expect.arrayContaining(['ironOre', 'coal', 'deepIron', 'silverOre', 'crossing', 'enemy:2', 'enemy:3']));
    expect(back.discovered).not.toContain('titaniumOre');
  });
});

it('a stretch runs in 1-minute parts, like heats, and rolls the find on the last one (2026-12-04)', async () => {
  const { exploreParts } = await import('../src/core/explore');
  const { stepDuration } = await import('../src/core/engine');
  expect(exploreParts(1)).toBe(1);
  expect(exploreParts(5)).toBe(9); // the island: 9 parts of a minute
  const s = newGame(0);
  s.discovered.push('bronzeOre');
  s.xp.mining = xpForLevel(15);
  s.job = { kind: 'explore', area: 2, t: 0 };
  expect(stepDuration(s, s.job) * exploreParts(2)).toBeCloseTo(exploreSeconds(2), 6);
  const pity = s.explorePity[2] ?? 0;
  tick(s, stepDuration(s, s.job) + 0.5); // one part: nothing rolled yet
  expect(s.job?.kind === 'explore' && s.job.part).toBe(1);
  expect(s.explorePity[2] ?? 0).toBe(pity);
});

it('exploring walks out first and home again when you switch jobs, like a fight (2026-12-04)', async () => {
  const { walkLeg } = await import('../src/core/combat');
  const s = newGame(0);
  s.discovered.push('bronzeOre');
  s.xp.mining = xpForLevel(15);
  setJob(s, { kind: 'explore', area: 2, t: 0 });
  const leg = walkLeg(s, 2);
  expect(leg).toBeGreaterThan(0);
  tick(s, leg / 2);
  expect(s.job?.kind === 'explore' && s.job.phase).toBe('out');
  setJob(s, { kind: 'explore', area: 2, t: 0 }); // the same area again: nothing changes
  expect(s.job?.kind === 'explore' && s.job.phase).toBe('out');
  tick(s, leg / 2 + 1);
  expect(s.job?.kind === 'explore' && s.job.phase).toBe('explore');
  setJob(s, { kind: 'gather', node: 'clay', phase: 'out', t: 0 });
  expect(s.job?.kind === 'explore' && s.job.phase).toBe('back');
  tick(s, leg + 0.5);
  expect(s.job?.kind).toBe('gather');
});
