// Make what's missing for a build (2026-12-14): once the materials are in hand, the build's own action runs here, so
// the engine needn't import every module that owns a build. The keys are the UI's action names (main.ts). No DOM.
import type { BuildingId, ProjectId, ToolSlot } from './data';
import { build, buildCart, buildOxcart, buyBed, craftPack, craftTool, addStrap, craftFishTool, craftRing, upgradeAltar, upgradeBuildingLevel, upgradeFertile, upgradeIrrigation, upgradeRing, upgradeStorehouse, upgradeTackle, upgradeTool, upgradeWorkshop } from './engine';
import { orderHooks } from './hooks';
import './levels';
import { doResearch } from './journal';
import { buildStrongroom } from './legacy';
import { buildOutpost, linePelts, upgradeBuilding, upgradeOutpost } from './outposts';
import type { GameState } from './state';
import { buildMonument, buildProject, buildRoad, upgradeInn, upgradeTreasury, upgradeYard } from './town';
import { buildFitting, buildStore, buildWorks } from './works';

type Run = (s: GameState, x: string, y: string, who?: string | null) => string | null;
const ACTS: Record<string, Run> = {
  build: (s, x) => build(s, x as BuildingId),
  blvl: (s, x) => upgradeBuildingLevel(s, x as BuildingId),
  tool: (s, x, y) => craftTool(s, x as ToolSlot, Number(y)),
  pack: (s, x) => craftPack(s, x),
  workshop: (s, x) => upgradeWorkshop(s, x as never),
  fertile: (s) => upgradeFertile(s),
  irrigation: (s) => upgradeIrrigation(s),
  monument: (s) => buildMonument(s),
  tackle: (s) => upgradeTackle(s),
  cart: (s) => buildCart(s),
  oxcart: (s) => buildOxcart(s),
  bed: (s) => buyBed(s),
  altarup: (s) => upgradeAltar(s),
  project: (s, x, _y, who) => buildProject(s, x as ProjectId, who === undefined ? 'you' : who === null ? 'make' : who),
  outpost: (s, x) => buildOutpost(s, Number(x)),
  outpostup: (s, x) => upgradeOutpost(s, Number(x)),
  obuild: (s, x) => upgradeBuilding(s, Number(x)),
  inn: (s) => upgradeInn(s),
  treasury: (s) => upgradeTreasury(s),
  strongroom: (s) => buildStrongroom(s),
  road: (s) => buildRoad(s),
  yardup: (s) => upgradeYard(s),
  // Every upgrade since 2026-12-16.
  upg: (s, x) => upgradeTool(s, x as ToolSlot),
  fishtool: (s, x) => craftFishTool(s, x as never),
  store: (s, x) => upgradeStorehouse(s, x as never),
  storeb: (s, x) => buildStore(s, x),
  fit: (s, x) => buildFitting(s, x as BuildingId),
  works: (s, x) => buildWorks(s, x),
  study: (s, x) => doResearch(s, x),
  ring: (s, x) => craftRing(s, x as never),
  ringup: (s, x) => upgradeRing(s, x as never),
  strap: (s) => addStrap(s),
  pelts: (s, x) => linePelts(s, Number(x)),
};

/** Whether a build's action can be made for (the UI shows "Make what's missing" only on these). */
export const goalAct = (act: string): boolean => act.split(':')[0] in ACTS;

orderHooks.act = (s, act, who) => {
  const [cmd, x = '', y = ''] = act.split(':');
  const run = ACTS[cmd];
  return run ? run(s, x, y, who) : 'Nothing to build';
};
