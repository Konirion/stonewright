// What the crew keeps stocked (core/trades.ts): a trade's list, and the sheet for one item's amount and priority.
// The same item sheet opens from the Crew tab and from a tap in Storage.
import { findCrop } from '../core/lookup';
import { ITEMS, itemName, type ItemId } from '../core/data';
import { worksMaking } from '../core/works';
import { have, itemCap } from '../core/engine';
import { PRIORITIES, setKeep, goalOf, keepOf, priorityOf, shareOf, stockLock, stockWait, tradeDef, tradeItems, tradeOf, tradeQueue, tradesOf, type TradeId } from '../core/trades';
import { fmt, heldText } from './helpers';
import { ic } from './icons';
import { STORE_GROUPS, groupItems } from './store-groups';
import { state, ui } from './store';

const first = (h: { name: string }) => h.name.split(' ')[0];
const inTrade = (t: TradeId) => state.hirelings.filter((h) => h.job?.kind === 'chain' && h.job.chain === t);
const isFull = (k: ItemId) => { const cap = itemCap(state, k); return cap !== null && keepOf(state, k) >= cap; };
/** "Keep 100", "Keep full" or "None": an item's amount in a couple of words. */
export const keepText = (k: ItemId): string => (keepOf(state, k) <= 0 ? 'None' : isFull(k) ? 'Keep full' : `Keep ${fmt(keepOf(state, k))}`);
/** A tag for a priority that isn't the usual one. */
export const priTag = (k: ItemId): string => { const p = priorityOf(state, k); return p && keepOf(state, k) > 0 ? ` <span class="sk-tag${p > 0 ? ' hi' : ''}">${p > 0 ? 'High' : 'Low'}</span>` : ''; };
/** Whether Storage offers an amount for an item: it's in a trade you've reached, and you have a crew. */
export const stockable = (k: ItemId): boolean => { const t = tradeOf(k); return !!t && state.hirelings.length > 0 && tradeItems(state, t).includes(k); };

function row(k: ItemId, t: TradeId): string {
  const on = inTrade(t).filter((h) => h.aim === k && !h.unpaid).map(first);
  const lock = stockLock(state, k);
  const off = keepOf(state, k) <= 0;
  const sh = shareOf(state, k);
  const need = on.length || lock || off ? null : stockWait(state, t, k);
  // A crop says whether it's growing at all: a cook tends the plots, and only plots given to them change crop on their own.
  const crop = !off && sh < 0.9 && !!findCrop(k);
  const wait = need ? `Waiting for spare ${need}` : crop ? (state.beds.some((b) => b.crop === k) ? 'Growing' : 'Not planted in any plot') : '';
  return `<button class="stk-row" data-act="stock:${k}:${t}">${ic(k)}<b>${ITEMS[k].name}${priTag(k)}</b><span class="stk-n">${fmt(have(state, k))}${off ? '' : `<small> / ${fmt(goalOf(state, k))}</small>`}</span>
    ${off || lock ? '' : `<span class="stk-bar${sh >= 0.9 ? ' ok' : ''}"><i style="width:${Math.min(100, sh * 100)}%"></i></span>`}${lock ? `<span class="stk-sub lock">${lock}</span>` : on.length ? `<span class="stk-sub">${on.join(' and ')} ${on.length > 1 ? 'are' : 'is'} on this</span>` : wait ? `<span class="stk-sub wait">${wait}</span>` : ''}</button>`;
}

const sheet = (title: string, body: string, foot = '', icon = ''): string => `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>${icon}${title}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
  <div class="sheet-list stk">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}</div>`;

