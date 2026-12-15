// Hooks between modules that would otherwise import each other (2026-12-14). The engine calls these; the module that
// owns the work fills them in when it loads.
import type { GameState } from './state';

/** The board's hand-in (town.ts sets it), so a Make for a board order can deliver (engine.ts runOrder). */
export const orderHooks: { deliver: (s: GameState, id: number) => string | null; act: (s: GameState, act: string) => string | null } = {
  deliver: () => 'No board',
  /** Run a build's action once its materials are in hand (goals.ts sets it). */
  act: () => 'Nothing to build',
};
