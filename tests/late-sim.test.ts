// The late-game pacing sim (2026-11-29): a scripted player from just after the high pass through the Mithril and
// Adamantine ages, on the real engine, until the old way opens Orichalcum. The 200-hour sim (hireling-sim.test.ts)
// covers Bronze to Cobalt; this one starts from a state like the end of that run (about hour 220), so it measures
// the new ages on their own. Run it with LATE_SIM=1 (it takes a minute or two).
import { expect, it } from 'vitest';
import { ItemId, NODES, PROJECTS, ProjectId, RECIPES } from '../src/core/data';
import { craftTool, have, itemCap, level, nodeById, nodeLock, recipeById, recipeLock, recipeShort, setJob, upgradeStorehouse } from '../src/core/engine';
import { ALL_DISCOVERIES, discovered, exploreLock, foraging, rationFor } from '../src/core/explore';
import { xpForLevel } from '../src/core/formulas';
import { assign, hire } from '../src/core/hirelings';
import { buildOutpost, outpostDef } from '../src/core/outposts';
import { GameState, newGame } from '../src/core/state';
import { advance, buildProject, deliver } from '../src/core/town';
import { dishById } from '../src/core/engine';
import { cookLock, cookShort } from '../src/core/engine';
import { storehouseCost } from '../src/core/data';

const STEP = 30;
const H = (s: GameState) => +(s.time / 3600).toFixed(1);

function settle(s: GameState) { setJob(s, null); let g = 0; while (s.job && g++ < 100) advance(s, 5); }
function run(s: GameState, until: () => boolean, maxS: number) { let t = 0; while (s.job && !until() && t < maxS) { advance(s, STEP); t += STEP; } settle(s); }

function gatherTo(s: GameState, node: string, target: number, maxS = 3600) {
  const n = nodeById(node);
  if (!discovered(s, node) || nodeLock(s, n)) return;
  const item = n.item as ItemId;
  const goal = Math.min(target, (itemCap(s, item) ?? Infinity) - 15);
  if (have(s, item) >= goal) return;
  setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
  run(s, () => have(s, item) >= goal, maxS);
}
function craft(s: GameState, recipe: string, until: () => boolean, maxS = 3600) {
  const r = recipeById(recipe);
  if (recipeLock(s, r) || recipeShort(s, r)) return;
  setJob(s, { kind: 'craft', recipe, t: 0 });
  run(s, until, maxS);
}
function cook(s: GameState, dish: ItemId, maxS = 1800) {
  const d = dishById(dish);
  if (cookLock(s, d) || cookShort(s, d)) return;
  setJob(s, { kind: 'cook', dish, t: 0 });
  run(s, () => false, maxS);
}
/** Explore until every spot in the area is found (expeditions eat food, so keep some). */
function explore(s: GameState, area: number, maxS = 3 * 3600) {
  if (exploreLock(s, area) || foraging(s, area)) return;
  setJob(s, { kind: 'explore', area, t: 0 });
  run(s, () => foraging(s, area), maxS);
}
/** Rations for expeditions: grill the best fish we can catch. */
function food(s: GameState) {
  if ((rationFor(s) ? 1 : 0) && Object.entries(s.bank).filter(([k]) => k.startsWith('grilled')).reduce((a, [, v]) => a + (v ?? 0), 0) > 30) return;
  for (const [node, dish] of [['crayfish', 'grilledCrayfish'], ['lakeChar', 'grilledChar'], ['tuna', 'grilledTuna']] as const) {
    if (!discovered(s, node) || nodeLock(s, nodeById(node))) continue;
    gatherTo(s, node, 80, 1800);
    cook(s, dish, 1800);
    return;
  }
}
const producer = (item: ItemId) => RECIPES.find((r) => (r.outputs[item] ?? 0) > 0 && !r.id.endsWith('-rough'));
function workTheBoard(s: GameState) {
  for (const c of [...s.board.list]) {
    const r = producer(c.item);
    if (have(s, c.item) < c.qty && r && !r.id.startsWith('smelt-')) craft(s, r.id, () => have(s, c.item) >= c.qty, 1800);
    if (have(s, c.item) >= c.qty) deliver(s, c.id);
  }
}

