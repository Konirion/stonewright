// Areas and exploration (design doc: Areas and exploration). No DOM.
// Things in an area start hidden. Exploring takes time; each stretch has a chance to turn up the next thing there.
// Finding a spot doesn't unlock it: level, tool and project requirements still apply.
import { findNode } from './lookup';
import { GameState } from './state';
import { addToStorehouse, agilityLevel, dayPhase, hint, level, log } from './engine';
import { season, secretChance, secretFound, secretSeen } from './journal';
import { VALLEY_AREAS, xpPerAction } from './formulas';
import { ItemId, NODES } from './data';
import { canFight, foods } from './combat';

export interface AreaDef { rung: number; name: string; short: string; place: string }
/** The valley, from the village outwards. `place` reads in a sentence: "in Kettle Hollow", "on the Saltreach". */
export const AREAS: AreaDef[] = [
  { rung: 1, name: 'Kettle Hollow', short: 'Kettle Hollow', place: 'in Kettle Hollow' },
  { rung: 2, name: 'Greyback Hills', short: 'Greyback Hills', place: 'in Greyback Hills' },
  { rung: 3, name: 'Valley Head', short: 'Valley Head', place: 'at Valley Head' },
  { rung: 4, name: 'The Saltreach', short: 'Saltreach', place: 'on the Saltreach' },
  { rung: 5, name: 'Bluewater Isle', short: 'Bluewater Isle', place: 'on Bluewater Isle' },
  // The high country, over the high pass from the valley head.
  { rung: 6, name: 'Mistmere', short: 'Mistmere', place: 'at Mistmere' },
  { rung: 7, name: 'The Ashen Steps', short: 'Ashen Steps', place: 'on the Ashen Steps' },
  { rung: 8, name: 'Hollowcrown', short: 'Hollowcrown', place: 'in Hollowcrown' },
  { rung: 9, name: 'Emberfall', short: 'Emberfall', place: 'at Emberfall' },
  // The last age (plan: docs/PLAN_LAST_SEAM.md): the shaft behind the old forge at Emberfall.
  { rung: 10, name: 'The Last Seam', short: 'Last Seam', place: 'in the Last Seam' },
];
export const areaName = (rung: number): string => AREAS.find((a) => a.rung === rung)?.name ?? `Area ${rung}`;
export const areaPlace = (rung: number): string => AREAS.find((a) => a.rung === rung)?.place ?? `in area ${rung}`;
/** "walking out to Greyback Hills" / "to Kettle Hollow". */
export const areaTo = (rung: number): string => {
  const n = areaName(rung);
  return n.startsWith('The ') ? `the ${n.slice(4)}` : n;
};

