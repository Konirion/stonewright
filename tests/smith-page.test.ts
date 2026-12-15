// The Smithing and gathering page changes (2026-12-14): "Smelt n, then forge", and items an hour at a spot.
import { describe, expect, it } from 'vitest';
import { RECIPES } from '../src/core/data';
import { gatherRate, have, inputsOf, nodeById, smeltFor, smeltThen, tick } from '../src/core/engine';
import { xpForLevel } from '../src/core/formulas';
import { newGame, type GameState } from '../src/core/state';

function smith(): GameState {
  const s = newGame(0);
  s.buildings = { furnace: true, anvil: true };
  s.trials = ['bronze'];
  s.xp.smithing = xpForLevel(10);
  return s;
}

describe('Smelt n, then forge', () => {
  it('works out the bars an iron helm is short of and what smelting them takes', () => {
    const s = smith();
    const helm = RECIPES.find((r) => r.id === 'gear-iron-helm')!;
    const bars = helm.inputs.ironBar!;
    s.bank = { ironBar: 1, bronzeBar: 10, ironOre: 100, charcoal: 100 };
    const f = smeltFor(s, helm)!;
    expect(f.smelt.id).toBe('smelt-iron');
    expect(f.bar).toBe('ironBar');
    expect(f.bars).toBe(bars - 1);
    const sm = RECIPES.find((r) => r.id === 'smelt-iron')!;
    expect(f.cost.ironOre).toBeCloseTo(((bars - 1) * inputsOf(s, sm).ironOre!) / sm.outputs.ironBar!, 6); // with craft efficiency
  });

  it('smelts the bars, then forges the helm by itself', () => {
    const s = smith();
    s.bank = { ironBar: 0, bronzeBar: 10, ironOre: 100, charcoal: 100 };
    expect(smeltThen(s, 'gear-iron-helm')).toBeNull();
    expect(s.job?.kind === 'craft' && s.job.recipe).toBe('smelt-iron');
    for (let i = 0; i < 3 * 3600 && !(s.job?.kind === 'craft' && s.job.recipe === 'gear-iron-helm' && have(s, 'ironHelm') >= 1); i += 10) tick(s, 10);
    expect(have(s, 'ironHelm')).toBeGreaterThanOrEqual(1);
  });

  it('says why when there is too little ore', () => {
    const s = smith();
    s.bank = { bronzeBar: 10, ironOre: 1, charcoal: 100 };
    expect(smeltThen(s, 'gear-iron-helm')).toMatch(/^Not enough to smelt \d+ iron bars$/);
    expect(s.job).toBeNull();
  });
});

describe('Items an hour at a spot', () => {
  it('counts the walk, so a far spot gives fewer an hour than its swing time alone', () => {
    const s = newGame(0);
    const near = gatherRate(s, nodeById('stone'));
    expect(near.items).toBeGreaterThan(0);
    expect(near.xp).toBeGreaterThan(0);
    s.dropMode = true;
    const drop = gatherRate(s, nodeById('stone'));
    expect(drop.items).toBe(0);
    expect(drop.xp).toBeGreaterThan(near.xp); // no walking home
  });
});

describe('Gear costs (2026-12-14)', () => {
  it('a set is still 24 bars: sword 8, platebody 8, shield 5, helm 3', () => {
    const bars = (slot: string) => RECIPES.find((r) => r.id === `gear-iron-${slot}`)!.inputs.ironBar;
    expect(['weapon', 'body', 'shield', 'helm'].map(bars)).toEqual([8, 8, 5, 3]);
  });
  it('from Cobalt up only the sword and platebody take a cut gem, and only they have a rough-gem recipe', () => {
    const gem = (slot: string) => RECIPES.find((r) => r.id === `gear-mithril-${slot}`)!.inputs.cutRuby ?? 0;
    expect(['weapon', 'body', 'shield', 'helm'].map(gem)).toEqual([1, 1, 0, 0]);
    expect(RECIPES.filter((r) => r.id.startsWith('gear-cobalt-') && r.id.endsWith('-rough')).map((r) => r.id).sort())
      .toEqual(['gear-cobalt-body-rough', 'gear-cobalt-weapon-rough']);
  });
});
