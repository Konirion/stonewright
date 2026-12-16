// The current job: its panel, the phone top bar, the clock and the header line, and the away summary.
import { active } from '../core/makecrops';
import { playerJobs } from '../core/skillinfo';
import { gi, ic } from './icons';
import type { GameState } from '../core/state';
import { jobRunway, pickedNext, runwayKey, type Runway } from '../core/forecast';
import { outpostWorks } from '../core/outposts';
import { METALS, ENCHANT_TARGETS, BUILDINGS, Cost, ITEMS, itemName, ItemId, PROJECTS, projectThing, SKILLS } from '../core/data';
import { gatherTime, gatherYield, have, itemCap, roundTrip, level, nodeById, packCapacity, packCount, recipeById, purseCap } from '../core/engine';
import { DAY_S, calendar, catchUp, itemValueSeconds, offlineLimit, projectLock } from '../core/town';
import { SEASON_TEXT, researched, season } from '../core/journal';
import { areaPlace, areaTo, discovered, exploreParts, exploredCount, foraging } from '../core/explore';
import { canFight, foeOf, enemyByArea, foodIn, maxHp } from '../core/combat';
import { activeEffects } from './effects';
import { currentTraining, trainingFor } from './skills';
import { PHASE_ICON, POOL_ROWS, btn, goAct, dur, fmt, hrs, makeMissing, onTheWay, ordered, waitText } from './helpers';

import { POOL_NAMES, setBanner, state, ui } from './store';
import { crewStatus } from './tab-crew';
import { makeEta } from './make-eta';
import { currentProject, nudgesOn, workNudges } from '../core/nudges';
import { projectNeed, stageNow, workShare, workWords } from '../core/staged';
import { INN_OFFLINE_S } from '../core/data';
import { forgeName } from '../core/legacy';
import { DISCS, discLayer, discShare } from '../core/star';
import { workingIn } from './tab-star';
import { METAL_TINT, itemGlyph } from './icons';
import { itemMedal, medal, uiMedal } from './medal';
import { levelProgress } from '../core/formulas';
import { runSeconds } from '../core/runlog';
/** A short pointer at what to do next; vague on purpose. */
export function nextGoal(): string | null {
  const b = state.buildings;
  const need = (c: Cost) => ordered(c)
    .map(([k, v]) => `${ITEMS[k].name.toLowerCase()} ${fmt(Math.min(have(state, k), v))}/${fmt(v)}`).join(', ');
  if (!b.furnace) return `Build a Furnace: ${need(BUILDINGS.find((x) => x.id === 'furnace')!.cost)}.`;
  if (!b.sawpit) return 'Build a Sawpit so you can saw planks.';
  if (!discovered(state, 'bronzeOre')) return 'Explore Kettle Hollow to find copper and tin.';
  if (!b.anvil) return have(state, 'planks') >= 1 || state.revealed.includes('bld:anvil') ? 'Burn some logs into charcoal, smelt a few bronze bars, and build an Anvil.' : 'Burn some logs into charcoal and smelt a few bronze bars. Saw some planks at the Sawpit too: the Anvil needs them.';
  if (state.tools.pickaxe.tier < 1) return 'Forge a Bronze pickaxe.';
  // Something new you could use, waiting to be found close to home.
  if (b.dock && !discovered(state, 'shrimp')) return 'Explore Kettle Hollow for somewhere to fish.';
  if (canFight(state) && !discovered(state, 'enemy:1')) return 'Explore Kettle Hollow for something to fight.';
  if (!state.trials.includes('bronze')) return 'Build the smithy.';
  if (state.stats.commissions === 0) return 'Someone in town wants your work. Deliver a commission.';
  if (state.inn < 1) return 'Build the Inn.';
  if (!state.hirelings.length) return 'Save some crowns. Someone may come asking for work.';
  if (!state.trials.includes('iron')) return 'Build the blast furnace.';
  if (!b.plot) return 'Build the Farm and grow some crops.';
  // Name a project only once the Town tab shows it (Steel age: the crossing has to be found first).
  if (!state.trials.includes('steel')) return discovered(state, 'crossing') ? 'Build the river bridge to leave the valley.' : 'Explore Valley Head for a way across the river.';
  if (!state.projects.includes('bridge')) return 'The Saltreach is across the river. The town needs a bridge.';
  // The ferry only once the island has been found (2026-12-04: it said "build the ferry" before you'd seen the island).
  if (!state.trials.includes('titanium')) {
    if (!discovered(state, 'island')) return state.outposts?.[4] ? 'Explore the Saltreach: there is more out along the coast.' : 'Build the Saltreach outpost, and keep exploring the coast.';
    return state.outposts?.[4] ? 'Build the island ferry.' : 'Build the Saltreach outpost.';
  }
  if (!state.trials.includes('cobalt')) return !state.projects.includes('ferry') ? 'Explore the Saltreach: sailors say there is an island out past the reef.' : state.outposts?.[5] ? 'Stabilise the high pass.' : 'Mine cobalt on Bluewater Isle and build the Bluewater outpost.';
  if (!state.trials.includes('mithril')) return !discovered(state, 'mithrilOre') ? 'Cross the high pass and explore Mistmere. Bring food: it is a long way.' : state.outposts?.[6] ? 'Build the ash road.' : 'Mine mithril at Mistmere and build the Mistmere outpost.';
  if (!state.trials.includes('adamantine')) {
    if (!discovered(state, 'adamantineOre')) return 'Climb the ash road and explore the Ashen Steps. Bring plenty of food.';
    if (!state.outposts?.[7]) return 'Mine adamantine on the Ashen Steps and build the Ashen Steps outpost.';
    if (!state.projects.includes('gorgeBridge')) return 'Build the gorge bridge across to Hollowcrown.';
    if (!state.outposts?.[8]) return 'Explore Hollowcrown, chop ironwood and build the Hollowcrown outpost.';
    return 'Clear the old way down to Emberfall.';
  }
  if (!state.trials.includes('orichalcum')) return !discovered(state, 'orichalcumOre') ? 'Go down the old way and explore the ruins of Emberfall.' : state.outposts?.[9] ? 'Relight the old forge.' : 'Dig orichalcum scrap in the ruins and build the Emberfall outpost.';
  return null;
}
/**
 * What you hold of each item for the away recap: the Storehouse plus what's in your pack and your hirelings' packs,
 * as far as the Storehouse has room for it (a pack still on its way home counts as gained).
 */
