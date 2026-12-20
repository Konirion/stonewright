// The Masterwork (design doc: The Masterwork, 2026-12-15): the old smiths' unfinished star. You find it when you relight
// the old forge, the town brings it home when you next retire, and you fill it over your later runs: eight discs, one a
// metal, then its heart. Everything in it is kept through retirement. No DOM.
//
// Every bar, part and plank is worked in by your own action. No bonus speeds that up and no hireling can do it, so the
// hours here are real hours. Each disc is ten layers, and the last one waits for the disc's deed.
import { METALS, type ItemId } from './data';
import { actionTime, xpPerAction } from './formulas';
import type { GameState } from './state';
import { level, log, pay } from './engine';

/** A material in a disc: how many, the seconds one action takes, and how many items it works in. */
export interface StarPart { item: ItemId; qty: number; secs: number; lot: number; skill: 'smithing' | 'construction' | 'crafting' }
export interface StarDeed { label: string; goal: number; /** How it counts while you're away. */ away: string }
export interface DiscDef { metal: string; name: string; icon: string; desc: string; parts: StarPart[]; deed: StarDeed }

const sm = (item: ItemId, qty: number, secs: number, lot = 1): StarPart => ({ item, qty, secs, lot, skill: 'smithing' });
const bu = (item: ItemId, qty: number, secs: number): StarPart => ({ item, qty, secs, lot: 1, skill: 'construction' });
const ge = (item: ItemId, qty: number, secs: number): StarPart => ({ item, qty, secs, lot: 1, skill: 'crafting' });
const there = (what: string): string => `Counts while you're away, if you leave yourself to ${what}.`;

export const DISCS: DiscDef[] = [
  { metal: 'bronze', name: 'The hollow', icon: 'mining', desc: 'A pickaxe over Kettle Hollow, where you dug your first ore.',
    parts: [sm('bronzeBar', 10000, 3), sm('rivets', 10000, 6, 10), bu('planks', 4000, 3)],
    deed: { label: 'Catch 2,000 shrimp in frenzies', goal: 2000, away: there('fish the shallows') } },
  { metal: 'iron', name: 'The furnace', icon: 'coal-pile', desc: 'The coal heap by the blast furnace, the day it was first lit.',
    parts: [sm('ironBar', 6000, 5), sm('nails', 6000, 6, 10), bu('bricks', 3000, 6)],
    deed: { label: 'Beat Ironbristle 50 times', goal: 50, away: there('fight in Greyback Hills') } },
  { metal: 'steel', name: 'The road', icon: 'stone-path', desc: 'The road over the river bridge, out of the valley.',
    parts: [sm('steelBar', 3500, 10), sm('hinges', 3000, 5), bu('hardPlanks', 3000, 6)],
    deed: { label: 'Fill 500 orders from the Board', goal: 500, away: "Orders a trader hands in count too, even while you're away." } },
  { metal: 'titanium', name: 'The crossing', icon: 'compass', desc: 'A compass for the ferry to Bluewater Isle.',
    parts: [sm('titaniumBar', 2400, 18), sm('gears', 1500, 12), ge('cutSapphire', 100, 120)],
    deed: { label: 'Win a fight on the Saltreach in 5 storms', goal: 5, away: there('fight on the Saltreach') } },
  { metal: 'cobalt', name: 'The island', icon: 'double-fish', desc: 'Two tuna, for the years of fishing off the isle.',
    parts: [sm('cobaltBar', 1200, 45), sm('bearings', 800, 20), bu('exoticPlanks', 1500, 15)],
    deed: { label: 'Catch 5,000 tuna', goal: 5000, away: 'Your crew\'s catch counts too, and so does time away.' } },
  { metal: 'mithril', name: 'The lake', icon: 'moon', desc: 'The moon over Mistmere, the way it looks from the pass.',
    parts: [sm('mithrilBar', 750, 90), sm('springs', 500, 45), bu('yewPlanks', 1000, 20)],
    deed: { label: 'Catch char in 3 fogs on Mistmere', goal: 3, away: there('fish Mistmere') } },
  { metal: 'adamantine', name: 'The steps', icon: 'crystal-growth', desc: 'Crystals from the black terraces of the Ashen Steps.',
    parts: [sm('adamantineBar', 400, 240), sm('plates', 400, 90), ge('cutDiamond', 50, 300)],
    deed: { label: 'Beat the Ash Wyrm 25 times', goal: 25, away: there('fight on the Ashen Steps') } },
  { metal: 'orichalcum', name: 'The old forge', icon: 'rune-stone', desc: 'The mark the old smiths cut over their own door.',
    parts: [sm('orichalcumBar', 300, 360), sm('sigils', 250, 180), bu('ironwoodPlanks', 1500, 20)],
    deed: { label: 'Beat the Last Warden 50 times', goal: 50, away: there('fight at Emberfall') } },
];
export const STAR_LAYERS = 10;
export const HEART = { stones: 100, crowns: 500000 };
/** A finished disc: smelting and forging that metal is this much faster, in every run. */
export const DISC_SPEED = 0.05;
/** Working something in gives this share of the XP the same time at a bench would, before any speed bonus. */
export const STAR_XP = 0.75;

