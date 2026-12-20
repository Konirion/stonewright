// What each bonus is worth right now (2026-12-18). Everything is counted in seconds of listed work (itemValueSeconds;
// a crown is 10 s, as on the board). `output` adds up what an hour brings in with the player's own recent mix of jobs;
// a bonus is tried on a copy of the game, and its payback is what it costs over what it adds an hour.
// Left out because it doesn't turn into goods: combat, gem finds, frenzies, and the levels that practice brings.
// Guesses, all in this file: XP counts for half as much as goods (XP_WORTH), things from a store that's nearly full
// for a third of their price (SPARE), what Works make two ages behind you for a third (WORKS_USE), and board slots add a little (the fourth root).
import {
  cookLock, buffEffect, craftDoubleChance, enchantGain, enchantLock, gatherRate, have, hirelingCarryNow, hirelingRateFor, inputsOf, itemCap, level, magicTier, nodeLock,
  purseCap, rawOfTier, recipeLock, ringEffect, ringLock, riteCost, riteLock, riteEffect, stepDuration, craftRing, growthRate, farmPerPick, setRite, wearRing, WORKSHOP_STEP, cartLock, oxcartLock, TRADE_SPEED, tripFor,
} from '../../src/core/engine';
import { BUFFS, DISHES, ENCHANT_ITEMS, HANDCART, ITEMS, NODES, OXCART, RECIPES, RINGS, RITES, buffTier, monumentBonus, type BuffId, type Cost, type EnchantTarget, type ItemId, type NodeDef, type PoolId, type RecipeDef, type RingId } from '../../src/core/data';
import { researchAmount } from '../../src/core/journal';
import { orderHooks } from '../../src/core/hooks';
import { nextLevel } from '../../src/core/levels';
import { SECONDS_PER_CROWN, TAPROOM_PER_LEVEL, boardSlots } from '../../src/core/town';
import { worksOpen, WORKS, worksParts } from '../../src/core/works';
import { OUTPOSTS, campRate, crewWage, harbourPay, lodgePlanks, pickRich, richPicks, richSpots } from '../../src/core/outposts';
import { pavedMult } from '../../src/core/outposts';
import type { GameState, Job } from '../../src/core/state';
import { candidates, worth, type Buy, type Shopper } from '../players';

const XP_WORTH = 0.5, SPARE = 1 / 3, WORKS_USE = 1 / 3;
const entries = (c: Cost): [ItemId, number][] => Object.entries(c) as [ItemId, number][];
const val = (c: Cost): number => entries(c).reduce((a, [k, v]) => a + v * worth(k), 0);

/** How the last day or two went: the share of time on each job, and what came in or was lost an hour. */
export interface Recent { share: Record<string, number>; crowns: number; crownsLost: number; crops: number; lost: Partial<Record<PoolId, number>>; crewRest: number; purse: number; caps: Record<PoolId, number>; /** How long each recipe or dish took when this was measured. */ took: Record<string, number> }
interface Snap { t: number; job: Record<string, number>; crowns: number; crownsLost: number; crops: number; lost: Partial<Record<ItemId, number>>; work: number; rest: number }
const POOLS: PoolId[] = ['ore', 'timber', 'fish', 'farm'];
const RAW: Record<PoolId, ItemId> = { ore: 'stone', timber: 'softwood', fish: 'shrimp', farm: 'flax' };
const snap = (s: GameState): Snap => ({
  t: s.time, job: { ...s.stats.jobS }, crowns: s.stats.crownsEarned, crownsLost: s.stats.crownsLost ?? 0, crops: s.stats.crops ?? 0,
  lost: { ...s.stats.lostByItem }, work: s.stats.crewWorkS ?? 0, rest: s.stats.crewRestS ?? 0,
});
const bestNode = (s: GameState, skill: string): NodeDef | undefined => NODES.filter((n) => n.skill === skill && !nodeLock(s, n)).sort((a, b) => b.level - a.level)[0];