function holdings(): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = { ...state.bank };
  const carried: Partial<Record<ItemId, number>> = {};
  for (const p of [state.pack, ...state.hirelings.map((h) => h.pack)]) {
    for (const [k, v] of Object.entries(p ?? {}) as [ItemId, number][]) carried[k] = (carried[k] ?? 0) + v;
  }
  for (const [k, v] of Object.entries(carried) as [ItemId, number][]) {
    const cap = itemCap(state, k) ?? Infinity;
    out[k] = Math.max(out[k] ?? 0, Math.min(cap, (out[k] ?? 0) + v));
  }
  return out;
}
export function offlineCatchUp(now = Date.now()): void {
  const before = { crowns: state.crowns, altar: state.altarItems, bank: holdings(), lost: { ...(state.stats.lostByItem ?? {}) }, lv: Object.fromEntries(SKILLS.map((s) => [s.id, level(state, s.id)])),
    crewRest: state.stats.crewRestS ?? 0, idle: state.stats.jobAwayS?.idle ?? 0, hadJob: !!state.job };
  const awayS = (now - state.lastTick) / 1000;
  const sim = catchUp(state, now);
  if (sim < 60) return;
  setBanner(awaySummary(before, awayS, sim));
}

/** Time away with no job before the away summary says so: 10 minutes. */
const NO_JOB_AWAY_S = 10 * 60;

/** Nudges for the away summary (nudges.ts; first run): what the time away cost. */
function awayNudges(before: { crewRest?: number; idle?: number; hadJob?: boolean }, awayS: number, sim: number): [string, string][] {
  if (!nudgesOn(state)) return [];
  const out: [string, string][] = [];
  // Only when it's bad (2026-12-03): half or more of the time away lost, for the crew (all of them added up) or for you.
  const rest = (state.stats.crewRestS ?? 0) - (before.crewRest ?? 0);
  if (state.hirelings.length && rest >= 0.5 * sim * state.hirelings.length) out.push(['Your crew', `Your hirelings rested for ${dur(rest)} between them, because the Storehouse was full. Before a long time away, give them jobs that make things: made goods have no limit.`]);
  const idle = (state.stats.jobAwayS?.idle ?? 0) - (before.idle ?? 0);
  if (before.hadJob && idle >= 0.5 * sim) out.push(['Your job', `Your job stopped, and you had nothing to do for ${dur(idle)}.`]);
  // Left with no job at all (2026-12-04, from the stats: one player had 12 hours of time away with no job).
  if (!before.hadJob && sim >= NO_JOB_AWAY_S) out.push(['Your job', `You left without a job, so you made nothing yourself for ${dur(sim)}. Pick a job before you go: it keeps going while you're away.`]);
  if (awayS > offlineLimit(state)) out.push(['Time away', `You were gone ${dur(awayS)}, and only ${dur(offlineLimit(state))} counted. Each Inn level adds ${INN_OFFLINE_S / 60} minutes.`]);
  return out;
}

/** How many gains "Made" names before "and N more". */
const AWAY_MADE = 5;
/** An item's worth for ranking gains; items with no price (gems, drops) count by number alone. */
const worth = (k: ItemId): number => { try { return itemValueSeconds(k); } catch { return 1; } };

