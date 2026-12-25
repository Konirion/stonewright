import { findNode, findRecipe } from './lookup';
import type { PerkId } from './perks';
import { refundFunding } from './funding';
import { STARTING_DISCOVERIES, migrateDiscoveries } from './explore';
import { TOOL_MAX_PLUS, TOOL_PER_METAL, TOOL_STEP, levelFromXp, toLateCurve } from './formulas';
import { type StorePlank, BUFFS, BUFF_TIERS, RiteId, SpellId, BuffId, BuildingId, EnchantTarget, MetalDef, ChainId, FishToolId, ItemId, RingId, WorkshopTrack, NODES, PoolId, ProjectId,  SKILLS, SkillId, ToolSlot, WORKBENCH_SKILLS, WorkbenchSkill } from './data';
import type { ChallengeId } from './challenges';
import { newStar, type Star } from './star';
import { legacyRunXp } from './legacy';
import { migrateOutposts, refundRoads, type OutpostOrder } from './outposts';

export type Job =
  /** Gathering: walk out (half the round trip), gather until the pack is full, walk back and deposit. */
  | { kind: 'gather'; node: string; phase: 'out' | 'gather' | 'back'; t: number; then?: Job | null; /** This leg found a shortcut (half time); undefined until rolled. */ short?: boolean; /** Fishing: the fish were biting on the last catch. */ biting?: boolean; /** Fishing: catches left in a frenzy. */ frenzy?: number; /** Hirelings: waiting at home because the Storehouse is full of this item. */ resting?: boolean; /** You: your pack is full and there's no room at home for it, so you drop as you go until there is. */ dropping?: boolean }
  /** A repeatable action at a station (smelt, forge, saw, charcoal). */
  | { kind: 'craft'; recipe: string; t: number;
      /** You: "Smelt n, then forge" (2026-12-14). Stop once you have this many, then start `then`. */ until?: { item: ItemId; qty: number }; then?: Job | null }
  /** Hirelings only: sell goods from your sell list at a market stall. */
  | { kind: 'trade'; t: number }
  /** Tend the farm: harvest ready beds, then replant empty ones. */
  | { kind: 'farm'; t: number; bed?: number; task?: 'plant' | 'harvest'; /** For a Make: only the plots it needs (makecrops.ts). */ make?: boolean; /** A hireling waiting for a crop. */ resting?: boolean;
      /** You: the job to go back to once nothing is left to sow or pick (2026-12-25), as after a Make. */ then?: Job | null }
  /** Enchant one target, spending 20 raw items of one tier from one pool each action. */
  | { kind: 'enchant'; target: EnchantTarget; pool: PoolId; tier: number; t: number; /** Set a lurker scale into each enchant (+50%). */ scale?: boolean; /** Set a moonpearl into each enchant (it counts as five). Pearls go before scales. */ pearl?: boolean }
  /** Cook one dish over and over at the Kitchen. */
  /** `fuelling`: putting fuel on the fire, one piece at a time, before the next cook (2026-12-14). */
  | { kind: 'cook'; dish: ItemId; t: number; fuelling?: boolean }
  /** You only: working materials into a disc of the Masterwork (star.ts). `part`: the one in hand; `wait`: short, and waiting on the crew. */
  /** Your work on a stage of an age project (staged.ts). `keep`: make what the next stage needs too. */
  | { kind: 'raise'; project: ProjectId; t: number; then?: Job | null; keep?: boolean }
  | { kind: 'star'; disc: number; t: number; part?: number; wait?: boolean }
  /** Hirelings only: keep a production chain going (the Kitchen hand, or making an item from scratch). */
  | { kind: 'chain'; chain: ChainId; item?: ItemId; t: number }
  /** Hirelings only: a herbalist out looking for one drop (or some berries) a potion needs (2026-12-14). */
  | { kind: 'scavenge'; item: ItemId; area: number; t: number }
  /** An acolyte at the Sanctum (hirelings only). */
  | { kind: 'tend'; t: number }
  /** Exploring an area: each stretch may turn up the next thing there (explore.ts). */
  | { kind: 'explore'; area: number; t: number; /** Parts of this stretch done (2026-12-04): a stretch runs in 1-minute parts, like heats. */ part?: number;
      /** Walking out and home (2026-12-04), like a fight. Missing (old saves) means exploring. */ phase?: 'out' | 'explore' | 'back'; then?: Job | null }
  /** Combat: walk out with food, fight until it runs out or the pack is full, walk home and deposit. */
  | { kind: 'fight'; area: number; phase: 'out' | 'fight' | 'back' | 'rest'; t: number; foe?: number; wait?: number; eating?: boolean;
      packed?: boolean; ko?: boolean; then?: Job | null; /** The area's boss is the one in front of you. */ boss?: boolean };

/** A farm bed: its chosen crop, when it was planted (game seconds) and how many items are left to harvest. */
export interface Bed { crop: ItemId; plantedAt: number | null; left: number; /** Crops per pick from what went into this plot (spring, bonemeal, good soil, a fairy ring, warm rain), 1 if none. */ per?: number; /** The part of a crop this plot still owes (harvests give whole crops). */ frac?: number; /** The crop to sow next, picked while this one grows. */ next?: ItemId; /** A hireling's plot: only they tend it, and they pick its crop. */ owner?: number;
  /** Borrowed by a Make for a crop it's short of (makecrops.ts): which Make, the crop, and the crop to go back to. `done`: it only needs sowing again. */
  lent?: { key: string; crop: ItemId; back: ItemId; done?: boolean } }

/** A run log entry (runlog.ts): seconds into the run, of which offline, total level, and what happened. */
export interface RunEntry { label: string; t: number; off: number; lv: number }

