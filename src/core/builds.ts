// Things you buy once or level up: tools, tackle, packs, rings, vehicles, the Workshop, buildings and Storehouse levels. No DOM. (Split out of engine.ts, 2026-12-16.)
import { challengeOn } from './challenges';
import { BUILDINGS, BUILDING_MAX_LEVEL, BUILDING_WORK, BuildingId, Cost, FISH_TOOLS, FishToolId, HANDCART, ItemId, METALS, MetalDef, OXCART, PACKS, PARTS, PRICE_RATIO, STORE_NAMES, PoolId, RECIPES, RINGS, RING_MAX_PLUS, RingId, STORE_PLANKS, STRAPS_MAX, SkillId, type StorePlank, TOOL_BARS, TOOL_HANDLE_PLANKS, TOOL_NAMES, TOOL_TIERS, TOOL_WOOD, ToolSlot, WORKBENCH_NAMES, WORKSHOP_MAX, WORKSHOP_TRACKS, WorkbenchSkill, WorkshopTrack, ageProjectName, buildingLevelCost, itemName, levelKey, ringPlusCost, storehouseCost, strapCost, strapLevel, workbenchCost, workshopCost } from './data';
import { SKILL_LABEL, addXp, buildingLevel, canAfford, hasOxcart, have, itemCap, level, log, pay, recipeLock, youHaveCart } from './engine';
import { TACKLE_PER_METAL, TOOL_MAX_PLUS, TOOL_PER_METAL, rungForLevel, toolUpgradeCost, xpPerAction } from './formulas';
import { researchAmount } from './journal';
import { cutCost, extraPlots, priceCut } from './legacy';
import { GameState } from './state';

// ---------- Fishing tools ----------

export function fishToolLock(s: GameState, id: FishToolId): string | null {
  const t = FISH_TOOLS.find((x) => x.id === id)!;
  if (s.fishTools.includes(id)) return 'Owned';
  if (!s.buildings.anvil) return 'Needs the Anvil';
  if (level(s, 'smithing') < t.smithing) return `Needs Smithing ${t.smithing}`;
  if (t.trial && !s.trials.includes(t.trial)) return `Needs ${ageProjectName(t.trial)}`;
  return null;
}

export function craftFishTool(s: GameState, id: FishToolId): string | null {
  const lock = fishToolLock(s, id);
  if (lock) return lock;
  const t = FISH_TOOLS.find((x) => x.id === id)!;
  if (!canAfford(s, t.cost)) return 'Not enough materials';
  pay(s, t.cost);
  s.fishTools.push(id);
  log(s, `Made a ${t.name}.`);
  return null;
}

/** Tackle: the next level's metal, cost and lock (Tools). Line is cord up to Titanium, rope after. */
export function tackleInfo(s: GameState): { metal: MetalDef | null; cost: Cost; lock: string | null } {
  const max = METALS.length * TACKLE_PER_METAL;
  if (s.tackle >= max) return { metal: null, cost: {}, lock: 'Top level' };
  const m = METALS[Math.floor(s.tackle / TACKLE_PER_METAL)];
  const part = PARTS.find((p) => p.metal === m.id)!;
  const cost: Cost = { [part.id]: Math.ceil(toolUpgradeCost(m.rung, s.tackle, part.perBar) * priceCut(s, s.tackle)), ...(m.rung <= 4 ? { cord: 6 } : { rope: 6 }) };
  const lock = !s.fishTools.length ? 'Needs a fishing tool' : !s.buildings.anvil ? 'Needs the Anvil'
    : level(s, 'smithing') < m.level ? `Needs Smithing ${m.level}` : null;
  return { metal: m, cost, lock };
}

// ---------- Rings ----------

export function ringLock(s: GameState, id: RingId): string | null {
  const r = RINGS.find((x) => x.id === id)!;
  if (s.rings[id]) return 'Made';
  if (!s.buildings.bench) return 'Needs the Bench';
  if (level(s, 'crafting') < r.crafting) return `Needs Crafting ${r.crafting}`;
  return null;
}