/** Bars: the ore and coal for one batch, then smelt. */
function bars(s: GameState, metal: 'mithril' | 'adamantine', n: number) {
  const bar = `${metal}Bar` as ItemId;
  if (have(s, bar) >= n) return;
  gatherTo(s, `${metal}Ore`, 1e9, 2400);
  gatherTo(s, 'coal', 1e9, 1800);
  craft(s, `smelt-${metal}`, () => have(s, bar) >= n, 3600);
}
const WOOD: Partial<Record<ItemId, [string, string]>> = { yewPlanks: ['yew', 'saw-yew'], ironwoodPlanks: ['ironwood', 'saw-ironwood'], exoticPlanks: ['exotic', 'saw-exotic'], hardPlanks: ['hardwood', 'saw-hardwood'] };
const PART: Partial<Record<ItemId, ['mithril' | 'adamantine', string]>> = { springs: ['mithril', 'forge-springs'], plates: ['adamantine', 'forge-plates'] };
/** One round of work toward `n` of an item. */
function make(s: GameState, item: ItemId, n: number) {
  if (have(s, item) >= n) return;
  if (item === 'mithrilBar' || item === 'adamantineBar') return bars(s, item === 'mithrilBar' ? 'mithril' : 'adamantine', n);
  const w = WOOD[item];
  if (w) { gatherTo(s, w[0], 1e9, 1800); craft(s, w[1], () => have(s, item) >= n, 2400); return; }
  const p = PART[item];
  if (p) { bars(s, p[0], Math.ceil((n - have(s, item)) / 10)); craft(s, p[1], () => have(s, item) >= n, 900); return; }
  if (item === 'firebricks') {
    gatherTo(s, 'clay', 200); gatherTo(s, 'titaniumOre', 60); gatherTo(s, 'coal', 100);
    craft(s, 'mix-fireclay', () => have(s, 'fireClay') >= 2 * (n - have(s, 'firebricks')) || have(s, 'clay') < 4, 1800);
    craft(s, 'fire-firebricks', () => have(s, 'firebricks') >= n || have(s, 'fireClay') < 2, 1800);
    return;
  }
  if (item === 'bearings') { craft(s, 'forge-bearings', () => have(s, 'bearings') >= n, 900); }
}
/** Train a skill toward a level with one round of its usual work. */
function train(s: GameState, skill: 'mining' | 'smithing' | 'construction' | 'woodcutting', lv: number) {
  if (level(s, skill) >= lv) return;
  if (skill === 'mining') gatherTo(s, level(s, 'mining') >= 60 && discovered(s, 'adamantineOre') ? 'adamantineOre' : 'mithrilOre', 1e9, 2400);
  if (skill === 'smithing') bars(s, level(s, 'smithing') >= 60 && s.trials.includes('mithril') ? 'adamantine' : 'mithril', 1e9);
  if (skill === 'woodcutting') gatherTo(s, level(s, 'woodcutting') >= 70 && discovered(s, 'ironwood') ? 'ironwood' : level(s, 'woodcutting') >= 55 ? 'yew' : 'exotic', 1e9, 2400);
  if (skill === 'construction') {
    const [wood, saw] = level(s, 'construction') >= 45 && discovered(s, 'yew') && level(s, 'woodcutting') >= 55 ? ['yew', 'saw-yew'] : ['exotic', 'saw-exotic'];
    gatherTo(s, wood, 1e9, 1800); craft(s, saw, () => false, 2400);
  }
}
/** Stock an outpost or project's materials, then build it once the crowns are there. */
function buildWith(s: GameState, items: Partial<Record<ItemId, number>>, crowns: number, go: () => string | null): boolean {
  for (const [k, v] of Object.entries(items) as [ItemId, number][]) make(s, k, v);
  if (s.crowns < crowns || Object.entries(items).some(([k, v]) => have(s, k as ItemId) < (v ?? 0))) return false;
  return go() === null;
}

