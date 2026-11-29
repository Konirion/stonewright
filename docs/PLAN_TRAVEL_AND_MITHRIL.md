# Plan: travel, the outer world and the Mithril age

Proposal, 2026-11-29. Nothing here is built. Numbers marked *sim* need the 200-hour sim before they're final.

## The idea in one line

The first three ages happen in one valley, a few minutes' walk from home. From the river crossing on, you leave the valley, and getting there and getting things home becomes part of the work.

## The map

Three bands, each farther from home than the last:

| Band | Areas | Ages | How you get there |
|---|---|---|---|
| **The valley** | 1 Kettle Hollow, 2 Greyback Hills, 3 the valley head | Bronze, Iron, Steel | On foot |
| **The way out** (downriver to the sea) | 4 the coast, 5 Bluewater Isle | Titanium, Cobalt | The River Bridge, then the Ferry |
| **The high country** (up past the valley head, into the mountains) | 6 Mistmere, 7 the Ashen Steps, 8 Hollowcrown, 9 Emberfall, 10 the Last Seam | Mithril and later | The High Pass, then roads you build |

The early ages go downriver to the sea. The later ones turn round and climb into the mountains above the valley head.

## Area review

| Area | Now | Proposal | Why |
|---|---|---|---|
| 1 | Kettle Hollow | Keep | Quarry, clay, copper and tin, pine, shrimp, rats. Reads as home. |
| 2 | The Greyback Hills | Keep | Iron, silver, boars. Hill country next door. |
| 3 | The Cinder Pits | **The Valley Head**, with the coal seam called the Cinder Pits | Coal and deep iron fit "Cinder Pits", but an oak grove and a salmon run don't. The top of the valley, where the river comes down past old coal pits, holds all four. Pit wolves stay. |
| 4 | The Far Bank | **The Saltreach**: the river mouth, just outside the valley | "Far Bank" sounds like across the road, not a new age. At the river mouth, titanium sits in the sea cliffs, gold is panned from the river sand, and goblins camp in the dunes. The River Bridge stays: it's how you leave the valley. It also makes a ferry to an island make sense, which a riverbank doesn't. |
| 5 | Bluewater Isle | Keep | Past the reef from the Saltreach. Cobalt, teak, tuna, reef lurkers. |
| 6 | Mistmere (reserved) | **Mistmere**: a high lake in the mountains above the valley head | Reached by the High Pass. Mithril. |
| 7 to 10 | Reserved names | Keep: the Ashen Steps, Hollowcrown, Emberfall, the Last Seam | They already climb from lake to volcano to the deepest mine. |

Spot and enemy names to change if you take this: "Far-bank titanium lode" becomes the Saltreach cliff lode, "Far-bank gold vein" becomes the gold sands (still Mining), "Far-bank goblin" becomes the dune goblin, and the quest and log text that says "Far Bank" follows.

## Travel times

Trips stay short in the valley and get much longer outside it.

```
valley (areas 1 to 3):  trip = 20 × 1.3^(area − 1)
outside (area 4 on):    trip = 88 × 1.8^(area − 4)     (2.6× the valley head, then ×1.8 an area)
```

