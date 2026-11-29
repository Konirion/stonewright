import './style.css';
import { installIconSprite, ICON_CREDITS } from './icons';
import { pushSupported, notifyOn, enableNotify, disableNotify, loadPush, scheduleAway } from './push';
import { forecast } from '../core/forecast';
import { buildOutpost, upgradeBuilding, upgradeOutpost } from '../core/outposts';
import { type AttrId } from '../core/skillinfo';
import { EnchantTarget, BuffId, RingId, WorkshopTrack, BuildingId, FishToolId, ProjectId, ItemId, PoolId, SKILLS, SkillId, ToolSlot, WorkbenchSkill } from '../core/data';
import { assignCart, buildCart, setAltar, upgradeAltar, addStrap, found, craftRing, setBuff, upgradeRing, upgradeWorkshop, wearRing, bedReadyAt, buyBed, craftFishTool, setBedCrop, build, craftPack, craftTool, setPlots, headHome, log, setJob, stepDuration, upgradeStorehouse, upgradeTool, upgradeWorkbench } from '../core/engine';
import { OFFLINE_LIMIT_S, levelProgress } from '../core/formulas';
import { buildRoad, DAY_S, advance, toggleSell, buildProject, displayTrophy, reroll, deliver, secondsToRefresh, upgradeInn } from '../core/town';
import { assign, hire, payNow, turnAway } from '../core/hirelings';
import { GameState, clearLocal, deserialize, newGame, saveLocal, serialize } from '../core/state';
import { doResearch } from '../core/journal';
import { buildStrongroom, buyHeirloom, keepBook, retire, retireLock, retirePoints } from '../core/legacy';
import { Style, autoEquip, fightJob } from '../core/combat';
import { dur } from './helpers';
import { offlineCatchUp, openMyPicker, renderClock, renderJob, renderMobileTop, renderMyPicker, renderTop } from './job';
import { markSeen, refreshNew, viewOf } from './reveals';
import { openSkillSheet, renderSkillSheet, renderSkills } from './skills';
import { banner, setBanner, setState, state, ui } from './store';
import { closePicker, openPicker, renderPicker } from './tab-crew';
import { renderActions, renderBank, renderLog, renderMobileNav } from './tab-store';
offlineCatchUp();
autoEquip(state); // saves from before gear went on by itself

