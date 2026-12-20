// Small pieces every panel uses: number formats, buttons, sections, costs and recipe rows.
import { findCrop, findRecipe, nodeOf, nodesOf, recipesFor } from '../core/lookup';
import { ic, gi } from './icons';
import { BuildingId,  Cost, ITEMS, itemName, ItemId, PoolId, STORE_NAMES, PROJECTS, projectRef,  RecipeDef, SKILLS, SkillId } from '../core/data';
import { goalAct } from '../core/goals';
import { type ChoiceOpt, choiceLink } from './choice';
import { LEVELS_AT_ONCE, addUp, levelText, levelsAhead, nextLevel } from '../core/levels';
import { isTrade, tradeDef } from '../core/trades';
import type { GameState } from '../core/state';
import { crewStatus } from './tab-crew';
import { makeEta } from './make-eta';
import { cropPlans, growWhy } from '../core/makecrops';
import { REFRESH_S, refreshIndex } from '../core/town';
import { makePlans, held, holders, log, goalMaker, makeLock, startOrder, startCrewGoal, startGoal, brewOutputs, canAfford, goalLock, have, inputsOf, level, recipeLock, recipeShort, recipeTime, recipeXp, unfoundInput } from '../core/engine';
import { DISCOVERIES, areaTo, knownAreas } from '../core/explore';
import { currentQuest } from '../core/journal';
import { Phase } from '../core/town';
import { nc, nt } from './reveals';
import { state, ui } from './store';
// ---------- Layout helpers ----------

/** Every unlocked entry, plus only the first locked one: the next thing to reach for, not the whole map. */
/** "Needs the river bridge" → "needs the river bridge": lower-case the first letter only, so names keep their capitals. */
export const capFirst = (t: string): string => t[0].toUpperCase() + t.slice(1);
export const lcFirst = (t: string): string => t[0].toLowerCase() + t.slice(1);

export function nextLockedOnly<T>(items: T[], locked: (x: T) => boolean, rank?: (x: T) => number): T[] {
  // With `rank`, the locked item shown is the one with the lowest rank (the soonest level), not the first in the list
  // (2026-12-02: Cooking showed Grilled salmon at 20 ahead of Shrimp Dumplings at 15).
  const lockedOnes = items.filter(locked);
  const next = rank ? lockedOnes.reduce<T | undefined>((m, x) => (m === undefined || rank(x) < rank(m) ? x : m), undefined) : lockedOnes[0];
  return items.filter((x) => !locked(x) || x === next);
}

/** Storehouse capacity: each pool's own kind of storage. */
export const POOL_ROWS = Object.entries(STORE_NAMES) as [PoolId, string][];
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
  nodeOf(k)?.rung ?? findCrop(k)?.rung ?? recipesFor(k)[0]?.rung ?? 0]));
/** Fuel goes last, whatever its tier, so a bar reads ore first ("5 iron ore + 8 coal"). */
const FUEL = new Set<ItemId>(['coal', 'charcoal']);
/** A cost's items, highest tier first (iron bars before bronze bars), then in the usual item order; fuel last. */
export const ordered = (c: Cost) => (Object.entries(c) as [ItemId, number][])
  .sort(([a], [b]) => Number(FUEL.has(a)) - Number(FUEL.has(b)) || (ITEM_TIER.get(b) ?? 0) - (ITEM_TIER.get(a) ?? 0) || (ITEM_ORDER.get(a) ?? 0) - (ITEM_ORDER.get(b) ?? 0));
/**
 * A cost: how many of each and its icon, as on a recipe's row (2026-12-16; names until then). There's no hover on a phone,
 * so a tap shows this cost's names in place, and another tap goes back.
 */
