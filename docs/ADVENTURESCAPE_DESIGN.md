# Stonewright: Game Design Document

2026-11-27 · @Jake · updated with the decisions in DESIGN_REVIEW.md

## Overview

Stonewright (formerly Adventurescape) is a slow, Kittens-style idle game with RuneScape-style tiers: one active job at a time, capped raw stockpiles, uncapped crafted goods, and every percentage bonus earned slowly. Simulated, a single skill takes about 57 hours of active play to reach level 100 (gathering) and up to 143 hours (Crafting), or about 885 active hours for the ten non-combat skills before hirelings, potions and ascension, plus about 160 for Attack and Defence. Farming runs alongside on real-time growth and takes about 9 to 12 days of check-ins to reach 100.

**Pillars**

- One job at a time. Hirelings add parallel income, slowly, at reduced rates.
- Raw materials are capped pools that fill in pulses (gather, haul, deposit). Crafted goods are uncapped.
- Mining, Woodcutting and Construction are open from the start. Every other skill has a building to unlock it, and every building needs materials from other skills.
- Ironman, with one exception: you can sell finished goods to the commission board for crowns, but crowns never buy materials, items, XP or speed. Every item still comes from your own gathering, and camps, plots and the Workshop cost materials only.
- Higher tiers give less per raw item, so old tiers stay in demand.
- Bonuses are small, additive and halved from the first draft. Ascension adds a late, small final multiplier.

**Core loop**

- Gather raw items into a pack.
- When the pack is full, walk to the storehouse and deposit.
- Refine and craft from the pools (smelt, forge, cook, brew).
- Spend on camps, tools, packs and workshop upgrades.
- Check in every few hours as pools fill and the offline limit (4 hours) runs out.

## Skills and unlocks

