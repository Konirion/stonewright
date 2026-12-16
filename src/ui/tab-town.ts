// The Town tab: commissions, the Inn, town projects, outposts and roads.
import { ic, gi } from './icons';
import { OUTPOSTS, outpostWaiting, PELT_MAX, PELT_STEP, buildingCost, buildingLevel, buildingLock as outpostBuildingLock, crewOffset, haulRate, outpostLevel, outpostLock, outpostStock, outpostUpgradeCost, outpostVisible, peltCost, peltLevel, peltLock, upgradeLock, upkeepFor } from '../core/outposts';
import { type Cost, itemName, projectThing, INN_SLOT_LEVELS, ITEMS, shortItemName, TROPHY_CROWNS, METALS } from '../core/data';
import { PURSE_STEP, canAfford, have, makeLock, purseCap, roadMult, trialProgress } from '../core/engine';
import { itemValueSeconds, tradeCat, tradeFill, tradersOnDuty } from '../core/town';
import { gearItem, type ProjectId, MONUMENT, monumentBonus, monumentMetal, GEAR_PIECES, PROJECTS, YARD_DROP_STEP, YARD_REST_STEP, yardCost } from '../core/data';
import { hiddenSlotProject, missingList } from '../core/hirelings';
import { monumentCost_, monumentLock, monumentShown, TREASURY, treasuryCost, treasuryLevel, treasuryLock, innCost_, roadCost_, bountyProgress, bountyTask, roadLock, TAPROOM_PER_LEVEL, boardSlots, taproomIncome, projectLock, commissionUntil, refreshIndex, REFRESH_S, trophyLock, calendar, deliverLock, innLock, yardLevelLock, offlineLimit, secondsToRefresh } from '../core/town';

import { areaPlace } from '../core/explore';
import { forgeName, hasHeirloom, strongroomCap, strongroomCost, strongroomLock } from '../core/legacy';
import { hrs, ordered, btn, etaNote, handOrder, makingCrew, makeMissing, makingNow, withMake, costHtml, dur, fmt, priceHtml, section, tabGrid } from './helpers';
import { hasNew, nc, nt, townProjects } from './reveals';
import { state, ui } from './store';
import { renderResearch } from './tab-journal';
import { renderStar } from './tab-star';
import { METAL_TINT, itemGlyph, uiGlyph } from './icons';
import { matRow, medal } from './medal';
import { projectNudge } from '../core/nudges';
import { currentQuest } from '../core/journal';
import { outpostKey, projectKey, stillNeeded } from '../core/funding';
import { STAGES, projectNeed, underWay } from '../core/staged';
import { projectArt, stagedCard } from './tab-project';
/** Lining an outpost's tents with fell bear pelts: shown once you've had a pelt. */
function peltRow(o: (typeof OUTPOSTS)[number]): string {
  const lock = peltLock(state, o.area);
  if (lock === 'Needs fell bear pelts' || lock === 'Needs the outpost') return '';
  const lv = peltLevel(state, o.area);
  if (lv >= PELT_MAX) return `<div class="row done"><div><div class="name">${ic('bearPelt')} Pelt-lined tents (level ${lv})</div><div class="meta">The crew carries ${Math.round(PELT_STEP * lv * 100)}% more.</div></div><span class="good">Done</span></div>`;
  const c = peltCost(state, o.area);
  const ok = !lock && canAfford(state, c);
  return `<div class="row"><div><div class="name">${ic('bearPelt')} Line the tents with pelts${lv ? ` (level ${lv})` : ''}</div><div class="meta">Warm tents keep the crew working longer: each level, they carry ${Math.round(PELT_STEP * 100)}% more.</div>
    <div class="cost">${costHtml(c)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`pelts:${o.area}`)}</div>${withMake(btn(`pelts:${o.area}`, 'Upgrade', { disabled: !ok }), `pelts:${o.area}`, `the pelt-lined tents at the ${o.name}`, c, !!lock)}</div>`;
}

/**
 * A built outpost (2026-12-03 redesign): one card that folds. Folded, it shows the level, whether the crew is carrying,
 * how much is waiting and when it will all be home. Open, each waiting item gets a bar, then the crew, then the upgrades.
 */
