// What a player does next (2026-12-15). The old full-game bot ran the clock inside nested loops (make bars → train →
// cook → ...), so one step that couldn't finish held up everything above it. Here every look at the game starts from
// the save as it is: work back from the quest's next step to one job that can start now, set it, and return. Nothing
// here moves the clock. Builds go through the game's own Make (startGoal), the way a player taps it.
import {
  buildingLock, buyBed, CROP_AREA, canAfford, cookLock, cropFound, hoeLock, cropLock, craftFishTool, craftPack, fishToolLock, gatherRate, goalLock, have, inputsOf, itemCap, leadershipLevel, level,
  neededToolTier, nodeLock, packLock, purseCap, recipeLock, setBedCrop, setJob, startCrewGoal, startGoal, startOrder, makeLock, storehouseCost_,
  toolCraftCost, toolCraftLock, upgradeStorehouse,
  altarLock, altarReady, buffOpen, craftRing, enchantLock, magicTier, potionSeconds, rawOfTier, ringLock, setAltar, setBuff, setRite, riteCost, riteLock, spareOf, upgradeAltar, wearRing,
} from '../../src/core/engine';
import { BODY_LEATHER, BUFFS, ENCHANT_ITEMS, RINGS, type EnchantTarget, type PoolId, type RingId,
  HALLS,
  BUILDINGS, CROPS, DISHES, ENEMIES, FISH_TOOLS, ITEMS, METALS, NODES, PACKS, PROJECTS, RECIPES,
  TROPHY_CROWNS,   type BuildingId, type Cost, type ItemId, type NodeDef, type ProjectId, type RecipeDef, type SkillId,
} from '../../src/core/data';
import { DIARIES, currentQuest, stepDone, type Step } from '../../src/core/journal';
import { areaOpen, discovered, discoveryArea, exploreLock, expedition, nextDiscovery, rationFor } from '../../src/core/explore';
import { deliverLock, innCost_, displayTrophy, projectLock, treasuryCost, treasuryLock } from '../../src/core/town';
import { outpostDef, outpostLock } from '../../src/core/outposts';
import { hallLock } from '../../src/core/halls';
import { SLOTS, hiddenSlotProject } from '../../src/core/hirelings';
import { areaMetal, areaLoot, autoEquip, bossReadyLevel, combatLevel, fightJob, fightLock, foods, strengthLevel } from '../../src/core/combat';
import { GEAR_PIECES, gearItem } from '../../src/core/data';
import { outpostKey, stillNeeded } from '../../src/core/funding';
import { projectNeed, underWay } from '../../src/core/staged';
import { orderHooks } from '../../src/core/hooks';
import '../../src/core/goals'; // fills in orderHooks.act
import { tradeOf } from '../../src/core/trades';
import type { GameState, Job } from '../../src/core/state';
import type { Appraiser } from './worth';

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
const entries = (c: Cost): [ItemId, number][] => Object.entries(c) as [ItemId, number][];

const SIM_HALLS = (globalThis as unknown as { process: { env: Record<string, string> } }).process.env.HALLS; // HALLS=off leaves the halls alone
/** FOCUS=cooking npm run sim: work on one skill alone until it's 99 and end there, to see how long a 99 takes. */
export const FOCUS = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.FOCUS as SkillId | undefined;
export class Planner {
  /** What this look is working toward, outermost first: for the report. */
  why: string[] = [];
  /** Materials the build in hand needs: shopping leaves them alone, and the crew is told to stock them. */
  hold: Cost = {};
  private depth = 0;
  /** What went nowhere, with how often: the first thing to read when a run stalls. */
  dead: Record<string, number> = {};
  /** With one, side skills, rings and rites go by what pays back (worth.ts); without, by turns. */
  constructor(public s: GameState, private rnd: () => number, private worth: Appraiser | null = null) {}

  private no(why: string): false { this.dead[why] = (this.dead[why] ?? 0) + 1; return false; }
  private deeper(label: string, f: () => boolean): boolean {
    if (this.depth > 12) return this.no(`too deep: ${label}`);
    const d = this.depth++;
    try { const ok = f(); if (ok) this.why.unshift(label); return ok; } finally { this.depth = d; }
  }

  /** Pick one job for now. True when something was started (or finished on the spot). */
  next(): boolean {
    const s = this.s;
    this.why = []; this.depth = 0;
    if (FOCUS && this.train(FOCUS, 99)) return true;
    const st = currentQuest(s)?.steps.find((x) => !stepDone(s, x));
    if (this.rnd() < 0.5 && this.deeper('a hireling', () => this.nextHireling())) return true;
    if (this.rnd() < 0.5 && this.deeper('the halls', () => this.halls() && (!!s.job || !!s.order))) return true; // not to stand about while hemp grows
    if (st && this.deeper(st.label, () => this.step(st))) return true;
    return this.deeper('filling in', () => this.fillIn());
  }

  /** The halls of Emberfall (2026-12-19), from the Orichalcum age on: one you can restore, the next to find, then the nearest level. */
  private halls(): boolean {
    const s = this.s;
    if (SIM_HALLS === 'off' || currentQuest(s)?.metal !== 'orichalcum') return false;
    const left = HALLS.filter((p) => !s.projects.includes(p.id)), open = left.filter((p) => s.discovered.includes(p.discovery!));
    const on = open.find((p) => underWay(s, p.id)) ?? open.find((p) => !hallLock(s, p) && level(s, 'construction') >= p.construction);
    if (on) return this.project(on.id);
    if (left.length > open.length && s.discovered.includes('orichalcumOre') && s.discovered.includes('enemy:9')) return this.find(left.find((p) => !open.includes(p))!.discovery!);
    const xpTo = (k: SkillId, lv: number): number => Math.max(0, 1.075 ** (lv - 1) - 1.075 ** (level(s, k) - 1)); // in XP, not levels: Magic 1 to 40 is less than Farming 60 to 65
    const gap = (p: (typeof HALLS)[number]): number => (p.hall!.skill ? xpTo(...p.hall!.skill) : 0) + xpTo('construction', p.construction) + (p.hall!.kills ? 5 : 0);
    const next = [...open].sort((a, b) => gap(a) - gap(b))[0];
    if (!next) return false;
    if (next.hall!.kills) return this.boss(9);
    return next.hall!.skill && level(s, next.hall!.skill[0]) < next.hall!.skill[1] ? this.train(...next.hall!.skill) : this.train('construction', next.construction);
  }

