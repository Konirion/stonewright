// Game rules that change state. No DOM.
import { fadePerk, growPerk, perk } from './perks';
import { isTrade, tradeCrop, tradeItems, tradeStep } from './trades';
import { AREA_BUILD_SPEED, BUFFS, projectRef, projectThing, PROJECTS, DIAMOND, MAGMA, OXCART, TROLL_FAT, CREW_BOSS_FROM, ENEMIES } from './data';
import { STAT_LEVELS, queueStat } from './runlog';
import {
  ACOLYTE, ALTAR_XP, RIPEN, BOUNTY_EXTRA, WINDFALL_S, BANKED_S, CLEANCUT_EVERY, SECOND_WIND_S, DIVINING_ODDS,
  ageProjectName, AGILITY_ACTIONS_PER_TRIP, HANDCART, SHORTCUT_PER_LEVEL, BED_YIELD, buffTier, RITES, RITE_BASE, RITE_COST, RITE_COST_STEP, RITE_TOP, RITE_STREAK, RITE_STREAK_DAYS, SCAVENGE_S, SCAVENGE_BERRIES, POTION_FULL_H, type RiteId, ALTAR_MAX, altarCost, altarEfficiency, ENCHANT_ITEMS, ENCHANT_TARGETS, EnchantTarget, BUILDINGS, BuffId, BuildingId, CHAINS, ChainId, DISH_TARGET, GEAR_TARGET, CROPS, RINGS, RING_MAX_PLUS, RING_PLUS_STEP, RingId,
  BITE_SPEED, FRENZY, FOOD_CROP_PER_PICK, BONEMEAL_EXTRA, STRAPS_MAX, STRAP_CARRY, strapCost, strapLevel, SAPPHIRE, RUBY, EMERALD, ROAD_STEP, SCALE_ENCHANT_MULT, PLANK_TARGET, BAR_TARGET, WORKSHOP_MAX, WORKSHOP_TRACKS,
  WorkshopTrack, monumentBonus, PEARL_ENCHANT_MULT, IRRIGATION_MAX, IRRIGATION_STEP, IRRIGATION_FARMING, irrigationCost, FERTILE_MAX, FERTILE_STEP, FERTILE_FARMING, fertileCost, ringPlusCost, workshopCost, Cost, MetalDef, DISHES, DishDef, FISH_TOOLS, FishToolId, GEAR_PIECES, PLANT_SECONDS, bedCost, maxBeds, SELLABLE, ITEMS, ItemId, METALS, gearItem, NODES, NodeDef, PACKS, PARTS, PoolId, RECIPES, RecipeDef,
  SkillId, TOOL_BARS, TOOL_HANDLE_PLANKS, TOOL_WOOD, TOOL_NAMES, TOOL_TIERS, ToolSlot, WORKBENCH_NAMES, WorkbenchSkill, storehouseCost, workbenchCost, BUILDING_WORK, BUILDING_MAX_LEVEL, levelKey, buildingLevelCost,
  itemName,
} from './data';
import {
  BASE_ACTION, earlyXpBoost, enchantReach, enchantShare, TOOL_MAX_PLUS, TOOL_PER_METAL, TACKLE_PER_METAL, tackleMult, actionTime, BURNT_XP, burnLeft, cookBaseTime, cookXp, gatherBaseTime, gatherXp, MAGIC_XP_MULT, foodPerFish, growthHours, levelFromXp, rungForLevel, storageCap, toolPower, toolUpgradeCost,
  tripTime, VALLEY_AREAS, FIREPIT_BURN, FIREPIT_BURN_CAP, workbenchSpeed, xpPerAction, yieldBonus,
} from './formulas';
import { Commission, GameState, Job } from './state';
import { orderHooks } from './hooks';
import { addStrength, autoEquip, fightJob, fightStep, leaveFight, maxHp, restRate, runFight, strengthLevel, walkLeg } from './combat';
import { cartShedRoom, fittingBonus, storeBonus } from './works';
import { DISCS, STAR_XP, discLock, discMult, nextPart, oreWall, wallMult, discDone, partIn } from './star';
import { cellarsBonus, cutCost, priceCut, goodSoil, checkMastery, familyTeaching, inheritedPurse, heirloomCarry, heirloomCrew, extraPlots, masonsSpeed, HEIRLOOM_STEP, heirloomLevel, yardBase, legacyBonus, legacyStorage, legacyXp, masteryXpMult, oldSmithsMult } from './legacy';
import { areaPlace, areaTo, eatRation, expedition, exploreLock, exploreParts, exploreSeconds, exploredCount, finishStretch } from './explore';
import { depositAtOutpost, outpostAt, outpostWalk } from './outposts';
import { craftMult, SECRET_EFFECT, hasSecret, secretSeen, areaBuilt, areaTripMult, areaYieldMult, checkQuests, diaryHireRate, diaryXpMult, eventOn, eventSpeed, frenzyMult, gemMult, hirelingAreaMult, researchAmount, season, seasonSpeed, secretChance, secretFound, tally, diarySmeltMult, diaryPlankMult, diarySmithXp } from './journal';
import { CREW_REST_NUDGE_S, nudgesOn } from './nudges';
import { acolyteItem, cast, feedMana, manaRoom, manaWants, overflowWorth } from './spells';
import { RAISE_CUT, STAGES, projectNeed, raisedOf } from './staged';
import type { ProjectId } from './data';
import { CHALLENGE_REWARD, HARDCORE, LIGHT_PACK_CARRY, challengeDone, challengeOn } from './challenges';

const LOG_MAX = 60;

export function log(s: GameState, msg: string, at = s.lastTick): void {
  const top = s.log[0];
  if (top && top.msg === msg) { top.count = (top.count ?? 1) + 1; top.at = at; return; }
  s.log.unshift({ at, msg });
  if (s.log.length > LOG_MAX) s.log.length = LOG_MAX;
}

/** An in-world hint, logged every time its event happens. Hints point at mechanics without spelling out numbers. */
export function hint(s: GameState, msg: string): void {
  const top = s.log[0];
  if (top && top.msg === msg) { top.count = (top.count ?? 1) + 1; top.at = s.lastTick; return; }
  s.log.unshift({ at: s.lastTick, msg, hint: true });
  if (s.log.length > LOG_MAX) s.log.length = LOG_MAX;
}

export const level = (s: GameState, skill: SkillId): number => levelFromXp(s.xp[skill]);

export function addXp(s: GameState, skill: SkillId, amount: number): void {
  const before = level(s, skill);
  // The Scholar's Ring (2026-12-03) adds to the Learning buff.
  s.xp[skill] += amount * (1 + buffEffect(s, 'learning') + ringEffect(s, 'XP in every skill') + riteEffect(s, 'lore') + monumentBonus(s.monuments)) * earlyXpBoost(before) * diaryXpMult(s) * masteryXpMult(s, skill) * (1 + legacyXp(s))
    * (before < 20 && challengeDone(s, 'clock') ? CHALLENGE_REWARD.earlyXp : 1); // Against the clock's reward
  checkMastery(s, skill);
  const after = level(s, skill);
  if (after > before) log(s, `${skill[0].toUpperCase()}${skill.slice(1)} level ${after}!`);
  for (const L of STAT_LEVELS) if (before < L && after >= L) queueStat(s, `lv:${skill}:${L}`); // anonymous stats
  if (after > before && (skill === 'attack' || skill === 'defence')) autoEquip(s); // gear you've been saving can go on now
}

/**
 * What hirelings' work teaches you (2026-12-15): this share of the XP their work would give you, in the same skill.
 * They work at 20 to 60% of your speed, so one hireling is worth about a tenth of doing it yourself. An object so the
 * sims can turn it off.
 */
export const CREW_XP = { share: 0.25 };

/** XP for finished work: all of it to you for your own, a share for a hireling's (kept on them too, for their card). */
function workXp(s: GameState, rules: WorkerRules, skill: SkillId, amount: number): void {
  if (rules.player) { addXp(s, skill, amount); return; }
  const before = s.xp[skill];
  addXp(s, skill, amount * (CREW_XP.share && CREW_XP.share + familyTeaching(s)));
  const h = s.hirelings.find((x) => x.id === rules.id);
  if (h) (h.taught ??= {})[skill] = (h.taught[skill] ?? 0) + s.xp[skill] - before;
}

// ---------- Inventory ----------

export const have = (s: GameState, item: ItemId): number => s.bank[item] ?? 0;

export function canAfford(s: GameState, cost: Cost): boolean {
  return (Object.entries(cost) as [ItemId, number][]).every(([k, v]) => have(s, k) >= v - 1e-9);
}

export function pay(s: GameState, cost: Cost): void {
  for (const [k, v] of Object.entries(cost) as [ItemId, number][]) s.bank[k] = Math.max(0, have(s, k) - v);
}

export const itemCap = (s: GameState, item: ItemId): number | null => {
  const pool = ITEMS[item].pool;
  // Storage in layers (2026-12-06): the Cart shed adds to the base, storage buildings add a % with the rest.
  return pool ? Math.floor((storageCap(s.storehouse[pool]) + yardBase(s) + cartShedRoom(s)) * (1 + storeBonus(s, pool) + researchAmount(s, 'storage') + legacyStorage(s) + cellarsBonus(s) + (challengeDone(s, 'ironman') ? CHALLENGE_REWARD.ironmanStorage : 0))
    * (challengeOn(s, 'hardcore') ? HARDCORE.storage : 1)) : null; // Hardcore ironman: half; Ironman's reward: 10% more
};

export const packCapacity = (s: GameState): number => Math.min(challengeOn(s, 'light') ? LIGHT_PACK_CARRY : Infinity, // On Foot (a challenge run)
  Math.floor(Math.max(PACKS.find((p) => p.id === s.packId)!.carry, youHaveCart(s) ? HANDCART.carry : 0, hasOxcart(s, 'you') ? OXCART.carry : 0) * (1 + ringEffect(s, 'carry') + buffEffect(s, 'burden') + enchantBonus(s, 'pack') + STRENGTH_CARRY * (Math.min(99, strengthLevel(s)) - 1) + STRAP_CARRY * s.straps + researchAmount(s, 'carry') + perk(s, 'craft') + heirloomCarry(s))));

/** Strength: +0.5% pack capacity per level (Attributes). */
/** Roads (2026-12-06): each level cuts every trip leg by 1% of what's left, so 25 levels is −22%, 50 is −39%, 100 is −63%. */
export const roadMult = (s: GameState): number => (1 - ROAD_STEP) ** s.roads;

/**
 * The purse (2026-12-06): crowns have a cap, like Kittens' gold. 3,000 to start, 25% more for each Treasury level.
 * Crowns past it are lost (counted in stats.crownsLost); a commission can't be handed in while the purse is full.
 * Crowns you already hold above it are kept.
 */
export const PURSE_BASE = 3000;
export const PURSE_STEP = 1.25;
export const purseCap = (s: GameState): number => Math.floor(PURSE_BASE * PURSE_STEP ** (s.stores?.treasury ?? 0)) + inheritedPurse(s);
/** Add crowns up to the purse; returns how many went in. */
export function addCrowns(s: GameState, n: number): number {
  const room = Math.max(0, purseCap(s) - s.crowns);
  const got = Math.min(n, room);
  s.crowns += got;
  if (n > got) s.stats.crownsLost = (s.stats.crownsLost ?? 0) + (n - got);
  return got;
}

/** Strength: +0.5% pack capacity per level (Attributes). */
export const STRENGTH_CARRY = 0.5 / 98; // +50% carry at level 99 exactly (changed 2026-11-30 from 0.5%, which gave +49%)

/** The worn ring's effect: base × (1 + 0.05 × plus). Only one ring at a time. */
export function ringEffect(s: GameState, effect: string): number {
  const id = s.ringOn;
  if (!id) return 0;
  const def = RINGS.find((r) => r.id === id)!;
  if (def.effect !== effect) return 0;
  // effect = base × (1 + 0.15n + 0.0025 × (magicLevel − 1) + the enchantment); Magic only counts once you have the Sanctum.
  const magic = s.buildings.sanctum ? 0.0025 * (level(s, 'magic') - 1) : 0;
  return def.base * (1 + RING_PLUS_STEP * (s.rings[id]?.plus ?? 0) + magic + enchantBonus(s, `ring:${id}` as EnchantTarget));
}

/** The most a target's enchantment can give at your Magic level. */
export const enchantLimit = (s: GameState, target: EnchantTarget): number =>
  ENCHANT_TARGETS.find((t) => t.id === target)!.cap * enchantReach(level(s, 'magic'));
/** Enchantment bonus for a target: its limit now × the share its points give. `more`: with this many points added. */
export function enchantBonus(s: GameState, target: EnchantTarget, more = 0): number {
  const E = (s.enchant[target] ?? 0) + more;
  return E > 0 ? enchantLimit(s, target) * enchantShare(E) : 0;
}
/** Why you can't enchant this yet: you don't have it. */
export function enchantMissing(s: GameState, target: EnchantTarget): string | null {
  if (target.startsWith('ring:')) return s.rings[target.slice(5) as RingId] ? null : 'Make that ring first';
  if (target === 'tool:hoe') return s.buildings.plot ? null : 'Build the Farm first';
  if (target === 'tackle') return s.fishTools.length ? null : 'Make a fishing tool first';
  if (target === 'weapon') return s.equip.Weapon ? null : 'Make a weapon first';
  if (target === 'armour') return s.equip.Body || s.equip.Shield || s.equip.Helm ? null : 'Make some armour first';
  return null;
}

/** Is this buff open to you (its Herblore level)? A buff left on from before it was locked does nothing. */
export const buffOpen = (s: GameState, id: BuffId): boolean => level(s, 'herblore') >= BUFFS.find((b) => b.id === id)!.herblore;
/** What a buff drinks next: its own potion, strongest first, else plain doses at strength I. Null: nothing left. */
export function buffSource(s: GameState, id: BuffId): { tier: number; plain: boolean; left: number } | null {
  const p = s.potions?.[id];
  if (p) for (let t = 3; t >= 0; t--) if (p[t] > 0) return { tier: t, plain: false, left: p[t] };
  const left = have(s, 'doses');
  return left > 0 ? { tier: 0, plain: true, left } : null;
}
/** A buff's effect while it's on and there's something to drink. */
export function buffEffect(s: GameState, id: BuffId): number {
  if (s.buffs[id] === undefined || !buffOpen(s, id)) return 0;
  const from = buffSource(s, id);
  return from ? buffTier(from.tier).effect : 0;
}

/** Seconds a potion's own doses last, strongest first. Plain doses aren't counted: every potion shares those. */
export const potionSeconds = (s: GameState, id: BuffId): number =>
  (s.potions?.[id] ?? []).reduce((a, n, t) => a + (n / buffTier(t).perHour) * 3600, 0);

// ---------- Rites ----------

/** What a rite gives at your Magic level: 3% to 5%. */
export const riteSize = (s: GameState): number => RITE_BASE + ((RITE_TOP - RITE_BASE) * (level(s, 'magic') - 1)) / 98;
/** What the rite you hold has grown by, from the mornings you've paid for it. */
export const riteStreak = (s: GameState): number => RITE_STREAK * Math.min(RITE_STREAK_DAYS, s.riteDays ?? 0);
/** The rite's effect while it's held and paid for. */
export const riteEffect = (s: GameState, id: RiteId): number => (s.rite === id && s.riteOk ? riteSize(s) + riteStreak(s) : 0);
/** Crowns a day: more with each age after the Sanctum's. */
export const riteCost = (s: GameState): number => Math.round(RITE_COST * RITE_COST_STEP ** Math.max(0, s.trials.length - 3));
export function riteLock(s: GameState, id: RiteId): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  const m = RITES.find((x) => x.id === id)!.magic;
  return level(s, 'magic') < m ? `Needs Magic ${m}` : null;
}
/** Hold a rite, paying for today, or stop with null. */
export function setRite(s: GameState, id: RiteId | null): string | null {
  if (id === null) { s.rite = undefined; s.riteOk = undefined; s.riteDays = undefined; return null; }
  const lock = riteLock(s, id);
  if (lock) return lock;
  if (s.rite === id && s.riteOk) return null;
  if (s.crowns < riteCost(s)) return `Needs ${riteCost(s)} crowns`;
  s.crowns -= riteCost(s);
  if (s.rite !== id) s.riteDays = 0;
  s.rite = id;
  s.riteOk = true;
  return null;
}
/** Each morning, after the wages: pay for the day, or go without until a morning you can. */
export function payRite(s: GameState): void {
  if (!s.rite) return;
  const ok = s.crowns >= riteCost(s);
  if (ok) { s.crowns -= riteCost(s); s.riteDays = Math.min(RITE_STREAK_DAYS, (s.riteDays ?? 0) + 1); }
  else if (s.riteOk) log(s, `Not enough crowns for the ${RITES.find((x) => x.id === s.rite)!.name} today.`);
  s.riteOk = ok;
}

// ---------- Gathering ----------

export const nodeById = (id: string): NodeDef => NODES.find((n) => n.id === id)!;

// Tool rule (review #6): a node's tool tier is its own rung. One tier below still works at ×4 action time,
// which is how you mine the ore for the next pickaxe. Two or more below can't gather. Worn tools count as tier 1.
export const UNDER_TIER_PENALTY = 4;

/** The tier a tool counts as for access: Worn (0) counts as tier 1. */
const accessTier = (tier: number): number => Math.max(1, tier);

const isFishTool = (t: NodeDef['tool']): t is FishToolId => FISH_TOOLS.some((f) => f.id === t); // every tool on the belt, not a hand-kept list

/** How many tiers the equipped tool is below the node (0 = full speed). Fishing tools are per fish, so never short. */
export function tiersShort(s: GameState, n: NodeDef): number {
  if (isFishTool(n.tool)) return 0;
  return Math.max(0, neededToolTier(n) - accessTier(s.tools[n.tool].tier));
}
/** The tool tier a node needs for full speed: the newest metal at or below its rung (an Adamantine axe for rung-8 ironwood). */
export const neededToolTier = (n: NodeDef): number => METALS.filter((m) => m.rung <= n.rung).length;
/** The rung a tool tier works at, for its power (Orichalcum is tier 8 but rung 9). Worn tools stay 0. */
export const toolRung = (tier: number): number => (tier === 0 ? 0 : METALS[tier - 1].rung);