function builtOutpost(o: (typeof OUTPOSTS)[number], crew: string): string {
  const op = state.outposts[o.area];
  const lv = outpostLevel(state, o.area);
  const w = outpostWaiting(state, o.area);
  const waiting = outpostStock(state, o.area);
  const stuck = waiting >= 1 && w.mins === null && !op.unpaid; // everything waiting is for a full store
  const [label, tone] = op.unpaid ? ['Stopped', 'bad'] : waiting < 1 ? ['Idle', 'idle'] : stuck ? ['Waiting', 'warn'] : ['Carrying', 'good'];
  const summary = waiting < 1 ? 'Nothing waiting'
    : `${fmt(waiting)} waiting · ${op.unpaid ? 'crew unpaid' : stuck ? 'stores full' : `home in ${hrs(w.mins! * 60)}`}`;
  // The header bar: time to clear against an hour (full at an hour or more); red while the crew is stopped.
  const pct = waiting < 1 ? 0 : op.unpaid || stuck ? 100 : Math.min(100, (w.mins! / 60) * 100);
  const id = `outpost-${o.area}`;
  const open = ui.open[id] ?? false;
  const head = `<button class="op-head" data-act="sect:${id}:${open ? 1 : 0}" aria-expanded="${open}">
    <span class="op-ic" aria-hidden="true">${gi('camp')}</span>
    <span class="op-main"><span class="name">${o.name} <span class="meta">· level ${lv}</span></span>
      <span class="meta">${summary}</span><span class="bar"><b class="${op.unpaid ? 'bad' : stuck ? 'warn' : ''}" style="width:${pct}%"></b></span></span>
    <span class="op-chip ${tone}">${label}</span><span class="op-caret" aria-hidden="true">▾</span></button>`;
  if (!open) return `<div class="op-card">${head}</div>`;
  const most = Math.max(1, ...w.items.map((x) => x.n));
  const items = w.items.map((x) => `<div class="op-item"><div><div class="op-item-top"><span>${ic(x.item)} ${itemName(x.item, 2)}</span><span class="meta">${fmt(x.n)}</span></div>
    <span class="bar"><b class="${x.full ? 'warn' : ''}" style="width:${(x.n / most) * 100}%"></b></span></div>
    <span class="meta${x.full ? ' warn' : ''}">${x.full ? 'Store full' : x.mins === null ? '' : hrs(x.mins * 60)}</span></div>`).join('');
  const ul = upgradeLock(state, o.area);
  const uc = outpostUpgradeCost(state, o.area);
  const canUp = !ul && state.crowns >= uc.crowns && canAfford(state, uc.items);
  const enlarge = ul === 'Top level'
    ? `<div class="row done"><div><div class="name">${gi('built')} ${o.name} <span class="meta">· level ${lv}</span></div></div><span class="good">Top level</span></div>`
    : `<div class="row"><div><div class="name">${gi('built')} Enlarge to level ${lv + 1}</div><div class="meta">The crew carries ${fmt(o.haulPerHour / 2)} more an hour, and the walk is a little shorter.</div>
      <div class="cost">${priceHtml(uc.crowns, uc.items)}</div>${ul ? `<div class="lock">${ul}</div>` : ''}${makingNow(`outpostup:${o.area}`)}</div>
      ${withMake(btn(`outpostup:${o.area}`, 'Upgrade', { disabled: !canUp }), `outpostup:${o.area}`, `${o.name} level ${lv + 1}`, uc.items, !!ul || state.crowns < uc.crowns)}</div>`;
  // Stat tiles like the Legacy page (2026-12-05): waiting, time to clear, and the crew's rate and wage.
  const home = op.unpaid ? '<b class="bad">Stopped</b>' : waiting < 1 ? '<b>—</b>' : stuck ? '<b class="warn">Stores full</b>' : `<b>${hrs(w.mins! * 60)}</b>`;
  const tiles = `<div class="op-stats">
      <div class="op-stat"><span class="lg-label">Waiting</span><b>${fmt(waiting)}</b><span class="meta">items</span></div>
      <div class="op-stat"><span class="lg-label">Home in</span>${home}<span class="meta">at this rate</span></div>
      <div class="op-stat"><span class="lg-label">Crew</span><b>${fmt(haulRate(state, o))}/h</b><span class="meta">${upkeepFor(state, o)} crowns a day</span></div></div>`;
  return `<div class="op-card open">${head}<div class="op-body">${tiles}
    <div class="op-sec">Waiting to be carried home</div>${items || '<div class="meta">Nothing waiting. Your trips ' + areaPlace(o.area) + ' end here.</div>'}
    ${op.unpaid ? '<div class="lock">The crew is unpaid and has stopped carrying, so your trips go all the way home. They start again the next morning you can pay them.</div>' : ''}
    <div class="meta op-crew">The crew is paid each morning. Unpaid, they stop carrying.</div>
    <div class="op-sec">Upgrades</div><div class="op-ups">${enlarge}${outpostBuildingRow(o)}${peltRow(o)}</div></div></div>`;
}

/** An outpost's own building: what it pays toward the crew, its extra, and the next level. */
export function outpostBuildingRow(o: (typeof OUTPOSTS)[number]): string {
  const b = o.building;
  const lv = buildingLevel(state, o.area);
  const lock = outpostBuildingLock(state, o.area);
  const c = buildingCost(state, o.area);
  const ok = !lock && state.crowns >= c.crowns && canAfford(state, c.items);
  const now = lv ? `Pays ${crewOffset(state, o)} of the crew's ${upkeepFor(state, o)} crowns a day.` : `Each level pays ${b.perLevel} crowns a day toward the crew (up to 80% of their wage).`;
  return `<div class="row"><div><div class="name">${gi('built')} ${b.name}${lv ? ` (level ${lv})` : ''}</div><div class="meta">${b.desc} ${now} ${b.extra}</div>
    ${lock === 'Top level' ? '' : `<div class="cost">${priceHtml(c.crowns, c.items)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`obuild:${o.area}`)}`}</div>
    ${lock === 'Top level' ? '<span class="good">Top level</span>' : withMake(btn(`obuild:${o.area}`, lv ? 'Upgrade' : 'Build', { disabled: !ok, primary: ok && !lv }), `obuild:${o.area}`, lv ? `${b.name} level ${lv + 1}` : `the ${b.name}`, c.items, !!lock || state.crowns < c.crowns)}</div>`;
}

