// Spells (2026-12-15): Magic's utility. You switch a spell on once and it casts itself whenever it has something to do.
// Casting takes mana, and mana comes from overflow: raw items a full store can't hold. No DOM.
import { ACOLYTE, ITEMS, SPELLS, SPELL_SLOTS, MANA_BASE, MANA_PER_LEVEL, SPELL_XP, ENCHANT_ITEMS, type ItemId, type SpellId } from './data';
import { MAGIC_XP_MULT, xpPerAction } from './formulas';
import { hallSpells } from './halls';
import type { GameState } from './state';
import { DAY_S } from './journal';
import { keptBack, projectWants } from './nudges';
import { perk } from './perks';
import { addXp, have, held, itemCap, level, magicTier } from './engine';

export const spellById = (id: SpellId) => SPELLS.find((x) => x.id === id)!;
/** How many spells you can keep on at your Magic level. */
export const spellSlots = (s: GameState): number => SPELL_SLOTS.filter((lv) => level(s, 'magic') >= lv).length + hallSpells(s);
export function spellLock(s: GameState, id: SpellId): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  const m = spellById(id).magic;
  return level(s, 'magic') < m ? `Needs Magic ${m}` : null;
}
export const spellOn = (s: GameState, id: SpellId): boolean => !!s.spells?.includes(id) && !spellLock(s, id);
/** Switch a spell on or off. Returns why not, or null. */
export function setSpell(s: GameState, id: SpellId, on: boolean): string | null {
  const now = (s.spells ?? []).filter((x) => x !== id);
  if (on) {
    const lock = spellLock(s, id);
    if (lock) return lock;
    if (now.length >= spellSlots(s)) return 'Turn off another spell first';
    now.push(id);
  }
  s.spells = now;
  return null;
}

// ---------- Mana ----------

export const manaMax = (s: GameState): number => MANA_BASE + MANA_PER_LEVEL * level(s, 'magic');
export const mana = (s: GameState): number => Math.min(manaMax(s), s.mana ?? 0);
/** Room in the bar. None until you keep a spell on: with nothing to cast, overflow goes where it always did. */
export const manaRoom = (s: GameState): number => (s.buildings.sanctum && s.spells?.length ? manaMax(s) - mana(s) : 0);
/** Room worth gathering for when the store is full: only once the bar is half empty, so nobody walks home with three logs. */
export const manaWants = (s: GameState): number => (manaRoom(s) >= manaMax(s) / 2 ? manaRoom(s) : 0);
/** What an item of overflow is worth: 1, and up to half as much again with an acolyte (perks.ts). */
export const overflowWorth = (s: GameState): number => 1 + perk(s, 'magic');
/** Put overflow into the bar, one mana an item (more with an acolyte). Returns how many items it took. */
export function feedMana(s: GameState, n: number): number {
  const worth = overflowWorth(s);
  const took = Math.min(n, manaRoom(s) / worth);
  if (took > 0) s.mana = mana(s) + took * worth;
  return Math.max(0, took);
}
/** Raw items in stores over half full, the fullest first, with how many are over half. */
function spare(s: GameState): [ItemId, number][] {
  const floorOf = (x: { k: ItemId; cap: number }): number => Math.max(x.cap / 2, held(s, x.k, true)); // never what's held for a Make
  return (Object.keys(ITEMS) as ItemId[]).filter((k) => ITEMS[k].pool && have(s, k) >= 1)
    .map((k) => ({ k, cap: itemCap(s, k) ?? Infinity })).filter((x) => have(s, x.k) > floorOf(x))
    .sort((a, b) => have(s, b.k) / b.cap - have(s, a.k) / a.cap)
    .map((x) => [x.k, Math.floor(have(s, x.k) - floorOf(x))]);
}
/** What an acolyte brings next: the fullest store's item that `ok` allows, never something the current project needs. */
export function acolyteItem(s: GameState, ok: (k: ItemId) => boolean): ItemId | null {
  const wants = projectWants(s)?.items, kept = keptBack(s);
  return spare(s).find(([k, n]) => n >= ACOLYTE.lot && !wants?.has(k) && have(s, k) - ACOLYTE.lot >= kept(k) && ok(k))?.[0] ?? null;
}
/** What filling the bar by hand would use: raw items from stores over half full, the fullest first, down to half. */
export function manaFrom(s: GameState): [ItemId, number][] {
  let want = Math.floor(manaRoom(s) / overflowWorth(s));
  const out: [ItemId, number][] = [];
  for (const [k, over] of spare(s)) {
    const n = Math.min(want, over);
    if (n < 1) continue;
    out.push([k, n]);
    want -= n;
  }
  return out;
}
export function fillMana(s: GameState): string | null {
  const from = manaFrom(s);
  if (!from.length) return manaRoom(s) < 1 ? 'The bar is full' : 'No store is more than half full';
  for (const [k, n] of from) { s.bank[k] = have(s, k) - n; feedMana(s, n); }
  return null;
}

// ---------- Casting ----------

const today = (s: GameState): number => Math.floor((s.time + 1e-6) / DAY_S);
export const castToday = (s: GameState, id: SpellId): boolean => s.spellDay?.[id] === today(s);
/** Magic XP a cast gives: half as much again as enchanting with as many raw items of your best tier. */
export const spellXp = (s: GameState, id: SpellId): number => (spellById(id).cost / ENCHANT_ITEMS) * xpPerAction(magicTier(s)) * MAGIC_XP_MULT * SPELL_XP;
/** Cast it if it's on, there's the mana, and (for the daily ones) it hasn't been cast today. */
export function cast(s: GameState, id: SpellId): boolean {
  if (!s.spells?.length || !spellOn(s, id)) return false;
  const d = spellById(id);
  if (mana(s) < d.cost || (d.daily && castToday(s, id))) return false;
  s.mana = mana(s) - d.cost;
  if (d.daily) (s.spellDay ??= {})[id] = today(s);
  (s.spellCasts ??= {})[id] = (s.spellCasts[id] ?? 0) + 1;
  addXp(s, 'magic', spellXp(s, id));
  return true;
}
