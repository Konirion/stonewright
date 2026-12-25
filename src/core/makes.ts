// Make what's missing, for an order or a build: yours or handed to a hireling, and what's held for it meanwhile. No DOM. (Split out of engine.ts, 2026-12-16.)
import { makeable, planMake, type Step } from './chains';
import { fightJob } from './combat';
import { Cost, ItemId, type ProjectId, itemName } from './data';
import { type Worker, type WorkerRules, have, setJob, hirelingRules, itemCap, log, nodeById, playerRules, runWorker, setWorkerJob, startJob } from './engine';
import { orderHooks } from './hooks';
import { active, cropPlans, type CropPlan, growWhy, makeKey, makeTask } from './makecrops';
import { STAGES } from './staged';
import { Commission, GameState, Job } from './state';

// ---------- Held for a Make (2026-12-16) ----------

/** The Make being worked on right now (runGoal): it can use what it holds itself, and what later ones hold. */
let acting: Goal | null = null;
/** Is any Make under way? Asked for nearly every item the crew looks at, and the answer is usually no. */
function making(s: GameState): boolean {
  if (s.order) return true;
  for (const h of s.hirelings) if (h.make) return true;
  return false;
}
const sameCost = (a: Cost, b: Cost): boolean => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k as ItemId] === v);
/**
 * The Makes whose materials the asker has to leave alone: every one a hireling has, and for the crew yours too. While a
 * Make is being worked on, only those started before it, so two that need the same thing finish one after the other.
 * `but`: what's being paid for or handed in. If that's the very thing a Make is for, its materials are there to use.
 */
export function holders(s: GameState, crew = false, but: { cost?: Cost; id?: number } = {}): Goal[] {
  if (!making(s)) return [];
  const crewGoals = s.hirelings.flatMap((h) => (h.make ? [h.make] : []));
  const all = s.order && (crew || acting || s.order.wait) ? [s.order, ...crewGoals] : crewGoals;
  if (acting) {
    const me = all.indexOf(acting), at = acting.at ?? 0;
    return all.filter((g, i) => i !== me && ((g.at ?? 0) < at || ((g.at ?? 0) === at && i < me)));
  }
  return all.filter((g) => !(g.act && but.cost && sameCost(g.need, but.cost)) && !(g.id !== undefined && g.id === but.id));
}
/** How much of an item is held for Makes under way. */
export function held(s: GameState, k: ItemId, crew = false, but?: { cost?: Cost; id?: number }): number {
  if (!making(s)) return 0;
  let n = 0;
  if (acting || but) for (const g of holders(s, crew, but)) n += g.need[k] ?? 0;
  else { // the usual question, asked most: add them up as they are
    if (crew || s.order?.wait) n = s.order?.need[k] ?? 0; // while yours waits for a crop, your own job leaves its materials alone
    for (const h of s.hirelings) n += h.make?.need[k] ?? 0;
  }
  return n;
}
/** What's left of an item after that. */
export const spareOf = (s: GameState, k: ItemId, crew = false): number => Math.max(0, have(s, k) - held(s, k, crew));
/** "Stone is held for the Furnace", when you have enough for `cost` but it's being kept for a Make. Null otherwise. */
export function heldWhy(s: GameState, cost: Cost, crew = false): string | null {
  const gs = holders(s, crew, { cost });
  if (!gs.length) return null;
  for (const [k, v] of Object.entries(cost) as [ItemId, number][]) {
    if (have(s, k) + 1e-9 < v || have(s, k) - held(s, k, crew, { cost }) >= v - 1e-9) continue;
    return `The ${itemName(k, 2).toLowerCase()} you have ${itemName(k, 2) === itemName(k, 1) ? 'is' : 'are'} held for ${gs.find((g) => g.need[k])!.label}`;
  }
  return null;
}

// ---------- Make what's missing: for a board order or a build (2026-12-14) ----------

/**
 * The first thing in `need` you're short of, or null when you have it all. One whose store is full (an earlier Make holds
 * some of it) waits its turn after anything that can be worked on.
 */
const shortOf = (s: GameState, need: Cost): ItemId | null => shorts(s, need)[0] ?? null;
const shorts = (s: GameState, need: Cost): ItemId[] => {
  const short = (Object.entries(need) as [ItemId, number][]).filter(([k, v]) => spareOf(s, k, true) + 1e-9 < v).map(([k]) => k);
  const room = (k: ItemId) => have(s, k) < (itemCap(s, k) ?? Infinity) - 1;
  return [...short.filter(room), ...short.filter((k) => !room(k))];
};

