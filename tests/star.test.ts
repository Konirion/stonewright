// The Masterwork's star, the slow late metals and the things that came with them (2026-12-15).
import { describe, expect, it } from 'vitest';
import { deserialize, newGame, serialize } from '../src/core/state';
import { METALS, type ItemId, RECIPES, NODES } from '../src/core/data';
import { gatherTime, have, nodeById, recipeById, recipeTime, setJob, tick } from '../src/core/engine';
import { DISCS, DISC_SPEED, deedDone, discDone, discLayer, discLock, discSeconds, newStar, partIn, wallMult } from '../src/core/star';
import { checkQuests, tally } from '../src/core/journal';
import { buyHeirloom, retire } from '../src/core/legacy';
import { advance, advanceAway } from '../src/core/town';
import { slotGates } from '../src/core/hirelings';
import type { GameState } from '../src/core/state';

const home = (): GameState => { const s = newGame(0); s.legacy.star = newStar(true); return s; };
const stock = (s: GameState, d: number) => { for (const p of DISCS[d].parts) s.bank[p.item] = p.qty; };

describe('the star', () => {
  it('every disc uses its own metal, and ten even layers', () => {
    DISCS.forEach((d, i) => {
      expect(d.metal).toBe(METALS[i].id);
      for (const p of d.parts) expect((p.qty / 10) % p.lot, `${d.name} ${p.item}`).toBe(0);
    });
    // The hours shown to the player: 13 for bronze up to 51 for orichalcum, about 215 in all.
    expect(Math.round(discSeconds(0) / 3600)).toBe(13);
    expect(Math.round(DISCS.reduce((a, _, i) => a + discSeconds(i), 0) / 3600)).toBeGreaterThan(205);
    expect(Math.round(DISCS.reduce((a, _, i) => a + discSeconds(i), 0) / 3600)).toBeLessThan(225);
  });

  it('is found when the old forge is relit, comes home on retiring, and stays', () => {
    const s = newGame(0);
    s.trials = METALS.slice(0, 7).map((m) => m.id);
    s.projects.push('oldForge');
    s.outposts[9] = { stock: {} } as never; s.bosses[9] = 1; s.tally.orichalcumOre = 500; s.discovered.push('orichalcumOre');
    s.tools.pickaxe.tier = 8;
    expect(s.legacy.star).toBeUndefined();
    for (let i = 0; i < 3; i++) checkQuests(s);
    if (!s.trials.includes('orichalcum')) throw new Error('the quest has new steps: finish them here');
    expect(s.legacy.star?.home).toBe(false);
    expect(discLock(s, 0)).toMatch(/Emberfall/);
    tally(s, 'boss:2', 50);
    expect(s.legacy.star!.deeds[1]).toBe(0); // deeds count once it's home
    const n = retire(s, 0);
    expect(n.legacy.star?.home).toBe(true);
    n.legacy.star!.in[0][0] = 500;
    expect(retire(n, 0).legacy.star!.in[0][0]).toBe(500);
    expect(deserialize(serialize(n))!.legacy.star!.in[0][0]).toBe(500);
  });

  it('older saves that relit the forge have it', () => {
    const s = newGame(0);
    s.trials = METALS.map((m) => m.id);
    expect(deserialize(serialize(s))!.legacy.star?.home).toBe(false);
    s.legacy.masterworkPaid = true;
    expect(deserialize(serialize(s))!.legacy.star?.home).toBe(true);
    expect(deserialize(serialize(newGame(0)))!.legacy.star).toBeUndefined();
  });

  it('works materials in a layer at a time, and nothing speeds it up', () => {
    const s = home();
    stock(s, 0);
    s.legacy.held = 500;
    setJob(s, { kind: 'star', disc: 0, t: 0 });
    tick(s, 300);
    expect(partIn(s, 0, 0)).toBe(100); // 3 s a bar
    expect(have(s, 'bronzeBar')).toBe(9900);
    expect(s.xp.smithing).toBeGreaterThan(0);
    tick(s, 1000 * 3 - 300 + 60);
    expect(partIn(s, 0, 0)).toBe(1000); // the first layer's bars are in: rivets next, ten at a time
    expect(partIn(s, 0, 1)).toBe(100);
    expect(discLayer(s, 0)).toBe(0);
    advanceAway(s, 3600); // and away
    expect(discLayer(s, 0)).toBeGreaterThanOrEqual(1);
  });

  it('the last layer waits for the deed; a finished disc makes its metal 5% faster', () => {
    const s = home();
    stock(s, 0);
    const before = recipeTime(s, recipeById('smelt-bronze'));
    setJob(s, { kind: 'star', disc: 0, t: 0 });
    tick(s, discSeconds(0) + 100);
    expect(discLayer(s, 0)).toBe(9);
    expect(discDone(s, 0)).toBe(false);
    expect(s.job).toBeNull();
    expect(discLock(s, 0)).toMatch(/last layer waits: catch 2,000 shrimp/);
    tally(s, 'frenzied:shrimp', 2500);
    expect(deedDone(s, 0)).toBe(true);
    setJob(s, { kind: 'star', disc: 0, t: 0 });
    tick(s, discSeconds(0) * 0.1 + 10);
    expect(discDone(s, 0)).toBe(true);
    expect(s.job).toBeNull();
    s.xp.smithing = 0;
    expect(before / recipeTime(s, recipeById('smelt-bronze'))).toBeCloseTo(1 + DISC_SPEED, 5);
    expect(recipeTime(s, recipeById('smelt-silver'))).toBe(recipeTime(home(), recipeById('smelt-silver')));
  });

  it('alone it stops when the materials run out; with a crew it waits for them', () => {
    const s = home();
    s.bank.bronzeBar = 3;
    setJob(s, { kind: 'star', disc: 0, t: 0 });
    tick(s, 60);
    expect(s.job).toBeNull();
    expect(s.log[0].msg).toMatch(/out of bronze bars/);
    s.hirelings.push({ id: 1, name: 'A', story: '', job: { kind: 'chain', chain: 'metal', t: 0 }, pack: {}, unpaid: false });
    setJob(s, { kind: 'star', disc: 0, t: 0 });
    tick(s, 60);
    expect(s.job?.kind).toBe('star');
    s.bank.bronzeBar = 10;
    tick(s, 35);
    expect(partIn(s, 0, 0)).toBeGreaterThan(8);
  });

  it('a storm or a fog counts once each', () => {
    const s = home();
    s.event = { id: 'storm', until: 100 } as never;
    tally(s, 'storm:4'); tally(s, 'storm:4');
    expect(s.legacy.star!.deeds[3]).toBe(1);
    s.event = { id: 'storm', until: 900 } as never;
    tally(s, 'storm:4');
    expect(s.legacy.star!.deeds[3]).toBe(2);
  });
});

