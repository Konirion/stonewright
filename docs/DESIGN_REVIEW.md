# Stonewright design review (2026-11-27, written as Adventurescape)

A pass over `ADVENTURESCAPE_DESIGN.md` and `sim/`, looking for gaps that would block a build or break the pacing the doc promises. Ranked by how much they block. Each item has a recommendation. Items v0.0.1 needed are marked **[v0.0.1]** with what the build does now.

## Blockers (the game can't start or can't progress as written)

### 1. The first tools and buildings are circular
- Clay needs a Bronze pickaxe, the Bronze pickaxe needs Bronze bars, the bars need the Furnace, and the Furnace needs clay ("The first Furnace (raw clay and stone)"). The Skills section says the Furnace is "stone, copper, tin and logs", so the doc disagrees with itself, and copper/tin also need a pickaxe.
- Woodcutting has the same problem: softwood needs a Bronze axe.
- **Recommendation:** start the player with Worn tools that count as tier 1 for access but have power 0.8, and build the Furnace from stone, clay and logs (no metal). The Anvil then needs the first Bronze bars.
- **[v0.0.1]** Worn tools at power 0.8. Furnace = 30 stone + 20 clay + 20 logs; Anvil = 40 stone + 3 bronze bars + 20 logs.

### 2. No starting carry capacity
- Every pack comes from Crafting, and the Satchel needs cord from Farming, which needs the Plot, which needs Iron. So the first hours of play have no pack defined.
- **Recommendation:** "Pockets" with carry 10 (75% efficiency at tier 1), so the Satchel feels like a real upgrade.
- **[v0.0.1]** Pockets = 10, plus a "Riveted sack" (Smithing 5, 10 rivets + 10 logs, carry 15) as a stopgap until Crafting exists.

### 3. Crowns have no source
- Workbench, Plots and Workshop costs are in crowns, but ironman means nothing is sold.
- **Recommendation:** camps cost materials only. **Decided later:** crowns come from a commission board and pay for services only (hireling wages, the Inn); see the design doc's Town section.
- **[v0.0.1]** No crowns. Every upgrade costs materials.

### 4. Farming can't hit the doc's pacing, and the fix
**The problem.** The hours table puts Farming with the gathering skills (1.9 h to level 10), but growth timers cap how many Farming actions you can take: 12 items per plot every 2 h. `sim/sim7_farming.py` plays it out with a 16-hour day and check-ins:

| Setup | Farming 5 | Farming 10 | Farming 50 | Farming 100 |
|---|---|---|---|---|
| A. Doc as written (1 plot) | 84 h real | 244 h real | — | — |
| B. Doc, 3 beds rising to 12 | 28 h | 76 h | 456 h | 1,248 h (52 days) |
| **C. Recommended** (below), checking when ready | **4 h** | **10 h** | **80 h** | **216 h (9 days)** |
| C, checking every 4 hours | 8 h | 28 h | 128 h | 300 h (12.5 days) |
| D. Growth cut to 0.5 h × 1.35^(t−1), XP ×2 | 2 h | 5.5 h | 55 h | 203 h |
| D, checking every 4 hours | 24 h | 60 h | 300 h | 576 h |

Real hours count sleep. The Dock needs Farming 5 and the Still needs Farming 10, both early, so A and B stall the Iron age for days.

**Recommendation: option C.** Keep the doc's growth times and yields, and change only beds and XP:
- **Beds.** The Plot building comes with 3 beds. You can buy one more bed every 8 Farming levels (12 at level 72), paid in timber, stone and nails (materials, per item 3).
- **XP per bed.** Planting a bed gives 12 × xpPerAction(tier). Harvesting gives 5 × xpPerAction(tier) per item (60 for a 12-item bed). So a bed cycle is worth 72 action-equivalents. That is Farming's version of "80 actions per level": a new crop tier takes about one round of beds per level.
- **Strength** gets 10% of the *unmultiplied* harvest XP, so Farming doesn't inflate it.
- Then fix the hours table: Farming is measured in real days with check-ins, not active hours. Its active time to 100 drops from 57 h to about 16 h, so the 926-hour total for all ten skills becomes about 885 active hours plus about 9 to 12 days of farm check-ins running alongside.