export function renderCommissions(): string {
  const left = secondsToRefresh(state.time);
  const nextPhase = calendar(state.time + left).phase;
  // Ready orders first (2026-12-14), then the rest; within each, a special order, a bounty, a rush, then the others.
  const rank = (c: (typeof state.board.list)[number]) => (c.special ? 0 : c.bounty ? 1 : c.rush ? 2 : 3);
  const ready = (c: (typeof state.board.list)[number]) => !deliverLock(state, c);
  const ordered = [...state.board.list].sort((a, b) => Number(ready(b)) - Number(ready(a)) || rank(a) - rank(b));
  const traders = tradersOnDuty(state).length > 0;
  const list = ordered.length
    ? ordered.map((c) => {
      const lock = deliverLock(state, c);
      // Two lines: what's wanted, then how many you have and when it comes down; the pay sits in its own column
      // beside Deliver, so the board reads straight down.
      const n = have(state, c.item);
      // Real time left until it comes down, short ("25 min left"); the posting it ends at is in the tooltip.
      const end = (c.until ?? refreshIndex(state.time) + 1) * REFRESH_S;
      const left = `<span title="Up until ${c.rush ? 'evening' : commissionUntil(state, c)}">${hrs(Math.max(0, end - state.time))} left</span>`;
      if (c.bounty) { // A bounty: what to beat, how far you've got, and what it pays on top of the crowns
        const [done, need] = bountyProgress(state, c);
        return `<div class="row comm tagged"><div class="comm-main"><div class="name"><span class="nm">${gi('combat')} ${bountyTask(c)}</span></div>
          <div class="meta"><span class="badge">Bounty</span> <span class="${done >= need ? 'good' : ''}">${fmt(done)} of ${need}</span> · ${left}</div></div>
          <div class="comm-side"><span class="comm-pay stack"><span>${gi('crown')} ${fmt(c.reward)}</span><span class="meta" title="Also pays ${c.qty} ${ITEMS[c.item].name.toLowerCase()}">+${fmt(c.qty)} ${ic(c.item)}</span></span>${btn(`deliver:${c.id}`, 'Hand in', { disabled: !!lock, primary: !lock })}</div></div>`;
      }
      // Tags read the same on every order (2026-12-02): a small pill after the order's name; the second line is how far
      // along and the time left.
      const tag = c.rush ? '<span class="badge">Rush</span>' : c.special ? '<span class="badge">Special</span>' : '';
      // Crowns an hour (2026-12-14): the pay over the work that goes into the items from scratch (town.ts itemValueSeconds).
      const perHour = c.reward / Math.max(1 / 60, (itemValueSeconds(c.item) * c.qty) / 3600);
      const rate = `<span class="meta" title="About this many crowns an hour: the pay over the work that goes into ${c.qty} ${itemName(c.item, c.qty).toLowerCase()} from scratch">${fmt(perHour >= 100 ? Math.round(perHour / 10) * 10 : Math.round(perHour))}/h</span>`;
      const short = Math.max(0, Math.ceil(c.qty - n - 1e-9));
      // A trader hands an order in while you're away (town.ts runTraders): say so, so you don't make it twice.
      const trader = traders && !c.special && tradeFill(state).includes(tradeCat(c.item))
        ? '<div class="meta comm-note">A trader hands this in while you\'re away.</div>' : '';
      // Make (2026-12-14): gather and make what's short, hand it in, then back to your job (engine.ts startOrder).
      const making = state.order?.id === c.id;
      // Or a hireling you handed it to (2026-12-14): their name and a Stop in the row; Hand to… under it otherwise.
      const crew = makingCrew({ id: c.id });
      const canMake = short > 0 && !lock?.startsWith('Your purse');
      const ml = canMake ? makeLock(state, c) : 'no';
      const hand = canMake && !making && !crew ? handOrder(c.id) : '';
      const action = making ? btn('stop', 'Stop')
        : crew ? '' : short > 0 && !ml ? btn(`makeorder:${c.id}`, 'Make')
          : btn(`deliver:${c.id}`, 'Deliver', { disabled: !!lock, primary: !lock });
      const status = making ? `<span class="good">Making${etaNote('you')}</span>` : short > 0 ? `<span class="short" title="${short} short">${fmt(n)} of ${c.qty}</span>` : `<span class="good">${fmt(n)} of ${c.qty}</span>`;
      return `<div class="row comm${tag ? ' tagged' : ''}${making ? ' active' : ''}"><div class="comm-main"><div class="name"><span class="nm">${ic(c.item)} ${c.qty} ${shortItemName(c.item, c.qty).toLowerCase()}</span></div>
        <div class="meta">${tag ? `${tag} ` : ''}${status} · ${left}</div>${trader}${crew ? `<div class="make-missing">${crew}</div>` : ''}</div>
        <div class="comm-side"><span class="comm-pay stack"><span>${gi('crown')} ${fmt(c.reward)}</span>${rate}</span>${hand ? `<span class="comm-act">${action}${hand}</span>` : action}</div></div>`;
    }).join('')
    : '<p class="empty">The board is empty. New commissions are posted every morning and evening.</p>';
  // Your purse (2026-12-14): a full purse greys out every Deliver, so say why at the top.
  const cap = purseCap(state);
  const purse = state.crowns >= cap ? `<p class="lock">Your purse is full (${fmt(state.crowns)} of ${fmt(cap)}), so nothing can be handed in. Build up the Treasury on the Upgrades tab.</p>` : '';
  const nReady = ordered.filter(ready).length;
  const all = nReady >= 2 ? btn('deliverall', `Deliver all (${nReady})`, { primary: true }) : '';
  // One strip (2026-12-14 streamline): the next posting, slots and the day's net, with Deliver all beside it.
  return `<div class="rows"><div class="board-head">
      <span class="meta" title="New commissions at ${nextPhase.toLowerCase()}">New in <span data-refresh-left></span> · ${boardSlots(state)} slots${ledgerLine()}</span>${all}</div>
    ${purse}
    ${list}
    ${ledgerHtml()}</div>`;
}

