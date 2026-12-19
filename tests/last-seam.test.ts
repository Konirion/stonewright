// The Last Seam (plan: docs/PLAN_LAST_SEAM.md): area 10 behind the old forge, seam ore, the Heart of the Mountain,
// the Seam Camp, the diary, and the Masterwork that ends the game.
import { DISCS, feedHeart, heartLock, newStar } from '../src/core/star';
import { describe, expect, it } from 'vitest';
import { ItemId, METALS, NODES } from '../src/core/data';
import { gatherTime, have, nodeLock, recipeById, recipeLock } from '../src/core/engine';
import { findNode } from '../src/core/lookup';
import { ALL_DISCOVERIES, exploreLock } from '../src/core/explore';
import { xpForLevel } from '../src/core/formulas';
import { currentQuest } from '../src/core/journal';
import { retire, retirePoints } from '../src/core/legacy';
import { buildOutpost, outpostDef, upgradeOutpost } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { advance } from '../src/core/town';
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

  it('the Lift makes seam ore quicker to mine, 1% a level', () => {
    const s = atTheSeam();
    for (const [k, v] of Object.entries(outpostDef(10)!.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 10)).toBeNull();
    s.bank.ironwoodPlanks = 999; s.bank.sigils = 999; s.bank.bearPelt = 99;
    const was = gatherTime(s, findNode('seamOre')!);
    for (let i = 0; i < 3; i++) expect(upgradeOutpost(s, 10)).toBeNull();
    expect(gatherTime(s, findNode('seamOre')!) / was).toBeCloseTo(0.97, 9);
  });

  it('the star needs every disc, gear set, the diary and Crafting 90; its heart ends the game and pays 30 Legacy once', () => {
    const s = atTheSeam();
    for (const [k, v] of Object.entries(outpostDef(10)!.items)) s.bank[k as ItemId] = v;
    buildOutpost(s, 10);
    s.tally.seamOre = 1000; s.bosses[10] = 1;
    s.legacy.star = newStar(true);
    expect(heartLock(s)).toMatch(/every disc first \(0 of 8\)/);
    s.legacy.star.in = DISCS.map((d) => d.parts.map((p) => p.qty));
    s.trophies = [];
    expect(heartLock(s)).toMatch(/trophy hall \(0 of 8\)/);
    s.trophies = METALS.map((m) => m.id);
    expect(heartLock(s)).toBe('Finish the Last Seam diary');
    s.diaries.push(10);
    s.xp.crafting = xpForLevel(89);
    expect(heartLock(s)).toBe('Needs Crafting 90');
    s.xp.crafting = xpForLevel(90);
    expect(heartLock(s)).toBeNull();
    const before = retirePoints(s).ages;
    s.bank.heartstone = 60; s.crowns = 600000;
    expect(feedHeart(s, 'stones')).toBeNull(); // a little at a time
    expect(feedHeart(s, 'crowns')).toBeNull();
    expect(s.crowns).toBe(100000);
    advance(s, 10);
    expect(s.trials).not.toContain('lastSeam');
    s.bank.heartstone = 60;
    expect(feedHeart(s, 'stones')).toBeNull();
    expect(have(s, 'heartstone')).toBe(20);
    advance(s, 10);
    expect(s.trials).toContain('lastSeam');
    expect(currentQuest(s)).toBeNull();
    expect(retirePoints(s).ages - before).toBe(30);
    expect(s.log.some((l) => l.msg === 'You are the Stonewright now.')).toBe(true);
    // Paid once: after retiring, finishing it again isn't worth another 30.
    const next = retire(s, 0);
    expect(next.legacy.masterworkPaid).toBe(true);
    expect(next.legacy.star?.done).toBe(true);
    next.trials.push('lastSeam');
    expect(retirePoints(next).ages).toBe(0);
  });

  it('heartstones from fights count toward the diary (2026-12-15)', async () => {
    const { DIARIES } = await import('../src/core/journal');
    const { fightJob } = await import('../src/core/combat');
    const s = atTheSeam();
    s.equip = { Weapon: 'orichalcum', Body: 'orichalcum', Shield: 'orichalcum', Helm: 'orichalcum' } as never;
    s.xp.attack = s.xp.defence = s.strength = xpForLevel(95);
    s.bank = { ...s.bank, sharkPie: 500 };
    s.job = fightJob(10);
    advance(s, 4 * 3600);
    expect(have(s, 'heartstone')).toBeGreaterThan(0);
    const task = DIARIES.find((d) => d.area === 10)!.tasks[1];
    expect(task.progress(s)[0]).toBe(have(s, 'heartstone'));
  });

  it('a Make smelts orichalcum from seam ore, not scrap, once it can (2026-12-15)', async () => {
    const { planMake } = await import('../src/core/engine');
    const s = atTheSeam();
    s.bank = { ...s.bank, seamOre: 1000, orichalcumOre: 5000, coal: 5000 };
    const step = planMake(s, 'orichalcumBar', 2, 0, undefined, true);
    expect(step?.job.kind === 'craft' && step.job.recipe).toBe('smelt-seam');
  });
});