export interface Commission { id: number; item: ItemId; qty: number; reward: number; /** Market hall rush order: 1.5× reward, gone at evening. */ rush?: boolean; /** The posting (refresh index) that takes it down. Missing on old saves: gone at the next posting. */ until?: number;
  /** A special order (2026-12-01): a big order of one good, up for 7 days at 1.5× value. */
  special?: boolean;
  /**
   * A bounty (2026-12-01): beat `kills` of an area's enemy (or its boss once) before it comes down. Nothing is handed
   * over: `item` and `qty` are the materials it pays on top of the crowns.
   */
  bounty?: { area: number; kills: number; start: number; boss?: boolean } }

export interface Hireling {
  /** Seconds in a row resting beside a full store, for the early nudge (nudges.ts; 2026-12-03). */
  restS?: number;
  /** Experience, in hours of work: each hour counts a little more on harder jobs (engine.ts hirelingXpMult). Their level comes from this. */
  workHours?: number;
  /** Stayed on through a retirement (A loyal hand): no wage until the smithy is built. */
  kept?: boolean;
  /** Skill XP their work has given you (2026-12-15; engine.ts workXp). */
  taught?: Partial<Record<SkillId, number>>;
  /** Hours of work by kind (mining, smithing, trading...), for their title. */
  jobHours?: Record<string, number>;
  /** The tier an unpaid wage is owed at (until 2026-12-14, the best job tier of the day). */
  dayTier?: number;
  id: number; name: string; story: string;
  job: Job | null; pack: Partial<Record<ItemId, number>>;
  /** True when today's wage couldn't be paid; they wait until it is. */
  unpaid: boolean;
  /** Trader duty: unspent selling budget, in seconds of work value. */
  tradeCredit?: number;
  /** Rate bonus from today's meal (0 if they ate at the Inn). */
  fedBonus?: number;
  /** Days left on the current meal before they eat again. */
  fedDays?: number;
  /** Their previous meal, for the variety bonus. */
  lastMeal?: ItemId;
  /** On a chain: the stock target you set (bars or planks); defaults per chain. */
  chainTarget?: number;
  /** In a trade (trades.ts): the item they're stocking now. */
  aim?: ItemId;
  /** In a trade: how many of `aim` they're making up to for an order on the Board (trades.ts orderStep). */
  order?: number;
  /** In a trade: when this turn on `aim` began (game seconds), and the short items that have had a turn this round. */
  turn?: { from: number; had: ItemId[] };
  /** The trade whose perk they've built up, and the hours of work in it (perks.ts). */
  perk?: { t: PerkId; h: number };
  /** Seconds worked today, and those seconds weighted by each job's tier: wages are billed at the day's average (2026-12-14). */
  dayS?: number; dayPay?: number;
  /** On a chain: the step they're doing now, and the stock it stops at. */
  step?: Job | null;
  /** A Make you handed them (2026-12-14, engine.ts startCrewGoal): made before their own job, which waits. */
  make?: GameState['order'];
  stepGoal?: { item: ItemId; qty: number } | null;
  /** A herbalist: the potion they're topping up, marked Keep stocked (trades.ts potionStep). */
  potion?: BuffId;
}

/** What the crew keeps of an item: an amount (or a full store) and a priority (1 high, 0 medium, -1 low). Unset: the default. */
export interface StockPick { keep?: number | 'full'; pri?: 1 | 0 | -1 }

export interface Applicant { name: string; story: string; slot: number; /** You've been told you can afford to hire them. */ told?: boolean }

export type TraderStat = 'turns' | 'orderCrowns' | 'outposts' | 'outpostCrowns' | 'loads' | 'goods' | 'missKind' | 'missSpecial' | 'missHeld' | 'missPurse' | 'missLate';
export interface Stats {
  commissions: number; crownsEarned: number; planks: number; trips: number; traderCrowns?: number; traderOrders?: number; /** Crowns past the purse (2026-12-06). */ crownsLost?: number;
  crops: number; fish: number; dishes: number;
  /** Dishes eaten by hirelings, and the crowns that saved on wages. */
  meals?: number; mealSavings?: number;
  /** Combat: kills, dishes eaten and knockouts. */
  kills?: number; eaten?: number; knockouts?: number; bossesMet?: number;
  /** Fishing frenzies started. */
  frenzies?: number;
  /** Raw items lost to full storehouses, by pool. */
  lostByPool?: Partial<Record<PoolId, number>>;
  /** The same, by item, for the away summary's "Didn't fit" line. */
  lostByItem?: Partial<Record<ItemId, number>>;
  shortcuts?: number;
  /** Seconds of this run simulated as offline catch-up (the run log). */
  offlineS?: number;
  /** Anonymous stats' daily snapshot: seconds of your own job by skill or kind ('mining', 'explore', 'idle'). */
  jobS?: Record<string, number>;
  /** The part of jobS that was time away (offline catch-up), so idle overnight isn't read as idle play (2026-12-03). */
  jobAwayS?: Record<string, number>;
  /** Times you came back after the offline limit, and the seconds beyond it that didn't count. */
  capHits?: number; capLostS?: number;
  /** Crew seconds (all hirelings added up): working, resting because the Storehouse is full, unpaid, and with no job. */
  crewWorkS?: number; crewRestS?: number; crewUnpaidS?: number; crewIdleS?: number;
  /** The same by job (2026-12-16; engine.ts crewJobKey): seconds working and resting, and goods that didn't fit. Unlike crewWorkS, a trade with nothing to do counts as resting. */
  crewJobs?: Record<string, { work: number; rest: number; lost: number }>;
  /** Commissions that came down without being delivered, and how many of those came down during time away. */
  missed?: number; missedAway?: number;
  /** Of the missed orders, the ones you held enough to fill when they came down (2026-12-04), and those while away. */
  missedHad?: number; missedHadAway?: number;
  /**
   * How traders do (2026-12-20, town.ts traderStat). turns: mornings and evenings each worked. orderCrowns, outposts,
   * outpostCrowns: what orders paid (traderOrders counts the Board's). loads, goods: sold from full stores (traderCrowns
   * is what they paid). Orders you held the goods for that came down while you were away with a trader at work, by why:
   * missKind (not ticked), missSpecial, missHeld (kept for something), missPurse (full), missLate (the goods came too late).
   */
  trader?: Partial<Record<TraderStat, number>>;
}