  step(st: Step): boolean {
    const s = this.s;
    const n = st.need!;
    if (n.kind === 'discover') return this.find(n.id);
    if (n.kind === 'buildings') return this.building(n.ids.find((id) => !s.buildings[id])!);
    if (n.kind === 'tool') return this.tool(n.slot, n.tier);
    if (n.kind === 'outpost') return this.outpost(n.area);
    if (n.kind === 'boss') return this.boss(n.area);
    if (n.kind === 'project') return this.project(n.id);
    if (n.kind === 'star') return this.masterwork() ?? this.fillIn(); // the star itself waits for a retirement; player.ts stops there
    const [c, g] = st.progress(s);
    const k = n.keys[0] as ItemId;
    // Counted as it's gathered or made, so a full store doesn't stop it: gather spots just run.
    const node = this.nodeFor(k);
    if (node) return this.ready(node) ?? this.gather(node);
    return this.get({ [k]: have(s, k) + (g - c) }, st.label);
  }

  // ---------- Having things ----------

  /** Keep a set's bars back too, or board orders use them up as fast as they're smelted. */
  private keepBars(need: Cost): Cost {
    const out: Cost = { ...need };
    for (const [g, n] of entries(need)) {
      const r = RECIPES.find((x) => x.group === 'gear' && x.outputs[g]);
      if (r && have(this.s, g) < n) for (const [k, v] of entries(inputsOf(this.s, r))) out[k] = (out[k] ?? 0) + v;
    }
    return out;
  }

  /** Get everything in `need`, then do `act` (a build the game's Make can finish). */
  get(need: Cost, label: string, act = 'sim'): boolean {
    const s = this.s;
    const short = entries(need).filter(([k, v]) => have(s, k) + 1e-9 < v);
    if (!short.length) return this.no(`nothing short for ${label}`);
    // More than the Storehouse holds: raise it first.
    for (const [k, v] of short) if ((itemCap(s, k) ?? Infinity) < v) return this.deeper(`room for ${v} ${k}`, () => this.room(k));
    if (!goalLock(s, need)) {
      if (act !== 'sim' && short.length > 1) this.crewMake(Object.fromEntries(short.slice(1).reverse()), label); // a hireling starts from the other end of the list
      return startGoal(s, act, label, need) === null;
    }
    for (const [k, v] of short) {
      if (!goalLock(s, { [k]: v })) continue; // this one can be made: it's another that's stuck
      return this.deeper(`a way to ${k}`, () => this.open(k, v));
    }
    return this.no(`no way to ${label}`);
  }

  /** Storehouse room: buy the level if the materials are here, else get them. */
  private room(k: ItemId): boolean {
    const s = this.s;
    const pool = ITEMS[k].pool!;
    for (let i = 0; i < 20; i++) {
      const cost = storehouseCost_(s, pool);
      if (!canAfford(s, cost)) return this.get(cost, `${pool} store`);
      if (upgradeStorehouse(s, pool) !== null) return this.no(`storehouse ${pool}`);
    }
    return true;
  }

  private nodeFor(k: ItemId): NodeDef | undefined {
    const ns = NODES.filter((n) => n.item === k);
    return ns.filter((n) => !nodeLock(this.s, n)).sort((a, b) => gatherRate(this.s, b).items - gatherRate(this.s, a).items)[0] ?? ns.sort((a, b) => a.level - b.level)[0];
  }

  /** Something in the way of making or gathering `k`: clear the first thing. */
  private open(k: ItemId, n: number): boolean {
    const s = this.s;
    const node = this.nodeFor(k);
    if (node) return this.ready(node) ?? this.gather(node);
    if (CROPS.some((c) => c.id === k)) return this.farm(k);
    const dish = DISHES.find((d) => d.id === k);
    if (dish) {
      if (cookLock(s, dish)) {
        const st = (dish.station ?? 'kitchen') as BuildingId;
        if (!s.buildings[st]) return this.building(st);
        return this.train('cooking', dish.level);
      }
      if (have(s, dish.fish) < 1) return this.open(dish.fish, 5);
      if (dish.crop && have(s, dish.crop) < 1) return this.farm(dish.crop);
      return this.get({ softwood: 20 }, 'firewood');
    }
    const rs = RECIPES.filter((r) => (r.outputs[k] ?? 0) > 0 && !r.id.endsWith('-rough'));
    const r = rs.find((x) => !recipeLock(s, x)) ?? rs[0];
    if (r) return this.recipe(r, n);
    if (k === 'berries') return this.job({ kind: 'explore', area: 1, t: 0 });
    if (/^(sapphire|emerald|ruby|diamond)$/.test(k)) { // gems turn up while mining: the deepest rock you can work
      const m = NODES.filter((x) => x.skill === 'mining' && !nodeLock(s, x)).sort((a, b) => b.rung - a.rung)[0];
      return this.gather(m);
    }
    const e = ENEMIES.find((x) => x.drop === k) ?? ENEMIES.find((x) => areaLoot(x.area).includes(k));
    if (e) return this.hunt(e.area);
    return this.no(`no source of ${k}`);
  }

