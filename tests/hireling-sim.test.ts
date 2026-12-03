// Hireling simulation: a scripted player plays the real rules (commissions, Inn, hiring, wages) and we record when
// each hireling slot's gates are met. Run: npx vitest run tests/hireling-sim.test.ts
import { expect, it } from 'vitest';
import {
  agilityLevel, build, buyBed, canAfford, chainLock, craftPack, craftRing, wearRing, cookLock, cookShort, craftFishTool, craftTool, dishById, have, itemCap, leadershipLevel, level,
  nodeById, recipeById, recipeLock, recipeShort, setBedCrop, setJob, upgradeStorehouse,
} from '../src/core/engine';
import { DISHES, ItemId, METALS, TOOL_HANDLE_PLANKS, TOOL_WOOD, PROJECTS, ProjectId, RECIPES, bedCost, innCost, maxBeds, roadCost, storehouseCost } from '../src/core/data';
import { SLOTS, assign, hire, slotGates } from '../src/core/hirelings';
import { GameState, newGame } from '../src/core/state';
import { combatLevel, equip, fightJob, fightLock, strengthLevel } from '../src/core/combat';
import { ENEMIES } from '../src/core/data';
import { currentQuest } from '../src/core/journal';
import { discovered, discoveryArea, expedition, exploreLock, foraging, rationFor } from '../src/core/explore';
import { advance, buildProject, buildRoad, deliver, displayTrophy, roadLock, toggleSell, upgradeInn } from '../src/core/town';
import { OUTPOSTS, buildOutpost } from '../src/core/outposts';

const STEP = 30;
/** Food runs start farming in the Iron age when true; otherwise once the Steel trial is done. */
let FOOD_EARLY = false;
/** All runs make packs and a Hauler's Ring once the Steel trial is done (Crafting at the Bench). */
let PACKS_ON = true;
/** Food runs put hireling 2 on the Kitchen hand chain (once Leadership 10 and the Kitchen allow) instead of doing it yourself. */
let FOOD_BY_HIRELING = false;
/** Brute-force Cobalt: skip Crafting 30 and forge Cobalt gear with 3 rough sapphires a piece. */
let ROUGH_ONLY = false;
/** Train Crafting to 30 in the Steel age (alongside the Pack Frame) instead of after Titanium. */
let CRAFT_EARLY = false;
const kitchenHandOn = (s: GameState) => FOOD_BY_HIRELING && s.hirelings.length >= 2 && !!s.buildings.kitchen && !chainLock(s, 'kitchen');
const H = (s: GameState) => +(s.time / 3600).toFixed(1);
const SKILLS_AT = (s: GameState) => (Object.keys(s.xp) as (keyof GameState['xp'])[]).filter((k) => level(s, k) >= 50).join('/') || 'none';

function settle(s: GameState) { setJob(s, null); let g = 0; while (s.job && g++ < 100) advance(s, 5); }

/** Explore an area until `until` is true, it runs out of things to find, or maxS passes. */
function explore(s: GameState, area: number, until: () => boolean, maxS = 3600) {
  // Expeditions outside the valley take food: forage berries in Kettle Hollow first if the Storehouse has none.
  if (expedition(s, area) && !rationFor(s)) forageBerries(s, 40);
  if (exploreLock(s, area) || foraging(s, area)) return; // nothing to find: don't forage by accident
  setJob(s, { kind: 'explore', area, t: 0 });
  let t = 0;
  while (s.job && !until() && t < maxS) { advance(s, STEP); t += STEP; }
  settle(s);
}
/** Forage Kettle Hollow until there are `n` wild berries (expedition rations for a player who doesn't cook). */
function forageBerries(s: GameState, n: number) {
  if (exploreLock(s, 1)) return;
  setJob(s, { kind: 'explore', area: 1, t: 0 }); // finishes any finds first, then forages
  let t = 0;
  while (have(s, 'berries') < n && t < 3 * 3600) {
    if (!s.job) setJob(s, { kind: 'explore', area: 1, t: 0 }); // stops once after the last find
    advance(s, STEP); t += STEP;
  }
  settle(s);
}
/** Find a spot before using it (a node, a hunting ground, or a crossing). */
const ensureFound = (s: GameState, id: string) => { if (!discovered(s, id)) explore(s, discoveryArea(id), () => discovered(s, id)); };

function gatherTo(s: GameState, node: string, target: number, maxS = 3600) {
  ensureFound(s, node);
  const item = nodeById(node).item as ItemId;
  const goal = Math.min(target, (itemCap(s, item) ?? Infinity) - 15);
  if (have(s, item) >= goal) return;
  setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
  let t = 0;
  while (have(s, item) < goal && s.job && t < maxS) { advance(s, STEP); t += STEP; }
  settle(s);
}

/** Run a recipe until `until` is true, it stops, or maxS passes. */
function craft(s: GameState, recipe: string, until: () => boolean, maxS = 3600) {
  if (recipeLock(s, recipeById(recipe)) || recipeShort(s, recipeById(recipe))) return;
  setJob(s, { kind: 'craft', recipe, t: 0 });
  let t = 0;
  while (s.job && !until() && t < maxS) { advance(s, STEP); t += STEP; }
  settle(s);
}

const producer = (item: ItemId) => RECIPES.find((r) => (r.outputs[item] ?? 0) > 0);

/** Make what the board asks for when it's quick, then deliver. */
function workTheBoard(s: GameState) {
  for (const c of [...s.board.list]) {
    if (c.bounty || c.special) continue; // the bot doesn't hunt bounties or chase special orders
    const r = producer(c.item);
    if (have(s, c.item) < c.qty && r) craft(s, r.id, () => have(s, c.item) >= c.qty, 2400);
    else if (have(s, c.item) < c.qty && DISHES.some((d) => d.id === c.item)) cook(s, c.item, () => have(s, c.item) >= c.qty, 2400);
    if (have(s, c.item) >= c.qty) deliver(s, c.id);
  }
}

