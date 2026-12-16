// Game rules that change state. No DOM.
import { countCrew, crewJobKey, fullKeepGoing, runChain } from './chains';
import { FUEL_CAP, FUEL_SECONDS, addFuel, cookFood, cookLock, cookShort, cookTime, dishById, fuelCooks, fuelIn, fuelSource, needsFuel, rand01, rollUnder } from './cooking';
import { addToStorehouse, cropById, farmTaskValid, growthSeconds, hoeShort, nextPick, pickFarmTask, plotCrop } from './farming';
import { enchantExtra, enchantGain, enchantLock, magicTier, rawRung, riteEffect, spendForEnchant } from './magic';
import { active, freePlots, makeTask } from './makecrops';
import { held, heldWhy, runCrewGoal, runOrder, spareOf, startGoal, wakeCrew } from './makes';
import { findCrop, findDish,  findNode, findRecipe, nodeOf, nodesOf, recipesFor } from './lookup';
import { fadePerk, growPerk, perk } from './perks';
import { isTrade } from './trades';
import { AREA_BUILD_SPEED, BUFFS, projectRef, projectThing, PROJECTS, DIAMOND, MAGMA, OXCART, TROLL_FAT, CREW_BOSS_FROM, ENEMIES } from './data';
import { STAT_LEVELS, queueStat } from './runlog';
import {
  ACOLYTE, ALTAR_XP, RIPEN, BOUNTY_EXTRA, WINDFALL_S, BANKED_S, CLEANCUT_EVERY, SECOND_WIND_S, DIVINING_ODDS, ageProjectName, AGILITY_ACTIONS_PER_TRIP, HANDCART,
  SHORTCUT_PER_LEVEL, BED_YIELD, buffTier, SCAVENGE_S, SCAVENGE_BERRIES, ALTAR_MAX, altarCost, altarEfficiency, ENCHANT_ITEMS, ENCHANT_TARGETS, EnchantTarget, BUILDINGS,
  BuffId, BuildingId, RINGS, RING_PLUS_STEP, RingId, BITE_SPEED, FRENZY, BONEMEAL_EXTRA, STRAP_CARRY, SAPPHIRE, RUBY, EMERALD, ROAD_STEP, monumentBonus, Cost, DishDef,
  FISH_TOOLS, FishToolId, GEAR_PIECES, PLANT_SECONDS, SELLABLE, ITEMS, ItemId, METALS, gearItem, NODES, NodeDef, PACKS, RECIPES, RecipeDef, SkillId, TOOL_NAMES, TOOL_TIERS,
  BUILDING_WORK, levelKey, itemName,
} from './data';
import {
  BASE_ACTION, earlyXpBoost, enchantReach, enchantShare, tackleMult, actionTime, BURNT_XP, burnLeft, cookXp, gatherBaseTime, gatherXp, MAGIC_XP_MULT, levelFromXp,
  rungForLevel, storageCap, toolPower, tripTime, VALLEY_AREAS, FIREPIT_BURN, FIREPIT_BURN_CAP, workbenchSpeed, xpPerAction, yieldBonus,
} from './formulas';
import { GameState, Job } from './state';
import { orderHooks } from './hooks';
import { addStrength, autoEquip, fightStep, leaveFight, maxHp, restRate, runFight, strengthLevel, walkLeg } from './combat';
import { cartShedRoom, fittingBonus, storeBonus } from './works';
import { DISCS, STAR_XP, discLock, discMult, nextPart, oreWall, oreXp, wallMult, wallXp, discDone, partIn } from './star';
import {
  cellarsBonus, goodSoil, checkMastery, familyTeaching, inheritedPurse, heirloomCarry, heirloomCrew, masonsSpeed, HEIRLOOM_STEP, heirloomLevel, yardBase, legacyBonus,
  legacyStorage, legacyXp, masteryXpMult, oldSmithsMult,
} from './legacy';
import { areaPlace, areaTo, eatRation, expedition, exploreLock, exploreParts, exploreSeconds, finishStretch } from './explore';
import { crewBusyFor, depositAtOutpost, haulRate, outpostDef, outpostWorks, outpostWalk } from './outposts';
import {
  craftMult, SECRET_EFFECT, hasSecret, secretSeen, areaBuilt, areaTripMult, areaYieldMult, checkQuests, diaryHireRate, diaryXpMult, eventOn, eventSpeed, frenzyMult, gemMult,
  hirelingAreaMult, researchAmount, season, seasonSpeed, secretChance, secretFound, tally, diarySmeltMult, diaryPlankMult, diarySmithXp,
} from './journal';
import { CREW_REST_NUDGE_S, nudgesOn } from './nudges';
import { acolyteItem, cast, feedMana, manaRoom, manaWants, overflowWorth } from './spells';
import { RAISE_CUT, STAGES, projectNeed, raisedOf } from './staged';
import { CHALLENGE_REWARD, HARDCORE, LIGHT_PACK_CARRY, challengeDone, challengeOn } from './challenges';
// The rules split out into their own files; everything else imports them from here.
export * from './makes';
export * from './chains';
export * from './farming';
export * from './cooking';
export * from './magic';
export * from './builds';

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

