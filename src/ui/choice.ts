// A themed choice: a button showing the current pick that opens a small sheet of options, like the job pickers.
// It replaces the browser's dropdowns, which look out of place and are fiddly on a phone.
// Each render registers what a choice offers and what picking does; the sheet reads the latest when you open it.
import { state, ui } from './store';

export interface ChoiceOpt {
  value: string;
  label: string;
  /** A short second line. */
  note?: string;
  /** Why this one can't be picked yet ("Needs Farming 15"); shown, greyed out. */
  locked?: string;
  /** Icon markup (an item or interface icon). */
  icon?: string;
  /** A heading: options are listed in the order given, with the heading shown where the group changes. */
  group?: string;
}
interface ChoiceDef { title: string; opts: ChoiceOpt[]; current: string; apply: (value: string) => void; top?: () => string }

const registry = new Map<string, ChoiceDef>();

/**
 * The button for a choice. `key` names it uniquely ("crop:3", "buff:haste"); `apply` runs when one is picked.
 * `empty` is the button text when nothing is picked (an "Add an item" choice).
 */
export function choice(key: string, title: string, current: string, opts: ChoiceOpt[], apply: (value: string) => void, empty = 'Choose…'): string {
  registry.set(key, { title, opts, current, apply });
  const cur = opts.find((o) => o.value === current);
  return `<button class="choice" data-act="choose:${key}" aria-haspopup="dialog" aria-label="${title}: ${cur?.label ?? empty}">${cur?.icon ?? ''}<span>${cur?.label ?? empty}</span><span class="caret" aria-hidden="true">▾</span></button>`;
}

/**
 * A quiet text button that opens a choice instead of acting itself ("Assign"). `def` is only asked for what it
 * offers while its sheet is open, so it can be put on every row. `top`: something to set above the options.
 */
export function choiceLink(key: string, text: string, def: () => ChoiceDef): string {
  links.set(key, def);
  return `<button class="choice link" data-act="choose:${key}" aria-haspopup="dialog">${text}<span class="caret" aria-hidden="true">▾</span></button>`;
}
const links = new Map<string, () => ChoiceDef>();
const defOf = (key: string | null): ChoiceDef | undefined => (key ? links.get(key)?.() ?? registry.get(key) : undefined);

export function openChoice(key: string): void {
  if (!registry.has(key) && !links.has(key)) return;
  ui.levels = 1; ui.plots = undefined;
  ui.picker = null;
  ui.skillSheet = null;
  ui.myPicker = null;
  ui.choice = key;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

export function renderChoice(): string {
  const d = defOf(ui.choice);
  if (!d) return '';
  const rows = d.opts.map((o, i) =>
    (o.group && o.group !== d.opts[i - 1]?.group ? `<div class="pick-sec">${o.group}</div>` : '') +
    `<button class="pick-row${o.value === d.current ? ' on' : ''}" data-act="choosepick:${i}"${o.locked ? ' disabled' : ''}>${o.icon ? `<span class="pic">${o.icon}</span>` : ''}<span class="txt"><b>${o.label}</b>${o.locked || o.note ? `<small>${o.locked ?? o.note}</small>` : ''}</span>${o.value === d.current ? '<span class="now">Current</span>' : ''}</button>`).join('');
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${d.title}">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>${d.title}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      ${d.top?.() ?? ''}<div class="sheet-list">${rows}</div>
    </div>`;
}

/** Pick option `i` of the open choice. Returns true if something was picked (the caller closes the sheet and saves). */
export function pickChoice(i: number): boolean {
  const d = defOf(ui.choice);
  const o = d?.opts[i];
  if (!d || !o || o.locked) return false;
  d.apply(o.value);
  void state; // the apply closures read the live game state
  return true;
}
