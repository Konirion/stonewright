// The skills list, the phone skill grid, and the skill details sheet.
import { gi } from './icons';
import { ATTRS, type AttrId, howToTrain, nextUnlockLevels, trainingNow } from '../core/skillinfo';
import { PROJECTS, SKILLS, SkillId } from '../core/data';
import { agilityLevel, shortcutChance, level, leadershipLevel } from '../core/engine';
import { levelProgress, levelFromXp, xpForLevel } from '../core/formulas';
import { SLOTS, queuedJob } from '../core/hirelings';
import { strengthLevel } from '../core/combat';
import { fmt, hrs } from './helpers';
import { jobTitle } from './job';
import { hasNew, ndot, skillOpen, skillView } from './reveals';
import { state, ui } from './store';
export function renderSkills(): string {
  // Skills you haven't discovered yet don't show at all; they appear once their building is up.
  const rows = SKILLS.filter((s) => skillOpen(s.id)).map((s) => {
    const lv = level(state, s.id);
    const on = ui.actionsTab === 'work' && !ui.explorePage && ui.skill === s.id;
    return `<button class="skill skill-nav${on ? ' on' : ''}" data-act="skill:${s.id}" title="${fmt(state.xp[s.id])} XP">
      <span>${s.name}${ndot(hasNew((v) => v === skillView(s.id)))}${levelChip(s.id)}</span><span class="lv"><small class="pct">${pct(s.id)}</small> ${lv}</span>
      <div class="bar"><i data-xp="${s.id}"></i></div></button>`;
  }).join('');
  const lead = `<button class="skill skill-nav attr" data-act="skillinfo:leadership" title="${fmt(state.leadership)} XP"><span>Leadership${levelChip('leadership')}</span><span class="lv"><small class="pct">${pct('leadership')}</small> ${leadershipLevel(state)}</span>
    <div class="bar"><i data-lead></i></div></button>`;
  const agi = `<button class="skill skill-nav${ui.explorePage && ui.actionsTab === 'work' ? ' on' : ''}" data-act="explorepage" title="${fmt(state.agility)} XP · ${(shortcutChance(state) * 100).toFixed(1)}% shortcut chance per trip leg"><span>Agility${ndot(hasNew((v) => v === 'explore'))}${levelChip('agility')}</span><span class="lv"><small class="pct">${pct('agility')}</small> ${agilityLevel(state)}</span>
    <div class="bar"><i data-agi></i></div></button>`;
  const str = `<button class="skill skill-nav attr" data-act="skillinfo:strength" title="${fmt(state.strength)} XP · sets your max hit and adds to your carry"><span>Strength${levelChip('strength')}</span><span class="lv"><small class="pct">${pct('strength')}</small> ${strengthLevel(state)}</span>
    <div class="bar"><i data-str></i></div></button>`;
  return `<h2>Skills</h2><div class="list">${rows}${str}${agi}${lead}</div>`;
}

// What your work trains and how fast: your job, plus your crew (they train Leadership). Worked out like the
// runway: every 15 s, or at once when your job or a hireling's changes.
export let training: { key: string; at: number; r: ReturnType<typeof trainingNow> | null } = { key: '-', at: 0, r: null };
export const strip = (j: unknown) => (j ? JSON.stringify({ ...(j as object), t: 0, phase: 0, resting: 0, short: 0, biting: 0, frenzy: 0, then: 0, foe: 0, wait: 0, eating: 0 }) : '');
export function currentTraining(): ReturnType<typeof trainingNow> | null {
  const key = strip(state.job) + state.hirelings.map((h) => strip(queuedJob(h.job)) + (h.unpaid ? 'u' : '')).join('|');
  const now = performance.now();
  if (key !== training.key || now - training.at > 15_000) training = { key, at: now, r: trainingNow(state) };
  return training.r;
}
export const isAttr = (id: string): id is AttrId => ATTRS.some((a) => a.id === id);
/** A skill's or attribute's name, level and XP. */
export function levelInfo(id: SkillId | AttrId): { name: string; lv: number; xp: number } {
  if (isAttr(id)) {
    const xp = state[id];
    return { name: ATTRS.find((a) => a.id === id)!.name, lv: Math.min(99, levelFromXp(xp)), xp };
  }
  return { name: SKILLS.find((x) => x.id === id)!.name, lv: level(state, id), xp: state.xp[id] };
}
/** XP an hour from what's going on now, or null when nothing trains it. */
export function rateFor(id: SkillId | AttrId): number | null {
  const r = currentTraining()?.rates[id];
  return r && r > 0 ? r : null;
}
/** Seconds to the next level at the current rate, or null. Skills count only when your own job trains them. */
export function trainingFor(id: SkillId | AttrId): number | null {
  if (!isAttr(id) && currentTraining()?.skill !== id) return null;
  const r = rateFor(id);
  if (!r) return null;
  const { lv, xp } = levelInfo(id);
  const sec = ((xpForLevel(lv + 1) - xp) / r) * 3600;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}
