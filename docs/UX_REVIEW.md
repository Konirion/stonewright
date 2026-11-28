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