**Why C over D:**
- C leaves crop output exactly as the doc tuned it, so potions (12 herb beds sustain one tier I buff) and food need no rebalancing. D quadruples early output.
- C is kind to casual players. Checking every 4 hours costs about 1.4× the time of checking when ready. With D's 30-minute crops, casual players lose most of the growth time (3× to 10× slower), which goes against an idle game that rewards checking in every few hours.
- The early pace is right. Farming 5 (Dock) arrives about 4 hours after the Plot, and Farming 10 (Still) after about 10, which lands in the Iron age where the unlock list puts them.

If the first two hours of waiting feel slow in playtesting, make only tier 1 grow in 1 hour and leave every other tier alone.

### 5. Coal and Stone have no level or tier
- Coal is needed from the first smelt and is the biggest volume sink (1,280 per Orichalcum bar), but it has no level, node speed or pool.
- **Recommendation:** Stone and Coal at Mining 1, rung 1 speed. Consider a rung-5 "deep coal" node so coal doesn't become most of late-game play time.
- **[v0.0.1]** Stone, Clay and Bronze ore at Mining 1; Iron ore at Mining 10. **Changed later:** Bronze and Iron burn charcoal from logs, and coal is the Steel age's new resource at Mining 20 (area 3), with no coke and no charcoal after Steel. Steel is iron ore and coal, so Steel ore was removed.

## Contradictions, with a recommendation for each

### 6. What tool a node needs
- **The conflict.** The Mining text says an ore needs "a pickaxe one tier below it". The Tools section says "a tool of at least its tier" and then "each missing tier multiplies action time by 4", which is a penalty, not a requirement.
- **What the tables actually use.** Every table follows *same tier*: Silver (rung 2) needs Iron, Sapphire (rung 3) Steel, Gold (rung 4) Titanium, Ruby (rung 5) Cobalt, Diamond (rung 7) Adamantine, Hardwood (rung 3) a Steel axe, Mythical (rung 8, no metal) Adamantine.
- **Why "one below" exists.** Under a strict same-tier rule you can never mine Iron ore, because the Iron pickaxe needs Iron ore.
- **Recommendation: one rule that keeps every table.**
  - A node's tool tier is its own rung (or the last metal below it at rungs 8 and 10).
  - One tier below still works, at ×4 action time. That's the bootstrap: 8 Iron ore with a Bronze pickaxe takes about 4 minutes, then you forge the Iron pickaxe.
  - Two or more tiers below can't gather at all.
  - Worn tools count as tier 1.
- This replaces my earlier "one tier below at full speed" call. **[v0.0.1]** uses this rule: Iron ore with a Bronze (or Worn) pickaxe runs at ×4, and the Gather tab says so.

### 7. Which raw items are capped, and how
- **The conflict.** Storage lists four capped pools (Ore, Timber, Fish, Herbs and crops). The Storehouse section says every raw item has its own cap. Magic lists the pools as "Ore and Stone, Timber, Fish, Crops and Herbs". Gems are both "raw" (Resources) and "uncapped" (Storage).
- **Recommendation:**
  - The cap is per item, and every item in a pool has the same cap, set by that pool's Storehouse level. This is what the smelting "slices" text already assumes.
  - The Ore pool is stone, clay, coal, every ore, silver and gold.
  - Gems are uncapped. They're rare, they have a pity counter, and losing one to a full storehouse would feel terrible.
  - Fire clay is crafted, so uncapped.
- **[v0.0.1]** matches this for the Ore and Timber pools.

### 8. How long storage binds at Orichalcum: 8 or 11 upgrades
- The tuning notes say 8; the storage table says 11.
- 11 is right: `200 × 1.09^10 = 473`, which is below the 476 items that 4 hours at 119/h produces, and level 11 gives 516.
- **Recommendation:** fix the tuning note to 11.

### 9. "Pack Frames" means two things
- It's a Crafting pack (carry 80) and a Workshop track (+carry for hirelings). The Attributes section's "hirelings use Pack Frames instead" could mean either.
- **Recommendation:** rename the Workshop track **Harnesses** and fix that sentence to "hirelings use Harnesses instead".

