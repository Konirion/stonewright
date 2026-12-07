# Plan: buildings, works and storage (2026-12-06)

**Status:** steps 1 to 4 are built (2026-12-06); see the design doc's Camp section for what shipped. Changes from this draft: a Works level adds 5% of its base rate (10 levels reach about 72% of a new hireling), Works are one crew and one works per age (each picks what it makes) rather than one per resource, fittings are 3%, Works need no fuel, and they give no XP. Step 5 (research) is still to do.

A proposal to rework how Camp buildings level, and to add two kinds of building, following how Kittens Game's buildings work together. Nothing here is built yet. Numbers are first drafts for a sim pass.

## What Kittens does with buildings

Kittens has about 40 buildings. Each does one job, and most of them change what another building is worth.

| Role | Kittens buildings | How they interact |
|---|---|---|
| Make a raw resource | Catnip Field, Mine, Quarry, Lumber Mill, Oil Well | Fields make catnip by themselves. Mines, Quarries and Lumber Mills add a % to what the kittens working that job make. Workshop upgrades (Mineral Hoes, Iron Hoes, Reinforced Saw and so on) make each of these buildings stronger, so old buildings keep mattering. |
| Hold resources | Barn, Warehouse, Harbour | Each one raises the caps by a flat amount. Upgrades (Expanded Barns, Reinforced Warehouses) raise what each one holds. The Harbour holds more for every ship you own. |
| Convert by itself | Smelter, Calciner, Accelerator | The Smelter burns wood and minerals into iron every tick, with no kitten. Upgrades add coal, gold and titanium to what it makes. You can switch it off when you need the wood. |
| Make crafting better | Workshop, Factory | Every craft gives a % more. |
| Boost other buildings | Magneto, Steamworks | The Magneto adds a % to all production but uses oil. Each Steamworks makes the Magnetos stronger. |
| Housing and morale | Hut, Log House, Mansion, Amphitheatre, Temple | More kittens to give jobs to, and happiness, which changes everyone's output. |
| Research | Library, Academy, Observatory | Science, and more room to hold it. Libraries are both production and storage. |

The patterns worth taking:

1. **Buildings aren't tied to an age.** Each one has its own fixed recipe. A Catnip Field always costs catnip; a Library always costs wood. What grows is the count (×1.12 to ×1.15 each time).
2. **Later buildings cost more kinds of things,** and the newer ones use crafted goods (beams, slabs, plates, steel, gears, concrete).
3. **Almost every price includes something with a cap.** Storage decides the biggest purchase you can make, so building storage is progress in itself.
4. **Upgrades bring old buildings forward.** The 50th Catnip Field still matters, because Iron Hoes made every field stronger.
5. **Conversion runs by itself.** The Smelter turns resources you've outgrown into ones you still need, with no worker, and you can switch it off.
6. **Storage comes in layers:** a flat amount per building, a % from upgrades, and extra from things you own (ships).

## What Stonewright does now

- 11 Camp buildings level 1 to 40, +1.5% speed each to their own work, capped at your Construction level.
- **Every building uses one shared material ladder** that swaps grade at set levels (stone, then cut stone, then firebricks; softwood planks up to ironwood; rivets up to plates). So every building is tied to the age, and the bands are uneven: 5 levels open in each of Bronze, Iron and Steel, 1 in Titanium, 8 in Cobalt, 2 in Adamantine.
- Raw (capped) items only appear in levels 1 to 13. After that, storage never limits a purchase.
- Old materials stop being used once the ladder moves on. Bronze bars, softwood and stone have little use after the Steel age.
- The Storehouse is one compounding +9% a level per pool, with Deep cellars and Storehouse Shelving as % on top.

## The proposal

### 1. Each building has its own recipe, not a shared ladder

Each building's levels cost the same things at every level: **one raw item from its own age, which has a cap, plus one or two made goods from its own age.** Every count grows ×1.15 a level. There are no grade swaps and no age bands. What limits a level is its price and your Storehouse.

