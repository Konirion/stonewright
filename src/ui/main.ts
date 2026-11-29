import './style.css';
import { ic, gi, installIconSprite, ICON_CREDITS } from './icons';
import { pushSupported, notifyOn, enableNotify, disableNotify, loadPush, scheduleAway } from './push';
import { forecast, jobRunway, type Runway } from '../core/forecast';
import { OUTPOSTS, buildOutpost, buildingCost, buildingLevel, buildingLock as outpostBuildingLock, crewOffset, upgradeBuilding, haulRate, outpostAt, outpostLevel, outpostLock, outpostStock, outpostUpgradeCost, outpostVisible, upgradeLock, upgradeOutpost, upkeepFor } from '../core/outposts';
import { ATTRS, type AttrId, hirelingOutput, howToTrain, nextUnlockLevels, trainingNow } from '../core/skillinfo';
import {
  HANDCART, CHAINS, altarCost, ENEMIES, gearItem, strapCost, roadCost, ENCHANT_TARGETS, EnchantTarget, BUFFS, BUFF_TIERS, BuffId, RINGS, RingId, WORKSHOP_MAX, WORKSHOP_TRACKS, WorkshopTrack, ringUpgradeCost, workshopCost, BUILDINGS, BuildingId, CROPS, Cost, DISHES, FISH_TOOLS, FishToolId, GEAR_PIECES, bedCost, maxBeds, INN_MAX_SLOT_LEVELS, ITEMS, itemName, PROJECTS, ProjectId, TROPHY_CROWNS, innCost, ItemId, METALS, NODES, PACKS, PoolId, RECIPES, RecipeDef, SKILLS, SkillId,
  TOOL_NAMES, TOOL_TIERS, ToolSlot, WORKBENCH_NAMES, WORKBENCH_SKILLS, WorkbenchSkill, storehouseCost, workbenchCost,
} from '../core/data';
import {
  UNDER_TIER_PENALTY, agilityLevel, assignCart, buildCart, cartLock, freeCarts, hirelingHasCart, nextCartHolder, youHaveCart, shortcutChance, biting, hirelingLevel, hirelingLevelProgress, hirelingTitle, altarReady, setAltar, altarLock, upgradeAltar, addStrap, strapLock, found, enchantBonus, enchantLock, magicTier, rawOfTier, buffDrain, craftRing, ringLock, ringUpgradeLock, setBuff, upgradeRing, upgradeWorkshop, wearRing, workshopLock, bedLock, bedReadyAt, buyBed, cookLock, cookShort, cookTime, craftFishTool, cropById, fishToolLock, setBedCrop,
  build, buildingLock, canAfford, craftPack, craftTool, plotCrop, plotsOf, setPlots, gatherTime, gatherYield, have, MIN_ACTION_S, floorMult, tripFor, makeTarget,
  headHome, itemCap, level, log, withArticle, leadershipLevel, hirelingRateFor, HIRELING_CARRY, nodeById, nodeLock, packCapacity, packCount, packLock, recipeById, recipeLock,
  recipeShort, recipeTime, setJob, trialProgress, stepDuration, tiersShort, toolCraftCost, toolCraftLock, toolUpgradeInfo,
  upgradeStorehouse, upgradeTool, upgradeWorkbench, workbenchLock,
} from '../core/engine';
import {
  OFFLINE_LIMIT_S, burnChance, foodPerFish, healFor, levelCost, levelProgress, levelFromXp, xpForLevel, storageCap, toolPower, workbenchSpeed, xpPerAction,
} from '../core/formulas';
import { buildRoad, roadLock,
  DAY_S, Phase, TAPROOM_PER_LEVEL, advance, boardSlots, taproomIncome, toggleSell, buildProject, displayTrophy,
  projectLock, reroll, rerollCost, trophyLock, calendar, catchUp, deliver, deliverLock, innLock, offlineLimit, secondsToRefresh,
  upgradeInn,
} from '../core/town';
import {
  ACHIEVEMENTS, SLOTS, assign, dailyWage, wageTier, mealFor, hire, hireLock, hirelingJobs, jobId, queuedJob, payNow, slotGates, turnAway,
} from '../core/hirelings';
import { GameState, clearLocal, deserialize, loadLocal, newGame, saveLocal, serialize } from '../core/state';
import {
  DIARIES, EVENTS, QUESTS, RESEARCH, SECRETS, SEASON_TEXT, Step, currentQuest, diaryDone, doResearch, eventOn, questDone, researchLock, researched, season, stepDone,
} from '../core/journal';
import { AREAS, DISCOVERIES, areaName, canFind, areaPlace, areaTo, discovered, expedition, exploreLock, exploredCount, foraging, knownAreas } from '../core/explore';
import {
  HEIRLOOMS, buildStrongroom, buyHeirloom, hasHeirloom, keepBook, keepBookCost, legacyBonus, retire, retireLock, retirePoints, strongroomCap, strongroomCost,
  strongroomLock,
} from '../core/legacy';
import {
  GearSlot, STYLES, Style, autoEquip, canFight, combatLevel, foeOf, foods, dishHeal, enemyByArea, equipLock, fightJob, fightLock, foodIn, hitChance, maxHit, maxHp,
  strengthLevel, theirHitChance,
} from '../core/combat';

// ---------- State and boot ----------

let state: GameState = loadLocal() ?? newGame();
const POOL_NAMES: Record<PoolId, string> = { ore: 'Ore and stone', timber: 'Timber', fish: 'Fish', farm: 'Crops and herbs' };
const ui = {
  enchScale: false,
  enchTarget: 'tool:pickaxe' as EnchantTarget, enchPool: 'ore' as PoolId, enchTier: 1,
  /** Top tab: work (the selected skill), build, town, crew or achievements. */
  actionsTab: 'work', skill: 'mining' as SkillId, bankTab: 'mining' as SkillId, search: '',
  /** Collapsible sections the player has toggled (id → open). */
  open: {} as Record<string, boolean>,
  menuOpen: false,
  /** The Work tab shows exploring instead of a skill (opened from Agility). */
  explorePage: false,
  /** Phones: the Storehouse is its own section of the bottom bar. */
  mobileStore: false,
  logFilter: 'all' as 'all' | 'events' | 'hints',
  /** The hireling job picker (a sheet from the bottom): whose job, and which skill tab is showing. */
  picker: null as { hireling: number; group: string } | null,
  /** The skill sheet: which skill, and its training options (worked out once when it opens). */
  skillSheet: null as { skill: SkillId | AttrId; how: { label: string; perHour: number }[] } | null,
};

// ---------- Layout helpers ----------

/** Every unlocked entry, plus only the first locked one: the next thing to reach for, not the whole map. */
/** "Needs the River Bridge" → "needs the River Bridge": lower-case the first letter only, so names keep their capitals. */
const lcFirst = (t: string): string => t[0].toLowerCase() + t.slice(1);

function nextLockedOnly<T>(items: T[], locked: (x: T) => boolean): T[] {
  let shown = false;
  return items.filter((x) => {
    if (!locked(x)) return true;
    if (shown) return false;
    shown = true;
    return true;
  });
}

// ---------- Reveals and New marks ----------

/** You've held some of every item in this cost this run (now or before). */
const heldAll = (c: Cost): boolean => (Object.keys(c) as ItemId[]).every((k) => have(state, k) > 0 || (state.tally[k] ?? 0) > 0);
/** Camp and Town entries appear once you've held some of everything they cost, and then stay. */
function revealedBy(key: string, c: Cost): boolean {
  if (state.revealed.includes(key)) return true;
  if (!heldAll(c)) return false;
  state.revealed.push(key);
  return true;
}
const campBuildings = () => nextLockedOnly(BUILDINGS.filter((x) => !state.buildings[x.id] && revealedBy(`bld:${x.id}`, x.cost)), (x) => !!buildingLock(state, x.id));
const campBenches = () => WORKBENCH_SKILLS.filter((k) => skillOpen(k) && (state.workbench[k] > 0 || revealedBy(`bench:${k}`, workbenchCost(0))));
/** Storehouse capacity: each pool's own kind of storage. */
const POOL_ROWS: [PoolId, string][] = [['ore', 'Ore crates'], ['timber', 'Lumber racks'], ['fish', 'Fish barrels'], ['farm', 'Crop bins']];
const campPools = () => POOL_ROWS.filter(([p]) => (p === 'ore' || p === 'timber' || (p === 'fish' && state.buildings.dock) || (p === 'farm' && state.buildings.plot))
  && (state.storehouse[p] > 0 || revealedBy(`store:${p}`, storehouseCost(p, 0))));
const campCart = () => state.carts > 0 || (level(state, 'construction') >= 20 && revealedBy('cart', HANDCART.cost));
const townProjects = () => PROJECTS.filter((p) => (!p.requires || state.projects.includes(p.requires)) && (!p.discovery || discovered(state, p.discovery))
  && (state.projects.includes(p.id) || (p.gate ? currentQuest(state)?.metal === p.gate : revealedBy(`proj:${p.id}`, p.items))));
/** Achievements show once you've made a start on them (past where a new game starts: total level 12 isn't a start). */
const ACH_START = new Map(ACHIEVEMENTS.map((a) => [a.id, a.progress(newGame(0))[0]]));
const achievementShown = (a: (typeof ACHIEVEMENTS)[number]) => state.achievements.includes(a.id) || a.progress(state)[0] > (ACH_START.get(a.id) ?? 0);

/** Which screen you're on, for New marks: 'work:mining', 'explore', 'build', 'town', 'crew', 'journal', 'store'. */
const viewOf = (): string => ui.mobileStore ? 'store' : ui.actionsTab === 'work' ? (ui.explorePage ? 'explore' : `work:${ui.skill}`) : ui.actionsTab;
const skillView = (k: SkillId) => `work:${k}`;
/** Everything that can carry a New mark right now, and the screen it's on. Leaving a screen marks its things seen. */
function liveKeys(): [string, string][] {
  const out: [string, string][] = [];
  for (const k of SKILLS) if (skillOpen(k.id)) out.push([`skill:${k.id}`, skillView(k.id)]);
  for (const n of NODES) if (!nodeLock(state, n)) out.push([`node:${n.id}`, skillView(n.skill)]);
  for (const r of RECIPES) if (skillOpen(r.skill) && !recipeLock(state, r)) out.push([`recipe:${r.id}`, skillView(r.skill)]);
  for (const b of campBuildings()) out.push([`bld:${b.id}`, 'build']);
  for (const k of campBenches()) out.push([`bench:${k}`, 'build']);
  for (const [p] of campPools()) out.push([`store:${p}`, 'build']);
  if (campCart()) out.push(['cart', 'build']);
  if (state.board.unlocked) for (const p of townProjects()) out.push([`proj:${p.id}`, 'town']);
  if (state.achievements.includes('regularSupplier')) out.push(['stall', 'town']);
  for (const r of RESEARCH) if (!researched(state, r.id) && stepDone(state, r.gate)) out.push([`study:${r.id}`, 'journal']);
  for (const a of ACHIEVEMENTS) if (achievementShown(a)) out.push([`ach:${a.id}`, 'journal']);
  for (const a of knownAreas(state)) out.push([`area:${a}`, 'explore']);
  return out;
}
let newKeys = new Map<string, string>();
/** Work out what's new (once per render, before drawing). The first time, everything already there counts as seen. */
function refreshNew(): void {
  const live = liveKeys();
  if (!state.seenInit) { state.seen = live.map(([k]) => k); state.seenInit = true; }
  const seen = new Set(state.seen);
  newKeys = new Map(live.filter(([k]) => !seen.has(k)));
}
/** Leaving a screen: what was new on it has now been seen. */
function markSeen(view: string): void {
  const done = [...newKeys].filter(([, v]) => v === view).map(([k]) => k);
  if (done.length) state.seen.push(...done);
}
const isNew = (key: string) => newKeys.has(key);
/** " new" for a row's class list, and the small tag after its name. */
const nc = (key: string) => (isNew(key) ? ' new' : '');
const nt = (key: string) => (isNew(key) ? ' <span class="tag-new">New</span>' : '');
/** A dot on a tab or skill when something on another screen is new. */
const hasNew = (test: (view: string) => boolean) => [...newKeys.values()].some((v) => v !== viewOf() && test(v));
const ndot = (on: boolean) => (on ? '<b class="ndot" aria-label="something new"></b>' : '');

/** A section with a heading that folds it away. `open` is the default until the player toggles it. */
function section(id: string, label: string, body: string, open = true): string {
  const isOpen = ui.open[id] ?? open;
  return `<button class="section-toggle${isOpen ? ' open' : ''}" data-act="sect:${id}:${isOpen ? 1 : 0}" aria-expanded="${isOpen}">${label}</button>${isOpen ? body : ''}`;
}

/** The building that opens each skill. Mining, Woodcutting and Construction are open from the start. */
const SKILL_BUILDING: Partial<Record<SkillId, BuildingId>> = {
  smithing: 'furnace', farming: 'plot', fishing: 'dock', cooking: 'kitchen', crafting: 'bench', herblore: 'still', magic: 'sanctum',
};
const skillOpen = (id: SkillId): boolean => {
  if (state.xp[id] > 0) return true; // anything you've trained stays visible
  if (id === 'attack' || id === 'defence') return canFight(state); // your first weapon opens combat
  const b = SKILL_BUILDING[id];
  if (id === 'cooking') {
    // Every dish needs a fish: Cooking appears once there's a Kitchen and something to cook.
    const fish = NODES.filter((n) => n.skill === 'fishing').some((n) => have(state, n.item) >= 1);
    return !!state.buildings.kitchen && (fish || state.stats.fish > 0);
  }
  return !b || !!state.buildings[b];
};

/** A short pointer at what to do next; vague on purpose. */
function nextGoal(): string | null {
  const b = state.buildings;
  const need = (c: Cost) => ordered(c)
    .map(([k, v]) => `${ITEMS[k].name.toLowerCase()} ${fmt(Math.min(have(state, k), v))}/${fmt(v)}`).join(', ');
  if (!b.furnace) return `Build a Furnace: ${need(BUILDINGS.find((x) => x.id === 'furnace')!.cost)}.`;
  if (!b.sawpit) return 'Build a Sawpit so you can saw planks.';
  if (!discovered(state, 'bronzeOre')) return 'Explore Kettle Hollow (tap Agility) to find copper and tin.';
  if (!b.anvil) return 'Burn some logs into charcoal, smelt a few Bronze bars, and build an Anvil.';
  if (state.tools.pickaxe.tier < 1) return 'Forge a Bronze pickaxe.';
  // Something new you could use, waiting to be found close to home.
  if (b.dock && !discovered(state, 'shrimp')) return 'Explore Kettle Hollow for somewhere to fish.';
  if (canFight(state) && !discovered(state, 'enemy:1')) return 'Explore Kettle Hollow for something to fight.';
  if (!state.trials.includes('bronze')) return 'Build the Smithy (Town tab) to open the Iron age.';
  if (state.stats.commissions === 0) return 'Someone in town wants your work. Deliver a commission.';
  if (state.inn < 1) return 'Build the Inn.';
  if (!state.hirelings.length) return 'Save some crowns. Someone may come asking for work.';
  if (!state.trials.includes('iron')) return 'Build the Blast Furnace (Town tab) to open the Steel age.';
  if (!b.plot) return 'Build the Farm (Camp tab) and grow some crops.';
  if (!state.trials.includes('steel')) return 'Build the River Bridge (Town tab) to leave the valley.';
  if (!state.projects.includes('bridge')) return 'The Saltreach is across the river. The town needs a bridge.';
  if (!state.trials.includes('titanium')) return 'Build the Island Ferry (Town tab) to open the Cobalt age.';
  if (!state.trials.includes('cobalt')) return discovered(state, 'island') ? 'Mine cobalt on Bluewater Isle and stabilise the High Pass (Town tab).' : 'Explore the Saltreach: sailors say there is an island out past the reef.';
  return null;
}
let banner = '';