/** Top up an item to `n` by making it (parts from bars, bricks, planks, firebricks). Bars come from each age's smelting. */
function stockUp(s: GameState, item: ItemId, n: number) {
  if (have(s, item) >= n) return;
  const make: Partial<Record<ItemId, () => void>> = {
    rivets: () => craft(s, 'forge-rivets', () => have(s, 'rivets') >= n || have(s, 'bronzeBar') < 1, 900),
    nails: () => craft(s, 'forge-nails', () => have(s, 'nails') >= n || have(s, 'ironBar') < 1, 900),
    hinges: () => craft(s, 'forge-hinges', () => have(s, 'hinges') >= n || have(s, 'steelBar') < 1, 900),
    gears: () => craft(s, 'forge-gears', () => have(s, 'gears') >= n || have(s, 'titaniumBar') < 1, 900),
    bearings: () => craft(s, 'forge-bearings', () => have(s, 'bearings') >= n || have(s, 'cobaltBar') < 1, 900),
    planks: () => { gatherTo(s, 'softwood', 1e9, 1200); craft(s, 'saw-softwood', () => have(s, 'planks') >= n || have(s, 'softwood') < 1, 2400); },
    hardPlanks: () => { gatherTo(s, 'hardwood', 1e9, 1800); craft(s, 'saw-hardwood', () => have(s, 'hardPlanks') >= n || have(s, 'hardwood') < 1, 2400); },
    exoticPlanks: () => { gatherTo(s, 'exotic', 1e9, 1800); craft(s, 'saw-exotic', () => have(s, 'exoticPlanks') >= n || have(s, 'exotic') < 1, 2400); },
    bricks: () => {
      gatherTo(s, 'clay', 150);
      if (have(s, 'charcoal') < 40) { gatherTo(s, 'softwood', 1e9, 900); craft(s, 'charcoal', () => have(s, 'charcoal') >= 40 || have(s, 'softwood') < 5, 900); }
      craft(s, 'bake-bricks', () => have(s, 'bricks') >= n, 1800);
    },
    firebricks: () => {
      gatherTo(s, 'clay', 150); gatherTo(s, 'titaniumOre', 40); gatherTo(s, 'coal', 60);
      craft(s, 'mix-fireclay', () => have(s, 'fireClay') >= 2 * (n - have(s, 'firebricks')) || have(s, 'clay') < 4, 1800);
      craft(s, 'fire-firebricks', () => have(s, 'firebricks') >= n || have(s, 'fireClay') < 2, 1800);
    },
    stone: () => gatherTo(s, 'stone', n),
  };
  make[item]?.();
}

/** Forge a tool: stock its handle's planks first (tools take planks since 2026-12-02), then the bars are on hand. */
function forgeTool(s: GameState, slot: 'pickaxe' | 'axe', tier: number) {
  const wood = TOOL_WOOD[METALS[tier - 1].id];
  if (have(s, wood) < TOOL_HANDLE_PLANKS) stockUp(s, wood, TOOL_HANDLE_PLANKS);
  return craftTool(s, slot, tier);
}

/** The age project that opens the age after `metal`, once its bars are in hand: stock the rest, then build it. */
const AGE: Record<string, ProjectId> = { bronze: 'smithy', iron: 'blastFurnace', steel: 'bridge', titanium: 'ferry', cobalt: 'highPass' };
function buildAge(s: GameState, metal: keyof typeof AGE) {
  if (s.trials.includes(metal)) return;
  const id = AGE[metal];
  const p = PROJECTS.find((x) => x.id === id)!;
  const bar = `${metal}Bar` as ItemId;
  // Outside the valley the area's outpost comes first (its project only appears once the outpost is built).
  const o = p.outpost && !s.outposts?.[p.outpost] ? OUTPOSTS.find((x) => x.area === p.outpost)! : null;
  if (have(s, bar) < (p.items[bar] ?? 0) + (o?.items[bar] ?? 0)) return; // smelt more first
  if (id === 'bridge') ensureFound(s, 'crossing');
  if (id === 'ferry') ensureFound(s, 'island');
  if (o) {
    if (s.crowns < o.crowns) return;
    for (const [k, v] of Object.entries(o.items) as [ItemId, number][]) if (k !== bar) stockUp(s, k, v);
    buildOutpost(s, o.area);
    if (!s.outposts?.[o.area]) return;
  }
  for (const [k, v] of Object.entries(p.items) as [ItemId, number][]) if (k !== bar) stockUp(s, k, v);
  buildProject(s, id);
}

function forgeSet(s: GameState, metal: 'bronze' | 'iron' | 'steel' | 'titanium' | 'cobalt') {
  for (const p of ['Weapon', 'Body', 'Shield', 'Helm']) {
    const item = `${metal}${p}` as ItemId;
    if (have(s, item) >= 1) continue; // keep one of each in stock
    const cut = `gear-${metal}-${p.toLowerCase()}`;
    // Cobalt: the cutting path waits for cut sapphires; the brute-force path uses three rough ones (soft gate).
    if (metal === 'cobalt' && ROUGH_ONLY) craft(s, `${cut}-rough`, () => have(s, item) >= 1, 600);
    else craft(s, cut, () => have(s, item) >= 1, 600);
  }
}

/** Tend the farm until there's nothing to do (or maxS passes). */
function tendFarm(s: GameState, maxS = 1800) {
  if (!s.buildings.plot) return;
  setJob(s, { kind: 'farm', t: 0 });
  let t = 0;
  while (s.job && t < maxS) { advance(s, STEP); t += STEP; }
  settle(s);
}

/** Seconds spent cooking and fighting in the current run (combat runs report the split). */
let COOK_S = 0, FIGHT_S = 0;

function cook(s: GameState, dish: ItemId, until: () => boolean, maxS = 1800) {
  const d = dishById(dish);
  if (cookLock(s, d) || cookShort(s, d)) return;
  setJob(s, { kind: 'cook', dish, t: 0 });
  let t = 0;
  while (s.job && !until() && t < maxS) { advance(s, STEP); t += STEP; }
  COOK_S += t;
  settle(s);
}

/** Combat runs: wear the best gear you can, train your lowest combat stat in the highest area within reach. */
function fight(s: GameState, maxS = 1800) {
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) {
    for (const m of ['titanium', 'steel', 'iron', 'bronze'] as const) if (equip(s, slot, m) === null) break;
  }
  const a = level(s, 'attack'), d = level(s, 'defence'), st = strengthLevel(s);
  s.style = a <= d && a <= st ? 'accurate' : d <= st ? 'defensive' : 'aggressive';
  const want = [...ENEMIES].reverse().find((e) => e.level <= combatLevel(s) + 4 && (!e.project || s.projects.includes(e.project)));
  if (want && !discovered(s, `enemy:${want.area}`)) ensureFound(s, `enemy:${want.area}`);
  const area = [...ENEMIES].reverse().find((e) => !fightLock(s, e.area) && e.level <= combatLevel(s) + 4)?.area ?? 1;
  if (fightLock(s, area)) return;
  setJob(s, fightJob(area));
  let t = 0;
  while (s.job && t < maxS) { advance(s, STEP); t += STEP; }
  FIGHT_S += t;
  settle(s);
}

