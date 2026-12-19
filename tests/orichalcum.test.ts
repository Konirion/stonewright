// Hollowcrown (area 8) and the Orichalcum age (Emberfall, area 9): ironwood and troll fat, the tool ladder past
// rung 7, orichalcum scrap from the old smiths' ruins, sharks, dragonroot, ruin guardians, the old forge, and the
// Ox cart, Bunkhouse yew wing and retirement changes that came with them.
import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { DISHES, ItemId, METALS, NODES, OXCART, RECIPES, SELLABLE } from '../src/core/data';
import { buildOxcart, cookInputs, gatherTime, have, neededToolTier, nodeLock, packCapacity, recipeById, setJob, tick, tiersShort, toolRung, vehicleTripMult } from '../src/core/engine';
import { ALL_DISCOVERIES, AREAS, exploreLock } from '../src/core/explore';
import { actionTime, toolPower, tripTime, xpForLevel } from '../src/core/formulas';
import { slotGates, SLOTS } from '../src/core/hirelings';
import { currentQuest } from '../src/core/journal';
import { AGE_LEGACY, retireLock, retirePoints } from '../src/core/legacy';
import { buildOutpost, outpostDef } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { itemValueSeconds, projectLock } from '../src/core/town';
import { dishHeal, enemyByArea } from '../src/core/combat';

/** Down the old way: every age to Adamantine open, high skills, and the buildings. */
function atEmberfall() {
  const s = newGame(0);
  s.trials.push('bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril', 'adamantine');
  s.projects.push('smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass', 'ashRoad', 'gorgeBridge', 'oldWay');
  for (const a of [1,2,3,4,5,6,7,8,9]) s.bosses[a] = 1; // quests and hirelings need each area's boss (2026-12-07)
  s.discovered = ALL_DISCOVERIES.filter((d) => !['orichalcumOre', 'shark', 'enemy:9'].includes(d));
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, firepit: true, kitchen: true, still: true };
  s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
  for (const k of ['mining', 'smithing', 'fishing', 'cooking', 'farming', 'construction', 'crafting', 'attack', 'defence', 'woodcutting', 'herblore'] as const) s.xp[k] = xpForLevel(82);
  s.tools.pickaxe = { tier: 7, plus: 0 };
  s.tools.axe = { tier: 7, plus: 0 };
  return s;
}

describe('Tools past rung 7', () => {
  it('rung 8 has no metal, so an Adamantine axe chops ironwood at full speed; Orichalcum is tier 8 at rung 9', () => {
    const ironwood = NODES.find((n) => n.id === 'ironwood')!;
    const scrap = NODES.find((n) => n.id === 'orichalcumOre')!;
    expect(neededToolTier(ironwood)).toBe(7);
    expect(neededToolTier(scrap)).toBe(8);
    expect(toolRung(8)).toBe(9);
    expect(toolPower(toolRung(8), 0)).toBeCloseTo(3.06, 2); // the Tiers table's Orichalcum power
    const s = atEmberfall();
    expect(tiersShort(s, ironwood)).toBe(0);
    expect(tiersShort(s, scrap)).toBe(1); // one tier low works, slowly
    expect(METALS.map((m) => m.rung)).toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
  });
});

describe('Hollowcrown', () => {
  it('opens with the Gorge Bridge: ironwood, moss trolls and troll fat', () => {
    const s = atEmberfall();
    expect(AREAS.find((a) => a.rung === 8)?.name).toBe('Hollowcrown');
    expect(nodeLock(s, NODES.find((n) => n.id === 'ironwood')!)).toBeNull();
    s.projects = s.projects.filter((p) => p !== 'gorgeBridge');
    expect(exploreLock(s, 8)).toMatch(/gorge bridge/);
    const e = enemyByArea(8);
    expect([e.name, e.level, e.hp, e.maxHit, e.drop, e.boss]).toEqual(['Moss troll', 75, 187, 11, 'trollFat', 'Old Mossback']);
    expect(recipeById('saw-ironwood').inputs.ironwood! / recipeById('saw-ironwood').outputs.ironwoodPlanks!).toBe(4); // 4 logs, 1 plank
  });

  it('troll fat keeps the next 10 cooks from burning', () => {
    const s = atEmberfall();
    s.xp.cooking = xpForLevel(5); // hash's own level: burns half the time without it
    s.bank = { trollFat: 1, shrimp: 100, potato: 100, softwood: 100 };
    setJob(s, { kind: 'cook', dish: 'shrimpHash', t: 0 });
    tick(s, 60);
    const tries = 100 - have(s, 'potato');
    expect(tries).toBeGreaterThan(3);
    expect(have(s, 'trollFat')).toBe(0);
    expect(have(s, 'shrimpHash')).toBe(tries); // none burnt
    expect(s.fatLeft).toBe(10 - tries);
    expect(Object.keys(cookInputs(s, DISHES.find((d) => d.id === 'shrimpHash')!))).toContain('potato');
  });
});