function offlineCatchUp(now = Date.now()): void {
  const before = { crowns: state.crowns, lost: state.lostToCap, altar: state.altarItems, bank: { ...state.bank }, lv: Object.fromEntries(SKILLS.map((s) => [s.id, level(state, s.id)])) };
  const awayS = (now - state.lastTick) / 1000;
  const sim = catchUp(state, now);
  if (sim < 60) return;
  const gains = (Object.keys(ITEMS) as ItemId[])
    .map((k) => [k, have(state, k) - (before.bank[k] ?? 0)] as const)
    .filter(([, d]) => Math.abs(d) >= 1)
    .map(([k, d]) => `${d > 0 ? '+' : ''}${fmt(d)} ${itemName(k, Math.abs(Math.floor(d))).toLowerCase()}`);
  const lvls = SKILLS.filter((s) => level(state, s.id) > before.lv[s.id]).map((s) => `${s.name} ${level(state, s.id)}`);
  const capped = awayS > offlineLimit(state) ? ` (away ${dur(awayS)}, the offline limit is ${dur(offlineLimit(state))})` : '';
  const lost = state.lostToCap - before.lost;
  const body = [
    ...lvls.map((l) => `Reached ${l}.`),
    gains.length ? gains.join(', ') + '.' : 'Nothing changed.',
    lost >= 1 ? `${fmt(lost)} items didn't fit in the storehouse.` : '',
    state.altarItems - before.altar >= 1 ? `The altar drew in ${fmt(state.altarItems - before.altar)} more.` : '',
    Math.abs(state.crowns - before.crowns) >= 1
      ? `Crowns ${state.crowns >= before.crowns ? '+' : ''}${fmt(state.crowns - before.crowns)} (taproom, traders and wages).` : '',
    state.board.unlocked ? 'The commission board has new orders.' : '',
  ].join(' ');
  banner = `<div class="banner"><div><h3>While you were away: ${dur(sim)}${capped}</h3><p>${body}</p></div><button data-act="dismiss">OK</button></div>`;
}
offlineCatchUp();
autoEquip(state); // saves from before gear went on by itself

// ---------- Formatting ----------

function fmt(n: number, dp = 0): string {
  const v = dp ? Math.floor(n * 10 ** dp) / 10 ** dp : Math.floor(n + 1e-9);
  return v.toLocaleString(undefined, { maximumFractionDigits: dp });
}
function dur(s: number): string {
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${Math.floor(s % 60)} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}
const isBar = (k: ItemId) => k.endsWith('Bar') || k === 'hardPlanks'; // items that come in fractions
const fmtItem = (k: ItemId, n: number) => (isBar(k) ? fmt(n, 2) : fmt(n));

/** A cost's items in one fixed order everywhere (the item list's order: raw first, then bars, then parts). */
const ITEM_ORDER = new Map(Object.keys(ITEMS).map((k, i) => [k, i]));
const ordered = (c: Cost) => (Object.entries(c) as [ItemId, number][]).sort(([a], [b]) => (ITEM_ORDER.get(a) ?? 0) - (ITEM_ORDER.get(b) ?? 0));
function costHtml(c: Cost): string {
  return ordered(c)
    .map(([k, v]) => `<span class="${have(state, k) + 1e-9 < v ? 'short' : ''}">${fmt(v, isBar(k) ? 2 : 0)} ${itemName(k, v)}</span>`)
    .join(', ');
}
const btn = (act: string, label: string, opts: { disabled?: boolean; primary?: boolean } = {}) =>
  `<button data-act="${act}"${opts.disabled ? ' disabled' : ''}${opts.primary ? ' class="primary"' : ''}>${label}</button>`;

// ---------- Panels ----------

function renderTop(): string {
  const total = SKILLS.reduce((a, s) => a + level(state, s.id), 0);
  const crowns = state.board.unlocked ? ` · <span class="crowns">${gi('crown')} ${fmt(state.crowns)} crowns</span>` : '';
  const ring = state.ringOn ? ` · ${gi('ring')} ${RINGS.find((r) => r.id === state.ringOn)!.name}${state.rings[state.ringOn]?.plus ? ` +${state.rings[state.ringOn]!.plus}` : ''}` : '';
  const on = (Object.keys(state.buffs) as BuffId[]);
  const buffs = on.length ? ` · ${gi('potion')} ${on.map((b) => `${BUFFS.find((x) => x.id === b)!.name} ${'I II III IV V'.split(' ')[state.buffs[b]!]}`).join(', ')} (${fmt(have(state, 'doses'))} doses)` : '';
  const carrier = youHaveCart(state) ? HANDCART.name : PACKS.find((p) => p.id === state.packId)!.name;
  const ev = state.event && eventOn(state, state.event.id) ? ` · ${EVENTS.find((e) => e.id === state.event!.id)?.label ?? ''}` : '';
  return `Total level ${total} · Carry ${packCapacity(state)} (${carrier})${crowns}${ring}${buffs}${ev}`;
}

function renderSkills(): string {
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

function jobTitle(): { title: string; phase: string } {
  const j = state.job;
  if (!j) return { title: 'Idle', phase: 'Pick a skill, then something to do.' };
  if (j.kind === 'gather') {
    const n = nodeById(j.node);
    const verb = n.skill === 'mining' ? 'Mining' : n.skill === 'fishing' ? 'Fishing' : 'Chopping';
    const then = j.phase === 'back' && j.then !== undefined
      ? j.then === null ? ', then stopping' : ', then switching jobs' : '';
    const sc = j.short ? ' · shortcut' : '';
    const phase = j.phase === 'out' ? `Walking out to ${areaTo(n.rung)}${sc}` : j.phase === 'gather' ? `Gathering into your pack${j.frenzy ? ' · frenzy' : ''}` : `Walking back to the storehouse${then}${sc}`;
    return { title: `${verb}: ${n.name}`, phase };
  }
  if (j.kind === 'trade') return { title: 'Trading', phase: 'At the market stall' };
  if (j.kind === 'farm') {
    const what = j.task === 'harvest' && j.bed !== undefined ? `Harvesting ${ITEMS[state.beds[j.bed].crop].name.toLowerCase()} (plot ${j.bed + 1})`
      : j.task === 'plant' && j.bed !== undefined ? `Planting ${ITEMS[state.beds[j.bed].crop].name.toLowerCase()} (plot ${j.bed + 1})` : 'Looking over the plots';
    return { title: 'Tending the farm', phase: what };
  }
  if (j.kind === 'cook') return { title: `Cooking ${ITEMS[j.dish].name}`, phase: 'At the kitchen' };
  if (j.kind === 'chain') return { title: 'Chain', phase: '' };
  if (j.kind === 'enchant') return { title: `Enchanting: ${ENCHANT_TARGETS.find((t) => t.id === j.target)!.name}`, phase: `At the sanctum · tier ${j.tier} ${POOL_NAMES[j.pool].toLowerCase()}` };
  if (j.kind === 'explore') {
    const [f, t] = exploredCount(state, j.area);
    if (foraging(state, j.area)) return { title: `Foraging ${areaPlace(j.area)}`, phase: j.area === 1 ? 'Berries and odds and ends' : 'Odds and ends' };
    return { title: `Exploring ${areaTo(j.area)}`, phase: `${f} of ${t} found here` };
  }
  if (j.kind === 'fight') {
    const e = enemyByArea(j.area);
    const foeName = j.boss ? enemyByArea(j.area).boss : null;
    const then = j.phase === 'back' && j.then !== undefined ? (j.then === null ? ', then stopping' : ', then switching jobs') : '';
    const phase = j.phase === 'out' ? `Walking out to ${areaTo(j.area)}` : j.phase === 'fight' ? (j.wait ? 'Waiting for the next one' : foeName ? `Fighting ${foeName}!` : `Fighting a ${e.name.toLowerCase()}`)
      : j.phase === 'rest' ? 'Resting at home' : j.ko ? 'Being carried home' : `Walking home with the spoils${then}`;
    return { title: `Fighting: ${e.name}s`, phase };
  }
  const r = recipeById(j.recipe);
  return { title: r.name, phase: `At the ${BUILDINGS.find((b) => b.id === r.station)!.name.toLowerCase()}` };
}

// How long the current job runs with what's in the Storehouse now. A 24-hour look ahead is too slow for every
// frame, so it's worked out again every 15 seconds, or at once when the job changes.
let runway: { key: string; at: number; r: Runway | null } = { key: '', at: 0, r: null };
function currentRunway(): Runway | null {
  const key = state.job ? JSON.stringify({ ...state.job, t: 0, phase: 0, resting: 0, short: 0, biting: 0, frenzy: 0, then: 0 }) : '';
  const now = performance.now();
  if (key !== runway.key || now - runway.at > 15_000) runway = { key, at: now, r: key ? jobRunway(state) : null };
  return runway.r;
}
const hrs = (sec: number): string => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))} min` : `${(sec / 3600).toFixed(1)} h`);
// What your work trains and how fast: your job, plus your crew (they train Leadership). Worked out like the
// runway: every 15 s, or at once when your job or a hireling's changes.
let training: { key: string; at: number; r: ReturnType<typeof trainingNow> | null } = { key: '-', at: 0, r: null };
const strip = (j: unknown) => (j ? JSON.stringify({ ...(j as object), t: 0, phase: 0, resting: 0, short: 0, biting: 0, frenzy: 0, then: 0, foe: 0, wait: 0, eating: 0 }) : '');
function currentTraining(): ReturnType<typeof trainingNow> | null {
  const key = strip(state.job) + state.hirelings.map((h) => strip(queuedJob(h.job)) + (h.unpaid ? 'u' : '')).join('|');
  const now = performance.now();
  if (key !== training.key || now - training.at > 15_000) training = { key, at: now, r: trainingNow(state) };
  return training.r;
}
const isAttr = (id: string): id is AttrId => ATTRS.some((a) => a.id === id);
/** A skill's or attribute's name, level and XP. */
function levelInfo(id: SkillId | AttrId): { name: string; lv: number; xp: number } {
  if (isAttr(id)) {
    const xp = state[id];
    return { name: ATTRS.find((a) => a.id === id)!.name, lv: Math.min(99, levelFromXp(xp)), xp };
  }
  return { name: SKILLS.find((x) => x.id === id)!.name, lv: level(state, id), xp: state.xp[id] };
}
/** XP an hour from what's going on now, or null when nothing trains it. */
function rateFor(id: SkillId | AttrId): number | null {
  const r = currentTraining()?.rates[id];
  return r && r > 0 ? r : null;
}
/** Seconds to the next level at the current rate, or null. Skills count only when your own job trains them. */
function trainingFor(id: SkillId | AttrId): number | null {
  if (!isAttr(id) && currentTraining()?.skill !== id) return null;
  const r = rateFor(id);
  if (!r) return null;
  const { lv, xp } = levelInfo(id);
  const sec = ((xpForLevel(lv + 1) - xp) / r) * 3600;
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}
const pct = (sk: SkillId | string): string => {
  const attr: Record<string, number> = { strength: state.strength, agility: state.agility, leadership: state.leadership };
  const xp = attr[sk] ?? (state.xp as Record<string, number>)[sk];
  return xp === undefined ? '' : `${Math.floor(levelProgress(xp) * 100)}%`;
};
const levelChip = (sk: SkillId | AttrId): string => { const t = trainingFor(sk); return t ? ` <small class="lvl-chip">+1 in ${hrs(t)}</small>` : ''; };

/** Levels that open something: skills from their recipes and spots, Leadership from hireling slots and chains. */
function unlockLevels(id: SkillId | AttrId, lv: number): number[] {
  if (id === 'leadership') return [...new Set([...SLOTS.map((x) => x.leadership), ...PROJECTS.map((p) => p.leadership ?? 0)])].filter((l) => l > lv).sort((a, b) => a - b).slice(0, 2);
  return isAttr(id) ? [] : nextUnlockLevels(state, id);
}

/** An outpost's own building: what it pays toward the crew, its extra, and the next level. */
function outpostBuildingRow(o: (typeof OUTPOSTS)[number]): string {
  const b = o.building;
  const lv = buildingLevel(state, o.area);
  const lock = outpostBuildingLock(state, o.area);
  const c = buildingCost(state, o.area);
  const ok = !lock && state.crowns >= c.crowns && canAfford(state, c.items);
  const now = lv ? `Pays ${crewOffset(state, o)} of the crew's ${upkeepFor(state, o)} crowns a day.` : `Each level pays ${b.perLevel} crowns a day toward the crew (up to 80% of their wage).`;
  return `<div class="row"><div><div class="name">${gi('built')} ${b.name}${lv ? ` (level ${lv})` : ''}</div><div class="meta">${b.desc} ${now} ${b.extra}</div>
    ${lock === 'As big as it gets' ? '' : `<div class="cost"><span class="${state.crowns < c.crowns ? 'short' : ''}">${fmt(c.crowns)} crowns</span>, ${costHtml(c.items)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}`}</div>
    ${lock === 'As big as it gets' ? '<span class="good">Done</span>' : btn(`obuild:${o.area}`, lv ? 'Enlarge' : 'Build', { disabled: !ok, primary: ok && !lv })}</div>`;
}

