// Hirelings, Leadership and achievements. Design doc: "Hirelings, Leadership and achievements". No DOM.
import { findDish } from './lookup';
import { perk } from './perks';
import { DISHES, ITEMS, ItemId, HALLS, METALS, NODES, PROJECTS, RECIPES, SKILLS, itemName } from './data';
import { canAfford, held, addLeadership, chainLock, crewLock, hint, itemKnown, cookLock, fedBonusFor, have, hirelingRate, leadershipLevel, level, log, nodeLock, pay, recipeLock, setWorkerJob, WAGE_TIER_STEP, type Worker } from './engine';
import { hallsDone } from './halls';
import { GameState, Hireling, Job } from './state';
import { TRADES } from './trades';
import { hasHeirloom, heirloomLevel, heirloomWage } from './legacy';
import { SECRETS } from './journal';
import { challengeOn } from './challenges';
import { smokeDays } from './outposts';

// ---------- Achievements ----------

export interface AchievementDef {
  id: string; name: string; desc: string; xp: number;
  /** Current progress and goal, for the progress bar. */
  progress: (s: GameState) => [number, number];
}

const totalLevel = (s: GameState) => SKILLS.reduce((a, k) => a + level(s, k.id), 0);
const skillsAt = (s: GameState, lv: number) => SKILLS.filter((k) => level(s, k.id) >= lv).length;
const maxSkill = (s: GameState) => Math.max(...SKILLS.map((k) => level(s, k.id)));

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'firstDeal', name: 'First Deal', desc: 'Deliver a commission', xp: 50, progress: (s) => [s.stats.commissions, 1] },
  { id: 'regularSupplier', name: 'Regular Supplier', desc: 'Deliver 25 commissions', xp: 300, progress: (s) => [s.stats.commissions, 25] },
  { id: 'trustedName', name: 'Trusted Name', desc: 'Deliver 250 commissions', xp: 3000, progress: (s) => [s.stats.commissions, 250] },
  { id: 'hallkeeper', name: 'Keeper of the Halls', desc: 'Restore all six halls at Emberfall in one run', xp: 3000, progress: (s) => [hallsDone(s), HALLS.length] },
  ...METALS.map((m) => ({
    // The last metal has no next age: its achievement is for finishing its quest.
    id: `trial-${m.id}`, name: METALS[METALS.indexOf(m) + 1] ? `${METALS[METALS.indexOf(m) + 1].name} age` : 'The old forge', desc: METALS[METALS.indexOf(m) + 1] ? `Open the ${METALS[METALS.indexOf(m) + 1].name} age` : `Finish the ${m.name} quest`, xp: 100 * 2 ** (m.rung - 1),
    progress: (s: GameState): [number, number] => [s.trials.includes(m.id) ? 1 : 0, 1],
  })),
  // The ending (plan: The Last Seam).
  { id: 'stonewright', name: 'Stonewright', desc: 'Finish the Last Seam quest and the Masterwork', xp: 100000, progress: (s) => [s.trials.includes('lastSeam') ? 1 : 0, 1] },
  { id: 'builder', name: 'Builder', desc: 'Build the Inn', xp: 50, progress: (s) => [Math.min(1, s.inn), 1] },
  { id: 'sawyer', name: 'Sawyer', desc: 'Saw 1,000 planks', xp: 200, progress: (s) => [s.stats.planks, 1000] },
  { id: 'longHaul', name: 'Long Haul', desc: 'Walk 1,000 trips', xp: 300, progress: (s) => [s.stats.trips, 1000] },
  { id: 'apprentice', name: 'Apprentice', desc: 'Reach total level 100', xp: 200, progress: (s) => [totalLevel(s), 100] },
  { id: 'journeyman', name: 'Journeyman', desc: 'Get five skills to level 50', xp: 5000, progress: (s) => [skillsAt(s, 50), 5] },
  { id: 'master', name: 'Master', desc: 'Get any skill to level 99', xp: 20000, progress: (s) => [maxSkill(s), 99] },
  { id: 'employer', name: 'Employer', desc: 'Hire your first hireling', xp: 100, progress: (s) => [s.hirelings.length, 1] },
  { id: 'fullHouse', name: 'Full House', desc: 'Have 5 hirelings', xp: 10000, progress: (s) => [s.hirelings.length, 5] },
  { id: 'greenThumb', name: 'Green Thumb', desc: 'Harvest 500 crops', xp: 300, progress: (s) => [s.stats.crops, 500] },
  { id: 'angler', name: 'Angler', desc: 'Catch 500 fish', xp: 300, progress: (s) => [s.stats.fish, 500] },
  { id: 'chef', name: 'Chef', desc: 'Cook 250 dishes', xp: 300, progress: (s) => [s.stats.dishes, 250] },
  { id: 'pathfinder', name: 'Pathfinder', desc: 'Take 100 shortcuts', xp: 300, progress: (s) => [s.stats.shortcuts ?? 0, 100] },
  { id: 'collector', name: 'Collector', desc: 'Display 3 gear sets in the trophy hall', xp: 1000, progress: (s) => [s.trophies.length, 3] },
  // The four town buildings (fixed 2026-12-01: it used to count any four projects, age projects and area builds too).
  { id: 'townBuilder', name: 'Town Builder', desc: "Build the foreman's office, the trophy hall, the market hall and the bunkhouse", xp: 2000,
    progress: (s) => [(['foreman', 'trophyHall', 'marketHall', 'bunkhouse'] as const).filter((p) => s.projects.includes(p)).length, 4] },
  // Challenge runs (2026-12-01): finish one, then all of them.
  { id: 'hardRoad', name: 'The Hard Road', desc: 'Finish a challenge run', xp: 5000, progress: (s) => [Math.min(1, s.legacy.challengesDone?.length ?? 0), 1] },
  { id: 'allChallenges', name: 'Glutton for Punishment', desc: 'Finish every challenge run', xp: 50000, progress: () => [0, 1] }, // out of reach, so hidden, while most challenges are shelved (2026-12-15)
  // Every secret in the game (2026-12-01). It shows once you've found your first.
  { id: 'allSecrets', name: 'Keeper of Secrets', desc: 'Find every secret', xp: 20000, progress: (s) => [s.secrets.filter((x) => x in SECRETS).length, Object.keys(SECRETS).length] },
  { id: 'yearOne', name: 'Year One', desc: 'Reach Year 2 on the calendar', xp: 500, progress: (s) => [Math.floor(s.time / (1200 * 365)), 1] },
];

