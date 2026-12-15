// What a quest step still needs (2026-12-12): the levels, materials and builds in the way, each with the screen where
// you get it, for the Journal's quest steps and the Work screen's hints (nudges.ts). Found from the anonymous stats: a
// player sat at "Build the training yard" with nothing saying it needs Cooking 5. No DOM: screens are named the way
// the UI's viewOf names them ('work:cooking', 'town:projects'). Text follows docs/WRITING_STYLE.md.
import { DISCS, HEART, discsDone, heartLock } from './star';
import { BUILDINGS, CROPS, DISHES, GEAR_PIECES, ITEMS, METALS, NODES, PROJECTS, RECIPES, SKILLS, gearItem, itemName, projectRef, type Cost, type ItemId, type SkillId } from './data';
import { buildingLock, have, level, nodeLock, recipeLock, toolCraftCost, toolCraftLock } from './engine';
import { areaLoot, areaMetal, armourShort, bossReadyLevel, enemyByArea, fightLock } from './combat';
import { areaPlace, areaTo, exploreLock } from './explore';
import { outpostKey, stillNeeded } from './funding';
import { projectNeed, stageNow, underWay, workShare, workWords } from './staged';
import { leadershipLevel } from './engine';
import { currentQuest, stepDone, type Step } from './journal';
import { outpostDef, outpostLock } from './outposts';
import type { GameState } from './state';
import { projectLock } from './town';

/** Where to go for it: a screen, and the button on it to scroll to (its data-act). */
export interface Go { view: string; act?: string }
export interface Need {
  /** level: a skill level. item: materials or crowns. build: something to build or find first. do: ready, or advice (a whole sentence). */
  kind: 'level' | 'item' | 'build' | 'do';
  /** "Cooking 5", "20 more firebricks", "the Kitchen", or the sentence. */
  text: string;
  /** Your level now, for a level. */
  at?: number;
  go: Go | null;
}

const cap = (t: string): string => `${t[0].toUpperCase()}${t.slice(1)}`;
export const listOf = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);

/** Where an item comes from: what you can do now first, then what's in the way of it. */
export function itemGo(s: GameState, k: ItemId): Go | null {
  const rs = RECIPES.filter((r) => (r.outputs as Cost)[k]);
  const r = rs.find((x) => !recipeLock(s, x));
  if (r) return { view: `work:${r.skill}`, act: `craft:${r.id}` };
  const ns = NODES.filter((n) => n.item === k);
  const n = ns.find((x) => !nodeLock(s, x));
  if (n) return { view: `work:${n.skill}`, act: `gather:${n.id}` };
  if (rs.length) return s.buildings[rs[0].station] ? { view: `work:${rs[0].skill}` } : { view: 'build:build', act: `build:${rs[0].station}` };
  if (ns.length) return s.discovered.includes(ns[0].id) ? { view: `work:${ns[0].skill}` } : { view: 'explore', act: `explore:${ns[0].rung}` };
  if (CROPS.some((c) => c.id === k)) return { view: 'work:farming' };
  if (DISHES.some((d) => d.id === k)) return { view: 'work:cooking', act: `cook:${k}` };
  if (METALS.some((m) => k.startsWith(m.id))) return { view: 'work:smithing', act: `craft:${k}` };
  for (let a = 1; a <= 10; a++) if (areaLoot(a).includes(k) || enemyByArea(a).drop === k) return { view: 'work:attack', act: `fight:${a}` };
  return null;
}

const levelNeed = (s: GameState, id: SkillId, want: number): Need[] => (level(s, id) >= want ? []
  : [{ kind: 'level', text: `${SKILLS.find((x) => x.id === id)!.name} ${want}`, at: level(s, id), go: { view: `work:${id}` } }]);

