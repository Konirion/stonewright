// Patch notes (2026-12-14, for 1.0): what changed, newest first, in a sheet opened from Settings. After an update a card
// at the top of the screen offers them once. Add an entry at the top for each release players should hear about.
import { gi } from './icons';
import { state, ui } from './store';

interface Note { version: string; date: string; title: string; lines: [string, string][] }
export const NOTES: Note[] = [
  {
    version: '1.0', date: '14 December 2026', title: 'Your crew looks after itself', lines: [
      ['Trades', 'Seven to choose from: gatherer, smith, builder, cook, crafter, herbalist and trader. Each keeps everything in their trade stocked. Single jobs are still there, and nobody changes job until you say so.'],
      ['Passive bonuses', 'Each trade slowly builds a small bonus, such as faster smithing or a bigger pack. It takes a day of work to fill, and fades quickly if they change trade.'],
      ['Amounts', 'Choose how many of each item to keep and its priority: high, medium or low.'],
      ['Fairer wages', 'Wages follow the average of the day\'s work. Until now they followed its hardest job.'],
      ['Crops first', 'Give plots to a cook, crafter or herbalist and they harvest and replant as soon as one is ready.'],
      ['Research', 'Books are now in six branches, read in order, so there are fewer to choose from at once. You keep everything you\'ve studied.'],
      ['Works', 'They\'ve moved to the Crew tab. Each one now makes a little of everything, and leaves you at least half a store of raw materials.'],
      ['Bosses', 'Works, like hirelings, stay out of an area until its boss is beaten.'],
      ['Time to full', 'The time until a store fills no longer jumps about when a Works is using the same material.'],
    ],
  },
  {
    version: '0.0.118 to 0.0.124', date: 'December 2026', title: 'Tools, Works and balance', lines: [
      ['Tools', 'The hoe, and four levels for each metal of pickaxe and axe.'],
      ['Camp', 'Works and fittings.'],
      ['Fighting', 'Hunting grounds, armour for each area, and monsters that hit harder further out.'],
      ['Quests', 'Steps say what they need, and hints can be tapped.'],
      ['XP', 'Every skill reviewed, with faster and slower things to train on.'],
    ],
  },
];

/** The card after an update, until you read it or close it. A brand new game has nothing to catch up on. */
export function renderNotesCard(): string {
  const n = NOTES[0];
  if (state.notesSeen === undefined && state.stats.trips === 0 && !state.legacy.retirements) state.notesSeen = n.version;
  if (state.notesSeen === n.version) return '';
  return `<div class="tip" role="note">${gi('book')}<p><b>Version ${n.version}.</b> ${n.title}.</p><span class="tip-btns"><button data-act="notes" class="primary">What's new</button><button data-act="notesseen">Close</button></span></div>`;
}
export function notesSeen(): void { state.notesSeen = NOTES[0].version; }

export function openNotes(): void {
  notesSeen();
  ui.notes = true;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}
export function renderNotes(): string {
  if (!ui.notes) return '';
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="What's new"><div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>What's new</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
    <div class="sheet-list sk-body">${NOTES.map((n) => `<h4>${n.version}: ${n.title}</h4><p class="help-basic meta">${n.date}</p>${n.lines.map(([h, t]) => `<p class="help-basic"><b>${h}.</b> ${t}</p>`).join('')}`).join('')}</div></div>`;
}
