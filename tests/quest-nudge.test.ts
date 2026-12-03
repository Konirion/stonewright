import { expect, it } from 'vitest';
import { newGame } from '../src/core/state';
import { ALL_DISCOVERIES } from '../src/core/explore';
import { NODES } from '../src/core/data';
import { questNudge, IDLE_NUDGE_S } from '../src/core/nudges';

/** The Bronze age with a Furnace and Anvil and a Bronze pickaxe: the quest waits on a bronze weapon. */
function bronze() {
  const s = newGame(0);
  s.discovered = [...ALL_DISCOVERIES];
  s.buildings = { furnace: true, anvil: true, sawpit: true };
  s.tools.pickaxe.tier = 1;
  return s;
}

it('the quest nudge names the next step when your job does nothing for the quest (2026-12-03)', () => {
  const s = bronze();
  const wood = NODES.find((n) => n.skill === 'woodcutting')!;
  s.job = { kind: 'gather', node: wood.id, phase: 'out', t: 0 } as never;
  expect(questNudge(s)).toBe('First Forge: forge a Bronze weapon. You can do it now at the Anvil.');
  // Working at the Anvil already: nothing to say.
  s.job = { kind: 'craft', recipe: 'bronzeWeapon' } as never;
  expect(questNudge(s)).toBeNull();
});

it('with no job, the quest nudge waits two minutes, then says so', () => {
  const s = bronze();
  s.job = null;
  expect(questNudge(s, 30)).toBeNull();
  expect(questNudge(s, IDLE_NUDGE_S)).toBe("You've had no job for a while. First Forge: forge a Bronze weapon. You can do it now at the Anvil.");
});
