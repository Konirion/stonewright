// Visual effects: rising XP numbers while you work, and a burst when a skill levels up.
// They live in their own layer on <body>, so the render loop's redraws never cut an animation short.
import { SKILLS, SkillId } from '../core/data';
import { level } from '../core/engine';
import type { GameState } from '../core/state';

const KEY = 'stonewright.fx';
/** XP numbers are on unless the viewer turned them off (a per-device choice, so it lives in the browser). */
export function fxOn(): boolean {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function toggleFx(): void {
  try { localStorage.setItem(KEY, fxOn() ? 'off' : 'on'); } catch { /* private mode: stays on */ }
}

/** Gains are gathered for this long and shown as one number per skill, so fast actions don't flood the screen. */
const BATCH_S = 0.6;
/** A frame longer than this is catch-up (a background tab, time away): the away summary covers it, so no effects. */
const CATCH_UP_S = 2;

let layer: HTMLElement | null = null;
let prevXp: Partial<Record<SkillId, number>> | null = null;
let prevLv: Partial<Record<SkillId, number>> = {};
const pending: Partial<Record<SkillId, number>> = {};
let since = 0;

function host(): HTMLElement {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  return layer;
}

function spawn(cls: string, html: string, ms: number, offset = 0): void {
  const el = document.createElement('div');
  el.className = cls;
  if (offset) el.style.marginTop = `${offset}px`;
  el.innerHTML = html;
  host().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

/** Call once a frame after the game advances. */
export function trackFx(s: GameState, dt: number): void {
  const xp = Object.fromEntries(SKILLS.map((k) => [k.id, s.xp[k.id] ?? 0])) as Record<SkillId, number>;
  const lv = Object.fromEntries(SKILLS.map((k) => [k.id, level(s, k.id)])) as Record<SkillId, number>;
  const quiet = !prevXp || dt > CATCH_UP_S || !fxOn() || document.hidden;
  if (!quiet) {
    for (const k of SKILLS) {
      const gain = xp[k.id] - (prevXp![k.id] ?? 0);
      if (gain > 0) pending[k.id] = (pending[k.id] ?? 0) + gain;
      if (lv[k.id] > (prevLv[k.id] ?? lv[k.id])) levelUp(k.name, lv[k.id]);
    }
    since += dt;
    if (since >= BATCH_S) flush();
  } else {
    for (const k of Object.keys(pending) as SkillId[]) delete pending[k];
    since = 0;
  }
  prevXp = xp;
  prevLv = lv;
}

function flush(): void {
  since = 0;
  const gains = (Object.entries(pending) as [SkillId, number][]).filter(([, g]) => g >= 0.5);
  gains.forEach(([id, g], i) => {
    const name = SKILLS.find((k) => k.id === id)!.name;
    // Several at once stack downward, so they don't sit on top of each other.
    spawn('fx-xp', `+${Math.round(g).toLocaleString()} <small>${name}</small>`, 1800, i * 34);
  });
  for (const k of Object.keys(pending) as SkillId[]) delete pending[k];
}

function levelUp(name: string, lv: number): void {
  spawn('fx-level', `<div class="fx-ring"></div><div class="fx-card"><small>Level up</small><b>${name} ${lv}</b></div>`, 2600);
}

/** A project or outpost is built: a gold ring and a card with its name (on unless XP numbers are turned off). */
export function builtFx(name: string): void {
  if (!fxOn()) return;
  spawn('fx-level fx-built', `<div class="fx-ring"></div><div class="fx-card"><small>Built</small><b>${name}</b></div>`, 2600);
}