const SKILL_LABEL: Record<string, string> = {
  mining: 'Mining', woodcutting: 'Woodcutting', fishing: 'Fishing', farming: 'Farming', smithing: 'Smithing',
  cooking: 'Cooking', construction: 'Construction', crafting: 'Crafting', herblore: 'Herblore', magic: 'Magic',
  attack: 'Attack', defence: 'Defence',
};

/** "a Bronze", "an Iron". */
export const withArticle = (word: string): string => `${/^[AEIOU]/i.test(word) ? 'an' : 'a'} ${word}`;

/** Why a node can't be gathered, or null. */
export function nodeLock(s: GameState, n: NodeDef): string | null {
  if (!s.discovered.includes(n.id)) return `Not found yet: explore ${areaTo(n.rung)}`;
  if (n.project && !s.projects.includes(n.project)) return `Needs ${projectRef(PROJECTS.find((p) => p.id === n.project)!)}`;
  if (n.building && !s.buildings[n.building]) return `Needs the ${BUILDINGS.find((b) => b.id === n.building)!.name}`;
  if (level(s, n.skill) < n.level) return `Needs ${SKILL_LABEL[n.skill]} ${n.level}`;
  if (isFishTool(n.tool)) {
    if (!s.fishTools.includes(n.tool)) return `Needs a ${FISH_TOOLS.find((t) => t.id === n.tool)!.name}`;
    return null;
  }
  if (tiersShort(s, n) >= 2) return `Needs at least ${withArticle(TOOL_TIERS[neededToolTier(n) - 1])} ${TOOL_NAMES[n.tool].toLowerCase()}`;
  return null;
}

/**
 * Why hirelings won't gather at a spot, or null (data.ts CREW_BOSS_FROM, 2026-12-07): from the Saltreach on, not until
 * you've beaten the area's boss. You can still go yourself. A node's rung is its area.
 */
export function crewLock(s: GameState, n: NodeDef): string | null {
  const boss = crewBoss(s, n.rung);
  return boss ? `Hirelings won't work ${areaPlace(n.rung)} until ${boss} is beaten` : null;
}
/** The boss that keeps your crew and Works out of an area, or null. */
export function crewBoss(s: GameState, area: number): string | null {
  if (area < CREW_BOSS_FROM || (s.bosses[area] ?? 0) > 0) return null;
  return ENEMIES.find((x) => x.area === area)?.boss.replace(/^The /, 'the ') ?? null;
}

/** The time of day (the town clock: 20-minute days, four phases). */
export const dayPhase = (s: GameState): 'Morning' | 'Day' | 'Evening' | 'Night' =>
  (['Morning', 'Day', 'Evening', 'Night'] as const)[Math.min(3, Math.floor(((s.time % 1200) / 1200) * 4))];

/** Fishing: is this fish biting right now? */
export const biting = (s: GameState, n: NodeDef): boolean => !!n.bite && dayPhase(s) === n.bite;

/** Divining: the day's first ore comes with a gem your level and the rock allow, mostly the common ones. */
function divine(s: GameState, n: NodeDef): void {
  const mining = level(s, 'mining');
  const can = ([['sapphire', SAPPHIRE], ['emerald', EMERALD], ['ruby', RUBY], ['diamond', DIAMOND]] as const).filter(([, g]) => n.rung >= g.minRung && mining >= g.mining);
  if (!can.length || !cast(s, 'divining')) return;
  let roll = rand01(s) * can.reduce((a, [id]) => a + DIVINING_ODDS[id], 0);
  const [gem] = can.find(([id]) => (roll -= DIVINING_ODDS[id]) < 0) ?? can[0];
  s.bank[gem] = have(s, gem) + 1;
  tally(s, `gem:${gem}:${n.rung}`);
  log(s, `Divining found ${withArticle(gem)}.`);
}

/** Secrets you can come across while gathering (2026-12-01). */
function gatherSecrets(s: GameState, n: NodeDef): void {
  const ph = dayPhase(s);
  if (n.id === 'stone' && ph === 'Morning' && rollUnder(s, secretChance(s, 'ringingStone')))
    secretSeen(s, 'ringingStone', 'One stone in the quarry rings like a bell when you strike it. You stop and listen until it fades.', 'The ringing stone sounds again.');
  if (n.item === 'hardwood' && ph === 'Evening' && rollUnder(s, secretChance(s, 'owlOak')))
    secretSeen(s, 'owlOak', 'An owl comes out of a hollow oak at dusk and flies low between the trees. You follow it and find a quicker path.', 'The owl is out over the oaks again.');
  if (n.rung === 6 && ph === 'Night' && season(s) === 'Winter' && rollUnder(s, secretChance(s, 'mistLights')))
    secretSeen(s, 'mistLights', 'Green lights move slowly across the sky over Mistmere. You watch until your hands are cold.', 'The lights are over Mistmere again tonight.');
}

/**
 * What one action of a recipe makes. Brewing makes doses by formula (Herblore and potions): (0.5 + 0.01 × Herblore)
 * × 1.2^(herb tier − 1), so a brew makes part of a dose early on (0.61 glimmerleaf at Herblore 1) and more as you level.
 */
export const brewOutputs = (s: GameState, r: RecipeDef): Cost => (r.brewTier
  ? { doses: (0.5 + 0.01 * level(s, 'herblore')) * 1.2 ** (r.brewTier - 1) * (r.brewMult ?? 1) * (1 + researchAmount(s, 'doses')) }
  : r.outputs);

export function gatherTime(s: GameState, n: NodeDef): number {
  if (isFishTool(n.tool)) {
    const ft = FISH_TOOLS.find((t) => t.id === n.tool)!;
    return gatherBaseTime(n) / (toolPower(ft.tier, 0) * tackleMult(s.tackle) * (1 + enchantBonus(s, 'tackle'))) / speedFor(s, n.skill, n.rung, n.building) / (biting(s, n) ? BITE_SPEED : 1);
  }
  const tool = s.tools[n.tool];
  const penalty = tiersShort(s, n) === 1 ? UNDER_TIER_PENALTY : 1;
  const enchanted = 1 + enchantBonus(s, `tool:${n.tool}` as EnchantTarget);
  const ash = n.rung === 7 && n.skill === 'mining' && eventOn(s, 'ashfall') ? 1.1 : 1; // ashfall loosens the seams on the Steps
  const wall = oreWall(s, n); // the late metals (star.ts WALL)
  return (gatherBaseTime(n) * penalty * wall) / (toolPower(toolRung(tool.tier), tool.plus) * enchanted * ash) / speedFor(s, n.skill, n.rung);
}

export const gatherYield = (s: GameState, n: NodeDef): number =>
  (1 + yieldBonus(level(s, n.skill)) + ringEffect(s, 'gather yield') + buffEffect(s, 'harvest') + riteEffect(s, 'plenty') + researchAmount(s, 'yield', n.skill)) * areaYieldMult(s, n);

/**
 * Speed bonuses (regrouped 2026-12-01; design doc: Bonuses). Three groups, applied the same way everywhere:
 * gear multiplies (tool tier and +n, enchanting, tackle: in gatherTime), everything from the town and earned along
 * the way adds together (this list), and Legacy multiplies on top. Haste, a potion, shortens every step, trips too.
 */
export interface SpeedPart { label: string; value: number }
/**
 * Every speed term, with its label made only when asked (2026-12-06: speedFor runs on every step, and building the
 * labels was a tenth of a sim's time). speedParts lists them for the UI; speedFor only adds them up.
 */
function speedTerms(s: GameState, skill: SkillId, area: number | undefined, building: BuildingId | undefined, add: (label: () => string, value: number) => void): void {
  // The building the work happens at (2026-12-02; replaced the per-skill workbenches).
  if (building && BUILDING_WORK[building] && building !== 'plot') { // the Farm's give crops per pick (farmPerPick)
    const name = () => BUILDINGS.find((b) => b.id === levelKey(building))!.name;
    add(() => `${name()} level ${buildingLevel(s, building)}`, workbenchSpeed(buildingLevel(s, building)) - 1);
    add(() => `${name()} fittings`, fittingBonus(s, building)); // 2026-12-06
  }
  add(() => 'Research', researchAmount(s, 'speed', skill));
  add(() => `${season(s)}`, seasonSpeed(s, skill));
  const ghost = s.secrets.includes('ghostLight') && skill === 'smithing' ? 0.02 : 0; // the ghost light (a secret)
  add(() => "Today's event", eventSpeed(s, skill) - ghost);
  add(() => 'The ghost light (a secret)', ghost);
  add(() => 'One Pair of Hands (a challenge)', challengeDone(s, 'lone') ? CHALLENGE_REWARD.loneSpeed : 0);
  add(() => 'Hardcore Ironman (a challenge)', challengeDone(s, 'hardcore') ? CHALLENGE_REWARD.hardcoreSpeed : 0);
  add(() => 'A Quiet Life (a challenge)', challengeDone(s, 'peaceful') && (skill === 'smithing' || skill === 'crafting') ? CHALLENGE_REWARD.craftSpeed : 0);
  add(() => "Masons' marks (an heirloom)", masonsSpeed(s)); // 2026-12-15
  add(() => 'Town monuments', monumentBonus(s.monuments)); // 2026-12-15
  // An area build makes gathering in its own area faster (Town: Area builds). A node's rung is its area.
  if (area !== undefined) add(() => 'Area build', areaBuilt(s, area) ? AREA_BUILD_SPEED : 0);
}
export function speedParts(s: GameState, skill: SkillId, area?: number, building?: BuildingId): SpeedPart[] {
  const out: SpeedPart[] = [];
  speedTerms(s, skill, area, building, (label, value) => { if (Math.abs(value) > 1e-9) out.push({ label: label(), value }); });
  return out;
}

/** A skill's speed from the town and Legacy (gear is applied by the action itself). `area`: a gathering spot's area. */
export function speedFor(s: GameState, skill: SkillId, area?: number, building?: BuildingId): number {
  let sum = 0;
  speedTerms(s, skill, area, building, (_label, value) => { if (Math.abs(value) > 1e-9) sum += value; });
  return (1 + sum) * (1 + legacyBonus(s));
}

/** A building's level (the Firepit shares the Kitchen's). */
export const buildingLevel = (s: GameState, id: BuildingId): number => s.buildingLevels?.[levelKey(id)] ?? 0;

// ---------- Station recipes (smelt, forge, saw, charcoal) ----------

export const metalById = (id: string) => METALS.find((m) => m.id === id)!;
export const recipeById = (id: string): RecipeDef => RECIPES.find((r) => r.id === id)!;
const SKILL_NAME = SKILL_LABEL;

/**
 * The action floor (design doc: Levels and XP, The 2-second floor): no action is faster than 2 s. Speed past
 * that turns into more per action at the same rate, so a 1 s action becomes a 2 s action that gives twice as much.
 */
export const MIN_ACTION_S = 2;
/** How much one action gives at a raw time of `t` seconds: 1 down to the floor, then 2 / t. */
export const floorMult = (t: number): number => Math.max(1, MIN_ACTION_S / t);
/** One gathering action's raw time, before the floor (a frenzy is faster). */
const gatherRaw = (s: GameState, n: NodeDef, j: { frenzy?: number }): number => gatherTime(s, n) / (j.frenzy && biting(s, n) ? FRENZY.speed : 1);

export const isSmelt = (r: RecipeDef): boolean => r.id.startsWith('smelt-');
/**
 * Forging at the anvil (parts, weapons and armour) is 20% faster than its listed time (2026-12-02), so the anvil gives
 * 25% more Smithing XP an hour than smelting. Test players' Smithing fell 10+ levels behind Mining, and every age project
 * needs a Smithing level. Prices still use the listed time (town.ts itemValueSeconds), so commissions pay the same.
 */
export const ANVIL_SPEED = 1.25;
/**
 * Smelting is a third faster than its listed time (2026-12-03: 8 s for a 12 s heat), and forging at the anvil gives 20%
 * more XP. Each smelt or forge gave the same XP as one pickaxe swing but took twice as long, and used up ore and fuel
 * besides, so Smithing earned half of Mining's XP an hour: players fell 10+ levels behind, and an hour of mining made
 * twice the ore an hour of smelting could use, so ore was lost to full stores. Prices still use the listed time.
 */
export const SMELT_SPEED = 1.5;
/**
 * What a Smithing or Crafting level gives (2026-12-03; before, only new recipes): each Smithing level is a 0.25% chance
 * a smelt burns no fuel (coal or charcoal), 25% at 99, which matters most later when every bar takes several coal; each
 * Crafting level is a 0.25% chance a craft makes twice as much, for twice the XP, on top of Leather Aprons research.
 */
export const SMITH_FUEL_SAVE = 0.0025;
export const CRAFT_DOUBLE = 0.0025;
export const fuelSaveChance = (s: GameState): number => SMITH_FUEL_SAVE * level(s, 'smithing');
export const craftDoubleChance = (s: GameState): number => CRAFT_DOUBLE * level(s, 'crafting') + researchAmount(s, 'extra', 'crafting');
export const FORGE_XP = 1.2;

export function recipeTime(s: GameState, r: RecipeDef): number {
  // Smelting: a magma crystal in the furnace (1.5x), and the Ashen Steps diary's boon.
  const smelt = isSmelt(r) ? SMELT_SPEED * (s.crystalHeat > 0 ? MAGMA.speed : 1) * diarySmeltMult(s) * oldSmithsMult(s) : 1;
  const anvil = r.skill === 'smithing' && r.station === 'anvil' ? ANVIL_SPEED : 1;
  return (actionTime(r.base, r.rung) * recipeWall(s, r)) / speedFor(s, r.skill, undefined, r.station) / smelt / anvil / recipeDisc(s, r);
}
/** The rung of the metal a recipe works (smelting it, or forging from its bars), or 0: silver, gold and the rest aren't metals of an age. */
const METAL_RUNG = new Map<string, number>();
export function metalRung(r: RecipeDef): number {
  let v = METAL_RUNG.get(r.id);
  if (v === undefined) METAL_RUNG.set(r.id, v = r.skill === 'smithing' ? METALS.find((m) => r.outputs[m.bar] || r.inputs[m.bar])?.rung ?? 0 : 0);
  return v;
}
/** The wall on a late metal's recipes, and a finished disc's 5% (star.ts). Seam ore is harder than scrap: rung 10. */
export const recipeWall = (s: GameState, r: RecipeDef): number => (metalRung(r) ? wallMult(s, Math.max(metalRung(r), r.rung)) : 1);
const recipeDisc = (s: GameState, r: RecipeDef): number => (metalRung(r) ? discMult(s, metalRung(r)) : 1);

/**
 * What a recipe takes right now: with the coal toggle on, coal stands in for charcoal one for one (Fuel by era:
 * a coal costs about the same work as a charcoal, so this is a convenience, not a bonus).
 */
export function inputsOf(s: GameState, r: RecipeDef): Cost {
  // Craft efficiency (2026-12-06, journal.ts craftMult): the raw items a recipe turns into goods cost up to twice as
  // much until the family's books are read. Fuel (charcoal, coal) and charcoal itself are left alone.
  const m = r.id === 'charcoal' ? 1 : craftMult(s, r.station);
  const base: Cost = m === 1 ? r.inputs : Object.fromEntries((Object.entries(r.inputs) as [ItemId, number][])
    .map(([k, v]) => [k, ITEMS[k].pool && k !== 'coal' && k !== 'charcoal' ? v * m : v]));
  const fueled = !s.coalFuel || base.charcoal === undefined || r.id === 'charcoal' ? base
    : (({ charcoal, ...rest }) => ({ ...rest, coal: (rest.coal ?? 0) + charcoal! }))(base);
  // Better Bellows (research, 2026-12-02): smelting burns less fuel.
  const less = isSmelt(r) ? researchAmount(s, 'fuel') : 0;
  if (!less) return fueled;
  return Object.fromEntries((Object.entries(fueled) as [ItemId, number][]).map(([k, v]) => [k, k === 'charcoal' || k === 'coal' ? v * (1 - less) : v]));
}

/** Lures in use: switched on (the default) and at least one in the Storehouse. */
export const luring = (s: GameState): boolean => s.useLures !== false && have(s, 'lures') >= 1;

/** Why a recipe can't run at all (station or level), or null. Missing inputs are checked separately. */
/** Have you ever found this item? Uses of combat drops stay hidden until then. */
export const found = (s: GameState, item: ItemId): boolean => s.found.includes(item);

/**
 * Whether the player knows an item yet (2026-12-03): they've had some, or can gather or make it now. Costs show
 * anything else as "???", so a later level's teak planks don't give the teak away early.
 */
export function itemKnown(s: GameState, item: ItemId): boolean {
  if (have(s, item) > 0 || (s.tally[item] ?? 0) > 0 || s.made.includes(item) || s.found.includes(item)) return true;
  if (NODES.some((n) => n.item === item && !nodeLock(s, n))) return true;
  return RECIPES.some((r) => (r.outputs as Record<string, number>)[item] && !recipeLock(s, r));
}

/**
 * A gathered input (ore, logs, coal, fish) a recipe needs that you have none of and haven't found where to get
 * (2026-12-03 for logs; 2026-12-04 coal, then every gathered input: a player tried to smelt steel before finding a
 * coal seam). The recipe stays hidden until you find it.
 */
export function unfoundInput(s: GameState, r: RecipeDef, depth = 0): ItemId | null {
  for (const k of Object.keys(r.inputs) as ItemId[]) {
    if (have(s, k) > 0) continue;
    const from = NODES.filter((n) => n.item === k);
    if (from.length) {
      if (!from.some((n) => s.discovered.includes(n.id))) return k;
      continue;
    }
    // A made input counts as unfound when every recipe for it is (2026-12-07: mithril springs and gear showed
    // before the mithril vein was found, because only gathered inputs were checked).
    if (depth >= 4) continue;
    const makers = RECIPES.filter((x) => (x.outputs[k] ?? 0) > 0);
    // Name the gathered item at the bottom (mithril ore, not the bar), so the hint points at the right place.
    const under = makers.map((x) => unfoundInput(s, x, depth + 1));
    if (makers.length && under.every((u) => u)) return under[0];
  }
  return null;
}

