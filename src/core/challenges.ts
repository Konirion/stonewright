// Challenge runs (2026-12-01; design doc: Ascension, Challenge runs). Chosen when you retire, played under one rule
// for the next run, and finished by building one town project. Each finished challenge gives a small permanent
// reward, kept through every retirement. No DOM, and no imports beyond types, so any rule module can ask.
import type { ProjectId } from './data';
import type { GameState } from './state';

export type ChallengeId = 'lone' | 'light' | 'noLegacy' | 'clock' | 'peaceful' | 'winter' | 'purses' | 'oldWays' | 'ironman' | 'hardcore';
export interface ChallengeDef {
  id: ChallengeId; name: string;
  /** The rule, for the Legacy tab. */
  rule: string;
  /** Build this project to finish it. */
  goal: ProjectId; goalName: string;
  /** Against the clock: build it by this day of the run. */
  byDay?: number;
  /** The permanent reward, for the Legacy tab. */
  reward: string;
  /** Put away until the challenges are redone (2026-12-15): can't be picked. A run under way plays on, and rewards stay. */
  shelved?: true;
}

export const CHALLENGES: ChallengeDef[] = [
  { id: 'lone', name: 'One Pair of Hands', rule: 'No hirelings at all.', goal: 'highPass', goalName: 'Stabilise the high pass', reward: 'Your own work is 3% faster.' },
  { id: 'light', name: 'On Foot', rule: 'You and your hirelings carry 20 at most, and there are no carts. Outposts can still be built for the quests, but their crews carry nothing and every trip goes all the way home.', goal: 'highPass', goalName: 'Stabilise the high pass', reward: 'Trips are 5% shorter.', shelved: true },
  { id: 'noLegacy', name: 'A Fresh Start', rule: 'Your Legacy bonus and heirlooms do nothing this run.', goal: 'ferry', goalName: 'Build the island ferry', reward: '5 Legacy, and your Legacy bonus is 5% bigger.' },
  { id: 'clock', name: 'The Deadline', rule: 'A normal run, against the calendar.', goal: 'ferry', goalName: 'Build the island ferry by day 270 of the run', byDay: 270, reward: 'Skills learn 10% faster below level 20.', shelved: true },
  { id: 'peaceful', name: 'A Quiet Life', rule: 'No fighting at all.', goal: 'ashRoad', goalName: 'Build the ash road', reward: 'Smithing and Crafting are 3% faster.', shelved: true },
  { id: 'winter', name: 'Climate Change', rule: 'A storm every day.', goal: 'bridge', goalName: 'Build the river bridge', reward: 'Storms no longer slow your fishing.', shelved: true },
  { id: 'purses', name: 'Lean Times', rule: 'Commissions and bounties pay half.', goal: 'ferry', goalName: 'Build the island ferry', reward: 'Commissions pay 5% more.', shelved: true },
  { id: 'oldWays', name: 'By Hand and Habit', rule: 'No research or area builds, and books you kept do nothing.', goal: 'highPass', goalName: 'Stabilise the high pass', reward: 'Research costs 25% fewer crowns.', shelved: true },
  // Ironman modes (2026-12-01): One Pair of Hands and A Fresh Start together; hardcore adds tight stores, a short
  // offline limit and one life.
  { id: 'ironman', name: 'Ironman', rule: 'No hirelings, and your Legacy bonus and heirlooms do nothing this run.', goal: 'ashRoad', goalName: 'Build the ash road', reward: 'Every store holds 10% more.' },
  { id: 'hardcore', name: 'Hardcore Ironman', rule: 'Everything in Ironman. Every store holds half as much, and time away counts for 1 hour at most. Being knocked out in a fight ends the challenge.', goal: 'ashRoad', goalName: 'Build the ash road', reward: 'Time away counts for an hour longer, and your own work is 2% faster.', shelved: true },
];
/** The ones you can pick now: One Pair of Hands, A Fresh Start, and Ironman, which is both at once. */
export const OPEN_CHALLENGES = CHALLENGES.filter((c) => !c.shelved);
export const challengeDef = (id: ChallengeId): ChallengeDef => CHALLENGES.find((c) => c.id === id)!;

/** The ironman modes include other challenges' rules. */
const INCLUDES: Partial<Record<ChallengeId, ChallengeId[]>> = { ironman: ['lone', 'noLegacy'], hardcore: ['ironman', 'lone', 'noLegacy'] };
/** Is this challenge's rule in force this run (on its own, or as part of an ironman mode)? */
export const challengeOn = (s: GameState, id: ChallengeId): boolean => !!s.challenge && (s.challenge === id || !!INCLUDES[s.challenge]?.includes(id));
/** Have you ever finished this challenge (its reward is on for good)? */
export const challengeDone = (s: GameState, id: ChallengeId): boolean => !!s.legacy.challengesDone?.includes(id);

/** On Foot's carry limit, for you and your hirelings. */
export const LIGHT_PACK_CARRY = 20;
/** Hardcore ironman: stores hold half, and time away counts for 1 hour at most. */
export const HARDCORE = { storage: 0.5, offlineS: 3600 } as const;
/** Rewards (all small, additive and earned). */
export const CHALLENGE_REWARD = { ironmanStorage: 0.1, hardcoreOffline: 3600, hardcoreSpeed: 0.02, loneSpeed: 0.03, lightTrips: 0.05, legacyPoints: 5, legacyBonus: 1.05, earlyXp: 1.1, craftSpeed: 0.03, purses: 0.05, researchCrowns: 0.75 } as const;