/** The morning's net, in the board's top strip (2026-12-14); the full ledger is folded at the foot. */
function ledgerLine(): string {
  const net = ledgerNet();
  return net === null ? '' : ` · <span class="${net < 0 ? 'short' : 'good'}" title="Crowns in and out each morning, before commissions">${net < 0 ? '−' : '+'}${fmt(Math.abs(net))} a day</span>`;
}

/** The last morning's lines: the taproom, the market stall and town events in; wages, crews and the rite out. */
function ledgerLines(): [string, number][] {
  const l = state.ledger;
  if (!l || (!state.hirelings.length && !Object.keys(state.outposts ?? {}).length && !state.inn)) return [];
  const r = (x: number) => Math.round(x);
  return ([
    ['Taproom', r(l.taproom)], ['Orders filled by traders', r(l.traderOrders ?? 0)], ['Sold from full stores', r(l.overflow ?? 0)], ['Town events', r(l.other)],
    ['Hireling wages', -r(l.wages)], ['Outpost crews', -r(l.crews)], ['Rite', -r(l.rites ?? 0)],
  ] as [string, number][]).filter(([, v]) => v !== 0);
}
function ledgerNet(): number | null {
  const lines = ledgerLines();
  return lines.length ? lines.reduce((a, [, v]) => a + v, 0) : null;
}

/**
 * The ledger (2026-12-03): the last morning's crowns in and out before commissions. Folded at the foot of the board
 * since 2026-12-14, with its total in one line at the top.
 */
function ledgerHtml(): string {
  const lines = ledgerLines();
  if (!lines.length) return '';
  const net = ledgerNet()!;
  const sign = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;
  return section('ledger', "This morning's ledger", `<p class="hint">Crowns in and out each morning, before commissions.</p>
    <div class="row slim"><div>${lines.map(([k, v]) => `<div class="meta">${k}: <span class="${v < 0 ? 'short' : 'good'}">${sign(v)}</span></div>`).join('')}
    <div class="name">Each day: <span class="${net < 0 ? 'short' : 'good'}">${sign(net)} crowns</span></div></div></div>`, false);
}
/** The Inn tab: the Inn's next level (and the Strongroom, added by renderTownPage). */
export const renderInn = (): string => `<div class="section-label">Inn</div>${innCostView()}${treasuryRow()}`;

/** The Treasury (2026-12-06): how many crowns the purse holds, and the next level. */
/** Town monuments (2026-12-15): a repeatable build that takes old bars, planks and bricks. */
function monumentRow(): string {
  if (!monumentShown(state)) return '';
  const n = state.monuments ?? 0;
  const lock = monumentLock(state);
  const done = lock === 'All built';
  const pct = (k: number) => `${(monumentBonus(k) * 100).toFixed(1)}%`;
  const now = n ? `With ${n} built: work ${pct(n)} faster, ${pct(n)} more XP, commissions pay ${pct(n)} more.` : '';
  if (done) return `<div class="section-label">Monuments</div><div class="row"><div><div class="name">${gi('project')} Town monuments</div><div class="meta">${now}</div></div><span class="good">All built</span></div>`;
  const cost = monumentCost_(state);
  const name = `${monumentMetal(n).name} monument`;
  return `<div class="section-label">Monuments</div><div class="row${nc('monument')}"><div><div class="name">${gi('project')} ${name} <span class="meta">· ${n % MONUMENT.perMetal + 1} of ${MONUMENT.perMetal}</span>${nt('monument')}</div>
    <div class="meta">Each one: all work ${pct(1)} faster, ${pct(1)} more XP in every skill, and commissions pay ${pct(1)} more.</div>${now ? `<div class="meta">${now}</div>` : ''}
    <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('monument')}</div>
    ${withMake(btn('monument', 'Build', { disabled: !!lock || !canAfford(state, cost) }), 'monument', `the ${name}`, cost, !!lock)}</div>`;
}

