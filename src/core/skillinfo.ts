// Skill details (the skill sheet): how fast a skill is levelling, how to train it, and the next levels that bring
// something new. Rates come from running a copy of the game, so walking, hauling and every bonus are counted
// without being listed. Unlocks are only levels, never what they are (design preferences: keep it obscured).
import { CROPS, DISHES, ENEMIES, METALS, NODES, RECIPES, SKILLS, type SkillId } from './data';
import { level, setJob } from './engine';
import { xpForLevel } from './formulas';
import { hirelingJobs } from './hirelings';
import { fightJob, fightLock } from './combat';
import { deserialize, serialize, type GameState, type Job } from './state';
import { advance } from './town';

/** How long a rate sample runs. Long enough to include a few trips, short enough to run on a tap. */
const SAMPLE_S = 1800;

/** XP an hour for every skill, from running `job` (or your current job) for a while on a copy of the game. */
export function xpRates(state: GameState, job?: Job | null, setup?: (s: GameState) => void): Partial<Record<SkillId, number>> {
  const s = deserialize(serialize(state));
  if (!s) return {};
  if (job !== undefined) setJob(s, job);
  setup?.(s);
  if (!s.job) return {};
  const before = { ...s.xp };
  advance(s, SAMPLE_S);
  const out: Partial<Record<SkillId, number>> = {};
  for (const k of SKILLS) {
    const d = s.xp[k.id] - before[k.id];
    if (d > 1e-6) out[k.id] = (d / SAMPLE_S) * 3600;
  }
  return out;
}

/** The skill your current job trains most, and how fast. Null when idle or nothing gains XP. */
export function trainingNow(state: GameState): { skill: SkillId; perHour: number } | null {
  const r = xpRates(state);
  const best = (Object.entries(r) as [SkillId, number][]).sort((a, b) => b[1] - a[1])[0];
  return best ? { skill: best[0], perHour: best[1] } : null;
}

/** Seconds until the next level at `perHour`. */
export const timeToLevel = (state: GameState, skill: SkillId, perHour: number): number =>
  perHour > 0 ? ((xpForLevel(level(state, skill) + 1) - state.xp[skill]) / perHour) * 3600 : Infinity;

/** Which skill a job trains, for picking candidates. */
function jobSkill(job: Job): SkillId | null {
  if (job.kind === 'gather') return NODES.find((n) => n.id === job.node)?.skill ?? null;
  if (job.kind === 'craft') return RECIPES.find((r) => r.id === job.recipe)?.skill ?? null;
  if (job.kind === 'cook') return 'cooking';
  if (job.kind === 'farm') return 'farming';
  return null;
}

/** Up to three things you could do right now to train `skill`, most XP an hour first. */
export function howToTrain(state: GameState, skill: SkillId, max = 3): { label: string; perHour: number }[] {
  const options: { label: string; job: Job; setup?: (s: GameState) => void }[] = [];
  if (skill === 'attack' || skill === 'defence') {
    const style = skill === 'attack' ? 'accurate' : 'defensive';
    for (const e of ENEMIES) if (!fightLock(state, e.area)) options.push({ label: `Fight ${e.name.toLowerCase()}s`, job: fightJob(e.area), setup: (s) => { s.style = style; } });
  } else {
    for (const o of hirelingJobs(state)) if (o.job.kind !== 'chain' && jobSkill(o.job) === skill) options.push({ label: o.label, job: o.job });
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
