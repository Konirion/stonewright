// Hireling trades (docs/PLAN_CREW_TRADES.md, 2026-12-14): a bundle of skills kept stocked, by priority and then the lowest.
import { describe, expect, it } from 'vitest';
import { xpForLevel } from '../src/core/formulas';
import { have, itemCap, pickFarmTask } from '../src/core/engine';
import { perk } from '../src/core/perks';
import { assign, hirelingJobs } from '../src/core/hirelings';
import { TRADES, defaultKeep, goalOf, keepOf, reserveOf, setKeep, setPriority, tradeItems, shareOf, tradeOf, tradeQueue, tradeStep } from '../src/core/trades';
import { deserialize, newGame, serialize, type GameState } from '../src/core/state';
import { advance, advanceAway, runTraders } from '../src/core/town';
import { statSnapshot } from '../src/core/stats';
import { projectHolds } from '../src/core/nudges';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { SKILLS } from '../src/core/data';

const HOUR = 3600;
function base(office = true, trials = ['bronze', 'iron']): GameState {
  const s = newGame(0);
  s.seed = 4;
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { furnace: true, anvil: true, sawpit: true, plot: true, kitchen: true, dock: true, bench: true };
  s.projects = ['smithy', 'blastFurnace', ...(office ? ['foreman'] : [])] as never;
  s.trials = trials;
  for (const k of SKILLS) s.xp[k.id] = xpForLevel(30);
  s.tools.pickaxe.tier = 3; s.tools.axe.tier = 3; s.tools.hoe.tier = 3;
  s.fishTools = ['net', 'rod'] as never;
  s.crowns = 1e6;
  s.beds = [];
  hire(s);
  return s;
}
const hire = (s: GameState) => s.hirelings.push({ id: s.hirelings.length + 1, name: `Ada${s.hirelings.length + 1} Fenwick`, story: '', job: null, pack: {}, unpaid: false });

describe('What a trade covers', () => {
  it('every gathering spot, recipe and meal is in one trade, and trades are offered before the office', () => {
    const s = base(false);
    expect(hirelingJobs(s).map((o) => o.id)).toEqual(expect.arrayContaining(TRADES.filter((t) => t.id !== 'magic').map((t) => `chain:${t.id}`)));
    expect(tradeOf('bronzeOre')).toBe('gather'); expect(tradeOf('bronzeBar')).toBe('metal');
    expect(tradeOf('planks')).toBe('wood'); expect(tradeOf('bricks')).toBe('wood'); expect(tradeOf('charcoal')).toBe('metal'); expect(tradeOf('shrimp')).toBe('food');
    expect(tradeOf('shrimpHash')).toBe('food'); expect(tradeOf('cord')).toBe('craft'); expect(tradeOf('boarHide')).toBeNull();
  });
  it('defaults: raw stores full, 100 made goods, 20 meals, and gear, gems and the newest metal left to you', () => {
    const s = base();
    expect(goalOf(s, 'stone')).toBe(itemCap(s, 'stone'));
    expect(keepOf(s, 'rivets')).toBe(100); expect(keepOf(s, 'shrimpHash')).toBe(20);
    expect(keepOf(s, 'bronzeWeapon')).toBe(0); expect(keepOf(s, 'silverJewelry')).toBe(0);
    expect(keepOf(s, 'steelBar')).toBe(0); expect(keepOf(s, 'hinges')).toBe(0); // the Steel age is the one you're in
    s.trials.push('steel');
    expect(keepOf(s, 'steelBar')).toBe(100); // a new age: the last one's metal is theirs now
  });
  it('an old save keeps its jobs, and a trade, amounts and priorities survive a save', () => {
    const s = base(false);
    expect(assign(s, 1, 'chain:metal')).toBeNull();
    setKeep(s, 'stone', 1e9); setKeep(s, 'rivets', 250); setPriority(s, 'rivets', 1);
    const back = deserialize(serialize(s))!;
    expect(back.hirelings[0].job).toEqual({ kind: 'chain', chain: 'metal', t: 0 });
    expect(back.projects).not.toContain('foreman'); // a trade isn't a make job: no free office
    expect(back.stock).toEqual({ stone: { keep: 'full' }, rivets: { keep: 250, pri: 1 } });
  });
});

