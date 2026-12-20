import { describe, expect, it } from 'vitest';
import '../src/core/goals';
import { ITEMS, PROJECTS, type Cost, type ItemId, type ProjectId } from '../src/core/data';
import { have, setJob, startCrewGoal, startGoal, tick } from '../src/core/engine';
import { fightJob } from '../src/core/combat';
import { xpForLevel } from '../src/core/formulas';
import { setSpell } from '../src/core/spells';
import { RAISE_CUT, STAGES, projectLeft, projectNeed, stagesDone, underWay } from '../src/core/staged';
import { deserialize, newGame, serialize, type GameState } from '../src/core/state';
import { buildProject } from '../src/core/town';

const proj = (id: ProjectId) => PROJECTS.find((p) => p.id === id)!;
/** Ready for the river bridge, with `stock` in the Storehouse. */
function atBridge(stock: Cost = proj('bridge').items): GameState {
  const s = newGame(0);
  s.trials.push('bronze', 'iron'); s.projects.push('smithy', 'blastFurnace');
  s.discovered.push('crossing');
  s.tally.coal = 100; s.tally.steelBar = 25; s.bosses[2] = 1;
  s.xp.construction = xpForLevel(30); s.xp.smithing = xpForLevel(30);
  s.storehouse.ore = 13; s.crowns = 2000;
  s.bank = { ...stock } as never;
  return s;
}

describe('Age projects in stages', () => {
  it("adds up to each project's price", () => {
    const ages = (Object.entries(STAGES) as [ProjectId, (typeof STAGES)['smithy']][]).filter(([id]) => !id.startsWith('hall')); // the halls have one stage each
    expect(ages).toHaveLength(9);
    for (const [id, all] of ages) {
      const p = proj(id), sum: Cost = {};
      for (const x of all!) for (const [k, n] of Object.entries(x.items) as [ItemId, number][]) { expect(ITEMS[k]).toBeDefined(); sum[k] = (sum[k] ?? 0) + n; }
      expect(all, id).toHaveLength(5);
      expect(sum, id).toEqual(p.items);
      expect(all!.reduce((a, x) => a + (x.crowns ?? 0), 0), id).toBe(p.crowns);
    }
  });

  it('carries straight on while you have the materials, and pays the same XP as before', () => {
    const s = atBridge();
    const xp = s.xp.construction;
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tick(s, 2);
    expect(buildProject(s, 'bridge')).toBeNull();
    expect(have(s, 'hinges')).toBe(60); // later stages' things stay in the Storehouse
    tick(s, 3680 + 300);
    expect(s.projects).toContain('bridge');
    expect(s.trials).toContain('steel');
    expect(s.raising?.bridge).toBeUndefined();
    expect(s.bank.hinges).toBe(0);
    expect(s.job).toMatchObject({ kind: 'gather', node: 'stone' }); // back to what you were doing
    expect(s.xp.construction).toBeGreaterThan(xp);
  });

  it('stops when the next stage is short, and keeps its place in a save', () => {
    const s = atBridge({ stone: 600, steelBar: 10 });
    expect(buildProject(s, 'bridge')).toBeNull();
    tick(s, 700);
    setJob(s, null); // leaving it keeps the work done
    expect(stagesDone(s, 'bridge')).toBeCloseTo(700 / 1200, 2);
    const back = deserialize(serialize(s))!;
    expect(back.raising).toEqual(s.raising);
    expect(buildProject(back, 'bridge')).toBeNull();
    tick(back, 500 + 600 + 10);
    expect(back.raising?.bridge).toEqual({ stage: 2 });
    expect(back.job).toBeNull();
    expect(projectNeed(back, proj('bridge')).items).toEqual({ steelBar: 30 });
    expect(projectLeft(back, proj('bridge')).items).toEqual({ steelBar: 30, hardPlanks: 80, hinges: 60 });
    expect(buildProject(back, 'bridge')).toMatch(/Not enough/);
  });

  it("takes an older save's waived stone off the first stage", () => {
    const s = atBridge({ stone: 200 });
    s.funding = { 'proj:bridge': { crowns: 0, items: { stone: 400 } } };
    expect(projectNeed(s, proj('bridge'))).toEqual({ crowns: 2000, items: { stone: 200 } });
    expect(buildProject(s, 'bridge')).toBeNull();
    expect(have(s, 'stone')).toBe(0);
  });

  it("Make what's missing works through every stage it can", () => {
    const s = atBridge({ stone: 590, steelBar: 40, hardPlanks: 80, hinges: 60 });
    expect(startGoal(s, 'project:bridge', 'the river bridge', projectNeed(s, proj('bridge')).items)).toBeNull();
    for (let i = 0; i < 200 && !s.projects.includes('bridge'); i++) tick(s, 60);
    expect(s.projects).toContain('bridge');
    expect(s.order).toBeUndefined();
  });

  it("a Make for the next stage while you build doesn't tangle the jobs", () => {
    const s = atBridge({ stone: 600, hardPlanks: 80, hinges: 60 });
    s.job = { kind: 'craft', recipe: 'bricks', t: 0 };
    expect(buildProject(s, 'bridge')).toBeNull();
    s.raising!.bridge = { stage: 1, t: 10 };
    s.order = { act: 'project:bridge', label: 'the river bridge', need: { steelBar: 30 }, prev: s.job } as never;
    s.job = null; s.bank.steelBar = 30;
    tick(s, 5);
    expect(s.job).toMatchObject({ kind: 'raise', then: { kind: 'craft' } });
    expect(() => serialize(s)).not.toThrow();
  });

  it('leaves a fight to build, and can still save', () => {
    const s = atBridge();
    s.job = { ...fightJob(1), t: 5 } as never;
    expect(buildProject(s, 'bridge')).toBeNull();
    expect(() => serialize(s)).not.toThrow();
    expect(JSON.stringify(s.job)).toMatch(/raise.*fight/);
    for (let i = 0; i < 100 && !s.projects.includes('bridge'); i++) tick(s, 60);
    expect(s.projects).toContain('bridge');
  });

  it('a hireling brings the materials, and the work waits for you', () => {
    const s = atBridge({ stone: 600 });
    s.hirelings = [{ id: 1, name: 'Mara Reed', story: '', job: null, pack: {}, unpaid: false } as never];
    s.bank.stone = 590;
    expect(startCrewGoal(s, 1, { act: 'project:bridge', label: 'the river bridge', need: { stone: 600 } })).toBeNull();
    for (let i = 0; i < 200 && !underWay(s, 'bridge'); i++) tick(s, 60);
    expect(underWay(s, 'bridge')).toBe(true);
    expect(s.job).toBeNull();
    expect(s.log.some((l) => /Mara brought what the river bridge needs/.test(l.msg))).toBe(true);
  });

  it('Raise the Frame takes 30 minutes off a stage, once a day', () => {
    const s = atBridge();
    s.buildings.sanctum = true; s.xp.magic = xpForLevel(50);
    expect(setSpell(s, 'raise', true)).toBeNull();
    s.mana = 100;
    s.projects.push('bridge', 'ferry'); s.trials.push('steel', 'titanium'); s.raising = { highPass: { stage: 1, t: 0 } }; // 2,000 s
    setJob(s, { kind: 'raise', project: 'highPass', t: 0 });
    tick(s, 1);
    expect(s.raising.highPass!.t).toBe(RAISE_CUT + 1);
    expect(s.mana).toBe(60);
    s.raising.highPass!.t = 0;
    tick(s, 1);
    expect(s.raising.highPass!.t).toBe(1); // already cast today
  });
});
