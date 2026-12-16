// Estimates that look hours ahead on a copy of the game ("done in about 12 min", 2026-12-16). One can take half a second
// late in a run, more on a phone, so it runs a few milliseconds a frame instead of holding up the page. Until a new one
// is ready the last one is shown, as long as it was for the same work.
import { state } from './store';
import type { GameState } from '../core/state';

/** How long estimates may take out of each frame. */
const FRAME_MS = 4;
const running = new Set<() => boolean>();

/** Called every frame (main.ts): carry on with whatever is being worked out. */
export function runLookaheads(): void {
  if (!running.size) return;
  const until = performance.now() + FRAME_MS;
  for (const step of running) {
    while (performance.now() < until) if (step()) { running.delete(step); break; }
  }
}

/**
 * One kind of estimate, for several workers at once. `work` names what each is doing now: when that changes, or the
 * estimate is older than `everyMs`, it's worked out again. `get` gives a worker's estimate and how long ago it was made.
 */
export function lookahead<K, V>(steps: (s: GameState) => Generator<void, Map<K, V>>, everyMs: (last: Map<K, V>) => number) {
  let shown = { map: new Map<K, V>(), work: new Map<K, string>(), key: '', at: -Infinity };
  let busy = false;
  const start = (work: Map<K, string>, key: string, at: number): void => {
    const gen = steps(state);
    busy = true;
    running.add(() => {
      let r: IteratorResult<void, Map<K, V>>;
      try { r = gen.next(); } catch (e) { // no estimate is better than a stopped page; it's tried again when it's next due
        console.error(e);
        r = { done: true, value: new Map() };
      }
      if (!r.done) return false;
      shown = { map: r.value, work, key, at };
      busy = false;
      return true;
    });
  };
  return (who: K, work: Map<K, string>): { value: V; agoS: number } | null => {
    const now = performance.now(), key = [...work].join('|');
    if (!busy && (key !== shown.key || now - shown.at > everyMs(shown.map))) start(work, key, now);
    const value = shown.map.get(who);
    return value !== undefined && shown.work.get(who) === work.get(who) ? { value, agoS: (now - shown.at) / 1000 } : null;
  };
}