function listSheet(t: TradeId): string {
  const queue = tradeQueue(state, t);
  const items = tradeItems(state, t);
  const locked = items.filter((k) => stockLock(state, k));
  const off = items.filter((k) => keepOf(state, k) <= 0 && !locked.includes(k));
  const who = inTrade(t).map(first);
  return sheet(tradeDef(t).name, `<p class="hint">${who.length ? `${who.join(' and ')} ${who.length > 1 ? 'keep' : 'keeps'} these stocked` : 'Kept stocked'}, by priority and then whatever is lowest. Tap one to change it.</p>${queue.map((k) => row(k, t)).join('')}
    ${locked.length ? `<div class="pick-sec">Not safe yet</div>${locked.map((k) => row(k, t)).join('')}` : ''}${off.length ? `<div class="pick-sec">Left to you</div>${off.map((k) => row(k, t)).join('')}` : ''}`);
}

/** The amount you set, without what's held for a Make (goalOf adds that on top). */
const keptN = (k: ItemId): number => Math.min(keepOf(state, k), itemCap(state, k) ?? Infinity);
/** The next amount up or down: by 10 to 100, 50 to 500, then 100. */
function stepped(k: ItemId, up: boolean): number {
  const n = Math.min(keptN(k), 100_000);
  const at = up ? n : n - 1;
  const by = at < 100 ? 10 : at < 500 ? 50 : 100;
  return Math.max(0, up ? Math.floor(n / by) * by + by : Math.ceil(n / by) * by - by);
}

/** An item the crew doesn't stock: its name and how many you have. */
const plainSheet = (k: ItemId): string => {
  const cap = itemCap(state, k), kept = heldText(k);
  return sheet(ITEMS[k].name, `<p class="hint">You have ${fmt(have(state, k))}${cap !== null ? ` of ${fmt(cap)}` : ''}.${kept ? ` ${kept}.` : ''}</p>`, '<button data-act="pickclose" class="on">Done</button>', `${ic(k)} `);
};

/** What the crew can stock in a Storage section: raw items fill a store, made ones don't. */
const sectionItems = (id: string, kind: 'raw' | 'made'): ItemId[] => groupItems(STORE_GROUPS.find((g) => g.id === id)!).filter((k) => state.bank[k] !== undefined && stockable(k) && (itemCap(state, k) !== null) === (kind === 'raw'));
/** Set one amount for all of them (2026-12-16). Raw items take a share of the store, as their stores differ. */
export function keepAll(id: string, kind: 'raw' | 'made', n: number): void {
  for (const k of sectionItems(id, kind)) setKeep(state, k, kind === 'raw' ? n * itemCap(state, k)! : n);
}
function sectionSheet(id: string): string {
  const part = (kind: 'raw' | 'made', label: string, picks: [number, string][]): string => {
    const items = sectionItems(id, kind);
    if (!items.length) return '';
    const on = (v: number) => items.every((k) => (kind === 'raw' ? keptN(k) === Math.round(v * itemCap(state, k)!) || (v === 1 && isFull(k)) : keepOf(state, k) === v));
    return `<h4>${label}</h4><div class="stk-picks">${picks.map(([v, l]) => `<button data-act="keepall:${id}:${kind}:${v}" class="${on(v) ? 'on' : ''}" aria-pressed="${on(v)}">${l}</button>`).join('')}</div>
      <div class="stk-sec">${items.map((k) => `<button data-act="stock:${k}::${id}">${ic(k)}<span>${ITEMS[k].name}</span><small>${keepText(k)}${priTag(k)}</small></button>`).join('')}</div>`;
  };
  return sheet(`${STORE_GROUPS.find((g) => g.id === id)!.name}: amounts to keep`, `<p class="hint">Set them all at once, or tap one to change it and its priority.</p>
    ${part('raw', 'All raw materials', [[0, 'None'], [0.5, 'Half'], [1, 'Full']])}${part('made', 'Everything made', [[0, 'None'], [20, '20'], [50, '50'], [100, '100'], [250, '250']])}`, '<button data-act="pickclose" class="on">Done</button>');
}

