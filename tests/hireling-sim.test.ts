// Hireling simulation: a scripted player plays the real rules (commissions, Inn, hiring, wages) and we record when
// each hireling slot's gates are met. Run: npx vitest run tests/hireling-sim.test.ts
import { raiseProject } from './raise';
import { afterAll, beforeAll, expect, it } from 'vitest';

// PROF=<file>: write a CPU profile of this file's runs (2026-12-06), for speeding the sims up. Node's modules are
// loaded at run time (the tests have no Node types).
const PROF_FILE = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PROF;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let profiler: any = null;
beforeAll(async () => {
  if (!PROF_FILE) return;
  const { Session } = await import(/* @vite-ignore */ 'node:inspector' as string);
  profiler = new Session(); profiler.connect(); profiler.post('Profiler.enable'); profiler.post('Profiler.start');
});
afterAll(async () => {
  if (!profiler) return;
  const { writeFileSync } = await import(/* @vite-ignore */ 'node:fs' as string);
  await new Promise<void>((done) => profiler.post('Profiler.stop', (_e: unknown, r: { profile: unknown }) => { writeFileSync(PROF_FILE!, JSON.stringify(r.profile)); done(); }));
});
import {
  agilityLevel, build, buyBed, canAfford, chainLock, craftPack, craftRing, wearRing, cookLock, cookShort, craftFishTool, craftTool, dishById, have, itemCap, leadershipLevel, level,
  nodeById, nodeLock, recipeById, recipeLock, recipeShort, setBedCrop as setBedCrop_, setJob, upgradeStorehouse, cropToolTier, toolCraftLock,
  enchantBonus, enchantLock, magicTier, rawOfTier, ringLock, setRite, setAltar, setBuff, upgradeAltar, upgradeRing,
} from '../src/core/engine';
import { RINGS, type RingId, altarCost } from '../src/core/data';
import { BUILDINGS, DISHES, ITEMS, ItemId, NODES, type NodeDef, METALS, TOOL_HANDLE_PLANKS, TOOL_WOOD, PROJECTS, ProjectId, RECIPES, bedCost, innCost, maxBeds, roadCost, storehouseCost } from '../src/core/data';
import { SLOTS, assign, hire, slotGates } from '../src/core/hirelings';
import { GameState, newGame } from '../src/core/state';
import { areaMetal, armourShort, bossReadyLevel, combatLevel, equip, fightJob, fightLock, strengthLevel } from '../src/core/combat';
import { ENEMIES } from '../src/core/data';
import { STORE_BUILDINGS, buildStore, storeCost, storeLock } from '../src/core/works';
import { RESEARCH, doResearch, researchLock } from '../src/core/journal';
import { offlineLimit, treasuryCost, treasuryLock, upgradeTreasury } from '../src/core/town';
import { CREW_XP, purseCap } from '../src/core/engine';
import { PERSONAS, type Persona, type Shopper, seeded, shop, wander } from './players';
import { currentQuest } from '../src/core/journal';
import { discovered, discoveryArea, expedition, exploreLock, foraging, rationFor } from '../src/core/explore';
import { advance, buildProject, buildRoad, deliver, displayTrophy, innCost_, innLock, projectLock, roadLock, upgradeInn } from '../src/core/town';
import { OUTPOSTS, buildOutpost } from '../src/core/outposts';

const STEP = 30;
/** Food runs start farming in the Iron age when true; otherwise once the Steel trial is done. */
let FOOD_EARLY = false;
const SIM_ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
let RITES_ON = false; const RITE_FROM: number[] = [];
let TRADES_ON = !!SIM_ENV.TRADES;
/** With trades: hireling 2 is a trader, and the player reads the Order Book and switches it on (2026-12-14). */
let TRADER_ON = false, ORDERS_ON = false, ORDERS_ALL = false;
/** All runs make packs and a Hauler's Ring once the Steel trial is done (Crafting at the Bench). */
let PACKS_ON = true;
/** Food runs put hireling 2 on the Kitchen hand chain (once Leadership 10 and the Kitchen allow) instead of doing it yourself. */
let FOOD_BY_HIRELING = false;
/** Brute-force Cobalt: skip Crafting 30 and forge Cobalt gear with 3 rough sapphires a piece. */
let ROUGH_ONLY = false;
/** Train Crafting to 30 in the Steel age (alongside the Pack Frame) instead of after Titanium. */
let CRAFT_EARLY = false;
const kitchenHandOn = (s: GameState) => FOOD_BY_HIRELING && s.hirelings.length >= 2 && !!s.buildings.kitchen && !chainLock(s, 'kitchen');
const H = (s: GameState) => +((DAY ? DAY.real : s.time) / 3600).toFixed(1);

// ---------- A day in the life (2026-12-06) ----------
// Real players don't play all day. With DAY set, the sim keeps a real clock beside the game's: each day is 10 hours of
// check-ins every 30 to 75 minutes (or sooner, when a store fills and the phone says so; was 1 to 2 hours until the
// user said they look in at least hourly), 4 hours away, 2 more hours of check-ins, then 8 hours asleep. Between
// check-ins jobs run on their own and the player only reacts at the next one. People pick jobs to fit the gap (a long
// one before time away, a short one when back soon), so when a job ends while you're away the sim starts the gathering
// job you'd have picked instead: the best ore or logs with room in the store. That slightly flatters the player (the
// short job's output is kept too).
// Time away counts only up to the offline limit (4 hours plus the Inn's), as in the game: past it, time passes with
// no progress (crops still grow).
interface DayClock { real: number; presentUntil: number; nextCheck: number; lastSeen: number; rnd: () => number; checkIns: number; storeAlerts: number; lostS: number; idleS: number; fullSeen: Set<string> }
let DAY: DayClock | null = null;
/** The current run's milestone check (2026-12-06): drive calls it every 10 minutes, so times aren't late by a whole round (3 to 8 hours). */
let MARKS: (() => void) | null = null;
const DAY_PHASES = { checksA: 10 * 3600, afk: 14 * 3600, checksB: 16 * 3600 }; // then sleep to 24 h
const dayPos = (real: number) => real % (24 * 3600);
const inChecks = (real: number) => { const p = dayPos(real); return p < DAY_PHASES.checksA || (p >= DAY_PHASES.afk && p < DAY_PHASES.checksB); };
const phaseEnd = (real: number) => { const p = dayPos(real), d = real - p; return p < DAY_PHASES.checksA ? d + DAY_PHASES.checksA : p < DAY_PHASES.afk ? d + DAY_PHASES.afk : p < DAY_PHASES.checksB ? d + DAY_PHASES.checksB : d + 24 * 3600; };
/**
 * Where the time goes (2026-12-06, FERRY=1): between two hours of play, the time on each job, and what the island
 * ferry is still waiting on at each round of the main loop (weighted by the time until the next round).
 */
interface Trace { from: number; to: number; byJob: Record<string, number>; why: Record<string, number>; lastRound: number; lastWhy: string }
let TRACE: Trace | null = null;
const inTrace = (s: GameState) => !!TRACE && s.time >= TRACE.from && s.time < TRACE.to;
function traceStep(s: GameState) {
  if (!inTrace(s)) return;
  const j = s.job as { kind: string; node?: string; recipe?: string; dish?: string; area?: number } | null;
  const k = j ? `${j.kind} ${j.node ?? j.recipe ?? j.dish ?? j.area ?? ''}`.trim() : 'no job';
  TRACE!.byJob[k] = (TRACE!.byJob[k] ?? 0) + STEP;
}
function ferryWhy(s: GameState): string {
  if (s.projects.includes('ferry')) return 'built';
  const p = PROJECTS.find((x) => x.id === 'ferry')!;
  const out: string[] = [];
  if (!discovered(s, 'island')) out.push('island not found');
  if (!s.outposts?.[4]) out.push('Saltreach outpost');
  if (level(s, 'smithing') < 38) out.push('Smithing 38');
  if (level(s, 'construction') < 20) out.push('Construction 20');
  if (s.tools.pickaxe.tier < 4) out.push('Titanium pickaxe');
  if (s.crowns < p.crowns) out.push('crowns');
  for (const [k, v] of Object.entries(p.items) as [ItemId, number][]) if (have(s, k) < v) out.push((itemCap(s, k) ?? Infinity) < v ? `${k} (no room)` : k);
  return out.join(' + ') || `everything in hand; the game says: ${projectLock(s, 'ferry') ?? 'buildable'}`;
}
function traceRound(s: GameState) {
  if (!TRACE) return;
  if (s.time < TRACE.from) { TRACE.lastRound = s.time; return; }
  const from = Math.max(TRACE.lastRound, TRACE.from), to = Math.min(s.time, TRACE.to);
  if (to > from && TRACE.lastWhy) TRACE.why[TRACE.lastWhy] = (TRACE.why[TRACE.lastWhy] ?? 0) + (to - from);
  if (to > from) { const len = to - from; const b = len < 1800 ? 'round < 0.5 h' : len < 3 * 3600 ? 'round 0.5-3 h' : len < 8 * 3600 ? 'round 3-8 h' : 'round 8 h+'; TRACE.why[b] = (TRACE.why[b] ?? 0) + 1; }
  TRACE.lastRound = s.time;
  TRACE.lastWhy = ferryWhy(s);
}

/**
 * Build the next age project the moment it's ready (2026-12-06): the sim's main loop takes 3 to 8 hours a round, so a
 * ferry that was a few crowns short waited up to 18 hours fully paid for. Players see "ready to build" within the hour.
 * Checked every 10 minutes of play while a job runs.
 */
