// Anonymous stats backfill (2026-12-02). The first time a save gets a stats id, everything it has already done is
// queued, so players from before stats existed are counted too:
// - this run's log and past runs' logs, with the hours each was actually reached;
// - quests, projects and outposts done before the run log existed (2026-12-01), and skill levels already reached,
//   with the time unknown (`bf`), so they count towards "how many got here" but not towards average hours.
// No DOM. The queue is sent by ui/stats.ts.
import { PROJECTS, SKILLS, itemName, projectRef, type Cost, type ItemId } from './data';
import { have, leadershipLevel, level } from './engine';
import { outpostKey, stillNeeded } from './funding';
import { projectNeed } from './staged';
import { QUESTS, currentQuest, questDone, stepDone } from './journal';
import { OUTPOSTS, outpostDef, outpostLock } from './outposts';
import { projectLock } from './town';
import { levelFromXp } from './formulas';
import { STAT_LEVELS, statKey } from './runlog';
import type { GameState, RunEntry, StatEvent } from './state';

const hours = (sec: number): number => Math.round(sec / 360) / 10;

export function backfillStats(s: GameState): void {
  if (s.statsOff) return;
  const q: StatEvent[] = [];
  const run = s.legacy.retirements + 1;
  // Run logs from before v0.0.74 said "Built River bridge" (the project's name); now it's "Built the river bridge".
  const oldName = new Map(PROJECTS.map((p) => [`Built ${p.name}`, `Built ${projectRef(p)}`]));
  const fromLog = (n: number, log: RunEntry[]) => {
    for (const e of log) q.push({ k: statKey(oldName.get(e.label) ?? e.label), run: n, t: hours(e.t), off: hours(e.off), lv: e.lv });
  };
  for (const r of s.legacy.runs ?? []) {
    fromLog(r.n, r.log);
    q.push({ k: 'retired', run: r.n, t: hours(r.t), off: hours(r.off), lv: r.lv });
  }
  fromLog(run, s.runLog ?? []);
  // This run, from before the run log: time unknown.
  const logged = new Set(q.filter((e) => e.run === run).map((e) => e.k));
  const lv = SKILLS.reduce((a, k) => a + levelFromXp(s.xp[k.id]), 0);
  const unknown = (label: string) => { const k = statKey(label); if (!logged.has(k)) { logged.add(k); q.push({ k, run, t: 0, off: 0, lv, bf: 1 }); } };
  for (const qd of QUESTS) if (questDone(s, qd)) unknown(`Finished ${qd.name}`);
  for (const p of PROJECTS) if (s.projects.includes(p.id)) unknown(`Built ${projectRef(p)}`);
  for (const o of OUTPOSTS) if (s.outposts[o.area]) unknown(`Built the ${o.name}`);
  for (const sk of SKILLS) {
    const L = levelFromXp(s.xp[sk.id]);
    for (const T of STAT_LEVELS) if (L >= T) unknown(`lv:${sk.id}:${T}`);
  }
  // Anything queued already (since the id) goes after; the server ignores repeats.
  s.statsQueue = [...q, ...(s.statsQueue ?? [])];
}

// ---------- Purchases, unlocks and achievements (2026-12-02) ----------
// Rather than a hook in every buy function, the save is scanned now and then (ui/stats.ts, every minute) for what it
// has, and anything not reported yet is queued. 'a:' keys are account-wide (achievements, diaries, secrets,
// masteries, heirlooms): sent once ever, as run 0. The rest are this run's. The first scan of a save that's already
// under way marks everything it finds as backfilled (time unknown).

const id = (x: string | number): string => String(x).toLowerCase().replace(/[^a-z0-9-]+/g, '-');

