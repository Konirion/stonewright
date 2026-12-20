// Age projects built in stages (2026-12-15, design doc: Age projects). Each stage's materials go in all at once, then you
// work on it for a while. The stages add up to the project's price in data.ts. No DOM.
import { type Cost, HALLS, type ItemId, type ProjectDef, type ProjectId, itemName } from './data';
import { fundOf, projectKey, stillNeeded } from './funding';
import type { GameState } from './state';

export interface Stage { name: string; secs: number; crowns?: number; items: Cost }
const st = (name: string, secs: number, items: Cost, crowns?: number): Stage => ({ name, secs, items, crowns });
/** Seconds of your work are fixed: no bonus speeds them up but Raise the Frame. */
export const STAGES: Partial<Record<ProjectId, Stage[]>> = {
  smithy: [st('Footing', 200, { stone: 100 }), st('Walls', 240, { planks: 40 }), st('Roof', 280, { planks: 20, rivets: 40 }), st('Chimney', 480, { bricks: 40 }), st('Anvil', 360, { bronzeBar: 30 })],
  blastFurnace: [st('Base', 300, { bricks: 20 }, 400), st('Stack', 600, { bricks: 40 }), st('Iron bands', 360, { ironBar: 30 }), st('Ramp', 430, { planks: 45, nails: 80 }), st('Bellows', 390, { ironBar: 10, planks: 15 })],
  bridge: [st('Footings', 1200, { stone: 600 }, 2000), st('Piers', 600, { steelBar: 10 }), st('Beams', 600, { steelBar: 30 }), st('Deck', 800, { hardPlanks: 80 }), st('Railings', 480, { hinges: 60 })],
  ferry: [st('Jetty', 1000, { hardwood: 500 }, 3000), st('Hull', 1200, { hardPlanks: 100 }), st('Plating', 1200, { titaniumBar: 15, titaniumOre: 150 }), st('Boiler', 1000, { firebricks: 40, titaniumBar: 10 }), st('Paddle wheel', 1080, { gears: 60 })],
  highPass: [st('Piers', 1200, { firebricks: 60 }, 8000), st('Braces', 2000, { cobaltBar: 40 }), st('Track', 1440, { hardPlanks: 80 }), st('Railing', 720, { hardPlanks: 40 }), st('Hoist', 1800, { bearings: 60 })],
  ashRoad: [st('Arches', 1600, { firebricks: 80 }, 15000), st('Road', 2000, { yewPlanks: 80 }), st('Rails', 3200, { mithrilBar: 40 }), st('Cart', 3700, { springs: 90, yewPlanks: 40 }), st('Lamps', 1600, { mithrilBar: 20 })],
  gorgeBridge: [st('Towers', 2000, { firebricks: 100 }, 18000), st('Cables', 3600, { adamantineBar: 30 }), st('Girders', 2400, { plates: 60 }), st('Deck', 2500, { yewPlanks: 100 }), st('Railing', 1500, { yewPlanks: 60 })],
  oldWay: [st('Props', 2800, { ironwoodPlanks: 80 }, 30000), st('Arch', 2400, { firebricks: 120 }), st('Plates', 3200, { plates: 80 }), st('Cart road', 1400, { ironwoodPlanks: 40 }), st('Gates', 3600, { adamantineBar: 30 })],
  oldForge: [st('Hearth', 2400, { firebricks: 120 }, 45000), st('Chimney', 1600, { firebricks: 80 }), st('Hall', 7000, { ironwoodPlanks: 200 }), st('Goldwork', 6800, { orichalcumBar: 8, sigils: 40 }), st('Cores', 2400, { guardianCore: 20 })],
  // The halls of Emberfall (data.ts HALLS): one stage each, an hour of your own work. The stage's price is the hall's.
  ...Object.fromEntries(HALLS.map((p) => [p.id, [st('Restoring', 3600, p.items, p.crowns)]])),
};
/** Raise the Frame (data.ts SPELLS): seconds off the stage you're on, once a day. */
export const RAISE_CUT = 1800;
/** How a project says it's under way and how far along it is. */
const WORDS: Partial<Record<ProjectId, [string, string]>> = { oldWay: ['Clearing', 'cleared'], oldForge: ['Repairing', 'restored'], ...Object.fromEntries(HALLS.map((p) => [p.id, ['Restoring', 'restored']])) };
export const workWords = (id: ProjectId): [string, string] => WORDS[id] ?? ['Building', 'built'];