describe('Choosing work', () => {
  it('high before medium before low, then the lowest share', () => {
    const s = base();
    s.bank = { stone: 150, clay: 20, bronzeOre: 100, rivets: 80 };
    expect(tradeQueue(s, 'gather').indexOf('clay')).toBeLessThan(tradeQueue(s, 'gather').indexOf('stone'));
    setPriority(s, 'stone', 1); setPriority(s, 'clay', -1);
    const q = tradeQueue(s, 'gather');
    expect(q[0]).toBe('stone');
    expect(q[q.length - 1]).toBe('clay');
  });
  it('a smith stocks everything on their own, and never rests for long', () => {
    const s = base();
    s.storehouse.ore = 0;
    assign(s, 1, 'chain:metal');
    s.bank.softwood = 200;
    advance(s, 200 * HOUR);
    for (const k of tradeQueue(s, 'metal')) expect(have(s, k) / goalOf(s, k), k).toBeGreaterThan(0.3);
    expect(have(s, 'rivets')).toBeGreaterThanOrEqual(90);
    expect(s.hirelings[0].step).not.toBeNull();
  });
  it('a high priority item is made first', () => {
    const s = base();
    setPriority(s, 'rivets', 1);
    assign(s, 1, 'chain:metal');
    for (let i = 0; i < 400 && have(s, 'rivets') < 100; i++) advance(s, 300);
    expect(have(s, 'rivets')).toBeGreaterThanOrEqual(100);
    expect(have(s, 'stone')).toBeLessThan(20); // nothing else was worked on yet
  });
  it('leaves half of what you keep alone when making something else', () => {
    const s = base();
    s.bank = { bronzeBar: 100 };
    setPriority(s, 'rivets', 1);
    setKeep(s, 'bronzeOre', 0); // no ore from them, so bars can't be topped up
    assign(s, 1, 'chain:metal');
    advance(s, 20 * HOUR);
    expect(have(s, 'rivets')).toBeGreaterThan(0);
    expect(have(s, 'bronzeBar')).toBeGreaterThanOrEqual(reserveOf(s, 'bronzeBar') - 2);
  });
  it('an amount of none is left to you', () => {
    const s = base();
    for (const k of tradeItems(s, 'wood')) setKeep(s, k, 0);
    assign(s, 1, 'chain:wood');
    advance(s, 5 * HOUR);
    expect(have(s, 'softwood') + have(s, 'planks')).toBe(0);
    expect(s.hirelings[0].step).toBeNull();
  });
  it('two in one trade work on different items', () => {
    const s = base();
    hire(s);
    assign(s, 1, 'chain:wood'); assign(s, 2, 'chain:wood');
    advance(s, 60);
    expect(s.hirelings[0].aim).toBeTruthy();
    expect(s.hirelings[1].aim).not.toBe(s.hirelings[0].aim);
  });
  it('before the office, what another trade makes has to be in the store', () => {
    const s = base(false);
    for (const k of tradeItems(s, 'wood')) if (k !== 'bricks') setKeep(s, k, 0);
    s.bank = { clay: itemCap(s, 'clay')!, softwood: itemCap(s, 'softwood')! }; // bricks also take charcoal, which is a smith's
    expect(tradeStep(s, s.hirelings[0], 'wood')).toBeNull();
    s.projects.push('foreman');
    expect(tradeStep(s, s.hirelings[0], 'wood')!.job).toMatchObject({ kind: 'craft', recipe: 'charcoal' });
  });
});

