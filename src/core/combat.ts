// Combat (design doc: Combat). Melee only, fought as a job: walk out with food, fight until the food runs out or the
// pack is full of loot, walk home and deposit. Numbers are tuned in sim/sim8_combat.py. No DOM.
import { findCrop, findDish, findMetal, nodeOf } from './lookup';
import { ARMOUR_SHORT_STEP, BOSS, CREW_BOSS_FROM, ENEMIES, EnemyDef, SIGNATURE_DROP, YARD_DROP_STEP, YARD_REST_STEP, ITEMS, ItemId, METALS, MetalDef,  DISHES, GEAR_PIECES, gearItem, projectRef, PROJECTS } from './data';
import { healFor, healGrilled, levelFromXp } from './formulas';
import { GameState, Job } from './state';
import { riteEffect, spareOf, addXp, buffEffect, deposit, tripFor, enchantBonus, have, hint, level, log, packCapacity, packCount, rand01, ringEffect, setWorkerJob, addAgility, vehicleTripMult, addCrowns } from './engine';
import { AGILITY_ACTIONS_PER_TRIP } from './data';
import { areaTripMult, checkHunt, eventOn, researchAmount, secretChance, secretFound, tally } from './journal';
import { areaPlace, areaTo } from './explore';
import { hallCores } from './halls';
import { bathHeal, campHeal, pavedMult } from './outposts';
/** The Bathhouse's extra: from level 3, fighting on the Ashen Steps, you're whole again after every trip. */
import { xpPerAction } from './formulas';
import { cast } from './spells';
import { challengeOn } from './challenges';
import { noteMilestone } from './runlog';

export type GearSlot = (typeof GEAR_PIECES)[number]['slot'];
export type Style = 'accurate' | 'aggressive' | 'defensive' | 'controlled';
export const STYLES: { id: Style; name: string; trains: string }[] = [
  { id: 'accurate', name: 'Accurate', trains: 'Attack' },
  { id: 'aggressive', name: 'Aggressive', trains: 'Strength' },
  { id: 'defensive', name: 'Defensive', trains: 'Defence' },
  { id: 'controlled', name: 'Controlled', trains: 'all three' },
];

/** Both sides swing every 2.4 s; a new enemy turns up 3 s after a kill. */
export const SWING = 2.4;
export const RESPAWN = 3;
/** XP per point of damage dealt: 0.46 × 1.25^(area − 1). */
export const xpPerDamage = (area: number): number => 0.46 * 1.25 ** (area - 1);
/** Metal power from Tiers: 1.15^(rung − 1). */
export const power = (rung: number): number => 1.15 ** (rung - 1);
/** Armour shares of a full set. */
export const ARMOUR_SHARE: Record<Exclude<GearSlot, 'Weapon'>, number> = { Body: 0.5, Shield: 0.3, Helm: 0.2 };
/** Gem drops in combat: sapphires from area 3, with a pity counter. */
/** Goblin mail: the stash is 2% of the crowns you've earned this run. */
export const GOBLIN_MAIL_SHARE = 0.02;
/** Goblin mail (a secret). The first letter is always Grumlik's; you keep every one you find, to read in the Journal. */
export const FIRST_GOBLIN_LETTER = 'DEER GRUMLIK. TREZZURE UNDER BIG ROK BY RIVVER. DO NOT TELL ANYWUN. ESPESHULLY NOT HUMANS.';
export const GOBLIN_LETTERS = [
  'GRUMLIK. I MOOVD THE TREZZURE. IT IS NOW UNDER A DIFFRUNT ROK.',
  'MUM, I AM FINE. HID SHINYS IN THE HOLLO TREE. PLEES SEND SOX.',
  'TO WHOEVER FINDS THIS: IT IS NOT A TRAP. (IT IS A BIT OF A TRAP.)',
  'NOTE TO SELF: TREZZURE IS WHERE THE SMELLY BUSH IS. NOT THE OTHER SMELLY BUSH.',
  'SKABBLE SAYS NO MORE HIDING SHINYS IN BOOTS. BOOTS ARE FOR FEET. SHINYS GO UNDER THE BOAT.',
  'GRUMLIK, YOU OWE ME 3 SHINYS. I HAVE TAKEN THEM FROM UNDER YOUR ROK. YOUR FREND, NOT GRUMLIK.',
];