  private recipe(r: RecipeDef, n: number): boolean {
    const s = this.s;
    if (!s.buildings[r.station]) return this.building(r.station);
    if (level(s, r.skill) < r.level) return this.train(r.skill, r.level);
    if (recipeLock(s, r) && !/^Not found/.test(recipeLock(s, r)!)) return this.no(`${r.id}: ${recipeLock(s, r)}`);
    const runs = Math.ceil((n - have(s, Object.keys(r.outputs)[0] as ItemId)) / Object.values(r.outputs)[0]!);
    for (const [k, v] of entries(inputsOf(s, r))) {
      const want = Math.min(v * Math.max(1, runs), itemCap(s, k) ?? Infinity);
      if (have(s, k) + 1e-9 < want) return goalLock(s, { [k]: want }) ? this.deeper(`a way to ${k}`, () => this.open(k, want)) : this.get({ [k]: want }, k);
    }
    return this.no(`${r.id} has no room`);
  }

  /** Null when a spot is ready to work, else whether clearing its first lock was started. */
  private ready(n: NodeDef): boolean | null {
    const s = this.s;
    if (!nodeLock(s, n)) return null;
    if (!discovered(s, n.id)) return this.find(n.id);
    if (n.project && !s.projects.includes(n.project)) return this.no(`${n.id} waits on ${n.project}`);
    if (n.building && !s.buildings[n.building]) return this.building(n.building);
    if (level(s, n.skill) < n.level) return this.train(n.skill, n.level);
    const ft = FISH_TOOLS.find((t) => t.id === n.tool);
    if (ft) {
      if (!s.buildings.anvil) return this.building('anvil');
      if (level(s, 'smithing') < ft.smithing) return this.train('smithing', ft.smithing);
      if (!canAfford(s, ft.cost as Cost)) return this.get(ft.cost as Cost, ft.name);
      const why = fishToolLock(s, ft.id) ?? craftFishTool(s, ft.id);
      return why ? this.no(`${ft.id}: ${why}`) : this.ready(n) ?? this.gather(n);
    }
    return this.tool(n.tool as 'pickaxe' | 'axe', Math.max(1, neededToolTier(n) - 1));
  }

  /** Set a job, unless you're already on it: starting a long stretch of exploring again would lose the parts done. */
  private job(j: Job): boolean {
    const on = this.s.order ? null : this.s.job;
    const same = on && on.kind === j.kind && (on as { node?: string }).node === (j as { node?: string }).node && (on as { area?: number }).area === (j as { area?: number }).area && (on as { then?: Job | null }).then === undefined;
    if (!same) setJob(this.s, j);
    return true;
  }
  /** Something to leave behind a Make: gathering, the lowest of the three skills more often than not. */
  fallback(): Job {
    const s = this.s;
    const ns = (['mining', 'woodcutting', 'fishing'] as SkillId[]).map((k) => NODES.filter((n) => n.skill === k && !nodeLock(s, n)).sort((a, b) => gatherRate(s, b).xp - gatherRate(s, a).xp)[0]).filter(Boolean);
    ns.sort((a, b) => level(s, a.skill) - level(s, b.skill));
    return { kind: 'gather', node: ns[this.rnd() < 0.6 ? 0 : Math.floor(this.rnd() * ns.length)].id, phase: 'out', t: 0 };
  }
  private gather(n: NodeDef): boolean {
    this.s.dropMode = (itemCap(this.s, n.item) ?? Infinity) - have(this.s, n.item) < 5;
    return this.job({ kind: 'gather', node: n.id, phase: 'out', t: 0 });
  }

  // ---------- Levels ----------

  train(skill: SkillId, want: number): boolean {
    return this.deeper(`${skill} ${want}`, () => {
      const s = this.s;
      if (skill === 'mining' || skill === 'woodcutting' || skill === 'fishing') {
        const ns = NODES.filter((x) => x.skill === skill && !nodeLock(s, x)).sort((a, b) => gatherRate(s, b).xp - gatherRate(s, a).xp);
        if (ns.length) return this.gather(ns[0]);
        return this.ready(NODES.filter((x) => x.skill === skill).sort((a, b) => a.level - b.level)[0]) ?? false;
      }
      if (skill === 'attack' || skill === 'defence') return this.hunt(this.bestArea());
      if (skill === 'farming') return this.farm();
      if (skill === 'magic') return this.magic();
      if (skill === 'herblore') return this.brew();
      if (skill === 'cooking') {
        const ds = DISHES.filter((d) => !cookLock(s, d)).sort((a, b) => b.level - a.level);
        const lot = FOCUS ? 400 : 40;
        for (const d of ds) if (!goalLock(s, { [d.id]: have(s, d.id) + lot })) return this.get({ [d.id]: have(s, d.id) + lot }, 'cooking practice');
        if (!s.buildings.firepit) return this.building('firepit');
        return ds.length ? this.open(ds[0].id, 40) : this.no('nothing to cook');
      }
      // Making skills: the highest recipe whose inputs are within reach. A batch big enough to last until the next look.
      const rs = RECIPES.filter((r) => r.skill === skill && !r.potion && !recipeLock(s, r) && r.group !== 'gear' && !r.id.endsWith('-rough')).sort((a, b) => b.level - a.level);
      if (FOCUS === 'construction' && rs[0]?.station === 'masons') { // a Make cuts plain stone, so stand at the yard yourself
        const r = rs[0], short = entries(inputsOf(s, r)).filter(([k, v]) => have(s, k) < v * 40);
        if (!short.length) return this.job({ kind: 'craft', recipe: r.id, t: 0 });
        return this.get(Object.fromEntries(short.map(([k, v]) => [k, Math.min(v * 400, itemCap(s, k) ?? Infinity)])), 'stone to cut');
      }
      for (const r of rs) {
        const k = Object.keys(r.outputs)[0] as ItemId;
        const batch = Math.max(1, Math.round(((FOCUS ? 4 : 1) * 3600 / (r.base * 1.2 ** (r.rung - 1))) * r.outputs[k]!));
        for (const size of [batch, Math.min(batch, 20)]) { // an hour's worth, or what's to hand (a few boar hides)
          const n = Math.min(have(s, k) + size, itemCap(s, k) ?? Infinity);
          if (n > have(s, k) + 0.5 && !goalLock(s, { [k]: n })) return this.get({ [k]: n }, `${skill} practice`);
        }
      }
      const first = RECIPES.filter((r) => r.skill === skill).sort((a, b) => a.level - b.level)[0];
      if (!s.buildings[first.station]) return this.building(first.station);
      for (const r of rs) if (this.open(Object.keys(r.outputs)[0] as ItemId, have(s, Object.keys(r.outputs)[0] as ItemId) + 20)) return true; // flax to plant for cord, say
      return this.no(`nothing to practise ${skill}`);
    });
  }

