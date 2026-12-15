// The Masterwork's page (Town, 2026-12-15; docs/mockups/masterwork.html): the old smiths' star, its eight discs and its
// heart, and the work you put into the one you've picked. Rules in core/star.ts.
import { DISCS, HEART, STAR_LAYERS, discDone, discLayer, discLeft, discLock, discShare, discsDone, heartLock, layerGoal, nextPart, partIn } from '../core/star';
import { METALS, itemName } from '../core/data';
import { have } from '../core/engine';
import { METAL_TINT, itemGlyph, uiGlyph } from './icons';
import { btn, fmt } from './helpers';
import { WAVE, matRow, mix, molten, shine } from './medal';
import { state, ui } from './store';

const R = 139, r = 32;
const at = (i: number, d: number): [string, string] => { const a = ((i * 45 - 90) * Math.PI) / 180; return [(Math.cos(a) * d).toFixed(1), (Math.sin(a) * d).toFixed(1)]; };
const tint = (d: number): string => (DISCS[d].metal === 'iron' ? '#9a9ca2' : METAL_TINT[DISCS[d].metal as 'bronze']);
const hm = (s: number): string => { const m = Math.round(s / 60); return s < 60 ? `${Math.round(s)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 && m < 600 ? ` ${m % 60} min` : ''}`; };
/** Whole percents, so the drawing only changes when you could see it. */
const share = (d: number): number => { const p = discShare(state, d); return p >= 1 ? 1 : Math.floor(p * 100) / 100; };
const ring = (rad: number, p: number, stroke: string, w: number): string => {
  const c = 2 * Math.PI * rad;
  return p > 0 ? `<circle r="${rad}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" transform="rotate(-90)" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}"/>` : '';
};

/** The disc you're looking at (8 is the heart): the one you picked, the one you're working, or the first unfinished. */
function selected(): number {
  if (ui.disc !== undefined) return ui.disc;
  if (state.job?.kind === 'star') return state.job.disc;
  const i = DISCS.findIndex((_, d) => !discDone(state, d));
  return i < 0 ? 8 : i;
}