/** Chance a kill drops crowns (the area's number of them). */
export const CROWN_CHANCE = 0.25;
export const COMBAT_GEM = { minArea: 3, chance: 1 / 200, pity: 400 };

/** In-world hints the first time each signature drop turns up: where it might be useful, not how. */
const FIRST_FIND: Partial<Record<ItemId, string>> = {
  bones: 'The rat leaves some bones. Farmers grind these into bonemeal.',
  boarHide: 'You skin the boar. Crafters tan hides into leather.',
  wolfFang: 'You pull a fang from the wolf. Herbalists put these in Haste potions.',
  goblinEar: "You take the goblin's ear. Brewers have a use for these.",
  lurkerScale: 'You take a pale scale from the lurker. Enchanters pay attention to these.',
  bearPelt: 'You skin the bear. A pelt that thick would keep a tent warm.',
  magmaCrystal: 'A crystal glows in the cooling rock. Set in a furnace, it would burn very hot.',
  trollFat: 'You cut away a slab of troll fat. Cooks swear nothing sticks or burns in a pan greased with it.',
  guardianCore: 'A warm core of orichalcum sits in the guardian\'s chest. The old smiths built these, and their great forge needs them to burn again.',
};

/** HP back per second while you're not fighting: 1 every 6 s, twice as fast with the Training Yard's cots. */
export const REST_HP_PER_S = 1 / 6;
export const restRate = (s: GameState): number => REST_HP_PER_S * (s.projects.includes('yard') ? 2 : 1) * (1 + YARD_REST_STEP * (s.yardLevel ?? 0));
/** Combat opens with your first weapon (the barebones start), or the Training Yard. */
export const canFight = (s: GameState): boolean =>
  s.projects.includes('yard') || !!s.equip.Weapon || METALS.some((m) => s.made.includes(`${m.id}Weapon` as ItemId) || (s.bank[`${m.id}Weapon` as ItemId] ?? 0) >= 1);

export const enemyByArea = (area: number): EnemyDef => ENEMIES.find((e) => e.area === area)!;
/**
 * Attack and Defence to reach before an area's boss (2026-12-12): 5 under its monsters' level, what the sim trains to
 * before each quest boss, with that age's own gear and plenty of food. Advice only: nothing stops you trying sooner.
 */
export const bossReadyLevel = (area: number): number => Math.max(1, enemyByArea(area).level - 5);
/** The area's boss: the same beast, much bigger. */
export const bossOf = (area: number): EnemyDef => {
  const e = enemyByArea(area);
  return { ...e, name: e.boss, hp: e.hp * BOSS.hp, maxHit: Math.ceil(e.maxHit * BOSS.hit), accuracy: e.accuracy * BOSS.accuracy, defence: e.defence + BOSS.defence };
};
/** Who you're facing on this fight job right now. */
export const foeOf = (j: { area: number; boss?: boolean }): EnemyDef => (j.boss ? bossOf(j.area) : enemyByArea(j.area));
const metal = (id: MetalDef['id']) => findMetal(id)!;

// ---------- Strength (an attribute: 10% of gathering XP, plus combat XP) ----------

export const strengthLevel = (s: GameState): number => Math.min(99, levelFromXp(s.strength));

export function addStrength(s: GameState, xp: number): void {
  const before = strengthLevel(s);
  s.strength += xp;
  const after = strengthLevel(s);
  if (after > before) log(s, `Strength level ${after}!`);
}

// ---------- Stats ----------