  // ---------- Places ----------

  find(id: string): boolean {
    const s = this.s;
    const area = discoveryArea(id);
    if (expedition(s, area) && !rationFor(s)) return this.eat(20);
    const lock = exploreLock(s, area);
    if (lock) { // areas open one from the next: finish the nearer one first
      const near = [...Array(area - 1).keys()].map((i) => i + 1).find((a) => !exploreLock(s, a) && nextDiscovery(s, a));
      return near ? this.job({ kind: 'explore', area: near, t: 0 }) : this.no(`explore ${area}: ${lock}`);
    }
    return nextDiscovery(s, area) ? this.job({ kind: 'explore', area, t: 0 }) : this.no(`nothing left to find in ${area} for ${id}`);
  }

  private farm(crop?: ItemId): boolean {
    const s = this.s;
    if (!s.buildings.plot) return this.building('plot');
    if (FOCUS === 'farming' || FOCUS === 'herblore') { // the hoe for the best crop their level allows, and every plot they can pay for
      const best = CROPS.filter((c) => level(s, 'farming') >= c.level && cropFound(s, c.id) && (FOCUS === 'farming' || c.use === 'Potions')).sort((a, b) => b.level - a.level)[0];
      if (best && hoeLock(s, best.id) && this.tool('hoe', s.tools.hoe.tier + 1)) return true;
      while (buyBed(s) === null);
    }
    const want = crop ? CROPS.find((c) => c.id === crop)! : CROPS.filter((c) => level(s, 'farming') >= c.level).sort((a, b) => b.level - a.level).find((c) => setBedCrop(s, 0, c.id) === null);
    if (!want) return this.no('no crop');
    if (level(s, 'farming') < want.level) return this.train('farming', want.level);
    if (crop && !cropFound(s, crop)) { // its area first (2026-12-18)
      const area = CROP_AREA[crop]!;
      if (!areaOpen(s, area)) return this.no(`${crop}: ${cropLock(s, crop)}`);
      if (expedition(s, area) && !rationFor(s)) return this.eat(20);
      return nextDiscovery(s, area) ? this.job({ kind: 'explore', area, t: 0 }) : this.no(`${crop}: nothing to find in ${area}`);
    }
    if (hoeLock(s, want.id)) return this.tool('hoe', s.tools.hoe.tier + 1);
    // Herbs take every other plot, so there are still crops for meals and cord.
    s.beds.forEach((b, i) => { if (b.owner === undefined && (want.use !== 'Potions' || i % 2 === 0 || FOCUS === 'herblore')) setBedCrop(s, i, want.id); });
    buyBed(s);
    return this.job({ kind: 'farm', t: 0 });
  }

  // ---------- Building ----------

  building(id: BuildingId): boolean {
    return this.deeper(id, () => {
      const s = this.s;
      const b = BUILDINGS.find((x) => x.id === id)!;
      if (b.requires && !s.buildings[b.requires]) return this.building(b.requires);
      const sk = Object.entries(b.skills ?? {}).find(([k, v]) => level(s, k as SkillId) < v!);
      if (sk) return this.train(sk[0] as SkillId, sk[1]!);
      const lock = buildingLock(s, id);
      if (lock && !/material|bigger/.test(lock)) return this.no(`${id}: ${lock}`);
      return this.build(b.cost, b.name, `build:${id}`);
    });
  }

  tool(slot: 'pickaxe' | 'axe' | 'hoe', tier: number): boolean {
    const s = this.s;
    const go = tier;
    const lock = toolCraftLock(s, slot, go);
    if (lock === 'Needs the Anvil') return this.building('anvil');
    if (lock?.startsWith('Needs Smithing')) return this.train('smithing', METALS[go - 1].level);
    if (lock) return this.no(`${slot} ${go}: ${lock}`);
    return this.build(toolCraftCost(go), `${METALS[go - 1].name} ${slot}`, `tool:${slot}:${go}`);
  }

  /** Build now if everything's here, else make what's missing. */
  private build(cost: Cost, label: string, act: string): boolean {
    const s = this.s;
    this.hold = { ...this.hold, ...cost };
    if (entries(cost).every(([k, v]) => have(s, k) + 1e-9 >= v)) {
      // Nothing to make: a one-second Make runs the build's own action, as the Build button would.
      const r = orderHooks.act(s, act);
      return r === null ? this.next0() : this.no(`${act}: ${r}`);
    }
    return this.get(cost, label, act);
  }
  /** Something was built on the spot: look again from the top for the job to leave running. */
  again = 0;
  private next0(): boolean { if (++this.again > 25) return this.no('built 25 things in one look'); this.depth = 0; return this.next(); }

