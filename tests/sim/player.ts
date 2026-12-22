// The simulated player (2026-12-15): opens the game, changes a few things, leaves, and comes back later or when an
// alert says to. Nearly all of a real player's game time is spent away (profiles.ts), and time away can run in
// 5-minute steps (the game's own posting interval) with no loss, so a run costs far less than the old 30-second sims.
import { GameState, deserialize, newGame, serialize } from '../../src/core/state';
import { advance, advanceAway, deliverAll, deliverLock, offlineLimit, projectLock, AWAY_MIN_POSTINGS, REFRESH_S, refreshIndex } from '../../src/core/town';
import { assign, hire, hireFee, hireLock } from '../../src/core/hirelings';
import { chainLock, have, itemCap, level, nodeById, purseCap } from '../../src/core/engine';
import { GEAR_PIECES, ITEMS, METALS, gearItem, type Cost, type ItemId, type SkillId } from '../../src/core/data';
import { buyHeirloom, retire, retirePoints } from '../../src/core/legacy';
import { SPELLS } from '../../src/core/data';
import { underWay } from '../../src/core/staged';
import { fillMana, setSpell, spellLock, spellSlots } from '../../src/core/spells';
import { QUESTS, currentQuest, stepDone } from '../../src/core/journal';
import { autoEquip, combatLevel } from '../../src/core/combat';
import { tradeOf, type TradeId } from '../../src/core/trades';
import { seeded, shop, type Shopper } from '../players';
import { FOCUS, Planner } from './planner';
import { Appraiser, shopByWorth, type Line } from './worth';
import type { Profile } from './profiles';

/** Who does what, in hiring order: a smith and builder make what builds are short of, then food, raw stock and herbs. */
/** CREW=gather,food,metal npm run sim: another order (2026-12-18); any trades left out follow in the usual order. */
/** NO_SPELLS=1 npm run sim: the same games with the Sanctum built and nothing cast, to compare. */
const SIM_ENV = (globalThis as unknown as { process: { env: Record<string, string> } }).process.env;
const USUAL: TradeId[] = ['metal', 'wood', 'food', 'gather', 'herb'];
const FIRST = (SIM_ENV.CREW ?? '').split(',').filter(Boolean) as TradeId[];
const CREW: TradeId[] = [...FIRST, ...USUAL.filter((x) => !FIRST.includes(x))];
const NO_SPELLS = !!SIM_ENV.NO_SPELLS;
/** SIDE=rods,potions,magic,rites (any of them, or none): which side skills they take up. Rites are left out by default: they cost a first run about 94 h. */
const SIDE = new Set((SIM_ENV.SIDE ?? 'rods,potions,magic,rites').split(','));
/**
 * How they choose bonuses (2026-12-18). By default they work out what each would add and how long it takes to pay back
 * (worth.ts), and buy what pays back within PAYBACK of the hours played so far. BONUS=taste: by whim, as before.
 */
const BY_WORTH = SIM_ENV.BONUS !== 'taste';
const PAYBACK = Number(SIM_ENV.PAYBACK ?? 0.5);
/** ACOLYTE=1: the fifth hireling is an acolyte from Magic 40, feeding the pickaxe. ALTAR=1: the altar only, to compare. */
const ACOLYTE_ON = !!SIM_ENV.ACOLYTE, ALTAR_ON = !!SIM_ENV.ALTAR;
const H = 3600;

