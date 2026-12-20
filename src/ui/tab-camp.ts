// The Camp tab: buildings, tools and packs, vehicles and the Workshop.
import { recipesFor } from '../core/lookup';
import { gi, ic } from './icons';
import { IRRIGATION_MAX, IRRIGATION_STEP, irrigationCost, FERTILE_MAX, FERTILE_STEP, fertileCost, HANDCART, NODES,  WORKSHOP_TRACKS, BUILDINGS, BUILDING_WORK, FISH_TOOLS, ITEMS, ItemId, METALS, PACKS, TOOL_NAMES, TOOL_TIERS, ToolSlot, OXCART, workLine } from '../core/data';
import { itemCap, level, fertileLock, irrigationLock, cartLock, buildingLevel, buildingLevelLock, freeCarts, nextCartHolder, youHaveCart, workshopLock, fishToolLock, tackleInfo, buildingLock, canAfford, have, nodeLock, recipeLock, packLock, toolCraftCost, toolCraftLock, toolUpgradeInfo, oxcartLock, nextOxHolder, toolRung } from '../core/engine';
import { storageCap, tackleMult, toolPower, workbenchSpeed, TACKLE_PER_METAL } from '../core/formulas';
import { AREAS, areaPlace } from '../core/explore';
import { ageRow, btn, makingNow, withMake, lcFirst, costHtml, fmt, pctBonus, learnLast, learnLastHtml, lockTeaser, moreToLearn, nextLockedOnly, section, tabGrid, teaser as learnTeaser } from './helpers';
import { campBuildings, campCart, campFittings, campPools, hasNew, heldAll, nc, nt } from './reveals';
import { state, ui } from './store';
import { WORKSHOP_STEP, buildingLevelCost_, storehouseCost_, storePlanksOpen, workshopCost_ } from '../core/engine';
import { CART_SHED, FITTING_STEP, STORE_BUILDINGS, cartShedRoom, fittingBonus, fittingCost, fittingMetals, fittingsBuilt, storeCost, storeLevel, storeLock, storeShown } from '../core/works';
export function renderTools(): string {
  const slots: ToolSlot[] = state.buildings.plot ? ['pickaxe', 'axe', 'hoe'] : ['pickaxe', 'axe']; // the hoe once you farm
  const forge: [number, string][] = []; // [tier, row]: forged next, sorted by tier under the tools you have
  const owned = slots.map((slot) => {
    const t = state.tools[slot];
    const name = `${TOOL_TIERS[t.tier]} ${TOOL_NAMES[slot].toLowerCase()}${t.plus ? ` +${t.plus}` : ''}`;
    const up = toolUpgradeInfo(state, slot);
    const h = `<div class="row"><div><div class="name">${gi(slot === 'hoe' ? 'skFarming' : slot === 'pickaxe' ? 'pickaxe' : 'axe')} ${name}</div>
      <div class="meta">Power ${pctBonus(toolPower(toolRung(t.tier), t.plus))}${up.lock ? '' : ` → ${pctBonus(toolPower(toolRung(t.tier), t.plus + 1))}`}</div>
      ${up.lock ? '' : `<div class="meta"><span class="cost">${costHtml(up.cost)}</span></div>`}
      ${up.lock && t.tier > 0 ? `<div class="lock">${up.lock}</div>` : ''}${t.tier > 0 && !up.lock ? makingNow(`upg:${slot}`) : ''}</div>
      ${t.tier > 0 ? withMake(btn(`upg:${slot}`, 'Upgrade', { disabled: !!up.lock || !canAfford(state, up.cost) }), `upg:${slot}`, `your ${name.replace(/ \+\d+$/, '')} +${t.plus + 1}`, up.cost, !!up.lock) : ''}</div>`;
    const next = t.tier + 1;
    const toolGate = next <= METALS.length && state.buildings.anvil ? moreToLearn([['smithing', METALS[next - 1].level]]) : null;
    if (toolGate) forge.push([next, toolGate]);
    else if (next <= METALS.length) {
      const lock = toolCraftLock(state, slot, next);
      // Behind the last age's project: a hint, never the next metal's name (2026-12-05).
      if (lock && next >= 2 && !state.trials.includes(METALS[next - 2].id)) { forge.push([next, ageRow(METALS[next - 2].id)]); return h; }
      const cost = toolCraftCost(next);
      const carry = t.tier > 0 ? t.plus : 0; // a new tool keeps its levels (2026-12-10)
      forge.push([next, `<div class="row"><div><div class="name">Forge ${/^[AEIOU]/.test(TOOL_TIERS[next]) ? 'an' : 'a'} ${TOOL_TIERS[next]} ${TOOL_NAMES[slot].toLowerCase()}${carry ? ` +${carry}` : ''}</div>
        <div class="meta">Power ${pctBonus(toolPower(toolRung(next), carry))}${carry ? ` · keeps your +${carry}` : ''}${slot === 'pickaxe' && toolRung(next) <= AREAS.length ? ` · full speed ${areaPlace(toolRung(next))}` : ''}</div>
        <div class="meta"><span class="cost">${costHtml(cost)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`tool:${slot}:${next}`)}</div>
        ${withMake(btn(`tool:${slot}:${next}`, 'Forge', { disabled: !!lock || !canAfford(state, cost), primary: !lock && canAfford(state, cost) }), `tool:${slot}:${next}`, `a ${TOOL_TIERS[next]} ${TOOL_NAMES[slot].toLowerCase()}`, cost, !!lock)}</div>`]);
    }
    return h;
  }).join('');
  const rows = owned + learnLast(forge.sort((a, b) => a[0] - b[0]).map(([, h]) => h));
  const packs = nextLockedOnly(PACKS.filter((p) => p.cost && packLock(state, p.id) !== 'Owned'), (p) => !!packLock(state, p.id)).slice(0, 2).map((p) => {
    const lock = packLock(state, p.id);
    const gate = lock ? moreToLearn([['smithing', p.smithing], ['crafting', p.crafting], ['construction', p.construction]]) ?? lockTeaser(lock) : null;
    if (gate) return gate;
    return `<div class="row"><div><div class="name">${gi('pack')} ${p.name} (carry ${p.carry})</div>
      <div class="meta"><span class="cost">${costHtml(p.cost!)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`pack:${p.id}`)}</div>
      ${withMake(btn(`pack:${p.id}`, 'Make', { disabled: !!lock || !canAfford(state, p.cost!), primary: !lock && canAfford(state, p.cost!) }), `pack:${p.id}`, `the ${p.name.toLowerCase()}`, p.cost!, !!lock)}</div>`;
  }).join('');
  let fishGated = false;
  // Tackle: one row for every fishing tool you own, two levels per metal (Tools).
  const belt = FISH_TOOLS.filter((t) => state.fishTools.includes(t.id));
  let tackle = '';
  if (belt.length) {
    const tk = tackleInfo(state);
    // Only the levels of metals you can smith now; later bands appear as Smithing reaches them.
    const metals = METALS.filter((m) => level(state, 'smithing') >= m.level).length;
    const shown = Math.max(state.tackle, Math.max(1, metals) * TACKLE_PER_METAL);
    const dots = Array.from({ length: shown }, (_, i) => `<i class="${i < state.tackle ? 'on' : ''}${i % TACKLE_PER_METAL === 0 && i ? ' gap' : ''}"></i>`).join('');
    tackle = `<div class="row"><div><div class="name">${gi('rod')} Tackle${state.tackle ? ` +${state.tackle}` : ''}</div>
      <div class="meta">Fishing ${pctBonus(tackleMult(state.tackle))} faster${tk.metal ? ` → ${pctBonus(tackleMult(state.tackle + 1))}` : ''} · ${belt.map((t) => t.name).join(', ')}</div>
      <div class="tackle-dots" aria-hidden="true">${dots}</div>
      ${tk.metal && !tk.lock ? `<div class="meta"><span class="cost">${costHtml(tk.cost)}</span></div>` : ''}
      ${tk.lock && tk.lock !== 'Top level' ? `<div class="lock">${tk.metal ? `${tk.metal.name} tackle: ` : ''}${tk.lock}</div>` : ''}${tk.metal ? makingNow('tackle') : ''}</div>
      ${tk.metal ? withMake(btn('tackle', 'Upgrade', { disabled: !!tk.lock || !canAfford(state, tk.cost) }), 'tackle', `tackle +${state.tackle + 1}`, tk.cost, !!tk.lock) : ''}</div>`;
  }
  const fishTools = tackle + FISH_TOOLS.map((t) => {
    const lock = fishToolLock(state, t.id);
    if (lock === 'Owned') return '';
    const gate = lock ? moreToLearn([['smithing', t.smithing]]) ?? (t.trial && !state.trials.includes(t.trial) ? ageRow(t.trial) : lockTeaser(lock)) : null;
    if (gate) { if (fishGated) return ''; fishGated = true; return gate; } // only the nearest one
    const ok = !lock && canAfford(state, t.cost);
    return `<div class="row"><div><div class="name">${gi('rod')} ${t.name}</div><div class="cost">${costHtml(t.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`fishtool:${t.id}`)}</div>
      ${withMake(btn(`fishtool:${t.id}`, 'Make', { disabled: !ok, primary: ok }), `fishtool:${t.id}`, `the ${t.name.toLowerCase()}`, t.cost, !!lock)}</div>`;
  }).join('');
  return `<div class="rows">${section('tools', 'Tools', rows)}${state.buildings.dock ? section('fishtools', 'Fishing tool belt', learnLastHtml(fishTools)) : ''}${packs ? section('packs', 'Packs', learnLastHtml(packs)) : ''}</div>`;
}