/** What exploring each area turns up, in order. Node ids, `enemy:N` for a hunting ground, and two crossings. */
export interface Discovery { id: string; label: string }
export const DISCOVERIES: Record<number, Discovery[]> = {
  // The quarry, the clay bank and the pines are known from the start; copper and tin are the first thing to find.
  1: [
    { id: 'stone', label: 'the quarry' }, { id: 'clay', label: 'a clay bank' }, { id: 'softwood', label: 'a pine stand' },
    { id: 'bronzeOre', label: 'copper and tin' }, { id: 'shrimp', label: 'the shrimp shallows' }, { id: 'enemy:1', label: 'rats in the quarry' },
  ],
  2: [{ id: 'ironOre', label: 'an iron vein' }, { id: 'silverOre', label: 'a silver seam' }, { id: 'hillPines', label: 'a stand of old pines' }, { id: 'enemy:2', label: 'boar tracks' }],
  3: [
    { id: 'coal', label: 'a coal seam' }, { id: 'deepIron', label: 'a deep iron vein' }, { id: 'hardwood', label: 'an oak grove' },
    { id: 'salmon', label: 'a salmon run' }, { id: 'enemy:3', label: 'a wolf den' },
    // The valley's last find (2026-12-04; it was the Saltreach's first): the bridge built here opens the Saltreach.
    { id: 'crossing', label: 'a place to cross the river' },
  ],
  4: [
    { id: 'titaniumOre', label: 'a titanium lode' },
    { id: 'goldOre', label: 'a gold vein' }, { id: 'coastOaks', label: 'oaks along the coast' }, { id: 'mouthSalmon', label: 'big salmon at the river mouth' }, { id: 'enemy:4', label: 'a goblin camp' }, { id: 'island', label: 'an island on the horizon' },
  ],
  5: [{ id: 'cobaltOre', label: 'a black-rock cobalt seam' }, { id: 'exotic', label: 'a teak forest' }, { id: 'tuna', label: 'the tuna grounds' }, { id: 'enemy:5', label: 'lurkers on the reef' }],
  8: [{ id: 'ironwood', label: 'an ironwood stand' }, { id: 'enemy:8', label: 'moss trolls under the roots' }],
  9: [{ id: 'orichalcumOre', label: 'orichalcum scrap in the ruined forge halls' }, { id: 'shark', label: 'sharks in the old harbour' }, { id: 'enemy:9', label: 'guardians on watch in the ruins' },
    // The halls (2026-12-19): one every stretch, once everything else here is found.
    { id: 'hall:cook', label: 'a ruined cook hall' }, { id: 'hall:guard', label: 'a guard room' }, { id: 'hall:net', label: 'a net loft over the harbour' },
    { id: 'hall:herb', label: 'a walled herb court' }, { id: 'hall:slag', label: 'a slag yard' }, { id: 'hall:rune', label: 'a room covered in runes' }],
  7: [{ id: 'adamantineOre', label: 'an adamantine seam in the obsidian' }, { id: 'cinderSeam', label: 'a cinder seam of hot black coal' }, { id: 'crayfish', label: 'crayfish in the hot springs' }, { id: 'enemy:7', label: 'magma elementals at the vents' }],
  10: [{ id: 'seamOre', label: 'the seam the old smiths never finished' }, { id: 'enemy:10', label: 'something moving in the deep shaft' }],
  6: [{ id: 'mithrilOre', label: 'a pale mithril lode above the lake' }, { id: 'lakeChar', label: 'char rising in the lake' }, { id: 'yew', label: 'a yew wood on the far shore' }, { id: 'enemy:6', label: 'fell bear tracks' }],
};
export const ALL_DISCOVERIES: string[] = Object.values(DISCOVERIES).flat().map((d) => d.id);
/** Known from the start: the quarry, the clay bank and the pine stand. */
export const STARTING_DISCOVERIES: string[] = ['stone', 'clay', 'softwood'];

export const discovered = (s: GameState, id: string): boolean => s.discovered.includes(id);
/** Which area a node or hunting ground is found in. */
export const discoveryArea = (id: string): number => Number(Object.entries(DISCOVERIES).find(([, ds]) => ds.some((d) => d.id === id))?.[0] ?? 1);

/**
 * You only find what you could use: a spot once you have the level (and building) for it, hunting grounds once you
 * can fight there, the river crossing (at Valley Head) after the Iron age and the island after Steel. The Saltreach
 * needs the river bridge; Bluewater Isle needs the ferry.
 */
