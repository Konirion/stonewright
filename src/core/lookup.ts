// Finding a definition by its id or item (2026-12-16). The game asks for these thousands of times a second, and searching
// the lists in data.ts each time was most of its work. Each table is built once, on first use. No DOM.
import { CROPS, DISHES, METALS, NODES, RECIPES, type DishDef, type ItemId, type MetalDef, type NodeDef, type RecipeDef } from './data';

type Crop = (typeof CROPS)[number];

function once<T>(build: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= build());
}
const byId = <T extends { id: string }>(list: () => readonly T[]) => once(() => new Map<string, T>(list().map((x) => [x.id, x])));
function grouped<T>(list: readonly T[], keys: (x: T) => ItemId[]): Map<ItemId, T[]> {
  const out = new Map<ItemId, T[]>();
  for (const x of list) for (const k of keys(x)) { const at = out.get(k); if (at) at.push(x); else out.set(k, [x]); }
  return out;
}

const nodes = byId<NodeDef>(() => NODES);
const recipes = byId<RecipeDef>(() => RECIPES);
const dishes = byId<DishDef>(() => DISHES);
const crops = byId<Crop>(() => CROPS);
const metals = byId<MetalDef>(() => METALS);
const spots = once(() => grouped(NODES, (n) => [n.item]));
const makers = once(() => grouped(RECIPES, (r) => (Object.keys(r.outputs) as ItemId[]).filter((k) => r.outputs[k]! > 0)));
const NONE: readonly never[] = [];

export const findNode = (id: string | null | undefined): NodeDef | undefined => nodes().get(id ?? '');
export const findRecipe = (id: string | null | undefined): RecipeDef | undefined => recipes().get(id ?? '');
export const findDish = (id: string | null | undefined): DishDef | undefined => dishes().get(id ?? '');
export const findCrop = (id: string | null | undefined): Crop | undefined => crops().get(id ?? '');
export const findMetal = (id: string | null | undefined): MetalDef | undefined => metals().get(id ?? '');
/** Every spot an item is gathered at, in data order. */
export const nodesOf = (item: ItemId): readonly NodeDef[] => spots().get(item) ?? NONE;
/** The first spot for an item, in data order. */
export const nodeOf = (item: ItemId): NodeDef | undefined => spots().get(item)?.[0];
/** Every recipe that makes an item, in data order. */
export const recipesFor = (item: ItemId): readonly RecipeDef[] => makers().get(item) ?? NONE;
