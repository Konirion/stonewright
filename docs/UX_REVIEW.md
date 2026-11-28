# UX review (2026-11-28)

Played a fresh save and a late-game save (all buildings, a hireling, Titanium done) in the browser, on desktop and at phone width (375 px). Ranked by impact.

## Fix first

*Items 1 to 5 are done (2026-11-28): the job comes first on phones; the Skills panel is the menu, with Work (named for the selected skill), Build, Town, Crew and Achievements tabs; finished gear tiers, built buildings and Workbenches fold away (late-game Smithing 2,720 → 1,444 px, Build about 3,400 → 1,691 px); lists show only the next locked thing and undiscovered skills show "?"; a "Next" line under the current job points at the next goal.*

1. **On a phone, the current job is below the fold.** The 12-row Skills list comes first, then the job, then the tabs. The CSS rule meant to put the job first never matches (`.col:first-of-type` doesn't apply because the Skills panel is the first `section`). Fix: order the job column first on narrow screens, and collapse Skills into a short strip there.
2. **Thirteen action tabs in two rows.** Gather, Smithing, Construction, Tools & packs, Farming, Cooking, Crafting, Herblore, Magic, Commissions, Hirelings, Town, Achievements. There's no grouping, and the order shifts as tabs unlock. Recommendation: make the Skills panel the navigation (click a skill to open its actions) and keep five top tabs: **Work** (the selected skill), **Build** (Construction, packs, tools, vehicles), **Town** (commissions, projects, Inn), **Crew** (hirelings) and **Achievements**.
3. **Two tabs are walls of rows.** Late game, Smithing is 31 rows (about 2,700 px, more than two screens) and Construction 30 rows (about 2,550 px). Most rows are finished or irrelevant: gear for metals whose trial is done, buildings already built, every Workbench. Recommendation: collapse finished tiers into one summary line ("Bronze: trial done"), hide built buildings behind a "Built" toggle, and group Construction under collapsible headings.
4. **Day one spoils the map, against the "a little obscured" direction.** A new save shows 9 locked gathering spots (including "Needs the River Bridge (Town projects)"), all 10 skills at level 1, and, later, hireling slots 4 and 5 with "Leadership 70" and "25,000 crowns". Recommendation: show only the next locked thing in each list ("Something deeper in the hills…"), show skills as "?" until they open, and show only the next hireling slot.
5. **No first goal.** A new player sees "Idle — Pick something to do below", with nothing pointing at the Furnace or what it needs. Recommendation: a single "Next:" line under Current job (Furnace: stone, clay, logs), or an opening hint in the log.

## Should fix

*Items 6 to 10 are done (2026-11-28): rows show the level and time, with XP and yield in a tooltip; hireling cards lead with one status line ("Smelter: waiting (stockpile full or inputs short)"), then speed, meal and carry; a crew strip under Current job shows each hireling (click to open Crew); the Storehouse shows only tabs that hold something; Export, Import and Reset moved into a ⚙ menu.*

6. **Rows still carry a lot of numbers.** Every gathering row reads like "Lv 1 · area 1 · 7.5 s each · 1.9 XP · yield ×1.002". Keep the level needed and the time; move XP and yield into a tooltip.
7. **Hireling cards contradict themselves.** One line reads "Working · 21.5% of your speed · ate at the Inn · carries 100 · has a Handcart · waiting: stock is full or inputs are missing". Split it into a status ("Waiting: stockpile full") and a details line.
8. **You can't see your crew without opening their tab.** Recommendation: a compact crew strip under Current job, one line per hireling ("Lio · smelting bronze").
9. **The Storehouse has 9 tabs even when most are empty.** Show only tabs that hold something; search already covers the rest.
10. **Export, Import and Reset sit in the header beside the clock.** They're rarely used, and Reset is one misclick from Export. Move them into a ⚙ menu.

## Nice to have

11. Clicking a skill in the Skills panel could jump to its actions (this falls out of item 2).
12. The log mixes plain events and in-world hints well; a small filter ("events / hints / all") would help once it gets busy. Old saves still show the earlier technical lines until they scroll off.
13. The clock, crowns, tab dots for actionable commissions and applicants, and the light theme all read well; keep them.

# Second pass (2026-11-28, Cobalt build)

Played a copy of a late save with every system open: combat with all five areas, Cobalt, Magic and the altar, Crew, Town with Roads, and the new drops. Checked at desktop width and at phone width (375 px). The real save was restored afterwards.

## Bugs found and fixed in this pass

- **The Crew and Fishing tabs crashed once you owned a Dock.** The Drift Net wasn't recognised as a fishing tool, so checking the tuna banks threw an error and those tabs stopped updating. Fishing tools are now read from the tool list. A test covers it.
- **HP only refilled after a fighting trip.** The save showed 10/37 HP while idle, so the first trip of a session started hurt. HP is now full whenever you aren't fighting.

## Should fix

*Items 1 to 8 are done (2026-11-28):*
- Combat says "Wield a weapon to fight." once.
- Cobalt gear is one row per piece that falls back to rough sapphires on its own ("(using rough)").
- Recipes name what's short ("short of coal") instead of "Not enough materials".
- Mining, Furnace and Anvil lists are in level order.
- Built town projects fold into "Built (n)".
- Magic and the altar list only rings you own.
- The board merges a repeated item into one bigger order.
- The phone header is down from about 190 px to 129 px (title and ⚙ on one line).

1. **The combat screen repeats "Wield a weapon first" on every area,** and shows "max hit 1" with nothing in hand. Say it once at the top ("Wield a weapon to fight") and hide the per-area locks until a weapon is on.
2. **Cobalt gear lists every piece twice** (cut and rough sapphires): 8 rows for a 4-piece set. Make it one row per piece. Start uses a cut sapphire if you have one and falls back to rough, and the cost line says "1 cut sapphire, or 3 rough and more bars".
3. **"Not enough materials in the storehouse" appears under almost every recipe** (about 20 times on Smithing). It's noise once you know the screen. Dim the Start button and name what's short ("Short: coal") instead.
4. **Lists aren't in tier order.** Mining shows the Silver seam (Lv 14) after the Deep iron vein (Lv 20), and the Anvil goes rivets, bearings, gears, hinges, nails. Sort by level within each list.
5. **The Town tab keeps every built project as a full row** (Trophy Hall, Market Hall, River Bridge, Bunkhouse). Fold built ones into a "Built" line, as the Build tab already does.
6. **Magic and the altar list rings you haven't made** (the Warrior's Ring shows up with no ruby in sight), which spoils what's ahead. List only what you own.
7. **The commission board repeats the same item.** With only Bronze gear made, it showed five Bronze sword orders and two Bronze helm orders. Spread orders across everything you've made, and merge same-item orders.
8. **On a phone the header takes about 190 px** (title, clock, totals and the ⚙ on a row of its own) before the current job. Put the ⚙ beside the clock and shorten the totals line.