function treasuryRow(): string {
  if (!state.trials.includes(TREASURY.trial)) return '';
  const n = treasuryLevel(state);
  const lock = treasuryLock(state);
  const cost = treasuryCost(state);
  const next = Math.floor(purseCap(state) * PURSE_STEP);
  return `<div class="section-label">Treasury</div><div class="row${nc('treasury')}"><div><div class="name">${gi('crown')} Treasury${n ? ` <span class="meta">· level ${n}</span>` : ''}${nt('treasury')}</div>
    <div class="meta">Your purse holds ${fmt(purseCap(state))} crowns → ${fmt(next)}. Crowns past it are lost.</div>
    <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('treasury')}</div>
    ${withMake(btn('treasury', n ? 'Upgrade' : 'Build', { disabled: !!lock || !canAfford(state, cost) }), 'treasury', `Treasury level ${n + 1}`, cost, !!lock)}</div>`;
}

export function innCostView(): string {
  const n = state.inn;
  const cost = innCost_(state);
  const lock = innLock(state);
  const ok = !lock && canAfford(state, cost.items) && state.crowns >= cost.crowns;
  const slotGain = INN_SLOT_LEVELS.includes(n + 1) ? '+1 commission slot, ' : '';
  if (lock === 'Top level') return `<div class="row"><div><div class="name">Inn <span class="meta">· level ${n} · top level</span></div>
    <div class="meta">Taproom: ${taproomIncome(state)} crowns a day · time away ${dur(offlineLimit(state))}</div></div></div>`;
  return `<div class="row"><div><div class="name">${n === 0 ? 'Build the Inn' : `Inn <span class="meta">· level ${n}</span>`}</div>
    <div class="meta">Taproom: ${taproomIncome(state)} crowns a day${n ? '' : ' once built'} · next level: ${slotGain}+20 min time away (now ${dur(offlineLimit(state))}), +${TAPROOM_PER_LEVEL} crowns a day</div>
    <div class="cost">${priceHtml(cost.crowns, cost.items)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('inn')}</div>
    ${withMake(btn('inn', n === 0 ? 'Build' : 'Upgrade', { disabled: !ok, primary: ok }), 'inn', n ? `Inn level ${n + 1}` : 'the Inn', cost.items, !!lock || state.crowns < cost.crowns)}</div>`;
}

/** A build's price (paid all at once since 2026-12-06), red where you're short. Anything waived for an older save counts as paid. */
const fundedCost = (key: string, crowns: number, items: Cost): string => { const n = stillNeeded(state, key, crowns, items); return priceHtml(n.crowns, n.items); };
/** Everything in hand: the build only waits on its lock. */
const funded = (key: string, crowns: number, items: Cost): boolean => { const n = stillNeeded(state, key, crowns, items); return state.crowns >= n.crowns && canAfford(state, n.items); };
/** Ready to build now: a gold trim on the row (style.css .row.ready). */
const readyClass = (key: string, crowns: number, items: Cost, lock: string | null): string => (!lock && funded(key, crowns, items) ? ' ready' : '');
/** "Make what's missing" for a project or outpost (2026-12-14): only once the crowns are there and nothing else is in the way. */
const makeFor = (key: string, crowns: number, items: Cost, lock: string | null, act: string, label: string): string => {
  const n = stillNeeded(state, key, crowns, items);
  return makeMissing(act, label, n.items, !!lock || state.crowns < n.crowns);
};
/** One Build button. */
const fundButtons = (key: string, crowns: number, items: Cost, lock: string | null, buildAct: string): string =>
  btn(buildAct, 'Build', { disabled: !!lock || !funded(key, crowns, items), primary: !lock && funded(key, crowns, items) });

/** A project's picture: the place it opens for the ones that end an age, what it's for on the rest. In the metal of its age. */
const AGE_PIC: Partial<Record<ProjectId, string>> = { smithy: 'metal-bar', blastFurnace: 'coal-pile', bridge: 'stone-path', ferry: 'double-fish', highPass: 'treasure-map', ashRoad: 'crystal-growth', gorgeBridge: 'stone-path', oldWay: 'rune-stone', oldForge: 'candle-flame' };
const TOWN_PIC: Partial<Record<ProjectId, string>> = { foreman: 'scroll-unfurled', yard: 'crossed-swords', workshop: 'cog', trophyHall: 'trophy', marketHall: 'crown', bunkhouse: 'camping-tent', bunkhouse2: 'camping-tent', bunkhouse3: 'camping-tent' };
const projectGlyph = (p: (typeof PROJECTS)[number]): [string, string] => [AGE_PIC[p.id] ?? TOWN_PIC[p.id] ?? 'crane', AGE_PIC[p.id] ? METAL_TINT[METALS[Math.min(METALS.length - 1, state.trials.length)].id] : '#e0a43a'];