/** The "While you were away" banner: levels, the most valuable things made, crowns, what ran out and what didn't fit. */
export function awaySummary(before: { crowns: number; altar: number; bank: Partial<Record<ItemId, number>>; lost: Partial<Record<ItemId, number>>; lv: Record<string, number>; crewRest?: number; idle?: number; hadJob?: boolean }, awayS: number, sim: number): string {
  const now = holdings();
  const changes = (Object.keys(ITEMS) as ItemId[])
    .map((k) => [k, (now[k] ?? 0) - (before.bank[k] ?? 0)] as const)
    .filter(([, d]) => Math.abs(d) >= 1);
  const count = (k: ItemId, d: number) => `${fmt(Math.abs(d))} ${itemName(k, Math.abs(Math.floor(d))).toLowerCase()}`;
  const made = changes.filter(([, d]) => d > 0).sort((a, b) => b[1] * worth(b[0]) - a[1] * worth(a[0]));
  const ranOut = changes.filter(([k, d]) => d < 0 && have(state, k) < 1).map(([k]) => itemName(k, 2).toLowerCase());
  const lost = (Object.entries(state.stats.lostByItem ?? {}) as [ItemId, number][])
    .map(([k, n]) => [k, n - (before.lost[k] ?? 0)] as const).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]);
  const lvls = SKILLS.filter((s) => level(state, s.id) > before.lv[s.id]).map((s) => `${s.name} ${level(state, s.id)}`);
  const capped = awayS > offlineLimit(state) ? ` (away ${dur(awayS)}, the offline limit is ${dur(offlineLimit(state))})` : '';
  const crowns = state.crowns - before.crowns;
  const pool = (k: ItemId) => { const p = ITEMS[k].pool; const row = p && POOL_ROWS.find(([id]) => id === p); return row ? ` (the ${row[1].toLowerCase()} are full)` : ''; };
  const altar = state.altarItems - before.altar;
  const also = [altar >= 1 ? `The altar drew in ${fmt(altar)} more.` : '', state.board.unlocked ? 'The commission board has new orders.' : ''].filter(Boolean).join(' ');
  // Each kind of change gets a small heading of its own; a section with nothing to say is left out.
  const sections: [string, string][] = ([
    ['Levels', lvls.length ? `${lvls.length > 1 ? `${lvls.slice(0, -1).join(', ')} and ${lvls[lvls.length - 1]}` : lvls[0]}` : ''],
    ['Crowns', Math.abs(crowns) >= 1 ? `${crowns >= 0 ? '+' : '−'}${fmt(Math.abs(crowns))} from the taproom, traders and wages` : ''],
    ['Made', made.length ? `${made.slice(0, AWAY_MADE).map(([k, d]) => `+${count(k, d)}`).join(', ')}${made.length > AWAY_MADE ? `, and ${made.length - AWAY_MADE} more` : ''}` : ''],
    ['Ran out', ranOut.join(', ')],
    ["Didn't fit", lost.length ? `${lost.slice(0, 3).map(([k, n]) => `${count(k, n)}${pool(k)}`).join(', ')}${lost.length > 3 ? `, and ${lost.length - 3} more` : ''}` : ''],
    ['Also', also],
    ...awayNudges(before, awayS, sim),
  ] as [string, string][]).filter(([, body]) => body);
  if (!sections.length) sections.push(['Nothing changed', 'Your jobs had nothing to do while you were away.']);
  const all = changes.length ? `<details class="away-all"><summary>Everything that changed</summary><ul>${changes.map(([k, d]) => `<li>${d > 0 ? '+' : '−'}${count(k, d)}</li>`).join('')}</ul></details>` : '';
  // A window over everything else, closed with OK or by tapping outside it.
  return `<button class="away-back" data-act="dismiss" aria-label="Close" tabindex="-1"></button><div class="away" role="dialog" aria-modal="true" aria-labelledby="away-h"><h3 id="away-h">While you were away: ${dur(sim)}${capped}</h3>${sections.map(([h, body]) => `<section class="away-sec"><h4>${h}</h4><p>${body[0].toUpperCase()}${body.slice(1)}</p></section>`).join('')}${all}<div class="away-ok"><button class="primary" data-act="dismiss">OK</button></div></div>`;
}
// ---------- Panels ----------

/**
 * The header's chips: crowns, then what's affecting you (potion buffs, your ring, the town's event). Each effect
 * chip opens the Active effects sheet; on phones they fold into one chip so the header stays one row.
 */
export function renderTop(): string {
  // The purse (2026-12-06): crowns and what the purse holds, red when it's full.
  const full = state.crowns >= purseCap(state);
  const crowns = state.board.unlocked ? `<span class="chip crowns${full ? ' full' : ''}" title="${fmt(state.crowns)} of ${fmt(purseCap(state))} crowns${full ? ': the purse is full' : ''}">${gi('crown')} ${fmt(state.crowns)}<small> / ${fmt(purseCap(state))}</small></span>` : '';
  const fx = activeEffects();
  const parts = [
    fx.buffs.length ? `${gi('potion')} ${fx.buffs.join(', ')}` : '',
    fx.ring ? `${gi('ring')} ${fx.ring}` : '',
    fx.event ? `${gi('tabTown')} ${fx.event}` : '',
  ].filter(Boolean);
  const n = fx.buffs.length + (fx.ring ? 1 : 0) + (fx.event ? 1 : 0);
  const chips = parts.map((p) => `<button class="chip fx-chip" data-act="effects">${p}</button>`).join('');
  const fold = n ? `<button class="chip fx-fold" data-act="effects" aria-label="${n} active effect${n > 1 ? 's' : ''}">${gi('sparkle')} ${n}</button>` : '';
  return `${crowns}${chips}${fold}`;
}