const AGE_ORDER: ProjectId[] = ['smithy', 'blastFurnace', 'bridge', 'ferry', 'highPass'];
function buildWhenReady(s: GameState) {
  for (const id of AGE_ORDER) if (!s.projects.includes(id) && !projectLock(s, id)) raiseProject(s, id, advance); // refuses (changing nothing) if crowns or goods are short
}
/**
 * Deliver from stock (2026-12-06): the board turns over every in-game day (20 minutes), and the main loop works it once a
 * round, so the sim missed nearly every posting. Every 10 minutes, hand in what's already made, keeping back what the
 * next age project needs.
 */
function deliverFromStock(s: GameState) {
  const next = PROJECTS.find((p) => p.id === AGE_ORDER.find((x) => !s.projects.includes(x)));
  // Kept back: the next age project's goods, any unbuilt building's, the Bunkhouse's, and 30 meals for the crew.
  // The outpost the age project waits for is counted on top (2026-12-14): the sim sold the Saltreach outpost's 30 bars.
  const post = next?.outpost && !s.outposts?.[next.outpost] ? OUTPOSTS.find((o) => o.area === next.outpost)!.items : {};
  const ageGoods: Partial<Record<ItemId, number>> = { ...next?.items };
  for (const [k, v] of Object.entries(post) as [ItemId, number][]) ageGoods[k] = (ageGoods[k] ?? 0) + v;
  const costs = [ageGoods, ...BUILDINGS.filter((b) => !s.buildings[b.id]).map((b) => b.cost), s.projects.includes('bunkhouse') ? {} : PROJECTS.find((p) => p.id === 'bunkhouse')!.items];
  for (const c of [...s.board.list]) {
    if (c.bounty || c.special) continue;
    const keep = Math.max(0, ...costs.map((x) => (x as Partial<Record<ItemId, number>>)[c.item as ItemId] ?? 0)) + (DISHES.some((d) => d.id === c.item) ? 30 : 0);
    if (have(s, c.item) - keep >= c.qty) deliver(s, c.id);
  }
}

/** Raw items whose store is full now. */
const POOLED = (Object.keys(ITEMS) as ItemId[]).filter((k) => ITEMS[k].pool);
const fullNow = (s: GameState) => POOLED.filter((k) => (s.bank[k] ?? 0) > 0 && (itemCap(s, k) ?? Infinity) <= have(s, k) + 0.5);
function checkIn(d: DayClock, s: GameState) {
  d.checkIns++;
  buildWhenReady(s);
  d.presentUntil = d.real + (5 + d.rnd() * 10) * 60; // a short session: 5 to 15 minutes of choices
  d.fullSeen = new Set(fullNow(s));
  const next = d.real + (0.5 + 0.75 * d.rnd()) * 3600; // the next one in 30 to 75 minutes, or just before the phase ends
  d.nextCheck = Math.min(next, phaseEnd(d.real) - 300);
}
/** The job you'd have left running to fill the gap: the best ore or logs with plenty of room left in the store. */
function gapJob(s: GameState): NodeDef | undefined {
  const room = (n: NodeDef) => ((itemCap(s, n.item) ?? 1e9) - have(s, n.item)) / (itemCap(s, n.item) ?? 1e9);
  return NODES.filter((n) => (n.skill === 'mining' || n.skill === 'woodcutting') && !nodeLock(s, n) && room(n) > 0.25)
    .sort((a, b) => b.rung - a.rung || room(b) - room(a))[0];
}
/** One step of play: live while you're there, then on the offline limit while you're away. */
function stepDay(d: DayClock, s: GameState) {
  const present = d.real < d.presentUntil;
  if (present) d.lastSeen = d.real;
  if (present || d.real - d.lastSeen < offlineLimit(s)) {
    if (!s.job && !present) { const n = gapJob(s); if (n) { s.dropMode = false; setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 }); } }
    advance(s, STEP); if (!s.job && !present) d.idleS += STEP;
  }
  else { s.farmTime += STEP; d.lostS += STEP; } // past the offline limit: nothing moves but the crops
  d.real += STEP;
  // Coming back from being away, or waking up: check in at once.
  if (inChecks(d.real) && !inChecks(d.real - STEP)) d.nextCheck = d.real;
  // A store filled while you were out: the phone tells you, and you look (once for each newly full store).
  if (!present && inChecks(d.real) && Math.floor(d.real / STEP) % 10 === 0) { // every 5 minutes
    const fresh = fullNow(s).filter((k) => !d.fullSeen.has(k));
    if (fresh.length) { d.storeAlerts++; d.nextCheck = d.real; for (const k of fresh) d.fullSeen.add(k); }
  }
}
/**
 * Run the current job until `stop` (or maxS seconds), the same for every helper. Always-on runs step straight through.
 * Day runs only hand back control while you're there: if the job ends while you're away it sits until the next check-in.
 */

/** Watchdog for day runs (2026-12-06): a run that takes over a minute of real computer time stops and says where it was. */
let DEADLINE = Infinity;
const heapMb = () => ((globalThis as { process?: { memoryUsage: () => { heapUsed: number } } }).process?.memoryUsage().heapUsed ?? 0) / 1e6;
const watchdog = (s: GameState, where: string) => { if (Date.now() > DEADLINE || heapMb() > 900) { DEADLINE = Infinity; throw new Error(`watchdog (${Math.round(heapMb())} MB): ${where} at sim hour ${H(s)} (game ${(s.time / 3600).toFixed(1)} h), quest ${currentQuest(s)?.name}, job ${JSON.stringify(s.job)} · log ${s.log.length} · discovered ${s.discovered.length} · seen ${s.seen.length} · research ${s.research.length} · stats keys ${Object.keys(s.stats).length} · state ${JSON.stringify(s).length} chars`); } };
function drive(s: GameState, stop: () => boolean, maxS: number): number {
  if (DAY) watchdog(s, 'drive');
  let t = 0;
  if (!DAY) { while (!stop() && t < maxS) { if (TRACE) traceStep(s); advance(s, STEP); t += STEP; if (s.time % 600 < STEP) { deliverFromStock(s); buildWhenReady(s); MARKS?.(); } } return t; }
  const d = DAY;
  for (;;) {
    if (d.real >= d.nextCheck && inChecks(d.real) && d.real >= d.presentUntil) checkIn(d, s);
    if (d.real < d.presentUntil && (stop() || t >= maxS)) return t;
    stepDay(d, s); t += STEP;
    if (s.time % 600 < STEP) { if (d.real < d.presentUntil) deliverFromStock(s); MARKS?.(); } // only while you're there
  }
}
const SKILLS_AT = (s: GameState) => (Object.keys(s.xp) as (keyof GameState['xp'])[]).filter((k) => level(s, k) >= 50).join('/') || 'none';

function settle(s: GameState) { setJob(s, null); let g = 0; while (s.job && g++ < 100) advance(s, 5); }

/** Explore an area until `until` is true, it runs out of things to find, or maxS passes. */
function explore(s: GameState, area: number, until: () => boolean, maxS = 3600) {
  // Expeditions outside the valley take food: forage berries in Kettle Hollow first if the Storehouse has none.
  if (expedition(s, area) && !rationFor(s)) forageBerries(s, 40);
  if (exploreLock(s, area) || foraging(s, area)) return; // nothing to find: don't forage by accident
  setJob(s, { kind: 'explore', area, t: 0 });
  drive(s, () => !s.job || until(), maxS);
  settle(s);
}
/** Forage Kettle Hollow until there are `n` wild berries (expedition rations for a player who doesn't cook). */
function forageBerries(s: GameState, n: number) {
  if (exploreLock(s, 1)) return;
  setJob(s, { kind: 'explore', area: 1, t: 0 }); // finishes any finds first, then forages
  let t = 0;
  while (have(s, 'berries') < n && t < 3 * 3600) {
    if (!s.job) setJob(s, { kind: 'explore', area: 1, t: 0 }); // stops once after the last find
    t += drive(s, () => !s.job || have(s, 'berries') >= n, 3 * 3600 - t) + 1;
  }
  settle(s);
}
/** Find a spot before using it (a node, a hunting ground, or a crossing). */
const ensureFound = (s: GameState, id: string) => { if (!discovered(s, id)) explore(s, discoveryArea(id), () => discovered(s, id)); };

function gatherTo(s: GameState, node: string, target: number, maxS = 3600) {
  if (DAY) watchdog(s, `gatherTo ${JSON.stringify([...arguments].slice(1, 3))}`);
  ensureFound(s, node);
  const item = nodeById(node).item as ItemId;
  const goal = Math.min(target, (itemCap(s, item) ?? Infinity) - 15);
  if (have(s, item) >= goal) return;
  setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
  drive(s, () => !s.job || have(s, item) >= goal, maxS);
  settle(s);
}

/** Run a recipe until `until` is true, it stops, or maxS passes. */
function craft(s: GameState, recipe: string, until: () => boolean, maxS = 3600) {
  if (DAY) watchdog(s, `craft ${JSON.stringify([...arguments].slice(1, 3))}`);
  if (recipeLock(s, recipeById(recipe)) || recipeShort(s, recipeById(recipe))) return;
  setJob(s, { kind: 'craft', recipe, t: 0 });
  drive(s, () => !s.job || until(), maxS);
  settle(s);
}

const producer = (item: ItemId) => RECIPES.find((r) => (r.outputs[item] ?? 0) > 0);

/** Make what the board asks for when it's quick, then deliver. */
function workTheBoard(s: GameState) {
  // With the area's boss beaten, the age's bars are saved for its outpost and project (2026-12-14): no commissions in that metal.
  const next = PROJECTS.find((p) => p.id === AGE_ORDER.find((x) => !s.projects.includes(x)));
  const saving = next?.gate && next.outpost && s.bosses[next.outpost] ? `${next.gate}Bar` as ItemId : null;
  for (const c of [...s.board.list]) {
    if (c.bounty || c.special) continue; // the bot doesn't hunt bounties or chase special orders
    const r = producer(c.item);
    if (saving && (c.item === saving || (r?.inputs as Partial<Record<ItemId, number>> | undefined)?.[saving])) continue;
    if (have(s, c.item) < c.qty && r) craft(s, r.id, () => have(s, c.item) >= c.qty, 2400);
    else if (have(s, c.item) < c.qty && DISHES.some((d) => d.id === c.item)) cook(s, c.item, () => have(s, c.item) >= c.qty, 2400);
    if (have(s, c.item) >= c.qty) deliver(s, c.id);
  }
}

