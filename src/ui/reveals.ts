// Reveals and New marks: what to show yet, and what you have not looked at.
import { hallsFound } from '../core/halls';
import { CART_SHED, STORE_BUILDINGS, fittingCost, nextFitting, storeShown, worksShown } from '../core/works';
import { HANDCART, BUILDINGS, BUILDING_WORK, Cost, PROJECTS, ItemId, NODES, RECIPES, SKILLS, SkillId } from '../core/data';
import { buildingLock, have, level, nodeLock, recipeLock } from '../core/engine';
import { ACHIEVEMENTS } from '../core/hirelings';
import { newGame } from '../core/state';
import { currentQuest, openResearch } from '../core/journal';
import { discovered, knownAreas } from '../core/explore';
import { monumentShown } from '../core/town';
import { canFight } from '../core/combat';
import { POOL_ROWS, SKILL_BUILDING, nextLockedOnly } from './helpers';
import { state, ui } from './store';
// ---------- Reveals and New marks ----------

/** You've held some of every item in this cost this run (now or before). */
export const heldAll = (c: Cost): boolean => (Object.keys(c) as ItemId[]).every((k) => have(state, k) > 0 || (state.tally[k] ?? 0) > 0);
/** Camp and Town entries appear once you've held some of everything they cost, and then stay. */
export function revealedBy(key: string, c: Cost): boolean {
  if (state.revealed.includes(key)) return true;
  if (!heldAll(c)) return false;
  state.revealed.push(key);
  return true;
}
export const campBuildings = () => nextLockedOnly(BUILDINGS.filter((x) => !state.buildings[x.id] && (!x.requires || !!state.buildings[x.requires] || state.revealed.includes(`bld:${x.id}`)) && revealedBy(`bld:${x.id}`, x.cost)), (x) => !!buildingLock(state, x.id));
// Every store's row shows once the store exists (2026-12-07): ore crates waited for planks you'd never held, so a fresh
// run saw only Lumber racks while its ore filled. What's missing shows in red.
export const campPools = () => POOL_ROWS.filter(([p]) => p === 'ore' || p === 'timber' || (p === 'fish' && state.buildings.dock) || (p === 'farm' && state.buildings.plot));
/** Fittings (2026-12-08): each built building's next fitting, once you've held some of everything it costs. */
export const campFittings = () => BUILDINGS.filter((x) => state.buildings[x.id] && BUILDING_WORK[x.id] && !(x.id === 'firepit' && state.buildings.kitchen))
  .map((x) => ({ x, m: nextFitting(state, x.id) }))
  .filter((f): f is { x: (typeof BUILDINGS)[number]; m: NonNullable<typeof f.m> } => !!f.m && revealedBy(`fit:${f.x.id}:${f.m.id}`, fittingCost(f.m)));
export const campCart = () => state.carts > 0 || (level(state, 'construction') >= 20 && revealedBy('cart', HANDCART.cost));
/** The current quest asks for this project by name (the training yard), so Town shows it whatever you've held (2026-12-12). */
const questWants = (id: string): boolean => !!currentQuest(state)?.steps.some((st) => st.need?.kind === 'project' && st.need.id === id);
export const townProjects = () => PROJECTS.filter((p) => !p.hall && (!p.requires || state.projects.includes(p.requires)) && (!p.discovery || discovered(state, p.discovery))
  && (state.projects.includes(p.id) || (p.gate ? currentQuest(state)?.metal === p.gate && (!p.outpost || !!state.outposts?.[p.outpost]) : questWants(p.id) || revealedBy(`proj:${p.id}`, p.items))));
/** Achievements show once you've made a start on them (past where a new game starts: total level 12 isn't a start). */
export const ACH_START = new Map(ACHIEVEMENTS.map((a) => [a.id, a.progress(newGame(0))[0]]));
export const achievementShown = (a: (typeof ACHIEVEMENTS)[number]) => state.achievements.includes(a.id) || a.progress(state)[0] > (ACH_START.get(a.id) ?? 0);

/** Which screen you're on, for New marks: 'work:mining', 'explore', 'build', 'town', 'crew', 'crew:works', 'journal', 'store'. */
export const viewOf = (): string => ui.mobileStore ? 'store' : ui.actionsTab === 'work' ? (ui.explorePage ? 'explore' : skillView(ui.skill))
  : ui.actionsTab === 'build' ? `build:${ui.campTab}` : ui.actionsTab === 'town' ? `town:${ui.townTab}`
    : ui.actionsTab === 'crew' && ui.crewTab === 'works' ? 'crew:works' : ui.actionsTab;
