// The colour theme (2026-12-01): Dark by default, Light, or Match device. A per-device choice, kept in the browser.
// The page also declares which schemes it supports, so a browser's own 'dark mode for websites' leaves it alone.
const KEY = 'stonewright.theme';
export type Theme = 'dark' | 'light' | 'device';
export const THEME_LABEL: Record<Theme, string> = { dark: 'Dark', light: 'Light', device: 'Match device' };

export function getTheme(): Theme {
  try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'device' ? t : 'dark'; } catch { return 'dark'; }
}

/** Set the page's theme now. */
export function applyTheme(): void {
  const t = getTheme();
  const root = document.documentElement;
  if (t === 'device') delete root.dataset.theme; else root.dataset.theme = t;
  const dark = t === 'dark' || (t === 'device' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e171c' : '#f7fafa');
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t === 'device' ? 'light dark' : t);
}

/** The Settings button: Dark, then Light, then Match device. */
export function nextTheme(): void {
  const order: Theme[] = ['dark', 'light', 'device'];
  const t = order[(order.indexOf(getTheme()) + 1) % order.length];
  try { localStorage.setItem(KEY, t); } catch { /* private mode: this visit only */ }
  applyTheme();
}
