// New marks (2026-12-16): the Combat dot must go out once you've been to the Combat page.
import { expect, it, vi } from 'vitest';
import { newGame } from '../src/core/state';

const store = vi.hoisted(() => ({ state: {} as Record<string, unknown>, ui: { mobileStore: false, actionsTab: 'work', explorePage: false, skill: 'attack' } as Record<string, unknown> }));
vi.mock('../src/ui/store', () => store);
vi.mock('../src/ui/icons', () => ({ gi: () => '', ic: () => '', METAL_TINT: {}, itemGlyph: () => ['', ''], uiGlyph: () => ['', ''] }));

it('opening Combat clears the marks of both Attack and Defence', async () => {
  const s = newGame(0);
  s.seenInit = true; s.xp.attack = 10; s.xp.defence = 10;
  store.state = s as never;
  const { hasNew, isNew, markSeen, refreshNew, viewOf } = await import('../src/ui/reveals');
  refreshNew();
  expect(isNew('skill:defence')).toBe(true);
  markSeen(viewOf());
  store.ui.skill = 'mining';
  refreshNew();
  expect(isNew('skill:defence')).toBe(false);
  expect(hasNew((v) => v === 'work:attack' || v === 'work:defence')).toBe(false);
});