export function renderTown(): { projects: string; outposts: string; strong: string; yard: string; roads: string } {
  const shownProjects = townProjects();
  const builtRows = shownProjects.filter((p) => state.projects.includes(p.id))
    .map((p) => `<div class="row done"><div><div class="name">${gi('built')} ${p.name}</div><div class="meta">${p.desc}</div></div>${STAGES[p.id] ? btn(`seeproj:${p.id}`, ui.seeProject === p.id ? 'Hide' : 'See it') : '<span class="good">Built</span>'}${STAGES[p.id] && ui.seeProject === p.id ? projectArt(p.id, `${p.name}, finished`) : ''}</div>`).join('');
  // The project that opens the next age gets the big badge (2026-12-15): a ring piece for each thing it takes, filling
  // with molten metal as you gather them. The rest are rows with a small one.
  const gate = currentQuest(state)?.steps.find((x) => x.gate)?.need;
  const age = gate?.kind === 'project' ? PROJECTS.find((x) => x.id === gate.id) : undefined;
  const projects = shownProjects.filter((p) => !state.projects.includes(p.id)).sort((a, b) => Number(b.id === age?.id) - Number(a.id === age?.id)).map((p) => {
    const lock = projectLock(state, p.id);
    const key = projectKey(p.id);
    const need = projectNeed(state, p);
    const items = ordered(need.items);
    const segs = [...(need.crowns ? [state.crowns / need.crowns] : []), ...items.map(([k, v]) => have(state, k) / v)].map((x) => Math.min(1, x));
    const ready = segs.length ? segs.reduce((a, b) => a + b, 0) / segs.length : 1;
    const extra = `${age?.id === p.id && projectNudge(state) ? `<div class="meta nudge-line">${projectNudge(state)}</div>` : ''}${makeMissing(`project:${p.id}`, projectThing(p), need.items, !!lock || state.crowns < need.crowns)}`;
    if (STAGES[p.id]) return stagedCard(p, `${p.name}${nt(`proj:${p.id}`)}`, lock, `${nc(`proj:${p.id}`)}${!lock && !underWay(state, p.id) && state.crowns >= need.crowns && canAfford(state, need.items) ? ' ready' : ''}`, extra);
    const foot = `${lock ? `<div class="lock">${lock}</div>` : ''}${age?.id === p.id && projectNudge(state) ? `<div class="meta nudge-line">${projectNudge(state)}</div>` : ''}${makeFor(key, p.crowns, p.items, lock, `project:${p.id}`, projectThing(p))}`;
    const cls = `${nc(`proj:${p.id}`)}${readyClass(key, p.crowns, p.items, lock)}`;
    const look = projectGlyph(p);
    if (p.id !== age?.id) return `<div class="row md-line small${cls}">${medal(look, { segs })}<div><div class="name">${p.name}${nt(`proj:${p.id}`)}</div><div class="meta">${p.desc}</div>
      <div class="cost">${fundedCost(key, p.crowns, p.items)}</div>${foot}</div>${fundButtons(key, p.crowns, p.items, lock, `project:${p.id}`)}</div>`;
    return `<div class="row age-proj${cls}"><div><div class="board-head"><div class="name">${p.name}${nt(`proj:${p.id}`)}</div><span class="meta">${Math.floor(ready * 100)}% ready</span></div><div class="meta">${p.desc}</div>
      <div class="md-big">${medal(look, { segs, fill: ready })}</div>${items.map(([k, v]) => matRow(itemGlyph(k), itemName(k, 2), have(state, k), v)).join('')}${need.crowns ? matRow(uiGlyph('crown'), 'Crowns', state.crowns, need.crowns) : ''}
      ${foot}<div class="mw-go">${fundButtons(key, p.crowns, p.items, lock, `project:${p.id}`)}</div></div></div>`;
  }).join('');
  // The bunkhouse the next hireling needs, still hidden (2026-12-03): a placeholder that says what to make first.
  const hidden = hiddenSlotProject(state);
  const hp = hidden && PROJECTS.find((x) => x.id === hidden.id)!;
  const placeholder = hidden && hp ? `<div class="row slim unknown"><div><div class="name">${gi('project')} ${hp.name}</div><div class="meta">${hp.desc}</div>
    <div class="lock">You could house more hands here with some ${missingList(state, hidden.missing)}.</div></div></div>` : '';
  // Training yard levels (2026-12-03): a row of their own once the yard is built.
  const yl = state.yardLevel ?? 0;
  const ylock = yardLevelLock(state);
  const pct = (k: number, step: number) => `${Math.round(step * k * 100)}%`;
  const yardRow = state.projects.includes('yard') ? (ylock === 'Top level'
    ? `<div class="row"><div><div class="name">${gi('project')} Training yard <span class="meta">· level ${yl} · top level</span></div><div class="meta">Fight drops ${pct(yl, YARD_DROP_STEP)} more often, resting ${pct(yl, YARD_REST_STEP)} faster</div></div><span class="good">Done</span></div>`
    : (() => {
      const c = yardCost(yl);
      return `<div class="row"><div><div class="name">${gi('project')} Training yard <span class="meta">· level ${yl}</span></div>
        <div class="meta">Fight drops ${pct(yl, YARD_DROP_STEP)} → ${pct(yl + 1, YARD_DROP_STEP)} more often, resting ${pct(yl, YARD_REST_STEP)} → ${pct(yl + 1, YARD_REST_STEP)} faster</div>
        <div class="cost">${costHtml(c.items)}</div>${ylock ? `<div class="lock">${ylock}</div>` : ''}${makingNow('yardup')}</div>
        ${withMake(btn('yardup', 'Upgrade', { disabled: !!ylock || !canAfford(state, c.items) }), 'yardup', `Training yard level ${yl + 1}`, c.items, !!ylock)}</div>`;
    })()) : '';
  // A statue in the square (an heirloom): it remembers every retirement.
  const L = state.legacy;
  const statue = hasHeirloom(state, 'statue')
    ? `<div class="row done"><div><div class="name">${gi('trophy')} Your statue in the square</div><div class="meta">${forgeName(state) ? `${forgeName(state)}: ` : ''}${L.retirements} retirement${L.retirements === 1 ? '' : 's'} and ${fmt(L.earned)} Legacy earned, cut into the plinth. Someone keeps fresh flowers at its feet.</div></div></div>` : '';
  const trophies = statue; // the Trophy hall has its own Journal tab (renderTrophyHall)
  const rl = roadLock(state);
  const rc = roadCost_(state);
  const roads = state.trials.includes('titanium') || state.roads > 0
    ? `<div class="section-label">Roads</div><div class="row"><div><div class="name">${gi('road')} Roads <span class="meta">· level ${state.roads}</span></div>
      <div class="meta">Paved roads make every trip shorter, for you and your crew: ${Math.round((1 - roadMult(state)) * 100)}% now, each level 1% of what's left.</div>${rl === 'Top level' ? '' : `<div class="cost">${priceHtml(rc.crowns, rc.items)}</div>`}${rl && rl !== 'Top level' ? `<div class="lock">${rl}</div>` : ''}${makingNow('road')}</div>
      ${rl === 'Top level' ? '<span class="good">Top level</span>' : withMake(btn('road', 'Upgrade', { disabled: !!rl || state.crowns < rc.crowns || !canAfford(state, rc.items) }), 'road', `roads level ${state.roads + 1}`, rc.items, !!rl || state.crowns < rc.crowns)}</div>` : '';
  const outposts = OUTPOSTS.filter((o) => outpostVisible(state, o)).map((o) => {
    const op = state.outposts[o.area];
    const crew = `A crew carries about ${fmt(haulRate(state, o))} items an hour home for ${upkeepFor(state, o)} crowns a day, paid each morning.`;
    if (op) return builtOutpost(o, crew);
    const lock = outpostLock(state, o.area);
    const key = outpostKey(o.area);
    return `<div class="row${readyClass(key, o.crowns, o.items, lock)}"><div><div class="name">${gi('camp')} ${o.name}</div><div class="meta">${o.desc} Your trips ${areaPlace(o.area)} would end here instead of at home. ${crew}</div>
      <div class="cost">${fundedCost(key, o.crowns, o.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}${makeFor(key, o.crowns, o.items, lock, `outpost:${o.area}`, `the ${o.name}`)}</div>${fundButtons(key, o.crowns, o.items, lock, `outpost:${o.area}`)}</div>`;
  }).join('');
  const outpostHtml = outposts ? `<div class="section-label">Outposts</div>${outposts}` : '';
  const sl = strongroomLock(state);
  const sc = strongroomCost(state.strongroom, state);
  const strong = hasHeirloom(state, 'strongroom')
    ? `<div class="section-label">Strongroom</div><div class="row"><div><div class="name">${gi('strongroom')} Strongroom${state.strongroom ? ` (level ${state.strongroom}, holds ${fmt(strongroomCap(state.strongroom))})` : ''}</div>
      <div class="meta">When you retire, it keeps bars and parts first, then raw items, most valuable first. No gear, tools or crowns.</div>${sl === 'Top level' ? '' : `<div class="cost">${priceHtml(sc.crowns, sc.items)}</div>`}${sl && sl !== 'Top level' ? `<div class="lock">${sl}</div>` : ''}${makingNow('strongroom')}</div>
      ${sl === 'Top level' ? '<span class="good">Top level</span>' : withMake(btn('strongroom', state.strongroom ? 'Upgrade' : 'Build', { disabled: !!sl || state.crowns < sc.crowns || !canAfford(state, sc.items) }), 'strongroom', 'the Strongroom', sc.items, !!sl || state.crowns < sc.crowns)}</div>` : '';
  return {
    projects: `<p class="hint">Town projects are one-time builds paid in crowns and materials.</p>
    ${projects || placeholder ? projects + placeholder : '<p class="hint">Nothing the town needs from you yet. Keep gathering and making things.</p>'}${trophies}${builtRows ? section('built-projects', `Completed (${state.projects.length})`, builtRows, false) : ''}`,
    outposts: outpostHtml, strong, yard: yardRow, roads, // built town things you upgrade sit on the Inn tab (2026-12-03)
  };
}