### 10. Hireling rate
- **The conflict.** Hirelings start at 20% "rising to a cap of 40% with buffs". The bonus table assumes 25%, 28% and 30%. Leadership adds +0.1 points per level "inside the 40% cap". The Workshop's Mentors track raises the "rate cap" by +0.25% per level.
- So Mentors raises a cap while Leadership raises the rate, and nothing says what reaches the cap.
- **Recommendation:** one additive formula.
  - `rate = 20% + 0.1 × Leadership + 0.25 × Mentors level`.
  - The maximum is 20 + 9.8 + 10 = 39.8%, so the 40% cap is just a safety rail.
  - The table's 25/28/30% then mean roughly Leadership 30 to 50 plus Mentors 8 to 20. Say that next to the table.

### 11. Tool +n upgrade cost doesn't keep "the same ore cost"
- `ceil(4 × 1.2^n ÷ 2^(t−1))` rounds up to at least one bar, and a bar's ore grows 2^(t−1) × 1.25^(t−2), not 2^(t−1).
- So the cost is flat for a long stretch: 8 upgrades at 1 bar at Cobalt, 16 at Adamantine, and 23 at Orichalcum, where each one costs 1,221 ore.
- **Recommendation:**
  - Pay upgrades in the metal's signature part: `ceil(40 × 1.2^n ÷ 2^(t−1))` parts.
  - That's 10× finer, so the flat stretch drops to 0 at Cobalt, 3 at Adamantine and 11 at Orichalcum (each 1 sigil, 122 ore). It also gives parts a sink.
  - Reword the text to "about the same ore at every tier, growing 1.25× per tier".

### 12. Ascension: what `agesCleared` counts
- The unlock condition is clearing the final tier trial in *one* skill, but the numbers assume all 10 ages per run. It doesn't say whether the count is per run or lifetime, or how an age with no new metal (rungs 8 and 10) gets "cleared".
- **Recommendation:**
  - Define `bonus = 0.01 × Σ agesCleared` over all past runs. A partial run still counts, and a full run adds +10%, which matches the doc.
  - An age is cleared by its tier trial. Rungs 8 and 10 get a mastery trial instead: the previous metal's full set at +10.

### 13. Gear's carry-over cost: one previous tier or all of them
- "Making top tiers hard" says each piece costs 25% of "the previous tiers' materials" (plural, which reads as cumulative). The Gear section says 25% of the previous tier's bars for the same piece (2.5 bars for a weapon).
- **Recommendation:** previous tier only. The worked numbers already use it, and cumulative would make Orichalcum pull in seven metals.

### 14. Two healing formulas
- The dish table uses `heal = 4 × 1.2^(fishRung−1) + 2 × 1.2^(cropRung−1)`, so the first dish heals 6.
- The HP section says `heal(t) = 4 × 1.2^(t−1)`, "about 4 at tier 1".
- **Recommendation:** keep the dish formula and delete the other one. Max HP 99 against a 22-heal top dish is fine.

### 15. Workshop cost wording
- "The first 10 levels cost about 1,600" is wrong. They cost about 8,100 in total; level 10 *alone* costs about 1,600.
- The level 20 (about 6,500) and level 40 (about 107,000) figures are single-level costs and are right.
- **Recommendation:** reword to "level 10 costs about 1,600".

### 16. Smaller wording mismatches
- **Pillars vs unlocks.** The pillars say "every skill has a building to unlock it", but Mining, Woodcutting and Construction are open from the start. Reword to "every other skill".
- **Dock.** `sim2.py` gives the Dock a Farming 5 requirement, but the unlock text doesn't list it. Add it.
- **Training Yard.** The Clay section says it uses firebricks; the unlock list doesn't. Add firebricks to the unlock list.

## Unspecified (fine for now, needed before the relevant milestone)

17. **What Construction does between buildings.** It needs a repeatable action to reach Construction 10 and 20. Recommendation: sawing planks is a Construction action at a Sawpit, which also gives the plank ratio a home.
18. **Gem drop rates** and the pity counter's values.
19. **Combat level** is used for HP but not defined.
20. **Magic is missing from `sim2.py`'s skill list** (it's added in `sim6.py`), so the "926 hours" figure only matches sim6.
21. **Leadership XP rate.** Now defined in the design doc's Hirelings, Leadership and achievements section (hireling-hours, commissions, achievements), along with slot gates. The numbers are hand estimates and need a hireling sim.

