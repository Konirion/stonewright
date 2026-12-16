// Skill details (the skill sheet): how fast a skill is levelling, how to train it, and the next levels that bring
// something new. Rates come from running a copy of the game, so walking, hauling and every bonus are counted
// without being listed. Unlocks are only levels, never what they are (design preferences: keep it obscured).
import { findNode, findRecipe } from './lookup';
import { POTION_FULL_H, CROPS, DIAMOND, DISHES, EMERALD, ENEMIES, ITEMS, METALS, NODES, RECIPES, RUBY, SAPPHIRE, SKILLS, type ItemId, type SkillId } from './data';
import { potionSeconds, canAfford, cookInputs, cookLock, dishById, have, inputsOf, level, nodeLock, recipeById, recipeLock, setJob } from './engine';
import { areaPlace, areaTo, exploreLock, foraging, knownAreas } from './explore';
import { xpForLevel } from './formulas';
import { fightJob, fightLock } from './combat';
import { goalOf, isTrade } from './trades';
import { deserialize, serialize, type GameState, type Job } from './state';
import { advance } from './town';
import { MAX_LEVEL } from './formulas';

/** How long a rate sample runs. Long enough to include a few trips, short enough to run on a tap. */
const SAMPLE_S = 1800;

type Rates = Partial<Record<SkillId | AttrId, number>>;
/** The XP your hirelings' work has given you so far, by skill. */
const crewXp = (s: GameState): Rates => {
  const out: Rates = {};
  for (const h of s.hirelings) for (const [k, v] of Object.entries(h.taught ?? {}) as [SkillId, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
};

/**
 * XP an hour for every skill, from running `job` (or your current job) for a while on a copy of the game. `own` counts
 * only your own work, which is what a job is rated by; `all` adds the share your hirelings' work gives you (2026-12-15).
 */
function sampleRates(state: GameState, job?: Job | null, setup?: (s: GameState) => void, sampleS = SAMPLE_S): { own: Rates; all: Rates } {
  const s = deserialize(serialize(state));
  if (!s) return { own: {}, all: {} };
  if (job !== undefined) setJob(s, job);
  setup?.(s);
  if (!s.job && !s.hirelings.some((h) => h.job)) return { own: {}, all: {} };
  const before = { ...s.xp, ...attrXp(s) };
  const crew0 = crewXp(s);
  advance(s, sampleS);
  const after = { ...s.xp, ...attrXp(s) };
  const crew1 = crewXp(s);
  const own: Rates = {}, all: Rates = {};
  for (const k of Object.keys(after) as (SkillId | AttrId)[]) {
    const d = after[k] - before[k];
    const mine = d - ((crew1[k] ?? 0) - (crew0[k] ?? 0));
    if (d > 1e-6) all[k] = (d / sampleS) * 3600;
    if (mine > 1e-6) own[k] = (mine / sampleS) * 3600;
  }
  return { own, all };
}
export const xpRates = (state: GameState, job?: Job | null, setup?: (s: GameState) => void, sampleS = SAMPLE_S): Rates => sampleRates(state, job, setup, sampleS).own;

/** The three attributes, which level from other work: Strength from gathering and fighting, Agility from trips
 * and exploring, Leadership from your crew's work and commissions. */
export type AttrId = 'strength' | 'agility' | 'leadership';
export const ATTRS: { id: AttrId; name: string; trains: string }[] = [
  { id: 'strength', name: 'Strength', trains: 'Gathering and fighting train it a little as you go.' },
  { id: 'agility', name: 'Agility', trains: 'Every trip trains it, and exploring trains it most.' },
  { id: 'leadership', name: 'Leadership', trains: 'Your crew trains it while they work, and so do commissions you deliver.' },
];
const attrXp = (s: GameState): Record<AttrId, number> => ({ strength: s.strength, agility: s.agility, leadership: s.leadership });

/** The skill your current job trains most (null when idle), how fast, and every rate including the attributes and your crew's share. */
export function trainingNow(state: GameState): { skill: SkillId | null; perHour: number; rates: Rates } {
  const { own: r, all } = sampleRates(state);
  const best = (Object.entries(r) as [SkillId, number][]).filter(([k]) => SKILLS.some((x) => x.id === k)).sort((a, b) => b[1] - a[1])[0];
  return { skill: best?.[0] ?? null, perHour: best?.[1] ?? 0, rates: all };
}

/** Seconds until the next level at `perHour`. */
export const timeToLevel = (state: GameState, skill: SkillId, perHour: number): number =>
  perHour > 0 && level(state, skill) < MAX_LEVEL ? ((xpForLevel(level(state, skill) + 1) - state.xp[skill]) / perHour) * 3600 : Infinity;

/** Which skill a job trains, for picking candidates. */
function jobSkill(job: Job): SkillId | null {
  if (job.kind === 'gather') return findNode(job.node)?.skill ?? null;
  if (job.kind === 'craft') return findRecipe(job.recipe)?.skill ?? null;
  if (job.kind === 'cook') return 'cooking';
  if (job.kind === 'farm') return 'farming';
  return null;
}

/**
 * The ideal case for a rate (2026-12-05): every input for the job in stock for the whole sample, and Storehouse pools
 * big enough that nothing fills up. So a recipe you're short of still shows what it would give.
 */
export function fullStock(s: GameState): void {
  const j = s.job;
  if (j?.kind === 'cook') s.fuel = 0; // so the fuel it burns is counted too
  const need = j?.kind === 'cook' ? cookInputs(s, dishById(j.dish))
    : j?.kind === 'craft' ? (() => { const r = recipeById(j.recipe); const rough = findRecipe(`${r.id}-rough`); return { ...(rough ? inputsOf(s, rough) : {}), ...inputsOf(s, r) }; })()
    : {};
  for (const [k, v] of Object.entries(need) as [ItemId, number][]) s.bank[k] = Math.max(have(s, k), v * 100_000);
  for (const p of Object.keys(s.storehouse) as (keyof GameState['storehouse'])[]) s.storehouse[p] = Math.max(s.storehouse[p], 40);
}

/** Up to three things you could do right now to train `skill`, most XP an hour first, with a full stock of inputs. */
export function howToTrain(state: GameState, skill: SkillId, max = 3): { label: string; perHour: number }[] {
  const options: { label: string; job: Job; setup?: (s: GameState) => void }[] = [];
  if (skill === 'attack' || skill === 'defence') {
    const style = skill === 'attack' ? 'accurate' : 'defensive';
    for (const e of ENEMIES) if (!fightLock(state, e.area)) options.push({ label: `Fight ${e.name.toLowerCase()}s`, job: fightJob(e.area), setup: (s) => { s.style = style; fullStock(s); } });
  } else {
    // Your own jobs, not the crew's (2026-12-05): with the foreman's office the crew's cooking and crafting jobs become
    // make-from-scratch chains, which this skipped, so Cooking and the other making skills listed nothing.
    for (const o of playerJobList(state)) if (jobSkill(o.job) === skill) options.push({ label: o.label, job: o.job, setup: fullStock });
  }
  return options
    .map((o) => ({ label: o.label, perHour: xpRates(state, o.job, o.setup)[skill] ?? 0 }))
    .filter((o) => o.perHour > 0)
    .sort((a, b) => b.perHour - a.perHour)
    .slice(0, max);
}

/** The next levels of `skill` that open something (a spot, recipe, dish, crop or metal). Only the levels. */
export function nextUnlockLevels(state: GameState, skill: SkillId, max = 2): number[] {
  const lv = level(state, skill);
  const levels: number[] = [
    ...NODES.filter((n) => n.skill === skill).map((n) => n.level),
    ...RECIPES.filter((r) => r.skill === skill).map((r) => r.level),
    ...(skill === 'cooking' ? DISHES.map((d) => d.level) : []),
    ...(skill === 'farming' ? CROPS.map((c) => c.level) : []),
    ...(skill === 'attack' || skill === 'defence' ? METALS.map((m) => m.level) : []), // wielding and wearing each metal (Tiers)
  ];
  return [...new Set(levels.filter((l) => l > lv))].sort((a, b) => a - b).slice(0, max);
}

/**
 * What one hireling brings in an hour at their current job: run a copy of the game with only them working
 * and count what lands in the Storehouse. Counts walking and carrying; storage caps and wages are taken care of.
 */
export const ROUGH_GEMS: ItemId[] = ['sapphire', 'emerald', 'ruby', 'diamond'];
/** Whether a hireling's gathering job can turn up gems (a mining spot at a gem's tier, at your Mining level). */
export function rareGems(state: GameState, id: number): boolean {
  const h = state.hirelings.find((x) => x.id === id);
  const job = h && (h.job?.kind === 'chain' ? h.step : h.job);
  if (!job || job.kind !== 'gather') return false;
  const n = findNode(job.node)!;
  return n.skill === 'mining' && [SAPPHIRE, EMERALD, RUBY, DIAMOND].some((g) => n.rung >= g.minRung && level(state, 'mining') >= g.mining);
}

export function hirelingOutput(state: GameState, id: number, sampleS = 3600): { item: ItemId; perHour: number }[] {
  const s = deserialize(serialize(state));
  const h = s?.hirelings.find((x) => x.id === id);
  if (!s || !h || !h.job) return [];
  s.job = null;
  for (const o of s.hirelings) if (o.id !== id) o.job = null;
  // Room for everything and wages paid: this is their working speed. A full pool or missed pay shows on the card instead.
  s.crowns = Math.max(s.crowns, 1e6);
  for (const k of Object.keys(s.storehouse) as (keyof GameState['storehouse'])[]) s.storehouse[k] = 40;
  const product = h.job.kind === 'chain' && h.job.chain === 'make' ? h.job.item : undefined;
  if (product) sampleS = Math.max(sampleS, 4 * 3600); // a finished product can take a while: sample longer
  // Count everything they've brought in, wherever it is: the Storehouse, an outpost's stock waiting for the crew,
  // and what's in their pack when the hour ends (on a long trip that can be most of a pack).
  const total = (k: ItemId): number => (s.bank[k] ?? 0) + (h.pack[k] ?? 0)
    + Object.values(s.outposts ?? {}).reduce((a, o) => a + ((o?.stock as Partial<Record<ItemId, number>> | undefined)?.[k] ?? 0), 0);
  const items = (): ItemId[] => [...new Set([...Object.keys(s.bank), ...Object.keys(h.pack), ...Object.values(s.outposts ?? {}).flatMap((o) => Object.keys(o?.stock ?? {}))])] as ItemId[];
  const before = Object.fromEntries(items().map((k) => [k, total(k)])) as Partial<Record<ItemId, number>>;
  advance(s, sampleS);
  return items()
    .filter((k) => !product || k === product) // a make job counts what it makes, not the materials on the way
    // Rough gems are rare finds with a guarantee by the 800th action, so one sample hour shows whichever was nearly due,
    // not a rate (2026-12-03). The card says "and a gem now and then" instead (rareGems).
    .filter((k) => !ROUGH_GEMS.includes(k))
    .map((k) => ({ item: k, perHour: ((total(k) - (before[k] ?? 0)) / sampleS) * 3600 }))
    .filter((x) => x.perHour >= (product ? 0.01 : 0.5))
    .sort((a, b) => b.perHour - a.perHour)
    .slice(0, 2);
}

/** The skill XP an hour each hireling's work gives you, most first, from an hour of the whole game on a copy (2026-12-15). */
export function crewXpRates(state: GameState): Map<number, { skill: SkillId; perHour: number }[]> {
  const out = new Map<number, { skill: SkillId; perHour: number }[]>();
  const s = deserialize(serialize(state));
  if (!s) return out;
  const before = new Map(s.hirelings.map((h) => [h.id, { ...h.taught }]));
  advance(s, 3600);
  for (const h of s.hirelings) {
    const was = before.get(h.id) ?? {};
    out.set(h.id, (Object.entries(h.taught ?? {}) as [SkillId, number][]).map(([skill, v]) => ({ skill, perHour: v - (was[skill] ?? 0) }))
      .filter((x) => x.perHour >= 1).sort((a, b) => b.perHour - a.perHour));
  }
  return out;
}

/** How far ahead the time left on a hireling's item looks. */
export const ETA_MAX_S = 4 * 3600;
const ETA_STEP_S = 60;
/** What a hireling is making up to: an item and its amount, or a potion and its hours. Null: nothing with an end. */
function aimOf(s: GameState, h: GameState['hirelings'][number]): { key: string; done: boolean } | null {
  if (h.unpaid || h.job?.kind !== 'chain') return null;
  if (h.potion && h.step) return { key: `potion:${h.potion}`, done: potionSeconds(s, h.potion) >= POTION_FULL_H * 3600 };
  const k = isTrade(h.job.chain) ? h.aim : h.job.item;
  if (!k || !h.step) return null;
  const goal = isTrade(h.job.chain) ? h.order ?? goalOf(s, k) : h.chainTarget ?? Infinity;
  // A store counts as full one short of its limit, as it does for the trade.
  return Number.isFinite(goal) ? { key: `${k}:${h.order ?? ''}`, done: have(s, k) >= goal - (ITEMS[k].pool && !h.order ? 1 : 0) - 1e-9 } : null;
}
/**
 * How long until each hireling has stocked what they're on (2026-12-14), from running a copy of the whole game: what you
 * and the others use up counts. `next`: they'll be on something else before it's stocked. Left out: nothing within 4 hours.
 */
export const crewEtas = (state: GameState): Map<number, CrewEta> => finish(crewEtaSteps(state));
export interface CrewEta { s: number; next: boolean }
/** Run one of these to the end at once. The page runs them a little every frame instead (ui/lookahead.ts). */
function finish<T>(steps: Generator<void, T>): T {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}
export function* crewEtaSteps(state: GameState): Generator<void, Map<number, CrewEta>> {
  const out = new Map<number, { s: number; next: boolean }>();
  const s = deserialize(serialize(state));
  const wait = new Map<number, string>();
  for (const h of s?.hirelings ?? []) { const a = aimOf(s!, h); if (a && !a.done) wait.set(h.id, a.key); }
  if (!s) return out;
  for (let t = ETA_STEP_S; wait.size && t <= ETA_MAX_S; t += ETA_STEP_S) {
    yield;
    advance(s, ETA_STEP_S);
    for (const [id, key] of [...wait]) {
      const h = s.hirelings.find((x) => x.id === id);
      const a = h && aimOf(s, h);
      // Done, or on to the next thing: if the last one was stocked when they left it, that's done too.
      const stocked = a?.key === key ? a.done : key.startsWith('potion:') ? potionSeconds(s, key.slice(7) as 'haste') >= POTION_FULL_H * 3600 * 0.97 : have(s, key.split(':')[0] as ItemId) >= (Number(key.split(':')[1]) || goalOf(s, key.split(':')[0] as ItemId)) * 0.97;
      if (a?.key === key && !a.done) continue;
      out.set(id, { s: t, next: !stocked });
      wait.delete(id);
    }
  }
  return out;
}

/** Seconds a Make has left, and how it ends: done, stopped for want of something, or the order came down first. Null: longer than we look. */
export interface MakeEta { s: number | null; end: 'done' | 'short' | 'late' }
const MAKE_ETA_MAX_S = 12 * 3600;
/** How long each Make going on now has left (2026-12-15), yours ('you') and the hirelings', from running a copy of the whole game. */
export const makeEtas = (state: GameState): Map<number | 'you', MakeEta> => finish(makeEtaSteps(state));
export function* makeEtaSteps(state: GameState): Generator<void, Map<number | 'you', MakeEta>> {
  const out = new Map<number | 'you', MakeEta>();
  const s = deserialize(serialize(state));
  if (!s) return out;
  const goal = (who: number | 'you') => (who === 'you' ? s.order : s.hirelings.find((h) => h.id === who)?.make);
  const same = (who: number | 'you', was: string) => { const g = goal(who); return !!g && `${g.act ?? g.id}` === was; };
  const wait = new Map<number | 'you', string>();
  for (const who of ['you' as const, ...s.hirelings.map((h) => h.id)]) { const g = goal(who); if (g) wait.set(who, `${g.act ?? g.id}`); }
  for (let t = ETA_STEP_S; wait.size && t <= MAKE_ETA_MAX_S; t += ETA_STEP_S) {
    yield;
    const newest = s.log[0];
    advance(s, ETA_STEP_S);
    for (const [who, was] of [...wait]) {
      if (same(who, was)) continue;
      // What the log says about it (engine.ts runGoal, completeGoal).
      const name = who === 'you' ? null : s.hirelings.find((h) => h.id === who)?.name.split(' ')[0];
      const i = s.log.indexOf(newest);
      const said = s.log.slice(0, i < 0 ? 20 : i).map((l) => l.msg);
      const stopped = said.some((m) => (name ? m.startsWith(`${name} stopped making`) : m.startsWith('Stopped making')) || (/couldn't build it/.test(m) && m.startsWith(name ?? 'You')));
      out.set(who, { s: t, end: stopped ? 'short' : said.some((m) => /^The order.* came down/.test(m)) ? 'late' : 'done' });
      wait.delete(who);
    }
  }
  for (const who of wait.keys()) out.set(who, { s: null, end: 'done' });
  return out;
}

// ---------- Your own job picker ----------

export interface PlayerJob { id: string; label: string; group: string; job: Job; icon: ItemId | null; note: string; perHour: number }

/** A shorter sample for the picker, which rates every job at once when it opens. */
const PICKER_SAMPLE_S = 900;

/**
 * Everything you could do right now, grouped by skill, each with about how much XP an hour it gives (the skill it
 * trains most, from a short run on a copy of the game). Gathering, crafting, cooking, farming, fighting and exploring.
 */
export function playerJobs(s: GameState): PlayerJob[] {
  return playerJobList(s).map((o) => {
    const r = xpRates(s, o.job, fullStock, PICKER_SAMPLE_S); // ideal: a full stock of inputs (2026-12-05)
    const best = Math.max(0, ...Object.entries(r).filter(([k]) => SKILLS.some((x) => x.id === k) || k === 'agility').map(([, v]) => v ?? 0));
    return { ...o, perHour: best };
  });
}

/** Every job you could start yourself right now, without rates. */
function playerJobList(s: GameState): Omit<PlayerJob, 'perHour'>[] {
  const skillName = (id: string) => SKILLS.find((x) => x.id === id)?.name ?? id;
  const out: Omit<PlayerJob, 'perHour'>[] = [];
  for (const n of NODES) {
    if (nodeLock(s, n)) continue;
    const verb = n.skill === 'mining' ? 'Mine' : n.skill === 'fishing' ? 'Fish' : 'Chop';
    out.push({ id: `gather:${n.id}`, label: `${verb} ${n.name.toLowerCase()}`, group: skillName(n.skill), job: { kind: 'gather', node: n.id, phase: 'out', t: 0 }, icon: n.item, note: `tier ${n.rung}` });
  }
  for (const r of RECIPES) {
    if (recipeLock(s, r)) continue;
    if (r.potion && !canAfford(s, r.inputs)) continue; // only potions you have the ingredients for
    out.push({ id: `craft:${r.id}`, label: r.name, group: skillName(r.skill), job: { kind: 'craft', recipe: r.id, t: 0 }, icon: Object.keys(r.outputs)[0] as ItemId, note: `${skillName(r.skill)} ${r.level}` });
  }
  if (s.buildings.plot) out.push({ id: 'farm', label: 'Tend the farm', group: 'Farming', job: { kind: 'farm', t: 0 }, icon: 'potato', note: 'Plants and harvests your plots' });
  for (const d of DISHES) {
    if (cookLock(s, d)) continue;
    out.push({ id: `cook:${d.id}`, label: `Cook ${ITEMS[d.id].name}`, group: 'Cooking', job: { kind: 'cook', dish: d.id, t: 0 }, icon: d.id, note: `Cooking ${d.level}` });
  }
  for (const e of ENEMIES) {
    if (fightLock(s, e.area)) continue;
    out.push({ id: `fight:${e.area}`, label: `Fight ${e.name.toLowerCase()}s`, group: 'Combat', job: fightJob(e.area), icon: null, note: `Area ${e.area}` });
  }
  for (const a of knownAreas(s)) {
    if (exploreLock(s, a)) continue;
    const f = foraging(s, a);
    out.push({ id: `explore:${a}`, label: f ? `Forage ${areaPlace(a)}` : `Explore ${areaTo(a)}`, group: 'Explore', job: { kind: 'explore', area: a, t: 0 }, icon: a === 1 && f ? 'berries' : null, note: f ? 'Odds and ends' : 'Something new' });
  }
  return out;
}