/** Everything the save has that's worth a stat, as keys. */
export function statsHave(s: GameState): string[] {
  const k: string[] = [];
  for (const [b, on] of Object.entries(s.buildings)) if (on) k.push(`bld:${id(b)}`);
  for (const [slot, t] of Object.entries(s.tools)) for (let i = 1; i <= t.tier; i++) k.push(`tool:${id(slot)}:${i}`);
  k.push(`pack:${id(s.packId)}`);
  for (let i = 1; i <= s.carts; i++) k.push(`cart:${i}`);
  for (let i = 1; i <= s.oxcarts; i++) k.push(`oxcart:${i}`);
  for (let i = 1; i <= s.tackle; i++) k.push(`tackle:${i}`);
  for (let i = 1; i <= (s.fertile ?? 0); i++) k.push(`fertile:${i}`); // Fertilised beds (2026-12-03)
  for (let i = 1; i <= (s.irrigation ?? 0); i++) k.push(`irrigation:${i}`);
  for (let i = 1; i <= (s.monuments ?? 0); i++) k.push(`monument:${i}`); // 2026-12-15
  for (let i = 1; i <= (s.yardLevel ?? 0); i++) k.push(`yard:${i}`); // Training yard levels (2026-12-03)
  for (let i = 1; i <= s.straps; i++) k.push(`straps:${i}`);
  for (const [p, n] of Object.entries(s.storehouse)) for (let i = 1; i <= n; i++) k.push(`store:${id(p)}:${i}`);
  for (const [b, n] of Object.entries(s.buildingLevels ?? {})) for (let i = 1; i <= (n ?? 0); i++) k.push(`blvl:${id(b)}:${i}`); // building levels (2026-12-02)
  for (const [w, n] of Object.entries(s.workshop)) for (let i = 1; i <= n; i++) k.push(`workshop:${id(w)}:${i}`);
  for (const r of Object.keys(s.rings)) k.push(`ring:${id(r)}`);
  for (const r of s.research) k.push(`research:${id(r)}`);
  for (let i = 1; i <= s.hirelings.length; i++) k.push(`crew:${i}`);
  for (let i = 1; i <= s.inn; i++) k.push(`inn:${i}`);
  for (let i = 1; i <= s.altarLevel; i++) k.push(`altar:${i}`);
  for (const [a, o] of Object.entries(s.outposts)) {
    for (let i = 1; i <= (o.level ?? 0); i++) k.push(`outpost:${a}:${i}`);
  }
  for (const a of s.achievements) k.push(`a:ach:${id(a)}`);
  for (const d of s.diaries) k.push(`a:diary:${d}`);
  for (const x of s.secrets) k.push(`a:secret:${id(x)}`);
  for (const m of s.legacy.masteries) k.push(`a:mastery:${id(m)}`);
  for (const h of s.legacy.heirlooms) { const n = s.legacy.heirloomLevels?.[h] ?? 1; for (let i = 1; i <= n; i++) k.push(`a:heirloom:${id(h)}:${i}`); }
  return k;
}

/** Queue whatever the save has that hasn't been reported. */
export function scanStats(s: GameState): void {
  if (s.statsOff) return;
  const first = s.statsSeen === undefined && (s.stats.trips > 0 || s.legacy.retirements > 0); // a save already under way
  const seen = new Set(s.statsSeen ?? []);
  const fresh = statsHave(s).filter((k) => !seen.has(k));
  if (!fresh.length && s.statsSeen) return;
  const q = (s.statsQueue ??= []);
  const run = s.legacy.retirements + 1;
  const lv = SKILLS.reduce((a, sk) => a + levelFromXp(s.xp[sk.id]), 0);
  for (const k of fresh) {
    q.push({ k, run: k.startsWith('a:') ? 0 : run, t: hours(s.time - (s.runStart ?? 0)), off: hours(s.stats.offlineS ?? 0), lv, ...(first ? { bf: 1 as const } : {}) });
    seen.add(k);
  }
  s.statsSeen = [...seen];
}

// ---------- The daily snapshot (2026-12-02) ----------
// Sent with every ping; the server keeps the latest one per player per day. Plain numbers only.

export interface StatSnapshot {
  run: number; hours: number; away: number;
  /** Each skill's level. */
  lv: Record<string, number>;
  /** Hours of your own job, by skill or kind. */
  job: Record<string, number>;
  /** The part of `job` that was time away (from v0.0.88). */
  jobAway: Record<string, number>;
  lost: number; lostByPool: Record<string, number>; kos: number; capHits: number; capLostH: number;
  crownsEarned: number; crowns: number; crew: number; crewUnpaid: number; achievements: number; legacyHeld: number;
  /** Efficiency (2026-12-02): crew hours by state, commissions delivered and missed. Walking is in `job.walking`. */
  crewWorkH: number; crewRestH: number; crewUnpaidH: number; crewIdleH: number; delivered: number; missed: number; missedAway: number;
  /** Missed orders you held the goods for (from v0.0.104), and those while away. */
  missedHad: number; missedHadAway: number;
  /** Hours each trade worked and rested and goods it lost, as gatherWork, gatherRest, gatherLost... (from 1.0.14). One level, for the server. */
  crewJobs: Record<string, number>;
  /** How traders do (from 1.0.23; state.ts Stats.trader). orders and sales count from the start of the run. */
  trader: Record<string, number>;
}