/** A Make for a board order (2026-12-14), as a short line: "For the board: 5 iron helms". */
export function orderLine(): string {
  const o = state.order;
  return !o ? '' : o.act ? `Making what's missing for ${o.label}${onTheWay(o)}` : `For the board: ${o.label.replace(/ for the board$/, '')}`;
}

/** The job to show: the one you picked while you walk home to it (2026-12-16), or the one you're on. Stopping still shows the walk. */
const shownJob = (): GameState['job'] => pickedNext(state.job) ?? state.job;
/** Walking home to a job you picked: its name is in the title already. */
const switching = (): boolean => !!pickedNext(state.job) && runwayKey(shownJob()) !== runwayKey(state.job);

export function jobTitle(): { title: string; phase: string } {
  const t = stepTitle();
  return active(state.order) ? { ...t, phase: t.phase ? `${t.phase} · ${orderLine().toLowerCase()}` : orderLine() } : t;
}

function stepTitle(j = state.job): { title: string; phase: string } {
  if (j === state.job && switching()) return { title: stepTitle(shownJob()).title, phase: 'Walking home first' };
  if (!j) return { title: 'Idle', phase: 'Pick a skill, then something to do.' };
  if (j.kind === 'gather') {
    const n = nodeById(j.node);
    const verb = n.skill === 'mining' ? 'Mining' : n.skill === 'fishing' ? 'Fishing' : 'Chopping';
    const then = j.phase === 'back' && j.then !== undefined
      ? j.then === null && !active(state.order) ? ', then stopping' : '' : '';
    const sc = j.short ? ' · shortcut' : '';
    const gathering = state.dropMode && !active(state.order) ? 'Dropping as you go' : j.dropping ? 'Pack full, no room at home: dropping until there is' : 'Gathering into your pack';
    const phase = j.phase === 'out' ? `Walking out to ${areaTo(n.rung)}${sc}` : j.phase === 'gather' ? `${gathering}${j.frenzy ? ' · frenzy' : ''}` : `${j.home ? 'Carrying it home yourself: the outpost crew is behind' : outpostWorks(state, n.rung) ? 'Walking back to the outpost' : 'Walking back to the storehouse'}${then}${sc}`;
    return { title: `${verb}: ${n.name}`, phase };
  }
  if (j.kind === 'trade') return { title: 'Trading', phase: 'At the market stall' };
  if (j.kind === 'farm') {
    // Name the step, crop and plot in the title, since the phone bar shows only the title and one line.
    const b = j.bed !== undefined ? state.beds[j.bed] : undefined;
    if (!b || !j.task) return { title: 'Tending the farm', phase: 'Looking over the plots' };
    const crop = j.task === 'plant' && b.owner === undefined ? b.next ?? b.crop : b.crop; // a plot sows its next crop
    return { title: `${j.task === 'harvest' ? 'Harvesting' : 'Planting'} ${ITEMS[crop].name.toLowerCase()} · plot ${j.bed! + 1}`, phase: 'Tending the farm' };
  }
  if (j.kind === 'cook') return { title: `Cooking ${ITEMS[j.dish].name}`, phase: j.fuelling ? 'Adding fuel to the fire' : 'At the kitchen' };
  if (j.kind === 'chain') return { title: 'Chain', phase: '' };
  if (j.kind === 'enchant') return { title: `Enchanting: ${ENCHANT_TARGETS.find((t) => t.id === j.target)!.name}`, phase: `At the sanctum · tier ${j.tier} ${POOL_NAMES[j.pool].toLowerCase()}` };
  if (j.kind === 'explore') {
    const [f, t] = exploredCount(state, j.area);
    const n = exploreParts(j.area);
    const part = n > 1 ? ` · part ${(j.part ?? 0) + 1} of ${n}` : '';
    const then = j.then !== undefined ? (j.then === null && !active(state.order) ? ', then stopping' : '') : '';
    const what = foraging(state, j.area) ? `Foraging ${areaPlace(j.area)}` : `Exploring ${areaTo(j.area)}`;
    if (j.phase === 'out') return { title: what, phase: `Walking out to ${areaTo(j.area)}` };
    if (j.phase === 'back') return { title: `Exploring ${areaTo(j.area)}`, phase: `Walking home${then}` };
    if (foraging(state, j.area)) return { title: `Foraging ${areaPlace(j.area)}`, phase: `${j.area === 1 ? 'Berries and odds and ends' : 'Odds and ends'}${part}` };
    return { title: `Exploring ${areaTo(j.area)}`, phase: `${f === t ? 'Fully explored' : 'Looking for something new'}${part}` };
  }
  if (j.kind === 'fight') {
    const e = enemyByArea(j.area);
    const foeName = j.boss ? enemyByArea(j.area).boss : null;
    const then = j.phase === 'back' && j.then !== undefined ? (j.then === null && !active(state.order) ? ', then stopping' : '') : '';
    const phase = j.phase === 'out' ? `Walking out to ${areaTo(j.area)}` : j.phase === 'fight' ? (j.wait ? 'Waiting for the next one' : foeName ? `Fighting ${foeName}` : `Fighting a ${e.name.toLowerCase()}`)
      : j.phase === 'rest' ? 'Resting at home' : j.ko ? 'Being carried home' : `Walking home with the spoils${then}`;
    return { title: `Fighting: ${e.name}s`, phase };
  }
  if (j.kind === 'scavenge') return { title: 'Scavenging', phase: '' }; // hirelings only
  if (j.kind === 'tend') return { title: 'Tending the altar', phase: '' }; // hirelings only
  if (j.kind === 'star') {
    const d = DISCS[j.disc];
    return { title: `The Masterwork: ${d.name.toLowerCase()}`, phase: j.wait ? 'Waiting for your hirelings to bring more' : `${workingIn(j.disc, j.part)} · layer ${discLayer(state, j.disc) + 1} of 10` };
  }
  if (j.kind === 'raise') {
    const p = PROJECTS.find((x) => x.id === j.project)!, [verb, built] = workWords(p.id);
    return { title: `${verb} ${projectThing(p)}`, phase: `${stageNow(state, p.id)?.name ?? ''} · ${Math.floor(workShare(state, p.id) * 100)}% ${built}` };
  }
  const r = recipeById(j.recipe);
  // Smelt n, then forge (2026-12-14): say what comes next.
  const then = j.until && j.then?.kind === 'craft' ? `, then ${recipeById(j.then.recipe).name.replace(/ \(rough .*\)$/, '').toLowerCase()}` : '';
  const at = `At the ${BUILDINGS.find((b) => b.id === r.station)!.name.toLowerCase()}${then}`;
  if (r.heats) { // the bar in the furnace: how many of its heats are done
    const bar = Object.keys(r.outputs)[0] as ItemId;
    const done = Math.round((have(state, bar) % 1) * r.heats) % r.heats;
    return { title: r.name, phase: `${at} · heat ${done + 1} of ${r.heats}` };
  }
  return { title: r.name, phase: at };
}

