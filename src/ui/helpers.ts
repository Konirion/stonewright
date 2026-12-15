// Small pieces every panel uses: number formats, buttons, sections, costs and recipe rows.
import { ic, gi } from './icons';
import { BuildingId, CROPS, Cost, ITEMS, itemName, ItemId, NODES, PoolId, PROJECTS, projectRef, RECIPES, RecipeDef, SKILLS, SkillId } from '../core/data';
import { goalAct } from '../core/goals';
import { choice } from './choice';
import { isTrade, tradeDef } from '../core/trades';
import type { GameState } from '../core/state';
import { crewStatus } from './tab-crew';
import { makeEta } from './make-eta';
import { log, makeLock, startCrewGoal, brewOutputs, canAfford, goalLock, have, inputsOf, level, recipeLock, recipeShort, recipeTime, unfoundInput } from '../core/engine';
import { DISCOVERIES, areaTo, knownAreas } from '../core/explore';
import { currentQuest } from '../core/journal';
import { xpPerAction } from '../core/formulas';
import { Phase } from '../core/town';
import { GearSlot } from '../core/combat';
import { nc, nt } from './reveals';
import { state, ui } from './store';
// ---------- Layout helpers ----------

/** Every unlocked entry, plus only the first locked one: the next thing to reach for, not the whole map. */
/** "Needs the river bridge" → "needs the river bridge": lower-case the first letter only, so names keep their capitals. */
export const lcFirst = (t: string): string => t[0].toLowerCase() + t.slice(1);

export function nextLockedOnly<T>(items: T[], locked: (x: T) => boolean, rank?: (x: T) => number): T[] {
  // With `rank`, the locked item shown is the one with the lowest rank (the soonest level), not the first in the list
  // (2026-12-02: Cooking showed Grilled salmon at 20 ahead of Shrimp Dumplings at 15).
  const lockedOnes = items.filter(locked);
  const next = rank ? lockedOnes.reduce<T | undefined>((m, x) => (m === undefined || rank(x) < rank(m) ? x : m), undefined) : lockedOnes[0];
  return items.filter((x) => !locked(x) || x === next);
}

/** Storehouse capacity: each pool's own kind of storage. */
export const POOL_ROWS: [PoolId, string][] = [['ore', 'Ore crates'], ['timber', 'Lumber racks'], ['fish', 'Fish barrels'], ['farm', 'Crop bins']];
/** A section with a heading that folds it away. `open` is the default until the player toggles it. */
export function section(id: string, label: string, body: string, open = true): string {
  const isOpen = ui.open[id] ?? open;
  return `<button class="section-toggle${isOpen ? ' open' : ''}" data-act="sect:${id}:${isOpen ? 1 : 0}" aria-expanded="${isOpen}">${label}</button>${isOpen ? body : ''}`;
}

/** The building that opens each skill. Mining, Woodcutting and Construction are open from the start. */
export const SKILL_BUILDING: Partial<Record<SkillId, BuildingId>> = {
  smithing: 'furnace', farming: 'plot', fishing: 'dock', cooking: 'firepit', crafting: 'bench', herblore: 'still', magic: 'sanctum',
};
// ---------- Formatting ----------

export function fmt(n: number, dp = 0): string {
  const v = dp ? Math.floor(n * 10 ** dp) / 10 ** dp : Math.floor(n + 1e-9);
  return v.toLocaleString(undefined, { maximumFractionDigits: dp });
}
export function dur(s: number): string {
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${Math.floor(s % 60)} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}
export const isBar = (k: ItemId) => k.endsWith('Bar') || k === 'hardPlanks'; // items that come in fractions
/** A count you hold: whole items, rounded down (bars too since 2026-12-01: a part-smelted bar isn't a bar yet). */
export const fmtItem = (_k: ItemId, n: number) => fmt(n);

/** A cost's items in one fixed order everywhere (the item list's order: raw first, then bars, then parts). */
export const ITEM_ORDER = new Map(Object.keys(ITEMS).map((k, i) => [k, i]));
/** An item's tier: its gathering spot or crop, else the recipe that makes it (bars, parts, gear, planks, cut gems). */
const ITEM_TIER = new Map((Object.keys(ITEMS) as ItemId[]).map((k) => [k,
  NODES.find((n) => n.item === k)?.rung ?? CROPS.find((c) => c.id === k)?.rung ?? RECIPES.find((r) => (r.outputs[k] ?? 0) > 0)?.rung ?? 0]));