export function recipeLock(s: GameState, r: RecipeDef): string | null {
  if (r.needsFound && !found(s, r.needsFound)) return 'Not found yet';
  // A recipe whose raw input comes from a spot you haven't found yet stays hidden (2026-12-03): no sawing teak
  // planks before you've found the teak forest, however high your Construction is.
  if (!s.buildings[r.station]) return `Needs the ${BUILDINGS.find((b) => b.id === r.station)!.name}`;
  if (level(s, r.skill) < r.level) return `Needs ${SKILL_NAME[r.skill]} ${r.level}`;
  if (r.trial && !s.trials.includes(r.trial)) return `Needs ${ageProjectName(r.trial)}`;
  if (unfoundInput(s, r)) return 'Not found yet'; // last, so an age or level lock is named first
  return null;
}

/** How many of a metal's four gear pieces you have ever forged (selling or displaying them doesn't undo a trial). */
export function trialProgress(s: GameState, metal: string): number {
  return GEAR_PIECES.filter((p) => s.made.includes(gearItem(metal as 'bronze', p.slot)) || have(s, gearItem(metal as 'bronze', p.slot)) >= 1).length;
}

// Trials are finished by tier quests now (journal.ts: checkQuests).

/** Why the next action can't start for lack of inputs or room, or null. */
export function recipeShort(s: GameState, r: RecipeDef): string | null {
  if (!canAfford(s, inputsOf(s, r))) return 'Not enough materials';
  for (const [k, v] of Object.entries(r.outputs) as [ItemId, number][]) {
    const cap = itemCap(s, k);
    if (cap !== null && have(s, k) + v > cap + 1e-9) return `${ITEMS[k].name} storehouse is full`;
  }
  return null;
}

// ---------- Jobs (you and your hirelings) ----------

/** Anyone who can work a job. GameState is your own worker; each hireling is another. */
export interface Worker { job: Job | null; pack: Partial<Record<ItemId, number>> }
export interface WorkerRules { name: string | null; carry: number; player: boolean; quiet?: boolean; /** Hirelings: whose plots they tend. */ id?: number; /** Trip-time multiplier from a vehicle. */ tripMult?: number }

/** Hirelings carry a hired satchel (Hirelings: hauling). */
export const HIRELING_CARRY = 20;
/** Workshop: each level is +0.5% (hireling speed, carry), or +0.5 points of rate for Mentors (doubled 2026-12-01). */
export const WORKSHOP_STEP = 0.01; // +1% a level, 20 levels (2026-12-06; was +0.5% over 40)
export const hirelingCarry = (s: GameState): number => (challengeOn(s, 'light') ? LIGHT_PACK_CARRY : Math.floor(HIRELING_CARRY * (1 + WORKSHOP_STEP * s.workshop.harness)));
const playerRules = (s: GameState): WorkerRules => ({ name: null, carry: packCapacity(s), player: true, tripMult: vehicleTripMult(s, 'you') });
/** Who has an Ox cart (it's used instead of a Handcart). */
export const hasOxcart = (s: GameState, holder: 'you' | number): boolean => s.oxHolders.includes(holder);
/** A vehicle's trip multiplier for you or a hireling: the Ox cart's, else the Handcart's, else 1. */
export const vehicleTripMult = (s: GameState, holder: 'you' | number): number =>
  hasOxcart(s, holder) ? OXCART.tripMult : s.cartHolders.includes(holder) ? HANDCART.tripMult : 1;

export const youHaveCart = (s: GameState): boolean => s.cartHolders.includes('you');
/** Does hireling i have a Handcart? */
export const hirelingHasCart = (s: GameState, i: number): boolean => !!s.hirelings[i] && s.cartHolders.includes(s.hirelings[i].id);
/** Carts built but not given to anyone. */
export const freeCarts = (s: GameState): number => s.carts - s.cartHolders.length;

/** Give a cart to you or a hireling (from the free ones), or take one back. */
export function assignCart(s: GameState, holder: 'you' | number, give: boolean): string | null {
  const has = s.cartHolders.includes(holder);
  if (give) {
    if (has) return 'Already has one';
    if (freeCarts(s) <= 0) return 'No free Handcart: take one back or build another';
    s.cartHolders.push(holder);
  } else {
    if (!has) return 'Has no Handcart';
    s.cartHolders = s.cartHolders.filter((x) => x !== holder);
  }
  return null;
}
const hirelingRules = (s: GameState, i: number, quiet = false): WorkerRules => {
  const cart = hirelingHasCart(s, i);
  const h = s.hirelings[i];
  const ox = hasOxcart(s, h.id);
  return {
    name: h.name, player: false, quiet, id: h.id,
    carry: (ox || cart) && !challengeOn(s, 'light') ? Math.floor((ox ? OXCART.carry : HANDCART.carry) * (1 + WORKSHOP_STEP * s.workshop.harness)) : hirelingCarry(s),
    tripMult: vehicleTripMult(s, h.id),
  };
};

/** How much a hireling carries a trip: on foot or with a cart, and the Workshop's Harnesses. */
export const hirelingCarryNow = (s: GameState, h: GameState['hirelings'][number]): number => hirelingRules(s, s.hirelings.indexOf(h)).carry;

export const agilityLevel = (s: GameState): number => Math.min(99, levelFromXp(s.agility));
/** Chance per trip leg to find a shortcut that halves it. */
export const shortcutChance = (s: GameState): number => SHORTCUT_PER_LEVEL * Math.min(99, agilityLevel(s)) * (hasSecret(s, 'owlOak') ? SECRET_EFFECT.shortcuts : 1);

export function addAgility(s: GameState, xp: number): void {
  const before = agilityLevel(s);
  s.agility += xp;
  const after = agilityLevel(s);
  if (after > before) log(s, `Agility level ${after}!`);
}

export const packCount = (w: Worker): number => Object.values(w.pack).reduce((a, b) => a + (b ?? 0), 0);

/** Where the altar's overflow can go: the Sanctum is built and the target exists. */
export function altarReady(s: GameState): EnchantTarget | null {
  const t = s.altar;
  if (!t || !s.buildings.sanctum || enchantMissing(s, t)) return null;
  return t;
}

export function setAltar(s: GameState, target: EnchantTarget | null): void {
  s.altar = target;
}

export function altarLock(s: GameState): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  if (s.altarLevel >= ALTAR_MAX) return 'Top level';
  const need = 10 * (s.altarLevel + 1);
  if (level(s, 'magic') < need) return `Needs Magic ${need}`;
  return null;
}

/** Attune the altar: overflow turns into a little more enchantment. */
export function upgradeAltar(s: GameState): string | null {
  const lock = altarLock(s);
  if (lock) return lock;
  const cost = altarCost(s.altarLevel);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.altarLevel += 1;
  log(s, 'The altar grows stronger.');
  return null;
}

/**
 * Overflow (review #46): items past a raw pool's cap feed the altar if it's set and you can channel their tier,
 * at half the rate of enchanting by hand (1.2^(tier−1) E per 40 items) and a quarter of its Magic XP. The mana bar fills
 * first (spells.ts). Returns what was lost.
 */
function overflow(s: GameState, item: ItemId, n: number): number {
  n -= feedMana(s, n);
  if (n <= 1e-9) return 0;
  const target = altarReady(s);
  const tier = rawRung(item);
  if (!target || tier < 1 || tier > magicTier(s)) {
    const pool = ITEMS[item].pool;
    if (pool) (s.stats.lostByPool ??= {})[pool] = (s.stats.lostByPool[pool] ?? 0) + n;
    (s.stats.lostByItem ??= {})[item] = (s.stats.lostByItem[item] ?? 0) + n;
    return n;
  }
  s.enchant[target] = (s.enchant[target] ?? 0) + (n * overflowWorth(s) * altarEfficiency(s.altarLevel) / ENCHANT_ITEMS) * 1.2 ** (tier - 1);
  s.altarItems += n;
  addXp(s, 'magic', (n / ENCHANT_ITEMS) * xpPerAction(tier) * MAGIC_XP_MULT * ALTAR_XP);
  return 0;
}

/** Deposit a pack into the Storehouse. Raw items above their cap feed the altar, or are lost. */
/** A round trip to an area: to the outpost (a valley-head walk) where there is one, or all the way home. */
export const tripFor = (s: GameState, rung: number): number => (outpostAt(s, rung) ? tripTime(VALLEY_AREAS) * outpostWalk(s, rung) : tripTime(rung));

export function deposit(s: GameState, w: Worker, rules: WorkerRules, area?: number): void {
  if (area !== undefined && outpostAt(s, area)) {
    depositAtOutpost(s, area, w.pack);
    w.pack = {};
    if (rules.player) s.stats.trips += 1;
    return;
  }
  let lost = 0;
  let drawn = 0;
  const left: ItemId[] = [];
  const keep: Partial<Record<ItemId, number>> = {};
  // You, gathering this item with no altar to take the overflow: what doesn't fit stays in your pack for later
  // instead of being left on the ground.
  const gathering = rules.player && w.job?.kind === 'gather' && w.job.then === undefined ? nodeById(w.job.node).item : null; // not when the job ends here
  const altarOn = !!altarReady(s);
  for (const [k, v] of Object.entries(w.pack) as [ItemId, number][]) {
    const cap = itemCap(s, k) ?? Infinity;
    const next = have(s, k) + v;
    if (next > cap) {
      if (k === gathering && !(altarOn && rawRung(k) >= 1 && rawRung(k) <= magicTier(s))) {
        const over = next - cap - feedMana(s, next - cap);
        if (over > 1e-9) keep[k] = over;
      }
      else {
        const l = overflow(s, k, next - cap);
        lost += l;
        drawn += next - cap - l;
        if (l >= 1) left.push(k);
      }
    }
    s.bank[k] = Math.min(cap, next);
  }
  w.pack = keep;
  if (rules.player) s.stats.trips += 1;
  if (lost >= 1) {
    s.lostToCap += lost;
    // Name what didn't fit, so you know which part of the Storehouse to build up. No count, so repeats stack (×N).
    const names = left.map((k) => itemName(k, 2).toLowerCase());
    const what = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'that';
    log(s, `The Storehouse has no room for more ${what}. You leave the rest on the ground.`);
  } else if (drawn >= 1 && altarOn) {
    hint(s, "The altar takes what the Storehouse can't hold.");
  }
}

/** Seconds the current step takes at your speed, for progress bars. Hirelings run the same steps slower. */
export function stepDuration(s: GameState, job: Job, player = true): number {
  return stepDurationFor(s, job, player, player ? vehicleTripMult(s, 'you') : 1);
}

function stepDurationFor(s: GameState, job: Job, player: boolean, tripMult = 1): number {
  let d = baseStepDuration(s, job);
  if (job.kind === 'fight') return fightStep(s, job);
  if (job.kind === 'star' || job.kind === 'raise') return d; // the Masterwork: nothing makes it faster
  if (job.kind === 'explore' && (job.phase === 'out' || job.phase === 'back')) return walkLeg(s, job.area);
  if (job.kind === 'gather' && job.phase !== 'gather') d *= tripMult * (job.short ? 0.5 : 1) * roadMult(s) * areaTripMult(s, nodeById(job.node).rung);
  if (!player) return d / (1 + buffEffect(s, 'haste') * perk(s, 'herb')); // a herbalist shares your potions with the crew
  const trip = job.kind === 'gather' && job.phase !== 'gather' ? 1 - ringEffect(s, 'trip time') - perk(s, 'gather') - riteEffect(s, 'road') : 1;
  return (d * trip) / (1 + buffEffect(s, 'haste') + perkSpeed(s, job) + (job.kind === 'craft' || job.kind === 'cook' ? riteEffect(s, 'maker') : 0));
}
/** A smith makes your smithing faster, a builder your sawing and stonework (perks.ts). */
function perkSpeed(s: GameState, job: Job): number {
  const skill = job.kind === 'craft' ? recipeById(job.recipe).skill : null;
  return skill === 'smithing' ? perk(s, 'metal') : skill === 'construction' ? perk(s, 'wood') : 0;
}

function baseStepDuration(s: GameState, job: Job): number {
  switch (job.kind) {
    case 'gather': {
      const n = nodeById(job.node);
      if (job.phase !== 'gather') return tripFor(s, n.rung) / 2;
      return Math.max(MIN_ACTION_S, gatherRaw(s, n, job));
    }
    case 'craft':
      return Math.max(MIN_ACTION_S, recipeTime(s, recipeById(job.recipe)));
    case 'trade':
    case 'chain':
      return DAY_SECONDS;
    case 'tend':
      return ACOLYTE.secs;
    case 'farm': {
      // The hoe (2026-12-10) speeds planting and harvesting like a pickaxe; one tier low, harvesting is ×4.
      const hoe = toolPower(toolRung(s.tools.hoe.tier), s.tools.hoe.plus) * (1 + enchantBonus(s, 'tool:hoe')) * speedFor(s, 'farming', undefined, 'plot');
      if (job.task === 'harvest' && job.bed !== undefined) {
        const crop = s.beds[job.bed].crop;
        return (actionTime(BASE_ACTION.gather, cropById(crop).rung) * (hoeShort(s, crop) === 1 ? UNDER_TIER_PENALTY : 1)) / hoe;
      }
      return PLANT_SECONDS / hoe;
    }
    case 'cook':
      return job.fuelling ? FUEL_SECONDS : cookTime(s, dishById(job.dish));
    case 'enchant':
      return actionTime(BASE_ACTION.smithing, job.tier) / speedFor(s, 'magic', undefined, 'sanctum');
    case 'fight':
      return fightStep(s, job);
    case 'raise':
      return STAGES[job.project]![raisedOf(s, job.project).stage]?.secs ?? 1;
    case 'star':
      return DISCS[job.disc].parts[job.part ?? 0].secs;
    case 'scavenge':
      return SCAVENGE_S;
    case 'explore':
      return exploreSeconds(job.area) / exploreParts(job.area) / (hasSecret(s, 'whiteStag') ? SECRET_EFFECT.explore : 1); // one part
  }
}

/** The tier a job works at (for Leadership XP). */
export const jobRung = (job: Job): number =>
  job.kind === 'chain' ? 1
    : job.kind === 'star' ? METALS[job.disc].rung
    : job.kind === 'raise' ? rungForLevel(PROJECTS.find((p) => p.id === job.project)!.construction)
    : job.kind === 'gather' ? nodeById(job.node).rung
    : job.kind === 'craft' ? recipeById(job.recipe).rung
      : job.kind === 'cook' ? rungForLevel(dishById(job.dish).level)
        : job.kind === 'enchant' ? job.tier : job.kind === 'fight' || job.kind === 'explore' || job.kind === 'scavenge' ? job.area : 1;

/** Seconds in an in-game day (town.ts owns the calendar; this avoids importing it here). */
const DAY_SECONDS = 1200;

function startJob(next: Job | null): Job | null {
  if (next && next.kind === 'gather') return { kind: 'gather', node: next.node, phase: 'out', t: 0 };
  if (next && next.kind === 'explore') return { kind: 'explore', area: next.area, phase: 'out', t: 0 };
  return next ? { ...next, t: 0 } : null;
}

/** Switch a worker to a new job. If they're out gathering, they walk home and deposit first. */
/** `s` is the game, for trip lengths; a worker that is the player is the game itself. */
export function setWorkerJob(w: Worker, next: Job | null, s: GameState = w as GameState): void {
  const j = w.job;
  if (j && j.kind === 'fight') { leaveFight(w as GameState, next); return; }
  if (j && j.kind === 'gather' && j.resting) { w.job = startJob(next); return; } // already at home
  if (j && j.kind === 'explore') {
    // Exploring (2026-12-04): walk home first, like a fight. Picking the same area again changes nothing.
    if (next?.kind === 'explore' && next.area === j.area && j.phase !== 'back') return;
    if (j.phase === 'back') { j.then = next; return; }
    const leg = walkLeg(s, j.area);
    w.job = { ...j, phase: 'back', t: j.phase === 'out' ? Math.max(0, leg - j.t) : 0, part: 0, then: next };
    return;
  }
  if (j && j.kind === 'gather') {
    const half = tripFor(s, nodeById(j.node).rung) / 2;
    if (j.phase === 'out') w.job = { ...j, phase: 'back', t: Math.max(0, half * (j.short ? 0.5 : 1) - j.t), then: next, short: j.short };
    else if (j.phase === 'gather') w.job = { ...j, phase: 'back', t: 0, then: next, short: undefined };
    else j.then = next;
    return;
  }
  w.job = startJob(next);
}

/** Pick a job yourself: this also ends a Make for a board order (2026-12-14). */
export const setJob = (s: GameState, next: Job | null): void => { s.order = undefined; setWorkerJob(s, next); };

/** Head home now with a partly full pack, then go back out to the same node. */
export function headHome(s: GameState): void {
  const j = s.job;
  if (!j || j.kind !== 'gather' || j.phase === 'back') return;
  const half = tripFor(s, nodeById(j.node).rung) / 2;
  s.job = { ...j, phase: 'back', t: j.phase === 'out' ? Math.max(0, half * (j.short ? 0.5 : 1) - j.t) : 0, short: j.phase === 'out' ? j.short : undefined };
}

function stop(s: GameState, w: Worker, rules: WorkerRules, why: string): void {
  if (!rules.quiet) log(s, rules.name ? `${rules.name}: ${why}` : why);
  w.job = null;
}