interface Result { seed: number; trader: boolean; food: boolean; times: Record<string, number>; end: string; state: GameState }

function play(seed: number, trader = false, maxHours = 200, food = false, combat = false, from?: GameState): Result {
  const s = from ?? newGame(0);
  COOK_S = 0; FIGHT_S = 0;
  s.seed = seed;
  const times: Record<string, number> = {};
  const mark = (k: string, cond: boolean) => { if (cond && times[k] === undefined) times[k] = H(s); };
  const marks = () => {
    mark('Board open', s.board.unlocked);
    mark('First Deal', s.achievements.includes('firstDeal'));
    mark('Leadership 2', leadershipLevel(s) >= 2);
    mark('Inn 1', s.inn >= 1);
    mark('Slot 1 gates (no fee)', slotGates(s, 0).every((g) => g.met));
    mark('Hired #1', s.hirelings.length >= 1);
    mark('Bronze trial', s.trials.includes('bronze'));
    mark('Iron trial', s.trials.includes('iron'));
    mark('Inn 3', s.inn >= 3);
    mark('Leadership 12', leadershipLevel(s) >= 12);
    mark('Slot 2 gates (no fee)', slotGates(s, 1).every((g) => g.met));
    mark('Hired #2', s.hirelings.length >= 2);
    mark('Regular Supplier', s.achievements.includes('regularSupplier'));
    mark('Mining 20', level(s, 'mining') >= 20);
    mark('Smithing 20', level(s, 'smithing') >= 20);
    mark('Steel pickaxe', s.tools.pickaxe.tier >= 3);
    mark('Steel trial', s.trials.includes('steel'));
    mark('Market Hall', s.projects.includes('marketHall'));
    mark('Woodcutting 20', level(s, 'woodcutting') >= 20);
    mark('Construction 15', level(s, 'construction') >= 15);
    mark('River Bridge', s.projects.includes('bridge'));
    mark('Mining 30', level(s, 'mining') >= 30);
    mark('Smithing 30', level(s, 'smithing') >= 30);
    mark('Titanium pickaxe', s.tools.pickaxe.tier >= 4);
    mark('Titanium trial', s.trials.includes('titanium'));
    mark('Construction 20', level(s, 'construction') >= 20);
    mark('Bunkhouse', s.projects.includes('bunkhouse'));
    mark('Leadership 30', leadershipLevel(s) >= 30);
    mark('Slot 3 gates (no fee)', slotGates(s, 2).every((g) => g.met));
    mark('Hired #3', s.hirelings.length >= 3);
    mark('Trophy Hall', s.projects.includes('trophyHall'));
    mark('Plot', !!s.buildings.plot);
    mark('Farming 10', level(s, 'farming') >= 10);
    mark('Dock', !!s.buildings.dock);
    mark('Kitchen', !!s.buildings.kitchen);
    mark('First meal', (s.stats.meals ?? 0) > 0);
    mark('Cooking 20', level(s, 'cooking') >= 20);
    mark('Bench', !!s.buildings.bench);
    mark('Backpack', ['backpack', 'packFrame'].includes(s.packId));
    mark('Pack Frame', s.packId === 'packFrame');
    mark('Mining 40', level(s, 'mining') >= 40);
    mark('Smithing 40', level(s, 'smithing') >= 40);
    mark('Crafting 30', level(s, 'crafting') >= 30);
    mark('Cobalt pickaxe', s.tools.pickaxe.tier >= 5);
    mark('Cobalt trial', s.trials.includes('cobalt'));
    mark('Roads 5', s.roads >= 5);
    mark('Roads 15', s.roads >= 15);
    mark('Found the crossing', discovered(s, 'crossing'));
    mark('Found the island', discovered(s, 'island'));
    mark('Ferry', s.projects.includes('ferry'));
    mark('Journeyman (5 skills at 50)', s.achievements.includes('journeyman'));
    mark('Woodcutting 45', level(s, 'woodcutting') >= 45);
    mark('Bunkhouse extension', s.projects.includes('bunkhouse2'));
    mark('Slot 4 gates (no fee)', slotGates(s, 3).every((g) => g.met));
    mark('Hired #4', s.hirelings.length >= 4);
    mark('Leadership 50', leadershipLevel(s) >= 50);
    mark('Training Yard', s.projects.includes('yard'));
    mark('Attack 10', level(s, 'attack') >= 10);
    mark('Attack 20', level(s, 'attack') >= 20);
    mark('Defence 20', level(s, 'defence') >= 20);
    mark('Combat level 25', combatLevel(s) >= 25);
    mark('Combat level 35', combatLevel(s) >= 35);
  };

  gatherTo(s, 'stone', 30); gatherTo(s, 'clay', 20); gatherTo(s, 'softwood', 20);
  build(s, 'furnace');
  gatherTo(s, 'stone', 20); gatherTo(s, 'softwood', 30);
  build(s, 'sawpit');

  let nextDay = 4 * 3600;
  while (s.time < maxHours * 3600) {
    // Combat runs play 4 hours a day: the farm keeps growing through the other 20 (crops grow in real time).
    if (combat && s.time >= nextDay) { s.farmTime += 20 * 3600; nextDay += 4 * 3600; }
    // Basics, storage and planks.
    gatherTo(s, 'stone', 150); gatherTo(s, 'softwood', 180);
    const needC = s.hirelings.length >= 1 ? innCost(s.inn).construction : 1;
    craft(s, 'saw-softwood', () => have(s, 'planks') >= 80 && level(s, 'construction') >= needC, 2400);
    for (const p of ['ore', 'timber'] as const) if (canAfford(s, storehouseCost(p, s.storehouse[p])) && s.storehouse[p] < 8) upgradeStorehouse(s, p);

    // Bronze: ore, plus logs burned into charcoal for fuel.
    gatherTo(s, 'bronzeOre', 1e9); gatherTo(s, 'softwood', 1e9);
    craft(s, 'charcoal', () => have(s, 'softwood') < 5, 3600);
    craft(s, 'smelt-bronze', () => false, 3600);
    if (!s.buildings.anvil) build(s, 'anvil');
    if (s.buildings.anvil) {
      if (s.tools.pickaxe.tier < 1) forgeTool(s, 'pickaxe', 1);
      if (s.tools.axe.tier < 1) forgeTool(s, 'axe', 1);
      if (have(s, 'bronzeWeapon') < 1 && !s.trials.includes('bronze')) craft(s, 'gear-bronze-weapon', () => have(s, 'bronzeWeapon') >= 1, 600); // the quest's sword
      if (level(s, 'smithing') >= 8) buildAge(s, 'bronze');
      if (s.trials.includes('bronze')) forgeSet(s, 'bronze');
    }

    workTheBoard(s); // a real player glances at the board between jobs; the loop gets long once more ages open
    if (s.applicant) hire(s);
    // Iron once it's open: ore, bars, nails, pickaxe, set.
    if (s.trials.includes('bronze') && level(s, 'smithing') >= 10 && level(s, 'mining') >= 10) {
      gatherTo(s, 'ironOre', 1e9, 2400);
      if (have(s, 'charcoal') < 100) { gatherTo(s, 'softwood', 1e9, 1800); craft(s, 'charcoal', () => have(s, 'softwood') < 5, 1800); }
      craft(s, 'smelt-iron', () => false, 2400);
      if (s.tools.pickaxe.tier < 2) forgeTool(s, 'pickaxe', 2);
      if (have(s, 'nails') < 30) craft(s, 'forge-nails', () => have(s, 'nails') >= 30, 600);
      if (level(s, 'smithing') >= 18) buildAge(s, 'iron');
      if (s.trials.includes('iron')) forgeSet(s, 'iron');
    }

    workTheBoard(s);
    if (s.applicant) hire(s);
    // Steel once it's open: iron ore and coal (coal at x4 with an Iron pickaxe until the Steel one), bars, pickaxe, set.
    const steelOpen = s.trials.includes('iron') && level(s, 'smithing') >= 20 && level(s, 'mining') >= 20;
    if (steelOpen) {
      gatherTo(s, 'deepIron', 1e9, 1800);
      gatherTo(s, 'coal', 1e9, 2400);
      craft(s, 'smelt-steel', () => false, 3600);
      if (s.tools.pickaxe.tier < 3) forgeTool(s, 'pickaxe', 3);
      if (level(s, 'smithing') >= 28 && level(s, 'construction') >= 15) buildAge(s, 'steel');
      if (s.tools.pickaxe.tier >= 3 && s.trials.includes('steel')) forgeSet(s, 'steel');
      // Keep Steel going: spare bars become swords for the board and Smithing XP, which keeps coal and iron in demand.
      while (have(s, 'steelBar') >= 60 && s.trials.includes('steel')) craft(s, 'gear-steel-weapon', () => false, 12 * 1.44 * 10);
    }

    // Woodcutting and Construction for the projects: better axes, Woodcutting 20 for hardwood, Construction 15/20.
    if (s.trials.includes('iron')) {
      if (s.tools.axe.tier < 2) forgeTool(s, 'axe', 2);
      if (s.tools.axe.tier < 3) forgeTool(s, 'axe', 3);
      if (level(s, 'woodcutting') < 20) {
        gatherTo(s, 'softwood', 1e9, 2400);
        craft(s, 'saw-softwood', () => have(s, 'softwood') < 30, 3600); // spare logs become planks and Construction XP
      } else gatherTo(s, 'hardwood', 1e9, 1800);
      const wantC = s.trials.includes('titanium') ? 30 : s.projects.includes('bridge') ? 20 : 15; // 30 for the high pass
      if (level(s, 'construction') < wantC) {
        gatherTo(s, 'softwood', 1e9, 1800); // logs for the saw, not the kiln
        craft(s, 'saw-softwood', () => level(s, 'construction') >= wantC || have(s, 'softwood') < 1, 3600);
      }
      if (have(s, 'hardPlanks') < 100) craft(s, 'saw-hardwood', () => have(s, 'hardPlanks') >= 100, 1800);
      if (have(s, 'bricks') < 60) {
        gatherTo(s, 'clay', 150);
        if (have(s, 'charcoal') < 30) craft(s, 'charcoal', () => have(s, 'charcoal') >= 30, 600);
        craft(s, 'bake-bricks', () => have(s, 'bricks') >= 60, 1200);
      }
      if (have(s, 'hinges') < 60) craft(s, 'forge-hinges', () => have(s, 'hinges') >= 60, 600);
      if (have(s, 'nails') < 90) craft(s, 'forge-nails', () => have(s, 'nails') >= 90, 600);
    }

    // Titanium once the bridge is up: ore (x4 with Steel), bars, pickaxe, gears, set, then fire clay and firebricks.
    if (s.trials.includes('steel') && s.projects.includes('bridge') && level(s, 'mining') >= 30 && level(s, 'smithing') >= 30) {
      gatherTo(s, 'titaniumOre', 1e9, 2400);
      if (have(s, 'firebricks') < 30 && !s.projects.includes('bunkhouse')) {
        gatherTo(s, 'clay', 150); // fire clay needs titanium ore, so make it before smelting
        gatherTo(s, 'coal', 40); // each firebrick burns a coal; without this the bricks can stall a few short
        craft(s, 'mix-fireclay', () => have(s, 'fireClay') >= 60, 1800);
        craft(s, 'fire-firebricks', () => have(s, 'firebricks') >= 30, 1800);
      }
      craft(s, 'smelt-titanium', () => false, 3600);
      if (s.tools.pickaxe.tier < 4) forgeTool(s, 'pickaxe', 4);
      if (s.tools.pickaxe.tier >= 4 && level(s, 'smithing') >= 38 && level(s, 'construction') >= 20) buildAge(s, 'titanium');
      if (s.tools.pickaxe.tier >= 4 && s.trials.includes('titanium')) forgeSet(s, 'titanium');
    }

    // Cobalt once it's open: ore and coal in the deep caves, bars, a Cobalt pickaxe, bearings, then the set
    // (each piece takes a cut sapphire, so Crafting goes to 30 after the Titanium trial).
    if (s.trials.includes('titanium') && level(s, 'mining') >= 40 && level(s, 'smithing') >= 40) {
      gatherTo(s, 'cobaltOre', 1e9, 2400);
      gatherTo(s, 'coal', 1e9, 1800);
      craft(s, 'smelt-cobalt', () => false, 3600);
      if (s.tools.pickaxe.tier < 5) forgeTool(s, 'pickaxe', 5);
      if (have(s, 'bearings') < 40 && have(s, 'cobaltBar') >= 2) craft(s, 'forge-bearings', () => have(s, 'bearings') >= 40, 600);
      if (s.tools.pickaxe.tier >= 5) {
        if (s.tools.axe.tier < 5) forgeTool(s, 'axe', 5);
        if (level(s, 'smithing') >= 45 && level(s, 'construction') >= 30) buildAge(s, 'cobalt');
        if (s.trials.includes('cobalt')) { // the set once the pass is done: bars go to the high pass first
          if (!ROUGH_ONLY && have(s, 'cutSapphire') < 4) craft(s, 'cut-sapphire', () => have(s, 'cutSapphire') >= 4 || have(s, 'sapphire') < 1, 900);
          forgeSet(s, 'cobalt');
        }
      }
    } else if (s.trials.includes('titanium')) {
      // Until Mining and Smithing reach 40: keep working titanium (tier-4 XP).
      gatherTo(s, 'titaniumOre', 1e9, 2400);
      gatherTo(s, 'coal', 1e9, 1200);
      craft(s, 'smelt-titanium', () => false, 2400);
    }
    // After Cobalt: a Cobalt axe, teak (Woodcutting 45) sawn into planks for the Bunkhouse extension (hireling slot 4).
    if (s.trials.includes('cobalt')) {
      if (s.tools.axe.tier < 5) forgeTool(s, 'axe', 5);
      if (level(s, 'woodcutting') < 45) gatherTo(s, 'hardwood', 1e9, 1800);
      else if (!s.projects.includes('bunkhouse2')) {
        gatherTo(s, 'exotic', 1e9, 1800);
        craft(s, 'saw-exotic', () => have(s, 'exoticPlanks') >= 30 || have(s, 'exotic') < 1, 1800);
      }
      if (have(s, 'bearings') < 30 && have(s, 'cobaltBar') >= 1) craft(s, 'forge-bearings', () => have(s, 'bearings') >= 30, 600);
      buildProject(s, 'bunkhouse2');
    }
    // Roads: spend spare crowns on paving (keep a reserve for wages).
    const reserve = s.trials.includes('cobalt') ? 1500 : 9500; // save for the high pass before paving
    for (let g = 0; g < 25 && !roadLock(s) && s.crowns > roadCost(s.roads).crowns + reserve; g++) {
      if (have(s, 'bearings') < roadCost(s.roads).items.bearings!) {
        if (have(s, 'cobaltBar') >= 1) craft(s, 'forge-bearings', () => have(s, 'bearings') >= 40, 300); else break;
      }
      if (buildRoad(s) !== null) break;
    }

    // Food (food runs only): farm potatoes and flax, spin cord, build the Dock and a net, fish shrimp, then cook.
    if (food && (s.trials.includes('steel') || FOOD_EARLY)) {
      if (!s.buildings.plot && level(s, 'smithing') >= 10 && have(s, 'nails') < 60) craft(s, 'forge-nails', () => have(s, 'nails') >= 60, 600);
      if (!s.buildings.plot) build(s, 'plot');
      if (s.buildings.plot) {
        // Grow and catch only what the kitchen needs: about a day's meals per hireling, plus cord for the Dock and net.
        const want = 20 + 10 * s.hirelings.length;
        const needCord = !s.buildings.dock || !s.fishTools.includes('net');
        // From Farming 15, half the beds grow wheat so the kitchen can alternate two dishes (variety bonus).
        const wheat = level(s, 'farming') >= 15;
        s.beds.forEach((b, i) => setBedCrop(s, i, i === 0 && needCord ? 'flax' : wheat && i % 2 === 1 ? 'wheat' : 'potato'));
        if (s.beds.length < 4) buyBed(s);
        const cookHand = kitchenHandOn(s);
        if (!cookHand && (needCord || have(s, 'potato') < want || (wheat && have(s, 'wheat') < want))) tendFarm(s, 900);
        if (needCord && !s.buildings.bench) build(s, 'bench'); // cord is spun at the Bench (Crafting)
        if (needCord && have(s, 'cord') < 30) craft(s, 'bench-cord', () => have(s, 'cord') >= 30 || have(s, 'flax') < 1, 900);
        if (!s.buildings.dock) build(s, 'dock');
        if (s.buildings.dock && !s.fishTools.includes('net')) craftFishTool(s, 'net');
        if (!cookHand && s.fishTools.includes('net') && have(s, 'shrimp') < want) gatherTo(s, 'shrimp', 2 * want, 900);
        if (!s.buildings.kitchen) build(s, 'kitchen');
        // Shrimp hash needs Cooking 5: grill shrimp until then (the Kitchen grills too).
        if (s.buildings.kitchen && level(s, 'cooking') < 5) cook(s, 'grilledShrimp', () => level(s, 'cooking') >= 5 || have(s, 'shrimp') < 1, 1800);
        if (!cookHand && s.buildings.kitchen && have(s, 'shrimpHash') < want / 4) cook(s, 'shrimpHash', () => have(s, 'shrimpHash') >= want / 2, 900);
        if (!cookHand && s.buildings.kitchen && wheat && have(s, 'shrimpDumplings') < want / 4) cook(s, 'shrimpDumplings', () => have(s, 'shrimpDumplings') >= want / 2, 900);
      }
    }

    // Crafting (after the Steel trial): flax for cord, the Bench, silver jewelry to train Crafting, then packs and a ring.
    if (PACKS_ON && s.trials.includes('iron')) {
      if (!s.buildings.plot && have(s, 'nails') < 60) craft(s, 'forge-nails', () => have(s, 'nails') >= 60, 600);
      if (!s.buildings.plot) build(s, 'plot');
      const packsDone = s.packId === 'packFrame';
      const cordNeed = packsDone ? 0 : 70;
      if (s.buildings.plot && have(s, 'cord') < cordNeed) {
        if (!food) s.beds.forEach((b, i) => setBedCrop(s, i, 'flax'));
        else setBedCrop(s, 0, 'flax');
        tendFarm(s, 600);
        if (!s.buildings.bench) build(s, 'bench');
        craft(s, 'bench-cord', () => have(s, 'cord') >= cordNeed || have(s, 'flax') < 1, 600);
      }
      if (!s.buildings.bench) build(s, 'bench');
      if (s.buildings.bench) {
        const craftGoal = (s.trials.includes('titanium') || (CRAFT_EARLY && s.trials.includes('steel'))) && !ROUGH_ONLY ? 30 : s.trials.includes('steel') ? 20 : 10; // Backpack, Pack Frame, then sapphire cutting for Cobalt gear
        if (level(s, 'crafting') < craftGoal || (!s.rings.hauler && level(s, 'crafting') >= 14)) {
          gatherTo(s, 'silverOre', 1e9, 2400);
          if (have(s, 'charcoal') < 20) { gatherTo(s, 'softwood', 1e9, 900); craft(s, 'charcoal', () => have(s, 'softwood') < 5, 600); }
          craft(s, 'smelt-silver', () => false, 900);
          if (!s.rings.hauler && have(s, 'silverBar') >= 2 && level(s, 'crafting') >= 14) { craftRing(s, 'hauler'); wearRing(s, 'hauler'); }
          if (level(s, 'crafting') < craftGoal) craft(s, 'silver-jewelry', () => level(s, 'crafting') >= craftGoal, 3600);
        }
        for (const p of ['satchel', 'backpack', 'packFrame']) craftPack(s, p);
      }
    }

    // Combat (combat runs, after the Titanium trial): the Training Yard, then about half an hour of fighting a loop,
    // with food cooked to keep about 60 dishes in stock.
    if (combat && food && s.trials.includes('titanium') && s.buildings.kitchen) {
      // A fighter needs far more dishes than the crew: dig every bed the Plot allows (more potatoes and wheat).
      for (let g = 0; g < 12 && s.beds.length < maxBeds(level(s, 'farming')); g++) {
        if (!canAfford(s, bedCost(s.beds.length))) craft(s, 'forge-nails', () => have(s, 'nails') >= 60, 600);
        if (buyBed(s) !== null) break;
      }
      if (!s.projects.includes('yard')) {
        if (level(s, 'cooking') < 5) {
          tendFarm(s, 900);
          gatherTo(s, 'shrimp', 200, 1800);
          if (have(s, 'softwood') < 60) gatherTo(s, 'softwood', 120, 900); // every cook burns a log
          cook(s, 'shrimpHash', () => level(s, 'cooking') >= 5, 3600);
        }
        if (have(s, 'hardPlanks') < 30) craft(s, 'saw-hardwood', () => have(s, 'hardPlanks') >= 30, 900);
        if (have(s, 'firebricks') < 20) { gatherTo(s, 'clay', 150); craft(s, 'mix-fireclay', () => have(s, 'fireClay') >= 40, 900); craft(s, 'fire-firebricks', () => have(s, 'firebricks') >= 20, 900); }
        buildProject(s, 'yard');
      }
      if (s.projects.includes('yard')) {
        const dishes = () => have(s, 'shrimpHash') + have(s, 'shrimpDumplings');
        tendFarm(s, 900);
        if (dishes() < 60) {
          gatherTo(s, 'shrimp', 150, 1200);
          cook(s, level(s, 'cooking') >= 15 && have(s, 'wheat') >= 1 ? 'shrimpDumplings' : 'shrimpHash', () => dishes() >= 90, 1800);
        }
        fight(s, 1800);
      }
    }

    // The Foreman's Office at Leadership 10: make jobs and the Kitchen hand.
    if (leadershipLevel(s) >= 10 && !s.projects.includes('foreman') && s.crowns >= 1200) {
      for (const [k, v] of [['planks', 60], ['bricks', 40], ['rivets', 40]] as [ItemId, number][]) stockUp(s, k, v);
      buildProject(s, 'foreman');
    }
    // Town projects, in the order they matter.
    if (s.hirelings.length >= 2) {
      if (s.trials.includes('steel')) buildProject(s, 'bunkhouse'); // lodging for hireling 3, in the Titanium age
      if (s.projects.includes('bunkhouse') || s.projects.includes('bridge')) buildProject(s, 'marketHall');
      // Trophies once the ferry is up (2026-12-02): slot 3 now opens before it, and trophies would eat the ferry's crowns.
      if (s.projects.includes('bunkhouse') && s.hirelings.length >= 3 && s.trials.includes('titanium')) {
        buildProject(s, 'trophyHall');
        for (const m of ['bronze', 'iron', 'steel', 'titanium', 'cobalt']) displayTrophy(s, m);
      }
    }

    // Town: board, Inn, hiring.
    if (s.inn < 1 && s.board.unlocked) { if (have(s, 'planks') < 25) { gatherTo(s, 'softwood', 40); craft(s, 'saw-softwood', () => have(s, 'planks') >= 25, 1200); } upgradeInn(s); } // the Inn first: charcoal and other builds eat its planks
    workTheBoard(s);
    if (s.inn < 1) upgradeInn(s);
    else if (s.hirelings.length >= 1 && s.inn < 3 && s.crowns >= innCost(s.inn).crowns + 50) upgradeInn(s);
    if (s.applicant) hire(s);
    if (trader && s.achievements.includes('regularSupplier') && s.made.some((k) => /(Weapon|Body|Shield|Helm)$/.test(k) && !s.sellList.includes(k))) {
      s.sellList = [];
      for (const k of s.made) if (/(Weapon|Body|Shield|Helm)$/.test(k)) toggleSell(s, k); // spare gear only
    }
    const kitchenHand = food && kitchenHandOn(s);
    s.hirelings.forEach((h, i) => {
      if (kitchenHand && i === 1) {
        if (h.job?.kind !== 'chain') assign(s, h.id, 'chain:kitchen'); // the Kitchen hand runs the whole food chain
        return;
      }
      const steelOpenH = s.trials.includes('iron') && level(s, 'mining') >= 20;
      // Early hirelings chop logs for charcoal or mine ore; from Steel, coal and iron ore.
      let want = i % 2 === 0 ? (have(s, 'softwood') < have(s, 'bronzeOre') ? 'gather:softwood' : 'gather:bronzeOre') : 'gather:ironOre';
      if (steelOpenH) want = i % 2 === 0 ? 'gather:coal' : 'gather:deepIron';
      if (i === 2) want = s.trials.includes('titanium') && level(s, 'mining') >= 40 ? 'gather:cobaltOre' : s.projects.includes('bridge') && level(s, 'mining') >= 30 ? 'gather:titaniumOre' : 'gather:coal';
      if (trader && i === 1 && s.achievements.includes('regularSupplier')) want = 'trade';
      // A hireling resting at a full pool: move them to the first gathering job whose pool has room (as a player would on seeing the hint).
      const room = (node: string) => { const it = nodeById(node).item; const cap = itemCap(s, it); return cap === null || have(s, it) < cap - 20; };
      if (want.startsWith('gather:') && (!room(want.replace('gather:', '')) || (h.job?.kind === 'gather' && h.job.resting))) {
        const alt = ['cobaltOre', 'titaniumOre', 'coal', 'deepIron', 'ironOre', 'hardwood', 'softwood', 'bronzeOre'].find((n) => room(n) && assign(s, h.id, `gather:${n}`) === null);
        if (alt) want = `gather:${alt}`;
      }
      const cur = h.job ? (h.job.kind === 'gather' ? `gather:${h.job.node}` : h.job.kind) : '';
      if (cur !== want && assign(s, h.id, want) !== null && cur === '') assign(s, h.id, 'gather:softwood');
    });
    marks();
  }
  marks();
  if ((globalThis as any).QDBG) { const q = currentQuest(s); console.log('QDBG', seed, q?.name, q?.steps.map((st) => st.label + ' ' + st.progress(s).join('/')).join(' | ')); }
  const spent = PROJECTS.filter((p) => s.projects.includes(p.id)).reduce((a, p) => a + p.crowns, 0) + 1000 * s.trophies.length;
  const foodNote = food ? ` · Farming ${level(s, 'farming')} Fishing ${level(s, 'fishing')} Cooking ${level(s, 'cooking')} · ${s.stats.meals ?? 0} meals saved ${Math.round(s.stats.mealSavings ?? 0)} crowns` : '';
  const end = `${trader ? 'Trader ' : food ? 'Food   ' : '       '}${H(s)} h${foodNote} · Strength ${strengthLevel(s)} · Agility ${agilityLevel(s)} (${s.stats.shortcuts ?? 0} shortcuts in ${s.stats.trips} trips) · lost to full storehouses ${Math.round(s.lostToCap)} · Construction ${level(s, 'construction')} Crafting ${level(s, 'crafting')} · spent ${spent} on projects · Mining ${level(s, 'mining')} Smithing ${level(s, 'smithing')} · roads ${s.roads} · lost by pool ${JSON.stringify(Object.fromEntries(Object.entries(s.stats.lostByPool ?? {}).map(([k, v]) => [k, Math.round(v as number)])))} · storehouse ${JSON.stringify(s.storehouse)} · skills at 50: ${SKILLS_AT(s)} · Leadership ${leadershipLevel(s)} · ${Math.floor(s.crowns)} crowns · earned ${Math.round(s.stats.crownsEarned + (s.stats.traderCrowns ?? 0))} (stall ${Math.round(s.stats.traderCrowns ?? 0)}) from ${s.stats.commissions} commissions · Inn ${s.inn} · Construction ${level(s, 'construction')}`;
  const combatNote = combat ? `
        combat: Attack ${level(s, 'attack')} Defence ${level(s, 'defence')} Strength ${strengthLevel(s)} (combat level ${combatLevel(s)}) · ${s.stats.kills ?? 0} kills · ${s.stats.eaten ?? 0} eaten · ${s.stats.knockouts ?? 0} knockouts · bosses met ${s.stats.bossesMet ?? 0}, beaten ${Object.values(s.bosses).reduce((a, b) => a + b, 0)} · crops ${s.stats.crops} dishes ${s.stats.dishes} meals ${s.stats.meals ?? 0} beds ${s.beds.length} farmTime ${(s.farmTime / 3600).toFixed(0)} h · fought ${(FIGHT_S / 3600).toFixed(1)} h, cooked ${(COOK_S / 3600).toFixed(1)} h · drops ${['bones', 'boarHide', 'wolfFang', 'goblinEar'].map((k) => `${k} ${Math.floor(have(s, k as ItemId))}`).join(', ')}` : '';
  return { seed, trader, food, times, end: end + combatNote, state: s };
}

