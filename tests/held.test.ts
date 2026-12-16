// What a Make needs is held for it until it's done (2026-12-16): the crew, the Works, traders, acolytes, other Makes and
// you all leave it alone, unless you're paying for the very thing it's for.
import { describe, expect, it } from 'vitest';
import '../src/core/goals';
import { goalAct } from '../src/core/goals';
import { canAfford, cookShort, dishById, dropGoal, have, held, itemCap, recipeById, recipeShort, setJob, spareOf, startCrewGoal, startGoal, stopCrewGoal, tick, upgradeStorehouse } from '../src/core/engine';
import { acolyteItem } from '../src/core/spells';
import { newGame, type GameState } from '../src/core/state';
import { PRICE_RATIO } from '../src/core/data';
import { deliverLock, runTraders, TREASURY, treasuryCost } from '../src/core/town';
import { levelsAhead } from '../src/core/levels';
import { goalOf, reserveOf, setKeep, stockStep } from '../src/core/trades';

const hand = (id: number, name: string, job: unknown = null) => ({ id, name, job, pack: {} }) as never;
function camp(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.discovered.push('bronzeOre', 'clay');
  s.hirelings.push(hand(1, 'Mara Hale'), hand(2, 'Bram Oake'));
  return s;
}

describe('Held for a Make', () => {
  it('keeps the whole amount from the crew and from you, but not from the build itself', () => {
    const s = camp();
    s.bank = { stone: 100, softwood: 30, planks: 60 };
    const need = { stone: 80, planks: 70 };
    expect(startCrewGoal(s, 1, { act: 'build:x', label: 'the Furnace', need })).toBeNull();
    expect(held(s, 'stone')).toBe(80);
    expect(spareOf(s, 'stone')).toBe(20);
    expect(spareOf(s, 'planks')).toBe(0); // more is needed than there is: none to spare
    expect(canAfford(s, { stone: 20 })).toBe(true);
    expect(canAfford(s, { stone: 21 })).toBe(false);
    s.bank.planks = 70;
    expect(canAfford(s, need)).toBe(true); // the thing it's for
    expect(reserveOf(s, 'planks')).toBe(70);
    stopCrewGoal(s, 1);
    expect(canAfford(s, { stone: 21 })).toBe(true);
  });

  it('your own Make holds things from the crew, not from you', () => {
    const s = camp();
    s.bank = { stone: 100 };
    expect(startGoal(s, 'build:x', 'the Furnace', { stone: 90, softwood: 40 })).toBeNull();
    expect(spareOf(s, 'stone', true)).toBe(10);
    expect(spareOf(s, 'stone')).toBe(100);
  });

  it('a smith, a cook and the fire leave it, and say why', () => {
    const s = camp();
    s.bank = { bronzeOre: 20, charcoal: 40, shrimp: 20, softwood: 10 };
    startCrewGoal(s, 1, { act: 'build:x', label: 'the Furnace', need: { bronzeOre: 20, stone: 50, softwood: 10 } });
    const r = recipeById('smelt-bronze');
    expect(recipeShort(s, r, true)).toBe('The bronze ore you have is held for the Furnace');
    expect(recipeShort(s, r)).toBe('The bronze ore you have is held for the Furnace');
    s.buildings.firepit = true;
    expect(cookShort(s, dishById('grilledShrimp'), true)).toBe('Nothing to burn on the fire');
    setKeep(s, 'bronzeBar', 100);
    expect(stockStep(s, 'metal', 'bronzeBar', 100)?.job.kind).not.toBe('craft'); // digs more ore first; half of the 200 a smith keeps stays too
    s.bank.bronzeOre = 150;
    s.bank.charcoal = 150;
    expect(stockStep(s, 'metal', 'bronzeBar', 100)?.job.kind).toBe('craft');
  });

  it('the crew restocks what is held on top of what they keep, never past the store', () => {
    const s = camp();
    setKeep(s, 'planks', 100);
    startCrewGoal(s, 1, { act: 'build:x', label: 'the Furnace', need: { planks: 50, stone: 50 } });
    expect(goalOf(s, 'planks')).toBe(150);
    expect(goalOf(s, 'stone')).toBe(itemCap(s, 'stone'));
  });

  it('traders and acolytes leave it', () => {
    const s = camp();
    const cap = itemCap(s, 'stone')!;
    s.bank = { stone: cap };
    expect(acolyteItem(s, () => true)).toBe('stone');
    startCrewGoal(s, 1, { act: 'build:x', label: 'the Furnace', need: { stone: cap, softwood: 20 } });
    expect(acolyteItem(s, () => true)).toBeNull();
    s.hirelings.push({ ...(hand(3, 'Ida Moss', { kind: 'trade', t: 0 }) as object) } as never);
    runTraders(s, false);
    expect(have(s, 'stone')).toBe(cap);
    const c = { id: 5, item: 'stone' as const, qty: 10, reward: 5 };
    expect(deliverLock(s, c)).toBe('Held for the Furnace');
  });

  it('two Makes that need the same full store finish one after the other', () => {
    const s = camp();
    const cap = itemCap(s, 'stone')!;
    const cost = { stone: cap - 10 };
    const store = { ...s.storehouse };
    // Acts that need nothing built: raise a store twice, paid from its own cost, so use the goal's need only.
    expect(startCrewGoal(s, 1, { act: 'none:1', label: 'the first', need: { ...cost, softwood: 30 } })).toBeNull();
    tick(s, 10);
    expect(startCrewGoal(s, 2, { act: 'none:2', label: 'the second', need: cost })).toBeNull();
    const [first, second] = s.hirelings;
    let t = 0;
    for (; t < 24 * 3600 && second.make; t += 30) { tick(s, 30); if (first.make) expect(second.make).toBeTruthy(); }
    expect(first.make).toBeUndefined();
    expect(second.make).toBeUndefined();
    expect(s.storehouse).toEqual(store);
  });

  it('a Make that needs every last one a store holds gets there', () => {
    const s = camp();
    const cap = itemCap(s, 'stone')!;
    s.bank.stone = cap - 0.3; // a hireling sat down here for good
    expect(startCrewGoal(s, 1, { act: 'none:1', label: 'the first', need: { stone: cap } })).toBeNull();
    for (let t = 0; t < 3600 && s.hirelings[0].make; t += 30) tick(s, 30);
    expect(s.hirelings[0].make).toBeUndefined();
    expect(have(s, 'stone')).toBe(cap);
  });

  it('building it yourself frees what was held and sends the maker back', () => {
    const s = camp();
    startCrewGoal(s, 1, { act: 'store:ore', label: 'the ore store', need: { stone: 50, planks: 10 } });
    dropGoal(s, 'store:ore');
    expect(s.hirelings[0].make).toBeUndefined();
    setJob(s, { kind: 'gather', node: 'stone', phase: 'out', t: 0 });
    startGoal(s, 'store:ore', 'the ore store', { stone: 50, planks: 10 });
    dropGoal(s, 'store:ore');
    expect(s.order).toBeUndefined();
    expect(s.job?.kind).toBe('gather');
  });
});

