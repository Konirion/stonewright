// The Adamantine age (docs/PLAN_TRAVEL_AND_MITHRIL.md): the Ashen Steps up the ash road, adamantine and diamonds,
// crayfish and starfennel, magma elementals and their crystals, the Ash Wyrm, salamanders, ashfall, the Bathhouse,
// and the Gorge Bridge, the last age project in this version.
import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { DISHES, ENEMIES, ITEMS, ItemId, MAGMA, NODES, RECIPES, SELLABLE } from '../src/core/data';
import { cookLock, gatherTime, have, nodeLock, recipeById, recipeLock, recipeTime, setJob, tick } from '../src/core/engine';
import { ALL_DISCOVERIES, AREAS, exploreLock, finishStretch, knownAreas } from '../src/core/explore';
import { actionTime, tripTime, xpForLevel } from '../src/core/formulas';
import { ACHIEVEMENTS } from '../src/core/hirelings';
import { areaTripMult, currentQuest, EVENTS } from '../src/core/journal';
import { buildOutpost, outpostDef, upgradeOutpost } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { itemValueSeconds, projectLock } from '../src/core/town';
import { dishHeal, enemyByArea, fightLock } from '../src/core/combat';

/** Up the ash road: every age to Mithril open, the skills for the Steps, and the buildings to use them. */
function upTheAshRoad() {
  const s = newGame(0);
  s.trials.push('bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril');
  s.projects.push('smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass', 'ashRoad');
  for (const a of [1,2,3,4,5,6,7,8]) s.bosses[a] = 1; // quests and hirelings need each area's boss (2026-12-07)
  s.discovered = ALL_DISCOVERIES.filter((d) => !['adamantineOre', 'crayfish', 'enemy:7'].includes(d));
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, firepit: true, kitchen: true, still: true };
  s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
  for (const k of ['mining', 'smithing', 'fishing', 'cooking', 'farming', 'construction', 'crafting', 'attack', 'defence', 'woodcutting', 'herblore'] as const) s.xp[k] = xpForLevel(66);
  s.tools.pickaxe = { tier: 6, plus: 0 };
  s.tools.axe = { tier: 6, plus: 0 };
  return s;
}

describe('The Ashen Steps', () => {
  it('open with the ash road and are a long expedition', () => {
    const s = upTheAshRoad();
    expect(AREAS.find((a) => a.rung === 7)?.name).toBe('The Ashen Steps');
    expect(knownAreas(s)).toContain(7);
    s.bank.grilledChar = 3;
    expect(exploreLock(s, 7)).toBeNull();
    s.projects = s.projects.filter((p) => p !== 'ashRoad');
    expect(exploreLock(s, 7)).toMatch(/ash road/);
    expect(tripTime(7) / 60).toBeCloseTo(8.55, 1);
  });

  it('have adamantine in the obsidian and crayfish in the hot springs', () => {
    const s = upTheAshRoad();
    s.discovered.push('adamantineOre', 'crayfish');
    expect(nodeLock(s, NODES.find((n) => n.id === 'adamantineOre')!)).toBeNull(); // a Mithril pickaxe, one tier low
    expect(nodeLock(s, NODES.find((n) => n.id === 'crayfish')!)).toMatch(/Adamantine Cage Trap/);
  });

  it('foraging finds wild starfennel, and at Night, rarely, salamanders', () => {
    const s = upTheAshRoad();
    s.discovered.push('adamantineOre', 'crayfish', 'enemy:7');
    s.time = 300; // Day: the luckiest roll still finds no salamanders
    finishStretch(s, 7, () => 0, () => undefined);
    expect(have(s, 'starfennel')).toBeGreaterThan(0);
    expect(s.secrets).not.toContain('salamanders');
    s.time = 1000; // Night
    finishStretch(s, 7, () => 0.5, () => undefined);
    expect(s.secrets).not.toContain('salamanders'); // a 1-in-150 chance: an ordinary roll misses
    finishStretch(s, 7, () => 0, () => undefined);
    expect(s.secrets).toContain('salamanders');
  });
});

