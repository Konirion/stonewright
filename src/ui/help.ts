// "What now?": a small sheet with up to three pointers for where you are right now, and a few lines on how the game
// works. It nudges; it doesn't solve (plain text, no numbers or formulas beyond what the screens already show).
import { ITEMS, type ItemId } from '../core/data';
import { have, itemCap, nodeById } from '../core/engine';
import { hireLock } from '../core/hirelings';
import { deliverLock } from '../core/town';
import { bedReadyAt, plotTended } from '../core/engine';
import { currentRunway, nextGoal } from './job';
import { hasNew } from './reveals';
import { state, ui } from './store';

export interface Pointer { text: string; act?: string; label?: string }

/** What's worth doing now, most pressing first (at most three). */
export function pointers(): Pointer[] {
  const out: Pointer[] = [];
  const j = state.job;
  if (!j) out.push({ text: state.hirelings.length ? "You're not working on anything. Pick a job: your crew keeps going either way, but you learn fastest by doing." : "You're not working on anything. Pick a job: gathering is how everything starts.", act: 'mypick', label: 'Pick a job' });
  // A full Storehouse throws work away.
  if (j?.kind === 'gather') {
    const item = nodeById(j.node).item as ItemId;
    const cap = itemCap(state, item);
    if (cap !== null && have(state, item) >= cap - 1) out.push({ text: `The Storehouse is full of ${ITEMS[item].name.toLowerCase()}. Use some up, build up its store, or change jobs.`, act: 'atab:build', label: 'Camp' });
  }
  const r = j ? currentRunway() : null;
  if (r?.kind === 'out' && r.seconds !== null && r.seconds < 15 * 60) out.push({ text: 'Your job is about to run out of materials. Gather what it uses, or line up the next job.' });
  // Things waiting on you.
  const ready = state.board.list.find((c) => !c.bounty && !deliverLock(state, c));
  if (ready) out.push({ text: `You have what the town wants: ${ITEMS[ready.item].name.toLowerCase()} for a commission. Deliver it for crowns.`, act: 'atab:town', label: 'Town' });
  if (state.applicant && !hireLock(state)) out.push({ text: `${state.applicant.name} is waiting at the Inn, and you can afford to hire them.`, act: 'atab:crew', label: 'Crew' });
  const idle = state.hirelings.find((h) => !h.job && !h.unpaid);
  if (idle) out.push({ text: `${idle.name.split(' ')[0]} has nothing to do. Give them a job.`, act: 'atab:crew', label: 'Crew' });
  if (state.beds.some((b, i) => b.plantedAt === null && !plotTended(state, i))) out.push({ text: 'A plot on the Farm is empty. Plant something: crops grow while you do other work.', act: 'skill:farming', label: 'Farm' });
  else if (state.beds.some((b, i) => !plotTended(state, i) && b.plantedAt !== null && b.left > 0 && state.farmTime >= (bedReadyAt(b) ?? Infinity))) out.push({ text: 'Crops are ready on the Farm. Harvest them before you replant.', act: 'skill:farming', label: 'Farm' });
  if (hasNew((v) => v === 'build' || v.startsWith('build:'))) out.push({ text: 'Something new can be built.', act: 'atab:build', label: 'Camp' });
  // The long goal last, so a pressing thing comes first.
  const goal = nextGoal();
  if (goal) {
    const tab = /Furnace|Sawpit|Anvil|the Farm/.test(goal) && !/blast furnace/.test(goal) ? ['atab:build', 'Camp']
      : /smithy|blast furnace|bridge|ferry|outpost|high pass|ash road|old way|old forge|commission|the Inn/i.test(goal) ? ['atab:town', 'Town'] : null;
    out.push(tab ? { text: goal, act: tab[0], label: tab[1] } : { text: goal });
  }
  return out.slice(0, 3);
}

/** A few lines on how the game works, the same for everyone. */
const BASICS = [
  'You do one job at a time. Hirelings work alongside you, more slowly, and keep working while you do something else.',
  'Raw materials (ore, logs, fish and crops) are capped by your Storehouse. Anything over the cap is lost, so build it up as you go. Things you make have no cap.',
  'Gathering means walking out, filling your pack and walking home. Bigger packs, carts and outposts make far places worth working.',
  'While you\'re away the game keeps going, up to a limit (a few hours at first).',
  'Each age opens with a big town project. The Journal\'s quest says what comes next.',
  'Exploring finds new places to gather and fight. Far from home, each stretch of exploring uses one piece of food.',
];

export function openHelp(): void {
  ui.picker = null;
  ui.skillSheet = null;
  ui.myPicker = null;
  ui.choice = null;
  ui.help = true;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}

export function renderHelp(): string {
  if (!ui.help) return '';
  const ps = pointers();
  const rows = ps.length
    ? ps.map((p) => `<div class="help-row"><p>${p.text}</p>${p.act ? `<button class="ghost-btn" data-act="helpgo:${p.act}">${p.label ?? 'Go'}</button>` : ''}</div>`).join('')
    : '<p class="empty">Nothing pressing. Keep doing what you\'re doing.</p>';
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="What now?">
      <div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>What now?</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
      <div class="sheet-list sk-body">${rows}
        <h4>How it works</h4>${BASICS.map((b) => `<p class="help-basic">${b}</p>`).join('')}</div>
    </div>`;
}