export function craftRing(s: GameState, id: RingId): string | null {
  const lock = ringLock(s, id);
  if (lock) return lock;
  const r = RINGS.find((x) => x.id === id)!;
  if (!canAfford(s, r.cost)) return 'Not enough materials';
  pay(s, r.cost);
  s.rings[id] = { plus: 0 };
  if (!s.ringOn) s.ringOn = id;
  addXp(s, 'crafting', 20 * xpPerAction(rungForLevel(r.crafting)));
  log(s, `Made a ${r.name}.`);
  return null;
}

export function ringUpgradeLock(s: GameState, id: RingId): string | null {
  const have_ = s.rings[id];
  if (!have_) return 'Not made yet';
  if (have_.plus >= RING_MAX_PLUS) return 'Top level';
  return null;
}

export function upgradeRing(s: GameState, id: RingId): string | null {
  const lock = ringUpgradeLock(s, id);
  if (lock) return lock;
  const r = RINGS.find((x) => x.id === id)!;
  const n = s.rings[id]!.plus;
  const cost = cutCost(s, ringPlusCost(r, n), n);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.rings[id]!.plus = n + 1;
  log(s, `${r.name} is now +${n + 1}.`);
  return null;
}

export function wearRing(s: GameState, id: RingId | null): void {
  if (id === null || s.rings[id]) s.ringOn = id;
}

// ---------- Vehicles ----------

export function cartLock(s: GameState): string | null {
  if (challengeOn(s, 'light')) return 'No carts on an On Foot run';
  if (!s.buildings.sawpit) return 'Needs the Sawpit';
  if (level(s, 'construction') < HANDCART.construction) return `Needs Construction ${HANDCART.construction}`;
  return null;
}

export function nextCartHolder(s: GameState): 'you' | number | null {
  if (!youHaveCart(s)) return 'you';
  return s.hirelings.find((h) => !s.cartHolders.includes(h.id))?.id ?? null;
}

export function oxcartLock(s: GameState): string | null {
  if (challengeOn(s, 'light')) return 'No carts on an On Foot run';
  if (!s.buildings.sawpit) return 'Needs the Sawpit';
  if (level(s, 'construction') < OXCART.construction) return `Needs Construction ${OXCART.construction}`;
  return null;
}
/** Who the next Ox cart goes to: you, then the first hireling without one, or null (it waits in the shed). */
export function nextOxHolder(s: GameState): 'you' | number | null {
  if (!hasOxcart(s, 'you')) return 'you';
  return s.hirelings.find((h) => !s.oxHolders.includes(h.id))?.id ?? null;
}
export function buildOxcart(s: GameState): string | null {
  const lock = oxcartLock(s);
  if (lock) return lock;
  if (!canAfford(s, OXCART.cost)) return 'Not enough materials';
  pay(s, OXCART.cost);
  s.oxcarts += 1;
  addXp(s, 'construction', 40 * xpPerAction(rungForLevel(OXCART.construction)));
  const next = nextOxHolder(s);
  if (next !== null) s.oxHolders.push(next);
  const who = next === null ? 'the shed' : next === 'you' ? 'you' : s.hirelings.find((h) => h.id === next)!.name;
  log(s, `Built Ox cart ${s.oxcarts}, for ${who}.`);
  return null;
}

/** Build a Handcart: it goes to you first, then hirelings in order (you can move it). */
export function buildCart(s: GameState): string | null {
  const lock = cartLock(s);
  if (lock) return lock;
  if (!canAfford(s, HANDCART.cost)) return 'Not enough materials';
  pay(s, HANDCART.cost);
  s.carts += 1;
  addXp(s, 'construction', 30 * xpPerAction(rungForLevel(HANDCART.construction)));
  // New carts go to you first, then the first hireling without one; if everyone has one it waits in the shed.
  const next = nextCartHolder(s);
  if (next !== null) s.cartHolders.push(next);
  const who = next === null ? 'the shed (everyone has one)' : next === 'you' ? 'you' : s.hirelings.find((h) => h.id === next)!.name;
  log(s, `Built Handcart ${s.carts}, for ${who}.`);
  return null;
}

// ---------- Workshop ----------

