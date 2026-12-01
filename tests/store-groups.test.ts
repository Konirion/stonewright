import { describe, expect, it } from 'vitest';
import { ITEMS, type ItemId } from '../src/core/data';
import { STORE_GROUPS, groupItems } from '../src/ui/store-groups';

describe('Storehouse groups', () => {
  it('every item is in exactly one tab', () => {
    const all = STORE_GROUPS.flatMap(groupItems);
    const missing = (Object.keys(ITEMS) as ItemId[]).filter((k) => !all.includes(k));
    const twice = all.filter((k, i) => all.indexOf(k) !== i);
    const unknown = all.filter((k) => !ITEMS[k]);
    expect({ missing, twice, unknown }).toEqual({ missing: [], twice: [], unknown: [] });
  });
});