/** Top up an item to `n` by making it (parts from bars, bricks, planks, firebricks). Bars come from each age's smelting. */
function stockUp(s: GameState, item: ItemId, n: number) {
  if (DAY) watchdog(s, `stockUp ${JSON.stringify([...arguments].slice(1, 3))}`);
  if (have(s, item) >= n) return;
  const make: Partial<Record<ItemId, () => void>> = {
    rivets: () => craft(s, 'forge-rivets', () => have(s, 'rivets') >= n || have(s, 'bronzeBar') < 1, 900),
    nails: () => craft(s, 'forge-nails', () => have(s, 'nails') >= n || have(s, 'ironBar') < 1, 900),
    hinges: () => craft(s, 'forge-hinges', () => have(s, 'hinges') >= n || have(s, 'steelBar') < 1, 900),
    gears: () => craft(s, 'forge-gears', () => have(s, 'gears') >= n || have(s, 'titaniumBar') < 1, 900),
    bearings: () => craft(s, 'forge-bearings', () => have(s, 'bearings') >= n || have(s, 'cobaltBar') < 1, 900),
    silverBar: () => { gatherTo(s, 'silverOre', 4 * n, 1200); if (have(s, 'charcoal') < 4 * n) { gatherTo(s, 'softwood', 1e9, 900); craft(s, 'charcoal', () => have(s, 'charcoal') >= 4 * n || have(s, 'softwood') < 5, 900); } craft(s, 'smelt-silver', () => have(s, 'silverBar') >= n || have(s, 'silverOre') < 1, 900); }, // the Treasury (2026-12-16)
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
    // Leather (2026-12-09): ore crates past level 12 (the river bridge's 600 stone) take a little. Boars on the hills drop
    // hides; tan them at the Bench.
    leather: () => {
      if (have(s, 'boarHide') + have(s, 'leather') < n && !fightLock(s, 2)) {
        for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) for (const m of ['cobalt', 'titanium', 'steel', 'iron', 'bronze'] as const) if (equip(s, slot, m) === null) break;
        prepFood(s, 10);
        setJob(s, fightJob(2));
        FIGHT_S += drive(s, () => !s.job || have(s, 'boarHide') + have(s, 'leather') >= n, 3600);
        settle(s);
      }
      if (!s.buildings.bench) build(s, 'bench');
      craft(s, 'tan-leather', () => have(s, 'leather') >= n || have(s, 'boarHide') < 1, 900);
    },
    cutStone: () => { if (!s.buildings.masons && level(s, 'construction') >= 12) { gatherTo(s, 'stone', 80); stockUp(s, 'planks', 30); build(s, 'masons'); } if (s.buildings.masons) { gatherTo(s, 'stone', 4 * (n - have(s, 'cutStone')) + 20); craft(s, 'cut-stone', () => have(s, 'cutStone') >= n || have(s, 'stone') < 4, 2400); } },
    cord: () => { if (have(s, 'flax') < 2) stockUp(s, 'flax', n); if (have(s, 'flax') >= 2) craft(s, 'bench-cord', () => have(s, 'cord') >= n || have(s, 'flax') < 2, 1800); },
    flax: () => { if (s.buildings.plot) { setBedCrop(s, 0, 'flax'); tendFarm(s, 1800); } }, // for A Spinning Wheel (2026-12-06)
    hardwood: () => gatherTo(s, 'hardwood', n),
    softwood: () => gatherTo(s, 'softwood', n),
    clay: () => gatherTo(s, 'clay', n),
  };
  if (make[item]) { make[item]!(); return; }
  // Any other raw item: gather it, if there's a spot for it (2026-12-06, for research and Storehouse costs).
  const node = NODES.find((x) => x.item === item && !nodeLock(s, x));
  if (node) gatherTo(s, node.id, n);
}

/** Craft efficiency (2026-12-06): read each family's books in order when the gate is met and crowns allow. */
const EFF_BOOKS = ['whetstones', 'smelt1', 'saw1', 'spin1', 'bellows', 'smelt2', 'saw2', 'spin2', 'surveying', 'smelt3', 'saw3', 'spin3']; // and what comes before them in their branch
function study(s: GameState) {
  if (DAY) watchdog(s, `study ${JSON.stringify([...arguments].slice(1, 3))}`);
  for (const id of ORDERS_ON ? ['ledgers', 'orderBook', ...EFF_BOOKS] : EFF_BOOKS) {
    const r = RESEARCH.find((x) => x.id === id)!;
    if (researchLock(s, r) || s.crowns < r.crowns + 300) continue;
    for (const [k, v] of Object.entries(r.items) as [ItemId, number][]) stockUp(s, k, v);
    if (canAfford(s, r.items)) doResearch(s, id);
  }
}

/**
 * Area builds (2026-12-06): the small build in each area (10% faster gathering and shorter trips there). Every run
 * builds one once its area's resource is found and the crowns are spare, keeping the age project's crowns back.
 */
const AREA = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.AREA;
const AREA_BUILD_IDS: ProjectId[] = ['quarrySteps', 'hillTrack', 'coalChute', 'cliffHoist', 'slipway'];
function areaBuilds(s: GameState) {
  if (DAY) watchdog(s, 'areaBuilds');
  for (const id of AREA_BUILD_IDS) {
    if (s.projects.includes(id)) continue;
    const p = PROJECTS.find((x) => x.id === id)!;
    if (!discovered(s, p.discovery!) || level(s, 'construction') < p.construction || s.crowns < p.crowns + 1500) continue;
    for (const [k, v] of Object.entries(p.items) as [ItemId, number][]) stockUp(s, k, v);
    raiseProject(s, id, advance);
    return; // one a round
  }
}

/**
 * Magic, Herblore and Crafting bonuses (2026-12-06, ARCANE runs): rings (made, worn, +n), the Still with glimmerleaf
 * potions (Harvest, Haste, Burden, Learning on at the best tier), and the Sanctum with the altar on the pickaxe plus
 * ten minutes of enchanting by hand when an ore-store item is most of the way full.
 */
let ARCANE = false;
const ARCANE_STATS = { brewS: 0, enchantS: 0 };
function arcane(s: GameState) {
  if (DAY) watchdog(s, 'arcane');
  // Rings: the best one for gathering you have on (yield, then trips, then carry), and +n when it's in stock.
  for (const r of RINGS) if (!s.rings[r.id] && !ringLock(s, r.id) && canAfford(s, r.cost)) craftRing(s, r.id);
  const best = (['prospector', 'wayfarer', 'hauler'] as RingId[]).find((id) => s.rings[id]);
  if (best) { wearRing(s, best); for (let i = 0; i < 3 && upgradeRing(s, best) === null; i++); }
  // Herblore: the Still once Farming 10, one bed of glimmerleaf, brew it, and every buff on at its best tier.
  if (s.buildings.plot && !s.buildings.still && level(s, 'farming') >= 10) {
    if (have(s, 'pipes') < 20) craft(s, 'forge-pipes', () => have(s, 'pipes') >= 20 || have(s, 'ironBar') < 1, 600);
    stockUp(s, 'planks', 30); stockUp(s, 'stone', 30);
    build(s, 'still');
  }
  if (s.buildings.still) {
    for (let i = 0; i < Math.min(2, s.beds.length); i++) setBedCrop(s, i, 'glimmerleaf'); // two beds of it
    if (have(s, 'glimmerleaf') < 5) tendFarm(s, 600);
    // Brew about ten minutes a round while Herblore is low (training it), then only to keep doses up.
    if (have(s, 'glimmerleaf') >= 1 && (level(s, 'herblore') < 20 || have(s, 'doses') < 30)) {
      const t0 = s.time;
      craft(s, 'brew-glimmerleaf', () => have(s, 'glimmerleaf') < 1 || (level(s, 'herblore') >= 20 && have(s, 'doses') >= 40), 600);
      ARCANE_STATS.brewS += s.time - t0;
    }
    for (const id of ['haste', 'harvest', 'burden', 'learning'] as const) setBuff(s, id, true);
  }
  // Magic: the Sanctum once Crafting 30, the altar on the pickaxe, then enchanting by hand with surplus ore.
  if (!s.buildings.sanctum && s.rings.hauler && level(s, 'crafting') >= 30 && level(s, 'construction') >= 20) {
    if (have(s, 'cutSapphire') < 1 && have(s, 'sapphire') >= 1) craft(s, 'cut-sapphire', () => have(s, 'cutSapphire') >= 1, 300);
    if (have(s, 'cutSapphire') >= 1) { stockUp(s, 'firebricks', 30); stockUp(s, 'gears', 20); build(s, 'sanctum'); }
  }
  if (s.buildings.sanctum) {
    if (RITES_ON && !s.rite && setRite(s, level(s, 'magic') >= 10 ? 'plenty' : 'road') === null) RITE_FROM.push(s.time / 3600);
    if (!s.altar) setAltar(s, 'tool:pickaxe');
    if (canAfford(s, altarCost(s.altarLevel))) upgradeAltar(s);
    // About ten minutes a round: surplus ore first; while Magic is under 30, the best tier you can channel anyway (training).
    for (let tier = magicTier(s); tier >= 1; tier--) {
      const items = rawOfTier(s, 'ore', tier).sort((a, b) => b.have - a.have);
      let full = items.find((x) => x.have >= 0.8 * (itemCap(s, x.item) ?? Infinity));
      if (!full && level(s, 'magic') < 30) { // training: gather some of the tier's commonest ore-store item, then spend it
        const node = NODES.find((n) => items.some((x) => x.item === n.item) && !nodeLock(s, n));
        if (node && have(s, node.item) < 100) gatherTo(s, node.id, 120, 900);
        full = rawOfTier(s, 'ore', tier).sort((a, b) => b.have - a.have)[0];
        if (full && full.have < 60) full = undefined;
      }
      if (!full || enchantLock(s, 'tool:pickaxe', 'ore', tier)) continue;
      const t0 = s.time;
      setJob(s, { kind: 'enchant', target: 'tool:pickaxe', pool: 'ore', tier, t: 0 });
      drive(s, () => !s.job || have(s, full.item) < 40, 600);
      settle(s);
      ARCANE_STATS.enchantS += s.time - t0;
      break;
    }
  }
}