/** A building you haven't built: one line while it's locked (what it is in the tooltip), the full card once you can. */
export function buildRow(x: (typeof BUILDINGS)[number]): string {
  const lock = buildingLock(state, x.id);
  const ok = !lock && canAfford(state, x.cost);
  if (lock) return `<div class="row slim${nc(`bld:${x.id}`)}" title="${x.desc}"><div><div class="name">${x.name}${nt(`bld:${x.id}`)} <span class="lock">· ${lock}</span></div></div></div>`;
  return `<div class="row${nc(`bld:${x.id}`)}"><div><div class="name">${x.name}${nt(`bld:${x.id}`)}</div><div class="meta">${x.desc}</div>
    <div class="cost">${costHtml(x.cost)}</div>${makingNow(`build:${x.id}`)}</div>
    ${withMake(btn(`build:${x.id}`, 'Build', { disabled: !ok, primary: ok }), `build:${x.id}`, `the ${x.name}`, x.cost, false)}</div>`;
}

export function renderConstruction(): string {
  // Production buildings only (2026-12-02); the Training Yard and the Workshop are town projects.
  const b = campBuildings().map(buildRow).join('');
  // Your buildings (2026-12-02): each one with levels shows what it speeds up and its next level; the Firepit and the
  // Kitchen share one cooking level, shown on the Kitchen once it's built.
  const pct = (n: number) => `${+((workbenchSpeed(n) - 1) * 100).toFixed(1)}%`;
  const levelled = BUILDINGS.filter((x) => state.buildings[x.id] && BUILDING_WORK[x.id] && !(x.id === 'firepit' && state.buildings.kitchen));
  const levelRow = (x: (typeof BUILDINGS)[number]): string => {
    const n = buildingLevel(state, x.id);
    const cost = buildingLevelCost_(state, x.id);
    const lock = buildingLevelLock(state, x.id);
    if (lock === 'Top level') return `<div class="row slim"><div><div class="name">${x.name} <span class="meta">· level ${n} · top level</span></div>
      <div class="meta">${workLine(x.id, pct(n))}</div></div></div>`;
    return `<div class="row slim"><div><div class="name">${x.name} <span class="meta">· level ${n}</span></div>
      <div class="meta">${n ? `${workLine(x.id, pct(n))} → ${pct(n + 1)}` : `${workLine(x.id, pct(1))} at level 1`}</div>
      <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`blvl:${x.id}`)}</div>
      ${withMake(btn(`blvl:${x.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) }), `blvl:${x.id}`, `${x.name} level ${n + 1}`, cost, !!lock)}</div>`;
  };
  // The Farm's Fertilised beds (2026-12-03) sit under its level.
  const buildingRows = levelled.map((x) => levelRow(x) + (x.id === 'plot' ? fertileRow() + irrigationRow() : '')).join('');
  const storehouse = campPools().map(([p, name]) => {
    const n = state.storehouse[p];
    const cost = storehouseCost_(state, p);
    // One short row each (2026-12-01): name, level and what the next level holds, then the cost. What it holds is the
    // real cap, with storage buildings and bonuses in (2026-12-06), worked out for the next level too.
    const item = (Object.keys(ITEMS) as ItemId[]).find((k) => ITEMS[k].pool === p)!;
    const now = itemCap(state, item) ?? storageCap(n);
    state.storehouse[p] = n + 1; const next = itemCap(state, item) ?? storageCap(n + 1); state.storehouse[p] = n;
    return `<div class="row slim${nc(`store:${p}`)}"><div><div class="name">${name} <span class="meta">· level ${n}</span>${nt(`store:${p}`)}</div>
      <div class="meta">Holds ${fmt(now)} → ${fmt(next)} of each</div>
      <div class="cost">${costHtml(cost)}</div>${makingNow(`store:${p}`)}</div>
      ${withMake(btn(`store:${p}`, 'Upgrade', { disabled: !canAfford(state, cost) }), `store:${p}`, `the ${name.toLowerCase()} level ${n + 1}`, cost, false)}</div>`;
  }).join('');
  // Which planks (and logs, for the lumber racks) the levels are paid in (2026-12-16), once there's more than softwood to choose from.
  const kinds = storePlanksOpen(state);
  const paying = state.storePlank ?? 'planks';
  const plankPick = kinds.length < 2 ? '' : `<div class="plank-pick"><div class="meta">Pay with ${ITEMS[paying].name.toLowerCase()}</div>
    <div class="plank-grid" role="group" aria-label="Planks to pay with">${kinds.map((k) =>
    `<button class="${k === paying ? 'on' : ''}" data-act="storeplank:${k}" aria-pressed="${k === paying}" aria-label="${ITEMS[k].name}, you have ${fmt(have(state, k))}" title="${ITEMS[k].name}">${ic(k)}<small>${fmt(have(state, k))}</small></button>`).join('')}</div></div>`;
  const vehicles = campCart() ? renderVehicles() : '';
  // The next building whose materials you haven't held yet: a nudge, not a plan.
  const nextHidden = BUILDINGS.find((x) => !state.buildings[x.id] && !state.revealed.includes(`bld:${x.id}`) && (!x.requires || state.buildings[x.requires]));
  const missing = nextHidden ? (Object.keys(nextHidden.cost) as ItemId[]).filter((k) => !heldAll({ [k]: 1 })).map((k) => ITEMS[k].name.toLowerCase()) : [];
  // Only when you could get every missing item now: a teaser listing things you can't make yet is no use.
  const gettable = (k: ItemId) => have(state, k) > 0 || recipesFor(k).some((r) => !recipeLock(state, r)) || NODES.some((n) => n.item === k && !nodeLock(state, n));
  const reach = nextHidden ? (Object.keys(nextHidden.cost) as ItemId[]).every((k) => heldAll({ [k]: 1 }) || gettable(k)) : false;
  const teaser = !b && missing.length && reach
    ? learnTeaser(`Gather ${missing.join(', ')} and plans will come to you.`) : '';
  const nBuilt = BUILDINGS.filter((x) => state.buildings[x.id]).length;
  // Camp's tabs (2026-12-02): Build (with what you've built, as a tidy two-column list), Storage, Benches and Tools.
  // A tab shows once it has something in it; a dot marks one with something new.
  // Built ones without levels (the Storehouse, the training yard...) stay a short two-column list.
  const plain = BUILDINGS.filter((x) => state.buildings[x.id] && !levelled.includes(x) && !(x.id === 'firepit' && state.buildings.kitchen));
  const builtList = nBuilt ? `<div class="section-label">Your buildings</div>${buildingRows}${plain.length ? `<div class="built-list">${plain
    .map((x) => `<div class="built-item" title="${x.desc}"><span class="good" aria-hidden="true">✓</span>${x.name}</div>`).join('')}</div>` : ''}` : '';
  const pages: [string, string, string][] = [
    ['build', 'Buildings', `${b ? `<div class="section-label">To build</div>${b}` : teaser || '<p class="hint">Nothing new to build yet.</p>'}${builtList}`],
    ['storage', 'Storehouse', storehouse ? `<div class="section-label">Storehouse capacity</div>${plankPick}${storehouse}${renderStoreBuildings()}` : ''],
    ['fittings', 'Fittings', renderFittings()],
    ['tools', 'Tools', `${renderTools()}${vehicles}`],
  ];
  const shown = pages.filter(([, , html]) => html.trim());
  const cur = shown.some(([id]) => id === ui.campTab) ? ui.campTab : 'build';
  const tabs = tabGrid(shown.map(([id, label]) => ({ id, label, act: `ctab:${id}`, on: id === cur, dot: id !== cur && hasNew((v) => v === `build:${id}`) })));
  return `${tabs}<div class="rows">${shown.find(([id]) => id === cur)?.[2] ?? ''}</div>`;
}
/** Fittings (2026-12-06, docs/PLAN_BUILDINGS.md; own tab 2026-12-08): one per age after a building's own, +3% each to
 *  its work. One row a building (2026-12-16): a dot per fitting, and the next one once you've held some of all it costs. */
function renderFittings(): string {
  const next = new Map(campFittings().map(({ x, m }) => [x.id, m]));
  const rows = BUILDINGS.filter((x) => state.buildings[x.id] && BUILDING_WORK[x.id] && !(x.id === 'firepit' && state.buildings.kitchen)).map((x) => {
    const m = next.get(x.id), n = fittingsBuilt(state, x.id), of = fittingMetals(x.id).length;
    if (!m && !n) return '';
    const pct = (k: number) => `${Math.round(k * 100)}%`, bonus = fittingBonus(state, x.id);
    const dots = `<span class="dots" role="img" aria-label="${n} of ${of} fitted">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'read' : i === n && m ? 'now' : ''}"></i>`).join('')}</span>`;
    const name = (key = '') => `<div class="name">${x.name}${key} ${dots}</div>`;
    if (!m) return `<div class="row slim"><div>${name()}<div class="meta">${workLine(x.id, pct(bonus))}${n === of ? ', all fitted' : ''}</div></div></div>`;
    const cost = fittingCost(m), key = `fit:${x.id}:${m.id}`, ok = canAfford(state, cost);
    return `<div class="row slim${nc(key)}"><div>${name(nt(key))}
      <div class="meta">${m.name}: ${n ? `${lcFirst(workLine(x.id, pct(bonus)))} → ${pct(bonus + FITTING_STEP)}` : lcFirst(workLine(x.id, pct(FITTING_STEP)))}</div><div class="cost">${costHtml(cost)}</div>${makingNow(`fit:${x.id}`)}</div>
      ${withMake(btn(`fit:${x.id}`, 'Build', { disabled: !ok, primary: ok }), `fit:${x.id}`, `the ${x.name}'s ${m.name.toLowerCase()} fittings`, cost, false)}</div>`;
  }).join('');
  return rows ? `<p class="hint">Each fitting makes its building ${Math.round(FITTING_STEP * 100)}% better, for good.</p>${rows}` : '';
}
/** The Camp page (Work's neighbour on the bottom bar). */
export const renderCampPage = (): string => renderConstruction();

