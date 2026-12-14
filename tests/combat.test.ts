import { buildProject } from '../src/core/town';
import { describe, expect, it } from 'vitest';
import { have, packCapacity, recipeById, recipeLock, setJob, tick } from '../src/core/engine';
import { areaMetal, armourShort, combatLevel, defenceRating, equip, fightJob, hitChance, maxHit, maxHp, strengthLevel, theirHitChance, theirHitChanceInSet, xpPerDamage } from '../src/core/combat';
import { ENEMIES } from '../src/core/data';
import { xpForLevel } from '../src/core/formulas';
import { GameState, newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

/** A fighter at combat level L in a full set of one metal, with plenty of Shrimp Hash and a 40-slot Backpack. */
function fighter(L: number, metal: 'bronze' | 'iron' | 'steel' | 'titanium' = 'bronze'): GameState {
  const s = newGame(0);
  s.seed = 12345; // newGame rolls a random seed; fix it so rolls (drops, bosses) repeat run to run
  s.buildings = { furnace: true, anvil: true, sawpit: true, kitchen: true };
  s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
  s.xp.attack = s.xp.defence = xpForLevel(L);
  s.strength = xpForLevel(L);
  s.packId = 'backpack';
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm']) s.bank[`${metal}${slot}` as 'bronzeWeapon'] = 1;
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) expect(equip(s, slot, metal)).toBeNull();
  s.bank.shrimpHash = 1000;
  s.hp = maxHp(s);
  return s;
}

