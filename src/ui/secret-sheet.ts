// A secret's sheet (2026-12-01): tap one on the Secrets tab to see what it is, where and when it turns up, when you
// first saw it and how often since. Goblin mail also lists every letter you've found, to read again.
import { FIRST_GOBLIN_LETTER, GOBLIN_LETTERS } from '../core/combat';
import { SECRETS } from '../core/journal';
import { calendar } from '../core/town';
import { fmt } from './helpers';
import { gi } from './icons';
import { state, ui } from './store';

export function openSecret(id: string): void {
  if (!SECRETS[id] || !state.secrets.includes(id)) return;
  ui.picker = null; ui.skillSheet = null; ui.myPicker = null; ui.choice = null; ui.help = false; ui.effects = false;
  ui.secret = id;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

export function renderSecretSheet(): string {
  const id = ui.secret;
  if (!id || !SECRETS[id]) return '';
  const sec = SECRETS[id];
  const seen = state.tally[`secret:${id}`] ?? 1;
  const at = state.tally[`secretAt:${id}`];
  const when = at === undefined ? '' : (() => { const c = calendar(at); const ph = { Morning: 'in the morning', Day: 'during the day', Evening: 'in the evening', Night: 'at night' }[c.phase]; return `First seen on day ${c.day} of year ${c.year}, ${ph}.`; })();
  let letters = '';
  if (id === 'goblinMail') {
    // Every letter you've kept. Saves from before letters were kept still have Grumlik's first one.
    const all = [FIRST_GOBLIN_LETTER, ...GOBLIN_LETTERS];
    const kept = all.filter((_, i) => i === 0 || (state.tally[`goblinLetter:${i}`] ?? 0) > 0);
    letters = `<div class="section-label">Letters (${kept.length})</div>${kept.map((l) => `<blockquote class="letter">${l}</blockquote>`).join('')}`;
  }
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${sec.name}">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>${gi('sparkle')} ${sec.name}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-list sk-body">
        <p>${sec.text}</p>
        <div class="fx-row"><div><b>Where and when</b><div class="meta">${sec.where}</div></div></div>
        <p class="meta">${when}${seen > 1 ? ` Seen ${fmt(seen)} times in all.` : ''}</p>
        ${letters}
      </div>
    </div>`;
}