describe('Hand to… on every upgrade', () => {
  it('knows how to finish each kind', () => {
    for (const a of ['upg:axe', 'fishtool:rod', 'tackle', 'store:ore', 'storeb:oreYard', 'fit:furnace', 'works:crew-1', 'study:x', 'ring:x', 'ringup:x', 'strap', 'altarup', 'pelts:4', 'treasury', 'inn', 'road']) expect(goalAct(a), a).toBe(true);
  });
  it('a hireling gathers for a Storehouse level and raises it', () => {
    const s = camp();
    const n = s.storehouse.ore;
    expect(startCrewGoal(s, 1, { act: 'store:ore', label: 'the ore store', need: { stone: 60, planks: 30 } })).toBeNull();
    s.bank = { nails: 99, rivets: 99 };
    for (let t = 0; t < 24 * 3600 && s.hirelings[0].make; t += 30) tick(s, 30);
    expect(s.storehouse.ore).toBe(n + 1);
    expect(upgradeStorehouse).toBeTruthy();
  });
});

describe('Treasury levels', () => {
  const at = (n: number, bridge = true) => { const s = newGame(0); s.stores = { treasury: n }; if (bridge) s.projects.push('bridge'); return treasuryCost(s); };
  it('take silver from level 6, gold from 11 and cut emeralds from 16', () => {
    expect(at(4).silverBar).toBeUndefined();
    expect(at(5).silverBar).toBe(3);
    expect(at(9).goldBar).toBeUndefined();
    expect(at(10).goldBar).toBe(2);
    expect(at(14).cutEmerald).toBeUndefined();
    expect(at(15)).toMatchObject({ silverBar: 6, goldBar: 3, cutEmerald: 1, stone: Math.ceil(TREASURY.cost.stone! * PRICE_RATIO ** 15) });
    expect(at(30).cutEmerald).toBe(3);
  });
  it("never ask for gold or emeralds before they can be had", () => {
    expect(at(20, false).goldBar).toBeUndefined();
    expect(at(20, false).cutEmerald).toBeUndefined();
  });
});

