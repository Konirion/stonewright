import { describe, expect, it } from 'vitest';
import { addXp, gatherTime, itemCap, level, nodeById } from '../src/core/engine';
import { buildStrongroom, buyHeirloom, keepBook, keepBookCost, legacyBonus, legacyXp, retire, retireLock, retirePoints, strongroomKeeps } from '../src/core/legacy';
import { hireFee } from '../src/core/hirelings';
import { storageCap, xpForLevel } from '../src/core/formulas';
import { deserialize, newGame as freshGame, serialize } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

function midRun() {
  const s = newGame(0);
  s.trials = ['bronze', 'iron'];
  for (const k of ['mining', 'smithing', 'woodcutting', 'construction'] as const) s.xp[k] = xpForLevel(40);
  s.diaries = [1];
  s.achievements = ['firstDeal', 'trial-bronze', 'trial-iron', 'builder', 'employer'];
  s.secrets = ['ghostLight'];
  s.research = ['almanac', 'whetstones'];
  s.bank = { ironBar: 50, coal: 100, bronzeWeapon: 3 };
  s.crowns = 9999;
  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: null, pack: {}, unpaid: false, workHours: 50 });
  return s;
}

describe('Retirement', () => {
  it('opens in the Cobalt age and pays √(XP / 5,000) + more for later ages + diaries + 1 per 5 achievements', () => {
    expect(retireLock(newGame(0))).toMatch(/island ferry/);
    const s = midRun();
    expect(retireLock(s)).toMatch(/island ferry/); // two ages in: too early on a first run
    s.legacy.retirements = 1;
    expect(retireLock(s)).toBeNull(); // after a first retirement, any time
    s.legacy.retirements = 0;
    const p = retirePoints(s);
    expect(p.xp).toBe(Math.floor(Math.sqrt((4 * xpForLevel(40)) / 5000)));
    expect(p.ages).toBe(2); // Bronze and Iron: 1 each
    s.trials.push('steel', 'titanium');
    expect(retireLock(s)).toBeNull();
    expect(retirePoints(s).ages).toBe(7);
    s.trials.push('cobalt', 'mithril', 'adamantine');
    expect(retirePoints(s).ages).toBe(38); // a long run: later ages are worth much more
    expect(p.diaries).toBe(1);
    expect(p.achievements).toBe(1);
  });

  it('pays a run the same after its save is converted to the new last levels (2026-12-19)', () => {
    const s = midRun();
    s.xp.mining = 10e6; s.xp.smithing = 1.1e6; // 99 and 88 on the old curve
    const sum = Object.values(s.xp).reduce((a, x) => a + x, 0);
    const raw = JSON.parse(serialize(s)); delete raw.xpV;
    const back = deserialize(JSON.stringify(raw))!;
    expect([level(back, 'mining'), level(back, 'smithing')]).toEqual([99, 88]);
    expect(retirePoints(back).xp).toBe(Math.floor(Math.sqrt(sum / 5000)));
    expect(deserialize(serialize(back))!.xp).toEqual(back.xp); // only once
  });

  it('resets the run but keeps Legacy, diaries, secrets, achievements and the calendar', () => {
    const s = midRun();
    s.time = 5000;
    const pts = retirePoints(s).total;
    const n = retire(s, 0);
    expect(n.legacy.held).toBe(pts);
    expect(n.legacy.retirements).toBe(1);
    expect(n.xp.mining).toBe(0);
    expect(n.crowns).toBe(0);
    expect(n.trials).toEqual([]);
    expect(n.hirelings).toEqual([]);
    expect(n.diaries).toEqual([1]);
    expect(n.secrets).toEqual(['ghostLight']);
    expect(n.achievements).toHaveLength(5);
    expect(n.time).toBe(5000);
    // Diaries and achievements already paid out don't pay again.
    n.trials = ['bronze', 'iron'];
    expect(retirePoints(n).diaries).toBe(0);
    expect(retirePoints(n).achievements).toBe(0);
  });

  it('held Legacy: 3.2% × √held action speed, 2% storage and 1% XP; spending it lowers the bonus', () => {
    const s = newGame(0);
    const slow = gatherTime(s, nodeById('stone'));
    s.legacy.held = 25;
    expect(legacyBonus(s)).toBeCloseTo(0.16, 9);
    expect(slow / gatherTime(s, nodeById('stone'))).toBeCloseTo(1.16, 9);
    s.xp.mining = xpForLevel(30);
    const x0 = s.xp.mining;
    addXp(s, 'mining', 100);
    expect(s.xp.mining - x0).toBeCloseTo(105, 6); // 1% × √25
    expect(itemCap(s, 'stone')).toBe(Math.floor(storageCap(s.storehouse.ore) * 1.1)); // 2% × √25
    expect(buyHeirloom(s, 'satchel')).toBeNull();
    expect(s.legacy.held).toBe(17);
    expect(legacyBonus(s)).toBeLessThan(0.16);
  });

  it('kept books cost more for deeper research and are known at the start of every run', () => {
    expect(keepBookCost('almanac')).toBe(2); // tier 1
    expect(keepBookCost('ledgers')).toBe(6); // tier 2
    expect(keepBookCost('surveying')).toBe(18); // tier 3
    expect(keepBookCost('deepCharts')).toBe(54); // tier 4: two or three full runs of saving
    const s = midRun();
    s.legacy.held = 10;
    expect(keepBook(s, 'bellows')).toMatch(/Study it first/);
    expect(keepBook(s, 'almanac')).toBeNull();
    const n = retire(s, 0);
    expect(n.research).toEqual(['almanac']);
    const m = retire({ ...n, trials: ['bronze', 'iron'] }, 0);
    expect(m.research).toEqual(['almanac']);
  });

  it('heirlooms: a starting Satchel, a loyal hand who keeps their level, a free first hire', () => {
    const s = midRun();
    s.legacy.held = 40;
    expect(buyHeirloom(s, 'satchel')).toBeNull();
    expect(buyHeirloom(s, 'keepHireling')).toBeNull();
    expect(buyHeirloom(s, 'freeHire')).toBeNull();
    const n = retire(s, 0);
    expect(n.packId).toBe('satchel');
    expect(n.hirelings).toHaveLength(1);
    expect(n.hirelings[0].workHours).toBe(50);
    n.applicant = { name: 'Quill Ambry', story: '', slot: 1 };
    expect(hireFee(n)).toBe(0);
  });

  it('the Strongroom keeps bars and parts first, then raw items, but never gear', () => {
    const s = midRun();
    s.legacy.held = 20; // the deed is 15
    buyHeirloom(s, 'strongroom');
    s.trials.push('steel', 'titanium');
    s.crowns = 1e6;
    Object.assign(s.bank, { bearings: 100, exoticPlanks: 100, firebricks: 100 });
    expect(buildStrongroom(s)).toBeNull();
    const keeps = strongroomKeeps(s);
    expect(keeps.bronzeWeapon).toBeUndefined();
    expect(Object.values(keeps).reduce((a, b) => a + (b ?? 0), 0)).toBeLessThanOrEqual(50);
    expect(Object.values(keeps).reduce((a, b) => a + (b ?? 0), 0)).toBe(50); // a small start: the most valuable bars and parts first
    expect(keeps.bearings).toBeGreaterThan(0);
    const n = retire(s, 0);
    expect(n.strongroom).toBe(1); // the building stays
    expect(n.bank.ironBar).toBe(keeps.ironBar);
    expect(n.bank.bearings).toBe(keeps.bearings);
  });

  it('a skill at 99 is a mastery: 10% faster XP in that skill from then on, and 0.5% in every skill', () => {
    const s = newGame(0);
    s.xp.mining = xpForLevel(99) - 1;
    addXp(s, 'mining', 10);
    expect(s.legacy.masteries).toEqual(['mining']);
    const n = retire({ ...s, trials: ['bronze', 'iron'] }, 0);
    expect(n.legacy.masteries).toEqual(['mining']);
    n.xp.mining = xpForLevel(30);
    n.xp.smithing = xpForLevel(30);
    const m0 = n.xp.mining, s0 = n.xp.smithing;
    addXp(n, 'mining', 100);
    addXp(n, 'smithing', 100);
    const bonus = 1 + legacyXp(n); // held Legacy's small XP bonus
    expect((n.xp.mining - m0) / bonus).toBeCloseTo(100 * 1.1 * 1.005, 6);
    expect((n.xp.smithing - s0) / bonus).toBeCloseTo(100 * 1.005, 6);
  });
});