describe('Combat', () => {
  it('matches sim8_combat.py: stats at level 6 in Bronze against the quarry rat', () => {
    const s = fighter(6);
    const rat = ENEMIES[0];
    expect(combatLevel(s)).toBe(6);
    expect(maxHp(s)).toBe(14);
    expect(maxHit(s)).toBe(4); // floor(1 + (6 + 8) × 1 / 4)
    expect(hitChance(s, rat)).toBeCloseTo(14 / (14 + 14 * 1.25), 6); // 44%
    expect(theirHitChance(s, rat)).toBeCloseTo(5 / (5 + 14 * 1.25), 6); // 22%
    expect(xpPerDamage(1)).toBeCloseTo(0.46, 9);
    expect(xpPerDamage(4)).toBeCloseTo(0.46 * 1.25 ** 3, 9);
  });

  it('tougher monsters hit more often: accuracy is 5, then 2 + 2 × area (2026-12-14)', () => {
    for (const e of ENEMIES) expect(e.accuracy).toBe(e.area === 1 ? 5 : 2 + 2 * e.area);
    const s = fighter(30, 'titanium'); // the right armour or better for all four
    const chances = [1, 2, 3, 4].map((a) => theirHitChance(s, ENEMIES.find((e) => e.area === a)!));
    expect(chances).toEqual([...chances].sort((a, b) => a - b));
    expect(new Set(chances).size).toBe(4);
  });

  it('each area expects armour of its own metal: every metal behind adds twice the accuracy (2026-12-14)', () => {
    expect([1, 4, 7, 8, 9, 10].map((a) => areaMetal(a).id)).toEqual(['bronze', 'titanium', 'adamantine', 'adamantine', 'orichalcum', 'orichalcum']);
    const goblin = ENEMIES.find((e) => e.area === 4)!;
    const s = fighter(30, 'titanium');
    expect(armourShort(s, 4)).toBe(0);
    expect(theirHitChance(s, goblin)).toBeCloseTo(10 / (10 + defenceRating(s)), 6); // 16%
    s.equip.Shield = 'steel'; // 30% of the set, one metal behind
    expect(armourShort(s, 4)).toBeCloseTo(0.3, 9);
    expect(theirHitChance(s, goblin)).toBeCloseTo(16 / (16 + defenceRating(s)), 6);
    expect(theirHitChanceInSet(s, goblin)).toBeCloseTo(theirHitChance(fighter(30, 'titanium'), goblin), 6);
    const steel = fighter(30, 'steel');
    expect(theirHitChance(steel, goblin)).toBeCloseTo(30 / (30 + defenceRating(steel)), 6); // 37%
    const bare = fighter(6);
    bare.equip = { Weapon: 'bronze' };
    expect(armourShort(bare, 1)).toBe(0); // an empty slot counts as bronze: first fights with rats are unchanged
  });

  it('gear needs Attack or Defence at its metal level, and leaves the Storehouse while worn', () => {
    const s = fighter(5);
    s.bank.ironWeapon = 1;
    expect(equip(s, 'Weapon', 'iron')).toMatch(/Attack 10/);
    s.xp.attack = xpForLevel(10);
    expect(equip(s, 'Weapon', 'iron')).toBeNull();
    expect(have(s, 'ironWeapon')).toBe(0);
    expect(have(s, 'bronzeWeapon')).toBe(1);
  });

  it('an hour in area 1 at level 6 lands near the sim: kills, food and XP', () => {
    const s = fighter(6);
    setJob(s, fightJob(1));
    tick(s, 3600);
    const kills = s.stats.kills ?? 0;
    const eaten = s.stats.eaten ?? 0;
    // sim: 147 kills and 59 dishes an hour at 85% efficiency (here 100%, and you level up as you go)
    expect(kills).toBeGreaterThan(120);
    expect(kills).toBeLessThan(240);
    expect(eaten).toBeGreaterThan(25);
    expect(eaten).toBeLessThan(95);
    expect(s.xp.attack).toBeGreaterThan(xpForLevel(6));
    expect(s.xp.defence).toBe(xpForLevel(6)); // Accurate trains Attack, not Defence
    expect(s.crowns).toBeGreaterThan(0);
    expect((s.stats.knockouts ?? 0)).toBe(0);
  });

  it('styles route XP: Defensive trains Defence, Aggressive trains Strength', () => {
    const s = fighter(6);
    s.style = 'defensive';
    setJob(s, fightJob(1));
    tick(s, 600);
    expect(s.xp.defence).toBeGreaterThan(xpForLevel(6));
    expect(s.xp.attack).toBe(xpForLevel(6));
    const t = fighter(6);
    t.style = 'aggressive';
    setJob(t, fightJob(1));
    tick(t, 600);
    expect(t.strength).toBeGreaterThan(xpForLevel(6) + 50);
    expect(t.xp.attack).toBe(xpForLevel(6));
  });

  it('two areas up with no food gets you knocked out, and the spoils in your pack are lost', () => {
    const s = fighter(1);
    s.bank.shrimpHash = 0;
    setJob(s, fightJob(3));
    tick(s, 3600);
    expect(s.stats.knockouts ?? 0).toBeGreaterThan(0);
  });

  it('with no food you head home when hurt, heal, and go back out', () => {
    const s = fighter(6);
    s.bank.shrimpHash = 0;
    setJob(s, fightJob(1));
    tick(s, 1800);
    expect(s.stats.kills ?? 0).toBeGreaterThan(10);
    expect(s.job?.kind).toBe('fight');
    expect(s.log.some((l) => l.hint && l.msg.includes('run out of food'))).toBe(true);
  });

  it('switching jobs walks home first and deposits the spoils', () => {
    const s = fighter(6);
    setJob(s, fightJob(1));
    tick(s, 300);
    setJob(s, null);
    tick(s, 120);
    expect(s.job).toBeNull();
    expect(Object.keys(s.pack).length).toBe(0);
    expect((s.bank.stone ?? 0) + (s.bank.clay ?? 0) + (s.bank.bronzeOre ?? 0) + (s.bank.softwood ?? 0) + (s.bank.potato ?? 0) + (s.bank.flax ?? 0) + (s.bank.shrimp ?? 0)).toBeGreaterThan(0);
  });

  it('Strength takes 10% of gathering XP and adds 0.5% carry a level', () => {
    const s = newGame(0);
    const x0 = (s.xp.mining = xpForLevel(20)); // past the early boost (Strength takes 10% of the unboosted XP)
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tick(s, 600);
    expect(s.strength).toBeCloseTo(0.1 * (s.xp.mining - x0), 6);
    const t = newGame(0);
    t.packId = 'packFrame';
    t.strength = xpForLevel(21);
    expect(strengthLevel(t)).toBe(21);
    expect(packCapacity(t)).toBe(Math.floor(80 * 1.1));
  });

  it('the Training Yard needs a weapon to train with', () => {
    const s = newGame(0);
    s.buildings = { kitchen: true };
    s.xp.cooking = xpForLevel(10);
    s.bank = { titaniumBar: 6, firebricks: 20, hardPlanks: 30 };
    expect(buildProject(s, 'yard')).toMatch(/weapon/); // a town project since 2026-12-02
    s.bank.bronzeWeapon = 1;
    expect(buildProject(s, 'yard')).toMatch(/Construction 20/); // 2026-12-03
    s.xp.construction = xpForLevel(20);
    expect(buildProject(s, 'yard')).toBeNull();
    expect(s.projects).toContain('yard');
  });
});

