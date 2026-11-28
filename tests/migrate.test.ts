import { expect, it } from 'vitest';
import { deserialize, newGame as freshGame, serialize } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
/** These tests aren't about exploring: start with every spot already found. */
const newGame = (now = 0) => { const g = freshGame(now); g.discovered = [...ALL_DISCOVERIES]; return g; };

it('old saves: Steel ore becomes iron ore, and jobs at removed nodes are dropped', () => {
  const old = JSON.parse(serialize(newGame(0)));
  old.bank = { ironOre: 10, steelOre: 25, coal: 40 };
  old.job = { kind: 'gather', node: 'steelOre', phase: 'gather', t: 3 };
  old.hirelings = [{ id: 1, name: 'Ada Fenwick', story: '', pack: {}, unpaid: false, job: { kind: 'gather', node: 'steelOre', phase: 'out', t: 0 } }];
  delete old.projects; // saves from before town projects
  const s = deserialize(JSON.stringify(old))!;
  expect(s.bank).toEqual({ ironOre: 35, coal: 40 });
  expect(s.job).toBeNull();
  expect(s.hirelings[0].job).toBeNull();
  expect(s.projects).toEqual([]);
});
