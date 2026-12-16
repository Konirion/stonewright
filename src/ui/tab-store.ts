// The Storehouse, the log, the tab bar and the phone bottom bar.
import { renderNotesCard } from './notes';
import { keepText, priTag, stockable } from './stock-sheet';
import { ic, gi } from './icons';
import { ITEMS, ItemId } from '../core/data';
import { have, held as heldN, itemCap } from '../core/engine';
import { deliverLock } from '../core/town';
import { applicantShown } from '../core/hirelings';
import { fmt, fmtItem, heldText } from './helpers';
import { STORE_GROUPS, groupItems, type StoreGroup, type StoreRow } from './store-groups';
import { hasNew, ndot, viewIs } from './reveals';
import { renderSkillChips, renderSkillGrid } from './skills';
import { state, ui } from './store';
import { renderCampPage } from './tab-camp';
import { renderCrewPage } from './tab-crew';
import { renderJournal } from './tab-journal';
import { renderTownPage } from './tab-town';
import { renderWork } from './tab-work';
import { renderNudges } from './job';
import { renderTip } from './tips';
/** Phones only (CSS hides it on wider screens): the current job in one line, then the bottom bar. */
export function renderMobileNav(): string {
  const active = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  const dot = (on: boolean) => (on ? '<b class="mdot" aria-label="needs you"></b>' : '');
  const items: [string, string, string, boolean][] = [
    ['work', gi('tabWork'), 'Work', false],
    ['build', gi('tabCamp'), 'Camp', false],
    ['skills', gi('skills'), 'Skills', false],
    ...(state.board.unlocked ? [
      ['town', gi('tabTown'), 'Town', state.board.list.some((c) => !deliverLock(state, c))] as [string, string, string, boolean],
      ['crew', gi('tabCrew'), 'Crew', applicantShown(state)] as [string, string, string, boolean],
    ] : []),
    ['store', gi('tabStore'), 'Storage', false],
    ['more', gi('tabMore'), 'Journal', false], // 'Journal' everywhere (2026-12-06; was 'More' on phones)
  ];
  // The latest two log lines sit just above the tabs; tap them for the full log (Journal).
  const recent = state.log.slice(0, 2).map((l) => `<span class="${l.hint ? 'hint-line' : ''}">${l.msg}${l.count ? ` ×${l.count}` : ''}</span>`).join('');
  return `<button class="mlog" data-act="mtab:more:log" aria-label="Latest log, open the full log">${recent}</button>
    <div class="mtabs">${items.map(([id, icon, label, d]) => `<button class="${active === id ? 'on' : ''}" data-act="mtab:${id}" aria-label="${label}"><span aria-hidden="true">${icon}</span>${label}${d ? dot(d) : ndot(hasNew((v) => (id === 'work' ? v.startsWith('work:') || v === 'explore' : id === 'more' ? v === 'journal' : viewIs(v, id === 'camp' ? 'build' : id))))}</button>`).join('')}</div>`;
}

export function renderActions(): string {
  // 'Work' on every screen size (2026-12-06; the desktop tab used to take the current skill's name).
  const tabs: [string, string][] = [['work', 'Work'], ['build', 'Camp']];
  if (state.board.unlocked) {
    tabs.push(['town', `Town${state.board.list.some((c) => !deliverLock(state, c)) ? ' •' : ''}`]);
    tabs.push(['crew', `Crew${applicantShown(state) ? ' •' : ''}`]);
  }
  tabs.push(['journal', 'Journal']);
  if (!tabs.some(([id]) => id === ui.actionsTab) && ui.actionsTab !== 'skills') ui.actionsTab = 'work';
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.actionsTab === id}" class="${ui.actionsTab === id ? 'on' : ''}" data-act="atab:${id}">${l}${id === 'work' ? '' : ndot(hasNew((v) => viewIs(v, id)))}</button>`).join('')}</div>`;
  const t = ui.actionsTab;
  const body = t === 'skills' ? renderSkillGrid() : t === 'build' ? renderCampPage() : t === 'town' ? renderTownPage() : t === 'crew' ? renderCrewPage() : t === 'journal' ? renderJournal() : renderWork();
  // Phones only (CSS): the nudges, since the job panel they sit in on wider screens is hidden there (2026-12-03).
  const nudges = t === 'work' ? renderNudges() : '';
  return tabHtml + (t === 'work' ? renderSkillChips() : '') + (nudges ? `<div class="nudges-m">${nudges}</div>` : '') + (renderNotesCard() || renderTip()) + body;
}