  project(id: ProjectId): boolean {
    return this.deeper(id, () => {
      const s = this.s;
      const p = PROJECTS.find((x) => x.id === id)!;
      if (id === 'yard') {
        if (!s.buildings.kitchen) return this.building('kitchen');
        if (level(s, 'cooking') < 5) return this.train('cooking', 5);
      }
      if (p.discovery && !discovered(s, p.discovery)) return this.find(p.discovery);
      if (p.requires && !s.projects.includes(p.requires)) return this.project(p.requires);
      if (p.outpost && !s.outposts?.[p.outpost]) return this.outpost(p.outpost);
      if (p.smithing && level(s, 'smithing') < p.smithing) return this.train('smithing', p.smithing);
      if (level(s, 'construction') < p.construction) return this.train('construction', p.construction);
      if (p.leadership && leadershipLevel(s) < p.leadership) return this.earn('leadership');
      const left = projectNeed(s, p);
      const lock = projectLock(s, id);
      if (underWay(s, id)) { // work on it, with a hireling on what the next stage takes
        this.hold = { ...this.hold, ...left.items };
        const short = entries(left.items).filter(([k, v]) => have(s, k) + 1e-9 < v);
        if (short.length) this.crewMake(Object.fromEntries(short), p.name);
        const r = orderHooks.act(s, `project:${id}`);
        return r === null || this.no(`${id}: ${r}`);
      }
      if (lock && !/bigger Storehouse|crowns|material/i.test(lock)) return this.no(`${id}: ${lock}`);
      return this.pay(left, p.name, `project:${id}`);
    });
  }

  outpost(area: number): boolean {
    return this.deeper(`outpost ${area}`, () => {
      const s = this.s;
      const o = outpostDef(area)!;
      if (level(s, 'construction') < o.construction) return this.train('construction', o.construction);
      const lock = outpostLock(s, area);
      if (lock && !/bigger Storehouse|crowns|material/i.test(lock)) return this.no(`outpost ${area}: ${lock}`);
      return this.pay(stillNeeded(s, outpostKey(area), o.crowns, o.items), o.name, `outpost:${area}`);
    });
  }

  /** Crowns and materials together: short of crowns, hand the materials to a hireling and work the board yourself. */
  private pay(left: { crowns: number; items: Cost }, label: string, act: string): boolean {
    const s = this.s;
    this.hold = { ...this.hold, ...left.items };
    this.wantCrowns = Math.max(this.wantCrowns, left.crowns);
    if (s.crowns >= left.crowns) return this.build(left.items, label, act);
    if (purseCap(s) < left.crowns) {
      const t = treasuryLock(s);
      if (!t || /material|bigger/i.test(t)) return this.deeper('treasury', () => this.build(treasuryCost(s), 'Treasury', 'treasury'));
      const c = t.match(/^Needs Construction (\d+)/);
      return c ? this.train('construction', +c[1]) : this.no(`treasury: ${t}`);
    }
    const short = entries(left.items).filter(([k, v]) => have(s, k) + 1e-9 < v);
    if (short.length) this.crewMake(Object.fromEntries(short), label);
    return this.earn(`${Math.round(left.crowns)} crowns`) || (short.length > 0 && this.get(left.items, label));
  }
  wantCrowns = 0;

  /** Hand a Make to a hireling who isn't on one. */
  crewMake(need: Cost, label: string): boolean {
    const s = this.s;
    for (const [k, v] of entries(need)) {
      const one = { [k]: Math.min(v, itemCap(s, k) ?? Infinity) };
      if (goalLock(s, one, true)) continue;
      const trade = tradeOf(k);
      const free = s.hirelings.filter((h) => !h.make && !h.unpaid).sort((a, b) => Number(b.job?.kind === 'chain' && b.job.chain === trade) - Number(a.job?.kind === 'chain' && a.job.chain === trade));
      if (free[0] && startCrewGoal(s, free[0].id, { act: `sim:${k}`, label, need: one }) === null) {
        free[0].make!.at = 1e15; // part of the build in hand, so what it holds is there for your own Make
        return true;
      }
    }
    return false;
  }

  /** Crowns: make for the best-paid order you can, a hireling for the next. With none up, something useful. */
  earn(what: string): boolean {
    return this.deeper(`earn ${what}`, () => {
      const s = this.s;
      if (!s.board.unlocked) return this.fillIn();
      this.crewOrders(2);
      const best = s.board.list.filter((c) => !c.bounty && !this.robs(c.item) && !makeLock(s, c) && !(c.item in this.hold && have(s, c.item) >= c.qty)).sort((a, b) => b.reward - a.reward);
      for (const c of best) if (startOrder(s, c.id) === null) return true;
      const b = s.board.list.find((c) => c.bounty && deliverLock(s, c) && !c.bounty.boss && !fightLock(s, c.bounty.area) && this.safe(c.bounty.area));
      if (b) return this.hunt(b.bounty!.area);
      return this.fillIn();
    });
  }
  /** Would making this use up something the build in hand is short of? (Adamantine helms, while saving adamantine bars.) */
  robs(k: ItemId, depth = 0): boolean {
    if (depth > 4) return false;
    const r = RECIPES.find((x) => (x.outputs[k] ?? 0) > 0 && x.group !== undefined && !x.id.endsWith('-rough')) ?? RECIPES.find((x) => (x.outputs[k] ?? 0) > 0);
    return !!r && (Object.keys(r.inputs) as ItemId[]).some((i) => (!ITEMS[i].pool && i in this.hold && have(this.s, i) < this.hold[i]! + 10) || this.robs(i, depth + 1));
  }
  crewOrders(n: number): void {
    const s = this.s;
    for (const c of s.board.list.filter((x) => !x.bounty && !this.robs(x.item) && !makeLock(s, x, true)).sort((a, b) => b.reward - a.reward)) {
      const h = s.hirelings.find((x) => !x.make && !x.unpaid);
      if (!h || n <= 0) return;
      if (startCrewGoal(s, h.id, { id: c.id }) === null) n--;
    }
  }

