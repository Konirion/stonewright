// The Crew tab: hireling cards and the job picker.
import { renderWorkshop } from './tab-camp';
import { choice } from './choice';
import { ic, gi } from './icons';
import { hirelingOutput } from '../core/skillinfo';
import { GEAR_TARGET, HANDCART, CHAINS, DISHES, ITEMS, itemName, ItemId, NODES, RECIPES, SKILLS, OXCART } from '../core/data';
import { crewLock, nodeLock, freeCarts, hirelingGrowth, hirelingHasCart, hirelingLevel, hirelingLevelProgress, hirelingTitle, plotCrop, plotsOf, makeTarget, hirelingRateFor, HIRELING_CARRY, nodeById, recipeById } from '../core/engine';
import { SLOTS, dailyWage, wageTier, mealFor, hireLock, applicantShown, hirelingJobs, jobId, queuedJob, slotGates, type Gate } from '../core/hirelings';
import { GameState } from '../core/state';
import { btn, fmt, hrs } from './helpers';
import { CREW_REST_NUDGE_S, nudgesOn } from '../core/nudges';
import { rareGems } from '../core/skillinfo';
import { state, ui } from './store';
import { TRADE_CATS, tradeFill } from '../core/town';
/** One clear status for a hireling: what they're doing, or why they aren't. */
export function crewStatus(h: GameState['hirelings'][number]): { text: string; tone: string } {
  if (h.unpaid) return { text: "Unpaid, refuses to work", tone: 'lock' };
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
  if (h.job.kind === 'chain') {
    const cj = h.job;
    const name = cj.chain === 'make' && cj.item ? `Making ${ITEMS[cj.item].name.toLowerCase()}` : CHAINS.find((c) => c.id === cj.chain)!.name;
    // The last step makes the item itself: just "Making steel bar", not "Making steel bar: smelt steel bar" (2026-12-06).
    const last = h.step?.kind === 'craft' && cj.item && (recipeById(h.step.recipe).outputs as Record<string, number>)[cj.item];
    if (h.step && last) return { text: name, tone: 'good' };
    return h.step ? { text: `${name}: ${stepLabel(h.step)}`, tone: 'good' } : { text: `${name}: waiting (stockpile full or inputs short)`, tone: 'meta' };
  }
  return { text: `Working: ${stepLabel(h.job)}`, tone: 'good' };
}

export function stepLabel(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return `gathering ${ITEMS[nodeById(j.node).item].name.toLowerCase()}`;
  if (j.kind === 'craft') return recipeById(j.recipe).name.toLowerCase();
  if (j.kind === 'cook') return `cooking ${ITEMS[j.dish].name.toLowerCase()}`;
  if (j.kind === 'farm') return 'tending the farm';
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
  if (j.kind === 'craft') return recipeById(j.recipe).name.toLowerCase();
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
  return `<div class="meta">Fills orders for:</div><div class="sell-list">${chips}</div>`;
}

