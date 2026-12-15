// The Crew tab's Works page: crews and works for old ages, which run with no hireling.
import { gi, ic } from './icons';
import { METALS, itemName } from '../core/data';
import { canAfford } from '../core/engine';
import { areaName } from '../core/explore';
import { btn, costHtml, fmt, optToggle } from './helpers';
import { nc, nt } from './reveals';
import { state } from './store';
import { keepText } from './stock-sheet';
import { WORKS_STEP, worksCost, worksLock, worksParts, worksShown, worksStalled } from '../core/works';

/** Works: one gathering crew and one conversion works per old age, each running on its own. On the Crew tab beside the
 *  hirelings since 2026-12-14 (it was Camp's), so everything that works for you is in one place. */
export function renderWorks(): string {
  const shown = worksShown(state);
  if (!shown.length) return '';
  const rows = shown.map((w) => {
    const b = state.works?.[w.id];
    const lock = worksLock(state, w.id);
    const cost = worksCost(state, w.id);
    if (!b) {
      return `<div class="row${nc(`works:${w.id}`)}"><div><div class="name">${gi('camp')} ${w.name}${nt(`works:${w.id}`)}</div>
        <div class="meta">${w.kind === 'gather' ? `Gathers in ${areaName(w.rung)} by itself` : `Smelts, forges and saws ${METALS[w.rung - 1].name.toLowerCase()}-age goods by itself, with its own fuel`}, about half as fast as a new hireling. No wage, no food.</div>
        <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
        ${btn(`works:${w.id}`, 'Build', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
    }
    const why = worksStalled(state, w.id);
    const parts = worksParts(state, w.id).map((p) => `<button class="wk-part${p.why || why ? ' off' : ''}" data-act="stock:${p.item}" aria-label="${itemName(p.item, 2)}: ${keepText(p.item)}. Change how many to keep">${ic(p.item)}<span>${itemName(p.item, 2)} <small>${keepText(p.item)}</small></span><span>${!b.on ? 'Off' : p.why ?? `+${fmt(p.perHour, p.perHour < 10 ? 1 : 0)} an hour`}</span></button>`).join('');
    return `<div class="row"><div><div class="name">${gi('camp')} ${w.name} <span class="meta">· level ${b.level}</span></div>
      ${why ? `<div class="meta"><span class="warn">${why}</span></div>` : ''}<div class="wk-parts">${parts}</div>
      ${optToggle(`workson:${w.id}`, b.on, 'Running', 'Switch it off when you need the raw items yourself.')}
      <div class="meta">Next level: ${Math.round(WORKS_STEP * 100)}% more of its base rate</div><div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`works:${w.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  }).join('');
  return `<p class="hint">Works make a little of everything from ages two behind you, on their own. They stop at the amount you keep of each thing. Tap one to change it. Raw materials are only used above half a store.</p>${rows}`;
}
