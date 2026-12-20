// The Work tab: each skill's page (gathering, smithing, farming, cooking, crafting, herblore, magic, combat) and exploring.
import { makeKey } from '../core/makecrops';
import { findDish, findMetal, findNode, findRecipe } from '../core/lookup';
import { extraPlots } from '../core/legacy';
import { bedPrice, nodeXp } from '../core/engine';
import { choice } from './choice';
import { ic, gi, glyphIcon, itemGlyph, METAL_TINT, uiGlyph } from './icons';
import { medal, tenths } from './medal';
import { castToday, mana, manaFrom, manaMax, overflowWorth, spellOn, spellSlots } from '../core/spells';
import { SPELLS, SPELL_SLOTS, altarCost, ENEMIES, gearItem, strapCost, ENCHANT_TARGETS, BUFFS, buffTier, ENCHANT_ITEMS, POTION_FULL_H, POTION_LOW_H, RITE_STREAK_DAYS, POTION_EXTRA, POTION_HERBS, potionRecipeId, RITES, STRENGTHS, RINGS, RING_PLUS_STEP, RingId, BUILDINGS, CROPS, DISHES, GEAR_PIECES, maxBeds, ITEMS, itemName, METALS, NODES, PoolId, RECIPES, RecipeDef, TOOL_NAMES, TOOL_TIERS, ToolSlot, EnchantTarget, ItemId, MAGMA, FRENZY, TROLL_FAT , type DishDef } from '../core/data';
import { spareOf, crewPicks, UNDER_TIER_PENALTY, cropFound, cropLock, cropToolTier, hoeLock, hoeShort, biting, altarReady, altarLock, strapLock, found, enchantBonus, enchantLimit, enchantMissing, enchantLock, magicTier, rawOfTier, ringLock, ringUpgradeLock, bedLock, bedReadyAt, cookLock, cookShort, cookTime, cropById, itemCap, buildingLock, canAfford, plotCrop, gatherTime, gatherYield, have, MIN_ACTION_S, floorMult, level, withArticle, nodeLock, recipeLock, trialProgress, tiersShort, setAltar, setBedCrop, log, neededToolTier } from '../core/engine';
import { MAGIC_XP_MULT, cookXp, xpPerAction } from '../core/formulas';

import { DISCOVERIES, areaName, canFind, discovered, expedition, exploreLock, exploredCount, foraging, knownAreas } from '../core/explore';
import { STYLES, areaMetal, armourShort, bossReadyLevel, combatLevel, foods, dishHeal, equipLock, fightLock, hitChance, maxHit, maxHp, theirHitChance, theirHitChanceInSet, Style } from '../core/combat';
import { SKILL_BUILDING, VAGUE, btn, makeMissing, makingNow, withMake, costHtml, fmt, hrs, tabGrid, pctBonus, isActive, lcFirst, isLearn, learnLast, learnLastHtml, lockTeaser, moreToLearn, teaser, exploreTeaser, findHint, pickRecipe, iconAmounts, nextLockedOnly, optToggle, opts, recipeRow, section } from './helpers';
import { nc, nt, skillOpen } from './reveals';
import { skillHead } from './skills';
import { wallNote } from './speed-breakdown';
import { POOL_NAMES, state, ui } from './store';
import { hasHerbalist } from '../core/trades';
import { projectWants } from '../core/nudges';
import { cooks, fuelPicker } from './fire';
import { inputsOf, isSmelt, smeltFor, gatherRate, brewOutputs, enchantGain, potionSeconds, riteStreak, stepDuration, buffSource, riteCost, riteSize, FUEL_CAP, cookFood, dishBurn, fuelIn, ringPlusCost_ } from '../core/engine';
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
  const wants = projectWants(state);
  // Full stores go to the foot of the list (2026-12-16), unless you're dropping as you go or at work there. "Full" has some
  // slack, so a spot doesn't jump about while your smelter takes a little ore out.
  const full = (n: (typeof NODES)[number]): boolean => {
    const cap = itemCap(state, n.item);
    return !state.dropMode && !nodeLock(state, n) && !isActive('gather', n.id) && cap !== null && have(state, n.item) >= cap * 0.98;
  };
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
      const meta = `Level ${n.level} · ${t < MIN_ACTION_S ? MIN_ACTION_S.toFixed(1) : t.toFixed(1)} s · ${nodeXp(state, n).toFixed(1)} XP${y > 1.005 ? ` · ${pctBonus(y)} yield` : ''}${bite}`;
      // Items an hour with the walk home counted, and your store against its cap (2026-12-14), so a near spot and a far
      // one compare fairly and a full store shows before you pick it. Dropping as you go: XP an hour instead.
      const rate = gatherRate(state, n);
      const about = (v: number) => fmt(v >= 100 ? Math.round(v / 10) * 10 : Math.round(v));
      const cap = itemCap(state, n.item);
      const got = Math.floor(have(state, n.item) + 1e-9);
      const isFull = full(n);
      const perHour = state.dropMode ? `About ${about(rate.xp)} XP an hour` : `About ${about(rate.items)} an hour${isFull ? ` · ${nodeXp(state, n).toFixed(1)} XP` : ` · have ${fmt(got)}`}`;
      const bar = cap && !state.dropMode ? `<div class="bar store${got >= cap * 0.98 ? ' full' : ''}" title="${fmt(got)} of ${fmt(cap)}"><i style="width:${Math.min(100, (got / cap) * 100).toFixed(1)}%"></i></div>` : '';
      const need = wants?.items.has(n.item) ? ` <span class="tag-need" title="${wants.name[0].toUpperCase()}${wants.name.slice(1)} needs this, or something made from it.">Needed</span>` : '';
      const tip = `${areaName(n.rung)} · ${nodeXp(state, n).toFixed(1)} XP each · yield ×${gatherYield(state, n).toFixed(3)}${n.bite ? ` · bites best in the ${n.bite.toLowerCase()}` : ''}`;
      return `<div class="row slim${active ? ' active' : ''}${nc(`node:${n.id}`)}" title="${tip}"><div><div class="name">${ic(n.item)} ${n.name}${nt(`node:${n.id}`)}${need}</div>
        <div class="meta gather-rate">${perHour}</div>${isFull ? '' : `<div class="meta">${meta}</div>`}${bar}${lock ? `<div class="lock">${lock}</div>` : slow}</div>
        ${active ? btn('stop', 'Stop') : btn(`gather:${n.id}`, 'Gather', { disabled: !!lock, primary: !lock })}</div>`;
    }).join('');
  // Training trade-off: drop as you go (more XP, no items) or haul home. A small switch at the foot of the list.
  const j = state.job;
  const auto = !state.dropMode && j?.kind === 'gather' && !!j.dropping && findNode(j.node)?.skill === skill;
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
  const now = shown.filter((n) => !older(n)), stuffed = now.filter(full);
  const fullHtml = stuffed.length ? `<div class="section-label">Store full</div>${group(stuffed)}` : '';
  return `<div class="rows">${learnLastHtml(group(now.filter((n) => !full(n))) + fullHtml)}${oldHtml}${opts(lures)}${drop}</div>`;
}