function lateStart(seed: number): GameState {
  const s = newGame(0);
  s.seed = seed;
  s.time = 220 * 3600; s.farmTime = s.time;
  s.trials = ['bronze', 'iron', 'steel', 'titanium', 'cobalt'];
  s.projects = ['smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass', 'foreman', 'trophyHall', 'marketHall', 'bunkhouse', 'bunkhouse2'];
  s.discovered = ALL_DISCOVERIES.filter((d) => NODES.find((n) => n.id === d) ? NODES.find((n) => n.id === d)!.rung <= 5 : !/^enemy:[6-9]/.test(d) && !['mithrilOre', 'yew', 'lakeChar', 'adamantineOre', 'crayfish', 'ironwood', 'orichalcumOre', 'shark'].includes(d));
  s.buildings = { ...s.buildings, furnace: true, anvil: true, sawpit: true, bench: true, plot: true, dock: true, firepit: true, kitchen: true, yard: true, still: true, workshop: true };
  const lv: Partial<Record<keyof GameState['xp'], number>> = { mining: 50, smithing: 46, woodcutting: 46, construction: 31, fishing: 42, cooking: 42, crafting: 32, farming: 38, herblore: 20, attack: 35, defence: 35 };
  for (const [k, v] of Object.entries(lv)) s.xp[k as keyof GameState['xp']] = xpForLevel(v!);
  s.agility = xpForLevel(45); s.leadership = xpForLevel(50); s.strength = xpForLevel(35);
  s.tools.pickaxe = { tier: 5, plus: 6 }; s.tools.axe = { tier: 5, plus: 6 };
  s.fishTools = ['net', 'rod', 'driftNet'];
  s.packId = 'packFrame';
  s.inn = 6;
  s.board.unlocked = true;
  s.storehouse = { ore: 12, timber: 10, fish: 6, farm: 6 };
  s.crowns = 6000;
  s.bank = { cobaltBar: 20, bearings: 60, titaniumBar: 10, firebricks: 40, hardPlanks: 100, exoticPlanks: 40, rope: 60, grilledTuna: 60, coal: 200 };
  s.made = ['planks', 'hardPlanks', 'hinges', 'gears', 'bearings', 'firebricks', 'exoticPlanks', 'rope', 'cobaltWeapon', 'titaniumWeapon', 'steelWeapon'];
  s.hirelings = [1, 2, 3, 4].map((id) => ({ id, name: `Hand ${id}`, story: '', job: null, pack: {}, unpaid: false, workHours: 60 }));
  s.nextHirelingId = 5;
  s.applicant = null;
  return s;
}