/** The star itself. Every disc fills with its metal, sends it down an arm to the star, and is struck once it's full. */
function wheel(sel: number, home: boolean): string {
  const P = DISCS.map((_, d) => share(d));
  const x = state.legacy.star!;
  const heart = (x.stones / HEART.stones + x.crowns / HEART.crowns) / 2;
  const nd = P.filter((p) => p >= 1).length, all = nd === DISCS.length, fin = !!x.done;
  let s = `<svg class="mw-wheel${fin ? ' fin' : ''}" viewBox="-200 -200 400 400" role="group" aria-label="Eight metal discs around a star"><defs>
    <radialGradient id="mw-glow"><stop offset="0" stop-color="#ffcf8a" stop-opacity=".9"/><stop offset=".35" stop-color="#e0603a" stop-opacity=".35"/><stop offset="1" stop-color="#e0603a" stop-opacity="0"/></radialGradient>
    <radialGradient id="mw-beam" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="188"><stop offset=".2" stop-color="#ffe9c4" stop-opacity=".75"/><stop offset="1" stop-color="#ffe9c4" stop-opacity="0"/></radialGradient>
    <radialGradient id="mw-gem" cx=".38" cy=".3"><stop offset="0" stop-color="#ffd9a0"/><stop offset=".45" stop-color="#ef7a42"/><stop offset="1" stop-color="#8f2d18"/></radialGradient>
    <filter id="mw-blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter><clipPath id="mw-disc"><circle r="${r - 3.5}"/></clipPath>
    ${P.map((p, i) => `<clipPath id="mw-lv${i}"><rect x="-40" width="80" height="90" y="${(r + 6 - p * (2 * r + 4)).toFixed(1)}"/></clipPath><clipPath id="mw-ray${i}"><circle r="${p > 0 ? 26 + p * 60 : 0}"/></clipPath>`).join('')}</defs>`;
  for (let k = 0; k < 46; k++) { const a = k * 2.399, d = 62 + ((k * 53) % 135); s += `<circle${k % 3 ? '' : ` class="mw-tw" style="animation-delay:${-k * 0.7}s"`} cx="${(Math.cos(a) * d).toFixed(1)}" cy="${(Math.sin(a) * d).toFixed(1)}" r="${k % 5 ? 0.7 : 1.2}" fill="#cfe2ea" opacity=".45"/>`; }
  s += '<g class="mw-rim"><circle r="191" fill="none" stroke="#3b515c"/><circle r="183" fill="none" stroke="#3b515c" stroke-width=".6"/>';
  for (let k = 0; k < 96; k++) { const a = (k * Math.PI) / 48, l = k % 12 ? 186.8 : 183; s += `<line x1="${(Math.cos(a) * l).toFixed(1)}" y1="${(Math.sin(a) * l).toFixed(1)}" x2="${(Math.cos(a) * 190).toFixed(1)}" y2="${(Math.sin(a) * 190).toFixed(1)}" stroke="${k % 12 ? '#4b6470' : '#cfa94a'}"/>`; }
  s += `</g>${ring(195, (P.reduce((a, b) => a + b, 0) + heart) / 9, '#cfa94a', 2.4)}<circle r="${R}" fill="none" stroke="#31464f" stroke-dasharray="2 5"/>`;
  const glow = fin ? 0.95 : all ? 0.35 + 0.4 * heart : nd * 0.03;
  if (glow) s += `<circle r="112" fill="url(#mw-glow)" opacity="${glow.toFixed(2)}"/>`;
  if (fin) s += P.map((_, i) => `<path class="mw-bm" style="animation-delay:${-i * 0.6}s" d="M0 0L${at(i - 0.12, 190)}L${at(i + 0.12, 190)}Z" fill="url(#mw-beam)" opacity=".7"/>`).join('');
  P.forEach((p, i) => {
    const [a, b] = at(i, 86), [c, d] = at(i, R - r - 5);
    s += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#263a44" stroke-width="4" stroke-linecap="round"/>`;
    if (p > 0) s += `<line x1="${c}" y1="${d}" x2="${a}" y2="${b}" stroke="${tint(i)}" stroke-width="2.4" stroke-linecap="round"${p >= 1 ? ' class="mw-flow"' : ` stroke-dasharray="${(16 * p).toFixed(1)} 99"`}/>`;
  });
  P.forEach((p, i) => {
    const t = at(i, 84), A = at(i - 0.5, 31), B = at(i + 0.5, 31), c = tint(i);
    const half = (u: string, v: string) => `<path d="M0 0L${A}L${t}Z" fill="${u}"/><path d="M0 0L${B}L${t}Z" fill="${v}"/>`;
    s += `${half('#1c2d36', '#16252d')}<path d="M0 0L${A}L${t}L${B}Z" fill="none" stroke="#49606b" stroke-width=".8"/>${p > 0 ? `<g clip-path="url(#mw-ray${i})">${half(mix(c, 255, 0.3), mix(c, 0, 0.3))}</g>` : ''}`;
  });
  const tap = (i: number, label: string) => (home ? ` data-act="disc:${i}" tabindex="0" role="button" aria-label="${label}"` : '');
  s += `<g class="mw-tap${sel === 8 ? ' on' : ''}"${tap(8, `The heart, ${Math.round(heart * 100)}%`)}><circle class="mw-sel" r="33"/><circle r="26" fill="#0d171c" stroke="#5b737e"/>${ring(26, heart, '#ef7a42', 3)}
    <g class="${all ? 'mw-pulse' : ''}" opacity="${fin ? 1 : all ? (0.45 + 0.55 * heart).toFixed(2) : 0.12}"><path d="M0 -17L12 -9L14 4L0 18L-14 4L-12 -9Z" fill="url(#mw-gem)"/><path d="M0 -17L4 -4L14 4M0 -17L-4 -4L-14 4M-4 -4L4 -4L0 18Z" fill="none" stroke="#ffe2b8" stroke-width=".8" opacity=".75"/></g></g>`;
  P.forEach((p, i) => {
    const [X, Y] = at(i, R), c = tint(i), done = p >= 1;
    const pic = (style: string, y = -15.5, extra = '') => `<use href="#g-${DISCS[i].icon}" x="-15.5" y="${y}" width="31" height="31" style="${style}"${extra}/>`;
    s += `<g transform="translate(${X} ${Y})"><g class="mw-tap${sel === i ? ' on' : ''}"${tap(i, `${DISCS[i].name}, ${METALS[i].name}, ${Math.round(p * 100)}%`)}><circle class="mw-sel" r="${r + 7.5}"/>`;
    if (done) {
      s += `<circle r="${r + 3}" fill="${c}" filter="url(#mw-blur)" opacity=".5"/><circle r="${r}" fill="#101c22"/><circle r="${r - 2.5}" fill="${shine(c)}"/>`;
      for (let k = 0; k < 16; k++) s += `<circle cx="${(Math.cos((k * Math.PI) / 8) * (r - 6.5)).toFixed(1)}" cy="${(Math.sin((k * Math.PI) / 8) * (r - 6.5)).toFixed(1)}" r="1.15" fill="${mix(c, 0, 0.55)}"/>`;
      s += pic(`color:${mix(c, 255, 0.6)};opacity:.35`, -14.7) + pic(`color:${mix(c, 0, 0.62)}`);
    } else {
      s += `<circle r="${r}" fill="#101c22" stroke="#31464f"/>`;
      if (p > 0) s += `<g clip-path="url(#mw-disc)"><g transform="translate(0 ${(r + 4 - p * (2 * r + 4)).toFixed(1)})"><path class="md-wave" d="${WAVE}" fill="${molten(c)}"/><path class="md-wave back" d="${WAVE}" fill="${mix(c, 255, 0.4)}" opacity=".25"/></g></g>`;
      s += pic(`color:${mix(c, 255, 0.25)};opacity:${home ? 0.85 : 0.35}`);
      if (p > 0) s += pic('color:#0e1a20', -15.5, ` clip-path="url(#mw-lv${i})"`);
    }
    s += `<circle r="${r + 0.5}" fill="none" stroke="#263a44" stroke-width="3"/>${ring(r + 0.5, p, mix(c, 255, 0.2), 3)}<g stroke="#101c22" stroke-width="1.5">`;
    for (let k = 0; k < STAR_LAYERS; k++) { const a = ((k * 36 - 90) * Math.PI) / 180; s += `<line x1="${(Math.cos(a) * (r - 1.5)).toFixed(1)}" y1="${(Math.sin(a) * (r - 1.5)).toFixed(1)}" x2="${(Math.cos(a) * (r + 2.5)).toFixed(1)}" y2="${(Math.sin(a) * (r + 2.5)).toFixed(1)}"/>`; }
    s += '</g></g></g>';
  });
  return `${s}</svg>`;
}

