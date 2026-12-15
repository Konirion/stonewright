// Balanced tab rows (2026-12-02): at most N a row, spread as evenly as the rows allow, so every row fills the width.
import { expect, it, vi } from 'vitest';
vi.mock('../src/ui/store', () => ({ state: {}, ui: {} }));
vi.mock('../src/ui/icons', () => ({ gi: () => '', ic: () => '', METAL_TINT: {}, itemGlyph: () => ['', ''], uiGlyph: () => ['', ''] }));

it('balances tabs into rows of at most four (or six for skill tiles)', async () => {
  const { balancedRows } = await import('../src/ui/helpers');
  const sizes = (n: number, max: number) => balancedRows(Array.from({ length: n }, (_, i) => i), max).map((r) => r.length);
  expect(sizes(4, 4)).toEqual([4]);
  expect(sizes(5, 4)).toEqual([3, 2]);
  expect(sizes(9, 4)).toEqual([3, 3, 3]);
  expect(sizes(11, 4)).toEqual([4, 4, 3]);
  expect(sizes(12, 6)).toEqual([6, 6]);
  expect(sizes(10, 6)).toEqual([5, 5]);
  expect(sizes(2, 6)).toEqual([2]);
});
