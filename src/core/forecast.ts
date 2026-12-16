// Away notifications: run a copy of the game forward over the offline limit and note when things stop
// (a storehouse item fills, your job ends, a hireling stops) and when time away stops counting.
// The UI sends these times to the push server when the game goes into the background.
import { ITEMS, itemName, type ItemId } from './data';
import { bedReadyAt, fullKeepGoing, growthRate, have, itemCap, nodeById, plotTended, purseCap, recipeById } from './engine';
import { deserialize, serialize, type GameState } from './state';
import { AWAY_ORDER_SLOWDOWN, REFRESH_S, advance, advanceAway, buildProject, deliverLock, offlineLimit, projectLock } from './town';
import { currentQuest } from './journal';
import { underWay } from './staged';
import { isTrade, shareOf, stockWait, tradeQueue } from './trades';
import { foraging } from './explore';
import { cookInputs, dishById, inputsOf } from './engine';

/**
 * Watch some items' stock in a copy of the game and remember the most each has held (2026-12-14). A look ahead moves in
 * steps of minutes, and a Works or a hireling can take from a store between two looks, so a store that filled looked as
 * if it hadn't: the time to full jumped by hours, or went away. `take` gives an item's peak since the last `take`.
 */
function watchPeaks(s: GameState, items: ItemId[]): { take: (id: ItemId) => number } {
  const held: Partial<Record<ItemId, number>> = {};
  const peak: Partial<Record<ItemId, number>> = {};
  for (const id of items) {
    if (s.bank[id] === undefined) s.bank[id] = 0;
    held[id] = peak[id] = s.bank[id]!;
    Object.defineProperty(s.bank, id, {
      enumerable: true, configurable: true,
      get: () => held[id],
      set: (v: number) => { held[id] = v; if (v > peak[id]!) peak[id] = v; },
    });
  }
  return { take: (id) => { const p = peak[id]!; peak[id] = held[id]!; return p; } };
}

export interface AwayNote { at: number; title: string; body: string; tag: string }

/** How finely the forecast looks: a note can be up to this late. */
const STEP_S = 300;
/** The push server keeps at most 20; the offline-limit note always goes last. */
const MAX_NOTES = 12;
/** At most this many notes about orders coming down, at least an hour apart. */
const ORDER_NOTES = 2;
const ORDER_GAP_S = 3600;

/** Orders you hold the goods for that come down within the next two postings (10 to 20 minutes, at the pace of time away). */
function ordersLeaving(s: GameState): GameState['board']['list'] {
  const idx = Math.floor(s.time / REFRESH_S);
  return s.board.list.filter((c) => !deliverLock(s, c) && (c.until ?? idx + 1) + (c.rush ? 0 : 2 * AWAY_ORDER_SLOWDOWN) <= idx + 2);
}
/** The project that ends the age you're in, if it can be built right now. */
function readyProject(s: GameState): string | null {
  const step = currentQuest(s)?.steps.find((st) => st.gate);
  const need = step?.need;
  if (need?.kind !== 'project' || underWay(s, need.id) || projectLock(s, need.id)) return null; // a stage under way needs nothing from you
  return buildProject(deserialize(serialize(s))!, need.id) === null ? step!.label : null;
}

type Hireling = GameState['hirelings'][number];
/** Someone in a trade rests often and briefly, waiting for a crop or a delivery. Only a rest this long is worth a note. */
const TRADE_REST_S = 45 * 60;
/** Why a hireling isn't working, or null when they are. */
function stopReason(s: GameState, h: Hireling): string | null {
  if (h.unpaid) return 'Unpaid, and won\'t work until you pay them.';
  if (!h.job) return 'Idle, waiting for a job.';
  if (h.job.kind === 'gather' && h.job.resting) return 'Resting: the Storehouse has no room for what they gather.';
  if (h.job.kind !== 'chain' || h.step) return null;
  const t = h.job.chain;
  if (!isTrade(t)) return 'They\'ve made all you asked for, or run out of materials.';
  if (s.beds.some((bed, i) => bed.plantedAt !== null && plotTended(s, i) && (t === 'food' || t === 'herb' || bed.owner === h.id))) return null; // waiting on a crop
  const waits = tradeQueue(s, t).filter((k) => shareOf(s, k) < 0.9).map((k) => stockWait(s, t, k)).filter((x): x is string => !!x);
  return waits.length ? `Resting: they need ${waits[0]}.` : 'Resting: everything they look after is stocked.';
}

const hoursMins = (sec: number): string => {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};

/** Beds that finish within this long of the first one share its note, so a full farm doesn't buzz five times. */
const FARM_GROUP_S = 15 * 60;