## Found in the v0.0.1 playthrough

22. **Bronze bars pile up.** Smithing 10 takes about 1,000 smelting actions, so the scripted player ends the Bronze age with about 1,100 spare Bronze bars. Tools, the sack, rivets and upgrades use only a few dozen. Bars are uncapped, so nothing breaks, but the work feels pointless. Recommendation: bring the doc's Bronze gear set (weapon 10 bars, body 8, shield 4, helm 2) into v0.0.2 as Smithing training items with XP per bar, and the trial craft of the full set as the gate to Iron. That gives bars a purpose before Combat exists. **[v0.0.1]** Done: Bronze and Iron gear (one action's XP per bar), and the Bronze set trial gates Iron smelting, nails, tools and gear. In the playthrough the trial lands around hour 3.5 and spare bars drop from about 1,100 to under 20. Swords now pile up instead; a later sink (salvage, enchanting or Combat) should use them.

## Found in the Steel-age simulation

23. **Crowns pile up mid-game.** *Resolved by town projects (Market Hall, River Bridge, Bunkhouse, Trophy Hall) and rerolls: the 180-hour sim now ends with 400 to 2,900 crowns after spending 10,000 to 13,000.* By hour 70 the scripted player holds 4,000 to 6,500 crowns with nothing to buy: slot 3 needs the Titanium trial, and the Inn stops adding board slots at level 6. A mid-game sink is needed before Titanium, such as the land deeds and Waystation fees in the Town section, or Inn levels that keep adding taproom income and offline time.
24. **Steel comes quickly once open.** Smithing 20 and the Steel pickaxe land together around hour 27, and the Steel trial follows about 5 hours later, because the Steel set (24 bars, 120 ore, 192 coal) is small next to the Iron age's Smithing grind. Fine for now; worth watching when Titanium is added.

## Found in the Titanium-age simulation

25. *Resolved by charcoal fuel: Woodcutting 20 now lands around hour 36 to 40 instead of 67.* **Woodcutting is a late bottleneck.** Hardwood needs Woodcutting 20, which the scripted player only reaches around hour 67 because nothing before Steel asks for much wood. The Bridge waits on it as much as on crowns. Giving early content a little more wood (or Woodcutting XP for sawing) would smooth this.
26. **Hauling in area 4 is weak.** The best pack is still the 15-carry Riveted sack, about 68% efficient at Titanium's distance. The doc expects a Backpack (Crafting 10) by areas 3 to 5, so Crafting is the next skill that matters for pace.
27. **The Bunkhouse skips Cooking 20** in v0.0.1 because Cooking doesn't exist yet. Add the requirement back with the Kitchen.
28. **Hardwood sawing moved to Construction 15** (was 20) so the River Bridge (Construction 15, 60 hardwood planks) is buildable at its own level.

## Found in the fuel rework

