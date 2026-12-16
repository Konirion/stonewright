// The Mithril age (docs/PLAN_TRAVEL_AND_MITHRIL.md): Mistmere over the high pass, mithril and its gear, yew,
// lake char and cloudberries, the fell bear, the last quest in this version, the Mistmere diary and outpost.
import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { DISHES, ITEMS, ItemId, NODES, RECIPES, SELLABLE } from '../src/core/data';
import { cookLock, have, nodeLock, recipeById, recipeLock, setJob, tick } from '../src/core/engine';
import { ALL_DISCOVERIES, AREAS, exploreLock, knownAreas } from '../src/core/explore';
import { actionTime, levelFromXp, tripTime, xpForLevel } from '../src/core/formulas';
import { ACHIEVEMENTS } from '../src/core/hirelings';
import { checkQuests, currentQuest, EVENTS, rollMorning } from '../src/core/journal';
import { OUTPOSTS, buildOutpost, haulRate, linePelts, outpostDef, peltLock, upgradeBuilding } from '../src/core/outposts';
import { newGame } from '../src/core/state';
import { advance, DAY_S, itemValueSeconds } from '../src/core/town';
import { enemyByArea, fightLock } from '../src/core/combat';

/** Just over the high pass: every age to Cobalt open, the skills for Mistmere, and the buildings to use it. */
function overThePass() {
  const s = newGame(0);
  s.trials.push('bronze', 'iron', 'steel', 'titanium', 'cobalt');
  s.projects.push('smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass');
  for (const a of [1,2,3,4,5,6]) s.bosses[a] = 1; // quests and hirelings need each area's boss (2026-12-07)
  s.discovered = ALL_DISCOVERIES.filter((d) => !['mithrilOre', 'yew', 'lakeChar', 'enemy:6'].includes(d));
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, firepit: true, kitchen: true };
  s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
  for (const k of ['mining', 'smithing', 'fishing', 'cooking', 'farming', 'construction', 'crafting', 'attack', 'defence'] as const) s.xp[k] = xpForLevel(55);
  s.xp.woodcutting = xpForLevel(55);
  s.tools.pickaxe = { tier: 5, plus: 0 };
  s.tools.axe = { tier: 5, plus: 0 };
  return s;
}

describe('Mistmere', () => {
  it('opens with the high pass, not from the isle, and is an expedition', () => {
    const s = overThePass();
    expect(AREAS.find((a) => a.rung === 6)?.name).toBe('Mistmere');
    expect(knownAreas(s)).toContain(6);
    s.bank.grilledTuna = 3;
    expect(exploreLock(s, 6)).toBeNull();
    s.bank = {};
    expect(exploreLock(s, 6)).toMatch(/Bring food/);
    s.projects = s.projects.filter((p) => p !== 'highPass');
    expect(exploreLock(s, 6)).toMatch(/high pass/);
    expect(tripTime(6)).toBeCloseTo(285.1, 1); // 4.8 minutes each way and back
  });

  it('has a spot for each gathering skill, behind its level and tool', () => {
    const s = overThePass();
    s.discovered.push('mithrilOre', 'yew', 'lakeChar');
    expect(nodeLock(s, NODES.find((n) => n.id === 'mithrilOre')!)).toBeNull(); // a Cobalt pickaxe works, one tier low
    expect(nodeLock(s, NODES.find((n) => n.id === 'yew')!)).toBeNull();
    expect(nodeLock(s, NODES.find((n) => n.id === 'lakeChar')!)).toMatch(/Mithril Harpoon/);
    s.fishTools.push('harpoon');
    expect(nodeLock(s, NODES.find((n) => n.id === 'lakeChar')!)).toBeNull();
    s.xp.woodcutting = xpForLevel(54);
    expect(nodeLock(s, NODES.find((n) => n.id === 'yew')!)).toMatch(/Woodcutting 55/);
  });

  it('forages wild cloudberries once everything there is found', () => {
    const s = overThePass();
    s.discovered.push('mithrilOre', 'yew', 'lakeChar', 'enemy:6');
    s.bank.grilledTuna = 200;
    setJob(s, { kind: 'explore', area: 6, t: 0 });
    tick(s, 4 * 3600);
    expect(have(s, 'cloudberries')).toBeGreaterThan(0);
  });
});