## Nice to have

*Items 9 to 11 are done (2026-11-28):*
- The hireling Job dropdown is grouped by skill (Chains and duties, Mining, Smithing and so on).
- Bars and parts of metals two or more tiers behind your newest fold under "Older metals".
- The log has All / Events / Hints buttons.
- The ⚙ menu closes when you click anywhere else.

9. The hireling Job dropdown has more than 40 options. Group them (Chains, Mining, Woodcutting, Fishing, Smithing, and so on).
10. Old-metal rows (smelting Bronze and Iron bars, rivets and nails) stay forever. Fold them under "Older metals" once a newer one is open.
11. Still open from the first pass: a log filter (events / hints / all), and closing the ⚙ menu when you click elsewhere.

## Working well

The crew strip, the hireling status lines, the "Next" goal, hiding drop uses until found, the "biting now" and "frenzy!" tags, the Roads row and the combat job panel (HP bar, food and spoils) all read clearly. Nothing scrolls sideways at phone width.

# Phone layout (2026-11-28)

Chosen: a bottom bar with skill chips (option B of two mockups; the other was a Kittens-style side rail). On screens 640 px and narrower:
- **Bottom bar:** a fixed bar with Work, Build, Town, Crew, Store and More (the Journal and the log). Town and Crew show a dot when a commission or an applicant needs you. Only the chosen section shows, so the Storehouse and log no longer sit at the bottom of a long scroll.
- **Skill chips:** the skills you've discovered are a swipeable row of chips at the top of Work, replacing the Skills panel on phones.
- **Current job, pinned at the top:** title, progress, Home and Stop buttons, and the pack (or HP and food when fighting). When idle, it shows the next goal. It replaces the job panel on phones.
- **Latest log, above the tabs:** the two newest lines. Tap them for the full log in More.
- **Storage:** the Storehouse tab on the bar (renamed from Store).
- **Bigger buttons:** row buttons, tabs and the bar are at least 44 px tall.
- **Taps, not scrolls:** buttons act only on a tap, not when a scroll starts on them.
- **Desktop and tablet** keep the three-column layout.

# Camp, Skills and Storage (2026-11-28)

- **Build is now Camp** (like Kittens Game's Village). It holds the buildings, Storehouse levels, vehicles, tools, packs and the Workshop.
- **Skill camps:** the workbench upgrades are now the Mining camp, Logging camp, Smithy, Carpenter's shed, Tool shed, Fishing hut, Larder, Jeweller's bench, Drying racks and Ritual circle.
- **Phones get a Skills tab:** every unlocked skill in a 3-wide grid with a bar to its next level (tap one to open it), and the three attributes below.
- **Storage on phones** shows everything at once, under small skill headers instead of tabs. The search box filters it. Desktop keeps the tabs.