export function checkAchievements(s: GameState): void {
  for (const a of ACHIEVEMENTS) {
    if (s.achievements.includes(a.id)) continue;
    const [cur, goal] = a.progress(s);
    if (cur < goal) continue;
    s.achievements.push(a.id);
    log(s, `Achievement: ${a.name}.`);
    addLeadership(s, a.xp);
    if (a.id === 'regularSupplier') hint(s, "A trader at the market offers to work for you, if you can spare a hireling: they hand in orders while you're away and sell what overflows your full stores.");
  }
}

// ---------- Hireling slots ----------

export interface SlotDef { achievement: string; achievementName: string; leadership: number; fee: number; inn?: number; bunkhouse?: number }

/** Every slot needs an achievement, a Leadership level and a fee: crowns bind first, Leadership in the middle, achievements last. */
export const SLOTS: SlotDef[] = [
  { achievement: 'firstDeal', achievementName: 'First Deal', leadership: 2, fee: 400, inn: 1 },
  // Each gate names the project that opens the age, not the age (2026-11-30): it's what you actually build.
  { achievement: 'trial-iron', achievementName: 'Build the blast furnace', leadership: 12, fee: 1000, inn: 3 },
  // Slot 3 moved from the island ferry to the river bridge (2026-12-02): test players were 150+ hours between their
  // second and third hireling. The Bunkhouse (firebricks) still keeps it in the Titanium age.
  // Fee 3,000 → 2,000 (2026-12-06): the Titanium age asked for 9,000 crowns (this fee, the Bunkhouse and the ferry)
  // against a 3,000 purse, and the third hireling came anywhere from hour 68 to 172 in the sims.
  { achievement: 'trial-steel', achievementName: 'Build the river bridge', leadership: 30, fee: 2000, bunkhouse: 1 },
  // Slot 4 (balance review 2026-11-28): the Cobalt trial and the bunkhouse extension, instead of Journeyman and a Bunkhouse level that didn't exist.
  // Fee 12,000 → 8,000 (2026-12-18): more than the purse held by then. In the sims the fourth hireling came about 150
  // hours after the Bunkhouse extension; now about 30.
  { achievement: 'trial-cobalt', achievementName: 'Stabilise the high pass', leadership: 50, fee: 8000, bunkhouse: 2 },
  { achievement: 'trial-mithril', achievementName: 'Build the ash road', leadership: 70, fee: 25000, bunkhouse: 3 },
];