window.addEventListener('popstate', () => { if (ui.picker || ui.skillSheet || ui.myPicker) { closePicker(true); render(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (ui.picker || ui.skillSheet || ui.myPicker)) { closePicker(); render(); } });

// ---------- Render loop ----------

const $ = (id: string) => document.getElementById(id)!;
$('bank').innerHTML = '<h2>Storehouse</h2><input class="search" type="search" placeholder="Search items" aria-label="Search items" id="bank-search"><div id="bank-body"></div>';
($('bank-search') as HTMLInputElement).addEventListener('input', (e) => { ui.search = (e.target as HTMLInputElement).value; render(); });

const cache: Record<string, string> = {};
function put(id: string, html: string): void {
  if (cache[id] === html) return;
  const el = $(id);
  // Don't redraw a panel while one of its dropdowns is open: the redraw would replace it, and the pick would be lost
  // (the Crew panel changes every frame while a hireling works). The change handler blurs the select, so it catches up.
  const open = document.activeElement;
  if (open instanceof HTMLSelectElement && el.contains(open)) return;
  cache[id] = html;
  el.innerHTML = html;
}

function render(): void {
  refreshNew();
  put('top-meta', renderTop());
  put('menu', ui.menuOpen ? `<div class="menu-pop" role="menu"><button data-act="export">Export save</button><button data-act="import">Import save</button>${pushSupported() ? `<button data-act="notify">${notifyOn() ? 'Turn off away alerts' : 'Alert me while away…'}</button>` : ''}<button data-act="reset" class="danger">Reset game…</button><p class="credits">Material icons by ${ICON_CREDITS.join(', ')} from <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, recoloured.</p></div>` : '');
  put('clock', renderClock());
  if (!banner && state.trials.includes('cobalt') && state.seenEnd !== 'cobalt') {
    setBanner('<div class="banner"><div><h3>You\'ve reached the last tier in this version</h3><p>The High Pass is as far as this version goes; Mistmere and the Mithril age come later. Everything keeps running: keep levelling, fill commissions, pave roads, build up your crew and town. Mithril and beyond come in a later version.</p></div><button data-act="seenend">OK</button></div>');
  }
  put('banner', banner);
  put('skills', renderSkills());
  put('job', renderJob());
  put('actions', renderActions());
  put('bank-body', renderBank());
  put('log', renderLog());
  put('mnav', renderMobileNav());
  put('mtop', renderMobileTop());
  put('picker', renderPicker() || renderSkillSheet() || renderMyPicker());
  document.body.dataset.mtab = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  // Continuous bars are set directly so the panels above only rebuild on real changes.
  document.querySelectorAll<HTMLElement>('[data-str]').forEach((el) => { el.style.width = `${levelProgress(state.strength) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-agi]').forEach((el) => { el.style.width = `${levelProgress(state.agility) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-lead]').forEach((el) => { el.style.width = `${levelProgress(state.leadership) * 100}%`; });
  for (const s of SKILLS) {
    document.querySelectorAll<HTMLElement>(`[data-xp="${s.id}"]`).forEach((el) => { el.style.width = `${levelProgress(state.xp[s.id]) * 100}%`; });
  }
  document.querySelectorAll<HTMLElement>('[data-bed-left]').forEach((el) => {
    const b = state.beds[Number(el.dataset.bedLeft)];
    const at = b ? bedReadyAt(b) : null;
    el.textContent = at === null ? '' : `ready in ${dur(Math.max(0, at - state.farmTime))}`;
  });
  const refreshLeft = document.querySelector<HTMLElement>('[data-refresh-left]');
  if (refreshLeft) refreshLeft.textContent = dur(secondsToRefresh(state.time));
  const hand = document.querySelector<HTMLElement>('[data-dayhand]');
  if (hand) hand.style.transform = `rotate(${(state.time % DAY_S) / DAY_S * 360}deg)`;
  const steps = document.querySelectorAll<HTMLElement>('[data-step]'); // the job panel, and the phone's job strip
  if (steps.length && state.job) {
    const d = stepDuration(state, state.job);
    steps.forEach((el) => { el.style.width = `${Math.min(100, (state.job!.t / d) * 100)}%`; });
    const lbl = document.querySelector<HTMLElement>('[data-step-label]');
    if (lbl) lbl.textContent = `${Math.max(0, d - state.job.t).toFixed(1)} s left`;
  }
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, OFFLINE_LIMIT_S);
  last = now;
  advance(state, dt);
  state.lastTick = Date.now();
  render();
  requestAnimationFrame(frame);
}

// Background tabs pause requestAnimationFrame, so catch up when the tab comes back.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveLocal(state); scheduleAway(forecast(state, Date.now())); return; }
  scheduleAway([]); // back in the game: cancel the away notifications
  offlineCatchUp();
  last = performance.now();
});
setInterval(() => saveLocal(state), 10_000);
window.addEventListener('beforeunload', () => saveLocal(state));

// ---------- Input ----------

