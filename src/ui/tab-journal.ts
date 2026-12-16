// The Journal tab: quests, diaries, research, secrets, Legacy and achievements.
import { gi } from './icons';
import { HUNT, METALS, NODES, SKILLS } from '../core/data';
import { canAfford, nodeLock } from '../core/engine';
import { ACHIEVEMENTS } from '../core/hirelings';
import { DIARIES, HUNTS, huntDone, QUESTS, RESEARCH, RESEARCH_BRANCHES, SECRETS, nextBook, openResearch, researchCrowns, nextSecretLead, Step, currentQuest, diaryDone, questDone, researchLock, researched } from '../core/journal';
import { HEIRLOOMS, type HeirloomGroup, LEGACY_PER_ROOT, ownedHeirloomLevel, heirloomNextCost, keepBookCost, legacyBonus, legacyStorage, legacyXp, retireLock, retirePoints } from '../core/legacy';
import { VAGUE, btn, makeMissing, fmt, goAct, priceHtml, section, tabGrid, teaser } from './helpers';
import { achievementShown, isNew, nc, newKeys, nt } from './reveals';
import { renderLog } from './tab-store';

import { state, ui } from './store';
import { renderSettings } from './settings';
import { bestiaryKnown, renderBestiary } from './bestiary';
import { renderRunLog, runLogKnown } from './runlog-tab';
import { CHALLENGES, OPEN_CHALLENGES, challengeDef } from '../core/challenges';
import { daysIn, runSeconds } from '../core/runlog';
import { choice } from './choice';
import { retire } from '../core/legacy';
import { saveGame } from './save';
import { setBanner, setState } from './store';
import { stepNeeds } from '../core/stepneeds';
import type { ChallengeId } from '../core/challenges';
import { renderTrophyHall } from './tab-town';
import { renderGuide } from './guide';
import { AREA_GLYPH, medal } from './medal';
export const stepRow = (st: Step): string => {
  const [cur, goal] = st.progress(state);
  const done = cur >= goal;
  return `<div class="step${done ? ' done' : ''}">${done ? '✓' : '·'} ${st.label}${done || goal <= 1 ? '' : ` <span class="meta">${fmt(Math.min(cur, goal))} / ${fmt(goal)}</span>`}</div>`;
};

/** A quest step with what it still needs under it (2026-12-12); tap one to go where you get it. */
const questStepRow = (st: Step): string => {
  const needs = stepNeeds(state, st);
  if (!needs.length) return stepRow(st);
  return `${stepRow(st)}<div class="step-needs">${needs.map((n) => {
    const text = `${n.text[0].toUpperCase()}${n.text.slice(1)}${n.at === undefined ? '' : ` <span class="meta">you're at ${n.at}</span>`}`;
    return n.go ? `<button class="need" data-act="${goAct(n.go)}"><span>${text}</span><span class="caret" aria-hidden="true">›</span></button>` : `<span class="need">${text}</span>`;
  }).join('')}</div>`;
};