export interface Gate { label: string; met: boolean; /** Where to find it, while it isn't met. */ hint?: string }

/** What you've never held of a town project's materials, while that keeps it hidden in Town ([] once it shows). */
export function missingToShow(s: GameState, id: (typeof PROJECTS)[number]['id']): ItemId[] {
  const p = PROJECTS.find((x) => x.id === id)!;
  if (s.revealed.includes(`proj:${id}`)) return [];
  return (Object.keys(p.items) as ItemId[]).filter((k) => have(s, k) <= 0 && (s.tally[k] ?? 0) <= 0);
}

export function missingList(s: GameState, missing: ItemId[]): string {
  const names = missing.map((k) => itemKnown(s, k) ? itemName(k, 2).toLowerCase() : "materials you haven't found yet");
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
}

/**
 * The bunkhouse the next hireling slot needs, while it's still hidden in Town (2026-12-03): Town shows a placeholder
 * for it that says what to make. Null when there's no such project, it's built or it already shows.
 */
export function hiddenSlotProject(s: GameState): { id: 'bunkhouse' | 'bunkhouse2' | 'bunkhouse3'; missing: ItemId[] } | null {
  const i = s.hirelings.length;
  const d = SLOTS[i];
  const id = d && ([, 'bunkhouse', 'bunkhouse2', 'bunkhouse3'] as const)[d.bunkhouse ?? 0];
  if (!id || s.projects.includes(id) || !slotGates(s, i)[0].met) return null;
  const p = PROJECTS.find((x) => x.id === id)!;
  if (p.requires && !s.projects.includes(p.requires)) return null;
  const missing = missingToShow(s, id);
  return missing.length ? { id, missing } : null;
}

/** An age's project has to be built in this run: achievements are kept through retirement, and used to leave the slot's gate met (2026-12-15). */
const gateMet = (s: GameState, d: SlotDef): boolean => (d.achievement.startsWith('trial-') ? s.trials.includes(d.achievement.slice(6)) : s.achievements.includes(d.achievement));

/** The gates for slot i (0-based), excluding the fee. */
export function slotGates(s: GameState, i: number): Gate[] {
  const d = SLOTS[i];
  const gates: Gate[] = [
    { label: d.achievementName, met: gateMet(s, d) },
    { label: `Leadership ${d.leadership}`, met: leadershipLevel(s) >= d.leadership },
  ];
  if (d.inn) gates.push({ label: `Inn level ${d.inn}`, met: s.inn >= d.inn });
  const bunk = ([, 'bunkhouse', 'bunkhouse2', 'bunkhouse3'] as const)[d.bunkhouse ?? 0];
  const bunkName = ['', 'Bunkhouse', 'Bunkhouse extension', 'Bunkhouse yew wing'][d.bunkhouse ?? 0];
  // While it's still hidden in Town it reads ??? (2026-12-03); Town has a placeholder that says what it needs.
  const hidden = bunk && !s.projects.includes(bunk) && (PROJECTS.find((x) => x.id === bunk)!.requires && !s.projects.includes(PROJECTS.find((x) => x.id === bunk)!.requires!) || missingToShow(s, bunk).length > 0);
  if (bunk) gates.push({ label: hidden ? '???' : bunkName, met: s.projects.includes(bunk) });
  return gates;
}

