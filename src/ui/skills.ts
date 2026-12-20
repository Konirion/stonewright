// The skills list, the phone skill grid, and the skill details sheet.
import { gi, type UiIcon } from './icons';
import { ATTRS, type AttrId, howToTrain, nextUnlockLevels, trainingNow } from '../core/skillinfo';
import { PROJECTS, SKILLS, SkillId } from '../core/data';
import { agilityLevel, shortcutChance, level, leadershipLevel } from '../core/engine';
import { LATE_FROM, MAX_LEVEL, levelProgress, levelFromXp, xpForLevel } from '../core/formulas';
import { pickedNext } from '../core/forecast';
import { SLOTS, queuedJob } from '../core/hirelings';
import { combatLevel, strengthLevel } from '../core/combat';
import { fmt, hrs } from './helpers';
import { tenths, uiMedal } from './medal';
import { jobTitle } from './job';
import { hasNew, ndot, skillOpen, skillView } from './reveals';
import { state, ui } from './store';
import { speedBreakdown } from './speed-breakdown';
import { balancedRows } from './helpers';

/** What changes past level 80 (formulas.ts LATE_XP, star.ts LATE_METAL_XP), on the skill's page from then on. */
const LATE_NOTE: Partial<Record<string, string>> = {
  mining: 'Past level 80, metal ore teaches a fifth as much. Coal, gold and silver teach as much as ever.',
  smithing: 'Past level 80, metal bars and what you forge from them teach a quarter less.',
  woodcutting: 'Past level 80, Woodcutting teaches half as much.',
  fishing: 'Past level 80, Fishing teaches half as much.',
  cooking: 'Past level 80, Cooking teaches twice as much.',
  farming: 'Past level 80, Farming teaches twice as much.',
  herblore: 'Past level 80, Herblore teaches twice as much.',
  magic: 'Past level 80, enchanting you do yourself teaches twice as much.',
};
/** The skills list in four groups (Gathering, Crafting, Combat, Attributes); attributes work differently from skills. */
const GROUPS: [string, (SkillId | AttrId)[]][] = [
  ['Gathering', ['mining', 'woodcutting', 'fishing', 'farming']],
  ['Crafting', ['smithing', 'cooking', 'crafting', 'herblore', 'construction', 'magic']],
  ['Combat', ['attack', 'defence']],
  ['Attributes', ['strength', 'agility', 'leadership']],
];
const skUi = (id: SkillId | AttrId): UiIcon => `sk${id[0].toUpperCase()}${id.slice(1)}` as UiIcon;
const attrLevel = (id: AttrId): number => (id === 'strength' ? strengthLevel(state) : id === 'agility' ? agilityLevel(state) : leadershipLevel(state));
const attrXp = (id: AttrId): number => (id === 'strength' ? state.strength : id === 'agility' ? state.agility : state.leadership);
const barData = (id: SkillId | AttrId): string => (id === 'strength' ? 'data-str' : id === 'agility' ? 'data-agi' : id === 'leadership' ? 'data-lead' : `data-xp="${id}"`);
/** Never trained: shown faint, without its 0%. */
const untrained = (id: SkillId | AttrId): boolean => (isAttr(id) ? attrXp(id) : state.xp[id] ?? 0) <= 0;
/** What tapping a row does: a skill opens its page, Agility the Explore page, the others their details. */
const rowAct = (id: SkillId | AttrId): string => (id === 'agility' ? 'explorepage' : isAttr(id) ? `skillinfo:${id}` : `skill:${id}`);
const rowNew = (id: SkillId | AttrId): string => (id === 'agility' ? ndot(hasNew((v) => v === 'explore')) : isAttr(id) ? '' : ndot(hasNew((v) => v === skillView(id))));
const shown = (id: SkillId | AttrId): boolean => isAttr(id) || skillOpen(id);
/** In the list: anything you've trained, or something with news to see, or the page you're on. Open but never trained
 *  skills wait in a short "Not trained yet" line at the end, so they stay one tap away without filling the list. */
const listed = (id: SkillId | AttrId): boolean => shown(id) && (!untrained(id) || !!rowNew(id) || (!isAttr(id) && ui.actionsTab === 'work' && !ui.explorePage && ui.skill === id));
const waiting = (): string => {
  const ids = GROUPS.flatMap(([, ids]) => ids).filter((id) => shown(id) && !listed(id));
  return ids.length ? `<div class="sk-waiting">Not trained yet: ${ids.map((id) => `<button class="link" data-act="${rowAct(id)}">${nameOf(id)}</button>`).join(' · ')}</div>` : '';
};
const nameOf = (id: SkillId | AttrId): string => SKILLS.find((s) => s.id === id)?.name ?? ATTRS.find((a) => a.id === id)!.name;
const lvOf = (id: SkillId | AttrId): number => (isAttr(id) ? attrLevel(id) : level(state, id));

/**
 * A skill as a badge (2026-12-15): the ring is how far you are to the next level, in ten pieces, with the level under it.
 * At 99 the badge is a struck medal.
 */