/** The Journal: the quest you're on, area diaries, research, secrets and achievements. */
export function renderJournal(): string {
  const q = currentQuest(state);
  const quest = q
    ? `<div class="row active"><div><div class="name">${gi('quest')} ${q.name}</div><div class="meta">${q.intro}</div>${q.steps.map(questStepRow).join('')}
        <div class="meta">${q.metal === 'lastSeam' ? 'The last quest. Finishing it is the end of the story.' : q.metal === 'orichalcum' ? 'Finishing it opens the Last Seam.' : `Finishing it unlocks ${METALS[METALS.findIndex((m) => m.id === q.metal) + 1].name}.`}</div></div></div>`
    : '<p class="hint">Every quest in this version is done.</p>';
  const finished = QUESTS.filter((x) => questDone(state, x));
  const done = finished.length ? section('quests-done', `Completed quests (${finished.length})`, finished.map((x) => `<div class="row done"><div><div class="name">${gi('quest')} ${x.name}</div><div class="meta">${x.outro}</div></div><span class="good">Done</span></div>`).join(''), false) : '';
  // Hunting grounds (2026-12-07): optional, one for each area whose monsters you've found. They never block a quest.
  const hunts = HUNTS.filter((h) => state.discovered.includes(`enemy:${h.area}`)).map((h) => {
    const fin = huntDone(state, h.area);
    return `<div class="row${fin ? ' done' : ''}"><div><div class="name">${gi('quest')} ${h.name}</div>
      ${fin ? `<div class="meta good">Trips there are ${Math.round(HUNT.trip * 100)}% shorter.</div>` : `${h.steps.map(stepRow).join('')}<div class="meta">Optional. Trips there are ${Math.round(HUNT.trip * 100)}% shorter once it's done.</div>`}</div>${fin ? '<span class="good">Done</span>' : ''}</div>`;
  }).join('');
  const huntSection = hunts ? section('hunts', 'Hunting grounds', hunts, false) : '';
  // Diaries: only for areas you've reached (you can gather there).
  const reached = Math.max(1, ...NODES.filter((n) => !nodeLock(state, n)).map((n) => n.rung));
  // A badge per diary (2026-12-15): one ring piece a task, and only the tasks you have left are written out.
  const shown = DIARIES.filter((d) => d.area <= reached);
  const diaries = `<div class="board-head"><span>${gi('map')} ${shown.filter((d) => diaryDone(state, d.area)).length} of ${shown.length} finished</span></div>
    <p class="hint">Finishing one gives a small bonus everywhere.${retirementKnown() ? ' You keep it when you retire.' : ''}</p>` + shown.map((d) => {
    const fin = diaryDone(state, d.area);
    const segs = d.tasks.map((t) => { const [c, g] = t.progress(state); return fin ? 1 : Math.min(1, c / g); });
    const left = d.tasks.filter((_, i) => segs[i] < 1);
    return `<div class="row md-line${fin ? ' done' : ''}">${medal(AREA_GLYPH[d.area], { segs, done: fin })}<div><div class="name">${d.name}</div>
      ${fin ? `<div class="meta good">${d.reward}</div>` : `${left.map(stepRow).join('')}<div class="meta">${d.tasks.length - left.length} of ${d.tasks.length} done</div>`}</div></div>`;
  }).join('');
  // Secrets (their own tab since 2026-12-01): what you've found, in the order you found it. How many there are in
  // all is never shown.
  const secrets = `<div class="board-head"><span>${gi('sparkle')} ${state.secrets.length} secret${state.secrets.length === 1 ? '' : 's'} found</span></div>
    <p class="hint">Rare things seen in certain places at certain times. Each one stays with you through every retirement.</p>`
    + state.secrets.filter((id) => SECRETS[id]).map((id) => `<button class="row done secret-row" data-act="secret:${id}" aria-haspopup="dialog"><div><div class="name">${gi('sparkle')} ${SECRETS[id].name}${(state.tally[`secret:${id}`] ?? 1) > 1 ? ` <span class="meta">· seen ${fmt(state.tally[`secret:${id}`]!)} times</span>` : ''}</div><div class="meta">${SECRETS[id].text}</div></div><span class="caret" aria-hidden="true">›</span></button>`).join('')
    // A lead to the next secret in reach (2026-12-01), once you've found at least one (this tab only exists then).
    + (nextSecretLead(state) ? `<div class="row unknown"><div><div class="name">${gi('unknown')} A lead</div><div class="meta">${nextSecretLead(state)}</div></div></div>` : '');
  // One section at a time, each on its own tab. On phones the log is a tab too (on wider screens it has its own panel).
  const phone = window.matchMedia('(max-width: 640px)').matches;
  const newOf = (prefix: string) => [...newKeys.keys()].some((k) => k.startsWith(prefix) && isNew(k));
  const tabs: [string, string, boolean][] = [['quest', 'Quest', false], ['diaries', 'Diaries', false]];
  if (retirementKnown()) tabs.push(['legacy', 'Legacy', false]);
  if (ACHIEVEMENTS.some(achievementShown)) tabs.push(['achievements', 'Achievements', newOf('ach:')]);
  if (state.secrets.length) tabs.push(['secrets', 'Secrets', false]);
  if (state.projects.includes('trophyHall')) tabs.push(['trophies', 'Trophy hall', false]);
  if (bestiaryKnown()) tabs.push(['bestiary', 'Bestiary', false]);
  if (runLogKnown()) tabs.push(['runlog', 'Run log', false]);
  if (phone) tabs.push(['log', 'Log', false]);
  tabs.push(['guide', 'Guide', false]); // how the game works (2026-12-02)
  tabs.push(['settings', 'Settings', false]); // the gear menu's old contents
  const t = tabs.some(([id]) => id === ui.journalTab) ? ui.journalTab : 'quest';
  // Balanced rows of rectangular tabs, at most 4 a row (2026-12-02; was a row that scrolled sideways).
  const strip = tabGrid(tabs.map(([id, label, dot]) => ({ id, label, act: `jtab:${id}`, on: t === id, dot: t !== id && dot })));
  const body = t === 'diaries' ? diaries
    : t === 'legacy' ? renderLegacy()
    : t === 'achievements' ? `<div class="section-label">Achievements (${state.achievements.length} done)</div>${renderAchievements()}`
    : t === 'secrets' ? secrets
    : t === 'log' ? `<div class="journal-log">${renderLog().replace('<h2>Log</h2>', '')}</div>`
    : t === 'settings' ? renderSettings()
    : t === 'guide' ? renderGuide()
    : t === 'bestiary' ? renderBestiary()
    : t === 'trophies' ? renderTrophyHall()
    : t === 'runlog' ? renderRunLog()
    : `${quest}${huntSection}${done}`;
  return `${strip}<div class="rows">${body}</div>`;
}