function costNeeds(s: GameState, crowns: number, items: Cost): Need[] {
  const out: Need[] = (Object.entries(items) as [ItemId, number][]).map(([k, n]) => [k, Math.ceil(n - have(s, k) - 1e-9)] as const).filter(([, n]) => n > 0)
    .map(([k, n]) => ({ kind: 'item', text: `${n.toLocaleString('en-GB')} more ${itemName(k, n).toLowerCase()}`, go: itemGo(s, k) }));
  const c = Math.ceil(crowns - s.crowns - 1e-9);
  if (c > 0) out.push({ kind: 'item', text: `${c.toLocaleString('en-GB')} more crowns`, go: { view: 'town:board' } });
  return out;
}

/** A lock's words ("Needs the Kitchen", "Needs Cooking 5") as a need, sent to where it's dealt with. */
function lockNeed(s: GameState, lock: string): Need[] {
  const sk = SKILLS.find((x) => new RegExp(`^Needs ${x.name} \\d+$`).test(lock));
  if (sk) return levelNeed(s, sk.id, Number(lock.match(/\d+$/)![0]));
  if (/^Not found yet/.test(lock)) return [{ kind: 'do', text: `${lock.replace(/: keep exploring$/, ': explore more')}.`, go: { view: 'explore' } }];
  if (/bigger Storehouse/.test(lock)) return [{ kind: 'do', text: `${lock}.`, go: { view: 'build:storage' } }];
  if (/weapon/.test(lock)) return [{ kind: 'do', text: /^(Forge|Wield)/.test(lock) ? `${lock}.` : 'Forge a weapon first.', go: { view: /^Wield/.test(lock) ? 'work:attack' : 'work:smithing' } }];
  const what = lock.replace(/^Needs /, '');
  const b = BUILDINGS.find((x) => what === x.name || what === `the ${x.name}`);
  if (b) return [{ kind: 'build', text: `the ${b.name}`, go: { view: 'build:build', act: `build:${b.id}` } }];
  const p = PROJECTS.find((x) => what === projectRef(x));
  if (p) return [{ kind: 'build', text: what, go: { view: 'town:projects', act: `project:${p.id}` } }];
  return [{ kind: 'do', text: `${lock}.`, go: null }];
}