export function renderHirelings(): string {
  const wage = dailyWage(state);
  const jobs = hirelingJobs(state);
  const crew = state.hirelings.map((h) => {
    const current = jobId(queuedJob(h.job));
    const cur = jobs.find((o) => o.id === current);
    const pick = `<button class="job-pick" data-act="pick:${h.id}" aria-haspopup="dialog" aria-label="Change job for ${h.name}">${cur ? `${jobIcon(cur.job)}<span class="jp-label">${cur.label}</span>` : `<span class="jp-label">${current || 'Idle'}</span>`}<span class="caret" aria-hidden="true">▾</span></button>`;
    const st = crewStatus(h);
    const status = `<span class="${st.tone}">${st.text}</span>`;
    const cart = hirelingHasCart(state, state.hirelings.indexOf(h));
    const fed = h.fedBonus && h.lastMeal ? `ate your ${ITEMS[h.lastMeal].name.toLowerCase()}` : state.buildings.kitchen ? 'ate at the Inn' : '';
    const wageNow = dailyWage(state, !!h.fedBonus || !!mealFor(state), wageTier(h));
    const carry = state.oxHolders.includes(h.id) ? ['Ox cart', OXCART.carry] : cart ? ['Handcart', HANDCART.carry] : ['On foot', HIRELING_CARRY];
    const g = hirelingGrowth(state);
    const lv = hirelingLevel(h, g);
    // Cards like the Legacy page (2026-12-05): name and level, status, what they bring in, three stat tiles, then the
    // job and its settings. Their story is in the name's tooltip.
    const tiles = `<div class="cr-stats">
        <div class="cr-stat"><span class="lg-label">Speed</span><b>${Math.round(hirelingRateFor(state, h) * 100)}%</b><span class="meta">of yours</span></div>
        <div class="cr-stat"><span class="lg-label">Carries</span><b>${carry[1]}</b><span class="meta">${carry[0]}</span></div>
        <div class="cr-stat"><span class="lg-label">Wage</span><b>${gi('crown')} ${wageNow}</b><span class="meta">a day</span></div></div>`;
    const cartBtn = state.carts > 0 ? cart ? btn(`cartfor:${h.id}:take`, 'Take Handcart') : btn(`cartfor:${h.id}:give`, 'Give Handcart', { disabled: freeCarts(state) <= 0 }) : '';
    const out = crewOutput(h);
    const pay = h.unpaid ? btn(`paynow:${h.id}`, `Pay ${dailyWage(state, !!mealFor(state), wageTier(h))}`, { disabled: state.crowns < dailyWage(state, !!mealFor(state), wageTier(h)), primary: state.crowns >= dailyWage(state, !!mealFor(state), wageTier(h)) }) : '';
    return `<div class="cr-card">
      <div class="cr-head"><span class="cr-ic">${gi('hireling')}</span><div class="cr-who"><div class="name" title="${h.name.split(' ')[0]} ${h.story}.">${h.name}</div>
        <div class="meta">${hirelingTitle(h, g)}</div></div><span class="cr-lv">Level ${lv}</span></div>
      <div class="bar cr-bar" title="Progress to level ${lv + 1}"><i style="width:${Math.round(hirelingLevelProgress(h, g) * 100)}%"></i></div>
      <div class="crew-status">${status}${pay}</div>${out ? `<div class="cr-out">${out}</div>` : ''}
      ${tiles}${fed ? `<div class="meta">Fed: ${fed}.</div>` : ''}
      <div class="crew-assign"><div class="assign">Job ${pick}</div>${plotsPicker(h)}${h.job?.kind === 'chain' && h.job.chain === 'make' && h.job.item ? stopPicker(h, h.job.item) : ''}${cartBtn ? `<div class="cr-cart">${cartBtn}</div>` : ''}</div>${h.job?.kind === 'trade' ? tradeCats() : ''}</div>`;
  }).join('');
  // Pay all (2026-12-01): with two or more waiting on their wage, one button pays everyone you can afford.
  const unpaid = state.hirelings.filter((h) => h.unpaid);
  const owed = unpaid.reduce((n, h) => n + dailyWage(state, !!mealFor(state), wageTier(h)), 0);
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
  return `<div class="rows">${applicant}${crew ? `<div class="section-label">Your hirelings</div>${payAll}${crew}` : ''}${renderWorkshop()}${slots ? `<div class="section-label">Next hireling</div>${slots}` : ''}</div>`;
}

/** The heading a hireling job sits under in the Job dropdown. */
export function jobGroup(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'chain' && j.chain === 'make' && j.item) { // a make job sits under the skill of what it makes
    const item = j.item;
    if (DISHES.some((d) => d.id === item)) return 'Cooking';
    const r = RECIPES.find((x) => (x.outputs[item] ?? 0) > 0);
    if (r) return SKILLS.find((x) => x.id === r.skill)!.name;
  }
  if (j.kind === 'chain' || j.kind === 'trade') return 'Duties';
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
    if (j.chain === 'kitchen') return ic('shrimpHash');
    return ic(j.item ?? 'bronzeBar');
  }
  if (j.kind === 'trade') return gi('crown');
  return gi('hireling');
}

