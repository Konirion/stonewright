import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { hirelingRate, itemCap, level, recipeById, recipeTime } from '../src/core/engine';
import { xpForLevel } from '../src/core/formulas';
import { itemValueSeconds } from '../src/core/town';
import {
  CART_SHED, FITTING_STEP, WORKS_SHARE, buildFitting, buildStore, buildWorks, fittingCost, nextFitting, runWorks,
  storeLock, toggleWorks, worksCost, worksLock, worksOptions, worksParts, worksStalled, worksRate, worksDef,
} from '../src/core/works';
import { METALS } from '../src/core/data';

const valueH = (c: object) => Object.entries(c).reduce((a, [k, v]) => a + itemValueSeconds(k as never) * (v as number), 0) / 3600;

describe('Fittings (2026-12-06)', () => {
  it('one per age after the building\'s own, each 3% faster work at that building', () => {
    const s = newGame(0);
    s.buildings.furnace = true;
    expect(nextFitting(s, 'furnace')?.id).toBeUndefined(); // the Iron age isn't open yet
    s.trials = ['bronze'];
    expect(nextFitting(s, 'furnace')?.id).toBe('iron');
    const cost = fittingCost(METALS[1]);
    Object.assign(s.bank, cost);
    const smelt = recipeById('smelt-bronze');
    const before = recipeTime(s, smelt);
    expect(buildFitting(s, 'furnace')).toBeNull();
    expect(recipeTime(s, smelt)).toBeCloseTo(before / (1 + FITTING_STEP), 6);
    expect(nextFitting(s, 'furnace')).toBeNull(); // Steel's waits for the Steel age
  });
});

describe('Storage buildings (2026-12-06)', () => {
  it('add a % on top of Storehouse levels, and the Cart shed adds room for each cart', () => {
    const s = newGame(0);
    s.trials = ['bronze', 'iron', 'steel'];
    s.xp.construction = xpForLevel(30);
    const cap = itemCap(s, 'stone')!;
    s.bank = { planks: 100, ironBar: 100, stone: 100 };
    expect(buildStore(s, 'oreYard')).toBeNull();
    expect(itemCap(s, 'stone')).toBe(Math.floor(cap * 1.03));
    expect(itemCap(s, 'softwood')).toBe(cap); // another store: no change
    s.bank = { ...s.bank, ...CART_SHED.cost };
    s.carts = 2;
    expect(buildStore(s, 'cartShed')).toBeNull();
    expect(itemCap(s, 'softwood')).toBe(Math.floor(cap + 100));
    expect(storeLock(s, 'cartShed')).toBe('Top level');
  });

  it('Construction gates the first build only', () => {
    const s = newGame(0);
    s.trials = ['bronze', 'iron'];
    expect(storeLock(s, 'oreYard')).toBe('Not open yet'); // the Ore yard opens after the river bridge (2026-12-09)
    s.trials.push('steel');
    expect(storeLock(s, 'oreYard')).toMatch(/Construction 12/);
    s.stores = { oreYard: 1 };
    expect(storeLock(s, 'oreYard')).toBeNull();
    s.stores = { oreYard: 4 };
    expect(storeLock(s, 'oreYard')).toMatch(/Level 5 needs/); // 4 levels an age
    s.trials.push('titanium');
    expect(storeLock(s, 'oreYard')).toBeNull();
  });
});