describe('Crops come first', () => {
  it('a cook on a fishing trip turns for home when a plot is ready, and replants it', () => {
    const s = base();
    s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }, { crop: 'potato', plantedAt: null, left: 0 }] as never;
    assign(s, 1, 'chain:food');
    advance(s, 600);
    expect(s.beds.every((b) => b.plantedAt !== null)).toBe(true); // sown before anything else
    let empty = 0; // seconds a plot stood ripe or bare over a day
    for (let t = 0; t < 24 * HOUR; t += 30) { advance(s, 30); if (pickFarmTask(s, 1, true)) empty += 30; }
    expect(have(s, 'potato') + have(s, 'shrimpHash')).toBeGreaterThan(0);
    expect(empty / (24 * HOUR)).toBeLessThan(0.15);
  });
  it('a full crop does not hold up the other plots', () => {
    const s = base();
    s.bank.potato = itemCap(s, 'potato')!;
    s.beds = [{ crop: 'potato', plantedAt: -1e9, left: 12 }, { crop: 'flax', plantedAt: -1e9, left: 12 }] as never;
    expect(pickFarmTask(s, 1, true)).toEqual({ bed: 1, task: 'harvest' });
  });
});

describe('Bosses still keep the crew out', () => {
  it('nothing from an unbeaten boss\'s area is worked on', () => {
    const s = base(true, ['bronze', 'iron', 'steel', 'titanium']);
    for (const k of SKILLS) s.xp[k.id] = xpForLevel(60);
    s.tools.pickaxe.tier = 5; s.tools.axe.tier = 5;
    s.projects.push('bridge');
    expect(defaultKeep(s, 'titaniumOre')).toBe(Infinity);
    expect(tradeItems(s, 'gather')).toContain('titaniumOre');
    expect(tradeQueue(s, 'gather')).not.toContain('titaniumOre');
    hire(s);
    setPriority(s, 'titaniumBar', 1);
    assign(s, 1, 'chain:gather'); assign(s, 2, 'chain:metal'); // nor does a smith fetch it for bars
    setPriority(s, 'titaniumOre', 1);
    advance(s, 30 * HOUR);
    expect(have(s, 'titaniumOre')).toBe(0);
    s.bosses[4] = 1;
    expect(tradeQueue(s, 'gather')[0]).toBe('titaniumOre');
    advance(s, 10 * HOUR);
    expect(have(s, 'titaniumOre')).toBeGreaterThan(0);
  });
});

describe('What a hireling grows in their own plots', () => {
  const sow = (s: GameState) => { advance(s, 1800); return s.beds.map((b) => b.crop); };
  const plots = (n: number) => Array.from({ length: n }, () => ({ crop: 'potato', plantedAt: null, left: 0, owner: 1 })) as never;
  it('counts what is already growing, so the plots are not all one crop', () => {
    const s = base();
    s.beds = plots(4);
    assign(s, 1, 'chain:food');
    expect(new Set(sow(s)).size).toBeGreaterThan(1);
  });
  it('each trade grows its own crops: a cook never sows flax, even with a crafter, and a crafter does (2026-12-14)', () => {
    const c = base();
    hire(c);
    c.beds = plots(3);
    c.bank = { potato: 100, wheat: 100, tomato: 100 };
    assign(c, 1, 'chain:food'); assign(c, 2, 'chain:craft');
    expect(sow(c)).not.toContain('flax');
    expect(sow(c)).not.toContain('hemp');
    c.beds = c.beds.map((b) => ({ ...b, owner: 2, plantedAt: null })) as never; // the crafter's plots now
    expect(sow(c)).toContain('flax');
  });
});