29. *Resolved: traders now sell single items at a market stall up to a day of their own work, never filling commissions. Income with a trader stays level (0.99× to 1.08×), and progress is slower because that hireling stops producing.* **Trader duty was strong for players who rarely check the board.** In the sim, whose player fills commissions every hour or two, a trader adds 36 to 56% to crowns earned over 200 hours even at a 40% cut and one sale every 2 days, because spare gear piles up and the trader sells it while most postings would otherwise expire. For an attentive player the effect is smaller. Options: leave it (it rewards 25 commissions and costs a hireling's output), cap a trader's sale size, or make each trader-filled commission count less toward the board.
30. **Mining 20 to 30 needed a second tier-3 node.** With Steel ore gone, only coal trained Mining at tier 3, and Mining 30 slipped to hour 77 to 90. The Deep iron vein (same iron ore, area 3, Mining 20) brings it to 63 to 83.

31. **Fixed: trials counted pieces you currently own.** A trader selling a just-forged piece could stop a trial from ever completing. A trial now counts each piece you've ever forged, so selling, delivering or displaying gear never undoes it.

## Found adding Farming, Fishing and Cooking

32. **Cord is spun at the Plot (Farming) for now.** The doc says flax refines into cord 1:1 but doesn't say which skill; Crafting is the natural home once it exists.
33. **Seeds are free.** The doc says planting "costs seeds" without saying where seeds come from. Either a share of each harvest (say 1 of the 12) or drop seeds.
34. **The Bunkhouse still skips Cooking 20** (review #27). Cooking now exists, but the hireling sim's scripted player doesn't cook yet, so adding the requirement would need the sim taught first.
36. *Addressed: fed hirelings now work faster (+4 points, +2 per dish tier), eat your best dish, and one dish lasts 2 days. Averaged over 8 seeds (`FOOD_COMPARE=1 npx vitest run tests/hireling-sim.test.ts`): the third hireling arrives at the same time with or without food (171 against 172 hours), crowns come out about 1,300 ahead (wages saved 3,700 to 3,900, commission income 2,500 lower), the Titanium trial is about 3.5 hours later, and the player gains about 65 skill levels plus the food achievements. So food is optional and mildly worth doing; the remaining cost is the Iron-age setup (Plot, Dock, Kitchen), which delays the second hireling about 7 hours. Larger bonuses (+6 points) barely changed that. Single-seed results swing by 5 to 10 hours, so use the 8-seed average. *Then added, to reward managing food:* a variety bonus (+2 points for a different dish than last time), 50% more Leadership XP for fed hirelings, and a 1.6× premium on dish commissions. Over 8 seeds this brings food level or slightly ahead on progress (Titanium trial 106.8 against 108.3 hours, third hireling 172.7 against 172.1) while still saving wages and adding about 60 skill levels. The sim can't show much more because its milestones are held up by your own ore and coal mining, which food doesn't touch. A test that handed the food chain to one hireling stalled Titanium, because that hireling normally mines the coal; a proper "kitchen hand" job that rotates farm, fish and cook by itself would make that viable.* *Done: hireling chains (Kitchen hand, Smelter, Sawyer) from Leadership 10. A Kitchen hand gives the same 8-seed results as cooking yourself without using your time.* **Food barely paid for itself before Combat.** The hireling sim now has two runs that also farm, fish and cook (`tests/hireling-sim.test.ts`, seeds 11F and 22F, 200 hours). Hirelings ate 670 to 710 meals, saving about 3,000 to 3,200 crowns in wages. But the time spent on food cut commission income by 3,600 to 6,000 crowns, so the net is about break-even to slightly negative. The Titanium trial came later in one seed (hour 130 against 94) and about the same in the other. The gains are skill levels (Farming 34 to 35, Fishing 13, Cooking 9) and their achievements. To give food a real purpose before Combat, the simplest option is to make fed hirelings work better, for example +2 points of hireling rate when fed and +1 more per dish tier, so better dishes matter. Another is to make unfed hirelings cost 2× instead of 1.5×.
37. **Cooking 20 for the Bunkhouse would block hireling 3.** Cooking only to feed hirelings reaches Cooking 9 by hour 200, so a Cooking 20 requirement means a deliberate grind of about 8 active hours. Recommendation: drop the requirement to Cooking 10, or leave it out.
35. **Only shrimp and salmon, and four crops,** exist so far; Tuna (40) and Hemp (35) belong to the Cobalt age.

## Found adding Crafting, the Workshop and Herblore

38. **Crafting's training and the Bench's timing.** With the Bench in the Steel age and only cord spinning to train on, Crafting was limited by how fast flax grows, and the scripted player didn't get a Backpack until hour 130, after Titanium. Moving the Bench to the Iron age (4 iron bars, 30 planks, Construction 5) and letting silver jewelry train Crafting from level 1 at 4 actions' XP brings the Bench to hour 13 to 19 and the Pack Frame to about hour 61. Over 8 seeds, packs are then about neutral on Titanium-age progress (Titanium trial 112.7 against 108.3 hours, third hireling 171.5 against 172.1) and pay off in the farther areas later. With food as well, the third hireling arrives at hour 162, the best of the variants.
39. **Haste applies to your own actions only**, and Learning to your skills (not Leadership). The doc didn't say; applying them to hirelings would stack with fed bonuses and the Workshop.
40. **Hireling chains now take a stock target you set** (25 to 800 bars or planks) in the Hirelings tab.
41. **An end-of-version note** appears once the Titanium trial is done.
26. *Resolved: packs (Satchel 20, Backpack 40, Pack Frame 80) are in.*

## Found finishing the Titanium age

42. **Construction XP gaps closed.** Inn levels and town projects gave no Construction XP, though they're the biggest builds. They now give 5 + n and 50 actions respectively, and the Handcart 30.
43. **The Sanctum uses up the Hauler's Ring.** The doc lists the ring as a building material, so it's spent; you can make another.
45. *Done differently: vehicles now add a little carry and mostly cut travel time (Handcart: carry 100, −15% trips), and each one goes to you first, then hirelings in order. Agility is in as shortcuts: each trip leg has Agility × 0.5% to halve, averaging the doc's −24.5% at 99. The sim's player reaches Agility 34 by hour 200 (about 20% of trips get a shortcut). Agility may want faster XP if it should feel noticeable sooner; the sim still never builds a Handcart, as it doesn't reach Construction 30.* **The Handcart was poor value for you in the Titanium age, but strong for hirelings.** Construction 15 to 30 takes about 11 hours of focused sawing (1,455 hardwood saws plus the logs), close to the doc's 15.6 hours to Construction 30. For you, a Handcart over a Pack Frame is only +4% hauling in area 4 (+10% in area 8, +16% in area 10), which matches the doc putting it in areas 9 to 10. Hirelings carry 20, though, so a cart would lift a gathering hireling's output +23% in area 3 and +30% in area 4. Recommendation: let each Handcart you build be lent to one gathering hireling, as the doc intends for vehicles ("for hirelings and streaming income"). That gives Construction 30 a real Titanium-age payoff.
46. *(Done 2026-11-28: the overflow altar is built, at half the hand rate as asked, so 40 items per 1.2^(tier−1) E, no Magic XP, only tiers you can channel. The sim still doesn't reach the Sanctum.)* **Magic has a lot to absorb, but the sim's player can't reach it.** Over 200 hours the scripted player loses 14,000 to 15,000 items (about 70 an hour) to full storehouses, mostly hireling deposits. That's 700 enchant actions' worth, enough to take a pickaxe past E 300 (+24% tool power). But the Sanctum needs Crafting 30 and a cut sapphire, and the sim's player only reaches Crafting 20, and enchanting is a job you have to run yourself, so nothing catches overflow while you're away. Recommendation: with the Sanctum built, items that would be lost at a full storehouse go to the altar instead and become enchantment on a target you choose (20 items per 1.2^(tier−1) E, no Magic XP), so Magic becomes the away-from-keyboard surplus sink the doc describes. Then teach the sim to reach Crafting 30 and the Sanctum, and measure.
44. **Magic and the Handcart aren't in the hireling sim yet.** Construction 30 for the Handcart is beyond where the sim's player gets by hour 200 (Construction 22 to 27), so Handcarts arrive late in practice unless you saw a lot of hardwood. The sim's Iron-age Crafting also now stops at Crafting 10 (Backpack) and goes to 20 after Steel; slot 2 arrives at hour 40 to 56.

## Smaller suggestions

- Add placeholder rows for rungs 8 and 10 to the Tiers table so code can index by rung without special cases.
- Say outright that gathering a lower-tier item gives that tier's XP, so grinding Bronze at level 60 is slow on purpose.
- Settle fractional vs whole-bar smelting. The slice model already implies fractional, and v0.0.1 uses it.
- Define what happens when a pool caps during offline time. v0.0.1 keeps working, drops the overflow and reports it in the "while you were away" summary.

## v0.0.1 scope (what was built)

The Bronze age, ending at the first Iron tools:

- Skills: Mining, Woodcutting, Smithing and Construction. The other six are shown locked.
- Construction: the Sawpit (20 stone, 30 logs) saws 1 log into 1 plank (12 s). Planks go into the Anvil, Storehouses and Workbenches.
- Workbenches for Mining, Woodcutting, Smithing and Construction: +1.5% speed per level, level capped at Construction level, paid in planks and stone (plus rivets from level 3, nails from 10).
- Charcoal at the Furnace: 5 logs make 5 charcoal per action, the fuel for Bronze and Iron bars and bricks.
- Tool +n upgrades are paid in rivets or nails (review #11).
- Farming: the Plot (50 nails, 40 planks, 40 stone; Mining 10, Smithing 10, Woodcutting 5) with 3 beds, +1 bed every 8 Farming levels (planks, stone, nails). Potato, Flax, Wheat (15) and Tomato (30) grow in real time (2 to 3.9 h) on a farm clock that keeps running past the offline limit. "Tend the farm" harvests ready beds and replants empty ones; XP is 12 actions per planting and 5 per harvested item (review #4). Flax spins into cord at the Plot. In the real game, tending as crops ripen reaches Farming 5 at 4.1 h and Farming 10 at 10.3 h (`tests/food.test.ts`), matching the review #4 target.
- Fishing: the Dock (80 nails, 20 cord, 40 planks; Farming 5). Shrimp (Fishing 1, Bronze Net: 2 bronze bars + 8 cord) and Salmon (Fishing 20, area 3, Steel Rod: 2 steel bars + 4 cord + 1 plank, after the Iron trial). Fish go in a capped Fish pool and use the usual pack and trip.
- Cooking: the Kitchen (16 hinges, 40 bricks, 60 planks; Smithing 20). Six dishes from shrimp or salmon plus potato, wheat or tomato, with burning (50% at the dish level, 1.2 points better per level above), 10% XP when burnt, a log of fuel per cook (Hardwood lasts 2), and heal values for later. Hirelings eat one dish a day and cost the base wage; without food they eat at the Inn at 1.5×. Achievements: Green Thumb, Angler, Chef.
- Titanium age: Magic at the Sanctum (enchant tools, packs and rings with 20 raw items of a tier per action) and the Handcart (Construction 30: 8 gears, 20 nails, 24 hardwood planks; carry 150).
- Titanium age: the River Bridge opens a far-bank Titanium lode (Mining 30, rung 4). Titanium bars (8 slices of 1.5625 ore + 2 coal), Titanium gears, Titanium tools and gear (the Steel trial unlocks it). Clay recipes: bricks, fire clay and firebricks. Gears and firebricks feed Inn level 7+ and Storehouse/Workbench level 20+.
- Town projects (Trophy Hall, Market Hall with daily rush orders, River Bridge, Bunkhouse), commission rerolls (10% of the reward), and Collector and Town Builder achievements. The Bunkhouse opens hireling slot 3.
- Steel age: Coal (Mining 20, area 3) and a Deep iron vein (Mining 20, area 3), Oak/Hardwood (Woodcutting 20), Steel bars from iron ore and coal (4 slices of 1.25 iron ore + 2 coal), Steel hinges, Hardwood planks (0.8 per log, Construction 15), Steel pickaxe and axe, and Steel gear. The Iron trial unlocks it. Inn level 4+ uses hardwood planks and hinges; Storehouse and Workbench level 15+ use them too.
- Hirelings: slots 1 and 2 (slots 3 to 5 shown, gated on later content), applicants, wages, Leadership, 15 achievements, Inn taproom income and Trader duty.
- Town: a calendar (20-minute days, 365-day years) with a clock in the header, crowns, and the commission board (opens on your first gear piece, posts at Morning and Evening, 2 slots plus 1 per Inn level). The Inn adds board slots and 6 minutes of offline time per level. Hireling wages are in the design doc only, since hirelings aren't built yet.
- Items: Stone, Clay, Coal, Bronze ore, Iron ore, Softwood logs; Bronze and Iron bars (fractional), Rivets, Nails; Worn, Bronze and Iron pickaxe and axe with +n upgrades.
- Buildings: Furnace, Anvil; Ore and Timber Storehouse levels.
- Loop: one job at a time, pack fills, trip, deposit into capped pools, 4-hour offline catch-up, autosave.
- Formulas live in `src/core/` with no DOM, and the tests check them against `sim2.py`.