function reachable(s: GameState, area: number, d: Discovery): boolean {
  if (area === 4 && !s.projects.includes('bridge')) return false;
  if (area === 5 && !s.projects.includes('ferry')) return false;
  if (area === 6 && !s.projects.includes('highPass')) return false;
  if (area === 7 && !s.projects.includes('ashRoad')) return false;
  if (area === 8 && !s.projects.includes('gorgeBridge')) return false;
  if (area === 9 && !s.projects.includes('oldWay')) return false;
  if (area === 10 && !s.projects.includes('oldForge')) return false;
  if (d.id === 'crossing') return s.trials.includes('iron'); // the Steel age: the bridge is its project
  if (d.id === 'island') return s.trials.includes('steel'); // the Titanium age: the ferry is its project
  if (d.id.startsWith('enemy:')) return canFight(s) && (area <= 2 || s.projects.includes('yard'));
  const n = findNode(d.id);
  if (!n) return true;
  if (n.building && !s.buildings[n.building]) return false;
  return level(s, n.skill) >= n.level;
}
/** Could exploring turn this up right now (you've the level and the way there)? */
export const canFind = (s: GameState, id: string): boolean => {
  const area = discoveryArea(id);
  const d = (DISCOVERIES[area] ?? []).find((x) => x.id === id);
  return !!d && !discovered(s, id) && reachable(s, area, d) && !exploreLock(s, area);
};
/** Further areas open once you've found something of your own in the one before (copper and tin, in Kettle Hollow). */
export const areaOpen = (s: GameState, area: number): boolean =>
  // Mistmere is reached over the high pass from the valley head, not from the isle: the pass is what opens it.
  area === 4 ? s.projects.includes('bridge') : area === 5 ? s.projects.includes('ferry') : area === 6 ? s.projects.includes('highPass') : area === 7 ? s.projects.includes('ashRoad') : area === 8 ? s.projects.includes('gorgeBridge') : area === 9 ? s.projects.includes('oldWay') : area === 10 ? s.projects.includes('oldForge')
    : (DISCOVERIES[area - 1] ?? []).some((d) => !STARTING_DISCOVERIES.includes(d.id) && discovered(s, d.id));
/** What exploring this area could find next, or null. */
export function nextDiscovery(s: GameState, area: number): Discovery | null {
  return (DISCOVERIES[area] ?? []).find((d) => !discovered(s, d.id) && reachable(s, area, d)) ?? null;
}
export function exploreLock(s: GameState, area: number): string | null {
  if (area === 6 && !s.projects.includes('highPass')) return 'Needs the high pass stabilised';
  if (area === 7 && !s.projects.includes('ashRoad')) return 'Needs the ash road';
  if (area === 8 && !s.projects.includes('gorgeBridge')) return 'Needs the gorge bridge';
  if (area === 9 && !s.projects.includes('oldWay')) return 'Needs the old way cleared';
  if (area === 10 && !s.projects.includes('oldForge')) return 'Needs the old forge relit';
  if (area === 4 && !s.projects.includes('bridge')) return 'Needs the river bridge';
  if (area === 5 && !s.projects.includes('ferry')) return 'Needs the island ferry';
  if (area > 1 && !areaOpen(s, area)) return 'Explore closer to home first';
  if (expedition(s, area) && !rationFor(s)) return 'Bring food: outside the valley, each stretch takes one';
  return null; // with nothing new to find, exploring here is foraging
}

/**
 * Expeditions (design doc: Areas and exploration, Expeditions): outside the valley, each stretch of exploring
 * eats one piece of food from the Storehouse, the plainest first, so your best dishes stay for fighting.
 */
/** Outside the valley (the Saltreach on), each stretch of exploring is an expedition. */
export const expedition = (_s: GameState, area: number): boolean => area > VALLEY_AREAS;
export const rationFor = (s: GameState): ItemId | null => [...foods()].reverse().find((f) => (s.bank[f] ?? 0) >= 1) ?? null;
/** Eat the ration for one stretch. False if there's nothing to eat. */
export function eatRation(s: GameState): boolean {
  const f = rationFor(s);
  if (!f) return false;
  s.bank[f] = (s.bank[f] ?? 0) - 1;
  return true;
}
/** Nothing new to find here right now, so a stretch forages instead. */
export const foraging = (s: GameState, area: number): boolean => !exploreLock(s, area) && !nextDiscovery(s, area);
/** How many of an area's discoveries you've made, of how many. */
export const exploredCount = (s: GameState, area: number): [number, number] => {
  const ds = DISCOVERIES[area] ?? [];
  return [ds.filter((d) => discovered(s, d.id)).length, ds.length];
};
/** Areas on the Explore page: Kettle Hollow, plus any where you've found something or could find something now. */
export const knownAreas = (s: GameState): number[] => AREAS.map((a) => a.rung)
  .filter((r) => r === 1 || (areaOpen(s, r) && (exploredCount(s, r)[0] > 0 || !!nextDiscovery(s, r))));