export interface Mark { what: string; h: number; day: number }
export interface RunResult {
  profile: string; seed: number; marks: Mark[]; stuck: string | null; hours: number; realDays: number;
  looks: number; alerts: number; presentH: number; lostH: number; idleShare: number;
  curve: { h: number; total: number; lv: Record<string, number>; /** Raw XP, which keeps counting past 99. */ xp: Record<string, number>; /** The part hirelings taught. */ taught: Record<string, number>; crowns: number; delivered: number; crew: number }[];
  bought: Record<string, number>; crew: number; cpuMs: number; dead: [string, number][];
  jobs: Record<string, number>; doing: Record<string, number>;
  /** What every bonus was worth as each age ended (--worth). */
  worth: { age: string; h: number; lines: Line[] }[];
}
export interface RunOpts { /** Keep what every bonus was worth at each age's end. */ worth?: boolean; maxHours?: number; from?: string; stallH?: number; trace?: (line: string) => void; saves?: (quest: string, save: string) => void; stopAt?: string; /** Ages to retire at, one a run ('cobalt'), then play on to the end. */ retireAt?: string[]; /** Heirlooms bought, in order, as each new run starts. */ spend?: string[]; /** Legacy points to start a new game with. */ held?: number }

export function play(p: Profile, seed: number, o: RunOpts = {}): RunResult {
  const t0 = performance.now();
  let s: GameState = o.from ? deserialize(o.from)! : newGame(0);
  if (!o.from) s.seed = seed;
  if (o.held) { s.legacy.held = o.held; s.legacy.retirements = 1; }
  // A game that starts with Legacy and never retires buys its heirlooms now (a loyal hand has no one to keep).
  if (o.held && !o.retireAt?.length) for (const id of o.spend ?? []) buyHeirloom(s, id);
  const retireAt = [...(o.retireAt ?? [])];
  let run = 1;
  const rnd = seeded(seed * 7919 + 17);
  const exp = (mean: number) => -Math.log(1 - rnd()) * mean;
  let me: Shopper = { bought: {}, goal: null, goalSince: 0 };
  let judge = new Appraiser(s, PAYBACK);
  let plan = new Planner(s, rnd, BY_WORTH ? judge : null);
  const r: RunResult = { profile: p.name, seed, marks: [], stuck: null, hours: 0, realDays: 0, looks: 0, alerts: 0, presentH: 0, lostH: 0, idleShare: 0, curve: [], bought: me.bought, crew: 0, cpuMs: 0, dead: [], jobs: {}, doing: {}, worth: [] };
  const h = () => s.time / H;
  let real = 0; // real seconds since waking on the first day
  let nextCurve = 0, lastMove = h(), sig = '', seen = { quests: s.trials.length, crew: s.hirelings.length, projects: s.projects.length, outposts: Object.keys(s.outposts).length };
  const mark = (what: string) => { r.marks.push({ what: run > 1 ? `run ${run} ${what}` : what, h: +h().toFixed(1), day: +(real / 86400).toFixed(1) }); o.trace?.(`${h().toFixed(1)} h  ${what}`); };

  const look = (alert: boolean) => {
    r.looks++; if (alert) r.alerts++;
    const secs = Math.max(30, exp(p.lookMin * 60));
    plan.again = 0;
    // One of each piece of gear is kept back for the Trophy Hall, as a player would, or board orders take every sword.
    const kept = METALS.filter((m) => !s.trophies.includes(m.id)).flatMap((m) => GEAR_PIECES.map((g) => gearItem(m.id, g.slot))).filter((k) => have(s, k) >= 1);
    autoEquip(s);
    for (const k of kept) s.bank[k] = have(s, k) - 1;
    deliverAll(s);
    for (const k of kept) s.bank[k] = have(s, k) + 1;
    if (s.applicant && !hireLock(s) && s.crowns >= hireFee(s)) { hire(s); if (s.hirelings.length > seen.crew) { seen.crew = s.hirelings.length; mark(`hireling ${seen.crew}`); } }
    s.hirelings.forEach((x, i) => { if (!x.job || !(x.job.kind === 'chain' && x.job.chain === CREW[i])) assign(s, x.id, `chain:${CREW[i]}`); });
    const going = !!s.order && !alert && rnd() < 0.8; // a Make that's under way is mostly left to finish
    if (!going) {
      plan.hold = {}; plan.wantCrowns = 0;
      if (s.order || rnd() >= p.side || !plan.side(SIDE)) plan.next();
      if (s.order) s.order.prev = rnd() < p.fallback ? plan.fallback() : null; // what they go back to when the Make ends
      r.doing[plan.why[0] ?? 'nothing'] = (r.doing[plan.why[0] ?? 'nothing'] ?? 0) + 1;
    }
    plan.upkeep(SIDE);
    keepSpells(s);
    if (ALTAR_ON && s.buildings.sanctum) s.altar ??= 'tool:pickaxe';
    if (ACOLYTE_ON && s.hirelings.length >= 5 && !chainLock(s, 'magic')) { // the last one hired
      const h = s.hirelings[4];
      if (!(h.job?.kind === 'chain' && h.job.chain === 'magic')) assign(s, h.id, 'chain:magic');
      s.altar ??= 'tool:pickaxe';
    }
    if (rnd() < p.orders) plan.crewOrders(1);
    stockFor(s, plan.hold);
    me.hold = plan.hold;
    me.keep = plan.wantCrowns;
    const make = (k: ItemId, n: number) => { if (!plan.robs(k)) plan.crewMake({ [k]: n }, 'something to buy'); };
    if (BY_WORTH) { if (p.fixes) shopByWorth(s, judge, me, make, p.fixes); }
    else for (let i = 0; i < p.fixes; i++) shop(s, p.persona, rnd, me, make);
    advance(s, secs); real += secs; r.presentH += secs / H;
    if (!s.job && !s.order) plan.next(); // it ended while they watched
  };

  while (h() < (o.maxHours ?? 1500)) {
    look(false);
    // Leave. Next look: their usual gap, or the morning if that lands at night.
    for (;;) {
      const gap = leave();
      if (gap === 'alert') { look(true); continue; }
      break;
    }
    note();
    if (r.stuck) break;
    if (retireAt.length && s.trials.includes(retireAt[0])) { retireAt.shift(); startOver(); continue; }
    if (FOCUS && level(s, FOCUS) >= 99) { mark(`AGE ${FOCUS} 99`); break; }
    if (!currentQuest(s)) break;
    // Only the Masterwork is left (star.ts), and that fills over later runs: this run has seen everything else.
    if (!retireAt.length && starOnly(s)) { mark('only the Masterwork left'); break; }
    if (o.stopAt && s.trials.includes(o.stopAt)) break;
  }

  /** Retire, spend what they mean to spend, and begin again. Time and the marks run on. */
  function startOver(): void {
    const pts = retirePoints(s).total;
    s = retire(s, 0);
    s.seed = seed + 1000 * run;
    for (const id of o.spend ?? []) buyHeirloom(s, id);
    mark(`RETIRED +${pts}, ${s.legacy.held} held`);
    run++;
    judge = new Appraiser(s, PAYBACK);
    plan = new Planner(s, rnd, BY_WORTH ? judge : null);
    me = { bought: me.bought, goal: null, goalSince: 0 };
    sig = ''; lastMove = h();
    seen = { quests: s.trials.length, crew: s.hirelings.length, projects: s.projects.length, outposts: 0 };
  }

  function leave(): 'alert' | 'back' {
    const dayT = (real % 86400) / H;
    const wake = (Math.floor(real / 86400) + 1) * 86400;
    let back = real + Math.max(120, exp(p.gapMin * 60));
    if (dayT >= p.awakeH || (back % 86400) / H >= p.awakeH || back >= wake) back = wake + exp(20 * 60);
    const limit = offlineLimit(s);
    const start = real, crew = new Set(s.hirelings.filter(stopped).map((x) => x.id));
    let full = s.crowns >= purseCap(s) - 1, working = !!s.job || !!s.order, ready = canFinish(s), away = 0, alerted = false;
    const lost0 = s.stats.crownsLost ?? 0;
    const going = new Set(leavingSoon(s)); // on the board in front of them as they left
    let orderNotes = 0, storeFull = filled(s), capped = false;
    const missed0 = s.stats.missed ?? 0;
    while (real < back - 1) {
      const dt = Math.min(300, back - real);
      const live = Math.min(dt, limit - away);
      if (live > 0) { advanceAway(s, live); away += live; }
      if (dt > live) { s.farmTime += dt - Math.max(0, live); r.lostH += (dt - Math.max(0, live)) / H; }
      real += dt;
      if (alerted || capped) continue;
      let a = false;
      if (away >= limit) { capped = true; a = true; } // "Time away has stopped counting"
      const off = leavingSoon(s).filter((id) => !going.has(id));
      if (off.length && orderNotes < 2) { orderNotes++; off.forEach((id) => going.add(id)); a = true; } // "An order is about to come down"
      if (!storeFull && filled(s)) { storeFull = true; a = true; }
      if (working && !s.job && !s.order) { working = false; a = true; }
      else if (!working && !s.job && real - start >= 300 && real - start < 600) a = true; // "You have no job"
      for (const x of s.hirelings) if (!crew.has(x.id) && stopped(x)) { crew.add(x.id); a = true; }
      if (!full && (s.stats.crownsLost ?? 0) > lost0) { full = true; a = true; }
      if (!ready && canFinish(s)) { ready = true; a = true; }
      if (a && rnd() < p.answers) {
        const at = real + Math.max(60, exp(p.answerMin * 60));
        if ((at % 86400) / H < p.awakeH && at < back) { back = at; alerted = true; }
      }
    }
    // As catchUp (town.ts): orders get two postings' grace after a while away.
    if (away >= REFRESH_S) { const idx = refreshIndex(s.time + 1e-6); for (const c of s.board.list) if (!c.rush) c.until = Math.max(c.until ?? 0, idx + AWAY_MIN_POSTINGS); }
    s.stats.offlineS = (s.stats.offlineS ?? 0) + away;
    s.stats.missedAway = (s.stats.missedAway ?? 0) + (s.stats.missed ?? 0) - missed0;
    return alerted ? 'alert' : 'back';
  }

  function note(): void {
    if (s.hirelings.length > seen.crew) seen.crew = s.hirelings.length;
    for (const x of s.projects.slice(seen.projects)) mark(`built ${x}`);
    seen.projects = s.projects.length;
    const outs = Object.keys(s.outposts).length;
    if (outs > seen.outposts) { seen.outposts = outs; mark(`outpost ${Math.max(...Object.keys(s.outposts).map(Number))}`); }
    for (const q of s.trials.slice(seen.quests)) { mark(`AGE ${QUESTS.find((x) => x.metal === q)!.name}`); o.saves?.(q, serialize(s)); if (o.worth) r.worth.push({ age: q, h: +h().toFixed(0), lines: judge.report() }); }
    seen.quests = s.trials.length;
    if (h() >= nextCurve) {
      nextCurve = h() + 12;
      const lv = Object.fromEntries((Object.keys(s.xp) as SkillId[]).map((k) => [k, level(s, k)]));
      r.curve.push({ h: +h().toFixed(1), total: Object.values(lv).reduce((a, b) => a + b, 0), lv, xp: Object.fromEntries(Object.entries(s.xp).map(([k, v]) => [k, Math.round(v)])), taught: s.hirelings.reduce<Record<string, number>>((a, x) => { for (const [k, v] of Object.entries(x.taught ?? {})) a[k] = (a[k] ?? 0) + Math.round(v); return a; }, {}), crowns: s.stats.crownsEarned, delivered: s.stats.commissions, crew: s.hirelings.length });
      o.trace?.(`${h().toFixed(0).padStart(5)} h  total ${r.curve[r.curve.length - 1].total}  ${currentQuest(s)?.name}: ${plan.why.slice(0, 7).join(' > ')} [${JSON.stringify(s.order?.need ?? s.job).slice(0, 110)}] cb ${combatLevel(s)} crowns ${Math.round(s.crowns)}/${purseCap(s)}`);
    }
    // Moving: a quest step's count, a level that the build needs, a new build. Total levels count too: slow isn't stuck.
    const q = currentQuest(s);
    const now = `${q?.name}|${q?.steps.map((x) => Math.floor(x.progress(s)[0])).join()}|${s.projects.length}|${Object.values(s.outposts).length}`;
    if (now !== sig) { sig = now; lastMove = h(); }
    else if (h() - lastMove > (o.stallH ?? 800)) r.stuck = `${q?.name}: nothing finished for ${o.stallH ?? 800} h. Doing: ${plan.why.join(' > ')}`;
  }

  o.saves?.('end', serialize(s));
  const js = s.stats.jobS ?? {};
  const total = Object.values(js).reduce((a, b) => a + b, 0) || 1;
  Object.assign(r, { hours: +h().toFixed(1), realDays: +(real / 86400).toFixed(1), crew: s.hirelings.length, idleShare: (js.idle ?? 0) / total, cpuMs: Math.round(performance.now() - t0), dead: Object.entries(plan.dead).sort((a, b) => b[1] - a[1]).slice(0, 12), jobs: Object.fromEntries(Object.entries(js).map(([k, v]) => [k, +(v / total).toFixed(3)]).sort((a, b) => (b[1] as number) - (a[1] as number))) });
  return r;
}

