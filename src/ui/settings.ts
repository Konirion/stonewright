// Settings: the Journal's last tab (it replaced the gear menu in the header). Saves, XP numbers, away alerts,
// starting over, the version and the icon credits.
import { ICON_CREDITS, gi } from './icons';
import { fxOn } from './fx';
import { THEME_LABEL, getTheme } from './theme';
import { notifyOn, pushSupported } from './push';
import { tipsOn } from './tips';
import { statsOn } from './stats';
import { keptCopies, timeAgo } from './save';

const row = (name: string, meta: string, button: string) =>
  `<div class="row"><div><div class="name">${name}</div><div class="meta">${meta}</div></div>${button}</div>`;

/** Backups (ui/save.ts): the copies kept in this browser, newest kinds first. Shown only once there's one. */
function backups(): string {
  const kept = keptCopies();
  if (!kept.length) return '';
  const what = { undo: 'Before your last import or reset', hourly: 'Hourly backup', daily: 'Daily backup', broken: "The save that couldn't be read" } as const;
  return `<div class="section-label">Backups</div>` + kept.map((k) => k.slot === 'broken'
    ? row(what.broken, `Kept from ${timeAgo(k.at)}. Copy it as a save code to keep it or send it for help.`, '<button data-act="copydamaged">Copy</button>')
    : row(what[k.slot], `Saved ${timeAgo(k.at)}.${k.ok ? '' : " It can't be loaded."}`, k.ok ? `<button data-act="restore:${k.slot}">Load</button>` : '')).join('');
}

export function renderSettings(): string {
  return [
    `<div class="section-label">Your save</div>`,
    row('Export save', 'Copy your save as a code, to keep or move to another device.', '<button data-act="export">Export</button>'),
    row('Import save', 'Paste a save code. It replaces the game in this browser.', '<button data-act="import">Import</button>'),
    backups(),
    `<div class="section-label">Display</div>`,
    row('Colours', 'Dark, light, or whatever your device uses.', `<button data-act="theme">${THEME_LABEL[getTheme()]}</button>`),
    row('Tips', 'Short notes the first time you reach a screen. They each show once.', `<button data-act="tips">${tipsOn() ? 'On' : 'Off'}</button>`),
    row('Show tips again', "Bring back every tip you've dismissed.", '<button data-act="tipsreset">Show again</button>'),
    row('XP numbers', 'Rising XP numbers while you work, and a card when a skill levels up.', `<button data-act="fx">${fxOn() ? 'On' : 'Off'}</button>`),
    pushSupported()
      ? row('Away alerts', 'Your phone tells you when you or a hireling stop working, a store you were filling is full, plots are ready, your purse is full, an order you can fill is about to come down, or time away stops counting.', `<button data-act="notify">${notifyOn() ? 'On' : 'Off'}</button>`)
      : '',
    `<div class="section-label">Stats</div>`,
    row('Share progress', 'Sends milestones, like reaching an age, with hours played and the game version, to help balance the game. A random id from this device, no account, nothing personal.', `<button data-act="stats">${statsOn() ? 'On' : 'Off'}</button>`),
    `<div class="section-label">Start over</div>`,
    row('Reset game', 'Deletes your save in this browser. This can\'t be undone.', '<button data-act="reset" class="danger">Reset…</button>'),
    `<p class="credits">${gi('book')} Stonewright v${__APP_VERSION__} <button data-act="notes">What's new</button></p>`,
    `<p class="credits">Material icons by ${ICON_CREDITS.join(', ')} from <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, recoloured.</p>`,
  ].join('');
}