export const combatLevel = (s: GameState): number => Math.floor((level(s, 'attack') + strengthLevel(s) + level(s, 'defence')) / 3);
export const maxHp = (s: GameState): number => 10 + Math.floor(0.9 * (combatLevel(s) - 1));

export const weaponPower = (s: GameState): number => (s.equip.Weapon ? power(metal(s.equip.Weapon).rung) * (1 + enchantBonus(s, 'weapon')) : 0);
export function armour(s: GameState): number {
  let a = 0;
  for (const [slot, share] of Object.entries(ARMOUR_SHARE) as [Exclude<GearSlot, 'Weapon'>, number][]) {
    const m = s.equip[slot];
    if (m) a += share * power(metal(m).rung);
  }
  return a * (1 + enchantBonus(s, 'armour'));
}
export const accuracy = (s: GameState): number => (level(s, 'attack') + 8) * weaponPower(s) * (1 + buffEffect(s, 'fury') + researchAmount(s, 'accuracy'));
export const defenceRating = (s: GameState): number => (level(s, 'defence') + 8) * (1 + 0.25 * armour(s));
export const maxHit = (s: GameState): number => Math.floor(1 + ((strengthLevel(s) + 8) * weaponPower(s) / 4) * (1 + ringEffect(s, 'melee damage') + buffEffect(s, 'fury')));
export const enemyDefence = (e: EnemyDef): number => (e.defence + 8) * (1 + 0.25 * power(e.area));
export const hitChance = (s: GameState, e: EnemyDef): number => {
  const a = accuracy(s);
  return a / (a + enemyDefence(e));
};
/**
 * The metal whose armour an area expects (design doc: Combat, Armour for the area): the best one its tier allows, except
 * that Emberfall (area 9) expects adamantine, like area 8 (2026-12-14). Orichalcum armour from scrap is about 14 bars of
 * 1,200 scrap each, and Emberfall's boss comes before the Last Seam's cheaper ore, so only area 10 asks for it.
 */
export const areaMetal = (area: number): MetalDef => [...METALS].reverse().find((m) => m.rung <= (area === 9 ? 8 : area))!;
const metalStep = (m: MetalDef['id'] | undefined): number => Math.max(0, METALS.findIndex((x) => x.id === m)); // an empty slot counts as bronze, so first fights with rats stay easy
/** How many metals short of the area's your armour is, by each piece's share: 0 in the full set or better, 1 in a full set one metal behind. */
export const armourShort = (s: GameState, area: number): number => {
  const want = metalStep(areaMetal(area).id);
  return (Object.entries(ARMOUR_SHARE) as [Exclude<GearSlot, 'Weapon'>, number][])
    .reduce((a, [slot, share]) => a + share * Math.max(0, want - metalStep(s.equip[slot])), 0);
};
/** Their chance to hit you, or what it would be in the area's full armour. */
export const theirHitChance = (s: GameState, e: EnemyDef): number => {
  const a = e.accuracy * (1 + ARMOUR_SHORT_STEP * armourShort(s, e.area));
  return a / (a + defenceRating(s));
};
export const theirHitChanceInSet = (s: GameState, e: EnemyDef): number => {
  const m = areaMetal(e.area).id;
  return theirHitChance({ ...s, equip: { ...s.equip, Body: m, Shield: m, Helm: m } }, e);
};

// ---------- Equipment ----------

/** Wielding needs Attack at the metal's level; armour needs Defence. */
export function equipLock(s: GameState, slot: GearSlot, m: MetalDef['id']): string | null {
  const def = metal(m);
  const skill = slot === 'Weapon' ? 'attack' : 'defence';
  if (level(s, skill) < def.level) return `Needs ${skill === 'attack' ? 'Attack' : 'Defence'} ${def.level}`;
  if (s.equip[slot] !== m && have(s, gearItem(m, slot)) < 1) return 'You have none';
  return null;
}