export const slotOpen = (s: GameState, i: number): boolean => i < SLOTS.length && slotGates(s, i).every((g) => g.met);

// ---------- Applicants ----------

const NAMES = [
  'Ada Fenwick', 'Bram Holloway', 'Cass Merriweather', 'Dov Ashgrove', 'Elsie Thorn', 'Fenn Oakhart', 'Greta Vale',
  'Hollis Brack', 'Ines Marrow', 'Jory Pell', 'Kit Larkspur', 'Lio Stannard', 'Mabry Coyle', 'Nell Ridley',
  'Oskar Fell', 'Pim Haddow', 'Quill Ambry', 'Rosa Kettle', 'Sully Grange', 'Tamsin Rook',
];
const STORIES = [
  'left the quarries down south and wants steadier work',
  'grew up hauling nets and has a strong back',
  'apprenticed at a forge until it burned down',
  'is saving for a plot of land',
  'walked in from the coast looking for work',
  'used to chop wood for the Inn',
  'is the youngest of nine and used to hard work',
  'worked a mine in the mountains for ten years',
];

function rand(s: GameState, salt: number): number {
  let t = (s.seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Post an applicant at the Inn when the next slot's gates are met and you have the crowns for the fee
 *  (the fee check added 2026-12-03: applicants used to wait at the Inn before you could pay them). */
export function checkApplicant(s: GameState, refreshIdx: number): void {
  const i = s.hirelings.length;
  if (challengeOn(s, 'lone')) return; // One Pair of Hands: no one comes asking
  if (s.applicant || refreshIdx < s.applicantWait || !slotOpen(s, i)) return;
  if (s.crowns < (freeHiresLeft(s) > 0 ? 0 : SLOTS[i].fee)) return;
  const salt = s.nextHirelingId * 97 + refreshIdx;
  const taken = new Set(s.hirelings.map((h) => h.name));
  const free = NAMES.filter((n) => !taken.has(n));
  const name = free[Math.floor(rand(s, salt) * free.length)];
  const story = STORIES[Math.floor(rand(s, salt + 1) * STORIES.length)];
  s.applicant = { name, story, slot: i };
  log(s, `${name} is asking for work at the Inn.`);
  remindApplicant(s);
}

/** Once, when you have the crowns to hire the person waiting at the Inn (on arrival or a later morning). */
export function remindApplicant(s: GameState): void {
  const a = s.applicant;
  if (!a || a.told || hireLock(s)) return;
  a.told = true;
  log(s, `${a.name} is still waiting at the Inn, and you have the crowns to hire them.`);
}

/** The applicant shows (card, tab dot) only while you can hire them: a free slot and the crowns for the fee. */
export const applicantShown = (s: GameState): boolean => !!s.applicant && !hireLock(s);

export function hireLock(s: GameState): string | null {
  if (challengeOn(s, 'lone')) return 'No hirelings on a One Pair of Hands run';
  if (!s.applicant) return 'No one is asking for work';
  if (!slotOpen(s, s.applicant.slot)) return 'The slot is no longer open';
  const fee = hireFee(s);
  if (s.crowns < fee) return `Needs ${fee.toLocaleString()} crowns`;
  return null;
}

/** The fee for the applicant waiting now: waived once a run with the "A word at the Inn" heirloom. */
/** A word at the Inn: the first n hirelings of a run come without a fee (n is its level; level 5 is every one). */
const freeHiresLeft = (s: GameState): number => { const lv = heirloomLevel(s, 'freeHire'); return lv >= 5 ? Infinity : lv - (s.freeHires ?? (s.freeHireUsed ? 1 : 0)); };
export const hireFee = (s: GameState): number => (!s.applicant ? 0 : freeHiresLeft(s) > 0 ? 0 : SLOTS[s.applicant.slot].fee);

export function hire(s: GameState): string | null {
  const lock = hireLock(s);
  if (lock) return lock;
  const a = s.applicant!;
  const fee = hireFee(s);
  if (fee === 0 && hasHeirloom(s, 'freeHire')) { s.freeHireUsed = true; s.freeHires = (s.freeHires ?? 0) + 1; }
  s.crowns -= fee;
  const h: Hireling = { id: s.nextHirelingId++, name: a.name, story: a.story, job: null, pack: {}, unpaid: false };
  s.hirelings.push(h);
  s.applicant = null;
  log(s, `Hired ${h.name}. Give them a job.`);
  checkAchievements(s);
  return null;
}

/** Turn an applicant away. Another comes at the next morning. */
export function turnAway(s: GameState, refreshIdx: number): void {
  if (!s.applicant) return;
  log(s, `You turned ${s.applicant.name} away.`);
  s.applicant = null;
  s.applicantWait = (Math.floor(refreshIdx / 2) + 1) * 2;
}

// ---------- Jobs and wages ----------

/** Jobs a hireling can take: anything you could start yourself right now. */
export function hirelingJobs(s: GameState): { id: string; label: string; job: Job }[] {
  const out: { id: string; label: string; job: Job }[] = [];
  for (const n of NODES) {
    if (nodeLock(s, n) || crewLock(s, n)) continue; // not behind an unbeaten boss (2026-12-07)
    const verb = n.skill === 'mining' ? 'Mine' : n.skill === 'fishing' ? 'Fish' : 'Chop';
    out.push({ id: `gather:${n.id}`, label: `${verb} ${n.name.toLowerCase()}`, job: { kind: 'gather', node: n.id, phase: 'out', t: 0 } });
  }
  if (s.buildings.plot) out.push({ id: 'farm', label: 'Tend the farm', job: { kind: 'farm', t: 0 } });
  // With the foreman's office, cooking and crafting jobs make the product from scratch: the hireling gathers and
  // makes whatever it needs. Before it, they work the one step you pick and stop when its inputs run out.
  const make = !chainLock(s, 'make');
  const mk = (item: ItemId, label: string): { id: string; label: string; job: Job } =>
    ({ id: `chain:make:${item}`, label, job: { kind: 'chain', chain: 'make', item, t: 0 } });
  for (const d of DISHES) {
    if (cookLock(s, d)) continue;
    out.push(make ? mk(d.id, `Cook ${ITEMS[d.id].name}`) : { id: `cook:${d.id}`, label: `Cook ${ITEMS[d.id].name}`, job: { kind: 'cook', dish: d.id, t: 0 } });
  }
  const made = new Set<ItemId>();
  for (const r of RECIPES) {
    if (recipeLock(s, r)) continue;
    if (r.potion) { // 25 of them: only the ones you have the ingredients for
      if (canAfford(s, r.inputs)) out.push({ id: `craft:${r.id}`, label: r.name, job: { kind: 'craft', recipe: r.id, t: 0 } });
      continue;
    }
    const item = Object.keys(r.outputs)[0] as ItemId;
    if (!make) { out.push({ id: `craft:${r.id}`, label: r.name, job: { kind: 'craft', recipe: r.id, t: 0 } }); continue; }
    if (made.has(item)) continue; // one make job per product (the rough-gem recipe is a fallback, not a job)
    made.add(item);
    out.push(mk(item, r.name.replace(/ \(rough [a-z]+\)$/, '')));
  }
  // Trades (trades.ts): keep a bundle of skills stocked. Offered from the first hireling.
  for (const t of TRADES) if (!chainLock(s, t.id)) out.push({ id: `chain:${t.id}`, label: t.name, job: { kind: 'chain', chain: t.id, t: 0 } });
  if (!chainLock(s, 'kitchen')) out.unshift({ id: 'chain:kitchen', label: 'Kitchen hand', job: { kind: 'chain', chain: 'kitchen', t: 0 } });
  if (s.achievements.includes('regularSupplier')) {
    out.unshift({ id: 'trade', label: "Trader", job: { kind: 'trade', t: 0 } });
  }
  return out;
}

export const jobId = (job: Job | null): string =>
  !job ? '' : job.kind === 'gather' ? `gather:${job.node}` : job.kind === 'craft' ? `craft:${job.recipe}`
    : job.kind === 'cook' ? `cook:${job.dish}`
      : job.kind === 'chain' ? `chain:${job.chain}${job.item ? `:${job.item}` : ''}` : job.kind;

/** The job a worker is heading for: a gatherer or fighter walks home first, carrying the new job in `then`. */
export const queuedJob = (job: Job | null): Job | null =>
  job && (job.kind === 'gather' || job.kind === 'fight') && job.then !== undefined ? job.then : job;

export function assign(s: GameState, hirelingId: number, id: string): string | null {
  const h = s.hirelings.find((x) => x.id === hirelingId);
  if (!h) return 'No such hireling';
  if (!id) { setWorkerJob(h, null, s); return null; }
  const opt = hirelingJobs(s).find((o) => o.id === id);
  if (!opt) return 'That job is locked';
  if (jobId(opt.job) !== jobId(h.job)) {
    h.aim = undefined;
    h.chainTarget = undefined; // a new product starts at its own default
    // The old job's step ends too (2026-12-03): a trip out turns for home and deposits, a craft stops. It used to
    // run on, so a hireling moved from planks to steel kept chopping logs, or kept sawing until the logs ran out.
    if (h.step) {
      const w: Worker = { job: h.step, pack: h.pack };
      setWorkerJob(w, null, s);
      h.step = w.job; h.pack = w.pack; h.stepGoal = null;
    }
  }
  setWorkerJob(h, opt.job, s);
  return null;
}

/** One dish keeps a hireling fed for this many in-game days (tuned by tests/hireling-sim.test.ts). */
export const MEAL_DAYS = 2;

/** Until a Kitchen exists, hirelings eat at the Inn and wages are 1.5×. */
export const BOARD_MULT_NO_KITCHEN = 1.5;

/**
 * Wage per in-game day: 30% of the crown value of a day of their work (1 crown = 10 s of work).
 * Without food from your Kitchen they eat at the Inn and the wage is 1.5×.
 */
export function dailyWage(s: GameState, fed = false, tier = 1): number {
  return Math.round(0.3 * hirelingRate(s) * (1200 / 10) * (fed ? 1 : BOARD_MULT_NO_KITCHEN) * WAGE_TIER_STEP ** (tier - 1));
}

/**
 * The tier today's wage is billed at: the average of the work they've done today, by time (2026-12-14). It was their best
 * job of the day, so a minute on titanium cost a whole day of titanium pay, and a trade moves about all day.
 */
export const wageTier = (h: Hireling): number =>
  h.dayS ? 1 + Math.log((h.dayPay ?? h.dayS) / h.dayS) / Math.log(WAGE_TIER_STEP) : h.dayTier ?? 1;

/** The dish a hireling eats today: the best one in the Storehouse (biggest work bonus), once you have a Kitchen. */
export function mealFor(s: GameState, last?: ItemId): ItemId | null {
  if (!s.buildings.kitchen) return null;
  const options = DISHES.filter((d) => d.station !== 'firepit' && have(s, d.id) - held(s, d.id, true) >= 1).sort((a, b) => b.level - a.level); // grilled fish isn't a meal
  // Prefer the best dish that's different from their last meal, for the variety bonus.
  return (options.find((d) => d.id !== last) ?? options[0])?.id ?? null;
}

/** A meal that differs from the hireling's previous one adds this many points of rate. */
export const VARIETY_BONUS = 0.02;

/** Pay every hireling's wage for one day, each morning: each eats one of your dishes if there is one. */
/** A loyal hand (an heirloom) takes no wage until the smithy is built (2026-12-15): a new run has no crowns yet, and their wage held it back. */
export const worksFree = (s: GameState, h: Hireling): boolean => !!h.kept && !s.trials.includes('bronze');
/** What this hireling costs today. */
export const wageFor = (s: GameState, h: Hireling, fed = false, tier = wageTier(h)): number => (worksFree(s, h) ? 0 : Math.round(dailyWage(s, fed, tier) * heirloomWage(s)));
export function payWages(s: GameState): void {
  let hungry = 0;
  const sameDish: string[] = []; // who ate the same dish again: one line for all of them (2026-12-02)
  for (const h of s.hirelings) {
    // A dish lasts MEAL_DAYS days: between meals the hireling stays fed on the last one.
    const tier = wageTier(h);
    h.dayTier = h.dayS = h.dayPay = undefined; // a new day's bill starts from the next job they work
    if ((h.fedDays ?? 0) > 1 - 1e-9 && h.fedBonus) {
      const wage = wageFor(s, h, true, tier);
      if (s.crowns >= wage) {
        s.crowns -= wage;
        h.fedDays = (h.fedDays ?? 0) - 1;
        s.stats.mealSavings = (s.stats.mealSavings ?? 0) + wageFor(s, h, false, tier) - wage;
        if (h.unpaid) log(s, `${h.name} is paid and back at work.`);
        h.unpaid = false;
        continue;
      }
    }
    const meal = mealFor(s, h.lastMeal);
    const wage = wageFor(s, h, !!meal, tier);
    if (s.crowns >= wage) {
      const varied = !!meal && !!h.lastMeal && meal !== h.lastMeal;
      const wasFed = !!h.fedBonus;
      h.fedBonus = meal ? fedBonusFor(findDish(meal)!) + (varied ? VARIETY_BONUS : 0) : 0;
      h.fedDays = meal ? Math.max(0, h.fedDays ?? 0) + (MEAL_DAYS + smokeDays(s)) * (1 + perk(s, 'food')) - 1 : 0; // a cook stretches meals: the part of a day left over counts towards the next
      if (meal && !wasFed) hint(s, `${h.name} works harder after a proper meal.`);
      if (varied) hint(s, `${h.name} is excited to eat ${ITEMS[meal!].name.toLowerCase()} for a change.`);
      if (meal && h.lastMeal === meal) sameDish.push(h.name.split(' ')[0]);
      if (meal) h.lastMeal = meal;
      if (!meal && s.buildings.kitchen) hint(s, `${h.name} ate at the Inn and grumbles about the prices.`);
      if (meal) {
        pay(s, { [meal]: 1 });
        s.stats.meals = (s.stats.meals ?? 0) + 1;
        s.stats.mealSavings = (s.stats.mealSavings ?? 0) + wageFor(s, h, false, tier) - wage;
      }
      else if (s.buildings.kitchen) hungry++;
      s.crowns -= wage;
      if (h.unpaid) log(s, `${h.name} is paid and back at work.`);
      h.unpaid = false;
    } else if (!h.unpaid) {
      h.dayTier = tier; // still owed at that rate
      h.unpaid = true;
      log(s, `${h.name} refuses to pick up a tool until they're paid.`);
    }
  }
  // The same dish again: one line for the whole crew, and at most every third day, so it doesn't fill the log.
  const day = Math.floor(s.time / 1200);
  if (sameDish.length && day - (s.tally.sameDishDay ?? -99) >= 3) {
    s.tally.sameDishDay = day;
    const who = sameDish.length === 1 ? sameDish[0] : `${sameDish.slice(0, -1).join(', ')} and ${sameDish[sameDish.length - 1]}`;
    hint(s, `${who} ${sameDish.length === 1 ? 'is' : 'are'} tired of the same dish. A different one each time makes them work a little harder.`);
  }
}

/** Pay every unpaid hireling, cheapest first, while the crowns last. */
export function payAll(s: GameState): string | null {
  const unpaid = s.hirelings.filter((h) => h.unpaid).sort((a, b) => wageFor(s, a, !!mealFor(s)) - wageFor(s, b, !!mealFor(s)));
  if (!unpaid.length) return null;
  for (const h of unpaid) if (payNow(s, h.id)) break;
  return unpaid.some((h) => h.unpaid) ? 'Not enough crowns for everyone' : null;
}
export function payNow(s: GameState, hirelingId: number): string | null {
  const h = s.hirelings.find((x) => x.id === hirelingId);
  if (!h || !h.unpaid) return null;
  const wage = wageFor(s, h, !!mealFor(s));
  if (s.crowns < wage) return `Needs ${wage} crowns`;
  s.crowns -= wage;
  h.dayTier = undefined;
  h.unpaid = false;
  log(s, `${h.name} is paid and back at work.`);
  return null;
}
