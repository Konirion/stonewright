// Early-game nudges (2026-12-03): plain pointers for the stretch where players get stuck, found from the anonymous
// stats (a crew resting beside full stores, an age project waiting on planks and bricks nobody is making). They show for
// the whole first run. (Until the river bridge before 2026-12-12: a player past it spent 60 hours without the training
// yard, with nothing telling them it needs Cooking 5.) Text follows docs/WRITING_STYLE.md.
import { findNode, findRecipe, nodeOf } from './lookup';
import { BUILDINGS, ITEMS, NODES, PROJECTS, RECIPES, SKILLS, itemName, projectThing, type ItemId, type ProjectDef, type SkillId } from './data';
import { canAfford, have, held, inputsOf, itemCap, level, nodeLock, recipeLock, storehouseCost_ } from './engine';
import { projectLeft, projectNeed } from './staged';
import { currentQuest } from './journal';
import { itemGo, stepHint, type Go } from './stepneeds';
import type { GameState } from './state';

/** Nudges show for the whole first run. */
export const nudgesOn = (s: GameState): boolean => s.legacy.retirements === 0;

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
  const need = projectNeed(s, p);
  return (Object.entries(need.items) as [ItemId, number][]).map(([k, n]) => [k, Math.ceil(n - have(s, k))] as [ItemId, number]).filter(([, n]) => n > 0);
}

/** Where you can make or gather an item right now ("at the Sawpit", "at the copper vein"), or null. */
function whereNow(s: GameState, item: ItemId): string | null {
  const r = RECIPES.find((x) => (x.outputs as Record<string, number>)[item] && !recipeLock(s, x));
  if (r) return `at the ${BUILDINGS.find((b) => b.id === r.station)!.name}`;
  const n = NODES.find((x) => x.item === item && !nodeLock(s, x));
  return n ? `at the ${n.name.toLowerCase()}` : null;
}

/**
 * What the current age project is short of, and what goes into those, up to three steps back (bars, then ore and coal).
 * The gathering rows tag these (2026-12-14). Not only on the first run: it's a label, not a nudge.
 */
export function projectWants(s: GameState): { name: string; items: Set<ItemId> } | null {
  const p = currentProject(s);
  if (!p) return null;
  const items = new Set<ItemId>();
  let front = (Object.entries(projectLeft(s, p).items) as [ItemId, number][]).filter(([k, n]) => have(s, k) < n).map(([k]) => k);
  for (let d = 0; d < 3 && front.length; d++) {
    const next: ItemId[] = [];
    for (const k of front) {
      items.add(k);
      const r = RECIPES.find((x) => (x.outputs as Record<string, number>)[k] && x.group !== 'gear' && !recipeLock(s, x));
      if (r) next.push(...(Object.keys(inputsOf(s, r)) as ItemId[]));
    }
    front = next.filter((k) => !items.has(k));
  }
  return items.size ? { name: projectThing(p), items } : null;
}
/** How much of each item the age project still takes: traders and acolytes leave that much in the store (2026-12-16). */
export function projectHolds(s: GameState): Partial<Record<ItemId, number>> {
  const p = currentProject(s);
  return p ? projectLeft(s, p).items : {};
}
/** The same, with what's held for a Make under way: what traders and acolytes leave of an item. */
export const keptBack = (s: GameState): ((k: ItemId) => number) => { const p = projectHolds(s); return (k) => Math.max(p[k] ?? 0, held(s, k, true)); };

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
  const name = projectThing(p);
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
    return `Your ${itemName(k, 2).toLowerCase()} store is full (${Math.floor(have(s, k))}). ${r.name} at the ${BUILDINGS.find((b) => b.id === r.station)!.name} makes room, and ${projectThing(p)} needs ${itemName(out, 2).toLowerCase()}.`;
  }
  return null;
}

/**
 * A full raw store whose next Storehouse level you can pay for now (2026-12-06). On every run, not just the first: the
 * stats showed thousands of items lost to full stores while the next levels cost a few minutes' work. Kittens Game
 * makes a full store the signal to build storage; this says so once it's affordable. Not while overflow feeds the altar.
 */