/**
 * Gear goes on by itself (design doc: Combat, Gear needs levels): in each slot you wear the best metal you own and
 * have the level for. Forge iron armour before Defence 10 and it waits in the Storehouse, then goes on at Defence 10.
 */
export function autoEquip(s: GameState): void {
  for (const { slot } of GEAR_PIECES) {
    const skill = slot === 'Weapon' ? 'attack' : 'defence';
    const best = [...METALS].reverse().find((m) => (s.equip[slot] === m.id || spareOf(s, gearItem(m.id, slot)) >= 1) && level(s, skill) >= m.level);
    if (!best || best.id === s.equip[slot]) continue;
    if (equip(s, slot, best.id) === null) {
      const name = ITEMS[gearItem(best.id, slot)].name.toLowerCase();
      log(s, slot === 'Weapon' ? `You take up your ${name}.` : `You put on your ${name}.`);
    }
  }
  // Armour waiting for Defence while your style doesn't train it: say once which styles do.
  if (s.tips.includes('defence') || s.style === 'defensive' || s.style === 'controlled') return;
  for (const { slot } of GEAR_PIECES) {
    if (slot === 'Weapon') continue;
    const waiting = [...METALS].reverse().find((m) => have(s, gearItem(m.id, slot)) >= 1 && level(s, 'defence') < m.level && m.level > (findMetal(s.equip[slot])?.level ?? 0));
    if (!waiting) continue;
    s.tips.push('defence');
    hint(s, `Your ${ITEMS[gearItem(waiting.id, slot)].name.toLowerCase()} waits in the Storehouse until Defence ${waiting.level}. The Defensive and Controlled styles train Defence.`);
    return;
  }
}

/** Wear a piece (it leaves the Storehouse) or take it off (null). */
export function equip(s: GameState, slot: GearSlot, m: MetalDef['id'] | null): string | null {
  if (m && s.equip[slot] === m) return null;
  if (m) {
    const lock = equipLock(s, slot, m);
    if (lock) return lock;
  }
  if (s.job?.kind === 'fight' && s.job.phase !== 'back' && slot === 'Weapon' && !m) return 'Not in the middle of a fight';
  const old = s.equip[slot];
  if (old) s.bank[gearItem(old, slot)] = have(s, gearItem(old, slot)) + 1;
  if (m) {
    s.bank[gearItem(m, slot)] = have(s, gearItem(m, slot)) - 1;
    s.equip[slot] = m;
  } else delete s.equip[slot];
  return null;
}

// ---------- Food and loot ----------

const fishRung = (fish: ItemId) => nodeOf(fish)!.rung;
const cropRung = (crop: ItemId) => findCrop(crop)!.rung;
/** Wild berries: foraged, eaten raw, a third of a Shrimp Hash (design doc: Combat, Early food). */
export const BERRY_HEAL = 2;
/** HP one piece of food restores: a dish by its fish and crop, or berries. */
export const dishHeal = (dish: ItemId): number => {
  if (dish === 'berries') return BERRY_HEAL;
  const d = findDish(dish)!;
  return d.crop ? healFor(fishRung(d.fish), cropRung(d.crop)) : healGrilled(fishRung(d.fish));
};
/** Everything you can eat on a fight, best first: dishes, then berries. */
export const foods = (): readonly ItemId[] => (foodList ??= [...DISHES.map((d) => d.id), 'berries' as ItemId].sort((a, b) => dishHeal(b) - dishHeal(a)));
let foodList: ItemId[] | undefined; // the same every time, so sorted once
export const foodIn = (bag: Partial<Record<ItemId, number>>): number => foods().reduce((a, f) => a + Math.floor(bag[f] ?? 0), 0);

/** Before each trip: bring up to half your pack in your best dishes. */
function packFood(s: GameState): void {
  let room = Math.floor(packCapacity(s) / 2) - foodIn(s.pack);
  for (const f of foods()) {
    if (room <= 0) break;
    const take = Math.min(room, Math.floor(spareOf(s, f)));
    if (take <= 0) continue;
    s.bank[f] = have(s, f) - take;
    s.pack[f] = (s.pack[f] ?? 0) + take;
    room -= take;
  }
}