export function renderFarming(): string {
  if (!state.buildings.plot) {
    const lock = buildingLock(state, 'plot');
    return `<div class="rows"><p class="hint">Build the Farm to start Farming${lock ? `: ${lcFirst(lock)}` : ''}. It comes with 3 plots.</p></div>`;
  }
  const fl = level(state, 'farming');
  // Only crops you can grow now (and whatever is in the plot), so the list doesn't show what's ahead.
  // Grouped: food, then herbs, then crops for crafting (flax and hemp), each by level (2026-12-03).
  const cropGroup = (c: (typeof CROPS)[number]) => (c.use === 'Food' ? 0 : c.use === 'Potions' ? 1 : 2);
  const cropOpts = (mine: (ItemId | undefined)[]) => CROPS.filter((c) => (fl >= c.level && cropFound(state, c.id)) || mine.includes(c.id))
    .sort((x, y) => cropGroup(x) - cropGroup(y) || x.level - y.level)
    .map((c) => ({ value: c.id, label: c.name, icon: ic(c.id), note: hoeLock(state, c.id) ?? c.use, group: ['Food', 'Herbs', 'Crafting'][cropGroup(c)] }));
  const pickCrop = (key: string, title: string, plots: number[]): string => {
    const b = state.beds[plots[0]];
    return choice(`crop:${key}`, title, b.lent?.back ?? b.next ?? b.crop, cropOpts([b.lent?.back ?? b.crop, b.next]), (v) => { for (const i of plots) { const err = setBedCrop(state, i, v as ItemId); if (err) { log(state, err, Date.now()); break; } } });
  };
  // Crops your level allows that wait on an area (2026-12-18), said without naming the crop.
  const waits = [...new Set(CROPS.filter((c) => fl >= c.level).map((c) => cropLock(state, c.id)).filter((x): x is string => !!x))];
  // The hoe (2026-12-10): one tier low, harvesting is ×4; too low, the plot won't be sown.
  const hoeWarn = (crop: ItemId): string => hoeLock(state, crop) ? `<div class="warn">${hoeLock(state, crop)} to sow ${lcFirst(itemName(crop, 2))}.</div>`
    : hoeShort(state, crop) === 1 ? `<div class="warn">×${UNDER_TIER_PENALTY} slower to harvest: your hoe is one tier low. ${withArticle(TOOL_TIERS[cropToolTier(crop)])[0].toUpperCase()}${withArticle(TOOL_TIERS[cropToolTier(crop)]).slice(1)} one harvests at full speed.</div>` : '';
  const isReady = (i: number): boolean => { const b = state.beds[i]; return b.plantedAt !== null && state.farmTime >= bedReadyAt(b)!; };
  /** What a set of plots is doing: "3 ready: 36 picks · 9 growing, ready in 4 min" (the soonest of them). */
  const status = (plots: number[]): string => {
    const many = plots.length > 1, ready = plots.filter(isReady), empty = plots.filter((i) => state.beds[i].plantedAt === null);
    const growing = plots.filter((i) => !ready.includes(i) && !empty.includes(i)).sort((x, y) => bedReadyAt(state.beds[x])! - bedReadyAt(state.beds[y])!);
    return [
      ready.length ? `<span class="good">${many ? `${ready.length} ready` : 'Ready'}: ${ready.reduce((n, i) => n + state.beds[i].left, 0)} picks</span>` : '',
      growing.length ? `<span class="meta">${many ? `${growing.length} growing` : 'Growing'}${many ? ', ' : ' · '}<span data-bed-left="${growing[0]}"></span></span>` : '',
      empty.length ? `<span class="meta">${many ? `${empty.length} empty` : 'Empty'}</span>` : '',
    ].filter(Boolean).join(' · ');
  };
  /** What comes after what's in a plot: the crop you picked, or one a Make has borrowed it for (core/makecrops.ts). */
  const whatNext = (b: (typeof state.beds)[number]): string => {
    const name = (k: ItemId) => lcFirst(itemName(k, 2));
    if (!b.lent || b.lent.done) return b.next && b.plantedAt !== null ? `Then ${name(b.next)}` : '';
    const g = [state.order, ...state.hirelings.map((h) => h.make)].find((x) => x && makeKey(x) === b.lent!.key), use = g ? ` for ${g.label}` : '';
    const back = b.owner === undefined ? `, then ${name(b.lent.back)}` : '';
    return b.crop === b.lent.crop ? `Growing${use}${back}` : `Then ${name(b.lent.crop)}${use}${back}`;
  };
  // Plots growing the same crop share a row (2026-12-16), with one picker for all of them; "Each plot" opens them out.
  const sets = new Map<string, number[]>();
  state.beds.forEach((b, i) => { const key = `${b.owner ?? 'you'}-${b.crop}`; sets.set(key, [...(sets.get(key) ?? []), i]); });
  const beds = [...sets].map(([key, plots]) => {
    const b = state.beds[plots[0]], crop = cropById(b.crop), many = plots.length > 1;
    const name = many ? `${crop.name} <span class="meta">· ${plots.length} plots` : `Plot ${plots[0] + 1} <span class="meta">· ${crop.name}`;
    const then = (list: number[]): string => {
      const after = new Map<string, number>();
      for (const i of list) { const x = whatNext(state.beds[i]); if (x) after.set(x, (after.get(x) ?? 0) + 1); }
      return after.size ? `<div class="meta">${[...after].map(([x, n]) => `${x}${n < list.length ? ` in ${n === 1 ? '1 plot' : `${n} plots`}` : ''}`).join('. ')}</div>` : '';
    };
    const owner = b.owner !== undefined ? state.hirelings.find((h) => h.id === b.owner) : undefined;
    if (owner) { // a hireling's plots: they pick the crop for their job
      const job = owner.job ? jobTitleFor(owner.job) : 'no job', who = owner.name.split(' ')[0];
      const waits = plots.some((i) => isReady(i) && !crewPicks(state, i, owner.id));
      return `<div class="row slim" title="${who} picks this crop for their job. Change their job on their card to change it."><div><div class="name">${ic(crop.id)} ${name} · ${who}</span></div>
        <div class="meta io">${status(plots)} · ${waits ? 'waiting until there\'s room' : plotCrop(state, owner.id) ? `for ${job.toLowerCase()}` : 'nothing to grow'}</div>${then(plots)}</div></div>`;
    }
    const open = many && !!ui.open[`plots-${key}`];
    const each = open ? plots.map((i) => `<div class="row slim plot-one"><div><div class="name">Plot ${i + 1}</div><div class="meta">${status([i])}</div>${then([i])}</div>
      <div class="assign side">${pickCrop(String(i), `Crop for plot ${i + 1}`, [i])}</div></div>`).join('') : '';
    return `<div class="row"><div><div class="name">${ic(crop.id)} ${name}</span></div><div>${status(plots)}</div>${then(plots)}${hoeWarn(b.crop)}${many ? `<button class="choice link" data-act="sect:plots-${key}:${open ? 1 : 0}" aria-expanded="${open}">${open ? 'Hide plots' : 'Each plot'}</button>` : ''}</div>
      <div class="assign side">${pickCrop(key, many ? `Crop for these ${plots.length} plots` : `Crop for plot ${plots[0] + 1}`, plots)}</div></div>${each}`;
  }).join('');
  const bl = bedLock(state);
  const bc = bedPrice(state);
  const tending = isActive('farm', '');
  return `<div class="rows">
    <div class="job-btns">${tending ? '<span class="meta">Tending the farm</span>' : btn('farm', 'Tend the farm', { primary: true })}</div>
    <div class="section-label">Plots (${state.beds.length} of ${maxBeds(fl) + extraPlots(state)})</div>${beds}
    ${waits[0] ? `<p class="hint">Your level allows another crop. ${waits[0]}.</p>` : ''}
    ${opts(found(state, 'bones') ? optToggle('bonemeal', state.useBonemeal, `${gi('bonemeal')} Bonemeal when planting`, 'A plot planted with bonemeal gives a little more.', `${fmt(have(state, 'bonemeal'))} left`) : '')}
    <div class="row"><div><div class="name">Dig a new plot</div><div class="cost">${bl === 'All 12 plots dug' ? '' : costHtml(bc)}</div>${bl ? `<div class="lock">${bl}</div>` : ''}${makingNow('bed')}</div>
      ${withMake(btn('bed', 'Dig', { disabled: !!bl || !canAfford(state, bc) }), 'bed', 'a new plot', bc, !!bl)}</div>
    <div class="section-label">At the farm</div>${learnLast(RECIPES.filter((r) => r.skill === 'farming' && (!r.needsFound || found(state, r.needsFound))).sort((a, b) => a.level - b.level).map(recipeRow))}</div>`;
}