/**
 * Room for n of a raw item (2026-12-06: raw items go into a project all at once): Storehouse levels, and the
 * storage building for that store when it's open, stocking what each costs first.
 */
function makeRoom(s: GameState, item: ItemId, n: number) {
  if (DAY) watchdog(s, `makeRoom ${JSON.stringify([...arguments].slice(1, 3))}`);
  const pool = ITEMS[item].pool;
  if (!pool) return;
  for (let i = 0; i < 40 && (itemCap(s, item) ?? Infinity) < n + 20; i++) {
    const yard = STORE_BUILDINGS.find((b) => b.pool === pool && !storeLock(s, b.id));
    if (yard) { for (const [k, v] of Object.entries(storeCost(s, yard.id)) as [ItemId, number][]) stockUp(s, k, v); if (buildStore(s, yard.id) === null) continue; }
    const cost = storehouseCost(pool, s.storehouse[pool]);
    for (const [k, v] of Object.entries(cost) as [ItemId, number][]) stockUp(s, k, v);
    if (upgradeStorehouse(s, pool) !== null) break;
  }
  const st = s.stats as unknown as { capWalls?: string[] };
  if ((itemCap(s, item) ?? Infinity) < n && (st.capWalls?.length ?? 0) < 20) st.capWalls = [...(st.capWalls ?? []), `${item} ${n} > ${itemCap(s, item)} at ${(s.time / 3600).toFixed(0)} h`]; // at most 20 (day runs check often)
}

/** The hoe (2026-12-10): before sowing a crop, forge the hoe its metal needs if the bars are on hand. */
function setBedCrop(s: GameState, i: number, crop: ItemId) {
  // Straight to the best metal the pickaxe has reached (a player skips the ones between), else one below it.
  for (let t = Math.min(cropToolTier(crop), s.tools.pickaxe.tier); t > s.tools.hoe.tier; t--) {
    if (!toolCraftLock(s, 'hoe', t) && have(s, METALS[t - 1].bar) >= 4) { forgeTool(s, 'hoe', t); break; }
  }
  return setBedCrop_(s, i, crop);
}

/** Forge a tool: stock its handle's planks first (tools take planks since 2026-12-02), then the bars are on hand. */
function forgeTool(s: GameState, slot: 'pickaxe' | 'axe' | 'hoe', tier: number) {
  const wood = TOOL_WOOD[METALS[tier - 1].id];
  if (have(s, wood) < TOOL_HANDLE_PLANKS) stockUp(s, wood, TOOL_HANDLE_PLANKS);
  return craftTool(s, slot, tier);
}

/** The age project that opens the age after `metal`, once its bars are in hand: stock the rest, then build it. */
const AGE: Record<string, ProjectId> = { bronze: 'smithy', iron: 'blastFurnace', steel: 'bridge', titanium: 'ferry', cobalt: 'highPass' };
function buildAge(s: GameState, metal: keyof typeof AGE) {
  if (DAY) watchdog(s, `buildAge ${JSON.stringify([...arguments].slice(1, 3))}`);
  if (s.trials.includes(metal)) return;
  const id = AGE[metal];
  const p = PROJECTS.find((x) => x.id === id)!;
  const bar = `${metal}Bar` as ItemId;
  // Outside the valley the area's outpost comes first (its project only appears once the outpost is built).
  const o = p.outpost && !s.outposts?.[p.outpost] ? OUTPOSTS.find((x) => x.area === p.outpost)! : null;
  const note = (m: string) => { if (TRACE && inTrace(s) && metal === 'titanium') TRACE.why[`  sim's ferry step: ${m}`] = (TRACE.why[`  sim's ferry step: ${m}`] ?? 0) + 1; };
  if (have(s, bar) < (p.items[bar] ?? 0) + (o?.items[bar] ?? 0)) { note(`bars ${Math.floor(have(s, bar))}/${p.items[bar]}`); return; } // smelt more first
  if (id === 'bridge') ensureFound(s, 'crossing');
  if (id === 'ferry') ensureFound(s, 'island');
  if (o) {
    // The area's boss comes first (2026-12-07): the quest asks for it before the outpost, and the crew won't work there without it.
    if (!questBoss(s, o.area)) { note(`boss ${o.area}`); return; }
    if (s.crowns < o.crowns) return;
    for (const [k, v] of Object.entries(o.items) as [ItemId, number][]) if (k !== bar) stockUp(s, k, v);
    buildOutpost(s, o.area);
    if (!s.outposts?.[o.area]) return;
  }
  for (const [k, v] of Object.entries(p.items) as [ItemId, number][]) if (k !== bar) { makeRoom(s, k, v); stockUp(s, k, v); }
  note(`build: ${raiseProject(s, id, advance) ?? 'built'}`);
}

function forgeSet(s: GameState, metal: 'bronze' | 'iron' | 'steel' | 'titanium' | 'cobalt', toWear = false) {
  for (const p of ['Weapon', 'Body', 'Shield', 'Helm'] as const) {
    if (toWear && s.equip[p] === metal) continue; // for a fight, the piece you're wearing will do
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
  drive(s, () => !s.job, maxS);
  settle(s);
}

/** Seconds spent cooking and fighting in the current run (combat runs report the split). */
let COOK_S = 0, FIGHT_S = 0;

function cook(s: GameState, dish: ItemId, until: () => boolean, maxS = 1800) {
  const d = dishById(dish);
  if (cookLock(s, d) || cookShort(s, d)) return;
  setJob(s, { kind: 'cook', dish, t: 0 });
  COOK_S += drive(s, () => !s.job || until(), maxS);
  settle(s);
}

/** Combat runs: wear the best gear you can, train your lowest combat stat in the highest area within reach. */
function fight(s: GameState, maxS = 1800) {
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) {
    for (const m of ['cobalt', 'titanium', 'steel', 'iron', 'bronze'] as const) if (equip(s, slot, m) === null) break;
  }
  const a = level(s, 'attack'), d = level(s, 'defence'), st = strengthLevel(s);
  s.style = a <= d && a <= st ? 'accurate' : d <= st ? 'defensive' : 'aggressive';
  const want = [...ENEMIES].reverse().find((e) => e.level <= combatLevel(s) + 4 && (!e.project || s.projects.includes(e.project)));
  if (want && !discovered(s, `enemy:${want.area}`)) ensureFound(s, `enemy:${want.area}`);
  const area = [...ENEMIES].reverse().find((e) => !fightLock(s, e.area) && e.level <= combatLevel(s) + 4 && armourShort(s, e.area) === 0)?.area ?? 1; // in armour that suits it (2026-12-14)
  if (fightLock(s, area)) return;
  setJob(s, fightJob(area));
  FIGHT_S += drive(s, () => !s.job, maxS);
  settle(s);
}

/**
 * Food for a boss fight (2026-12-06): Ironbristle can't be beaten without it (iron gear, level 10: 0% with no food,
 * 75% with 10 meals, 100% with 20). The Plot, flax for cord, the Dock, a net, the Firepit, then shrimp on the fire.
 */
const dishCount = (s: GameState) => DISHES.reduce((a, d) => a + have(s, d.id), 0);
function prepFood(s: GameState, n: number) {
  if (dishCount(s) >= n) return;
  if (!s.buildings.plot) { if (have(s, 'nails') < 60) craft(s, 'forge-nails', () => have(s, 'nails') >= 60, 600); build(s, 'plot'); }
  if (!s.buildings.plot) return;
  if (!s.buildings.dock) {
    if (level(s, 'farming') < 5 || have(s, 'cord') < 20) { setBedCrop(s, 0, 'flax'); tendFarm(s, 900); }
    if (!s.buildings.bench) build(s, 'bench');
    if (have(s, 'cord') < 20) craft(s, 'bench-cord', () => have(s, 'cord') >= 20 || have(s, 'flax') < 1, 900);
    stockUp(s, 'nails', 80); stockUp(s, 'planks', 40);
    build(s, 'dock');
  }
  if (s.buildings.dock && !s.fishTools.includes('net')) {
    // Late players may have no bronze bars or cord left (2026-12-09): make the net's 2 bars and 8 cord first.
    if (have(s, 'bronzeBar') < 2) { gatherTo(s, 'bronzeOre', 4); if (have(s, 'charcoal') < 4) { gatherTo(s, 'softwood', 30); craft(s, 'charcoal', () => have(s, 'charcoal') >= 4 || have(s, 'softwood') < 5, 600); } craft(s, 'smelt-bronze', () => have(s, 'bronzeBar') >= 2 || have(s, 'bronzeOre') < 1, 600); }
    if (have(s, 'cord') < 8) { if (have(s, 'flax') < 8) { setBedCrop(s, 0, 'flax'); tendFarm(s, 1800); } if (!s.buildings.bench) build(s, 'bench'); craft(s, 'bench-cord', () => have(s, 'cord') >= 8 || have(s, 'flax') < 1, 900); }
    craftFishTool(s, 'net');
  }
  if (s.buildings.dock && !s.buildings.firepit && !s.buildings.kitchen) { gatherTo(s, 'stone', 40); gatherTo(s, 'clay', 20); gatherTo(s, 'softwood', 30); build(s, 'firepit'); }
  if (!s.fishTools.includes('net') || !(s.buildings.firepit || s.buildings.kitchen)) return;
  if (have(s, 'shrimp') < n - dishCount(s)) gatherTo(s, 'shrimp', n + 10, 1800);
  const hash = level(s, 'cooking') >= 5 && have(s, 'potato') >= 1 && !!s.buildings.kitchen;
  cook(s, hash ? 'shrimpHash' : 'grilledShrimp', () => dishCount(s) >= n || have(s, 'shrimp') < 1, 1800);
}