| Building | Age | Each level (level 1; ×1.15 a level) | Raw at level 40 |
|---|---|---|---|
| Furnace | Bronze | 20 stone, 15 clay, 4 bronze bars | 4,700 stone |
| Sawpit | Bronze | 25 softwood logs, 4 bronze rivets | 5,800 softwood |
| Anvil | Bronze | 20 stone, 5 bronze bars | 4,700 stone |
| Mason's yard | Bronze | 30 stone, 10 softwood planks | 7,000 stone |
| Farm | Iron | 30 potatoes, 6 iron nails, 10 planks | 7,000 potatoes |
| Dock | Iron | 25 softwood logs, 10 flax cord, 6 nails | 5,800 softwood |
| Bench | Iron | 20 hardwood logs, 2 iron bars | 4,700 hardwood |
| Still | Iron | 25 flax, 3 iron pipes | 5,800 flax |
| Kitchen (and Firepit) | Steel | 20 clay, 10 bricks, 2 steel hinges | 4,700 clay |
| Sanctum | Titanium | 20 titanium ore, 4 cut stone, 1 titanium gear | 4,700 titanium ore |

Why it works:
- **Storage throttles it, the Kittens way.** A raw count of 20 × 1.15^(L−1) has to fit under the Storehouse cap (200 × 1.09^n): level 30 of a building needs about Storehouse 20, and level 40 about Storehouse 37. So the Storehouse is always the next thing to raise, and a full store means "you can afford a bigger level now", not "you lost items".
- **Old materials stay useful.** Stone, clay, softwood, potatoes and bronze bars are wanted forever, by growing amounts. That gives hirelings, outposts and the Works below a reason to keep making them.
- **Later buildings cost more,** because their raw item and goods are worth more (a titanium ore is about 4× a stone in work).
- **Construction gates the first build only** (decided 2026-12-06). Each building, Works and storage building needs a Construction level to put up; its levels after that need none. The Storehouse and the rising price are the only walls, as in Kittens.

Cost check (draft): at ×1.15, levels 1 to 30 of one building are about 435 × level 1's cost. That's roughly 30 to 70 hours per building at base speed, against 74 hours now. Needs a sim pass.

### 2. Fittings: the age's materials go into old buildings

Kittens' Iron Hoes make old fields stronger. Here, each building gets **one fitting per age, from its own age on.** A fitting is a one-time build from that age's materials that makes the building's own work **3% faster**. "When in doubt, halve it": 3%, not the 5% a book gives.

| Age | Furnace | Sawpit | Anvil | Farm | Dock | Kitchen | … |
|---|---|---|---|---|---|---|---|
| Iron | Bellows (nails, bricks) | Saw guides (nails) | Iron horn (iron bars) | Iron hoes (nails) | Mooring rings (nails) | | |
| Steel | Coal grate (hinges) | Steel blade (steel bars) | Steel face (hinges) | Steel ploughshares | Steel winch | Range hood (hinges) | |
| Titanium | Firebrick lining (firebricks, gears) | Geared feed (gears) | … | … | … | … | |
| Cobalt to Orichalcum | one each | | | | | | |

- Up to about 7 fittings each (fewer for later buildings), so +21% at most for the Furnace, on top of +60% from levels.
- This is where each age's made goods go. Each age adds about 10 new things to build in Camp, so every age has something to spend on and none is starved, as Titanium is now.
- It replaces the job the grade swaps did, but as a choice rather than a wall.

### 3. Works: old resources made for you

When an age is **two behind you**, its Works open in Camp. They make that age's things every hour with no job and no hireling, from the Storehouse into the Storehouse. Each has an on/off switch, because sometimes you need the raw items yourself. There are two kinds:

**Gathering works** bring in an old raw item (decided 2026-12-06: they exist, slow and expensive).

| Works | Opens when you finish | Makes |
|---|---|---|
| Quarry crew | the Steel age (the river bridge) | stone and clay |
| Copper and tin pit | the Steel age | bronze ore |
| Woodlot | the Steel age | softwood logs |
| Shrimp traps | the Titanium age (the ferry) | shrimp |
| Iron drift | the Titanium age | iron ore |
| Coal drift | the Cobalt age | coal |
| Hardwood forester | the Cobalt age | hardwood logs |
| … one per old resource | two ages on | |

**Conversion works** turn old raw items into goods. This is the Kittens Smelter.