describe('Heirloom levels', () => {
  it('each level costs more and does more: a better bag, more plots then good soil, free hires, two loyal hands', async () => {
    const { heirloomLevel, heirloomNextCost, goodSoil } = await import('../src/core/legacy');
    const s = newGame(0);
    s.legacy.held = 1000;
    for (let i = 0; i < 4; i++) expect(buyHeirloom(s, 'satchel')).toBeNull();
    expect(buyHeirloom(s, 'satchel')).toBe('Top level');
    expect(s.legacy.held).toBe(1000 - (8 + 14 + 22 + 32));
    for (let i = 0; i < 4; i++) buyHeirloom(s, 'extraBed');
    expect(goodSoil(s)).toBe(2); // 2 more at harvest
    buyHeirloom(s, 'keepHireling'); buyHeirloom(s, 'keepHireling');
    expect(heirloomLevel(s, 'keepHireling')).toBe(2);
    buyHeirloom(s, 'freeHire'); buyHeirloom(s, 'freeHire');
    expect(heirloomNextCost(s, 'freeHire')).toBe(22);
    s.trials.push('titanium');
    s.hirelings = [1, 2, 3].map((id) => ({ id, name: `Hand ${id}`, story: '', job: null, pack: {}, unpaid: false, workHours: id * 10 }));
    const n = retire(s, 0);
    expect(n.packId).toBe('packFrame');
    expect(n.carts).toBe(1);
    expect(n.hirelings.map((h) => h.name)).toEqual(['Hand 3', 'Hand 2']); // the two who worked longest
  });

  it('old saves: an heirloom in the list counts as level 1', async () => {
    const { heirloomLevel } = await import('../src/core/legacy');
    const s = newGame(0);
    s.legacy.heirlooms = ['satchel'];
    expect(heirloomLevel(s, 'satchel')).toBe(1);
  });
});