export interface LogEntry { at: number; msg: string; count?: number; /** A one-time in-world hint, styled apart from plain events. */ hint?: boolean }

/** A milestone waiting to be sent to the stats server: its key, the run, hours in (and away), total level. */
export interface StatEvent { k: string; run: number; t: number; off: number; lv: number; /** Backfilled: reached before stats or the run log, time unknown. */ bf?: 1 }

export interface GameState {
  version: 1;
  xp: Record<SkillId, number>;
  bank: Partial<Record<ItemId, number>>;
  pack: Partial<Record<ItemId, number>>;
  packId: string;
  tools: Record<ToolSlot, { tier: number; plus: number }>;
  buildings: Partial<Record<BuildingId, boolean>>;
  beds: Bed[];
  fishTools: FishToolId[];
  /** Tackle level (Tools): every fishing tool's upgrade, two levels per metal. */
  tackle: number;
  /** Fertilised beds level (data.ts fertileCost; 2026-12-03). */
  fertile?: number;
  /** Irrigation level (data.ts irrigationCost; 2026-12-15). */
  irrigation?: number;
  /** The farm's clock: like `time`, but it keeps running past the offline limit, so crops grow while you're away. */
  farmTime: number;
  /** Rings you've made (with their +n) and the one you wear. */
  rings: Partial<Record<RingId, { plus: number }>>;
  ringOn: RingId | null;
  workshop: Record<WorkshopTrack, number>;
  /** 2 since 2026-12-06, when the Workshop went from 40 levels of +0.5% to 20 of +1%. */
  workshopV?: number;
  /** Tool levels (2026-12-10): set once old +n tools have been turned into levels. */
  toolsV?: number;
  /** 1 since 2026-12-06 (craft efficiency): older saves are given the efficiency books their levels already reach. */
  effV?: number;
  /** 1 since 2026-12-06: the one-time conversion of older saves to that day's changes (convertSave in state.ts). */
  convV?: number;
  /** Fittings built (docs/PLAN_BUILDINGS.md, 2026-12-06): "furnace:iron" and so on, +3% each to that building's work. */
  fittings?: string[];
  /** The planks Storehouse levels are paid in (2026-12-16; data.ts STORE_PLANKS). Softwood when not set. */
  storePlank?: StorePlank;
  /** Storage buildings (2026-12-06): Ore yard, Log shed, Smokehouse, Granary, Warehouse (levels) and the Cart shed (1 when built). */
  stores?: Partial<Record<string, number>>;
  /** Works (2026-12-06): automation for resources two ages behind. Built ones only: level (0 to 10), on/off, what it makes, progress. */
  /** `ts` is each product's progress: since 2026-12-14 a Works shares its time between everything it can make (`pick` and `t` are from before). */
  works?: Partial<Record<string, { level: number; on: boolean; ts?: Record<string, number>; pick?: string; t?: number }>>;
  /** What the crew's trades keep stocked, where you've changed it (trades.ts). */
  stock?: Partial<Record<ItemId, StockPick>>;
  /** Potions switched on. */
  buffs: Partial<Record<BuffId, number>>;
  /** Potions brewed with a second ingredient (2026-12-14): doses of each, by strength I to IV. Plain doses are in the bank. */
  potions?: Partial<Record<BuffId, number[]>>;
  /** Potions a herbalist keeps stocked. */
  keepPotions?: BuffId[];
  /** The rite held at the Sanctum, and whether this morning's crowns were paid. */
  /**
   * Make what's missing (2026-12-14): for a board order (`id`) or a build (`act`, the build's action, goals.ts): what it
   * needs, a name for the log, the job to go back to, and the current step's goal.
   */
  order?: { id?: number; act?: string; label: string; need: Partial<Record<ItemId, number>>; prev: Job | null; goal: { item: ItemId; qty: number } | null; stuck?: boolean;
    /** When it was started (game seconds): the earlier of two Makes has first call on what both need. */ at?: number;
    /** A build raised several levels (2026-12-16; levels.ts): the level to stop at. `need` and `label` are the next one's. */ to?: number;
    /** Waiting for this crop to ripen (2026-12-16): whoever is making it does their own job meanwhile. `look`: when to check again. */ wait?: ItemId; look?: number;
    /** The most plots to grow its crops on at once, picked when it was assigned. */ plots?: number };
  /** Age projects under way: stages finished, and seconds worked on the one that's paid for (staged.ts). */
  raising?: Partial<Record<ProjectId, { stage: number; t?: number }>>;
  /** Spells you keep on (spells.ts), the mana they cast from, the day each daily one was last cast, and casts so far. */
  spells?: SpellId[];
  mana?: number;
  spellDay?: Partial<Record<SpellId, number>>;
  spellCasts?: Partial<Record<SpellId, number>>;
  /** Seconds left today of free smelting fuel (Banked Fire) and of double crew speed (Second Wind); gems cut towards Clean Cut. */
  bankedLeft?: number;
  windLeft?: number;
  gemsCut?: number;
  rite?: RiteId;
  riteOk?: boolean;
  /** Mornings in a row you've paid for this rite: it grows a little with each. */
  riteDays?: number;
  /** Agility XP (the attribute, from trips you walk). */
  agility: number;
  /** Handcarts built. */
  carts: number;
  /** Who has each cart: 'you' or a hireling id. New carts go to you first, then hirelings in order; you can move them. */
  cartHolders: ('you' | number)[];
  /** Ox carts built, and who has each (you first, then hirelings in order). They're used instead of a Handcart. */
  oxcarts: number;
  oxHolders: ('you' | number)[];
  /** Enchantment points per target (Magic). */
  enchant: Partial<Record<EnchantTarget, number>>;
  /** Mining actions since the last sapphire (pity counter). */
  sapphirePity: number;
  /** The end-of-version note has been shown. */
  /** The ending banner you dismissed ('lastSeam') (true meant Titanium in older saves). */
  seenEnd: boolean | string;
  /** Counts cooking attempts, so burn rolls are reproducible. */
  cookRolls: number;
  storehouse: Record<PoolId, number>;
  /** Old saves only: the per-skill workbenches, converted to building levels on load (2026-12-02). */
  workbench: Record<WorkbenchSkill, number>;
  /** Building levels (data.ts BUILDING_WORK), keyed by levelKey. */
  buildingLevels?: Partial<Record<BuildingId, number>>;
  /** Metals whose age project you've built, opening the next age (kept as "trials" so saves load). */
  trials: string[];
  /** In-game seconds played, including offline catch-up. Drives the calendar. */
  time: number;
  /** The run log (runlog.ts): `time` when this run began (the calendar keeps turning through retirement), and its milestones. */
  runStart?: number;
  /** A challenge run (challenges.ts): its rule is in force this run until its project is built or you give up. */
  challenge?: ChallengeId;
  runLog?: RunEntry[];
  crowns: number;
  /** Sellable items you've made at least once; commissions only ask for these. */
  made: ItemId[];
  board: { unlocked: boolean; list: Commission[]; refreshIdx: number; nextId: number };
  inn: number;
  /** Training yard level (data.ts yardCost; 2026-12-03). */
  yardLevel?: number;
  /** Town monuments built (data.ts monumentCost; 2026-12-15). */
  monuments?: number;
  seed: number;
  leadership: number;
  hirelings: Hireling[];
  applicant: Applicant | null;
  /** One-time hints already given ("defence"). */
  tips: string[];
  /** Refresh index before which no new applicant comes (after turning one away). */
  applicantWait: number;
  nextHirelingId: number;
  achievements: string[];
  stats: Stats;
  /** Town projects built. */
  projects: ProjectId[];
  /** Metals whose full gear set is displayed in the trophy hall. */
  trophies: string[];
  /** Items a trader may sell. */
  /** The old market stall's sell list (gone 2026-12-03); old saves may still have it. */
  sellList?: ItemId[];
  /** The last in-game day whose wages were settled. */
  wageDay: number;
  /** The last morning's crowns in and out, before commissions (the Board's ledger, 2026-12-03). */
  ledger?: { taproom: number; traderOrders?: number; overflow?: number; other: number; wages: number; crews: number; rites?: number };
  /** Which order categories traders fill while you're away (2026-12-03). Unset: gear and jewellery. */
  tradeFill?: import('./town').TradeCat[];
  /** The crew makes goods for orders (the Order Book research, 2026-12-14). Unset: off. */
  makeOrders?: boolean;
  /** Trading since this morning: crowns from orders and from full stores, and what was sold. */
  tradeToday?: { orders: number; overflow: number; sold: Partial<Record<ItemId, number>> };
  job: Job | null;
  log: LogEntry[];
  lastTick: number;
  lostToCap: number;
  /** Where overflow goes once the Sanctum is built (null: it's lost). */
  altar: EnchantTarget | null;
  /** Raw items the altar has drawn in. */
  altarItems: number;
  /** Altar upgrade level (0 to 5). */
  altarLevel: number;
  /** Strength attribute XP (10% of gathering XP, plus combat). */
  strength: number;
  /** Current hit points. */
  hp: number;
  /** Worn combat gear: the metal in each slot. */
  equip: Partial<Record<'Weapon' | 'Body' | 'Shield' | 'Helm', MetalDef['id']>>;
  /** Combat style: which skill the damage you deal trains. */
  style: 'accurate' | 'aggressive' | 'defensive' | 'controlled';
  /** Kills in areas 3+ since the last sapphire. */
  combatGemPity: number;
  /** Kills since each area's last signature drop. */
  dropPity: Record<number, number>;
  /** Leather straps on your pack (0 to 5). */
  straps: number;
  /** Use bonemeal when planting (on by default). */
  useBonemeal: boolean;
  /** Items found for the first time (their uses show up from then on). */
  found: ItemId[];
  /** Areas whose boss you've beaten, with how many times. */
  bosses: Record<number, number>;
  /** Kills in each area since its boss last turned up (2026-12-06; at BOSS.pityKills it's waiting next trip). */
  bossPity: Record<number, number>;
  /** Hunting grounds cleared this run (journal.ts HUNTS), so each is announced once. */
  hunts: number[];
  /** Mining actions at tier-5 nodes since the last ruby. */
  rubyPity: number;
  /** Mining actions since the last emerald (2026-12-03). */
  emeraldPity?: number;
  /** Mining actions at tier-7 nodes since the last diamond. */
  diamondPity: number;
  /** Smelting actions left on the magma crystal in the furnace (0: none burning). */
  crystalHeat: number;
  /** Set a magma crystal in the furnace when a smelt starts (like bonemeal when planting). */
  useCrystals: boolean;
  /** Use silver lures while fishing (a switch on the Fishing page, 2026-12-04). Missing means on. */
  useLures?: boolean;
  /** Crowns and materials put toward town projects and outposts (funding.ts), by 'proj:<id>' or 'outpost:<area>'. */
  funding?: Record<string, { crowns: number; items: Partial<Record<ItemId, number>> }>;
  /** Burn coal instead of charcoal in Bronze and Iron age recipes (a Furnace toggle once you've mined coal). */
  coalFuel?: boolean;
  /** Cooks left on the troll fat in the pan (0: none), and whether to use it. */
  fatLeft: number;
  /** Fuel in the cooking fire, in cooks (engine.ts FUEL_CAP), shared by everyone who cooks. */
  fuel?: number;
  /** What the fire is fed with. Unset: whichever wood's store is fullest. */
  fuelFrom?: ItemId;
  useFat: boolean;
  /** Journal: how much of each thing you've gathered, made, cooked or beaten (quests and diaries read it). */
  tally: Record<string, number>;
  /** Outposts by area (outposts.ts), and whether saves from before 2026-12-19 have been brought up to date. */
  outpostsV?: number;
  /** Set once its XP fits the curve from 2026-12-19 (formulas.ts toLateCurve). */
  xpV?: number;
  /** What converting this run's XP added, so it doesn't count toward Legacy (legacy.ts legacyRunXp). */
  xpGift?: number;
  outposts: Record<number, { /** 0 to 5. */ level?: number; /** Rich spots picked, by node id; the same one twice counts twice. */ rich?: string[]; /** Somebody gathered there today, so the crew is owed a day. */ used?: boolean; /** The last wage went unpaid. */ unpaid?: boolean; /** What it has on order. */ order?: OutpostOrder }>;
  /** Journal: research done, area diaries finished, secrets found. */
  research: string[];
  diaries: number[];
  secrets: string[];
  /** First-run tips (ui/tips.ts): the ones you've dismissed, and whether tips are off. Kept through retirement. */
  tipsSeen?: string[]; tipsOff?: boolean;
  /** The newest patch notes you've been shown (notes.ts). */
  notesSeen?: string;
  /** Set once an old save's skipped tips were given back (tips.ts; 2026-12-03). */
  tipsRestored?: boolean;
  /** Anonymous stats (core/runlog.ts, ui/stats.ts): a random id made on this device, whether sharing is off, and
   *  milestones waiting to be sent. Kept through retirement. */
  statsId?: string; statsOff?: boolean; statsQueue?: StatEvent[];
  /** Purchases and unlocks already reported (core/stats.ts scanStats). Account-wide ones ('a:' keys) are kept through
   *  retirement; the rest start again each run. */
  statsSeen?: string[];
  /** The game version that last wrote this save (core/savesafe.ts): an older copy of the game won't write over it. */
  savedBy?: string;
  /** Today's town event, if any. */
  event: { id: string; until: number } | null;
  /** Gathering: drop what you gather instead of hauling it home (more XP, no items). */
  dropMode: boolean;
  /** Retirement (account-wide): Legacy points held and earned, heirlooms, kept books, masteries. */
  legacy: {
    held: number; earned: number; retirements: number; heirlooms: string[];
    /** Heirloom levels (2026-12-01); an id only in `heirlooms` counts as level 1. */
    heirloomLevels?: Record<string, number>;
    /** A name over the door: the forge's family name ("Ashgrove's Forge"). */
    forgeName?: string; keptResearch: string[]; masteries: SkillId[];
    /** Diaries and achievements already paid out, so a retirement only pays for new ones. */
    diariesCounted: number;
    /** The Legacy of the Old Smiths: the last quest finished once. Kept through retirement. */
    oldSmiths?: boolean; achievementsCounted: number;
    /** The Masterwork's 30 Legacy has been paid (once ever). */
    masterworkPaid?: boolean;
    /** The Masterwork (star.ts): found at Emberfall, brought home at the next retirement, filled over later runs. */
    star?: Star;
    /** Your two best hirelings when you last retired, for A loyal hand bought after it (legacy.ts). */
    lastCrew?: Hireling[];
    /** Past runs' logs (runlog.ts), newest first. */
    runs?: { n: number; start?: number; t: number; off: number; lv: number; log: RunEntry[] }[];
    /** Challenge runs (challenges.ts): the one picked for the next run, and every one ever finished. */
    nextChallenge?: ChallengeId; challengesDone?: ChallengeId[];
  };
  /** This run's Strongroom level (needs the deed). */
  strongroom: number;
  /** This run's free first hire has been used (heirloom). */
  freeHireUsed: boolean;
  /** Hirelings hired free this run (A word at the Inn waives the fee for the first n). */
  freeHires?: number;
  /** Exploration: nodes, hunting grounds and crossings you've found; stretches since the last find, per area. */
  discovered: string[];
  explorePity: Record<number, number>;
  /** Camp and Town entries that have appeared (once you've held some of everything they cost). They stay shown. */
  revealed: string[];
  /** Things the player has already looked at, so only newer ones get a "New" mark (ui/main.ts). */
  seen: string[];
  /** False until the first screen marks everything already visible as seen. */
  seenInit: boolean;
}