// How long the current job runs with what's in the Storehouse now. A 24-hour look ahead is too slow for every
// frame, so it's worked out again every 15 seconds, or at once when the job changes.
export let runway: { key: string; at: number; r: Runway | null } = { key: '', at: 0, r: null };
export function currentRunway(): Runway | null {
  // Keyed on the job alone (2026-12-03): it used to include every field of the job, so in a fight each hit (the foe's
  // HP) set off a fresh 24-hour look ahead, which froze phones for most of a second.
  const key = runwayKey(shownJob());
  const now = performance.now();
  if (key !== runway.key || now - runway.at > 15_000) runway = { key, at: now, r: key ? jobRunway(state) : null };
  return runway.r;
}
export function runwayHtml(inline = false): string {
  // A Make for a board order gathers what runs short itself, so "runs out" would only alarm (2026-12-14).
  // Nor while building: a stage's materials are in already.
  const r = active(state.order) || state.job?.kind === 'raise' ? null : currentRunway();
  if (!r) return '';
  const name = r.item ? ITEMS[r.item].name : '';
  const [text, tone] = r.seconds === 0 ? [`No room for more ${name.toLowerCase()}`, 'short']
    : r.kind === 'full' ? [`${name} full in ${hrs(r.seconds!)}`, '']
      : r.kind === 'out' ? [r.short ? `Out of ${itemName(r.short, 2).toLowerCase()} in ${hrs(r.seconds!)}` : `Runs out of materials in ${hrs(r.seconds!)}`, '']
        : ['Runs for 24 h or more', ''];
  return inline ? ` · <span class="${tone}">${text}</span>` : `<div class="runway ${tone}">${gi('storage')} ${text}</div>`;
}

