// "Where your speed comes from" (2026-12-01): every speed bonus on a skill, shown in its Details sheet, in the three
// groups the game uses (design doc: Bonuses). Gear multiplies, the town and what you've earned add together, and
// Legacy multiplies on top. Haste, a potion, shortens every step, trips too.
import { MAGMA, SkillId, TOOL_TIERS } from '../core/data';
import { buffEffect, enchantBonus, speedParts, toolRung } from '../core/engine';
import { tackleMult, toolPower } from '../core/formulas';
import { diarySmeltMult } from '../core/journal';
import { legacyBonus, oldSmithsMult } from '../core/legacy';
import { state } from './store';

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${+(Math.abs(x) * 100).toFixed(1)}%`;
const times = (x: number) => `×${x.toFixed(2)}`;
const row = (label: string, value: string) => `<div class="sk-row bonus"><span>${label}</span><b>${value}</b></div>`;

export function speedBreakdown(sk: SkillId): string {
  // Gear (gathering only): the tool's tier and +n, and enchanting; fishing has tackle.
  const gear: string[] = [];
  const tool = sk === 'mining' ? 'pickaxe' : sk === 'woodcutting' ? 'axe' : null;
  if (tool) {
    const t = state.tools[tool];
    gear.push(row(`${TOOL_TIERS[t.tier]} ${tool}${t.plus ? ` +${t.plus}` : ''}`, times(toolPower(toolRung(t.tier), t.plus))));
    const e = enchantBonus(state, `tool:${tool}` as 'tool:pickaxe');
    if (e > 0) gear.push(row('Enchanting', pct(e)));
  }
  if (sk === 'fishing' && state.tackle > 0) gear.push(row(`Tackle level ${state.tackle}`, times(tackleMult(state.tackle))));
  const parts = speedParts(state, sk);
  const town = parts.map((p) => row(p.label, pct(p.value)));
  const sum = parts.reduce((a, p) => a + p.value, 0);
  const legacy = legacyBonus(state);
  const haste = buffEffect(state, 'haste');
  // Smelting has three extras of its own (Smithing).
  const smelt: string[] = [];
  if (sk === 'smithing') {
    if (state.crystalHeat > 0) smelt.push(row('A magma crystal in the furnace', times(MAGMA.speed)));
    if (diarySmeltMult(state) > 1) smelt.push(row('The Ashen Steps diary', times(diarySmeltMult(state))));
    if (oldSmithsMult(state) > 1) smelt.push(row('Legacy of the Old Smiths', times(oldSmithsMult(state))));
  }
  return `<h4>Where your speed comes from</h4>
    ${gear.length ? `<div class="meta">Gear (multiplies)</div>${gear.join('')}` : ''}
    <div class="meta">Town and earned (adds up: ${pct(sum)} in all)</div>${town.join('') || row('Nothing yet', '+0%')}
    ${sk === 'mining' || sk === 'woodcutting' || sk === 'fishing' ? '<div class="meta">An area build adds 10% at the spots in its area.</div>' : ''}
    ${legacy > 0 ? `<div class="meta">Legacy (multiplies)</div>${row('Legacy held', pct(legacy))}` : ''}
    ${haste > 0 ? `<div class="meta">Potion</div>${row('Haste (every step, trips too)', pct(haste))}` : ''}
    ${smelt.length ? `<div class="meta">Smelting only</div>${smelt.join('')}` : ''}`;
}