describe('Signature drops', () => {
  it('each enemy drops its own item about 1 kill in 8 (pity at 16), straight into the Storehouse', () => {
    const s = fighter(6);
    setJob(s, fightJob(1));
    let hinted = false;
    for (let t = 0; t < 3600; t += 60) { tick(s, 60); hinted ||= s.log.some((l) => l.hint && l.msg.includes('The rat leaves some bones')); }
    const kills = s.stats.kills ?? 0;
    const bones = have(s, 'bones');
    expect(bones).toBeGreaterThan(kills / 14);
    expect(bones).toBeLessThan(kills / 4); // ~1 in 7 with the pity counter; this seed runs lucky
    expect(have(s, 'boarHide')).toBe(0);
    expect(s.found).toEqual(['bones']);
    expect(hinted).toBe(true); // the log keeps 60 lines, so check as it happens
  });

  it('bones grind into bonemeal, and a bed planted with it yields one more', async () => {
    const { BED_YIELD } = await import('../src/core/data');
    const s = newGame(0);
    s.time = 100 * 1200; // Summer, so Spring's extra crop doesn't count
    s.buildings = { plot: true };
    s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }];
    s.bank.bonemeal = 1;
    setJob(s, { kind: 'farm', t: 0 });
    tick(s, 60);
    expect(s.beds[0].left).toBe(BED_YIELD); // one more crop, as more per pick (2026-12-10)
    expect(s.beds[0].per).toBeCloseTo((BED_YIELD + 1) / BED_YIELD, 10);
    expect(have(s, 'bonemeal')).toBe(0);
  });

  it('leather straps add 2% carry each, need Crafting 15 + 5n, and stop at 10 (2026-12-03; was 5)', async () => {
    const { addStrap } = await import('../src/core/engine');
    const s = newGame(0);
    s.buildings = { bench: true };
    s.packId = 'packFrame';
    s.bank = { leather: 1000, cord: 1000 };
    expect(addStrap(s)).toMatch(/Crafting 15/);
    s.xp.crafting = xpForLevel(40);
    for (let i = 0; i < 5; i++) expect(addStrap(s)).toBeNull();
    expect(have(s, 'leather')).toBe(1000 - 75);
    expect(packCapacity(s)).toBe(Math.floor(80 * 1.1));
    s.xp.crafting = xpForLevel(60);
    expect(addStrap(s)).toBe('Not enough materials'); // rope from the 6th
    s.bank.rope = 100; s.bank.bearPelt = 100;
    for (let i = 0; i < 5; i++) expect(addStrap(s)).toBeNull();
    expect(addStrap(s)).toBe('Top level');
    expect(have(s, 'leather')).toBe(1000 - 275);
    expect(have(s, 'bearPelt')).toBe(100 - 12);
    expect(packCapacity(s)).toBe(Math.floor(80 * 1.2));
  });

  it('a wolf fang fortifies five brews (+25% doses); Fury needs goblin ears and burns one every 5 minutes', async () => {
    const { setBuff } = await import('../src/core/engine');
    const s = newGame(0);
    s.buildings = { still: true };
    s.projects = [...s.projects, 'yard'] as typeof s.projects; // town projects since 2026-12-02
    s.xp.herblore = xpForLevel(10);
    s.bank = { glimmerleaf: 10, wolfFang: 1 };
    expect(recipeLock(s, recipeById('brew-glimmerleaf-fang'))).toBe('Not found yet');
    s.found = ['wolfFang'];
    setJob(s, { kind: 'craft', recipe: 'brew-glimmerleaf-fang', t: 0 });
    tick(s, 3600);
    expect(have(s, 'wolfFang')).toBeCloseTo(0, 9);
    expect(have(s, 'doses')).toBeCloseTo(5 * (0.5 + 0.01 * 10) * 1.2 * 1.25, 6);
    expect(setBuff(s, 'fury', 0)).toBe('Not found yet');
    s.found.push('goblinEar');
    expect(setBuff(s, 'fury', 0)).toBe('Needs Herblore 30'); // Fury opens at Herblore 30 (2026-12-02)
    s.xp.herblore = xpForLevel(30);
    expect(setBuff(s, 'fury', 0)).toMatch(/goblin ears/);
    s.bank.goblinEar = 2;
    s.bank.doses = 100;
    expect(setBuff(s, 'fury', 0)).toBeNull();
    const f = fighter(6);
    const base = maxHit(f);
    f.buffs.fury = 4; f.bank.doses = 100; f.bank.goblinEar = 1; f.xp.herblore = xpForLevel(30);
    expect(maxHit(f)).toBeGreaterThanOrEqual(base);
    tick(f, 301);
    expect(f.buffs.fury).toBeUndefined();
  });
});

