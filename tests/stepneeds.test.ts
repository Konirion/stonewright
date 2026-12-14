// What a quest step still needs, and the hint for the next one (2026-12-12).
import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { QUESTS, stepDone } from '../src/core/journal';
import { xpForLevel } from '../src/core/formulas';
import { stepHint, stepNeeds } from '../src/core/stepneeds';
import { workNudges } from '../src/core/nudges';

const titanium = QUESTS.find((q) => q.metal === 'titanium')!;
const step = (label: string) => titanium.steps.find((s) => s.label.startsWith(label))!;
const set = (s: GameState, lv: Record<string, number>) => { for (const [k, n] of Object.entries(lv)) s.xp[k as 'cooking'] = xpForLevel(n) + 1; };

/** Past the river bridge with a Titanium pickaxe, at the levels the stats showed a player stuck at. */
function stuck() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.trials = ['bronze', 'iron', 'steel'];
  s.projects = ['smithy', 'blastFurnace', 'bridge'];
  s.buildings = { furnace: true, anvil: true, sawpit: true, plot: true, dock: true, firepit: true, kitchen: true };
  s.tools.pickaxe.tier = 4;
  s.equip.Weapon = 'steel';
  s.tally.titaniumOre = 100;
  set(s, { cooking: 3, smithing: 35, construction: 20, attack: 12, defence: 12 });
  s.bank = { titaniumBar: 10, hardPlanks: 2 };
  s.crowns = 9000;
  return s;
}

describe('Quest step needs', () => {
  it('the training yard lists Cooking 5 and its materials, each with where to get it', () => {
    const s = stuck();
    const needs = stepNeeds(s, step('Build the training yard'));
    expect(needs.map((n) => n.text)).toEqual(['Cooking 5', '20 more firebricks', '28 more hardwood planks']);
    expect(needs[0]).toMatchObject({ at: 3, go: { view: 'work:cooking' } });
    expect(needs[2].go).toEqual({ view: 'work:construction', act: 'craft:saw-hardwood' });
    expect(stepHint(s)).toEqual({ text: "The training yard needs Cooking 5. You're at 3.", go: { view: 'work:cooking' } });
    expect(workNudges(s)[0].text).toBe("The training yard needs Cooking 5. You're at 3.");
  });

  it('a boss step gives the levels to reach first, then says to fight', () => {
    const s = stuck();
    const skabble = () => stepNeeds(s, step('Beat Chief Skabble')).map((n) => n.text);
    expect(skabble()).toEqual(['the training yard', "Chief Skabble is a hard fight below Attack and Defence 30. You're at 12 and 12.", 'Forge a titanium platebody, shield and helm. In weaker armour, monsters there hit you far more often.']);
    s.projects.push('yard');
    set(s, { attack: 30, defence: 31 });
    s.equip = { Weapon: 'titanium', Body: 'titanium', Shield: 'steel', Helm: 'titanium' };
    expect(skabble()).toEqual(['Forge a titanium shield. In weaker armour, monsters there hit you far more often.']);
    s.equip.Shield = 'titanium';
    expect(skabble()).toEqual(['Fight dune goblins on the Saltreach until Chief Skabble turns up. Bring food.']);
  });

  it("the age project shows its levels early and its materials once it's next", () => {
    const s = stuck();
    const ferry = step('Build the island ferry');
    expect(stepNeeds(s, ferry).map((n) => n.text)).toEqual(['Smithing 38']);
    s.projects.push('yard'); s.bosses[4] = 1; s.outposts = { 4: { stock: {} } };
    expect(stepNeeds(s, ferry).some((n) => / more titanium gears$/.test(n.text))).toBe(true);
    expect(stepHint(s)).toBeNull(); // the project's own hints take over
  });

  it('every unfinished step of every quest says something, for a new game and a late one', () => {
    for (const s of [newGame(0), stuck()]) for (const q of QUESTS) for (const st of q.steps) {
      if (!st.need || stepDone(s, st)) continue;
      const needs = stepNeeds(s, st);
      if (!st.gate) expect(needs.length, `${q.name}: ${st.label}`).toBeGreaterThan(0);
      for (const n of needs) expect(n.text, st.label).not.toMatch(/undefined|NaN|\.\./);
    }
  });
});
