// Hooks between modules that would otherwise import each other (2026-12-14). The engine calls these; the module that
// owns the work fills them in when it loads.
import type { Cost, ProjectId } from './data';
import type { GameState } from './state';

/** The board's hand-in (town.ts sets it), so a Make for a board order can deliver (engine.ts runOrder). */
export const orderHooks: { deliver: (s: GameState, id: number) => string | null; act: (s: GameState, act: string, who?: string | null) => string | null; stageDone: (s: GameState, id: ProjectId) => 'done' | 'next' | 'short';
  level: (s: GameState, act: string) => { n: number; label: string; items: Cost } | null; levelWhy: (s: GameState, act: string, crew: boolean) => string | null } = {
  deliver: () => 'No board',
  /** Run a build's action once its materials are in hand (goals.ts sets it). `who`: the hireling who made them, null for you. */
  act: () => 'Nothing to build',
  /** A stage of an age project is up (town.ts): the project's finished, the next stage has started, or it needs more. */
  stageDone: () => 'done',
  /** The next level of a build that has them (levels.ts), and why it can't be made now. */
  level: () => null,
  levelWhy: () => null,
};