/** Raw items of the area's tier: ore, logs, fish and crops. */
/**
 * What a kill drops besides its signature drop: one of a short list that suits the creature (2026-12-01; it used to be
 * anything gathered in the area, so rats dropped clay and logs). Only items the game already has.
 */
// Herbs (2026-12-01): from the Saltreach on, enemies also drop the herb that suits their level, for Herblore.
export const ENEMY_LOOT: Record<number, ItemId[]> = {
  1: ['berries', 'potato', 'flax'], // quarry rats raid the stores
  2: ['potato', 'wheat', 'berries', 'bones'], // hill boars root up the fields
  3: ['bones', 'salmon'], // pit wolves
  4: ['goldOre', 'titaniumOre', 'tomato', 'cord', 'bones', 'emberthyme'], // dune goblins hoard what they find
  5: ['tuna', 'shrimp', 'bones', 'emberthyme'], // reef lurkers
  6: ['lakeChar', 'cloudberries', 'bones', 'starfennel'], // fell bears forage the slopes
  7: ['coal', 'adamantineOre', 'starfennel'], // magma elementals: starfennel grows wild on the Steps
  8: ['ironwood', 'bones', 'dragonroot'], // moss trolls
  9: ['orichalcumOre', 'coal', 'dragonroot'], // ruin guardians, overgrown with dragonroot
  10: ['seamOre', 'coal', 'dragonroot'], // seam crawlers
};
export const areaLoot = (area: number): ItemId[] => ENEMY_LOOT[area] ?? [];

// ---------- Areas and the fight job ----------

export function fightLock(s: GameState, area: number): string | null {
  if (challengeOn(s, 'peaceful')) return 'No fighting on a Quiet Life run';
  const e = enemyByArea(area);
  // Early combat: once you've forged a weapon, the quarry and the hills (areas 1 and 2) are open. The Training Yard opens the rest.
  if (!s.projects.includes('yard') && area > 2) return 'Needs the training yard';
  if (!s.projects.includes('yard') && !canFight(s)) return 'Forge a weapon first';
  if (!s.discovered.includes(`enemy:${area}`)) return `Not found yet: explore ${areaTo(area)}`;
  if (e.project && !s.projects.includes(e.project)) return `Needs ${projectRef(PROJECTS.find((p) => p.id === e.project)!)}`;
  if (!s.equip.Weapon) return 'Wield a weapon first';
  return null;
}

export const fightJob = (area: number): Job => ({ kind: 'fight', area, phase: 'out', t: 0 });

type FightJob = Extract<Job, { kind: 'fight' }>;

/** One way to an area on foot, for fights and exploring: the same trips as gathering, with the Handcart, the Wayfarer's Ring and the paved roads to outposts. */
export function walkLeg(s: GameState, area: number): number {
  const cart = vehicleTripMult(s, 'you');
  return (tripFor(s, area) / 2) * cart * (1 - ringEffect(s, 'trip time')) * pavedMult(s) * areaTripMult(s, area) * (1 - riteEffect(s, 'road'));
}
const legTime = (s: GameState, j: FightJob): number => walkLeg(s, j.area);

/** Seconds the current fight step takes (for progress bars). */
export function fightStep(s: GameState, j: FightJob): number {
  if (j.phase === 'fight') return j.wait ? RESPAWN : SWING;
  if (j.phase === 'rest') return j.t + Math.max(0, maxHp(s) - s.hp) / restRate(s);
  return legTime(s, j);
}

function giveXp(s: GameState, dmg: number, area: number): void {
  const x = dmg * xpPerDamage(area);
  switch (s.style) {
    case 'accurate': addXp(s, 'attack', x); addStrength(s, 0.1 * x); break;
    case 'aggressive': addStrength(s, x); break;
    case 'defensive': addXp(s, 'defence', x); addStrength(s, 0.1 * x); break;
    case 'controlled': addXp(s, 'attack', x / 3); addXp(s, 'defence', x / 3); addStrength(s, x / 3); break;
  }
}