export const pct = (sk: SkillId | string): string => {
  const attr: Record<string, number> = { strength: state.strength, agility: state.agility, leadership: state.leadership };
  const xp = attr[sk] ?? (state.xp as Record<string, number>)[sk];
  return xp === undefined ? '' : `${Math.floor(levelProgress(xp) * 100)}%`;
};
export const levelChip = (sk: SkillId | AttrId): string => { const t = trainingFor(sk); return t ? ` <small class="lvl-chip">+1 in ${hrs(t)}</small>` : ''; };

/** Levels that open something: skills from their recipes and spots, Leadership from hireling slots and chains. */
export function unlockLevels(id: SkillId | AttrId, lv: number): number[] {
  if (id === 'leadership') return [...new Set([...SLOTS.map((x) => x.leadership), ...PROJECTS.map((p) => p.leadership ?? 0)])].filter((l) => l > lv).sort((a, b) => a - b).slice(0, 2);
  return isAttr(id) ? [] : nextUnlockLevels(state, id);
}

/** The skill sheet: how close the next level is, and how to get there. Unlocks show only their level. */
export function renderSkillSheet(): string {
  const sh = ui.skillSheet;
  if (!sh) return '';
  const sk = sh.skill;
  const attr = isAttr(sk) ? ATTRS.find((a) => a.id === sk)! : null;
  const { name, lv, xp } = levelInfo(sk);
  const lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
  const trained = attr ? rateFor(sk) : currentTraining()?.skill === sk ? rateFor(sk) : null;
  const rate = trained;
  const now = attr ? (rate ? (sk === 'leadership' ? 'Your crew is training this now' : 'Your current job is training this') : 'Nothing is training this right now') : rate ? `Training now: ${jobTitle().title}` : 'Not training this right now';
  const tiles = rate ? `<div class="sk-tiles"><div><small>Next level</small><b>${hrs(((hi - xp) / rate) * 3600)}</b></div><div><small>XP an hour</small><b>${fmt(rate)}</b></div></div>` : '';
  const unlocks = unlockLevels(sk, lv).map((l) => {
    const away = rate ? ` · about ${hrs(((xpForLevel(l) - xp) / rate) * 3600)} at this rate` : '';
    return `<div class="sk-row">${gi('unknown')}<span><b>Something new at ${name} ${l}</b><small>${l - lv} level${l - lv === 1 ? '' : 's'} away${away}</small></span></div>`;
  }).join('');
  const how = attr ? `<h4>How it trains</h4><p class="meta">${attr.trains}</p>`
    : !rate ? `<h4>How to train</h4>${sh.how.length ? sh.how.map((o, i) => `<div class="sk-row"><span class="sk-n">${i + 1}</span><span><b>${o.label}</b><small>about ${fmt(o.perHour)} XP an hour</small></span></div>`).join('') : '<p class="empty">Nothing you can do right now trains this. Check what it needs on its page.</p>'}` : '';
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${name} details">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>${name} ${lv}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-list sk-body">
        <div class="meta">${now}</div>
        <div class="bar big"><i style="width:${Math.min(100, levelProgress(xp) * 100)}%"></i></div>
        <div class="sk-xp"><span>${fmt(xp - lo)} / ${fmt(hi - lo)} XP · ${pct(sk)}</span><span>${fmt(hi - xp)} to go</span></div>
        ${tiles}
        ${unlocks ? `<h4>Next unlocks</h4>${unlocks}` : ''}
        ${how}
      </div>
    </div>`;
}

export function openSkillSheet(sk: SkillId | AttrId): void {
  ui.picker = null;
  ui.skillSheet = { skill: sk, how: isAttr(sk) || currentTraining()?.skill === sk ? [] : howToTrain(state, sk) };
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

/** Top of a skill's page: level, how close the next one is, and the details sheet. */
export function skillHead(sk: SkillId | AttrId): string {
  const t = trainingFor(sk);
  const { name, lv } = levelInfo(sk);
  return `<div class="skill-head"><span><b>${name} ${lv}</b> <span class="meta">· ${pct(sk)} to ${lv + 1}${t ? ` · next level in ${hrs(t)}` : ''}</span></span>
    <button class="ghost-btn" data-act="skillinfo:${sk}" aria-haspopup="dialog">Details</button></div>`;
}

/** Phones: every skill you've unlocked in a 3-wide grid, each with a bar to its next level. Tap one to open it. */
export function renderSkillGrid(): string {
  const cell = (id: SkillId, name: string, lv: number, data: string) =>
    `<button class="sg-cell" data-act="skill:${id}"><span class="sg-name">${name}${ndot(hasNew((v) => v === skillView(id)))}</span><span class="sg-lv">${lv}</span><span class="bar"><i ${data}></i></span>${pct(id) ? `<span class="sg-pct">${pct(id)}${trainingFor(id as SkillId) ? ` · ${hrs(trainingFor(id as SkillId)!)}` : ''}</span>` : ''}</button>`;
  const skills = SKILLS.filter((s) => skillOpen(s.id)).map((s) => cell(s.id, s.name, level(state, s.id), `data-xp="${s.id}"`)).join('');
  const attr = (name: string, lv: number, data: string) =>
    `<button class="sg-cell" data-act="skillinfo:${name.toLowerCase()}"><span class="sg-name">${name}</span><span class="sg-lv">${lv}</span><span class="bar"><i ${data}></i></span><span class="sg-pct">${pct(name.toLowerCase())}${trainingFor(name.toLowerCase() as AttrId) ? ` · ${hrs(trainingFor(name.toLowerCase() as AttrId)!)}` : ''}</span></button>`;
  return `<div class="skill-grid">${skills}${attr('Strength', strengthLevel(state), 'data-str')}<button class="sg-cell" data-act="explorepage"><span class="sg-name">Agility</span><span class="sg-lv">${agilityLevel(state)}</span><span class="bar"><i data-agi></i></span><span class="sg-pct">${pct('agility')}${trainingFor('agility') ? ` · ${hrs(trainingFor('agility')!)}` : ''}</span></button>${attr('Leadership', leadershipLevel(state), 'data-lead')}</div>`;
}

/** Phones only: the skills you've discovered as a swipeable row of chips at the top of Work. */
export function renderSkillChips(): string {
  return `<div class="skill-chips">${SKILLS.filter((s) => skillOpen(s.id)).map((s) =>
    `<button class="${!ui.explorePage && ui.skill === s.id && ui.actionsTab === 'work' ? 'on' : ''}" data-act="skill:${s.id}">${s.name}${ndot(hasNew((v) => v === skillView(s.id)))} <span>${level(state, s.id)}</span></button>`).join('')}<button class="${ui.explorePage ? 'on' : ''}" data-act="explorepage">Explore${ndot(hasNew((v) => v === 'explore'))} <span>${agilityLevel(state)}</span></button></div>`;
}
