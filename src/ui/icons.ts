// Material icons: game-icons.net glyphs (CC BY 3.0), tinted per material.
// The shape says what kind of thing it is (ore, bar, log), the colour says which (bronze, iron, teak).
// Items without a glyph fall back to their emoji in ITEMS.
import { ITEMS, type ItemId } from '../core/data';

const RAW = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Artists to credit (game-icons.net, CC BY 3.0). */
export const ICON_CREDITS = ['Lorc', 'Delapouite', 'Faithtoken', 'Caro Asercion', 'DarkZaitzev', 'Skoll', 'Lucasms', 'various artists'];

/** One colour per metal, used for its ore, bar and gear. */
const METAL = {
  bronze: '#c8803c', iron: '#8d8f94', steel: '#6d90ad', titanium: '#a796c4',
  cobalt: '#3d6fd6', mithril: '#a8c4e6', adamantine: '#3f9a5a', orichalcum: '#cfa94a', silver: '#dfe4ea', gold: '#e2b22e',
};
export const METAL_TINT = METAL;
const WOOD = { soft: '#d6b071', hard: '#8c5a33', teak: '#b8692f', yew: '#a0453a', iron: '#5e5246' };
const COOKED = '#d9a35a';

const ICON: Partial<Record<ItemId, [string, string]>> = {
  stone: ['stone-block', '#9b9d97'],
  clay: ['stone-sphere', '#b8744c'],
  // Coal is its own shape (2026-12-04): as a dark ore it read as silver on some phones, where the light edge swamped it.
  coal: ['coal-pile', '#45474b'],
  bronzeOre: ['ore', METAL.bronze], ironOre: ['ore', '#a07e6a'], titaniumOre: ['ore', METAL.titanium],
  cobaltOre: ['ore', METAL.cobalt], silverOre: ['ore', METAL.silver], goldOre: ['ore', METAL.gold],
  charcoal: ['log', '#4a3b33'], // a charred log: it's burned from logs
  bronzeBar: ['metal-bar', METAL.bronze], ironBar: ['metal-bar', METAL.iron], steelBar: ['metal-bar', METAL.steel],
  titaniumBar: ['metal-bar', METAL.titanium], cobaltBar: ['metal-bar', METAL.cobalt],
  silverBar: ['metal-bar', METAL.silver], goldBar: ['metal-bar', METAL.gold],
  softwood: ['log', WOOD.soft], hardwood: ['log', WOOD.hard], exotic: ['log', WOOD.teak],
  planks: ['planks', WOOD.soft], hardPlanks: ['planks', WOOD.hard], exoticPlanks: ['planks', WOOD.teak],
  rivets: ['screw', METAL.bronze], nails: ['nails', METAL.iron], pipes: ['pipes', METAL.iron],
  hinges: ['door-handle', METAL.steel], gears: ['gears', METAL.titanium], bearings: ['ball-pyramid', METAL.cobalt],
  bricks: ['brick-pile', '#b4543a'], cutStone: ['brick-pile', '#b9b6ad'], fireClay: ['stone-sphere', '#cf4a2c'], firebricks: ['brick-pile', '#dcae68'],
  potato: ['potato', '#c69c62'], flax: ['flax', '#7f9fd8'], wheat: ['wheat', '#dfbf5c'], tomato: ['tomato', '#d6463a'],
  hemp: ['hemp', '#6aa84f'], glimmerleaf: ['curled-leaf', '#5fcfb8'], marshmint: ['linden-leaf', '#8fd36a'], emberthyme: ['flamed-leaf', '#e2793a'],
  berries: ['berries-bowl', '#6a5fd0'], cord: ['sewing-string', '#cdbb8e'], rope: ['rope-coil', '#bf9d6b'],
  shrimp: ['shrimp', '#ef8668'], salmon: ['salmon', '#ee7d6c'], tuna: ['double-fish', '#4e7fae'],
  grilledShrimp: ['fish-cooked', '#ef8668'], grilledSalmon: ['fish-cooked', '#ee7d6c'], grilledTuna: ['fish-cooked', '#4e7fae'],
  shrimpHash: ['hot-meal', COOKED], shrimpDumplings: ['dumpling', COOKED], shrimpPomodoro: ['noodles', COOKED],
  salmonHash: ['hot-meal', COOKED], salmonCroute: ['croissant', COOKED], salmonTomato: ['fish-cooked', '#d6463a'],
  tunaCroquettes: ['meal', COOKED], tunaFlatbread: ['bread', COOKED], tunaTomato: ['sushis', COOKED],
  sapphire: ['saphir', '#3d6fe0'], cutSapphire: ['cut-diamond', '#3d6fe0'],
  ruby: ['saphir', '#d6344c'], cutRuby: ['cut-diamond', '#d6344c'],
  emerald: ['saphir', '#2fa36b'], cutEmerald: ['cut-diamond', '#2fa36b'],
  silverJewelry: ['ring', METAL.silver], goldJewelry: ['gem-pendant', METAL.gold],
  doses: ['round-bottom-flask', '#9a6ad8'],
  bones: ['crossed-bones', '#e6ddc8'], boarHide: ['animal-hide', '#9a6a48'], wolfFang: ['tooth', '#e6ddc8'],
  goblinEar: ['elf-ear', '#7fa64a'], bonemeal: ['powder-bag', '#ddd3b8'], leather: ['rolled-cloth', '#8c5a33'],
  lurkerScale: ['fish-scales', '#4aa79f'], lures: ['fishing-lure', METAL.silver], moonpearl: ['oyster-pearl', '#e4e4f4'],
  // The Mithril age.
  mithrilOre: ['ore', METAL.mithril], mithrilBar: ['metal-bar', METAL.mithril], springs: ['spring', METAL.mithril],
  yew: ['log', WOOD.yew], yewPlanks: ['planks', WOOD.yew], lakeChar: ['salmon', '#c8a0d8'], cloudberries: ['berries-bowl', '#f0a040'],
  grilledChar: ['fish-cooked', '#c8a0d8'], charRosti: ['cookie', COOKED], charPie: ['pie-slice', COOKED], charCloudberry: ['fish-cooked', '#f0a040'],
  bearPelt: ['animal-hide', '#6b5a4a'],
  // The Adamantine age.
  adamantineOre: ['ore', METAL.adamantine], adamantineBar: ['metal-bar', METAL.adamantine], plates: ['metal-plate', METAL.adamantine],
  diamond: ['saphir', '#e6eef4'], cutDiamond: ['cut-diamond', '#e6eef4'], crayfish: ['crab-claw', '#d0503c'], starfennel: ['dandelion-flower', '#e0c050'],
  grilledCrayfish: ['fish-cooked', '#d0503c'], crayfishBoil: ['camp-cooking-pot', COOKED], crayfishPasty: ['dumpling', '#d0703c'], crayfishTart: ['pie-slice', '#f0a040'],
  magmaCrystal: ['crystal-growth', '#f06a2a'],
  // Hollowcrown and the Orichalcum age.
  ironwood: ['log', WOOD.iron], ironwoodPlanks: ['planks', WOOD.iron], trollFat: ['butter', '#c8c070'],
  orichalcumOre: ['ore', METAL.orichalcum], orichalcumBar: ['metal-bar', METAL.orichalcum], sigils: ['cog', METAL.orichalcum],
  shark: ['shark-fin', '#7a8a9a'], dragonroot: ['root-tip', '#c0392b'], guardianCore: ['rune-stone', METAL.orichalcum],
  seamOre: ['ore', '#e6c46a'], heartstone: ['mineral-heart', '#e0603a'],
  grilledShark: ['fish-cooked', '#7a8a9a'], sharkMash: ['steak', COOKED], sharkPie: ['pie-slice', COOKED], sharkCloudberry: ['fish-cooked', '#f0a040'],
};