export function newGame(now = Date.now()): GameState {
  return {
    version: 1,
    xp: Object.fromEntries(SKILLS.map((s) => [s.id, 0])) as Record<SkillId, number>,
    bank: {},
    pack: {},
    packId: 'pockets',
    tools: { pickaxe: { tier: 0, plus: 0 }, axe: { tier: 0, plus: 0 }, hoe: { tier: 0, plus: 0 } },
    buildings: {},
    beds: [],
    fishTools: [],
    tackle: 0,
    cookRolls: 0,
    rings: {},
    ringOn: null,
    workshop: { racks: 0, harness: 0, mentors: 0 },
    workshopV: 2,
    toolsV: 2,
    effV: 1,
    convV: 1,
    buffs: {}, potions: {},
    sapphirePity: 0,
    enchant: {},
    agility: 0,
    carts: 0,
    cartHolders: [],
    oxcarts: 0,
    oxHolders: [],
    seenEnd: false,
    farmTime: 0,
    storehouse: { ore: 0, timber: 0, fish: 0, farm: 0 },
    workbench: Object.fromEntries(WORKBENCH_SKILLS.map((k) => [k, 0])) as Record<WorkbenchSkill, number>,
    trials: [],
    time: 0,
    crowns: 0,
    made: [],
    board: { unlocked: false, list: [], refreshIdx: -1, nextId: 1 },
    inn: 0,
    leadership: 0,
    hirelings: [],
    applicant: null,
    tips: [],
    applicantWait: -1,
    nextHirelingId: 1,
    achievements: [],
    stats: { commissions: 0, crownsEarned: 0, planks: 0, trips: 0, crops: 0, fish: 0, dishes: 0, offlineS: 0 },
    wageDay: 0,
    projects: [],
    trophies: [],
    seed: Math.floor(Math.random() * 2 ** 31),
    job: null,
    log: [{ at: now, msg: 'You arrive with a worn pickaxe, a worn axe and empty pockets.' }],
    lastTick: now,
    lostToCap: 0,
    altar: null,
    altarItems: 0,
    altarLevel: 0,
    strength: 0,
    hp: 10,
    equip: {},
    style: 'accurate',
    combatGemPity: 0,
    dropPity: {},
    straps: 0,
    useBonemeal: true,
    found: [],
    bosses: {},
    bossPity: {},
    hunts: [],
    rubyPity: 0,
    diamondPity: 0,
    crystalHeat: 0,
    useCrystals: true,
    fatLeft: 0,
    useFat: true,
    tally: {},
    outposts: {},
    outpostsV: 1,
    xpV: 1,
    research: [],
    diaries: [],
    secrets: [],
    event: null,
    dropMode: false,
    legacy: { held: 0, earned: 0, retirements: 0, heirlooms: [], keptResearch: [], masteries: [], diariesCounted: 0, achievementsCounted: 0 },
    strongroom: 0,
    freeHireUsed: false,
    discovered: [...STARTING_DISCOVERIES],
    explorePity: {},
    revealed: [],
    seen: [],
    seenInit: false,
  };
}

