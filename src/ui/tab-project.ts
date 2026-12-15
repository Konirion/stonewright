// An age project's card (Town, Projects): its drawing, which goes up stage by stage, what the next stage takes, and the
// work on the one under way. The drawings come from docs/mockups/age-projects.html (export-project-art.mjs). Rules in
// core/staged.ts.
import type { ProjectDef, ProjectId } from '../core/data';
import { itemName } from '../core/data';
import { canAfford, have } from '../core/engine';
import { STAGES, projectNeed, raisedOf, stagesDone, underWay, workLeft, workShare, workWords } from '../core/staged';
import { btn, hm, ordered } from './helpers';
import { itemGlyph, uiGlyph } from './icons';
import { matRow } from './medal';
import ART from './project-art.json';
import { state } from './store';

/** [path, colour, line detail, 1 = behind everything]. An 8-digit colour is shading: no outline of its own. */
type Shape = [string, string, string?, number?];
interface Art { back: [number, string][]; under: string; done: string; front: string; color: string; stages: { box: number[]; ruinBack: string; ruinFront: string; shapes: Shape[] }[] }
const artOf = (id: ProjectId): Art => (ART as unknown as Record<string, Art>)[id];

const DEFS = '<defs><radialGradient id="glow"><stop offset="0" stop-color="#ffc46b" stop-opacity=".75"/><stop offset="1" stop-color="#ffc46b" stop-opacity="0"/></radialGradient><radialGradient id="puff"><stop offset="0" stop-color="#c9d4d9" stop-opacity=".38"/><stop offset="1" stop-color="#c9d4d9" stop-opacity="0"/></radialGradient></defs>';
const GRID = Array.from({ length: 17 }, (_, i) => `<path d="M${20 + i * 20} 0V214" stroke="#1b3440" stroke-width="${(20 + i * 20) % 100 ? 0.5 : 1}"/>`).join('')
  + Array.from({ length: 10 }, (_, i) => `<path d="M0 ${14 + i * 20}H360" stroke="#1b3440" stroke-width=".5"/>`).join('');

const drawn = new Map<ProjectId, { at: number; svg: string }>();
/** The drawing with `at` stages up, in steps of a hundredth so it's only drawn again when you could see it. */
export function projectArt(id: ProjectId, label: string): string {
  const at = Math.floor(stagesDone(state, id) * 100 + 1e-6) / 100;
  const was = drawn.get(id);
  if (was?.at === at) return was.svg;
  const a = artOf(id);
  const repair = workWords(id)[1] !== 'built' || id === 'ashRoad'; // starts as a ruin or a wild place: the plan shows fainter
  const up = (i: number) => Math.max(0, Math.min(1, at - i));
  const ruin = (k: 'ruinBack' | 'ruinFront') => a.stages.map((x, i) => (x[k] && up(i) < 1 ? `<g opacity="${(1 - up(i)).toFixed(2)}">${x[k]}</g>` : '')).join('');
  let s = `<svg class="plan" viewBox="0 0 360 214" role="img" aria-label="${label}">${DEFS}${GRID}${[...a.back].reverse().find(([from]) => at >= from)![1]}${ruin('ruinBack')}${at >= 5 ? a.under : ''}`;
  const clips = a.stages.map((x, i) => {
    const f = up(i);
    if (f <= 0 || f >= 1) return '';
    // A stage goes up as one piece: from the ground, or from the left bank for long low parts like a deck.
    const [x0, y0, w, h] = x.box, wide = w > 5 * h;
    return `<clipPath id="up-${id}-${i}"><rect x="${x0}" y="${wide ? y0 : y0 + h * (1 - f)}" width="${wide ? w * f : w}" height="${wide ? h : h * f}"/></clipPath>`;
  }).join('');
  s += clips;
  for (const behind of [1, undefined]) a.stages.forEach((x, i) => {
    const f = up(i);
    x.shapes.forEach(([d, c, lines, z], j) => {
      if ((z ?? undefined) !== behind) return;
      const shade = c.length > 7, key = `${id}-${i}-${j}`;
      if (f < 1 && !shade) s += `<path d="${d}" fill="none" stroke="${f > 0 ? '#9fd0e4' : '#4f7688'}" stroke-width="${f > 0 ? 1 : 0.8}" stroke-dasharray="4 3" opacity="${i > Math.floor(at) ? (repair ? 0.22 : 0.4) : repair && !f ? 0.6 : 1}"/>`;
      if (f <= 0) return;
      const body = `<path d="${d}" fill="${c}" fill-rule="evenodd"${shade ? '' : ' stroke="#0e171c" stroke-opacity=".45" stroke-width=".8"'}/>${lines ? `<clipPath id="ln-${key}"><path d="${d}"/></clipPath><path d="${lines}" clip-path="url(#ln-${key})" fill="none" stroke="#0e171c" stroke-opacity=".32" stroke-width=".9"/>` : ''}`;
      s += f < 1 ? `<g clip-path="url(#up-${id}-${i})">${body}</g>` : body;
    });
  });
  s += `${ruin('ruinFront')}${at >= 5 ? a.done : ''}${a.front}</svg>`;
  drawn.set(id, { at, svg: s });
  return s;
}

