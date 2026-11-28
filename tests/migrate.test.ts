import { expect, it } from 'vitest';
import { deserialize, newGame, serialize } from '../src/core/state';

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