/** The goods an hour brings in, in seconds of listed work: yours, and everyone's. */
export const output = (s: GameState, r: Recent): number => parts(s, r).all;
export function parts(s: GameState, r: Recent): { own: number; all: number } {
  const sh = (k: string) => r.share[k] ?? 0;
  const field = sh('mining') + sh('woodcutting') + sh('fishing') || 1;
  const gather = (skill: string): number => { const n = bestNode(s, skill); return n ? gatherRate(s, n).items * worth(n.item) : 0; };
  // A recipe's work, at its speed, less the raw goods it wastes (journal.ts craftMult). Those are counted at the speed of
  // when this was measured: a faster furnace makes the same bars sooner, it doesn't waste more.
  const craft = (x: RecipeDef | undefined): number => {
    if (!x) return 0;
    const t = stepDuration(s, { kind: 'craft', recipe: x.id, t: 0 }), was = (r.took[x.id] ??= t);
    const out = val(x.outputs), more = (1 + (x.id.startsWith('smelt-') ? researchAmount(s, 'bars') : x.id.startsWith('saw-') ? lodgePlanks(s) : 0)) * (x.skill === 'crafting' ? 1 + craftDoubleChance(s) : 1) - 1;
    return (3600 / t) * (out - val(x.inputs)) + (3600 / was) * (out * more + val(x.inputs) - val(inputsOf(s, x)));
  };
  const dish = DISHES.filter((d) => !cookLock(s, d)).sort((a, b) => b.level - a.level)[0];
  const cooked = dish ? stepDuration(s, { kind: 'cook', dish: dish.id, t: 0 } as Job) : 1;
  const top = (f: (x: RecipeDef) => boolean) => RECIPES.filter((x) => f(x) && !recipeLock(s, x) && !x.id.endsWith('-rough')).sort((a, b) => b.level - a.level)[0];
  const raw = { mining: gather('mining'), woodcutting: gather('woodcutting'), fishing: gather('fishing') };
  const smith = (craft(top((x) => x.id.startsWith('smelt-'))) + craft(top((x) => x.skill === 'smithing' && x.station === 'anvil' && x.group !== 'gear'))) / 2;
  const made = { smithing: smith, construction: craft(top((x) => x.skill === 'construction')), crafting: craft(top((x) => x.skill === 'crafting' && x.group !== 'gear')) };
  const own = (Object.keys(raw) as (keyof typeof raw)[]).reduce((a, k) => a + raw[k] * (sh(k) + (sh('walking') * sh(k)) / field), 0)
    + (Object.keys(made) as (keyof typeof made)[]).reduce((a, k) => a + made[k] * sh(k), 0)
    + 3600 * sh('cooking') * (1 + researchAmount(s, 'burn')) * ((r.took.cook ??= cooked) / cooked);

  // The crew: half of it fetching, half making, at their rate. What they rest for a full store is less with bigger stores.
  const n = bestNode(s, 'mining');
  const carry = n ? (c: number) => { const walk = tripFor(s, n.rung) * pavedMult(s) * (1 - riteEffect(s, 'road')), dig = c * 6; return dig / (dig + walk); } : () => 1;
  const each = ((raw.mining + raw.woodcutting) / 2) * 0.5 * (s.hirelings.length ? s.hirelings.reduce((a, h) => a + carry(hirelingCarryNow(s, h)), 0) / s.hirelings.length : 1) + ((made.smithing + made.construction) / 2) * 0.5;
  const bigger = (p: PoolId) => r.caps[p] / Math.max(1, itemCap(s, RAW[p]) ?? 1); // under 1 once a store has grown
  const rest = r.crewRest * ((bigger('ore') + bigger('timber')) / 2);
  const crew = s.hirelings.filter((h) => !h.unpaid).reduce((a, h) => a + hirelingRateFor(s, h) + (n ? campRate(s, n.rung) / 2 : 0), 0) * (1 + WORKSHOP_STEP * s.workshop.racks) * TRADE_SPEED * each * Math.max(0, 1 - rest);

  const farm = r.crops * 30 * growthRate(s) * farmPerPick(s); // r.crops is per unit of both, see recent()
  const board = SECONDS_PER_CROWN * (r.crowns * (1 + researchAmount(s, 'commissions') + harbourPay(s)) * boardSlots(s) ** 0.25 + 3 * TAPROOM_PER_LEVEL * s.inn - r.crownsLost * (r.purse / purseCap(s)));
  const works = WORKS.filter((w) => s.works?.[w.id]?.on && worksOpen(s, w)).reduce((a, w) => a + worksParts(s, w.id).reduce((b, p) => b + (have(s, p.item) < 0.9 * (itemCap(s, p.item) ?? Infinity) ? p.perHour * worth(p.item) * WORKS_USE : 0), 0), 0);
  // Outposts (outposts.ts): the crew is paid where you gather, less what its building brings in. The commissions it pays
  // more for are in `board`; gems, meals and health aren't counted, and the orders pay plain value whatever you buy.
  const camp = OUTPOSTS.find((o) => o.area === n?.rung && s.outposts[o.area]);
  const wages = camp ? 3 * SECONDS_PER_CROWN * crewWage(s, camp) : 0;
  const lost = POOLS.reduce((a, p) => a + (r.lost[p] ?? 0) * bigger(p), 0);
  const goods = own + crew + farm + board + works - wages - lost;
  const xp = buffEffect(s, 'learning') + ringEffect(s, 'XP in every skill') + riteEffect(s, 'lore') + monumentBonus(s.monuments);
  return { own, all: goods + own * XP_WORTH * xp };
}