/** The fish you can cook now. */
export const cookFishes = (): ItemId[] => [...new Set(DISHES.filter((d) => !cookLock(state, d)).map((d) => d.fish))];
/** The fish and crop picked on the Cooking page: your pick, else what you're cooking now, else your best fish in stock. */
export function cookPick(fishes: ItemId[]): { fish: ItemId; crop?: ItemId } {
  const job = state.job?.kind === 'cook' ? state.job.dish : null;
  const now = findDish(job);
  const p = ui.cook ?? now;
  const fish = p && fishes.includes(p.fish) ? p.fish : [...fishes].reverse().find((f) => have(state, f) > 0) ?? fishes[fishes.length - 1];
  // A crop that doesn't go with this fish, or not yet, counts as no crop.
  const d = p?.crop ? DISHES.find((x) => x.fish === fish && x.crop === p.crop) : undefined;
  return { fish, crop: d && !cookLock(state, d) ? d.crop : undefined };
}

/** One choice in a two-column picker (Cooking and Herblore). */
const pick = (act: string, icon: string, name: string, note: string, on: boolean, o: { off?: boolean; short?: boolean } = {}): string =>
  `<button class="cook-pick${on ? ' on' : ''}" data-act="${act}" aria-pressed="${on}"${o.off ? ' disabled' : ''}>${icon}<span><b>${name}</b><small${o.short ? ' class="short"' : ''}>${note}</small></span></button>`;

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
    // are in each icon's tooltip. Fuel has its own bar below.
    const need = cookFood(state, d);
    // Three lines (2026-12-04): the name and count, the ingredients, then time, burn and heal, each kept whole.
    const [burnTxt, burnTone] = burn > 0.3 ? ['burns often', 'warn'] : burn > 0.1 ? ['sometimes burns', ''] : burn > 0 ? ['rarely burns', ''] : ["doesn't burn", 'ok'];
    const stats = `<span>${cookTime(state, d).toFixed(1)} s</span><span>${cookXp(d.level, d.xpMult).toFixed(1)} XP</span><span class="${burnTone}">${burnTxt}</span><span>heals ${dishHeal(d.id)}</span>`;
    const tip = `Level ${d.level} · ${cookXp(d.level, d.xpMult).toFixed(1)} XP${pit ? ' · on the Firepit' : ''}`;
    return `<div class="row cook-row${active ? ' active' : ''}" title="${tip}"><div><div class="name">${ic(d.id)} ${ITEMS[d.id].name} <small class="meta have">have ${fmt(have(state, d.id))}</small></div>
      <div class="meta io">${iconAmounts(need, need, true)}</div><div class="meta cook-stats">${stats}</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? btn('stop', 'Stop') : btn(`cook:${d.id}`, d.station === 'firepit' ? 'Grill' : 'Cook', { disabled: !!lock || !!short, primary: !lock && !short })}</div>`;
  };
  // Pick a fish and a crop (2026-12-14; it was a list of every dish): one column each, then what they make. Only what you
  // can cook is listed. A fish with no crop is grilled.
  const fishes = cookFishes();
  const crops = [...new Set(DISHES.filter((d) => d.crop && !cookLock(state, d) && cropFound(state, d.crop)).map((d) => d.crop!))];
  const { fish, crop } = cookPick(fishes);
  const dish = DISHES.find((d) => d.fish === fish && d.crop === crop);
  const fishCol = fishes.map((f) => pick(`cookfish:${f}`, ic(f), ITEMS[f].name, `have ${fmt(have(state, f))}`, f === fish, { short: have(state, f) <= 0 })).join('');
  const cropCol = !state.buildings.kitchen ? '<p class="hint">Build a Kitchen to add a crop and cook meals.</p>'
    : pick('cookcrop:', ic('grilledShrimp'), 'No crop', 'grilled', !crop) + crops.map((c) => {
      const d = DISHES.find((x) => x.fish === fish && x.crop === c);
      const lock = d ? cookLock(state, d) : 'no dish with this fish';
      return pick(`cookcrop:${c}`, ic(c), ITEMS[c].name, lock ? lcFirst(lock).replace('cooking', 'Cooking') : `have ${fmt(have(state, c))}`, c === crop, { off: !!lock, short: !lock && have(state, c) < 1 });
    }).join('');
  // The fire (2026-12-14): how many cooks of fuel it holds, and what it's fed with.
  const fuel = fuelIn(state);
  const fire = `<div class="row fire-row"><div class="name">Fire <small class="meta">fuel for ${cooks(Math.floor(fuel + 1e-9))} of ${FUEL_CAP}</small></div>
    <div class="bar fire-bar" role="img" aria-label="Fire ${Math.round((fuel / FUEL_CAP) * 100)}% full"><i style="width:${(fuel / FUEL_CAP) * 100}%"></i></div>
    ${fuelPicker('Refuel with')}
    <div class="meta">Filled up whenever it drops below half${state.fuelFrom ? '. If you run out, any wood is used' : ''}.</div></div>`;
  // The next dish to come, as a teaser, and the next fish to find.
  const later = DISHES.filter((d) => cookLock(state, d) && (d.station === 'firepit' || state.buildings.kitchen)).sort((a, b) => a.level - b.level);
  const teasers = learnLast(later.slice(0, 1).map(row));
  const cols = fishes.length
    ? `<div class="cook-cols"><div><div class="section-label">Fish</div>${fishCol}</div><div><div class="section-label">Crop</div>${cropCol}</div></div><div class="section-label">Makes</div>${dish ? row(dish) : ''}${fire}${teasers}`
    : teasers;
  // Troll fat (Hollowcrown): a greased pan can't burn a dish.
  const fat = found(state, 'trollFat')
    ? optToggle('fat', state.useFat, `${ic('trollFat')} Troll fat in the pan`, `One keeps the next ${TROLL_FAT.cooks} cooks from burning.`, `${fmt(have(state, 'trollFat'))} left${state.fatLeft > 0 ? ` · ${state.fatLeft} cooks on this one` : ''}`)
    : '';
  return `<div class="rows">${cols}${opts(fat)}</div>`;
}

