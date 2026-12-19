// The Crew tab: hireling cards and the job picker.
import { findDish, recipesFor } from '../core/lookup';
import { PERK_HOURS, PERK_MAX, perkBuilt, perkJob, type PerkId } from '../core/perks';
import { renderWorkshop } from './tab-camp';
import { renderWorks } from './tab-works';
import { tradeLines } from './stock-sheet';
import { mana, manaMax, manaRoom } from '../core/spells';
import { goalOf, isTrade, tradeDef } from '../core/trades';
import { hasNew } from './reveals';
import { choice } from './choice';
import { fuelPicker } from './fire';
import { ic, gi } from './icons';
import { lookahead } from './lookahead';
import { crewEtaSteps, crewXpRates, hirelingOutput } from '../core/skillinfo';
import { areaPlace } from '../core/explore';
import { BUFFS, ENCHANT_TARGETS, POTION_FULL_H, GEAR_TARGET, CHAINS, DISHES, ITEMS, itemName, ItemId, NODES,  SKILLS } from '../core/data';
import { altarReady, potionSeconds, withArticle, TRADE_SPEED, WORKSHOP_STEP, have, crewLock, nodeLock, freeCarts, hirelingGrowth, hirelingHasCart, hirelingLevel, hirelingLevelProgress, hirelingTitle, plotCrop, plotsOf, makeTarget, hirelingRateFor, hirelingCarryNow, packCount, nodeById, recipeById } from '../core/engine';
import { SLOTS, dailyWage, wageFor, worksFree, mealFor, hireLock, applicantShown, hirelingJobs, jobId, queuedJob, slotGates, type Gate } from '../core/hirelings';
import { GameState } from '../core/state';
import { active } from '../core/makecrops';
import { onTheWay, btn, fmt, hrs, lcFirst, tabGrid, waitText } from './helpers';
import { itemMedal, uiMedal } from './medal';
import { makeEta } from './make-eta';
import { CREW_REST_NUDGE_S, nudgesOn } from '../core/nudges';
import { rareGems } from '../core/skillinfo';
import { state, ui } from './store';
import { researchAmount } from '../core/journal';
import { TRADE_CATS, tradeFill } from '../core/town';
/** One clear status for a hireling: what they're doing, or why they aren't. */
export function crewStatus(h: GameState['hirelings'][number]): { text: string; tone: string } {
  if (h.unpaid) return { text: "Unpaid, refuses to work", tone: 'lock' };
  // A Make you handed them (2026-12-14) comes before their own job.
  if (h.make?.wait) {
    const own = crewStatus({ ...h, make: undefined });
    return { ...own, text: `${own.text} · waiting for ${itemName(h.make.wait, 2).toLowerCase()} for ${h.make.label}` };
  }
  if (h.make) return { text: `Making ${h.make.act ? `what's missing for ${h.make.label}${onTheWay(h.make)}` : h.make.label}, then back to ${h.job ? 'their job' : 'idle'}`, tone: 'good' };
  if (!h.job) return { text: 'Idle', tone: 'meta' };
  // A new job waits until they're home: say so, or the pick looks ignored.
  const next = queuedJob(h.job);
  if (next !== h.job) {
    const label = next ? (hirelingJobs(state).find((o) => o.id === jobId(next))?.label ?? 'a new job').replace(/^Chain: /, '') : 'idle';
    return { text: `Heading home, then: ${label}`, tone: 'meta' };
  }
  if (h.job.kind === 'trade') return { text: "Trading: fills orders while you're away, sells from full stores", tone: 'good' };
  if (h.job.kind === 'gather' && h.job.resting) {
    const what = ITEMS[nodeById(h.job.node).item].name.toLowerCase();
    // The early nudge (nudges.ts): after 15 minutes, say what to do about it.
    if (nudgesOn(state) && (h.restS ?? 0) >= CREW_REST_NUDGE_S) return { text: `Resting: no room for more ${what}. Raise the limit on Camp's Storehouse tab, or give them a job that makes something: made goods have no limit`, tone: 'lock' };
    return { text: `Resting: no room for more ${what}`, tone: 'meta' };
  }
  if (h.job.kind === 'farm' && h.job.resting) return { text: 'Resting until a crop is ready and there\'s room for it', tone: 'meta' };
  if (h.job.kind === 'chain') {
    const cj = h.job;
    if (isTrade(cj.chain)) {
      if (h.potion && h.step && h.step.kind !== 'farm') {
        const def = BUFFS.find((b) => b.id === h.potion)!;
        const had = `${def.name} potion (${hrs(potionSeconds(state, h.potion))} of ${POTION_FULL_H} h)`;
        return { text: h.step.kind === 'scavenge' ? `${had}: ${stepLabel(h.step)}` : had, tone: 'good' };
      }
      if (!h.step) return { text: cj.chain === 'food' && state.beds.some((b) => b.plantedAt !== null) ? 'Resting until the next crop is ready' : 'Resting: stocked, or waiting for materials', tone: 'meta' };
      if (h.step.kind === 'farm') return { text: 'Tending the farm', tone: 'good' };
      if (h.step.kind === 'tend') return { text: 'Tending the altar', tone: 'good' };
      const of = h.aim ? ` (${fmt(have(state, h.aim))} of ${fmt(h.order ?? goalOf(state, h.aim))}${h.order ? ', for an order' : ''})` : '';
      const what = h.aim ? ITEMS[h.aim].name : 'Working';
      // On the way to it: name the step too ("Bronze rivets: smelt bronze bar").
      const made = h.step.kind === 'craft' ? Object.keys(recipeById(h.step.recipe).outputs)[0] : h.step.kind === 'cook' ? h.step.dish : h.step.kind === 'gather' ? nodeById(h.step.node).item : '';
      return { text: `${what}${of}${made && made !== h.aim ? `: ${stepLabel(h.step)}` : ''}`, tone: 'good' };
    }
    const name = cj.chain === 'make' && cj.item ? `Making ${ITEMS[cj.item].name.toLowerCase()}` : CHAINS.find((c) => c.id === cj.chain)!.name;
    // The last step makes the item itself: just "Making steel bar", not "Making steel bar: smelt steel bar" (2026-12-06).
    const last = h.step?.kind === 'craft' && cj.item && (recipeById(h.step.recipe).outputs as Record<string, number>)[cj.item];
    if (h.step && last) return { text: name, tone: 'good' };
    return h.step ? { text: `${name}: ${stepLabel(h.step)}`, tone: 'good' } : { text: `${name}: waiting (stockpile full or inputs short)`, tone: 'meta' };
  }
  return { text: `Working: ${stepLabel(h.job)}`, tone: 'good' };
}

/** One line of a card: what it's about on the left, the rest beside it. */
const fact = (label: string, body: string): string => (body ? `<div class="cr-fact"><span>${label}</span><div>${body}</div></div>` : '');

/** On a gathering trip: how full their pack is, and which leg they're on (2026-12-14). */
export function packLine(h: GameState['hirelings'][number]): string {
  const j = h.step ?? h.job;
  if (h.unpaid || j?.kind !== 'gather' || j.resting) return '';
  const n = Math.floor(packCount({ job: j, pack: h.pack }));
  const max = hirelingCarryNow(state, h);
  const what = itemName(nodeById(j.node).item, 2).toLowerCase();
  const leg = j.phase === 'gather' ? '' : j.phase === 'out' ? ' · walking there' : ' · walking home';
  return `${fmt(n)} of ${fmt(max)} ${what}${leg}<div class="bar cr-bar" role="img" aria-label="Pack ${Math.min(100, Math.round((n / max) * 100))}% full"><i style="width:${Math.min(100, (n / max) * 100)}%"></i></div>`;
}

export function stepLabel(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return `gathering ${ITEMS[nodeById(j.node).item].name.toLowerCase()}`;
  if (j.kind === 'craft') return lcFirst(recipeById(j.recipe).name);
  if (j.kind === 'cook') return `cooking ${ITEMS[j.dish].name.toLowerCase()}`;
  if (j.kind === 'farm') return 'tending the farm';
  if (j.kind === 'tend') return 'tending the altar';
  if (j.kind === 'scavenge') return `looking for ${j.item === 'berries' ? 'wild berries' : withArticle(itemName(j.item, 1).toLowerCase())} ${areaPlace(j.area)}`;
  return j.kind;
}

// What each hireling brings in an hour, from an hour's run of a copy of the game with only them working.
// Worked out again every 30 seconds, or at once when their job changes.
export const crewOut = new Map<number, { key: string; at: number; text: string }>();
export function crewOutput(h: GameState['hirelings'][number]): string {
  const key = JSON.stringify(queuedJob(h.job));
  const now = performance.now();
  const c = crewOut.get(h.id);
  if (c && c.key === key && now - c.at < 30_000) return c.text;
  const out = h.job && !h.unpaid ? hirelingOutput(state, h.id) : [];
  const rate = (o: { item: ItemId; perHour: number }) => o.perHour >= 1 ? `${fmt(o.perHour)} ${itemName(o.item, Math.floor(o.perHour)).toLowerCase()} an hour` : `1 ${itemName(o.item, 1).toLowerCase()} every ${hrs(3600 / o.perHour)}`;
  const text = out.length ? `About ${out.map(rate).join(' and ')}${rareGems(state, h.id) ? ', and a gem now and then' : ''}` : '';
  crewOut.set(h.id, { key, at: now, text });
  return text;
}

/** The XP an hour their work gives you, up to three skills (2026-12-15). Worked out for the whole crew, like the time left. */
let xpNow = { key: '', at: 0, map: new Map<number, { skill: string; perHour: number }[]>() };
function xpLine(h: GameState['hirelings'][number]): string {
  const now = performance.now();
  const key = state.hirelings.map((x) => `${x.id}:${jobId(x.job)}:${x.make?.label ?? ''}:${x.unpaid}`).join('|');
  if (key !== xpNow.key || now - xpNow.at > 30_000) xpNow = { key, at: now, map: crewXpRates(state) };
  const list = (xpNow.map.get(h.id) ?? []).slice(0, 3).map((x) => `${fmt(x.perHour)} ${SKILLS.find((k) => k.id === x.skill)!.name}`);
  return list.length ? `About ${list.join(', ')} XP an hour` : '';
}

/** Time left on what each hireling is stocking (2026-12-14), worked out for the whole crew at once, every 30 seconds or when someone moves on. */
const crewEta = lookahead(crewEtaSteps, () => 30_000);
export function etaLine(h: GameState['hirelings'][number]): string {
  const work = new Map(state.hirelings.map((x) => [x.id, `${jobId(x.job)}:${x.aim ?? ''}:${x.order ?? ''}:${x.potion ?? ''}:${x.chainTarget ?? ''}:${!x.step}`]));
  const got = crewEta(h.id, work);
  const e = got?.value;
  if (!got || !e) return '';
  const left = hrs(Math.max(60, e.s - got.agoS));
  return e.next ? `Moves on to something else in about ${left}` : `Stocked in about ${left}`;
}

/** A hireling's plots: how many of the Farm's plots are theirs to grow what their job needs. */
export function plotsPicker(h: GameState['hirelings'][number]): string {
  if (!state.buildings.plot || !state.beds.length) return '';
  const mine = plotsOf(state, h.id).length;
  const free = state.beds.filter((b) => b.owner === undefined).length;
  const want = plotCrop(state, h.id);
  if (!want && !mine) return ''; // only when their job grows something (or they have plots to hand back)
  // A stepper, not a dropdown: fewer taps, and it looks like the rest of the game.
  const step = (n: number, label: string, text: string, off: boolean) =>
    `<button class="step" data-act="plots:${h.id}:${n}" aria-label="${label}"${off ? ' disabled' : ''}>${text}</button>`;
  return `<div class="assign">Plots <span class="stepper">${step(mine - 1, `One fewer plot for ${h.name}`, '−', mine <= 0)}<b aria-live="polite">${mine}</b>${step(mine + 1, `One more plot for ${h.name}`, '+', free <= 0)}</span>${mine && want ? `<span class="meta">growing ${itemName(want, 2).toLowerCase()}</span>` : !free && !mine ? '<span class="meta">no free plots</span>' : ''}</div>`;
}

/** A job's name for a sentence: "crispy shrimp hash", "rope", "the kitchen". */
export function jobTitleFor(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'chain') return j.chain === 'kitchen' ? 'the kitchen' : j.item ? itemName(j.item, 2).toLowerCase() : 'their job';
  if (j.kind === 'cook') return itemName(j.dish, 2).toLowerCase();
  if (j.kind === 'craft') return lcFirst(recipeById(j.recipe).name);
  return 'their job';
}

