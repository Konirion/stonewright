// The player simulator (tests/sim, `npm run sim`) still plays the opening the way people do: a short game, so a change
// that stops a player getting anywhere fails here. Full games are run by hand.
import { expect, it } from 'vitest';
import { play } from './sim/player';
import { PROFILES } from './sim/profiles';

it('a simulated Regular player hires someone and reaches the Steel age inside 60 hours', () => {
  const r = play(PROFILES.regular, 1, { maxHours: 60 });
  expect(r.stuck).toBeNull();
  const marks = r.marks.map((m) => m.what);
  expect(marks).toContain('AGE First Forge');
  expect(marks).toContain('AGE Down the Vein');
  expect(marks).toContain('hireling 1');
  expect(r.idleShare).toBeLessThan(0.5); // about a third in the opening, where jobs are short
}, 60_000);
