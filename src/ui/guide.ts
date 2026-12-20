// The Guide (a Journal tab, 2026-12-02): how the game works, for when you're stuck. Plain reference text, one closed
// section per topic, written to docs/WRITING_STYLE.md. It describes the rules, not your save; the What now? button (on
// the Next line under your job) is the one that looks at your game and suggests a next step.
import { section } from './helpers';

const TOPICS: [string, string, string[]][] = [
  ['start', 'Getting started', [
    'Pick a job on the Work tab: gather, make, cook or fight. You do one job at a time, and it keeps going even when the game is closed, for up to 4 hours to start.',
    'Your first goal is the quest on the Journal\'s Quest tab. Each age has one, and each ends with a big build in Town.',
    'The Next line under your job says what to do next. Tap it, or What now?, for a few suggestions.',
  ]],
  ['gathering', 'Gathering, trips and the Storehouse', [
    'Gathering fills your pack. When it\'s full you walk home and empty it into the Storehouse, then walk back out.',
    'Spots further out take longer to reach. A bigger pack, a cart and Strength all mean fewer trips, and outposts make them shorter.',
    'Raw things (ore, logs, fish, crops) have a limit in the Storehouse. Raise it on Camp\'s Storehouse tab. Things you make have no limit.',
    'Drop as you go skips the walk home: more XP, but you keep nothing.',
  ]],
  ['making', 'Making things', [
    'Smelt ore into bars at the Furnace, then forge bars into tools, parts and gear at the Anvil. Better metals take longer and need more ore per bar.',
    'Each metal has one part (rivets, nails, hinges and so on) used in buildings and upgrades.',
    'A better tool makes gathering faster. Upgrade tools on Camp\'s Tools tab. A tool one tier too low still works, but slowly.',
    'Saw logs into planks at the Sawpit. Building things in Camp and Town also trains Construction.',
  ]],
  ['camp', 'Camp', [
    'Buildings: new buildings, then your buildings. Upgrading a building makes the work done there a little faster: the Furnace for smelting, the Anvil for forging, and so on.',
    'The training yard and the Workshop are town projects. The Workshop\'s upgrades for your hirelings are on the Crew tab.',
    'Storage: how much of each raw thing the Storehouse holds.',
    'Tools: your pickaxe, axe, fishing tools, packs and carts.',
  ]],
  ['ages', 'Ages and quests', [
    'There are eight metals, from Bronze to Orichalcum, then the Last Seam. Each age opens with a project in Town, such as the smithy or the river bridge.',
    'A project shows on Town\'s Projects tab once its quest is current. It\'s built in five stages. Each takes its materials at once, then some of your own work.',
    'Outside the valley, an age\'s project also needs that area\'s outpost first.',
  ]],
  ['town', 'Town and crowns', [
    'Crowns come only from the commission board. Make what an order asks for and deliver it before it comes down.',
    'Now and then a tagged order turns up at the top of the board: a Rush (gone by evening), a Special order (big, and up for a week) or a Bounty (beat a number of one enemy, then hand it in).',
    'Crowns pay for hirelings, the Inn, town projects, outposts and research. They never buy materials.',
    'The Inn adds board slots and time away. Research (Town\'s Research tab) gives small bonuses for the rest of the run.',
  ]],
  ['crew', 'Hirelings', [
    'Give a hireling a trade and they keep everything in it stocked, at a reduced rate and using your tools. You set how many of each item to keep, and its priority (high, medium or low). You can also give them one job only. Each trade builds a small passive bonus over a day of work, and loses it quickly if they change trade.',
    'Plots you give a hireling grow their own crops: food for a cook, flax and hemp for a crafter, herbs for a herbalist. In the other plots they tend whatever crop you chose.',
    'They\'re paid each morning, by the average of the work they did that day: older materials cost less. Unpaid hirelings stop working until you pay them.',
    'Their work teaches you too: you get a quarter of the XP it would give you, in the same skill. Their card shows how much an hour.',
    'Each new slot needs an achievement, a Leadership level and a fee. The Crew tab shows what\'s missing.',
    'A hireling told to make something gathers what it needs too, once you have the foreman\'s office.',
    'Later, the Crew tab gets a Works page: buildings that make old materials on their own, with no wage or food. They stop at the amount you keep of each thing.',
  ]],
  ['explore', 'Exploring and areas', [
    'Spots and enemies start hidden. Explore an area (the compass tile on Work) to find them. Exploring trains Agility.',
    'Once an area has nothing left to find, exploring there forages instead: berries, herbs and a little of what\'s lying about.',
    'Each area has a diary of four tasks on the Journal\'s Diaries tab, with a small bonus for good.',
  ]],
  ['fighting', 'Fighting', [
    'Fighting needs a weapon. Gear is worn automatically: the best you own and have the level for.',
    'You take food with you and eat when you\'re hurt. When the food runs out, or your pack fills with spoils, you walk home.',
    'Each area has an enemy and, now and then, a boss. The Bestiary tab lists what you\'ve fought and what it dropped.',
  ]],
  ['food', 'Food, farming and potions', [
    'Plant crops on the Farm. They grow while you\'re away and wait once they\'re ripe.',
    'Cook a fish with a crop for a proper dish. Your crew eats what you cook, and better food heals more in a fight.',
    'Brew a herb at the Still with a second ingredient to make a potion. The herb sets how strong it is, and the second ingredient sets what it does. A herb alone makes plain doses, which work in any potion at strength I.',
  ]],
  ['away', 'Time away', [
    'The game keeps going while you\'re away, up to a limit (4 hours to start; the Inn adds more). You get a summary when you come back.',
    'Before you go, fill your stores and set long jobs. A full Storehouse means gathering stops.',
    "Commission board orders come down more slowly while you're away, so you usually come back to some recent ones with time left.",
  ]],
  ['retire', 'Retiring and Legacy', [
    'Once the island ferry is built, you can retire from the Journal\'s Legacy tab. You start again with Legacy points, which make every later run faster.',
    'Diaries, secrets, achievements, masteries and Legacy stay. Almost everything else starts over.',
    'Keep Legacy for its bonus, or spend it on heirlooms that help in every run. After a first retirement it usually pays to keep it.',
    'When you retire you can pick a challenge for the next run: one rule, one project to finish, and a reward kept for good.',
  ]],
  ['secrets', 'Secrets', [
    'Some rare things only happen in certain places at certain times. Once you find one, the Secrets tab gives a lead to the next.',
  ]],
];

export function renderGuide(): string {
  return '<p class="hint">How the game works. For a suggestion based on your game, tap What now? under your job.</p>'
    + TOPICS.map(([id, title, lines]) => section(`guide-${id}`, title, `<div class="guide">${lines.map((l) => `<p>${l}</p>`).join('')}</div>`, false)).join('');
}
