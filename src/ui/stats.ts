// Anonymous stats (2026-12-02): sends the milestones queued in the save (core/runlog.ts) to the stats Worker (stats/),
// with a random id made on this device, the version, the run, hours into it and total level. Nothing else from the
// save, plus a daily snapshot (core/stats.ts). Sends on start, every 15 minutes while something is waiting, at least
// hourly while the game is open, and when the game goes into the background.
// Never from a local build, and not at all once it's off in Settings.
import { SKILLS } from '../core/data';
import { levelFromXp } from '../core/formulas';
import { queueStat, runSeconds } from '../core/runlog';
import { backfillStats, blockers, scanStats, statSnapshot } from '../core/stats';
import { notifyOn } from './push';
import { state } from './store';

const SERVER = 'https://stonewright-stats.stonewright-push.workers.dev/ping';
const EVERY_MS = 15 * 60 * 1000;
/** A ping with nothing new still goes out this often while the game is open, so hours, levels and the snapshot stay
 *  current (hourly since 2026-12-02; was 6 hours). */
const HEARTBEAT_MS = 3600 * 1000;
let lastSent = 0;
let sending = false;

export const statsOn = (): boolean => !state.statsOff;

/** Turn sharing on or off. Off clears anything waiting. */
export function toggleStats(): void {
  state.statsOff = !state.statsOff;
  if (state.statsOff) state.statsQueue = [];
}

/** Make this device's id the first time. A save that's already under way queues everything it has done so far. */
function ensureId(): void {
  if (state.statsId) return;
  state.statsId = crypto.randomUUID();
  const fresh = state.stats.trips === 0 && !state.legacy.retirements;
  if (!fresh) backfillStats(state);
  queueStat(state, fresh ? 'start' : 'start-existing-save');
}

export async function sendStats(force = false): Promise<void> {
  if (import.meta.env.DEV || state.statsOff || sending || !navigator.onLine) return;
  ensureId();
  scanStats(state);
  const queue = state.statsQueue ?? [];
  const now = Date.now();
  if (!force && !queue.length && now - lastSent < HEARTBEAT_MS) return;
  const batch = queue.slice(0, 50);
  let more = false;
  const body = {
    pid: state.statsId, ver: __APP_VERSION__, run: state.legacy.retirements + 1,
    hours: Math.round(runSeconds(state) / 360) / 10,
    lv: SKILLS.reduce((a, k) => a + levelFromXp(state.xp[k.id]), 0),
    events: batch,
    snap: { ...statSnapshot(state), notify: notifyOn() ? 1 : 0 }, // notify: away alerts on (2026-12-03)
    stuck: blockers(state),
  };
  sending = true;
  try {
    const r = await fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
    if (r.ok) {
      lastSent = now;
      // Drop what was sent (new ones may have been queued meanwhile, at the end).
      if (state.statsQueue) state.statsQueue = state.statsQueue.filter((e) => !batch.includes(e));
      more = !!state.statsQueue?.length; // more waiting (a backfill): keep going
    }
  } catch { /* offline or blocked: try again later */ } finally { sending = false; }
  if (more) void sendStats();
}

/** Start sending: once now, then on a timer and whenever the game goes into the background. */
export function startStats(): void {
  const scan = () => { if (!import.meta.env.DEV && !state.statsOff && state.statsId) scanStats(state); };
  void sendStats(true);
  setInterval(scan, 60_000); // purchases and unlocks, timed to the minute; sent with the next ping
  setInterval(() => { void sendStats(); }, EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void sendStats(); });
}
