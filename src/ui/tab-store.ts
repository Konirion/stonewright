// The Storehouse, the log, the tab bar and the phone bottom bar.
import { renderNotesCard } from './notes';
import { keepText, stockable } from './stock-sheet';
import { ic, gi } from './icons';
import { ITEMS, type ItemId, itemName, type PoolId, STORE_NAMES } from '../core/data';
import { goalOf } from '../core/trades';
import { have, held as heldN, holders, itemCap } from '../core/engine';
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
/** The Crew tab opens with the Town, or at once when a loyal hand kept a hireling through retirement. */
const crewTabShown = (): boolean => state.board.unlocked || state.hirelings.length > 0;
export function renderMobileNav(): string {
  const active = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  const dot = (on: boolean) => (on ? '<b class="mdot" aria-label="needs you"></b>' : '');
  const items: [string, string, string, boolean][] = [
    ['work', gi('tabWork'), 'Work', false],
    ['build', gi('tabCamp'), 'Camp', false],
    ['skills', gi('skills'), 'Skills', false],
    ...(state.board.unlocked ? [
      ['town', gi('tabTown'), 'Town', state.board.list.some((c) => !deliverLock(state, c))] as [string, string, string, boolean],
    ] : []),
    ...(crewTabShown() ? [['crew', gi('tabCrew'), 'Crew', applicantShown(state)] as [string, string, string, boolean]] : []),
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
  if (state.board.unlocked) tabs.push(['town', `Town${state.board.list.some((c) => !deliverLock(state, c)) ? ' •' : ''}`]);
  if (crewTabShown()) tabs.push(['crew', `Crew${applicantShown(state) ? ' •' : ''}`]);
  tabs.push(['journal', 'Journal']);
  if (!tabs.some(([id]) => id === ui.actionsTab) && ui.actionsTab !== 'skills') ui.actionsTab = 'work';
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.actionsTab === id}" class="${ui.actionsTab === id ? 'on' : ''}" data-act="atab:${id}">${l}${id === 'work' ? '' : ndot(hasNew((v) => viewIs(v, id)))}</button>`).join('')}</div>`;
  const t = ui.actionsTab;
  const body = t === 'skills' ? renderSkillGrid() : t === 'build' ? renderCampPage() : t === 'town' ? renderTownPage() : t === 'crew' ? renderCrewPage() : t === 'journal' ? renderJournal() : renderWork();
  // Phones only (CSS): the nudges, since the job panel they sit in on wider screens is hidden there (2026-12-03).
  const nudges = t === 'work' ? renderNudges() : '';
  return tabHtml + (t === 'work' ? renderSkillChips() : '') + (nudges ? `<div class="nudges-m">${nudges}</div>` : '') + (renderNotesCard() || renderTip()) + body;
}

// ---------- Storage (redesigned 2026-12-16) ----------
// Amounts only: what each store holds is said once at the top, what's short for a Make next, and a thin bar under an
// item says how near it is to the amount you keep. Settings are in the sheets a tap opens (stock-sheet.ts).

// Anything you've ever had shows, at 0 once used up (2026-12-03; made goods used to hide at 0).
const known = (k: ItemId): boolean => state.bank[k] !== undefined;
const isFull = (k: ItemId): boolean => { const cap = itemCap(state, k); return cap !== null && have(state, k) >= cap - 1e-6; };
const onPhone = (): boolean => window.matchMedia('(max-width: 640px)').matches;
const heldGroups = (): StoreGroup[] => STORE_GROUPS.filter((g) => groupItems(g).some(known));
const searching = (): string => ui.search.trim().toLowerCase();

/** One item: its icon, how many, and the bar. `name` puts its name beside the icon (loose items, which have no row label); `small` is a narrow box. */
function cell(k: ItemId, name = false, small = false): string {
  const n = have(state, k), cap = itemCap(state, k), goal = stockable(k) ? goalOf(state, k) : 0;
  const most = goal || cap || 0, share = most ? n / most : 1;
  const tone = isFull(k) ? ' full' : goal && share < 0.5 ? ' low' : '';
  const held = heldN(state, k, true);
  const said = `${ITEMS[k].name}: ${fmt(n)}${cap !== null ? ` of ${fmt(cap)}` : ''}${stockable(k) ? `. ${keepText(k)}` : ''}${held ? `. ${heldText(k)}` : ''}`;
  return `<button class="st-cell${tone}${n < 1 ? ' zero' : ''}${name ? ' named' : ''}" data-act="stock:${k}" aria-label="${said}" title="${said}">${ic(k)}${name ? `<span>${ITEMS[k].name}</span>` : ''}<b>${small && n >= 10000 ? `${fmt(n / 1000)}k` : fmtItem(k, n)}</b>${held && !name && !small ? `<small>${fmt(Math.ceil(held))} held</small>` : ''}${most ? `<i><u style="width:${Math.min(100, share * 100).toFixed(1)}%"></u></i>` : ''}</button>`;
}
const NONE = '<span class="st-none" aria-label="none yet">–</span>';

