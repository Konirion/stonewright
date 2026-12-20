// Every button's data-act goes through one switch in main.ts. Two cases with the same name means the second never runs
// (2026-12-20: the Assign sheet's plots took over a hireling's, so − and + on their card did nothing).
import { expect, it } from 'vitest';
import main from '../src/ui/main.ts?raw';

it('no two buttons share a name', () => {
  const body = main.slice(main.indexOf('switch (cmd)'));
  const names = [...body.matchAll(/^ {4}((?:case '\w+':\s*)+)/gm)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]));
  expect(names.length).toBeGreaterThan(80);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});
