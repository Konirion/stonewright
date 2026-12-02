// Save safety (2026-12-02). Reading and writing the save without ever losing it:
// - A save that can't be read is kept under its own key and never autosaved over.
// - Two backups, written only from a save that just passed the check: one about every hour, one about every day.
//   If the main save can't be read, the newest good backup is loaded instead.
// - Before each write, a check for broken numbers (NaN, Infinity) that a bug could leave; a bad state isn't written.
// - A save written by a newer version isn't overwritten by an older copy of the game.
// - Before an import or a reset, the current save is kept, so either can be undone.
// The storage is passed in (localStorage in the game, a plain object in tests). No DOM.
import { GameState, deserialize, newGame, serialize } from './state';

export const SAVE_KEY = 'adventurescape.save.v1';
export type Slot = 'hourly' | 'daily' | 'undo' | 'broken';
export const slotKey = (slot: Slot): string => `${SAVE_KEY}.${slot}`;
const HOUR = 3600_000;
const BACKUP_EVERY: Record<'hourly' | 'daily', number> = { hourly: HOUR, daily: 24 * HOUR };

/** The part of Storage this needs. */
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** A kept copy: when it was made, by which version, and the save text. */
interface Kept { at: number; ver: string; raw: string }

/** "0.0.78" < "0.1.0" < "1.0.0". */
export function newerVersion(a: string, b: string): boolean {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}

/** What's wrong with a state, or null. Looks for the numbers a bug would break. */
export function saveProblem(s: GameState): string | null {
  const bad = (n: unknown) => typeof n !== 'number' || !Number.isFinite(n);
  if (bad(s.time) || bad(s.lastTick) || bad(s.crowns)) return 'time or crowns';
  for (const [k, v] of Object.entries(s.xp)) if (bad(v) || v < 0) return `${k} XP`;
  for (const [k, v] of Object.entries(s.bank)) if (v !== undefined && bad(v)) return `${k} in the Storehouse`;
  if (bad(s.legacy.held) || bad(s.legacy.earned)) return 'Legacy';
  if (bad(s.strength) || bad(s.agility) || bad(s.leadership)) return 'attributes';
  return null;
}

const readKept = (store: Store, slot: Slot): Kept | null => {
  try { const k = JSON.parse(store.getItem(slotKey(slot)) ?? 'null'); return k && typeof k.raw === 'string' ? k : null; } catch { return null; }
};
const writeKept = (store: Store, slot: Slot, raw: string, ver: string, now: number): void => {
  try { store.setItem(slotKey(slot), JSON.stringify({ at: now, ver, raw } satisfies Kept)); } catch { /* full: the main save matters more */ }
};

/** A readable, sane state from save text, or null. */
function parse(raw: string | null): GameState | null {
  if (!raw) return null;
  const s = deserialize(raw);
  return s && !saveProblem(s) ? s : null;
}

/** Set the numbers saveProblem looks at back to 0 where they're broken (a save that reads, from an old bug). */
export function repairNumbers(s: GameState): void {
  const fix = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
  s.time = fix(s.time); s.crowns = fix(s.crowns); s.lastTick = fix(s.lastTick) || Date.now();
  for (const k of Object.keys(s.xp) as (keyof GameState['xp'])[]) s.xp[k] = Math.max(0, fix(s.xp[k]));
  for (const k of Object.keys(s.bank) as (keyof GameState['bank'])[]) if (s.bank[k] !== undefined) s.bank[k] = fix(s.bank[k]);
  s.legacy.held = fix(s.legacy.held); s.legacy.earned = fix(s.legacy.earned);
  s.strength = fix(s.strength); s.agility = fix(s.agility); s.leadership = fix(s.leadership);
}

export interface Loaded {
  state: GameState;
  /** Where it came from: the main save, a backup, or a new game. */
  from: 'main' | 'repaired' | 'hourly' | 'daily' | 'new';
  /** When the backup it came from was made. */
  backupAt?: number;
  /** The main save couldn't be read and was kept (Settings can copy it). */
  keptBroken: boolean;
  /** The save was written by a newer version than this one: don't write over it. */
  newer: boolean;
}

