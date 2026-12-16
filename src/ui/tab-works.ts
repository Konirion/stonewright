// The Crew tab's Works page: crews and works for old ages, which run with no hireling. Cards like the hirelings'
// (2026-12-15): a badge, a status line and a level; on a phone one row each that opens with a tap.
import { ic } from './icons';
import { METALS, itemName } from '../core/data';
import { canAfford, have } from '../core/engine';
import { areaName } from '../core/explore';
import { btn, makingNow, withMake, costHtml, fmt, optToggle } from './helpers';
import { AREA_GLYPH, itemMedal, medal } from './medal';
import { nc, nt } from './reveals';
import { state, ui } from './store';
import { keepText } from './stock-sheet';
import { goalOf } from '../core/trades';
import { WORKS_STEP, worksBaseRate, worksCost, worksLock, worksParts, worksRate, worksShown, worksStalled, WORKS_SHARE, type WorksDef } from '../core/works';

/** The area's or the metal's badge, with a ring piece for each thing it makes: how near that is to what you keep. */
function worksMedal(w: WorksDef): string {
  const b = state.works?.[w.id];
  const segs = !b ? [0] : worksParts(state, w.id).map((p) => { const g = goalOf(state, p.item); return g <= 0 ? 0 : Math.min(1, have(state, p.item) / g); });
  return w.kind === 'gather' ? medal(AREA_GLYPH[w.rung], { segs }) : itemMedal(METALS[w.rung - 1].bar, { segs });
}
const rate = (n: number) => fmt(n, n < 10 ? 1 : 0);
const tile = (label: string, value: string, note: string) => `<div class="cr-stat"><span class="lg-label">${label}</span><b>${value}</b><span class="meta">${note}</span></div>`;

function worksCard(w: WorksDef): string {
  const b = state.works?.[w.id];
  const lock = worksLock(state, w.id);
  const cost = worksCost(state, w.id);
  const can = !lock && canAfford(state, cost);
  const open = ui.openWork === w.id;
  const parts = worksParts(state, w.id);
  const going = parts.filter((p) => !p.why);
  const why = worksStalled(state, w.id);
  const hour = b?.on && !why ? going.reduce((n, p) => n + p.perHour, 0) : 0;
  // A boss or missing materials need you; being switched off or fully stocked doesn't.
  const now = !b ? (can ? ['Ready to build', 'good'] : [lock ?? 'Not built yet', 'meta'])
    : why ? [why, !b.on || why === 'Everything is stocked' ? 'meta' : 'warn'] : [`Making ${rate(hour)} things an hour`, 'good'];
  const head = `<button class="cr-head" data-act="workcard:${w.id}" aria-expanded="${open}">${worksMedal(w)}<span class="cr-who"><span class="name">${w.name}${nt(`works:${w.id}`)}</span><span class="cr-now ${now[1]}">${now[0]}${b && can ? ' · <span class="good">can upgrade</span>' : ''}</span></span>${b ? `<span class="cr-lv">Lv ${b.level}</span>` : '<span></span>'}<span class="caret" aria-hidden="true">▾</span></button>`;
  const buy = (label: string, text: string) => `<div class="wk-buy"><div><div class="meta">${text}</div><div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`works:${w.id}`)}</div>${withMake(btn(`works:${w.id}`, label, { disabled: !can, primary: can }), `works:${w.id}`, `the ${w.name}${b ? ` level ${b.level + 1}` : ''}`, cost, !!lock)}</div>`;
  const body = !b
    ? buy('Build', `${w.kind === 'gather' ? `Gathers in ${areaName(w.rung)} by itself` : `Smelts, forges and saws ${METALS[w.rung - 1].name.toLowerCase()}-age goods by itself, with its own fuel`}, at ${Math.round(WORKS_SHARE * worksBaseRate(state) * 100)}% of your speed. No wage, no food.`)
    : `<div class="cr-stats">${tile('Speed', `${fmt(worksRate(state, w.id) * 100, 1)}%`, 'of yours')}${tile('Making', `${b.on && !why ? going.length : 0} of ${parts.length}`, 'things')}${tile('Output', rate(hour), 'an hour')}</div>
      <div class="wk-parts">${parts.map((p) => `<button class="wk-part${p.why || why ? ' off' : ''}" data-act="stock:${p.item}" aria-label="${itemName(p.item, 2)}: ${keepText(p.item)}. Change how many to keep">${ic(p.item)}<span>${itemName(p.item, 2)} <small>${keepText(p.item)}</small></span><span>${!b.on ? 'Off' : p.why ?? `+${rate(p.perHour)} an hour`}</span></button>`).join('')}</div>
      ${optToggle(`workson:${w.id}`, b.on, b.on ? 'Running' : 'Switched off', 'Switch it off when you need the raw items yourself.')}
      ${buy('Upgrade', `Level ${b.level + 1}: ${Math.round(WORKS_STEP * 100)}% more of its base rate`)}`;
  return `<div class="cr-card${open ? ' open' : ''}${nc(`works:${w.id}`)}">${head}<div class="cr-more">${body}</div></div>`;
}

/** Works: one gathering crew and one conversion works per old age, each running on its own. On the Crew tab beside the
 *  hirelings since 2026-12-14 (it was Camp's), so everything that works for you is in one place. */
export function renderWorks(): string {
  const shown = worksShown(state);
  if (!shown.length) return '';
  const built = shown.filter((w) => state.works?.[w.id]), rest = shown.filter((w) => !state.works?.[w.id]);
  const busy = built.filter((w) => !worksStalled(state, w.id)).length;
  return `<p class="hint">Works make a little of everything from ages two behind you, on their own. They stop at the amount you keep of each thing. Tap a thing on a card to change it. Raw materials are only used above half a store.</p>
    ${built.length ? `<div class="section-label">Your works</div><div class="cr-sum">${built.length} built, ${busy} making something now</div>${built.map(worksCard).join('')}` : ''}
    ${rest.length ? `<div class="section-label">Not built yet</div>${rest.map(worksCard).join('')}` : ''}`;
}