/** How much a make job makes: keep going (the default), or stop at a stock you pick. Gear stops are smaller. */
function stopPicker(h: GameState['hirelings'][number], item: ItemId): string {
  const gear = makeTarget(item) === GEAR_TARGET;
  const stops = gear ? [5, 10, 25, 50, 100] : [50, 100, 250, 500, 1000, 2500];
  if (h.chainTarget !== undefined && !stops.includes(h.chainTarget)) stops.push(h.chainTarget);
  const opts = [{ value: '', label: 'Keep going', note: 'Until something it needs runs out' },
    ...stops.sort((a, b) => a - b).map((n) => ({ value: String(n), label: `Stop at ${fmt(n)}`, note: `${fmt(n)} ${itemName(item, n).toLowerCase()} in the Storehouse`, icon: ic(item) }))];
  return `<div class="assign">Amount ${choice(`stop:${h.id}`, `How much ${h.name.split(' ')[0]} makes`, h.chainTarget === undefined ? '' : String(h.chainTarget), opts, (v) => { h.chainTarget = v === '' ? undefined : Number(v); })}</div>`;
}

/** The trader's order categories (2026-12-03): one setting for every trader, shown on each trader's card. */
function tradeCats(): string {
  const on = tradeFill(state);
  const chips = TRADE_CATS.map(([c, l]) => `<button class="chip${on.includes(c) ? ' on' : ''}" data-act="tradecat:${c}" aria-pressed="${on.includes(c)}">${on.includes(c) ? '✓ ' : ''}${l}</button>`).join('');
  const make = researchAmount(state, 'orders') > 0
    ? `<div class="meta">Your other hirelings can make these too, from what's in the Storehouse:</div><div class="sell-list"><button class="chip${state.makeOrders ? ' on' : ''}" data-act="makeorders" aria-pressed="${!!state.makeOrders}">${state.makeOrders ? '✓ ' : ''}Make goods for orders</button></div>` : '';
  return `<div class="meta">Fills orders for:</div><div class="sell-list">${chips}</div>${make}`;
}