const title = ([g, c]: [string, string], name: string, meta: string): string =>
  `<div class="mw-title"><svg class="gi" style="color:${c}" aria-hidden="true"><use href="#g-${g}"/></svg><div><h3>${name}</h3><div class="meta">${meta}</div></div></div>`;
const boon = (c: string, head: string, text: string): string => `<div class="mw-boon" style="border-color:${c}"><b>${head}</b><br>${text}</div>`;

function heartCard(): string {
  const x = state.legacy.star!, lock = heartLock(state);
  return `${title(['mineral-heart', '#e0603a'], 'The heart', x.done ? '<span class="good">Finished</span>' : lock ? lock : 'Ready to fill')}
    <p>Heartstones from the bottom of the mountain, set in the middle of the star.</p>
    ${matRow(['mineral-heart', '#e0603a'], 'Heartstones', x.stones, HEART.stones)}${matRow(uiGlyph('crown'), 'Crowns', x.crowns, HEART.crowns)}
    ${x.done ? '' : '<p class="meta">It also needs every gear set in the trophy hall, the Last Seam diary and Crafting 90. You can put these in a little at a time.</p>'}
    ${boon('#ef7a42', x.done ? 'It is set' : 'When it\'s set', 'The Masterwork is finished, and so is the story. You earn the title Stonewright and 30 Legacy.')}
    ${x.done ? '' : `<div class="mw-go">${btn('heart:stones', 'Put in heartstones', { disabled: !!lock || x.stones >= HEART.stones || have(state, 'heartstone') < 1 })}${btn('heart:crowns', 'Put in crowns', { disabled: !!lock || x.crowns >= HEART.crowns || state.crowns < 1 })}</div>`}`;
}