/** The job as a badge: what it makes, with a ring for how far along it is (2026-12-15). */
function jobMedal(): string {
  const j = shownJob();
  if (!j) return uiMedal('unknown', { segs: [0] });
  const o = active(state.order) && Object.entries(state.order.need)[0] as [ItemId, number] | undefined;
  const order = o ? [Math.min(1, have(state, o[0]) / o[1])] : null; // a Make: how much of it you have
  switch (j.kind) {
    case 'gather': return itemMedal(nodeById(j.node).item, { segs: order ?? [switching() ? 0 : packCount(state) / packCapacity(state)] });
    case 'craft': {
      const r = recipeById(j.recipe), out = Object.keys(r.outputs)[0] as ItemId;
      return itemMedal(out, { segs: order ?? (r.heats ? [have(state, out) % 1] : skillRing()) });
    }
    case 'cook': return itemMedal(j.dish, { segs: order ?? skillRing() });
    case 'fight': return uiMedal('combat', { segs: [Math.max(0, state.hp / maxHp(state))] });
    case 'explore': { const [f, t] = exploredCount(state, j.area); return uiMedal('compass', { segs: [t ? f / t : 1] }); }
    case 'raise': return uiMedal('skConstruction', { segs: [workShare(state, j.project)] });
    case 'star': return medal(AREA_STAR(j.disc), { segs: [discShare(state, j.disc)] });
    case 'enchant': return uiMedal('skMagic', { segs: skillRing() });
    case 'farm': return uiMedal('skFarming', { segs: skillRing() });
    default: return uiMedal('skills', { segs: [0] });
  }
}
const AREA_STAR = (d: number): [string, string] => [DISCS[d].icon, METAL_TINT[METALS[d].id]];
/** No end in sight (smelting until you stop): the ring is the skill's next level. */
function skillRing(): number[] {
  const sk = state.job ? currentTraining()?.skill : null;
  return [sk ? levelProgress(state.xp[sk]) : 0];
}
/** The colour of what you're working, for its bar; nothing for work that has no colour of its own. */
function jobTint(): string {
  const j = shownJob();
  const c = !j ? '' : j.kind === 'gather' ? itemGlyph(nodeById(j.node).item)[1] : j.kind === 'craft' ? itemGlyph(Object.keys(recipeById(j.recipe).outputs)[0] as ItemId)[1] : j.kind === 'cook' ? itemGlyph(j.dish)[1] : j.kind === 'star' ? METAL_TINT[METALS[j.disc].id] : '';
  return c.startsWith('#') ? ` style="background:${c}"` : '';
}

export function renderJob(): string {
  const j = state.job;
  const { title, phase } = jobTitle();
  let body = '';
  if (j) {
    body += `<div class="job-rows"><div><div class="job-row-label"><span>Current step</span><span data-step-label></span></div>
      <div class="bar big"><i data-step${jobTint()}></i></div></div>`;
    if (j.kind === 'gather') {
      const n = nodeById(j.node);
      const cap = packCapacity(state);
      const fill = cap * (gatherTime(state, n) / gatherYield(state, n));
      const trip = roundTrip(state, j);
      const eff = fill / (fill + trip);
      // The pack on one line; hauling efficiency is in its tooltip.
      body += `<div title="Hauling efficiency here: ${Math.round(eff * 100)}% · trip ${dur(trip)}${!j.home && outpostWorks(state, n.rung) ? ' to the outpost' : ''}"><div class="job-row-label"><span>Pack</span><span>${fmt(packCount(state))} / ${cap} · trip ${dur(trip)}</span></div>
        <div class="bar pack"><i style="width:${Math.min(100, (packCount(state) / cap) * 100)}%"></i></div></div>`;
    }
    if (j.kind === 'fight') {
      const cap = packCapacity(state);
      const hpMax = maxHp(state);
      const foe = j.phase === 'fight' && j.foe !== undefined ? ` · their HP ${j.foe}/${foeOf(j).hp}` : '';
      body += `<div><div class="job-row-label"><span>Hitpoints</span><span>${Math.max(0, Math.round(state.hp))} / ${hpMax}${foe}</span></div>
        <div class="bar big hp"><i style="width:${Math.max(0, Math.min(100, (state.hp / hpMax) * 100))}%"></i></div></div>
        <div><div class="job-row-label"><span>Pack</span><span>${fmt(foodIn(state.pack))} food · ${fmt(packCount(state) - foodIn(state.pack))} spoils · ${cap} slots</span></div>
        <div class="bar big pack"><i style="width:${Math.min(100, (packCount(state) / cap) * 100)}%"></i></div></div>`;
    }
    body += '</div><div class="job-btns">';
    if (j.kind === 'gather' && j.phase !== 'back') body += btn('home', 'Head home');
    if (j.kind === 'fight' && j.phase !== 'back') body += btn('home', 'Head home');
    body += btn('mypick', 'Change job', { }) + btn('stop', 'Stop') + '</div>';
  } else body += `<div class="job-btns">${btn('mypick', 'Pick a job', { primary: true })}</div>`;
  const goal = nextGoal();
  // Hirelings with the same status share one chip ("Mara, Bren · Unpaid, refuses to work").
  const byStatus = new Map<string, { tone: string; names: string[] }>();
  for (const h of state.hirelings) {
    const st = crewStatus(h);
    const k = st.text.replace(/^Working: /, '');
    const g = byStatus.get(k) ?? { tone: st.tone, names: [] };
    g.names.push(h.name.split(' ')[0]);
    byStatus.set(k, g);
  }
  const strip = byStatus.size
    ? `<div class="crew-strip">${[...byStatus].map(([text, g]) => `<button class="crew-chip ${g.tone}" data-act="atab:crew" title="${text}">${gi('hireling')} ${g.names.join(', ')} · ${text}</button>`).join('')}</div>` : '';
  // The Next line opens What now? (so there's no separate button for it).
  const next = goal ? `<button class="next-goal" data-act="help" title="What now?"><span>Next</span> ${goal}</button>`
    : '<div class="help-link"><button class="ghost-btn" data-act="help">What now?</button></div>';
  const train = trainingLine();
  // Nudges (nudges.ts) under the Next line. Phones hide this panel, so they show at the top of the Work tab there.
  const nudges = renderNudges();
  return `<h2>Current job</h2><div class="job-top">${jobMedal()}<div><div class="job-title${j ? '' : ' idle'}">${title}</div><div class="job-phase">${phase}</div>${train ? `<div class="job-train">${train}</div>` : ''}</div></div>${active(state.order) ? `<div class="runway">${gi('storage')} ${makeEta()}</div>` : runwayHtml()}${body}
    ${next}${nudges}${strip}`;
}