| Works | Opens when you finish | Takes | Makes |
|---|---|---|---|
| Bronze works | the Steel age | bronze ore, charcoal | bronze bars, then rivets |
| Lumber mill | the Steel age | softwood logs | softwood planks |
| Brick kiln | the Titanium age | clay, coal | bricks |
| Iron works | the Titanium age | iron ore, coal | iron bars, then nails |
| Steel works | the Cobalt age | iron ore, coal | steel bars, then hinges |
| Titanium works | the Mithril age | titanium ore, coal | titanium bars, then gears |
| … one per metal | two ages on | | |

Rules for both kinds (decided 2026-12-06):
- **Half a hireling's speed.** A Works runs at half the rate a level-1 hireling would get on the same job (about 18% of your speed), because it's fully automatic: no wage, no food, no slot. Levels add 10% of that base each, up to 10, so a fully levelled Works reaches 75% of a new hireling. Gathering works gather in the item's own area, with no trips, so their output is the gathering rate alone.
- **Built and levelled with current-age materials, in large amounts.** A Works for an old resource costs the goods of the age you're in when it opens, not the goods it makes. For example, the Quarry crew costs titanium bars, gears and hardwood planks (about 2 to 3 hours of work to build), and each level costs ×1.15 more of the same. Automating stone is a real spend, not a freebie.
- **Construction to build, none to level**, like every building.
- **No fuel** (decided 2026-12-06): a works smelts without charcoal or coal. With fuel, several Works would need a hireling or two mining coal to keep going.
- **A full Storehouse stops a gathering works.** A conversion works draws only from the Storehouse, so a gathering works and the matching conversion works form a chain: the Quarry crew feeds the Brick kiln, and the Copper and tin pit feeds the Bronze works.
- **The Foreman's office boosts every Works** (+10% of base), the way Steamworks make Magnetos stronger.

### 4. Storage in layers

| Layer | Now | Proposed |
|---|---|---|
| Base | Storehouse level, +9% a level per pool | Unchanged |
| A building per pool, % on top | none | **Ore yard** (ore), **Log shed** (timber), **Smokehouse** (fish), **Granary** (farm): +3% to that pool a level, up to 10 levels (+30%). Paid in that pool's made goods (bars for the Ore yard, planks for the Log shed, dishes for the Smokehouse, bricks and nails for the Granary) |
| % for everything | Storehouse Shelving (+5%), Deep cellars (Legacy) | **Warehouse** (Cobalt age): +2% to every pool a level, up to 10, paid in bearings and teak |
| Scales with what you own | none | **Cart shed**: each Handcart adds 50 and each Ox cart 150 to every pool. This is Kittens' Harbour with ships |
| Outposts | items waiting at the outpost | Unchanged |

Cap formula: `200 × 1.09^level × (1 + pool building% + Warehouse% + Shelving + Deep cellars) + cart shed`. Every % is additive, as with every other bonus.

### 5. A Camp that grows across ages

| Age | New in Camp |
|---|---|
| Bronze | Furnace, Sawpit, Anvil, Mason's yard |
| Iron | Farm, Dock, Bench, Still; Iron fittings; Ore yard, Log shed |
| Steel | Kitchen; Steel fittings; Smokehouse, Granary |
| Titanium | Sanctum; Titanium fittings; Bronze works, Lumber mill, Quarry crew, Copper and tin pit, Woodlot; Cart shed |
| Cobalt | Cobalt fittings; Brick kiln, Iron works, Shrimp traps, Iron drift; Warehouse |
| Mithril on | that age's fittings; that age's Works (two ages behind) |

## What changes for existing saves

- Building levels stay where they are. Only the price of the next level changes.
- The Workshop and research stay for now (research is its own pass).
- No new resource types: Works and fittings use items that already exist. Fuel is charcoal and coal.

## Build order (each step sim-checked before the next)

1. Per-building recipes with the raw-item throttle, plus a "Needs a bigger Storehouse (holds X, needs Y)" lock.
2. Pool storage buildings, the Warehouse and the Cart shed.
3. Fittings, one per building per age.
4. Works, starting with the Quarry crew, the Copper and tin pit and the Bronze works (one gathering-to-conversion chain), then the rest.
5. Research rework: fewer, bigger books, priced in age materials (separate plan).

## Open questions

- Fittings at +3%: halve again to +2%?
- Should a Works's output count toward Smithing or Mining XP? (Suggested: no XP; a Works is automation, not training.)

Decided 2026-12-06: gathering works exist but are slow and cost current-age materials; every Works runs at half a hireling's speed; Construction is needed to build, not to level.