describe('Mithril', () => {
  it('follows the Tiers table: 78 ore and 96 coal a bar, about 16 minutes of smelting', () => {
    const r = recipeById('smelt-mithril');
    const slices = 1 / r.outputs.mithrilBar!;
    expect(slices).toBe(32);
    expect(r.inputs.mithrilOre! * slices).toBeCloseTo(75, 6);
    expect(r.inputs.coal! * slices).toBe(96);
    expect((actionTime(r.base, r.rung) * slices) / 60).toBeCloseTo(15.9, 1);
    const t = overThePass();
    expect(recipeLock(t, r)).toBe('Not found yet'); // no ore found yet: hidden (2026-12-04)
    // Springs and gear are made from the bar, so they stay hidden too (2026-12-07).
    expect(recipeLock(t, recipeById('forge-springs'))).toBe('Not found yet');
    expect(recipeLock(t, recipeById('gear-mithril-weapon'))).toBe('Not found yet');
    t.discovered.push('mithrilOre');
    expect(recipeLock(t, r)).toBeNull();
    expect(recipeLock(t, recipeById('forge-springs'))).toBeNull();
    const s = newGame(0);
    s.buildings.furnace = true;
    s.xp.smithing = xpForLevel(50);
    s.trials.push('bronze', 'iron', 'steel', 'titanium');
    expect(recipeLock(s, r)).toMatch(/high pass/);
  });

  it('gear takes a cut ruby a piece, or three rough rubies and a heavier setting', () => {
    const cut = RECIPES.find((r) => r.id === 'gear-mithril-weapon')!;
    const rough = RECIPES.find((r) => r.id === 'gear-mithril-weapon-rough')!;
    expect(cut.inputs).toEqual({ mithrilBar: 8, cobaltBar: 2, cutRuby: 1 });
    expect(rough.inputs).toEqual({ mithrilBar: 12, cobaltBar: 2, ruby: 3 });
    expect(rough.name).toBe('Forge mithril sword (rough rubies)');
    // Cobalt keeps its sapphires.
    expect(RECIPES.find((r) => r.id === 'gear-cobalt-weapon')!.inputs.cutSapphire).toBe(1);
  });

  it('springs, yew planks and the harpoon are on the ladder', () => {
    expect(recipeById('forge-springs').outputs).toEqual({ springs: 3 });
    expect(recipeById('saw-yew').inputs.yew! / recipeById('saw-yew').outputs.yewPlanks!).toBe(2.5); // 5 logs, 2 planks
    expect(ITEMS.springs.name).toBe('Mithril springs');
  });
});

describe('Food from Mistmere', () => {
  it('char dishes are Cooking 50, and grilled char works on the Firepit', () => {
    const s = overThePass();
    s.bank.lakeChar = 1; // a fish you've never had stays hidden (2026-12-04)
    for (const id of ['grilledChar', 'charRosti', 'charPie', 'charCloudberry'] as ItemId[]) {
      const d = DISHES.find((x) => x.id === id)!;
      expect(d.level).toBe(50);
      expect(cookLock(s, d)).toBeNull();
    }
    s.xp.cooking = xpForLevel(49);
    expect(cookLock(s, DISHES.find((x) => x.id === 'charRosti')!)).toMatch(/Cooking 50/);
  });

  it('every new thing the board can ask for has a price', () => {
    for (const k of SELLABLE) expect(Number.isFinite(itemValueSeconds(k))).toBe(true);
  });
});

describe('The fell bear', () => {
  it('lives at Mistmere behind the high pass', () => {
    const s = overThePass();
    const e = enemyByArea(6);
    expect([e.name, e.level, e.hp, e.maxHit, e.boss, e.drop]).toEqual(['Fell bear', 55, 104, 9, 'Old Greyfoot', 'bearPelt']);
    s.equip.Weapon = 'cobalt';
    expect(fightLock(s, 6)).toMatch(/explore Mistmere/);
    s.discovered.push('enemy:6');
    expect(fightLock(s, 6)).toBeNull();
  });
});

describe('Over the Pass', () => {
  it('ends with the ash road, which only appears once the Mistmere outpost is built', async () => {
    const { projectLock } = await import('../src/core/town');
    const s = overThePass();
    expect(currentQuest(s)?.metal).toBe('mithril');
    s.discovered.push('mithrilOre');
    s.tally.mithrilOre = 300;
    s.tools.pickaxe = { tier: 6, plus: 0 };
    s.crowns = 1e6;
    s.xp.construction = xpForLevel(55);
    for (const [k, v] of Object.entries({ mithrilBar: 60, springs: 90, yewPlanks: 120, firebricks: 80 })) s.bank[k as ItemId] = v;
    expect(projectLock(s, 'ashRoad')).toBe('Needs the Mistmere outpost');
    const o = outpostDef(6)!;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as ItemId] = (s.bank[k as ItemId] ?? 0) + v!;
    expect(buildOutpost(s, 6)).toBeNull();
    expect(projectLock(s, 'ashRoad')).toBeNull();
    expect(raiseProject(s, 'ashRoad')).toBeNull();
    expect(s.trials).toContain('mithril');
    expect(s.log.some((l) => /^Quest complete: Over the Pass\. .*Ashen Steps\. Adamantine is unlocked\.$/.test(l.msg))).toBe(true);
    expect(currentQuest(s)?.metal).toBe('adamantine');
    expect(ACHIEVEMENTS.find((x) => x.id === 'trial-mithril')!.name).toBe('Adamantine age');
    expect(ACHIEVEMENTS.find((x) => x.id === 'trial-cobalt')!.name).toBe('Mithril age');
    checkQuests(s);
  });

  it('the Ferry and the high pass wait for their outposts too', async () => {
    const { projectLock } = await import('../src/core/town');
    const s = newGame(0);
    s.trials.push('bronze', 'iron', 'steel');
    s.projects.push('smithy', 'blastFurnace', 'bridge');
    s.discovered = [...ALL_DISCOVERIES];
    s.tally.titaniumOre = 100;
    s.tools.pickaxe = { tier: 4, plus: 0 };
    s.xp.smithing = xpForLevel(40); s.xp.construction = xpForLevel(30);
    expect(projectLock(s, 'ferry')).toBe('Needs the Saltreach outpost');
    s.outposts[4] = { stock: {} };
    expect(projectLock(s, 'ferry')).toMatch(/Finish Out to Sea first/); // the Yard and Chief Skabble too (2026-12-07)
    s.bosses[4] = 1; s.projects.push('yard');
    expect(projectLock(s, 'ferry')).toMatch(/Needs a bigger Storehouse: it holds 200 hardwood logs, this needs 500/); // in one go (2026-12-06)
    s.storehouse.timber = 12;
    expect(projectLock(s, 'ferry')).toBeNull();
    s.trials.push('titanium'); s.projects.push('ferry');
    expect(projectLock(s, 'highPass')).toMatch(/Finish Into the Deep first|Bluewater outpost/);
  });
});