/** The Crew tab: Hirelings and Works as two pages (2026-12-14), or just the hirelings until the first Works opens. */
export function renderCrewPage(): string {
  const works = renderWorks();
  if (!works) { ui.crewTab = 'hirelings'; return renderHirelings(); }
  const tabs = tabGrid([['hirelings', 'Hirelings', 'crew'], ['works', 'Works', 'crew:works']].map(([id, label, view]) =>
    ({ id, label, act: `wtab:${id}`, on: id === ui.crewTab, dot: id !== ui.crewTab && hasNew((v) => v === view) })));
  return `${tabs}${ui.crewTab === 'works' ? `<div class="rows">${works}</div>` : renderHirelings()}`;
}

const TRADE_ICON = { metal: 'skSmithing', wood: 'skWoodcutting', food: 'skFarming', craft: 'skCrafting', herb: 'skHerblore', gather: 'skMining', magic: 'skMagic' } as const;
/** What they're making or gathering, as a badge; the ring is how far along it is (stock, or their pack). */
function handMedal(h: GameState['hirelings'][number]): string {
  const j = h.step ?? queuedJob(h.job);
  const made = (): ItemId | undefined => j?.kind === 'gather' ? nodeById(j.node).item : j?.kind === 'cook' ? j.dish : j?.kind === 'craft' ? Object.keys(recipeById(j.recipe).outputs)[0] as ItemId : undefined;
  if (h.unpaid || (!h.job && !active(h.make))) return uiMedal('hireling', { segs: [0] });
  const aim = !active(h.make) ? h.aim : undefined, item = aim ?? made();
  if (!item) return uiMedal(h.job?.kind === 'trade' ? 'crown' : h.job?.kind === 'chain' && isTrade(h.job.chain) ? TRADE_ICON[h.job.chain] : 'hireling', { segs: [1] });
  const full = aim ? have(state, aim) / Math.max(1, h.order ?? goalOf(state, aim)) : j?.kind === 'gather' ? packCount({ job: j, pack: h.pack }) / hirelingCarryNow(state, h) : 1;
  return itemMedal(item, { segs: [Math.max(0, Math.min(1, full))] });
}