/** The skill sheet: how close the next level is, and how to get there. Unlocks show only their level. */
function renderSkillSheet(): string {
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

function openSkillSheet(sk: SkillId | AttrId): void {
  ui.picker = null;
  ui.skillSheet = { skill: sk, how: isAttr(sk) || currentTraining()?.skill === sk ? [] : howToTrain(state, sk) };
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

function runwayHtml(inline = false): string {
  const r = currentRunway();
  if (!r) return '';
  const name = r.item ? ITEMS[r.item].name : '';
  const [text, tone] = r.seconds === 0 ? [`${name} is full: no room for more`, 'short']
    : r.kind === 'full' ? [`${name} full in ${hrs(r.seconds!)}`, '']
      : r.kind === 'out' ? [`Runs out of materials in ${hrs(r.seconds!)}`, '']
        : ['Runs for 24 h or more', ''];
  return inline ? ` · <span class="${tone}">${text}</span>` : `<div class="runway ${tone}">${gi('storage')} ${text}</div>`;
}

function renderJob(): string {
  const j = state.job;
  const { title, phase } = jobTitle();
  let body = '';
  if (j) {
    body += `<div class="job-rows"><div><div class="job-row-label"><span>Current step</span><span data-step-label></span></div>
      <div class="bar big"><i data-step></i></div></div>`;
    if (j.kind === 'gather') {
      const n = nodeById(j.node);
      const cap = packCapacity(state);
      const fill = cap * (gatherTime(state, n) / gatherYield(state, n));
      const trip = tripFor(state, n.rung);
      const eff = fill / (fill + trip);
      body += `<div><div class="job-row-label"><span>Pack</span><span>${fmt(packCount(state))} / ${cap}</span></div>
        <div class="bar big pack"><i style="width:${Math.min(100, (packCount(state) / cap) * 100)}%"></i></div></div>
        <div class="job-row-label"><span>Hauling efficiency here</span><span>${Math.round(eff * 100)}% · trip ${dur(trip)}${outpostAt(state, n.rung) ? ' to the outpost' : ''}</span></div>`;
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
    if (j.kind === 'gather' && j.phase !== 'back') body += btn('home', 'Head home and deposit');
    if (j.kind === 'fight' && j.phase !== 'back') body += btn('home', 'Head home');
    body += btn('stop', 'Stop') + '</div>';
  }
  const goal = nextGoal();
  const strip = state.hirelings.length
    ? `<div class="crew-strip">${state.hirelings.map((h) => {
      const st = crewStatus(h);
      return `<button class="crew-chip ${st.tone}" data-act="atab:crew" title="${st.text}">${gi('hireling')} ${h.name.split(' ')[0]} · ${st.text.replace(/^Working: /, '')}</button>`;
    }).join('')}</div>` : '';
  return `<h2>Current job</h2><div class="job-head"><span class="job-title${j ? '' : ' idle'}">${title}</span><span class="job-phase">${phase}</span></div>${runwayHtml()}${body}
    ${goal ? `<div class="next-goal"><span>Next</span> ${goal}</div>` : ''}${strip}`;
}

function isActive(kind: string, id: string): boolean {
  const j = state.job;
  if (!j) return false;
  if (j.kind === 'gather' && kind === 'gather') return j.node === id && j.then === undefined;
  if (j.kind === 'craft' && kind === 'craft') return j.recipe === id;
  if (j.kind === 'cook' && kind === 'cook') return j.dish === id;
  if (j.kind === 'farm' && kind === 'farm') return true;
  if (j.kind === 'fight' && kind === 'fight') return String(j.area) === id && j.then === undefined;
  return false;
}

function renderGather(skill: 'mining' | 'woodcutting' | 'fishing'): string {
  if (skill === 'fishing' && !state.buildings.dock) {
    const lock = buildingLock(state, 'dock');
    return `<div class="rows"><p class="hint">Build a Dock (Camp tab) to start Fishing${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const group = () =>
    nextLockedOnly(NODES.filter((n) => n.skill === skill).sort((a, b) => a.level - b.level), (n) => !!nodeLock(state, n)).map((n) => {
      const lock = nodeLock(state, n);
      if (lock) {
        if (lock.startsWith('Not found yet') && !canFind(state, n.id)) {
          // Not something you could look for yet: just say what it takes.
          const where = skill === 'mining' ? 'deeper in the hills' : skill === 'woodcutting' ? 'further into the woods' : 'further along the shore';
          const need = level(state, n.skill) < n.level ? `Needs ${SKILLS.find((x) => x.id === n.skill)!.name} ${n.level}` : 'Keep going: there is more out there';
          return `<div class="row unknown"><div><div class="name">${gi('unknown')} Something ${where}</div><div class="lock">${need}</div></div></div>`;
        }
        if (lock.startsWith('Not found yet')) {
          const can = true;
          return `<div class="row unknown"><div><div class="name">${gi('unknown')} Something more ${areaPlace(n.rung)}</div><div class="meta">Explore ${areaTo(n.rung)} to find it.</div></div>${can ? btn(`explore:${n.rung}`, 'Explore') : ''}</div>`;
        }
        // Found but not yet usable: show what it is, where, and what it needs.
        return `<div class="row unknown"><div><div class="name">${ic(n.item)} ${n.name} <span class="meta">· ${areaName(n.rung)}</span></div><div class="lock">${lock}</div></div></div>`;
      }
      const active = isActive('gather', n.id);
      const t = gatherTime(state, n);
      const slow = !lock && tiersShort(state, n) === 1
        ? `<div class="warn">×${UNDER_TIER_PENALTY} slower: your ${TOOL_NAMES[n.tool as ToolSlot].toLowerCase()} is one tier low. ${withArticle(TOOL_TIERS[n.rung])[0].toUpperCase()}${withArticle(TOOL_TIERS[n.rung]).slice(1)} one gathers at full speed.</div>`
        : '';
      const frenzy = state.job?.kind === 'gather' && state.job.node === n.id && state.job.frenzy && biting(state, n);
      const bite = n.bite ? (frenzy ? ' · <span class="good">frenzy!</span>' : biting(state, n) ? ' · <span class="good">biting now</span>' : '') : '';
      const meta = `Lv ${n.level} · ${t < MIN_ACTION_S ? `${MIN_ACTION_S.toFixed(1)} s each, ×${floorMult(t).toFixed(1)} yield` : `${t.toFixed(1)} s each`}${bite}`;
      const tip = `${areaName(n.rung)} · ${xpPerAction(n.rung).toFixed(1)} XP each · yield ×${gatherYield(state, n).toFixed(3)}${n.bite ? ` · bites best in the ${n.bite.toLowerCase()}` : ''}`;
      return `<div class="row${active ? ' active' : ''}${nc(`node:${n.id}`)}" title="${tip}"><div><div class="name">${ic(n.item)} ${n.name}${nt(`node:${n.id}`)}</div>
        <div class="meta">${meta}</div>${lock ? `<div class="lock">${lock}</div>` : slow}</div>
        ${active ? '<span class="meta">Working</span>' : btn(`gather:${n.id}`, 'Gather', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  // Training trade-off: drop as you go (more XP, no items) or haul home.
  const drop = `<div class="row${state.dropMode ? ' active' : ''}"><div><div class="name">${state.dropMode ? `${gi('drop')} Dropping as you go` : `${gi('pack')} Hauling home`}</div>
      <div class="meta">${state.dropMode ? 'You drop what you gather and never walk home: more XP, but nothing to keep.' : 'You fill your pack and carry it home.'}</div></div>${btn('dropmode', state.dropMode ? 'Haul instead' : 'Drop instead')}</div>`;
  return `<div class="rows">${drop}${group()}</div>`;
}

function renderFarming(): string {
  if (!state.buildings.plot) {
    const lock = buildingLock(state, 'plot');
    return `<div class="rows"><p class="hint">Build the Farm (Camp tab) to start Farming${lock ? `: ${lcFirst(lock)}` : ''}. It comes with 3 plots.</p></div>`;
  }
  const fl = level(state, 'farming');
  const beds = state.beds.map((b, i) => {
    const crop = cropById(b.crop);
    const opts = CROPS.map((c) => `<option value="${c.id}"${c.id === b.crop ? ' selected' : ''}${fl < c.level ? ' disabled' : ''}>${c.name}${fl < c.level ? ` (Farming ${c.level})` : ''}</option>`).join('');
    const ready = bedReadyAt(b);
    const status = b.plantedAt === null ? '<span class="meta">Empty</span>'
      : state.farmTime >= ready! ? `<span class="good">Ready: ${b.left} to harvest</span>`
        : `<span class="meta">Growing · <span data-bed-left="${i}"></span></span>`;
    const owner = b.owner !== undefined ? state.hirelings.find((h) => h.id === b.owner) : undefined;
    if (owner) { // a hireling's plot: they pick the crop for their job
      const want = plotCrop(state, owner.id);
      const job = owner.job ? jobTitleFor(owner.job) : 'no job';
      return `<div class="row"><div><div class="name">${ic(crop.id)} Plot ${i + 1} <span class="meta">· ${owner.name.split(' ')[0]}</span></div><div>${status}</div>
        <div class="meta">${want ? `${itemName(want, 2)} for ${job}` : `Nothing to grow for ${job}`}. Change it on ${owner.name.split(' ')[0]}'s card (Crew tab).</div></div></div>`;
    }
    return `<div class="row"><div><div class="name">${ic(crop.id)} Plot ${i + 1}</div><div>${status}</div>
      <label class="assign">Crop <select data-bed-crop="${i}" aria-label="Crop for plot ${i + 1}">${opts}</select></label></div></div>`;
  }).join('');
  const bl = bedLock(state);
  const bc = bedCost(state.beds.length);
  const tending = isActive('farm', '');
  return `<div class="rows"><p class="hint">Crops grow while you're away, and wait for you once they're ripe.</p>
    <div class="job-btns">${tending ? '<span class="meta">Tending the farm</span>' : btn('farm', 'Tend the farm', { primary: true })}</div>
    <div class="section-label">Plots (${state.beds.length} of ${maxBeds(fl)})</div>${beds}
    ${found(state, 'bones') ? `<div class="row"><div><div class="name">${gi('bonemeal')} Use bonemeal when planting</div><div class="meta">${fmt(have(state, 'bonemeal'))} left · a plot planted with it gives a little more</div></div>${btn('bonemeal', state.useBonemeal ? 'On' : 'Off', { primary: state.useBonemeal })}</div>` : ''}
    <div class="row"><div><div class="name">Dig a new plot</div><div class="cost">${bl === 'All 12 plots dug' ? '' : costHtml(bc)}</div>${bl ? `<div class="lock">${bl}</div>` : ''}</div>
      ${btn('bed', 'Dig', { disabled: !!bl || !canAfford(state, bc) })}</div>
    <div class="section-label">At the farm</div>${learnLast(RECIPES.filter((r) => r.skill === 'farming' && (!r.needsFound || found(state, r.needsFound))).sort((a, b) => a.level - b.level).map(recipeRow))}</div>`;
}

function renderCooking(): string {
  if (!state.buildings.kitchen) {
    const lock = buildingLock(state, 'kitchen');
    return `<div class="rows"><p class="hint">Build the Kitchen (Camp tab) to start Cooking${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const cl = level(state, 'cooking');
  const rows = nextLockedOnly(DISHES, (d) => !!cookLock(state, d)).map((d) => {
    const lock = cookLock(state, d);
    const gate = lock && state.buildings.kitchen ? moreToLearn([['cooking', d.level]]) : null;
    if (gate) return gate;
    const short = lock ? null : cookShort(state, d);
    const active = isActive('cook', d.id);
    const fish = nodeById(d.fish === 'shrimp' ? 'shrimp' : 'salmon');
    const crop = cropById(d.crop);
    const burn = burnChance(cl, d.level);
    const serving = 1 / foodPerFish(fish.rung);
    const meta = `${+serving.toFixed(2)} ${ITEMS[d.fish].name} + ${ITEMS[d.crop].name} + a log · ${cookTime(state, d).toFixed(1)} s`;
    const tip = `Lv ${d.level} · ${(levelCost(d.level) / 80).toFixed(1)} XP · ${burn > 0.3 ? 'burns often' : burn > 0.1 ? 'sometimes burns' : 'rarely burns'} · heals ${healFor(fish.rung, crop.rung).toFixed(1)}`;
    return `<div class="row${active ? ' active' : ''}" title="${tip}"><div><div class="name">${ic(d.id)} ${ITEMS[d.id].name} <small class="meta">(you have ${fmt(have(state, d.id))})</small></div>
      <div class="meta">${meta}</div>${lock ? `<div class="lock">${lock}</div>` : short ? `<div class="lock">${short}</div>` : ''}</div>
      ${active ? '<span class="meta">Working</span>' : btn(`cook:${d.id}`, 'Cook', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
  }).join('');
  return `<div class="rows"><p class="hint">A dish is one fish and one crop, cooked over a log. Some attempts burn. Your crew eats what you cook.</p>${learnLastHtml(rows)}</div>`;
}

const amounts = (c: Cost) => ordered(c)
  .map(([k, v]) => `${v < 1 && Number.isInteger(1 / v) ? `1/${1 / v}` : Number.isInteger(v) ? fmt(v) : String(+v.toFixed(2))} ${ITEMS[k].name}`).join(' + ');

/** What a recipe is short of, by name ("coal, titanium ore"), or the full-storehouse reason. */
function shortOf(r: RecipeDef): string | null {
  const why = recipeShort(state, r);
  if (!why) return null;
  const missing = (Object.entries(r.inputs) as [ItemId, number][]).filter(([k, v]) => have(state, k) < v - 1e-9).map(([k]) => ITEMS[k].name.toLowerCase());
  return missing.length ? `short of ${missing.join(', ')}` : why;
}

/** The recipe to run for a gear piece: the cut-gem one if you can, else the rough-gem fallback (soft gates). */
const roughOf = (r: RecipeDef): RecipeDef | undefined => RECIPES.find((x) => x.id === `${r.id}-rough`);
function pickRecipe(r: RecipeDef): RecipeDef {
  const alt = roughOf(r);
  return alt && recipeShort(state, r) && !recipeShort(state, alt) ? alt : r;
}

/** A thing you haven't the level for yet: say what level, not what it is. Null if every level is met. */
function moreToLearn(reqs: [SkillId, number | undefined][]): string | null {
  const miss = reqs.find(([k, v]) => v !== undefined && level(state, k) < v);
  if (!miss) return null;
  const name = SKILLS.find((x) => x.id === miss[0])!.name;
  return `<div class="row unknown learn"><div><div class="name">${gi('unknown')} More to learn</div><div class="meta">Next unlock at ${name} ${miss[1]}.</div></div></div>`;
}
const isLearn = (h: string) => h.startsWith('<div class="row unknown learn"');
/** A list's rows with its "More to learn" teaser last, and only the nearest one. */
const learnLast = (rows: string[], after = ''): string => rows.filter((h) => !isLearn(h)).join('') + after + (rows.find(isLearn) ?? '');
/** The same for a list that's already joined: lift the teasers out and put the first back at the end. */
const LEARN_RE = /<div class="row unknown learn">.*?<\/div><\/div><\/div>/gs;
const learnLastHtml = (html: string): string => {
  const found = html.match(LEARN_RE);
  return found ? html.replace(LEARN_RE, '') + found[0] : html;
};

function recipeRow(r: RecipeDef): string {
  const alt = roughOf(r);
  const use = pickRecipe(r);
  const lock = recipeLock(state, use);
  // Not yet learned: don't show what it is, just how to get there.
  const gate = lock ? moreToLearn([[r.skill, r.level]]) : null;
  if (gate) return gate;
  const short = lock ? null : shortOf(use);
  const active = isActive('craft', r.id) || (!!alt && isActive('craft', alt.id));
  const xp = xpPerAction(r.rung) * (r.xpMult ?? 1);
  const altLine = alt ? `<div class="meta">or ${amounts(alt.inputs)}${use === alt ? ' <span class="good">(using rough)</span>' : ''}</div>` : '';
  return `<div class="row${active ? ' active' : ''}${nc(`recipe:${r.id}`)}" title="Lv ${r.level} · ${xp.toFixed(1)} XP each"><div><div class="name">${ic(Object.keys(r.outputs)[0] as ItemId)} ${r.name}${nt(`recipe:${r.id}`)}</div>
    <div class="meta">${amounts(r.inputs)} → ${amounts(r.outputs)} · ${recipeTime(state, r).toFixed(1)} s</div>${altLine}
    ${short ? `<div class="meta short">${short[0].toUpperCase()}${short.slice(1)}</div>` : ''}
    ${r.note ? `<div class="meta">${r.note}</div>` : ''}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${active ? '<span class="meta">Working</span>' : btn(`craft:${use.id}`, 'Start', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
}

function renderSmithing(): string {
  if (!state.buildings.furnace) {
    const lock = buildingLock(state, 'furnace');
    return `<div class="rows"><p class="hint">Build a Furnace (Camp tab) to start Smithing${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const at = (station: BuildingId, label: string) => {
    const rows = nextLockedOnly(RECIPES.filter((r) => r.skill === 'smithing' && r.station === station && r.group !== 'gear').sort((a, b) => a.level - b.level || a.rung - b.rung), (r) => !!recipeLock(state, r));
    // Bars and parts of metals two or more tiers behind your newest fold away under "Older metals".
    const top = Math.max(1, ...METALS.filter((m) => !recipeLock(state, recipeById(`smelt-${m.id}`))).map((m) => m.rung));
    const old = (r: RecipeDef) => /^(smelt|forge)-/.test(r.id) && METALS.some((m) => m.rung === r.rung && (r.inputs[m.bar] !== undefined || r.outputs[m.bar] !== undefined)) && r.rung <= top - 2;
    const older = rows.filter(old);
    const olderHtml = older.length ? section(`smith-${station}-old`, `Older metals (${older.length})`, older.map(recipeRow).join(''), false) : '';
    const fresh = learnLast(rows.filter((r) => !old(r)).map(recipeRow), olderHtml);
    return rows.length ? section(`smith-${station}`, label, fresh) : '';
  };
  // Gear: finished trials fold into one line; locked metals show only the next one.
  const metals = nextLockedOnly(METALS, (m) => !!m.level && !!recipeLock(state, RECIPES.find((r) => r.id === `gear-${m.id}-weapon`)!));
  const gear = metals.map((m) => {
    const recipes = RECIPES.filter((r) => r.group === 'gear' && r.id.startsWith(`gear-${m.id}-`) && !r.id.endsWith('-rough'));
    const lock = recipeLock(state, recipes[0]);
    if (lock && level(state, 'smithing') < recipes[0].level) return recipeRow(recipes[0]); // "More to learn"
    if (lock) return `<div class="row unknown"><div><div class="name">${m.name} gear</div><div class="lock">${lock}</div></div></div>`;
    if (trialProgress(state, m.id) >= GEAR_PIECES.length) return section(`gear-${m.id}`, `${m.name} gear · full set made`, recipes.map(recipeRow).join(''), false);
    const n = trialProgress(state, m.id);
    return section(`gear-${m.id}`, `${m.name} gear · ${n} of ${GEAR_PIECES.length} forged`, recipes.map(recipeRow).join(''));
  }).join('');
  return `<div class="rows">${at('furnace', 'Furnace')}${at('anvil', 'Anvil')}
    ${gear}</div>`;
}

function renderTools(): string {
  const slots: ToolSlot[] = ['pickaxe', 'axe'];
  const forge: [number, string][] = []; // [tier, row]: forged next, sorted by tier under the tools you have
  const owned = slots.map((slot) => {
    const t = state.tools[slot];
    const name = `${TOOL_TIERS[t.tier]} ${TOOL_NAMES[slot].toLowerCase()}${t.plus ? ` +${t.plus}` : ''}`;
    const up = toolUpgradeInfo(state, slot);
    const h = `<div class="row"><div><div class="name">${gi(slot === 'pickaxe' ? 'pickaxe' : 'axe')} ${name}</div>
      <div class="meta">Power ×${toolPower(t.tier, t.plus).toFixed(3)}${up.lock ? '' : `, next ×${toolPower(t.tier, t.plus + 1).toFixed(3)}`}</div>
      ${up.lock ? '' : `<div class="meta"><span class="cost">${costHtml(up.cost)}</span></div>`}
      ${up.lock && t.tier > 0 ? `<div class="lock">${up.lock}</div>` : ''}</div>
      ${t.tier > 0 ? btn(`upg:${slot}`, `Upgrade to +${t.plus + 1}`, { disabled: !!up.lock || !canAfford(state, up.cost) }) : ''}</div>`;
    const next = t.tier + 1;
    const toolGate = next <= METALS.length && state.buildings.anvil ? moreToLearn([['smithing', METALS[next - 1].level]]) : null;
    if (toolGate) forge.push([next, toolGate]);
    else if (next <= METALS.length) {
      const lock = toolCraftLock(state, slot, next);
      const cost = toolCraftCost(next);
      forge.push([next, `<div class="row"><div><div class="name">Forge a ${TOOL_TIERS[next]} ${TOOL_NAMES[slot].toLowerCase()}</div>
        <div class="meta">Power ×${toolPower(next, 0).toFixed(3)}${slot === 'pickaxe' && next <= AREAS.length ? ` · full speed ${areaPlace(next)}` : ''}</div>
        <div class="meta"><span class="cost">${costHtml(cost)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
        ${btn(`tool:${slot}:${next}`, 'Forge', { disabled: !!lock || !canAfford(state, cost), primary: !lock && canAfford(state, cost) })}</div>`]);
    }
    return h;
  }).join('');
  const rows = owned + learnLast(forge.sort((a, b) => a[0] - b[0]).map(([, h]) => h));
  const packs = nextLockedOnly(PACKS.filter((p) => p.cost && packLock(state, p.id) !== 'Owned'), (p) => !!packLock(state, p.id)).slice(0, 2).map((p) => {
    const lock = packLock(state, p.id);
    const gate = lock ? moreToLearn([['smithing', p.smithing], ['crafting', p.crafting], ['construction', p.construction]]) : null;
    if (gate) return gate;
    return `<div class="row"><div><div class="name">${gi('pack')} ${p.name} (carry ${p.carry})</div>
      <div class="meta"><span class="cost">${costHtml(p.cost!)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`pack:${p.id}`, 'Make', { disabled: !!lock || !canAfford(state, p.cost!), primary: !lock && canAfford(state, p.cost!) })}</div>`;
  }).join('');
  let fishGated = false;
  const fishTools = FISH_TOOLS.map((t) => {
    const lock = fishToolLock(state, t.id);
    if (lock === 'Owned') return `<div class="row done"><div><div class="name">${gi('rod')} ${t.name}</div><div class="meta">On your tool belt.</div></div></div>`;
    const gate = lock ? moreToLearn([['smithing', t.smithing]]) : null;
    if (gate) { if (fishGated) return ''; fishGated = true; return gate; } // only the nearest one
    const ok = !lock && canAfford(state, t.cost);
    return `<div class="row"><div><div class="name">${gi('rod')} ${t.name}</div><div class="cost">${costHtml(t.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`fishtool:${t.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  return `<div class="rows">${section('tools', 'Tools', rows)}${state.buildings.dock ? section('fishtools', 'Fishing tool belt', learnLastHtml(fishTools)) : ''}${packs ? section('packs', 'Packs', learnLastHtml(packs)) : ''}</div>`;
}

function renderConstruction(): string {
  const unbuilt = campBuildings();
  const built = BUILDINGS.filter((x) => state.buildings[x.id])
    .map((x) => `<div class="row done"><div><div class="name">${x.name}</div><div class="meta">${x.desc}</div></div><span class="meta">Built</span></div>`).join('');
  const b = unbuilt.map((x) => {
    const lock = buildingLock(state, x.id);
    const ok = !lock && canAfford(state, x.cost);
    return `<div class="row${nc(`bld:${x.id}`)}"><div><div class="name">${x.name}${nt(`bld:${x.id}`)}</div><div class="meta">${x.desc}</div>
      <div class="cost">${costHtml(x.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`build:${x.id}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  const benchRows = campBenches().map((k) => {
    const n = state.workbench[k];
    const cost = workbenchCost(n);
    const lock = workbenchLock(state, k);
    const name = SKILLS.find((x) => x.id === k)!.name;
    return `<div class="row${nc(`bench:${k}`)}"><div><div class="name">${WORKBENCH_NAMES[k]} · level ${n}${nt(`bench:${k}`)}</div>
      <div class="meta">${name} speed +${((workbenchSpeed(n) - 1) * 100).toFixed(1)}% → +${((workbenchSpeed(n + 1) - 1) * 100).toFixed(1)}%</div>
      <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`bench:${k}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  }).join('');
  const storehouse = campPools().map(([p, name]) => {
    const n = state.storehouse[p];
    const cost = storehouseCost(p, n);
    return `<div class="row${nc(`store:${p}`)}"><div><div class="name">${name} · level ${n}${nt(`store:${p}`)}</div>
      <div class="meta">Holds ${fmt(storageCap(n))} of each → ${fmt(storageCap(n + 1))}</div><div class="cost">${costHtml(cost)}</div></div>
      ${btn(`store:${p}`, 'Upgrade', { disabled: !canAfford(state, cost) })}</div>`;
  }).join('');
  const nBench = campBenches().length;
  const vehicles = campCart() ? renderVehicles() : '';
  // The next building whose materials you haven't held yet: a nudge, not a plan.
  const nextHidden = BUILDINGS.find((x) => !state.buildings[x.id] && !state.revealed.includes(`bld:${x.id}`) && (!x.requires || state.buildings[x.requires]));
  const missing = nextHidden ? (Object.keys(nextHidden.cost) as ItemId[]).filter((k) => !heldAll({ [k]: 1 })).map((k) => ITEMS[k].name.toLowerCase()) : [];
  const teaser = !b && missing.length
    ? `<div class="row unknown"><div><div class="name">${gi('unknown')} Something to build</div><div class="meta">Gather ${missing.join(', ')} and plans will come to you.</div></div></div>` : '';
  return `<div class="rows">${b ? section('build', 'Buildings', b) : teaser}
    ${storehouse ? section('storehouse', 'Storehouse capacity', storehouse) : ''}${nBench ? section('benches', `Skill camps (${nBench})`, benchRows, false) : ''}${vehicles}${renderWorkshop()}
    ${renderTools()}
    ${built ? section('built', `Completed (${BUILDINGS.filter((x) => state.buildings[x.id]).length})`, built, false) : ''}</div>`;
}

function renderVehicles(): string {
  const lock = cartLock(state);
  const ok = !lock && canAfford(state, HANDCART.cost);
  const names = state.cartHolders.map((x) => (x === 'you' ? 'you' : state.hirelings.find((h) => h.id === x)?.name ?? '?'));
  const who = names.length ? names.join(', ') : 'no one';
  const nh = nextCartHolder(state);
  const next = nh === null ? 'the shed' : nh === 'you' ? 'you' : state.hirelings.find((h) => h.id === nh)!.name;
  const free = freeCarts(state);
  const mine = state.carts > 0
    ? youHaveCart(state) ? btn('cartme:take', 'Give yours up') : btn('cartme:give', 'Use one yourself', { disabled: free <= 0 })
    : '';
  return `<div class="section-label">Vehicles</div><div class="row${nc('cart')}"><div><div class="name">${gi('cart')} Handcart × ${state.carts}${nt('cart')}</div>
    <div class="meta">Carry ${HANDCART.carry}, trips −${Math.round((1 - HANDCART.tripMult) * 100)}%. In use by ${who}${free > 0 ? ` · ${free} free in the shed` : ''}. A new one goes to ${next}. Give or take carts on hireling cards.</div>
    <div class="cost">${costHtml(HANDCART.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    <div class="job-btns">${mine}${btn('cart', 'Build', { disabled: !ok, primary: ok })}</div></div>`;
}

function renderWorkshop(): string {
  if (!state.buildings.workshop) return '';
  const rows = WORKSHOP_TRACKS.map((t) => {
    const n = state.workshop[t.id];
    const lock = workshopLock(state, t.id);
    const cost = workshopCost(n);
    const now = t.id === 'mentors' ? `+${(n * 0.25).toFixed(2)} points` : `+${(n * 0.25).toFixed(2)}%`;
    return `<div class="row"><div><div class="name">${t.name} · level ${n} of ${WORKSHOP_MAX}</div>
      <div class="meta">${t.effect}: ${now}, +0.25 per level</div>${lock === 'Maxed' ? '' : `<div class="cost">${costHtml(cost)}</div>`}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`workshop:${t.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  }).join('');
  return `<div class="section-label">Workshop (every hireling)</div>${rows}`;
}

function renderCrafting(): string {
  if (!state.buildings.bench) {
    const lock = buildingLock(state, 'bench');
    return `<div class="rows"><p class="hint">Build the Bench (Camp tab) to start Crafting${lock ? `: ${lcFirst(lock)}` : ''}. Packs are in the Camp tab.</p></div>`;
  }
  const recipes = nextLockedOnly(RECIPES.filter((r) => r.skill === 'crafting' && (!r.needsFound || found(state, r.needsFound))), (r) => !!recipeLock(state, r)).map(recipeRow);
  const rings = nextLockedOnly(RINGS, (r) => !state.rings[r.id] && !!ringLock(state, r.id)).map((r) => {
    const made = state.rings[r.id];
    const worn = state.ringOn === r.id;
    const eff = r.base * (1 + 0.05 * (made?.plus ?? 0));
    if (!made) {
      const lock = ringLock(state, r.id);
      const gate = lock && state.buildings.bench ? moreToLearn([['crafting', r.crafting]]) : null;
      if (gate) return gate;
      const ok = !lock && canAfford(state, r.cost);
      return `<div class="row"><div><div class="name">${gi('ring')} ${r.name}</div><div class="meta">+${(r.base * 100).toFixed(1)}% ${r.effect} · Crafting ${r.crafting}</div>
        <div class="cost">${costHtml(r.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`ring:${r.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
    }
    const up = ringUpgradeLock(state, r.id);
    const upCost = { [r.bar]: ringUpgradeCost(made.plus) };
    return `<div class="row${worn ? ' active' : ''}"><div><div class="name">${gi('ring')} ${r.name}${made.plus ? ` +${made.plus}` : ''}${worn ? ' <span class="good">Worn</span>' : ''}</div>
      <div class="meta">+${(eff * 100).toFixed(2)}% ${r.effect}${up ? '' : ` · next +1: <span class="cost">${costHtml(upCost)}</span>`}</div></div>
      <div class="job-btns">${worn ? '' : btn(`wear:${r.id}`, 'Wear', { primary: true })}${btn(`ringup:${r.id}`, 'Upgrade', { disabled: !!up || !canAfford(state, upCost) })}</div></div>`;
  }).join('');
  const sl = strapLock(state);
  const straps = found(state, 'boarHide') || state.straps > 0
    ? `<div class="section-label">Pack straps</div><div class="row"><div><div class="name">${gi('straps')} Leather straps${state.straps ? ` ×${state.straps}` : ''}</div>
      <div class="meta">Each one helps your pack carry a little more.</div>${sl === 'Maxed' ? '' : `<div class="cost">${costHtml(strapCost(state.straps))}</div>`}${sl && sl !== 'Maxed' ? `<div class="lock">${sl}</div>` : ''}</div>
      ${sl === 'Maxed' ? '<span class="good">Done</span>' : btn('strap', 'Stitch', { disabled: !!sl || !canAfford(state, strapCost(state.straps)) })}</div>` : '';
  return `<div class="rows"><p class="hint">You can wear one ring at a time. Each ring keeps its own upgrades.</p>${learnLast(recipes)}
    <div class="section-label">Rings</div>${learnLastHtml(rings)}${straps}</div>`;
}

function renderMagic(): string {
  if (!state.buildings.sanctum) {
    const lock = buildingLock(state, 'sanctum');
    return `<div class="rows"><p class="hint">Build the Sanctum (Camp tab) to start Magic${lock ? `: ${lcFirst(lock)}` : ''}. It takes firebricks, titanium gears, a cut sapphire and a Hauler's Ring, which is set into the altar.</p></div>`;
  }
  const maxTier = magicTier(state);
  if (ui.enchTier > maxTier) ui.enchTier = maxTier;
  const owned = ENCHANT_TARGETS.filter((t) => !t.id.startsWith('ring:') || !!state.rings[t.id.slice(5) as RingId] || (state.enchant[t.id] ?? 0) > 0);
  if (!owned.some((t) => t.id === ui.enchTarget)) ui.enchTarget = owned[0].id;
  const targets = owned.map((t) => `<option value="${t.id}"${ui.enchTarget === t.id ? ' selected' : ''}>${t.name}</option>`).join('');
  const pools = (Object.keys(POOL_NAMES) as PoolId[]).map((p) => `<option value="${p}"${ui.enchPool === p ? ' selected' : ''}>${POOL_NAMES[p]}</option>`).join('');
  const tiers = Array.from({ length: maxTier }, (_, i) => `<option value="${i + 1}"${ui.enchTier === i + 1 ? ' selected' : ''}>Tier ${i + 1}</option>`).join('');
  const lock = enchantLock(state, ui.enchTarget, ui.enchPool, ui.enchTier);
  const stock = rawOfTier(state, ui.enchPool, ui.enchTier).map((x) => `${fmt(x.have)} ${itemName(x.item, Math.floor(x.have)).toLowerCase()}`).join(', ') || 'nothing of this tier';
  const active = state.job?.kind === 'enchant';
  const list = owned.map((t) => {
    const E = state.enchant[t.id] ?? 0;
    const pct = (enchantBonus(state, t.id) * 100).toFixed(1);
    return `<div class="row"><div><div class="name">${gi('sparkle')} ${t.name}</div><div class="meta">Enchantment ${E.toFixed(1)} · +${pct}% ${t.effect} (up to +${t.cap * 100}%)</div></div></div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Spend raw materials to enchant a target. Higher Magic levels let you use rarer ones. Hirelings can't enchant.</p>
    <div class="row"><div>
      <label class="assign">Target <select data-ench="target" aria-label="Enchant target">${targets}</select></label>
      <label class="assign">Spend <select data-ench="pool" aria-label="Pool to spend">${pools}</select> <select data-ench="tier" aria-label="Tier to spend">${tiers}</select></label>
      <div class="meta">You have ${stock}.</div>${lock ? `<div class="lock">${lock}</div>` : ''}
      ${found(state, 'lurkerScale') ? `<div class="job-btns">${btn('scale', ui.enchScale ? `Setting lurker scales: on (${fmt(have(state, 'lurkerScale'))})` : 'Set a lurker scale in each: off', { primary: ui.enchScale })}</div>` : ''}</div>
      ${active ? '<span class="meta">Enchanting</span>' : btn('enchant', 'Enchant', { disabled: !!lock, primary: !lock })}</div>
    <div class="row${altarReady(state) ? ' active' : ''}"><div><div class="name">${gi('candle')} Overflow altar</div>
      <div class="meta">Raw items the Storehouse can't hold are drawn into the altar instead of lost, if you can channel their tier. It's weaker than enchanting by hand and teaches you nothing.</div>
      <label class="assign">Feeds <select data-altar aria-label="Overflow altar target"><option value="">Nothing (overflow is lost)</option>${owned.map((t) => `<option value="${t.id}"${state.altar === t.id ? ' selected' : ''}>${t.name}</option>`).join('')}</select></label>
      ${state.altar && !altarReady(state) ? '<div class="lock">Make that ring first</div>' : ''}${state.altarItems >= 1 ? `<div class="meta">Drawn in so far: ${fmt(state.altarItems)} items.</div>` : ''}
      ${altarRow()}</div>${altarLock(state) === 'Maxed' ? '' : btn('altarup', 'Attune', { disabled: !!altarLock(state) || !canAfford(state, altarCost(state.altarLevel)) })}</div>
    <div class="section-label">Enchantments</div>${list}</div>`;
}

function altarRow(): string {
  const lock = altarLock(state);
  const lv = state.altarLevel ? `<div class="meta">Attuned ${'I II III IV V'.split(' ')[state.altarLevel - 1]}.</div>` : '';
  if (lock === 'Maxed') return `${lv}<div class="meta">Fully attuned.</div>`;
  return `${lv}<div class="cost">Attune: ${costHtml(altarCost(state.altarLevel))}</div>${lock ? `<div class="lock">${lock}</div>` : ''}`;
}

const GEAR_SLOTS: GearSlot[] = ['Weapon', 'Body', 'Shield', 'Helm'];

function renderCombat(): string {
  const hpMax = maxHp(state);
  const styles = STYLES.map((st) => `<option value="${st.id}"${state.style === st.id ? ' selected' : ''}>${st.name} (trains ${st.trains})</option>`).join('');
  // Worn gear: automatic, the best you own and have the level for. Anything better you've made shows what it's waiting on.
  const gear = GEAR_SLOTS.map((slot) => {
    const worn = state.equip[slot];
    const waiting = [...METALS].reverse().find((m) => have(state, gearItem(m.id, slot)) >= 1 && m.rung > (worn ? METALS.find((x) => x.id === worn)!.rung : 0));
    const lock = waiting ? equipLock(state, slot, waiting.id) : null;
    return `<div class="gear-line"><span class="meta">${slot}</span> <span>${worn ? ITEMS[gearItem(worn, slot)].name : 'Nothing yet'}</span>${waiting && lock ? ` <span class="meta">· ${ITEMS[gearItem(waiting.id, slot)].name.toLowerCase()} waiting: ${lock.toLowerCase()}</span>` : ''}</div>`;
  }).join('');
  const food = foods().filter((f) => have(state, f) >= 1).map((f) => `${fmt(have(state, f))} ${itemName(f, Math.floor(have(state, f))).toLowerCase()} (heals ${dishHeal(f).toFixed(1)})`).join(', ');
  const armed = !!state.equip.Weapon;
  const areas = nextLockedOnly(ENEMIES, (e) => !!fightLock(state, e.area) && fightLock(state, e.area) !== 'Wield a weapon first').map((e) => {
    const raw = fightLock(state, e.area);
    const lock = raw === 'Wield a weapon first' ? null : raw; // without a weapon, one notice at the top says so
    if (lock) return `<div class="row unknown"><div><div class="name">${gi('unknown')} ${e.project ? 'Something across the river' : 'Something deeper in the wilds'}</div><div class="lock">${lock}</div></div></div>`;
    const active = isActive('fight', String(e.area));
    const tip = `You hit ${Math.round(hitChance(state, e) * 100)}% of the time; they hit you ${Math.round(theirHitChance(state, e) * 100)}% of the time`;
    return `<div class="row${active ? ' active' : ''}" title="${tip}"><div><div class="name">${gi('combat')} ${e.name}</div><div class="meta">Lv ${e.level} · ${areaName(e.area)} · hits up to ${e.maxHit}${state.bosses[e.area] ? ` · beat ${e.boss}${state.bosses[e.area] > 1 ? ` ×${state.bosses[e.area]}` : ''}` : ''}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? '<span class="meta">Fighting</span>' : btn(`fight:${e.area}`, 'Fight', { disabled: !!lock || !armed, primary: !lock && armed })}</div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Walk out with food, fight until it runs out or your pack is full of spoils, then come home. Better food heals more for each pack slot.</p>
    <div class="board-head"><span>${gi('combat')} Combat level ${combatLevel(state)} · HP ${Math.round(state.hp)}/${hpMax}${armed ? ` · max hit ${maxHit(state)}` : ''}</span></div>
    ${armed ? '' : '<div class="lock">Wield a weapon to fight.</div>'}
    <div class="row"><div><div class="equip-grid"><label class="assign">Style <select data-style aria-label="Combat style">${styles}</select></label>${gear}</div>
      <div class="meta">${food ? `Food in the Storehouse: ${food}. You take up to half your pack.` : `No food in the Storehouse. Cook something${state.discovered.includes('enemy:1') ? ', or forage Kettle Hollow for wild berries (Agility, then Explore)' : ''}, or you'll head home whenever you're hurt.`}</div></div></div>
    <div class="section-label">Areas</div>${areas}</div>`;
}

function renderHerblore(): string {
  if (!state.buildings.still) {
    const lock = buildingLock(state, 'still');
    return `<div class="rows"><p class="hint">Build the Still (Camp tab) to start Herblore${lock ? `: ${lcFirst(lock)}` : ''}. Grow Glimmerleaf on the farm from Farming 10.</p></div>`;
  }
  const hl = level(state, 'herblore');
  const brews = learnLast(RECIPES.filter((r) => r.skill === 'herblore' && (!r.needsFound || found(state, r.needsFound))).sort((a, b) => a.level - b.level).map(recipeRow));
  const buffs = BUFFS.filter((b) => b.id !== 'fury' || found(state, 'goblinEar')).map((b) => {
    const cur = state.buffs[b.id];
    const opts = [`<option value="">Off</option>`, ...BUFF_TIERS.map((t, i) => `<option value="${i}"${cur === i ? ' selected' : ''}${hl < t.herblore ? ' disabled' : ''}>${'I II III IV V'.split(' ')[i]}: +${t.effect * 100}%, ${t.drain}/min${hl < t.herblore ? ` (Herblore ${t.herblore})` : ''}</option>`)];
    return `<div class="row${cur !== undefined ? ' active' : ''}"><div><div class="name">${gi('potion')} ${b.name}</div><div class="meta">${b.effect}</div>
      <label class="assign">Tier <select data-buff="${b.id}" aria-label="${b.name} buff">${opts.join('')}</select></label></div></div>`;
  }).join('');
  const drain = buffDrain(state);
  return `<div class="rows"><p class="hint">Brew herbs into potion doses. Buffs use them up while they're on.</p>
    <div class="board-head"><span>${gi('potion')} ${fmt(have(state, 'doses'), 1)} doses</span><span class="meta">${drain ? `draining ${drain.toFixed(1)} a minute` : 'no buffs on'}</span></div>
    ${brews}<div class="section-label">Buffs</div>${buffs}</div>`;
}

const PHASE_ICON: Record<Phase, string> = { Morning: gi('morning'), Day: gi('day'), Evening: gi('evening'), Night: gi('night') };

function renderClock(): string {
  const c = calendar(state.time);
  return `<span class="clock-icon" aria-hidden="true">${PHASE_ICON[c.phase]}</span>
    <span class="clock-text" title="${researched(state, 'almanac') ? `${season(state)}: ${SEASON_TEXT[season(state)]}` : ''}"><strong>${c.phase}</strong><small>Day ${c.day}${researched(state, 'almanac') ? ` · ${season(state)}` : ''} · Year ${c.year}</small></span>
    <span class="clock-dial" aria-hidden="true"><i data-dayhand></i></span>`;
}

function renderCommissions(): string {
  const left = secondsToRefresh(state.time);
  const nextPhase = calendar(state.time + left).phase;
  const list = state.board.list.length
    ? state.board.list.map((c) => {
      const lock = deliverLock(state, c);
      const rc = rerollCost(c);
      return `<div class="row${c.rush ? ' rush' : ''}"><div><div class="name">${c.rush ? '<span class="badge">Rush · until Evening</span> ' : ''}${ic(c.item)} ${c.qty} ${itemName(c.item, c.qty).toLowerCase()}</div>
        <div class="meta">Pays ${fmt(c.reward)} crowns · you have ${fmt(have(state, c.item))}</div></div>
        <div class="job-btns">${btn(`deliver:${c.id}`, 'Deliver', { disabled: !!lock, primary: !lock })}${btn(`reroll:${c.id}`, `Reroll (${rc})`, { disabled: state.crowns < rc })}</div></div>`;
    }).join('')
    : '<p class="empty">The board is empty. New commissions are posted every morning and evening.</p>';
  const c = innCostView();
  const traders = state.hirelings.filter((h) => h.job?.kind === 'trade').length;
  // The market stall: only once a stallholder has offered you a pitch (Regular Supplier). Pick items to add; tap one to take it off.
  let sellBox = '';
  if (state.achievements.includes('regularSupplier')) {
    const listed = state.sellList.map((k) => `<button class="chip" data-act="unsell:${k}" title="Take off the list">${ic(k)} ${ITEMS[k].name} <small>${fmt(have(state, k))}</small> ✕</button>`).join('');
    const addable = state.made.filter((k) => !state.sellList.includes(k))
      .sort((a, b) => ITEMS[a].name.localeCompare(ITEMS[b].name))
      .map((k) => `<option value="${k}">${ITEMS[k].name} (${fmt(have(state, k))})</option>`).join('');
    const note = `${traders ? `${traders} trader${traders > 1 ? 's' : ''} on duty.` : 'No one is minding the stall: give a hireling the Trader job (Crew tab).'} Each Morning a trader sells what they can from this list, most valuable first, and keeps a cut.`;
    sellBox = `<div class="section-label${nc('stall')}">Market stall${nt('stall')}</div><p class="hint">${note}</p>
      <div class="sell-list">${listed || '<span class="meta">Nothing on the list yet.</span>'}</div>
      ${addable ? `<label class="assign">Add <select data-selladd aria-label="Add an item to the sell list"><option value="">Choose an item…</option>${addable}</select></label>` : ''}`;
  }
  return `<div class="rows"><div class="board-head">
      <span class="meta">New commissions at ${nextPhase.toLowerCase()}, in <span data-refresh-left></span> · ${boardSlots(state)} slots</span></div>
    ${list}
    ${sellBox}
    <div class="section-label">Inn</div>${c}</div>`;
}

function innCostView(): string {
  const n = state.inn;
  const cost = innCost(n);
  const lock = innLock(state);
  const ok = !lock && canAfford(state, cost.items) && state.crowns >= cost.crowns;
  const crowns = cost.crowns ? `, <span class="${state.crowns < cost.crowns ? 'short' : ''}">${fmt(cost.crowns)} crowns</span>` : '';
  const slotGain = n < INN_MAX_SLOT_LEVELS ? '+1 commission slot, ' : '';
  return `<div class="row"><div><div class="name">${n === 0 ? 'Build the Inn' : `Inn · level ${n}`}</div>
    <div class="meta">Taproom: ${taproomIncome(state)} crowns a day${n ? '' : ' once built'} · next level: ${slotGain}+6 min offline time (now ${dur(offlineLimit(state))}), +${TAPROOM_PER_LEVEL} crowns a day</div>
    <div class="cost">${costHtml(cost.items)}${crowns}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${btn('inn', n === 0 ? 'Build' : 'Upgrade', { disabled: !ok, primary: ok })}</div>`;
}

/** One clear status for a hireling: what they're doing, or why they aren't. */
function crewStatus(h: GameState['hirelings'][number]): { text: string; tone: string } {
  if (h.unpaid) return { text: "Unpaid, refuses to work", tone: 'lock' };
  if (!h.job) return { text: 'Idle', tone: 'meta' };
  // A new job waits until they're home: say so, or the pick looks ignored.
  const next = queuedJob(h.job);
  if (next !== h.job) {
    const label = next ? (hirelingJobs(state).find((o) => o.id === jobId(next))?.label ?? 'a new job').replace(/^Chain: /, '') : 'idle';
    return { text: `Heading home, then: ${label}`, tone: 'meta' };
  }
  if (h.job.kind === 'trade') return { text: 'Minding the market stall', tone: 'good' };
  if (h.job.kind === 'gather' && h.job.resting) return { text: `Resting: no room for more ${ITEMS[nodeById(h.job.node).item].name.toLowerCase()}`, tone: 'meta' };
  if (h.job.kind === 'chain') {
    const cj = h.job;
    const name = cj.chain === 'make' && cj.item ? `Making ${ITEMS[cj.item].name.toLowerCase()}` : CHAINS.find((c) => c.id === cj.chain)!.name;
    return h.step ? { text: `${name}: ${stepLabel(h.step)}`, tone: 'good' } : { text: `${name}: waiting (stockpile full or inputs short)`, tone: 'meta' };
  }
  return { text: `Working: ${stepLabel(h.job)}`, tone: 'good' };
}

function stepLabel(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return `gathering ${ITEMS[nodeById(j.node).item].name.toLowerCase()}`;
  if (j.kind === 'craft') return recipeById(j.recipe).name.toLowerCase();
  if (j.kind === 'cook') return `cooking ${ITEMS[j.dish].name.toLowerCase()}`;
  if (j.kind === 'farm') return 'tending the farm';
  return j.kind;
}

// What each hireling brings in an hour, from an hour's run of a copy of the game with only them working.
// Worked out again every 30 seconds, or at once when their job changes.
const crewOut = new Map<number, { key: string; at: number; text: string }>();
function crewOutput(h: GameState['hirelings'][number]): string {
  const key = JSON.stringify(queuedJob(h.job));
  const now = performance.now();
  const c = crewOut.get(h.id);
  if (c && c.key === key && now - c.at < 30_000) return c.text;
  const out = h.job && !h.unpaid ? hirelingOutput(state, h.id) : [];
  const rate = (o: { item: ItemId; perHour: number }) => o.perHour >= 1 ? `${fmt(o.perHour)} ${itemName(o.item, Math.floor(o.perHour)).toLowerCase()} an hour` : `1 ${itemName(o.item, 1).toLowerCase()} every ${hrs(3600 / o.perHour)}`;
  const text = out.length ? `About ${out.map(rate).join(' and ')}` : '';
  crewOut.set(h.id, { key, at: now, text });
  return text;
}

/** A hireling's plots: how many of the Farm's plots are theirs to grow what their job needs. */
function plotsPicker(h: GameState['hirelings'][number]): string {
  if (!state.buildings.plot || !state.beds.length) return '';
  const mine = plotsOf(state, h.id).length;
  const free = state.beds.filter((b) => b.owner === undefined).length;
  const want = plotCrop(state, h.id);
  const opts = Array.from({ length: mine + free + 1 }, (_, n) => `<option value="${n}"${n === mine ? ' selected' : ''}>${n}</option>`).join('');
  return `<label class="assign">Plots <select data-plots="${h.id}" aria-label="Plots for ${h.name}">${opts}</select>${mine && want ? `<span class="meta">growing ${itemName(want, 2).toLowerCase()}</span>` : ''}</label>`;
}

/** A job's name for a sentence: "crispy shrimp hash", "rope", "the kitchen". */
function jobTitleFor(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'chain') return j.chain === 'kitchen' ? 'the kitchen' : j.item ? itemName(j.item, 2).toLowerCase() : 'their job';
  if (j.kind === 'cook') return itemName(j.dish, 2).toLowerCase();
  if (j.kind === 'craft') return recipeById(j.recipe).name.toLowerCase();
  return 'their job';
}

function renderHirelings(): string {
  const wage = dailyWage(state);
  const jobs = hirelingJobs(state);
  const crew = state.hirelings.map((h) => {
    const current = jobId(queuedJob(h.job));
    const cur = jobs.find((o) => o.id === current);
    const pick = `<button class="job-pick" data-act="pick:${h.id}" aria-haspopup="dialog" aria-label="Change job for ${h.name}">${cur ? `${jobIcon(cur.job)} ${cur.label}` : current || 'Idle'}<span class="caret" aria-hidden="true">▾</span></button>`;
    const st = crewStatus(h);
    const status = `<span class="${st.tone}">${st.text}</span>`;
    const cart = hirelingHasCart(state, state.hirelings.indexOf(h));
    const fed = h.fedBonus && h.lastMeal ? `ate your ${ITEMS[h.lastMeal].name.toLowerCase()}` : state.buildings.kitchen ? 'ate at the Inn' : '';
    const details = [`${Math.round(hirelingRateFor(state, h) * 1000) / 10}% of your speed`, fed, cart ? `Handcart (carries ${HANDCART.carry})` : `carries ${HIRELING_CARRY}`, `today's wage ${dailyWage(state, !!h.fedBonus || !!mealFor(state), wageTier(h))}`].filter(Boolean).join(' · ');
    return `<div class="row"><div><div class="name">${gi('hireling')} ${h.name} <span class="meta">· ${hirelingTitle(h)}, level ${hirelingLevel(h)}</span></div><div class="crew-status">${status}</div>${crewOutput(h) ? `<div class="meta crew-out">${crewOutput(h)}</div>` : ''}
      <div class="bar"><i style="width:${Math.round(hirelingLevelProgress(h) * 100)}%"></i></div>
      <div class="meta">${details}</div><div class="meta">${h.name.split(' ')[0]} ${h.story}.</div>
      <div class="assign">Job ${pick}</div>${plotsPicker(h)}
      ${h.job?.kind === 'chain' && h.job.chain === 'make' && h.job.item ? (() => { const item = h.job.item; const cur = h.chainTarget ?? makeTarget(item); const opts = [...new Set([5, 10, 25, 50, 100, 200, 400, 800, cur])].sort((a, b) => a - b); return `<label class="assign">Stop at <select data-chain-target="${h.id}" aria-label="Stock target for ${h.name}">${opts.map((n) => `<option value="${n}"${cur === n ? ' selected' : ''}>${n} ${itemName(item, n).toLowerCase()}</option>`).join('')}</select></label>`; })() : ''}</div>
      <div class="job-btns">${state.carts > 0 ? hirelingHasCart(state, state.hirelings.indexOf(h)) ? btn(`cartfor:${h.id}:take`, 'Take Handcart') : btn(`cartfor:${h.id}:give`, 'Give Handcart', { disabled: freeCarts(state) <= 0 }) : ''}
      ${h.unpaid ? btn(`paynow:${h.id}`, `Pay ${dailyWage(state, !!mealFor(state), wageTier(h))}`, { disabled: state.crowns < dailyWage(state, !!mealFor(state), wageTier(h)), primary: state.crowns >= dailyWage(state, !!mealFor(state), wageTier(h)) }) : ''}</div></div>`;
  }).join('');
  let applicant = '';
  if (state.applicant) {
    const a = state.applicant;
    const lock = hireLock(state);
    applicant = `<div class="row active"><div><div class="name">${a.name} is asking for work</div><div class="meta">${a.name.split(' ')[0]} ${a.story}.</div>
      <div class="meta">Hiring fee ${fmt(SLOTS[a.slot].fee)} crowns, then from ${wage} crowns a day (more for skilled work).</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      <div class="job-btns">${btn('hire', 'Hire', { disabled: !!lock, primary: !lock })}${btn('turnaway', 'Turn away')}</div></div>`;
  }
  const slots = SLOTS.map((d, i) => {
    if (i !== state.hirelings.length) return ''; // only the next slot
    const gates = slotGates(state, i);
    const fee = { label: `${fmt(d.fee)} crowns (you have ${fmt(state.crowns)})`, met: state.crowns >= d.fee };
    const list = [...gates, fee].map((g) => `<li class="${g.met ? 'met' : ''}">${g.met ? '✓' : '○'} ${g.label}</li>`).join('');
    return `<div class="row"><div><div class="name">Slot ${i + 1}</div><ul class="gates">${list}</ul></div></div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Hirelings take one job each, use your tools, and are paid each Morning.</p>
    ${applicant}${crew ? `<div class="section-label">Your hirelings</div>${crew}` : ''}${slots ? `<div class="section-label">Next hireling</div>${slots}` : ''}</div>`;
}

function renderTown(): string {
  const shownProjects = townProjects();
  const builtRows = shownProjects.filter((p) => state.projects.includes(p.id))
    .map((p) => `<div class="row done"><div><div class="name">${gi('built')} ${p.name}</div><div class="meta">${p.desc}</div></div><span class="good">Built</span></div>`).join('');
  const projects = shownProjects.filter((p) => !state.projects.includes(p.id)).map((p) => {
    const lock = projectLock(state, p.id);
    const ok = !lock && state.crowns >= p.crowns && canAfford(state, p.items);
    return `<div class="row${nc(`proj:${p.id}`)}"><div><div class="name">${gi('project')} ${p.name}${nt(`proj:${p.id}`)}</div><div class="meta">${p.desc}</div>
      <div class="cost">${p.crowns ? `<span class="${state.crowns < p.crowns ? 'short' : ''}">${fmt(p.crowns)} crowns</span>, ` : ''}${costHtml(p.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`project:${p.id}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  let trophies = '';
  if (state.projects.includes('trophyHall')) {
    trophies = '<div class="section-label">Trophy Hall</div>' + METALS.map((m) => {
      if (state.trophies.includes(m.id)) return `<div class="row done"><div><div class="name">${gi('trophy')} ${m.name} set</div><div class="meta">On display.</div></div></div>`;
      const lock = trophyLock(state, m.id);
      return `<div class="row"><div><div class="name">${m.name} set</div><div class="meta">${fmt(TROPHY_CROWNS)} crowns and one of each ${m.name} piece</div>
        ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`trophy:${m.id}`, 'Display', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  }
  const rl = roadLock(state);
  const rc = roadCost(state.roads);
  const roads = state.trials.includes('titanium') || state.roads > 0
    ? `<div class="section-label">Roads</div><div class="row"><div><div class="name">${gi('road')} Roads${state.roads ? ` (level ${state.roads})` : ''}</div>
      <div class="meta">Paved roads make every trip a little shorter, for you and your crew.</div>${rl === 'Every road is paved' ? '' : `<div class="cost">${gi('crown')} ${fmt(rc.crowns)} · ${costHtml(rc.items)}</div>`}${rl && rl !== 'Every road is paved' ? `<div class="lock">${rl}</div>` : ''}</div>
      ${rl === 'Every road is paved' ? '<span class="good">Done</span>' : btn('road', 'Pave', { disabled: !!rl || state.crowns < rc.crowns || !canAfford(state, rc.items) })}</div>` : '';
  const outposts = OUTPOSTS.filter((o) => outpostVisible(state, o)).map((o) => {
    const op = state.outposts[o.area];
    const crew = `A crew carries about ${fmt(haulRate(state, o))} items an hour home for ${upkeepFor(state, o)} crowns a day, paid each Morning.`;
    if (op) {
      const waiting = outpostStock(state, o.area);
      const lv = outpostLevel(state, o.area);
      const ul = upgradeLock(state, o.area);
      const uc = outpostUpgradeCost(state, o.area);
      const canUp = !ul && state.crowns >= uc.crowns && canAfford(state, uc.items);
      return `<div class="row"><div><div class="name">${gi('camp')} ${o.name}${lv ? ` (level ${lv})` : ''}</div><div class="meta">Your trips ${areaPlace(o.area)} end here. ${crew}</div>
        <div class="meta">${waiting >= 1 ? `Waiting to be carried home: ${fmt(waiting)} items.` : 'Nothing waiting.'}</div>${op.unpaid ? '<div class="lock">The crew is unpaid and has stopped carrying.</div>' : ''}
        ${ul === 'As big as it gets' ? '' : `<div class="meta">Level ${lv + 1}: the crew carries ${fmt(o.haulPerHour / 2)} more an hour, and the walk is a little shorter.</div><div class="cost"><span class="${state.crowns < uc.crowns ? 'short' : ''}">${fmt(uc.crowns)} crowns</span>, ${costHtml(uc.items)}</div>${ul ? `<div class="lock">${ul}</div>` : ''}`}</div>
        ${ul === 'As big as it gets' ? '<span class="good">Done</span>' : btn(`outpostup:${o.area}`, 'Enlarge', { disabled: !canUp })}</div>${outpostBuildingRow(o)}`;
    }
    const lock = outpostLock(state, o.area);
    const ok = !lock && state.crowns >= o.crowns && canAfford(state, o.items);
    return `<div class="row"><div><div class="name">${gi('camp')} ${o.name}</div><div class="meta">${o.desc} Your trips ${areaPlace(o.area)} would end here instead of at home. ${crew}</div>
      <div class="cost"><span class="${state.crowns < o.crowns ? 'short' : ''}">${fmt(o.crowns)} crowns</span>, ${costHtml(o.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`outpost:${o.area}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  const outpostHtml = outposts ? `<div class="section-label">Outposts</div>${outposts}` : '';
  const sl = strongroomLock(state);
  const sc = strongroomCost(state.strongroom);
  const strong = hasHeirloom(state, 'strongroom')
    ? `<div class="section-label">Strongroom</div><div class="row"><div><div class="name">${gi('strongroom')} Strongroom${state.strongroom ? ` (level ${state.strongroom}, holds ${fmt(strongroomCap(state.strongroom))})` : ''}</div>
      <div class="meta">When you retire, it keeps bars and parts first, then raw items, most valuable first. No gear, tools or crowns.</div>${sl === 'As big as it gets' ? '' : `<div class="cost">${gi('crown')} ${fmt(sc.crowns)} · ${costHtml(sc.items)}</div>`}${sl && sl !== 'As big as it gets' ? `<div class="lock">${sl}</div>` : ''}</div>
      ${sl === 'As big as it gets' ? '<span class="good">Done</span>' : btn('strongroom', state.strongroom ? 'Enlarge' : 'Build', { disabled: !!sl || state.crowns < sc.crowns || !canAfford(state, sc.items) })}</div>` : '';
  return `<div class="rows"><p class="hint">Town projects are one-time builds paid in crowns and materials.</p>
    ${projects || '<p class="hint">Nothing the town needs from you yet. Keep gathering and making things.</p>'}${outpostHtml}${roads}${strong}${trophies}${builtRows ? section('built-projects', `Completed (${state.projects.length})`, builtRows, false) : ''}</div>`;
}

const stepRow = (st: Step): string => {
  const [cur, goal] = st.progress(state);
  const done = cur >= goal;
  return `<div class="step${done ? ' done' : ''}">${done ? '✓' : '·'} ${st.label}${done || goal <= 1 ? '' : ` <span class="meta">${fmt(Math.min(cur, goal))} / ${fmt(goal)}</span>`}</div>`;
};

/** The Journal: the quest you're on, area diaries, research, secrets and achievements. */
function renderJournal(): string {
  const q = currentQuest(state);
  const quest = q
    ? `<div class="row active"><div><div class="name">${gi('quest')} ${q.name}</div><div class="meta">${q.intro}</div>${q.steps.map(stepRow).join('')}
        <div class="meta">${METALS[METALS.findIndex((m) => m.id === q.metal) + 1] ? `Finishing it unlocks ${METALS[METALS.findIndex((m) => m.id === q.metal) + 1].name}.` : 'This is the last quest in this version.'}</div></div></div>`
    : '<p class="hint">Every quest in this version is done.</p>';
  const finished = QUESTS.filter((x) => questDone(state, x));
  const done = finished.length ? section('quests-done', `Completed quests (${finished.length})`, finished.map((x) => `<div class="row done"><div><div class="name">${gi('quest')} ${x.name}</div><div class="meta">${x.outro}</div></div><span class="good">Done</span></div>`).join(''), false) : '';
  // Diaries: only for areas you've reached (you can gather there).
  const reached = Math.max(1, ...NODES.filter((n) => !nodeLock(state, n)).map((n) => n.rung));
  const diaries = DIARIES.filter((d) => d.area <= reached).map((d) => {
    const fin = diaryDone(state, d.area);
    return `<div class="row${fin ? ' done' : ''}"><div><div class="name">${gi('map')} ${d.name}</div>
      ${fin ? `<div class="meta good">${d.reward}</div>` : `${d.tasks.map(stepRow).join('')}<div class="meta">Finishing it gives a small bonus everywhere.${retirementKnown() ? ' You keep it when you retire.' : ''}</div>`}</div>${fin ? '<span class="good">Done</span>' : ''}</div>`;
  }).join('');
  // Research: what you can study now, plus a hint that there's more.
  const open = RESEARCH.filter((r) => !researched(state, r.id) && stepDone(state, r.gate));
  const locked = RESEARCH.filter((r) => !researched(state, r.id) && !stepDone(state, r.gate));
  const studied = RESEARCH.filter((r) => researched(state, r.id));
  const research = open.map((r) => {
    const ok = !researchLock(state, r) && state.crowns >= r.crowns && canAfford(state, r.items);
    return `<div class="row${nc(`study:${r.id}`)}"><div><div class="name">${gi('book')} ${r.name}${nt(`study:${r.id}`)}</div><div class="meta">${r.desc}</div>
      <div class="cost"><span class="${state.crowns < r.crowns ? 'short' : ''}">${fmt(r.crowns)} crowns</span>, ${costHtml(r.items)}</div></div>${btn(`study:${r.id}`, 'Study', { disabled: !ok, primary: ok })}</div>`;
  }).join('') + (locked.length ? `<div class="row unknown"><div><div class="name">${gi('unknown')} More to learn</div><div class="lock">Next: ${locked[0].gate.label}</div></div></div>` : '')
    + (studied.length ? section('studied', `Studied (${studied.length})`, studied.map((r) => `<div class="row done"><div><div class="name">${gi('book')} ${r.name}</div><div class="meta">${r.desc}</div></div></div>`).join(''), false) : '');
  const secrets = state.secrets.length
    ? `<div class="section-label">Secrets (${state.secrets.length} found)</div>${state.secrets.map((id) => `<div class="row done"><div><div class="name">${gi('sparkle')} ${SECRETS[id].name}${(state.tally[`secret:${id}`] ?? 1) > 1 ? ` ×${state.tally[`secret:${id}`]}` : ''}</div><div class="meta">${SECRETS[id].text}</div></div></div>`).join('')}`
    : '';
  return `<div class="rows"><div class="section-label">Quest</div>${quest}${done}
    <div class="section-label">Area diaries</div>${diaries}
    ${open.length || studied.length ? `<div class="section-label">Research</div>${research}` : ''}${secrets}
    ${renderLegacy()}
    ${ACHIEVEMENTS.some(achievementShown) ? section('achievements', `Achievements (${state.achievements.length} done)`, renderAchievements(), false) : ''}</div>`;
}

/** Retiring is mentioned only once you could retire (after Down the Vein) or already have. */
const retirementKnown = (): boolean => !retireLock(state) || state.legacy.retirements > 0;

/** Legacy: points held (the bonus), heirlooms and kept books to spend them on, masteries, and Retirement. */
function renderLegacy(): string {
  const L = state.legacy;
  const pts = retirePoints(state);
  const lock = retireLock(state);
  if (!retirementKnown()) return '';
  const pct = (b: number) => `+${Math.round(b * 100)}%`;
  const after = 0.04 * Math.sqrt(L.held + pts.total);
  const heir = HEIRLOOMS.map((h) => {
    const own = hasHeirloom(state, h.id);
    return `<div class="row${own ? ' done' : ''}"><div><div class="name">${gi('heirloom')} ${h.name}</div><div class="meta">${h.desc}</div></div>
      ${own ? '<span class="good">Yours</span>' : btn(`heir:${h.id}`, `${h.cost} Legacy`, { disabled: L.held < h.cost })}</div>`;
  }).join('');
  const books = RESEARCH.filter((r) => researched(state, r.id) && !L.keptResearch.includes(r.id)).map((r) =>
    `<div class="row"><div><div class="name">${gi('books')} Keep ${r.name} for good</div><div class="meta">Known at the start of every future run.</div></div>${btn(`keepbook:${r.id}`, `${keepBookCost(r.id)} Legacy`, { disabled: L.held < keepBookCost(r.id) })}</div>`).join('');
  const kept = L.keptResearch.length ? `<div class="meta">In the family library: ${L.keptResearch.map((id) => RESEARCH.find((r) => r.id === id)!.name).join(', ')}.</div>` : '';
  const mast = L.masteries.length ? `<div class="meta good">Mastered: ${L.masteries.map((k) => SKILLS.find((x) => x.id === k)!.name).join(', ')}.</div>` : '';
  const retireRow = `<div class="row"><div><div class="name">${gi('candle')} Retire</div>
      <div class="meta">Hand the forge to an apprentice and start again. Skills, items, buildings, hirelings and town reset; diaries, secrets, achievements, masteries and Legacy stay.</div>
      <div class="meta">Retiring now earns <strong>${pts.total} Legacy</strong> (${pts.xp} for XP, ${pts.ages} for ages, ${pts.diaries} for diaries, ${pts.achievements} for achievements). Your bonus would go to ${pct(after)}.</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn('retire', 'Retire…', { disabled: !!lock })}</div>`;
  return `<div class="section-label">Legacy</div>
    <div class="board-head"><span>${gi('candle')} ${L.held} Legacy held · ${pct(legacyBonus(state))} to XP and speed</span><span class="meta">${L.retirements} retirement${L.retirements === 1 ? '' : 's'}</span></div>
    <p class="hint">Points you hold make every run faster. Spending them buys a better start, but lowers the bonus.</p>${mast}${kept}
    ${retireRow}${section('heirlooms', 'Heirlooms', heir + books, false)}`;
}

function renderAchievements(): string {
  const shown = ACHIEVEMENTS.filter(achievementShown);
  const rows = shown.map((a) => {
    const done = state.achievements.includes(a.id);
    const [cur, goal] = a.progress(state);
    const pct = Math.min(100, (cur / goal) * 100);
    return `<div class="row${done ? ' done' : ''}${nc(`ach:${a.id}`)}"><div><div class="name">${done ? gi('trophy') : '·'} ${a.name}${nt(`ach:${a.id}`)}</div>
      <div class="meta">${a.desc}</div>
      ${done ? '' : `<div class="bar ach"><i style="width:${pct}%"></i></div><div class="meta">${fmt(Math.min(cur, goal))} / ${fmt(goal)}</div>`}</div>
      ${done ? '<span class="good">Done</span>' : ''}</div>`;
  }).join('');
  const hidden = ACHIEVEMENTS.length - shown.length;
  return `<div class="rows">${rows}${hidden ? '<p class="hint">More appear as you make a start on them.</p>' : ''}</div>`;
}

/** Exploring: each known area, how much of it you've found, and a button to explore it. */
function renderExplore(): string {
  const active = state.job?.kind === 'explore' ? state.job.area : null;
  const rows = knownAreas(state).map((a) => {
    const [f, t] = exploredCount(state, a);
    const lock = exploreLock(state, a);
    const forage = foraging(state, a);
    const food = foods().reduce((n, f) => n + Math.floor(have(state, f)), 0);
    const trek = expedition(state, a) ? `<div class="meta">Outside the valley: each stretch eats one piece of food, the plainest first. You have ${fmt(food)}.</div>` : '';
    const found = DISCOVERIES[a].filter((d) => discovered(state, d.id)).map((d) => d.label).join(', ');
    return `<div class="row${active === a ? ' active' : ''}${nc(`area:${a}`)}"><div><div class="name">${gi('compass')} ${areaName(a)}${nt(`area:${a}`)} <span class="meta">· ${f} of ${t} found</span></div>
      ${found ? `<div class="meta">Found ${found}.</div>` : ''}${trek}${forage ? `<div class="meta">Nothing new to find here yet. Foraging turns up ${a === 1 ? 'wild berries (food you can eat raw) and ' : ''}a little of what's lying about.</div>` : ''}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active === a ? `<span class="meta">${forage ? 'Foraging' : 'Exploring'}</span>` : lock ? '' : btn(`explore:${a}`, forage ? 'Forage' : 'Explore', { primary: !forage })}</div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Exploring takes time, and now and then turns up something new. Areas further out take longer. Exploring trains Agility. Once an area has nothing new, exploring there forages instead.</p>${rows}</div>`;
}

/** Top of a skill's page: level, how close the next one is, and the details sheet. */
function skillHead(sk: SkillId | AttrId): string {
  const t = trainingFor(sk);
  const { name, lv } = levelInfo(sk);
  return `<div class="skill-head"><span><b>${name} ${lv}</b> <span class="meta">· ${pct(sk)} to ${lv + 1}${t ? ` · next level in ${hrs(t)}` : ''}</span></span>
    <button class="ghost-btn" data-act="skillinfo:${sk}" aria-haspopup="dialog">Details</button></div>`;
}

function renderWork(): string {
  const body = renderWorkBody();
  if (ui.explorePage) return skillHead('agility') + body;
  return !skillOpen(ui.skill) ? body : skillHead(ui.skill) + body;
}

function renderWorkBody(): string {
  if (ui.explorePage) return renderExplore();
  const sk = ui.skill;
  if (!skillOpen(sk)) {
    const bId = SKILL_BUILDING[sk]!;
    const lock = buildingLock(state, bId);
    const bName = BUILDINGS.find((x) => x.id === bId)!.name;
    return `<div class="rows"><p class="hint">You haven't discovered this yet. Build the ${bName} (Camp tab)${lock && lock !== 'Built' ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  if (sk === 'mining' || sk === 'woodcutting' || sk === 'fishing') return renderGather(sk);
  if (sk === 'smithing') return renderSmithing();
  if (sk === 'farming') return renderFarming();
  if (sk === 'cooking') return renderCooking();
  if (sk === 'crafting') return renderCrafting();
  if (sk === 'herblore') return renderHerblore();
  if (sk === 'magic') return renderMagic();
  if (sk === 'attack' || sk === 'defence') return renderCombat();
  return renderSawing();
}

/** Construction's own screen: sawing logs into planks at the Sawpit. Building things lives in Camp. */
function renderSawing(): string {
  if (!state.buildings.sawpit) {
    const lock = buildingLock(state, 'sawpit');
    return `<div class="rows"><p class="hint">Build a Sawpit (Camp tab) to start sawing planks${lock && lock !== 'Built' ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const saw = learnLast(nextLockedOnly(RECIPES.filter((r) => r.skill === 'construction'), (r) => !!recipeLock(state, r)).map(recipeRow));
  return `<div class="rows"><p class="hint">Saw logs into planks. Building and upgrading in Camp and Town trains Construction too.</p>${section('saw', 'Sawpit', saw)}</div>`;
}

/** Phones only (CSS hides it on wider screens): the current job in one line, then the bottom bar. */
function renderMobileNav(): string {
  const active = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  const dot = (on: boolean) => (on ? '<b class="mdot" aria-label="needs you"></b>' : '');
  const items: [string, string, string, boolean][] = [
    ['work', gi('tabWork'), 'Work', false],
    ['build', gi('tabCamp'), 'Camp', false],
    ['skills', gi('skills'), 'Skills', false],
    ...(state.board.unlocked ? [
      ['town', gi('tabTown'), 'Town', state.board.list.some((c) => !deliverLock(state, c))] as [string, string, string, boolean],
      ['crew', gi('tabCrew'), 'Crew', !!state.applicant] as [string, string, string, boolean],
    ] : []),
    ['store', gi('tabStore'), 'Storage', false],
    ['more', gi('tabMore'), 'More', false],
  ];
  // The latest two log lines sit just above the tabs; tap them for the full log (More).
  const recent = state.log.slice(0, 2).map((l) => `<span class="${l.hint ? 'hint-line' : ''}">${l.msg}${l.count ? ` ×${l.count}` : ''}</span>`).join('');
  return `<button class="mlog" data-act="mtab:more" aria-label="Latest log, open the full log">${recent}</button>
    <div class="mtabs">${items.map(([id, icon, label, d]) => `<button class="${active === id ? 'on' : ''}" data-act="mtab:${id}" aria-label="${label}"><span aria-hidden="true">${icon}</span>${label}${d ? dot(d) : ndot(hasNew((v) => (id === 'work' ? v.startsWith('work:') || v === 'explore' : id === 'more' ? v === 'journal' : v === id)))}</button>`).join('')}</div>`;
}

/** Phones only: the current job pinned at the top, with its progress and the buttons to stop or head home. */
function renderMobileTop(): string {
  const j = state.job;
  const { title, phase } = jobTitle();
  const goal = !j ? nextGoal() : null;
  const btns = j ? `${(j.kind === 'gather' || j.kind === 'fight') && j.phase !== 'back' ? btn('home', 'Home') : ''}${btn('stop', 'Stop')}` : '';
  return `<div class="mtop-row"><span class="mtop-title${j ? '' : ' idle'}">${title}</span><span class="mtop-btns">${btns}</span></div>
    <div class="mtop-sub">${goal ? `<span class="good">Next</span> ${goal}` : phase}${j?.kind === 'fight' ? ` · HP ${Math.max(0, Math.round(state.hp))}/${maxHp(state)} · ${fmt(foodIn(state.pack))} food` : j?.kind === 'gather' ? ` · pack ${fmt(packCount(state))}/${packCapacity(state)}` : ''}${runwayHtml(true)}</div>${j ? '<span class="bar"><i data-step></i></span>' : ''}`;
}

/** Phones: every skill you've unlocked in a 3-wide grid, each with a bar to its next level. Tap one to open it. */
function renderSkillGrid(): string {
  const cell = (id: SkillId, name: string, lv: number, data: string) =>
    `<button class="sg-cell" data-act="skill:${id}"><span class="sg-name">${name}${ndot(hasNew((v) => v === skillView(id)))}</span><span class="sg-lv">${lv}</span><span class="bar"><i ${data}></i></span>${pct(id) ? `<span class="sg-pct">${pct(id)}${trainingFor(id as SkillId) ? ` · ${hrs(trainingFor(id as SkillId)!)}` : ''}</span>` : ''}</button>`;
  const skills = SKILLS.filter((s) => skillOpen(s.id)).map((s) => cell(s.id, s.name, level(state, s.id), `data-xp="${s.id}"`)).join('');
  const attr = (name: string, lv: number, data: string) =>
    `<button class="sg-cell" data-act="skillinfo:${name.toLowerCase()}"><span class="sg-name">${name}</span><span class="sg-lv">${lv}</span><span class="bar"><i ${data}></i></span><span class="sg-pct">${pct(name.toLowerCase())}${trainingFor(name.toLowerCase() as AttrId) ? ` · ${hrs(trainingFor(name.toLowerCase() as AttrId)!)}` : ''}</span></button>`;
  return `<div class="skill-grid">${skills}${attr('Strength', strengthLevel(state), 'data-str')}<button class="sg-cell" data-act="explorepage"><span class="sg-name">Agility</span><span class="sg-lv">${agilityLevel(state)}</span><span class="bar"><i data-agi></i></span><span class="sg-pct">${pct('agility')}${trainingFor('agility') ? ` · ${hrs(trainingFor('agility')!)}` : ''}</span></button>${attr('Leadership', leadershipLevel(state), 'data-lead')}</div>`;
}

/** Phones only: the skills you've discovered as a swipeable row of chips at the top of Work. */
function renderSkillChips(): string {
  return `<div class="skill-chips">${SKILLS.filter((s) => skillOpen(s.id)).map((s) =>
    `<button class="${!ui.explorePage && ui.skill === s.id && ui.actionsTab === 'work' ? 'on' : ''}" data-act="skill:${s.id}">${s.name}${ndot(hasNew((v) => v === skillView(s.id)))} <span>${level(state, s.id)}</span></button>`).join('')}<button class="${ui.explorePage ? 'on' : ''}" data-act="explorepage">Explore${ndot(hasNew((v) => v === 'explore'))} <span>${agilityLevel(state)}</span></button></div>`;
}

function renderActions(): string {
  const skillName = ui.explorePage ? 'Explore' : SKILLS.find((x) => x.id === ui.skill)!.name;
  const tabs: [string, string][] = [['work', skillName], ['build', 'Camp']];
  if (state.board.unlocked) {
    tabs.push(['town', `Town${state.board.list.some((c) => !deliverLock(state, c)) ? ' •' : ''}`]);
    tabs.push(['crew', `Crew${state.applicant ? ' •' : ''}`]);
  }
  tabs.push(['journal', 'Journal']);
  if (!tabs.some(([id]) => id === ui.actionsTab) && ui.actionsTab !== 'skills') ui.actionsTab = 'work';
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.actionsTab === id}" class="${ui.actionsTab === id ? 'on' : ''}" data-act="atab:${id}">${l}${id === 'work' ? '' : ndot(hasNew((v) => v === id))}</button>`).join('')}</div>`;
  const t = ui.actionsTab;
  const body = t === 'skills' ? renderSkillGrid() : t === 'build' ? renderConstruction() : t === 'town' ? renderCommissions() + renderTown() : t === 'crew' ? renderHirelings() : t === 'journal' ? renderJournal() : renderWork();
  return tabHtml + (t === 'work' ? renderSkillChips() : '') + body;
}

const BANK_TABS: SkillId[] = ['mining', 'woodcutting', 'fishing', 'farming', 'smithing', 'cooking', 'crafting', 'herblore', 'construction', 'attack'];
function renderBank(): string {
  // Raw items (capped pools) show even at 0, so you can see the cap; everything else only while you have some.
  const shown = (i: (typeof ITEMS)[ItemId]) => state.bank[i.id] !== undefined && (!!i.pool || have(state, i.id) >= 0.01);
  const held = BANK_TABS.filter((t) => Object.values(ITEMS).some((i) => i.tab === t && shown(i)));
  if (held.length && !held.includes(ui.bankTab)) ui.bankTab = held[0];
  const tabs = held.length > 1 ? `<div class="tabs">${held.map((t) => `<button class="${ui.bankTab === t ? 'on' : ''}" data-act="btab:${t}">${SKILLS.find((s) => s.id === t)!.name}</button>`).join('')}</div>` : '';
  const q = ui.search.trim().toLowerCase();
  const match = (i: (typeof ITEMS)[ItemId]) => shown(i) && (!q || i.name.toLowerCase().includes(q));
  const cell = (i: (typeof ITEMS)[ItemId]) => {
    const cap = itemCap(state, i.id);
    const n = have(state, i.id);
    return `<div class="item${cap !== null && n >= cap ? ' full' : ''}" title="${i.name}"><span class="ic">${ic(i.id)}</span><span class="nm">${i.name}</span>
        <span class="ct">${fmtItem(i.id, n)}${cap !== null ? `<small> / ${fmt(cap)}</small>` : ''}</span></div>`;
  };
  // Phones: everything at once, each skill's items under a small header line (the search box filters it).
  if (window.matchMedia('(max-width: 640px)').matches) {
    const groups = held.map((t) => {
      const its = Object.values(ITEMS).filter((i) => i.tab === t && match(i));
      return its.length ? `<div class="section-label">${SKILLS.find((x) => x.id === t)!.name}</div><div class="items">${its.map(cell).join('')}</div>` : '';
    }).join('');
    return groups || `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  }
  const items = Object.values(ITEMS).filter((i) => (q ? true : i.tab === ui.bankTab)).filter(match);
  const grid = items.length
    ? `<div class="items">${items.map(cell).join('')}</div>`
    : `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  return (q ? '' : tabs) + grid;
}

/** The heading a hireling job sits under in the Job dropdown. */
function jobGroup(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'chain' && j.chain === 'make' && j.item) { // a make job sits under the skill of what it makes
    const item = j.item;
    if (DISHES.some((d) => d.id === item)) return 'Cooking';
    const r = RECIPES.find((x) => (x.outputs[item] ?? 0) > 0);
    if (r) return SKILLS.find((x) => x.id === r.skill)!.name;
  }
  if (j.kind === 'chain' || j.kind === 'trade') return 'Duties';
  if (j.kind === 'gather') return SKILLS.find((x) => x.id === nodeById(j.node).skill)!.name;
  if (j.kind === 'farm') return 'Farming';
  if (j.kind === 'cook') return 'Cooking';
  if (j.kind === 'craft') return SKILLS.find((x) => x.id === recipeById(j.recipe).skill)!.name;
  return 'Other';
}

/** The icon for a hireling job: what it makes. */
function jobIcon(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return ic(nodeById(j.node).item);
  if (j.kind === 'craft') return ic(Object.keys(recipeById(j.recipe).outputs)[0] as ItemId);
  if (j.kind === 'cook') return ic(j.dish);
  if (j.kind === 'farm') return ic('potato');
  if (j.kind === 'chain') {
    if (j.chain === 'kitchen') return ic('shrimpHash');
    return ic(j.item ?? 'bronzeBar');
  }
  if (j.kind === 'trade') return gi('crown');
  return gi('hireling');
}

/** A short second line for a job in the picker. */
function jobNote(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') { const n = nodeById(j.node); return `${ITEMS[n.item].name} · tier ${n.rung}`; }
  if (j.kind === 'craft') { const r = recipeById(j.recipe); return `${SKILLS.find((x) => x.id === r.skill)!.name} ${r.level} · tier ${r.rung}`; }
  if (j.kind === 'cook') return 'Feeds the crew';
  if (j.kind === 'farm') return 'Plants and harvests your plots';
  if (j.kind === 'chain') return j.chain === 'make' ? 'Gathers and makes everything it needs' : CHAINS.find((c) => c.id === j.chain)!.desc;
  if (j.kind === 'trade') return 'Works a market stall each Morning';
  return '';
}

/** The job picker: a sheet with a tab per skill and a big row per job. It sits outside the panels, so a tick can't redraw it mid-tap. */
function renderPicker(): string {
  const p = ui.picker;
  const h = p && state.hirelings.find((x) => x.id === p.hireling);
  if (!p || !h) return '';
  const jobs = hirelingJobs(state);
  const current = jobId(queuedJob(h.job));
  const groups = new Map<string, typeof jobs>();
  for (const o of jobs) {
    const g = jobGroup(o.job);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(o);
  }
  const group = groups.has(p.group) ? p.group : [...groups.keys()][0] ?? '';
  const tabs = [...groups.keys()].map((g) =>
    `<button class="${g === group ? 'on' : ''}" data-act="pickgroup:${g}" aria-pressed="${g === group}">${g}${groups.get(g)!.some((o) => o.id === current) ? '<i class="dot" title="Current job"></i>' : ''}</button>`).join('');
  const rows = (groups.get(group) ?? []).map((o) =>
    `<button class="pick-row${o.id === current ? ' on' : ''}" data-act="pickjob:${h.id}:${o.id}"><span class="pic">${jobIcon(o.job)}</span><span class="txt"><b>${o.label.replace(/^Chain: /, '')}</b><small>${jobNote(o.job)}</small></span>${o.id === current ? '<span class="now">Current</span>' : ''}</button>`).join('');
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Job for ${h.name}">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>Job for ${h.name}</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-tabs">${tabs}</div>
      <div class="sheet-list">${rows || '<p class="empty">No jobs here yet.</p>'}</div>
      <div class="sheet-foot"><button data-act="pickjob:${h.id}:"${current === '' ? ' class="on"' : ''}>Set idle</button></div>
    </div>`;
}

function openPicker(id: number): void {
  const h = state.hirelings.find((x) => x.id === id);
  if (!h) return;
  const cur = hirelingJobs(state).find((o) => o.id === jobId(queuedJob(h.job)));
  ui.skillSheet = null;
  ui.picker = { hireling: id, group: cur ? jobGroup(cur.job) : '' };
  history.pushState({ picker: true }, ''); // so Android's Back closes the sheet, not the game
  document.body.classList.add('sheet-open');
}

function closePicker(fromBack = false): void {
  if (!ui.picker && !ui.skillSheet) return;
  ui.picker = null;
  ui.skillSheet = null;
  document.body.classList.remove('sheet-open');
  if (!fromBack && history.state?.picker) history.back();
}

window.addEventListener('popstate', () => { if (ui.picker || ui.skillSheet) { closePicker(true); render(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (ui.picker || ui.skillSheet)) { closePicker(); render(); } });

// 3. Log filter: everything, just events, or just the in-world hints.
const LOG_FILTERS = [['all', 'All'], ['events', 'Events'], ['hints', 'Hints']] as const;
function renderLog(): string {
  const f = ui.logFilter;
  const lines = state.log.filter((l) => f === 'all' || (f === 'hints' ? l.hint : !l.hint)).slice(0, 20);
  const tabs = `<div class="tabs log-tabs">${LOG_FILTERS.map(([id, label]) => `<button class="${f === id ? 'on' : ''}" data-act="logf:${id}">${label}</button>`).join('')}</div>`;
  return `<h2>Log</h2>${tabs}<ul class="log">${lines.map((l) => `<li${l.hint ? ' class="hint-line"' : ''}>${l.msg}${l.count ? ` <small>×${l.count}</small>` : ''}</li>`).join('') || '<li class="meta">Nothing yet.</li>'}</ul>`;
}

// ---------- Render loop ----------

const $ = (id: string) => document.getElementById(id)!;
$('bank').innerHTML = '<h2>Storehouse</h2><input class="search" type="search" placeholder="Search items" aria-label="Search items" id="bank-search"><div id="bank-body"></div>';
($('bank-search') as HTMLInputElement).addEventListener('input', (e) => { ui.search = (e.target as HTMLInputElement).value; render(); });

const cache: Record<string, string> = {};
function put(id: string, html: string): void {
  if (cache[id] === html) return;
  const el = $(id);
  // Don't redraw a panel while one of its dropdowns is open: the redraw would replace it, and the pick would be lost
  // (the Crew panel changes every frame while a hireling works). The change handler blurs the select, so it catches up.
  const open = document.activeElement;
  if (open instanceof HTMLSelectElement && el.contains(open)) return;
  cache[id] = html;
  el.innerHTML = html;
}

function render(): void {
  refreshNew();
  put('top-meta', renderTop());
  put('menu', ui.menuOpen ? `<div class="menu-pop" role="menu"><button data-act="export">Export save</button><button data-act="import">Import save</button>${pushSupported() ? `<button data-act="notify">${notifyOn() ? 'Turn off away alerts' : 'Alert me while away…'}</button>` : ''}<button data-act="reset" class="danger">Reset game…</button><p class="credits">Material icons by ${ICON_CREDITS.join(', ')} from <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, recoloured.</p></div>` : '');
  put('clock', renderClock());
  if (!banner && state.trials.includes('cobalt') && state.seenEnd !== 'cobalt') {
    banner = '<div class="banner"><div><h3>You\'ve reached the last tier in this version</h3><p>The High Pass is as far as this version goes; Mistmere and the Mithril age come later. Everything keeps running: keep levelling, fill commissions, pave roads, build up your crew and town. Mithril and beyond come in a later version.</p></div><button data-act="seenend">OK</button></div>';
  }
  put('banner', banner);
  put('skills', renderSkills());
  put('job', renderJob());
  put('actions', renderActions());
  put('bank-body', renderBank());
  put('log', renderLog());
  put('mnav', renderMobileNav());
  put('mtop', renderMobileTop());
  put('picker', renderPicker() || renderSkillSheet());
  document.body.dataset.mtab = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  // Continuous bars are set directly so the panels above only rebuild on real changes.
  document.querySelectorAll<HTMLElement>('[data-str]').forEach((el) => { el.style.width = `${levelProgress(state.strength) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-agi]').forEach((el) => { el.style.width = `${levelProgress(state.agility) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-lead]').forEach((el) => { el.style.width = `${levelProgress(state.leadership) * 100}%`; });
  for (const s of SKILLS) {
    document.querySelectorAll<HTMLElement>(`[data-xp="${s.id}"]`).forEach((el) => { el.style.width = `${levelProgress(state.xp[s.id]) * 100}%`; });
  }
  document.querySelectorAll<HTMLElement>('[data-bed-left]').forEach((el) => {
    const b = state.beds[Number(el.dataset.bedLeft)];
    const at = b ? bedReadyAt(b) : null;
    el.textContent = at === null ? '' : `ready in ${dur(Math.max(0, at - state.farmTime))}`;
  });
  const refreshLeft = document.querySelector<HTMLElement>('[data-refresh-left]');
  if (refreshLeft) refreshLeft.textContent = dur(secondsToRefresh(state.time));
  const hand = document.querySelector<HTMLElement>('[data-dayhand]');
  if (hand) hand.style.transform = `rotate(${(state.time % DAY_S) / DAY_S * 360}deg)`;
  const steps = document.querySelectorAll<HTMLElement>('[data-step]'); // the job panel, and the phone's job strip
  if (steps.length && state.job) {
    const d = stepDuration(state, state.job);
    steps.forEach((el) => { el.style.width = `${Math.min(100, (state.job!.t / d) * 100)}%`; });
    const lbl = document.querySelector<HTMLElement>('[data-step-label]');
    if (lbl) lbl.textContent = `${Math.max(0, d - state.job.t).toFixed(1)} s left`;
  }
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, OFFLINE_LIMIT_S);
  last = now;
  advance(state, dt);
  state.lastTick = Date.now();
  render();
  requestAnimationFrame(frame);
}

// Background tabs pause requestAnimationFrame, so catch up when the tab comes back.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveLocal(state); scheduleAway(forecast(state, Date.now())); return; }
  scheduleAway([]); // back in the game: cancel the away notifications
  offlineCatchUp();
  last = performance.now();
});
setInterval(() => saveLocal(state), 10_000);
window.addEventListener('beforeunload', () => saveLocal(state));

// ---------- Input ----------

function act(a: string): void {
  const [cmd, x, y] = a.split(':');
  let err: string | null = null;
  const viewBefore = viewOf();
  switch (cmd) {
    case 'gather': setJob(state, { kind: 'gather', node: x, phase: 'out', t: 0 }); break;
    case 'craft': setJob(state, { kind: 'craft', recipe: x, t: 0 }); break;
    case 'farm': setJob(state, { kind: 'farm', t: 0 }); break;
    case 'cook': setJob(state, { kind: 'cook', dish: x as ItemId, t: 0 }); break;
    case 'bed': err = buyBed(state); break;
    case 'fishtool': err = craftFishTool(state, x as FishToolId); break;
    case 'ring': err = craftRing(state, x as RingId); break;
    case 'ringup': err = upgradeRing(state, x as RingId); break;
    case 'wear': wearRing(state, x as RingId); break;
    case 'workshop': err = upgradeWorkshop(state, x as WorkshopTrack); break;
    case 'altarup': err = upgradeAltar(state); break;
    case 'strap': err = addStrap(state); break;
    case 'study': err = doResearch(state, x); break;
    case 'heir': err = buyHeirloom(state, x); break;
    case 'keepbook': err = keepBook(state, x); break;
    case 'strongroom': err = buildStrongroom(state); break;
    case 'retire': {
      const p = retirePoints(state).total;
      if (!retireLock(state) && confirm(`Retire and start a new run? You keep ${p} new Legacy, your diaries, secrets, achievements and masteries. Everything else starts over.`)) {
        state = retire(state);
        banner = '';
        saveLocal(state);
      }
      break;
    }
    case 'dropmode': state.dropMode = !state.dropMode; break;
    case 'road': err = buildRoad(state); break;
    case 'scale': ui.enchScale = !ui.enchScale; break;
    case 'bonemeal': state.useBonemeal = !state.useBonemeal; break;
    case 'fight': setJob(state, fightJob(Number(x))); break;
    case 'seenend': state.seenEnd = 'cobalt'; banner = ''; break;
    case 'cart': err = buildCart(state); break;
    case 'cartme': err = assignCart(state, 'you', x === 'give'); break;
    case 'cartfor': err = assignCart(state, Number(x), y === 'give'); break;
    case 'pick': openPicker(Number(x)); break;
    case 'skillinfo': openSkillSheet(x as SkillId | AttrId); break;
    case 'pickgroup':
      if (ui.picker) { ui.picker.group = a.slice('pickgroup:'.length); document.querySelector('.sheet-list')?.scrollTo({ top: 0 }); }
      break;
    case 'pickclose': closePicker(); break;
    case 'pickjob': { // pickjob:<hireling>:<job id>, and job ids have colons of their own
      const rest = a.slice('pickjob:'.length);
      const cut = rest.indexOf(':');
      err = assign(state, Number(rest.slice(0, cut)), rest.slice(cut + 1));
      closePicker();
      break;
    }
    case 'enchant': setJob(state, { kind: 'enchant', target: ui.enchTarget, pool: ui.enchPool, tier: ui.enchTier, t: 0, scale: ui.enchScale && found(state, 'lurkerScale') }); break;
    case 'deliver': err = deliver(state, Number(x)); break;
    case 'inn': err = upgradeInn(state); break;
    case 'hire': err = hire(state); break;
    case 'reroll': err = reroll(state, Number(x)); break;
    case 'project': err = buildProject(state, x as ProjectId); break;
    case 'outpost': err = buildOutpost(state, Number(x)); break;
    case 'outpostup': err = upgradeOutpost(state, Number(x)); break;
    case 'obuild': err = upgradeBuilding(state, Number(x)); break;
    case 'trophy': err = displayTrophy(state, x); break;
    case 'turnaway': turnAway(state, Math.floor(state.time / 600)); break;
    case 'paynow': err = payNow(state, Number(x)); break;
    case 'bench': err = upgradeWorkbench(state, x as WorkbenchSkill); break;
    case 'stop': setJob(state, null); break;
    case 'home': headHome(state); break;
    case 'build': err = build(state, x as BuildingId); break;
    case 'tool': err = craftTool(state, x as ToolSlot, Number(y)); break;
    case 'upg': err = upgradeTool(state, x as ToolSlot); break;
    case 'pack': err = craftPack(state, x); break;
    case 'store': err = upgradeStorehouse(state, x as PoolId); break;
    case 'atab': ui.actionsTab = x; ui.mobileStore = false; break;
    case 'explorepage': ui.explorePage = true; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'explore': setJob(state, { kind: 'explore', area: Number(x), t: 0 }); break;
    case 'skill': ui.explorePage = false; ui.skill = x as SkillId; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'mtab':
      // Phones: the bottom bar. Store shows the Storehouse; More is the Journal plus the log.
      ui.mobileStore = x === 'store';
      if (x !== 'store') ui.actionsTab = x === 'more' ? 'journal' : x;
      window.scrollTo({ top: 0 });
      break;
    case 'sect': ui.open[x] = y !== '1'; break; // y is whether it was open
    case 'btab': ui.bankTab = x as SkillId; break;
    case 'dismiss': banner = ''; break;
    case 'unsell': toggleSell(state, x as ItemId); break;
    case 'reload': saveLocal(state); location.reload(); return;
    case 'menu': ui.menuOpen = !ui.menuOpen; break;
    case 'logf': ui.logFilter = x as typeof ui.logFilter; break;
    case 'export': ui.menuOpen = false; exportSave(); break;
    case 'import': ui.menuOpen = false; importSave(); break;
    case 'notify':
      ui.menuOpen = false;
      if (notifyOn()) disableNotify().then(() => { log(state, 'Away alerts are off.', Date.now()); render(); });
      else enableNotify().then((e) => {
        log(state, e ?? 'Away alerts are on. When you leave the game, your phone will tell you when the Storehouse fills, someone stops working, or time away stops counting.', Date.now());
        render();
      });
      break;
    case 'reset':
      ui.menuOpen = false;
      if (confirm('Start over? This deletes your save in this browser and cannot be undone.')) {
        clearLocal(); state = newGame(); banner = '';
      }
      break;
  }
  if (err) log(state, err, Date.now());
  if (viewOf() !== viewBefore) markSeen(viewBefore);
  saveLocal(state);
  render();
}

function exportSave(): void {
  const code = btoa(unescape(encodeURIComponent(serialize(state))));
  navigator.clipboard?.writeText(code).then(
    () => { banner = '<div class="banner"><div><h3>Save copied</h3><p>Your save code is on the clipboard. Paste it into Import save to restore it.</p></div><button data-act="dismiss">OK</button></div>'; render(); },
    () => prompt('Copy your save code:', code),
  ) ?? prompt('Copy your save code:', code);
}

function importSave(): void {
  const code = prompt('Paste a save code:');
  if (!code) return;
  let next: GameState | null = null;
  try { next = deserialize(decodeURIComponent(escape(atob(code.trim())))); } catch { next = null; }
  if (!next) { alert('That is not a valid Stonewright save.'); return; }
  state = next;
  offlineCatchUp();
}

// Act on pointerdown so a re-render between press and release can't eat the click.
let pointerAt = 0;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (ui.menuOpen && !(e.target as HTMLElement).closest('.top-actions')) { ui.menuOpen = false; render(); }
  // Mouse clicks act on press, so a button that re-renders under the cursor still registers. Touch and pen wait
  // for the click event below, which the browser only fires for a tap, not a scroll or a drag.
  if (e.pointerType !== 'mouse') return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!b || b.disabled) return;
  pointerAt = performance.now();
  e.preventDefault();
  act(b.dataset.act!);
});
document.addEventListener('change', (e) => {
  // Let go of the dropdown so its panel can redraw (see put).
  if (e.target instanceof HTMLSelectElement) e.target.blur();
  const styleSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-style]');
  if (styleSel) { state.style = styleSel.value as Style; saveLocal(state); render(); return; }
  const altarSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-altar]');
  if (altarSel) {
    setAltar(state, altarSel.value === '' ? null : altarSel.value as EnchantTarget);
    saveLocal(state); render(); return;
  }
  const enchSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-ench]');
  if (enchSel) {
    if (enchSel.dataset.ench === 'target') ui.enchTarget = enchSel.value as EnchantTarget;
    if (enchSel.dataset.ench === 'pool') ui.enchPool = enchSel.value as PoolId;
    if (enchSel.dataset.ench === 'tier') ui.enchTier = Number(enchSel.value);
    render(); return;
  }
  const buffSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-buff]');
  if (buffSel) {
    const err = setBuff(state, buffSel.dataset.buff as BuffId, buffSel.value === '' ? null : Number(buffSel.value));
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const plotsSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-plots]');
  if (plotsSel) {
    const err = setPlots(state, Number(plotsSel.dataset.plots), Number(plotsSel.value));
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const targetSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-chain-target]');
  if (targetSel) {
    const h = state.hirelings.find((x) => x.id === Number(targetSel.dataset.chainTarget));
    if (h) h.chainTarget = Number(targetSel.value);
    saveLocal(state); render(); return;
  }
  const bedSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-bed-crop]');
  if (bedSel) {
    const err = setBedCrop(state, Number(bedSel.dataset.bedCrop), bedSel.value as ItemId);
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const add = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-selladd]');
  if (add) { if (add.value) toggleSell(state, add.value as ItemId); saveLocal(state); render(); return; }
});
document.addEventListener('click', (e) => {
  if (performance.now() - pointerAt < 800) return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (b && !b.disabled) act(b.dataset.act!); // taps on a phone, and keyboard activation
});

document.getElementById('ver')!.textContent = `v${__APP_VERSION__}`;
installIconSprite();
render();
requestAnimationFrame(frame);

// Installable web app: the service worker (built by vite.config.ts) keeps a copy for playing offline.
// When a new version arrives it takes over at once; the banner offers a reload to start using it.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const sw = navigator.serviceWorker;
  const hadOne = !!sw.controller;
  const reg = sw.register('./sw.js').catch(() => null); // without it there's no offline play, nothing worse
  loadPush().catch(() => { /* no alerts this visit */ });
  // The browser only looks for a new version on a page load, and a phone app comes back from the background
  // without one. So look again whenever the game comes back, and every half hour while it's open.
  const check = () => { reg.then((r) => r?.update()).catch(() => { /* offline */ }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 30 * 60 * 1000);
  // A new version took over. Offer a reload only if this page is older than it: after a manual refresh the
  // page is already new, and the banner would just ask for a second reload.
  sw.addEventListener('message', (e) => {
    if (e.data?.type !== 'version' || e.data.version === __APP_VERSION__) return;
    banner = '<div class="banner"><div><h3>A new version is ready</h3><p>Reload to start using it. Your progress is saved.</p></div><button data-act="reload" class="primary">Reload</button><button data-act="dismiss">Later</button></div>';
    render();
  });
  sw.addEventListener('controllerchange', () => {
    if (!hadOne) return; // the first install, not an update
    sw.controller?.postMessage('version');
  });
}
