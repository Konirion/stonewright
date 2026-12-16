import { raiseProject } from './raise';
import { describe, expect, it } from 'vitest';
import { setJob, tick, have, packCount, gatherTime, gatherYield, nodeById, itemCap, setStorePlank, storehouseCost_, upgradeStorehouse } from '../src/core/engine';
import { DIARIES, QUESTS, checkDiaries, checkQuests, currentQuest, doResearch, openResearch, RESEARCH, RESEARCH_BRANCHES, rollMorning, season } from '../src/core/journal';
import { advance } from '../src/core/town';
import { xpForLevel } from '../src/core/formulas';
import { newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

describe('Journal', () => {
  it('each age is a quest that ends with its age project, which opens the next metal', async () => {
    const { projectLock } = await import('../src/core/town');
    const s = newGame(0);
    expect(currentQuest(s)?.name).toBe('First Forge');
    s.buildings = { furnace: true, anvil: true };
    s.tally.bronzeWeapon = 1;
    s.xp.smithing = xpForLevel(8);
    s.bank = { bronzeBar: 30, rivets: 40, planks: 60, bricks: 40, stone: 100 };
    expect(projectLock(s, 'smithy')).toMatch(/Finish First Forge first \(1 step left\)/); // still needs a Bronze pickaxe
    s.tools.pickaxe = { tier: 1, plus: 0 };
    checkQuests(s);
    expect(s.trials).not.toContain('bronze'); // the other steps alone don't open the age
    expect(raiseProject(s, 'smithy')).toBeNull();
    expect(s.trials).toContain('bronze');
    expect(s.crowns).toBe(QUESTS[0].crowns);
    expect(currentQuest(s)?.name).toBe('Down the Vein');
  });

  it('area diaries need something rare to happen there, and give a small account-wide boon', async () => {
    const { stepDuration } = await import('../src/core/engine');
    expect(new Set(DIARIES.map((d) => d.reward)).size).toBe(DIARIES.length);
    const s = newGame(0);
    s.tally = { stone: 500, softwood: 300 };
    s.bosses = { 1: 1 };
    checkDiaries(s);
    expect(s.diaries).not.toContain(1); // still needs shrimp caught in a frenzy
    s.tally['frenzy:shrimp'] = 1;
    const job = { kind: 'gather' as const, node: 'ironOre', phase: 'out' as const, t: 0 };
    const before = stepDuration(s, job);
    checkDiaries(s);
    expect(s.diaries).toContain(1);
    expect(stepDuration(s, job) / before).toBeCloseTo(0.98, 6); // trips everywhere, not just area 1
  });

  it('research costs crowns and materials, unlocks by level, and its effects are small', () => {
    const s = newGame(0);
    s.crowns = 10_000;
    s.bank = { stone: 200 };
    expect(doResearch(s, 'whetstones')).toMatch(/Mining 12/);
    s.xp.mining = xpForLevel(20);
    const before = gatherYield(s, nodeById('stone'));
    expect(doResearch(s, 'whetstones')).toBeNull();
    expect(gatherYield(s, nodeById('stone')) - before).toBeCloseTo(0.05, 6); // research gives yield, not speed (2026-12-02)
    s.bank.planks = 100;
    s.xp.construction = xpForLevel(25);
    s.storehouse.ore = 0;
    const cap = itemCap(s, 'stone')!;
    s.bank = { planks: 100, nails: 100 };
    s.xp.construction = xpForLevel(25);
    expect(doResearch(s, 'shelving')).toBe('Study Crate Patterns first'); // a branch is read in order (2026-12-14)
    s.research.push('crates');
    expect(openResearch(s).map((r) => r.id)).toContain('shelving');
    expect(openResearch(s).length).toBeLessThanOrEqual(7);
    expect(RESEARCH_BRANCHES.flatMap((b) => b.books).sort()).toEqual(RESEARCH.map((r) => r.id).sort()); // every book is in one branch
    expect(doResearch(s, 'shelving')).toBeNull();
    expect(itemCap(s, 'stone')).toBe(Math.floor(cap * 1.05));
  });

  it('the Storehouse books make each level climb less in price (2026-12-16)', () => {
    const s = newGame(0);
    s.storehouse.ore = 30;
    expect(storehouseCost_(s, 'ore').planks).toBe(Math.ceil(7 * 1.15 ** 30));
    s.research.push('crates', 'cooper', 'framing');
    expect(storehouseCost_(s, 'ore').planks).toBe(Math.ceil(7 * 1.135 ** 30));
    s.storehouse.ore = 0;
    expect(storehouseCost_(s, 'ore')).toEqual({ stone: 20, planks: 7 }); // the first level is the same
  });

  it('Storehouse levels take better planks, fewer of them (2026-12-16)', () => {
    const s = newGame(0);
    s.storehouse.ore = 20;
    const soft = storehouseCost_(s, 'ore').planks!;
    setStorePlank(s, 'yewPlanks');
    expect(storehouseCost_(s, 'ore').planks).toBe(soft); // none yet, and no way to saw them
    s.bank.yewPlanks = 100; s.bank.stone = 400; s.bank.rivets = 50;
    setStorePlank(s, 'yewPlanks');
    const cost = storehouseCost_(s, 'ore');
    expect(cost).toMatchObject({ yewPlanks: Math.ceil(soft / 8) });
    expect(cost.planks).toBeUndefined();
    s.storehouse.timber = 20;
    const racks = storehouseCost_(s, 'timber'); // the lumber racks take the same wood's logs too
    expect(racks).toMatchObject({ yew: Math.ceil(Math.ceil(20 * 1.15 ** 20) / 3), yewPlanks: Math.ceil(Math.ceil(7 * 1.15 ** 20) / 8) });
    expect(racks.softwood ?? racks.planks).toBeUndefined();
    expect(upgradeStorehouse(s, 'ore')).toBeNull();
    expect(s.bank.yewPlanks).toBe(100 - cost.yewPlanks!);
  });

  it('seasons turn every quarter of a year; their effects work before you know about them', () => {
    const s = newGame(0);
    expect(season(s)).toBe('Spring');
    s.time = 1200 * 100;
    expect(season(s)).toBe('Summer');
    s.buildings = { dock: true };
    s.fishTools = ['net'];
    const summer = gatherTime(s, nodeById('shrimp'));
    s.time = 1200 * 300;
    expect(season(s)).toBe('Winter');
    expect(gatherTime(s, nodeById('shrimp')) / summer).toBeCloseTo(1.1, 6);
  });

  it('town events come one at a time and last a day', () => {
    const s = newGame(0);
    let n = 0;
    for (let d = 0; d < 400; d++) {
      s.time = d * 1200;
      rollMorning(s, Math.random);
      if (s.event && s.event.until === s.time + 1200) n++;
    }
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(140);
  });

  it('drop as you go: no hauling, no trips home, the same XP per item', () => {
    const s = newGame(0);
    s.dropMode = true;
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    tick(s, 1800);
    expect(packCount(s)).toBe(0);
    expect(have(s, 'stone')).toBe(0);
    expect(s.stats.trips).toBe(0);
    expect(s.tally.stone).toBeGreaterThan(100);
    expect(s.xp.mining).toBeGreaterThan(0);
  });

  it('a long game day by day keeps working with all of it on', () => {
    const s = newGame(0);
    s.research = ['almanac'];
    advance(s, 400 * 1200);
    expect(s.log.some((l) => /comes to the valley/.test(l.msg))).toBe(true);
  });
});

it('goblin mail: a far-bank goblin letter leads to 2% of the crowns earned this run', async () => {
  const { equip, fightJob, maxHp } = await import('../src/core/combat');
  const s = newGame(0);
  s.seed = 99;
  s.buildings = {};
  s.projects = ['bridge', 'yard']; // the Training Yard is a town project since 2026-12-02
  s.xp.attack = s.xp.defence = xpForLevel(40);
  s.strength = xpForLevel(40);
  s.packId = 'backpack';
  for (const slot of ['Weapon', 'Body', 'Shield', 'Helm'] as const) { s.bank[`titanium${slot}` as 'titaniumWeapon'] = 1; equip(s, slot, 'titanium'); }
  s.bank.shrimpHash = 5000;
  s.hp = maxHp(s);
  s.secrets = ['goblinMail']; // already known, so 1 in 300
  s.stats.crownsEarned = 20_000;
  setJob(s, fightJob(4));
  let mail = false;
  for (let t = 0; t < 6 * 3600; t += 300) { tick(s, 300); mail ||= s.log.some((l) => /goblin mail/.test(l.msg) && /400 crowns/.test(l.msg)); }
  expect(s.tally['secret:goblinMail']).toBeGreaterThanOrEqual(1);
  expect(mail).toBe(true); // 2% of 20,000
});
