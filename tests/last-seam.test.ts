// The Last Seam (plan: docs/PLAN_LAST_SEAM.md): area 10 behind the old forge, seam ore, the Heart of the Mountain,
// the Seam Camp, the diary, and the Masterwork that ends the game.
import { describe, expect, it } from 'vitest';
import { ItemId, METALS, NODES, PROJECTS } from '../src/core/data';
import { have, nodeLock, recipeById, recipeLock } from '../src/core/engine';
import { ALL_DISCOVERIES, exploreLock } from '../src/core/explore';
import { xpForLevel } from '../src/core/formulas';
import { currentQuest } from '../src/core/journal';
import { retire, retirePoints } from '../src/core/legacy';
import { buildOutpost, outpostDef, upgradeBuilding } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { DAY_S, advance, buildProject, projectLock } from '../src/core/town';
import { enemyByArea } from '../src/core/combat';

/** Every age open through Orichalcum, the old forge relit, high skills and the buildings. */
function atTheSeam() {
  const s = newGame(0);
  s.trials.push(...METALS.map((m) => m.id));
  s.projects.push('smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass', 'ashRoad', 'gorgeBridge', 'oldWay', 'oldForge', 'trophyHall');
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, firepit: true, kitchen: true, still: true };
  s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
  for (const k of ['mining', 'smithing', 'fishing', 'cooking', 'farming', 'construction', 'crafting', 'attack', 'defence', 'woodcutting', 'herblore'] as const) s.xp[k] = xpForLevel(99);
  s.tools.pickaxe = { tier: 8, plus: 0 };
  s.crowns = 1e7;
  return s;
}

describe('The Last Seam', () => {
  it('opens once the old forge is relit, with seam ore at Mining 90 and the last quest', () => {
    const s = atTheSeam();
    expect(currentQuest(s)?.metal).toBe('lastSeam');
    const seam = NODES.find((n) => n.id === 'seamOre')!;
    expect([seam.rung, seam.level]).toEqual([10, 90]);
    expect(nodeLock(s, seam)).toBeNull();
    s.projects = s.projects.filter((p) => p !== 'oldForge');
    expect(exploreLock(s, 10)).toBe('Needs the old forge relit');
  });

  it('seam ore smelts into ordinary orichalcum bars at 200 ore a bar in 64 heats, not 1,200 scrap in 256', () => {
    const s = atTheSeam();
    const r = recipeById('smelt-seam');
    expect(recipeLock(s, r)).toBeNull();
    expect((r.inputs.seamOre! / r.outputs.orichalcumBar!)).toBeCloseTo(200, 6);
    expect(r.heats).toBe(64);
    expect(r.inputs.coal! / r.outputs.orichalcumBar!).toBeCloseTo(400, 6);
    const scrap = recipeById('smelt-orichalcum');
    expect(scrap.inputs.orichalcumOre! / scrap.outputs.orichalcumBar!).toBeCloseTo(1200, 6);
  });

  it('the Heart of the Mountain is at the bottom, and seam crawlers drop heartstones', () => {
    const e = enemyByArea(10);
    expect([e.name, e.drop, e.boss]).toEqual(['Seam crawler', 'heartstone', 'The Heart of the Mountain']);
  });

  it('the Lift sends seam ore up each morning from level 3', () => {
    const s = atTheSeam();
    for (const [k, v] of Object.entries(outpostDef(10)!.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 10)).toBeNull();
    s.bank.ironwoodPlanks = 999; s.bank.sigils = 999;
    for (let i = 0; i < 3; i++) expect(upgradeBuilding(s, 10)).toBeNull();
    s.bank.seamOre = 0;
    s.storehouse.ore = 20;
    advance(s, 2 * DAY_S);
    expect(have(s, 'seamOre')).toBeGreaterThanOrEqual(40);
  });

  it('the Masterwork needs every gear set displayed, the diary and Crafting 90; it ends the game and pays 30 Legacy once', () => {
    const s = atTheSeam();
    for (const [k, v] of Object.entries(outpostDef(10)!.items)) s.bank[k as ItemId] = v;
    buildOutpost(s, 10);
    s.tally.seamOre = 1000; s.bosses[10] = 1;
    const mw = PROJECTS.find((p) => p.id === 'masterwork')!;
    for (const [k, v] of Object.entries(mw.items)) s.bank[k as ItemId] = v;
    expect(projectLock(s, 'masterwork')).toMatch(/trophy hall \(0 of 8\)/);
    s.trophies = METALS.map((m) => m.id);
    expect(projectLock(s, 'masterwork')).toBe('Needs the Last Seam diary');
    s.diaries.push(10);
    s.xp.crafting = xpForLevel(89);
    expect(projectLock(s, 'masterwork')).toBe('Needs Crafting 90');
    s.xp.crafting = xpForLevel(90);
    expect(projectLock(s, 'masterwork')).toBeNull();
    const before = retirePoints(s).ages;
    expect(buildProject(s, 'masterwork')).toBeNull();
    expect(s.trials).toContain('lastSeam');
    expect(currentQuest(s)).toBeNull();
    expect(retirePoints(s).ages - before).toBe(30);
    expect(s.log.some((l) => l.msg === 'You are the Stonewright now.')).toBe(true);
    // Paid once: after retiring, finishing it again isn't worth another 30.
    const next = retire(s, 0);
    expect(next.legacy.masterworkPaid).toBe(true);
    next.trials.push('lastSeam');
    expect(retirePoints(next).ages).toBe(0);
  });
});