/** When you last had no job while playing (real time), for the idle nudge; null while you have one. */
let idleSince: number | null = null;
/** Seconds you've had no job while playing. */
export function idleSeconds(): number {
  if (state.job) { idleSince = null; return 0; }
  idleSince ??= Date.now();
  return (Date.now() - idleSince) / 1000;
}

/**
 * Make what's missing for the current age project (2026-12-14), under the nudges: one tap to gather and make what it
 * still needs and build it. Only once materials are all that's in the way (makeMissing).
 */
function projectMake(): string {
  const p = currentProject(state);
  if (!p) return '';
  const need = projectNeed(state, p);
  const ref = projectThing(p);
  return makeMissing(`project:${p.id}`, ref, need.items, !!projectLock(state, p.id) || state.crowns < need.crowns, `Assign someone to ${ref}`);
}

/** Up to two nudges (nudges.ts), most useful first, then Make what's missing for the age project. */
export function renderNudges(): string {
  const o = state.order;
  const wait = o?.wait ? `<div class="nudge wait" role="note">${gi('book')}<p>W${waitText()}, for ${o.label.replace(/ for the board$/, '')}.</p>${btn('makestop', 'Stop')}</div>` : '';
  return wait + projectMake() + workNudges(state, idleSeconds()).slice(0, 2).map((n) => (n.go
    ? `<button class="nudge" data-act="${goAct(n.go)}">${gi('book')}<p>${n.text}</p><span class="caret" aria-hidden="true">›</span></button>`
    : `<div class="nudge" role="note">${gi('book')}<p>${n.text}</p></div>`)).join('');
}

/** Phones only (CSS hides it elsewhere): a small second header row with the date and your crowns. */
export function renderTopSub(): string {
  const c = calendar(state.time);
  const crowns = state.board.unlocked ? `<span class="crowns${state.crowns >= purseCap(state) ? ' full' : ''}">${gi('crown')} ${fmt(state.crowns)}<small> / ${fmt(purseCap(state))}</small></span>` : '';
  const name = forgeName(state);
  return `<span>${name ? `${name} · ` : ''}Day ${c.day} · Year ${c.year}</span>${crowns}`;
}

export function renderClock(): string {
  const c = calendar(state.time);
  return `<span class="clock-icon" aria-hidden="true">${PHASE_ICON[c.phase]}</span>
    <span class="clock-text" title="Day ${c.day}, year ${c.year} · day ${Math.floor(runSeconds(state) / DAY_S) + 1} of this run${researched(state, 'almanac') ? ` · ${season(state)}: ${SEASON_TEXT[season(state)]}` : ''}"><strong>${c.phase}${researched(state, 'almanac') ? ` · ${season(state)}` : ''}</strong><small>Day ${c.day} · Year ${c.year}</small></span>
    <span class="clock-dial" aria-hidden="true"><i data-dayhand></i></span>`;
}

/** The skill your job is training, its level and the time to the next one ("Woodcutting 33 · ↑ 24 min"). */
export function trainingLine(): string {
  const tr = state.job ? currentTraining() : null;
  if (!tr?.skill) return '';
  const t = trainingFor(tr.skill);
  return `${SKILLS.find((x) => x.id === tr.skill)!.name} ${level(state, tr.skill)}${t ? ` · ↑ ${hrs(t)}` : ''}`;
}

/** What the job is doing this moment, short: "Walking out", "Gathering · pack 6/10", "Dropping · pack 10/10". */
function activityLine(): string {
  const j = state.job;
  if (!j) return '';
  if (switching()) return 'Walking home first';
  const pack = `pack ${fmt(packCount(state))}/${packCapacity(state)}`;
  if (j.kind === 'gather') {
    if (j.phase === 'out') return 'Walking out';
    if (j.phase === 'back') return j.home ? 'Walking home: the crew is behind' : outpostWorks(state, nodeById(j.node).rung) ? 'Walking to the outpost' : 'Walking home';
    return `${(state.dropMode && !active(state.order)) || j.dropping ? 'Dropping' : 'Gathering'}${j.frenzy ? ' · frenzy' : ''} · ${pack}`;
  }
  if (j.kind === 'fight') {
    const hp = `HP ${Math.max(0, Math.round(state.hp))}/${maxHp(state)} · ${fmt(foodIn(state.pack))} food`;
    return j.phase === 'out' ? 'Walking out' : j.phase === 'back' ? 'Walking home' : j.phase === 'rest' ? 'Resting at home' : `Fighting · ${hp}`;
  }
  return stepTitle().phase;
}

