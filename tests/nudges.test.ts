import { describe, expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { tick, itemCap } from '../src/core/engine';
import { projectNudge, skillNudge, storeNudge, workNudges } from '../src/core/nudges';

/** The Iron age, working on the blast furnace (60 planks, 60 bricks, 40 iron bars, 80 nails). */
function ironAge() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.trials = ['bronze'];
  s.projects = ['smithy'];
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.xp.smithing = 1e6; s.xp.construction = 1e6; // past the project's levels
  s.bank = { ironBar: 40, nails: 80 };
  return s;
}

describe('Early nudges (2026-12-03)', () => {
  it('the project nudge names what is short and where to make it', () => {
    const s = ironAge();
    expect(projectNudge(s)).toBe('The blast furnace needs 60 more softwood planks and 60 more bricks. You can make all of them now: softwood planks at the Sawpit and bricks at the Furnace.');
    s.buildings.sawpit = false; // planks can't be made now: no nudge
    expect(projectNudge(s)).toBeNull();
  });

  it('a full store that feeds the project gets a nudge', () => {
    const s = ironAge();
    s.bank.clay = itemCap(s, 'clay')!;
    expect(storeNudge(s)).toMatch(/^Your clay store is full .*Bake bricks at the Furnace makes room, and the blast furnace needs bricks\.$/);
  });

  it('a level the project needs', () => {
    const s = ironAge();
    s.xp.smithing = 0;
    expect(skillNudge(s)).toBe('The blast furnace needs Smithing 18. You\'re at Smithing 1.');
  });

  it('nothing once the blast furnace is built', () => {
    const s = ironAge();
    s.bank.clay = itemCap(s, 'clay')!;
    s.xp.smithing = 0;
    s.projects.push('blastFurnace');
    expect(workNudges(s)).toEqual([]);
  });

  it('a hireling resting beside a full store for 15 minutes gets one log line', () => {
    const s = ironAge();
    s.hirelings = [{ name: 'Bram Holt', job: { kind: 'gather', node: 'clay', phase: 'out', t: 0 }, pack: {} } as never];
    s.bank.clay = itemCap(s, 'clay')!;
    for (let i = 0; i < 20 * 60; i++) tick(s, 1);
    const lines = s.log.filter((l) => l.msg.startsWith('Bram has rested for 15 minutes'));
    expect(lines).toHaveLength(1);
    expect(lines[0].msg).toMatch(/no room for more clay.*give Bram another job\.$/);
  });
});