export interface Star {
  /** Brought home: you can work on it. Until then it's only been found. */
  home: boolean;
  /** Items worked in, by disc and part. */
  in: number[][];
  /** Each disc's deed so far. */
  deeds: number[];
  /** The storm and the fog last counted (when each ends), so one counts once. */
  last?: Record<number, number>;
  /** The heart: heartstones and crowns put in. */
  stones: number; crowns: number;
  done?: boolean;
}
export const newStar = (home: boolean): Star => ({ home, in: DISCS.map((d) => d.parts.map(() => 0)), deeds: DISCS.map(() => 0), stones: 0, crowns: 0 });

export const star = (s: GameState): Star | undefined => s.legacy.star;
export const starHome = (s: GameState): boolean => !!s.legacy.star?.home;

const EPS = 1e-6;
export const partIn = (s: GameState, d: number, p: number): number => s.legacy.star?.in[d]?.[p] ?? 0;
export const discDone = (s: GameState, d: number): boolean => DISCS[d].parts.every((p, i) => partIn(s, d, i) >= p.qty - EPS);
export const discsDone = (s: GameState): number => DISCS.filter((_, d) => discDone(s, d)).length;
export const deedDone = (s: GameState, d: number): boolean => (s.legacy.star?.deeds[d] ?? 0) >= DISCS[d].deed.goal;
/** Seconds of work in a whole disc, and in what's left of it. */
export const discSeconds = (d: number): number => DISCS[d].parts.reduce((a, p) => a + (p.qty / p.lot) * p.secs, 0);
export const discLeft = (s: GameState, d: number): number => DISCS[d].parts.reduce((a, p, i) => a + ((p.qty - partIn(s, d, i)) / p.lot) * p.secs, 0);
export const discShare = (s: GameState, d: number): number => (discDone(s, d) ? 1 : Math.min(0.999, 1 - discLeft(s, d) / discSeconds(d)));
/** The layer being worked, 0 to 9: the first that still needs something. */
export const discLayer = (s: GameState, d: number): number =>
  Math.min(STAR_LAYERS - 1, ...DISCS[d].parts.map((p, i) => Math.floor((partIn(s, d, i) / p.qty) * STAR_LAYERS + EPS)));
/** How many of a part this layer brings it up to. */
export const layerGoal = (s: GameState, d: number, p: number): number => (DISCS[d].parts[p].qty / STAR_LAYERS) * (discLayer(s, d) + 1);

/** The next part this layer needs that's in the Storehouse: its index, or what's missing. */
export function nextPart(s: GameState, d: number): { part: number } | { short: ItemId[] } {
  const short: ItemId[] = [];
  for (const [i, p] of DISCS[d].parts.entries()) {
    if (partIn(s, d, i) >= layerGoal(s, d, i) - EPS) continue;
    if ((s.bank[p.item] ?? 0) >= p.lot - EPS) return { part: i };
    short.push(p.item);
  }
  return { short };
}

/** Why you can't work on a disc now (materials aside), or null. */
export function discLock(s: GameState, d: number): string | null {
  if (!starHome(s)) return 'The star is still at Emberfall';
  if (discDone(s, d)) return 'Finished';
  if (discLayer(s, d) === STAR_LAYERS - 1 && !deedDone(s, d)) return `The last layer waits: ${DISCS[d].deed.label[0].toLowerCase()}${DISCS[d].deed.label.slice(1)}`;
  return null;
}

/** Why the heart can't be worked on yet, or null. The old Masterwork's needs moved here. */
export function heartLock(s: GameState): string | null {
  if (!starHome(s)) return 'The star is still at Emberfall';
  const left = DISCS.length - discsDone(s);
  if (left) return `Finish every disc first (${DISCS.length - left} of ${DISCS.length})`;
  if (s.trophies.length < METALS.length) return `Show every gear set in the trophy hall (${s.trophies.length} of ${METALS.length})`;
  if (!s.diaries.includes(10)) return 'Finish the Last Seam diary';
  if (level(s, 'crafting') < 90) return 'Needs Crafting 90';
  return null;
}
/** Put what you hold into the heart, up to what it still needs. Finishing it finishes the star, for good. */
export function feedHeart(s: GameState, what: 'stones' | 'crowns'): string | null {
  const lock = heartLock(s);
  if (lock) return lock;
  const x = s.legacy.star!;
  if (what === 'stones') {
    const n = Math.min(HEART.stones - x.stones, Math.floor(s.bank.heartstone ?? 0));
    if (n <= 0) return 'You have no heartstones to put in';
    pay(s, { heartstone: n });
    x.stones += n;
  } else {
    const n = Math.min(HEART.crowns - x.crowns, Math.floor(s.crowns));
    if (n <= 0) return 'You have no crowns to put in';
    s.crowns -= n;
    x.crowns += n;
  }
  if (!x.done && x.stones >= HEART.stones && x.crowns >= HEART.crowns) {
    x.done = true;
    log(s, 'You set the heart. The Masterwork is finished.');
  }
  return null;
}