/** Whether a hireling cooks: their card gets the fire's fuel picker. */
const cooksNow = (h: GameState['hirelings'][number]): boolean => h.job?.kind === 'cook'
  || (h.job?.kind === 'chain' && (h.job.chain === 'food' || h.job.chain === 'kitchen' || DISHES.some((d) => h.job?.kind === 'chain' && d.id === h.job.item)));
export function renderHirelings(): string {
  const wage = dailyWage(state);
  const jobs = hirelingJobs(state);
  const crew = state.hirelings.map((h) => {
    const current = jobId(queuedJob(h.job));
    const cur = jobs.find((o) => o.id === current);
    const pick = `<button class="job-pick" data-act="pick:${h.id}" aria-haspopup="dialog" aria-label="Change job for ${h.name}">${cur ? `${jobIcon(cur.job)}<span class="jp-label">${cur.label}</span>` : `<span class="jp-label">${current || 'Idle'}</span>`}<span class="caret" aria-hidden="true">▾</span></button>`;
    const st = crewStatus(h);
    const cart = hirelingHasCart(state, state.hirelings.indexOf(h));
    const fed = h.fedBonus && h.lastMeal ? `ate your ${ITEMS[h.lastMeal].name.toLowerCase()}` : state.buildings.kitchen ? 'ate at the Inn' : '';
    const wageNow = wageFor(state, h, !!h.fedBonus || !!mealFor(state));
    const carry = state.oxHolders.includes(h.id) ? ['Ox cart', hirelingCarryNow(state, h)] : cart ? ['Handcart', hirelingCarryNow(state, h)] : ['On foot', hirelingCarryNow(state, h)];
    const g = hirelingGrowth(state);
    const lv = hirelingLevel(h, g);
    // Cards like the Legacy page (2026-12-05): name and level, status, what they bring in, three stat tiles, then the
    // job and its settings. Their story is in the name's tooltip.
    const tiles = `<div class="cr-stats">
        <div class="cr-stat"><span class="lg-label">Speed</span><b>${Math.round(hirelingRateFor(state, h, h.job?.kind === 'gather' ? h.job : h.step) * (1 + WORKSHOP_STEP * state.workshop.racks) * (h.job?.kind === 'chain' && isTrade(h.job.chain) ? TRADE_SPEED : 1) * 100)}%</b><span class="meta">of yours</span></div>
        <div class="cr-stat"><span class="lg-label">Carries</span><b>${carry[1]}</b><span class="meta">${carry[0]}</span></div>
        <div class="cr-stat"><span class="lg-label">Wage</span><b>${gi('crown')} ${wageNow}</b><span class="meta" title="The average of the work they've done today">${worksFree(state, h) ? 'until the smithy' : 'today'}</span></div></div>`;
    const cartBtn = state.carts > 0 ? cart ? btn(`cartfor:${h.id}:take`, 'Take Handcart') : btn(`cartfor:${h.id}:give`, 'Give Handcart', { disabled: freeCarts(state) <= 0 }) : '';
    const trade = h.job?.kind === 'chain' && isTrade(h.job.chain) ? h.job.chain : null;
    const out = trade ? '' : crewOutput(h); // a trade moves between things: its list says how it stands
    const pay = h.unpaid ? btn(`paynow:${h.id}`, `Pay ${wageFor(state, h, !!mealFor(state))}`, { disabled: state.crowns < wageFor(state, h, !!mealFor(state)), primary: state.crowns >= wageFor(state, h, !!mealFor(state)) }) : '';
    const open = ui.openHand === h.id;
    const facts = fact('Making', h.make?.wait ? `W${waitText(h.id)}` : makeEta(h.id)) + fact('Next', active(h.make) ? '' : etaLine(h)) + fact('Pack', packLine(h)) + fact('Brings in', out) + fact('You earn', xpLine(h)) + fact('Passive', perkLine(h)) + fact('Fed', fed ? `${fed[0].toUpperCase()}${fed.slice(1)}` : '');
    const cooks = cooksNow(h) ? fuelPicker('Cooking fire') : '';
    // On a phone the card is one row you tap to open (2026-12-15): five hirelings fit on a screen. Wider screens show it all.
    return `<div class="cr-card${open ? ' open' : ''}">
      <button class="cr-head" data-act="hand:${h.id}" aria-expanded="${open}" title="${h.name.split(' ')[0]} ${h.story}.">${handMedal(h)}<span class="cr-who"><span class="name">${h.name}</span><span class="cr-now ${st.tone}">${st.text}</span></span><span class="cr-lv">Lv ${lv}</span><span class="caret" aria-hidden="true">▾</span></button>
      ${pay ? `<div class="cr-pay">${pay}</div>` : ''}${!h.job && !h.unpaid && !active(h.make) ? `<div class="cr-pay cr-idle">${btn(`pick:${h.id}`, 'Pick a job', { primary: true })}</div>` : ''}
      <div class="cr-more"><div class="meta">${hirelingTitle(h, g)}</div><div class="bar cr-bar" title="Progress to level ${lv + 1}"><i style="width:${Math.round(hirelingLevelProgress(h, g) * 100)}%"></i></div>
      <div class="crew-assign"><div class="assign">${trade ? 'Trade' : 'Job'} ${pick}</div>${plotsPicker(h)}${cooks}${h.job?.kind === 'chain' && h.job.chain === 'make' && h.job.item ? stopPicker(h, h.job.item) : ''}</div>
      ${tiles}${cartBtn ? `<div class="cr-cart">${cartBtn}</div>` : ''}${trade === 'magic' ? acolyteLine() : trade ? tradeLines(h, trade) : ''}${facts}${h.job?.kind === 'trade' ? tradeCats() : ''}</div></div>`;
  }).join('');
  // Pay all (2026-12-01): with two or more waiting on their wage, one button pays everyone you can afford.
  const unpaid = state.hirelings.filter((h) => h.unpaid);
  const owed = unpaid.reduce((n, h) => n + wageFor(state, h, !!mealFor(state)), 0);
  const payAll = unpaid.length >= 2
    ? `<div class="board-head"><span>${unpaid.length} waiting on their wage</span>${btn('payall', `Pay all ${fmt(owed)}`, { disabled: state.crowns < owed, primary: state.crowns >= owed })}</div>` : '';
  let applicant = '';
  if (applicantShown(state)) { // hidden while there's no free slot or not enough crowns (2026-12-03)
    const a = state.applicant!;
    const lock = hireLock(state);
    applicant = `<div class="row active"><div><div class="name">${a.name} is asking for work</div><div class="meta">${a.name.split(' ')[0]} ${a.story}.</div>
      <div class="meta">Hiring fee ${fmt(SLOTS[a.slot].fee)} crowns, then from ${wage} crowns a day (more for skilled work).</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      <div class="job-btns">${btn('hire', 'Hire', { disabled: !!lock, primary: !lock })}${btn('turnaway', 'Turn away')}</div></div>`;
  }
  const slots = SLOTS.map((d, i) => {
    if (i !== state.hirelings.length) return ''; // only the next slot
    const gates = slotGates(state, i);
    const fee: Gate = { label: `${fmt(d.fee)} crowns (you have ${fmt(state.crowns)})`, met: state.crowns >= d.fee };
    // Until its project is built (the first gate), only that shows; the rest appear once it's done.
    const shown = gates[0].met ? [...gates, fee] : [gates[0]];
    const list = shown.map((g) => `<li class="${g.met ? 'met' : ''}">${g.met ? '✓' : '○'} ${g.label}${g.hint ? `<div class="meta">${g.hint}</div>` : ''}</li>`).join('')
      + (gates[0].met ? '' : "<li class=\"meta\">More once that's done</li>");
    return `<div class="row"><div><div class="name">Slot ${i + 1}</div><ul class="gates">${list}</ul></div></div>`;
  }).join('');
  // No intro line (2026-12-02; the Guide explains hirelings). The Workshop's upgrades for the crew are here.
  return `<div class="rows">${applicant}${crew ? `<div class="section-label">Your hirelings</div><div class="cr-sum">${state.hirelings.length} hired, ${fmt(state.hirelings.reduce((n, h) => n + wageFor(state, h, !!h.fedBonus || !!mealFor(state)), 0))} crowns in wages today</div>${payAll}${crew}` : ''}${renderWorkshop()}${slots ? `<div class="section-label">Next hireling</div>${slots}` : ''}</div>`;
}