  // ---------- Fighting ----------

  private safe = (area: number): boolean => { const e = ENEMIES.find((x) => x.area === area)!; return e.level <= combatLevel(this.s) + 3; };
  bestArea = (): number => [...ENEMIES].reverse().find((e) => !fightLock(this.s, e.area) && this.safe(e.area))?.area ?? 1;

  boss(area: number): boolean {
    return this.deeper(`boss ${area}`, () => {
      const s = this.s;
      if (area > 2 && !s.projects.includes('yard')) return this.project('yard');
      const want = bossReadyLevel(area);
      if (Math.min(level(s, 'attack'), level(s, 'defence')) < want) return this.train(level(s, 'attack') < want ? 'attack' : 'defence', want);
      return this.hunt(area);
    });
  }

  /** Fight in an area: a weapon, the gear of the place, food, then go. */
  hunt(area: number): boolean {
    const s = this.s;
    if (area > 2 && !s.projects.includes('yard')) return this.project('yard');
    if (!discovered(s, `enemy:${area}`)) return this.find(`enemy:${area}`);
    autoEquip(s);
    const g = this.gear(area);
    if (g) return g;
    const lock = fightLock(s, area);
    if (lock) return this.no(`fight ${area}: ${lock}`);
    if (sum(foods().map((f) => Math.floor(have(s, f)))) < 30 && s.buildings.firepit) return this.eat(60);
    if (!s.buildings.firepit) return this.building('firepit');
    const [a, d, st] = [level(s, 'attack'), level(s, 'defence'), strengthLevel(s)];
    s.style = FOCUS === 'attack' ? 'accurate' : FOCUS === 'defence' ? 'defensive' : d <= a && d <= st ? 'defensive' : a <= st ? 'accurate' : 'aggressive';
    return this.job(fightJob(area));
  }

  /** The best set you can wear for this area, one Make for all that's missing. Gems you haven't got are skipped. */
  private gear(area: number): boolean {
    const s = this.s;
    const top = METALS.indexOf(areaMetal(area));
    for (let i = top; i >= 0; i--) {
      const m = METALS[i];
      if (level(s, 'smithing') < m.level) continue;
      const need: Cost = {};
      for (const p of GEAR_PIECES) {
        const item = gearItem(m.id, p.slot);
        const worn = METALS.findIndex((x) => x.id === s.equip[p.slot]);
        if (worn >= i || have(s, item) >= 1) continue;
        if (level(s, p.slot === 'Weapon' ? 'attack' : 'defence') < m.level && worn >= 0) continue;
        if (!goalLock(s, { [item]: 1 })) need[item] = 1;
        else if (p.slot === 'Body' && area > 2 && have(s, 'leather') < BODY_LEATHER) { // only the leather missing: hunt boars for it first (2026-12-16)
          const had = s.bank.leather;
          s.bank.leather = BODY_LEATHER;
          const ok = !goalLock(s, { [item]: 1 });
          if (had === undefined) delete s.bank.leather; else s.bank.leather = had;
          if (ok) return this.get({ leather: BODY_LEATHER }, 'leather');
        }
      }
      if (Object.keys(need).length) this.hold = { ...this.hold, ...this.keepBars(need) };
      if (Object.keys(need).length) return this.get(need, `${m.name} gear`);
      if (METALS.findIndex((x) => x.id === s.equip.Weapon) >= i) return false;
    }
    if (!s.equip.Weapon) return s.buildings.anvil ? this.open(gearItem('bronze', 'Weapon'), 1) : this.building('anvil');
    return false;
  }

  /** Food for a trip. The best dish you can cook now; with none, berries. */
  eat(n: number): boolean {
    return this.deeper(`food ${n}`, () => {
      const s = this.s;
      const ds = DISHES.filter((d) => !cookLock(s, d)).sort((a, b) => b.level - a.level);
      for (const d of ds) if (!goalLock(s, { [d.id]: have(s, d.id) + n })) return this.get({ [d.id]: have(s, d.id) + n }, 'food');
      if (!s.buildings.firepit) return this.building('firepit');
      if (ds.length && this.open(ds[ds.length - 1].id, n)) return true;
      return this.job({ kind: 'explore', area: 1, t: 0 });
    });
  }

  // ---------- The Masterwork ----------

  /** What stands before it; null when only its own cost is left. */
  private masterwork(): boolean | null {
    const s = this.s;
    if (!s.projects.includes('trophyHall')) return this.project('trophyHall');
    for (const m of METALS) {
      if (s.trophies.includes(m.id)) continue;
      const need: Cost = Object.fromEntries(GEAR_PIECES.map((p) => [gearItem(m.id, p.slot), 1]));
      this.hold = { ...this.hold, ...this.keepBars(need) };
      if (entries(need).some(([k]) => have(s, k) < 1)) return this.deeper(`${m.id} set`, () => this.get(need, `${m.name} set`));
      if (s.crowns < TROPHY_CROWNS) return this.earn('a trophy');
      if (displayTrophy(s, m.id) !== null) return this.no(`trophy ${m.id}`);
    }
    if (!s.diaries.includes(10)) {
      const t = DIARIES.find((d) => d.area === 10)!.tasks.findIndex((x) => !stepDone(s, x));
      if (t === 1) return this.hunt(10);
      if (t === 2) return this.boss(10);
      const n = this.nodeFor('seamOre')!;
      return this.ready(n) ?? this.gather(n);
    }
    if (level(s, 'crafting') < 90) return this.train('crafting', 90);
    return null;
  }

  // ---------- Fishing tools, potions and Magic (2026-12-18) ----------