export function renderVehicles(): string {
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
    <div class="cost">${costHtml(HANDCART.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('cart')}</div>
    <div class="job-btns">${mine}${withMake(btn('cart', 'Build', { disabled: !ok, primary: ok }), 'cart', 'a Handcart', HANDCART.cost, !!lock)}</div></div>${oxcartRow()}`;
}

/** The Ox cart: shown once you have a Handcart. It goes to you first, then hirelings in order. */
function oxcartRow(): string {
  if (state.carts === 0 && state.oxcarts === 0) return '';
  const lock = oxcartLock(state);
  const ok = !lock && canAfford(state, OXCART.cost);
  const names = state.oxHolders.map((x) => (x === 'you' ? 'you' : state.hirelings.find((h) => h.id === x)?.name ?? '?'));
  const nh = nextOxHolder(state);
  const next = nh === null ? 'the shed' : nh === 'you' ? 'you' : state.hirelings.find((h) => h.id === nh)!.name;
  return `<div class="row"><div><div class="name">${gi('cart')} Ox cart${state.oxcarts ? ` × ${state.oxcarts}` : ''}</div>
    <div class="meta">Carry ${OXCART.carry}, trips −${Math.round((1 - OXCART.tripMult) * 100)}%, used instead of a Handcart. ${names.length ? `In use by ${names.join(', ')}. ` : ''}A new one goes to ${next}.</div>
    <div class="cost">${costHtml(OXCART.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('oxcart')}</div>
    ${withMake(btn('oxcart', 'Build', { disabled: !ok, primary: ok }), 'oxcart', 'an Ox cart', OXCART.cost, !!lock)}</div>`;
}

/** Fertilised beds (2026-12-03): crops grow 3% faster a level, paid in bonemeal and old crops. */
function fertileRow(): string {
  const n = state.fertile ?? 0;
  const pctG = (k: number) => `${Math.round(FERTILE_STEP * k * 100)}%`;
  if (n >= FERTILE_MAX) return `<div class="row slim"><div><div class="name">Fertilised beds <span class="meta">· level ${n} · top level</span></div>
    <div class="meta">Crops grow ${pctG(n)} faster</div></div></div>`;
  const cost = fertileCost(n);
  const lock = fertileLock(state);
  return `<div class="row slim"><div><div class="name">Fertilised beds <span class="meta">· level ${n}</span></div>
    <div class="meta">${n ? `Crops grow ${pctG(n)} faster → ${pctG(n + 1)}` : `Crops grow ${pctG(1)} faster at level 1`}</div>
    <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('fertile')}</div>
    ${withMake(btn('fertile', 'Upgrade', { disabled: !!lock || !canAfford(state, cost) }), 'fertile', `Fertilised beds level ${n + 1}`, cost, !!lock)}</div>`;
}

/** Irrigation (2026-12-15): crops grow 2% faster a level, paid in iron pipes and bricks. It shows from the Iron age, with pipes. */
function irrigationRow(): string {
  const n = state.irrigation ?? 0;
  if (!n && !state.trials.includes('bronze')) return '';
  const pctG = (k: number) => `${Math.round(IRRIGATION_STEP * k * 100)}%`;
  const top = n >= IRRIGATION_MAX;
  const name = `<div class="name">Irrigation <span class="meta">· level ${n}${top ? ' · top level' : ''}</span></div>`;
  if (top) return `<div class="row slim"><div>${name}<div class="meta">Crops grow ${pctG(n)} faster</div></div></div>`;
  const cost = irrigationCost(n);
  const lock = irrigationLock(state);
  return `<div class="row slim"><div>${name}
    <div class="meta">${n ? `Crops grow ${pctG(n)} faster → ${pctG(n + 1)}` : `Crops grow ${pctG(1)} faster at level 1`}, added to Fertilised beds</div>
    <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow('irrigation')}</div>
    ${withMake(btn('irrigation', 'Upgrade', { disabled: !!lock || !canAfford(state, cost) }), 'irrigation', `Irrigation level ${n + 1}`, cost, !!lock)}</div>`;
}

export function renderWorkshop(): string {
  if (!state.projects.includes('workshop')) return '';
  const rows = WORKSHOP_TRACKS.map((t) => {
    const n = state.workshop[t.id];
    const lock = workshopLock(state, t.id);
    const cost = workshopCost_(state, t.id);
    const step = WORKSHOP_STEP * 100;
    const now = t.id === 'mentors' ? `+${(n * step).toFixed(1)} points` : `+${(n * step).toFixed(1)}%`;
    return `<div class="row"><div><div class="name">${t.name} · level ${n}</div>
      <div class="meta">${t.effect}: ${now}, +${step} per level</div>${lock === 'Top level' ? '' : `<div class="cost">${costHtml(cost)}</div>`}${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`workshop:${t.id}`)}</div>
      ${withMake(btn(`workshop:${t.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) }), `workshop:${t.id}`, `${t.name} level ${n + 1}`, cost, !!lock)}</div>`;
  }).join('');
  return `<div class="section-label">Workshop</div>${rows}`;
}

