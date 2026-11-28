import './style.css';
import {
  HANDCART, BED_YIELD, ENCHANT_TARGETS, EnchantTarget, BUFFS, BUFF_TIERS, BuffId, RINGS, RingId, WORKSHOP_MAX, WORKSHOP_TRACKS, WorkshopTrack, ringUpgradeCost, workshopCost, BUILDINGS, BuildingId, CROPS, Cost, DISHES, FISH_TOOLS, FishToolId, GEAR_PIECES, bedCost, maxBeds, INN_MAX_SLOT_LEVELS, ITEMS, PROJECTS, ProjectId, TROPHY_CROWNS, innCost, ItemId, METALS, NODES, PACKS, PoolId, RECIPES, RecipeDef, SKILLS, SkillId,
  TOOL_NAMES, TOOL_TIERS, ToolSlot, WORKBENCH_SKILLS, WorkbenchSkill, storehouseCost, workbenchCost,
} from '../core/data';
import {
  UNDER_TIER_PENALTY, agilityLevel, assignCart, buildCart, cartLock, freeCarts, hirelingHasCart, nextCartHolder, youHaveCart, shortcutChance, enchantBonus, enchantLock, magicTier, rawOfTier, buffDrain, craftRing, ringLock, ringUpgradeLock, setBuff, upgradeRing, upgradeWorkshop, wearRing, workshopLock, bedLock, bedReadyAt, buyBed, cookLock, cookShort, cookTime, craftFishTool, cropById, fishToolLock, setBedCrop,
  build, buildingLock, canAfford, craftPack, craftTool, gatherTime, gatherYield, have,
  headHome, itemCap, level, log, withArticle, leadershipLevel, hirelingRate, hirelingRateFor, HIRELING_CARRY, nodeById, nodeLock, packCapacity, packCount, packLock, recipeById, recipeLock,
  recipeShort, recipeTime, setJob, trialProgress, stepDuration, tiersShort, toolCraftCost, toolCraftLock, toolUpgradeInfo,
  upgradeStorehouse, upgradeTool, upgradeWorkbench, workbenchLock,
} from '../core/engine';
import {
  OFFLINE_LIMIT_S, burnChance, foodPerFish, growthHours, healFor, levelCost, haulEfficiency, levelProgress, storageCap, toolPower, tripTime, workbenchSpeed, xpPerAction,
} from '../core/formulas';
import {
  DAY_S, Phase, TAPROOM_PER_LEVEL, traderBudget, traderShare, advance, boardSlots, taproomIncome, toggleSell, buildProject, displayTrophy,
  projectLock, reroll, rerollCost, trophyLock, calendar, catchUp, deliver, deliverLock, innLock, offlineLimit, secondsToRefresh,
  upgradeInn,
} from '../core/town';
import {
  ACHIEVEMENTS, SLOTS, assign, dailyWage, hire, hireLock, hirelingJobs, jobId, payNow, slotGates, turnAway,
} from '../core/hirelings';
import { GameState, clearLocal, deserialize, loadLocal, newGame, saveLocal, serialize } from '../core/state';

// ---------- State and boot ----------

let state: GameState = loadLocal() ?? newGame();
const POOL_NAMES: Record<PoolId, string> = { ore: 'Ore and stone', timber: 'Timber', fish: 'Fish', farm: 'Crops and herbs' };
const ui = { enchTarget: 'tool:pickaxe' as EnchantTarget, enchPool: 'ore' as PoolId, enchTier: 1, actionsTab: 'gather', bankTab: 'mining' as SkillId, search: '' };
let banner = '';

function offlineCatchUp(now = Date.now()): void {
  const before = { crowns: state.crowns, lost: state.lostToCap, bank: { ...state.bank }, lv: Object.fromEntries(SKILLS.map((s) => [s.id, level(state, s.id)])) };
  const awayS = (now - state.lastTick) / 1000;
  const sim = catchUp(state, now);
  if (sim < 60) return;
  const gains = (Object.keys(ITEMS) as ItemId[])
    .map((k) => [k, have(state, k) - (before.bank[k] ?? 0)] as const)
    .filter(([, d]) => Math.abs(d) >= 1)
    .map(([k, d]) => `${d > 0 ? '+' : ''}${fmt(d)} ${ITEMS[k].name}`);
  const lvls = SKILLS.filter((s) => level(state, s.id) > before.lv[s.id]).map((s) => `${s.name} ${level(state, s.id)}`);
  const capped = awayS > offlineLimit(state) ? ` (away ${dur(awayS)}, the offline limit is ${dur(offlineLimit(state))})` : '';
  const lost = state.lostToCap - before.lost;
  const body = [
    ...lvls.map((l) => `Reached ${l}.`),
    gains.length ? gains.join(', ') + '.' : 'Nothing changed.',
    lost >= 1 ? `${fmt(lost)} items didn't fit in the storehouse.` : '',
    Math.abs(state.crowns - before.crowns) >= 1
      ? `Crowns ${state.crowns >= before.crowns ? '+' : ''}${fmt(state.crowns - before.crowns)} (taproom, traders and wages).` : '',
    state.board.unlocked ? 'The commission board has new orders.' : '',
  ].join(' ');
  banner = `<div class="banner"><div><h3>While you were away: ${dur(sim)}${capped}</h3><p>${body}</p></div><button data-act="dismiss">OK</button></div>`;
}
offlineCatchUp();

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

function costHtml(c: Cost): string {
  return (Object.entries(c) as [ItemId, number][])
    .map(([k, v]) => `<span class="${have(state, k) + 1e-9 < v ? 'short' : ''}">${fmt(v, isBar(k) ? 2 : 0)} ${ITEMS[k].name}</span>`)
    .join(', ');
}
const btn = (act: string, label: string, opts: { disabled?: boolean; primary?: boolean } = {}) =>
  `<button data-act="${act}"${opts.disabled ? ' disabled' : ''}${opts.primary ? ' class="primary"' : ''}>${label}</button>`;

// ---------- Panels ----------

