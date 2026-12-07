// First-run tips (2026-12-02): short notes that each appear once, the first time you reach a screen or a situation,
// with a Got it button. They're the tutorial: the quest and the Next line say what to do; these say how things work,
// at the moment it matters. Seen tips are kept in the save (and through retirement); Settings can turn them off or
// show them again. Text follows docs/WRITING_STYLE.md.
import { ITEMS, type ItemId } from '../core/data';
import { have, itemCap } from '../core/engine';
import type { GameState } from '../core/state';
import { gi } from './icons';
import { viewOf } from './reveals';
import { notifyOn, pushSupported } from './push';
import { state } from './store';

interface Tip { id: string; text: string; /** The screen it shows on (a view, or a view prefix ending in ':'). */ view: string; when?: (s: GameState) => boolean }

/** Raw items whose Storehouse is full. */
const fullStores = (s: GameState): ItemId[] => (Object.keys(ITEMS) as ItemId[]).filter((k) => ITEMS[k].pool && (itemCap(s, k) ?? Infinity) > 0 && have(s, k) >= (itemCap(s, k) ?? Infinity) - 1e-9);

/** In order: where several could show, the first unseen one wins. */
export const TIPS: Tip[] = [
  { id: 'start', view: 'work:', text: 'Tap Gather on a spot to start. You do one job at a time, and it keeps going even when the game is closed, for up to 4 hours to start. The Next line under your job says what to aim for.' },
  { id: 'trip', view: 'work:', when: (s) => s.stats.trips >= 1, text: 'When your pack is full you walk home and put everything in the Storehouse, then walk back out. A bigger pack means fewer walks.' },
  { id: 'full', view: 'work:', when: (s) => fullStores(s).length > 0, text: 'Part of the Storehouse is full. Raise its limit on Camp\'s Storehouse tab, or use some up. While it\'s full, gathering that thing stops at home.' },
  { id: 'camp', view: 'build:', text: 'Camp is where you build. New buildings open new skills and recipes. The Storehouse tab makes your stores bigger, and Tools is where you make and upgrade your tools.' },
  { id: 'explore', view: 'explore', text: 'Exploring turns up new spots and enemies, a little at a time. Areas further out take longer. It also trains Agility, which finds shortcuts on your walks.' },
  { id: 'smithing', view: 'work:smithing', text: 'Smelt ore into bars at the Furnace, then forge the bars at the Anvil. Charcoal and bricks are in the Kiln at the top.' },
  { id: 'cooking', view: 'work:cooking', text: 'Cooked fish heals you in a fight, and your crew eats what you cook. Some attempts burn.' },
  { id: 'fight', view: 'work:attack', text: 'Take food with you. You eat when you\'re hurt, and walk home when it runs out or your pack fills with spoils.' },
  { id: 'board', view: 'town:board', text: 'The board is where crowns come from. Make what an order asks for and deliver it before it comes down. New orders go up each morning and evening.' },
  { id: 'research', view: 'town:research', text: 'Research costs crowns and materials, and gives a small bonus for the rest of the run.' },
  { id: 'crew', view: 'crew', text: 'Hirelings each do one job of their own, a bit slower than you, using your tools. They\'re paid each morning, and stop if you can\'t pay.' },
  // Away alerts (2026-12-03): after your first time away, if the phone can do it and it's off.
  { id: 'alerts', view: 'work:', when: (s) => (s.stats.offlineS ?? 0) > 600 && pushSupported() && !notifyOn(), text: "Your phone can tell you when a store fills, someone stops working, or time away stops counting. Turn on Away alerts on the Journal's Settings tab." },
  { id: 'journal', view: 'journal', text: 'Your quest is the main path: each one ends with a big build in Town that opens the next age. The Guide tab explains how everything works.' },
];

/** The tip to show on this screen now, or null. */
export function currentTip(): Tip | null {
  if (state.tipsOff) return null;
  // A save from before tips that's already well under way: count them all as seen, so they don't pile up. Only past the
  // blast furnace (2026-12-03): before it, the tips still help.
  if (state.tipsSeen === undefined && state.stats.trips > 20 && state.projects.includes('blastFurnace')) state.tipsSeen = TIPS.map((x) => x.id);
  // Saves that got every tip marked seen that way before the blast furnace (2026-12-02 to 12-03) get them back, apart
  // from the first two (how to gather, and the walk home), which they know by now. Seen one by one, the list would
  // hardly ever hold all of them.
  if (!state.tipsRestored) {
    const seen = state.tipsSeen ?? [];
    if (!state.projects.includes('blastFurnace') && TIPS.every((x) => seen.includes(x.id))) state.tipsSeen = ['start', 'trip'];
    state.tipsRestored = true;
  }
  const v = viewOf();
  const seen = state.tipsSeen ?? [];
  return TIPS.find((t) => !seen.includes(t.id) && (t.view.endsWith(':') ? v.startsWith(t.view) : v === t.view) && (!t.when || t.when(state))) ?? null;
}

/** The tip card, at the top of the screen it belongs to. */
export function renderTip(): string {
  const t = currentTip();
  if (!t) return '';
  return `<div class="tip" role="note">${gi('book')}<p>${t.text}</p><button data-act="tipseen:${t.id}">Got it</button></div>`;
}

export function tipSeen(id: string): void { (state.tipsSeen ??= []).includes(id) || state.tipsSeen!.push(id); }
export function toggleTips(): void { state.tipsOff = !state.tipsOff; }
export function resetTips(): void { state.tipsSeen = []; state.tipsOff = false; }
export const tipsOn = (): boolean => !state.tipsOff;
