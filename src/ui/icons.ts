// Material icons: game-icons.net glyphs (CC BY 3.0), tinted per material.
// The shape says what kind of thing it is (ore, bar, log), the colour says which (bronze, iron, teak).
// Items without a glyph fall back to their emoji in ITEMS.
import { ITEMS, type ItemId } from '../core/data';

const RAW = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Artists to credit (game-icons.net, CC BY 3.0). */
export const ICON_CREDITS = ['Lorc', 'Delapouite', 'Faithtoken', 'Caro Asercion', 'DarkZaitzev', 'various artists'];

/** One colour per metal, used for its ore, bar and gear. */
const METAL = {
  bronze: '#c8803c', iron: '#8d8f94', steel: '#6d90ad', titanium: '#c9d4dc',
  cobalt: '#3d6fd6', silver: '#c3cad1', gold: '#e2b22e',
};
const WOOD = { soft: '#d6b071', hard: '#8c5a33', teak: '#b8692f' };
const COOKED = '#d9a35a';

const ICON: Partial<Record<ItemId, [string, string]>> = {
  stone: ['stone-block', '#9b9d97'],
  clay: ['stone-sphere', '#b8744c'],
  coal: ['ore', '#4b4d50'],
  bronzeOre: ['ore', METAL.bronze], ironOre: ['ore', '#a07e6a'], titaniumOre: ['ore', METAL.titanium],
  cobaltOre: ['ore', METAL.cobalt], silverOre: ['ore', METAL.silver], goldOre: ['ore', METAL.gold],
  charcoal: ['coal-pile', '#5b4b42'],
  bronzeBar: ['metal-bar', METAL.bronze], ironBar: ['metal-bar', METAL.iron], steelBar: ['metal-bar', METAL.steel],
  titaniumBar: ['metal-bar', METAL.titanium], cobaltBar: ['metal-bar', METAL.cobalt],
  silverBar: ['metal-bar', METAL.silver], goldBar: ['metal-bar', METAL.gold],
  softwood: ['log', WOOD.soft], hardwood: ['log', WOOD.hard], exotic: ['log', WOOD.teak],
  planks: ['planks', WOOD.soft], hardPlanks: ['planks', WOOD.hard], exoticPlanks: ['planks', WOOD.teak],
  rivets: ['bolt-drop', METAL.bronze], nails: ['nails', METAL.iron], pipes: ['pipes', METAL.iron],
  hinges: ['door-handle', METAL.steel], gears: ['gears', METAL.titanium], bearings: ['stone-sphere', METAL.cobalt],
  bricks: ['brick-pile', '#b4543a'], fireClay: ['stone-sphere', '#cf4a2c'], firebricks: ['clay-brick', '#e2763a'],
  potato: ['potato', '#c69c62'], flax: ['flax', '#7f9fd8'], wheat: ['wheat', '#dfbf5c'], tomato: ['tomato', '#d6463a'],
  hemp: ['hemp', '#6aa84f'], glimmerleaf: ['leaf-swirl', '#5fcfb8'], emberthyme: ['flamed-leaf', '#e2793a'],
  cord: ['sewing-string', '#cdbb8e'], rope: ['rope-coil', '#bf9d6b'],
  shrimp: ['shrimp', '#ef8668'], salmon: ['salmon', '#ee7d6c'], tuna: ['tropical-fish', '#4e7fae'],
  shrimpHash: ['hot-meal', COOKED], shrimpDumplings: ['dumpling', COOKED], shrimpPomodoro: ['noodles', COOKED],
  salmonHash: ['hot-meal', COOKED], salmonCroute: ['pie-slice', COOKED], salmonTomato: ['fish-cooked', COOKED],
  tunaCroquettes: ['meal', COOKED], tunaFlatbread: ['bread', COOKED], tunaTomato: ['sushis', COOKED],
  sapphire: ['saphir', '#3d6fe0'], cutSapphire: ['cut-diamond', '#3d6fe0'],
  ruby: ['saphir', '#d6344c'], cutRuby: ['cut-diamond', '#d6344c'],
  silverJewelry: ['ring', METAL.silver], goldJewelry: ['gem-pendant', METAL.gold],
  doses: ['round-bottom-flask', '#9a6ad8'],
  bones: ['crossed-bones', '#e6ddc8'], boarHide: ['animal-hide', '#9a6a48'], wolfFang: ['tooth', '#e6ddc8'],
  goblinEar: ['elf-ear', '#7fa64a'], bonemeal: ['powder-bag', '#ddd3b8'], leather: ['rolled-cloth', '#8c5a33'],
  lurkerScale: ['fish-scales', '#4aa79f'], lures: ['fishing-lure', METAL.silver], moonpearl: ['oyster-pearl', '#e4e4f4'],
};

// Gear: one shape per slot, tinted by metal.
for (const m of ['bronze', 'iron', 'steel', 'titanium', 'cobalt'] as const) {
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

/** Dark tints (coal, charcoal) get a light edge on the dark theme so they don't vanish. */
const isDark = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 100;
};

/** The icon for an item: a tinted glyph, or its emoji when it has none. */
export function ic(id: ItemId): string {
  const g = ICON[id];
  if (!g) return ITEMS[id].icon;
  return `<svg class="gi${isDark(g[1]) ? ' dk' : ''}" style="color:${g[1]}" aria-hidden="true"><use href="#g-${g[0]}"/></svg>`;
}