/** Whether there's a step toward an item now, or a crop to wait for, and nothing further back is out of reach. */
function canPlan(s: GameState, k: ItemId, v: number, crew: boolean, owner?: number): boolean {
  const plan: { wait?: ItemId } = {};
  return (!!planMake(s, k, v, 0, owner, !crew, plan) || !!plan.wait) && makeable(s, k, v, !crew);
}

/**
 * Why you (or, with `crew`, a hireling) can't make what's missing from `need` now, or null: something only drops, more
 * than the Storehouse holds, or (for a hireling) it's only out past a boss you haven't beaten.
 */
export function goalLock(s: GameState, need: Cost, crew = false, owner?: number): string | null {
  const short = (Object.entries(need) as [ItemId, number][]).filter(([k, v]) => spareOf(s, k, crew) + 1e-9 < v);
  if (!short.length) return 'You have everything';
  for (const [k, v] of short) {
    const cap = itemCap(s, k);
    if (cap !== null && v > cap + 1e-9) return `Needs more ${itemName(k, 2).toLowerCase()} than your Storehouse holds`;
    if (!canPlan(s, k, v, crew, owner)) return growWhy(s, { [k]: v }, crew, owner) ?? `You can't make ${itemName(k, 2).toLowerCase()} from scratch yet`;
  }
  return growWhy(s, need, crew, owner);
}

/** Why you can't Make for this order now, or null. Bounties aren't made; an order you can already fill needs no Make. */
export function makeLock(s: GameState, c: Commission, crew = false, owner?: number): string | null {
  if (c.bounty) return 'A bounty is beaten, not made';
  if (spareOf(s, c.item, crew) >= c.qty - 1e-9) return 'You have enough';
  const grow = growWhy(s, { [c.item]: c.qty }, crew, owner);
  return grow ?? (canPlan(s, c.item, c.qty, crew, owner) ? null : `You can't make ${itemName(c.item, 2).toLowerCase()} from scratch yet`);
}

type Goal = NonNullable<GameState['order']>;
type GoalSpec = Pick<Goal, 'id' | 'act' | 'label' | 'need' | 'to' | 'plots'>;
const sameGoal = (a: Pick<Goal, 'id' | 'act'> | undefined, b: Pick<Goal, 'id' | 'act'>): boolean =>
  !!a && (b.act ? a.act === b.act : a.id === b.id);
/** Who is already making this, or null (you, or a hireling's first name). */
export function goalMaker(s: GameState, g: Pick<Goal, 'id' | 'act'>): string | null {
  if (sameGoal(s.order, g)) return 'you';
  const h = s.hirelings.find((x) => sameGoal(x.make, g));
  return h ? h.name.split(' ')[0] : null;
}

/** The job to come back to: a trip already turning for home gives its next one. A copy, so a job never holds itself. */
export function headedFor(s: GameState): Job | null {
  const j = s.job;
  if (j && (j.kind === 'gather' || j.kind === 'explore' || j.kind === 'fight') && j.then !== undefined) return j.then && { ...j.then };
  return j && (j.kind === 'fight' ? fightJob(j.area) : { ...j });
}
/** Tend the farm yourself (2026-12-25): once nothing is left to sow or pick, you go back to what you were doing, as after a Make. */
export function tendFarm(s: GameState): void {
  const before = s.job?.kind === 'farm' ? s.job.then ?? null : active(s.order) && !s.order.wait ? s.order.prev : headedFor(s);
  setJob(s, { kind: 'farm', t: 0, then: before && before.kind !== 'farm' ? before : undefined });
}
function beginGoal(s: GameState, o: GoalSpec): void {
  const prev = active(s.order) ? s.order.prev : headedFor(s);
  setWorkerJob(s, null); // out on a trip: walk home first
  s.order = { ...o, prev, goal: null, at: s.time };
}

/**
 * Make for a board order: gather and make whatever is short, step by step (planMake, the same plan a hireling's make
 * job uses), hand the order in, then go back to the job you were on. Picking a job yourself ends it.
 */
