// One simulated game, for run.mjs: reads its options as JSON, prints the result as one line of JSON.
import { readFileSync, writeFileSync } from 'node:fs';
import { play } from './player';
import { PROFILES } from './profiles';
const o = JSON.parse(process.argv[2]) as { profile: string; seed: number; hours: number; from?: string; saves?: string; stopAt?: string; trace?: boolean; retireAt?: string[]; spend?: string[]; held?: number; nobuy?: boolean; worth?: boolean };
const who = PROFILES[o.profile];
const r = play(o.nobuy ? { ...who, fixes: 0 } : who, o.seed, {
  retireAt: o.retireAt, spend: o.spend, held: o.held, worth: o.worth,
  maxHours: o.hours, stopAt: o.stopAt, from: o.from ? readFileSync(o.from, 'utf8') : undefined,
  saves: o.saves ? (q, x) => writeFileSync(`${o.saves}/${o.profile}-${o.seed}-${q}.json`, x) : undefined,
  trace: o.trace ? (l) => console.error(l) : undefined,
});
console.log(`RESULT ${JSON.stringify(r)}`);
