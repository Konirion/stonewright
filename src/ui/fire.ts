// The cooking fire's fuel picker (2026-12-14). On the Cooking page, and since 2026-12-15 on the card of a hireling who cooks.
import { ITEMS, type ItemId } from '../core/data';
import { FUELS, fuelCooks, have } from '../core/engine';
import { choice } from './choice';
import { fmt } from './helpers';
import { ic } from './icons';
import { state } from './store';

export const cooks = (n: number): string => `${n} cook${n === 1 ? '' : 's'}`;
export function fuelPicker(label: string): string {
  // Charcoal is always listed: it's the one that's only burned when picked.
  const fuels = FUELS.filter((k) => have(state, k) >= 1 || k === state.fuelFrom || k === 'charcoal').map((k) => ({ value: k as string, label: ITEMS[k].name, note: `${cooks(fuelCooks(k))} each · have ${fmt(have(state, k))}`, icon: ic(k) }));
  return `<div class="assign">${label} ${choice('fuel', 'Refuel the fire with', state.fuelFrom ?? '', [{ value: '', label: 'Any wood', note: 'Whichever wood you have the fullest store of' }, ...fuels], (v) => { state.fuelFrom = (v || undefined) as ItemId | undefined; })}</div>`;
}