describe('Full crops (2026-12-16)', () => {
  const FOOD = ['potato', 'wheat', 'tomato'] as const;
  const mine = (crop: string, ripe = false) => ({ crop, plantedAt: ripe ? -1e9 : null, left: ripe ? 12 : 0, owner: 1 });
  const cook = (beds: unknown[]) => {
    const s = base();
    s.projects.push('bridge'); // tomatoes grow past it
    s.beds = beds as never;
    assign(s, 1, 'chain:food');
    for (const k of tradeItems(s, 'food')) if ((FOOD as readonly string[]).includes(k)) s.bank[k] = itemCap(s, k)!; else setKeep(s, k, 0);
    return s;
  };
  it('with everything full, sows a mix and leaves it standing ripe, with nothing lost', () => {
    const s = cook([mine('potato'), mine('potato'), mine('potato')]);
    advance(s, 48 * HOUR);
    expect(s.beds.every((b) => b.plantedAt !== null)).toBe(true);
    expect(new Set(s.beds.map((b) => b.crop)).size).toBe(3);
    expect(s.beds.reduce((a, b) => a + b.left, 0)).toBe(36);
    expect(s.lostToCap).toBe(0);
  });
  it('picks a standing crop when there is room for the whole pick, and wastes none', () => {
    const s = cook([mine('potato', true)]);
    s.bank.potato = itemCap(s, 'potato')! - 1;
    expect(pickFarmTask(s, 1, true)).toBeNull();
    s.bank.potato = itemCap(s, 'potato')! - 20;
    advance(s, HOUR);
    expect(have(s, 'potato')).toBeGreaterThan(itemCap(s, 'potato')! - 6);
    expect(s.beds[0].left).toBeGreaterThan(0);
    expect(s.beds[0].left).toBeLessThan(12);
    expect(s.lostToCap).toBe(0);
  });
  it('keeps to the amount you set', () => {
    const s = cook([mine('potato', true)]);
    s.bank.potato = 0;
    setKeep(s, 'potato', 10);
    advance(s, HOUR);
    expect(have(s, 'potato')).toBeGreaterThan(0);
    expect(have(s, 'potato')).toBeLessThanOrEqual(10);
  });
  it('sows the short crop even when a full one has a higher priority', () => {
    const s = cook([mine('potato')]);
    setPriority(s, 'potato', 1);
    s.bank.tomato = 0;
    advance(s, HOUR);
    expect(s.beds[0].crop).toBe('tomato');
  });
});

describe('Crew waste and waiting (2026-12-16)', () => {
  it('a hireling takes home only what fits', () => {
    const s = base();
    s.tools.pickaxe.tier = 3;
    s.bank.bronzeOre = itemCap(s, 'bronzeOre')! - 7;
    assign(s, 1, 'gather:bronzeOre');
    advance(s, 4 * HOUR);
    expect(have(s, 'bronzeOre')).toBeGreaterThan(itemCap(s, 'bronzeOre')! - 2);
    expect(s.lostToCap).toBe(0);
  });
  it('a cook does not throw fish away', () => {
    const s = base();
    assign(s, 1, 'chain:food');
    advance(s, 40 * HOUR);
    expect(s.stats.fish).toBeGreaterThan(50);
    expect(s.stats.lostByItem?.shrimp ?? 0).toBe(0);
    expect(s.stats.lostByItem?.salmon ?? 0).toBe(0);
  });
  it('a farmhand keeps the job while crops grow, and harvests them', () => {
    const s = base();
    s.beds = [{ crop: 'potato', plantedAt: null, left: 0 }] as never;
    assign(s, 1, 'farm');
    advance(s, 1800);
    expect(s.beds[0].plantedAt).not.toBeNull();
    expect(s.hirelings[0].job).toMatchObject({ kind: 'farm', resting: true });
    advance(s, 24 * HOUR);
    expect(have(s, 'potato')).toBeGreaterThan(30);
    expect(s.hirelings[0].job?.kind).toBe('farm');
  });
  it('a smith leaves your newest metal\'s bars alone: no pipes until you set an amount', () => {
    const s = base(true, ['bronze']);
    s.bank.ironBar = 60;
    assign(s, 1, 'chain:metal');
    advance(s, 20 * HOUR);
    expect(have(s, 'ironBar')).toBe(60);
    setKeep(s, 'pipes', 20);
    advance(s, 10 * HOUR);
    expect(have(s, 'pipes')).toBeGreaterThanOrEqual(20);
  });
  it('a trader leaves what the age project still takes', () => {
    const s = newGame(0); // the smithy takes stone
    const need = projectHolds(s).stone!;
    expect(need).toBeGreaterThan(0);
    Object.assign(s.storehouse, { ore: 10 });
    hire(s);
    s.hirelings[0].job = { kind: 'trade' } as never;
    s.bank.stone = itemCap(s, 'stone')!;
    for (let i = 0; i < 50; i++) { runTraders(s, false); expect(have(s, 'stone')).toBeGreaterThanOrEqual(need); s.bank.stone = itemCap(s, 'stone')!; }
    Object.assign(s.storehouse, { ore: 0 });
    s.bank.stone = itemCap(s, 'stone')!;
    const before = have(s, 'stone');
    runTraders(s, false);
    expect(have(s, 'stone')).toBeGreaterThanOrEqual(Math.min(before, need));
  });
});