function itemSheet(k: ItemId, from: TradeId | null, section: string | null): string {
  const ts = tradesOf(k);
  const cap = itemCap(state, k);
  const n = keptN(k);
  const kept = heldText(k);
  const lock = stockLock(state, k);
  const set = (v: number, label: string) => `<button data-act="keep:${k}:${v}" class="${v === cap ? (isFull(k) ? 'on' : '') : n === v && !(cap !== null && isFull(k)) ? 'on' : ''}">${label}</button>`;
  const picks = cap !== null ? [[0, 'None'], [100, '100'], [Math.round(cap / 2), 'Half'], [cap, 'Full']] as [number, string][] : [[0, 'None'], [50, '50'], [100, '100'], [250, '250'], [500, '500']] as [number, string][];
  const who = ts.flatMap((t) => inTrade(t)).map(first);
  const maker = worksMaking(state, k);
  return sheet(ITEMS[k].name, `<p class="hint">You have ${fmt(have(state, k))}${cap !== null ? ` of ${fmt(cap)}` : ''}. ${who.length ? `${who.join(' and ')} ${who.length > 1 ? 'look' : 'looks'} after this.` : `No hireling is a ${ts.map((t) => tradeDef(t).role).join(' or ')}, so no one on your crew looks after this.`}${maker ? ` Your ${maker} tops it up too.` : ''}</p>${kept ? `<p class="hint">${kept}. No one else uses that until it's done.</p>` : ''}${lock ? `<p class="lock">${lock}.</p>` : ''}
    <h4>Keep this many</h4><div class="stk-step"><button data-act="keep:${k}:${stepped(k, false)}" aria-label="Fewer"${n <= 0 ? ' disabled' : ''}>−</button><b aria-live="polite">${n <= 0 ? 'None: left to you' : isFull(k) ? `Full store (${fmt(cap!)})` : fmt(n)}</b><button data-act="keep:${k}:${stepped(k, true)}" aria-label="More"${isFull(k) ? ' disabled' : ''}>+</button></div>
    <div class="stk-picks">${picks.map(([v, l]) => set(v, l)).join('')}</div>
    <h4>Priority</h4><div class="stk-picks">${PRIORITIES.map(([p, l]) => `<button data-act="pri:${k}:${p}" class="${priorityOf(state, k) === p ? 'on' : ''}" aria-pressed="${priorityOf(state, k) === p}"${n <= 0 ? ' disabled' : ''}>${l}</button>`).join('')}</div>
    <p class="hint">High is worked on before medium, and medium before low. Your crew leaves half of what you keep alone when they make other things${ITEMS[k].pool === 'farm' ? ', but crops are always theirs to use' : ''}.</p>`,
    `<button data-act="${from ? `stocklist:${from}` : section ? `stocksec:${section}` : 'pickclose'}" class="on">Done</button>`, `${ic(k)} `);
}

export function renderStockSheet(): string {
  const s = ui.stock;
  return !s ? '' : s.item ? (stockable(s.item) || s.trade ? itemSheet(s.item, s.trade, s.section) : plainSheet(s.item)) : s.trade ? listSheet(s.trade) : s.section ? sectionSheet(s.section) : '';
}
export function openStock(item: ItemId | null, trade: TradeId | null, section: string | null = null): void {
  const was = !!ui.stock;
  ui.stock = { item, trade, section };
  if (was) { document.querySelector('.sheet-list')?.scrollTo({ top: 0 }); return; }
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

/** A trade hireling's card: what they're on, what's next, and a button to their list. */
export function tradeLines(h: { aim?: ItemId }, t: TradeId): string {
  const queue = tradeQueue(state, t);
  const low = queue.filter((k) => shareOf(state, k) < 0.9);
  const next = low.filter((k) => k !== h.aim && !inTrade(t).some((o) => o.aim === k) && !findCrop(k) && !stockWait(state, t, k)).slice(0, 3).map((k) => itemName(k, 2).toLowerCase());
  return `${next.length ? `<div class="meta">Then ${next.join(', ')}</div>` : ''}<button class="stk-open" data-act="stocklist:${t}">Stocked ${queue.length - low.length} of ${queue.length}</button>`;
}
