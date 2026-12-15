// Round badges in the Masterwork's style (2026-12-15; docs/mockups/ui-style.html): a ring in pieces round a tinted
// picture, molten metal rising behind it, and a struck medal once it's finished. Used for skills, diaries, trophies,
// projects and the current job.
import type { ItemId } from '../core/data';
import { METAL_TINT, itemGlyph, uiGlyph, type UiIcon } from './icons';

/** A hex colour mixed toward white (255) or black (0). */
export const mix = (hex: string, to: number, a: number): string =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - a) + to * a).toString(16).padStart(2, '0')).join('');

// Gradients and clips live in one drawing at the top of the page, made the first time each is needed. Inside each badge
// they'd share ids with copies in panels a phone hides, and a hidden gradient paints nothing.
const made = new Set<string>();
let defs: SVGDefsElement | null = null;
function def(id: string, markup: string): string {
  if (!made.has(id)) {
    made.add(id);
    if (!defs) {
      const holder = document.createElement('div');
      holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs></defs></svg>';
      defs = holder.querySelector('defs')!;
      document.body.prepend(holder.firstElementChild!);
    }
    defs.insertAdjacentHTML('beforeend', markup);
  }
  return `url(#${id})`;
}
/** A struck disc's shine, and molten metal's depth, in a colour. */
export const shine = (c: string): string => def(`mg-${c.slice(1)}`, `<radialGradient id="mg-${c.slice(1)}" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="${mix(c, 255, 0.55)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, 0, 0.5)}"/></radialGradient>`);
export const molten = (c: string): string => def(`ml-${c.slice(1)}`, `<linearGradient id="ml-${c.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, 255, 0.35)}"/><stop offset="1" stop-color="${mix(c, 0, 0.35)}"/></linearGradient>`);
const roundClip = (): string => def('mc', '<clipPath id="mc"><circle r="28"/></clipPath>');
const levelClip = (pct: number): string => def(`mv-${pct}`, `<clipPath id="mv-${pct}"><rect x="-40" width="80" height="90" y="${30 - pct * 0.6}"/></clipPath>`);

export const WAVE = 'M-40 0q8.5 -4 17 0t17 0t17 0t17 0t17 0t17 0V80H-40Z';
const R = 34.6;
const pt = (t: number): string => { const x = t * 2 * Math.PI - Math.PI / 2; return `${(Math.cos(x) * R).toFixed(1)} ${(Math.sin(x) * R).toFixed(1)}`; };
const arc = (a: number, b: number): string => (b - a > 0.999 ? `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}` : `M${pt(a)}A${R} ${R} 0 ${b - a > 0.5 ? 1 : 0} 1 ${pt(b)}`);

export interface MedalOpts { /** Each ring piece, 0 to 1. */ segs?: number[]; /** How high the metal stands, 0 to 1. */ fill?: number; /** Finished: a struck medal. */ done?: boolean; /** Not found yet: a faint question mark. */ off?: boolean }
/** One badge. Progress is rounded to whole percents, so a page isn't redrawn for a change no one can see. */
export function medal([glyph, colour]: [string, string], o: MedalOpts = {}): string {
  const c = colour.startsWith('#') ? colour : '#8fa3ac';
  const segs = o.segs ?? [];
  const q = segs.length, gap = q > 1 ? 0.07 : 0;
  const fill = Math.round((o.fill ?? 0) * 100);
  let s = `<svg class="medal" viewBox="-38 -38 76 76" aria-hidden="true"><circle class="md-well" r="29"/>`;
  segs.forEach((p0, i) => {
    const p = p0 >= 1 ? 1 : Math.floor(Math.max(0, p0) * 100) / 100;
    const a = (i + gap) / q, b = (i + 1 - gap) / q;
    s += `<path class="md-track" d="${arc(a, b)}"/>`;
    if (p > 0) s += `<path class="md-ring" d="${arc(a, a + (b - a) * p)}" stroke="${c}"/>`;
  });
  const use = (style: string, extra = '') => `<use href="#g-${o.off ? 'uncertainty' : glyph}" x="-16" y="-16" width="32" height="32" style="${style}"${extra}/>`;
  if (o.done) {
    s += `<circle r="28.5" fill="${shine(c)}"/>`;
    for (let i = 0; i < 16; i++) s += `<circle cx="${(Math.cos(i * Math.PI / 8) * 24.5).toFixed(1)}" cy="${(Math.sin(i * Math.PI / 8) * 24.5).toFixed(1)}" r="1.1" fill="${mix(c, 0, 0.55)}"/>`;
    return `${s}<g transform="translate(.8 1)">${use(`color:${mix(c, 255, 0.6)};opacity:.4`)}</g>${use(`color:${mix(c, 0, 0.64)}`)}</svg>`;
  }
  if (fill > 0) s += `<g clip-path="${roundClip()}"><g transform="translate(0 ${30 - fill * 0.6})"><path class="md-wave" d="${WAVE}" fill="${molten(c)}"/></g></g>`;
  s += o.off ? use('color:var(--md-off)') : `<g class="md-pic">${use(`color:${c}`)}</g>`;
  if (fill > 0) s += use('color:#0e1a20', ` clip-path="${levelClip(fill)}"`);
  return `${s}</svg>`;
}
/** A 0-to-1 share as ten ring pieces (a level, a layer). */
export const tenths = (p: number): number[] => [...Array(10)].map((_, i) => Math.max(0, Math.min(1, p * 10 - i)));
export const itemMedal = (id: ItemId, o?: MedalOpts): string => medal(itemGlyph(id), o);
export const uiMedal = (id: UiIcon, o?: MedalOpts): string => medal(uiGlyph(id), o);

/** The picture and colour of each area, the same ones the star's discs carry where they share a place. */
export const AREA_GLYPH: Record<number, [string, string]> = {
  1: ['mining', METAL_TINT.bronze], 2: ['coal-pile', '#9a9ca2'], 3: ['stone-path', METAL_TINT.steel], 4: ['compass', METAL_TINT.titanium], 5: ['double-fish', METAL_TINT.cobalt],
  6: ['moon', METAL_TINT.mithril], 7: ['crystal-growth', METAL_TINT.adamantine], 8: ['log', '#8d7a68'], 9: ['rune-stone', METAL_TINT.orichalcum], 10: ['mineral-heart', '#e0603a'],
};

/** A material line: picture, name, how many of how many, and a thin bar in its colour. */
export function matRow(glyph: [string, string], name: string, have: number, need: number, each = ''): string {
  const c = glyph[1], ok = have >= need;
  const n = (x: number) => Math.floor(x + 1e-6).toLocaleString('en-US');
  return `<div class="mat"><svg class="gi" style="color:${c}" aria-hidden="true"><use href="#g-${glyph[0]}"/></svg><span>${name}</span><span class="${ok ? 'good' : 'meta'}">${n(Math.min(have, need))} / ${n(need)}</span>
    <span class="bar"><i style="width:${(Math.min(1, have / need) * 100).toFixed(1)}%;background:${c}"></i></span>${each ? `<span class="mat-each meta">${each}</span>` : ''}</div>`;
}
/** Keep the endless animations (waves, the star's rim) in step across a redraw, so they don't jump back to the start. */
export function steadyAnimations(el: HTMLElement): void {
  if (!el.querySelector('.md-wave, .mw-wheel, .plan')) return;
  for (const a of el.getAnimations?.({ subtree: true }) ?? []) if (a.effect?.getTiming().iterations === Infinity) a.startTime = 0;
}