/** Called from journal.ts tally: what you do counts toward the deeds once the star is home. */
export function countDeeds(s: GameState, key: string, n: number): void {
  const x = s.legacy.star;
  if (!x?.home) return;
  const add = (d: number, k: number) => { if (x.deeds[d] < DISCS[d].deed.goal) x.deeds[d] = Math.min(DISCS[d].deed.goal, x.deeds[d] + k); };
  // One storm or one fog counts once, however much you win or catch in it.
  const once = (d: number) => { const end = s.event?.until ?? 0; if (x.last?.[d] === end) return; x.last = { ...(x.last ?? {}), [d]: end }; add(d, 1); };
  if (key === 'frenzied:shrimp') add(0, n);
  else if (key === 'boss:2') add(1, n);
  else if (key === 'order') add(2, n);
  else if (key === 'storm:4') once(3);
  else if (key === 'tuna') add(4, n);
  else if (key === 'fog:lakeChar') once(5);
  else if (key === 'boss:7') add(6, n);
  else if (key === 'boss:9') add(7, n);
}

/** A finished disc's boon for work on a metal (by its rung). */
export const discMult = (s: GameState, rung: number): number => {
  if (!s.legacy.star) return 1;
  const d = METALS.findIndex((m) => m.rung === rung);
  return d >= 0 && d < DISCS.length && discDone(s, d) ? 1 + DISC_SPEED : 1;
};

// ---------- The wall (design doc: The late ages, 2026-12-15) ----------

/**
 * The late metals are hard to work until your family has earned enough Legacy: mining, smelting and forging them takes
 * `slow` times as long with none, falling evenly to full speed at `need`. Earned, not held, so spending costs nothing.
 * The crew and the Works are slowed the same way.
 */
export const WALL: Record<number, { slow: number; need: number }> = {
  6: { slow: 3, need: 60 }, 7: { slow: 5, need: 120 }, 8: { slow: 5, need: 120 }, 9: { slow: 7, need: 200 }, 10: { slow: 10, need: 300 },
};
/** The late metals' ores, by item: coal, gems and crystals dug in the same areas aren't slowed. */
const WALL_ORES = new Set<ItemId>([...METALS.map((m) => m.ore), 'seamOre']);
export const oreWall = (s: GameState, n: { item: ItemId; rung: number }): number => (WALL_ORES.has(n.item) ? wallMult(s, n.rung) : 1);
export const wallMult = (s: GameState, rung: number): number => {
  const w = WALL[rung];
  return w ? 1 + (w.slow - 1) * Math.max(0, 1 - s.legacy.earned / w.need) : 1;
};
/** A slowed metal gives at least this many times the XP an hour of the metal before it (2026-12-16). */
export const WALL_XP_STEP = 1.05;
/** The rungs with a metal of their own to mine and smelt, in order; 10 is seam ore. */
const METAL_RUNGS = [...METALS.map((m) => m.rung), 10];
/**
 * More XP an action for a slowed metal (2026-12-16). Slower work cut the XP an hour too, so with no Legacy smelting
 * Cobalt taught more than smelting Adamantine. Each slowed metal's XP is raised just enough to pay WALL_XP_STEP times
 * the one before it, and by nothing once it pays that anyway. The slowness itself doesn't change.
 */
export const wallXp = (s: GameState, rung: number): number => {
  if (wallMult(s, rung) <= 1) return 1;
  const prev = METAL_RUNGS[METAL_RUNGS.indexOf(rung) - 1];
  if (!prev) return 1;
  const perSec = (r: number): number => xpPerAction(r) / actionTime(1, r) / wallMult(s, r);
  return Math.max(1, (WALL_XP_STEP * perSec(prev) * wallXp(s, prev)) / perSec(rung));
};
/**
 * Past level 80, the metals you work all game anyway teach less (2026-12-19): metal ore a fifth, smelting and forging
 * 0.75. Otherwise Mining and Smithing reach 99 by themselves. Coal, gems, silver and gold teach as much as ever.
 */
export const LATE_METAL_XP = { ore: 0.2, bars: 0.75 };
export const metalOre = (n: { item: ItemId }): boolean => WALL_ORES.has(n.item);
export const oreXp = (s: GameState, n: { item: ItemId; rung: number }): number => (WALL_ORES.has(n.item) ? wallXp(s, n.rung) : 1);