/**
 * Phones only: the current job pinned at the top. The title opens the job sheet; a small square stops working.
 * Then what's happening now (with the action's time left), the skill it trains, and a warning line when there is one.
 */
export function renderMobileTop(): string {
  const j = state.job;
  const { title } = jobTitle();
  if (!j) {
    const goal = nextGoal();
    return `<div class="mtop-row"><button class="mtop-job idle" data-act="mypick" aria-label="Pick a job"><span class="mtop-title">Pick a job</span><span class="caret" aria-hidden="true">▾</span></button></div>
      ${goal ? `<div class="mtop-sub"><span class="good">Next</span> ${goal}</div>` : ''}`;
  }
  // Nor while building: a stage's materials are in already.
  const r = active(state.order) || state.job?.kind === 'raise' ? null : currentRunway(); // a Make for an order gathers what runs short itself
  const name = r?.item ? ITEMS[r.item].name.toLowerCase() : '';
  const warn = !r ? '' : r.seconds === 0 ? `No room for more ${name}` : r.kind === 'out' ? `${r.short ? `Out of ${itemName(r.short, 2).toLowerCase()}` : 'Runs out'} in ${hrs(r.seconds!)}` : '';
  const walking = (j.kind === 'gather' || j.kind === 'fight') && (j.phase === 'out' || j.phase === 'back');
  const stop = '<button class="mtop-stop" data-act="stop" aria-label="Stop working" title="Stop working"><i aria-hidden="true"></i></button>';
  return `<div class="mtop-row"><button class="mtop-job" data-act="mypick" aria-label="${title}. Change job"><span class="mtop-medal">${jobMedal()}</span><span class="mtop-title">${title}</span><span class="caret" aria-hidden="true">▾</span></button>${stop}</div>
    <div class="mtop-line"><span>${activityLine()}</span><span class="mtop-time">${walking ? '<span data-leg></span>' : '<span data-step-label></span>'}</span></div>
    <div class="mtop-line"><span class="mtop-skill">${active(state.order) ? `<span class="good">${orderLine()}</span>` : trainingLine()}</span>${active(state.order) ? `<span>${makeEta().replace('Done in about', 'About').replace(/^(About .*)$/, '$1 left')}</span>` : ''}${warn ? `<span class="short">${warn}</span>` : r && r.kind === 'full' ? `<span>${ITEMS[r.item!].name} full in ${hrs(r.seconds!)}</span>` : ''}</div>
    <span class="bar"><i data-step${jobTint()}></i></span>`;
}

// ---------- Your own job picker ----------

/** Your job picker: the same sheet as the hirelings', with a tab per skill and each job's XP an hour. */
export function renderMyPicker(): string {
  const p = ui.myPicker;
  if (!p) return '';
  const groups = [...new Set(p.rows.map((r) => r.group))];
  const group = groups.includes(p.group) ? p.group : groups[0] ?? '';
  const cur = state.job ? jobKey(shownJob()!) : '';
  const tabs = groups.map((g) => `<button class="${g === group ? 'on' : ''}" data-act="mypickgroup:${g}" aria-pressed="${g === group}">${g}${p.rows.some((r) => r.group === g && r.id === cur) ? '<i class="dot" title="Current job"></i>' : ''}</button>`).join('');
  const rows = p.rows.map((r, i) => ({ r, i })).filter(({ r }) => r.group === group).map(({ r, i }) =>
    `<button class="pick-row${r.id === cur ? ' on' : ''}" data-act="myjob:${i}"><span class="pic">${r.icon ? ic(r.icon) : gi(r.job.kind === 'fight' ? 'combat' : 'compass')}</span><span class="txt"><b>${r.label}</b><small>${r.note}${r.perHour >= 1 ? ` · about ${fmt(r.perHour)} XP an hour` : ''}</small></span>${r.id === cur ? '<span class="now">Current</span>' : ''}</button>`).join('');
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Pick a job">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>Pick a job</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-tabs">${tabs}</div>
      <div class="sheet-list">${rows || '<p class="empty">Nothing here yet.</p>'}</div>
      <div class="sheet-foot job-foot">${state.job ? '<button data-act="pickstop">Stop working</button>' : ''}<button data-act="help">What now?</button></div>
    </div>`;
}

/** Which picker row is the job you're on: gathering a node, a recipe, a dish, fighting or exploring an area. */
function jobKey(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return `gather:${j.node}`;
  if (j.kind === 'craft') return `craft:${j.recipe}`;
  if (j.kind === 'cook') return `cook:${j.dish}`;
  if (j.kind === 'fight') return `fight:${j.area}`;
  if (j.kind === 'explore') return `explore:${j.area}`;
  return j.kind;
}

export function openMyPicker(): void {
  ui.picker = null;
  ui.skillSheet = null;
  const rows = playerJobs(state);
  const cur = state.job ? jobKey(shownJob()!) : '';
  ui.myPicker = { group: rows.find((r) => r.id === cur)?.group ?? (SKILLS.find((x) => x.id === ui.skill)?.name ?? ''), rows };
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}