/** What an unfinished quest step still needs, most basic first. Empty once the step is done. */
export function stepNeeds(s: GameState, st: Step): Need[] {
  const n = st.need;
  if (!n || stepDone(s, st)) return [];
  if (n.kind === 'discover') {
    const area = NODES.find((x) => x.id === n.id)?.rung ?? 1;
    const lock = exploreLock(s, area);
    return [{ kind: 'do', text: lock ? `${lock}.` : `Explore ${areaTo(area)}.`, go: { view: lock && /^Bring food/.test(lock) ? 'work:cooking' : 'explore', act: `explore:${area}` } }];
  }
  if (n.kind === 'buildings') {
    return n.ids.filter((id) => !s.buildings[id]).flatMap((id) => {
      const b = BUILDINGS.find((x) => x.id === id)!;
      const go = { view: 'build:build', act: `build:${id}` };
      const lock = buildingLock(s, id);
      const needs = lock ? lockNeed(s, lock) : costNeeds(s, 0, b.cost);
      // The Furnace is this step's own first half, so the Anvil doesn't list it again.
      return (needs.length ? needs : [{ kind: 'do', text: `You have everything for the ${b.name}.`, go } as Need]).filter((x) => !(x.kind === 'build' && n.ids.some((i) => x.go?.act === `build:${i}`)));
    });
  }
  if (n.kind === 'tool') {
    const lock = toolCraftLock(s, n.slot, n.tier);
    const needs = lock ? lockNeed(s, lock) : costNeeds(s, 0, toolCraftCost(n.tier));
    return needs.length ? needs : [{ kind: 'do', text: 'You have everything to forge it.', go: { view: 'build:tools', act: `tool:${n.slot}:${n.tier}` } }];
  }
  if (n.kind === 'tally') {
    const k = n.keys[0] as ItemId;
    if (!ITEMS[k]) return [];
    const locks = [...RECIPES.filter((r) => (r.outputs as Cost)[k]).map((r) => recipeLock(s, r)), ...NODES.filter((x) => x.item === k).map((x) => nodeLock(s, x))];
    if (locks.length && locks.every((l) => l)) return lockNeed(s, locks[0]!);
    const r = RECIPES.find((x) => (x.outputs as Cost)[k] && !recipeLock(s, x));
    const node = NODES.find((x) => x.item === k && !nodeLock(s, x));
    const where = r ? `the ${BUILDINGS.find((b) => b.id === r.station)!.name}` : node ? `the ${node.name.toLowerCase()}` : null;
    return where ? [{ kind: 'do', text: `You can do this at ${where}.`, go: itemGo(s, k) }] : [];
  }
  if (n.kind === 'outpost') {
    const o = outpostDef(n.area)!;
    const left = stillNeeded(s, outpostKey(n.area), o.crowns, o.items);
    const lock = outpostLock(s, n.area);
    const needs = [...(lock ? lockNeed(s, lock) : []), ...costNeeds(s, left.crowns, left.items)];
    return needs.length ? needs : [{ kind: 'do', text: 'You have everything to build it.', go: { view: 'town:outposts', act: `outpost:${n.area}` } }];
  }
  if (n.kind === 'boss') {
    const e = enemyByArea(n.area);
    const lock = fightLock(s, n.area);
    const want = bossReadyLevel(n.area), a = level(s, 'attack'), d = level(s, 'defence');
    const out: Need[] = lock ? lockNeed(s, lock) : [];
    if (Math.min(a, d) < want) out.push({ kind: 'do', text: `${e.boss} is a hard fight below Attack and Defence ${want}. You're at ${a} and ${d}.`, go: { view: 'work:attack' } });
    // Armour for the area (2026-12-14): the pieces of its metal you haven't forged or put on yet.
    const m = areaMetal(n.area);
    const short = armourShort(s, n.area) > 0;
    if (short) {
      const better = (id: string | undefined) => METALS.findIndex((x) => x.id === id) >= METALS.indexOf(m);
      const forge = GEAR_PIECES.filter((p) => p.slot !== 'Weapon' && !better(s.equip[p.slot]) && have(s, gearItem(m.id, p.slot)) < 1);
      if (forge.length) out.push({ kind: 'do', text: `Forge a ${m.name.toLowerCase()} ${listOf(forge.map((p) => itemName(gearItem(m.id, p.slot), 1).toLowerCase().replace(`${m.id} `, '')))}. In weaker armour, monsters there hit you far more often.`, go: { view: 'work:smithing', act: `craft:gear-${m.id}-${forge[0].slot.toLowerCase()}` } });
      else if (d >= want && d < m.level) out.push({ kind: 'do', text: `Your ${m.name.toLowerCase()} armour needs Defence ${m.level}.`, go: { view: 'work:attack' } });
    }
    if (!short && !lock && Math.min(a, d) >= want) out.push({ kind: 'do', text: `Fight ${e.name.toLowerCase()}s ${areaPlace(n.area)} until ${e.boss.replace(/^The /, 'the ')} turns up. Bring food.`, go: { view: 'work:attack', act: `fight:${n.area}` } });
    return out;
  }
  if (n.kind === 'star') {
    const go = { view: 'town:star' };
    if (!s.legacy.star) return [{ kind: 'do', text: 'Relight the old forge at Emberfall.', go: null }];
    if (!s.legacy.star.home) return [{ kind: 'do', text: 'The star is too heavy to carry. The town brings it home when you retire.', go: { view: 'journal:legacy' } }];
    const left = DISCS.length - discsDone(s);
    if (left) return [{ kind: 'do', text: left === 1 ? 'Fill the last disc.' : `Fill its discs: ${left} of ${DISCS.length} to go.`, go }];
    const lock = heartLock(s);
    if (lock) return [{ kind: 'do', text: `${lock}.`, go }];
    return [{ kind: 'do', text: `Put ${HEART.stones} heartstones and ${HEART.crowns.toLocaleString('en-US')} crowns into its heart.`, go }];
  }
  // A town project.
  const p = PROJECTS.find((x) => x.id === n.id)!;
  const out: Need[] = [];
  const add = (xs: Need[]) => { for (const x of xs) if (!out.some((y) => y.text === x.text)) out.push(x); };
  if (p.id === 'yard') {
    if (!s.buildings.kitchen) add(lockNeed(s, 'Needs the Kitchen'));
    add(levelNeed(s, 'cooking', YARD_COOKING));
  }
  if (p.smithing) add(levelNeed(s, 'smithing', p.smithing));
  if (p.leadership && leadershipLevel(s) < p.leadership) add([{ kind: 'level', text: `Leadership ${p.leadership}`, at: leadershipLevel(s), go: { view: 'crew' } }]);
  add(levelNeed(s, 'construction', p.construction));
  // The age project comes last: its levels show early (they take a while), its materials once the other steps are done.
  if (st.gate && !currentQuest(s)?.steps.every((x) => x.gate || stepDone(s, x))) return out;
  const lock = projectLock(s, p.id);
  if (lock) add(lockNeed(s, lock));
  const go = { view: 'town:projects', act: `project:${p.id}` };
  const now = underWay(s, p.id) ? stageNow(s, p.id) : undefined;
  if (now) {
    const pct = Math.floor(workShare(s, p.id) * 100);
    return [s.job?.kind === 'raise' && s.job.project === p.id ? { kind: 'do', text: `You're working on it: ${now.name}, ${pct}% ${workWords(p.id)[1]}.`, go: { view: 'town:projects' } }
      : { kind: 'do', text: `Carry on with its next part: ${now.name}. It's ${pct}% ${workWords(p.id)[1]}.`, go }];
  }
  const left = projectNeed(s, p);
  add(costNeeds(s, left.crowns, left.items));
  return out.length ? out : [{ kind: 'do', text: 'You have everything to build it.', go: { view: 'town:projects', act: `project:${p.id}` } }];
}
/** Cooking for the training yard (town.ts projectLock). */
const YARD_COOKING = 5;