/** Repeat-upgrade costs for this save, with Family know-how taken off (legacy.ts cutCost). The UI shows these too. */
export const workshopCost_ = (s: GameState, track: WorkshopTrack): Cost => cutCost(s, workshopCost(track, s.workshop[track]), s.workshop[track]);
export function storehouseCost_(s: GameState, pool: PoolId): Cost {
  const { planks, softwood, ...rest } = cutCost(s, storehouseCost(pool, s.storehouse[pool], PRICE_RATIO - researchAmount(s, 'storeCost')), s.storehouse[pool]);
  const [plank, worth, log, logWorth] = STORE_PLANKS.find(([k]) => k === s.storePlank) ?? STORE_PLANKS[0];
  return { ...(softwood ? { [log]: Math.ceil(softwood / logWorth) } : {}), ...rest, ...(planks ? { [plank]: Math.ceil(planks / worth) } : {}) };
}
/** The woods you can choose between for Storehouse levels: softwood, and any you can saw or have some of. */
export const storePlanksOpen = (s: GameState): StorePlank[] =>
  STORE_PLANKS.filter(([k, , log]) => k === 'planks' || have(s, k) > 0 || have(s, log) > 0 || RECIPES.some((r) => r.station === 'sawpit' && r.outputs[k] && !recipeLock(s, r))).map(([k]) => k);
export function setStorePlank(s: GameState, k: StorePlank): void { if (storePlanksOpen(s).includes(k)) s.storePlank = k; }
export const buildingLevelCost_ = (s: GameState, id: BuildingId): Cost => { const n = buildingLevel(s, id); return cutCost(s, buildingLevelCost(id, n), n); };
export const ringPlusCost_ = (s: GameState, r: (typeof RINGS)[number], n: number): Cost => cutCost(s, ringPlusCost(r, n), n);

export function workshopLock(s: GameState, track: WorkshopTrack): string | null {
  if (!s.projects.includes('workshop')) return 'Needs the Workshop';
  if (s.workshop[track] >= WORKSHOP_MAX) return 'Top level';
  return null;
}

export function upgradeWorkshop(s: GameState, track: WorkshopTrack): string | null {
  const lock = workshopLock(s, track);
  if (lock) return lock;
  const cost = workshopCost_(s, track);
  const room = roomLock(s, cost); // its raw item has to fit (2026-12-06)
  if (room) return room;
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.workshop[track] += 1;
  addXp(s, 'construction', (5 + s.workshop[track]) * xpPerAction(1));
  log(s, `${WORKSHOP_TRACKS.find((t) => t.id === track)!.name} level ${s.workshop[track]}.`);
  return null;
}

// ---------- Leather straps (Crafting) ----------

export function strapLock(s: GameState): string | null {
  if (!s.buildings.bench) return 'Needs the Bench';
  if (s.straps >= STRAPS_MAX) return 'Top level';
  if (level(s, 'crafting') < strapLevel(s.straps)) return `Needs Crafting ${strapLevel(s.straps)}`;
  return null;
}

/** Stitch another leather strap onto your pack: +2% carry. */
export function addStrap(s: GameState): string | null {
  const lock = strapLock(s);
  if (lock) return lock;
  const cost = strapCost(s.straps);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.straps += 1;
  addXp(s, 'crafting', 10 * xpPerAction(2));
  log(s, 'You add another strap to your pack.');
  return null;
}

// ---------- One-off purchases ----------

export const fail = (msg: string) => msg;

export function buildingLock(s: GameState, id: BuildingId): string | null {
  const b = BUILDINGS.find((x) => x.id === id)!;
  if (s.buildings[id]) return 'Built';
  if (b.requires && !s.buildings[b.requires]) return `Needs ${BUILDINGS.find((x) => x.id === b.requires)!.name}`;
  for (const [k, v] of Object.entries(b.skills ?? {}) as [SkillId, number][]) {
    if (level(s, k) < v) return `Needs ${SKILL_LABEL[k]} ${v}`;
  }
  return null;
}

export function build(s: GameState, id: BuildingId): string | null {
  const b = BUILDINGS.find((x) => x.id === id)!;
  const lock = buildingLock(s, id);
  if (lock) return fail(lock);
  if (!canAfford(s, b.cost)) return fail('Not enough materials');
  // The Sanctum needs a Hauler's Ring but no longer takes it (2026-12-05): giving up an upgraded ring was too harsh.
  if (id === 'sanctum' && !s.rings.hauler) return fail("Needs a Hauler's Ring");
  pay(s, b.cost);
  s.buildings[id] = true;
  if (id === 'plot') s.beds = Array.from({ length: 3 + extraPlots(s) }, () => ({ crop: 'potato' as ItemId, plantedAt: null, left: 0 }));
  addXp(s, 'construction', 20 * xpPerAction(1));
  log(s, `Built the ${b.name}.${id === 'plot' ? ' It comes with a worn hoe.' : ''}`);
  return null;
}