describe('Fog on Mistmere', () => {
  it('only rolls once the high pass is open', () => {
    expect(EVENTS.some((e) => e.id === 'fog')).toBe(true);
    const seen = (pass: boolean) => {
      const s = overThePass();
      if (!pass) s.projects = s.projects.filter((p) => p !== 'highPass');
      let fog = 0;
      for (let d = 0; d < 3000; d++) {
        s.event = null;
        let i = d * 7;
        rollMorning(s, () => ((i = (i * 9301 + 49297) % 233280) / 233280));
        if ((s.event as { id: string } | null)?.id === 'fog') fog++;
      }
      return fog;
    };
    expect(seen(false)).toBe(0);
    expect(seen(true)).toBeGreaterThan(0);
  });
});

describe('The Mistmere outpost and pelts', () => {
  it('can be built, lined with pelts for more carrying, and its Smokehouse sends char home', () => {
    const s = overThePass();
    const o = outpostDef(6)!;
    expect(o).toBe(OUTPOSTS.find((x) => x.area === 6));
    s.crowns = 1e6;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 6)).toBeNull();
    const base = haulRate(s, o);
    expect(peltLock(s, 6)).toBe('Needs fell bear pelts');
    s.bank.bearPelt = 100; s.bank.rope = 100;
    expect(linePelts(s, 6)).toBeNull();
    expect(haulRate(s, o) - base).toBeCloseTo(20, 9); // 10% of 200; your pack's share doesn't grow with it
    // The Smokehouse at level 3 sends lake char each Morning.
    s.bank.yewPlanks = 999; s.bank.springs = 999;
    for (let i = 0; i < 3; i++) expect(upgradeBuilding(s, 6)).toBeNull();
    s.bank.lakeChar = 0;
    advance(s, 2 * DAY_S);
    expect(have(s, 'lakeChar')).toBeGreaterThanOrEqual(4);
  });

  it('pelts work on the older outposts too', () => {
    const s = overThePass();
    const o = outpostDef(4)!;
    s.crowns = 1e6;
    for (const [k, v] of Object.entries(o.items)) s.bank[k as ItemId] = v;
    expect(buildOutpost(s, 4)).toBeNull();
    s.bank.bearPelt = 4; s.bank.rope = 5;
    expect(linePelts(s, 4)).toBeNull();
    expect(have(s, 'bearPelt')).toBe(0);
    expect(levelFromXp(s.xp.construction)).toBeGreaterThanOrEqual(55);
  });
});

describe('Healing', () => {
  it('every food heals a whole number, and a better crop never heals less', async () => {
    const { dishHeal } = await import('../src/core/combat');
    for (const d of DISHES) expect(Number.isInteger(dishHeal(d.id))).toBe(true);
    const byFish = (fish: ItemId) => ['potato', 'wheat', 'tomato', 'cloudberries'].map((c) => DISHES.find((d) => d.fish === fish && d.crop === c)).filter(Boolean).map((d) => dishHeal(d!.id));
    for (const f of ['shrimp', 'salmon', 'tuna', 'lakeChar'] as ItemId[]) {
      const h = byFish(f);
      for (let i = 1; i < h.length; i++) expect(h[i]).toBeGreaterThanOrEqual(h[i - 1]);
    }
    expect(['grilledShrimp', 'grilledSalmon', 'grilledTuna', 'grilledChar'].map((x) => dishHeal(x as ItemId))).toEqual([4, 6, 9, 10]);
    expect(dishHeal('shrimpDumplings')).toBe(7);
  });
});