/** The project's card. `extra`: the lines under the list (a nudge, Make what's missing). */
export function stagedCard(p: ProjectDef, name: string, lock: string | null, cls: string, extra: string): string {
  const all = STAGES[p.id]!, art = artOf(p.id), [verb, built] = workWords(p.id);
  const r = raisedOf(state, p.id), on = underWay(state, p.id);
  const working = on && state.job?.kind === 'raise' && state.job.project === p.id;
  const done = stagesDone(state, p.id), pct = Math.floor(workShare(state, p.id) * 100);
  const bars = all.map((x, i) => `<div class="${i === r.stage ? 'now' : ''}"><span class="bar"><i style="width:${(Math.max(0, Math.min(1, done - i)) * 100).toFixed(0)}%;background:${art.color}"></i></span>${x.name}</div>`).join('');
  const now = all[r.stage];
  const left = now.secs - (r.t ?? 0);
  // What to bring: this stage's things, or the next one's while you work.
  const ahead = r.stage + (on ? 1 : 0), next = all[ahead];
  const need = projectNeed(state, p);
  const mats = next ? `${need.crowns ? matRow(uiGlyph('crown'), 'Crowns', state.crowns, need.crowns) : ''}${ordered(need.items).map(([k, v]) => matRow(itemGlyph(k), itemName(k, 2), have(state, k), v)).join('')}` : '';
  const ok = !lock && (on || (state.crowns >= need.crowns && canAfford(state, need.items)));
  const work = on ? `<div class="stage-work"><div class="job-row-label"><span>${p.id === 'oldWay' ? 'Working on' : verb} the ${now.name.toLowerCase()}</span><span class="meta">${hm(Math.max(60, left))} left</span></div><div class="bar big"><i style="width:${(((r.t ?? 0) / now.secs) * 100).toFixed(1)}%;background:${art.color}"></i></div></div>` : '';
  const go = working ? btn('stop', 'Stop') : on ? btn(`project:${p.id}`, 'Carry on', { primary: true }) : btn(`project:${p.id}`, 'Put it all in and start', { disabled: !ok, primary: ok });
  return `<div class="row age-proj${cls}"><div><div class="board-head"><div class="name">${name}</div><span class="meta">${pct}% ${built}</span></div>${projectArt(p.id, `${p.name}, ${pct}% ${built}`)}
    <div class="stages">${bars}</div><div class="meta">${p.desc}</div>${work}
    ${next ? `<div class="stage-head">${on ? 'Next stage' : `Stage ${ahead + 1} of ${all.length}`}: ${next.name}</div>${mats}` : ''}
    <div class="meta">${on ? `${hm(Math.max(60, workLeft(state, p.id)))} of work left in all.${next ? ' If you have what the next stage takes when this one ends, you carry straight on.' : ''}` : `${hm(now.secs)} of your own work, which carries on while you're away. Everything goes in at once.`}</div>
    ${lock ? `<div class="lock">${lock}</div>` : ''}${extra}<div class="mw-go">${go}</div></div></div>`;
}