export const toolCraftCost = (tier: number): Cost => ({ [METALS[tier - 1].bar]: TOOL_BARS, [TOOL_WOOD[METALS[tier - 1].id]]: TOOL_HANDLE_PLANKS }); // bars, and planks for the handle

export function toolCraftLock(s: GameState, slot: ToolSlot, tier: number): string | null {
  if (!s.buildings.anvil) return 'Needs the Anvil';
  if (slot === 'hoe' && !s.buildings.plot) return 'Needs the Farm';
  if (s.tools[slot].tier >= tier) return 'Owned';
  const m = METALS[tier - 1];
  if (level(s, 'smithing') < m.level) return `Needs Smithing ${m.level}`;
  const prev = METALS[tier - 2];
  if (prev && !s.trials.includes(prev.id)) return `Needs ${ageProjectName(prev.id)}`;
  return null;
}

export function craftTool(s: GameState, slot: ToolSlot, tier: number): string | null {
  const lock = toolCraftLock(s, slot, tier);
  if (lock) return fail(lock);
  const cost = toolCraftCost(tier);
  if (!canAfford(s, cost)) return fail('Not enough bars or planks');
  pay(s, cost);
  const plus = s.tools[slot].tier > 0 ? s.tools[slot].plus : 0; // a new tool keeps its levels (2026-12-10)
  s.tools[slot] = { tier, plus };
  addXp(s, 'smithing', TOOL_BARS * xpPerAction(METALS[tier - 1].rung));
  log(s, `Forged ${/^[AEIOU]/.test(TOOL_TIERS[tier]) ? 'an' : 'a'} ${TOOL_TIERS[tier]} ${TOOL_NAMES[slot].toLowerCase()}${plus ? `. It keeps your +${plus}` : ''}.`);
  return null;
}

export function toolUpgradeInfo(s: GameState, slot: ToolSlot): { cost: Cost; lock: string | null } {
  const t = s.tools[slot];
  if (t.tier === 0) return { cost: {}, lock: 'Worn tools cannot be upgraded' };
  if (t.plus >= TOOL_MAX_PLUS) return { cost: {}, lock: 'Top level' };
  // Tool levels: four per metal, paid in that metal's parts; a tool takes the levels of its own metal and below.
  if (t.plus >= t.tier * TOOL_PER_METAL) return { cost: {}, lock: `${TOOL_TIERS[t.tier]} tools stop at +${t.tier * TOOL_PER_METAL}` };
  const m = METALS[Math.floor(t.plus / TOOL_PER_METAL)];
  const part = PARTS.find((p) => p.metal === m.id)!;
  const parts = Math.ceil(toolUpgradeCost(m.rung, t.plus, part.perBar) * priceCut(s, t.plus));
  const cost = { [part.id]: parts, [TOOL_WOOD[m.id]]: Math.max(1, Math.ceil(parts / 5)) }; // a plank for every five parts
  return { cost, lock: s.buildings.anvil ? null : 'Needs the Anvil' };
}

export function upgradeTool(s: GameState, slot: ToolSlot): string | null {
  const { cost, lock } = toolUpgradeInfo(s, slot);
  if (lock) return fail(lock);
  if (!canAfford(s, cost)) return fail('Not enough parts or planks');
  pay(s, cost);
  const t = s.tools[slot];
  t.plus++;
  const parts = Object.values(cost)[0] ?? 0;
  const m = METALS[Math.floor((t.plus - 1) / TOOL_PER_METAL)];
  addXp(s, 'smithing', (parts / PARTS.find((p) => p.metal === m.id)!.perBar) * xpPerAction(m.rung));
  log(s, `${TOOL_TIERS[t.tier]} ${TOOL_NAMES[slot].toLowerCase()} is now +${t.plus}.`);
  return null;
}