describe('Heirlooms that give a better start, not more speed', () => {
  it('deep cellars and a bigger yard make every store bigger', async () => {
    const { itemCap } = await import('../src/core/engine');
    const { storageCap } = await import('../src/core/formulas');
    const s = newGame(0);
    const base = itemCap(s, 'stone')!;
    s.legacy.held = 20; // exactly the two first levels, so no held Legacy is left to add its own storage
    buyHeirloom(s, 'cellars'); buyHeirloom(s, 'yard');
    expect(itemCap(s, 'stone')).toBe(Math.floor((storageCap(s.storehouse.ore) + 25) * 1.1));
    expect(itemCap(s, 'stone')!).toBeGreaterThan(base);
  });

  it("masons' marks cut the Strongroom's materials, not its crowns", async () => {
    const { strongroomCost } = await import('../src/core/legacy');
    const s = newGame(0);
    const plain = strongroomCost(2, s);
    s.legacy.held = 1000;
    buyHeirloom(s, 'masons'); buyHeirloom(s, 'masons');
    const cut = strongroomCost(2, s);
    expect(cut.crowns).toBe(plain.crowns);
    expect(cut.items.bearings!).toBeLessThan(plain.items.bearings! * 0.65);
  });

  it('the family map starts you explored, with the Agility; an inheritance starts you with crowns', async () => {
    const s = newGame(0);
    s.trials.push('bronze', 'iron', 'steel', 'titanium');
    s.legacy.held = 1000;
    buyHeirloom(s, 'familyMap'); buyHeirloom(s, 'inheritance'); buyHeirloom(s, 'inheritance');
    const n = retire(s, 0);
    expect(n.discovered).toEqual(expect.arrayContaining(['ironOre', 'coal', 'salmon']));
    expect(n.discovered).not.toContain('titaniumOre'); // the coast is level 2
    expect(n.agility).toBeGreaterThan(0);
    expect(n.crowns).toBe(2000);
  });
});

