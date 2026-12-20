// What's affecting you right now: potion buffs, the ring you wear, and the town's event of the day.
// The header shows them as small chips; tapping one opens this sheet with the details.
import { BUFFS, RINGS, RITES, STRENGTHS, buffTier, type BuffId } from '../core/data';
import { buffEffect, buffSource, riteCost, riteSize, riteStreak, ringEffect } from '../core/engine';
import { EVENTS, eventOn } from '../core/journal';
import { gi } from './icons';
import { fmt, hrs } from './helpers';
import { state, ui } from './store';

const pct = (x: number) => `+${+(x * 100).toFixed(1)}%`;

/** The buffs on, the ring worn and the event running, as short labels for the header chips. */
export function activeEffects(): { buffs: string[]; ring: string | null; event: string | null } {
  const on = (Object.keys(state.buffs) as BuffId[]).filter((b) => buffEffect(state, b) > 0);
  const buffs = on.map((b) => `${BUFFS.find((x) => x.id === b)!.name} ${STRENGTHS[buffSource(state, b)!.tier]}`);
  const r = state.ringOn ? RINGS.find((x) => x.id === state.ringOn)! : null;
  const plus = r ? state.rings[r.id]?.plus ?? 0 : 0;
  const ev = state.event && eventOn(state, state.event.id) ? EVENTS.find((e) => e.id === state.event!.id) : undefined;
  return { buffs, ring: r ? `${r.name}${plus ? ` +${plus}` : ''}` : null, event: ev?.label || null };
}

export function openEffects(): void {
  ui.picker = null; ui.skillSheet = null; ui.myPicker = null; ui.choice = null; ui.help = false;
  ui.effects = true;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

export function renderEffects(): string {
  if (!ui.effects) return '';
  const rows: string[] = [];
  const on = (Object.keys(state.buffs) as BuffId[]).filter((b) => buffEffect(state, b) > 0);
  for (const b of on) {
    const def = BUFFS.find((x) => x.id === b)!;
    const from = buffSource(state, b)!;
    const t = buffTier(from.tier);
    rows.push(`<div class="fx-row"><div>${gi('potion')} <b>${def.name} ${STRENGTHS[from.tier]}</b><div class="meta">${pct(t.effect)} ${def.effect} · about ${hrs((from.left / t.perHour) * 3600)} left${from.plain ? ', from plain doses' : ''}</div></div></div>`);
  }
  if (!on.length && state.buildings.still) rows.push('<p class="meta">No potions on. Switch them on from the Herblore page.</p>');
  if (state.rite && state.riteOk) {
    const x = RITES.find((y) => y.id === state.rite)!;
    rows.push(`<div class="fx-row"><div>${gi('candle')} <b>${x.name}</b><div class="meta">${pct(riteSize(state, x.id) + riteStreak(state))} ${x.effect} · ${fmt(riteCost(state))} crowns each morning</div></div></div>`);
  }
  if (state.ringOn) {
    const r = RINGS.find((x) => x.id === state.ringOn)!;
    const plus = state.rings[r.id]?.plus ?? 0;
    rows.push(`<div class="fx-row"><div>${gi('ring')} <b>${r.name}${plus ? ` +${plus}` : ''}</b><div class="meta">${pct(ringEffect(state, r.effect))} ${r.effect}</div></div></div>`);
  }
  const ev = state.event && eventOn(state, state.event.id) ? EVENTS.find((e) => e.id === state.event!.id) : undefined;
  if (ev?.label) rows.push(`<div class="fx-row"><div>${gi('tabTown')} <b>${ev.label}</b>${ev.msg ? `<div class="meta">${ev.msg} Today only.</div>` : ''}</div></div>`);
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Active effects">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>Active effects</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-list sk-body">${rows.join('') || '<p class="meta">Nothing is affecting you right now.</p>'}</div>
    </div>`;
}
