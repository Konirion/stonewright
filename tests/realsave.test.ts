// A real save (exported 2026-11-29, v0.0.15, about 24.6 game hours, just into the Steel age).
// Every version must still load it, keep its progress, and run time and the estimates on it without breaking.
import { describe, expect, it } from 'vitest';
import b64 from './fixtures/save-steel-24h.b64?raw';
import { deserialize, serialize } from '../src/core/state';
import { level, tick } from '../src/core/engine';
import { forecast, jobRunway } from '../src/core/forecast';
import { hirelingOutput, playerJobs, trainingNow } from '../src/core/skillinfo';

const raw = new TextDecoder().decode(Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0)));
const load = () => deserialize(raw)!;
const finite = (o: Record<string, number | undefined>) => Object.entries(o).filter(([, v]) => v !== undefined && !Number.isFinite(v));

describe('A real save from the Steel age', () => {
  it('loads with its progress', () => {
    const s = load();
    expect(s).not.toBeNull();
    expect(level(s, 'mining')).toBe(28);
    expect(level(s, 'smithing')).toBe(18);
    expect(s.trials).toEqual(expect.arrayContaining(['bronze', 'iron']));
    expect(s.projects).toContain('blastFurnace');
    expect(s.hirelings).toHaveLength(1);
    expect(deserialize(serialize(s))).not.toBeNull();
  });

  it('runs 4 hours of time without NaNs or negative stock', () => {
    const s = load();
    const xp0 = { ...s.xp };
    tick(s, 4 * 3600);
    expect(finite(s.bank)).toEqual([]);
    expect(finite(s.xp)).toEqual([]);
    expect(Object.values(s.bank).every((v) => (v ?? 0) >= -1e-9)).toBe(true);
    expect(Number.isFinite(s.crowns)).toBe(true);
    for (const k of Object.keys(xp0) as (keyof typeof xp0)[]) expect(s.xp[k]).toBeGreaterThanOrEqual(xp0[k]);
  });

  it('gives sensible estimates', () => {
    const s = load();
    expect(jobRunway(s)).not.toBeNull();
    const t = trainingNow(s);
    expect(t.skill).toBe('smithing');
    expect(t.perHour).toBeGreaterThan(100);
    expect(hirelingOutput(s, 1).length).toBeGreaterThan(0);
    expect(playerJobs(s).length).toBeGreaterThan(10);
    const notes = forecast(s, 0);
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n) => Number.isFinite(n.at) && n.body.length > 0)).toBe(true);
    expect(notes.find((n) => n.tag === 'farm')?.body).toBe('Your flax is ready to harvest.');
  });
});

describe('Hints from the real save', () => {
  it('says once that armour waits for Defence, and which styles train it', async () => {
    const { autoEquip } = await import('../src/core/combat');
    const s = load();
    autoEquip(s);
    expect(s.log[0].msg).toBe('Your iron shield waits in the Storehouse until Defence 10. The Defensive and Controlled styles train Defence.');
    const n = s.log.length;
    autoEquip(s);
    expect(s.log.length).toBe(n);
    expect(s.tips).toContain('defence');
  });

  it('points out the applicant you can afford, once', async () => {
    const { hireLock, remindApplicant } = await import('../src/core/hirelings');
    const s = load();
    expect(hireLock(s)).toBe('Needs 1,000 crowns'); // 613 in the save: no reminder yet
    remindApplicant(s);
    expect(s.log[0].msg).not.toMatch(/still waiting/);
    s.crowns = 1000;
    remindApplicant(s);
    expect(s.log[0].msg).toBe('Pim Haddow is still waiting at the Inn, and you have the crowns to hire them.');
    remindApplicant(s);
    expect(s.log.filter((l) => l.msg.startsWith('Pim Haddow is still')).length).toBe(1);
  });

  it('with no room at home, you drop as you go and say so', async () => {
    const { setJob, itemCap } = await import('../src/core/engine');
    const s = load();
    s.hirelings = [];
    s.bank.ironOre = itemCap(s, 'ironOre')!;
    const lost = s.lostToCap;
    setJob(s, { kind: 'gather', node: 'ironOre', phase: 'out', t: 0 });
    tick(s, 1800);
    expect(s.log.some((l) => l.msg === "No room at home for a pack of iron ore: dropping as you go until there's room.")).toBe(true);
    expect(s.lostToCap).toBe(lost); // nothing carried home only to be left on the ground
  });
});