describe('the late metals', () => {
  it('are slow with no Legacy, and fade to full speed by what you have earned, not what you hold', () => {
    const s = newGame(0);
    expect([1, 5, 6, 7, 9, 10].map((r) => wallMult(s, r))).toEqual([1, 1, 3, 5, 7, 10]);
    s.legacy.earned = 60; s.legacy.held = 0;
    expect(wallMult(s, 6)).toBe(1);
    expect(wallMult(s, 7)).toBe(3);
    s.legacy.earned = 300;
    expect([6, 7, 9, 10].map((r) => wallMult(s, r))).toEqual([1, 1, 1, 1]);
  });
  it('slow mining, smelting and forging, and nothing else', () => {
    const a = newGame(0), b = newGame(0);
    b.legacy.earned = 1000;
    const t = (s: GameState, id: string) => recipeTime(s, recipeById(id));
    expect(t(a, 'smelt-mithril') / t(b, 'smelt-mithril')).toBeCloseTo(3, 5);
    expect(t(a, 'forge-springs') / t(b, 'forge-springs')).toBeCloseTo(3, 5);
    expect(t(a, 'smelt-seam') / t(b, 'smelt-seam')).toBeCloseTo(10, 5);
    for (const r of RECIPES.filter((x) => x.rung < 6 || x.skill !== 'smithing')) expect(recipeTime(a, r), r.id).toBe(recipeTime(b, r));
    for (const n of NODES) expect(gatherTime(a, n) / gatherTime(b, n), n.id).toBeCloseTo(/^(mithril|adamantine|orichalcum|seam)Ore$/.test(n.item) ? wallMult(a, n.rung) : 1, 5);
    expect(gatherTime(a, nodeById('mithrilOre')) / gatherTime(b, nodeById('mithrilOre'))).toBeCloseTo(3, 5);
  });
});

describe('around them', () => {
  it('an heirloom bought during a run hands over its start at once', () => {
    const s = newGame(0);
    s.legacy.held = 1000; s.legacy.retirements = 1;
    s.legacy.lastCrew = [{ id: 0, name: 'Mara', story: '', job: null, pack: {}, unpaid: false, workHours: 40 }];
    const c = s.crowns;
    expect(buyHeirloom(s, 'inheritance')).toBeNull();
    expect(s.crowns).toBe(c + 500);
    expect(buyHeirloom(s, 'inheritance')).toBeNull();
    expect(s.crowns).toBe(c + 2000);
    expect(buyHeirloom(s, 'satchel')).toBeNull();
    expect(s.packId).toBe('satchel');
    expect(buyHeirloom(s, 'familyMap')).toBeNull();
    expect(s.discovered).toContain('bronzeOre');
    expect(buyHeirloom(s, 'keepHireling')).toBeNull();
    expect(s.hirelings.map((h) => h.name)).toEqual(['Mara']);
  });
  it('the project for a hiring slot has to be built again after retiring, and whoever is hired stays (a player saw the high pass ticked before building it)', () => {
    const old = newGame(0);
    old.trials.push('cobalt'); old.achievements.push('trial-cobalt');
    expect(slotGates(old, 3)[0].met).toBe(true);
    const s = retire(old, 0);
    expect(s.achievements).toContain('trial-cobalt');
    const label = () => slotGates(s, 3).find((g) => /high pass/i.test(g.label))!;
    expect(label()).toMatchObject({ met: false, label: 'Stabilise the high pass' });
    s.trials.push('cobalt');
    expect(label().met).toBe(true);
  });
  it('time passes normally with a star job', () => {
    const s = home();
    stock(s, 1);
    setJob(s, { kind: 'star', disc: 1, t: 0 });
    advance(s, 1200);
    expect(partIn(s, 1, 0)).toBe(240);
    const keys: ItemId[] = ['ironBar'];
    expect(have(s, keys[0])).toBe(6000 - 240);
  });
});
