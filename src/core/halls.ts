// The halls of Emberfall (docs/PLAN_LATE_GOALS.md, 2026-12-19): what's still in the way of one, and what each gives once
// it's restored. The halls themselves are projects (data.ts HALLS), built in one stage (staged.ts). No DOM.
import { ENEMIES, HALL, HALLS, HALL_BARS, type NodeDef, type ProjectDef, type ProjectId, SKILLS } from './data';
import { level, log } from './engine';
import type { GameState } from './state';

export const hallDone = (s: GameState, id: ProjectId): boolean => s.projects.includes(id);
export const hallsFound = (s: GameState): ProjectDef[] => HALLS.filter((p) => hallDone(s, p.id) || s.discovered.includes(p.discovery!));
export const hallsDone = (s: GameState): number => HALLS.filter((p) => hallDone(s, p.id)).length;
/** Ruin guardians beaten this run, up to what the guard room asks for. */
export const hallKills = (s: GameState, p: ProjectDef): number => Math.min(p.hall!.kills ?? 0, s.tally['kill:9'] ?? 0);
export function hallLock(s: GameState, p: ProjectDef): string | null {
  const { skill, kills } = p.hall!;
  if (skill && level(s, skill[0]) < skill[1]) return `Needs ${SKILLS.find((k) => k.id === skill[0])!.name} ${skill[1]}`;
  if (kills && hallKills(s, p) < kills) return `Beat ${kills - hallKills(s, p)} more ${ENEMIES.find((e) => e.area === 9)!.name.toLowerCase()}s first`;
  return null;
}
/** A hall stands again: the bars the old smiths left in it are yours. */
export function hallRestored(s: GameState, p: ProjectDef): void {
  s.bank.orichalcumBar = (s.bank.orichalcumBar ?? 0) + HALL_BARS;
  log(s, `Under the rubble in ${p.name.replace(/^The/, 'the')} you find ${HALL_BARS} orichalcum bars. ${p.hall!.gives}`);
}

// ---------- What each gives, until you retire ----------

/** The cook hall: hirelings gathering at Emberfall. */
export const hallCrew = (s: GameState, area: number): number => (area === 9 && hallDone(s, 'hallCook') ? HALL.crew : 0);
/** The herb court: crops grow faster. */
export const hallCrops = (s: GameState): number => (hallDone(s, 'hallHerb') ? HALL.crops : 0);
/** The net loft: sharks bite in the evening too. */
export const hallBite = (s: GameState, n: NodeDef, phase: string): boolean => n.id === 'shark' && phase === 'Evening' && hallDone(s, 'hallNet');
/** The rune room: one more spell on at a time. */
export const hallSpells = (s: GameState): number => (hallDone(s, 'hallRune') ? HALL.spells : 0);
/** The guard room: guardians drop their cores twice as often. */
export const hallCores = (s: GameState, area: number): number => (area === 9 && hallDone(s, 'hallGuard') ? HALL.cores : 1);
/** The slag yard: less scrap to a bar. */
export const hallScrap = (s: GameState): number => (hallDone(s, 'hallSlag') ? 1 - HALL.scrap : 1);