function eat(s: GameState, area: number): boolean {
  for (const f of foods()) {
    if ((s.pack[f] ?? 0) >= 1) {
      s.pack[f] = (s.pack[f] ?? 0) - 1;
      if ((s.pack[f] ?? 0) <= 1e-9) delete s.pack[f];
      s.hp = Math.min(maxHp(s), s.hp + dishHeal(f) * (1 + campHeal(s, area))); // cooked at the camp
      s.stats.eaten = (s.stats.eaten ?? 0) + 1;
      return true;
    }
  }
  return false;
}

function goHome(j: FightJob, s?: GameState): void {
  if (j.boss && s) s.bossPity[j.area] = BOSS.pityKills - BOSS.backAfter; // left it unbeaten: it's back within 100 kills
  j.boss = undefined;
  j.phase = 'back';
  j.t = 0;
  j.foe = undefined;
  j.wait = undefined;
}

const combatGem = (area: number): ItemId => (area >= 7 ? 'diamond' : area >= 5 ? 'ruby' : area === 4 ? 'emerald' : 'sapphire');

function killBoss(s: GameState, j: FightJob, e: EnemyDef): void {
  const base = enemyByArea(j.area);
  s.bosses[j.area] = (s.bosses[j.area] ?? 0) + 1;
  tally(s, `boss:${j.area}`);
  s.bank[base.drop] = have(s, base.drop) + BOSS.drops;
  tally(s, base.drop, BOSS.drops);
  if (!s.found.includes(base.drop)) {
    s.found.push(base.drop);
    hint(s, FIRST_FIND[base.drop] ?? `${e.name} dropped something new.`);
  }
  addCrowns(s, BOSS.crowns * j.area);
  if (j.area >= COMBAT_GEM.minArea) { const g = combatGem(j.area); s.bank[g] = have(s, g) + 1; }
  log(s, s.bosses[j.area] === 1 ? `You beat ${e.name}!` : `You beat ${e.name} again.`);
  // Outside the valley, the crew wouldn't work here until now (data.ts CREW_BOSS_FROM).
  if (s.bosses[j.area] === 1 && j.area >= CREW_BOSS_FROM && s.hirelings.length) log(s, `Your hirelings will work ${areaPlace(j.area)} now.`);
  checkHunt(s, j.area);
  j.boss = undefined;
  j.foe = undefined;
  j.wait = RESPAWN;
}