export interface Line { kind: string; label: string; payback: number; gain: number; hours: number }
/** One bonus, weighed: `payback` in hours (Infinity when it adds nothing that's counted), `gain` as a share of output. */
interface Weighed extends Line { buy: Buy }

export class Appraiser {
  private from: Snap;
  private recent_: Recent | null = null;
  private at = -Infinity;
  private list: Weighed[] = [];
  /** A bonus is bought when it pays back within this share of the hours played so far (and never less than 6 h). */
  constructor(private s: GameState, public limit: number) { this.from = snap(s); }

  within = (): number => Math.max(6, (this.limit * this.s.time) / 3600);

  recent(): Recent {
    const s = this.s, now = snap(s), was = this.from, h = (now.t - was.t) / 3600;
    if (this.recent_ && h < 24) return this.recent_;
    const span = Math.max(1, h), total = Object.keys(now.job).reduce((a, k) => a + now.job[k] - (was.job[k] ?? 0), 0) || 1;
    const lost: Recent['lost'] = {};
    for (const [k, v] of entries(now.lost as Cost)) { const p = ITEMS[k].pool; if (p) lost[p] = (lost[p] ?? 0) + ((v - (was.lost[k] ?? 0)) * worth(k)) / span; }
    const busy = now.work - was.work, rest = now.rest - was.rest;
    this.recent_ = {
      share: Object.fromEntries(Object.keys(now.job).map((k) => [k, (now.job[k] - (was.job[k] ?? 0)) / total])),
      crowns: (now.crowns - was.crowns) / span / (1 + researchAmount(s, 'commissions') + harbourPay(s)) / boardSlots(s) ** 0.25, crownsLost: (now.crownsLost - was.crownsLost) / span,
      crops: (now.crops - was.crops) / span / growthRate(s) / farmPerPick(s), lost, crewRest: busy + rest > 0 ? rest / (busy + rest) : 0, purse: purseCap(s), took: {},
      caps: Object.fromEntries(POOLS.map((p) => [p, itemCap(s, RAW[p]) ?? 1])) as Record<PoolId, number>,
    };
    this.from = now;
    return this.recent_;
  }

  /** A price in seconds of work. What's lying in a store that's nearly full costs little: it would be lost anyway. */
  price(crowns: number, items: Cost): number {
    const s = this.s;
    return crowns * SECONDS_PER_CROWN + entries(items).reduce((a, [k, v]) => a + v * worth(k) * (ITEMS[k].pool && have(s, k) > 0.8 * (itemCap(s, k) ?? Infinity) ? SPARE : 1), 0);
  }
  /** What a change adds an hour, tried on a copy. */
  adds(change: (c: GameState) => void): number {
    const r = this.recent(), c = structuredClone(this.s);
    const before = output(c, r);
    change(c);
    c.xp = structuredClone(this.s.xp); // the building work's own XP isn't the bonus
    return output(c, r) - before;
  }

  /** Every bonus that could be had now, the quickest to pay back first. Worked out again every few hours. */
  weigh(fresh = false): Weighed[] {
    const s = this.s;
    if (!fresh && s.time - this.at < 4 * 3600) return this.list;
    this.at = s.time;
    const r = this.recent(), base = output(s, r);
    const open = all(s).filter((b) => b.lock === null || /^(Not enough|Needs a bigger)/.test(b.lock));
    return (this.list = open.map((b) => {
      const gain = this.adds((c) => {
        for (const [k, v] of entries(b.items)) c.bank[k] = have(c, k) + v + 1e7; // plenty, as a Make may be holding some
        c.crowns += b.crowns + 1;
        const mine = all(c).find((x) => x.label === b.label);
        const bank = { ...this.s.bank };
        mine?.buy();
        c.bank = bank; c.crowns = this.s.crowns;
      });
      const hours = this.price(b.crowns, b.items);
      return { kind: b.kind, label: b.label, gain: gain / base, hours: hours / 3600, payback: gain > 1e-6 * base ? hours / gain : Infinity, buy: b };
    }).sort((a, b) => a.payback - b.payback));
  }

