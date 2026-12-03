// Early-game nudges (2026-12-03): plain pointers for the stretch where players get stuck, found from the anonymous
// stats (a crew resting beside full stores, an age project waiting on planks and bricks nobody is making). They stop
// once the blast furnace is built: by then you know how the game works. Text follows docs/WRITING_STYLE.md.
import { BUILDINGS, ITEMS, NODES, PROJECTS, RECIPES, SKILLS, itemName, projectRef, type ItemId, type ProjectDef, type SkillId } from './data';
import { have, itemCap, level, nodeLock, recipeLock } from './engine';
import { projectKey, stillNeeded } from './funding';
import { currentQuest } from './journal';
import type { GameState } from './state';

/** Nudges show until the blast furnace is built. */
export const nudgesOn = (s: GameState): boolean => !s.projects.includes('blastFurnace');

/** How long a hireling rests beside a full store before the nudge (15 minutes). */
export const CREW_REST_NUDGE_S = 15 * 60;

/** The age project the current quest builds, if it isn't built yet. */
export function currentProject(s: GameState): ProjectDef | null {
  const q = currentQuest(s);
  const p = q && PROJECTS.find((x) => x.gate === q.metal);
  return p && !s.projects.includes(p.id) ? p : null;
}

/** What the current project still needs in items, after what's been put in. */
function projectShort(s: GameState, p: ProjectDef): [ItemId, number][] {
  const need = stillNeeded(s, projectKey(p.id), p.crowns, p.items);
  return (Object.entries(need.items) as [ItemId, number][]).map(([k, n]) => [k, Math.ceil(n - have(s, k))] as [ItemId, number]).filter(([, n]) => n > 0);
}

/** Where you can make or gather an item right now ("at the Sawpit", "at the copper vein"), or null. */
function whereNow(s: GameState, item: ItemId): string | null {
  const r = RECIPES.find((x) => (x.outputs as Record<string, number>)[item] && !recipeLock(s, x));
  if (r) return `at the ${BUILDINGS.find((b) => b.id === r.station)!.name}`;
  const n = NODES.find((x) => x.item === item && !nodeLock(s, x));
  return n ? `at the ${n.name.toLowerCase()}` : null;
}

const list = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);

/** Nudge 2: the project is short only on things you can make now. */
export function projectNudge(s: GameState): string | null {
  if (!nudgesOn(s)) return null;
  const p = currentProject(s);
  if (!p) return null;
  const short = projectShort(s, p);
  if (!short.length) return null;
  const where = short.map(([k]) => whereNow(s, k));
  if (where.some((w) => !w)) return null;
  const name = projectRef(p);
  const needs = list(short.map(([k, n]) => `${n} more ${itemName(k, n).toLowerCase()}`));
  const how = list(short.map(([k], i) => `${itemName(k, 2).toLowerCase()} ${where[i]}`));
  return `${name[0].toUpperCase()}${name.slice(1)} needs ${needs}. You can make ${short.length > 1 ? 'all of them' : 'it'} now: ${how}.`;
}

/** Nudge 3: a full raw store whose item goes into something the project still needs. */
export function storeNudge(s: GameState): string | null {
  if (!nudgesOn(s)) return null;
  const p = currentProject(s);
  if (!p) return null;
  const short = projectShort(s, p).map(([k]) => k);
  for (const k of Object.keys(ITEMS) as ItemId[]) {
    const cap = ITEMS[k].pool ? itemCap(s, k) : null;
    if (!cap || have(s, k) < cap - 1) continue;
    // A recipe you can use now that takes this item and makes something the project needs.
    const r = RECIPES.find((x) => (x.inputs as Record<string, number>)[k] && !recipeLock(s, x) && short.some((o) => (x.outputs as Record<string, number>)[o]));
    if (!r) continue;
    const out = short.find((o) => (r.outputs as Record<string, number>)[o])!;
    return `Your ${itemName(k, 2).toLowerCase()} store is full (${Math.floor(have(s, k))}). ${r.name} at the ${BUILDINGS.find((b) => b.id === r.station)!.name} makes room, and ${projectRef(p)} needs ${itemName(out, 2).toLowerCase()}.`;
  }
  return null;
}

/** Nudge 5: a level the project needs that you haven't got. */
export function skillNudge(s: GameState): string | null {
  if (!nudgesOn(s)) return null;
  const p = currentProject(s);
  if (!p) return null;
  const gaps: [SkillId, number][] = ([['smithing', p.smithing ?? 0], ['construction', p.construction]] as [SkillId, number][]).filter(([sk, n]) => level(s, sk) < n);
  if (!gaps.length) return null;
  const name = projectRef(p);
  const sk = (id: SkillId) => SKILLS.find((x) => x.id === id)!.name;
  return `${name[0].toUpperCase()}${name.slice(1)} needs ${list(gaps.map(([id, n]) => `${sk(id)} ${n}`))}. You're at ${list(gaps.map(([id]) => `${sk(id)} ${level(s, id)}`))}.`;
}

/** The nudges for the Work screen, most useful first. */
export function workNudges(s: GameState): string[] {
  return [projectNudge(s), storeNudge(s), skillNudge(s)].filter((x): x is string => !!x);
}
