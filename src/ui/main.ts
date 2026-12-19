import { buildFitting, buildStore, buildWorks, toggleWorks } from '../core/works';
import './style.css';
import { openHelp, renderHelp } from './help';
import { openEffects, renderEffects } from './effects';
import { openSecret, renderSecretSheet } from './secret-sheet';
import { gi, installIconSprite } from './icons';
import { fillMana, setSpell } from '../core/spells';
import type { SpellId, StorePlank } from '../core/data';
import { openChoice, pickChoice, renderChoice } from './choice';
import { notifyOn, enableNotify, disableNotify, loadPush, scheduleAway } from './push';
import { forecast } from '../core/forecast';
import { OUTPOSTS, buildOutpost, fillOutpostOrder, pickRich, upgradeOutpost } from '../core/outposts';
import { type AttrId } from '../core/skillinfo';
import { type BuffId, type RiteId, type EnchantTarget, PROJECTS, RingId, WorkshopTrack, BuildingId, FishToolId, ProjectId, ItemId, PoolId, SkillId, ToolSlot } from '../core/data';
import '../core/goals';
import { stopOrder, dropGoal, setStorePlank, setBuff, setRite, smeltThen, stopCrewGoal, assignCart, buildCart, upgradeAltar, addStrap, found, craftRing, upgradeRing, upgradeWorkshop, upgradeBuildingLevel, upgradeFertile, upgradeIrrigation, wearRing, bedReadyAt, buyBed, craftFishTool, build, craftPack, craftTool, setPlots, headHome, log, setJob, stepDuration, upgradeStorehouse, upgradeTool, buildOxcart, upgradeTackle } from '../core/engine';
import { OFFLINE_LIMIT_S, levelProgress } from '../core/formulas';
import { buildMonument, buildRoad, DAY_S, advance, buildProject, displayTrophy, deliver, secondsToRefresh, upgradeInn, upgradeTreasury, upgradeYard, toggleTradeCat, type TradeCat } from '../core/town';
import { assign, hire, payAll, payNow, turnAway } from '../core/hirelings';
import { GameState, deserialize, newGame, serialize } from '../core/state';
import { askToKeepStorage, damagedSave, deleteSave, keepUndo, loadKept, onSaveProblem, saveGame, setReadOnly, timeAgo } from './save';
import type { Slot } from '../core/savesafe';
import { doResearch } from '../core/journal';
import { buildStrongroom, buyHeirloom, keepBook, retire, retireLock, retirePoints } from '../core/legacy';
import { autoEquip, fightJob } from '../core/combat';
import { dur, hm } from './helpers';
import { runLookaheads } from './lookahead';
import { goalAct } from '../core/goals';
import { offlineCatchUp, openMyPicker, renderClock, renderTopSub, renderJob, renderMobileTop, renderMyPicker, renderTop } from './job';
import { markSeen, refreshNew, viewOf } from './reveals';
import { steadyAnimations } from './medal';
import { feedHeart } from '../core/star';
import { openSkillSheet, renderSkillSheet, renderSkills } from './skills';
import { banner, setBanner, setState, setUpdateReady, state, ui, updateReady, bootLoad } from './store';
import { builtFx, toggleFx, trackFx } from './fx';
import { closePicker, openPicker, renderPicker } from './tab-crew';
import { cookFishes, cookPick } from './tab-work';
import { notesSeen, openNotes, renderNotes } from './notes';
import { keepAll, openStock, renderStockSheet } from './stock-sheet';
import { keepPotion, setKeep, setPriority, type Priority, type TradeId } from '../core/trades';
import { renderActions, renderBank, renderBankNav, renderBankTop, renderLog, renderMobileNav } from './tab-store';
import { forgeName } from '../core/legacy';
import { applyTheme, nextTheme } from './theme';
import { runLogText } from '../core/runlog';
import { deliverAll, giveUpChallenge } from '../core/town';
import { renderTip, resetTips, tipGo, tipSeen, toggleTips } from './tips';
import { startStats, toggleStats } from './stats';
applyTheme(); // before the first draw, so the page never flashes the wrong colours
offlineCatchUp();
// Save safety (ui/save.ts): say how the save loaded if it wasn't the usual way, and keep the browser from clearing it.
{
  const ago = bootLoad.backupAt ? timeAgo(bootLoad.backupAt) : '';
  const kept = bootLoad.keptBroken ? ' The save that couldn\'t be read is kept in Settings, under Backups.' : '';
  const box = (h: string, p: string, btns = '<button data-act="dismiss">OK</button>') => `<div class="banner"><div><h3>${h}</h3><p>${p}</p></div>${btns}</div>`;
  if (bootLoad.newer) {
    setReadOnly(true);
    setBanner(box('This save is from a newer version', 'This copy of the game is older than the one that last saved. Reload to get the newer one. Until then, nothing here is saved, so your save stays as it is.', '<button data-act="reload" class="primary">Reload</button>'));
  } else if (bootLoad.from === 'repaired') {
    setBanner(box('Your save was fixed', `A few numbers in your save were broken, so they were set to 0 and the rest loaded as usual.${kept}`));
  } else if (bootLoad.from === 'hourly' || bootLoad.from === 'daily') {
    setBanner(box('Loaded a backup', `Your save couldn't be read, so the game loaded a backup from ${ago}.${kept}`));
  } else if (bootLoad.keptBroken) {
    setBanner(box('Your save couldn\'t be read', `There was no backup to load, so this is a new game.${kept}`));
  }
  askToKeepStorage();
}
onSaveProblem((kind) => {
  const box = (h: string, p: string, btns = '<button data-act="dismiss">OK</button>') => `<div class="banner"><div><h3>${h}</h3><p>${p}</p></div>${btns}</div>`;
  if (kind === 'bad') setBanner(box('Saving stopped', 'Something in the game went wrong, so it stopped saving to keep your last good save. Reload to go back to it.', '<button data-act="reload-nosave" class="primary">Reload</button>'));
  if (kind === 'failed') setBanner(box('The game can\'t save', 'Storage in this browser is full or blocked. Progress since the last save will be lost when you close the game. Export your save from Settings to keep it.'));
  if (kind === 'newer') setBanner(box('A newer version saved', 'A newer copy of the game saved in another tab or window. This one won\'t save over it. Reload to carry on with the newer one.', '<button data-act="reload-nosave" class="primary">Reload</button>'));
  render();
});
startStats(); // anonymous stats (ui/stats.ts); never from a local build
autoEquip(state); // saves from before gear went on by itself