describe('Adamantine', () => {
  it('follows the Tiers table: 195 ore and 256 coal a bar, about 38 minutes of smelting', () => {
    const r = recipeById('smelt-adamantine');
    const slices = 1 / r.outputs.adamantineBar!;
    expect(slices).toBe(64);
    expect(r.inputs.adamantineOre! * slices).toBeCloseTo(200, 6);
    expect(r.inputs.coal! * slices).toBe(256);
    expect((actionTime(r.base, r.rung) * slices) / 60).toBeCloseTo(38.2, 1);
    const t = upTheAshRoad();
    expect(recipeLock(t, r)).toBe('Not found yet'); // no ore found yet: hidden (2026-12-04)
    t.discovered.push('adamantineOre');
    expect(recipeLock(t, r)).toBeNull();
  });

  it('gear takes a cut diamond a piece, or three rough diamonds', () => {
    expect(RECIPES.find((r) => r.id === 'gear-adamantine-weapon')!.inputs).toEqual({ adamantineBar: 8, mithrilBar: 2, cutDiamond: 1 });
    expect(RECIPES.find((r) => r.id === 'gear-adamantine-weapon-rough')!.inputs).toEqual({ adamantineBar: 12, mithrilBar: 2, diamond: 3 });
    expect(recipeById('cut-diamond').level).toBe(60);
    expect(recipeById('forge-plates').outputs).toEqual({ plates: 3 });
  });

  it('diamonds turn up mining adamantine from Mining 64', () => {
    const s = upTheAshRoad();
    s.discovered.push('adamantineOre');
    s.dropMode = true; // mine without hauling
    s.diamondPity = 790; // 1 in 400 now, so start near the guarantee
    setJob(s, { kind: 'gather', node: 'adamantineOre', phase: 'gather', t: 0 });
    tick(s, 3600);
    expect(have(s, 'diamond')).toBeGreaterThan(0);
  });
});

describe('Magma crystals', () => {
  it('like bonemeal for the furnace: one makes the next 16 smelts 1.5x as fast', () => {
    const s = upTheAshRoad();
    const r = recipeById('smelt-adamantine');
    const cold = recipeTime(s, r);
    s.bank = { magmaCrystal: 1, adamantineOre: 1000, coal: 1000 };
    setJob(s, { kind: 'craft', recipe: 'smelt-adamantine', t: 0 });
    tick(s, 0.01);
    expect(have(s, 'magmaCrystal')).toBe(0);
    expect(s.crystalHeat).toBe(MAGMA.smelts);
    expect(recipeTime(s, r)).toBeCloseTo(cold / MAGMA.speed, 6);
    tick(s, cold * 30);
    expect(s.crystalHeat).toBe(0); // used up, and none left to set
    // With the toggle off, crystals stay in the Storehouse.
    const t = upTheAshRoad();
    t.useCrystals = false;
    t.bank = { magmaCrystal: 1, adamantineOre: 100, coal: 100 };
    setJob(t, { kind: 'craft', recipe: 'smelt-adamantine', t: 0 });
    tick(t, 60);
    expect(have(t, 'magmaCrystal')).toBe(1);
  });
});

describe('Creatures of the Ashen Steps', () => {
  it('magma elementals drop crystals; the boss is a different creature, the Ash Wyrm', () => {
    const e = enemyByArea(7);
    expect([e.name, e.level, e.hp, e.maxHit, e.drop, e.boss]).toEqual(['Magma elemental', 65, 156, 10, 'magmaCrystal', 'The Ash Wyrm']);
    expect(e.bossArrives).toMatch(/Ash Wyrm/);
    const s = upTheAshRoad();
    s.equip.Weapon = 'mithril';
    expect(fightLock(s, 7)).toMatch(/explore the Ashen Steps/);
    s.discovered.push('enemy:7');
    expect(fightLock(s, 7)).toBeNull();
    expect(ENEMIES.filter((x) => x.area === 7)).toHaveLength(1);
  });
});

describe('Ashfall', () => {
  it('only after the ash road: faster mining on the Steps, a longer walk there', () => {
    expect(EVENTS.some((e) => e.id === 'ashfall')).toBe(true);
    const s = upTheAshRoad();
    s.discovered.push('adamantineOre');
    const n = NODES.find((x) => x.id === 'adamantineOre')!;
    const before = gatherTime(s, n);
    const trip = areaTripMult(s, 7);
    s.event = { id: 'ashfall', until: s.time + 1200 };
    expect(gatherTime(s, n)).toBeCloseTo(before / 1.1, 6);
    expect(areaTripMult(s, 7)).toBeCloseTo(trip + 0.1, 9);
    expect(areaTripMult(s, 6)).toBeCloseTo(trip, 9);
  });
});

describe('Food from the Steps', () => {
  it('crayfish dishes are Cooking 60 and heal whole numbers', () => {
    const s = upTheAshRoad();
    s.bank.crayfish = 1; // a fish you've never had stays hidden (2026-12-04)
    for (const id of ['grilledCrayfish', 'crayfishBoil', 'crayfishPasty', 'crayfishTart'] as ItemId[]) {
      expect(DISHES.find((d) => d.id === id)!.level).toBe(60);
      expect(cookLock(s, DISHES.find((d) => d.id === id)!)).toBeNull();
    }
    expect(['grilledCrayfish', 'crayfishBoil', 'crayfishPasty', 'crayfishTart'].map((x) => dishHeal(x as ItemId))).toEqual([12, 14, 15, 17]);
    expect(recipeById('brew-starfennel').level).toBe(50);
  });

  it('every new thing the board can ask for has a price', () => {
    for (const k of SELLABLE) expect(Number.isFinite(itemValueSeconds(k))).toBe(true);
    expect(Number.isFinite(itemValueSeconds('cutDiamond'))).toBe(true);
    expect(ITEMS.plates.name).toBe('Adamantine plates');
  });
});