function kill(s: GameState, j: FightJob, e: EnemyDef): void {
  if (j.boss) { killBoss(s, j, e); return; }
  s.stats.kills = (s.stats.kills ?? 0) + 1;
  s.bossPity[j.area] = (s.bossPity[j.area] ?? 0) + 1;
  tally(s, `kill:${j.area}`);
  checkHunt(s, j.area);
  if (eventOn(s, 'storm')) tally(s, `storm:${j.area}`); // diaries: a fight won in a storm
  // A secret: one dune goblin in 3,000 is carrying goblin mail (1 in 300 once you know to check their pockets).
  // The letter points at a stash worth 2% of the crowns you've earned this run: a decent chunk, never silly.
  if (j.area === 4 && rand01(s) < secretChance(s, 'goblinMail')) {
    const first = !s.secrets.includes('goblinMail');
    secretFound(s, 'goblinMail');
    const found = Math.max(25, Math.round(GOBLIN_MAIL_SHARE * s.stats.crownsEarned));
    addCrowns(s, found);
    const i = first ? 0 : 1 + Math.floor(rand01(s) * GOBLIN_LETTERS.length); // 0 is Grumlik's first letter
    tally(s, `goblinLetter:${i}`);
    hint(s, first
      ? `The goblin was carrying a letter: "${FIRST_GOBLIN_LETTER}" You tell no one, and find ${found} crowns under the big rock.`
      : `More goblin mail: "${GOBLIN_LETTERS[i - 1]}" It leads to ${found} crowns.`);
  }
  const loot = areaLoot(j.area);
  const item = loot[Math.floor(rand01(s) * loot.length)];
  s.pack[item] = (s.pack[item] ?? 0) + 1;
  tally(s, `loot:${j.area}:${item}`); // the bestiary lists what each enemy has dropped
  // A few crowns, about a quarter of what commissions pay for the same time (1 in 4 kills drops the area's number).
  if (rand01(s) < CROWN_CHANCE) addCrowns(s, j.area);
  if (j.area >= COMBAT_GEM.minArea) {
    s.combatGemPity += 1;
    if (s.combatGemPity >= COMBAT_GEM.pity || rand01(s) < COMBAT_GEM.chance) {
      s.combatGemPity = 0;
      const gem = combatGem(j.area); // Combat: rubies from area 5, diamonds from area 7
      s.bank[gem] = have(s, gem) + 1;
      tally(s, `loot:${j.area}:${gem}`);
      log(s, `The ${e.name.toLowerCase()} dropped a ${ITEMS[gem].name.toLowerCase()}!`);
    }
  }
  // Signature drop: 1 kill in 8, guaranteed by the 16th. It goes straight to the Storehouse (uncapped, like gems).
  s.dropPity[j.area] = (s.dropPity[j.area] ?? 0) + 1;
  if (s.dropPity[j.area] >= SIGNATURE_DROP.pity || rand01(s) < SIGNATURE_DROP.chance * hallCores(s, j.area) * (1 + YARD_DROP_STEP * (s.yardLevel ?? 0))) { // Training yard levels
    s.dropPity[j.area] = 0;
    s.bank[e.drop] = have(s, e.drop) + 1;
    tally(s, e.drop); // the Last Seam diary counts heartstones (2026-12-15: it never could, so the Masterwork couldn't be built)
    if (!s.found.includes(e.drop)) {
      s.found.push(e.drop);
      hint(s, FIRST_FIND[e.drop] ?? `The ${e.name.toLowerCase()} dropped something new.`);
    }
  }
  j.foe = undefined;
  j.wait = RESPAWN;
}

