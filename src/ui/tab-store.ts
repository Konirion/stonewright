// The Storehouse, the log, the tab bar and the phone bottom bar.
import { ic, gi } from './icons';
import { ITEMS, ItemId, SKILLS } from '../core/data';
import { have, itemCap } from '../core/engine';
import { deliverLock } from '../core/town';
import { BANK_TABS, fmt, fmtItem } from './helpers';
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
  const shown = (i: (typeof ITEMS)[ItemId]) => state.bank[i.id] !== undefined && (!!i.pool || have(state, i.id) >= 0.01);
  const held = BANK_TABS.filter((t) => Object.values(ITEMS).some((i) => i.tab === t && shown(i)));
  if (held.length && !held.includes(ui.bankTab)) ui.bankTab = held[0];
  const tabs = held.length > 1 ? `<div class="tabs">${held.map((t) => `<button class="${ui.bankTab === t ? 'on' : ''}" data-act="btab:${t}">${SKILLS.find((s) => s.id === t)!.name}</button>`).join('')}</div>` : '';
  const q = ui.search.trim().toLowerCase();
  const match = (i: (typeof ITEMS)[ItemId]) => shown(i) && (!q || i.name.toLowerCase().includes(q));
  const cell = (i: (typeof ITEMS)[ItemId]) => {
    const cap = itemCap(state, i.id);
    const n = have(state, i.id);
    return `<div class="item${cap !== null && n >= cap ? ' full' : ''}" title="${i.name}"><span class="ic">${ic(i.id)}</span><span class="nm">${i.name}</span>
        <span class="ct">${fmtItem(i.id, n)}${cap !== null ? `<small> / ${fmt(cap)}</small>` : ''}</span></div>`;
  };
  // Phones: everything at once, each skill's items under a small header line (the search box filters it).
  if (window.matchMedia('(max-width: 640px)').matches) {
    const groups = held.map((t) => {
      const its = Object.values(ITEMS).filter((i) => i.tab === t && match(i));
      return its.length ? `<div class="section-label">${SKILLS.find((x) => x.id === t)!.name}</div><div class="items">${its.map(cell).join('')}</div>` : '';
    }).join('');
    return groups || `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  }
  const items = Object.values(ITEMS).filter((i) => (q ? true : i.tab === ui.bankTab)).filter(match);
  const grid = items.length
    ? `<div class="items">${items.map(cell).join('')}</div>`
    : `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  return (q ? '' : tabs) + grid;
}

// 3. Log filter: everything, just events, or just the in-world hints.
export const LOG_FILTERS = [['all', 'All'], ['events', 'Events'], ['hints', 'Hints']] as const;
export function renderLog(): string {
  const f = ui.logFilter;
  const lines = state.log.filter((l) => f === 'all' || (f === 'hints' ? l.hint : !l.hint)).slice(0, 20);
  const tabs = `<div class="tabs log-tabs">${LOG_FILTERS.map(([id, label]) => `<button class="${f === id ? 'on' : ''}" data-act="logf:${id}">${label}</button>`).join('')}</div>`;
  return `<h2>Log</h2>${tabs}<ul class="log">${lines.map((l) => `<li${l.hint ? ' class="hint-line"' : ''}>${l.msg}${l.count ? ` <small>×${l.count}</small>` : ''}</li>`).join('') || '<li class="meta">Nothing yet.</li>'}</ul>`;
}