export function statSnapshot(s: GameState): StatSnapshot {
  const lost = s.stats.lostByPool ?? {};
  return {
    run: s.legacy.retirements + 1, hours: hours(s.time - (s.runStart ?? 0)), away: hours(s.stats.offlineS ?? 0),
    lv: Object.fromEntries(SKILLS.map((sk) => [sk.id, levelFromXp(s.xp[sk.id])])),
    job: Object.fromEntries(Object.entries(s.stats.jobS ?? {}).map(([k, v]) => [k, hours(v)])),
    jobAway: Object.fromEntries(Object.entries(s.stats.jobAwayS ?? {}).map(([k, v]) => [k, hours(v)])),
    lost: Math.round(Object.values(lost).reduce((a, b) => a + (b ?? 0), 0)),
    lostByPool: Object.fromEntries(Object.entries(lost).map(([k, v]) => [k, Math.round(v ?? 0)])),
    kos: s.stats.knockouts ?? 0, capHits: s.stats.capHits ?? 0, capLostH: hours(s.stats.capLostS ?? 0),
    crownsEarned: Math.round(s.stats.crownsEarned), crowns: Math.round(s.crowns),
    crew: s.hirelings.length, crewUnpaid: s.hirelings.filter((h) => h.unpaid).length,
    achievements: s.achievements.length, legacyHeld: Math.round(s.legacy.held),
    crewWorkH: hours(s.stats.crewWorkS ?? 0), crewRestH: hours(s.stats.crewRestS ?? 0), crewUnpaidH: hours(s.stats.crewUnpaidS ?? 0),
    crewIdleH: hours(s.stats.crewIdleS ?? 0), delivered: s.stats.commissions, missed: s.stats.missed ?? 0, missedAway: s.stats.missedAway ?? 0, missedHad: s.stats.missedHad ?? 0, missedHadAway: s.stats.missedHadAway ?? 0,
    crewJobs: Object.fromEntries(Object.entries(s.stats.crewJobs ?? {}).flatMap(([k, c]) => [[`${k}Work`, hours(c.work)], [`${k}Rest`, hours(c.rest)], [`${k}Lost`, Math.round(c.lost)]] as [string, number][]).filter(([, n]) => n > 0)),
    trader: Object.fromEntries(Object.entries({ orders: s.stats.traderOrders ?? 0, saleCrowns: s.stats.traderCrowns ?? 0, ...s.stats.trader }).map(([k, v]) => [k, Math.round(v)] as [string, number]).filter(([, n]) => n > 0)),
  };
}

// ---------- What's in the way (2026-12-02) ----------
// Sent with each ping, for the report: the current quest's unfinished steps with progress, and everything still
// missing for its age project or outpost (each level short, each material short, crowns short). Game text only.

const MAX_BLOCKERS = 10;

/** What's left before the current quest is done, as short lines. */
export function blockers(s: GameState): string[] {
  const q = currentQuest(s);
  if (!q) return [];
  const out: string[] = [`Quest: ${q.name}`];
  for (const st of q.steps) {
    if (stepDone(s, st)) continue;
    const [c, g] = st.progress(s);
    out.push(g > 1 ? `${st.label} (${Math.floor(c)} of ${g})` : st.label);
  }
  const short = (crowns: number, items: Cost, what: string) => {
    const bits = (Object.entries(items) as [ItemId, number][]).map(([k, n]) => [k, Math.ceil(n - have(s, k))] as const).filter(([, n]) => n > 0)
      .map(([k, n]) => `${n} ${itemName(k, n).toLowerCase()}`);
    if (crowns > s.crowns + 1e-9) bits.push(`${Math.ceil(crowns - s.crowns)} crowns`);
    if (bits.length) out.push(`${what} short: ${bits.join(', ')}`);
  };
  const p = PROJECTS.find((x) => x.gate === q.metal);
  if (p && !s.projects.includes(p.id)) {
    const need = projectNeed(s, p);
    const lv: string[] = [];
    if (p.smithing && level(s, 'smithing') < p.smithing) lv.push(`Smithing ${level(s, 'smithing')} of ${p.smithing}`);
    if (p.leadership && leadershipLevel(s) < p.leadership) lv.push(`Leadership ${leadershipLevel(s)} of ${p.leadership}`);
    if (level(s, 'construction') < p.construction) lv.push(`Construction ${level(s, 'construction')} of ${p.construction}`);
    if (lv.length) out.push(`${projectRef(p)}: ${lv.join(', ')}`);
    const lock = projectLock(s, p.id);
    if (lock && !/^Needs (Smithing|Leadership|Construction) /.test(lock)) out.push(`${projectRef(p)}: ${lock}`);
    short(need.crowns, need.items, projectRef(p));
  }
  if (p?.outpost && !s.outposts?.[p.outpost]) {
    const o = outpostDef(p.outpost)!;
    const lock = outpostLock(s, p.outpost);
    if (lock) out.push(`${o.name}: ${lock}`);
    const need = stillNeeded(s, outpostKey(p.outpost), o.crowns, o.items);
    short(need.crowns, need.items, o.name);
  }
  return out.slice(0, MAX_BLOCKERS).map((l) => l.slice(0, 160));
}