window.addEventListener('popstate', () => { if (ui.picker || ui.skillSheet || ui.myPicker || ui.choice || ui.help || ui.effects || ui.secret || ui.stock || ui.notes) { closePicker(true); render(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (ui.picker || ui.skillSheet || ui.myPicker || ui.choice || ui.help || ui.effects || ui.secret || ui.stock || ui.notes)) { closePicker(); render(); } });

// ---------- Render loop ----------

const $ = (id: string) => document.getElementById(id)!;
// The search box is made once, so a redraw never takes it away while you type.
$('bank').innerHTML = `<h2>Storage</h2><div id="bank-top"></div><div class="st-nav"><div id="bank-nav"></div><button class="st-find" data-act="storefind" aria-label="Search items">${gi('search')}</button><input class="search" type="search" placeholder="Search items" aria-label="Search items" id="bank-search"></div><div id="bank-body"></div>`;
/** Phones: the section buttons stay under the job bar, whose height changes with what it says. */
new ResizeObserver(() => document.documentElement.style.setProperty('--mtop-h', `${$('mtop').offsetHeight}px`)).observe($('mtop'));
/** The section you've scrolled to is the one lit. */
const storeSections = (): HTMLElement[] => [...$('bank-body').querySelectorAll<HTMLElement>('[data-sec]')];
/** Where a section's top goes: just under the section buttons once they've stuck below the job bar. */
const underNav = (): number => $('mtop').offsetHeight + document.querySelector<HTMLElement>('.st-nav')!.offsetHeight;
window.addEventListener('scroll', () => {
  if (!ui.mobileStore || ui.search) return;
  const secs = storeSections(), line = underNav() + 8;
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  const at = atEnd ? secs[secs.length - 1] : secs.filter((x) => x.getBoundingClientRect().top <= line).pop() ?? secs[0];
  if (!at || at.dataset.sec === ui.bankTab || performance.now() < jumping) return;
  ui.bankTab = at.dataset.sec!;
  put('bank-nav', renderBankNav());
  showTab();
}, { passive: true });
/** While a tap on a section button is being carried out, the scrolling it causes doesn't light another. */
let jumping = 0;
const showTab = (): void => { const on = $('bank-nav').querySelector<HTMLElement>('.on'), row = on?.parentElement; if (on && row) row.scrollLeft = on.offsetLeft - row.offsetLeft - 40; };
($('bank-search') as HTMLInputElement).addEventListener('input', (e) => { ui.search = (e.target as HTMLInputElement).value; render(); });

const cache: Record<string, string> = {};
function put(id: string, html: string): void {
  if (cache[id] === html) return;
  const el = $(id);
  // A redraw replaces the scrolling strips and lists too (a sheet changes when an action finishes), so keep where
  // each was scrolled to. They are matched by class and order, which a redraw keeps.
  const kept = [...el.querySelectorAll<HTMLElement>(SCROLLERS)].map((x) => [x.className, x.scrollLeft, x.scrollTop] as const);
  const wasOpen = !!el.querySelector('.sheet');
  cache[id] = html;
  el.innerHTML = html;
  steadyAnimations(el);
  // An open sheet redrawn by something in the background keeps still: only a newly opened one slides in.
  if (wasOpen) el.querySelectorAll('.sheet').forEach((x) => x.classList.add('steady'));
  if (!kept.length) return;
  el.querySelectorAll<HTMLElement>(SCROLLERS).forEach((x, i) => {
    const k = kept[i];
    if (k && k[0] === x.className) { x.scrollLeft = k[1]; x.scrollTop = k[2]; }
  });
}
const SCROLLERS = '.sheet-list, .sheet-tabs, .skill-chips, .tabs, .log';

function render(): void {
  refreshNew();
  put('top-meta', renderTop());
  put('clock', renderClock());
  put('top-sub', renderTopSub());
  put('forge-name', forgeName(state) ?? '');
  // The ending: once, after the Masterwork is forged (the Last Seam's quest).
  if (!banner && state.trials.includes('lastSeam') && state.seenEnd !== 'lastSeam') {
    setBanner(`<div class="banner"><div><h3>You've finished Stonewright</h3><p>The Masterwork stands, and the old smiths' work is done. Everything keeps running: finish your levels, earn masteries, and start a new run whenever you like.</p></div><button data-act="seenend">OK</button></div>`);
  }
  put('update', updateReady ? '<div class="update-strip"><span>A new version is ready. Your progress is saved.</span><button data-act="reload" class="primary">Reload</button><button data-act="laterupdate">Later</button></div>' : '');
  put('banner', banner);
  put('skills', renderSkills());
  put('job', renderJob());
  put('actions', renderActions());
  put('bank-top', renderTip('storage') + renderBankTop());
  put('bank-nav', renderBankNav());
  put('bank-body', renderBank());
  put('log', renderLog());
  put('mnav', renderMobileNav());
  put('mtop', renderMobileTop());
  put('picker', renderPicker() || renderStockSheet() || renderNotes() || renderSkillSheet() || renderMyPicker() || renderChoice() || renderHelp() || renderEffects() || renderSecretSheet());
  document.body.dataset.mtab = ui.mobileStore ? 'store' : ui.actionsTab === 'journal' ? 'more' : ui.actionsTab;
  renderLive();
}

/**
 * The moving parts, every frame: bars, countdowns and the clock hand, set directly on the page. The panels above
 * are rebuilt only a few times a second (see frame), or straight away after a click.
 */
function renderLive(): void {
  document.querySelectorAll<HTMLElement>('[data-str]').forEach((el) => { el.style.width = `${levelProgress(state.strength) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-agi]').forEach((el) => { el.style.width = `${levelProgress(state.agility) * 100}%`; });
  document.querySelectorAll<HTMLElement>('[data-lead]').forEach((el) => { el.style.width = `${levelProgress(state.leadership) * 100}%`; });
  // Every skill's XP bars in one search of the page.
  document.querySelectorAll<HTMLElement>('[data-xp]').forEach((el) => {
    const xp = state.xp[el.dataset.xp as SkillId];
    if (xp !== undefined) el.style.width = `${levelProgress(xp) * 100}%`;
  });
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
    const stepLeft = d - state.job.t; // nothing to count down (waiting on a fight): show no timer rather than "0.0 s left"
    document.querySelectorAll<HTMLElement>('[data-step-label]').forEach((lbl) => { lbl.textContent = stepLeft > 600 ? `${hm(stepLeft)} left` : stepLeft > 0.05 ? `${stepLeft.toFixed(1)} s left` : ''; });
    const left = Math.ceil(Math.max(0, d - state.job.t)); // the phone bar's walking leg, as m:ss
    document.querySelectorAll<HTMLElement>('[data-leg]').forEach((leg) => { leg.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; });
  }
}

/** The age project you were working on last frame. */
let raising: ProjectId | null = null;
let last = performance.now();
/** Panels are rebuilt at most this often while nothing is clicked (5 times a second); a click redraws at once. */
const PANEL_MS = 200;
let lastPanels = 0;
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, OFFLINE_LIMIT_S);
  last = now;
  advance(state, dt);
  state.lastTick = Date.now();
  trackFx(state, dt);
  runLookaheads();
  // An age project's last stage ends on its own: show it finished.
  const up = raising && state.projects.includes(raising) ? raising : null;
  raising = state.job?.kind === 'raise' ? state.job.project : null;
  if (up) { builtFx(PROJECTS.find((p) => p.id === up)!.name); ui.seeProject = up; ui.open['built-projects'] = true; }
  if (now - lastPanels >= PANEL_MS) { lastPanels = now; render(); } else renderLive();
  requestAnimationFrame(frame);
}

// Background tabs pause requestAnimationFrame, so catch up when the tab comes back.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveGame(state); scheduleAway(forecast(state, Date.now())); return; }
  // Back in the game: nothing to cancel (push.ts scheduleAway): the service worker drops alerts while you're playing.
  offlineCatchUp();
  last = performance.now();
});
setInterval(() => saveGame(state), 10_000);
window.addEventListener('beforeunload', () => saveGame(state));

// ---------- Input ----------

function act(a: string): void {
  const [cmd, x, y] = a.split(':');
  let err: string | null = null;
  const viewBefore = viewOf();
  switch (cmd) {
    case 'gather': setJob(state, { kind: 'gather', node: x, phase: 'out', t: 0 }); break;
    case 'craft': setJob(state, { kind: 'craft', recipe: x, t: 0 }); break;
    case 'farm': setJob(state, { kind: 'farm', t: 0 }); break;
    case 'brewherb': ui.brew.herb = x as ItemId; break;
    case 'brewkind': ui.brew.potion = (x || undefined) as BuffId | undefined; break;
    case 'potion': err = setBuff(state, x as BuffId, y === '1'); break;
    case 'keeppotion': keepPotion(state, x as BuffId, y === '1'); break;
    case 'magictab': ui.magicTab = x; break;
    case 'smithmetal': ui.smith = { metal: x, recipe: '' }; break;
    case 'smithrec': ui.smith = { metal: x, recipe: y }; break;
    case 'smeltthen': err = smeltThen(state, x); break;
    case 'enchtarget': ui.enchTarget = a.slice(11) as EnchantTarget; break;
    case 'enchpool': ui.enchPool = x as PoolId; break;
    case 'spell': err = setSpell(state, x as SpellId, y === '1'); break;
    case 'manafill': err = fillMana(state); break;
    case 'rite': err = setRite(state, (x || null) as RiteId | null); break;
    case 'cookfish': ui.cook = { fish: x as ItemId, crop: ui.cook ? ui.cook.crop : cookPick(cookFishes()).crop }; break;
    case 'cookcrop': ui.cook = { fish: cookPick(cookFishes()).fish, crop: (x || undefined) as ItemId | undefined }; break;
    case 'cook': setJob(state, { kind: 'cook', dish: x as ItemId, t: 0 }); break;
    case 'bed': err = buyBed(state); break;
    case 'fishtool': err = craftFishTool(state, x as FishToolId); break;
    case 'tackle': err = upgradeTackle(state); break;
    case 'ring': err = craftRing(state, x as RingId); break;
    case 'ringup': err = upgradeRing(state, x as RingId); break;
    case 'wear': wearRing(state, x as RingId); break;
    case 'workshop': err = upgradeWorkshop(state, x as WorkshopTrack); break;
    case 'altarup': err = upgradeAltar(state); break;
    case 'strap': err = addStrap(state); break;
    case 'study': err = doResearch(state, x); break;
    case 'heir': {
      err = buyHeirloom(state, x);
      if (!err && x === 'name') { // A name over the door: ask for the family name
        const raw = (prompt('Your family name, for the sign over the forge:') ?? '').replace(/[<>&"]/g, '').trim().slice(0, 20);
        state.legacy.forgeName = `${raw || 'Stonewright'}'s Forge`;
        log(state, `The sign over the door reads ${state.legacy.forgeName}.`, Date.now());
      }
      break;
    }
    case 'keepbook': err = keepBook(state, x); break;
    case 'giveup': if (confirm('Give up this challenge? The rest of the run plays as normal, with no reward.')) giveUpChallenge(state); break;
    case 'strongroom': err = buildStrongroom(state); break;
    case 'retire': {
      const p = retirePoints(state).total;
      if (!retireLock(state) && confirm(`Retire and start a new run? You keep ${p} new Legacy, your diaries, secrets, achievements and masteries. Everything else starts over.`)) {
        setState(retire(state));
        setBanner('');
        saveGame(state);
      }
      break;
    }
    case 'dropmode': state.dropMode = !state.dropMode; break;
    case 'road': err = buildRoad(state); break;
    case 'scale': ui.enchScale = !ui.enchScale; break;
    case 'pearl': ui.enchPearl = !ui.enchPearl; break;
    case 'bonemeal': state.useBonemeal = !state.useBonemeal; break;
    case 'fight': setJob(state, fightJob(Number(x))); break;
    case 'seenend': state.seenEnd = 'lastSeam'; setBanner(''); break;
    case 'fat': state.useFat = !state.useFat; break;
    case 'crystals': state.useCrystals = !state.useCrystals; break;
    case 'lures': state.useLures = state.useLures === false; break;
    case 'coalfuel': state.coalFuel = !state.coalFuel; break;
    case 'cart': err = buildCart(state); break;
    case 'oxcart': err = buildOxcart(state); break;
    case 'cartme': err = assignCart(state, 'you', x === 'give'); break;
    case 'cartfor': err = assignCart(state, Number(x), y === 'give'); break;
    case 'pick': openPicker(Number(x), y); break;
    case 'skillinfo': openSkillSheet(x as SkillId | AttrId); break;
    case 'pickgroup':
      if (ui.picker) { ui.picker.group = a.slice('pickgroup:'.length); document.querySelector('.sheet-list')?.scrollTo({ top: 0 }); }
      break;
    case 'pickclose': closePicker(); break;
    case 'help': openHelp(); break;
    case 'effects': openEffects(); break;
    case 'secret': openSecret(x); break;
    case 'helpgo': { closePicker(); const rest = a.slice('helpgo:'.length); if (rest === 'mypick') openMyPicker(); else { const [c2, x2] = rest.split(':'); if (c2 === 'atab') { ui.actionsTab = x2; ui.mobileStore = false; } else if (c2 === 'skill') { ui.explorePage = false; ui.skill = x2 as SkillId; ui.actionsTab = 'work'; ui.mobileStore = false; } } break; }
    case 'mypick': openMyPicker(); break;
    case 'choose': openChoice(a.slice('choose:'.length)); break;
    case 'plots': ui.plots = Math.max(1, Number(x)); break;
    case 'makestop': stopOrder(state); break;
    case 'levels': ui.plots = undefined; ui.levels = Math.max(1, Number(x)); break;
    case 'choosepick': if (pickChoice(Number(x))) closePicker(); break;
    case 'plots': err = setPlots(state, Number(x), Number(y)); break;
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
    case 'enchant': setJob(state, { kind: 'enchant', target: ui.enchTarget, pool: ui.enchPool, tier: ui.enchTier, t: 0, scale: ui.enchScale && found(state, 'lurkerScale'), pearl: ui.enchPearl && found(state, 'moonpearl') }); break;
    case 'deliver': err = deliver(state, Number(x)); break;
    case 'deliverall': deliverAll(state); break;
    case 'crewstop': stopCrewGoal(state, Number(x)); break;
    case 'inn': err = upgradeInn(state); break;
    case 'hire': err = hire(state); break;
    case 'project': err = buildProject(state, x as ProjectId); if (!err && state.projects.includes(x as ProjectId)) builtFx(PROJECTS.find((p) => p.id === x)!.name); break;
    case 'workcard': ui.openWork = ui.openWork === x ? null : x; break;
    case 'hand': ui.openHand = ui.openHand === Number(x) ? null : Number(x); break;
    case 'seeproj': ui.seeProject = ui.seeProject === x ? null : x as ProjectId; break;
    case 'outpost': err = buildOutpost(state, Number(x)); if (!err) builtFx(OUTPOSTS.find((o) => o.area === Number(x))!.name); break;
    case 'outpostup': err = upgradeOutpost(state, Number(x)); break;
    case 'rich': err = pickRich(state, Number(x), y); break;
    case 'oporder': err = fillOutpostOrder(state, Number(x)); break;
    case 'trophy': err = displayTrophy(state, x); break;
    case 'turnaway': turnAway(state, Math.floor(state.time / 600)); break;
    case 'paynow': err = payNow(state, Number(x)); break;
    case 'payall': err = payAll(state); break;
    case 'blvl': err = upgradeBuildingLevel(state, x as BuildingId); break; // a building level (2026-12-02)
    // Fittings, storage buildings and Works (2026-12-06, docs/PLAN_BUILDINGS.md).
    case 'fit': err = buildFitting(state, x as BuildingId); break;
    case 'storeb': err = buildStore(state, x); break;
    case 'works': err = buildWorks(state, x); break;
    case 'workson': toggleWorks(state, x); break;
    // What the crew keeps stocked (trades, 2026-12-14).
    case 'stock': openStock(x as ItemId, (y || null) as TradeId | null, a.split(':')[3] ?? null); break;
    case 'stocksec': openStock(null, null, x); break;
    case 'keepall': keepAll(x, y as 'raw' | 'made', Number(a.split(':')[3])); break;
    case 'stocklist': openStock(null, x as TradeId); break;
    case 'keep': setKeep(state, x as ItemId, Number(y)); break;
    case 'pri': setPriority(state, x as ItemId, Number(y) as Priority); break;
    case 'irrigation': err = upgradeIrrigation(state); break; // 2026-12-15
    case 'monument': err = buildMonument(state); break;
    case 'fertile': err = upgradeFertile(state); break; // Fertilised beds (2026-12-03)
    case 'yardup': err = upgradeYard(state); break;
    case 'treasury': err = upgradeTreasury(state); break; // the Treasury (2026-12-06) // Training yard levels (2026-12-03)
    case 'disc': ui.disc = Number(x); break; // the Masterwork (tab-star.ts)
    case 'disc-work': ui.disc = Number(x); setJob(state, { kind: 'star', disc: Number(x), t: 0 }); break;
    case 'heart': err = feedHeart(state, x as 'stones' | 'crowns'); break;
    case 'stop': setJob(state, null); break;
    case 'pickstop': closePicker(); setJob(state, null); break;
    case 'home': headHome(state); break;
    case 'build': err = build(state, x as BuildingId); break;
    case 'tool': err = craftTool(state, x as ToolSlot, Number(y)); break;
    case 'upg': err = upgradeTool(state, x as ToolSlot); break;
    case 'pack': err = craftPack(state, x); break;
    case 'storeplank': setStorePlank(state, x as StorePlank); break;
    case 'store': err = upgradeStorehouse(state, x as PoolId); break;
    case 'atab': ui.actionsTab = x; ui.mobileStore = false; break;
    case 'go': { // go:<view>|<button to scroll to> (a hint or a quest step's need; views as in reveals.ts viewOf)
      const [view, target] = a.slice('go:'.length).split('|');
      const [screen, sub] = view.split(':');
      ui.mobileStore = false;
      if (screen === 'explore') { ui.explorePage = true; ui.actionsTab = 'work'; }
      else {
        ui.actionsTab = screen;
        if (screen === 'work') { ui.explorePage = false; ui.skill = sub as SkillId; }
        if (screen === 'build') ui.campTab = sub;
        if (screen === 'town') ui.townTab = sub;
        if (screen === 'journal' && sub) ui.journalTab = sub;
        if (screen === 'crew') ui.crewTab = sub ?? 'hirelings';
      }
      if (target?.startsWith('ring')) ui.open.rings = true; // folded away once you've made one
      if (target?.startsWith('works:')) ui.openWork = target.slice('works:'.length); // on a phone its button is inside the card
      scrollToAct = target;
      break;
    }
    case 'explorepage': ui.explorePage = true; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'explore': setJob(state, { kind: 'explore', area: Number(x), t: 0 }); break;
    case 'skill': ui.explorePage = false; ui.skill = x as SkillId; ui.actionsTab = 'work'; ui.mobileStore = false; break;
    case 'mtab':
      // Phones: the bottom bar. Store shows the Storehouse; More is the Journal plus the log.
      ui.mobileStore = x === 'store';
      if (x !== 'store') ui.actionsTab = x === 'more' ? 'journal' : x;
      if (y === 'log') ui.journalTab = 'log'; // the latest-log strip opens the Log tab
      window.scrollTo({ top: 0 });
      break;
    case 'sect': ui.open[x] = y !== '1'; break; // y is whether it was open
    case 'cost': { const key = a.slice('cost:'.length); ui.costNames = ui.costNames === key ? '' : key; break; }
    case 'btab': {
      ui.bankTab = x;
      if (!ui.mobileStore) break;
      jumping = performance.now() + 400;
      put('bank-nav', renderBankNav()); showTab();
      const sec = storeSections().find((e) => e.dataset.sec === x);
      if (sec) window.scrollBy({ top: sec.getBoundingClientRect().top - underNav() });
      break;
    }
    case 'storefind': {
      const box = $('bank-search') as HTMLInputElement, open = document.querySelector('.st-nav')!.classList.toggle('finding');
      if (open) box.focus(); else { box.value = ''; ui.search = ''; }
      break;
    }
    case 'dismiss': setBanner(''); if (reloadAfterBanner) { saveGame(state); location.reload(); return; } break;
    case 'laterupdate': setUpdateReady(false); break;
    case 'makeorders': state.makeOrders = !state.makeOrders; break;
    case 'tradecat': toggleTradeCat(state, x as TradeCat); break;
    case 'reload': saveGame(state); location.reload(); return;
    case 'reload-nosave': location.reload(); return; // keep the last good save
    case 'restore': restoreKept(x as Slot); break;
    case 'copydamaged': copyDamaged(); break;
    case 'logf': ui.logFilter = x as typeof ui.logFilter; break;
    case 'jtab': ui.journalTab = x; break;
    case 'ctab': ui.campTab = x; break;
    case 'ttab': ui.townTab = x; break;
    case 'wtab': ui.crewTab = x; break;
    case 'export': ui.menuOpen = false; exportSave(); break;
    case 'copyrunlog':
      navigator.clipboard?.writeText(runLogText(state)).then(
        () => { log(state, 'Run log copied to the clipboard.', Date.now()); render(); },
        () => { prompt('Copy the run log:', runLogText(state)); });
      break;
    case 'import': ui.menuOpen = false; importSave(); break;
    case 'fx': ui.menuOpen = false; toggleFx(); break;
    case 'tipseen': tipSeen(x); break;
    case 'tipgo': { const go = tipGo(x); if (go) { act(go); return; } break; }
    case 'notes': openNotes(); break;
    case 'notesseen': notesSeen(); break;
    case 'tips': toggleTips(); break;
    case 'stats': toggleStats(); break;
    case 'tipsreset': resetTips(); break;
    case 'theme': nextTheme(); break;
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
      if (confirm('Start over? Your current game is kept under Backups in Settings until your next import or reset.')) {
        keepUndo(state); deleteSave(); setState(newGame()); setBanner('');
      }
      break;
  }
  if (err) log(state, err, Date.now());
  else if (goalAct(a)) dropGoal(state, a); // built by hand: anyone making what it needed is done
  if (viewOf() !== viewBefore) markSeen(viewBefore);
  saveGame(state);
  render();
  if (scrollToAct !== null) { // after the new screen is drawn: its row, or the top
    const row = scrollToAct ? document.querySelector(`main [data-act="${scrollToAct}"]`)?.closest('.row') : null;
    if (row) row.scrollIntoView({ block: 'center' }); else window.scrollTo({ top: 0 });
    scrollToAct = null;
  }
}
/** Where a 'go' tap scrolls once its screen is drawn: a button's data-act, or '' for the top. */
let scrollToAct: string | null = null;