export function costHtml(c: Cost, crowns = ''): string {
  const items = ordered(c);
  if (!items.length) return crowns;
  const key = items.map(([k, v]) => `${k}.${v}`).join('_'), names = ui.costNames === key;
  const said = items.map(([k, v]) => `${fmt(v, isBar(k) ? 2 : 0)} ${itemName(k, v).toLowerCase()}${have(state, k) < v ? ` (you have ${fmt(have(state, k))})` : ''}`).join(', ');
  return `<button class="cost-tap${names ? ' names' : ''}" data-act="cost:${key}" title="${said}" aria-label="${said}">${crowns}${crowns && names ? ', ' : ''}${items
    // Enough in the Storehouse, but a Make has first call on it (2026-12-16): "40 stone (held)".
    .map(([k, v]) => {
      const kept = held(state, k, false, { cost: c }), short = have(state, k) - kept + 1e-9 < v;
      return `<span class="${short ? 'short' : ''}">${fmt(v, isBar(k) ? 2 : 0)} ${names ? itemName(k, v).toLowerCase() : ic(k)}${short && have(state, k) + 1e-9 >= v ? ' (held)' : ''}</span>`;
    })
    .join(names ? ', ' : '')}</button>`;
}
/** "40 held for the Furnace": how much of an item Makes under way keep for themselves, or ''. */
export function heldText(k: ItemId): string {
  const n = held(state, k, true);
  if (!n) return '';
  const gs = holders(state, true).filter((g) => g.need[k]);
  return `${fmt(Math.ceil(n))} held for ${gs[0].label}${gs.length > 1 ? ` and ${gs.length - 1} more` : ''}`;
}
/**
 * "Assign" for a build (2026-12-16; "Make what's missing" and "Hand to…" until then, 2026-12-14): opens a sheet to
 * pick who gathers and makes the materials you're short of and builds it, you or a hireling, and for a build with levels
 * how many (core/levels.ts). Shown when materials are all that's in the way and every one can be made or gathered.
 * `blocked`: something else is (a level, a lock, crowns).
 */
export const makeMissing = (act: string, label: string, items: Cost, blocked: boolean, text = 'Assign'): string =>
  makingNow(act, text === 'Assign' ? 'it' : label) || makeLink(act, label, items, blocked, text);
/**
 * On a row with a Build or Upgrade button, Assign goes under that button and who's making it stays with the text
 * (2026-12-16). It's greyed out when it can't be used, so the buttons stay in the same place; only a top level goes without.
 */
export function withMake(button: string, act: string, label: string, items: Cost, blocked: boolean): string {
  if (!goalAct(act) || ['Top level', 'As rich as it gets'].includes(nextLevel(state, act)?.lock ?? '')) return button;
  const busy = !!makingNow(act), link = busy ? '' : makeLink(act, label, items, blocked, 'Assign');
  const why = busy ? 'Being made now' : blocked ? 'Something else is needed first' : canAfford(state, items) ? 'You have everything it takes' : goalLock(state, items) ?? '';
  return rowActs(button, link || greyMake(why));
}
const greyMake = (why: string): string => `<button class="choice link" disabled title="${why}">Assign</button>`;
const rowActs = (button: string, link: string): string => `<div class="row-acts">${button}${link.startsWith('<div') ? link : `<div class="make-missing">${link}</div>`}</div>`;
/** Who's making it now, or ''. */
export function makingNow(act: string, what = 'it'): string {
  const g = state.order;
  if (g?.act === act) return makeStrip(g.wait ? `W${waitText()}` : `You're making ${what}`, g.to, act, 'you', g.wait ? 'makestop' : 'stop');
  const h = state.hirelings.find((x) => x.make?.act === act);
  return h ? makeStrip(`${h.name.split(' ')[0]} is ${h.make!.wait ? `w${waitText(h.id)}` : 'making it'}`, h.make!.to, act, h.id, `crewstop:${h.id}`) : '';
}
function makeLink(act: string, label: string, items: Cost, blocked: boolean, text: string): string {
  if (blocked || !goalAct(act)) return '';
  // With everything in hand there's only something to hand over when more levels follow.
  const ready = canAfford(state, items), levels = nextLevel(state, act);
  if (ready && (!levels || levels.lock || !state.hirelings.length)) return '';
  if (!ready && goalLock(state, items) && goalLock(state, items, true)) return '';
  return `<div class="make-missing">${choiceLink(`made:${act}`, text, () => madeSheet(act, label, items))}</div>`;
}
/** ", on the way to level 9", when a Make has more levels after the one it's on. */
export const onTheWay = (g: { act?: string; to?: number }): string => (g.act && g.to && g.to > (nextLevel(state, g.act)?.n ?? g.to) ? `, on the way to ${levelText(g.act, g.to)}` : '');
/** Who's making it, how far they'll take it, the time left, and Stop. */
const makeStrip = (who: string, to: number | undefined, act: string, id: number | 'you', stop: string): string => {
  const next = to ? nextLevel(state, act) : null;
  return `<div class="make-missing busy"><span class="good">${who}${next && to! > next.n ? `, up to ${levelText(act, to!)}` : ''}${(id === 'you' ? state.order : state.hirelings.find((h) => h.id === id)?.make)?.wait ? '' : etaNote(id)}</span>${btn(stop, 'Stop')}</div>`;
};
/** The crops a Make would grow, for its sheet: how many plots, and when they're ripe. `end`: seconds until the order comes down. */
function growHtml(need: Cost, end = Infinity): string {
  const full = cropPlans(state, need, false), plans = ui.plots ? cropPlans(state, need, false, undefined, undefined, ui.plots) : full;
  if (!full.length) return '';
  const max = full.reduce((n, p) => n + p.plots, 0), n = plans.reduce((a, p) => a + p.plots, 0), least = full.length;
  const step = max > least ? `<div class="stk-step"><button data-act="growplots:${n - 1}"${n <= least ? ' disabled' : ''} aria-label="One plot fewer">−</button><b>${n} ${n === 1 ? 'plot' : 'plots'}<small>their own or unassigned</small></b><button data-act="growplots:${n + 1}"${n >= max ? ' disabled' : ''} aria-label="One plot more">+</button></div>` : '';
  const lines = plans.map((p) => `<span>${ic(p.crop)} ${fmt(Math.ceil(p.qty))} ${itemName(p.crop, 2).toLowerCase()} to grow${p.plots ? ` on ${p.plots} ${p.plots === 1 ? 'plot' : 'plots'}` : ''}${Number.isFinite(p.s) ? `, ${p.s < 1 ? 'ready now' : `ready in about ${hrs(p.s)}`}` : ''}</span>`).join('');
  const late = plans.some((p) => p.s > end) ? `<p class="short">The order comes down in ${hrs(end)}, before that.</p>` : '';
  return `${step}<div class="made-grow">${lines}</div>${late}<p class="meta">They do their own job while it grows. Each plot then goes back to the crop you picked.</p>`;
}
/** "Waiting for potatoes, about 1 h left", for a Make that waits on a crop. */
export function waitText(who: number | 'you' = 'you'): string {
  const g = who === 'you' ? state.order : state.hirelings.find((h) => h.id === who)?.make;
  if (!g?.wait) return '';
  const s = makePlans(state, g, who === 'you' ? undefined : who).find((p) => p.crop === g.wait)?.s ?? Infinity;
  return `aiting for ${itemName(g.wait, 2).toLowerCase()}${Number.isFinite(s) ? `, about ${hrs(s)} left` : ''}`;
}