// ---------- Storage buildings and Works (2026-12-06, docs/PLAN_BUILDINGS.md) ----------

/** Storage buildings: a % on top of Storehouse levels for one store (or all), and the Cart shed. */
function renderStoreBuildings(): string {
  const rows = [...STORE_BUILDINGS, CART_SHED].filter((b) => storeShown(state, b.trial)).map((b) => {
    const n = storeLevel(state, b.id);
    const max = 'max' in b ? b.max : 1;
    const lock = storeLock(state, b.id);
    const what = 'step' in b
      ? `${b.pool === 'all' ? 'Every store' : `The ${POOL_WORD[b.pool]} store`} holds ${Math.round(b.step * n * 100)}% more${n < max ? ` → ${Math.round(b.step * (n + 1) * 100)}%` : ''}`
      : n ? `Every store holds ${fmt(cartShedRoom(state))} more (50 a Handcart, 150 an Ox cart)` : b.desc;
    const name = `${gi('storage')} ${b.name}${nt(`storeb:${b.id}`)}${n && max > 1 ? ` <span class="meta">· level ${n}${n >= max ? ' · top level' : ''}</span>` : ''}`;
    if (lock === 'Top level') return `<div class="row slim"><div><div class="name">${name}</div><div class="meta">${what}</div></div><span class="good">${max > 1 ? 'Top level' : 'Built'}</span></div>`;
    const cost = storeCost(state, b.id);
    return `<div class="row slim"><div><div class="name">${name}</div><div class="meta">${what}</div><div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makingNow(`storeb:${b.id}`)}</div>
      ${withMake(btn(`storeb:${b.id}`, n ? 'Upgrade' : 'Build', { disabled: !!lock || !canAfford(state, cost) }), `storeb:${b.id}`, `the ${b.name.toLowerCase()}${n ? ` level ${n + 1}` : ''}`, cost, !!lock)}</div>`;
  }).join('');
  return rows ? `<div class="section-label">Storage buildings</div>${rows}` : '';
}
const POOL_WORD: Record<string, string> = { ore: 'ore', timber: 'timber', fish: 'fish', farm: 'crop' };