Round-trip seconds, and how efficient each pack is there (the doc's hauling formula, fill time = carry × 6 × 1.2^(tier − 1)):

| Area | Trip now | Trip proposed | Satchel 20 | Backpack 40 | Pack frame 80 | Handcart 150 | Ox cart 500 | Wagon 1,500 |
|---|---|---|---|---|---|---|---|---|
| 1 | 20 s | 20 s | 86% | 92% | 96% | 98% | 99% | 100% |
| 2 | 31 s | 26 s | 85% | 92% | 96% | 98% | 99% | 100% |
| 3 | 48 s | 34 s | 84% | 91% | 95% | 97% | 99% | 100% |
| 4 | 74 s | 88 s | 70% | 82% | 90% | 95% | 98% | 99% |
| 5 | 1.9 min | 2.7 min | 61% | 76% | 86% | 92% | 98% | 99% |
| 6 | 3.0 min | 4.8 min | 51% | 68% | 81% | 89% | 96% | 99% |
| 7 | 4.6 min | 8.6 min | 41% | 58% | 74% | 84% | 95% | 98% |
| 8 | 7.2 min | 15 min | 32% | 48% | 65% | 78% | 92% | 97% |
| 9 | 11 min | 28 min | 24% | 38% | 55% | 70% | 89% | 96% |
| 10 | 17 min | 50 min | 17% | 29% | 45% | 61% | 84% | 94% |

What that means for play:
- **The valley stays quick.** Bronze, Iron and Steel trips are up to 30% shorter than now. A satchel or backpack is enough.
- **Leaving the valley is a step change.** The Saltreach needs a backpack, Bluewater Isle a pack frame, Mistmere a Handcart, and the high country past it an Ox cart or Outposts (below).
- **Roads still cut up to 25%**, and hirelings already walk the same trips.
- **Combat uses the same trips**, so fighting far away gets more time walking and less fighting. Outposts fix that too.

## Exploring

```
valley:   60 s, 90 s, 120 s a stretch
outside:  300 × 1.8^(area − 4) seconds: 5 min at the Saltreach, 9 min on the Isle, 16 min at Mistmere, about 3 h in the Last Seam
```

**Expeditions (outside the valley only).** Exploring past the River Bridge takes food: one ration a stretch, from your best food. Wild berries count. With no food you can't explore there. That makes exploring the outer world something you prepare for, gives cooking and foraging a second use, and leaves the valley free to explore on an empty stomach.

## New: Outposts (from the Mithril age)

Past the valley, walking every pack home stops making sense. An **Outpost** is a camp you build in an area outside the valley:

- Once built, your trips in that area end at the Outpost, a short walk (the valley head's 34 s) instead of the trip home.
- What you leave there isn't in the Storehouse yet. A **mule train** carries it home on its own: one load every few hours (*sim*: about 200 items every 4 hours at first). Hirelings can be given a **Haul** job to carry the backlog with a cart. This answers the open question of hirelings hauling with a cart.
- Outposts level up like camps: more storage, a bigger mule train, a shorter walk. Fell bear pelts (below) line its tents.
- Combat trips start from the Outpost too, so far-off fights are worth doing.

## The Mithril age (tier 6)

Opened by the Cobalt trial and Mining 50. Mithril's costs come from the Tiers table: power 2.01, 78 ore and 96 coal a bar, 16 minutes' smelting a bar.

**Getting there**
- **The High Pass:** a town project after the Cobalt trial. A road over the mountains from the valley head: about 8,000 crowns, 40 bearings, 60 teak planks, 60 firebricks and 200 stone, at Construction 40 (*sim*). Exploring the valley head after the Cobalt trial finds "a track up into the mountains", the way the crossing works now.
- **Quest 6: The High Pass.** Intro: "Traders from over the mountains talk about a lake called Mistmere, with a pale metal in the rocks above it. The pass is snowed in half the year." Steps: build the High Pass, mine 200 mithril ore, forge a Mithril pickaxe, forge the full set. Outro: "Past Mistmere the track climbs onto black terraces of old ash. The traders call them the Ashen Steps."

**Mistmere (area 6)**
| Spot | Level | Notes |
|---|---|---|
| Mithril lode | Mining 50 | Needs a Cobalt pickaxe |
| Yew wood | Woodcutting 55 | The tier's log. Needs a Mithril axe. Yew planks at Construction 45. |
| Lake char | Fishing 50 | Needs a Mithril harpoon (2 mithril bars and 20 rope) |
| Cloudberries | Farming 45 | A tier-6 crop for the dishes below. Grown at home, found wild by foraging. |

**Smithing**
- Mithril pickaxe and axe: 4 bars each. Upgrades are paid in **mithril springs** (10 from a bar), the way Cobalt uses bearings.
- Mithril set: 24 bars plus 25% of the Cobalt bars per piece, and a **cut ruby per piece** (rubies already come from Mining 47 and are cut at Crafting 50). Three rough rubies and 1.5× the bars if you haven't trained Crafting.
- The full set is the Mithril trial, which opens Adamantine in a later version.

**Cooking:** three char dishes at Cooking 50 (char with potato, wheat and cloudberry), the next step on the heal curve.

**Combat area 6:** the **fell bear** (level 55, 104 HP, hits up to 9, from the Combat table). The boss is **Old Greyfoot**. The signature drop is the **fell bear pelt**: line an Outpost's tents with pelts to make its mule train carry 10% more per level, up to 5 levels.

**Also arriving**
- **The Ox cart** (Construction 40: bearings, hinges and teak planks, already in the doc), carrying 500. It's what makes Mistmere workable without an Outpost.
- **Hireling slot 5:** the Mithril trial, Leadership 60 and a 20,000-crown fee (*sim*).
- **A Mistmere diary:** mine 500 mithril ore, chop 300 yew logs, beat Old Greyfoot, and catch char in the fog (a rare weather event at the lake). The bonus is shown only when it's done.

**Pacing target (*sim*).** The Cobalt trial lands around hour 150 to 210 now. Aim for the Mithril trial around hour 300 to 350: Mistmere reached around hour 230, the Outpost and Ox cart soon after, then about 60 to 80 hours of mithril.

## Decided and built (2026-11-29)

- Area 3 is the Valley Head (the coal seam keeps "Cinder Pits"), and area 4 is the Saltreach.
- The new travel and explore curves, as drafted.
- Expeditions: exploring outside the valley costs one piece of food a stretch, the plainest first. Finding the crossing stays free.
- Outposts at the Saltreach and Bluewater Isle: expensive, with a paid crew that carries the stock home. Levels and pelts come later.
- Mithril gear takes rubies.
- The Mithril age itself waits on the age gates below, since its quest and unlock depend on them.

## Proposal: age gates as projects, not gear sets

Right now each age opens when you forge a full set of the previous metal's gear. You want that gear for fighting anyway, so it's a gate you'd hit regardless. Instead, each age would open with a **town project**: a big build that uses the current metal's bars and part, planks, bricks and crowns. Where the next age is somewhere new, the project is the way there.

| Opens | Project | What it is | Cost (*sim*) |
|---|---|---|---|
| Iron | **The Smithy** | A proper forge with a chimney, hot enough for iron | 30 bronze bars, 40 rivets, 60 planks, 40 bricks, 100 stone. Smithing 8. |
| Steel | **The Steelworks** | A coal-fired furnace for steel | 40 iron bars, 80 nails, 60 planks, 60 bricks, 400 crowns. Smithing 18, Construction 10. |
| Titanium | **The River Bridge** (already exists) | The way out of the valley | 40 steel bars, 60 hinges, 80 hardwood planks, 200 stone, 2,000 crowns. Construction 15. |
| Cobalt | **The Ferry** (already exists) | Out to Bluewater Isle | 40 titanium bars, 60 gears, 100 hardwood planks, 40 firebricks, 3,000 crowns. Construction 20. |
| Mithril | **The High Pass** | A road over the mountains to Mistmere | 40 cobalt bars, 60 bearings, 60 teak planks, 60 firebricks, 8,000 crowns. Construction 40. |

How it would work:
- Each project needs the previous age's project, plus the Smithing level of its metal, so ages still come in order.
- The bridge and the ferry stop needing a "trial" first. Building them *is* the step into the next age.
- Gear sets stay as gear: you forge them to fight, and the Trophy Hall still displays them for crowns. They no longer unlock anything.
- Quests change their last step from "forge one of each piece" to "build the project". Hireling slots, roads, retirement and the other things that check a "trial" check the age project instead.
- Old saves keep every age they've already opened.
- The 200-hour sim's scripted player builds projects instead of forging sets, then gets retuned so the ages land about where they do now.

## Built (2026-11-29, second pass)

- Age projects as in the table above, named the Smithy, the Blast Furnace, the River Bridge, the Island Ferry and Stabilise the High Pass. The High Pass uses 120 hardwood planks instead of teak, so Woodcutting 45 doesn't hold up the Cobalt age.
- Gear goes on by itself: the best you own and have the level for, with a log line. Pieces you can't wear yet wait in the Storehouse.

## Build order from here

1. The Mithril age, behind the High Pass.
2. Outpost levels, and fell bear pelts to line them.