  // ---------- Rites, potions, enchanting: paid for as they run ----------

  /** The rite that brings in most over its price, or null when none does. Crowns still being saved for something cost half as much again. */
  rite(saving: boolean): (typeof RITES)[number]['id'] | null {
    const s = this.s, cost = 3 * riteCost(s) * SECONDS_PER_CROWN * (saving ? 1.5 : 1);
    const best = this.rites().filter((x) => x.adds > cost).sort((a, b) => b.adds - a.adds)[0];
    return best && s.crowns >= riteCost(s) ? best.id : null;
  }
  /** `every`: the ones out of reach too, for the report (they're counted at the Magic level you have). */
  rites(every = false): { id: (typeof RITES)[number]['id']; adds: number; cost: number }[] {
    const s = this.s;
    const none = this.adds((c) => { setRite(c, null); });
    return RITES.filter((x) => every || !riteLock(s, x.id)).map((x) => ({ id: x.id, cost: 3 * riteCost(s) * SECONDS_PER_CROWN, adds: this.adds((c) => { c.rite = x.id; c.riteOk = true; c.riteDays = 5; }) - none }));
  }
  /** Best ring of those made, for the work in hand. */
  ring(): RingId | null {
    const s = this.s, own = (Object.keys(s.rings) as RingId[]).filter((x) => s.rings[x]);
    return own.map((id) => ({ id, a: this.adds((c) => wearRing(c, id)) })).sort((a, b) => b.a - a.a)[0]?.id ?? null;
  }
  /** An hour of each potion: what it adds, over what brewing it costs in herbs and in your own time. */
  potions(): { recipe: RecipeDef; buff: BuffId; net: number; ratio: number; cost: number }[] {
    const s = this.s, mine = parts(s, this.recent()).own;
    return RECIPES.filter((x) => x.potion && x.brewTier && (!recipeLock(s, x) || !s.buildings.still) && level(s, 'herblore') >= x.level).map((x) => {
      const buff = x.potion!, t = x.strength!;
      const on = (yes: boolean) => this.adds((c) => { c.potions = { ...c.potions, [buff]: [0, 0, 0, 0].map((_, i) => (yes && i === t ? 99 : 0)) }; c.bank.doses = 0; c.buffs[buff] = yes ? 0 : undefined; if (!yes) delete c.buffs[buff]; });
      const adds = on(true) - on(false);
      const perDose = (0.5 + 0.01 * level(s, 'herblore')) * 1.2 ** (x.brewTier! - 1) * (x.brewMult ?? 1) * (1 + researchAmount(s, 'doses'));
      const brews = DOSES_AN_HOUR(t) / perDose;
      const cost = brews * (this.price(0, x.inputs) + (stepDuration(s, { kind: 'craft', recipe: x.id, t: 0 }) * mine) / 3600);
      return { recipe: x, buff, net: adds - cost, ratio: adds / cost, cost };
    }).sort((a, b) => b.net - a.net);
  }
  /** An hour's enchanting on each target from one store: how long the points take to pay for the goods and your time. */
  enchants(pool: PoolId, tier: number): { target: EnchantTarget; payback: number }[] {
    const s = this.s, mine = parts(s, this.recent()).own, n = 10;
    const raw = rawOfTier(s, pool, tier).sort((a, b) => b.have - a.have)[0];
    if (!raw) return [];
    const cost = this.price(0, { [raw.item]: n * ENCHANT_ITEMS }) + (n * stepDuration(s, { kind: 'enchant', target: 'tool:pickaxe', pool, tier, t: 0 }) * mine) / 3600;
    return (['tool:pickaxe', 'tool:axe', 'tackle', 'pack', 'tool:hoe', ...(s.ringOn ? [`ring:${s.ringOn}`] : [])] as EnchantTarget[])
      .filter((t) => !enchantLock(s, t, pool, tier))
      .map((target) => ({ target, payback: cost / Math.max(1e-9, this.adds((c) => { c.enchant[target] = (c.enchant[target] ?? 0) + n * enchantGain(s, tier, false); })) }))
      .sort((a, b) => a.payback - b.payback);
  }
  topTier = (): number => magicTier(this.s);

