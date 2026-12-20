// Potions a herbalist keeps stocked, scavenging, rite streaks and the crew's time left (2026-12-14).
import b64 from './fixtures/save-steel-24h.b64?raw';
import { describe, expect, it } from 'vitest';
import { POTION_FULL_H, POTION_HERBS_KEPT, POTION_LOW_H } from '../src/core/data';
import { have, payRite, potionSeconds, riteEffect, riteSize, setBuff, setRite, tick } from '../src/core/engine';
import { xpForLevel } from '../src/core/formulas';
import { crewEtas } from '../src/core/skillinfo';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { deserialize, newGame, type GameState } from '../src/core/state';
import { advance } from '../src/core/town';
import { hasHerbalist, keepPotion, scavengeArea } from '../src/core/trades';

function farm(lv = 35): GameState {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.projects.push('bridge'); // emberthyme grows past it
  s.buildings = { still: true, plot: true, sanctum: true };
  s.xp.herblore = xpForLevel(lv); s.xp.farming = xpForLevel(lv);
  s.crowns = 1e6; s.leadership = 2500;
  s.storehouse.farm = 10;
  s.found = ['bones', 'boarHide', 'wolfFang'];
  s.tools.hoe = { tier: 4, plus: 0 };
  s.beds = Array.from({ length: 4 }, () => ({ crop: 'emberthyme' as const, plantedAt: null, left: 0, owner: 1 }));
  s.hirelings = [{ id: 1, name: 'Ada Fenwick', story: '', job: { kind: 'chain', chain: 'herb', t: 0 }, pack: {}, unpaid: false }];
  return s;
}
const run = (s: GameState, hours: number, see?: () => void) => { for (let i = 0; i < hours * 60; i++) { advance(s, 60); see?.(); } };

describe('Keep stocked', () => {
  it('a herbalist scavenges one fang and brews Haste up to its hours, then goes back to plain doses', () => {
    const s = farm();
    s.bank.emberthyme = 60;
    expect(hasHerbalist(s)).toBe(true);
    keepPotion(s, 'haste', true);
    const steps = new Set<string>();
    let most = 0;
    run(s, 4, () => { steps.add(s.hirelings[0].step?.kind ?? ''); most = Math.max(most, potionSeconds(s, 'haste')); });
    expect(steps.has('scavenge')).toBe(true);
    expect(most).toBeGreaterThanOrEqual(POTION_FULL_H * 3600);
    expect(most).toBeLessThan((POTION_FULL_H + 2) * 3600); // a batch past it at most
    expect(have(s, 'wolfFang')).toBeLessThan(1.01); // no pile
    expect(have(s, 'doses')).toBeGreaterThan(0);
  });
  it('starts again only under the low mark, and leaves herbs for it when brewing plain doses', () => {
    const s = farm();
    s.beds = [];
    s.bank = { emberthyme: 30, wolfFang: 3, doses: 0 };
    s.potions = { haste: [0, (POTION_LOW_H + 1) * 2, 0, 0] };
    keepPotion(s, 'haste', true);
    run(s, 2);
    expect(potionSeconds(s, 'haste')).toBe((POTION_LOW_H + 1) * 3600); // off, so nothing used, and not low
    expect(have(s, 'emberthyme')).toBeGreaterThanOrEqual(POTION_HERBS_KEPT - 1);
  });
  it('only looks for what you have found, somewhere you can reach', () => {
    const s = farm();
    expect(scavengeArea(s, 'wolfFang')).toBe(3);
    expect(scavengeArea(s, 'goblinEar')).toBeNull(); // not found
    s.found!.push('goblinEar');
    s.projects = s.projects.filter((p) => p !== 'bridge');
    expect(scavengeArea(s, 'goblinEar')).toBeNull(); // no bridge to area 4
    expect(scavengeArea(s, 'berries')).toBeNull();
    s.tally.berries = 1;
    expect(scavengeArea(s, 'berries')).toBe(1);
  });
  it('a potion kept stocked stays on through a gap; any other switches off', () => {
    const s = farm();
    s.hirelings[0].unpaid = true;
    s.potions = { haste: [0, 0.01, 0, 0], harvest: [0, 0.01, 0, 0] };
    setBuff(s, 'haste', true); setBuff(s, 'harvest', true);
    keepPotion(s, 'haste', true);
    tick(s, 600);
    expect(s.buffs).toEqual({ haste: 0 });
  });
  it('all potions on: they stay on most of the time, for about a trip an hour or less', () => {
    const s = farm(40);
    s.tally.berries = 1;
    s.bank.emberthyme = 60; s.bank.marshmint = 20;
    for (const id of ['learning', 'harvest', 'haste', 'burden'] as const) keepPotion(s, id, true);
    run(s, 8);
    for (const id of ['learning', 'harvest', 'haste', 'burden'] as const) setBuff(s, id, true);
    let trips = 0, was = false, on = 0, n = 0;
    run(s, 24, () => {
      const out = s.hirelings[0].step?.kind === 'scavenge';
      if (out && !was) trips++;
      was = out; n++; on += (['learning', 'harvest', 'haste', 'burden'] as const).filter((id) => potionSeconds(s, id) > 0).length / 4;
    });
    console.log(`potions: ${trips} trips in 24 h, on ${(100 * on / n).toFixed(0)}% · drops ${JSON.stringify(Object.fromEntries(['berries', 'bones', 'wolfFang', 'boarHide'].map((k) => [k, s.bank[k as 'bones'] ?? 0])))} · doses ${have(s, 'doses').toFixed(0)}`);
    expect(on / n).toBeGreaterThan(0.8);
    expect(trips).toBeLessThan(48);
  });
});

