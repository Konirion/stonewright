// Shared UI state: the game, the UI settings, and the banner. Set the game or the banner through setState and setBanner.
import type { BuffId, ItemId } from '../core/data';
import type { TradeId } from '../core/trades';
import { type AttrId, type PlayerJob } from '../core/skillinfo';
import { EnchantTarget, PoolId, ProjectId, SkillId } from '../core/data';
import { GameState } from '../core/state';
import { loadGame } from './save';
// ---------- State and boot ----------

/** How the save loaded (main.ts shows a banner if it came from a backup, couldn't be read, or is from a newer version). */
export const bootLoad = loadGame();
export let state: GameState = bootLoad.state;
/** Replace the whole game (a new run, an imported save). */
export function setState(s: GameState): void { state = s; }
/** The banner across the top (away summary, new version, end of version). */
export let banner = '';
export function setBanner(b: string): void { banner = b; }
/** A new version is waiting: its own slim strip, so it never replaces the away summary in the banner. */
export let updateReady = false;
export function setUpdateReady(on: boolean): void { updateReady = on; }
export const POOL_NAMES: Record<PoolId, string> = { ore: 'Ore and stone', timber: 'Timber', fish: 'Fish', farm: 'Crops and herbs' };
export const ui = {
  enchScale: false,
  enchPearl: false,
  enchTarget: 'tool:pickaxe' as EnchantTarget, enchPool: 'ore' as PoolId, enchTier: 1,
  /** Top tab: work (the selected skill), build, town, crew or achievements. */
  actionsTab: 'work', skill: 'mining' as SkillId, bankTab: 'metals' as string, /** The cost showing names instead of icons (helpers.ts costHtml). */ costNames: '', search: '',
  /** Collapsible sections the player has toggled (id → open). */
  open: {} as Record<string, boolean>,
  menuOpen: false,
  /** The hireling whose card is open (phones show the rest as one row each). */
  openHand: null as number | null,
  /** The Works whose card is open, the same way. */
  openWork: null as string | null,
  /** A finished age project whose drawing is open in the Completed list. */
  seeProject: null as ProjectId | null,
  /** The Work tab shows exploring instead of a skill (opened from Agility). */
  explorePage: false,
  /** The Journal's own tabs: quest, diaries, research, legacy, achievements, and (on phones) the log. */
  journalTab: 'quest',
  /** Camp's and Town's own tabs (2026-12-02). */
  campTab: 'build', townTab: 'board',
  /** The Crew tab's pages (2026-12-14): hirelings (with the Workshop), and Works once they open. */
  crewTab: 'hirelings',
  /** What the crew keeps stocked (stock-sheet.ts): a trade's list, or one item's sheet (opened from that list or Storage). */
  /** Levels picked in the Assign sheet (helpers.ts). */
  levels: 1,
  /** The most plots to grow its crops on, picked there; undefined: as many as it needs. */
  plots: undefined as number | undefined,
  stock: null as { item: ItemId | null; trade: TradeId | null; /** The Storage section it was opened from. */ section: string | null } | null,
  /** Phones: the Storehouse is its own section of the bottom bar. */
  mobileStore: false,
  logFilter: 'all' as 'all' | 'events' | 'hints',
  /** The hireling job picker (a sheet from the bottom): whose job, and which skill tab is showing. */
  picker: null as { hireling: number; group: string } | null,
  /** The skill sheet: which skill, and its training options (worked out once when it opens). */
  skillSheet: null as { skill: SkillId | AttrId; how: { label: string; perHour: number }[] } | null,
  /** Your own job picker: the jobs you can do now with their XP rates (worked out when it opens), and the tab showing. */
  myPicker: null as { group: string; rows: PlayerJob[] } | null,
  /** An open themed choice (see choice.ts), by its key. */
  choice: null as string | null,
  /** The What now? sheet is open. */
  help: false,
  /** The patch notes are open (notes.ts). */
  notes: false,
  /** A secret's sheet is open (secret-sheet.ts). */
  secret: null as string | null,
  /** The Active effects sheet (buffs, ring, town event) is open. */
  effects: false,
  /** The Herblore page's picks: a herb, and the potion (its second ingredient) or none. */
  brew: {} as { herb?: ItemId; potion?: BuffId },
  /** The Cooking page's picks: a fish, and a crop or none. Null: not picked yet. */
  /** The Magic page's tab: enchant or rites. */
  magicTab: 'enchant',
  /** The Masterwork's disc you're looking at (8 is the heart); undefined picks one (tab-star.ts). */
  disc: undefined as number | undefined,
  cook: null as { fish: ItemId; crop?: ItemId } | null,
  /** The Smithing page's picks (2026-12-14): a metal and a recipe. */
  smith: null as { metal: string; recipe: string } | null,
};