describe('Heirlooms revised for trades, stages and the purse (2026-12-15)', () => {
  const rich = () => { const s = newGame(0); s.legacy.held = 1000; return s; };

  it('an inheritance fits in your purse, with the usual room left for orders', async () => {
    const { PURSE_BASE, purseCap } = await import('../src/core/engine');
    const s = rich();
    for (let i = 0; i < 3; i++) expect(buyHeirloom(s, 'inheritance')).toBeNull();
    expect(s.crowns).toBe(6000);
    expect(purseCap(s) - s.crowns).toBe(PURSE_BASE);
    s.stores = { treasury: 1 };
    expect(purseCap(s)).toBe(PURSE_BASE * 1.25 + 6000); // the Treasury doesn't multiply it
  });

  it('a loyal hand takes no wage until the smithy is built', async () => {
    const { payWages, wageFor } = await import('../src/core/hirelings');
    const s = rich();
    s.legacy.lastCrew = [{ id: 0, name: 'Ada', story: '', job: null, pack: {}, unpaid: false, workHours: 100 }];
    buyHeirloom(s, 'keepHireling');
    s.crowns = 0;
    payWages(s);
    expect(s.hirelings[0].unpaid).toBe(false);
    s.trials.push('bronze');
    expect(wageFor(s, s.hirelings[0])).toBeGreaterThan(0);
    payWages(s);
    expect(s.hirelings[0].unpaid).toBe(true);
  });

  it('a family plot bought once the Farm is built is dug there and then', () => {
    const s = rich();
    s.buildings.plot = true;
    s.beds = [1, 2, 3].map(() => ({ crop: 'potato' as const, plantedAt: null, left: 0 }));
    for (let i = 0; i < 4; i++) buyHeirloom(s, 'extraBed');
    expect(s.beds).toHaveLength(6); // three more; the fourth level is good soil
  });

  it('pays through the whole run: carry, trips, wages, orders, works and your crew', async () => {
    const { packCapacity, hirelingRateFor, speedFor } = await import('../src/core/engine');
    const { areaTripMult } = await import('../src/core/journal');
    const { dailyWage, wageFor } = await import('../src/core/hirelings');
    const { familyTeaching, heirloomOrders } = await import('../src/core/legacy');
    const { worksRate } = await import('../src/core/works');
    const { PACKS } = await import('../src/core/data');
    const s = rich();
    s.works = { 'crew-1': { level: 1, on: true } };
    const works = worksRate(s, 'crew-1'), trips = areaTripMult(s, 5);
    for (const id of ['satchel', 'familyMap', 'freeHire', 'inheritance', 'yard', 'familyWay']) while (buyHeirloom(s, id) === null);
    s.carts = 0; s.cartHolders = [];
    expect(packCapacity(s)).toBe(Math.floor(PACKS.find((p) => p.id === 'packFrame')!.carry * 1.16));
    expect(areaTripMult(s, 5)).toBeCloseTo(trips - 0.08);
    expect(wageFor(s, { id: 1, name: '', story: '', job: null, pack: {}, unpaid: false })).toBe(Math.round(dailyWage(s) * 0.8));
    expect(heirloomOrders(s)).toBeCloseTo(0.09);
    expect(worksRate(s, 'crew-1')).toBeCloseTo(works * 1.45);
    expect(familyTeaching(s)).toBeCloseTo(0.1);
    expect(hirelingRateFor(s, { kept: true })).toBeCloseTo(hirelingRateFor(s, {}) + 0.05);
    s.legacy.held = 0;
    const before = speedFor(s, 'mining');
    s.legacy.held = 1000;
    while (buyHeirloom(s, 'masons') === null);
    s.legacy.held = 0;
    expect(speedFor(s, 'mining')).toBeCloseTo(before); // no age finished yet
    s.trials.push('bronze', 'iron', 'steel', 'titanium', 'lastSeam');
    expect(speedFor(s, 'mining')).toBeCloseTo(before * 1.06, 2); // four ages at 1.5%
  });

  it("the family plot's plots are on top of the ones you can dig", async () => {
    const { bedLock, bedPrice } = await import('../src/core/engine');
    const { bedCost } = await import('../src/core/data');
    const s = rich();
    for (let i = 0; i < 3; i++) buyHeirloom(s, 'extraBed');
    s.buildings.plot = true;
    s.beds = Array.from({ length: 6 }, () => ({ crop: 'potato' as const, plantedAt: null, left: 0 }));
    expect(bedLock(s)).toBe('Next plot at Farming 8');
    expect(bedPrice(s)).toEqual(bedCost(3));
  });
});
