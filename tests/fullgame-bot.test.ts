// The full-game bot (2026-12-02): plays Stonewright from a new game to the Masterwork by following the quest. Each
// round it looks at the current quest's first unfinished step (Step.need in journal.ts) and works on it: gathers or
// makes what's short (recursively, down to raw materials), trains levels, explores, builds, earns crowns on the
// board, cooks food, farms, and fights (combat training, bosses, drops). It hires when a slot opens and buys the
// upgrades that pay off for the work at hand.
//
// If nothing moves for STALL_H hours of play, it stops and prints what's in the way (core/stats.ts blockers), so a
// real soft-lock shows exactly where. It's slow (a whole game), so it only runs on request:
//   FULLGAME=1 npx vitest run tests/fullgame-bot.test.ts
import { raiseProject } from './raise';
import { projectLeft } from '../src/core/staged';
import { DISCS, HEART, feedHeart } from '../src/core/star';
import { describe, expect, it } from 'vitest';
import {
  build, buildingLock, buyBed, canAfford, craftPack, packLock, craftFishTool, craftTool, have, inputsOf, itemCap, leadershipLevel, level, neededToolTier, nodeLock,
  recipeLock, recipeShort, setBedCrop, setJob, toolCraftLock, upgradeStorehouse, buildingLevel, buildingLevelLock, upgradeBuildingLevel, cookLock, cookShort,
} from '../src/core/engine';
import {
  BUILDINGS, CROPS, DISHES, ENEMIES, FISH_TOOLS, ITEMS, METALS, NODES, PACKS, PROJECTS, RECIPES, buildingLevelCost, innCost, storehouseCost,
  type BuildingId, type ItemId, type NodeDef, type ProjectId, type RecipeDef, type SkillId,
} from '../src/core/data';
import { GameState, newGame } from '../src/core/state';
import { QUESTS, currentQuest, stepDone, type Step } from '../src/core/journal';
import { discovered, discoveryArea, exploreLock, expedition, foraging } from '../src/core/explore';
import { advance, deliver, displayTrophy, projectLock, treasuryCost, treasuryLock, trophyLock, upgradeInn, upgradeTreasury } from '../src/core/town';
import { purseCap } from '../src/core/engine';
import { OUTPOSTS, buildOutpost, outpostLock } from '../src/core/outposts';
import { SLOTS, assign, hire } from '../src/core/hirelings';
import { autoEquip, combatLevel, fightJob, fightLock, foods, strengthLevel } from '../src/core/combat';
import { blockers } from '../src/core/stats';
import { outpostKey, stillNeeded } from '../src/core/funding';
import { CART_SHED, STORE_BUILDINGS, buildFitting, buildStore, fittingCost, nextFitting, storeCost, storeLock } from '../src/core/works';

describe('Quest steps', () => {
  it('each say what they need, so code can act on them', () => {
    for (const q of QUESTS) for (const st of q.steps) expect(st.need, `${q.name}: ${st.label}`).toBeDefined();
  });
});