  /** A turn at what no quest asks for: the next fishing tool, then Herblore or Magic, the lower of the two more often. */
  side(on: Set<string>): boolean {
    this.why = []; this.depth = 0;
    const s = this.s;
    if (!s.trials.includes('iron')) return false; // pipes for the Still, and the rod's steel, come with the Steel age
    return this.deeper('a side skill', () => {
      if (on.has('rods') && this.rod()) return true;
      if (this.worth) return this.sideByWorth(on, this.worth);
      const herb = on.has('potions') ? 1 / (5 + level(s, 'herblore')) : 0, magic = on.has('magic') && s.trials.includes('steel') ? 1 / (5 + level(s, 'magic')) : 0;
      if (herb + magic <= 0) return false;
      return this.rnd() * (herb + magic) < herb ? this.brew() : this.magic();
    });
  }

  /** Brew or enchant, whichever pays, if either does. The Still and the Sanctum themselves are judged by what they'd open. */
  private sideByWorth(on: Set<string>, w: Appraiser): boolean {
    const s = this.s;
    if (on.has('potions')) {
      const best = w.potions()[0]; // judged with the Still or without it
      if (best && best.net > 0) {
        const low = potionSeconds(s, best.buff) < 12 * 3600;
        if (!s.buildings.still || low) {
          const r = best.recipe;
          if (!s.buildings.still) return this.building('still');
          if (entries(inputsOf(s, r)).every(([k, v]) => spareOf(s, k) >= v * 10)) return this.job({ kind: 'craft', recipe: r.id, t: 0 });
          const herb = (Object.keys(r.inputs) as ItemId[]).find((k) => CROPS.some((c) => c.id === k))!;
          if (spareOf(s, herb) < 10 && this.farm(herb)) return true;
        }
      }
    }
    if (!on.has('magic') || !s.trials.includes('steel')) return false;
    if (!s.buildings.sanctum) return s.rings.hauler ? this.building('sanctum') : this.ring('hauler'); // spells alone are worth it: measured 2026-12-15
    let best: { target: EnchantTarget; pool: PoolId; tier: number; payback: number } | null = null;
    for (const pool of ['ore', 'timber', 'fish', 'farm'] as PoolId[]) for (let tier = w.topTier(); tier > Math.max(0, w.topTier() - 3); tier--) {
      if (!rawOfTier(s, pool, tier).some((x) => !this.hold[x.item] && x.have >= 10 * ENCHANT_ITEMS)) continue;
      const e = w.enchants(pool, tier)[0];
      if (e && e.payback < (best?.payback ?? w.within())) best = { ...e, pool, tier };
    }
    return !!best && this.job({ kind: 'enchant', target: best.target, pool: best.pool, tier: best.tier, t: 0 });
  }

  /** The tool for the best fish you have the level for and have found. */
  private rod(): boolean {
    const s = this.s;
    const ns = NODES.filter((n) => n.skill === 'fishing' && level(s, 'fishing') >= n.level && discovered(s, n.id) && (!n.project || s.projects.includes(n.project))).sort((a, b) => b.level - a.level);
    for (const n of ns) {
      const t = FISH_TOOLS.find((x) => x.id === n.tool)!;
      if (s.fishTools.includes(t.id)) return false; // the best one's in hand
      if (fishToolLock(s, t.id)) continue;
      if (canAfford(s, t.cost)) { craftFishTool(s, t.id); return this.gather(n); }
      if (!goalLock(s, t.cost)) return this.get(t.cost, t.name);
      const miss = entries(t.cost).find(([k, v]) => have(s, k) < v && goalLock(s, { [k]: v }));
      if (miss && this.deeper(t.name, () => this.open(miss[0], miss[1]))) return true;
    }
    return false;
  }

  /** Brew the potion you have least of, the strongest you can; short of its extra ingredient, plain doses; short of herbs, grow some. */
  private brew(): boolean {
    const s = this.s;
    if (!s.buildings.still) return this.building('still');
    const ok = (r: RecipeDef, n: number) => !recipeLock(s, r) && entries(inputsOf(s, r)).every(([k, v]) => spareOf(s, k) >= v * n);
    const rs = RECIPES.filter((r) => r.skill === 'herblore' && r.brewTier).sort((a, b) => b.rung - a.rung);
    for (const b of BUFFS.filter((x) => buffOpen(s, x.id)).sort((x, y) => potionSeconds(s, x.id) - potionSeconds(s, y.id))) {
      const r = rs.find((x) => x.potion === b.id && ok(x, 10));
      if (r) return this.job({ kind: 'craft', recipe: r.id, t: 0 });
    }
    const plain = rs.find((r) => !r.potion && ok(r, 20));
    if (plain) return this.job({ kind: 'craft', recipe: plain.id, t: 0 });
    const herb = CROPS.filter((c) => c.use === 'Potions' && level(s, 'farming') >= c.level && cropFound(s, c.id) && rs.some((r) => !r.potion && !recipeLock(s, r) && c.id in r.inputs)).sort((a, b) => b.level - a.level)
      .find((c) => setBedCrop(s, 0, c.id) === null);
    return this.farm(herb?.id ?? 'glimmerleaf');
  }

  private ring(id: RingId): boolean {
    const s = this.s, r = RINGS.find((x) => x.id === id)!, lock = ringLock(s, id);
    if (lock === 'Needs the Bench') return this.building('bench');
    if (lock?.startsWith('Needs Crafting')) return this.train('crafting', r.crafting);
    if (lock) return this.no(`${id}: ${lock}`);
    if (!canAfford(s, r.cost)) return this.get(r.cost, r.name);
    craftRing(s, id);
    return this.next0();
  }