/** A metal on the Smithing page (2026-12-14): its bar and everything made from it. Silver and gold have no gear. */
type SmithMetal = { id: string; name: string; bar: ItemId };
const outOf = (r: RecipeDef): ItemId => Object.keys(r.outputs)[0] as ItemId;
const metalRecipes = (m: SmithMetal): RecipeDef[] => RECIPES.filter((r) => r.skill === 'smithing' && !r.id.endsWith('-rough')
  && ((r.outputs[m.bar] ?? 0) > 0 || (r.group === 'gear' ? r.id.startsWith(`gear-${m.id}-`) : r.station === 'anvil' && (r.inputs[m.bar] ?? 0) > 0)))
  .sort((a, b) => (isSmelt(a) ? 0 : a.group ? 2 : 1) - (isSmelt(b) ? 0 : b.group ? 2 : 1) || a.level - b.level);
const smeltLevel = (m: SmithMetal): number => metalRecipes(m).find(isSmelt)?.level ?? 99;
const SMITH_METALS: SmithMetal[] = [...METALS.map((m) => ({ id: m.id, name: m.name, bar: m.bar })),
  { id: 'silver', name: 'Silver', bar: 'silverBar' as ItemId }, { id: 'gold', name: 'Gold', bar: 'goldBar' as ItemId }]
  .sort((a, b) => smeltLevel(a) - smeltLevel(b));