/** Saves from before the recipe model used 'smelt' and 'forge' jobs. */
function migrateJob(job: any): Job | null {
  if (!job) return null;
  // Jobs for nodes or recipes that no longer exist (the Dark iron seam, for one) are dropped.
  if (job.kind === 'gather' && !findNode(job.node)) return null;
  if (job.kind === 'craft' && !findRecipe(job.recipe)) return null;
  if (job.kind === 'smelt') return { kind: 'craft', recipe: `smelt-${job.metal}`, t: 0 };
  if (job.kind === 'forge') return { kind: 'craft', recipe: job.part === 'nails' ? 'forge-nails' : 'forge-rivets', t: 0 };
  // The Smelter and Sawyer chains became general make jobs (2026-11-29).
  if (job.kind === 'chain' && job.chain === 'smelter') return { kind: 'chain', chain: 'make', item: `${job.metal}Bar` as ItemId, t: 0 };
  if (job.kind === 'chain' && job.chain === 'sawyer') return { kind: 'chain', chain: 'make', item: 'planks', t: 0 };
  return job as Job;
}

/** Steel ore was folded into iron ore when Steel became iron + coal. */
function migrateBank(bank: Record<string, number>): Partial<Record<ItemId, number>> {
  const out = { ...bank };
  if (out.steelOre) { out.ironOre = (out.ironOre ?? 0) + out.steelOre; delete out.steelOre; }
  return out as Partial<Record<ItemId, number>>;
}