const RUN = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FULLGAME;
const STEP = 30;
const MAX_H = 1500;
const STALL_H = +((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.STALL_H ?? 120);

class Stuck extends Error {}

class Bot {
  s: GameState;
  times: Record<string, number> = {};
  depth = 0;
  lastProgress = 0;
  lastSig = '';
  notes: string[] = [];
  upgrades: boolean;
  /** Capacity tracking (2026-12-06, CAPACITY=1): where storage limits get in the way, by quest. */
  cap: Record<string, { samples: number; walled: number; levels: number; lostStart: number; lostEnd: number; store: string; short: string[] }> = {};
  firstWall: Record<string, string> = {};
  /** Materials set aside for the build in hand: commissions leave them alone (2026-12-06). */
  keep: Partial<Record<ItemId, number>> = {};
  spare(item: ItemId, n: number) { return have(this.s, item) - (this.keep[item] ?? 0) >= n; }
  constructor(seed: number, upgrades = true) { this.s = newGame(0); this.s.seed = seed; this.upgrades = upgrades; }

  get h() { return this.s.time / 3600; }

  // ---------- Time ----------

  /** Run the current job for up to maxS seconds, or until `until` is true. Housekeeping every few minutes. */
  run(until: () => boolean, maxS: number) {
    let t = 0;
    while (this.s.job && !until() && t < maxS) {
      advance(this.s, STEP); t += STEP;
      if (t % 600 === 0) this.housekeeping();
    }
    this.settle();
    this.checkStall();
  }
  settle() { setJob(this.s, null); let g = 0; while (this.s.job && g++ < 200) advance(this.s, 5); }
  /** Let time pass doing something useful (waiting for the board, a crop, a boss). */
  idle(s = 600) { this.trainLowest(s); }

  checkStall() {
    const s = this.s;
    const q = currentQuest(s);
    const sig = `${q?.name}|${q?.steps.map((st) => st.progress(s).join('/')).join(',')}|${s.projects.length}|${Object.keys(s.outposts).length}`;
    if (sig !== this.lastSig) { this.lastSig = sig; this.lastProgress = this.h; return; }
    if (this.h - this.lastProgress > STALL_H) {
      throw new Stuck(`No progress for ${STALL_H} h at ${this.h.toFixed(1)} h.\n${blockers(s).join('\n')}\nBot notes (first time each):\n  ${this.notes.slice(-30).join('\n  ')}\nLog: ${s.log.slice(0, 6).map((l) => l.msg).join(' | ')}`);
    }
    if (this.h > MAX_H) throw new Stuck(`Out of time at ${MAX_H} h.\n${blockers(s).join('\n')}\nBot notes (first time each):\n  ${this.notes.slice(-30).join('\n  ')}`);
  }
  note(m: string) { if (!this.notes.some((x) => x.endsWith(` ${m}`))) this.notes.push(`${this.h.toFixed(0)}h ${m}`); if (this.notes.length > 60) this.notes.shift(); }

  // ---------- Housekeeping: crew, board, food, gear ----------

  housekeeping() {
    const s = this.s;
    this.trackCapacity();
    autoEquip(s);
    // Hire when a slot is open and the fee leaves a cushion.
    if (s.applicant && s.crowns >= SLOTS[s.applicant.slot].fee + 300) hire(s);
    // Crew: gather the raw material the current work needs most, or logs and ore.
    const want = this.crewWant();
    s.hirelings.forEach((h, i) => {
      const id = want[i % want.length];
      if (!h.job || (h.job.kind === 'gather' && h.job.resting) || `gather:${(h.job as { node?: string }).node}` !== id) {
        if (assign(s, h.id, id) !== null) assign(s, h.id, 'gather:softwood');
      }
    });
    // Deliver what's already in hand.
    for (const c of [...s.board.list]) if (!c.bounty && this.spare(c.item, c.qty)) deliver(s, c.id);
  }

  /** Every few minutes: which building levels are walled by the Storehouse, how much was lost to full stores. */
  trackCapacity() {
    const s = this.s;
    const q = currentQuest(s)?.name ?? 'end';
    const c = (this.cap[q] ??= { samples: 0, walled: 0, levels: 0, lostStart: s.lostToCap, lostEnd: s.lostToCap, store: '', short: [] });
    c.samples++;
    c.lostEnd = s.lostToCap;
    c.store = `ore ${s.storehouse.ore}, timber ${s.storehouse.timber} (holds ${itemCap(s, 'stone')})`;
    const built = BUILDINGS.filter((b) => s.buildings[b.id] && b.id !== 'firepit' && buildingLevelLock(s, b.id) !== 'No levels');
    c.levels = Math.max(c.levels, ...built.map((b) => buildingLevel(s, b.id)), 0);
    for (const b of built) {
      const lock = buildingLevelLock(s, b.id);
      if (lock?.startsWith('Needs a bigger Storehouse')) {
        c.walled++;
        this.firstWall[b.id] ??= `${this.h.toFixed(0)} h, ${q}, at level ${buildingLevel(s, b.id)}: ${lock}`;
      }
    }
  }

  crewWant(): string[] {
    const s = this.s;
    const ok = (n: NodeDef) => !nodeLock(s, n) && n.tool !== 'net' && NODES.indexOf(n) >= 0 && (itemCap(s, n.item) ?? Infinity) - have(s, n.item) > 40;
    const best = (skill: string) => NODES.filter((n) => n.skill === skill && ok(n)).sort((a, b) => b.rung - a.rung)[0];
    return [best('mining'), best('woodcutting'), best('mining')].filter(Boolean).map((n) => `gather:${n!.id}`).concat(['gather:softwood']);
  }

  // ---------- Getting things ----------

  /** Have at least n of item. Returns false if there's no way yet (the caller moves on). */
  get(item: ItemId, n: number): boolean {
    const s = this.s;
    if (have(s, item) >= n - 1e-9) return true;
    if (this.depth > 14) return false;
    this.depth++;
    try {
      for (let tries = 0; tries < 60 && have(s, item) < n - 1e-9; tries++) {
        const before = have(s, item);
        if (!this.stepToward(item, n)) return false;
        if (have(s, item) <= before + 1e-9 && tries > 4) { this.note(`no gain on ${item}`); return false; }
      }
      return have(s, item) >= n - 1e-9;
    } finally { this.depth--; }
  }

  /** One round of work toward n of item. */
  stepToward(item: ItemId, n: number): boolean {
    if (item === 'sapphire' || item === 'ruby' || item === 'diamond') return this.mineGems(item);
    const node = this.nodeFor(item);
    if (node) return this.gather(node, n);
    const dish = DISHES.find((d) => d.id === item);
    if (dish) return this.cook(item, n);
    if (CROPS.some((c) => c.id === item)) return this.farm(item, n);
    const recipe = this.recipeFor(item);
    if (recipe) return this.craft(recipe, item, n);
    const enemy = ENEMIES.find((e) => e.drop === item);
    if (enemy || item === 'heartstone') return this.fightFor(item, n, enemy?.area ?? 10);
    if (item === 'berries') return this.forage(n);
    this.note(`no route to ${item}`);
    return false;
  }

  nodeFor(item: ItemId): NodeDef | undefined {
    const s = this.s;
    const all = NODES.filter((n) => n.item === item);
    if (!all.length) return undefined;
    // The best one you can work now, else the lowest one to aim for.
    return all.filter((n) => !nodeLock(s, n)).sort((a, b) => b.rung - a.rung)[0] ?? all.sort((a, b) => a.level - b.level)[0];
  }
  recipeFor(item: ItemId): RecipeDef | undefined {
    const rs = RECIPES.filter((r) => (r.outputs[item] ?? 0) > 0 && !r.id.endsWith('-rough'));
    return rs.find((r) => !recipeLock(this.s, r)) ?? rs[0];
  }

  /** Make a node workable: found, its project, its building, the level, the tool. */
  ready(n: NodeDef): boolean {
    const s = this.s;
    for (let i = 0; i < 8; i++) {
      const lock = nodeLock(s, n);
      if (!lock) return true;
      if (lock.startsWith('Not found')) { if (!this.explore(discoveryArea(n.id), () => discovered(s, n.id))) return false; continue; }
      if (n.project && !s.projects.includes(n.project)) { this.note(`node ${n.id} waits on ${n.project}`); return false; }
      if (n.building && !s.buildings[n.building]) { if (!this.building(n.building)) return false; continue; }
      if (level(s, n.skill) < n.level) { if (!this.train(n.skill, n.level)) return false; continue; }
      if (n.tool === 'net' || n.tool === 'rod' || n.tool === 'driftNet' || n.tool === 'harpoon' || n.tool === 'cageTrap' || n.tool === 'sharkHarpoon') {
        const ft = FISH_TOOLS.find((t) => t.id === n.tool)!;
        for (const [k, v] of Object.entries(ft.cost) as [ItemId, number][]) if (!this.get(k, v)) return false;
        if (s.buildings.anvil === undefined && !this.building('anvil')) return false;
        if (level(s, 'smithing') < ft.smithing && !this.train('smithing', ft.smithing)) return false;
        if (craftFishTool(s, ft.id) !== null) { this.note(`fish tool ${ft.id} locked`); return false; }
        continue;
      }
      if (!this.tool(n.tool as 'pickaxe' | 'axe', neededToolTier(n) - 1)) return false;
    }
    return !nodeLock(s, n);
  }

  /** Have at least this tier of tool (the best you can forge, up to `tier`). */
  tool(slot: 'pickaxe' | 'axe', tier: number): boolean {
    const s = this.s;
    while (s.tools[slot].tier < tier) {
      const t = s.tools[slot].tier + 1;
      const lock = toolCraftLock(s, slot, t);
      if (lock?.startsWith('Needs the Anvil') && !this.building('anvil')) return false;
      else if (lock?.startsWith('Needs Smithing')) { if (!this.train('smithing', METALS[t - 1].level)) return false; }
      else if (lock && lock !== 'Owned') { this.note(`tool ${slot} ${t}: ${lock}`); return false; }
      if (!this.get(METALS[t - 1].bar as ItemId, 12)) return false;
      if (craftTool(s, slot, t) !== null && s.tools[slot].tier < t) { this.note(`craftTool ${slot} ${t} failed`); return false; }
    }
    return true;
  }

  /** Room for n of an item: Storehouse levels while affordable (upgrades on), else work to the cap. */
  roomFor(item: ItemId, n: number): number {
    const s = this.s;
    const pool = ITEMS[item].pool;
    if (!pool) return n;
    for (let i = 0; i < 6 && (itemCap(s, item) ?? Infinity) < n + 20; i++) {
      const cost = storehouseCost(pool, s.storehouse[pool]);
      // Fetch the level's own materials too, the item itself included (stone for stone room): it fits in the store as it is.
      if (!canAfford(s, cost) && !(this.depth < 6 && Object.entries(cost).every(([k, v]) => this.get(k as ItemId, v!)))) break;
      const why = upgradeStorehouse(s, pool);
      if (why !== null) { this.note(`storehouse ${pool}: ${why}`); break; }
    }
    const cap = itemCap(s, item) ?? Infinity;
    if (cap < n + 20) { const q = currentQuest(s)?.name ?? 'end'; const c = this.cap[q]; const m = `${item} ${Math.round(n)} > ${cap}`; if (c && !c.short.includes(m) && c.short.length < 6) c.short.push(m); }
    return Math.min(n, cap - 2);
  }

  gather(n: NodeDef, target: number): boolean {
    const s = this.s;
    if (!this.ready(n)) return false;
    // A better tool if the bars are already in stock (fetching them could loop: mithril ore for a mithril pickaxe).
    if (n.tool === 'pickaxe' || n.tool === 'axe') {
      const slot = n.tool;
      const next = s.tools[slot].tier + 1;
      if (next <= neededToolTier(n) && next <= METALS.length && !toolCraftLock(s, slot, next) && have(s, METALS[next - 1].bar as ItemId) >= 12) craftTool(s, slot, next);
    }
    const goal = this.roomFor(n.item, target);
    if (have(s, n.item) >= Math.max(goal - 1, Math.min(goal, 1))) { this.note(`${n.item} full at ${Math.round(have(s, n.item))}`); return false; } // a goal of 1 still needs one
    s.dropMode = false;
    setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 });
    this.run(() => have(s, n.item) >= goal, 4 * 3600); // far spots take long round trips
    return true;
  }
  forgeableTier(): number { return METALS.filter((m, i) => !toolCraftLock(this.s, 'pickaxe', i + 1) || this.s.tools.pickaxe.tier >= i + 1).length; }

  craft(r: RecipeDef, item: ItemId, target: number): boolean {
    const s = this.s;
    const lock = recipeLock(s, r);
    if (lock) {
      if (lock.startsWith('Needs the ')) { if (!this.building(r.station)) return false; }
      else if (lock.startsWith(`Needs `) && level(s, r.skill) < r.level) { if (!this.train(r.skill, r.level)) return false; }
      // An input not found yet (hardwood for hard planks): go and get one, which finds it.
      else if (lock.startsWith('Not found yet') && this.depth < 8) { for (const k of Object.keys(r.inputs) as ItemId[]) if (!have(s, k) && !this.get(k, 1)) { this.note(`recipe ${r.id}: ${lock}`); return false; } }
      else { this.note(`recipe ${r.id}: ${lock}`); return false; }
      if (recipeLock(s, r)) return false;
    }
    const per = r.outputs[item]!;
    const want = this.roomFor(item, target) - have(s, item);
    if (want <= 0) { this.note(`${item} full`); return false; }
    // A batch the inputs' Storehouse room allows.
    const inputs = inputsOf(s, r);
    let acts = Math.ceil(want / per);
    for (const [k, v] of Object.entries(inputs) as [ItemId, number][]) {
      const cap = itemCap(s, k);
      if (cap !== null) acts = Math.max(1, Math.min(acts, Math.floor((cap - 5) / v)));
    }
    acts = Math.min(acts, 200);
    for (const [k, v] of Object.entries(inputs) as [ItemId, number][]) if (!this.get(k, Math.ceil(v * acts))) return false;
    if (recipeShort(s, r)) { this.note(`${r.id}: ${recipeShort(s, r)}`); return false; }
    const goal = have(s, item) + acts * per;
    setJob(s, { kind: 'craft', recipe: r.id, t: 0 });
    this.run(() => have(s, item) >= goal - 1e-9 || !!recipeShort(s, r), 4 * 3600);
    return true;
  }

  building(id: BuildingId): boolean {
    const s = this.s;
    for (let i = 0; i < 10 && !s.buildings[id]; i++) {
      const lock = buildingLock(s, id);
      const b = BUILDINGS.find((x) => x.id === id)!;
      if (lock?.startsWith('Needs ') && b.requires && !s.buildings[b.requires]) { if (!this.building(b.requires)) return false; continue; }
      const sk = Object.entries(b.skills ?? {}).find(([k, v]) => level(s, k as SkillId) < v!);
      if (sk) { if (!this.train(sk[0] as SkillId, sk[1]!)) return false; continue; }
      for (const [k, v] of Object.entries(b.cost) as [ItemId, number][]) if (!this.get(k, v)) return false;
      if (id === 'sanctum' && !s.rings.hauler) { this.note('sanctum needs a hauler ring'); return false; }
      if (build(s, id) !== null && !s.buildings[id]) { this.note(`build ${id} failed`); return false; }
    }
    return !!s.buildings[id];
  }

  // ---------- Levels ----------

  /** Get a skill to level L by doing its best work you can do now. */
  train(skill: SkillId, L: number): boolean {
    const s = this.s;
    for (let i = 0; i < 400 && level(s, skill) < L; i++) {
      const before = s.xp[skill];
      if (this.upgrades) this.bench(skill);
      if (!this.trainOnce(skill, 1800)) { this.note(`can't train ${skill} toward ${L}`); return false; }
      if (s.xp[skill] <= before) { this.note(`${skill} not rising`); return false; }
    }
    return level(s, skill) >= L;
  }

  trainOnce(skill: SkillId, secs: number): boolean {
    const s = this.s;
    if (skill === 'mining' || skill === 'woodcutting' || skill === 'fishing') {
      const n = NODES.filter((x) => x.skill === skill && !nodeLock(s, x)).sort((a, b) => b.rung - a.rung)[0];
      if (!n) return skill === 'fishing' ? this.ready(NODES.find((x) => x.skill === 'fishing')!) : false;
      s.dropMode = (itemCap(s, n.item) ?? Infinity) - have(s, n.item) < 30; // full: drop as you go, for the XP
      setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 });
      this.run(() => false, secs);
      s.dropMode = false;
      return true;
    }
    if (skill === 'attack' || skill === 'defence') { s.style = skill === 'attack' ? 'accurate' : 'defensive'; return this.fightTrain(secs); }
    if (skill === 'cooking') { const d = this.bestDish(); return d ? this.cook(d, have(s, d) + 40) : this.ensureKitchen(); }
    if (skill === 'farming') return this.farmFor(secs);
    if (skill === 'magic') { this.note('magic not trained by the bot'); return false; }
    // Making skills: the highest recipe you can do whose inputs you can get, made into something kept.
    const rs = RECIPES.filter((r) => r.skill === skill && !recipeLock(s, r) && !r.id.endsWith('-rough')).sort((a, b) => b.rung - a.rung || b.level - a.level);
    if (!rs.length) {
      const first = RECIPES.filter((r) => r.skill === skill).sort((a, b) => a.level - b.level)[0];
      return !!first && this.building(first.station);
    }
    for (const r of rs.slice(0, 4)) {
      const out = Object.keys(r.outputs)[0] as ItemId;
      if (this.craft(r, out, have(s, out) + 30 * r.outputs[out]!)) return true;
    }
    return false;
  }

  /** Something useful while waiting: the lowest of the skills that matter. */
  trainLowest(secs: number) {
    const s = this.s;
    const k = (['mining', 'woodcutting', 'smithing', 'construction'] as SkillId[]).sort((a, b) => s.xp[a] - s.xp[b])[0];
    if (!this.trainOnce(k, secs)) { setJob(s, { kind: 'gather', node: 'softwood', phase: 'out', t: 0 }); s.dropMode = true; this.run(() => false, secs); s.dropMode = false; }
  }

  /** Upgrades on: a level of the buildings this skill works at, from stock (building levels, 2026-12-02). */
  bench(skill: SkillId) {
    const s = this.s;
    const at: Partial<Record<SkillId, BuildingId[]>> = { smithing: ['furnace', 'anvil'], construction: ['sawpit'], cooking: ['kitchen', 'firepit'], crafting: ['bench'], herblore: ['still'], farming: ['plot'], fishing: ['dock'] };
    for (const b of at[skill] ?? []) if (!buildingLevelLock(s, b) && canAfford(s, buildingLevelCost(b, buildingLevel(s, b)))) upgradeBuildingLevel(s, b);
  }

  // ---------- Exploring ----------

  explore(area: number, until: () => boolean): boolean {
    const s = this.s;
    for (let i = 0; i < 30 && !until(); i++) {
      if (expedition(s, area) && !this.food(20)) { this.note(`no food to explore ${area}`); return false; } // each stretch eats one
      const lock = exploreLock(s, area);
      if (lock) { this.note(`explore ${area}: ${lock}`); return false; }
      if (foraging(s, area)) { this.note(`area ${area} has nothing left to find`); return false; }
      setJob(s, { kind: 'explore', area, t: 0 });
      this.run(until, 3600);
    }
    return until();
  }

  /** Berries come from foraging Kettle Hollow once it has nothing left to find. */
  forage(n: number): boolean {
    const s = this.s;
    for (let i = 0; i < 6 && have(s, 'berries') < n; i++) {
      setJob(s, { kind: 'explore', area: 1, t: 0 });
      this.run(() => have(s, 'berries') >= n, 3600);
    }
    if (have(s, 'berries') < 1) this.note(`foraging found no berries (area 1 ${foraging(s, 1) ? 'done' : 'not done'})`);
    return have(s, 'berries') >= 1;
  }

  // ---------- Food: farm, fish, cook ----------

  ensureKitchen(): boolean { return this.building('firepit') && (this.building('plot'), this.building('kitchen') || true); }

  bestDish(): ItemId | null {
    const s = this.s;
    const ok = DISHES.filter((d) => !cookLock(s, d)).sort((a, b) => b.level - a.level);
    return ok[0]?.id ?? null;
  }

  /** At least n pieces of food in the Storehouse, cooking what you can. */
  food(n: number): boolean {
    const s = this.s;
    const count = () => foods().reduce((a, f) => a + Math.floor(have(s, f)), 0);
    for (let i = 0; i < 6 && count() < n; i++) {
      if (!s.buildings.firepit && !this.building('firepit')) return this.forage(n);
      const d = this.bestDish();
      if (!d) return this.forage(n);
      if (!this.cook(d, have(s, d) + (n - count()) + 10)) { this.note(`couldn't cook ${d}; foraging`); return this.forage(n) && count() >= 1; }
    }
    return count() >= Math.min(n, 1);
  }

  cook(dish: ItemId, n: number): boolean {
    const s = this.s;
    const d = DISHES.find((x) => x.id === dish)!;
    const lock = cookLock(s, d);
    if (lock) {
      if (lock.includes('Firepit') && !this.building('firepit')) return false;
      if (lock.includes('Kitchen') && !this.building('kitchen')) return false;
      if (level(s, 'cooking') < d.level && !this.train('cooking', d.level)) return false;
      if (cookLock(s, d)) return false;
    }
    const acts = Math.min(60, Math.ceil(n - have(s, dish)) + 5);
    for (const [k, v] of [[d.fish, acts], ...(d.crop ? [[d.crop, acts]] : []), ['softwood', acts]] as [ItemId, number][]) if (!this.get(k, v)) { this.note(`cook ${dish}: no ${k}`); return false; }
    if (cookShort(s, d)) return false;
    setJob(s, { kind: 'cook', dish, t: 0 });
    this.run(() => have(s, dish) >= n || !!cookShort(s, d), 3600);
    return true;
  }

  farm(crop: ItemId, n: number): boolean {
    const s = this.s;
    if (!this.building('plot')) return false;
    const c = CROPS.find((x) => x.id === crop)!;
    if (level(s, 'farming') < c.level && !this.train('farming', c.level)) return false;
    s.beds.forEach((_, i) => setBedCrop(s, i, crop));
    if (this.upgrades) while (s.beds.length < 6 && buyBed(s) === null);
    for (let i = 0; i < 12 && have(s, crop) < n; i++) {
      setJob(s, { kind: 'farm', t: 0 });
      this.run(() => have(s, crop) >= n, 1200);
      if (have(s, crop) < n) this.trainLowest(900); // crops grow while you do other work
    }
    return true;
  }
  farmFor(secs: number): boolean {
    if (!this.building('plot')) return false;
    const crop = [...CROPS].filter((c) => level(this.s, 'farming') >= c.level).sort((a, b) => b.level - a.level)[0];
    return this.farm(crop.id, have(this.s, crop.id) + 30) || (this.run(() => false, secs), true);
  }

  // ---------- Fighting ----------

  /** Wear what you have and forge the best set you can, so fights are winnable. */
  gearUp() {
    const s = this.s;
    autoEquip(s);
    if (!s.buildings.anvil) return;
    for (const m of [...METALS].reverse()) {
      if (level(s, 'smithing') < m.level) continue;
      let any = false;
      for (const p of ['weapon', 'body', 'shield', 'helm']) {
        const r = RECIPES.find((x) => x.id === `gear-${m.id}-${p}`);
        const item = r && (Object.keys(r.outputs)[0] as ItemId);
        if (!r || !item || have(s, item) >= 1 || recipeLock(s, r)) continue;
        // Gear set with a cut gem only when the gems are in stock (2026-12-07: it spent 120 h after sapphires before a boss).
        if ((Object.keys(r.inputs) as ItemId[]).some((k) => /^cut/.test(k) && have(s, k) < (r.inputs[k] ?? 0))) continue;
        if (this.depth < 4) { this.craft(r, item, 1); any = true; }
      }
      autoEquip(s);
      if (any || !recipeLock(s, RECIPES.find((x) => x.id === `gear-${m.id}-weapon`)!)) break;
    }
  }

  /** The highest area you can fight with a fair chance. */
  bestArea(): number {
    const s = this.s;
    const cl = combatLevel(s);
    return [...ENEMIES].reverse().find((e) => !fightLock(s, e.area) && discovered(s, `enemy:${e.area}`) && e.level <= cl + 3)?.area ?? 1;
  }

  fightTrain(secs: number): boolean {
    const s = this.s;
    this.gearUp();
    if (!s.equip.Weapon) { this.note('no weapon to fight with'); return false; }
    if (!discovered(s, 'enemy:1') && !this.explore(1, () => discovered(s, 'enemy:1'))) return false;
    // Find the next hunting ground once you outgrow this one.
    const next = ENEMIES.find((e) => !discovered(s, `enemy:${e.area}`) && e.level <= combatLevel(s) + 3 && (!e.project || s.projects.includes(e.project)));
    if (next) this.explore(discoveryArea(`enemy:${next.area}`), () => discovered(s, `enemy:${next.area}`));
    if (!this.food(30)) return false;
    const a = this.bestArea();
    if (fightLock(s, a)) { this.note(`fight ${a}: ${fightLock(s, a)}`); return false; }
    setJob(s, fightJob(a));
    this.run(() => false, secs);
    return true;
  }

  fightFor(item: ItemId, n: number, area: number): boolean {
    const s = this.s;
    const e = ENEMIES.find((x) => x.area === area)!;
    while (combatLevel(s) < e.level - 2) {
      const lv = combatLevel(s);
      const low: SkillId = level(s, 'attack') <= level(s, 'defence') ? 'attack' : 'defence';
      s.style = low === 'attack' ? (strengthLevel(s) < level(s, 'attack') ? 'aggressive' : 'accurate') : 'defensive';
      if (!this.fightTrain(1800)) return false;
      if (combatLevel(s) <= lv && this.h - this.lastProgress > STALL_H / 2) return false;
    }
    if (!discovered(s, `enemy:${area}`) && !this.explore(discoveryArea(`enemy:${area}`), () => discovered(s, `enemy:${area}`))) return false;
    this.gearUp();
    if (!this.food(40)) return false;
    if (fightLock(s, area)) { this.note(`fight ${area}: ${fightLock(s, area)}`); return false; }
    setJob(s, fightJob(area));
    this.run(() => have(s, item) >= n, 3600);
    return true;
  }

  boss(area: number): boolean {
    const s = this.s;
    const before = s.bosses[area] ?? 0;
    const e = ENEMIES.find((x) => x.area === area)!;
    if (area > 2 && !s.projects.includes('yard') && (!this.building('kitchen') || !this.project('yard'))) return false; // area 3 on is behind the Training Yard, which needs the Kitchen
    for (let i = 0; i < 40 && (s.bosses[area] ?? 0) <= before; i++) {
      if (Math.min(level(s, 'attack'), level(s, 'defence')) < e.level - 5) { // like the sim: 5 under its monsters
        // Train the lowest of Attack and Defence (2026-12-07: it trained Attack only, and met Greymaw at Defence 1).
        const low: SkillId = level(s, 'attack') <= level(s, 'defence') ? 'attack' : 'defence';
        s.style = low === 'attack' ? (strengthLevel(s) < level(s, 'attack') ? 'aggressive' : 'accurate') : 'defensive';
        const ok = this.fightTrain(3600);
        if (!ok) return false;
        continue;
      }
      this.gearUp();
      if (!this.food(60)) return false;
      if (!discovered(s, `enemy:${area}`) && !this.explore(discoveryArea(`enemy:${area}`), () => discovered(s, `enemy:${area}`))) return false;
      setJob(s, fightJob(area));
      this.run(() => (s.bosses[area] ?? 0) > before, 3600);
    }
    return (s.bosses[area] ?? 0) > before;
  }

  mineGems(gem: 'sapphire' | 'ruby' | 'diamond'): boolean {
    const s = this.s;
    const rung = gem === 'diamond' ? 7 : gem === 'ruby' ? 5 : 3;
    const n = NODES.filter((x) => x.skill === 'mining' && x.rung >= rung && !nodeLock(s, x)).sort((a, b) => b.rung - a.rung)[0];
    if (!n) { this.note(`no node for ${gem}`); return false; }
    s.dropMode = true;
    setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 });
    const before = have(s, gem);
    this.run(() => have(s, gem) > before, 3600);
    s.dropMode = false;
    return true;
  }

  // ---------- Crowns ----------

  crowns(n: number): boolean {
    const s = this.s;
    // A purse too small for the price: Treasury levels first (2026-12-06).
    for (let i = 0; i < 10 && purseCap(s) < n && this.depth < 6; i++) {
      const lock = treasuryLock(s);
      if (lock && lock !== 'Not enough materials') { if (lock.startsWith('Needs Construction')) { if (!this.train('construction', +lock.replace(/\D/g, ''))) break; continue; } break; }
      if (!Object.entries(treasuryCost(s)).every(([k, v]) => this.get(k as ItemId, v!))) break;
      if (upgradeTreasury(s) !== null) break;
    }
    for (let i = 0; i < 80 && s.crowns < n; i++) {
      if (!s.board.unlocked) { this.trainLowest(1200); continue; }
      const c0 = s.crowns;
      for (const c of [...s.board.list]) {
        if (c.bounty || this.keep[c.item]) continue;
        // Make it if you can; an item you couldn't make waits 6 hours before another try.
        const ok = this.spare(c.item, c.qty) || (this.depth < 8 && (this.tried[`c:${c.item}`] ?? -1e9) < this.h - 6 && (this.get(c.item, c.qty) || (this.tried[`c:${c.item}`] = this.h, false)));
        if (ok) deliver(s, c.id);
      }
      if (this.upgrades && !s.board.list.length && innCost(s.inn).crowns < s.crowns / 3) upgradeInn(s); // more board slots
      if (s.crowns <= c0) this.idle(900); // wait for the next posting, doing something useful
    }
    if (s.crowns < n) this.note(`crowns short: ${Math.round(s.crowns)} of ${Math.round(n)}, purse ${purseCap(s)}, board ${s.board.list.length}`);
    return s.crowns >= n;
  }

  // ---------- Projects and outposts ----------

  project(id: ProjectId): boolean {
    const p = PROJECTS.find((x) => x.id === id)!;
    const kept = this.keep;
    this.keep = { ...kept, ...p.items };
    try { return this.projectSteps(id, p); } finally { this.keep = kept; }
  }
  projectSteps(id: ProjectId, p: (typeof PROJECTS)[number]): boolean {
    const s = this.s;
    for (let i = 0; i < 12 && !s.projects.includes(id); i++) {
      const lock = projectLock(s, id);
      if (lock === 'Built') return true;
      if (lock?.startsWith('Not found yet')) { if (!this.explore(discoveryArea(p.discovery!), () => discovered(s, p.discovery!))) return false; continue; }
      if (p.outpost && !s.outposts?.[p.outpost] && lock?.includes('outpost')) { if (!this.outpost(p.outpost)) return false; continue; }
      if (p.requires && !s.projects.includes(p.requires)) { if (!this.project(p.requires)) return false; continue; }
      if (p.smithing && level(s, 'smithing') < p.smithing) { if (!this.train('smithing', p.smithing)) return false; continue; }
      if (p.leadership && leadershipLevel(s) < p.leadership) { this.note(`waiting on Leadership ${p.leadership}`); this.idle(3600); continue; }
      if (level(s, 'construction') < p.construction) { if (!this.train('construction', p.construction)) return false; continue; }
      if (lock && !lock.startsWith('Needs') ) { this.note(`project ${id}: ${lock}`); return false; }
      // Builds are paid all at once (2026-12-06): crowns first (commissions can use up logs), then each material,
      // raw items last so they fit and aren't used up.
      if (!this.crowns(projectLeft(s, p).crowns + 200)) return false;
      for (const [k] of (Object.entries(p.items) as [ItemId, number][]).sort(([a], [b]) => Number(!!ITEMS[a].pool) - Number(!!ITEMS[b].pool))) {
        const left = projectLeft(s, p).items[k] ?? 0;
        if (ITEMS[k].pool) this.roomFor(k, left);
        if (left > 1e-9 && !this.get(k, left)) return false;
      }
      { const why = raiseProject(s, id, advance); if (why !== null && !s.projects.includes(id)) this.note(`buildProject ${id}: ${why}`); } // short again (one material made from another, a hiring fee): go round once more
    }
    return s.projects.includes(id);
  }

  outpost(area: number): boolean {
    const s = this.s;
    const o = OUTPOSTS.find((x) => x.area === area)!;
    for (let i = 0; i < 8 && !s.outposts?.[area]; i++) {
      const lock = outpostLock(s, area);
      if (lock === 'Built') return true;
      if (lock?.startsWith('Needs Construction')) { if (!this.train('construction', o.construction)) return false; continue; }
      if (lock && !/crowns|materials|Storehouse/.test(lock)) { this.note(`outpost ${area}: ${lock}`); return false; }
      // As for projects: crowns first, materials kept back from commissions, then build.
      const kept = this.keep;
      this.keep = { ...kept, ...o.items };
      try {
        if (!this.crowns(stillNeeded(s, outpostKey(area), o.crowns, o.items).crowns + 200)) return false;
        for (const [k] of Object.entries(o.items) as [ItemId, number][]) {
          const left = stillNeeded(s, outpostKey(area), o.crowns, o.items).items[k] ?? 0;
          if (ITEMS[k].pool) this.roomFor(k, left);
          if (left > 1e-9 && !this.get(k, left)) return false;
        }
        const why = buildOutpost(s, area);
        if (why !== null && !s.outposts?.[area]) this.note(`outpost ${area}: ${why}`);
      } finally { this.keep = kept; }
    }
    return !!s.outposts?.[area];
  }

  // ---------- The Masterwork ----------

  masterwork(): boolean {
    const s = this.s;
    if (!this.project('trophyHall')) return false;
    for (const m of METALS) {
      if (s.trophies.includes(m.id)) continue;
      for (const p of ['weapon', 'body', 'shield', 'helm']) {
        const r = RECIPES.find((x) => x.id === `gear-${m.id}-${p}`)!;
        const item = Object.keys(r.outputs)[0] as ItemId;
        if (have(s, item) < 1 && !this.craft(r, item, 1)) return false;
      }
      const lock = trophyLock(s, m.id);
      if (lock && /crowns/i.test(lock)) this.crowns(s.crowns + 2000);
      if (displayTrophy(s, m.id) !== null && !s.trophies.includes(m.id)) { this.note(`trophy ${m.id}: ${trophyLock(s, m.id)}`); return false; }
    }
    if (!s.diaries.includes(10)) { this.note('waiting on the Last Seam diary'); this.get('seamOre', have(s, 'seamOre') + 200); this.get('heartstone', 10); }
    if (level(s, 'crafting') < 90 && !this.train('crafting', 90)) return false;
    return this.star();
  }

  /** The star (star.ts): it comes home at a retirement and takes hundreds of hours over later runs, so here it's handed the work. */
  star(): boolean {
    const s = this.s;
    expect(s.legacy.star, 'the star is found when the forge is relit').toBeDefined();
    s.legacy.star = { ...s.legacy.star!, home: true, in: DISCS.map((d) => d.parts.map((p) => p.qty)) };
    s.bank.heartstone = HEART.stones; s.crowns = HEART.crowns;
    return feedHeart(s, 'stones') === null && feedHeart(s, 'crowns') === null;
  }

  // ---------- The quest ----------

  act(st: Step): boolean {
    const s = this.s;
    const n = st.need!;
    switch (n.kind) {
      case 'discover': return this.explore(discoveryArea(n.id), () => discovered(s, n.id));
      case 'buildings': return n.ids.every((id) => this.building(id));
      case 'tool': return this.tool(n.slot, n.tier);
      case 'tally': {
        const [c, g] = st.progress(s);
        const item = n.keys[0] as ItemId;
        return this.get(item, have(s, item) + (g - c));
      }
      case 'outpost': return this.outpost(n.area);
      case 'project': return (n.id !== 'yard' || this.building('kitchen')) && this.project(n.id); // the Yard needs the Kitchen
      case 'boss': return this.boss(n.area);
      case 'star': return this.masterwork();
    }
  }

  tried: Record<string, number> = {};
  /** Try something at most every `hours` of play, so a failure can't loop. */
  due(key: string, hours = 20): boolean { if ((this.tried[key] ?? -1e9) > this.h - hours) return false; this.tried[key] = this.h; return true; }

  /** Upgrades on: packs, lodging and slots for the crew, and Inn levels, when there are crowns to spare. */
  invest() {
    const s = this.s;
    if (this.depth === 0) for (const p of PACKS) {
      if (!p.cost || packLock(s, p.id) === 'Owned' || !this.due(`pack:${p.id}`)) continue;
      if (p.needs && !this.building(p.needs)) break;
      if (p.crafting && level(s, 'crafting') < p.crafting && !this.train('crafting', p.crafting)) break;
      if (p.smithing && level(s, 'smithing') < p.smithing) break;
      if (!Object.entries(p.cost).every(([k, v]) => this.get(k as ItemId, v!))) break;
      craftPack(s, p.id);
    }
    // New Camp buildings (2026-12-06): storage buildings and fittings when the materials are already in stock.
    for (const b of [...STORE_BUILDINGS, CART_SHED]) if (!storeLock(s, b.id) && canAfford(s, storeCost(s, b.id))) buildStore(s, b.id);
    for (const b of BUILDINGS) { const m = nextFitting(s, b.id); if (m && canAfford(s, fittingCost(m))) buildFitting(s, b.id); }
    const spare = (c: number) => s.crowns > c * 2 + 1500;
    if (s.trials.includes('steel') && !s.projects.includes('bunkhouse') && spare(3000) && this.depth === 0) this.project('bunkhouse');
    if (s.trials.includes('cobalt') && s.projects.includes('bunkhouse') && !s.projects.includes('bunkhouse2') && spare(6000) && this.depth === 0) this.project('bunkhouse2');
    if (s.trials.includes('mithril') && s.projects.includes('bunkhouse2') && !s.projects.includes('bunkhouse3') && spare(12000) && this.depth === 0) this.project('bunkhouse3');
    if (s.board.unlocked && spare(innCost(s.inn).crowns * 2) && innCost(s.inn).crowns < 20000) {
      const ic = innCost(s.inn);
      if (level(s, 'construction') >= ic.construction && this.depth === 0 && this.due('inn', 10) && Object.entries(ic.items).every(([k, v]) => this.get(k as ItemId, v!))) upgradeInn(s);
    }
  }

  play(stopAt?: string) {
    const s = this.s;
    this.building('furnace'); this.building('sawpit');
    while (true) {
      this.housekeeping();
      if (this.upgrades) this.invest();
      const q = currentQuest(s);
      if (!q || q.name === stopAt) break;
      if (this.times[`start ${q.name}`] === undefined) this.times[`start ${q.name}`] = +this.h.toFixed(1);
      const st = q.steps.find((x) => !stepDone(s, x))!;
      if (!this.act(st)) this.idle(1800); // blocked for now: do something useful and look again
      this.checkStall();
      for (const qq of QUESTS) if (s.trials.includes(qq.metal) && this.times[qq.name] === undefined) this.times[qq.name] = +this.h.toFixed(1);
    }
  }
}

