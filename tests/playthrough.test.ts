// A scripted player plays v0.0.1 from a new save to Iron tools, to catch stalls and check pacing.
import { expect, it } from 'vitest';
import {
  build, canAfford, craftPack, upgradeWorkbench, craftTool, have, itemCap, level, nodeById, setJob, tick, upgradeStorehouse, upgradeTool,
} from '../src/core/engine';
import { ItemId, storehouseCost, workbenchCost } from '../src/core/data';
import { GameState, newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

const STEP = 30;

function clock(s: GameState & { _t?: number }, dt: number) { tick(s, dt); s._t = (s._t ?? 0) + dt; }
function settle(s: GameState) { setJob(s, null); let g = 0; while (s.job && g++ < 100) clock(s, 5); }

/** Gather a node until the bank holds `target` (or the cap), then walk home. */
function gatherTo(s: GameState, node: string, target: number) {
  const item = nodeById(node).item as ItemId;
  const goal = Math.min(target, (itemCap(s, item) ?? Infinity) - 12);
  if (have(s, item) >= goal) return;
  setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
  let g = 0;
  while (have(s, item) < goal && s.job && g++ < 20000) clock(s, STEP);
  settle(s);
}

function craftAll(s: GameState, recipe: string, maxSeconds = 1e9) {
  setJob(s, { kind: 'craft', recipe, t: 0 });
  let g = 0;
  while (s.job && g++ < maxSeconds / STEP) clock(s, STEP);
  settle(s);
}

function smeltAll(s: GameState, metal: 'bronze' | 'iron') {
  setJob(s, { kind: 'craft', recipe: `smelt-${metal}`, t: 0 });
  let g = 0;
  while (s.job && g++ < 20000) clock(s, STEP);
}

function upgradeStorage(s: GameState) {
  for (const p of ['ore', 'timber'] as const) {
    while (canAfford(s, storehouseCost(p, s.storehouse[p])) && s.storehouse[p] < 12) upgradeStorehouse(s, p);
  }
}

it('a scripted player reaches Iron tools without stalling', () => {
  const s = newGame(0) as GameState & { _t?: number };
  const milestones: Record<string, number> = {};
  const mark = (k: string) => { if (milestones[k] === undefined) milestones[k] = +(((s._t ?? 0) / 3600).toFixed(2)); };

  gatherTo(s, 'stone', 30); gatherTo(s, 'clay', 20); gatherTo(s, 'softwood', 20);
  expect(build(s, 'furnace')).toBeNull(); mark('Furnace');
  gatherTo(s, 'stone', 20); gatherTo(s, 'softwood', 30);
  expect(build(s, 'sawpit')).toBeNull(); mark('Sawpit');

  let rounds = 0;
  while (rounds++ < 400) {
    // Keep the basics stocked, push storage, smelt Bronze, then spend bars.
    gatherTo(s, 'stone', 120); gatherTo(s, 'softwood', 150);
    if (have(s, 'planks') < 60) craftAll(s, 'saw-softwood', 12 * 60);
    if (s.buildings.anvil) {
      upgradeStorage(s);
      for (const k of ['mining', 'smithing'] as const) {
        while (s.workbench[k] < level(s, 'construction') && canAfford(s, workbenchCost(s.workbench[k])) && upgradeWorkbench(s, k) === null) { /* buy */ }
      }
    }
    gatherTo(s, 'bronzeOre', 1e9); gatherTo(s, 'softwood', 1e9);
    craftAll(s, 'charcoal', 3600);
    smeltAll(s, 'bronze');
    if (!s.buildings.anvil && build(s, 'anvil') === null) mark('Anvil');
    if (s.buildings.anvil) {
      if (s.tools.pickaxe.tier < 1 && craftTool(s, 'pickaxe', 1) === null) mark('Bronze pickaxe');
      if (s.tools.axe.tier < 1 && craftTool(s, 'axe', 1) === null) mark('Bronze axe');
      if (s.packId === 'pockets' && have(s, 'bronzeBar') >= 1 && level(s, 'smithing') >= 5) {
        craftAll(s, 'forge-rivets', 13);
        if (craftPack(s, 'sack') === null) mark('Sack');
      }
      if (s.tools.pickaxe.tier >= 1 && have(s, 'bronzeBar') > 30) craftAll(s, 'forge-rivets', 12 * 10);
      while (s.tools.pickaxe.tier >= 1 && upgradeTool(s, 'pickaxe') === null) { /* spend rivets */ }
      // Spend the rest of the bars on gear: the trial set first, then weapons.
      for (const piece of ['weapon', 'body', 'shield', 'helm']) {
        if (have(s, `bronze${piece[0].toUpperCase()}${piece.slice(1)}` as ItemId) < 1) craftAll(s, `gear-bronze-${piece}`, 12 * 10);
      }
      while (have(s, 'bronzeBar') >= 20) craftAll(s, 'gear-bronze-weapon', 12 * 10);
      if (s.trials.includes('bronze')) mark('Bronze trial');
    }
    if (level(s, 'smithing') >= 10) mark('Smithing 10');
    if (level(s, 'mining') >= 10) mark('Mining 10');
    if (level(s, 'smithing') >= 10 && level(s, 'mining') >= 10) break;
  }
  // Iron: mine at x4 with the Bronze pickaxe, smelt, forge the Iron pickaxe.
  gatherTo(s, 'ironOre', 8); gatherTo(s, 'softwood', 20); craftAll(s, 'charcoal', 60);
  smeltAll(s, 'iron');
  expect(craftTool(s, 'pickaxe', 2)).toBeNull(); mark('Iron pickaxe');

  console.log('Milestones (hours of play):', milestones);
  console.log('Levels:', { mining: level(s, 'mining'), wc: level(s, 'woodcutting'), smithing: level(s, 'smithing'), construction: level(s, 'construction') },
    'storehouse', s.storehouse, 'workbench', s.workbench, 'planks', Math.floor(have(s, 'planks')), 'pickaxe', s.tools.pickaxe, 'pack', s.packId, 'lost to cap', Math.round(s.lostToCap),
    'bars left', +have(s, 'bronzeBar').toFixed(1), 'swords', have(s, 'bronzeWeapon'));
  expect(milestones['Iron pickaxe']).toBeLessThan(15);
});
