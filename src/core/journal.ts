// The Journal (design doc: Journal): tier quests, area diaries, research, seasons, town events and secrets. No DOM.
// Every bonus here is small and additive, and most stay hidden until you've earned the knowledge to see them.
import { diveGems } from './outposts';
import { AREA_BUILD_TRIP, type BuildingId, ENEMIES, HUNT, ItemId, METALS, MetalDef, NodeDef, ProjectId, SkillId, areaBuild } from './data';
import { GameState } from './state';
import { heirloomTrips } from './legacy';
import { addXp, canAfford, hint, leadershipLevel, level, log, pay, addCrowns } from './engine';
import { xpPerAction } from './formulas';
import { noteMilestone } from './runlog';
import { areaPlace } from './explore';
import { CHALLENGE_REWARD, challengeDone, challengeOn } from './challenges';
import { countDeeds, newStar } from './star';

export const DAY_S = 1200;

// ---------- Tally: what you've made and gathered ----------

/** Count something you did (gathered, made, cooked, killed). Quests and diaries read these. */
export function tally(s: GameState, key: string, n = 1): void {
  s.tally[key] = (s.tally[key] ?? 0) + n;
  countDeeds(s, key, n); // the Masterwork's deeds (star.ts)
}
export const tallied = (s: GameState, ...keys: string[]): number => keys.reduce((a, k) => a + (s.tally[k] ?? 0), 0);

type Progress = (s: GameState) => [number, number];
/**
 * What a step asks for, in a form code can act on (2026-12-02; the full-game bot in tests/fullgame-bot.test.ts reads
 * it). The game itself only uses `progress`.
 */
export type StepNeed =
  | { kind: 'discover'; id: string }
  | { kind: 'buildings'; ids: BuildingId[] }
  | { kind: 'tool'; slot: 'pickaxe' | 'axe'; tier: number }
  | { kind: 'tally'; keys: string[]; goal: number }
  | { kind: 'outpost'; area: number }
  | { kind: 'project'; id: ProjectId }
  | { kind: 'boss'; area: number }
  | { kind: 'star' };
export interface Step { label: string; progress: Progress; /** The age project: built last, it finishes the quest. */ gate?: boolean; need?: StepNeed }

// ---------- Quests: each tier's trial is a short story ----------

/** A quest's key: the metal whose age it finishes, or the last quest, which has no new metal. */
export type QuestKey = MetalDef['id'] | 'lastSeam';
export interface QuestDef { metal: QuestKey; name: string; intro: string; outro: string; steps: Step[]; crowns: number }
/** The quest's last step: build its age project (design doc: Tiers, Age projects). */
const gate = (id: ProjectId, name: string): Step => ({ label: `Build ${name}`, progress: (s) => [s.projects.includes(id) ? 1 : 0, 1], gate: true, need: { kind: 'project', id } });
const made = (label: string, keys: string[], goal: number): Step => ({ label, progress: (s) => [tallied(s, ...keys), goal], need: { kind: 'tally', keys, goal } });
/**
 * From the Titanium age, each age's quest asks for the boss of its own area, just before the outpost (2026-12-07: so
 * combat matters to the main line). Hirelings won't work an area outside the valley until its boss is beaten either
 * (engine.ts crewLock), so the newest resources wait on the fight. Each boss is beaten with that age's own gear, at
 * about its level: Skabble with titanium at 30, the Pale Lurker with cobalt at 40. The Titanium quest asks for the
 * Training Yard first, since the Saltreach is past it.
 */
const boss = (area: number, place: string): Step => ({ label: `Beat ${ENEMIES.find((e) => e.area === area)!.boss.replace(/^The /, 'the ')} ${place}`, progress: (s) => [Math.min(1, s.bosses[area] ?? 0), 1], need: { kind: 'boss', area } });
/** The Training Yard (opens area 3 on), before the first area-boss step. */
const yardStep: Step = { label: 'Build the training yard', progress: (s) => [s.projects.includes('yard') ? 1 : 0, 1], need: { kind: 'project', id: 'yard' } };
/** Outside the valley, each age's quest asks for the area's outpost before its age project appears. */
const outpost = (area: number, name: string): Step => ({ label: `Build the ${name}`, progress: (s) => [s.outposts?.[area] ? 1 : 0, 1], need: { kind: 'outpost', area } });

