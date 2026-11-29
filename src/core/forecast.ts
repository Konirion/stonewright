// Away notifications: run a copy of the game forward over the offline limit and note when things stop
// (a storehouse item fills, your job ends, a hireling stops) and when time away stops counting.
// The UI sends these times to the push server when the game goes into the background.
import { ITEMS, type ItemId } from './data';
import { have, itemCap, nodeById, recipeById } from './engine';
import { deserialize, serialize, type GameState } from './state';
import { advance, offlineLimit } from './town';
import { foraging } from './explore';

export interface AwayNote { at: number; title: string; body: string; tag: string }

/** How finely the forecast looks: a note can be up to this late. */
const STEP_S = 300;
/** The push server keeps at most 20; the offline-limit note always goes last. */
const MAX_NOTES = 12;

type Hireling = GameState['hirelings'][number];
/** Why a hireling isn't working, or null when they are. */
function stopReason(s: GameState, h: Hireling): string | null {
  if (h.unpaid) return 'Unpaid, refuses to work until you pay them.';
  if (!h.job) return 'Idle, waiting for a job.';
  if (h.job.kind === 'gather' && h.job.resting) return 'Resting: the Storehouse has no room for what they gather.';
  if (h.job.kind === 'chain' && !h.step) return 'The stockpile is full, or the chain has nothing to work with.';
  return null;
}

const hoursMins = (sec: number): string => {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};

/** The notes to expect if you leave now. `now` is the real time in ms; the game state is not changed. */
export function forecast(state: GameState, now: number): AwayNote[] {
  const s = deserialize(serialize(state));
  if (!s) return [];
  const limit = offlineLimit(s);
  const notes: AwayNote[] = [];
  const items = Object.keys(ITEMS) as ItemId[];
  const isFull = (id: ItemId) => { const cap = itemCap(s, id); return cap !== null && cap > 0 && have(s, id) >= cap - 1e-6; };
  const full = new Set(items.filter(isFull));
  const stopped = new Set(s.hirelings.filter((h) => stopReason(s, h)).map((h) => h.id));
  let working = !!s.job;

  for (let t = STEP_S; t <= limit && notes.length < MAX_NOTES; t += STEP_S) {
    advance(s, STEP_S);
    const at = now + t * 1000;
    for (const id of items) {
      if (full.has(id) || !isFull(id)) continue;
      full.add(id);
      notes.push({ at, title: 'Storehouse full', body: `No room for more ${ITEMS[id].name.toLowerCase()} (${Math.floor(have(s, id))}/${itemCap(s, id)}).`, tag: `full-${id}` });
    }
    for (const h of s.hirelings) {
      const why = stopReason(s, h);
      if (!why) { stopped.delete(h.id); continue; }
      if (stopped.has(h.id)) continue;
      stopped.add(h.id);
      notes.push({ at, title: `${h.name.split(' ')[0]} has stopped`, body: why, tag: `crew-${h.id}` });
    }
    if (working && !s.job) {
      working = false;
      notes.push({ at, title: 'Your job has stopped', body: 'You ran out of something to work with. Your crew keeps going.', tag: 'you' });
    }
  }
  notes.splice(MAX_NOTES);
  notes.push({ at: now + limit * 1000, title: 'Time away has stopped counting', body: `Stonewright only counts ${hoursMins(limit)} while you're away. Open it to keep things moving.`, tag: 'offline' });
  return notes;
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

export interface Runway {
  /** Seconds until it happens, or null if not within the horizon. */
  seconds: number | null;
  /** 'full': what you make has no more room. 'out': the job stopped (ran out of something to use). */
  kind: 'full' | 'out' | null;
  item: ItemId | null;
}

/**
 * How long your current job keeps going with what's in the Storehouse now, counting your crew's work too:
 * until what you make is full, or until the job stops for want of inputs. Runs a copy of the game; `state` is unchanged.
 */
export function jobRunway(state: GameState, horizonS = 24 * 3600, stepS = 120): Runway | null {
  if (!state.job) return null;
  if (state.job.kind === 'explore' && !foraging(state, state.job.area)) return null; // it stops when it finds something
  const item = jobItem(state, state.job);
  const cap = item ? itemCap(state, item) : null;
  if (item && cap !== null && have(state, item) >= cap - 1e-6) return { seconds: 0, kind: 'full', item };
  const s = deserialize(serialize(state));
  if (!s) return null;
  const key = jobKey(s.job);
  for (let t = stepS; t <= horizonS; t += stepS) {
    advance(s, stepS);
    if (item && cap !== null && have(s, item) >= (itemCap(s, item) ?? Infinity) - 1e-6) return { seconds: t, kind: 'full', item };
    if (jobKey(s.job) !== key) return { seconds: t, kind: 'out', item };
  }
  return { seconds: null, kind: null, item };
}