describe('Bosses', () => {
  it('a boss is the area enemy made big, and beating it gives 3 signature drops and 10x the area in crowns', async () => {
    const { bossOf } = await import('../src/core/combat');
    const g = bossOf(1);
    expect(g.name).toBe('Old Gnawtooth');
    expect(g.hp).toBe(40);
    expect(g.maxHit).toBe(3);
    const s = fighter(10);
    s.job = { kind: 'fight', area: 1, phase: 'fight', t: 0, packed: true, boss: true };
    s.pack.shrimpHash = 20;
    const crowns = s.crowns;
    let t = 0;
    while (!s.bosses[1] && t < 900) { tick(s, 5); t += 5; }
    expect(s.bosses[1]).toBe(1);
    expect(have(s, 'bones')).toBeGreaterThanOrEqual(3);
    expect(s.crowns - crowns).toBeGreaterThanOrEqual(10);
    expect(s.log.some((l) => l.msg.startsWith('You beat Old Gnawtooth!'))).toBe(true);
  });

  it('turns up on 4% of trips for every 10 places in the pack, so a bigger pack keeps the rate the same (2026-12-06)', async () => {
    const { packCapacity } = await import('../src/core/engine');
    const s = fighter(10);
    setJob(s, fightJob(1));
    tick(s, 40 * 3600);
    const trips = s.stats.trips;
    const met = s.stats.bossesMet ?? 0;
    const perTrip = 1 - 0.96 ** (packCapacity(s) / 10);
    expect(trips).toBeGreaterThan(100);
    expect(met / trips).toBeGreaterThan(perTrip * 0.6);
    expect(met / trips).toBeLessThan(perTrip * 1.6);
  });

  it('is waiting for sure after 300 kills in its area (2026-12-06)', async () => {
    const { BOSS } = await import('../src/core/data');
    const s = fighter(10);
    s.bossPity[1] = BOSS.pityKills;
    setJob(s, fightJob(1));
    tick(s, 600);
    expect(s.stats.bossesMet).toBe(1);
    expect(s.bossPity[1]).toBeLessThan(BOSS.pityKills);
  });
});

