// The Work tab: each skill's page (gathering, smithing, farming, cooking, crafting, herblore, magic, combat) and exploring.
import { choice } from './choice';
import { ic, gi } from './icons';
import { altarCost, ENEMIES, gearItem, strapCost, ENCHANT_TARGETS, BUFFS, BUFF_TIERS, RINGS, RING_PLUS_STEP, RingId, BUILDINGS, BuildingId, CROPS, DISHES, GEAR_PIECES, bedCost, maxBeds, ITEMS, itemName, METALS, NODES, PoolId, RECIPES, RecipeDef, TOOL_NAMES, TOOL_TIERS, ToolSlot, EnchantTarget, ItemId, MAGMA, FRENZY, TROLL_FAT , buffTierLevel, type DishDef } from '../core/data';
import { UNDER_TIER_PENALTY, cropFound, cropToolTier, hoeLock, hoeShort, biting, altarReady, altarLock, strapLock, found, enchantBonus, enchantLock, magicTier, rawOfTier, buffDrain, ringLock, ringUpgradeLock, bedLock, bedReadyAt, cookLock, cookShort, cookTime, cropById, buildingLock, canAfford, plotCrop, gatherTime, gatherYield, have, MIN_ACTION_S, floorMult, level, withArticle, nodeLock, recipeLock, trialProgress, tiersShort, setAltar, setBuff, setBedCrop, log, neededToolTier } from '../core/engine';
import { cookXp, gatherXp } from '../core/formulas';