/** Fuel goes last, whatever its tier, so a bar reads ore first ("5 iron ore + 8 coal"). */
const FUEL = new Set<ItemId>(['coal', 'charcoal']);
/** A cost's items, highest tier first (iron bars before bronze bars), then in the usual item order; fuel last. */
export const ordered = (c: Cost) => (Object.entries(c) as [ItemId, number][])
  .sort(([a], [b]) => Number(FUEL.has(a)) - Number(FUEL.has(b)) || (ITEM_TIER.get(b) ?? 0) - (ITEM_TIER.get(a) ?? 0) || (ITEM_ORDER.get(a) ?? 0) - (ITEM_ORDER.get(b) ?? 0));
export function costHtml(c: Cost): string {
  return ordered(c)
    // Every item by name, lowercase as in a sentence (2026-12-06: unseen items used to show as ???, which hid what to make).
    .map(([k, v]) => `<span class="${have(state, k) + 1e-9 < v ? 'short' : ''}">${fmt(v, isBar(k) ? 2 : 0)} ${itemName(k, v).toLowerCase()}</span>`)
    .join(', ');
}
/** What each "Make what's missing" button makes for, by its build action (filled as rows draw; main.ts reads it). */
export const goalFor = new Map<string, { label: string; items: Cost }>();
/**
 * "Make what's missing" for a build (2026-12-14): gathers and makes the materials you're short of, then builds it
 * (engine.ts startGoal). Shown only when materials are all that's in the way and every one can be made or gathered.
 * `blocked`: something else is (a level, a lock, crowns).
 */
export function makeMissing(act: string, label: string, items: Cost, blocked: boolean, text = "Make what's missing"): string {
  if (state.order?.act === act) return `<div class="make-missing"><span class="good">Making what's missing${text === "Make what's missing" ? '' : ` for ${label}`}${etaNote('you')}</span>${btn('stop', 'Stop')}</div>`;
  const crew = makingCrew({ act });
  if (crew) return `<div class="make-missing">${crew}</div>`;
  if (blocked || !goalAct(act) || canAfford(state, items)) return '';
  const mine = !goalLock(state, items);
  const hand = handTo(`hand:${act}`, !goalLock(state, items, true), (hid) => startCrewGoal(state, hid, { act, label, need: items }));
  if (!mine && !hand) return '';
  if (mine) goalFor.set(act, { label, items });
  return `<div class="make-missing">${mine ? btn(`makegoal:${act}`, text) : ''}${hand}</div>`;
}

/** A Make's time left, after what's being made: " · done in about 12 min". */
export const etaNote = (who: number | 'you'): string => { const t = makeEta(who); return t ? ` · ${t.startsWith('<') ? t.replace(/>(.)/, (m) => m.toLowerCase()) : lcFirst(t)}` : ''; };

/** A hireling already making this (2026-12-14): who, and a Stop that sends them back to their own job. */
export function makingCrew(g: { id?: number; act?: string }): string {
  const h = state.hirelings.find((x) => x.make && (g.act ? x.make.act === g.act : x.make.id === g.id));
  return h ? `<span class="good">${h.name.split(' ')[0]} is making it${etaNote(h.id)}</span>${btn(`crewstop:${h.id}`, 'Stop')}` : '';
}

/** A hireling's trade and what they're doing now, short, for the Hand to picker: "Blacksmith · Iron helm (3 of 5)". */
function jobNote(h: GameState['hirelings'][number]): string {
  const trade = h.job?.kind === 'chain' && isTrade(h.job.chain) ? `${tradeDef(h.job.chain).name} · ` : '';
  const now = crewStatus(h).text.replace(/^Working: /, '').split('. ')[0]; // the first sentence: no advice here
  return `${trade}${now[0].toUpperCase()}${now.slice(1)}`;
}

/**
 * Hand a Make to a hireling (2026-12-14): a picker of the paid hirelings, each with the job they'd put aside for it
 * (jobNote, 2026-12-15). Empty with no one to hand it to, or when it can't be made by the crew (`ok`).
 */
export function handTo(key: string, ok: boolean, start: (hid: number) => string | null): string {
  const crew = state.hirelings.filter((h) => !h.unpaid && !h.make);
  if (!ok || !crew.length) return '';
  return choice(key, 'Who makes it?', '', crew.map((h) => ({ value: String(h.id), label: h.name.split(' ')[0], note: jobNote(h) })),
    (v) => { const err = start(Number(v)); if (err) log(state, err); }, 'Hand to…');
}

