# Stonewright writing style

**The voice: a foreman's day book.** Plain, concrete, a little dry. Every line says what happened, what something is, or what to do. Think of RuneScape examine text, or a note pinned up in a workshop, not a fantasy novel.

Applies to everything a player reads: log lines, hints, quest text, descriptions, labels, banners, notifications.

## Rules

1. **Say the concrete thing.** Name the item, the place, the person, the effect. "Iron burns twice the charcoal bronze does", not "iron asks for more fire".
2. **Things don't have feelings; people do.** Metal, fire, rivers and altars don't ask, want, hum, glint or hold secrets. People can: a hireling sighs, grumbles, gets excited or refuses. Showing a person's reaction is good writing, as long as it's a real reaction and not a stock phrase ("a spring in their step").
3. **Short sentences, one idea each.** Most lines are one sentence. Two at most for a log line, three for quest text.
4. **No sayings.** No aphorisms, no "a story for another day", no "something about it", no "it never gets easier". If a line sounds like the end of a trailer, cut it.
5. **No word-pattern tricks.** No triads ("footwork, guard, strike"), no fragment lists, no "X higher, X smarter", no "not X, but Y" setups.
6. **People speak in facts and requests.** NPCs want specific things: "The hill farmers will buy nails." Not "the ferryman says a bridge would be a fine thing".
7. **Humour belongs to characters, never the narrator.** Goblin letters can be daft because a goblin wrote them. The narrator doesn't wink: no "(has not)", no "with a good attitude".
8. **Mechanics stay a little hidden.** Log lines and hints don't quote numbers. Research, diaries, heirlooms and season notes state their effect once, plainly, with the number: "Fishing is 3% faster."
9. **Help text is an instruction.** Verb first, name the place in brackets: "Build the Dock (Camp tab) to start Fishing."
10. **Exclamation marks** only for level-ups, boss kills and rare drops.
11. **British spelling** (Defence, travelling, colour). Sentence case everywhere. Places, people and buildings keep their capitals (Kettle Hollow, Mara, the Furnace), but town projects don't: "Build the river bridge", "the blast furnace", "the trophy hall" (capitalised only as a label, "River bridge"). The routes and the old forge are plain descriptions too, not names (changed 2026-11-30): "the high pass", "the ash road", "the old way", "the old forge". In the short status line under the current job, buildings are lowercase ("At the plot", "At the furnace"). Item names are lowercase inside a sentence ("Mara is excited to eat crispy shrimp hash for a change", "Delivered 20 iron nails") and capitalised only where they stand alone as a label, title or list entry. With a number in front, use the right form for the count (`itemName` in data.ts): "4 bronze bars", "1 softwood log", "20 clay". Times of day are lowercase inside a sentence ("paid each morning", "bites best at night") and capitalised only as the clock's label.

## Shapes

| Kind | Shape | Example |
|---|---|---|
| Log, event | What happened. | You find wild berries in Kettle Hollow. |
| Log, first find | What it is. Who uses it. | You pull a fang from the wolf. Herbalists use these in brews. |
| Hireling line | Name, then what they did or how they reacted. | Mara sighs at the same dish again. |
| Quest intro | Who wants what, and where to start. | The hill farmers will buy nails, and there's iron in Greyback Hills. |
| Quest outro | What happened, then the next lead. | Sailors talk about an island past the reef with blue rock in its cliffs. |
| Research, diary | What it is. The effect. | A merchant's ledger. Commissions pay 3% more. |
| Help text | Instruction, then the one fact you need. | Hirelings take one job each and are paid each morning. |
| Hireling story | One plain fact about their past. | used to chop wood for the Inn |

## Words to avoid

hums, glints, whispers, beckons, stubborn (for metal), simply, truly, a fine thing, worth keeping, part of you, journey, adventure awaits, for now (as a tease), a story for another day.
12. **No tab directions in hints, locks or the log** (added 2026-11-30). Say what to build or do, not where to tap: "Build the river bridge to leave the valley", not "Build the river bridge (Town tab)" or "Explore Kettle Hollow (tap Agility)". A tip that needs a way there gets a button instead.

## UI conventions (2026-12-06)

One way to show each kind of thing, everywhere:

- **Screens:** Work, Camp, Skills, Town, Crew, Storage (what you hold) and Journal, on every screen size. Camp's Storehouse tab is where you make the Storehouse bigger. Town's Upgrades tab holds every built town thing you level (Inn, Training yard, Roads, Strongroom).
- **Prices:** the crown icon and amount first, then items, lowercase, by name (never ???): "👑 195, 8 iron nails, 28 stone".
- **Item and recipe names in text:** lowercase except the first word of a line ("Smelt steel bar", "6 bronze swords"). Building names keep their capital ("at the Bench").
- **Bonuses:** as percentages ("Power +52% → +56%", "Smelting 1.5% faster"), never multipliers.
- **Levels:** "· level 10" after the name, in the meta style; "Level 14" for a level needed. "+n" only for gear (tools, rings).
- **A track at its top:** the lock text and the badge are both "Top level".
- **Locks:** "Needs the …", "Not found yet", "Not enough crowns or materials".
- **Buttons:** "Upgrade" for every level track, "Build" for a first build, "Make"/"Forge" for items, "Put in" for funding a project, "Study" for research.
- **No hover-only facts:** phones can't hover. XP, yield and hit chances sit on the row.
- **Placeholders:** a dash (–) for something you haven't had yet.
