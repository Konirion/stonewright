// The Town tab: commissions, the Inn, town projects, outposts and roads.
import { ic, gi } from './icons';
import { OUTPOSTS, OUTPOST_MAX, outpostWaiting, PELT_MAX, PELT_STEP, buildingCost, buildingLevel, buildingLock as outpostBuildingLock, crewOffset, haulRate, outpostLevel, outpostLock, outpostStock, outpostUpgradeCost, outpostVisible, peltCost, peltLevel, peltLock, upgradeLock, upkeepFor } from '../core/outposts';
import { type Cost, itemName, roadCost, INN_SLOT_LEVELS, ITEMS, shortItemName, TROPHY_CROWNS, innCost, METALS } from '../core/data';
import { canAfford, have, trialProgress } from '../core/engine';
import { GEAR_PIECES, PROJECTS, YARD_DROP_STEP, YARD_REST_STEP, yardCost } from '../core/data';
import { hiddenSlotProject, missingList } from '../core/hirelings';
import { bountyProgress, bountyTask, roadLock, TAPROOM_PER_LEVEL, boardSlots, taproomIncome, projectLock, commissionUntil, refreshIndex, REFRESH_S, trophyLock, calendar, deliverLock, innLock, yardLevelLock, offlineLimit, secondsToRefresh } from '../core/town';