/** A short second line for a job in the picker. */
export function jobNote(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') { const n = nodeById(j.node); return `${ITEMS[n.item].name} · tier ${n.rung}`; }
  if (j.kind === 'craft') { const r = recipeById(j.recipe); return `${SKILLS.find((x) => x.id === r.skill)!.name} ${r.level} · tier ${r.rung}`; }
  if (j.kind === 'cook') return 'Feeds the crew';
  if (j.kind === 'farm') return 'Plants and harvests your plots';
  if (j.kind === 'chain') return j.chain === 'make' ? 'Gathers and makes everything it needs' : CHAINS.find((c) => c.id === j.chain)!.desc;
  if (j.kind === 'trade') return "Fills orders while you're away, sells from full stores";
  return '';
}

/** The job picker: a sheet with a tab per skill and a big row per job. It sits outside the panels, so a tick can't redraw it mid-tap. */
export function renderPicker(): string {
  const p = ui.picker;
  const h = p && state.hirelings.find((x) => x.id === p.hireling);
  if (!p || !h) return '';
  const jobs = hirelingJobs(state);
  const current = jobId(queuedJob(h.job));
  const groups = new Map<string, typeof jobs>();
  for (const o of jobs) {
    const g = jobGroup(o.job);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(o);
  }
  const group = groups.has(p.group) ? p.group : [...groups.keys()][0] ?? '';
  const tabs = [...groups.keys()].map((g) =>
    `<button class="${g === group ? 'on' : ''}" data-act="pickgroup:${g}" aria-pressed="${g === group}">${g}${groups.get(g)!.some((o) => o.id === current) ? '<i class="dot" title="Current job"></i>' : ''}</button>`).join('');
  const rows = (groups.get(group) ?? []).map((o) =>
    `<button class="pick-row${o.id === current ? ' on' : ''}" data-act="pickjob:${h.id}:${o.id}"><span class="pic">${jobIcon(o.job)}</span><span class="txt"><b>${o.label.replace(/^Chain: /, '')}</b><small>${jobNote(o.job)}</small></span>${o.id === current ? '<span class="now">Current</span>' : ''}</button>`).join('');
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Job for ${h.name}">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>Job for ${h.name}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-tabs">${tabs}</div>
      <div class="sheet-list">${rows || '<p class="empty">No jobs here yet.</p>'}${bossNote(group)}</div>
      <div class="sheet-foot"><button data-act="pickjob:${h.id}:"${current === '' ? ' class="on"' : ''}>Set idle</button></div>
    </div>`;
}

/** Spots you can work but the crew won't, until the area's boss is beaten (engine.ts crewLock, 2026-12-07). */
function bossNote(group: string): string {
  const why = [...new Set(NODES.filter((n) => SKILLS.find((x) => x.id === n.skill)!.name === group && !nodeLock(state, n)).map((n) => crewLock(state, n)).filter((x): x is string => !!x))];
  return why.map((w) => `<p class="hint">${w}.</p>`).join('');
}

export function openPicker(id: number): void {
  const h = state.hirelings.find((x) => x.id === id);
  if (!h) return;
  const cur = hirelingJobs(state).find((o) => o.id === jobId(queuedJob(h.job)));
  ui.skillSheet = null;
  ui.picker = { hireling: id, group: cur ? jobGroup(cur.job) : '' };
  history.pushState({ picker: true }, ''); // so Android's Back closes the sheet, not the game
  document.body.classList.add('sheet-open');
}

export function closePicker(fromBack = false): void {
  if (!ui.picker && !ui.skillSheet && !ui.myPicker && !ui.choice && !ui.help && !ui.effects && !ui.secret) return;
  ui.picker = null;
  ui.help = false;
  ui.effects = false;
  ui.secret = null;
  ui.skillSheet = null;
  ui.myPicker = null;
  ui.choice = null;
  document.body.classList.remove('sheet-open');
  if (!fromBack && history.state?.picker) history.back();
}