/** The heading a hireling job sits under in the Job dropdown. */
export function jobGroup(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'chain' && j.chain === 'make' && j.item) { // a make job sits under the skill of what it makes
    const item = j.item;
    if (findDish(item)) return 'Cooking';
    const r = recipesFor(item)[0];
    if (r) return SKILLS.find((x) => x.id === r.skill)!.name;
  }
  if (j.kind === 'chain' || j.kind === 'trade') return 'Trades';
  if (j.kind === 'gather') return SKILLS.find((x) => x.id === nodeById(j.node).skill)!.name;
  if (j.kind === 'farm') return 'Farming';
  if (j.kind === 'cook') return 'Cooking';
  if (j.kind === 'craft') return SKILLS.find((x) => x.id === recipeById(j.recipe).skill)!.name;
  return 'Other';
}

/** The icon for a hireling job: what it makes. */
export function jobIcon(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return ic(nodeById(j.node).item);
  if (j.kind === 'craft') return ic(Object.keys(recipeById(j.recipe).outputs)[0] as ItemId);
  if (j.kind === 'cook') return ic(j.dish);
  if (j.kind === 'farm') return ic('potato');
  if (j.kind === 'chain') {
    if (j.chain === 'kitchen' || j.chain === 'food') return ic('shrimpHash');
    if (isTrade(j.chain)) return ic(({ metal: 'ironBar', wood: 'planks', craft: 'rope', herb: 'glimmerleaf', gather: 'softwood', magic: 'moonpearl' } as const)[j.chain]);
    return ic(j.item ?? 'bronzeBar');
  }
  if (j.kind === 'trade') return gi('crown');
  return gi('hireling');
}