describe('Herbalist and gatherer', () => {
  it('a herbalist grows herbs in their plots and brews doses, and the crafter no longer does', () => {
    const s = base();
    s.buildings.still = true;
    expect(tradeItems(s, 'craft')).not.toContain('doses');
    expect(tradeItems(s, 'food')).not.toContain('glimmerleaf');
    s.beds = Array.from({ length: 3 }, () => ({ crop: 'potato', plantedAt: null, left: 0, owner: 1 })) as never;
    assign(s, 1, 'chain:herb');
    advance(s, 24 * HOUR);
    expect(have(s, 'doses')).toBeGreaterThan(20);
    expect(s.beds.every((b) => ['glimmerleaf', 'marshmint', 'emberthyme'].includes(b.crop))).toBe(true);
  });
  it('a gatherer keeps the raw stores full and makes nothing; a smith fetches only what they need', () => {
    const s = base();
    assign(s, 1, 'chain:gather');
    advance(s, 60 * HOUR);
    for (const k of ['stone', 'softwood', 'clay'] as const) expect(have(s, k), k).toBeGreaterThan(50);
    expect(have(s, 'planks') + have(s, 'bronzeBar') + have(s, 'charcoal')).toBe(0);
    const m = base();
    assign(m, 1, 'chain:metal');
    advance(m, 60 * HOUR);
    expect(have(m, 'bronzeBar')).toBeGreaterThan(50);
    expect(have(m, 'bronzeOre')).toBeLessThan(itemCap(m, 'bronzeOre')! * 0.75);
    expect(have(m, 'stone')).toBe(0);
  });
});

describe('Perks build up and fade', () => {
  it('nothing at first, all of it after a day of work, and gone soon after they leave', () => {
    const s = base();
    assign(s, 1, 'chain:metal');
    advance(s, 60);
    expect(perk(s, 'metal')).toBeLessThan(0.001); // a minute in the trade gives nothing
    advance(s, 12 * HOUR);
    expect(perk(s, 'metal')).toBeCloseTo(0.025, 2);
    advance(s, 14 * HOUR);
    expect(perk(s, 'metal')).toBeCloseTo(0.05, 4);
    assign(s, 1, 'chain:wood');
    advance(s, HOUR);
    expect(perk(s, 'metal')).toBe(0); // it only counts while they're in the trade
    expect(perk(s, 'wood')).toBe(0); // and the old one has to fade first
    assign(s, 1, 'chain:metal');
    advance(s, 60);
    expect(perk(s, 'metal')).toBeCloseTo(0.05 * (14 / 24), 2); // an hour away cost ten
  });
  it('two in one trade count once, and an unpaid one does not count', () => {
    const s = base();
    hire(s);
    for (const h of s.hirelings) { h.job = { kind: 'chain', chain: 'craft', t: 0 }; h.perk = { t: 'craft', h: 24 }; }
    expect(perk(s, 'craft')).toBeCloseTo(0.05);
    for (const h of s.hirelings) h.unpaid = true;
    expect(perk(s, 'craft')).toBe(0);
  });
});

describe('Turns: one busy item never holds up the rest', () => {
  it('a gatherer still fills the other stores while ore and coal are used as fast as they arrive', () => {
    const s = base();
    assign(s, 1, 'chain:gather');
    const others = ['stone', 'clay', 'softwood'] as const;
    for (let m = 0; m < 48 * 60; m++) {
      s.bank.bronzeOre = 0; s.bank.ironOre = 0; s.bank.coal = 0; // a smith who burns the lot
      advance(s, 60);
      s.crowns = 1e6;
    }
    for (const k of others) expect(shareOf(s, k), k).toBeGreaterThan(0.5);
  });
  it('four hours away take well under a second with a full crew', () => {
    const s = base();
    for (let i = 0; i < 4; i++) hire(s);
    s.hirelings.forEach((h, i) => assign(s, h.id, `chain:${['gather', 'metal', 'wood', 'food', 'craft'][i]}`));
    const t = performance.now();
    advance(s, 4 * HOUR);
    const ms = performance.now() - t;
    console.log('AWAY ms', Math.round(ms));
    expect(ms).toBeLessThan(3000);
  });
});

