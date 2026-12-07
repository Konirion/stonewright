// The Bestiary (a Journal tab, 2026-12-01): every enemy you've fought, its stats, how you match up, and what it has
// dropped for you. Enemies you haven't fought stay off the page, and so does a boss you haven't met.
import { BOSS, ENEMIES, ITEMS, type ItemId } from '../core/data';
import { areaLoot, hitChance, theirHitChance } from '../core/combat';
import { areaName } from '../core/explore';
import { fmt } from './helpers';
import { gi, ic } from './icons';
import { state } from './store';

/** Something to show: at least one enemy fought. */
export const bestiaryKnown = (): boolean => ENEMIES.some((e) => (state.tally[`kill:${e.area}`] ?? 0) > 0 || (state.bosses[e.area] ?? 0) > 0);

const pct = (x: number) => `${Math.round(x * 100)}%`;
/**
 * What kills in an area have dropped. Fights before the bestiary (2026-12-01) weren't recorded, and drops changed
 * then too, so the list starts from your next fights.
 */
function lootSeen(area: number): ItemId[] {
  const all = [...areaLoot(area), 'sapphire', 'emerald', 'ruby', 'diamond'] as ItemId[];
  const recorded = all.filter((k) => (state.tally[`loot:${area}:${k}`] ?? 0) > 0);
  return recorded;
}

export function renderBestiary(): string {
  const seen = ENEMIES.filter((e) => (state.tally[`kill:${e.area}`] ?? 0) > 0 || (state.bosses[e.area] ?? 0) > 0).sort((a, b) => a.area - b.area);
  if (!seen.length) return '<p class="empty">Nothing fought yet.</p>';
  return `<p class="hint">Everything you've fought, and what it has dropped.</p>` + seen.map((e) => {
    const kills = state.tally[`kill:${e.area}`] ?? 0;
    const beaten = state.bosses[e.area] ?? 0;
    // Drops seen: the signature drop once found, then everything a kill here has given you.
    const drops: ItemId[] = [
      ...(state.found.includes(e.drop) ? [e.drop] : []),
      ...lootSeen(e.area),
    ];
    const dropIcons = drops.length
      ? drops.map((k) => `<span class="amt" title="${ITEMS[k].name}${k === e.drop ? ' (its own drop)' : ''}">${ic(k)}</span>`).join(' ')
      : '<span class="meta">nothing yet</span>';
    const boss = beaten
      ? `<div class="meta">${gi('combat')} <b>${e.boss}</b> · beaten ${beaten > 1 ? `${beaten} times` : 'once'} · ${fmt(e.hp * BOSS.hp)} HP · hits up to ${Math.round(e.maxHit * BOSS.hit)} · defence ${e.defence + BOSS.defence}</div>`
      : '<div class="meta">Something bigger lives here too.</div>';
    return `<div class="row beast"><div>
      <div class="name">${gi('combat')} ${e.name} <span class="meta">· ${areaName(e.area)} · ${fmt(kills)} beaten</span></div>
      <div class="meta">Level ${e.level} · ${fmt(e.hp)} HP · hits up to ${e.maxHit} · defence ${e.defence} · you hit ${pct(hitChance(state, e))}, it hits ${pct(theirHitChance(state, e))}</div>
      <div class="kit-line"><span class="meta">Drops</span><span class="kit-icons">${dropIcons}</span></div>
      ${boss}
    </div></div>`;
  }).join('');
}