describe('Early combat', () => {
  it('your first weapon opens the quarry and the hills; the Training Yard opens the rest', async () => {
    const { fightLock, canFight } = await import('../src/core/combat');
    const s = newGame(0);
    expect(canFight(s)).toBe(false);
    s.made = ['bronzeWeapon'];
    s.bank.bronzeWeapon = 1;
    expect(equip(s, 'Weapon', 'bronze')).toBeNull();
    expect(fightLock(s, 1)).toBeNull();
    expect(fightLock(s, 2)).toBeNull();
    expect(fightLock(s, 3)).toMatch(/training yard/i);
  });

  it('between trips you rest at home: 1 HP every 6 s, twice as fast with the Training Yard', async () => {
    const { REST_HP_PER_S, restRate } = await import('../src/core/combat');
    const s = newGame(0);
    s.made = ['bronzeWeapon'];
    s.bank.bronzeWeapon = 1;
    equip(s, 'Weapon', 'bronze');
    s.seed = 1;
    s.hp = 4;
    s.job = { kind: 'fight', area: 1, phase: 'rest', t: 0 };
    tick(s, 12);
    expect(s.hp).toBeCloseTo(4 + 12 * REST_HP_PER_S, 6);
    expect(s.job?.phase).toBe('rest');
    tick(s, (maxHp(s) - s.hp) / REST_HP_PER_S + 1); // just past full, still on the walk out (no fighting yet)
    expect(s.hp).toBe(maxHp(s));
    expect(s.job?.phase).toBe('out');
    s.projects.push('yard');
    expect(restRate(s)).toBeCloseTo(2 * REST_HP_PER_S, 9);
  });
});

describe('Gear goes on by itself', () => {
  it('a new piece is worn at once if you have the level, and waits in the Storehouse until you do', async () => {
    const { setJob, tick, addXp } = await import('../src/core/engine');
    const { xpForLevel } = await import('../src/core/formulas');
    const s = newGame(0);
    s.buildings = { furnace: true, anvil: true };
    s.trials = ['bronze']; // the Iron age is open
    s.xp.smithing = 1e7;
    s.bank = { bronzeBar: 20, ironBar: 20 };
    setJob(s, { kind: 'craft', recipe: 'gear-bronze-body', t: 0 });
    for (let t = 0; t < 600 && !s.equip.Body; t++) tick(s, 1);
    setJob(s, null);
    expect(s.equip.Body).toBe('bronze');
    expect(s.log.some((l) => l.msg === 'You put on your bronze body.' || /You put on your bronze/.test(l.msg))).toBe(true);
    setJob(s, { kind: 'craft', recipe: 'gear-iron-body', t: 0 });
    for (let t = 0; t < 600 && (s.bank.ironBody ?? 0) < 1; t++) tick(s, 1);
    setJob(s, null);
    expect(s.equip.Body).toBe('bronze'); // Defence 1: the iron one waits
    expect(s.bank.ironBody).toBe(1);
    addXp(s, 'defence', xpForLevel(10) - s.xp.defence + 1);
    expect(s.equip.Body).toBe('iron'); // on at Defence 10
    expect(s.bank.bronzeBody).toBe(1); // the old one goes back to the Storehouse
  });
});

it("each enemy drops things that suit it: no clay, stone or logs from rats", async () => {
  const { areaLoot, ENEMY_LOOT } = await import('../src/core/combat');
  const { ENEMIES, ITEMS } = await import('../src/core/data');
  expect(areaLoot(1)).toEqual(['berries', 'potato', 'flax']);
  for (const bad of ['stone', 'clay', 'softwood', 'bronzeOre']) expect(areaLoot(1)).not.toContain(bad);
  for (const e of ENEMIES) {
    expect(ENEMY_LOOT[e.area]?.length).toBeGreaterThan(0);
    for (const k of ENEMY_LOOT[e.area]) expect(ITEMS[k]).toBeDefined();
    if (![1, 7, 9, 10].includes(e.area)) expect(ENEMY_LOOT[e.area]).toContain('bones'); // living creatures leave bones
    if (e.area >= 4) expect(ENEMY_LOOT[e.area].some((k) => ['glimmerleaf', 'emberthyme', 'starfennel', 'dragonroot'].includes(k))).toBe(true); // herbs from the Saltreach on
  }
});

