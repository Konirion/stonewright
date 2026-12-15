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

interface Tip { id: string; text: string; /** The screen it shows on (a view, or a view prefix ending in ':'). */ view: string; when?: (s: GameState) => boolean;
  /** A button that takes you there: its label and the action it runs. */ go?: (s: GameState) => [string, string] }

/** Raw items whose Storehouse is full. */
const fullStores = (s: GameState): ItemId[] => (Object.keys(ITEMS) as ItemId[]).filter((k) => ITEMS[k].pool && (itemCap(s, k) ?? Infinity) > 0 && have(s, k) >= (itemCap(s, k) ?? Infinity) - 1e-9);

const TRADE_IDS = ['metal', 'wood', 'food', 'craft', 'herb', 'gather', 'magic'];
const trader = (s: GameState, id?: string) => s.hirelings.find((h) => h.job?.kind === 'chain' && (id ? h.job.chain === id : TRADE_IDS.includes(h.job.chain)));
/** Someone whose trade keeps things stocked: an acolyte doesn't. */
const stocker = (s: GameState) => s.hirelings.find((h) => h.job?.kind === 'chain' && h.job.chain !== 'magic' && TRADE_IDS.includes(h.job.chain));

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
  // Hireling trades and Works (2026-12-14): pointers, one step at a time. New ids, so long-running saves see them too.
  { id: 'tradesNew', view: 'work:', when: (s) => s.hirelings.length > 0 && !trader(s), text: 'A hireling can take a whole trade and keep everything in it stocked.', go: () => ['Show me', 'go:crew|'] },
  { id: 'trades', view: 'crew', when: (s) => s.hirelings.length > 0 && !trader(s), text: 'Pick a trade for a hireling and they keep everything in it stocked. They\'re paid each morning, and stop if you can\'t pay.', go: (s) => ['Pick one', `pick:${s.hirelings[0].id}:Trades`] },
  { id: 'stock', view: 'crew', when: (s) => !!stocker(s), text: 'Choose how many of each thing your crew keeps, and what they do first.', go: (s) => ['Show me', `stocklist:${(stocker(s)!.job as { chain: string }).chain}`] },
  { id: 'plots', view: 'crew', when: (s) => (!!trader(s, 'food') || !!trader(s, 'craft') || !!trader(s, 'herb')) && s.beds.length > 0, text: 'Cooks, crafters and herbalists can be given plots on their card. Each grows its own crops: a cook food, a crafter flax and hemp, a herbalist herbs.' },
  { id: 'works', view: 'crew:works', when: (s) => Object.keys(s.works ?? {}).length > 0, text: 'Works make a little of everything from older ages. Switch one off to save its materials.' },
  { id: 'storage', view: 'storage', when: (s) => !!trader(s), text: 'Tap an item to choose how many your crew keeps.' },
  // Away alerts (2026-12-03): after your first time away, if the phone can do it and it's off.
  { id: 'alerts', view: 'work:', when: (s) => (s.stats.offlineS ?? 0) > 600 && pushSupported() && !notifyOn(), text: "Your phone can tell you when a store fills, someone stops working, or time away stops counting. Turn on Away alerts on the Journal's Settings tab." },
  { id: 'journal', view: 'journal', text: 'Your quest is the main path: each one ends with a big build in Town that opens the next age. The Guide tab explains how everything works.' },
];

/** The tip to show on this screen now, or null. */
export function currentTip(view?: string): Tip | null {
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
  const v = view ?? viewOf();
  const seen = state.tipsSeen ?? [];
  return TIPS.find((t) => !seen.includes(t.id) && (t.view.endsWith(':') ? v.startsWith(t.view) : v === t.view) && (!t.when || t.when(state))) ?? null;
}

/** The tip card, at the top of the screen it belongs to. */
export function renderTip(view?: string): string {
  const t = currentTip(view);
  if (!t) return '';
  return `<div class="tip" role="note">${gi('book')}<p>${t.text}</p><span class="tip-btns">${t.go ? `<button class="primary" data-act="tipgo:${t.id}">${t.go(state)[0]}</button>` : ''}<button data-act="tipseen:${t.id}">Got it</button></span></div>`;
}

/** A tip's way there: it counts as seen. Returns the action to run. */
export function tipGo(id: string): string | null { const t = TIPS.find((x) => x.id === id); const go = t?.go?.(state)[1] ?? null; tipSeen(id); return go; }
export function tipSeen(id: string): void { (state.tipsSeen ??= []).includes(id) || state.tipsSeen!.push(id); }
export function toggleTips(): void { state.tipsOff = !state.tipsOff; }
export function resetTips(): void { state.tipsSeen = []; state.tipsOff = false; }
export const tipsOn = (): boolean => !state.tipsOff;
