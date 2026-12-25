// Patch notes (2026-12-14, for 1.0): what changed, newest first, in a sheet opened from Settings. After an update a card
// at the top of the screen offers them once. Add an entry at the top for each release players should hear about.
import { gi } from './icons';
import { state, ui } from './store';

interface Note { version: string; date: string; title: string; lines: [string, string][] }
export const NOTES: Note[] = [
  {
    version: '1.0.25', date: '25 December 2026', title: 'Back to work after the farm', lines: [
      ['Farm', 'When you tend the farm yourself, you go back to the job you had once nothing is left to sow or pick, as you do after an Assign. If you had no job before, you stop as before.'],
    ],
  },
  {
    version: '1.0.24', date: '22 December 2026', title: 'The Crew tab for a loyal hand', lines: [
      ['Fixed', 'A hireling kept by A loyal hand now has the Crew tab from the first day of a run. Before, the tab stayed hidden until the Town opened.'],
    ],
  },
  {
    version: '1.0.23', date: '20 December 2026', title: 'Plots on hireling cards', lines: [
      ['Fixed', 'The − and + for plots on a hireling\'s card work again. They had done nothing since 1.0.17.'],
    ],
  },
  {
    version: '1.0.22', date: '19 December 2026', title: 'The halls of Emberfall', lines: [
      ['Emberfall', 'Six ruined halls stand round the old forge. Explore Emberfall to find them, then restore them from Projects in Town, in any order. Each asks for a different skill, has two orichalcum bars under the rubble, and gives a bonus until you retire.'],
      ['Skills', 'Levels 80 to 99 take more XP, so fewer skills reach 99 just from playing. Past level 80, metal ore teaches a fifth as much, metal bars and forging three quarters, and Woodcutting and Fishing half. Cooking, Farming, Herblore and enchanting by hand teach twice as much. Sharks teach less, and cloudberries, starfennel and dragonroot teach twice as much at any level. You keep every level you have.'],
      ['Rites', 'Rites now cost 8 crowns a day in the Titanium age, down from 40, and the price rises more slowly with each age. Each one also does at least twice as much. The Rite of the Road now shortens your hirelings\' trips and your fighting trips too.'],
      ['Roads', 'Roads are part of your outposts now. Every outpost level makes every trip 1% shorter, for you and your hirelings. The crowns and bearings you spent on roads are back in your purse and Storehouse.'],
      ['Farm', 'Irrigation makes crops grow 2% faster a level, up from 1%. Irrigation and Fertilised beds both cost less, most of all at the higher levels.'],
      ['Storage', 'The Log shed, Granary and Warehouse take fewer planks and fittings.'],
    ],
  },
  {
    version: '1.0.21', date: '19 December 2026', title: 'New outposts', lines: [
      ['Crews', 'An outpost\'s crew now carries home everything you and your hirelings gather there, straight away. Nothing waits at an outpost any more. You pay the crew only after a day somebody gathered there.'],
      ['Levels', 'Each outpost now has one upgrade with five levels, in place of its levels, its building and the pelt linings. Every level shortens the walk, helps hirelings there and makes the building\'s bonus bigger. From Mistmere on, levels also take fell bear pelts.'],
      ['Rich spots', 'At level 3 you pick a spot in the area that gives you and your hirelings 10% more. At level 5 you pick again.'],
      ['Bonuses', 'Each building now has a bonus that works everywhere, such as better pay for commissions or more gems. These replace the free goods some outposts sent each morning.'],
      ['Orders', 'Once you finish an area\'s age, its outpost asks for a few of its goods each morning and pays for them. Look under the orders on the Board. Traders can fill them too.'],
      ['Your save', 'You keep the higher of each outpost\'s two levels. What you spent on the other one and on pelts is back in your Storehouse and purse.'],
    ],
  },
  {
    version: '1.0.20', date: '18 December 2026', title: 'Crops come from places', lines: [
      ['Crops', 'Each crop past the first three now needs its area explored as well as the Farming level. Wheat comes from Greyback Hills and marshmint from Valley Head. Tomatoes, emberthyme and hemp need the river bridge, and cloudberries need the high pass.'],
      ['Farming page', 'When your level allows a crop you can\'t grow yet, the page says what opens it.'],
      ['Hirelings', 'The fourth hireling now costs 8,000 crowns to hire, down from 12,000. You still need the high pass, Leadership 50 and the Bunkhouse extension.'],
    ],
  },
  {
    version: '1.0.19', date: '16 December 2026', title: 'Combat dot fixed', lines: [
      ['Combat', 'On a phone, the dot on Combat stayed on after you opened the page. It now goes away once you\'ve looked.'],
    ],
  },
  {
    version: '1.0.18', date: '16 December 2026', title: 'Faster outposts', lines: [
      ['Crews', 'Outpost crews now carry 200 items an hour, plus 2 for each item your own pack holds. Each outpost level adds another 100, plus 1 more for each item your pack holds.'],
      ['Walking home', 'When an outpost crew falls behind, you carry your own packs home. Once it has caught up, you leave your packs at the outpost again.'],
      ['Items an hour', 'The items an hour shown for a spot past the valley now count what the crew can carry.'],
    ],
  },
  {
    version: '1.0.17', date: '16 December 2026', title: 'Assign grows crops', lines: [
      ['Crops', 'Assign now works for anything that takes crops, such as crop bins, cord, rope and meals. Whoever you pick sows what\'s needed, makes everything else, does their own job while it grows, then comes back to finish.'],
      ['Plots', 'The Assign list shows how many plots it takes and how long until the crop is ripe. Pick fewer plots to keep the others on your own crops; it takes longer.'],
      ['Which plots', 'A hireling uses their own plots and unassigned ones, never another hireling\'s. You use the unassigned ones. Nothing growing is pulled up, and each plot goes back to the crop you picked.'],
      ['While it waits', 'The row says what it\'s waiting for and how long is left. The other materials stay held until it\'s done. Stop frees them, and you keep the job you\'re on.'],
    ],
  },
  {
    version: '1.0.16', date: '16 December 2026', title: 'One button to assign work', lines: [
      ['Assign', 'Get it made is now called Assign. The button is always there, and greyed out when you can\'t use it, so the buttons stay in the same place.'],
      ['Commissions', 'Assign replaces Make and Hand to. It sits under Deliver, and you pick yourself or a hireling.'],
      ['Storehouse', 'What each store holds is on a line of its own.'],
    ],
  },
  {
    version: '1.0.15', date: '16 December 2026', title: 'Shorter pages', lines: [
      ['Storage', 'The page shows amounts only. A thin bar under each item fills toward the amount you keep: orange means its store is full, red means you have less than half. Tap an item for its settings.'],
      ['Store limits', 'What each store holds is shown once at the top, with how many of its items are full. Tap one to go to its upgrade.'],
      ['Still short', 'A list at the top shows what is held for an upgrade or order that you don\'t have enough of yet.'],
      ['Sections', 'On a phone the section buttons stay on screen as you scroll, and jump to a section. Search is the icon beside them.'],
      ['Keep amounts', 'Each section has a Keep amounts button that sets everything in it at once, such as 20 of all gear.'],
      ['Get it made', 'The button now sits under Upgrade or Build, so each box is shorter.'],
      ['Costs', 'What a build or upgrade takes is shown with icons, as on a recipe. Tap the cost to see the names.'],
      ['Farming', 'Plots growing the same crop share a row, with one picker for all of them. Each plot opens them out.'],
      ['Gathering', 'A thin bar shows how full the store is, and spots whose store is full go to the bottom of the list.'],
      ['Crafting', 'Recipes are grouped into cord and leather, gems, and silver and gold. Rings fold away once you\'ve made one.'],
      ['Fittings', 'Each building has one row, with a dot for each fitting.'],
      ['Achievements', 'What\'s left comes first. The ones you\'ve done are folded away below.'],
    ],
  },
  {
    version: '1.0.14', date: '16 December 2026', title: 'Cheaper storage and a smarter crew', lines: [
      ['Get it made', 'Anything you can build or upgrade has a Get it made button when you\'re short of materials. Pick yourself or a hireling. They gather and make what\'s missing, build it, then go back to their own job. It replaces Make what\'s missing and Hand to…, and works for Storehouse levels, storage buildings, fittings, tools, tackle, works, research, rings and the rest too.'],
      ['Several levels', 'For anything with levels you can ask for up to 10 at once: raise the ore crates to level 9, then go back to work.'],
      ['Smoother', 'The game does far less work each second with a big crew, and no longer stutters while it works out how long things will take.'],
      ['Held materials', 'What an upgrade or order needs is held while you or a hireling work on it. Nobody else uses it: not the crew, your works, traders, acolytes or the cook\'s fire. Storage shows how much is held. You can\'t spend what a hireling is holding either, so press Stop if you need it back.'],
      ['Changing jobs', 'While you walk home to a new job, the job panel already shows that job and how long it will last. It used to say your old one was about to run out.'],
      ['Treasury', 'Higher levels also take a few silver bars (from level 6), gold bars (from 11) and cut emeralds (from 16).'],
      ['Full stores', 'A hireling making something that needs a completely full store no longer sits down just short of it.'],
      ['Mining and Smithing', 'Mithril and adamantine give more XP while they are slow to work, so a newer metal always teaches you more an hour than the one before it.'],
      ['Cinder seam', 'It gives half the XP it did, and still 3 coal a swing.'],
      ['Crops', 'Hirelings plant what you\'re short of before anything you have plenty of. They pick a ripe crop only when there\'s room for it, so none is wasted, and the plot waits until then.'],
      ['Less waste', 'Hirelings go home with what fits in the Storehouse. They used to fill their pack and throw the rest away, mostly fish.'],
      ['Tend the farm', 'A hireling on this job waits for the next crop. It used to end as soon as there was nothing to pick or plant.'],
      ['Left to you', 'Smiths no longer turn the iron bars you\'re saving into pipes while iron is your newest metal, unless you set an amount of pipes to keep. Traders and acolytes leave what your age project still needs in the store.'],
      ['Storage costs', 'Every store now asks for the same things: what it holds, planks, and from level 5 a little of one item that suits it. That is rivets for ore crates, cord for lumber racks, charcoal for fish barrels and bricks for crop bins. Storage buildings follow the same pattern.'],
      ['Leather', 'It has more uses: a little in each level of the Workshop\'s Harnesses (which take less cord and rope now), 10 for an Ox cart, and 2 in every platebody from steel up.'],
      ['Better wood', 'You can now pay for Storehouse levels with hardwood, teak, yew or ironwood, and need fewer. One yew plank does the work of eight softwood planks. The lumber racks take better logs too: one yew log for three softwood. Choose on Camp\'s Storehouse page.'],
      ['Storehouse research', 'Research has a new Storehouse branch. Three new books make Storehouse levels climb less in price: with all of them, level 30 costs about a third less. Storehouse Shelving is in this branch now and opens earlier.'],
      ['Outposts', 'While an outpost\'s crew is unpaid, you and your hirelings carry everything all the way home. It used to pile up at the outpost, where nobody could use it.'],
    ],
  },
  {
    version: '1.0.13', date: '15 December 2026', title: 'Heirlooms that last the whole run', lines: [
      ['Heirlooms', 'Every heirloom now helps through the whole run as well as at the start. A good bag lets you carry more, the family map shortens trips, an inheritance makes orders pay more, and a bigger yard speeds up your works. You keep every level you own.'],
      ['Masons\' marks', 'Your work gets a little faster for every age you finish in a run.'],
      ['Prices', 'First levels cost more. After a first retirement it usually pays to hold your Legacy, and heirlooms are worth it from the second or third.'],
      ['Fixes', 'An inheritance no longer fills your purse so full that you can\'t deliver orders. A loyal hand asks no wage until your smithy is built.'],
    ],
  },
  {
    version: '1.0.12', date: '15 December 2026', title: 'A clearer Works page', lines: [
      ['Works', 'Each works now has a card like the hirelings\'. The badge\'s ring shows how near each thing is to the amount you keep, and the card says how much it makes an hour. On a phone each one is a single row that you tap to open.'],
      ['Faster works', 'Every works is 30% faster, at any level.'],
    ],
  },
  {
    version: '1.0.11', date: '15 December 2026', title: 'Time left on what you make', lines: [
      ['Time left', 'When you or a hireling make something for an order or a build, the job, the board and the hireling\'s card say about how long is left. They also warn you if it won\'t be done before the order comes down, or if something will run short.'],
    ],
  },
  {
    version: '1.0.10', date: '15 December 2026', title: 'Town projects in stages', lines: [
      ['Age projects', 'The nine projects that open the way ahead, from the smithy to the old forge, are now built in five stages, and you can watch each one go up. The total cost is the same. Each stage takes its materials at once, then needs your own work, from 26 minutes for the whole smithy to 5 h 37 min for the old forge. Work carries on while you\'re away, and goes straight on to the next stage if you have what it takes. Projects you\'ve finished stay finished.'],
      ['Raise the Frame', 'A new Construction spell at Magic 50. Once a day it takes 30 minutes off the stage you\'re working on.'],
      ['Hirelings on a phone', 'Each hireling is now one row showing what they\'re making and how far along it is. Tap one for their job, wage and the rest.'],
    ],
  },
  {
    version: '1.0.9', date: '15 December 2026', title: 'A bigger ending, slower late metals and a new look', lines: [
      ['The ending', 'It\'s now much longer, and takes more than one run. Finish the Orichalcum quest to see what\'s there.'],
      ['Late metals', 'Mining, smelting and forging from Mithril on is slower, until you\'ve earned enough Legacy by retiring. The Mining and Smithing pages say how much.'],
      ['Cooking XP', 'Each dish pays about a sixth more, and a burnt one pays half its XP instead of a tenth.'],
      ['Enchanting', 'It was giving nearly its full bonus by Magic 10. The most it can give now rises with your Magic level, from a fifth at level 1 to all of it at 99, and each enchant adds less. Points you\'ve put in are kept, so bonuses you have now will be lower and grow back as you level.'],
      ['Spells', 'A new tab on the Magic page. Switch a spell on and it casts itself when it has something to do: crops planted partly grown, dishes saved from burning, no walk home from far areas. There are twelve, from Magic 1 to 60, and you can keep one on at first and four by Magic 75. Each cast gives Magic XP.'],
      ['Mana', 'Spells cast from a mana bar, filled by raw items your full stores can\'t hold. Hirelings facing a full store keep gathering while the bar has room. The altar takes what\'s left, and now gives some Magic XP too.'],
      ['Acolyte', 'A new hireling trade from Magic 40. They bring raw items from stores over half full to the mana bar, then to the altar, and leave what your project needs. Over a day of work, overflow grows to be worth half as much again.'],
      ['More to enchant', 'Your hoe and tackle can be enchanted, and combat gear is now weapon and armour, each with the points it had. The Enchanting page has a new picker.'],
      ['New badges', 'Skills, diaries, the Trophy hall, projects and your current job have round badges that fill up as you go.'],
      ['Heirlooms', 'A good bag, The family map, An inheritance or A loyal hand bought during a run now works at once.'],
      ['Hireling slots', 'Slots 2 to 5 need their project built again in each run. Building it in an earlier run used to count. Anyone you\'ve already hired stays.'],
      ['The Last Seam', 'Heartstones now count toward the area\'s diary. Before this they never did, so it couldn\'t be finished.'],
      ['Orichalcum age', 'The game no longer stops with an error when the commission board changes in this age.'],
      ['Orichalcum bars', 'Make and your hirelings smelt seam ore first when you can mine it. It takes 200 ore a bar, where scrap takes 1,200.'],
      ['Make with gems', 'Swords and platebodies that need a cut gem now cut a rough one, or use it as it is if you can\'t cut it yet. Make used to stop at that point.'],
      ['Make and Drop as you go', 'Make now keeps what it gathers even if Drop as you go is on.'],
      ['Tuna dishes', 'Make and your cook no longer get stuck chopping firewood when there\'s only one tuna left.'],
    ],
  },
  {
    version: '1.0.8', date: '15 December 2026', title: 'Monuments, irrigation and rarer secrets', lines: [
      ['Town monuments', 'Build them on Town\'s Upgrades tab from old bars, planks and bricks. Each makes all work 0.2% faster, gives 0.2% more XP and makes commissions pay 0.2% more. Bronze ones open in the Steel age.'],
      ['Irrigation', 'A new Farm upgrade made from iron pipes and bricks. Crops grow 1% faster a level, added to Fertilised beds.'],
      ['Moonpearls', 'Set one into an enchant and it counts as five.'],
      ['Secrets', 'Secrets you find while gathering are rarer, and river bottles turn up much less often. Two found by exploring late in the game are more common.'],
      ['Challenge runs', 'Seven are put away for now while we redo them. One Pair of Hands, A Fresh Start and Ironman are still open, and rewards you\'ve earned stay.'],
      ['Works', 'They now stop at the amount you keep of each thing, instead of making charcoal and parts without end. Tap anything on the Works page to change its amount.'],
      ['Cooking fuel', 'Pick what the cooking fire burns from your cook\'s card as well as the Cooking page. Charcoal is one of the choices.'],
      ['Icons', 'Tuna and 22 other items have clearer pictures.'],
    ],
  },
  {
    version: '1.0.7', date: '15 December 2026', title: 'Hirelings teach you', lines: [
      ['XP from your crew', 'You now get a quarter of the XP your hirelings\' work would give you, in the same skill. A cook raises your Cooking, so new dishes keep opening while you do something else. Their card shows how much an hour.'],
      ['Hand to a hireling', 'The Hand to… list shows what each hireling is doing now.'],
    ],
  },
  {
    version: '1.0.4', date: '14 December 2026', title: 'Smithing, gathering and gear', lines: [
      ['Smithing page', 'Pick a metal, then what to make from it. It says how many you can make, and if you\'re short of bars, Smelt then forge does both in one job.'],
      ['Gathering', 'Each spot shows about how many you\'d get an hour, counting the walk home, and how full your store is. A Needed tag marks what your age project is short of.'],
      ['Gear costs', 'Swords take 8 bars, platebodies 8, shields 5 and helms 3. A set is still 24 bars, with more of it in armour.'],
      ['Gems', 'From Cobalt up, only swords and platebodies take a gem, so a set needs 2 instead of 4.'],
      ['Commission board', 'Orders you can fill now sit at the top, with Deliver all ready. Each order shows about how many crowns an hour of work it pays. Make gathers and makes what an order is short of, hands it in, then goes back to your old job. A full purse now says so at the top.'],
      ['Make what\'s missing', 'Builds and upgrades have a Make what\'s missing button. It gathers and makes the materials you\'re short of, builds it, then goes back to your old job. The age project gets one on the Work tab too.'],
      ['Hand to a hireling', 'Make buttons have a Hand to… choice. A hireling makes it for you, hands it in or builds it, then goes back to their own job.'],
      ['Plots', 'A cook\'s plots grow only food. Give a crafter plots for flax and hemp.'],
      ['Emberfall', 'Its monsters expect adamantine armour now. Only the Last Seam asks for orichalcum.'],
      ['Menus', 'Herblore and Magic have new pages, and the bottom menu works again.'],
    ],
  },
  {
    version: '1.0', date: '14 December 2026', title: 'Your crew looks after itself', lines: [
      ['Trades', 'Seven to choose from: gatherer, smith, builder, cook, crafter, herbalist and trader. Each keeps everything in their trade stocked. Single jobs are still there, and nobody changes job until you say so.'],
      ['Passive bonuses', 'Each trade slowly builds a small bonus, such as faster smithing or a bigger pack. It takes a day of work to fill, and fades quickly if they change trade.'],
      ['Amounts', 'Choose how many of each item to keep and its priority: high, medium or low.'],
      ['Fairer wages', 'Wages follow the average of the day\'s work. Until now they followed its hardest job.'],
      ['Crops first', 'Give plots to a cook, crafter or herbalist and they harvest and replant as soon as one is ready.'],
      ['Research', 'Books are now in six branches, read in order, so there are fewer to choose from at once. You keep everything you\'ve studied.'],
      ['Works', 'They\'ve moved to the Crew tab. Each one now makes a little of everything, and leaves you at least half a store of raw materials.'],
      ['Bosses', 'Works, like hirelings, stay out of an area until its boss is beaten.'],
      ['Time to full', 'The time until a store fills no longer jumps about when a Works is using the same material.'],
    ],
  },
  {
    version: '0.0.118 to 0.0.124', date: 'December 2026', title: 'Tools, Works and balance', lines: [
      ['Tools', 'The hoe, and four levels for each metal of pickaxe and axe.'],
      ['Camp', 'Works and fittings.'],
      ['Fighting', 'Hunting grounds, armour for each area, and monsters that hit harder further out.'],
      ['Quests', 'Steps say what they need, and hints can be tapped.'],
      ['XP', 'Every skill reviewed, with faster and slower things to train on.'],
    ],
  },
];