  /** The Sanctum (and the ring it asks for), then enchant with the fullest store: tools, pack and combat gear in turn. */
  private magic(): boolean {
    const s = this.s;
    if (!s.buildings.sanctum) return s.rings.hauler ? this.building('sanctum') : this.ring('hauler');
    const targets: EnchantTarget[] = ['tool:pickaxe', 'tool:axe', 'tackle', 'pack', 'weapon', 'armour'];
    const target = targets.sort((a, b) => (s.enchant[a] ?? 0) - (s.enchant[b] ?? 0));
    const top = NODES.filter((n) => ITEMS[n.item].pool && !nodeLock(s, n) && n.rung <= magicTier(s)).sort((a, b) => b.rung - a.rung || (a.time ?? 1) - (b.time ?? 1))[0];
    for (let tier = magicTier(s); tier > (FOCUS === 'magic' ? top.rung - 1 : 0); tier--) {
      let best: { pool: PoolId; n: number } | null = null;
      for (const pool of ['ore', 'timber', 'fish', 'farm'] as PoolId[]) {
        const n = sum(rawOfTier(s, pool, tier).filter((x) => !this.hold[x.item]).map((x) => x.have));
        if (n >= 10 * ENCHANT_ITEMS && n > (best?.n ?? 0) && (FOCUS === 'magic' || rawOfTier(s, pool, tier).some((x) => x.have >= 0.6 * (itemCap(s, x.item) ?? Infinity)))) best = { pool, n }; // only from a store that's filling up
      }
      if (!best) continue;
      const t = target.find((x) => !enchantLock(s, x, best!.pool, tier));
      if (t) return this.job({ kind: 'enchant', target: t, pool: best.pool, tier, t: 0 });
    }
    if (FOCUS === 'magic') return this.gather(top);
    return this.no('nothing to enchant with');
  }

  /** At each look: drink what there is, wear the best ring, and keep the altar and a rite going. */
  upkeep(on: Set<string>): void {
    const s = this.s;
    if (s.buildings.still) for (const b of BUFFS) if (s.buffs[b.id] === undefined) setBuff(s, b.id, true); // does nothing while locked or empty
    const ring = this.worth ? this.worth.ring() : (['prospector', 'wayfarer', 'hauler'] as RingId[]).find((x) => s.rings[x]);
    if (ring && s.ringOn !== ring) wearRing(s, ring);
    if (!s.buildings.sanctum) return;
    if (!altarReady(s)) setAltar(s, 'tool:pickaxe');
    if (!altarLock(s)) upgradeAltar(s);
    if (!on.has('rites')) return;
    if (this.worth) {
      const rite = this.worth.rite(this.wantCrowns > s.crowns);
      if (rite !== (s.rite ?? null)) setRite(s, rite);
      return;
    }
    const rite = (['crew', 'plenty', 'road'] as const).find((x) => !riteLock(s, x));
    if (rite && s.rite !== rite && s.crowns > Math.max(this.wantCrowns, 5 * riteCost(s))) setRite(s, rite);
  }

  // ---------- In between ----------

  /** Open the next hireling slot: its Inn level or Bunkhouse, then the fee. False when there's nothing to do for it yet. */
  private nextHireling(): boolean {
    const s = this.s;
    const slot = SLOTS[s.hirelings.length];
    if (!slot || !s.board.unlocked || (slot.achievement !== 'firstDeal' && !s.achievements.includes(slot.achievement))) return false;
    if (slot.inn && s.inn < slot.inn) {
      const c = innCost_(s);
      if (level(s, 'construction') < c.construction) return this.train('construction', c.construction);
      return this.pay(c, `Inn ${s.inn + 1}`, 'inn');
    }
    const hidden = hiddenSlotProject(s); // Town's placeholder says which material to make first
    if (hidden) return this.get({ [hidden.missing[0]]: 1 }, 'something new for Town');
    const bunk = ([, 'bunkhouse', 'bunkhouse2', 'bunkhouse3'] as const)[slot.bunkhouse ?? 0];
    if (bunk && !s.projects.includes(bunk)) return this.project(bunk);
    if (leadershipLevel(s) < slot.leadership) return this.earn(`Leadership ${slot.leadership}`);
    if (s.crowns >= slot.fee) return false; // paid for: waiting on an applicant
    this.wantCrowns = Math.max(this.wantCrowns, slot.fee);
    return this.earn('the hiring fee');
  }

  /** A better pack, or one of the working skills, the lowest more often. */
  fillIn(): boolean {
    const s = this.s;
    // A look around somewhere they left half explored, and the best hoe and axe they can forge.
    if (this.rnd() < 0.25) {
      const a = [...Array(10).keys()].map((i) => i + 1).find((x) => !exploreLock(s, x) && nextDiscovery(s, x));
      if (a) return this.job({ kind: 'explore', area: a, t: 0 });
    }
    if (this.rnd() < 0.25) for (const slot of ['hoe', 'axe'] as const) {
      const t = Math.max(0, ...METALS.map((_, i) => (toolCraftLock(s, slot, i + 1) ? 0 : i + 1)));
      if (t > s.tools[slot].tier && !goalLock(s, toolCraftCost(t)) && this.tool(slot, t)) return true;
    }
    const pack = PACKS.filter((p) => p.cost && !packLock(s, p.id)).sort((a, b) => b.carry - a.carry)[0];
    if (pack) {
      if (canAfford(s, pack.cost!)) craftPack(s, pack.id);
      else if (!goalLock(s, pack.cost!) && this.get(pack.cost!, pack.name, `pack:${pack.id}`)) return true;
    }
    const lv = (['mining', 'woodcutting', 'smithing', 'construction', 'farming', 'cooking', 'fishing', 'crafting'] as SkillId[])
      .filter((k) => k === 'mining' || k === 'woodcutting' || s.trials.length > 0).map((k) => ({ k, w: 1 / (5 + level(s, k)) }));
    let r = this.rnd() * sum(lv.map((x) => x.w));
    const pick = lv.find((x) => (r -= x.w) <= 0) ?? lv[0];
    return this.train(pick.k, level(s, pick.k) + 1) || this.train('mining', 99);
  }
}