/** Retiring is mentioned only once you could retire (from the Cobalt age) or already have. */
export const retirementKnown = (): boolean => !retireLock(state) || state.legacy.retirements > 0;

/** Legacy: points held (the bonus), heirlooms and kept books to spend them on, masteries, and Retirement. */
export function renderLegacy(): string {
  const L = state.legacy;
  const pts = retirePoints(state);
  const lock = retireLock(state);
  if (!retirementKnown()) return '';
  const pct = (b: number) => `+${Math.round(b * 100)}%`;
  // What spending does to the bonus, on every price (2026-12-15).
  const spend = (cost: number) => (legacyBonus(state) && L.held >= cost ? `<div class="meta">Legacy speed goes from ${pct(legacyBonus(state))} to ${pct(legacyBonus(state) * Math.sqrt((L.held - cost) / L.held))}</div>` : '');
  const row = (h: (typeof HEIRLOOMS)[number]) => {
    // A ladder: what you have now, what the next level gives, and its price.
    const lv = ownedHeirloomLevel(state, h.id);
    const next = heirloomNextCost(state, h.id);
    const steps = h.costs.length > 1 ? ` <span class="meta">· level ${lv} of ${h.costs.length}</span>` : '';
    const now = lv ? `<div class="meta good">${h.levels[lv - 1]}</div>` : '';
    const then = next !== null ? `<div class="meta">${lv ? 'Next: ' : ''}${h.levels[lv]}</div>` : '';
    return `<div class="row${next === null ? ' done' : ''}"><div><div class="name">${gi('heirloom')} ${h.name}${steps}</div>${now}${then}${next === null ? '' : spend(next)}</div>
      ${next === null ? '<span class="good">Yours</span>' : btn(`heir:${h.id}`, `${next} Legacy`, { disabled: L.held < next })}</div>`;
  };
  const part = (g: HeirloomGroup, title: string) => `<div class="section-label">${title}</div>${HEIRLOOMS.filter((h) => h.group === g).map(row).join('')}`;
  const heir = part('start', 'A better start') + part('run', 'Through every run') + part('show', 'For show');
  const books = RESEARCH.filter((r) => researched(state, r.id) && !L.keptResearch.includes(r.id)).map((r) =>
    `<div class="row"><div><div class="name">${gi('books')} Keep ${r.name} for good</div><div class="meta">Known at the start of every future run.</div>${spend(keepBookCost(r.id))}</div>${btn(`keepbook:${r.id}`, `${keepBookCost(r.id)} Legacy`, { disabled: L.held < keepBookCost(r.id) })}</div>`).join('');
  const kept = L.keptResearch.length ? `<div class="meta">In the family library: ${L.keptResearch.map((id) => RESEARCH.find((r) => r.id === id)!.name).join(', ')}.</div>` : '';
  const mast = L.masteries.length ? `<div class="meta good">Mastered: ${L.masteries.map((k) => SKILLS.find((x) => x.id === k)!.name).join(', ')}.</div>` : '';
  const smiths = L.oldSmiths ? '<div class="meta good">Legacy of the Old Smiths: smelting 5% faster and Smithing XP 5% higher, in every run.</div>' : '';
  // Laid out as cards (2026-12-04): what Legacy gives you now, then what retiring would earn.
  const n = L.held + pts.total;
  const stat = (label: string, now: number, per: number) => `<div class="lg-stat"><span class="lg-label">${label}</span><b>${pct(now)}</b>${
    !lock && pts.total > 0 ? `<span class="lg-after">${pct(per * Math.sqrt(n))} after retiring</span>` : ''}</div>`;
  const summary = `<div class="lg-card">
      <div class="lg-held">${gi('candle')}<b>${fmt(L.held)}</b><span>Legacy held<br><span class="meta">${L.retirements} retirement${L.retirements === 1 ? '' : 's'}</span></span></div>
      <div class="lg-stats">${stat('Speed', legacyBonus(state), LEGACY_PER_ROOT.speed)}${stat('Storage', legacyStorage(state), LEGACY_PER_ROOT.storage)}${stat('XP', legacyXp(state), LEGACY_PER_ROOT.xp)}</div>
      <p class="hint">Points you hold make every run faster. Spending them on heirlooms lowers the bonus, and pays off best once you have 60 or more.</p>${smiths}${mast}${kept}</div>`;
  const parts = ([['XP', pts.xp], ['Ages', pts.ages], ['Diaries', pts.diaries], ['Achievements', pts.achievements]] as [string, number][])
    .map(([k, v]) => `<span class="lg-part">${k} <b>${v}</b></span>`).join('');
  const retireRow = `<div class="lg-card lg-retire"><div class="name">${gi('candle')} Retire</div>
      <div class="lg-earn">Retiring now earns <b>${pts.total} Legacy</b></div><div class="lg-parts">${parts}</div>
      <div class="lg-keep"><div><span class="lg-label">Starts over</span>Skills, items, buildings, hirelings and the town</div>
        <div><span class="lg-label">You keep</span>Diaries, secrets, achievements, masteries and Legacy</div></div>
      <p class="hint">Hand the forge to an apprentice and start again, as a normal run or a challenge.</p>
      ${lock ? `<div class="lock">${lock}</div>` : ''}<div class="lg-go">${!lock ? retireChoice() : btn('retire', 'Retire…', { disabled: true })}</div></div>`;
  return `${summary}${challengeNow()}${retireRow}${section('challenges', 'Challenge runs', challengeRows(), false)}${section('heirlooms', 'Heirlooms', heir + (books && `<div class="section-label">Research to keep</div>${books}`), false)}`;
}