function exportSave(): void {
  const code = btoa(unescape(encodeURIComponent(serialize(state))));
  navigator.clipboard?.writeText(code).then(
    () => { setBanner('<div class="banner"><div><h3>Save copied</h3><p>Your save code is on the clipboard. Paste it into Import save to restore it.</p></div><button data-act="dismiss">OK</button></div>'); render(); },
    () => prompt('Copy your save code:', code),
  ) ?? prompt('Copy your save code:', code);
}

/** Load a backup (Settings). The game you had is kept for undo, so loading the undo copy swaps the two. */
function restoreKept(slot: Slot): void {
  const next = loadKept(slot);
  if (!next) { alert('That backup can\'t be loaded.'); return; }
  if (!confirm('Load this backup? The game you have now is kept under Backups, so you can switch back.')) return;
  keepUndo(state);
  setState(next);
  setBanner('');
  offlineCatchUp();
}

/** Copy the save that couldn't be read, as a save code, to keep or send for help. */
function copyDamaged(): void {
  const raw = damagedSave();
  if (!raw) return;
  const code = btoa(unescape(encodeURIComponent(raw)));
  navigator.clipboard?.writeText(code).then(() => log(state, 'The damaged save is on the clipboard.', Date.now()), () => prompt('Copy the damaged save:', code))
    ?? prompt('Copy the damaged save:', code);
}