/** Hand a board order to a hireling: like handTo, for the board's Make. */
export const handOrder = (id: number): string => {
  const c = state.board.list.find((x) => x.id === id);
  return c ? handTo(`handorder:${id}`, !makeLock(state, c, true), (hid) => startCrewGoal(state, hid, { id })) : '';
};
/** A multiplier as a bonus, the way every bonus is shown (2026-12-06): 1.52 → "+52%", 0.8 → "−20%". */
export const pctBonus = (x: number): string => `${x >= 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100)}%`;
/** A price with crowns: always the crown icon and amount first, then the items (2026-12-06, one style everywhere). */
export function priceHtml(crowns: number, items: Cost = {}): string {
  const c = crowns ? `<span class="${state.crowns < crowns ? 'short' : ''}">${gi('crown')} ${fmt(crowns)}</span>` : '';
  const its = costHtml(items);
  return [c, its].filter(Boolean).join(', ');
}
/** A small on/off switch for a setting (coal fuel, magma crystals, troll fat, bonemeal); group them in <div class="opts">. */
export const optToggle = (act: string, on: boolean, label: string, tip: string, note = '') =>
  `<button class="opt${on ? ' on' : ''}" data-act="${act}" role="switch" aria-checked="${on}" title="${tip}"><span class="opt-dot" aria-hidden="true"></span>${label}${note ? ` <small>${note}</small>` : ''}</button>`;
export const opts = (...items: string[]): string => { const x = items.filter(Boolean); return x.length ? `<div class="opts">${x.join('')}</div>` : ''; };
export const btn = (act: string, label: string, opts: { disabled?: boolean; primary?: boolean } = {}) =>
  `<button data-act="${act}"${opts.disabled ? ' disabled' : ''}${opts.primary ? ' class="primary"' : ''}>${label}</button>`;

/** A tap that goes to a screen and scrolls to a row there (main.ts 'go'). */
export const goAct = (go: { view: string; act?: string }): string => `go:${go.view}|${go.act ?? ''}`;