it('hireling slots unlock at a sensible pace, with crowns binding first', () => {
  const results = [...[11, 22, 33].map((seed) => play(seed)), play(11, true), play(22, true), play(11, false, 200, true), play(22, false, 200, true),
    play(11, false, 200, true, true), play(22, false, 200, true, true)];
  const keys = [...new Set(results.flatMap((r) => Object.keys(r.times)))];
  const rows = keys.map((k) => `${k.padEnd(24)} ${results.map((r) => String(r.times[k] ?? '—').padStart(7)).join('')}`);
  console.log(`\nHours of play at each milestone (seeds ${results.map((r) => `${r.seed}${r.trader ? 'T' : ''}${r.food ? 'F' : ''}`).join(', ')}; T = hireling 2 on Trader duty once unlocked, F = also farms, fishes and cooks; the last two columns also fight after the Titanium trial)\n${rows.join('\n')}\n\n${results.map((r) => r.end).join('\n')}`);
  for (const r of results.filter((x) => !x.food)) { // food runs spend early hours on the Plot, Dock and Kitchen
    expect(r.times['Steel trial']).toBeDefined();
    // Slot 1: the fee is the last gate to fall, and the first hire lands in the first few hours of the town.
    expect(r.times['Hired #1']).toBeDefined();
    expect(r.times['Hired #1']).toBeGreaterThanOrEqual(r.times['Slot 1 gates (no fee)']); // same 0.1 h tick allowed (bounties shift the board's dice, 2026-12-01)
    expect(r.times['Hired #1']).toBeLessThan(16);
    // Slot 2: lands after the Iron trial and Inn 3, within the first two days of play.
    expect(r.times['Hired #2']).toBeGreaterThanOrEqual(r.times['Iron trial']); // can land in the same loop
    expect(r.times['Hired #2']).toBeLessThan(60); // Iron-age Crafting (Bench, packs) costs a few hours here; review #38
  }
  expect(SLOTS.map((x) => x.fee).slice(0, 2)).toEqual([400, 1000]);
  // Steel: the River Bridge (the Steel age's project) lands within about two and a half days of play.
  for (const r of results) expect(r.times['Steel trial']).toBeLessThan(65);
  // Titanium: bridge, trial and the third hireling all arrive within about eight days of play (the third hireling
  // before the trial since 2026-12-02).
  // (Trader runs are slower here by design: that hireling sells instead of mining.)
  for (const r of results.filter((x) => !x.trader && !x.food)) {
    expect(r.times['River Bridge']).toBeDefined();
    expect(r.times['Titanium trial']).toBeDefined();
    // 135, not 125 (2026-11-30): moving cord to the Bench reshuffled the seeds by about ±10 h with the average
    // unchanged (119 h before, 120 h after), so one seed now lands at 132.
    // 150 (2026-12-02): slot 3 now opens after the river bridge, so its fee and wage come before the ferry's crowns
    // (the ferry lands about 12 h later: 109 to 144 h, was 98 to 127).
    // 160 (2026-12-03): 20-second planting changed crop prices, which reshuffled the board and the seeds by up to
    // ±17 h with the average unchanged (132 h before, 134 h after); seed 33, which doesn't farm, now lands at 154.
    expect(r.times['Titanium trial']).toBeLessThan(160);
    expect(r.times['Hired #3']).toBeDefined();
    expect(r.times['Hired #3']).toBeGreaterThanOrEqual(r.times['River Bridge']); // slot 3 opens after the river bridge (2026-12-02)
  }
  // Food runs feed their hirelings.
  for (const r of results.filter((x) => x.food)) {
    expect(r.times['Kitchen']).toBeDefined();
    expect(Number(/(\d+) meals/.exec(r.end)![1])).toBeGreaterThan(100);
  }
  // Traders sell spare gear at the stall.
  const earned = (r: Result) => Number(/earned (\d+)/.exec(r.end)![1]);
  for (const r of results.filter((x) => x.trader)) expect(Number(/stall (\d+)/.exec(r.end)![1])).toBeGreaterThan(3000);
  for (const seed of [11, 22]) {
    const base = earned(results.find((r) => r.seed === seed && !r.trader && !r.food)!);
    const withTrader = earned(results.find((r) => r.seed === seed && r.trader)!);
    // A trader turns a hireling's time into crowns instead of goods, so total income stays about level (0.85x to 1.3x).
    expect(withTrader / base).toBeGreaterThan(0.85); // trader runs reach Cobalt later, so sell less Cobalt gear
    expect(withTrader / base).toBeLessThan(1.3);
  }
}, 300_000);