function storeRow(r: StoreRow, match: (k: ItemId) => boolean): string {
  if ('chain' in r) {
    if (!r.chain.some(match)) return '';
    const [a, b] = r.chain, show = (k: ItemId) => (known(k) ? cell(k) : NONE);
    // Steel has no ore of its own.
    return `<div class="st-row"><span class="st-lbl">${r.label}</span>${b ? show(a) + show(b) : `<span class="st-none">iron ore + coal</span>${cell(a)}`}</div>`;
  }
  if ('line' in r) return r.line.some(match) ? `<div class="st-row st-line"><span class="st-lbl">${r.label}</span>${r.line.map((k) => (known(k) ? cell(k, false, true) : NONE)).join('')}</div>` : '';
  const items = r.tiles.filter(match);
  return items.length ? `${r.label ? `<div class="st-sub">${r.label}</div>` : ''}<div class="st-tiles${r.icons ? ' icons' : ''}">${items.map((k) => cell(k, !r.icons, r.icons)).join('')}</div>` : '';
}

/** What each store holds, once, and how many things in it are full. A tap goes to its level in Camp. */
function storeLimits(): string {
  const boxes = (Object.keys(STORE_NAMES) as PoolId[]).flatMap((p) => {
    const items = (Object.keys(ITEMS) as ItemId[]).filter((k) => ITEMS[k].pool === p && known(k));
    if (!items.length) return [];
    const full = items.filter(isFull).length;
    return [`<button data-act="go:build:storage|store:${p}" aria-label="${STORE_NAMES[p]}: holds ${fmt(itemCap(state, items[0]) ?? 0)} of each, ${full} of ${items.length} full. Go to its upgrade"><b>${fmt(itemCap(state, items[0]) ?? 0)}</b><span>each ${{ ore: 'ore', timber: 'log', fish: 'fish', farm: 'crop' }[p]}</span><span class="${full ? 'full' : ''}">${full} of ${items.length} full</span></button>`];
  });
  return boxes.length ? `<div class="st-limits">${boxes.join('')}</div>` : '';
}

/** Held for a Make, and you don't have enough of it yet. */
const SHORT_ROWS = 4;
function stillShort(): string {
  const short = (Object.keys(ITEMS) as ItemId[]).map((k) => ({ k, n: Math.ceil(heldN(state, k, true)) })).filter(({ k, n }) => n > 0 && have(state, k) + 1e-9 < n);
  if (!short.length) return '';
  const rows = short.slice(0, SHORT_ROWS).map(({ k, n }) => {
    const gs = holders(state, true).filter((g) => g.need[k]);
    return `<button data-act="stock:${k}">${ic(k)}<span>${fmt(n)} ${itemName(k, n).toLowerCase()} for ${gs[0].label}${gs.length > 1 ? ` and ${gs.length - 1} more` : ''}</span><small>have ${fmt(have(state, k))}</small></button>`;
  }).join('');
  return `<div class="st-short">${rows}${short.length > SHORT_ROWS ? `<small>And ${short.length - SHORT_ROWS} more</small>` : ''}</div>`;
}

/** Above the list: the limits and what's short. Left out of a search. */
export const renderBankTop = (): string => (searching() ? '' : storeLimits() + stillShort());

/** The section buttons. On a phone every section is on the page and they jump to one; on a wider screen they pick the one shown. */
export function renderBankNav(): string {
  const groups = heldGroups();
  if (groups.length < 2 || searching()) return '';
  if (!groups.some((g) => g.id === ui.bankTab)) ui.bankTab = groups[0].id;
  return `<div class="tabs st-tabs">${groups.map((g) => `<button class="${ui.bankTab === g.id ? 'on' : ''}" data-act="btab:${g.id}">${g.name}</button>`).join('')}</div>`;
}

export function renderBank(): string {
  const q = searching();
  const match = (k: ItemId) => known(k) && (!q || ITEMS[k].name.toLowerCase().includes(q));
  const groups = heldGroups();
  const shown = q || onPhone() || groups.length < 2 ? groups : groups.filter((g) => g.id === ui.bankTab);
  const html = shown.map((g) => {
    const rows = g.rows.map((r) => storeRow(r, match)).join('');
    const keep = !q && groupItems(g).some((k) => known(k) && stockable(k)) ? `<button class="choice link" data-act="stocksec:${g.id}">Keep amounts</button>` : '';
    return rows ? `<section data-sec="${g.id}"><div class="st-head"><span>${g.name}</span>${keep}</div>${rows}</section>` : '';
  }).join('');
  return html || `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
}

// 3. Log filter: everything, just events, or just the in-world hints.
export const LOG_FILTERS = [['all', 'All'], ['events', 'Events'], ['hints', 'Hints']] as const;
export function renderLog(): string {
  const f = ui.logFilter;
  const lines = state.log.filter((l) => f === 'all' || (f === 'hints' ? l.hint : !l.hint)).slice(0, 20);
  const tabs = `<div class="tabs log-tabs">${LOG_FILTERS.map(([id, label]) => `<button class="${f === id ? 'on' : ''}" data-act="logf:${id}">${label}</button>`).join('')}</div>`;
  return `<h2>Log</h2>${tabs}<ul class="log">${lines.map((l) => `<li${l.hint ? ' class="hint-line"' : ''}>${l.msg}${l.count ? ` <small>×${l.count}</small>` : ''}</li>`).join('') || '<li class="meta">Nothing yet.</li>'}</ul>`;
}