const badge = (id: SkillId | AttrId): string => {
  const on = id === 'agility' ? ui.explorePage && ui.actionsTab === 'work' : !isAttr(id) && ui.actionsTab === 'work' && !ui.explorePage && ui.skill === id;
  const quiet = untrained(id), lv = lvOf(id), xp = isAttr(id) ? attrXp(id) : state.xp[id];
  const t = trainingFor(id);
  const tip = id === 'agility' ? ` · ${(shortcutChance(state) * 100).toFixed(1)}% shortcut chance per trip leg` : id === 'strength' ? ' · sets your max hit and adds to your carry' : '';
  const maxed = lv >= MAX_LEVEL;
  return `<button class="md-cell${on ? ' on' : ''}${quiet ? ' untrained' : ''}" data-act="${rowAct(id)}" aria-label="${nameOf(id)} ${lv}" title="${nameOf(id)} · ${fmt(xp)} XP${maxed ? '' : ` · ${pct(id)} to ${lv + 1}`}${tip}">
    ${uiMedal(skUi(id), maxed ? { segs: [1], done: true } : { segs: tenths(quiet ? 0 : levelProgress(xp)) })}<b>${lv}</b><span class="md-name">${nameOf(id)}${rowNew(id)}</span>${t ? `<small title="Next level in ${hrs(t)}">↑ ${hrs(t)}</small>` : ''}</button>`;
};
const skillBadges = (): string => GROUPS.map(([h, ids]) => {
  const list = ids.filter(listed);
  return list.length ? `<div class="sk-group">${h}</div><div class="md-grid" style="--n:${list.length > 4 ? 3 : Math.max(3, list.length)};--d:${list.length === 4 ? 2 : 3}">${list.map(badge).join('')}</div>` : '';
}).join('');

export function renderSkills(): string {
  // Skills you haven't discovered yet don't show at all; they appear once their building is up.
  return `<h2>Skills <small class="total-lv">Total level ${totalLevel()}</small></h2>${skillBadges()}${waiting()}`;
}

// What your work trains and how fast: your job, plus your crew (they train Leadership, and a little of each skill they work in). Worked out like the
// runway: every 15 s, or at once when your job or a hireling's changes.
export let training: { key: string; at: number; r: ReturnType<typeof trainingNow> | null } = { key: '-', at: 0, r: null };
export const strip = (j: unknown) => (j ? JSON.stringify({ ...(j as object), t: 0, phase: 0, resting: 0, short: 0, biting: 0, frenzy: 0, then: 0, foe: 0, wait: 0, eating: 0 }) : '');
export function currentTraining(): ReturnType<typeof trainingNow> | null {
  const key = strip(pickedNext(state.job) ?? state.job) + state.hirelings.map((h) => strip(queuedJob(h.job)) + (h.unpaid ? 'u' : '')).join('|');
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
  if (lv >= MAX_LEVEL) return null; // at the cap: no next level
  const sec = ((xpForLevel(lv + 1) - xp) / r) * 3600;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}