/** The card after an update, until you read it or close it. A brand new game has nothing to catch up on. */
export function renderNotesCard(): string {
  const n = NOTES[0];
  if (state.notesSeen === undefined && state.stats.trips === 0 && !state.legacy.retirements) state.notesSeen = n.version;
  if (state.notesSeen === n.version) return '';
  return `<div class="tip" role="note">${gi('book')}<p><b>Version ${n.version}.</b> ${n.title}.</p><span class="tip-btns"><button data-act="notes" class="primary">What's new</button><button data-act="notesseen">Close</button></span></div>`;
}
export function notesSeen(): void { state.notesSeen = NOTES[0].version; }

export function openNotes(): void {
  notesSeen();
  ui.notes = true;
  history.pushState({ picker: true }, '');
  document.body.classList.add('sheet-open');
}
export function renderNotes(): string {
  if (!ui.notes) return '';
  return `<button class="sheet-back" data-act="pickclose" aria-label="Close" tabindex="-1"></button>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="What's new"><div class="sheet-head"><span class="grip" aria-hidden="true"></span><h3>What's new</h3><button class="x" data-act="pickclose" aria-label="Close">✕</button></div>
    <div class="sheet-list sk-body">${NOTES.map((n) => `<h4>${n.version}: ${n.title}</h4><p class="help-basic meta">${n.date}</p>${n.lines.map(([h, t]) => `<p class="help-basic"><b>${h}.</b> ${t}</p>`).join('')}`).join('')}</div></div>`;
}