  /** For the report: the state of every kind of bonus, the best of each. */
  report(): Line[] {
    const s = this.s, base = output(s, this.recent());
    const out: Line[] = this.weigh(true).map(({ buy: _, ...x }) => x);
    for (const x of this.rites(true)) out.push({ kind: 'rite', label: x.id, gain: x.adds / base, hours: x.cost / 3600, payback: x.cost / x.adds });
    for (const b of BUFFS) { const p = this.potions().find((x) => x.buff === b.id); if (p && Number.isFinite(p.ratio)) out.push({ kind: 'potion', label: b.id, gain: (p.net / base), hours: p.cost / 3600, payback: 1 / p.ratio }); }
    return out;
  }
}
const DOSES_AN_HOUR = (t: number): number => buffTier(t).perHour;

/** The age's own ore first (the one spot that's slow and needed in bulk), then whatever else is there. */
function pickSpots(s: GameState, area: number): void {
  while (richPicks(s, area)) {
    const best = richSpots(s, area).sort((a, b) => Number(/(titanium|cobalt|mithril|adamantine|orichalcum|seam)Ore/.test(b.id)) - Number(/(titanium|cobalt|mithril|adamantine|orichalcum|seam)Ore/.test(a.id)) || b.level - a.level)[0];
    if (!best || pickRich(s, area, best.id)) return;
  }
}
/** Everything shop() can buy, and the bonuses it never looked at. */
function all(s: GameState): Buy[] {
  const out = candidates(s);
  const lvl = (kind: string, act: string) => { const n = nextLevel(s, act); if (n) out.push({ kind, label: `${act} ${n.n}`, crowns: n.crowns, items: n.items, lock: n.lock, buy: () => { const why = orderHooks.act(s, act); if (!why && act.startsWith('outpostup:')) pickSpots(s, Number(act.slice(10))); return why; }, long: true }); };
  if (s.tools.hoe.tier) lvl('tool +n', 'upg:hoe');
  if (s.fishTools.length) lvl('tackle', 'tackle');
  lvl('pack straps', 'strap');
  if (s.buildings.plot) lvl('fertilised beds', 'fertile');
  if (s.buildings.bench) for (const r of RINGS) {
    if (r.id === 'warrior') continue; // combat isn't counted
    if (s.rings[r.id]) lvl('ring +n', `ringup:${r.id}`);
    else out.push({ kind: 'ring', label: r.name, crowns: 0, items: r.cost, lock: ringLock(s, r.id), buy: () => { const w = craftRing(s, r.id); if (!w) wearRing(s, r.id); return w; }, long: true });
  }
  for (const a of Object.keys(s.outposts)) lvl('outpost level', `outpostup:${a}`);
  if (s.carts <= s.hirelings.length) out.push({ kind: 'cart', label: `Handcart ${s.carts + 1}`, crowns: 0, items: HANDCART.cost, lock: cartLock(s), buy: () => orderHooks.act(s, 'cart'), long: true });
  if (s.oxcarts <= s.hirelings.length) out.push({ kind: 'cart', label: `Ox cart ${s.oxcarts + 1}`, crowns: 0, items: OXCART.cost, lock: oxcartLock(s), buy: () => orderHooks.act(s, 'oxcart'), long: true });
  return SKIP.size ? out.filter((b) => !SKIP.has(b.kind)) : out;
}
/** SKIP=cart,works npm run sim: the same games without those kinds of bonus, to check what they're really worth. */
const SKIP = new Set(((globalThis as unknown as { process: { env: Record<string, string> } }).process.env.SKIP ?? '').split(',').filter(Boolean));

/** Shopping by payback: whatever pays back in time, the quickest first, and the best one out of reach as the thing to make for. */
export function shopByWorth(s: GameState, a: Appraiser, me: Shopper, stockUp: (item: ItemId, n: number) => void, fixes: number): void {
  const spare = (b: Buy) => entries(b.items).every(([k, v]) => !me.hold?.[k] || have(s, k) - v >= me.hold[k]!);
  const afford = (b: Buy) => entries(b.items).every(([k, v]) => have(s, k) >= v) && (b.crowns === 0 || s.crowns - b.crowns >= (me.keep ?? 0));
  let left = fixes;
  for (const x of a.weigh()) {
    if (x.payback > a.within() || left <= 0) break;
    const now = all(s).find((b) => b.label === x.label);
    if (!now || (now.lock !== null && !/^(Not enough|Needs a bigger)/.test(now.lock))) continue;
    if (afford(now) && spare(now)) {
      if (now.buy() === null) { me.bought[now.kind] = (me.bought[now.kind] ?? 0) + 1; left--; }
    } else {
      const short = entries(now.items).find(([k, v]) => have(s, k) < v);
      if (short && left === fixes) { stockUp(short[0], short[1]); left--; } // one thing to make for at a look
    }
  }
}