function act(a: string): void {
  const [cmd, x, y] = a.split(':');
  let err: string | null = null;
  const viewBefore = viewOf();
  switch (cmd) {
    case 'gather': setJob(state, { kind: 'gather', node: x, phase: 'out', t: 0 }); break;
    case 'craft': setJob(state, { kind: 'craft', recipe: x, t: 0 }); break;
    case 'farm': setJob(state, { kind: 'farm', t: 0 }); break;
    case 'cook': setJob(state, { kind: 'cook', dish: x as ItemId, t: 0 }); break;
    case 'bed': err = buyBed(state); break;
    case 'fishtool': err = craftFishTool(state, x as FishToolId); break;
    case 'ring': err = craftRing(state, x as RingId); break;
    case 'ringup': err = upgradeRing(state, x as RingId); break;
    case 'wear': wearRing(state, x as RingId); break;
    case 'workshop': err = upgradeWorkshop(state, x as WorkshopTrack); break;
    case 'altarup': err = upgradeAltar(state); break;
    case 'strap': err = addStrap(state); break;
    case 'study': err = doResearch(state, x); break;
    case 'heir': err = buyHeirloom(state, x); break;
    case 'keepbook': err = keepBook(state, x); break;
    case 'strongroom': err = buildStrongroom(state); break;
    case 'retire': {
      const p = retirePoints(state).total;
      if (!retireLock(state) && confirm(`Retire and start a new run? You keep ${p} new Legacy, your diaries, secrets, achievements and masteries. Everything else starts over.`)) {
        setState(retire(state));
        setBanner('');
        saveLocal(state);
      }
      break;
    }
    case 'dropmode': state.dropMode = !state.dropMode; break;
    case 'road': err = buildRoad(state); break;
    case 'scale': ui.enchScale = !ui.enchScale; break;
    case 'bonemeal': state.useBonemeal = !state.useBonemeal; break;
    case 'fight': setJob(state, fightJob(Number(x))); break;
    case 'seenend': state.seenEnd = 'cobalt'; setBanner(''); break;
    case 'cart': err = buildCart(state); break;
    case 'cartme': err = assignCart(state, 'you', x === 'give'); break;
    case 'cartfor': err = assignCart(state, Number(x), y === 'give'); break;
    case 'pick': openPicker(Number(x)); break;
    case 'skillinfo': openSkillSheet(x as SkillId | AttrId); break;
    case 'pickgroup':
      if (ui.picker) { ui.picker.group = a.slice('pickgroup:'.length); document.querySelector('.sheet-list')?.scrollTo({ top: 0 }); }
      break;
    case 'pickclose': closePicker(); break;
    case 'mypick': openMyPicker(); break;
    case 'mypickgroup':
      if (ui.myPicker) { ui.myPicker.group = a.slice('mypickgroup:'.length); document.querySelector('.sheet-list')?.scrollTo({ top: 0 }); }
      break;
    case 'myjob': {
      const row = ui.myPicker?.rows[Number(x)];
      if (row) { setJob(state, row.job); ui.mobileStore = false; }
      closePicker();
      break;
    }
    case 'pickjob': { // pickjob:<hireling>:<job id>, and job ids have colons of their own
      const rest = a.slice('pickjob:'.length);
      const cut = rest.indexOf(':');
      err = assign(state, Number(rest.slice(0, cut)), rest.slice(cut + 1));
      closePicker();
      break;
    }
    case 'enchant': setJob(state, { kind: 'enchant', target: ui.enchTarget, pool: ui.enchPool, tier: ui.enchTier, t: 0, scale: ui.enchScale && found(state, 'lurkerScale') }); break;
    case 'deliver': err = deliver(state, Number(x)); break;
    case 'inn': err = upgradeInn(state); break;
    case 'hire': err = hire(state); break;
    case 'reroll': err = reroll(state, Number(x)); break;
    case 'project': err = buildProject(state, x as ProjectId); break;
    case 'outpost': err = buildOutpost(state, Number(x)); break;
    case 'outpostup': err = upgradeOutpost(state, Number(x)); break;
    case 'obuild': err = upgradeBuilding(state, Number(x)); break;
    case 'trophy': err = displayTrophy(state, x); break;
    case 'turnaway': turnAway(state, Math.floor(state.time / 600)); break;
    case 'paynow': err = payNow(state, Number(x)); break;
    case 'bench': err = upgradeWorkbench(state, x as WorkbenchSkill); break;
    case 'stop': setJob(state, null); break;
    case 'home': headHome(state); break;
    case 'build': err = build(state, x as BuildingId); break;
    case 'tool': err = craftTool(state, x as ToolSlot, Number(y)); break;
    case 'upg': err = upgradeTool(state, x as ToolSlot); break;
    case 'pack': err = craftPack(state, x); break;
    case 'store': err = upgradeStorehouse(state, x as PoolId); break;
    case 'atab': ui.actionsTab = x; ui.mobileStore = false; break;
    case 'explorepage': ui.explorePage = true; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'explore': setJob(state, { kind: 'explore', area: Number(x), t: 0 }); break;
    case 'skill': ui.explorePage = false; ui.skill = x as SkillId; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'mtab':
      // Phones: the bottom bar. Store shows the Storehouse; More is the Journal plus the log.
      ui.mobileStore = x === 'store';
      if (x !== 'store') ui.actionsTab = x === 'more' ? 'journal' : x;
      window.scrollTo({ top: 0 });
      break;
    case 'sect': ui.open[x] = y !== '1'; break; // y is whether it was open
    case 'btab': ui.bankTab = x as SkillId; break;
    case 'dismiss': setBanner(''); break;
    case 'unsell': toggleSell(state, x as ItemId); break;
    case 'reload': saveLocal(state); location.reload(); return;
    case 'menu': ui.menuOpen = !ui.menuOpen; break;
    case 'logf': ui.logFilter = x as typeof ui.logFilter; break;
    case 'export': ui.menuOpen = false; exportSave(); break;
    case 'import': ui.menuOpen = false; importSave(); break;
    case 'notify':
      ui.menuOpen = false;
      if (notifyOn()) disableNotify().then(() => { log(state, 'Away alerts are off.', Date.now()); render(); });
      else enableNotify().then((e) => {
        log(state, e ?? 'Away alerts are on. When you leave the game, your phone will tell you when the Storehouse fills, someone stops working, or time away stops counting.', Date.now());
        render();
      });
      break;
    case 'reset':
      ui.menuOpen = false;
      if (confirm('Start over? This deletes your save in this browser and cannot be undone.')) {
        clearLocal(); setState(newGame()); setBanner('');
      }
      break;
  }
  if (err) log(state, err, Date.now());
  if (viewOf() !== viewBefore) markSeen(viewBefore);
  saveLocal(state);
  render();
}