export const QUESTS: QuestDef[] = [
  { metal: 'bronze', name: 'First Forge', crowns: 30,
    intro: 'The old smith by the quarry says iron needs a hotter fire than your furnace. Build a proper smithy and he will show you how.',
    outro: 'The smith lights the new forge and nods. He tells you there is iron in Greyback Hills.',
    steps: [
      { label: 'Explore Kettle Hollow for copper and tin', progress: (s) => [s.discovered.includes('bronzeOre') ? 1 : 0, 1], need: { kind: 'discover', id: 'bronzeOre' } },
      { label: 'Build a Furnace and an Anvil', progress: (s) => [(s.buildings.furnace ? 1 : 0) + (s.buildings.anvil ? 1 : 0), 2], need: { kind: 'buildings', ids: ['furnace', 'anvil'] } },
      { label: 'Forge a Bronze pickaxe', progress: (s) => [Math.min(1, s.tools.pickaxe.tier), 1], need: { kind: 'tool', slot: 'pickaxe', tier: 1 } },
      made('Forge a Bronze weapon', ['bronzeWeapon'], 1),
      gate('smithy', 'the smithy'),
    ] },
  { metal: 'iron', name: 'Down the Vein', crowns: 80,
    intro: 'The hill farmers want nails for their fences. Iron takes twice the charcoal bronze does, so chop plenty of logs.',
    outro: 'The blast furnace is lit. A miner from Valley Head comes to sell you coal for steel.',
    steps: [made('Mine 40 iron ore', ['ironOre'], 40), made('Forge 30 iron nails', ['nails'], 30), gate('blastFurnace', 'the blast furnace')] },
  { metal: 'steel', name: 'Coal and Fire', crowns: 200,
    intro: 'Steel is iron smelted with coal. The miner says the Cinder Pits at Valley Head have plenty, but the coal carts come down the hill road, and a boar the size of a cart, Ironbristle, keeps running them off it.',
    outro: 'The bridge is open. Past it, the river runs out of the valley to the Saltreach, where titanium shows in the sea cliffs.',
    // Ironbristle and 25 steel bars (2026-12-06; was 10 bars, no boss): the Steel age was the shortest, and no quest needed a
    // fight. Ironbristle, not Greymaw: a player who has never fought wins at about Attack 10 with 10 to 20 meals.
    steps: [made('Mine 100 coal', ['coal'], 100), made('Smelt 25 steel bars', ['steelBar'], 25),
      { label: 'Beat Ironbristle in the hills', progress: (s) => [Math.min(1, s.bosses[2] ?? 0), 1], need: { kind: 'boss', area: 2 } },
      gate('bridge', 'the river bridge')] },
  { metal: 'titanium', name: 'Out to Sea', crowns: 500,
    intro: 'Titanium is in the sea cliffs on the Saltreach. Sailors there talk about an island past the reef with blue rock in its cliffs. The dune goblins will not let anyone build there while their chief, Skabble, is about.',
    outro: 'The ferry makes its first crossing to Bluewater Isle. The blue rock in the cliffs is cobalt.',
    steps: [made('Mine 100 titanium ore', ['titaniumOre'], 100), { label: 'Forge a Titanium pickaxe', progress: (s) => [s.tools.pickaxe.tier >= 4 ? 1 : 0, 1], need: { kind: 'tool', slot: 'pickaxe', tier: 4 } }, yardStep, boss(4, 'on the Saltreach'), outpost(4, 'Saltreach outpost'), gate('ferry', 'the island ferry')] },
  { metal: 'cobalt', name: 'Into the Deep', crowns: 1200,
    intro: 'Cobalt swords and platebodies need a cut sapphire set into them. Traders on the isle talk about an old track over the mountains above Valley Head. The Pale Lurker takes nets from the reef, and the fishers want it gone before they help build an outpost.',
    outro: 'The high pass is safe for carts again. It leads up to a lake called Mistmere, but no one from the valley has been yet.',
    steps: [made('Forge 40 cobalt bearings', ['bearings'], 40), { label: 'Forge a Cobalt pickaxe', progress: (s) => [s.tools.pickaxe.tier >= 5 ? 1 : 0, 1], need: { kind: 'tool', slot: 'pickaxe', tier: 5 } }, boss(5, 'on Bluewater Isle'), outpost(5, 'Bluewater outpost'), gate('highPass', 'Stabilise the high pass')] },
  // The Mithril age (plan: Quest 6). Its project, the ash road, leads to the Adamantine age.
  { metal: 'mithril', name: 'Over the Pass', crowns: 3000,
    intro: 'Traders from over the mountains talk about a lake called Mistmere, with a pale metal in the rocks above it. Mithril swords and platebodies need a cut ruby set into them. A huge old bear, Old Greyfoot, holds the lake shore.',
    outro: 'Past Mistmere the track climbs onto black terraces of old ash. The traders call them the Ashen Steps.',
    steps: [
      { label: 'Explore Mistmere for mithril', progress: (s) => [s.discovered.includes('mithrilOre') ? 1 : 0, 1], need: { kind: 'discover', id: 'mithrilOre' } },
      made('Mine 300 mithril ore', ['mithrilOre'], 300),
      { label: 'Forge a Mithril pickaxe', progress: (s) => [s.tools.pickaxe.tier >= 6 ? 1 : 0, 1], need: { kind: 'tool', slot: 'pickaxe', tier: 6 } },
      boss(6, 'at Mistmere'),
      outpost(6, 'Mistmere outpost'),
      gate('ashRoad', 'the ash road'),
    ] },
  // The Adamantine age (plan: Quest 7): two areas, since level 70 has no new metal. The Ashen Steps, then Hollowcrown.
  { metal: 'adamantine', name: 'The Ashen Steps', crowns: 6000,
    intro: 'Up the ash road the ground is warm and black, and the obsidian holds a hard green metal. Adamantine swords and platebodies need a cut diamond set into them. Past the gorge at the top, the traders say, is an old forest. Something large lives under the terraces, and the traders call it the Ash Wyrm.',
    outro: 'Under the roots of Hollowcrown the old road runs downhill for miles, to a ruined city on a dark sea. The traders call it Emberfall. The old smiths lived there.',
    steps: [
      { label: 'Explore the Ashen Steps for adamantine', progress: (s) => [s.discovered.includes('adamantineOre') ? 1 : 0, 1], need: { kind: 'discover', id: 'adamantineOre' } },
      made('Mine 300 adamantine ore', ['adamantineOre'], 300),
      { label: 'Forge an Adamantine pickaxe', progress: (s) => [s.tools.pickaxe.tier >= 7 ? 1 : 0, 1], need: { kind: 'tool', slot: 'pickaxe', tier: 7 } },
      boss(7, 'on the Ashen Steps'),
      outpost(7, 'Ashen Steps outpost'),
      { label: 'Build the gorge bridge', progress: (s) => [s.projects.includes('gorgeBridge') ? 1 : 0, 1], need: { kind: 'project', id: 'gorgeBridge' } },
      made('Chop 200 ironwood logs in Hollowcrown', ['ironwood'], 200),
      outpost(8, 'Hollowcrown outpost'),
      gate('oldWay', 'Clear the old way'),
    ] },
  // The Orichalcum age (plan: Quest 8). Its project opens the Last Seam.
  { metal: 'orichalcum', name: 'The Old Smiths', crowns: 10000,
    intro: 'The old smiths of Emberfall worked a metal no one makes any more. What is left of it lies in their ruins, half-melted and full of slag: it takes a great deal of scrap, and a long time in the furnace, to win back one bar. The last of their guardians still keeps watch over the halls.',
    outro: 'The great forge burns again. Somewhere below Emberfall, the miners say, there is a seam the old smiths never reached.',
    steps: [
      { label: 'Explore Emberfall for orichalcum', progress: (s) => [s.discovered.includes('orichalcumOre') ? 1 : 0, 1], need: { kind: 'discover', id: 'orichalcumOre' } },
      made('Dig 500 orichalcum scrap', ['orichalcumOre'], 500),
      { label: 'Forge an Orichalcum pickaxe', progress: (s) => [s.tools.pickaxe.tier >= 8 ? 1 : 0, 1], need: { kind: 'tool', slot: 'pickaxe', tier: 8 } },
      boss(9, 'at Emberfall'),
      outpost(9, 'Emberfall outpost'),
      gate('oldForge', 'Relight the old forge'),
    ] },
  // The last age (plan: docs/PLAN_LAST_SEAM.md). No new metal: the ending is the Masterwork.
  { metal: 'lastSeam', name: 'The Last Seam', crowns: 0,
    intro: 'Behind the relit forge there is a sealed shaft. The old smiths dug their orichalcum from a seam down there, and never finished what they were making with it.',
    outro: 'The Masterwork is finished. People walk up from the valley to look at it. Everything keeps running: there are levels to finish, masteries to earn, and new runs to start.',
    steps: [
      { label: 'Explore the Last Seam', progress: (s) => [s.discovered.includes('seamOre') ? 1 : 0, 1], need: { kind: 'discover', id: 'seamOre' } },
      made('Mine 500 seam ore', ['seamOre'], 500),
      outpost(10, 'Seam Camp'),
      { label: 'Beat the Heart of the Mountain', progress: (s) => [Math.min(1, s.bosses[10] ?? 0), 1], need: { kind: 'boss', area: 10 } },
      // The star (star.ts, 2026-12-15): brought home from Emberfall at a retirement and filled over later runs.
      { label: 'Finish the Masterwork', progress: (s) => [s.legacy.star?.done ? 1 : 0, 1], need: { kind: 'star' } },
    ] },
];

// ---------- Hunting grounds (design doc: Combat, Hunting grounds; 2026-12-07) ----------