/** Stages finished, and seconds worked on the one that's paid for (undefined: its materials aren't in yet). */
export const raisedOf = (s: GameState, id: ProjectId): { stage: number; t?: number } => s.raising?.[id] ?? { stage: 0 };
/** A stage is paid for and waiting on your work. */
export const underWay = (s: GameState, id: ProjectId): boolean => raisedOf(s, id).t !== undefined;
/** The stage that's next or under way, or undefined for a project built in one go. */
export const stageNow = (s: GameState, id: ProjectId): Stage | undefined => STAGES[id]?.[raisedOf(s, id).stage];

/** What each stage from `from` on still needs. Anything waived for an old save (funding.ts) comes off the earliest. */
function needs(s: GameState, p: ProjectDef, from: number): { crowns: number; items: Cost }[] {
  const f = { crowns: fundOf(s, projectKey(p.id)).crowns, items: { ...fundOf(s, projectKey(p.id)).items } };
  return STAGES[p.id]!.map((x) => {
    const off = Math.min(f.crowns, x.crowns ?? 0);
    f.crowns -= off;
    const items: Cost = {};
    for (const [k, v] of Object.entries(x.items) as [ItemId, number][]) {
      const less = Math.min(f.items[k] ?? 0, v);
      if (less) f.items[k] = f.items[k]! - less;
      if (v - less > 1e-9) items[k] = v - less;
    }
    return { crowns: (x.crowns ?? 0) - off, items };
  }).slice(from);
}
const unpaidFrom = (s: GameState, id: ProjectId): number => raisedOf(s, id).stage + (underWay(s, id) ? 1 : 0);
/** What to bring next: the next stage that isn't paid for, or the whole price of a project built in one go. */
export function projectNeed(s: GameState, p: ProjectDef): { crowns: number; items: Cost } {
  if (!STAGES[p.id]) return stillNeeded(s, projectKey(p.id), p.crowns, p.items);
  return needs(s, p, unpaidFrom(s, p.id))[0] ?? { crowns: 0, items: {} };
}
/** Everything a project still needs, over all its stages: what the board and an acolyte leave alone. */
export function projectLeft(s: GameState, p: ProjectDef): { crowns: number; items: Cost } {
  if (!STAGES[p.id]) return stillNeeded(s, projectKey(p.id), p.crowns, p.items);
  const out = { crowns: 0, items: {} as Cost };
  for (const x of needs(s, p, unpaidFrom(s, p.id))) {
    out.crowns += x.crowns;
    for (const [k, v] of Object.entries(x.items) as [ItemId, number][]) out.items[k] = (out.items[k] ?? 0) + v;
  }
  return out;
}

/** Stages built, with the one under way as a part: 2.4 is two and a bit. */
export const stagesDone = (s: GameState, id: ProjectId): number => {
  const r = raisedOf(s, id), x = stageNow(s, id);
  return s.projects.includes(id) ? STAGES[id]!.length : r.stage + (x && r.t ? Math.min(1, r.t / x.secs) : 0);
};
/** How much of the whole work is done, 0 to 1. */
export function workShare(s: GameState, id: ProjectId): number {
  const all = STAGES[id]!, p = stagesDone(s, id);
  const sum = (f: (i: number) => number) => all.reduce((a, x, i) => a + x.secs * f(i), 0);
  return sum((i) => Math.max(0, Math.min(1, p - i))) / sum(() => 1);
}
/** Seconds of work left in the whole project. */
export const workLeft = (s: GameState, id: ProjectId): number => STAGES[id]!.reduce((a, x) => a + x.secs, 0) * (1 - workShare(s, id));
export const costWords = (c: Cost): string => (Object.entries(c) as [ItemId, number][]).map(([k, n]) => `${n} ${itemName(k, n).toLowerCase()}`).join(', ');