export function renderSmithing(): string {
  if (!state.buildings.furnace) {
    const lock = buildingLock(state, 'furnace');
    return `<div class="rows"><p class="hint">Build a Furnace to start Smithing${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  // The kiln (2026-12-02): charcoal and bricks get their own section at the furnace, which you can fold away.
  const KILN: ItemId[] = ['charcoal', 'bricks', 'fireClay', 'firebricks'];
  const isKiln = (r: RecipeDef) => KILN.some((k) => (r.outputs[k] ?? 0) > 0);
  const kilnRows = learnLast(nextLockedOnly(RECIPES.filter((r) => r.skill === 'smithing' && isKiln(r)).sort((a, b) => a.level - b.level), (r) => !!recipeLock(state, r)).map(recipeRow));
  const kiln = kilnRows ? section('smith-kiln', 'Kiln', kilnRows) : '';
  // Pick a metal, then what to make from it (2026-12-14; it was a Furnace list, an Anvil list and a gear list per metal),
  // like the Cooking page. Only metals you can smelt are listed; the next one shows as "More to learn" below.
  const open = SMITH_METALS.filter((m) => metalRecipes(m).some((r) => isSmelt(r) && !recipeLock(state, r)));
  const next = SMITH_METALS.find((m) => !open.includes(m));
  const nextRow = next ? recipeRow(metalRecipes(next).find(isSmelt)!) : '';
  const job = state.job?.kind === 'craft' ? state.job : null;
  const jobRec = job ? (job.then?.kind === 'craft' ? job.then.recipe : job.recipe).replace(/-rough$/, '') : null;
  const sel = ui.smith;
  const metal = open.find((m) => m.id === sel?.metal) ?? open.find((m) => metalRecipes(m).some((r) => r.id === jobRec))
    ?? [...open].reverse().find((m) => !!findMetal(m.id)) ?? open[0];
  const list = metalRecipes(metal).filter((r) => !recipeLock(state, r));
  const rec = list.find((r) => r.id === sel?.recipe) ?? list.find((r) => r.id === jobRec) ?? list[0];
  const isNewIn = (m: SmithMetal) => metalRecipes(m).some((r) => nc(`recipe:${r.id}`));
  const bars = (m: SmithMetal) => fmt(Math.floor(have(state, m.bar) + 1e-9));
  const metalCol = open.map((m) => pick(`smithmetal:${m.id}`, ic(m.bar), `${m.name}${isNewIn(m) && m !== metal ? ' <span class="tag-new">New</span>' : ''}`, `${bars(m)} bars`, m === metal)).join('');
  // The metal is picked already, so the items drop its name: "Bar", "Nails", "Helm".
  const short = (name: string) => (name.startsWith(`${metal.name} `) ? `${name[metal.name.length + 1].toUpperCase()}${name.slice(metal.name.length + 2)}` : name);
  const label = (r: RecipeDef) => `${short(ITEMS[outOf(r)].name)}${r.id === 'smelt-seam' ? ' (seam ore)' : ''}`;
  const makeCol = list.map((r) => pick(`smithrec:${metal.id}:${r.id}`, ic(outOf(r)), `${label(r)}${nt(`recipe:${r.id}`)}`, `have ${fmt(Math.floor(have(state, outOf(r)) + 1e-9))}`, r === rec)).join('');
  const gearN = !!findMetal(metal.id) && list.some((r) => r.group === 'gear') ? ` · ${trialProgress(state, metal.id)} of ${GEAR_PIECES.length} gear forged` : '';
  // What's picked: its row, how many you can make, and "Smelt n, then forge" when you're short of bars.
  let detail = '';
  if (rec) {
    const use = pickRecipe(rec);
    const out = outOf(use);
    const afford = Math.min(...(Object.entries(inputsOf(state, use)) as [ItemId, number][]).map(([k, v]) => (v > 0 ? spareOf(state, k) / v : Infinity)));
    const units = Math.floor(afford * (use.outputs[out] ?? 1) + 1e-9);
    const enough = units >= 1 ? `<p class="meta smith-enough">Enough for ${fmt(units)} ${itemName(out, units).toLowerCase()}.</p>` : '';
    const chaining = job?.then?.kind === 'craft' && job.then.recipe.replace(/-rough$/, '') === rec.id && job.until;
    const f = !chaining && units < 1 && !isSmelt(rec) ? smeltFor(state, use) : null;
    let plan = '';
    if (chaining) {
      const left = Math.max(0, Math.ceil(job!.until!.qty - have(state, job!.until!.item) - 1e-9));
      plan = `<div class="row slim smelt-first active"><div><div class="name">Smelting ${left} more ${itemName(job!.until!.item, left).toLowerCase()}</div><div class="meta">Then forging ${lcFirst(ITEMS[out].name)}.</div></div>${btn('stop', 'Stop')}</div>`;
    } else if (f) {
      const ok = canAfford(state, f.cost);
      plan = `<div class="row slim smelt-first"><div><div class="name">Short of ${f.bars} ${itemName(f.bar, f.bars).toLowerCase()}</div>
        <div class="meta">Smelting ${f.bars === 1 ? 'it' : 'them'} takes ${iconAmounts(f.cost, f.cost)}</div></div>${btn(`smeltthen:${use.id}`, `Smelt ${f.bars}, then forge`, { disabled: !ok, primary: ok })}</div>`;
    }
    detail = `${recipeRow(rec)}${enough}${plan}`;
  }
  const cols = `<div class="cook-cols"><div><div class="section-label">Metal</div>${metalCol}</div><div><div class="section-label">Make</div>${makeCol}</div></div>
    <div class="section-label">${metal.name}${gearN}</div>${detail}`;
  // Magma crystals (the Ashen Steps): like bonemeal, but for the furnace.
  const crystals = found(state, 'magmaCrystal')
    ? optToggle('crystals', state.useCrystals, `${ic('magmaCrystal')} Magma crystals`, `One keeps the furnace hot for ${MAGMA.smelts} smelts, 1.5× as fast.`, `${fmt(have(state, 'magmaCrystal'))} left${state.crystalHeat > 0 ? ` · ${state.crystalHeat} smelts on this one` : ''}`)
    : '';
  // Once you've mined coal: burn it in the Bronze and Iron age recipes too, so there's one fuel to keep stocked.
  const coal = (state.tally.coal ?? 0) > 0 || have(state, 'coal') > 0
    ? optToggle('coalfuel', !!state.coalFuel, `${ic('coal')} Coal instead of charcoal`, 'For bronze, iron and silver bars and bricks: one coal in place of each charcoal.')
    : '';
  return `<div class="rows">${open.length ? cols : ''}${nextRow}${kiln}${opts(coal, crystals)}</div>`;
}

export function renderCrafting(): string {
  if (!state.buildings.bench) {
    const lock = buildingLock(state, 'bench');
    return `<div class="rows"><p class="hint">Build the Bench to start Crafting${lock ? `: ${lcFirst(lock)}` : ''}.</p></div>`;
  }
  const recipes = nextLockedOnly(RECIPES.filter((r) => r.skill === 'crafting' && (!r.needsFound || found(state, r.needsFound))), (r) => !!recipeLock(state, r), (r) => r.level);
  // In groups, each from the lowest level up (2026-12-16): one long list had no order you could follow.
  const kind = (r: RecipeDef): number => (/^cut-/.test(r.id) ? 1 : 'silverBar' in r.inputs || 'goldBar' in r.inputs ? 2 : 0);
  const drawn = [...recipes].sort((a, b) => a.level - b.level).map((r) => ({ kind: kind(r), html: recipeRow(r) }));
  const lists = ['Cord and leather', 'Gems', 'Silver and gold'].map((label, k) => {
    const rows = drawn.filter((x) => x.kind === k && !isLearn(x.html));
    return rows.length ? `<div class="section-label">${label}</div>${rows.map((x) => x.html).join('')}` : '';
  }).join('') + (drawn.find((x) => isLearn(x.html))?.html ?? '');
  const rings = nextLockedOnly(RINGS, (r) => !state.rings[r.id] && !!ringLock(state, r.id)).map((r) => {
    const made = state.rings[r.id];
    const worn = state.ringOn === r.id;
    const eff = r.base * (1 + 0.05 * (made?.plus ?? 0));
    if (!made) {
      const lock = ringLock(state, r.id);
      if (lock) return lockTeaser(lock); // never the ring's name (2026-12-05)
      const ok = !lock && canAfford(state, r.cost);
      return `<div class="row"><div><div class="name">${gi('ring')} ${r.name}</div><div class="meta">+${(r.base * 100).toFixed(1)}% ${r.effect} · Crafting ${r.crafting}</div>
        <div class="cost">${costHtml(r.cost)}</div>${makingNow(`ring:${r.id}`)}</div>${withMake(btn(`ring:${r.id}`, 'Make', { disabled: !ok, primary: ok }), `ring:${r.id}`, `the ${r.name}`, r.cost, false)}</div>`;
    }
    const up = ringUpgradeLock(state, r.id);
    const upCost = ringPlusCost_(state, r, made.plus);
    return `<div class="row${worn ? ' active' : ''}"><div><div class="name">${gi('ring')} ${r.name}${made.plus ? ` +${made.plus}` : ''}${worn ? ' <span class="good">Worn</span>' : ''}</div>
      <div class="meta">+${(eff * 100).toFixed(1)}% ${r.effect}${up ? '' : ` → +${((eff + r.base * RING_PLUS_STEP) * 100).toFixed(1)}%`}</div>
      ${up ? '' : `<div class="cost">${costHtml(upCost)}</div>${makingNow(`ringup:${r.id}`)}`}</div>
      <div class="job-btns">${worn ? '' : btn(`wear:${r.id}`, 'Wear', { primary: true })}${withMake(btn(`ringup:${r.id}`, 'Upgrade', { disabled: !!up || !canAfford(state, upCost) }), `ringup:${r.id}`, `the ${r.name} +${made.plus + 1}`, upCost, !!up)}</div></div>`;
  }).join('');
  const sl = strapLock(state);
  const straps = found(state, 'boarHide') || state.straps > 0
    ? `<div class="section-label">Pack straps</div><div class="row"><div><div class="name">${gi('straps')} Leather straps${state.straps ? ` ×${state.straps}` : ''}</div>
      <div class="meta">Each one helps your pack carry a little more.</div>${sl === 'Top level' ? '' : `<div class="cost">${costHtml(strapCost(state.straps))}</div>`}${sl && sl !== 'Top level' ? `<div class="lock">${sl}</div>` : ''}${makingNow('strap')}</div>
      ${sl === 'Top level' ? '<span class="good">Top level</span>' : withMake(btn('strap', 'Upgrade', { disabled: !!sl || !canAfford(state, strapCost(state.straps)) }), 'strap', 'the leather straps', strapCost(state.straps), !!sl)}</div>` : '';
  const made = Object.keys(state.rings).length;
  return `<div class="rows">${lists}${straps}${section('rings', `Rings (${made} of ${RINGS.length} made)`, learnLastHtml(rings), made === 0)}</div>`;
}

export function renderMagic(): string {
  if (!state.buildings.sanctum) {
    const lock = buildingLock(state, 'sanctum');
    return `<div class="rows"><p class="hint">Build the Sanctum to start Magic${lock ? `: ${lcFirst(lock)}` : ''}. It takes firebricks, titanium gears and a cut sapphire, and needs a Hauler's Ring, which you keep.</p></div>`;
  }
  const tabs = tabGrid([['enchant', 'Enchanting'], ['spells', 'Spells'], ['rites', 'Rites']].map(([id, label]) => ({ id, label, act: `magictab:${id}`, on: ui.magicTab === id })));
  return `<div class="rows">${tabs}${ui.magicTab === 'rites' ? renderRites() : ui.magicTab === 'spells' ? renderSpells() : renderEnchanting()}</div>`;
}