/** "Working in a teak plank", "Working in 10 bronze rivets". */
export function workingIn(d: number, part = 0): string {
  const p = DISCS[d].parts[part], name = itemName(p.item, p.lot).toLowerCase();
  return `Working in ${p.lot > 1 ? p.lot : /^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
}

function discCard(d: number): string {
  const D = DISCS[d], c = tint(d), done = discDone(state, d), metal = METALS[d].name;
  const boonRow = boon(c, done ? 'You have' : 'When it\'s finished', `Smelting and forging ${metal.toLowerCase()} is 5% faster, in this run and every later one.`);
  const head = title([D.icon, c], D.name, `${metal} disc · ${done ? '<span class="good">finished</span>' : `${Math.floor(discShare(state, d) * 100)}%`}`);
  if (done) return `${head}<p>${D.desc}</p>${boonRow}`;
  const working = state.job?.kind === 'star' && state.job.disc === d;
  const j = working && state.job?.kind === 'star' ? state.job : null;
  const lock = discLock(state, d), k = discLayer(state, d), next = nextPart(state, d);
  const now = j ? `<div class="mw-now"><div class="job-row-label"><span>${j.wait ? 'Waiting for your hirelings to bring more' : workingIn(d, j.part)}</span><span data-step-label></span></div><div class="bar big"><i data-step style="background:${c}"></i></div></div>` : '';
  const mats = D.parts.map((p, i) => {
    const goal = layerGoal(state, d, i);
    const left = Math.max(0, goal - partIn(state, d, i));
    return matRow(itemGlyph(p.item), itemName(p.item, 2), partIn(state, d, i), p.qty,
      `${left > 0.5 ? `${fmt(left)} more for this layer, you have ${fmt(have(state, p.item))}` : 'Enough for this layer'} · ${p.lot > 1 ? `${p.lot} at a time, ${hm(p.secs)}` : `${hm(p.secs)} each`}`);
  }).join('');
  const deed = state.legacy.star!.deeds[d];
  const short = !lock && 'short' in next ? `<div class="lock">You need more ${next.short.map((x) => itemName(x, 2).toLowerCase()).join(' and ')}</div>` : lock ? `<div class="lock">${lock}</div>` : '';
  return `${head}<p>${D.desc}</p>${now}<h4>Layer ${k + 1} of ${STAR_LAYERS}</h4>${mats}
    <p class="meta">${hm(discLeft(state, d))} of work left. Nothing speeds it up, hirelings can't do it, and it carries on while you're away.</p>
    <h4>Before the last layer</h4>${matRow(uiGlyph('quest'), D.deed.label, deed, D.deed.goal, D.deed.away)}
    ${boonRow}${short}<div class="mw-go">${working ? btn('stop', 'Stop') : btn(`disc-work:${d}`, partIn(state, d, 0) > 0 ? 'Carry on working' : 'Start work', { primary: !lock && 'part' in next, disabled: !!lock || 'short' in next })}</div>`;
}

/** The whole page, or '' until the star has been found. */
export function renderStar(): string {
  const x = state.legacy.star;
  if (!x) return '';
  const sel = x.home ? selected() : -1;
  const n = discsDone(state);
  const cap = !x.home ? 'A bare star under the ash, with eight empty rings around it.'
    : x.done ? 'The star stands in the town square, finished.'
      : n === DISCS.length ? 'All eight discs are in place. The star needs its heart.'
        : 'The old smiths\' unfinished star, brought home from Emberfall. Tap a disc to see what it needs. What you put in stays through every retirement.';
  const side = !x.home ? `${title(['rune-stone', METAL_TINT.orichalcum], 'The unfinished star', 'Found at Emberfall')}
    <p>Behind the relit forge you find the last thing the old smiths made, and never finished: a star with eight empty rings, one for each metal.</p>
    <p>It is too heavy to carry. When you next retire, the town brings it home and stands it in the square. You can start work on it in your next run.</p>
    ${boon(METAL_TINT.orichalcum, 'It stays for good', 'The star, and everything you put into it, carries over through every retirement.')}
    <div class="mw-go"><button data-act="go:journal:legacy|">Look at retiring</button></div>` : sel === 8 ? heartCard() : discCard(sel);
  return `<div class="mw"><div class="mw-card"><div class="board-head"><h3>The Masterwork</h3><span class="meta">${!x.home ? 'Found' : x.done ? 'Finished' : `${n} of ${DISCS.length} discs`}</span></div>
    <div class="mw-stage">${wheel(sel, x.home)}</div><p class="meta">${cap}</p></div><div class="mw-card">${side}</div></div>`;
}