/** The sheet behind Assign: how many levels, what they take, and who makes it. */
function madeSheet(act: string, label: string, items: Cost): { title: string; opts: ChoiceOpt[]; current: string; apply: (v: string) => void; top: () => string } {
  const mine = levelsAhead(state, act, false), crew = levelsAhead(state, act, true);
  const far = mine.list.length >= crew.list.length ? mine : crew; // what some of you can do; anyone who can't is greyed out
  const n = Math.max(1, Math.min(ui.levels, far.list.length));
  const picked = far.list.slice(0, n), to = picked.length ? picked[n - 1].n : undefined;
  const lockFor = (own: boolean): string | undefined => {
    if (picked.length) { const x = own ? mine : crew; return x.list.length >= n ? undefined : `${x.list.length ? `Only as far as ${levelText(act, x.list[x.list.length - 1].n)}: ` : ''}${x.why ?? ''}`; }
    return goalLock(state, items, !own) ?? undefined;
  };
  const need = picked.length ? addUp(picked) : items, crowns = picked.reduce((c, x) => c + x.crowns, 0);
  const first = picked[0]?.label ?? label;
  const levels = nextLevel(state, act);
  return {
    title: `Who works on ${picked.length ? levels!.name : label}?`, current: '',
    opts: [{ value: 'you', label: 'You', note: myNote(), locked: lockFor(true) }, ...crewOpts((h) => lockFor(false) ?? growWhy(state, need, true, h.id) ?? undefined)],
    apply: (v) => {
      const err = v === 'you' ? startGoal(state, act, first, picked[0]?.items ?? items, to, ui.plots) : startCrewGoal(state, Number(v), { act, label: first, need: picked[0]?.items ?? items, to, plots: ui.plots });
      if (err) log(state, err);
    },
    top: () => {
      const max = far.list.length;
      const step = max > 1 ? `<div class="stk-step"><button data-act="levels:${n - 1}"${n <= 1 ? ' disabled' : ''} aria-label="One level fewer">−</button><b>Up to ${levelText(act, to!)}<small>${n} ${n === 1 ? 'level' : 'levels'}</small></b><button data-act="levels:${n + 1}"${n >= max ? ' disabled' : ''} aria-label="One level more">+</button></div>` : '';
      const why = n >= max && max && max < LEVELS_AT_ONCE && far.why ? `<p class="meta">${capFirst(levelText(act, far.list[max - 1].n + 1))} can't be made yet: ${lcFirst(far.why)}.</p>` : '';
      return `<div class="made-top">${step}${why}<div class="cost">${priceHtml(crowns, need)}</div>${growHtml(need)}<p class="meta">They gather and make what's short, build it, then go back to their own job. ${n > 1 ? "Each level's materials are" : 'The materials are'} held for them while they work on it.</p></div>`;
    },
  };
}