/** Run one worker for dt seconds of their own time. Returns the time left over if their job stopped early. */
function runWorker(s: GameState, w: Worker, rules: WorkerRules, dt: number): number {
  const stepDuration = (st: GameState, job: Job) => stepDurationFor(st, job, rules.player, rules.tripMult ?? 1);
  let guard = 0;
  while (dt > 1e-9 && w.job && guard++ < 1_000_000) {
    const j = w.job;
    if (j.kind === 'trade' || j.kind === 'chain') break; // traders work at morning; chains run through runChain
    if (j.kind === 'fight') {
      if (!rules.player) { stop(s, w, rules, "Hirelings don't fight yet."); break; }
      dt = runFight(s, dt);
      continue;
    }
    if (j.kind === 'farm') {
      if (!s.buildings.plot) { stop(s, w, rules, 'Stopped: needs the Farm.'); break; }
      if (j.task === undefined || j.bed === undefined || !farmTaskValid(s, j.bed, j.task)) {
        const pick = pickFarmTask(s, rules.id, !!rules.quiet);
        if (!pick) { stop(s, w, rules, 'Nothing to tend right now: the next crop is still growing.'); break; }
        j.bed = pick.bed; j.task = pick.task; j.t = 0;
      }
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      const bed = s.beds[j.bed];
      let crop = cropById(bed.crop);
      if (j.task === 'harvest') {
        // Whole crops only: a plot keeps the fraction of a crop it owes and pays it with a later pick, and the last
        // pick rounds what's left, so the Storehouse never holds 0.99 of a flax that shows as 1.
        bed.frac = (bed.frac ?? 0) + (crop.use === 'Food' ? FOOD_CROP_PER_PICK : 1) * (bed.per ?? 1) * farmPerPick(s);
        const got = bed.left <= 1 ? Math.round(bed.frac) : Math.floor(bed.frac + 1e-9);
        bed.frac = bed.left <= 1 ? 0 : bed.frac - got;
        if (got > 0) { addToStorehouse(s, crop.id, got); tally(s, crop.id, got); } // your crew's work counts too
        s.stats.crops += 1;
        bed.left -= 1;
        // Farming XP is per bed: 5 actions per harvested item and 12 for planting (review #4).
        workXp(s, rules, 'farming', 5 * gatherXp(crop));
        // A secret: on an autumn night, mushrooms come up in a ring round this plot (it gives one more ever after).
        if (rules.player && dayPhase(s) === 'Night' && season(s) === 'Autumn' && rollUnder(s, secretChance(s, 'fairyRing'))) {
          ringAPlot(s, j.bed);
        }
        if (bed.left <= 0) { bed.plantedAt = null; bed.left = 0; delete bed.per; delete bed.frac; if (bed.next) { bed.crop = bed.next; delete bed.next; } }
      } else {
        // A hireling's plot grows what their job needs.
        const want = bed.owner !== undefined ? plotCrop(s, bed.owner) : bed.next ?? null;
        delete bed.next;
        if (want && want !== bed.crop && level(s, 'farming') >= cropById(want).level && hoeShort(s, want) < 2) { bed.crop = want; crop = cropById(want); }
        bed.plantedAt = s.farmTime;
        // Seasons: spring gives one more; good soil (an heirloom) two; a fairy ring one; bonemeal one. Since 2026-12-10
        // these come as more crops per pick, not more picks: the same crops for the same 12 harvest actions.
        let extra = (season(s) === 'Spring' ? 1 : 0) + goodSoil(s) + (fairyBed(s, j.bed) ? 1 : 0);
        if (season(s) === 'Spring') bed.plantedAt! -= 0.1 * growthSeconds(crop.id); // ...and grow 10% faster
        if (s.useBonemeal && have(s, 'bonemeal') >= 1) { s.bank.bonemeal = have(s, 'bonemeal') - 1; extra += BONEMEAL_EXTRA; }
        if (cast(s, 'ripen')) bed.plantedAt! -= RIPEN * growthSeconds(crop.id);
        if (cast(s, 'bounty')) extra += BOUNTY_EXTRA;
        bed.left = BED_YIELD;
        if (extra) bed.per = (BED_YIELD + extra) / BED_YIELD; else delete bed.per;
        workXp(s, rules, 'farming', 12 * gatherXp(crop));
      }
      j.task = undefined;
      continue;
    }
    if (j.kind === 'explore') {
      if (!rules.player) { stop(s, w, rules, "Hirelings don't explore."); break; }
      if (j.phase === 'out' || j.phase === 'back') { // the walk there and home (2026-12-04)
        const need = stepDuration(s, j) - j.t;
        if (dt < need) { j.t += dt; dt = 0; break; }
        dt -= need;
        j.t = 0;
        if (j.phase === 'out') { j.phase = 'explore'; continue; }
        const next = j.then ?? null;
        w.job = null;
        setWorkerJob(w, next, s);
        continue;
      }
      const why = exploreLock(s, j.area);
      if (why) { stop(s, w, rules, `Stopped exploring: ${why}.`); break; }
      if (j.t === 0 && !j.part && expedition(s, j.area) && !eatRation(s)) {
        log(s, 'You have no food left for the expedition and head home.');
        w.job = { ...j, phase: 'back', t: 0, part: 0, then: null };
        continue;
      }
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      j.part = (j.part ?? 0) + 1;
      if (j.part < exploreParts(j.area)) continue;
      j.part = 0;
      if (finishStretch(s, j.area, () => rand01(s), addAgility)) { w.job = { ...j, phase: 'back', t: 0, part: 0, then: null }; continue; } // found the last thing: walk home
      continue;
    }
    if (j.kind === 'tend') { // an acolyte: spare raw items to the mana bar, then to the altar
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      const item = manaRoom(s) >= ACOLYTE.lot * overflowWorth(s) ? acolyteItem(s, () => true)
        : altarReady(s) ? acolyteItem(s, (k) => rawRung(k) >= 1 && rawRung(k) <= magicTier(s)) : null;
      if (item) { pay(s, { [item]: ACOLYTE.lot }); overflow(s, item, ACOLYTE.lot); }
      continue;
    }
    if (j.kind === 'scavenge') {
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      addToStorehouse(s, j.item, j.item === 'berries' ? SCAVENGE_BERRIES : 1);
      w.job = null; // one trip, then they look at what's needed again
      break;
    }
    if (j.kind === 'raise') { // a stage of an age project (staged.ts); its materials are already in
      const r = s.raising?.[j.project];
      if (!rules.player || r?.t === undefined) { w.job = startJob(j.then ?? null); continue; }
      let need = STAGES[j.project]![r.stage].secs - r.t;
      if (need >= RAISE_CUT / 2 && cast(s, 'raise')) { const cut = Math.min(RAISE_CUT, need - 1); r.t += cut; need -= cut; }
      if (dt < need) { r.t += dt; j.t = r.t; dt = 0; break; }
      dt -= need;
      j.t = 0;
      const next = orderHooks.stageDone(s, j.project);
      if (next === 'next') continue;
      const then = j.then ?? null;
      w.job = startJob(then);
      // Begun with Make what's missing: carry on for the next stage, then go back to what you were doing.
      if (next === 'short' && j.keep) {
        const p = PROJECTS.find((x) => x.id === j.project)!;
        if (!startGoal(s, `project:${p.id}`, projectThing(p), projectNeed(s, p).items) && s.order) { s.order.prev = then; return dt; }
      }
      continue;
    }
    if (j.kind === 'star') {
      if (!rules.player) { stop(s, w, rules, "Hirelings can't work on the Masterwork."); break; }
      const d = DISCS[j.disc];
      const why = discLock(s, j.disc);
      if (why) { stop(s, w, rules, why === 'Finished' ? `${d.name} is finished.` : `Stopped work on the Masterwork. ${why}.`); break; }
      if (j.t === 0 || j.part === undefined || have(s, d.parts[j.part].item) < d.parts[j.part].lot - 1e-6) {
        const n = nextPart(s, j.disc);
        if ('short' in n) {
          j.t = 0; j.part = undefined;
          // With a crew, you wait for them to bring more; alone, the job ends like any other that runs out.
          if (s.hirelings.some((h) => h.job && !h.unpaid)) { j.wait = true; dt = 0; break; }
          stop(s, w, rules, `Stopped work on the Masterwork: out of ${n.short.map((k) => itemName(k, 2).toLowerCase()).join(' and ')}.`);
          break;
        }
        if (j.part !== n.part) { j.part = n.part; j.t = 0; }
      }
      j.wait = undefined;
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      const p = d.parts[j.part!];
      pay(s, { [p.item]: p.lot });
      s.legacy.star!.in[j.disc][j.part!] = Math.min(p.qty, partIn(s, j.disc, j.part!) + p.lot);
      const rung = METALS[j.disc].rung;
      workXp(s, rules, p.skill, (xpPerAction(rung) * STAR_XP * p.secs) / actionTime(BASE_ACTION.smithing, rung));
      if (discDone(s, j.disc)) {
        log(s, `${d.name}, the ${METALS[j.disc].name} disc of the Masterwork, is finished. Smelting and forging ${METALS[j.disc].name.toLowerCase()} is 5% faster, in this run and every later one.`);
        w.job = null;
        break;
      }
      continue;
    }
    if (j.kind === 'enchant') {
      const why = enchantLock(s, j.target, j.pool, j.tier);
      if (why) { stop(s, w, rules, `Stopped enchanting: ${why}.`); break; }
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      spendForEnchant(s, j.pool, j.tier);
      const gain = enchantGain(s, j.tier, !!j.scale, !!j.pearl);
      const extra = enchantExtra(s, !!j.scale, !!j.pearl);
      if (extra) s.bank[extra] = have(s, extra) - 1;
      s.enchant[j.target] = (s.enchant[j.target] ?? 0) + gain;
      workXp(s, rules, 'magic', xpPerAction(j.tier) * MAGIC_XP_MULT);
      continue;
    }
    if (j.kind === 'cook') {
      const d = dishById(j.dish);
      const why = cookLock(s, d) ?? cookShort(s, d);
      if (why) { stop(s, w, rules, `Stopped cooking: ${why}.`); break; }
      // Below half, the fire is filled before the next cook, one piece of fuel at a time.
      if (j.t === 0 && !j.fuelling && needsFuel(s) && fuelSource(s)) j.fuelling = true;
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      if (j.fuelling) {
        addFuel(s);
        const next = fuelSource(s);
        if (!next || fuelIn(s) + fuelCooks(next) > FUEL_CAP + 1e-9) j.fuelling = undefined;
        continue;
      }
      if (fuelIn(s) < 1 - 1e-9) continue; // someone else used it: fill it again
      pay(s, cookFood(s, d));
      s.fuel = Math.max(0, fuelIn(s) - 1);
      // Troll fat (Hollowcrown): with fat in the pan, a dish can't burn. A cook that starts without any uses one, if you use them.
      if (s.fatLeft <= 0 && s.useFat && have(s, 'trollFat') >= 1) { s.bank.trollFat = have(s, 'trollFat') - 1; s.fatLeft = TROLL_FAT.cooks; }
      const greased = s.fatLeft > 0;
      if (greased) s.fatLeft -= 1;
      const burnt = !greased && rollUnder(s, dishBurn(s, d)) && !(rules.player && cast(s, 'steady'));
      if (!burnt) {
        s.bank[d.id] = have(s, d.id) + 1;
        tally(s, d.id);
        s.stats.dishes += 1;
        if (!s.made.includes(d.id)) s.made.push(d.id);
      }
      // XP per attempt: formulas.ts cookXp; a burnt dish gives half.
      workXp(s, rules, 'cooking', cookXp(d.level, d.xpMult) * (burnt ? BURNT_XP : 1));
      continue;
    }
    if (j.kind === 'gather') {
      const n = nodeById(j.node);
      // Hirelings don't walk out to fill a pool that's already full: they wait at home until there's room.
      if (!rules.player && checkResting(s, w, rules.name)) { dt = 0; break; }
      if (!rules.player) { const cl = crewLock(s, n); if (cl) { stop(s, w, rules, `Stopped: ${cl}.`); break; } }
      if (j.phase === 'gather') {
        const lock = nodeLock(s, n);
        if (lock) { stop(s, w, rules, `Stopped: ${lock}.`); break; }
      }
      // Recall: your pack goes home and you walk straight back out. Past the valley only, where there's no outpost.
      if (rules.player && j.phase === 'back' && j.t === 0 && n.rung > VALLEY_AREAS && packCount(w) >= 1 && !outpostAt(s, n.rung) && cast(s, 'recall')) {
        deposit(s, w, rules, n.rung);
        if (j.then !== undefined) w.job = startJob(j.then);
        else { j.phase = 'out'; j.short = undefined; }
        continue;
      }
      if (j.phase !== 'gather' && j.short === undefined) {
        // Agility: each leg may find a shortcut (you only; hirelings have no levels).
        j.short = rules.player && rollUnder(s, shortcutChance(s));
        if (j.short) {
          s.stats.shortcuts = (s.stats.shortcuts ?? 0) + 1;
          hint(s, 'You spot a quicker path and take it.');
        }
      }
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      if (j.phase === 'out') {
        j.phase = 'gather';
        j.short = undefined;
      } else if (j.phase === 'gather') {
        // Hirelings don't use your levels, so no yield bonus (Hirelings: what they do).
        const extra = floorMult(gatherRaw(s, n, j)); // past the 2 s floor, speed becomes yield
        const got = (rules.player ? gatherYield(s, n) : 1 + buffEffect(s, 'harvest') * perk(s, 'herb')) * extra * (n.perSwing ?? 1);
        // Drop as you go (you only): no hauling, so no trips home, just XP. A full pack waiting for room drops the rest too.
        if (!(rules.player && ((s.dropMode && !s.order) || (j.dropping && packCount(w) >= rules.carry)))) w.pack[n.item] = (w.pack[n.item] ?? 0) + got;
        tally(s, n.item, got);
        if (rules.player && n.skill === 'woodcutting' && !s.dropMode && !j.dropping) { // Windfall: two minutes' worth, as far as the pack has room
          const more = Math.min(rules.carry - packCount(w), Math.floor((WINDFALL_S / need) * got));
          if (more >= 1 && cast(s, 'windfall')) {
            w.pack[n.item] = (w.pack[n.item] ?? 0) + more;
            tally(s, n.item, more);
            hint(s, `A bough comes down with ${Math.floor(more)} more ${itemName(n.item, 2).toLowerCase()}.`);
          }
        }
        if (n.skill === 'mining' && n.rung === 2 && eventOn(s, 'tinker')) tally(s, 'tinker:hills');
        if (n.id === 'lakeChar' && eventOn(s, 'fog')) tally(s, 'fog:lakeChar'); // the Mistmere diary
        if (n.id === 'ironwood' && eventOn(s, 'warmRain')) tally(s, 'rain:ironwood'); // the Hollowcrown diary
        if (n.id === 'orichalcumOre' && eventOn(s, 'ashfall')) tally(s, 'ashfall:9'); // the Emberfall diary
        if (n.id === 'seamOre' && eventOn(s, 'ashfall')) tally(s, 'ashfall:10'); // the Last Seam diary
        if (n.skill === 'fishing') {
          s.stats.fish += 1;
          const b = biting(s, n);
          const fish = ITEMS[n.item].name.toLowerCase();
          if (rules.player && b && !j.biting) hint(s, `The ${fish} are biting.`);
          j.biting = b;
          if (rules.player && j.frenzy && dayPhase(s) === 'Night' && rollUnder(s, secretChance(s, 'moonpearl'))) {
            if (!s.secrets.includes('moonpearl')) hint(s, 'There is a glowing pearl in your net.');
            else hint(s, 'Another moonpearl.');
            secretFound(s, 'moonpearl');
            s.bank.moonpearl = have(s, 'moonpearl') + 1;
          }
          // Secrets (2026-12-01): the drowned bell in a storm off Bluewater Isle, and bottles at the river mouth.
          if (rules.player && n.rung === 5 && eventOn(s, 'storm') && rollUnder(s, secretChance(s, 'drownedBell')))
            secretSeen(s, 'drownedBell', 'Under the storm, a bell rings somewhere beneath the water off Bluewater Isle.', 'The drowned bell is ringing again.');
          if (rules.player && n.id === 'mouthSalmon' && rollUnder(s, secretChance(s, 'riverBottle'))) {
            secretSeen(s, 'riverBottle', 'A bottle comes up in your net with a note inside. It says where to dig, and you find two cut sapphires.', 'Another bottle at the river mouth: two more cut sapphires.');
            s.bank.cutSapphire = have(s, 'cutSapphire') + SECRET_EFFECT.bottleSapphires;
          }
          if (rules.player && j.frenzy) tally(s, `frenzied:${n.item}`, got); // a deed of the Masterwork
          // Frenzies happen only while they're biting.
          if (j.frenzy && (!b || --j.frenzy <= 0)) {
            j.frenzy = undefined;
            if (rules.player) hint(s, 'The frenzy dies down.');
          } else if (rules.player && b && !j.frenzy && cast(s, 'shoal')) {
            j.frenzy = FRENZY.catches;
            tally(s, `frenzy:${n.id}`);
            s.stats.frenzies = (s.stats.frenzies ?? 0) + 1;
            hint(s, `The ${fish} are rising in a frenzy.`);
          } else if (b && !j.frenzy && rollUnder(s, (luring(s) ? FRENZY.lureChance : FRENZY.chance) * frenzyMult(s, n))) {
            // A lure is used only when a frenzy starts (this roll never happens during one), and its frenzy runs longer.
            const lured = luring(s);
            if (lured) s.bank.lures = have(s, 'lures') - 1;
            j.frenzy = lured ? FRENZY.lureCatches : FRENZY.catches;
            tally(s, `frenzy:${n.id}`);
            s.stats.frenzies = (s.stats.frenzies ?? 0) + 1;
            if (rules.player) hint(s, `The ${fish} are rising in a frenzy.`);
          }
        }
        if (n.skill === 'mining' && n.rung >= SAPPHIRE.minRung && level(s, 'mining') >= SAPPHIRE.mining) {
          s.sapphirePity += 1;
          if (s.sapphirePity >= SAPPHIRE.pity || rollUnder(s, SAPPHIRE.chance * gemMult(s, n.rung, 'sapphire') * extra)) {
            s.sapphirePity = 0;
            s.bank.sapphire = have(s, 'sapphire') + 1;
            tally(s, `gem:sapphire:${n.rung}`);
            log(s, `${rules.name ? `${rules.name} found` : 'You found'} a sapphire!`);
          }
        }
        if (n.skill === 'mining' && n.rung >= EMERALD.minRung && level(s, 'mining') >= EMERALD.mining) {
          s.emeraldPity = (s.emeraldPity ?? 0) + 1;
          if (s.emeraldPity >= EMERALD.pity || rollUnder(s, EMERALD.chance * gemMult(s, n.rung, 'ruby') * extra)) {
            s.emeraldPity = 0;
            s.bank.emerald = have(s, 'emerald') + 1;
            tally(s, `gem:emerald:${n.rung}`);
            log(s, `${rules.name ? `${rules.name} found` : 'You found'} an emerald!`);
          }
        }
        if (n.skill === 'mining' && n.rung >= RUBY.minRung && level(s, 'mining') >= RUBY.mining) {
          s.rubyPity += 1;
          if (s.rubyPity >= RUBY.pity || rollUnder(s, RUBY.chance * gemMult(s, n.rung, 'ruby') * extra)) {
            s.rubyPity = 0;
            s.bank.ruby = have(s, 'ruby') + 1;
            tally(s, `gem:ruby:${n.rung}`);
            log(s, `${rules.name ? `${rules.name} found` : 'You found'} a ruby!`);
          }
        }
        if (n.skill === 'mining' && n.rung >= DIAMOND.minRung && level(s, 'mining') >= DIAMOND.mining) {
          s.diamondPity += 1;
          if (s.diamondPity >= DIAMOND.pity || rollUnder(s, DIAMOND.chance * gemMult(s, n.rung, 'ruby') * extra)) {
            s.diamondPity = 0;
            s.bank.diamond = have(s, 'diamond') + 1;
            tally(s, `gem:diamond:${n.rung}`);
            log(s, `${rules.name ? `${rules.name} found` : 'You found'} a diamond!`);
          }
        }
        if (rules.player && n.skill === 'mining') divine(s, n);
        if (rules.player) gatherSecrets(s, n);
        workXp(s, rules, n.skill, gatherXp(n) * extra);
        if (rules.player) addStrength(s, 0.1 * gatherXp(n) * extra); // Strength: 10% of every gathering action's XP
        // Some room at home, but less than a full pack: once the pack holds all of it, take it home and fill the
        // Storehouse rather than carry more than fits.
        const room = rules.player ? (itemCap(s, n.item) ?? Infinity) - have(s, n.item) + manaWants(s) : Infinity;
        const altarTakes = !!altarReady(s) && rawRung(n.item) >= 1 && rawRung(n.item) <= magicTier(s);
        const mine = w.pack[n.item] ?? 0;
        if (rules.player && !altarTakes && !j.dropping && room > 1e-9 && mine >= room - 1e-9 && packCount(w) < rules.carry) {
          j.phase = 'back'; j.short = undefined;
        } else if (packCount(w) >= rules.carry) {
          // Pack full. Any room at home: go and fill it. None (and the overflow altar can't take it): keep the pack,
          // keep working and drop what you gather, and head home once a hireling has used half a pack's worth.
          const fits = !rules.player || altarTakes || (j.dropping ? room >= mine / 2 - 1e-9 : room > 1e-9);
          if (fits) { j.phase = 'back'; j.short = undefined; j.dropping = undefined; }
          else if (!j.dropping) {
            j.dropping = true;
            log(s, fullKeepGoing(n));
          }
        }
      } else {
        deposit(s, w, rules, n.rung);
        if (rules.player) addAgility(s, AGILITY_ACTIONS_PER_TRIP * xpPerAction(n.rung));
        if (j.then !== undefined) w.job = startJob(j.then);
        else { j.phase = 'out'; j.short = undefined; }
      }
    } else {
      const r = recipeById(j.recipe);
      const why = recipeLock(s, r) ?? recipeShort(s, r);
      if (why) { stop(s, w, rules, `Stopped: ${r.name[0].toLowerCase()}${r.name.slice(1)}. ${why}.`); break; }
      // Magma crystals (the Ashen Steps): a smelt starting with the furnace cold sets a crystal in it, if you use them.
      if (isSmelt(r) && j.t === 0 && s.crystalHeat <= 0 && s.useCrystals && have(s, 'magmaCrystal') >= 1) {
        s.bank.magmaCrystal = have(s, 'magmaCrystal') - 1;
        s.crystalHeat = MAGMA.smelts;
      }
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      // Past the 2 s floor one action works a bigger batch, as far as the materials go.
      const afford = Math.min(...(Object.entries(inputsOf(s, r)) as [ItemId, number][]).map(([k, v]) => (v > 0 ? have(s, k) / v : Infinity)));
      const batch = Math.max(1, Math.min(floorMult(recipeTime(s, r)), afford));
      const paid = Object.fromEntries((Object.entries(inputsOf(s, r)) as [ItemId, number][]).map(([k, v]) => [k, v * batch])) as Cost;
      pay(s, paid);
      // Smithing levels: sometimes a smelt burns no fuel (it's given back).
      const refuel = () => { for (const k of ['coal', 'charcoal'] as const) if (paid[k]) s.bank[k] = have(s, k) + paid[k]!; };
      if (isSmelt(r) && rand01(s) < fuelSaveChance(s)) refuel();
      else if (isSmelt(r) && rules.player && (paid.coal || paid.charcoal)) { // Banked Fire: two minutes of smelting a day
        if (cast(s, 'banked')) s.bankedLeft = BANKED_S;
        if ((s.bankedLeft ?? 0) > 0) {
          s.bankedLeft = s.bankedLeft! - need;
          refuel();
        }
      }
      // Clean Cut: every tenth gem you cut leaves the rough one. With no mana for it, the tenth waits.
      const rough = rules.player && r.id.startsWith('cut-') ? (['sapphire', 'emerald', 'ruby', 'diamond'] as const).find((k) => paid[k]) : undefined;
      if (rough) {
        s.gemsCut = Math.min(CLEANCUT_EVERY, (s.gemsCut ?? 0) + batch);
        if (s.gemsCut >= CLEANCUT_EVERY && cast(s, 'cleancut')) { s.gemsCut = 0; s.bank[rough] = have(s, rough) + 1; }
      }
      const one = brewOutputs(s, r);
      if (rules.player && r.brewTier && cast(s, 'steep')) for (const k of Object.keys(one) as ItemId[]) one[k] = one[k]! * 2;
      const planks = r.id.startsWith('saw-') ? diaryPlankMult(s) : 1; // the Hollowcrown diary's boon
      // Research (2026-12-02): the Crystal-Lined Furnace gives more bars; Leather Aprons sometimes a second craft.
      const bars = isSmelt(r) ? 1 + researchAmount(s, 'bars') : 1;
      // Crafting levels and Leather Aprons: sometimes a craft makes twice as much, for twice the XP.
      const twice = r.skill === 'crafting' && rand01(s) < craftDoubleChance(s) ? 1 : 0;
      const outputs = Object.fromEntries((Object.entries(one) as [ItemId, number][]).map(([k, v]) => [k, v * batch * planks * bars * (1 + twice)]));
      for (const [k, v] of Object.entries(outputs) as [ItemId, number][]) {
        if (r.potion) { // a potion, kept by strength; plain doses go in the bank
          const p = ((s.potions ??= {})[r.potion] ??= [0, 0, 0, 0]);
          p[r.strength ?? 0] += v;
        } else s.bank[k] = have(s, k) + v;
        tally(s, k, v);
        if (k === 'planks') s.stats.planks += v;
        if (SELLABLE.includes(k) && !s.made.includes(k)) s.made.push(k);
      }
      if (r.group === 'gear' && !s.board.unlocked) {
        s.board.unlocked = true;
        s.board.refreshIdx = -1; // the clock posts the first commissions on its next step
        log(s, `A trader in town admires your ${ITEMS[Object.keys(r.outputs)[0] as ItemId].name.toLowerCase()}. The commission board is open.`);
      }
      workXp(s, rules, r.skill, xpPerAction(r.rung) * (r.xpMult ?? 1) * batch * (1 + twice) * (r.skill === 'smithing' ? diarySmithXp(s) * oldSmithsMult(s) * (r.station === 'anvil' ? FORGE_XP : 1) : 1));
      if (isSmelt(r) && s.crystalHeat > 0) s.crystalHeat = Math.max(0, s.crystalHeat - batch);
      if (r.group === 'gear') { checkQuests(s); if (rules.player) autoEquip(s); }
      // Smelt n, then forge (2026-12-14): enough bars made, so on to the next job.
      if (j.until && have(s, j.until.item) >= j.until.qty - 1e-9) w.job = startJob(j.then ?? null);
    }
  }
  return dt;
}

