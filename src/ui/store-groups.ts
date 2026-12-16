// The Storehouse's tabs: items grouped by what they are, not by the skill that makes them. A chain row shows a raw
// item next to what it becomes (ore → bar, logs → planks, sapphire → cut sapphire). No DOM, so tests can check it.
import { findMetal } from '../core/lookup';
import { DISHES, ITEMS, METALS, gearItem, type ItemId } from '../core/data';

/** The fish, in the order you reach them, and the crops in the order a fish's dishes are listed. */
const FOOD_FISH: ItemId[] = ['shrimp', 'salmon', 'tuna', 'lakeChar', 'crayfish', 'shark'];
const CROP_ORDER: ItemId[] = ['potato', 'wheat', 'tomato', 'cloudberries'];

/** A row: a chain (raw → made, with a label) or loose items shown as tiles. */
/** A row: a chain (raw → made), a set on one line (a metal's gear), or loose items, one row each. */
export type StoreRow = { label: string; chain: ItemId[] } | { label: string; line: ItemId[] } | { label?: string; tiles: ItemId[] };
export interface StoreGroup { id: string; name: string; icon: string; rows: StoreRow[] }

const metal = (id: string) => findMetal(id)!;
const chain = (label: string, ...items: ItemId[]): StoreRow => ({ label, chain: items });
const tiles = (items: ItemId[], label?: string): StoreRow => ({ label, tiles: items });

export const STORE_GROUPS: StoreGroup[] = [
  {
    id: 'metals', name: 'Metals', icon: 'skMining',
    rows: [
      ...METALS.map((m) => (m.id === 'steel' ? chain('Steel', m.bar) : chain(m.name, m.ore, m.bar))),
      chain('Silver', 'silverOre', 'silverBar'),
      chain('Gold', 'goldOre', 'goldBar'),
      tiles(['seamOre'], 'The Last Seam'),
    ],
  },
  {
    id: 'gear', name: 'Parts and gear', icon: 'skSmithing',
    rows: [
      // Every metal's part on one line, like the gear rows (names in the tooltips).
      { label: 'Parts', line: ['rivets', 'nails', 'pipes', 'hinges', 'gears', 'bearings', 'springs', 'plates', 'sigils'] },
      // One row per metal: sword, helm, platebody and shield side by side (head to toe, then the shield).
      ...METALS.map((m): StoreRow => ({ label: `${metal(m.id).name} gear`, line: ['Weapon', 'Helm', 'Body', 'Shield'].map((slot) => gearItem(m.id, slot)) })),
    ],
  },
  {
    id: 'wood', name: 'Wood', icon: 'skWoodcutting',
    rows: [
      chain('Softwood', 'softwood', 'planks'),
      chain('Hardwood', 'hardwood', 'hardPlanks'),
      chain('Teak', 'exotic', 'exoticPlanks'),
      chain('Yew', 'yew', 'yewPlanks'),
      chain('Ironwood', 'ironwood', 'ironwoodPlanks'),
      tiles(['charcoal']),
    ],
  },
  {
    id: 'stone', name: 'Stone and fuel', icon: 'skConstruction',
    rows: [
      chain('Clay', 'clay', 'bricks'),
      chain('Fire clay', 'fireClay', 'firebricks'),
      chain('Stone', 'stone', 'cutStone'),
      tiles(['coal']),
    ],
  },
  {
    id: 'gems', name: 'Gems', icon: 'skCrafting',
    rows: [
      chain('Sapphire', 'sapphire', 'cutSapphire'),
      chain('Emerald', 'emerald', 'cutEmerald'),
      chain('Ruby', 'ruby', 'cutRuby'),
      chain('Diamond', 'diamond', 'cutDiamond'),
      tiles(['moonpearl', 'silverJewelry', 'goldJewelry', 'lures']),
    ],
  },
  {
    id: 'food', name: 'Food', icon: 'skCooking',
    rows: [
      // Each fish next to its grilled form, then each fish's dishes on one line, by crop (2026-12-04).
      ...FOOD_FISH.map((f) => chain(ITEMS[f].name, f, DISHES.find((d) => d.fish === f && d.station === 'firepit')!.id)),
      ...FOOD_FISH.map((f): StoreRow => ({
        label: `${ITEMS[f].name} dishes`,
        line: DISHES.filter((d) => d.fish === f && d.crop).sort((a, b) => CROP_ORDER.indexOf(a.crop!) - CROP_ORDER.indexOf(b.crop!)).map((d) => d.id),
      })),
      tiles(['berries', 'cloudberries'], 'Berries'),
    ],
  },
  {
    id: 'farm', name: 'Farm and herbs', icon: 'skFarming',
    rows: [
      tiles(['potato', 'wheat', 'tomato'], 'Crops'),
      chain('Flax', 'flax', 'cord'),
      chain('Hemp', 'hemp', 'rope'),
      tiles(['glimmerleaf', 'marshmint', 'emberthyme', 'starfennel', 'dragonroot', 'doses'], 'Herbs'),
    ],
  },
  {
    id: 'spoils', name: 'Spoils', icon: 'skAttack',
    rows: [
      chain('Hides', 'boarHide', 'leather'),
      chain('Bones', 'bones', 'bonemeal'), // ground at the Farm (2026-12-04: they sat in different groups)
      tiles(['bearPelt', 'wolfFang', 'goblinEar', 'lurkerScale', 'trollFat', 'magmaCrystal', 'guardianCore', 'heartstone']),
    ],
  },
];

export const rowItems = (r: StoreRow): ItemId[] => ('chain' in r ? r.chain : 'line' in r ? r.line : r.tiles);
export const groupItems = (g: StoreGroup): ItemId[] => g.rows.flatMap(rowItems);
