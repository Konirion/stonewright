// "Where your speed comes from" (2026-12-01): every speed bonus on a skill, shown in its Details sheet, in the three
// groups the game uses (design doc: Bonuses). Gear multiplies, the town and what you've earned add together, and
// Legacy multiplies on top. Haste, a potion, shortens every step, trips too.
import { BUILDINGS, BUILDING_WORK, type BuildingId, MAGMA, SkillId, TOOL_TIERS } from '../core/data';
import { riteEffect, buffEffect, buildingLevel, enchantBonus, speedParts, toolRung } from '../core/engine';
import { tackleMult, toolPower, workbenchSpeed } from '../core/formulas';
import { diarySmeltMult } from '../core/journal';
import { legacyBonus, oldSmithsMult } from '../core/legacy';
import { METALS } from '../core/data';
import { WALL, wallMult } from '../core/star';
import { fmt } from './helpers';
import { state } from './store';

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${+(Math.abs(x) * 100).toFixed(1)}%`;
const times = (x: number) => `×${x.toFixed(2)}`;
const row = (label: string, value: string) => `<div class="sk-row bonus"><span>${label}</span><b>${value}</b></div>`;

/** Which skill each levelled building's work trains. */
const SKILL_OF_WORK: Partial<Record<BuildingId, SkillId>> = {
  furnace: 'smithing', anvil: 'smithing', sawpit: 'construction', masons: 'construction', kitchen: 'cooking', bench: 'crafting',
  still: 'herblore', plot: 'farming', dock: 'fishing', sanctum: 'magic',
};

/** The late metals' slowness (star.ts WALL), for the ones you can work now; '' when none is slow. */
export function wallNote(): string {
  const slow = METALS.filter((m, i) => WALL[m.rung] && state.trials.includes(METALS[i - 1].id)).map((m) => ({ name: m.name, rung: m.rung }));
  if (state.trials.includes('orichalcum')) slow.push({ name: 'Seam ore', rung: 10 });
  const rows = slow.filter((m) => wallMult(state, m.rung) > 1.005).map((m) => `${m.name} ${+wallMult(state, m.rung).toFixed(1)} times as long, until you've earned ${WALL[m.rung].need} Legacy`);
  return rows.length ? `<p class="hint wall-note">The late metals take longer to mine, smelt and forge: ${rows.join('; ')}. You've earned ${fmt(state.legacy.earned)} so far, and earn more by retiring.</p>` : '';
}

export function speedBreakdown(sk: SkillId): string {
  // Gear (gathering only): the tool's tier and +n, and enchanting; fishing has tackle.
  const gear: string[] = [];
  const tool = sk === 'mining' ? 'pickaxe' : sk === 'woodcutting' ? 'axe' : sk === 'farming' ? 'hoe' : null;
  if (tool) {
    const t = state.tools[tool];
    gear.push(row(`${TOOL_TIERS[t.tier]} ${tool}${t.plus ? ` +${t.plus}` : ''}`, times(toolPower(toolRung(t.tier), t.plus))));
    const e = enchantBonus(state, `tool:${tool}` as 'tool:pickaxe');
    if (e > 0) gear.push(row('Enchanting', pct(e)));
  }
  if (sk === 'fishing' && state.tackle > 0) gear.push(row(`Tackle level ${state.tackle}`, times(tackleMult(state.tackle))));
  if (sk === 'fishing' && enchantBonus(state, 'tackle') > 0) gear.push(row('Enchanting', pct(enchantBonus(state, 'tackle'))));
  const parts = speedParts(state, sk);
  const town = parts.map((p) => row(p.label, pct(p.value)));
  // Buildings (2026-12-02): each one speeds only the work done there, on top of the rest.
  const homes = BUILDINGS.filter((b) => BUILDING_WORK[b.id] && state.buildings[b.id] && b.id !== 'firepit' && b.id !== 'plot' && SKILL_OF_WORK[b.id] === sk); // the Farm's give yield
  const bld = homes.map((b) => row(`${b.name} level ${buildingLevel(state, b.id)} (${BUILDING_WORK[b.id]!.toLowerCase()})`, pct(workbenchSpeed(buildingLevel(state, b.id)) - 1)));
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
    ${sk === 'mining' || sk === 'smithing' ? wallNote() : ''}
    ${gear.length ? `<div class="meta">Gear (multiplies)</div>${gear.join('')}` : ''}
    ${bld.length ? `<div class="meta">Buildings (each adds to the work done there)</div>${bld.join('')}` : ''}
    <div class="meta">Town and earned (adds up: ${pct(sum)} in all)</div>${town.join('') || row('Nothing yet', '+0%')}
    ${sk === 'mining' || sk === 'woodcutting' || sk === 'fishing' ? '<div class="meta">An area build adds 10% at the spots in its area.</div>' : ''}
    ${legacy > 0 ? `<div class="meta">Legacy (multiplies)</div>${row('Legacy held', pct(legacy))}` : ''}
    ${haste > 0 ? `<div class="meta">Potion</div>${row('Haste (every step, trips too)', pct(haste))}` : ''}
    ${riteEffect(state, 'maker') > 0 && ['smithing', 'construction', 'crafting', 'herblore', 'cooking'].includes(sk) ? `<div class="meta">Rite</div>${row('Rite of the Maker', pct(riteEffect(state, 'maker')))}` : ''}
    ${smelt.length ? `<div class="meta">Smelting only</div>${smelt.join('')}` : ''}`;
}