describe('Several levels at once (2026-12-16)', () => {
  const store = (): GameState => { const s = camp(); s.bank = { stone: 60, planks: 60, softwood: 60 }; return s; };
  it('looks ahead without changing anything', () => {
    const s = store(), before = JSON.stringify(s);
    const { list } = levelsAhead(s, 'store:ore', true);
    expect(list.length).toBeGreaterThan(2);
    expect(list.map((x) => x.n)).toEqual(list.map((_, i) => i + 1));
    expect(list[1].items.stone!).toBeGreaterThanOrEqual(list[0].items.stone!);
    expect(JSON.stringify(s)).toBe(before);
  });
  const start = (s: GameState, levels: number) => { const { list } = levelsAhead(s, 'store:ore', true); return startCrewGoal(s, 1, { act: 'store:ore', label: list[0].label, need: list[0].items, to: list[levels - 1].n }); };
  it('a hireling raises it that far, then goes back to their job', () => {
    const s = store();
    s.hirelings[0].job = { kind: 'gather', node: 'stone', phase: 'out', t: 0 } as never;
    expect(start(s, 3)).toBeNull();
    for (let i = 0; i < 3600 * 40 && s.hirelings[0].make; i += 10) { s.crowns = 100; s.hirelings[0].unpaid = false; tick(s, 10); }
    expect(s.storehouse.ore).toBe(3);
    expect(s.hirelings[0].make).toBeUndefined();
    expect(s.hirelings[0].job).toMatchObject({ kind: 'gather' });
  });
  it('building a level yourself moves them on to the next', () => {
    const s = store();
    start(s, 2);
    const cost = s.hirelings[0].make!.need;
    expect(upgradeStorehouse(s, 'ore')).toBeNull();
    dropGoal(s, 'store:ore');
    expect(s.hirelings[0].make!.need).not.toEqual(cost);
    expect(s.hirelings[0].make!.label).toBe('the ore crates level 2');
    s.bank = { stone: 500, planks: 500, softwood: 500 };
    expect(upgradeStorehouse(s, 'ore')).toBeNull();
    dropGoal(s, 'store:ore');
    expect(s.hirelings[0].make).toBeUndefined();
  });
  it('you can do it too, and stop where the next level is out of reach', () => {
    const s = newGame(0);
    s.buildings.sanctum = true;
    s.altarLevel = 0; s.xp.magic = 5000; // Magic 10 or so: one level only
    const { list, why } = levelsAhead(s, 'altarup', false);
    expect(list.length).toBeLessThan(10);
    expect(why).toBeTruthy();
  });
});