// Optional: FOOD_COMPARE=1 npx vitest run tests/hireling-sim.test.ts — averages food vs no-food over 8 seeds.
it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FOOD_COMPARE)('food vs no food, averaged over 8 seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const stat = (food: boolean) => {
    const rs = seeds.map((sd) => play(sd, false, 200, food));
    const t = (k: string) => avg(rs.map((r) => r.times[k] ?? 220));
    const earned = avg(rs.map((r) => Number(/earned (\d+)/.exec(r.end)![1])));
    return `Titanium trial ${t('Titanium trial').toFixed(1)} h · Hired #3 ${t('Hired #3').toFixed(1)} h (220 = not by 200) · Hired #2 ${t('Hired #2').toFixed(1)} h · earned ${Math.round(earned)}`;
  };
  PACKS_ON = false;
  const noPacks = stat(false);
  PACKS_ON = true;
  FOOD_EARLY = true;
  const early = stat(true);
  FOOD_BY_HIRELING = true;
  const hand = stat(true);
  FOOD_BY_HIRELING = false;
  FOOD_EARLY = false;
  console.log(`\nNo food, no packs:         ${noPacks}\nNo food:                   ${stat(false)}\nFood, you do it:           ${early}\nFood, Kitchen hand chain:  ${hand}`);
}, 600_000);