it.skipIf(!RUN)('the bot plays the whole game', () => {
  const bot = new Bot(Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SEED ?? 11));
  let err: unknown = null;
  try { bot.play(); } catch (e) { err = e; }
  const s = bot.s;
  console.log(`\nFull-game bot, seed ${s.seed}, ${bot.h.toFixed(1)} h\nQuests: ${JSON.stringify(bot.times)}\nLevels: ${Object.keys(s.xp).map((k) => `${k} ${level(s, k as SkillId)}`).join(', ')} · combat ${combatLevel(s)}\nCrew ${s.hirelings.length}, crowns ${Math.round(s.crowns)}, projects ${s.projects.join(', ')}\n${err ? `STOPPED: ${(err as Error).message}` : 'Finished.'}`);
  if (err && !(err instanceof Stuck)) throw err;
  expect(err).toBeNull();
}, 60 * 60 * 1000);

// Debugging one spot: FULLGAME_DEBUG=<quest name> plays to that quest, then watches 4 hours of gathering its ore.
const DEBUG = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FULLGAME_DEBUG;
it.skipIf(!DEBUG)('debug: gathering at the stuck quest', () => {
  const bot = new Bot(11);
  bot.play(DEBUG);
  const s = bot.s;
  const n = NODES.find((x) => x.item === 'mithrilOre')!;
  console.log(`ready: ${bot.ready(n)} at ${bot.h.toFixed(1)} h`);
  const r = RECIPES.find((x) => (x.outputs as Record<string, number>).mithrilBar)!;
  console.log(`recipe ${r.id}: lock ${recipeLock(s, r)}, inputs ${JSON.stringify(inputsOf(s, r))}, outputs ${JSON.stringify(r.outputs)}, smithing ${level(s, 'smithing')}`);
  const n0 = bot.notes.length;
  const ok = bot.get('mithrilBar', 30);
  console.log(`get mithrilBar 30: ${ok}, have ${have(s, 'mithrilBar')}, at ${bot.h.toFixed(1)} h, crew ${s.hirelings.length}; notes: ${bot.notes.slice(n0).join(' | ')}`);
  console.log(`stock: ${['mithrilOre', 'coal', 'charcoal', 'cobaltOre'].map((k) => `${k} ${have(s, k as ItemId).toFixed(0)}/${itemCap(s, k as ItemId)}`).join(', ')}`);
  console.log(`At ${bot.h.toFixed(1)} h: node ${n.id}, lock ${nodeLock(s, n)}, have ${have(s, n.item)}, cap ${itemCap(s, n.item)}, pickaxe ${s.tools.pickaxe.tier}, pack ${s.packId}, carts ${s.carts}, outposts ${Object.keys(s.outposts)}`);
  setJob(s, { kind: 'gather', node: n.id, phase: 'out', t: 0 });
  for (let i = 0; i < 16; i++) {
    for (let k = 0; k < 30; k++) advance(s, 30);
    const j = s.job as { phase?: string; t?: number; dropping?: boolean } | null;
    console.log(`+${(i + 1) * 15} min: job ${s.job?.kind}/${j?.phase} t=${j?.t?.toFixed(0)} dropping=${j?.dropping} pack ${JSON.stringify(s.pack)} have ${have(s, n.item).toFixed(0)} | ${s.log[0]?.msg}`);
  }
}, 30 * 60 * 1000);