/** A stretch of exploring: 1, 1.5 and 2 minutes in the valley; outside it, 5 minutes on the Saltreach and 1.8x each area on. */
export const exploreSeconds = (area: number): number => (area <= VALLEY_AREAS ? [60, 90, 120][Math.max(0, area - 1)] : 300 * 1.8 ** (area - VALLEY_AREAS - 1));
/**
 * A stretch runs in parts of about a minute, like a bar's heats (2026-12-04): the bar fills once a part, and the find
 * (or forage) is rolled when the last part is done. Same total time and odds as one long stretch.
 */
export const exploreParts = (area: number): number => Math.max(1, Math.round(exploreSeconds(area) / 60));
/** Each stretch finds the next thing 1 time in 4, and the 6th stretch always does. */
export const EXPLORE = { chance: 0.25, pity: 6, agilityActions: 10 };

/**
 * Foraging (design doc: Areas and exploration, Foraging): once an area has nothing new you could find, a stretch there
 * turns up a little of what grows or lies about. Slow on purpose: berries keep you fighting before you can cook,
 * and the raw finds are far below gathering. A fifth of a stretch's Agility, so it doesn't replace trips.
 */
export const FORAGE = { berryChance: 0.5, berries: [2, 4], findChance: 1 / 3, finds: [1, 3], agilityActions: 2, berriesPerAgility: 0.04 } as const;
/** You get better at foraging as you do it: +4% berries per Agility level past 1, topping out at Agility 25 (about 2x). Past that, cooking is the food source. */
export const BERRY_AGILITY_CAP = 25;
export const berryMult = (s: GameState): number => 1 + FORAGE.berriesPerAgility * (Math.min(agilityLevel(s), BERRY_AGILITY_CAP) - 1);
const between = (roll: () => number, [lo, hi]: readonly [number, number]) => lo + Math.floor(roll() * (hi - lo + 1));

function forage(s: GameState, area: number, roll: () => number): void {
  // Mistmere: wild cloudberries on the slopes above the lake, a food crop you can also grow at home.
  if (area === 6 && roll() < FORAGE.berryChance) {
    if (!(s.tally.wildCloudberries ?? 0)) hint(s, 'Cloudberries grow wild on the slopes above Mistmere.');
    const n = between(roll, FORAGE.berries);
    addToStorehouse(s, 'cloudberries', n);
    s.tally.wildCloudberries = (s.tally.wildCloudberries ?? 0) + n;
  }
  // The Ashen Steps: wild starfennel on the warm slopes, and at night, now and then, salamanders in the hot springs.
  if (area === 7) {
    if (roll() < FORAGE.berryChance) {
      if (!(s.tally.wildStarfennel ?? 0)) hint(s, 'Starfennel grows wild on the warm slopes of the Ashen Steps.');
      const n = between(roll, FORAGE.berries);
      addToStorehouse(s, 'starfennel', n);
      s.tally.wildStarfennel = (s.tally.wildStarfennel ?? 0) + n;
    }
    if (dayPhase(s) === 'Night' && roll() < secretChance(s, 'salamanders')) {
      const first = !s.secrets.includes('salamanders');
      secretFound(s, 'salamanders');
      hint(s, first
        ? 'In the dark, small fire-coloured lizards are moving in the hot springs. Salamanders. You watch them for a long time, and come home with a feel for heat.'
        : 'The salamanders are out in the hot springs again.');
    }
  }
  // Emberfall: wild dragonroot grows in the warm rubble.
  if (area === 9 && roll() < FORAGE.berryChance) {
    if (!(s.tally.wildDragonroot ?? 0)) hint(s, 'Dragonroot grows wild in the warm rubble at Emberfall.');
    const n = between(roll, FORAGE.berries);
    addToStorehouse(s, 'dragonroot', n);
    s.tally.wildDragonroot = (s.tally.wildDragonroot ?? 0) + n;
  }
  if (area === 1 && roll() < FORAGE.berryChance) {
    if (!s.bank.berries && !(s.tally.berries ?? 0)) hint(s, 'You find wild berries in Kettle Hollow. You can eat them raw in a fight.');
    const n = Math.round(between(roll, FORAGE.berries) * berryMult(s));
    addToStorehouse(s, 'berries', n);
    s.tally.berries = (s.tally.berries ?? 0) + n;
  }
  // A little of what's lying about: the items of spots you've found here.
  const items = [...new Set(NODES.filter((n) => n.rung === area && discovered(s, n.id)).map((n) => n.item))];
  if (items.length && roll() < FORAGE.findChance) addToStorehouse(s, items[Math.floor(roll() * items.length)], between(roll, FORAGE.finds));
}