/** This run's challenge, if any: its rule, its goal and how to give up (2026-12-01). */
function challengeNow(): string {
  if (!state.challenge) return '';
  const c = challengeDef(state.challenge);
  const left = c.byDay ? ` · day ${daysIn(runSeconds(state)) + 1} of ${c.byDay}` : '';
  return `<div class="row active"><div><div class="name">${gi('combat')} This run: ${c.name}</div>
    <div class="meta">${c.rule}</div><div class="meta">Goal: ${c.goalName}${left}. Reward: ${c.reward}</div></div>${btn('giveup', 'Give up')}</div>`;
}

/** Every challenge: its rule, goal and reward, and which ones you've finished. You pick one when you retire. */
function challengeRows(): string {
  const L = state.legacy;
  return '<p class="hint">When you retire you can choose a challenge for the next run. It plays under that rule until you build its goal, and the reward stays with you for good.</p>'
    + CHALLENGES.filter((c) => !c.shelved || L.challengesDone?.includes(c.id)).map((c) => {
      const done = L.challengesDone?.includes(c.id);
      return `<div class="row${done ? ' done' : ''}"><div><div class="name">${c.name}${done ? ' <span class="good">· done</span>' : ''}</div>
        <div class="meta">${c.rule}</div><div class="meta">Goal: ${c.goalName}. Reward: ${c.reward}</div></div></div>`;
    }).join('');
}