function playLate(seed: number, maxExtraHours = 420) {
  const s = lateStart(seed);
  const times: Record<string, number> = {};
  const mark = (k: string, cond: boolean) => { if (cond && times[k] === undefined) times[k] = H(s); };
  const start = s.time;
  const ores = (): string[] => (s.trials.includes('mithril') && discovered(s, 'adamantineOre') && level(s, 'mining') >= 60 ? ['adamantineOre'] : ['mithrilOre']);
  while (s.time < start + maxExtraHours * 3600 && !s.trials.includes('adamantine')) {
    // The crew: coal, the age's ore twice, and the age's wood.
    const wood = discovered(s, 'ironwood') && level(s, 'woodcutting') >= 70 ? 'ironwood' : discovered(s, 'yew') ? 'yew' : 'exotic';
    const jobs = ['coal', ores()[0], ores()[0], wood];
    s.hirelings.forEach((h, i) => { const id = `gather:${jobs[i % jobs.length]}`; if ((h.job?.kind === 'gather' ? `gather:${h.job.node}` : '') !== id) assign(s, h.id, id); });
    workTheBoard(s);
    if (s.applicant) hire(s);
    for (const p of ['ore', 'timber'] as const) if (s.storehouse[p] < 20) { for (const [k, v] of Object.entries(storehouseCost(p, s.storehouse[p])) as [ItemId, number][]) if (k === 'stone') gatherTo(s, 'stone', v + 10); upgradeStorehouse(s, p); }
    food(s);
    if (!s.trials.includes('mithril')) {
      explore(s, 6);
      train(s, 'woodcutting', 55); train(s, 'construction', 45); train(s, 'smithing', 55);
      if (s.tools.pickaxe.tier < 6) { bars(s, 'mithril', 4); craftTool(s, 'pickaxe', 6); }
      if (s.tools.axe.tier < 6 && s.tools.pickaxe.tier >= 6) { bars(s, 'mithril', 4); craftTool(s, 'axe', 6); }
      gatherTo(s, 'mithrilOre', 1e9, 2400);
      if (!s.outposts[6]) buildWith(s, outpostDef(6)!.items, outpostDef(6)!.crowns, () => buildOutpost(s, 6));
      else { const p = PROJECTS.find((x) => x.id === 'ashRoad')!; buildWith(s, p.items, p.crowns, () => buildProject(s, 'ashRoad')); }
    } else {
      explore(s, 7);
      train(s, 'mining', 60); train(s, 'smithing', 65); train(s, 'construction', 55);
      if (s.tools.pickaxe.tier < 7 && level(s, 'smithing') >= 60) { bars(s, 'adamantine', 4); craftTool(s, 'pickaxe', 7); }
      gatherTo(s, 'adamantineOre', 1e9, 2400);
      const step = (id: ProjectId) => { const p = PROJECTS.find((x) => x.id === id)!; return buildWith(s, p.items, p.crowns, () => buildProject(s, id)); };
      if (!s.outposts[7]) buildWith(s, outpostDef(7)!.items, outpostDef(7)!.crowns, () => buildOutpost(s, 7));
      else if (!s.projects.includes('gorgeBridge')) step('gorgeBridge');
      else {
        explore(s, 8);
        train(s, 'woodcutting', 70); train(s, 'construction', 65); train(s, 'smithing', 70);
        if (s.tools.axe.tier < 7) { bars(s, 'adamantine', 4); craftTool(s, 'axe', 7); }
        gatherTo(s, 'ironwood', 1e9, 2400);
        if (!s.outposts[8]) buildWith(s, outpostDef(8)!.items, outpostDef(8)!.crowns, () => buildOutpost(s, 8));
        else step('oldWay');
      }
    }
    mark('Mistmere: mithril found', discovered(s, 'mithrilOre'));
    mark('Mithril pickaxe', s.tools.pickaxe.tier >= 6);
    mark('Woodcutting 55', level(s, 'woodcutting') >= 55);
    mark('Construction 45', level(s, 'construction') >= 45);
    mark('Mistmere outpost', !!s.outposts[6]);
    mark('ash road (Adamantine age)', s.projects.includes('ashRoad'));
    mark('Adamantine found', discovered(s, 'adamantineOre'));
    mark('Adamantine pickaxe', s.tools.pickaxe.tier >= 7);
    mark('Ashen Steps outpost', !!s.outposts[7]);
    mark('Gorge Bridge', s.projects.includes('gorgeBridge'));
    mark('Woodcutting 70', level(s, 'woodcutting') >= 70);
    mark('Hollowcrown outpost', !!s.outposts[8]);
    mark('old way (Orichalcum age)', s.projects.includes('oldWay'));
  }
  const end = `seed ${seed} at hour ${H(s)}: Mining ${level(s, 'mining')} Smithing ${level(s, 'smithing')} Woodcutting ${level(s, 'woodcutting')} Construction ${level(s, 'construction')} · crowns ${Math.round(s.crowns)} · outposts ${Object.keys(s.outposts).join(',')} · projects ${s.projects.slice(-4).join(',')}`;
  return { seed, times, end };
}

it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LATE_SIM)('the Mithril and Adamantine ages land at a sensible pace', () => {
  const seeds = ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.LATE_SEEDS ?? '11,22,33').split(',').map(Number);
  const results = seeds.map((seed) => playLate(seed));
  const keys = [...new Set(results.flatMap((r) => Object.keys(r.times)))];
  console.log(`\nLate game, hours of play (starting at hour 220, just after the high pass)\n${keys.map((k) => `${k.padEnd(28)} ${results.map((r) => String(r.times[k] ?? '—').padStart(7)).join('')}`).join('\n')}\n\n${results.map((r) => r.end).join('\n')}`);
  for (const r of results) expect(r.times['ash road (Adamantine age)']).toBeDefined();
}, 600_000);