describe('Emberfall and orichalcum', () => {
  it('is far: a 28-minute round trip without an outpost', () => {
    expect(tripTime(9) / 60).toBeCloseTo(27.7, 1);
    expect(AREAS.find((a) => a.rung === 9)?.name).toBe('Emberfall');
    const s = atEmberfall();
    s.bank.sharkMash = 5;
    expect(exploreLock(s, 9)).toBeNull();
  });

  it('follows the Tiers table: 1,221 scrap and 1,280 coal a bar, about 3.7 hours of smelting', () => {
    const r = recipeById('smelt-orichalcum');
    const slices = 1 / r.outputs.orichalcumBar!;
    expect(slices).toBe(256);
    expect(r.inputs.orichalcumOre! * slices).toBe(1200);
    expect(r.inputs.coal! * slices).toBe(1280);
    expect((actionTime(r.base, r.rung) * slices) / 3600).toBeCloseTo(3.67, 2);
    expect(RECIPES.find((x) => x.id === 'gear-orichalcum-weapon')!.inputs).toEqual({ orichalcumBar: 8, adamantineBar: 2, cutDiamond: 1 });
  });

  it('sharks, dragonroot and their dishes', () => {
    const s = atEmberfall();
    s.discovered.push('shark');
    expect(nodeLock(s, NODES.find((n) => n.id === 'shark')!)).toMatch(/Orichalcum Harpoon/);
    expect(['grilledShark', 'sharkMash', 'sharkPie', 'sharkCloudberry'].map((x) => dishHeal(x as ItemId))).toEqual([18, 20, 20, 23]);
    expect(recipeById('brew-dragonroot').level).toBe(70);
    for (const k of SELLABLE) expect(Number.isFinite(itemValueSeconds(k))).toBe(true);
  });

  it('ruin guardians drop the cores the old forge needs; relighting it opens the Last Seam', () => {
    const e = enemyByArea(9);
    expect([e.name, e.level, e.hp, e.maxHit, e.drop, e.boss]).toEqual(['Ruin guardian', 85, 321, 13, 'guardianCore', 'The Last Warden']);
    const s = atEmberfall();
    expect(currentQuest(s)?.metal).toBe('orichalcum');
    s.discovered.push('orichalcumOre');
    s.tally.orichalcumOre = 500;
    s.tools.pickaxe = { tier: 8, plus: 0 };
    s.crowns = 1e7;
    for (const [k, v] of Object.entries({ orichalcumBar: 8, sigils: 40, guardianCore: 20, ironwoodPlanks: 400, firebricks: 400, plates: 200 })) s.bank[k as ItemId] = v;
    expect(projectLock(s, 'oldForge')).toBe('Needs the Emberfall outpost');
    expect(buildOutpost(s, 9)).toBeNull();
    expect(raiseProject(s, 'oldForge')).toBeNull();
    expect(s.trials).toContain('orichalcum');
    expect(currentQuest(s)?.metal).toBe('lastSeam');
    expect(s.log.some((l) => /^Quest complete: The Old Smiths\. .*never reached\.$/.test(l.msg))).toBe(true);
  });

  it('the Coal Wharf cuts the fuel a smelt burns by 1% a level', async () => {
    const { upgradeOutpost } = await import('../src/core/outposts');
    const { inputsOf, recipeById } = await import('../src/core/engine');
    const s = atEmberfall();
    s.crowns = 1e7;
    const fuel = () => { const c = inputsOf(s, recipeById('smelt-orichalcum')); return (c.coal ?? 0) + (c.charcoal ?? 0); }, was = fuel();
    for (const [k, v] of Object.entries(outpostDef(9)!.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 9)).toBeNull();
    s.bank.ironwoodPlanks = 999; s.bank.plates = 999; s.bank.bearPelt = 99;
    for (let i = 0; i < 3; i++) expect(upgradeOutpost(s, 9)).toBeNull();
    expect(fuel() / was).toBeCloseTo(0.97, 9);
  });
});

describe('The Ox cart', () => {
  it('goes to you first, carries 250 and cuts trips by a quarter, instead of a Handcart', () => {
    const s = atEmberfall();
    s.carts = 1; s.cartHolders = ['you'];
    expect(vehicleTripMult(s, 'you')).toBe(0.85);
    for (const [k, v] of Object.entries(OXCART.cost)) s.bank[k as ItemId] = v;
    expect(buildOxcart(s)).toBeNull();
    expect(s.oxHolders).toEqual(['you']);
    expect(vehicleTripMult(s, 'you')).toBe(0.75);
    expect(packCapacity(s)).toBeGreaterThanOrEqual(250);
    const n = NODES.find((x) => x.id === 'stone')!;
    expect(gatherTime(s, n)).toBeGreaterThan(0);
  });
});