/** An optional quest for each area with monsters: win HUNT.kills fights there and beat its boss. Never blocks the main line. */
export interface HuntDef { area: number; name: string; steps: Step[] }
const plural = (name: string): string => (name.endsWith('f') ? name.slice(0, -1) + 'ves' : name + 's');
export const HUNTS: HuntDef[] = ENEMIES.filter((e) => e.area < 10).sort((a, b) => a.area - b.area).map((e) => ({
  area: e.area,
  name: `Clear the ${plural(e.name.toLowerCase())}`,
  steps: [
    { label: `Beat ${HUNT.kills} ${plural(e.name.toLowerCase())}`, progress: (s) => [s.tally[`kill:${e.area}`] ?? 0, HUNT.kills] },
    { label: `Beat ${e.boss.replace(/^The /, 'the ')}`, progress: (s) => [Math.min(1, s.bosses[e.area] ?? 0), 1] },
  ],
}));
export const huntDone = (s: GameState, area: number): boolean => (s.tally[`kill:${area}`] ?? 0) >= HUNT.kills && (s.bosses[area] ?? 0) > 0;
/** After a fight: say so the first time a hunting ground is cleared. */
export function checkHunt(s: GameState, area: number): void {
  const h = HUNTS.find((x) => x.area === area);
  if (!h || !huntDone(s, area) || s.hunts.includes(area)) return;
  s.hunts.push(area);
  log(s, `You cleared the ${h.name.replace(/^Clear the /, '')} ${areaPlace(area)}. Trips there are now ${Math.round(HUNT.trip * 100)}% shorter.`);
}

export const questDone = (s: GameState, q: QuestDef): boolean => s.trials.includes(q.metal);
export const stepDone = (s: GameState, st: Step): boolean => { const [c, g] = st.progress(s); return c >= g; };
/** The quest you're on: the first one not finished (quests open one after another). */
export const currentQuest = (s: GameState): QuestDef | null => QUESTS.find((q) => !questDone(s, q)) ?? null;

/** Finish the current quest once every step is done (the last is its age project): that opens the next age. */
export function checkQuests(s: GameState): void {
  const q = currentQuest(s);
  if (!q || !q.steps.every((st) => stepDone(s, st))) return;
  s.trials.push(q.metal);
  noteMilestone(s, `Finished ${q.name}`);
  addCrowns(s, q.crowns);
  if (q.metal === 'orichalcum' && !s.legacy.oldSmiths) {
    s.legacy.oldSmiths = true;
    log(s, 'Legacy of the Old Smiths: smelting is 5% faster and Smithing XP 5% higher, in this run and every one after.');
  }
  if (q.metal === 'orichalcum' && !s.legacy.star) {
    s.legacy.star = newStar(false);
    log(s, 'Behind the relit forge you find a star with eight empty rings, the last thing the old smiths made. It is too heavy to carry. The town will bring it home when you retire.');
  }
  const i = METALS.findIndex((m) => m.id === q.metal);
  const next = i >= 0 ? METALS[i + 1] : undefined;
  if (q.metal === 'lastSeam') log(s, 'You are the Stonewright now.');
  log(s, `Quest complete: ${q.name}. ${q.outro}${next ? ` ${next.name} is unlocked.` : ''}`);
}

// ---------- Area diaries: each area asks something different and gives something different ----------

export interface DiaryDef { area: number; name: string; tasks: Step[]; reward: string }
const beat = (area: number, boss: string): Step => ({ label: `Beat ${boss}`, progress: (s) => [Math.min(1, s.bosses[area] ?? 0), 1] });
// Each diary also asks for one rare thing to happen while you're there, and its boon is small and account-wide
// (it applies everywhere, and survives retirement).
const rare = (label: string, key: string): Step => ({ label, progress: (s) => [Math.min(1, s.tally[key] ?? 0), 1] });
export const DIARIES: DiaryDef[] = [
  { area: 1, name: 'Kettle Hollow', reward: 'Every trip, anywhere, is 2% shorter.',
    tasks: [made('Mine 500 stone, clay or copper and tin', ['stone', 'clay', 'bronzeOre'], 500), made('Chop 300 softwood logs', ['softwood'], 300), beat(1, 'Old Gnawtooth'), rare('Catch shrimp in a frenzy', 'frenzy:shrimp')] },
  { area: 2, name: 'Greyback Hills', reward: 'You gather 1% more of everything.',
    tasks: [made('Mine 300 iron ore', ['ironOre'], 300), made('Harvest 100 wheat', ['wheat'], 100), beat(2, 'Ironbristle'), rare('Mine in Greyback Hills while a tinker is in town', 'tinker:hills')] },
  { area: 3, name: 'Valley Head', reward: 'You learn 1% faster in every skill.',
    tasks: [made('Mine 300 coal', ['coal'], 300), made('Catch 100 salmon', ['salmon'], 100), beat(3, 'Greymaw'), rare('Find a sapphire at Valley Head', 'gem:sapphire:3')] },
  { area: 4, name: 'The Saltreach', reward: 'Every hireling gains 1 point of work rate.',
    tasks: [made('Mine 200 titanium ore', ['titaniumOre'], 200), made('Harvest 100 tomatoes', ['tomato'], 100), beat(4, 'Chief Skabble'), rare('Win a fight on the Saltreach during a storm', 'storm:4')] },
  { area: 5, name: 'Bluewater Isle', reward: 'Gems turn up 10% more often, everywhere.',
    tasks: [made('Mine 200 cobalt ore', ['cobaltOre'], 200), made('Catch 100 tuna', ['tuna'], 100), beat(5, 'The Pale Lurker'), rare('Find a ruby on Bluewater Isle', 'gem:ruby:5')] },
  { area: 6, name: 'Mistmere', reward: 'The outposts\' orders pay 10% more.',
    tasks: [made('Mine 500 mithril ore', ['mithrilOre'], 500), made('Chop 300 yew logs', ['yew'], 300), beat(6, 'Old Greyfoot'), rare('Catch char in the fog', 'fog:lakeChar')] },
  { area: 7, name: 'The Ashen Steps', reward: 'Every smelt, of every metal, is 2% faster.',
    tasks: [made('Mine 500 adamantine ore', ['adamantineOre'], 500), made('Catch 100 crayfish', ['crayfish'], 100), beat(7, 'The Ash Wyrm'), rare('See salamanders in the hot springs', 'secret:salamanders')] },
  { area: 8, name: 'Hollowcrown', reward: 'You saw 2% more planks.',
    tasks: [made('Chop 400 ironwood logs', ['ironwood'], 400), made('Saw 100 ironwood planks', ['ironwoodPlanks'], 100), beat(8, 'Old Mossback'), rare('Chop ironwood in a warm rain', 'rain:ironwood')] },
  { area: 9, name: 'Emberfall', reward: 'You learn Smithing 3% faster.',
    tasks: [made('Dig 1,000 orichalcum scrap', ['orichalcumOre'], 1000), made('Catch 100 sharks', ['shark'], 100), beat(9, 'The Last Warden'), rare('Dig in the ruins during an ashfall', 'ashfall:9')] },
  { area: 10, name: 'The Last Seam', reward: 'You learn 3% faster in every skill.',
    tasks: [made('Mine 1,000 seam ore', ['seamOre'], 1000), made('Collect 10 heartstones', ['heartstone'], 10), beat(10, 'The Heart of the Mountain'), rare('Mine the seam during an ashfall', 'ashfall:10')] },
];
export const diaryDone = (s: GameState, area: number): boolean => s.diaries.includes(area);