/**
 * Smelt n, then forge (2026-12-14): the bar a recipe is short of that you can smelt now, how many whole bars, and what
 * smelting them takes. Null when nothing it's short of can be smelted.
 */
export function smeltFor(s: GameState, r: RecipeDef): { smelt: RecipeDef; bar: ItemId; bars: number; want: number; cost: Cost } | null {
  for (const [k, v] of Object.entries(inputsOf(s, r)) as [ItemId, number][]) {
    const short = v - have(s, k);
    if (short <= 1e-9) continue;
    const sm = RECIPES.filter((x) => isSmelt(x) && (x.outputs[k] ?? 0) > 0 && !recipeLock(s, x)).pop(); // the newest way (seam ore)
    if (!sm) continue;
    const bars = Math.ceil(short - 1e-9);
    const per = sm.outputs[k]!;
    const cost = Object.fromEntries((Object.entries(inputsOf(s, sm)) as [ItemId, number][]).map(([i, n]) => [i, (n * bars) / per])) as Cost;
    return { smelt: sm, bar: k, bars, want: v, cost };
  }
  return null;
}

/** Start smelting what a recipe is short of, then switch to it. Returns why not, or null. */
export function smeltThen(s: GameState, id: string): string | null {
  const r = recipeById(id);
  const f = smeltFor(s, r);
  if (!f) return 'Nothing to smelt first';
  const lock = recipeLock(s, f.smelt);
  if (lock) return lock;
  if (!canAfford(s, f.cost)) return `Not enough to smelt ${f.bars} ${itemName(f.bar, f.bars).toLowerCase()}`;
  const why = recipeShort(s, f.smelt); // no room in the Storehouse
  if (why) return why;
  setJob(s, { kind: 'craft', recipe: f.smelt.id, t: 0, until: { item: f.bar, qty: f.want }, then: { kind: 'craft', recipe: id, t: 0 } });
  return null;
}

/**
 * Items an hour at a spot for you, trips home included (2026-12-14), and XP an hour. No shortcuts, frenzies or bites.
 * Dropping as you go there are no trips and nothing kept.
 */
export function gatherRate(s: GameState, n: NodeDef): { items: number; xp: number } {
  const swing = stepDurationFor(s, { kind: 'gather', node: n.id, phase: 'gather', t: 0 }, true);
  const extra = floorMult(gatherTime(s, n));
  const per = gatherYield(s, n) * extra * (n.perSwing ?? 1);
  if (s.dropMode) return { items: 0, xp: (gatherXp(n) * extra * 3600) / swing };
  const leg = stepDurationFor(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 }, true);
  const swings = Math.max(1, Math.ceil(packCapacity(s) / per - 1e-9));
  const t = swings * swing + 2 * leg;
  return { items: (swings * per * 3600) / t, xp: (swings * gatherXp(n) * extra * 3600) / t };
}

// ---------- Magic ----------

/** Raw items of a pool at a tier (their gathering rung), with how many you have. */
/** A raw item's tier: the rung of the node or crop it comes from (0 if neither). */
const rawRung = (item: ItemId): number => NODES.find((n) => n.item === item)?.rung ?? CROPS.find((c) => c.id === item)?.rung ?? 0;

export function rawOfTier(s: GameState, pool: PoolId, tier: number): { item: ItemId; have: number }[] {
  return (Object.keys(ITEMS) as ItemId[])
    .filter((k) => ITEMS[k].pool === pool && rawRung(k) === tier)
    .map((k) => ({ item: k, have: have(s, k) }));
}

/** The highest tier your Magic level lets you spend: one per 10 levels. */
export const magicTier = (s: GameState): number => rungForLevel(level(s, 'magic'));

export function enchantLock(s: GameState, target: EnchantTarget, pool: PoolId, tier: number): string | null {
  if (!s.buildings.sanctum) return 'Needs the Sanctum';
  if (tier > magicTier(s)) return `Tier ${tier} needs Magic ${(tier - 1) * 10}`;
  const missing = enchantMissing(s, target);
  if (missing) return missing;
  const total = rawOfTier(s, pool, tier).reduce((a, x) => a + x.have, 0);
  if (total < ENCHANT_ITEMS) return `Needs ${ENCHANT_ITEMS} of these to spend`;
  return null;
}

/** What the next enchant sets in, if anything: a moonpearl first, then a lurker scale. One at a time. */
export const enchantExtra = (s: GameState, scale: boolean, pearl: boolean): 'moonpearl' | 'lurkerScale' | null =>
  pearl && have(s, 'moonpearl') >= 1 ? 'moonpearl' : scale && have(s, 'lurkerScale') >= 1 ? 'lurkerScale' : null;

/** Enchantment points from one enchant by hand. */
export const enchantGain = (s: GameState, tier: number, scale: boolean, pearl = false): number =>
  1.2 ** (tier - 1) * (enchantExtra(s, scale, pearl) === 'moonpearl' ? PEARL_ENCHANT_MULT : enchantExtra(s, scale, pearl) ? SCALE_ENCHANT_MULT : 1) * (hasSecret(s, 'mistLights') ? SECRET_EFFECT.enchant : 1);

/** Spend 20 items of the tier, from whichever you have most of. */
function spendForEnchant(s: GameState, pool: PoolId, tier: number): void {
  let left = ENCHANT_ITEMS;
  for (const x of rawOfTier(s, pool, tier).sort((a, b) => b.have - a.have)) {
    const take = Math.min(left, Math.floor(x.have));
    s.bank[x.item] = x.have - take;
    left -= take;
    if (left <= 0) break;
  }
}

// ---------- Make what's missing: for a board order or a build (2026-12-14) ----------

/** The first thing in `need` you're short of, or null when you have it all. */
const shortOf = (s: GameState, need: Cost): ItemId | null =>
  (Object.entries(need) as [ItemId, number][]).find(([k, v]) => have(s, k) + 1e-9 < v)?.[0] ?? null;

/**
 * Why you (or, with `crew`, a hireling) can't make what's missing from `need` now, or null: something only drops, more
 * than the Storehouse holds, or (for a hireling) it's only out past a boss you haven't beaten.
 */
export function goalLock(s: GameState, need: Cost, crew = false): string | null {
  const short = (Object.entries(need) as [ItemId, number][]).filter(([k, v]) => have(s, k) + 1e-9 < v);
  if (!short.length) return 'You have everything';
  for (const [k, v] of short) {
    const cap = itemCap(s, k);
    if (cap !== null && v > cap + 1e-9) return `Needs more ${itemName(k, 2).toLowerCase()} than your Storehouse holds`;
    if (!planMake(s, k, v, 0, undefined, !crew) || !makeable(s, k, v, !crew)) return `You can't make ${itemName(k, 2).toLowerCase()} from scratch yet`;
  }
  return null;
}

/** Why you can't Make for this order now, or null. Bounties aren't made; an order you can already fill needs no Make. */
export function makeLock(s: GameState, c: Commission, crew = false): string | null {
  if (c.bounty) return 'A bounty is beaten, not made';
  if (have(s, c.item) >= c.qty - 1e-9) return 'You have enough';
  return planMake(s, c.item, c.qty, 0, undefined, !crew) && makeable(s, c.item, c.qty, !crew) ? null : `You can't make ${itemName(c.item, 2).toLowerCase()} from scratch yet`;
}

type Goal = NonNullable<GameState['order']>;
type GoalSpec = Pick<Goal, 'id' | 'act' | 'label' | 'need'>;
const sameGoal = (a: Pick<Goal, 'id' | 'act'> | undefined, b: Pick<Goal, 'id' | 'act'>): boolean =>
  !!a && (b.act ? a.act === b.act : a.id === b.id);
/** Who is already making this, or null (you, or a hireling's first name). */
export function goalMaker(s: GameState, g: Pick<Goal, 'id' | 'act'>): string | null {
  if (sameGoal(s.order, g)) return 'you';
  const h = s.hirelings.find((x) => sameGoal(x.make, g));
  return h ? h.name.split(' ')[0] : null;
}

/** The job to come back to: a trip already turning for home gives its next one. A copy, so a job never holds itself. */
export function headedFor(s: GameState): Job | null {
  const j = s.job;
  if (j && (j.kind === 'gather' || j.kind === 'explore' || j.kind === 'fight') && j.then !== undefined) return j.then && { ...j.then };
  return j && (j.kind === 'fight' ? fightJob(j.area) : { ...j });
}
function beginGoal(s: GameState, o: GoalSpec): void {
  const prev = s.order ? s.order.prev : headedFor(s);
  setWorkerJob(s, null); // out on a trip: walk home first
  s.order = { ...o, prev, goal: null };
}

/**
 * Make for a board order: gather and make whatever is short, step by step (planMake, the same plan a hireling's make
 * job uses), hand the order in, then go back to the job you were on. Picking a job yourself ends it.
 */
export function startOrder(s: GameState, id: number): string | null {
  const c = s.board.list.find((x) => x.id === id);
  if (!c) return 'That commission is gone';
  const why = makeLock(s, c);
  if (why) return why;
  const who = goalMaker(s, { id });
  if (who && who !== 'you') return `${who} is already making it`;
  const label = `${c.qty} ${itemName(c.item, c.qty).toLowerCase()} for the board`;
  beginGoal(s, { id, label, need: { [c.item]: c.qty } });
  log(s, `Making ${label}.`);
  return null;
}

/**
 * Make what's missing for a build (2026-12-14): the same, for every material in its cost; then build it (orderHooks.act
 * runs the build's own action, goals.ts) and go back to the job you were on. `label` names it ("the Furnace").
 */
export function startGoal(s: GameState, act: string, label: string, need: Cost): string | null {
  const why = goalLock(s, need);
  if (why) return why;
  const who = goalMaker(s, { act });
  if (who && who !== 'you') return `${who} is already making it`;
  beginGoal(s, { act, label, need: { ...need } });
  log(s, `Making what's missing for ${label}.`);
  return null;
}

/**
 * Hand a Make to a hireling (2026-12-14): a board order (`id`) or a build (`act`). They put their own job aside, make
 * it the way they'd make anything (spots past an unbeaten boss stay out of bounds), hand it in or build it, then pick
 * their job up again. Paid at their usual rate.
 */