/** A step's thing, to start a sentence with: "The training yard", "A Titanium pickaxe". */
function subject(st: Step): string {
  const n = st.need!;
  if (n.kind === 'star') return 'The Masterwork';
  if (n.kind === 'project') return cap(projectRef(PROJECTS.find((p) => p.id === n.id)!));
  if (n.kind === 'outpost') return `The ${outpostDef(n.area)!.name}`;
  return st.label.replace(/^(Forge|Build) /, '').replace(/^(an?) /, (m) => cap(m));
}

/**
 * The Work screen's hint for the quest's next step (2026-12-12): the first unfinished one that isn't "make N" (those
 * have their own hint) or the age project (likewise). Null when there's none.
 */
export function stepHint(s: GameState): { text: string; go: Go | null } | null {
  const q = currentQuest(s);
  const st = q?.steps.find((x) => !x.gate && x.need && x.need.kind !== 'tally' && !stepDone(s, x));
  if (!q || !st) return null;
  const needs = stepNeeds(s, st);
  const first = needs.find((x) => x.kind === 'build') ?? needs.find((x) => x.kind === 'level') ?? needs[0];
  if (!first) return null;
  if (first.kind === 'do') return { text: `${q.name}: ${st.label[0].toLowerCase()}${st.label.slice(1)}.${/^Explore /.test(first.text) ? '' : ` ${first.text}`}`, go: first.go };
  if (first.kind === 'level') return { text: `${subject(st)} needs ${first.text}. You're at ${first.at}.`, go: first.go };
  if (first.kind === 'build') return { text: `${subject(st)} needs ${first.text} first.`, go: first.go };
  return { text: `${subject(st)} needs ${listOf(needs.filter((x) => x.kind === 'item').map((x) => x.text))}.`, go: first.go };
}