// Optional: COBALT_COMPARE=1 npx vitest run tests/hireling-sim.test.ts — cut sapphires (Crafting 30) vs rough ones, 6 seeds.
it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.COBALT_COMPARE)('Cobalt: cutting sapphires vs brute force, averaged over 6 seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const stat = () => {
    const rs = seeds.map((sd) => play(sd, false, 260));
    const t = (k: string) => rs.map((r) => r.times[k] ?? 280);
    return `Cobalt trial ${avg(t('Cobalt trial')).toFixed(1)} h (${t('Cobalt trial').join(', ')}; 280 = not by 260) · Cobalt pickaxe ${avg(t('Cobalt pickaxe')).toFixed(1)} h · Crafting 30 ${avg(t('Crafting 30')).toFixed(1)} h`;
  };
  const cut = stat();
  CRAFT_EARLY = true;
  const early = stat();
  CRAFT_EARLY = false;
  ROUGH_ONLY = true;
  const rough = stat();
  ROUGH_ONLY = false;
  console.log(`
Cut, Crafting 30 after Titanium: ${cut}
Cut, Crafting 30 in Steel age:   ${early}
Rough sapphires only:            ${rough}`);
}, 600_000);

// Optional: RETIRE_COMPARE=1 npx vitest run tests/hireling-sim.test.ts — a first run, then a second after retiring.
it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.RETIRE_COMPARE)('Retirement: a second run after retiring early or late', async () => {
  const { retire, retirePoints, buyHeirloom } = await import('../src/core/legacy');
  const keys = ['Iron trial', 'Steel trial', 'Hired #2', 'Titanium trial', 'Hired #3', 'Cobalt trial'];
  const row = (label: string, r: Result) => `${label.padEnd(34)} ${keys.map((k) => String(r.times[k] ?? '—').padStart(8)).join('')}`;
  const again = (first: Result, spend: string[] = []) => {
    const pts = retirePoints(first.state).total;
    const n = retire(first.state, 0);
    n.time = 0; n.wageDay = 0; n.seed = first.seed;
    for (const h of spend) buyHeirloom(n, h);
    return { r: play(first.seed, false, 200, false, false, n), pts, held: n.legacy.held };
  };
  const out: string[] = [`${''.padEnd(34)} ${keys.map((k) => k.padStart(8)).join('')}`];
  for (const seed of [11, 22]) {
    const first = play(seed, false, 200);
    out.push(row(`seed ${seed}, first run`, first));
    const early = play(seed, false, 60); // retire early, around the Steel age
    const e = again(early);
    out.push(row(`  after retiring at 60 h (+${e.pts}, hold ${e.held})`, e.r));
    const late = again(first);
    out.push(row(`  after retiring at 200 h (+${late.pts}, hold ${late.held})`, late.r));
    const spent = again(first, ['satchel', 'freeHire']);
    out.push(row(`  same, spending 5 on heirlooms`, spent.r));
  }
  console.log(['', ...out].join(String.fromCharCode(10)));
}, 600_000);