function defaultHolders(carts: number, hirelings: { id: number }[]): ('you' | number)[] {
  return carts <= 0 ? [] : ['you' as const, ...hirelings.slice(0, carts - 1).map((h) => h.id)];
}

// Kept from the working title (Adventurescape) so existing saves still load.
export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

/** Parse a save, filling any fields a newer build added. Returns null if it isn't a save. */
export function deserialize(raw: string): GameState | null {
  try {
    // The fortified brews became potions with a second ingredient (2026-12-14): anyone on one goes to the plain brew.
    const data = JSON.parse(raw.replace(/"brew-([a-z]+)-fang"/g, '"brew-$1"'));
    if (!data || data.version !== 1) return null;
    const base = newGame(data.lastTick ?? Date.now());
    const out: GameState = {
      ...base,
      ...data,
      xp: { ...base.xp, ...data.xp },
      tools: { ...base.tools, ...data.tools },
      buildings: { ...base.buildings, ...data.buildings },
      storehouse: { ...base.storehouse, ...data.storehouse },
      workbench: { ...base.workbench, ...data.workbench },
      board: { ...base.board, ...data.board },
      stats: { ...base.stats, ...data.stats },
      legacy: { ...base.legacy, ...data.legacy },
      workshop: { ...base.workshop, ...data.workshop },
      // The Handcart used to be a pack; it's now a vehicle you build (and can share).
      ...(data.packId === 'handcart' ? { packId: 'packFrame', carts: Math.max(1, data.carts ?? 0) } : {}),
      // Saves from before carts could be assigned: you first, then hirelings in order.
      cartHolders: data.cartHolders ?? defaultHolders(data.packId === 'handcart' ? Math.max(1, data.carts ?? 0) : data.carts ?? 0, data.hirelings ?? []),
      job: migrateJob(data.job),
      hirelings: (data.hirelings ?? []).map((h: any) => ({ ...h, job: migrateJob(h.job) })),
      bank: migrateBank(data.bank ?? {}),
      // Saves from before the Journal: start the tally from what's in the Storehouse, so quests don't start from zero.
      tally: data.tally ?? Object.fromEntries(Object.entries(migrateBank(data.bank ?? {})).map(([k, v]) => [k, Math.floor(v as number)])),
    };
    // The last levels take more XP since 2026-12-19: everyone keeps their levels.
    if (data.xpV === undefined) {
      const was = Object.values(out.xp).reduce((a, x) => a + x, 0);
      for (const k of Object.keys(out.xp) as SkillId[]) out.xp[k] = toLateCurve(out.xp[k]);
      out.xpGift = legacyRunXp(out) - was; // the next retirement pays what it would have
      out.strength = toLateCurve(out.strength); out.agility = toLateCurve(out.agility); out.leadership = toLateCurve(out.leadership);
    }
    // Saves with a chain running from before the foreman's office: they keep it, so the office counts as built.
    if ((data.hirelings ?? []).some((h: any) => h.job?.kind === 'chain' && !['metal', 'wood', 'food', 'craft', 'herb', 'gather', 'magic'].includes(h.job.chain)) && !out.projects.includes('foreman')) out.projects = [...out.projects, 'foreman'];
    // Saves from before potions had a second ingredient (2026-12-14): the doses go to the buffs that were on, at the
    // strength each ran at, shared by how fast each used them, so nobody's buff gets weaker for what they'd brewed.
    if (data.potions === undefined) {
      const doses = out.bank.doses ?? 0;
      const lv = levelFromXp(out.xp.herblore ?? 0);
      const on = BUFFS.filter((b) => out.buffs[b.id] !== undefined && lv >= b.herblore).map((b) => {
        let t = Math.min(out.buffs[b.id]!, 3);
        while (t > 0 && lv < b.tiers[t]) t--;
        return { id: b.id, t, per: BUFF_TIERS[t].perHour };
      });
      const per = on.reduce((a, b) => a + b.per, 0);
      out.potions = {};
      if (doses > 0 && per > 0) {
        for (const b of on) { const p = [0, 0, 0, 0]; p[b.t] = (doses * b.per) / per; out.potions[b.id] = p; }
        out.bank = { ...out.bank, doses: 0 };
      }
    }
    // Saves from before exploration: count everything already reached as found.
    if (!data.discovered) out.discovered = migrateDiscoveries(out, (k) => levelFromXp(out.xp[k as SkillId] ?? 0), NODES);
    // Saves from before the Training Yard and the Workshop were town projects (2026-12-02): built ones count as built.
    for (const id of ['yard', 'workshop'] as const) if ((data.buildings as Record<string, boolean> | undefined)?.[id] && !out.projects.includes(id)) out.projects = [...out.projects, id];
    // Saves from before building levels (2026-12-02): each workbench becomes the level of the building it fits. The
    // Smithy covers both the Furnace and the Anvil, the Carpenter's shed both the Sawpit and the Masons' yard. The
    // Mining and Logging camps become tool +levels (about 0.55 a camp level: a +level is worth 2.75%, a camp level 1.5%).
    if (data.buildingLevels === undefined) {
      const w = (k: string) => (data.workbench?.[k] as number | undefined) ?? 0;
      out.buildingLevels = Object.fromEntries(([
        ['furnace', w('smithing')], ['anvil', w('smithing')], ['sawpit', w('construction')], ['masons', w('construction')],
        ['kitchen', w('cooking')], ['bench', w('crafting')], ['still', w('herblore')], ['plot', w('farming')], ['dock', w('fishing')], ['sanctum', w('magic')],
      ] as [string, number][]).filter(([, n]) => n > 0).map(([k, n]) => [k, Math.min(40, n)]));
      for (const [slot, k] of [['pickaxe', 'mining'], ['axe', 'woodcutting']] as const) {
        const extra = Math.round(0.55 * w(k));
        if (extra && out.tools[slot].tier > 0) out.tools[slot] = { ...out.tools[slot], plus: Math.min(40, out.tools[slot].plus + extra) };
      }
    }
    // The Sanctum used to take your Hauler's Ring (until 2026-12-05). Give it back, at the + the log last showed.
    if (out.buildings.sanctum && !out.rings.hauler) {
      const plus = Math.max(0, ...out.log.map((e) => Number(/Hauler's Ring is now \+(\d+)/.exec(e.msg)?.[1] ?? 0)));
      out.rings = { ...out.rings, hauler: { plus } };
      out.log = [{ at: out.lastTick, msg: `The Sanctum no longer keeps your Hauler's Ring. It's back${plus ? ` at +${plus}` : ''}.` }, ...out.log];
    }
    // Combat gear's enchantment split into weapon and armour (2026-12-15): both start with the points it had.
    const oldGear = (out.enchant as Record<string, number>).gear;
    if (oldGear !== undefined) {
      const { gear: _gone, ...rest } = out.enchant as Record<string, number>;
      out.enchant = { weapon: oldGear, armour: oldGear, ...rest };
    }
    if ((out.altar as string | null) === 'gear') out.altar = 'weapon';
    if (out.job?.kind === 'enchant' && (out.job.target as string) === 'gear') out.job = { ...out.job, target: 'weapon' };
    // Saves from before tool levels (2026-12-10): the old +n (about 2.75% each, up to +40) becomes the level that is at
    // least as fast, up to what the tool's metal takes (four levels a metal).
    if (data.toolsV === undefined) {
      for (const slot of ['pickaxe', 'axe'] as const) {
        const t = out.tools[slot];
        if (t.tier === 0 || !t.plus) continue;
        const mult = (1 + 0.02 * t.plus) * 1.0075 ** t.plus;
        out.tools[slot] = { ...t, plus: Math.min(t.tier * TOOL_PER_METAL, TOOL_MAX_PLUS, Math.ceil((mult - 1) / TOOL_STEP - 1e-9)) };
      }
      out.toolsV = 1;
    }
    // Saves from before the hoe (2026-12-10): a save with a farm gets a hoe of its pickaxe's metal, so crops it
    // already grows don't slow down or stop.
    if ((data.toolsV ?? 0) < 2) {
      if (out.buildings.plot && out.tools.pickaxe.tier > out.tools.hoe.tier) out.tools.hoe = { tier: out.tools.pickaxe.tier, plus: 0 };
      out.toolsV = 2;
    }
    // Saves from before 2026-12-06: Workshop levels were +0.5% each and are +1% now, so halve them (rounding up).
    if (data.workshopV === undefined) {
      out.workshop = Object.fromEntries(Object.entries(out.workshop).map(([k, n]) => [k, Math.ceil((n as number) / 2)])) as GameState['workshop'];
      out.workshopV = 2;
    }
    // Craft efficiency (2026-12-06): a save from before it already worked at the old ratios, so it gets the books its
    // levels reach (they'd have been bought along the way) and keeps working as it did.
    if (data.effV === undefined) {
      const gates: [string, SkillId, number][] = [['smelt1', 'smithing', 15], ['smelt2', 'smithing', 30], ['smelt3', 'smithing', 45],
        ['saw1', 'construction', 10], ['saw2', 'construction', 25], ['saw3', 'construction', 40], ['spin1', 'crafting', 10], ['spin2', 'crafting', 25], ['spin3', 'crafting', 40]];
      for (const [id, sk, lv] of gates) if (levelFromXp(out.xp[sk] ?? 0) >= lv && !out.research.includes(id)) out.research = [...out.research, id];
      out.effV = 1;
    }
    if (data.convV === undefined) convertSave(out);
    if (data.outpostsV === undefined) { migrateOutposts(out); out.outpostsV = 1; }
    refundRoads(out);
    // Loyal hands already here from the last retirement (2026-12-15: they work faster, engine.ts hirelingRateFor).
    const loyal = (out.legacy.lastCrew ?? []).slice(0, out.legacy.heirloomLevels?.keepHireling ?? (out.legacy.heirlooms.includes('keepHireling') ? 1 : 0)).map((h) => h.name);
    if (loyal.length) out.hirelings = out.hirelings.map((h) => (h.kept || !loyal.includes(h.name) ? h : { ...h, kept: true }));
    // The star (2026-12-15): anyone who relit the old forge before it was there has found it, and it's home already if
    // that was in an earlier run.
    out.projects = out.projects.filter((p) => (p as string) !== 'masterwork');
    if (out.order?.act === 'project:masterwork') out.order = undefined;
    if (!out.legacy.star && (out.legacy.oldSmiths || out.trials.includes('orichalcum')))
      out.legacy = { ...out.legacy, star: newStar(!out.trials.includes('orichalcum') || !!out.legacy.masterworkPaid) };
    // Saves from before the run log (2026-12-01): a later run's clock starts now (the first run's started at 0).
    if (data.runStart === undefined && out.legacy.retirements > 0) out.runStart = out.time;
    return out;
  } catch {
    return null;
  }
}


/**
 * The 2026-12-06 conversion, once per save (docs/ADVENTURESCAPE_DESIGN.md: Converting older saves). Nothing a player
 * had is taken away, nothing they'd already earned gets weaker, and the new walls only apply from the next age on:
 * - Builds are paid all at once: what was put in toward one comes back to the Storehouse and the purse.
 * - The purse: the Treasury starts at the level that holds the crowns you have half as much again, free.
 * - The river bridge (600 stone in one go) and the island ferry (500 hardwood logs): if you were already in that age,
 *   the new raw part is waived, as if paid. It counts as put in, so the build asks only for what it asked before.
 * (Workshop levels halve and craft-efficiency books are given by level in deserialize, each with its own flag.)
 */
function convertSave(out: GameState): void {
  const notes: string[] = [];
  if (refundFunding(out)) notes.push('builds are paid all at once now, so what you had put in toward one is back');
  // The purse: hold what you have, with room to spare. 3,000 × 1.25^level (engine.ts purseCap).
  let t = 0;
  while (3000 * 1.25 ** t < out.crowns * 1.5 && t < 60) t++;
  if (t > (out.stores?.treasury ?? 0)) { out.stores = { ...(out.stores ?? {}), treasury: t }; notes.push(`your Treasury starts at level ${t}, so your purse holds your crowns`); }
  // The age you're in keeps its old raw cost: the new part counts as already put in.
  const waive = (proj: string, trial: string, item: ItemId, n: number) => {
    if (!out.projects.includes(proj as ProjectId) && out.trials.includes(trial) ) {
      out.funding = { ...(out.funding ?? {}), [`proj:${proj}`]: { crowns: 0, items: { [item]: n } } };
      return true;
    }
    return false;
  };
  if (!out.trials.includes('steel') && waive('bridge', 'iron', 'stone', 400)) notes.push('the river bridge still takes 200 stone for you');
  if (!out.trials.includes('titanium') && waive('ferry', 'steel', 'hardwood', 500)) notes.push('the island ferry still takes no logs for you');
  if (notes.length) out.log = [{ at: out.lastTick, msg: `This version changes a few things. For your save: ${notes.join('; ')}.` }, ...out.log];
  out.convV = 1;
}