/**
 * One note for the farm: when the next bed is ready to harvest, counting any that finish soon after it.
 * Crops keep growing past the offline limit, so this can be later than the other notes. Only plots nobody will harvest
 * for you: not ones a hireling looks after, theirs or the ones you haven't given out, nor any you're tending yourself.
 */
export function farmNote(s: GameState, now: number): AwayNote | null {
  const growing = s.beds
    .filter((b, i) => b.owner === undefined && !plotTended(s, i))
    .map((b) => ({ crop: b.crop, at: bedReadyAt(b) }))
    .filter((b): b is { crop: ItemId; at: number } => b.at !== null && b.at > s.farmTime)
    .sort((a, b) => a.at - b.at);
  if (!growing.length) return null;
  const group = growing.filter((b) => b.at <= growing[0].at + FARM_GROUP_S);
  const last = group[group.length - 1].at;
  const crops = [...new Set(group.map((b) => ITEMS[b.crop].name.toLowerCase()))];
  const what = crops.length === 1 ? crops[0] : `${crops.slice(0, -1).join(', ')} and ${crops[crops.length - 1]}`;
  return {
    at: now + ((last - s.farmTime) * 1000) / growthRate(s), // Bonemeal Beds and Fertilised beds speed the farm's clock
    title: group.length === 1 ? 'A plot is ready' : `${group.length} plots are ready`,
    body: `Your ${what} ${crops.length > 1 || what.endsWith('s') ? 'are' : 'is'} ready to harvest.`,
    tag: 'farm',
  };
}

/** Why your own job ended. `s` is the copy of the game just after it did. */
function stopBody(s: GameState, job: GameState['job']): string {
  if (job?.kind === 'explore') return 'You finished exploring and are home with nothing to do.';
  const short = shortInput(s, job);
  return short ? `You ran out of ${itemName(short, 2).toLowerCase()}. Pick something else to do.` : 'You ran out of something to work with. Pick something else to do.';
}

/** The notes to expect if you leave now. `now` is the real time in ms; the game state is not changed. */
/** How long after leaving with no job the reminder comes. */
export const NO_JOB_ALERT_S = 5 * 60;