**Soft gates (2026-11-28).** The main line (Mining, Smithing, Woodcutting for fuel, and Construction for buildings and the Bridge) is what each tier's trial needs. Every other skill (Crafting, Farming, Fishing, Cooking, Herblore, Magic and combat) makes progress faster or cheaper but never blocks it. Where a side skill sits on the main path, there's a slower brute-force route that costs more of what the main line gathers. The first case is Cobalt gear: a piece takes one cut sapphire (Crafting 30), or three rough sapphires in a heavier setting (1.5× the piece's Cobalt bars, about 12 more bars a set). Rubies and diamonds will follow the same pattern.

Nine buildings open every skill and none needs a material above level 30. Mining, Woodcutting and Construction are open from the start, and each building needs materials from other skills so breadth comes early.

*[embedded diagram or chart, see the doc]*

Hours are the active play needed to reach each building's prerequisite levels, summing each skill's training once at 85% efficiency with no bonuses, so they are upper bounds: gathering inputs for a processing skill also trains the gathering skill, which makes real times shorter.

- **Starting kit:** a Worn pickaxe and a Worn axe (they count as tier 1 for access, at 0.8 power) and Pockets that carry 10.
- **Bronze (level 1):** the Furnace (30 stone, 20 clay, 20 softwood logs, no metal) unlocks Smithing. The Anvil (40 stone, 3 bronze bars, 10 planks) follows once you've smelted. The Sawpit (20 stone, 30 softwood logs) opens Construction's plank sawing.
- **Iron (level 10):** Plot (iron nails and planks), Dock (iron nails and flax cord, Farming 5) and Still (iron pipes and Farming 10 herbs). They need Mining 10, Smithing 10 and Woodcutting 5 to 10.
- **Steel (level 20):** Kitchen (steel hinges, bricks, planks) and Bench (steel bars and hardwood planks, plus Construction 10).
- **Titanium(level 30):** Training Yard (titanium bars, firebricks, Cooking 5, a weapon, Construction 20 from 2026-12-03), Bunkhouse (a town project: crowns, hinges, hardwood planks and firebricks, Construction 20; Cooking 20 once Cooking exists; lodges hirelings 3 to 5, while the first two stay at the Inn) and Sanctum (firebricks, titanium gears, a Hauler's Ring and a cut sapphire, which needs Crafting 30).

## Tiers

There are eight metals on ten level rungs, one rung every 10 skill levels, and Orichalcum at level 80 is about 3.1× the power of Bronze but costs 1,200× the raw ore. Power grows slowly while the ore, coal and smelting time in each bar grow fast, which is what makes each age feel expensive. Recipes ask for the same number of bars at every tier, so a top-tier piece is expensive because its bars are.

```latex
power(t) = 1.15^{t-1} \qquad orePerBar(t) = 2^{t-1} \times 1.25^{t-2}\ (t \ge 2) \qquad coalPerBar(t) = \lceil t/2 \rceil \times 2^{t-1}
```

| Rung | Metal | Unlocks at level | Power | Ore per bar | Fuel per bar | Smelting time per bar |
|---|---|---|---|---|---|---|
| 1 | Bronze | 1 | 1.00 | 1 | 1 | 12 s |
| 2 | Iron | 10 | 1.15 | 2 | 2 | 29 s |
| 3 | Steel | 20 | 1.32 | 5 | 8 | 1.2 min |
| 4 | Titanium | 30 | 1.52 | 12 | 16 | 2.8 min |
| 5 | Cobalt | 40 | 1.75 | 30 | 48 | 6.6 min |
| 6 | Mithril | 50 | 2.01 | 75 | 96 | 16 min |
| 7 | Adamantine | 60 | 2.31 | 200 | 256 | 38 min |
| 9 | Orichalcum | 80 | 3.06 | 1,200 | 1,280 | 3.7 h |

Rungs 8 and 10 (levels 70 and 90) have no new metal; treat them as rows that reuse Adamantine and Orichalcum so code can index every rung. Smithing keeps using the previous metal there, while Fishing, Farming and the other skills still step up, and levels 90 to 100 are mastery. Smelting accumulates fractional bars; parts and gear need whole bars, so a remainder carries over. Smelting works in small slices, so a bar can need more ore than the pool cap (1,200 ore against a cap of about 516 for Orichalcum) and still be possible. The same ratio applies to every refining step: logs to planks, fish to fillets, herbs to extract.

**Making top tiers hard.** Beyond the cost curve, every piece of gear and every tool upgrade adds these:

- Fuel per bar is `ceil(rung / 2)` × 2^(rung − 1), so 1 at Bronze, 8 at Steel and 1,280 at Orichalcum.
- **Fuel by era.** Bronze and Iron burn charcoal, made from logs at the Furnace's kiln (5 logs make 5 charcoal per action). Coal is the Steel age's new resource, mined from Mining 20 in area 3, and every bar from Steel on burns coal; charcoal no longer works there. There is no coke. Once you've mined coal, a Furnace toggle (added 2026-11-30) burns coal in place of charcoal, one for one, in the Bronze and Iron age recipes (bars, silver, bricks), so there's one fuel to keep stocked; hirelings on those make jobs then mine coal instead of burning logs. A coal costs about the same work as a charcoal, so it's a convenience, not a bonus.
- **Steel has no ore of its own.** A Steel bar is iron ore and coal (5 iron ore and 8 coal, as in the table), so iron ore stays in demand through the Steel age, the way copper and tin share one Bronze ore.
- Each piece also costs 25% of the previous tier's bars for the same piece (not every lower tier), which keeps old metals in demand.
- From Cobalt up, one gem in the sword and one in the platebody (Sapphire, Ruby, then Diamond at the top; every piece took one until 2026-12-14), with a pity counter.
- An **age project** unlocks each tier (below). It used to be forging the previous tier's full gear set.

**Age projects (2026-11-29).** Each age opens with a big town project built from the current metal's bars and part, planks, bricks and crowns. Where the next age is somewhere new, the project is the way there. A gear set no longer opens anything: you forge gear to fight (it goes on by itself, see Combat) and to display in the Trophy Hall.

| Opens | Project | Cost | Needs |
|---|---|---|---|
| Iron | The Smithy | 30 bronze bars, 40 rivets, 60 planks, 40 bricks, 100 stone | Smithing 8 |
| Steel | The Blast Furnace | 400 crowns, 40 iron bars, 80 nails, 60 planks, 60 bricks | Smithing 18, Construction 10 |
| Titanium | The River Bridge | 2,000 crowns, 40 steel bars, 60 hinges, 80 hardwood planks, 600 stone (in one go) | Smithing 28, Construction 15, the crossing found |
| Cobalt | The Island Ferry | 3,000 crowns, 25 titanium bars, 60 gears, 100 hardwood planks, 40 firebricks, 150 titanium ore, 500 hardwood logs (in one go; bars were 40 with no ore until 2026-12-06) | Smithing 38, Construction 20, the island found, the Saltreach outpost |
| Mithril | Stabilise the High Pass | 8,000 crowns, 40 cobalt bars, 60 bearings, 120 hardwood planks, 60 firebricks | Smithing 45, Construction 30, the Bluewater outpost |
| Adamantine | The Ash Road | 15,000 crowns, 60 mithril bars, 90 mithril springs, 120 yew planks, 80 firebricks | Smithing 55, Construction 45, the Mistmere outpost |
| (a step of the Adamantine age) | The Gorge Bridge, to Hollowcrown | 18,000 crowns, 30 adamantine bars, 60 adamantine plates, 160 yew planks, 100 firebricks | Smithing 65, Construction 55, the Ashen Steps outpost, the Mithril age |
| Orichalcum | Clear the Old Way, to Emberfall | 30,000 crowns, 30 adamantine bars, 80 plates, 120 ironwood planks, 120 firebricks | Smithing 70, Construction 65, the Hollowcrown outpost |
| The Last Seam | Relight the Old Forge | 45,000 crowns, 8 orichalcum bars, 40 sigils, 20 guardian cores, 200 ironwood planks, 200 firebricks | Smithing 80, Construction 75, the Emberfall outpost |
| (the ending) | The Masterwork | See The Last Seam | Eight discs filled over several runs, then the heart |

- **Outposts first (2026-11-29).** Outside the valley, an age's project appears only once that area's outpost is built, and the quest has a step for it just before the project: the Saltreach outpost before the Island Ferry, the Bluewater outpost before the High Pass, the Mistmere outpost before the Ash Road. To fit inside their ages, the Saltreach outpost now needs Construction 20 and costs 1,500 crowns, and the Bluewater outpost needs Construction 30, costs 3,500 crowns and uses 120 hardwood planks instead of teak (teak needs Woodcutting 45). **Sim check (200 hours, 9 runs):** the Ferry now lands at hour 95 to 141 (86 to 104 before), and the High Pass no longer arrives inside 200 hours (it used to, in three of nine runs, at about hour 200).
- Each age's quest ends with its project. The project shows on the Town tab once its quest is current, and can be built once the quest's other steps are done. Building it finishes the quest (its crowns and story) and opens the next age.
- Everything that checks an age (recipes, tools, hireling slots, the Bunkhouse extension, retiring) checks the project. Saves call it a "trial" still, and older notes in this doc use "trial" for opening an age.
- Old saves keep every age they've opened. If one opened an age the old way without building its project, the project can still be built, without the quest checks.
- **The Mithril age (built 2026-11-29).** The High Pass opens Mistmere and Mithril. Its quest, *Over the Pass*: explore Mistmere for mithril, mine 300 mithril ore, forge a Mithril pickaxe, build the Mistmere outpost, then build the Ash Road, the way up to the Ashen Steps. Finishing it gives the achievement *Over the Pass* (one of hireling slot 5's gates; the slot also needs the Bunkhouse yew wing). Not yet sim-checked: the plan's target is the Mithril quest around hour 300 to 350.
- **The Adamantine age (built 2026-11-29).** The Ash Road opens the Ashen Steps (area 7) and Adamantine. Its quest, *The Ashen Steps*, covers two areas (see Areas): the Ashen Steps, then Hollowcrown over the Gorge Bridge, and ends with Clear the Old Way, which opens the Orichalcum age. The Orichalcum age's quest, *The Old Smiths*, ends with Relighting the Old Forge, which opens the Last Seam and its quest, the ending (see The Last Seam).
- **Sim check (200 hours):** the Iron age opens around hour 9 (3.6 before), the Steel age at 22 to 33 (about 8), the bridge at 48 to 58 (41 to 48), the ferry at 86 to 104 (68 to 99), and the High Pass at about hour 198 to 206 in three of nine runs, later in the rest (the Cobalt set used to land at 149 to 206). The projects cost about twice what the sets did, which is the point. The High Pass uses hardwood rather than teak planks, because teak needs Woodcutting 45, which the scripted player only reaches after hour 200.

Gathering the ore for a 10-bar piece takes about 0.4 hours at Titanium, 3.8 at Mithril and 103 at Orichalcum (one job, no bonuses, 85% efficiency). The sword was that 10-bar piece until 2026-12-14; it's 8 bars now, so about 80% of those.

## Resources and the Storehouse

The Storehouse holds everything you own: one tab per skill, item icons with counts, a search box, and raw items shown as x/y against their cap. Only items you own appear, and the game keeps the number of resource types low, with a metal, log, fish or herb per tier shown as its own named item. The currency is crowns, earned only from commissions (see Town), so gold stays a metal.

- **Raw (about 15 types):** Stone, Clay, Coal, Ore (one per metal), Silver, Gold, three Gems, Logs, Fish, Crops, Herbs, and wild berries (foraged, added 2026-11-29). Stone is mined from level 1. Coal comes at Mining 20 (area 3) as the Steel age's fuel and the main volume sink from then on; before that, fuel is charcoal from logs.
- **Refined:** Bars, Planks, Parts, Bricks, Food, Potions, Jewelry, Gear.
- Copper and tin are one Bronze ore. Parts are variants such as blade, plate, haft, nails and hinges.

| Resource | Level to mine | Used for |
|---|---|---|
| Stone | 1 | Furnace, Anvil, Sawpit, Storehouses, Workbenches |
| Clay | 1 | The first Furnace (raw clay and stone), bricks |
| Coal | 20 | Fuel and carbon from the Steel age on (Bronze and Iron burn charcoal) |
| Iron ore (Deep iron vein) | 20 | The same iron ore from a farther vein, with tier-3 XP; Steel needs 5 per bar |
| Silver | 14 | Silver bars for rings and amulets |
| Sapphire | 26 | Gems, rare drops with a pity counter |
| Gold | 38 | Gold bars for better jewelry, Workshop and Inn levels |
| Ruby | 47 | Gems |
| Diamond | 64 | Rarest gem |

**Clay recipes, fired in the Smithing furnace** (Fire bricks at Smithing 1; fire clay and firebricks at Smithing 30 after the Steel trial)

- Brick: 2 clay + 1 charcoal gives 1 brick.
- Fire clay: 4 clay + 1 titanium ore gives 4 fire clay, so it needs Mining 30.
- Firebrick: 2 fire clay + 1 coal gives 1 firebrick.

**Cut stone (added 2026-12-01), cut at the Mason's yard.** The Mason's yard is a Camp building (60 stone, 30 planks, 4 bronze bars; Construction 12, after the Sawpit). Cutting stone is a Construction recipe at level 12: 4 quarry stone give 1 block, at tier-3 speed with a 24-second base (slow) and triple XP (double until 2026-12-14). Cut stone has no cap, so it is also the way to bank quarry stone. It goes into the area builds from Valley Head on.

Kitchen, Still and Bench use bricks. Training Yard and Bunkhouse use firebricks. High Workshop and Inn levels use firebricks plus gold bars.

## Gathering ladders and tools

Mining and woodcutting each use one pickaxe or axe, upgraded up the metal ladder (Bronze, Iron, Steel, Titanium, Cobalt, Mithril, Adamantine, Orichalcum) and then with tool levels (+1 to +32, four per metal, paid in each metal's parts). Fishing is the only skill with several tool types, kept on a small tool belt. Tool recipes only exist from the tool's minimum metal up, so there is no Bronze Harpoon. Fishing tools have no levels of their own; **Tackle** (below) upgrades them all at once.

**Tool rule (every gathering skill).** A node's tool tier is its own rung (rungs 8 and 10 use the last metal below). A tool one tier below still works at ×4 action time, which is how you mine the ore for your next pickaxe: 8 Iron ore with a Bronze pickaxe takes about 4 minutes. Two or more tiers below can't gather. Worn tools count as tier 1.

**Mining.**

| Resource | Pickaxe needed |
|---|---|
| Clay | Bronze |
| Silver | Iron |
| Sapphire | Steel |
| Gold | Titanium |
| Ruby | Cobalt |
| Diamond | Adamantine |

**Woodcutting.** Five woods, with time per log about × 1.2 per rung (teak is quicker, yew and ironwood slower) and the plank ratio 0.8 per rung after rung 2. Sawing works in whole logs and planks (changed 2026-11-30): each recipe is the closest small whole-number ratio, and a saw of n logs takes about n log-times and gives a little over n logs' XP (Levels and XP: Speeds).

| Wood | Level | Time per log | Sawing recipe | Axe needed | Used for |
|---|---|---|---|---|---|
| Softwood (pine) | 1 | 6.0 s | 1 log → 1 plank | Bronze | Plot, Dock, early camps |
| Hardwood (oak) | 20 | 8.6 s | 5 logs → 4 planks | Steel | Kitchen, Bench, Training Yard, Bunkhouse |
| Exotic (teak) | 45 | 11.2 s | 2 logs → 1 plank | Cobalt | Mid Workshop and Inn levels, carts |
| Yew (Mistmere, added 2026-11-29) | 55 | 17.9 s | 5 logs → 2 planks | Mithril | The Mistmere outpost and its Smokehouse. Yew planks at Construction 45. |
| Mythical (ironwood, Hollowcrown) | 70 | 26.9 s | 4 logs → 1 plank | Adamantine | The Hollowcrown and Emberfall outposts, the Old Way and the Old Forge; planks at Construction 60 |

**Wood uses.** Logs are the Bronze and Iron ages' fuel: the Furnace's kiln burns 5 logs into 5 charcoal per action, and every Bronze bar needs 1 and every Iron bar 2, so Woodcutting climbs alongside Smithing from the first smelt. Logs also go to the Sawpit as planks (Construction), into Furnace and Sawpit builds, and as Cooking fuel (see Cooking).

**Fishing.** Six fish, each with its own tool at its metal tier. Food per fish uses the same 0.8 ratio, so a shark needs about 5 fish for one dish serving.

| Fish | Level | Time per fish | Food per fish | Tool |
|---|---|---|---|---|
| Shrimp | 1 | 4.8 s | 1.00 | Bronze Net |
| Salmon | 20 | 9.5 s | 5 logs → 4 planks | Steel Rod |
| Tuna | 40 | 11.2 s | 2 logs → 1 plank | Cobalt Drift Net |
| Lake char (Mistmere, added 2026-11-29) | 50 | 17.9 s | 5 logs → 2 planks | Mithril Harpoon (2 mithril bars and 20 rope); bites in the Evening |
| Hot-spring crayfish (the Ashen Steps; replaces the Lobster, 2026-11-29) | 60 | 13.4 s | 0.33 | Adamantine Cage Trap (2 adamantine bars, 6 yew planks and 10 rope); bites at Night |
| Shark (Emberfall's old harbour) | 80 | 38.7 s | 0.21 | Orichalcum Harpoon (1 orichalcum bar and 6 rope); bites in the Morning |

**Bite times (2026-11-28).** Each fish bites best at one time of day on the town clock: shrimp by Day, salmon in the Morning, tuna at Night. During its bite time a catch is 1.25× as fast. The log says "The shrimp are biting." when they start, and the row shows "biting now".

**Frenzies**, only during bite time: 1 catch in 60 starts one ("The water boils with shrimp!"), and the next 20 catches are 1.5× faster again, on top of the bite. A frenzy ends early if the bite time ends. Both bonuses were halved from the first draft so the two together stay small: about +6% from the bite and +2 to 3% more from frenzies over a whole day, or roughly +25% while you fish only at bite times. This is Fishing's mechanic, as burning is Cooking's: it rewards timing your fishing around the clock without punishing you for ignoring it.

**Silver lures (Crafting 20).** One silver bar and 2 cord make 5 lures at the Bench (3 actions' XP at tier 3, better Crafting XP an hour than silver jewelry from level 20). A **Silver lures** switch on the Fishing page (on by default, shown once you've had lures; added 2026-12-04) uses them: while it's on and you have a lure, a frenzy starts on 1 catch in 15 during bite time instead of 1 in 60, and lasts 25 catches instead of 20 (changed 2026-12-04; it was 1 in 40, then 1 in 30). A lure is used only when a frenzy starts, never during one. That makes fishing about 25% faster while the fish are biting, or about 4% over a whole day. Hirelings fishing use them too.

**Every side skill has a mechanic of its own:**

| Skill | Mechanic |
|---|---|
| Farming | Real-time growth, and bonemeal |
| Fishing | Bite times, and frenzies during them |
| Cooking | Burning |
| Herblore | Buffs that drain doses |
| Crafting | One ring worn at a time, and gem cutting against rough gems (soft gates) |
| Magic | Diminishing enchantment, and the overflow altar |
| Attack and Defence | Styles, food in the pack, knockouts and bosses |

**Fibers.** Flax (Farming 1) refines into cord 1:1, spun at the Bench as a Crafting action (changed 2026-11-30: it used to be a Farming action at the Plot too). The Dock's 20 cord means the Bench comes before the Dock. Hemp (Farming 35) refines into rope at 0.8:1, as 5 hemp to 4 rope in one action of five times the length. They compete with other crops for plots.

| Tool | Fiber and parts, plus bars |
|---|---|
| Bronze Net | 8 cord |
| Steel Rod | 4 cord and 1 plank handle |
| Cobalt Drift Net | 20 rope |
| Adamantine Cage Trap | 6 planks and 10 rope |
| Orichalcum Harpoon | 6 rope for the lanyard |

## Smithing recipes

The game is played ironman: nothing is traded or sold, and every item comes from your own gathering. Smithing turns ore into bars, bars into one signature part per metal, and parts and bars into tools, vehicles and gear. Recipes use the same bar counts at every tier, and the Tiers table puts the difficulty in the bars: a higher metal needs more ore, coal and smelting time per bar. Hours count ore gathering only (one job, 85% efficiency, no bonuses) unless a column says otherwise.

**Anvil work is faster (2026-12-02).** Forging at the anvil (parts, weapons and armour) takes 20% less time than its listed time, so it gives 25% more Smithing XP an hour than smelting. The first test players' Smithing fell 10 or more levels behind Mining, every age project needs a Smithing level, and the spare ore went to waste. Prices still use the listed time, so commissions pay the same.

**Faster smelting, more forging XP (2026-12-03).** Smelting takes a third less than its listed time (8 s for a 12 s heat), and forging at the anvil gives 20% more XP. Each smelt or forge gave the same XP as one pickaxe swing but took twice as long, and used up ore and fuel besides, so Smithing earned about half of Mining's XP an hour, and an hour of mining made twice the ore an hour of smelting could use. Now smelting and forging parts earn about 0.75 of Mining's XP an hour (forging was written here as 0.95 until 2026-12-14; the code always gave 0.75), and weapons and armour 0.9 since 2026-12-14, and smelting uses ore half again as fast. In the hireling sim (nine runs, averages): Smithing 30 at 36 h (was 43), Smithing 40 at 66 h (was 73), the Titanium trial at 127 h (was 134). Prices still use the listed time.

**What Smithing and Crafting levels give (2026-12-03).** Before, these were the only skills whose levels gave nothing but new recipes. Each Smithing level is now a 0.25% chance that a smelt burns no fuel (its coal or charcoal is given back): 10% at Smithing 40, about 25% at 99. It matters most later, when a bar takes several coal a heat; saving ore would matter less. Each Crafting level is a 0.25% chance that a craft makes twice as much for twice the XP, added to Leather Aprons research's chance. Hirelings get the same chances, from your levels.

**Smelting.** A smelting action (a heat) takes 12 s × 1.2^(rung − 1) and turns a slice of ore and fuel (charcoal for Bronze and Iron, coal from Steel) into a slice of a bar. The slice is 1 over 2^(rung − 1) of a bar, so a whole bar costs the ore, coal and time in the Tiers table. The game shows the whole bar ("30 cobalt ore + 48 coal → 1 cobalt bar · 16 heats") and the heat you're on, never a fraction of a bar (changed 2026-11-30). Ore per bar is rounded to easy numbers, each within 4% of 2.5× a tier from Steel: 12, 30, 75, 200 and 1,200.

| Metal | Smithing level | Actions per bar | Seconds per action |
|---|---|---|---|
| Bronze | 1 | 1 | 12.0 |
| Iron | 10 | 2 | 14.4 |
| Steel | 20 | 4 | 17.3 |
| Titanium | 30 | 8 | 20.7 |
| Cobalt | 40 | 16 | 24.9 |
| Mithril | 50 | 32 | 29.9 |
| Adamantine | 60 | 64 | 35.8 |
| Orichalcum | 80 | 256 | 51.6 |

**Signature parts.** Each metal makes one named part. A Smithing action turns 1 bar into a batch, and the batch gets smaller at each tier (changed 2026-11-30: it was 10 at every tier, which made the Kitchen 2 steel bars). Buildings keep their part counts, so they cost more bars in later ages. Tool and tackle upgrades scale their part counts by the batch size, so their bar and ore cost is unchanged. Parts need whole bars.

| Metal | Part | Bars per batch | Ore per part | Used for |
|---|---|---|---|---|
| Bronze | Rivets | 1 (makes 10) | 0.1 | Furnace and Anvil fittings, Satchel and Backpack straps, first tools |
| Iron | Nails | 1 (makes 8) | 0.25 | Plot, Dock, plank frames |
| Iron | Pipes | 1 (makes 4) | 0.5 | Still |
| Steel | Hinges | 1 (makes 5) | 1 | Kitchen, Bench and Bunkhouse doors, Pack Frames |
| Titanium | Gears | 1 (makes 4) | 3.1 | Handcart, Still and Bench mechanisms, Workshop levels |
| Cobalt | Bearings | 1 (makes 3) | 10 | Ox cart axles, outposts |
| Mithril | Springs | 1 (makes 3) | 26 | Mithril tool upgrades, the Ash Road, the Mistmere outpost and its Smokehouse, the Ashen Steps outpost, the Bunkhouse yew wing, vent covers |
| Adamantine | Plates | 1 (makes 3; 2 before 2026-12-01) | 67 | Adamantine tool upgrades, the Gorge Bridge, the Old Way, the Ashen Steps, Hollowcrown and Emberfall outposts and their buildings, rope walks, the harbour crane |
| Orichalcum | Sigils | 1 (makes 2) | 611 | The Old Forge, the Seam Camp and its Lift, shaft props |

Building costs in parts: Plot 50 nails (7 iron bars), Dock 80 nails (10 bars), Still 20 pipes (5 bars), Kitchen 16 hinges (4 steel bars), Bunkhouse 24 hinges (5 steel bars).

**Vehicles.** Packs come from Crafting, but vehicles are built with Construction and need Smithing parts. Their metal is cheap next to gear; the planks are the long pole. **Vehicles add a little carry and mostly cut travel time**, because shorter trips are what keeps far areas efficient: the Handcart carries 100 and makes trips 15% shorter. Each Handcart you build goes to you first, then to your hirelings in order, which is where most of its value is (a hireling with a cart gathers about 25 to 30% more in areas 3 and 4). The carry figures in the table below are the original draft and should be revisited the same way for later vehicles.

| Vehicle | Construction level | Recipe | Carry | Ore hours |
|---|---|---|---|---|
| Handcart | 30 | 8 gears, 20 nails, 24 hardwood planks | 150 | 0.04 |
| Ox cart (built 2026-11-29) | 40 | 6 bearings, 12 hinges, 20 exotic planks, 10 leather (2026-12-16) | 250 (cut from the draft's 500), trips −25% | 0.09 |
| Wagon | 60 | 10 chain, 4 plates, 24 mythical planks | 1,500 | 0.84 |
| Caravan | 80 | 6 sigils, 6 plates, 4 chain, 40 mythical planks | 4,000 | 7.0 |

**Tools.** A new pickaxe or axe costs 4 bars at every tier, and a fishing tool costs 2. What grows is the ore in each bar. Tool levels are paid in a metal's signature part, `ceil(40 × 1.2^n ÷ 2^(rung − 1) × perBar ÷ 10)` parts for level n + 1, where perBar is the metal's batch size, so their ore cost stays about the same at every tier (growing 1.25× per tier) without long flat stretches at 1 bar.

**Tool levels (changed 2026-12-10).** The pickaxe and the axe each have a level track like Tackle's: four levels per metal, 32 in all, each 3% faster (+96% at +32). Levels 1 to 4 are paid in rivets, 5 to 8 in nails, then hinges, gears, bearings, springs, plates and sigils, with a plank of the metal's wood for every five parts. A level's price never changes. A tool takes the levels of its own metal and those below, so a Bronze pickaxe stops at +4. A newly forged tool keeps its levels. Before this, +n ran to +40 at about 2.75% each on a 1.2× curve, and a new tool started about 5 or 6 lower (carry-over). Old saves get the level at least as fast as their old +, up to what the tool's metal takes.

**Tackle (added 2026-11-30).** One upgrade track for every fishing tool, shown as a single row on the tool belt. Four levels per metal, 32 in all (two per metal, 16 in all, until 2026-12-10): levels 1 to 4 are paid in rivets, 5 to 8 in nails, then hinges, gears, bearings, springs, plates and sigils. Level L costs what a +L pickaxe upgrade in that metal would (`ceil(40 × 1.2^(L−1) ÷ 2^(rung − 1))` parts), plus 6 cord (Bronze to Titanium) or 6 rope (Cobalt on). A level's price never changes, so a new age never makes old levels cost a new metal. You can't buy past the levels of the best metal you can smith (Smithing at that metal's level). Each level makes every fishing tool 3% faster (+96% at 32), the same as a pickaxe or axe level, so the three gathering skills top out alike. A save keeps its tackle level, so its speed is unchanged; each level is now paid in an earlier metal. A tool made later starts with the tackle you already have.

| Metal | Pickaxe or axe, bars | Ore needed | Ore hours | Fishing tool, bars |
|---|---|---|---|---|
| Bronze | 4 | 4 | 0.01 | 2 (Net) |
| Iron | 4 | 8 | 0.02 | none |
| Steel | 4 | 20 | 0.06 | 2 (Rod) |
| Titanium | 4 | 50 | 0.17 | none |
| Cobalt | 4 | 125 | 0.5 | 2 (Drift Net) |
| Mithril | 4 | 312 | 1.5 | none |
| Adamantine | 4 | 781 | 4.6 | 2 (Cage Trap) |
| Orichalcum | 4 | 4,883 | 41 | 2 (Harpoon) |

**Gear.** Each metal makes four pieces with the same bar counts at every tier: sword 8, platebody 8, shield 5 and helm 3, so a set is 24 bars (changed 2026-12-14: it was 10, 8, 4 and 2, but once armour for the area came in, a weapon one metal behind cost about 15% damage while armour one metal behind tripled how often you're hit, so the sword cost most and mattered least; the set total and every sim number stay the same). Each piece also takes 25% of the previous tier's bars for the same piece, so a sword takes 2 of the previous metal's bars. From Steel up each platebody also takes 2 leather for straps and padding (2026-12-16; not before, since iron armour is what you wear to hunt boars). From Cobalt up the sword and the platebody each take one cut gem (2026-12-14; every piece took one before, so a 2-bar helm cost as many diamonds as a sword): Sapphire at Cobalt, Ruby at Mithril (changed 2026-11-29; rubies come from Mining 47 and are cut at Crafting 50), Diamond at Adamantine and Orichalcum (diamonds from Mining 64 on the Ashen Steps, cut at Crafting 60), so a set takes 2 gems. Smithing levels 70 and 90 have no new metal, so they train on the previous metal's gear. Forging gear takes one Smithing action per bar (a sword is 8 actions) and gives one action's XP per bar, so gear trains Smithing at the usual pace and is where surplus bars go. A full set opens nothing: ages open with age projects (Tiers, Age projects; until 2026-11-29 owning one of each piece opened the next metal).

| Metal | Set bars | Ore, set | Ore hours, set | All-in hours, set |
|---|---|---|---|---|
| Bronze | 24 | 24 | under 0.1 | 0.2 |
| Iron | 24 | 48 | 0.1 | 0.4 |
| Steel | 24 | 120 | 0.3 | 1.3 |
| Titanium | 24 | 300 | 1.0 | 3.1 |
| Cobalt | 24 | 750 | 3.0 | 8.4 |
| Mithril | 24 | 1,875 | 9.1 | 21 |
| Adamantine | 24 | 4,688 | 27 | 58 |
| Orichalcum | 24 | 29,297 | 247 | 411 |

All-in hours add coal and smelting time, and every number above assumes no bonuses. This table applies the bonuses a player is likely to have when they make each set: Mining level, the tool's +n upgrades, the Workbench camp part, the Smithing camp's input saving, potions, and hirelings. The ascension column adds +10% each after 5 ascensions.

| Metal | No bonuses | Bonuses, solo | With hirelings | After 5 ascensions |
|---|---|---|---|---|
| Mithril | 21 h | 14 h | 8 h | 5 h |
| Adamantine | 58 h | 30 h | 15 h | 10 h |
| Orichalcum | 411 h | 174 h | 74 h | 49 h |

Hireling rates of 25/28/30% correspond to roughly Leadership 30 to 50 plus Mentors 8 to 20. Assumed bonuses: Mithril at Mining 55, tool +10, Workbench 10, tier III potions and 3 hirelings at 25%; Adamantine at Mining 65, tool +15, Workbench 15, tier IV potions and 4 hirelings at 28%; Orichalcum at Mining 85, tool +20, Workbench 20, tier V potions and 5 hirelings at 30%. Hirelings get no level bonus, and I assume a perfect split of work between you and them. Bonus hirelings (Veterans, the Guild Specialist and the Master's Apprentice) arrive later and are not included.

## Crafting recipes

Crafting makes packs, cut gems and jewelry at the Bench. Its actions take 15 s × 1.2^(rung − 1).

**The Bench comes in the Iron age** (4 iron bars, 30 planks, Construction 5), moved from Steel because the simulation showed packs arriving too late to pay back before Titanium. Crafting trains on silver jewelry from level 1 (1 silver bar each, at 4 actions' XP), so it isn't limited by how fast flax grows; cord is spun at the Bench. Silver (Mining 14, 2 ore + 1 charcoal a bar) and Gold (Mining 38, on the Saltreach, 2 ore + 2 coal a bar) are smelted at the Furnace. Sapphires drop on 1 in 400 actions at tier-3+ mining nodes from Mining 26, guaranteed by the 800th (pity counter; changed 2026-11-30 from 1 in 40, which gave about 10 an hour against about 21 needed before the Cobalt age), and are cut at Crafting 30. Four rings exist: the Hauler's (Crafting 14), the Wayfarer's (32, with a cut sapphire), the Prospector's (38) and the Warrior's (52, with a cut ruby).

**Packs.**

| Pack | Crafting level | Recipe | Carry |
|---|---|---|---|
| Satchel | 1 | 12 cord | 20 |
| Backpack | 10 | 24 cord, 20 rivets | 40 |
| Pack Frame | 20 | 30 cord, 8 hardwood planks, 12 hinges | 80 |

**Gem cutting.** One mined gem becomes one cut gem. Cut gems are what gear and jewelry use, so they compete for the same rare drops.

| Gem | Mined at | Cut at Crafting | Seconds per cut |
|---|---|---|---|
| Sapphire | Mining 26 | 30 | 25.9 |
| Emerald (added 2026-12-03) | Mining 36, tier-4 spots | 40 | 31.1 |
| Ruby | Mining 47 | 50 | 37.3 |
| Diamond | Mining 64 | 70 | 53.7 |

**Jewelry.** One ring per stone, and each stone has its own benefit. You can only benefit from one ring at a time, but you can swap freely among every ring you have crafted. Plain silver and gold are stones here too, so jewelry is useful before the first gem is cut. Each gem is used up once, when the ring is made.

| Stone | Ring | Crafting level | Recipe | Benefit | Effect |
|---|---|---|---|---|---|
| Silver | Hauler's Ring | 14 | 2 silver bars | Hauling | +2% carry |
| Sapphire | Wayfarer's Ring | 32 | 2 silver bars, 1 sapphire | Travel | −2% trip time |
| Emerald | Prospector's Ring | 38 | 3 gold bars, 1 emerald (the emerald added 2026-12-03) | Gathering | +2% gather yield |
| Ruby | Warrior's Ring | 52 | 3 gold bars, 1 ruby | Combat | +4% melee damage |
| Diamond | Scholar's Ring | 72 | 4 gold bars, 1 diamond (built 2026-12-03) | Learning | +1% XP in every skill |

**Upgrades.** Every ring takes +n upgrades up to +20. Each costs the ring's metal (silver for the Hauler's and Wayfarer's rings, gold for the rest) at `ceil(4 × 1.25^n)` bars, the ring's own cut gem at every even level to +10 and then every level (15 to +20: sapphires for the Hauler's and Wayfarer's, emeralds for the Prospector's, rubies for the Warrior's, diamonds for the Scholar's), and a material that fits what the ring does at `ceil(base × 1.2^n)`: leather for the Hauler's (base 2), cord then rope from +11 for the Wayfarer's (3), coal for the Prospector's (10), wolf fangs then goblin ears from +11 for the Warrior's (2), cut stone for the Scholar's (4). Each upgrade adds 15% of the ring's base effect, so +10 is 2.5× and +20 is 4× (changed 2026-12-03 from 5% a level at `ceil(2 × 1.2^n)` bars alone: +10 took the Hauler's Ring from 2% to only 3%, and silver bars alone were cheap). To +20 a ring takes 1,381 bars, 15 gems and, for the Hauler's, 381 leather, so +20 is a big expense; gems, at 1 in 400 mining actions, are the slow part. All bonuses on a ring add up in multiples of its base effect, where n is the upgrade level and E is the ring's enchantment (see Magic and enchanting):

```latex
effect = base \times \left(1 + 0.15n + 0.0025 \times (magicLevel - 1) + 0.5 \times (1 - 0.99^{E})\right)
```

The most a ring can reach is about 4.75× its base, so the Hauler's Ring tops out near +9.5% carry and the Warrior's Ring near +19% melee damage. The base effects are placeholders and deliberately small next to Strength and Agility. The rings are sidegrades, so swapping is a real choice: Hauler's or Wayfarer's while hauling, Prospector's while gathering, Scholar's while training. Each ring keeps its own upgrades and enchantment when you swap. Crafting level 70 has no new metal, so the Diamond ring fills the first gap.

## Workshop (built)

The Workshop (a town project since 2026-12-02, was a Camp building: 40 hardwood planks, 20 hinges, 40 bricks, Construction 15) holds the three hireling tracks, shown on the Crew tab, 20 levels each. **Reworked 2026-12-01:** each track is paid in its own materials. **Reworked again 2026-12-06:** 20 levels of +1% at the house price ratio (1.15), not 40 of +0.5% at 1.2. The old top levels were thousands of hours away, and a +0.5% step wasn't worth a click: by 166 hours the most active player had bought 5 Tool Racks and nothing else. Old saves keep half their levels, rounded up.

| Track | Each level | At level 20 | Paid in |
|---|---|---|---|
| Tool Racks | +1% hireling speed | +20% | Half planks (softwood, hardwood from level 10), half parts (rivets, nails, hinges, gears; a new one every 4 levels) |
| Harnesses | +1% hireling carry | +20% | Flax cord, then hemp rope from level 10, and a little leather (2026-12-16: 3, growing 6% a level, in place of 15% of the cord and rope) |
| Mentors | +1 point of hireling rate | +20 points | Nine tenths bricks (firebricks from level 10), one tenth jewelry (silver, gold from level 10) |

Level n costs `120 × 1.15^n` item-equivalents (it was `120 × 1.2^n` over 40 levels, and before that `400 × 1.15^n`), plus a raw item growing at the same rate (2026-12-06): 20 × 1.15^n hardwood logs for Tool Racks, flax for Harnesses and clay for Mentors. That raw item has to fit in the Storehouse, so the tracks go to 40 levels again (+40%), walled by storage rather than a cap. Within a track, older materials keep a share, weighted 0.75^(T−t). Level 1 costs 120, level 10 about 420 and level 20 about 1,700. At base work speed a whole track is about 120 to 210 hours (it was 9,000 to 16,000).

## Upgrade costs (added 2026-12-06)

An upgrade you can buy again and again costs more each time. The house price ratio is **1.15** a level (`PRICE_RATIO` in data.ts), the rate most Kittens Game buildings use. Effects stay flat: each level gives the same as the last. A track should have either a reachable cap (RuneScape) or a cost curve that walls it off (Kittens), not both, so no cap sits far behind a curve nobody will climb.

Review of 2026-12-06, in hours of base work (the game's own item values, a crown counted as 10 seconds):

| Track | Each level | Growth | Whole track | Notes |
|---|---|---|---|---|
| Workshop (×3) | +1% | 1.15 | about 120 to 210 h | Changed, see Workshop |
| Building levels | +1.5% at one building | 1.10 a grade, ×1.09 past level 13 | level 30 about 74 h, level 40 about 600 h | A soft wall on purpose. Sigils left the ladder (they were about 1,400 of the old 1,756 h) |
| Storehouse | +9% space | about 1.12 | level 30 about 30 h | Sigils left the ladder (they made level 35 cost 6× level 34) |
| Tool levels | 3% power | 1.2 (four a metal, 32 in all) | capped by the tool's metal | Kept by the next tier's tool |
| Rings +n | 15% of the ring's base | 1.25 | +20 about 24 to 42 h | |
| Inn | slots, away time | 1.3 (crowns) | level 20 about 470 h | |
| Strongroom | storage kept through retirement | 1.4 | | Changed: costs grow as fast as its space, so every slot costs the same (it was 2× crowns, which put level 10 at 5 million) |

Two things help with every track:
- **A full store says so.** When a raw store is full and you can pay for its next Storehouse level, the Work screen says so, on every run (nudges.ts storehouseNudge). Players had lost thousands of items to full stores with cheap levels unbought.
- **Family know-how** (a Legacy heirloom, 12, 24 and 40 points): each level of a repeat upgrade costs 0.75% less per heirloom level than it would have, compounding. At heirloom level 1 a track's 20th level costs about 14% less and its 40th about 26% less; at level 3, about 37% and 60% less. It covers Workshop, building, Storehouse, storage building, Treasury, Works, monument, tool, Tackle, ring, Inn and Strongroom levels. This is the Kittens reset hook: resets lower the price ratio.

## Areas and exploration (built 2026-11-28)

**Area names.** The valley runs outward from the village:

| Rung | Area | What's there |
|---|---|---|
| 1 | Kettle Hollow | The quarry, clay bank, copper and tin, pine stand, shrimp shallows, quarry rats |
| 2 | Greyback Hills | Iron and silver, hill boars |
| 3 | Valley Head | The Cinder Pits coal seam, the deep iron vein, the oak grove, the salmon run, pit wolves |
| 4 | The Saltreach | The river mouth, across the River Bridge and out of the valley: titanium and gold veins in the sea cliffs, dune goblins |
| 5 | Bluewater Isle | By the Ferry: the black-rock cobalt seam, the teak forest, the tuna grounds, reef lurkers |
| 6 | Mistmere | Over the High Pass from Valley Head (added 2026-11-29): the mithril lode, the yew wood, lake char, wild cloudberries when foraging, fell bears (boss Old Greyfoot, drop fell bear pelts). Fog sometimes lies on the lake (a town event, only once the pass is open). |

| 7 | The Ashen Steps | Up the Ash Road from Mistmere (added 2026-11-29): black terraces of old ash, warm underfoot, with steam vents, hot springs and obsidian. The adamantine seam, the **cinder seam** (Mining 60, added 2026-11-29: the same coal as the Cinder Pits, 3 a swing at tier-7 XP (a little under half of it since 2026-12-16), because late-game coal at the tier-3 pits paid a tenth of the age's Mining XP), diamonds (Mining 64, 1 in 400 actions there, cut at Crafting 60), hot-spring crayfish, wild starfennel when foraging, magma elementals (drop magma crystals) and their boss, the Ash Wyrm, a different creature. No new wood. Salamanders are a secret, seen only while foraging there at Night (1 stretch in 150, then 1 in 30); after that, dishes burn 2 points less. Ashfall is a town event once the Ash Road is built: mining on the Steps 10% faster, trips there 10% longer. |

**Magma crystals** work like bonemeal for the furnace: with the toggle on, a smelt that starts with the furnace cold sets one in the fire, and the next 16 smelting actions are 1.5× as fast. **The Ashen Steps outpost** costs 12,000 crowns, 80 yew planks, 60 plates, 60 springs and 100 firebricks at Construction 55, with a crew at 40 crowns a day (halved 2026-12-01 with the other high-country crews); its building, the Bathhouse, pays 20 crowns a day a level toward the crew, and each level gives back a third of your health after every fighting trip, anywhere. **The Ashen Steps diary:** 500 adamantine ore, 100 crayfish, the Ash Wyrm, and seeing salamanders; its boon makes every smelt 2% faster.

| 8 | Hollowcrown | Over the Gorge Bridge from the Ashen Steps (added 2026-11-29): old forest so tall the light barely reaches the ground. The ironwood stand (Woodcutting 70; an Adamantine axe is its axe, since level 70 has no metal), moss trolls (drop troll fat) and their boss Old Mossback. |
| 10 | The Last Seam | Behind the relit Old Forge (added 2026-11-30): seam ore, seam crawlers (drop heartstones) and the Heart of the Mountain. See The Last Seam. |
| 9 | Emberfall | Down the Old Way from Hollowcrown (added 2026-11-29): the ruined harbour city of the old smiths, under a smoking volcano on a dark sea. Orichalcum scrap in the ruined forge halls (Mining 80), sharks in the old harbour (Fishing 80, Orichalcum Harpoon: 1 bar and 6 rope), wild dragonroot when foraging, and ruin guardians (drop guardian cores) with their boss, the Last Warden. |

**Orichalcum is salvaged, not mined from a seam (2026-11-29).** The old smiths of Emberfall worked it; what's left lies in their ruins, half-melted and full of slag. That's why a bar takes 1,200 scrap, 1,280 coal and 3.7 hours of smelting (the Tiers table): you're winning back old metal, not refining ore.

**The Adamantine age has two areas** (level 70 has no metal). Its quest, *The Ashen Steps*: explore the Steps, mine 300 adamantine ore, forge an Adamantine pickaxe, build the Ashen Steps outpost, build the Gorge Bridge (now a step, not the age's project), chop 200 ironwood logs in Hollowcrown, build the Hollowcrown outpost, then **Clear the Old Way** (30,000 crowns, 30 adamantine bars, 80 plates, 120 ironwood planks, 120 firebricks; Smithing 70, Construction 65), which opens the Orichalcum age.

**The Orichalcum age.** Its quest, *The Old Smiths*: explore Emberfall for orichalcum, dig 500 scrap, forge an Orichalcum pickaxe, build the Emberfall outpost, then **Relight the Old Forge** (45,000 crowns, 8 orichalcum bars, 40 sigils, 20 guardian cores, 200 ironwood planks, 200 firebricks; Smithing 80, Construction 75). Sigils are Orichalcum's part. Gear takes a cut diamond a piece. Relighting the forge opens the Last Seam.

**The halls of Emberfall (2026-12-19).** Six ruined halls round the old forge, found one a stretch by exploring Emberfall, after anything else there your skills let you find, and restored in any order. They are optional. The Orichalcum age is mostly a wait for bars, and Crafting, Cooking, Farming and Magic have nothing to do in it, so each hall asks for a different skill. Each needs Construction 65 (the slag yard 80), 8,000 crowns, the goods below and an hour of your own work, and has **two orichalcum bars** under the rubble. The bonus lasts until you retire.

| Hall | Asks for | Once restored |
|---|---|---|
| The cook hall | Cooking 60, 20 Crayfish Boils, 20 Cloudberry Crayfish Tarts | Hirelings gathering at Emberfall work 5% faster |
| The herb court | Farming 65, 60 starfennel, 40 cut stone | Crops grow 5% faster |
| The net loft | Crafting 50, 40 rope, 30 leather | Sharks bite in the evening as well as the morning |
| The rune room | Magic 40, 6 cut rubies, 10 cut emeralds | One more spell on at a time |
| The guard room | 40 ruin guardians beaten, 40 ironwood planks, 20 plates | Ruin guardians drop cores twice as often |
| The slag yard | Construction 80, 150 firebricks, 60 plates | A bar from orichalcum scrap takes 10% less scrap |

Restoring all six in one run earns *Keeper of the Halls* (3,000 Leadership XP). Their descriptions together say the old smiths were making something to be heard, which points at the secret ending.

Measured over 20 simulated whole games: players who go for the halls take 719 hours over the age, against 671 for those who leave them (+60 ±17 hours, game against game). On a third run, after two retirements, the cost is +21 ±14 hours for regular players and +74 ±16 for casual ones, in an age of about 375 hours. So the halls cost a little time on the run you do them, in exchange for the skills, the achievement and something to do. One bar a hall cost 88 hours.

**Hollowcrown and Emberfall extras.** Troll fat works like magma crystals for the kitchen: with the toggle on, one keeps the next 10 cooks from burning. Ironwood planks are sawn at Construction 60 (0.26 a log). Dragonroot brews at Herblore 70. The Hollowcrown outpost (15,000 crowns, Construction 62, a crew at 55 crowns a day) has the Woodsmen's Lodge, which gives 0.6% more planks a level; the Emberfall outpost (24,000 crowns, Construction 72, a crew at 75 crowns a day) has the Coal Wharf, which cuts the fuel smelting burns by 1% a level. Diaries: Hollowcrown (400 ironwood, 100 ironwood planks, Old Mossback, chop ironwood in a warm rain; boon: planks 2% bigger) and Emberfall (1,000 scrap, 100 sharks, the Last Warden, dig during an ashfall; boon: Smithing XP 3% higher).

**Tools past rung 7.** A tool's power uses its metal's rung (Orichalcum is tier 8 but rung 9: power 3.06), and a node needs the newest metal at or below its rung for full speed, so an Adamantine axe chops rung-8 ironwood at full speed.

## The Last Seam (built 2026-11-30)

The last age, past Orichalcum (full plan: docs/PLAN_LAST_SEAM.md). Relighting the Old Forge opens **area 10, the Last Seam**: a sealed shaft behind the forge at Emberfall, where the old smiths dug their orichalcum. Rung 10 has no new metal.

- **Seam ore (Mining 90):** orichalcum as ore, the only rung-10 node. It smelts into ordinary orichalcum bars at Smithing 85: **200 ore and 400 coal a bar in 64 heats** (about 1.1 hours) instead of 1,200 scrap and 1,280 coal in 256 heats (3.7 hours). That's the age's payoff: its builds need dozens of bars.
- **Seam crawlers** (level 95, drop **heartstones**) and their boss, **the Heart of the Mountain**.
- **Seam Camp outpost:** 45,000 crowns, 8 orichalcum bars, 20 sigils, 200 ironwood planks and 200 firebricks at Construction 85, with a crew at 100 crowns a day. Its building, **the Lift**, makes seam ore 1% quicker to mine a level (it sent seam ore up each Morning until 2026-12-19).
- **The Last Seam diary:** 1,000 seam ore, 10 heartstones, the Heart of the Mountain, and mining the seam during an ashfall. Boon: 3% faster learning in every skill.
- **The quest, *The Last Seam*:** explore the shaft, mine 500 seam ore, build the Seam Camp, beat the Heart of the Mountain, then **finish the Masterwork**.
- **The Masterwork (the ending, rebuilt 2026-12-15; `src/core/star.ts`):** no longer a project you buy. The old smiths' unfinished star is found behind the relit forge when *The Old Smiths* is finished, too heavy to carry. The town brings it home at the next retirement, and everything put into it stays through every later one.
  - **Eight discs, one a metal,** each in ten layers. Working materials in is your own job, one lot at a time; nothing speeds it up, hirelings can't do it, and it carries on while you're away. It pays 75% of the usual Smithing, Construction or Crafting XP. A disc's last layer also waits on a deed:

| Disc | Goes in | Deed before the last layer |
|---|---|---|
| Bronze | 10,000 bars, 10,000 rivets, 4,000 softwood planks | Catch 2,000 shrimp in frenzies |
| Iron | 6,000 bars, 6,000 nails, 3,000 bricks | Beat Ironbristle 50 times |
| Steel | 3,500 bars, 3,000 hinges, 3,000 hardwood planks | Fill 500 orders from the Board |
| Titanium | 2,400 bars, 1,500 gears, 100 cut sapphires | Win a fight on the Saltreach in 5 storms |
| Cobalt | 1,200 bars, 800 bearings, 1,500 teak planks | Catch 5,000 tuna |
| Mithril | 750 bars, 500 springs, 1,000 yew planks | Catch char in 3 fogs on Mistmere |
| Adamantine | 400 bars, 400 plates, 50 cut diamonds | Beat the Ash Wyrm 25 times |
| Orichalcum | 300 bars, 250 sigils, 1,500 ironwood planks | Beat the Last Warden 50 times |

  - Deeds count only once the star is home. A finished disc makes smelting and forging its metal 5% faster, in every run.
  - **The heart** takes 100 heartstones and 500,000 crowns, once all eight discs are done, all eight sets are in the Trophy Hall, the Last Seam diary is finished and Crafting is 90. Setting it gives the *Stonewright* achievement, the closing banner and 30 Legacy, once ever. The game keeps running afterwards.
- **The late metals are slower (2026-12-15; `WALL` in `star.ts`).** Mining, smelting and forging take this many times as long, easing in a straight line to normal as you earn Legacy (earned in all, not held): Mithril 3 until 60, Adamantine 5 until 120, Orichalcum 7 until 200, seam ore 10 until 300. Coal and gems aren't slowed. Hirelings and the Works are slowed too. The Mining and Smithing pages say so in a line.
- **...but they still teach more (2026-12-16; `wallXp` in `star.ts`).** Slower work also cut the XP an hour, so on a first run smelting Cobalt taught 1.7 times what smelting Adamantine did, and Cobalt ore 1.7 times Adamantine ore. A slowed metal now gives enough XP an action to pay at least 5% more an hour than the metal before it. With no Legacy that is about 1.8 times the XP for Mithril and Adamantine (Orichalcum and seam ore already paid more). It falls away as the slowness does, to nothing at full speed. The time each action takes hasn't changed. The cinder seam's XP was halved too (0.45 of plain, was 0.9): it gave over 4 times what Adamantine ore did on a first run. Simulated, 12 Regular and 36 Casual first runs: Smithing is 5 to 6 levels higher at 720 to 960 hours, and no age ends measurably sooner or later (The Ashen Steps -1.7% ±3.9 and -1.8% ±3.9). Retiring twice on the way, the third run ends about 2 to 3% sooner.
- Woodcutting, Fishing and Farming have no rung-10 resource: their top items carry them from 90 to 99.
- **Balance (estimate on paper, 2026-11-30):** the draft asked for 60 orichalcum bars and 80 sigils for the Seam Camp and 50 bars for the Masterwork, with seam bars at 256 heats. That's about 400 hours of furnace time on paper, against about 100 for the whole Old Forge. Cut to 8 bars and 20 sigils (about half the Old Forge) and 20 bars, with seam bars four times faster. The Masterwork's length now comes mostly from its levels: on paper, Smithing 80 to 99 is about 31 hours of smithing, Construction 85 to 95 about 27, and Crafting 80 to 90 about 24 (the doc's bonuses and hirelings cut paper time to roughly a fifth). Not yet checked by a full simulated run.

**Three bands (2026-11-29).** Areas 1 to 3 are **the valley**: home, on foot, short trips. Areas 4 and 5 are **the way out**, downriver to the sea: across the River Bridge to the Saltreach, then the Ferry to Bluewater Isle. Areas 6 and on are **the high country**, back up past Valley Head into the mountains, starting with Mistmere. The Cinder Pits became Valley Head (its coal seam keeps the name) and the Far Bank became the Saltreach, the river mouth, so an island past the reef makes sense.

**Exploration.** At the start you know only the quarry, the clay bank and the pine stand in Kettle Hollow. Copper and tin are the first find (the First Forge quest's first step), and they always turn up on your first stretch. Explore is a job, opened from Agility in the skills list (or a gathering tab's "Something more…" row). Each stretch takes 1 minute in Kettle Hollow, 1.5 in Greyback Hills and 2 at Valley Head. Outside the valley it's 5 minutes on the Saltreach and 1.8× longer each area after (9 minutes on the Isle, 16 at Mistmere). A stretch runs in parts of about a minute, like a bar's heats (added 2026-12-04): the job bar fills once a part and shows "part 3 of 9", and the find is rolled when the last part is done. The total time and odds are the same; it's so a 9-minute stretch shows progress. You walk out to the area first and home again when you switch jobs or stop, the same walk as a fight there (half the round trip each way, shorter with an outpost, the Handcart, the Wayfarer's Ring and roads); stretches run back to back with no walking between them (added 2026-12-04). Finding the last thing in an area, or running out of expedition food, walks you home too. Each stretch finds the next thing in that area 1 time in 4, and the 6th stretch always does. It gives 10 trips' worth of Agility XP, so exploring is how Agility is mainly trained.
- **Discoveries come in order:** each area's spots, its hunting ground, and two crossings. Valley Head's last find is "a place to cross the river" (moved 2026-12-04 from the Saltreach's first), which makes the River Bridge project appear; building it opens the Saltreach. The Saltreach's last find is "an island on the horizon", which makes the Ferry appear, and the Ferry opens Bluewater Isle.
- **You only find what you could use (added 2026-11-28):** a spot once you have its level and building (the shrimp shallows after the Dock, iron at Mining 15), hunting grounds once you can fight there (the Yard from Valley Head on), the crossing after the Steel trial and the island after Titanium. A further area in the valley opens once you've found something of your own in the one before; from the Saltreach on, each area opens with its project (the bridge, the ferry, the high pass and on). "Something more…" rows with an Explore button show only when there's something you could find; otherwise the row just says the level it needs.
- **Finding a spot doesn't unlock it.** Level, tool and project requirements still apply ("Coal seam · Needs Mining 20"), so exploring ahead lets you plan.
- **The Ferry:** 2,500 crowns, 80 hardwood planks, 40 hinges, 30 titanium gears and 100 stone, at Construction 20. It uses no cobalt or teak, since those are on the island.
- **Locked things show a hint, never their name (2026-12-04).** A recipe, dish or hunting ground you can't use yet takes one of these rows instead: *More to learn · Next unlock at Smithing 50* (a level); *More to learn · Next unlock needs the island ferry* (an age project, named only once Town shows it; before that, *Keep exploring and building to unlock more*); or *More to learn · Explore Valley Head more* with an Explore button (an ore, log, coal, fish or spot you haven't found; an area you can't reach yet isn't named, and the row says *Keep exploring and building to unlock more*). **Standardised 2026-12-05:** every list uses this one row and these three forms: recipes, dishes, gathering spots, hunting grounds, gear, tools, packs, fishing tools, rings, research and the next building. It never names the thing or what's missing (it used to say "Find coal", "Something deeper in the hills" or the next ring's name). Found-but-locked spots still show by name, since you've found them. The same rules hide them from your crew's jobs. Found from play: a player tried to smelt steel before finding coal, and Smelt Cobalt bar showed before the ferry.
- **Foraging (added 2026-11-29):** once an area has nothing new you could find, Explore there becomes Forage, and the job keeps going instead of stopping. Each stretch gives a fifth of a discovery stretch's Agility (2 actions' worth instead of 10, so it doesn't replace trips). In Kettle Hollow, 1 stretch in 2 turns up 2 to 4 wild berries, about 90 an hour, and 4% more per Agility level past 1, topping out at Agility 25 (about 125 an hour at Agility 10 and 180 from Agility 25 on, added 2026-11-29). Past that, cooking is the food source. In every area, 1 stretch in 3 turns up 1 to 3 of an item from a spot you've found there, about 40 an hour, far below gathering. Finds go straight to the Storehouse and count against its caps.
- **Expeditions (added 2026-11-29):** outside the valley, each stretch eats one piece of food from the Storehouse, the plainest first (wild berries, then dishes), so your best food stays for fighting. With no food, you can't explore there. The river crossing is found at Valley Head, so looking for it is free; the Saltreach, open once the bridge is built, is always an expedition.
- **Hirelings don't explore.**
- **Old saves** count every spot already reachable by level, every item held, and the crossings (after Steel and Titanium) as found.

**Sim check:** early milestones barely move (Iron trial about 8 h, Steel trial about 33–34 h). The crossing is found around the Steel trial, and the island and the Ferry around the Titanium trial, after the Bunkhouse. The Cobalt trial lands in 6 of 9 runs, at hours 154–197.

## Screens and tabs (reworked 2026-12-02)

- **Tabs** on Camp, Town and the Journal are rectangular, in balanced rows of at most four, every row stretched to the full width (5 tabs make 3 + 2, 9 make 3 + 3 + 3). They never scroll sideways. A tab shows only once it has something in it, and a small dot marks one with something new.
- **Skill tiles on phones:** the top of Work shows each skill as an icon with its level, up to six a row in balanced rows. Attack and Defence share one Combat tile at your combat level, and Explore shows Agility. The selected skill's name and progress are in the line below.
- **Camp:** Buildings (production buildings only: what to build next, then your buildings with their levels; 2026-12-02), Storage (Storehouse levels) and Tools (tools, the fishing tool belt, packs and vehicles). The Benches tab (skill workbenches) is gone.
- **Crew** (2026-12-02): your hirelings, then the Workshop's three upgrade tracks once its project is built, then the next slot. No intro line; the Guide explains hirelings.
- **Town:** Board (commissions and the ledger), Projects (town projects, including the Training Yard and the Workshop since 2026-12-02, area builds and the statue), Outposts, Research (moved from the Journal, so it's next to the other spending) and Inn (the Inn and the Strongroom).
- **Smithing page (2026-12-14):** pick a metal, then what to make from it (bar, parts, the four gear pieces), in two columns like Cooking. Silver and gold are metals with no gear. Below: the recipe, "Enough for n" and, when you're short of bars you can smelt, "Smelt n, then forge": you smelt until you have the bars, then the job switches to forging by itself. The kiln keeps its own fold, and the next metal shows as More to learn.
- **Gathering rows (2026-12-14):** each spot shows items an hour with the walk home counted (no shortcuts, bites or frenzies), and your store against its cap, in red when full. Dropping as you go shows XP an hour instead. A Needed tag marks raw items the current age project is short of, directly or up to three recipes back (bars, then ore and coal).

**Badges (2026-12-15; `src/ui/medal.ts`, docs/mockups/ui-style.html).** Round badges in the Masterwork's style: a ring in pieces that fills, round a picture in its own colour, and a solid metal face when it's finished. Used for skills (the ring is the way to the next level), diaries (a piece a task), the Trophy Hall (a piece for each part of the set), town projects (a piece for each material, and a large one for the project that opens the next age) and the current job.

**Next-age projects are built in stages (built 2026-12-15: core/staged.ts, ui/tab-project.ts; drawings from docs/mockups/age-projects.html through export-project-art.mjs).** The work is your own job, runs while you're away, goes straight on when the next stage's materials are in the Storehouse, and pays the project's old Construction XP split by time. Hirelings can bring the materials but don't build. In the simulator (Regular, 3 games) the ages came at 186, 295, 593, 1,342 and 2,446 h, against 177, 283, 570, 1,450 and 2,732 h before. All nine, the smithy to the old forge, five stages each, with today's costs split between the stages and building times from 26 minutes to 5 h 37 min (drafts). The old forge starts as a ruin: a broken hearth, a fallen chimney, cracked pillars, a broken anvil and empty tool rack, the old crest on the floor and dead cores. Each stage repairs some of it. The old way starts blocked by a rockfall and roots, and the high pass with its old track snapped off. The ash road starts as two cliffs with a lava river and a crevasse between, passable only by ladder; its arches carry carts over both. A stage needs all its materials in store before it can start, takes them all at once, then needs building time, so a big pool amount still asks for the Storehouse room.

## Help: the Guide and first-run tips (added 2026-12-02)

- **The Guide** is a Journal tab: how the game works, in 13 closed topics (getting started, gathering, making things, Camp, ages, Town and crowns, hirelings, exploring, fighting, food, time away, retiring, secrets). It describes the rules, not your save; What now? (under your job) is the one that suggests a next step.
- **First-run tips** are the tutorial: twelve short notes, each shown once, the first time you reach a screen or a situation (your first full pack, a full Storehouse, your first visit to Camp, Smithing, the board, the Crew tab, the Journal and so on). Each has a Got it button. They're kept through retirement. Settings turns them off, or shows them all again. A save from before tips that's well under way counts them all as seen.
- **Nudges (added 2026-12-03)** are up to two short notes under the Next line (at the top of the Work tab on phones), found from the anonymous stats. They show on a first run only, until the Steel age is finished: what the age project is short of and where to make it, a full store whose item the project needs, a level the project needs, the quest's next "make N" step and where to do it (when your job does nothing for the quest, or you've had no job for two minutes while playing), and a hireling resting beside a full store for 15 minutes (one log line, their card, and the away summary). The away summary also says when you left with no job and were gone 10 minutes or more (2026-12-04).

## Saving and backups (added 2026-12-02)

The save lives in the browser and is never lost to a bad write (core/savesafe.ts):
- **Backups.** Besides the save, the browser keeps an hourly and a daily copy, each written only from a save that just passed a check. Before an import, a reset or loading a backup, the current game is kept too, so each can be undone. Settings lists them under Backups.
- **A save that can't be read** is kept under its own key and never autosaved over. The newest good backup loads instead, with a banner saying so, and Settings can copy the damaged save as a code. With no backup, it's a new game and the damaged save is still kept.
- **Broken numbers.** Before each write, the game checks for NaN or Infinity in time, crowns, XP, the Storehouse, Legacy and the attributes, and skips the write if any is broken, so the last good save stays. A save that reads but has broken numbers (from an old bug) has them set to 0 and loads, keeping the rest.
- **Versions.** Each save records the version that wrote it. An older copy of the game (a stale tab or cache) won't write over a newer save, and asks you to reload.
- **Storage.** The game asks the browser to keep its storage instead of clearing it when space runs low, and says when it can't save at all (full or blocked storage).

## Reveals and New marks (built 2026-11-28)

The early game opens out as you make things, in the Kittens Game way:
- **Camp and Town entries** (buildings, Skill camps, storage containers, the Handcart, town projects) appear once you've held some of every item they cost this run, and then stay. Until the first building appears, Camp shows "Something to build: gather …".
- **Recipes you haven't the level for** show as "More to learn: next unlock at Smithing 10", not by name.
- **Achievements** show once you've made a start on them. Leadership XP from them isn't shown.
- **New marks:** a new spot, recipe, building, project, research, achievement or area gets a "New" tag, and the skill or tab that leads to it gets a dot. Leaving that screen marks them seen.
- **Storage containers:** the storehouse upgrades are Ore crates, Lumber racks, Fish barrels and Crop bins. "Completed" sections sit at the bottom of every menu, and costs always list items in the same order.
- **Costs (2026-12-16):** what a build or upgrade takes is shown as amounts with icons, as on a recipe's row. A tap shows the names in place. Assign sits under the Build or Upgrade button, greyed out when it can't be used.

## The Cobalt age (built 2026-11-28)

The fifth tier, unlocked by the Titanium trial at level 40, on Bluewater Isle (area 5), reached by the Ferry. Numbers follow the Tiers, Smithing and Gathering tables above.

- **Cobalt:** the black-rock cobalt seam at Mining 40. A bar is 16 heats, 30 ore and 48 coal in all (Smithing 40). Bearings are forged 3 from a bar.
- **Tools:** a Cobalt pickaxe and axe cost 4 bars each, and its tool levels 17 to 20 are paid in bearings.
- **Gear:** a Cobalt set (24 bars plus 25% of the Titanium bars per piece) needs **a cut sapphire in the sword and the platebody** (every piece until 2026-12-14), or three rough sapphires and 1.5× the Cobalt bars for that piece if you haven't trained Crafting (soft gates). (A full set no longer opens an age: the age project does; see Tiers.)
- **Teak:** the Teak grove at Woodcutting 45 needs a Cobalt axe. Teak saws into teak planks at 0.512 a log (Construction 35).
- **Tuna:** the Tuna banks at Fishing 40 need a **Cobalt Drift Net** (2 cobalt bars and 20 rope). Rope is twisted from **hemp** (Farming 35) at the Bench, 5 hemp to 4 rope (Crafting 25). Tuna Croquettes, Tuna Flatbread and Tomato-Seared Tuna are Cooking 40.
- **Rubies:** 1 in 400 actions at tier-5 mining nodes from Mining 47, guaranteed by the 800th. They're cut at Crafting 50 and set into the **Warrior's Ring** (Crafting 52: 3 gold bars and a cut ruby, +4% melee damage). Combat area 5 drops rubies instead of sapphires.
- **Combat area 5:** the Reef lurker (level 45, 70 HP, hits up to 7). Its boss is The Pale Lurker. Its signature drop, the **lurker scale**, can be set into an enchant to make it 50% stronger. The Magic tab shows that switch once you've found a scale. A **moonpearl** can be set in too (2026-12-15): that enchant counts as five. Only one goes in at a time, and pearls go before scales.
- **Paved roads:** every outpost level makes every trip 1% shorter, everywhere, for you and your hirelings (2026-12-19). Forty-five levels (nine outposts at level 5) come to about 36%, 35 to about 30%. It was a town upgrade of its own until then: over 20 simulated games, players with and without it finished every age at the same time. A save's crowns and bearings come back at the price paid, over the purse's limit if need be. An On Foot run gets none of it.
- **Slots start over each run (2026-12-15).** Slots 2 to 5 need their age's project built in the current run. They used to check the achievement, which is kept through retirement, so a new run showed the high pass as done. Hirelings you already have stay.
- **Bunkhouse extension:** a town project after the Bunkhouse and the Titanium trial. It costs 6,000 crowns, 30 teak planks, 30 bearings, 40 firebricks and 60 hardwood planks, at Construction 25, and opens hireling slot 4. Slot 4 used to need Journeyman (five skills at 50) and "Bunkhouse level 2", which never existed, so it could never open. It now needs the Cobalt trial, Leadership 50, the extension and the 12,000-crown fee. In the sim, Leadership 50 lands around hours 105–115 but teak (Woodcutting 45) only at hours 199–208, so slot 4 comes just after hour 200.
- **The Ox cart (built 2026-11-29):** Construction 40, 6 bearings, 12 hinges, 20 teak planks and 10 leather. It carries 250 and makes trips 25% shorter, and is used instead of a Handcart. Like the Handcart it goes to you first, then your hirelings in order.

**What the 200-hour sim says.** The scripted player now carries on into Cobalt:
- Mining and Smithing reach 40 at about hours 66–73, around the Titanium trial.
- The Cobalt pickaxe arrives at hours 87–114.
- The Cobalt trial lands at hours 150–208. In one trader run it isn't reached by hour 200.
- **The gate is Crafting 30**, for cutting the four sapphires the set needs. The scripted player only starts training Crafting past 20 after the Titanium trial, and gets there at hours 134–170. A player who trains Crafting earlier gets to Cobalt sooner.
- **Cut against rough, averaged over 6 seeds (run to hour 260, `COBALT_COMPARE=1`):**

  | Path | Cobalt trial (average) | Cobalt trial (median) |
  |---|---|---|
  | Cut sapphires, Crafting trained to 30 in the Steel age | about 155 h | about 142 h |
  | Rough sapphires, no Crafting past 20 | about 154 h | about 156 h |
  | Cut sapphires, Crafting trained to 30 only after Titanium | about 217 h | |

  So training Crafting early pays a little and brings the Sanctum and Wayfarer's Ring with it. Leaving Crafting until after Titanium is the slow choice. Brute force is a fair fallback for a player who skipped Crafting. The variation between seeds is large (about 125 to 260 hours).
- Roads get built to levels 9–18 by hour 200. Unspent crowns at hour 200 fall to 1,000–11,000 (from 5,700–19,000), with total earnings about the same (47,000–59,000).
- Mining and Smithing end around 60–64, because the scripted player mines cobalt for the rest of the run.

## Magic and enchanting

Magic is the tenth skill and it levels by Enchanting. The Sanctum (Titanium, level 30) opens it, built from firebricks, titanium gears and a cut sapphire (Crafting 30), and needs a Hauler's Ring (Crafting 14), which you keep (changed 2026-12-05: it used to be part of the cost). Its base action time is 12 s, like Smithing, so it reaches level 100 in about 115 hours.

An Enchant action spends 20 raw items of one tier from one raw pool (Ore and Stone, Timber, Fish, or Crops and Herbs) and adds enchantment points E to one target. The tier you can spend is set by your Magic level, one tier per 10 levels, and XP per action follows the usual curve for that tier.

```latex
E \text{ per action} = 1.2^{tier-1}, \qquad bonus = cap \times \left(0.2 + 0.8 \times \frac{Magic - 1}{98}\right) \times (1 - 0.995^{E})
```

**Slower since 2026-12-15.** It was `cap × (1 − 0.99^E)`, so the 209 enchants that reach Magic 7 (about 40 minutes) gave a pickaxe +22% of its +25%, and Magic 10 gave +24.4%. Now your Magic level sets how much of the cap you can reach, from a fifth at level 1 to all of it at 99, and each point counts half as much. The same 209 enchants give about +4%. With all points on one tool, its bonus is about +3% at Magic 5, +6% at 10, +9% at 20, +11% at 30 and +15% at 50. Spread evenly over eight targets it is about +1%, +4% and +13% at 10, 20 and 50. Points are kept, so a bonus grows as Magic rises.

Bonuses have diminishing returns, shown here as a share of the limit at your Magic level:

| Enchantment E | Share of cap | Tier 1 raw items |
|---|---|---|
| 50 | 22% | 1,000 |
| 100 | 39% | 2,000 |
| 200 | 63% | 4,000 |
| 300 | 78% | 6,000 |
| 600 | 95% | 12,000 |

| Target | Cap at Magic 99 | Notes |
|---|---|---|
| Rings | +50% of the ring's base effect | Each ring has its own E, and your Magic level also adds +0.25% of base per level to every ring |
| Pickaxe, axe, hoe | +25% speed each | Multiplies the tool's own speed. The hoe's covers planting and harvesting (added 2026-12-15) |
| Tackle | +25% fishing speed | Every fishing tool (added 2026-12-15) |
| Packs | +25% carry | Adds to Strength |
| Weapon, armour | +25% power each | One target, Combat gear, until 2026-12-15. A save's points went to both |

The Sanctum (30 firebricks, 20 titanium gears, a cut sapphire, Crafting 30, Construction 20) needs a Hauler's Ring but no longer takes it (changed 2026-12-05: it took the ring, which meant losing every + you'd put on it; saves that lost one get it back at the + their log last showed). Magic's +0.25% of base per level applies to rings only once the Sanctum is built, and the Gear target waits for Combat. Tools, packs and the three rings can be enchanted. The design intent is that enchanting spends raw materials, so it is where surplus goes when a pool is capped or you are away and the offline limit has filled the Storehouse. Gathering time per item and E per action both grow 1.2× per tier, so effort per point of E stays the same at every tier. Old tiers stay useful for E, and higher tiers are needed to level Magic at the usual pace. Hirelings cannot enchant.

**Overflow altar.** Once the Sanctum is built you can point its altar at one target. Raw items that would be lost at a full Storehouse (from your trips, hirelings' trips, the farm, and offline time) are drawn into the altar instead, at half the rate of enchanting by hand: 40 items per 1.2^(tier−1) E. (2026-12-15: each item gives a quarter of the Magic XP it would by hand, where it used to give none, and the mana bar fills first.) Only tiers your Magic level can channel are drawn in; anything else is still lost. The altar is the away-from-keyboard sink for surplus, not the main way to enchant: about 70 items an hour overflow late in the sim, about 2 E an hour, while enchanting by hand runs about 300 actions an hour and levels Magic. In-game it says only that the altar is "weaker than enchanting by hand and teaches you nothing".

**Rites (2026-12-14).** A use for spare crowns. At the Sanctum you hold one rite at a time. It costs crowns when you start it and again each morning after wages. If you can't pay, it stops working that day and starts again the next morning you can. The cost shows in the morning's ledger.

| Rite | Magic | Gives |
|---|---|---|
| Road | 1 | trip speed, twice the size below, for you, your hirelings and fighting trips (2026-12-19; it was only your own gathering trips) |
| Plenty | 10 | gathering yield |
| Maker | 20 | speed at crafting and cooking (with Haste) |
| Lore | 30 | XP in every skill, 1.5 times the size below |
| Crew | 45 | hireling work rate |

Each gives 6% at Magic 1, rising to 10% at 99, and adds to the bonuses of its kind (the Crew's multiplies the soft-capped rate). It costs 8 crowns a day in the Titanium age and 15% more with each age after: 8, 9, 11, 12, 14, 16. (Rebalanced 2026-12-19. At 3% to 5% for 40 to 149 crowns, even the best rite cost 4 times what it brought in.)

A rite you hold grows by 0.2% each morning you pay for it, up to 2% after 10 mornings (the Road and Lore by 2 and 1.5 times that). A morning you can't pay stops the growth without losing it. Changing to another rite starts again at 0. The Rites tab on the Magic page shows the price beside what the morning made after wages.

Measured before that growth was added, over 6 seeds and about 405 hours, with a trader on the Order Book and the Sanctum built at 142 to 173 hours: crowns lost to a full purse fell from 78,604 to 60,146, about a quarter less. The Titanium trial came at 205.3 hours without and 206.5 with. So a rite doesn't use up the whole surplus. Run it with `RITES_COMPARE=1 npx vitest run tests/hireling-sim.test.ts -t "Rites"` (about 2 minutes).

**Spells (2026-12-15).** Each spell removes a wait, a waste or a walk. You switch it on once and it casts itself whenever it has something to do. Potions and rites are the steady percentages; spells are not. You can keep one on at first and one more at Magic 25, 50 and 75.

| Spell | Skill | Magic | Mana | What it does |
|---|---|---|---|---|
| Ripen | Farming | 1 | 15 | Each plot planted starts a tenth of the way grown |
| Steady Flame | Cooking | 5 | 2 | Saves a dish you would have burnt |
| Bounty | Farming | 10 | 20 | Each plot planted gives 2 extra crops |
| Recall | Travel | 15 | 10 | Skips your walk home from gathering past the valley, where there's no outpost |
| Call the Shoal | Fishing | 20 | 20, daily | A frenzy with your first catch while they're biting |
| Windfall | Woodcutting | 25 | 20, daily | Two minutes' worth of logs with your first tree |
| Divining | Mining | 30 | 40, daily | A gem with your first ore, where the rock holds them (60% sapphire, 25% emerald, 10% ruby, 5% diamond) |
| Banked Fire | Smithing | 35 | 20, daily | Your first two minutes of smelting use no fuel |
| Clean Cut | Crafting | 40 | 30 | Every tenth gem cut leaves the rough one |
| Second Steep | Herblore | 45 | 20, daily | Your first brew makes twice the doses |
| Raise the Frame | Construction | 50 | 40, daily | 30 minutes off the stage of the town project you're working on |
| Second Wind | Crew | 55 | 20, daily | Hirelings work at double speed for the day's first minute |
| Ward | Combat | 60 | 30, daily | The first knockout leaves you at half health instead |

Daily means once a game day (20 minutes). The farm and crew spells count whoever does the planting or the work; the rest are yours only.

**Mana.** The bar holds 100, plus 1 a Magic level. Raw items a full store can't hold fill it first, one mana each whatever the tier, and the altar gets what's left. Hirelings who would rest because a store is full gather for the bar instead once it's half empty. The Fill button tops it up from stores over half full. With no spell on, nothing fills. A cast gives 1.5 times the Magic XP of enchanting with as many items of your best tier.

Measured with `npm run sim` (Regular, 3 games each way, the Sanctum given at the Titanium age; these players never enchant by hand). With one slot and only the farm spells, spells alone took Magic from 1 to 19–28 by the end of the run, and the bar was mostly full. Starting the Mithril age at Magic 60 with three slots, spells took it to 92–99, and the bar was often near empty. At half the XP they reached only 5 in a whole run. The ages came at about the same hours with and without spells: the differences were smaller than those between games.

**The acolyte (2026-12-15).** A hireling trade, from Magic 40. They don't gather. Every 90 seconds of their own work they bring 10 raw items from the fullest store that's over half full: to the mana bar first, and when that's full to the altar, if it has a target and your Magic level allows the tier. They never take a store below half, and never take anything the current age project needs. Their passive makes overflow worth up to half as much again, as mana and as enchantment (not as Magic XP), and builds up over a day of work like the other trades'.

Measured with `ACOLYTE=1 npm run sim` against `ALTAR=1` (Regular, 3 games each from the Mithril age at Magic 40, the altar feeding the pickaxe, the acolyte in the herbalist's slot): Magic ended at 87 to 99 with the acolyte and 55 to 66 without. Into the Ashen Steps and the Old Smiths the two were within the spread between games.

**The Magic page (2026-12-14).** Two tabs, Enchanting and Rites (2026-12-15: three, with Spells between them). Enchanting has two columns: what to enchant, with its bonus now and its limit, and what to spend, with how many you have of the tier you pick. (2026-12-15: the targets are badges, in groups of tools, pack and combat, and rings. Each ring shows how close that one is to its limit at your Magic level, and the card below names the limit now and at 99.) Below is what one enchant gives, such as Pickaxe +4.6% → +4.8%. The separate list of enchantments is gone, as the left column shows it.

**Attuning the altar.** The altar has five attunement levels. Each adds 5% of the hand rate, so overflow goes from 50% to 75% of enchanting by hand and never matches it. Level n needs Magic 10n and costs n cut sapphires and 10n titanium bars (15 sapphires and 150 bars in all). Tying it to Magic keeps hand enchanting the way forward, and sapphires keep it slow.

## Bonuses (regrouped 2026-12-01)

About 45 sources in all: action speed 14, trip length 10, carry 8, XP 7, storage 6, yield 4. Most are a few percent. The two big speed levers, the Workbench (+1.5% a level) and a tool's levels, are held in check: the Workbench by its cost (1.15× a level), tool levels by their cap of four a metal.

**Action speed is worked out the same way everywhere, in three groups:**

- **Gear multiplies:** the tool's tier and +n, enchanting, tackle (fishing). The under-tier penalty, a fish biting and an ashfall on the Steps also multiply here.
- **Town and earned add together:** the Workbench, research, the season, today's event, the ghost light, challenge rewards, and an area build at its own spots. (Area builds used to multiply on their own, and the Workbench multiplied the rest; both now add.)
- **Legacy multiplies on top.**
- Haste (a potion) shortens every step, trips too. Smelting has three extras of its own: a magma crystal, the Ashen Steps diary and the Legacy of the Old Smiths.

Each skill's Details sheet shows **where your speed comes from**: every source in these groups, with its value and the total the town and earned group adds.

## Levels and XP

**In-between methods (added 2026-12-01).** Each ten levels without a new method makes every level there about 1.7 times slower, so the longest gaps now have something new to train on. None adds a resource type:

- **Woodcutting:** old hill pines in Greyback Hills (Woodcutting 10, softwood at tier-2 XP) and coastal oaks on the Saltreach (Woodcutting 30, hardwood at tier-4 XP), found by exploring. Like the deep iron vein, they're farther out and slower per log, but give more XP.
- **Fishing:** river mouth salmon on the Saltreach (Fishing 30, tier-4 XP, bites in the Evening).
- **Construction:** fine-cut stone at 80 (8 stone and 1 firebrick a block, tier-9 XP) and keystones at 90 (12 stone and 2 firebricks, tier-10 XP), at the Mason's yard.
- **Crafting:** set a cut sapphire (70), ruby (80) or diamond (90) in a gold bar for 2 pieces of gold jewelry, at tiers 8, 9 and 10.
- **Herblore** (until 2026-12-14, see Potions with two ingredients)**:** fortified brews work one tier above their herb and give that tier's XP, and make 25% more doses. Each herb has its own catalyst from a fight, one per 5 brews: glimmerleaf (10) and marshmint (20) take wolf fangs, emberthyme (30) goblin ears, starfennel (50) lurker scales, dragonroot (70) troll fat.
- **Menus:** a gathering spot folds into a closed "Replaced spots" section at the foot of the list once a better spot for the same item is open to you and your tool works it at full speed (the pine stand once the old hill pines are, the salmon run once the river mouth is).
- **Shorter pages (2026-12-16):** each gathering spot has a thin bar for how full its store is, and spots whose store is full sit at the foot of the list with one line each. Plots growing the same crop share a row and a crop picker, and can be opened out plot by plot. Crafting recipes are in three groups (cord and leather, gems, silver and gold), each by level, and rings fold away once one is made. Each building has one Fittings row with a dot for each fitting. Achievements list what's left, closest to done first, with the done ones folded below.

Each skill levels to 99 on one curve (the cap, like RuneScape; changed 2026-12-01 from 100), and each material's XP is set so its first level takes 80 actions and its last level of the tier takes about 155. The curve has no linear term: with one, level 9 on Bronze took 1,284 actions in simulation and crushed early pacing.

```latex
levelCost(L) = 150 \times 1.075^{L-1} \qquad xpPerAction(tier) = \frac{levelCost(tierUnlockLevel)}{80}
```

- Total XP: 0.60 million to level 80, 13.0 million to 99 (2.39 million until 2026-12-19). XP keeps counting past 99.
- **The last levels (2026-12-19; `formulas.ts` LATE_FROM).** A 99 has no use in the game (nothing asks for more than 90), so it should be a side goal you can finish during the last area if you work on it for a while, not hundreds of hours. A couple come from playing. From level 80 each level takes 12% more XP than the one before, not 7.5%, so 99 takes 3.5 million in all, not 2.4. What an action teaches is still set by the formula above, at every tier. Levels 1 to 80 are unchanged.
  - **What the work teaches past 80** (`formulas.ts` LATE_XP and LATE_ENCHANT_XP, `star.ts` LATE_METAL_XP):

    | Work | Past 80 | Why |
    |---|---|---|
    | Metal ore | 0.2 | You mine it all game whatever you're training; it earned 20 times what a 99 took. Coal, gems, silver and gold are unchanged |
    | Smelting and forging metals | 0.75 | The same |
    | Woodcutting, Fishing | 0.5 | They reached 99 on the wood and fish the game asks for |
    | Cooking, Farming, Herblore | 2 | The slowest to train |
    | Enchanting you do yourself | 2 | The altar and spells teach by themselves, so they get nothing extra |
    | Attack, Defence, Construction, Crafting | 1 | |
  - **Sharks** teach 0.6 of plain a catch (was 1.7). No fish sits between them and crayfish, so they taught over four times as much an hour as the next best.
  - **Late crops** (cloudberries, starfennel, dragonroot) teach twice as much at any level, since growing time limits Farming.
  - **Legacy:** XP past level 80 counts 2.3 times toward retirement points, so a long run pays about as it did.
  - **Saves** keep every level, and how far through it they were. The XP that adds doesn't count toward Legacy on that run.
  - **Measured** over 20 whole games (Regular and Casual): they finished with two to five skills at 99, typically four (it was three to seven, typically six). Mining and Smithing were there in all 20, during The Old Smiths; Fishing in 12, and Magic and Farming in 6 each.
  - **A focused 99** (`FOCUS=cooking npm run sim -- --from <folder> --at orichalcum`), from the start of the last area, which takes about 500 hours. Median hours for Regular and Casual: Construction 24 and 22, Fishing 12 and 21, Woodcutting 52 and 58, Crafting 53 and 63, Attack 82 and 90, Defence 76 and 80, Cooking 66 and 85, Farming 57 and 82, Herblore 116 and 143 (from about level 17), Magic 193 and 212 (from about 51). Farming and Herblore need the best hoe and every plot you can buy.
  - **Pace:** The Ashen Steps ended 28 ±10 hours later than before the change and The Old Smiths 27 ±40; the ages before didn't move. A third run reached the end of The Old Smiths at hour 1,656, against 1,631.
- **Early boost:** skill XP is doubled at level 1 and fades evenly to normal at level 20 (`1 + (20 − level) / 19`), so the opening goes quicker without touching the long game. It isn't shown to the player. Attributes (Strength, Agility, Leadership) don't get it, and Strength's 10% share is of the unboosted XP.
- Each skill level gives gather yield, exactly +25% at level 99 (25% × level ÷ 99; it was 0.25% a level, +25% at 100).
- A new tier resets the pace: actions per level drop back to 80, then climb to about 155 by the tier's last level, so moving up always feels faster.
- Action time per item = base × 1.2^(tier−1). Base is 6 s for gathering, 10 s for Cooking, 12 s for Smithing, Herblore and Construction, 15 s for Crafting, adjusted by activity (Speeds, below).

**Speeds (added 2026-12-14).** Until now every spot, plank and brew at a tier gave exactly the same XP an hour, and a few recipes had been left far too low (tanning leather, rope, setting gems in gold). Activities now differ in speed and in XP. The rate is XP an hour against plain gathering at the same tier, before tools and bonuses:

| Rate | What | Why |
|---|---|---|
| 0.5 to 0.6 | Bonemeal, charcoal, fire clay, cord, rope, softwood and hardwood planks, plain glimmerleaf and marshmint brews | Routine work, made in bulk |
| 0.65 to 0.8 | Smelting metal bars, parts, bricks, firebricks, teak, yew and ironwood planks, cut stone, later brews, fortified brews (0.8), enchanting (0.75), dishes and grilled fish from level 30 (0.7 to 0.8; shrimp dishes and early grills up to 1.3) | The main lines |
| 0.45 | The cinder seam (0.9 until 2026-12-16) | 3 coal a swing |
| 0.9 | Weapons and armour, silver bars; coal, quarry stone, clay and shrimp are quick but give less XP each | |
| 1.0 | All ores for the metals, pine, oak, crayfish | The ages are paced on these, so they keep the plain time and XP |
| 1.1 to 1.2 | Deep iron, silver and gold seams, hill pines, coastal oaks, teak, yew, ironwood, salmon, tuna, char | The better places to train: most are slower, with more XP each |
| 1.2 | Leather (10.8 XP, was 3.6), silver lures, gold jewelry (was 0.8) | Needs a fight, or metal bars |
| 1.5 to 2.1 | Silver jewelry (1.6), cutting gems (sapphire 1.5, emerald 1.75, ruby 1.8, diamond 2.1), setting gems in gold (1.6 to 2, was 0.4) | Scarce inputs |

- **Quick or slow.** Potato dishes cook in 0.85 of the time with 0.9 of the XP, wheat dishes take 1.25 with 1.35, tomato and cloudberry dishes give 1.1, and grilled fish takes 0.8 with 0.8.
- **Farming.** Crops grow in real time, so only the XP varies: flax 0.9, tomato and hemp 1.1, the early herbs 1.2, cloudberries 2.2, starfennel and dragonroot 2.4.
- **Prices** follow the new times (a bronze sword is 40 crowns, was 41). Hirelings and Works use the same times.
- **Pacing.** Over 24 runs of 260 hours (12 seeds, with and without food), the Titanium trial moved from about 198 to 193 hours, the River Bridge from 67 to 64, and Smithing 40 from 82 to 78. No run got stuck. The late ages aren't simulated.
- `tests/xp-rates.test.ts` keeps every activity inside these limits.

**Hours of active play to reach a level (one job, 85% efficiency, no bonuses, with the early boost)**

The early boost (added 2026-11-28) cut levels 1 to 20 by about 30% to 40% and the full run to 100 by only 1 to 3 hours. In the 200-hour sim, the same scripted player hits the Iron trial at 8.1 hours instead of 10.7 to 14.1, the Steel trial at about 29 instead of 39 to 42, and the Titanium trial mostly earlier (61 to 93 hours instead of 83 to 88 for the non-trader runs). The Bronze trial stays at about 3.5 hours because it's held back by bars and the first commissions, not levels.


The tables here were simulated to the old cap of 100 and the curve before 2026-12-19, so the last column is far too low now. See The last levels.

| Skill group | Lv 10 | Lv 20 | Lv 30 | Lv 50 | Lv 100 |
|---|---|---|---|---|---|
| Mining, Woodcutting, Fishing | 1.1 | 3.2 | 6.4 | 15 | 56 |
| Farming (real hours, harvesting as crops ripen) | 10 | 27 | 48 | 80 | 216 |
| Cooking | 1.8 | 5.4 | 11 | 25 | 93 |
| Smithing, Herblore, Construction | 2.2 | 6.5 | 13 | 30 | 112 |
| Crafting | 2.7 | 8.1 | 16 | 37 | 140 |

The ten non-combat skills to 100 take about 885 active hours (Attack and Defence add about 160 more; see Combat) (926 with Farming counted as a gathering skill, as the earlier sims did) before hirelings, potions, ascension bonuses and overlap. Gathering the inputs for a processing skill trains the gathering skill at the same time, so real totals run lower.

## Gathering, hauling and travel

You gather into a pack, and when it is full you walk to the storehouse and back. Every raw item weighs 1 unit regardless of tier, so a pack is just an item count. Higher tiers come from areas further from home, so trips get longer while gathering gets slower.

```latex
efficiency = \frac{fillTime}{fillTime + tripTime} \qquad fillTime = capacity \times 6 \times 1.2^{t-1} \qquad tripTime = \begin{cases} 20 \times 1.3^{t-1} & t \le 3 \\ 88 \times 1.8^{t-4} & t \ge 4 \end{cases}\ \text{seconds}
```

Trips are short in the valley (×1.3 an area) and jump when you leave it: the Saltreach is 2.6× Valley Head, then ×1.8 an area (changed 2026-11-29 from ×1.55 everywhere). The valley is up to 30% quicker than before, and each age outside it needs the next vehicle.

| Area (tier) | Trip | Satchel 20 | Backpack 40 | Pack frame 80 | Handcart 150 | Ox cart 500 | Wagon 1,500 |
|---|---|---|---|---|---|---|---|
| 1 | 20 s | 86% | 92% | 96% | 98% | 99% | 100% |
| 3 | 34 s | 84% | 91% | 95% | 97% | 99% | 100% |
| 4 | 88 s | 70% | 82% | 90% | 95% | 98% | 99% |
| 5 | 2.7 min | 61% | 76% | 86% | 92% | 98% | 99% |
| 6 | 4.8 min | 51% | 68% | 81% | 89% | 96% | 99% |
| 8 | 15 min | 32% | 48% | 65% | 78% | 92% | 97% |
| 10 | 50 min | 17% | 29% | 45% | 61% | 84% | 94% |

- A satchel or backpack covers the valley. The Saltreach needs a backpack, Bluewater Isle a pack frame, Mistmere a Handcart, and the high country an Ox cart or an Outpost.
- **Outposts (added 2026-11-29, reworked 2026-12-19):** an expensive camp in an area outside the valley, and a step of each age's quest. Once built, trips there end at the outpost (Valley Head's 34 s walk) for you, your hirelings and your fights, and the crew carries everything home straight away. There is no hourly limit and nothing waits there; a full store works as it does at home. The Saltreach outpost costs 1,500 crowns, 120 hardwood planks, 60 hinges, 30 titanium bars and 40 firebricks at Construction 20; the Bluewater outpost 3,500 crowns, 120 hardwood planks, 60 bearings, 60 gears and 60 firebricks at Construction 30; the Mistmere outpost 9,000 crowns, 60 yew planks, 90 mithril springs, 60 bearings and 80 firebricks at Construction 45.
- **The crew's wage:** paid the morning after a day somebody gathered there (15 crowns at the Saltreach, 30 on the Isle, 25 at Mistmere), and nothing on other days. The outpost's building pays part of it, never more than 80%. If you can't pay, trips go all the way home until a morning you can.
- **One upgrade, five levels:** the outpost's own building. Level n costs its crowns × 1.5^(n − 1) and its materials × n (the Harbour 300 crowns, 15 hardwood planks and 8 hinges; the Dive Crew 600, 15 teak planks and 8 bearings; the Smokehouse 1,000, 12 yew planks and 8 springs), plus 2n fell bear pelts from Mistmere on. Every level cuts the walk by 10%, gives hirelings gathering there half a point of work rate, and adds to the building's perk. From level 2, food heals 10% more in fights in the area. Level 3 gives a pick of one **rich spot** in the area, which gives you and your hirelings 10% more; level 5 gives a second, or the first again for 20%. Picks can't be changed. The Works gain nothing from rich spots.
- **Nothing free from where you are now.** Until 2026-12-19 four outposts sent goods each Morning, some of them the newest there were, and the divers brought up gems. The perks help work you do instead.
- **The ledger (2026-12-03):** the Board shows **this morning's ledger**: crowns in from the taproom, orders filled by traders, what traders sold from full stores and town events, and out for hireling wages and outpost crews, with the net for the day, before commissions.
- **The perks (2026-12-19)** last everywhere, also after you've moved on:

| Outpost | Building | Each level | At level 5 |
|---|---|---|---|
| Saltreach | The Harbour | Commissions pay 1% more; from level 3 the board has one more | 5% |
| Bluewater Isle | The Dive Crew | Gems turn up 1% more often | 5% |
| Mistmere | The Smokehouse | Crew meals last a fifth of a day longer | 1 day (3 in all) |
| The Ashen Steps | The Bathhouse | A third of your health back after every fighting trip | All, from level 3 |
| Hollowcrown | The Woodsmen's Lodge | 0.6% more planks | 3% |
| Emberfall | The Coal Wharf | Smelting burns 1% less fuel | 5% |
| The Last Seam | The Lift | Seam ore takes 1% less time | 5% |

- **Orders from the outposts (2026-12-19):** once an area's age is done, its outpost asks each Morning for about 2 minutes' worth of one of its area's goods, at plain value (about 12 crowns). One at a time, with no limit on how long it waits, so they don't pile up. They sit under the Board's orders, Deliver all includes them, and a trader fills them at any time from what isn't held. They give the Works' spare goods a buyer. The Last Seam has no age after it, so it never asks.
- **Older saves (2026-12-19):** the higher of the outpost's and the building's level is kept; what was spent on the other and on pelt linings comes back; what was waiting is home, and what doesn't fit is paid for at plain value.
- **Sim check (200 hours, with the new trips, expeditions and berry foraging):** the Titanium trial lands at hours 68 to 99, the Ferry at 94 to 138 and the Cobalt trial at 149 to 206, about where they were (150 to 208). The quicker valley pays for the longer trips outside it. The scripted player doesn't build Outposts yet.
- Ox carts, wagons and caravans (4,000) are for hirelings and streaming income, where 94%+ efficiency is the goal.
- Outposts pave the roads: 1% off every trip for each level of each outpost (2026-12-19). Waystations are rare, expensive local stashes that shorten trips.
- Offline, trips are simulated as whole fill-plus-trip cycles.

## Attributes: Strength, Agility and Leadership

Three stats run 1 to 99 on the same XP curve as skills, and you never train them directly. They level slowly from play, and everything else you see (carry, damage, trip time) is derived from them and your gear.

| Stat | Gains XP from | Effect per level | At level 99 |
|---|---|---|---|
| Strength | 10% of every gathering action's XP, plus combat XP (all of it on Aggressive, 10% on other styles) | about +0.51% pack capacity (+50% at 99 exactly, changed 2026-11-30) and +0.5% melee damage | ×1.5 carry |
| Agility | Each trip walked (5 actions' XP at the area's tier) | about +0.5% chance per trip leg to find a shortcut that halves that leg (50% at 99 exactly, changed 2026-11-30) | 50% chance, averaging −25% |
| Leadership | Hours your hirelings work, commissions and achievements | +0.1 points of hireling rate, and unlocks hireling slots 2 to 5 | +9.8 points |

Gathering alone gets Strength to about level 86 by the time all four gathering skills reach 100 (a hand estimate, not simulated), and combat finishes it. Strength applies to the packs you carry. Hirelings have no levels, so they use Harnesses (a Workshop track) instead. Leadership's XP sources and slot gates are in Hirelings, Leadership and achievements.

Derived readouts: Carry (pack × Strength), Max hit (weapon × Strength), Combat Level (Attack, Strength and Defence), Max HP (from Combat Level), Total Level (sum of all skills).

**Hauling with Strength and Agility.** The first pack that stays at or above 80% efficiency in each area:

| Strength and Agility | Satchel | Backpack | Pack Frame | Handcart |
|---|---|---|---|---|
| 0 and 0 | areas 1–2 | areas 3–5 | areas 6–8 | areas 9–10 |
| 50 and 50 | areas 1–3 | areas 4–6 | areas 7–9 | area 10 |
| 99 and 99 | areas 1–5 | areas 6–7 | areas 8–10 | never needed |

At 99 and 99 a Pack Frame is still 83% efficient in the last area, so the Handcart is no longer forced and later vehicles only add streaming income. If that is too soft, halve Agility's effect or move Strength's cap down.

**The 2-second floor (added 2026-11-29).** No gathering or crafting action takes less than 2 seconds. Speed past that turns into more per action at the same rate: an action that would take 1 second takes 2 and gives twice as much (items, XP, Strength, and the chance of a gem), so throughput is unchanged. A crafting action works a bigger batch the same way, as far as the materials go. Hirelings get the same conversion. The gathering row shows it as "2.0 s each, ×1.4 yield". It only matters late, once tools, workbenches and Legacy stack up.

## Storage and offline

Early on, storage fills in under an hour and limits you. Later, high-tier materials arrive slowly enough that the 4-hour offline limit is what binds. Storage only matters while you are limited by it, so the crossover is a design target.

- **Capped raw pools (4):** Ore (stone, clay, coal, every ore, silver, gold), Timber, Fish, Herbs and crops. The cap is per item, shown as x/y (for example 412/2,049); every item in a pool has the same cap, set by that pool's Storehouse level. Items that would go over the cap when you deposit are lost, and the game says so.
- **Uncapped:** Bars, planks, parts, food, potions, gems (raw and cut, because they're rare) and jewelry.
- Processing draws down the raw pools. Gathering refills them in pulses, one per trip, until carts and hirelings make it a steady stream.
- **Offline limit:** 4 hours at 100% rate. The Inn adds 20 minutes per level (2026-12-02; was 6), up to level 20, so time away grows to cover a night as the ages go on: about 6 hours in the Steel age (Inn 6), 7 h 20 min in Cobalt (Inn 10), 8 hours in Mithril (Inn 12), 9 hours in Adamantine (Inn 15) and 10 h 40 min at Inn 20. Inn level n needs Construction 4n + 1, which is what ties it to the ages. Each ascension adds 10 minutes, and the hard cap is 24 hours.

```latex
cap(n) = 200 \times 1.09^n \qquad \text{storage binds while } cap(n) < itemsPerHour \times offlineHours
```

| Rung | Items per hour | Base cap (200) fills in | Storage levels to outlast 4 h offline | Cap at that level |
|---|---|---|---|---|
| 1 Bronze | 510 | 0.39 h | 27 | 2,049 |
| 3 Steel | 354 | 0.56 h | 23 | 1,452 |
| 5 Cobalt | 246 | 0.81 h | 19 | 1,028 |
| 7 Adamantine | 171 | 1.17 h | 15 | 728 |
| 9 Orichalcum | 119 | 1.69 h | 11 | 516 |

Items per hour assume 85% efficiency. Bronze storage binds for 27 upgrades, but Orichalcum is limited by the offline cap after only 11. Tune the base cap per pool if you want that crossover earlier or later.

**Away alerts (added 2026-11-29).** With alerts on (Settings, in the Journal), leaving the game sends a small push server the times things are expected to happen in the next four hours: a Storehouse item fills, your job stops, a hireling stops, and time away stops counting. Leaving with no job sends a reminder 5 minutes in (2026-12-04). Coming back cancels them. The farm gets one alert of its own for the next bed to be ready, counting any beds that finish within 15 minutes after it, so a full farm doesn't send five alerts. It can be later than four hours, since crops keep growing, and there's none while you, a farmhand or the kitchen hand is tending the farm.

**Away alerts with trades (2026-12-14).** The alerts were written when a hireling had one job.
- **Plots:** no alert for any plot a working hireling looks after: their own, or the ones you haven't given out when they have none of their own. That covers every job that grows something (Cook, Herbalist, farmhand, or any trade with plots).
- **Full stores:** only for a store you're filling yourself, or one a hireling on a single job is filling. A trade or a Works filling its stores sends nothing.
- **Hirelings in a trade:** a rest counts as stopping only after 45 minutes, and waiting for a crop doesn't count. The alert says what they need. Each hireling sends at most one alert each time away, unless they go unpaid.
- **New alerts:** your purse is full; the project that ends the age can be built; an order you hold the goods for comes down within two postings (at most two of these, an hour apart). Your own job stopping now says what ran out.

## Camps, tools, Workshop and hirelings

In the game, these live on the **Camp** tab.

**Building levels (2026-12-02; they replaced the per-skill workbenches).** Each building where work happens has levels on Camp's Build tab, under Your buildings. Each level makes the work done at that building 1.5% faster, so you choose where speed goes:

| Building | Speeds up |
|---|---|
| Furnace | Smelting, charcoal, bricks, fire clay and firebricks |
| Anvil | Forging parts, weapons and armour |
| Sawpit | Sawing planks |
| Masons' yard | Cutting stone blocks |
| Firepit, then Kitchen | Cooking (one shared level, shown on the Kitchen once it's built) |
| Bench | Crafting |
| Still | Brewing |
| Farm plots | More crops per pick (since 2026-12-10; the hoe is the farm's speed) |
| Dock | Fishing |
| Sanctum | Enchanting |

**Tool handles (2026-12-02).** A new tool takes 4 planks for the handle besides its 4 bars, and each +level takes a plank for every five parts (at least one). The planks are from the era before the metal's, so there's always wood you can already make: softwood for Bronze, Iron and Steel, hardwood for Titanium and Cobalt, teak for Mithril and Adamantine, yew for Orichalcum.

**Builds take raw items all at once (2026-12-06).** Every build is paid all at once (see Paying for builds), so a raw item (ore, logs, fish, crops) has to fit in the Storehouse. That makes the Storehouse a wall at the age gates, the Kittens way: the river bridge takes 600 stone (was 200), which needs an ore Storehouse of 13 (the Ore yard comes after the bridge since 2026-12-09), and the island ferry takes 500 hardwood logs (new), about timber Storehouse 10 with the Log shed. A project whose raw items won't fit says "Needs a bigger Storehouse: it holds 408 stone, this needs 600". Storehouse levels take no leather since 2026-12-16, so the bridge needs no fights. In the hireling sim (9 runs, with the Storehouse recipes of 2026-12-06) the Iron age ends at 32 to 33 hours (was 28), the Steel age at 49 to 52 (was 44 to 47) and the Titanium age at 97 to 113 (was 97 to 132).

**Building level costs (reworked 2026-12-06; plan: docs/PLAN_BUILDINGS.md).** Levels stop at 40, so a maxed building does its own work 60% faster. Each building has its own recipe, the same things at every level: one raw item from its own age (which the Storehouse limits) and one or two made goods of its age, every count growing ×1.15 a level (`LEVEL_RECIPES` in data.ts). There are no grade swaps or age bands any more. Construction gates putting a building up, not its levels: the Storehouse is the wall. A level asking for more of a raw item than the store holds says "Needs a bigger Storehouse: it holds 1,120 stone, this needs 1,300". Level 30 of a building needs about Storehouse 20, level 40 about 37.

| Building | Each level (level 1, then ×1.15) |
|---|---|
| Furnace | 20 stone, 15 clay, 4 bronze bars |
| Sawpit | 25 softwood logs, 4 bronze rivets |
| Anvil | 20 stone, 5 bronze bars |
| Mason's yard | 30 stone, 10 softwood planks |
| Farm | 30 potatoes, 6 iron nails, 10 planks |
| Dock | 25 softwood logs, 10 flax cord, 6 nails |
| Bench | 20 hardwood logs, 2 iron bars |
| Still | 25 flax, 3 iron pipes |
| Kitchen and Firepit (one level) | 20 clay, 10 bricks, 2 steel hinges |
| Sanctum | 20 titanium ore, 4 cut stone, 1 titanium gear |

(Until 2026-12-06 every building shared one ladder of masonry, timber and a metal part that swapped grade at set levels; it left 1 level for the Titanium age and 2 for the Adamantine age.)

**Fittings (2026-12-06).** Each building takes one fitting for each age after its own: a one-time build of that age's bars (6), its part (3 bars' worth) and its planks (12). Each makes the building's own work 3% faster, so a Bronze-age building can reach +21%. A building's next fitting appears once its age is open and you've held some of everything it costs (2026-12-08), on Camp's own Fittings tab, which also lists the fittings you've built. They're how each age's goods go into older buildings, the way Kittens' Iron Hoes make every Catnip Field stronger.

**Better wood for the Storehouse (2026-12-16).** Wherever a Storehouse level asks for softwood planks you can pay in hardwood, teak, yew or ironwood planks instead, one choice for all the stores. They count as 2, 4, 8 and 16 softwood planks, close to the work in them, so it saves log space and sawing runs, not much time. The same choice covers the lumber racks' softwood logs: better logs count as 1.5, 2, 3 and 4.5 softwood logs. Softwood always works, so no level waits for a later age.

**Storage building costs (2026-12-16).** The same pattern as the Storehouse: a raw item, planks and one thing that suits it. Ore yard 20 stone, 7 softwood planks, 8 iron bars; Log shed 20 hardwood logs, 10 hardwood planks, 5 cord; Smokehouse 20 salmon, 6 hardwood planks, 12 charcoal; Granary 20 wheat, 6 hardwood planks, 8 bricks; Warehouse 40 stone, 8 teak planks, 2 cobalt bearings. (The Log shed, Granary and Warehouse were cut on 2026-12-19: their room cost about twice a Storehouse level's or more.)

**Storage buildings (2026-12-06).** Storage comes in layers on top of Storehouse levels, and the layers come in slowly from the Steel age, when the age projects start asking for raw items in one go. The Ore yard, the Log shed and the Smokehouse (Titanium age; the Ore yard moved from the Steel age on 2026-12-09, so the % layers all come after the river bridge, and its levels aren't held back by the bridge) and the Granary (Cobalt age) each add 3% to their own store a level, up to 10. The Warehouse adds 2% to every store a level, up to 10 (Cobalt age). The Cart shed (Titanium age) adds 50 to every store for each Handcart and 150 for each Ox cart. Levels open 4 at a time: 4 in the age a building opens, 4 more each age after. Each needs Construction to put up (Ore yard 12, Log shed and Smokehouse 18, Cart shed 20, Granary 25, Warehouse 30), not to level; levels cost ×1.15 more each and include a raw item, so the Storehouse limits them too. Cap: `(200 × 1.09^level + yard heirloom + Cart shed) × (1 + storage buildings + Shelving + Deep cellars + …)`.

**Works (2026-12-06).** Automation for resources two ages behind you, on the Crew tab's Works page (Camp's until 2026-12-14, moved so everything that works for you is in one place). When an age's project two after a resource's own is built (the river bridge for Bronze-age things, so in the Titanium age), two Works open for that age: a **crew** that gathers every spot you've found in its area (Kettle Hollow crew: stone, clay, copper and tin, softwood, shrimp), and a **works** that runs every smelting, forging, sawing or stone-cutting recipe of its age (Bronze works: bronze bars, rivets, softwood planks, charcoal). Since 2026-12-14 a Works makes a little of everything: its time is shared equally between its products, skipping full stores and anything short of materials. A works uses a raw material only while its store is over half full, and a made one only above half the amount your crew keeps. There is nothing to pick, only an on/off switch. Rules:
- 65% of a level-1 hireling's rate from Leadership alone (half until 2026-12-15; less than a hireling because it's fully automatic, with no wage, food or slot): `0.65 × (20% + 0.1 × Leadership)`, soft-capped like a hireling's, at base speed with no tools or building levels. The crew's own upgrades (Mentors, Foreman's Notes, the diary bonus) don't apply. Each level past the first adds 5% of that (about 94% of a new hireling at level 10). There's no cap (2026-12-06: a Works only makes older things, so it may pass a hireling), but from level 11 each level costs twice as much again on top of the usual ×1.15. The Foreman's office adds 10%.
- Built from the goods of the age you're in when it opens, worth about 2.5 hours of work (the Kettle Hollow crew: 7 titanium bars, 25 gears, 88 hardwood planks). Each level costs 40% of that, ×1.15 a level. Construction 12 + 8 × the Works's age to build; none to level.
- Works top things up to the amount you keep (2026-12-15), the same amount hirelings in a trade work to: 100 of a made good and a full store of raw materials, unless you change it. At None they leave it to you, so silver and gold bars are off until you set an amount. Before, a works made charcoal and parts for as long as it had spare materials. Each thing on the Works page shows its amount, and a tap changes it.
- From the Storehouse into the Storehouse. A crew stops when its store is full; a works waits for its inputs. Smelting in a works needs no charcoal or coal from you: it keeps its own fuel as part of the work (decided 2026-12-06: with fuel, keeping several Works going took a hireling or two mining coal, which defeats automation). Each has an on/off switch. No XP (decided 2026-12-06).

Old saves keep their workbench levels as building levels, up to 40.

Mining and woodcutting happen out in the field, so they have no building; their speed comes from tool +levels. Old saves convert each workbench to the building it fits (the Smithy to both the Furnace and the Anvil, the Carpenter's shed to both the Sawpit and the Masons' yard) and the Mining and Logging camps to tool +levels, about 0.55 a camp level, so nobody loses speed.

Costs rise exponentially while bonuses are flat and additive, so each part slows down on its own and the next tier becomes the way forward.

| Camp part | Effect per level | Notes |
|---|---|---|
| Building level | +1.5% speed for the work done at that building, up to level 40 | One masonry item, one timber and one metal part (below). Its level can't exceed your Construction level. |
| Storehouse | Raises the raw pool cap (gathering camps only) | Cap `200 × 1.09^n`. Cost (one pattern for every store since 2026-12-16): 20 of a raw item it holds and 7 softwood planks, ×1.15 a level, plus 3 of one thing that suits it from level 5, growing only 6% a level. Ore crates take stone and bronze rivets, lumber racks softwood logs and cord, fish barrels shrimp and charcoal (for pitch), crop bins potatoes and bricks. Before this the lumber racks took stone and no planks, the ore crates took leather, and each item started at its own level. No grade swaps, so no level waits for a later age's goods; the raw part has to fit in the store (it stops fitting near level 43). |
| Specialty | +0.5% input saving or luck | Smithing, Cooking, Herblore and Crafting use it for saving inputs |

Construction levels from sawing planks at the Sawpit (its repeatable action, 12 s × 1.2^(rung − 1); hardwood from Construction 15) and from one-off builds: each building gives 20 actions of XP, Storehouse, Workbench and Workshop levels 5 + n, Inn levels 5 + n at the Inn's tier, town projects 50 actions at the project's level, and vehicles 30. Each level gives −0.2% camp cost, and the Inn (+6 minutes offline per level) belongs to it.

**Tools.** Each gather skill has one tool slot. See the tool rule under Gathering ladders: same tier is full speed, one tier below is ×4 time, two below can't gather.

```latex
toolPower(t,n) = 1.15^{t-1} \times (1 + 0.02n) \times 1.0075^n \qquad upgradeCost(n) = \left\lceil 40 \times 1.2^n \div 2^{t-1} \times \tfrac{perBar}{10} \right\rceil \text{ signature parts of tier } t
```

At n = 40 a tool is about ×2.4 its base power, so the exponential part only shows late.

**Hirelings.** You start alone and can have up to 5 hirelings, each working a trade or one job at a reduced rate. See Hirelings, Leadership and achievements for how they unlock, what they cost and what they can do.

**Workshop (global hireling upgrades).** Three tracks stack and apply to every hireling: Tool Racks (speed), Harnesses (carry) and Mentors (rate), +1% (or a point) a level, 20 levels per track (+20% each; was +0.5% over 40 until 2026-12-06). Costs and materials: see Workshop.

## Town: calendar, commissions and crowns

**Calendar.** One in-game day is 20 real minutes, split into Morning, Day, Evening and Night (5 minutes each), and every 365 days is a year (about 122 real hours). A clock in the corner of the screen shows the phase, the day and the year. Offline catch-up advances the clock too, up to the offline limit. It steps through every phase (fixed 2026-12-04: it used to step a posting at a time, so time away only ever had a Morning or an Evening, and fish that bite in the Day or at Night never bit, frenzied or turned up night secrets while you were away).

**Commission board.** The board opens the first time you forge a piece of gear (a trader in town notices it). Twice a day, at the start of Morning and of Evening, it posts new commissions. Each commission stays up for 2 to 4 postings (one to two days) and then lapses; each posting takes down the ones whose time is up and fills every empty slot, so the board changes a little at each posting and an order you're working toward doesn't vanish at once. The board shows when each one comes down. There is no reroll (removed 2026-11-30): an order you won't fill simply lapses.

**Board layout and Make (2026-12-14).** Orders you can hand in now sit at the top (then specials, bounties and rushes), and with two or more ready a Deliver all ready button hands them all in. Each order shows its pay and about how many crowns an hour of work it pays: the reward over the item's work from scratch (itemValueSeconds), rounded to tens above 100. A short order shows its count in red; an order a trader will hand in while you're away says so. A full purse says so at the top, since it greys out every Deliver. One strip at the top has the time to the next posting, the slots and the morning's net ("New in 8 min · 3 slots · +80 a day") with Deliver all beside it; the full ledger is folded at the foot. Each order fits on two lines on a phone, with its tag at the start of the second and the rate as "360/h" (streamlined 2026-12-15).

A short order you could make from scratch has a **Make** button in place of Deliver. Make gathers and makes what's missing, one step at a time, using the same plan as a hireling's make job (engine.ts planMake), but only as much as the order needs and from any spot you can reach. When you have enough it hands the order in and goes back to the job you were on (idle if you had none). If the order comes down first you keep what you made; if your purse is full the items wait in the Storehouse. Picking a job yourself, or Stop, ends it. It doesn't show for bounties, or for things that only drop.

**Make what's missing (2026-12-14).** Builds and upgrades get the same button under their cost: Camp buildings and their levels, tools, packs, carts, Fertilised beds, Workshop levels, a new plot, town projects, outposts and their levels, the Inn, Treasury, Strongroom and the Training yard. It gathers and makes every material you're short of, builds the thing once you have them all (goals.ts runs the build's own action), and goes back to your old job. It shows only when materials are all that's in the way: not while a level or an earlier build is missing, not while you're short of crowns (crowns can't be made), and not when a material only drops or more is needed than the Storehouse holds. The current age project's button also sits at the top of the Work tab, above the nudges ("Make what's missing for the blast furnace"). Since 2026-12-16 every upgrade has it: Storehouse levels, storage buildings, fittings, tool levels, tackle and fishing tools, Works, research, rings, pack straps, the overflow altar and pelt-lined tents as well.

**Assign (2026-12-16; called Get it made for its first two versions).** On builds and upgrades, Make what's missing and Hand to… are now one button, Assign. It opens a sheet that lists you and every hireling, with what each is doing or why they can't take it on. For anything with levels (core/levels.ts) the sheet also asks how many, up to 10, and shows what they take together. Whoever makes it builds one level after another and then goes back to their job. Only the next level's materials are held. They stop early, and the log says why, if the next level needs a skill level, crowns or a material that's out of reach. Building a level yourself moves them on to the next one. The board keeps its Make and Hand to buttons.

**Held for a Make (2026-12-16).** While you or a hireling work on an order or a build, everything it needs is held (engine.ts `held`). The crew's trades, the Works, traders, acolytes, crew meals, the cooking fire and other Makes use only what's left over, and the crew's trades restock the held amount on top of what they keep. What a hireling holds is out of bounds for you too, in crafting and in other builds: the cost says "(held)" and Stop frees it. The build or order itself can always use its own materials, and building it by hand ends the Make. When two Makes need the same thing, the one started first has first call, so they finish one after the other. Your own Make holds things from the crew, not from you.

**Time left on a Make (2026-12-15).** A Make, yours or a hireling's, says about how long it has left on the job panel, the board and the hireling's card. It comes from running a copy of the game up to 12 hours ahead, again every minute (core/skillinfo.ts makeEtas). It warns when the order will come down first or something will run short.

**Assign, crops (2026-12-16).** Assign works for anything that takes crops, however far back (flax for the cord in a net). It borrows as many plots as the crop needs, or fewer if you pick fewer: those already growing it count first, then empty plots, then those due for picking soonest. Nothing growing is pulled up. A hireling uses their own plots and unassigned ones, you the unassigned ones. Whoever is making it sows first, makes everything else, then does their own job while the crop grows, and comes back when there's something to pick. The materials stay held all that time. Each plot goes back to the crop picked for it, and one left empty is sown again. Picking another job yourself while it waits doesn't end it; its Stop does. It isn't offered without the Farm, the Farming level, a good enough hoe or a plot to use (core/makecrops.ts).

**Giving a hireling an order (2026-12-14; part of Assign since 2026-12-16).** On the board, Assign sits under Deliver and replaces Make and Hand to…. Its sheet lists you and every hireling, and gives the job to whoever you pick. They put their own job aside (it waits where it was), make it the same way, hand the order in or build the thing, then pick their job up again. They work at their usual rate and are paid as usual; the crowns from an order are yours. Like their other jobs, they won't go past a boss you haven't beaten, so a hireling can only be picked when the crew can make all of it. One maker per order or build: you, or one hireling. Their card says what they're making, and the row shows their name with a Stop.

- Commissions only ask for finished goods you've already made at least once: planks, parts and gear. Raw items and bars are never sold. Newer items are a little more likely, and anything you hold at least one typical order of is 1.5 times as likely (2026-12-04), so a pile of something finds a buyer a little sooner.
- Each commission asks for about 10 to 30 minutes of work and pays a 25% premium over the items' value.
- Orders grow 25% with each age you reach (compounding): 10 to 30 minutes in the Bronze age, about 16 to 47 in the Steel age, about 48 to 143 in the Orichalcum age. More pieces at once, and a bigger payout for each order.
- **Item value** is the seconds of work that went in: raw items at their gathering time over 85% efficiency, plus every crafting step. One crown is 10 seconds of work, so a Bronze sword is worth about 38 crowns and a commission for 3 of them pays about 140.
- Delivering is instant from the Storehouse. An empty slot stays empty until the next posting.
- The board starts with 2 slots.

**Orders slow down while you're away (2026-12-02).** During time away the board's timers run at half speed: a normal order (2 to 4 postings, 20 to 40 real minutes) lasts 40 to 80 minutes of time away, and bounties and special orders (6 and 14 postings) usually survive a few hours. So you come back to mostly recent orders, and every order up then has at least two postings (10 minutes) left from your return, but leaving the game idle never stacks up a full board of long-lived orders: older ones still come down. Before this, most "missed" orders in the test data had come and gone while players were away (fully pausing the timers was tried and dropped for that reason).

**Inn costs (2026-12-02).** A material ladder tied to the Inn's Construction gate: stone, then cut stone (level 7) and firebricks (13); softwood, then hardwood (4), teak (10), yew (13) and ironwood (17); nails from level 2 (slot 2 needs level 3 in the Iron age), then hinges (4), gears (7), bearings (10), springs (12), plates (15) and sigils (17). Crowns grow 30% a level: about 250 at level 3, 2,000 at 11 and 17,000 at 19. The Inn stops at level 20.

**The Inn** (Construction) is where the board is upgraded. Inn levels 1, 3, 6 and 10 each add a commission slot (changed 2026-12-01 from every level to 6, which gave 7 slots by the Steel age: now 3, 4, 5 and 6 slots, plus 1 from the Harbour) and 6 minutes of offline time (as in Storage and offline). Building it costs 25 planks and 25 stone and no crowns; level n after that costs `ceil(25 × 1.15^n)` planks and stone, nails from level 2, `ceil(40 × 1.15^n)` crowns, and needs Construction `1 + 4n`.

**Passive income.** Two small sources, both earned and both capped by the offline limit like everything else:

- **The Inn's taproom** pays 2 crowns per in-game day per Inn level, each Morning (6 a real hour at level 1, 18 at level 3). Inn levels cost crowns, so each one pays itself back in about 8 to 10 hours, and the taproom covers part of a hireling's wage when you stop selling for a while.
- **Trader duty (reworked 2026-12-03; was a market stall selling from a sell list).** After Regular Supplier (25 commissions), any hireling can be put on Trader duty instead of a job. At each posting (Morning and Evening):
  - **Orders while you're away:** they hand in any order your Storehouse already covers, at full price (their wage is their pay), in the categories you've ticked on a trader's card: Gear, Jewellery, Food, Parts, Materials. Gear and Jewellery start ticked; the rest go into other things, so they start off. Bounties and special orders stay yours, and while you're playing, handing in orders is yours too.
  - **Full stores:** each trader takes one pack (20) from the fullest full raw store to market and sells it at plain value, keeping 40% (30% once the Market Hall is built). Only full stores, so they never sell what you're saving; it turns gathering that would be lost into crowns.
  - The ledger shows both lines, and each Morning the log says what was sold from full stores the day before. The sell list and the stall's daily budget are gone.
  - **Why:** the stall sold goods at 60% of plain value, so tapping Deliver yourself always paid better and nobody used it. Now it covers the two gaps: orders that come and go while you're away, and gathering lost to full stores.
- Simulated (`tests/hireling-sim.test.ts`, 200 hours, hireling 2 on Trader duty from Regular Supplier, no time away): selling from full stores earns 6,500 to 7,500 crowns over the run (about 50 an hour, the old stall made 8,100 to 8,600). The sim doesn't go away, so orders filled while away aren't in it; the first trader design, which filled orders all the time, swung income by +8% to +90%, which is why it only fills them while you're away, and only from categories you tick.

**Converting older saves (2026-12-06).** The changes of 2026-12-06 move several walls, so each older save is converted once when it loads (state.ts `convertSave`, plus the Workshop and craft-efficiency steps in `deserialize`). The rule: nothing you had is taken away, nothing you'd earned gets weaker, and the new walls start from your next age, not the one you're in. One log line lists what changed for your save.

| Change | What an older save gets | Why it's fair |
|---|---|---|
| Builds paid all at once | Anything put in toward a project or outpost comes back to the Storehouse and the purse | You keep every item and crown |
| The purse (3,000 crowns) | The Treasury starts at the lowest level that holds your crowns half as much again, free | No crowns lost, and the board isn't locked by a full purse |
| Roads cut 1% of what's left | Extra levels so trips are at least as short as before (25 becomes 29) | The effect never drops |
| Levels 80 to 99 take more XP (2026-12-19) | Each skill and attribute keeps its level and its progress | Nobody loses a level; Legacy for that run is the same |
| Roads are part of outposts (2026-12-19) | Crowns and bearings spent on roads come back | Nothing is lost; trips are shorter by your outpost levels instead |
| Workshop: 20 levels of +1% | Half your levels, rounded up | The same bonus or a little more |
| Craft efficiency books | Every book your levels already reach | You keep crafting at the ratios you had |
| River bridge: 600 stone in one go | If you're in the Steel age, 400 of it counts as paid: you still need only 200 | The wall arrives with your next age, not mid-quest |
| Island ferry: 500 hardwood logs | If you're in the Titanium age, the logs count as paid | The same |
| Building and Storehouse level recipes | Your levels stay; only the next level's price changes | Levels are never taken away |

**The purse and the Treasury (2026-12-06).** Crowns have a cap, like Kittens' gold. The purse holds 3,000 crowns to start, and each Treasury level lets it hold 25% more (`3,000 × 1.25^level`). Crowns past it are lost (counted in the stats), and a commission can't be handed in while the purse is full; crowns you already held above it when this came in are kept. The Treasury opens in the Iron age (Construction 10 to build, none to level) on Town's Upgrades tab, and each level costs 40 stone, 5 iron bars and 20 softwood planks, ×1.15 a level. Higher levels add precious things with few other uses (2026-12-16): 3 silver bars from level 6, 2 gold bars from level 11 and a cut emerald from level 16, growing 6% a level from there. Gold and emeralds are never asked for before the river bridge, as both come from past it. The age projects set the pace: the ferry's 3,000 fits a new purse, the high pass's 8,000 needs about level 5, the ash road's 15,000 level 8, and the Masterwork's 100,000 level 16. The header shows crowns and what the purse holds ("1,250 / 3,000"), red when it's full.

**Town monuments (2026-12-15).** A repeatable build on Town's Upgrades tab, for old goods that pile up (simulated 260-hour games ended with 7,300 bronze bars). Five in each metal from Bronze to Mithril, 30 in all, and a metal opens once you're two ages past it. Each makes all work 0.2% faster (added to the town's other speed bonuses), gives 0.2% more XP in every skill (added to Learning, the Scholar's Ring and rites) and makes commissions and bounties pay 0.2% more (added to Ledgers and fair days), as a grander town draws better customers. All 30 give 6% of each. The first in a metal costs bars, 60 planks of that metal's tool wood and 60 bricks, each 15% more for the next in that metal. The bars halve each metal, because each bar takes about twice the work of the last: 200 bronze, 100 iron, 50 steel, 25 titanium, 13 cobalt, 7 mithril. That's 2.4 hours of base work for the first and about 13 for the last, so they're for surplus, not for rushing. Each gives 20 actions of Construction XP. They're part of the run and go at retirement.

**Paying for builds (2026-12-06).** Every town project and outpost is paid all at once with its Build button: crowns, made goods and raw items together, so you have to hold it all and raw items have to fit in the Storehouse. (From 2026-12-01 to 2026-12-06 you could Put in crowns and materials bit by bit; old saves got what they had put in back.) The board still leaves alone whatever the current age project needs while filling an order would leave you short of it, which was the other reason to put things in early.

**Town projects.** The main crown sink between the Steel and Titanium ages: large, one-time builds paid in crowns and materials, each adding something permanent to the town. They never add a percentage bonus, except the area builds below (decided 2026-12-01).

| Project | Cost | Construction | What it gives |
|---|---|---|---|
| Trophy Hall | 1,000 crowns, 40 planks, 80 stone, 20 bricks | 5 | Display each metal's full gear set (1,000 crowns and the four pieces per set). Cosmetic: a record of what you've earned. |
| Market Hall | 1,500 crowns, 60 planks, 100 stone, 30 nails, 40 bricks | 10 | Every Morning one extra commission is posted as a rush order: 1.5× reward, gone at Evening, even over time away. Only one rush order is up at a time (2026-12-03). |
| River Bridge | 2,000 crowns, 60 hardwood planks, 30 hinges, 60 nails, 150 stone | 15 | Opens the Saltreach (area 4 and beyond), where Titanium ore is. Mining 30 is still needed. |
| Bunkhouse | 3,000 crowns, 40 hardwood planks, 24 hinges, 30 firebricks, 100 stone | 20 | Opens hireling slot 3. Slots 4 and 5 come from two more projects, the Bunkhouse extension (teak) and the yew wing. |

**Area builds (added 2026-12-01).** One smaller build in each area, on the Town tab with the other projects, about a quarter of that age's project. Each shows once you've found the area's main resource. Every one does the same small thing: **gathering in that area is 10% faster and trips there are 10% shorter**, for you and your hirelings (the trip cut adds to research, the diary and outposts). Cut stone comes in from Valley Head on.

| Area | Build | Cost | Construction |
|---|---|---|---|
| Kettle Hollow | Quarry steps | 50 crowns, 30 planks, 30 nails, 40 stone | 3 |
| Greyback Hills | The hill track | 150 crowns, 8 bronze bars, 40 planks, 20 nails, 60 stone | 8 |
| Valley Head | The coal chute | 500 crowns, 12 iron bars, 40 nails, 30 cut stone, 40 planks | 15 |
| The Saltreach | The cliff hoist | 800 crowns, 12 steel bars, 20 cord, 40 cut stone, 30 hardwood planks | 20 |
| Bluewater Isle | The teak slipway | 1,500 crowns, 12 titanium bars, 40 teak planks, 50 cut stone, 20 gears | 28 |
| Mistmere | The lake jetty | 3,000 crowns, 12 cobalt bars, 40 yew planks, 60 cut stone, 20 bearings | 40 |
| The Ashen Steps | Vent covers | 5,000 crowns, 12 mithril bars, 40 firebricks, 80 cut stone, 20 springs | 50 |
| Hollowcrown | Rope walks | 7,000 crowns, 8 adamantine bars, 40 ironwood planks, 60 cord, 20 plates | 60 |
| Emberfall | The harbour crane | 10,000 crowns, 10 adamantine bars, 120 cut stone, 30 plates, 40 ironwood planks | 70 |
| The Last Seam | Shaft props | 20,000 crowns, 2 orichalcum bars, 80 ironwood planks, 150 cut stone, 10 sigils | 80 |

- **Inn levels past 6** keep adding taproom income and offline time, but no more board slots.
- Simulated through Titanium with charcoal and coal fuels (`tests/hireling-sim.test.ts`, 200 hours, five runs): Woodcutting 20 at hour 36 to 40, Mining 30 at 63 to 83, the Bridge at 69 to 89, the Titanium trial at 94 to 117, the Bunkhouse at 102 to 146 and the third hireling at 111 to 193. Players spend 7,500 to 11,500 crowns on projects and trophies. The first draft's costs (2,500, 4,000 and 5,000 crowns, and a 5,000 fee for slot 3) held the Bridge back to hour 128 or later; charcoal then cut early income about 20%, so the Bridge went to 2,000 and the Bunkhouse to 3,000.

**What crowns pay for.** Services, never goods:

- **Hireling wages (the main sink).** A hiring fee per hireling and a daily wage; see Hirelings, Leadership and achievements.
- **The Inn:** board slots and offline time, as above.
- **Town projects,** as above.
- **Later:** land deeds for farm beds (on top of their materials), Waystation fees, more cosmetics and titles.
- **Never:** materials, items, XP, or speed multipliers. The one exception is the area builds (decided 2026-12-01): their crowns pay for the work, and each gives its own area a small speed and trip bonus.

Commissions are also where surplus gear goes, which keeps the Bronze swords from training Smithing from piling up.

## Hirelings, Leadership and achievements

Hirelings are the game's parallel income: you still do one job at a time, and each hireling does one more. You can have up to 5 regular hirelings, plus up to 3 earned bonus hirelings late in the game. Every hireling slot is locked behind three gates at once (an achievement, a Leadership level and a crown fee), and the gates are tuned so that **crowns bind first, Leadership binds in the middle and achievements bind at the end.**

**Unlocking hireling slots**

| Slot | Achievement | Leadership | Hiring fee | Lodging | Expected around |
|---|---|---|---|---|---|
| 1 | First Deal (deliver a commission) | 2 | 400 crowns | Inn level 1 | Late Bronze age (about hour 8 to 12) |
| 2 | Steel age (the Blast Furnace) | 12 | 1,000 crowns | Inn level 3 | Steel age (about hour 29 to 36) |
| 3 | Titanium age (the river bridge; was the island ferry until 2026-12-02) | 30 | 2,000 crowns (3,000 until 2026-12-06: with the Bunkhouse and the ferry the age asked for 9,000 crowns against a 3,000 purse) | Bunkhouse | Titanium age (about hour 71 to 113 in the sim; the ferry then lands about 12 hours later, 109 to 144, because the fee and wage come first) |
| 4 | Mithril age (Stabilise the high pass) | 50 | 8,000 crowns (was 12,000 until 2026-12-18) | Bunkhouse extension | about hour 333 in the sim (Regular, 12 first runs; 456 at 12,000) |
| 5 | The Adamantine age (the Mithril quest) | 70 | 25,000 crowns | The Bunkhouse yew wing (12,000 crowns, 60 yew planks, 30 springs, 60 firebricks, 40 teak planks; Construction 45; added 2026-11-29, since a third Bunkhouse level never existed) | Adamantine |

- **Why crowns bind early.** Leadership 2 takes 150 XP, which your first commission plus the First Deal and Builder achievements cover. The first fee is 400 crowns, which takes about 3 to 8 hours of commissions to save, so the first hireling is a savings goal.
- **Why Leadership binds later.** Income grows with every hireling you add, while Leadership needs about 2,400, 14,300, 67,000 and 292,000 XP for levels 12, 30, 50 and 70.
- When all three gates are met and you have the crowns for the fee, an applicant appears at the Inn with a name and a line of backstory (flavor only, since hirelings have no levels). Paying the fee hires them. If your crowns drop below the fee, they wait out of sight until you have it again (2026-12-03). Turning one away is free, and a new applicant comes at the next Morning.
- Slots 1 and 2 lodge at the Inn. The Bunkhouse (Titanium age, as in Skills and unlocks) is needed from slot 3 and gets a level per extra slot.

**Bonus hirelings (earned, never bought).** On top of the 5 regular slots, a few hirelings come only from rare, one-time accomplishments. Each arrives with a moment in the log and a line of story, costs no hiring fee, and is different from a regular hireling. **Up to 3 bonus hirelings can work at once**; you can earn more than 3 and choose who works from the Bunkhouse roster, which keeps the late-game crew at 8 at most.

| Bonus hireling | How you earn it | What's different |
|---|---|---|
| Veteran (up to 3) | Your 1st, 3rd and 5th ascension: someone from your last run stays on | Survives every future ascension. Works any job at a fixed 30%, regardless of Leadership. |
| Guild Specialist | Finish the Guild contract (below) | Works one skill of your choice at 50% of your speed, nothing else. |
| Master's Apprentice | Get your first skill to 99 (the Master achievement) | Works only that skill, at 40%, and never needs paying. |

- **The Guild contract** is a one-time chain that appears after Trusted Name (250 commissions). It's five escalating orders posted one at a time, each needing goods from a higher metal than the last, with no deadline. Skipping one doesn't fail the chain; it just waits.
- **Wages:** Veterans and Specialists are paid like regular hirelings. The Apprentice is paid in experience, so is free.
- **Why these feel earned:** each takes tens to hundreds of hours, each marks a real milestone (a run, a reputation, a mastery), and none can be bought or rushed.
- **Pacing:** all three sources open after the slot 5 era (Trusted Name, a 99, or an ascension), so the pre-ascension tables are unchanged. With 5 regular hirelings at 30% plus 3 bonus at 30 to 50%, a full crew makes about 3.7× your solo output (1 + 5 × 0.3 + 0.3 + 0.5 + 0.4) instead of 2.5×, which only shortens post-ascension runs. The ascension columns should be re-run with veterans included before they're final.

**What hirelings do**

- Any gathering or refining job you've unlocked: mining, woodcutting, fishing, harvesting, smelting, sawing, forging parts and gear, cooking, brewing. They can't enchant, build or deliver commissions; those stay yours.
- **Rate:** `20% + 0.1 × Leadership + 1 × Mentors level` of your speed (Mentors: a point a level since 2026-12-06) (at most 39.8%, with 40% as a safety cap). They use your tools at your current tier, and Workshop Tool Racks add speed.
- **Hauling:** gatherers carry 20 (a hired satchel) plus Workshop Harnesses, and walk the same trips as you, so outposts and waystations help them too. Carts are what make several hirelings efficient late.
- **No levels:** they never get the yield bonus from skill levels, and they train none of your skills. Their work trains Leadership instead.
- **Offline:** they work while you're away, up to the same offline limit as you.

**Your own job picker (2026-11-29).** The current-job panel and the phone top bar have a Change button (Pick a job when idle) that opens the same sheet as the hireling picker: a tab per skill, and a row for each job you can do now with about how much XP an hour it gives (from a short run on a copy of the game). The skill pages stay for the detail. A hireling's card shows Plots only when their job grows something, or they have plots to hand back. The hireling picker has two tabs (2026-12-14) and always opens on Trades. Tasks holds the tab per skill.

**Trades (2026-12-14, `src/core/trades.ts`).** A hireling takes a trade and keeps everything in it stocked. There are seven for five slots, so what to go without is the choice. One job only is still there. Two hirelings may share a trade and take different items. Trades are offered from the first hireling, and work 10% slower than one job (changing tools and stations).

| Trade | Keeps stocked | Perk at full (`src/core/perks.ts`) |
|---|---|---|
| **Gatherer** | Ore, stone, clay, coal and logs. Makes nothing | Your gathering trips are 5% shorter |
| **Smith** | Bars, charcoal and parts. Uses your ore first and mines when it runs short | Your smithing is 5% faster |
| **Builder** | Planks, bricks, firebricks and cut stone. Uses your logs, clay and stone first | Your sawing and stonework are 5% faster |
| **Cook** | Crops, fish and meals | Meals last the crew 10% longer |
| **Crafter** | Cord, rope and leather, then lures and jewellery if you ask | Your pack holds 5% more |
| **Herbalist** | Herbs and potion doses | The crew gets half of your Haste and Harvest potions |
| **Acolyte** (2026-12-15) | Nothing: tends the altar | Overflow is worth half as much again, as mana and enchantment |
| **Trader** | Fills orders while you're away and sells from full stores | They sell for 5% more |

- **Perks** start at nothing, take 24 hours of work in the trade to fill, and fade ten times faster in any other job. They count only while the hireling is in the trade and paid, and two hirelings in one trade don't add up.
- **A smith or builder doesn't stock raw materials.** They fetch enough for their next batch when your store runs short, so a gatherer is the one who keeps the raw stores full.
- **Turns.** A hireling stays on an item until it's stocked or for an hour, then every other short item of that priority gets a turn before it gets another. Without this a gatherer stayed on coal for as long as a smith burned it. A maker short of two things fetches the one no gatherer is already out for.

- **The Order Book (2026-12-14, research, 2,500 crowns, 60 planks and 40 nails, after Ledgers and once the foreman's office is built).** With a trader at work, a switch on the trader's card (off at first) lets hirelings in a trade make goods for the Board's orders. It uses the categories the trader fills. The hireling whose trade makes the item does it, only as many as the orders ask for, and only if they can finish before the order comes down. They use what's in the Storehouse above half the amount you keep, and never gather for an order. Anything made from something you've set no amount for is left to you: the newest metal's bars, silver, gold and cut gems. So are bounties and special orders. High priority items that are short come first. The trader hands the goods in while you're away, as before. Measured on the Steel-age test save (a trader, a smith and a gatherer, 24 hours away, 8 seeds): orders paid 4,192 crowns with it on against 175 with it off, and iron bars left fell from 365 to 136. In the pacing sim, whose player is always there and fills orders too, the Titanium trial came at 232 h against 206 h with a trader alone and 176 h with no trader (measured at 1,500 crowns).
- **Amounts.** Each item has an amount to keep: a full store for raw materials, 100 for made goods, 20 for a meal, and none (left to you) for gear, jewellery, gems, potions, lures, silver and gold bars, and the metal of the age you're in. You can change any of them, from the Crew tab or from Storage.
- **The Storage page (2026-12-16).** It shows amounts only, with a thin bar under each item that fills toward the amount you keep (toward the store's cap when you keep none): orange at a full store, red below half the amount. Each store's cap is shown once at the top with how many of its items are full, and leads to its upgrade. Under that is what's held for a Make that you don't have enough of. Keep amounts and priorities are in the sheet a tap opens, and each section has one that sets all its raw items (none, half or full) or all its made ones (0, 20, 50, 100 or 250) at once.
- **Priority.** High, medium (the default) or low. High items are worked on first, then whatever is at the lowest share of its amount (exact ties go raw materials first, then roughly lowest tier first). An item counts as short again below 90%.
- **Reserve.** Making one thing never takes another below half its amount. Crops and drops have no reserve. With everything stocked they carry on making goods, lowest share first.
- **Crops first.** A cook (or anyone with plots who needs a crop) harvests and replants the moment a plot is ripe or empty. They break off cooking, and turn for home from a fishing trip with what they have. (Tried 2026-12-14: waiting up to half an hour so plots ripen together. With 6 plots that meant 41 farm visits in 4 days instead of 187, but 12% fewer crops for 5% more fish: one hireling works the plots in turn, so a bunch waits on itself.)
- **What they sow.** In plots you haven't given to anyone, whatever crop you chose. In their own plots each trade grows only its own crops: a cook food crops, a crafter flax and hemp, a herbalist herbs. First the crops their goods are using, then the rest of their kind, the lowest first and counting what's already growing. (Until 2026-12-14 a cook grew for the whole crew, so a cook's plots went to a crafter's flax and hemp.)
- **Other trades' goods.** Before the Foreman's Office they use what the Storehouse has to spare. With it they fetch it themselves.
- **Bosses.** From the Saltreach on, nothing in an area is worked on until its boss is beaten, for trades and Works alike.
- **Pacing (8 seeds, with perks, turns and the research tree).** Against the sim's hand-picked jobs, trades reach the Titanium trial at 175.7 hours against 200.9 without food, and 167.6 against 197.0 with it (13 to 15% sooner). The third hireling comes 11 to 19 hours sooner, and crowns earned by hour 260 rise 46 to 61%. The research tree made hand-picked runs 6 to 9 hours longer, and trade runs 1 to 12 hours shorter.

**Make jobs and the Foreman's Office (changed 2026-11-29).** Before the office, a hireling works the one step you pick (smelt bronze bars, burn charcoal) and stops when its inputs run out. **The Foreman's Office** is a small town project at Leadership 10 (600 crowns, 60 planks, 40 bricks, 40 rivets, Construction 5). Once it's built, every cooking and crafting job in the job picker is a **make job**: the hireling works back from the product and does whichever step is short, ore to bars, logs to charcoal and planks, bars to parts and gear, until the stock you set. When there's nothing to make (waiting on crops or drops, or the stock is reached), the hireling tops up the product's raw inputs instead, the emptiest store first (fish and fuel for a cook, ore and logs for a smith), and stands idle only once every one is full (added 2026-11-30). The kitchen hand does the same with fish and fuel.

| Job | Stops at (default; change it on the crew card) |
|---|---|
| Bars and parts | 100 |
| Planks | 200 |
| Gear | 5 |
| Dishes | 50 |
| Kitchen hand (needs the Kitchen) | about a day of meals for the crew (20 + 10 per hireling) |

- There's no slowdown any more: a make job is just how hirelings work once there's a foreman. (Chains used to work 10% slower.)
- A make job waits, rather than stalls, when something it needs can only be found, not made: a gem that only drops, or a locked recipe.
- The old Smelter and Sawyer chains load as make jobs (bars and planks), and a save that had any chain running counts the office as built.
- Tested (`tests/chains.test.ts`): with plentiful inputs a make job matches a specialist's pace. From nothing, a hireling makes five bronze swords (ore, logs, charcoal, bars, swords) and stops. Over 24 hours with check-ins every 2 hours, a make job beats reassigning by hand.
- With a Kitchen hand feeding the crew, the 8-seed food comparison matches doing it yourself (Titanium trial 110.9 hours, third hireling 171.3, against 106.8 and 172.7) without spending your own time, at the cost of that hireling's mining.

**Wages and upkeep**

- **Wage:** 30% of the crown value of a day of their work. Item values are set by work time, so this is about 7 crowns per in-game day at the base 20% rate (11 while they eat at the Inn), rising with their rate as Leadership and Mentors grow. A hireling's output is worth about 3× their wage, but only if you turn it into goods the board wants: in the simulation, early wages take about 40% of commission income.
- **Skilled work costs more (2026-11-28; averaged since 2026-12-14):** the wage rises 1.2× per tier of the work, billed each Morning at the average of the day by time, so half a day on tier 3 and half on tier 1 costs 1.22× (it was the best job of the day, which billed a whole day of titanium for a minute of it). Resting doesn't count: a Steel smelter costs 1.44× a pine chopper, a Titanium miner 1.73×. Switching someone to cheap work just before Morning barely helps. Chains bill at the step they're on, and traders and idle hirelings at tier 1. The crew card shows today's wage. In the 200-hour sim this cut unspent crowns at hour 200 from 18,000–26,000 to 5,700–19,000, moved the third hireling about 3 to 8 hours later (about 92 hours on average without food, 87 with), and made feeding hirelings worth more (meals now save about 8,000 crowns over a run, up from 5,400).
- **Board and meals:** until you have a Kitchen, hirelings eat at the Inn and their wage is 1.5×. After the Kitchen, each eats your best dish, and one dish keeps them fed for 2 in-game days at the base wage.
- **Fed hirelings work faster:** +4 points of rate, +2 more per dish tier above the first (Shrimp Hash +4, Shrimp Dumplings +6, salmon dishes +8, tomato dishes +10), inside the 40% cap. Wages are set from the unfed rate, so the bonus is pure gain. This is what makes food worth doing before Combat without making it required: skip it and hirelings simply eat at the Inn.
- **Managing food well pays more:** a meal that differs from the hireling's last one adds +2 points (a varied diet), so growing two crops and cooking two dishes is worth it; hirelings pick a different dish when they can. Fed hirelings also earn 50% more Leadership XP (a well-fed crew follows you better), and commissions for dishes pay a 1.6× premium instead of 1.25×.
- **Resting at a full Storehouse (balance review 2026-11-28):** a gathering hireling whose item's pool is full stays home instead of walking out ("Lio sits down: the Storehouse has no room for more coal."). Their card says "Resting: no room for more coal", and they earn no Leadership while resting but are still paid. Reassigning them switches them straight away. In the 200-hour sim, raw items lost to full storehouses fell from 17,000–36,000 to about 6,000–10,000, mostly ore and timber from your own trips. The cost is less surplus ore: 5 of 9 runs reach the Cobalt trial by hour 200, down from 8 of 9, because the scripted player moves resting hirelings around clumsily.
- **Rate soft cap:** a hireling's work rate counts in full up to 40%. Anything above counts half, and it never passes 60%, so stacking food, levels, Leadership, Mentors, research and diaries can lift a strong crew past 40% but nowhere near your own speed.
- **Titles:** each hireling has a title from their level and their current job (2026-12-04; it was the work they've done most, which lagged for days after a change), or the work they've done most when they have no job: Green (levels 1–4), Steady (5–9), Seasoned (10–14), Veteran (15–19) or Master (20+), plus miner, woodcutter, angler, farmhand, smith, sawyer, crafter, brewer, cook or trader. For example, "Seasoned miner".
- **Works page (2026-12-15):** each works has a card like a hireling's: a badge with one ring piece for each thing it makes (how near its stock is to what you keep), its status, its level and how much it makes an hour. Built ones come first. On a phone each is one row you tap to open.
- **Their work teaches you (2026-12-15):** you get 25% of the XP a hireling's work would give you, in the same skill (gathering, farming, cooking, smelting, crafting and the rest). Before, they gave only Leadership XP, so a skill you had handed over stopped levelling, and since a hireling can only make what your own level has unlocked, their work stopped improving too. At 30 to 40% of your speed, one hireling is worth 8 to 10% of doing it yourself. Your XP bonuses count. They give no Strength or Agility, traders give no skill XP, and Works still give none. Each card shows the XP an hour, a skill's details count the crew's share, and the job picker rates only your own work. Sim (8 seeds, food runs, 260 hours): the Steel trial moves by 3 hours or less, and the Titanium trial comes about 4% sooner (200 to 192 h with hand-picked jobs, 172 to 164 h with trades). With trades, Fishing ends at 15 instead of 6 and Farming at 30 instead of 21. With hand-picked jobs hireling 3 came later (83 to 106 h on average, one seed at 204 h); with trades it didn't move (74 to 75 h). The ages after Titanium are not measured: both late-game bots get stuck with or without this change.
- **Hireling levels (2026-11-28):** each hireling has one level, from the hours they've actually worked (resting doesn't count). Level n to n + 1 takes 2 × 1.2^(n − 1) hours: 2 h, then 2.4 h, about 10 h by level 10 and 64 h by level 20. So it soft-caps: level 10 takes about 42 hours of work in all, level 20 about 370. Each level adds half a point of work rate (under the rate soft cap), so a level-20 veteran works about 10 points faster than a new hire. Wages don't rise with level. The crew card shows the level and a progress bar, and the log says "Lio is getting the hang of things." on each level. This makes keeping a hireling through retirement worth more. **Harder work teaches more (2026-12-02):** each hour counts 5% more for each job tier above the first (the tier that sets wages), so Bronze-level work counts 1×, Titanium-level 1.15× and top-tier work 1.45×. A crew kept on late-game work gains about one or two levels more in a run than the same hours on early work.
- Wages are paid automatically each Morning. If you can't pay, that hireling stops working until the next Morning you can (or until you pay by hand). They never leave and you never go into debt.

**Leadership** (the attribute, 1 to 99, on the usual XP curve) gains XP from:

- Each hireling-hour of work: 30 × xpPerAction(tier of their job). That is about 56 XP an hour in the Bronze age and 940 at Cobalt, so later ages level it much faster.
- Commissions: 0.75 XP per crown earned. This is what gets you to Leadership 2 for the first hireling.
- Achievements: a lump of XP each (below).

Each level adds +0.1 points to every hireling's rate (+9.8 at 99), and Leadership also gates slots 2 to 5.

**Achievements** are one-time milestones shown in their own tab, with progress bars. Each gives Leadership XP, and some gate hireling slots or later content. The first set:

| Achievement | Goal | Leadership XP |
|---|---|---|
| First Deal | Deliver a commission | 50 |
| Regular Supplier | Deliver 25 commissions | 300 |
| Trusted Name | Deliver 250 commissions | 3,000 |
| Iron age, Steel age, … | Build each age's project | 100 × 2^(rung − 1) |
| Builder | Build the Inn | 50 |
| Sawyer | Saw 1,000 planks | 200 |
| Long Haul | Walk 1,000 trips | 300 |
| Apprentice | Total level 100 | 200 |
| Journeyman | Five skills at 50 | 5,000 |
| Master | Any skill at 99 | 20,000 |
| Employer | Hire your first hireling | 100 |
| Full House | Have 5 hirelings | 10,000 |
| Guild Partner | Finish the Guild contract (earns the Guild Specialist) | 15,000 |
| Year One | Reach Year 2 on the calendar | 500 |

**Simulation** (`tests/hireling-sim.test.ts`, which plays the real game rules with a scripted player who checks the board about every 1.5 hours, over three seeds): the first hireling is hired at hour 8 to 12, 3 to 8 hours after its other gates, so crowns bind. With the Inn taproom the second lands at hour 32 to 37 (28 to 38 before it): the Iron trial comes around hour 15 and Inn 3 around hour 22 to 25, then Leadership 12 binds in two of the three seeds and the fee in the third. That run tuned slot 1's fee from 600 to 400, slot 2 from Leadership 15 and 2,000 crowns to Leadership 12 and 1,000, commission Leadership XP from 0.5 to 0.75 per crown, and hireling-hour XP from 20 to 30 actions. Slots 3 to 5 need later ages and aren't simulated yet.

## Farming, Herblore, Cooking and HP

**Names (2026-11-29):** in the game the Plot building is called **the Farm**, and its beds are **plots** ("Plot 4", "Dig a new plot"). This doc still says Plot and beds in older notes.

**The Firepit (2026-11-29).** Fishing used to arrive an age before Cooking (the Dock in the Iron age, the Kitchen in the Steel age), so early fish had no use. The **Firepit** (30 stone, 10 clay, 20 softwood logs, after the Dock) opens Cooking with **grilled fish**: one fish serving and a log, no crop. It's plainer than a dish: it heals the fish part only (4 for grilled shrimp against 6 for crispy shrimp hash; whole numbers, see Cooking), and burns 15 points more often than a kitchen (capped at 60%), until it stops burning 20 levels above the dish like any other. Its XP per attempt is the same as a kitchen dish of its level (it was half at first, which with the extra burns left early Cooking at about a fifth of a gathering skill's XP an hour). Hirelings don't count it as a meal. Grilled shrimp is Cooking 1, grilled salmon 12 (20 until 2026-12-03: salmon comes at Fishing 20 and sat unused while Cooking caught up) and grilled tuna 40. The Kitchen can grill too, then adds proper dishes. **Shrimp hash is Cooking 5 with 25% more XP (changed 2026-11-30 from Cooking 1)**: before, hash was the only dish from 1 to 15 and its fixed XP made that stretch 5.2 hours of cooking; grilling to 5 and then hash makes it about 3.7 (grilled shrimp also gives 25% more XP, so 1 to 5 takes under an hour). Until you reach Cooking 5, a kitchen hand can't make hash either, so the crew eats at the Inn.

**Plots for hirelings (2026-11-29).** On a hireling's card you can give them some of the Farm's plots. They tend only those, and plant whatever their job needs (potatoes for crispy shrimp hash, flax for cord, the lowest dish crop for the Kitchen hand), so a cook grows their own crop between fishing and cooking instead of someone standing by the farm. Unassigned plots are yours: you choose their crop, and "Tend the farm" and anyone without plots look after them. Splitting the farm is just a number per hireling: 3 plots to the cook, the rest left for your flax. **Stocked crops (2026-12-16):** a hireling sows crops under 90% of the amount you keep first, counting what's growing, whatever the priorities. Once all are stocked they sow a mix. They pick a ripe plot only when the whole pick fits within the amount you keep, so nothing is wasted and ripe plots stand as a reserve. **Crew waste (2026-12-16):** a gathering hireling turns for home before a swing would bring more than the Storehouse has room for, counting what the others carry. A hireling on Tend the farm rests between crops and keeps the job. When you tend the farm yourself, you go back to the job you had once nothing is left to sow or pick, as after a Make (2026-12-25); with no earlier job you stop. Goods made from the newest metal's bar (pipes in the Iron age) default to none while that bar is left to you. Traders and acolytes leave as much of an item as the age project still takes. While an outpost's crew is unpaid, trips to its area go all the way home.

**Farming.** Planting takes about 20 seconds per bed (30 until 2026-12-03, with the same XP) and costs seeds. Growth is real time and needs no attention, then harvest takes time per item like gathering. Crops keep growing on the clock past the offline limit and wait mature, never spoiling, until harvested. The Plot building comes with 3 beds; one more bed can be bought every 8 Farming levels (12 at level 72), paid in planks, stone and nails.

**The hoe (2026-12-10).** Farming's tool, on the pickaxe's model. The Farm comes with a Worn hoe (power 0.8, counts as Bronze). You forge a hoe up the metals for 4 bars and 4 planks, like a pickaxe, and a crop's rung needs a hoe of its metal: one tier low still works with harvesting ×4 as long, two or more low can't sow it ("Needs at least an Iron hoe"). Crops sit on rungs 1, 2, 3, 4, 6 and 9, so the hoe matters at Bronze, Iron, Steel, Titanium, Mithril and Orichalcum. The hoe's power and its tool levels (four a metal, 3% each, as for the pickaxe) speed planting and harvesting. Growing time isn't affected. Saves from before it that had a Farm get a hoe of their pickaxe's metal.

**Crops per pick (2026-12-10).** A plot always takes 12 picks. Everything that used to add picks (spring 1, bonemeal 1, a fairy ring 1, good soil 2, warm rain 1) now adds crops per pick instead, so a plot gives the same crops for less harvesting: bonemeal makes a plot 13 crops over 12 picks. The Farm's building levels (1.5% a level) and fittings (3% each) also give more crops per pick, not speed. More beds meant more planting and harvesting time, and these keep that from growing.

**Fertilised beds (2026-12-03).** An upgrade track on the Farm, under its building level (which gives 1.5% more crops per pick a level since 2026-12-10; it was speed). Each level makes crops grow 3% faster, up to level 10 (30%), adding to Bonemeal Beds (5%) and spring (10%). A level opens every 6 Farming levels. Each costs bonemeal and crops dug back into the beds, 20% more a level: 6 bonemeal and 15 potatoes for level 1, wheat for levels 4 to 6 and tomatoes for 7 to 10 (about 160 bonemeal in all; cheaper since 2026-12-19). It gives bonemeal a steady use, and fighting a reason to matter to farmers.

**Irrigation (2026-12-15).** A second upgrade track on the Farm, as a use for iron pipes, which had only the Still. Each level makes crops grow 2% faster, up to level 10 (20%; it was 1% a level until 2026-12-19). It adds to Fertilised beds rather than replacing them, so the farm has one track for bonemeal and crops and one for pipes: with both at the top and Bonemeal Beds, crops grow 55% faster. A level opens every 6 Farming levels, from the Iron age. Level 1 costs 12 pipes and 8 bricks, 20% more a level (about 320 pipes in all).

**Farming XP.** Growth caps how many actions you can take, so Farming XP is per bed: planting gives 12 × xpPerAction(tier) and harvesting gives 5 × xpPerAction(tier) per item, so a 12-item bed is worth 72 action-equivalents. Strength gets 10% of the unmultiplied harvest XP. Simulated (`sim/sim7_farming.py`, 16-hour days): Farming 5 in about 4 real hours, 10 in 10 hours, 50 in 80 hours and 100 in about 9 days when you harvest as crops ripen, or about 12.5 days checking every 4 hours, with about 16 hours of active time in total.

```latex
growthHours(t) = 2 \times 1.25^{t-1} \qquad yieldEach = \frac{beds \times 12 \times (1 + bonuses)}{crops\ grown}
```

Growth runs from 2 h (tier 1) through 4.9 h (tier 5) to 14.9 h (tier 10). Total output is fixed by plot count, so growing more crop types only splits it.

| Plant | Level | Grows in | Use |
|---|---|---|---|
| Potato | 1 | 2.0 h | Food |
| Flax | 1 | 2.0 h | Cord |
| Glimmerleaf | 10 | 2.5 h | Potions |
| Wheat | 15 | 2.5 h | Food |
| Marshmint | 20 | 3.1 h | Potions (added 2026-12-03; brewed at Herblore 15) |
| Tomato | 30 | 3.9 h | Food |
| Emberthyme | 30 | 3.9 h | Potions |
| Hemp | 35 | 3.9 h | Rope |
| Cloudberries | 45 | 6.1 h | Food (the Mithril age's crop, also foraged wild at Mistmere; replaces the Pumpkin, 2026-11-29) |
| Starfennel | 55 | 6.1 h | Potions (brewed at Herblore 50; also foraged wild on the Ashen Steps) |
| Dragonroot | 80 | 11.9 h | Potions (brewed at Herblore 70; also foraged wild at Emberfall) |

**Crops come from places (2026-12-18; `CROP_AREA` in farming.ts).** Past the first three crops, you can only plant one once its area is open and you've found something there, as well as having the level and the hoe. Holding some isn't enough. (Since 2026-12-04 only the last three needed their area, and holding some was enough.) When your level allows a crop that's waiting on its area, the Farming page says what opens it, without naming the crop. A plot that already holds one keeps growing it.

| Area | Opens with | Crops |
|---|---|---|
| Kettle Hollow | the start | potato, flax, glimmerleaf |
| Greyback Hills | exploring | wheat |
| Valley Head | exploring | marshmint |
| The Saltreach | the river bridge | tomato, emberthyme, hemp |
| Mistmere | the high pass | cloudberries |
| The Ashen Steps | the ash road | starfennel |
| Emberfall | the old way | dragonroot |

| Plots | 1 crop | 2 crops (each) | 3 crops (each) | 4 crops (each) |
|---|---|---|---|---|
| 1 | 12 | 6 | 4 | 3 |
| 2 | 24 | 12 | 8 | 6 |
| 4 | 48 | 24 | 16 | 12 |
| 8 | 96 | 48 | 32 | 24 |
| 12 | 144 | 72 | 48 | 36 |

**Herblore and potions.** Farming level 10 unlocks herb seeds and Herblore, and you build a cheap Still (20 iron pipes, 30 planks, 30 stone; pipes are forged 4 per iron bar). Glimmerleaf (Farming 10), Marshmint (Farming 20, brewed from Herblore 15; added 2026-12-03 so Herblore 1 to 29 isn't one herb) and Emberthyme (Farming 30) grow on the farm beds. Haste speeds your own actions only, not hirelings'; Learning applies to your skills, not Leadership. Herbs become doses in one shared Potions pool. A buff is a toggle that uses doses while it's on (counted per hour), and when the pool hits 0 every buff switches off. Farming level raises herb yield, and Herblore level raises how many doses each herb gives.

```latex
dosesPerHerb = (0.5 + 0.01 \times herbloreLevel) \times 1.2^{herbTier-1}
```

| Buff tier | Needs Herblore | Effect | Doses per hour |
|---|---|---|---|
| I | 1 | +2% | 1 |
| II | 30 | +3% | 2 |
| III | 50 | +4% | 3 |
| IV | 70 | +5% | 4 |

Four tiers, one per herb's brewing level (changed 2026-11-30 from five tiers at +1% to +5% that drained 1 to 6.6 doses a **minute**). The old drain cost 33 to 94 minutes of your own work an hour and 17 to 70 herb plots to keep one buff on, so no buff was worth running. Now a buff costs roughly a quarter to a half of what it gives: about half a minute of work an hour at tier I and a minute at tier IV, and one or two herb plots each (`tests/crafting.test.ts`).

The buff families are Learning (XP), Harvest (yield), Haste (action speed), Burden (pack size) and, from combat, Fury (accuracy and max hit, which also uses goblin ears). **They open one by one, and so do their tiers (2026-12-02; every buff used to open at Herblore 1, with tiers shared at 1, 30, 50 and 70).** The strongest buffs come last at each step (Harvest, then Learning, Burden and Haste, with Fury, which is combat only, in between), so there's something new every few levels:

| Buff | Tier I | II | III | IV |
|---|---|---|---|---|
| Learning (XP) | 1 | 24 | 44 | 68 |
| Harvest (yield) | 8 | 20 | 40 | 62 |
| Haste (speed, trips too) | 15 | 33 | 56 | 86 |
| Burden (carry) | 22 | 28 | 48 | 74 |
| Fury (combat; needs a goblin ear found) | 30 | 35 | 52 | 80 |

Tier II comes between Herblore 20 and 35, tier III between 40 and 56, and tier IV between 62 and 86 (moved earlier the same day).

Each tier's effect and dose cost are unchanged (+2% to +5%, 1 to 4 doses an hour). The next buff shows as More to learn, and each buff's row says when its next tier opens. A buff left on from before it was locked does nothing and uses no doses, and one set above what your Herblore allows runs at the highest tier you have. Several can run at once and their doses add up. Herbs compete with food crops for plots, but only a plot or two per buff.

**Potions with two ingredients (2026-12-14; replaces the shared pool, the tier switch and the fortified brews).** A potion is a herb and a second ingredient. The herb sets the strength and the second ingredient sets the potion:

| Herb | Strength | | Second ingredient | Potion |
|---|---|---|---|---|
| Glimmerleaf | I | | 1 wild berry | Learning |
| Marshmint, emberthyme | II | | 1/5 bone | Harvest |
| Starfennel | III | | 1/5 wolf fang | Haste |
| Dragonroot | IV | | 1/5 boar hide | Burden |
| | | | 1/5 goblin ear | Fury |

A drop lasts 5 brews. Berries are foraged, so Learning needs no fighting. A potion makes 25% more doses than a plain brew and gives the XP the fortified brews gave. A herb alone makes plain doses, which work in any potion you can use, at strength I. Each potion keeps its own doses by strength. When it's on it uses the strongest first, then plain doses, then switches off by itself. Effects and doses an hour are as in the table above. No new resources: potions are counted apart from the Storehouse, like buffs.

A potion needs both its herb's level and its own level from the table. So strength III starts at Herblore 50 and IV at 70, and nothing new opens from 36 to 49 or from 57 to 69 (tiers used to open at 40, 44, 48, 62 and 68). Fury no longer uses a goblin ear every 5 minutes, because the ear is in the brew; it's far cheaper in ears than before. Lurker scales and troll fat are no longer brewed and keep their uses in enchanting and cooking.

The Herblore page starts with your potions: the ones you have, use or keep stocked, each with its time left. The rest are folded under "Not brewed". Below are two columns like Cooking, then what the pair makes and how long each brew lasts. You can also put a hireling on a potion as a task when you have its ingredients. Old saves: the pool goes to the buffs that were on, at the strength each ran at, shared by how fast they used it. With none on it stays as plain doses. Anyone on a fortified brew goes to the plain one.

**Time left on a hireling's card (2026-12-14).** A card says when the item or potion they're on will be stocked, or when they'll move on to something else first. It comes from running a copy of the whole game up to 4 hours ahead, so what you and the rest of the crew use counts. Nothing shows when there's no amount to reach.

**Keep stocked and scavenging (2026-12-14).** Each potion has a Keep stocked switch once someone works as a herbalist. Under 4 hours of it left, the herbalist brews it up to 8 hours, before anything else they do. They use the strongest herb in the store that can make it, grow the strongest you can, and leave 10 of it when brewing plain doses. A potion kept stocked stays on through a gap.

With none of the second ingredient in the store, they go and look for it. A trip takes 450 seconds of work: 15 minutes at half your speed, about 34 for a new hireling at 22%. It brings back one drop, or 3 berries. They only look for what you've found yourself, in an area you can reach, and only when a potion needs it, so nothing piles up for leather, straps or rings. You get about 15 drops an hour by fighting.

Measured in `tests/potions.test.ts` (one new herbalist, 4 plots, Herblore 40, four potions on): 21 trips in 24 hours, and the potions were on 99% of the time.

**The Cooking page (2026-12-14).** Two columns, fish and crop, list only what you can cook. You pick one of each and the dish they make shows below with its Cook button. No crop gives grilled fish, the only choice before the Kitchen. A crop that doesn't go with the fish is greyed out.

**Cooking.** The Kitchen unlocks Cooking. A dish is one fish serving plus one crop (food crops give 3 per pick at harvest), and any fish tier mixes with any crop tier. Dish level is the higher of the fish's and the crop's levels, and XP per action is `levelCost(dish level) ÷ 80 × 1.2` (the 1.2 added 2026-12-04: players found Cooking slow). Food heals HP and feeds hirelings.

```latex
heal = \lceil 4 \times 1.2^{fishRung-1} + 2 \times 1.2^{cropRung-1} \rceil
```

Food heals a whole number of HP (2026-11-29): the formula is rounded up, so a better dish never heals less than a plainer one. Grilled fish is the fish part alone, rounded up the same way (4, 6, 9 and 10 for shrimp, salmon, tuna and char).

| Dish | Made from | Cooking level | Heals |
|---|---|---|---|
| Crispy Shrimp Hash | Shrimp + Potato | 5 | 6 |
| Shrimp Dumplings | Shrimp + Wheat | 15 | 7 |
| Shrimp Pomodoro | Shrimp + Tomato | 30 | 8 |
| Smoked Salmon Hash | Salmon + Potato | 20 | 8 |
| Salmon en Croûte | Salmon + Wheat | 20 | 9 |
| Tomato-Glazed Salmon | Salmon + Tomato | 30 | 10 |
| Tuna Croquettes | Tuna + Potato | 40 | 11 |
| Tuna Flatbread | Tuna + Wheat | 40 | 11 |
| Tomato-Seared Tuna | Tuna + Tomato | 40 | 12 |
| Grilled char (Firepit) | Lake char | 50 | 10 |
| Char Rösti | Lake char + Potato | 50 | 12 |
| Lakeside Char Pie | Lake char + Wheat | 50 | 13 |
| Cloudberry-Glazed Char | Lake char + Cloudberries | 50 | 15 |
| Grilled crayfish (Firepit) | Crayfish | 60 | 12 |
| Crayfish Boil | Crayfish + Potato | 60 | 14 |
| Crayfish Pasty | Crayfish + Wheat | 60 | 15 |
| Cloudberry Crayfish Tart | Crayfish + Cloudberries | 60 | 17 |
| Grilled shark (Firepit) | Shark | 80 | 18 |
| Shark Steak and Mash | Shark + Potato | 80 | 20 |
| Shark Pie | Shark + Wheat | 80 | 20 |
| Cloudberry-Glazed Shark | Shark + Cloudberries | 80 | 23 |

**The fire (2026-12-14).** Fuel goes on a fire that holds enough for 20 cooks, shared by you and your hirelings, and each cook uses one. When it drops below half, whoever is cooking fills it before the next dish, taking 0.5 s for each piece. That makes cooking on softwood about 6% slower and on ironwood about 1.5%. A picker sets what it's fed with: any wood (the rule below, the default), one kind of wood, or charcoal, which burns for 2 cooks. If the pick runs out, any wood is used. Charcoal is only burned when picked, since smelting needs it. The picker is on the Cooking page and, since 2026-12-15, on the card of any hireling who cooks.

**Fuel.** Every cook attempt burns a share of a log of any wood. Softwood burns for 1 cook, Hardwood 2, Exotic (teak) and yew 3 and Mythical (ironwood) 4 (`ceil(rung ÷ 2)`), so old wood stays useful and new wood is a little better per log. A cook burns whichever wood's store is fullest (as a share of its cap), so a full woodpile gets used and scarce wood is saved for planks; a cook who has to cut fuel cuts the best wood they can (until 2026-11-30 only softwood and hardwood counted). A burnt dish still uses its fuel. The Kitchen's Specialty can save fuel as well as cutting burn. Training Cooking to 100 takes about 14,000 attempts once burns are counted, which is about 7,000 logs if you burn the best wood you can cut. Woodcutting produces about 11,000 logs training to 100, so fuel is a real second sink next to planks without outgrowing supply.

**Burning.** Every cook can burn and lose the dish. Burn chance starts at 50% at the dish's level and falls in a straight line to **none at 20 levels above it** (changed 2026-12-04; it used to fall 1.2 points a level to a 1% floor at 41 above, so an old dish never stopped burning). The Firepit starts 15 points higher (capped at 60%) and also reaches none at 20 above. Research, winter and the salamanders take points off, never below 1% while a dish can still burn. A burnt dish gives 10% XP and is discarded, with its ingredients lost.

**Cooking XP raised (2026-12-15).** A cook pays 1.4 times the level curve's XP (was 1.2) and a burnt one pays half of it (was a tenth). With the food already in store, a Cooking level took about twice as long as a Smithing one, mostly because of the burns: 0.49 h against 0.21 at level 20, and 1.12 against 0.46 at 60. It's now 0.29 at 20, 0.55 at 60 and 1.57 at 90 (0.93 for Smithing).

```latex
burn = 0.5 \times clamp\left(1 - \frac{cookingLevel - dishLevel}{20},\ 0,\ 1\right)
ight)
```

| Levels above dish | Burn | Dishes per attempt | XP vs perfect |
|---|---|---|---|
| 0 | 50% | 0.50 | 55% |
| 5 | 37.5% | 0.63 | 66% |
| 10 | 25% | 0.75 | 78% |
| 15 | 12.5% | 0.88 | 89% |
| 20+ | 0% | 1.00 | 100% |

A new dish's first level takes about 145 attempts instead of 80. The Kitchen's Specialty part cuts burn by 0.5 points per level.

## Combat

Melee only, fought as a job like everything else: pick an area, walk out with food in your pack, fight until the food runs out or the pack is full of loot, walk home and deposit. Numbers come from `sim/sim8_combat.py`.

**Skills.** Two skills, **Attack** (accuracy) and **Defence** (avoiding hits), on the usual curve, which makes twelve skills (decided 2026-11-28). **Strength** stays an attribute and sets your max hit. Hitpoints stay derived, not trained:

```latex
combatLevel = \lfloor (Attack + Strength + Defence) / 3 \rfloor \qquad HP = 10 + \lfloor 0.9 \times (combatLevel - 1) \rfloor
```

**Styles.** You choose a style, and damage you deal turns into XP for that style's skill:

| Style | XP goes to |
|---|---|
| Accurate | Attack |
| Aggressive | Strength |
| Defensive | Defence |
| Controlled | Split three ways |

Strength also gets 10% of the XP from any other style, on top of its 10% of gathering XP.

**Hits.** Both sides swing every 2.4 s. You eat automatically below 50% HP, and eating costs your next swing.

```latex
accuracy = (Attack + 8) \times power(weapon) \qquad defence = (Defence + 8) \times (1 + 0.25 \times armour)
```

```latex
hitChance = \frac{accuracy}{accuracy + theirDefence} \qquad maxHit = \lfloor 1 + (Strength + 8) \times power(weapon) / 4 \rfloor
```

A hit does 1 to max hit damage, evenly spread. `power(t) = 1.15^(t−1)` is the metal power from Tiers. Armour is the sum of each piece's power times its share: body 50%, shield 30%, helm 20%, so a full set of one metal scores that metal's power.

**Gear needs levels.** Wielding a weapon needs Attack at its metal's unlock level, and wearing armour needs Defence at that level (Bronze 1, Iron 10, Steel 20 and so on). **Gear goes on by itself (2026-11-29):** in each slot you wear the best metal you own and have the level for, with a log line ("You put on your iron body."). A piece you make before you have the level waits in the Storehouse and goes on when you reach it; the one it replaces goes back to the Storehouse. The gear sets you already forge become the combat gear, and the Gear enchantment (+25% weapon and armour power) and the Warrior's Ring (+4% melee damage) start to matter.

**XP.** Every point of damage gives `0.46 × 1.25^(area−1)` XP. Trained on its own, one combat skill reaches level 100 in about 80 hours. That's between gathering (57 h) and Cooking (96 h). Attack and Defence add about 160 hours to a full run, and Strength, which gathering already takes to the mid 80s, finishes in a few more.

| Hours to level, one combat skill | Lv 10 | Lv 20 | Lv 30 | Lv 50 | Lv 100 |
|---|---|---|---|---|---|
| Attack or Defence | 3.9 | 7.7 | 11.6 | 20.5 | 80 |

**Areas and enemies.** There's one enemy per area, at the area's unlock level + 5, fought on the same trips and travel times as gathering. Each area's enemy is tuned to two targets at matched level and gear, and its accuracy rises by area:

- About 18 s a kill in area 1, growing 8% per area.
- An enemy's max hit is 15% of the HP a player of its level has.
- **Accuracy (2026-12-14):** 5 in area 1, then 2 + 2 × area (6, 8, 10 and so on up to 22). It was 5 everywhere, set so food eaten stayed at about 25% of an hour of cooking, which meant a dune goblin hit you no more often than a quarry rat. Food eaten per hour is now 26% of what an hour of cooking at that tier makes in area 1, 47% in area 4 and 97% in area 10.

| Area | Enemy level | HP | Max hit | Accuracy | Kill time | Kills an hour | Food an hour |
|---|---|---|---|---|---|---|---|
| 1 | 6 | 8 | 2 | 5 | 17 s | 147 | 59 |
| 2 | 15 | 15 | 3 | 6 | 19 s | 133 | 56 |
| 3 | 25 | 26 | 5 | 8 | 21 s | 121 | 59 |
| 4 | 35 | 45 | 6 | 10 | 23 s | 109 | 57 |
| 5 | 45 | 70 | 7 | 12 | 25 s | 99 | 47 |
| 6 | 55 | 104 | 9 | 14 | 26 s | 87 | 47 |
| 7 | 65 | 156 | 10 | 16 | 29 s | 77 | 36 |
| 8 | 75 | 187 | 11 | 18 | 31 s | 65 | 36 |
| 9 | 85 | 321 | 13 | 20 | 33 s | 55 | 26 |
| 10 | 95 | 380 | 14 | 22 | 36 s | 43 | 23 |

Kills and food an hour include walking and eating, at 85% efficiency, with a 50-slot pack and the best dish your Cooking allows. Enemy names and looks are still to be written; they should fit each area (the quarry, the river, the Saltreach and so on).

**Armour for the area (2026-12-14).** Each area expects armour of its own metal: bronze for rats, iron for boars, steel for wolves, titanium for goblins, cobalt, mithril and adamantine for areas 5 to 7, adamantine again in areas 8 and 9, and orichalcum in area 10. (Area 9 asked for orichalcum at first. Its boss comes before the Last Seam's cheaper ore, so that meant about 14 orichalcum bars from scrap, some 16,800 scrap and 18,000 coal and roughly 240 hours with no bonuses, against about 34 for adamantine armour. At level 85 an Emberfall monster now hits you 12% of the time in adamantine armour, against 10.9% in orichalcum before, and orichalcum armour still brings it a little lower.) For each metal your set falls short, the monsters' accuracy goes up by twice its value: three times one metal behind, five times two behind. Each piece counts by its share (body 50%, shield 30%, helm 20%), and an empty slot counts as bronze, so first fights with rats don't change. Better armour than the area expects gives no extra beyond its own rating.

- At level 30, a dune goblin hits you about 16% of the time in titanium, 37% in steel and 51% in iron.
- Bosses at the advised levels take about 6 to 10 dishes in the right set, and are beaten every time with 20. One metal behind, with 20 dishes, Chief Skabble is beaten about 70% of the time, and the last two bosses far less. Two behind mostly fails.
- The fight row says what the area's full set would cut their hits to, and a boss step in the Journal lists the pieces still to forge.
- In the sims, Chief Skabble falls at about 165 h and the Titanium trial comes at about 195 h (12 seeds, with and without food), counting 24 titanium bars for the set. It was about 150 h and 181 h before monsters' accuracy rose and armour mattered.

**Fighting up or down.** Fighting an area above your level now means fighting without its armour, so it costs more food and gives less XP an hour than your own area. One area below costs XP and saves food. Two areas up early is how you get knocked out. A weapon one metal behind costs about 15% damage, matching the metal power curve.

**Food and the pack.** Food and loot share your pack. The pack is what makes better dishes worth cooking: in area 9, Shrimp Hash lets you fight 44% of each trip and the best dish 65%, and you eat 65 dishes an hour instead of 26. Strength, packs, the Handcart and the Burden potion all help combat for the same reason.

**Getting knocked out.** At 0 HP you're carried home. You keep your gear, and everything in your pack is lost. When you're below half HP with no food left, you walk home on your own ("You've run out of food and head home."), deposit, heal, pack more food if the Storehouse has any, and go back out. HP refills whenever you get home. Worn gear leaves the Storehouse, so commissions and traders can't take it.

**Loot.** Each kill drops one item into your pack:

- Mostly one of a short list that suits the creature (changed 2026-12-01; it was any raw item of the area, so rats dropped clay and logs): quarry rats berries, potatoes and flax; hill boars potatoes, wheat, berries and bones; pit wolves bones and salmon; dune goblins gold ore, titanium ore, tomatoes, cord, bones and emberthyme; reef lurkers tuna, shrimp, bones and emberthyme; fell bears lake char, cloudberries, bones and starfennel; magma elementals coal, adamantine ore and starfennel; moss trolls ironwood logs, bones and dragonroot; ruin guardians orichalcum scrap, coal and dragonroot; seam crawlers seam ore, coal and dragonroot. From the Saltreach on, every area's enemies also drop the herb that suits their level, for Herblore (added 2026-12-01). Every living creature can drop bones; the rats' bones are their signature drop, and the elementals, guardians and crawlers have none. Raw ones go into the capped pools; overflow goes to the altar as usual. The Journal's Bestiary lists what each has dropped for you.
- Crowns: 1 kill in 4 drops the area's number of crowns, about a quarter of what commissions pay for the same time.
- Gems as rare drops: sapphire from area 3, ruby from area 5, with a pity counter like Mining's.

Nothing new to gather or sell is added.

**Signature drops.** Each enemy also has one item of its own, 1 kill in 8 with a pity counter at 16, which goes straight to the Storehouse uncapped, like gems. Each one makes an existing system a little better without being required, and only you can get them (hirelings don't fight):

| Area | Enemy | Drop | Use |
|---|---|---|---|
| 1 | Quarry rat | Bones | Grind into bonemeal at the Plot (Farming). A bed planted with bonemeal yields 13 instead of 12. On by default; toggle in Farming. |
| 2 | Hill boar | Boar hide | Tan into leather at the Bench (Crafting 10). Leather straps on your pack give +2% carry each, up to 10 (+20%; was 5 until 2026-12-03). Strap n + 1 costs 5(n + 1) leather and 4 cord and needs Crafting 15 + 5n, so 75 leather for the first five. Straps 6 to 10 (Crafting 40 to 60) take rope instead of cord, and straps 8 to 10 also 3, 4 and 5 fell bear pelts: 275 leather in all. |
| 3 | Pit wolf | Wolf fang | The second ingredient in Haste potions, a fifth of a fang each (2026-12-14). |
| 4 | dune goblin | Goblin ear | The Fury potion buff: +1% to +5% accuracy and max hit by tier. A fifth of an ear goes into each brew (2026-12-14). |

At about 15 signature drops an hour, the 75 leather for the first five straps takes about 5 hours of boars.

**Discovering drops.** A drop's uses stay hidden until you find it the first time: Grind bonemeal and the bonemeal switch, Tan leather and the straps, and the potions that use it. The first find logs an in-world hint ("Herbalists use these in brews.").

**Hirelings and bosses (2026-12-07).** Outside the valley (the Saltreach on), hirelings won't gather in an area until you've beaten its boss. You can still gather there yourself, and the job picker says which boss is in the way. Not from Valley Head: its pits are behind the Training Yard, which takes titanium bars, so the crew would have had no coal or deep iron for the whole Steel age.

**What a quest step needs (2026-12-12).** Under each unfinished step the Journal lists what's in the way: levels ("Cooking 5, you're at 3"), materials and builds. Tapping one opens the screen where you get it and scrolls to its row (`src/core/stepneeds.ts`). The age project shows its levels early and its materials once it's the only step left. The Work screen's hints name the next step the same way, can be tapped too, and now last the whole first run (they used to stop at the river bridge). A boss step says which Attack and Defence to reach first, 5 under the level of the area's monsters (30 for Chief Skabble), as the sim does before each fight. It's advice, not a lock. Town shows a project the current quest asks for even if you've never held its materials. The stats showed why: a player spent 60 hours past the river bridge with nothing saying the training yard needs Cooking 5.

**Hunting grounds (2026-12-07).** An optional quest for each area with monsters, on the Journal's Quest tab once you've found them: win 200 fights there and beat its boss, and trips there are 5% shorter for the rest of the run. They never block the main line.

**Bosses.** Each area has a named boss, the same beast made big: Old Gnawtooth (quarry rat), Ironbristle (hill boar), Greymaw (pit wolf) and Chief Skabble (goblin). On each trip out there's a 4% chance for every 10 places in your pack that the boss is waiting when you arrive (2026-12-06; was 4% a trip, which made bosses rarer as packs grew, since a trip ends when the pack is full of spoils). After 300 kills in an area without its boss (30 trips with Pockets), it's waiting on the next trip, and a boss you leave unbeaten is back within 100 kills. The Steel age quest asks you to beat Ironbristle (2026-12-06): a player who has never fought wins at about Attack 10 with 10 to 20 meals, so Cooking matters there too. A boss has 5x the HP, 1.5x the max hit and accuracy, and +10 defence. If you run out of food it gets away. Beating one gives 3 of the area's signature drop, 10x the area in crowns, and a sapphire from area 3, and the Combat screen remembers who you've beaten.

**Early combat (2026-11-28).** Combat opens with your first weapon, so the Bronze gear you forge early has a use. Attack and Defence appear, and the quarry and the hills (areas 1 and 2) are open.
- **Resting:** between trips you rest at home at 1 HP every 6 seconds until you're whole, so fighting without food is slow but possible. HP also heals at that rate on any other job, so switching jobs doesn't skip the rest. Food is what lets you stay out longer.
- **Early food (added 2026-11-29):** wild berries, foraged in Kettle Hollow (see Areas and exploration), are a raw food that needs no cooking. Each heals 2 HP, a third of a Shrimp Hash, and they're eaten after any dish. They're slow and fiddly on purpose: an hour of foraging (about 90 berries, 180 HP) feeds about half an hour of fighting quarry rats, while an hour of cooking feeds several hours. They let you fight before you have the Dock, the Plot and the Kitchen, and they share the farm pool's cap. Hirelings don't eat them.
- **The Training Yard** is now the step up rather than the gate. It opens area 3 and beyond, and its cots halve resting time.
- **Training yard levels (2026-12-03).** Once it's built, the yard levels up to 10 on its own row in Town, like the Inn. Each level makes fight drops (bones, hides, fangs, ears and so on) 4% more likely and resting between fights 5% faster, so level 10 is +40% drops (about 1 kill in 6 instead of 1 in 8) and +50% resting. Level L needs Construction 20 + 4L. Each costs leather for the practice dummies (6, growing 10% a level), planks that move up a grade (hardwood, teak from level 4, yew from 8) and a part of the age (hinges, gears from 3, bearings from 5, springs from 8). No crowns. Drops were chosen over combat XP because they feed straps, rings, brews and Fertilised beds.

**Training Yard.** The Training Yard (a town project since 2026-12-02, was a Camp building; Titanium age: 6 titanium bars, 20 firebricks, 30 hardwood planks, Cooking 5 and a weapon to train with, after the Kitchen) opens the deeper areas. By then most players have fought in areas 1 and 2, and Strength is already in the 20s or 30s from gathering. Saves from before Strength existed start it at 1.

**Pacing review (2026-11-28).** The 200-hour scripted player (`tests/hireling-sim.test.ts`) now has two runs that farm, cook and fight after the Titanium trial, playing 4 hours a day while crops keep growing. What it found and what changed:

- **Crops, not cooking time, limited Cooking.** Every cook uses a crop. Cooking 10 needs about 1,750 attempts, while 7 potato beds gave 84 potatoes per 2-hour harvest. The food runs reached only Cooking 5 to 7 by hour 200, so the Training Yard's Cooking 10 arrived after hour 200. **Change:** food crops (potato, wheat, tomato) give 3 per pick, with Farming XP still per pick, and the Training Yard needs Cooking 5.
- **Early fighting ate an hour of cooking per hour of fighting.** Low levels eat the most (10 to 20 HP, 6-heal dishes) and low Cooking burns half of what it cooks. **Change:** enemies tuned to 25% of a cooking hour instead of 40%, which cut early eating from about 98 to 69 dishes an hour.
- **Result:** the Training Yard lands around hour 115, Attack 10 around hour 170, and combat level 20 by hour 200 with about 7 hours of fighting and 6 of cooking. Strength from gathering alone is 28 to 31 by hour 200, so a new fighter hits harder than their Attack suggests. That's intended. The other runs' milestones (hirelings, trials, projects) are unchanged.
- **Still open:** hirelings eat 450 to 500 meals by hour 200 and compete with combat for dishes. The farm pool loses more to its cap now (about 22,000 to 28,000 items over 200 hours), which the overflow altar and Storehouse levels absorb.

All ten areas have an enemy and a boss (see the Bestiary, a Journal tab). You bring up to half your pack in your best dishes. The engine's kill rates land close to the sim (136 kills an hour in area 2 against 133, before the food retune). Strength's +0.5% carry per level is live too.

**Decided 2026-12-01:** every area has a boss (built); no hireling guards and no ranged, so combat stays your own job. Haste shortens fighting trips like gathering ones.

## The Journal (built 2026-11-28)

**Run log (added 2026-12-01).** A Journal tab listing when each quest was finished (which opens the next age), each town project and each outpost was built in this run, by the in-game calendar: the date it landed (a day is 20 minutes, so 3 days make an hour), the day of the run it was, and the total level at the time. The copied text also says how many of those days were offline catch-up. Past runs (the last 10) are kept through retirement, each in its own folded section. **Copy** puts the whole log on the clipboard as plain text, so real play can be checked against the targets in Tiers (about 150, 300 and 600 hours to the Mithril, Adamantine and Orichalcum ages). Saves from before the log start logging from the next milestone; a later run that began before the log starts its clock on load.

A Journal tab replaces the Achievements tab. Its tabs: the quest you're on, area diaries, research, Legacy (once retiring is near), achievements (grouped), secrets (once one is found), the Bestiary (once you've fought), the run log, the log on phones, and Settings. Tallies of what you and your crew gather, make, cook and beat drive the quests and diaries; your hirelings' work counts, since it's your operation. Saves from before the Journal start the tally from what's in the Storehouse.

**Tier quests.** Each age is a short quest with a few main-line steps, finished in order. Each ends with its age project (Tiers, Age projects; it used to be the full gear set) and pays crowns.

| Quest | Steps | Crowns | Opens |
|---|---|---|---|
| First Forge | Explore Kettle Hollow for copper and tin; build a Furnace and an Anvil; forge a Bronze pickaxe; forge a Bronze weapon; build the smithy | 30 | Iron |
| Down the Vein | Mine 40 iron ore; forge 30 nails; build the blast furnace | 80 | Steel |
| Coal and Fire | Mine 100 coal; smelt 25 steel bars; beat Ironbristle in the hills; build the river bridge (bars were 10 and there was no boss until 2026-12-06) | 200 | Titanium |
| Out to Sea | Mine 100 titanium ore; forge a Titanium pickaxe; build the training yard; beat Chief Skabble on the Saltreach; build the Saltreach outpost; build the island ferry | 500 | Cobalt |
| Into the Deep | Forge 40 bearings; forge a Cobalt pickaxe; beat the Pale Lurker on Bluewater Isle; build the Bluewater outpost; stabilise the high pass | 1,200 | Mithril |
| Over the Pass | Explore Mistmere for mithril; mine 300 mithril ore; forge a Mithril pickaxe; beat Old Greyfoot at Mistmere; build the Mistmere outpost; build the ash road | 3,000 | Adamantine |
| The Ashen Steps | Explore the Ashen Steps for adamantine; mine 300 adamantine ore; forge an Adamantine pickaxe; beat the Ash Wyrm on the Ashen Steps; build the Ashen Steps outpost; build the gorge bridge; chop 200 ironwood logs; build the Hollowcrown outpost; clear the old way | 6,000 | Orichalcum |
| The Old Smiths | Explore Emberfall for orichalcum; dig 500 scrap; forge an Orichalcum pickaxe; beat the Last Warden at Emberfall; build the Emberfall outpost; relight the old forge | 10,000 | The Last Seam |
| The Last Seam | Explore the Last Seam; mine 500 seam ore; build the Seam Camp; beat the Heart of the Mountain; finish the Masterwork | 0 | The ending |

From Titanium on, each age's quest asks for the boss of **its own area**, just before its outpost (2026-12-07): Chief Skabble in the Titanium age (after a step to build the Training Yard), the Pale Lurker in the Cobalt age, Old Greyfoot in the Mithril age, the Ash Wyrm in the Adamantine age and the Last Warden in the Orichalcum age. With the crew rule below, hirelings can't gather an age's newest resources until its boss is beaten. Each boss is beaten with that age's own gear at about its level: Skabble at Attack and Defence 30 with titanium (58 to 98% a trip with 30 meals, by dish), the Pale Lurker at 40 with cobalt. A loss means the food ran out first: the boss gets away and is back within 100 fights. **Sim check (9 runs, 200 hours):** the Titanium trial lands at hour 163 to 179 for players who hadn't fought since Ironbristle (105 to 139 before), mostly about 40 hours of cooking and training Attack and Defence from 10 to 30; the runs that also farm and cook beat Skabble at hour 145 to 159 but don't finish the ferry inside 200 hours. Day runs: Titanium on day 11.4 to 15.4 (was 11 to 14). (Tried and dropped the same day: the boss one area back, Greymaw in the Titanium age, which put the trial at 139 to 161.)

Steps stay on the main line (soft gates). In the sim the quests cost a little time: the Steel trial moved from about 29 to 29–35 hours and Titanium from about 70–86 to 73–99.

**Area diaries.** Each area you can reach has a diary of four tasks: two gathering or harvesting tasks there, its boss, and **one rare thing that has to happen while you're there**. Each gives a small boon that applies **everywhere** and is kept through retirement. The boon is shown only once you finish.

| Area | Diary | Rare task | Boon (account-wide) |
|---|---|---|---|
| 1 | Quarry and Pines | Catch shrimp in a frenzy | Every trip 2% shorter |
| 2 | The Hills | Mine in the hills while a tinker is in town | Gathering yield +1% |
| 3 | The Coal Pits | Find a sapphire in the coal pits | 1% more XP in every skill |
| 4 | The Saltreach | Win a fight there during a storm | Hirelings +1 point of rate |
| 5 | The Deep Caves | Find a ruby in the deep caves | Gems 10% more often |

**Research.** Named upgrades bought with crowns and materials, in the Kittens style. All are small and additive.

**The research tree (2026-12-14).** Seven branches (six until 2026-12-16), each read in order, so at most seven books are open at once (it was every book whose level you had, about 20 around level 30). A branch shows the book you can study now, or only what the next one needs ("Next: Smithing 30"), with a dot per book. Books are ordered by level, with the ones that save raw materials ahead of the optional ones near them. A save that had already read ahead keeps its books and carries on at the first unread one.

| Branch | Order |
|---|---|
| Mining and smelting | Whetstones, Furnace Notes, Better Bellows, Assay Tables, The Founder's Book, Deep-Mine Charts |
| Building | Saw Sets, Kerf and Grain, Surveyor's Chain, Mill Plans |
| Storehouse (2026-12-16) | Crate Patterns, Storehouse Shelving, The Cooper's Book, Timber Framing |
| Cord and rope | A Spinning Wheel, Rope Walk Notes, The Chandler's Ledger |
| Food and herbs | The Farmer's Almanac, Tide Tables, Kitchen Notes, An Herbal |
| Trade and crew | Ledgers, Foreman's Notes |
| Hunting | Bonemeal Beds, Leather Aprons, Weapon Drills, Fang Tinctures, Goblin War Paint, Scale-Lined Nets, Pelt-Lined Packs, Crystal-Lined Furnace, Seasoned Range, Guardian Cogs |

Since 2026-12-02 research gives no speed (buildings and tools do); the six speed books became yield, fuel, frenzy, extra-craft and extra-bar bonuses. Every book gives at least 5% (or 5 points of burn chance, or 2 points of hireling rate, which is 5 to 10% faster for a crew at 20 to 40 points).

| Research | Gate | Effect |
|---|---|---|
| The Farmer's Almanac | Farming 5 | Reveals the seasons and their effects |
| Whetstones | Mining 12 | Mining and woodcutting give 5% more (was 3% faster; 2026-12-02) |
| Better Bellows | Smithing 15 | Smelting burns 10% less fuel (was Smithing 3% faster) |
| Ledgers | 25 commissions | Commissions pay 5% more |
| Tide Tables | Fishing 15 | Fishing frenzies come 10% more often (was 3% faster) |
| Kitchen Notes | Cooking 15 | Burn chance 5 points lower |
| An Herbal | Herblore 15 | 5% more doses |
| Surveyor's Chain | Construction 20 | Every trip 5% shorter |
| Weapon Drills | Attack 15 | Accuracy 5% better |
| Foreman's Notes | Leadership 25 | Hirelings +2 points of rate |
| Crate Patterns | Construction 20 | Each Storehouse level costs 14.5% more than the last, not 15% (2026-12-16) |
| Storehouse Shelving | Construction 25 | Raw items hold 5% more |
| The Cooper's Book | Construction 35 | The same, 14% |
| Timber Framing | Construction 50 | The same, 13.5%. With all three, level 30 costs a third less, and the level where the stone no longer fits moves from about 43 to 57 |
| Deep-Mine Charts | Mining 35 | Gems 20% more often |

**Craft efficiency (added 2026-12-06).** Early crafting wastes raw materials, the Kittens way, and research fixes it. Every recipe that turns raw items into goods (bars, bricks and fire clay at the Furnace; planks at the Sawpit; cut stone at the Mason's yard; cord and rope at the Bench) takes twice its raw input to start. Fuel (charcoal, coal) and charcoal itself are left out, and so is forging, since bars aren't raw. Three books in each family bring it to 1.5, 1.25 and then the old ratios (journal.ts craftMult; hirelings and Works use the same ratio):

| Family | Book 1 | Book 2 | Book 3 |
|---|---|---|---|
| Smelting and firing | Furnace Notes: Smithing 15, 800 crowns, 20 iron bars, 150 clay | Assay Tables: Smithing 30, 3,000 crowns, 20 titanium bars, 20 gears, 400 iron ore | The Founder's Book: Smithing 45, 8,000 crowns, 20 cobalt bars, 20 bearings, 700 titanium ore |
| Sawing and stone | Saw Sets: Construction 10, 600 crowns, 20 nails, 150 softwood logs | Kerf and Grain: Construction 25, 2,500 crowns, 30 hinges, 400 hardwood logs | Mill Plans: Construction 40, 7,000 crowns, 20 bearings, 500 teak logs |
| Spinning | A Spinning Wheel: Crafting 10, 600 crowns, 10 iron bars, 100 flax | Rope Walk Notes: Crafting 25, 2,000 crowns, 20 hinges, 300 flax | The Chandler's Ledger: Crafting 40, 6,000 crowns, 20 gears, 300 hemp |

Each is priced in its age's goods and a raw item that has to fit in the Storehouse, all at once. Saves from before 2026-12-06 get the books their levels already reach. On a By Hand and Habit run (no research) every family stays at 1.5. Starting at twice was chosen over 1.5 (2026-12-06: a later end to the Titanium age is fine). In the hireling sim (9 runs, buying each book once its gate is met) the ages end at about 9 to 11 h (Bronze, was 8.7), 28 to 30 h (Iron), 46 to 49 h (Steel) and 106 to 150 h (Titanium, was 97 to 132). With a start of 1.5 they ended at 7, 26, 45 and 112 to 146 h.

**Trophy research (added 2026-11-29).** Each hunting ground's signature drop works into one small permanent upgrade, gated on having found the drop once. Like other research, it's one-time, and the book can be kept through retirement.

| Research | Costs | Effect |
|---|---|---|
| Bonemeal Beds | 800 crowns, 40 bonemeal | Crops grow 5% faster (the farm's clock runs 5% faster) |
| Leather Aprons | 1,000 crowns, 30 leather | Crafting yields 5% more: 1 craft in 20 makes twice as much (was 3% faster) |
| Fang Tinctures | 1,500 crowns, 30 wolf fangs | Each brew makes 5% more doses |
| Goblin War Paint | 2,500 crowns, 40 goblin ears | You hit 5% more often |
| Scale-Lined Nets | 4,000 crowns, 30 lurker scales | Fishing gives 5% more (was 3% faster) |
| Pelt-Lined Packs | 6,000 crowns, 30 fell bear pelts | You carry 5% more |
| Crystal-Lined Furnace | 9,000 crowns, 40 magma crystals | Smelting gives 5% more bars (was Smithing 3% faster) |
| Seasoned Range | 12,000 crowns, 40 troll fat | Dishes burn 5 points less |
| Guardian Cogs | 20,000 crowns, 30 guardian cores | Every hireling gains 2 points of work rate |

**The Legacy of the Old Smiths (added 2026-11-29).** Finishing the last quest, *The Old Smiths*, gives 10,000 crowns, the *The Old Forge* achievement, 20 Legacy points toward your next retirement, and the Legacy of the Old Smiths: smelting is 5% faster and Smithing XP 5% higher, in that run and every one after. It's kept through retirement, like a diary boon.

**Seasons.** A year is 365 in-game days (about 122 real hours), so each season lasts about 30 hours. The effects always apply, but the clock shows the season, its tooltip explains the effect, and the turn of a season is logged only once you've studied the Almanac:
- **Spring:** beds planted grow 10% faster and give one more.
- **Summer:** fishing 10% faster.
- **Autumn:** woodcutting 10% faster.
- **Winter:** mining 10% faster, the taproom pays 1.5×, and cooking burns 3 points less.

**Town events.** Each Morning there's a 20% chance of one event, lasting a day. It's logged in character and shown in the top bar:
- **A caravan:** the taproom pays double.
- **Fair day:** commissions pay 15% more.
- **A tinker:** mining and woodcutting 10% faster.
- **A storm:** fishing 15% slower.
- **Warm rain:** every growing bed gets one more crop, spread over the picks it has left.

**Secrets.** Rare the first time and moderately common after that, once you know what to look for. Repeats give a smaller reward. They're listed in the Journal (with a count) only once found.

| Secret | First time | After that |
|---|---|---|
| The ghost light | 1 Morning in 400 (with an Anvil): Smithing 2% faster for good | 1 Morning in 30: Smithing 10% faster that day |
| Moonpearls | 1 catch in 1,200 during a night frenzy | 1 in 120; each is a Moonpearl in the Storehouse, which can be set into an enchant |

Each goblin-mail stash is worth 2% of the crowns you've earned from commissions this run (at least 25), so it stays a decent chunk at any stage without being silly.
| Goblin mail | 1 dune goblin kill in 3,000: a badly spelled letter to a stash | 1 in 300: another letter |

**Eight more secrets (added 2026-12-01)**, one for each skill or area that had none. Since then secrets have their own Journal tab, which lists the ones you've found and never says how many there are in all (the achievement shows no count either). Once you've found one, the tab also shows **a lead**: a vague hint at the next secret not found yet that's in reach this run, giving away one thing it needs (a place, a time or the weather). Tapping a found secret opens its sheet: what it does, where and when it turns up, the day you first saw it and how often since. Goblin mail's sheet also lists every letter you've found, to read again (six letters in all). And the achievement *Keeper of Secrets* (20,000 Leadership XP) is for finding them all.

**Odds evened out (2026-12-15).** The quick secrets turned up within an hour or two and then several times an hour, because a swing or a catch takes seconds, while the ones found exploring could take hundreds of hours. River bottles alone gave 11 to 14 cut sapphires an hour. All the odds now live in one table (`SECRET_ODDS` in journal.ts). Measured on the right job without a break, first find (median) then repeats: the ringing stone 5 h and 2 h, the owl 16 h and 2 h, moonpearls 13 h and 2.4 h, a river bottle 8 h and 4 h (about half a cut sapphire an hour), Mistmere's lights 39 h and 5 h, salamanders (1 stretch in 25, then 1 in 8) 39 h and 16 h, and the mural 47 h and 29 h. The ghost light, the stag, the bell, the fairy ring and goblin mail are unchanged.

| Secret | Where and when (first time, then after) | Effect, for good |
|---|---|---|
| The ringing stone | Mining the quarry in the Morning (1 in 1,500, then 1 in 350) | Gems 5% more often |
| The owl in the oak | Chopping oak (either spot) in the Evening (1 in 2,000, then 1 in 300) | Shortcuts 10% more often |
| A fairy ring | Harvesting at Night in Autumn (1 in 150, then 1 in 30) | That plot gives 1 more at every planting. Each time it comes back it circles a plot that hasn't got one yet (2026-12-03) |
| The white stag | Exploring Greyback Hills on a Winter Morning (1 stretch in 100, then 1 in 20) | Exploring 5% faster |
| The drowned bell | Fishing on Bluewater Isle during a storm (1 in 200, then 1 in 30) | Frenzies 10% more often |
| Lights over Mistmere | Gathering at Mistmere on a Winter Night (1 in 300, then 1 in 200) | Enchanting 2% stronger |
| A bottle at the river mouth | Fishing the river mouth salmon (1 in 3,500, then 1 in 1,600) | 2 cut sapphires each time |
| The old smiths' mural | Exploring Emberfall at Night (1 stretch in 11, then 1 in 4) | Smithing XP 1% higher |

**Training trade-off: drop as you go.** Each gathering tab has a Haul / Drop toggle. Dropping means you never fill your pack and never walk home, so all your time goes into gathering. You get more XP an hour, especially in far areas where trips are long, but nothing to keep. Your gathering still counts for quests and diaries, and gems still drop. This is the RuneScape "power-mining" choice. With some room left at home you take a pack home and fill the Storehouse first. Once it's full (and the overflow altar can't take it), you keep the pack, keep working and drop what you gather (added 2026-11-30), and head home again once half a pack fits (a hireling used some). The switch is a small two-way control under the gathering list. Other trade-offs already in the game:
- The deep iron vein (tier-3 XP, slower ore) against the iron vein.
- Lures (better Crafting XP, and useful) against silver jewelry.
- Gear (Smithing XP and commission crowns) against parts (cheaper and useful).
- Cooking a dish you've only just unlocked (more XP, more burns) against one you've mastered.

## Ascension: Retirement (built 2026-11-28)

**Retirement.** You hand the forge to an apprentice and start again, carrying Legacy. It's the Kittens-style loop. Later levels are steep on purpose (the XP curve grows 7.5% a level), so a run slows into a soft wall in the 40s and 50s, and retiring a couple of times is how you get past it.

**When you can retire (changed 2026-11-29).** From the Cobalt age on: once the Island Ferry is built (about hour 100 to 140), which is about when the soft wall in the 40s bites. After a first retirement you can retire any time. Legacy scales with what you did, and later ages are worth much more, so a long run pays about as well per hour as a short one and much more in all.

**Legacy points, earned when you retire.** They come from what you accomplished, not from time spent (time alone would reward idling):

```latex
points = \lfloor \sqrt{runXP / 5000} \rfloor + \sum ageLegacy + diaries + \lfloor achievements / 5 \rfloor
```

- **XP earned this run, square-rooted.** Getting four main skills to 40 (about 154,000 XP) is worth 5 points. A full Cobalt run in the sim (about 490,000 XP) is worth 9. The square root means grinding one more level is always worth a little, but never dominates.
- **Ages opened (changed 2026-11-29):** by the quest that opened them: Iron 1, Steel 1, Titanium 2, Cobalt 3, Mithril 6, Adamantine 10, Orichalcum 15, and finishing the last quest 20. A run that reaches the Cobalt age is worth 7 here, the Mithril age 13, the Adamantine age 23, the Orichalcum age 38.
- **Diaries finished:** 1 each.
- **Achievements:** 1 per 5.

**How it adds up.** The parts add, and held Legacy gives 3.2% × √(points) action speed, 2% × √ more storage and 1% × √ XP (changed 2026-12-01 from 4% to both XP and speed, which counted the speed twice, since faster actions already mean more XP an hour), so it's a square root of a sum that is partly a square root of XP. XP grows about 7.5% a level, so the XP part grows slowly: about 7 points with ten skills near 40 (a Cobalt-age run), 14 near 55 (Mithril), 20 near 65 (Adamantine). Ages now carry most of a long run's Legacy. Rough totals: retiring as the Cobalt age opens (about hour 120) is about 21 points (+15% speed); as the Mithril age opens (about hour 260) about 33 to 36 (+18% speed, +11% storage, +6% XP, so progress about 1.25× as fast); as the Adamantine age opens about 52 (+23% speed); at the Orichalcum age about 70 (+27% speed). That's roughly 0.15 to 0.18 points an hour throughout, so going further is never a loss per hour, and it's a much bigger bonus in all. Before this change ages were 2 each, and a long run earned clearly less per hour than retiring early.

**Holding Legacy is the bonus.** Every point you hold adds to action speed (the main bonus, which also means more XP an hour), storage and, a little, XP, with diminishing returns:

```latex
speed = 3.2\% \times \sqrt{held} \quad storage = 2\% \times \sqrt{held} \quad XP = 1\% \times \sqrt{held}
```

| Points held | Bonus |
|---|---|
| 5 | +9% |
| 10 | +13% |
| 20 | +18% |
| 30 | +22% |
| 60 | +31% |
| 100 | +40% |

It applies after every other bonus. Held points also add 10 minutes of offline time per 10 held, up to the 24-hour cap.

**Spending Legacy (heirlooms; reworked 2026-12-15).** Points you spend are gone, so your bonus drops. Each heirloom is a ladder bought one level at a time, at a rising price. Two rules since the rework: every heirloom gives something that lasts the whole run, because the early ages go by too fast for a better start to matter, and prices are set against the bonus. After a first retirement (20 to 35 Legacy) holding is about as good or better. From the second or third on (60 and up) each point held adds less, and heirlooms win. The Legacy page shows what each purchase does to your speed.

A better start, and something after it:
- **A good bag** (8, 14, 22, 32): start with a Satchel, a Backpack, a Pack Frame, then a Handcart as well. You carry 4% more a level.
- **A family plot** (8, 14, 22, 32): one, two, then three plots on top of the ones Farming levels open (up to 15, not 12; they don't make the next one dearer); level 4 is good soil, every plot gives 2 more at harvest. Bought once the Farm is built, they're dug there and then.
- **A word at the Inn** (8, 14, 22, 32, 45): the first one, two, three, four, then every hireling comes without a fee. Wages are 4% lower a level.
- **A loyal hand** (15, 35): your best hireling, then your two best, stay through retirement with their level. They take no wage until the smithy is built (a new run has no crowns, and their wage held it back) and work 5 points faster than another hireling, inside the soft cap.
- **The family map** (10, 25): start with the valley explored and the Agility XP that gives; level 2 adds the coast. Trips are 4% shorter a level.
- **An inheritance** (8, 16, 28): start with 500, 2,000, then 6,000 crowns, and a purse that holds that much more (6,000 crowns used to overfill the 3,000 purse, and a full purse can't take an order's pay). Orders pay 3% more a level.

Through every run:
- **Masons' marks** (15, 30, 50): your work is 0.5% faster a level for every age finished in the run, so it's worth nothing at the start and up to 12% in the last age. It adds with the town's bonuses. Strongroom upgrades also take 20% fewer materials a level.
- **The family way of working** (10, 16, 24, 32, 42): every hireling's work rate is 1 point higher a level (inside the soft cap), each hireling level takes 19%, 18%, 17%, 16%, then 15% more work than the last, not 20%, and their work gives you 2 points more of its XP a level (25% to 35%).
- **Family know-how** (12, 24, 40): every repeat upgrade level costs 0.75% less (0.5% until the rework) per heirloom level, compounding. See Upgrade costs.
- **Deep cellars** (10, 18, 28, 40): every store holds 10% more a level, and time away counts for 30 minutes longer.
- **A bigger yard** (10, 20, 35): Works run 15% faster a level (of their base), and every store's base size is 25, 50, then 100 bigger.
- **The Strongroom deed** (15). See below.

For show: **A name over the door** (10), your forge's family name in the header and the log, and **A statue in the square** (25).

- **Keep a book of research for good:** the price triples each research tier: 2, 6, 18 and 54 points. Tier 1 books (the Almanac, Whetstones, Better Bellows) cost 2, and tier 4 (Storehouse Shelving, Deep-Mine Charts) cost 54. You must have studied it this run. A kept book is known at the start of every future run, so over several retirements you build up a library and start each run further along.

**Carrying stock forward: the Strongroom.** With the deed, you can build a Strongroom in each new run. Anything you put in it before you retire is waiting in the next run. This is meant to be real work:
- **It stands through retirement:** you build it once and enlarge it over several runs. Only what's inside changes hands.
- **Building it** costs Cobalt-age materials (bearings, teak planks, firebricks) and 5,000 crowns.
- **It starts small: 50 items in all.** Each level holds 1.4× more (about 1,000 at level 10), and the upgrades are expensive: 10,000 crowns for the first, and each one costs 1.4× the last in crowns, bearings, teak planks and firebricks (since 2026-12-06; it was 2× the crowns and 1.8× the parts), so every slot costs the same.
- **Anything you store** is gone from the current run.
- **What's allowed:** raw items, bars and parts only. No gear, tools or crowns, so you carry forward a head start, not a finished kit.

**What resets and what's kept.**
- **Resets:** skills and attributes, items (except the Strongroom), crowns, buildings and camps, tools, gear and rings, town projects, outposts, hirelings (unless kept), quests and research (unless kept).
- **Kept:** achievements, secrets, the Trophy Hall's displayed sets as a legacy wall, and finished **diaries**. Diary boons are small and account-wide, so they're the "account" progress that survives every retirement. Their tasks don't need redoing.

**Why retire early, in practice.** Retiring at four skills around 40 gives about +12% (9 points held). The next run's first 40 levels then go about 12% faster, on top of the early XP boost. A second early retirement brings the total to about 18 points (+17%). With a few heirlooms and the Strongroom, the third run reaches Cobalt well before the first one did. That's the Kittens feeling of being soft-capped until you've reset a couple of times. This all needs a sim pass once it's built.

**Most challenges shelved (2026-12-15).** Only One Pair of Hands, A Fresh Start and Ironman (both at once) can be picked. The other seven are put away until they're redone, since trades, research, Works and hireling XP have all changed how a run goes. Their rules stay in the code: a run already under way plays on, and rewards already earned stay. *Glutton for Punishment* is out of reach, and hidden unless you have it, until then. The rest of this section describes all ten.

**Challenge runs (added 2026-12-01; names changed the same day).** Never the very first run: every retirement, the first included, asks how the next run should go: a normal run, or one challenge. The Legacy tab lists them all, with which ones you've finished. The next run plays under that rule until you build its goal project, then plays as normal. Finishing one gives a small reward kept through every retirement; doing it again gives nothing more. You can give up a challenge at any time, with no reward. The run log notes when each one began and ended. Achievements: *The Hard Road* (finish one, 5,000 Leadership XP) and *Glutton for Punishment* (finish all ten, including the two ironman modes, 50,000).

| Challenge | Rule | Goal | Reward, for good |
|---|---|---|---|
| One Pair of Hands | No hirelings; no one asks for work, and a loyal hand doesn't stay | Stabilise the high pass | Your own work 3% faster |
| On Foot | You and your hirelings carry 20 at most, with no carts (not even a good bag's Handcart); outposts can be built for the quests, but trips still go all the way home and the crews neither carry nor get paid | Stabilise the high pass | Trips 5% shorter |
| A Fresh Start | Your Legacy bonus (speed, storage, XP, offline time) and heirlooms do nothing; Legacy still adds up | Build the island ferry | 5 Legacy, and the Legacy bonus 5% bigger |
| The Deadline | A normal run | Build the island ferry by day 270 of the run (90 hours) | Skills learn 10% faster below level 20 |
| A Quiet Life | No fighting | Build the ash road | Smithing and Crafting 3% faster |
| Climate Change | A storm every day | Build the river bridge | Storms no longer slow your fishing |
| Lean Times | Commissions and bounties pay half | Build the island ferry | Commissions pay 5% more |
| By Hand and Habit | No research, no area builds, and kept books do nothing | Stabilise the high pass | Research costs 25% fewer crowns |
| **Ironman** | One Pair of Hands and A Fresh Start together: no hirelings, no Legacy bonus, no heirlooms | Build the ash road | Every store holds 10% more |
| **Hardcore Ironman** | Everything in Ironman, and every store holds half as much, time away counts for 1 hour at most, and being knocked out in a fight ends the challenge (one life) | Build the ash road | Time away counts for an hour longer, and your own work 2% faster; it also counts as finishing Ironman |

**Masteries (secret achievements).** Reaching 99 in a skill is a mastery, logged as "Mastery: Mining. Something about it is simply part of you now." It's kept through every retirement. That skill learns 10% faster in every later run, and each mastery adds 0.5% XP to every skill.

**What's built (2026-11-28):**
- The Journal's Legacy section shows points held, the bonus, masteries and the family library.
- **Retire…** shows exactly what you'd earn (split by XP, ages, diaries and achievements) and what your bonus would become, and asks you to confirm.
- Heirlooms are bought from a folded list. Kept books are priced by tier.
- The Strongroom is a Town row once you own the deed. It's built and enlarged with crowns, bearings, teak planks and firebricks, holds 50 × 1.4^(level − 1), and keeps the most valuable bars and parts first, then raw items.
- The kept hireling is your most experienced one, level and title intact.

**Sim check (two seeds, `RETIRE_COMPARE=1`):**

| Run | Steel trial | Titanium trial | Cobalt trial |
|---|---|---|---|
| First run | 34–35 h | about 75 h | 150–160 h |
| After retiring at 200 h (+22 held) | about 26 h | 55–57 h | 102–140 h |
| After retiring early, at 60 h (+12 held) | 22–26 h | 75–86 h | 145–148 h |

A full first run makes the second about 25% faster to Titanium. An early retirement speeds up the opening most. Retiring early only pays off over several runs, which is the Kittens pattern. Spending 5 points on heirlooms made little difference in two seeds (the scripted player doesn't use them well).

**Open questions:**
- Is 4% × √points the right size? Decided 2026-12-01: 3.2%, so a first retirement gives +15 to 20%.
- Should retiring before the Iron quest be allowed at all, for nothing? Decided (as built): a first retirement needs the island ferry; after that you can retire any time.
- Should the Strongroom also keep crowns, capped at, say, 1,000? Not built: it keeps raw items, bars and parts only (see above).

## Simulation results and tuning notes

**Whole games, start to Masterwork (tests/sim, 2026-12-15).** `npm run sim` plays full games with players built from the play logs: how often they open the game, how long they stay, whether they come back on an alert, and how often they leave no job running. Regular and Casual are measured; Active is a guess at someone who sits down with the game for an evening. Hirelings gather, smith, cook and fill board orders throughout, and nobody retires. Median hour of game time each age's quests were finished (fastest to slowest of 12 games each):

| Quest chapter | Regular | Casual | Active |
|---|---|---|---|
| First Forge | 10 (6–13) | 14 (10–20) | 7 (5–10) |
| Down the Vein | 29 (23–34) | 41 (31–52) | 26 (24–32) |
| Coal and Fire | 106 (92–143) | 139 (122–207) | 95 (79–143) |
| Out to Sea | 196 (167–227) | 236 (204–285) | 176 (160–216) |
| Into the Deep | 274 (244–312) | 332 (318–409) | 252 (227–284) |
| Over the Pass | 458 (378–589) | 575 (532–692) | 426 (376–467) |
| The Ashen Steps | 769 (694–876) | 953 (860–1,080) | 705 (617–765) |
| The Old Smiths | 1,063 (996–1,191) | 1,271 (1,146–1,424) | 1,000 (897–1,075) |
| The Last Seam (Masterwork) | 1,473 (1,217–1,762) | 1,626 (1,463–1,805) | 1,537 (1,280–1,696) |

In real time that's about 67 days for Regular and 80 for Casual. Ten times the time at the screen (Active against Casual) saves about a fifth of the hours to the last age. From Over the Pass on, each age takes about 180 to 540 hours, against under 100 before it. Against the logs, over the same hours: Regular has no job 15% of the time (the real player 12%) and has delivered about 113 orders by hour 192 (124 by 188); Casual has no job 38% of the time (50%), loses 71 hours past the offline limit (58) and has delivered about 133 orders by hour 288 (139 by 287). Real play is quicker than Regular to some builds: the bridge at hour 78 against 106, and the high pass at 187 in another run against 274. Read the hours as good to about a third, more likely too slow than too fast. No real player has reached Over the Pass's end yet, so the late ages are untested against real play.

**After the late metals slowed (2026-12-15, the same day).** The table above is from before. Regular, 4 games, never retiring: Over the Pass 628 h, The Ashen Steps 1,450, The Old Smiths 2,732, and everything but the Masterwork by about 3,280 (it was 1,473). Retiring six times on the way (at the end of Cobalt, Mithril twice, Adamantine twice and Orichalcum), the whole thing takes about 4,700 h, but each run gets shorter: the seventh run goes from the start to the Last Seam in about 950 h. Simulated players don't fill the Masterwork, so its own hours aren't in these numbers. They keep one of each gear piece for the Trophy Hall; before that they handed every Orichalcum sword to the Board and never finished.

**Is retiring worth it? (2026-12-15)** Not for reaching the ending. Regular, 8 games a row, hours to the Masterwork counted from the very first start, against the same seeds played straight through (median about 1,440):

| Retire | Legacy held | Last run alone | Against never retiring |
|---|---|---|---|
| At Out to Sea's end (hour 195) | 19 | 1,308 | +135 h |
| At Into the Deep's end (272) | 28 | 1,255 | +147 h |
| ...and then spend 20 on heirlooms | 8 | 1,430 | +321 h |
| ...and again at the same point | 56 | 1,281 | +432 h |
| At Over the Pass's end (455) | 61 | 1,289 | +372 h |
| At The Ashen Steps' end (768) | 100 | 1,212 | +651 h |
| At The Old Smiths' end (1,062) | 185 | 1,210 | +902 h |
| After the Masterwork (1,442) | 264 | 1,054 | a second game, 27% shorter |

Single games vary by some hundreds of hours, so differences under about 100 hours between rows mean little. Held Legacy speeds up gathering, making, cooking and farming, but not fighting, exploring, walking or crowns. With 300 points (+55% speed) the hours spent on bosses barely move and the wait for hirelings goes from 127 to 120. A start with 1,000 points (+101%) still takes about 1,000 hours. This goes against the 2026-12-01 decision that retiring is the way through the late ages. (Measured with the heirlooms from before their rework.)

**What the reworked heirlooms do (2026-12-15).** Regular, 12 games a row from the start of a run, hours to each age's end against the same seeds holding every point. The late metals' slowness was set by Legacy earned.

| Run after | Earned | Spent | Out to Sea | Over the Pass | The Ashen Steps |
|---|---|---|---|---|---|
| First retirement | 28 | 16 | -7% | +10% | +1% |
| Second | 63 | 41 | 0% | -4% | -8% |
| Third | 130 | 91 | -9% | -8% | -11% |
| Several | 300 | 210 | -18% | -15% | -9% |

Give or take 3 to 5 points. The last row was run before the family way, know-how, cellars and the yard were made a little stronger. One heirloom at its top level, with the same points held, takes 5 to 19% off the hours to Over the Pass, except the family plot (3%), a bigger yard (4%), the family map (4%) and Deep cellars (3%, but 10% of the real days, since time away counts for longer). Before the rework an inheritance at its top level made a run 10 to 24% slower, and the family way, Deep cellars and a loyal hand did nothing measurable.

**Fishing tools, potions and Magic in the sims (2026-12-18).** Simulated players now make the next fishing tool, build the Still and brew potions, build the Sanctum, enchant from stores over 60% full and feed the altar. They take a turn at one of these at 15% of looks with no Make under way (Regular; 8% Casual, 20% Active, all guesses). Regular reaches about Herblore 16 by hour 232. `SIDE=rods,potions,magic npm run sim` picks which they do; add `rites`, or use `none` for players as they were. Hours against the same seeds without them (16 whole games, 8 Regular and 8 Casual): Into the Deep +31 ±10, Over the Pass +55 ±16, The Ashen Steps -12 ±22, The Old Smiths -118 ±42. So they cost a little time early on and pay it back late. One at a time, to Over the Pass (24 Regular games, 529 h without): fishing tools +7 ±9, potions +44 ±8, Magic without rites +19 ±7, Magic with rites +113 ±17. A rite is paid every 20-minute day, so at 68 crowns it takes about 200 crowns an hour, and these players save crowns for builds and hirelings most of the time. That was with players who bought bonuses by whim (`BONUS=taste SIDE=rods,potions,magic`). Tables above this date were made without any of this.

**Buying by what pays back (2026-12-18; `tests/sim/worth.ts`).** Simulated players now weigh every bonus before buying it. Each one is tried on a copy of their game, and its payback is its price over what it adds an hour, both in seconds of listed work, with that player's own recent mix of jobs, losses to full stores and income. They buy what pays back within half of the hours played so far (6 hours at least), quickest first, and have a hireling make for the best one they can't afford. They also buy carts, rings, straps, tackle, outpost levels, which they never looked at before, and take up brewing, enchanting or a rite only when it brings in more than it costs. Not counted: combat, gem finds, frenzies and the levels that practice brings. Guesses: XP counts for half as much as goods, goods from a nearly full store for a third of their price, and what Works make for a third.

Against buying by whim, over the same 20 whole games (10 Regular, 10 Casual): Into the Deep -63 ±9 hours, Over the Pass -169 ±14, The Ashen Steps -309 ±28, The Old Smiths -375 ±38. Regular medians are now First Forge 9, Down the Vein 34, Coal and Fire 104, Out to Sea 196, Into the Deep 253, Over the Pass 430, The Ashen Steps 918 and The Old Smiths 1,584; Casual 14, 45, 132, 251, 321, 544, 1,016 and 1,780. The limit matters little between a half and twice the hours played; buying everything that adds anything at all was 28 ±6 hours slower to Over the Pass.

Median hours for the best open one of each kind to pay back, as each age ends (`npm run sim -- --worth`; never: adds nothing that's counted):

| Bonus | Iron | Steel | Titanium | Cobalt | Mithril | Adamantine | Orichalcum |
|---|---|---|---|---|---|---|---|
| Bought within | 18 | 59 | 112 | 148 | 247 | 487 | 874 |
| Works | - | 14 | 15 | 46 | 16 | 83 | 83 |
| Carts | - | - | - | 11 | - | - | - |
| Tool levels | 19 | 37 | 34 | 30 | never | 225 | 404 |
| Building levels | 24 | 43 | 36 | 52 | 133 | 220 | 252 |
| Treasury | never | 23 | 114 | never | never | never | never |
| Outpost buildings | - | - | 52 | 44 | 148 | 69 | 221 |
| Research | 65 | 87 | 79 | 106 | 137 | 293 | 1,523 |
| Inn | 45 | 71 | 71 | 71 | 152 | 152 | 152 |
| Fittings | 64 | 61 | 85 | 121 | 199 | 520 | 579 |
| Fertilised beds | - | 1,917 | 117 | 185 | 193 | 281 | 618 |
| Irrigation | - | 2,314 | 157 | 249 | 445 | 1,249 | 2,351 |
| Outpost levels | - | - | never | never | never | 118 | never |
| Roads | - | - | 885 | 1,109 | never | 258 | 83,260 |
| Storage buildings | - | 2,751 | 1,431 | 691 | 5,879 | 3,998 | never |

Rites never paid: at best one cost 4 to 8 times what it brought in (rebalanced below). Learning costs about what it brings in or more at every age; Harvest is the one potion worth brewing, from the Adamantine age. Storehouse levels are built for the room a build needs, not for what they add.

Leaving one kind out shows what it's really worth. To Over the Pass, 24 Regular games: without research +38 ±5 hours, tool levels +35 ±6, Works +29 ±8, Treasury +17 ±5 (and +28 ±3 to Into the Deep), Inn +17 ±4, carts +13 ±5, fittings +11 ±5; rings, straps, tackle and farm upgrades under 10 each and within the noise. (Measured before outpost wages were counted, which made the whole set 21 ±4 hours quicker.)

**Rites, roads and farm upgrades, rebalanced (2026-12-19).** The same table after the change, over 20 whole games. A rite's number is its price over what it brings in, so under 1 pays (Cobalt to Orichalcum): Crew 0.9, 0.9, 0.3, 0.8; Plenty 0.9, 1.2, 0.3, 1.4; Maker 1.2, 1.2, 1.3, 1.5; Lore 1.4, 2.0, 0.6, 3.7; Road 3.3, 26, 2.3, 40. The Road stays weak because better packs and outposts leave little walking. Hours to pay back, Titanium to Mithril: Fertilised beds 76, 128, 178 (were 119, 184, 189); Irrigation 68, 146, 260 (were 157, 244, 491). Roads went into the outposts the same day. Simulated players bought 24 road levels a game, up from 5, and 5.5 of Fertilised beds, up from 2.7. They finished The Ashen Steps 22 ±6 hours sooner and The Old Smiths 47 ±12 hours sooner. Earlier ages didn't move. Storage buildings are bought for the room that builds need, so this table can't judge them.

**What the last two ages are made of (2026-12-19).** The Ashen Steps and The Old Smiths take about 440 and 710 hours in the sims, which never retire. Most of that is waiting for bars: in one Regular game, 234 hours on orichalcum for the pickaxe and 269 on the bars and sigils that relight the forge, so 500 of The Old Smiths' 655 hours. In The Ashen Steps about half was waiting for adamantine. See The late ages for the wall, which Legacy lowers.

**Outposts, measured (2026-12-18).** Same 24 games, to Over the Pass at 434 hours. With crews that carry nothing but are still paid, +7 ±4 hours. With no pay for the crews of areas you've moved on from, -5 ±4. Without outpost levels or buildings, +12 ±4, all of it from the buildings: levels were almost never worth buying.

**The reworked outposts, measured (2026-12-19).** The same 20 whole games (10 Regular, 10 Casual) before and after: Into the Deep −1 ±3 hours, Over the Pass −25 ±8 (484 to 459), The Ashen Steps −75 ±12, The Old Smiths −95 ±27 (1,699 to 1,604). Most of it comes from crews that carry everything and cost nothing on days they aren't used. Never buying a level costs 5 ±5 hours by the end of Over the Pass and 21 ±9 by The Ashen Steps; without rich spots 3 ±3 and 11 ±8. A level pays back in 22 hours in the Titanium age, 30 in Cobalt and 51 in Mithril. Gems, meals and health aren't counted. (The table above is from before the rework.)

**Hireling order (2026-12-18; `CREW=gather,food,metal`).** The sims hire metal, wood, food, gather, herb, and each keeps its trade. Against that, to Over the Pass: metal, gather, food -18 ±5 hours; gather, metal, food -14 ±6; food, metal, gather -5 ±5; food, gather, metal -2 ±5; gather, food, metal -1 ±5; metal, food, gather +5 ±6.

**What the small bonuses add up to (2026-12-15).** At each age's end, the same player's rate with the bonuses against without (Regular, 12 games): gathering ore +32% after Out to Sea, +42% after Into the Deep, +62% after The Ashen Steps, +86% at the end; smelting speed +17%, +19%, +50%, +62%; materials saved by research +25% to +43%; stores +9% to +55%. Nearly all of it is tool levels (+69% at the end), building levels and fittings (+57% on smelting) and research's material savings. Secrets and diaries together give about 1%, eight monuments 1 to 2%, and Strength and Agility 2 to 3%. The simulated player doesn't use rings, enchants, potions, rites or the Workshop: at middling levels the first four would add about 27% more gathering, and Workshop 20 would raise hirelings' work rate by 22 to 45%, so real pace can beat the tables. A player who buys no optional upgrades at all takes 605 hours to finish Over the Pass, not 455, and none of 8 had built the Masterwork by hour 4,500.

**What it found, fixed the same day:** monster drops were never counted, so the Last Seam diary couldn't be finished and the Masterwork couldn't be built; the Orichalcum age threw an error at the next board posting (guardian cores have no price); a Make always smelted orichalcum from scrap (1,200 a bar) over seam ore (200); a Make for gem-set gear stopped for want of a cut gem; a Make with Drop as you go on threw its own goods away; and one leftover tuna kept Makes and cooks chopping wood.

**Late-game pacing (late-sim, fixed 2026-12-01).** One seed from hour 220 (just after the Cobalt age): Mistmere outpost at hour 306, the ash road (Adamantine age) at 320, the Ashen Steps outpost at 424, the gorge bridge at 623, the Hollowcrown outpost at 833, and no old way by hour 1,121. The Adamantine age's builds need about 150 adamantine bars (30,000 ore, about 100 hours of smelting). **Decided 2026-12-01:** the game should ramp up from the Mithril age, through Adamantine and Orichalcum, so a first run slows there and retiring to build bonuses is the way through. A long Adamantine age is intended. The simulated player is clumsier than a real one, so treat these hours as an upper bound.

Playing one job at a time, a gathering skill reaches level 100 in about 57 hours (99, the cap since 2026-12-01, in about 53) and Crafting in about 143. The chart's slow groups cost more because their actions take longer, and the gap widens every tier because action time grows 1.2× per tier. The Smithing group is Smithing, Herblore and Construction.

*[embedded diagram or chart, see the doc]*

**What the simulations changed**

- **XP curve:** The first draft's `50 × L × 1.075^(L−1)` made level 9 on Bronze take 1,284 actions. The final curve `150 × 1.075^(L−1)` keeps every level between 80 and about 155 actions.
- **Trip time:** Growth was raised from ×1.4 to ×1.55 per area so each pack upgrade is needed in turn, and a satchel at the last area drops to 37% efficiency.
- **Storage:** The crossover holds. Bronze storage limits you for 27 upgrades, Orichalcum only for 11, with a 4-hour offline limit.
- **Unlocks:** All nine buildings open within about 66 hours of play, with the Sanctum last, an upper bound that real play beats because input gathering trains gathering skills.
- **Ascension:** With +10% per ascension and all 10 ages cleared, a 926-hour run falls to about 618 hours after 5 ascensions and 309 after 20.
- **Workshop:** Applying your halving rule, each level is +0.25%, not +0.5%.
- **Farming:** growth timers made Farming 10 take about 244 real hours with one plot. Three starting beds and per-bed XP (`sim7_farming.py`) bring it to about 10.

These numbers ignore hirelings, potions and the Inn, so real runs will be shorter. Pace is mainly set by the 80 actions per level constant and the base action times.

## Special orders and bounties (built 2026-12-01)

Both take the place of a normal commission when the board fills a slot, and stay up longer. **Only one tagged order is on the board at a time (2026-12-02):** a rush, a special order or a bounty, never two together, and the Market Hall's morning rush is skipped while one of the others is up. On the board, every tag is a small pill after the order's name (Rush, Special, Bounty; on a narrow screen it sits just under the name), the second line is always how far along and the time left, and tagged orders share one border colour and always sit at the top of the board (a special order, then a bounty, then a rush). The pay sits in a fixed-width column and Deliver and Hand in are the same width, so the numbers and buttons line up down the board. Measured over 4,000 postings with the Market Hall: a special order is up about 11% of the time, a bounty 15% and a rush 35%. Neither has a penalty: one you don't finish simply comes down.

**Special orders.** A large amount of one good you've made before, for a large sum.

- **When:** from the Market Hall on, about 1 slot-fill in 80 (1 in 10 before 2026-12-02).
- **Size:** about 1.5 to 2.5 hours of work (normal commissions are 10 to 30 minutes in the Bronze age).
- **Time:** up for 7 in-game days (14 postings, about 2 hours 20 minutes of real time).
- **Pay:** 1.5× the goods' value (normal orders pay 1.25×).

**Bounties.** Beat a number of one enemy before the bounty comes down, then hand it in.

- **When:** once you can fight, about 1 slot-fill in 40 (1 in 6 before 2026-12-02), for one of the three furthest hunting grounds you can fight in.
- **Size:** about 20 to 40 minutes of fighting at your current strength (5 to 200 kills). Kills count from when it's posted.
- **Boss bounties:** 1 in 5, for an area whose boss you've beaten before: beat it once more (worth 25 kills).
- **Time:** up for 3 in-game days (6 postings, about an hour of real time).
- **Pay:** crowns worth 1.5× the fighting time, plus a pile of one of that area's spoils (about one item a minute of fighting), added to the Storehouse. Handing one in counts as a commission for achievements and Leadership.

## Planned: the secret ending and the post-game (not built)

Drafted 2026-12-01, to build once real play reaches the Masterwork. Nothing here adds a resource type.

### The secret ending: the bell

**The idea.** The old smiths weren't making a weapon. They were casting a bell, and the Masterwork is its clapper. The secrets have been pointing at it all along: the drowned bell off Bluewater Isle was their first casting, lost on the way to the island; the mural in Emberfall shows them at work on it; the ghost light on your anvil is one of their lamps. The ending hangs the finished bell in the valley.

**How it's found.**
- **Unlocks** once the Masterwork is forged and every secret has been found (secrets carry through retirement, so this can take several runs). Then a new lead shows on the Secrets tab: "The seam goes deeper than the old smiths dug." The tab still never shows a total.
- **The deep seam:** explore the Last Seam at night during an ashfall. Each stretch has a 1 in 20 chance to find it. Ashfall only comes once the ash road is built, so it's late and uncommon.
- **The last quest, *What They Were Making*,** with four steps:
  1. Smelt 20 orichalcum bars from seam ore at night.
  2. Hear the drowned bell again during a storm, fishing off Bluewater Isle.
  3. Beat the Heart of the Mountain at night.
  4. Cast the bell: a project at the old forge (about 50,000 crowns, 20 orichalcum bars, 40 sigils, 100 cut stone, 100 firebricks).
- **The ending:** a closing banner in the game's plain voice, and the bell hangs over your forge. Each morning the log notes it ringing across the valley.

**The bell is permanent (decided 2026-12-01).** Once cast, it hangs over your forge in every later run, like the Strongroom: it's never rebuilt.

**What it gives, kept through every retirement.**
- A title on your forge name and statue: *Bellwright*.
- The secret achievement *What They Were Making*, which doesn't show in the list until it's done.
- **The morning bell:** town events (fairs, the tinker, warm rain) come a little more often, 25% of mornings instead of 20%.
- **The bell calls the crew to work:** your hirelings work 3% faster.

### The post-game: after level 99

Level 99 is the cap (changed in the game 2026-12-01). After it:

- **XP keeps counting.** The Details sheet shows XP past 99.
- **Stars** at 5, 10, 25 and 50 million XP in a skill. Each star makes that skill 1% faster, up to 4%, kept through retirement like masteries. A star shows beside the skill's level.
- **Grand master:** all twelve skills at 99 (decided 2026-12-01). It's a title and an achievement, nothing more.
- **What keeps a finished player busy:**
  - the ten challenge runs and the two ironman modes
  - all the secrets, then the bell
  - masteries and stars
  - the Strongroom and heirloom ladders
  - beating your own fastest dates in the Run log

**Later ideas, not planned:** a once-a-year winter fair with a cosmetic prize; a run log that compares this run with your best for each milestone.

## Open questions

- [x] Level cap: 99 or 100? Decided 2026-12-01: 99, like RuneScape, with the yield bonus set to exactly +25% at 99. The hours tables are still to 100 (about 7% high).

- [x] Is 926 hours for the ten non-combat skills (57 hours for a gathering skill) the right size? Decided 2026-11-30: yes, keep it.
- [x] Should ascension keep camps, or reset them too? Decided 2026-11-30: retirement clears almost everything, camps included (as built). Only Legacy and what Legacy buys, diaries, secrets, achievements, trophies, masteries, the Strongroom and kept books carry over.
- [x] Decimal bars or whole-bar batches when smelting? Decimal (slices), as the Smelting section describes.
- [x] Should hirelings auto-haul stash to the storehouse once you own a cart? Decided 2026-12-01: hirelings walk their own loads home; a cart assigned to one is an upgrade to that walk (as built).
- [x] Whether levels 70 and 90 should ever get a new metal. Decided 2026-12-01: no.
- [x] Combat: areas 5 to 10 and their enemies (with Cobalt and later), bosses, hireling guards and ranged. Decided 2026-12-01: areas and bosses are built; no ranged and no hireling guards, so combat stays your own job.
- [x] Should crafted goods have any sink besides tier trials, enchanting and Workshop levels? Decided 2026-12-15: yes. Town monuments take old bars, planks and bricks, Irrigation takes iron pipes, and moonpearls can be set into enchants.
- [x] Should crafted goods (bars, food, potions) also show x/y caps in the Storehouse, or stay uncapped? Decided 2026-12-01: they stay uncapped (a settled rule: four capped raw pools, uncapped crafted goods).
- [x] Should buffs switch off at 0 doses, or fade instead? Decided 2026-12-01: they switch off (as built).

- [x] Under ironman rules crowns have no source. Decided: crowns come only from the commission board, and pay only for services (hireling wages, the Inn, later land and access). Camps, plots and Workshop levels cost materials only.
- [x] Is a top Orichalcum set at about 411 hours on paper, 74 with likely bonuses and hirelings and 49 after 5 ascensions, the right ceiling, or should the base gear sizes shrink? Decided 2026-12-01: 411 hours is fine.
- [x] Should Strength and Agility soften at the top so Handcarts stay necessary? Decided 2026-12-01: they stay as they are.