/** What each trade's perk does, for the picker. */
const upTo = (t: PerkId): string => `up to ${Math.round(PERK_MAX[t] * 100)}%`;
/** What a trade's passive bonus grows to, for the picker and a card with none yet. */
const PERK_TEXT: Record<PerkId, string> = {
  metal: `your smithing is ${upTo('metal')} faster`, wood: `your sawing and stone cutting are ${upTo('wood')} faster`, food: `your crew's meals last ${upTo('food')} longer`,
  craft: `your pack holds ${upTo('craft')} more`, herb: `your crew gets ${upTo('herb')} of your Haste and Harvest potions`, gather: `your gathering trips are ${upTo('gather')} shorter`, trade: `they sell for ${upTo('trade')} more`, magic: `overflow is worth ${upTo('magic')} more mana and enchantment`,
};
/** A card's perk: what it gives now, and how long until it's all there. */
function perkLine(h: GameState['hirelings'][number]): string {
  const t = perkJob(h);
  if (!t) return '';
  const n = perkBuilt(h) * PERK_MAX[t];
  const p = `${(n * 100).toFixed(1).replace(/\.0$/, '')}%`;
  const now: Record<PerkId, string> = {
    metal: `your smithing is ${p} faster`, wood: `your sawing and stone cutting are ${p} faster`, food: `your crew's meals last ${p} longer`,
    craft: `your pack holds ${p} more`, herb: `your crew gets ${p} of your Haste and Harvest potions`, gather: `your gathering trips are ${p} shorter`, trade: `they sell for ${p} more`, magic: `overflow is worth ${p} more mana and enchantment`,
  };
  const built = h.perk?.t === t ? h.perk.h : 0;
  const left = Math.ceil(PERK_HOURS - built);
  const line = `${n >= 0.001 ? now[t] : PERK_TEXT[t]}${built >= PERK_HOURS ? '' : h.perk && h.perk.t !== t ? '. Starts once they settle in' : `. Full after ${left} more hour${left === 1 ? '' : 's'} of work`}`;
  return line[0].toUpperCase() + line.slice(1);
}

