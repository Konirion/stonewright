import { describe, expect, it } from 'vitest';
import { CROPS, DISHES, RECIPES, SPELLS, SPELL_SLOTS, type ItemId, type SpellId } from '../src/core/data';
import { chainLock, cookLock, deposit, growthSeconds, have, isSmelt, itemCap, recipeById, recipeLock, setJob, tick } from '../src/core/engine';
import { levelCost, xpPerAction, MAGIC_XP_MULT } from '../src/core/formulas';
import { cast, feedMana, fillMana, mana, manaMax, manaRoom, setSpell, spellSlots } from '../src/core/spells';
import { deserialize, newGame, serialize, type GameState } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';

const xpFor = (lv: number) => { let t = 0; for (let l = 1; l < lv; l++) t += levelCost(l); return t + 1; };
function mage(magic = 99): GameState {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { furnace: true, anvil: true, sawpit: true, bench: true, sanctum: true, plot: true, firepit: true, still: true };
  s.xp.magic = xpFor(magic);
  return s;
}
const on = (s: GameState, id: SpellId) => { expect(setSpell(s, id, true)).toBeNull(); s.mana = manaMax(s); };

describe('Spells and mana', () => {
  it('slots open at Magic 1, 25, 50 and 75, and levels gate spells', () => {
    for (const [i, lv] of SPELL_SLOTS.entries()) expect(spellSlots(mage(lv))).toBe(i + 1);
    const s = mage(1);
    expect(setSpell(s, 'bounty', true)).toBe('Needs Magic 10');
    expect(setSpell(s, 'ripen', true)).toBeNull();
    s.xp.magic = xpFor(5);
    expect(setSpell(s, 'steady', true)).toMatch(/Turn off/);
    s.buildings.sanctum = false;
    expect(setSpell(s, 'ripen', true)).toBe('Needs the Sanctum');
  });

  it('overflow fills the bar first, then the altar, which gives a quarter of the XP', () => {
    const s = mage(1);
    s.altar = 'tool:pickaxe';
    const cap = itemCap(s, 'stone')!;
    const drop = (n: number) => { s.bank.stone = cap; s.pack = { stone: n }; deposit(s, s, { name: null, carry: 999, player: true } as never); };
    drop(40);
    expect(s.mana ?? 0).toBe(0); // nothing on: all to the altar
    expect(s.altarItems).toBe(40);
    expect(s.xp.magic - xpFor(1)).toBeCloseTo(2 * xpPerAction(1) * MAGIC_XP_MULT * 0.25 * 2, 6); // twice: the early boost
    on(s, 'ripen');
    s.mana = manaMax(s) - 10;
    drop(40);
    expect(manaRoom(s)).toBeCloseTo(0, 6);
    expect(s.altarItems).toBe(70);
  });

  it('casting takes mana, gives XP, and a daily spell casts once a day', () => {
    const s = mage(99);
    on(s, 'windfall');
    const xp = s.xp.magic;
    expect(cast(s, 'windfall')).toBe(true);
    expect(mana(s)).toBe(manaMax(s) - 20);
    expect(s.xp.magic).toBeGreaterThan(xp);
    expect(cast(s, 'windfall')).toBe(false);
    s.time += 1200;
    s.mana = 19;
    expect(cast(s, 'windfall')).toBe(false); // not enough mana
    feedMana(s, 1);
    expect(cast(s, 'windfall')).toBe(true);
    expect(deserialize(serialize(s))!.spells).toEqual(['windfall']);
  });

  it('Fill takes only from stores over half full, down to half', () => {
    const s = mage(99);
    on(s, 'ripen');
    s.mana = 0;
    const cap = itemCap(s, 'stone')!;
    s.bank = { stone: cap, clay: cap / 2 };
    expect(fillMana(s)).toBeNull();
    expect(have(s, 'stone')).toBeGreaterThanOrEqual(cap / 2);
    expect(have(s, 'clay')).toBe(cap / 2);
    expect(mana(s)).toBe(cap - have(s, 'stone'));
  });

  it('Ripen and Bounty work on planting', () => {
    const s = mage(99);
    s.beds = [{ crop: CROPS[0].id, plantedAt: null, left: 0 }];
    on(s, 'ripen'); on(s, 'bounty');
    setJob(s, { kind: 'farm', t: 0 });
    for (let i = 0; i < 600 && s.beds[0].plantedAt === null; i++) tick(s, 1);
    expect(s.spellCasts).toMatchObject({ ripen: 1, bounty: 1 });
    expect(s.beds[0].plantedAt).toBeLessThanOrEqual(s.farmTime - 0.1 * growthSeconds(s.beds[0].crop) + 1e-6);
    expect(s.beds[0].per).toBeGreaterThanOrEqual(14 / 12 - 1e-9);
  });

  const worker = (id: SpellId): GameState => {
    const s = mage(99);
    for (const k of Object.keys(s.xp) as (keyof typeof s.xp)[]) s.xp[k] = xpFor(99);
    s.tools.pickaxe.tier = s.tools.axe.tier = 8;
    s.fishTools = ['net'];
    s.buildings.dock = true;
    s.projects = ['bridge', 'ferry', 'highPass'];
    on(s, id);
    return s;
  };
  const run = (s: GameState, secs: number) => { for (let t = 0; t < secs; t++) tick(s, 1); return s; };
  const gather = (id: SpellId, node: string, secs = 400) => {
    const s = worker(id);
    setJob(s, { kind: 'gather', node, phase: 'out', t: 0 });
    return run(s, secs);
  };

  it('Windfall, Divining and the Shoal cast once while you gather', () => {
    expect(gather('windfall', 'softwood').spellCasts?.windfall).toBe(1);
    const d = gather('divining', 'mithrilOre');
    expect(d.spellCasts?.divining).toBe(1);
    expect(have(d, 'sapphire') + have(d, 'emerald') + have(d, 'ruby') + have(d, 'diamond')).toBeGreaterThanOrEqual(1);
    expect(gather('divining', 'stone').spellCasts?.divining).toBeUndefined(); // no gems there: no mana spent
    const f = worker('shoal');
    setJob(f, { kind: 'gather', node: 'shrimp', phase: 'out', t: 0 });
    for (let t = 0; t < 1200 && !f.spellCasts?.shoal; t++) { tick(f, 1); f.time += 1; }
    expect(f.spellCasts?.shoal).toBe(1);
    expect(f.stats.frenzies).toBeGreaterThanOrEqual(1);
  });

  it('Recall skips the walk home past the valley, not in it', () => {
    const s = worker('recall');
    setJob(s, { kind: 'gather', node: 'exotic', phase: 'gather', t: 0 });
    let back = 0;
    for (let t = 0; t < 2000 && !s.spellCasts?.recall; t++) { tick(s, 1); if (s.job?.kind === 'gather' && s.job.phase === 'back') back++; }
    expect(s.spellCasts?.recall).toBe(1);
    expect(back).toBe(0);
    expect(have(s, 'exotic')).toBeGreaterThan(0);
    expect(gather('recall', 'softwood').spellCasts?.recall).toBeUndefined();
  });

  it('Banked Fire gives the fuel back for two minutes, and Second Steep doubles one brew', () => {
    const s = worker('banked');
    s.projects.push('blastFurnace');
    s.trials = ['bronze'] as never;
    s.bank = { ironOre: 100, coal: 50, charcoal: 50 };
    const sm = RECIPES.find((r) => r.outputs.ironBar && isSmelt(r) && !recipeLock(s, r))!;
    setJob(s, { kind: 'craft', recipe: sm.id, t: 0 });
    for (let t = 0; t < 600 && !s.spellCasts?.banked; t++) tick(s, 1);
    expect(s.spellCasts?.banked).toBe(1);
    expect(have(s, 'coal') + have(s, 'charcoal')).toBeCloseTo(100, 6);
    const brew = (b: GameState) => {
      const r = RECIPES.find((x) => x.brewTier && !x.potion && !recipeLock(b, x))!;
      for (const k of Object.keys(r.inputs) as ItemId[]) b.bank[k] = 1000;
      setJob(b, { kind: 'craft', recipe: r.id, t: 0 });
      for (let t = 0; t < 200 && have(b, 'doses') === 0; t += 0.1) tick(b, 0.1);
      return have(b, 'doses');
    };
    const plain = brew((() => { const x = worker('steep'); x.spells = []; return x; })());
    expect(plain).toBeGreaterThan(0);
    expect(brew(worker('steep'))).toBeCloseTo(2 * plain, 6);
  });

  it('a hireling facing a full store gathers for mana, then rests when the bar is full', () => {
    const s = worker('ripen');
    s.mana = 0;
    s.bank.softwood = itemCap(s, 'softwood')!;
    s.hirelings = [{ id: 1, name: 'Ada Test', story: '', pack: {}, unpaid: false, job: { kind: 'gather', node: 'softwood', phase: 'out', t: 0 } }];
    run(s, 3000);
    expect(mana(s)).toBeGreaterThan(manaMax(s) / 2);
    const st = s.hirelings[0].restS ?? 0;
    expect(st).toBeGreaterThan(0);
  });

  it('Clean Cut gives back one rough gem in ten', () => {
    const s = mage(99);
    s.xp.crafting = xpFor(99);
    on(s, 'cleancut');
    s.bank.sapphire = 20;
    setJob(s, { kind: 'craft', recipe: 'cut-sapphire', t: 0 });
    for (let i = 0; i < 4000 && (s.spellCasts?.cleancut ?? 0) < 1; i++) tick(s, 1);
    expect(s.spellCasts?.cleancut).toBe(1);
    expect(recipeById('cut-sapphire').inputs.sapphire).toBe(1);
    expect(have(s, 'sapphire')).toBeGreaterThanOrEqual(11 - 1e-9);
  });

  const acolyte = (s: GameState) => { s.hirelings = [{ id: 1, name: 'Ada Test', story: '', pack: {}, unpaid: false, job: { kind: 'chain', chain: 'magic', t: 0 } }]; return s.hirelings[0]; };
  it('the acolyte opens at Magic 40, and after a day of work overflow is worth half as much again', () => {
    expect(chainLock(mage(39), 'magic')).toBe('Needs Magic 40');
    const s = mage(40);
    expect(chainLock(s, 'magic')).toBeNull();
    const h = acolyte(s);
    h.perk = { t: 'magic', h: 24 };
    on(s, 'ripen');
    s.mana = 0;
    expect(feedMana(s, 20)).toBe(20);
    expect(mana(s)).toBe(30);
    expect(feedMana(s, 1000)).toBeCloseTo((manaMax(s) - 30) / 1.5, 6);
    expect(manaRoom(s)).toBeCloseTo(0, 6);
  });

  it('an acolyte carries from stores over half full: mana first, then the altar, and never below half', () => {
    const s = mage(99);
    const h = acolyte(s);
    const cap = itemCap(s, 'softwood')!;
    s.bank = { softwood: cap };
    s.bank.exotic = itemCap(s, 'exotic')!;
    const full = s.bank.exotic;
    run(s, 6000);
    expect(have(s, 'exotic')).toBe(full); // no spell on and no altar target: nothing moves
    expect(h.perk!.h).toBeGreaterThan(0);
    on(s, 'ward');
    s.mana = 0;
    run(s, 6000);
    expect(mana(s)).toBeGreaterThan(0);
    expect(s.altarItems).toBe(0);
    s.mana = manaMax(s);
    s.altar = 'tool:pickaxe';
    s.bank.exotic = full;
    run(s, 60_000);
    expect(s.altarItems).toBeGreaterThan(0);
    expect(have(s, 'exotic')).toBeGreaterThanOrEqual(full / 2);
    expect(have(s, 'exotic')).toBeLessThan(full / 2 + 10);
    expect(have(s, 'softwood')).toBe(cap); // the Bronze project needs logs, so those stay
  });

  it('Steady Flame stops dishes burning, Second Wind doubles a crew minute, Ward stops one knockout a day', () => {
    const s = worker('steady');
    s.xp.cooking = xpFor(1);
    s.bank = { shrimp: 500, softwood: 100 };
    const d = DISHES.filter((x) => !cookLock(s, x))[0];
    setJob(s, { kind: 'cook', dish: d.id, t: 0 });
    run(s, 400);
    const n = s.spellCasts?.steady ?? 0;
    expect(n).toBeGreaterThan(0);
    expect(s.mana).toBeCloseTo(manaMax(s) - 2 * n, 6);

    const hours = (id: SpellId) => {
      const x = worker(id);
      x.hirelings = [{ id: 1, name: 'Ada Test', story: '', pack: {}, unpaid: false, job: { kind: 'gather', node: 'stone', phase: 'gather', t: 0 } }];
      run(x, 60);
      return x;
    };
    const a = hours('wind'), b = hours('ripen');
    expect(a.spellCasts?.wind).toBe(1);
    expect(a.windLeft).toBe(0);
    const total = (x: GameState) => x.tally.stone ?? 0;
    expect(total(a)).toBeGreaterThan(total(b));

    const w = worker('ward');
    w.xp.defence = xpFor(1);
    w.bank = {};
    w.job = { kind: 'fight', area: 5, phase: 'fight', t: 0, foe: 1e9, packed: true } as never;
    for (let t = 0; t < 5000 && !w.stats.knockouts; t++) {
      // With no food they head home once hurt, which can come before a blow lands: put them back in the fight (2026-12-16).
      if ((w.job as { phase?: string } | null)?.phase !== 'fight') w.job = { kind: 'fight', area: 5, phase: 'fight', t: 0, foe: 1e9, packed: true } as never;
      w.hp = Math.min(w.hp, 1); tick(w, 1); if (w.spellCasts?.ward) break;
    }
    expect(w.spellCasts?.ward).toBe(1);
    expect(w.stats.knockouts ?? 0).toBe(0);
    expect(w.hp).toBeGreaterThan(1);
  });

  it('every spell has a cost the starting bar can hold', () => {
    for (const x of SPELLS) expect(x.cost).toBeLessThanOrEqual(manaMax(mage(1)));
  });
});