/** Finish one stretch of exploring. Returns true if the job should stop (you've just found the last thing). */
export function finishStretch(s: GameState, area: number, roll: () => number, addAgility: (s: GameState, xp: number) => void): boolean {
  // Secrets (2026-12-01): the white stag on a winter morning in Greyback Hills, the mural in Emberfall at night.
  if (area === 2 && dayPhase(s) === 'Morning' && season(s) === 'Winter' && roll() < secretChance(s, 'whiteStag'))
    secretSeen(s, 'whiteStag', 'A white stag stands on the ridge above you in the snow. It watches you for a moment, then it is gone.', 'The white stag is on the ridge again.');
  if (area === 9 && dayPhase(s) === 'Night' && roll() < secretChance(s, 'smithMural'))
    secretSeen(s, 'smithMural', 'By lamplight you find a painted wall in the ruins: the old smiths at their forges, every step of the work shown. You study it for a long time.', "You stop at the old smiths' mural again on the way past.");
  const d = nextDiscovery(s, area);
  if (!d) {
    addAgility(s, FORAGE.agilityActions * xpPerAction(Math.max(1, area)));
    forage(s, area, roll);
    return false;
  }
  addAgility(s, EXPLORE.agilityActions * xpPerAction(Math.max(1, area)));
  s.explorePity[area] = (s.explorePity[area] ?? 0) + 1;
  // Copper and tin always turn up on your first stretch: it's the tutorial's find.
  if (d.id === 'bronzeOre' || d.id.startsWith('hall:') || s.explorePity[area] >= EXPLORE.pity || roll() < EXPLORE.chance) {
    s.explorePity[area] = 0;
    s.discovered.push(d.id);
    hint(s, `Exploring ${areaPlace(area)}, you find ${d.label}.`);
    if (d.id.startsWith('hall:')) log(s, 'The old smiths left it as it was. You could restore it: see Projects in Town.');
    if (d.id === 'crossing') log(s, 'You find a place to cross the river. The town could build a bridge there.');
    if (d.id === 'island') log(s, 'You can see an island out past the reef. A ferry could reach it.');
  }
  if (d.id === 'bronzeOre' && discovered(s, d.id)) log(s, 'Copper and tin: mine them for Bronze.');
  if (!nextDiscovery(s, area)) {
    hint(s, `You've found everything you can use ${areaPlace(area)} so far. Exploring here again forages instead.`);
    return true;
  }
  return false;
}

/** Saves from before exploration: count everything you'd already reached as found. */
export function migrateDiscoveries(s: GameState, levelOf: (skill: string) => number, nodes: { id: string; skill: string; level: number; rung: number; item: string }[]): string[] {
  const found = new Set(STARTING_DISCOVERIES);
  for (const n of nodes) {
    if (levelOf(n.skill) >= n.level || (s.bank[n.item as keyof typeof s.bank] ?? 0) > 0 || (s.tally[n.item] ?? 0) > 0) found.add(n.id);
  }
  if (s.projects.includes('bridge') || s.trials.includes('steel')) found.add('crossing');
  if (s.trials.includes('titanium')) found.add('island');
  for (let a = 1; a <= AREAS.length; a++) if ((DISCOVERIES[a] ?? []).some((d) => found.has(d.id) && !d.id.startsWith('enemy') && d.id !== 'crossing' && d.id !== 'island')) found.add(`enemy:${a}`);
  return [...found];
}