function importSave(): void {
  const code = prompt('Paste a save code:');
  if (!code) return;
  let next: GameState | null = null;
  try { next = deserialize(decodeURIComponent(escape(atob(code.trim())))); } catch { next = null; }
  if (!next) { alert('That is not a valid Stonewright save.'); return; }
  keepUndo(state); // the game you had is kept under Backups, so an import can be undone
  setState(next);
  offlineCatchUp();
}

// Act on pointerdown so a re-render between press and release can't eat the click.
let pointerAt = 0;
const TAPS = 'button[data-act], g[data-act]';
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  // Mouse clicks act on press, so a button that re-renders under the cursor still registers. Touch and pen wait
  // for the click event below, which the browser only fires for a tap, not a scroll or a drag.
  if (e.pointerType !== 'mouse') return;
  const b = (e.target as Element).closest<HTMLButtonElement>(TAPS);
  if (!b || b.disabled) return;
  pointerAt = performance.now();
  e.preventDefault();
  act(b.dataset.act!);
});
document.addEventListener('click', (e) => {
  if (performance.now() - pointerAt < 800) return;
  const b = (e.target as Element).closest<HTMLButtonElement>(TAPS);
  if (b && !b.disabled) act(b.dataset.act!); // taps on a phone, and keyboard activation
});
// The star's discs are drawings, not buttons, so Enter and Space are handled here.
document.addEventListener('keydown', (e) => {
  const g = (e.key === 'Enter' || e.key === ' ') && (e.target as Element).closest<SVGElement>('g[data-act]');
  if (!g) return;
  e.preventDefault();
  const a = g.dataset.act!;
  act(a);
  document.querySelector<SVGElement>(`g[data-act="${a}"]`)?.focus();
});