/** A Make's time left, after what's being made: " · done in about 12 min". */
export const etaNote = (who: number | 'you'): string => { const t = makeEta(who); return t ? ` · ${t.startsWith('<') ? t.replace(/>(.)/, (m) => m.toLowerCase()) : lcFirst(t)}` : ''; };

/** A hireling's trade and what they're doing now, short, for the Assign sheet: "Blacksmith · Iron helm (3 of 5)". */
function jobNote(h: GameState['hirelings'][number]): string {
  const trade = h.job?.kind === 'chain' && isTrade(h.job.chain) ? `${tradeDef(h.job.chain).name} · ` : '';
  const now = crewStatus(h).text.replace(/^Working: /, '').split('. ')[0]; // the first sentence: no advice here
  return `${trade}${now[0].toUpperCase()}${now.slice(1)}`;
}

/** Every hireling, with the job they'd put aside (jobNote, 2026-12-15), or why they can't take it on. */
const myNote = (): string => state.order ? `Instead of ${state.order.act ? 'the materials for ' : ''}${state.order.label}` : state.job ? 'Then back to the job you\'re on' : 'You have no job now';
const crewOpts = (lock: (h: GameState['hirelings'][number]) => string | undefined): ChoiceOpt[] => state.hirelings.map((h) => ({
  value: String(h.id), label: h.name.split(' ')[0], note: jobNote(h),
  locked: h.unpaid ? "Unpaid, so won't work" : h.make ? `Already making ${h.make.label}` : lock(h),
}));
/**
 * A board order's buttons (2026-12-16; Make and Hand to until then): Deliver, with Assign under it, the same as on a
 * build. Greyed out when it can't be used. `blocked`: the order can't be handed in however many you have (a full purse).
 */
export function orderActs(button: string, id: number, blocked: boolean): string {
  const c = state.board.list.find((x) => x.id === id);
  if (!c) return button;
  const h = state.hirelings.find((x) => x.make?.id === id);
  if (goalMaker(state, { id })) return rowActs(button, btn(h ? `crewstop:${h.id}` : state.order?.wait ? 'makestop' : 'stop', 'Stop')); // Stop takes its place while it's being made
  const mine = makeLock(state, c), crew = makeLock(state, c, true);
  const why = blocked ? 'Your purse is full' : have(state, c.item) >= c.qty - 1e-9 ? 'You have everything it takes' : mine && (crew || !state.hirelings.length) ? mine : '';
  return rowActs(button, why ? greyMake(why) : choiceLink(`made:order:${id}`, 'Assign', () => ({
    title: `Who makes ${c.qty} ${itemName(c.item, c.qty).toLowerCase()}?`, current: '',
    opts: [{ value: 'you', label: 'You', note: myNote(), locked: mine ?? undefined }, ...crewOpts((h) => crew ?? growWhy(state, { [c.item]: c.qty }, true, h.id) ?? undefined)],
    apply: (v) => { const err = v === 'you' ? startOrder(state, id, ui.plots) : startCrewGoal(state, Number(v), { id, plots: ui.plots }); if (err) log(state, err); },
    top: () => `<div class="made-top"><p class="meta">They gather and make what's short, hand the order in, then go back to their own job.</p>${growHtml({ [c.item]: c.qty }, (c.until ?? refreshIndex(state.time) + 1) * REFRESH_S - state.time)}</div>`,
  })));
}
/** A multiplier as a bonus, the way every bonus is shown (2026-12-06): 1.52 → "+52%", 0.8 → "−20%". */
export const pctBonus = (x: number): string => `${x >= 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100)}%`;
/** A price with crowns: always the crown icon and amount first, then the items (2026-12-06, one style everywhere). */
export function priceHtml(crowns: number, items: Cost = {}): string {
  const c = crowns ? `<span class="${state.crowns < crowns ? 'short' : ''}">${gi('crown')} ${fmt(crowns)}</span>` : '';
  return costHtml(items, c);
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
  return missing.length ? `short of ${missing.join(', ')}` : lcFirst(why);
}

/** The recipe to run for a gear piece: the cut-gem one if you can, else the rough-gem fallback (soft gates). */
export const roughOf = (r: RecipeDef): RecipeDef | undefined => findRecipe(`${r.id}-rough`);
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
  const ids = new Set(nodesOf(item).map((n) => n.id));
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
  const xp = recipeXp(state, r);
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


export const PHASE_ICON: Record<Phase, string> = { Morning: gi('morning'), Day: gi('day'), Evening: gi('evening'), Night: gi('night') };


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
