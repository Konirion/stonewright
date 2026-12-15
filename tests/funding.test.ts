// Builds are paid all at once (2026-12-06; they could be paid bit by bit from 2026-12-01).
import { describe, expect, it } from 'vitest';
import { have } from '../src/core/engine';
import { stillNeeded } from '../src/core/funding';
import { deserialize, newGame, serialize } from '../src/core/state';
import { buildProject, projectLock } from '../src/core/town';
import { PROJECTS } from '../src/core/data';
import { xpForLevel } from '../src/core/formulas';

describe('Paying for builds', () => {
  it('takes everything at once, and a raw item has to fit in the Storehouse', () => {
    const s = newGame(0);
    const p = PROJECTS.find((x) => x.id === 'bridge')!;
    s.trials.push('bronze', 'iron'); s.projects.push('smithy', 'blastFurnace');
    s.discovered.push('crossing');
    s.tally.coal = 100; s.tally.steelBar = 25; s.bosses[2] = 1; // Coal and Fire: 25 bars and Ironbristle since 2026-12-06
    s.xp.construction = xpForLevel(30); s.xp.smithing = xpForLevel(30);
    expect(projectLock(s, 'bridge')).toMatch(/Needs a bigger Storehouse: it holds 200 stone, this needs 600/);
    s.storehouse.ore = 13; // 612
    expect(projectLock(s, 'bridge')).toBeNull();
    s.crowns = p.crowns;
    s.bank = { ...(p.items as object) } as never;
    s.bank.stone = 599;
    expect(buildProject(s, 'bridge')).toMatch(/Not enough/);
    s.bank.stone = 600;
    expect(buildProject(s, 'bridge')).toBeNull(); // its first stage (staged.ts)
    expect(s.crowns).toBe(0);
    expect(have(s, 'stone')).toBe(0);
  });

  it('old saves get back what they had put in toward a build', () => {
    const s = newGame(0);
    s.crowns = 5;
    s.bank = { stone: 10 };
    s.funding = { 'proj:bridge': { crowns: 100, items: { stone: 199, hinges: 42 } } };
    const raw = JSON.parse(serialize(s));
    delete raw.convV; // a save from before 2026-12-06
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.funding).toEqual({});
    expect(back.crowns).toBe(105);
    expect(back.bank.stone).toBe(209);
    expect(back.bank.hinges).toBe(42);
    expect(back.log[0].msg).toMatch(/paid all at once/);
  });
});

describe('Converting older saves (2026-12-06)', () => {
  const old = (edit: (s: ReturnType<typeof newGame>) => void) => {
    const s = newGame(0);
    edit(s);
    const raw = JSON.parse(serialize(s));
    delete raw.convV;
    return deserialize(JSON.stringify(raw))!;
  };

  it('starts the Treasury where the purse holds your crowns with room to spare', async () => {
    const { purseCap } = await import('../src/core/engine');
    const s = old((x) => { x.crowns = 40_000; });
    expect(purseCap(s)).toBeGreaterThanOrEqual(60_000);
    expect(purseCap(s) / 1.25).toBeLessThan(60_000); // the lowest level that does
    expect(s.crowns).toBe(40_000);
    expect(old((x) => { x.crowns = 500; }).stores?.treasury ?? 0).toBe(0); // a new purse already holds it
  });

  it('keeps roads at least as good as before', async () => {
    const { roadMult } = await import('../src/core/engine');
    const s = old((x) => { x.roads = 25; });
    expect(s.roads).toBe(29);
    expect(roadMult(s)).toBeLessThanOrEqual(0.75);
  });

  it('waives the new raw part of the age project you were already working on', () => {
    const s = old((x) => { x.trials = ['bronze', 'iron']; x.projects = ['smithy', 'blastFurnace']; });
    expect(stillNeeded(s, 'proj:bridge', 2000, PROJECTS.find((p) => p.id === 'bridge')!.items).items.stone).toBe(200);
    const later = old((x) => { x.trials = ['bronze']; });
    expect(stillNeeded(later, 'proj:bridge', 2000, PROJECTS.find((p) => p.id === 'bridge')!.items).items.stone).toBe(600); // not there yet: the new cost
    const ferry = old((x) => { x.trials = ['bronze', 'iron', 'steel']; x.projects = ['smithy', 'blastFurnace', 'bridge']; });
    expect(stillNeeded(ferry, 'proj:ferry', 3000, PROJECTS.find((p) => p.id === 'ferry')!.items).items.hardwood).toBeUndefined();
  });

  it('runs once', () => {
    const s = old((x) => { x.roads = 25; });
    expect(deserialize(serialize(s))!.roads).toBe(29);
  });
});