export const hrs = (sec: number): string => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))} min` : `${(sec / 3600).toFixed(1)} h`);
export function isActive(kind: string, id: string): boolean {
  const j = state.job;
  if (!j) return false;
  if (j.kind === 'gather' && kind === 'gather') return j.node === id && j.then === undefined;
  if (j.kind === 'craft' && kind === 'craft') return j.recipe === id;
  if (j.kind === 'cook' && kind === 'cook') return j.dish === id;
  if (j.kind === 'farm' && kind === 'farm') return true;
  if (j.kind === 'fight' && kind === 'fight') return String(j.area) === id && j.then === undefined;
  return false;
}

/** A cost multiplied out, rounded to clear floating-point dust (a bar's ore over its heats). */
const times = (c: Cost, n: number): Cost => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v! * n * 1e6) / 1e6]));
const qty = (v: number) => (v < 1 && Number.isInteger(1 / v) ? `1/${1 / v}` : Number.isInteger(v) ? fmt(v) : String(+v.toFixed(2)));
/** A cost as icons with numbers ("1 [ore] + 1 [charcoal]"), names in a tooltip: fits a recipe on one line on phones. */
/** Icons with amounts ("30 [ore] + 48 [coal]"), in the usual item order, or in the order given with `keep`. */
export const iconAmounts = (c: Cost, need?: Cost, keep = false) => (keep ? (Object.entries(c) as [ItemId, number][]) : ordered(c))
  .map(([k, v]) => `<span class="amt${need && have(state, k) < (need[k] ?? 0) - 1e-9 ? ' short' : ''}" title="${ITEMS[k].name}${need && have(state, k) < (need[k] ?? 0) - 1e-9 ? `: you have ${fmt(have(state, k), 1)}` : ''}">${qty(v)} ${ic(k)}</span>`).join(' + ');
export const amounts = (c: Cost) => ordered(c)
  .map(([k, v]) => `${v < 1 && Number.isInteger(1 / v) ? `1/${1 / v}` : Number.isInteger(v) ? fmt(v) : String(+v.toFixed(2))} ${ITEMS[k].name}`).join(' + ');

/** What a recipe is short of, by name ("coal, titanium ore"), or the full-storehouse reason. */
export function shortOf(r: RecipeDef): string | null {
  const why = recipeShort(state, r);
  if (!why) return null;
  const missing = (Object.entries(inputsOf(state, r)) as [ItemId, number][]).filter(([k, v]) => have(state, k) < v - 1e-9).map(([k]) => ITEMS[k].name.toLowerCase());
  return missing.length ? `short of ${missing.join(', ')}` : why;
}

/** The recipe to run for a gear piece: the cut-gem one if you can, else the rough-gem fallback (soft gates). */
export const roughOf = (r: RecipeDef): RecipeDef | undefined => RECIPES.find((x) => x.id === `${r.id}-rough`);
export function pickRecipe(r: RecipeDef): RecipeDef {
  const alt = roughOf(r);
  return alt && recipeShort(state, r) && !recipeShort(state, alt) ? alt : r;
}

/**
 * Locked things (standardised 2026-12-05): every list shows what's still locked as one "More to learn" row that never
 * names the thing, only what it takes, in one of three plain forms: a skill level ("Next unlock at Smithing 30."),
 * a place to explore ("Explore Greyback Hills more.", with an Explore button), or the age project once Town shows it.
 * Anything else is just VAGUE.
 */
export const VAGUE = 'Keep exploring and building to unlock more.';
export const teaser = (text: string, extra = ''): string =>
  `<div class="row unknown learn"><div><div class="name">${gi('unknown')} More to learn</div><div class="meta">${text}</div></div>${extra}</div><!--/learn-->`;
/** "Explore Greyback Hills more." with an Explore button, for an area you know; otherwise the vague line. */
export function exploreTeaser(area: number): string {
  return knownAreas(state).includes(area) ? teaser(`Explore ${areaTo(area)} more.`, btn(`explore:${area}`, 'Explore')) : teaser(VAGUE);
}
/** Any lock reason as a teaser: a skill level says which, and everything else stays vague. */
export function lockTeaser(lock: string, area?: number): string {
  const sk = SKILLS.find((x) => new RegExp(`^Needs ${x.name} \d+`).test(lock));
  if (sk) return teaser(`Next unlock at ${sk.name} ${/\d+/.exec(lock)![0]}.`);
  if (area !== undefined && /^Not (found|discovered) yet/.test(lock)) return exploreTeaser(area);
  return teaser(VAGUE);
}
/** A thing you haven't the level for yet: say what level, not what it is. Null if every level is met. */
export function moreToLearn(reqs: [SkillId, number | undefined][]): string | null {
  const miss = reqs.find(([k, v]) => v !== undefined && level(state, k) < v);
  if (!miss) return null;
  const name = SKILLS.find((x) => x.id === miss[0])!.name;
  return teaser(`Next unlock at ${name} ${miss[1]}.`);
}
export const isLearn = (h: string) => h.startsWith('<div class="row unknown learn"');
/** A list's rows with its "More to learn" teaser last, and only the nearest one. */
export const learnLast = (rows: string[], after = ''): string => rows.filter((h) => !isLearn(h)).join('') + after + (rows.find(isLearn) ?? '');
/** The same for a list that's already joined: lift the teasers out and put the first back at the end. */
export const LEARN_RE = /<div class="row unknown learn">.*?<!--\/learn-->/gs;
export const learnLastHtml = (html: string): string => {
  const found = html.match(LEARN_RE);
  return found ? html.replace(LEARN_RE, '') + found[0] : html;
};

/**
 * In place of a recipe behind an age project (2026-12-04): what unlocks it, without naming the recipe or its metal.
 * The project is named only once Town shows it (the current age's project, found); otherwise just "keep going".
 */
export function ageRow(trial: string): string {
  const p = PROJECTS.find((x) => x.gate === trial);
  const seen = !!p && currentQuest(state)?.metal === trial && (!p.discovery || state.discovered.includes(p.discovery));
  return teaser(seen ? `Next unlock needs ${projectRef(p!)}.` : VAGUE);
}

/** In place of a recipe whose ore, logs, coal or fish you haven't found: where to look, never what's missing (2026-12-05). */
export function findHint(item: ItemId): string {
  const ids = new Set(NODES.filter((n) => n.item === item).map((n) => n.id));
  const area = Object.entries(DISCOVERIES).find(([, l]) => l.some((d) => ids.has(d.id)))?.[0] ?? '1';
  return exploreTeaser(Number(area));
}

export function recipeRow(r: RecipeDef): string {
  const alt = roughOf(r);
  const use = pickRecipe(r);
  const lock = recipeLock(state, use);
  // Not yet learned: don't show what it is, just how to get there.
  const gate = lock ? moreToLearn([[r.skill, r.level]]) : null;
  if (gate) return gate;
  // Behind an age project, or needing something you haven't found: a hint in its place, never its name (2026-12-04).
  if (lock && r.trial && !state.trials.includes(r.trial)) return ageRow(r.trial);
  const unfound = lock ? unfoundInput(state, use) : null;
  if (unfound) return findHint(unfound);
  // Missing inputs show as red numbers; a line only for any other reason (no room in the Storehouse).
  const need = inputsOf(state, use);
  const missing = (Object.entries(need) as [ItemId, number][]).some(([k, v]) => have(state, k) < v - 1e-9);
  const why = lock ? null : shortOf(use);
  const short = missing ? null : why;
  const active = isActive('craft', r.id) || (!!alt && isActive('craft', alt.id));
  const xp = xpPerAction(r.rung) * (r.xpMult ?? 1);
  const altLine = alt ? `<div class="meta">or ${iconAmounts(alt.inputs, alt.inputs)}${use === alt ? ' <span class="good">(using rough)</span>' : ''}</div>` : '';
  // One line of icons with numbers; the names, XP and any note are in the tooltip.
  const inOut = r.heats
    ? `${iconAmounts(times(inputsOf(state, r), r.heats), need)} → ${iconAmounts(times(r.outputs, r.heats))} · ${r.heats} × ${recipeTime(state, r).toFixed(1)} s · ${xp.toFixed(1)} XP`
    : `${iconAmounts(inputsOf(state, r), need)} → ${iconAmounts(brewOutputs(state, r))} · ${recipeTime(state, r).toFixed(1)} s · ${xp.toFixed(1)} XP`; // brews show their real doses; XP on the row since 2026-12-06 (no hover on phones)
  const tip = `${amounts(r.heats ? times(inputsOf(state, r), r.heats) : inputsOf(state, r))} → ${amounts(r.heats ? times(r.outputs, r.heats) : brewOutputs(state, r))}${r.heats ? ` in ${r.heats} heats` : ''} · Level ${r.level} · ${xp.toFixed(1)} XP each${r.note ? ` · ${r.note}` : ''}`;
  return `<div class="row slim${active ? ' active' : ''}${nc(`recipe:${r.id}`)}" title="${tip}"><div><div class="name">${ic(Object.keys(r.outputs)[0] as ItemId)} ${r.name}${nt(`recipe:${r.id}`)}</div>
    <div class="meta io">${inOut}</div>${altLine}
    ${short ? `<div class="meta short">${short[0].toUpperCase()}${short.slice(1)}</div>` : ''}
    ${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${active ? btn('stop', 'Stop') : btn(`craft:${use.id}`, 'Start', { disabled: !!lock || !!why, primary: !lock && !why })}</div>`;
}

export const GEAR_SLOTS: GearSlot[] = ['Weapon', 'Body', 'Shield', 'Helm'];

export const PHASE_ICON: Record<Phase, string> = { Morning: gi('morning'), Day: gi('day'), Evening: gi('evening'), Night: gi('night') };

export const BANK_TABS: SkillId[] = ['mining', 'woodcutting', 'fishing', 'farming', 'smithing', 'cooking', 'crafting', 'herblore', 'construction', 'attack'];

/**
 * Balanced rows (2026-12-02): at most `max` a row, spread as evenly as the rows allow (5 makes 3 + 2, 9 makes 3 + 3 + 3,
 * 11 at most 4 a row makes 4 + 4 + 3), so every row fills the width.
 */
export function balancedRows<T>(items: T[], max: number): T[][] {
  const rows = Math.max(1, Math.ceil(items.length / max));
  const out: T[][] = [];
  let i = 0;
  for (let r = 0; r < rows; r++) { const n = Math.ceil((items.length - i) / (rows - r)); out.push(items.slice(i, i + n)); i += n; }
  return out;
}
export interface TabDef { id: string; label: string; act: string; on: boolean; dot?: boolean }
/** Rectangular tabs in balanced rows, at most 4 a row, every row stretched to the full width (Camp, Town, Journal). */
export const tabGrid = (tabs: TabDef[], max = 4): string =>
  `<div class="tab-grid">${balancedRows(tabs, max).map((row) => `<div class="tab-row">${row.map((x) =>
    `<button class="${x.on ? 'on' : ''}" data-act="${x.act}" aria-pressed="${x.on}">${x.label}${x.dot ? '<span class="tab-dot" aria-hidden="true"></span>' : ''}</button>`).join('')}</div>`).join('')}</div>`;

/** A length of work: "45 min", "5 h 37 min". */
export const hm = (s: number): string => { const m = Math.round(s / 60); return s < 60 ? `${Math.round(s)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 && m < 600 ? ` ${m % 60} min` : ''}`; };