export function renderBank(): string {
  // Anything you've ever had shows, at 0 once used up (2026-12-03; made goods used to hide at 0).
  const shown = (k: ItemId) => state.bank[k] !== undefined;
  const q = ui.search.trim().toLowerCase();
  const match = (k: ItemId) => shown(k) && (!q || ITEMS[k].name.toLowerCase().includes(q));
  const count = (k: ItemId) => {
    const cap = itemCap(state, k);
    const n = have(state, k);
    return `${fmtItem(k, n)}${cap !== null ? `<small> / ${fmt(cap)}</small>` : ''}`;
  };
  const isFull = (k: ItemId) => { const cap = itemCap(state, k); return cap !== null && have(state, k) >= cap; };
  // Every entry is a row in the same columns: name, then the raw item, an arrow and what it becomes (bars and
  // planks line up). A chain shows both ends once you've held either; a single item fills the first column.
  // With a crew, a tap on an item they can stock opens its amount and priority (trades, 2026-12-14).
  const kept = (k: ItemId) => { const n = heldN(state, k, true); return n ? `<small class="st-keep st-held" title="${heldText(k)}">${fmt(Math.ceil(n))} held</small>` : ''; };
  const cell = (k: ItemId) => stockable(k) ? `<button class="st-cell st-tap${isFull(k) ? ' full' : ''}" data-act="stock:${k}" aria-label="${ITEMS[k].name}: ${fmtItem(k, have(state, k))}. ${keepText(k)}"><span>${ic(k)} ${count(k)}</span><small class="st-keep">${keepText(k)}${priTag(k)}</small>${kept(k)}</button>` : `<span class="st-cell${isFull(k) ? ' full' : ''}" title="${ITEMS[k].name}${isFull(k) ? ' · full' : ''}">${ic(k)} ${count(k)}${kept(k)}</span>`;
  const known = (k: ItemId) => state.bank[k] !== undefined;
  const line = (label: string, a: string, b?: string) =>
    `<div class="st-row"><span class="st-lbl">${label}</span>${a}${b !== undefined ? `<span class="st-arrow" aria-hidden="true">→</span>${b}` : ''}</div>`;
  const row = (r: StoreRow): string => {
    if ('chain' in r) {
      if (!r.chain.some(match)) return '';
      const [a, b] = r.chain;
      // One placeholder everywhere (2026-12-06): a dash for something you haven't had yet. Steel has no ore of its own.
      const none = '<span class="st-cell st-none" aria-label="none yet">–</span>';
      if (!b) return line(`${r.label} <small class="meta">iron ore + coal</small>`, none, cell(a));
      const show = (k: ItemId) => (known(k) ? cell(k) : none);
      return line(r.label, show(a), show(b));
    }
    if ('line' in r) { // a metal's gear on one line: only the pieces you've had
      const owned = r.line.filter(match);
      return owned.length ? `<div class="st-row st-line"><span class="st-lbl">${r.label}</span><span class="st-set">${owned.map(cell).join('')}</span></div>` : '';
    }
    const items = r.tiles.filter(match);
    if (!items.length) return '';
    return `${r.label ? `<div class="st-sub">${r.label}</div>` : ''}${items.map((k) => line(ITEMS[k].name, cell(k))).join('')}`;
  };
  const body = (g: StoreGroup) => g.rows.map(row).join('');
  const held = STORE_GROUPS.filter((g) => groupItems(g).some(shown));
  const empty = `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  // Phones, or a search: every group at once under its name.
  if (q || window.matchMedia('(max-width: 640px)').matches) {
    const all = held.map((g) => { const b = body(g); return b ? `<div class="section-label">${g.name}</div>${b}` : ''; }).join('');
    return all || empty;
  }
  if (held.length && !held.some((g) => g.id === ui.bankTab)) ui.bankTab = held[0].id;
  const tabs = held.length > 1 ? `<div class="tabs">${held.map((g) => `<button class="${ui.bankTab === g.id ? 'on' : ''}" data-act="btab:${g.id}">${g.name}</button>`).join('')}</div>` : '';
  const g = held.find((x) => x.id === ui.bankTab);
  return tabs + ((g && body(g)) || empty);
}

// 3. Log filter: everything, just events, or just the in-world hints.
export const LOG_FILTERS = [['all', 'All'], ['events', 'Events'], ['hints', 'Hints']] as const;
export function renderLog(): string {
  const f = ui.logFilter;
  const lines = state.log.filter((l) => f === 'all' || (f === 'hints' ? l.hint : !l.hint)).slice(0, 20);
  const tabs = `<div class="tabs log-tabs">${LOG_FILTERS.map(([id, label]) => `<button class="${f === id ? 'on' : ''}" data-act="logf:${id}">${label}</button>`).join('')}</div>`;
  return `<h2>Log</h2>${tabs}<ul class="log">${lines.map((l) => `<li${l.hint ? ' class="hint-line"' : ''}>${l.msg}${l.count ? ` <small>×${l.count}</small>` : ''}</li>`).join('') || '<li class="meta">Nothing yet.</li>'}</ul>`;
}
