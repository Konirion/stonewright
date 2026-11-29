import { expect, it } from 'vitest';
import { hint } from '../src/core/engine';
import { payWages } from '../src/core/hirelings';
import { newGame as freshGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

it('hints log every time their event happens (repeats collapse); wages and meals speak in character', () => {
  const s = newGame(0);
  hint(s, 'A hint.');
  hint(s, 'A hint.');
  expect(s.log[0]).toMatchObject({ msg: 'A hint.', hint: true, count: 2 });

  s.hirelings.push({ id: 1, name: 'Lio Stannard', story: '', job: null, pack: {}, unpaid: false });
  s.crowns = 0;
  payWages(s);
  expect(s.log[0].msg).toBe("Lio Stannard refuses to pick up a tool until they're paid.");

  s.buildings.kitchen = true;
  s.crowns = 100;
  payWages(s);
  expect(s.log.some((l) => l.msg === 'Lio Stannard ate at the Inn and grumbles about the prices.')).toBe(true);
  s.bank.shrimpHash = 1;
  payWages(s);
  expect(s.log.some((l) => l.hint && l.msg.includes('works harder after a proper meal'))).toBe(true);
  expect(s.log.some((l) => /×1\.5|points|%/.test(l.msg))).toBe(false); // no numbers spelled out
});