/** A quest boss (2026-12-06): wear the best gear, train the lowest combat stat, and fight in its area until it's beaten. */
let BOSS_S = 0;
/** Attack and Defence to reach before going after a quest boss: 5 under its monsters' level (Ironbristle: 10, with 10 to 20 meals). */
const bossReady = bossReadyLevel;
function huntBoss(s: GameState, area: number, maxS = 3600) {
  if (s.bosses[area]) return;
  ensureFound(s, `enemy:${area}`);
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) {
    for (const m of ['cobalt', 'titanium', 'steel', 'iron', 'bronze'] as const) if (equip(s, slot, m) === null) break;
  }
  const a = level(s, 'attack'), d = level(s, 'defence'), st = strengthLevel(s);
  s.style = a <= d && a <= st ? 'accurate' : d <= st ? 'defensive' : 'aggressive';
  // Train first (on the area before, then the boss's own ground once combat level allows) to bossReady, with 15+ meals.
  const READY = bossReady(area);
  if (Math.min(a, d) < READY || dishCount(s) < 15) {
    const t0 = s.time;
    // The toughest ground you can hold (2026-12-07; was the area before the boss's): more XP a kill.
    const grounds = ENEMIES.filter((e) => e.area <= area && e.level <= combatLevel(s) + 5 && armourShort(s, e.area) === 0).map((e) => e.area).sort((x, y) => y - x);
    for (const g of grounds) ensureFound(s, `enemy:${g}`);
    const train = grounds.find((g) => !fightLock(s, g)) ?? area - 1;
    ensureFound(s, `enemy:${train}`);
    if (!fightLock(s, train)) { setJob(s, fightJob(train)); drive(s, () => !s.job || (s.bosses[area] ?? 0) > 0 || (Math.min(level(s, 'attack'), level(s, 'defence')) >= READY && dishCount(s) >= 15), maxS); settle(s); }
    FIGHT_S += s.time - t0; BOSS_S += s.time - t0;
    if ((s.bosses[area] ?? 0) > 0) (s.stats as unknown as { bossHours?: number }).bossHours = BOSS_S / 3600;
    return;
  }
  if (fightLock(s, area)) return;
  setJob(s, fightJob(area));
  const t = drive(s, () => !s.job || (s.bosses[area] ?? 0) > 0, maxS);
  FIGHT_S += t; BOSS_S += t;
  settle(s);
  if ((s.bosses[area] ?? 0) > 0) (s.stats as unknown as { bossHours?: number }).bossHours = BOSS_S / 3600; // time spent getting ready and hunting
}

/** The Training Yard (opens area 3 on): Cooking 5, hard planks, firebricks and titanium bars. */
function buildYard(s: GameState) {
  if (s.projects.includes('yard')) return;
  if (!s.buildings.kitchen) { prepFood(s, 10); build(s, 'kitchen'); } // players who haven't cooked yet: Dock, net, Firepit, then the Kitchen
  if (level(s, 'cooking') < 5 && s.buildings.kitchen) {
    gatherTo(s, 'shrimp', 200, 1800);
    if (have(s, 'softwood') < 60) gatherTo(s, 'softwood', 120, 900); // every cook burns a log
    cook(s, 'shrimpHash', () => level(s, 'cooking') >= 5, 3600);
  }
  if (have(s, 'hardPlanks') < 30) craft(s, 'saw-hardwood', () => have(s, 'hardPlanks') >= 30, 900);
  if (have(s, 'firebricks') < 20) { gatherTo(s, 'clay', 150); craft(s, 'mix-fireclay', () => have(s, 'fireClay') >= 40, 900); craft(s, 'fire-firebricks', () => have(s, 'firebricks') >= 20, 900); }
  buildProject(s, 'yard');
}

/** An age quest's boss (2026-12-07): the Yard, the best set, 100 meals (2026-12-14; was 30), then train and hunt (up to six hours a round). */
function questBoss(s: GameState, area: number): boolean {
  if (s.bosses[area]) return true;
  if (area > 2) { buildYard(s); if (!s.projects.includes('yard')) return false; }
  // The armour the boss's area expects (2026-12-14), which is open once the metal before it is done.
  forgeSet(s, areaMetal(area).id as 'titanium', true);
  prepFood(s, 100);
  huntBoss(s, area, 6 * 3600);
  return !!s.bosses[area];
}

interface Result { seed: number; trader: boolean; food: boolean; times: Record<string, number>; end: string; state: GameState; persona?: string; bought?: Record<string, number> }