export function readSave(store: Store, ver: string, now = Date.now()): Loaded {
  let raw: string | null = null;
  try { raw = store.getItem(SAVE_KEY); } catch { raw = null; }
  const main = parse(raw);
  if (main) return { state: main, from: 'main', keptBroken: false, newer: !!main.savedBy && newerVersion(main.savedBy, ver) };
  // It reads, but some numbers are broken (an old bug): fix those and carry on, rather than lose newer progress to a
  // backup. The original is kept.
  const readable = raw ? (() => { try { return deserialize(raw!); } catch { return null; } })() : null;
  if (readable) {
    if (!readKept(store, 'broken')) writeKept(store, 'broken', raw!, 'unknown', now);
    repairNumbers(readable);
    return { state: readable, from: 'repaired', keptBroken: true, newer: false };
  }
  let keptBroken = false;
  if (raw) {
    // Keep what couldn't be read, once (a later failure doesn't replace the first, which is the one worth saving).
    if (!readKept(store, 'broken')) writeKept(store, 'broken', raw, 'unknown', now);
    keptBroken = true;
  }
  const backups = (['hourly', 'daily'] as const).map((slot) => ({ slot, k: readKept(store, slot) })).filter((b) => b.k).sort((a, b) => b.k!.at - a.k!.at);
  for (const b of backups) {
    const s = parse(b.k!.raw);
    if (s) return { state: s, from: b.slot, backupAt: b.k!.at, keptBroken, newer: !!s.savedBy && newerVersion(s.savedBy, ver) };
  }
  return { state: newGame(), from: 'new', keptBroken, newer: false };
}

export type WriteResult = 'ok' | 'bad' | 'failed' | 'newer';

/** Write the save (and a backup when one is due). A bad state, or one an older copy of the game would overwrite a newer
 *  save with, isn't written. */
export function writeSave(store: Store, s: GameState, ver: string, now = Date.now()): WriteResult {
  if (saveProblem(s)) return 'bad';
  try {
    // Only the version is needed, so find it in the text rather than parsing the whole save every 10 seconds.
    const by = /"savedBy":"(\d+\.\d+\.\d+)"/.exec(store.getItem(SAVE_KEY) ?? '')?.[1];
    if (by && newerVersion(by, ver)) return 'newer'; // a newer tab or version wrote it
  } catch { /* storage blocked: the write below will say so */ }
  s.savedBy = ver;
  const raw = serialize(s);
  try { store.setItem(SAVE_KEY, raw); } catch { return 'failed'; }
  for (const slot of ['hourly', 'daily'] as const) {
    const k = readKept(store, slot);
    if (!k || now - k.at >= BACKUP_EVERY[slot]) writeKept(store, slot, raw, ver, now);
  }
  return 'ok';
}

/** Keep the current save before an import or a reset, so it can be undone. */
export function keepForUndo(store: Store, s: GameState, ver: string, now = Date.now()): void {
  if (!saveProblem(s)) writeKept(store, 'undo', serialize(s), ver, now);
}

/** The kept copies, for Settings: which, when, and whether they can be loaded. */
export function listKept(store: Store): { slot: Slot; at: number; ok: boolean }[] {
  return (['undo', 'hourly', 'daily', 'broken'] as Slot[]).flatMap((slot) => {
    const k = readKept(store, slot);
    return k ? [{ slot, at: k.at, ok: !!parse(k.raw) }] : [];
  });
}

/** A kept copy's state (to load it), or null. */
export const keptState = (store: Store, slot: Slot): GameState | null => parse(readKept(store, slot)?.raw ?? null);
/** A kept copy's raw text (the damaged save, to copy out). */
export const keptRaw = (store: Store, slot: Slot): string | null => readKept(store, slot)?.raw ?? null;
export function clearKept(store: Store, slot: Slot): void { try { store.removeItem(slotKey(slot)); } catch { /* ignore */ } }
/** Delete the main save (Reset). Backups stay, so a reset can be undone. */
export function clearSave(store: Store): void { try { store.removeItem(SAVE_KEY); } catch { /* ignore */ } }