import { DISCOVERIES, areaName, canFind, discovered, expedition, exploreLock, exploredCount, foraging, knownAreas } from '../core/explore';
import { STYLES, areaMetal, armourShort, bossReadyLevel, combatLevel, foods, dishHeal, equipLock, fightLock, hitChance, maxHit, maxHp, theirHitChance, theirHitChanceInSet, Style } from '../core/combat';
import { SKILL_BUILDING, VAGUE, btn, costHtml, fmt, pctBonus, isActive, lcFirst, learnLast, learnLastHtml, lockTeaser, moreToLearn, teaser, exploreTeaser, ageRow, findHint, iconAmounts, nextLockedOnly, optToggle, opts, recipeRow, section } from './helpers';
import { nc, nt, skillOpen } from './reveals';
import { skillHead } from './skills';
import { POOL_NAMES, state, ui } from './store';
import { cookInputs, dishBurn, ringPlusCost_ } from '../core/engine';
import { jobTitleFor } from './tab-crew';
export function renderGather(skill: 'mining' | 'woodcutting' | 'fishing'): string {
  if (skill === 'fishing' && !state.buildings.dock) {
    const lock = buildingLock(state, 'dock');
    return `<div class="rows"><p class="hint">Build a Dock to start Fishing${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  // Replaced spots fold away (2026-12-01): a spot goes in a closed section at the foot only once a better spot
  // for the same item is open to you (pines once the old hill pines are, the salmon run once the river mouth is),
  // and your tool works it at full speed (no one-tier-low penalty).
  const open = NODES.filter((n) => n.skill === skill && !nodeLock(state, n) && tiersShort(state, n) === 0);
  const older = (n: (typeof NODES)[number]) => !nodeLock(state, n) && !isActive('gather', n.id)
    && open.some((m) => m.item === n.item && m.rung > n.rung);
  const group = (list: (typeof NODES)[number][]) =>
    list.map((n) => {
      const lock = nodeLock(state, n);
      if (lock) {
        // Not found yet (standardised 2026-12-05): the level it needs, else where to explore, else keep going.
        if (lock.startsWith('Not found yet') && !canFind(state, n.id)) return moreToLearn([[n.skill, n.level]]) ?? teaser(VAGUE);
        if (lock.startsWith('Not found yet')) return exploreTeaser(n.rung);
        // Found but not yet usable: show what it is, where, and what it needs.
        return `<div class="row unknown"><div><div class="name">${ic(n.item)} ${n.name} <span class="meta">· ${areaName(n.rung)}</span></div><div class="lock">${lock}</div></div></div>`;
      }
      const active = isActive('gather', n.id);
      const t = gatherTime(state, n);
      const slow = !lock && tiersShort(state, n) === 1
        ? `<div class="warn">×${UNDER_TIER_PENALTY} slower: your ${TOOL_NAMES[n.tool as ToolSlot].toLowerCase()} is one tier low. ${withArticle(TOOL_TIERS[neededToolTier(n)])[0].toUpperCase()}${withArticle(TOOL_TIERS[neededToolTier(n)]).slice(1)} one gathers at full speed.</div>`
        : '';
      const frenzy = state.job?.kind === 'gather' && state.job.node === n.id && state.job.frenzy && biting(state, n);
      const bite = n.bite ? (frenzy ? ' · <span class="good">frenzy!</span>' : biting(state, n) ? ' · <span class="good">biting now</span>' : '') : '';
      // Everything that used to be hover-only is on the row (2026-12-06: phones can't hover): XP each, and yield past 100%.
      const y = gatherYield(state, n) * (t < MIN_ACTION_S ? floorMult(t) : 1);
      const meta = `Level ${n.level} · ${t < MIN_ACTION_S ? MIN_ACTION_S.toFixed(1) : t.toFixed(1)} s · ${gatherXp(n).toFixed(1)} XP${y > 1.005 ? ` · ${pctBonus(y)} yield` : ''}${bite}`;
      const tip = `${areaName(n.rung)} · ${gatherXp(n).toFixed(1)} XP each · yield ×${gatherYield(state, n).toFixed(3)}${n.bite ? ` · bites best in the ${n.bite.toLowerCase()}` : ''}`;
      return `<div class="row slim${active ? ' active' : ''}${nc(`node:${n.id}`)}" title="${tip}"><div><div class="name">${ic(n.item)} ${n.name}${nt(`node:${n.id}`)}</div>
        <div class="meta">${meta}</div>${lock ? `<div class="lock">${lock}</div>` : slow}</div>
        ${active ? btn('stop', 'Stop') : btn(`gather:${n.id}`, 'Gather', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  // Training trade-off: drop as you go (more XP, no items) or haul home. A small switch at the foot of the list.
  const j = state.job;
  const auto = !state.dropMode && j?.kind === 'gather' && !!j.dropping && NODES.find((n) => n.id === j.node)?.skill === skill;
  const seg = (on: boolean, label: string, tip: string) => `<button class="seg${on ? ' on' : ''}" data-act="${on ? 'noop' : 'dropmode'}" title="${tip}">${label}</button>`;
  const drop = `<div class="pack-mode"><span class="segs">${seg(!state.dropMode, `${gi('pack')} Haul home`, 'Fill your pack and carry it home.')}${seg(state.dropMode, `${gi('drop')} Drop as you go`, 'Drop what you gather and never walk home: more XP, nothing to keep.')}</span>
    ${auto ? "<span class=\"meta\">Pack full, no room at home: dropping until there's room</span>" : state.dropMode ? '<span class="meta">More XP, nothing to keep</span>' : ''}</div>`;
  const shown = nextLockedOnly(NODES.filter((n) => n.skill === skill).sort((a, b) => a.level - b.level), (n) => !!nodeLock(state, n));
  const old = shown.filter(older);
  const oldHtml = old.length ? section(`older-${skill}`, `Replaced spots (${old.length})`, group(old), false) : '';
  // Silver lures (2026-12-04): a switch once you've had some, like the magma crystals at the furnace.
  const lures = skill === 'fishing' && state.bank.lures !== undefined
    ? optToggle('lures', state.useLures !== false, `${ic('lures')} Silver lures`, `More frenzies at bite time, and longer: 1 catch in ${Math.round(1 / FRENZY.lureChance)} starts one (not 1 in ${Math.round(1 / FRENZY.chance)}) and it lasts ${FRENZY.lureCatches} catches (not ${FRENZY.catches}). Each frenzy uses a lure.`, `${fmt(have(state, 'lures'))} left`)
    : '';
  return `<div class="rows">${group(shown.filter((n) => !older(n)))}${oldHtml}${opts(lures)}${drop}</div>`;
}

export function renderFarming(): string {
  if (!state.buildings.plot) {
    const lock = buildingLock(state, 'plot');
    return `<div class="rows"><p class="hint">Build the Farm to start Farming${lock ? `: ${lcFirst(lock)}` : ''}. It comes with 3 plots.</p></div>`;
  }
  const fl = level(state, 'farming');
  const beds = state.beds.map((b, i) => {
    const crop = cropById(b.crop);
    // Only crops you can grow now (and whatever is in the plot), so the list doesn't show what's ahead.
    // Grouped: food, then herbs, then crops for crafting (flax and hemp), each by level (2026-12-03).
    const cropGroup = (c: (typeof CROPS)[number]) => (c.use === 'Food' ? 0 : c.use === 'Potions' ? 1 : 2);
    const opts = CROPS.filter((c) => (fl >= c.level && cropFound(state, c.id)) || c.id === b.crop || c.id === b.next)
      .sort((x, y) => cropGroup(x) - cropGroup(y) || x.level - y.level)
      .map((c) => ({ value: c.id, label: c.name, icon: ic(c.id), note: hoeLock(state, c.id) ?? c.use, group: ['Food', 'Herbs', 'Crafting'][cropGroup(c)] }));
    // The hoe (2026-12-10): one tier low, harvesting is ×4; too low, the plot won't be sown.
    const hoeWarn = hoeLock(state, b.crop) ? `<div class="warn">${hoeLock(state, b.crop)} to sow ${lcFirst(itemName(b.crop, 2))}.</div>`
      : hoeShort(state, b.crop) === 1 ? `<div class="warn">×${UNDER_TIER_PENALTY} slower to harvest: your hoe is one tier low. ${withArticle(TOOL_TIERS[cropToolTier(b.crop)])[0].toUpperCase()}${withArticle(TOOL_TIERS[cropToolTier(b.crop)]).slice(1)} one harvests at full speed.</div>` : '';
    const ready = bedReadyAt(b);
    const status = b.plantedAt === null ? '<span class="meta">Empty</span>'
      : state.farmTime >= ready! ? `<span class="good">Ready: ${b.left} picks</span>`
        : `<span class="meta">Growing · <span data-bed-left="${i}"></span></span>`;
    const owner = b.owner !== undefined ? state.hirelings.find((h) => h.id === b.owner) : undefined;
    if (owner) { // a hireling's plot: they pick the crop for their job
      const want = plotCrop(state, owner.id);
      const job = owner.job ? jobTitleFor(owner.job) : 'no job';
      const who = owner.name.split(' ')[0];
      return `<div class="row slim" title="${who} picks this plot's crop for their job. Change their job on their card to change it."><div><div class="name">${ic(crop.id)} Plot ${i + 1} <span class="meta">· ${who}</span></div>
        <div class="meta io">${status} · ${want ? `for ${job.toLowerCase()}` : 'nothing to grow'}</div></div></div>`;
    }
    const next = b.next && b.plantedAt !== null ? `<div class="meta">Then ${lcFirst(itemName(b.next, 2))}</div>` : '';
    return `<div class="row"><div><div class="name">${ic(crop.id)} Plot ${i + 1} <span class="meta">· ${crop.name}</span></div><div>${status}</div>${next}${hoeWarn}</div>
      <div class="assign side">${choice(`crop:${i}`, `Crop for plot ${i + 1}`, b.next ?? b.crop, opts, (v) => { const err = setBedCrop(state, i, v as ItemId); if (err) log(state, err, Date.now()); })}</div></div>`;
  }).join('');
  const bl = bedLock(state);
  const bc = bedCost(state.beds.length);
  const tending = isActive('farm', '');
  return `<div class="rows">
    <div class="job-btns">${tending ? '<span class="meta">Tending the farm</span>' : btn('farm', 'Tend the farm', { primary: true })}</div>
    <div class="section-label">Plots (${state.beds.length} of ${maxBeds(fl)})</div>${beds}
    ${opts(found(state, 'bones') ? optToggle('bonemeal', state.useBonemeal, `${gi('bonemeal')} Bonemeal when planting`, 'A plot planted with bonemeal gives a little more.', `${fmt(have(state, 'bonemeal'))} left`) : '')}
    <div class="row"><div><div class="name">Dig a new plot</div><div class="cost">${bl === 'All 12 plots dug' ? '' : costHtml(bc)}</div>${bl ? `<div class="lock">${bl}</div>` : ''}</div>
      ${btn('bed', 'Dig', { disabled: !!bl || !canAfford(state, bc) })}</div>
    <div class="section-label">At the farm</div>${learnLast(RECIPES.filter((r) => r.skill === 'farming' && (!r.needsFound || found(state, r.needsFound))).sort((a, b) => a.level - b.level).map(recipeRow))}</div>`;
}

export function renderCooking(): string {
  if (!state.buildings.firepit && !state.buildings.kitchen) {
    const lock = buildingLock(state, 'firepit');
    return `<div class="rows"><p class="hint">Build a Firepit to start Cooking${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const row = (d: DishDef): string => {
    const lock = cookLock(state, d);
    const gate = lock && lock.startsWith('Needs Cooking') ? moreToLearn([['cooking', d.level]]) : null;
    if (gate) return gate;
    if (lock === 'Not found yet') return findHint(d.fish); // a fish you haven't found (2026-12-04)
    const short = lock ? null : cookShort(state, d);
    const active = isActive('cook', d.id);
    const pit = d.station === 'firepit';
    const burn = dishBurn(state, d);
    // Icons with amounts, like the smithing rows (2026-12-04; it was words): what's missing shows in red, the names
    // are in each icon's tooltip. The log is whichever wood you'd burn.
    const need = cookInputs(state, d);
    // Three lines (2026-12-04): the name and count, the ingredients, then time, burn and heal, each kept whole.
    const [burnTxt, burnTone] = burn > 0.3 ? ['burns often', 'warn'] : burn > 0.1 ? ['sometimes burns', ''] : burn > 0 ? ['rarely burns', ''] : ["doesn't burn", 'ok'];
    const stats = `<span>${cookTime(state, d).toFixed(1)} s</span><span>${cookXp(d.level, d.xpMult).toFixed(1)} XP</span><span class="${burnTone}">${burnTxt}</span><span>heals ${dishHeal(d.id)}</span>`;
    const tip = `Level ${d.level} · ${cookXp(d.level, d.xpMult).toFixed(1)} XP${pit ? ' · on the Firepit' : ''}`;
    return `<div class="row cook-row${active ? ' active' : ''}" title="${tip}"><div><div class="name">${ic(d.id)} ${ITEMS[d.id].name} <small class="meta have">have ${fmt(have(state, d.id))}</small></div>
      <div class="meta io">${iconAmounts(need, need, true)}</div><div class="meta cook-stats">${stats}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? btn('stop', 'Stop') : btn(`cook:${d.id}`, d.station === 'firepit' ? 'Grill' : 'Cook', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
  };
  // Two folding sections (2026-12-04): the Firepit grills fish, the Kitchen cooks meals (a fish and a crop).
  const list = (ds: DishDef[]) => learnLast(nextLockedOnly(ds, (d) => !!cookLock(state, d), (d) => d.level).map(row));
  const grill = section('cook-firepit', 'Firepit · grilled fish', list(DISHES.filter((d) => d.station === 'firepit')));
  const meals = state.buildings.kitchen ? section('cook-kitchen', 'Kitchen · meals', list(DISHES.filter((d) => d.station !== 'firepit'))) : '';
  // Troll fat (Hollowcrown): a greased pan can't burn a dish.
  const fat = found(state, 'trollFat')
    ? optToggle('fat', state.useFat, `${ic('trollFat')} Troll fat in the pan`, `One keeps the next ${TROLL_FAT.cooks} cooks from burning.`, `${fmt(have(state, 'trollFat'))} left${state.fatLeft > 0 ? ` · ${state.fatLeft} cooks on this one` : ''}`)
    : '';
  return `<div class="rows">${grill}${meals}${opts(fat)}</div>`;
}

export function renderSmithing(): string {
  if (!state.buildings.furnace) {
    const lock = buildingLock(state, 'furnace');
    return `<div class="rows"><p class="hint">Build a Furnace to start Smithing${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  // The kiln (2026-12-02): charcoal and bricks get their own section at the furnace, which you can fold away; the
  // furnace section is then just the metals, Bronze up.
  const KILN: ItemId[] = ['charcoal', 'bricks', 'fireClay', 'firebricks'];
  const isKiln = (r: RecipeDef) => KILN.some((k) => (r.outputs[k] ?? 0) > 0);
  const kilnRows = learnLast(nextLockedOnly(RECIPES.filter((r) => r.skill === 'smithing' && isKiln(r)).sort((a, b) => a.level - b.level), (r) => !!recipeLock(state, r)).map(recipeRow));
  const kiln = kilnRows ? section('smith-kiln', 'Kiln', kilnRows) : '';
  const at = (station: BuildingId, label: string) => {
    const rows = nextLockedOnly(RECIPES.filter((r) => r.skill === 'smithing' && r.station === station && r.group !== 'gear' && !isKiln(r)).sort((a, b) => a.rung - b.rung || a.level - b.level), (r) => !!recipeLock(state, r));
    // Every metal in one list, Bronze up (2026-12-03: the "Older metals" fold went; the sections do that job now).
    return rows.length ? section(`smith-${station}`, label, learnLast(rows.map(recipeRow))) : '';
  };
  // Gear: finished trials fold into one line; locked metals show only the next one.
  const metals = nextLockedOnly(METALS, (m) => !!m.level && !!recipeLock(state, RECIPES.find((r) => r.id === `gear-${m.id}-weapon`)!));
  const gear = metals.map((m) => {
    const recipes = RECIPES.filter((r) => r.group === 'gear' && r.id.startsWith(`gear-${m.id}-`) && !r.id.endsWith('-rough'));
    const lock = recipeLock(state, recipes[0]);
    if (lock && level(state, 'smithing') < recipes[0].level) return recipeRow(recipes[0]); // "More to learn"
    if (lock && m.id !== 'bronze' && recipes[0].trial && !state.trials.includes(recipes[0].trial)) return ageRow(recipes[0].trial); // don't name the next metal (2026-12-04)
    if (lock) return lockTeaser(lock);
    if (trialProgress(state, m.id) >= GEAR_PIECES.length) return section(`gear-${m.id}`, `${m.name} gear · full set made`, recipes.map(recipeRow).join(''), false);
    const n = trialProgress(state, m.id);
    return section(`gear-${m.id}`, `${m.name} gear · ${n} of ${GEAR_PIECES.length} forged`, recipes.map(recipeRow).join(''));
  }).join('');
  // Magma crystals (the Ashen Steps): like bonemeal, but for the furnace.
  const crystals = found(state, 'magmaCrystal')
    ? optToggle('crystals', state.useCrystals, `${ic('magmaCrystal')} Magma crystals`, `One keeps the furnace hot for ${MAGMA.smelts} smelts, 1.5× as fast.`, `${fmt(have(state, 'magmaCrystal'))} left${state.crystalHeat > 0 ? ` · ${state.crystalHeat} smelts on this one` : ''}`)
    : '';
  // Once you've mined coal: burn it in the Bronze and Iron age recipes too, so there's one fuel to keep stocked.
  const coal = (state.tally.coal ?? 0) > 0 || have(state, 'coal') > 0
    ? optToggle('coalfuel', !!state.coalFuel, `${ic('coal')} Coal instead of charcoal`, 'For bronze, iron and silver bars and bricks: one coal in place of each charcoal.')
    : '';
  return `<div class="rows">${kiln}${at('furnace', 'Furnace')}${at('anvil', 'Anvil')}
    ${gear}${opts(coal, crystals)}</div>`;
}

export function renderCrafting(): string {
  if (!state.buildings.bench) {
    const lock = buildingLock(state, 'bench');
    return `<div class="rows"><p class="hint">Build the Bench to start Crafting${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const recipes = nextLockedOnly(RECIPES.filter((r) => r.skill === 'crafting' && (!r.needsFound || found(state, r.needsFound))), (r) => !!recipeLock(state, r), (r) => r.level).map(recipeRow);
  const rings = nextLockedOnly(RINGS, (r) => !state.rings[r.id] && !!ringLock(state, r.id)).map((r) => {
    const made = state.rings[r.id];
    const worn = state.ringOn === r.id;
    const eff = r.base * (1 + 0.05 * (made?.plus ?? 0));
    if (!made) {
      const lock = ringLock(state, r.id);
      if (lock) return lockTeaser(lock); // never the ring's name (2026-12-05)
      const ok = !lock && canAfford(state, r.cost);
      return `<div class="row"><div><div class="name">${gi('ring')} ${r.name}</div><div class="meta">+${(r.base * 100).toFixed(1)}% ${r.effect} · Crafting ${r.crafting}</div>
        <div class="cost">${costHtml(r.cost)}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>${btn(`ring:${r.id}`, 'Make', { disabled: !ok, primary: ok })}</div>`;
    }
    const up = ringUpgradeLock(state, r.id);
    const upCost = ringPlusCost_(state, r, made.plus);
    return `<div class="row${worn ? ' active' : ''}"><div><div class="name">${gi('ring')} ${r.name}${made.plus ? ` +${made.plus}` : ''}${worn ? ' <span class="good">Worn</span>' : ''}</div>
      <div class="meta">+${(eff * 100).toFixed(1)}% ${r.effect}${up ? '' : ` → +${((eff + r.base * RING_PLUS_STEP) * 100).toFixed(1)}%`}</div>
      ${up ? '' : `<div class="cost">${costHtml(upCost)}</div>`}</div>
      <div class="job-btns">${worn ? '' : btn(`wear:${r.id}`, 'Wear', { primary: true })}${btn(`ringup:${r.id}`, 'Upgrade', { disabled: !!up || !canAfford(state, upCost) })}</div></div>`;
  }).join('');
  const sl = strapLock(state);
  const straps = found(state, 'boarHide') || state.straps > 0
    ? `<div class="section-label">Pack straps</div><div class="row"><div><div class="name">${gi('straps')} Leather straps${state.straps ? ` ×${state.straps}` : ''}</div>
      <div class="meta">Each one helps your pack carry a little more.</div>${sl === 'Top level' ? '' : `<div class="cost">${costHtml(strapCost(state.straps))}</div>`}${sl && sl !== 'Top level' ? `<div class="lock">${sl}</div>` : ''}</div>
      ${sl === 'Top level' ? '<span class="good">Top level</span>' : btn('strap', 'Upgrade', { disabled: !!sl || !canAfford(state, strapCost(state.straps)) })}</div>` : '';
  return `<div class="rows">${learnLast(recipes)}
    <div class="section-label">Rings</div>${learnLastHtml(rings)}${straps}</div>`;
}

export function renderMagic(): string {
  if (!state.buildings.sanctum) {
    const lock = buildingLock(state, 'sanctum');
    return `<div class="rows"><p class="hint">Build the Sanctum to start Magic${lock ? `: ${lcFirst(lock)}` : ''}. It takes firebricks, titanium gears, a cut sapphire and a Hauler's Ring, which is set into the altar.</p></div>`;
  }
  const maxTier = magicTier(state);
  if (ui.enchTier > maxTier) ui.enchTier = maxTier;
  const owned = ENCHANT_TARGETS.filter((t) => !t.id.startsWith('ring:') || !!state.rings[t.id.slice(5) as RingId] || (state.enchant[t.id] ?? 0) > 0);
  if (!owned.some((t) => t.id === ui.enchTarget)) ui.enchTarget = owned[0].id;
  const targets = choice('ench:target', 'Enchant target', ui.enchTarget, owned.map((t) => ({ value: t.id, label: t.name, icon: gi('sparkle'), note: `+${(enchantBonus(state, t.id) * 100).toFixed(1)}% ${t.effect}` })), (v) => { ui.enchTarget = v as EnchantTarget; });
  const pools = choice('ench:pool', 'Spend from', ui.enchPool, (Object.keys(POOL_NAMES) as PoolId[]).map((p) => ({ value: p, label: POOL_NAMES[p] })), (v) => { ui.enchPool = v as PoolId; });
  const tiers = choice('ench:tier', 'Tier to spend', String(ui.enchTier), Array.from({ length: maxTier }, (_, i) => ({ value: String(i + 1), label: `Tier ${i + 1}` })), (v) => { ui.enchTier = Number(v); });
  const lock = enchantLock(state, ui.enchTarget, ui.enchPool, ui.enchTier);
  const stock = rawOfTier(state, ui.enchPool, ui.enchTier).map((x) => `${fmt(x.have)} ${itemName(x.item, Math.floor(x.have)).toLowerCase()}`).join(', ') || 'nothing of this tier';
  const active = state.job?.kind === 'enchant';
  const list = owned.map((t) => {
    const E = state.enchant[t.id] ?? 0;
    const pct = (enchantBonus(state, t.id) * 100).toFixed(1);
    return `<div class="row"><div><div class="name">${gi('sparkle')} ${t.name}</div><div class="meta">Enchantment ${E.toFixed(1)} · +${pct}% ${t.effect} (up to +${t.cap * 100}%)</div></div></div>`;
  }).join('');
  return `<div class="rows">
    <div class="row"><div>
      <div class="assign">Target ${targets}</div>
      <div class="assign">Spend ${pools} ${tiers}</div>
      <div class="meta">You have ${stock}.</div>${lock ? `<div class="lock">${lock}</div>` : ''}
      ${found(state, 'lurkerScale') ? `<div class="job-btns">${btn('scale', ui.enchScale ? `Setting lurker scales: on (${fmt(have(state, 'lurkerScale'))})` : 'Set a lurker scale in each: off', { primary: ui.enchScale })}</div>` : ''}</div>
      ${active ? '<span class="meta">Enchanting</span>' : btn('enchant', 'Enchant', { disabled: !!lock, primary: !lock })}</div>
    <div class="row${altarReady(state) ? ' active' : ''}"><div><div class="name">${gi('candle')} Overflow altar</div>
      <div class="meta">Raw items the Storehouse can't hold are drawn into the altar instead of lost, if you can channel their tier. It's weaker than enchanting by hand and teaches you nothing.</div>
      <div class="assign">Feeds ${choice('altar', 'The altar feeds', state.altar ?? '', [{ value: '', label: 'Nothing', note: 'Overflow is lost' }, ...owned.map((t) => ({ value: t.id, label: t.name, icon: gi('sparkle') }))], (v) => { setAltar(state, v === '' ? null : v as EnchantTarget); })}</div>
      ${state.altar && !altarReady(state) ? '<div class="lock">Make that ring first</div>' : ''}${state.altarItems >= 1 ? `<div class="meta">Drawn in so far: ${fmt(state.altarItems)} items.</div>` : ''}
      ${altarRow()}</div>${altarLock(state) === 'Top level' ? '' : btn('altarup', 'Upgrade', { disabled: !!altarLock(state) || !canAfford(state, altarCost(state.altarLevel)) })}</div>
    <div class="section-label">Enchantments</div>${list}</div>`;
}

export function altarRow(): string {
  const lock = altarLock(state);
  const lv = state.altarLevel ? `<div class="meta">Attuned ${'I II III IV V'.split(' ')[state.altarLevel - 1]}.</div>` : '';
  if (lock === 'Top level') return `${lv}<div class="meta">Fully attuned.</div>`;
  return `${lv}<div class="cost">Attune: ${costHtml(altarCost(state.altarLevel))}</div>${lock ? `<div class="lock">${lock}</div>` : ''}`;
}

export function renderCombat(): string {
  const hpMax = maxHp(state);
  const styles = choice('style', 'Combat style', state.style, STYLES.map((st) => ({ value: st.id, label: st.name, note: `Trains ${st.trains}` })), (v) => { state.style = v as Style; });
  // Worn gear on one line of icons, head to toe (names in the tooltips); anything better waiting on a level below it.
  const order = ['Weapon', 'Helm', 'Body', 'Shield'] as const;
  const worn = order.map((slot) => {
    const m = state.equip[slot];
    return m ? `<span class="amt" title="${ITEMS[gearItem(m, slot)].name}">${ic(gearItem(m, slot))}</span>` : `<span class="meta" title="No ${slot.toLowerCase()} yet">no ${slot.toLowerCase()}</span>`;
  }).join(' ');
  const waiting = order.map((slot) => {
    const cur = state.equip[slot];
    const w = [...METALS].reverse().find((m) => have(state, gearItem(m.id, slot)) >= 1 && m.rung > (cur ? METALS.find((x) => x.id === cur)!.rung : 0));
    const lock = w ? equipLock(state, slot, w.id) : null;
    return w && lock ? `${ITEMS[gearItem(w.id, slot)].name.toLowerCase()}: ${lock.toLowerCase()}` : '';
  }).filter(Boolean);
  // Food as icons with counts; what each heals is in the tooltip.
  const foodIcons = foods().filter((f) => have(state, f) >= 1)
    .map((f) => `<span class="amt" title="${ITEMS[f].name}, heals ${dishHeal(f)}">${fmt(have(state, f))} ${ic(f)}</span>`).join(' ');
  const armed = !!state.equip.Weapon;
  const areas = nextLockedOnly(ENEMIES, (e) => !!fightLock(state, e.area) && fightLock(state, e.area) !== 'Wield a weapon first').map((e) => {
    const raw = fightLock(state, e.area);
    const lock = raw === 'Wield a weapon first' ? null : raw; // without a weapon, one notice at the top says so
    // An area you can't reach yet isn't named (2026-12-04: it said "explore Bluewater Isle" before the ferry).
    const reach = knownAreas(state).includes(e.area);
    if (lock) return reach ? lockTeaser(lock, e.area) : teaser(VAGUE);
    const active = isActive('fight', String(e.area));
    const tip = `You hit ${Math.round(hitChance(state, e) * 100)}% of the time; they hit you ${Math.round(theirHitChance(state, e) * 100)}% of the time`;
    // Armour for the area (2026-12-14): what its own metal would bring their hits down to, until you're wearing it all.
    const m = areaMetal(e.area);
    const armourLine = armourShort(state, e.area) > 0 ? `<div class="meta warn">Full ${m.name.toLowerCase()} armour${level(state, 'defence') < m.level ? ` (Defence ${m.level})` : ''} would cut that to ${Math.round(theirHitChanceInSet(state, e) * 100)}%.</div>` : '';
    // Slim like the other rows: the boss is a short tag, its name in the tooltip.
    const boss = state.bosses[e.area] ? ` · <span class="good" title="Beat ${e.boss}${state.bosses[e.area] > 1 ? ` ×${state.bosses[e.area]}` : ''}">boss beaten</span>` : '';
    return `<div class="row slim${active ? ' active' : ''}" title="${tip}"><div><div class="name">${gi('combat')} ${e.name}</div><div class="meta io">Level ${e.level} · ${areaName(e.area)} · hits up to ${e.maxHit}${boss}</div><div class="meta">You hit ${Math.round(hitChance(state, e) * 100)}% of the time, they hit ${Math.round(theirHitChance(state, e) * 100)}%</div>${armourLine}${!state.bosses[e.area] && Math.min(level(state, 'attack'), level(state, 'defence')) < bossReadyLevel(e.area) ? `<div class="meta">Its boss is a hard fight below Attack and Defence ${bossReadyLevel(e.area)}.</div>` : ''}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? btn('stop', 'Stop') : btn(`fight:${e.area}`, 'Fight', { disabled: !!lock || !armed, primary: !lock && armed })}</div>`;
  }).join('');
  // Compact: one line each for style, gear and food (2026-12-01).
  const noFood = `No food in the Storehouse. Cook something${state.discovered.includes('enemy:1') ? ', or forage Kettle Hollow for wild berries' : ''}, or you'll head home whenever you're hurt.`;
  return `<div class="rows">
    <div class="board-head"><span>${gi('combat')} Combat level ${combatLevel(state)} · HP ${Math.round(state.hp)}/${hpMax}${armed ? ` · max hit ${maxHit(state)}` : ''}</span></div>
    ${armed ? '' : '<div class="lock">Wield a weapon to fight.</div>'}
    <div class="row combat-kit"><div>
      <div class="kit-line"><span class="meta">Style</span>${styles}</div>
      <div class="kit-line"><span class="meta">Gear</span><span class="kit-icons">${worn}</span></div>
      ${waiting.length ? `<div class="meta">Waiting: ${waiting.join('; ')}</div>` : ''}
      <div class="kit-line"><span class="meta">Food</span>${foodIcons ? `<span class="kit-icons" title="You take up to half your pack">${foodIcons}</span>` : `<span class="meta">${noFood}</span>`}</div>
    </div></div>
    <div class="section-label">Areas</div>${areas}</div>`;
}

export function renderHerblore(): string {
  if (!state.buildings.still) {
    const lock = buildingLock(state, 'still');
    return `<div class="rows"><p class="hint">Build the Still to start Herblore${lock ? `: ${lcFirst(lock)}` : ''}. Grow Glimmerleaf on the farm from Farming 10.</p></div>`;
  }
  const hl = level(state, 'herblore');
  const brews = learnLast(RECIPES.filter((r) => r.skill === 'herblore' && (!r.needsFound || found(state, r.needsFound))).sort((a, b) => a.level - b.level).map(recipeRow));
  // Buffs open one by one over Herblore 1 to 30; the next locked one shows as More to learn (2026-12-02).
  const openBuffs = BUFFS.filter((b) => (b.id !== 'fury' || found(state, 'goblinEar')) && hl >= b.herblore);
  const nextBuff = BUFFS.find((b) => (b.id !== 'fury' || found(state, 'goblinEar')) && hl < b.herblore);
  const buffs = openBuffs.map((b) => {
    const cur = state.buffs[b.id];
    const opts = [{ value: '', label: 'Off' }, ...BUFF_TIERS.map((t, i) => ({ value: String(i), label: `Tier ${'I II III IV'.split(' ')[i]}: +${t.effect * 100}%`, note: `${t.perHour} dose${t.perHour > 1 ? 's' : ''} an hour`, ok: hl >= buffTierLevel(b.id, i) || i === cur }))
      .filter((o) => o.ok).map(({ ok: _ok, ...o }) => o)]; // only tiers your Herblore can brew
    // The next tier, so there's always something to work towards (2026-12-02).
    const nextTier = b.tiers.findIndex((lv) => hl < lv);
    const next = nextTier > 0 ? ` · tier ${'I II III IV'.split(' ')[nextTier]} at ${b.tiers[nextTier]}` : '';
    // Slim (2026-12-01): name and effect on one line, the tier picker beside it.
    return `<div class="row slim${cur !== undefined ? ' active' : ''}"><div><div class="name">${gi('potion')} ${b.name}</div><div class="meta io">${b.effect}${next}</div></div>
      ${choice(`buff:${b.id}`, `${b.name} buff`, cur === undefined ? '' : String(cur), opts, (v) => { const err = setBuff(state, b.id, v === '' ? null : Number(v)); if (err) log(state, err, Date.now()); }, 'Off')}</div>`;
  }).join('');
  const drain = buffDrain(state);
  return `<div class="rows">
    <div class="board-head"><span>${gi('potion')} ${fmt(have(state, 'doses'))} doses</span><span class="meta">${drain ? `using ${fmt(drain)} an hour` : 'no buffs on'}</span></div>
    ${brews}<div class="section-label">Buffs</div>${buffs}${nextBuff ? moreToLearn([['herblore', nextBuff.herblore]]) ?? '' : ''}</div>`;
}

/** Exploring: each known area, how much of it you've found, and a button to explore it. */
export function renderExplore(): string {
  const active = state.job?.kind === 'explore' ? state.job.area : null;
  const rows = knownAreas(state).map((a) => {
    const [f, t] = exploredCount(state, a);
    const lock = exploreLock(state, a);
    const forage = foraging(state, a);
    const food = foods().reduce((n, f) => n + Math.floor(have(state, f)), 0);
    // Slim rows (2026-12-02): what you've found as icons (names in the tooltips), and the rest in the row's tooltip.
    const trek = expedition(state, a) ? ` · 1 food a stretch, ${fmt(food)} left` : '';
    const found = DISCOVERIES[a].filter((d) => discovered(state, d.id));
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
    const icons = found.map((d) => {
      const n = NODES.find((x) => x.id === d.id);
      const icon = n ? ic(n.item) : d.id.startsWith('enemy:') ? gi('combat') : gi('compass');
      return `<span class="amt" title="${cap(d.label)}">${icon}</span>`;
    }).join('');
    // Tap the icons to show their names underneath (2026-12-02): phones have no hover for the tooltips.
    const namesOpen = !!ui.open[`exnames-${a}`];
    const names = namesOpen && found.length ? `<div class="meta explore-names">${found.map((d) => cap(d.label)).join(' · ')}</div>` : '';
    const status = f === t ? 'fully explored' : forage ? 'nothing new yet' : lock ? '' : 'more to find';
    const tip = forage ? `Nothing new to find here yet. Foraging turns up ${a === 1 ? 'wild berries (food you can eat raw) and ' : ''}a little of what's lying about.` : expedition(state, a) ? 'Outside the valley, each stretch uses one piece of food, the plainest first.' : '';
    return `<div class="row slim${active === a ? ' active' : ''}${nc(`area:${a}`)}" title="${tip}"><div><div class="name">${gi('compass')} ${areaName(a)}${nt(`area:${a}`)}${status ? ` <span class="meta">· ${status}</span>` : ''}</div>
      <div class="meta explore-found">${found.length ? `<button class="explore-icons" data-act="sect:exnames-${a}:${namesOpen ? 1 : 0}" aria-expanded="${namesOpen}" aria-label="Show what you've found">${icons}</button>` : ''}${trek ? `<span>${trek.replace(/^ · /, '')}</span>` : ''}</div>${names}${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active === a ? `<span class="meta">${forage ? 'Foraging' : 'Exploring'}</span>` : lock ? '' : btn(`explore:${a}`, forage ? 'Forage' : 'Explore', { primary: !forage })}</div>`;
  }).join('');
  return `<div class="rows">${rows}</div>`;
}

export function renderWork(): string {
  const body = renderWorkBody();
  if (ui.explorePage) return skillHead('agility') + body;
  return !skillOpen(ui.skill) ? body : skillHead(ui.skill) + body;
}

export function renderWorkBody(): string {
  if (ui.explorePage) return renderExplore();
  const sk = ui.skill;
  if (!skillOpen(sk)) {
    const bId = SKILL_BUILDING[sk]!;
    const lock = buildingLock(state, bId);
    const bName = BUILDINGS.find((x) => x.id === bId)!.name;
    return `<div class="rows"><p class="hint">You haven't discovered this yet. Build the ${bName}${lock && lock !== 'Built' ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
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
export function renderSawing(): string {
  if (!state.buildings.sawpit) {
    const lock = buildingLock(state, 'sawpit');
    return `<div class="rows"><p class="hint">Build a Sawpit to start sawing planks${lock && lock !== 'Built' ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const rows = (station: string) => learnLast(nextLockedOnly(RECIPES.filter((r) => r.skill === 'construction' && r.station === station), (r) => !!recipeLock(state, r), (r) => r.level).map(recipeRow));
  // The Mason's yard (2026-12-01): cut stone, once it's built.
  const masons = state.buildings.masons ? section('masons', "Mason's yard", rows('masons')) : '';
  return `<div class="rows">${section('saw', 'Sawpit', rows('sawpit'))}${masons}</div>`;
}