it('Training yard levels: 4% more drops and 5% faster rest a level, to 10, Construction 20 + 4 a level (2026-12-03)', async () => {
  const { upgradeYard, yardLevelLock } = await import('../src/core/town');
  const { yardCost } = await import('../src/core/data');
  const { restRate } = await import('../src/core/combat');
  const s = newGame(0);
  expect(yardLevelLock(s)).toBe('Needs the training yard');
  s.projects = [...s.projects, 'yard'] as typeof s.projects;
  expect(yardLevelLock(s)).toBe('Needs Construction 24');
  expect(yardCost(0).items).toEqual({ leather: 6, hardPlanks: 15, hinges: 6 });
  expect(Object.keys(yardCost(9).items).sort()).toEqual(['leather', 'springs', 'yewPlanks']);
  const r0 = restRate(s);
  s.xp.construction = 1e8;
  s.bank = { leather: 1e4, hardPlanks: 1e4, exoticPlanks: 1e4, yewPlanks: 1e4, hinges: 1e4, gears: 1e4, bearings: 1e4, springs: 1e4 };
  for (let i = 0; i < 10; i++) expect(upgradeYard(s)).toBeNull();
  expect(yardLevelLock(s)).toBe('Top level');
  expect(restRate(s) / r0).toBeCloseTo(1.5, 9);
});

describe('Bosses in the main line (2026-12-07)', () => {
  it('hirelings won\'t work outside the valley until the area\'s boss is beaten; you still can', async () => {
    const { crewLock, nodeLock } = await import('../src/core/engine');
    const { hirelingJobs } = await import('../src/core/hirelings');
    const { NODES } = await import('../src/core/data');
    const s = freshGame(0);
    s.discovered = [...ALL_DISCOVERIES];
    s.projects.push('bridge', 'ferry');
    s.xp.mining = xpForLevel(40);
    s.tools.pickaxe = { tier: 5, plus: 0 };
    const ti = NODES.find((n) => n.item === 'titaniumOre')!;
    const coal = NODES.find((n) => n.item === 'coal')!;
    expect(nodeLock(s, ti)).toBeNull();
    expect(crewLock(s, ti)).toBe("Hirelings won't work on the Saltreach until Chief Skabble is beaten");
    expect(crewLock(s, coal)).toBeNull(); // Valley Head: no gate
    expect(hirelingJobs(s).some((j) => j.id === `gather:${ti.id}`)).toBe(false);
    s.bosses[4] = 1;
    expect(crewLock(s, ti)).toBeNull();
    expect(hirelingJobs(s).some((j) => j.id === `gather:${ti.id}`)).toBe(true);
  });

  it('each age quest from Titanium asks for the boss of its own area, before its outpost (Titanium: the Yard first)', async () => {
    const { QUESTS } = await import('../src/core/journal');
    const bossOf = (metal: string) => QUESTS.find((q) => q.metal === metal)!.steps.filter((st) => st.need?.kind === 'boss').map((st) => (st.need as { area: number }).area);
    expect(bossOf('steel')).toEqual([2]);
    expect(bossOf('titanium')).toEqual([4]);
    expect(bossOf('cobalt')).toEqual([5]);
    expect(bossOf('mithril')).toEqual([6]);
    expect(bossOf('adamantine')).toEqual([7]);
    expect(bossOf('orichalcum')).toEqual([9]);
    const steps = QUESTS.find((q) => q.metal === 'titanium')!.steps.map((st) => st.label);
    expect(steps.slice(2, 5)).toEqual(['Build the training yard', 'Beat Chief Skabble on the Saltreach', 'Build the Saltreach outpost']);
  });

  it('a hunting ground: 200 fights and the boss make trips there 5% shorter, said once', async () => {
    const { HUNTS, areaTripMult, checkHunt, huntDone } = await import('../src/core/journal');
    expect(HUNTS.map((h) => h.name)).toContain('Clear the pit wolves');
    const s = freshGame(0);
    const before = areaTripMult(s, 3);
    s.tally['kill:3'] = 200;
    expect(huntDone(s, 3)).toBe(false);
    s.bosses[3] = 1;
    expect(huntDone(s, 3)).toBe(true);
    expect(areaTripMult(s, 3)).toBeCloseTo(before - 0.05, 9);
    expect(areaTripMult(s, 2)).toBeCloseTo(before, 9);
    checkHunt(s, 3); checkHunt(s, 3);
    expect(s.log.filter((l) => l.msg === 'You cleared the pit wolves at Valley Head. Trips there are now 5% shorter.').length).toBe(1);
  });
});