// Gear: one shape per slot, tinted by metal.
for (const m of ['bronze', 'iron', 'steel', 'titanium', 'cobalt', 'mithril', 'adamantine', 'orichalcum'] as const) {
  const t = METAL[m];
  ICON[`${m}Weapon` as ItemId] = ['broadsword', t];
  ICON[`${m}Body` as ItemId] = ['breastplate', t];
  ICON[`${m}Shield` as ItemId] = ['checked-shield', t];
  ICON[`${m}Helm` as ItemId] = ['visored-helm', t];
}

/** Adds the hidden <svg> sprite once; icons point at its symbols with <use>, so each icon is a short string. */
export function installIconSprite(): void {
  const symbols = Object.entries(RAW).map(([file, svg]) => {
    const name = file.slice(file.lastIndexOf('/') + 1, -4);
    const d = /\sd="([^"]+)"/.exec(svg)?.[1] ?? '';
    return `<symbol id="g-${name}" viewBox="0 0 512 512"><path d="${d}"/></symbol>`;
  });
  const holder = document.createElement('div');
  holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${symbols.join('')}</svg>`;
  document.body.prepend(holder.firstElementChild!);
}

/**
 * Everything that isn't an item: tools, places, the clock, tabs. `ink` follows the text colour,
 * so tab and button icons change with their state like the label does.
 */
const INK = 'currentColor';
const UI = {
  crown: ['crown', METAL.gold], ring: ['ring', METAL.silver], potion: ['round-bottom-flask', '#9a6ad8'],
  hireling: ['miner', '#c9935a'], unknown: ['uncertainty', INK], drop: ['open-palm', '#d9a77a'], pack: ['knapsack', '#a5764a'],
  bonemeal: ['powder-bag', '#ddd3b8'], pickaxe: ['mining', '#8d8f94'], axe: ['wood-axe', '#a5764a'], rod: ['fishing-pole', '#bf9d6b'],
  cart: ['wheelbarrow', '#a5764a'], straps: ['belt', '#8c5a33'], sparkle: ['sparkles', '#e8c94a'], candle: ['candle-flame', '#f0a848'],
  combat: ['crossed-swords', '#b9c3cc'], morning: ['sunrise', '#f0a060'], day: ['sun', '#f2c230'], evening: ['sunset', '#e0784a'],
  night: ['moon', '#c4cbe8'], built: ['greek-temple', '#c9c2ad'], project: ['crane', '#e0a43a'], trophy: ['trophy', METAL.gold],
  road: ['stone-path', '#9b9d97'], strongroom: ['locked-chest', '#a5764a'], quest: ['scroll-unfurled', '#d8c493'],
  map: ['treasure-map', '#d8c493'], book: ['open-book', '#8a6ad8'], heirloom: ['column-vase', '#c98a5a'], books: ['book-pile', '#8a6ad8'],
  compass: ['compass', '#4aa79f'], camp: ['camping-tent', '#6aa84f'], skills: ['progression', INK], town: ['village', '#c98a5a'],
  storage: ['wooden-crate', '#a5764a'], search: ['search', INK], settings: ['cog', INK],
  // Skills and attributes (the skills list and the phone grid).
  skMining: ['mining', '#8d8f94'], skWoodcutting: ['wood-axe', '#a5764a'], skSmithing: ['metal-bar', '#c08a4a'], skConstruction: ['crane', '#e0a43a'],
  skFarming: ['wheat', '#d8b45a'], skFishing: ['fishing-pole', '#5aa0c8'], skCooking: ['hot-meal', '#e0784a'], skCrafting: ['sewing-string', '#c9b48a'],
  skHerblore: ['round-bottom-flask', '#6ab86a'], skMagic: ['sparkles', '#9a6ad8'], skAttack: ['broadsword', '#c8ccd2'], skDefence: ['checked-shield', '#7a9ac8'],
  skStrength: ['biceps', '#d9a77a'], skAgility: ['compass', '#4aa79f'], skLeadership: ['crown', METAL.gold],
  // Tab bar: plain ink so the active tab reads by colour.
  tabWork: ['mining', INK], tabCamp: ['camping-tent', INK], tabTown: ['village', INK], tabCrew: ['miner', INK],
  tabStore: ['wooden-crate', INK], tabMore: ['scroll-unfurled', INK],
} satisfies Record<string, [string, string]>;
export type UiIcon = keyof typeof UI;

const svg = (glyph: string, tint: string): string =>
  `<svg class="gi${tint !== INK && isDark(tint) ? ' dk' : ''}${tint === INK ? ' ink' : ''}"${tint === INK ? '' : ` style="color:${tint}"`} aria-hidden="true"><use href="#g-${glyph}"/></svg>`;

/** An icon from a glyph and colour. */
export const glyphIcon = ([glyph, tint]: [string, string]): string => svg(glyph, tint);
/** An interface icon by name (tools, places, clock, tabs). */
export const gi = (name: UiIcon): string => svg(...UI[name]);

/** An interface icon's or item's glyph and colour, for drawing it inside something else (medal.ts). */
export const uiGlyph = (name: UiIcon): [string, string] => UI[name] as [string, string];
export const itemGlyph = (id: ItemId): [string, string] => ICON[id] ?? ['uncertainty', '#8fa3ac'];

/** Dark tints (coal, charcoal) get a light edge on the dark theme so they don't vanish. */
const isDark = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 100;
};

/** The icon for an item: a tinted glyph, or its emoji when it has none. */
export function ic(id: ItemId): string {
  const g = ICON[id];
  if (!g) return ITEMS[id].icon;
  return svg(g[0], g[1]);
}