function renderTop(): string {
  const total = SKILLS.reduce((a, s) => a + level(state, s.id), 0);
  const crowns = state.board.unlocked ? ` · <span class="crowns">👑 ${fmt(state.crowns)} crowns</span>` : '';
  const ring = state.ringOn ? ` · 💍 ${RINGS.find((r) => r.id === state.ringOn)!.name}${state.rings[state.ringOn]?.plus ? ` +${state.rings[state.ringOn]!.plus}` : ''}` : '';
  const on = (Object.keys(state.buffs) as BuffId[]);
  const buffs = on.length ? ` · 🧪 ${on.map((b) => `${BUFFS.find((x) => x.id === b)!.name} ${'I II III IV V'.split(' ')[state.buffs[b]!]}`).join(', ')} (${fmt(have(state, 'doses'))} doses)` : '';
  const carrier = youHaveCart(state) ? HANDCART.name : PACKS.find((p) => p.id === state.packId)!.name;
  return `Total level ${total} · Carry ${packCapacity(state)} (${carrier})${crowns}${ring}${buffs}`;
}

function renderSkills(): string {
  const rows = SKILLS.map((s) => {
    const lv = level(state, s.id);
    return `<div class="skill${s.enabled ? '' : ' off'}" title="${s.enabled ? fmt(state.xp[s.id]) + ' XP' : 'Coming in a later version'}">
      <span>${s.name}</span><span class="lv">${s.enabled ? lv : '—'}</span>
      <div class="bar"><i data-xp="${s.id}"></i></div></div>`;
  }).join('');
  const lead = `<div class="skill attr" title="${fmt(state.leadership)} XP"><span>Leadership</span><span class="lv">${leadershipLevel(state)}</span>
    <div class="bar"><i data-lead></i></div></div>`;
  const agi = `<div class="skill attr" title="${fmt(state.agility)} XP · ${(shortcutChance(state) * 100).toFixed(1)}% shortcut chance per trip leg"><span>Agility</span><span class="lv">${agilityLevel(state)}</span>
    <div class="bar"><i data-agi></i></div></div>`;
  return `<h2>Skills</h2><div class="list">${rows}</div><div class="section-label">Attributes</div>${lead}${agi}`;
}

function jobTitle(): { title: string; phase: string } {
  const j = state.job;
  if (!j) return { title: 'Idle', phase: 'Pick something to do below.' };
  if (j.kind === 'gather') {
    const n = nodeById(j.node);
    const verb = n.skill === 'mining' ? 'Mining' : n.skill === 'fishing' ? 'Fishing' : 'Chopping';
    const then = j.phase === 'back' && j.then !== undefined
      ? j.then === null ? ', then stopping' : ', then switching jobs' : '';
    const sc = j.short ? ' · shortcut!' : '';
    const phase = j.phase === 'out' ? `Walking out to area ${n.rung}${sc}` : j.phase === 'gather' ? 'Gathering into your pack' : `Walking back to the storehouse${then}${sc}`;
    return { title: `${verb}: ${n.name}`, phase };
  }
  if (j.kind === 'trade') return { title: 'Trading', phase: 'At the market stall' };
  if (j.kind === 'farm') {
    const what = j.task === 'harvest' && j.bed !== undefined ? `Harvesting ${ITEMS[state.beds[j.bed].crop].name.toLowerCase()} (bed ${j.bed + 1})`
      : j.task === 'plant' && j.bed !== undefined ? `Planting ${ITEMS[state.beds[j.bed].crop].name.toLowerCase()} (bed ${j.bed + 1})` : 'Looking over the beds';
    return { title: 'Tending the farm', phase: what };
  }
  if (j.kind === 'cook') return { title: `Cooking ${ITEMS[j.dish].name}`, phase: 'At the Kitchen' };
  if (j.kind === 'chain') return { title: 'Chain', phase: '' };
  if (j.kind === 'enchant') return { title: `Enchanting: ${ENCHANT_TARGETS.find((t) => t.id === j.target)!.name}`, phase: `At the Sanctum · tier ${j.tier} ${POOL_NAMES[j.pool].toLowerCase()}` };
  const r = recipeById(j.recipe);
  return { title: r.name, phase: `At the ${BUILDINGS.find((b) => b.id === r.station)!.name}` };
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
      const eff = haulEfficiency(cap, n.rung, gatherTime(state, n) / gatherYield(state, n));
      body += `<div><div class="job-row-label"><span>Pack</span><span>${fmt(packCount(state))} / ${cap}</span></div>
        <div class="bar big pack"><i style="width:${Math.min(100, (packCount(state) / cap) * 100)}%"></i></div></div>
        <div class="job-row-label"><span>Hauling efficiency here</span><span>${Math.round(eff * 100)}% · trip ${dur(tripTime(n.rung))}</span></div>`;
    }
    body += '</div><div class="job-btns">';
    if (j.kind === 'gather' && j.phase !== 'back') body += btn('home', 'Head home and deposit');
    body += btn('stop', 'Stop') + '</div>';
  }
  return `<h2>Current job</h2><div class="job-head"><span class="job-title${j ? '' : ' idle'}">${title}</span><span class="job-phase">${phase}</span></div>${body}`;
}

function isActive(kind: string, id: string): boolean {
  const j = state.job;
  if (!j) return false;
  if (j.kind === 'gather' && kind === 'gather') return j.node === id && j.then === undefined;
  if (j.kind === 'craft' && kind === 'craft') return j.recipe === id;
  if (j.kind === 'cook' && kind === 'cook') return j.dish === id;
  if (j.kind === 'farm' && kind === 'farm') return true;
  return false;
}