export function packLock(s: GameState, id: string): string | null {
  const p = PACKS.find((x) => x.id === id)!;
  const cur = PACKS.find((x) => x.id === s.packId)!;
  if (cur.carry >= p.carry) return 'Owned';
  if (p.needs && !s.buildings[p.needs]) return `Needs ${BUILDINGS.find((b) => b.id === p.needs)!.name}`;
  if (p.smithing && level(s, 'smithing') < p.smithing) return `Needs Smithing ${p.smithing}`;
  if (p.crafting && level(s, 'crafting') < p.crafting) return `Needs Crafting ${p.crafting}`;
  if (p.construction && level(s, 'construction') < p.construction) return `Needs Construction ${p.construction}`;
  return null;
}

export function craftPack(s: GameState, id: string): string | null {
  const p = PACKS.find((x) => x.id === id)!;
  const lock = packLock(s, id);
  if (lock) return fail(lock);
  if (p.cost && !canAfford(s, p.cost)) return fail('Not enough materials');
  if (p.cost) pay(s, p.cost);
  s.packId = id;
  if (p.crafting) addXp(s, 'crafting', 10 * xpPerAction(rungForLevel(p.crafting)));
  if (p.construction) addXp(s, 'construction', 30 * xpPerAction(rungForLevel(p.construction)));
  log(s, `You now carry a ${p.name.toLowerCase()} (${p.carry}).`);
  return null;
}

export function upgradeStorehouse(s: GameState, pool: PoolId): string | null {
  const n = s.storehouse[pool];
  const cost = storehouseCost_(s, pool);
  const room = roomLock(s, cost); // the raw part has to fit (2026-12-06)
  if (room) return fail(room);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.storehouse[pool] = n + 1;
  addXp(s, 'construction', (5 + n) * xpPerAction(1));
  log(s, `${STORE_NAMES[pool]} level ${n + 1}.`);
  return null;
}

/** Why a building can't go up a level now (materials aside), or null. */
export function buildingLevelLock(s: GameState, id: BuildingId): string | null {
  if (!BUILDING_WORK[id]) return 'No levels';
  if (!s.buildings[id]) return 'Not built';
  const n = buildingLevel(s, id);
  if (n >= BUILDING_MAX_LEVEL) return 'Top level';
  // No Construction gate on levels (2026-12-06): Construction is for putting a building up. The Storehouse is the wall.
  return roomLock(s, buildingLevelCost_(s, id));
}

/**
 * The Kittens storage wall (2026-12-06): a price that asks for more of a raw item than the Storehouse can hold can't
 * be paid yet. Says how much it holds and how much is needed, or null.
 */
export function roomLock(s: GameState, cost: Cost): string | null {
  for (const [k, v] of Object.entries(cost) as [ItemId, number][]) {
    const cap = itemCap(s, k);
    if (cap !== null && v > cap) return `Needs a bigger Storehouse: it holds ${cap.toLocaleString('en-GB')} ${itemName(k, cap).toLowerCase()}, this needs ${Math.ceil(v).toLocaleString('en-GB')}`;
  }
  return null;
}

/** Put a building up a level: the work done there is 1.5% faster. */
export function upgradeBuildingLevel(s: GameState, id: BuildingId): string | null {
  const lock = buildingLevelLock(s, id);
  if (lock) return fail(lock);
  const n = buildingLevel(s, id);
  const cost = buildingLevelCost_(s, id);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.buildingLevels = { ...(s.buildingLevels ?? {}), [levelKey(id)]: n + 1 };
  addXp(s, 'construction', (5 + n) * xpPerAction(1));
  log(s, `${BUILDINGS.find((b) => b.id === levelKey(id))!.name} level ${n + 1}.`);
  return null;
}

export function workbenchLock(s: GameState, skill: WorkbenchSkill): string | null {
  const n = s.workbench[skill];
  if (n >= level(s, 'construction')) return `Level ${n + 1} needs Construction ${n + 1}`;
  return null;
}

export function upgradeWorkbench(s: GameState, skill: WorkbenchSkill): string | null {
  const lock = workbenchLock(s, skill);
  if (lock) return fail(lock);
  const n = s.workbench[skill];
  const cost = workbenchCost(n);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.workbench[skill] = n + 1;
  addXp(s, 'construction', (5 + n) * xpPerAction(1));
  log(s, `${WORKBENCH_NAMES[skill]} level ${n + 1}.`);
  return null;
}