document.getElementById('ver')!.textContent = `v${__APP_VERSION__}`;
installIconSprite();
render();
requestAnimationFrame(frame);

/** A new version arrived while the away summary was up: reload once it's closed. */
let reloadAfterBanner = false;

// Installable web app: the service worker (built by vite.config.ts) keeps a copy for playing offline.
// When a new version arrives it takes over at once, and the page reloads to start using it.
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
  // 2026-12-03: reload at once instead of asking (players stayed on old versions for days). If the "While you were
  // away" summary is up, wait until it's closed so it isn't lost. Only once per version a session: if a reload
  // somehow brings back the old page, the strip offers it instead of reloading over and over.
  sw.addEventListener('message', (e) => {
    if (e.data?.type !== 'version' || e.data.version === __APP_VERSION__) return;
    let again = false;
    try { again = sessionStorage.getItem('reloadedFor') === e.data.version; sessionStorage.setItem('reloadedFor', e.data.version); } catch { /* no storage: just reload */ }
    if (again) { setUpdateReady(true); render(); return; }
    if (banner) { reloadAfterBanner = true; return; }
    saveGame(state);
    location.reload();
  });
  sw.addEventListener('controllerchange', () => {
    if (!hadOne) return; // the first install, not an update
    sw.controller?.postMessage('version');
  });
}