function renderGather(): string {
  const group = (skill: 'mining' | 'woodcutting' | 'fishing', label: string) =>
    `<div class="section-label">${label}</div>` +
    NODES.filter((n) => n.skill === skill).map((n) => {
      const lock = nodeLock(state, n);
      const active = isActive('gather', n.id);
      const t = gatherTime(state, n);
      const slow = !lock && tiersShort(state, n) === 1
        ? `<div class="warn">×${UNDER_TIER_PENALTY} slower: your ${TOOL_NAMES[n.tool as ToolSlot].toLowerCase()} is one tier low. ${withArticle(TOOL_TIERS[n.rung])[0].toUpperCase()}${withArticle(TOOL_TIERS[n.rung]).slice(1)} one gathers at full speed.</div>`
        : '';
      const meta = `Lv ${n.level} · area ${n.rung} · ${t.toFixed(1)} s each · ${xpPerAction(n.rung).toFixed(1)} XP · yield ×${gatherYield(state, n).toFixed(3)}`;
      return `<div class="row${active ? ' active' : ''}"><div><div class="name">${ITEMS[n.item].icon} ${n.name}</div>
        <div class="meta">${meta}</div>${lock ? `<div class="lock">${lock}</div>` : slow}</div>
        ${active ? '<span class="meta">Working</span>' : btn(`gather:${n.id}`, 'Gather', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  return `<div class="rows">${group('mining', 'Mining')}${group('woodcutting', 'Woodcutting')}${group('fishing', 'Fishing')}</div>`;
}

function renderFarming(): string {
  if (!state.buildings.plot) {
    const lock = buildingLock(state, 'plot');
    return `<div class="rows"><p class="hint">Build the Plot (Construction tab) to start Farming${lock ? `: ${lock.toLowerCase()}` : ''}. It comes with 3 beds.</p></div>`;
  }
  const fl = level(state, 'farming');
  const beds = state.beds.map((b, i) => {
    const crop = cropById(b.crop);
    const opts = CROPS.map((c) => `<option value="${c.id}"${c.id === b.crop ? ' selected' : ''}${fl < c.level ? ' disabled' : ''}>${c.name}${fl < c.level ? ` (Farming ${c.level})` : ''}</option>`).join('');
    const ready = bedReadyAt(b);
    const status = b.plantedAt === null ? '<span class="meta">Empty</span>'
      : state.farmTime >= ready! ? `<span class="good">Ready: ${b.left} to harvest</span>`
        : `<span class="meta">Growing · <span data-bed-left="${i}"></span></span>`;
    return `<div class="row"><div><div class="name">${ITEMS[crop.id].icon} Bed ${i + 1}</div><div>${status}</div>
      <label class="assign">Crop <select data-bed-crop="${i}" aria-label="Crop for bed ${i + 1}">${opts}</select></label></div></div>`;
  }).join('');
  const bl = bedLock(state);
  const bc = bedCost(state.beds.length);
  const tending = isActive('farm', '');
  const cropInfo = CROPS.map((c) => `${c.name} ${growthHours(c.rung).toFixed(1)} h`).join(' · ');
  return `<div class="rows"><p class="hint">Crops grow in real time, even while you're away. Each bed gives ${BED_YIELD}. Planting gives 12 actions of XP and each harvested item 5. Grow times: ${cropInfo}.</p>
    <div class="job-btns">${tending ? '<span class="meta">Tending the farm</span>' : btn('farm', 'Tend the farm', { primary: true })}</div>
    <div class="section-label">Beds (${state.beds.length} of ${maxBeds(fl)})</div>${beds}
    <div class="row"><div><div class="name">Dig a new bed</div><div class="cost">${bl === 'All 12 beds built' ? '' : costHtml(bc)}</div>${bl ? `<div class="lock">${bl}</div>` : ''}</div>
      ${btn('bed', 'Dig', { disabled: !!bl || !canAfford(state, bc) })}</div>
    <div class="section-label">At the Plot</div>${RECIPES.filter((r) => r.skill === 'farming').map(recipeRow).join('')}</div>`;
}

function renderCooking(): string {
  if (!state.buildings.kitchen) {
    const lock = buildingLock(state, 'kitchen');
    return `<div class="rows"><p class="hint">Build the Kitchen (Construction tab) to start Cooking${lock ? `: ${lock.toLowerCase()}` : ''}.</p></div>`;
  }
  const cl = level(state, 'cooking');
  const rows = DISHES.map((d) => {
    const lock = cookLock(state, d);
    const short = lock ? null : cookShort(state, d);
    const active = isActive('cook', d.id);
    const fish = nodeById(d.fish === 'shrimp' ? 'shrimp' : 'salmon');
    const crop = cropById(d.crop);
    const burn = burnChance(cl, d.level);
    const serving = 1 / foodPerFish(fish.rung);
    const meta = `Lv ${d.level} · ${+serving.toFixed(2)} ${ITEMS[d.fish].name} + 1 ${ITEMS[d.crop].name} + a log · ${cookTime(state, d).toFixed(1)} s · ${(levelCost(d.level) / 80).toFixed(1)} XP · burns ${Math.round(burn * 100)}% · heals ${healFor(fish.rung, crop.rung).toFixed(1)}`;
    return `<div class="row${active ? ' active' : ''}"><div><div class="name">${ITEMS[d.id].icon} ${ITEMS[d.id].name} <small class="meta">(you have ${fmt(have(state, d.id))})</small></div>
      <div class="meta">${meta}</div>${lock ? `<div class="lock">${lock}</div>` : short ? `<div class="lock">${short}</div>` : ''}</div>
      ${active ? '<span class="meta">Working</span>' : btn(`cook:${d.id}`, 'Cook', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
  }).join('');
  return `<div class="rows"><p class="hint">A dish is a fish serving plus a crop, cooked over a log (Hardwood lasts 2 cooks, Softwood 1). A burnt dish gives 10% XP and is lost. Hirelings eat your best dish (one lasts 2 days) and work faster for it: +4 points, +2 per dish tier above the first, +2 more for variety. Fed hirelings also earn 50% more Leadership XP. Dish commissions pay a 1.6× premium. Without food hirelings eat at the Inn and cost 1.5×.</p>${rows}</div>`;
}

const amounts = (c: Cost) => (Object.entries(c) as [ItemId, number][])
  .map(([k, v]) => `${v < 1 && Number.isInteger(1 / v) ? `1/${1 / v}` : Number.isInteger(v) ? fmt(v) : String(+v.toFixed(2))} ${ITEMS[k].name}`).join(' + ');

function recipeRow(r: RecipeDef): string {
  const lock = recipeLock(state, r);
  const short = lock ? null : recipeShort(state, r);
  const active = isActive('craft', r.id);
  const xp = xpPerAction(r.rung) * (r.xpMult ?? 1);
  return `<div class="row${active ? ' active' : ''}"><div><div class="name">${ITEMS[Object.keys(r.outputs)[0] as ItemId].icon} ${r.name}</div>
    <div class="meta">Lv ${r.level} · ${amounts(r.inputs)} → ${amounts(r.outputs)} · ${recipeTime(state, r).toFixed(1)} s · ${xp.toFixed(1)} XP</div>
    ${r.note ? `<div class="meta">${r.note}</div>` : ''}${lock ? `<div class="lock">${lock}</div>` : short ? `<div class="lock">${short}</div>` : ''}</div>
    ${active ? '<span class="meta">Working</span>' : btn(`craft:${r.id}`, 'Start', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
}

function renderSmithing(): string {
  const at = (station: BuildingId, label: string) =>
    `<div class="section-label">${label}</div>` +
    RECIPES.filter((r) => r.skill === 'smithing' && r.station === station && r.group !== 'gear').map(recipeRow).join('');
  const gear = METALS.map((m) => {
    const done = state.trials.includes(m.id);
    const n = trialProgress(state, m.id);
    const next = METALS[METALS.indexOf(m) + 1];
    const trial = done
      ? `<div class="trial done">${m.name} trial complete${next ? `: ${next.name} unlocked` : ''}.</div>`
      : `<div class="trial">${m.name} trial: ${n} of ${GEAR_PIECES.length} pieces forged.${next ? ` The full set unlocks ${next.name}.` : ''}</div>`;
    return `<div class="section-label">${m.name} gear</div>${trial}` +
      RECIPES.filter((r) => r.group === 'gear' && r.id.startsWith(`gear-${m.id}-`)).map(recipeRow).join('');
  }).join('');
  return `<div class="rows">${at('furnace', 'Furnace')}${at('anvil', 'Anvil')}
    <p class="hint">Gear trains Smithing at one action's XP per bar. Combat comes later.</p>${gear}</div>`;
}

function renderTools(): string {
  const slots: ToolSlot[] = ['pickaxe', 'axe'];
  const rows = slots.map((slot) => {
    const t = state.tools[slot];
    const name = `${TOOL_TIERS[t.tier]} ${TOOL_NAMES[slot].toLowerCase()}${t.plus ? ` +${t.plus}` : ''}`;
    const up = toolUpgradeInfo(state, slot);
    let h = `<div class="row"><div><div class="name">${slot === 'pickaxe' ? '⛏️' : '🪓'} ${name}</div>
      <div class="meta">Power ×${toolPower(t.tier, t.plus).toFixed(3)}${up.lock ? '' : ` · next +1: <span class="cost">${costHtml(up.cost)}</span>`}</div>
      ${up.lock && t.tier > 0 ? `<div class="lock">${up.lock}</div>` : ''}</div>
      ${t.tier > 0 ? btn(`upg:${slot}`, `Upgrade to +${t.plus + 1}`, { disabled: !!up.lock || !canAfford(state, up.cost) }) : ''}</div>`;
    const next = t.tier + 1;
    if (next <= METALS.length) {
      const lock = toolCraftLock(state, slot, next);
      const cost = toolCraftCost(next);
      h += `<div class="row"><div><div class="name">Forge a ${TOOL_TIERS[next]} ${TOOL_NAMES[slot].toLowerCase()}</div>
        <div class="meta">Power ×${toolPower(next, 0).toFixed(3)} · <span class="cost">${costHtml(cost)}</span>
        ${slot === 'pickaxe' ? ` · full speed in area ${next}` : ''}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
        ${btn(`tool:${slot}:${next}`, 'Forge', { disabled: !!lock || !canAfford(state, cost), primary: !lock && canAfford(state, cost) })}</div>`;
    }
    return h;
  }).join('');
  const packs = PACKS.filter((p) => p.cost).map((p) => {
    const lock = packLock(state, p.id);
    if (lock === 'Owned') return '';
    return `<div class="row"><div><div class="name">🎒 ${p.name} (carry ${p.carry})</div>
      <div class="meta"><span class="cost">${costHtml(p.cost!)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`pack:${p.id}`, 'Make', { disabled: !!lock || !canAfford(state, p.cost!), primary: !lock && canAfford(state, p.cost!) })}</div>`;
  }).join('');
  const fishTools = FISH_TOOLS.map((t) => {
    const lock = fishToolLock(state, t.id);
    if (lock === 'Owned') return `<div class="row done"><div><div class="name">🎣 ${t.name}</div><div class="meta">On your tool belt.</div></div></div>`;
    const ok = !lock && canAfford(state, t.cost);
    return `<div class="row"><div><div class="name">🎣 ${t.name}</div><div class="cost">${costHtml(t.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`fishtool:${t.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  return `<div class="rows"><div class="section-label">Tools</div>${rows}<div class="section-label">Fishing tool belt</div>${fishTools}${packs ? `<div class="section-label">Packs</div>${packs}` : ''}</div>`;
}

function renderConstruction(): string {
  const saw = RECIPES.filter((r) => r.skill === 'construction').map(recipeRow).join('');
  const b = BUILDINGS.map((x) => {
    const lock = buildingLock(state, x.id);
    if (lock === 'Built') return `<div class="row"><div><div class="name">${x.name}</div><div class="meta">${x.desc}</div></div><span class="meta">Built</span></div>`;
    const ok = !lock && canAfford(state, x.cost);
    return `<div class="row"><div><div class="name">${x.name}</div><div class="meta">${x.desc}</div>
      <div class="cost">${costHtml(x.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`build:${x.id}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  const benches = WORKBENCH_SKILLS.map((k) => {
    const n = state.workbench[k];
    const cost = workbenchCost(n);
    const lock = workbenchLock(state, k);
    const name = SKILLS.find((x) => x.id === k)!.name;
    return `<div class="row"><div><div class="name">${name} workbench · level ${n}</div>
      <div class="meta">${name} speed +${((workbenchSpeed(n) - 1) * 100).toFixed(1)}% → +${((workbenchSpeed(n + 1) - 1) * 100).toFixed(1)}%</div>
      <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`bench:${k}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  }).join('');
  const pools: [PoolId, string][] = [['ore', 'Ore storehouse'], ['timber', 'Timber storehouse'], ['fish', 'Fish storehouse'], ['farm', 'Crop storehouse']];
  const st = pools.map(([p, name]) => {
    const n = state.storehouse[p];
    const cost = storehouseCost(p, n);
    return `<div class="row"><div><div class="name">${name} · level ${n}</div>
      <div class="meta">Cap per item ${fmt(storageCap(n))} → ${fmt(storageCap(n + 1))}</div><div class="cost">${costHtml(cost)}</div></div>
      ${btn(`store:${p}`, 'Upgrade', { disabled: !canAfford(state, cost) })}</div>`;
  }).join('');
  return `<div class="rows"><div class="section-label">Sawpit</div>${saw}<div class="section-label">Buildings</div>${b}
    <div class="section-label">Storehouse capacity</div>${st}<div class="section-label">Workbenches</div>${benches}${renderVehicles()}${renderWorkshop()}</div>`;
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
  return `<div class="section-label">Vehicles</div><div class="row"><div><div class="name">🛒 Handcart × ${state.carts}</div>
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
    return `<div class="rows"><p class="hint">Build the Bench (Construction tab) to start Crafting${lock ? `: ${lock.toLowerCase()}` : ''}. Packs are in the Tools & packs tab.</p></div>`;
  }
  const recipes = RECIPES.filter((r) => r.skill === 'crafting').map(recipeRow).join('');
  const rings = RINGS.map((r) => {
    const made = state.rings[r.id];
    const worn = state.ringOn === r.id;
    const eff = r.base * (1 + 0.05 * (made?.plus ?? 0));
    if (!made) {
      const lock = ringLock(state, r.id);
      const ok = !lock && canAfford(state, r.cost);
      return `<div class="row"><div><div class="name">💍 ${r.name}</div><div class="meta">+${(r.base * 100).toFixed(1)}% ${r.effect} · Crafting ${r.crafting}</div>
        <div class="cost">${costHtml(r.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`ring:${r.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
    }
    const up = ringUpgradeLock(state, r.id);
    const upCost = { [r.bar]: ringUpgradeCost(made.plus) };
    return `<div class="row${worn ? ' active' : ''}"><div><div class="name">💍 ${r.name}${made.plus ? ` +${made.plus}` : ''}${worn ? ' <span class="good">Worn</span>' : ''}</div>
      <div class="meta">+${(eff * 100).toFixed(2)}% ${r.effect}${up ? '' : ` · next +1: <span class="cost">${costHtml(upCost)}</span>`}</div></div>
      <div class="job-btns">${worn ? '' : btn(`wear:${r.id}`, 'Wear', { primary: true })}${btn(`ringup:${r.id}`, 'Upgrade', { disabled: !!up || !canAfford(state, upCost) })}</div></div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Crafting trains at the Bench. Packs are in the Tools & packs tab. Wear one ring at a time and swap freely; each keeps its own upgrades.</p>${recipes}
    <div class="section-label">Rings</div>${rings}</div>`;
}

function renderMagic(): string {
  if (!state.buildings.sanctum) {
    const lock = buildingLock(state, 'sanctum');
    return `<div class="rows"><p class="hint">Build the Sanctum (Construction tab) to start Magic${lock ? `: ${lock.toLowerCase()}` : ''}. It takes firebricks, titanium gears, a cut sapphire and a Hauler's Ring, which is set into the altar.</p></div>`;
  }
  const maxTier = magicTier(state);
  if (ui.enchTier > maxTier) ui.enchTier = maxTier;
  const targets = ENCHANT_TARGETS.map((t) => `<option value="${t.id}"${ui.enchTarget === t.id ? ' selected' : ''}>${t.name}</option>`).join('');
  const pools = (Object.keys(POOL_NAMES) as PoolId[]).map((p) => `<option value="${p}"${ui.enchPool === p ? ' selected' : ''}>${POOL_NAMES[p]}</option>`).join('');
  const tiers = Array.from({ length: maxTier }, (_, i) => `<option value="${i + 1}"${ui.enchTier === i + 1 ? ' selected' : ''}>Tier ${i + 1}</option>`).join('');
  const lock = enchantLock(state, ui.enchTarget, ui.enchPool, ui.enchTier);
  const stock = rawOfTier(state, ui.enchPool, ui.enchTier).map((x) => `${fmt(x.have)} ${ITEMS[x.item].name}`).join(', ') || 'nothing of this tier';
  const active = state.job?.kind === 'enchant';
  const list = ENCHANT_TARGETS.map((t) => {
    const E = state.enchant[t.id] ?? 0;
    const pct = (enchantBonus(state, t.id) * 100).toFixed(1);
    return `<div class="row"><div><div class="name">✨ ${t.name}</div><div class="meta">E ${E.toFixed(1)} · +${pct}% ${t.effect} (cap +${t.cap * 100}%)</div></div></div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Each Enchant action spends ${20} raw items of one tier from one pool and adds 1.2^(tier − 1) enchantment to a target. Bonuses grow as cap × (1 − 0.99^E). Your Magic level lets you spend up to tier ${maxTier}, and adds +0.25% of base to every ring per level. Hirelings can't enchant.</p>
    <div class="row"><div>
      <label class="assign">Target <select data-ench="target" aria-label="Enchant target">${targets}</select></label>
      <label class="assign">Spend <select data-ench="pool" aria-label="Pool to spend">${pools}</select> <select data-ench="tier" aria-label="Tier to spend">${tiers}</select></label>
      <div class="meta">You have ${stock}.</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? '<span class="meta">Enchanting</span>' : btn('enchant', 'Enchant', { disabled: !!lock, primary: !lock })}</div>
    <div class="section-label">Enchantments</div>${list}</div>`;
}

function renderHerblore(): string {
  if (!state.buildings.still) {
    const lock = buildingLock(state, 'still');
    return `<div class="rows"><p class="hint">Build the Still (Construction tab) to start Herblore${lock ? `: ${lock.toLowerCase()}` : ''}. Grow Glimmerleaf on the farm from Farming 10.</p></div>`;
  }
  const hl = level(state, 'herblore');
  const brews = RECIPES.filter((r) => r.skill === 'herblore').map(recipeRow).join('');
  const buffs = BUFFS.map((b) => {
    const cur = state.buffs[b.id];
    const opts = [`<option value="">Off</option>`, ...BUFF_TIERS.map((t, i) => `<option value="${i}"${cur === i ? ' selected' : ''}${hl < t.herblore ? ' disabled' : ''}>${'I II III IV V'.split(' ')[i]}: +${t.effect * 100}%, ${t.drain}/min${hl < t.herblore ? ` (Herblore ${t.herblore})` : ''}</option>`)];
    return `<div class="row${cur !== undefined ? ' active' : ''}"><div><div class="name">🧪 ${b.name}</div><div class="meta">${b.effect}</div>
      <label class="assign">Tier <select data-buff="${b.id}" aria-label="${b.name} buff">${opts.join('')}</select></label></div></div>`;
  }).join('');
  const drain = buffDrain(state);
  return `<div class="rows"><p class="hint">Brewing turns herbs into potion doses (${(0.5 + 0.01 * hl).toFixed(2)} × 1.2^(herb tier − 1) each at your level). Buffs drain doses every minute; at 0 every buff switches off. Haste speeds your own actions; Burden is pack size.</p>
    <div class="board-head"><span>🧪 ${fmt(have(state, 'doses'), 1)} doses</span><span class="meta">${drain ? `draining ${drain.toFixed(1)} a minute` : 'no buffs on'}</span></div>
    ${brews}<div class="section-label">Buffs</div>${buffs}</div>`;
}

const PHASE_ICON: Record<Phase, string> = { Morning: '🌅', Day: '☀️', Evening: '🌇', Night: '🌙' };

function renderClock(): string {
  const c = calendar(state.time);
  return `<span class="clock-icon" aria-hidden="true">${PHASE_ICON[c.phase]}</span>
    <span class="clock-text"><strong>${c.phase}</strong><small>Day ${c.day} · Year ${c.year}</small></span>
    <span class="clock-dial" aria-hidden="true"><i data-dayhand></i></span>`;
}

function renderCommissions(): string {
  const left = secondsToRefresh(state.time);
  const nextPhase = calendar(state.time + left).phase;
  const list = state.board.list.length
    ? state.board.list.map((c) => {
      const lock = deliverLock(state, c);
      const rc = rerollCost(c);
      return `<div class="row${c.rush ? ' rush' : ''}"><div><div class="name">${c.rush ? '<span class="badge">Rush · until Evening</span> ' : ''}${ITEMS[c.item].icon} ${c.qty} × ${ITEMS[c.item].name}</div>
        <div class="meta">Pays ${fmt(c.reward)} crowns · you have ${fmt(have(state, c.item))}</div></div>
        <div class="job-btns">${btn(`deliver:${c.id}`, 'Deliver', { disabled: !!lock, primary: !lock })}${btn(`reroll:${c.id}`, `Reroll (${rc})`, { disabled: state.crowns < rc })}</div></div>`;
    }).join('')
    : '<p class="empty">The board is empty. New commissions are posted every morning and evening.</p>';
  const c = innCostView();
  const traders = state.hirelings.filter((h) => h.job?.kind === 'trade').length;
  const sellable = state.made.map((k) => `<label class="sell"><input type="checkbox" data-sell="${k}"${state.sellList.includes(k) ? ' checked' : ''}> ${ITEMS[k].icon} ${ITEMS[k].name} <small>(${fmt(have(state, k))})</small></label>`).join('');
  const traderNote = state.achievements.includes('regularSupplier')
    ? `${traders ? `${traders} trader${traders > 1 ? 's' : ''} on duty.` : 'No hireling is on Trader duty. Set one in the Hirelings tab.'} Each Morning a trader sells whole items from this list at a market stall, most valuable first, up to about ${fmt(traderBudget(state) / 10)} crowns' worth of goods a day (a day of their work, so it grows with Leadership). Unused budget carries over for bigger items. They keep ${Math.round((1 - traderShare(state)) * 100)}%${state.projects.includes('marketHall') ? '' : ' (30% once the Market Hall is built)'}. Traders never fill commissions.`
    : 'Deliver 25 commissions (Regular Supplier) to let a hireling trade for you.';
  const sellBox = `<div class="section-label">Sell list</div><p class="hint">${traderNote}</p><div class="sell-list">${sellable || '<span class="meta">Nothing made yet.</span>'}</div>`;
  return `<div class="rows"><div class="board-head"><span>👑 ${fmt(state.crowns)} crowns</span>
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

function stepLabel(j: NonNullable<GameState['job']>): string {
  if (j.kind === 'gather') return `gathering ${ITEMS[nodeById(j.node).item].name.toLowerCase()}`;
  if (j.kind === 'craft') return recipeById(j.recipe).name.toLowerCase();
  if (j.kind === 'cook') return `cooking ${ITEMS[j.dish].name}`;
  if (j.kind === 'farm') return 'tending the farm';
  return j.kind;
}

function renderHirelings(): string {
  const rate = Math.round(hirelingRate(state) * 1000) / 10;
  const wage = dailyWage(state);
  const jobs = hirelingJobs(state);
  const crew = state.hirelings.map((h) => {
    const current = jobId(h.job);
    const opts = [`<option value="">Idle</option>`, ...jobs.map((o) => `<option value="${o.id}"${o.id === current ? ' selected' : ''}>${o.label}</option>`)];
    if (current && !jobs.some((o) => o.id === current)) opts.push(`<option value="${current}" selected>${current}</option>`);
    const status = h.unpaid ? '<span class="lock">Unpaid: waiting for their wage</span>' : h.job ? '<span class="good">Working</span>' : '<span class="meta">Idle</span>';
    const cartNote = hirelingHasCart(state, state.hirelings.indexOf(h)) ? ' · has a Handcart' : '';
    const chainNote = h.job?.kind === 'chain'
      ? ` · ${h.step ? `now: ${stepLabel(h.step)}` : 'waiting: stock is full or inputs are missing'}` : '';
    const fed = h.fedBonus ? ` · well fed: +${Math.round(h.fedBonus * 100)} points` : state.buildings.kitchen ? ' · ate at the Inn' : '';
    return `<div class="row"><div><div class="name">🧑‍🔧 ${h.name}</div><div class="meta">${h.name.split(' ')[0]} ${h.story}.</div>
      <div class="meta">${status} · ${Math.round(hirelingRateFor(state, h) * 1000) / 10}% of your speed${h.job?.kind === 'chain' ? ' (−10% on a chain)' : ''}${fed} · carries ${hirelingHasCart(state, state.hirelings.indexOf(h)) ? HANDCART.carry : HIRELING_CARRY}${cartNote}${chainNote}</div>
      <label class="assign">Job <select data-hire-job="${h.id}" aria-label="Job for ${h.name}">${opts.join('')}</select></label>
      ${h.job?.kind === 'chain' && h.job.chain !== 'kitchen' ? `<label class="assign">Stop at <select data-chain-target="${h.id}" aria-label="Stock target for ${h.name}">${[25, 50, 100, 200, 400, 800].map((n) => `<option value="${n}"${(h.chainTarget ?? (h.job?.kind === 'chain' && h.job.chain === 'sawyer' ? 200 : 100)) === n ? ' selected' : ''}>${n} ${h.job?.kind === 'chain' && h.job.chain === 'sawyer' ? 'planks' : 'bars'}</option>`).join('')}</select></label>` : ''}</div>
      <div class="job-btns">${state.carts > 0 ? hirelingHasCart(state, state.hirelings.indexOf(h)) ? btn(`cartfor:${h.id}:take`, 'Take Handcart') : btn(`cartfor:${h.id}:give`, 'Give Handcart', { disabled: freeCarts(state) <= 0 }) : ''}
      ${h.unpaid ? btn(`paynow:${h.id}`, `Pay ${wage}`, { disabled: state.crowns < wage, primary: state.crowns >= wage }) : ''}</div></div>`;
  }).join('');
  let applicant = '';
  if (state.applicant) {
    const a = state.applicant;
    const lock = hireLock(state);
    applicant = `<div class="row active"><div><div class="name">${a.name} is asking for work</div><div class="meta">${a.name.split(' ')[0]} ${a.story}.</div>
      <div class="meta">Hiring fee ${fmt(SLOTS[a.slot].fee)} crowns, then ${wage} crowns a day.</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      <div class="job-btns">${btn('hire', 'Hire', { disabled: !!lock, primary: !lock })}${btn('turnaway', 'Turn away')}</div></div>`;
  }
  const slots = SLOTS.map((d, i) => {
    if (i < state.hirelings.length) return '';
    const gates = slotGates(state, i);
    const fee = { label: `${fmt(d.fee)} crowns (you have ${fmt(state.crowns)})`, met: state.crowns >= d.fee };
    const list = [...gates, fee].map((g) => `<li class="${g.met ? 'met' : ''}">${g.met ? '✓' : '○'} ${g.label}</li>`).join('');
    return `<div class="row"><div><div class="name">Slot ${i + 1}</div><ul class="gates">${list}</ul></div></div>`;
  }).join('');
  return `<div class="rows"><p class="hint">Hirelings work one job each at ${rate}% of your speed, use your tools, carry ${HIRELING_CARRY}, and are paid each Morning: ${wage} crowns while they eat at the Inn, ${dailyWage(state, true)} when they eat one of your dishes. A hireling who eats one of your dishes works faster (+4 points, +2 per dish tier above the first, +2 more for a different dish than last time) and earns 50% more Leadership XP. A dish lasts 2 days. Their work trains Leadership. From Leadership 10 a hireling can run a whole chain (Kitchen hand, Smelter, Sawyer): they do whichever step is short and keep going when one input runs out, at 10% less speed, up to a stock target.</p>
    ${applicant}${crew ? `<div class="section-label">Your hirelings</div>${crew}` : ''}<div class="section-label">Slots</div>${slots}</div>`;
}

function renderTown(): string {
  const projects = PROJECTS.map((p) => {
    const built = state.projects.includes(p.id);
    if (built) return `<div class="row done"><div><div class="name">🏛️ ${p.name}</div><div class="meta">${p.desc}</div></div><span class="good">Built</span></div>`;
    const lock = projectLock(state, p.id);
    const ok = !lock && state.crowns >= p.crowns && canAfford(state, p.items);
    return `<div class="row"><div><div class="name">🏗️ ${p.name}</div><div class="meta">${p.desc}</div>
      <div class="cost"><span class="${state.crowns < p.crowns ? 'short' : ''}">${fmt(p.crowns)} crowns</span>, ${costHtml(p.items)}</div>
      ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`project:${p.id}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  let trophies = '';
  if (state.projects.includes('trophyHall')) {
    trophies = '<div class="section-label">Trophy Hall</div>' + METALS.map((m) => {
      if (state.trophies.includes(m.id)) return `<div class="row done"><div><div class="name">🏆 ${m.name} set</div><div class="meta">On display.</div></div></div>`;
      const lock = trophyLock(state, m.id);
      return `<div class="row"><div><div class="name">${m.name} set</div><div class="meta">${fmt(TROPHY_CROWNS)} crowns and one of each ${m.name} piece</div>
        ${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`trophy:${m.id}`, 'Display', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  }
  return `<div class="rows"><p class="hint">Town projects are one-time builds paid in crowns and materials. Each adds something permanent to the town.</p>
    <div class="board-head"><span>👑 ${fmt(state.crowns)} crowns</span></div>${projects}${trophies}</div>`;
}

function renderAchievements(): string {
  const rows = ACHIEVEMENTS.map((a) => {
    const done = state.achievements.includes(a.id);
    const [cur, goal] = a.progress(state);
    const pct = Math.min(100, (cur / goal) * 100);
    return `<div class="row${done ? ' done' : ''}"><div><div class="name">${done ? '🏆' : '·'} ${a.name}</div>
      <div class="meta">${a.desc} · +${fmt(a.xp)} Leadership XP</div>
      ${done ? '' : `<div class="bar ach"><i style="width:${pct}%"></i></div><div class="meta">${fmt(Math.min(cur, goal))} / ${fmt(goal)}</div>`}</div>
      ${done ? '<span class="good">Done</span>' : ''}</div>`;
  }).join('');
  return `<div class="rows"><p class="hint">${state.achievements.length} of ${ACHIEVEMENTS.length} done. Achievements give Leadership XP, and some unlock hireling slots.</p>${rows}</div>`;
}

function renderActions(): string {
  const tabs = [['gather', 'Gather'], ['smithing', 'Smithing'], ['construction', 'Construction'], ['tools', 'Tools & packs']];
  if (state.buildings.plot || !buildingLock(state, 'plot')) tabs.push(['farming', 'Farming']);
  if (state.buildings.kitchen) tabs.push(['cooking', 'Cooking']);
  if (state.buildings.bench || !buildingLock(state, 'bench')) tabs.push(['crafting', 'Crafting']);
  if (state.buildings.still || !buildingLock(state, 'still')) tabs.push(['herblore', 'Herblore']);
  if (state.buildings.sanctum || !buildingLock(state, 'sanctum')) tabs.push(['magic', 'Magic']);
  if (state.board.unlocked) {
    tabs.push(['commissions', `Commissions${state.board.list.some((c) => !deliverLock(state, c)) ? ' •' : ''}`]);
    tabs.push(['hirelings', `Hirelings${state.applicant ? ' •' : ''}`]);
    tabs.push(['town', 'Town']);
  }
  tabs.push(['achievements', 'Achievements']);
  const tabHtml = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.actionsTab === id}" class="${ui.actionsTab === id ? 'on' : ''}" data-act="atab:${id}">${l}</button>`).join('')}</div>`;
  const body = ui.actionsTab === 'magic' ? renderMagic() : ui.actionsTab === 'crafting' ? renderCrafting() : ui.actionsTab === 'herblore' ? renderHerblore() : ui.actionsTab === 'farming' ? renderFarming() : ui.actionsTab === 'cooking' ? renderCooking() : ui.actionsTab === 'gather' ? renderGather() : ui.actionsTab === 'smithing' ? renderSmithing() : ui.actionsTab === 'tools' ? renderTools() : ui.actionsTab === 'commissions' ? renderCommissions() : ui.actionsTab === 'hirelings' ? renderHirelings() : ui.actionsTab === 'achievements' ? renderAchievements() : ui.actionsTab === 'town' ? renderTown() : renderConstruction();
  return tabHtml + body;
}

const BANK_TABS: SkillId[] = ['mining', 'woodcutting', 'fishing', 'farming', 'smithing', 'cooking', 'crafting', 'herblore', 'construction'];
function renderBank(): string {
  const tabs = `<div class="tabs">${BANK_TABS.map((t) => `<button class="${ui.bankTab === t ? 'on' : ''}" data-act="btab:${t}">${SKILLS.find((s) => s.id === t)!.name}</button>`).join('')}</div>`;
  const q = ui.search.trim().toLowerCase();
  const items = (Object.values(ITEMS))
    .filter((i) => (q ? i.name.toLowerCase().includes(q) : i.tab === ui.bankTab))
    .filter((i) => state.bank[i.id] !== undefined);
  const grid = items.length
    ? `<div class="items">${items.map((i) => {
      const cap = itemCap(state, i.id);
      const n = have(state, i.id);
      return `<div class="item${cap !== null && n >= cap ? ' full' : ''}" title="${i.name}"><span class="ic">${i.icon}</span><span class="nm">${i.name}</span>
        <span class="ct">${fmtItem(i.id, n)}${cap !== null ? `<small> / ${fmt(cap)}</small>` : ''}</span></div>`;
    }).join('')}</div>`
    : `<p class="empty">${q ? 'No items match.' : 'Nothing here yet. Only items you own appear.'}</p>`;
  return (q ? '' : tabs) + grid;
}

function renderLog(): string {
  return `<h2>Log</h2><ul class="log">${state.log.slice(0, 20).map((l) => `<li>${l.msg}${l.count ? ` <small>×${l.count}</small>` : ''}</li>`).join('')}</ul>`;
}

// ---------- Render loop ----------

const $ = (id: string) => document.getElementById(id)!;
$('bank').innerHTML = '<h2>Storehouse</h2><input class="search" type="search" placeholder="Search items" aria-label="Search items" id="bank-search"><div id="bank-body"></div>';
($('bank-search') as HTMLInputElement).addEventListener('input', (e) => { ui.search = (e.target as HTMLInputElement).value; render(); });

const cache: Record<string, string> = {};
function put(id: string, html: string): void {
  if (cache[id] === html) return;
  cache[id] = html;
  $(id).innerHTML = html;
}

function render(): void {
  put('top-meta', renderTop());
  put('clock', renderClock());
  if (!banner && state.trials.includes('titanium') && !state.seenEnd) {
    banner = '<div class="banner"><div><h3>You\'ve reached the end of v0.0.1</h3><p>The Titanium trial is the last tier in this version. Everything keeps running: keep levelling, fill commissions, build up your crew and town. Cobalt and beyond come in a later version.</p></div><button data-act="seenend">OK</button></div>';
  }
  put('banner', banner);
  put('skills', renderSkills());
  put('job', renderJob());
  put('actions', renderActions());
  put('bank-body', renderBank());
  put('log', renderLog());
  // Continuous bars are set directly so the panels above only rebuild on real changes.
  const agiBar = document.querySelector<HTMLElement>('[data-agi]');
  if (agiBar) agiBar.style.width = `${levelProgress(state.agility) * 100}%`;
  const leadBar = document.querySelector<HTMLElement>('[data-lead]');
  if (leadBar) leadBar.style.width = `${levelProgress(state.leadership) * 100}%`;
  for (const s of SKILLS) {
    const el = document.querySelector<HTMLElement>(`[data-xp="${s.id}"]`);
    if (el) el.style.width = `${levelProgress(state.xp[s.id]) * 100}%`;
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
  const step = document.querySelector<HTMLElement>('[data-step]');
  if (step && state.job) {
    const d = stepDuration(state, state.job);
    step.style.width = `${Math.min(100, (state.job.t / d) * 100)}%`;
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
  if (document.hidden) { saveLocal(state); return; }
  offlineCatchUp();
  last = performance.now();
});
setInterval(() => saveLocal(state), 10_000);
window.addEventListener('beforeunload', () => saveLocal(state));

// ---------- Input ----------

function act(a: string): void {
  const [cmd, x, y] = a.split(':');
  let err: string | null = null;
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
    case 'seenend': state.seenEnd = true; banner = ''; break;
    case 'cart': err = buildCart(state); break;
    case 'cartme': err = assignCart(state, 'you', x === 'give'); break;
    case 'cartfor': err = assignCart(state, Number(x), y === 'give'); break;
    case 'enchant': setJob(state, { kind: 'enchant', target: ui.enchTarget, pool: ui.enchPool, tier: ui.enchTier, t: 0 }); break;
    case 'deliver': err = deliver(state, Number(x)); break;
    case 'inn': err = upgradeInn(state); break;
    case 'hire': err = hire(state); break;
    case 'reroll': err = reroll(state, Number(x)); break;
    case 'project': err = buildProject(state, x as ProjectId); break;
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
    case 'atab': ui.actionsTab = x; break;
    case 'btab': ui.bankTab = x as SkillId; break;
    case 'dismiss': banner = ''; break;
    case 'export': exportSave(); break;
    case 'import': importSave(); break;
    case 'reset':
      if (confirm('Start over? This deletes your save in this browser and cannot be undone.')) {
        clearLocal(); state = newGame(); banner = '';
      }
      break;
  }
  if (err) log(state, err, Date.now());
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
  if (!next) { alert('That is not a valid Adventurescape save.'); return; }
  state = next;
  offlineCatchUp();
}

// Act on pointerdown so a re-render between press and release can't eat the click.
let pointerAt = 0;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!b || b.disabled) return;
  pointerAt = performance.now();
  e.preventDefault();
  act(b.dataset.act!);
});
document.addEventListener('change', (e) => {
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
  const box = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-sell]');
  if (box) { toggleSell(state, box.dataset.sell as ItemId); saveLocal(state); render(); return; }
  const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-hire-job]');
  if (!sel) return;
  const err = assign(state, Number(sel.dataset.hireJob), sel.value);
  if (err) log(state, err, Date.now());
  saveLocal(state);
  render();
});
document.addEventListener('click', (e) => {
  if (performance.now() - pointerAt < 800) return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (b && !b.disabled) act(b.dataset.act!); // keyboard activation
});

render();
requestAnimationFrame(frame);
