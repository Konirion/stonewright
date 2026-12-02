// The game's save, in this browser (core/savesafe.ts does the work): load at boot, autosave, backups, and the
// banners when something goes wrong. Each problem is shown once per session.
import { GameState } from '../core/state';
import { Loaded, Slot, Store, clearSave, keepForUndo, keptRaw, keptState, listKept, readSave, writeSave } from '../core/savesafe';

/** localStorage, or a stand-in that stores nothing when it's blocked (private mode on some browsers). */
const store: Store = (() => {
  try { const k = '__sw_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch {
    return { getItem: () => null, setItem: () => { throw new Error('no storage'); }, removeItem: () => {} };
  }
})();

/** Read at boot (store.ts). */
export function loadGame(): Loaded { return readSave(store, __APP_VERSION__); }

/** Set when an older copy of the game opens a newer save: nothing is written until a reload. */
let readOnly = false;
export function setReadOnly(on: boolean): void { readOnly = on; }
export const isReadOnly = (): boolean => readOnly;

/** Problems already shown this session. */
const shown = new Set<string>();
let onProblem: (kind: 'bad' | 'failed' | 'newer', detail?: string) => void = () => {};
export function onSaveProblem(f: typeof onProblem): void { onProblem = f; }

export function saveGame(s: GameState): void {
  if (readOnly) return;
  const r = writeSave(store, s, __APP_VERSION__);
  if (r === 'ok') return;
  if (r === 'newer') readOnly = true;
  if (!shown.has(r)) { shown.add(r); onProblem(r); }
}

/** Before an import or a reset: keep the current save so it can be undone. */
export function keepUndo(s: GameState): void { keepForUndo(store, s, __APP_VERSION__); }
export function deleteSave(): void { clearSave(store); }
export const keptCopies = () => listKept(store);
export const loadKept = (slot: Slot): GameState | null => keptState(store, slot);
export const damagedSave = (): string | null => keptRaw(store, 'broken');

/** Ask the browser not to clear the game's storage when space runs low or the site hasn't been used for a while. */
export function askToKeepStorage(): void {
  try { void navigator.storage?.persist?.().catch(() => {}); } catch { /* not supported */ }
}

/** "3 minutes ago", "2 hours ago", "4 days ago". */
export function timeAgo(at: number, now = Date.now()): string {
  const m = Math.max(1, Math.round((now - at) / 60_000));
  const [n, u] = m < 60 ? [m, 'minute'] : m < 48 * 60 ? [Math.round(m / 60), 'hour'] : [Math.round(m / 1440), 'day'];
  return `${n} ${u}${n === 1 ? '' : 's'} ago`;
}