/** Retire (after a first retirement): choose how the next run goes, then confirm. */
function retireChoice(): string {
  const pts = retirePoints(state).total;
  const opts = [{ value: '', label: 'A normal run', note: 'No extra rules.' },
    ...OPEN_CHALLENGES.map((c) => ({ value: c.id, label: c.name, note: `${c.rule} Goal: ${c.goalName}.${state.legacy.challengesDone?.includes(c.id) ? ' (Done before.)' : ''}` }))];
  return choice('retirerun', 'Retire: how should the next run go?', '__none', opts, (v) => {
    const c = v ? challengeDef(v as ChallengeId) : null;
    if (!confirm(`Retire and start a new run${c ? ` as ${c.name}` : ''}? You keep ${pts} new Legacy, your diaries, secrets, achievements and masteries. Everything else starts over.`)) return;
    state.legacy.nextChallenge = c?.id;
    setState(retire(state));
    setBanner('');
    saveGame(state);
  }, 'Retire…');
}

/** Achievement groups (2026-12-01), in the order they show. Anything not listed goes under Work. */
const ACH_GROUPS: [string, (id: string) => boolean][] = [
  ['Ages', (id) => id.startsWith('trial-') || id === 'stonewright'],
  ['Skills', (id) => ['apprentice', 'journeyman', 'master'].includes(id)],
  ['Town and trade', (id) => ['firstDeal', 'regularSupplier', 'trustedName', 'builder', 'townBuilder', 'collector', 'yearOne'].includes(id)],
  ['Crew', (id) => ['employer', 'fullHouse'].includes(id)],
  ['Secrets', (id) => id === 'allSecrets'],
  ['Challenges', (id) => id === 'hardRoad' || id === 'allChallenges'],
  ['Work', () => true],
];