export function checkDiaries(s: GameState): void {
  for (const d of DIARIES) {
    if (diaryDone(s, d.area) || !d.tasks.every((t) => stepDone(s, t))) continue;
    s.diaries.push(d.area);
    log(s, `Diary complete: ${d.name}. ${d.reward}`);
  }
}

// ---------- Research: named upgrades, bought with crowns and materials ----------

export type ResearchEffect =
  | { kind: 'speed'; skills: SkillId[]; amount: number }
  | { kind: 'trips'; amount: number } | { kind: 'burn'; amount: number } | { kind: 'commissions'; amount: number }
  | { kind: 'doses'; amount: number } | { kind: 'hireRate'; amount: number } | { kind: 'accuracy'; amount: number }
  | { kind: 'gems'; amount: number } | { kind: 'storage'; amount: number } | { kind: 'seasons' }
  | { kind: 'growth'; amount: number } | { kind: 'carry'; amount: number }
  // 2026-12-02: research no longer gives speed (buildings and tools do); these replaced the speed books.
  | { kind: 'yield'; skills: SkillId[]; amount: number } | { kind: 'fuel'; amount: number } | { kind: 'frenzy'; amount: number }
  | { kind: 'extra'; skills: SkillId[]; amount: number } | { kind: 'bars'; amount: number }
  // 2026-12-06: craft efficiency, three books per family (CRAFT_FAMILY).
  | { kind: 'efficiency'; family: CraftFamily }
  // 2026-12-14: the crew can make goods for the Board's orders (trades.ts orderStep).
  | { kind: 'orders'; amount: number }
  // 2026-12-16: taken off how much more each Storehouse level costs than the last (1.15).
  | { kind: 'storeCost'; amount: number };