/** Run the player's fight job for dt seconds. Returns leftover time if the job stopped. */
export function runFight(s: GameState, dt: number): number {
  let guard = 0;
  while (dt > 1e-9 && s.job?.kind === 'fight' && guard++ < 1_000_000) {
    const j = s.job;
    const e = foeOf(j);
    if (j.phase === 'out' && j.t === 0 && !j.packed) {
      const lock = fightLock(s, j.area);
      if (lock) { log(s, `Stopped fighting: ${lock}.`); s.job = null; break; }
      packFood(s);
      j.packed = true;
    }
    if (j.phase === 'rest') {
      const rate = restRate(s);
      const left = Math.max(0, maxHp(s) - s.hp) / rate;
      if (dt < left) { s.hp += dt * rate; j.t += dt; dt = 0; break; }
      dt -= left;
      s.hp = maxHp(s);
      j.phase = 'out';
      j.t = 0;
      continue;
    }
    const need = fightStep(s, j) - j.t;
    if (dt < need) { j.t += dt; dt = 0; break; }
    dt -= need;
    j.t = 0;
    if (j.phase === 'out') {
      j.phase = 'fight';
      // Bosses: now and then the area's boss is waiting when you arrive: 4% for every 10 places in your pack, so the
      // chance per hour doesn't fall as trips get longer, and for sure after 300 kills there (or if you left it unbeaten).
      const chance = 1 - (1 - BOSS.chance) ** (packCapacity(s) / BOSS.perPack);
      if ((s.bossPity[j.area] ?? 0) >= BOSS.pityKills || rand01(s) < chance) {
        s.bossPity[j.area] = 0;
        j.boss = true;
        s.stats.bossesMet = (s.stats.bossesMet ?? 0) + 1;
        const base = enemyByArea(j.area);
        hint(s, base.bossArrives ?? `${bossOf(j.area).name} is waiting for you, twice the size of the others.`);
      }
      continue;
    }
    if (j.phase === 'back') {
      if (j.ko) {
        // Knocked out: carried home, the loot in your pack is lost (food you hadn't eaten too).
        s.pack = {};
        j.ko = undefined;
      } else {
        deposit(s, s, { name: null, carry: packCapacity(s), player: true });
        addAgility(s, AGILITY_ACTIONS_PER_TRIP * xpPerAction(j.area));
        // The Bathhouse at the Ashen Steps outpost: a soak in the hot spring on the way back, from anywhere (2026-12-19).
        s.hp = Math.min(maxHp(s), s.hp + bathHeal(s) * maxHp(s));
      }
      if (j.then !== undefined) { const next = j.then; s.job = null; setWorkerJob(s, next); continue; }
      // Rest at home until you're whole again (slow without food; the Training Yard's cots halve it).
      j.phase = s.hp < maxHp(s) ? 'rest' : 'out';
      j.packed = false;
      if (j.phase === 'rest') hint(s, 'You rest up at home before heading out again.');
      continue;
    }
    // Fighting.
    if (j.wait) { j.wait = undefined; continue; }
    if (j.foe === undefined) j.foe = e.hp;
    if (j.eating) j.eating = false;
    else if (rand01(s) < hitChance(s, e)) {
      const dmg = Math.min(j.foe, 1 + Math.floor(rand01(s) * maxHit(s)));
      j.foe -= dmg;
      giveXp(s, dmg, j.area);
      if (j.foe <= 0) {
        kill(s, j, e);
        if (packCount(s) >= packCapacity(s)) { hint(s, 'Your pack is full of spoils. You head home.'); goHome(j, s); }
        continue;
      }
    }
    if (rand01(s) < theirHitChance(s, e)) s.hp -= 1 + Math.floor(rand01(s) * e.maxHit);
    if (s.hp <= 0 && cast(s, 'ward')) {
      s.hp = Math.ceil(maxHp(s) / 2);
      hint(s, "Ward stops the blow. You're still standing.");
    }
    if (s.hp <= 0) {
      s.hp = 0;
      s.stats.knockouts = (s.stats.knockouts ?? 0) + 1;
      log(s, `The ${e.name.toLowerCase()} knocked you out. You wake up at home; the spoils in your pack are gone.`);
      if (challengeOn(s, 'hardcore')) { // Hardcore ironman: one life
        hint(s, 'Hardcore Ironman is over: you were knocked out. The rest of the run plays as normal.');
        noteMilestone(s, 'Knocked out: Hardcore Ironman over');
        s.challenge = undefined;
      }
      goHome(j, s);
      j.ko = true;
      continue;
    }
    if (s.hp < maxHp(s) / 2) {
      if (eat(s, j.area)) j.eating = true;
      else { hint(s, "You've run out of food and head home."); goHome(j, s); }
    }
  }
  return dt;
}

/** Leaving a fight for another job: walk home first (the loot comes with you). */
export function leaveFight(s: GameState, next: Job | null): void {
  const j = s.job as FightJob;
  if (j.phase === 'back') { j.then = next; return; }
  if (j.phase === 'rest') { s.job = null; setWorkerJob(s, next); return; } // already home
  const walked = j.phase === 'out' ? j.t : legTime(s, j);
  j.phase = 'back';
  j.t = Math.max(0, legTime(s, j) - walked);
  j.foe = undefined;
  j.wait = undefined;
  if (j.boss) s.bossPity[j.area] = BOSS.pityKills - BOSS.backAfter; // back within 100 kills
  j.boss = undefined;
  j.then = next;
}

export const itemName = (id: ItemId) => ITEMS[id].name;