describe('The Order Book: goods for orders (2026-12-14)', () => {
  const DAY = 2 * 3600;
  function withOrder(item: string, qty: number, extra: object = {}): GameState {
    const s = base(true, ['bronze', 'iron', 'steel']);
    hire(s);
    s.hirelings[0].job = { kind: 'chain', chain: 'metal', t: 0 } as never;
    s.hirelings[1].job = { kind: 'trade', t: 0 } as never;
    s.research = ['ledgers', 'orderBook'];
    s.makeOrders = true;
    s.bank = { ironBar: 100, bronzeBar: 100, rivets: 100, nails: 100, leather: 100, cord: 100, planks: 100 };
    s.board = { ...s.board, unlocked: true, refreshIdx: 0, list: [{ id: 1, item, qty, reward: 100, until: Math.ceil(DAY), ...extra }] } as never;
    return s;
  }
  const next = (s: GameState) => { const st = tradeStep(s, s.hirelings[0], 'metal'); return { aim: s.hirelings[0].aim, order: s.hirelings[0].order, st }; };
  it('a smith makes iron helms from bars in stock, only as many as ordered', () => {
    const s = withOrder('ironHelm', 3);
    const r = next(s);
    expect(r.aim).toBe('ironHelm');
    expect(r.order).toBe(3);
    expect(r.st!.goal).toEqual({ item: 'ironHelm', qty: 3 });
    s.bank.ironHelm = 3;
    expect(next(s).aim).not.toBe('ironHelm');
    expect(s.hirelings[0].order).toBeUndefined();
  });
  it('needs the research, the switch, a working trader and the category', () => {
    const tries: ((s: GameState) => void)[] = [
      (s) => { s.research = ['ledgers']; }, (s) => { s.makeOrders = undefined; }, (s) => { s.hirelings[1].job = null; },
      (s) => { s.hirelings[1].unpaid = true; }, (s) => { s.tradeFill = ['food']; },
    ];
    for (const f of tries) { const s = withOrder('ironHelm', 3); f(s); expect(next(s).aim).not.toBe('ironHelm'); }
  });
  it("leaves half of what you keep, never fetches for an order, and leaves the newest metal and bounties to you", () => {
    const s = withOrder('ironHelm', 3);
    s.bank.ironBar = 50; // half of the 100 kept
    expect(next(s).aim).not.toBe('ironHelm');
    expect(next(withOrder('titaniumHelm', 1)).aim).not.toBe('titaniumHelm');
    expect(next(withOrder('ironHelm', 3, { special: true })).aim).not.toBe('ironHelm');
    expect(next(withOrder('ironHelm', 3, { bounty: { area: 1, kills: 1, start: 0 } })).aim).not.toBe('ironHelm');
  });
  it("does not start an order it can't finish in time, or take one another trade makes", () => {
    const s = withOrder('ironHelm', 3);
    s.board.list[0].until = 0; // down now
    expect(next(s).aim).not.toBe('ironHelm');
    expect(next(withOrder('rope', 2)).aim).not.toBe('rope');
  });
  it('high priority items that are short come first', () => {
    const s = withOrder('ironHelm', 3);
    s.bank.bronzeOre = 500; s.bank.charcoal = 500; s.bank.bronzeBar = 5;
    setPriority(s, 'bronzeBar', 1);
    expect(next(s).aim).toBe('bronzeBar');
  });
  it('works through time: the smith makes them, the trader hands them in while away', () => {
    const s = withOrder('ironHelm', 3);
    s.job = null;
    advance(s, 1800);
    expect(have(s, 'ironHelm')).toBe(3);
  });
});