export interface ResearchDef { id: string; name: string; desc: string; crowns: number; items: Partial<Record<ItemId, number>>; gate: Step; effect: ResearchEffect }
const lv = (skill: SkillId, n: number, name: string): Step => ({ label: `${name} ${n}`, progress: (s) => [level(s, skill), n] });
/** A trophy research's gate: you've had the drop at least once. */
const found = (item: ItemId, label: string): Step => ({ label, progress: (s) => [s.found.includes(item) ? 1 : 0, 1] });
export const RESEARCH: ResearchDef[] = [
  { id: 'almanac', name: "The Farmer's Almanac", desc: 'An old farmer\'s almanac. You get a note when each season starts, saying what it changes.', crowns: 150, items: { planks: 20 }, gate: lv('farming', 5, 'Farming'), effect: { kind: 'seasons' } },
  { id: 'whetstones', name: 'Whetstones', desc: 'Notes on keeping an edge. Mining and woodcutting yield 5% more.', crowns: 300, items: { stone: 80 }, gate: lv('mining', 12, 'Mining'), effect: { kind: 'yield', skills: ['mining', 'woodcutting'], amount: 0.05 } },
  { id: 'bellows', name: 'Better Bellows', desc: 'Plans for a bigger bellows. Smelting burns 10% less fuel.', crowns: 400, items: { bricks: 20, planks: 20 }, gate: lv('smithing', 15, 'Smithing'), effect: { kind: 'fuel', amount: 0.1 } },
  { id: 'ledgers', name: 'Ledgers', desc: 'A merchant\'s old account books. Commissions pay 5% more.', crowns: 600, items: { planks: 40 }, gate: { label: 'Deliver 25 commissions', progress: (s) => [s.stats.commissions, 25] }, effect: { kind: 'commissions', amount: 0.05 } },
  { id: 'tideTables', name: 'Tide Tables', desc: "A fisher's tide tables. Fishing frenzies come 10% more often.", crowns: 600, items: { cord: 20 }, gate: lv('fishing', 15, 'Fishing'), effect: { kind: 'frenzy', amount: 0.1 } },
  { id: 'kitchenNotes', name: 'Kitchen Notes', desc: 'A cook\'s notebook. Dishes are 5% less likely to burn.', crowns: 800, items: { bricks: 30 }, gate: lv('cooking', 15, 'Cooking'), effect: { kind: 'burn', amount: 0.05 } },
  { id: 'herbal', name: 'An Herbal', desc: 'A book of herbs and how to brew them. Each brew makes 5% more doses.', crowns: 1000, items: { glimmerleaf: 20 }, gate: lv('herblore', 15, 'Herblore'), effect: { kind: 'doses', amount: 0.05 } },
  { id: 'surveying', name: "Surveyor's Chain", desc: 'A survey of the valley\'s paths. Every trip is 5% shorter.', crowns: 1500, items: { hinges: 20 }, gate: lv('construction', 20, 'Construction'), effect: { kind: 'trips', amount: 0.05 } },
  { id: 'drills', name: 'Weapon Drills', desc: 'A drill book from the town guard. You hit 5% more often.', crowns: 1500, items: { steelBar: 10 }, gate: lv('attack', 15, 'Attack'), effect: { kind: 'accuracy', amount: 0.05 } },
  { id: 'foreman', name: "Foreman's Notes", desc: 'A foreman\'s handbook. Hirelings gain 2 points of work rate.', crowns: 2500, items: { hinges: 20, planks: 60 }, gate: { label: 'Leadership 25', progress: (s) => [leadershipLevel(s), 25] }, effect: { kind: 'hireRate', amount: 0.02 } },
  { id: 'orderBook', name: 'Order Book', desc: 'A book for passing orders to your crew. With a trader at work, your other hirelings can make goods for orders from what\'s in the Storehouse. Turn it on from the trader\'s card.', crowns: 2500, items: { planks: 60, nails: 40 }, gate: { label: 'The foreman\'s office', progress: (s) => [s.projects.includes('foreman') ? 1 : 0, 1] }, effect: { kind: 'orders', amount: 1 } },
  { id: 'shelving', name: 'Storehouse Shelving', desc: 'Plans for better shelving. The Storehouse holds 5% more of each raw item.', crowns: 3000, items: { planks: 80, nails: 60 }, gate: lv('construction', 25, 'Construction'), effect: { kind: 'storage', amount: 0.05 } },
  // Cheaper Storehouse levels (2026-12-16), an age or so apart. None is priced in softwood planks, which the levels need.
  { id: 'crates', name: 'Crate Patterns', desc: 'Plans for crates that stack without wasted boards. Each Storehouse level costs 14.5% more than the one before, down from 15%. High levels save the most.', crowns: 1500, items: { hinges: 20, hardPlanks: 20 }, gate: lv('construction', 20, 'Construction'), effect: { kind: 'storeCost', amount: 0.005 } },
  { id: 'cooper', name: "The Cooper's Book", desc: 'A cooper\'s book of barrels and bins. Each Storehouse level costs 14% more than the one before, down from 14.5%.', crowns: 5000, items: { gears: 20, exoticPlanks: 20 }, gate: lv('construction', 35, 'Construction'), effect: { kind: 'storeCost', amount: 0.005 } },
  { id: 'framing', name: 'Timber Framing', desc: 'A builder\'s guide to tall timber frames. Each Storehouse level costs 13.5% more than the one before, down from 14%.', crowns: 12000, items: { springs: 20, yewPlanks: 30 }, gate: lv('construction', 50, 'Construction'), effect: { kind: 'storeCost', amount: 0.005 } },
  { id: 'deepCharts', name: 'Deep-Mine Charts', desc: 'An old miner\'s charts of the gem seams. Gems turn up 20% more often.', crowns: 4000, items: { gears: 20 }, gate: lv('mining', 35, 'Mining'), effect: { kind: 'gems', amount: 0.2 } },
  // Craft efficiency (2026-12-06): early crafting takes twice the raw items, the Kittens way; three books in each
  // family bring it down to the old ratios, about an age apart. Each is priced in its age's goods and a raw item that
  // has to fit in the Storehouse.
  { id: 'smelt1', name: 'Furnace Notes', desc: 'Notes on running a hotter, steadier furnace. Bars, bricks and fire clay take 25% less ore and clay.', crowns: 800, items: { ironBar: 20, clay: 150 }, gate: lv('smithing', 15, 'Smithing'), effect: { kind: 'efficiency', family: 'smelt' } },
  { id: 'smelt2', name: 'Assay Tables', desc: 'Tables for judging ore before it goes in the fire. Bars, bricks and fire clay take 17% less ore and clay.', crowns: 3000, items: { titaniumBar: 20, gears: 20, ironOre: 400 }, gate: lv('smithing', 30, 'Smithing'), effect: { kind: 'efficiency', family: 'smelt' } },
  { id: 'smelt3', name: "The Founder's Book", desc: 'A master founder\'s book. Bars, bricks and fire clay take 20% less ore and clay. That is the least they can take.', crowns: 8000, items: { cobaltBar: 20, bearings: 20, titaniumOre: 700 }, gate: lv('smithing', 45, 'Smithing'), effect: { kind: 'efficiency', family: 'smelt' } },
  { id: 'saw1', name: 'Saw Sets', desc: 'How to set and sharpen a saw. Planks and cut stone take 25% less wood and stone.', crowns: 600, items: { nails: 20, softwood: 150 }, gate: lv('construction', 10, 'Construction'), effect: { kind: 'efficiency', family: 'saw' } },
  { id: 'saw2', name: 'Kerf and Grain', desc: 'A sawyer\'s notes on reading the grain. Planks and cut stone take 17% less wood and stone.', crowns: 2500, items: { hinges: 30, hardwood: 400 }, gate: lv('construction', 25, 'Construction'), effect: { kind: 'efficiency', family: 'saw' } },
  { id: 'saw3', name: 'Mill Plans', desc: 'Plans for a water-driven saw. Planks and cut stone take 20% less wood and stone. That is the least they can take.', crowns: 7000, items: { bearings: 20, exotic: 500 }, gate: lv('construction', 40, 'Construction'), effect: { kind: 'efficiency', family: 'saw' } },
  { id: 'spin1', name: 'A Spinning Wheel', desc: 'Plans for a proper spinning wheel. Cord and rope take 25% less flax and hemp.', crowns: 600, items: { ironBar: 10, flax: 100 }, gate: lv('crafting', 10, 'Crafting'), effect: { kind: 'efficiency', family: 'spin' } },
  { id: 'spin2', name: 'Rope Walk Notes', desc: 'A ropemaker\'s notes. Cord and rope take 17% less flax and hemp.', crowns: 2000, items: { hinges: 20, flax: 300 }, gate: lv('crafting', 25, 'Crafting'), effect: { kind: 'efficiency', family: 'spin' } },
  { id: 'spin3', name: "The Chandler's Ledger", desc: 'A ship chandler\'s ledger of cord and rope. Cord and rope take 20% less flax and hemp. That is the least they can take.', crowns: 6000, items: { gears: 20, hemp: 300 }, gate: lv('crafting', 40, 'Crafting'), effect: { kind: 'efficiency', family: 'spin' } },
  // Trophy research (2026-11-29): each hunting ground's drop, worked into a small permanent upgrade. One each, like any research.
  { id: 'boneBeds', name: 'Bonemeal Beds', desc: 'You dig bonemeal deep into every plot. Crops grow 5% faster.', crowns: 800, items: { bonemeal: 40 }, gate: found('bones', 'Find bones'), effect: { kind: 'growth', amount: 0.05 } },
  { id: 'aprons', name: 'Leather Aprons', desc: 'Heavy leather aprons for the bench. Crafting yields 5% more.', crowns: 1000, items: { leather: 30 }, gate: found('boarHide', 'Find a boar hide'), effect: { kind: 'extra', skills: ['crafting'], amount: 0.05 } },
  { id: 'fangTinctures', name: 'Fang Tinctures', desc: 'Ground wolf fang, steeped in spirits. Each brew makes 5% more doses.', crowns: 1500, items: { wolfFang: 30 }, gate: found('wolfFang', 'Find a wolf fang'), effect: { kind: 'doses', amount: 0.05 } },
  { id: 'warPaint', name: 'Goblin War Paint', desc: 'War paint from a goblin recipe, made with goblin ears. You hit 5% more often.', crowns: 2500, items: { goblinEar: 40 }, gate: found('goblinEar', 'Find a goblin ear'), effect: { kind: 'accuracy', amount: 0.05 } },
  { id: 'scaleNets', name: 'Scale-Lined Nets', desc: 'Lurker scales sewn into every net and line. Fishing yields 5% more.', crowns: 4000, items: { lurkerScale: 30 }, gate: found('lurkerScale', 'Find a lurker scale'), effect: { kind: 'yield', skills: ['fishing'], amount: 0.05 } },
  { id: 'peltPacks', name: 'Pelt-Lined Packs', desc: 'Fell bear pelt sewn into the straps of every pack. You carry 5% more.', crowns: 6000, items: { bearPelt: 30 }, gate: found('bearPelt', 'Find a fell bear pelt'), effect: { kind: 'carry', amount: 0.05 } },
  { id: 'crystalFurnace', name: 'Crystal-Lined Furnace', desc: 'Magma crystals set into the furnace walls. Smelting gives 5% more bars.', crowns: 9000, items: { magmaCrystal: 40 }, gate: found('magmaCrystal', 'Find a magma crystal'), effect: { kind: 'bars', amount: 0.05 } },
  { id: 'seasonedRange', name: 'Seasoned Range', desc: 'The kitchen range, rubbed with troll fat and fired until it is black and smooth. Dishes are 5% less likely to burn.', crowns: 12000, items: { trollFat: 40 }, gate: found('trollFat', 'Find troll fat'), effect: { kind: 'burn', amount: 0.05 } },
  { id: 'guardianCogs', name: 'Guardian Cogs', desc: 'Cogs from the old guardians, fitted to your crew\'s tools. Hirelings gain 2 points of work rate.', crowns: 20000, items: { guardianCore: 30 }, gate: found('guardianCore', 'Find a guardian core'), effect: { kind: 'hireRate', amount: 0.02 } },
];