export function startCrewGoal(s: GameState, hid: number, spec: { id: number } | { act: string; label: string; need: Cost }): string | null {
  const h = s.hirelings.find((x) => x.id === hid);
  if (!h) return 'No such hireling';
  if (h.unpaid) return `${h.name.split(' ')[0]} won't work unpaid`;
  let g: GoalSpec;
  if ('id' in spec) {
    const c = s.board.list.find((x) => x.id === spec.id);
    if (!c) return 'That commission is gone';
    const why = makeLock(s, c, true);
    if (why) return why;
    g = { id: c.id, label: `${c.qty} ${itemName(c.item, c.qty).toLowerCase()} for the board`, need: { [c.item]: c.qty } };
  } else {
    const why = goalLock(s, spec.need, true);
    if (why) return why;
    g = { act: spec.act, label: spec.label, need: { ...spec.need } };
  }
  const who = goalMaker(s, g);
  if (who && who !== h.name.split(' ')[0]) return who === 'you' ? "You're already making it" : `${who} is already making it`;
  h.make = { ...g, prev: null, goal: null };
  h.step = null; h.stepGoal = null; // their own job plans afresh afterwards
  log(s, `${h.name.split(' ')[0]} is making ${g.act ? `what's missing for ${g.label}` : g.label}.`);
  return null;
}

/** Stop a hireling's Make: they go back to their own job. */
export function stopCrewGoal(s: GameState, hid: number): void {
  const h = s.hirelings.find((x) => x.id === hid);
  if (!h?.make) return;
  h.make = undefined; h.step = null; h.stepGoal = null;
}

/** The job to go back to after a stage: never the building job itself, or it would point back at itself and break the save. */
export const beforeRaise = (j: Job | null | undefined): Job | null => (j?.kind === 'raise' ? beforeRaise(j.then) : j ?? null);
function finishOrder(s: GameState, why: string | null): void {
  const o = s.order!;
  s.order = undefined;
  if (why) log(s, why);
  if (s.job?.kind === 'raise') { s.job.then = beforeRaise(o.prev); s.job.keep = true; return; } // the stage it was for is started
  setWorkerJob(s, o.prev ? startJob(o.prev) : null);
}

/** Everything is in hand: hand the order in, or build the thing. Returns the line for the log (null: nothing to add). */
function completeGoal(s: GameState, o: Goal, who: string | null): string | null {
  if (o.act) {
    const r = orderHooks.act(s, o.act, who);
    if (!r && o.act.startsWith('project:') && STAGES[o.act.slice(8) as ProjectId]) return null; // a stage logs its own start
    return r ? `${who ? `${who} has` : 'You have'} the materials for ${o.label}, but couldn't build it: ${r[0].toLowerCase()}${r.slice(1)}.` : `${who ?? 'You'} built ${o.label}.`.replace(/^You built/, 'Built');
  }
  const [item, qty] = Object.entries(o.need)[0] as [ItemId, number];
  const name = `${qty} ${itemName(item, qty).toLowerCase()}`;
  const r = orderHooks.deliver(s, o.id!); // logs the delivery itself
  return !r ? null : r.startsWith('Your purse') ? `Your purse is full, so the ${name} wait in the Storehouse for the order.`
    : `The order came down before it could be handed in. You keep the ${name}.`;
}

/**
 * Run a Make for `dt` seconds of the maker's time: plan a step whenever they're at home with nothing on, or a step's goal
 * is met. `w` is you, or a stand-in for a hireling (their step and pack). `done` ends it with a line for the log.
 */
function runGoal(s: GameState, w: Worker, o: Goal, rules: WorkerRules, dt: number, crew: { owner: number; who: string } | null, done: (why: string | null) => void): number {
  let left = dt;
  const what = o.act ? `what's missing for ${o.label}` : o.label;
  const stop = (why: string) => done(crew ? `${crew.who} stopped making ${what}: ${why}` : `Stopped making ${what}: ${why}`);
  for (let guard = 0; left > 1e-9 && guard < 2000; guard++) {
    const homeStep = w.job && (w.job.kind === 'craft' || w.job.kind === 'cook' || w.job.kind === 'farm');
    const next = shortOf(s, o.need);
    if (!w.job || (homeStep && o.goal && have(s, o.goal.item) >= o.goal.qty - 1e-9) || (homeStep && !next)) {
      if (!next) { done(completeGoal(s, o, crew?.who ?? null)); return left; }
      if (o.id !== undefined && !s.board.list.some((c) => c.id === o.id)) { done(`The order for ${o.label.replace(/ for the board$/, '')} came down. You keep what was made.`); return left; }
      const step = planMake(s, next, o.need[next]!, 0, crew?.owner, !crew);
      if (!step) { stop(`${itemName(next, 2).toLowerCase()} can't be made or gathered now.`); return left; }
      w.job = step.job;
      o.goal = step.goal;
    }
    const slice = Math.min(left, 60);
    // Quiet: a step that runs short is planned again here, so its "Stopped:" line would only be noise in the log.
    const rest = runWorker(s, w, { ...rules, quiet: true }, slice);
    left -= slice - rest;
    if (slice - rest < 1e-9 && !w.job) { // stopped before doing anything: try another plan once, then give up
      if (o.stuck) { stop('something it needs ran out.'); return left; }
      o.stuck = true;
    } else o.stuck = false;
  }
  return left;
}

/** Your time while making what's missing; anything left over runs the job you went back to. */
function runOrder(s: GameState, dt: number): void {
  let finished = false;
  const left = runGoal(s, s, s.order!, playerRules(s), dt, null, (why) => { finished = true; finishOrder(s, why); });
  if (finished && left > 1e-9) runWorker(s, s, playerRules(s), left);
}

/** A hireling's time while making for you (startCrewGoal). */
function runCrewGoal(s: GameState, h: GameState['hirelings'][number], dt: number): void {
  const w: Worker = { job: h.step ?? null, pack: h.pack };
  const who = h.name.split(' ')[0];
  runGoal(s, w, h.make!, hirelingRules(s, s.hirelings.indexOf(h), true), dt, { owner: h.id, who }, (why) => {
    h.make = undefined; w.job = null;
    if (why) log(s, why);
  });
  h.pack = w.pack;
  h.step = w.job; h.stepGoal = null;
}

// ---------- Hireling chains ----------

/** Chains need the foreman's office (a Leadership 10 project); the Kitchen hand also needs the Kitchen. */
export function chainLock(s: GameState, chain: ChainId): string | null {
  if (chain === 'magic') return !s.buildings.sanctum ? 'Needs the Sanctum' : level(s, 'magic') < ACOLYTE.magic ? `Needs Magic ${ACOLYTE.magic}` : null;
  if (isTrade(chain)) return tradeItems(s, chain).length ? null : 'Nothing in this trade yet';
  const c = CHAINS.find((x) => x.id === chain)!;
  if (!s.projects.includes('foreman')) return "Needs the foreman's office";
  if (c.station && !s.buildings[c.station]) return `Needs the ${BUILDINGS.find((b) => b.id === c.station)!.name}`;
  return null;
}

/** Where a make job stops unless you set it: bars and parts 100, planks 200, gear 5, dishes 50. */
export function makeTarget(item: ItemId): number {
  if (DISHES.some((d) => d.id === item)) return DISH_TARGET;
  if (RECIPES.some((r) => r.group === 'gear' && r.outputs[item])) return GEAR_TARGET;
  if (item === 'planks' || item === 'hardPlanks' || item === 'exoticPlanks') return PLANK_TARGET;
  return BAR_TARGET;
}

/**
 * Which of an item's recipes to try first: seam ore before scrap (a sixth of the digging for an Orichalcum bar;
 * 2026-12-15: a Make always dug the scrap), and rough gems only when there's nothing else.
 */
export const makeOrder = (r: RecipeDef): number => (r.id === 'smelt-seam' ? -1 : r.id.endsWith('-rough') ? 1 : 0);

/**
 * The recipe a Make or a hireling uses for `item`: the plain one you have unlocked, or the rough-gem one when the cut
 * gem can't be had (2026-12-15: a Make for a cobalt sword got the bars, then stopped for want of a cut sapphire, with
 * rough ones in the Storehouse).
 */
const makerRecipe = (s: GameState, item: ItemId, qty = 1, you = false): RecipeDef | null => {
  const rs = RECIPES.filter((r) => (r.outputs[item] ?? 0) > 0 && !recipeLock(s, r)).sort((a, b) => makeOrder(a) - makeOrder(b));
  return (rs.length > 1 ? rs.find((r) => inputsMakeable(s, r, item, qty, you, 0)) : undefined) ?? rs[0] ?? null;
};

/**
 * Whether everything that goes into `qty` of an item is in hand or within reach (2026-12-15). planMake only finds the
 * first step, so a Make could set off for something it could never finish. Crops count even while they're growing.
 */
function makeable(s: GameState, item: ItemId, qty: number, you: boolean, depth = 0): boolean {
  if (have(s, item) + 1e-9 >= qty) return true;
  if (depth > 6) return false;
  if (CROPS.some((c) => c.id === item)) return !!s.buildings.plot && cropFound(s, item) && level(s, 'farming') >= cropById(item).level;
  const dish = DISHES.find((d) => d.id === item);
  if (dish) return !cookLock(s, dish) && makeable(s, dish.fish, 1, you, depth + 1) && (!dish.crop || makeable(s, dish.crop, 1, you, depth + 1));
  if (nodeFor(s, item, you)) return true;
  return RECIPES.some((r) => (r.outputs[item] ?? 0) > 0 && !recipeLock(s, r) && inputsMakeable(s, r, item, qty, you, depth));
}
function inputsMakeable(s: GameState, r: RecipeDef, item: ItemId, qty: number, you: boolean, depth: number): boolean {
  const runs = Math.max(1, Math.ceil((qty - have(s, item)) / (r.outputs[item] ?? 1) - 1e-9));
  return (Object.entries(inputsOf(s, r)) as [ItemId, number][]).every(([k, v]) => makeable(s, k, v * runs, you, depth + 1));
}

/** How much of an input to make before going back up the chain: about 10 actions' worth, within its cap. */
const MAKE_BATCH = 10;

/**
 * The next step toward `target` of `item`, working back through what it needs: an input that's short is made
 * (or gathered) first, ore to bars, logs to charcoal and planks, bars to parts and gear. Null means wait:
 * the target is reached, or something it needs can't be made (a gem that only drops, a locked recipe).
 */
export function planMake(s: GameState, item: ItemId, target: number, depth = 0, owner?: number, you = false): Step | null {
  if (depth > 6 || have(s, item) >= target - 1e-9) return null;
  // You, making for a board order (2026-12-14): only as much of each input as the order needs, and every spot you can
  // reach (hirelings stay out of areas whose boss is unbeaten).
  const bestNode = (st: GameState, k: ItemId) => nodeFor(st, k, you);
  if (CROPS.some((c) => c.id === item)) return pickFarmTask(s, owner, true) ? { job: { kind: 'farm', t: 0 }, goal: null } : null; // grown, not made
  const dish = DISHES.find((d) => d.id === item);
  if (dish) {
    if (cookLock(s, dish)) return null;
    // What one dish takes: more than one fish from salmon up (2026-12-15: with one tuna left this read as out of fuel, and
    // whoever was making the meal chopped wood for good).
    const food = cookFood(s, dish);
    const lacks = (k: ItemId) => have(s, k) + 1e-9 < (food[k] ?? 0);
    if (lacks(dish.fish)) { const n = bestNode(s, dish.fish); return n ? gatherStep(n) : null; }
    if (dish.crop && lacks(dish.crop)) { const f = pickFarmTask(s, owner, true); return f ? { job: { kind: 'farm', t: 0 }, goal: null } : null; }
    if (cookShort(s, dish)) { const n = bestNode(s, fuelToCut(s)); return n ? gatherStep(n) : null; }
    return { job: { kind: 'cook', dish: dish.id, t: 0 }, goal: { item, qty: target } };
  }
  const r = makerRecipe(s, item, you ? target : have(s, item) + 1, you);
  if (r) {
    for (const [k, v] of Object.entries(inputsOf(s, r)) as [ItemId, number][]) {
      if (have(s, k) + 1e-9 >= v) continue;
      const cap = itemCap(s, k) ?? Infinity;
      const runs = you ? Math.ceil((target - have(s, item)) / (r.outputs[item] ?? 1) - 1e-9) : MAKE_BATCH;
      return planMake(s, k, Math.min(cap, you ? v * runs : have(s, k) + v * MAKE_BATCH), depth + 1, owner, you);
    }
    if (recipeShort(s, r)) return null; // its output has no room
    return craftStep(r.id, item, target);
  }
  const n = bestNode(s, item);
  return n ? gatherStep(n) : null;
}

/** About a day of meals for the whole crew (3 hirelings' meals a real hour, with dishes lasting 2 days). */
export const kitchenTarget = (s: GameState): number => 20 + 10 * s.hirelings.length;

/** The fastest unlocked node for an item (speed is all that matters here, not XP). */
export function bestNode(s: GameState, item: ItemId): NodeDef | null {
  // Chains are only ever a hireling's job, so spots behind an unbeaten boss are left out (crewLock).
  return nodeFor(s, item, false);
}
const nodeFor = (s: GameState, item: ItemId, you: boolean): NodeDef | null =>
  NODES.filter((n) => n.item === item && !nodeLock(s, n) && (you || !crewLock(s, n))).sort((a, b) => a.rung - b.rung)[0] ?? null;

export type Step = { job: Job; goal: { item: ItemId; qty: number } | null };
export const gatherStep = (n: NodeDef): Step => ({ job: { kind: 'gather', node: n.id, phase: 'out', t: 0, then: null }, goal: null });
export const craftStep = (recipe: string, item: ItemId, qty: number): Step => ({ job: { kind: 'craft', recipe, t: 0 }, goal: { item, qty } });

/** The next step of a chain: whatever is short, nearest the finished good first. Null means nothing to do. */
export function chooseChainStep(s: GameState, job: Extract<Job, { kind: 'chain' }>, stockTarget?: number, owner?: number): Step | null {
  if (chainLock(s, job.chain)) return null;
  // No stop value means keep going until something runs out (changed 2026-11-30: hirelings are meant to be left alone).
  if (job.chain === 'make') {
    if (!job.item) return null;
    const target = stockTarget ?? Infinity;
    // Waiting on something that grows (or drops): rather than stand idle, stock up the raw things it's made from
    // that can be gathered, until their store is full (2026-11-30).
    // Nothing to make right now (waiting on crops or drops, or the stock is reached): top up the raw inputs
    // instead, so a hireling only stands idle once every input's store is full.
    return planMake(s, job.item, target, 0, owner) ?? stockUp(s, [job.item]);
  }
  // Kitchen hand: crops, then fish, then whichever dish is lowest.
  const target = kitchenTarget(s);
  const dishes = DISHES.filter((d) => d.station !== 'firepit' && !cookLock(s, d)); // meals: grilled fish isn't one
  if (!dishes.length) return null;
  const cookable = dishes.filter((d) => !cookShort(s, d) && have(s, d.id) < target).sort((a, b) => have(s, a.id) - have(s, b.id));
  const cropsLow = dishes.some((d) => !!d.crop && have(s, d.crop) < target);
  if (cropsLow && pickFarmTask(s, owner, true)) return { job: { kind: 'farm', t: 0 }, goal: null };
  const fishLow = dishes.map((d) => d.fish).find((f) => have(s, f) < target && bestNode(s, f));
  if (fishLow && !cookable.length) return gatherStep(bestNode(s, fishLow)!);
  if (cookable.length) return { job: { kind: 'cook', dish: cookable[0].id, t: 0 }, goal: { item: cookable[0].id, qty: target } };
  if (fishLow) return gatherStep(bestNode(s, fishLow)!);
  // Dishes stocked (or waiting on crops): keep the fish and fuel topped up rather than stand idle.
  return stockUp(s, dishes.map((d) => d.id));
}

/** The gatherable raw items `item` is made from (fish and fuel for a dish, ore and logs for bars). */
function rawInputs(s: GameState, item: ItemId, depth = 0): ItemId[] {
  if (depth > 6) return [];
  if (bestNode(s, item)) return [item];
  const dish = DISHES.find((d) => d.id === item);
  if (dish) return [dish.fish, fuelToCut(s)];
  const r = makerRecipe(s, item);
  return r ? [...new Set((Object.keys(inputsOf(s, r)) as ItemId[]).flatMap((k) => rawInputs(s, k, depth + 1)))] : [];
}

/**
 * Nothing else to do: a gathering step for the raw input of `item` that is emptiest as a share of its store,
 * so every input stays topped up instead of one filling before the next starts. Null when they're all full.
 */
function stockUp(s: GameState, items: ItemId[]): Step | null {
  const share = (x: ItemId) => have(s, x) / (itemCap(s, x) ?? Infinity);
  const k = [...new Set(items.flatMap((i) => rawInputs(s, i)))]
    .filter((x) => have(s, x) < (itemCap(s, x) ?? Infinity) - 1)
    .sort((a, b) => share(a) - share(b))[0];
  const n = k ? bestNode(s, k) : null;
  return n ? gatherStep(n) : null;
}

/** Your Storehouse filled while you gather: you carry on and drop the rest (the log line and the away alert). */
export function fullKeepGoing(n: NodeDef): string {
  const [verb, what] = n.skill === 'mining' ? ['mining', 'mine'] : n.skill === 'fishing' ? ['fishing', 'catch'] : ['chopping', 'cut'];
  return `Storehouse full of ${ITEMS[n.item].name.toLowerCase()}: you keep ${verb} and drop what you ${what}.`;
}

/** Run a chained hireling for dt seconds of their own time, switching steps as each one finishes. */
function runChain(s: GameState, h: GameState['hirelings'][number], dt: number): void {
  const job = h.job as Extract<Job, { kind: 'chain' }>;
  const rules: WorkerRules = hirelingRules(s, s.hirelings.indexOf(h), true);
  let left = dt;
  // Crops take hours, so a hireling whose job grows something reaps and sows the moment a plot is ready or empty,
  // breaking off cooking or crafting at home to do it. On a trip they turn for home with what they have (2026-12-14): a
  // slow hireling takes a quarter of an hour to fill a pack, and an empty plot grows nothing.
  const trade = isTrade(job.chain) ? job.chain : null;
  const grows = farms(s, h);
  for (let guard = 0; left > 1e-9 && guard < 10_000; guard++) {
    if (grows && (!h.step || h.step.kind === 'cook' || h.step.kind === 'craft') && farmNow(s, h.id)) {
      h.step = { kind: 'farm', t: 0 }; h.stepGoal = null;
    }
    if (grows && h.step?.kind === 'gather' && h.step.phase !== 'back' && farmNow(s, h.id)) {
      const w: Worker = { job: h.step, pack: h.pack };
      setWorkerJob(w, null, s);
      h.step = w.job; h.stepGoal = null;
      continue;
    }
    // A potion's doses aren't in the Storehouse: a herbalist topping one up stops at its hours (trades.ts potionStep).
    const full = h.step?.kind === 'craft' && h.potion && recipeById(h.step.recipe).potion === h.potion && potionSeconds(s, h.potion) >= POTION_FULL_H * 3600;
    const reached = full || (h.stepGoal && have(s, h.stepGoal.item) >= h.stepGoal.qty);
    if (!h.step || reached) {
      const next = trade ? tradeStep(s, h, trade) : chooseChainStep(s, job, h.chainTarget, h.id);
      if (!next) { // nothing short: wait
        if (h.step && !trade) hint(s, `${h.name} has filled the stockpile and is waiting.`);
        h.step = null; h.stepGoal = null; return;
      }
      h.step = next.job;
      h.stepGoal = next.goal;
    }
    const inner: Worker = { job: h.step, pack: h.pack };
    // A trade looks up often while crafting, so it stops at the stock it leaves alone.
    const slice = Math.min(left, trade && (h.step?.kind === 'craft' || h.step?.kind === 'cook') ? 20 : 120);
    const rest = runWorker(s, inner, rules, slice);
    h.pack = inner.pack;
    h.step = inner.job;
    left -= slice - rest;
    if (rest > 1e-9 && slice - rest < 1e-9 && !inner.job) return; // stopped without doing anything: wait
  }
}

// ---------- Farming ----------

/** A plot `owner` tends that needs sowing, or is ripe with room in the Storehouse for what it gives. */
function farmNow(s: GameState, owner?: number): boolean {
  return !!s.buildings.plot && !!pickFarmTask(s, owner, true);
}

export const cropById = (id: ItemId) => CROPS.find((c) => c.id === id)!;
/** The Farm's levels (1.5% each) and fittings (3% each) give more crops per pick (2026-12-10; they were speed). */
export const farmPerPick = (s: GameState): number => workbenchSpeed(buildingLevel(s, 'plot')) + fittingBonus(s, 'plot');
/**
 * The hoe (Tools, 2026-12-10): a crop needs a hoe of its rung's metal, like a pickaxe at a rock. One tier low still
 * works, with harvesting ×4 as long; two or more low can't plant it. Worn counts as Bronze.
 */
export const cropToolTier = (crop: ItemId): number => METALS.filter((m) => m.rung <= cropById(crop).rung).length;
export const hoeShort = (s: GameState, crop: ItemId): number => Math.max(0, cropToolTier(crop) - accessTier(s.tools.hoe.tier));
export const hoeLock = (s: GameState, crop: ItemId): string | null =>
  hoeShort(s, crop) >= 2 ? `Needs at least ${withArticle(TOOL_TIERS[cropToolTier(crop) - 1])} hoe` : null;
/** Crops that grow wild in a far area, and that area (Farming). */
const WILD_CROP_AREA: Partial<Record<ItemId, number>> = { cloudberries: 6, starfennel: 7, dragonroot: 9 };
/**
 * A far area's crop can be grown once you've found something in that area or held some (2026-12-04): Farming
 * level alone showed cloudberries before anyone had reached Mistmere.
 */
export function cropFound(s: GameState, id: ItemId): boolean {
  const area = WILD_CROP_AREA[id];
  return area === undefined || have(s, id) > 0 || (s.tally[id] ?? 0) > 0 || exploredCount(s, area)[0] > 0;
}
export const growthSeconds = (crop: ItemId): number => growthHours(cropById(crop).rung) * 3600;
export const bedReadyAt = (b: { crop: ItemId; plantedAt: number | null }): number | null =>
  b.plantedAt === null ? null : b.plantedAt + growthSeconds(b.crop);

/** Put items straight into the Storehouse (no trip): the farm is at home. Overflow feeds the altar or is lost. */
export function addToStorehouse(s: GameState, item: ItemId, n: number): void {
  const cap = itemCap(s, item) ?? Infinity;
  const next = have(s, item) + n;
  if (next > cap) s.lostToCap += overflow(s, item, next - cap);
  s.bank[item] = Math.min(cap, next);
}

function farmTaskValid(s: GameState, i: number, task: 'plant' | 'harvest'): boolean {
  const b = s.beds[i];
  if (!b) return false;
  if (task === 'harvest') return b.plantedAt !== null && b.left > 0 && s.farmTime >= bedReadyAt(b)!;
  return b.plantedAt === null && level(s, 'farming') >= cropById(b.crop).level && hoeShort(s, b.crop) < 2;
}

/** Harvest the first ready bed, else plant the first empty one. */
/**
 * Plots for hirelings (design doc: Farming, Plots for hirelings): a hireling with plots of their own tends only
 * those; you and anyone without plots tend the unassigned ones.
 */
export const plotsOf = (s: GameState, owner: number): number[] => s.beds.flatMap((b, i) => (b.owner === owner ? [i] : []));
const tends = (s: GameState, i: number, owner?: number): boolean =>
  owner !== undefined && plotsOf(s, owner).length ? s.beds[i].owner === owner : s.beds[i].owner === undefined;

/** `room`: only harvest crops the Storehouse has room for, so one full crop doesn't hold up the others (2026-12-14). */
/** Whether a hireling's job looks after plots. */
export function farms(s: GameState, h: GameState['hirelings'][number]): boolean {
  if (h.job?.kind === 'farm') return true;
  if (h.job?.kind !== 'chain') return false;
  const { chain, item } = h.job;
  return chain === 'kitchen' || chain === 'food' || chain === 'herb' || (isTrade(chain) && plotsOf(s, h.id).length > 0) || (chain === 'make' && !!item && !!cropIn(item));
}
/** Whether someone will harvest a plot without you coming back: a working hireling who looks after it, or your own farm job. */
export const plotTended = (s: GameState, i: number): boolean =>
  (s.job?.kind === 'farm' && tends(s, i)) || s.hirelings.some((h) => !h.unpaid && farms(s, h) && tends(s, i, h.id));

export function pickFarmTask(s: GameState, owner?: number, room = false): { bed: number; task: 'plant' | 'harvest' } | null {
  const fits = (i: number) => !room || have(s, s.beds[i].crop) < (itemCap(s, s.beds[i].crop) ?? Infinity);
  for (let i = 0; i < s.beds.length; i++) if (tends(s, i, owner) && farmTaskValid(s, i, 'harvest') && fits(i)) return { bed: i, task: 'harvest' };
  for (let i = 0; i < s.beds.length; i++) if (tends(s, i, owner) && farmTaskValid(s, i, 'plant')) return { bed: i, task: 'plant' };
  return null;
}

/** The crop somewhere in what `item` is made from (potatoes for crispy shrimp hash, flax for rope's cord), or null. */
export function cropIn(item: ItemId, depth = 0): ItemId | null {
  if (depth > 5) return null;
  if (CROPS.some((c) => c.id === item)) return item;
  const dish = DISHES.find((d) => d.id === item);
  if (dish) return dish.crop ?? null;
  const r = RECIPES.find((x) => (x.outputs[item] ?? 0) > 0 && !x.id.endsWith('-rough'));
  for (const k of Object.keys(r?.inputs ?? {}) as ItemId[]) { const c = cropIn(k, depth + 1); if (c) return c; }
  return null;
}

/** What a hireling's plots should grow: the crop their product needs, or for the Kitchen hand the dish crop that's lowest. */
export function plotCrop(s: GameState, owner: number): ItemId | null {
  const h = s.hirelings.find((x) => x.id === owner);
  const j = h?.job;
  if (!j) return null;
  if (j.kind === 'chain' && isTrade(j.chain)) return tradeCrop(s, j.chain);
  if (j.kind === 'chain' && j.chain === 'make' && j.item) return cropIn(j.item);
  if (j.kind === 'cook') return DISHES.find((d) => d.id === j.dish)?.crop ?? null;
  if (j.kind === 'craft') return cropIn(Object.keys(recipeById(j.recipe).outputs)[0] as ItemId);
  if (j.kind === 'chain' && j.chain === 'kitchen') {
    const crops = [...new Set(DISHES.filter((d) => d.crop && !cookLock(s, d)).map((d) => d.crop!))];
    return crops.sort((a, b) => have(s, a) - have(s, b))[0] ?? null;
  }
  return null;
}

/** Give a hireling `n` plots: claim unassigned ones (the last first) or hand back their own. */
export function setPlots(s: GameState, owner: number, n: number): string | null {
  if (!s.hirelings.some((h) => h.id === owner)) return 'No such hireling';
  const mine = plotsOf(s, owner);
  if (n < mine.length) { for (const i of mine.slice(n)) delete s.beds[i].owner; return null; }
  const free = s.beds.flatMap((b, i) => (b.owner === undefined ? [i] : [])).reverse();
  if (n - mine.length > free.length) return 'Not enough free plots';
  for (const i of free.slice(0, n - mine.length)) s.beds[i].owner = owner;
  return null;
}

export function setBedCrop(s: GameState, i: number, crop: ItemId): string | null {
  const b = s.beds[i];
  if (!b) return 'No such plot';
  const c = cropById(crop);
  if (!c) return 'Unknown crop';
  if (level(s, 'farming') < c.level) return `Needs Farming ${c.level}`;
  if (!cropFound(s, crop)) return 'Not found yet';
  const hl = hoeLock(s, crop);
  if (hl) return hl;
  // A sown plot keeps growing what's in it; the pick is sown after the harvest.
  if (b.plantedAt === null) { b.crop = crop; delete b.next; } else if (crop === b.crop) delete b.next; else b.next = crop;
  return null;
}

export function bedLock(s: GameState): string | null {
  if (!s.buildings.plot) return 'Needs the Farm';
  const own = s.beds.length - extraPlots(s); // the family plot's are on top of these
  if (own >= maxBeds(level(s, 'farming'))) {
    return own >= 12 ? `All ${s.beds.length} plots dug` : `Next plot at Farming ${(own - 2) * 8}`;
  }
  return null;
}

/** The next plot's price; the family plot's don't make it dearer. */
export const bedPrice = (s: GameState): Cost => bedCost(s.beds.length - extraPlots(s));
export function buyBed(s: GameState): string | null {
  const lock = bedLock(s);
  if (lock) return lock;
  const cost = bedPrice(s);
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.beds.push({ crop: 'potato', plantedAt: null, left: 0 });
  log(s, `Dug plot ${s.beds.length}.`);
  return null;
}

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

// ---------- Fertilised beds (2026-12-03) ----------

/** How fast the farm's clock runs: Bonemeal Beds research, Fertilised beds and Irrigation levels, added together. */
export const growthRate = (s: GameState): number => 1 + researchAmount(s, 'growth') + FERTILE_STEP * (s.fertile ?? 0) + IRRIGATION_STEP * (s.irrigation ?? 0);

export function fertileLock(s: GameState): string | null {
  const n = s.fertile ?? 0;
  if (!s.buildings.plot) return 'Needs the Farm';
  if (n >= FERTILE_MAX) return 'As rich as it gets';
  if (level(s, 'farming') < FERTILE_FARMING * (n + 1)) return `Needs Farming ${FERTILE_FARMING * (n + 1)}`;
  return null;
}

export function upgradeFertile(s: GameState): string | null {
  const lock = fertileLock(s);
  if (lock) return fail(lock);
  const cost = fertileCost(s.fertile ?? 0);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.fertile = (s.fertile ?? 0) + 1;
  log(s, `Dug bonemeal and old crops into the beds. Crops grow ${Math.round(FERTILE_STEP * s.fertile * 100)}% faster.`);
  return null;
}

// ---------- Irrigation (2026-12-15) ----------

export function irrigationLock(s: GameState): string | null {
  const n = s.irrigation ?? 0;
  if (!s.buildings.plot) return 'Needs the Farm';
  if (n >= IRRIGATION_MAX) return 'Top level';
  if (level(s, 'farming') < IRRIGATION_FARMING * (n + 1)) return `Needs Farming ${IRRIGATION_FARMING * (n + 1)}`;
  return null;
}

export function upgradeIrrigation(s: GameState): string | null {
  const lock = irrigationLock(s);
  if (lock) return fail(lock);
  const cost = irrigationCost(s.irrigation ?? 0);
  if (!canAfford(s, cost)) return fail('Not enough materials');
  pay(s, cost);
  s.irrigation = (s.irrigation ?? 0) + 1;
  log(s, `Laid more pipe to the beds. Irrigation makes crops grow ${Math.round(IRRIGATION_STEP * s.irrigation * 100)}% faster.`);
  return null;
}

export function upgradeTackle(s: GameState): string | null {
  const { cost, lock } = tackleInfo(s);
  if (lock) return lock;
  if (!canAfford(s, cost)) return 'Not enough materials';
  pay(s, cost);
  s.tackle += 1;
  log(s, `Upgraded your tackle to +${s.tackle}.`);
  return null;
}

// ---------- Cooking ----------

export const dishById = (id: ItemId): DishDef => DISHES.find((d) => d.id === id)!;
const fishNode = (fish: ItemId) => NODES.find((n) => n.item === fish)!;

export function cookTime(s: GameState, d: DishDef): number {
  return cookBaseTime(d) / speedFor(s, 'cooking', undefined, d.station === 'firepit' ? 'firepit' : 'kitchen');
}

/** Cooking: Fuel. A log burns for ceil(rung ÷ 2) cooks: softwood 1, hardwood 2, teak and yew 3, ironwood 4. */
const FUEL_LOGS: ItemId[] = ['softwood', 'hardwood', 'exotic', 'yew', 'ironwood'];
export const cooksPerLog = (log: ItemId): number => Math.ceil(NODES.find((n) => n.item === log)!.rung / 2);
/**
 * The log the next cook burns: the one whose store is fullest (as a share of its cap), so a full woodpile is used up
 * and scarce wood is saved for planks; ties go to the log that burns longest.
 */
export function fuelLog(s: GameState): ItemId {
  if (s.fuelFrom && have(s, s.fuelFrom) >= 1 / fuelCooks(s.fuelFrom) - 1e-9) return s.fuelFrom;
  const share = (k: ItemId) => have(s, k) / (itemCap(s, k) ?? Infinity);
  return FUEL_LOGS.filter((k) => have(s, k) >= 1 / cooksPerLog(k) - 1e-9)
    .sort((a, b) => share(b) - share(a) || cooksPerLog(b) - cooksPerLog(a))[0] ?? 'softwood';
}
/** The log a cook cuts for fuel: the best one they can cut, for the most cooks per trip. */
export const fuelToCut = (s: GameState): ItemId => [...FUEL_LOGS].reverse().find((k) => bestNode(s, k)) ?? 'softwood';

/**
 * The cooking fire (2026-12-14; each cook used to burn its own share of a log): it holds fuel for FUEL_CAP cooks. Below
 * half, whoever is cooking fills it before the next dish, FUEL_SECONDS for each log or piece of charcoal.
 */
export const FUEL_CAP = 20;
export const FUEL_SECONDS = 0.5;
/** Charcoal burns as long as a hardwood log. It's only used when you pick it, since smelting needs it. */
export const CHARCOAL_COOKS = 2;
export const FUELS: ItemId[] = [...FUEL_LOGS, 'charcoal'];
export const fuelCooks = (k: ItemId): number => (k === 'charcoal' ? CHARCOAL_COOKS : cooksPerLog(k));
export const fuelIn = (s: GameState): number => s.fuel ?? 0;
export const needsFuel = (s: GameState): boolean => fuelIn(s) < FUEL_CAP / 2;
/** What goes on the fire next: your pick while it lasts, then any wood. Null: nothing to burn. */
export function fuelSource(s: GameState): ItemId | null {
  const k = fuelLog(s);
  if (have(s, k) > 1e-6) return k;
  return FUEL_LOGS.find((x) => have(s, x) > 1e-6) ?? null;
}
function addFuel(s: GameState): void {
  const k = fuelSource(s);
  if (!k) return;
  const n = Math.min(1, have(s, k)); // the last piece may be part of a log
  pay(s, { [k]: n });
  s.fuel = Math.min(FUEL_CAP, fuelIn(s) + n * fuelCooks(k));
}
/** Enough fuel for one more cook, on the fire or in the Storehouse. */
const canFuel = (s: GameState): boolean =>
  fuelIn(s) + FUELS.reduce((a, k) => a + (k === 'charcoal' && s.fuelFrom !== k ? 0 : have(s, k) * fuelCooks(k)), 0) >= 1 - 1e-9;

/** One fish serving (1 ÷ food per fish) and one crop. */
export const cookFood = (_s: GameState, d: DishDef): Cost => ({ [d.fish]: 1 / foodPerFish(fishNode(d.fish).rung), ...(d.crop ? { [d.crop]: 1 } : {}) });
/** What a cook uses, for planning: the food, and a share of a log when the fire is due more fuel. */
export function cookInputs(s: GameState, d: DishDef): Cost {
  const c = cookFood(s, d);
  if (needsFuel(s)) { const k = fuelLog(s); c[k] = 1 / fuelCooks(k); }
  return c;
}

export function cookLock(s: GameState, d: DishDef): string | null {
  if (d.station === 'firepit' ? !s.buildings.firepit && !s.buildings.kitchen : !s.buildings.kitchen) return d.station === 'firepit' ? 'Needs the Firepit' : 'Needs the Kitchen';
  if (level(s, 'cooking') < d.level) return `Needs Cooking ${d.level}`;
  // A fish you've never had from a spot you haven't found: hidden, like a recipe's (2026-12-04).
  if (have(s, d.fish) <= 0 && !NODES.some((n) => n.item === d.fish && s.discovered.includes(n.id))) return 'Not found yet';
  return null;
}

export function cookShort(s: GameState, d: DishDef): string | null {
  if (!canAfford(s, cookFood(s, d))) return d.crop ? 'Not enough fish or crops' : 'Not enough fish';
  return canFuel(s) ? null : 'Nothing to burn on the fire';
}

/** Reproducible random number in [0, 1) (seeded by the save and a roll counter). */
export function rand01(s: GameState): number {
  let t = (s.seed ^ Math.imul(++s.cookRolls, 2654435761)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rollUnder(s: GameState, p: number): boolean {
  return rand01(s) < p;
}

// ---------- Leadership and hirelings ----------

export const leadershipLevel = (s: GameState): number => Math.min(99, levelFromXp(s.leadership));

export function addLeadership(s: GameState, xp: number): void {
  const before = leadershipLevel(s);
  s.leadership += xp;
  const after = leadershipLevel(s);
  if (after > before) log(s, `Leadership level ${after}!`);
  if (before < 10 && after >= 10 && s.hirelings.length) {
    hint(s, `${s.hirelings[0].name} asks to run a whole job on their own, start to finish.`);
  }
}

/** Hirelings: rate = 20% + 0.1 points per Leadership level (+ Mentors later), capped at 40%. */
export const hirelingRate = (s: GameState): number =>
  softRate(0.2 + 0.001 * leadershipLevel(s) + WORKSHOP_STEP * s.workshop.mentors + researchAmount(s, 'hireRate') + diaryHireRate(s));

/**
 * Hireling rate soft cap (2026-11-28): up to 40% counts in full, anything above counts half, and it never passes 60%.
 * Lots of bonuses can still push a crew past 40%, but not anywhere near your own speed.
 */
export const RATE_SOFT_CAP = 0.4;
export const RATE_HARD_CAP = 0.6;
export const softRate = (r: number): number => (r <= RATE_SOFT_CAP ? r : Math.min(RATE_HARD_CAP, RATE_SOFT_CAP + 0.5 * (r - RATE_SOFT_CAP)));

/**
 * A hireling who ate one of your dishes today works faster: +4 points of rate, +2 more per dish tier above the first
 * (Shrimp Hash +4, Shrimp Dumplings +6, salmon dishes +8, tomato dishes +10). Still capped at 40%. Tuned by tests/hireling-sim.test.ts.
 */
export const fedBonusFor = (d: DishDef): number => 0.04 + 0.02 * (rungForLevel(d.level) - 1);
export const hirelingRateFor = (s: GameState, h: { fedBonus?: number; workHours?: number; kept?: boolean }): number =>
  softRate(rawHirelingRate(s) + heirloomCrew(s) + (h.kept ? HEIRLOOM_STEP.loyal : 0) + (h.fedBonus ?? 0) + HIRELING_LEVEL_RATE * (hirelingLevel(h, hirelingGrowth(s)) - 1)) * (1 + riteEffect(s, 'crew'));
/** The hireling rate before the soft cap (so per-hireling bonuses stack before it's applied once). */
const rawHirelingRate = (s: GameState): number =>
  0.2 + 0.001 * leadershipLevel(s) + WORKSHOP_STEP * s.workshop.mentors + researchAmount(s, 'hireRate') + diaryHireRate(s);

/**
 * Hireling experience: each hireling has one level, from the hours they've worked. Level n to n + 1 takes
 * 2 × g^(n − 1) hours of work, with g = 1.2 (2 h, then 2.4 h, ... 10 h by level 10, 64 h by level 20), so it
 * soft-caps. Each level adds half a point of work rate, inside the 40% cap.
 * The family way of working (an heirloom, 2026-12-02) lowers g by 0.01 a level, to 1.15 at the top: about one more
 * level a run each step, and more for a hireling kept through retirements (design doc: Legacy, heirlooms).
 */
export const HIRELING_LEVEL_RATE = 0.005;
export const HIRELING_GROWTH = 1.2;
/** Harder work teaches more (2026-12-02): each hour counts 5% more for each job tier above the first (Bronze-level work
 *  1×, top-tier work 1.45×). `workHours` is experience in these weighted hours, not time on the clock. */
export const HIRELING_TIER_XP = 0.05;
export const hirelingXpMult = (rung: number): number => 1 + HIRELING_TIER_XP * (Math.max(1, rung) - 1);
/** Each level's growth over the last, after the family way of working. */
export const hirelingGrowth = (s: GameState): number => HIRELING_GROWTH - 0.01 * heirloomLevel(s, 'familyWay');

/** What kind of work a job is, for hireling titles: the skill it trains, or trading. */
export function jobKind(j: Job): string {
  if (j.kind === 'gather') return nodeById(j.node).skill;
  if (j.kind === 'craft') return recipeById(j.recipe).skill;
  if (j.kind === 'farm') return 'farming';
  if (j.kind === 'cook') return 'cooking';
  if (j.kind === 'trade') return 'trading';
  if (j.kind === 'scavenge') return 'herblore';
  if (j.kind === 'tend') return 'magic';
  if (j.kind === 'star') return 'smithing';
  if (j.kind === 'raise') return 'construction';
  if (j.kind === 'explore') return 'odd jobs';
  return 'odd jobs';
}
const TITLE_RANKS: [number, string][] = [[1, 'Green'], [5, 'Steady'], [10, 'Seasoned'], [15, 'Veteran'], [20, 'Master']];
const TITLE_ROLES: Record<string, string> = {
  mining: 'miner', woodcutting: 'woodcutter', fishing: 'angler', farming: 'farmhand', smithing: 'smith', construction: 'sawyer',
  crafting: 'crafter', herblore: 'brewer', cooking: 'cook', trading: 'trader', metal: 'smith', wood: 'builder', food: 'cook', craft: 'crafter', herb: 'herbalist', gather: 'gatherer', magic: 'acolyte', 'odd jobs': 'hand',
};
/** The kind of work a job is for a title. A make job counts as what it makes (planks: sawyer), not the step it's on. */
function titleKind(j: Job): string {
  if (j.kind !== 'chain') return jobKind(j);
  if (j.chain === 'kitchen') return 'cooking';
  if (isTrade(j.chain)) return j.chain; // a trade is its own title
  const item = j.item;
  if (!item) return 'odd jobs';
  if (CROPS.some((c) => c.id === item)) return 'farming';
  if (DISHES.some((d) => d.id === item)) return 'cooking';
  return RECIPES.find((r) => (r.outputs[item] ?? 0) > 0)?.skill ?? NODES.find((n) => n.item === item)?.skill ?? 'odd jobs';
}
/**
 * A hireling's title, from their level and their current job: "Seasoned miner". With no job, the work they've done
 * most. (Changed 2026-12-04: it was always the work done most, so a hireling moved to coal stayed a "sawyer" for days.)
 */
export function hirelingTitle(h: { workHours?: number; jobHours?: Record<string, number>; job?: Job | null }, g = HIRELING_GROWTH): string {
  const lv = hirelingLevel(h, g);
  const rank = [...TITLE_RANKS].reverse().find(([n]) => lv >= n)![1];
  const j = h.job && (h.job.kind === 'gather' || h.job.kind === 'fight') && h.job.then !== undefined ? h.job.then : h.job; // the job they're walking home to start
  const top = j ? titleKind(j) : Object.entries(h.jobHours ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  return `${rank} ${top ? TITLE_ROLES[top] ?? 'hand' : 'hand'}`;
}
export const hirelingLevelHours = (n: number, g = HIRELING_GROWTH): number => 2 * g ** (n - 1);
export function hirelingLevel(h: { workHours?: number }, g = HIRELING_GROWTH): number {
  // Closed form (2026-12-06, for speed): the hours to reach level L are 2 × (g^(L−1) − 1) / (g − 1). Then a step
  // either way, so it matches the old loop exactly at the edges.
  const w = h.workHours ?? 0;
  const reach = (L: number) => (2 * (g ** (L - 1) - 1)) / (g - 1);
  let lv = Math.max(1, Math.min(99, 1 + Math.floor(Math.log(1 + (w * (g - 1)) / 2) / Math.log(g))));
  while (lv > 1 && reach(lv) > w + 1e-9) lv--;
  while (lv < 99 && reach(lv + 1) <= w + 1e-9) lv++;
  return lv;
}
/** Progress (0..1) through a hireling's current level. */
export function hirelingLevelProgress(h: { workHours?: number }, g = HIRELING_GROWTH): number {
  let lv = 1, left = h.workHours ?? 0;
  while (lv < 99 && left >= hirelingLevelHours(lv, g)) { left -= hirelingLevelHours(lv, g); lv++; }
  return left / hirelingLevelHours(lv, g);
}

/** A hireling in a trade works 10% slower than one kept on a single job: they change tools and stations all day (2026-12-14). */
export const TRADE_SPEED = 0.9;
/** Wages rise 1.2x per tier of the work (a titanium miner asks more than a pine chopper). */
export const WAGE_TIER_STEP = 1.2;

/** Leadership XP per hireling-hour: 30 actions' XP at the job's tier (tuned by tests/hireling-sim.test.ts). */
export const LEADERSHIP_ACTIONS_PER_HOUR = 30;
/** A well-fed crew follows you better: fed hirelings earn this much more Leadership XP. */
export const FED_LEADERSHIP_MULT = 1.5;

/** Advance you and every paid, working hireling by dt seconds. Handles any dt, so offline catch-up uses it too. */
/** A gathering hireling about to walk out to a full pool rests at home instead (with a hint the first time). */
function checkResting(s: GameState, w: Worker, name: string | null): boolean {
  const j = w.job;
  if (!j || j.kind !== 'gather') return false;
  if (j.phase !== 'out' || j.t !== 0) { j.resting = undefined; return false; }
  const n = nodeById(j.node);
  const cap = itemCap(s, n.item);
  if (cap !== null && have(s, n.item) >= cap - 1 && !manaWants(s)) { // with room in the mana bar, they gather for that
    if (!j.resting && !s.spells?.length) hint(s, `${name ?? 'A hireling'} sits down: the Storehouse has no room for more ${ITEMS[n.item].name.toLowerCase()}.`);
    j.resting = true;
    return true;
  }
  j.resting = undefined;
  return false;
}

/**
 * A dish's chance to burn right now: the level curve (formulas.ts burnChance), 15 points more on the Firepit (capped),
 * less for research, winter and the salamanders. The Cooking list's "burns often" reads this too (2026-12-03; it
 * used to leave out research, winter and the salamanders).
 */
export function dishBurn(s: GameState, d: DishDef): number {
  const adj = researchAmount(s, 'burn') + (season(s) === 'Winter' ? 0.03 : 0) + (s.secrets.includes('salamanders') ? 0.02 : 0);
  // Starts at 50% (an open fire 15 points more, up to 60%) and falls in a straight line to none 20 levels above the dish.
  const left = burnLeft(level(s, 'cooking'), d.level);
  if (left <= 0) return 0;
  const start = d.station === 'firepit' ? Math.min(FIREPIT_BURN_CAP, 0.5 + FIREPIT_BURN) : 0.5;
  return Math.max(0.01, start * left - adj);
}

/**
 * The fairy ring comes up round a plot (a secret). Each time it comes back (2026-12-03) it rings a plot that hasn't got
 * one yet: the one you're harvesting if it can, else the first without. Once every plot has one, nothing more.
 */
export function ringAPlot(s: GameState, bed: number): void {
  const first = !s.secrets.includes('fairyRing');
  const pick = !fairyBed(s, bed) ? bed : s.beds.findIndex((_, i) => !fairyBed(s, i));
  if (first) secretSeen(s, 'fairyRing', `Mushrooms have come up in a ring round plot ${pick + 1} in the night. It looks like good ground.`, '');
  else if (pick >= 0) secretSeen(s, 'fairyRing', '', `Mushrooms have come up in a ring round plot ${pick + 1} too.`);
  else secretSeen(s, 'fairyRing', '', 'The fairy rings are back round your plots.');
  if (pick >= 0) s.tally[`fairyBed:${pick + 1}`] = 1;
}

/** Whether plot `i` (0-based) has a fairy ring: one more crop at every planting. Old saves kept one, as tally.fairyBed. */
export const fairyBed = (s: GameState, i: number): boolean => s.tally.fairyBed === i + 1 || (s.tally[`fairyBed:${i + 1}`] ?? 0) > 0;

export function tick(s: GameState, dt: number): void {
  if (s.order) runOrder(s, dt);
  else runWorker(s, s, playerRules(s), dt);
  // Away from a fight you heal slowly (resting); switching jobs doesn't skip it.
  if (s.job?.kind !== 'fight') s.hp = Math.min(maxHp(s), s.hp + dt * restRate(s));
  // Second Wind: the crew's first working minute of the day goes twice as fast.
  if (s.hirelings.some((h) => !h.unpaid && (h.job || h.make)) && cast(s, 'wind')) s.windLeft = SECOND_WIND_S;
  const windy = Math.min(dt, s.windLeft ?? 0);
  if (windy > 0) s.windLeft = s.windLeft! - windy;
  const racks = (1 + WORKSHOP_STEP * s.workshop.racks) * (dt > 0 ? 1 + windy / dt : 1);
  for (const h of s.hirelings) {
    fadePerk(h, dt);
    if (h.unpaid || (!h.job && !h.make)) { // anonymous stats: crew time by state
      if (h.unpaid) s.stats.crewUnpaidS = (s.stats.crewUnpaidS ?? 0) + dt; else s.stats.crewIdleS = (s.stats.crewIdleS ?? 0) + dt;
      continue;
    }
    const fedMult = h.fedBonus ? FED_LEADERSHIP_MULT : 1;
    // A Make handed to them (2026-12-14) comes before their own job; with no step yet they're between steps.
    const busy = h.make ? h.step ?? null : h.job!.kind === 'chain' ? h.step ?? null : h.job;
    const rungJob = busy ?? h.job ?? h.step ?? null;
    if (!h.make && checkResting(s, h, h.name)) { // a Make comes first, even beside a full store
      s.stats.crewRestS = (s.stats.crewRestS ?? 0) + dt;
      const was = h.restS ?? 0;
      h.restS = was + dt;
      // The early nudge (nudges.ts): once, after 15 minutes in a row, until the blast furnace is built.
      if (was < CREW_REST_NUDGE_S && h.restS >= CREW_REST_NUDGE_S && nudgesOn(s) && h.job?.kind === 'gather') {
        const first = h.name.split(' ')[0];
        hint(s, `${first} has rested for 15 minutes: the Storehouse has no room for more ${ITEMS[nodeById(h.job.node).item].name.toLowerCase()}. Raise its limit on Camp's Storehouse tab, or give ${first} a job that makes something: made goods have no limit.`);
      }
      continue;
    }
    h.restS = 0; // resting: no Leadership XP, and it doesn't raise today's wage tier
    s.stats.crewWorkS = (s.stats.crewWorkS ?? 0) + dt;
    const g = hirelingGrowth(s);
    const lvBefore = hirelingLevel(h, g);
    if (busy) {
      // They learn on the job (not while a chain waits), a little faster on harder work (hirelingXpMult).
      h.workHours = (h.workHours ?? 0) + (dt / 3600) * hirelingXpMult(jobRung(busy));
      const kind = jobKind(busy);
      (h.jobHours ??= {})[kind] = (h.jobHours[kind] ?? 0) + dt / 3600;
    }
    if (hirelingLevel(h, g) > lvBefore) hint(s, `${h.name} is getting the hang of things.`);
    // Wages bill the average of the day's work (2026-12-14), as a trade moves between old and new materials all day.
    if (busy) {
      growPerk(h, dt);
      h.dayS = (h.dayS ?? 0) + dt;
      h.dayPay = (h.dayPay ?? 0) + dt * WAGE_TIER_STEP ** (jobRung(busy) - 1);
    }
    if (rungJob) addLeadership(s, (LEADERSHIP_ACTIONS_PER_HOUR * fedMult * xpPerAction(jobRung(rungJob)) * dt) / 3600);
    if (h.make) runCrewGoal(s, h, dt * hirelingRateFor(s, h) * racks);
    else if (!h.job) continue;
    else if (h.job.kind === 'chain') runChain(s, h, dt * hirelingRateFor(s, h) * racks * (isTrade(h.job.chain) ? TRADE_SPEED : 1)); // a make job: no penalty
    else runWorker(s, h, hirelingRules(s, s.hirelings.indexOf(h)), dt * hirelingRateFor(s, h) * racks * (h.job.kind === 'gather' ? hirelingAreaMult(s, nodeById(h.job.node).rung) : 1));
  }
  drainBuffs(s, dt);
}

// ---------- Herblore buffs ----------

function drainBuffs(s: GameState, dt: number): void {
  for (const id of Object.keys(s.buffs) as BuffId[]) {
    if (!buffOpen(s, id)) continue;
    let left = dt;
    while (left > 1e-9) {
      const from = buffSource(s, id);
      if (!from) break;
      const use = (buffTier(from.tier).perHour * left) / 3600;
      const took = Math.min(use, from.left);
      const now = from.left - took < 1e-9 ? 0 : from.left - took;
      if (from.plain) s.bank.doses = now; else s.potions![id]![from.tier] = now;
      left -= (took / use) * left;
    }
    // One a herbalist keeps stocked stays on, for when there's more.
    if (!buffSource(s, id) && !(s.keepPotions?.includes(id) && s.hirelings.some((h) => h.job?.kind === 'chain' && h.job.chain === 'herb'))) {
      delete s.buffs[id];
      log(s, `Your ${BUFFS.find((b) => b.id === id)!.name} potion ran out.`);
    }
  }
}

export function buffLock(s: GameState, id: BuffId): string | null {
  if (!s.buildings.still) return 'Needs the Still';
  if (id === 'fury' && !found(s, 'goblinEar')) return 'Not found yet';
  const def = BUFFS.find((x) => x.id === id)!; // each buff opens at its own Herblore level (2026-12-02)
  if (level(s, 'herblore') < def.herblore) return `Needs Herblore ${def.herblore}`;
  return buffSource(s, id) ? null : 'None brewed';
}

/** Switch a potion on or off. */
export function setBuff(s: GameState, id: BuffId, on: boolean): string | null {
  if (!on) { delete s.buffs[id]; return null; }
  const lock = buffLock(s, id);
  if (lock) return lock;
  s.buffs[id] = 0;
  return null;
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
export const storehouseCost_ = (s: GameState, pool: PoolId): Cost => cutCost(s, storehouseCost(pool, s.storehouse[pool]), s.storehouse[pool]);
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

const fail = (msg: string) => msg;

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
  log(s, `${pool === 'ore' ? 'Ore' : 'Timber'} storehouse level ${n + 1}: it now holds ${storageCap(n + 1)} of each.`);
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