export function storehouseNudge(s: GameState): string | null {
  if (s.altar) return null;
  for (const k of Object.keys(ITEMS) as ItemId[]) {
    const pool = ITEMS[k].pool;
    const cap = pool ? itemCap(s, k) : null;
    if (!pool || !cap || have(s, k) < cap - 1) continue;
    if (!canAfford(s, storehouseCost_(s, pool))) continue;
    return `Your ${itemName(k, 2).toLowerCase()} store is full (${Math.floor(have(s, k))}), so anything more is lost. You have what the next Storehouse level takes, and each level holds 9% more.`;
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
  const name = projectThing(p);
  const sk = (id: SkillId) => SKILLS.find((x) => x.id === id)!.name;
  return `${name[0].toUpperCase()}${name.slice(1)} needs ${list(gaps.map(([id, n]) => `${sk(id)} ${n}`))}. You're at ${list(gaps.map(([id]) => `${sk(id)} ${level(s, id)}`))}.`;
}

/** The skill that makes or gathers an item, or null. */
function makerSkill(item: ItemId): SkillId | null {
  const r = RECIPES.find((x) => (x.outputs as Record<string, number>)[item]);
  if (r) return r.skill;
  return nodeOf(item)?.skill ?? null;
}

/** The skill your job trains, or null for jobs that aren't one skill (exploring, fighting, a chain, trading). */
function jobSkill(s: GameState): SkillId | null {
  const j = s.job;
  if (!j) return null;
  if (j.kind === 'gather') return findNode(j.node)?.skill ?? null;
  if (j.kind === 'craft') return findRecipe(j.recipe)?.skill ?? null;
  if (j.kind === 'cook') return 'cooking';
  if (j.kind === 'farm') return 'farming';
  return null;
}

/** Every skill the current quest still uses: its unfinished "make N" steps, what its project is short of, and the levels it needs. */
function questSkills(s: GameState): Set<SkillId> {
  const out = new Set<SkillId>();
  const q = currentQuest(s);
  for (const st of q?.steps ?? []) {
    const [d, n] = st.progress(s);
    if (d < n && st.need?.kind === 'tally') for (const k of st.need.keys) { const sk = makerSkill(k as ItemId); if (sk) out.add(sk); }
  }
  const p = currentProject(s);
  if (p) {
    for (const [k] of projectShort(s, p)) { const sk = makerSkill(k); if (sk) out.add(sk); }
    if (level(s, 'smithing') < (p.smithing ?? 0)) out.add('smithing');
    if (level(s, 'construction') < p.construction) out.add('construction');
  }
  return out;
}

/** How long you've had no job while playing before the idle nudge shows (2026-12-03, from the stats: one player had 6 hours of it). */
export const IDLE_NUDGE_S = 2 * 60;

/**
 * Nudge 6 (2026-12-03): the quest's next "make N" step, when you could do it now and your job isn't helping
 * the quest at all (no job, or training a skill the quest doesn't use). Found from the stats: a player chopping wood for
 * hours with the quest waiting on a bronze weapon.
 */
export function questNudge(s: GameState, idleS = 0): string | null {
  if (!nudgesOn(s)) return null;
  const q = currentQuest(s);
  if (!q) return null;
  const sk = jobSkill(s);
  if (s.job && (!sk || questSkills(s).has(sk))) return null; // working toward it, or a job that isn't one skill
  if (!s.job && idleS < IDLE_NUDGE_S) return null;
  for (const st of q.steps) {
    const [d, n] = st.progress(s);
    if (d >= n || st.need?.kind !== 'tally') continue;
    const where = whereNow(s, st.need.keys[0] as ItemId);
    if (!where) continue;
    const step = `${st.label[0].toLowerCase()}${st.label.slice(1)}${n > 1 ? ` (${Math.floor(d)} of ${n})` : ''}`;
    return `${s.job ? '' : "You've had no job for a while. "}${q.name}: ${step}. You can do it now ${where}.`;
  }
  return null;
}

/** A nudge, and where tapping it goes. */
export interface Nudge { text: string; go: Go | null }

/**
 * The nudges for the Work screen, most useful first. `idleS` is how long you've had no job while playing. While another
 * quest step waits (the training yard, a boss, an outpost), it comes before the age project's materials, which come last.
 */
export function workNudges(s: GameState, idleS = 0): Nudge[] {
  const out: Nudge[] = [];
  const add = (text: string | null, go: () => Go | null) => { if (text) out.push({ text, go: go() }); };
  const p = currentProject(s);
  add(questNudge(s, idleS), () => {
    const st = currentQuest(s)?.steps.find((x) => { const [d, n] = x.progress(s); return d < n && x.need?.kind === 'tally' && whereNow(s, x.need.keys[0] as ItemId); });
    return st?.need?.kind === 'tally' ? itemGo(s, st.need.keys[0] as ItemId) : null;
  });
  const step = nudgesOn(s) ? stepHint(s) : null;
  if (step) out.push(step);
  else add(projectNudge(s), () => (p ? itemGo(s, projectShort(s, p)[0][0]) : null));
  add(storeNudge(s), () => ({ view: 'build:storage' }));
  add(storehouseNudge(s), () => ({ view: 'build:storage' }));
  add(skillNudge(s), () => (p ? { view: `work:${level(s, 'smithing') < (p.smithing ?? 0) ? 'smithing' : 'construction'}` } : null));
  return out;
}