/** What an acolyte's work goes into, and what to set when it has nowhere to go. */
function acolyteLine(): string {
  const bar = manaRoom(state) > 0 || !!state.spells?.length;
  const to = altarReady(state);
  if (!bar && !to) return '<div class="lock">Nothing to bring items for. Turn on a spell, or pick what the altar feeds, on the Magic page.</div>';
  return `<div class="meta">${bar ? `Mana ${fmt(Math.floor(mana(state)))} / ${fmt(manaMax(state))}` : ''}${bar && to ? ' · ' : ''}${to ? `the altar feeds ${ENCHANT_TARGETS.find((t) => t.id === to)!.name}` : ''}. Leaves anything your project needs.</div>`;
}

/** A trade's passive bonus, on its own line under the description. */
function passive(j: NonNullable<GameState['job']>): string {
  const t = perkJob({ job: j } as GameState['hirelings'][number]);
  return t ? `<small class="wrap passive">Passive: ${PERK_TEXT[t]}</small>` : '';
}

/** A short second line for a job in the picker. */
export function jobNote(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') { const n = nodeById(j.node); return `${ITEMS[n.item].name} · tier ${n.rung}`; }
  if (j.kind === 'craft') { const r = recipeById(j.recipe); return `${SKILLS.find((x) => x.id === r.skill)!.name} ${r.level} · tier ${r.rung}`; }
  if (j.kind === 'cook') return 'Feeds the crew';
  if (j.kind === 'farm') return 'Plants and harvests your plots';
  if (j.kind === 'chain' && isTrade(j.chain)) return tradeDef(j.chain).desc;
  if (j.kind === 'chain') return j.chain === 'make' ? 'Gathers and makes everything it needs' : CHAINS.find((c) => c.id === j.chain)!.desc;
  if (j.kind === 'trade') return 'Delivers orders while you\'re away, and sells from stores that are full.';
  return '';
}