// Capacity (2026-12-06): plays to the Mithril quest and reports where Storehouse limits get in the way.
//   CAPACITY=1 SEED=11 npx vitest run tests/fullgame-bot.test.ts -t capacity
const CAP = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CAPACITY;
it.skipIf(!CAP)('capacity: where storage limits bite, by quest', () => {
  const bot = new Bot(Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SEED ?? 11));
  let err: unknown = null;
  try { bot.play('Over the Pass'); } catch (e) { err = e; }
  const s = bot.s;
  const rows = Object.entries(bot.cap).map(([q, c]) => `${q.padEnd(16)} start ${String(bot.times[`start ${q}`] ?? '-').padStart(6)} h · walled ${Math.round((100 * c.walled) / Math.max(1, c.samples))} per 100 checks · top building level ${c.levels} · lost to full stores ${Math.round(c.lostEnd - c.lostStart)} · Storehouse ${c.store}${c.short.length ? ` · short of room: ${c.short.join('; ')}` : ''}`);
  const out = [
    '', `Capacity, seed ${s.seed}, ${bot.h.toFixed(1)} h`, `Quests: ${JSON.stringify(bot.times)}`, ...rows, 'First wall per building:',
    ...Object.entries(bot.firstWall).map(([b, m]) => `  ${b}: ${m}`),
    `Storage buildings: ${JSON.stringify(s.stores ?? {})} · fittings ${(s.fittings ?? []).length} · building levels ${JSON.stringify(s.buildingLevels)}`,
    err ? `STOPPED: ${(err as Error).message.slice(0, 2500)}` : 'Reached the Mithril quest.',
  ];
  console.log(out.join(String.fromCharCode(10)));
}, 60 * 60 * 1000);
