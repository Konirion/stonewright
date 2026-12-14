# Plan: hireling trades and the Works trickle (2026-12-14)

**Status:** built on 2026-12-14 (`src/core/trades.ts`, `src/ui/stock-sheet.ts`). Mockup: `docs/mockups/crew-trades.html` (sample numbers; it still says First, Normal and Skip). What changed from the plan below:

- Priority is High, Medium or Low. An amount of None leaves an item to you (the plan's Skip).
- Wages follow the average of the day's work, not the hardest job.
- Trades work 10% slower than one job, so the ages keep their pace.
- Crops come before everything else for a cook.
- Works stop in an area whose boss isn't beaten, like hirelings.
- There are seven trades, not five: Gatherer, Smith, Builder, Cook, Crafter, Herbalist and Trader, each with a perk. The design doc's Trades section has the current list.

## Why

- Each hireling has one job. A gatherer rests when the store is full, and nothing looks for what you are low on.
- With five hirelings and a row of Works there are many pickers to check, and most checks are "is this still the right job?".
- A Works takes ore you may be saving.

## Who does what

- **You** work on the newest metal.
- **Hirelings** each have a trade, and keep everything in it stocked.
- **Works** bring in old materials slowly, with nothing to set.

## Trades

You give each hireling a trade. The trades are bundles of skills, so one hireling can carry a thing from raw to finished.

| Trade | Skills | Keeps stocked |
|---|---|---|
| Metalworker | Mining, Smithing | Ore, stone, clay, coal, charcoal, bars, bricks, parts |
| Woodworker | Woodcutting, Construction | Logs, planks, cut stone |
| Cook | Farming, Fishing, Cooking | Crops, fish, meals |
| Crafter | Crafting, Herblore | Cord, rope, leather, lures, jewellery, potions |
| Trader | none | Fills orders while you are away, as now |

There are five trades and five hireling slots. With one or two hirelings you choose what to do without, and that is the main choice. Two hirelings may share a trade.

**One job only** stays as an option, for keeping someone on the newest metal. Old saves start there.

## Amounts

Every item has an amount to keep, with a default, so a trade works with nothing set:

| Kind | Default |
|---|---|
| Raw materials (they have a store limit) | Full |
| Bars, planks, parts and other made goods | 100 |
| Meals | 20 |
| Tools, weapons, armour, jewellery, potions | Skip, until you set an amount |

You can change an item's amount, or mark it **First** (worked on before the rest) or **Skip** (left to you). There is no order to drag: the lowest share of its amount goes first.

**Choosing work.** Items marked First, then the lowest share of its amount. A hireling stays on an item until it reaches its amount, and it counts as short again below 90%, so nobody swaps back and forth. Two hirelings in one trade take different items.

**When everything is stocked** they go on making goods, lowest share first, since made goods have no limit. They rest only when the materials for that run out.

**The amount is also a reserve.** An item is not taken below half its amount to make something else, whichever trade is asking. (Half, because a raw store is kept full by default: a full reserve would mean no bars were ever smelted.)

**Other trades' goods.** A metalworker needs logs for charcoal, and a crafter needs flax. They use what the Storehouse has above its reserve. If it has none, the Foreman's Office lets them fetch it themselves, as now. Before it, the item is skipped and its row says what it waits for.

**Wages** still follow the hardest work done that day, so a metalworker in a late age costs the most. Skipping the newest metal lowers it.

**Levels and titles.** One level per hireling, as now. The title comes from the trade ("Seasoned metalworker").

## The screens

- **Crew, Hirelings page:** a card each with their trade, what they are on now, what comes next, and how many items are stocked. Two buttons: the trade, and the trade's items.
- **Storage:** looks as it does now, with a small "Keep 100" tag on each item. Tapping opens the same sheet, so you can set an amount where you notice you are low.
- **The item sheet:** the amount (− and +, and four common amounts) and First, Normal or Skip.
- **Workshop and the next slot** stay below the hirelings.

## The Works trickle

- **A gathering crew** shares its time equally between every spot you have found in its area. Full stores are skipped and their share goes to the rest. A level 1 crew at Leadership 40 would gather about 72 bronze ore an hour if it mined only that, so roughly 12 to 18 of each thing.
- **A crafting works** shares its time between its recipes, and takes a raw material only while its store is more than half full.
- The on/off switch stays. The choice of what to make goes.

## Old saves

- Every hireling keeps their job as "One job only", so nothing changes until you pick a trade.
- Works keep their level and switch, and lose their pick.

## Checks before it ships

- Hirelings will almost never rest, so the crew makes more. Run the pacing sims before and after. If the ages go by faster, lower the base rate rather than add a rule.
- Late on a metalworker has 30 or more items. Check that the lowest-first rule doesn't spread them so thin that nothing finishes.
- Walking: short stints on many raw materials mean more trips. A hireling should fill at least one pack before changing.
- Time away must give the same result as time played, and the time to full must count crew that change jobs.

## Order of work

1. Trades, amounts, choosing work and old saves, with tests.
2. The Crew page, the item sheet and the Storage tags.
3. The Works trickle.
4. Pacing sims, then the design doc and the Guide.
5. Later: Hireling Tools, as the upgrade that makes work on older tiers faster.

## Open questions

- Does the newest metal start as Normal or Skip? The mockup uses Skip, so it stays your job.
- Should changing a hireling's trade cost anything? Free is simplest, and it is what jobs do now.