export function startOrder(s: GameState, id: number, plots?: number): string | null {
  const c = s.board.list.find((x) => x.id === id);
  if (!c) return 'That commission is gone';
  const why = makeLock(s, c);
  if (why) return why;
  const who = goalMaker(s, { id });
  if (who && who !== 'you') return `${who} is already making it`;
  const label = `${c.qty} ${itemName(c.item, c.qty).toLowerCase()} for the board`;
  beginGoal(s, { id, label, need: { [c.item]: c.qty }, plots });
  log(s, `Making ${label}.`);
  return null;
}

/**
 * Make what's missing for a build (2026-12-14): the same, for every material in its cost; then build it (orderHooks.act
 * runs the build's own action, goals.ts) and go back to the job you were on. `label` names it ("the Furnace"). `to`: for
 * a build with levels (levels.ts), keep going until it's this level (2026-12-16).
 */
export function startGoal(s: GameState, act: string, label: string, need: Cost, to?: number, plots?: number): string | null {
  const why = goalLock(s, need);
  if (why && !(to && why === 'You have everything')) return why;
  const who = goalMaker(s, { act });
  if (who && who !== 'you') return `${who} is already making it`;
  beginGoal(s, { act, label, need: { ...need }, to, plots });
  log(s, `Making what's missing for ${label}.`);
  return null;
}

/**
 * Hand a Make to a hireling (2026-12-14): a board order (`id`) or a build (`act`). They put their own job aside, make
 * it the way they'd make anything (spots past an unbeaten boss stay out of bounds), hand it in or build it, then pick
 * their job up again. Paid at their usual rate.
 */