describe('The Ashen Steps quest, outpost and the Gorge Bridge', () => {
  it('the Bridge appears after the outpost and opens Hollowcrown; the old way, after its outpost, opens Orichalcum', () => {
    const s = upTheAshRoad();
    expect(currentQuest(s)?.metal).toBe('adamantine');
    s.discovered.push('adamantineOre');
    s.tally.adamantineOre = 300;
    s.tools.pickaxe = { tier: 7, plus: 0 };
    s.crowns = 1e7;
    s.xp.construction = xpForLevel(70); s.xp.smithing = xpForLevel(70);
    for (const [k, v] of Object.entries({ adamantineBar: 80, plates: 300, yewPlanks: 160, firebricks: 400, ironwoodPlanks: 300, springs: 100 })) s.bank[k as ItemId] = v;
    expect(projectLock(s, 'gorgeBridge')).toBe('Needs the Ashen Steps outpost');
    const o = outpostDef(7)!;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as ItemId] = (s.bank[k as ItemId] ?? 0) + v!;
    expect(buildOutpost(s, 7)).toBeNull();
    expect(raiseProject(s, 'gorgeBridge')).toBeNull();
    expect(s.trials).not.toContain('adamantine'); // the bridge is a step, not the age's project
    expect(exploreLock(s, 8)).not.toMatch(/gorge bridge/);
    s.tally.ironwood = 200;
    expect(projectLock(s, 'oldWay')).toBe('Needs the Hollowcrown outpost');
    expect(buildOutpost(s, 8)).toBeNull();
    expect(raiseProject(s, 'oldWay')).toBeNull();
    expect(s.trials).toContain('adamantine');
    expect(currentQuest(s)?.metal).toBe('orichalcum');
    expect(s.log.some((l) => /^Quest complete: The Ashen Steps\. .*old smiths lived there\. Orichalcum is unlocked\.$/.test(l.msg))).toBe(true);
    expect(ACHIEVEMENTS.find((x) => x.id === 'trial-adamantine')!.name).toBe('Orichalcum age');
    expect(ACHIEVEMENTS.find((x) => x.id === 'trial-orichalcum')!.name).toBe('The old forge');
  });

  it('the Bathhouse at level 3 sends you out whole after every fight on the Steps', () => {
    const s = upTheAshRoad();
    s.crowns = 1e6;
    const o = outpostDef(7)!;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 7)).toBeNull();
    s.bank.yewPlanks = 999; s.bank.plates = 999; s.bank.bearPelt = 99;
    for (let i = 0; i < 3; i++) expect(upgradeOutpost(s, 7)).toBeNull();
    s.discovered.push('enemy:7');
    s.equip = { Weapon: 'mithril', Body: 'mithril', Shield: 'mithril', Helm: 'mithril' };
    s.bank.charCloudberry = 200;
    s.bank.charRosti = 200;
    setJob(s, { kind: 'fight', area: 7, phase: 'out', t: 0 });
    tick(s, 2 * 3600);
    expect(s.stats.kills ?? 0).toBeGreaterThan(0);
    expect(s.job?.kind === 'fight' && s.job.phase === 'rest').toBe(false); // never resting at home
  });
});

describe('The cinder seam', () => {
  it('brings up 3 coal a swing at about half of tier-7 XP, so late coal is worth mining', () => {
    const s = upTheAshRoad();
    s.discovered.push('adamantineOre', 'cinderSeam');
    s.tools.pickaxe = { tier: 7, plus: 5 };
    s.dropMode = true;
    const hour = (node: string) => {
      const t = { ...s, bank: {}, xp: { ...s.xp }, tally: {} } as typeof s;
      const xp0 = t.xp.mining;
      setJob(t, { kind: 'gather', node, phase: 'gather', t: 0 });
      tick(t, 3600);
      return { coal: t.tally.coal ?? 0, xp: t.xp.mining - xp0 };
    };
    const pits = hour('coal');
    const seam = hour('cinderSeam');
    expect(seam.coal).toBeGreaterThan(pits.coal); // more coal an hour
    expect(seam.xp).toBeGreaterThan(3 * pits.xp); // and much more Mining XP (over 8 times until its XP was halved, 2026-12-16)
    expect(nodeLock(s, NODES.find((n) => n.id === 'cinderSeam')!)).toBeNull();
  });
});