export const pct = (sk: SkillId | string): string => {
  const attr: Record<string, number> = { strength: state.strength, agility: state.agility, leadership: state.leadership };
  const xp = attr[sk] ?? (state.xp as Record<string, number>)[sk];
  return xp === undefined ? '' : `${Math.floor(levelProgress(xp) * 100)}%`;
};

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
  const mine = currentTraining()?.skill === sk;
  const rate = rateFor(sk); // a skill your crew works in counts too (2026-12-15)
  const now = attr ? (rate ? (sk === 'leadership' ? 'Your crew is training this now' : 'Your current job is training this') : 'Nothing is training this right now') : rate ? (mine ? `Training now: ${jobTitle().title}` : sk === 'attack' || sk === 'defence' ? 'Your current job is training this' : "Your crew's work is training this") : 'Not training this right now';
  const tiles = rate ? `<div class="sk-tiles"><div><small>Next level</small><b>${lv >= MAX_LEVEL ? 'Top level' : hrs(((hi - xp) / rate) * 3600)}</b></div><div><small>XP an hour</small><b>${fmt(rate)}</b></div></div>` : '';
  const unlocks = unlockLevels(sk, lv).map((l) => {
    const away = rate ? ` · about ${hrs(((xpForLevel(l) - xp) / rate) * 3600)} at this rate` : '';
    return `<div class="sk-row">${gi('unknown')}<span><b>Something new at ${name} ${l}</b><small>${l - lv} level${l - lv === 1 ? '' : 's'} away${away}</small></span></div>`;
  }).join('');
  const how = attr ? `<h4>How it trains</h4><p class="meta">${attr.trains}</p>`
    : `<h4>${rate ? 'Ways to train' : 'How to train'}</h4>${sh.how.length ? sh.how.map((o, i) => `<div class="sk-row"><span class="sk-n">${i + 1}</span><span><b>${o.label}</b><small>about ${fmt(o.perHour)} XP an hour</small></span></div>`).join('') : '<p class="empty">Nothing you can do right now trains this. Check what it needs on its page.</p>'}`;
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${name} details">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>${name} ${lv}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-list sk-body">
        <div class="meta">${now}</div>
        <div class="bar big"><i style="width:${Math.min(100, levelProgress(xp) * 100)}%"></i></div>
        <div class="sk-xp"><span>${fmt(xp - lo)} / ${fmt(hi - lo)} XP · ${pct(sk)}</span><span>${fmt(hi - xp)} to go</span></div>
        ${tiles}
        ${lv >= LATE_FROM && lv < MAX_LEVEL && LATE_NOTE[sk] ? `<p class="meta">${LATE_NOTE[sk]}</p>` : ''}
        ${unlocks ? `<h4>Next unlocks</h4>${unlocks}` : ''}
        ${how}
        ${attr ? '' : speedBreakdown(sk as SkillId)}
      </div>
    </div>`;
}

export function openSkillSheet(sk: SkillId | AttrId): void {
  ui.picker = null;
  ui.skillSheet = { skill: sk, how: isAttr(sk) ? [] : howToTrain(state, sk, 5) }; // shown while training it too (2026-12-05)
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

/** Top of a skill's page: level, how close the next one is, and the details sheet. */
export function skillHead(sk: SkillId | AttrId): string {
  const t = trainingFor(sk);
  const { name, lv, xp } = levelInfo(sk);
  // An XP bar under the heading (2026-12-02; it was only a percentage): XP into this level, out of what it takes.
  const lo = xpForLevel(lv), hi = xpForLevel(lv + 1);
  const maxed = lv >= MAX_LEVEL;
  const into = maxed ? '' : `${fmt(xp - lo)} / ${fmt(hi - lo)} XP · ${pct(sk)} to ${lv + 1}`;
  return `<div class="skill-head"><span><b>${name} ${lv}</b>${t ? ` <span class="meta">· next level in ${hrs(t)}</span>` : maxed ? ' <span class="meta">· maxed</span>' : ''}</span>
    <button class="ghost-btn" data-act="skillinfo:${sk}" aria-haspopup="dialog">Details</button></div>
    ${maxed ? '' : `<div class="skill-head-xp"><div class="bar"><i ${barData(sk)} style="width:${Math.min(100, levelProgress(xp) * 100)}%"></i></div><div class="meta">${into}</div></div>`}`;
}

/** Phones: every skill you've unlocked in a 2-wide grid under the same group headings, each with a bar to its next level. */
/** Every skill's level added up (shown beside the Skills heading). */
const totalLevel = (): number => SKILLS.reduce((a, s) => a + level(state, s.id), 0);

export function renderSkillGrid(): string {
  return `<div class="total-lv sg-total">Total level ${totalLevel()}</div>${skillBadges()}${waiting()}`;
}

/**
 * Phones only: the skills you've discovered as icon tiles at the top of Work (2026-12-02; was a swipeable row of
 * chips). Each tile is the skill's icon and level, up to 6 a row in balanced rows; Attack and Defence share one Combat
 * tile at your combat level, and Explore shows Agility. The selected skill's name is in the line below the tiles.
 */
export function renderSkillChips(): string {
  const levelRing = (id: SkillId | AttrId) => { const top = lvOf(id) >= MAX_LEVEL; return { segs: [top ? 1 : levelProgress(isAttr(id) ? attrXp(id) : state.xp[id])], done: top }; };
  type Tile = { act: string; icon: string; lv: number; name: string; on: boolean; dot: boolean };
  const tiles: Tile[] = [];
  for (const s of SKILLS.filter((x) => skillOpen(x.id) && x.id !== 'defence')) {
    const combat = s.id === 'attack';
    tiles.push({
      act: `skill:${s.id}`, icon: uiMedal(combat ? 'combat' : skUi(s.id), levelRing(s.id)), lv: combat ? combatLevel(state) : level(state, s.id), name: combat ? 'Combat' : s.name,
      on: !ui.explorePage && ui.actionsTab === 'work' && (combat ? ui.skill === 'attack' || ui.skill === 'defence' : ui.skill === s.id),
      dot: hasNew((v) => v === skillView(s.id)),
    });
  }
  tiles.push({ act: 'explorepage', icon: uiMedal('compass', levelRing('agility')), lv: agilityLevel(state), name: 'Explore', on: ui.explorePage, dot: hasNew((v) => v === 'explore') });
  return `<div class="skill-tiles">${balancedRows(tiles, 6).map((row) => `<div class="tile-row">${row.map((x) =>
    `<button class="${x.on ? 'on' : ''}" data-act="${x.act}" aria-label="${x.name} ${x.lv}" title="${x.name}">${x.icon}<b>${x.lv}</b>${x.dot ? '<span class="tab-dot" aria-hidden="true"></span>' : ''}</button>`).join('')}</div>`).join('')}</div>`;
}