/**
 * The Town page (tabs since 2026-12-02): Board (commissions and the market stall), Projects (town projects, area builds,
 * roads, the statue), Outposts, Research (moved here from the Journal) and Inn (the Inn and the Strongroom). A tab
 * shows once it has something in it; a dot marks one with something new.
 */
export function renderTownPage(): string {
  const parts = renderTown();
  const research = renderResearch();
  const pages: [string, string, string][] = [
    ['board', 'Board', renderCommissions()],
    ['projects', 'Projects', `<div class="rows">${parts.projects}</div>`],
    ['star', 'Masterwork', renderStar()], // hidden until you find it
    ['outposts', 'Outposts', parts.outposts ? `<div class="rows">${parts.outposts}</div>` : ''],
    ['research', 'Research', research ? `<div class="rows">${research}</div>` : ''],
    // 'Upgrades' (2026-12-06; was 'Inn'): every built town thing you level, the Inn among them.
    ['inn', 'Upgrades', `<div class="rows">${renderInn()}${monumentRow()}${parts.yard}${parts.roads}${parts.strong}</div>`],
  ];
  const shown = pages.filter(([, , html]) => html.trim());
  const cur = shown.some(([id]) => id === ui.townTab) ? ui.townTab : 'board';
  const dot = (id: string) => id === 'board' ? state.board.list.some((c) => !deliverLock(state, c)) || hasNew((v) => v === 'town:board') : hasNew((v) => v === `town:${id}`);
  return tabGrid(shown.map(([id, label]) => ({ id, label, act: `ttab:${id}`, on: id === cur, dot: id !== cur && dot(id) }))) + (shown.find(([id]) => id === cur)?.[2] ?? '');
}