/** Each target's picture, in the metal, gem or leather of the one you have. */
function enchGlyph(id: EnchantTarget): [string, string] {
  const tint = (rung: number) => (rung > 0 ? METAL_TINT[METALS[Math.min(rung, METALS.length) - 1].id] : '#8d8f94');
  if (id === 'tool:pickaxe') return ['mining', tint(state.tools.pickaxe.tier)];
  if (id === 'tool:axe') return ['wood-axe', tint(state.tools.axe.tier)];
  if (id === 'tool:hoe') return uiGlyph('skFarming');
  if (id === 'tackle') return itemGlyph('lures');
  if (id === 'pack') return uiGlyph('pack');
  if (id === 'weapon') return ['broadsword', state.equip.Weapon ? METAL_TINT[state.equip.Weapon] : '#8d8f94'];
  if (id === 'armour') { const m = state.equip.Body ?? state.equip.Shield ?? state.equip.Helm; return ['breastplate', m ? METAL_TINT[m] : '#8d8f94']; }
  return ['ring', { hauler: METAL_TINT.silver, wayfarer: '#3d6fe0', prospector: '#2fa36b', warrior: '#d6344c', scholar: '#c3dcea' }[id.slice(5) as RingId]];
}
const ENCH_GROUPS: [string, EnchantTarget[]][] = [
  ['Tools', ['tool:pickaxe', 'tool:axe', 'tool:hoe', 'tackle']],
  ['Pack and combat', ['pack', 'weapon', 'armour']],
  ['Rings', ['ring:hauler', 'ring:wayfarer', 'ring:prospector', 'ring:warrior', 'ring:scholar']],
];

/**
 * Enchanting (2026-12-14): what to enchant, what to spend, and what it gives. The targets are badges since 2026-12-15:
 * each ring shows how close that one is to the most it can have at your Magic level.
 */