describe('Works (2026-12-06)', () => {
  function ready() {
    const s = newGame(0);
    s.trials = ['bronze', 'iron', 'steel']; // the Titanium age: Bronze-age Works open
    s.xp.construction = xpForLevel(40);
    s.buildings.furnace = true; s.buildings.anvil = true; s.buildings.sawpit = true;
    s.discovered.push('bronzeOre');
    return s;
  }

  it('open two ages on, cost the goods of the age they open in (about 2.5 hours), and need Construction to build', () => {
    const s = newGame(0);
    expect(worksLock(s, 'crew-1')).toBe('Not open yet');
    const t = ready();
    t.xp.construction = 0;
    expect(worksLock(t, 'crew-1')).toMatch(/Construction 20/);
    const c = worksCost(t, 'crew-1');
    expect(Object.keys(c)).toEqual(['titaniumBar', 'gears', 'hardPlanks']); // titanium-age goods for a Kettle Hollow crew
    expect(valueH(c)).toBeGreaterThan(2.3);
    expect(valueH(c)).toBeLessThan(2.8);
  });

  it('a crew gathers at WORKS_SHARE of a new hireling\'s rate, into the Storehouse, and stops when the store is full', () => {
    const s = ready();
    Object.assign(s.bank, worksCost(s, 'crew-1'));
    expect(buildWorks(s, 'crew-1')).toBeNull();
    expect(worksRate(s, 'crew-1')).toBeCloseTo(WORKS_SHARE * hirelingRate(s), 9); // no crew upgrades yet: the same
    s.workshop.mentors = 10; // Mentors help the crew, not the Works (2026-12-06)
    expect(worksRate(s, 'crew-1')).toBeCloseTo(WORKS_SHARE * (0.2 + 0.001), 9); // Leadership 1
    expect(hirelingRate(s)).toBeGreaterThan(0.2);
    // A little of everything it can reach (2026-12-14), its time shared equally.
    const parts = worksParts(s, 'crew-1');
    expect(parts.map((p) => p.item)).toEqual(expect.arrayContaining(['stone', 'clay', 'bronzeOre', 'softwood']));
    runWorks(s, 3600);
    for (const p of parts) expect(Math.abs((s.bank[p.item] ?? 0) - p.perHour), p.item).toBeLessThanOrEqual(1);
    runWorks(s, 3600 * 1000);
    expect(s.bank.stone).toBe(itemCap(s, 'stone'));
    toggleWorks(s, 'crew-1');
    s.bank.stone = 0;
    runWorks(s, 3600);
    expect(s.bank.stone).toBe(0); // switched off
  });

  it('a works smelts from the Storehouse and needs no fuel (2026-12-06)', () => {
    const s = ready();
    Object.assign(s.bank, worksCost(s, 'works-1'));
    expect(buildWorks(s, 'works-1')).toBeNull();
    expect(worksOptions(s, worksDef('works-1')).map((o) => o.id)).toContain('smelt-bronze');
    s.bank.bronzeOre = itemCap(s, 'bronzeOre')!;
    const ore = s.bank.bronzeOre;
    runWorks(s, 3600);
    expect(s.bank.bronzeBar ?? 0).toBeGreaterThan(0); // no charcoal needed
    expect(s.bank.bronzeOre).toBeLessThan(ore);
    runWorks(s, 3600 * 1000);
    expect(s.bank.bronzeOre).toBeGreaterThanOrEqual(itemCap(s, 'bronzeOre')! / 2); // it never goes below half a store
    expect(s.bank.charcoal ?? 0).toBe(0);
  });

  it('levels add 5% of the base rate and cost 40% of the build, rising 1.15x', () => {
    const s = ready();
    Object.assign(s.bank, worksCost(s, 'crew-1'));
    buildWorks(s, 'crew-1');
    const base = worksRate(s, 'crew-1');
    const up = worksCost(s, 'crew-1');
    expect(valueH(up)).toBeLessThan(1.2);
    Object.assign(s.bank, up);
    expect(buildWorks(s, 'crew-1')).toBeNull();
    expect(worksRate(s, 'crew-1')).toBeCloseTo(base * 1.05, 9);
    expect(level(s, 'construction')).toBeGreaterThan(0);
  });
});

describe('Works and bosses (2026-12-14)', () => {
  it('a Works in an area with an unbeaten boss cannot be built, and an old one stops until the boss falls', () => {
    const s = newGame(0);
    s.trials = ['bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril'];
    s.xp.construction = xpForLevel(80); s.xp.mining = xpForLevel(80);
    s.tools.pickaxe.tier = 6;
    s.discovered.push('titaniumOre');
    expect(worksLock(s, 'crew-4')).toMatch(/until .* is beaten/);
    s.works = { 'crew-4': { level: 5, on: true } };
    runWorks(s, 36000);
    expect(s.bank.titaniumOre ?? 0).toBe(0);
    expect(worksStalled(s, 'crew-4')).toMatch(/until .* is beaten/);
    s.bosses[4] = 1;
    runWorks(s, 36000);
    expect(s.bank.titaniumOre ?? 0).toBeGreaterThan(0);
  });
});

describe('Craft efficiency (2026-12-06)', () => {
  it('raw inputs start at twice the best ratio, and each book in a family brings them down: 1.5, 1.25, 1', async () => {
    const { inputsOf } = await import('../src/core/engine');
    const { recipeById } = await import('../src/core/engine');
    const s = newGame(0);
    const smelt = recipeById('smelt-bronze');
    expect(inputsOf(s, smelt)).toEqual({ bronzeOre: 2, charcoal: 1 }); // fuel stays the same
    s.research.push('smelt1');
    expect(inputsOf(s, smelt).bronzeOre).toBe(1.5);
    s.research.push('smelt2', 'smelt3');
    expect(inputsOf(s, smelt).bronzeOre).toBe(1);
    expect(inputsOf(s, recipeById('saw-softwood')).softwood).toBe(2); // sawing is its own family
    expect(inputsOf(s, recipeById('cut-stone')).stone).toBe(8);
    expect(inputsOf(s, recipeById('charcoal')).softwood).toBe(5); // charcoal is left out
    expect(inputsOf(s, recipeById('forge-rivets')).bronzeBar).toBe(1); // bars aren't raw: forging is unchanged
  });

  it('old saves get the books their levels already reach', async () => {
    const { deserialize, serialize } = await import('../src/core/state');
    const s = newGame(0);
    s.xp.smithing = xpForLevel(32); s.xp.construction = xpForLevel(12);
    const raw = JSON.parse(serialize(s));
    delete raw.effV;
    const back = deserialize(JSON.stringify(raw))!;
    expect(back.research).toEqual(expect.arrayContaining(['smelt1', 'smelt2', 'saw1']));
    expect(back.research).not.toContain('smelt3');
    expect(back.research).not.toContain('spin1');
  });
});