/**
 * The Trophy hall (its own Journal tab since 2026-12-01): a badge for every metal you can work (2026-12-15), one ring
 * piece for each part of the set you've forged. Put on display, the set is a struck medal.
 */
export function renderTrophyHall(): string {
  const piece = (m: (typeof METALS)[number]) => GEAR_PIECES.map((p) => (state.trophies.includes(m.id) || state.made.includes(gearItem(m.id, p.slot)) || have(state, gearItem(m.id, p.slot)) >= 1 ? 1 : 0));
  const open = (i: number) => i === 0 || state.trials.includes(METALS[i - 1].id) || state.trophies.includes(METALS[i].id);
  const cells = METALS.map((m, i) => {
    const up = state.trophies.includes(m.id), off = !open(i);
    const n = piece(m).reduce((a: number, b) => a + b, 0);
    const label = off ? '???' : m.name;
    return `<div class="md-cell" style="cursor:default" title="${off ? 'Not found yet' : up ? `${m.name} set, on display` : `${m.name} set: ${n} of ${GEAR_PIECES.length} pieces forged`}">${medal(['breastplate', METAL_TINT[m.id]], { segs: off ? [0, 0, 0, 0] : piece(m), done: up, off })}
      <span class="md-name">${label}</span><small class="${up ? '' : 'meta'}">${off ? '' : up ? 'On display' : `${n} of ${GEAR_PIECES.length}`}</small></div>`;
  }).join('');
  const rows = METALS.filter((m) => !state.trophies.includes(m.id) && trialProgress(state, m.id) === GEAR_PIECES.length).map((m) => {
    const lock = trophyLock(state, m.id);
    return `<div class="row md-line">${medal(['breastplate', METAL_TINT[m.id]], { segs: [1, 1, 1, 1] })}<div><div class="name">${m.name} set</div><div class="meta">${fmt(TROPHY_CROWNS)} crowns and one of each ${m.name} piece</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`trophy:${m.id}`, 'Display', { disabled: !!lock, primary: !lock })}</div>`;
  }).join('');
  return `<div class="board-head"><span>${gi('trophy')} ${state.trophies.length} set${state.trophies.length === 1 ? '' : 's'} on display</span></div>
    <div class="md-grid" style="--n:4">${cells}</div>${rows || '<p class="hint">Forge all four pieces of one metal, and the set can go on display here.</p>'}`;
}