export function startCrewGoal(s: GameState, hid: number, spec: ({ id: number } | { act: string; label: string; need: Cost; to?: number }) & { plots?: number }): string | null {
  const h = s.hirelings.find((x) => x.id === hid);
  if (!h) return 'No such hireling';
  if (h.unpaid) return `${h.name.split(' ')[0]} won't work unpaid`;
  let g: GoalSpec;
  if ('id' in spec) {
    const c = s.board.list.find((x) => x.id === spec.id);
    if (!c) return 'That commission is gone';
    const why = makeLock(s, c, true, hid);
    if (why) return why;
    g = { id: c.id, label: `${c.qty} ${itemName(c.item, c.qty).toLowerCase()} for the board`, need: { [c.item]: c.qty } };
  } else {
    const why = goalLock(s, spec.need, true, hid);
    if (why && !(spec.to && why === 'You have everything')) return why;
    g = { act: spec.act, label: spec.label, need: { ...spec.need }, to: spec.to };
  }
  const who = goalMaker(s, g);
  if (who && who !== h.name.split(' ')[0]) return who === 'you' ? "You're already making it" : `${who} is already making it`;
  h.make = { ...g, plots: spec.plots, prev: null, goal: null, at: s.time };
  h.step = null; h.stepGoal = null; // their own job plans afresh afterwards
  log(s, `${h.name.split(' ')[0]} is making ${g.act ? `what's missing for ${g.label}` : g.label}.`);
  return null;
}

/** A Make for several levels: point it at the next one. False when it's as high as was asked for. */
function nextUp(s: GameState, o: Goal): boolean {
  const next = o.act && o.to ? orderHooks.level(s, o.act) : null;
  if (!next || next.n > o.to!) return false;
  o.need = { ...next.items };
  o.label = next.label;
  return true;
}
/** You built it yourself (main.ts): whoever was making for it goes on to the next level they were asked for, or back to their job, and what they held is free. */
export function dropGoal(s: GameState, act: string): void {
  if (s.order?.act === act && !nextUp(s, s.order)) finishOrder(s, null);
  const h = s.hirelings.find((x) => x.make?.act === act);
  if (h && !nextUp(s, h.make!)) stopCrewGoal(s, h.id);
}

/** Stop a hireling's Make: they go back to their own job. */
export function stopCrewGoal(s: GameState, hid: number): void {
  const h = s.hirelings.find((x) => x.id === hid);
  if (!h?.make) return;
  h.make = undefined; h.step = null; h.stepGoal = null;
}

/** The job to go back to after a stage: never the building job itself, or it would point back at itself and break the save. */
export const beforeRaise = (j: Job | null | undefined): Job | null => (j?.kind === 'raise' ? beforeRaise(j.then) : j ?? null);
function finishOrder(s: GameState, why: string | null): void {
  const o = s.order!;
  s.order = undefined;
  if (why) log(s, why);
  if (o.wait) return; // you're on your own job already
  if (s.job?.kind === 'raise') { s.job.then = beforeRaise(o.prev); s.job.keep = true; return; } // the stage it was for is started
  setWorkerJob(s, o.prev ? startJob(o.prev) : null);
}

/**
 * Everything is in hand: hand the order in, or build the thing. Returns the line for the log (null: nothing to add), or
 * 'more' when there's another level to make. If that one can't be made, the line says why they stopped there.
 */
function completeGoal(s: GameState, o: Goal, who: string | null): string | null {
  if (o.act) {
    // The price may have changed since it was planned (other planks picked, a book read): make up the difference first.
    const now = o.to ? orderHooks.level(s, o.act) : null;
    if (now && now.n <= o.to! && !sameCost(now.items, o.need)) { nextUp(s, o); return 'more'; }
    const r = orderHooks.act(s, o.act, who), built = o.label;
    if (!r && nextUp(s, o)) {
      const why = orderHooks.levelWhy(s, o.act, !!who);
      return why ? `${who ?? 'You'} built ${built} and stopped there: ${why[0].toLowerCase()}${why.slice(1)}.` : 'more';
    }
    if (!r && o.act.startsWith('project:') && STAGES[o.act.slice(8) as ProjectId]) return null; // a stage logs its own start
    return r ? `${who ? `${who} has` : 'You have'} the materials for ${o.label}, but couldn't build it: ${r[0].toLowerCase()}${r.slice(1)}.` : `${who ?? 'You'} built ${o.label}.`.replace(/^You built/, 'Built');
  }
  const [item, qty] = Object.entries(o.need)[0] as [ItemId, number];
  const name = `${qty} ${itemName(item, qty).toLowerCase()}`;
  const r = orderHooks.deliver(s, o.id!); // logs the delivery itself
  return !r ? null : r.startsWith('Your purse') ? `Your purse is full, so the ${name} wait in the Storehouse for the order.`
    : `The order came down before it could be handed in. You keep the ${name}.`;
}

/**
 * Run a Make for `dt` seconds of the maker's time: plan a step whenever they're at home with nothing on, or a step's goal
 * is met. `w` is you, or a stand-in for a hireling (their step and pack). `done` ends it with a line for the log.
 */
function runGoal(...a: Parameters<typeof workGoal>): number {
  acting = a[2];
  try { return workGoal(...a); } finally { acting = null; }
}
function workGoal(s: GameState, w: Worker, o: Goal, rules: WorkerRules, dt: number, crew: { owner: number; who: string } | null, done: (why: string | null) => void): number {
  let left = dt;
  const what = o.act ? `what's missing for ${o.label}` : o.label;
  const stop = (why: string) => done(crew ? `${crew.who} stopped making ${what}: ${why}` : `Stopped making ${what}: ${why}`);
  for (let guard = 0; left > 1e-9 && guard < 2000; guard++) {
    const homeStep = w.job && (w.job.kind === 'craft' || w.job.kind === 'cook' || w.job.kind === 'farm');
    const next = shortOf(s, o.need);
    // Sitting beside a full store (an earlier Make held it): up again once that's free, or there's something else to fetch.
    if (w.job?.kind === 'gather' && w.job.resting && nodeById(w.job.node).item !== next) w.job = null;
    if (!w.job || (homeStep && o.goal && spareOf(s, o.goal.item) >= o.goal.qty - 1e-9) || (homeStep && !next && w.job.kind !== 'farm')) {
      if (o.id !== undefined && next && !s.board.list.some((c) => c.id === o.id)) { done(`The order for ${o.label.replace(/ for the board$/, '')} came down. You keep what was made.`); return left; }
      // Crops first: they take hours, so sow before anything else, and leave borrowed plots sown.
      if (makeTask(s, o, crew?.owner)) { w.job = { kind: 'farm', t: 0, make: true }; o.goal = null; continue; }
      if (!next) {
        const line = completeGoal(s, o, crew?.who ?? null);
        if (line !== 'more') { done(line); return left; }
        w.job = null; o.goal = null; o.stuck = false;
        continue;
      }
      const plan: { wait?: ItemId } = {};
      const step = nextStep(s, o, crew?.owner, plan);
      if (!step && plan.wait) { o.wait = plan.wait; o.look = undefined; o.goal = null; w.job = null; return left; } // nothing else to do until it's ripe
      if (!step) { stop(`${itemName(next, 2).toLowerCase()} can't be made or gathered now.`); return left; }
      w.job = step.job;
      o.goal = step.goal;
    }
    const slice = Math.min(left, 60);
    // Quiet: a step that runs short is planned again here, so its "Stopped:" line would only be noise in the log.
    const tending = w.job.kind === 'farm';
    const rest = runWorker(s, w, { ...rules, quiet: true }, slice);
    left -= slice - rest;
    if (slice - rest < 1e-9 && !w.job && !tending) { // stopped before doing anything: try another plan once, then give up
      if (o.stuck) { stop('something it needs ran out.'); return left; }
      o.stuck = true;
    } else o.stuck = false;
  }
  return left;
}

/** The first step toward anything it's short of. One that only waits on a crop leaves the others to be worked on. */
function nextStep(s: GameState, o: Goal, owner: number | undefined, plan: { wait?: ItemId }): Step | null {
  for (const k of shorts(s, o.need)) { const step = planMake(s, k, o.need[k]!, 0, owner, owner === undefined, plan); if (step) return step; }
  return null;
}
const LOOK_S = 5;
/** Waiting for a crop: whether there's something to do for it again. Looked at every few seconds. */
function woken(s: GameState, o: Goal, owner?: number): boolean {
  if (s.time < (o.look ?? 0)) return false;
  o.look = s.time + LOOK_S;
  acting = o;
  try {
    const plan: { wait?: ItemId } = {};
    if (makeTask(s, o, owner) || !shorts(s, o.need).length || nextStep(s, o, owner, plan) || !plan.wait) return true;
    o.wait = plan.wait;
    return false;
  } finally { acting = null; }
}
/** The order a Make was for has come down while it waited. */
const cameDown = (s: GameState, o: Goal): string | null =>
  o.id !== undefined && !s.board.list.some((c) => c.id === o.id) ? `The order for ${o.label.replace(/ for the board$/, '')} came down. You keep what was made.` : null;

/** How a Make under way gets its crops, for the wait shown on screen. */
export function makePlans(s: GameState, o: Goal, owner?: number): CropPlan[] {
  acting = o;
  try { return cropPlans(s, o.need, owner !== undefined, owner, makeKey(o), o.plots); } finally { acting = null; }
}

/** A hireling whose Make waits for a crop: back to it once there's something to do, walking home from their own job first. */
export function wakeCrew(s: GameState, h: GameState['hirelings'][number]): void {
  const o = h.make!, down = cameDown(s, o);
  if (down) { h.make = undefined; log(s, down); return; }
  if (!woken(s, o, h.id)) return;
  o.wait = undefined;
  const w: Worker = { job: h.job?.kind === 'chain' ? h.step ?? null : null, pack: h.pack };
  setWorkerJob(w, null, s);
  h.step = w.job; h.stepGoal = null;
}

/** Stop your own Make: one that waits for a crop leaves you on the job you're doing. */
export function stopOrder(s: GameState): void {
  const waits = !!s.order?.wait;
  s.order = undefined;
  if (!waits) setWorkerJob(s, null);
}

/** Your time while making what's missing; anything left over runs the job you went back to. */
export function runOrder(s: GameState, dt: number): void {
  const o = s.order!;
  if (o.wait) {
    const down = cameDown(s, o), j = s.job;
    if (down) finishOrder(s, down);
    // Not in the middle of building a stage, or a fight with a boss.
    if (down || j?.kind === 'raise' || (j?.kind === 'fight' && j.boss) || !woken(s, o)) { runWorker(s, s, playerRules(s), dt); return; }
    o.prev = headedFor(s);
    o.wait = undefined;
    setWorkerJob(s, null);
  }
  let finished = false;
  const left = runGoal(s, s, s.order!, playerRules(s), dt, null, (why) => { finished = true; finishOrder(s, why); });
  if (!finished && o.wait) setWorkerJob(s, o.prev ? startJob(o.prev) : null); // back to your own job while it grows
  if ((finished || o.wait) && left > 1e-9) runWorker(s, s, playerRules(s), left);
}

/** A hireling's time while making for you (startCrewGoal). */
export function runCrewGoal(s: GameState, h: GameState['hirelings'][number], dt: number): void {
  const w: Worker = { job: h.step ?? null, pack: h.pack };
  const who = h.name.split(' ')[0];
  runGoal(s, w, h.make!, { ...hirelingRules(s, s.hirelings.indexOf(h), true), make: true }, dt, { owner: h.id, who }, (why) => {
    h.make = undefined; w.job = null;
    if (why) log(s, why);
  });
  h.pack = w.pack;
  h.step = w.job; h.stepGoal = null;
}