/** `crew`: a hireling or a Works is asking, so what your own Make needs is out of bounds too. */
export function canAfford(s: GameState, cost: Cost, crew = false): boolean {
  return (Object.entries(cost) as [ItemId, number][]).every(([k, v]) => have(s, k) - held(s, k, crew, { cost }) >= v - 1e-9);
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

// ---------- Gathering ----------

export const nodeById = (id: string): NodeDef => findNode(id)!;

// Tool rule (review #6): a node's tool tier is its own rung. One tier below still works at ×4 action time,
// which is how you mine the ore for the next pickaxe. Two or more below can't gather. Worn tools count as tier 1.
export const UNDER_TIER_PENALTY = 4;

/** The tier a tool counts as for access: Worn (0) counts as tier 1. */
export const accessTier = (tier: number): number => Math.max(1, tier);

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

export const SKILL_LABEL: Record<string, string> = {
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

export const recipeById = (id: string): RecipeDef => findRecipe(id)!;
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
/** XP for one action of a recipe, before your bonuses: a slowed metal gives more (star.ts wallXp). */
export const recipeXp = (s: GameState, r: RecipeDef): number => xpPerAction(r.rung) * (r.xpMult ?? 1) * (metalRung(r) ? wallXp(s, Math.max(metalRung(r), r.rung)) : 1);
/** XP for one swing at a spot, before your bonuses. */
export const nodeXp = (s: GameState, n: NodeDef): number => gatherXp(n) * oreXp(s, n);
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
    const from = nodesOf(k);
    if (from.length) {
      if (!from.some((n) => s.discovered.includes(n.id))) return k;
      continue;
    }
    // A made input counts as unfound when every recipe for it is (2026-12-07: mithril springs and gear showed
    // before the mithril vein was found, because only gathered inputs were checked).
    if (depth >= 4) continue;
    const makers = recipesFor(k);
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
export function recipeShort(s: GameState, r: RecipeDef, crew = false): string | null {
  if (!canAfford(s, inputsOf(s, r), crew)) return heldWhy(s, inputsOf(s, r), crew) ?? 'Not enough materials';
  for (const [k, v] of Object.entries(r.outputs) as [ItemId, number][]) {
    const cap = itemCap(s, k);
    if (cap !== null && have(s, k) + v > cap + 1e-9) return `${ITEMS[k].name} storehouse is full`;
  }
  return null;
}

// ---------- Jobs (you and your hirelings) ----------

/** Anyone who can work a job. GameState is your own worker; each hireling is another. */
export interface Worker { job: Job | null; pack: Partial<Record<ItemId, number>> }
export interface WorkerRules { name: string | null; carry: number; player: boolean; quiet?: boolean; /** Hirelings: whose plots they tend. */ id?: number; /** Trip-time multiplier from a vehicle. */ tripMult?: number; /** A hireling on a Make, which may need every last one a store holds. */ make?: boolean }

/** Hirelings carry a hired satchel (Hirelings: hauling). */
export const HIRELING_CARRY = 20;
/** Workshop: each level is +0.5% (hireling speed, carry), or +0.5 points of rate for Mentors (doubled 2026-12-01). */
export const WORKSHOP_STEP = 0.01; // +1% a level, 20 levels (2026-12-06; was +0.5% over 40)
export const hirelingCarry = (s: GameState): number => (challengeOn(s, 'light') ? LIGHT_PACK_CARRY : Math.floor(HIRELING_CARRY * (1 + WORKSHOP_STEP * s.workshop.harness)));
export const playerRules = (s: GameState): WorkerRules => ({ name: null, carry: packCapacity(s), player: true, tripMult: vehicleTripMult(s, 'you') });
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
export const hirelingRules = (s: GameState, i: number, quiet = false): WorkerRules => {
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
export function overflow(s: GameState, item: ItemId, n: number): number {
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
export const tripFor = (s: GameState, rung: number): number => (outpostWorks(s, rung) ? tripTime(VALLEY_AREAS) * outpostWalk(s, rung) : tripTime(rung));

/** The same for a gathering round, which may go all the way home past an outpost (walksHome). */
export const roundTrip = (s: GameState, j: Extract<Job, { kind: 'gather' }>): number => (j.home ? tripTime(nodeById(j.node).rung) : tripFor(s, nodeById(j.node).rung));

/** One of your rounds at a spot: seconds and items. `home`: all the way home, not to the outpost. No shortcuts. */
function gatherRound(s: GameState, n: NodeDef, home: boolean): { t: number; items: number; swings: number } {
  const swing = stepDurationFor(s, { kind: 'gather', node: n.id, phase: 'gather', t: 0 }, true);
  const per = gatherYield(s, n) * floorMult(gatherTime(s, n)) * (n.perSwing ?? 1);
  const leg = stepDurationFor(s, { kind: 'gather', node: n.id, phase: 'out', t: 0, home }, true, vehicleTripMult(s, 'you'));
  const swings = Math.max(1, Math.ceil(packCapacity(s) / per - 1e-9));
  return { t: swings * swing + 2 * leg, items: swings * per, swings };
}

/**
 * Past an outpost with your pack (you only, 2026-12-16): carry it home yourself when the crew already has enough waiting
 * to keep it busy until you could be back with another. The crew never stands idle, and what it couldn't keep up with
 * comes home with you. Not when the Storehouse has no room for the pack, or when you're changing jobs.
 */
function walksHome(s: GameState, n: NodeDef, j: Extract<Job, { kind: 'gather' }>): boolean {
  if (!outpostWorks(s, n.rung) || packCount(s) < 1 || (j.then !== undefined && !active(s.order))) return false;
  if (have(s, n.item) + (s.pack[n.item] ?? 0) > (itemCap(s, n.item) ?? Infinity) + 1e-9) return false;
  return crewBusyFor(s, n.rung) >= gatherRound(s, n, true).t;
}

export function deposit(s: GameState, w: Worker, rules: WorkerRules, area?: number): void {
  if (area !== undefined && outpostWorks(s, area)) {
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
      if (job.phase !== 'gather') return roundTrip(s, job) / 2;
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

export function startJob(next: Job | null): Job | null {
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
    const half = roundTrip(s, j) / 2;
    if (j.phase === 'out') w.job = { ...j, phase: 'back', t: Math.max(0, half * (j.short ? 0.5 : 1) - j.t), then: next, short: j.short };
    else if (j.phase === 'gather') w.job = { ...j, phase: 'back', t: 0, then: next, short: undefined };
    else j.then = next;
    return;
  }
  w.job = startJob(next);
}

/** Pick a job yourself: this also ends a Make for a board order (2026-12-14). */
export const setJob = (s: GameState, next: Job | null): void => { if (!s.order?.wait) s.order = undefined; setWorkerJob(s, next); }; // one waiting for a crop goes on waiting

/** Head home now with a partly full pack, then go back out to the same node. */
export function headHome(s: GameState): void {
  const j = s.job;
  if (!j || j.kind !== 'gather' || j.phase === 'back') return;
  const half = roundTrip(s, j) / 2;
  s.job = { ...j, phase: 'back', t: j.phase === 'out' ? Math.max(0, half * (j.short ? 0.5 : 1) - j.t) : 0, short: j.phase === 'out' ? j.short : undefined };
}

function stop(s: GameState, w: Worker, rules: WorkerRules, why: string): void {
  if (!rules.quiet) log(s, rules.name ? `${rules.name}: ${why}` : why);
  w.job = null;
}

/** Run one worker for dt seconds of their own time. Returns the time left over if their job stopped early. */
export function runWorker(s: GameState, w: Worker, rules: WorkerRules, dt: number): number {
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
        const goal = j.make ? (rules.player ? s.order : s.hirelings.find((h) => h.id === rules.id)?.make) : undefined;
        const pick = j.make ? goal && makeTask(s, goal, rules.id) : pickFarmTask(s, rules.id, !!rules.quiet);
        if (!pick && !rules.player && !rules.quiet) { dt = 0; break; } // a farmhand waits (farmWaits)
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
        // Whole crops only (nextPick): a plot keeps the fraction of a crop it owes and pays it with a later pick, so the
        // Storehouse never holds 0.99 of a flax that shows as 1.
        const { got, frac } = nextPick(s, bed);
        bed.frac = frac;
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
        const want = bed.lent && !bed.lent.done ? null : bed.owner !== undefined ? plotCrop(s, bed.owner) : bed.next ?? null;
        delete bed.next;
        if (bed.lent?.done) delete bed.lent;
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
      if (next === 'short' && j.keep && !s.order?.wait) {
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
      const why = cookLock(s, d) ?? cookShort(s, d, !rules.player);
      if (why) { stop(s, w, rules, `Stopped cooking: ${why}.`); break; }
      // Below half, the fire is filled before the next cook, one piece of fuel at a time.
      if (j.t === 0 && !j.fuelling && needsFuel(s) && fuelSource(s, !rules.player)) j.fuelling = true;
      const need = stepDuration(s, j) - j.t;
      if (dt < need) { j.t += dt; dt = 0; break; }
      dt -= need;
      j.t = 0;
      if (j.fuelling) {
        addFuel(s, !rules.player);
        const next = fuelSource(s, !rules.player);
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
      if (!rules.player && checkResting(s, w, rules.name, rules.make ? 1e-6 : 1)) { dt = 0; break; }
      if (!rules.player) { const cl = crewLock(s, n); if (cl) { stop(s, w, rules, `Stopped: ${cl}.`); break; } }
      if (j.phase === 'gather') {
        const lock = nodeLock(s, n);
        if (lock) { stop(s, w, rules, `Stopped: ${lock}.`); break; }
      }
      if (rules.player && j.phase === 'back' && j.t === 0 && j.home === undefined) j.home = walksHome(s, n, j) || undefined;
      // Recall: your pack goes home and you walk straight back out. Past the valley only, where the pack isn't left at an outpost.
      if (rules.player && j.phase === 'back' && j.t === 0 && n.rung > VALLEY_AREAS && packCount(w) >= 1 && (j.home || !outpostWorks(s, n.rung)) && cast(s, 'recall')) {
        deposit(s, w, rules);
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
        j.home = undefined;
      } else if (j.phase === 'gather') {
        // Hirelings don't use your levels, so no yield bonus (Hirelings: what they do).
        const extra = floorMult(gatherRaw(s, n, j)); // past the 2 s floor, speed becomes yield
        const got = (rules.player ? gatherYield(s, n) : 1 + buffEffect(s, 'harvest') * perk(s, 'herb')) * extra * (n.perSwing ?? 1);
        // Drop as you go (you only): no hauling, so no trips home, just XP. A full pack waiting for room drops the rest too.
        if (!(rules.player && ((s.dropMode && !active(s.order)) || (j.dropping && packCount(w) >= rules.carry)))) w.pack[n.item] = (w.pack[n.item] ?? 0) + got;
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
        workXp(s, rules, n.skill, nodeXp(s, n) * extra);
        if (rules.player) addStrength(s, 0.1 * nodeXp(s, n) * extra); // Strength: 10% of every gathering action's XP
        // Some room at home, but less than a full pack: once the pack holds all of it, take it home and fill the
        // Storehouse rather than carry more than fits.
        const room = rules.player ? (itemCap(s, n.item) ?? Infinity) - have(s, n.item) + manaWants(s) : Infinity;
        const altarTakes = !!altarReady(s) && rawRung(n.item) >= 1 && rawRung(n.item) <= magicTier(s);
        const mine = w.pack[n.item] ?? 0;
        if (rules.player && !altarTakes && !j.dropping && room > 1e-9 && mine >= room - 1e-9 && packCount(w) < rules.carry) {
          j.phase = 'back'; j.short = undefined;
        } else if (!rules.player && !altarTakes && !outpostWorks(s, n.rung) && (rules.make ? mine >= crewRoom(s, n.item, rules.id) - 1e-9 : mine + got > crewRoom(s, n.item, rules.id) + 1e-9)) {
          // A hireling goes home before another swing would be more than the Storehouse can take (2026-12-16; they filled
          // the pack and threw the rest away). At an outpost the rest waits there.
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
        deposit(s, w, rules, j.home ? undefined : n.rung);
        if (rules.player) addAgility(s, AGILITY_ACTIONS_PER_TRIP * xpPerAction(n.rung));
        if (j.then !== undefined) w.job = startJob(j.then);
        else { j.phase = 'out'; j.short = undefined; }
      }
    } else {
      const r = recipeById(j.recipe);
      const why = recipeLock(s, r) ?? recipeShort(s, r, !rules.player);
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
      const afford = Math.min(...(Object.entries(inputsOf(s, r)) as [ItemId, number][]).map(([k, v]) => (v > 0 ? spareOf(s, k, !rules.player) / v : Infinity)));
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
      workXp(s, rules, r.skill, recipeXp(s, r) * batch * (1 + twice) * (r.skill === 'smithing' ? diarySmithXp(s) * oldSmithsMult(s) * (r.station === 'anvil' ? FORGE_XP : 1) : 1));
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
 * Dropping as you go there are no trips and nothing kept. Where an outpost's crew can't keep up, you walk some packs home.
 */
export function gatherRate(s: GameState, n: NodeDef): { items: number; xp: number } {
  const swing = stepDurationFor(s, { kind: 'gather', node: n.id, phase: 'gather', t: 0 }, true);
  const extra = floorMult(gatherTime(s, n));
  if (s.dropMode) return { items: 0, xp: (nodeXp(s, n) * extra * 3600) / swing };
  const near = gatherRound(s, n, false);
  let rounds = 3600 / near.t;
  const o = outpostWorks(s, n.rung) ? outpostDef(n.rung) : undefined;
  if (o && rounds * near.items > haulRate(s, o)) { // the crew's share goes by the outpost, you walk the rest home
    const left = haulRate(s, o) / near.items;
    rounds = left + (3600 - left * near.t) / gatherRound(s, n, true).t;
  }
  return { items: rounds * near.items, xp: rounds * near.swings * nodeXp(s, n) * extra };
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
  if (findCrop(item)) return 'farming';
  if (findDish(item)) return 'cooking';
  return recipesFor(item)[0]?.skill ?? nodeOf(item)?.skill ?? 'odd jobs';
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
/** Room at home for what a hireling is gathering, less what the others in the crew are carrying of it. */
const crewRoom = (s: GameState, k: ItemId, id?: number): number =>
  (itemCap(s, k) ?? Infinity) - have(s, k) + manaWants(s) - s.hirelings.reduce((n, h) => n + (h.id === id ? 0 : h.pack[k] ?? 0), 0);

/** A hireling on Tend the farm with nothing to pick or plant: they wait for the next crop and keep the job (2026-12-16; it ended). */
const farmWaits = (s: GameState, h: GameState['hirelings'][number]): boolean => {
  if (active(h.make) || h.job?.kind !== 'farm') return false;
  h.job.resting = !(h.job.task && h.job.bed !== undefined && farmTaskValid(s, h.job.bed, h.job.task)) && !pickFarmTask(s, h.id, true) || undefined;
  return !!h.job.resting;
};

/** A gathering hireling about to walk out to a full pool rests at home instead (with a hint the first time). */
function checkResting(s: GameState, w: Worker, name: string | null, room = 1): boolean {
  const j = w.job;
  if (!j || j.kind !== 'gather') return false;
  if (j.phase !== 'out' || j.t !== 0) { j.resting = undefined; return false; }
  const n = nodeById(j.node);
  const cap = itemCap(s, n.item);
  if (cap !== null && have(s, n.item) >= cap - room && !manaWants(s)) { // with room in the mana bar, they gather for that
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
  freePlots(s);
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
    if (h.make?.wait && !h.unpaid) wakeCrew(s, h);
    const make = active(h.make); // one waiting for a crop leaves them to their own job
    if (h.unpaid || (!h.job && !make)) { // anonymous stats: crew time by state
      if (h.unpaid) s.stats.crewUnpaidS = (s.stats.crewUnpaidS ?? 0) + dt; else s.stats.crewIdleS = (s.stats.crewIdleS ?? 0) + dt;
      continue;
    }
    const fedMult = h.fedBonus ? FED_LEADERSHIP_MULT : 1;
    // A Make handed to them (2026-12-14) comes before their own job; with no step yet they're between steps.
    const busy = make ? h.step ?? null : h.job!.kind === 'chain' ? h.step ?? null : h.job;
    const rungJob = busy ?? h.job ?? h.step ?? null;
    if (!make && (checkResting(s, h, h.name) || farmWaits(s, h))) { // a Make comes first, even beside a full store
      s.stats.crewRestS = (s.stats.crewRestS ?? 0) + dt;
      countCrew(s, crewJobKey(h), 0, dt);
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
    const key = crewJobKey(h), lostBefore = s.lostToCap;
    let waited = 0; // seconds of dt with nothing to do
    if (make) runCrewGoal(s, h, dt * hirelingRateFor(s, h) * racks);
    else if (!h.job) continue;
    else if (h.job.kind === 'chain') {
      const own = dt * hirelingRateFor(s, h) * racks * (isTrade(h.job.chain) ? TRADE_SPEED : 1); // a make job: no penalty
      waited = own > 0 ? (dt * runChain(s, h, own)) / own : 0;
    }
    else runWorker(s, h, hirelingRules(s, s.hirelings.indexOf(h)), dt * hirelingRateFor(s, h) * racks * (h.job.kind === 'gather' ? hirelingAreaMult(s, nodeById(h.job.node).rung) : 1));
    countCrew(s, key, dt - waited, waited, s.lostToCap - lostBefore);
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
