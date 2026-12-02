// Save safety (2026-12-02; core/savesafe.ts).
import { describe, expect, it } from 'vitest';
import { newGame, serialize } from '../src/core/state';
import { SAVE_KEY, Store, keepForUndo, keptRaw, keptState, listKept, newerVersion, readSave, saveProblem, slotKey, writeSave } from '../src/core/savesafe';

const HOUR = 3600_000;
function memStore(full = false): Store & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { if (full) throw new Error('QuotaExceededError'); data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
}
const game = (crowns = 0) => { const s = newGame(1_000); s.crowns = crowns; return s; };

describe('Save safety', () => {
  it('saves and loads as usual', () => {
    const st = memStore();
    expect(writeSave(st, game(42), '1.0.0', 0)).toBe('ok');
    const l = readSave(st, '1.0.0');
    expect(l.from).toBe('main');
    expect(l.state.crowns).toBe(42);
    expect(l.keptBroken).toBe(false);
  });

  it('keeps a save that can\'t be read, and loads the newest good backup instead', () => {
    const st = memStore();
    writeSave(st, game(10), '1.0.0', 0);                 // the first write makes both backups
    writeSave(st, game(20), '1.0.0', 2 * HOUR);          // a new hourly backup; the daily stays at 10
    st.data[SAVE_KEY] = '{"version":1,"xp":'; // cut off mid-write
    const l = readSave(st, '1.0.0', 3 * HOUR);
    expect(l.from).toBe('hourly');
    expect(l.state.crowns).toBe(20);
    expect(l.keptBroken).toBe(true);
    expect(keptRaw(st, 'broken')).toBe('{"version":1,"xp":');
    // The next autosave writes the main save again, but the damaged one stays kept.
    writeSave(st, l.state, '1.0.0', 3 * HOUR);
    expect(keptRaw(st, 'broken')).toBe('{"version":1,"xp":');
  });

  it('starts a new game, keeping the damaged save, when there is no backup', () => {
    const st = memStore();
    st.data[SAVE_KEY] = 'not a save';
    const l = readSave(st, '1.0.0');
    expect(l.from).toBe('new');
    expect(l.keptBroken).toBe(true);
    expect(listKept(st).map((k) => k.slot)).toEqual(['broken']);
  });

  it('won\'t write a state with broken numbers, so the last good save stays', () => {
    const st = memStore();
    writeSave(st, game(5), '1.0.0', 0);
    const bad = game(5);
    bad.xp.mining = NaN;
    expect(saveProblem(bad)).toMatch(/mining/);
    expect(writeSave(st, bad, '1.0.0', HOUR)).toBe('bad');
    expect(readSave(st, '1.0.0').state.xp.mining).toBe(0);
  });

  it('fixes a save that reads but has broken numbers, and keeps the original', () => {
    const st = memStore();
    writeSave(st, game(7), '1.0.0', 0);
    const bad = game(7);
    bad.crowns = Infinity; // JSON writes it as null
    bad.xp.smithing = 500;
    st.data[SAVE_KEY] = serialize(bad);
    const l = readSave(st, '1.0.0');
    expect(l.from).toBe('repaired');
    expect(l.state.crowns).toBe(0);
    expect(l.state.xp.smithing).toBe(500); // the rest is kept, not rolled back to a backup
    expect(keptRaw(st, 'broken')).toContain('"crowns":null');
  });

  it('won\'t let an older copy of the game write over a newer save', () => {
    const st = memStore();
    writeSave(st, game(99), '1.2.0', 0);
    const l = readSave(st, '1.1.0');
    expect(l.newer).toBe(true);
    expect(writeSave(st, game(1), '1.1.0', HOUR)).toBe('newer');
    expect(readSave(st, '1.2.0').state.crowns).toBe(99);
    expect(newerVersion('0.0.10', '0.0.9')).toBe(true);
    expect(newerVersion('1.0.0', '1.0.0')).toBe(false);
  });

  it('says when storage is full', () => {
    expect(writeSave(memStore(true), game(), '1.0.0')).toBe('failed');
  });

  it('keeps the game before an import or reset, so it can be loaded again', () => {
    const st = memStore();
    keepForUndo(st, game(123), '1.0.0', 0);
    expect(keptState(st, 'undo')!.crowns).toBe(123);
    expect(st.data[slotKey('undo')]).toBeDefined();
  });
});
