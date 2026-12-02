// Secrets (2026-12-01): twelve in all, each with a small permanent effect, and an achievement for finding them all.
import { expect, it } from 'vitest';
import { SECRETS, gemMult, secretFound } from '../src/core/journal';
import { ACHIEVEMENTS } from '../src/core/hirelings';
import { shortcutChance } from '../src/core/engine';
import { newGame } from '../src/core/state';

it('there are twelve, and Keeper of Secrets counts them', () => {
  expect(Object.keys(SECRETS)).toHaveLength(12);
  const s = newGame(0);
  const a = ACHIEVEMENTS.find((x) => x.id === 'allSecrets')!;
  expect(a.progress(s)).toEqual([0, 12]);
  for (const id of Object.keys(SECRETS)) secretFound(s, id);
  expect(a.progress(s)).toEqual([12, 12]);
});

it('their effects are small and switch on once found', () => {
  const s = newGame(0);
  s.agility = 1e6;
  const gems = gemMult(s, 3, 'sapphire');
  const short = shortcutChance(s);
  secretFound(s, 'ringingStone');
  secretFound(s, 'owlOak');
  expect(gemMult(s, 3, 'sapphire')).toBeCloseTo(gems + 0.05, 6);
  expect(shortcutChance(s)).toBeCloseTo(short * 1.1, 6);
});

it('every secret has a lead, and the tab shows the next one in reach', async () => {
  const { SECRET_LEADS, nextSecretLead } = await import('../src/core/journal');
  expect(new Set(SECRET_LEADS.map((l) => l.id))).toEqual(new Set(Object.keys(SECRETS)));
  const s = newGame(0);
  expect(nextSecretLead(s)).toMatch(/quarry/); // the first one is always in reach
  secretFound(s, 'ringingStone');
  expect(nextSecretLead(s)).toBeNull(); // nothing else yet: no anvil, no oaks, no hills
  s.buildings.anvil = true;
  expect(nextSecretLead(s)).toMatch(/dawn/);
});

it('every secret says where it turns up, and remembers when you first saw it', () => {
  for (const sec of Object.values(SECRETS)) expect(sec.where.length).toBeGreaterThan(10);
  const s = newGame(0);
  s.time = 5000;
  secretFound(s, 'owlOak');
  s.time = 9000;
  secretFound(s, 'owlOak');
  expect(s.tally['secretAt:owlOak']).toBe(5000);
  expect(s.tally['secret:owlOak']).toBe(2);
});