function renderEnchanting(): string {
  const maxTier = magicTier(state);
  if (ui.enchTier > maxTier) ui.enchTier = maxTier;
  const owned = ENCHANT_TARGETS.filter((t) => !enchantMissing(state, t.id) || (state.enchant[t.id] ?? 0) > 0);
  const target = owned.find((t) => t.id === ui.enchTarget) ?? owned[0];
  ui.enchTarget = target.id;
  const pct = (x: number) => `+${(x * 100).toFixed(1)}%`;
  const stockOf = (p: PoolId, tier: number) => rawOfTier(state, p, tier).reduce((a, x) => a + Math.floor(x.have), 0);
  const tiers = choice('ench:tier', 'Tier to spend', String(ui.enchTier), Array.from({ length: maxTier }, (_, i) => ({ value: String(i + 1), label: `Tier ${i + 1}`, note: `You have ${fmt(stockOf(ui.enchPool, i + 1))}` })), (v) => { ui.enchTier = Number(v); });
  const shown = (t: { id: EnchantTarget }) => enchantBonus(state, t.id) / enchantLimit(state, t.id);
  const badge = (t: (typeof ENCHANT_TARGETS)[number]) => `<button class="md-cell${t === target ? ' on' : ''}" data-act="enchtarget:${t.id}" aria-pressed="${t === target}" aria-label="${t.name} ${pct(enchantBonus(state, t.id))}">
    ${medal(enchGlyph(t.id), { segs: tenths(shown(t)) })}<b${shown(t) ? '' : ' class="meta"'}>${shown(t) ? pct(enchantBonus(state, t.id)) : 'None'}</b><span class="md-name">${t.name.replace(' Ring', '')}</span></button>`;
  const targets = ENCH_GROUPS.map(([label, ids]) => {
    const list = owned.filter((t) => ids.includes(t.id));
    return list.length ? `<div class="ench-group"><div class="sk-group">${label}</div><div class="md-grid ench-grid">${list.map(badge).join('')}</div></div>` : '';
  }).join('');
  const right = (Object.keys(POOL_NAMES) as PoolId[]).map((p) => {
    const raw = rawOfTier(state, p, ui.enchTier);
    const n = stockOf(p, ui.enchTier);
    const best = [...raw].sort((a, b) => b.have - a.have)[0];
    return pick(`enchpool:${p}`, best ? ic(best.item) : '', POOL_NAMES[p], raw.length ? `have ${fmt(n)}` : 'none at this tier', p === ui.enchPool, { off: !raw.length, short: n < ENCHANT_ITEMS });
  }).join('');
  const lock = enchantLock(state, target.id, ui.enchPool, ui.enchTier);
  const scale = ui.enchScale && found(state, 'lurkerScale');
  const pearl = ui.enchPearl && found(state, 'moonpearl');
  const now = enchantBonus(state, target.id);
  const then = enchantBonus(state, target.id, enchantGain(state, ui.enchTier, scale, pearl));
  const limit = enchantLimit(state, target.id);
  // Small steps late on: two decimals when one would show no change.
  const dp = (then - now) * 100 < 0.1 ? 2 : 1;
  const step = (x: number) => `+${(x * 100).toFixed(dp)}%`;
  const job = { kind: 'enchant' as const, target: target.id, pool: ui.enchPool, tier: ui.enchTier, t: 0, scale, pearl };
  const j = state.job;
  const active = j?.kind === 'enchant' && j.target === job.target && j.pool === job.pool && j.tier === job.tier;
  const spend = rawOfTier(state, ui.enchPool, ui.enchTier).filter((x) => x.have >= 1).map((x) => itemName(x.item, 2).toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1') || `tier ${ui.enchTier} ${POOL_NAMES[ui.enchPool].toLowerCase()}`;
  return `${targets}
    <div class="row md-line ench-card${active ? ' active' : ''}">${medal(enchGlyph(target.id), { fill: now / limit })}<div><div class="name">${target.name}</div>
      <div><b>${step(now)} → ${step(then)}</b> ${target.effect}</div>
      <div class="meta">Max ${pct(limit)}${limit < target.cap ? ` (+${target.cap * 100}% at Magic 99)` : ''}</div>
      <div class="meta">Uses ${ENCHANT_ITEMS} ${spend}. ${stepDuration(state, job).toFixed(1)} s · ${(xpPerAction(ui.enchTier) * MAGIC_XP_MULT).toFixed(1)} XP</div>${lock ? `<div class="lock">${lock}</div>` : ''}</div>
      ${active ? btn('stop', 'Stop') : btn('enchant', 'Enchant', { disabled: !!lock, primary: !lock })}</div>
    <div class="section-label">Spend</div><div class="cook-cols">${right}</div><div class="assign">${tiers}</div>
    ${found(state, 'lurkerScale') ? optToggle('scale', ui.enchScale, `${ic('lurkerScale')} Set a lurker scale in each`, `Half as much again from each enchant.`, `${fmt(have(state, 'lurkerScale'))} left`) : ''}
    ${found(state, 'moonpearl') ? optToggle('pearl', ui.enchPearl, `${ic('moonpearl')} Set a moonpearl in each`, 'Each enchant counts as five. Pearls are used before scales.', `${fmt(have(state, 'moonpearl'))} left`) : ''}
    <div class="section-label">Overflow altar</div>
    <div class="row${altarReady(state) ? ' active' : ''}"><div><div class="meta">Takes raw items your full stores can't hold, up to your Magic tier. It's weaker than enchanting by hand and gives a quarter of the XP.</div>
      <div class="assign">Feeds ${choice('altar', 'The altar feeds', state.altar ?? '', [{ value: '', label: 'Nothing', note: 'Overflow is lost' }, ...owned.map((t) => ({ value: t.id, label: t.name, icon: glyphIcon(enchGlyph(t.id)), note: `${pct(enchantBonus(state, t.id))} of ${pct(enchantLimit(state, t.id))}` }))], (v) => { setAltar(state, v === '' ? null : v as EnchantTarget); })}</div>
      ${state.altar && !altarReady(state) ? `<div class="lock">${enchantMissing(state, state.altar)}</div>` : ''}${state.altarItems >= 1 ? `<div class="meta">Drawn in so far: ${fmt(state.altarItems)} items.</div>` : ''}
      ${altarRow()}</div>${altarLock(state) === 'Top level' ? '' : btn('altarup', 'Upgrade', { disabled: !!altarLock(state) || !canAfford(state, altarCost(state.altarLevel)) })}</div>`;
}

export function altarRow(): string {
  const lock = altarLock(state);
  const lv = state.altarLevel ? `<div class="meta">Attuned ${'I II III IV V'.split(' ')[state.altarLevel - 1]}.</div>` : '';
  if (lock === 'Top level') return `${lv}<div class="meta">Fully attuned.</div>`;
  return `${lv}<div class="cost">Attune: ${costHtml(altarCost(state.altarLevel))}</div>${lock ? `<div class="lock">${lock}</div>` : ''}${makeMissing('altarup', 'the overflow altar', altarCost(state.altarLevel), !!lock)}`;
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
    const w = [...METALS].reverse().find((m) => have(state, gearItem(m.id, slot)) >= 1 && m.rung > (cur ? findMetal(cur)!.rung : 0));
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
  // Two columns (2026-12-14), like Cooking: the herb sets the strength, the second ingredient sets the potion.
  const herbs = POTION_HERBS.filter((h) => hl >= h.level && (have(state, h.id) > 0 || cropFound(state, h.id)));
  const kinds = BUFFS.filter((b) => hl >= b.herblore && (b.id === 'learning' || found(state, POTION_EXTRA[b.id].item)));
  const herb = herbs.find((h) => h.id === ui.brew.herb) ?? [...herbs].reverse().find((h) => have(state, h.id) >= 1) ?? herbs[herbs.length - 1];
  const opens = (b: (typeof BUFFS)[number]) => Math.max(herb.level, b.tiers[herb.strength]);
  const kind = herb && kinds.find((b) => b.id === ui.brew.potion && hl >= opens(b));
  const herbCol = herbs.map((h) => pick(`brewherb:${h.id}`, ic(h.id), ITEMS[h.id].name, `strength ${STRENGTHS[h.strength]} · have ${fmt(have(state, h.id))}`, h === herb, { short: have(state, h.id) < 1 })).join('');
  const kindCol = !herb ? '' : pick('brewkind:', ic('doses'), 'Herb alone', 'plain doses', !kind) + kinds.map((b) => {
    const x = POTION_EXTRA[b.id];
    const lock = hl < opens(b) ? `Herblore ${opens(b)} at strength ${STRENGTHS[herb.strength]}` : '';
    return pick(`brewkind:${b.id}`, ic(x.item), itemName(x.item, 2), lock || `${b.name} · have ${fmt(have(state, x.item))}`, b === kind, { off: !!lock, short: !lock && have(state, x.item) < x.n });
  }).join('');
  const recipe = herb && findRecipe(kind ? potionRecipeId(herb.id, kind.id) : `brew-${herb.id}`);
  // The next herb or potion by level, as a teaser.
  const next = Math.min(...RECIPES.filter((r) => r.skill === 'herblore' && hl < r.level).map((r) => r.level));
  const doses = recipe ? brewOutputs(state, recipe).doses ?? 0 : 0;
  const tier = buffTier(kind ? herb!.strength : 0);
  const worth = recipe ? `<p class="hint">${kind ? `+${tier.effect * 100}% ${kind.effect}` : `Works in any potion at strength I, for +${tier.effect * 100}%`}. Each brew lasts ${hrs((doses / tier.perHour) * 3600)}.</p>` : '';
  const brew = `<div class="cook-cols"><div><div class="section-label">Herb</div>${herbCol}</div><div><div class="section-label">Add</div>${kindCol}</div></div>
    <div class="section-label">Makes</div>${recipe ? recipeRow(recipe) + worth : '<p class="hint">Grow glimmerleaf on the farm from Farming 10.</p>'}${Number.isFinite(next) ? moreToLearn([['herblore', next]]) ?? '' : ''}`;
  // Your potions come first (2026-12-14): the ones you have or use, with time left; the rest are folded away.
  const plain = have(state, 'doses');
  const helper = hasHerbalist(state);
  const row = (b: (typeof BUFFS)[number]): string => {
    const on = state.buffs[b.id] !== undefined;
    const kept = !!state.keepPotions?.includes(b.id);
    const from = buffSource(state, b.id);
    const t = from && buffTier(from.tier);
    const left = !from ? 'None left' : from.plain ? `${hrs((plain / t!.perHour) * 3600)} of plain doses` : `${hrs(potionSeconds(state, b.id))}${on ? ' left' : ' brewed'}`;
    return `<div class="row slim potion-row${on ? ' active' : ''}"><div><div class="name">${gi('potion')} ${b.name}${from ? ` ${STRENGTHS[from.tier]}` : ''} <span class="${from ? 'potion-left' : 'short'}">${left}</span></div>
      <div class="meta io">${t ? `+${t.effect * 100}% ${b.effect}` : b.effect}</div></div>
      <div class="job-btns">${on ? btn(`potion:${b.id}:0`, 'Turn off') : btn(`potion:${b.id}:1`, 'Turn on', { disabled: !from })}${helper || kept ? btn(`keeppotion:${b.id}:${kept ? 0 : 1}`, kept ? 'Stocked: on' : 'Keep stocked', { primary: kept }) : ''}</div></div>`;
  };
  const open = BUFFS.filter((b) => hl >= b.herblore && (b.id !== 'fury' || found(state, 'goblinEar')));
  const used = open.filter((b) => state.buffs[b.id] !== undefined || state.keepPotions?.includes(b.id) || potionSeconds(state, b.id) >= 60);
  const rest = open.filter((b) => !used.includes(b));
  const kept = (state.keepPotions ?? []).length > 0;
  const hint = kept && !helper ? 'You need a herbalist to keep potions stocked.'
    : helper ? `Your herbalist brews a potion you keep stocked when it's under ${POTION_LOW_H} hours, up to ${POTION_FULL_H}. They look for the drops they need.`
      : 'A hireling working as a herbalist can keep these stocked.';
  return `<div class="rows"><div class="section-label">Your potions</div>${used.map(row).join('') || '<p class="hint">Nothing brewed yet.</p>'}
    ${rest.length ? section('potmore', `Not brewed (${rest.length})`, rest.map(row).join(''), false) : ''}<p class="hint">${hint}</p>
    ${brew}</div>`;
}

/** Spells (2026-12-15): the mana bar, and the spells you keep on. */
function renderSpells(): string {
  const m = level(state, 'magic');
  const slots = spellSlots(state);
  const on = SPELLS.filter((x) => spellOn(state, x.id)).length;
  const max = manaMax(state);
  const now = mana(state);
  const from = manaFrom(state);
  const rows = SPELLS.filter((x) => m >= x.magic).map((x) => {
    const active = spellOn(state, x.id);
    const note = !active ? '' : x.daily && castToday(state, x.id) ? ' · cast today' : now < x.cost ? ' · needs more mana' : ' · ready';
    return `<div class="row slim${active ? ' active' : ''}"><div><div class="name">${x.name} <small class="meta">${x.skill}</small></div><div class="meta">${x.effect}.</div><div class="meta">${x.cost} mana${x.daily ? ' · once a day' : ''}${note}</div></div>
      <div class="job-btns">${active ? btn(`spell:${x.id}:0`, 'Turn off') : btn(`spell:${x.id}:1`, 'Turn on', { disabled: on >= slots })}</div></div>`;
  }).join('');
  const next = SPELLS.find((x) => m < x.magic);
  const slotAt = SPELL_SLOTS.find((lv) => m < lv);
  return `<div class="row"><div class="mana"><div class="name">Mana <small class="meta">${fmt(Math.floor(now))} / ${fmt(max)}</small></div><div class="bar big mana-bar"><i style="width:${((100 * now) / max).toFixed(1)}%"></i></div>
      <div class="meta">${on ? `Raw items your full stores can't hold fill this first, ${overflowWorth(state) > 1 ? `${+overflowWorth(state).toFixed(2)} mana each with your acolyte` : 'one mana each'}. The altar gets what's left.` : 'Turn on a spell and overflow from your full stores starts to fill this.'}</div>
      ${from.length ? `<div class="meta">Fill uses ${from.slice(0, 3).map(([k, n]) => `${fmt(n)} ${itemName(k, n).toLowerCase()}`).join(', ')}${from.length > 3 ? ' and more' : ''}, from stores over half full.</div>` : ''}</div>
      ${on ? btn('manafill', 'Fill', { disabled: !from.length }) : ''}</div>
    <p class="hint">Spells cast themselves while they're on, and each cast gives Magic XP. <b>${on} of ${slots}</b> on${slotAt ? `; one more at Magic ${slotAt}` : ''}.</p>${rows}${next ? moreToLearn([['magic', next.magic]]) ?? '' : ''}`;
}

/** Rites (2026-12-14): one at a time, paid for each morning. */
function renderRites(): string {
  const m = level(state, 'magic');
  const cost = riteCost(state);
  const rows = RITES.filter((x) => m >= x.magic).map((x) => {
    const on = state.rite === x.id;
    const unpaid = on && !state.riteOk;
    return `<div class="row slim${on && !unpaid ? ' active' : ''}"><div><div class="name">${gi('candle')} ${x.name}</div><div class="meta io">+${+((riteSize(state, x.id) + (on ? riteStreak(state) : 0)) * 100).toFixed(1)}% ${x.effect}${on && (state.riteDays ?? 0) > 0 ? ` · day ${state.riteDays}${state.riteDays! >= RITE_STREAK_DAYS ? ', fully grown' : ` of ${RITE_STREAK_DAYS}`}` : ''}</div>${unpaid ? '<div class="lock">Not paid this morning</div>' : ''}</div>
      <div class="job-btns">${unpaid ? btn(`rite:${x.id}`, 'Pay', { disabled: state.crowns < cost }) : ''}${on ? btn('rite:', 'Stop') : btn(`rite:${x.id}`, 'Hold', { disabled: state.crowns < cost })}</div></div>`;
  }).join('');
  const next = RITES.find((x) => m < x.magic);
  const l = state.ledger;
  const net = l ? Math.round(l.taproom + (l.traderOrders ?? 0) + (l.overflow ?? 0) + l.other - l.wages - l.crews) : null;
  const made = net === null ? '' : net >= 0 ? ` This morning you made ${fmt(net)} after wages, before orders you deliver yourself.` : ` This morning you spent ${fmt(-net)} more than you made, before orders you deliver yourself.`;
  return `<p class="hint">Hold one rite at a time. It costs <b>${fmt(cost)} crowns</b> now and again each morning, after wages.${made}</p>
    <p class="hint">A rite grows a little each morning you pay for it, for up to ${RITE_STREAK_DAYS} mornings. Changing to another starts again.</p>${rows}${next ? moreToLearn([['magic', next.magic]]) ?? '' : ''}`;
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
      const n = findNode(d.id);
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
  return !skillOpen(ui.skill) ? body : skillHead(ui.skill) + (ui.skill === 'mining' || ui.skill === 'smithing' ? wallNote() : '') + body;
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