describe('Hireling slot 5 and retirement', () => {
  it('slot 5 opens with the Bunkhouse yew wing instead of a level that never existed', () => {
    const s = atEmberfall();
    s.revealed.push('proj:bunkhouse3'); if (!s.projects.includes('bunkhouse2')) s.projects.push('bunkhouse2'); // its name shows once it's in Town (2026-12-03)
    const gate = slotGates(s, 4).find((g) => /Bunkhouse/.test(g.label))!;
    expect(gate.label).toMatch(/yew wing/);
    expect(gate.met).toBe(false);
    s.projects.push('bunkhouse3');
    expect(slotGates(s, 4).find((g) => /Bunkhouse/.test(g.label))!.met).toBe(true);
    expect(SLOTS).toHaveLength(5);
  });

  it('a long run is worth much more Legacy than an early one', () => {
    expect(Object.values(AGE_LEGACY).reduce((a, b) => a + b, 0)).toBe(58);
    const s = atEmberfall();
    expect(retireLock(s)).toBeNull();
    const early = { ...s, trials: ['bronze', 'iron', 'steel', 'titanium'] };
    expect(retirePoints(early as typeof s).ages).toBe(7);
    expect(retirePoints(s).ages).toBe(38);
  });
});

describe('Trophy research and the Legacy of the Old Smiths', () => {
  it('each drop has one permanent research, gated on having found it', async () => {
    const { RESEARCH, RESEARCH_BRANCHES, researchLock, doResearch, researchAmount } = await import('../src/core/journal');
    const drops = ['bones', 'boarHide', 'wolfFang', 'goblinEar', 'lurkerScale', 'bearPelt', 'magmaCrystal', 'trollFat', 'guardianCore'];
    const trophies = RESEARCH.filter((r) => /^Find /.test(r.gate.label));
    expect(trophies).toHaveLength(drops.length);
    const s = atEmberfall();
    expect(researchLock(s, trophies.find((r) => r.id === 'seasonedRange')!)).toMatch(/troll fat/);
    s.found.push('trollFat', 'bones');
    s.crowns = 1e6; s.bank.trollFat = 40; s.bank.bonemeal = 40;
    const hunting = RESEARCH_BRANCHES.find((b) => b.id === 'hunting')!.books;
    s.research.push(...hunting.slice(1, hunting.indexOf('seasonedRange')));
    expect(doResearch(s, 'seasonedRange')).toBe('Study Bonemeal Beds first');
    s.research.push('boneBeds');
    expect(doResearch(s, 'seasonedRange')).toBeNull();
    s.research = s.research.filter((id) => id !== 'boneBeds');
    expect(researchAmount(s, 'burn')).toBeCloseTo(0.05, 9); // 5 points since 2026-12-02 (every research at least 5%)
    expect(doResearch(s, 'boneBeds')).toBeNull();
    const t0 = s.farmTime;
    const { advance } = await import('../src/core/town');
    advance(s, 1000);
    expect(s.farmTime - t0).toBeCloseTo(1050, 6); // crops grow 5% faster
  });

  it('finishing the last quest gives the Legacy of the Old Smiths, kept through retirement', async () => {
    const { retire } = await import('../src/core/legacy');
    const { recipeTime } = await import('../src/core/engine');
    const s = atEmberfall();
    const r = recipeById('smelt-orichalcum');
    const before = recipeTime(s, r);
    s.discovered.push('orichalcumOre'); s.tally.orichalcumOre = 500; s.tools.pickaxe = { tier: 8, plus: 0 }; s.crowns = 1e7;
    for (const [k, v] of Object.entries({ orichalcumBar: 8, sigils: 40, guardianCore: 20, ironwoodPlanks: 400, firebricks: 400, plates: 200 })) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 9)).toBeNull();
    expect(raiseProject(s, 'oldForge')).toBeNull();
    expect(s.legacy.oldSmiths).toBe(true);
    expect(recipeTime(s, r)).toBeCloseTo(before / 1.05, 6);
    expect(retire(s, 0).legacy.oldSmiths).toBe(true);
  });

  it('the board keeps posting orders while the old forge needs guardian cores, which have no price (2026-12-15)', async () => {
    const { advance } = await import('../src/core/town');
    const s = atEmberfall();
    s.board.unlocked = true;
    s.made = ['planks', 'nails'];
    expect(() => advance(s, 3600)).not.toThrow();
    expect(s.board.list.length).toBeGreaterThan(0);
  });
});