/** Does a screen (or one of its tabs) have something new? `build` matches `build:storage` too. */
export const viewIs = (v: string, screen: string): boolean => v === screen || v.startsWith(`${screen}:`);
/** Attack and Defence share the Combat page. (2026-12-16: Defence had its own view, which a phone never opens, so its dot stayed.) */
export const skillView = (k: SkillId) => `work:${k === 'defence' ? 'attack' : k}`;
/** Everything that can carry a New mark right now, and the screen it's on. Leaving a screen marks its things seen. */
export function liveKeys(): [string, string][] {
  const out: [string, string][] = [];
  for (const k of SKILLS) if (skillOpen(k.id)) out.push([`skill:${k.id}`, skillView(k.id)]);
  for (const n of NODES) if (!nodeLock(state, n)) out.push([`node:${n.id}`, skillView(n.skill)]);
  for (const r of RECIPES) if (skillOpen(r.skill) && !recipeLock(state, r)) out.push([`recipe:${r.id}`, skillView(r.skill)]);
  for (const b of campBuildings()) out.push([`bld:${b.id}`, 'build:build']);
  for (const [p] of campPools()) out.push([`store:${p}`, 'build:storage']);
  for (const { x, m } of campFittings()) out.push([`fit:${x.id}:${m.id}`, 'build:fittings']);
  // New (2026-12-06): storage buildings in Camp and Works on the Crew tab, as they open.
  for (const b of [...STORE_BUILDINGS, CART_SHED]) if (storeShown(state, b.trial)) out.push([`storeb:${b.id}`, 'build:storage']);
  for (const w of worksShown(state)) out.push([`works:${w.id}`, 'crew:works']);
  if (state.trials.includes('bronze')) out.push(['treasury', 'town:inn']); // the Treasury (2026-12-06)
  if (monumentShown(state)) out.push(['monument', 'town:inn']); // 2026-12-15
  if (state.legacy.star) out.push([state.legacy.star.home ? 'star' : 'star:found', 'town:star']); // the Masterwork
  if (campCart()) out.push(['cart', 'build:tools']);
  if (state.board.unlocked) for (const p of townProjects()) out.push([`proj:${p.id}`, 'town:projects']);
  for (const p of hallsFound(state)) out.push([`proj:${p.id}`, 'town:projects']); // the halls of Emberfall
  if (state.achievements.includes('regularSupplier')) out.push(['stall', 'crew']);
  for (const r of openResearch(state)) out.push([`study:${r.id}`, 'town:research']);
  for (const a of ACHIEVEMENTS) if (achievementShown(a)) out.push([`ach:${a.id}`, 'journal']);
  for (const a of knownAreas(state)) out.push([`area:${a}`, 'explore']);
  return out;
}
export let newKeys = new Map<string, string>();
/** Work out what's new (once per render, before drawing). The first time, everything already there counts as seen. */
export function refreshNew(): void {
  const live = liveKeys();
  if (!state.seenInit) { state.seen = live.map(([k]) => k); state.seenInit = true; }
  const seen = new Set(state.seen);
  newKeys = new Map(live.filter(([k]) => !seen.has(k)));
}
/** Leaving a screen: what was new on it has now been seen. */
export function markSeen(view: string): void {
  const done = [...newKeys].filter(([, v]) => v === view).map(([k]) => k);
  if (done.length) state.seen.push(...done);
}
export const isNew = (key: string) => newKeys.has(key);
/** " new" for a row's class list, and the small tag after its name. */
export const nc = (key: string) => (isNew(key) ? ' new' : '');
export const nt = (key: string) => (isNew(key) ? ' <span class="tag-new">New</span>' : '');
/** A dot on a tab or skill when something on another screen is new. */
export const hasNew = (test: (view: string) => boolean) => [...newKeys.values()].some((v) => v !== viewOf() && test(v));
export const ndot = (on: boolean) => (on ? '<b class="ndot" aria-label="something new"></b>' : '');

export const skillOpen = (id: SkillId): boolean => {
  if (state.xp[id] > 0) return true; // anything you've trained stays visible
  if (id === 'attack' || id === 'defence') return canFight(state); // your first weapon opens combat
  const b = SKILL_BUILDING[id];
  if (id === 'cooking') {
    // Every dish needs a fish: Cooking appears once there's a Firepit or Kitchen and something to cook.
    const fish = NODES.filter((n) => n.skill === 'fishing').some((n) => have(state, n.item) >= 1);
    return !!(state.buildings.firepit || state.buildings.kitchen) && (fish || state.stats.fish > 0);
  }
  return !b || !!state.buildings[b];
};