import { areaPlace } from '../core/explore';
import { forgeName, hasHeirloom, strongroomCap, strongroomCost, strongroomLock } from '../core/legacy';
import { hrs, btn, costHtml, dur, fmt, ordered, section, tabGrid } from './helpers';
import { hasNew, nc, nt, townProjects } from './reveals';
import { state, ui } from './store';
import { renderResearch } from './tab-journal';
import { currentProject, projectNudge } from '../core/nudges';
import { canPutIn, fundOf, outpostKey, projectKey, stillNeeded } from '../core/funding';
/** Lining an outpost's tents with fell bear pelts: shown once you've had a pelt. */
function peltRow(o: (typeof OUTPOSTS)[number]): string {
  const lock = peltLock(state, o.area);
  if (lock === 'Needs fell bear pelts' || lock === 'Build the outpost first') return '';
  const lv = peltLevel(state, o.area);
  if (lv >= PELT_MAX) return `<div class="row done"><div><div class="name">${ic('bearPelt')} Pelt-lined tents (level ${lv})</div><div class="meta">The crew carries ${Math.round(PELT_STEP * lv * 100)}% more.</div></div><span class="good">Done</span></div>`;
  const c = peltCost(state, o.area);
  const ok = !lock && canAfford(state, c);
  return `<div class="row"><div><div class="name">${ic('bearPelt')} Line the tents with pelts${lv ? ` (level ${lv})` : ''}</div><div class="meta">Warm tents keep the crew working longer: each level, they carry ${Math.round(PELT_STEP * 100)}% more.</div>
    <div class="cost">${costHtml(c)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`pelts:${o.area}`, 'Line', { disabled: !ok })}</div>`;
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
  const pips = Array.from({ length: OUTPOST_MAX }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
  const id = `outpost-${o.area}`;
  const open = ui.open[id] ?? false;
  const head = `<button class="op-head" data-act="sect:${id}:${open ? 1 : 0}" aria-expanded="${open}">
    <span class="op-ic" aria-hidden="true">${gi('camp')}</span>
    <span class="op-main"><span class="name">${o.name}<span class="pips" aria-label="Level ${lv} of ${OUTPOST_MAX}">${pips}</span></span>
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
  const enlarge = ul === 'As big as it gets'
    ? `<div class="row done"><div><div class="name">${gi('built')} ${o.name} (level ${lv})</div><div class="meta">As big as it gets.</div></div><span class="good">Done</span></div>`
    : `<div class="row"><div><div class="name">${gi('built')} Enlarge to level ${lv + 1}</div><div class="meta">The crew carries ${fmt(o.haulPerHour / 2)} more an hour, and the walk is a little shorter.</div>
      <div class="cost"><span class="${state.crowns < uc.crowns ? 'short' : ''}">${fmt(uc.crowns)} crowns</span>, ${costHtml(uc.items)}</div>${ul ? `<div class="lock">${ul}</div>` : ''}</div>
      ${btn(`outpostup:${o.area}`, 'Enlarge', { disabled: !canUp })}</div>`;
  // Stat tiles like the Legacy page (2026-12-05): waiting, time to clear, and the crew's rate and wage.
  const home = op.unpaid ? '<b class="bad">Stopped</b>' : waiting < 1 ? '<b>—</b>' : stuck ? '<b class="warn">Stores full</b>' : `<b>${hrs(w.mins! * 60)}</b>`;
  const tiles = `<div class="op-stats">
      <div class="op-stat"><span class="lg-label">Waiting</span><b>${fmt(waiting)}</b><span class="meta">items</span></div>
      <div class="op-stat"><span class="lg-label">Home in</span>${home}<span class="meta">at this rate</span></div>
      <div class="op-stat"><span class="lg-label">Crew</span><b>${fmt(haulRate(state, o))}/h</b><span class="meta">${upkeepFor(state, o)} crowns a day</span></div></div>`;
  return `<div class="op-card open">${head}<div class="op-body">${tiles}
    <div class="op-sec">Waiting to be carried home</div>${items || '<div class="meta">Nothing waiting. Your trips ' + areaPlace(o.area) + ' end here.</div>'}
    ${op.unpaid ? '<div class="lock">The crew is unpaid and has stopped carrying. They start again the next morning you can pay them.</div>' : ''}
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
    ${lock === 'As big as it gets' ? '' : `<div class="cost"><span class="${state.crowns < c.crowns ? 'short' : ''}">${fmt(c.crowns)} crowns</span>, ${costHtml(c.items)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}`}</div>
    ${lock === 'As big as it gets' ? '<span class="good">Done</span>' : btn(`obuild:${o.area}`, lv ? 'Enlarge' : 'Build', { disabled: !ok, primary: ok && !lv })}</div>`;
}

export function renderCommissions(): string {
  const left = secondsToRefresh(state.time);
  const nextPhase = calendar(state.time + left).phase;
  // Tagged orders always at the top (2026-12-02): a special order first, then a bounty, then a rush, then the rest.
  const rank = (c: (typeof state.board.list)[number]) => (c.special ? 0 : c.bounty ? 1 : c.rush ? 2 : 3);
  const ordered = [...state.board.list].sort((a, b) => rank(a) - rank(b));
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
        return `<div class="row comm tagged"><div class="comm-main"><div class="name"><span class="nm">${gi('combat')} ${bountyTask(c)}</span><span class="badge">Bounty</span></div>
          <div class="meta"><span class="${done >= need ? 'good' : ''}">${fmt(done)} of ${need}</span> · ${left}</div></div>
          <div class="comm-side"><span class="comm-pay stack"><span>${gi('crown')} ${fmt(c.reward)}</span><span class="meta" title="Also pays ${c.qty} ${ITEMS[c.item].name.toLowerCase()}">+${fmt(c.qty)} ${ic(c.item)}</span></span>${btn(`deliver:${c.id}`, 'Hand in', { disabled: !!lock, primary: !lock })}</div></div>`;
      }
      // Tags read the same on every order (2026-12-02): a small pill after the order's name; the second line is how far
      // along and the time left.
      const tag = c.rush ? '<span class="badge">Rush</span>' : c.special ? '<span class="badge">Special</span>' : '';
      return `<div class="row comm${tag ? ' tagged' : ''}"><div class="comm-main"><div class="name"><span class="nm">${ic(c.item)} ${c.qty} ${shortItemName(c.item, c.qty).toLowerCase()}</span>${tag}</div>
        <div class="meta"><span class="${n >= c.qty ? 'good' : ''}">${fmt(n)} of ${c.qty}</span> · ${left}</div></div>
        <div class="comm-side"><span class="comm-pay">${gi('crown')} ${fmt(c.reward)}</span>${btn(`deliver:${c.id}`, 'Deliver', { disabled: !!lock, primary: !lock })}</div></div>`;
    }).join('')
    : '<p class="empty">The board is empty. New commissions are posted every morning and evening.</p>';
  return `<div class="rows"><div class="board-head">
      <span class="meta">New commissions at ${nextPhase.toLowerCase()}, in <span data-refresh-left></span> · ${boardSlots(state)} slots</span></div>
    ${list}
    ${ledgerHtml()}</div>`;
}

/**
 * The ledger (2026-12-03): the last morning's crowns in and out before commissions: the taproom, the market stall and
 * town events in; hireling wages and outpost crews out. Only lines with something in them show.
 */
function ledgerHtml(): string {
  const l = state.ledger;
  if (!l || (!state.hirelings.length && !Object.keys(state.outposts ?? {}).length && !state.inn)) return '';
  const r = (x: number) => Math.round(x);
  const lines: [string, number][] = ([
    ['Taproom', r(l.taproom)], ['Orders filled by traders', r(l.traderOrders ?? 0)], ['Sold from full stores', r(l.overflow ?? 0)], ['Town events', r(l.other)],
    ['Hireling wages', -r(l.wages)], ['Outpost crews', -r(l.crews)],
  ] as [string, number][]).filter(([, v]) => v !== 0);
  if (!lines.length) return '';
  const net = lines.reduce((a, [, v]) => a + v, 0);
  const sign = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))}`;
  return `<div class="section-label">This morning's ledger</div><p class="hint">Crowns in and out each morning, before commissions.</p>
    <div class="row slim"><div>${lines.map(([k, v]) => `<div class="meta">${k}: <span class="${v < 0 ? 'short' : 'good'}">${sign(v)}</span></div>`).join('')}
    <div class="name">Each day: <span class="${net < 0 ? 'short' : 'good'}">${sign(net)} crowns</span></div></div></div>`;
}
/** The Inn tab: the Inn's next level (and the Strongroom, added by renderTownPage). */
export const renderInn = (): string => `<div class="section-label">Inn</div>${innCostView()}`;

export function innCostView(): string {
  const n = state.inn;
  const cost = innCost(n);
  const lock = innLock(state);
  const ok = !lock && canAfford(state, cost.items) && state.crowns >= cost.crowns;
  const crowns = cost.crowns ? `, <span class="${state.crowns < cost.crowns ? 'short' : ''}">${fmt(cost.crowns)} crowns</span>` : '';
  const slotGain = INN_SLOT_LEVELS.includes(n + 1) ? '+1 commission slot, ' : '';
  if (lock === 'As big as it gets') return `<div class="row"><div><div class="name">Inn · level ${n}, the top</div>
    <div class="meta">Taproom: ${taproomIncome(state)} crowns a day · time away ${dur(offlineLimit(state))}</div></div></div>`;
  return `<div class="row"><div><div class="name">${n === 0 ? 'Build the Inn' : `Inn · level ${n}`}</div>
    <div class="meta">Taproom: ${taproomIncome(state)} crowns a day${n ? '' : ' once built'} · next level: ${slotGain}+20 min time away (now ${dur(offlineLimit(state))}), +${TAPROOM_PER_LEVEL} crowns a day</div>
    <div class="cost">${costHtml(cost.items)}${crowns}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${btn('inn', n === 0 ? 'Build' : 'Upgrade', { disabled: !ok, primary: ok })}</div>`;
}

/**
 * A build's cost with what's been put in (funding.ts): "40/60 planks" once some is in, red where you can't cover the
 * rest yet. Then the Put in and Build buttons.
 */
function fundedCost(key: string, crowns: number, items: Cost): string {
  const f = fundOf(state, key);
  // Anything fully put in drops off the line; what's partly in shows how far it's got.
  const part = (label: string, total: number, inn: number, haveNow: number, decimals = 0) =>
    inn + 1e-9 >= total ? '' : `<span class="${haveNow + 1e-9 < total - inn ? 'short' : ''}">${inn > 1e-9 ? `${fmt(inn, decimals)}/` : ''}${fmt(total, decimals)} ${label}</span>`;
  const c = crowns ? part('crowns', crowns, f.crowns, state.crowns) : '';
  const its = ordered(items).map(([k, v]) => part(itemName(k, v), v, f.items[k] ?? 0, have(state, k), Number.isInteger(v) ? 0 : 2));
  return [c, ...its].filter(Boolean).join(', ') || '<span class="good">Everything is in</span>';
}
/** Everything's been put in: the build only waits on its lock (a level, the age before). */
const funded = (key: string, crowns: number, items: Cost): boolean => {
  const need = stillNeeded(state, key, crowns, items);
  return need.crowns <= 0 && !Object.keys(need.items).length;
};
/** Ready to build now: a gold trim on the row (style.css .row.ready). */
const readyClass = (key: string, crowns: number, items: Cost, lock: string | null): string => (!lock && funded(key, crowns, items) ? ' ready' : '');
/** One button: Put in until everything's in, then Build. */
function fundButtons(key: string, crowns: number, items: Cost, lock: string | null, buildAct: string): string {
  if (!funded(key, crowns, items)) {
    const put = canPutIn(state, key, crowns, items);
    return btn(`fund:${key}`, 'Put in', { disabled: put.crowns <= 0 && !Object.keys(put.items).length });
  }
  return btn(buildAct, 'Build', { disabled: !!lock, primary: !lock });
}

export function renderTown(): { projects: string; outposts: string; strong: string; yard: string; roads: string } {
  const shownProjects = townProjects();
  const builtRows = shownProjects.filter((p) => state.projects.includes(p.id))
    .map((p) => `<div class="row done"><div><div class="name">${gi('built')} ${p.name}</div><div class="meta">${p.desc}</div></div><span class="good">Built</span></div>`).join('');
  const projects = shownProjects.filter((p) => !state.projects.includes(p.id)).map((p) => {
    const lock = projectLock(state, p.id);
    const key = projectKey(p.id);
    return `<div class="row${nc(`proj:${p.id}`)}${readyClass(key, p.crowns, p.items, lock)}"><div><div class="name">${gi('project')} ${p.name}${nt(`proj:${p.id}`)}</div><div class="meta">${p.desc}</div>
      <div class="cost">${fundedCost(key, p.crowns, p.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}${currentProject(state)?.id === p.id && projectNudge(state) ? `<div class="meta nudge-line">${projectNudge(state)}</div>` : ''}</div>${fundButtons(key, p.crowns, p.items, lock, `project:${p.id}`)}</div>`;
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
  const yardRow = state.projects.includes('yard') ? (ylock === 'As good as it gets'
    ? `<div class="row"><div><div class="name">${gi('project')} Training yard <span class="meta">· level ${yl}, the top</span></div><div class="meta">Fight drops ${pct(yl, YARD_DROP_STEP)} more often, resting ${pct(yl, YARD_REST_STEP)} faster</div></div><span class="good">Done</span></div>`
    : (() => {
      const c = yardCost(yl);
      return `<div class="row"><div><div class="name">${gi('project')} Training yard <span class="meta">· level ${yl}</span></div>
        <div class="meta">Fight drops ${pct(yl, YARD_DROP_STEP)} → ${pct(yl + 1, YARD_DROP_STEP)} more often, resting ${pct(yl, YARD_REST_STEP)} → ${pct(yl + 1, YARD_REST_STEP)} faster</div>
        <div class="cost">${costHtml(c.items)}</div>${ylock ? `<div class="lock">${ylock}</div>` : ''}</div>
        ${btn('yardup', 'Upgrade', { disabled: !!ylock || !canAfford(state, c.items) })}</div>`;
    })()) : '';
  // A statue in the square (an heirloom): it remembers every retirement.
  const L = state.legacy;
  const statue = hasHeirloom(state, 'statue')
    ? `<div class="row done"><div><div class="name">${gi('trophy')} Your statue in the square</div><div class="meta">${forgeName(state) ? `${forgeName(state)}: ` : ''}${L.retirements} retirement${L.retirements === 1 ? '' : 's'} and ${fmt(L.earned)} Legacy earned, cut into the plinth. Someone keeps fresh flowers at its feet.</div></div></div>` : '';
  const trophies = statue; // the Trophy hall has its own Journal tab (renderTrophyHall)
  const rl = roadLock(state);
  const rc = roadCost(state.roads);
  const roads = state.trials.includes('titanium') || state.roads > 0
    ? `<div class="section-label">Roads</div><div class="row"><div><div class="name">${gi('road')} Roads${state.roads ? ` (level ${state.roads})` : ''}</div>
      <div class="meta">Paved roads make every trip a little shorter, for you and your crew.</div>${rl === 'Every road is paved' ? '' : `<div class="cost">${gi('crown')} ${fmt(rc.crowns)} · ${costHtml(rc.items)}</div>`}${rl && rl !== 'Every road is paved' ? `<div class="lock">${rl}</div>` : ''}</div>
      ${rl === 'Every road is paved' ? '<span class="good">Done</span>' : btn('road', 'Pave', { disabled: !!rl || state.crowns < rc.crowns || !canAfford(state, rc.items) })}</div>` : '';
  const outposts = OUTPOSTS.filter((o) => outpostVisible(state, o)).map((o) => {
    const op = state.outposts[o.area];
    const crew = `A crew carries about ${fmt(haulRate(state, o))} items an hour home for ${upkeepFor(state, o)} crowns a day, paid each morning.`;
    if (op) return builtOutpost(o, crew);
    const lock = outpostLock(state, o.area);
    const key = outpostKey(o.area);
    return `<div class="row${readyClass(key, o.crowns, o.items, lock)}"><div><div class="name">${gi('camp')} ${o.name}</div><div class="meta">${o.desc} Your trips ${areaPlace(o.area)} would end here instead of at home. ${crew}</div>
      <div class="cost">${fundedCost(key, o.crowns, o.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${fundButtons(key, o.crowns, o.items, lock, `outpost:${o.area}`)}</div>`;
  }).join('');
  const outpostHtml = outposts ? `<div class="section-label">Outposts</div>${outposts}` : '';
  const sl = strongroomLock(state);
  const sc = strongroomCost(state.strongroom, state);
  const strong = hasHeirloom(state, 'strongroom')
    ? `<div class="section-label">Strongroom</div><div class="row"><div><div class="name">${gi('strongroom')} Strongroom${state.strongroom ? ` (level ${state.strongroom}, holds ${fmt(strongroomCap(state.strongroom))})` : ''}</div>
      <div class="meta">When you retire, it keeps bars and parts first, then raw items, most valuable first. No gear, tools or crowns.</div>${sl === 'As big as it gets' ? '' : `<div class="cost">${gi('crown')} ${fmt(sc.crowns)} · ${costHtml(sc.items)}</div>`}${sl && sl !== 'As big as it gets' ? `<div class="lock">${sl}</div>` : ''}</div>
      ${sl === 'As big as it gets' ? '<span class="good">Done</span>' : btn('strongroom', state.strongroom ? 'Enlarge' : 'Build', { disabled: !!sl || state.crowns < sc.crowns || !canAfford(state, sc.items) })}</div>` : '';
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
    ['outposts', 'Outposts', parts.outposts ? `<div class="rows">${parts.outposts}</div>` : ''],
    ['research', 'Research', research ? `<div class="rows">${research}</div>` : ''],
    ['inn', 'Inn', `<div class="rows">${renderInn()}${parts.yard}${parts.roads}${parts.strong}</div>`],
  ];
  const shown = pages.filter(([, , html]) => html.trim());
  const cur = shown.some(([id]) => id === ui.townTab) ? ui.townTab : 'board';
  const dot = (id: string) => id === 'board' ? state.board.list.some((c) => !deliverLock(state, c)) || hasNew((v) => v === 'town:board') : hasNew((v) => v === `town:${id}`);
  return tabGrid(shown.map(([id, label]) => ({ id, label, act: `ttab:${id}`, on: id === cur, dot: id !== cur && dot(id) }))) + (shown.find(([id]) => id === cur)?.[2] ?? '');
}

/** The Trophy hall (its own Journal tab since 2026-12-01): sets you've fully forged, to put on display. */
export function renderTrophyHall(): string {
  // Only sets you've forged every piece of (or already put on display), 2026-12-01.
  const sets = METALS.filter((m) => state.trophies.includes(m.id) || trialProgress(state, m.id) === GEAR_PIECES.length);
  const rows = sets.map((m) => {
    if (state.trophies.includes(m.id)) return `<div class="row done"><div><div class="name">${gi('trophy')} ${m.name} set</div><div class="meta">On display.</div></div></div>`;
    const lock = trophyLock(state, m.id);
    return `<div class="row"><div><div class="name">${m.name} set</div><div class="meta">${fmt(TROPHY_CROWNS)} crowns and one of each ${m.name} piece</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`trophy:${m.id}`, 'Display', { disabled: !!lock, primary: !lock })}</div>`;
  }).join('');
  return `<div class="board-head"><span>${gi('trophy')} ${state.trophies.length} set${state.trophies.length === 1 ? '' : 's'} on display</span></div>
    ${sets.length ? '' : '<p class="hint">Forge all four pieces of one metal, and the set can go on display here.</p>'}${rows}`;
}