function play(seed: number, trader = false, maxHours = 200, food = false, combat = false, from?: GameState, persona?: Persona): Result {
  const s = from ?? newGame(0);
  // A player type (tests/players.ts, 2026-12-06): random quick buys, plans and side tasks on top of the main line.
  const rnd = seeded(seed * 7919 + (persona ? PERSONAS.indexOf(persona) + 1 : 0));
  const me: Shopper = { bought: {}, goal: null, goalSince: 0 };
  COOK_S = 0; FIGHT_S = 0; BOSS_S = 0;
  s.seed = seed;
  const times: Record<string, number> = {};
  const mark = (k: string, cond: boolean) => { if (cond && times[k] === undefined) times[k] = H(s); };
  const marks = () => {
    mark('Board open', s.board.unlocked);
    mark('Ironbristle', (s.bosses[2] ?? 0) > 0);
    mark('Chief Skabble', (s.bosses[4] ?? 0) > 0);
    mark('Pale Lurker', (s.bosses[5] ?? 0) > 0);
    mark('Still', !!s.buildings.still); mark('Sanctum', !!s.buildings.sanctum); mark('Herblore 15', level(s, 'herblore') >= 15); mark('Magic 10', level(s, 'magic') >= 10); mark('Crafting 30', level(s, 'crafting') >= 30);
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
  MARKS = marks;

  gatherTo(s, 'stone', 30); gatherTo(s, 'clay', 20); gatherTo(s, 'softwood', 20);
  build(s, 'furnace');
  gatherTo(s, 'stone', 20); gatherTo(s, 'softwood', 30);
  build(s, 'sawpit');

  let nextDay = 4 * 3600;
  while ((DAY ? DAY.real : s.time) < maxHours * 3600) {
    const realBefore = DAY?.real;
    if (TRACE) traceRound(s);
    buildWhenReady(s); // before the round's other spending
    if (DAY) watchdog(s, 'main loop');
    // Combat runs play 4 hours a day: the farm keeps growing through the other 20 (crops grow in real time).
    if (combat && s.time >= nextDay) { s.farmTime += 20 * 3600; nextDay += 4 * 3600; }
    // Basics, storage and planks.
    gatherTo(s, 'stone', 150); gatherTo(s, 'softwood', 180);
    const needC = s.hirelings.length >= 1 ? innCost(s.inn).construction : 1;
    craft(s, 'saw-softwood', () => have(s, 'planks') >= 80 && level(s, 'construction') >= needC, 2400);
    for (const p of ['ore', 'timber'] as const) if (canAfford(s, storehouseCost(p, s.storehouse[p])) && s.storehouse[p] < 8) upgradeStorehouse(s, p);
    study(s);
    // The hoe (2026-12-10): keep it up with the pickaxe once there's a farm, as a player would (4 bars and 4 planks).
    for (let t = s.tools.pickaxe.tier; s.buildings.plot && t > s.tools.hoe.tier; t--) if (!toolCraftLock(s, 'hoe', t) && have(s, METALS[t - 1].bar) >= 4) { forgeTool(s, 'hoe', t); break; }
    if (AREA || ARCANE) areaBuilds(s); // opt-in (AREA=1): in the base runs they took the Bunkhouse's crowns and made the Titanium age ~10 h longer
    if (ARCANE) arcane(s);
    // The purse (2026-12-06): raise the Treasury when it's most of the way full.
    if (s.crowns > 0.7 * purseCap(s) && !treasuryLock(s)) { for (const [k, v] of Object.entries(treasuryCost(s)) as [ItemId, number][]) stockUp(s, k, v); upgradeTreasury(s); }
    // The Inn (2026-12-06): more time away is worth it to everyone, so build it once Construction allows and the crowns are spare.
    if (s.board.unlocked && s.inn >= 1 && !innLock(s) && s.crowns >= innCost_(s).crowns * 1.5 + (s.trials.includes('steel') && !s.projects.includes('bunkhouse') ? 3500 : 200)) /* the Bunkhouse comes first */ { for (const [k, v] of Object.entries(innCost_(s).items) as [ItemId, number][]) stockUp(s, k, v); upgradeInn(s); }
    if (persona) {
      shop(s, persona, rnd, me, (k, n) => stockUp(s, k, n));
      const side = wander(s, persona, rnd, {
        gatherTo: (node, n, maxS) => gatherTo(s, node, n, maxS),
        tendFarm: () => tendFarm(s, 900),
        fight: (maxS) => fight(s, maxS),
        // Cook whichever dish it can right now (the first one with its fish and crop in stock).
        cook: (maxS) => { const d = DISHES.find((x) => !cookLock(s, x) && !cookShort(s, x)); if (!d) return false; cook(s, d.id, () => false, maxS); return true; },
        craft: (recipe, maxS) => craft(s, recipe, () => false, maxS),
      });
      if (side) me.bought[`side: ${side}`] = (me.bought[`side: ${side}`] ?? 0) + 1;
    }

    // Bronze: ore, plus logs burned into charcoal for fuel.
    gatherTo(s, 'bronzeOre', 1e9); gatherTo(s, 'softwood', 1e9);
    craft(s, 'charcoal', () => have(s, 'softwood') < 5, 3600);
    craft(s, 'smelt-bronze', () => false, 3600);
    if (!s.buildings.anvil) build(s, 'anvil');
    if (s.buildings.anvil) {
      if (s.tools.pickaxe.tier < 1) forgeTool(s, 'pickaxe', 1);
      if (s.buildings.plot && s.tools.hoe.tier < 1 && have(s, METALS[0].bar) >= 4) forgeTool(s, 'hoe', 1); // the hoe with the pickaxe (2026-12-10)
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
      if (s.buildings.plot && s.tools.hoe.tier < 2 && have(s, METALS[1].bar) >= 4) forgeTool(s, 'hoe', 2); // the hoe with the pickaxe (2026-12-10)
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
      if (s.buildings.plot && s.tools.hoe.tier < 3 && have(s, METALS[2].bar) >= 4) forgeTool(s, 'hoe', 3); // the hoe with the pickaxe (2026-12-10)
      // Ironbristle (2026-12-06): the Steel quest's boss. Once the bars are in, forge iron gear, cook, train and hunt it.
      if (!s.bosses[2] && have(s, 'steelBar') >= 25) { forgeSet(s, 'iron'); prepFood(s, 20); huntBoss(s, 2, 6 * 3600); } // Ironbristle, the Steel quest's boss: the last step, so up to six hours a round on it (steel gear waits for the Steel trial)
      if (level(s, 'smithing') >= 28 && level(s, 'construction') >= 15) buildAge(s, 'steel');
      if (s.tools.pickaxe.tier >= 3 && s.trials.includes('steel')) forgeSet(s, 'steel');
      // Keep Steel going: spare bars become swords for the board and Smithing XP, which keeps coal and iron in demand.
      // Spare steel into swords, while it can (a sword takes iron bars too: stop when one doesn't get made, 2026-12-06).
      for (let g = 0; g < 50 && have(s, 'steelBar') >= 60 && s.trials.includes('steel'); g++) { const before = have(s, 'steelBar'); craft(s, 'gear-steel-weapon', () => false, 12 * 1.44 * 10); if (have(s, 'steelBar') >= before) break; }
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
      // The Ore yard opens after the bridge (2026-12-09): build its open levels, as a player losing ore to a full store would.
      for (let i = 0; i < 4 && !storeLock(s, 'oreYard'); i++) { for (const [k, v] of Object.entries(storeCost(s, 'oreYard')) as [ItemId, number][]) stockUp(s, k, v); if (buildStore(s, 'oreYard') !== null) break; }
      if (s.tools.pickaxe.tier < 4) forgeTool(s, 'pickaxe', 4);
      if (s.buildings.plot && s.tools.hoe.tier < 4 && have(s, METALS[3].bar) >= 4) forgeTool(s, 'hoe', 4); // the hoe with the pickaxe (2026-12-10)
      // Skabble (2026-12-07): the Yard as soon as there are bars for it, then a couple of hours a round training and
      // hunting, alongside the mining, rather than all of it at the end of the age.
      if (!s.bosses[4] && (s.projects.includes('yard') || have(s, 'titaniumBar') >= 6)) {
        buildYard(s);
        if (s.projects.includes('yard')) { if (s.trials.includes('steel') && level(s, 'defence') >= 30) forgeSet(s, 'titanium', true); prepFood(s, 30); huntBoss(s, 4, 2 * 3600); }
      }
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
    // Save for the high pass before paving; the reserve has to fit in the purse (2026-12-06).
    const reserve = Math.min(s.trials.includes('cobalt') ? 1500 : 9500, 0.5 * purseCap(s));
    for (let g = 0; g < 25 && s.projects.includes('bunkhouse') && !roadLock(s) && s.crowns > roadCost(s.roads).crowns + reserve; g++) { // the Bunkhouse first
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
      // Cord for packs, and for timber Storehouse levels from 4 (they need room for the ferry's 500 logs, 2026-12-06).
      const roomForLogs = s.trials.includes('steel') && !s.trials.includes('titanium') && (itemCap(s, 'hardwood') ?? 0) < 520;
      const cordNeed = Math.max(packsDone ? 0 : 70, roomForLogs ? 2 * (storehouseCost('timber', s.storehouse.timber).cord ?? 0) + 10 : 0);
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
    const kitchenHand = food && kitchenHandOn(s);
    s.hirelings.forEach((h, i) => {
      if (kitchenHand && i === 1) {
        if (h.job?.kind !== 'chain') assign(s, h.id, 'chain:kitchen'); // the Kitchen hand runs the whole food chain
        return;
      }
      // TRADES=1: give them trades instead (trades.ts) and leave them to it, to compare pacing.
      if (TRADES_ON && TRADER_ON && i === 1 && s.achievements.includes('regularSupplier')) { s.makeOrders = ORDERS_ON; if (ORDERS_ALL) s.tradeFill = ['gear', 'jewellery', 'food', 'parts', 'materials']; if (h.job?.kind !== 'trade') assign(s, h.id, 'trade'); return; }
      if (TRADES_ON) { const id = `chain:${['metal', 'gather', 'food', 'wood', 'craft'][i % 5]}`; if (h.job?.kind !== 'chain') assign(s, h.id, id); return; }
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
    if (DAY && DAY.real === realBefore) stepDay(DAY, s); // a round with nothing to do still lets time pass
  }
  marks();
  if ((globalThis as any).QDBG) { const q = currentQuest(s); console.log('QDBG', seed, q?.name, q?.steps.map((st) => st.label + ' ' + st.progress(s).join('/')).join(' | ')); }
  const spent = PROJECTS.filter((p) => s.projects.includes(p.id)).reduce((a, p) => a + p.crowns, 0) + 1000 * s.trophies.length;
  const foodNote = food ? ` · Farming ${level(s, 'farming')} Fishing ${level(s, 'fishing')} Cooking ${level(s, 'cooking')} · ${s.stats.meals ?? 0} meals saved ${Math.round(s.stats.mealSavings ?? 0)} crowns` : '';
  const end = `${trader ? 'Trader ' : food ? 'Food   ' : '       '}${H(s)} h${foodNote} · Ironbristle took ${((s.stats as unknown as { bossHours?: number }).bossHours ?? 0).toFixed(1)} h of prep and fighting (Attack ${level(s, 'attack')}) · Strength ${strengthLevel(s)} · Agility ${agilityLevel(s)} (${s.stats.shortcuts ?? 0} shortcuts in ${s.stats.trips} trips) · lost to full storehouses ${Math.round(s.lostToCap)} · Construction ${level(s, 'construction')} Crafting ${level(s, 'crafting')} · spent ${spent} on projects · Mining ${level(s, 'mining')} Smithing ${level(s, 'smithing')} · roads ${s.roads} · lost by pool ${JSON.stringify(Object.fromEntries(Object.entries(s.stats.lostByPool ?? {}).map(([k, v]) => [k, Math.round(v as number)])))} · storehouse ${JSON.stringify(s.storehouse)} · storage buildings ${JSON.stringify(s.stores ?? {})} · storage walls ${JSON.stringify((s.stats as unknown as { capWalls?: string[] }).capWalls ?? [])} · skills at 50: ${SKILLS_AT(s)} · Leadership ${leadershipLevel(s)} · ${Math.floor(s.crowns)} crowns · earned ${Math.round(s.stats.crownsEarned + (s.stats.traderCrowns ?? 0))} (stall ${Math.round(s.stats.traderCrowns ?? 0)}) from ${s.stats.commissions} commissions · Inn ${s.inn} · Construction ${level(s, 'construction')}`;
  const combatNote = combat ? `
        combat: Attack ${level(s, 'attack')} Defence ${level(s, 'defence')} Strength ${strengthLevel(s)} (combat level ${combatLevel(s)}) · ${s.stats.kills ?? 0} kills · ${s.stats.eaten ?? 0} eaten · ${s.stats.knockouts ?? 0} knockouts · bosses met ${s.stats.bossesMet ?? 0}, beaten ${Object.values(s.bosses).reduce((a, b) => a + b, 0)} · crops ${s.stats.crops} dishes ${s.stats.dishes} meals ${s.stats.meals ?? 0} beds ${s.beds.length} farmTime ${(s.farmTime / 3600).toFixed(0)} h · fought ${(FIGHT_S / 3600).toFixed(1)} h, cooked ${(COOK_S / 3600).toFixed(1)} h · drops ${['bones', 'boarHide', 'wolfFang', 'goblinEar'].map((k) => `${k} ${Math.floor(have(s, k as ItemId))}`).join(', ')}` : '';
  return { seed, trader, food, times, end: end + combatNote, state: s, persona: persona?.name, bought: me.bought };
}

it('hireling slots unlock at a sensible pace, with crowns binding first', () => {
  const results = [...[11, 22, 33].map((seed) => play(seed, false, 260)), play(11, true, 260), play(22, true, 260), play(11, false, 260, true), play(22, false, 260, true),
    play(11, false, 260, true, true), play(22, false, 260, true, true)];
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
  // Steel: the River Bridge lands by about hour 90 (2026-12-06; was 65): the Steel quest now asks for Ironbristle, about 12 h of
  // training, cooking and fighting for a player who hasn't fought before.
  for (const r of results) expect(r.times['Steel trial']).toBeLessThan(90);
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
    // 185 (2026-12-07; was 160): the Titanium quest now asks for the Training Yard and Chief Skabble, about 40 h of
    // cooking and training Attack and Defence from 10 to 30 for a player who hasn't fought since Ironbristle.
    // 190 (2026-12-10): the hoe and crops per pick. Over 12 seeds the trial moved about 3 h (175.5 to 178.4 h plain,
    // 176.6 to 180.3 h with food, fewer misses); seed 11 went from 183.8 to 187.3.
    // 220, over 260 h runs (2026-12-14; was 190 over 200 h): tougher monsters hit more often, and each area expects armour
    // of its own metal, so Skabble takes a titanium set (24 bars). Over 24 runs (12 seeds, with and without food) he falls
    // at about 165 h (was 150) and the trial comes at about 195 h (was 181).
    // 240 (2026-12-16): hirelings stopped wasting what they gather, which reshuffled the seeds. Over 24 seeds the average is
    // unchanged (195.9 h before, 194.1 h after) and the slowest was 238 h before; seed 33 now lands at 229.
    expect(r.times['Titanium trial']).toBeLessThan(240);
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

// Player types (2026-12-06, tests/players.ts): the same main line, but each type buys upgrades in its own random order
// (quick buys against longer plans) and wanders off to other work now and then. Shows how much the order matters.
it('player types reach the ages at a similar pace, whatever order they buy things in', () => {
  const runs = PERSONAS.flatMap((p) => [11, 22].map((seed) => play(seed, false, 200, true, false, undefined, p)));
  const keys = ['Bronze trial', 'Iron trial', 'Steel trial', 'Found the island', 'Titanium trial', 'Hired #3', 'Kitchen', 'Smithing 40', 'Attack 10', 'Attack 20', 'Combat level 25'];
  const rows = keys.map((k) => `${k.padEnd(20)} ${runs.map((r) => String(r.times[k] ?? '—').padStart(10)).join('')}`);
  const head = `${''.padEnd(20)} ${runs.map((r) => `${r.persona} ${r.seed}`.padStart(10)).join('')}`;
  const buys = runs.map((r) => `${`${r.persona} ${r.seed}`.padEnd(13)} ${Object.entries(r.bought ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  const ends = runs.map((r) => `${`${r.persona} ${r.seed}`.padEnd(13)} combat level ${combatLevel(r.state)} (Attack ${level(r.state, 'attack')}, Defence ${level(r.state, 'defence')}, Strength ${strengthLevel(r.state)}) · Fishing ${level(r.state, 'fishing')} · Cooking ${level(r.state, 'cooking')} · Crafting ${level(r.state, 'crafting')} · storehouse ${JSON.stringify(r.state.storehouse)} · buildings ${JSON.stringify(r.state.buildingLevels ?? {})} · stores ${JSON.stringify(r.state.stores ?? {})} · works ${Object.keys(r.state.works ?? {}).length} · research ${r.state.research.length} · crowns ${Math.round(r.state.crowns)} · lost to full stores ${Math.round(r.state.lostToCap)} · crowns lost ${Math.round(r.state.stats.crownsLost ?? 0)}`);
  console.log(['', 'Player types: hours of play at each milestone (food runs)', head, ...rows, '', 'What each bought (and side tasks):', ...buys, '', ...ends].join(String.fromCharCode(10)));
  for (const r of runs) expect(r.times['Steel trial']).toBeDefined();
}, 10 * 60 * 1000);

// Every bonus (2026-12-06, BONUS=1): a player who buys every upgrade the shop offers as soon as they can (building
// levels, fittings, tool +n, Workshop, research, storage, Inn, Treasury, roads), against the plain run that buys none.
const BONUS = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BONUS;
(BONUS ? it : it.skip)('every bonus: how much sooner the ages come', () => {
  const maxer: Persona = { name: 'Maxer', impulse: 1, plan: 1, reserve: 0.3, wander: 0, tastes: {} };
  // Food runs (the farm is needed for glimmerleaf). "Arcane" adds Magic, Herblore and Crafting bonuses (see arcane()).
  // A player after Magic trains Crafting to 30 in the Steel age (CRAFT_EARLY), or the Sanctum only comes after the Titanium age.
  const arc = (seed: number, p?: Persona): Result => { ARCANE = true; CRAFT_EARLY = true; ARCANE_STATS.brewS = 0; ARCANE_STATS.enchantS = 0; try { const r = play(seed, false, 200, true, false, undefined, p); return { ...r, persona: `${p ? 'Max+' : ''}Arcane`, arc: { ...ARCANE_STATS } } as Result; } finally { ARCANE = false; CRAFT_EARLY = false; } };
  const runs = [11, 22, 33].flatMap((seed) => [play(seed, false, 200, true, false), play(seed, false, 200, true, false, undefined, maxer), arc(seed), arc(seed, maxer)]);
  const keys = ['Iron trial', 'Steel trial', 'Found the island', 'Titanium trial', 'Bunkhouse', 'Hired #3', 'Still', 'Herblore 15', 'Crafting 30', 'Sanctum', 'Magic 10'];
  const head = `${''.padEnd(18)} ${runs.map((r) => `${r.persona ?? 'plain'} ${r.seed}`.padStart(14)).join('')}`;
  const rows = keys.map((k) => `${k.padEnd(18)} ${runs.map((r) => String(r.times[k] ?? '—').padStart(14)).join('')}`);
  const buys = runs.filter((r) => r.persona).map((r) => {
    const st = r.state;
    const a = (r as Result & { arc?: typeof ARCANE_STATS }).arc;
    return `${r.persona} ${r.seed}: ${Object.entries(r.bought ?? {}).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', ')} · buildings ${JSON.stringify(st.buildingLevels ?? {})} · tools +${st.tools.pickaxe.plus}/+${st.tools.axe.plus} · research ${st.research.length} · area builds ${AREA_BUILD_IDS.filter((id) => st.projects.includes(id)).length}`
      + (a ? ` · rings ${JSON.stringify(st.rings)} on ${st.ringOn} · Still ${!!st.buildings.still} Herblore ${level(st, 'herblore')} buffs ${JSON.stringify(st.buffs)} (brewing ${(a.brewS / 3600).toFixed(1)} h) · Sanctum ${!!st.buildings.sanctum} Magic ${level(st, 'magic')} pickaxe enchant +${(100 * enchantBonus(st, 'tool:pickaxe')).toFixed(1)}% (by hand ${(a.enchantS / 3600).toFixed(1)} h, altar ${Math.round(st.altarItems)} items)` : '');
  });
  console.log(['', 'Every bonus vs none (hours, food runs)', head, ...rows, '', ...buys].join(String.fromCharCode(10)));
}, 10 * 60 * 1000);

// A day in the life (2026-12-06): the same player types on a real schedule (see DayClock): 10 hours of check-ins every
// 1 to 2 hours or when a store fills, 4 hours away, 2 more hours of check-ins, 8 hours asleep. Milestones are in real
// days. Shows how much the offline limit and idle time between check-ins cost a normal player.
function playDays(seed: number, persona: Persona, days: number): Result & { day: DayClock } {
  const d: DayClock = { real: 0, presentUntil: 0, nextCheck: 0, lastSeen: 0, rnd: seeded(seed * 104729 + PERSONAS.indexOf(persona)), checkIns: 0, storeAlerts: 0, lostS: 0, idleS: 0, fullSeen: new Set() };
  DAY = d;
  DEADLINE = Date.now() + 60_000;
  try { return { ...play(seed, false, days * 24, true, false, undefined, persona), day: d }; } finally { DAY = null; }
}
it('a day in the life: check-ins, time away and sleep', () => {
  const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
  const DAYS = Number(env.DAYS ?? 10); // DAYS=21 for longer runs
  const seeds = (env.SEEDS ?? '11,22').split(',').map(Number);
  const runs = PERSONAS.flatMap((p) => seeds.map((seed) => playDays(seed, p, DAYS)));
  const keys = ['Bronze trial', 'Iron trial', 'Steel trial', 'Found the island', 'Titanium trial', 'Hired #2', 'Hired #3', 'Kitchen', 'Attack 10'];
  const day = (h: number | undefined) => (h === undefined ? '—' : `day ${(h / 24 + 1).toFixed(1)}`);
  const head = `${''.padEnd(20)} ${runs.map((r) => `${r.persona} ${r.seed}`.padStart(13)).join('')}`;
  const rows = keys.map((k) => `${k.padEnd(20)} ${runs.map((r) => day(r.times[k]).padStart(13)).join('')}`);
  const realH = DAYS * 24;
  const stats = runs.map((r) => `${`${r.persona} ${r.seed}`.padEnd(13)} ${(r.state.time / 3600).toFixed(0)} game hours in ${realH} real (${Math.round((100 * r.state.time) / 3600 / realH)}%) · ${(r.day.checkIns / DAYS).toFixed(1)} check-ins a day, ${r.day.storeAlerts} from a full store · lost past the offline limit ${(r.day.lostS / 3600 / DAYS).toFixed(1)} h a day · idle while away ${(r.day.idleS / 3600 / DAYS).toFixed(1)} h a day · Inn ${r.state.inn} (away limit ${(offlineLimit(r.state) / 3600).toFixed(1)} h) · lost to full stores ${Math.round(r.state.lostToCap)}`);
  console.log(['', `A day in the life: real days to each milestone (${DAYS} days; 10 h of check-ins, 4 h away, 2 h of check-ins, 8 h asleep)`, head, ...rows, '', ...stats].join(String.fromCharCode(10)));
  for (const r of runs) expect(r.times['Iron trial']).toBeDefined();
}, 20 * 60 * 1000);

// How long the island ferry really takes (2026-12-06, FERRY=1): from the island found, its goods from empty stores
// (hirelings gathering alongside), and the board's crowns with a purse big enough to see the rate.
(((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FERRY) ? it : it.skip)('ferry: real hours', async () => {
  const { serialize, deserialize } = await import('../src/core/state');
  const out: string[] = [];
  for (const seed of [11, 22, 33]) {
    const full = play(seed, false, 200);
    const tIsland = full.times['Found the island'];
    const base = play(seed, false, tIsland).state;
    const clone = () => deserialize(serialize(base))!;
    const p = PROJECTS.find((x) => x.id === 'ferry')!;
    // A) the goods, from nothing in stock (hirelings keep gathering alongside, as in play)
    const s = clone();
    for (const k of Object.keys(p.items)) s.bank[k as ItemId] = 0;
    const t0 = s.time;
    for (let i = 0; i < 80 && !Object.entries(p.items).every(([k, v]) => have(s, k as ItemId) >= (v as number)); i++) {
      const short = (Object.entries(p.items) as [ItemId, number][]).find(([k, v]) => k !== 'titaniumBar' && have(s, k) < v);
      if (short) { if (short[0] === 'gears' && have(s, 'titaniumBar') < 1) { gatherTo(s, 'titaniumOre', 1e9, 1800); craft(s, 'smelt-titanium', () => have(s, 'titaniumBar') >= 15, 1800); } makeRoom(s, short[0], short[1]); stockUp(s, short[0], short[1]); continue; }
      gatherTo(s, 'titaniumOre', 1e9, 1800); craft(s, 'smelt-titanium', () => have(s, 'titaniumBar') >= 25, 1800);
    }
    const goodsH = (s.time - t0) / 3600;
    const ok = Object.entries(p.items).map(([k, v]) => `${k} ${Math.floor(have(s, k as ItemId))}/${v}`).join(', ');
    // B) 3,000 crowns from the board, doing useful gathering while waiting for postings
    const c = clone();
    c.crowns = 0;
    c.stores = { ...(c.stores ?? {}), treasury: 20 }; // a purse big enough to see the earning rate
    const e0 = c.stats.crownsEarned, t1 = c.time;
    let boardS = 0;
    const marks: string[] = [];
    for (let i = 0; i < 2000 && c.stats.crownsEarned - e0 < 9000; i++) {
      const b0 = c.time; const before = c.stats.crownsEarned - e0; workTheBoard(c); boardS += c.time - b0;
      if (c.time === b0) { gatherTo(c, 'titaniumOre', 1e9, 600); if (c.time === b0) advance(c, 600); } // wait for postings
      for (const m of [3000, 6000, 9000]) if (before < m && c.stats.crownsEarned - e0 >= m) marks.push(`${m}: ${((c.time - t1) / 3600).toFixed(1)} h (${(boardS / 3600).toFixed(1)} h making)`);
    }
    out.push(`seed ${seed}: island found at ${tIsland} h · goods ${goodsH.toFixed(1)} h (${ok}) · crowns from the board: ${marks.join(', ')} · ferry built in the full run at ${full.times['Titanium trial']} h`);
  }
  // C) the full run between finding the island and the ferry: time by job, and what the ferry waited on.
  for (const seed of [11, 22, 33]) {
    const full = play(seed, false, 200);
    const from = full.times['Found the island'] * 3600, to = full.times['Titanium trial'] * 3600;
    TRACE = { from, to, byJob: {}, why: {}, lastRound: 0, lastWhy: '' };
    try { play(seed, false, full.times['Titanium trial'] + 1); } finally { /* read below */ }
    const tr = TRACE; TRACE = null;
    const hrs = (x: number) => (x / 3600).toFixed(1);
    const jobs = Object.entries(tr.byJob).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `    ${k.padEnd(32)} ${hrs(v)} h`);
    const why = Object.entries(tr.why).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => k.startsWith('  sim') || k.startsWith('round') ? `    ${String(v).padStart(5)}x  ${k}` : `    ${hrs(v).padStart(5)} h  ${k}`);
    const inWin = Object.entries(full.times).filter(([, h]) => h * 3600 >= from && h * 3600 <= to).sort((a, b) => a[1] - b[1]).map(([k, h]) => `${k} ${h}`).join(' · ');
    out.push('', `seed ${seed}: island at ${hrs(from)} h, ferry at ${hrs(to)} h (${hrs(to - from)} h). Milestones in between: ${inWin}`, '  Time by job:', ...jobs, '  What the ferry was waiting on (by time):', ...why);
  }
  console.log(['', 'Island ferry, measured', ...out].join(String.fromCharCode(10)));
}, 10 * 60 * 1000);

// Optional: TRADES_COMPARE=1 npx vitest run tests/hireling-sim.test.ts — hand-picked jobs vs trades (2026-12-14), 8 seeds.
it.skipIf(!SIM_ENV.TRADES_COMPARE)('hand-picked hireling jobs vs trades, averaged over seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const keys = ['River Bridge', 'Titanium trial', 'Hired #2', 'Hired #3', 'Smithing 40'];
  for (const food of [false, true]) for (const on of [false, true]) {
    TRADES_ON = on;
    const rs = seeds.map((sd) => play(sd, false, 260, food));
    const avg = (k: string) => (rs.reduce((a, r) => a + (r.times[k] ?? 280), 0) / rs.length).toFixed(1);
    console.log(`${on ? 'trades    ' : 'hand-picked'} food ${food}: ${keys.map((k) => `${k} ${avg(k)}`).join(' · ')} · earned ${Math.round(rs.reduce((a, r) => a + Number(/earned (\d+)/.exec(r.end)![1]), 0) / rs.length)}`);
  }
  TRADES_ON = false;
}, 900_000);

// Optional: CREWXP_COMPARE=1 npx vitest run tests/hireling-sim.test.ts -t "Crew XP" — the share of XP hirelings' work gives you (2026-12-15).
it.skipIf(!SIM_ENV.CREWXP_COMPARE)('Crew XP share, averaged over seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const keys = ['Iron trial', 'Steel trial', 'River Bridge', 'Titanium trial', 'Hired #2', 'Hired #3', 'Smithing 40'];
  const was = CREW_XP.share;
  for (const trades of [false, true]) for (const share of [0, 0.15, 0.25]) {
    TRADES_ON = trades; CREW_XP.share = share;
    const rs = seeds.map((sd) => play(sd, false, 260, true));
    const avg = (k: string) => `${k} ${(rs.reduce((a, r) => a + (r.times[k] ?? 280), 0) / rs.length).toFixed(1)} (${rs.filter((r) => r.times[k] !== undefined).length})`;
    const lv = (['mining', 'woodcutting', 'fishing', 'farming', 'smithing', 'cooking', 'crafting', 'construction'] as const).map((k) => `${k} ${(rs.reduce((a, r) => a + level(r.state, k), 0) / rs.length).toFixed(1)}`);
    console.log(`share ${share} trades ${trades}: ${keys.map(avg).join(' · ')} · end h ${(rs.reduce((a, r) => a + r.state.time, 0) / rs.length / 3600).toFixed(0)} · ${lv.join(', ')}`);
  }
  TRADES_ON = false; CREW_XP.share = was;
}, 900_000);

// Optional: RITES_COMPARE=1 npx vitest run tests/hireling-sim.test.ts -t "Rites": crowns lost to a full purse with and without one held.
it.skipIf(!SIM_ENV.RITES_COMPARE)('Rites, averaged over seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6];
  TRADES_ON = TRADER_ON = ORDERS_ON = ARCANE = CRAFT_EARLY = true;
  for (const on of [false, true]) {
    RITES_ON = on; RITE_FROM.length = 0;
    const rs = seeds.map((sd) => play(sd, false, 400, true));
    const mean = (f: (r: Result) => number) => Math.round(rs.reduce((a, r) => a + f(r), 0) / rs.length);
    console.log(`RITES ${on} · Titanium trial ${(rs.reduce((a, r) => a + (r.times['Titanium trial'] ?? 400), 0) / 6).toFixed(1)} h · sanctums ${rs.filter((r) => r.state.buildings.sanctum).length}/6 · held from ${RITE_FROM.map((x) => x.toFixed(0)).join(',')} h · lost ${mean((r) => r.state.stats.crownsLost ?? 0)} · magic ${mean((r) => level(r.state, 'magic'))} · h ${mean((r) => r.state.time / 3600)}`);
  }
  TRADES_ON = TRADER_ON = ORDERS_ON = RITES_ON = ARCANE = CRAFT_EARLY = false;
}, 900_000);

// Optional: ORDERS_COMPARE=1 npx vitest run tests/hireling-sim.test.ts — trades alone, with a trader, and with the Order Book.
it.skipIf(!SIM_ENV.ORDERS_COMPARE)('the Order Book, averaged over seeds', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  const keys = ['River Bridge', 'Titanium trial', 'Hired #2', 'Hired #3', 'Smithing 40'];
  TRADES_ON = true;
  for (const [name, tr, or] of [['trades only', false, false], ['+ trader', true, false], ['+ order book', true, true], ['+ all ticked', true, true]] as const) {
    TRADER_ON = tr; ORDERS_ON = or; ORDERS_ALL = name === '+ all ticked';
    const rs = seeds.map((sd) => play(sd, false, 260));
    const mean = (f: (r: Result) => number) => Math.round(rs.reduce((a, r) => a + f(r), 0) / rs.length);
    const avg = (k: string) => (rs.reduce((a, r) => a + (r.times[k] ?? 280), 0) / rs.length).toFixed(1);
    console.log(`${name.padEnd(13)} ${keys.map((k) => `${k} ${avg(k)}`).join(' · ')} · read it ${rs.filter((r) => r.state.research.includes('orderBook')).length}/8 · commissions ${mean((r) => r.state.stats.commissions)} · earned ${mean((r) => r.state.stats.crownsEarned)} · trader ${mean((r) => r.state.stats.traderCrowns ?? 0)} · lost to a full purse ${mean((r) => r.state.stats.crownsLost ?? 0)} · hours ${(rs.reduce((a, r) => a + r.state.time, 0) / rs.length / 3600).toFixed(1)}`);
  }
  TRADES_ON = TRADER_ON = ORDERS_ON = ORDERS_ALL = false;
}, 900_000);