const starOnly = (s: GameState): boolean => { const q = currentQuest(s); return q?.metal === 'lastSeam' && q.steps.every((x) => x.need?.kind === 'star' || stepDone(s, x)) && s.trophies.length === 8 && s.diaries.includes(10) && level(s, 'crafting') >= 90; };
const stopped = (x: GameState['hirelings'][number]): boolean => x.unpaid || (!x.job && !x.make);
/** Orders they hold the goods for that come down within two postings (forecast.ts). */
const leavingSoon = (s: GameState): number[] => s.board.list.filter((c) => !deliverLock(s, c) && (c.until ?? 0) <= Math.floor(s.time / REFRESH_S) + 1 + (c.rush ? 1 : 0)).map((c) => c.id);
/** The store they're gathering into has no room left. */
const filled = (s: GameState): boolean => { const n = s.job?.kind === 'gather' && !s.dropMode ? nodeById(s.job.node) : null; return !!n && have(s, n.item) >= (itemCap(s, n.item) ?? Infinity) - 1; };
/** "Ready to build": the age's project can go up now. */
function canFinish(s: GameState): boolean {
  const need = currentQuest(s)?.steps.find((x) => x.gate)?.need;
  return need?.kind === 'project' && !underWay(s, need.id) && !projectLock(s, need.id);
}
/** Tell the crew to stock what the build in hand needs (the amount to keep, on the Crew tab). */
function stockFor(s: GameState, need: Cost): void {
  for (const [k, n] of Object.entries(need) as [ItemId, number][]) {
    if (ITEMS[k].pool || !tradeOf(k)) continue;
    const st = (s.stock ??= {});
    st[k] = { ...st[k], keep: Math.max(100, Math.ceil(n)), pri: 1 };
  }
}


/** With the Sanctum built, keep on the spells
 * that cast whatever they're doing, then the rest. */
const LIKED = ['wind', 'ripen', 'bounty', 'divining', 'windfall', 'steady', 'banked', 'raise', 'cleancut', 'shoal', 'recall', 'steep', 'ward'];
function keepSpells(s: GameState): void {
  if (!s.buildings.sanctum || NO_SPELLS) return;
  const open = SPELLS.filter((x) => !spellLock(s, x.id)).sort((a, c) => LIKED.indexOf(a.id) - LIKED.indexOf(c.id));
  const want = open.slice(0, spellSlots(s)).map((x) => x.id);
  if (want.join() === (s.spells ?? []).join()) return;
  s.spells = [];
  for (const id of want) setSpell(s, id, true);
  fillMana(s);
}