export const researched = (s: GameState, id: string): boolean => s.research.includes(id);

/**
 * The research tree (2026-12-14): seven branches (six until 2026-12-16), each read in order, so at most seven books are open at once (it was every
 * book whose level you had, about 20 around level 30). Ordered by level, except that the books that save raw
 * materials come before the optional ones near them, so the ages don't wait on those. Hunting follows the areas, with Weapon Drills where its price falls.
 */
export const RESEARCH_BRANCHES: { id: string; name: string; books: string[] }[] = [
  { id: 'metal', name: 'Mining and smelting', books: ['whetstones', 'smelt1', 'bellows', 'smelt2', 'smelt3', 'deepCharts'] },
  { id: 'building', name: 'Building', books: ['saw1', 'saw2', 'surveying', 'saw3'] },
  { id: 'storehouse', name: 'Storehouse', books: ['crates', 'shelving', 'cooper', 'framing'] }, // 2026-12-16; shelving was last in Building
  { id: 'crafting', name: 'Cord and rope', books: ['spin1', 'spin2', 'spin3'] },
  { id: 'food', name: 'Food and herbs', books: ['almanac', 'tideTables', 'kitchenNotes', 'herbal'] },
  { id: 'town', name: 'Trade and crew', books: ['ledgers', 'orderBook', 'foreman'] },
  { id: 'hunting', name: 'Hunting', books: ['boneBeds', 'aprons', 'drills', 'fangTinctures', 'warPaint', 'scaleNets', 'peltPacks', 'crystalFurnace', 'seasonedRange', 'guardianCogs'] },
];
/** The next book in a branch: the first you haven't read (older saves may have read past it). Undefined: all read. */
export const nextBook = (s: GameState, branch: (typeof RESEARCH_BRANCHES)[number]): ResearchDef | undefined => {
  const id = branch.books.find((b) => !researched(s, b));
  return id ? RESEARCH_BY_ID.get(id) : undefined;
};
/** Books you can study now: next in their branch, with the level or find they ask for. */
export const openResearch = (s: GameState): ResearchDef[] => RESEARCH_BRANCHES.map((b) => nextBook(s, b)).filter((r): r is ResearchDef => !!r && stepDone(s, r.gate));
const RESEARCH_BY_ID = new Map(RESEARCH.map((r) => [r.id, r]));

/**
 * Craft efficiency (2026-12-06): which family a recipe is in, by where it's made. Charcoal is left out (fuel, used
 * early), and so are fuel inputs (charcoal and coal): only the raw items a recipe turns into goods are multiplied.
 */
export type CraftFamily = 'smelt' | 'saw' | 'spin';
export const CRAFT_FAMILY: Partial<Record<string, CraftFamily>> = { furnace: 'smelt', sawpit: 'saw', masons: 'saw', bench: 'spin' };
/** Raw items per output, as a share of the best ratio: twice to start, then 1.5, 1.25 and 1 with each book (decided 2026-12-06: a later end to the Titanium age is fine). */
export const CRAFT_MULTS = [2, 1.5, 1.25, 1] as const;
/** On a By Hand and Habit run (no research) a family stays at 1.5, so the challenge isn't stuck at twice. */
export const NO_RESEARCH_MULT = 1.5;
export function craftMult(s: GameState, station: string): number {
  const fam = CRAFT_FAMILY[station];
  if (!fam) return 1;
  if (challengeOn(s, 'oldWays')) return NO_RESEARCH_MULT;
  let n = 0;
  for (const id of s.research) { const e = RESEARCH_BY_ID.get(id)?.effect; if (e?.kind === 'efficiency' && e.family === fam) n++; }
  return CRAFT_MULTS[Math.min(n, CRAFT_MULTS.length - 1)];
}
export function researchLock(s: GameState, r: ResearchDef): string | null {
  if (researched(s, r.id)) return 'Done';
  if (challengeOn(s, 'oldWays')) return 'No research on a By Hand and Habit run';
  if (!stepDone(s, r.gate)) return `Needs ${r.gate.label}`;
  const first = nextBook(s, RESEARCH_BRANCHES.find((b) => b.books.includes(r.id))!)!;
  if (first.id !== r.id) return `Study ${first.name} first`;
  return null;
}
export function doResearch(s: GameState, id: string): string | null {
  const r = RESEARCH.find((x) => x.id === id)!;
  const lock = researchLock(s, r);
  if (lock) return lock;
  if (s.crowns < researchCrowns(s, r) || !canAfford(s, r.items)) return 'Not enough crowns or materials';
  s.crowns -= researchCrowns(s, r);
  pay(s, r.items);
  s.research.push(id);
  addXp(s, 'construction', 10 * xpPerAction(1));
  log(s, `Studied ${r.name}. ${r.desc}`);
  return null;
}
/** A research book's price in crowns (By Hand and Habit's reward: 25% fewer). */
export const researchCrowns = (s: GameState, r: ResearchDef): number => Math.round(r.crowns * (challengeDone(s, 'oldWays') ? CHALLENGE_REWARD.researchCrowns : 1));
type Effect = { amount?: number; skills?: SkillId[] };
const NO_EFFECTS: Effect[] = [];
/** The books you've read, sorted by what they do: asked for all the time, and it changes only when you finish one. */
const readBooks = new WeakMap<string[], { count: number; kinds: Map<string, Effect[]> }>();
function readOf(read: string[], kind: ResearchEffect['kind']): Effect[] {
  let x = readBooks.get(read);
  if (!x || x.count !== read.length) {
    x = { count: read.length, kinds: new Map() };
    for (const id of read) {
      const e = RESEARCH_BY_ID.get(id)?.effect;
      if (e) x.kinds.set(e.kind, [...(x.kinds.get(e.kind) ?? []), e as Effect]);
    }
    readBooks.set(read, x);
  }
  return x.kinds.get(kind) ?? NO_EFFECTS;
}
/** The sum of one kind of research effect you've done. On a By Hand and Habit run, books do nothing. */
export function researchAmount(s: GameState, kind: ResearchEffect['kind'], skill?: SkillId): number {
  if (challengeOn(s, 'oldWays')) return 0;
  let a = 0;
  for (const e of readOf(s.research, kind)) {
    if (e.skills && skill && !e.skills.includes(skill)) continue;
    a += e.amount ?? 0;
  }
  return a;
}

// ---------- Seasons: always at work, only explained once you've read the Almanac ----------

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_TEXT: Record<Season, string> = {
  Spring: 'Plots planted in spring grow 10% faster and give one more.',
  Summer: 'Fishing is 10% faster.',
  Autumn: 'Woodcutting is 10% faster.',
  Winter: 'Mining is 10% faster, the taproom pays half as much again, and dishes burn less.',
};
export const season = (s: GameState): Season => SEASONS[Math.floor(((Math.floor(s.time / DAY_S) % 365) / 365) * 4)];
export const seasonSpeed = (s: GameState, skill: SkillId): number =>
  (season(s) === 'Summer' && skill === 'fishing') || (season(s) === 'Autumn' && skill === 'woodcutting') || (season(s) === 'Winter' && skill === 'mining') ? 0.1 : 0;