/** The job picker: a sheet with a tab per skill and a big row per job. It sits outside the panels, so a tick can't redraw it mid-tap. */
export function renderPicker(): string {
  const p = ui.picker;
  const h = p && state.hirelings.find((x) => x.id === p.hireling);
  if (!p || !h) return '';
  const current = jobId(queuedJob(h.job));
  // The Cook does what the Kitchen hand did: the old one shows only for someone still on it.
  const jobs = hirelingJobs(state).filter((o) => o.id !== 'chain:kitchen' || current === o.id);
  const groups = new Map<string, typeof jobs>([['Trades', []]]); // trades first: they suit most hirelings
  for (const o of jobs) {
    const g = jobGroup(o.job);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(o);
  }
  const group = groups.has(p.group) ? p.group : [...groups.keys()][0] ?? '';
  // Two tabs (2026-12-14): Trades, which suit most hirelings, and Tasks, with a chip for each skill.
  const dot = (g: string) => (groups.get(g)!.some((o) => o.id === current) ? '<i class="dot" title="Current job"></i>' : '');
  const tab = (g: string, label: string, on: boolean, mark: string) => `<button class="${on ? 'on' : ''}" data-act="pickgroup:${g}" aria-pressed="${on}">${label}${mark}</button>`;
  const single = [...groups.keys()].filter((g) => g !== 'Trades');
  const trades = group === 'Trades';
  const tabs = `<div class="pick-tabs">${tab('Trades', 'Trades', trades, dot('Trades'))}${single.length ? tab(trades ? single.find((g) => dot(g)) ?? single[0] : group, 'Tasks', !trades, single.some((g) => dot(g)) ? dot(single.find((g) => dot(g))!) : '') : ''}</div>`
    + (trades ? '' : `<div class="sheet-tabs">${single.map((g) => tab(g, g, g === group, dot(g))).join('')}</div>`);
  const rows = (groups.get(group) ?? []).map((o) =>
    `<button class="pick-row${o.id === current ? ' on' : ''}" data-act="pickjob:${h.id}:${o.id}"><span class="pic">${jobIcon(o.job)}</span><span class="txt"><b>${o.label.replace(/^Chain: /, '')}</b><small${perkJob({ job: o.job } as typeof h) ? ' class="wrap"' : ''}>${jobNote(o.job)}</small>${passive(o.job)}</span>${o.id === current ? '<span class="now">Current</span>' : ''}</button>`).join('');
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Job for ${h.name}">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>Job for ${h.name}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      ${tabs}
      <div class="sheet-list">${rows || '<p class="empty">No jobs here yet.</p>'}${bossNote(group)}</div>
      <div class="sheet-foot"><button data-act="pickjob:${h.id}:"${current === '' ? ' class="on"' : ''}>Set idle</button></div>
    </div>`;
}

/** Spots you can work but the crew won't, until the area's boss is beaten (engine.ts crewLock, 2026-12-07). */
function bossNote(group: string): string {
  const why = [...new Set(NODES.filter((n) => SKILLS.find((x) => x.id === n.skill)!.name === group && !nodeLock(state, n)).map((n) => crewLock(state, n)).filter((x): x is string => !!x))];
  return why.map((w) => `<p class="hint">${w}.</p>`).join('');
}

export function openPicker(id: number, group?: string): void {
  const h = state.hirelings.find((x) => x.id === id);
  if (!h) return;
  ui.skillSheet = null;
  ui.picker = { hireling: id, group: group || 'Trades' }; // always opens on Trades (2026-12-14)
  history.pushState({ picker: true }, ''); // so Android's Back closes the sheet, not the game
  document.body.classList.add('sheet-open');
}

export function closePicker(fromBack = false): void {
  if (!ui.picker && !ui.skillSheet && !ui.myPicker && !ui.choice && !ui.help && !ui.effects && !ui.secret && !ui.stock && !ui.notes) return;
  ui.picker = null;
  ui.stock = null;
  ui.notes = false;
  ui.help = false;
  ui.effects = false;
  ui.secret = null;
  ui.skillSheet = null;
  ui.myPicker = null;
  ui.choice = null;
  document.body.classList.remove('sheet-open');
  if (!fromBack && history.state?.picker) history.back();
}