export function forecast(state: GameState, now: number): AwayNote[] {
  const s = deserialize(serialize(state));
  if (!s) return [];
  const limit = offlineLimit(s);
  const notes: AwayNote[] = [];
  const items = Object.keys(ITEMS) as ItemId[];
  const isFull = (id: ItemId, n: number) => { const cap = itemCap(s, id); return cap !== null && cap > 0 && n >= cap - 1e-6; };
  const full = new Set(items.filter((id) => isFull(id, have(s, id))));
  const stored = items.filter((id) => ITEMS[id].pool);
  const peaks = watchPeaks(s, stored);
  const stopped = new Set(s.hirelings.filter((h) => stopReason(s, h)).map((h) => h.id));
  let working = !!s.job;
  const left = s.job;
  const resting = new Map<number, number>();
  const told = new Set<number>();
  // Full means crowns were lost: the morning's earnings go in before wages come out, so it's rarely full at a look.
  let purseFull = s.crowns >= purseCap(s);
  const lost = s.stats.crownsLost ?? 0;
  let ready = !!readyProject(s);
  let orders = 0, orderAt = -Infinity;
  const seenOrders = new Set(ordersLeaving(s).map((c) => c.id)); // on the board in front of you as you left
  // Leaving with no job (2026-12-04): a reminder a few minutes in, while there's still time to come back and pick one.
  if (!s.job) notes.push({ at: now + NO_JOB_ALERT_S * 1000, title: 'You have no job', body: 'You left without a job, so you are making nothing yourself. Open Stonewright and pick one: it keeps going while you are away.', tag: 'nojob' });

  for (let t = STEP_S; t <= limit && notes.length < MAX_NOTES; t += STEP_S) {
    advanceAway(s, STEP_S);
    const at = now + t * 1000;
    for (const id of stored) {
      if (full.has(id) || !isFull(id, peaks.take(id))) continue;
      full.add(id);
      // Only a store you're filling yourself, or someone whose one job it is. Stores filling up is what a trade or a Works is for.
      const filling = (j: GameState['job']): boolean => j?.kind === 'gather' && nodeById(j.node).item === id;
      if (!filling(s.job) && !s.hirelings.some((h) => filling(h.job))) continue;
      // What you're gathering yourself: say you carry on (dropping the rest) rather than just that it's full.
      const mine = s.job?.kind === 'gather' && !s.dropMode && nodeById(s.job.node).item === id ? nodeById(s.job.node) : null;
      notes.push({ at, title: 'Storehouse full', body: mine ? fullKeepGoing(mine) : `No room for more ${ITEMS[id].name.toLowerCase()} (${itemCap(s, id)}/${itemCap(s, id)}).`, tag: `full-${id}` });
    }
    for (const h of s.hirelings) {
      const why = stopReason(s, h);
      if (!why) { stopped.delete(h.id); resting.delete(h.id); continue; }
      if (stopped.has(h.id) || told.has(h.id)) continue;
      if (h.job?.kind === 'chain' && isTrade(h.job.chain) && !h.unpaid) { // a trade: only a long rest
        if (!resting.has(h.id)) resting.set(h.id, t);
        if (t - resting.get(h.id)! < TRADE_REST_S) continue;
      }
      stopped.add(h.id);
      if (!h.unpaid) told.add(h.id); // once each time you're away
      // Resting beside a store that's full: the "Storehouse full" note already says so (2026-12-03).
      if (h.job?.kind === 'gather' && h.job.resting && full.has(nodeById(h.job.node).item)) continue;
      notes.push({ at, title: `${h.name.split(' ')[0]} has stopped`, body: why, tag: `crew-${h.id}` });
    }
    if (working && !s.job) {
      working = false;
      notes.push({ at, title: 'Your job has stopped', body: stopBody(s, left), tag: 'you' });
    }
    if (!purseFull && (s.stats.crownsLost ?? 0) > lost) {
      purseFull = true;
      notes.push({ at, title: 'Your purse is full', body: `It holds ${purseCap(s).toLocaleString('en-GB')} crowns. Anything more you earn is lost until you spend some.`, tag: 'purse' });
    }
    if (!ready) {
      const name = readyProject(s);
      if (name) { ready = true; notes.push({ at, title: 'Ready to build', body: `You can now ${name.charAt(0).toLowerCase()}${name.slice(1)}.`, tag: 'project' }); }
    }
    const leaving = ordersLeaving(s).filter((c) => !seenOrders.has(c.id));
    if (leaving.length && orders < ORDER_NOTES && t - orderAt >= ORDER_GAP_S) {
      orders++; orderAt = t;
      leaving.forEach((c) => seenOrders.add(c.id));
      const what = leaving.map((c) => (c.bounty ? 'a finished bounty' : `${c.qty} ${itemName(c.item, c.qty).toLowerCase()}`));
      notes.push({ at, title: leaving.length === 1 ? 'An order is about to come down' : `${leaving.length} orders are about to come down`, body: `You have the goods to fill ${leaving.length === 1 ? 'it' : 'them'}: ${listOf(what)}.`, tag: `order-${orders}` });
    }
  }
  notes.splice(MAX_NOTES);
  mergeClose(notes);
  const farm = farmNote(state, now);
  if (farm) notes.push(farm);
  notes.push({ at: now + limit * 1000, title: 'Time away has stopped counting', body: `Stonewright only counts ${hoursMins(limit)} while you're away. Open it to keep things moving.`, tag: 'offline' });
  return notes;
}

/** Notes this close together become one (2026-12-03), so the phone buzzes once for three stores filling. */
const MERGE_S = 10 * 60;
const listOf = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);

/**
 * Merge "Storehouse full" notes, and "has stopped" notes, that land within 10 minutes of the first of their kind
 * into one at the last one's time. A note about what you're gathering yourself ("you carry on, dropping...") stays
 * on its own. Works in place.
 */
function mergeClose(notes: AwayNote[]): void {
  const kinds: [RegExp, (g: AwayNote[]) => AwayNote][] = [
    [/^full-/, (g) => ({ at: g[g.length - 1].at, title: 'Storehouse full', body: `No room for more ${listOf(g.map((n) => n.body.match(/^No room for more (.*) \(/)?.[1] ?? ''))}.`, tag: g[0].tag })],
    [/^crew-/, (g) => ({ at: g[g.length - 1].at, title: `${listOf(g.map((n) => n.title.replace(/ has stopped$/, '')))} have stopped`, body: g.map((n) => `${n.title.replace(/ has stopped$/, '')}: ${n.body}`).join(' '), tag: g[0].tag })],
  ];
  for (const [re, merge] of kinds) {
    const mergeable = (n: AwayNote) => re.test(n.tag) && (!re.source.startsWith('^full') || n.body.startsWith('No room for more '));
    for (let i = 0; i < notes.length; i++) {
      if (!mergeable(notes[i])) continue;
      const group = notes.filter((n, j) => j >= i && mergeable(n) && n.at - notes[i].at <= MERGE_S * 1000);
      if (group.length < 2) continue;
      const merged = merge(group);
      notes[i] = merged;
      for (const n of group.slice(1)) notes.splice(notes.indexOf(n), 1);
    }
  }
  notes.sort((a, b) => a.at - b.at);
}