export function renderAchievements(): string {
  const shown = ACHIEVEMENTS.filter(achievementShown);
  const isDone = (id: string) => state.achievements.includes(id);
  const frac = (a: (typeof ACHIEVEMENTS)[number]) => { if (a.id === 'allSecrets') return 0; const [cur, goal] = a.progress(state); return Math.min(1, cur / goal); };
  const row = (a: (typeof ACHIEVEMENTS)[number]) => {
    const done = isDone(a.id);
    const [cur, goal] = a.progress(state);
    const pct = Math.min(100, (cur / goal) * 100);
    return `<div class="row${done ? ' done slim' : ''}${nc(`ach:${a.id}`)}"><div><div class="name">${done ? gi('trophy') : '·'} ${a.name}${nt(`ach:${a.id}`)}</div>
      <div class="meta">${a.desc}</div>
      ${done || a.id === 'allSecrets' ? '' : `<div class="bar ach"><i style="width:${pct}%"></i></div><div class="meta">${fmt(Math.min(cur, goal))} / ${fmt(goal)}</div>`}</div>
      ${done ? '<span class="good">Done</span>' : ''}</div>`;
  };
  // Each group: what's in progress first (closest to done at the top), then what's done.
  const placed = new Set<string>();
  const groups = ACH_GROUPS.map(([label, test]) => {
    const list = shown.filter((a) => !placed.has(a.id) && test(a.id));
    list.forEach((a) => placed.add(a.id));
    if (!list.length) return '';
    const going = list.filter((a) => !isDone(a.id)).sort((a, b) => frac(b) - frac(a));
    const done = list.filter((a) => isDone(a.id));
    return section(`ach-${label.toLowerCase().replace(/ /g, "-")}`, `${label} (${done.length} of ${list.length} done)`, [...going, ...done].map(row).join(''));
  }).join('');
  const hidden = ACHIEVEMENTS.length - shown.length;
  return `<div class="rows">${groups}${hidden ? '<p class="hint">More appear as you make a start on them.</p>' : ''}</div>`;
}

/**
 * Research (a Town tab since 2026-12-02; it was in the Journal). A tree since 2026-12-14: one branch per subject, read in
 * order. A branch shows the book you can study now, or what the next one needs, and what you've read. A branch appears
 * once you can study its first book. Empty until there's something.
 */
export function renderResearch(): string {
  const can = new Set(openResearch(state).map((r) => r.id));
  const started = RESEARCH_BRANCHES.filter((b) => b.books.some((id) => can.has(id) || researched(state, id)));
  if (!started.length) return '';
  const branches = started.map((b) => ({ b, next: nextBook(state, b), read: b.books.filter((id) => researched(state, id)) }));
  // Branches with a book to study come first, then those waiting, then the finished ones.
  const rank = (x: (typeof branches)[number]): number => (!x.next ? 2 : can.has(x.next.id) ? 0 : 1);
  const html = branches.sort((x, y) => rank(x) - rank(y)).map(({ b, next, read }) => {
    const dots = b.books.map((id) => `<i class="${researched(state, id) ? 'read' : id === next?.id && can.has(id) ? 'now' : ''}"></i>`).join('');
    const head = `<div class="branch-head"><h3>${b.name}</h3><span class="dots" role="img" aria-label="${read.length} of ${b.books.length} studied">${dots}</span></div>`;
    let body = '';
    if (next && can.has(next.id)) {
      const ok = !researchLock(state, next) && state.crowns >= researchCrowns(state, next) && canAfford(state, next.items);
      body = `<div class="row${nc(`study:${next.id}`)}"><div><div class="name">${gi('book')} ${next.name}${nt(`study:${next.id}`)}</div><div class="meta">${next.desc}</div>
      <div class="cost">${priceHtml(researchCrowns(state, next), next.items)}</div>${makeMissing(`study:${next.id}`, next.name, next.items, !!researchLock(state, next) || state.crowns < researchCrowns(state, next))}</div>${btn(`study:${next.id}`, 'Study', { disabled: !ok, primary: ok })}</div>`;
    } else body = `<p class="hint">${next ? `Next: ${next.gate.label}` : 'All studied'}</p>`;
    return `<div class="branch">${head}${body}</div>`;
  }).join('');
  const studied = RESEARCH.filter((r) => researched(state, r.id));
  return html + (RESEARCH_BRANCHES.length > started.length ? teaser(VAGUE) : '')
    + (studied.length ? section('studied', `Studied (${studied.length})`, studied.map((r) => `<div class="row done"><div><div class="name">${gi('book')} ${r.name}</div><div class="meta">${r.desc}</div></div></div>`).join(''), false) : '');
}