function exportSave(): void {
  const code = btoa(unescape(encodeURIComponent(serialize(state))));
  navigator.clipboard?.writeText(code).then(
    () => { setBanner('<div class="banner"><div><h3>Save copied</h3><p>Your save code is on the clipboard. Paste it into Import save to restore it.</p></div><button data-act="dismiss">OK</button></div>'); render(); },
    () => prompt('Copy your save code:', code),
  ) ?? prompt('Copy your save code:', code);
}

function importSave(): void {
  const code = prompt('Paste a save code:');
  if (!code) return;
  let next: GameState | null = null;
  try { next = deserialize(decodeURIComponent(escape(atob(code.trim())))); } catch { next = null; }
  if (!next) { alert('That is not a valid Stonewright save.'); return; }
  setState(next);
  offlineCatchUp();
}

// Act on pointerdown so a re-render between press and release can't eat the click.
let pointerAt = 0;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (ui.menuOpen && !(e.target as HTMLElement).closest('.top-actions')) { ui.menuOpen = false; render(); }
  // Mouse clicks act on press, so a button that re-renders under the cursor still registers. Touch and pen wait
  // for the click event below, which the browser only fires for a tap, not a scroll or a drag.
  if (e.pointerType !== 'mouse') return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!b || b.disabled) return;
  pointerAt = performance.now();
  e.preventDefault();
  act(b.dataset.act!);
});
document.addEventListener('change', (e) => {
  // Let go of the dropdown so its panel can redraw (see put).
  if (e.target instanceof HTMLSelectElement) e.target.blur();
  const styleSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-style]');
  if (styleSel) { state.style = styleSel.value as Style; saveLocal(state); render(); return; }
  const altarSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-altar]');
  if (altarSel) {
    setAltar(state, altarSel.value === '' ? null : altarSel.value as EnchantTarget);
    saveLocal(state); render(); return;
  }
  const enchSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-ench]');
  if (enchSel) {
    if (enchSel.dataset.ench === 'target') ui.enchTarget = enchSel.value as EnchantTarget;
    if (enchSel.dataset.ench === 'pool') ui.enchPool = enchSel.value as PoolId;
    if (enchSel.dataset.ench === 'tier') ui.enchTier = Number(enchSel.value);
    render(); return;
  }
  const buffSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-buff]');
  if (buffSel) {
    const err = setBuff(state, buffSel.dataset.buff as BuffId, buffSel.value === '' ? null : Number(buffSel.value));
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const plotsSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-plots]');
  if (plotsSel) {
    const err = setPlots(state, Number(plotsSel.dataset.plots), Number(plotsSel.value));
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const targetSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-chain-target]');
  if (targetSel) {
    const h = state.hirelings.find((x) => x.id === Number(targetSel.dataset.chainTarget));
    if (h) h.chainTarget = Number(targetSel.value);
    saveLocal(state); render(); return;
  }
  const bedSel = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-bed-crop]');
  if (bedSel) {
    const err = setBedCrop(state, Number(bedSel.dataset.bedCrop), bedSel.value as ItemId);
    if (err) log(state, err, Date.now());
    saveLocal(state); render(); return;
  }
  const add = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-selladd]');
  if (add) { if (add.value) toggleSell(state, add.value as ItemId); saveLocal(state); render(); return; }
});
document.addEventListener('click', (e) => {
  if (performance.now() - pointerAt < 800) return;
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (b && !b.disabled) act(b.dataset.act!); // taps on a phone, and keyboard activation
});

document.getElementById('ver')!.textContent = `v${__APP_VERSION__}`;
installIconSprite();
render();
requestAnimationFrame(frame);

// Installable web app: the service worker (built by vite.config.ts) keeps a copy for playing offline.
// When a new version arrives it takes over at once; the banner offers a reload to start using it.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const sw = navigator.serviceWorker;
  const hadOne = !!sw.controller;
  const reg = sw.register('./sw.js').catch(() => null); // without it there's no offline play, nothing worse
  loadPush().catch(() => { /* no alerts this visit */ });
  // The browser only looks for a new version on a page load, and a phone app comes back from the background
  // without one. So look again whenever the game comes back, and every half hour while it's open.
  const check = () => { reg.then((r) => r?.update()).catch(() => { /* offline */ }); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 30 * 60 * 1000);
  // A new version took over. Offer a reload only if this page is older than it: after a manual refresh the
  // page is already new, and the banner would just ask for a second reload.
  sw.addEventListener('message', (e) => {
    if (e.data?.type !== 'version' || e.data.version === __APP_VERSION__) return;
    setBanner('<div class="banner"><div><h3>A new version is ready</h3><p>Reload to start using it. Your progress is saved.</p></div><button data-act="reload" class="primary">Reload</button><button data-act="dismiss">Later</button></div>');
    render();
  });
  sw.addEventListener('controllerchange', () => {
    if (!hadOne) return; // the first install, not an update
    sw.controller?.postMessage('version');
  });
}
