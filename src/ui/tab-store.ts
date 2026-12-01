// The Storehouse, the log, the tab bar and the phone bottom bar.
import { ic, gi } from './icons';
import { ITEMS, ItemId, SKILLS } from '../core/data';
import { have, itemCap } from '../core/engine';
import { deliverLock } from '../core/town';
import { fmt, fmtItem } from './helpers';
import { STORE_GROUPS, groupItems, rowItems, type StoreGroup, type StoreRow } from './store-groups';
import { hasNew, ndot } from './reveals';
import { renderSkillChips, renderSkillGrid } from './skills';
import { state, ui } from './store';
import { renderConstruction } from './tab-camp';
import { renderHirelings } from './tab-crew';
import { renderJournal } from './tab-journal';
import { renderCommissions, renderTown } from './tab-town';
import { renderWork } from './tab-work';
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
      ['crew', gi('tabCrew'), 'Crew', !!state.applicant] as [string, string, string, boolean],
    ] : []),
    ['store', gi('tabStore'), 'Storage', false],
    ['more', gi('tabMore'), 'More', false],
  ];
  // The latest two log lines sit just above the tabs; tap them for the full log (More).
  const recent = state.log.slice(0, 2).map((l) => `<span class="${l.hint ? 'hint-line' : ''}">${l.msg}${l.count ? ` ×${l.count}` : ''}</span>`).join('');
  return `<button class="mlog" data-act="mtab:more:log" aria-label="Latest log, open the full log">${recent}</button>
    <div class="mtabs">${items.map(([id, icon, label, d]) => `<button class="${active === id ? 'on' : ''}" data-act="mtab:${id}" aria-label="${label}"><span aria-hidden="true">${icon}</span>${label}${d ? dot(d) : ndot(hasNew((v) => (id === 'work' ? v.startsWith('work:') || v === 'explore' : id === 'more' ? v === 'journal' : v === id)))}</button>`).join('')}</div>`;
}

export function renderActions(): string {
  const skillName = ui.explorePage ? 'Explore' : SKILLS.find((x) => x.id === ui.skill)!.name;
  const tabs: [string, string][] = [['work', skillName], ['build', 'Camp']];
  if (state.board.unlocked) {
    tabs.push(['town', `Town${state.board.list.some((c) => !deliverLock(state, c)) ? ' •' : ''}`]);
    tabs.push(['crew', `Crew${state.applicant ? ' •' : ''}`]);
  }
  tabs.push(['journal', 'Journal']);
  if (!tabs.some(([id]) => id === ui.actionsTab) && ui.actionsTab !== 'skills') ui.actionsTab = 'work';
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.actionsTab === id}" class="${ui.actionsTab === id ? 'on' : ''}" data-act="atab:${id}">${l}${id === 'work' ? '' : ndot(hasNew((v) => v === id))}</button>`).join('')}</div>`;
  const t = ui.actionsTab;
  const body = t === 'skills' ? renderSkillGrid() : t === 'build' ? renderConstruction() : t === 'town' ? renderCommissions() + renderTown() : t === 'crew' ? renderHirelings() : t === 'journal' ? renderJournal() : renderWork();
  return tabHtml + (t === 'work' ? renderSkillChips() : '') + body;
}

export function renderBank(): string {
  // Raw items (capped pools) show even at 0, so you can see the cap; everything else only while you have some.
  const shown = (k: ItemId) => state.bank[k] !== undefined && (!!ITEMS[k].pool || have(state, k) >= 0.01);
  const q = ui.search.trim().toLowerCase();
  const match = (k: ItemId) => shown(k) && (!q || ITEMS[k].name.toLowerCase().includes(q));
  const count = (k: ItemId) => {
    const cap = itemCap(state, k);
    const n = have(state, k);
    return `${fmtItem(k, n)}${cap !== null ? `<small> / ${fmt(cap)}</small>` : ''}`;
  };
  const isFull = (k: ItemId) => { const cap = itemCap(state, k); return cap !== null && have(state, k) >= cap; };
  const tile = (k: ItemId) => `<div class="item${isFull(k) ? ' full' : ''}" title="${ITEMS[k].name}"><span class="ic">${ic(k)}</span><span class="nm">${ITEMS[k].name}</span>
      <span class="ct">${count(k)}</span></div>`;
  // A chain row: the raw item, then what it becomes, each with its icon and count.
  const link = (k: ItemId) => `<span class="st-cell${isFull(k) ? ' full' : ''}" title="${ITEMS[k].name}${isFull(k) ? ' · full' : ''}">${ic(k)} ${count(k)}</span>`;
  const row = (r: StoreRow): string => {
    const items = rowItems(r).filter(match);
    if (!items.length) return '';
    if ('chain' in r) return `<div class="st-row"><span class="st-lbl">${r.label}</span><span class="st-chain">${items.map(link).join('<span class="st-arrow" aria-hidden="true">→</span>')}</span></div>`;
    return `${r.label ? `<div class="st-sub">${r.label}</div>` : ''}<div class="items">${items.map(tile).join('')}</div>`;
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
