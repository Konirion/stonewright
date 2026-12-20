// The halls of Emberfall (halls.ts, docs/PLAN_LATE_GOALS.md): found by exploring, restored in any order, each with a bonus.
import { describe, expect, it } from 'vitest';
import { HALLS, HALL_BARS, type ItemId, type ProjectId } from '../src/core/data';
import { biting, have, inputsOf, recipeById, tick } from '../src/core/engine';
import { ALL_DISCOVERIES, finishStretch, nextDiscovery } from '../src/core/explore';
import { growthRate } from '../src/core/farming';
import { xpForLevel } from '../src/core/formulas';
import { hallLock, hallsDone, hallsFound } from '../src/core/halls';
import { goalAct } from '../src/core/goals';
import { spellSlots } from '../src/core/spells';
import { deserialize, newGame, serialize } from '../src/core/state';
import { buildProject, projectById, projectLock } from '../src/core/town';
import { NODES, SKILLS } from '../src/core/data';

function atEmberfall() {
  const s = newGame(0);
  s.trials.push('bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril', 'adamantine');
  s.projects.push('smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass', 'ashRoad', 'gorgeBridge', 'oldWay');
  s.discovered = ALL_DISCOVERIES.filter((d) => !d.startsWith('hall:'));
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, sanctum: true };
  for (const k of SKILLS) s.xp[k.id] = xpForLevel(82);
  return s;
}
const restore = (s: ReturnType<typeof newGame>, id: ProjectId) => {
  const p = projectById(id);
  s.tally['kill:9'] = 40;
  s.discovered.push(p.discovery!);
  s.crowns = p.crowns;
  for (const [k, v] of Object.entries(p.items)) s.bank[k as ItemId] = v;
  expect(buildProject(s, id), id).toBeNull();
  tick(s, 3601);
};

describe('The halls of Emberfall', () => {
  it('are found one a stretch, after everything else at Emberfall', () => {
    const s = atEmberfall();
    for (let i = 1; i <= 6; i++) { finishStretch(s, 9, () => 0.999, () => {}); expect(hallsFound(s)).toHaveLength(i); }
    expect(nextDiscovery(s, 9)).toBeNull();
    const early = atEmberfall();
    early.discovered = early.discovered.filter((d) => d !== 'shark');
    expect(nextDiscovery(early, 9)!.id).toBe('shark');
  });

  it('take their goods, then an hour of your own work, and have two orichalcum bars inside', () => {
    const s = atEmberfall();
    s.discovered.push('hall:slag');
    s.crowns = 8000; s.bank.firebricks = 150; s.bank.plates = 60;
    const bars = have(s, 'orichalcumBar');
    expect(buildProject(s, 'hallSlag')).toBeNull();
    expect([s.crowns, have(s, 'firebricks'), have(s, 'plates')]).toEqual([0, 0, 0]);
    tick(s, 3500);
    expect(hallsDone(s)).toBe(0);
    tick(s, 200);
    expect(hallsDone(s)).toBe(1);
    expect(have(s, 'orichalcumBar')).toBe(bars + HALL_BARS);
  });

  it('say what is in the way: not found, a skill too low, or guardians left to beat', () => {
    const s = atEmberfall();
    expect(projectLock(s, 'hallCook')).not.toBeNull();
    s.xp.cooking = xpForLevel(59);
    expect(hallLock(s, projectById('hallCook'))).toBe('Needs Cooking 60');
    s.tally['kill:9'] = 39;
    expect(hallLock(s, projectById('hallGuard'))).toMatch(/^Beat 1 more ruin guardian/);
    s.tally['kill:9'] = 40;
    expect(hallLock(s, projectById('hallGuard'))).toBeNull();
  });

  it('each give what they say', () => {
    const s = atEmberfall();
    const shark = NODES.find((n) => n.id === 'shark')!, scrap = recipeById('smelt-orichalcum');
    const was = { grow: growthRate(s), spells: spellSlots(s), scrap: inputsOf(s, scrap).orichalcumOre! };
    for (const p of HALLS) restore(s, p.id);
    expect(hallsDone(s)).toBe(6);
    expect(s.achievements).toContain('hallkeeper');
    expect(growthRate(s) - was.grow).toBeCloseTo(0.05, 9);
    expect(spellSlots(s)).toBe(was.spells + 1);
    expect(inputsOf(s, scrap).orichalcumOre! / was.scrap).toBeCloseTo(0.9, 9);
    let before = 0, after = 0; // a day of 1,200 s, 50 at a time
    for (let h = 0; h < 24; h++) { before += Number(biting({ ...atEmberfall(), time: h * 50 }, shark)); after += Number(biting({ ...s, time: h * 50 }, shark)); }
    expect(after).toBe(before * 2);
  });

  it('can be handed to Assign, and survive a save', () => {
    expect(goalAct('project:hallNet')).toBe(true);
    const s = atEmberfall();
    restore(s, 'hallNet');
    expect(hallsDone(deserialize(serialize(s))!)).toBe(1);
  });
});