// ---------- Town events: one at a time, each lasting a day ----------

export interface EventDef { id: string; weight: number; msg: string; label: string }
export const EVENTS: EventDef[] = [
  { id: 'caravan', weight: 3, label: 'A caravan at the Inn', msg: 'A merchant caravan stops at the Inn. The taproom is busy today.' },
  { id: 'fair', weight: 3, label: 'Fair day', msg: 'The town holds a fair. People are in a buying mood today.' },
  { id: 'tinker', weight: 2, label: 'A tinker in town', msg: 'A travelling tinker is in town, sharpening tools.' },
  { id: 'storm', weight: 2, label: 'Stormy', msg: 'A storm rolls in off the hills. The fish go deep.' },
  { id: 'warmRain', weight: 2, label: 'Warm rain', msg: 'Warm rain overnight. The crops look heavy this morning.' },
  // Mistmere's weather, only once the high pass is open (the Mistmere diary asks for a char caught in it).
  { id: 'fog', weight: 1, label: 'Fog on Mistmere', msg: 'Fog lies thick on Mistmere today.' },
  // The Ashen Steps' weather, once the ash road is built: mining there is faster, the walk there slower.
  { id: 'ashfall', weight: 1, label: 'Ashfall', msg: 'Grey ash drifts down over the valley today. Up on the Steps, the seams crack open in the heat.' },
  { id: 'ghostLight', weight: 0, label: 'The ghost light', msg: '' }, // a secret's return, never rolled
];
export const EVENT_CHANCE = 0.2; // per in-game day
export const eventOn = (s: GameState, id: string): boolean => s.event?.id === id && s.time < s.event.until;

/** Each morning: maybe start a town event, and very rarely, something stranger. */
export function rollMorning(s: GameState, r: () => number): void {
  if (s.event && s.time >= s.event.until) s.event = null;
  // Once you've read the Almanac, the turn of a season is worth a line.
  if (s.research.includes('almanac') && season(s) !== season({ ...s, time: Math.max(0, s.time - DAY_S) } as GameState)) hint(s, `${season(s)} comes to the valley. ${SEASON_TEXT[season(s)]}`);
  // A secret: a ghost light settles on the anvil (1 in 400 mornings the first time; once you know to watch, 1 in 30).
  if (s.buildings.anvil && r() < secretChance(s, 'ghostLight')) {
    const first = !s.secrets.includes('ghostLight');
    secretFound(s, 'ghostLight');
    if (first) hint(s, 'Before dawn, a ghost light drifts in off the river and settles on your anvil. You work faster with it there.');
    else if (!s.event) { s.event = { id: 'ghostLight', until: s.time + DAY_S }; hint(s, 'The ghost light is back on your anvil this morning.'); }
  }
  // Climate Change (a challenge run): a storm every day.
  if (challengeOn(s, 'winter') && !s.event) { s.event = { id: 'storm', until: s.time + DAY_S }; hint(s, EVENTS.find((e) => e.id === 'storm')!.msg); return; }
  if (s.event || r() >= EVENT_CHANCE) return;
  const pool = EVENTS.filter((x) => (x.id !== 'fog' || s.projects.includes('highPass')) && (x.id !== 'ashfall' || s.projects.includes('ashRoad')));
  let pick = r() * pool.reduce((a, e) => a + e.weight, 0);
  const e = pool.find((x) => (pick -= x.weight) < 0) ?? pool[0];
  s.event = { id: e.id, until: s.time + DAY_S };
  hint(s, e.msg);
  // Warm rain: one more crop from each sown plot, spread over the picks left (2026-12-10; it was one more pick).
  if (e.id === 'warmRain') for (const b of s.beds) if (b.plantedAt !== null && b.left > 0) b.per = (b.per ?? 1) + 1 / b.left;
}

/** Event and secret speed bonuses for a skill (the tinker, the storm, the ghost light). */
export const eventSpeed = (s: GameState, skill: SkillId): number =>
  (eventOn(s, 'tinker') && (skill === 'mining' || skill === 'woodcutting') ? 0.1 : 0)
  - (eventOn(s, 'storm') && skill === 'fishing' && !challengeDone(s, 'winter') ? 0.15 : 0) // Climate Change's reward: storms don't slow you
  + (s.secrets.includes('ghostLight') && skill === 'smithing' ? 0.02 : 0)
  + (eventOn(s, 'ghostLight') && skill === 'smithing' ? 0.1 : 0);

// ---------- Secrets: rare things, found by chance ----------

/** Each secret: its name, what it did for you, and where and when it turns up (shown once found). */
export const SECRETS: Record<string, { name: string; text: string; where: string }> = {
  ghostLight: { name: 'The ghost light', text: 'Smithing has been a little faster since, and much faster on the mornings it comes back.', where: 'At your anvil, in the morning.' },
  moonpearl: { name: 'Moonpearls', text: 'Caught in night frenzies. They glow in the Storehouse.', where: 'Fishing in a frenzy, at night.' },
  goblinMail: { name: 'Goblin mail', text: "Letters carried by dune goblins. Each one says where a stash is hidden.", where: 'In the pockets of dune goblins on the Saltreach.' },
  salamanders: { name: 'Salamanders', text: 'Seen at night in the hot springs on the Ashen Steps. Since then your dishes burn a little less.', where: 'Exploring the Ashen Steps at night, in the hot springs.' },
  // Eight more (2026-12-01), one for each skill or area that had none.
  ringingStone: { name: 'The ringing stone', text: 'A stone in the quarry that rings when struck in the morning. Since then you find gems a little more often.', where: 'Mining the quarry in Kettle Hollow, in the morning.' },
  owlOak: { name: 'The owl in the oak', text: 'An owl nests in a hollow oak in the grove. Following its flights, you find shortcuts a little more often.', where: 'Chopping oak, in the evening.' },
  fairyRing: { name: 'A fairy ring', text: 'Mushrooms came up in a ring round one of your plots on an autumn night. A ringed plot gives one more at every harvest, and each time the ring comes back it circles another plot.', where: 'Harvesting your plots at night, in autumn.' },
  whiteStag: { name: 'The white stag', text: 'Seen on a winter morning in Greyback Hills. You have explored a little faster since.', where: 'Exploring Greyback Hills on a winter morning.' },
  drownedBell: { name: 'The drowned bell', text: 'A bell rings under the water off Bluewater Isle in a storm. Frenzies come a little more often since you heard it.', where: 'Fishing off Bluewater Isle during a storm.' },
  mistLights: { name: 'Lights over Mistmere', text: 'Green lights move across the sky over Mistmere on winter nights. Your enchanting has been a little stronger since.', where: 'Working at Mistmere on a winter night.' },
  riverBottle: { name: 'A bottle at the river mouth', text: 'Bottles wash down to the river mouth with notes inside. Each one says where a few cut sapphires are hidden.', where: 'Fishing for salmon at the river mouth on the Saltreach.' },
  smithMural: { name: "The old smiths' mural", text: 'A painted wall in the ruins of Emberfall shows the old smiths at work. You learn a little more from every forging since.', where: 'Exploring the ruins of Emberfall at night.' },
};
/**
 * Leads (2026-12-01): one vague hint per secret, giving away one of the things it needs (a place, a time or the
 * weather), in the order you're likely to reach them. The Secrets tab shows the first one not found yet that's in
 * reach this run (`can`: you could be in the right place doing the right thing).
 */
