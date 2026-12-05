// The Camp tab: buildings, tools and packs, vehicles and the Workshop.
import { gi } from './icons';
import { FERTILE_MAX, FERTILE_STEP, fertileCost, HANDCART, NODES, RECIPES, WORKSHOP_TRACKS, workshopCost, BUILDINGS, BUILDING_WORK, buildingLevelCost, FISH_TOOLS, ITEMS, ItemId, METALS, PACKS, TOOL_NAMES, TOOL_TIERS, ToolSlot, storehouseCost, OXCART } from '../core/data';
import { level, fertileLock, cartLock, buildingLevel, buildingLevelLock, freeCarts, nextCartHolder, youHaveCart, workshopLock, fishToolLock, tackleInfo, buildingLock, canAfford, have, nodeLock, recipeLock, packLock, toolCraftCost, toolCraftLock, toolUpgradeInfo, oxcartLock, nextOxHolder, toolRung, carriedPlus } from '../core/engine';
import { storageCap, tackleMult, toolPower, workbenchSpeed, TACKLE_PER_METAL } from '../core/formulas';
import { AREAS, areaPlace } from '../core/explore';
import { ageRow, btn, costHtml, fmt, learnLast, learnLastHtml, lockTeaser, moreToLearn, nextLockedOnly, section, tabGrid, teaser as learnTeaser } from './helpers';
import { campBuildings, campCart, campPools, hasNew, heldAll, nc, nt } from './reveals';
import { state, ui } from './store';
import { WORKSHOP_STEP } from '../core/engine';
export function renderTools(): string {
  const slots: ToolSlot[] = ['pickaxe', 'axe'];
  const forge: [number, string][] = []; // [tier, row]: forged next, sorted by tier under the tools you have
  const owned = slots.map((slot) => {
    const t = state.tools[slot];
    const name = `${TOOL_TIERS[t.tier]} ${TOOL_NAMES[slot].toLowerCase()}${t.plus ? ` +${t.plus}` : ''}`;
    const up = toolUpgradeInfo(state, slot);
    const h = `<div class="row"><div><div class="name">${gi(slot === 'pickaxe' ? 'pickaxe' : 'axe')} ${name}</div>
      <div class="meta">Power ×${toolPower(toolRung(t.tier), t.plus).toFixed(3)}${up.lock ? '' : `, next ×${toolPower(toolRung(t.tier), t.plus + 1).toFixed(3)}`}</div>
      ${up.lock ? '' : `<div class="meta"><span class="cost">${costHtml(up.cost)}</span></div>`}
      ${up.lock && t.tier > 0 ? `<div class="lock">${up.lock}</div>` : ''}</div>
      ${t.tier > 0 ? btn(`upg:${slot}`, `Upgrade to +${t.plus + 1}`, { disabled: !!up.lock || !canAfford(state, up.cost) }) : ''}</div>`;
    const next = t.tier + 1;
    const toolGate = next <= METALS.length && state.buildings.anvil ? moreToLearn([['smithing', METALS[next - 1].level]]) : null;
    if (toolGate) forge.push([next, toolGate]);
    else if (next <= METALS.length) {
      const lock = toolCraftLock(state, slot, next);
      // Behind the last age's project: a hint, never the next metal's name (2026-12-05).
      if (lock && next >= 2 && !state.trials.includes(METALS[next - 2].id)) { forge.push([next, ageRow(METALS[next - 2].id)]); return h; }
      const cost = toolCraftCost(next);
      const carry = carriedPlus(state, slot, next); // starts as fast as the one it replaces
      forge.push([next, `<div class="row"><div><div class="name">Forge a ${TOOL_TIERS[next]} ${TOOL_NAMES[slot].toLowerCase()}${carry ? ` +${carry}` : ''}</div>
        <div class="meta">Power ×${toolPower(toolRung(next), carry).toFixed(3)}${carry ? ` · as fast as your +${t.plus}` : ''}${slot === 'pickaxe' && toolRung(next) <= AREAS.length ? ` · full speed ${areaPlace(toolRung(next))}` : ''}</div>
        <div class="meta"><span class="cost">${costHtml(cost)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
        ${btn(`tool:${slot}:${next}`, 'Forge', { disabled: !!lock || !canAfford(state, cost), primary: !lock && canAfford(state, cost) })}</div>`]);
    }
    return h;
  }).join('');
  const rows = owned + learnLast(forge.sort((a, b) => a[0] - b[0]).map(([, h]) => h));
  const packs = nextLockedOnly(PACKS.filter((p) => p.cost && packLock(state, p.id) !== 'Owned'), (p) => !!packLock(state, p.id)).slice(0, 2).map((p) => {
    const lock = packLock(state, p.id);
    const gate = lock ? moreToLearn([['smithing', p.smithing], ['crafting', p.crafting], ['construction', p.construction]]) ?? lockTeaser(lock) : null;
    if (gate) return gate;
    return `<div class="row"><div><div class="name">${gi('pack')} ${p.name} (carry ${p.carry})</div>
      <div class="meta"><span class="cost">${costHtml(p.cost!)}</span></div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`pack:${p.id}`, 'Make', { disabled: !!lock || !canAfford(state, p.cost!), primary: !lock && canAfford(state, p.cost!) })}</div>`;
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
      <div class="meta">Fishing speed ×${tackleMult(state.tackle).toFixed(2)}${tk.metal ? `, next ×${tackleMult(state.tackle + 1).toFixed(2)}` : ''} · ${belt.map((t) => t.name).join(', ')}</div>
      <div class="tackle-dots" aria-hidden="true">${dots}</div>
      ${tk.metal && !tk.lock ? `<div class="meta"><span class="cost">${costHtml(tk.cost)}</span></div>` : ''}
      ${tk.lock && tk.lock !== 'Maxed' ? `<div class="lock">${tk.metal ? `${tk.metal.name} tackle: ` : ''}${tk.lock}</div>` : ''}</div>
      ${tk.metal ? btn('tackle', `Upgrade to +${state.tackle + 1}`, { disabled: !!tk.lock || !canAfford(state, tk.cost) }) : ''}</div>`;
  }
  const fishTools = tackle + FISH_TOOLS.map((t) => {
    const lock = fishToolLock(state, t.id);
    if (lock === 'Owned') return '';
    const gate = lock ? moreToLearn([['smithing', t.smithing]]) ?? (t.trial && !state.trials.includes(t.trial) ? ageRow(t.trial) : lockTeaser(lock)) : null;
    if (gate) { if (fishGated) return ''; fishGated = true; return gate; } // only the nearest one
    const ok = !lock && canAfford(state, t.cost);
    return `<div class="row"><div><div class="name">${gi('rod')} ${t.name}</div><div class="cost">${costHtml(t.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`fishtool:${t.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
  }).join('');
  return `<div class="rows">${section('tools', 'Tools', rows)}${state.buildings.dock ? section('fishtools', 'Fishing tool belt', learnLastHtml(fishTools)) : ''}${packs ? section('packs', 'Packs', learnLastHtml(packs)) : ''}</div>`;
}

/** A building you haven't built: one line while it's locked (what it is in the tooltip), the full card once you can. */
export function buildRow(x: (typeof BUILDINGS)[number]): string {
  const lock = buildingLock(state, x.id);
  const ok = !lock && canAfford(state, x.cost);
  if (lock) return `<div class="row slim${nc(`bld:${x.id}`)}" title="${x.desc}"><div><div class="name">${x.name}${nt(`bld:${x.id}`)} <span class="lock">· ${lock}</span></div></div></div>`;
  return `<div class="row${nc(`bld:${x.id}`)}"><div><div class="name">${x.name}${nt(`bld:${x.id}`)}</div><div class="meta">${x.desc}</div>
    <div class="cost">${costHtml(x.cost)}</div></div>
    ${btn(`build:${x.id}`, 'Build', { disabled: !ok, primary: ok })}</div>`;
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
    const cost = buildingLevelCost(n);
    const lock = buildingLevelLock(state, x.id);
    if (lock === 'Maxed') return `<div class="row slim"><div><div class="name">${x.name} <span class="meta">· level ${n}, the top</span></div>
      <div class="meta">${BUILDING_WORK[x.id]} ${pct(n)} faster</div></div></div>`;
    return `<div class="row slim"><div><div class="name">${x.name} <span class="meta">· level ${n}</span></div>
      <div class="meta">${n ? `${BUILDING_WORK[x.id]} ${pct(n)} faster → ${pct(n + 1)}` : `${BUILDING_WORK[x.id]} ${pct(1)} faster at level 1`}</div>
      <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`blvl:${x.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  };
  // The Farm's Fertilised beds (2026-12-03) sit under its level.
  const buildingRows = levelled.map((x) => levelRow(x) + (x.id === 'plot' ? fertileRow() : '')).join('');
  const storehouse = campPools().map(([p, name]) => {
    const n = state.storehouse[p];
    const cost = storehouseCost(p, n);
    // One short row each (2026-12-01): name, level and what the next level holds, then the cost.
    return `<div class="row slim${nc(`store:${p}`)}"><div><div class="name">${name} <span class="meta">· level ${n} · ${fmt(storageCap(n))} → ${fmt(storageCap(n + 1))} each</span>${nt(`store:${p}`)}</div>
      <div class="cost">${costHtml(cost)}</div></div>
      ${btn(`store:${p}`, 'Upgrade', { disabled: !canAfford(state, cost) })}</div>`;
  }).join('');
  const vehicles = campCart() ? renderVehicles() : '';
  // The next building whose materials you haven't held yet: a nudge, not a plan.
  const nextHidden = BUILDINGS.find((x) => !state.buildings[x.id] && !state.revealed.includes(`bld:${x.id}`) && (!x.requires || state.buildings[x.requires]));
  const missing = nextHidden ? (Object.keys(nextHidden.cost) as ItemId[]).filter((k) => !heldAll({ [k]: 1 })).map((k) => ITEMS[k].name.toLowerCase()) : [];
  // Only when you could get every missing item now: a teaser listing things you can't make yet is no use.
  const gettable = (k: ItemId) => have(state, k) > 0 || RECIPES.some((r) => (r.outputs[k] ?? 0) > 0 && !recipeLock(state, r)) || NODES.some((n) => n.item === k && !nodeLock(state, n));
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
    ['storage', 'Storage', storehouse ? `<div class="section-label">Storehouse capacity</div>${storehouse}` : ''],
    ['tools', 'Tools', `${renderTools()}${vehicles}`],
  ];
  const shown = pages.filter(([, , html]) => html.trim());
  const cur = shown.some(([id]) => id === ui.campTab) ? ui.campTab : 'build';
  const tabs = tabGrid(shown.map(([id, label]) => ({ id, label, act: `ctab:${id}`, on: id === cur, dot: id !== cur && hasNew((v) => v === `build:${id}`) })));
  return `${tabs}<div class="rows">${shown.find(([id]) => id === cur)?.[2] ?? ''}</div>`;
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
    <div class="cost">${costHtml(HANDCART.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    <div class="job-btns">${mine}${btn('cart', 'Build', { disabled: !ok, primary: ok })}</div></div>${oxcartRow()}`;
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
    <div class="cost">${costHtml(OXCART.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${btn('oxcart', 'Build', { disabled: !ok, primary: ok })}</div>`;
}

/** Fertilised beds (2026-12-03): crops grow 3% faster a level, paid in bonemeal and old crops. */
function fertileRow(): string {
  const n = state.fertile ?? 0;
  const pctG = (k: number) => `${Math.round(FERTILE_STEP * k * 100)}%`;
  if (n >= FERTILE_MAX) return `<div class="row slim"><div><div class="name">Fertilised beds <span class="meta">· level ${n}, the top</span></div>
    <div class="meta">Crops grow ${pctG(n)} faster</div></div></div>`;
  const cost = fertileCost(n);
  const lock = fertileLock(state);
  return `<div class="row slim"><div><div class="name">Fertilised beds <span class="meta">· level ${n}</span></div>
    <div class="meta">${n ? `Crops grow ${pctG(n)} faster → ${pctG(n + 1)}` : `Crops grow ${pctG(1)} faster at level 1`}</div>
    <div class="cost">${costHtml(cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
    ${btn('fertile', 'Dig in', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
}

export function renderWorkshop(): string {
  if (!state.projects.includes('workshop')) return '';
  const rows = WORKSHOP_TRACKS.map((t) => {
    const n = state.workshop[t.id];
    const lock = workshopLock(state, t.id);
    const cost = workshopCost(t.id, n);
    const step = WORKSHOP_STEP * 100;
    const now = t.id === 'mentors' ? `+${(n * step).toFixed(1)} points` : `+${(n * step).toFixed(1)}%`;
    return `<div class="row"><div><div class="name">${t.name} · level ${n}</div>
      <div class="meta">${t.effect}: ${now}, +${step} per level</div>${lock === 'Maxed' ? '' : `<div class="cost">${costHtml(cost)}</div>`}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${btn(`workshop:${t.id}`, 'Upgrade', { disabled: !!lock || !canAfford(state, cost) })}</div>`;
  }).join('');
  return `<div class="section-label">Workshop</div>${rows}`;
}