describe('Rite streaks', () => {
  it('grow 0.2% a paid morning up to 2% (twice that for the Road), pause when unpaid, and start again with another rite', () => {
    const s = farm();
    s.xp.magic = xpForLevel(50); s.crowns = 1000;
    setRite(s, 'road');
    const base = riteSize(s, 'road');
    expect(riteEffect(s, 'road')).toBeCloseTo(base, 9);
    for (let i = 0; i < 4; i++) payRite(s);
    expect(riteEffect(s, 'road')).toBeCloseTo(base + 0.016, 9);
    s.crowns = 0; payRite(s);
    expect(riteEffect(s, 'road')).toBe(0);
    s.crowns = 5000;
    for (let i = 0; i < 20; i++) payRite(s);
    expect(riteEffect(s, 'road')).toBeCloseTo(base + 0.04, 9);
    setRite(s, 'plenty');
    expect(riteEffect(s, 'plenty')).toBeCloseTo(riteSize(s, 'plenty'), 9);
  });
});

describe('Time left on a hireling\'s item', () => {
  it('matches how long it takes', () => {
    const s = farm();
    s.bank = { emberthyme: 60, wolfFang: 3 };
    keepPotion(s, 'haste', true);
    for (let i = 0; i < 10; i++) advance(s, 60); // past sowing the plots
    const e = crewEtas(s).get(1)!;
    expect(e.next).toBe(false);
    let t = 0;
    while (potionSeconds(s, 'haste') < POTION_FULL_H * 3600 && t < 20_000) { advance(s, 60); t += 60; }
    expect(Math.abs(e.s - t)).toBeLessThanOrEqual(120);
  });
  it('is quick enough to work out on a phone', () => {
    const s = deserialize(new TextDecoder().decode(Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0))))!;
    const t0 = performance.now();
    const m = crewEtas(s);
    const ms = performance.now() - t0;
    console.log(`etas for ${s.hirelings.length} (${s.hirelings.map((h) => h.job?.kind).join()}): ${JSON.stringify([...m])} in ${ms.toFixed(0)} ms`);
    for (const h of s.hirelings) h.job = { kind: 'chain', chain: (['metal', 'wood', 'food', 'gather', 'craft'] as const)[h.id % 5], t: 0 };
    advance(s, 1200);
    const t1 = performance.now();
    const m2 = crewEtas(s);
    console.log(`trades ${s.hirelings.map((h) => h.aim).join()}: ${JSON.stringify([...m2])} in ${(performance.now() - t1).toFixed(0)} ms`);
    expect(ms).toBeLessThan(2000);
  });
  it('is left out for someone idle or unpaid', () => {
    const s = farm();
    s.hirelings[0].unpaid = true;
    expect(crewEtas(s).size).toBe(0);
  });
});
