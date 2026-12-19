// Player profiles for the simulator (2026-12-15), measured from the anonymous play logs (stats/, 2 to 15 December).
// Two players have real history, and neither is named here:
//   Regular: opens the game in about 14 hours of the day, about 3 minutes an hour played, and leaves a job running 88% of the time.
//   Casual:  opens it in about 10 hours of the day, about 2 minutes each, and had no job for half of the time.
// Both are away for 90 to 97% of game time and both sleep 7 to 9 hours. Active is not from the logs: it is a guess at
// someone who sits down with the game for an evening, there to show what extra attention is worth.
import { PERSONAS, type Persona } from '../players';

export interface Profile {
  name: string;
  /** Hours of the real day they're up, from waking (0). Alerts that land at night wait for the morning. */
  awakeH: number;
  /** Average real minutes between looks while up, when no alert brings them back sooner. */
  gapMin: number;
  /** Minutes a look lasts, on average. */
  lookMin: number;
  /** Chance an alert brings them back, and the average minutes it takes them. */
  answers: number; answerMin: number;
  /** Chance they leave something running behind a Make, so a finished one doesn't leave them with no job. */
  fallback: number;
  /** Chance each look of taking up a board order when crowns aren't what's holding them up. */
  orders: number;
  /** Chance, at a look with no Make under way, of a turn at a side skill: fishing tools, Herblore or Magic (2026-12-18). */
  side: number;
  /** How many things they'll change in one look: purchases, hirelings' Makes. */
  fixes: number;
  persona: Persona;
}
const persona = (name: string): Persona => PERSONAS.find((p) => p.name === name)!;
export const PROFILES: Record<string, Profile> = {
  regular: { name: 'Regular', awakeH: 17, gapMin: 65, lookMin: 3, answers: 0.7, answerMin: 12, fallback: 0.85, orders: 0.5, side: 0.15, fixes: 4, persona: persona('Balanced') },
  casual: { name: 'Casual', awakeH: 16, gapMin: 105, lookMin: 2, answers: 0.35, answerMin: 25, fallback: 0.3, orders: 0.35, side: 0.08, fixes: 2, persona: persona('Impulsive') },
  active: { name: 'Active (a guess)', awakeH: 17, gapMin: 25, lookMin: 10, answers: 0.95, answerMin: 5, fallback: 1, orders: 0.7, side: 0.2, fixes: 8, persona: persona('Planner') },
};