export const SECRET_LEADS: { id: string; hint: string; can: (s: GameState) => boolean }[] = [
  { id: 'ringingStone', hint: 'Mine the quarry early one morning, and listen.', can: () => true },
  { id: 'ghostLight', hint: 'Smiths who start before dawn sometimes have company.', can: (s) => !!s.buildings.anvil },
  { id: 'owlOak', hint: 'Stay in the oak grove late one day.', can: (s) => s.discovered.includes('hardwood') || s.discovered.includes('coastOaks') },
  { id: 'whiteStag', hint: 'Greyback Hills are worth walking in the snow.', can: (s) => s.discovered.includes('ironOre') },
  { id: 'fairyRing', hint: 'Keep an eye on your plots in the autumn.', can: (s) => !!s.buildings.plot },
  { id: 'moonpearl', hint: 'A frenzy after dark can bring up more than fish.', can: (s) => !!s.buildings.dock },
  { id: 'riverBottle', hint: 'Things wash down to the river mouth.', can: (s) => s.discovered.includes('mouthSalmon') },
  { id: 'goblinMail', hint: "Check a dune goblin's pockets.", can: (s) => s.discovered.includes('enemy:4') },
  { id: 'drownedBell', hint: 'Fish off Bluewater Isle when the weather turns.', can: (s) => s.projects.includes('ferry') && !!s.buildings.dock },
  { id: 'mistLights', hint: 'Look up over Mistmere in the winter.', can: (s) => s.projects.includes('highPass') },
  { id: 'salamanders', hint: 'The hot springs on the Ashen Steps are worth a look after dark.', can: (s) => s.projects.includes('ashRoad') },
  { id: 'smithMural', hint: 'Walk the ruins of Emberfall by lamplight.', can: (s) => s.projects.includes('oldWay') },
];
/** The next lead to show: the first secret not found yet that's in reach this run, or null. */
export const nextSecretLead = (s: GameState): string | null => SECRET_LEADS.find((l) => !s.secrets.includes(l.id) && l.can(s))?.hint ?? null;

/** Have you found this secret (in any run)? */
export const hasSecret = (s: GameState, id: string): boolean => s.secrets.includes(id);
/** Secret effects (2026-12-01): small, permanent and earned, like every other bonus. */
export const SECRET_EFFECT = { gems: 0.05, shortcuts: 1.1, explore: 1.05, frenzy: 1.1, enchant: 1.02, smithXp: 1.01, bottleSapphires: 2 } as const;

/** A secret turns up: log it the first time in full, then briefly. Returns true if it was the first time. */
export function secretSeen(s: GameState, id: string, first: string, again: string): boolean {
  const isFirst = !hasSecret(s, id);
  secretFound(s, id);
  hint(s, isFirst ? first : again);
  return isFirst;
}

export function secretFound(s: GameState, id: string): void {
  if (!s.secrets.includes(id)) { s.secrets.push(id); s.tally[`secretAt:${id}`] = s.time; } // when, for its sheet
  tally(s, `secret:${id}`);
}
/**
 * Each secret's odds, 1 in [first time, after that] (design doc: Secrets). A roll is whatever you do there: a swing, a
 * catch, a kill, a harvest, a stretch of exploring or a morning. Evened out on 2026-12-15 from measured hours, because
 * swings take seconds and stretches take minutes: the quick ones are rarer now and the exploring ones more common.
 */
export const SECRET_ODDS: Record<string, [first: number, again: number]> = {
  ghostLight: [400, 30], moonpearl: [1200, 120], goblinMail: [3000, 300], ringingStone: [1500, 350], owlOak: [2000, 300],
  fairyRing: [150, 30], whiteStag: [100, 20], drownedBell: [200, 30], mistLights: [300, 200], salamanders: [25, 8],
  riverBottle: [3500, 1600], smithMural: [11, 4],
};
/** A secret's chance: rare the first time, then more common once you know what to look for. */
export const secretChance = (s: GameState, id: string): number => 1 / SECRET_ODDS[id][s.secrets.includes(id) ? 1 : 0];

// ---------- Area bonuses from diaries and research, for the engine ----------

// Diary boons are account-wide (small, and kept through retirement); research adds to them.
/** Is this area's area build built? */
export const areaBuilt = (s: GameState, area: number): boolean => { const p = areaBuild(area); return !!p && s.projects.includes(p.id); };
export const areaTripMult = (s: GameState, area: number): number => 1 - researchAmount(s, 'trips') - heirloomTrips(s) - (diaryDone(s, 1) ? 0.02 : 0) - (areaBuilt(s, area) ? AREA_BUILD_TRIP : 0) - (huntDone(s, area) ? HUNT.trip : 0) - (challengeDone(s, 'light') ? CHALLENGE_REWARD.lightTrips : 0) + (area === 7 && eventOn(s, 'ashfall') ? 0.1 : 0);
/** The Ashen Steps diary's boon: every smelt is 2% faster. */
export const diarySmeltMult = (s: GameState): number => (diaryDone(s, 7) ? 1.02 : 1);
/** The Hollowcrown diary's boon: 2% more planks from sawing. The Emberfall diary's: Smithing XP 3% higher. */
export const diaryPlankMult = (s: GameState): number => (diaryDone(s, 8) ? 1.02 : 1);
export const diarySmithXp = (s: GameState): number => (diaryDone(s, 9) ? 1.03 : 1) * (hasSecret(s, 'smithMural') ? SECRET_EFFECT.smithXp : 1);
export const areaYieldMult = (s: GameState, _n: NodeDef): number => (diaryDone(s, 2) ? 1.01 : 1);
export const diaryXpMult = (s: GameState): number => (diaryDone(s, 3) ? 1.01 : 1) * (diaryDone(s, 10) ? 1.03 : 1);
export const diaryHireRate = (s: GameState): number => (diaryDone(s, 4) ? 0.01 : 0);
export const gemMult = (s: GameState, _rung: number, _gem: 'sapphire' | 'ruby'): number => 1 + researchAmount(s, 'gems') + (diaryDone(s, 5) ? 0.1 : 0) + (hasSecret(s, 'ringingStone') ? SECRET_EFFECT.gems : 0) + diveGems(s); // and the Dive Crew
export const hirelingAreaMult = (_s: GameState, _rung: number): number => 1;
export const frenzyMult = (s: GameState, _n: NodeDef): number => (hasSecret(s, 'drownedBell') ? SECRET_EFFECT.frenzy : 1) * (1 + researchAmount(s, 'frenzy'));
