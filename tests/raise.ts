// Build an age project to the end (core/staged.ts): put in each stage's materials and work through it.
import type { ProjectId } from '../src/core/data';
import { tick } from '../src/core/engine';
import { STAGES, stageNow } from '../src/core/staged';
import type { GameState } from '../src/core/state';
import { buildProject } from '../src/core/town';

/** `run` moves the game on while you work: the engine alone, or a sim's own clock. */
export function raiseProject(s: GameState, id: ProjectId, run: (s: GameState, secs: number) => void = tick): string | null {
  if (!STAGES[id]) return buildProject(s, id);
  for (let i = 0; i < 2000 && !s.projects.includes(id); i++) {
    if (s.job?.kind !== 'raise') { const why = buildProject(s, id); if (why) return why; }
    run(s, Math.min(600, stageNow(s, id)!.secs));
  }
  return s.projects.includes(id) ? null : 'Not finished';
}