/** What your own job makes: the item whose storage it fills. Null for jobs that make nothing to store. */
function jobItem(s: GameState, job: GameState['job']): ItemId | null {
  if (!job) return null;
  if (job.kind === 'explore') return job.area === 1 && foraging(s, 1) ? 'berries' : null;
  if (job.kind === 'gather') return nodeById(job.node).item;
  if (job.kind === 'craft') return (Object.keys(recipeById(job.recipe).outputs)[0] as ItemId) ?? null;
  if (job.kind === 'cook') return job.dish;
  return null;
}
const jobKey = (job: GameState['job']): string =>
  !job ? '' : job.kind === 'gather' ? `g:${job.node}` : job.kind === 'craft' ? `c:${job.recipe}` : job.kind === 'cook' ? `k:${job.dish}` : job.kind;

/** Which job a runway was worked out for: jobKey, plus the area for fights and exploring and the settings of an enchant. */
export const runwayKey = (job: GameState['job']): string =>
  !job ? '' : job.kind === 'fight' || job.kind === 'explore' ? `${job.kind}:${job.area}`
    : job.kind === 'enchant' ? `e:${JSON.stringify([job.target, job.pool, job.tier, !!job.scale, !!job.pearl])}` : jobKey(job);

export interface Runway {
  /** Seconds until it happens, or null if not within the horizon. */
  seconds: number | null;
  /** 'full': what you make has no more room. 'out': the job stopped (ran out of something to use). */
  kind: 'full' | 'out' | null;
  item: ItemId | null;
  /** For 'out': the input that ran out (charcoal, potatoes), when it's one thing. */
  short?: ItemId;
}

/** On the way home to something else: the job picked (null to stop). Undefined when you're not changing jobs. */
export const pickedNext = (job: GameState['job']): GameState['job'] | undefined =>
  (job?.kind === 'gather' || job?.kind === 'explore' || job?.kind === 'fight') && job.phase === 'back' ? job.then : undefined;

/** Which input a crafting or cooking job ran out of, in the copy of the game where it stopped. */
function shortInput(s: GameState, job: GameState['job']): ItemId | null {
  const cost = job?.kind === 'craft' ? inputsOf(s, recipeById(job.recipe)) : job?.kind === 'cook' ? cookInputs(s, dishById(job.dish)) : null;
  if (!cost) return null;
  return (Object.entries(cost) as [ItemId, number][]).find(([k, v]) => have(s, k) + 1e-9 < v)?.[0] ?? null;
}

/**
 * How long your current job keeps going with what's in the Storehouse now, counting your crew's work too:
 * until what you make is full, or until the job stops for want of inputs. Runs a copy of the game; `state` is unchanged.
 * Walking home to change jobs, it's about the job you picked, and the time counts the walk (2026-12-16).
 */
export function jobRunway(state: GameState, horizonS = 24 * 3600, stepS = 120): Runway | null {
  const next = pickedNext(state.job), job = next === undefined ? state.job : next;
  if (!job) return null;
  // A fight fills no store and never runs out (you rest and go again), and simulating one is slow (2026-12-03).
  if (job.kind === 'fight') return null;
  if (job.kind === 'explore' && !foraging(state, job.area)) return null; // it stops when it finds something
  const item = jobItem(state, job);
  const cap = item ? itemCap(state, item) : null;
  if (item && cap !== null && have(state, item) >= cap - 1e-6) return { seconds: 0, kind: 'full', item };
  const s = deserialize(serialize(state));
  if (!s) return null;
  const key = jobKey(job);
  const going = (j: GameState['job']): boolean => !!pickedNext(j) || jobKey(j) === key; // walking home to it, or at it
  const peaks = item && cap !== null ? watchPeaks(s, [item]) : null;
  for (let t = stepS; t <= horizonS; t += stepS) {
    const prev = serialize(s);
    advance(s, stepS);
    if (item && peaks && peaks.take(item) >= (itemCap(s, item) ?? Infinity) - 1e-6) return { seconds: t, kind: 'full', item };
    if (!going(s.job)) {
      // Find what ran out at the moment it stopped (2026-12-03): by the end of the step a hireling may have brought
      // more in, and then nothing looks short ("Runs out in 18 min" with no item).
      const f = deserialize(prev)!;
      let short: ItemId | null = null; // the last input seen short, in case it's refilled within the second
      for (let u = 0; u < stepS && going(f.job); u += 1) { short = shortInput(f, job) ?? short; advance(f, 1); }
      return { seconds: t, kind: 'out', item, short: (shortInput(f, job) ?? short) ?? undefined };
    }
  }
  return { seconds: null, kind: null, item };
}