it('counts each trade\'s working and resting time for the stats (2026-12-16)', () => {
  const s = base();
  hire(s); hire(s);
  assign(s, 1, 'chain:gather'); assign(s, 2, 'chain:magic'); s.hirelings[2].job = { kind: 'trade' } as never;
  for (const k of tradeItems(s, 'gather')) s.bank[k] = itemCap(s, k)!;
  advance(s, HOUR);
  expect(s.stats.crewJobs!.gather.rest).toBeCloseTo(HOUR, 0); // every store is full
  for (const k of tradeItems(s, 'gather')) s.bank[k] = 0;
  advance(s, HOUR);
  const g = s.stats.crewJobs!.gather;
  expect(g.work).toBeGreaterThan(HOUR * 0.9);
  expect(g.work + g.rest).toBeCloseTo(2 * HOUR, 0);
  expect(s.stats.crewJobs!.trader.work).toBeCloseTo(2 * HOUR, 0);
  const snap = statSnapshot(s);
  expect(snap.crewJobs.gatherRest).toBeCloseTo(1, 0);
  expect(Object.keys(snap.crewJobs).every((k) => /^[a-zA-Z0-9]{1,30}$/.test(k))).toBe(true); // the server drops any other key
});

it('counts what traders fill, sell and miss for the stats (2026-12-20)', () => {
  const away = (change: (s: GameState) => void = () => {}) => {
    const s = base();
    s.hirelings[0].job = { kind: 'trade', t: 0 } as never;
    s.board.unlocked = true; s.made = ['ironHelm'] as never; s.board.refreshIdx = 0; s.wageDay = 0; s.crowns = 100; s.job = null;
    s.bank.ironHelm = 3;
    s.board.list = [{ id: 900, item: 'ironHelm', qty: 3, reward: 50, until: 9 } as never];
    change(s);
    advanceAway(s, 1800); // evening, morning, evening
    return { s, t: s.stats.trader!, snap: statSnapshot(s).trader };
  };
  const full = away((s) => { s.bank.bronzeOre = itemCap(s, 'bronzeOre')!; });
  expect(full.snap.orders).toBe(1);
  expect(full.t.orderCrowns).toBeGreaterThanOrEqual(50);
  expect(full.t.turns).toBe(3);
  expect(full.t.loads).toBe(1); // after one load the store isn't full any more
  expect(full.t.goods).toBeGreaterThan(0);
  expect(full.snap.saleCrowns).toBe(Math.round(full.s.stats.traderCrowns!));
  expect(Object.keys(full.snap).every((k) => /^[a-zA-Z0-9]{1,30}$/.test(k))).toBe(true); // the server drops any other key
  const down = (more: object) => (s: GameState) => { Object.assign(s.board.list[0], { until: 0.1, rush: true }, more); }; // comes down at the first evening
  expect(away(down({ special: true })).t.missSpecial).toBe(1);
  expect(away((s) => { down({})(s); s.tradeFill = ['food']; }).t.missKind).toBe(1);
  expect(away(down({})).t.missLate).toBe(1);
  const playing = base();
  playing.hirelings[0].job = null;
  advance(playing, 1800);
  expect(playing.stats.trader).toBeUndefined(); // nothing without a trader
});

it('a smith with no leather leaves the platebodies and makes something else (2026-12-16)', () => {
  const s = base();
  assign(s, 1, 'chain:metal');
  setKeep(s, 'steelBody', 5);
  Object.assign(s.bank, { steelBar: 200, ironBar: 200, bronzeBar: 200 });
  delete s.bank.leather; delete s.bank.boarHide;
  advance(s, 4 * HOUR);
  expect(have(s, 'steelBody')).toBe(0);
  expect(have(s, 'rivets') + have(s, 'nails')).toBeGreaterThan(0);
  s.bank.leather = 60; // they leave half of the 100 the crew keeps
  advance(s, 12 * HOUR);
  expect(have(s, 'steelBody')).toBe(5);
  expect(have(s, 'leather')).toBe(50);
});
